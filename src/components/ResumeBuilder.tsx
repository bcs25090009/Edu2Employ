import { CompositionEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileCheck2,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  EMPTY_RESUME,
  LANGUAGE_GRADES,
  LANGUAGE_OPTIONS,
  MALAYSIA_CITIES,
  RESUME_COLORS,
  RESUME_TEMPLATES,
  tr,
  UI_COPY,
  WORK_MODES,
  WORK_STYLE_PRESETS,
} from '../i18n';
import {
  extractJobPrepResumeSuggestions,
  inferIndustryFromJobTitle,
  resolveResumeRoleProfile,
  RESUME_INDUSTRIES,
} from '../data/resumeIndustries';
import { isValidJobPrepProfile, toCompactJobPrepContext } from '../utils/jobPrepUtils';
import {
  ExperienceItem,
  ITRoleId,
  Language,
  LanguageSkillItem,
  ResumeAssistMode,
  ResumeAssistResult,
  ResumeColorId,
  ResumeData,
  ResumeIndustryId,
  ResumeStepId,
  ResumeTemplateId,
  SavedJobPrepProfile,
} from '../types';
import { formatMonthYearDisplay, MonthYearPicker } from './MonthYearPicker';
import { ResumePreviewSheet } from './ResumePreviewSheet';
import { SaveStatusBadge } from './SaveStatusBadge';
import { downloadResumePdf } from '../utils/resumePdf';
import { SaveState } from '../utils/storage';
import { localizeAiErrorMessage, postJsonWithAiRetry } from '../utils/streamAndSpeech';
import {
  addMultipleSkillsToResumeFields,
  addSkillToResumeFields,
  buildRecommendedSkillPools,
  getSelectedSkillItems,
  isSkillSelected,
  removeSkillFromResumeFields,
  SkillCategory,
  toggleSkillInResumeFields,
} from '../utils/resumeSkills';

interface ResumeBuilderProps {
  language: Language;
  resume: ResumeData;
  onChangeResume: (next: ResumeData) => void;
  targetRole: ITRoleId;
  jobPrepProfile?: SavedJobPrepProfile | null;
  step: ResumeStepId;
  onChangeStep: (nextStep: ResumeStepId) => void;
  resumePromptStep: ResumeStepId | null;
  onAcceptResumeJump: () => void;
  onDismissResumeJump: () => void;
  onExportComplete?: () => void;
  onExitToCareerHub?: () => void;
  simpleLanguage?: boolean;
  saveState?: SaveState;
}

export const RESUME_STEPS: Array<{
  id: ResumeStepId;
  label: Record<Language, string>;
  simpleGuide: Record<Language, string>;
}> = [
  {
    id: 'template',
    label: { zh: '1. 职位与模板', en: '1. Job & Template', ms: '1. Jawatan & Templat' },
    simpleGuide: {
      zh: '这一步做什么：选择你的目标行业与职位，再挑一个排版清楚的简历样式。',
      en: 'What this step does: Pick your target industry or job title, and choose a clean layout.',
      ms: 'Apa langkah ini lakukan: Pilih industri atau jawatan sasaran anda dan susun atur yang kemas.',
    },
  },
  {
    id: 'heading',
    label: { zh: '2. 基本信息', en: '2. Heading', ms: '2. Maklumat Diri' },
    simpleGuide: {
      zh: '这一步做什么：写上姓名、邮箱、电话和所在城市，让公司能联系到你。',
      en: 'What this step does: Add your name, email, phone, and location so employers can reach you.',
      ms: 'Apa langkah ini lakukan: Isi nama, e-mel, telefon, dan lokasi dalam Bahasa Inggeris supaya majikan boleh menghubungi anda.',
    },
  },
  {
    id: 'experience',
    label: { zh: '3. 经历与项目', en: '3. Experience & Projects', ms: '3. Pengalaman & Projek' },
    simpleGuide: {
      zh: '这一步做什么：没有全职工作也没关系！可以填兼职、实习、志愿服务或学校作业，也可以选填项目经历。',
      en: 'What this step does: Limited job history is completely fine! Add part-time shifts, volunteering, school tasks, or optional projects—never invent experience.',
      ms: 'Apa langkah ini lakukan: Tiada pengalaman kerja sepenuh masa pun tidak mengapa! Masukkan kerja sambilan, sukarelawan, tugasan sekolah, atau projek pilihan.',
    },
  },
  {
    id: 'education',
    label: { zh: '4. 学历、证书与成就', en: '4. Education, Certs & Lang', ms: '4. Pendidikan & Sijil' },
    simpleGuide: {
      zh: '这一步做什么：写上学校学历与会使用的语言；证书与获奖成就是选填的。',
      en: 'What this step does: List your school and languages. Certifications and achievements are optional.',
      ms: 'Apa langkah ini lakukan: Senaraikan pendidikan dan bahasa anda. Sijil dan pencapaian adalah pilihan.',
    },
  },
  {
    id: 'skills',
    label: { zh: '5. 职业技能', en: '5. Skills', ms: '5. Kemahiran' },
    simpleGuide: {
      zh: '这一步做什么：选择或添加符合你目标职位的核心技能与常用工具（只选会的即可）。',
      en: 'What this step does: Pick or add real skills and tools that match your target job.',
      ms: 'Apa langkah ini lakukan: Pilih atau tambah kemahiran dan alat sebenar yang sepadan dengan jawatan anda.',
    },
  },
  {
    id: 'summary',
    label: { zh: '6. 个人简介', en: '6. Summary', ms: '6. Ringkasan' },
    simpleGuide: {
      zh: '这一步做什么：用 2-3 句简单的话介绍你适合目标职位的优势。',
      en: 'What this step does: Write 2-3 short sentences summarizing your strengths for your target job.',
      ms: 'Apa langkah ini lakukan: Tulis 2-3 ayat ringkas dalam Bahasa Inggeris tentang kekuatan anda untuk jawatan sasaran.',
    },
  },
  {
    id: 'finalize',
    label: { zh: '7. 预览与导出', en: '7. Finalize', ms: '7. Muktamad & PDF' },
    simpleGuide: {
      zh: '这一步做什么：检查整份简历是否正确，然后下载 PDF 文件。',
      en: 'What this step does: Review your full resume and save it as a PDF.',
      ms: 'Apa langkah ini lakukan: Semak keseluruhan resume anda dan simpan sebagai fail PDF.',
    },
  },
];

const COLOR_DOT_CLASSES: Record<ResumeColorId, string> = {
  teal: 'bg-teal-700',
  navy: 'bg-blue-900',
  slate: 'bg-slate-700',
  sage: 'bg-emerald-800',
  charcoal: 'bg-zinc-900',
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MY_MOBILE_REGEX = /^1[0-9]{8,9}$/;
const CHINESE_INPUT_REGEX =
  /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff\u3000-\u303f\uff00-\uffef]/;
const CHINESE_INPUT_GLOBAL =
  /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff\u3000-\u303f\uff00-\uffef]+/g;

