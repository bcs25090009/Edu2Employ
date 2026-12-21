import { jsPDF } from 'jspdf';
import { isResumeTechRole } from '../data/resumeIndustries';
import { WORK_MODES } from '../i18n';
import { ResumeColorId, ResumeData } from '../types';
import { formatMonthYearDisplay } from '../components/MonthYearPicker';

interface PdfPalette {
  rgb: [number, number, number];
  soft: [number, number, number];
}

const PDF_PALETTES: Record<ResumeColorId, PdfPalette> = {
  teal: { rgb: [15, 118, 110], soft: [240, 253, 250] },
  navy: { rgb: [30, 58, 138], soft: [239, 246, 255] },
  slate: { rgb: [51, 65, 85], soft: [241, 245, 249] },
  sage: { rgb: [22, 101, 52], soft: [236, 253, 245] },
  charcoal: { rgb: [24, 24, 27], soft: [244, 244, 245] },
};

function sanitizeAscii(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014|\u2013/g, '-')
    .replace(/\u00B7/g, '|')
    .trim();
}

export function buildResumePdfDoc(resume: ResumeData): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const palette = PDF_PALETTES[resume.colorId] ?? PDF_PALETTES.teal;
  const templateId = resume.templateId ?? 'modern_split';

  const isTech = isResumeTechRole(resume.industry, resume.targetJobTitle);
  const skillsHeading = isTech ? 'Technical Skills' : 'Skills & Strengths';
  const coreLabel = isTech ? 'Core' : 'Key Skills';
  const toolsLabel = isTech ? 'Tools' : 'Tools & Systems';
  const certsHeading = isTech ? 'Certifications' : 'Certifications & Training';

  const showCerts = resume.includeCertifications !== false && Boolean(resume.certifications.trim());
  const showProjects = Boolean(resume.includeProjects) && Boolean(resume.projects?.trim());
  const showAchievements = Boolean(resume.includeAchievements) && Boolean(resume.achievements?.trim());

  const workModeLabel = WORK_MODES.find((w) => w.value === resume.workMode)?.label.en || '';
  const locationLine = sanitizeAscii(
    [resume.malaysiaCity, workModeLabel].filter(Boolean).join(' | '),
  );
  const phoneLine = resume.phone.trim() ? `+60 ${resume.phone.trim()}` : '';
  const portfolioLine =
    resume.hasPortfolio && resume.githubOrPortfolio.trim()
      ? sanitizeAscii(resume.githubOrPortfolio)
      : '';
  const fullName = sanitizeAscii(resume.fullName) || 'Your Name';
  const targetJobTitle = sanitizeAscii(resume.targetJobTitle || '');

  const validLanguages = (resume.languages || []).filter(
    (l) => l.languageName.trim() && l.grade.trim(),
  );
  const formattedLanguages = validLanguages
    .map((l) => `${sanitizeAscii(l.languageName)} (${sanitizeAscii(l.grade)})`)
    .join(' | ');

  const formatPeriod = (startDate: string, endDate: string, fallback: string) => {
    if (startDate || endDate) {
      const s = formatMonthYearDisplay(startDate, 'en');
      const e = formatMonthYearDisplay(endDate, 'en');
      return sanitizeAscii([s, e].filter(Boolean).join(' - '));
    }
    return sanitizeAscii(fallback);
  };

  const validExps = resume.experiences.filter(
    (e) => e.title.trim() || e.bullets.some((b) => b.trim()),
  );

  const parseBulletLines = (raw: string) =>
    raw
      .split('\n')
      .map((l) => sanitizeAscii(l.replace(/^[-•*]\s*/, '')))
      .filter(Boolean);

  if (templateId === 'modern_split') {
    const sidebarW = 66;
    const sidebarPad = 8;
    const mainX = sidebarW + 8;
    const mainW = pageWidth - mainX - 12;

    const paintSidebarBg = () => {
      doc.setFillColor(...palette.soft);
      doc.rect(0, 0, sidebarW, pageHeight, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.line(sidebarW, 0, sidebarW, pageHeight);
    };
    paintSidebarBg();

    // Left Sidebar Content
    let sy = 16;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(...palette.rgb);
    const nameLines = doc.splitTextToSize(fullName, sidebarW - sidebarPad * 2) as string[];
    doc.text(nameLines, sidebarPad, sy);
    sy += nameLines.length * 6 + 1.5;

    if (targetJobTitle) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      const titleLines = doc.splitTextToSize(targetJobTitle, sidebarW - sidebarPad * 2) as string[];
      doc.text(titleLines, sidebarPad, sy);
      sy += titleLines.length * 4.2 + 1.5;
    }

    if (locationLine) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      const locLines = doc.splitTextToSize(locationLine, sidebarW - sidebarPad * 2) as string[];
      doc.text(locLines, sidebarPad, sy);
      sy += locLines.length * 4 + 4;
    } else {
      sy += 3;
    }

    const drawSidebarSection = (title: string, items: string[]) => {
      const cleaned = items.map(sanitizeAscii).filter(Boolean);
      if (cleaned.length === 0) return;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...palette.rgb);
      doc.text(title.toUpperCase(), sidebarPad, sy);
      sy += 4.5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      for (const item of cleaned) {
        const lines = doc.splitTextToSize(item, sidebarW - sidebarPad * 2) as string[];
        doc.text(lines, sidebarPad, sy);
        sy += lines.length * 3.8 + 1.5;
      }
      sy += 3.5;
    };

    drawSidebarSection('Contact', [resume.email, phoneLine, portfolioLine]);
    drawSidebarSection(skillsHeading, [
      resume.skillsCore ? `${coreLabel}: ${resume.skillsCore}` : '',
      resume.skillsTools ? `${toolsLabel}: ${resume.skillsTools}` : '',
    ]);
    drawSidebarSection('Education', [resume.education]);
    if (showCerts) {
      drawSidebarSection(certsHeading, [resume.certifications]);
    }
    drawSidebarSection('Languages', [formattedLanguages]);

    // Right Main Content
    let my = 16;
    const ensureMainSpace = (needed: number) => {
      if (my + needed > pageHeight - 14) {
        doc.addPage();
        paintSidebarBg();
        my = 16;
      }
    };

    const drawMainHeading = (title: string) => {
      ensureMainSpace(12);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(...palette.rgb);
      doc.text(title.toUpperCase(), mainX, my);
      my += 1.8;
      doc.setDrawColor(226, 232, 240);
      doc.line(mainX, my, pageWidth - 12, my);
      my += 4.8;
    };

    if (resume.summary.trim()) {
      drawMainHeading('Professional Summary');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      const sumLines = doc.splitTextToSize(sanitizeAscii(resume.summary), mainW) as string[];
      ensureMainSpace(sumLines.length * 4.4 + 4);
      doc.text(sumLines, mainX, my);
      my += sumLines.length * 4.4 + 6;
    }

    if (validExps.length > 0) {
      drawMainHeading('Work Experience');
      for (const exp of validExps) {
        ensureMainSpace(16);
        const period = formatPeriod(exp.startDate, exp.endDate, exp.period);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(15, 23, 42);
        const periodWidth = period ? doc.getTextWidth(period) + 4 : 0;
        const titleLines = doc.splitTextToSize(
          sanitizeAscii(exp.title || 'Experience'),
          Math.max(40, mainW - periodWidth),
        ) as string[];
        doc.text(titleLines, mainX, my);
        if (period) {
          doc.setFont('courier', 'normal');
          doc.setFontSize(8.5);
          doc.setTextColor(100, 116, 139);
          doc.text(period, pageWidth - 12, my, { align: 'right' });
        }
        my += titleLines.length * 4.4;

        if (exp.organization.trim()) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.8);
          doc.setTextColor(100, 116, 139);
          doc.text(sanitizeAscii(exp.organization), mainX, my);
          my += 4.3;
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.2);
        doc.setTextColor(51, 65, 85);
        for (const bullet of exp.bullets.filter((b) => b.trim())) {
          const bLines = doc.splitTextToSize(`- ${sanitizeAscii(bullet)}`, mainW - 2) as string[];
          ensureMainSpace(bLines.length * 4.1 + 1.5);
          doc.text(bLines, mainX + 1.5, my);
          my += bLines.length * 4.1 + 1.2;
        }
        my += 3.5;
      }
    }

    if (showProjects && resume.projects) {
      drawMainHeading('Projects');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(51, 65, 85);
      for (const line of parseBulletLines(resume.projects)) {
        const bLines = doc.splitTextToSize(`- ${line}`, mainW - 2) as string[];
        ensureMainSpace(bLines.length * 4.1 + 1.5);
        doc.text(bLines, mainX + 1.5, my);
        my += bLines.length * 4.1 + 1.2;
      }
      my += 4;
    }

    if (showAchievements && resume.achievements) {
      drawMainHeading('Achievements');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(51, 65, 85);
      for (const line of parseBulletLines(resume.achievements)) {
        const bLines = doc.splitTextToSize(`- ${line}`, mainW - 2) as string[];
        ensureMainSpace(bLines.length * 4.1 + 1.5);
        doc.text(bLines, mainX + 1.5, my);
        my += bLines.length * 4.1 + 1.2;
      }
      my += 4;
    }

    if (resume.includeWorkStyleNote && resume.workStyleNote.trim()) {
      drawMainHeading('Work Style Preference');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(51, 65, 85);
      const wsLines = doc.splitTextToSize(sanitizeAscii(resume.workStyleNote), mainW) as string[];
      ensureMainSpace(wsLines.length * 4.2 + 4);
      doc.text(wsLines, mainX, my);
      my += wsLines.length * 4.2 + 4;
    }
  } else {
    // Single-Column Templates: compact_tech, classic_ats, minimal_clean
    const marginX = 15;
    const contentW = pageWidth - marginX * 2;
    let y = 16;

    const ensureSpace = (needed: number) => {
      if (y + needed > pageHeight - 14) {
        doc.addPage();
        y = 16;
      }
    };

    const contactLine = sanitizeAscii(
      [locationLine, resume.email, phoneLine, portfolioLine].filter(Boolean).join('  |  '),
    );

    if (templateId === 'compact_tech') {
      const headerH = targetJobTitle ? 31 : 26;
      doc.setFillColor(...palette.rgb);
      doc.rect(0, 0, pageWidth, headerH, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.setTextColor(255, 255, 255);
      doc.text(fullName, marginX, 12.5);
      if (targetJobTitle) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(240, 253, 250);
        doc.text(targetJobTitle, marginX, 18);
      }
      if (contactLine) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(241, 245, 249);
        const cLines = doc.splitTextToSize(contactLine, contentW) as string[];
        doc.text(cLines, marginX, targetJobTitle ? 23.5 : 19);
      }
      y = headerH + 8;
    } else {
      const isMinimal = templateId === 'minimal_clean';
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(19);
      if (isMinimal) {
        doc.setTextColor(15, 23, 42);
      } else {
        doc.setTextColor(...palette.rgb);
      }
      doc.text(fullName, marginX, y);
      y += 5.8;

      if (targetJobTitle) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(51, 65, 85);
        doc.text(targetJobTitle, marginX, y);
        y += 5;
      }

      if (contactLine) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.8);
        doc.setTextColor(71, 85, 105);
        const cLines = doc.splitTextToSize(contactLine, contentW) as string[];
        doc.text(cLines, marginX, y);
        y += cLines.length * 4;
      }

      y += 1.5;
      if (isMinimal) {
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.4);
      } else {
        doc.setDrawColor(...palette.rgb);
        doc.setLineWidth(0.7);
      }
      doc.line(marginX, y, pageWidth - marginX, y);
      doc.setLineWidth(0.2);
      y += 7;
    }

    const drawSectionTitle = (title: string) => {
      ensureSpace(12);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(...palette.rgb);
      doc.text(title.toUpperCase(), marginX, y);
      y += 5;
    };

    if (resume.summary.trim()) {
      drawSectionTitle('Professional Summary');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      const sumLines = doc.splitTextToSize(sanitizeAscii(resume.summary), contentW) as string[];
      ensureSpace(sumLines.length * 4.4 + 4);
      doc.text(sumLines, marginX, y);
      y += sumLines.length * 4.4 + 6;
    }

    if (resume.skillsCore.trim() || resume.skillsTools.trim()) {
      drawSectionTitle(skillsHeading);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(51, 65, 85);
      if (resume.skillsCore.trim()) {
        const coreLines = doc.splitTextToSize(
          `${coreLabel}: ${sanitizeAscii(resume.skillsCore)}`,
          contentW,
        ) as string[];
        ensureSpace(coreLines.length * 4.2 + 2);
        doc.text(coreLines, marginX, y);
        y += coreLines.length * 4.2 + 1.5;
      }
      if (resume.skillsTools.trim()) {
        const toolsLines = doc.splitTextToSize(
          `${toolsLabel}: ${sanitizeAscii(resume.skillsTools)}`,
          contentW,
        ) as string[];
        ensureSpace(toolsLines.length * 4.2 + 2);
        doc.text(toolsLines, marginX, y);
        y += toolsLines.length * 4.2 + 1.5;
      }
      y += 4;
    }

    if (validExps.length > 0) {
      drawSectionTitle('Work Experience');
      for (const exp of validExps) {
        ensureSpace(16);
        const period = formatPeriod(exp.startDate, exp.endDate, exp.period);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(15, 23, 42);
        const periodW = period ? doc.getTextWidth(period) + 4 : 0;
        const titleLines = doc.splitTextToSize(
          sanitizeAscii(exp.title || 'Experience'),
          Math.max(40, contentW - periodW),
        ) as string[];
        doc.text(titleLines, marginX, y);
        if (period) {
          doc.setFont('courier', 'normal');
          doc.setFontSize(8.5);
          doc.setTextColor(100, 116, 139);
          doc.text(period, pageWidth - marginX, y, { align: 'right' });
        }
        y += titleLines.length * 4.4;

        if (exp.organization.trim()) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.8);
          doc.setTextColor(100, 116, 139);
          doc.text(sanitizeAscii(exp.organization), marginX, y);
          y += 4.3;
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.2);
        doc.setTextColor(51, 65, 85);
        for (const bullet of exp.bullets.filter((b) => b.trim())) {
          const bLines = doc.splitTextToSize(`- ${sanitizeAscii(bullet)}`, contentW - 3) as string[];
          ensureSpace(bLines.length * 4.2 + 1.5);
          doc.text(bLines, marginX + 2, y);
          y += bLines.length * 4.2 + 1.2;
        }
        y += 3.5;
      }
    }

    if (showProjects && resume.projects) {
      drawSectionTitle('Projects');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(51, 65, 85);
      for (const line of parseBulletLines(resume.projects)) {
        const bLines = doc.splitTextToSize(`- ${line}`, contentW - 3) as string[];
        ensureSpace(bLines.length * 4.2 + 1.5);
        doc.text(bLines, marginX + 2, y);
        y += bLines.length * 4.2 + 1.2;
      }
      y += 4;
    }

    if (resume.education.trim()) {
      drawSectionTitle('Education');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      const eduLines = doc.splitTextToSize(sanitizeAscii(resume.education), contentW) as string[];
      ensureSpace(eduLines.length * 4.3 + 4);
      doc.text(eduLines, marginX, y);
      y += eduLines.length * 4.3 + 5;
    }

    if (showCerts) {
      drawSectionTitle(certsHeading);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(51, 65, 85);
      const certLines = doc.splitTextToSize(
        sanitizeAscii(resume.certifications),
        contentW,
      ) as string[];
      ensureSpace(certLines.length * 4.2 + 4);
      doc.text(certLines, marginX, y);
      y += certLines.length * 4.2 + 5;
    }

    if (showAchievements && resume.achievements) {
      drawSectionTitle('Achievements');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(51, 65, 85);
      for (const line of parseBulletLines(resume.achievements)) {
        const bLines = doc.splitTextToSize(`- ${line}`, contentW - 3) as string[];
        ensureSpace(bLines.length * 4.2 + 1.5);
        doc.text(bLines, marginX + 2, y);
        y += bLines.length * 4.2 + 1.2;
      }
      y += 4;
    }

    if (formattedLanguages) {
      drawSectionTitle('Languages');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(51, 65, 85);
      const langLines = doc.splitTextToSize(formattedLanguages, contentW) as string[];
      ensureSpace(langLines.length * 4.2 + 4);
      doc.text(langLines, marginX, y);
      y += langLines.length * 4.2 + 5;
    }

    if (resume.includeWorkStyleNote && resume.workStyleNote.trim()) {
      drawSectionTitle('Work Style Preference');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(51, 65, 85);
      const wsLines = doc.splitTextToSize(sanitizeAscii(resume.workStyleNote), contentW) as string[];
      ensureSpace(wsLines.length * 4.2 + 4);
      doc.text(wsLines, marginX, y);
      y += wsLines.length * 4.2 + 4;
    }
  }

  const safeFileBase = (sanitizeAscii(resume.fullName) || 'My')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const filename = `${safeFileBase || 'My'}_Resume.pdf`;
  return { doc, filename };
}

export function downloadResumePdf(resume: ResumeData): string {
  const { doc, filename } = buildResumePdfDoc(resume);
  doc.save(filename);
  return filename;
}

