import { ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { isResumeTechRole, resolveResumeRoleProfile } from '../data/resumeIndustries';
import { DEFAULT_RESUME, tr, WORK_MODES } from '../i18n';
import { Language, ResumeColorId, ResumeData, ResumeTemplateId } from '../types';
import { formatMonthYearDisplay } from './MonthYearPicker';

interface ResumePreviewSheetProps {
  resume: ResumeData;
  language: Language;
  templateOverride?: ResumeTemplateId;
  colorOverride?: ResumeColorId;
  compact?: boolean;
}

const A4_WIDTH = 794; // 210mm at 96 DPI
const A4_HEIGHT = 1123; // 297mm at 96 DPI

const COLOR_MAP: Record<
  ResumeColorId,
  {
    text: string;
    bg: string;
    softBg: string;
    border: string;
  }
> = {
  teal: {
    text: 'text-teal-800',
    bg: 'bg-teal-800',
    softBg: 'bg-teal-50',
    border: 'border-teal-700',
  },
  navy: {
    text: 'text-blue-900',
    bg: 'bg-blue-900',
    softBg: 'bg-blue-50',
    border: 'border-blue-900',
  },
  slate: {
    text: 'text-slate-700',
    bg: 'bg-slate-700',
    softBg: 'bg-slate-100',
    border: 'border-slate-700',
  },
  sage: {
    text: 'text-emerald-800',
    bg: 'bg-emerald-800',
    softBg: 'bg-emerald-50',
    border: 'border-emerald-800',
  },
  charcoal: {
    text: 'text-zinc-900',
    bg: 'bg-zinc-900',
    softBg: 'bg-zinc-100',
    border: 'border-zinc-900',
  },
};

export function ResumePreviewSheet({
  resume,
  language,
  templateOverride,
  colorOverride,
  compact = false,
}: ResumePreviewSheetProps) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLElement | null>(null);
  const [outerWidth, setOuterWidth] = useState<number>(compact ? 280 : 540);
  const [innerHeight, setInnerHeight] = useState<number>(A4_HEIGHT);

  useLayoutEffect(() => {
    const outerEl = outerRef.current;
    const innerEl = innerRef.current;
    if (!outerEl) return;

    const measure = () => {
      const rect = outerEl.getBoundingClientRect();
      if (rect.width > 0) {
        setOuterWidth(rect.width);
      }
      if (!compact && innerEl) {
        const nextH = Math.max(A4_HEIGHT, innerEl.scrollHeight);
        setInnerHeight(nextH);
      }
    };

    measure();

    const observer = new ResizeObserver(() => {
      measure();
    });
    observer.observe(outerEl);
    if (!compact && innerEl) {
      observer.observe(innerEl);
    }
    return () => observer.disconnect();
  }, [compact, resume, templateOverride, colorOverride]);

  const templateId = templateOverride ?? resume.templateId ?? 'modern_split';
  const colorId = colorOverride ?? resume.colorId ?? 'teal';
  const palette = COLOR_MAP[colorId] ?? COLOR_MAP.teal;

  const sample = DEFAULT_RESUME.en;
  const roleFallbackProfile = resolveResumeRoleProfile(resume.industry, resume.targetJobTitle);
  const hasExplicitIndustryOrJob = Boolean(resume.industry || resume.targetJobTitle?.trim());

  const display: ResumeData = compact
    ? {
        ...resume,
        fullName: resume.fullName || sample.fullName,
        targetJobTitle:
          resume.targetJobTitle || (hasExplicitIndustryOrJob ? roleFallbackProfile.effectiveJobTitle : 'Target Job Title'),
        email: resume.email || sample.email,
        phone: resume.phone || sample.phone,
        malaysiaCity: resume.malaysiaCity || sample.malaysiaCity,
        workMode: resume.workMode || sample.workMode,
        hasPortfolio: resume.hasPortfolio || (hasExplicitIndustryOrJob ? false : sample.hasPortfolio),
        githubOrPortfolio:
          resume.githubOrPortfolio || (hasExplicitIndustryOrJob ? '' : sample.githubOrPortfolio),
        summary:
          resume.summary ||
          (hasExplicitIndustryOrJob ? roleFallbackProfile.summary.en : sample.summary),
        skillsCore:
          resume.skillsCore ||
          (hasExplicitIndustryOrJob ? roleFallbackProfile.coreSkills.slice(0, 5).join(', ') : sample.skillsCore),
        skillsTools:
          resume.skillsTools ||
          (hasExplicitIndustryOrJob ? roleFallbackProfile.toolSkills.slice(0, 4).join(', ') : sample.skillsTools),
        experiences: resume.experiences.some((e) => e.title.trim() || e.bullets.length > 0)
          ? resume.experiences
          : hasExplicitIndustryOrJob
            ? [
                {
                  id: 'sample-exp-1',
                  title: roleFallbackProfile.effectiveJobTitle,
                  organization: 'Practical Experience',
                  startDate: '2025-01',
                  endDate: 'present',
                  period: '01/2025 - Present',
                  rawNotes: '',
                  bullets: roleFallbackProfile.bullets.en.slice(0, 2),
                },
              ]
            : sample.experiences,
        education: resume.education || 'Qualification / School · 2022 - 2025',
        certifications:
          resume.includeCertifications === false
            ? ''
            : resume.certifications || (hasExplicitIndustryOrJob ? '' : sample.certifications),
        languages: resume.languages?.length > 0 ? resume.languages : sample.languages,
      }
    : resume;

  const isTech = isResumeTechRole(display.industry, display.targetJobTitle);
  const showCerts = display.includeCertifications !== false && Boolean(display.certifications.trim());
  const showProjects = Boolean(display.includeProjects) && Boolean(display.projects?.trim());
  const showAchievements = Boolean(display.includeAchievements) && Boolean(display.achievements?.trim());
  const targetTitleDisplay = (display.targetJobTitle || '').trim();

  const labels = {
    summary: 'Professional Summary',
    skills: isTech ? 'Technical Skills' : 'Skills & Strengths',
    core: isTech ? 'Core' : 'Key Skills',
    tools: isTech ? 'Tools' : 'Tools & Systems',
    experience: 'Work Experience',
    projects: 'Projects',
    education: 'Education',
    certs: isTech ? 'Certifications' : 'Certifications & Training',
    achievements: 'Achievements',
    langs: 'Languages',
    contact: 'Contact',
    workStyle: 'Work Style Preference',
    fallbackName: 'Your Name',
    emptyHint: tr(
      language,
      '在左侧用英文填写内容后，这里将实时呈现你的简历排版。',
      'Fill in the guided steps to see your live resume here.',
      'Isi langkah berpandu dalam Bahasa Inggeris di sebelah kiri untuk melihat susun atur resume anda di sini.',
    ),
  };

  const workModeLabel =
    WORK_MODES.find((w) => w.value === display.workMode)?.label.en || '';
  const locationLine = [display.malaysiaCity, workModeLabel].filter(Boolean).join(' · ');
  const formattedPhone = display.phone.trim() ? `+60 ${display.phone.trim()}` : '';
  const portfolioLine =
    display.hasPortfolio && display.githubOrPortfolio.trim()
      ? display.githubOrPortfolio.trim()
      : '';

  const formatExpPeriod = (startDate: string, endDate: string, fallbackPeriod: string) => {
    if (startDate || endDate) {
      const s = formatMonthYearDisplay(startDate, 'en');
      const e = formatMonthYearDisplay(endDate, 'en');
      return [s, e].filter(Boolean).join(' - ');
    }
    return fallbackPeriod;
  };

  const validLanguages = (display.languages || []).filter(
    (l) => l.languageName.trim() && l.grade.trim(),
  );
  const formattedLanguages = validLanguages
    .map((l) => `${l.languageName} (${l.grade})`)
    .join(' · ');

  const name = display.fullName.trim() || labels.fallbackName;
  const hasAnyContent =
    Boolean(display.fullName.trim()) ||
    Boolean(targetTitleDisplay) ||
    Boolean(display.email.trim()) ||
    Boolean(display.phone.trim()) ||
    Boolean(display.summary.trim()) ||
    Boolean(display.skillsCore.trim()) ||
    Boolean(display.skillsTools.trim()) ||
    Boolean(display.education.trim()) ||
    showProjects ||
    showAchievements ||
    validLanguages.length > 0 ||
    display.experiences.some((e) => e.title.trim() || e.bullets.some((b) => b.trim()));

  const scale = Math.min(1.35, Math.max(0.1, outerWidth / A4_WIDTH));
  const targetLogicalHeight = compact ? A4_HEIGHT : Math.max(A4_HEIGHT, innerHeight);
  const scaledOuterHeight = Math.round(targetLogicalHeight * scale);

  const renderLinesList = (rawText: string) => {
    const lines = rawText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length <= 1) {
      return <p className="text-[13px] leading-relaxed text-slate-700">{lines[0] || rawText}</p>;
    }
    return (
      <ul className="list-disc pl-4 space-y-1 text-[13px] leading-relaxed text-slate-700">
        {lines.map((line, i) => (
          <li key={i}>{line.replace(/^[-•*]\s*/, '')}</li>
        ))}
      </ul>
    );
  };

  const renderA4Frame = (sheetNode: ReactNode) => (
    <div
      ref={outerRef}
      style={{ height: `${scaledOuterHeight}px` }}
      className="print-only-sheet print-a4-outer relative w-full bg-white text-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm overflow-hidden"
    >
      <div
        style={{
          width: `${A4_WIDTH}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
        className="print-a4-inner absolute top-0 left-0"
      >
        {sheetNode}
      </div>
    </div>
  );

  // Template 1: Modern Split Sidebar (fixed A4 794x1123 proportions)
  if (templateId === 'modern_split') {
    return renderA4Frame(
      <article
        ref={innerRef}
        className={`bg-white text-slate-900 grid grid-cols-12 ${
          compact ? 'h-[1123px] overflow-hidden' : 'min-h-[1123px]'
        }`}
      >
        <aside className={`col-span-4 ${palette.softBg} p-7 space-y-5 border-r border-slate-200`}>
          <div className="space-y-1.5">
            <h2
              className={`font-display text-[22px] leading-tight font-bold ${
                display.fullName.trim() ? palette.text : 'text-slate-400'
              }`}
            >
              {name}
            </h2>
            {targetTitleDisplay && (
              <p className="text-[13px] font-semibold text-slate-700 leading-snug">
                {targetTitleDisplay}
              </p>
            )}
            {locationLine && (
              <p className="text-[12px] text-slate-600 break-words leading-snug">
                {locationLine}
              </p>
            )}
          </div>

          {(display.email || formattedPhone || portfolioLine) && (
            <div className="space-y-1.5">
              <h3 className={`font-display text-[12px] font-bold tracking-wide uppercase ${palette.text}`}>
                {labels.contact}
              </h3>
              <div className="text-[12px] text-slate-700 space-y-1 break-all leading-snug">
                {display.email && <p>{display.email}</p>}
                {formattedPhone && <p className="tabular-nums">{formattedPhone}</p>}
                {portfolioLine && <p className="font-mono">{portfolioLine}</p>}
              </div>
            </div>
          )}

          {(display.skillsCore || display.skillsTools) && (
            <div className="space-y-2">
              <h3 className={`font-display text-[12px] font-bold tracking-wide uppercase ${palette.text}`}>
                {labels.skills}
              </h3>
              {display.skillsCore && (
                <p className="text-[12px] text-slate-700 leading-relaxed">
                  <strong className="text-slate-900">{labels.core}: </strong>
                  <span>{display.skillsCore}</span>
                </p>
              )}
              {display.skillsTools && (
                <p className="text-[12px] text-slate-700 leading-relaxed">
                  <strong className="text-slate-900">{labels.tools}: </strong>
                  <span>{display.skillsTools}</span>
                </p>
              )}
            </div>
          )}

          {display.education && (
            <div className="space-y-1.5">
              <h3 className={`font-display text-[12px] font-bold tracking-wide uppercase ${palette.text}`}>
                {labels.education}
              </h3>
              <p className="text-[12px] text-slate-700 leading-relaxed">
                {display.education}
              </p>
            </div>
          )}

          {showCerts && (
            <div className="space-y-1.5">
              <h3 className={`font-display text-[12px] font-bold tracking-wide uppercase ${palette.text}`}>
                {labels.certs}
              </h3>
              <p className="text-[12px] text-slate-700 leading-relaxed">
                {display.certifications}
              </p>
            </div>
          )}

          {formattedLanguages && (
            <div className="space-y-1.5">
              <h3 className={`font-display text-[12px] font-bold tracking-wide uppercase ${palette.text}`}>
                {labels.langs}
              </h3>
              <p className="text-[12px] text-slate-700 leading-relaxed">
                {formattedLanguages}
              </p>
            </div>
          )}
        </aside>

        <div className="col-span-8 p-9 space-y-6">
          {!hasAnyContent && !compact && (
            <p className="text-[13px] text-slate-400 pt-2">{labels.emptyHint}</p>
          )}

          {display.summary && (
            <section className="space-y-2">
              <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text} border-b border-slate-200 pb-1.5`}>
                {labels.summary}
              </h3>
              <p className="text-[13px] leading-relaxed text-slate-700">{display.summary}</p>
            </section>
          )}

          {display.experiences.some((e) => e.title.trim() || e.bullets.some((b) => b.trim())) && (
            <section className="space-y-3.5">
              <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text} border-b border-slate-200 pb-1.5`}>
                {labels.experience}
              </h3>
              <div className="space-y-4">
                {display.experiences
                  .filter((e) => e.title.trim() || e.bullets.some((b) => b.trim()))
                  .map((exp) => (
                    <div key={exp.id} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <h4 className="font-semibold text-[14px] text-slate-900">
                          {exp.title}
                        </h4>
                        <span className="text-[12px] font-mono text-slate-500 shrink-0 tabular-nums">
                          {formatExpPeriod(exp.startDate, exp.endDate, exp.period)}
                        </span>
                      </div>
                      {exp.organization && (
                        <p className="text-[12.5px] text-slate-500">{exp.organization}</p>
                      )}
                      <ul className="list-disc pl-4 space-y-1 text-[13px] leading-relaxed text-slate-700">
                        {exp.bullets
                          .filter((b) => b.trim())
                          .map((b, i) => (
                            <li key={i}>{b}</li>
                          ))}
                      </ul>
                    </div>
                  ))}
              </div>
            </section>
          )}

          {showProjects && display.projects && (
            <section className="space-y-2">
              <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text} border-b border-slate-200 pb-1.5`}>
                {labels.projects}
              </h3>
              {renderLinesList(display.projects)}
            </section>
          )}

          {showAchievements && display.achievements && (
            <section className="space-y-2">
              <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text} border-b border-slate-200 pb-1.5`}>
                {labels.achievements}
              </h3>
              {renderLinesList(display.achievements)}
            </section>
          )}

          {display.includeWorkStyleNote && display.workStyleNote.trim() && !compact && (
            <section className="space-y-1.5 pt-3 border-t border-slate-200">
              <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text}`}>
                {labels.workStyle}
              </h3>
              <p className="text-[13px] text-slate-700 leading-relaxed">{display.workStyleNote}</p>
            </section>
          )}
        </div>
      </article>,
    );
  }

  // Template 2: Compact Top Banner (Colored Header Banner)
  if (templateId === 'compact_tech') {
    return renderA4Frame(
      <article
        ref={innerRef}
        className={`bg-white text-slate-900 ${
          compact ? 'h-[1123px] overflow-hidden' : 'min-h-[1123px]'
        }`}
      >
        <header className={`${palette.bg} text-white px-10 py-8 space-y-1.5`}>
          <h2 className="font-display text-[28px] leading-tight font-bold">{name}</h2>
          {targetTitleDisplay && (
            <p className="text-[14px] font-semibold text-white/95">{targetTitleDisplay}</p>
          )}
          <p className="text-[13px] text-white/90 flex flex-wrap gap-x-2.5 gap-y-1">
            {locationLine && <span>{locationLine}</span>}
            {display.email && <span>· {display.email}</span>}
            {formattedPhone && <span className="tabular-nums">· {formattedPhone}</span>}
            {portfolioLine && <span className="font-mono">· {portfolioLine}</span>}
          </p>
        </header>

        <div className="px-10 py-8 space-y-6">
          {!hasAnyContent && !compact && (
            <p className="text-[13px] text-slate-400">{labels.emptyHint}</p>
          )}

          {(display.skillsCore || display.skillsTools) && (
            <section className={`${palette.softBg} rounded-lg p-4 space-y-1.5`}>
              <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text}`}>
                {labels.skills}
              </h3>
              <p className="text-[12.5px] text-slate-800 leading-relaxed">
                {[display.skillsCore, display.skillsTools].filter(Boolean).join(' · ')}
              </p>
            </section>
          )}

          {display.summary && (
            <section className="space-y-1.5">
              <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text}`}>
                {labels.summary}
              </h3>
              <p className="text-[13px] leading-relaxed text-slate-700">{display.summary}</p>
            </section>
          )}

          {display.experiences.some((e) => e.title.trim() || e.bullets.some((b) => b.trim())) && (
            <section className="space-y-3.5">
              <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text}`}>
                {labels.experience}
              </h3>
              <div className="space-y-4">
                {display.experiences
                  .filter((e) => e.title.trim() || e.bullets.some((b) => b.trim()))
                  .map((exp) => (
                    <div key={exp.id} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <h4 className="font-semibold text-[14px] text-slate-900">
                          {exp.title}
                        </h4>
                        <span className="text-[12px] font-mono text-slate-500 shrink-0 tabular-nums">
                          {formatExpPeriod(exp.startDate, exp.endDate, exp.period)}
                        </span>
                      </div>
                      {exp.organization && (
                        <p className="text-[12.5px] text-slate-500">{exp.organization}</p>
                      )}
                      <ul className="list-disc pl-4 space-y-1 text-[13px] leading-relaxed text-slate-700">
                        {exp.bullets
                          .filter((b) => b.trim())
                          .map((b, i) => (
                            <li key={i}>{b}</li>
                          ))}
                      </ul>
                    </div>
                  ))}
              </div>
            </section>
          )}

          {showProjects && display.projects && (
            <section className="space-y-1.5">
              <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text}`}>
                {labels.projects}
              </h3>
              {renderLinesList(display.projects)}
            </section>
          )}

          {showAchievements && display.achievements && (
            <section className="space-y-1.5">
              <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text}`}>
                {labels.achievements}
              </h3>
              {renderLinesList(display.achievements)}
            </section>
          )}

          {(display.education || showCerts || formattedLanguages) && (
            <section className="pt-4 border-t border-slate-200 grid grid-cols-3 gap-4">
              {display.education && (
                <div className="space-y-1">
                  <h3 className={`font-display text-[12px] font-bold tracking-wide uppercase ${palette.text}`}>
                    {labels.education}
                  </h3>
                  <p className="text-[12.5px] leading-relaxed text-slate-700">{display.education}</p>
                </div>
              )}
              {showCerts && (
                <div className="space-y-1">
                  <h3 className={`font-display text-[12px] font-bold tracking-wide uppercase ${palette.text}`}>
                    {labels.certs}
                  </h3>
                  <p className="text-[12.5px] leading-relaxed text-slate-700">{display.certifications}</p>
                </div>
              )}
              {formattedLanguages && (
                <div className="space-y-1">
                  <h3 className={`font-display text-[12px] font-bold tracking-wide uppercase ${palette.text}`}>
                    {labels.langs}
                  </h3>
                  <p className="text-[12.5px] leading-relaxed text-slate-700">{formattedLanguages}</p>
                </div>
              )}
            </section>
          )}

          {display.includeWorkStyleNote && display.workStyleNote.trim() && !compact && (
            <section className="space-y-1.5 pt-3 border-t border-slate-200">
              <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text}`}>
                {labels.workStyle}
              </h3>
              <p className="text-[13px] text-slate-700 leading-relaxed">{display.workStyleNote}</p>
            </section>
          )}
        </div>
      </article>,
    );
  }

  // Template 3 & 4: Classic ATS Standard OR Minimalist Clean
  const isMinimal = templateId === 'minimal_clean';
  return renderA4Frame(
    <article
      ref={innerRef}
      className={`bg-white text-slate-900 p-10 space-y-6 ${
        compact ? 'h-[1123px] overflow-hidden' : 'min-h-[1123px]'
      }`}
    >
      <header
        className={`${isMinimal ? 'pb-4 border-b border-slate-200' : `pb-4 border-b-2 ${palette.border}`} space-y-1.5`}
      >
        <h2
          className={`font-display text-[28px] leading-tight font-bold ${
            display.fullName.trim() ? (isMinimal ? 'text-slate-900' : palette.text) : 'text-slate-400'
          }`}
        >
          {name}
        </h2>
        {targetTitleDisplay && (
          <p className="text-[14px] font-semibold text-slate-700">{targetTitleDisplay}</p>
        )}
        <p className="text-[13px] text-slate-600 flex flex-wrap gap-x-2.5 gap-y-1">
          {locationLine && <span>{locationLine}</span>}
          {display.email && <span>· {display.email}</span>}
          {formattedPhone && <span className="tabular-nums">· {formattedPhone}</span>}
          {portfolioLine && <span className="font-mono">· {portfolioLine}</span>}
        </p>
      </header>

      {!hasAnyContent && !compact && (
        <p className="text-[13px] text-slate-400">{labels.emptyHint}</p>
      )}

      {display.summary && (
        <section className="space-y-1.5">
          <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text}`}>
            {labels.summary}
          </h3>
          <p className="text-[13px] leading-relaxed text-slate-700">{display.summary}</p>
        </section>
      )}

      {(display.skillsCore || display.skillsTools) && (
        <section className="space-y-1.5">
          <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text}`}>
            {labels.skills}
          </h3>
          <div className="text-[13px] leading-relaxed text-slate-700 space-y-1">
            {display.skillsCore && (
              <p>
                <strong className="text-slate-900">{labels.core}: </strong>
                <span>{display.skillsCore}</span>
              </p>
            )}
            {display.skillsTools && (
              <p>
                <strong className="text-slate-900">{labels.tools}: </strong>
                <span>{display.skillsTools}</span>
              </p>
            )}
          </div>
        </section>
      )}

      {display.experiences.some((e) => e.title.trim() || e.bullets.some((b) => b.trim())) && (
        <section className="space-y-3.5">
          <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text}`}>
            {labels.experience}
          </h3>
          <div className="space-y-4">
            {display.experiences
              .filter((e) => e.title.trim() || e.bullets.some((b) => b.trim()))
              .map((exp) => (
                <div key={exp.id} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <h4 className="font-semibold text-[14px] text-slate-900">
                      {exp.title}
                    </h4>
                    <span className="text-[12px] font-mono text-slate-500 shrink-0 tabular-nums">
                      {formatExpPeriod(exp.startDate, exp.endDate, exp.period)}
                    </span>
                  </div>
                  {exp.organization && (
                    <p className="text-[12.5px] text-slate-500">{exp.organization}</p>
                  )}
                  <ul className="list-disc pl-4 space-y-1 text-[13px] leading-relaxed text-slate-700">
                    {exp.bullets
                      .filter((b) => b.trim())
                      .map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                  </ul>
                </div>
              ))}
          </div>
        </section>
      )}

      {showProjects && display.projects && (
        <section className="space-y-1.5">
          <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text}`}>
            {labels.projects}
          </h3>
          {renderLinesList(display.projects)}
        </section>
      )}

      {display.education && (
        <section className="space-y-1.5">
          <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text}`}>
            {labels.education}
          </h3>
          <p className="text-[13px] leading-relaxed text-slate-700">{display.education}</p>
        </section>
      )}

      {showCerts && (
        <section className="space-y-1.5">
          <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text}`}>
            {labels.certs}
          </h3>
          <p className="text-[13px] leading-relaxed text-slate-700">{display.certifications}</p>
        </section>
      )}

      {showAchievements && display.achievements && (
        <section className="space-y-1.5">
          <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text}`}>
            {labels.achievements}
          </h3>
          {renderLinesList(display.achievements)}
        </section>
      )}

      {formattedLanguages && (
        <section className="space-y-1.5">
          <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text}`}>
            {labels.langs}
          </h3>
          <p className="text-[13px] leading-relaxed text-slate-700">{formattedLanguages}</p>
        </section>
      )}

      {display.includeWorkStyleNote && display.workStyleNote.trim() && !compact && (
        <section className="space-y-1.5 pt-3 border-t border-slate-200">
          <h3 className={`font-display text-[13px] font-bold tracking-wide uppercase ${palette.text}`}>
            {labels.workStyle}
          </h3>
          <p className="text-[13px] text-slate-700 leading-relaxed">{display.workStyleNote}</p>
        </section>
      )}
    </article>,
  );
}

