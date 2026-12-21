import { tr } from '../i18n';
import {
  CareerSubTab,
  ChecklistTask,
  Language,
  MockInterviewSession,
  ResumeData,
  SavedJobPrepProfile,
  StandalonePlatform,
  WorkplaceSubTab,
} from '../types';
import { isValidJobPrepProfile } from './jobPrepUtils';

export type ProgressStepId = 'job_profile' | 'resume' | 'interview' | 'workplace';

export type ProgressStepStatus = 'completed' | 'in_progress' | 'not_started';

export type CareerRecommendationId =
  | 'set_up_job_profile'
  | 'build_resume'
  | 'continue_resume'
  | 'practise_mock_interview'
  | 'continue_mock_interview'
  | 'review_interview_feedback'
  | 'workplace_simulator'
  | 'workplace_checklist'
  | 'workplace_communication'
  | 'workplace_guide'
  | 'explore_at_own_pace';

export type RecommendationTarget =
  | { kind: 'focus_job_prep' }
  | { kind: 'career'; subTab: CareerSubTab }
  | { kind: 'platform'; platform: StandalonePlatform }
  | { kind: 'open_interview_report'; sessionId: string }
  | { kind: 'workplace'; subTab: WorkplaceSubTab }
  | { kind: 'none' };

export interface CareerProgressStepItem {
  id: ProgressStepId;
  label: string;
  status: ProgressStepStatus;
  statusLabel: string;
  detailText?: string;
}

export interface CareerRecommendation {
  id: CareerRecommendationId;
  skipKey: string;
  stepId: ProgressStepId;
  title: string;
  reason: string;
  actionLabel: string;
  target: RecommendationTarget;
  canSkip: boolean;
}

export interface CareerNextStepPlan {
  steps: CareerProgressStepItem[];
  completedCount: number;
  totalCount: number;
  recommendation: CareerRecommendation;
  allRemainingSkipped: boolean;
  hasSkippedSuggestions: boolean;
}

export interface CareerNextStepInput {
  language: Language;
  jobPrepProfile: SavedJobPrepProfile | null;
  resume: ResumeData;
  resumeCompleteness: number;
  resumeExported: boolean;
  interviewSessions: MockInterviewSession[];
  reviewedInterviewIds: string[];
  workplaceChecklist: ChecklistTask[];
  hasStartedWorkplaceChecklist: boolean;
  completedScenarioIds: string[];
  skippedKeys: string[];
}

export function isResumeGenuinelyCompleted(
  resume: ResumeData,
  resumeCompleteness: number,
  resumeExported: boolean,
): boolean {
  if (resumeCompleteness <= 0) return false;
  if (resumeCompleteness >= 100) return true;
  const hasCoreIdentity =
    Boolean(resume.fullName.trim()) &&
    Boolean(resume.email.trim()) &&
    Boolean(resume.phone.trim()) &&
    Boolean(resume.malaysiaCity.trim()) &&
    Boolean(resume.workMode.trim());
  const hasSkills = Boolean(resume.skillsCore.trim() || resume.skillsTools.trim());
  const hasEducationAndSummary = Boolean(resume.education.trim()) && Boolean(resume.summary.trim());
  return Boolean(resumeExported && hasCoreIdentity && hasSkills && hasEducationAndSummary);
}

