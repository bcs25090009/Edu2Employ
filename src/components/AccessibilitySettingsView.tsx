import { BookOpen, Bot, Eye, Layers, Moon, RotateCcw, Sparkles, Sun, Volume2 } from 'lucide-react';
import { tr } from '../i18n';
import { CoachDockSide, ContrastMode, Language, SensoryPreferences } from '../types';

interface AccessibilitySettingsViewProps {
  language: Language;
  onChangeLanguage: (lang: Language) => void;
  sensory: SensoryPreferences;
  onChangeSensory: (next: SensoryPreferences) => void;
  coachDockSide: CoachDockSide;
  onChangeCoachDockSide: (side: CoachDockSide) => void;
  onResetCoachDockSide: () => void;
}

export function AccessibilitySettingsView({
  language,
  onChangeLanguage,
  sensory,
  onChangeSensory,
  coachDockSide,
  onChangeCoachDockSide,
  onResetCoachDockSide,
}: AccessibilitySettingsViewProps) {
  const contrastOptions: Array<{ id: ContrastMode; label: string }> = [
    { id: 'standard', label: tr(language, '标准', 'Standard', 'Piawai') },
    { id: 'soft', label: tr(language, '柔和护眼', 'Soft', 'Lembut') },
    { id: 'high', label: tr(language, '高对比度', 'High Contrast', 'Kontras Tinggi') },
  ];

  const onLabel = tr(language, '开', 'ON', 'ON');
  const offLabel = tr(language, '关', 'OFF', 'OFF');

  const toggleRows = [
    {
      id: 'simpleLanguage',
      title: tr(language, '简单语言模式', 'Simple Language Mode', 'Mod Bahasa Mudah'),
      desc: tr(language, '使用更短、更直接的句子。', 'Shorter, direct sentences.', 'Ayat pendek dan ringkas.'),
      icon: BookOpen,
      enabled: sensory.simpleLanguage,
      onToggle: () => onChangeSensory({ ...sensory, simpleLanguage: !sensory.simpleLanguage }),
    },
    {
      id: 'focusedView',
      title: tr(language, '单步专注视图', 'One-Step Focus View', 'Fokus Satu Langkah'),
      desc: tr(language, '任务指引每次仅看一步。', 'One step at a time in guides.', 'Satu langkah pada satu masa.'),
      icon: Layers,
      enabled: sensory.focusedView,
      onToggle: () => onChangeSensory({ ...sensory, focusedView: !sensory.focusedView }),
    },
    {
      id: 'reducedMotion',
      title: tr(language, '减弱动画', 'Reduced Motion', 'Kurangkan Pergerakan'),
      desc: tr(language, '关闭界面过渡动画。', 'Turns off transition animations.', 'Matikan animasi peralihan.'),
      icon: Sparkles,
      enabled: sensory.reducedMotion,
      onToggle: () => onChangeSensory({ ...sensory, reducedMotion: !sensory.reducedMotion }),
    },
    {
      id: 'ttsEnabled',
      title: tr(language, '默认语音朗读', 'Auto Read Aloud', 'Bacaan Suara Automatik'),
      desc: tr(language, '面试提问时自动朗读题目。', 'Reads interview questions aloud.', 'Baca soalan temu duga secara automatik.'),
      icon: Volume2,
      enabled: sensory.ttsEnabled,
      onToggle: () => onChangeSensory({ ...sensory, ttsEnabled: !sensory.ttsEnabled }),
    },
  ];

  return (
    <div className="space-y-5">
      <p className="text-xs text-black dark:text-white">
        {tr(
          language,
          '设置立即生效，仅保存在当前设备的此浏览器中。',
          'Changes apply immediately and save in this browser on this device only.',
          'Tetapan berkuat kuasa serta-merta dan disimpan dalam pelayar peranti ini sahaja.',
        )}
      </p>

      {/* Theme & Language */}
      <div className="space-y-4">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-black dark:text-white">
            {tr(language, '界面语言', 'Language', 'Bahasa')}
          </p>
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            {[
              { id: 'zh' as Language, label: '中文' },
              { id: 'en' as Language, label: 'English' },
              { id: 'ms' as Language, label: 'Melayu' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeLanguage(item.id)}
                className={`min-h-[36px] px-2 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  language === item.id
                    ? 'bg-teal-700 text-white'
                    : 'text-black dark:text-white hover:bg-white/60 dark:hover:bg-slate-900/60'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-black dark:text-white flex items-center gap-1.5">
            {sensory.darkMode ? (
              <Moon className="w-3.5 h-3.5 text-teal-400" aria-hidden="true" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
            )}
            <span>{tr(language, '外观主题', 'Theme', 'Tema')}</span>
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChangeSensory({ ...sensory, darkMode: true })}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                sensory.darkMode
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {tr(language, '低刺激深色', 'Calm Dark', 'Gelap Tenang')}
            </button>
            <button
              type="button"
              onClick={() => onChangeSensory({ ...sensory, darkMode: false })}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                !sensory.darkMode
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {tr(language, '柔和浅色', 'Soft Light', 'Cerah Lembut')}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-black dark:text-white flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
            <span>{tr(language, '视觉对比度', 'Contrast Mode', 'Mod Kontras')}</span>
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {contrastOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeSensory({ ...sensory, contrastMode: opt.id })}
                className={`min-h-[36px] px-2 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                  sensory.contrastMode === opt.id
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-black dark:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* AI Job Coach Button Position & Restore Default */}
        <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
          <p className="text-xs font-semibold text-black dark:text-white flex items-center gap-1.5">
            <Bot className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
            <span>
              {tr(
                language,
                'AI Job Coach 按钮位置',
                'AI Job Coach Button Position',
                'Kedudukan Butang AI Job Coach',
              )}
            </span>
          </p>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="AI Job Coach Button Position">
            <button
              type="button"
              aria-pressed={coachDockSide === 'left'}
              onClick={() => onChangeCoachDockSide('left')}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-teal-600 ${
                coachDockSide === 'left'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-500'
              }`}
            >
              {tr(language, '左下角 (Bottom-left)', 'Bottom-left', 'Bawah-kiri')}
            </button>
            <button
              type="button"
              aria-pressed={coachDockSide === 'right'}
              onClick={() => onChangeCoachDockSide('right')}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-teal-600 ${
                coachDockSide === 'right'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-500'
              }`}
            >
              {tr(language, '右下角 (Bottom-right)', 'Bottom-right', 'Bawah-kanan')}
            </button>
          </div>
          <button
            type="button"
            onClick={onResetCoachDockSide}
            className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-500 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-teal-600"
          >
            <RotateCcw className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
            <span>
              {tr(
                language,
                '恢复默认位置（右下角）',
                'Restore Default Position',
                'Pulihkan Kedudukan Lalai',
              )}
            </span>
          </button>
          <p className="text-[11px] text-black dark:text-white">
            {tr(
              language,
              '仅调整悬浮按钮位置，不会重置对话记录。',
              'Moves only the floating button. Keeps all conversations.',
              'Hanya mengalihkan butang terapung. Perbualan kekal selamat.',
            )}
          </p>
        </div>
      </div>

      {/* Sensory Toggles */}
      <div className="space-y-2.5 border-t border-slate-200 dark:border-slate-800 pt-3">
        {toggleRows.map((row) => {
          const Icon = row.icon;
          return (
            <button
              key={row.id}
              type="button"
              onClick={row.onToggle}
              aria-pressed={row.enabled}
              className={`w-full text-left px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 transition-colors focus-visible:outline-2 focus-visible:outline-teal-600 ${
                row.enabled
                  ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-400 dark:border-teal-700 text-teal-900 dark:text-teal-100'
                  : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-teal-500'
              }`}
            >
              <span className="space-y-0.5 min-w-0">
                <span className="text-xs sm:text-sm font-medium flex items-center gap-2">
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      row.enabled
                        ? 'text-teal-700 dark:text-teal-300'
                        : 'text-teal-600 dark:text-teal-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{row.title}</span>
                </span>
                <span className="block text-[11px] font-normal text-black dark:text-white">
                  {row.desc}
                </span>
              </span>
              <span
                className={`min-w-[44px] text-center px-2.5 py-1 rounded-lg border text-[11px] font-semibold shrink-0 transition-colors ${
                  row.enabled
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
              >
                {row.enabled ? onLabel : offLabel}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
