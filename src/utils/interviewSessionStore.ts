import {
  InterviewQuestion,
  InterviewQuestionSlot,
  InterviewRoundResult,
  MockInterviewSession,
  MockInterviewSettings,
  QuestionProgressionStatus,
} from '../types';

export const INTERVIEW_SESSIONS_STORAGE_KEY = 'edu2employ_interview_sessions_v2';
export const INTERVIEW_ACTIVE_ROUTE_KEY = 'edu2employ_interview_active_route_v2';
export const INTERVIEW_RECOVERY_SESSION_STORAGE_KEY = 'edu2employ_interview_recovery_v2';
export const LEGACY_INTERVIEW_SESSION_STORAGE_KEY = 'edu2employ_interview_active_v1';
export const INTERVIEW_HASH_PREFIX = '#/mock-interview/session/';

interface LegacySavedInterviewSession {
  phase: 'active' | 'report';
  jobPrepSignature?: string;
  sessionMode: MockInterviewSettings['sessionMode'];
  totalRounds: 3 | 5 | 10;
  category: MockInterviewSettings['category'];
  difficulty?: MockInterviewSettings['difficulty'];
  currentRoundIdx: number;
  sessionRounds: InterviewRoundResult[];
  question: InterviewQuestion | null;
  answer: string;
  evaluation: InterviewRoundResult['evaluation'] | null;
  report: MockInterviewSession['report'];
  simplifiedMap?: MockInterviewSession['simplifiedMap'];
  speakingStatus?: InterviewQuestionSlot['speakingStatus'];
  speakingChoice?: InterviewQuestionSlot['speakingChoice'];
  speakingAttemptCount?: number;
  speakingAnswerSource?: 'own' | 'ai';
  aiSuggestedAnswerMap?: Record<string, string>;
  activeHistoryId?: string | null;
  paused?: boolean;
}

export interface SaveSessionResult {
  ok: boolean;
  savedAt: string | null;
  error?: string;
}

const inMemoryLatestSession = new Map<string, MockInterviewSession>();

export function buildInterviewSessionHash(sessionId: string): string {
  return `${INTERVIEW_HASH_PREFIX}${encodeURIComponent(sessionId)}`;
}

export function parseInterviewSessionIdFromHash(hash: string): string | null {
  if (!hash || !hash.startsWith(INTERVIEW_HASH_PREFIX)) return null;
  const rawId = hash.slice(INTERVIEW_HASH_PREFIX.length).split('?')[0].trim();
  if (!rawId) return null;
  try {
    return decodeURIComponent(rawId);
  } catch {
    return rawId;
  }
}

export function getPersistedActiveInterviewSessionId(): string | null {
  if (typeof window === 'undefined') return null;
  const fromHash = parseInterviewSessionIdFromHash(window.location.hash);
  if (fromHash) return fromHash;
  try {
    const raw = window.localStorage.getItem(INTERVIEW_ACTIVE_ROUTE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return typeof parsed === 'string' && parsed.trim() ? parsed.trim() : null;
  } catch {
    return null;
  }
}

export function clearActiveInterviewRoutePointer(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(INTERVIEW_ACTIVE_ROUTE_KEY);
  } catch {
    // Ignore storage error
  }
}

export function setPersistedActiveInterviewSessionId(sessionId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (sessionId) {
      window.localStorage.setItem(INTERVIEW_ACTIVE_ROUTE_KEY, JSON.stringify(sessionId));
    } else {
      window.localStorage.removeItem(INTERVIEW_ACTIVE_ROUTE_KEY);
    }
  } catch {
    // Ignore storage quota failure on route pointer; URL hash still preserves route
  }

  try {
    const targetHash = sessionId ? buildInterviewSessionHash(sessionId) : '';
    if (sessionId && window.location.hash !== targetHash) {
      window.history.pushState({ interviewSessionId: sessionId }, '', targetHash);
    } else if (!sessionId && parseInterviewSessionIdFromHash(window.location.hash)) {
      const cleanUrl = `${window.location.pathname}${window.location.search}`;
      window.history.pushState({}, '', cleanUrl);
    }
  } catch {
    if (sessionId) {
      window.location.hash = buildInterviewSessionHash(sessionId);
    }
  }
}

