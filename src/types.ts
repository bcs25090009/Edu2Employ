export type Language = 'zh' | 'en' | 'ms';

export type TabId = 'overview' | 'career' | 'workplace';

export type CareerSubTab = 'job_prep' | 'progress';

export type StandalonePlatform = 'resume' | 'interview';

export type WorkplaceSubTab = 'communication' | 'simulator' | 'checklist' | 'guide';

export type WorkplaceView = 'hub' | WorkplaceSubTab;

export type ITRoleId =
  | 'software_dev'
  | 'qa_automation'
  | 'data_analyst'
  | 'it_support'
  | 'cybersecurity';

export interface ExperienceItem {
  id: string;
  title: string;
  organization: string;
  startDate: string; // YYYY-MM
  endDate: string; // YYYY-MM or 'present'
  period: string; // formatted display string
  rawNotes: string;
  bullets: string[];
}

export interface LanguageSkillItem {
  id: string;
  languageName: string;
  grade: string;
}

export type ResumeTemplateId =
  | 'modern_split'
  | 'classic_ats'
  | 'compact_tech'
  | 'minimal_clean';

export type ResumeColorId = 'teal' | 'navy' | 'slate' | 'sage' | 'charcoal';

export type ResumeStepId =
  | 'template'
  | 'heading'
  | 'experience'
  | 'education'
  | 'skills'
  | 'summary'
  | 'finalize';

export type ResumeIndustryId =
  | 'it'
  | 'retail'
  | 'food_beverage'
  | 'administration'
  | 'hospitality'
  | 'customer_service'
  | 'marketing'
  | 'healthcare'
  | 'education'
  | 'engineering'
  | 'other';

export interface ResumeData {
  templateId: ResumeTemplateId;
  colorId: ResumeColorId;
  industry?: ResumeIndustryId | '';
  targetJobTitle?: string;
  fullName: string;
  email: string;
  phone: string;
  malaysiaCity: string;
  workMode: string;
  hasPortfolio: boolean;
  githubOrPortfolio: string;
  targetRole: ITRoleId;
  summary: string;
  skillsCore: string;
  skillsTools: string;
  experiences: ExperienceItem[];
  includeProjects?: boolean;
  projects?: string;
  education: string;
  includeCertifications?: boolean;
  certifications: string;
  includeAchievements?: boolean;
  achievements?: string;
  languages: LanguageSkillItem[];
  includeWorkStyleNote: boolean;
  workStyleNote: string;
}

export type ResumeAssistMode =
  | 'polish_bullets'
  | 'generate_summary'
  | 'ats_audit'
  | 'strengths_translate'
  | 'job_suggestions';

export interface ResumeAssistResult {
  headline: string;
  suggestions: string[];
  rationaleNotes: string[];
  keywords: string[];
  recommendedSkills?: string[];
}

export type InterviewCategory = 'random' | 'technical' | 'debugging' | 'behavioral' | 'workplace';

export type InterviewDomainFocus =
  | 'auto'
  | 'programming'
  | 'networking'
  | 'databases'
  | 'cybersecurity'
  | 'troubleshooting'
  | 'it_fundamentals'
  | 'workplace_communication';

export type InterviewIndustryId =
  | 'it'
  | 'retail'
  | 'food_beverage'
  | 'administration'
  | 'hospitality'
  | 'customer_service'
  | 'marketing'
  | 'other';

export type InterviewDifficulty = 'beginner' | 'intermediate' | 'advanced';

export type InterviewPracticeStatus = 'not_started' | 'in_progress' | 'completed' | 'skipped';

export type InterviewPracticeMode = 'practice' | 'realistic';

export type InterviewPaceMode = 'relaxed' | 'natural' | 'timed';

export interface SimplifiedInterviewQuestion {
  easierQuestion: string;
  wantsToKnow: string;
  guidingPoints: string[];
}

export interface InterviewQuestion {
  id: string;
  role: string;
  industry?: InterviewIndustryId | string;
  difficulty?: InterviewDifficulty;
  category: Exclude<InterviewCategory, 'random'>;
  question: string;
  literalMeaning: string;
  structureSteps: string[];
  keyConcepts: string[];
  isFollowUp?: boolean;
  interviewerReaction?: string;
  topicLabel?: string;
}

