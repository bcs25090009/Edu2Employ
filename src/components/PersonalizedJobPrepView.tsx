import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  FileText,
  FileUp,
  HelpCircle,
  Info,
  ListChecks,
  Loader2,
  Mic,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { EMPTY_RESUME, tr } from '../i18n';
import {
  CareerSubTab,
  ChecklistTask,
  JobPrepAnalysis,
  JobPrepPlanItem,
  Language,
  ResumeData,
  SavedJobPrepProfile,
  WorkplaceSubTab,
} from '../types';
import {
  buildCareerNextStepPlan,
  RecommendationTarget,
} from '../utils/careerNextStep';
import { readMockInterviewSessions } from '../utils/interviewSessionStore';
import {
  hasJobDescriptionChanged,
  isGeneralGuidanceProfile,
  normalizeJobPrepAnalysis,
} from '../utils/jobPrepUtils';
import { SaveState } from '../utils/storage';
import {
  AiServiceHttpError,
  isStaticHostMissingApi,
  localizeAiErrorMessage,
  postJsonWithAiRetry,
  resolveApiUrl,
} from '../utils/streamAndSpeech';
import { CareerNextStepCard } from './CareerNextStepCard';
import { SaveStatusBadge } from './SaveStatusBadge';

interface PersonalizedJobPrepViewProps {
  language: Language;
  simpleLanguage: boolean;
  profile: SavedJobPrepProfile | null;
  saveState: SaveState;
  onSaveProfile: (next: SavedJobPrepProfile) => void;
  onDeleteProfile: () => void;
  onStartPersonalizedInterview: () => void;
  onAskPersonalizedCoach?: () => void;
  resume?: ResumeData;
  resumeCompleteness?: number;
  resumeExported?: boolean;
  interviewSessionsVersion?: number;
  reviewedInterviewIds?: string[];
  workplaceChecklist?: ChecklistTask[];
  hasStartedWorkplaceChecklist?: boolean;
  completedScenarioIds?: string[];
  skippedNextStepKeys?: string[];
  onSkipNextStep?: (skipKey: string) => void;
  onResetSkippedNextSteps?: () => void;
  onGoToCareer?: (subTab: CareerSubTab) => void;
  onGoToWorkplace?: (subTab: WorkplaceSubTab) => void;
  onOpenInterviewReport?: (sessionId: string) => void;
  onOpenResumePlatform?: () => void;
  onOpenInterviewPlatform?: () => void;
}

type InputMethod = 'paste' | 'upload';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

function linesToArray(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split('\n')) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function arrayToLines(items: string[] | undefined): string {
  return Array.isArray(items) ? items.join('\n') : '';
}

function dedupeList(items: string[], maxItems = 8): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.readAsDataURL(file);
  });
}

