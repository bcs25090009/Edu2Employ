import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Briefcase,
  FileText,
  Home,
  Target,
} from 'lucide-react';
import { AccessibilitySettingsView } from './components/AccessibilitySettingsView';
import { FloatingCoachWidget } from './components/FloatingCoachWidget';
import { InterviewTrainer } from './components/InterviewTrainer';
import { LanguageGateModal } from './components/LanguageGateModal';
import { Logo } from './components/Logo';
import { MockInterviewSessionPage } from './components/MockInterviewSessionPage';
import { OverviewView } from './components/OverviewView';
import { PersonalizedJobPrepView } from './components/PersonalizedJobPrepView';
import { ProgressView } from './components/ProgressView';
import { ResumeBuilder } from './components/ResumeBuilder';
import { SaveStatusBadge } from './components/SaveStatusBadge';
import { WorkplaceSupportHub } from './components/WorkplaceSupportHub';
import { WorkplaceSupportView } from './components/WorkplaceSupportView';
import { EMPTY_RESUME, tr, UI_COPY } from './i18n';
import {
  CareerSubTab,
  ChecklistTask,
  CoachDockSide,
  CoachMessage,
  CoachPositionPreferences,
  ITRoleId,
  InterviewHistoryItem,
  Language,
  MockInterviewSettings,
  ResumeData,
  ResumeStepId,
  SavedJobPrepProfile,
  SensoryPreferences,
  StandalonePlatform,
  TabId,
  WorkplaceSubTab,
  WorkplaceView,
} from './types';
import {
  DESKTOP_BREAKPOINT_PX,
  readCoachPositionPreferences,
  writeCoachPositionPreferences,
} from './utils/coachPosition';
import {
  hasUserInteractedWithChecklist,
  normalizeChecklistTask,
  pruneExpiredChecklistHistory,
  toggleChecklistSubStepDone,
  toggleChecklistTaskDone,
} from './utils/checklistUtils';
import {
  createNewMockInterviewSession,
  getMockInterviewSessionById,
  getPersistedActiveInterviewSessionId,
  parseInterviewSessionIdFromHash,
  saveMockInterviewSession,
  setPersistedActiveInterviewSessionId,
} from './utils/interviewSessionStore';
import {
  getJobPrepContentSignature,
  isValidJobPrepProfile,
  toCompactJobPrepContext,
} from './utils/jobPrepUtils';
import { readStorage, removeStorage, SaveState, writeStorage } from './utils/storage';

const STORAGE_KEYS = {
  lang: 'edu2employ_lang_v1',
  langConfirmed: 'edu2employ_lang_confirmed_v1',
  resume: 'edu2employ_resume_v2',
  resumeSavedStep: 'edu2employ_resume_step_v2',
  role: 'edu2employ_role_v1',
  interviews: 'edu2employ_interviews_v1',
  coach: 'edu2employ_coach_v1',
  sensory: 'edu2employ_sensory_v1',
  workplaceChecklist: 'edu2employ_workplace_checklist_v1',
  workplaceChecklistStarted: 'edu2employ_workplace_checklist_started_v1',
  workplaceSimDone: 'edu2employ_workplace_sim_v1',
  jobPrep: 'edu2employ_job_prep_v1',
  resumeExported: 'edu2employ_resume_exported_v1',
  reviewedInterviewIds: 'edu2employ_reviewed_interviews_v1',
  nextStepSkipped: 'edu2employ_next_step_skipped_v1',
};

const DEFAULT_SENSORY: SensoryPreferences = {
  darkMode: true,
  reducedMotion: false,
  simpleLanguage: false,
  focusedView: false,
  contrastMode: 'standard',
  ttsEnabled: false,
};

function hasResumeDraftContent(r: ResumeData): boolean {
  if (
    r.industry ||
    (r.targetJobTitle || '').trim() ||
    r.fullName.trim() ||
    r.email.trim() ||
    r.phone.trim() ||
    r.malaysiaCity.trim() ||
    r.workMode.trim() ||
    r.hasPortfolio ||
    r.githubOrPortfolio.trim() ||
    r.summary.trim() ||
    r.skillsCore.trim() ||
    r.skillsTools.trim() ||
    r.includeProjects ||
    (r.projects || '').trim() ||
    r.education.trim() ||
    r.certifications.trim() ||
    r.includeAchievements ||
    (r.achievements || '').trim() ||
    r.languages.length > 0 ||
    r.includeWorkStyleNote ||
    r.workStyleNote.trim()
  ) {
    return true;
  }
  if (r.experiences.length > 1) {
    return true;
  }
  return r.experiences.some(
    (exp) =>
      Boolean(exp.title.trim()) ||
      Boolean(exp.organization.trim()) ||
      Boolean(exp.startDate) ||
      Boolean(exp.endDate) ||
      Boolean(exp.period.trim()) ||
      Boolean(exp.rawNotes.trim()) ||
      exp.bullets.some((b) => Boolean(b.trim())),
  );
}

interface NavTarget {
  tab: TabId;
  careerSub?: CareerSubTab;
  workplaceSub?: WorkplaceView;
}

