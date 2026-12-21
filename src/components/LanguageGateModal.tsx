import { ArrowRight } from 'lucide-react';
import { Language } from '../types';
import { Logo } from './Logo';

interface LanguageGateModalProps {
  onConfirm: (language: Language) => void;
}

const LANGUAGE_OPTIONS: Array<{
  id: Language;
  nativeTitle: string;
  subtitle: string;
}> = [
  {
    id: 'zh',
    nativeTitle: '中文（简体）',
    subtitle: '以简体中文浏览界面，IT 简历仍支持英文导出',
  },
  {
    id: 'en',
    nativeTitle: 'English',
    subtitle: 'Navigate and practice in clear, direct English',
  },
  {
    id: 'ms',
    nativeTitle: 'Bahasa Melayu',
    subtitle: 'Gunakan antara muka dalam Bahasa Melayu yang jelas',
  },
];

export function LanguageGateModal({ onConfirm }: LanguageGateModalProps) {
  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-center px-4 py-10 sm:px-6">
      <div className="w-full max-w-2xl mx-auto space-y-10">
        <div className="space-y-4">
          <Logo />
          <div className="space-y-2 pt-2">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
              选择语言 · Choose Language · Pilih Bahasa
            </h1>
            <p className="text-sm sm:text-base text-black dark:text-white">
              点击一种语言直接进入，之后可在右上角设置随时切换。
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
          {LANGUAGE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onConfirm(opt.id)}
              className="w-full min-h-[76px] py-5 px-2 sm:px-4 text-left flex items-center justify-between gap-4 hover:bg-teal-50/60 dark:hover:bg-teal-950/30 transition-colors focus-visible:outline-2 focus-visible:outline-teal-600 group"
            >
              <div className="space-y-0.5 min-w-0">
                <p className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100">
                  {opt.nativeTitle}
                </p>
                <p className="text-xs sm:text-sm text-black dark:text-white">
                  {opt.subtitle}
                </p>
              </div>
              <ArrowRight
                className="w-5 h-5 text-slate-400 group-hover:text-teal-600 dark:group-hover:text-teal-400 group-hover:translate-x-0.5 transition-all shrink-0"
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}
