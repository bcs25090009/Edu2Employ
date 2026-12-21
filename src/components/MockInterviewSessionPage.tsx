import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  FileCheck2,
  Info,
  Loader2,
  MessageSquare,
  MessageSquarePlus,
  Mic,
  MicOff,
  Pause,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { INTERVIEW_DIFFICULTY_OPTIONS } from '../data/industryRoles';
import { tr, UI_COPY } from '../i18n';
import {
  InterviewCategory,
  InterviewEvaluation,
  InterviewHistoryItem,
  InterviewPracticeStatus,
  InterviewQuestion,
  InterviewQuestionSlot,
  InterviewRoundResult,
  InterviewSaveStatus,
  InterviewSessionReport,
  Language,
  MockInterviewSession,
  MockInterviewSettings,
  SavedJobPrepProfile,
  SimplifiedInterviewQuestion,
} from '../types';
import {
  deriveQuestionProgression,
  getMockInterviewSessionById,
  saveMockInterviewSession,
} from '../utils/interviewSessionStore';
import { buildCompactFeedbackViewModel } from '../utils/feedbackFormatting';
import { isValidJobPrepProfile, toCompactJobPrepContext } from '../utils/jobPrepUtils';
import {
  canCompleteSpeakingPractice,
  checkMicrophoneAccess,
  classifyMicrophoneError,
  completeSpeakingPractice,
  createInitialSpeakingState,
  recordSuccessfulSpeakingAttempt,
  selectPractiseLater,
  selectPractiseSpeakingNow,
  SpeakingPracticeChoice,
  validateCapturedSpeechAttempt,
} from '../utils/speakingPractice';
import {
  isTtsSupported,
  localizeAiErrorMessage,
  postJsonWithAiRetry,
  postSseJson,
  stopTts,
  ttsController,
} from '../utils/streamAndSpeech';
import { TtsPlaybackBar } from './TtsPlaybackBar';

const ROUND_SCHEDULES: Record<3 | 5 | 10, Array<Exclude<InterviewCategory, 'random'>>> = {
  3: ['technical', 'debugging', 'workplace'],
  5: ['technical', 'debugging', 'behavioral', 'technical', 'workplace'],
  10: [
    'technical',
    'debugging',
    'behavioral',
    'workplace',
    'technical',
    'debugging',
    'behavioral',
    'workplace',
    'technical',
    'workplace',
  ],
};

const TEXT_DEBOUNCE_MS = 450;
const RETRY_DELAYS_MS = [1500, 3000, 5000];

interface MockInterviewSessionPageProps {
  sessionId: string;
  language: Language;
  simpleLanguage?: boolean;
  defaultTts?: boolean;
  history: InterviewHistoryItem[];
  jobPrepProfile?: SavedJobPrepProfile | null;
  onSaveHistory: (item: InterviewHistoryItem) => void;
  onUpdateHistoryItem?: (id: string, patch: Partial<InterviewHistoryItem>) => void;
  onSessionUpdated?: (session: MockInterviewSession) => void;
  onExitToLanding: () => void;
  returnDestination?: 'interview_platform' | 'job_prep';
  onStartNewSession?: (settings: MockInterviewSettings) => void;
}

function formatSavedTime(iso: string | null, language: Language): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString(
      language === 'zh' ? 'zh-CN' : language === 'ms' ? 'ms-MY' : 'en-US',
      { hour: '2-digit', minute: '2-digit' },
    );
  } catch {
    return '';
  }
}

function getMainQuestionCountUpTo(slots: InterviewQuestionSlot[], index: number): number {
  let count = 0;
  const maxIdx = Math.min(index, slots.length - 1);
  for (let i = 0; i <= maxIdx; i++) {
    if (!slots[i]?.question?.isFollowUp) {
      count += 1;
    }
  }
  return Math.max(1, count);
}

function countAllMainQuestions(slots: InterviewQuestionSlot[]): number {
  return slots.filter((s) => !s.question.isFollowUp).length;
}

function formatTimerClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function MockInterviewSessionPage({
  sessionId,
  language,
  simpleLanguage = false,
  defaultTts = false,
  history,
  jobPrepProfile = null,
  onSaveHistory,
  onUpdateHistoryItem,
  onSessionUpdated,
  onExitToLanding,
  returnDestination = 'interview_platform',
  onStartNewSession,
}: MockInterviewSessionPageProps) {
  const t = UI_COPY[language].interview;

  const initialSession = useMemo(() => getMockInterviewSessionById(sessionId), [sessionId]);

  const [session, setSession] = useState<MockInterviewSession | null>(() => initialSession);
  const sessionRef = useRef<MockInterviewSession | null>(initialSession);
  sessionRef.current = session;

  // Save state & retry machinery
  const [saveStatus, setSaveStatus] = useState<InterviewSaveStatus>(() =>
    initialSession?.lastSavedAt ? 'saved' : 'idle',
  );
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(
    () => initialSession?.lastSavedAt ?? null,
  );
  const [saveErrorDetail, setSaveErrorDetail] = useState<string | null>(null);
  const [exitingSaving, setExitingSaving] = useState(false);
  const [exitFailedModalOpen, setExitFailedModalOpen] = useState(false);
  const [restoredNoticeVisible, setRestoredNoticeVisible] = useState<boolean>(() =>
    Boolean(initialSession && initialSession.slots.length > 0 && initialSession.status === 'in_progress'),
  );

  const debounceTimerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const retryAttemptRef = useRef(0);
  const dirtyRef = useRef(false);
  const mountedRef = useRef(true);
  const initialFetchTriggeredRef = useRef<string | null>(null);

  // UI controls per active screen
  const [voiceReadout, setVoiceReadout] = useState<boolean>(
    () => initialSession?.settings?.voiceReadout ?? defaultTts,
  );
  const [showUnderstandingGuide, setShowUnderstandingGuide] = useState(false);
  const [simplifyingQuestion, setSimplifyingQuestion] = useState(false);
  const [simplifyError, setSimplifyError] = useState<string | null>(null);
  const [showWhyAsked, setShowWhyAsked] = useState(false);
  const [copiedExample, setCopiedExample] = useState(false);

  // Async operation flags
  const [loadingQuestion, setLoadingQuestion] = useState(false);
  const [loadingFollowup, setLoadingFollowup] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Speaking Practice transient state (persisted fields live on the slot)
  const [speakingMicError, setSpeakingMicError] = useState<string | null>(null);
  const [speakingCheckingMic, setSpeakingCheckingMic] = useState(false);
  const [isSpeakingPracticeListening, setIsSpeakingPracticeListening] = useState(false);
  const [loadingSuggestedAnswer, setLoadingSuggestedAnswer] = useState(false);
  const [suggestedAnswerError, setSuggestedAnswerError] = useState<string | null>(null);
  const speakingStopAttemptRef = useRef<(() => void) | null>(null);

  // Report & Detailed Feedback UI state (detailed sections start collapsed by default)
  const [expandedReportRound, setExpandedReportRound] = useState<number | null>(0);
  const [expandedFeedbackSections, setExpandedFeedbackSections] = useState({
    strengths: false,
    improvements: false,
    example: false,
    suggestions: false,
  });
  const [revisitSpeakingSlotIdx, setRevisitSpeakingSlotIdx] = useState<number | null>(null);

  // Realistic Mode pace & conversational UI state
  const [isPaused, setIsPaused] = useState(false);
  const [questionElapsedSeconds, setQuestionElapsedSeconds] = useState(0);
  const [dismissedNaturalReminder, setDismissedNaturalReminder] = useState(false);
  const [showPriorConversation, setShowPriorConversation] = useState(false);
  const [copiedSuggestedIdx, setCopiedSuggestedIdx] = useState<number | null>(null);

  // Dictation & scroll refs
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const evaluationSectionRef = useRef<HTMLDivElement | null>(null);

  const toggleFeedbackPanel = (key: 'strengths' | 'improvements' | 'example' | 'suggestions') => {
    setExpandedFeedbackSections((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  // Re-sync if sessionId prop switches
  useEffect(() => {
    const loaded = getMockInterviewSessionById(sessionId);
    setSession(loaded);
    sessionRef.current = loaded;
    setSaveStatus(loaded?.lastSavedAt ? 'saved' : 'idle');
    setLastSavedAt(loaded?.lastSavedAt ?? null);
    setSaveErrorDetail(null);
    setExitFailedModalOpen(false);
    setError(null);
    setSimplifyError(null);
    setShowUnderstandingGuide(false);
    setShowWhyAsked(false);
    setRevisitSpeakingSlotIdx(null);
    setCopiedExample(false);
    setCopiedSuggestedIdx(null);
    setIsPaused(false);
    setQuestionElapsedSeconds(0);
    setDismissedNaturalReminder(false);
    setShowPriorConversation(false);
    setExpandedFeedbackSections({
      strengths: false,
      improvements: false,
      example: false,
      suggestions: false,
    });
    setRestoredNoticeVisible(
      Boolean(loaded && loaded.slots.length > 0 && loaded.status === 'in_progress'),
    );
  }, [sessionId]);

  const clearDebounceTimer = () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  };

  const clearRetryTimer = () => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  };

  const executeSaveSync = useCallback(
    (candidate?: MockInterviewSession | null): { ok: boolean; savedAt: string | null; error?: string } => {
      const target = candidate ?? sessionRef.current;
      if (!target) {
        return { ok: false, savedAt: null, error: 'No active session.' };
      }
      const res = saveMockInterviewSession(target);
      if (res.ok) {
        dirtyRef.current = false;
        retryAttemptRef.current = 0;
        clearRetryTimer();
        const savedVersion: MockInterviewSession = {
          ...target,
          lastSavedAt: res.savedAt,
          updatedAt: res.savedAt ?? target.updatedAt,
        };
        sessionRef.current = savedVersion;
        if (mountedRef.current) {
          setSaveStatus('saved');
          setLastSavedAt(res.savedAt);
          setSaveErrorDetail(null);
          setSession((prev) =>
            prev && prev.id === savedVersion.id
              ? { ...prev, lastSavedAt: res.savedAt, updatedAt: savedVersion.updatedAt }
              : prev,
          );
        }
        onSessionUpdated?.(savedVersion);
        return res;
      }

      if (mountedRef.current) {
        setSaveStatus('error');
        setSaveErrorDetail(res.error || 'Storage write failed.');
      }

      // Schedule automatic background retry on transient failure
      clearRetryTimer();
      const attemptIdx = Math.min(retryAttemptRef.current, RETRY_DELAYS_MS.length - 1);
      const delay = RETRY_DELAYS_MS[attemptIdx];
      retryAttemptRef.current += 1;
      retryTimerRef.current = window.setTimeout(() => {
        if (!mountedRef.current) return;
        setSaveStatus('retrying');
        executeSaveSync(sessionRef.current);
      }, delay);

      return res;
    },
    [onSessionUpdated],
  );

  const commitSessionUpdate = useCallback(
    (
      updater: (prev: MockInterviewSession) => MockInterviewSession,
      mode: 'immediate' | 'debounced' = 'immediate',
    ) => {
      const current = sessionRef.current;
      if (!current) return;
      const next: MockInterviewSession = {
        ...updater(current),
        updatedAt: new Date().toISOString(),
      };
      sessionRef.current = next;
      setSession(next);
      dirtyRef.current = true;
      setSaveStatus('saving');

      if (mode === 'immediate') {
        clearDebounceTimer();
        executeSaveSync(next);
      } else {
        clearDebounceTimer();
        debounceTimerRef.current = window.setTimeout(() => {
          debounceTimerRef.current = null;
          executeSaveSync(sessionRef.current);
        }, TEXT_DEBOUNCE_MS);
      }
    },
    [executeSaveSync],
  );

  // Protect against accidental refresh / navigation / tab closure
  useEffect(() => {
    mountedRef.current = true;

    const flushOnHide = () => {
      clearDebounceTimer();
      if (sessionRef.current) {
        executeSaveSync(sessionRef.current);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushOnHide();
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      clearDebounceTimer();
      if (sessionRef.current && sessionRef.current.status === 'in_progress') {
        const res = saveMockInterviewSession(sessionRef.current);
        if (!res.ok) {
          e.preventDefault();
          e.returnValue = '';
        }
      }
    };

    window.addEventListener('pagehide', flushOnHide);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      mountedRef.current = false;
      clearDebounceTimer();
      clearRetryTimer();
      if (sessionRef.current && dirtyRef.current) {
        saveMockInterviewSession(sessionRef.current);
      }
      window.removeEventListener('pagehide', flushOnHide);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore already-stopped recognition
      }
      speakingStopAttemptRef.current?.();
      speakingStopAttemptRef.current = null;
      stopTts();
    };
  }, [executeSaveSync]);

  // Derived active context
  const validLiveJobPrep = isValidJobPrepProfile(jobPrepProfile) ? jobPrepProfile : null;
  const compactJobContext = useMemo(() => {
    if (session?.jobProfileRef?.compactJobContext) {
      return session.jobProfileRef.compactJobContext;
    }
    return toCompactJobPrepContext(validLiveJobPrep);
  }, [session?.jobProfileRef?.compactJobContext, validLiveJobPrep]);

  const activeTargetLabel = useMemo(() => {
    if (!session) return '';
    const title = (session.targetJobTitle || session.jobProfileRef.jobTitle || '').trim();
    const company = (session.jobProfileRef.companyName || '').trim();
    return company ? `${title} · ${company}` : title;
  }, [session]);

  const activeRoleForApi = useMemo(() => {
    if (!session) return '';
    return (session.targetJobTitle || session.jobProfileRef.jobTitle || '').trim();
  }, [session]);

  const isTechRoleFromContext = useMemo(() => {
    const text = [
      activeRoleForApi,
      ...(compactJobContext?.requiredTechnicalSkills ?? []),
      ...(compactJobContext?.toolsAndTechnologies ?? []),
    ]
      .join(' ')
      .toLowerCase();
    return /\b(software|developer|programmer|engineer|python|java|javascript|typescript|sql|react|node|qa|tester|data analyst|cyber|devops|cloud|it support)\b/.test(
      text,
    );
  }, [activeRoleForApi, compactJobContext]);

  const currentSlotIndex = session?.currentQuestionIndex ?? 0;

  // Reset detailed feedback disclosures to collapsed whenever moving to another question
  useEffect(() => {
    setExpandedFeedbackSections({
      strengths: false,
      improvements: false,
      example: false,
      suggestions: false,
    });
    setCopiedExample(false);
  }, [currentSlotIndex]);
  const currentSlot = session?.slots?.[currentSlotIndex] ?? null;
  const currentQuestion = currentSlot?.question ?? null;
  const currentAnswer = currentSlot?.answer ?? '';
  const currentEvaluation = currentSlot?.evaluation ?? null;
  const currentSpeakingStatus = currentSlot?.speakingStatus ?? 'not_started';
  const currentSpeakingChoice = currentSlot?.speakingChoice ?? 'none';
  const currentSpeakingAttemptCount = currentSlot?.speakingAttemptCount ?? 0;
  const currentSpeakingAnswerSource = currentSlot?.speakingAnswerSource ?? 'own';
  const currentSpeakingTranscript = currentSlot?.speakingTranscript ?? '';
  const currentSuggestedAnswer = currentSlot?.aiSuggestedAnswer ?? '';

  const settings = session?.settings;
  const practiceMode = settings?.practiceMode ?? 'practice';
  const isRealisticMode = practiceMode === 'realistic';
  const paceMode = settings?.paceMode ?? 'natural';
  const paceTimeLimitSeconds = settings?.paceTimeLimitSeconds ?? 120;
  const sessionMode = settings?.sessionMode ?? 'full_mock';
  const totalRounds = settings?.totalRounds ?? 5;
  const difficulty = settings?.difficulty ?? 'beginner';
  const category = settings?.category ?? 'random';

  const selectedDifficultyMeta =
    INTERVIEW_DIFFICULTY_OPTIONS.find((opt) => opt.id === difficulty) ??
    INTERVIEW_DIFFICULTY_OPTIONS[0];

  const getPaceDisplayLabel = (mode: typeof paceMode): string => {
    if (mode === 'relaxed') return tr(language, '轻松节奏', 'Relaxed Pace', 'Rentak Santai');
    if (mode === 'timed') return tr(language, '计时挑战', 'Time Challenge', 'Cabaran Masa');
    return tr(language, '自然节奏', 'Natural Pace', 'Rentak Semula Jadi');
  };

  const getCategoryDisplayLabel = (cat: InterviewCategory): string => {
    if (cat === 'random') {
      return tr(
        language,
        '岗位综合混合（推荐）',
        'Job-Relevant Mix (Recommended)',
        'Campuran Berkaitan Jawatan',
      );
    }
    if (cat === 'technical') {
      return isTechRoleFromContext
        ? tr(language, '技术与工具技能', 'Technical & Tool Skills', 'Kemahiran Teknikal')
        : tr(language, '岗位技能与职责', 'Job Skills & Duties', 'Kemahiran & Tugas Jawatan');
    }
    if (cat === 'debugging') {
      return tr(language, '问题解决能力', 'Problem-Solving Questions', 'Soalan Penyelesaian Masalah');
    }
    if (cat === 'behavioral') {
      return tr(language, '行为与经历问题', 'Behavioural Questions', 'Soalan Tingkah Laku');
    }
    return tr(language, '岗位专项情境', 'Job-Specific Scenarios', 'Situasi Khusus Jawatan');
  };

  const getPlannedCategoryForMainRound = (mainRoundZeroIdx: number): InterviewCategory => {
    if (sessionMode === 'single_drill') return category;
    const schedule = ROUND_SCHEDULES[totalRounds];
    return schedule[mainRoundZeroIdx] ?? 'random';
  };

  const speechSupported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
  const ttsSupported = isTtsSupported();

  const stopSpeaking = () => {
    stopTts();
  };

  const speakQuestion = useCallback(
    (text: string, key = 'interview-question') => {
      if (!ttsSupported || !text.trim()) return;
      void ttsController.play(text, { key, fallbackLang: language });
    },
    [language, ttsSupported],
  );

  const collectRecentQuestions = (s: MockInterviewSession) => {
    return [
      ...s.slots.map((slot) => slot.question.question),
      ...history.slice(0, 4).map((h) => h.question.question),
    ]
      .slice(-6)
      .map((q) => (q.length > 90 ? `${q.slice(0, 90)}...` : q));
  };

  const generateQuestionIntoSlot = useCallback(
    async (targetMode: 'append_next' | 'replace_current', plannedCat: InterviewCategory, roundNumberOneBased?: number) => {
      const currentSess = sessionRef.current;
      if (!currentSess || loadingQuestion) return;
      if (!compactJobContext && !activeRoleForApi) {
        setError(
          tr(
            language,
            '未找到目标职位资料，请返回设置目标职位。',
            'Target job profile is missing. Please return to setup.',
            'Profil jawatan sasaran tiada. Sila kembali ke tetapan.',
          ),
        );
        return;
      }

      setLoadingQuestion(true);
      setError(null);
      setSimplifyError(null);
      setShowWhyAsked(false);
      setShowUnderstandingGuide(false);
      setSpeakingMicError(null);
      setSuggestedAnswerError(null);
      speakingStopAttemptRef.current?.();
      speakingStopAttemptRef.current = null;
      setIsSpeakingPracticeListening(false);
      stopTts();

      const prevSlotsSnapshot = currentSess.slots;
      const prevIndexSnapshot = currentSess.currentQuestionIndex;
      const activeSessionIdSnapshot = currentSess.id;
      let streamAbortedOrFailed = false;

      try {
        const recentQuestions = collectRecentQuestions(currentSess);
        const draftId = `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const fallbackCat = (plannedCat === 'random' ? 'technical' : plannedCat) as Exclude<
          InterviewCategory,
          'random'
        >;
        const targetIndex =
          targetMode === 'replace_current' && currentSess.slots.length > 0
            ? currentSess.currentQuestionIndex
            : currentSess.slots.length;

        const data = await postSseJson<{
          question: string;
          literalMeaning: string;
          structureSteps?: string[];
          keyConcepts?: string[];
          resolvedCategory?: Exclude<InterviewCategory, 'random'>;
        }>(
          '/api/interview/question',
          {
            role: activeRoleForApi,
            difficulty: currentSess.settings.difficulty,
            category: plannedCat,
            language,
            simpleLanguage,
            previousQuestions: recentQuestions,
            roundNumber:
              currentSess.settings.sessionMode === 'full_mock' ? roundNumberOneBased : undefined,
            totalRounds:
              currentSess.settings.sessionMode === 'full_mock'
                ? currentSess.settings.totalRounds
                : undefined,
            jobPrepContext: compactJobContext,
          },
          (partial) => {
            if (streamAbortedOrFailed) return;
            if (!partial.question && !partial.literalMeaning) return;
            const streamQuestion: InterviewQuestion = {
              id: draftId,
              role: activeTargetLabel,
              difficulty: currentSess.settings.difficulty,
              category: partial.resolvedCategory || fallbackCat,
              question: partial.question || '',
              literalMeaning: partial.literalMeaning || '',
              structureSteps: Array.isArray(partial.structureSteps) ? partial.structureSteps : [],
              keyConcepts: Array.isArray(partial.keyConcepts) ? partial.keyConcepts : [],
            };
            setSession((prev) => {
              if (!prev || prev.id !== activeSessionIdSnapshot) return prev;
              const nextSlots = [...prev.slots];
              const existingSlot = nextSlots[targetIndex];
              nextSlots[targetIndex] = {
                slotId: draftId,
                question: streamQuestion,
                answer: existingSlot && targetMode === 'replace_current' ? '' : existingSlot?.answer ?? '',
                writtenAnswerSubmitted: false,
                evaluation: null,
                writtenStatus: 'not_started',
                speakingStatus: 'not_started',
                speakingChoice: 'none',
                speakingAttemptCount: 0,
                speakingAnswerSource: 'own',
                speakingTranscript: '',
                speakingCompletedAt: null,
                progressionStatus: 'awaiting_written',
                nextQuestionUnlocked: false,
                historyId: null,
              };
              const updated = {
                ...prev,
                slots: nextSlots,
                currentQuestionIndex: targetIndex,
              };
              sessionRef.current = updated;
              return updated;
            });
          },
        );

        if (!data.question || !data.question.trim()) {
          throw new Error('Could not generate a valid interview question. Please try again.');
        }

        const resolvedCategory = (data.resolvedCategory || fallbackCat) as Exclude<
          InterviewCategory,
          'random'
        >;

        const finalQuestion: InterviewQuestion = {
          id: draftId,
          role: activeTargetLabel,
          difficulty: currentSess.settings.difficulty,
          category: resolvedCategory,
          question: data.question.trim(),
          literalMeaning: (data.literalMeaning || '').trim(),
          structureSteps: Array.isArray(data.structureSteps) ? data.structureSteps : [],
          keyConcepts: Array.isArray(data.keyConcepts) ? data.keyConcepts : [],
        };

        const newSlot: InterviewQuestionSlot = {
          slotId: draftId,
          question: finalQuestion,
          answer: '',
          writtenAnswerSubmitted: false,
          evaluation: null,
          writtenStatus: 'not_started',
          speakingStatus: 'not_started',
          speakingChoice: 'none',
          speakingAttemptCount: 0,
          speakingAnswerSource: 'own',
          speakingTranscript: '',
          speakingCompletedAt: null,
          progressionStatus: 'awaiting_written',
          nextQuestionUnlocked: false,
          historyId: null,
        };

        commitSessionUpdate((prev) => {
          const nextSlots = [...prev.slots];
          nextSlots[targetIndex] = newSlot;
          return {
            ...prev,
            status: 'in_progress',
            slots: nextSlots,
            currentQuestionIndex: targetIndex,
          };
        }, 'immediate');

        if (voiceReadout) {
          speakQuestion(finalQuestion.question);
        }
      } catch (err) {
        streamAbortedOrFailed = true;
        setSession((prev) => {
          if (!prev || prev.id !== activeSessionIdSnapshot) return prev;
          const restored = {
            ...prev,
            slots: prevSlotsSnapshot,
            currentQuestionIndex: prevIndexSnapshot,
          };
          sessionRef.current = restored;
          return restored;
        });
        setError(
          localizeAiErrorMessage(err, language, 'Could not load question. Please try again.'),
        );
      } finally {
        if (mountedRef.current) {
          setLoadingQuestion(false);
        }
      }
    },
    [
      activeRoleForApi,
      activeTargetLabel,
      commitSessionUpdate,
      compactJobContext,
      language,
      loadingQuestion,
      simpleLanguage,
      speakQuestion,
      voiceReadout,
    ],
  );

  const generateRealisticTurnIntoSlot = useCallback(
    async (upToIndexExclusive?: number) => {
      const currentSess = sessionRef.current;
      if (!currentSess || loadingQuestion) return;
      if (!compactJobContext && !activeRoleForApi) {
        setError(
          tr(
            language,
            '未找到目标职位资料，请返回设置目标职位。',
            'Target job profile is missing. Please return to setup.',
            'Profil jawatan sasaran tiada. Sila kembali ke tetapan.',
          ),
        );
        return;
      }

      setLoadingQuestion(true);
      setError(null);
      setSimplifyError(null);
      setShowWhyAsked(false);
      setShowUnderstandingGuide(false);
      setSpeakingMicError(null);
      setSuggestedAnswerError(null);
      setQuestionElapsedSeconds(0);
      setDismissedNaturalReminder(false);
      setIsPaused(false);
      speakingStopAttemptRef.current?.();
      speakingStopAttemptRef.current = null;
      setIsSpeakingPracticeListening(false);
      stopTts();

      const prevSlotsSnapshot = currentSess.slots;
      const prevIndexSnapshot = currentSess.currentQuestionIndex;
      const activeSessionIdSnapshot = currentSess.id;
      let streamAbortedOrFailed = false;

      try {
        const prefixSlots =
          typeof upToIndexExclusive === 'number'
            ? currentSess.slots.slice(0, upToIndexExclusive)
            : currentSess.slots;
        const targetIndex = prefixSlots.length;
        const draftId = `q-real-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

        let mainQuestionsAsked = 0;
        let followUpsUsed = 0;
        let consecutiveFollowUps = 0;
        for (const s of prefixSlots) {
          if (s.question.isFollowUp) {
            followUpsUsed += 1;
            consecutiveFollowUps += 1;
          } else {
            mainQuestionsAsked += 1;
            consecutiveFollowUps = 0;
          }
        }

        const conversationHistory = prefixSlots.map((s) => ({
          question: s.question.question,
          answer: s.answer,
          isFollowUp: Boolean(s.question.isFollowUp),
          interviewerReaction: s.interviewerReaction || s.question.interviewerReaction || '',
        }));

        const data = await postSseJson<{
          turnType?: string;
          isFollowUp?: boolean;
          interviewerReaction?: string;
          question: string;
          topicLabel?: string;
          resolvedCategory?: Exclude<InterviewCategory, 'random'>;
        }>(
          '/api/interview/realistic-turn',
          {
            role: activeRoleForApi,
            difficulty: currentSess.settings.difficulty,
            language,
            simpleLanguage,
            jobPrepContext: compactJobContext,
            conversationHistory,
            mainQuestionsAsked,
            totalMainTopics: currentSess.settings.totalRounds,
            consecutiveFollowUps,
            followUpsUsed,
          },
          (partial) => {
            if (streamAbortedOrFailed) return;
            if (!partial.question && !partial.interviewerReaction) return;
            const streamFollowUp = Boolean(partial.isFollowUp || partial.turnType === 'followup');
            const streamReaction = partial.interviewerReaction || '';
            const streamTopic = partial.topicLabel || '';
            const streamQuestion: InterviewQuestion = {
              id: draftId,
              role: activeTargetLabel,
              difficulty: currentSess.settings.difficulty,
              category: partial.resolvedCategory || 'behavioral',
              question: partial.question || '',
              literalMeaning: '',
              structureSteps: [],
              keyConcepts: [],
              isFollowUp: streamFollowUp,
              interviewerReaction: streamReaction,
              topicLabel: streamTopic,
            };
            setSession((prev) => {
              if (!prev || prev.id !== activeSessionIdSnapshot) return prev;
              const nextSlots = [...prev.slots];
              nextSlots[targetIndex] = {
                slotId: draftId,
                question: streamQuestion,
                answer: '',
                writtenAnswerSubmitted: false,
                evaluation: null,
                writtenStatus: 'not_started',
                speakingStatus: 'not_started',
                speakingChoice: 'none',
                speakingAttemptCount: 0,
                speakingAnswerSource: 'own',
                speakingTranscript: '',
                speakingCompletedAt: null,
                progressionStatus: 'awaiting_written',
                nextQuestionUnlocked: false,
                historyId: null,
                interviewerReaction: streamReaction,
                topicLabel: streamTopic,
                parentSlotId:
                  streamFollowUp && targetIndex > 0 ? nextSlots[targetIndex - 1]?.slotId : undefined,
              };
              const updated = {
                ...prev,
                slots: nextSlots,
                currentQuestionIndex: targetIndex,
              };
              sessionRef.current = updated;
              return updated;
            });
          },
        );

        if (!data.question || !data.question.trim()) {
          throw new Error('Could not generate a valid interviewer question. Please try again.');
        }

        const isFollowUp = Boolean(data.isFollowUp || data.turnType === 'followup');
        const reaction = (data.interviewerReaction || '').trim();
        const topicLabel = (data.topicLabel || '').trim() || (isFollowUp ? 'Follow-Up' : 'Interview Topic');
        const resolvedCat = (data.resolvedCategory || 'behavioral') as Exclude<
          InterviewCategory,
          'random'
        >;

        const finalQuestion: InterviewQuestion = {
          id: draftId,
          role: activeTargetLabel,
          difficulty: currentSess.settings.difficulty,
          category: resolvedCat,
          question: data.question.trim(),
          literalMeaning: '',
          structureSteps: [],
          keyConcepts: [],
          isFollowUp,
          interviewerReaction: reaction,
          topicLabel,
        };

        const newSlot: InterviewQuestionSlot = {
          slotId: draftId,
          question: finalQuestion,
          answer: '',
          writtenAnswerSubmitted: false,
          evaluation: null,
          writtenStatus: 'not_started',
          speakingStatus: 'not_started',
          speakingChoice: 'none',
          speakingAttemptCount: 0,
          speakingAnswerSource: 'own',
          speakingTranscript: '',
          speakingCompletedAt: null,
          progressionStatus: 'awaiting_written',
          nextQuestionUnlocked: false,
          historyId: null,
          interviewerReaction: reaction,
          topicLabel,
          parentSlotId:
            isFollowUp && targetIndex > 0 ? prefixSlots[targetIndex - 1]?.slotId : undefined,
        };

        commitSessionUpdate((prev) => {
          const nextSlots = [...prev.slots];
          nextSlots[targetIndex] = newSlot;
          return {
            ...prev,
            status: 'in_progress',
            slots: nextSlots,
            currentQuestionIndex: targetIndex,
          };
        }, 'immediate');

        setQuestionElapsedSeconds(0);
        setDismissedNaturalReminder(false);
        if (voiceReadout) {
          const spoken = reaction ? `${reaction} ${finalQuestion.question}` : finalQuestion.question;
          speakQuestion(spoken);
        }
      } catch (err) {
        streamAbortedOrFailed = true;
        setSession((prev) => {
          if (!prev || prev.id !== activeSessionIdSnapshot) return prev;
          const restored = {
            ...prev,
            slots: prevSlotsSnapshot,
            currentQuestionIndex: prevIndexSnapshot,
          };
          sessionRef.current = restored;
          return restored;
        });
        setError(
          localizeAiErrorMessage(err, language, 'Could not load interviewer response. Please try again.'),
        );
      } finally {
        if (mountedRef.current) {
          setLoadingQuestion(false);
        }
      }
    },
    [
      activeRoleForApi,
      activeTargetLabel,
      commitSessionUpdate,
      compactJobContext,
      language,
      loadingQuestion,
      simpleLanguage,
      speakQuestion,
      voiceReadout,
    ],
  );

  // If brand-new session has 0 slots, generate Question 1 immediately (Practice or Realistic)
  useEffect(() => {
    if (!session || session.slots.length > 0 || session.status === 'completed') return;
    if (initialFetchTriggeredRef.current === session.id) return;
    initialFetchTriggeredRef.current = session.id;
    if (session.settings.practiceMode === 'realistic') {
      void generateRealisticTurnIntoSlot(0);
    } else {
      const firstCat = getPlannedCategoryForMainRound(0);
      void generateQuestionIntoSlot('append_next', firstCat, 1);
    }
  }, [session, generateQuestionIntoSlot, generateRealisticTurnIntoSlot]);

  // Save & Update active slot helper (always maintains valid per-question progression state)
  const updateCurrentSlot = (
    updater: (slot: InterviewQuestionSlot) => InterviewQuestionSlot,
    mode: 'immediate' | 'debounced' = 'immediate',
  ) => {
    commitSessionUpdate((prev) => {
      const idx = prev.currentQuestionIndex;
      const target = prev.slots[idx];
      if (!target) return prev;
      const updated = updater(target);
      const derived = deriveQuestionProgression(updated);
      const nextSlots = [...prev.slots];
      nextSlots[idx] = {
        ...updated,
        writtenAnswerSubmitted: derived.writtenAnswerSubmitted,
        writtenStatus: derived.writtenAnswerSubmitted
          ? 'completed'
          : updated.answer.trim()
            ? 'in_progress'
            : 'not_started',
        speakingStatus: derived.speakingStatus,
        progressionStatus: derived.progressionStatus,
        nextQuestionUnlocked: derived.nextQuestionUnlocked,
      };
      return {
        ...prev,
        slots: nextSlots,
      };
    }, mode);
  };

  // Previous / Next Question navigation
  const canGoPrevious = currentSlotIndex > 0 && !loadingQuestion && !loadingFollowup && !evaluating;

  const mainRoundNum = session
    ? getMainQuestionCountUpTo(session.slots, currentSlotIndex)
    : 1;
  const totalMainQuestionsGenerated = session ? countAllMainQuestions(session.slots) : 0;
  const hasExistingNextSlot = session ? currentSlotIndex < session.slots.length - 1 : false;
  const isWrittenSubmitted = isRealisticMode
    ? Boolean(currentSlot?.writtenAnswerSubmitted && currentAnswer.trim().length > 0)
    : Boolean(currentSlot?.writtenAnswerSubmitted && currentAnswer.trim().length > 0 && currentEvaluation);
  const hasResolvedSpeakingPractice =
    currentSpeakingStatus === 'completed' ||
    currentSpeakingStatus === 'skipped' ||
    currentSpeakingChoice === 'later';
  const isNextUnlockedForCurrent = Boolean(
    currentSlot?.nextQuestionUnlocked &&
      isWrittenSubmitted &&
      hasResolvedSpeakingPractice,
  );
  const canGenerateAnotherNext =
    session?.status !== 'completed' &&
    (isRealisticMode || sessionMode === 'full_mock' ? totalMainQuestionsGenerated < totalRounds : true);
  const canGoNext =
    Boolean(session) &&
    !loadingQuestion &&
    !loadingFollowup &&
    !evaluating &&
    isNextUnlockedForCurrent &&
    (hasExistingNextSlot || canGenerateAnotherNext);

  const isFinalMainRound =
    (isRealisticMode || sessionMode === 'full_mock') &&
    mainRoundNum >= totalRounds &&
    !hasExistingNextSlot;

  const canCompleteSessionNow =
    Boolean(session) &&
    session?.status !== 'completed' &&
    isNextUnlockedForCurrent &&
    (isFinalMainRound || (!isRealisticMode && sessionMode === 'single_drill'));

  // Reset pace timer whenever switching questions; tick quietly only in active Realistic Mode
  useEffect(() => {
    setQuestionElapsedSeconds(0);
    setDismissedNaturalReminder(false);
  }, [currentSlotIndex, currentQuestion?.id]);

  useEffect(() => {
    if (
      !isRealisticMode ||
      !session ||
      session.status === 'completed' ||
      !currentQuestion ||
      isWrittenSubmitted ||
      isPaused ||
      loadingQuestion ||
      evaluating
    ) {
      return;
    }
    const timerId = window.setInterval(() => {
      setQuestionElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [
    isRealisticMode,
    session,
    currentQuestion,
    isWrittenSubmitted,
    isPaused,
    loadingQuestion,
    evaluating,
  ]);

  const handlePreviousQuestion = () => {
    if (!session || currentSlotIndex <= 0) return;
    stopSpeaking();
    recognitionRef.current?.stop();
    speakingStopAttemptRef.current?.();
    speakingStopAttemptRef.current = null;
    setIsListening(false);
    setIsSpeakingPracticeListening(false);
    setError(null);
    setSimplifyError(null);
    setShowWhyAsked(false);
    setShowUnderstandingGuide(false);
    setSpeakingMicError(null);
    setSuggestedAnswerError(null);
    setRestoredNoticeVisible(false);

    commitSessionUpdate(
      (prev) => ({
        ...prev,
        currentQuestionIndex: Math.max(0, prev.currentQuestionIndex - 1),
      }),
      'immediate',
    );
  };

  const handleNextQuestion = async () => {
    const currentSess = sessionRef.current;
    if (!currentSess || loadingQuestion || loadingFollowup || evaluating) return;
    const activeSlot = currentSess.slots[currentSess.currentQuestionIndex];
    if (!activeSlot) return;
    const isSessRealistic = (currentSess.settings.practiceMode ?? 'practice') === 'realistic';
    const derived = deriveQuestionProgression(activeSlot);
    if (!derived.nextQuestionUnlocked) return;
    if (isSessRealistic) {
      if (!activeSlot.writtenAnswerSubmitted || !activeSlot.answer.trim()) return;
    } else if (!activeSlot.evaluation) {
      return;
    }
    stopSpeaking();
    recognitionRef.current?.stop();
    speakingStopAttemptRef.current?.();
    speakingStopAttemptRef.current = null;
    setIsListening(false);
    setIsSpeakingPracticeListening(false);
    setError(null);
    setSimplifyError(null);
    setShowWhyAsked(false);
    setShowUnderstandingGuide(false);
    setSpeakingMicError(null);
    setSuggestedAnswerError(null);
    setRestoredNoticeVisible(false);

    // Clear debounce & save current question state before moving
    clearDebounceTimer();
    executeSaveSync(currentSess);

    if (currentSess.currentQuestionIndex < currentSess.slots.length - 1) {
      commitSessionUpdate(
        (prev) => ({
          ...prev,
          currentQuestionIndex: Math.min(prev.slots.length - 1, prev.currentQuestionIndex + 1),
        }),
        'immediate',
      );
      return;
    }

    const nextMainZeroIdx = countAllMainQuestions(currentSess.slots);
    if (
      (isSessRealistic || currentSess.settings.sessionMode === 'full_mock') &&
      nextMainZeroIdx >= currentSess.settings.totalRounds
    ) {
      return;
    }

    if (isSessRealistic) {
      await generateRealisticTurnIntoSlot(currentSess.slots.length);
    } else {
      const nextCat = getPlannedCategoryForMainRound(nextMainZeroIdx);
      await generateQuestionIntoSlot('append_next', nextCat, nextMainZeroIdx + 1);
    }
  };

  // Simplify question
  const handleSimplifyQuestion = async () => {
    if (!currentQuestion || !session || simplifyingQuestion || loadingQuestion) return;
    if (session.simplifiedMap[currentQuestion.id]) {
      setShowWhyAsked((v) => !v);
      return;
    }

    setSimplifyingQuestion(true);
    setSimplifyError(null);

    try {
      const payload = await postJsonWithAiRetry<Partial<SimplifiedInterviewQuestion>>(
        '/api/interview/simplify',
        {
          question: currentQuestion.question,
          role: activeRoleForApi,
          language,
        },
        { fallbackError: 'Could not simplify this question.' },
      );

      const result: SimplifiedInterviewQuestion = {
        easierQuestion: (payload.easierQuestion || '').trim() || currentQuestion.question,
        wantsToKnow: (payload.wantsToKnow || '').trim() || currentQuestion.literalMeaning,
        guidingPoints:
          Array.isArray(payload.guidingPoints) && payload.guidingPoints.length > 0
            ? payload.guidingPoints.slice(0, 3)
            : currentQuestion.structureSteps.slice(0, 3),
      };

      commitSessionUpdate(
        (prev) => ({
          ...prev,
          simplifiedMap: {
            ...prev.simplifiedMap,
            [currentQuestion.id]: result,
          },
        }),
        'immediate',
      );
      setShowWhyAsked(false);
    } catch (err) {
      setSimplifyError(
        localizeAiErrorMessage(
          err,
          language,
          tr(
            language,
            '简化题目失败，请点击重试。',
            'Could not simplify the question. Please try again.',
            'Gagal memudahkan soalan. Sila cuba lagi.',
          ),
        ),
      );
    } finally {
      if (mountedRef.current) {
        setSimplifyingQuestion(false);
      }
    }
  };

  // Submit / Evaluate written answer (mode-aware: Realistic records silently without mid-interview coaching)
  const evaluateCurrentAnswer = async (): Promise<InterviewEvaluation | null> => {
    const activeSess = sessionRef.current;
    const slot = activeSess?.slots[activeSess.currentQuestionIndex];
    if (!slot || evaluating || loadingQuestion) return null;
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    }
    const finalAnswer = slot.answer.trim();
    if (!finalAnswer) {
      setError(
        tr(
          language,
          '请先输入你的回答，再点击提交。',
          'Please write or speak your answer before submitting.',
          'Sila tulis atau sebutkan jawapan anda sebelum menghantar.',
        ),
      );
      return null;
    }

    const targetSlotIndex = activeSess.currentQuestionIndex;
    const isSessRealistic = (activeSess.settings.practiceMode ?? 'practice') === 'realistic';

    if (isSessRealistic) {
      setError(null);
      clearDebounceTimer();
      commitSessionUpdate(
        (prev) => ({
          ...prev,
          slots: prev.slots.map((s, idx) => {
            if (idx !== targetSlotIndex) return s;
            const updatedSlot: InterviewQuestionSlot = {
              ...s,
              answer: finalAnswer,
              writtenAnswerSubmitted: true,
              evaluation: null,
              writtenStatus: 'completed',
              speakingAnswerSource: 'own',
            };
            const derived = deriveQuestionProgression(updatedSlot);
            return {
              ...updatedSlot,
              writtenAnswerSubmitted: derived.writtenAnswerSubmitted,
              speakingStatus: derived.speakingStatus,
              progressionStatus: derived.progressionStatus,
              nextQuestionUnlocked: derived.nextQuestionUnlocked,
            };
          }),
        }),
        'immediate',
      );
      window.requestAnimationFrame(() => {
        window.setTimeout(() => {
          evaluationSectionRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        }, 60);
      });
      return null;
    }

    const previousEvaluation = slot.evaluation;
    const previousWrittenSubmitted = slot.writtenAnswerSubmitted;

    setEvaluating(true);
    setError(null);
    clearDebounceTimer();

    try {
      const evalResult = await postSseJson<InterviewEvaluation>(
        '/api/interview/evaluate',
        {
          role: activeRoleForApi,
          difficulty,
          category: slot.question.category,
          question: slot.question.question,
          answer: finalAnswer,
          language,
          simpleLanguage,
          jobPrepContext: compactJobContext,
        },
        (partial) => {
          const partialScore = typeof partial.score === 'number' ? partial.score : 0;
          const partialEval: InterviewEvaluation = {
            score: partialScore,
            matchesStandard:
              typeof partial.matchesStandard === 'boolean'
                ? partial.matchesStandard
                : partialScore >= 65,
            overallSummary: partial.overallSummary || '',
            strengths: Array.isArray(partial.strengths) ? partial.strengths : [],
            concreteImprovements: Array.isArray(partial.concreteImprovements)
              ? partial.concreteImprovements
              : [],
            polishedExample: partial.polishedExample || '',
            suitableAnswer: partial.suitableAnswer || '',
          };
          setSession((prev) => {
            if (!prev) return prev;
            const nextSlots = prev.slots.map((s, idx) =>
              idx === targetSlotIndex
                ? { ...s, evaluation: partialEval }
                : s,
            );
            return { ...prev, slots: nextSlots };
          });
        },
      );

      const historyId = slot.historyId || `hist-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

      commitSessionUpdate(
        (prev) => ({
          ...prev,
          slots: prev.slots.map((s, idx) => {
            if (idx !== targetSlotIndex) return s;
            const updatedSlot = {
              ...s,
              answer: finalAnswer,
              writtenAnswerSubmitted: true,
              evaluation: evalResult,
              writtenStatus: 'completed' as const,
              historyId,
            };
            const derived = deriveQuestionProgression(updatedSlot);
            return {
              ...updatedSlot,
              writtenAnswerSubmitted: derived.writtenAnswerSubmitted,
              speakingStatus: derived.speakingStatus,
              progressionStatus: derived.progressionStatus,
              nextQuestionUnlocked: derived.nextQuestionUnlocked,
            };
          }),
        }),
        'immediate',
      );

      if (slot.historyId && onUpdateHistoryItem) {
        onUpdateHistoryItem(slot.historyId, {
          answer: finalAnswer,
          evaluation: evalResult,
          writtenStatus: 'completed',
        });
      } else {
        onSaveHistory({
          id: historyId,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          question: slot.question,
          answer: finalAnswer,
          evaluation: evalResult,
          writtenStatus: 'completed',
          speakingStatus: slot.speakingStatus ?? 'not_started',
        });
      }

      window.requestAnimationFrame(() => {
        window.setTimeout(() => {
          evaluationSectionRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        }, 60);
      });

      return evalResult;
    } catch (err) {
      // Restore previous evaluation / submission status if SSE evaluation failed midway
      setSession((prev) => {
        if (!prev) return prev;
        const nextSlots = prev.slots.map((s, idx) =>
          idx === targetSlotIndex
            ? {
                ...s,
                evaluation: previousEvaluation,
                writtenAnswerSubmitted: previousWrittenSubmitted,
              }
            : s,
        );
        return { ...prev, slots: nextSlots };
      });
      setError(
        localizeAiErrorMessage(
          err,
          language,
          tr(
            language,
            '分析失败，你的回答已保留，请重试。',
            'Could not review your answer. Your text is saved — please try again.',
            'Gagal menyemak jawapan anda. Jawapan anda masih disimpan — sila cuba lagi.',
          ),
        ),
      );
      return null;
    } finally {
      if (mountedRef.current) {
        setEvaluating(false);
      }
    }
  };

  // Follow-up Question (inserted as next slot so previous question & answer remain accessible & auto-saved)
  const handleAskFollowUp = async () => {
    const activeSess = sessionRef.current;
    const slot = activeSess?.slots[activeSess.currentQuestionIndex];
    if (!activeSess || !slot || !slot.answer.trim() || loadingFollowup || loadingQuestion || evaluating) {
      return;
    }

    setLoadingFollowup(true);
    setError(null);
    setSimplifyError(null);
    setShowWhyAsked(false);
    stopSpeaking();
    speakingStopAttemptRef.current?.();
    speakingStopAttemptRef.current = null;
    setIsSpeakingPracticeListening(false);
    clearDebounceTimer();
    executeSaveSync(activeSess);

    try {
      const draftId = `q-followup-${Date.now()}`;
      const recentQuestions = collectRecentQuestions(activeSess);

      const data = await postSseJson<{
        question: string;
        literalMeaning: string;
        structureSteps?: string[];
        keyConcepts?: string[];
        resolvedCategory?: Exclude<InterviewCategory, 'random'>;
      }>(
        '/api/interview/followup',
        {
          role: activeRoleForApi,
          difficulty,
          question: slot.question.question,
          answer: slot.answer,
          category: slot.question.category,
          previousQuestions: recentQuestions,
          language,
          simpleLanguage,
          jobPrepContext: compactJobContext,
        },
        () => {
          // Wait until full follow-up JSON is available
        },
      );

      const followUpQ: InterviewQuestion = {
        id: draftId,
        role: activeTargetLabel,
        difficulty,
        category: data.resolvedCategory || slot.question.category,
        question: data.question,
        literalMeaning: data.literalMeaning,
        structureSteps: Array.isArray(data.structureSteps) ? data.structureSteps : [],
        keyConcepts: Array.isArray(data.keyConcepts) ? data.keyConcepts : [],
        isFollowUp: true,
      };

      const followUpSlot: InterviewQuestionSlot = {
        slotId: draftId,
        question: followUpQ,
        answer: '',
        writtenAnswerSubmitted: false,
        evaluation: null,
        writtenStatus: 'not_started',
        speakingStatus: 'not_started',
        speakingChoice: 'none',
        speakingAttemptCount: 0,
        speakingAnswerSource: 'own',
        speakingTranscript: '',
        speakingCompletedAt: null,
        progressionStatus: 'awaiting_written',
        nextQuestionUnlocked: false,
        historyId: null,
        parentSlotId: slot.slotId,
      };

      const insertIdx = activeSess.currentQuestionIndex + 1;

      commitSessionUpdate((prev) => {
        const nextSlots = [...prev.slots];
        nextSlots.splice(insertIdx, 0, followUpSlot);
        return {
          ...prev,
          slots: nextSlots,
          currentQuestionIndex: insertIdx,
        };
      }, 'immediate');

      setShowUnderstandingGuide(false);
      if (voiceReadout) {
        speakQuestion(followUpQ.question);
      }
    } catch (err) {
      setError(
        localizeAiErrorMessage(
          err,
          language,
          tr(
            language,
            '追问生成失败，你的回答仍已保留。',
            'Could not load follow-up question. Your answer is still saved.',
            'Gagal menjana soalan susulan. Jawapan anda masih disimpan.',
          ),
        ),
      );
    } finally {
      if (mountedRef.current) {
        setLoadingFollowup(false);
      }
    }
  };

  // Speech dictation for written answer
  const toggleVoiceInput = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      setIsListening(false);
      return;
    }

    const Win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechCtor = Win.SpeechRecognition || Win.webkitSpeechRecognition;
    if (!SpeechCtor) return;

    const recognition = new SpeechCtor();
    recognition.lang = language === 'zh' ? 'zh-CN' : language === 'ms' ? 'ms-MY' : 'en-US';
    recognition.interimResults = false;
    recognition.continuous = true;

    recognition.onresult = (event) => {
      const lastIdx = event.results.length - 1;
      const transcript = event.results[lastIdx]?.[0]?.transcript || '';
      if (transcript) {
        if (error) setError(null);
        updateCurrentSlot(
          (slot) => ({
            ...slot,
            answer: `${slot.answer ? `${slot.answer} ` : ''}${transcript}`,
            writtenStatus: slot.evaluation ? 'completed' : 'in_progress',
          }),
          'debounced',
        );
      }
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
    } catch (err) {
      recognitionRef.current = null;
      setIsListening(false);
      setError(classifyMicrophoneError(err, language).message);
    }
  };

  // Speaking practice helpers (persist immediately into active slot + history item)
  const syncSpeakingToSlot = (
    nextStatus: InterviewPracticeStatus,
    nextChoice: SpeakingPracticeChoice,
    nextAttemptCount: number,
    extraTranscript?: string,
    targetIdx?: number,
  ) => {
    const activeSess = sessionRef.current;
    if (!activeSess) return;
    const slotIdx = targetIdx ?? activeSess.currentQuestionIndex;
    const targetSlot = activeSess.slots[slotIdx];
    if (!targetSlot) return;

    commitSessionUpdate((prev) => {
      const nextSlots = prev.slots.map((s, idx) => {
        if (idx !== slotIdx) return s;
        const updatedSlot: InterviewQuestionSlot = {
          ...s,
          speakingStatus: nextStatus,
          speakingChoice: nextChoice,
          speakingAttemptCount: nextAttemptCount,
          speakingTranscript:
            extraTranscript !== undefined
              ? s.speakingTranscript
                ? `${s.speakingTranscript}\n${extraTranscript}`
                : extraTranscript
              : s.speakingTranscript,
          speakingCompletedAt:
            nextStatus === 'completed'
              ? s.speakingCompletedAt || new Date().toISOString()
              : nextStatus === 'skipped'
                ? null
                : s.speakingCompletedAt ?? null,
        };
        const derived = deriveQuestionProgression(updatedSlot);
        return {
          ...updatedSlot,
          writtenAnswerSubmitted: derived.writtenAnswerSubmitted,
          speakingStatus: derived.speakingStatus,
          progressionStatus: derived.progressionStatus,
          nextQuestionUnlocked: derived.nextQuestionUnlocked,
        };
      });
      return { ...prev, slots: nextSlots };
    }, 'immediate');

    if (targetSlot.historyId && onUpdateHistoryItem) {
      onUpdateHistoryItem(targetSlot.historyId, { speakingStatus: nextStatus });
    }
  };

  const handleSelectPractiseSpeakingNow = () => {
    setSpeakingMicError(null);
    const next = selectPractiseSpeakingNow({
      status: currentSpeakingStatus,
      choice: currentSpeakingChoice,
      attemptCount: currentSpeakingAttemptCount,
    });
    syncSpeakingToSlot(next.status, next.choice, next.attemptCount);
  };

  const handleSelectPractiseLater = () => {
    speakingStopAttemptRef.current?.();
    speakingStopAttemptRef.current = null;
    setIsSpeakingPracticeListening(false);
    setSpeakingMicError(null);
    const next = selectPractiseLater({
      status: currentSpeakingStatus,
      choice: currentSpeakingChoice,
      attemptCount: currentSpeakingAttemptCount,
    });
    syncSpeakingToSlot(next.status, next.choice, next.attemptCount);
  };

  const handleCompleteSpeakingPractice = () => {
    const currentState = {
      status: currentSpeakingStatus,
      choice: currentSpeakingChoice,
      attemptCount: currentSpeakingAttemptCount,
    };
    if (!canCompleteSpeakingPractice(currentState)) {
      setSpeakingMicError(
        tr(
          language,
          '请先使用麦克风完成至少一次真实开口练习，再点击完成口语练习。',
          'Please complete at least one microphone speaking attempt before completing speaking practice.',
          'Sila lengkapkan sekurang-kurangnya satu cubaan bertutur dengan mikrofon sebelum menyelesaikan latihan ini.',
        ),
      );
      return;
    }
    speakingStopAttemptRef.current?.();
    speakingStopAttemptRef.current = null;
    setIsSpeakingPracticeListening(false);
    setSpeakingMicError(null);
    const next = completeSpeakingPractice(currentState);
    syncSpeakingToSlot(next.status, next.choice, next.attemptCount);
  };

  const fetchSuggestedAnswer = async (forceRegenerate = false) => {
    if (!currentQuestion || loadingSuggestedAnswer) return;
    if (!forceRegenerate && currentSuggestedAnswer) return;

    setLoadingSuggestedAnswer(true);
    setSuggestedAnswerError(null);
    try {
      const payload = await postJsonWithAiRetry<{ suggestedAnswer?: string }>(
        '/api/interview/suggested-answer',
        {
          role: activeRoleForApi,
          difficulty,
          category: currentQuestion.category,
          question: currentQuestion.question,
          language,
          simpleLanguage,
          jobPrepContext: compactJobContext,
        },
        { fallbackError: 'Could not generate a suggested speaking answer.' },
      );
      if (!payload.suggestedAnswer?.trim()) {
        throw new Error('Could not generate a suggested speaking answer.');
      }
      const cleanSuggested = payload.suggestedAnswer.trim();
      updateCurrentSlot(
        (slot) => ({
          ...slot,
          aiSuggestedAnswer: cleanSuggested,
        }),
        'immediate',
      );
    } catch (err) {
      setSuggestedAnswerError(
        localizeAiErrorMessage(
          err,
          language,
          tr(
            language,
            '暂时无法生成 AI 示例回答，你可以先练习“我自己的回答”或点击重试。',
            'Could not generate an AI suggested answer right now. You can practise your own answer or try again.',
            'Gagal menjana jawapan cadangan AI buat masa ini. Anda boleh berlatih dengan jawapan sendiri atau cuba lagi.',
          ),
        ),
      );
    } finally {
      if (mountedRef.current) {
        setLoadingSuggestedAnswer(false);
      }
    }
  };

  const handleSelectSpeakingAnswerSource = (source: 'own' | 'ai') => {
    stopSpeaking();
    setSuggestedAnswerError(null);
    updateCurrentSlot(
      (slot) => ({
        ...slot,
        speakingAnswerSource: source,
      }),
      'immediate',
    );
    if (source === 'ai' && !currentSuggestedAnswer) {
      void fetchSuggestedAnswer(false);
    }
  };

  const toggleSpeakingPracticeMic = async () => {
    if (speakingCheckingMic) return;
    if (isSpeakingPracticeListening) {
      speakingStopAttemptRef.current?.();
      speakingStopAttemptRef.current = null;
      return;
    }

    setSpeakingMicError(null);
    setSpeakingCheckingMic(true);

    const access = await checkMicrophoneAccess(language);
    if (!mountedRef.current) {
      if (access.ok) {
        access.stream.getTracks().forEach((track) => track.stop());
      }
      return;
    }
    setSpeakingCheckingMic(false);

    if (!access.ok) {
      setSpeakingMicError(access.message);
      return;
    }

    const Win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (event: {
          results: ArrayLike<{ isFinal?: boolean; 0?: { transcript?: string } }>;
        }) => void;
        onerror: (event: { error?: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (event: {
          results: ArrayLike<{ isFinal?: boolean; 0?: { transcript?: string } }>;
        }) => void;
        onerror: (event: { error?: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechCtor = Win.SpeechRecognition || Win.webkitSpeechRecognition;

    if (SpeechCtor) {
      access.stream.getTracks().forEach((track) => track.stop());

      let capturedFinal = '';
      let capturedInterim = '';
      let micErrorCode: string | null = null;
      let finalized = false;
      const targetSlotIdx = currentSlotIndex;

      const recognition = new SpeechCtor();
      recognition.lang = language === 'zh' ? 'zh-CN' : language === 'ms' ? 'ms-MY' : 'en-US';
      recognition.interimResults = true;
      recognition.continuous = true;

      const finalizeAttempt = () => {
        if (finalized) return;
        finalized = true;
        speakingStopAttemptRef.current = null;
        if (!mountedRef.current) return;
        setIsSpeakingPracticeListening(false);

        const combinedTranscript = `${capturedFinal} ${capturedInterim}`.trim().replace(/\s+/g, ' ');
        const validation = validateCapturedSpeechAttempt({
          usedSpeechRecognition: true,
          transcript: combinedTranscript,
        });

        if (validation.ok) {
          setSpeakingMicError(null);
          const latestSlot = sessionRef.current?.slots[targetSlotIdx];
          const next = recordSuccessfulSpeakingAttempt({
            status: latestSlot?.speakingStatus ?? 'in_progress',
            choice: 'now',
            attemptCount: latestSlot?.speakingAttemptCount ?? 0,
          });
          syncSpeakingToSlot(
            next.status,
            next.choice,
            next.attemptCount,
            combinedTranscript,
            targetSlotIdx,
          );
          return;
        }

        const classified = classifyMicrophoneError(micErrorCode || 'no-speech', language);
        setSpeakingMicError(classified.message);
      };

      recognition.onresult = (event) => {
        const finals: string[] = [];
        const interims: string[] = [];
        for (let i = 0; i < event.results.length; i++) {
          const item = event.results[i];
          const text = item?.[0]?.transcript?.trim() || '';
          if (!text) continue;
          if (item.isFinal) {
            finals.push(text);
          } else {
            interims.push(text);
          }
        }
        capturedFinal = finals.join(' ');
        capturedInterim = interims.join(' ');
      };

      recognition.onerror = (event) => {
        const code = event?.error || 'audio-capture';
        if (code !== 'aborted') {
          micErrorCode = code;
        }
        if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
          finalizeAttempt();
        }
      };

      recognition.onend = () => finalizeAttempt();

      speakingStopAttemptRef.current = () => {
        try {
          recognition.stop();
        } catch {
          finalizeAttempt();
        }
      };

      try {
        setIsSpeakingPracticeListening(true);
        recognition.start();
      } catch (err) {
        speakingStopAttemptRef.current = null;
        setIsSpeakingPracticeListening(false);
        setSpeakingMicError(classifyMicrophoneError(err, language).message);
      }
      return;
    }

    if (typeof MediaRecorder !== 'undefined') {
      const startedAt = Date.now();
      const chunks: Blob[] = [];
      let hadAudioActivity = false;
      let stopped = false;
      const targetSlotIdx = currentSlotIndex;
      let audioCtx: AudioContext | null = null;
      let meterTimer: number | null = null;

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          audioCtx = new AudioCtx();
          const source = audioCtx.createMediaStreamSource(access.stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 1024;
          source.connect(analyser);
          const data = new Uint8Array(analyser.fftSize);
          meterTimer = window.setInterval(() => {
            analyser.getByteTimeDomainData(data);
            let peak = 0;
            for (let i = 0; i < data.length; i++) {
              const deviation = Math.abs(data[i] - 128) / 128;
              if (deviation > peak) peak = deviation;
            }
            if (peak > 0.02) {
              hadAudioActivity = true;
            }
          }, 90);
        }
      } catch {
        // Ignore AudioContext init failure
      }

      const recorder = new MediaRecorder(access.stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const cleanupRecorderResources = () => {
        if (meterTimer !== null) {
          window.clearInterval(meterTimer);
          meterTimer = null;
        }
        access.stream.getTracks().forEach((track) => track.stop());
        if (audioCtx) {
          void audioCtx.close().catch(() => {});
          audioCtx = null;
        }
      };

      recorder.onstop = () => {
        cleanupRecorderResources();
        speakingStopAttemptRef.current = null;
        if (!mountedRef.current) return;
        setIsSpeakingPracticeListening(false);

        const totalBytes = chunks.reduce((sum, c) => sum + c.size, 0);
        const durationMs = Date.now() - startedAt;
        const validation = validateCapturedSpeechAttempt({
          usedSpeechRecognition: false,
          audioBytes: totalBytes,
          hadAudioActivity,
          durationMs,
        });

        if (validation.ok) {
          setSpeakingMicError(null);
          const latestSlot = sessionRef.current?.slots[targetSlotIdx];
          const next = recordSuccessfulSpeakingAttempt({
            status: latestSlot?.speakingStatus ?? 'in_progress',
            choice: 'now',
            attemptCount: latestSlot?.speakingAttemptCount ?? 0,
          });
          syncSpeakingToSlot(next.status, next.choice, next.attemptCount, undefined, targetSlotIdx);
        } else {
          setSpeakingMicError(classifyMicrophoneError('no-speech', language).message);
        }
      };

      recorder.onerror = () => {
        cleanupRecorderResources();
        speakingStopAttemptRef.current = null;
        if (!mountedRef.current) return;
        setIsSpeakingPracticeListening(false);
        setSpeakingMicError(classifyMicrophoneError('audio-capture', language).message);
      };

      speakingStopAttemptRef.current = () => {
        if (stopped) return;
        stopped = true;
        if (recorder.state !== 'inactive') {
          recorder.stop();
        } else {
          cleanupRecorderResources();
          setIsSpeakingPracticeListening(false);
        }
      };

      try {
        setIsSpeakingPracticeListening(true);
        recorder.start(250);
      } catch (err) {
        cleanupRecorderResources();
        speakingStopAttemptRef.current = null;
        setIsSpeakingPracticeListening(false);
        setSpeakingMicError(classifyMicrophoneError(err, language).message);
      }
      return;
    }

    access.stream.getTracks().forEach((track) => track.stop());
    setSpeakingMicError(
      tr(
        language,
        '当前浏览器不支持麦克风录音或语音识别。你可以选择“稍后再练”。',
        'Your browser does not support microphone recording or speech capture. You can choose "Practise Later".',
        'Pelayar anda tidak menyokong rakaman mikrofon atau pengecaman suara. Anda boleh pilih "Berlatih Kemudian".',
      ),
    );
  };

  // Complete Interview & Generate Final AI Report (Practice Report or Realistic 8-Part Consolidated Summary)
  const handleFinishAndCompleteInterview = async () => {
    const activeSess = sessionRef.current;
    if (!activeSess || generatingReport) return;

    stopSpeaking();
    recognitionRef.current?.stop();
    speakingStopAttemptRef.current?.();
    speakingStopAttemptRef.current = null;
    setIsListening(false);
    setIsSpeakingPracticeListening(false);
    clearDebounceTimer();

    const isSessRealistic = (activeSess.settings.practiceMode ?? 'practice') === 'realistic';
    const current = activeSess.slots[activeSess.currentQuestionIndex];

    if (isSessRealistic) {
      if (current && current.answer.trim() && !current.writtenAnswerSubmitted) {
        await evaluateCurrentAnswer();
      }
      const latestSess = sessionRef.current;
      if (!latestSess) return;
      const answeredSlots = latestSess.slots.filter((s) => s.answer.trim().length > 0);
      if (answeredSlots.length === 0) {
        setError(
          tr(
            language,
            '请至少回答并提交一题后再完成模拟面试。',
            'Please answer and submit at least one question before completing the interview.',
            'Sila jawab dan hantar sekurang-kurangnya satu soalan sebelum menamatkan temu duga.',
          ),
        );
        return;
      }

      setGeneratingReport(true);
      setError(null);

      let finalReport: InterviewSessionReport;
      try {
        finalReport = await postSseJson<InterviewSessionReport>(
          '/api/interview/realistic-summary',
          {
            role: activeRoleForApi,
            difficulty,
            paceMode: latestSess.settings.paceMode ?? 'natural',
            language,
            simpleLanguage,
            jobPrepContext: compactJobContext,
            rounds: answeredSlots.map((s, idx) => ({
              roundIndex: idx + 1,
              isFollowUp: Boolean(s.question.isFollowUp),
              category: s.question.category,
              question: s.question.question,
              answer: s.answer,
              speakingPractised: s.speakingStatus === 'completed',
            })),
          },
          (partial) => {
            if (!partial.readinessLabel && !partial.executiveSummary) return;
            setSession((prev) =>
              prev
                ? {
                    ...prev,
                    report: {
                      isRealisticSummary: true,
                      overallScore:
                        typeof partial.overallScore === 'number' ? partial.overallScore : 72,
                      readinessLabel:
                        partial.readinessLabel ||
                        tr(language, '正在生成综合总结...', 'Creating Interview Summary...', 'Menjana Ringkasan Temu Duga...'),
                      executiveSummary: partial.executiveSummary || '',
                      answerRelevance: partial.answerRelevance || '',
                      communicationClarity: partial.communicationClarity || '',
                      useOfExamples: partial.useOfExamples || '',
                      jobSpecificKnowledge: partial.jobSpecificKnowledge || '',
                      topStrengths: Array.isArray(partial.topStrengths) ? partial.topStrengths : [],
                      priorityImprovements: Array.isArray(partial.priorityImprovements)
                        ? partial.priorityImprovements
                        : [],
                      suggestedImprovedAnswers: Array.isArray(partial.suggestedImprovedAnswers)
                        ? partial.suggestedImprovedAnswers
                        : [],
                      nextPracticeFocus: partial.nextPracticeFocus || '',
                    },
                  }
                : prev,
            );
          },
        );
        finalReport = { ...finalReport, isRealisticSummary: true };
      } catch {
        const avgLen =
          answeredSlots.reduce((sum, s) => sum + s.answer.trim().split(/\s+/).length, 0) /
          answeredSlots.length;
        const estScore = avgLen >= 30 ? 78 : avgLen >= 14 ? 70 : 62;
        finalReport = {
          isRealisticSummary: true,
          overallScore: estScore,
          readinessLabel:
            estScore >= 75
              ? tr(language, '沟通清晰稳健', 'Solid Interview Readiness', 'Kesediaan Temu Duga Baik')
              : tr(language, '持续稳步提升', 'Developing Confidence', 'Membina Keyakinan'),
          executiveSummary: tr(
            language,
            `你已完成本次真实模拟面试，共回答了 ${answeredSlots.length} 个问题。你的回答保持了自然且专注的交流节奏。`,
            `You completed this realistic interview across ${answeredSlots.length} responses, maintaining calm and focused answers throughout the conversation.`,
            `Anda telah melengkapkan temu duga realistik ini dengan ${answeredSlots.length} jawapan yang tenang dan fokus.`,
          ),
          answerRelevance: tr(
            language,
            '你的回答整体围绕面试官提出的核心话题展开。继续在开头先直接回应问题重点，会让相关性更加突出。',
            'Your responses addressed the interviewer’s questions directly. Leading with your main point first makes relevance even clearer.',
            'Jawapan anda menjawab topik utama penemu duga. Memulakan dengan isi utama menjadikan kaitan lebih jelas.',
          ),
          communicationClarity: tr(
            language,
            '你使用了清楚直接的表达方式。分“背景—行动—结果”两三句说明，可以让对方更容易跟上你的思路。',
            'Your explanations were clear and direct. Grouping points into 2–3 short steps helps interviewers follow smoothly.',
            'Penjelasan anda jelas dan terus kepada isi. Menyusun kepada 2–3 langkah ringkas membantu kefahaman.',
          ),
          useOfExamples: tr(
            language,
            '在适当的地方补充具体事例或做法细节，能让你的优势更有说服力。',
            'Adding one concrete example from your studies, projects, or daily tasks will strengthen supporting detail.',
            'Menambah satu contoh konkrit daripada pengajian atau tugasan harian akan menguatkan jawapan anda.',
          ),
          jobSpecificKnowledge: tr(
            language,
            `你的回答体现了与目标职位 ${activeTargetLabel || activeRoleForApi} 相关的实际理解。复习职位描述中的核心职责与工具名称会更有帮助。`,
            `Your answers showed practical awareness of ${activeTargetLabel || activeRoleForApi}. Reviewing key duties from your saved Job Profile will build extra confidence.`,
            `Jawapan anda menunjukkan pemahaman praktikal terhadap ${activeTargetLabel || activeRoleForApi}.`,
          ),
          topStrengths: [
            tr(
              language,
              '完整参与对话并回应了面试官的问题与追问。',
              'Engaged calmly with each interviewer question and transition.',
              'Menjawab setiap soalan dan susulan penemu duga dengan tenang.',
            ),
            tr(
              language,
              '表达真诚自然，专注于问题本身。',
              'Shared sincere, direct points focused on the target role.',
              'Berkongsi isi yang ikhlas dan terus kepada keperluan jawatan.',
            ),
          ],
          priorityImprovements: [
            tr(
              language,
              '为关键问题补充 1 个具体做法或简短例子。',
              'Include one brief real example when explaining how you handled a task or challenge.',
              'Sertakan satu contoh ringkas apabila menerangkan cara anda menangani tugasan.',
            ),
          ],
          suggestedImprovedAnswers: answeredSlots.slice(0, 2).map((s) => ({
            question: s.question.question,
            improvedAnswer: tr(
              language,
              `基于你的要点：“${s.answer.slice(0, 90)}${s.answer.length > 90 ? '...' : ''}” —— 你可以这样补充结尾：[补充一个具体的真实做法与最终结果]。`,
              `Building on your point ("${s.answer.slice(0, 90)}${s.answer.length > 90 ? '...' : ''}") — you can strengthen it by adding: [one brief real example of what you did and the outcome].`,
              `Berdasarkan isi anda ("${s.answer.slice(0, 90)}${s.answer.length > 90 ? '...' : ''}") — anda boleh kuatkan dengan menambah: [satu contoh sebenar tindakan dan hasilnya].`,
            ),
            whyItWorks: tr(
              language,
              '保留了你自己的真实表达，同时通过具体细节让面试官更快理解你的实际能力。',
              'Keeps your own authentic points while giving the interviewer concrete evidence.',
              'Mengekalkan isi asal anda sambil memberi bukti konkrit kepada penemu duga.',
            ),
          })),
          nextPracticeFocus: tr(
            language,
            '下次可继续使用“自然节奏”练习用“观点 + 1 个小例子”的方式回答问题。',
            'Next time, practise pairing each direct answer with one short supporting example.',
            'Lain kali, latih memadankan setiap jawapan terus dengan satu contoh sokongan ringkas.',
          ),
        };
      }

      const completedAt = new Date().toISOString();
      commitSessionUpdate(
        (prev) => ({
          ...prev,
          status: 'completed',
          completedAt,
          report: finalReport,
        }),
        'immediate',
      );
      setExpandedReportRound(0);
      setRevisitSpeakingSlotIdx(null);
      if (mountedRef.current) {
        setGeneratingReport(false);
      }
      return;
    }

    // Practice Mode: If the current question has an answer written but not yet evaluated, evaluate it first!
    if (current && current.answer.trim() && !current.evaluation) {
      const ev = await evaluateCurrentAnswer();
      if (!ev) return; // keep user on question if evaluation failed so answer is never lost
    }

    const latestSess = sessionRef.current;
    if (!latestSess) return;

    const evaluatedRounds: InterviewRoundResult[] = latestSess.slots.reduce<InterviewRoundResult[]>(
      (acc, s, idx) => {
        if (s.evaluation) {
          acc.push({
            roundIndex: idx,
            question: s.question,
            answer: s.answer,
            evaluation: s.evaluation,
            writtenStatus: s.writtenStatus,
            speakingStatus: s.speakingStatus,
          });
        }
        return acc;
      },
      [],
    );

    const answeredOnlyFallback = latestSess.slots.filter((s) => s.answer.trim().length > 0);
    if (evaluatedRounds.length === 0 && answeredOnlyFallback.length === 0) {
      setError(
        tr(
          language,
          '请至少回答并提交一题后再完成模拟面试。',
          'Please answer and submit at least one question before completing the interview.',
          'Sila jawab dan hantar sekurang-kurangnya satu soalan sebelum menamatkan temu duga.',
        ),
      );
      return;
    }

    setGeneratingReport(true);
    setError(null);

    const roundsForApi =
      evaluatedRounds.length > 0
        ? evaluatedRounds
        : answeredOnlyFallback.map((s, idx) => ({
            roundIndex: idx,
            question: s.question,
            answer: s.answer,
            evaluation: {
              score: 70,
              matchesStandard: true,
              overallSummary: tr(
                language,
                '已完成书面回答。',
                'Written answer recorded.',
                'Jawapan bertulis direkodkan.',
              ),
              strengths: [],
              concreteImprovements: [],
              polishedExample: '',
              suitableAnswer: '',
            },
            writtenStatus: s.writtenStatus,
            speakingStatus: s.speakingStatus,
          }));

    const localAvg = Math.round(
      roundsForApi.reduce((s, r) => s + r.evaluation.score, 0) / roundsForApi.length,
    );

    let finalReport: InterviewSessionReport;
    try {
      finalReport = await postSseJson<InterviewSessionReport>(
        '/api/interview/report',
        {
          role: activeRoleForApi,
          difficulty,
          language,
          simpleLanguage,
          rounds: roundsForApi.map((r, i) => ({
            roundIndex: i + 1,
            category: r.question.category,
            question:
              r.question.question.length > 120
                ? `${r.question.question.slice(0, 120)}...`
                : r.question.question,
            answer: r.answer.length > 180 ? `${r.answer.slice(0, 180)}...` : r.answer,
            score: r.evaluation.score,
          })),
        },
        (partial) => {
          if (!partial.readinessLabel && !partial.executiveSummary) return;
          setSession((prev) =>
            prev
              ? {
                  ...prev,
                  report: {
                    overallScore:
                      typeof partial.overallScore === 'number' ? partial.overallScore : localAvg,
                    readinessLabel:
                      partial.readinessLabel ||
                      tr(language, '正在生成总结...', 'Creating Summary...', 'Menjana Ringkasan...'),
                    executiveSummary: partial.executiveSummary || '',
                    topStrengths: Array.isArray(partial.topStrengths) ? partial.topStrengths : [],
                    priorityImprovements: Array.isArray(partial.priorityImprovements)
                      ? partial.priorityImprovements
                      : [],
                    nextPracticeFocus: partial.nextPracticeFocus || '',
                  },
                }
              : prev,
          );
        },
      );
    } catch {
      finalReport = {
        overallScore: localAvg,
        readinessLabel:
          localAvg >= 80
            ? tr(language, '表现稳定', 'Strong Progress', 'Kemajuan Mantap')
            : localAvg >= 65
              ? tr(language, '基础良好', 'Solid Start', 'Permulaan Baik')
              : tr(language, '继续稳步练习', 'Keep Practising', 'Teruskan Berlatih'),
        executiveSummary: tr(
          language,
          `已完成本轮模拟面试，平均得分 ${localAvg}/100。`,
          `You completed this mock interview with an average score of ${localAvg}/100.`,
          `Anda telah melengkapkan temu duga olok-olok ini dengan skor purata ${localAvg}/100.`,
        ),
        topStrengths: roundsForApi.flatMap((r) => r.evaluation.strengths).slice(0, 3),
        priorityImprovements: roundsForApi
          .flatMap((r) => r.evaluation.concreteImprovements)
          .slice(0, 3),
        nextPracticeFocus: tr(
          language,
          '可以打开之前记录的题目，慢慢复习并练习开口表达。',
          'Revisit any saved answer to review feedback or practise speaking aloud.',
          'Semak semula mana-mana jawapan tersimpan untuk latihan lisan.',
        ),
      };
    }

    const completedAt = new Date().toISOString();
    commitSessionUpdate(
      (prev) => ({
        ...prev,
        status: 'completed',
        completedAt,
        report: finalReport,
      }),
      'immediate',
    );
    setExpandedReportRound(0);
    setRevisitSpeakingSlotIdx(null);
    if (mountedRef.current) {
      setGeneratingReport(false);
    }
  };

  // Exit Interview behavior: Save -> Wait -> Verify -> Navigate back as In Progress
  const handleExitInterviewClick = async () => {
    if (exitingSaving) return;
    stopSpeaking();
    recognitionRef.current?.stop();
    speakingStopAttemptRef.current?.();
    speakingStopAttemptRef.current = null;
    setIsListening(false);
    setIsSpeakingPracticeListening(false);
    clearDebounceTimer();

    const current = sessionRef.current;
    if (!current) {
      onExitToLanding();
      return;
    }

    setExitingSaving(true);
    setSaveStatus('saving');

    const exitSnapshot: MockInterviewSession = {
      ...current,
      status: current.status === 'completed' ? 'completed' : 'in_progress',
      updatedAt: new Date().toISOString(),
    };
    sessionRef.current = exitSnapshot;
    setSession(exitSnapshot);

    const res = executeSaveSync(exitSnapshot);
    if (mountedRef.current) {
      setExitingSaving(false);
    }

    if (res.ok) {
      onExitToLanding();
    } else {
      setExitFailedModalOpen(true);
    }
  };

  const handleRetryExitSave = () => {
    setSaveStatus('retrying');
    const current = sessionRef.current;
    if (!current) return;
    const res = executeSaveSync(current);
    if (res.ok) {
      setExitFailedModalOpen(false);
      onExitToLanding();
    }
  };

  const handleCopyExample = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedExample(true);
      setTimeout(() => setCopiedExample(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  // Render Save Status label cleanly
  const renderSaveIndicator = () => {
    if (saveStatus === 'saving') {
      return (
        <span
          role="status"
          aria-live="polite"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
          <span>{tr(language, '正在保存...', 'Saving...', 'Menyimpan...')}</span>
        </span>
      );
    }

    if (saveStatus === 'error' || saveStatus === 'retrying') {
      return (
        <div role="status" aria-live="assertive" className="inline-flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400 whitespace-nowrap">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {tr(
                language,
                '保存失败 — 正在重试...',
                'Save failed — Retrying...',
                'Simpan gagal — Cuba semula...',
              )}
            </span>
          </span>
          <button
            type="button"
            onClick={() => executeSaveSync(sessionRef.current)}
            className="min-h-[28px] px-2.5 py-0.5 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-xs font-semibold text-red-700 dark:text-red-200 hover:bg-red-100"
          >
            {tr(language, '立即重试', 'Retry', 'Cuba Semula')}
          </button>
        </div>
      );
    }

    if (saveStatus === 'saved') {
      const formattedTime = formatSavedTime(lastSavedAt, language);
      return (
        <span
          role="status"
          aria-live="polite"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 whitespace-nowrap"
        >
          <Check className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
          <span>
            {formattedTime
              ? tr(
                  language,
                  `已保存 · ${formattedTime}`,
                  `Saved · ${formattedTime}`,
                  `Disimpan · ${formattedTime}`,
                )
              : tr(language, '已保存', 'Saved', 'Disimpan')}
          </span>
        </span>
      );
    }

    return null;
  };

  if (!session) {
    return (
      <div className="min-h-screen w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <h1 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            {tr(language, '未找到该面试记录', 'Interview Session Not Found', 'Sesi Temu Duga Tidak Ditemui')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {tr(
              language,
              '该面试会话可能已被移除或不在当前浏览器记录中。',
              'This interview session could not be found in this browser.',
              'Sesi temu duga ini tidak ditemui dalam pelayar ini.',
            )}
          </p>
          <button
            type="button"
            onClick={onExitToLanding}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>
              {returnDestination === 'job_prep'
                ? tr(language, '返回求职准备', 'Back to Job Preparation', 'Kembali ke Persediaan Kerja')
                : tr(language, '返回模拟面试首页', 'Back to Mock Interview', 'Kembali ke Temu Duga')}
            </span>
          </button>
        </div>
      </div>
    );
  }

  const isCompletedReportView = session.status === 'completed' && Boolean(session.report) && revisitSpeakingSlotIdx === null;
  const currentSimplified = currentQuestion ? session.simplifiedMap[currentQuestion.id] : undefined;
  const activeSpeakingPracticeText =
    currentSpeakingAnswerSource === 'ai' ? currentSuggestedAnswer : currentAnswer;
  const feedbackView = currentEvaluation
    ? buildCompactFeedbackViewModel(currentEvaluation, currentQuestion)
    : null;
  const scoreValue = currentEvaluation?.score ?? 0;
  const isGapFromStandard = currentEvaluation
    ? currentEvaluation.score < 65 || !currentEvaluation.matchesStandard
    : false;
  const currentWrittenStatus: InterviewPracticeStatus = isWrittenSubmitted
    ? 'completed'
    : currentAnswer.trim()
      ? 'in_progress'
      : 'not_started';
  const canCompleteSpeaking = canCompleteSpeakingPractice({
    status: currentSpeakingStatus,
    choice: currentSpeakingChoice,
    attemptCount: currentSpeakingAttemptCount,
  });

  const writtenDoneCount = session.slots.filter(
    (s) => s.writtenStatus === 'completed' || Boolean(s.evaluation) || s.answer.trim().length > 0,
  ).length;
  const speakingDoneCount = session.slots.filter((s) => s.speakingStatus === 'completed').length;

  const progressPercentage =
    sessionMode === 'full_mock'
      ? Math.min(100, Math.round((mainRoundNum / totalRounds) * 100))
      : 100;

  const statusBadgeClass = (status: InterviewPracticeStatus) => {
    if (status === 'completed') {
      return 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300';
    }
    if (status === 'in_progress') {
      return 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300';
    }
    return 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-black dark:text-white';
  };

  const statusText = (status: InterviewPracticeStatus) => {
    if (status === 'completed') return tr(language, '已完成', 'Completed', 'Selesai');
    if (status === 'in_progress') return tr(language, '进行中', 'In Progress', 'Sedang Berjalan');
    if (status === 'skipped') return tr(language, '已跳过', 'Skipped', 'Dilangkau');
    return tr(language, '未开始', 'Not Started', 'Belum Dimulakan');
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Focused Full-Screen Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 min-h-[58px] py-2 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
          {/* Exit Interview + Interview Title & Target Position */}
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0 flex-1">
            <button
              type="button"
              onClick={handleExitInterviewClick}
              disabled={exitingSaving}
              aria-label={
                exitingSaving
                  ? tr(language, '正在保存并退出...', 'Saving...', 'Menyimpan...')
                  : returnDestination === 'job_prep'
                    ? tr(language, '退出并返回求职准备', 'Exit to Job Preparation', 'Keluar ke Persediaan Kerja')
                    : tr(language, '退出面试', 'Exit Interview', 'Keluar Temu Duga')
              }
              title={
                returnDestination === 'job_prep'
                  ? tr(language, '退出并返回求职准备', 'Exit to Job Preparation', 'Keluar ke Persediaan Kerja')
                  : tr(language, '退出面试', 'Exit Interview', 'Keluar Temu Duga')
              }
              className="w-10 h-10 inline-flex items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-slate-800 dark:text-slate-100 transition-colors shrink-0 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-teal-600"
            >
              {exitingSaving ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
            </button>

            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {t.title}
                {activeTargetLabel ? ` · ${activeTargetLabel}` : ''}
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 truncate">
                {isRealisticMode
                  ? `${tr(language, '真实面试模式', 'Realistic Interview Mode', 'Mod Temu Duga Realistik')} · ${getPaceDisplayLabel(paceMode)}`
                  : sessionMode === 'full_mock'
                    ? tr(language, '练习模式 · 完整模拟面试', 'Practice Mode · Full Mock', 'Mod Latihan · Temu Duga Penuh')
                    : tr(language, '练习模式 · 单题练习', 'Practice Mode · Single Question', 'Mod Latihan · Soalan Tunggal')}
                {' · '}
                {selectedDifficultyMeta.label[language]}
              </p>
            </div>
          </div>

          {/* Clear Save Status + Optional Auto-Read Toggle */}
          <div className="flex items-center gap-2.5 shrink-0">
            {renderSaveIndicator()}

            {ttsSupported && !isCompletedReportView && (
              <button
                type="button"
                onClick={() => {
                  const next = !voiceReadout;
                  setVoiceReadout(next);
                  commitSessionUpdate(
                    (prev) => ({
                      ...prev,
                      settings: { ...prev.settings, voiceReadout: next },
                    }),
                    'immediate',
                  );
                  if (!next) {
                    stopSpeaking();
                  } else if (currentQuestion) {
                    const reaction =
                      isRealisticMode
                        ? currentSlot?.interviewerReaction || currentQuestion.interviewerReaction || ''
                        : '';
                    speakQuestion(reaction ? `${reaction} ${currentQuestion.question}` : currentQuestion.question);
                  }
                }}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  voiceReadout
                    ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-300 dark:border-teal-800 text-teal-800 dark:text-teal-300'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {voiceReadout ? (
                  <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {tr(language, '自动朗读', 'Auto Read', 'Baca Automatik')}
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Distraction-Free Full-Screen Workspace */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-4 sm:space-y-6">
        {/* Session Restored Notice */}
        {restoredNoticeVisible && !isCompletedReportView && (
          <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 flex items-center justify-between gap-3 text-xs sm:text-sm text-teal-900 dark:text-teal-200">
            <span>
              {tr(
                language,
                '已恢复你上次保存的面试进度、回答内容与题目位置。',
                'Your saved interview progress, answers, and question position have been restored.',
                'Kemajuan temu duga, jawapan, dan kedudukan soalan anda yang disimpan telah dipulihkan.',
              )}
            </span>
            <button
              type="button"
              onClick={() => setRestoredNoticeVisible(false)}
              className="px-2.5 py-1 rounded-lg border border-teal-300 dark:border-teal-700 text-xs font-semibold shrink-0"
            >
              {tr(language, '知道了', 'Dismiss', 'Tutup')}
            </button>
          </div>
        )}

        {/* Save Failure Persistent Warning Banner */}
        {(saveStatus === 'error' || saveStatus === 'retrying') && (
          <div
            role="alert"
            className="p-3.5 sm:p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-900 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-red-800 dark:text-red-200"
          >
            <div className="space-y-0.5 min-w-0 flex-1">
              <p className="font-semibold">
                {tr(
                  language,
                  '当前无法保存到浏览器本地存储，你的最新回答暂存在当前页面中。',
                  'Unable to save to browser storage right now. Your latest answers are kept safely on this screen.',
                  'Tidak dapat menyimpan ke storan pelayar buat masa ini. Jawapan terkini anda masih disimpan pada skrin ini.',
                )}
              </p>
              {saveErrorDetail && (
                <p className="text-xs opacity-90">{saveErrorDetail}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => executeSaveSync(sessionRef.current)}
              className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-red-300 dark:border-red-700 text-xs font-semibold text-red-700 dark:text-red-200 shrink-0"
            >
              {tr(language, '重试保存', 'Retry Save', 'Cuba Simpan Semula')}
            </button>
          </div>
        )}

        {/* VIEW 1: COMPLETION REPORT VIEW */}
        {isCompletedReportView && session.report ? (
          isRealisticMode || session.report.isRealisticSummary ? (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-8 space-y-6">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-xs font-semibold">
                    <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {tr(
                        language,
                        '真实模拟面试已完成 · 综合反馈总结',
                        'Realistic Interview Completed · Interview Summary',
                        'Temu Duga Realistik Selesai · Ringkasan Temu Duga',
                      )}
                    </span>
                  </div>
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                    {session.report.readinessLabel}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                    {activeTargetLabel ? `${activeTargetLabel} · ` : ''}
                    {getPaceDisplayLabel(paceMode)}
                  </p>
                </div>

                <div className="px-4 py-3 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-center shrink-0">
                  <p className="text-[11px] text-teal-800 dark:text-teal-300">
                    {tr(language, '综合表现参考', 'Overall Rating', 'Penilaian Keseluruhan')}
                  </p>
                  <p className="font-mono text-2xl font-bold tabular-nums text-teal-900 dark:text-teal-100">
                    {session.report.overallScore}/100
                  </p>
                </div>
              </div>

              {/* Session stats */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                <span>
                  {tr(language, '对话总轮次：', 'Total Questions & Follow-ups: ', 'Jumlah Soalan & Susulan: ')}
                  {session.slots.length}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {tr(language, '核心主题：', 'Main Topics: ', 'Topik Utama: ')}
                  {countAllMainQuestions(session.slots)} / {totalRounds}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {tr(language, '口语练习：', 'Speaking Practised: ', 'Latihan Bertutur: ')}
                  {speakingDoneCount} / {session.slots.length}
                </span>
              </div>

              {/* 1. Overall Performance */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  {tr(language, '1. 整体表现', '1. Overall Performance', '1. Prestasi Keseluruhan')}
                </h3>
                <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  {session.report.executiveSummary}
                </p>
              </div>

              {/* 2–5: Core Evaluation Dimensions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <h3 className="font-display text-sm font-bold text-teal-800 dark:text-teal-300">
                    {tr(language, '2. 回答相关性', '2. Answer Relevance', '2. Kaitan Jawapan')}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {session.report.answerRelevance || session.report.executiveSummary}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <h3 className="font-display text-sm font-bold text-teal-800 dark:text-teal-300">
                    {tr(language, '3. 表达清晰度', '3. Communication Clarity', '3. Kejelasan Komunikasi')}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {session.report.communicationClarity || session.report.nextPracticeFocus}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <h3 className="font-display text-sm font-bold text-teal-800 dark:text-teal-300">
                    {tr(
                      language,
                      '4. 举例与支撑细节',
                      '4. Use of Examples & Supporting Details',
                      '4. Penggunaan Contoh & Butiran Sokongan',
                    )}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {session.report.useOfExamples ||
                      tr(
                        language,
                        '在关键问题中补充简短具体的经历，可以让回答更具说服力。',
                        'Adding one brief concrete example helps support your main points.',
                        'Menambah satu contoh ringkas membantu menyokong isi utama anda.',
                      )}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <h3 className="font-display text-sm font-bold text-teal-800 dark:text-teal-300">
                    {tr(language, '5. 岗位专业理解', '5. Job-Specific Knowledge', '5. Pengetahuan Khusus Jawatan')}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {session.report.jobSpecificKnowledge || session.report.executiveSummary}
                  </p>
                </div>
              </div>

              {/* 6. Strengths & 7. Areas to Improve */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-2">
                  <h3 className="text-xs sm:text-sm font-bold text-emerald-900 dark:text-emerald-200">
                    {tr(language, '6. 你的优势亮点', '6. Strengths', '6. Kekuatan')}
                  </h3>
                  <ul className="list-disc pl-4 space-y-1 text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                    {session.report.topStrengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/70 space-y-2">
                  <h3 className="text-xs sm:text-sm font-bold text-amber-950 dark:text-amber-200">
                    {tr(language, '7. 可以改进的方向', '7. Areas to Improve', '7. Ruang Penambahbaikan')}
                  </h3>
                  <ul className="list-disc pl-4 space-y-1 text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                    {session.report.priorityImprovements.map((imp, i) => (
                      <li key={i}>{imp}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* 8. Suggested Improved Answers */}
              {Array.isArray(session.report.suggestedImprovedAnswers) &&
                session.report.suggestedImprovedAnswers.length > 0 && (
                  <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="space-y-0.5">
                      <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                        {tr(
                          language,
                          '8. 基于你真实要点的优化回答参考',
                          '8. Suggested Improved Answers',
                          '8. Cadangan Jawapan yang Diperbaik',
                        )}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {tr(
                          language,
                          '以下参考仅基于你实际写出的内容润色，不会虚构你未经历过的工作或资历。',
                          'Grounded strictly in your own points — no experiences or qualifications are invented.',
                          'Berdasarkan isi sebenar anda sahaja — tiada pengalaman palsu direka.',
                        )}
                      </p>
                    </div>

                    <div className="space-y-3">
                      {session.report.suggestedImprovedAnswers.map((item, idx) => (
                        <div
                          key={idx}
                          className="p-4 rounded-xl bg-teal-50/40 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-900 space-y-2"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 flex-1">
                              {item.question}
                            </p>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(item.improvedAnswer);
                                  setCopiedSuggestedIdx(idx);
                                  setTimeout(() => setCopiedSuggestedIdx(null), 1800);
                                } catch {
                                  // Ignore clipboard failure
                                }
                              }}
                              className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 shrink-0"
                            >
                              {copiedSuggestedIdx === idx ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>
                                {copiedSuggestedIdx === idx
                                  ? tr(language, '已复制', 'Copied', 'Disalin')
                                  : tr(language, '复制', 'Copy', 'Salin')}
                              </span>
                            </button>
                          </div>
                          <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                            {item.improvedAnswer}
                          </p>
                          {item.whyItWorks && (
                            <p className="text-xs text-teal-800 dark:text-teal-300">
                              <span className="font-semibold">
                                {tr(language, '为什么有效：', 'Why this works: ', 'Mengapa ia berkesan: ')}
                              </span>
                              {item.whyItWorks}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {session.report.nextPracticeFocus && (
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {tr(language, '下一步练习建议：', 'Next Step Focus: ', 'Fokus Latihan Seterusnya: ')}
                  </span>
                  {session.report.nextPracticeFocus}
                </p>
              )}

              {/* Full Interview Transcript & Post-Interview Speaking Practice */}
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tr(
                    language,
                    '完整面试对话记录与口语练习',
                    'Full Conversation Transcript & Speaking Practice',
                    'Transkrip Perbualan Penuh & Latihan Bertutur',
                  )}
                </h3>
                <div className="space-y-2">
                  {session.slots.map((slot, idx) => {
                    const isOpen = expandedReportRound === idx;
                    const slotSpeaking: InterviewPracticeStatus = slot.speakingStatus;
                    const reaction = slot.interviewerReaction || slot.question.interviewerReaction || '';
                    return (
                      <div
                        key={slot.slotId}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedReportRound(isOpen ? null : idx)}
                          className="w-full p-3.5 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-3 text-left"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <span className="text-xs font-mono text-teal-700 dark:text-teal-400 block tabular-nums">
                              #{idx + 1} ·{' '}
                              {slot.question.isFollowUp
                                ? tr(language, '追问', 'Follow-Up', 'Susulan')
                                : slot.topicLabel ||
                                  slot.question.topicLabel ||
                                  t.categories[slot.question.category]}
                            </span>
                            <p className="text-[13px] sm:text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug break-words">
                              {slot.question.question}
                            </p>
                          </div>
                          {isOpen ? (
                            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                          )}
                        </button>

                        {isOpen && (
                          <div className="p-4 space-y-3 text-xs sm:text-sm bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
                            {reaction && (
                              <div>
                                <p className="font-semibold text-teal-800 dark:text-teal-300 mb-0.5">
                                  {tr(language, '面试官回应：', 'Interviewer Response:', 'Respons Penemu Duga:')}
                                </p>
                                <p className="text-slate-700 dark:text-slate-300">{reaction}</p>
                              </div>
                            )}
                            <div>
                              <p className="font-semibold text-black dark:text-white mb-1">
                                {tr(language, '你的回答：', 'Your Response:', 'Jawapan Anda:')}
                              </p>
                              <p className="text-slate-800 dark:text-slate-200 whitespace-pre-line">
                                {slot.answer || tr(language, '（未填写）', '(No answer written)', '(Tiada jawapan)')}
                              </p>
                            </div>
                            {slot.answer.trim().length > 0 && (
                              <div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextState = selectPractiseSpeakingNow({
                                      status: slotSpeaking,
                                      choice: 'now',
                                      attemptCount:
                                        slotSpeaking === 'completed'
                                          ? Math.max(1, slot.speakingAttemptCount)
                                          : slot.speakingAttemptCount,
                                    });
                                    commitSessionUpdate(
                                      (prev) => ({
                                        ...prev,
                                        currentQuestionIndex: idx,
                                        slots: prev.slots.map((s, sIdx) =>
                                          sIdx === idx
                                            ? {
                                                ...s,
                                                speakingStatus: nextState.status,
                                                speakingChoice: nextState.choice,
                                                speakingAttemptCount: nextState.attemptCount,
                                              }
                                            : s,
                                        ),
                                      }),
                                      'immediate',
                                    );
                                    setRevisitSpeakingSlotIdx(idx);
                                  }}
                                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-teal-300 dark:border-teal-700 text-xs font-medium text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40"
                                >
                                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>
                                    {tr(language, '练习本题口语', 'Practise Speaking This Answer', 'Latih Bertutur Soalan Ini')}
                                  </span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onExitToLanding}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600"
                >
                  {returnDestination === 'job_prep'
                    ? tr(language, '返回求职准备', 'Back to Job Preparation', 'Kembali ke Persediaan Kerja')
                    : tr(language, '返回模拟面试首页', 'Back to Mock Interview', 'Kembali ke Temu Duga')}
                </button>
                {onStartNewSession && (
                  <button
                    type="button"
                    onClick={() => onStartNewSession(session.settings)}
                    className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {tr(language, '开始新的真实模拟面试', 'Start New Realistic Interview', 'Mulakan Temu Duga Baharu')}
                    </span>
                  </button>
                )}
              </div>
            </section>
          ) : (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-8 space-y-5 sm:space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-xs font-semibold">
                    <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {tr(language, '模拟面试已完成 · 总结报告', 'Mock Interview Completed · Summary Report', 'Temu Duga Selesai · Ringkasan Laporan')}
                    </span>
                  </div>
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                    {session.report.readinessLabel}
                  </h2>
                  {activeTargetLabel && (
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      {activeTargetLabel}
                    </p>
                  )}
                </div>

                <div className="px-4 py-3 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-center shrink-0">
                  <p className="text-[11px] text-teal-800 dark:text-teal-300">
                    {tr(language, '平均得分', 'Average Score', 'Skor Purata')}
                  </p>
                  <p className="font-mono text-2xl font-bold tabular-nums text-teal-900 dark:text-teal-100">
                    {session.report.overallScore}/100
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 text-xs font-medium text-black dark:text-white">
                <span className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 tabular-nums">
                  {tr(language, '已完成题目：', 'Questions Completed: ', 'Soalan Selesai: ')}
                  {session.slots.length}
                  {sessionMode === 'full_mock' ? ` / ${totalRounds}` : ''}
                </span>
                <span className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 tabular-nums">
                  {tr(language, '口语练习已完成：', 'Speaking Practices Completed: ', 'Latihan Bertutur Selesai: ')}
                  {speakingDoneCount} / {session.slots.length}
                </span>
              </div>

              <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed">
                {session.report.executiveSummary}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-2">
                  <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    {tr(language, '做得好的方面', 'What You Did Well', 'Kekuatan Anda')}
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-sm text-slate-700 dark:text-slate-200">
                    {session.report.topStrengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {tr(language, '下一步可练习', 'What You Can Improve', 'Ruang Penambahbaikan')}
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-sm text-black dark:text-white">
                    {session.report.priorityImprovements.map((imp, i) => (
                      <li key={i}>{imp}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Per-question Breakdown */}
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {tr(language, '各题回顾与后续口语练习', 'Review Answers & Practise Speaking', 'Semak Jawapan & Latih Bertutur')}
                </h3>
                <div className="space-y-2">
                  {session.slots.map((slot, idx) => {
                    const isOpen = expandedReportRound === idx;
                    const slotWritten: InterviewPracticeStatus = slot.writtenStatus;
                    const slotSpeaking: InterviewPracticeStatus = slot.speakingStatus;
                    return (
                      <div
                        key={slot.slotId}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedReportRound(isOpen ? null : idx)}
                          className="w-full p-3.5 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-3 text-left"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <span className="text-xs font-mono text-teal-700 dark:text-teal-400 block tabular-nums">
                              #{idx + 1} · {t.categories[slot.question.category]}
                            </span>
                            <p className="text-[13px] sm:text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug break-words">
                              {slot.question.question}
                            </p>
                            <div className="flex flex-wrap gap-1.5 text-[11px]">
                              <span className={`px-2 py-0.5 rounded border ${statusBadgeClass(slotWritten)}`}>
                                {tr(language, '书面：', 'Written: ', 'Bertulis: ')}
                                {statusText(slotWritten)}
                              </span>
                              <span className={`px-2 py-0.5 rounded border ${statusBadgeClass(slotSpeaking)}`}>
                                {tr(language, '口语：', 'Speaking: ', 'Bertutur: ')}
                                {statusText(slotSpeaking)}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {slot.evaluation && (
                              <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                                {slot.evaluation.score}/100
                              </span>
                            )}
                            {isOpen ? (
                              <ChevronUp className="w-4 h-4 text-slate-500" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-slate-500" aria-hidden="true" />
                            )}
                          </div>
                        </button>

                        {isOpen && (
                          <div className="p-4 space-y-3 text-xs sm:text-sm bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
                            <div>
                              <p className="font-semibold text-black dark:text-white mb-1">
                                {tr(language, '你的回答：', 'Your Answer:', 'Jawapan Anda:')}
                              </p>
                              <p className="text-slate-800 dark:text-slate-200 whitespace-pre-line">
                                {slot.answer || tr(language, '（未填写）', '(No answer written)', '(Tiada jawapan)')}
                              </p>
                            </div>
                            {slot.evaluation && (slot.evaluation.polishedExample || slot.evaluation.suitableAnswer) && (
                              <div className="p-3 rounded-lg bg-teal-50/50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-900">
                                <p className="font-semibold text-teal-800 dark:text-teal-300 mb-1">
                                  {tr(language, '参考示例：', 'Example Answer:', 'Contoh Jawapan:')}
                                </p>
                                <p className="text-slate-800 dark:text-slate-200 whitespace-pre-line">
                                  {slot.evaluation.polishedExample || slot.evaluation.suitableAnswer}
                                </p>
                              </div>
                            )}
                            {slot.evaluation && (
                              <div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextState = selectPractiseSpeakingNow({
                                      status: slotSpeaking,
                                      choice: 'now',
                                      attemptCount: slotSpeaking === 'completed' ? Math.max(1, slot.speakingAttemptCount) : slot.speakingAttemptCount,
                                    });
                                    commitSessionUpdate(
                                      (prev) => ({
                                        ...prev,
                                        currentQuestionIndex: idx,
                                        slots: prev.slots.map((s, sIdx) =>
                                          sIdx === idx
                                            ? {
                                                ...s,
                                                speakingStatus: nextState.status,
                                                speakingChoice: nextState.choice,
                                                speakingAttemptCount: nextState.attemptCount,
                                              }
                                            : s,
                                        ),
                                      }),
                                      'immediate',
                                    );
                                    setRevisitSpeakingSlotIdx(idx);
                                  }}
                                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-teal-300 dark:border-teal-700 text-xs font-medium text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40"
                                >
                                  <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>
                                    {tr(language, '练习本题口语', 'Practise Speaking This Answer', 'Latih Bertutur Soalan Ini')}
                                  </span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onExitToLanding}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600"
                >
                  {returnDestination === 'job_prep'
                    ? tr(language, '返回求职准备', 'Back to Job Preparation', 'Kembali ke Persediaan Kerja')
                    : tr(language, '返回模拟面试首页', 'Back to Mock Interview', 'Kembali ke Temu Duga')}
                </button>
                {onStartNewSession && (
                  <button
                    type="button"
                    onClick={() => onStartNewSession(session.settings)}
                    className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {tr(language, '开始新的模拟面试', 'Start New Interview', 'Mulakan Temu Duga Baharu')}
                    </span>
                  </button>
                )}
              </div>
            </section>
          )
        ) : (
          /* VIEW 2: ACTIVE INTERVIEW QUESTION & ANSWER WORKSPACE */
          <>
            {/* Progress & Question Counter Strip */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  {canGoPrevious && (
                    <button
                      type="button"
                      onClick={handlePreviousQuestion}
                      className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-xs font-medium text-slate-800 dark:text-slate-200 shrink-0"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{tr(language, '上一题', 'Previous Question', 'Soalan Sebelumnya')}</span>
                    </button>
                  )}
                  <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {isRealisticMode
                      ? tr(
                          language,
                          `第 ${mainRoundNum} 个主题 / 共 ${totalRounds} 个主题${currentQuestion?.isFollowUp ? ' · 面试官追问' : ''}`,
                          `Topic ${mainRoundNum} of ${totalRounds}${currentQuestion?.isFollowUp ? ' · Follow-up' : ''}`,
                          `Topik ${mainRoundNum} daripada ${totalRounds}${currentQuestion?.isFollowUp ? ' · Susulan' : ''}`,
                        )
                      : sessionMode === 'full_mock'
                        ? tr(
                            language,
                            `第 ${mainRoundNum} 题 / 共 ${totalRounds} 题${currentQuestion?.isFollowUp ? ' · 追问' : ''}`,
                            `Question ${mainRoundNum} of ${totalRounds}${currentQuestion?.isFollowUp ? ' · Follow-up' : ''}`,
                            `Soalan ${mainRoundNum} daripada ${totalRounds}${currentQuestion?.isFollowUp ? ' · Susulan' : ''}`,
                          )
                        : tr(
                            language,
                            `第 ${currentSlotIndex + 1} 题 · 单题练习`,
                            `Question ${currentSlotIndex + 1} · Single Question Practice`,
                            `Soalan ${currentSlotIndex + 1} · Latihan Soalan Tunggal`,
                          )}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                    <span>
                      {tr(language, '已作答：', 'Answered: ', 'Dijawab: ')}
                      {writtenDoneCount}
                      {isRealisticMode || sessionMode === 'full_mock' ? ` / ${totalRounds}` : ''}
                    </span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Mic className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                    <span>
                      {tr(language, '口语完成：', 'Speaking: ', 'Bertutur: ')}
                      {speakingDoneCount}
                    </span>
                  </span>
                  {isRealisticMode && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => setIsPaused((p) => !p)}
                        className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-teal-600 text-xs font-medium text-slate-800 dark:text-slate-200"
                      >
                        {isPaused ? (
                          <Play className="w-3 h-3 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                        ) : (
                          <Pause className="w-3 h-3 text-slate-600 dark:text-slate-300" aria-hidden="true" />
                        )}
                        <span>
                          {isPaused
                            ? tr(language, '继续面试', 'Resume', 'Sambung')
                            : tr(language, '暂停', 'Pause', 'Jeda')}
                        </span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Calm Linear Progress Indicator */}
              {(isRealisticMode || sessionMode === 'full_mock') && (
                <div
                  role="progressbar"
                  aria-label={tr(language, '面试进度', 'Interview progress', 'Kemajuan temu duga')}
                  aria-valuemin={1}
                  aria-valuemax={totalRounds}
                  aria-valuenow={mainRoundNum}
                  className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                >
                  <div
                    className="h-full bg-teal-600 dark:bg-teal-500 transition-all duration-200"
                    style={{ width: `${progressPercentage}%` }}
                  />
                </div>
              )}

              {/* Time Challenge Visible Timer (ONLY when Realistic + Time Challenge selected) */}
              {isRealisticMode && paceMode === 'timed' && currentQuestion && !isWrittenSubmitted && (
                <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                    {questionElapsedSeconds <= paceTimeLimitSeconds ? (
                      <span>
                        {tr(language, '建议剩余时间：', 'Target pace remaining: ', 'Baki masa sasaran: ')}
                        <strong>{formatTimerClock(paceTimeLimitSeconds - questionElapsedSeconds)}</strong>
                      </span>
                    ) : (
                      <span className="text-amber-800 dark:text-amber-300">
                        {tr(
                          language,
                          '已超过建议时间 — 请继续安心完成你的回答，不会自动提交或扣分。',
                          'Target pace time reached — finish at your own pace. Nothing is marked wrong.',
                          'Masa sasaran dicapai — habiskan mengikut keselesaan anda.',
                        )}
                      </span>
                    )}
                  </span>
                </div>
              )}

              {/* Natural Pace Gentle Optional Reminder (>75s on unanswered question) */}
              {isRealisticMode &&
                paceMode === 'natural' &&
                currentQuestion &&
                !isWrittenSubmitted &&
                !isPaused &&
                !dismissedNaturalReminder &&
                questionElapsedSeconds >= 75 && (
                  <div className="p-2.5 sm:p-3 rounded-xl bg-amber-50/75 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 flex items-center justify-between gap-2 text-xs text-amber-950 dark:text-amber-200">
                    <span>
                      {tr(
                        language,
                        '温和提示：你可以慢慢思考，准备好后即可提交回答以保持对话节奏。',
                        'Gentle pace reminder: take the time you need, and share your response when ready to keep the conversation flowing.',
                        'Peringatan lembut: ambil masa yang anda perlukan dan hantar jawapan apabila bersedia.',
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDismissedNaturalReminder(true)}
                      className="px-2 py-1 rounded-md border border-amber-300 dark:border-amber-700 text-[11px] font-semibold shrink-0"
                    >
                      {tr(language, '知道了', 'Dismiss', 'Tutup')}
                    </button>
                  </div>
                )}

              {/* Back to Completion Report button if user came from completed report to practice speaking */}
              {revisitSpeakingSlotIdx !== null && session.status === 'completed' && session.report && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setRevisitSpeakingSlotIdx(null)}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs font-semibold text-teal-800 dark:text-teal-300"
                  >
                    <Award className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{tr(language, '返回总结报告', 'Back to Summary Report', 'Kembali ke Laporan')}</span>
                  </button>
                </div>
              )}
            </section>

            {/* Calm Pause Card (when user clicks Pause in Realistic Mode) */}
            {isRealisticMode && isPaused && (
              <section className="bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-800 rounded-2xl p-6 text-center space-y-3">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  {tr(language, '面试已暂停', 'Interview Paused', 'Temu Duga Dijeda')}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
                  {tr(
                    language,
                    '你可以随时休息片刻，当前已输入的内容已安全保存。准备好后点击继续。',
                    'Take a breather whenever you need. Your progress is safely saved.',
                    'Berehatlah seketika jika perlu. Kemajuan anda disimpan dengan selamat.',
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => setIsPaused(false)}
                  className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold"
                >
                  <Play className="w-4 h-4" aria-hidden="true" />
                  <span>{tr(language, '继续面试', 'Resume Interview', 'Sambung Temu Duga')}</span>
                </button>
              </section>
            )}

            {/* Initial Loading / Error State Before Question Exists */}
            {!isPaused && !currentQuestion && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-4">
                {loadingQuestion ? (
                  <div className="flex items-center gap-3 text-sm sm:text-base text-slate-700 dark:text-slate-200">
                    <Loader2 className="w-5 h-5 animate-spin text-teal-600 shrink-0" aria-hidden="true" />
                    <span>
                      {isRealisticMode
                        ? tr(
                            language,
                            '面试官正在进入面试室并准备开场问题...',
                            'Your interviewer is opening the conversation...',
                            'Penemu duga sedang memulakan perbualan...',
                          )
                        : tr(
                            language,
                            '正在根据你的目标职位生成第 1 道面试题...',
                            'Preparing your personalized interview question...',
                            'Menyediakan soalan temu duga peribadi anda...',
                          )}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <p className="text-sm text-red-700 dark:text-red-300">
                      {error ||
                        tr(
                          language,
                          '暂时无法加载面试题目，请点击重试。',
                          'Could not load the interview question. Please try again.',
                          'Gagal memuatkan soalan temu duga. Sila cuba lagi.',
                        )}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (isRealisticMode) {
                          void generateRealisticTurnIntoSlot(0);
                        } else {
                          void generateQuestionIntoSlot(
                            'append_next',
                            getPlannedCategoryForMainRound(0),
                            1,
                          );
                        }
                      }}
                      className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold"
                    >
                      <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      <span>{tr(language, '重新生成题目', 'Try Again', 'Cuba Lagi')}</span>
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* Question & Answer Card */}
            {!isPaused && currentQuestion && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-5">
                {/* Collapsible Prior Conversation Thread in Realistic Mode */}
                {isRealisticMode && currentSlotIndex > 0 && (
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowPriorConversation((v) => !v)}
                      aria-expanded={showPriorConversation}
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                        <span>
                          {tr(
                            language,
                            `查看前面的面试对话 (${currentSlotIndex} 轮)`,
                            `Conversation So Far (${currentSlotIndex} prior turns)`,
                            `Perbualan Setakat Ini (${currentSlotIndex} pusingan)`,
                          )}
                        </span>
                      </span>
                      {showPriorConversation ? (
                        <ChevronUp className="w-4 h-4 text-slate-500" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-500" aria-hidden="true" />
                      )}
                    </button>
                    {showPriorConversation && (
                      <div className="p-3.5 space-y-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 max-h-60 overflow-y-auto text-xs">
                        {session.slots.slice(0, currentSlotIndex).map((prevSlot, pIdx) => (
                          <div key={prevSlot.slotId} className="space-y-1 pb-2.5 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0">
                            <p className="font-semibold text-teal-800 dark:text-teal-300">
                              {tr(language, '面试官', 'Interviewer', 'Penemu Duga')} #{pIdx + 1}:
                            </p>
                            {(prevSlot.interviewerReaction || prevSlot.question.interviewerReaction) && (
                              <p className="text-slate-600 dark:text-slate-400 italic">
                                {prevSlot.interviewerReaction || prevSlot.question.interviewerReaction}
                              </p>
                            )}
                            <p className="text-slate-900 dark:text-slate-100 font-medium">
                              {prevSlot.question.question}
                            </p>
                            {prevSlot.answer.trim() && (
                              <p className="text-slate-700 dark:text-slate-300 pl-2.5 border-l-2 border-slate-200 dark:border-slate-700">
                                {prevSlot.answer}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-teal-700 dark:text-teal-400">
                    <span>
                      {isRealisticMode
                        ? currentSlot?.topicLabel ||
                          currentQuestion.topicLabel ||
                          getCategoryDisplayLabel(currentQuestion.category)
                        : getCategoryDisplayLabel(currentQuestion.category)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold break-words">
                      {currentQuestion.role || activeTargetLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedDifficultyMeta.label[language]}</span>
                    {currentQuestion.isFollowUp && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-700 dark:text-slate-300 font-semibold">
                          {tr(language, '追问题目', 'Follow-up Question', 'Soalan Susulan')}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <TtsPlaybackBar
                      controlKey="interview-question"
                      text={
                        isRealisticMode &&
                        (currentSlot?.interviewerReaction || currentQuestion.interviewerReaction)
                          ? `${currentSlot?.interviewerReaction || currentQuestion.interviewerReaction} ${currentQuestion.question}`
                          : currentQuestion.question
                      }
                      language={language}
                      readLabel={tr(language, '朗读题目', 'Read Aloud', 'Baca Soalan')}
                      compact
                    />
                    {!isRealisticMode && (
                      <button
                        type="button"
                        onClick={() =>
                          void generateQuestionIntoSlot(
                            'replace_current',
                            getPlannedCategoryForMainRound(Math.max(0, mainRoundNum - 1)),
                            mainRoundNum,
                          )
                        }
                        disabled={loadingQuestion || evaluating}
                        className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-teal-600 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50"
                      >
                        {loadingQuestion ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{loadingQuestion ? t.generatingQ : t.newQuestionBtn}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Original Question Box (with Natural Interviewer Reaction in Realistic Mode) */}
                <div className="p-4 sm:p-5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3">
                  {isRealisticMode &&
                    (currentSlot?.interviewerReaction || currentQuestion.interviewerReaction) && (
                      <p className="text-xs sm:text-sm text-teal-800 dark:text-teal-300 leading-relaxed pb-2 border-b border-slate-200 dark:border-slate-700">
                        {currentSlot?.interviewerReaction || currentQuestion.interviewerReaction}
                      </p>
                    )}

                  <h3 className="font-display text-base sm:text-xl font-semibold text-slate-900 dark:text-slate-100 leading-relaxed break-words">
                    {currentQuestion.question}
                  </h3>

                  {!isRealisticMode && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleSimplifyQuestion}
                        disabled={simplifyingQuestion || loadingQuestion}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-xs sm:text-sm font-medium text-teal-800 dark:text-teal-300 transition-colors disabled:opacity-60"
                      >
                        {simplifyingQuestion ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Sparkles className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>
                          {simplifyingQuestion
                            ? tr(language, '正在简化题目...', 'Making Easier...', 'Memudahkan...')
                            : tr(language, '使题目更简单', 'Make Question Easier', 'Permudahkan Soalan')}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowUnderstandingGuide((v) => !v)}
                        aria-expanded={showUnderstandingGuide}
                        className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border text-xs sm:text-sm font-medium transition-colors ${
                          showUnderstandingGuide
                            ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <BookOpen className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {tr(
                            language,
                            '题目理解指引',
                            'Question Understanding Guide',
                            'Panduan Fahami Soalan',
                          )}
                        </span>
                      </button>
                    </div>
                  )}

                  {!isRealisticMode && showUnderstandingGuide && (
                    <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-2.5 text-xs sm:text-sm text-black dark:text-white">
                      {currentQuestion.literalMeaning && (
                        <div>
                          <p className="font-semibold text-teal-800 dark:text-teal-300">
                            {t.decoderTitle}
                          </p>
                          <p className="leading-relaxed">{currentQuestion.literalMeaning}</p>
                        </div>
                      )}
                      {currentQuestion.structureSteps.length > 0 && (
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {t.stepsTitle}
                          </p>
                          <ol className="list-decimal pl-5 space-y-1">
                            {currentQuestion.structureSteps.map((step, i) => (
                              <li key={i}>{step}</li>
                            ))}
                          </ol>
                        </div>
                      )}
                      {currentQuestion.keyConcepts.length > 0 && (
                        <p className="text-xs text-black dark:text-white">
                          <span className="font-semibold">{t.conceptsTitle}: </span>
                          {currentQuestion.keyConcepts.join(' · ')}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {!isRealisticMode && simplifyError && (
                  <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-red-700 dark:text-red-300">
                    <span>{simplifyError}</span>
                    <button
                      type="button"
                      onClick={handleSimplifyQuestion}
                      disabled={simplifyingQuestion}
                      className="min-h-[32px] px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-red-300 dark:border-red-800 font-medium"
                    >
                      {tr(language, '重试', 'Try Again', 'Cuba Lagi')}
                    </button>
                  </div>
                )}

                {!isRealisticMode && currentSimplified && (
                  <div className="rounded-xl bg-teal-50/50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 p-4 space-y-3">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                        {tr(language, '更简单的问法', 'Easier Version', 'Versi Lebih Mudah')}
                      </p>
                      <p className="text-sm sm:text-base font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                        {currentSimplified.easierQuestion}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-teal-200/70 dark:border-teal-800/70">
                      <button
                        type="button"
                        onClick={() => setShowWhyAsked((v) => !v)}
                        aria-expanded={showWhyAsked}
                        className="w-full flex items-center justify-between gap-2 text-left text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 py-1"
                      >
                        <span>
                          {tr(
                            language,
                            '面试官想了解什么？（点击展开）',
                            'What does the interviewer want to know?',
                            'Apakah yang ingin diketahui penemuduga?',
                          )}
                        </span>
                        {showWhyAsked ? (
                          <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                        )}
                      </button>

                      {showWhyAsked && (
                        <div className="mt-2 space-y-2 text-xs sm:text-sm text-black dark:text-white leading-relaxed">
                          {currentSimplified.wantsToKnow && <p>{currentSimplified.wantsToKnow}</p>}
                          {currentSimplified.guidingPoints.length > 0 && (
                            <ul className="list-disc pl-5 space-y-1">
                              {currentSimplified.guidingPoints.map((pt, i) => (
                                <li key={i}>{pt}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Answer Input Area */}
                <div className="space-y-3 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="interview-written-answer"
                        className="text-sm font-semibold text-slate-900 dark:text-slate-100"
                      >
                        {tr(language, '你的回答', 'Your Answer', 'Jawapan Anda')}
                      </label>
                      <span className="text-xs text-slate-600 dark:text-slate-400">
                        {tr(language, '· 书面回答：', '· Written: ', '· Bertulis: ')}
                        {statusText(currentWrittenStatus)}
                      </span>
                    </div>

                    {speechSupported && (
                      <button
                        type="button"
                        onClick={toggleVoiceInput}
                        className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-medium transition-colors ${
                          isListening
                            ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-600'
                        }`}
                      >
                        {isListening ? (
                          <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{isListening ? t.voiceStop : t.voiceStart}</span>
                      </button>
                    )}
                  </div>

                  <textarea
                    id="interview-written-answer"
                    rows={6}
                    value={currentAnswer}
                    onChange={(e) => {
                      if (error) setError(null);
                      const nextVal = e.target.value;
                      updateCurrentSlot(
                        (slot) => {
                          const hasText = nextVal.trim().length > 0;
                          return {
                            ...slot,
                            answer: nextVal,
                            writtenAnswerSubmitted: hasText ? slot.writtenAnswerSubmitted : false,
                            writtenStatus:
                              hasText && slot.writtenAnswerSubmitted
                                ? 'completed'
                                : hasText
                                  ? 'in_progress'
                                  : 'not_started',
                          };
                        },
                        'debounced',
                      );
                    }}
                    onBlur={() => {
                      if (dirtyRef.current && sessionRef.current) {
                        clearDebounceTimer();
                        executeSaveSync(sessionRef.current);
                      }
                    }}
                    placeholder={tr(
                      language,
                      '可以用简单句子或分点写出你的想法（输入时会自动保存）...',
                      'Write your answer in simple sentences or short points (auto-saved as you type)...',
                      'Tulis jawapan anda dengan ayat ringkas atau poin pendek (disimpan automatik)...',
                    )}
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm sm:text-base text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:border-teal-600"
                  />

                  {error && (
                    <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
                      {error}
                    </div>
                  )}

                  {isRealisticMode && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {tr(
                        language,
                        '文本模拟对话：输入你的回答即可自然推进；也可以在提交后选择口语练习。',
                        'Text-based interview simulation: type your answer to continue naturally, with optional speaking practice after submitting.',
                        'Simulasi temu duga berasaskan teks: taip jawapan anda untuk meneruskan secara semula jadi.',
                      )}
                    </p>
                  )}

                  {/* Question Control: Only Submit Answer in Your Answer Card */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 pt-1">
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {!isWrittenSubmitted
                        ? tr(
                            language,
                            '请先提交你的书面回答。',
                            'Please submit your answer first.',
                            'Sila hantar jawapan anda dahulu.',
                          )
                        : isRealisticMode
                          ? tr(
                              language,
                              '回答已记录，所有题目完成后将统一生成详细总结。',
                              'Response recorded — detailed feedback will be shared at the end of your interview.',
                              'Jawapan direkodkan — maklum balas terperinci akan diberikan di akhir temu duga.',
                            )
                          : tr(
                              language,
                              '慢慢思考，没有倒计时，内容会自动保存。',
                              'Take your time. No countdown — answers auto-save.',
                              'Ambil masa anda. Tiada kiraan detik — jawapan disimpan automatik.',
                            )}
                    </p>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => void evaluateCurrentAnswer()}
                        disabled={evaluating || loadingQuestion || loadingFollowup}
                        className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold transition-colors disabled:opacity-60"
                      >
                        {evaluating ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Send className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>
                          {evaluating
                            ? tr(language, '正在分析回答...', 'Checking Answer...', 'Menyemak Jawapan...')
                            : isRealisticMode
                              ? isWrittenSubmitted
                                ? tr(language, '更新回答', 'Update Response', 'Kemas Kini Jawapan')
                                : tr(language, '提交回答', 'Submit Response', 'Hantar Jawapan')
                              : isWrittenSubmitted
                                ? tr(language, '重新提交分析', 'Re-check Answer', 'Semak Semula')
                                : tr(language, '提交回答并查看反馈', 'Submit Answer', 'Hantar Jawapan')}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* AI Feedback (Practice Only) / Response Confirmation (Realistic) + Your Next Step (Speaking Practice) */}
            {!isPaused &&
              currentQuestion &&
              isWrittenSubmitted &&
              (isRealisticMode || (currentEvaluation && feedbackView)) && (
              <div ref={evaluationSectionRef} className="scroll-mt-20 space-y-3.5 sm:space-y-4">
                {isRealisticMode ? (
                  <section
                    aria-label={tr(language, '回答已记录', 'Response Recorded', 'Jawapan Direkodkan')}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 flex items-center gap-3"
                  >
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                    <div className="space-y-0.5 text-xs sm:text-sm">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {tr(
                          language,
                          '你的回答已记录给面试官',
                          'Your response has been recorded',
                          'Jawapan anda telah direkodkan',
                        )}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">
                        {tr(
                          language,
                          '真实面试中不会在每题后打分。选择下方口语练习或继续下一题，面试结束后查看完整反馈。',
                          'Detailed feedback and suggestions are saved for the end of your interview. Choose speaking practice or continue when ready.',
                          'Maklum balas terperinci disimpan untuk penghujung temu duga. Pilih latihan bertutur atau teruskan.',
                        )}
                      </p>
                    </div>
                  </section>
                ) : feedbackView ? (
                /* 1. Compact, Calm Answer Feedback (Practice Mode) */
                <section
                  aria-label={tr(language, '回答反馈', 'Answer Feedback', 'Maklum Balas Jawapan')}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-3"
                >
                  {/* Short Positive Feedback Heading (presented before score) */}
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {tr(language, '回答反馈', 'Answer Feedback', 'Maklum Balas Jawapan')}
                    </p>
                    <h3 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {scoreValue >= 80
                        ? tr(language, '回答清晰，表现很好', 'Strong, Clear Answer', 'Jawapan Jelas dan Baik')
                        : scoreValue >= 65
                          ? tr(language, '基础不错，继续保持', 'Good Progress on This Answer', 'Kemajuan Baik pada Jawapan Ini')
                          : tr(language, '已完成回答 — 来看看简单建议', 'Good Effort — Feedback Summary', 'Usaha Baik — Ringkasan Maklum Balas')}
                    </h3>
                  </div>

                  {/* Short Overall Feedback (max 1-2 sentences) */}
                  {feedbackView.compactOverall.text && (
                    <p className="text-[13px] sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed break-words">
                      {feedbackView.compactOverall.text}
                    </p>
                  )}

                  {/* Calm Summary Blocks (green positive + soft warning improvement, no nested borders) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
                    <div className="rounded-xl p-3 bg-emerald-50/75 dark:bg-emerald-950/30 space-y-1 min-w-0">
                      <p className="font-display text-[13px] sm:text-sm font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" aria-hidden="true" />
                        <span>{tr(language, '做得好的地方', 'What Went Well', 'Apa yang Baik')}</span>
                      </p>
                      <p className="text-[13px] sm:text-sm text-slate-800 dark:text-slate-200 leading-snug break-words">
                        {feedbackView.compactStrength.text ||
                          tr(
                            language,
                            '你的回答切合题目的主要方向。',
                            'You addressed the main point of the question.',
                            'Anda menjawab perkara utama soalan ini.',
                          )}
                      </p>
                    </div>

                    <div className="rounded-xl p-3 bg-amber-50/75 dark:bg-amber-950/25 space-y-1 min-w-0">
                      <p className="font-display text-[13px] sm:text-sm font-semibold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                        <Info className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" aria-hidden="true" />
                        <span>{tr(language, '一个主要改进方向', 'One Main Area to Improve', 'Satu Perkara Utama untuk Dibaiki')}</span>
                      </p>
                      <p className="text-[13px] sm:text-sm text-slate-800 dark:text-slate-200 leading-snug break-words">
                        {feedbackView.compactImprovement.text ||
                          tr(
                            language,
                            '可以补充一个简短具体的例子，让回答更清楚。',
                            'Add one brief example to make your point clearer.',
                            'Tambah satu contoh ringkas supaya isi anda lebih jelas.',
                          )}
                      </p>
                    </div>
                  </div>

                  {/* Subordinate, Supportive Score Context */}
                  <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-[13px] text-slate-700 dark:text-slate-300">
                      <span className="font-medium tabular-nums">
                        {tr(language, '本题练习参考分：', 'Answer Score: ', 'Skor Jawapan: ')}
                        {scoreValue}/100
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          isGapFromStandard
                            ? 'text-amber-800 dark:text-amber-300'
                            : 'text-emerald-800 dark:text-emerald-300'
                        }`}
                      >
                        {isGapFromStandard ? (
                          <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {scoreValue >= 80
                            ? tr(language, '回答清晰完整', 'Strong Answer', 'Jawapan Baik')
                            : scoreValue >= 65
                              ? tr(language, '基础清楚良好', 'Good Start', 'Permulaan Baik')
                              : tr(language, '建议多加练习', 'More Practice Recommended', 'Disyorkan Lebih Latihan')}
                        </span>
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed break-words">
                      {tr(
                        language,
                        '此分数仅用于参考这一道题的回答内容，并不代表你的聪明程度、性格或未来工作能力。',
                        'This score only reflects this single answer — not your intelligence, personality, or ability to succeed at work.',
                        'Skor ini hanya menilai jawapan ini sahaja — bukan kecerdasan, personaliti, atau keupayaan kerja anda.',
                      )}
                    </p>
                  </div>

                  {/* Expandable Detailed Feedback (All Collapsed by Default, single hairline dividers) */}
                  <div className="border-t border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
                    {/* Detailed What You Did Well */}
                    <div>
                      <button
                        type="button"
                        onClick={() => toggleFeedbackPanel('strengths')}
                        aria-expanded={expandedFeedbackSections.strengths}
                        className="w-full min-h-[44px] py-2.5 px-1 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-lg transition-colors"
                      >
                        <span className="text-[13px] sm:text-sm font-medium text-slate-900 dark:text-slate-100 break-words">
                          {tr(language, '详细做得好的地方', 'Detailed What You Did Well', 'Perincian Apa yang Baik')}
                          {feedbackView.strengths.length > 0 && (
                            <span className="ml-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              ({feedbackView.strengths.length})
                            </span>
                          )}
                        </span>
                        {expandedFeedbackSections.strengths ? (
                          <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                        )}
                      </button>
                      {expandedFeedbackSections.strengths && (
                        <div className="pb-3 pt-1 px-1 text-[13px] sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                          {feedbackView.strengths.length > 0 ? (
                            <ul className="list-disc pl-5 space-y-1.5 break-words">
                              {feedbackView.strengths.map((s, idx) => (
                                <li key={idx}>{s}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-slate-600 dark:text-slate-300">
                              {tr(language, '暂无更多亮点详情。', 'No additional strength points listed.', 'Tiada butiran kekuatan tambahan.')}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Detailed What You Can Improve */}
                    <div>
                      <button
                        type="button"
                        onClick={() => toggleFeedbackPanel('improvements')}
                        aria-expanded={expandedFeedbackSections.improvements}
                        className="w-full min-h-[44px] py-2.5 px-1 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-lg transition-colors"
                      >
                        <span className="text-[13px] sm:text-sm font-medium text-slate-900 dark:text-slate-100 break-words">
                          {tr(language, '详细可以改进的地方', 'Detailed What You Can Improve', 'Perincian Apa yang Boleh Dibaiki')}
                          {feedbackView.improvements.length > 0 && (
                            <span className="ml-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              ({feedbackView.improvements.length})
                            </span>
                          )}
                        </span>
                        {expandedFeedbackSections.improvements ? (
                          <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                        )}
                      </button>
                      {expandedFeedbackSections.improvements && (
                        <div className="pb-3 pt-1 px-1 text-[13px] sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                          {feedbackView.improvements.length > 0 ? (
                            <ul className="list-disc pl-5 space-y-1.5 break-words">
                              {feedbackView.improvements.map((imp, idx) => (
                                <li key={idx}>{imp}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-slate-600 dark:text-slate-300">
                              {tr(language, '暂无更多改进详情。', 'No additional improvement points listed.', 'Tiada cadangan penambahbaikan tambahan.')}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Example Answer */}
                    {feedbackView.primaryExample && (
                      <div>
                        <button
                          type="button"
                          onClick={() => toggleFeedbackPanel('example')}
                          aria-expanded={expandedFeedbackSections.example}
                          className="w-full min-h-[44px] py-2.5 px-1 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-lg transition-colors"
                        >
                          <span className="text-[13px] sm:text-sm font-medium text-slate-900 dark:text-slate-100 break-words">
                            {tr(language, '参考示例回答', 'Example Answer', 'Contoh Jawapan')}
                          </span>
                          {expandedFeedbackSections.example ? (
                            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                          )}
                        </button>
                        {expandedFeedbackSections.example && (
                          <div className="pb-3 pt-1.5 px-1 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                                {tr(
                                  language,
                                  '可参考表达结构，用自己的话回答。',
                                  'Use this as a guide in your own words.',
                                  'Gunakan ini sebagai panduan dengan ayat anda sendiri.',
                                )}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyExample(feedbackView.primaryExample)}
                                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-teal-600 text-xs font-medium text-slate-900 dark:text-slate-100 shrink-0"
                              >
                                {copiedExample ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>
                                  {copiedExample
                                    ? tr(language, '已复制', 'Copied', 'Disalin')
                                    : tr(language, '复制示例', 'Copy Example Answer', 'Salin Contoh Jawapan')}
                                </span>
                              </button>
                            </div>
                            <p className="text-[13px] sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line break-words">
                              {feedbackView.primaryExample}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Additional Suggestions */}
                    <div>
                      <button
                        type="button"
                        onClick={() => toggleFeedbackPanel('suggestions')}
                        aria-expanded={expandedFeedbackSections.suggestions}
                        className="w-full min-h-[44px] py-2.5 px-1 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-lg transition-colors"
                      >
                        <span className="text-[13px] sm:text-sm font-medium text-slate-900 dark:text-slate-100 break-words">
                          {tr(language, '额外参考建议', 'Additional Suggestions', 'Cadangan Tambahan')}
                        </span>
                        {expandedFeedbackSections.suggestions ? (
                          <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                        )}
                      </button>
                      {expandedFeedbackSections.suggestions && (
                        <div className="pb-3 pt-1.5 px-1 space-y-2.5 text-[13px] sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed break-words">
                          {feedbackView.fullOverallSummary && (
                            <div>
                              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                                {tr(language, '完整总体反馈', 'Full Overall Feedback', 'Maklum Balas Keseluruhan Penuh')}
                              </p>
                              <p>{feedbackView.fullOverallSummary}</p>
                            </div>
                          )}
                          {feedbackView.secondaryExample && (
                            <div>
                              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                                {tr(language, '补充参考回答', 'Additional Sample Answer', 'Contoh Jawapan Tambahan')}
                              </p>
                              <p className="whitespace-pre-line">{feedbackView.secondaryExample}</p>
                            </div>
                          )}
                          {feedbackView.keyConcepts.length > 0 && (
                            <p>
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {tr(language, '可提及的关键词：', 'Helpful keywords: ', 'Kata kunci berguna: ')}
                              </span>
                              {feedbackView.keyConcepts.join(' · ')}
                            </p>
                          )}
                          {feedbackView.structureSteps.length > 0 && (
                            <div>
                              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                {tr(language, '建议表达步骤', 'Suggested Answer Structure', 'Cadangan Susunan Jawapan')}
                              </p>
                              <ol className="list-decimal pl-5 space-y-1">
                                {feedbackView.structureSteps.map((step, idx) => (
                                  <li key={idx}>{step}</li>
                                ))}
                              </ol>
                            </div>
                          )}
                          {!feedbackView.fullOverallSummary &&
                            !feedbackView.secondaryExample &&
                            feedbackView.keyConcepts.length === 0 &&
                            feedbackView.structureSteps.length === 0 && (
                              <p className="text-slate-600 dark:text-slate-300">
                                {scoreValue >= 65
                                  ? tr(
                                      language,
                                      '你的核心内容已经明确，接下来可以在口语练习中用自然清晰的句子说出。',
                                      'Your core points are clear. Try saying them aloud naturally in speaking practice.',
                                      'Isi utama anda jelas. Cuba sebutkannya secara semula jadi dalam latihan bertutur.',
                                    )
                                  : tr(
                                      language,
                                      '建议先直接回答问题要点，再补充一个简短的实际做法或结果。',
                                      'Lead with your direct point first, then add one short real step or outcome.',
                                      'Mulakan dengan isi utama dahulu, kemudian tambah satu contoh tindakan ringkas.',
                                    )}
                              </p>
                            )}
                        </div>
                      )}
                    </div>
                  </div>
                </section>
                ) : null}

                {/* 2. Your Next Step — Primary Action Area for Speaking Practice */}
                <section
                  aria-label={tr(language, '下一步练习', 'Your Next Step', 'Langkah Seterusnya')}
                  className="bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-800 rounded-2xl p-3.5 sm:p-5 space-y-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <h3 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
                        {tr(language, '下一步练习', 'Your Next Step', 'Langkah Seterusnya')}
                      </h3>
                      <p className="text-[13px] sm:text-sm text-slate-600 dark:text-slate-300">
                        {tr(
                          language,
                          '选择你想用哪种方式继续练习。',
                          'Choose how you want to practise.',
                          'Pilih cara anda ingin berlatih.',
                        )}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-medium shrink-0 ${
                        currentSpeakingStatus === 'completed'
                          ? 'text-emerald-800 dark:text-emerald-300'
                          : currentSpeakingStatus === 'in_progress'
                            ? 'text-amber-800 dark:text-amber-300'
                            : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {currentSpeakingStatus === 'completed' && (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {tr(language, '口语状态：', 'Speaking: ', 'Bertutur: ')}
                        {statusText(currentSpeakingStatus)}
                      </span>
                    </span>
                  </div>

                  {/* Two Equal, Clear Choices with Titles & Descriptions */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                    <button
                      type="button"
                      onClick={handleSelectPractiseSpeakingNow}
                      aria-pressed={currentSpeakingChoice === 'now'}
                      className={`min-h-[76px] w-full text-left p-3.5 rounded-xl border transition-colors flex items-start gap-3 ${
                        currentSpeakingChoice === 'now'
                          ? 'bg-teal-50/80 dark:bg-teal-950/40 border-teal-600 dark:border-teal-500 text-slate-900 dark:text-slate-100'
                          : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 hover:border-teal-600 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      <Mic
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          currentSpeakingChoice === 'now'
                            ? 'text-teal-700 dark:text-teal-300'
                            : 'text-teal-700 dark:text-teal-400'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="space-y-0.5 min-w-0">
                        <span className="block text-sm font-semibold">
                          {tr(language, '现在练习口语', 'Practise Speaking Now', 'Berlatih Bertutur Sekarang')}
                        </span>
                        <span className="block text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-snug break-words">
                          {tr(
                            language,
                            '按自己的节奏大声练习说出你的回答。',
                            'Practise saying your answer aloud at your own pace.',
                            'Berlatih menyebut jawapan anda mengikut keselesaan anda.',
                          )}
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSelectPractiseLater}
                      aria-pressed={currentSpeakingChoice === 'later'}
                      className={`min-h-[76px] w-full text-left p-3.5 rounded-xl border transition-colors flex items-start gap-3 ${
                        currentSpeakingChoice === 'later'
                          ? 'bg-slate-100 dark:bg-slate-800 border-slate-700 dark:border-slate-300 text-slate-900 dark:text-slate-100'
                          : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 hover:border-slate-500 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      <ArrowRight
                        className="w-5 h-5 shrink-0 mt-0.5 text-slate-700 dark:text-slate-300"
                        aria-hidden="true"
                      />
                      <span className="space-y-0.5 min-w-0">
                        <span className="block text-sm font-semibold">
                          {tr(language, '稍后再练', 'Practise Later', 'Berlatih Kemudian')}
                        </span>
                        <span className="block text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-snug break-words">
                          {tr(
                            language,
                            '先跳过这题的口语练习，直接继续下一题。',
                            'Skip speaking practice for this question and continue.',
                            'Langkau latihan bertutur untuk soalan ini dan teruskan.',
                          )}
                        </span>
                      </span>
                    </button>
                  </div>

                  {/* Speaking Practice Workspace (opens when Practise Speaking Now is selected or already completed) */}
                  {(currentSpeakingChoice === 'now' || currentSpeakingStatus === 'completed') && (
                    <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                      <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300">
                        {tr(
                          language,
                          '无需担心口音、停顿或语速，麦克风完全按你的节奏使用。',
                          'Take your time. Accents, pauses, and speaking speed are never penalized.',
                          'Ambil masa anda. Loghat, jeda, dan kelajuan pertuturan tidak dinilai.',
                        )}
                      </p>

                      {/* Answer Option Selection */}
                      <div className="p-3 sm:p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 space-y-2.5">
                        <div className="space-y-2">
                          <p className="text-[13px] sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {tr(
                              language,
                              '你想用哪一个内容来练习口语？',
                              'What would you like to practise speaking?',
                              'Apakah yang anda ingin gunakan untuk latihan bertutur?',
                            )}
                          </p>
                          <div className="flex flex-col min-[420px]:flex-row gap-2 w-full sm:w-auto">
                            <button
                              type="button"
                              onClick={() => handleSelectSpeakingAnswerSource('own')}
                              className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl border text-[13px] sm:text-sm font-medium transition-colors ${
                                currentSpeakingAnswerSource === 'own'
                                  ? 'bg-teal-700 text-white border-teal-700'
                                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              <span>{tr(language, '我自己的回答', 'My Own Answer', 'Jawapan Saya Sendiri')}</span>
                            </button>

                            {!isRealisticMode && (
                              <button
                                type="button"
                                onClick={() => handleSelectSpeakingAnswerSource('ai')}
                                className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl border text-[13px] sm:text-sm font-medium transition-colors ${
                                  currentSpeakingAnswerSource === 'ai'
                                    ? 'bg-teal-700 text-white border-teal-700'
                                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                                }`}
                              >
                                {loadingSuggestedAnswer && currentSpeakingAnswerSource === 'ai' ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                                ) : (
                                  <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                )}
                                <span>{tr(language, 'AI 建议参考回答', 'AI Suggested Answer', 'Jawapan Cadangan AI')}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="p-3 rounded-lg bg-white dark:bg-slate-900 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                              {currentSpeakingAnswerSource === 'ai'
                                ? tr(language, '当前显示：AI 建议参考回答', 'Showing: AI Suggested Answer', 'Dipaparkan: Jawapan Cadangan AI')
                                : tr(language, '当前显示：我自己的回答', 'Showing: My Own Answer', 'Dipaparkan: Jawapan Saya Sendiri')}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {currentSpeakingAnswerSource === 'ai' && (
                                <button
                                  type="button"
                                  onClick={() => void fetchSuggestedAnswer(true)}
                                  disabled={loadingSuggestedAnswer}
                                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium disabled:opacity-50"
                                >
                                  <RefreshCw className={`w-3 h-3 ${loadingSuggestedAnswer ? 'animate-spin' : ''}`} aria-hidden="true" />
                                  <span>{tr(language, '换一个建议', 'New Suggestion', 'Cadangan Lain')}</span>
                                </button>
                              )}
                              {ttsSupported && activeSpeakingPracticeText.trim().length > 0 && (
                                <TtsPlaybackBar
                                  controlKey={`interview-speak-practice-${currentSpeakingAnswerSource}`}
                                  text={activeSpeakingPracticeText}
                                  language={language}
                                  readLabel={tr(language, '先听参考回答', 'Listen', 'Dengar')}
                                  compact
                                />
                              )}
                            </div>
                          </div>

                          {currentSpeakingAnswerSource === 'ai' ? (
                            loadingSuggestedAnswer ? (
                              <div className="flex items-center gap-2 text-sm py-2">
                                <Loader2 className="w-4 h-4 animate-spin text-teal-600 shrink-0" aria-hidden="true" />
                                <span>
                                  {tr(language, '正在结合目标职位生成简短自然的示例回答...', 'Creating a short suggested answer...', 'Menjana jawapan cadangan...')}
                                </span>
                              </div>
                            ) : suggestedAnswerError ? (
                              <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex flex-wrap items-center justify-between gap-2 text-xs text-red-700 dark:text-red-300">
                                <span>{suggestedAnswerError}</span>
                                <button
                                  type="button"
                                  onClick={() => void fetchSuggestedAnswer(true)}
                                  className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-red-300 font-medium"
                                >
                                  {tr(language, '重试', 'Try Again', 'Cuba Lagi')}
                                </button>
                              </div>
                            ) : (
                              <p className="text-[13px] sm:text-sm text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-line break-words">
                                {currentSuggestedAnswer}
                              </p>
                            )
                          ) : (
                            <p className="text-[13px] sm:text-sm text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-line break-words">
                              {currentAnswer}
                            </p>
                          )}
                        </div>
                      </div>

                      {currentSpeakingChoice === 'now' && (
                        <>
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                            <button
                              type="button"
                              onClick={toggleSpeakingPracticeMic}
                              disabled={speakingCheckingMic}
                              className={`w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border text-[13px] sm:text-sm font-medium transition-colors ${
                                isSpeakingPracticeListening
                                  ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-700 dark:text-red-300'
                                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {speakingCheckingMic ? (
                                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                              ) : isSpeakingPracticeListening ? (
                                <MicOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                              ) : (
                                <Mic className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
                              )}
                              <span>
                                {speakingCheckingMic
                                  ? tr(language, '正在检查麦克风...', 'Checking Microphone...', 'Menyemak Mikrofon...')
                                  : isSpeakingPracticeListening
                                    ? tr(language, '停止麦克风练习', 'Stop Microphone Practice', 'Henti Latihan Mikrofon')
                                    : tr(language, '开始麦克风练习', 'Start Speaking with Microphone', 'Mula Bertutur dengan Mikrofon')}
                              </span>
                            </button>

                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              {currentSpeakingAttemptCount > 0
                                ? tr(
                                    language,
                                    `已完成 ${currentSpeakingAttemptCount} 次有效口语练习`,
                                    `Attempts captured: ${currentSpeakingAttemptCount} (ready to complete)`,
                                    `Cubaan berjaya direkod: ${currentSpeakingAttemptCount}`,
                                  )
                                : tr(
                                    language,
                                    '完成 1 次麦克风练习即可标记完成',
                                    'Complete 1 microphone attempt to unlock completion',
                                    'Lengkapkan 1 cubaan mikrofon dahulu',
                                  )}
                            </span>
                          </div>

                          {speakingMicError && (
                            <div role="alert" className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs sm:text-sm text-red-700 dark:text-red-300">
                              {speakingMicError}
                            </div>
                          )}

                          {currentSpeakingTranscript && (
                            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 text-[13px] sm:text-sm text-slate-900 dark:text-slate-100 break-words">
                              <span className="font-semibold block mb-1">
                                {tr(language, '语音识别记录（不打分）：', 'Captured Speech (No Score):', 'Ucapan Direkod (Tiada Skor):')}
                              </span>
                              <span className="whitespace-pre-line">{currentSpeakingTranscript}</span>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={handleCompleteSpeakingPractice}
                            disabled={!canCompleteSpeaking || isSpeakingPracticeListening}
                            className={`w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border text-[13px] sm:text-sm font-semibold transition-colors disabled:opacity-50 ${
                              currentSpeakingStatus === 'completed'
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : canCompleteSpeaking
                                  ? 'bg-teal-700 hover:bg-teal-800 text-white border-teal-700'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>
                              {currentSpeakingStatus === 'completed'
                                ? tr(language, '已完成口语练习', 'Speaking Practice Completed', 'Latihan Bertutur Selesai')
                                : tr(language, '完成口语练习', 'Complete Speaking Practice', 'Lengkapkan Latihan Bertutur')}
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {currentSpeakingStatus === 'completed' && (
                    <p className="text-xs sm:text-[13px] font-medium text-emerald-700 dark:text-emerald-300">
                      {tr(
                        language,
                        '已完成口语练习。',
                        'Speaking practice completed.',
                        'Latihan bertutur selesai.',
                      )}
                    </p>
                  )}

                  {currentSpeakingChoice === 'later' && currentSpeakingStatus !== 'completed' && (
                    <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-300">
                      {tr(
                        language,
                        '已跳过口语练习，你可以继续下一题。',
                        'Speaking practice skipped. You can continue.',
                        'Latihan bertutur dilangkau. Anda boleh teruskan.',
                      )}
                    </p>
                  )}

                  {currentSpeakingChoice === 'none' && currentSpeakingStatus === 'not_started' && (
                    <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300">
                      {tr(
                        language,
                        '请选择“现在练习口语”或“稍后再练”以继续。',
                        'Choose whether to practise speaking now or later.',
                        'Pilih sama ada mahu berlatih bertutur sekarang atau kemudian.',
                      )}
                    </p>
                  )}

                  {currentSpeakingChoice === 'now' && currentSpeakingStatus !== 'completed' && (
                    <p className="text-xs sm:text-[13px] text-amber-800 dark:text-amber-300 font-medium">
                      {tr(
                        language,
                        '请完成口语练习后再继续下一题。',
                        'Complete your speaking practice to continue.',
                        'Lengkapkan latihan bertutur anda untuk meneruskan.',
                      )}
                    </p>
                  )}
                </section>

                {/* Bottom Row: Follow-up Question (Practice Mode only) + Next Step Controls / Progression Hint */}
                <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 w-full">
                  {!isRealisticMode && (
                    <button
                      type="button"
                      onClick={() => void handleAskFollowUp()}
                      disabled={loadingFollowup || loadingQuestion || evaluating}
                      className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      {loadingFollowup ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                      ) : (
                        <MessageSquarePlus className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {loadingFollowup
                          ? tr(language, '正在生成追问...', 'Loading Follow-up...', 'Memuatkan Susulan...')
                          : tr(language, '练习追问问题', 'Practise Follow-up Question', 'Latih Soalan Susulan')}
                      </span>
                    </button>
                  )}

                  {canGoNext || canCompleteSessionNow ? (
                    <div className="ml-auto flex flex-wrap items-center justify-end gap-2 shrink-0">
                      {canGoNext && (
                        <button
                          type="button"
                          onClick={() => void handleNextQuestion()}
                          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
                        >
                          <span>
                            {isRealisticMode
                              ? tr(language, '继续面试对话', 'Continue Interview', 'Teruskan Temu Duga')
                              : tr(language, '下一题', 'Next Question', 'Soalan Seterusnya')}
                          </span>
                          <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                        </button>
                      )}

                      {canCompleteSessionNow && (
                        <button
                          type="button"
                          onClick={() => void handleFinishAndCompleteInterview()}
                          disabled={generatingReport || evaluating}
                          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
                        >
                          {generatingReport ? (
                            <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                          ) : (
                            <FileCheck2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            {generatingReport
                              ? tr(language, '正在完成...', 'Completing...', 'Melengkapkan...')
                              : tr(language, '完成面试并查看总结', 'Complete Interview', 'Lengkapkan Temu Duga')}
                          </span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="ml-auto text-xs text-slate-600 dark:text-slate-300 text-right">
                      {currentSpeakingChoice === 'now'
                        ? tr(
                            language,
                            '请先完成口语练习，再继续下一题。',
                            'Complete your speaking practice to continue.',
                            'Lengkapkan latihan bertutur anda untuk meneruskan.',
                          )
                        : tr(
                            language,
                            '请先选择“现在练习口语”或“稍后再练”。',
                            'Choose whether to practise speaking now or later.',
                            'Pilih sama ada mahu berlatih bertutur sekarang atau kemudian.',
                          )}
                    </p>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Exit Save-Failure Warning Dialog (Never silently discard answers) */}
      {exitFailedModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-red-300 dark:border-red-800 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1.5">
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                  {tr(
                    language,
                    '保存未完成，暂未退出面试',
                    'Could Not Save to Browser Storage',
                    'Gagal Menyimpan ke Storan Pelayar',
                  )}
                </h2>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {tr(
                    language,
                    '当前写入浏览器本地存储失败。你的所有回答与当前题目仍安全保留在临时恢复区中。建议点击“重试保存”后再退出。',
                    'Writing to browser local storage failed. Your latest answers and question progress remain safely preserved in local recovery. Please retry saving before leaving.',
                    'Penulisan ke storan tempatan pelayar gagal. Jawapan terkini anda masih disimpan dalam pemulihan sementara. Sila cuba simpan semula sebelum keluar.',
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setExitFailedModalOpen(false)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                {tr(language, '留在当前面试', 'Stay in Interview', 'Kekal di Temu Duga')}
              </button>
              <button
                type="button"
                onClick={handleRetryExitSave}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold"
              >
                {tr(language, '重试保存并退出', 'Retry Save', 'Cuba Simpan Semula')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
