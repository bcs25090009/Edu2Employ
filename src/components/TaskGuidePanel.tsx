import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Loader2,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { IT_ROLES, tr } from '../i18n';
import { ITRoleId, Language, WorkplaceGuideResult } from '../types';
import { readStorage, SaveState, writeStorage } from '../utils/storage';
import { localizeAiErrorMessage, postSseJson, stopTts } from '../utils/streamAndSpeech';
import { SaveStatusBadge } from './SaveStatusBadge';
import { TtsPlaybackBar } from './TtsPlaybackBar';

const TASK_GUIDE_STORAGE_KEY = 'edu2employ_task_guide_v1';

interface SavedTaskGuideSession {
  starterId?: string | null;
  taskQuery: string;
  customGuide: WorkplaceGuideResult | null;
  stepIdx: number;
  oneStepMode: boolean;
}

interface TaskGuidePanelProps {
  language: Language;
  targetRole: ITRoleId;
  simpleLanguage: boolean;
  defaultOneStepMode?: boolean;
  isFullscreen?: boolean;
  targetJobTitle?: string;
  industryLabel?: string;
  jobPrepContext?: unknown;
}

export function TaskGuidePanel({
  language,
  targetRole,
  simpleLanguage,
  defaultOneStepMode = true,
  targetJobTitle,
  industryLabel,
  jobPrepContext,
}: TaskGuidePanelProps) {
  const roleLabel =
    (targetJobTitle && targetJobTitle.trim()) ||
    IT_ROLES.find((r) => r.id === targetRole)?.label[language] ||
    targetRole;

  const [savedSession] = useState<SavedTaskGuideSession | null>(() =>
    readStorage<SavedTaskGuideSession | null>(TASK_GUIDE_STORAGE_KEY, null),
  );

  const [taskQuery, setTaskQuery] = useState<string>(() =>
    savedSession?.customGuide ? (savedSession.taskQuery ?? '') : '',
  );
  const [customGuide, setCustomGuide] = useState<WorkplaceGuideResult | null>(
    () => savedSession?.customGuide ?? null,
  );
  const [stepIdx, setStepIdx] = useState<number>(() =>
    typeof savedSession?.stepIdx === 'number' ? Math.max(0, savedSession.stepIdx) : 0,
  );
  const [oneStepMode, setOneStepMode] = useState<boolean>(() =>
    typeof savedSession?.oneStepMode === 'boolean' ? savedSession.oneStepMode : defaultOneStepMode,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [showExtraInfo, setShowExtraInfo] = useState(false);

  const activeGuide = customGuide;
  const safeStepIdx =
    activeGuide && activeGuide.steps.length > 0
      ? Math.min(stepIdx, activeGuide.steps.length - 1)
      : 0;

  // Persist Task Guide session cleanly on change
  useEffect(() => {
    setSaveState('saving');
    const ok = writeStorage(TASK_GUIDE_STORAGE_KEY, {
      starterId: null,
      taskQuery,
      customGuide,
      stepIdx: safeStepIdx,
      oneStepMode,
    } satisfies SavedTaskGuideSession);
    setSaveState(ok ? 'saved' : 'error');
  }, [taskQuery, customGuide, safeStepIdx, oneStepMode]);

  useEffect(() => {
    return () => {
      stopTts();
    };
  }, []);

  const runTaskGuide = async (promptText: string, detailLevel: 'normal' | 'simpler' = 'normal') => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setError(null);
    stopTts();

    try {
      const res = await postSseJson<WorkplaceGuideResult>(
        '/api/workplace/guide',
        {
          question: trimmed,
          detailLevel,
          targetRole: roleLabel,
          targetJobTitle: targetJobTitle?.trim() || undefined,
          industryLabel: industryLabel?.trim() || undefined,
          jobPrepContext: jobPrepContext || undefined,
          language,
          simpleLanguage: simpleLanguage || detailLevel === 'simpler',
        },
        (partial) => {
          if (!partial.taskTitle && (!partial.steps || partial.steps.length === 0)) return;
          setCustomGuide({
            taskTitle: partial.taskTitle || trimmed,
            overview: partial.overview || '',
            steps: Array.isArray(partial.steps) ? partial.steps : [],
            unfamiliarTerms: Array.isArray(partial.unfamiliarTerms)
              ? partial.unfamiliarTerms
              : [],
            example: partial.example || '',
            safetyTip: partial.safetyTip || '',
          });
          setStepIdx(0);
        },
      );
      setCustomGuide(res);
      setStepIdx(0);
    } catch (err) {
      setError(
        localizeAiErrorMessage(
          err,
          language,
          tr(language, '无法生成任务指引。', 'Unable to generate guidance.', 'Tidak dapat menjana panduan.'),
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetGuide = () => {
    if (loading) return;
    stopTts();
    setCustomGuide(null);
    setTaskQuery('');
    setStepIdx(0);
    setShowExtraInfo(false);
    setError(null);
  };

  const hasExtraInfo = Boolean(
    activeGuide && (activeGuide.example || activeGuide.unfamiliarTerms.length > 0),
  );
  const simplerTargetText = taskQuery.trim() || activeGuide?.taskTitle || '';

  return (
    <div className="p-3.5 sm:p-5 space-y-3">
      {/* Top Status & Quick Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
        <SaveStatusBadge language={language} state={saveState} compact />

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setOneStepMode((v) => !v)}
            className={`min-h-[28px] px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
              oneStepMode
                ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-400 text-teal-800 dark:text-teal-300'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            {oneStepMode
              ? tr(language, '一次一步：开', 'One Step: ON', 'Satu Langkah: HIDUP')
              : tr(language, '显示全部步骤', 'All Steps', 'Semua Langkah')}
          </button>

          <button
            type="button"
            onClick={() => runTaskGuide(simplerTargetText, 'simpler')}
            disabled={loading || !simplerTargetText}
            className="min-h-[28px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-teal-600 text-[11px] font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50"
          >
            {tr(language, '更简单说明', 'Simpler', 'Lebih Mudah')}
          </button>

          <button
            type="button"
            onClick={handleResetGuide}
            disabled={loading || (!activeGuide && !taskQuery.trim())}
            title={tr(language, '重置步骤', 'Reset guide', 'Set semula')}
            className="min-h-[28px] inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-black dark:text-white hover:border-teal-600 disabled:opacity-50"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>{tr(language, '重置', 'Reset', 'Set Semula')}</span>
          </button>
        </div>
      </div>

      {/* Direct Task Input */}
      <div className="space-y-2">
        <div className="min-w-0 space-y-1">
          <label
            htmlFor="task-guide-custom-input"
            className="block text-[11px] font-medium text-black dark:text-white"
          >
            {tr(language, '请输入任务', 'Enter Task', 'Masukkan Tugasan')}
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id="task-guide-custom-input"
              type="text"
              value={taskQuery}
              onChange={(e) => setTaskQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && taskQuery.trim() && !loading) {
                  e.preventDefault();
                  void runTaskGuide(taskQuery, 'normal');
                }
              }}
              placeholder={tr(
                language,
                '例如：怎么提交工作汇报、整理客户资料或处理日常任务？',
                'e.g., How do I write a daily update or handle a work task?',
                'cth., Bagaimana menulis kemas kini harian atau mengurus tugasan?',
              )}
              className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400/60 dark:placeholder:text-slate-400/50 focus:outline-none focus:border-teal-600"
            />
            <button
              type="button"
              onClick={() => runTaskGuide(taskQuery, 'normal')}
              disabled={!taskQuery.trim() || loading}
              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shrink-0 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {loading
                  ? tr(language, '生成中', 'Loading', 'Menjana')
                  : tr(language, '生成步骤', 'Get Steps', 'Jana')}
              </span>
            </button>
          </div>
        </div>
        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
      </div>

      {/* Active Guide Card or Calm Empty Prompt */}
      {activeGuide ? (
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 p-3 sm:p-4 space-y-2.5">
          <div className="space-y-0.5">
            <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              {activeGuide.taskTitle}
            </h3>
            {activeGuide.overview && (
              <p className="text-xs text-black dark:text-white leading-snug">
                {activeGuide.overview}
              </p>
            )}
          </div>

          {activeGuide.steps.length > 0 &&
            (oneStepMode ? (
              <div className="p-3 rounded-xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                    {tr(
                      language,
                      `第 ${safeStepIdx + 1} 步 / 共 ${activeGuide.steps.length} 步`,
                      `Step ${safeStepIdx + 1} of ${activeGuide.steps.length}`,
                      `Langkah ${safeStepIdx + 1} daripada ${activeGuide.steps.length}`,
                    )}
                  </span>
                  <TtsPlaybackBar
                    controlKey="coach-guide-step"
                    text={activeGuide.steps[safeStepIdx] || ''}
                    language={language}
                    readLabel={tr(language, '朗读此步', 'Read Step', 'Baca Langkah')}
                    compact
                  />
                </div>

                <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                  {activeGuide.steps[safeStepIdx]}
                </p>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={safeStepIdx === 0}
                    onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                    className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{tr(language, '上一步', 'Previous', 'Sebelum')}</span>
                  </button>

                  <button
                    type="button"
                    disabled={safeStepIdx >= activeGuide.steps.length - 1}
                    onClick={() =>
                      setStepIdx((i) => Math.min(activeGuide.steps.length - 1, i + 1))
                    }
                    className="min-h-[30px] inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold disabled:opacity-40"
                  >
                    <span>{tr(language, '下一步', 'Next', 'Seterusnya')}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-black dark:text-white">
                    {tr(language, '操作步骤', 'Steps', 'Langkah')}
                  </span>
                  <TtsPlaybackBar
                    controlKey="coach-guide-all"
                    text={`${activeGuide.taskTitle}. ${activeGuide.steps.join('. ')}`}
                    language={language}
                    readLabel={tr(language, '朗读全部', 'Read All', 'Baca Semua')}
                    compact
                  />
                </div>
                <ol className="space-y-1">
                  {activeGuide.steps.map((stepText, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200"
                    >
                      <span className="font-mono text-[11px] font-bold text-teal-700 dark:text-teal-400 pt-0.5 tabular-nums shrink-0">
                        {idx + 1}.
                      </span>
                      <span className="leading-snug">{stepText}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}

          {activeGuide.safetyTip && (
            <p className="text-[11px] sm:text-xs text-black dark:text-white">
              <strong className="font-semibold text-black dark:text-white">
                {tr(language, '提示：', 'Tip: ', 'Tip: ')}
              </strong>
              {activeGuide.safetyTip}
            </p>
          )}

          {hasExtraInfo && (
            <div className="pt-1 border-t border-slate-200/80 dark:border-slate-700/80">
              <button
                type="button"
                onClick={() => setShowExtraInfo((v) => !v)}
                aria-expanded={showExtraInfo}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline"
              >
                {showExtraInfo ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {showExtraInfo
                    ? tr(language, '收起例子与词汇', 'Hide Example & Key Terms', 'Tutup Contoh & Istilah')
                    : tr(language, '查看例子与词汇', 'Show Example & Key Terms', 'Lihat Contoh & Istilah')}
                </span>
              </button>

              {showExtraInfo && (
                <div className="mt-2 space-y-2">
                  {activeGuide.example && (
                    <div className="p-2.5 rounded-lg bg-teal-50/50 dark:bg-teal-950/25 border border-teal-200/80 dark:border-teal-900 space-y-0.5">
                      <p className="text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                        {tr(language, '参考例子', 'Example', 'Contoh')}
                      </p>
                      <p className="text-xs text-slate-800 dark:text-slate-200 whitespace-pre-line leading-snug">
                        {activeGuide.example}
                      </p>
                    </div>
                  )}

                  {activeGuide.unfamiliarTerms.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-0.5">
                      <p className="text-[11px] font-semibold text-black dark:text-white">
                        {tr(language, '常见词汇', 'Key Terms', 'Istilah Penting')}
                      </p>
                      <ul className="list-disc pl-4 space-y-0.5 text-[11px] sm:text-xs text-black dark:text-white">
                        {activeGuide.unfamiliarTerms.map((term, idx) => (
                          <li key={idx}>{term}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 p-4 text-center space-y-1">
          <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
            {tr(
              language,
              '请在上方输入你需要处理的工作任务',
              'Enter a workplace task above to get step-by-step guidance.',
              'Masukkan tugasan kerja di atas untuk mendapatkan panduan langkah demi langkah.',
            )}
          </p>
          <p className="text-[11px] text-black dark:text-white">
            {tr(
              language,
              '系统会将任务拆解成清晰、可一步一步执行的步骤。',
              'Tasks will be broken down into clear, predictable steps.',
              'Tugasan akan dipecahkan kepada langkah yang jelas dan teratur.',
            )}
          </p>
        </div>
      )}
    </div>
  );
}
