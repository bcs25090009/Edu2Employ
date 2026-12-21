import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  HelpCircle,
  History,
  MessageSquare,
  Play,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { INTERVIEW_DIFFICULTY_OPTIONS } from '../data/industryRoles';
import { tr, UI_COPY } from '../i18n';
import {
  ITRoleId,
  InterviewCategory,
  InterviewDifficulty,
  InterviewHistoryItem,
  InterviewPaceMode,
  InterviewPracticeMode,
  InterviewPracticeStatus,
  InterviewQuestionSlot,
  InterviewSessionMode,
  Language,
  MockInterviewSession,
  SavedJobPrepProfile,
} from '../types';
import {
  createNewMockInterviewSession,
  deleteMockInterviewSession,
  deriveQuestionProgression,
  readMockInterviewSessions,
  saveMockInterviewSession,
} from '../utils/interviewSessionStore';
import {
  buildInterviewCoverageHighlights,
  getJobPrepContentSignature,
  isGeneralGuidanceProfile,
  isValidJobPrepProfile,
  toCompactJobPrepContext,
} from '../utils/jobPrepUtils';

interface InterviewTrainerProps {
  language: Language;
  targetRole: ITRoleId;
  onChangeTargetRole?: (role: ITRoleId) => void;
  history: InterviewHistoryItem[];
  onSaveHistory: (item: InterviewHistoryItem) => void;
  onUpdateHistoryItem?: (id: string, patch: Partial<InterviewHistoryItem>) => void;
  jobPrepProfile?: SavedJobPrepProfile | null;
  onOpenJobPrep?: () => void;
  onOpenSession?: (sessionId: string) => void;
  onBackToCareerHub?: () => void;
  sessionsVersion?: number;
  simpleLanguage?: boolean;
  defaultTts?: boolean;
}

function formatDateTimeLabel(iso: string | null | undefined, language: Language): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString(
      language === 'zh' ? 'zh-CN' : language === 'ms' ? 'ms-MY' : 'en-US',
      {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      },
    );
  } catch {
    return '';
  }
}

function getMainQuestionPosition(slots: InterviewQuestionSlot[], currentIdx: number): number {
  if (slots.length === 0) return 1;
  let count = 0;
  const clamped = Math.max(0, Math.min(currentIdx, slots.length - 1));
  for (let i = 0; i <= clamped; i++) {
    if (!slots[i]?.question?.isFollowUp) {
      count += 1;
    }
  }
  return Math.max(1, count);
}