export function ResumeBuilder({
  language,
  resume,
  onChangeResume,
  targetRole,
  jobPrepProfile = null,
  step,
  onChangeStep,
  resumePromptStep,
  onAcceptResumeJump,
  onDismissResumeJump,
  onExportComplete,
  onExitToCareerHub,
  simpleLanguage = false,
  saveState = 'saved',
}: ResumeBuilderProps) {
  const t = UI_COPY[language].resume;
  const [styleFilter, setStyleFilter] = useState<'all' | 'modern' | 'classic' | 'simple'>('all');
  const [hasExplicitlySelectedTemplate, setHasExplicitlySelectedTemplate] = useState(false);
  const [activatingTemplateId, setActivatingTemplateId] = useState<ResumeTemplateId | null>(null);
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [activeExpId, setActiveExpId] = useState<string>(resume.experiences[0]?.id || 'exp-1');
  const [loadingMode, setLoadingMode] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [customSkillInput, setCustomSkillInput] = useState('');
  const [customSkillCategory, setCustomSkillCategory] = useState<'core' | 'tools'>('core');
  const [showAllSelectedSkills, setShowAllSelectedSkills] = useState(false);
  const [skillFeedback, setSkillFeedback] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<{
    result: ResumeAssistResult;
    targetExpId?: string;
    mode: ResumeAssistMode;
  } | null>(null);

  const isComposingRef = useRef(false);
  const hasSyncedJobPrepRef = useRef<string | null>(null);
  const exportTimerRef = useRef<number | null>(null);
  const templateTimerRef = useRef<number | null>(null);
  const stepperRef = useRef<HTMLDivElement | null>(null);
  const [stepperDragging, setStepperDragging] = useState(false);
  const stepperDragRef = useRef<{
    pressed: boolean;
    dragging: boolean;
    suppressTimer: number | null;
    startX: number;
    startScrollLeft: number;
    suppressClick: boolean;
  }>({
    pressed: false,
    dragging: false,
    suppressTimer: null,
    startX: 0,
    startScrollLeft: 0,
    suppressClick: false,
  });
  const fieldRefs = useRef<Record<string, HTMLElement | null>>({});
  const registerFieldRef = (key: string) => (el: HTMLElement | null) => {
    fieldRefs.current[key] = el;
  };

  const validJobPrep = isValidJobPrepProfile(jobPrepProfile) ? jobPrepProfile : null;
  const compactJobContext = toCompactJobPrepContext(validJobPrep);
  const jobPrepSuggestions = extractJobPrepResumeSuggestions(validJobPrep);

  useEffect(() => {
    if (!validJobPrep) return;
    const sig = `${validJobPrep.id}:${validJobPrep.jobTitle}`;
    const hasNoIndustry = !resume.industry;
    const hasNoJobTitle = !(resume.targetJobTitle || '').trim();
    if (hasNoIndustry && hasNoJobTitle && hasSyncedJobPrepRef.current !== sig) {
      hasSyncedJobPrepRef.current = sig;
      onChangeResume({
        ...resume,
        industry: inferIndustryFromJobTitle(validJobPrep.jobTitle),
        targetJobTitle: validJobPrep.jobTitle.trim(),
      });
    }
  }, [validJobPrep, resume, onChangeResume]);

  useEffect(() => {
    const el = stepperRef.current;
    if (!el) return;

    const handleMouseMove = (e: MouseEvent) => {
      const state = stepperDragRef.current;
      if (!state.pressed) return;
      const dx = e.clientX - state.startX;
      if (!state.dragging && Math.abs(dx) > 4) {
        state.dragging = true;
        state.suppressClick = true;
        setStepperDragging(true);
      }
      if (state.dragging) {
        e.preventDefault();
        el.scrollLeft = state.startScrollLeft - dx;
      }
    };

    const handleMouseUp = () => {
      const state = stepperDragRef.current;
      if (!state.pressed) return;
      const wasDragging = state.dragging;
      state.pressed = false;
      state.dragging = false;
      if (wasDragging) {
        setStepperDragging(false);
        if (state.suppressTimer !== null) {
          window.clearTimeout(state.suppressTimer);
        }
        state.suppressTimer = window.setTimeout(() => {
          stepperDragRef.current.suppressClick = false;
          stepperDragRef.current.suppressTimer = null;
        }, 120);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      if (stepperDragRef.current.suppressTimer !== null) {
        window.clearTimeout(stepperDragRef.current.suppressTimer);
        stepperDragRef.current.suppressTimer = null;
      }
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const roleProfile = resolveResumeRoleProfile(resume.industry, resume.targetJobTitle);
  const selectedIndustryEntry =
    RESUME_INDUSTRIES.find((entry) => entry.id === resume.industry) || null;
  const targetJobDisplay = (resume.targetJobTitle || '').trim() || roleProfile.effectiveJobTitle;
  const stepIndex = RESUME_STEPS.findIndex((s) => s.id === step);

  const hasQuickSelectField = (errKey: string) =>
    errKey.startsWith('expBullets-') || errKey === 'workStyleNote' || errKey === 'summary';

  const getEnglishOnlyMsg = (errKey: string) => {
    if (language === 'ms') {
      return hasQuickSelectField(errKey)
        ? 'Kandungan resume mestilah dalam Bahasa Inggeris sahaja (gunakan pilihan pantas Bahasa Melayu di bawah untuk mengisi teks Inggeris).'
        : 'Bahasa Inggeris sahaja — aksara Cina tidak dibenarkan dalam medan resume.';
    }
    if (language !== 'zh') {
      return 'English only — Chinese characters are not allowed in resume fields.';
    }
    return hasQuickSelectField(errKey)
      ? '简历内容必须填写英文，不可输入华文（请切换英文输入法；或使用下方中文快捷）。'
      : '简历内容必须填写英文，不可输入华文（请切换英文输入法）。';
  };

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  };

  const updateField = <K extends keyof ResumeData>(key: K, value: ResumeData[K]) => {
    clearFieldError(String(key));
    onChangeResume({ ...resume, [key]: value });
  };

  const applyEnglishOnlyValue = (
    raw: string,
    errKey: string,
    applyFn: (cleaned: string) => void,
    isComposingNow = false,
  ) => {
    if (isComposingNow) {
      applyFn(raw);
      return;
    }
    if (CHINESE_INPUT_REGEX.test(raw)) {
      const cleaned = raw.replace(CHINESE_INPUT_GLOBAL, '');
      applyFn(cleaned);
      setFieldErrors((prev) => ({
        ...prev,
        [errKey]: getEnglishOnlyMsg(errKey),
      }));
    } else {
      clearFieldError(errKey);
      applyFn(raw);
    }
  };

  const makeEnglishHandlers = (
    errKey: string,
    applyFn: (cleaned: string) => void,
  ) => ({
    onCompositionStart: () => {
      isComposingRef.current = true;
    },
    onCompositionEnd: (e: CompositionEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      isComposingRef.current = false;
      applyEnglishOnlyValue(e.currentTarget.value, errKey, applyFn, false);
    },
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const nativeComposing = Boolean((e.nativeEvent as InputEvent | undefined)?.isComposing);
      applyEnglishOnlyValue(
        e.target.value,
        errKey,
        applyFn,
        isComposingRef.current || nativeComposing,
      );
    },
  });

  const handlePhoneChange = (raw: string) => {
    let digits = raw.replace(/\D/g, '');
    if (digits.startsWith('60') && digits.length > 10) {
      digits = digits.slice(2);
    }
    if (digits.startsWith('0')) {
      digits = digits.slice(1);
    }
    digits = digits.slice(0, 10);
    clearFieldError('phone');
    onChangeResume({ ...resume, phone: digits });
  };

  const updateExperience = (id: string, patch: Partial<ExperienceItem>) => {
    onChangeResume({
      ...resume,
      experiences: resume.experiences.map((exp) => {
        if (exp.id !== id) return exp;
        const merged = { ...exp, ...patch };
        if (patch.startDate !== undefined || patch.endDate !== undefined) {
          const s = formatMonthYearDisplay(merged.startDate, 'en');
          const e = formatMonthYearDisplay(merged.endDate, 'en');
          merged.period = [s, e].filter(Boolean).join(' - ');
        }
        return merged;
      }),
    });
  };

  const handleExpDateChange = (
    exp: ExperienceItem,
    field: 'startDate' | 'endDate',
    val: string,
  ) => {
    const nextStart = field === 'startDate' ? val : exp.startDate;
    const nextEnd = field === 'endDate' ? val : exp.endDate;
    updateExperience(exp.id, { [field]: val });

    const errKey = `expDate-${exp.id}`;
    if (nextStart && nextEnd && nextEnd !== 'present' && nextEnd < nextStart) {
      setFieldErrors((prev) => ({
        ...prev,
        [errKey]: tr(
          language,
          '结束时间不能比开始时间早（例如 03/2026 - 01/2026 无效），请重新选择。',
          'End date cannot be earlier than start date (e.g., 03/2026 - 01/2026 is invalid).',
          'Tarikh tamat tidak boleh lebih awal daripada tarikh mula (cth. 03/2026 - 01/2026 tidak sah).',
        ),
      }));
    } else {
      clearFieldError(errKey);
    }
  };

  const addExperience = () => {
    const id = `exp-${Date.now()}`;
    const newItem: ExperienceItem = {
      id,
      title: '',
      organization: '',
      startDate: '',
      endDate: '',
      period: '',
      rawNotes: '',
      bullets: [],
    };
    onChangeResume({ ...resume, experiences: [...resume.experiences, newItem] });
    setActiveExpId(id);
  };

  const removeExperience = (id: string) => {
    const remaining = resume.experiences.filter((exp) => exp.id !== id);
    onChangeResume({ ...resume, experiences: remaining });
    if (activeExpId === id && remaining[0]) {
      setActiveExpId(remaining[0].id);
    }
  };

  const togglePrewrittenBullet = (bulletText: string) => {
    const targetId = activeExpId || resume.experiences[0]?.id;
    const target = resume.experiences.find((e) => e.id === targetId);
    if (!target) return;
    clearFieldError(`expBullets-${target.id}`);
    const exists = target.bullets.some((b) => b.trim() === bulletText.trim());
    const nextBullets = exists
      ? target.bullets.filter((b) => b.trim() !== bulletText.trim())
      : [...target.bullets.filter((b) => b.trim()), bulletText];
    updateExperience(target.id, { bullets: nextBullets });
  };

  const selectedSkillItems = getSelectedSkillItems(resume.skillsCore, resume.skillsTools);
  const { recommendedSkills, recommendedTools } = buildRecommendedSkillPools({
    skillsCore: resume.skillsCore,
    skillsTools: resume.skillsTools,
    jobPrepCoreSkills: validJobPrep ? jobPrepSuggestions.coreSkills : [],
    jobPrepToolSkills: validJobPrep ? jobPrepSuggestions.toolSkills : [],
    aiRecommendedSkills: aiResult?.result.recommendedSkills ?? [],
    roleCoreSkills: roleProfile.coreSkills,
    roleToolSkills: roleProfile.toolSkills,
  });

  const handleAddRecommendedSkill = (category: SkillCategory, skill: string) => {
    clearFieldError('skills');
    const result = addSkillToResumeFields(
      resume.skillsCore,
      resume.skillsTools,
      category,
      skill,
    );
    if (result.added) {
      onChangeResume({
        ...resume,
        skillsCore: result.skillsCore,
        skillsTools: result.skillsTools,
      });
      setSkillFeedback(
        tr(
          language,
          `已添加「${result.label}」到已选技能。`,
          `Added "${result.label}" to Your Selected Skills.`,
          `"${result.label}" telah ditambah ke Kemahiran Dipilih.`,
        ),
      );
    }
  };

  const handleRemoveSelectedSkill = (skillLabel: string) => {
    clearFieldError('skills');
    const result = removeSkillFromResumeFields(
      resume.skillsCore,
      resume.skillsTools,
      skillLabel,
    );
    if (result.removed) {
      const removedName = result.removedLabel || skillLabel;
      onChangeResume({
        ...resume,
        skillsCore: result.skillsCore,
        skillsTools: result.skillsTools,
      });
      setSkillFeedback(
        tr(
          language,
          `已从已选技能中移除「${removedName}」。`,
          `Removed "${removedName}" from Your Selected Skills.`,
          `"${removedName}" telah dibuang daripada Kemahiran Dipilih.`,
        ),
      );
    }
  };

  const toggleSkill = (category: SkillCategory, skill: string) => {
    clearFieldError('skills');
    const result = toggleSkillInResumeFields(
      resume.skillsCore,
      resume.skillsTools,
      category,
      skill,
    );
    if (result.action === 'noop') return;
    onChangeResume({
      ...resume,
      skillsCore: result.skillsCore,
      skillsTools: result.skillsTools,
    });
    setSkillFeedback(
      result.action === 'added'
        ? tr(
            language,
            `已添加「${result.label}」到已选技能。`,
            `Added "${result.label}" to Your Selected Skills.`,
            `"${result.label}" telah ditambah ke Kemahiran Dipilih.`,
          )
        : tr(
            language,
            `已移除「${result.label}」。`,
            `Removed "${result.label}" from Your Selected Skills.`,
            `"${result.label}" telah dibuang daripada Kemahiran Dipilih.`,
          ),
    );
  };

  const handleAddAllRecommended = (category: SkillCategory) => {
    clearFieldError('skills');
    const candidates =
      category === 'core'
        ? recommendedSkills.map((item) => item.label)
        : recommendedTools.map((item) => item.label);
    const result = addMultipleSkillsToResumeFields(
      resume.skillsCore,
      resume.skillsTools,
      category,
      candidates,
    );
    if (result.addedCount === 0) return;
    onChangeResume({
      ...resume,
      skillsCore: result.skillsCore,
      skillsTools: result.skillsTools,
    });
    setSkillFeedback(
      category === 'core'
        ? tr(
            language,
            `已添加 ${result.addedCount} 项推荐技能。`,
            `Added ${result.addedCount} recommended ${result.addedCount === 1 ? 'skill' : 'skills'}.`,
            `${result.addedCount} kemahiran disyorkan telah ditambah.`,
          )
        : tr(
            language,
            `已添加 ${result.addedCount} 项推荐工具。`,
            `Added ${result.addedCount} recommended ${result.addedCount === 1 ? 'tool' : 'tools'}.`,
            `${result.addedCount} alat disyorkan telah ditambah.`,
          ),
    );
  };

  const handleAddCustomSkill = () => {
    const cleaned = customSkillInput.replace(CHINESE_INPUT_GLOBAL, '').trim();
    if (!cleaned) {
      if (CHINESE_INPUT_REGEX.test(customSkillInput)) {
        setFieldErrors((prev) => ({
          ...prev,
          customSkill: getEnglishOnlyMsg('customSkill'),
        }));
      }
      return;
    }
    clearFieldError('customSkill');
    clearFieldError('skills');
    const result = addSkillToResumeFields(
      resume.skillsCore,
      resume.skillsTools,
      customSkillCategory,
      cleaned,
    );
    if (result.added) {
      onChangeResume({
        ...resume,
        skillsCore: result.skillsCore,
        skillsTools: result.skillsTools,
      });
      setSkillFeedback(
        tr(
          language,
          `已添加「${result.label}」到已选技能。`,
          `Added "${result.label}" to Your Selected Skills.`,
          `"${result.label}" telah ditambah ke Kemahiran Dipilih.`,
        ),
      );
    } else if (result.existingLabel) {
      setSkillFeedback(
        tr(
          language,
          `「${result.existingLabel}」已在你的已选技能中。`,
          `"${result.existingLabel}" is already in Your Selected Skills.`,
          `"${result.existingLabel}" sudah ada dalam Kemahiran Dipilih anda.`,
        ),
      );
    }
    setCustomSkillInput('');
  };

  // Language entries management (Step 4)
  const addLanguageEntry = () => {
    const used = new Set((resume.languages || []).map((l) => l.languageName));
    const defaultLang =
      LANGUAGE_OPTIONS.find((opt) => !used.has(opt.value))?.value || 'English';
    const nextItem: LanguageSkillItem = {
      id: `lang-${Date.now()}`,
      languageName: defaultLang,
      grade: LANGUAGE_GRADES[2].value,
    };
    clearFieldError('languages');
    onChangeResume({
      ...resume,
      languages: [...(resume.languages || []), nextItem],
    });
  };

  const updateLanguageEntry = (id: string, patch: Partial<LanguageSkillItem>) => {
    clearFieldError('languages');
    onChangeResume({
      ...resume,
      languages: (resume.languages || []).map((l) => (l.id === id ? { ...l, ...patch } : l)),
    });
  };

  const removeLanguageEntry = (id: string) => {
    onChangeResume({
      ...resume,
      languages: (resume.languages || []).filter((l) => l.id !== id),
    });
  };

  const scrollToFirstError = (orderedKeys: string[], errs: Record<string, string>) => {
    const firstKey = orderedKeys.find((k) => Boolean(errs[k])) || Object.keys(errs)[0];
    if (!firstKey) return;
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const targetEl = fieldRefs.current[firstKey];
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          const focusable = targetEl.querySelector<HTMLElement>(
            'input, select, textarea, button',
          );
          focusable?.focus({ preventScroll: true });
        }
      });
    });
  };

  const validateStep = (
    targetStep: ResumeStepId,
  ): { errors: Record<string, string>; order: string[]; invalidExpId?: string } => {
    const errors: Record<string, string> = {};
    const order: string[] = [];
    let invalidExpId: string | undefined;

    if (targetStep === 'template') {
      if (resume.targetJobTitle && CHINESE_INPUT_REGEX.test(resume.targetJobTitle)) {
        errors.targetJobTitle = getEnglishOnlyMsg('targetJobTitle');
        order.push('targetJobTitle');
      }
    }

    if (targetStep === 'heading') {
      if (!resume.fullName.trim()) {
        errors.fullName = tr(
          language,
          '这里还没填写：请用英文输入你的姓名。',
          'Please enter your full name.',
          'Sila masukkan nama penuh anda dalam Bahasa Inggeris.',
        );
        order.push('fullName');
      } else if (CHINESE_INPUT_REGEX.test(resume.fullName)) {
        errors.fullName = getEnglishOnlyMsg('fullName');
        order.push('fullName');
      }
      if (!resume.email.trim() || !EMAIL_REGEX.test(resume.email.trim())) {
        errors.email = tr(
          language,
          '请填写有效的电子邮箱格式（例如 name@example.com）。',
          'Please enter a valid email address.',
          'Sila masukkan alamat e-mel yang sah (cth. name@example.com).',
        );
        order.push('email');
      } else if (CHINESE_INPUT_REGEX.test(resume.email)) {
        errors.email = getEnglishOnlyMsg('email');
        order.push('email');
      }
      if (!resume.phone.trim()) {
        errors.phone = tr(
          language,
          '请填写马来西亚手机号码。',
          'Malaysian mobile number is required.',
          'Nombor telefon bimbit Malaysia diperlukan.',
        );
        order.push('phone');
      } else if (!MY_MOBILE_REGEX.test(resume.phone.trim())) {
        errors.phone = tr(
          language,
          '手机号格式不正确：+60 后须为 1 开头的 9–10 位数字（例如 123456789）。',
          'Invalid Malaysian mobile format: 9–10 digits starting with 1 after +60.',
          'Format nombor Malaysia tidak sah: 9–10 digit bermula dengan 1 selepas +60.',
        );
        order.push('phone');
      }
      if (!resume.malaysiaCity.trim()) {
        errors.malaysiaCity = tr(
          language,
          '请选择你所在的马来西亚城市。',
          'Please select a city in Malaysia.',
          'Sila pilih bandar di Malaysia.',
        );
        order.push('malaysiaCity');
      }
      if (!resume.workMode.trim()) {
        errors.workMode = tr(
          language,
          '请选择你的办公偏好。',
          'Please select your work arrangement preference.',
          'Sila pilih keutamaan susunan kerja anda.',
        );
        order.push('workMode');
      }
      if (resume.hasPortfolio && !resume.githubOrPortfolio.trim()) {
        errors.githubOrPortfolio = tr(
          language,
          '你已展开此栏位，请填写英文链接或点击右上角“移除”。',
          'Please fill in your link or click Remove.',
          'Sila isi pautan anda atau klik Buang.',
        );
        order.push('githubOrPortfolio');
      } else if (resume.hasPortfolio && CHINESE_INPUT_REGEX.test(resume.githubOrPortfolio)) {
        errors.githubOrPortfolio = getEnglishOnlyMsg('githubOrPortfolio');
        order.push('githubOrPortfolio');
      }
    }

    if (targetStep === 'experience') {
      resume.experiences.forEach((exp) => {
        const titleKey = `expTitle-${exp.id}`;
        const dateKey = `expDate-${exp.id}`;
        const orgKey = `expOrg-${exp.id}`;
        const rawKey = `expRaw-${exp.id}`;
        const bulletsKey = `expBullets-${exp.id}`;

        if (!exp.title.trim()) {
          errors[titleKey] = tr(
            language,
            '请用英文填写经历或岗位名称。',
            'Experience or role title is required.',
            'Tajuk pengalaman atau jawatan (dalam Bahasa Inggeris) diperlukan.',
          );
          order.push(titleKey);
          if (!invalidExpId) invalidExpId = exp.id;
        } else if (CHINESE_INPUT_REGEX.test(exp.title)) {
          errors[titleKey] = getEnglishOnlyMsg(titleKey);
          order.push(titleKey);
          if (!invalidExpId) invalidExpId = exp.id;
        }
        const nowDate = new Date();
        const maxYm = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}`;
        if (!exp.startDate || !exp.endDate) {
          errors[dateKey] = tr(
            language,
            '请选择开始时间与结束时间。',
            'Please select both start date and end date.',
            'Sila pilih tarikh mula dan tarikh tamat.',
          );
          order.push(dateKey);
          if (!invalidExpId) invalidExpId = exp.id;
        } else if (
          exp.startDate > maxYm ||
          (exp.endDate !== 'present' && exp.endDate > maxYm)
        ) {
          errors[dateKey] = tr(
            language,
            '时间段只能选择当前月份或之前的已过日期，请重新选择。',
            'Dates cannot be in the future. Please select the current month or earlier.',
            'Tarikh tidak boleh pada masa hadapan. Sila pilih bulan semasa atau sebelumnya.',
          );
          order.push(dateKey);
          if (!invalidExpId) invalidExpId = exp.id;
        } else if (exp.endDate !== 'present' && exp.endDate < exp.startDate) {
          errors[dateKey] = tr(
            language,
            '结束时间不能比开始时间早（例如 03/2026 - 01/2026 无效），请重新选择。',
            'End date cannot be earlier than start date.',
            'Tarikh tamat tidak boleh lebih awal daripada tarikh mula.',
          );
          order.push(dateKey);
          if (!invalidExpId) invalidExpId = exp.id;
        }
        if (!exp.organization.trim()) {
          errors[orgKey] = tr(
            language,
            '请用英文填写所属公司、门店或活动名称。',
            'Organization, employer, or activity name is required.',
            'Nama organisasi, majikan, atau aktiviti (dalam Bahasa Inggeris) diperlukan.',
          );
          order.push(orgKey);
          if (!invalidExpId) invalidExpId = exp.id;
        } else if (CHINESE_INPUT_REGEX.test(exp.organization)) {
          errors[orgKey] = getEnglishOnlyMsg(orgKey);
          order.push(orgKey);
          if (!invalidExpId) invalidExpId = exp.id;
        }
        if (CHINESE_INPUT_REGEX.test(exp.rawNotes)) {
          errors[rawKey] = getEnglishOnlyMsg(rawKey);
          order.push(rawKey);
          if (!invalidExpId) invalidExpId = exp.id;
        }
        const filledBullets = exp.bullets.filter((b) => b.trim());
        if (filledBullets.length === 0) {
          errors[bulletsKey] = tr(
            language,
            '请用英文至少填写或点选 1 条简历要点。',
            'Please add or click at least 1 bullet point.',
            'Sila tambah atau klik sekurang-kurangnya 1 poin resume.',
          );
          order.push(bulletsKey);
          if (!invalidExpId) invalidExpId = exp.id;
        } else if (filledBullets.some((b) => CHINESE_INPUT_REGEX.test(b))) {
          errors[bulletsKey] = getEnglishOnlyMsg(bulletsKey);
          order.push(bulletsKey);
          if (!invalidExpId) invalidExpId = exp.id;
        }
      });

      if (resume.includeProjects && resume.projects && CHINESE_INPUT_REGEX.test(resume.projects)) {
        errors.projects = getEnglishOnlyMsg('projects');
        order.push('projects');
      }
    }

    if (targetStep === 'education') {
      if (!resume.education.trim()) {
        errors.education = tr(
          language,
          '这里还没填写：请用英文输入学历、学校及年份。',
          'Please enter your education degree and years.',
          'Sila masukkan kelayakan pendidikan dan tahun anda dalam Bahasa Inggeris.',
        );
        order.push('education');
      } else if (CHINESE_INPUT_REGEX.test(resume.education)) {
        errors.education = getEnglishOnlyMsg('education');
        order.push('education');
      }
      if (CHINESE_INPUT_REGEX.test(resume.certifications)) {
        errors.certifications = getEnglishOnlyMsg('certifications');
        order.push('certifications');
      }
      if (
        resume.includeAchievements &&
        resume.achievements &&
        CHINESE_INPUT_REGEX.test(resume.achievements)
      ) {
        errors.achievements = getEnglishOnlyMsg('achievements');
        order.push('achievements');
      }
      const validLangs = (resume.languages || []).filter(
        (l) => l.languageName.trim() && l.grade.trim(),
      );
      if (validLangs.length === 0) {
        errors.languages = tr(
          language,
          '语言能力必须至少添加 1 项，请点击下方“添加语言”并选择语言与等级。',
          'Please add at least 1 language proficiency entry.',
          'Sila tambah sekurang-kurangnya 1 kemahiran bahasa.',
        );
        order.push('languages');
      }
    }

    if (targetStep === 'skills') {
      const totalSelected = selectedSkillItems.length;
      if (totalSelected === 0) {
        errors.skills = tr(
          language,
          '请在已选技能中合计至少选择或添加 1 项技能。',
          'Please select or add at least 1 skill.',
          'Sila pilih atau tambah sekurang-kurangnya 1 kemahiran untuk meneruskan.',
        );
        order.push('skills');
      }
      if (resume.includeWorkStyleNote && !resume.workStyleNote.trim()) {
        errors.workStyleNote = tr(
          language,
          '你已勾选“工作方式偏好说明”，请用英文填写或点选下方中文快捷，或取消勾选。',
          'Please fill in your work style preference or uncheck the box.',
          'Sila isi keutamaan gaya kerja anda atau nyahtanda kotak pilihan.',
        );
        order.push('workStyleNote');
      } else if (resume.includeWorkStyleNote && CHINESE_INPUT_REGEX.test(resume.workStyleNote)) {
        errors.workStyleNote = getEnglishOnlyMsg('workStyleNote');
        order.push('workStyleNote');
      }
    }

    if (targetStep === 'summary') {
      if (!resume.summary.trim()) {
        errors.summary = tr(
          language,
          '这里还没填写：请用英文输入个人简介，或使用下方推荐简介自动填入。',
          'Please enter your summary or apply a template.',
          'Sila masukkan ringkasan anda atau klik templat pantas di bawah.',
        );
        order.push('summary');
      } else if (CHINESE_INPUT_REGEX.test(resume.summary)) {
        errors.summary = getEnglishOnlyMsg('summary');
        order.push('summary');
      }
    }

    return { errors, order, invalidExpId };
  };

  const tryGoToStep = (nextStepId: ResumeStepId) => {
    const targetIdx = RESUME_STEPS.findIndex((s) => s.id === nextStepId);
    if (targetIdx <= stepIndex) {
      setFieldErrors({});
      setAiResult(null);
      setMobilePane('edit');
      onChangeStep(nextStepId);
      return;
    }

    for (let i = stepIndex; i < targetIdx; i++) {
      const { errors, order, invalidExpId } = validateStep(RESUME_STEPS[i].id);
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        onChangeStep(RESUME_STEPS[i].id);
        if (invalidExpId) setActiveExpId(invalidExpId);
        setMobilePane('edit');
        scrollToFirstError(order, errors);
        return;
      }
    }

    setFieldErrors({});
    setAiResult(null);
    setMobilePane('edit');
    onChangeStep(nextStepId);
  };

  const goNext = () => {
    const { errors, order, invalidExpId } = validateStep(step);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (invalidExpId) setActiveExpId(invalidExpId);
      setMobilePane('edit');
      scrollToFirstError(order, errors);
      return;
    }
    if (stepIndex < RESUME_STEPS.length - 1) {
      setFieldErrors({});
      setAiResult(null);
      setMobilePane('edit');
      onChangeStep(RESUME_STEPS[stepIndex + 1].id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const goPrev = () => {
    if (stepIndex > 0) {
      setFieldErrors({});
      setAiResult(null);
      setMobilePane('edit');
      onChangeStep(RESUME_STEPS[stepIndex - 1].id);
    }
  };

  const runAiAssist = async (
    mode: ResumeAssistMode,
    inputText?: string,
    targetExpId?: string,
  ) => {
    setLoadingMode(targetExpId ? `${mode}-${targetExpId}` : mode);
    setAiError(null);
    try {
      const data = await postJsonWithAiRetry<ResumeAssistResult>(
        '/api/resume/assist',
        {
          mode,
          targetRole: targetJobDisplay,
          targetJobTitle: (resume.targetJobTitle || '').trim() || targetJobDisplay,
          industry: resume.industry || '',
          inputText,
          resumeContext: resume,
          jobPrepContext: compactJobContext,
          language,
          simpleLanguage,
        },
        { fallbackError: 'Failed to get resume assistance.' },
      );
      setAiResult({ result: data, targetExpId, mode });
    } catch (err) {
      setAiError(localizeAiErrorMessage(err, language));
    } finally {
      setLoadingMode(null);
    }
  };

  const applySuggestion = (text: string) => {
    if (!aiResult) return;
    const cleaned = text.replace(CHINESE_INPUT_GLOBAL, '').trim();
    if (!cleaned) return;
    if (aiResult.mode === 'generate_summary') {
      updateField('summary', cleaned);
      return;
    }
    if (aiResult.mode === 'job_suggestions' && step === 'summary') {
      updateField('summary', cleaned);
      return;
    }
    const expId = aiResult.targetExpId || activeExpId || resume.experiences[0]?.id;
    const target = resume.experiences.find((e) => e.id === expId);
    if (!target) return;
    clearFieldError(`expBullets-${expId}`);
    if (!target.bullets.includes(cleaned)) {
      updateExperience(expId, { bullets: [...target.bullets.filter(Boolean), cleaned] });
    }
  };

  const closeExportNotice = () => {
    if (exportTimerRef.current !== null) {
      window.clearTimeout(exportTimerRef.current);
      exportTimerRef.current = null;
    }
    setExportNotice(null);
  };

  useEffect(() => {
    return () => {
      if (exportTimerRef.current !== null) {
        window.clearTimeout(exportTimerRef.current);
      }
      if (templateTimerRef.current !== null) {
        window.clearTimeout(templateTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!exportNotice) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeExportNotice();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [exportNotice]);

  const showExportToast = (msg: string) => {
    if (exportTimerRef.current !== null) {
      window.clearTimeout(exportTimerRef.current);
    }
    setExportNotice(msg);
    exportTimerRef.current = window.setTimeout(() => {
      exportTimerRef.current = null;
      setExportNotice(null);
    }, 4000);
  };

  const printCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      printCleanupRef.current?.();
      printCleanupRef.current = null;
    };
  }, []);

  const handlePrintPdf = () => {
    printCleanupRef.current?.();
    printCleanupRef.current = null;
    closeExportNotice();
    let downloadedName = '';
    try {
      downloadedName = downloadResumePdf(resume);
    } catch {
      downloadedName = '';
    }

    let handled = false;
    let fallbackTimer = 0;
    let focusDelayTimer = 0;
    const cleanupListeners = () => {
      window.clearTimeout(fallbackTimer);
      window.clearTimeout(focusDelayTimer);
      window.removeEventListener('afterprint', finishPrint);
      window.removeEventListener('focus', handleFocusReturn);
    };
    const finishPrint = () => {
      if (handled) return;
      handled = true;
      cleanupListeners();
      printCleanupRef.current = null;
      setFieldErrors({});
      setAiError(null);
      setMobilePane('edit');
      setStyleFilter('all');
      if (onExportComplete) {
        onExportComplete();
      } else {
        onChangeStep('template');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showExportToast(
        tr(
          language,
          `${downloadedName ? `已自动下载 ${downloadedName} 到你的设备，` : 'PDF 已自动下载到你的设备，'}已保留你的简历内容并返回简历制作器主页面。`,
          `${downloadedName ? `${downloadedName} has been downloaded to your device.` : 'Your PDF has been downloaded.'} Your resume content has been kept and you have returned to Resume Maker home.`,
          `${downloadedName ? `${downloadedName} telah dimuat turun ke peranti anda.` : 'PDF anda telah dimuat turun.'} Kandungan resume anda telah disimpan dan anda kembali ke halaman utama Pembuat Resume.`,
        ),
      );
    };
    const handleFocusReturn = () => {
      window.clearTimeout(focusDelayTimer);
      focusDelayTimer = window.setTimeout(finishPrint, 180);
    };
    printCleanupRef.current = cleanupListeners;
    window.addEventListener('afterprint', finishPrint);
    window.addEventListener('focus', handleFocusReturn);
    window.print();
    fallbackTimer = window.setTimeout(finishPrint, 1500);
  };

  const filteredTemplates = RESUME_TEMPLATES.filter(
    (tpl) => styleFilter === 'all' || tpl.styleTag === styleFilter,
  );

  const currentExp =
    resume.experiences.find((e) => e.id === activeExpId) ?? resume.experiences[0];

  const promptStepLabel =
    RESUME_STEPS.find((s) => s.id === resumePromptStep)?.label[language] || '';

  const handleDeclineSavedProgress = () => {
    setFieldErrors({});
    setActiveExpId('exp-1');
    setAiResult(null);
    setAiError(null);
    setExportNotice(null);
    setStyleFilter('all');
    setHasExplicitlySelectedTemplate(false);
    onDismissResumeJump();
  };

  return (
    <div className="w-full min-w-0 max-w-full space-y-4 sm:space-y-5">
      {/* Export Success Popup Modal (auto-dismisses in 4s or click outside to close) */}
      {exportNotice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-success-modal-title"
          onClick={closeExportNotice}
          className="no-print fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-6 shadow-2xl text-center space-y-3"
          >
            <button
              type="button"
              onClick={closeExportNotice}
              aria-label={tr(language, '关闭弹窗', 'Close dialog', 'Tutup dialog')}
              className="absolute top-3 right-3 w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="mx-auto w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-900/50 flex items-center justify-center">
              <CheckCircle2
                className="w-6 h-6 text-emerald-700 dark:text-emerald-400"
                aria-hidden="true"
              />
            </div>
            <h2
              id="export-success-modal-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              {tr(language, '导出成功', 'Export Successful', 'Eksport Berjaya')}
            </h2>
            <p className="text-sm text-black dark:text-white leading-relaxed">
              {exportNotice}
            </p>
            <p className="text-xs text-black dark:text-white">
              {tr(
                language,
                '几秒后将自动消失，也可点击框外任意位置关闭',
                'Closes automatically in a few seconds, or click outside to dismiss',
                'Ditutup secara automatik dalam beberapa saat, atau klik di luar untuk menutup',
              )}
            </p>
          </div>
        </div>
      )}

      {/* Return-to-Resume Progress Modal */}
      {resumePromptStep && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="resume-progress-modal-title"
          className="no-print fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-6 space-y-5 shadow-2xl">
            <div className="space-y-2">
              <h2
                id="resume-progress-modal-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
              >
                {tr(language, '是否继续上次编辑', 'Resume Previous Edit?', 'Sambung Suntingan Terdahulu?')}
              </h2>
              <p className="text-sm text-black dark:text-white leading-relaxed">
                {tr(
                  language,
                  `你上次退出前停留在「${promptStepLabel}」，是否继续编辑？`,
                  `You saved progress at "${promptStepLabel}". Continue from there?`,
                  `Kemajuan disimpan di "${promptStepLabel}". Sambung dari situ?`,
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={handleDeclineSavedProgress}
                className="min-h-[36px] sm:min-h-[44px] px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-950/30 hover:border-red-300 dark:hover:border-red-800 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors"
              >
                {tr(language, '否', 'No', 'Tidak')}
              </button>
              <button
                type="button"
                onClick={onAcceptResumeJump}
                className="min-h-[36px] sm:min-h-[44px] px-4 sm:px-5 py-1.5 sm:py-2 rounded-lg sm:rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold transition-colors"
              >
                {tr(language, '是', 'Yes', 'Ya')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Sticky Top Edit / Preview Switch Bar (Always reachable when scrolling on mobile/tablet) */}
      {step !== 'template' && step !== 'finalize' && (
        <div className="no-print lg:hidden sticky top-0 md:top-16 z-30 -mx-3 sm:-mx-6 px-3 sm:px-6 py-1 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
          <div className="flex p-1 bg-slate-200/80 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setMobilePane('edit')}
              className={`flex-1 min-h-[34px] sm:min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                mobilePane === 'edit'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-black dark:text-white'
              }`}
            >
              {t.editTab}
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('preview')}
              className={`flex-1 min-h-[34px] sm:min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                mobilePane === 'preview'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-black dark:text-white'
              }`}
            >
              {t.previewTab}
            </button>
          </div>
        </div>
      )}

      {/* Guided Stepper Header */}
      <section className="no-print w-full min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 space-y-2.5 sm:space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0">
          <div className="w-full sm:w-auto sm:flex-1 min-w-0 space-y-0.5">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 leading-tight">
              {t.title}
            </h1>
            <p className="text-sm text-black dark:text-white leading-relaxed">
              {RESUME_STEPS[stepIndex]?.simpleGuide[language] || t.subtitle}
            </p>
          </div>

          <div className="w-full sm:w-auto flex flex-wrap items-center justify-between sm:justify-end gap-2">
            {onExitToCareerHub && (
              <button
                type="button"
                onClick={onExitToCareerHub}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-teal-600"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {tr(language, '返回求职准备中心', 'Back to Career Preparation', 'Kembali ke Persediaan Kerjaya')}
                </span>
              </button>
            )}
            <SaveStatusBadge language={language} state={saveState} showBrowserHint />
            <button
              type="button"
              onClick={() => {
                setFieldErrors({});
                setAiResult(null);
                setAiError(null);
                setCustomSkillInput('');
                setSkillFeedback(null);
                setShowAllSelectedSkills(false);
                if (validJobPrep) {
                  hasSyncedJobPrepRef.current = `${validJobPrep.id}:${validJobPrep.jobTitle}`;
                }
                setHasExplicitlySelectedTemplate(false);
                onChangeResume({ ...EMPTY_RESUME, targetRole });
                onChangeStep('template');
              }}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-red-500"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.clearAll}</span>
            </button>
          </div>
        </div>

        <div
          ref={stepperRef}
          onMouseDown={(e) => {
            if (window.innerWidth >= 1024 || e.button !== 0) return;
            const el = stepperRef.current;
            if (!el) return;
            const state = stepperDragRef.current;
            state.pressed = true;
            state.dragging = false;
            state.suppressClick = false;
            state.startX = e.clientX;
            state.startScrollLeft = el.scrollLeft;
          }}
          onClickCapture={(e) => {
            if (stepperDragRef.current.suppressClick) {
              e.preventDefault();
              e.stopPropagation();
            }
          }}
          className={`flex items-center gap-1.5 overflow-x-auto pb-1 touch-pan-x select-none lg:select-auto ${
            stepperDragging ? 'cursor-grabbing' : 'cursor-grab lg:cursor-auto'
          }`}
          role="tablist"
          aria-label={tr(language, '简历制作步骤', 'Resume builder steps', 'Langkah pembinaan resume')}
        >
          {RESUME_STEPS.map((s, idx) => {
            const isActive = s.id === step;
            const isDone = idx < stepIndex;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => tryGoToStep(s.id)}
                className={`min-h-[34px] sm:min-h-[38px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors inline-flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-teal-700 text-white border-teal-700 dark:bg-teal-600 dark:border-teal-600'
                    : isDone
                      ? 'bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800'
                      : 'bg-slate-50 dark:bg-slate-800/60 text-black dark:text-white border-slate-200 dark:border-slate-700 hover:border-teal-500'
                }`}
              >
                {isDone && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{s.label[language]}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* AI Result Banner (if triggered on any step including Step 1) */}
      {(loadingMode !== null || aiError || aiResult) && (
        <section className="no-print w-full min-w-0 bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800/70 rounded-xl sm:rounded-2xl p-3.5 sm:p-5 space-y-3.5 sm:space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 text-teal-800 dark:text-teal-300 font-display font-semibold text-base">
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{aiResult?.result.headline || t.aiPanelTitle}</span>
            </div>
            {aiResult && (
              <button
                type="button"
                onClick={() => setAiResult(null)}
                className="text-xs text-black dark:text-white hover:text-red-600 inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{tr(language, '关闭', 'Dismiss', 'Tutup')}</span>
              </button>
            )}
          </div>

          {loadingMode !== null && (
            <div className="flex items-center gap-2 text-sm text-black dark:text-white">
              <Loader2 className="w-4 h-4 animate-spin text-teal-700" aria-hidden="true" />
              <span>{t.aiLoading}</span>
            </div>
          )}

          {aiError && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
              {aiError}
            </div>
          )}

          {aiResult && loadingMode === null && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 space-y-2">
                  {aiResult.result.suggestions.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
                    >
                      <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                        {item}
                      </p>
                      <button
                        type="button"
                        onClick={() => applySuggestion(item)}
                        className="self-start sm:self-center shrink-0 min-h-[36px] px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-teal-600 text-xs font-medium text-teal-700 dark:text-teal-400 whitespace-nowrap"
                      >
                        {aiResult.mode === 'generate_summary' ||
                        (aiResult.mode === 'job_suggestions' && step === 'summary')
                          ? t.actions.applySuggestion
                          : t.actions.appendBullet}
                      </button>
                    </div>
                  ))}
                </div>
                <div className="lg:col-span-5 space-y-2">
                  <ul className="space-y-1.5 text-sm text-black dark:text-white list-disc pl-4">
                    {aiResult.result.rationaleNotes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {aiResult.result.recommendedSkills && aiResult.result.recommendedSkills.length > 0 && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <p className="text-xs font-semibold text-black dark:text-white">
                    {tr(
                      language,
                      '推荐添加到简历的技能（点击加入或移除）：',
                      'Recommended skills for this role (click to toggle):',
                      'Kemahiran disyorkan untuk jawatan ini (klik untuk tambah/buang):',
                    )}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {aiResult.result.recommendedSkills.map((skill) => {
                      const active = isSkillSelected(
                        resume.skillsCore,
                        resume.skillsTools,
                        skill,
                      );
                      return (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => toggleSkill('core', skill)}
                          className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs inline-flex items-center gap-1.5 transition-colors ${
                            active
                              ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-900 dark:text-teal-100 border-teal-400 dark:border-teal-600 font-medium'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-teal-600'
                          }`}
                        >
                          {active ? (
                            <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                          ) : (
                            <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>{skill}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* STEP 1: TARGET JOB, INDUSTRY & TEMPLATE GALLERY */}
      {step === 'template' && (
        <section className="no-print w-full min-w-0 space-y-4 sm:space-y-6">
          {/* Multi-Industry & Target Job Selector */}
          <div className="w-full min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl p-3 sm:p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 min-w-0">
              <div className="w-full sm:w-auto sm:flex-1 min-w-0 space-y-0.5">
                <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2 leading-snug w-full min-w-0">
                  <Briefcase className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    {tr(
                      language,
                      '你的目标职位',
                      'Your Target Job',
                      'Jawatan Sasaran Anda',
                    )}
                  </span>
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-snug w-full">
                  {tr(
                    language,
                    '选择你想准备求职的岗位。',
                    'Choose the job you want to prepare for.',
                    'Pilih jawatan yang ingin anda sediakan.',
                  )}
                </p>
              </div>
              {resume.industry || resume.targetJobTitle ? (
                <span className="self-start max-w-full min-w-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-xs font-medium text-teal-800 dark:text-teal-300">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">{targetJobDisplay}</span>
                </span>
              ) : null}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5 w-full min-w-0">
              {/* Industry Selector */}
              <div className="w-full min-w-0 space-y-1">
                <label className="block w-full min-w-0 space-y-1">
                  <span className="block text-xs sm:text-[13px] font-medium text-black dark:text-white leading-snug">
                    {tr(language, '1. 选择行业分类', '1. Target Industry', '1. Industri Sasaran')}
                  </span>
                  <select
                    value={resume.industry || ''}
                    onChange={(e) => {
                      const nextIndustry = e.target.value as ResumeIndustryId | '';
                      clearFieldError('targetJobTitle');
                      const entry = RESUME_INDUSTRIES.find((item) => item.id === nextIndustry);
                      const nextTitle =
                        nextIndustry && entry && nextIndustry !== 'other'
                          ? entry.jobs[0].label.en
                          : nextIndustry === 'other'
                            ? resume.targetJobTitle || ''
                            : resume.targetJobTitle || '';
                      onChangeResume({
                        ...resume,
                        industry: nextIndustry,
                        targetJobTitle: nextTitle,
                      });
                    }}
                    className="w-full min-w-0 max-w-full min-h-[40px] sm:min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 leading-snug truncate focus:outline-none focus:border-teal-600"
                  >
                    <option value="">
                      {tr(
                        language,
                        '请选择行业（或直接输入职位）...',
                        'Select an industry (or type job title)...',
                        'Pilih industri (atau taip jawatan)...',
                      )}
                    </option>
                    {RESUME_INDUSTRIES.map((ind) => (
                      <option key={ind.id} value={ind.id}>
                        {ind.label[language]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Custom / Target Job Title */}
              <div ref={registerFieldRef('targetJobTitle')} className="w-full min-w-0 space-y-1">
                <label className="block w-full min-w-0 space-y-1">
                  <span className="block text-xs sm:text-[13px] font-medium text-black dark:text-white leading-snug">
                    {tr(
                      language,
                      '2. 目标职位名称（英文，可自定义）',
                      '2. Target Job Title (Type any role)',
                      '2. Nama Jawatan Sasaran (Bahasa Inggeris)',
                    )}
                  </span>
                  <input
                    type="text"
                    value={resume.targetJobTitle || ''}
                    {...makeEnglishHandlers('targetJobTitle', (cleaned) =>
                      onChangeResume({
                        ...resume,
                        targetJobTitle: cleaned,
                        industry:
                          resume.industry || (cleaned.trim() ? inferIndustryFromJobTitle(cleaned) : ''),
                      }),
                    )}
                    placeholder="e.g., Barista, Admin Assistant, Sales Assistant, Software Developer"
                    className={`w-full min-w-0 max-w-full min-h-[40px] sm:min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border text-sm placeholder:text-slate-400 focus:outline-none ${
                      fieldErrors.targetJobTitle
                        ? 'border-red-500 focus:border-red-600'
                        : 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                    }`}
                  />
                </label>
                <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 leading-snug">
                  {tr(
                    language,
                    '支持各行各业，你也可以直接输入自定义职位名称。',
                    'All industries supported. You can also enter your own job title.',
                    'Semua industri disokong. Anda juga boleh memasukkan nama jawatan sendiri.',
                  )}
                </p>
                {fieldErrors.targetJobTitle && (
                  <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{fieldErrors.targetJobTitle}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Quick Job Position Chips for Selected Industry */}
            {selectedIndustryEntry && selectedIndustryEntry.id !== 'other' && (
              <div className="space-y-1.5 w-full min-w-0">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300 leading-snug">
                  {tr(
                    language,
                    '推荐职位名称',
                    'Suggested Job Titles',
                    'Cadangan Nama Jawatan',
                  )}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedIndustryEntry.jobs.map((job) => {
                    const active =
                      (resume.targetJobTitle || '').trim().toLowerCase() ===
                      job.label.en.toLowerCase();
                    return (
                      <button
                        key={job.id}
                        type="button"
                        onClick={() => {
                          clearFieldError('targetJobTitle');
                          onChangeResume({
                            ...resume,
                            industry: selectedIndustryEntry.id,
                            targetJobTitle: job.label.en,
                          });
                        }}
                        className={`max-w-full min-h-[34px] sm:min-h-[36px] px-2.5 sm:px-3 py-1 rounded-lg border text-xs font-medium text-left break-words transition-colors ${
                          active
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-teal-600'
                        }`}
                      >
                        {job.label[language]}
                        {language !== 'en' ? ` (${job.label.en})` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl p-3 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
            <div className="space-y-1 sm:space-y-1.5">
              <p className="text-[11px] sm:text-xs font-medium text-black dark:text-white">
                {tr(language, '模板风格筛选', 'Filter by Style', 'Tapis mengikut Gaya')}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: tr(language, '全部模板', 'All Templates', 'Semua Templat') },
                    { id: 'modern', label: tr(language, '现代双栏', 'Modern', 'Moden') },
                    { id: 'classic', label: tr(language, '经典 ATS', 'Classic ATS', 'ATS Klasik') },
                    { id: 'simple', label: tr(language, '极简高可读', 'Simple', 'Ringkas') },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStyleFilter(f.id)}
                    className={`min-h-[30px] sm:min-h-[38px] px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-medium border transition-colors ${
                      styleFilter === f.id
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1 sm:space-y-1.5">
              <p className="text-[11px] sm:text-xs font-medium text-black dark:text-white">
                {tr(
                  language,
                  '选择主题配色（实时同步所有模板预览）',
                  'Accent Color (Live Preview)',
                  'Warna Tema (Pratonton Langsung)',
                )}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
                {RESUME_COLORS.map((c) => {
                  const selected = resume.colorId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => updateField('colorId', c.id)}
                      aria-label={c.label[language]}
                      className={`min-h-[30px] sm:min-h-[40px] px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl border inline-flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-medium transition-colors ${
                        selected
                          ? 'border-slate-900 dark:border-white bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-black dark:text-white'
                      }`}
                    >
                      <span
                        className={`w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 rounded-full ${COLOR_DOT_CLASSES[c.id]}`}
                        aria-hidden="true"
                      />
                      <span>{c.label[language]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3 min-[360px]:gap-2.5 sm:gap-5 w-full min-w-0">
            {filteredTemplates.map((tpl) => {
              const selected = hasExplicitlySelectedTemplate && resume.templateId === tpl.id;
              return (
                <div
                  key={tpl.id}
                  onClick={() => {
                    setHasExplicitlySelectedTemplate(true);
                    updateField('templateId', tpl.id);
                  }}
                  className={`min-w-0 w-full group cursor-pointer bg-white dark:bg-slate-900 rounded-xl sm:rounded-2xl p-2.5 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-4 border-2 transition-colors ${
                    selected
                      ? 'border-teal-700 dark:border-teal-500'
                      : 'border-slate-200 dark:border-slate-800 hover:border-teal-700 dark:hover:border-teal-500 focus-within:border-teal-700 dark:focus-within:border-teal-500'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/70 p-1.5 sm:p-2">
                      <ResumePreviewSheet
                        resume={resume}
                        language={language}
                        templateOverride={tpl.id}
                        compact
                      />
                    </div>

                    <h2 className="font-display text-xs sm:text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {tpl.name[language]}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (activatingTemplateId) return;
                      setHasExplicitlySelectedTemplate(true);
                      setActivatingTemplateId(tpl.id);
                      updateField('templateId', tpl.id);
                      if (templateTimerRef.current !== null) {
                        window.clearTimeout(templateTimerRef.current);
                      }
                      templateTimerRef.current = window.setTimeout(() => {
                        templateTimerRef.current = null;
                        setActivatingTemplateId(null);
                        onChangeStep('heading');
                      }, 140);
                    }}
                    className={`w-full min-h-[32px] sm:min-h-[44px] py-1 sm:py-2 rounded-lg sm:rounded-xl text-[11px] sm:text-sm font-semibold transition-all active:scale-[0.99] active:bg-teal-900 dark:active:bg-teal-800 active:text-white ${
                      activatingTemplateId === tpl.id
                        ? 'bg-teal-900 dark:bg-teal-800 text-white shadow-inner'
                        : selected
                          ? 'bg-teal-700 hover:bg-teal-800 text-white'
                          : 'bg-slate-900 group-hover:bg-teal-700 hover:bg-teal-800 dark:bg-slate-100 dark:group-hover:bg-teal-600 dark:hover:bg-teal-700 text-white dark:text-slate-900 dark:group-hover:text-white'
                    }`}
                  >
                    {tr(language, '使用此模板', 'Use This Template', 'Gunakan Templat Ini')}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* STEPS 2–7 */}
      {step !== 'template' && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 print:block gap-6 items-start w-full min-w-0">
            {/* Left Column: Current Step Editor */}
            <div
              className={`no-print w-full min-w-0 ${
                step === 'finalize' ? 'lg:col-span-5' : 'lg:col-span-7'
              } space-y-5 ${
                step !== 'finalize' && mobilePane === 'preview' ? 'hidden lg:block' : 'block'
              }`}
            >
              {/* STEP 2: HEADING */}
              {step === 'heading' && (
                <section className="w-full min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl p-3.5 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 min-w-0">
                    <div className="w-full sm:w-auto sm:flex-1 min-w-0 space-y-1">
                      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                        {t.sections.contact}
                      </h2>
                      <p className="text-xs text-black dark:text-white leading-relaxed">
                        {tr(
                          language,
                          '带 * 为必填项，未填写时点击下一步将直接定位提醒',
                          'Required fields are marked *. Missing fields are highlighted inline.',
                          'Medan bertanda * adalah wajib dan mesti diisi dalam Bahasa Inggeris.',
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onChangeStep('template')}
                      className="self-start max-w-full min-w-0 min-h-[30px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-800 dark:text-slate-200 hover:border-teal-600"
                    >
                      <Briefcase className="w-3 h-3 shrink-0 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                      <span className="min-w-0 break-words">{targetJobDisplay}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Full Name */}
                    <div ref={registerFieldRef('fullName')} className="space-y-1.5">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-black dark:text-white">
                          {t.fields.fullName} *{' '}
                          {tr(language, '（仅限英文）', '(English only)', '(Bahasa Inggeris sahaja)')}
                        </span>
                        <input
                          type="text"
                          value={resume.fullName}
                          {...makeEnglishHandlers('fullName', (cleaned) =>
                            onChangeResume({ ...resume, fullName: cleaned }),
                          )}
                          placeholder="e.g., Alex Lin"
                          className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border text-sm placeholder:text-slate-400 focus:outline-none ${
                            fieldErrors.fullName
                              ? 'border-red-500 focus:border-red-600'
                              : 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                          }`}
                        />
                      </label>
                      {fieldErrors.fullName && (
                        <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.fullName}</span>
                        </p>
                      )}
                    </div>

                    {/* Email */}
                    <div ref={registerFieldRef('email')} className="space-y-1.5">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-black dark:text-white">
                          {t.fields.email} *
                        </span>
                        <input
                          type="email"
                          value={resume.email}
                          {...makeEnglishHandlers('email', (cleaned) =>
                            onChangeResume({ ...resume, email: cleaned }),
                          )}
                          placeholder="name@example.com"
                          className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border text-sm placeholder:text-slate-400 focus:outline-none ${
                            fieldErrors.email
                              ? 'border-red-500 focus:border-red-600'
                              : 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                          }`}
                        />
                      </label>
                      {fieldErrors.email && (
                        <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.email}</span>
                        </p>
                      )}
                    </div>

                    {/* Locked +60 Prefix Digits-Only Malaysian Phone */}
                    <div ref={registerFieldRef('phone')} className="space-y-1.5 sm:col-span-2">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-black dark:text-white">
                          {tr(
                            language,
                            '马来西亚手机号码 *（+60 不可更改，仅输入数字）',
                            'Malaysian Mobile Number * (Fixed +60, digits only)',
                            'Nombor Telefon Bimbit Malaysia * (+60 tetap, digit sahaja)',
                          )}
                        </span>
                        <div
                          className={`flex items-stretch rounded-xl overflow-hidden border bg-slate-50 dark:bg-slate-950 ${
                            fieldErrors.phone
                              ? 'border-red-500'
                              : 'border-slate-200 dark:border-slate-700 focus-within:border-teal-600'
                          }`}
                        >
                          <span
                            aria-label="Country code +60"
                            className="px-3.5 min-h-[44px] flex items-center bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-mono text-sm font-semibold select-none border-r border-slate-200 dark:border-slate-700"
                          >
                            +60
                          </span>
                          <input
                            type="tel"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={resume.phone}
                            onChange={(e) => handlePhoneChange(e.target.value)}
                            placeholder="123456789"
                            className="flex-1 min-w-0 w-full min-h-[44px] px-3.5 py-2 bg-transparent text-sm font-mono tabular-nums placeholder:text-slate-400 focus:outline-none"
                          />
                        </div>
                      </label>
                      {fieldErrors.phone ? (
                        <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.phone}</span>
                        </p>
                      ) : (
                        <p className="text-[11px] text-black dark:text-white">
                          {tr(
                            language,
                            '请输入 1 开头的 9–10 位数字（例如 123456789 或 1112345678）',
                            'Enter 9–10 digits starting with 1 (e.g., 123456789)',
                            'Masukkan 9–10 digit bermula dengan 1 (cth. 123456789)',
                          )}
                        </p>
                      )}
                    </div>

                    {/* City in Malaysia Dropdown */}
                    <div ref={registerFieldRef('malaysiaCity')} className="space-y-1.5">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-black dark:text-white">
                          {tr(language, '城市（马来西亚）*', 'City in Malaysia *', 'Bandar di Malaysia *')}
                        </span>
                        <select
                          value={resume.malaysiaCity}
                          onChange={(e) => updateField('malaysiaCity', e.target.value)}
                          className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border text-sm text-slate-900 dark:text-slate-100 focus:outline-none ${
                            fieldErrors.malaysiaCity
                              ? 'border-red-500 focus:border-red-600'
                              : 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                          }`}
                        >
                          <option value="">
                            {tr(
                              language,
                              '请选择马来西亚城市...',
                              'Select a city in Malaysia...',
                              'Pilih bandar di Malaysia...',
                            )}
                          </option>
                          {MALAYSIA_CITIES.map((c) => (
                            <option key={c.value} value={c.value}>
                              {c.label[language]}
                            </option>
                          ))}
                        </select>
                      </label>
                      {fieldErrors.malaysiaCity && (
                        <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.malaysiaCity}</span>
                        </p>
                      )}
                    </div>

                    {/* Work Arrangement Dropdown */}
                    <div ref={registerFieldRef('workMode')} className="space-y-1.5">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-black dark:text-white">
                          {tr(language, '办公偏好 *', 'Work Arrangement *', 'Susunan Kerja *')}
                        </span>
                        <select
                          value={resume.workMode}
                          onChange={(e) => updateField('workMode', e.target.value)}
                          className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border text-sm text-slate-900 dark:text-slate-100 focus:outline-none ${
                            fieldErrors.workMode
                              ? 'border-red-500 focus:border-red-600'
                              : 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                          }`}
                        >
                          <option value="">
                            {tr(
                              language,
                              '请选择办公偏好...',
                              'Select work arrangement...',
                              'Pilih susunan kerja...',
                            )}
                          </option>
                          {WORK_MODES.map((w) => (
                            <option key={w.value} value={w.value}>
                              {w.label[language]}
                            </option>
                          ))}
                        </select>
                      </label>
                      {fieldErrors.workMode && (
                        <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.workMode}</span>
                        </p>
                      )}
                    </div>

                    {/* Optional + Add GitHub / Portfolio */}
                    <div
                      ref={registerFieldRef('githubOrPortfolio')}
                      className="sm:col-span-2 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2"
                    >
                      {!resume.hasPortfolio ? (
                        <button
                          type="button"
                          onClick={() => updateField('hasPortfolio', true)}
                          className="min-h-[34px] sm:min-h-[44px] inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-600 text-[11px] sm:text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                          <span>
                            {tr(
                              language,
                              '添加 LinkedIn / 作品集链接（选填，有的话才放）',
                              'Add Portfolio / LinkedIn / Website Link (Optional)',
                              'Tambah Pautan Portfolio / LinkedIn (Pilihan)',
                            )}
                          </span>
                        </button>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-black dark:text-white">
                              {t.fields.github}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                clearFieldError('githubOrPortfolio');
                                onChangeResume({
                                  ...resume,
                                  hasPortfolio: false,
                                  githubOrPortfolio: '',
                                });
                              }}
                              className="inline-flex items-center gap-1 text-xs text-black dark:text-white hover:text-red-600"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{tr(language, '移除', 'Remove', 'Buang')}</span>
                            </button>
                          </div>
                          <input
                            type="text"
                            value={resume.githubOrPortfolio}
                            {...makeEnglishHandlers('githubOrPortfolio', (cleaned) =>
                              onChangeResume({ ...resume, githubOrPortfolio: cleaned }),
                            )}
                            placeholder={roleProfile.placeholders.portfolio}
                            className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border text-sm font-mono placeholder:text-slate-400 focus:outline-none ${
                              fieldErrors.githubOrPortfolio
                                ? 'border-red-500 focus:border-red-600'
                                : 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                            }`}
                          />
                          {fieldErrors.githubOrPortfolio && (
                            <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>{fieldErrors.githubOrPortfolio}</span>
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {/* STEP 3: EXPERIENCE + SCROLLABLE START-END DATE PICKER */}
              {step === 'experience' && (
                <div className="space-y-5">
                  <section className="w-full min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl p-3.5 sm:p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
                      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                        {t.sections.experience} *
                      </h2>
                      <button
                        type="button"
                        onClick={addExperience}
                        className="self-start sm:self-auto min-h-[32px] sm:min-h-[38px] inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600"
                      >
                        <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                        <span>{t.actions.addExperience}</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 sm:gap-2">
                      {resume.experiences.map((exp, idx) => (
                        <button
                          key={exp.id}
                          type="button"
                          onClick={() => setActiveExpId(exp.id)}
                          className={`min-h-[32px] sm:min-h-[38px] px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-medium border transition-colors ${
                            currentExp?.id === exp.id
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          #{idx + 1}{' '}
                          {exp.title
                            ? exp.title.slice(0, 18)
                            : tr(language, '未命名经历', 'Untitled', 'Tiada Tajuk')}
                        </button>
                      ))}
                    </div>

                    {currentExp && (
                      <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <div className="flex justify-end">
                          {resume.experiences.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeExperience(currentExp.id)}
                              className="text-xs text-black dark:text-white hover:text-red-600 inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{tr(language, '删除此段', 'Delete entry', 'Padam entri')}</span>
                            </button>
                          )}
                        </div>

                        {/* Title */}
                        <div ref={registerFieldRef(`expTitle-${currentExp.id}`)} className="space-y-1.5">
                          <label className="block space-y-1">
                            <span className="text-xs text-black dark:text-white">
                              {t.fields.expTitle} *{' '}
                              {tr(language, '（仅限英文）', '(English only)', '(Bahasa Inggeris sahaja)')}
                            </span>
                            <input
                              type="text"
                              value={currentExp.title}
                              {...makeEnglishHandlers(`expTitle-${currentExp.id}`, (cleaned) =>
                                updateExperience(currentExp.id, { title: cleaned }),
                              )}
                              placeholder={roleProfile.placeholders.expTitle}
                              className={`w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border text-sm placeholder:text-slate-400 focus:outline-none ${
                                fieldErrors[`expTitle-${currentExp.id}`]
                                  ? 'border-red-500 focus:border-red-600'
                                  : 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                              }`}
                            />
                          </label>
                          {fieldErrors[`expTitle-${currentExp.id}`] && (
                            <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>{fieldErrors[`expTitle-${currentExp.id}`]}</span>
                            </p>
                          )}
                        </div>

                        {/* Start Date - End Date (Scrollable Picker + Chronology Check) */}
                        <div ref={registerFieldRef(`expDate-${currentExp.id}`)} className="space-y-1.5">
                          <span className="block text-xs text-black dark:text-white">
                            {tr(
                              language,
                              '时间段 *（点击框体即可滑动选择开始与结束年月）',
                              'Time Period * (Click to scroll and pick Start & End Month/Year)',
                              'Tempoh Masa * (Klik untuk skrol dan pilih Bulan/Tahun Mula & Tamat)',
                            )}
                          </span>
                          <div className="flex items-center gap-2">
                            <MonthYearPicker
                              value={currentExp.startDate}
                              onChange={(val) =>
                                handleExpDateChange(currentExp, 'startDate', val)
                              }
                              placeholder={tr(language, '开始的时间', 'Start Date', 'Tarikh Mula')}
                              hasError={Boolean(fieldErrors[`expDate-${currentExp.id}`])}
                              language={language}
                              ariaLabel={tr(language, '选择开始时间', 'Select start date', 'Pilih tarikh mula')}
                            />
                            <span
                              aria-hidden="true"
                              className="text-slate-400 font-mono text-sm px-0.5 shrink-0"
                            >
                              -
                            </span>
                            <MonthYearPicker
                              value={currentExp.endDate}
                              onChange={(val) =>
                                handleExpDateChange(currentExp, 'endDate', val)
                              }
                              placeholder={tr(language, '结束的时间', 'End Date', 'Tarikh Tamat')}
                              allowPresent
                              alignRight
                              hasError={Boolean(fieldErrors[`expDate-${currentExp.id}`])}
                              language={language}
                              ariaLabel={tr(language, '选择结束时间', 'Select end date', 'Pilih tarikh tamat')}
                            />
                          </div>
                          {fieldErrors[`expDate-${currentExp.id}`] && (
                            <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>{fieldErrors[`expDate-${currentExp.id}`]}</span>
                            </p>
                          )}
                        </div>

                        {/* Organization */}
                        <div ref={registerFieldRef(`expOrg-${currentExp.id}`)} className="space-y-1.5">
                          <label className="block space-y-1">
                            <span className="text-xs text-black dark:text-white">
                              {t.fields.expOrg} *{' '}
                              {tr(language, '（仅限英文）', '(English only)', '(Bahasa Inggeris sahaja)')}
                            </span>
                            <input
                              type="text"
                              value={currentExp.organization}
                              {...makeEnglishHandlers(`expOrg-${currentExp.id}`, (cleaned) =>
                                updateExperience(currentExp.id, { organization: cleaned }),
                              )}
                              placeholder={roleProfile.placeholders.expOrg}
                              className={`w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border text-sm placeholder:text-slate-400 focus:outline-none ${
                                fieldErrors[`expOrg-${currentExp.id}`]
                                  ? 'border-red-500 focus:border-red-600'
                                  : 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                              }`}
                            />
                          </label>
                          {fieldErrors[`expOrg-${currentExp.id}`] && (
                            <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>{fieldErrors[`expOrg-${currentExp.id}`]}</span>
                            </p>
                          )}
                        </div>

                        {/* Plain Notes + AI Polish */}
                        <div ref={registerFieldRef(`expRaw-${currentExp.id}`)} className="space-y-2">
                          <label className="block space-y-1">
                            <span className="text-xs font-medium text-teal-800 dark:text-teal-300">
                              {language === 'zh'
                                ? '用简单英文写下你做了什么（系统会帮你润色为专业英文要点）'
                                : language === 'ms'
                                  ? 'Tulis secara ringkas dalam Bahasa Inggeris apa yang anda lakukan (boleh dikemas menjadi poin Bahasa Inggeris profesional)'
                                  : t.fields.expRaw}
                            </span>
                            <textarea
                              rows={2}
                              value={currentExp.rawNotes}
                              {...makeEnglishHandlers(`expRaw-${currentExp.id}`, (cleaned) =>
                                updateExperience(currentExp.id, { rawNotes: cleaned }),
                              )}
                              placeholder={roleProfile.placeholders.expRaw}
                              className={`w-full px-3.5 py-2 rounded-xl bg-teal-50/40 dark:bg-teal-950/20 border text-sm placeholder:text-slate-400 focus:outline-none ${
                                fieldErrors[`expRaw-${currentExp.id}`]
                                  ? 'border-red-500 focus:border-red-600'
                                  : 'border-teal-200/80 dark:border-teal-900 focus:border-teal-600'
                              }`}
                            />
                          </label>
                          {fieldErrors[`expRaw-${currentExp.id}`] && (
                            <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>{fieldErrors[`expRaw-${currentExp.id}`]}</span>
                            </p>
                          )}
                          <div className="flex flex-wrap gap-1.5 sm:gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                runAiAssist(
                                  'polish_bullets',
                                  currentExp.rawNotes || currentExp.bullets.join('\n'),
                                  currentExp.id,
                                )
                              }
                              disabled={loadingMode !== null}
                              className="min-h-[32px] sm:min-h-[38px] inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] sm:text-xs font-medium disabled:opacity-60"
                            >
                              {loadingMode === `polish_bullets-${currentExp.id}` ? (
                                <Loader2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                              )}
                              <span>{t.actions.aiPolish}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                runAiAssist(
                                  'strengths_translate',
                                  currentExp.rawNotes || currentExp.title,
                                  currentExp.id,
                                )
                              }
                              disabled={loadingMode !== null}
                              className="min-h-[32px] sm:min-h-[38px] inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200"
                            >
                              <Wand2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                              <span>{t.actions.aiTranslate}</span>
                            </button>
                          </div>
                        </div>

                        {/* Bullets */}
                        <div ref={registerFieldRef(`expBullets-${currentExp.id}`)} className="space-y-1.5">
                          <label className="block space-y-1">
                            <span className="text-xs text-black dark:text-white">
                              {t.fields.expBullets} *{' '}
                              {tr(language, '（仅限英文）', '(English only)', '(Bahasa Inggeris sahaja)')}
                            </span>
                            <textarea
                              rows={4}
                              value={currentExp.bullets.join('\n')}
                              {...makeEnglishHandlers(`expBullets-${currentExp.id}`, (cleaned) =>
                                updateExperience(currentExp.id, {
                                  bullets: cleaned.split('\n'),
                                }),
                              )}
                              placeholder={roleProfile.placeholders.expBullets}
                              className={`w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border text-sm leading-relaxed placeholder:text-slate-400 focus:outline-none ${
                                fieldErrors[`expBullets-${currentExp.id}`]
                                  ? 'border-red-500 focus:border-red-600'
                                  : 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                              }`}
                            />
                          </label>
                          {fieldErrors[`expBullets-${currentExp.id}`] && (
                            <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>{fieldErrors[`expBullets-${currentExp.id}`]}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </section>

                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                    <div className="space-y-0.5">
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {tr(
                          language,
                          `一键点选「${targetJobDisplay}」常用要点（点击后自动填入英文）`,
                          `Click to Add Pre-Written Bullets (${targetJobDisplay})`,
                          `Klik untuk Tambah Poin Sedia Ada (${targetJobDisplay})`,
                        )}
                      </h3>
                      {language !== 'en' && (
                        <p className="text-xs text-black dark:text-white">
                          {tr(
                            language,
                            '你可以直接阅读中文含义点选，系统会自动把对应的专业英文条目写入简历。',
                            '',
                            'Anda boleh membaca maksudnya dalam Bahasa Melayu dan klik — sistem akan memasukkan ayat Bahasa Inggeris profesional ke dalam resume anda.',
                          )}
                        </p>
                      )}
                    </div>
                    <div className="space-y-2">
                      {roleProfile.bullets.en.map((enBullet, idx) => {
                        const displayText =
                          language === 'zh'
                            ? roleProfile.bullets.zh[idx] || enBullet
                            : language === 'ms'
                              ? roleProfile.bullets.ms[idx] || enBullet
                              : enBullet;
                        const added = currentExp?.bullets.some((b) => b.trim() === enBullet.trim());
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => togglePrewrittenBullet(enBullet)}
                            className={`w-full text-left p-3 rounded-xl border text-xs sm:text-sm flex items-start gap-3 transition-colors ${
                              added
                                ? 'bg-teal-50/80 dark:bg-teal-950/40 border-teal-500 text-teal-900 dark:text-teal-200'
                                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-500'
                            }`}
                          >
                            <span
                              className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                                added
                                  ? 'bg-teal-700 border-teal-700 text-white'
                                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600'
                              }`}
                            >
                              {added ? (
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </span>
                            <div className="space-y-1 min-w-0">
                              <p className="leading-relaxed">{displayText}</p>
                              {language !== 'en' && (
                                <p className="text-[11px] font-mono text-black dark:text-white leading-snug">
                                  → {enBullet}
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Optional Projects Section */}
                  <section
                    ref={registerFieldRef('projects')}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3"
                  >
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(resume.includeProjects)}
                        onChange={(e) => updateField('includeProjects', e.target.checked)}
                        className="mt-1 w-4 h-4 accent-teal-700 rounded"
                      />
                      <div className="space-y-0.5">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {tr(
                            language,
                            '添加「项目经验 (Projects)」栏目（选填）',
                            'Include a Projects Section (Optional)',
                            'Sertakan Bahagian Projek (Pilihan)',
                          )}
                        </span>
                        <p className="text-xs text-black dark:text-white">
                          {roleProfile.projectsRelevantByDefault
                            ? tr(
                                language,
                                '推荐用于当前岗位（如个人/学校项目），如果暂时没有也可以不勾选。',
                                'Helpful for this role if you have school or personal projects—skip if not applicable.',
                                'Disyorkan untuk jawatan ini jika anda ada projek sekolah/peribadi—abaikan jika tidak berkenaan.',
                              )
                            : tr(
                                language,
                                '完全选填：如果所申请工作不需要单独项目栏目，可以保持未勾选。',
                                'Completely optional—leave unchecked if not needed for your target job.',
                                'Sepenuhnya pilihan—biarkan tidak ditanda jika tidak diperlukan.',
                              )}
                        </p>
                      </div>
                    </label>

                    {resume.includeProjects && (
                      <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <textarea
                          rows={3}
                          value={resume.projects || ''}
                          {...makeEnglishHandlers('projects', (cleaned) =>
                            onChangeResume({ ...resume, projects: cleaned }),
                          )}
                          placeholder={roleProfile.placeholders.projects}
                          className={`w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border text-sm placeholder:text-slate-400 focus:outline-none ${
                            fieldErrors.projects
                              ? 'border-red-500 focus:border-red-600'
                              : 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                          }`}
                        />
                        {fieldErrors.projects && (
                          <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{fieldErrors.projects}</span>
                          </p>
                        )}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* STEP 4: EDUCATION + OPTIONAL CERTIFICATIONS + OPTIONAL ACHIEVEMENTS + LANGUAGES */}
              {step === 'education' && (
                <div className="space-y-5">
                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {tr(
                        language,
                        '04. 学历、职业证书与个人成就',
                        '04. Education, Certifications & Achievements',
                        '04. Pendidikan, Sijil & Pencapaian',
                      )}
                    </h2>

                    <div ref={registerFieldRef('education')} className="space-y-1.5">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-black dark:text-white">
                          {t.fields.education} *{' '}
                          {tr(language, '（仅限英文）', '(English only)', '(Bahasa Inggeris sahaja)')}
                        </span>
                        <input
                          type="text"
                          value={resume.education}
                          {...makeEnglishHandlers('education', (cleaned) =>
                            onChangeResume({ ...resume, education: cleaned }),
                          )}
                          placeholder={roleProfile.placeholders.education}
                          className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border text-sm placeholder:text-slate-400 focus:outline-none ${
                            fieldErrors.education
                              ? 'border-red-500 focus:border-red-600'
                              : 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                          }`}
                        />
                      </label>
                      {fieldErrors.education && (
                        <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.education}</span>
                        </p>
                      )}
                    </div>

                    {/* Optional Certifications */}
                    <div ref={registerFieldRef('certifications')} className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={resume.includeCertifications !== false}
                          onChange={(e) => updateField('includeCertifications', e.target.checked)}
                          className="w-4 h-4 accent-teal-700 rounded"
                        />
                        <span className="text-xs font-medium text-black dark:text-white">
                          {tr(
                            language,
                            '证书与培训证明（选填，仅限英文）',
                            'Certifications & Training (Optional)',
                            'Sijil & Latihan (Pilihan, Bahasa Inggeris sahaja)',
                          )}
                        </span>
                      </label>
                      {resume.includeCertifications !== false && (
                        <input
                          type="text"
                          value={resume.certifications}
                          {...makeEnglishHandlers('certifications', (cleaned) =>
                            onChangeResume({ ...resume, certifications: cleaned }),
                          )}
                          placeholder={roleProfile.placeholders.certifications}
                          className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border text-sm placeholder:text-slate-400 focus:outline-none ${
                            fieldErrors.certifications
                              ? 'border-red-500 focus:border-red-600'
                              : 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                          }`}
                        />
                      )}
                      {fieldErrors.certifications && (
                        <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.certifications}</span>
                        </p>
                      )}
                    </div>

                    {/* Optional Achievements */}
                    <div ref={registerFieldRef('achievements')} className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(resume.includeAchievements)}
                          onChange={(e) => updateField('includeAchievements', e.target.checked)}
                          className="w-4 h-4 accent-teal-700 rounded"
                        />
                        <span className="text-xs font-medium text-black dark:text-white">
                          {tr(
                            language,
                            '个人成就 / 奖项记录（选填，仅限英文）',
                            'Include Achievements & Awards Section (Optional)',
                            'Sertakan Bahagian Pencapaian & Anugerah (Pilihan)',
                          )}
                        </span>
                      </label>
                      {resume.includeAchievements && (
                        <textarea
                          rows={2}
                          value={resume.achievements || ''}
                          {...makeEnglishHandlers('achievements', (cleaned) =>
                            onChangeResume({ ...resume, achievements: cleaned }),
                          )}
                          placeholder={roleProfile.placeholders.achievements}
                          className={`w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border text-sm placeholder:text-slate-400 focus:outline-none ${
                            fieldErrors.achievements
                              ? 'border-red-500 focus:border-red-600'
                              : 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                          }`}
                        />
                      )}
                      {fieldErrors.achievements && (
                        <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{fieldErrors.achievements}</span>
                        </p>
                      )}
                    </div>
                  </section>

                  {/* Separated Language Proficiency Builder */}
                  <section
                    ref={registerFieldRef('languages')}
                    className="w-full min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl p-3.5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
                      <div className="w-full sm:w-auto sm:flex-1 min-w-0">
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                          {tr(
                            language,
                            '语言能力 *（必须至少添加 1 项，选择语言与等级）',
                            'Language Proficiency * (At least 1 required)',
                            'Penguasaan Bahasa * (Sekurang-kurangnya 1 diperlukan)',
                          )}
                        </h3>
                        <p className="text-xs text-black dark:text-white leading-relaxed">
                          {tr(
                            language,
                            '点开下拉菜单选择语言与熟练度或考试等级（如 MUET / IELTS）',
                            'Click each dropdown to choose a language and your grade/proficiency (e.g. MUET / IELTS)',
                            'Klik menu lungsur untuk memilih bahasa dan tahap penguasaan atau gred peperiksaan (seperti MUET / IELTS)',
                          )}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={addLanguageEntry}
                        className="self-start sm:self-auto min-h-[32px] sm:min-h-[40px] inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[11px] sm:text-xs font-medium transition-colors"
                      >
                        <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                        <span>{tr(language, '添加语言', 'Add Language', 'Tambah Bahasa')}</span>
                      </button>
                    </div>

                    {(resume.languages || []).length === 0 ? (
                      <button
                        type="button"
                        onClick={addLanguageEntry}
                        className="w-full min-h-[40px] sm:min-h-[52px] px-3 sm:px-4 py-2 sm:py-3 rounded-lg sm:rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-600 text-[11px] sm:text-sm text-black dark:text-white flex items-center justify-center gap-1.5 sm:gap-2 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                        <span>
                          {tr(
                            language,
                            '点击添加第一项语言能力（如英语、中文、马来语）',
                            'Click to add your first language (e.g., English, Mandarin, Bahasa Melayu)',
                            'Klik untuk menambah bahasa pertama anda (cth. Bahasa Inggeris, Bahasa Melayu, Mandarin)',
                          )}
                        </span>
                      </button>
                    ) : (
                      <div className="space-y-4 divide-y divide-slate-200 dark:divide-slate-800">
                        {(resume.languages || []).map((langItem, idx) => {
                          const hasKnownLanguage = LANGUAGE_OPTIONS.some(
                            (opt) => opt.value === langItem.languageName,
                          );
                          const hasKnownGrade = LANGUAGE_GRADES.some(
                            (g) => g.value === langItem.grade,
                          );
                          return (
                            <div key={langItem.id} className={idx > 0 ? 'pt-4 space-y-3' : 'space-y-3'}>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-mono text-black dark:text-white tabular-nums">
                                  {tr(language, `语言 #${idx + 1}`, `Language #${idx + 1}`, `Bahasa #${idx + 1}`)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => removeLanguageEntry(langItem.id)}
                                  className="inline-flex items-center gap-1 text-xs text-black dark:text-white hover:text-red-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>{tr(language, '移除', 'Remove', 'Buang')}</span>
                                </button>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full min-w-0">
                                {/* Language Dropdown */}
                                <label className="block w-full min-w-0 space-y-1.5">
                                  <span className="block text-xs font-medium text-black dark:text-white">
                                    {tr(language, '1. 选择语言 (Select Language)', '1. Select Language', '1. Pilih Bahasa')}
                                  </span>
                                  <select
                                    value={langItem.languageName}
                                    onChange={(e) =>
                                      updateLanguageEntry(langItem.id, { languageName: e.target.value })
                                    }
                                    className={`w-full min-w-0 max-w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border text-sm text-slate-900 dark:text-slate-100 focus:outline-none ${
                                      fieldErrors.languages && !langItem.languageName
                                        ? 'border-red-500 focus:border-red-600'
                                        : 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                                    }`}
                                  >
                                    <option value="">
                                      {tr(
                                        language,
                                        '请选择语言...',
                                        'Select language...',
                                        'Pilih bahasa...',
                                      )}
                                    </option>
                                    {!hasKnownLanguage && langItem.languageName && (
                                      <option value={langItem.languageName}>{langItem.languageName}</option>
                                    )}
                                    {LANGUAGE_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label[language]}
                                      </option>
                                    ))}
                                  </select>
                                </label>

                                {/* Grade Dropdown */}
                                <label className="block w-full min-w-0 space-y-1.5">
                                  <span className="block text-xs font-medium text-black dark:text-white">
                                    {tr(
                                      language,
                                      '2. 选择等级 (Select Grade)',
                                      '2. Select Grade / Proficiency',
                                      '2. Pilih Gred / Tahap Penguasaan',
                                    )}
                                  </span>
                                  <select
                                    value={langItem.grade}
                                    onChange={(e) =>
                                      updateLanguageEntry(langItem.id, { grade: e.target.value })
                                    }
                                    className={`w-full min-w-0 max-w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border text-sm text-slate-900 dark:text-slate-100 focus:outline-none ${
                                      fieldErrors.languages && !langItem.grade
                                        ? 'border-red-500 focus:border-red-600'
                                        : 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                                    }`}
                                  >
                                    <option value="">
                                      {tr(
                                        language,
                                        '请选择等级...',
                                        'Select grade...',
                                        'Pilih gred...',
                                      )}
                                    </option>
                                    {!hasKnownGrade && langItem.grade && (
                                      <option value={langItem.grade}>{langItem.grade}</option>
                                    )}
                                    {LANGUAGE_GRADES.map((g) => (
                                      <option key={g.value} value={g.value}>
                                        {g.label[language]}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                              </div>
                            </div>
                          );
                        })}

                        <div className="pt-3">
                          <button
                            type="button"
                            onClick={addLanguageEntry}
                            className="min-h-[32px] sm:min-h-[40px] inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1 sm:py-2 rounded-lg sm:rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-600 text-[11px] sm:text-xs font-medium text-teal-700 dark:text-teal-400"
                          >
                            <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                            <span>
                              {tr(language, '继续添加其他语言', 'Add Another Language', 'Tambah Bahasa Lain')}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}

                    {fieldErrors.languages && (
                      <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{fieldErrors.languages}</span>
                      </p>
                    )}
                  </section>
                </div>
              )}

              {/* STEP 5: SKILLS & TOOLS (A. Selected Skills, B. Recommended Skills & Tools, C. Add Your Own Skill) */}
              {step === 'skills' && (() => {
                const SELECTED_PREVIEW_LIMIT = 8;
                const hasMoreSelected = selectedSkillItems.length > SELECTED_PREVIEW_LIMIT;
                const visibleSelectedItems =
                  showAllSelectedSkills || !hasMoreSelected
                    ? selectedSkillItems
                    : selectedSkillItems.slice(0, SELECTED_PREVIEW_LIMIT);
                const hasJobPrepSuggestions =
                  Boolean(validJobPrep) && jobPrepSuggestions.keywords.length > 0;
                const hasAiSkillSuggestions = Boolean(
                  aiResult?.result.recommendedSkills && aiResult.result.recommendedSkills.length > 0,
                );

                return (
                <section
                  ref={registerFieldRef('skills')}
                  className="w-full min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl p-4 sm:p-6 space-y-6"
                >
                  {/* Step Header + AI Suggestions Trigger */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 min-w-0">
                    <div className="w-full sm:w-auto sm:flex-1 min-w-0 space-y-1">
                      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                        {t.sections.skills} *
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {tr(
                          language,
                          `查看你已选择的技能，或从下方「${targetJobDisplay}」推荐与自定义输入中添加（至少 1 项）。`,
                          `Review your selected skills or add recommendations for ${targetJobDisplay} below (at least 1 required).`,
                          `Semak kemahiran pilihan anda atau tambah cadangan untuk ${targetJobDisplay} di bawah (sekurang-kurangnya 1 diperlukan).`,
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => runAiAssist('job_suggestions')}
                      disabled={loadingMode !== null}
                      className="self-start sm:self-auto min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold disabled:opacity-60 shrink-0 transition-colors"
                    >
                      {loadingMode === 'job_suggestions' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {tr(language, 'AI 职位技能建议', 'Get Job Suggestions', 'Cadangan Kemahiran')}
                      </span>
                    </button>
                  </div>

                  {/* Calm Action Feedback */}
                  {skillFeedback && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200"
                    >
                      <span>{skillFeedback}</span>
                      <button
                        type="button"
                        onClick={() => setSkillFeedback(null)}
                        aria-label={tr(language, '关闭提示', 'Dismiss message', 'Tutup mesej')}
                        className="min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 shrink-0"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  {/* Area A: Your Selected Skills */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <h3 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                          {tr(language, '已选技能', 'Your Selected Skills', 'Kemahiran Dipilih')}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {tr(
                            language,
                            '以下技能和工具会显示在你的简历中；点击任意已选技能即可移除。',
                            'These skills will appear on your resume. Click any selected item to remove it.',
                            'Kemahiran ini akan dipaparkan pada resume anda. Klik mana-mana item untuk membuangnya.',
                          )}
                        </p>
                      </div>
                      <span className="text-xs sm:text-sm font-semibold text-teal-800 dark:text-teal-300 tabular-nums shrink-0">
                        {tr(
                          language,
                          `已选 ${selectedSkillItems.length} 项`,
                          `${selectedSkillItems.length} selected`,
                          `${selectedSkillItems.length} dipilih`,
                        )}
                      </span>
                    </div>

                    {selectedSkillItems.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                        {tr(
                          language,
                          '尚未选择任何技能。请从下方的推荐列表中点击 + 添加，或自行输入。',
                          'No skills selected yet. Click + on any recommendation below or add your own skill.',
                          'Belum ada kemahiran dipilih. Klik + pada cadangan di bawah atau tambah sendiri.',
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap gap-2">
                          {visibleSelectedItems.map((item) => (
                            <button
                              key={`selected-${item.normalizedKey}`}
                              type="button"
                              onClick={() => handleRemoveSelectedSkill(item.label)}
                              aria-label={tr(
                                language,
                                `移除 ${item.label}`,
                                `Remove ${item.label}`,
                                `Buang ${item.label}`,
                              )}
                              title={tr(
                                language,
                                `点击移除 ${item.label}`,
                                `Click to remove ${item.label}`,
                                `Klik untuk buang ${item.label}`,
                              )}
                              className="min-h-[38px] max-w-full px-3 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-300 dark:border-teal-700 hover:bg-teal-100/80 dark:hover:bg-teal-900/50 hover:border-teal-500 text-teal-950 dark:text-teal-100 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-teal-600 cursor-pointer"
                            >
                              <Check
                                className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="break-words">{item.label}</span>
                              <X
                                className="w-3.5 h-3.5 text-teal-700/80 dark:text-teal-300/80 shrink-0"
                                aria-hidden="true"
                              />
                            </button>
                          ))}
                        </div>

                        {hasMoreSelected && (
                          <button
                            type="button"
                            onClick={() => setShowAllSelectedSkills((prev) => !prev)}
                            aria-expanded={showAllSelectedSkills}
                            className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-teal-800 dark:text-teal-300 hover:underline focus-visible:outline-2 focus-visible:outline-teal-600 rounded"
                          >
                            {showAllSelectedSkills ? (
                              <>
                                <ChevronUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>{tr(language, '收起部分', 'Show Less', 'Tunjukkan Sedikit')}</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>
                                  {tr(
                                    language,
                                    `显示全部 (${selectedSkillItems.length})`,
                                    `Show All (${selectedSkillItems.length})`,
                                    `Tunjukkan Semua (${selectedSkillItems.length})`,
                                  )}
                                </span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}

                    {fieldErrors.skills && (
                      <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{fieldErrors.skills}</span>
                      </p>
                    )}
                  </div>

                  {/* Area B: Recommended Skills & Tools */}
                  <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
                    <div className="space-y-1">
                      <h3 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                        {tr(language, '推荐技能与工具', 'Recommended Skills & Tools', 'Kemahiran & Alatan Disyorkan')}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed break-words">
                        {tr(
                          language,
                          `基于目标职位：${targetJobDisplay}`,
                          `Based on: ${targetJobDisplay}`,
                          `Berdasarkan: ${targetJobDisplay}`,
                        )}
                        {hasJobPrepSuggestions && (
                          <span>
                            {' · '}
                            {tr(
                              language,
                              `已包含个性化求职准备 (${validJobPrep!.jobTitle})`,
                              `Includes Saved Job Preparation (${validJobPrep!.jobTitle})`,
                              `Termasuk Persediaan Kerja (${validJobPrep!.jobTitle})`,
                            )}
                          </span>
                        )}
                        {hasAiSkillSuggestions && (
                          <span>
                            {' · '}
                            {tr(language, '已包含 AI 建议', 'Includes AI suggestions', 'Termasuk cadangan AI')}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {tr(
                          language,
                          '点击带 + 的项目即可加入上方已选技能。',
                          'Click any item with + to add it to Your Selected Skills above.',
                          'Klik mana-mana item bertanda + untuk menambahkannya ke Kemahiran Dipilih.',
                        )}
                      </p>
                    </div>

                    {/* 1. Recommended Skills */}
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-baseline gap-2 min-w-0">
                          <h4 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {tr(language, '1. 推荐技能', '1. Recommended Skills', '1. Kemahiran Disyorkan')}
                          </h4>
                          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            · {recommendedSkills.length}
                          </span>
                        </div>
                        {recommendedSkills.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleAddAllRecommended('core')}
                            className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-teal-800 dark:text-teal-300 hover:border-teal-600 hover:bg-teal-50/50 dark:hover:bg-teal-950/30 whitespace-nowrap transition-colors"
                          >
                            {tr(language, '全部添加', 'Add All', 'Tambah Semua')}
                          </button>
                        )}
                      </div>

                      {recommendedSkills.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {recommendedSkills.map((option) => (
                            <button
                              key={`rec-core-${option.normalizedKey}`}
                              type="button"
                              onClick={() => handleAddRecommendedSkill('core', option.label)}
                              className="min-h-[38px] max-w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:border-teal-600 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-teal-600"
                            >
                              <Plus
                                className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="break-words">{option.label}</span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {tr(
                            language,
                            '当前推荐的核心技能已全部添加。',
                            'All recommended skills for this role are already selected.',
                            'Semua kemahiran disyorkan untuk jawatan ini telah dipilih.',
                          )}
                        </p>
                      )}
                    </div>

                    {/* 2. Recommended Tools */}
                    <div className="pt-2 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-baseline gap-2 min-w-0">
                          <h4 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {tr(language, '2. 推荐工具', '2. Recommended Tools', '2. Alatan Disyorkan')}
                          </h4>
                          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            · {recommendedTools.length}
                          </span>
                        </div>
                        {recommendedTools.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleAddAllRecommended('tools')}
                            className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-teal-800 dark:text-teal-300 hover:border-teal-600 hover:bg-teal-50/50 dark:hover:bg-teal-950/30 whitespace-nowrap transition-colors"
                          >
                            {tr(language, '全部添加', 'Add All', 'Tambah Semua')}
                          </button>
                        )}
                      </div>

                      {recommendedTools.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {recommendedTools.map((option) => (
                            <button
                              key={`rec-tool-${option.normalizedKey}`}
                              type="button"
                              onClick={() => handleAddRecommendedSkill('tools', option.label)}
                              className="min-h-[38px] max-w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:border-teal-600 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-teal-600"
                            >
                              <Plus
                                className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="break-words">{option.label}</span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {tr(
                            language,
                            '当前推荐的工具与系统已全部添加。',
                            'All recommended tools for this role are already selected.',
                            'Semua alat disyorkan untuk jawatan ini telah dipilih.',
                          )}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Area C: Add Your Own Skill */}
                  <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="space-y-0.5">
                      <h3 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                        {tr(language, '添加自定义技能', 'Add Your Own Skill', 'Tambah Kemahiran Sendiri')}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {tr(
                          language,
                          '选择分类并输入英文技能名称，点击「添加」即可加入已选技能。',
                          'Choose a category, type a skill or tool in English, then click Add.',
                          'Pilih kategori, taip kemahiran atau alat dalam Bahasa Inggeris, kemudian klik Tambah.',
                        )}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        aria-label={tr(language, '技能分类', 'Skill Category', 'Kategori Kemahiran')}
                        value={customSkillCategory}
                        onChange={(e) => setCustomSkillCategory(e.target.value as 'core' | 'tools')}
                        className="min-h-[44px] sm:min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                      >
                        <option value="core">
                          {tr(language, '核心技能', 'Core Skill', 'Kemahiran Teras')}
                        </option>
                        <option value="tools">
                          {tr(language, '工具与系统', 'Tool / System', 'Alat / Sistem')}
                        </option>
                      </select>
                      <input
                        type="text"
                        aria-label={tr(language, '输入自定义技能（英文）', 'Custom skill (English only)', 'Kemahiran tersuai (Bahasa Inggeris sahaja)')}
                        value={customSkillInput}
                        {...makeEnglishHandlers('customSkill', (cleaned) =>
                          setCustomSkillInput(cleaned),
                        )}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomSkill();
                          }
                        }}
                        placeholder="e.g., Cash Register, Canva, Customer Follow-Up"
                        className="w-full sm:w-auto sm:flex-1 min-w-0 min-h-[44px] sm:min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomSkill}
                        className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px] px-4 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{tr(language, '添加', 'Add', 'Tambah')}</span>
                      </button>
                    </div>
                    {fieldErrors.customSkill && (
                      <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{fieldErrors.customSkill}</span>
                      </p>
                    )}
                  </div>

                  {/* Work Style Preference Checkbox + Direct Editable Input */}
                  <div
                    ref={registerFieldRef('workStyleNote')}
                    className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <label className="flex items-center gap-2.5 sm:gap-3 min-h-[34px] sm:min-h-[44px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={resume.includeWorkStyleNote}
                        onChange={(e) => updateField('includeWorkStyleNote', e.target.checked)}
                        className="w-4 h-4 accent-teal-700 rounded"
                      />
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                        {tr(
                          language,
                          '工作方式偏好说明（勾选后可在下方直接填写，简历将自动生成此栏）',
                          'Work Style Preference (check to write directly; adds titled section to CV)',
                          'Keutamaan Gaya Kerja (tanda untuk menulis terus; menambah bahagian khas dalam CV)',
                        )}
                      </span>
                    </label>

                    {resume.includeWorkStyleNote && (
                      <div className="space-y-2.5">
                        <div className="space-y-1.5">
                          <p className="text-xs font-medium text-black dark:text-white">
                            {tr(
                              language,
                              '一键点选中文习惯（点击自动填入英文说明）：',
                              'Quick English Presets:',
                              'Pilihan Pantas Bahasa Melayu (klik untuk mengisi teks Inggeris):',
                            )}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {WORK_STYLE_PRESETS.map((preset) => {
                              const selected = resume.workStyleNote.includes(preset.enText);
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() => {
                                    clearFieldError('workStyleNote');
                                    const nextText = selected
                                      ? resume.workStyleNote
                                          .replace(preset.enText, '')
                                          .replace(/\s{2,}/g, ' ')
                                          .trim()
                                      : [resume.workStyleNote.trim(), preset.enText]
                                          .filter(Boolean)
                                          .join(' ');
                                    onChangeResume({ ...resume, workStyleNote: nextText });
                                  }}
                                  className={`min-h-[30px] sm:min-h-[36px] px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-lg sm:rounded-xl border text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 transition-colors ${
                                    selected
                                      ? 'bg-teal-700 text-white border-teal-700'
                                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-teal-600'
                                  }`}
                                >
                                  {selected ? (
                                    <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                                  ) : (
                                    <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                                  )}
                                  <span>{preset.label[language]}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-xs font-medium text-teal-800 dark:text-teal-300">
                            {tr(
                              language,
                              '英文工作方式偏好说明（仅限英文，简历将自动显示 Work Style Preference）：',
                              'Write your Work Style Preference:',
                              'Tulis Keutamaan Gaya Kerja anda (Bahasa Inggeris sahaja):',
                            )}
                          </label>
                          <textarea
                            rows={3}
                            value={resume.workStyleNote}
                            {...makeEnglishHandlers('workStyleNote', (cleaned) =>
                              onChangeResume({ ...resume, workStyleNote: cleaned }),
                            )}
                            placeholder="e.g., Thrives with clear written checklists, step-by-step routines, and calm team communication."
                            className={`w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border text-sm placeholder:text-slate-400 focus:outline-none ${
                              fieldErrors.workStyleNote
                                ? 'border-red-500 focus:border-red-600'
                                : 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                            }`}
                          />
                          {fieldErrors.workStyleNote && (
                            <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>{fieldErrors.workStyleNote}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </section>
                );
              })()}

              {/* STEP 6: SUMMARY */}
              {step === 'summary' && (
                <section
                  ref={registerFieldRef('summary')}
                  className="w-full min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl p-3.5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {t.sections.summary} *{' '}
                      {tr(language, '（仅限英文）', '', '(Bahasa Inggeris sahaja)')}
                    </h2>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => runAiAssist('job_suggestions')}
                        disabled={loadingMode !== null}
                        className="min-h-[32px] sm:min-h-[40px] inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-teal-600 text-slate-800 dark:text-slate-200 text-[11px] sm:text-xs font-medium disabled:opacity-60"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                        <span>{tr(language, '职位定制建议', 'Job Suggestions', 'Cadangan Jawatan')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => runAiAssist('generate_summary')}
                        disabled={loadingMode !== null}
                        className="min-h-[32px] sm:min-h-[40px] inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[11px] sm:text-xs font-medium disabled:opacity-60"
                      >
                        {loadingMode === 'generate_summary' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{t.actions.aiSummary}</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <textarea
                      rows={4}
                      value={resume.summary}
                      {...makeEnglishHandlers('summary', (cleaned) =>
                        onChangeResume({ ...resume, summary: cleaned }),
                      )}
                      placeholder={roleProfile.placeholders.summary}
                      className={`w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border text-sm leading-relaxed placeholder:text-slate-400 focus:outline-none ${
                        fieldErrors.summary
                          ? 'border-red-500 focus:border-red-600'
                          : 'border-slate-200 dark:border-slate-700 focus:border-teal-600'
                      }`}
                    />
                    {fieldErrors.summary && (
                      <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{fieldErrors.summary}</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <p className="text-xs font-medium text-black dark:text-white">
                      {tr(
                        language,
                        `或点击下方「${targetJobDisplay}」推荐职业概述（点击后会自动转换为专业英文填入）：`,
                        `Or click to apply a starter summary (${targetJobDisplay}):`,
                        `Atau klik cadangan ringkasan kerjaya (${targetJobDisplay}) di bawah (dimasukkan dalam Bahasa Inggeris profesional):`,
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={() => updateField('summary', roleProfile.summary.en)}
                      className="w-full text-left p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 hover:border-teal-600 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed space-y-1.5"
                    >
                      <p>
                        {language === 'zh'
                          ? roleProfile.summary.zh
                          : language === 'ms'
                            ? roleProfile.summary.ms
                            : roleProfile.summary.en}
                      </p>
                      {language !== 'en' && (
                        <p className="text-[11px] font-mono text-black dark:text-white leading-snug">
                          → {roleProfile.summary.en}
                        </p>
                      )}
                    </button>
                  </div>
                </section>
              )}

              {/* STEP 7: FINALIZE & EXPORT */}
              {step === 'finalize' && (
                <section className="w-full min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl p-3.5 sm:p-6 space-y-5">
                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {tr(
                        language,
                        '最终检查与导出 PDF',
                        'Finalize & Export Resume PDF',
                        'Semakan Akhir & Eksport PDF Resume',
                      )}
                    </h2>
                    <p className="text-xs text-black dark:text-white">
                      {tr(
                        language,
                        '可随时切换排版模板或配色，点击打印/导出 PDF 将自动下载 PDF 文件到你的设备并打开打印画面',
                        'Switch templates or colors anytime; clicking Print / Save PDF automatically downloads the PDF to your device',
                        'Tukar templat atau warna bila-bila masa; klik Cetak / Simpan PDF untuk memuat turun PDF secara automatik ke peranti anda',
                      )}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-black dark:text-white">
                      {tr(language, '切换模板排版', 'Switch Template', 'Tukar Templat')}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {RESUME_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => updateField('templateId', tpl.id as ResumeTemplateId)}
                          className={`min-h-[32px] sm:min-h-[40px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg sm:rounded-xl border text-[11px] sm:text-xs font-medium text-left transition-colors ${
                            resume.templateId === tpl.id
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {tpl.name[language]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-black dark:text-white">
                      {tr(language, '切换主题配色', 'Accent Color', 'Warna Tema')}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {RESUME_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => updateField('colorId', c.id)}
                          className={`min-h-[30px] sm:min-h-[38px] px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg sm:rounded-xl border inline-flex items-center gap-1.5 text-[11px] sm:text-xs ${
                            resume.colorId === c.id
                              ? 'border-slate-900 dark:border-white bg-slate-100 dark:bg-slate-800 font-semibold'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <span className={`w-3 h-3 rounded-full ${COLOR_DOT_CLASSES[c.id]}`} />
                          <span>{c.label[language]}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => runAiAssist('ats_audit')}
                      disabled={loadingMode !== null}
                      className="w-full min-h-[36px] sm:min-h-[44px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-1.5 sm:py-2.5 rounded-lg sm:rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold disabled:opacity-60"
                    >
                      {loadingMode === 'ats_audit' ? (
                        <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <FileCheck2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                      )}
                      <span>{t.actions.atsAudit}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handlePrintPdf}
                      className="w-full min-h-[36px] sm:min-h-[44px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-1.5 sm:py-2.5 rounded-lg sm:rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs sm:text-sm font-semibold"
                    >
                      <Printer className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                      <span>{t.printPdf}</span>
                    </button>
                  </div>
                </section>
              )}

              {/* Step Back / Continue Navigation Footer */}
              <div className="flex items-center justify-between gap-2.5 sm:gap-3 pt-1">
                <button
                  type="button"
                  onClick={goPrev}
                  className="min-h-[36px] sm:min-h-[44px] inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-slate-300"
                >
                  <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                  <span>{tr(language, '上一步', 'Back', 'Kembali')}</span>
                </button>

                {step !== 'finalize' && (
                  <button
                    type="button"
                    onClick={goNext}
                    className="min-h-[36px] sm:min-h-[44px] inline-flex items-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-1.5 sm:py-2.5 rounded-lg sm:rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold"
                  >
                    <span>{tr(language, '保存并下一步', 'Save & Next', 'Simpan & Seterusnya')}</span>
                    <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Right Column: Live CV Preview (Always visible at 100% width in print!) */}
            <div
              className={`w-full min-w-0 ${
                step === 'finalize' ? 'lg:col-span-7' : 'lg:col-span-5'
              } lg:sticky lg:top-20 print:static print:block print:w-full print:col-span-12 ${
                step !== 'finalize' && mobilePane === 'edit' ? 'hidden lg:block' : 'block'
              }`}
            >
              <ResumePreviewSheet resume={resume} language={language} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