export function PersonalizedJobPrepView({
  language,
  simpleLanguage,
  profile,
  saveState,
  onSaveProfile,
  onDeleteProfile,
  onStartPersonalizedInterview,
  resume = EMPTY_RESUME,
  resumeCompleteness = 0,
  resumeExported = false,
  interviewSessionsVersion = 0,
  reviewedInterviewIds = [],
  workplaceChecklist = [],
  hasStartedWorkplaceChecklist = false,
  completedScenarioIds = [],
  skippedNextStepKeys = [],
  onSkipNextStep,
  onResetSkippedNextSteps,
  onGoToCareer,
  onGoToWorkplace,
  onOpenInterviewReport,
  onOpenResumePlatform,
  onOpenInterviewPlatform,
}: PersonalizedJobPrepViewProps) {
  // Input & draft state
  const [showInputForm, setShowInputForm] = useState<boolean>(() => !profile);
  const [inputMethod, setInputMethod] = useState<InputMethod>(() =>
    profile?.sourceType === 'file' ? 'upload' : 'paste',
  );
  const [draftTitle, setDraftTitle] = useState<string>(() => profile?.jobTitle ?? '');
  const [draftDescription, setDraftDescription] = useState<string>(
    () => profile?.rawDescription ?? '',
  );
  const [draftSourceType, setDraftSourceType] = useState<'paste' | 'file'>(
    () => profile?.sourceType ?? 'paste',
  );
  const [draftFileName, setDraftFileName] = useState<string>(
    () => profile?.sourceFileName ?? '',
  );

  // Loading & error states
  const [extractingFile, setExtractingFile] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extractSuccessNote, setExtractSuccessNote] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Expandable Details & Optional Editing (Hidden by default to keep results calm & simple)
  const [showMoreDetails, setShowMoreDetails] = useState(false);
  const [isEditingAnalysis, setIsEditingAnalysis] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editResponsibilities, setEditResponsibilities] = useState('');
  const [editTechnicalSkills, setEditTechnicalSkills] = useState('');
  const [editTools, setEditTools] = useState('');
  const [editSoftSkills, setEditSoftSkills] = useState('');
  const [editInterviewTopics, setEditInterviewTopics] = useState('');
  const [editQualifications, setEditQualifications] = useState('');
  const [editExpectations, setEditExpectations] = useState('');

  // Prep plan add-step & collapsible details
  const [newPlanStepText, setNewPlanStepText] = useState('');
  const [showRawJdPreview, setShowRawJdPreview] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // Sync form state cleanly if profile is removed externally
  useEffect(() => {
    if (!profile) {
      setShowInputForm(true);
      setIsEditingAnalysis(false);
      setShowMoreDetails(false);
      setConfirmDeleteOpen(false);
    }
  }, [profile]);

  const isGeneralMode = useMemo(() => isGeneralGuidanceProfile(profile), [profile]);

  const interviewSessions = useMemo(
    () => readMockInterviewSessions(),
    [interviewSessionsVersion, profile?.id],
  );

  const nextStepPlan = useMemo(
    () =>
      buildCareerNextStepPlan({
        language,
        jobPrepProfile: profile,
        resume,
        resumeCompleteness,
        resumeExported,
        interviewSessions,
        reviewedInterviewIds,
        workplaceChecklist,
        hasStartedWorkplaceChecklist,
        completedScenarioIds,
        skippedKeys: skippedNextStepKeys,
      }),
    [
      language,
      profile,
      resume,
      resumeCompleteness,
      resumeExported,
      interviewSessions,
      reviewedInterviewIds,
      workplaceChecklist,
      hasStartedWorkplaceChecklist,
      completedScenarioIds,
      skippedNextStepKeys,
    ],
  );

  const handleExecuteRecommendation = (target: RecommendationTarget) => {
    if (target.kind === 'focus_job_prep') {
      setShowInputForm(true);
      window.requestAnimationFrame(() => {
        const inputEl = document.getElementById('job-prep-title');
        inputEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        inputEl?.focus();
      });
      return;
    }
    if (target.kind === 'platform') {
      if (target.platform === 'resume') {
        onOpenResumePlatform?.();
      } else if (onOpenInterviewPlatform) {
        onOpenInterviewPlatform();
      } else {
        onStartPersonalizedInterview();
      }
      return;
    }
    if (target.kind === 'career') {
      onGoToCareer?.(target.subTab);
      return;
    }
    if (target.kind === 'open_interview_report') {
      if (onOpenInterviewReport) {
        onOpenInterviewReport(target.sessionId);
      } else if (onOpenInterviewPlatform) {
        onOpenInterviewPlatform();
      } else {
        onStartPersonalizedInterview();
      }
      return;
    }
    if (target.kind === 'workplace') {
      onGoToWorkplace?.(target.subTab);
    }
  };

  const completedPlanCount = useMemo(
    () => (profile ? profile.preparationPlan.filter((item) => item.completed).length : 0),
    [profile],
  );

  // Simplified summary cards shown by default
  const neededSkillsBullets = useMemo(() => {
    if (!profile) return [];
    return dedupeList(
      [
        ...profile.analysis.requiredTechnicalSkills,
        ...profile.analysis.toolsAndTechnologies,
        ...profile.analysis.requiredSoftSkills,
      ],
      6,
    );
  }, [profile]);

  const jobDutiesBullets = useMemo(() => {
    if (!profile) return [];
    return dedupeList(profile.analysis.jobResponsibilities, 5);
  }, [profile]);

  const interviewerAskBullets = useMemo(() => {
    if (!profile) return [];
    const savedTopics = Array.isArray(profile.analysis.likelyInterviewTopics)
      ? profile.analysis.likelyInterviewTopics
      : [];
    if (savedTopics.length > 0) {
      return dedupeList(savedTopics, 5);
    }
    // Graceful fallback for older saved profiles without likelyInterviewTopics
    const title = profile.jobTitle.trim() || 'this job';
    const derived: string[] = [];
    const firstSkill =
      profile.analysis.requiredTechnicalSkills[0] || profile.analysis.toolsAndTechnologies[0];
    const firstDuty = profile.analysis.jobResponsibilities[0];
    const firstSoft = profile.analysis.requiredSoftSkills[0];
    if (firstSkill) {
      derived.push(
        tr(
          language,
          `关于「${firstSkill}」的实际经验或基本了解`,
          `How you use or understand ${firstSkill}`,
          `Bagaimana anda menggunakan atau memahami ${firstSkill}`,
        ),
      );
    }
    if (firstDuty) {
      derived.push(
        tr(
          language,
          `你会如何完成这项日常工作：${firstDuty}`,
          `How you handle daily tasks like: ${firstDuty}`,
          `Bagaimana anda mengendalikan tugas seperti: ${firstDuty}`,
        ),
      );
    }
    if (firstSoft) {
      derived.push(
        tr(
          language,
          `你在「${firstSoft}」方面的一个小例子`,
          `An example showing ${firstSoft}`,
          `Contoh yang menunjukkan ${firstSoft}`,
        ),
      );
    }
    if (derived.length === 0) {
      derived.push(
        tr(
          language,
          `你为什么想做「${title}」这份工作`,
          `Why you are interested in working as a ${title}`,
          `Mengapa anda berminat bekerja sebagai ${title}`,
        ),
      );
    }
    return derived.slice(0, 4);
  }, [profile, language]);

  const notSpecifiedLabel = tr(
    language,
    '职位描述中未说明此项',
    'Not specified in the job description',
    'Tidak dinyatakan dalam huraian kerja',
  );

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setExtractSuccessNote(null);

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.docx') && !lower.endsWith('.txt')) {
      setError(
        tr(
          language,
          '不支持该文件格式。请选择 PDF、Word (.docx) 或 TXT 文件，或直接粘贴文字。',
          'Please choose a PDF, Word (.docx), or TXT file, or paste the text instead.',
          'Sila pilih fail PDF, Word (.docx), atau TXT, atau tampal teks.',
        ),
      );
      return;
    }

    if (file.size === 0) {
      setError(
        tr(
          language,
          '这个文件是空的，请选择有文字内容的文件。',
          'This file is empty. Please pick a file with text inside.',
          'Fail ini kosong. Sila pilih fail yang mempunyai teks.',
        ),
      );
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setError(
        tr(
          language,
          '文件超过 5 MB，请换一个小一点的文件或直接粘贴文字。',
          'This file is larger than 5 MB. Please choose a smaller file or paste the text.',
          'Fail melebihi 5 MB. Sila pilih fail lebih kecil atau tampal teks.',
        ),
      );
      return;
    }

    setExtractingFile(true);
    try {
      const fileBase64 = await readFileAsBase64(file);
      const response = await fetch(resolveApiUrl('/api/job-prep/extract'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          fileBase64,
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
      const payload = (await response.json().catch(() => ({}))) as {
        text?: string;
        charCount?: number;
        error?: string;
      };
      if (!response.ok || !payload.text) {
        throw new Error(
          payload.error ||
            tr(
              language,
              '无法读取该文件中的文字。你可以改用“粘贴职位描述”。',
              'Could not read text from this file. Please try pasting the job description.',
              'Tidak dapat membaca teks daripada fail ini. Sila cuba tampal teks.',
            ),
        );
      }

      setDraftDescription(payload.text);
      setDraftSourceType('file');
      setDraftFileName(file.name);
      setExtractSuccessNote(
        tr(
          language,
          `已读取「${file.name}」。请点击下方“开始分析职位”。`,
          `Loaded "${file.name}". Click "Analyze My Job" when you are ready.`,
          `"${file.name}" dimuatkan. Tekan "Analisis Kerja Saya" apabila bersedia.`,
        ),
      );
    } catch (err) {
      setError(
        localizeAiErrorMessage(
          err,
          language,
          tr(
            language,
            '读取文件失败，请重试或改用粘贴方式。',
            'Could not read this file. Please try again or paste the text.',
            'Gagal membaca fail ini. Sila cuba lagi atau tampal teks.',
          ),
        ),
      );
    } finally {
      setExtractingFile(false);
    }
  };

  const handleAnalyze = async () => {
    if (analyzing || extractingFile) return;
    setError(null);

    const trimmedTitle = draftTitle.trim();
    const trimmedDesc = draftDescription.trim();

    if (trimmedTitle.length < 2) {
      setError(
        tr(
          language,
          '请先在第一步输入你想申请的职位名称（例如：Barista、Admin Assistant、Software Developer）。',
          'Please enter the job you want in Step 1 (for example: Barista, Admin Assistant, Software Developer).',
          'Sila masukkan jawatan yang anda mahukan di Langkah 1 (cth. Barista, Admin Assistant, Software Developer).',
        ),
      );
      return;
    }

    if (trimmedDesc.length > 0 && trimmedDesc.length < 20) {
      setError(
        tr(
          language,
          '你填写的职位描述太短了。请粘贴完整内容，或清空它直接按职位名称分析。',
          'Your job description is very short. Please paste more details, or clear it to continue with just your job title.',
          'Huraian kerja terlalu pendek. Sila tampal lebih banyak maklumat atau kosongkannya untuk teruskan dengan nama jawatan sahaja.',
        ),
      );
      return;
    }

    // Reuse existing analysis if neither title nor JD changed
    if (profile && !hasJobDescriptionChanged(profile, trimmedTitle, profile.companyName, trimmedDesc)) {
      setShowInputForm(false);
      setShowMoreDetails(false);
      setIsEditingAnalysis(false);
      return;
    }

    setAnalyzing(true);
    try {
      const payload = await postJsonWithAiRetry<{
        inferredJobTitle?: string;
        isGeneralGuidance?: boolean;
        analysis?: Partial<JobPrepAnalysis>;
        preparationPlan?: string[];
      }>(
        '/api/job-prep/analyze',
        {
          jobTitle: trimmedTitle,
          jobDescription: trimmedDesc,
          language,
          simpleLanguage,
        },
        {
          fallbackError: tr(
            language,
            '暂时无法完成分析，你的内容仍已保留，请重试。',
            'Could not analyze right now. Your text is saved — please try again.',
            'Tidak dapat menganalisis sekarang. Teks anda masih disimpan — sila cuba lagi.',
          ),
        },
      );

      if (!payload.analysis) {
        throw new Error(
          tr(
            language,
            '暂时无法完成分析，你的内容仍已保留，请重试。',
            'Could not analyze right now. Your text is saved — please try again.',
            'Tidak dapat menganalisis sekarang. Teks anda masih disimpan — sila cuba lagi.',
          ),
        );
      }

      const resolvedTitle = trimmedTitle || payload.inferredJobTitle?.trim() || 'Target Job';
      const normalizedAnalysis = normalizeJobPrepAnalysis(payload.analysis);
      const planStrings = Array.isArray(payload.preparationPlan)
        ? payload.preparationPlan.map((s) => String(s).trim()).filter(Boolean).slice(0, 8)
        : [];

      const nowIso = new Date().toISOString();
      const isGeneral = Boolean(payload.isGeneralGuidance || trimmedDesc.length === 0);
      const nextProfile: SavedJobPrepProfile = {
        id: profile?.id || `jobprep-${Date.now()}`,
        jobTitle: resolvedTitle,
        companyName: '',
        rawDescription: trimmedDesc,
        sourceType: trimmedDesc.length > 0 ? draftSourceType : 'paste',
        sourceFileName:
          trimmedDesc.length > 0 && draftSourceType === 'file' ? draftFileName || undefined : undefined,
        isGeneralGuidance: isGeneral,
        analyzedAt: nowIso,
        updatedAt: nowIso,
        analysis: normalizedAnalysis,
        preparationPlan: planStrings.map((text, idx) => ({
          id: `prep-${Date.now()}-${idx}`,
          text,
          completed: false,
        })),
      };

      setDraftTitle(resolvedTitle);
      onSaveProfile(nextProfile);
      setShowInputForm(false);
      setShowMoreDetails(false);
      setIsEditingAnalysis(false);
      setExtractSuccessNote(null);
      setConfirmDeleteOpen(false);
    } catch (err) {
      setError(
        localizeAiErrorMessage(
          err,
          language,
          tr(
            language,
            '分析失败，请重试。',
            'Analysis failed. Please try again.',
            'Analisis gagal. Sila cuba lagi.',
          ),
        ),
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const openEditAnalysis = () => {
    if (!profile) return;
    setEditTitle(profile.jobTitle);
    setEditResponsibilities(arrayToLines(profile.analysis.jobResponsibilities));
    setEditTechnicalSkills(arrayToLines(profile.analysis.requiredTechnicalSkills));
    setEditTools(arrayToLines(profile.analysis.toolsAndTechnologies));
    setEditSoftSkills(arrayToLines(profile.analysis.requiredSoftSkills));
    setEditInterviewTopics(arrayToLines(profile.analysis.likelyInterviewTopics));
    setEditQualifications(arrayToLines(profile.analysis.qualifications));
    setEditExpectations(arrayToLines(profile.analysis.employerExpectations));
    setShowMoreDetails(true);
    setIsEditingAnalysis(true);
  };

  const handleSaveAnalysisEdits = () => {
    if (!profile) return;
    const updated: SavedJobPrepProfile = {
      ...profile,
      jobTitle: editTitle.trim() || profile.jobTitle,
      updatedAt: new Date().toISOString(),
      analysis: {
        ...profile.analysis,
        jobResponsibilities: linesToArray(editResponsibilities),
        requiredTechnicalSkills: linesToArray(editTechnicalSkills),
        toolsAndTechnologies: linesToArray(editTools),
        requiredSoftSkills: linesToArray(editSoftSkills),
        likelyInterviewTopics: linesToArray(editInterviewTopics),
        qualifications: linesToArray(editQualifications),
        employerExpectations: linesToArray(editExpectations),
      },
    };
    setDraftTitle(updated.jobTitle);
    onSaveProfile(updated);
    setIsEditingAnalysis(false);
  };

  const handleTogglePlanItem = (itemId: string) => {
    if (!profile) return;
    const nextPlan: JobPrepPlanItem[] = profile.preparationPlan.map((item) =>
      item.id === itemId ? { ...item, completed: !item.completed } : item,
    );
    onSaveProfile({
      ...profile,
      updatedAt: new Date().toISOString(),
      preparationPlan: nextPlan,
    });
  };

  const handleAddPlanStep = () => {
    if (!profile) return;
    const trimmed = newPlanStepText.trim();
    if (!trimmed) return;
    const nextPlan: JobPrepPlanItem[] = [
      ...profile.preparationPlan,
      { id: `prep-${Date.now()}`, text: trimmed, completed: false },
    ];
    onSaveProfile({
      ...profile,
      updatedAt: new Date().toISOString(),
      preparationPlan: nextPlan,
    });
    setNewPlanStepText('');
  };

  const handleDeletePlanStep = (itemId: string) => {
    if (!profile) return;
    const nextPlan = profile.preparationPlan.filter((item) => item.id !== itemId);
    onSaveProfile({
      ...profile,
      updatedAt: new Date().toISOString(),
      preparationPlan: nextPlan,
    });
  };

  const handleResetPlanCheckmarks = () => {
    if (!profile) return;
    onSaveProfile({
      ...profile,
      updatedAt: new Date().toISOString(),
      preparationPlan: profile.preparationPlan.map((item) => ({ ...item, completed: false })),
    });
  };

  const handleOpenReplaceForm = () => {
    if (profile) {
      setDraftTitle(profile.jobTitle);
      setDraftDescription(profile.rawDescription);
      setDraftSourceType(profile.sourceType);
      setDraftFileName(profile.sourceFileName ?? '');
      setInputMethod(profile.sourceType === 'file' ? 'upload' : 'paste');
    }
    setError(null);
    setExtractSuccessNote(null);
    setIsEditingAnalysis(false);
    setShowMoreDetails(false);
    setShowInputForm(true);
  };

  const handleConfirmDeleteProfile = () => {
    setDraftTitle('');
    setDraftDescription('');
    setDraftSourceType('paste');
    setDraftFileName('');
    setError(null);
    setExtractSuccessNote(null);
    setConfirmDeleteOpen(false);
    onDeleteProfile();
  };

  const detailEditCategories = profile
    ? [
        {
          id: 'skills',
          label: tr(language, '专业技能', 'Job Skills', 'Kemahiran Kerja'),
          items: profile.analysis.requiredTechnicalSkills,
          editValue: editTechnicalSkills,
          onEditChange: setEditTechnicalSkills,
        },
        {
          id: 'tools',
          label: tr(language, '常用工具', 'Tools & Software', 'Alatan & Perisian'),
          items: profile.analysis.toolsAndTechnologies,
          editValue: editTools,
          onEditChange: setEditTools,
        },
        {
          id: 'soft',
          label: tr(language, '沟通与团队能力', 'People & Teamwork Skills', 'Kemahiran Insaniah'),
          items: profile.analysis.requiredSoftSkills,
          editValue: editSoftSkills,
          onEditChange: setEditSoftSkills,
        },
        {
          id: 'responsibilities',
          label: tr(language, '工作内容', 'Daily Tasks', 'Tugas Harian'),
          items: profile.analysis.jobResponsibilities,
          editValue: editResponsibilities,
          onEditChange: setEditResponsibilities,
        },
        {
          id: 'interviewTopics',
          label: tr(language, '常见面试题方向', 'Interview Topics', 'Topik Temu Duga'),
          items: profile.analysis.likelyInterviewTopics ?? [],
          editValue: editInterviewTopics,
          onEditChange: setEditInterviewTopics,
        },
        {
          id: 'qualifications',
          label: tr(language, '学历或证书要求', 'Qualifications', 'Kelayakan'),
          items: profile.analysis.qualifications,
          editValue: editQualifications,
          onEditChange: setEditQualifications,
        },
        {
          id: 'expectations',
          label: tr(language, '雇主看重的表现', 'Employer Expectations', 'Jangkaan Majikan'),
          items: profile.analysis.employerExpectations,
          editValue: editExpectations,
          onEditChange: setEditExpectations,
        },
      ]
    : [];

  const activeProgressItems = nextStepPlan.steps.filter((s) => s.status !== 'not_started');

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Area 1: Page Heading & Compact Progress */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
              {tr(language, '个性化求职准备', 'Personalized Job Preparation', 'Persediaan Kerja Peribadi')}
            </h1>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {tr(
                language,
                '让我们一起为你准备目标职位。',
                "Let's prepare you for your target job.",
                'Mari bersedia untuk jawatan sasaran anda.',
              )}
            </p>
          </div>

          {profile && (
            <div className="shrink-0">
              <SaveStatusBadge language={language} state={saveState} showBrowserHint />
            </div>
          )}
        </div>

        {/* Compact Progress Indicator shown on the Job Preparation Form */}
        {showInputForm && (
          <div
            aria-label={tr(language, '你的准备进度', 'Your Preparation Progress', 'Kemajuan Persediaan Anda')}
            className="w-full min-w-0 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3.5 py-3 sm:px-4 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {tr(language, '你的准备进度', 'Your Preparation Progress', 'Kemajuan Persediaan Anda')}
                </span>
                <span aria-hidden="true" className="text-slate-400">
                  ·
                </span>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                  {tr(
                    language,
                    `已完成 ${nextStepPlan.completedCount} / ${nextStepPlan.totalCount} 项`,
                    `${nextStepPlan.completedCount} of ${nextStepPlan.totalCount} completed`,
                    `${nextStepPlan.completedCount} daripada ${nextStepPlan.totalCount} selesai`,
                  )}
                </span>
              </div>

              {onGoToCareer && (
                <button
                  type="button"
                  onClick={() => onGoToCareer('progress')}
                  className="min-h-[32px] inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline focus-visible:outline-2 focus-visible:outline-teal-600 rounded"
                >
                  <span>{tr(language, '查看详细进度', 'Open My Progress', 'Lihat Kemajuan Saya')}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
              {nextStepPlan.steps.map((step) => (
                <div
                  key={step.id}
                  className={`h-1.5 rounded-full transition-colors ${
                    step.status === 'completed'
                      ? 'bg-emerald-600 dark:bg-emerald-500'
                      : step.status === 'in_progress'
                        ? 'bg-amber-500 dark:bg-amber-400'
                        : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                />
              ))}
            </div>

            {activeProgressItems.length > 0 && (
              <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 leading-snug break-words">
                {activeProgressItems
                  .map((step) => {
                    const shortName =
                      step.id === 'job_profile'
                        ? tr(language, '目标职位', 'Job Profile', 'Profil Jawatan')
                        : step.id === 'resume'
                          ? tr(language, '简历', 'Resume', 'Resume')
                          : step.id === 'interview'
                            ? tr(language, '模拟面试', 'Mock Interview', 'Temu Duga')
                            : tr(language, '职场支持', 'Workplace Support', 'Sokongan Kerja');
                    return `${shortName}: ${step.statusLabel}`;
                  })
                  .join(' · ')}
              </p>
            )}
          </div>
        )}
      </section>

      {/* SIMPLE 3-STEP JOB PREPARATION FORM (Main Focus) */}
      {showInputForm && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-5">
          {profile && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowInputForm(false);
                  setError(null);
                  setExtractSuccessNote(null);
                }}
                className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{tr(language, '取消', 'Cancel', 'Batal')}</span>
              </button>
            </div>
          )}

          {/* Area 2: Step 1 — What job do you want? */}
          <div className="space-y-2 pb-5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              {tr(
                language,
                '第 1 步 — 你想申请什么工作？',
                'Step 1 — What job do you want?',
                'Langkah 1 — Apakah kerja yang anda mahukan?',
              )}
            </h2>
            <div className="space-y-1.5">
              <label
                htmlFor="job-prep-title"
                className="block text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200"
              >
                {tr(language, '目标职位名称', 'Target Job Title', 'Nama Jawatan Sasaran')}
              </label>
              <input
                id="job-prep-title"
                type="text"
                value={draftTitle}
                onChange={(e) => {
                  if (error) setError(null);
                  setDraftTitle(e.target.value);
                }}
                placeholder={tr(
                  language,
                  '例如：Barista, Admin Assistant, Software Developer',
                  'e.g. Barista, Admin Assistant, Software Developer',
                  'cth. Barista, Admin Assistant, Software Developer',
                )}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm sm:text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
              />
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-snug">
                {tr(
                  language,
                  '输入你想准备求职的职位名称。',
                  'Enter the job you want to prepare for.',
                  'Masukkan jawatan yang ingin anda sediakan.',
                )}
              </p>
            </div>
          </div>

          {/* Area 3: Step 2 — Optional Job Description & Step 3 — Analyze My Job */}
          <div className="space-y-3 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-1">
              <div className="flex flex-wrap items-baseline gap-2">
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                  {tr(
                    language,
                    '第 2 步 — 你有职位描述吗？',
                    'Step 2 — Do you have a Job Description?',
                    'Langkah 2 — Adakah anda mempunyai Huraian Kerja?',
                  )}
                </h2>
                <span className="text-xs font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-400">
                  {tr(language, '选填', 'OPTIONAL', 'PILIHAN')}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {tr(
                  language,
                  '添加职位描述可以让我们提供更有针对性的建议；如果没有，可以直接跳过这一步。',
                  'Adding a job description helps us provide more specific guidance. You can skip this if you do not have one.',
                  'Menambah huraian kerja membantu kami memberi panduan lebih khusus. Anda boleh langkau langkah ini jika tiada.',
                )}
              </p>
            </div>

            {/* Two Simple Options: Paste OR Upload */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap sm:inline-flex w-full sm:w-auto max-w-full rounded-lg bg-slate-100 dark:bg-slate-800 p-1 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setInputMethod('paste');
                    setError(null);
                  }}
                  className={`flex-1 sm:flex-initial justify-center min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors ${
                    inputMethod === 'paste'
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr(language, '粘贴职位描述', 'Paste Job Description', 'Tampal Huraian Kerja')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInputMethod('upload');
                    setError(null);
                  }}
                  className={`flex-1 sm:flex-initial justify-center min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors ${
                    inputMethod === 'upload'
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <FileUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr(language, '上传文件', 'Upload Job Description', 'Muat Naik Fail')}</span>
                </button>
              </div>

              {draftDescription.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftDescription('');
                    setDraftFileName('');
                    setDraftSourceType('paste');
                    setExtractSuccessNote(null);
                    setError(null);
                  }}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  {tr(language, '清空文本', 'Clear Text', 'Kosongkan Teks')}
                </button>
              )}
            </div>

            {inputMethod === 'upload' && (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-3.5 sm:p-4 space-y-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                  onChange={handleFileChange}
                  className="sr-only"
                  id="job-prep-file-upload"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {tr(
                        language,
                        '选择 PDF、Word (.docx) 或 TXT 文件',
                        'Choose a PDF, Word (.docx), or TXT file',
                        'Pilih fail PDF, Word (.docx), atau TXT',
                      )}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {tr(language, '最大 5 MB。', 'Max size 5 MB.', 'Saiz maksimum 5 MB.')}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={extractingFile || analyzing}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-teal-600/50 bg-white dark:bg-slate-900 hover:bg-teal-50 dark:hover:bg-teal-950/50 text-xs sm:text-sm font-semibold text-teal-800 dark:text-teal-300 transition-colors disabled:opacity-60"
                  >
                    {extractingFile ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <FileUp className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>
                      {extractingFile
                        ? tr(language, '读取中...', 'Reading...', 'Membaca...')
                        : tr(language, '选择文件', 'Choose File', 'Pilih Fail')}
                    </span>
                  </button>
                </div>

                {draftFileName && draftSourceType === 'file' && (
                  <p className="text-xs font-medium text-teal-700 dark:text-teal-400 break-words">
                    {tr(language, '已选择文件：', 'File: ', 'Fail: ')}
                    {draftFileName}
                  </p>
                )}

                {extractSuccessNote && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/35 text-xs text-emerald-800 dark:text-emerald-200">
                    {extractSuccessNote}
                  </div>
                )}
              </div>
            )}

            {(inputMethod === 'paste' || draftDescription.trim().length > 0) && (
              <textarea
                id="job-prep-description"
                rows={5}
                value={draftDescription}
                onChange={(e) => {
                  if (error) setError(null);
                  setDraftDescription(e.target.value);
                  if (draftSourceType !== 'paste' && !extractSuccessNote) {
                    setDraftSourceType('paste');
                  }
                }}
                placeholder={tr(
                  language,
                  '（可选）把招聘广告内容粘贴在这里...',
                  '(Optional) Paste the job description here, or leave this empty...',
                  '(Pilihan) Tampal huraian kerja di sini, atau biarkan kosong...',
                )}
                className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 leading-relaxed focus:outline-none focus:border-teal-600"
              />
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs sm:text-sm text-red-700 dark:text-red-300 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Step 3 — Analyze My Job */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {tr(language, '第 3 步 — 分析目标职位', 'Step 3 — Analyze My Job', 'Langkah 3 — Analisis Kerja Saya')}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-snug">
                {draftDescription.trim().length === 0
                  ? tr(
                      language,
                      '未填职位描述时，将按职位名称为你准备通用建议。',
                      'Without a job description, we will prepare general guidance for your job title.',
                      'Tanpa huraian kerja, kami akan sediakan panduan umum untuk jawatan anda.',
                    )
                  : tr(
                      language,
                      '我们将整理出所需技能、工作内容和面试准备要点。',
                      'We will organize key skills, daily tasks, and interview topics.',
                      'Kami akan susun kemahiran utama, tugas harian, dan topik temu duga.',
                    )}
              </p>
            </div>

            <button
              type="button"
              onClick={handleAnalyze}
              disabled={analyzing || extractingFile}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition-colors disabled:opacity-60 shrink-0"
            >
              {analyzing ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {analyzing
                  ? tr(language, '正在准备中...', 'Preparing Your Guide...', 'Menyediakan Panduan...')
                  : tr(language, '分析我的目标职位', 'Analyze My Job', 'Analisis Kerja Saya')}
              </span>
            </button>
          </div>

          {!profile && (onOpenResumePlatform || onOpenInterviewPlatform) && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {tr(
                  language,
                  '也可以直接打开独立练习平台：',
                  'Or open a standalone tool directly:',
                  'Atau buka platform kendiri secara terus:',
                )}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {onOpenResumePlatform && (
                  <button
                    type="button"
                    onClick={onOpenResumePlatform}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-teal-600 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                    <span>{tr(language, '打开简历制作平台', 'Open Resume Builder', 'Buka Pembina Resume')}</span>
                  </button>
                )}
                {onOpenInterviewPlatform && (
                  <button
                    type="button"
                    onClick={onOpenInterviewPlatform}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-teal-600 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
                  >
                    <Mic className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                    <span>{tr(language, '打开模拟面试平台', 'Open Mock Interview', 'Buka Temu Duga Olok-olok')}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* SIMPLIFIED ANALYSIS RESULTS & AUTOMATIC INTEGRATION ACTIONS */}
      {profile && !showInputForm && (
        <div className="space-y-5">
          {/* Active Target Job Card */}
          <section className="bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800/80 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
                    <Briefcase className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{tr(language, '我的目标工作', 'Target Job', 'Jawatan Sasaran')}</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                      isGeneralMode
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                        : 'bg-teal-50 dark:bg-teal-950/50 border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200'
                    }`}
                  >
                    {isGeneralMode
                      ? tr(language, '通用参考指南（未附职位描述）', 'General Guide (No Job Description)', 'Panduan Umum (Tiada Huraian Kerja)')
                      : tr(language, '已根据你的职位描述整理', 'Based on Your Job Description', 'Berdasarkan Huraian Kerja Anda')}
                  </span>
                </div>

                <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 break-words">
                  {profile.jobTitle}
                </h2>

                {isGeneralMode ? (
                  <p className="text-xs sm:text-sm text-black dark:text-white leading-relaxed flex items-start gap-1.5">
                    <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      {tr(
                        language,
                        `这是针对「${profile.jobTitle}」的一般求职参考，并非来自具体公司的招聘要求。如果你之后拿到了招聘描述，可以随时点击“更换工作”。`,
                        `This is general advice for a ${profile.jobTitle}. It is not from a specific job ad, so actual company requirements may differ.`,
                        `Ini adalah panduan umum untuk ${profile.jobTitle}, bukan daripada iklan kerja rasmi.`,
                      )}
                    </span>
                  </p>
                ) : (
                  profile.sourceFileName && (
                    <p className="text-xs text-black dark:text-white">
                      {tr(language, '文件：', 'File: ', 'Fail: ')}
                      {profile.sourceFileName}
                    </p>
                  )
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenReplaceForm}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{tr(language, '更换工作 / 添加JD', 'Change Job', 'Tukar Kerja')}</span>
                </button>

                {!confirmDeleteOpen ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-red-500 hover:text-red-600 dark:hover:text-red-400 text-xs font-medium text-black dark:text-white transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{tr(language, '删除', 'Remove', 'Padam')}</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5 p-1 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40">
                    <button
                      type="button"
                      onClick={handleConfirmDeleteProfile}
                      className="min-h-[28px] px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                    >
                      {tr(language, '确认删除', 'Confirm', 'Sahkan')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen(false)}
                      className="min-h-[28px] px-2 py-1 rounded text-xs font-medium text-black dark:text-white"
                    >
                      {tr(language, '取消', 'Cancel', 'Batal')}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Integrated Next Steps: Resume Builder + Mock Interview */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
              {onOpenResumePlatform && (
                <button
                  type="button"
                  onClick={onOpenResumePlatform}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold transition-colors"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr(language, '简历制作', 'Resume Builder', 'Pembina Resume')}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenInterviewPlatform || onStartPersonalizedInterview}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold transition-colors"
              >
                <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{tr(language, '模拟面试', 'Mock Interview', 'Temu Duga Olok-olok')}</span>
              </button>
            </div>
          </section>

          {/* Personalized Next Step Section (Placed below the saved Job Profile card) */}
          <CareerNextStepCard
            language={language}
            plan={nextStepPlan}
            onExecuteRecommendation={handleExecuteRecommendation}
            onSkipRecommendation={(key) => onSkipNextStep?.(key)}
            onResetSkipped={() => onResetSkippedNextSteps?.()}
          />

          {/* SIMPLIFIED 3-SECTION SUMMARY (Shown by Default) */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. What skills are needed? */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {tr(language, '需要哪些技能？', 'What skills are needed?', 'Apakah kemahiran yang diperlukan?')}
              </h3>
              {neededSkillsBullets.length > 0 ? (
                <ul className="space-y-1.5 text-xs sm:text-sm text-black dark:text-white leading-relaxed">
                  {neededSkillsBullets.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-1"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-black dark:text-white italic">{notSpecifiedLabel}</p>
              )}
            </div>

            {/* 2. What will I do in this job? */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {tr(language, '工作中要做什么？', 'What will I do in this job?', 'Apakah tugas dalam kerja ini?')}
              </h3>
              {jobDutiesBullets.length > 0 ? (
                <ul className="space-y-1.5 text-xs sm:text-sm text-black dark:text-white leading-relaxed">
                  {jobDutiesBullets.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-1"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-black dark:text-white italic">{notSpecifiedLabel}</p>
              )}
            </div>

            {/* 3. What might the interviewer ask? */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
                <span>
                  {tr(language, '面试官可能会问什么？', 'What might the interviewer ask?', 'Apakah yang mungkin ditanya penemuduga?')}
                </span>
              </h3>
              <ul className="space-y-1.5 text-xs sm:text-sm text-black dark:text-white leading-relaxed">
                {interviewerAskBullets.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-teal-700 dark:text-teal-400 font-bold shrink-0">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Preparation Plan (Simple Checklist) */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <ListChecks className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                    {tr(language, '求职准备清单', 'Preparation Plan', 'Pelan Persediaan')}
                  </h3>
                </div>
                <p className="text-xs text-black dark:text-white">
                  {tr(
                    language,
                    '做完一项就打勾。按自己的节奏慢慢准备。',
                    'Tick each step when you finish. Take your time.',
                    'Tandakan setiap langkah apabila selesai.',
                  )}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="text-xs font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                  {tr(
                    language,
                    `${completedPlanCount} / ${profile.preparationPlan.length}`,
                    `${completedPlanCount} of ${profile.preparationPlan.length} done`,
                    `${completedPlanCount} daripada ${profile.preparationPlan.length} selesai`,
                  )}
                </span>
                {completedPlanCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetPlanCheckmarks}
                    className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-black dark:text-white hover:border-teal-600"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>{tr(language, '重置', 'Reset', 'Set Semula')}</span>
                  </button>
                )}
              </div>
            </div>

            {profile.preparationPlan.length > 0 ? (
              <div className="space-y-2">
                {profile.preparationPlan.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`flex items-start justify-between gap-3 rounded-xl border p-3 transition-colors ${
                      item.completed
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900'
                        : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleTogglePlanItem(item.id)}
                      aria-pressed={item.completed}
                      className="flex-1 flex items-start gap-3 text-left min-w-0 focus-visible:outline-2 focus-visible:outline-teal-600 rounded"
                    >
                      <span
                        className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          item.completed
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {item.completed && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                      </span>
                      <span
                        className={`text-xs sm:text-sm leading-relaxed ${
                          item.completed
                            ? 'line-through text-black/70 dark:text-white/70'
                            : 'font-medium text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {idx + 1}. {item.text}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeletePlanStep(item.id)}
                      aria-label={tr(language, '移除此步骤', 'Remove step', 'Padam langkah')}
                      className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-black dark:text-white">
                {tr(
                  language,
                  '你可以在下方添加自己的准备步骤。',
                  'Add your own step below.',
                  'Tambah langkah anda di bawah.',
                )}
              </p>
            )}

            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={newPlanStepText}
                onChange={(e) => setNewPlanStepText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddPlanStep();
                  }
                }}
                placeholder={tr(
                  language,
                  '添加一条自己的准备事项...',
                  'Add your own step...',
                  'Tambah langkah anda sendiri...',
                )}
                className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
              />
              <button
                type="button"
                onClick={handleAddPlanStep}
                disabled={!newPlanStepText.trim()}
                className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-xs font-semibold text-teal-700 dark:text-teal-400 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{tr(language, '添加', 'Add', 'Tambah')}</span>
              </button>
            </div>
          </section>

          {/* EXPANDABLE MORE DETAILS & EDIT (Collapsed by Default) */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
            <button
              type="button"
              onClick={() => setShowMoreDetails((v) => !v)}
              aria-expanded={showMoreDetails}
              className="w-full flex items-center justify-between gap-2 text-left text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              <span className="inline-flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
                <span>
                  {showMoreDetails
                    ? tr(language, '收起详细资料与编辑', 'Hide More Details & Edit', 'Tutup Maklumat Lanjut')
                    : tr(language, '查看详细资料或编辑内容（可选）', 'Show More Details & Edit (Optional)', 'Lihat Maklumat Lanjut & Edit (Pilihan)')}
                </span>
              </span>
              {showMoreDetails ? (
                <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
              )}
            </button>

            {showMoreDetails && (
              <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-black dark:text-white">
                    {tr(
                      language,
                      '你可以查看更细的分类，或手动修改并同步到模拟面试与 AI 教练。',
                      'View extra categories or edit any item. Saved changes update Mock Interview and AI Job Coach.',
                      'Lihat kategori tambahan atau edit mana-mana perkara.',
                    )}
                  </p>
                  {!isEditingAnalysis ? (
                    <button
                      type="button"
                      onClick={openEditAnalysis}
                      className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-teal-600/50 bg-teal-50/50 dark:bg-teal-950/40 text-xs font-semibold text-teal-800 dark:text-teal-300"
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{tr(language, '编辑内容', 'Edit Details', 'Edit Butiran')}</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsEditingAnalysis(false)}
                        className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-black dark:text-white"
                      >
                        {tr(language, '取消', 'Cancel', 'Batal')}
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveAnalysisEdits}
                        className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                      >
                        <Save className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{tr(language, '保存修改', 'Save Changes', 'Simpan')}</span>
                      </button>
                    </div>
                  )}
                </div>

                {isEditingAnalysis && (
                  <div className="space-y-1">
                    <label
                      htmlFor="edit-analyzed-title"
                      className="block text-xs font-semibold text-slate-900 dark:text-slate-100"
                    >
                      {tr(language, '职位名称', 'Job Title', 'Nama Jawatan')}
                    </label>
                    <input
                      id="edit-analyzed-title"
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full sm:max-w-md min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {detailEditCategories.map((cat) => (
                    <div
                      key={cat.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3.5 space-y-2"
                    >
                      <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {cat.label}
                      </h4>
                      {isEditingAnalysis ? (
                        <textarea
                          rows={3}
                          value={cat.editValue}
                          onChange={(e) => cat.onEditChange(e.target.value)}
                          placeholder={tr(language, '每行一条...', 'One item per line...', 'Satu item setiap baris...')}
                          className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                        />
                      ) : cat.items.length > 0 ? (
                        <ul className="list-disc pl-4 space-y-1 text-xs text-black dark:text-white">
                          {cat.items.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-black/70 dark:text-white/70 italic">
                          {notSpecifiedLabel}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {profile.analysis.technicalTermsExplained.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {tr(language, '专业词汇简单解释', 'Simple Word Meanings', 'Maksud Istilah Ringkas')}
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {profile.analysis.technicalTermsExplained.map((entry, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-0.5"
                        >
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {entry.term}
                          </p>
                          <p className="text-xs text-black dark:text-white leading-relaxed">
                            {entry.meaning}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {profile.rawDescription.trim().length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setShowRawJdPreview((v) => !v)}
                      aria-expanded={showRawJdPreview}
                      className="w-full flex items-center justify-between gap-2 py-1 text-left text-xs font-medium text-black dark:text-white"
                    >
                      <span>
                        {tr(language, '查看已保存的职位描述原文', 'View Saved Job Description Text', 'Lihat Teks Huraian Kerja')}
                      </span>
                      {showRawJdPreview ? (
                        <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                    </button>

                    {showRawJdPreview && (
                      <div className="mt-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-black dark:text-white whitespace-pre-wrap leading-relaxed max-h-56 overflow-y-auto">
                        {profile.rawDescription}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
