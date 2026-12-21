import { FormEvent, PointerEvent as ReactPointerEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Bot,
  Check,
  Copy,
  Loader2,
  Maximize2,
  MessageSquarePlus,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  UserCheck,
  X,
} from 'lucide-react';
import { IT_ROLES, tr, UI_COPY } from '../i18n';
import {
  CoachDockSide,
  CoachMessage,
  CoachSupportActionId,
  CoachWorkflowId,
  ITRoleId,
  Language,
  SavedJobPrepProfile,
} from '../types';
import {
  clampHorizontalDragPosition,
  DRAG_THRESHOLD_PX,
  getEdgeMargin,
  snapDockSideFromLeft,
} from '../utils/coachPosition';
import { toCompactJobPrepContext } from '../utils/jobPrepUtils';
import {
  AiServiceHttpError,
  isStaticHostMissingApi,
  localizeAiErrorMessage,
  resolveApiUrl,
} from '../utils/streamAndSpeech';

interface FloatingCoachWidgetProps {
  language: Language;
  targetRole: ITRoleId;
  messages: CoachMessage[];
  onChangeMessages: (next: CoachMessage[]) => void;
  jobPrepProfile?: SavedJobPrepProfile | null;
  dockSide?: CoachDockSide;
  onChangeDockSide?: (next: CoachDockSide) => void;
  externalOpenSignal?: number;
  externalFullscreenSignal?: number;
  simpleLanguage?: boolean;
  storageError?: boolean;
}

type WidgetState = 'ball' | 'popup' | 'fullscreen';

const COACH_PAUSED_STORAGE_KEY = 'edu2employ_coach_paused_v1';

const VALID_WORKFLOW_IDS = new Set<CoachWorkflowId>([
  'none',
  'workplace_comm',
  'workplace_social',
  'workplace_task',
  'resume',
  'application',
  'interview',
  'first_day',
  'custom',
]);

const VALID_SUPPORT_IDS = new Set<CoachSupportActionId>([
  'example',
  'simpler',
  'hint',
  'repeat',
  'confused',
  'more_time',
  'go_back',
  'continue',
  'finish',
]);