function selectWorkplaceFeature(params: {
  language: Language;
  jobPrepProfile: SavedJobPrepProfile | null;
  jobTitle: string;
  latestCompletedInterview: MockInterviewSession | null;
  workplaceChecklist: ChecklistTask[];
  hasStartedWorkplaceChecklist: boolean;
  completedScenarioIds: string[];
}): CareerRecommendation {
  const {
    language,
    jobPrepProfile,
    jobTitle,
    latestCompletedInterview,
    workplaceChecklist,
    hasStartedWorkplaceChecklist,
    completedScenarioIds,
  } = params;

  const activeTasks = workplaceChecklist.filter((task) => !task.done);
  const hasJobTitle = jobTitle.length > 0;

  if (hasStartedWorkplaceChecklist && activeTasks.length > 0) {
    const count = activeTasks.length;
    return {
      id: 'workplace_checklist',
      skipKey: 'workplace',
      stepId: 'workplace',
      title: tr(
        language,
        '查看今日职场任务清单',
        "Check Today's Workplace Tasks",
        'Semak Senarai Kerja Hari Ini',
      ),
      reason: tr(
        language,
        `你目前有 ${count} 项待完成的工作任务，可以按步骤慢慢打勾完成。`,
        `You have ${count} active workplace ${count === 1 ? 'task' : 'tasks'} saved. Follow them calmly one step at a time.`,
        `Anda mempunyai ${count} tugasan kerja aktif yang disimpan. Ikutinya satu langkah demi satu.`,
      ),
      actionLabel: tr(
        language,
        '打开每日职场清单',
        'Open Daily Checklist',
        'Buka Senarai Harian',
      ),
      target: { kind: 'workplace', subTab: 'checklist' },
      canSkip: true,
    };
  }

  if (completedScenarioIds.length === 0) {
    return {
      id: 'workplace_simulator',
      skipKey: 'workplace',
      stepId: 'workplace',
      title: tr(
        language,
        '练习职场情景应对',
        'Practise Workplace Situations',
        'Berlatih Situasi Tempat Kerja',
      ),
      reason: hasJobTitle
        ? tr(
            language,
            `提前练习「${jobTitle}」日常工作中可能遇到的沟通与应对情景。`,
            `Practise calm, practical responses for everyday workplace situations as a ${jobTitle}.`,
            `Berlatih respons tenang untuk situasi harian tempat kerja bagi jawatan ${jobTitle}.`,
          )
        : tr(
            language,
            '提前练习真实职场情景中的冷静应对方式，减少上岗焦虑。',
            'Practise calm, practical responses for everyday workplace situations at your own pace.',
            'Berlatih respons tenang untuk situasi harian tempat kerja mengikut rentak sendiri.',
          ),
      actionLabel: tr(
        language,
        '进入职场情景模拟',
        'Try Situation Simulator',
        'Cuba Simulasi Situasi',
      ),
      target: { kind: 'workplace', subTab: 'simulator' },
      canSkip: true,
    };
  }

  if (!hasStartedWorkplaceChecklist) {
    return {
      id: 'workplace_checklist',
      skipKey: 'workplace',
      stepId: 'workplace',
      title: tr(
        language,
        '建立你的每日职场清单',
        'Set Up Your Daily Workplace Checklist',
        'Sediakan Senarai Tugas Harian',
      ),
      reason: hasJobTitle
        ? tr(
            language,
            `把「${jobTitle}」的日常工作整理成清晰的步骤清单，一次看一步。`,
            `Organize daily ${jobTitle} routines into calm, step-by-step tasks.`,
            `Susun rutin harian ${jobTitle} kepada langkah yang jelas dan tenang.`,
          )
        : tr(
            language,
            '把每天的工作任务整理成一步一步的小清单，方便按节奏完成。',
            'Organize daily work tasks into calm, step-by-step actions.',
            'Susun tugasan kerja harian kepada langkah kecil yang jelas.',
          ),
      actionLabel: tr(
        language,
        '打开每日职场清单',
        'Open Daily Checklist',
        'Buka Senarai Harian',
      ),
      target: { kind: 'workplace', subTab: 'checklist' },
      canSkip: true,
    };
  }

  const combinedText = [
    jobTitle,
    ...(jobPrepProfile?.analysis.requiredSoftSkills ?? []),
    ...(latestCompletedInterview?.report?.priorityImprovements ?? []),
    latestCompletedInterview?.report?.nextPracticeFocus ?? '',
  ]
    .join(' ')
    .toLowerCase();

  const hasCommunicationFocus =
    /\b(communicat|customer|client|team|colleague|supervisor|clarif|speak|message|feedback|service|hospitality|retail)\b/.test(
      combinedText,
    );
  const hasResponsibilities = (jobPrepProfile?.analysis.jobResponsibilities.length ?? 0) > 0;

  if (!hasCommunicationFocus && hasResponsibilities) {
    return {
      id: 'workplace_guide',
      skipKey: 'workplace',
      stepId: 'workplace',
      title: tr(
        language,
        '试试分步任务指引',
        'Try the Step-by-Step Task Guide',
        'Cuba Panduan Tugasan Langkah Demi Langkah',
      ),
      reason: hasJobTitle
        ? tr(
            language,
            `把「${jobTitle}」中不熟悉的工作任务拆解成清楚的小步骤。`,
            `Break unfamiliar ${jobTitle} tasks into clear, step-by-step instructions.`,
            `Pecahkan tugasan ${jobTitle} yang kurang biasa kepada langkah yang mudah diikuti.`,
          )
        : tr(
            language,
            '把复杂的工作任务拆解成一步一步的小指引，随时查看。',
            'Break unfamiliar work tasks into clear, step-by-step instructions.',
            'Pecahkan tugasan kerja yang rumit kepada arahan langkah demi langkah.',
          ),
      actionLabel: tr(
        language,
        '打开分步任务指引',
        'Open Task Guide',
        'Buka Panduan Tugasan',
      ),
      target: { kind: 'workplace', subTab: 'guide' },
      canSkip: true,
    };
  }

  return {
    id: 'workplace_communication',
    skipKey: 'workplace',
    stepId: 'workplace',
    title: tr(
      language,
      '准备礼貌清晰的职场沟通表达',
      'Prepare Calm Workplace Messages',
      'Sediakan Mesej Tempat Kerja yang Jelas',
    ),
    reason: tr(
      language,
      '浏览可直接套用的工作沟通句式，轻松向主管提问或汇报进度。',
      'Use clear message templates for asking questions or updating your supervisor at work.',
      'Gunakan templat mesej yang jelas untuk bertanya atau memberi kemas kini kepada penyelia anda.',
    ),
    actionLabel: tr(
      language,
      '打开职场沟通助手',
      'Open Communication Helper',
      'Buka Pembantu Komunikasi',
    ),
    target: { kind: 'workplace', subTab: 'communication' },
    canSkip: true,
  };
}

