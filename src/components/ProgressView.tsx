import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  FileText,
  Mic,
} from 'lucide-react';
import { IT_ROLES, tr, UI_COPY } from '../i18n';
import {
  CareerSubTab,
  ITRoleId,
  InterviewHistoryItem,
  Language,
  SavedJobPrepProfile,
} from '../types';

interface ProgressViewProps {
  language: Language;
  targetRole: ITRoleId;
  resumeCompleteness: number;
  interviewHistory: InterviewHistoryItem[];
  jobPrepProfile?: SavedJobPrepProfile | null;
  onGoToCareer: (subTab: CareerSubTab) => void;
  onOpenResumePlatform?: () => void;
  onOpenInterviewPlatform?: () => void;
}

export function ProgressView({
  language,
  targetRole,
  resumeCompleteness,
  interviewHistory,
  jobPrepProfile = null,
  onGoToCareer,
  onOpenResumePlatform,
  onOpenInterviewPlatform,
}: ProgressViewProps) {
  const roleLabel = IT_ROLES.find((r) => r.id === targetRole)?.label[language] || targetRole;

  const avgInterviewScore =
    interviewHistory.length > 0
      ? Math.round(
          interviewHistory.reduce((sum, item) => sum + (item.evaluation.score || 0), 0) /
            interviewHistory.length,
        )
      : null;

  const prepCompletedCount = jobPrepProfile
    ? jobPrepProfile.preparationPlan.filter((item) => item.completed).length
    : 0;
  const prepTotalCount = jobPrepProfile ? jobPrepProfile.preparationPlan.length : 0;

  const progressRows = [
    {
      id: 'resume',
      icon: FileText,
      title: tr(language, '简历制作器', 'Resume Builder', 'Pembina Resume'),
      metric: `${resumeCompleteness}%`,
      detail:
        resumeCompleteness === 100
          ? tr(language, '主要内容已填写完整', 'Core sections complete', 'Bahagian utama lengkap')
          : tr(language, '可继续补全简历字段', 'Resume sections filled', 'Bahagian resume diisi'),
      onOpen: () => (onOpenResumePlatform ? onOpenResumePlatform() : onGoToCareer('job_prep')),
    },
    {
      id: 'job_prep',
      icon: Briefcase,
      title: tr(language, '个性化求职准备', 'Personalized Job Preparation', 'Persediaan Kerja Peribadi'),
      metric: jobPrepProfile ? `${prepCompletedCount}/${prepTotalCount}` : tr(language, '未设置', 'Not set', 'Belum'),
      detail: jobPrepProfile
        ? jobPrepProfile.jobTitle
        : tr(
            language,
            '可添加目标职位描述以定制练习',
            'Add a target job description to tailor prep',
            'Tambah huraian kerja sasaran untuk latihan khusus',
          ),
      onOpen: () => onGoToCareer('job_prep'),
    },
    {
      id: 'interview',
      icon: Mic,
      title: tr(language, '模拟面试', 'Mock Interview', 'Temu Duga Olok-olok'),
      metric:
        avgInterviewScore !== null
          ? `${interviewHistory.length} (${avgInterviewScore}/100)`
          : `${interviewHistory.length}`,
      detail: tr(
        language,
        `已完成 ${interviewHistory.length} 道练习题`,
        `${interviewHistory.length} answered`,
        `${interviewHistory.length} dijawab`,
      ),
      onOpen: () => (onOpenInterviewPlatform ? onOpenInterviewPlatform() : onGoToCareer('job_prep')),
    },
  ];

  return (
    <div className="space-y-6">
      <section className="space-y-1">
        <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
          {tr(language, '我的进度', 'My Progress', 'Kemajuan Saya')}
        </h1>
        <p className="text-xs sm:text-sm text-black dark:text-white">
          {tr(
            language,
            `目标方向：${roleLabel} · 进度仅保存在当前设备的此浏览器中。`,
            `Track: ${roleLabel} · Saved in this browser on this device only.`,
            `Bidang: ${roleLabel} · Disimpan dalam pelayar pada peranti ini sahaja.`,
          )}
        </p>
      </section>

      {/* Single Clean Overview List (No Repeated Cards) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
        {progressRows.map((row) => {
          const Icon = row.icon;
          return (
            <button
              key={row.id}
              type="button"
              onClick={row.onOpen}
              className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-teal-50/50 dark:hover:bg-teal-950/25 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {row.title}
                  </p>
                  <p className="text-xs text-black dark:text-white truncate">
                    {row.detail}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {row.metric}
                </span>
                <ArrowRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
              </div>
            </button>
          );
        })}
      </section>

      {/* Recent Mock Interview Log */}
      {interviewHistory.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {tr(language, '最近面试记录', 'Recent Interviews', 'Rekod Temu Duga Terkini')}
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {interviewHistory.slice(0, 5).map((item) => (
              <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                    {item.question.question}
                  </p>
                  <p className="text-xs text-black dark:text-white">
                    {UI_COPY[language].interview.categories[item.question.category] ??
                      item.question.category}{' '}
                    · {item.timestamp}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-sm font-semibold text-teal-700 dark:text-teal-400 tabular-nums shrink-0">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  {item.evaluation.score}/100
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