function readPausedStorage(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(COACH_PAUSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writePausedStorage(paused: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(COACH_PAUSED_STORAGE_KEY, paused ? 'true' : 'false');
  } catch {
    // Ignore storage access errors
  }
}

function FormattedCoachText({ text }: { text: string }) {
  const blocks = text.split('\n\n').filter((b) => b.trim().length > 0);
  return (
    <div className="space-y-1.5 sm:space-y-2 text-xs sm:text-sm leading-relaxed">
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n');
        const isBulletList = lines.every(
          (l) => l.trim().startsWith('- ') || l.trim().startsWith('* ') || /^\d+\.\s/.test(l.trim()),
        );

        if (isBulletList) {
          return (
            <ul key={bIdx} className="space-y-1 pl-4 list-disc">
              {lines.map((line, lIdx) => (
                <li key={lIdx}>{renderInlineBold(line.replace(/^([-*]|\d+\.)\s+/, ''))}</li>
              ))}
            </ul>
          );
        }

        return (
          <div key={bIdx} className="space-y-1">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
                return (
                  <p key={lIdx} className="font-display font-semibold text-slate-900 dark:text-slate-100 pt-0.5">
                    {trimmed.replace(/^#{2,3}\s+/, '')}
                  </p>
                );
              }
              if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
                return (
                  <p key={lIdx} className="pl-2.5">
                    • {renderInlineBold(trimmed.slice(2))}
                  </p>
                );
              }
              return <p key={lIdx}>{renderInlineBold(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 font-mono text-[11px] sm:text-xs"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function FloatingCoachWidget({
  language,
  targetRole,
  messages,
  onChangeMessages,
  jobPrepProfile = null,
  dockSide,
  onChangeDockSide,
  externalOpenSignal = 0,
  externalFullscreenSignal = 0,
  simpleLanguage = false,
  storageError = false,
}: FloatingCoachWidgetProps) {
  const t = UI_COPY[language].coach;
  const compactJobPrepContext = useMemo(
    () => toCompactJobPrepContext(jobPrepProfile),
    [jobPrepProfile],
  );

  const [widgetState, setWidgetState] = useState<WidgetState>('ball');
  const [openedDirectlyFullscreen, setOpenedDirectlyFullscreen] = useState(false);
  const [internalDockSide, setInternalDockSide] = useState<CoachDockSide>('right');
  const effectiveDockSide = dockSide ?? internalDockSide;
  const [isPaused, setIsPaused] = useState<boolean>(() => readPausedStorage());

  // Horizontal-only dragging state (only active while pointer is held down past drag threshold)
  const [dragX, setDragX] = useState<number | null>(null);
  const dragMetaRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startElLeft: number;
    elWidth: number;
    hasMoved: boolean;
  } | null>(null);
  const suppressClickUntilRef = useRef<number>(0);

  // Chat state
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedPrompt, setFailedPrompt] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const launcherContainerRef = useRef<HTMLDivElement | null>(null);
  const roleLabel = IT_ROLES.find((r) => r.id === targetRole)?.label[language] || targetRole;

  // Derive active workflow state from the latest model message with metadata
  const activeState = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.role === 'model' && m.workflowId) {
        return {
          workflowId: m.workflowId,
          workflowTitle: m.workflowTitle || '',
          currentStep: m.currentStep || 0,
          totalSteps: m.totalSteps || 0,
          stepTitle: m.stepTitle || '',
          awaitingConfirmation: Boolean(m.awaitingConfirmation),
          taskCompleted: Boolean(m.taskCompleted),
        };
      }
    }
    return {
      workflowId: 'none' as CoachWorkflowId,
      workflowTitle: '',
      currentStep: 0,
      totalSteps: 0,
      stepTitle: '',
      awaitingConfirmation: false,
      taskCompleted: false,
    };
  }, [messages]);

  const latestModelMessage = useMemo(() => {
    if (messages.length === 0) return null;
    const last = messages[messages.length - 1];
    return last.role === 'model' ? last : null;
  }, [messages]);

  const canGoBack = messages.length >= 2 && !streaming;

  useEffect(() => {
    writePausedStorage(isPaused);
  }, [isPaused]);

  // Clear paused flag automatically if conversation is reset, and heal any stale empty loading bubble on reload
  useEffect(() => {
    if (messages.length === 0 && isPaused) {
      setIsPaused(false);
    }
  }, [messages.length, isPaused]);

  useEffect(() => {
    if (streaming || messages.length === 0) return;
    const hasEmptyModelBubble = messages.some((m) => m.role === 'model' && !m.text.trim());
    if (!hasEmptyModelBubble) return;
    onChangeMessages(messages.filter((m) => !(m.role === 'model' && !m.text.trim())));
  }, [messages, streaming, onChangeMessages]);

  useEffect(() => {
    const handleViewportChange = () => {
      setDragX(null);
      dragMetaRef.current = null;
    };
    window.addEventListener('resize', handleViewportChange);
    return () => window.removeEventListener('resize', handleViewportChange);
  }, []);

  useEffect(() => {
    if (externalOpenSignal > 0) {
      setOpenedDirectlyFullscreen(false);
      setWidgetState('popup');
    }
  }, [externalOpenSignal]);

  useEffect(() => {
    if (externalFullscreenSignal > 0) {
      setOpenedDirectlyFullscreen(true);
      setWidgetState('fullscreen');
    }
  }, [externalFullscreenSignal]);

  useEffect(() => {
    if (widgetState !== 'fullscreen') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setWidgetState(openedDirectlyFullscreen ? 'ball' : 'popup');
        setOpenedDirectlyFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [widgetState, openedDirectlyFullscreen]);

  useEffect(() => {
    if (widgetState === 'popup' || widgetState === 'fullscreen') {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, streaming, isPaused, widgetState]);

  const normalizeStructuredResult = (raw: Record<string, unknown>, fallbackText: string): Partial<CoachMessage> => {
    const wfCandidate = typeof raw.workflowId === 'string' ? raw.workflowId.trim() as CoachWorkflowId : 'custom';
    const workflowId: CoachWorkflowId = VALID_WORKFLOW_IDS.has(wfCandidate)
      ? wfCandidate
      : activeState.workflowId !== 'none'
        ? activeState.workflowId
        : 'custom';

    const quickReplies = Array.isArray(raw.quickReplies)
      ? raw.quickReplies
          .filter((q): q is string => typeof q === 'string')
          .map((q) => q.trim())
          .filter((q) => q.length > 0)
          .slice(0, 5)
      : [];

    const supportActions = Array.isArray(raw.supportActions)
      ? raw.supportActions
          .filter((a): a is CoachSupportActionId => typeof a === 'string' && VALID_SUPPORT_IDS.has(a as CoachSupportActionId))
          .slice(0, 3)
      : [];

    const messageText =
      typeof raw.message === 'string' && raw.message.trim().length > 0
        ? raw.message.trim()
        : fallbackText.trim();

    return {
      text: messageText,
      quickReplies: quickReplies.length >= 2 ? quickReplies : t.fallbackReplies,
      supportActions,
      workflowId,
      workflowTitle: typeof raw.workflowTitle === 'string' ? raw.workflowTitle.trim() : '',
      currentStep: typeof raw.currentStep === 'number' ? raw.currentStep : 0,
      totalSteps: typeof raw.totalSteps === 'number' ? raw.totalSteps : 0,
      stepTitle: typeof raw.stepTitle === 'string' ? raw.stepTitle.trim() : '',
      awaitingConfirmation: Boolean(raw.awaitingConfirmation),
      stepConfirmed: Boolean(raw.stepConfirmed),
      shouldPause: Boolean(raw.shouldPause),
      taskCompleted: Boolean(raw.taskCompleted),
    };
  };

  const buildFallbackReply = (promptText: string, placeholder: CoachMessage): CoachMessage => {
    const trimmed = promptText.trim();
    const lower = trimmed.toLowerCase();
    const isUncertain =
      /\b(don'?t know|do not know|not sure|unsure|which is better|either is fine|whichever)\b/i.test(lower) ||
      /不知道哪种更好|不知道|不确定|不清楚|两个都不|随便|都可以/.test(trimmed) ||
      /\b(tidak tahu|kurang pasti|mana satu)\b/i.test(lower);

    const preservedMeta = {
      workflowId: activeState.workflowId,
      workflowTitle: activeState.workflowTitle,
      currentStep: activeState.currentStep,
      totalSteps: activeState.totalSteps,
      stepTitle: activeState.stepTitle,
      awaitingConfirmation: activeState.awaitingConfirmation,
      stepConfirmed: false,
      shouldPause: false,
      taskCompleted: activeState.taskCompleted,
    };

    if (isUncertain) {
      return {
        ...placeholder,
        ...preservedMeta,
        text: tr(
          language,
          '没关系，你现在不需要做决定。我们可以先试一个简单的方法。如果不适合，我们再换另一个。',
          "That's okay. You don't have to decide right now. We can try one simple method first, and switch if it doesn't fit.",
          'Tidak mengapa, anda tidak perlu membuat keputusan sekarang. Kita boleh cuba satu cara mudah dahulu, dan tukar jika tidak sesuai.',
        ),
        quickReplies:
          language === 'zh'
            ? ['试一个简短例子', '给我看固定短句模板']
            : language === 'ms'
              ? ['Cuba satu contoh ringkas.', 'Tunjukkan templat ayat tetap.']
              : ['Try a short example.', 'Show me a fixed sentence template.'],
        supportActions: ['example', 'simpler'],
      };
    }

    return {
      ...placeholder,
      ...preservedMeta,
      text: tr(
        language,
        '刚才回复超时了，但你的进度已保留。你可以点下面的选项继续，或点下方“重试”。',
        'That reply timed out, but your progress is saved. You can choose an option below or tap Retry.',
        'Balasan tadi tamat masa, tetapi kemajuan anda disimpan. Anda boleh pilih pilihan di bawah atau tekan Cuba Lagi.',
      ),
      quickReplies: t.fallbackReplies,
      supportActions: ['example', 'simpler'],
    };
  };

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || streaming) return;

    setError(null);
    setFailedPrompt(null);
    setIsPaused(false);
    const userMsg: CoachMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    const assistantMsgId = `model-${Date.now() + 1}`;
    const placeholderAssistant: CoachMessage = {
      id: assistantMsgId,
      role: 'model',
      text: '',
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextHistory = [...messages, userMsg];
    onChangeMessages([...nextHistory, placeholderAssistant]);
    setInput('');
    setStreaming(true);

    const recentHistory = nextHistory.slice(-8).map((m, idx, arr) => ({
      role: m.role,
      text: idx < arr.length - 2 && m.text.length > 320 ? `${m.text.slice(0, 320)}...` : m.text,
    }));

    const controller = new AbortController();
    let timedOut = false;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 45000);
    };
    const maxTimer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 80000);

    try {
      resetIdleTimer();
      const response = await fetch(resolveApiUrl('/api/coach/chat'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        signal: controller.signal,
        body: JSON.stringify({
          messages: recentHistory,
          targetRole: roleLabel,
          language,
          simpleLanguage,
          currentState: activeState,
          jobPrepContext: compactJobPrepContext,
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (isStaticHostMissingApi(response, contentType)) {
        throw new AiServiceHttpError(
          'This static site is not connected to an AI backend yet.',
          405,
          'AI_BACKEND_MISSING',
        );
      }

      if (!response.ok) {
        const errData = (await response.json().catch(() => ({}))) as { error?: string; code?: string };
        throw new AiServiceHttpError(
          errData.error || 'Failed to reach AI Job Coach.',
          response.status,
          errData.code,
        );
      }

      if (!contentType.includes('text/event-stream')) {
        const jsonResult = (await response.json()) as Record<string, unknown>;
        const normalized = normalizeStructuredResult(jsonResult, '');
        onChangeMessages([
          ...nextHistory,
          { ...placeholderAssistant, ...normalized },
        ]);
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('Streaming response unavailable.');
      }

      const decoder = new TextDecoder();
      let buffer = '';
      let partialMessage = '';
      let lastRenderedPartial = '';
      let completedPayload: Record<string, unknown> | null = null;

      const processEvents = (events: string[]) => {
        for (const evt of events) {
          const dataLines = evt
            .split('\n')
            .filter((l) => l.startsWith('data: '));
          for (const line of dataLines) {
            let payload: {
              partial?: Record<string, unknown>;
              result?: Record<string, unknown>;
              text?: string;
              done?: boolean;
              error?: string;
            };
            try {
              payload = JSON.parse(line.slice(6)) as typeof payload;
            } catch {
              continue;
            }
            if (payload.error) {
              throw new Error(payload.error);
            }
            if (payload.partial && typeof payload.partial.message === 'string') {
              partialMessage = payload.partial.message;
              if (partialMessage && partialMessage !== lastRenderedPartial) {
                lastRenderedPartial = partialMessage;
                onChangeMessages([
                  ...nextHistory,
                  { ...placeholderAssistant, text: partialMessage },
                ]);
              }
            } else if (payload.text) {
              partialMessage += payload.text;
              if (partialMessage !== lastRenderedPartial) {
                lastRenderedPartial = partialMessage;
                onChangeMessages([
                  ...nextHistory,
                  { ...placeholderAssistant, text: partialMessage },
                ]);
              }
            }
            if (payload.done && payload.result) {
              completedPayload = payload.result;
            }
          }
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          if (buffer.trim()) {
            processEvents(buffer.split('\n\n'));
          }
          break;
        }
        resetIdleTimer();
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';
        processEvents(events);
      }

      if (completedPayload) {
        const normalized = normalizeStructuredResult(completedPayload, partialMessage);
        if (normalized.shouldPause) {
          setIsPaused(true);
        }
        onChangeMessages([
          ...nextHistory,
          { ...placeholderAssistant, ...normalized },
        ]);
      } else if (partialMessage.trim()) {
        onChangeMessages([
          ...nextHistory,
          {
            ...placeholderAssistant,
            workflowId: activeState.workflowId,
            workflowTitle: activeState.workflowTitle,
            currentStep: activeState.currentStep,
            totalSteps: activeState.totalSteps,
            stepTitle: activeState.stepTitle,
            awaitingConfirmation: activeState.awaitingConfirmation,
            text: partialMessage.trim(),
            quickReplies: t.fallbackReplies,
            supportActions: ['example', 'simpler'],
          },
        ]);
      } else {
        throw new Error(
          tr(
            language,
            '连接中断，未收到完整回复。',
            'Connection ended before receiving a reply.',
            'Sambungan terputus sebelum menerima balasan.',
          ),
        );
      }
    } catch (err) {
      const errMsg = timedOut
        ? tr(
            language,
            '响应等待超时，已为你切换到简洁备用指引。',
            'The response timed out. A simple fallback reply is shown below.',
            'Masa menunggu tamat. Balasan ringkas sandaran dipaparkan di bawah.',
          )
        : localizeAiErrorMessage(err, language);
      setError(errMsg);
      setFailedPrompt(trimmed);
      onChangeMessages([
        ...nextHistory,
        buildFallbackReply(trimmed, placeholderAssistant),
      ]);
    } finally {
      if (idleTimer) clearTimeout(idleTimer);
      clearTimeout(maxTimer);
      setStreaming(false);
    }
  };

  const handleGoBack = () => {
    if (streaming || messages.length === 0) return;
    setError(null);
    setFailedPrompt(null);
    setIsPaused(false);
    // Find the previous user turn index and remove that turn + its model reply
    let lastUserIdx = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx <= 0) {
      onChangeMessages([]);
    } else {
      onChangeMessages(messages.slice(0, lastUserIdx));
    }
  };

  const handleResetChat = () => {
    if (streaming) return;
    setError(null);
    setFailedPrompt(null);
    setIsPaused(false);
    onChangeMessages([]);
  };

  const handleQuickReplyClick = (optionText: string) => {
    if (streaming) return;
    const lower = optionText.toLowerCase();
    const isTypePrompt =
      lower.includes('type my answer') ||
      lower.includes('type my own') ||
      optionText.includes('自己输入') ||
      optionText.includes('让我输入') ||
      lower.includes('taip jawapan');

    if (isTypePrompt && inputRef.current) {
      inputRef.current.focus();
      return;
    }
    sendPrompt(optionText);
  };

  const handleSupportAction = (action: CoachSupportActionId) => {
    if (streaming) return;
    if (action === 'go_back') {
      handleGoBack();
      return;
    }
    if (action === 'more_time') {
      setIsPaused(true);
      return;
    }
    sendPrompt(t.supportPrompts[action]);
  };

  const handleSubmitChat = (e: FormEvent) => {
    e.preventDefault();
    sendPrompt(input);
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const commitDockSide = (nextSide: CoachDockSide) => {
    if (onChangeDockSide) {
      onChangeDockSide(nextSide);
    } else {
      setInternalDockSide(nextSide);
    }
  };

  // Horizontal-only drag handlers for the floating AI Job Coach button
  const handleBallPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events where pointer capture is unavailable
    }
    dragMetaRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startElLeft: rect.left,
      elWidth: rect.width || 48,
      hasMoved: false,
    };
  };

  const handleBallPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const meta = dragMetaRef.current;
    if (!meta || meta.pointerId !== e.pointerId) return;

    const dx = e.clientX - meta.startClientX;
    const dy = e.clientY - meta.startClientY;
    if (!meta.hasMoved && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
      meta.hasMoved = true;
    }

    if (meta.hasMoved) {
      e.preventDefault();
      const edgeMargin = getEdgeMargin(window.innerWidth);
      const nextX = clampHorizontalDragPosition(
        meta.startElLeft + dx,
        meta.elWidth,
        window.innerWidth,
        edgeMargin,
      );
      setDragX(nextX);
    }
  };

  const handleBallPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const meta = dragMetaRef.current;
    if (!meta || meta.pointerId !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic events without active capture
    }

    if (meta.hasMoved) {
      suppressClickUntilRef.current = Date.now() + 250;
      const dx = e.clientX - meta.startClientX;
      const edgeMargin = getEdgeMargin(window.innerWidth);
      const releasedLeft = clampHorizontalDragPosition(
        meta.startElLeft + dx,
        meta.elWidth,
        window.innerWidth,
        edgeMargin,
      );
      const nextSide = snapDockSideFromLeft(releasedLeft, meta.elWidth, window.innerWidth);
      commitDockSide(nextSide);
      setDragX(null);
    }
    dragMetaRef.current = null;
  };

  const handleBallPointerCancel = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const meta = dragMetaRef.current;
    if (!meta || meta.pointerId !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic events
    }
    setDragX(null);
    dragMetaRef.current = null;
  };

  const handleBallClick = () => {
    if (Date.now() < suppressClickUntilRef.current) {
      suppressClickUntilRef.current = 0;
      return;
    }
    setOpenedDirectlyFullscreen(false);
    setWidgetState('popup');
  };

  const sidePositionClass =
    effectiveDockSide === 'left'
      ? 'left-[calc(1rem+env(safe-area-inset-left))] sm:left-[calc(1.5rem+env(safe-area-inset-left))]'
      : 'right-[calc(1rem+env(safe-area-inset-right))] sm:right-[calc(1.5rem+env(safe-area-inset-right))]';

  const renderProgressStrip = () => {
    if (messages.length === 0) return null;
    const hasSteps = activeState.workflowId !== 'none' && activeState.totalSteps > 0;
    const progressPct = hasSteps
      ? Math.min(100, Math.round((activeState.currentStep / activeState.totalSteps) * 100))
      : 0;

    return (
      <div className="px-3 sm:px-5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/90 shrink-0 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {hasSteps ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-[11px] font-semibold text-teal-800 dark:text-teal-300 shrink-0">
                {activeState.taskCompleted
                  ? t.completedBadge
                  : `${t.stepLabel} ${activeState.currentStep} ${t.ofLabel} ${activeState.totalSteps}`}
              </span>
            ) : null}
            <p className="text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
              {activeState.stepTitle || activeState.workflowTitle || roleLabel}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {canGoBack && (
              <button
                type="button"
                onClick={handleGoBack}
                className="min-h-[28px] inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-teal-500 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>{t.supportLabels.go_back}</span>
              </button>
            )}
            <button
              type="button"
              disabled={streaming}
              onClick={() => handleSupportAction('repeat')}
              className="min-h-[28px] inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-teal-500 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-50"
            >
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              <span>{t.supportLabels.repeat}</span>
            </button>
            <button
              type="button"
              disabled={streaming}
              onClick={() => setIsPaused((p) => !p)}
              className={`min-h-[28px] inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-medium transition-colors disabled:opacity-50 ${
                isPaused
                  ? 'bg-teal-700 border-teal-700 text-white'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-teal-500 text-slate-700 dark:text-slate-200'
              }`}
            >
              {isPaused ? (
                <>
                  <Play className="w-3 h-3" aria-hidden="true" />
                  <span>{t.resumeBtn}</span>
                </>
              ) : (
                <>
                  <Pause className="w-3 h-3" aria-hidden="true" />
                  <span>{t.pauseBtn}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {hasSteps && (
          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-teal-600 dark:bg-teal-500 transition-all duration-300"
              style={{ width: `${activeState.taskCompleted ? 100 : progressPct}%` }}
            />
          </div>
        )}
      </div>
    );
  };

  const renderDynamicRepliesForLatest = (msg: CoachMessage) => {
    if (streaming || isPaused) return null;
    const replies =
      msg.quickReplies && msg.quickReplies.length > 0 ? msg.quickReplies : t.fallbackReplies;
    const lowerReplies = new Set(replies.map((r) => r.toLowerCase()));

    // Exclude go_back/repeat/more_time from below-message chips since they are consistently visible in the step bar
    const rawSupport = (msg.supportActions || []).filter((action) => {
      if (action === 'go_back' || action === 'repeat' || action === 'more_time') return false;
      const label = t.supportLabels[action];
      return !lowerReplies.has(label.toLowerCase());
    });

    return (
      <div className="w-full pt-2 space-y-2">
        {/* Dynamic Quick Reply Buttons */}
        <div className="flex flex-wrap gap-1.5 sm:gap-2">
          {replies.map((option, idx) => (
            <button
              key={`${msg.id}-qr-${idx}`}
              type="button"
              onClick={() => handleQuickReplyClick(option)}
              className="min-h-[34px] sm:min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-teal-50 active:bg-teal-100 dark:hover:bg-teal-950/50 dark:active:bg-teal-900/60 border border-teal-600/40 dark:border-teal-500/40 hover:border-teal-600 text-left text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 transition-colors"
            >
              {option}
            </button>
          ))}
        </div>

        {/* Relevant Contextual Support Actions (max 2) */}
        {rawSupport.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {rawSupport.slice(0, 2).map((action) => (
              <button
                key={`${msg.id}-sa-${action}`}
                type="button"
                onClick={() => handleSupportAction(action)}
                className="min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/70 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-[11px] sm:text-xs text-black dark:text-white transition-colors"
              >
                {t.supportLabels[action]}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderConversationBody = (isFullscreen: boolean) => (
    <>
      {storageError && (
        <div className="px-3.5 py-1.5 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300 shrink-0">
          {tr(
            language,
            '无法在此浏览器保存记录，关闭页面后对话将不会保留。',
            'Unable to save in this browser. Your chat will not stay saved after closing.',
            'Tidak dapat menyimpan dalam pelayar ini. Sembang tidak akan disimpan selepas ditutup.',
          )}
        </div>
      )}

      <>
        {renderProgressStrip()}

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-3 sm:space-y-4">
            {messages.length === 0 ? (
              <div className="flex flex-col items-start space-y-2.5 max-w-xl">
                {jobPrepProfile && (
                  <div className="w-full rounded-xl px-3 py-2 bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800 text-[11px] sm:text-xs font-medium text-teal-800 dark:text-teal-200">
                    {tr(
                      language,
                      `已关联目标职位：${jobPrepProfile.jobTitle}${jobPrepProfile.companyName ? `（${jobPrepProfile.companyName}）` : ''}`,
                      `Target Job Active: ${jobPrepProfile.jobTitle}${jobPrepProfile.companyName ? ` (${jobPrepProfile.companyName})` : ''}`,
                      `Jawatan Sasaran Aktif: ${jobPrepProfile.jobTitle}`,
                    )}
                  </div>
                )}

                <div className="rounded-2xl px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100">
                  <FormattedCoachText text={t.welcomeMessage} />
                </div>

                <div className="w-full space-y-1.5">
                  <p className="text-[11px] font-medium text-black dark:text-white px-0.5">
                    {t.quickPromptsTitle}
                  </p>
                  <div className="flex flex-wrap gap-1.5 sm:gap-2">
                    {(jobPrepProfile
                      ? [
                          tr(
                            language,
                            '这份工作我应该先准备什么？',
                            'What should I prepare for this job?',
                            'Apakah yang perlu saya sediakan untuk kerja ini?',
                          ),
                          ...t.quickPrompts,
                        ]
                      : t.quickPrompts
                    ).map((promptText, idx) => (
                      <button
                        key={idx}
                        type="button"
                        disabled={streaming}
                        onClick={() => sendPrompt(promptText)}
                        className="min-h-[36px] sm:min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-teal-50 active:bg-teal-100 dark:hover:bg-teal-950/50 dark:active:bg-teal-900/60 border border-teal-600/40 dark:border-teal-500/40 hover:border-teal-600 text-left text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 transition-colors disabled:opacity-60"
                      >
                        {promptText}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isLatestModel =
                  !isUser && idx === messages.length - 1 && latestModelMessage?.id === msg.id;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} space-y-1.5`}
                  >
                    <div
                      className={`max-w-[94%] sm:max-w-[85%] rounded-2xl px-3 py-2 sm:px-4 sm:py-2.5 ${
                        isUser
                          ? 'bg-teal-700 text-white dark:bg-teal-600'
                          : 'bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {isUser ? (
                        <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                      ) : msg.text ? (
                        <FormattedCoachText text={msg.text} />
                      ) : streaming ? (
                        <span className="inline-flex items-center gap-2 text-xs text-black dark:text-white">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          <span>
                            {tr(language, '正在整理简短指引...', 'Preparing one small step...', 'Menyediakan langkah ringkas...')}
                          </span>
                        </span>
                      ) : (
                        <p className="text-xs sm:text-sm leading-relaxed">
                          {tr(
                            language,
                            '没关系，我们可以先试一个简短例子，或点击下方选项继续。',
                            "That's okay. We can try a short example or use an option below.",
                            'Tidak mengapa. Kita boleh cuba contoh ringkas atau pilih pilihan di bawah.',
                          )}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 px-1 text-[10px] sm:text-[11px] text-black dark:text-white">
                      <span className="font-mono tabular-nums">{msg.createdAt}</span>
                      {!isUser && msg.text && (
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg.id, msg.text)}
                          className="inline-flex items-center gap-1 text-black hover:text-teal-700 dark:text-white dark:hover:text-teal-400"
                        >
                          {copiedId === msg.id ? (
                            <Check className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>{copiedId === msg.id ? t.copiedMsg : t.copyMsg}</span>
                        </button>
                      )}
                    </div>

                    {/* Dynamic Quick Replies & Contextual Support Actions directly below latest AI message */}
                    {isLatestModel && renderDynamicRepliesForLatest(msg)}
                  </div>
                );
              })
            )}

            {/* Calm Paused Card */}
            {isPaused && messages.length > 0 && !streaming && (
              <div className="rounded-2xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 p-3.5 sm:p-4 space-y-2.5">
                <div className="space-y-1">
                  <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t.pausedTitle}
                  </p>
                  <p className="text-[11px] sm:text-xs text-black dark:text-white">
                    {t.pausedDesc}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsPaused(false)}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-medium transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.resumeBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetChat}
                    className="min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    {t.newSession}
                  </button>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {error && (
            <div className="mx-3 sm:mx-4 mb-2 p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
              <span>{error}</span>
              {failedPrompt && !streaming && (
                <button
                  type="button"
                  onClick={() => sendPrompt(failedPrompt)}
                  className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium shrink-0 transition-colors"
                >
                  {tr(language, '重试', 'Retry', 'Cuba Lagi')}
                </button>
              )}
            </div>
          )}

          {/* Chat Composer */}
          <form
            onSubmit={handleSubmitChat}
            className="p-2.5 sm:p-4 border-t border-slate-200 dark:border-slate-800 flex items-end gap-2 bg-white dark:bg-slate-900"
          >
            <textarea
              ref={inputRef}
              rows={isFullscreen ? 2 : 1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendPrompt(input);
                }
              }}
              placeholder={t.inputPlaceholder}
              className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600 resize-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || streaming}
              aria-label={t.send}
              className="min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] px-3 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
            >
              {streaming ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="w-4 h-4" aria-hidden="true" />
              )}
              {isFullscreen && <span className="hidden sm:inline">{t.send}</span>}
            </button>
          </form>
      </>
    </>
  );

  const bottomOffsetClass =
    'bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-[calc(1.5rem+env(safe-area-inset-bottom))]';

  let overlayContent: ReactNode;

  // FULLSCREEN VIEW WITH LEFT BACK BUTTON
  if (widgetState === 'fullscreen') {
    overlayContent = (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.title}
        className="pointer-events-auto fixed inset-0 bg-slate-50 dark:bg-slate-950 flex flex-col"
      >
        {/* Top Fullscreen Bar with Left Back Button */}
        <header className="h-16 px-4 sm:px-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setWidgetState(openedDirectlyFullscreen ? 'ball' : 'popup');
                setOpenedDirectlyFullscreen(false);
              }}
              className="min-h-[34px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>{tr(language, '返回', 'Back', 'Kembali')}</span>
            </button>

            <div className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 hidden sm:flex items-center justify-center text-teal-700 dark:text-teal-400 bg-slate-50 dark:bg-slate-800 shrink-0">
              <UserCheck className="w-4 h-4" aria-hidden="true" />
            </div>

            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {t.title}
              </h2>
              <p className="text-[11px] text-teal-700 dark:text-teal-400 truncate">{roleLabel}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              disabled={streaming}
              onClick={handleResetChat}
              title={t.newSession}
              aria-label={t.newSession}
              className="min-h-[34px] sm:min-h-[38px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t.newSession}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpenedDirectlyFullscreen(false);
                setWidgetState('popup');
              }}
              aria-label={tr(language, '退出全屏', 'Exit fullscreen', 'Keluar skrin penuh')}
              className="min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400"
            >
              <Minimize2 className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                setOpenedDirectlyFullscreen(false);
                setWidgetState('ball');
              }}
              aria-label={tr(language, '收起为悬浮球', 'Close to floating ball', 'Tutup ke butang terapung')}
              className="min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-red-600"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="flex-1 max-w-5xl xl:max-w-6xl w-full mx-auto flex flex-col overflow-hidden bg-white dark:bg-slate-900 border-x border-slate-200 dark:border-slate-800">
          {renderConversationBody(true)}
        </div>
      </div>
    );
  } else if (widgetState === 'popup') {
    // RESPONSIVE POPUP PANEL ON MOBILE & WORKSPACE PANEL ON DESKTOP
    overlayContent = (
      <div
        role="dialog"
        aria-modal="false"
        aria-label="AI Job Coach"
        data-dock-side={effectiveDockSide}
        className={`pointer-events-auto absolute ${bottomOffsetClass} ${sidePositionClass} w-[calc(100vw-2rem-env(safe-area-inset-left)-env(safe-area-inset-right))] max-w-[390px] h-[min(64vh,calc(100dvh-8.5rem))] min-h-[min(360px,calc(100dvh-8.5rem))] max-h-[calc(100dvh-8.5rem)] md:w-[500px] md:max-w-[calc(100vw-3rem)] md:h-[min(600px,calc(100dvh-6rem))] md:max-h-[calc(100dvh-6rem)] xl:w-[580px] xl:h-[min(660px,calc(100dvh-5rem))] xl:max-h-[calc(100dvh-5rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden`}
      >
        {/* Popup Header with Mode Switcher, Fullscreen & New Chat Buttons */}
        <div className="px-3 py-2.5 sm:px-4 sm:py-3 bg-teal-700 dark:bg-teal-800 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="hidden sm:flex w-8 h-8 rounded-xl bg-white/15 items-center justify-center shrink-0">
              <Bot className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-xs sm:text-sm font-semibold truncate">
                {t.title}
              </p>
              <p className="hidden sm:block text-[11px] text-teal-100 truncate">
                {jobPrepProfile ? jobPrepProfile.jobTitle : roleLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                disabled={streaming}
                onClick={handleResetChat}
                title={t.newSession}
                aria-label={t.newSession}
                className="min-h-[30px] min-w-[30px] sm:min-h-[34px] sm:min-w-[34px] inline-flex items-center justify-center rounded-lg bg-white/15 hover:bg-white/25 transition-colors disabled:opacity-50"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setWidgetState('fullscreen')}
              className="min-h-[30px] sm:min-h-[34px] inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-medium transition-colors"
              aria-label={tr(language, '开全屏', 'Fullscreen', 'Skrin penuh')}
            >
              <Maximize2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{tr(language, '全屏', 'Full', 'Penuh')}</span>
            </button>

            <button
              type="button"
              onClick={() => setWidgetState('ball')}
              aria-label={tr(language, '收起', 'Minimize', 'Kecilkan')}
              className="min-h-[30px] min-w-[30px] sm:min-h-[34px] sm:min-w-[34px] inline-flex items-center justify-center rounded-lg hover:bg-white/20 transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {renderConversationBody(false)}
      </div>
    );
  } else {
    // FLOATING HORIZONTALLY-DRAGGABLE AI JOB COACH BUTTON (SNAPS LEFT OR RIGHT)
    overlayContent = (
      <div
        ref={launcherContainerRef}
        style={dragX !== null ? { left: `${dragX}px` } : undefined}
        className={`pointer-events-auto absolute ${bottomOffsetClass} ${
          dragX !== null ? '' : sidePositionClass
        }`}
      >
        <button
          type="button"
          onClick={handleBallClick}
          onPointerDown={handleBallPointerDown}
          onPointerMove={handleBallPointerMove}
          onPointerUp={handleBallPointerUp}
          onPointerCancel={handleBallPointerCancel}
          aria-label="AI Job Coach"
          title="AI Job Coach"
          data-dock-side={effectiveDockSide}
          data-dragging={dragX !== null ? 'true' : 'false'}
          className="touch-none select-none h-12 w-12 sm:w-auto sm:h-12 sm:px-4 rounded-full bg-teal-700 hover:bg-teal-800 dark:bg-teal-700 dark:hover:bg-teal-600 border border-teal-500/40 text-white shadow-lg flex items-center justify-center gap-2 cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:focus-visible:ring-teal-300 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950 transition-colors"
        >
          <Bot className="w-5 h-5 shrink-0 pointer-events-none" aria-hidden="true" />
          <span className="hidden sm:inline text-sm font-semibold whitespace-nowrap pointer-events-none">
            AI Job Coach
          </span>
        </button>
      </div>
    );
  }

  const portalShell = (
    <div className="no-print fixed inset-0 z-[60] pointer-events-none">
      {overlayContent}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(portalShell, document.body) : portalShell;
}