export function deriveQuestionProgression(
  slot: Pick<
    InterviewQuestionSlot,
    'answer' | 'writtenAnswerSubmitted' | 'speakingStatus' | 'speakingChoice' | 'speakingAttemptCount'
  >,
): {
  writtenAnswerSubmitted: boolean;
  speakingStatus: InterviewQuestionSlot['speakingStatus'];
  progressionStatus: QuestionProgressionStatus;
  nextQuestionUnlocked: boolean;
} {
  const hasAnswer = slot.answer.trim().length > 0;
  const submitted = Boolean(slot.writtenAnswerSubmitted) && hasAnswer;

  if (!submitted) {
    return {
      writtenAnswerSubmitted: false,
      speakingStatus: slot.speakingStatus,
      progressionStatus: 'awaiting_written',
      nextQuestionUnlocked: false,
    };
  }

  // Speaking practice cannot be marked completed unless >= 1 valid speaking attempt exists
  const normalizedSpeakingStatus: InterviewQuestionSlot['speakingStatus'] =
    slot.speakingStatus === 'completed' && slot.speakingAttemptCount < 1
      ? slot.speakingChoice === 'now'
        ? 'in_progress'
        : 'not_started'
      : slot.speakingStatus;

  if (normalizedSpeakingStatus === 'completed') {
    return {
      writtenAnswerSubmitted: true,
      speakingStatus: 'completed',
      progressionStatus: 'ready_for_next',
      nextQuestionUnlocked: true,
    };
  }

  if (normalizedSpeakingStatus === 'skipped' || slot.speakingChoice === 'later') {
    return {
      writtenAnswerSubmitted: true,
      speakingStatus: 'skipped',
      progressionStatus: 'ready_for_next',
      nextQuestionUnlocked: true,
    };
  }

  if (normalizedSpeakingStatus === 'in_progress' || slot.speakingChoice === 'now') {
    return {
      writtenAnswerSubmitted: true,
      speakingStatus: 'in_progress',
      progressionStatus: 'speaking_in_progress',
      nextQuestionUnlocked: false,
    };
  }

  return {
    writtenAnswerSubmitted: true,
    speakingStatus: 'not_started',
    progressionStatus: 'awaiting_speaking_choice',
    nextQuestionUnlocked: false,
  };
}

function normalizeSlot(raw: Partial<InterviewQuestionSlot>, fallbackIdx: number): InterviewQuestionSlot | null {
  if (!raw || !raw.question || typeof raw.question.question !== 'string') return null;
  const evaluation = raw.evaluation ?? null;
  const answer = typeof raw.answer === 'string' ? raw.answer : '';
  const hasAnswer = answer.trim().length > 0;
  const rawSubmitted =
    typeof raw.writtenAnswerSubmitted === 'boolean'
      ? raw.writtenAnswerSubmitted
      : Boolean(evaluation) || raw.writtenStatus === 'completed';
  const attemptCount = typeof raw.speakingAttemptCount === 'number' ? raw.speakingAttemptCount : 0;
  const speakingChoice = raw.speakingChoice ?? 'none';
  const rawSpeakingStatus = raw.speakingStatus ?? 'not_started';

  const derived = deriveQuestionProgression({
    answer,
    writtenAnswerSubmitted: rawSubmitted && hasAnswer,
    speakingStatus: rawSpeakingStatus,
    speakingChoice,
    speakingAttemptCount: attemptCount,
  });

  const writtenStatus = derived.writtenAnswerSubmitted
    ? 'completed'
    : hasAnswer
      ? 'in_progress'
      : 'not_started';

  return {
    slotId: raw.slotId || raw.question.id || `slot-${fallbackIdx + 1}`,
    question: raw.question,
    answer,
    writtenAnswerSubmitted: derived.writtenAnswerSubmitted,
    evaluation,
    writtenStatus,
    speakingStatus: derived.speakingStatus,
    speakingChoice,
    speakingAttemptCount: attemptCount,
    speakingAnswerSource: raw.speakingAnswerSource === 'ai' ? 'ai' : 'own',
    speakingTranscript: typeof raw.speakingTranscript === 'string' ? raw.speakingTranscript : '',
    speakingCompletedAt: raw.speakingCompletedAt ?? null,
    aiSuggestedAnswer: typeof raw.aiSuggestedAnswer === 'string' ? raw.aiSuggestedAnswer : undefined,
    progressionStatus: derived.progressionStatus,
    nextQuestionUnlocked: derived.nextQuestionUnlocked,
    historyId: raw.historyId ?? null,
    parentSlotId: raw.parentSlotId,
    interviewerReaction:
      typeof raw.interviewerReaction === 'string'
        ? raw.interviewerReaction
        : typeof raw.question?.interviewerReaction === 'string'
          ? raw.question.interviewerReaction
          : undefined,
    topicLabel:
      typeof raw.topicLabel === 'string'
        ? raw.topicLabel
        : typeof raw.question?.topicLabel === 'string'
          ? raw.question.topicLabel
          : undefined,
  };
}