export interface InterviewEvaluation {
  score: number;
  matchesStandard: boolean;
  overallSummary: string;
  strengths: string[];
  concreteImprovements: string[];
  polishedExample: string;
  suitableAnswer: string;
}

export type InterviewSessionMode = 'full_mock' | 'single_drill';

export interface InterviewRoundResult {
  roundIndex: number;
  question: InterviewQuestion;
  answer: string;
  evaluation: InterviewEvaluation;
  writtenStatus?: InterviewPracticeStatus;
  speakingStatus?: InterviewPracticeStatus;
}

export interface RealisticSuggestedAnswerItem {
  question: string;
  improvedAnswer: string;
  whyItWorks: string;
}

export interface InterviewSessionReport {
  overallScore: number;
  readinessLabel: string;
  executiveSummary: string;
  topStrengths: string[];
  priorityImprovements: string[];
  nextPracticeFocus: string;
  isRealisticSummary?: boolean;
  answerRelevance?: string;
  communicationClarity?: string;
  useOfExamples?: string;
  jobSpecificKnowledge?: string;
  suggestedImprovedAnswers?: RealisticSuggestedAnswerItem[];
}

export interface InterviewHistoryItem {
  id: string;
  timestamp: string;
  question: InterviewQuestion;
  answer: string;
  evaluation: InterviewEvaluation;
  writtenStatus?: InterviewPracticeStatus;
  speakingStatus?: InterviewPracticeStatus;
}

export type MockInterviewSessionStatus = 'in_progress' | 'completed';

export type InterviewSaveStatus = 'idle' | 'saving' | 'saved' | 'retrying' | 'error';

export type InterviewSpeakingChoice = 'none' | 'now' | 'later';

export type QuestionProgressionStatus =
  | 'awaiting_written'
  | 'awaiting_speaking_choice'
  | 'speaking_in_progress'
  | 'ready_for_next';

export interface InterviewQuestionSlot {
  slotId: string;
  question: InterviewQuestion;
  answer: string;
  writtenAnswerSubmitted: boolean;
  evaluation: InterviewEvaluation | null;
  writtenStatus: InterviewPracticeStatus;
  speakingStatus: InterviewPracticeStatus;
  speakingChoice: InterviewSpeakingChoice;
  speakingAttemptCount: number;
  speakingAnswerSource: 'own' | 'ai';
  speakingTranscript: string;
  speakingCompletedAt?: string | null;
  aiSuggestedAnswer?: string;
  progressionStatus: QuestionProgressionStatus;
  nextQuestionUnlocked: boolean;
  historyId?: string | null;
  parentSlotId?: string;
  interviewerReaction?: string;
  topicLabel?: string;
}

export interface MockInterviewSettings {
  sessionMode: InterviewSessionMode;
  totalRounds: 3 | 5 | 10;
  category: InterviewCategory;
  difficulty: InterviewDifficulty;
  voiceReadout: boolean;
  practiceMode?: InterviewPracticeMode;
  paceMode?: InterviewPaceMode;
  paceTimeLimitSeconds?: number;
}

export interface MockInterviewJobProfileRef {
  profileId?: string;
  jobTitle: string;
  companyName?: string;
  jobPrepSignature: string;
  compactJobContext?: CompactJobPrepContext | null;
}

export interface MockInterviewSession {
  id: string;
  status: MockInterviewSessionStatus;
  createdAt: string;
  updatedAt: string;
  lastSavedAt: string | null;
  completedAt?: string | null;
  targetJobTitle: string;
  jobProfileRef: MockInterviewJobProfileRef;
  settings: MockInterviewSettings;
  slots: InterviewQuestionSlot[];
  currentQuestionIndex: number;
  simplifiedMap: Record<string, SimplifiedInterviewQuestion>;
  report: InterviewSessionReport | null;
}

export type CoachWorkflowId =
  | 'none'
  | 'workplace_comm'
  | 'workplace_social'
  | 'workplace_task'
  | 'resume'
  | 'application'
  | 'interview'
  | 'first_day'
  | 'custom';

export type CoachSupportActionId =
  | 'example'
  | 'simpler'
  | 'hint'
  | 'repeat'
  | 'confused'
  | 'more_time'
  | 'go_back'
  | 'continue'
  | 'finish';

