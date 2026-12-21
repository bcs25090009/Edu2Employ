import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  History,
  Info,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  getBaselineCommScenarios,
  getBaselineSimScenarios,
  getCommDetailsPlaceholder,
  resolveWorkplaceJobContext,
} from '../data/workplacePersonalization';
import { IT_ROLES, tr } from '../i18n';
import {
  ChecklistPriority,
  ChecklistTask,
  ITRoleId,
  Language,
  LocalizedCommScenarioItem,
  LocalizedSimScenarioItem,
  PersonalizedWorkplacePack,
  SavedJobPrepProfile,
  WorkplaceCommResult,
  WorkplaceSimFeedback,
  WorkplaceSubTab,
} from '../types';
import {
  formatCompletedTimestamp,
  formatOptionalTime,
  getDailyChecklistProgress,
  getLocalDateKey,
  groupHistoryTasks,
  isCompletedToday,
  mergeAiSimplifiedSteps,
  restoreChecklistTask,
  setTaskScheduledTime,
  toggleChecklistSubStepDone,
  toggleChecklistTaskDone,
} from '../utils/checklistUtils';
import {
  getJobPrepContentSignature,
  isValidJobPrepProfile,
  toCompactJobPrepContext,
} from '../utils/jobPrepUtils';
import { readStorage, removeStorage, SaveState, writeStorage } from '../utils/storage';
import { localizeAiErrorMessage, postJsonWithAiRetry, stopTts } from '../utils/streamAndSpeech';
import { SaveStatusBadge } from './SaveStatusBadge';
import { TaskGuidePanel } from './TaskGuidePanel';
import { TtsPlaybackBar } from './TtsPlaybackBar';

const WORKPLACE_SIM_SESSION_KEY = 'edu2employ_workplace_sim_session_v1';
const WORKPLACE_PERSONALIZED_PACK_KEY = 'edu2employ_workplace_personalized_v1';

interface SavedSimSession {
  jobPrepSignature?: string;
  simScenarioId: string;
  selectedOptionId: string | null;
  customSimInput: string;
  simFeedback: WorkplaceSimFeedback | null;
}

interface WorkplaceSupportViewProps {
  language: Language;
  targetRole: ITRoleId;
  subTab: WorkplaceSubTab;
  simpleLanguage: boolean;
  focusedView?: boolean;
  checklist: ChecklistTask[];
  onChangeChecklist: (next: ChecklistTask[]) => void;
  checklistSaveState?: SaveState;
  completedScenarioIds: string[];
  onCompleteScenario: (scenarioId: string) => void;
  jobPrepProfile?: SavedJobPrepProfile | null;
  onOpenJobPrep?: () => void;
  onBackToCareerHub?: () => void;
  onBackToWorkplaceHub?: () => void;
}

