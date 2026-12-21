import { AlertCircle, Check, Loader2 } from 'lucide-react';
import { tr } from '../i18n';
import { Language } from '../types';
import { SaveState } from '../utils/storage';

interface SaveStatusBadgeProps {
  language: Language;
  state: SaveState;
  showBrowserHint?: boolean;
  compact?: boolean;
}

export function SaveStatusBadge({
  language,
  state,
  showBrowserHint = false,
  compact = false,
}: SaveStatusBadgeProps) {
  if (state === 'idle') return null;

  if (state === 'saving') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-black dark:text-white">
        <Loader2 className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
        <span>{tr(language, '正在保存...', 'Saving...', 'Menyimpan...')}</span>
      </span>
    );
  }

  if (state === 'error') {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400"
      >
        <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>
          {tr(
            language,
            '无法保存到此浏览器',
            'Unable to save in this browser',
            'Tidak dapat disimpan di pelayar ini',
          )}
        </span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-black dark:text-white">
      <Check className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
      <span>
        {compact
          ? tr(language, '已保存在本设备', 'Saved on this device', 'Disimpan di peranti ini')
          : showBrowserHint
            ? tr(
                language,
                '已保存在此设备（仅限当前浏览器）',
                'Saved on this device (this browser only)',
                'Disimpan di peranti ini (pelayar ini sahaja)',
              )
            : tr(language, '已保存在本设备', 'Saved on this device', 'Disimpan di peranti ini')}
      </span>
    </span>
  );
}
