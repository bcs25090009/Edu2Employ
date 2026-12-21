import { ArrowRight, CheckCircle2, Circle, Clock, RotateCcw } from 'lucide-react';
import { tr } from '../i18n';
import { Language } from '../types';
import { CareerNextStepPlan, RecommendationTarget } from '../utils/careerNextStep';

interface CareerNextStepCardProps {
  language: Language;
  plan: CareerNextStepPlan;
  onExecuteRecommendation: (target: RecommendationTarget, recommendationId: string) => void;
  onSkipRecommendation: (skipKey: string) => void;
  onResetSkipped: () => void;
  showStepsList?: boolean;
}

export function CareerNextStepCard({
  language,
  plan,
  onExecuteRecommendation,
  onSkipRecommendation,
  onResetSkipped,
  showStepsList = true,
}: CareerNextStepCardProps) {
  const { steps, completedCount, totalCount, recommendation, allRemainingSkipped, hasSkippedSuggestions } =
    plan;

  return (
    <section
      aria-label={tr(language, '你的求职准备进度与下一步', 'Your Career Preparation and Next Step', 'Persediaan Kerjaya dan Langkah Seterusnya')}
      className="w-full min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4"
    >
      {/* Part 1: Your Career Preparation + Current Progress (optional when shown alongside stage cards) */}
      {showStepsList && (
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
            {tr(language, '你的求职准备进度', 'Your Career Preparation', 'Persediaan Kerjaya Anda')}
          </h2>
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
            {tr(
              language,
              `当前进度 · 已完成 ${completedCount} / ${totalCount} 项`,
              `Current progress · ${completedCount} of ${totalCount} completed`,
              `Kemajuan semasa · ${completedCount} daripada ${totalCount} selesai`,
            )}
          </span>
        </div>

        <ul className="space-y-1.5" aria-label={tr(language, '准备步骤状态', 'Preparation steps', 'Langkah persediaan')}>
          {steps.map((step) => {
            const isCurrentFocus =
              !allRemainingSkipped &&
              recommendation.stepId === step.id &&
              step.status !== 'completed';

            return (
              <li
                key={step.id}
                className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-2.5 py-2 rounded-lg transition-colors ${
                  isCurrentFocus ? 'bg-teal-50/70 dark:bg-teal-950/30' : ''
                }`}
              >
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  {step.status === 'completed' ? (
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  ) : step.status === 'in_progress' ? (
                    <Clock
                      className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0 text-xs sm:text-sm leading-snug break-words">
                    <span
                      className={
                        step.status === 'completed'
                          ? 'font-medium text-slate-700 dark:text-slate-300'
                          : isCurrentFocus
                            ? 'font-semibold text-slate-900 dark:text-slate-100'
                            : 'font-medium text-slate-800 dark:text-slate-200'
                      }
                    >
                      {step.label}
                    </span>
                    {step.detailText && (
                      <span className="text-slate-600 dark:text-slate-400">
                        {' '}
                        · {step.detailText}
                      </span>
                    )}
                  </div>
                </div>

                <span
                  className={`text-xs shrink-0 tabular-nums ${
                    step.status === 'completed'
                      ? 'font-semibold text-emerald-800 dark:text-emerald-300'
                      : step.status === 'in_progress'
                        ? 'font-medium text-amber-800 dark:text-amber-300'
                        : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {step.statusLabel}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      )}

      {/* Part 2: Your Next Step Recommendation */}
      <div className={showStepsList ? 'pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3' : 'space-y-3'}>
        <div className="space-y-1">
          <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">
            {tr(language, '你的下一步', 'Your Next Step', 'Langkah Seterusnya')}
          </p>
          <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug">
            {recommendation.title}
          </h3>
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed max-w-2xl">
            {recommendation.reason}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-0.5">
          <button
            type="button"
            onClick={() => onExecuteRecommendation(recommendation.target, recommendation.id)}
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-teal-600"
          >
            <span>{recommendation.actionLabel}</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>

          {recommendation.canSkip && (
            <button
              type="button"
              onClick={() => onSkipRecommendation(recommendation.skipKey)}
              className="min-h-[40px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {tr(language, '暂时跳过', 'Skip for now', 'Langkau buat masa ini')}
            </button>
          )}

          {hasSkippedSuggestions && (
            <button
              type="button"
              onClick={onResetSkipped}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {tr(
                  language,
                  '恢复已跳过建议',
                  'Show skipped suggestions',
                  'Tunjukkan semula cadangan',
                )}
              </span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
