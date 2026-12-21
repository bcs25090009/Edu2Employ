import { Loader2, Pause, Play, RefreshCw, RotateCcw, Square, Volume2 } from 'lucide-react';
import { tr } from '../i18n';
import { Language } from '../types';
import { ttsController } from '../utils/mixedTts';
import { useTtsPlayback } from '../utils/streamAndSpeech';

interface TtsPlaybackBarProps {
  controlKey: string;
  text: string;
  language: Language;
  readLabel: string;
  compact?: boolean;
  onActionStart?: () => void;
}

export function TtsPlaybackBar({
  controlKey,
  text,
  language,
  readLabel,
  compact = false,
  onActionStart,
}: TtsPlaybackBarProps) {
  const {
    supported,
    isThisActive,
    isStarting,
    isPlaying,
    isPaused,
    isCompleted,
    hasError,
    currentIndex,
    totalSegments,
    error,
    warning,
  } = useTtsPlayback(controlKey);

  if (!supported || !text.trim()) return null;

  const btnHeight = compact ? 'min-h-[30px]' : 'min-h-[34px]';
  const showControls =
    isThisActive && (isStarting || isPlaying || isPaused || isCompleted || hasError);

  const handlePrimaryPlay = () => {
    onActionStart?.();
    if (isPlaying) {
      ttsController.pause();
    } else if (isPaused) {
      ttsController.resume();
    } else if (!isStarting) {
      void ttsController.play(text, { key: controlKey, fallbackLang: language });
    }
  };

  return (
    <div className="inline-flex flex-col items-end gap-1.5">
      <div className="inline-flex flex-wrap items-center gap-1.5">
        {/* Existing Read Aloud / Starting / Pause / Resume primary button */}
        <button
          type="button"
          onClick={handlePrimaryPlay}
          disabled={isStarting}
          className={`${btnHeight} inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-lg sm:rounded-xl border text-xs font-medium transition-colors disabled:opacity-75 ${
            isPlaying || isPaused
              ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-200'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-teal-600 text-slate-700 dark:text-slate-200'
          }`}
          aria-label={
            isStarting
              ? tr(language, '正在准备语音', 'Starting audio', 'Menyediakan suara')
              : isPlaying
                ? tr(language, '暂停朗读', 'Pause', 'Jeda')
                : isPaused
                  ? tr(language, '继续朗读', 'Resume', 'Sambung')
                  : readLabel
          }
        >
          {isStarting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600 dark:text-teal-400" aria-hidden="true" />
          ) : isPlaying ? (
            <Pause className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
          ) : isPaused ? (
            <Play className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
          ) : (
            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>
            {isStarting
              ? tr(language, '准备朗读...', 'Starting...', 'Memulakan...')
              : isPlaying
                ? tr(language, '暂停', 'Pause', 'Jeda')
                : isPaused
                  ? tr(language, '继续', 'Resume', 'Sambung')
                  : readLabel}
          </span>
          {(isPlaying || isPaused) && totalSegments > 0 && (
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-900/80 border border-teal-200 dark:border-teal-800 tabular-nums">
              {Math.min(currentIndex + 1, totalSegments)}/{totalSegments}
            </span>
          )}
        </button>

        {/* Stop + Replay + Retry controls */}
        {showControls && (
          <>
            {(isStarting || isPlaying || isPaused) && (
              <button
                type="button"
                onClick={() => ttsController.stop(true)}
                className={`${btnHeight} inline-flex items-center gap-1 px-2.5 py-1 rounded-lg sm:rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-red-400 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors`}
                aria-label={tr(language, '停止朗读', 'Stop', 'Henti')}
              >
                <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                <span>{tr(language, '停止', 'Stop', 'Henti')}</span>
              </button>
            )}

            {!isStarting && !hasError && (
              <button
                type="button"
                onClick={() => {
                  onActionStart?.();
                  void ttsController.play(text, { key: controlKey, fallbackLang: language });
                }}
                className={`${btnHeight} inline-flex items-center gap-1 px-2.5 py-1 rounded-lg sm:rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-600 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors`}
                aria-label={tr(language, '重播', 'Replay', 'Ulang')}
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>{tr(language, '重播', 'Replay', 'Ulang')}</span>
              </button>
            )}

            {hasError && (
              <button
                type="button"
                onClick={() => {
                  onActionStart?.();
                  void ttsController.retry();
                }}
                className={`${btnHeight} inline-flex items-center gap-1 px-2.5 py-1 rounded-lg sm:rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 hover:border-red-500 text-xs font-medium text-red-700 dark:text-red-300 transition-colors`}
                aria-label={tr(language, '重试', 'Retry', 'Cuba Semula')}
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>{tr(language, '重试', 'Retry', 'Cuba Semula')}</span>
              </button>
            )}
          </>
        )}
      </div>

      {hasError && error && (
        <p role="alert" className="text-[11px] text-red-600 dark:text-red-400 max-w-sm text-right leading-snug">
          {error}
        </p>
      )}
      {!hasError && isThisActive && warning && (
        <p className="text-[11px] text-amber-600 dark:text-amber-400 max-w-sm text-right leading-snug">
          {warning}
        </p>
      )}
    </div>
  );
}