function normalizePaceLimit(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 30 && value <= 600) {
    return Math.round(value);
  }
  return 120;
}

function normalizeSession(raw: Partial<MockInterviewSession>): MockInterviewSession | null {
  if (!raw || typeof raw.id !== 'string' || !raw.id.trim()) return null;
  const slots = Array.isArray(raw.slots)
    ? raw.slots
        .map((slot, idx) => normalizeSlot(slot, idx))
        .filter((s): s is InterviewQuestionSlot => Boolean(s))
    : [];
  const totalRounds =
    raw.settings?.totalRounds === 3 || raw.settings?.totalRounds === 5 || raw.settings?.totalRounds === 10
      ? raw.settings.totalRounds
      : 5;
  const clampedIdx =
    slots.length > 0
      ? Math.max(0, Math.min(raw.currentQuestionIndex ?? 0, slots.length - 1))
      : 0;
  const status: MockInterviewSession['status'] =
    raw.status === 'completed' ? 'completed' : 'in_progress';
  const practiceMode =
    raw.settings?.practiceMode === 'realistic' ? 'realistic' : 'practice';
  const paceMode =
    raw.settings?.paceMode === 'relaxed' ||
    raw.settings?.paceMode === 'natural' ||
    raw.settings?.paceMode === 'timed'
      ? raw.settings.paceMode
      : 'natural';

  return {
    id: raw.id,
    status,
    createdAt: raw.createdAt || raw.updatedAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || new Date().toISOString(),
    lastSavedAt: raw.lastSavedAt ?? raw.updatedAt ?? null,
    completedAt: raw.completedAt ?? null,
    targetJobTitle: raw.targetJobTitle || raw.jobProfileRef?.jobTitle || 'Mock Interview',
    jobProfileRef: {
      profileId: raw.jobProfileRef?.profileId,
      jobTitle: raw.jobProfileRef?.jobTitle || raw.targetJobTitle || 'Mock Interview',
      companyName: raw.jobProfileRef?.companyName || '',
      jobPrepSignature: raw.jobProfileRef?.jobPrepSignature || '',
      compactJobContext: raw.jobProfileRef?.compactJobContext ?? null,
    },
    settings: {
      sessionMode: raw.settings?.sessionMode === 'single_drill' ? 'single_drill' : 'full_mock',
      totalRounds,
      category: raw.settings?.category || 'random',
      difficulty: raw.settings?.difficulty || 'beginner',
      voiceReadout: Boolean(raw.settings?.voiceReadout),
      practiceMode,
      paceMode,
      paceTimeLimitSeconds: normalizePaceLimit(raw.settings?.paceTimeLimitSeconds),
    },
    slots,
    currentQuestionIndex: clampedIdx,
    simplifiedMap: raw.simplifiedMap && typeof raw.simplifiedMap === 'object' ? raw.simplifiedMap : {},
    report: raw.report ?? null,
  };
}

function readRecoveryMap(): Record<string, MockInterviewSession> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage?.getItem(INTERVIEW_RECOVERY_SESSION_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<MockInterviewSession>>;
    const out: Record<string, MockInterviewSession> = {};
    for (const [id, candidate] of Object.entries(parsed || {})) {
      const normalized = normalizeSession(candidate);
      if (normalized) out[id] = normalized;
    }
    return out;
  } catch {
    return {};
  }
}

