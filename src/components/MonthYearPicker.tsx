import { useEffect, useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import { tr } from '../i18n';
import { Language } from '../types';

interface MonthYearPickerProps {
  value: string; // 'YYYY-MM' | 'present' | ''
  onChange: (next: string) => void;
  placeholder: string;
  allowPresent?: boolean;
  alignRight?: boolean;
  hasError?: boolean;
  language: Language;
  ariaLabel: string;
}

const MONTHS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
const MIN_YEAR = 2014;

export function formatMonthYearDisplay(value: string, language: Language): string {
  if (!value) return '';
  if (value === 'present') {
    return tr(language, '至今 (Present)', 'Present', 'Kini (Present)');
  }
  const [y, m] = value.split('-');
  if (!y || !m) return value;
  return `${m}/${y}`;
}

export function MonthYearPicker({
  value,
  onChange,
  placeholder,
  allowPresent = false,
  alignRight = false,
  hasError = false,
  language,
  ariaLabel,
}: MonthYearPickerProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1; // 1-12
  const currentYearStr = String(currentYear);
  const currentMonthStr = String(currentMonth).padStart(2, '0');

  const years = Array.from(
    { length: Math.max(1, currentYear - MIN_YEAR + 1) },
    (_, i) => String(currentYear - i),
  );

  const clampMonthYear = (y: string, m: string): { year: string; month: string } => {
    let yNum = Number(y);
    let mNum = Number(m);
    if (!Number.isFinite(yNum) || yNum > currentYear) {
      yNum = currentYear;
    } else if (yNum < MIN_YEAR) {
      yNum = MIN_YEAR;
    }
    if (!Number.isFinite(mNum) || mNum < 1) {
      mNum = 1;
    } else if (mNum > 12) {
      mNum = 12;
    }
    if (yNum === currentYear && mNum > currentMonth) {
      mNum = currentMonth;
    }
    return {
      year: String(yNum),
      month: String(mNum).padStart(2, '0'),
    };
  };

  const parsedInitial =
    value && value !== 'present' && value.includes('-')
      ? clampMonthYear(value.split('-')[0], value.split('-')[1])
      : { year: currentYearStr, month: currentMonthStr };

  const [draftYear, setDraftYear] = useState(parsedInitial.year);
  const [draftMonth, setDraftMonth] = useState(parsedInitial.month);

  useEffect(() => {
    if (value && value !== 'present' && value.includes('-')) {
      const [y, m] = value.split('-');
      const clamped = clampMonthYear(y, m);
      setDraftYear(clamped.year);
      setDraftMonth(clamped.month);
    }
  }, [value, currentYear, currentMonth]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const formatted = formatMonthYearDisplay(value, language);

  const selectMonthYear = (y: string, m: string) => {
    const clamped = clampMonthYear(y, m);
    setDraftYear(clamped.year);
    setDraftMonth(clamped.month);
    onChange(`${clamped.year}-${clamped.month}`);
  };

  const availableMonths =
    Number(draftYear) >= currentYear
      ? MONTHS.filter((m) => Number(m) <= currentMonth)
      : MONTHS;

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`w-full min-h-[34px] sm:min-h-[44px] px-2.5 sm:px-3 py-1 sm:py-2 rounded-lg sm:rounded-xl border text-left text-xs sm:text-sm flex items-center justify-between gap-2 transition-colors ${
          hasError
            ? 'bg-red-50/50 dark:bg-red-950/20 border-red-400 dark:border-red-700'
            : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 hover:border-teal-600'
        }`}
      >
        <span
          className={`truncate font-mono tabular-nums ${
            formatted ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400 font-sans'
          }`}
        >
          {formatted || placeholder}
        </span>
        <Calendar className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
      </button>

      {open && (
        <div
          className={`absolute ${
            alignRight ? 'right-0 sm:left-0' : 'left-0'
          } top-full mt-1.5 z-40 w-64 max-w-[calc(100vw-2rem)] sm:w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-lg p-3 space-y-3`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-black dark:text-white px-1">
            <span>
              {tr(
                language,
                '滑动选择月份与年份',
                'Scroll to pick Month & Year',
                'Skrol untuk pilih Bulan & Tahun',
              )}
            </span>
            {allowPresent && (
              <button
                type="button"
                onClick={() => {
                  onChange('present');
                  setOpen(false);
                }}
                className={`px-2 py-1 rounded-lg text-[11px] font-medium border ${
                  value === 'present'
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-slate-50 dark:bg-slate-800 text-teal-700 dark:text-teal-400 border-slate-200 dark:border-slate-700'
                }`}
              >
                {tr(language, '至今', 'Present', 'Kini')}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {/* Scrollable Month Column */}
            <div className="space-y-1">
              <p className="text-[11px] text-black dark:text-white px-1">
                {tr(language, '月份', 'Month', 'Bulan')}
              </p>
              <div className="h-44 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 p-1 space-y-1">
                {availableMonths.map((m) => {
                  const hasPicked = Boolean(value && value !== 'present');
                  const active = hasPicked && draftMonth === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => selectMonthYear(draftYear, m)}
                      className={`w-full py-1.5 px-2 rounded-lg text-xs font-mono tabular-nums text-center transition-colors ${
                        active
                          ? 'bg-teal-700 text-white font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Year Column */}
            <div className="space-y-1">
              <p className="text-[11px] text-black dark:text-white px-1">
                {tr(language, '年份', 'Year', 'Tahun')}
              </p>
              <div className="h-44 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 p-1 space-y-1">
                {years.map((y) => {
                  const hasPicked = Boolean(value && value !== 'present');
                  const active = hasPicked && draftYear === y;
                  return (
                    <button
                      key={y}
                      type="button"
                      onClick={() => selectMonthYear(y, draftMonth)}
                      className={`w-full py-1.5 px-2 rounded-lg text-xs font-mono tabular-nums text-center transition-colors ${
                        active
                          ? 'bg-teal-700 text-white font-semibold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {y}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                if (!value) {
                  const clamped = clampMonthYear(draftYear, draftMonth);
                  onChange(`${clamped.year}-${clamped.month}`);
                }
                setOpen(false);
              }}
              className="min-h-[34px] px-3 py-1 rounded-lg bg-teal-700 text-white text-xs font-medium"
            >
              {tr(language, '确定', 'Done', 'Selesai')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
