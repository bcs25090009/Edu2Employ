import {
  ArrowRight,
  BookOpen,
  ListChecks,
  MessageSquare,
  Users,
} from 'lucide-react';
import { tr } from '../i18n';
import { Language, WorkplaceSubTab } from '../types';

interface WorkplaceSupportHubProps {
  language: Language;
  onSelectFeature: (feature: WorkplaceSubTab) => void;
}

export function WorkplaceSupportHub({
  language,
  onSelectFeature,
}: WorkplaceSupportHubProps) {
  const featureCards: Array<{
    id: WorkplaceSubTab;
    title: string;
    description: string;
    icon: typeof MessageSquare;
  }> = [
    {
      id: 'communication',
      title: tr(
        language,
        '职场沟通助手',
        'Workplace Communication Helper',
        'Pembantu Komunikasi Kerja',
      ),
      description: tr(
        language,
        '获取在工作场合沟通表达的帮助。',
        'Get help with what to say at work.',
        'Dapatkan bantuan tentang apa yang perlu dikatakan di tempat kerja.',
      ),
      icon: MessageSquare,
    },
    {
      id: 'simulator',
      title: tr(
        language,
        '职场情景模拟',
        'Workplace Situation Simulator',
        'Simulasi Situasi Kerja',
      ),
      description: tr(
        language,
        '练习应对真实的职场情景。',
        'Practise handling real workplace situations.',
        'Berlatih menangani situasi tempat kerja sebenar.',
      ),
      icon: Users,
    },
    {
      id: 'checklist',
      title: tr(
        language,
        '每日职场清单',
        'Daily Workplace Checklist',
        'Senarai Semak Harian',
      ),
      description: tr(
        language,
        '整理并跟进你每天的工作任务。',
        'Organize your daily work tasks.',
        'Susun tugasan kerja harian anda.',
      ),
      icon: ListChecks,
    },
    {
      id: 'guide',
      title: tr(
        language,
        '分步任务指引',
        'Step-by-Step Task Guide',
        'Panduan Tugasan Langkah demi Langkah',
      ),
      description: tr(
        language,
        '把工作任务拆分成更小的步骤。',
        'Break work tasks into smaller steps.',
        'Pecahkan tugasan kerja kepada langkah yang lebih kecil.',
      ),
      icon: BookOpen,
    },
  ];

  return (
    <div className="max-w-4xl mx-auto py-2 sm:py-4 space-y-5 sm:space-y-8">
      <section className="space-y-1.5 sm:space-y-2">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 leading-tight text-balance">
          {tr(language, '职场支持', 'Workplace Support', 'Sokongan Tempat Kerja')}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          {tr(
            language,
            '你今天需要哪方面的帮助？',
            'What would you like help with today?',
            'Apakah bantuan yang anda perlukan hari ini?',
          )}
        </p>
      </section>

      <section
        aria-label={tr(
          language,
          '职场支持工具列表',
          'Workplace support features',
          'Senarai alat sokongan tempat kerja',
        )}
        className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-5"
      >
        {featureCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onSelectFeature(card.id)}
              className="group w-full text-left p-3.5 sm:p-6 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 transition-colors flex flex-col justify-between gap-2.5 sm:gap-4 min-h-0 sm:min-h-[132px] focus-visible:outline-2 focus-visible:outline-teal-600"
            >
              <div className="flex items-center justify-between gap-3 w-full">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-lg sm:rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0 group-hover:bg-teal-700 group-hover:text-white group-hover:border-teal-700 dark:group-hover:bg-teal-600 dark:group-hover:border-teal-600 transition-colors">
                    <Icon className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
                  </div>

                  <h2 className="font-display text-base sm:text-lg md:text-xl font-bold text-slate-900 dark:text-slate-100 group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors leading-snug min-w-0">
                    {card.title}
                  </h2>
                </div>

                <ArrowRight
                  className="w-4 h-4 sm:w-5 sm:h-5 text-slate-400 group-hover:text-teal-700 dark:group-hover:text-teal-400 shrink-0 transition-all group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>

              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {card.description}
              </p>
            </button>
          );
        })}
      </section>
    </div>
  );
}
