import { useEffect, useState } from 'react';
import { Language } from '../types';
import {
  inspectAvailableVoices,
  isTtsSupported,
  ttsController,
  waitForVoices,
  type TtsPlaybackState,
  type TtsVoiceInfo,
} from './mixedTts';

export class AiServiceHttpError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status = 500, code?: string) {
    super(message);
    this.name = 'AiServiceHttpError';
    this.status = status;
    this.code = code;
  }
}

const RAW_API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return RAW_API_BASE_URL ? `${RAW_API_BASE_URL}${normalizedPath}` : normalizedPath;
}

export function isExternalApiConfigured(): boolean {
  return Boolean(RAW_API_BASE_URL);
}

export function isStaticHostMissingApi(response: Response, contentType: string): boolean {
  if (!RAW_API_BASE_URL && typeof window !== 'undefined' && window.location.hostname.endsWith('github.io')) {
    return response.status === 404 || response.status === 405 || contentType.includes('text/html');
  }
  return response.status === 405;
}

export function localizeAiErrorMessage(
  err: unknown,
  language: Language,
  fallbackMessage?: string,
): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const code = err instanceof AiServiceHttpError ? err.code : undefined;
  const status = err instanceof AiServiceHttpError ? err.status : undefined;
  const lower = raw.toLowerCase();

  if (
    code === 'AI_HIGH_DEMAND' ||
    status === 503 ||
    lower.includes('high demand') ||
    lower.includes('temporarily busy') ||
    lower.includes('unavailable')
  ) {
    if (language === 'zh') {
      return 'AI 服务当前访问量较高，请稍等几秒后重试。你输入的内容已保留。';
    }
    if (language === 'ms') {
      return 'Perkhidmatan AI sedang sibuk buat sementara waktu kerana permintaan tinggi. Sila tunggu beberapa saat dan cuba lagi.';
    }
    return 'AI service is temporarily busy due to high demand. Please wait a few seconds and try again.';
  }

  if (
    code === 'AI_QUOTA_REACHED' ||
    status === 429 ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    if (language === 'zh') {
      return '当前请求较频繁，请稍等几秒后再试。';
    }
    if (language === 'ms') {
      return 'Had permintaan sementara dicapai. Sila tunggu sebentar dan cuba lagi.';
    }
    return 'Request quota temporarily reached. Please wait a moment and try again.';
  }

  if (code === 'AI_TIMEOUT' || status === 504 || lower.includes('timed out')) {
    if (language === 'zh') {
      return 'AI 响应等待超时，请重试一次。';
    }
    if (language === 'ms') {
      return 'Respons AI mengambil masa terlalu lama. Sila cuba lagi.';
    }
    return 'AI response took too long and timed out. Please try again.';
  }

  if (code === 'AI_BACKEND_MISSING' || status === 405) {
    if (language === 'zh') {
      return '当前站点为静态页面，尚未连接 AI 后端服务。简历制作、清单和本地功能均可正常使用；如需 AI 功能，请部署后端并配置 VITE_API_BASE_URL。';
    }
    if (language === 'ms') {
      return 'Laman statik ini belum disambungkan ke pelayan AI. Pembina resume dan ciri tempatan berfungsi seperti biasa; tetapkan VITE_API_BASE_URL untuk ciri AI.';
    }
    return 'This static site is not connected to an AI backend yet. Resume Builder, checklists, and local features work normally; configure VITE_API_BASE_URL to enable AI features.';
  }

  if (code === 'AI_AUTH_ERROR' || status === 403) {
    if (language === 'zh') {
      return 'AI 服务密钥未配置或无效，请检查 GEMINI_API_KEY 设置。';
    }
    if (language === 'ms') {
      return 'Kunci API AI tiada atau tidak sah. Sila semak tetapan GEMINI_API_KEY.';
    }
    return 'API key missing or invalid. Please verify GEMINI_API_KEY in Settings > Secrets.';
  }

  if (raw.trim()) return raw;
  return (
    fallbackMessage ||
    (language === 'zh'
      ? '暂时无法连接 AI 服务，请稍后重试。'
      : language === 'ms'
        ? 'Tidak dapat menyambung ke perkhidmatan AI sekarang. Sila cuba lagi.'
        : 'Could not reach AI service. Please try again.')
  );
}

export async function postJsonWithAiRetry<T>(
  url: string,
  body: Record<string, unknown>,
  options?: { signal?: AbortSignal; fallbackError?: string },
): Promise<T> {
  const maxAttempts = 2;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const startedAt = Date.now();
    const response = await fetch(resolveApiUrl(url), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: options?.signal,
      body: JSON.stringify(body),
    });

    const contentType = response.headers.get('content-type') || '';
    if (isStaticHostMissingApi(response, contentType)) {
      throw new AiServiceHttpError(
        'This static site is not connected to an AI backend yet.',
        405,
        'AI_BACKEND_MISSING',
      );
    }

    const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (response.ok) {
      return payload as T;
    }

    const errMessage =
      typeof payload.error === 'string' && payload.error.trim()
        ? payload.error
        : options?.fallbackError || 'AI service request failed.';
    const errCode = typeof payload.code === 'string' ? payload.code : undefined;

    const isTransientStatus =
      response.status === 502 || response.status === 503 || response.status === 504;
    const elapsedMs = Date.now() - startedAt;

    // Only auto-retry once from the client if the response failed fast (<3s),
    // avoiding stacking another long wait when the server already completed its full retry cycle.
    if (attempt === 0 && isTransientStatus && elapsedMs < 3000 && !options?.signal?.aborted) {
      await new Promise<void>((resolve, reject) => {
        const onAbort = () => {
          clearTimeout(timer);
          reject(new DOMException('Aborted', 'AbortError'));
        };
        const timer = setTimeout(() => {
          options?.signal?.removeEventListener('abort', onAbort);
          resolve();
        }, 1200);
        options?.signal?.addEventListener('abort', onAbort, { once: true });
      });
      continue;
    }

    throw new AiServiceHttpError(errMessage, response.status, errCode);
  }

  throw new AiServiceHttpError(options?.fallbackError || 'AI service request failed.', 503, 'AI_HIGH_DEMAND');
}