export function buildCareerNextStepPlan(input: CareerNextStepInput): CareerNextStepPlan {
  const {
    language,
    jobPrepProfile,
    resume,
    resumeCompleteness,
    resumeExported,
    interviewSessions,
    reviewedInterviewIds,
    workplaceChecklist,
    hasStartedWorkplaceChecklist,
    completedScenarioIds,
    skippedKeys,
  } = input;

  const validProfile = isValidJobPrepProfile(jobPrepProfile) ? jobPrepProfile : null;
  const hasJobProfile = Boolean(validProfile);
  const jobTitle = validProfile ? validProfile.jobTitle.trim() : '';

  const resumeCompleted = isResumeGenuinelyCompleted(resume, resumeCompleteness, resumeExported);
  const resumeInProgress = !resumeCompleted && resumeCompleteness > 0;

  const completedInterviews = interviewSessions.filter(
    (sess) => sess.status === 'completed' && Boolean(sess.report),
  );
  const unfinishedInterviews = interviewSessions.filter(
    (sess) => sess.status === 'in_progress' && sess.slots.length > 0,
  );
  const latestCompletedInterview = completedInterviews[0] ?? null;
  const latestUnfinishedInterview = unfinishedInterviews[0] ?? null;

  const interviewCompleted = completedInterviews.length > 0;
  const interviewInProgress = !interviewCompleted && unfinishedInterviews.length > 0;
  const latestCompletedReviewed = Boolean(
    latestCompletedInterview && reviewedInterviewIds.includes(latestCompletedInterview.id),
  );

  const completedWorkplaceTasks = workplaceChecklist.filter((task) => task.done).length;
  const hasActiveOrSavedTasks = workplaceChecklist.length > 0;
  const workplacePractised =
    completedScenarioIds.length > 0 || (hasStartedWorkplaceChecklist && completedWorkplaceTasks > 0);
  const workplaceInProgress =
    !workplacePractised && hasStartedWorkplaceChecklist && hasActiveOrSavedTasks;

  const completedText = tr(language, '已完成', 'Completed', 'Selesai');
  const inProgressText = tr(language, '进行中', 'In progress', 'Sedang berjalan');
  const notStartedText = tr(language, '未开始', 'Not started', 'Belum bermula');

  const steps: CareerProgressStepItem[] = [
    {
      id: 'job_profile',
      label: tr(
        language,
        '步骤 1：选择目标职位',
        'Step 1: Choose Your Target Job',
        'Langkah 1: Pilih Jawatan Sasaran',
      ),
      status: hasJobProfile ? 'completed' : 'not_started',
      statusLabel: hasJobProfile ? completedText : notStartedText,
      detailText: hasJobProfile ? jobTitle : undefined,
    },
    {
      id: 'resume',
      label: tr(
        language,
        '步骤 2：制作简历',
        'Step 2: Build Your Resume',
        'Langkah 2: Bina Resume',
      ),
      status: resumeCompleted ? 'completed' : resumeInProgress ? 'in_progress' : 'not_started',
      statusLabel: resumeCompleted
        ? completedText
        : resumeInProgress
          ? `${inProgressText} · ${resumeCompleteness}%`
          : notStartedText,
    },
    {
      id: 'interview',
      label: tr(
        language,
        '步骤 3：练习模拟面试',
        'Step 3: Practise a Mock Interview',
        'Langkah 3: Latihan Temu Duga',
      ),
      status: interviewCompleted ? 'completed' : interviewInProgress ? 'in_progress' : 'not_started',
      statusLabel: interviewCompleted
        ? completedText
        : interviewInProgress
          ? inProgressText
          : notStartedText,
    },
    {
      id: 'workplace',
      label: tr(
        language,
        '步骤 4：职场支持准备',
        'Step 4: Workplace Support',
        'Langkah 4: Sokongan Tempat Kerja',
      ),
      status: workplacePractised ? 'completed' : workplaceInProgress ? 'in_progress' : 'not_started',
      statusLabel: workplacePractised
        ? tr(language, '已练习', 'Practised', 'Sudah berlatih')
        : workplaceInProgress
          ? inProgressText
          : tr(language, '可选准备', 'Optional', 'Pilihan'),
    },
  ];

  const completedCount = steps.filter((s) => s.status === 'completed').length;

  // Ordered candidate recommendations based on real saved progress
  const candidates: CareerRecommendation[] = [];

  if (!hasJobProfile) {
    candidates.push({
      id: 'set_up_job_profile',
      skipKey: 'job_profile',
      stepId: 'job_profile',
      title: tr(
        language,
        '设置你的目标职位档案',
        'Set Up Your Job Profile',
        'Sediakan Profil Jawatan Anda',
      ),
      reason: tr(
        language,
        '先告诉我们你想找什么工作，后续简历建议、模拟面试和职场支持都会为你匹配。',
        'Add the job you want so your resume tips, mock interviews, and workplace support match your goal.',
        'Masukkan kerja yang anda mahukan supaya cadangan resume, temu duga, dan sokongan kerja sepadan dengan matlamat anda.',
      ),
      actionLabel: tr(
        language,
        '设置目标职位',
        'Set Up Your Job Profile',
        'Sediakan Profil Jawatan',
      ),
      target: { kind: 'focus_job_prep' },
      canSkip: true,
    });
  }

  if (!resumeCompleted) {
    if (resumeInProgress) {
      candidates.push({
        id: 'continue_resume',
        skipKey: 'resume',
        stepId: 'resume',
        title: tr(
          language,
          '继续完善你的简历',
          'Continue Your Resume',
          'Teruskan Resume Anda',
        ),
        reason: hasJobProfile
          ? tr(
              language,
              `你的简历已填写 ${resumeCompleteness}%。继续补充剩余内容，匹配「${jobTitle}」。`,
              `Your resume is ${resumeCompleteness}% filled. Finish the remaining sections for ${jobTitle} when you are ready.`,
              `Resume anda sudah diisi ${resumeCompleteness}%. Lengkapkan bahagian selebihnya untuk jawatan ${jobTitle}.`,
            )
          : tr(
              language,
              `你的简历已填写 ${resumeCompleteness}%。随时可以继续完成其余部分。`,
              `Your resume is ${resumeCompleteness}% filled. Finish the remaining sections whenever you are ready.`,
              `Resume anda sudah diisi ${resumeCompleteness}%. Lengkapkan bahagian selebihnya apabila bersedia.`,
            ),
        actionLabel: tr(
          language,
          '继续制作简历',
          'Continue My Resume',
          'Teruskan Resume Saya',
        ),
        target: { kind: 'platform', platform: 'resume' },
        canSkip: true,
      });
    } else {
      candidates.push({
        id: 'build_resume',
        skipKey: 'resume',
        stepId: 'resume',
        title: tr(
          language,
          '制作你的简历',
          'Build Your Resume',
          'Bina Resume Anda',
        ),
        reason: hasJobProfile
          ? tr(
              language,
              `使用已保存的「${jobTitle}」职位档案，一步一步生成专属英文简历。`,
              `Create a resume for ${jobTitle} using your saved Job Profile.`,
              `Cipta resume untuk jawatan ${jobTitle} menggunakan Profil Jawatan anda yang disimpan.`,
            )
          : tr(
              language,
              '按照清晰简单的步骤，建立一份适合投递的英文简历。',
              'Create a clear, employer-ready resume step by step.',
              'Cipta resume yang jelas dan sedia dihantar langkah demi langkah.',
            ),
        actionLabel: tr(
          language,
          '去制作简历',
          'Build My Resume',
          'Bina Resume Saya',
        ),
        target: { kind: 'platform', platform: 'resume' },
        canSkip: true,
      });
    }
  }

  if (!interviewCompleted) {
    if (interviewInProgress && latestUnfinishedInterview) {
      const answeredCount = latestUnfinishedInterview.slots.filter(
        (slot) => slot.writtenAnswerSubmitted || Boolean(slot.evaluation),
      ).length;
      const totalRounds = latestUnfinishedInterview.settings.totalRounds;
      candidates.push({
        id: 'continue_mock_interview',
        skipKey: 'interview',
        stepId: 'interview',
        title: tr(
          language,
          '继续完成你的模拟面试',
          'Continue Your Mock Interview',
          'Teruskan Temu Duga Olok-olok Anda',
        ),
        reason: tr(
          language,
          `你有一场尚未完成的模拟面试（已完成 ${answeredCount} / ${totalRounds} 题）。完成后即可查看完整反馈报告。`,
          `You have an unfinished mock interview (${answeredCount} of ${totalRounds} answered). Continue whenever you are ready to get your full feedback report.`,
          `Anda mempunyai temu duga yang belum selesai (${answeredCount} daripada ${totalRounds} dijawab). Teruskan apabila bersedia untuk laporan lengkap.`,
        ),
        actionLabel: tr(
          language,
          '继续模拟面试',
          'Continue Mock Interview',
          'Teruskan Temu Duga',
        ),
        target: { kind: 'platform', platform: 'interview' },
        canSkip: true,
      });
    } else {
      candidates.push({
        id: 'practise_mock_interview',
        skipKey: 'interview',
        stepId: 'interview',
        title: tr(
          language,
          '练习一次模拟面试',
          'Practise a Mock Interview',
          'Berlatih Temu Duga Olok-olok',
        ),
        reason: hasJobProfile
          ? tr(
              language,
              `按自己的节奏练习「${jobTitle}」常见面试问题，每题都会提供温和具体的反馈。`,
              `Practise answering interview questions for ${jobTitle} at your own pace with calm feedback.`,
              `Berlatih menjawab soalan temu duga untuk ${jobTitle} mengikut rentak sendiri dengan maklum balas yang tenang.`,
            )
          : tr(
              language,
              '在安静无倒计时的环境中，一次一题练习面试回答与开口表达。',
              'Practise answering interview questions step by step with no countdown timer.',
              'Berlatih menjawab soalan temu duga langkah demi langkah tanpa pemasa.',
            ),
        actionLabel: tr(
          language,
          '开始模拟面试',
          'Start Mock Interview',
          'Mula Temu Duga',
        ),
        target: { kind: 'platform', platform: 'interview' },
        canSkip: true,
      });
    }
  }

  if (interviewCompleted && latestCompletedInterview && !latestCompletedReviewed) {
    const score = latestCompletedInterview.report?.overallScore;
    const scoreNote =
      typeof score === 'number'
        ? tr(language, `（得分 ${score}/100）`, ` (${score}/100)`, ` (${score}/100)`)
        : '';
    candidates.push({
      id: 'review_interview_feedback',
      skipKey: `interview_feedback:${latestCompletedInterview.id}`,
      stepId: 'interview',
      title: tr(
        language,
        '查看你的面试反馈',
        'Review Your Interview Feedback',
        'Semak Maklum Balas Temu Duga',
      ),
      reason: tr(
        language,
        `你已完成一场模拟面试${scoreNote}。看看你做得好的地方和下一步可以重点练习的方向。`,
        `You completed a mock interview${scoreNote}. Review what went well and your next practice focus.`,
        `Anda telah menyelesaikan temu duga olok-olok${scoreNote}. Semak kekuatan anda dan fokus latihan seterusnya.`,
      ),
      actionLabel: tr(
        language,
        '查看面试反馈',
        'Review Interview Feedback',
        'Semak Maklum Balas',
      ),
      target: {
        kind: 'open_interview_report',
        sessionId: latestCompletedInterview.id,
      },
      canSkip: true,
    });
  }

  const workplaceRec = selectWorkplaceFeature({
    language,
    jobPrepProfile: validProfile,
    jobTitle,
    latestCompletedInterview,
    workplaceChecklist,
    hasStartedWorkplaceChecklist,
    completedScenarioIds,
  });
  candidates.push(workplaceRec);

  const skippedSet = new Set(skippedKeys);
  const activeCandidate = candidates.find((c) => !skippedSet.has(c.skipKey)) ?? null;
  const hasSkippedSuggestions = candidates.some((c) => skippedSet.has(c.skipKey));

  if (!activeCandidate) {
    return {
      steps,
      completedCount,
      totalCount: steps.length,
      recommendation: {
        id: 'explore_at_own_pace',
        skipKey: 'explore_at_own_pace',
        stepId: 'workplace',
        title: tr(
          language,
          '按自己的节奏自由探索',
          'Take Your Time & Explore',
          'Ambil Masa Anda & Teroka',
        ),
        reason: tr(
          language,
          '你已跳过当前推荐。所有求职准备、简历、模拟面试与职场支持功能都随时开放给你使用。',
          'You skipped the suggested steps for now. All preparation tools remain open whenever you want to use them.',
          'Anda telah melangkau cadangan buat masa ini. Semua alat persediaan sentiasa terbuka apabila anda bersedia.',
        ),
        actionLabel: tr(
          language,
          '查看我的进度',
          'View My Progress',
          'Lihat Kemajuan Saya',
        ),
        target: { kind: 'career', subTab: 'progress' },
        canSkip: false,
      },
      allRemainingSkipped: true,
      hasSkippedSuggestions,
    };
  }

  return {
    steps,
    completedCount,
    totalCount: steps.length,
    recommendation: activeCandidate,
    allRemainingSkipped: false,
    hasSkippedSuggestions,
  };
}