export default function App() {
  const [hasConfirmedLanguage, setHasConfirmedLanguage] = useState<boolean>(() =>
    Boolean(readStorage<boolean>(STORAGE_KEYS.langConfirmed, false)),
  );
  const [language, setLanguage] = useState<Language>(() =>
    readStorage<Language>(STORAGE_KEYS.lang, 'zh'),
  );
  const hadSavedChecklistRef = useRef<boolean>(false);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [careerSubTab, setCareerSubTab] = useState<CareerSubTab>('job_prep');
  const [workplaceView, setWorkplaceView] = useState<WorkplaceView>('hub');
  const [targetRole, setTargetRole] = useState<ITRoleId>(() =>
    readStorage<ITRoleId>(STORAGE_KEYS.role, 'qa_automation'),
  );
  const [resume, setResume] = useState<ResumeData>(() => {
    const stored = readStorage<Partial<ResumeData>>(STORAGE_KEYS.resume, EMPTY_RESUME);
    const rawExps =
      Array.isArray(stored.experiences) && stored.experiences.length > 0
        ? stored.experiences
        : EMPTY_RESUME.experiences;
    return {
      ...EMPTY_RESUME,
      ...stored,
      industry: stored.industry ?? '',
      targetJobTitle: stored.targetJobTitle ?? '',
      includeProjects: Boolean(stored.includeProjects || (stored.projects ?? '').trim()),
      projects: stored.projects ?? '',
      includeCertifications:
        stored.includeCertifications !== undefined
          ? Boolean(stored.includeCertifications)
          : true,
      includeAchievements: Boolean(stored.includeAchievements || (stored.achievements ?? '').trim()),
      achievements: stored.achievements ?? '',
      experiences: rawExps.map((exp, idx) => ({
        id: exp.id || `exp-${idx + 1}`,
        title: exp.title ?? '',
        organization: exp.organization ?? '',
        startDate: exp.startDate ?? '',
        endDate: exp.endDate ?? '',
        period: exp.period ?? '',
        rawNotes: exp.rawNotes ?? '',
        bullets: Array.isArray(exp.bullets) ? exp.bullets : [],
      })),
      languages: Array.isArray(stored.languages)
        ? stored.languages.map((langItem) => ({
            ...langItem,
            grade: langItem.grade === 'Native / 母语' ? 'Native' : langItem.grade,
          }))
        : [],
    };
  });
  const [resumeStep, setResumeStep] = useState<ResumeStepId>('template');
  const [savedResumeStep, setSavedResumeStep] = useState<ResumeStepId | null>(() =>
    readStorage<ResumeStepId | null>(STORAGE_KEYS.resumeSavedStep, null),
  );
  const [resumePromptStep, setResumePromptStep] = useState<ResumeStepId | null>(null);
  const [standalonePlatform, setStandalonePlatform] = useState<StandalonePlatform | null>(null);
  const [interviewSessionOrigin, setInterviewSessionOrigin] = useState<'interview_platform' | 'job_prep'>('interview_platform');
  const jobPrepScrollYRef = useRef<number>(0);
  const pendingRestoreJobPrepScrollRef = useRef<boolean>(false);
  const workplaceHubScrollYRef = useRef<number>(0);
  const pendingRestoreWorkplaceHubScrollRef = useRef<boolean>(false);
  const [coachOpenSignal, setCoachOpenSignal] = useState(0);
  const [coachFullscreenSignal] = useState(0);
  const [resumeSaveState, setResumeSaveState] = useState<SaveState>('saved');
  const [jobPrepSaveState, setJobPrepSaveState] = useState<SaveState>('saved');
  const [checklistSaveState, setChecklistSaveState] = useState<SaveState>('saved');
  const [coachSaveError, setCoachSaveError] = useState(false);
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);
  const [activeInterviewSessionId, setActiveInterviewSessionId] = useState<string | null>(() => {
    const persisted = getPersistedActiveInterviewSessionId();
    if (!persisted) return null;
    if (getMockInterviewSessionById(persisted)) {
      return persisted;
    }
    setPersistedActiveInterviewSessionId(null);
    return null;
  });
  const [interviewSessionsVersion, setInterviewSessionsVersion] = useState(0);

  const [jobPrepProfile, setJobPrepProfile] = useState<SavedJobPrepProfile | null>(() =>
    readStorage<SavedJobPrepProfile | null>(STORAGE_KEYS.jobPrep, null),
  );
  const [interviewHistory, setInterviewHistory] = useState<InterviewHistoryItem[]>(() =>
    readStorage<InterviewHistoryItem[]>(STORAGE_KEYS.interviews, []),
  );
  const [coachMessages, setCoachMessages] = useState<CoachMessage[]>(() =>
    readStorage<CoachMessage[]>(STORAGE_KEYS.coach, []),
  );
  const [sensory, setSensory] = useState<SensoryPreferences>(() => ({
    ...DEFAULT_SENSORY,
    ...readStorage<Partial<SensoryPreferences>>(STORAGE_KEYS.sensory, {}),
  }));
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= DESKTOP_BREAKPOINT_PX,
  );
  const [coachPositions, setCoachPositions] = useState<CoachPositionPreferences>(() =>
    readCoachPositionPreferences(),
  );

  const [checklist, setChecklist] = useState<ChecklistTask[]>(() => {
    const saved = readStorage<ChecklistTask[] | null>(STORAGE_KEYS.workplaceChecklist, null);
    const explicitlyStarted = Boolean(
      readStorage<boolean>(STORAGE_KEYS.workplaceChecklistStarted, false),
    );
    if (Array.isArray(saved)) {
      if (explicitlyStarted || hasUserInteractedWithChecklist(saved)) {
        hadSavedChecklistRef.current = true;
        const normalized = saved.map((task) => normalizeChecklistTask(task));
        return pruneExpiredChecklistHistory(normalized).tasks;
      }
      return [];
    }
    return [];
  });
  const [hasStartedChecklist, setHasStartedChecklist] = useState<boolean>(() => {
    const explicitlyStarted = Boolean(
      readStorage<boolean>(STORAGE_KEYS.workplaceChecklistStarted, false),
    );
    if (explicitlyStarted) return true;
    const saved = readStorage<ChecklistTask[] | null>(STORAGE_KEYS.workplaceChecklist, null);
    return Array.isArray(saved) && hasUserInteractedWithChecklist(saved);
  });
  const [completedScenarioIds, setCompletedScenarioIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.workplaceSimDone, []),
  );
  const [resumeExported, setResumeExported] = useState<boolean>(() =>
    Boolean(readStorage<boolean>(STORAGE_KEYS.resumeExported, false)),
  );
  const [reviewedInterviewIds, setReviewedInterviewIds] = useState<string[]>(() => {
    const raw = readStorage<unknown>(STORAGE_KEYS.reviewedInterviewIds, []);
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];
  });
  const [nextStepSkippedKeys, setNextStepSkippedKeys] = useState<string[]>(() => {
    const raw = readStorage<unknown>(STORAGE_KEYS.nextStepSkipped, []);
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];
  });

  useEffect(() => {
    if (!hasConfirmedLanguage) return;
    writeStorage(STORAGE_KEYS.lang, language);
  }, [language, hasConfirmedLanguage]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.role, targetRole);
  }, [targetRole]);

  useEffect(() => {
    const ok = writeStorage(STORAGE_KEYS.resume, resume);
    setResumeSaveState(ok ? 'saved' : 'error');
  }, [resume]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.resumeExported, resumeExported);
  }, [resumeExported]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.reviewedInterviewIds, reviewedInterviewIds);
  }, [reviewedInterviewIds]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.nextStepSkipped, nextStepSkippedKeys);
  }, [nextStepSkippedKeys]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.resumeSavedStep, savedResumeStep);
  }, [savedResumeStep]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.interviews, interviewHistory);
  }, [interviewHistory]);

  useEffect(() => {
    const ok = writeStorage(STORAGE_KEYS.coach, coachMessages);
    setCoachSaveError(!ok);
  }, [coachMessages]);

  const handleSaveJobPrepProfile = (next: SavedJobPrepProfile) => {
    setJobPrepSaveState('saving');
    setJobPrepProfile(next);
    const ok = writeStorage(STORAGE_KEYS.jobPrep, next);
    setJobPrepSaveState(ok ? 'saved' : 'error');
  };

  const handleDeleteJobPrepProfile = () => {
    setJobPrepProfile(null);
    removeStorage(STORAGE_KEYS.jobPrep);
    setJobPrepSaveState('idle');
  };

  useEffect(() => {
    if (!hasConfirmedLanguage) return;
    const ok = writeStorage(STORAGE_KEYS.workplaceChecklist, checklist);
    setChecklistSaveState(ok ? 'saved' : 'error');
  }, [checklist, hasConfirmedLanguage]);

  const checklistRef = useRef<ChecklistTask[]>(checklist);
  checklistRef.current = checklist;

  useEffect(() => {
    if (!hasConfirmedLanguage || !hasStartedChecklist) return;
    writeStorage(STORAGE_KEYS.workplaceChecklistStarted, true);
  }, [hasStartedChecklist, hasConfirmedLanguage]);

  const handleChangeChecklist = (next: ChecklistTask[]) => {
    checklistRef.current = next;
    setChecklistSaveState('saving');
    setChecklist(next);
    if (hasConfirmedLanguage) {
      const ok = writeStorage(STORAGE_KEYS.workplaceChecklist, next);
      setChecklistSaveState(ok ? 'saved' : 'error');
    }
    if (!hasStartedChecklist) {
      setHasStartedChecklist(true);
      writeStorage(STORAGE_KEYS.workplaceChecklistStarted, true);
    }
  };

  const handleToggleChecklistTaskFromOverview = (taskId: string) => {
    handleChangeChecklist(
      checklistRef.current.map((task) =>
        task.id === taskId ? toggleChecklistTaskDone(task) : task,
      ),
    );
  };

  const handleToggleChecklistSubStepFromOverview = (taskId: string, stepId: string) => {
    handleChangeChecklist(
      checklistRef.current.map((task) =>
        task.id === taskId ? toggleChecklistSubStepDone(task, stepId) : task,
      ),
    );
  };

  useEffect(() => {
    writeStorage(STORAGE_KEYS.workplaceSimDone, completedScenarioIds);
  }, [completedScenarioIds]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.sensory, sensory);
    const root = document.documentElement;
    if (sensory.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (sensory.reducedMotion) {
      root.classList.add('reduced-motion');
    } else {
      root.classList.remove('reduced-motion');
    }
    root.classList.remove('contrast-soft', 'contrast-high');
    if (sensory.contrastMode === 'soft') {
      root.classList.add('contrast-soft');
    } else if (sensory.contrastMode === 'high') {
      root.classList.add('contrast-high');
    }
  }, [sensory]);

  useEffect(() => {
    if (!settingsDrawerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSettingsDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [settingsDrawerOpen]);

  useEffect(() => {
    const handleResize = () => {
      setIsDesktopViewport(window.innerWidth >= DESKTOP_BREAKPOINT_PX);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const syncRouteFromUrl = () => {
      const hashSessionId = parseInterviewSessionIdFromHash(window.location.hash);
      if (hashSessionId && getMockInterviewSessionById(hashSessionId)) {
        setActiveTab('career');
        setCareerSubTab('job_prep');
        setActiveInterviewSessionId(hashSessionId);
      } else {
        setPersistedActiveInterviewSessionId(null);
        setActiveInterviewSessionId(null);
        setInterviewSessionsVersion((v) => v + 1);
      }
    };
    window.addEventListener('hashchange', syncRouteFromUrl);
    window.addEventListener('popstate', syncRouteFromUrl);
    return () => {
      window.removeEventListener('hashchange', syncRouteFromUrl);
      window.removeEventListener('popstate', syncRouteFromUrl);
    };
  }, []);

  useEffect(() => {
    if (
      pendingRestoreJobPrepScrollRef.current &&
      !standalonePlatform &&
      !activeInterviewSessionId &&
      activeTab === 'career' &&
      careerSubTab === 'job_prep'
    ) {
      pendingRestoreJobPrepScrollRef.current = false;
      const targetY = jobPrepScrollYRef.current;
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: 'auto' });
      });
    }
  }, [standalonePlatform, activeInterviewSessionId, activeTab, careerSubTab]);

  useEffect(() => {
    if (
      pendingRestoreWorkplaceHubScrollRef.current &&
      !standalonePlatform &&
      !activeInterviewSessionId &&
      activeTab === 'workplace' &&
      workplaceView === 'hub'
    ) {
      pendingRestoreWorkplaceHubScrollRef.current = false;
      const targetY = workplaceHubScrollYRef.current;
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: 'auto' });
      });
    }
  }, [standalonePlatform, activeInterviewSessionId, activeTab, workplaceView]);

  const markInterviewSessionReviewed = (sessionId: string) => {
    setReviewedInterviewIds((prev) => (prev.includes(sessionId) ? prev : [...prev, sessionId]));
  };

  const handleSkipNextStep = (skipKey: string) => {
    setNextStepSkippedKeys((prev) => (prev.includes(skipKey) ? prev : [...prev, skipKey]));
  };

  const handleResetSkippedNextSteps = () => {
    setNextStepSkippedKeys([]);
  };

  const openResumePlatform = () => {
    jobPrepScrollYRef.current = window.scrollY;
    if (savedResumeStep && savedResumeStep !== 'template' && hasResumeDraftContent(resume)) {
      setResumeStep('template');
      setResumePromptStep(savedResumeStep);
    } else {
      setSavedResumeStep(null);
      removeStorage(STORAGE_KEYS.resumeSavedStep);
      setResumeStep('template');
      setResumePromptStep(null);
    }
    setStandalonePlatform('resume');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const exitResumePlatformToJobPrep = () => {
    writeStorage(STORAGE_KEYS.resume, resume);
    if (resumeStep !== 'template' && hasResumeDraftContent(resume)) {
      setSavedResumeStep(resumeStep);
      writeStorage(STORAGE_KEYS.resumeSavedStep, resumeStep);
    } else if (!hasResumeDraftContent(resume)) {
      setSavedResumeStep(null);
      removeStorage(STORAGE_KEYS.resumeSavedStep);
    }
    setResumePromptStep(null);
    setStandalonePlatform(null);
    setActiveTab('career');
    setCareerSubTab('job_prep');
    pendingRestoreJobPrepScrollRef.current = true;
  };

  const openInterviewPlatform = () => {
    jobPrepScrollYRef.current = window.scrollY;
    setStandalonePlatform('interview');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const exitInterviewPlatformToJobPrep = () => {
    setStandalonePlatform(null);
    setActiveTab('career');
    setCareerSubTab('job_prep');
    pendingRestoreJobPrepScrollRef.current = true;
  };

  const openInterviewSession = (
    sessionId: string,
    origin: 'interview_platform' | 'job_prep' = 'interview_platform',
  ) => {
    if (origin === 'job_prep') {
      jobPrepScrollYRef.current = window.scrollY;
    }
    setInterviewSessionOrigin(origin);
    const targetSession = getMockInterviewSessionById(sessionId);
    if (targetSession?.status === 'completed' && targetSession.report) {
      markInterviewSessionReviewed(sessionId);
    }
    setPersistedActiveInterviewSessionId(sessionId);
    setActiveTab('career');
    setCareerSubTab('job_prep');
    setActiveInterviewSessionId(sessionId);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const exitInterviewSessionToLanding = () => {
    const origin = interviewSessionOrigin;
    setPersistedActiveInterviewSessionId(null);
    setActiveInterviewSessionId(null);
    setActiveTab('career');
    setCareerSubTab('job_prep');
    setInterviewSessionsVersion((v) => v + 1);
    if (origin === 'job_prep') {
      setStandalonePlatform(null);
      setInterviewSessionOrigin('interview_platform');
      pendingRestoreJobPrepScrollRef.current = true;
    } else {
      setStandalonePlatform('interview');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const startNewInterviewFromReport = (settings: MockInterviewSettings) => {
    if (isValidJobPrepProfile(jobPrepProfile)) {
      const created = createNewMockInterviewSession({
        targetJobTitle: jobPrepProfile.jobTitle.trim(),
        companyName: jobPrepProfile.companyName.trim(),
        profileId: jobPrepProfile.id,
        jobPrepSignature: getJobPrepContentSignature(jobPrepProfile),
        compactJobContext: toCompactJobPrepContext(jobPrepProfile),
        settings,
      });
      saveMockInterviewSession(created);
      setInterviewSessionsVersion((v) => v + 1);
      openInterviewSession(created.id, interviewSessionOrigin);
      return;
    }

    const currentSession = activeInterviewSessionId
      ? getMockInterviewSessionById(activeInterviewSessionId)
      : null;
    const fallbackTitle = (
      currentSession?.targetJobTitle ||
      currentSession?.jobProfileRef?.jobTitle ||
      ''
    ).trim();
    if (!fallbackTitle) {
      exitInterviewSessionToLanding();
      return;
    }

    const created = createNewMockInterviewSession({
      targetJobTitle: fallbackTitle,
      companyName: currentSession?.jobProfileRef?.companyName || '',
      profileId: currentSession?.jobProfileRef?.profileId,
      jobPrepSignature: currentSession?.jobProfileRef?.jobPrepSignature || '',
      compactJobContext: currentSession?.jobProfileRef?.compactJobContext ?? null,
      settings,
    });
    saveMockInterviewSession(created);
    setInterviewSessionsVersion((v) => v + 1);
    openInterviewSession(created.id, interviewSessionOrigin);
  };

  const activeCoachDockSide: CoachDockSide = isDesktopViewport
    ? coachPositions.desktop
    : coachPositions.mobile;

  const handleChangeCoachDockSide = (side: CoachDockSide) => {
    setCoachPositions((prev) => {
      const next: CoachPositionPreferences = {
        ...prev,
        [isDesktopViewport ? 'desktop' : 'mobile']: side,
      };
      writeCoachPositionPreferences(next);
      return next;
    });
  };

  const handleResetCoachDockSide = () => {
    const next: CoachPositionPreferences = { desktop: 'right', mobile: 'right' };
    setCoachPositions(next);
    writeCoachPositionPreferences(next);
  };


  const t = UI_COPY[language];

  const resumeCompleteness = useMemo(() => {
    const checks = [
      Boolean(resume.fullName.trim()),
      Boolean(resume.email.trim()),
      Boolean(resume.phone.trim()),
      Boolean(resume.malaysiaCity.trim() && resume.workMode.trim()),
      Boolean(resume.skillsCore.trim() || resume.skillsTools.trim()),
      resume.experiences.some((e) => e.bullets.some((b) => b.trim().length > 0)),
      Boolean(resume.education.trim()),
      Boolean(resume.summary.trim()),
    ];
    const done = checks.filter(Boolean).length;
    return Math.round((done / checks.length) * 100);
  }, [resume]);

  useEffect(() => {
    if (resumeCompleteness === 0 && resumeExported) {
      setResumeExported(false);
    }
  }, [resumeCompleteness, resumeExported]);

  const navItems: Array<{ id: TabId; label: string; icon: typeof Home }> = [
    { id: 'overview', label: t.nav.overview, icon: Home },
    { id: 'career', label: t.nav.career, icon: FileText },
    { id: 'workplace', label: t.nav.workplace, icon: Briefcase },
  ];

  const isCurrentlyInResumeEditor = standalonePlatform === 'resume';

  const openWorkplaceFeatureFromHub = (feature: WorkplaceSubTab) => {
    workplaceHubScrollYRef.current = window.scrollY;
    setWorkplaceView(feature);
    setActiveTab('workplace');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const returnToWorkplaceHub = () => {
    setActiveTab('workplace');
    setWorkplaceView('hub');
    pendingRestoreWorkplaceHubScrollRef.current = true;
  };

  const applyDestination = (dest: NavTarget) => {
    if (dest.careerSub) {
      setCareerSubTab(dest.careerSub);
    }
    if (dest.workplaceSub) {
      workplaceHubScrollYRef.current = 0;
      setWorkplaceView(dest.workplaceSub);
    }
    setActiveTab(dest.tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateWithGuard = (dest: NavTarget) => {
    const targetCareerSub = dest.careerSub ?? careerSubTab;
    const targetWorkplaceSub = dest.workplaceSub ?? workplaceView;
    const sameLocation =
      !standalonePlatform &&
      dest.tab === activeTab &&
      (dest.tab !== 'career' || targetCareerSub === careerSubTab) &&
      (dest.tab !== 'workplace' || targetWorkplaceSub === workplaceView);

    if (sameLocation) return;

    applyDestination(dest);
  };

  const handleAcceptResumeJump = () => {
    if (resumePromptStep) {
      setResumeStep(resumePromptStep);
    }
    setResumePromptStep(null);
  };

  const handleDismissResumeJump = () => {
    setResumePromptStep(null);
    setSavedResumeStep(null);
    setResumeExported(false);
    removeStorage(STORAGE_KEYS.resumeExported);
    removeStorage(STORAGE_KEYS.resumeSavedStep);
    removeStorage(STORAGE_KEYS.resume);
    setResume({
      ...EMPTY_RESUME,
      targetRole,
      experiences: EMPTY_RESUME.experiences.map((exp) => ({
        ...exp,
        bullets: [],
      })),
      languages: [],
    });
    setResumeStep('template');
  };

  const handleExportComplete = () => {
    setResumePromptStep(null);
    setSavedResumeStep(null);
    setResumeExported(true);
    removeStorage(STORAGE_KEYS.resumeSavedStep);
    setResumeStep('template');
  };

  const careerNavOptions: Array<{
    id: CareerSubTab;
    label: string;
    icon: typeof FileText;
    isSelected: boolean;
    onSelect: () => void;
  }> = [
    {
      id: 'job_prep',
      label: tr(language, '个性化求职准备', 'Job Preparation', 'Persediaan Kerja'),
      icon: Target,
      isSelected: activeTab === 'career' && careerSubTab === 'job_prep',
      onSelect: () => navigateWithGuard({ tab: 'career', careerSub: 'job_prep' }),
    },
    {
      id: 'progress',
      label: t.nav.progress,
      icon: BarChart3,
      isSelected: activeTab === 'career' && careerSubTab === 'progress',
      onSelect: () => navigateWithGuard({ tab: 'career', careerSub: 'progress' }),
    },
  ];

  const handleConfirmInitialLanguage = (chosen: Language) => {
    setLanguage(chosen);
    writeStorage(STORAGE_KEYS.lang, chosen);
    writeStorage(STORAGE_KEYS.langConfirmed, true);
    if (!hadSavedChecklistRef.current) {
      setChecklist([]);
      writeStorage(STORAGE_KEYS.workplaceChecklist, []);
    }
    setHasConfirmedLanguage(true);
  };

  if (!hasConfirmedLanguage) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <LanguageGateModal onConfirm={handleConfirmInitialLanguage} />
      </div>
    );
  }

  if (activeInterviewSessionId) {
    return (
      <MockInterviewSessionPage
        sessionId={activeInterviewSessionId}
        language={language}
        simpleLanguage={sensory.simpleLanguage}
        defaultTts={sensory.ttsEnabled}
        history={interviewHistory}
        jobPrepProfile={jobPrepProfile}
        onSaveHistory={(item) => setInterviewHistory((prev) => [item, ...prev])}
        onUpdateHistoryItem={(id, patch) =>
          setInterviewHistory((prev) =>
            prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
          )
        }
        onSessionUpdated={() => setInterviewSessionsVersion((v) => v + 1)}
        onExitToLanding={exitInterviewSessionToLanding}
        returnDestination={interviewSessionOrigin}
        onStartNewSession={startNewInterviewFromReport}
      />
    );
  }

  if (standalonePlatform === 'interview') {
    const activeTargetLabel = isValidJobPrepProfile(jobPrepProfile)
      ? jobPrepProfile.companyName
        ? `${jobPrepProfile.jobTitle} · ${jobPrepProfile.companyName}`
        : jobPrepProfile.jobTitle
      : '';

    return (
      <div className="min-h-screen w-full overflow-x-clip flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <header className="no-print sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-6xl mx-auto px-3 sm:px-6 min-h-[58px] py-2 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
            <div className="flex items-center gap-2.5 sm:gap-4 min-w-0 flex-1">
              <button
                type="button"
                onClick={exitInterviewPlatformToJobPrep}
                aria-label={tr(language, '退出并返回求职准备', 'Back to Job Preparation', 'Kembali ke Persediaan Kerja')}
                title={tr(language, '退出并返回求职准备', 'Back to Job Preparation', 'Kembali ke Persediaan Kerja')}
                className="w-10 h-10 inline-flex items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-slate-800 dark:text-slate-100 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-teal-600"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>

              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  {t.interview.title}
                  {activeTargetLabel ? ` · ${activeTargetLabel}` : ''}
                </p>
                <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 truncate">
                  {tr(language, '独立模拟面试平台', 'Standalone Mock Interview Platform', 'Platform Temu Duga Kendiri')}
                </p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-8">
          <InterviewTrainer
            language={language}
            targetRole={targetRole}
            onChangeTargetRole={setTargetRole}
            history={interviewHistory}
            onSaveHistory={(item) => setInterviewHistory((prev) => [item, ...prev])}
            onUpdateHistoryItem={(id, patch) =>
              setInterviewHistory((prev) =>
                prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
              )
            }
            jobPrepProfile={jobPrepProfile}
            onOpenJobPrep={exitInterviewPlatformToJobPrep}
            onOpenSession={(id) => openInterviewSession(id, 'interview_platform')}
            sessionsVersion={interviewSessionsVersion}
            simpleLanguage={sensory.simpleLanguage}
            defaultTts={sensory.ttsEnabled}
          />
        </main>
      </div>
    );
  }

  if (standalonePlatform === 'resume') {
    const activeTargetLabel =
      resume.targetJobTitle?.trim() ||
      (isValidJobPrepProfile(jobPrepProfile) ? jobPrepProfile.jobTitle.trim() : '');

    return (
      <div className="min-h-screen w-full overflow-x-clip flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <header className="no-print sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 min-h-[58px] py-2 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
            <div className="flex items-center gap-2.5 sm:gap-4 min-w-0 flex-1">
              <button
                type="button"
                onClick={exitResumePlatformToJobPrep}
                aria-label={tr(language, '退出并返回求职准备', 'Back to Job Preparation', 'Kembali ke Persediaan Kerja')}
                title={tr(language, '退出并返回求职准备', 'Back to Job Preparation', 'Kembali ke Persediaan Kerja')}
                className="w-10 h-10 inline-flex items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-slate-800 dark:text-slate-100 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-teal-600"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>

              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  {t.resume.title}
                  {activeTargetLabel ? ` · ${activeTargetLabel}` : ''}
                </p>
                <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 truncate">
                  {tr(language, '独立简历制作平台', 'Standalone Resume Builder Platform', 'Platform Pembina Resume Kendiri')}
                </p>
              </div>
            </div>

            <div className="flex items-center shrink-0">
              <SaveStatusBadge language={language} state={resumeSaveState} showBrowserHint />
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8">
          <ResumeBuilder
            language={language}
            resume={resume}
            onChangeResume={(next) => {
              setResumeSaveState('saving');
              setResume(next);
            }}
            targetRole={targetRole}
            jobPrepProfile={jobPrepProfile}
            step={resumeStep}
            onChangeStep={(nextStep) => {
              setResumeStep(nextStep);
              if (nextStep !== 'template') {
                setResumePromptStep(null);
              } else if (resumeStep === 'finalize') {
                setSavedResumeStep(null);
                removeStorage(STORAGE_KEYS.resumeSavedStep);
              }
            }}
            resumePromptStep={resumePromptStep}
            onAcceptResumeJump={handleAcceptResumeJump}
            onDismissResumeJump={handleDismissResumeJump}
            onExportComplete={handleExportComplete}
            simpleLanguage={sensory.simpleLanguage}
            saveState={resumeSaveState}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen overflow-x-clip flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop & Mobile Top Navigation Bar */}
      <header className="no-print sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigateWithGuard({ tab: 'overview' })}
            className="focus-visible:outline-2 focus-visible:outline-teal-600 rounded-lg shrink-0"
            aria-label="Edu2Employ Home"
          >
            <Logo />
          </button>

          {/* Zone 2: Single-line Nav Links (Desktop & Tablet) */}
          <nav className="hidden md:flex items-center gap-5 lg:gap-6" aria-label="Main navigation">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    item.id === 'career'
                      ? navigateWithGuard({ tab: 'career', careerSub: 'job_prep' })
                      : item.id === 'workplace'
                        ? navigateWithGuard({ tab: 'workplace', workplaceSub: 'hub' })
                        : navigateWithGuard({ tab: item.id })
                  }
                  className={`py-1.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    active
                      ? 'border-teal-700 dark:border-teal-400 text-slate-900 dark:text-slate-100'
                      : 'border-transparent text-black dark:text-white hover:text-teal-700 dark:hover:text-teal-400'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Animated 3-Bar Settings Drawer Trigger */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setSettingsDrawerOpen((v) => !v)}
              aria-expanded={settingsDrawerOpen}
              aria-controls="workspace-settings-drawer"
              aria-label={tr(
                language,
                '打开显示与无障碍设置菜单',
                'Open display & accessibility settings',
                'Buka menu tetapan paparan & kebolehcapaian',
              )}
              className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center transition-colors"
            >
              <span
                aria-hidden="true"
                className={`inline-flex flex-col justify-between w-4 h-3 sm:w-5 sm:h-3.5 transition-transform duration-500 ease-in-out ${
                  settingsDrawerOpen ? 'rotate-[450deg]' : 'rotate-0'
                }`}
              >
                <span className="block w-full h-0.5 rounded-full bg-current" />
                <span className="block w-full h-0.5 rounded-full bg-current" />
                <span className="block w-full h-0.5 rounded-full bg-current" />
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full min-w-0 mx-auto px-3 sm:px-6 py-4 sm:py-8 pb-24 md:pb-12">
        {activeTab === 'overview' && (
          <OverviewView
            language={language}
            simpleLanguage={sensory.simpleLanguage}
            checklist={checklist}
            hasStartedChecklist={hasStartedChecklist}
            onToggleChecklistTask={handleToggleChecklistTaskFromOverview}
            onToggleChecklistSubStep={handleToggleChecklistSubStepFromOverview}
            onGoToCareer={(sub) => navigateWithGuard({ tab: 'career', careerSub: sub })}
            onGoToWorkplace={(sub) => navigateWithGuard({ tab: 'workplace', workplaceSub: sub })}
          />
        )}

        {activeTab === 'career' && (
          <div className="w-full min-w-0 space-y-4 sm:space-y-6">
            {/* In-page Career Preparation Switcher (Job Preparation & My Progress only) */}
            <nav
              aria-label={t.nav.career}
              className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl p-1 sm:p-1.5 grid grid-cols-2 items-stretch gap-1 sm:gap-1.5"
            >
              {careerNavOptions.map((sub) => {
                const Icon = sub.icon;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    aria-current={sub.isSelected ? 'page' : undefined}
                    onClick={sub.onSelect}
                    className={`min-w-0 w-full min-h-[44px] sm:min-h-[42px] px-2 sm:px-3 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-xs sm:text-sm font-semibold flex flex-row items-center justify-center gap-1.5 md:gap-2 text-center leading-tight transition-colors ${
                      sub.isSelected
                        ? 'bg-teal-700 dark:bg-teal-600 text-white shadow-xs'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 max-w-full truncate">{sub.label}</span>
                  </button>
                );
              })}
            </nav>

            {careerSubTab === 'job_prep' && (
              <PersonalizedJobPrepView
                language={language}
                simpleLanguage={sensory.simpleLanguage}
                profile={jobPrepProfile}
                saveState={jobPrepSaveState}
                onSaveProfile={handleSaveJobPrepProfile}
                onDeleteProfile={handleDeleteJobPrepProfile}
                onStartPersonalizedInterview={openInterviewPlatform}
                onAskPersonalizedCoach={() => setCoachOpenSignal((n) => n + 1)}
                resume={resume}
                resumeCompleteness={resumeCompleteness}
                resumeExported={resumeExported}
                interviewSessionsVersion={interviewSessionsVersion}
                reviewedInterviewIds={reviewedInterviewIds}
                workplaceChecklist={checklist}
                hasStartedWorkplaceChecklist={hasStartedChecklist}
                completedScenarioIds={completedScenarioIds}
                skippedNextStepKeys={nextStepSkippedKeys}
                onSkipNextStep={handleSkipNextStep}
                onResetSkippedNextSteps={handleResetSkippedNextSteps}
                onGoToCareer={(sub) => navigateWithGuard({ tab: 'career', careerSub: sub })}
                onGoToWorkplace={(sub) => navigateWithGuard({ tab: 'workplace', workplaceSub: sub })}
                onOpenInterviewReport={(id) => openInterviewSession(id, 'job_prep')}
                onOpenResumePlatform={openResumePlatform}
                onOpenInterviewPlatform={openInterviewPlatform}
              />
            )}

            {careerSubTab === 'progress' && (
              <ProgressView
                language={language}
                targetRole={targetRole}
                resumeCompleteness={resumeCompleteness}
                interviewHistory={interviewHistory}
                jobPrepProfile={jobPrepProfile}
                onGoToCareer={(sub) => navigateWithGuard({ tab: 'career', careerSub: sub })}
                onOpenResumePlatform={openResumePlatform}
                onOpenInterviewPlatform={openInterviewPlatform}
              />
            )}
          </div>
        )}

        {activeTab === 'workplace' && (
          <div className="w-full min-w-0 space-y-5 sm:space-y-6">
            {workplaceView === 'hub' ? (
              <WorkplaceSupportHub
                language={language}
                onSelectFeature={openWorkplaceFeatureFromHub}
              />
            ) : (
              <WorkplaceSupportView
                language={language}
                targetRole={targetRole}
                subTab={workplaceView}
                simpleLanguage={sensory.simpleLanguage}
                focusedView={sensory.focusedView}
                checklist={checklist}
                onChangeChecklist={handleChangeChecklist}
                checklistSaveState={checklistSaveState}
                completedScenarioIds={completedScenarioIds}
                onCompleteScenario={(id) =>
                  setCompletedScenarioIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
                }
                jobPrepProfile={jobPrepProfile}
                onOpenJobPrep={() => navigateWithGuard({ tab: 'career', careerSub: 'job_prep' })}
                onBackToWorkplaceHub={returnToWorkplaceHub}
              />
            )}
          </div>
        )}
      </main>

      {/* Draggable Floating AI Job Coach Ball + Popup + Fullscreen */}
      <FloatingCoachWidget
        language={language}
        targetRole={targetRole}
        messages={coachMessages}
        onChangeMessages={setCoachMessages}
        jobPrepProfile={jobPrepProfile}
        dockSide={activeCoachDockSide}
        onChangeDockSide={handleChangeCoachDockSide}
        externalOpenSignal={coachOpenSignal}
        externalFullscreenSignal={coachFullscreenSignal}
        simpleLanguage={sensory.simpleLanguage}
        storageError={coachSaveError}
      />

      {/* Quiet Desktop Footer */}
      <footer className="no-print hidden md:block border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-4">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between text-xs text-black dark:text-white">
          <span>Edu2Employ</span>
          <span>
            {tr(
              language,
              '求职与职场支持',
              'Career & Workplace Support',
              'Sokongan Kerjaya & Kerja',
            )}
          </span>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Thumb Navigation Bar (3 Tabs) */}
      <nav
        aria-label="Mobile navigation"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 h-[54px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 items-center px-1"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'career') {
                  navigateWithGuard({ tab: 'career', careerSub: 'job_prep' });
                } else if (item.id === 'workplace') {
                  navigateWithGuard({ tab: 'workplace', workplaceSub: 'hub' });
                } else {
                  navigateWithGuard({ tab: item.id });
                }
              }}
              className={`min-h-[38px] flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors ${
                active
                  ? 'text-teal-700 dark:text-teal-400 font-semibold'
                  : 'text-black dark:text-white'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span className="text-[10px] leading-tight truncate max-w-full px-0.5">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Blurred Outside Backdrop + Slide-out Sensory & Language Drawer */}
      <div
        aria-hidden="true"
        onClick={() => setSettingsDrawerOpen(false)}
        className={`no-print fixed inset-0 z-[65] bg-slate-950/20 backdrop-blur-[2.5px] transition-opacity duration-300 ${
          settingsDrawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />
      <aside
        id="workspace-settings-drawer"
        role="dialog"
        aria-modal={settingsDrawerOpen ? true : undefined}
        aria-hidden={!settingsDrawerOpen}
        aria-label={tr(
          language,
          '显示与无障碍设置',
          'Display & Accessibility Settings',
          'Tetapan Paparan & Kebolehcapaian',
        )}
        className={`no-print fixed top-0 right-0 bottom-0 z-[70] w-80 sm:w-96 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col transition-all duration-300 ease-out ${
          settingsDrawerOpen ? 'translate-x-0 visible' : 'translate-x-full invisible pointer-events-none'
        }`}
      >
        <div className="h-14 md:h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
          <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
            {tr(language, '感官、语言与无障碍', 'Display & Accessibility', 'Paparan, Bahasa & Akses')}
          </h2>
          <button
            type="button"
            onClick={() => setSettingsDrawerOpen(false)}
            aria-label={tr(language, '关闭设置菜单', 'Close settings menu', 'Tutup menu tetapan')}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center transition-colors"
          >
            <span
              aria-hidden="true"
              className={`inline-flex flex-col justify-between w-4 h-3 sm:w-5 sm:h-3.5 transition-transform duration-500 ease-in-out ${
                settingsDrawerOpen ? 'rotate-[450deg]' : 'rotate-0'
              }`}
            >
              <span className="block w-full h-0.5 rounded-full bg-current" />
              <span className="block w-full h-0.5 rounded-full bg-current" />
              <span className="block w-full h-0.5 rounded-full bg-current" />
            </span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <AccessibilitySettingsView
            language={language}
            onChangeLanguage={setLanguage}
            sensory={sensory}
            onChangeSensory={setSensory}
            coachDockSide={activeCoachDockSide}
            onChangeCoachDockSide={handleChangeCoachDockSide}
            onResetCoachDockSide={handleResetCoachDockSide}
          />
        </div>
      </aside>
    </div>
  );
}