function writeRecoverySnapshot(session: MockInterviewSession): void {
  inMemoryLatestSession.set(session.id, session);
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    const existing = readRecoveryMap();
    existing[session.id] = session;
    // Keep at most the 8 most recent recovery snapshots in sessionStorage
    const sortedEntries = Object.entries(existing)
      .sort((a, b) => new Date(b[1].updatedAt).getTime() - new Date(a[1].updatedAt).getTime())
      .slice(0, 8);
    window.sessionStorage.setItem(
      INTERVIEW_RECOVERY_SESSION_STORAGE_KEY,
      JSON.stringify(Object.fromEntries(sortedEntries)),
    );
  } catch {
    // Ignore sessionStorage error; in-memory map still holds latest snapshot
  }
}

function migrateLegacySessionIfPresent(existing: MockInterviewSession[]): MockInterviewSession[] {
  if (typeof window === 'undefined' || !window.localStorage) return existing;
  try {
    const legacyRaw = window.localStorage.getItem(LEGACY_INTERVIEW_SESSION_STORAGE_KEY);
    if (!legacyRaw) return existing;
    const legacy = JSON.parse(legacyRaw) as LegacySavedInterviewSession;
    if (!legacy || (!legacy.question && !legacy.report)) {
      window.localStorage.removeItem(LEGACY_INTERVIEW_SESSION_STORAGE_KEY);
      return existing;
    }

    const roundMap = new Map<number, InterviewRoundResult>();
    for (const r of Array.isArray(legacy.sessionRounds) ? legacy.sessionRounds : []) {
      roundMap.set(r.roundIndex, r);
    }

    const slots: InterviewQuestionSlot[] = [];
    const maxRound = Math.max(
      legacy.currentRoundIdx ?? 0,
      ...Array.from(roundMap.keys(), (k) => k),
    );

    for (let idx = 0; idx <= maxRound; idx++) {
      const fromRound = roundMap.get(idx);
      const isCurrent = idx === (legacy.currentRoundIdx ?? 0);
      const q = (isCurrent ? legacy.question : null) || fromRound?.question;
      if (!q) continue;
      const ans = isCurrent ? legacy.answer : fromRound?.answer ?? '';
      const ev = isCurrent ? legacy.evaluation ?? fromRound?.evaluation ?? null : fromRound?.evaluation ?? null;
      const migratedSubmitted = Boolean(ev) && ans.trim().length > 0;
      const migratedSpeakingStatus = isCurrent
        ? legacy.speakingStatus ?? fromRound?.speakingStatus ?? 'not_started'
        : fromRound?.speakingStatus ?? 'not_started';
      const migratedChoice = isCurrent ? legacy.speakingChoice ?? 'none' : 'none';
      const migratedAttempts = isCurrent ? legacy.speakingAttemptCount ?? 0 : 0;
      const derived = deriveQuestionProgression({
        answer: ans,
        writtenAnswerSubmitted: migratedSubmitted,
        speakingStatus: migratedSpeakingStatus,
        speakingChoice: migratedChoice,
        speakingAttemptCount: migratedAttempts,
      });
      slots.push({
        slotId: q.id || `legacy-slot-${idx + 1}`,
        question: q,
        answer: ans,
        writtenAnswerSubmitted: derived.writtenAnswerSubmitted,
        evaluation: ev,
        writtenStatus: derived.writtenAnswerSubmitted
          ? 'completed'
          : ans.trim()
            ? 'in_progress'
            : 'not_started',
        speakingStatus: derived.speakingStatus,
        speakingChoice: migratedChoice,
        speakingAttemptCount: migratedAttempts,
        speakingAnswerSource: isCurrent && legacy.speakingAnswerSource === 'ai' ? 'ai' : 'own',
        speakingTranscript: '',
        speakingCompletedAt: null,
        aiSuggestedAnswer: legacy.aiSuggestedAnswerMap?.[q.id],
        progressionStatus: derived.progressionStatus,
        nextQuestionUnlocked: derived.nextQuestionUnlocked,
        historyId: isCurrent ? legacy.activeHistoryId ?? null : null,
      });
    }

    if (slots.length === 0) {
      window.localStorage.removeItem(LEGACY_INTERVIEW_SESSION_STORAGE_KEY);
      return existing;
    }

    const now = new Date().toISOString();
    const migratedId = `iv-legacy-${Date.now()}`;
    const migrated: MockInterviewSession = {
      id: migratedId,
      status: legacy.phase === 'report' && legacy.report ? 'completed' : 'in_progress',
      createdAt: now,
      updatedAt: now,
      lastSavedAt: now,
      completedAt: legacy.phase === 'report' && legacy.report ? now : null,
      targetJobTitle: slots[0]?.question?.role || 'Mock Interview',
      jobProfileRef: {
        jobTitle: slots[0]?.question?.role || 'Mock Interview',
        companyName: '',
        jobPrepSignature: legacy.jobPrepSignature || '',
        compactJobContext: null,
      },
      settings: {
        sessionMode: legacy.sessionMode || 'full_mock',
        totalRounds:
          legacy.totalRounds === 3 || legacy.totalRounds === 5 || legacy.totalRounds === 10
            ? legacy.totalRounds
            : 5,
        category: legacy.category || 'random',
        difficulty: legacy.difficulty || 'beginner',
        voiceReadout: false,
        practiceMode: 'practice',
        paceMode: 'natural',
        paceTimeLimitSeconds: 120,
      },
      slots,
      currentQuestionIndex: Math.max(0, Math.min(legacy.currentRoundIdx ?? 0, slots.length - 1)),
      simplifiedMap: legacy.simplifiedMap ?? {},
      report: legacy.report ?? null,
    };

    const nextList = [migrated, ...existing];
    window.localStorage.setItem(INTERVIEW_SESSIONS_STORAGE_KEY, JSON.stringify(nextList));
    window.localStorage.removeItem(LEGACY_INTERVIEW_SESSION_STORAGE_KEY);
    return nextList;
  } catch {
    return existing;
  }
}

