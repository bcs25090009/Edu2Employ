import { inferIndustryFromJobTitle, isResumeTechRole, RESUME_INDUSTRIES } from '../data/resumeIndustries';
import {
  CompactJobPrepContext,
  JobPrepAnalysis,
  JobPrepPlanItem,
  Language,
  ResumeIndustryId,
  SavedJobPrepProfile,
} from '../types';

const NOT_SPECIFIED_PATTERN =
  /^(?:not specified|none specified|n\/a|none|unknown|not mentioned|未说明|未提及|无|未提供|tidak dinyatakan|tiada)$/i;

const INDUSTRY_LABEL_MAP: Record<ResumeIndustryId, Record<Language, string>> = Object.fromEntries(
  RESUME_INDUSTRIES.map((entry) => [entry.id, entry.label]),
) as Record<ResumeIndustryId, Record<Language, string>>;

export function cleanExtractedList(items: unknown, maxItems = 12): string[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of items) {
    if (typeof raw !== 'string') continue;
    const text = raw.trim();
    if (!text || NOT_SPECIFIED_PATTERN.test(text)) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(text);
    if (cleaned.length >= maxItems) break;
  }
  return cleaned;
}

export function normalizeJobPrepAnalysis(raw: Partial<JobPrepAnalysis> | undefined): JobPrepAnalysis {
  return {
    jobResponsibilities: cleanExtractedList(raw?.jobResponsibilities, 8),
    requiredTechnicalSkills: cleanExtractedList(raw?.requiredTechnicalSkills, 10),
    requiredSoftSkills: cleanExtractedList(raw?.requiredSoftSkills, 8),
    qualifications: cleanExtractedList(raw?.qualifications, 8),
    toolsAndTechnologies: cleanExtractedList(raw?.toolsAndTechnologies, 12),
    employerExpectations: cleanExtractedList(raw?.employerExpectations, 8),
    likelyInterviewTopics: cleanExtractedList(raw?.likelyInterviewTopics, 6),
    technicalTermsExplained: Array.isArray(raw?.technicalTermsExplained)
      ? raw.technicalTermsExplained
          .filter(
            (item): item is { term: string; meaning: string } =>
              Boolean(item) &&
              typeof item.term === 'string' &&
              typeof item.meaning === 'string' &&
              item.term.trim().length > 0 &&
              item.meaning.trim().length > 0,
          )
          .map((item) => ({
            term: item.term.trim(),
            meaning: item.meaning.trim(),
          }))
          .slice(0, 6)
      : [],
  };
}

export function normalizeDescriptionKey(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function hasJobDescriptionChanged(
  profile: SavedJobPrepProfile | null,
  draftTitle: string,
  draftCompany: string,
  draftDescription: string,
): boolean {
  if (!profile) return true;
  if (normalizeDescriptionKey(profile.rawDescription) !== normalizeDescriptionKey(draftDescription)) {
    return true;
  }
  if (profile.jobTitle.trim() !== draftTitle.trim()) return true;
  if (profile.companyName.trim() !== draftCompany.trim()) return true;
  return false;
}

export function isGeneralGuidanceProfile(
  profile: SavedJobPrepProfile | null | undefined,
): boolean {
  if (!profile) return false;
  if (profile.isGeneralGuidance) return true;
  return typeof profile.rawDescription !== 'string' || profile.rawDescription.trim().length < 20;
}

export function isValidJobPrepProfile(
  profile: unknown,
): profile is SavedJobPrepProfile {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    return false;
  }
  const candidate = profile as Partial<SavedJobPrepProfile>;
  const hasTitle = typeof candidate.jobTitle === 'string' && candidate.jobTitle.trim().length > 0;
  if (!hasTitle) {
    return false;
  }

  const analysis = candidate.analysis;
  if (!analysis || typeof analysis !== 'object' || Array.isArray(analysis)) {
    return false;
  }

  const arrayFields: Array<keyof JobPrepAnalysis> = [
    'jobResponsibilities',
    'requiredTechnicalSkills',
    'requiredSoftSkills',
    'qualifications',
    'toolsAndTechnologies',
    'employerExpectations',
    'likelyInterviewTopics',
  ];

  // Ensure arrays aren't corrupted into non-arrays
  for (const field of arrayFields) {
    const val = analysis[field];
    if (val !== undefined && !Array.isArray(val)) {
      return false;
    }
  }

  const hasDesc =
    typeof candidate.rawDescription === 'string' && candidate.rawDescription.trim().length >= 20;
  const hasAnyGuidanceItems =
    cleanExtractedList(analysis.jobResponsibilities, 1).length > 0 ||
    cleanExtractedList(analysis.requiredTechnicalSkills, 1).length > 0 ||
    cleanExtractedList(analysis.requiredSoftSkills, 1).length > 0 ||
    cleanExtractedList(analysis.toolsAndTechnologies, 1).length > 0 ||
    cleanExtractedList(analysis.likelyInterviewTopics, 1).length > 0;

  return hasDesc || hasAnyGuidanceItems;
}

