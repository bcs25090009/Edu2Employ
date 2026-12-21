import { ChecklistSubStep, ChecklistTask } from '../types';

export const RETENTION_DAYS = 90;
export const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type ChecklistHistoryBucket = 'today' | 'yesterday' | 'previous_7_days' | 'older';

export interface DailyChecklistProgress {
  activeCount: number;
  completedTodayCount: number;
  totalTodayCount: number;
  percent: number;
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getCompletedDateObj(task: ChecklistTask): Date | null {
  if (!task.done || !task.completedAt) return null;
  const parsed = new Date(task.completedAt);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

export function isCompletedToday(task: ChecklistTask, now: Date = new Date()): boolean {
  if (!task.done) return false;
  const completedDate = getCompletedDateObj(task);
  if (!completedDate) return false;
  return getLocalDateKey(completedDate) === getLocalDateKey(now);
}

export function getHistoryBucket(
  task: ChecklistTask,
  now: Date = new Date(),
): ChecklistHistoryBucket | null {
  if (!task.done) return null;
  const completed = getCompletedDateObj(task);
  if (!completed) return 'older';

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const completedStart = new Date(
    completed.getFullYear(),
    completed.getMonth(),
    completed.getDate(),
  ).getTime();

  const diffDays = Math.round((todayStart - completedStart) / MS_PER_DAY);
  if (diffDays <= 0) return 'today';
  if (diffDays === 1) return 'yesterday';
  if (diffDays <= 7) return 'previous_7_days';
  return 'older';
}

export function groupHistoryTasks(
  tasks: ChecklistTask[],
  now: Date = new Date(),
): Record<ChecklistHistoryBucket, ChecklistTask[]> {
  const groups: Record<ChecklistHistoryBucket, ChecklistTask[]> = {
    today: [],
    yesterday: [],
    previous_7_days: [],
    older: [],
  };

  const completedSorted = tasks
    .filter((t) => t.done)
    .slice()
    .sort((a, b) => {
      const aTime = getCompletedDateObj(a)?.getTime() ?? 0;
      const bTime = getCompletedDateObj(b)?.getTime() ?? 0;
      return bTime - aTime;
    });

  for (const task of completedSorted) {
    const bucket = getHistoryBucket(task, now) ?? 'older';
    groups[bucket].push(task);
  }

  return groups;
}

export function isEligibleFor90DayCleanup(
  task: ChecklistTask,
  now: Date = new Date(),
): boolean {
  // Active / incomplete tasks must NEVER be removed by cleanup.
  if (!task.done) return false;

  // Must evaluate using actual completion date (never createdAt/createdDate).
  const completedDate = getCompletedDateObj(task);
  if (!completedDate) return false;

  // Restored tasks that have not been completed after restoration must NEVER be removed.
  if (task.restoredAt) {
    const restoredDate = new Date(task.restoredAt);
    if (!Number.isNaN(restoredDate.getTime()) && restoredDate.getTime() >= completedDate.getTime()) {
      return false;
    }
  }

  const ageMs = now.getTime() - completedDate.getTime();
  return ageMs > RETENTION_DAYS * MS_PER_DAY;
}

export function pruneExpiredChecklistHistory(
  tasks: ChecklistTask[],
  now: Date = new Date(),
): { tasks: ChecklistTask[]; removedCount: number } {
  const kept: ChecklistTask[] = [];
  let removedCount = 0;

  for (const task of tasks) {
    if (isEligibleFor90DayCleanup(task, now)) {
      removedCount += 1;
    } else {
      kept.push(task);
    }
  }

  return { tasks: kept, removedCount };
}

export function normalizeChecklistTask(
  task: ChecklistTask,
  now: Date = new Date(),
): ChecklistTask {
  const normalizedSubSteps: ChecklistSubStep[] = Array.isArray(task.subSteps)
    ? task.subSteps.map((sub) => ({
        ...sub,
        source: sub.source ?? (/^sub-\d+-\d+$/.test(sub.id) ? 'ai' : 'manual'),
      }))
    : [];

  return {
    ...task,
    createdDate: task.createdDate ?? getLocalDateKey(now),
    completedAt: task.done ? task.completedAt ?? now.toISOString() : undefined,
    scheduledTime:
      task.scheduledTime && /^\d{2}:\d{2}$/.test(task.scheduledTime.trim())
        ? task.scheduledTime.trim()
        : undefined,
    subSteps: normalizedSubSteps,
  };
}

export function toggleChecklistTaskDone(
  task: ChecklistTask,
  now: Date = new Date(),
): ChecklistTask {
  if (task.done) {
    return restoreChecklistTask(task, now);
  }
  return {
    ...task,
    done: true,
    completedAt: now.toISOString(),
  };
}

export function restoreChecklistTask(
  task: ChecklistTask,
  now: Date = new Date(),
): ChecklistTask {
  const subSteps = Array.isArray(task.subSteps) ? task.subSteps : [];
  const aiIndices = subSteps
    .map((s, idx) => (s.source === 'ai' ? idx : -1))
    .filter((idx) => idx !== -1);

  let nextSubSteps = subSteps;
  if (aiIndices.length > 0 && aiIndices.every((idx) => subSteps[idx].done)) {
    const lastAiIdx = aiIndices[aiIndices.length - 1];
    nextSubSteps = subSteps.map((s, idx) =>
      idx === lastAiIdx ? { ...s, done: false } : s,
    );
  }

  return {
    ...task,
    done: false,
    completedAt: undefined,
    restoredAt: now.toISOString(),
    subSteps: nextSubSteps,
  };
}

export function toggleChecklistSubStepDone(
  task: ChecklistTask,
  stepId: string,
  now: Date = new Date(),
): ChecklistTask {
  const nextSubSteps = (task.subSteps || []).map((s) =>
    s.id === stepId ? { ...s, done: !s.done } : s,
  );
  const nextAiSteps = nextSubSteps.filter((s) => s.source === 'ai');

  if (nextAiSteps.length > 0) {
    const allAiDone = nextAiSteps.every((s) => s.done);
    if (allAiDone) {
      return {
        ...task,
        subSteps: nextSubSteps,
        done: true,
        completedAt: task.completedAt ?? now.toISOString(),
      };
    }
    return {
      ...task,
      subSteps: nextSubSteps,
      done: false,
      completedAt: undefined,
      restoredAt: task.done ? now.toISOString() : task.restoredAt,
    };
  }

  return {
    ...task,
    subSteps: nextSubSteps,
  };
}

export function getSimplifiedStepsForDisplay(task: ChecklistTask): ChecklistSubStep[] {
  return (task.subSteps || []).filter((s) => s.source === 'ai');
}

export function setTaskScheduledTime(
  task: ChecklistTask,
  time?: string,
): ChecklistTask {
  const trimmed = (time ?? '').trim();
  if (!trimmed || !/^\d{2}:\d{2}$/.test(trimmed)) {
    return {
      ...task,
      scheduledTime: undefined,
    };
  }
  return {
    ...task,
    scheduledTime: trimmed,
  };
}

export function mergeAiSimplifiedSteps(
  task: ChecklistTask,
  rawSteps: string[],
  nowMs: number = Date.now(),
): ChecklistTask {
  const seen = new Set<string>();
  const cleanSteps: string[] = [];

  for (const raw of rawSteps) {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleanSteps.push(trimmed);
  }

  if (cleanSteps.length === 0) {
    return task;
  }

  const preservedManualSteps = (task.subSteps || []).filter((s) => s.source !== 'ai');
  const nextAiSteps: ChecklistSubStep[] = cleanSteps.map((text, idx) => ({
    id: `sub-ai-${nowMs}-${idx}`,
    text,
    done: false,
    source: 'ai',
  }));

  return {
    ...task,
    isAiSimplified: true,
    simplifyCount: (task.simplifyCount ?? 0) + 1,
    subSteps: [...nextAiSteps, ...preservedManualSteps],
  };
}

export function getDailyChecklistProgress(
  tasks: ChecklistTask[],
  now: Date = new Date(),
): DailyChecklistProgress {
  let activeCount = 0;
  let completedTodayCount = 0;

  for (const task of tasks) {
    if (!task.done) {
      activeCount += 1;
    } else if (isCompletedToday(task, now)) {
      completedTodayCount += 1;
    }
  }

  const totalTodayCount = activeCount + completedTodayCount;
  const percent =
    totalTodayCount === 0 ? 0 : Math.round((completedTodayCount / totalTodayCount) * 100);

  return {
    activeCount,
    completedTodayCount,
    totalTodayCount,
    percent,
  };
}

export function hasUserInteractedWithChecklist(tasks: ChecklistTask[]): boolean {
  return tasks.some((task) => {
    const isStarterId = task.id === 'chk-1' || task.id === 'chk-2';
    if (!isStarterId) return true;
    if (task.done) return true;
    if (task.description?.trim()) return true;
    if (task.scheduledTime) return true;
    if (task.isAiSimplified || (task.simplifyCount ?? 0) > 0) return true;
    if (task.restoredAt) return true;
    return (task.subSteps || []).some(
      (s) =>
        s.done ||
        s.source === 'ai' ||
        (!s.id.startsWith('chk-1-') && !s.id.startsWith('chk-2-')),
    );
  });
}

export function formatOptionalTime(time?: string): string | null {
  if (!time) return null;
  const trimmed = time.trim();
  const match = /^(\d{2}):(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const hours24 = Number(match[1]);
  const minutes = match[2];
  if (hours24 < 0 || hours24 > 23) return null;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${minutes} ${period}`;
}

export function formatCompletedTimestamp(iso?: string, locale: string = 'en'): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(locale, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