export function WorkplaceSupportView({
  language,
  targetRole,
  subTab,
  simpleLanguage,
  focusedView = false,
  checklist,
  onChangeChecklist,
  checklistSaveState = 'idle',
  completedScenarioIds,
  onCompleteScenario,
  jobPrepProfile = null,
  onBackToCareerHub,
  onBackToWorkplaceHub,
}: WorkplaceSupportViewProps) {
  const validJobPrep = useMemo(
    () => (isValidJobPrepProfile(jobPrepProfile) ? jobPrepProfile : null),
    [jobPrepProfile],
  );
  const jobPrepSignature = useMemo(
    () => getJobPrepContentSignature(validJobPrep),
    [validJobPrep],
  );
  const compactJobContext = useMemo(
    () => toCompactJobPrepContext(validJobPrep),
    [validJobPrep],
  );
  const workplaceJobCtx = useMemo(
    () => resolveWorkplaceJobContext(validJobPrep, targetRole, language),
    [validJobPrep, targetRole, language],
  );

  const fallbackItRoleLabel = IT_ROLES.find((r) => r.id === targetRole)?.label[language] || targetRole;
  const headerRoleLabel =
    (subTab === 'communication' || subTab === 'simulator') && workplaceJobCtx.hasJobPrep
      ? `${workplaceJobCtx.jobTitle} · ${workplaceJobCtx.industryLabel}`
      : fallbackItRoleLabel;

  useEffect(() => {
    return () => {
      stopTts();
    };
  }, [subTab]);

  // --- PERSONALIZED JOB PREP SYNC FOR COMMUNICATION HELPER & SIMULATOR ---
  const baselineCommScenarios = useMemo(
    () => getBaselineCommScenarios(workplaceJobCtx, language),
    [workplaceJobCtx, language],
  );
  const baselineSimScenarios = useMemo(
    () => getBaselineSimScenarios(workplaceJobCtx, language),
    [workplaceJobCtx, language],
  );

  const [personalizedPack, setPersonalizedPack] = useState<PersonalizedWorkplacePack | null>(() => {
    const cached = readStorage<PersonalizedWorkplacePack | null>(WORKPLACE_PERSONALIZED_PACK_KEY, null);
    if (
      cached &&
      cached.jobPrepSignature === jobPrepSignature &&
      cached.language === language &&
      cached.simpleLanguage === simpleLanguage &&
      Array.isArray(cached.commScenarios) &&
      cached.commScenarios.length > 0 &&
      Array.isArray(cached.simScenarios) &&
      cached.simScenarios.length > 0
    ) {
      return cached;
    }
    return null;
  });
  const [packLoading, setPackLoading] = useState(false);
  const [packError, setPackError] = useState<string | null>(null);
  const packAbortRef = useRef<AbortController | null>(null);
  const lastAutoFailedSignatureRef = useRef<string | null>(null);

  const matchingPersonalizedPack = useMemo(() => {
    if (!validJobPrep || !personalizedPack) return null;
    if (
      personalizedPack.jobPrepSignature !== jobPrepSignature ||
      personalizedPack.language !== language ||
      personalizedPack.simpleLanguage !== simpleLanguage
    ) {
      return null;
    }
    return personalizedPack;
  }, [validJobPrep, personalizedPack, jobPrepSignature, language, simpleLanguage]);

  const fetchPersonalizedPack = useCallback(
    async (force = false) => {
      if (!validJobPrep || !compactJobContext || !jobPrepSignature) return;

      if (force) {
        lastAutoFailedSignatureRef.current = null;
      } else {
        const cached = readStorage<PersonalizedWorkplacePack | null>(
          WORKPLACE_PERSONALIZED_PACK_KEY,
          null,
        );
        if (
          cached &&
          cached.jobPrepSignature === jobPrepSignature &&
          cached.language === language &&
          cached.simpleLanguage === simpleLanguage &&
          Array.isArray(cached.commScenarios) &&
          cached.commScenarios.length > 0 &&
          Array.isArray(cached.simScenarios) &&
          cached.simScenarios.length > 0
        ) {
          lastAutoFailedSignatureRef.current = null;
          setPersonalizedPack(cached);
          setPackError(null);
          return;
        }
      }

      if (packAbortRef.current) {
        packAbortRef.current.abort();
      }
      const controller = new AbortController();
      packAbortRef.current = controller;

      setPackLoading(true);
      setPackError(null);
      try {
        const data = await postJsonWithAiRetry<{
          commScenarios?: LocalizedCommScenarioItem[];
          simScenarios?: LocalizedSimScenarioItem[];
        }>(
          '/api/workplace/personalize',
          {
            jobPrepContext: compactJobContext,
            targetJobTitle: workplaceJobCtx.jobTitle,
            industryLabel: workplaceJobCtx.industryLabel,
            rawDescriptionSnippet: workplaceJobCtx.rawDescriptionSnippet,
            language,
            simpleLanguage,
          },
          {
            signal: controller.signal,
            fallbackError: 'Could not personalize workplace scenarios.',
          },
        );
        const nextPack: PersonalizedWorkplacePack = {
          jobPrepSignature,
          language,
          simpleLanguage,
          generatedAt: new Date().toISOString(),
          commScenarios: Array.isArray(data.commScenarios) ? data.commScenarios : [],
          simScenarios: Array.isArray(data.simScenarios) ? data.simScenarios : [],
        };
        if (nextPack.commScenarios.length > 0 && nextPack.simScenarios.length > 0) {
          lastAutoFailedSignatureRef.current = null;
          setPersonalizedPack(nextPack);
          writeStorage(WORKPLACE_PERSONALIZED_PACK_KEY, nextPack);
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        lastAutoFailedSignatureRef.current = jobPrepSignature;
        setPackError(
          localizeAiErrorMessage(
            err,
            language,
            tr(
              language,
              '暂时无法更新个性化情景，已先为你展示适配该岗位的练习示例。',
              'Could not refresh AI scenarios right now; showing tailored baseline examples.',
              'Tidak dapat menyegarkan situasi AI buat masa ini; memaparkan contoh asas yang disesuaikan.',
            ),
          ),
        );
      } finally {
        if (packAbortRef.current === controller) {
          setPackLoading(false);
        }
      }
    },
    [validJobPrep, compactJobContext, jobPrepSignature, workplaceJobCtx, language, simpleLanguage],
  );

  useEffect(() => {
    return () => {
      packAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (subTab !== 'communication' && subTab !== 'simulator') return;
    if (!validJobPrep) {
      lastAutoFailedSignatureRef.current = null;
      setPersonalizedPack(null);
      setPackError(null);
      return;
    }
    if (!matchingPersonalizedPack && lastAutoFailedSignatureRef.current !== jobPrepSignature) {
      void fetchPersonalizedPack(false);
    }
  }, [subTab, validJobPrep, matchingPersonalizedPack, jobPrepSignature, fetchPersonalizedPack]);

  const activeCommScenarios: LocalizedCommScenarioItem[] = useMemo(
    () =>
      matchingPersonalizedPack && matchingPersonalizedPack.commScenarios.length > 0
        ? matchingPersonalizedPack.commScenarios
        : baselineCommScenarios,
    [matchingPersonalizedPack, baselineCommScenarios],
  );

  const activeSimScenarios: LocalizedSimScenarioItem[] = useMemo(
    () =>
      matchingPersonalizedPack && matchingPersonalizedPack.simScenarios.length > 0
        ? matchingPersonalizedPack.simScenarios
        : baselineSimScenarios,
    [matchingPersonalizedPack, baselineSimScenarios],
  );

  // --- MODULE B: WORKPLACE COMMUNICATION HELPER ---
  const [commScenarioId, setCommScenarioId] = useState(() => baselineCommScenarios[0].id);
  const [commStyle, setCommStyle] = useState<'simple' | 'professional'>('simple');
  const [commFormat, setCommFormat] = useState<'short' | 'email'>('short');
  const [commDetails, setCommDetails] = useState('');
  const [customCommResult, setCustomCommResult] = useState<WorkplaceCommResult | null>(null);
  const [commLoading, setCommLoading] = useState(false);
  const [commError, setCommError] = useState<string | null>(null);
  const [copiedComm, setCopiedComm] = useState(false);
  const [commDropdownOpen, setCommDropdownOpen] = useState(false);
  const commDropdownRef = useRef<HTMLDivElement | null>(null);

  const selectedCommScenario =
    activeCommScenarios.find((s) => s.id === commScenarioId) ?? activeCommScenarios[0];

  const activeCommOutput: WorkplaceCommResult =
    customCommResult || selectedCommScenario.templates[commStyle][commFormat];

  const handleCustomizeComm = async () => {
    if (commLoading) return;
    setCommLoading(true);
    setCommError(null);
    try {
      const data = await postJsonWithAiRetry<WorkplaceCommResult>(
        '/api/workplace/communicate',
        {
          scenarioLabel: selectedCommScenario.label,
          details: commDetails,
          wordingStyle: commStyle,
          format: commFormat,
          language,
          simpleLanguage,
          jobPrepContext: compactJobContext,
          targetJobTitle: workplaceJobCtx.jobTitle,
          industryLabel: workplaceJobCtx.industryLabel,
          rawDescriptionSnippet: workplaceJobCtx.rawDescriptionSnippet,
        },
        { fallbackError: 'Failed to customize message.' },
      );
      setCustomCommResult(data);
    } catch (err) {
      setCommError(localizeAiErrorMessage(err, language));
    } finally {
      setCommLoading(false);
    }
  };

  const handleCopyComm = async () => {
    const full =
      commFormat === 'email' && activeCommOutput.subject
        ? `${tr(language, '主题', 'Subject', 'Subjek')}: ${activeCommOutput.subject}\n\n${activeCommOutput.message}`
        : activeCommOutput.message;
    try {
      await navigator.clipboard.writeText(full);
      setCopiedComm(true);
      setTimeout(() => setCopiedComm(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  // --- MODULE C: WORKPLACE SITUATION SIMULATOR ---
  const [savedSim] = useState<SavedSimSession | null>(() => {
    const raw = readStorage<SavedSimSession | null>(WORKPLACE_SIM_SESSION_KEY, null);
    if (!raw || (raw.jobPrepSignature || '') !== jobPrepSignature) {
      return null;
    }
    return raw;
  });
  const [simScenarioId, setSimScenarioId] = useState<string>(
    () => savedSim?.simScenarioId || baselineSimScenarios[0].id,
  );
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(
    () => savedSim?.selectedOptionId ?? null,
  );
  const [customSimInput, setCustomSimInput] = useState<string>(
    () => savedSim?.customSimInput ?? '',
  );
  const [simFeedback, setSimFeedback] = useState<WorkplaceSimFeedback | null>(
    () => savedSim?.simFeedback ?? null,
  );
  const [simSaveState, setSimSaveState] = useState<SaveState>('idle');
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);
  const [simDropdownOpen, setSimDropdownOpen] = useState(false);
  const simDropdownRef = useRef<HTMLDivElement | null>(null);

  // Clear stale scenarios, drafts, and feedback immediately whenever Personalized Job Preparation changes
  const prevJobPrepSigRef = useRef(jobPrepSignature);
  useEffect(() => {
    if (prevJobPrepSigRef.current === jobPrepSignature) return;
    prevJobPrepSigRef.current = jobPrepSignature;

    setPersonalizedPack(null);
    setPackError(null);
    setCommScenarioId(baselineCommScenarios[0].id);
    setCommDetails('');
    setCustomCommResult(null);
    setCommError(null);
    setCommDropdownOpen(false);

    setSimScenarioId(baselineSimScenarios[0].id);
    setSelectedOptionId(null);
    setCustomSimInput('');
    setSimFeedback(null);
    setSimError(null);
    setSimDropdownOpen(false);
    removeStorage(WORKPLACE_SIM_SESSION_KEY);
  }, [jobPrepSignature, baselineCommScenarios, baselineSimScenarios]);

  // Keep selected scenario ID aligned when personalized scenarios load cleanly
  useEffect(() => {
    if (!activeCommScenarios.some((sc) => sc.id === commScenarioId)) {
      setCommScenarioId(activeCommScenarios[0].id);
      if (!commDetails.trim()) {
        setCustomCommResult(null);
      }
    }
  }, [activeCommScenarios, commScenarioId, commDetails]);

  useEffect(() => {
    if (!activeSimScenarios.some((sc) => sc.id === simScenarioId)) {
      const userHasProgress = Boolean(selectedOptionId || customSimInput.trim() || simFeedback);
      if (!userHasProgress) {
        setSimScenarioId(activeSimScenarios[0].id);
      }
    }
  }, [activeSimScenarios, simScenarioId, selectedOptionId, customSimInput, simFeedback]);

  useEffect(() => {
    if (!commDropdownOpen && !simDropdownOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (commDropdownOpen && commDropdownRef.current && !commDropdownRef.current.contains(target)) {
        setCommDropdownOpen(false);
      }
      if (simDropdownOpen && simDropdownRef.current && !simDropdownRef.current.contains(target)) {
        setSimDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCommDropdownOpen(false);
        setSimDropdownOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [commDropdownOpen, simDropdownOpen]);

  const activeScenario =
    activeSimScenarios.find((s) => s.id === simScenarioId) ?? activeSimScenarios[0];

  const activeCompletedSimCount = useMemo(
    () => activeSimScenarios.filter((sc) => completedScenarioIds.includes(sc.id)).length,
    [activeSimScenarios, completedScenarioIds],
  );

  useEffect(() => {
    const hasProgress = Boolean(selectedOptionId || customSimInput.trim() || simFeedback);
    if (!hasProgress) {
      removeStorage(WORKPLACE_SIM_SESSION_KEY);
      setSimSaveState('idle');
      return;
    }
    setSimSaveState('saving');
    const ok = writeStorage(WORKPLACE_SIM_SESSION_KEY, {
      jobPrepSignature,
      simScenarioId,
      selectedOptionId,
      customSimInput,
      simFeedback,
    } satisfies SavedSimSession);
    setSimSaveState(ok ? 'saved' : 'error');
  }, [jobPrepSignature, simScenarioId, selectedOptionId, customSimInput, simFeedback]);

  const handleSelectScenario = (id: string) => {
    setSimScenarioId(id);
    setSelectedOptionId(null);
    setCustomSimInput('');
    setSimFeedback(null);
    setSimError(null);
  };

  const handleResetScenario = () => {
    setSelectedOptionId(null);
    setCustomSimInput('');
    setSimFeedback(null);
    setSimError(null);
    removeStorage(WORKPLACE_SIM_SESSION_KEY);
  };

  const handleChooseOption = (optionId: string) => {
    const found = activeScenario.options.find((o) => o.id === optionId);
    if (!found) return;
    setSelectedOptionId(optionId);
    setSimFeedback(found.feedback);
    setSimError(null);
    onCompleteScenario(activeScenario.id);
  };

  const handleSubmitCustomSim = async () => {
    if (!customSimInput.trim() || simLoading) return;
    setSimLoading(true);
    setSimError(null);
    setSelectedOptionId(null);
    try {
      const data = await postJsonWithAiRetry<WorkplaceSimFeedback>(
        '/api/workplace/simulate',
        {
          scenarioTitle: activeScenario.title,
          situation: activeScenario.situation,
          userResponse: customSimInput,
          language,
          simpleLanguage,
          jobPrepContext: compactJobContext,
          targetJobTitle: workplaceJobCtx.jobTitle,
          industryLabel: workplaceJobCtx.industryLabel,
          rawDescriptionSnippet: workplaceJobCtx.rawDescriptionSnippet,
        },
        { fallbackError: 'Failed to evaluate simulation response.' },
      );
      setSimFeedback(data);
      onCompleteScenario(activeScenario.id);
    } catch (err) {
      setSimError(localizeAiErrorMessage(err, language));
    } finally {
      setSimLoading(false);
    }
  };

  // --- MODULE D: DAILY WORKPLACE CHECKLIST ---
  const checklistRef = useRef<ChecklistTask[]>(checklist);
  checklistRef.current = checklist;
  const inFlightSimplifyIdsRef = useRef<Set<string>>(new Set());

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDescription, setNewTaskDescription] = useState('');
  const [showNewDescriptionField, setShowNewDescriptionField] = useState(false);
  const [newTaskPriority, setNewTaskPriority] = useState<ChecklistPriority>('medium');
  const [newTaskTime, setNewTaskTime] = useState('');
  const [showNewTimeField, setShowNewTimeField] = useState(false);

  const [manualSubStepDrafts, setManualSubStepDrafts] = useState<Record<string, string>>({});
  const [simplifyingTaskIds, setSimplifyingTaskIds] = useState<Record<string, boolean>>({});
  const [taskSimplifyErrors, setTaskSimplifyErrors] = useState<Record<string, string>>({});

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPriority, setEditPriority] = useState<ChecklistPriority>('medium');

  const [editingTimeTaskId, setEditingTimeTaskId] = useState<string | null>(null);
  const [timeDraft, setTimeDraft] = useState('');

  const [completedTodayExpanded, setCompletedTodayExpanded] = useState(false);
  const [showHistoryView, setShowHistoryView] = useState(false);

  const addChecklistTask = () => {
    const trimmed = newTaskTitle.trim();
    if (!trimmed) return;
    const now = new Date();
    const cleanTime =
      showNewTimeField && /^\d{2}:\d{2}$/.test(newTaskTime.trim())
        ? newTaskTime.trim()
        : undefined;
    const item: ChecklistTask = {
      id: `task-${Date.now()}`,
      title: trimmed,
      description: newTaskDescription.trim() || undefined,
      priority: newTaskPriority,
      done: false,
      createdAt: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdDate: getLocalDateKey(now),
      scheduledTime: cleanTime,
      subSteps: [],
    };
    onChangeChecklist([item, ...checklist]);
    setNewTaskTitle('');
    setNewTaskDescription('');
    setShowNewDescriptionField(false);
    setNewTaskTime('');
    setShowNewTimeField(false);
  };

  const toggleTaskDone = (taskId: string) => {
    const now = new Date();
    onChangeChecklist(
      checklist.map((t) => (t.id === taskId ? toggleChecklistTaskDone(t, now) : t)),
    );
    if (editingTaskId === taskId) {
      setEditingTaskId(null);
    }
    if (editingTimeTaskId === taskId) {
      setEditingTimeTaskId(null);
    }
  };

  const handleRestoreTask = (taskId: string) => {
    const now = new Date();
    onChangeChecklist(
      checklist.map((t) => (t.id === taskId ? restoreChecklistTask(t, now) : t)),
    );
  };

  const deleteTask = (taskId: string) => {
    onChangeChecklist(checklist.filter((t) => t.id !== taskId));
  };

  const startEditingTask = (task: ChecklistTask) => {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditDescription(task.description ?? '');
    setEditPriority(task.priority);
  };

  const saveTaskEdit = (taskId: string) => {
    const trimmedTitle = editTitle.trim();
    if (!trimmedTitle) return;
    onChangeChecklist(
      checklist.map((t) =>
        t.id === taskId
          ? {
              ...t,
              title: trimmedTitle,
              description: editDescription.trim() || undefined,
              priority: editPriority,
            }
          : t,
      ),
    );
    setEditingTaskId(null);
  };

  const openTimeEditor = (task: ChecklistTask) => {
    setEditingTimeTaskId(task.id);
    setTimeDraft(task.scheduledTime ?? '');
  };

  const saveTaskTime = (taskId: string) => {
    onChangeChecklist(
      checklist.map((t) => (t.id === taskId ? setTaskScheduledTime(t, timeDraft) : t)),
    );
    setEditingTimeTaskId(null);
    setTimeDraft('');
  };

  const removeTaskTime = (taskId: string) => {
    onChangeChecklist(
      checklist.map((t) => (t.id === taskId ? setTaskScheduledTime(t, undefined) : t)),
    );
    if (editingTimeTaskId === taskId) {
      setEditingTimeTaskId(null);
      setTimeDraft('');
    }
  };

  const toggleSubStepDone = (taskId: string, stepId: string) => {
    onChangeChecklist(
      checklist.map((t) => (t.id === taskId ? toggleChecklistSubStepDone(t, stepId) : t)),
    );
  };

  const addManualSubStep = (taskId: string) => {
    const text = (manualSubStepDrafts[taskId] || '').trim();
    if (!text) return;
    onChangeChecklist(
      checklist.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subSteps: [
                ...t.subSteps,
                { id: `sub-${Date.now()}`, text, done: false, source: 'manual' },
              ],
            }
          : t,
      ),
    );
    setManualSubStepDrafts((prev) => ({ ...prev, [taskId]: '' }));
  };

  const aiBreakDownTask = async (task: ChecklistTask) => {
    if (inFlightSimplifyIdsRef.current.has(task.id)) return;
    inFlightSimplifyIdsRef.current.add(task.id);
    setSimplifyingTaskIds((prev) => ({ ...prev, [task.id]: true }));
    setTaskSimplifyErrors((prev) => {
      const next = { ...prev };
      delete next[task.id];
      return next;
    });

    const existingAiSteps = task.subSteps
      .filter((s) => s.source === 'ai')
      .map((s) => s.text);

    try {
      const data = await postJsonWithAiRetry<{ subSteps?: string[] }>(
        '/api/workplace/breakdown',
        {
          taskTitle: task.title,
          description: task.description,
          existingSteps: existingAiSteps,
          targetJobTitle: workplaceJobCtx.hasJobPrep ? workplaceJobCtx.jobTitle : undefined,
          industryLabel: workplaceJobCtx.hasJobPrep ? workplaceJobCtx.industryLabel : undefined,
          jobPrepContext: compactJobContext ?? undefined,
          language,
          simpleLanguage,
        },
        { fallbackError: 'Could not simplify steps.' },
      );
      const steps: string[] = Array.isArray(data.subSteps) ? data.subSteps : [];
      if (steps.length === 0) {
        throw new Error(
          tr(
            language,
            '未获取到简化步骤，请重试。',
            'No simplified steps returned. Please try again.',
            'Tiada langkah ringkas diterima. Sila cuba lagi.',
          ),
        );
      }

      const latestChecklist = checklistRef.current;
      const latestTask = latestChecklist.find((t) => t.id === task.id);
      if (latestTask) {
        const updatedTask = mergeAiSimplifiedSteps(latestTask, steps);
        onChangeChecklist(
          latestChecklist.map((t) => (t.id === task.id ? updatedTask : t)),
        );
      }
    } catch (err) {
      setTaskSimplifyErrors((prev) => ({
        ...prev,
        [task.id]: localizeAiErrorMessage(
          err,
          language,
          tr(language, '简化失败，请重试。', 'Could not simplify steps. Please try again.', 'Gagal memudahkan langkah. Sila cuba lagi.'),
        ),
      }));
    } finally {
      inFlightSimplifyIdsRef.current.delete(task.id);
      setSimplifyingTaskIds((prev) => {
        const next = { ...prev };
        delete next[task.id];
        return next;
      });
    }
  };

  const activeTasks = checklist.filter((t) => !t.done);
  const completedTodayTasks = checklist.filter((t) => t.done && isCompletedToday(t));
  const allCompletedTasks = checklist.filter((t) => t.done);
  const groupedHistory = groupHistoryTasks(checklist);
  const todayProgress = getDailyChecklistProgress(checklist);

  const priorityLabel = (p: ChecklistPriority) => {
    if (p === 'high') return tr(language, '优先', 'High', 'Tinggi');
    if (p === 'medium') return tr(language, '常规', 'Medium', 'Sederhana');
    return tr(language, '稍后', 'Low', 'Rendah');
  };

  return (
    <div className="space-y-6">
      {(onBackToWorkplaceHub || onBackToCareerHub) && (
        <div className="no-print sticky top-[64px] md:top-[76px] z-20 w-fit flex flex-wrap items-center gap-2">
          {onBackToWorkplaceHub && (
            <button
              type="button"
              onClick={onBackToWorkplaceHub}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-sm hover:border-teal-600 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-teal-600"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {tr(language, '返回职场支持', 'Back to Workplace Support', 'Kembali ke Sokongan Tempat Kerja')}
              </span>
            </button>
          )}
          {onBackToCareerHub && (
            <button
              type="button"
              onClick={onBackToCareerHub}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-sm hover:border-teal-600 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-teal-600"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {tr(language, '返回求职准备中心', 'Back to Career Preparation', 'Kembali ke Persediaan Kerjaya')}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Focused Feature Header */}
      <section className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            {subTab === 'communication'
              ? tr(language, '职场沟通助手', 'Workplace Communication Helper', 'Pembantu Komunikasi Kerja')
              : subTab === 'simulator'
                ? tr(language, '职场情景模拟', 'Workplace Situation Simulator', 'Simulasi Situasi Kerja')
                : subTab === 'guide'
                  ? tr(language, '分步任务指引', 'Step-by-Step Task Guide', 'Panduan Tugasan')
                  : tr(language, '每日职场清单', 'Daily Workplace Checklist', 'Senarai Semak Harian')}
          </h1>
          <p className="text-xs sm:text-sm text-black dark:text-white">
            {subTab === 'communication'
              ? tr(
                  language,
                  '选择情境和语气，直接复制礼貌的工作消息。',
                  'Pick a situation and style to prepare a clear message.',
                  'Pilih situasi dan gaya untuk menyediakan mesej yang jelas.',
                )
              : subTab === 'simulator'
                ? tr(
                    language,
                    '练习常见职场情景，获取实用反馈。',
                    'Practice work situations at your own pace with practical feedback.',
                    'Berlatih situasi kerja mengikut rentak sendiri dengan maklum balas praktikal.',
                  )
                : subTab === 'guide'
                  ? tr(
                      language,
                      '把复杂工作任务分解成一步一步的小步骤，一次看一步。',
                      'Break complex work tasks into clear step-by-step actions.',
                      'Pecahkan tugasan kerja yang rumit kepada langkah kecil yang jelas.',
                    )
                  : tr(
                      language,
                      '记录每日工作任务，必要时可拆分成小步骤。',
                      'Track daily work tasks and break big items into small steps.',
                      'Urus tugasan harian dan pecahkan kepada langkah kecil.',
                    )}
          </p>
        </div>

        <span className="text-xs font-medium text-teal-700 dark:text-teal-400 shrink-0">
          {headerRoleLabel}
        </span>
      </section>

      {/* MODULE B: WORKPLACE COMMUNICATION HELPER */}
      {subTab === 'communication' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-5">
          {/* 1. Choose a Workplace Situation (Click-to-open Dropdown) */}
          <div ref={commDropdownRef} className="relative space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-black dark:text-white">
                {tr(
                  language,
                  '1. 选择你需要沟通的职场情境',
                  '1. Choose a Workplace Situation',
                  '1. Pilih Situasi Tempat Kerja',
                )}
              </label>
              {packLoading && (
                <span className="inline-flex items-center gap-1 text-[11px] text-teal-700 dark:text-teal-400">
                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                  <span>{tr(language, 'AI 正在同步岗位情境', 'Tailoring to your job', 'Menyesuaikan dengan jawatan')}</span>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCommDropdownOpen((v) => !v)}
              aria-haspopup="listbox"
              aria-expanded={commDropdownOpen}
              className="w-full min-h-[44px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-teal-500 text-left transition-colors focus-visible:outline-2 focus-visible:outline-teal-600"
            >
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {selectedCommScenario.label}
                </p>
                <p className="text-[11px] text-black dark:text-white truncate mt-0.5">
                  {selectedCommScenario.description}
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                  commDropdownOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {commDropdownOpen && (
              <div
                role="listbox"
                aria-label={tr(
                  language,
                  '选择职场沟通情境',
                  'Choose a Workplace Situation',
                  'Pilih Situasi Tempat Kerja',
                )}
                className="absolute left-0 right-0 mt-1.5 z-30 max-h-72 overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg py-1.5"
              >
                {activeCommScenarios.map((sc) => {
                  const active = sc.id === selectedCommScenario.id;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setCommScenarioId(sc.id);
                        setCustomCommResult(null);
                        setCommError(null);
                        setCommDropdownOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left flex items-start justify-between gap-2.5 transition-colors ${
                        active
                          ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-900 dark:text-teal-100'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold">{sc.label}</p>
                        <p className="text-[11px] text-black dark:text-white mt-0.5">
                          {sc.description}
                        </p>
                      </div>
                      {active && (
                        <Check
                          className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-black dark:text-white">
                    {tr(language, '2. 表达语气风格', '2. Wording Style', '2. Gaya Bahasa')}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setCommStyle('simple');
                        setCustomCommResult(null);
                      }}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                        commStyle === 'simple'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-black dark:text-white'
                      }`}
                    >
                      {tr(language, '简单直接', 'Simple & Direct', 'Ringkas & Terus Terang')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCommStyle('professional');
                        setCustomCommResult(null);
                      }}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                        commStyle === 'professional'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-black dark:text-white'
                      }`}
                    >
                      {tr(language, '标准专业', 'Professional', 'Profesional')}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-black dark:text-white">
                    {tr(language, '3. 消息格式', '3. Message Format', '3. Format Mesej')}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setCommFormat('short');
                        setCustomCommResult(null);
                      }}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                        commFormat === 'short'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-black dark:text-white'
                      }`}
                    >
                      {tr(language, '短消息 (Teams/微信)', 'Short Chat Message', 'Mesej Sembang Ringkas')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCommFormat('email');
                        setCustomCommResult(null);
                      }}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                        commFormat === 'email'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-black dark:text-white'
                      }`}
                    >
                      {tr(language, '正式邮件 (Email)', 'Email Format', 'Format E-mel')}
                    </button>
                  </div>
                </div>
              </div>

              {/* Output Card */}
              <div className="p-4 sm:p-5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                    {commFormat === 'email'
                      ? `${tr(language, '邮件主题：', 'Subject: ', 'Subjek: ')}${activeCommOutput.subject}`
                      : tr(language, '可直接复制发送的消息', 'Ready-to-Use Message', 'Mesej Sedia Digunakan')}
                  </span>
                  <div className="flex items-center gap-2">
                    <TtsPlaybackBar
                      controlKey="comm-msg"
                      text={activeCommOutput.message}
                      language={language}
                      readLabel={tr(language, '朗读', 'Read', 'Baca')}
                      compact
                    />

                    <button
                      type="button"
                      onClick={handleCopyComm}
                      className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                    >
                      {copiedComm ? (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {copiedComm
                          ? tr(language, '已复制', 'Copied', 'Disalin')
                          : tr(language, '复制消息', 'Copy Message', 'Salin Mesej')}
                      </span>
                    </button>
                  </div>
                </div>

                <p className="text-sm text-slate-900 dark:text-slate-100 whitespace-pre-line leading-relaxed">
                  {activeCommOutput.message}
                </p>

                <p className="text-xs text-black dark:text-white pt-2 border-t border-slate-200 dark:border-slate-700">
                  {tr(language, '为什么这样写有效：', 'Why this works: ', 'Mengapa ini berkesan: ')}
                  {activeCommOutput.whyItWorks}
                </p>
              </div>

              {/* Optional AI Customization */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <label className="block text-xs font-medium text-black dark:text-white">
                  {tr(
                    language,
                    '可选：输入具体任务名或主管名字，让 AI 帮你直接填好内容',
                    'Optional: Add your task name, recipient name, or details for AI customization',
                    'Pilihan: Masukkan nama tugasan, nama penerima atau butiran untuk penyesuaian AI',
                  )}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={commDetails}
                    onChange={(e) => setCommDetails(e.target.value)}
                    placeholder={getCommDetailsPlaceholder(workplaceJobCtx, language)}
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                  />
                  <button
                    type="button"
                    onClick={handleCustomizeComm}
                    disabled={commLoading}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    {commLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{tr(language, 'AI 自动填充改写', 'Customize with AI', 'Sesuaikan dengan AI')}</span>
                  </button>
                </div>
                {commError && (
                  <p className="text-xs text-red-600 dark:text-red-400">{commError}</p>
                )}
              </div>
          </div>
        </section>
      )}

      {/* MODULE C: WORKPLACE SITUATION SIMULATOR */}
      {subTab === 'simulator' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 space-y-5">
          {/* Choose a Workplace Scenario (Click-to-open Dropdown) */}
          <div ref={simDropdownRef} className="relative space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-black dark:text-white">
                {tr(language, '选择要练习的职场情景', 'Choose a Workplace Scenario', 'Pilih Situasi Tempat Kerja')}
              </label>
              <div className="flex items-center gap-2">
                {packLoading && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-teal-700 dark:text-teal-400">
                    <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                    <span>{tr(language, 'AI 正在同步岗位情景', 'Tailoring to your job', 'Menyesuaikan dengan jawatan')}</span>
                  </span>
                )}
                <span className="text-xs font-mono text-teal-700 dark:text-teal-400 tabular-nums">
                  {activeCompletedSimCount}/{activeSimScenarios.length}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSimDropdownOpen((v) => !v)}
              aria-haspopup="listbox"
              aria-expanded={simDropdownOpen}
              className="w-full min-h-[44px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-teal-500 text-left transition-colors focus-visible:outline-2 focus-visible:outline-teal-600"
            >
              <div className="flex items-center gap-2 min-w-0">
                {completedScenarioIds.includes(activeScenario.id) && (
                  <CheckCircle2
                    className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {activeScenario.title}
                </span>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                  simDropdownOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {simDropdownOpen && (
              <div
                role="listbox"
                aria-label={tr(
                  language,
                  '选择要练习的职场情景',
                  'Choose a Workplace Scenario',
                  'Pilih Situasi Tempat Kerja',
                )}
                className="absolute left-0 right-0 mt-1.5 z-30 max-h-72 overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg py-1.5"
              >
                {activeSimScenarios.map((sc) => {
                  const active = sc.id === activeScenario.id;
                  const done = completedScenarioIds.includes(sc.id);
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        handleSelectScenario(sc.id);
                        setSimDropdownOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2.5 transition-colors ${
                        active
                          ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-900 dark:text-teal-100 font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="text-xs sm:text-sm">{sc.title}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {done && (
                          <CheckCircle2
                            className="w-4 h-4 text-emerald-600 dark:text-emerald-400"
                            aria-hidden="true"
                          />
                        )}
                        {active && (
                          <Check
                            className="w-4 h-4 text-teal-700 dark:text-teal-400"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              {(simSaveState !== 'idle' || selectedOptionId || customSimInput.trim() || simFeedback) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <SaveStatusBadge language={language} state={simSaveState} showBrowserHint />
                  <button
                    type="button"
                    onClick={handleResetScenario}
                    className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-black dark:text-white hover:border-teal-600"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{tr(language, '重置当前情景', 'Reset Scenario', 'Set Semula Situasi')}</span>
                  </button>
                </div>
              )}

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                    {activeScenario.title}
                  </p>
                  <TtsPlaybackBar
                    controlKey="sim-scene"
                    text={activeScenario.situation}
                    language={language}
                    readLabel={tr(language, '朗读情景', 'Read', 'Baca')}
                    compact
                  />
                </div>
                <p className="text-sm sm:text-base text-slate-900 dark:text-slate-100 leading-relaxed">
                  {activeScenario.situation}
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-black dark:text-white">
                  {tr(
                    language,
                    '方式一：选择一种回应方式试试看',
                    'Option A: Choose a response option',
                    'Pilihan A: Pilih satu cadangan jawapan',
                  )}
                </p>
                <div className="space-y-2">
                  {activeScenario.options.map((opt) => {
                    const selected = selectedOptionId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleChooseOption(opt.id)}
                        className={`w-full text-left p-3.5 rounded-xl border text-xs sm:text-sm transition-colors ${
                          selected
                            ? 'bg-teal-700 text-white border-teal-700 dark:bg-teal-600 dark:border-teal-600'
                            : 'bg-slate-50 dark:bg-slate-800/60 hover:border-teal-500 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <label className="block text-xs font-semibold text-black dark:text-white">
                  {tr(
                    language,
                    '方式二：或者用你自己的话写下你会怎么回应',
                    'Option B: Or write your own response',
                    'Pilihan B: Atau tulis jawapan anda sendiri',
                  )}
                </label>
                <textarea
                  rows={3}
                  value={customSimInput}
                  onChange={(e) => setCustomSimInput(e.target.value)}
                  placeholder={tr(
                    language,
                    '输入你会发给主管或同事的话...',
                    'Type what you would say or message...',
                    'Taip apa yang anda akan katakan atau mesej kepada penyelia atau rakan sekerja...',
                  )}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                />
                {simError && <p className="text-xs text-red-600 dark:text-red-400">{simError}</p>}
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSubmitCustomSim}
                    disabled={!customSimInput.trim() || simLoading}
                    className="min-h-[38px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold disabled:opacity-50"
                  >
                    {simLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>
                      {tr(language, '获取温和实用建议', 'Get Supportive Feedback', 'Dapatkan Maklum Balas Sokongan')}
                    </span>
                  </button>
                </div>
              </div>

              {simFeedback && (
                <div className="p-4 sm:p-5 rounded-xl bg-teal-50/60 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800 space-y-3">
                  <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                    {tr(
                      language,
                      '情景反馈与沟通参考（尊重多种表达风格）',
                      'Supportive Feedback (Respecting Different Styles)',
                      'Maklum Balas Sokongan (Menghormati Pelbagai Gaya)',
                    )}
                  </p>
                  <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
                    {simFeedback.validationNote}
                  </p>
                  <p className="text-xs sm:text-sm text-black dark:text-white leading-relaxed">
                    <strong className="font-semibold">
                      {tr(language, '可能带来的效果：', 'Likely outcome: ', 'Kemungkinan kesan: ')}
                    </strong>
                    {simFeedback.practicalEffects}
                  </p>
                  <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-teal-200/80 dark:border-teal-900">
                    <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 mb-1">
                      {tr(language, '可参考使用的具体表达', 'Practical Example Phrasing', 'Contoh Frasa Praktikal')}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                      {simFeedback.suggestedPhrase}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-black dark:text-white">
                      {tr(language, '接下来可以做的 1-2 步', 'Practical Next Steps', 'Langkah Seterusnya yang Praktikal')}
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-xs sm:text-sm text-black dark:text-white">
                      {simFeedback.nextSteps.map((st, idx) => (
                        <li key={idx}>{st}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
          </div>
        </section>
      )}

      {/* MODULE D: DAILY WORKPLACE CHECKLIST */}
      {subTab === 'checklist' && (
        <div className="space-y-6">
          {/* Top Progress & View Switcher Card */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SaveStatusBadge language={language} state={checklistSaveState} showBrowserHint />

              <div className="flex items-center gap-2">
                {showHistoryView ? (
                  <button
                    type="button"
                    onClick={() => setShowHistoryView(false)}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {tr(language, '返回待办任务', 'Back to Active Tasks', 'Kembali ke Tugasan Aktif')}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowHistoryView(true)}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-teal-600 bg-slate-50 dark:bg-slate-800/70 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    <History className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                    <span>
                      {tr(
                        language,
                        `查看历史记录 (${allCompletedTasks.length})`,
                        `View History (${allCompletedTasks.length})`,
                        `Lihat Sejarah (${allCompletedTasks.length})`,
                      )}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Today's Progress Bar (Part 7: Active + Completed Today only) */}
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {tr(language, '今日进度', "Today's Progress", 'Kemajuan Hari Ini')}
                </span>
                <span className="text-xs sm:text-sm font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                  {tr(
                    language,
                    `已完成 ${todayProgress.completedTodayCount} / ${todayProgress.totalTodayCount} 项`,
                    `${todayProgress.completedTodayCount} of ${todayProgress.totalTodayCount} tasks completed`,
                    `${todayProgress.completedTodayCount} daripada ${todayProgress.totalTodayCount} tugasan selesai`,
                  )}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-teal-600 dark:bg-teal-500 transition-[width] duration-300"
                  style={{ width: `${todayProgress.percent}%` }}
                />
              </div>
            </div>

            {/* Add Task Form (shown on main Checklist view) */}
            {!showHistoryView && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addChecklistTask();
                      }
                    }}
                    placeholder={tr(
                      language,
                      '添加工作任务，例如：完成测试报告并发送给主管',
                      'Add a work task, e.g., Finish QA bug summary email',
                      'Tambah tugasan kerja, cth., Siapkan ringkasan laporan pepijat QA',
                    )}
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                  />
                  <select
                    value={newTaskPriority}
                    onChange={(e) => setNewTaskPriority(e.target.value as ChecklistPriority)}
                    aria-label={tr(language, '任务优先级', 'Task priority', 'Keutamaan tugasan')}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100"
                  >
                    <option value="high">
                      {tr(language, '优先 (High)', 'High Priority', 'Tinggi (High)')}
                    </option>
                    <option value="medium">
                      {tr(language, '常规 (Medium)', 'Medium Priority', 'Sederhana (Medium)')}
                    </option>
                    <option value="low">
                      {tr(language, '稍后 (Low)', 'Low Priority', 'Rendah (Low)')}
                    </option>
                  </select>
                  <button
                    type="button"
                    onClick={addChecklistTask}
                    disabled={!newTaskTitle.trim()}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>{tr(language, '添加任务', 'Add Task', 'Tambah Tugasan')}</span>
                  </button>
                </div>

                {/* Optional Add Details / Add Time toggles (never forced) */}
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setShowNewDescriptionField((v) => !v)}
                    className="inline-flex items-center gap-1 text-black dark:text-white hover:text-teal-700 dark:hover:text-teal-400 font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {showNewDescriptionField
                        ? tr(language, '收起备注', 'Hide Notes', 'Sembunyikan Nota')
                        : tr(language, '添加备注（可选）', 'Add Notes (Optional)', 'Tambah Nota (Pilihan)')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (showNewTimeField) {
                        setShowNewTimeField(false);
                        setNewTaskTime('');
                      } else {
                        setShowNewTimeField(true);
                      }
                    }}
                    className="inline-flex items-center gap-1 text-black dark:text-white hover:text-teal-700 dark:hover:text-teal-400 font-medium"
                  >
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {showNewTimeField
                        ? tr(language, '移除时间', 'Remove Time', 'Buang Masa')
                        : tr(language, '添加时间（可选）', 'Add Time (Optional)', 'Tambah Masa (Pilihan)')}
                    </span>
                  </button>
                </div>

                {(showNewDescriptionField || showNewTimeField) && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
                    {showNewDescriptionField && (
                      <div className={showNewTimeField ? 'sm:col-span-8' : 'sm:col-span-12'}>
                        <input
                          type="text"
                          value={newTaskDescription}
                          onChange={(e) => setNewTaskDescription(e.target.value)}
                          placeholder={tr(
                            language,
                            '补充细节或注意事项（可选）',
                            'Short details or notes (optional)',
                            'Butiran ringkas atau nota (pilihan)',
                          )}
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    )}
                    {showNewTimeField && (
                      <div className={showNewDescriptionField ? 'sm:col-span-4' : 'sm:col-span-5'}>
                        <label className="sr-only" htmlFor="new-task-time-input">
                          {tr(language, '可选时间', 'Optional time', 'Masa pilihan')}
                        </label>
                        <input
                          id="new-task-time-input"
                          type="time"
                          value={newTaskTime}
                          onChange={(e) => setNewTaskTime(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* SECTION C: HISTORY VIEW */}
          {showHistoryView ? (
            <section className="space-y-5">
              {/* 90-day Retention Notice */}
              <div className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800 flex items-start gap-3">
                <Info
                  className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                  {tr(
                    language,
                    '已完成任务记录最多保留 90 天。你可以随时将历史任务恢复到待办列表。',
                    'Completed task records are kept for up to 90 days.',
                    'Rekod tugasan yang selesai disimpan sehingga 90 hari.',
                  )}
                </p>
              </div>

              {allCompletedTasks.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
                  <History className="w-8 h-8 text-teal-600 dark:text-teal-400 mx-auto" aria-hidden="true" />
                  <p className="text-sm text-black dark:text-white">
                    {tr(
                      language,
                      '目前还没有已完成的历史任务记录。',
                      'No completed task history yet.',
                      'Belum ada sejarah tugasan yang selesai.',
                    )}
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {(
                    [
                      {
                        key: 'today',
                        label: tr(language, '今天 (Today)', 'Today', 'Hari Ini'),
                        items: groupedHistory.today,
                      },
                      {
                        key: 'yesterday',
                        label: tr(language, '昨天 (Yesterday)', 'Yesterday', 'Semalam'),
                        items: groupedHistory.yesterday,
                      },
                      {
                        key: 'previous_7_days',
                        label: tr(language, '最近 7 天 (Previous 7 Days)', 'Previous 7 Days', '7 Hari Lepas'),
                        items: groupedHistory.previous_7_days,
                      },
                      {
                        key: 'older',
                        label: tr(language, '更早记录 (Older Records)', 'Older Records', 'Rekod Terdahulu'),
                        items: groupedHistory.older,
                      },
                    ] as const
                  )
                    .filter((group) => group.items.length > 0)
                    .map((group) => (
                      <div
                        key={group.key}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                          <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                            {group.label}
                          </h2>
                          <span className="text-xs font-medium text-black dark:text-white tabular-nums">
                            {group.items.length}
                          </span>
                        </div>

                        <div className="space-y-2.5">
                          {group.items.map((task) => {
                            const scheduledLabel = formatOptionalTime(task.scheduledTime);
                            const completedLabel = formatCompletedTimestamp(
                              task.completedAt,
                              language === 'zh' ? 'zh-CN' : language === 'ms' ? 'ms-MY' : 'en-US',
                            );
                            return (
                              <div
                                key={task.id}
                                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3"
                              >
                                <div className="space-y-1 flex-1 min-w-[200px]">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <CheckCircle2
                                      className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                      {task.title}
                                    </p>
                                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                      {tr(language, '已完成', 'Completed', 'Selesai')}
                                    </span>
                                  </div>
                                  {task.description && (
                                    <p className="text-xs text-black dark:text-white pl-6">
                                      {task.description}
                                    </p>
                                  )}
                                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-black dark:text-white pl-6">
                                    {completedLabel && (
                                      <span>
                                        {tr(language, '完成时间：', 'Completed: ', 'Selesai: ')}
                                        {completedLabel}
                                      </span>
                                    )}
                                    {scheduledLabel && (
                                      <span className="inline-flex items-center gap-1">
                                        <Clock className="w-3 h-3" aria-hidden="true" />
                                        <span>{scheduledLabel}</span>
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleRestoreTask(task.id)}
                                  className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-xs font-semibold text-teal-700 dark:text-teal-400 transition-colors shrink-0"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>{tr(language, '恢复任务', 'Restore', 'Pulihkan')}</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </section>
          ) : (
            <>
              {/* SECTION A: ACTIVE TASKS */}
              <section className="space-y-3" aria-label={tr(language, '待办任务', 'Active Tasks', 'Tugasan Aktif')}>
                <div className="flex items-center justify-between gap-2 px-1">
                  <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                    {tr(
                      language,
                      `待办任务 (${activeTasks.length})`,
                      `Active Tasks (${activeTasks.length})`,
                      `Tugasan Aktif (${activeTasks.length})`,
                    )}
                  </h2>
                </div>

                {activeTasks.length === 0 ? (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-2.5">
                    <ClipboardList
                      className="w-8 h-8 text-teal-600 dark:text-teal-400 mx-auto"
                      aria-hidden="true"
                    />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      {tr(
                        language,
                        '当前没有待办任务。',
                        'No active tasks right now.',
                        'Tiada tugasan aktif buat masa ini.',
                      )}
                    </p>
                    <p className="text-xs text-black dark:text-white">
                      {tr(
                        language,
                        '你可以在上方添加新任务，或在“今日已完成”与历史记录中恢复任务。',
                        'Add a task above, or restore one from Completed Today or History.',
                        'Tambah tugasan di atas, atau pulihkan daripada Selesai Hari Ini atau Sejarah.',
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {activeTasks.map((task) => {
                      const isSimplifying = Boolean(simplifyingTaskIds[task.id]);
                      const hasAiSteps = task.subSteps.some((s) => s.source === 'ai');
                      const simplifyError = taskSimplifyErrors[task.id];
                      const isEditing = editingTaskId === task.id;
                      const isEditingTime = editingTimeTaskId === task.id;
                      const formattedTime = formatOptionalTime(task.scheduledTime);

                      return (
                        <article
                          key={task.id}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5"
                        >
                          {isEditing ? (
                            <div className="space-y-3">
                              <input
                                type="text"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                aria-label={tr(language, '任务标题', 'Task title', 'Tajuk tugasan')}
                                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                              />
                              <input
                                type="text"
                                value={editDescription}
                                onChange={(e) => setEditDescription(e.target.value)}
                                placeholder={tr(
                                  language,
                                  '任务备注（可选）',
                                  'Task notes (optional)',
                                  'Nota tugasan (pilihan)',
                                )}
                                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                              />
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <select
                                  value={editPriority}
                                  onChange={(e) =>
                                    setEditPriority(e.target.value as ChecklistPriority)
                                  }
                                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100"
                                >
                                  <option value="high">
                                    {tr(language, '优先 (High)', 'High Priority', 'Tinggi')}
                                  </option>
                                  <option value="medium">
                                    {tr(language, '常规 (Medium)', 'Medium Priority', 'Sederhana')}
                                  </option>
                                  <option value="low">
                                    {tr(language, '稍后 (Low)', 'Low Priority', 'Rendah')}
                                  </option>
                                </select>

                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingTaskId(null)}
                                    className="min-h-[34px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-black dark:text-white"
                                  >
                                    {tr(language, '取消', 'Cancel', 'Batal')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => saveTaskEdit(task.id)}
                                    disabled={!editTitle.trim()}
                                    className="min-h-[34px] px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold disabled:opacity-50"
                                  >
                                    {tr(language, '保存修改', 'Save Changes', 'Simpan')}
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              {hasAiSteps ? (
                                <div className="flex items-start gap-3 text-left flex-1 min-w-[210px]">
                                  <span
                                    aria-hidden="true"
                                    className="mt-0.5 w-5 h-5 rounded-md bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0"
                                  >
                                    <ClipboardList className="w-3.5 h-3.5" />
                                  </span>
                                  <div className="space-y-1">
                                    <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                                      {task.title}
                                    </p>
                                    {task.description && (
                                      <p className="text-xs sm:text-sm text-black dark:text-white leading-relaxed">
                                        {task.description}
                                      </p>
                                    )}
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-black dark:text-white">
                                      <span className="font-medium">{priorityLabel(task.priority)}</span>
                                      <span className="inline-flex items-center gap-1">
                                        <Clock className="w-3 h-3" aria-hidden="true" />
                                        <span>
                                          {formattedTime ||
                                            tr(language, '未设置时间', 'No time set', 'Tiada masa ditetapkan')}
                                        </span>
                                      </span>
                                      <span className="font-medium text-teal-700 dark:text-teal-400">
                                        {tr(
                                          language,
                                          `完成所有步骤后自动完成 (${task.subSteps.filter((s) => s.source === 'ai' && s.done).length}/${task.subSteps.filter((s) => s.source === 'ai').length})`,
                                          `Completes when all steps are done (${task.subSteps.filter((s) => s.source === 'ai' && s.done).length}/${task.subSteps.filter((s) => s.source === 'ai').length})`,
                                          `Selesai apabila semua langkah siap (${task.subSteps.filter((s) => s.source === 'ai' && s.done).length}/${task.subSteps.filter((s) => s.source === 'ai').length})`,
                                        )}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => toggleTaskDone(task.id)}
                                  aria-label={tr(
                                    language,
                                    `标记“${task.title}”为已完成`,
                                    `Mark "${task.title}" as completed`,
                                    `Tandakan "${task.title}" selesai`,
                                  )}
                                  className="flex items-start gap-3 text-left flex-1 min-w-[210px] group"
                                >
                                  <span className="mt-0.5 w-5 h-5 rounded-md border border-slate-300 dark:border-slate-600 group-hover:border-teal-600 bg-white dark:bg-slate-950 flex items-center justify-center shrink-0 transition-colors" />
                                  <div className="space-y-1">
                                    <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                                      {task.title}
                                    </p>
                                    {task.description && (
                                      <p className="text-xs sm:text-sm text-black dark:text-white leading-relaxed">
                                        {task.description}
                                      </p>
                                    )}
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-black dark:text-white">
                                      <span className="font-medium">{priorityLabel(task.priority)}</span>
                                      <span className="inline-flex items-center gap-1">
                                        <Clock className="w-3 h-3" aria-hidden="true" />
                                        <span>
                                          {formattedTime ||
                                            tr(language, '未设置时间', 'No time set', 'Tiada masa ditetapkan')}
                                        </span>
                                      </span>
                                    </div>
                                  </div>
                                </button>
                              )}

                              {/* Task Action Buttons */}
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => aiBreakDownTask(task)}
                                  disabled={isSimplifying}
                                  className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 hover:border-teal-600 text-xs font-semibold text-teal-800 dark:text-teal-300 disabled:opacity-60 transition-colors"
                                >
                                  {isSimplifying ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                  <span>
                                    {isSimplifying
                                      ? tr(language, '正在简化...', 'Simplifying...', 'Memudahkan...')
                                      : hasAiSteps
                                        ? tr(language, '再简化步骤', 'Simplify More', 'Permudahkan Lagi')
                                        : tr(language, 'AI 简化步骤', 'Simplify Steps', 'Permudahkan Langkah')}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => startEditingTask(task)}
                                  aria-label={tr(language, '编辑任务', 'Edit task', 'Edit tugasan')}
                                  className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-teal-700 dark:hover:text-teal-400"
                                >
                                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => deleteTask(task.id)}
                                  aria-label={tr(language, '删除任务', 'Delete task', 'Padam tugasan')}
                                  className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Optional Time Controls (Part 6) */}
                          <div className="pl-0 sm:pl-8 flex flex-wrap items-center gap-2 text-xs">
                            {isEditingTime ? (
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="time"
                                  value={timeDraft}
                                  onChange={(e) => setTimeDraft(e.target.value)}
                                  aria-label={tr(language, '选择任务时间', 'Select task time', 'Pilih masa tugasan')}
                                  className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                                />
                                <button
                                  type="button"
                                  onClick={() => saveTaskTime(task.id)}
                                  className="min-h-[28px] px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                                >
                                  {tr(language, '保存时间', 'Save Time', 'Simpan Masa')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTimeTaskId(null);
                                    setTimeDraft('');
                                  }}
                                  className="min-h-[28px] px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-black dark:text-white"
                                >
                                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            ) : formattedTime ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openTimeEditor(task)}
                                  className="text-teal-700 dark:text-teal-400 hover:underline font-medium"
                                >
                                  {tr(language, '修改时间', 'Edit Time', 'Ubah Masa')}
                                </button>
                                <span className="text-slate-300 dark:text-slate-700">·</span>
                                <button
                                  type="button"
                                  onClick={() => removeTaskTime(task.id)}
                                  className="text-black dark:text-white hover:text-red-600 font-medium"
                                >
                                  {tr(language, '移除时间', 'Remove Time', 'Buang Masa')}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openTimeEditor(task)}
                                className="inline-flex items-center gap-1 text-black dark:text-white hover:text-teal-700 dark:hover:text-teal-400 font-medium"
                              >
                                <Clock className="w-3 h-3" aria-hidden="true" />
                                <span>{tr(language, '添加时间', 'Add Time', 'Tambah Masa')}</span>
                              </button>
                            )}
                          </div>

                          {/* AI Simplify Error + Retry */}
                          {simplifyError && (
                            <div className="pl-0 sm:pl-8 flex flex-wrap items-center gap-2.5 p-2.5 rounded-xl bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                              <span className="flex-1">{simplifyError}</span>
                              <button
                                type="button"
                                onClick={() => aiBreakDownTask(task)}
                                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800 font-semibold hover:border-red-400"
                              >
                                {tr(language, '重试', 'Retry', 'Cuba Semula')}
                              </button>
                            </div>
                          )}

                          {/* Sub-steps */}
                          {task.subSteps.length > 0 && (
                            <div className="pl-3 sm:pl-8 space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                              {hasAiSteps && (
                                <p className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
                                  {tr(
                                    language,
                                    '小步骤（可逐项勾选，再点一次“再简化步骤”会替换成更简单的版本）',
                                    'Simple steps (check as you go — clicking Simplify More replaces AI steps with an easier version)',
                                    'Langkah mudah (klik Permudahkan Lagi untuk menggantikan dengan versi lebih ringkas)',
                                  )}
                                </p>
                              )}
                              {task.subSteps.map((sub) => (
                                <button
                                  key={sub.id}
                                  type="button"
                                  onClick={() => toggleSubStepDone(task.id, sub.id)}
                                  className="w-full flex items-start gap-2.5 text-left py-1 text-xs sm:text-sm"
                                >
                                  <span
                                    className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                      sub.done
                                        ? 'bg-teal-600 border-teal-600 text-white'
                                        : 'border-slate-300 dark:border-slate-600'
                                    }`}
                                  >
                                    {sub.done && <Check className="w-3 h-3" aria-hidden="true" />}
                                  </span>
                                  <span
                                    className={
                                      sub.done
                                        ? 'line-through text-slate-400'
                                        : 'text-slate-700 dark:text-slate-200'
                                    }
                                  >
                                    {sub.text}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Add Manual Sub-step */}
                          <div className="pl-0 sm:pl-8 flex items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={manualSubStepDrafts[task.id] || ''}
                              onChange={(e) =>
                                setManualSubStepDrafts((prev) => ({
                                  ...prev,
                                  [task.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  addManualSubStep(task.id);
                                }
                              }}
                              placeholder={tr(
                                language,
                                '手动添加一个小步骤...',
                                'Add a small step...',
                                'Tambah satu langkah kecil...',
                              )}
                              className="flex-1 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                            />
                            <button
                              type="button"
                              onClick={() => addManualSubStep(task.id)}
                              className="min-h-[32px] px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 shrink-0"
                            >
                              {tr(language, '添加小步', 'Add Step', 'Tambah Langkah')}
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* SECTION B: COMPLETED TODAY (Collapsed by Default) */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setCompletedTodayExpanded((v) => !v)}
                  aria-expanded={completedTodayExpanded}
                  className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    {completedTodayExpanded ? (
                      <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                    )}
                    <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                      {tr(
                        language,
                        `今日已完成 (${completedTodayTasks.length})`,
                        `Completed Today (${completedTodayTasks.length})`,
                        `Selesai Hari Ini (${completedTodayTasks.length})`,
                      )}
                    </h2>
                  </div>
                  <span className="text-xs text-black dark:text-white">
                    {completedTodayExpanded
                      ? tr(language, '收起', 'Hide', 'Sembunyikan')
                      : tr(language, '展开查看或恢复', 'Show', 'Papar')}
                  </span>
                </button>

                {completedTodayExpanded && (
                  <div className="px-5 pb-5 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                    {completedTodayTasks.length === 0 ? (
                      <p className="text-xs sm:text-sm text-black dark:text-white py-2">
                        {tr(
                          language,
                          '今天还没有完成的任务。勾选待办任务后会自动移到这里。',
                          'No tasks completed today yet.',
                          'Belum ada tugasan diselesaikan hari ini.',
                        )}
                      </p>
                    ) : (
                      completedTodayTasks.map((task) => {
                        const scheduledLabel = formatOptionalTime(task.scheduledTime);
                        const completedLabel = formatCompletedTimestamp(
                          task.completedAt,
                          language === 'zh' ? 'zh-CN' : language === 'ms' ? 'ms-MY' : 'en-US',
                        );
                        return (
                          <div
                            key={task.id}
                            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="space-y-1 flex-1 min-w-[200px]">
                              <div className="flex items-center gap-2">
                                <CheckCircle2
                                  className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                                  aria-hidden="true"
                                />
                                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 line-through">
                                  {task.title}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-3 text-[11px] text-black dark:text-white pl-6">
                                {completedLabel && (
                                  <span>
                                    {tr(language, '完成于 ', 'Completed ', 'Selesai ')}
                                    {completedLabel}
                                  </span>
                                )}
                                {scheduledLabel && (
                                  <span className="inline-flex items-center gap-1">
                                    <Clock className="w-3 h-3" aria-hidden="true" />
                                    <span>{scheduledLabel}</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleRestoreTask(task.id)}
                              className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-xs font-semibold text-teal-700 dark:text-teal-400 transition-colors shrink-0"
                            >
                              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{tr(language, '恢复到待办', 'Restore', 'Pulihkan')}</span>
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* MODULE E: STEP-BY-STEP TASK GUIDE */}
      {subTab === 'guide' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <TaskGuidePanel
            language={language}
            targetRole={targetRole}
            simpleLanguage={simpleLanguage}
            defaultOneStepMode={focusedView}
            targetJobTitle={workplaceJobCtx.hasJobPrep ? workplaceJobCtx.jobTitle : undefined}
            industryLabel={workplaceJobCtx.hasJobPrep ? workplaceJobCtx.industryLabel : undefined}
            jobPrepContext={compactJobContext ?? undefined}
            isFullscreen
          />
        </section>
      )}
    </div>
  );
}