export function getJobPrepContentSignature(
  profile: SavedJobPrepProfile | null | undefined,
): string {
  if (!isValidJobPrepProfile(profile)) return '';
  const analysisPayload = {
    jobResponsibilities: cleanExtractedList(profile.analysis.jobResponsibilities, 8),
    requiredTechnicalSkills: cleanExtractedList(profile.analysis.requiredTechnicalSkills, 10),
    requiredSoftSkills: cleanExtractedList(profile.analysis.requiredSoftSkills, 8),
    qualifications: cleanExtractedList(profile.analysis.qualifications, 8),
    toolsAndTechnologies: cleanExtractedList(profile.analysis.toolsAndTechnologies, 12),
    employerExpectations: cleanExtractedList(profile.analysis.employerExpectations, 8),
    likelyInterviewTopics: cleanExtractedList(profile.analysis.likelyInterviewTopics, 6),
  };
  return JSON.stringify({
    id: profile.id || '',
    analyzedAt: profile.analyzedAt || '',
    isGeneralGuidance: isGeneralGuidanceProfile(profile),
    jobTitle: profile.jobTitle.trim(),
    companyName: (profile.companyName || '').trim(),
    rawDescription: normalizeDescriptionKey(profile.rawDescription || ''),
    analysis: analysisPayload,
  });
}

