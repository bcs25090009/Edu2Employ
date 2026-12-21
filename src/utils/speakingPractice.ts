import { tr } from '../i18n';
import { InterviewPracticeStatus, Language } from '../types';

export type SpeakingPracticeChoice = 'none' | 'now' | 'later';

export interface SpeakingAttemptState {
  status: InterviewPracticeStatus;
  choice: SpeakingPracticeChoice;
  attemptCount: number;
}

export type MicrophoneFailureReason =
  | 'unsupported'
  | 'denied'
  | 'unavailable'
  | 'capture_failed'
  | 'no_speech';

export type MicrophoneCheckResult =
  | { ok: true; stream: MediaStream }
  | { ok: false; reason: MicrophoneFailureReason; message: string };

export function createInitialSpeakingState(
  savedStatus: InterviewPracticeStatus = 'not_started',
  savedChoice: SpeakingPracticeChoice = 'none',
  savedAttemptCount = 0,
): SpeakingAttemptState {
  const attemptCount =
    savedStatus === 'completed' ? Math.max(1, savedAttemptCount) : Math.max(0, savedAttemptCount);
  return {
    status: savedStatus,
    choice: savedChoice,
    attemptCount,
  };
}

export function selectPractiseSpeakingNow(state: SpeakingAttemptState): SpeakingAttemptState {
  if (state.status === 'completed') {
    return {
      status: 'completed',
      choice: 'now',
      attemptCount: Math.max(1, state.attemptCount),
    };
  }
  return {
    status: 'in_progress',
    choice: 'now',
    attemptCount: state.attemptCount,
  };
}

export function selectPractiseLater(state: SpeakingAttemptState): SpeakingAttemptState {
  if (state.status === 'completed') {
    return {
      status: 'completed',
      choice: 'now',
      attemptCount: Math.max(1, state.attemptCount),
    };
  }
  return {
    status: 'skipped',
    choice: 'later',
    attemptCount: state.attemptCount,
  };
}

export function recordSuccessfulSpeakingAttempt(state: SpeakingAttemptState): SpeakingAttemptState {
  return {
    ...state,
    choice: 'now',
    status: state.status === 'completed' ? 'completed' : 'in_progress',
    attemptCount: state.attemptCount + 1,
  };
}

export function canCompleteSpeakingPractice(state: SpeakingAttemptState): boolean {
  return state.status === 'completed' || state.attemptCount >= 1;
}

export function completeSpeakingPractice(state: SpeakingAttemptState): SpeakingAttemptState {
  if (!canCompleteSpeakingPractice(state)) {
    return state;
  }
  return {
    status: 'completed',
    choice: 'now',
    attemptCount: Math.max(1, state.attemptCount),
  };
}

export function validateCapturedSpeechAttempt(params: {
  usedSpeechRecognition: boolean;
  transcript?: string;
  audioBytes?: number;
  hadAudioActivity?: boolean;
  durationMs?: number;
}): { ok: true } | { ok: false; reason: 'no_speech' } {
  if (params.usedSpeechRecognition) {
    const clean = (params.transcript || '').trim().replace(/\s+/g, ' ');
    if (clean.length >= 2) {
      return { ok: true };
    }
    return { ok: false, reason: 'no_speech' };
  }

  const hasBytes = (params.audioBytes ?? 0) > 0;
  const longEnough = (params.durationMs ?? 0) >= 600;
  if (hasBytes && longEnough && params.hadAudioActivity === true) {
    return { ok: true };
  }
  return { ok: false, reason: 'no_speech' };
}

