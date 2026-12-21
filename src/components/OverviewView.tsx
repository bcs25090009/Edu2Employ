import { useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  ListChecks,
  RotateCcw,
} from 'lucide-react';
import { tr, UI_COPY } from '../i18n';
import {
  CareerSubTab,
  ChecklistSubStep,
  ChecklistTask,
  Language,
  WorkplaceView,
} from '../types';
import {
  formatOptionalTime,
  getDailyChecklistProgress,
  getSimplifiedStepsForDisplay,
} from '../utils/checklistUtils';

interface OverviewViewProps {
  language: Language;
  simpleLanguage: boolean;
  checklist: ChecklistTask[];
  hasStartedChecklist: boolean;
  onToggleChecklistTask: (taskId: string) => void;
  onToggleChecklistSubStep: (taskId: string, stepId: string) => void;
  onGoToCareer: (subTab: CareerSubTab) => void;
  onGoToWorkplace: (subTab: WorkplaceView) => void;
}

interface RecentCompletedUndo {
  taskId: string;
  taskTitle: string;
  stepId: string;
  stepNumber: number;
  totalSteps: number;
}

const HOMEPAGE_TASK_LIMIT = 4;

export function OverviewView({
  language,
  simpleLanguage,
  checklist,
  hasStartedChecklist,
  onToggleChecklistTask,
  onToggleChecklistSubStep,
  onGoToCareer,
  onGoToWorkplace,
}: OverviewViewProps) {
  const t = UI_COPY[language].overview;
  const activeTasks = checklist.filter((task) => !task.done);
  const progress = getDailyChecklistProgress(checklist);
  const showHomepageChecklist =
    hasStartedChecklist && (progress.activeCount > 0 || progress.completedTodayCount > 0);
  const previewTasks = activeTasks.slice(0, HOMEPAGE_TASK_LIMIT);
  const remainingActiveCount = Math.max(0, activeTasks.length - previewTasks.length);

  const [selectedTaskId, setSelectedTaskId] = useState<string | null | undefined>(undefined);
  const [recentCompletedUndo, setRecentCompletedUndo] =
    useState<RecentCompletedUndo | null>(null);

  const defaultOpenTaskId =
    previewTasks.find((task) => getSimplifiedStepsForDisplay(task).length > 0)?.id ??
    previewTasks[0]?.id ??
    null;

  const openTaskId: string | null =
    selectedTaskId === undefined
      ? defaultOpenTaskId
      : selectedTaskId === null
        ? null
        : previewTasks.some((task) => task.id === selectedTaskId)
          ? selectedTaskId
          : defaultOpenTaskId;

  const handleToggleOpenTask = (taskId: string) => {
    setSelectedTaskId(openTaskId === taskId ? null : taskId);
  };

  const activeUndoBanner =
    recentCompletedUndo &&
    checklist.some((tItem) => tItem.id === recentCompletedUndo.taskId && tItem.done)
      ? recentCompletedUndo
      : null;

  const handleCompleteCurrentStep = (
    task: ChecklistTask,
    step: ChecklistSubStep,
    remainingCountBeforeClick: number,
    stepNumber: number,
    totalSteps: number,
  ) => {
    if (remainingCountBeforeClick <= 1) {
      setRecentCompletedUndo({
        taskId: task.id,
        taskTitle: task.title,
        stepId: step.id,
        stepNumber,
        totalSteps,
      });
    } else if (recentCompletedUndo?.taskId === task.id) {
      setRecentCompletedUndo(null);
    }
    onToggleChecklistSubStep(task.id, step.id);
  };

  const handleUndoStep = (taskId: string, stepId: string) => {
    if (recentCompletedUndo?.taskId === taskId) {
      setRecentCompletedUndo(null);
    }
    onToggleChecklistSubStep(taskId, stepId);
  };

  return (
    <div className="max-w-3xl mx-auto py-8 sm:py-16 space-y-8 sm:space-y-10">
      <section className="space-y-2 text-center">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 leading-tight text-balance">
          {simpleLanguage ? t.simpleHeroTitle : t.heroTitle}
        </h1>
        <p className="text-sm sm:text-base text-black dark:text-white">
          {simpleLanguage ? t.simpleHeroDesc : t.heroDesc}
        </p>
      </section>

      {/* Homepage Daily Workplace Checklist Summary (shown only once user starts using Checklist) */}
      {showHomepageChecklist && (
        <section
          aria-label={tr(
            language,
            '每日职场清单',
            'Daily Workplace Checklist',
            'Senarai Semak Kerja Harian',
          )}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3.5 space-y-2"
        >
          {/* Compact Header: Title + simple View All Tasks link */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <ListChecks
                className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                aria-hidden="true"
              />
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
                {tr(
                  language,
                  '每日职场清单',
                  'Daily Workplace Checklist',
                  'Senarai Semak Kerja Harian',
                )}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onGoToWorkplace('checklist')}
              className="min-h-[32px] inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-teal-600 rounded-md px-1"
            >
              <span>{tr(language, '查看全部任务', 'View All Tasks', 'Lihat Semua Tugasan')}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>

          {/* Compact Today's Progress + Progress Bar */}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs leading-tight">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {tr(language, '今日进度', "Today's Progress", 'Kemajuan Hari Ini')}
              </span>
              <span className="font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                {tr(
                  language,
                  `已完成 ${progress.completedTodayCount} / ${progress.totalTodayCount} 项`,
                  `${progress.completedTodayCount} of ${progress.totalTodayCount} tasks completed`,
                  `${progress.completedTodayCount} daripada ${progress.totalTodayCount} tugasan selesai`,
                )}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-teal-600 dark:bg-teal-500 transition-[width] duration-300"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          </div>

          {/* Flat Undo Row after completing the final step of a task */}
          {activeUndoBanner && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 min-w-0">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="break-words">
                  {tr(
                    language,
                    `已完成「${activeUndoBanner.taskTitle}」（共 ${activeUndoBanner.totalSteps} 步）`,
                    `Completed "${activeUndoBanner.taskTitle}" (${activeUndoBanner.stepNumber} of ${activeUndoBanner.totalSteps} steps).`,
                    `Selesai "${activeUndoBanner.taskTitle}" (${activeUndoBanner.stepNumber} daripada ${activeUndoBanner.totalSteps} langkah).`,
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleUndoStep(activeUndoBanner.taskId, activeUndoBanner.stepId)
                }
                className="min-h-[30px] inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 hover:border-teal-600 text-xs font-semibold text-teal-700 dark:text-teal-400 transition-colors shrink-0"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>{tr(language, '撤销最后一步', 'Undo', 'Buat Asal')}</span>
              </button>
            </div>
          )}

          {/* Active Tasks Directly Inside the Outer Container */}
          {previewTasks.length > 0 ? (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
              {previewTasks.map((task) => {
                const isOpen = openTaskId === task.id;
                const timeText = formatOptionalTime(task.scheduledTime);
                const simplifiedSteps = getSimplifiedStepsForDisplay(task);
                const totalSimplifiedCount = simplifiedSteps.length;
                const doneSimplifiedCount = simplifiedSteps.filter((s) => s.done).length;
                const remainingStepCount = totalSimplifiedCount - doneSimplifiedCount;
                const currentStepIndex = simplifiedSteps.findIndex((s) => !s.done);
                const currentStep =
                  currentStepIndex >= 0 ? simplifiedSteps[currentStepIndex] : null;
                const lastCompletedStep = [...simplifiedSteps]
                  .reverse()
                  .find((s) => s.done);

                return (
                  <div key={task.id} className="py-2 first:pt-2 last:pb-0 space-y-1.5">
                    {/* Compact Task Title + Step Count Row + Small Expand/Collapse Icon */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        {totalSimplifiedCount === 0 && (
                          <button
                            type="button"
                            onClick={() => onToggleChecklistTask(task.id)}
                            aria-label={tr(
                              language,
                              `完成任务：${task.title}`,
                              `Complete task: ${task.title}`,
                              `Selesaikan tugasan: ${task.title}`,
                            )}
                            className="w-4 h-4 rounded border border-slate-300 dark:border-slate-600 hover:border-teal-600 bg-white dark:bg-slate-950 shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-teal-600"
                          />
                        )}

                        <button
                          type="button"
                          onClick={() => handleToggleOpenTask(task.id)}
                          aria-expanded={isOpen}
                          className="flex-1 min-w-0 text-left flex flex-wrap items-baseline gap-x-2 gap-y-0.5 group focus-visible:outline-2 focus-visible:outline-teal-600 rounded-md"
                        >
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-teal-700 dark:group-hover:text-teal-400 leading-snug break-words transition-colors">
                            {task.title}
                          </span>
                          {(totalSimplifiedCount > 0 || timeText) && (
                            <span className="inline-flex flex-wrap items-center gap-x-1.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                              {totalSimplifiedCount > 0 && (
                                <span>
                                  {tr(
                                    language,
                                    `已完成 ${doneSimplifiedCount} / ${totalSimplifiedCount} 步`,
                                    `${doneSimplifiedCount} of ${totalSimplifiedCount} steps`,
                                    `${doneSimplifiedCount} daripada ${totalSimplifiedCount} langkah`,
                                  )}
                                </span>
                              )}
                              {totalSimplifiedCount > 0 && timeText && (
                                <span aria-hidden="true">·</span>
                              )}
                              {timeText && (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                                  <span>{timeText}</span>
                                </span>
                              )}
                            </span>
                          )}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleOpenTask(task.id)}
                        aria-expanded={isOpen}
                        aria-label={
                          isOpen
                            ? tr(language, `收起：${task.title}`, `Hide steps for ${task.title}`, `Tutup langkah untuk ${task.title}`)
                            : tr(language, `展开：${task.title}`, `Expand steps for ${task.title}`, `Buka langkah untuk ${task.title}`)
                        }
                        className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-teal-600"
                      >
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    {/* One-step-at-a-time view rendered flat and compact */}
                    {isOpen && (
                      totalSimplifiedCount > 0 ? (
                        currentStep && (
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] sm:text-xs font-bold tracking-wide uppercase text-teal-700 dark:text-teal-400 tabular-nums leading-tight">
                                {tr(
                                  language,
                                  `第 ${currentStepIndex + 1} 步 / 共 ${totalSimplifiedCount} 步`,
                                  `STEP ${currentStepIndex + 1} OF ${totalSimplifiedCount}`,
                                  `LANGKAH ${currentStepIndex + 1} DARIPADA ${totalSimplifiedCount}`,
                                )}
                              </span>

                              {lastCompletedStep && (
                                <button
                                  type="button"
                                  onClick={() => handleUndoStep(task.id, lastCompletedStep.id)}
                                  aria-label={tr(
                                    language,
                                    `撤销上一步：${task.title}`,
                                    `Undo last completed step for ${task.title}`,
                                    `Buat asal langkah terakhir untuk ${task.title}`,
                                  )}
                                  className="min-h-[28px] inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                                >
                                  <RotateCcw className="w-3 h-3 shrink-0" aria-hidden="true" />
                                  <span>{tr(language, '撤销', 'Undo', 'Buat Asal')}</span>
                                </button>
                              )}
                            </div>

                            <p className="text-[13px] sm:text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug break-words">
                              {currentStep.text}
                            </p>

                            <div className="pt-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleCompleteCurrentStep(
                                    task,
                                    currentStep,
                                    remainingStepCount,
                                    currentStepIndex + 1,
                                    totalSimplifiedCount,
                                  )
                                }
                                className="min-h-[36px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-teal-600"
                              >
                                <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                                <span>
                                  {remainingStepCount <= 1
                                    ? tr(
                                        language,
                                        '完成最后一步',
                                        'Complete Final Step',
                                        'Selesaikan Langkah Akhir',
                                      )
                                    : tr(
                                        language,
                                        '完成这一步',
                                        'Mark Step Completed',
                                        'Tandakan Langkah Selesai',
                                      )}
                                </span>
                              </button>
                            </div>
                          </div>
                        )
                      ) : (
                        <div className="pl-6 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-slate-600 dark:text-slate-300">
                            {tr(
                              language,
                              '暂未生成简化步骤',
                              'No steps generated yet',
                              'Tiada langkah dijana lagi',
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => onGoToWorkplace('checklist')}
                            className="font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                          >
                            {tr(
                              language,
                              '前往清单生成步骤',
                              'Open Checklist',
                              'Buka Senarai Semak',
                            )}
                          </button>
                        </div>
                      )
                    )}
                  </div>
                );
              })}

              {remainingActiveCount > 0 && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => onGoToWorkplace('checklist')}
                    className="py-0.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    {tr(
                      language,
                      `还有 ${remainingActiveCount} 项待完成任务 · 查看全部任务`,
                      `${remainingActiveCount} more active task${remainingActiveCount === 1 ? '' : 's'} · View All Tasks`,
                      `${remainingActiveCount} lagi tugasan aktif · Lihat Semua Tugasan`,
                    )}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs sm:text-sm font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {tr(
                    language,
                    '今天的待办任务都完成了。',
                    'All active tasks for today are completed.',
                    'Semua tugasan aktif untuk hari ini telah selesai.',
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onGoToWorkplace('checklist')}
                className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline shrink-0"
              >
                {tr(language, '打开清单', 'Open Checklist', 'Buka Senarai')}
              </button>
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6">
        <button
          type="button"
          onClick={() => onGoToCareer('job_prep')}
          className="group w-full text-left p-6 sm:p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 transition-colors flex flex-col justify-between gap-6 min-h-[168px] focus-visible:outline-2 focus-visible:outline-teal-600"
        >
          <div className="w-11 h-11 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0 group-hover:bg-teal-800 transition-colors">
            <FileText className="w-5 h-5" aria-hidden="true" />
          </div>

          <div className="flex items-end justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors">
                {t.primaryAction}
              </h2>
              <p className="text-xs sm:text-sm text-black dark:text-white">
                {tr(
                  language,
                  '个性化求职准备、简历制作、模拟面试、我的进度',
                  'Personalized job prep, resume builder, mock interview, progress',
                  'Persediaan kerja peribadi, bina resume, temu duga, kemajuan',
                )}
              </p>
            </div>
            <ArrowRight
              className="w-5 h-5 text-slate-400 group-hover:text-teal-700 dark:group-hover:text-teal-400 shrink-0 transition-colors"
              aria-hidden="true"
            />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onGoToWorkplace('hub')}
          className="group w-full text-left p-6 sm:p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 transition-colors flex flex-col justify-between gap-6 min-h-[168px] focus-visible:outline-2 focus-visible:outline-teal-600"
        >
          <div className="w-11 h-11 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center shrink-0 group-hover:bg-teal-700 dark:group-hover:bg-teal-400 transition-colors">
            <Briefcase className="w-5 h-5" aria-hidden="true" />
          </div>

          <div className="flex items-end justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors">
                {t.secondaryAction}
              </h2>
              <p className="text-xs sm:text-sm text-black dark:text-white">
                {tr(
                  language,
                  '职场沟通助手、情景模拟、每日清单、任务指引',
                  'Work messages, scenarios, checklist, step guide',
                  'Pembantu mesej, simulasi, senarai harian, panduan tugas',
                )}
              </p>
            </div>
            <ArrowRight
              className="w-5 h-5 text-slate-400 group-hover:text-teal-700 dark:group-hover:text-teal-400 shrink-0 transition-colors"
              aria-hidden="true"
            />
          </div>
        </button>
      </div>
    </div>
  );
}