export interface CoachStructuredMeta {
  quickReplies?: string[];
  supportActions?: CoachSupportActionId[];
  workflowId?: CoachWorkflowId;
  workflowTitle?: string;
  currentStep?: number;
  totalSteps?: number;
  stepTitle?: string;
  awaitingConfirmation?: boolean;
  stepConfirmed?: boolean;
  shouldPause?: boolean;
  taskCompleted?: boolean;
}

export interface CoachMessage extends CoachStructuredMeta {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: string;
}

export type CoachDockSide = 'left' | 'right';

export interface CoachPositionPreferences {
  desktop: CoachDockSide;
  mobile: CoachDockSide;
}

export type ContrastMode = 'standard' | 'soft' | 'high';

export interface SensoryPreferences {
  darkMode: boolean;
  reducedMotion: boolean;
  simpleLanguage: boolean;
  focusedView: boolean;
  contrastMode: ContrastMode;
  ttsEnabled: boolean;
}


export interface WorkplaceGuideResult {
  taskTitle: string;
  overview: string;
  steps: string[];
  unfamiliarTerms: string[];
  example: string;
  safetyTip: string;
}

export interface WorkplaceCommResult {
  subject: string;
  message: string;
  whyItWorks: string;
}

export interface WorkplaceSimFeedback {
  validationNote: string;
  practicalEffects: string;
  suggestedPhrase: string;
  nextSteps: string[];
}

export interface LocalizedCommScenarioItem {
  id: string;
  label: string;
  description: string;
  templates: Record<'simple' | 'professional', Record<'short' | 'email', WorkplaceCommResult>>;
}

export interface LocalizedSimScenarioOption {
  id: string;
  label: string;
  feedback: WorkplaceSimFeedback;
}

export interface LocalizedSimScenarioItem {
  id: string;
  title: string;
  situation: string;
  options: LocalizedSimScenarioOption[];
}

export interface PersonalizedWorkplacePack {
  jobPrepSignature: string;
  language: Language;
  simpleLanguage: boolean;
  generatedAt: string;
  commScenarios: LocalizedCommScenarioItem[];
  simScenarios: LocalizedSimScenarioItem[];
}

export type ChecklistPriority = 'high' | 'medium' | 'low';

export interface ChecklistSubStep {
  id: string;
  text: string;
  done: boolean;
  source?: 'manual' | 'ai';
}

export interface ChecklistTask {
  id: string;
  title: string;
  description?: string;
  priority: ChecklistPriority;
  done: boolean;
  createdAt: string;
  createdDate?: string;
  completedAt?: string;
  restoredAt?: string;
  scheduledTime?: string;
  isAiSimplified?: boolean;
  simplifyCount?: number;
  subSteps: ChecklistSubStep[];
}

export interface JobPrepTechnicalTerm {
  term: string;
  meaning: string;
}

export interface JobPrepAnalysis {
  jobResponsibilities: string[];
  requiredTechnicalSkills: string[];
  requiredSoftSkills: string[];
  qualifications: string[];
  toolsAndTechnologies: string[];
  employerExpectations: string[];
  likelyInterviewTopics?: string[];
  technicalTermsExplained: JobPrepTechnicalTerm[];
}

export interface JobPrepPlanItem {
  id: string;
  text: string;
  completed: boolean;
}

export interface SavedJobPrepProfile {
  id: string;
  jobTitle: string;
  companyName: string;
  rawDescription: string;
  sourceType: 'paste' | 'file';
  sourceFileName?: string;
  isGeneralGuidance?: boolean;
  analyzedAt: string;
  updatedAt: string;
  analysis: JobPrepAnalysis;
  preparationPlan: JobPrepPlanItem[];
}

export interface CompactJobPrepContext {
  jobTitle: string;
  companyName?: string;
  isGeneralGuidance?: boolean;
  jobResponsibilities: string[];
  requiredTechnicalSkills: string[];
  requiredSoftSkills: string[];
  toolsAndTechnologies: string[];
  employerExpectations: string[];
  likelyInterviewTopics?: string[];
  qualifications?: string[];
  remainingPlanSteps?: string[];
}