export function classifyMicrophoneError(
  errOrCode: unknown,
  language: Language,
): { reason: MicrophoneFailureReason; message: string } {
  const raw =
    typeof errOrCode === 'string'
      ? errOrCode
      : errOrCode && typeof errOrCode === 'object'
        ? `${(errOrCode as { name?: string }).name || ''} ${(errOrCode as { message?: string }).message || ''}`
        : String(errOrCode || '');
  const lower = raw.toLowerCase();

  if (
    lower.includes('notallowed') ||
    lower.includes('not-allowed') ||
    lower.includes('service-not-allowed') ||
    lower.includes('permissiondenied') ||
    lower.includes('permission denied') ||
    lower.includes('securityerror')
  ) {
    return {
      reason: 'denied',
      message: tr(
        language,
        '麦克风权限已被拒绝。请在浏览器设置中允许麦克风权限后再试，或选择“稍后再练”。',
        'Microphone access was denied. Please allow microphone permission in your browser settings and try again, or choose "Practise Later".',
        'Akses mikrofon ditolak. Sila benarkan kebenaran mikrofon dalam tetapan pelayar dan cuba lagi, atau pilih "Berlatih Kemudian".',
      ),
    };
  }

  if (
    lower.includes('notfound') ||
    lower.includes('devicesnotfound') ||
    lower.includes('no device')
  ) {
    return {
      reason: 'unavailable',
      message: tr(
        language,
        '未检测到可用的麦克风设备。请连接麦克风后重试，或选择“稍后再练”。',
        'No microphone was found on this device. Please connect a microphone and try again, or choose "Practise Later".',
        'Tiada mikrofon ditemui pada peranti ini. Sila sambungkan mikrofon atau pilih "Berlatih Kemudian".',
      ),
    };
  }

  if (
    lower.includes('no-speech') ||
    lower.includes('no speech')
  ) {
    return {
      reason: 'no_speech',
      message: tr(
        language,
        '未检测到你的声音。请对着麦克风清楚地说出回答后再停止，或选择“稍后再练”。',
        'No speech was detected. Please speak your answer into the microphone before stopping, or choose "Practise Later".',
        'Tiada pertuturan dikesan. Sila sebutkan jawapan anda ke mikrofon sebelum berhenti, atau pilih "Berlatih Kemudian".',
      ),
    };
  }

  if (
    lower.includes('audio-capture') ||
    lower.includes('notreadable') ||
    lower.includes('trackstart')
  ) {
    return {
      reason: 'capture_failed',
      message: tr(
        language,
        '无法启动麦克风，可能正被其他应用占用或未正确连接。请检查后再试，或选择“稍后再练”。',
        'Could not start the microphone. It may be used by another app or disconnected. Please check it and try again, or choose "Practise Later".',
        'Tidak dapat memulakan mikrofon. Ia mungkin digunakan oleh aplikasi lain atau terputus. Sila semak dan cuba lagi.',
      ),
    };
  }

  return {
    reason: 'capture_failed',
    message: tr(
      language,
      '麦克风访问失败。请检查设备与权限后再试，或选择“稍后再练”。',
      'Microphone access failed. Please check your microphone and browser permissions, or choose "Practise Later".',
      'Akses mikrofon gagal. Sila semak mikrofon dan kebenaran pelayar anda, atau pilih "Berlatih Kemudian".',
    ),
  };
}

export interface MinimalNavigatorForMic {
  mediaDevices?: {
    getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  };
  permissions?: {
    query?: (descriptor: { name: PermissionName }) => Promise<{ state: PermissionState }>;
  };
}

export async function checkMicrophoneAccess(
  language: Language,
  nav: MinimalNavigatorForMic | undefined = typeof navigator !== 'undefined' ? navigator : undefined,
): Promise<MicrophoneCheckResult> {
  if (!nav?.mediaDevices || typeof nav.mediaDevices.getUserMedia !== 'function') {
    return {
      ok: false,
      reason: 'unsupported',
      message: tr(
        language,
        '当前浏览器或连接环境不支持麦克风访问。你可以选择“稍后再练”。',
        'Microphone access is not available in this browser or connection. You can choose "Practise Later" to continue.',
        'Akses mikrofon tidak tersedia dalam pelayar ini. Anda boleh pilih "Berlatih Kemudian".',
      ),
    };
  }

  try {
    if (nav.permissions && typeof nav.permissions.query === 'function') {
      const status = await nav.permissions.query({ name: 'microphone' as PermissionName });
      if (status?.state === 'denied') {
        const classified = classifyMicrophoneError('NotAllowedError', language);
        return { ok: false, reason: classified.reason, message: classified.message };
      }
    }
  } catch {
    // Some browsers do not support querying 'microphone' permission name; proceed to getUserMedia.
  }

  try {
    const stream = await nav.mediaDevices.getUserMedia({ audio: true });
    const tracks = typeof stream?.getAudioTracks === 'function' ? stream.getAudioTracks() : [];
    const hasLiveTrack = tracks.some((track) => track.readyState !== 'ended');
    if (!hasLiveTrack) {
      tracks.forEach((track) => track.stop());
      const classified = classifyMicrophoneError('NotFoundError', language);
      return { ok: false, reason: classified.reason, message: classified.message };
    }
    return { ok: true, stream };
  } catch (err) {
    const classified = classifyMicrophoneError(err, language);
    return { ok: false, reason: classified.reason, message: classified.message };
  }
}