export function InterviewTrainer({
  language,
  targetRole: _targetRole,
  onChangeTargetRole: _onChangeTargetRole,
  history,
  onSaveHistory: _onSaveHistory,
  onUpdateHistoryItem: _onUpdateHistoryItem,
  jobPrepProfile = null,
  onOpenJobPrep,
  onOpenSession,
  onBackToCareerHub,
  sessionsVersion = 0,
  simpleLanguage: _simpleLanguage = false,
  defaultTts = false,
}: InterviewTrainerProps) {
  const t = UI_COPY[language].interview;

  const validJobPrepProfile = useMemo(
    () => (isValidJobPrepProfile(jobPrepProfile) ? jobPrepProfile : null),
    [jobPrepProfile],
  );
  const jobPrepSignature = useMemo(
    () => getJobPrepContentSignature(validJobPrepProfile),
    [validJobPrepProfile],
  );
  const compactJobContext = useMemo(
    () => toCompactJobPrepContext(validJobPrepProfile),
    [validJobPrepProfile],
  );
  const coverageHighlights = useMemo(
    () => buildInterviewCoverageHighlights(validJobPrepProfile, 5),
    [validJobPrepProfile],
  );

  const [sessions, setSessions] = useState<MockInterviewSession[]>(() =>
    readMockInterviewSessions(),
  );

  useEffect(() => {
    setSessions(readMockInterviewSessions());
  }, [sessionsVersion]);

  const unfinishedSessions = useMemo(
    () => sessions.filter((s) => s.status === 'in_progress' && s.slots.length > 0),
    [sessions],
  );
  const completedSessions = useMemo(
    () => sessions.filter((s) => s.status === 'completed' && Boolean(s.report)),
    [sessions],
  );

  const [showInstructions, setShowInstructions] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);

  // Setup Dropdowns
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const categoryPickerRef = useRef<HTMLDivElement | null>(null);
  const [roundsMenuOpen, setRoundsMenuOpen] = useState(false);
  const roundsPickerRef = useRef<HTMLDivElement | null>(null);
  const [difficultyMenuOpen, setDifficultyMenuOpen] = useState(false);
  const difficultyPickerRef = useRef<HTMLDivElement | null>(null);

  // Setup & Preferences
  const [practiceMode, setPracticeMode] = useState<InterviewPracticeMode>('practice');
  const [paceMode, setPaceMode] = useState<InterviewPaceMode>('natural');
  const [paceTimeLimitSeconds, setPaceTimeLimitSeconds] = useState<number>(120);
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>('beginner');
  const [sessionMode, setSessionMode] = useState<InterviewSessionMode>('full_mock');
  const [totalRounds, setTotalRounds] = useState<3 | 5 | 10>(5);
  const [category, setCategory] = useState<InterviewCategory>('random');

  const activeInterviewTargetLabel = useMemo(() => {
    if (!validJobPrepProfile) return '';
    const title = validJobPrepProfile.jobTitle.trim();
    const company = (validJobPrepProfile.companyName || '').trim();
    return company ? `${title} · ${company}` : title;
  }, [validJobPrepProfile]);

  const isTechRoleFromJd = useMemo(() => {
    if (!validJobPrepProfile) return false;
    const text = [
      validJobPrepProfile.jobTitle,
      ...validJobPrepProfile.analysis.requiredTechnicalSkills,
      ...validJobPrepProfile.analysis.toolsAndTechnologies,
    ]
      .join(' ')
      .toLowerCase();
    return /\b(software|developer|programmer|engineer|python|java|javascript|typescript|sql|react|node|qa|tester|data analyst|cyber|devops|cloud|it support)\b/.test(
      text,
    );
  }, [validJobPrepProfile]);

  const selectedDifficultyMeta =
    INTERVIEW_DIFFICULTY_OPTIONS.find((opt) => opt.id === difficulty) ??
    INTERVIEW_DIFFICULTY_OPTIONS[0];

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
      return isTechRoleFromJd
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

  // Close open dropdowns on outside click or Escape
  useEffect(() => {
    if (!categoryMenuOpen && !roundsMenuOpen && !difficultyMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (categoryMenuOpen && categoryPickerRef.current && !categoryPickerRef.current.contains(target)) {
        setCategoryMenuOpen(false);
      }
      if (roundsMenuOpen && roundsPickerRef.current && !roundsPickerRef.current.contains(target)) {
        setRoundsMenuOpen(false);
      }
      if (
        difficultyMenuOpen &&
        difficultyPickerRef.current &&
        !difficultyPickerRef.current.contains(target)
      ) {
        setDifficultyMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCategoryMenuOpen(false);
        setRoundsMenuOpen(false);
        setDifficultyMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [categoryMenuOpen, roundsMenuOpen, difficultyMenuOpen]);

  const handleStartNewInterview = () => {
    if (!validJobPrepProfile || !compactJobContext) {
      setSetupError(
        tr(
          language,
          '请先在“个性化求职准备”页面添加并分析你的目标职位描述 (JD)。',
          'Please add your target job description in Personalized Job Preparation before starting a personalized interview.',
          'Sila tambah huraian kerja sasaran anda di Persediaan Kerja Peribadi sebelum memulakan temu duga.',
        ),
      );
      return;
    }

    setSetupError(null);
    const effectiveSessionMode: InterviewSessionMode =
      practiceMode === 'realistic' ? 'full_mock' : sessionMode;
    const created = createNewMockInterviewSession({
      targetJobTitle: validJobPrepProfile.jobTitle.trim(),
      companyName: validJobPrepProfile.companyName.trim(),
      profileId: validJobPrepProfile.id,
      jobPrepSignature,
      compactJobContext,
      settings: {
        sessionMode: effectiveSessionMode,
        totalRounds,
        category: practiceMode === 'realistic' ? 'random' : category,
        difficulty,
        voiceReadout: defaultTts,
        practiceMode,
        paceMode: practiceMode === 'realistic' ? paceMode : 'relaxed',
        paceTimeLimitSeconds:
          practiceMode === 'realistic' && paceMode === 'timed' ? paceTimeLimitSeconds : 120,
      },
    });
    saveMockInterviewSession(created);
    setSessions(readMockInterviewSessions());
    onOpenSession?.(created.id);
  };

  const handleResumeSession = (sessionId: string) => {
    onOpenSession?.(sessionId);
  };

  const handleDeleteUnfinishedSession = (sessionId: string) => {
    deleteMockInterviewSession(sessionId);
    setSessions(readMockInterviewSessions());
  };

  const handleOpenHistoryItemInFullscreen = (item: InterviewHistoryItem) => {
    const now = new Date().toISOString();
    const historySession: MockInterviewSession = {
      id: `iv-hist-${item.id}-${Date.now()}`,
      status: 'in_progress',
      createdAt: now,
      updatedAt: now,
      lastSavedAt: now,
      completedAt: null,
      targetJobTitle: item.question.role || validJobPrepProfile?.jobTitle || 'Mock Interview',
      jobProfileRef: {
        profileId: validJobPrepProfile?.id,
        jobTitle: item.question.role || validJobPrepProfile?.jobTitle || 'Mock Interview',
        companyName: validJobPrepProfile?.companyName || '',
        jobPrepSignature,
        compactJobContext,
      },
      settings: {
        sessionMode: 'single_drill',
        totalRounds: 3,
        category: item.question.category,
        difficulty: item.question.difficulty || difficulty,
        voiceReadout: defaultTts,
      },
      slots: [
        (() => {
          const histSpeakingStatus: InterviewPracticeStatus = item.speakingStatus ?? 'not_started';
          const histChoice =
            histSpeakingStatus === 'completed' || histSpeakingStatus === 'in_progress'
              ? ('now' as const)
              : histSpeakingStatus === 'skipped'
                ? ('later' as const)
                : ('none' as const);
          const histAttempts = histSpeakingStatus === 'completed' ? 1 : 0;
          const histSubmitted =
            (item.writtenStatus ? item.writtenStatus === 'completed' : Boolean(item.evaluation)) &&
            item.answer.trim().length > 0;
          const derived = deriveQuestionProgression({
            answer: item.answer,
            writtenAnswerSubmitted: histSubmitted,
            speakingStatus: histSpeakingStatus,
            speakingChoice: histChoice,
            speakingAttemptCount: histAttempts,
          });
          return {
            slotId: item.question.id || `hist-slot-${item.id}`,
            question: item.question,
            answer: item.answer,
            writtenAnswerSubmitted: derived.writtenAnswerSubmitted,
            evaluation: item.evaluation,
            writtenStatus: derived.writtenAnswerSubmitted
              ? ('completed' as const)
              : item.answer.trim()
                ? ('in_progress' as const)
                : ('not_started' as const),
            speakingStatus: derived.speakingStatus,
            speakingChoice: histChoice,
            speakingAttemptCount: histAttempts,
            speakingAnswerSource: 'own' as const,
            speakingTranscript: '',
            speakingCompletedAt: null,
            progressionStatus: derived.progressionStatus,
            nextQuestionUnlocked: derived.nextQuestionUnlocked,
            historyId: item.id,
          };
        })(),
      ],
      currentQuestionIndex: 0,
      simplifiedMap: {},
      report: null,
    };
    saveMockInterviewSession(historySession);
    setSessions(readMockInterviewSessions());
    onOpenSession?.(historySession.id);
  };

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
    if (status === 'in_progress') return tr(language, '进行中', 'In Progress', 'Sedang Berlatih');
    if (status === 'skipped') return tr(language, '已跳过', 'Skipped', 'Dilangkau');
    return tr(language, '未开始', 'Not Started', 'Belum Dimulakan');
  };

  const totalHistoryEntries = completedSessions.length + history.length;

  return (
    <div className="min-w-0 max-w-full space-y-4 sm:space-y-6">
      {onBackToCareerHub && (
        <div>
          <button
            type="button"
            onClick={onBackToCareerHub}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-teal-600"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {tr(language, '返回求职准备中心', 'Back to Career Preparation', 'Kembali ke Persediaan Kerjaya')}
            </span>
          </button>
        </div>
      )}

      {/* Header */}
      <section className="space-y-3 sm:space-y-4 w-full min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-3 min-w-0">
          <div className="space-y-1 w-full sm:w-auto sm:flex-1 min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 leading-tight">
              {t.title}
            </h1>
            <p className="text-[13px] sm:text-sm text-black dark:text-white leading-snug break-words">
              {validJobPrepProfile
                ? tr(
                    language,
                    `目标职位：${activeInterviewTargetLabel}`,
                    `Target Position: ${activeInterviewTargetLabel}`,
                    `Jawatan Sasaran: ${activeInterviewTargetLabel}`,
                  )
                : tr(
                    language,
                    '根据你的目标职位生成面试题。',
                    'Questions tailored to your saved job.',
                    'Soalan mengikut jawatan anda.',
                  )}
            </p>
          </div>

          <div className="w-full sm:w-auto flex flex-wrap items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              aria-expanded={showHistory}
              className={`min-h-[36px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-lg border text-xs font-medium transition-colors max-w-full ${
                showHistory
                  ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-300 dark:border-teal-800 text-teal-800 dark:text-teal-300'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-teal-600 text-slate-700 dark:text-slate-200'
              }`}
            >
              <History className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
              <span className="truncate">{t.historyTitle}</span>
              <span className="font-mono tabular-nums text-xs text-black dark:text-white shrink-0">
                ({totalHistoryEntries})
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 transition-transform ${showHistory ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              onClick={() => setShowInstructions((v) => !v)}
              aria-expanded={showInstructions}
              className="min-h-[36px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <HelpCircle className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
              <span>{tr(language, '使用说明', 'Help', 'Bantuan')}</span>
            </button>
          </div>
        </div>

        {showInstructions && (
          <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[13px] sm:text-sm text-black dark:text-white space-y-1.5 leading-relaxed">
            <p>
              {tr(
                language,
                '1. 点击“开始模拟面试”后会进入无干扰独立全屏页面，每次专注一题，没有倒计时。',
                '1. Clicking Start Interview opens a distraction-free full-screen view with one question at a time and no countdown.',
                '1. Menekan Mula Temu Duga membuka paparan skrin penuh fokus dengan satu soalan pada satu masa tanpa pemasa.',
              )}
            </p>
            <p>
              {tr(
                language,
                '2. 你的答案、口语练习与 AI 反馈会自动保存；点击“退出面试”会标记为进行中，随时可继续。',
                '2. Your answers, speaking progress, and AI feedback auto-save continuously; exiting preserves your session as In Progress to resume later.',
                '2. Jawapan, latihan bertutur dan maklum balas AI disimpan automatik supaya anda boleh sambung semula kemudian.',
              )}
            </p>
            <p>
              {tr(
                language,
                '3. 开始新面试会创建独立会话，不会覆盖未完成或已完成的面试记录。',
                '3. Starting a new interview creates a separate session without overwriting unfinished or completed records.',
                '3. Memulakan temu duga baharu mencipta sesi berasingan tanpa menimpa rekod sedia ada.',
              )}
            </p>
          </div>
        )}
      </section>

      {/* Main Workspace + Collapsible Practice History */}
      <div
        className={
          showHistory
            ? 'grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start min-w-0'
            : 'space-y-4 sm:space-y-5 min-w-0'
        }
      >
        <div className={showHistory ? 'min-w-0 lg:col-span-8 space-y-4 sm:space-y-5' : 'min-w-0 space-y-4 sm:space-y-5'}>
          {/* UNFINISHED INTERVIEW SESSIONS (Always Preserved Separately, Never Overwritten) */}
          {unfinishedSessions.length > 0 && (
            <section className="min-w-0 bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800/70 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                  {tr(
                    language,
                    '未完成的模拟面试',
                    'Unfinished Interviews',
                    'Temu Duga Belum Selesai',
                  )}
                </h2>
                <span className="text-xs font-medium text-teal-800 dark:text-teal-300 tabular-nums">
                  {tr(
                    language,
                    `${unfinishedSessions.length} 个进行中会话`,
                    `${unfinishedSessions.length} in progress`,
                    `${unfinishedSessions.length} sedang berjalan`,
                  )}
                </span>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {unfinishedSessions.map((sess) => {
                  const mainPos = getMainQuestionPosition(sess.slots, sess.currentQuestionIndex);
                  const answeredCount = sess.slots.filter(
                    (slot) => slot.answer.trim().length > 0 || Boolean(slot.evaluation),
                  ).length;
                  const savedLabel = formatDateTimeLabel(sess.lastSavedAt || sess.updatedAt, language);
                  const companyLabel = (sess.jobProfileRef.companyName || '').trim();
                  const jobLabel = companyLabel
                    ? `${sess.targetJobTitle} · ${companyLabel}`
                    : sess.targetJobTitle;

                  const isRealisticSess = sess.settings.practiceMode === 'realistic';
                  const paceBadge =
                    sess.settings.paceMode === 'relaxed'
                      ? tr(language, '轻松节奏', 'Relaxed Pace', 'Rentak Santai')
                      : sess.settings.paceMode === 'timed'
                        ? tr(language, '计时挑战', 'Time Challenge', 'Cabaran Masa')
                        : tr(language, '自然节奏', 'Natural Pace', 'Rentak Semula Jadi');

                  return (
                    <div
                      key={sess.id}
                      className="py-3 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 break-words">
                          {jobLabel}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                          <span className="font-semibold text-amber-700 dark:text-amber-300">
                            {tr(language, '进行中', 'In Progress', 'Sedang Berjalan')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-teal-800 dark:text-teal-300">
                            {isRealisticSess
                              ? tr(
                                  language,
                                  `真实模拟 · ${paceBadge}`,
                                  `Realistic Mode · ${paceBadge}`,
                                  `Mod Realistik · ${paceBadge}`,
                                )
                              : tr(language, '练习模式', 'Practice Mode', 'Mod Latihan')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {sess.settings.sessionMode === 'full_mock'
                              ? tr(
                                  language,
                                  `第 ${mainPos} 题 / 共 ${sess.settings.totalRounds} 题`,
                                  `Topic ${mainPos} of ${sess.settings.totalRounds}`,
                                  `Topik ${mainPos} daripada ${sess.settings.totalRounds}`,
                                )
                              : tr(
                                  language,
                                  `第 ${sess.currentQuestionIndex + 1} 题（单题练习）`,
                                  `Question ${sess.currentQuestionIndex + 1} (Single Practice)`,
                                  `Soalan ${sess.currentQuestionIndex + 1}`,
                                )}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {tr(
                              language,
                              `已作答 ${answeredCount} 题`,
                              `${answeredCount} answered`,
                              `${answeredCount} dijawab`,
                            )}
                          </span>
                          {savedLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                {tr(language, '上次保存：', 'Last saved: ', 'Disimpan: ')}
                                {savedLabel}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDeleteUnfinishedSession(sess.id)}
                          aria-label={tr(language, '删除未完成记录', 'Delete unfinished interview', 'Padam sesi')}
                          className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-red-500 hover:text-red-600 inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{tr(language, '删除', 'Delete', 'Padam')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResumeSession(sess.id)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold transition-colors"
                        >
                          <Play className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{tr(language, '继续面试', 'Resume Interview', 'Sambung Temu Duga')}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* PERSONALIZED SETUP & START NEW INTERVIEW CARD */}
          <section className="min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-6 space-y-4 sm:space-y-5">
            {!validJobPrepProfile ? (
              <div className="py-4 space-y-4">
                <div className="space-y-2">
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                    {tr(
                      language,
                      '你的个性化模拟面试',
                      'Your Personalized Mock Interview',
                      'Temu Duga Olok-olok Peribadi Anda',
                    )}
                  </h2>
                  <p className="text-sm sm:text-base text-black dark:text-white leading-relaxed">
                    {tr(
                      language,
                      '请先在“个性化求职准备”中添加你的目标职位描述，然后再开始个性化模拟面试。',
                      'Please add your target job description in Personalized Job Preparation before starting a personalized interview.',
                      'Sila tambah huraian kerja sasaran anda di Persediaan Kerja Peribadi sebelum memulakan temu duga peribadi.',
                    )}
                  </p>
                </div>

                {onOpenJobPrep && (
                  <button
                    type="button"
                    onClick={onOpenJobPrep}
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition-colors"
                  >
                    <span>
                      {tr(
                        language,
                        '前往个性化求职准备',
                        'Go to Personalized Job Preparation',
                        'Pergi ke Persediaan Kerja Peribadi',
                      )}
                    </span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="space-y-3.5 sm:space-y-4 min-w-0">
                  <h2 className="font-display text-base sm:text-xl font-bold text-slate-900 dark:text-slate-100">
                    {tr(
                      language,
                      '你的个性化模拟面试',
                      'Your Personalized Mock Interview',
                      'Temu Duga Olok-olok Peribadi Anda',
                    )}
                  </h2>

                  <div className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/50 dark:bg-teal-950/30 p-3.5 sm:p-4 space-y-2.5 sm:space-y-3 min-w-0">
                    <div className="space-y-1 min-w-0">
                      <p className="text-[13px] sm:text-sm text-black dark:text-white break-words">
                        <span className="font-semibold text-teal-800 dark:text-teal-300">
                          {tr(language, '目标职位：', 'Target Position: ', 'Jawatan Sasaran: ')}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {validJobPrepProfile.jobTitle}
                        </span>
                      </p>
                      {validJobPrepProfile.companyName.trim() && (
                        <p className="text-[13px] sm:text-sm text-black dark:text-white break-words">
                          <span className="font-semibold text-teal-800 dark:text-teal-300">
                            {tr(language, '目标公司：', 'Company: ', 'Syarikat: ')}
                          </span>
                          <span>{validJobPrepProfile.companyName.trim()}</span>
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-teal-200/70 dark:border-teal-800/60 min-w-0">
                      <p className="text-[13px] sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {isGeneralGuidanceProfile(validJobPrepProfile)
                          ? tr(
                              language,
                              '根据你的目标职位，本次面试将练习（通用参考）：',
                              'Based on your target job (General Guide), your interview will cover:',
                              'Berdasarkan jawatan sasaran anda (Panduan Umum), temu duga akan merangkumi:',
                            )
                          : tr(
                              language,
                              '根据你的职位描述，本次面试将重点考察：',
                              'Based on your Job Description, your interview will cover:',
                              'Berdasarkan Huraian Kerja anda, temu duga akan merangkumi:',
                            )}
                      </p>
                      {coverageHighlights.length > 0 ? (
                        <ul className="list-disc pl-5 space-y-1 text-[13px] sm:text-sm text-black dark:text-white break-words">
                          {coverageHighlights.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[13px] sm:text-sm text-black dark:text-white">
                          {tr(
                            language,
                            '问题将结合你保存的职位名称与职位描述生成。',
                            'Questions will focus directly on your saved job title and job description.',
                            'Soalan akan tertumpu pada jawatan dan huraian kerja yang disimpan.',
                          )}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Interview Mode Choice (Practice Mode vs Realistic Interview Mode) */}
                  <div className="space-y-2.5 min-w-0">
                    <span className="block text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-slate-100">
                      {tr(language, '选择面试模式：', 'Choose Interview Mode:', 'Pilih Mod Temu Duga:')}
                    </span>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setPracticeMode('practice')}
                        aria-pressed={practiceMode === 'practice'}
                        className={`text-left p-3.5 sm:p-4 rounded-xl border transition-colors space-y-1.5 focus-visible:outline-2 focus-visible:outline-teal-600 ${
                          practiceMode === 'practice'
                            ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/40 dark:border-teal-500'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-400'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                            <Sparkles className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                            <span>
                              {tr(language, '练习模式', 'Practice Mode', 'Mod Latihan')}
                            </span>
                          </span>
                          {practiceMode === 'practice' && (
                            <CheckCircle2 className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                          )}
                        </div>
                        <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
                          {tr(
                            language,
                            '在清晰提示和每题即时反馈的帮助下，一步步学习如何回答面试问题。',
                            'Learn how to answer interview questions with guidance and feedback.',
                            'Belajar cara menjawab soalan temu duga dengan bimbingan dan maklum balas.',
                          )}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPracticeMode('realistic');
                          setSessionMode('full_mock');
                        }}
                        aria-pressed={practiceMode === 'realistic'}
                        className={`text-left p-3.5 sm:p-4 rounded-xl border transition-colors space-y-1.5 focus-visible:outline-2 focus-visible:outline-teal-600 ${
                          practiceMode === 'realistic'
                            ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/40 dark:border-teal-500'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-400'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                            <MessageSquare className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                            <span>
                              {tr(language, '真实面试模式', 'Realistic Interview Mode', 'Mod Temu Duga Realistik')}
                            </span>
                          </span>
                          {practiceMode === 'realistic' && (
                            <CheckCircle2 className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                          )}
                        </div>
                        <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
                          {tr(
                            language,
                            '体验更自然的真实面试对话，包含上下文追问，并在结束后统一查看反馈。',
                            'Experience a more natural job interview with follow-up questions and feedback at the end.',
                            'Alami temu duga yang lebih semula jadi dengan soalan susulan dan maklum balas di akhir sesi.',
                          )}
                        </p>
                      </button>
                    </div>

                    {practiceMode === 'realistic' && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3.5 sm:p-4 space-y-3">
                        <p className="text-xs sm:text-[13px] text-slate-800 dark:text-slate-200 leading-relaxed">
                          {tr(
                            language,
                            '练习更贴近真实场景的求职面试。面试官会提问、回应你的回答，并视情况提出追问。整场面试结束后你将获得详细的综合反馈。',
                            'Practise a more realistic job interview. The interviewer will ask questions, respond to your answers and sometimes ask follow-up questions. You will receive detailed feedback after the interview.',
                            'Berlatih temu duga kerja yang lebih realistik. Penemu duga akan menyoal, memberi respons kepada jawapan anda dan kadangkala menyoal susulan. Anda akan menerima maklum balas terperinci selepas temu duga.',
                          )}
                        </p>

                        {/* Interview Pace Settings (Realistic Mode) */}
                        <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                            <Clock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                            <span>
                              {tr(language, '面试节奏设置：', 'Interview Pace:', 'Rentak Temu Duga:')}
                            </span>
                          </span>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {(
                              [
                                {
                                  id: 'relaxed' as const,
                                  label: tr(language, '轻松节奏', 'Relaxed', 'Santai'),
                                  desc: tr(
                                    language,
                                    '没有时间限制，可以自由思考后再回答。',
                                    'No response time limit. Think at your own pace.',
                                    'Tiada had masa respons. Fikir mengikut keselesaan.',
                                  ),
                                },
                                {
                                  id: 'natural' as const,
                                  label: tr(language, '自然节奏（默认）', 'Natural Pace', 'Rentak Semula Jadi'),
                                  desc: tr(
                                    language,
                                    '贴近真实对话；思考较久时仅作温和可关闭提醒，不会自动交卷。',
                                    'Gentle reminder only if pausing long — never auto-submits.',
                                    'Peringatan lembut jika jeda lama — tidak hantar automatik.',
                                  ),
                                },
                                {
                                  id: 'timed' as const,
                                  label: tr(language, '计时挑战', 'Time Challenge', 'Cabaran Masa'),
                                  desc: tr(
                                    language,
                                    '可选每题计时目标，可随时暂停或继续，超时不会判错。',
                                    'Optional response timer with Pause/Resume; never penalizes.',
                                    'Pemasa pilihan dengan Jeda/Sambung; tidak pernah menghukum.',
                                  ),
                                },
                              ]
                            ).map((opt) => {
                              const active = paceMode === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setPaceMode(opt.id)}
                                  aria-pressed={active}
                                  className={`text-left p-2.5 sm:p-3 rounded-lg border transition-colors space-y-1 ${
                                    active
                                      ? 'border-teal-600 bg-white dark:bg-slate-900 dark:border-teal-500'
                                      : 'border-slate-200 dark:border-slate-700 bg-white/60 dark:bg-slate-900/50 hover:border-teal-400'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                      {opt.label}
                                    </span>
                                    {active && (
                                      <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                                    {opt.desc}
                                  </p>
                                </button>
                              );
                            })}
                          </div>

                          {paceMode === 'timed' && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                                {tr(language, '每题目标时间：', 'Target time per question:', 'Masa sasaran setiap soalan:')}
                              </span>
                              {[60, 90, 120, 180].map((sec) => {
                                const selected = paceTimeLimitSeconds === sec;
                                const label =
                                  sec === 60
                                    ? tr(language, '1 分钟', '1 min', '1 min')
                                    : sec === 90
                                      ? tr(language, '1 分 30 秒', '1m 30s', '1m 30s')
                                      : sec === 120
                                        ? tr(language, '2 分钟', '2 min', '2 min')
                                        : tr(language, '3 分钟', '3 min', '3 min');
                                return (
                                  <button
                                    key={sec}
                                    type="button"
                                    onClick={() => setPaceTimeLimitSeconds(sec)}
                                    className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-xs font-medium tabular-nums transition-colors ${
                                      selected
                                        ? 'border-teal-700 bg-teal-700 text-white dark:bg-teal-600 dark:border-teal-500'
                                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-teal-500'
                                    }`}
                                  >
                                    {label}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Practice Mode Interview Type Switcher (Hidden in Realistic Mode since Realistic Mode is always conversational multi-topic) */}
                  {practiceMode === 'practice' && (
                    <div className="space-y-1.5 min-w-0">
                      <span className="block text-xs sm:text-[13px] font-medium text-black dark:text-white">
                        {tr(language, '面试类型：', 'Interview Type:', 'Jenis Temu Duga:')}
                      </span>
                      <div className="grid grid-cols-2 sm:inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1 gap-1 w-full sm:w-auto">
                        <button
                          type="button"
                          onClick={() => setSessionMode('full_mock')}
                          className={`min-h-[38px] sm:min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-md text-[13px] sm:text-sm font-medium text-center transition-colors ${
                            sessionMode === 'full_mock'
                              ? 'bg-teal-700 text-white'
                              : 'text-black dark:text-white'
                          }`}
                        >
                          {tr(language, '完整模拟面试', 'Full Mock Interview', 'Temu Duga Penuh')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSessionMode('single_drill')}
                          className={`min-h-[38px] sm:min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-md text-[13px] sm:text-sm font-medium text-center transition-colors ${
                            sessionMode === 'single_drill'
                              ? 'bg-teal-700 text-white'
                              : 'text-black dark:text-white'
                          }`}
                        >
                          {tr(language, '单题练习', 'Single Question Practice', 'Latihan Soalan Tunggal')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {practiceMode === 'practice' && sessionMode === 'single_drill' && (
                  <div ref={categoryPickerRef} className="relative space-y-1.5 sm:max-w-sm">
                    <span className="block text-xs font-medium text-black dark:text-white">
                      {t.categoryLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryMenuOpen((v) => !v);
                        setRoundsMenuOpen(false);
                        setDifficultyMenuOpen(false);
                      }}
                      aria-haspopup="listbox"
                      aria-expanded={categoryMenuOpen}
                      className="w-full min-h-[40px] inline-flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-teal-500 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-teal-600"
                    >
                      <span className="truncate">{getCategoryDisplayLabel(category)}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                          categoryMenuOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    {categoryMenuOpen && (
                      <div
                        role="listbox"
                        aria-label={t.categoryLabel}
                        className="absolute left-0 right-0 mt-1.5 z-30 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg py-1.5 text-xs sm:text-sm"
                      >
                        {(
                          ['random', 'technical', 'debugging', 'behavioral', 'workplace'] as InterviewCategory[]
                        ).map((cat) => {
                          const active = cat === category;
                          return (
                            <button
                              key={cat}
                              type="button"
                              role="option"
                              aria-selected={active}
                              onClick={() => {
                                setCategory(cat);
                                setCategoryMenuOpen(false);
                              }}
                              className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                                active
                                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 font-semibold'
                                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                              }`}
                            >
                              <span className="truncate">{getCategoryDisplayLabel(cat)}</span>
                              {active && (
                                <Check
                                  className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Number of Questions & Difficulty Level */}
                <div
                  className={`pt-3 border-t border-slate-200 dark:border-slate-800 ${
                    practiceMode === 'realistic' || sessionMode === 'full_mock'
                      ? 'grid grid-cols-1 sm:grid-cols-2 gap-4'
                      : ''
                  }`}
                >
                  {(practiceMode === 'realistic' || sessionMode === 'full_mock') && (
                    <div ref={roundsPickerRef} className="relative space-y-1.5">
                      <span className="block text-xs font-medium text-black dark:text-white">
                        {tr(language, '题目数量：', 'Number of Questions:', 'Bilangan Soalan:')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setRoundsMenuOpen((v) => !v);
                          setCategoryMenuOpen(false);
                          setDifficultyMenuOpen(false);
                        }}
                        aria-haspopup="listbox"
                        aria-expanded={roundsMenuOpen}
                        className="w-full min-h-[40px] inline-flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-teal-500 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-teal-600"
                      >
                        <span>
                          {tr(
                            language,
                            `${totalRounds} 道题`,
                            `${totalRounds} Questions`,
                            `${totalRounds} Soalan`,
                          )}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                            roundsMenuOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {roundsMenuOpen && (
                        <div
                          role="listbox"
                          aria-label={tr(
                            language,
                            '选择题目数量',
                            'Select number of questions',
                            'Pilih bilangan soalan',
                          )}
                          className="absolute left-0 right-0 mt-1.5 z-30 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg py-1.5 text-xs sm:text-sm"
                        >
                          {([3, 5, 10] as const).map((len) => {
                            const active = totalRounds === len;
                            return (
                              <button
                                key={len}
                                type="button"
                                role="option"
                                aria-selected={active}
                                onClick={() => {
                                  setTotalRounds(len);
                                  setRoundsMenuOpen(false);
                                }}
                                className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                                  active
                                    ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 font-semibold'
                                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                                }`}
                              >
                                <span>
                                  {tr(language, `${len} 道题`, `${len} Questions`, `${len} Soalan`)}
                                </span>
                                {active && (
                                  <Check
                                    className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Difficulty Level Dropdown */}
                  <div
                    ref={difficultyPickerRef}
                    className={`relative space-y-1.5 ${
                      practiceMode === 'practice' && sessionMode === 'single_drill' ? 'sm:max-w-sm' : ''
                    }`}
                  >
                    <span className="block text-xs font-medium text-black dark:text-white">
                      {tr(language, '难度等级：', 'Difficulty Level:', 'Tahap Kesukaran:')}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDifficultyMenuOpen((v) => !v);
                        setCategoryMenuOpen(false);
                        setRoundsMenuOpen(false);
                      }}
                      aria-haspopup="listbox"
                      aria-expanded={difficultyMenuOpen}
                      className="w-full min-h-[40px] inline-flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-teal-500 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-teal-600"
                    >
                      <span className="truncate">{selectedDifficultyMeta.label[language]}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                          difficultyMenuOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    {difficultyMenuOpen && (
                      <div
                        role="listbox"
                        aria-label={tr(
                          language,
                          '选择题目难度',
                          'Select difficulty level',
                          'Pilih tahap kesukaran',
                        )}
                        className="absolute left-0 right-0 mt-1.5 z-30 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg py-1.5 text-xs sm:text-sm"
                      >
                        {INTERVIEW_DIFFICULTY_OPTIONS.map((opt) => {
                          const active = difficulty === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="option"
                              aria-selected={active}
                              onClick={() => {
                                setDifficulty(opt.id);
                                setDifficultyMenuOpen(false);
                              }}
                              className={`w-full px-3.5 py-2 text-left flex items-start justify-between gap-2 transition-colors ${
                                active
                                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200'
                                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="font-semibold">{opt.label[language]}</p>
                                <p className="text-[11px] text-black/80 dark:text-white/80">
                                  {opt.hint[language]}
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
                </div>

                {setupError && (
                  <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
                    {setupError}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 pt-1">
                  <p className="text-xs sm:text-[13px] text-black dark:text-white">
                    {practiceMode === 'realistic'
                      ? paceMode === 'timed'
                        ? tr(
                            language,
                            '限时节奏提供可暂停计时器，超时不会判错；会话将单独保存。',
                            'Optional pace timer includes Pause/Resume and never penalizes; session saves automatically.',
                            'Pemasa pilihan disertakan dengan Jeda/Sambung; sesi disimpan automatik.',
                          )
                        : paceMode === 'natural'
                          ? tr(
                              language,
                              '采用自然对话节奏，思考较久仅作温和提醒；会话将单独保存。',
                              'Natural pace with gentle reminder only — never forces submission. Saved separately.',
                              'Rentak semula jadi dengan peringatan lembut sahaja. Disimpan berasingan.',
                            )
                          : tr(
                              language,
                              '轻松节奏无时间限制；完整反馈将在面试结束后生成。',
                              'Relaxed pace with no time limit; full feedback is shared at the end.',
                              'Rentak santai tanpa had masa; maklum balas penuh diberikan di akhir sesi.',
                            )
                      : tr(
                          language,
                          '慢慢来，没有倒计时。每次新面试都会单独保存。',
                          'Take your time. No countdown — each interview is saved separately.',
                          'Ambil masa anda. Tiada kiraan detik — setiap temu duga disimpan berasingan.',
                        )}
                  </p>
                  <button
                    type="button"
                    onClick={handleStartNewInterview}
                    className="w-full sm:w-auto min-h-[42px] sm:min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-[13px] sm:text-sm font-semibold transition-colors"
                  >
                    <Play className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {practiceMode === 'realistic'
                        ? tr(
                            language,
                            `开始真实模拟面试 (${totalRounds} 主题)`,
                            `Start Realistic Interview (${totalRounds} Topics)`,
                            `Mulakan Temu Duga Realistik (${totalRounds} Topik)`,
                          )
                        : unfinishedSessions.length > 0
                          ? sessionMode === 'full_mock'
                            ? tr(
                                language,
                                `开始新面试 (${totalRounds} 题)`,
                                `Start New Interview (${totalRounds} Questions)`,
                                `Mulakan Temu Duga Baharu (${totalRounds} Soalan)`,
                              )
                            : tr(language, '开始新面试', 'Start New Interview', 'Mulakan Temu Duga Baharu')
                          : sessionMode === 'full_mock'
                            ? tr(
                                language,
                                `开始模拟面试 (${totalRounds} 题)`,
                                `Start Interview (${totalRounds} Questions)`,
                                `Mulakan Temu Duga (${totalRounds} Soalan)`,
                              )
                            : tr(language, '开始面试练习', 'Start Interview', 'Mulakan Temu Duga')}
                    </span>
                  </button>
                </div>
              </>
            )}
          </section>
        </div>

        {/* Right Column (Collapsed by Default, Opens When Clicked): Practice History & Completed Sessions */}
        {showHistory && (
          <aside className="order-first lg:order-last lg:col-span-4 min-w-0 w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {t.historyTitle}
                </h2>
                <span className="text-xs font-mono text-black dark:text-white tabular-nums shrink-0">
                  ({totalHistoryEntries})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="min-h-[32px] sm:min-h-[28px] shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-teal-600 text-xs font-medium text-black dark:text-white transition-colors"
              >
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{tr(language, '收起', 'Hide', 'Tutup')}</span>
              </button>
            </div>

            {totalHistoryEntries === 0 ? (
              <p className="text-[13px] sm:text-sm text-black dark:text-white leading-relaxed">
                {t.emptyHistory}
              </p>
            ) : (
              <div className="space-y-4 max-h-[440px] lg:max-h-none overflow-y-auto min-w-0 pr-0.5">
                {/* Completed Full Mock Interview Sessions */}
                {completedSessions.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                      {tr(language, '已完成的模拟面试', 'Completed Mock Interviews', 'Temu Duga Lengkap')}
                    </p>
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      {completedSessions.slice(0, 6).map((cs) => (
                        <button
                          key={cs.id}
                          type="button"
                          onClick={() => onOpenSession?.(cs.id)}
                          className="w-full text-left py-2.5 first:pt-0 last:pb-0 space-y-1 hover:opacity-85 transition-opacity block"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {cs.targetJobTitle}
                            </span>
                            <span className="font-mono font-bold text-teal-700 dark:text-teal-400 tabular-nums shrink-0">
                              {cs.report?.overallScore ?? 0}/100
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-medium">
                              <Award className="w-3 h-3" aria-hidden="true" />
                              {tr(language, '已完成', 'Completed', 'Selesai')}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {cs.settings.practiceMode === 'realistic'
                                ? tr(language, '真实模式', 'Realistic Mode', 'Mod Realistik')
                                : tr(language, '练习模式', 'Practice Mode', 'Mod Latihan')}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {cs.slots.length}{' '}
                              {tr(language, '题', 'questions', 'soalan')}
                            </span>
                            {cs.completedAt && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{formatDateTimeLabel(cs.completedAt, language)}</span>
                              </>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Individual Evaluated Question Records */}
                {history.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {tr(language, '单题评分记录', 'Question Records', 'Rekod Soalan')}
                    </p>
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      {history.slice(0, 8).map((item) => {
                        const itemWritten: InterviewPracticeStatus =
                          item.writtenStatus ?? (item.answer?.trim() ? 'completed' : 'not_started');
                        const itemSpeaking: InterviewPracticeStatus =
                          item.speakingStatus ?? 'not_started';

                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleOpenHistoryItemInFullscreen(item)}
                            className="w-full min-w-0 text-left py-2.5 sm:py-3 first:pt-0 last:pb-0 space-y-1.5 hover:opacity-85 transition-opacity block"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs text-black dark:text-white min-w-0">
                              <span className="font-medium min-w-0 break-words">
                                {t.categories[item.question.category]}
                                {item.question.role ? ` · ${item.question.role}` : ''}
                              </span>
                              <span className="font-mono text-[11px] sm:text-xs tabular-nums shrink-0">
                                {typeof item.evaluation.score === 'number'
                                  ? `${item.evaluation.score}/100 · `
                                  : ''}
                                {item.timestamp}
                              </span>
                            </div>
                            <p className="text-[13px] sm:text-sm font-medium text-slate-800 dark:text-slate-200 leading-snug break-words [overflow-wrap:anywhere] line-clamp-2">
                              {item.question.question}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] min-w-0">
                              <span
                                className={`max-w-full inline-flex items-center gap-1 px-1.5 py-0.5 rounded border ${statusBadgeClass(
                                  itemWritten,
                                )}`}
                              >
                                {itemWritten === 'completed' && (
                                  <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                )}
                                <span>
                                  {tr(language, '书面：', 'Written: ', 'Bertulis: ')}
                                  {statusText(itemWritten)}
                                </span>
                              </span>
                              <span
                                className={`max-w-full inline-flex items-center gap-1 px-1.5 py-0.5 rounded border ${statusBadgeClass(
                                  itemSpeaking,
                                )}`}
                              >
                                {itemSpeaking === 'completed' && (
                                  <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                )}
                                <span>
                                  {tr(language, '口语：', 'Speaking: ', 'Bertutur: ')}
                                  {statusText(itemSpeaking)}
                                </span>
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