export function readMockInterviewSessions(): MockInterviewSession[] {
  let list: MockInterviewSession[] = [];
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(INTERVIEW_SESSIONS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<MockInterviewSession>[];
        if (Array.isArray(parsed)) {
          list = parsed
            .map((item) => normalizeSession(item))
            .filter((item): item is MockInterviewSession => Boolean(item));
        }
      }
    } catch {
      list = [];
    }
  }

  list = migrateLegacySessionIfPresent(list);

  // Merge any newer recovery snapshots (e.g. after transient storage failure before refresh)
  const recovery = readRecoveryMap();
  const byId = new Map<string, MockInterviewSession>();
  for (const s of list) {
    byId.set(s.id, s);
  }
  for (const rec of Object.values(recovery)) {
    const existing = byId.get(rec.id);
    if (!existing || new Date(rec.updatedAt).getTime() > new Date(existing.updatedAt).getTime()) {
      byId.set(rec.id, rec);
    }
  }
  for (const [id, mem] of inMemoryLatestSession.entries()) {
    const existing = byId.get(id);
    if (!existing || new Date(mem.updatedAt).getTime() > new Date(existing.updatedAt).getTime()) {
      byId.set(id, mem);
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

export function getMockInterviewSessionById(sessionId: string): MockInterviewSession | null {
  const mem = inMemoryLatestSession.get(sessionId);
  const all = readMockInterviewSessions();
  const stored = all.find((s) => s.id === sessionId) ?? null;
  if (mem && stored) {
    return new Date(mem.updatedAt).getTime() >= new Date(stored.updatedAt).getTime() ? mem : stored;
  }
  return mem ?? stored;
}

export function saveMockInterviewSession(session: MockInterviewSession): SaveSessionResult {
  const nowIso = new Date().toISOString();
  const candidate: MockInterviewSession = {
    ...session,
    updatedAt: nowIso,
    lastSavedAt: nowIso,
  };

  // Always preserve latest snapshot in memory + sessionStorage recovery buffer before attempting localStorage write
  writeRecoverySnapshot(candidate);

  if (typeof window === 'undefined' || !window.localStorage) {
    return {
      ok: false,
      savedAt: session.lastSavedAt,
      error: 'Browser local storage is unavailable.',
    };
  }

  try {
    const raw = window.localStorage.getItem(INTERVIEW_SESSIONS_STORAGE_KEY);
    let currentList: MockInterviewSession[] = [];
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MockInterviewSession>[];
      if (Array.isArray(parsed)) {
        currentList = parsed
          .map((item) => normalizeSession(item))
          .filter((item): item is MockInterviewSession => Boolean(item));
      }
    }

    const withoutCurrent = currentList.filter((item) => item.id !== candidate.id);
    // Keep up to 40 sessions, never dropping in_progress sessions when older completed sessions accumulate
    const sortedAll = [candidate, ...withoutCurrent].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
    const inProgress = sortedAll.filter((s) => s.status === 'in_progress');
    const completed = sortedAll.filter((s) => s.status !== 'in_progress');
    const remainingCap = Math.max(0, 40 - inProgress.length);
    const nextList = [...inProgress, ...completed.slice(0, remainingCap)].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );

    const serialized = JSON.stringify(nextList);
    window.localStorage.setItem(INTERVIEW_SESSIONS_STORAGE_KEY, serialized);

    // Read-back verification so "Saved" is NEVER shown unless write actually succeeded
    const verifyRaw = window.localStorage.getItem(INTERVIEW_SESSIONS_STORAGE_KEY);
    if (!verifyRaw) {
      return {
        ok: false,
        savedAt: session.lastSavedAt,
        error: 'Storage verification failed after write.',
      };
    }
    const verifiedParsed = JSON.parse(verifyRaw) as Partial<MockInterviewSession>[];
    const verifiedSession = Array.isArray(verifiedParsed)
      ? verifiedParsed.find((item) => item?.id === candidate.id && item?.updatedAt === nowIso)
      : undefined;

    if (!verifiedSession) {
      return {
        ok: false,
        savedAt: session.lastSavedAt,
        error: 'Saved session could not be verified.',
      };
    }

    return { ok: true, savedAt: nowIso };
  } catch (err) {
    return {
      ok: false,
      savedAt: session.lastSavedAt,
      error: err instanceof Error ? err.message : 'Failed to write interview session.',
    };
  }
}

