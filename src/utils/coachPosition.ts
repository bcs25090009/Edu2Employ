import { CoachDockSide, CoachPositionPreferences } from '../types';

export const COACH_POSITION_STORAGE_KEY = 'edu2employ_coach_position_v1';
export const DESKTOP_BREAKPOINT_PX = 768;
export const DRAG_THRESHOLD_PX = 6;

export const DEFAULT_COACH_POSITIONS: CoachPositionPreferences = {
  desktop: 'right',
  mobile: 'right',
};

export function isValidDockSide(value: unknown): value is CoachDockSide {
  return value === 'left' || value === 'right';
}

export function normalizeCoachPositions(raw: unknown): CoachPositionPreferences {
  if (isValidDockSide(raw)) {
    return { desktop: raw, mobile: raw };
  }
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_COACH_POSITIONS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    desktop: isValidDockSide(obj.desktop) ? obj.desktop : 'right',
    mobile: isValidDockSide(obj.mobile) ? obj.mobile : 'right',
  };
}

export function readCoachPositionPreferences(): CoachPositionPreferences {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_COACH_POSITIONS };
    }
    const raw = window.localStorage.getItem(COACH_POSITION_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_COACH_POSITIONS };
    }
    return normalizeCoachPositions(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_COACH_POSITIONS };
  }
}

export function writeCoachPositionPreferences(prefs: CoachPositionPreferences): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    const safePrefs = normalizeCoachPositions(prefs);
    window.localStorage.setItem(COACH_POSITION_STORAGE_KEY, JSON.stringify(safePrefs));
    return true;
  } catch {
    return false;
  }
}

export function getEdgeMargin(viewportWidth: number): number {
  return viewportWidth >= 640 ? 24 : 16;
}

export function clampHorizontalDragPosition(
  proposedLeft: number,
  buttonWidth: number,
  viewportWidth: number,
  edgeMargin: number = getEdgeMargin(viewportWidth),
): number {
  const minLeft = edgeMargin;
  const maxLeft = Math.max(minLeft, viewportWidth - buttonWidth - edgeMargin);
  return Math.min(maxLeft, Math.max(minLeft, proposedLeft));
}

export function snapDockSideFromLeft(
  left: number,
  buttonWidth: number,
  viewportWidth: number,
): CoachDockSide {
  const buttonCenterX = left + buttonWidth / 2;
  return buttonCenterX < viewportWidth / 2 ? 'left' : 'right';
}