export async function postSseJson<T>(
  url: string,
  body: Record<string, unknown>,
  onPartial?: (partial: Partial<T>) => void,
  options?: { idleTimeoutMs?: number; maxTimeoutMs?: number },
): Promise<T> {
  const idleTimeoutMs = options?.idleTimeoutMs ?? 45000;
  const maxTimeoutMs = options?.maxTimeoutMs ?? 80000;
  const controller = new AbortController();
  let timedOut = false;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;

  const resetIdle = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, idleTimeoutMs);
  };
  const maxTimer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, maxTimeoutMs);

  try {
    resetIdle();
    const response = await fetch(resolveApiUrl(url), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      signal: controller.signal,
      body: JSON.stringify(body),
    });

    const contentType = response.headers.get('content-type') || '';
    if (isStaticHostMissingApi(response, contentType)) {
      throw new AiServiceHttpError(
        'This static site is not connected to an AI backend yet.',
        405,
        'AI_BACKEND_MISSING',
      );
    }

    if (!response.ok) {
      const errData = (await response.json().catch(() => ({}))) as { error?: string; code?: string };
      throw new AiServiceHttpError(
        errData.error || 'AI service request failed.',
        response.status,
        errData.code,
      );
    }

    if (!contentType.includes('text/event-stream')) {
      return (await response.json()) as T;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('Streaming response unavailable.');
    }

    const decoder = new TextDecoder();
    let buffer = '';
    let finalResult: T | null = null;

    const handleEvents = (events: string[]) => {
      for (const evt of events) {
        const dataLines = evt.split('\n').filter((l) => l.startsWith('data: '));
        for (const line of dataLines) {
          let payload: {
            partial?: Partial<T>;
            done?: boolean;
            result?: T;
            error?: string;
            code?: string;
          };
          try {
            payload = JSON.parse(line.slice(6)) as typeof payload;
          } catch {
            continue;
          }
          if (payload.error) {
            throw new AiServiceHttpError(
              payload.error,
              payload.code === 'AI_HIGH_DEMAND' ? 503 : payload.code === 'AI_QUOTA_REACHED' ? 429 : 500,
              payload.code,
            );
          }
          if (payload.partial && onPartial) {
            onPartial(payload.partial);
          }
          if (payload.done && payload.result !== undefined) {
            finalResult = payload.result;
          }
        }
      }
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        if (buffer.trim()) {
          handleEvents(buffer.split('\n\n'));
        }
        break;
      }
      resetIdle();
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split('\n\n');
      buffer = events.pop() ?? '';
      handleEvents(events);
    }

    if (!finalResult) {
      throw new Error('Incomplete streaming response from AI service.');
    }
    return finalResult;
  } catch (err) {
    if (timedOut) {
      throw new AiServiceHttpError(
        'AI response took too long and timed out. Please try again.',
        504,
        'AI_TIMEOUT',
      );
    }
    throw err;
  } finally {
    if (idleTimer) clearTimeout(idleTimer);
    clearTimeout(maxTimer);
  }
}

export {
  inspectAvailableVoices,
  isTtsSupported,
  ttsController,
  waitForVoices,
  type TtsPlaybackState,
  type TtsVoiceInfo,
};

export function stopTts(): void {
  ttsController.stop(true);
}

export function pauseTts(): void {
  ttsController.pause();
}

export function resumeTts(): void {
  ttsController.resume();
}

export function replayTts(): void {
  void ttsController.replay();
}

export function retryTts(): void {
  void ttsController.retry();
}

export function speakTts(
  text: string,
  language: Language,
  callbacks?: { onStart?: () => void; onEnd?: () => void; key?: string },
): void {
  if (!isTtsSupported() || !text.trim()) return;
  const key = callbacks?.key ?? 'legacy';
  let startedNotified = false;
  const unsub = ttsController.subscribe((st) => {
    if (st.activeKey === key && st.status === 'playing' && !startedNotified) {
      startedNotified = true;
      callbacks?.onStart?.();
    } else if (st.activeKey !== key && st.status === 'idle') {
      callbacks?.onEnd?.();
      unsub();
    } else if (
      st.activeKey === key &&
      (st.status === 'completed' || st.status === 'error' || st.status === 'idle')
    ) {
      callbacks?.onEnd?.();
      unsub();
    }
  });
  void ttsController.play(text, { key, fallbackLang: language });
}

export function useTtsPlayback(controlKey?: string): TtsPlaybackState & {
  supported: boolean;
  isThisActive: boolean;
  isStarting: boolean;
  isPlaying: boolean;
  isPaused: boolean;
  isCompleted: boolean;
  hasError: boolean;
} {
  const [state, setState] = useState<TtsPlaybackState>(() => ttsController.getState());

  useEffect(() => {
    return ttsController.subscribe(setState);
  }, []);

  const isThisActive = controlKey ? state.activeKey === controlKey : state.activeKey !== null;
  const isStarting = isThisActive && state.status === 'starting';
  const isPlaying = isThisActive && state.status === 'playing';
  const isPaused = isThisActive && state.status === 'paused';
  const isCompleted = isThisActive && state.status === 'completed';
  const hasError = isThisActive && state.status === 'error';

  return {
    ...state,
    supported: isTtsSupported(),
    isThisActive,
    isStarting,
    isPlaying,
    isPaused,
    isCompleted,
    hasError,
  };
}