export function deleteMockInterviewSession(sessionId: string): boolean {
  inMemoryLatestSession.delete(sessionId);
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const rec = readRecoveryMap();
      if (rec[sessionId]) {
        delete rec[sessionId];
        window.sessionStorage.setItem(INTERVIEW_RECOVERY_SESSION_STORAGE_KEY, JSON.stringify(rec));
      }
    } catch {
      // Ignore recovery cleanup failure
    }
  }
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const current = readMockInterviewSessions().filter((s) => s.id !== sessionId);
    window.localStorage.setItem(INTERVIEW_SESSIONS_STORAGE_KEY, JSON.stringify(current));
    if (getPersistedActiveInterviewSessionId() === sessionId) {
      setPersistedActiveInterviewSessionId(null);
    }
    return true;
  } catch {
    return false;
  }
}

export function createNewMockInterviewSession(params: {
  targetJobTitle: string;
  companyName?: string;
  profileId?: string;
  jobPrepSignature: string;
  compactJobContext?: MockInterviewSession['jobProfileRef']['compactJobContext'];
  settings: MockInterviewSettings;
}): MockInterviewSession {
  const now = new Date().toISOString();
  const uniqueSuffix = Math.random().toString(36).slice(2, 7);
  return {
    id: `iv-sess-${Date.now()}-${uniqueSuffix}`,
    status: 'in_progress',
    createdAt: now,
    updatedAt: now,
    lastSavedAt: null,
    completedAt: null,
    targetJobTitle: params.targetJobTitle,
    jobProfileRef: {
      profileId: params.profileId,
      jobTitle: params.targetJobTitle,
      companyName: params.companyName || '',
      jobPrepSignature: params.jobPrepSignature,
      compactJobContext: params.compactJobContext ?? null,
    },
    settings: {
      ...params.settings,
      practiceMode: params.settings.practiceMode === 'realistic' ? 'realistic' : 'practice',
      paceMode:
        params.settings.paceMode === 'relaxed' ||
        params.settings.paceMode === 'natural' ||
        params.settings.paceMode === 'timed'
          ? params.settings.paceMode
          : 'natural',
      paceTimeLimitSeconds: normalizePaceLimit(params.settings.paceTimeLimitSeconds),
    },
    slots: [],
    currentQuestionIndex: 0,
    simplifiedMap: {},
    report: null,
  };
}