export function buildInterviewCoverageHighlights(
  profile: SavedJobPrepProfile | null | undefined,
  maxItems = 5,
): string[] {
  if (!isValidJobPrepProfile(profile)) return [];
  const tech = cleanExtractedList(profile.analysis.requiredTechnicalSkills, 4);
  const tools = cleanExtractedList(profile.analysis.toolsAndTechnologies, 3);
  const resp = cleanExtractedList(profile.analysis.jobResponsibilities, 4);
  const soft = cleanExtractedList(profile.analysis.requiredSoftSkills, 3);
  const expectations = cleanExtractedList(profile.analysis.employerExpectations, 2);

  // Pick a balanced mix: core skills/tools first, then responsibilities, then soft skills/expectations
  const orderedCandidates = [
    ...tech.slice(0, 2),
    ...tools.slice(0, 2),
    ...resp.slice(0, 2),
    ...soft.slice(0, 2),
    ...tech.slice(2),
    ...resp.slice(2),
    ...expectations,
  ];

  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of orderedCandidates) {
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function toCompactJobPrepContext(
  profile: SavedJobPrepProfile | null | undefined,
): CompactJobPrepContext | undefined {
  if (!isValidJobPrepProfile(profile)) return undefined;
  const title = profile.jobTitle.trim();
  const analysis = normalizeJobPrepAnalysis(profile.analysis);

  const remainingPlanSteps = Array.isArray(profile.preparationPlan)
    ? profile.preparationPlan
        .filter((item) => item && !item.completed && typeof item.text === 'string' && item.text.trim())
        .slice(0, 4)
        .map((item) => item.text.trim())
    : [];

  return {
    jobTitle: title || 'Target Job',
    companyName: typeof profile.companyName === 'string' ? profile.companyName.trim() || undefined : undefined,
    isGeneralGuidance: isGeneralGuidanceProfile(profile),
    jobResponsibilities: analysis.jobResponsibilities.slice(0, 5),
    requiredTechnicalSkills: analysis.requiredTechnicalSkills.slice(0, 6),
    requiredSoftSkills: analysis.requiredSoftSkills.slice(0, 5),
    toolsAndTechnologies: analysis.toolsAndTechnologies.slice(0, 6),
    employerExpectations: analysis.employerExpectations.slice(0, 5),
    likelyInterviewTopics: (analysis.likelyInterviewTopics || []).slice(0, 5),
    qualifications: analysis.qualifications.slice(0, 4),
    remainingPlanSteps,
  };
}

export function inferJobIndustryId(
  jobTitle: string,
  skillsAndTools: string[] = [],
  rawDescription = '',
): ResumeIndustryId {
  const titleLower = jobTitle.toLowerCase().trim();
  const titleInferred = inferIndustryFromJobTitle(titleLower);
  if (titleInferred !== 'other') {
    return titleInferred;
  }

  const combined = `${titleLower} ${skillsAndTools.join(' ')} ${rawDescription.slice(0, 800)}`.toLowerCase();
  if (/(espresso|latte|coffee|barista|cafe|kitchen|food safety|beverage|bakery|menu|waiter|server|kitchen crew)/.test(combined)) {
    return 'food_beverage';
  }
  if (/(hotel|front desk|concierge|housekeeping|guest room|check-in|resort|hospitality|banquet|tour guide)/.test(combined)) {
    return 'hospitality';
  }
  if (/(healthcare|clinic|patient|ward|nurse|caregiver|pharmacy|medical|hospital|dental|vital signs|therapy aide)/.test(combined)) {
    return 'healthcare';
  }
  if (/(pos|cash register|retail|merchandise|store floor|shopper|sales floor|fitting room|cashier|stockroom)/.test(combined)) {
    return 'retail';
  }
  if (/(customer service|call center|helpdesk agent|ticket queue|complaint handling|support representative|hotline)/.test(combined)) {
    return 'customer_service';
  }
  if (/(filing|spreadsheet|scheduling|minutes|photocopy|office admin|invoice|clerical|reception desk|data entry)/.test(combined)) {
    return 'administration';
  }
  if (/(marketing|social media|campaign|content creator|copywriting|seo|brand promotion|analytics)/.test(combined)) {
    return 'marketing';
  }
  if (/(teacher|tutor|classroom|student|curriculum|lesson plan|teaching assistant|preschool|kindergarten|school)/.test(combined)) {
    return 'education';
  }
  if (/(mechanical|electrical|civil engineer|cad|blueprint|maintenance technician|workshop|safety inspection|quality control)/.test(combined)) {
    return 'engineering';
  }
  if (
    /(software developer|web developer|typescript|javascript|python|react|node\.js|git|pull request|unit test|rest api|bug report|sql|qa automation|software testing)/.test(
      combined,
    )
  ) {
    return 'it';
  }
  return 'other';
}

export interface SharedJobProfileContext {
  hasJobPrep: boolean;
  isGeneralGuidance: boolean;
  hasRawDescription: boolean;
  jobTitle: string;
  companyName?: string;
  industryId: ResumeIndustryId;
  industryLabel: string;
  isTechRole: boolean;
  rawDescription: string;
  rawDescriptionSnippet: string;
  jobResponsibilities: string[];
  requiredTechnicalSkills: string[];
  requiredSoftSkills: string[];
  toolsAndTechnologies: string[];
  qualifications: string[];
  employerExpectations: string[];
  likelyInterviewTopics: string[];
  preparationPlan: JobPrepPlanItem[];
  remainingPlanSteps: string[];
  signature: string;
}

export function resolveSharedJobProfileContext(
  jobPrepProfile: SavedJobPrepProfile | null | undefined,
  language: Language,
): SharedJobProfileContext {
  const valid = isValidJobPrepProfile(jobPrepProfile) ? jobPrepProfile : null;
  if (!valid) {
    return {
      hasJobPrep: false,
      isGeneralGuidance: true,
      hasRawDescription: false,
      jobTitle: '',
      companyName: undefined,
      industryId: 'other',
      industryLabel: INDUSTRY_LABEL_MAP.other[language],
      isTechRole: false,
      rawDescription: '',
      rawDescriptionSnippet: '',
      jobResponsibilities: [],
      requiredTechnicalSkills: [],
      requiredSoftSkills: [],
      toolsAndTechnologies: [],
      qualifications: [],
      employerExpectations: [],
      likelyInterviewTopics: [],
      preparationPlan: [],
      remainingPlanSteps: [],
      signature: '',
    };
  }

  const jobTitle = valid.jobTitle.trim();
  const analysis = normalizeJobPrepAnalysis(valid.analysis);
  const rawDescription = (valid.rawDescription || '').trim();
  const isGeneral = isGeneralGuidanceProfile(valid);
  const industryId = inferJobIndustryId(
    jobTitle,
    [
      ...analysis.requiredTechnicalSkills,
      ...analysis.toolsAndTechnologies,
      ...analysis.jobResponsibilities,
    ],
    rawDescription,
  );
  const isTechRole = industryId === 'it' || isResumeTechRole(industryId, jobTitle);
  const plan = Array.isArray(valid.preparationPlan) ? valid.preparationPlan : [];

  return {
    hasJobPrep: true,
    isGeneralGuidance: isGeneral,
    hasRawDescription: !isGeneral && rawDescription.length >= 20,
    jobTitle,
    companyName: valid.companyName?.trim() || undefined,
    industryId,
    industryLabel: INDUSTRY_LABEL_MAP[industryId]?.[language] || INDUSTRY_LABEL_MAP.other[language],
    isTechRole,
    rawDescription,
    rawDescriptionSnippet: rawDescription.slice(0, 1800),
    jobResponsibilities: analysis.jobResponsibilities,
    requiredTechnicalSkills: analysis.requiredTechnicalSkills,
    requiredSoftSkills: analysis.requiredSoftSkills,
    toolsAndTechnologies: analysis.toolsAndTechnologies,
    qualifications: analysis.qualifications,
    employerExpectations: analysis.employerExpectations,
    likelyInterviewTopics: analysis.likelyInterviewTopics || [],
    preparationPlan: plan,
    remainingPlanSteps: plan
      .filter((step) => step && !step.completed && typeof step.text === 'string' && step.text.trim())
      .slice(0, 4)
      .map((step) => step.text.trim()),
    signature: getJobPrepContentSignature(valid),
  };
}
