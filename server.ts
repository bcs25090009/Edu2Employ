import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { type GenerateContentParameters, GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveServerPort(): number {
  const envPort = Number(process.env.PORT);
  if (Number.isInteger(envPort) && envPort > 0) return envPort;
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const cliPort = Number(process.argv[portFlagIdx + 1]);
    if (Number.isInteger(cliPort) && cliPort > 0) return cliPort;
  }
  const eqFlag = process.argv.find((arg) => arg.startsWith('--port='));
  if (eqFlag) {
    const cliPort = Number(eqFlag.slice('--port='.length));
    if (Number.isInteger(cliPort) && cliPort > 0) return cliPort;
  }
  return 3000;
}

const PORT = resolveServerPort();
const PRIMARY_MODEL_ID = 'gemini-4-hydrogen';
const FALLBACK_MODEL_ID = 'gemini-3.5-flash-lite';
const MAX_COACH_HISTORY_MESSAGES = 8;

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});

let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAiClient;
}

function extractReadableErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } | string; message?: string };
    if (typeof parsed?.error === 'object' && parsed.error?.message) {
      return extractReadableErrorMessage(new Error(parsed.error.message));
    }
    if (typeof parsed?.message === 'string') {
      return parsed.message;
    }
  } catch {
    // Not raw JSON
  }
  return raw;
}

function isTransientHighDemandError(error: unknown): boolean {
  const raw = (error instanceof Error ? error.message : String(error)).toLowerCase();
  if (
    raw.includes('client closed') ||
    raw.includes('aborted by client') ||
    raw.includes('client disconnected') ||
    raw.includes('api_key_invalid') ||
    raw.includes('permission_denied') ||
    raw.includes('not configured')
  ) {
    return false;
  }
  return (
    raw.includes('503') ||
    raw.includes('502') ||
    raw.includes('504') ||
    raw.includes('500') ||
    raw.includes('429') ||
    raw.includes('quota exceeded') ||
    raw.includes('rate limit') ||
    raw.includes('resource_exhausted') ||
    raw.includes('unavailable') ||
    raw.includes('high demand') ||
    raw.includes('overloaded') ||
    raw.includes('try again later') ||
    raw.includes('bad gateway') ||
    raw.includes('service unavailable') ||
    raw.includes('internal') ||
    raw.includes('fetch failed') ||
    raw.includes('econnreset') ||
    raw.includes('etimedout') ||
    raw.includes('socket hang up') ||
    raw.includes('stalled') ||
    raw.includes('empty structured response') ||
    raw.includes('timed out') ||
    raw.includes('timeout') ||
    raw.includes('abort')
  );
}

function isTimeoutError(error: unknown): boolean {
  const raw = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    raw.includes('timed out') ||
    raw.includes('timeout') ||
    raw.includes('stalled') ||
    raw.includes('abort')
  );
}

const BASE_RETRY_TIMINGS: Array<{ timeoutMs: number; delayBeforeMs: number }> = [
  { timeoutMs: 28000, delayBeforeMs: 0 },
  { timeoutMs: 22000, delayBeforeMs: 500 },
  { timeoutMs: 22000, delayBeforeMs: 1500 },
];

const MODEL_SOFT_COOLDOWN_MS = 20000;
const modelBusyUntil: Record<string, number> = {};

function recordModelBusy(model: string): void {
  modelBusyUntil[model] = Date.now() + MODEL_SOFT_COOLDOWN_MS;
}

function recordModelSuccess(model: string): void {
  delete modelBusyUntil[model];
}

function getAttemptSchedule(): Array<{ model: string; timeoutMs: number; delayBeforeMs: number }> {
  const now = Date.now();
  const primaryBusy = (modelBusyUntil[PRIMARY_MODEL_ID] ?? 0) > now;
  const fallbackBusy = (modelBusyUntil[FALLBACK_MODEL_ID] ?? 0) > now;
  const firstModel = primaryBusy && !fallbackBusy ? FALLBACK_MODEL_ID : PRIMARY_MODEL_ID;
  const secondModel = firstModel === PRIMARY_MODEL_ID ? FALLBACK_MODEL_ID : PRIMARY_MODEL_ID;

  return BASE_RETRY_TIMINGS.map((slot, idx) => ({
    model: idx % 2 === 0 ? firstModel : secondModel,
    timeoutMs: slot.timeoutMs,
    delayBeforeMs: slot.delayBeforeMs,
  }));
}

interface AiCacheEntry {
  expiresAt: number;
  value: unknown;
}
const aiResponseCache = new Map<string, AiCacheEntry>();
const aiInFlightRequests = new Map<string, Promise<unknown>>();
const MAX_AI_CACHE_ENTRIES = 120;

async function withCoalescedCache<T>(
  cacheKey: string,
  ttlMs: number,
  fn: () => Promise<T>,
): Promise<T> {
  const now = Date.now();
  const cached = aiResponseCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    aiResponseCache.delete(cacheKey);
    aiResponseCache.set(cacheKey, cached);
    return cached.value as T;
  }
  if (cached) {
    aiResponseCache.delete(cacheKey);
  }

  const existingInFlight = aiInFlightRequests.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight as Promise<T>;
  }

  const pending = (async () => {
    try {
      const value = await fn();
      if (aiResponseCache.size >= MAX_AI_CACHE_ENTRIES) {
        const oldestKey = aiResponseCache.keys().next().value;
        if (oldestKey !== undefined) {
          aiResponseCache.delete(oldestKey);
        }
      }
      aiResponseCache.set(cacheKey, { expiresAt: Date.now() + ttlMs, value });
      return value;
    } finally {
      aiInFlightRequests.delete(cacheKey);
    }
  })();

  aiInFlightRequests.set(cacheKey, pending);
  return pending;
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0 || signal?.aborted) return;
  const jitter = Math.floor(Math.random() * 350);
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms + jitter);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function withFastModelConfig(
  params: Omit<GenerateContentParameters, 'model'>,
  model: string,
  abortSignal?: AbortSignal,
): Omit<GenerateContentParameters, 'model'> {
  const baseConfig = {
    ...(params.config ?? {}),
    ...(abortSignal ? { abortSignal } : {}),
  };
  if (model === 'gemini-4-hydrogen') {
    return {
      ...params,
      config: {
        ...baseConfig,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
      },
    };
  }
  return {
    ...params,
    config: baseConfig,
  };
}

function createLinkedAbortController(parentSignal?: AbortSignal, timeoutMs = 24000) {
  const controller = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let activeTimeoutMs = timeoutMs;

  const onParentAbort = () => {
    controller.abort(parentSignal?.reason ?? new Error('Client disconnected'));
  };

  if (parentSignal) {
    if (parentSignal.aborted) {
      controller.abort(parentSignal.reason ?? new Error('Client disconnected'));
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  const resetTimer = (nextTimeoutMs = activeTimeoutMs) => {
    activeTimeoutMs = nextTimeoutMs;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new Error(`Gemini request timed out after ${activeTimeoutMs}ms`));
    }, activeTimeoutMs);
  };

  resetTimer(timeoutMs);

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    resetTimer,
    cleanup: () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      parentSignal?.removeEventListener('abort', onParentAbort);
    },
  };
}

async function generateWithRetryAndFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>,
  parentSignal?: AbortSignal,
) {
  const attempts = getAttemptSchedule();

  let lastError: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    if (parentSignal?.aborted) {
      throw new Error('Request aborted by client.');
    }
    if (attempt.delayBeforeMs > 0) {
      await sleepWithAbort(attempt.delayBeforeMs, parentSignal);
      if (parentSignal?.aborted) {
        throw new Error('Request aborted by client.');
      }
    }
    const linked = createLinkedAbortController(parentSignal, attempt.timeoutMs);
    try {
      const configured = withFastModelConfig(params, attempt.model, linked.signal);
      const response = await ai.models.generateContent({
        ...configured,
        model: attempt.model,
      });
      recordModelSuccess(attempt.model);
      return response;
    } catch (err) {
      lastError = linked.didTimeout()
        ? new Error(`Gemini request timed out on ${attempt.model} after ${attempt.timeoutMs}ms`)
        : err;
      const msg = extractReadableErrorMessage(lastError);
      const willRetry =
        i + 1 < attempts.length &&
        !parentSignal?.aborted &&
        isTransientHighDemandError(lastError);
      if (willRetry) {
        console.info(
          `[gemini] attempt ${i + 1}/${attempts.length} (${attempt.model}) retrying:`,
          msg,
        );
      } else {
        console.error(
          `[gemini] attempt ${i + 1}/${attempts.length} (${attempt.model}) failed:`,
          msg,
        );
      }
      if (isTransientHighDemandError(lastError)) {
        recordModelBusy(attempt.model);
      }
      if (!willRetry) {
        throw lastError;
      }
    } finally {
      linked.cleanup();
    }
  }
  throw lastError;
}

type MappedGeminiErrorCode =
  | 'AI_HIGH_DEMAND'
  | 'AI_QUOTA_REACHED'
  | 'AI_TIMEOUT'
  | 'AI_AUTH_ERROR'
  | 'AI_ERROR';

function mapGeminiError(error: unknown): {
  status: number;
  code: MappedGeminiErrorCode;
  message: string;
} {
  const cleanMessage = extractReadableErrorMessage(error);
  const lower = cleanMessage.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('not configured')) {
    return {
      status: 403,
      code: 'AI_AUTH_ERROR',
      message: 'API key missing or invalid. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (
    lower.includes('resource_exhausted') ||
    lower.includes('quota exceeded') ||
    lower.includes('rate limit') ||
    lower.includes('429')
  ) {
    return {
      status: 429,
      code: 'AI_QUOTA_REACHED',
      message: 'Request quota temporarily reached. Please wait a moment and try again.',
    };
  }
  if (isTimeoutError(error)) {
    return {
      status: 504,
      code: 'AI_TIMEOUT',
      message: 'AI response took too long and timed out. Please try again.',
    };
  }
  if (isTransientHighDemandError(error)) {
    return {
      status: 503,
      code: 'AI_HIGH_DEMAND',
      message: 'AI service is temporarily busy due to high demand. Please try again in a few seconds.',
    };
  }
  return {
    status: 500,
    code: 'AI_ERROR',
    message: cleanMessage || 'Unexpected AI service error.',
  };
}

function sendMappedError(res: Response, error: unknown): void {
  const mapped = mapGeminiError(error);
  if (!res.headersSent) {
    if (mapped.status === 503 || mapped.status === 429) {
      res.setHeader('Retry-After', '5');
    }
    res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
  } else if (!res.writableEnded) {
    res.write(`data: ${JSON.stringify({ error: mapped.message, code: mapped.code })}\n\n`);
    res.end();
  }
}

function truncateText(text: string, maxLen: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLen) return trimmed;
  return `${trimmed.slice(0, maxLen).trimEnd()}...`;
}

/**
 * Incrementally extracts top-level JSON fields from an in-flight JSON stream
 * so the frontend can display structured interview responses as they generate.
 */
function extractPartialJsonObject(raw: string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  let i = 0;
  const len = raw.length;

  const skipWs = () => {
    while (i < len && /\s/.test(raw[i])) i++;
  };

  const readJsonString = (): { value: string; complete: boolean } => {
    let out = '';
    if (raw[i] !== '"') return { value: out, complete: false };
    i++;
    while (i < len) {
      const ch = raw[i];
      if (ch === '"') {
        i++;
        return { value: out, complete: true };
      }
      if (ch === '\\') {
        if (i + 1 >= len) {
          return { value: out, complete: false };
        }
        const esc = raw[i + 1];
        if (esc === 'n') out += '\n';
        else if (esc === 'r') out += '\r';
        else if (esc === 't') out += '\t';
        else if (esc === '"' || esc === '\\' || esc === '/') out += esc;
        else if (esc === 'u') {
          if (i + 5 < len) {
            const hex = raw.slice(i + 2, i + 6);
            const code = parseInt(hex, 16);
            if (!Number.isNaN(code)) {
              out += String.fromCharCode(code);
              i += 6;
              continue;
            }
          }
          return { value: out, complete: false };
        } else {
          out += esc;
        }
        i += 2;
      } else {
        out += ch;
        i++;
      }
    }
    return { value: out, complete: false };
  };

  skipWs();
  if (i >= len || raw[i] !== '{') return result;
  i++;

  while (i < len) {
    skipWs();
    if (i >= len || raw[i] === '}') break;
    if (raw[i] === ',') {
      i++;
      continue;
    }
    if (raw[i] !== '"') break;

    const keyRes = readJsonString();
    if (!keyRes.complete) break;
    const key = keyRes.value;

    skipWs();
    if (i >= len || raw[i] !== ':') break;
    i++;
    skipWs();
    if (i >= len) break;

    const ch = raw[i];
    if (ch === '"') {
      const strRes = readJsonString();
      result[key] = strRes.value;
      if (!strRes.complete) break;
    } else if (ch === '[') {
      i++;
      const arr: string[] = [];
      let closed = false;
      while (i < len) {
        skipWs();
        if (i >= len) break;
        if (raw[i] === ']') {
          i++;
          closed = true;
          break;
        }
        if (raw[i] === ',') {
          i++;
          continue;
        }
        if (raw[i] === '"') {
          const itemRes = readJsonString();
          if (itemRes.value.length > 0 || itemRes.complete) {
            arr.push(itemRes.value);
          }
          if (!itemRes.complete) break;
        } else {
          break;
        }
      }
      result[key] = arr;
      if (!closed) break;
    } else if (ch === 't' || ch === 'f') {
      if (raw.startsWith('true', i)) {
        result[key] = true;
        i += 4;
      } else if (raw.startsWith('false', i)) {
        result[key] = false;
        i += 5;
      } else {
        break;
      }
    } else if (ch === '-' || (ch >= '0' && ch <= '9')) {
      const start = i;
      while (i < len && /[-0-9.eE+]/.test(raw[i])) i++;
      if (i < len && (raw[i] === ',' || raw[i] === '}' || /\s/.test(raw[i]))) {
        const num = Number(raw.slice(start, i));
        if (!Number.isNaN(num)) {
          result[key] = num;
        }
      } else {
        break;
      }
    } else {
      break;
    }
  }

  return result;
}

function initSseResponse(res: Response) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(': stream-open\n\n');
}

function safeParseJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return {};
  try {
    const parsed = JSON.parse(cleaned) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        const sliced = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as unknown;
        if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) {
          return sliced as Record<string, unknown>;
        }
      } catch {
        // Fall through to partial extractor
      }
    }
  }
  return extractPartialJsonObject(cleaned);
}

function assertNonEmptyFields(
  obj: Record<string, unknown>,
  requiredStrings: string[],
): Record<string, unknown> {
  for (const field of requiredStrings) {
    const val = obj[field];
    if (typeof val !== 'string' || !val.trim()) {
      throw new Error('Empty structured response received from AI model.');
    }
  }
  return obj;
}

async function streamStructuredJsonSse(
  res: Response,
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContentStream']>[0], 'model'>,
  extraFinalFields: Record<string, unknown> = {},
  transformResult?: (parsed: Record<string, unknown>) => Record<string, unknown>,
  diagLabel?: string,
  validateResult?: (result: Record<string, unknown>) => void,
) {
  const startedAt = Date.now();
  const clientAbort = new AbortController();
  const onResClose = () => {
    if (!res.writableEnded) {
      clientAbort.abort(new Error('Client closed SSE connection'));
    }
  };
  res.on('close', onResClose);

  initSseResponse(res);
  const keepAliveTimer = setInterval(() => {
    if (!res.writableEnded) {
      try {
        res.write(': keep-alive\n\n');
      } catch {
        // Ignore write error if stream closed
      }
    }
  }, 5000);

  const attempts = getAttemptSchedule();
  let modelUsed = attempts[0]?.model ?? PRIMARY_MODEL_ID;
  let attemptsMade = 0;

  try {
    let lastError: unknown;
    let parsedSuccess: Record<string, unknown> | null = null;

    for (let i = 0; i < attempts.length; i++) {
      const attempt = attempts[i];
      if (clientAbort.signal.aborted) {
        throw new Error('Request aborted by client.');
      }
      if (attempt.delayBeforeMs > 0) {
        await sleepWithAbort(attempt.delayBeforeMs, clientAbort.signal);
        if (clientAbort.signal.aborted) {
          throw new Error('Request aborted by client.');
        }
      }

      attemptsMade = i + 1;
      modelUsed = attempt.model;
      let rawJson = '';
      let lastSnapshot = '';
      let emittedAnyPartial = false;
      const attemptAbort = createLinkedAbortController(clientAbort.signal, attempt.timeoutMs);

      try {
        const configured = withFastModelConfig(params, attempt.model, attemptAbort.signal);
        const stream = await ai.models.generateContentStream({
          ...configured,
          model: attempt.model,
        });

        for await (const chunk of stream) {
          if (clientAbort.signal.aborted) {
            throw clientAbort.signal.reason instanceof Error
              ? clientAbort.signal.reason
              : new Error('Stream aborted');
          }
          attemptAbort.resetTimer(attempt.timeoutMs);
          const delta = chunk.text;
          if (!delta) continue;
          rawJson += delta;
          const partial = extractPartialJsonObject(rawJson);
          const snapshot = JSON.stringify(partial);
          if (snapshot !== '{}' && snapshot !== lastSnapshot) {
            lastSnapshot = snapshot;
            emittedAnyPartial = true;
            res.write(`data: ${JSON.stringify({ partial })}\n\n`);
          }
        }

        if (attemptAbort.didTimeout()) {
          throw new Error(`Gemini stream timed out on ${attempt.model} after ${attempt.timeoutMs}ms`);
        }

        const parsed = safeParseJsonObject(rawJson);
        if (!rawJson.trim() || Object.keys(parsed).length === 0) {
          throw new Error('Empty structured response received from AI model.');
        }

        recordModelSuccess(attempt.model);
        parsedSuccess = parsed;
        break;
      } catch (err) {
        lastError = attemptAbort.didTimeout()
          ? new Error(`Gemini stream timed out on ${attempt.model} after ${attempt.timeoutMs}ms`)
          : err;
        const msg = extractReadableErrorMessage(lastError);
        const willRetry =
          i + 1 < attempts.length &&
          !clientAbort.signal.aborted &&
          !emittedAnyPartial &&
          isTransientHighDemandError(lastError);
        if (willRetry) {
          console.info(
            `[gemini-stream] attempt ${i + 1}/${attempts.length} (${attempt.model}) retrying:`,
            msg,
          );
        } else {
          console.error(
            `[gemini-stream] attempt ${i + 1}/${attempts.length} (${attempt.model}) failed:`,
            msg,
          );
        }
        if (isTransientHighDemandError(lastError)) {
          recordModelBusy(attempt.model);
        }
        if (!willRetry) {
          throw lastError;
        }
      } finally {
        attemptAbort.cleanup();
      }
    }

    if (!parsedSuccess) {
      throw lastError ?? new Error('AI service failed to return a response.');
    }

    const merged = { ...parsedSuccess, ...extraFinalFields };
    let finalResult: Record<string, unknown>;
    try {
      finalResult = transformResult ? transformResult(merged) : merged;
    } catch {
      finalResult = merged;
    }
    validateResult?.(finalResult);
    if (diagLabel) {
      console.info(
        `[${diagLabel}] status=200 model=${modelUsed} attempts=${attemptsMade} durationMs=${Date.now() - startedAt}`,
      );
    }
    res.write(`data: ${JSON.stringify({ done: true, result: finalResult })}\n\n`);
    res.end();
  } catch (err) {
    if (diagLabel) {
      const mapped = mapGeminiError(err);
      console.error(
        `[${diagLabel}] status=${mapped.status} model=${modelUsed} attempts=${attemptsMade || 1} durationMs=${Date.now() - startedAt} error="${mapped.message}"`,
      );
    }
    throw err;
  } finally {
    clearInterval(keepAliveTimer);
    res.off('close', onResClose);
  }
}

function resolvePromptLanguage(
  language: unknown,
  englishLabel = 'English',
  keepItEnglish = false,
): string {
  if (language === 'zh') {
    return keepItEnglish ? 'Simplified Chinese (keep standard IT terms in English)' : 'Simplified Chinese';
  }
  if (language === 'ms') {
    return keepItEnglish
      ? 'Bahasa Melayu (clear standard Malay; keep standard IT technical terms like QA, SQL, Git, API, CI/CD in English)'
      : 'Bahasa Melayu (clear, natural, polite standard Malay)';
  }
  return englishLabel;
}

interface SanitizedJobPrepContext {
  jobTitle: string;
  companyName?: string;
  isGeneralGuidance?: boolean;
  jobResponsibilities: string[];
  requiredTechnicalSkills: string[];
  requiredSoftSkills: string[];
  toolsAndTechnologies: string[];
  employerExpectations: string[];
  likelyInterviewTopics: string[];
  qualifications: string[];
  remainingPlanSteps: string[];
}

const JD_EMPTY_MARKER_RE =
  /^(?:not specified|none specified|n\/a|none|unknown|not mentioned|未说明|未提及|无|未提供|tidak dinyatakan|tiada)$/i;

function sanitizeStringArray(raw: unknown, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = truncateText(item, maxItemLen);
    if (!clean || JD_EMPTY_MARKER_RE.test(clean)) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

function sanitizeJobPrepContext(raw: unknown): SanitizedJobPrepContext | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const jobTitle =
    typeof obj.jobTitle === 'string' && obj.jobTitle.trim()
      ? truncateText(obj.jobTitle.trim(), 120)
      : '';
  if (!jobTitle) return null;

  const companyName =
    typeof obj.companyName === 'string' && obj.companyName.trim()
      ? truncateText(obj.companyName.trim(), 100)
      : undefined;

  return {
    jobTitle,
    companyName,
    isGeneralGuidance: Boolean(obj.isGeneralGuidance),
    jobResponsibilities: sanitizeStringArray(obj.jobResponsibilities, 5, 160),
    requiredTechnicalSkills: sanitizeStringArray(obj.requiredTechnicalSkills, 6, 80),
    requiredSoftSkills: sanitizeStringArray(obj.requiredSoftSkills, 5, 80),
    toolsAndTechnologies: sanitizeStringArray(obj.toolsAndTechnologies, 6, 80),
    employerExpectations: sanitizeStringArray(obj.employerExpectations, 5, 160),
    likelyInterviewTopics: sanitizeStringArray(obj.likelyInterviewTopics, 5, 160),
    qualifications: sanitizeStringArray(obj.qualifications, 4, 140),
    remainingPlanSteps: sanitizeStringArray(obj.remainingPlanSteps, 4, 140),
  };
}

function formatCompactJobPrepBlock(ctx: SanitizedJobPrepContext): string {
  const lines: string[] = [
    `Target Job Title: ${ctx.jobTitle}${ctx.companyName ? ` (Company: ${ctx.companyName})` : ''}${ctx.isGeneralGuidance ? ' [General Guidance — no specific company JD provided]' : ''}`,
  ];
  if (ctx.requiredTechnicalSkills.length > 0) {
    lines.push(`Required Skills: ${ctx.requiredTechnicalSkills.join(', ')}`);
  }
  if (ctx.toolsAndTechnologies.length > 0) {
    lines.push(`Tools & Technologies: ${ctx.toolsAndTechnologies.join(', ')}`);
  }
  if (ctx.jobResponsibilities.length > 0) {
    lines.push(`Key Responsibilities: ${ctx.jobResponsibilities.join('; ')}`);
  }
  if (ctx.requiredSoftSkills.length > 0) {
    lines.push(`Soft Skills: ${ctx.requiredSoftSkills.join(', ')}`);
  }
  if (ctx.employerExpectations.length > 0) {
    lines.push(`Employer Expectations: ${ctx.employerExpectations.join('; ')}`);
  }
  if (ctx.likelyInterviewTopics.length > 0) {
    lines.push(`Likely Interview Topics: ${ctx.likelyInterviewTopics.join('; ')}`);
  }
  if (ctx.qualifications.length > 0) {
    lines.push(`Qualifications: ${ctx.qualifications.join('; ')}`);
  }
  if (ctx.remainingPlanSteps.length > 0) {
    lines.push(`Pending Prep Plan Steps: ${ctx.remainingPlanSteps.join('; ')}`);
  }
  return lines.join('\n');
}

type InterviewDifficultyLevel = 'beginner' | 'intermediate' | 'advanced';

function normalizeInterviewDifficulty(raw: unknown): InterviewDifficultyLevel {
  if (raw === 'beginner' || raw === 'intermediate' || raw === 'advanced') {
    return raw;
  }
  return 'beginner';
}

function getDifficultyInstruction(difficulty: InterviewDifficultyLevel): string {
  if (difficulty === 'beginner') {
    return 'Difficulty: BEGINNER (entry-level). Ask foundational, everyday job-readiness questions suitable for new applicants with limited prior work experience.';
  }
  if (difficulty === 'intermediate') {
    return 'Difficulty: INTERMEDIATE. Ask practical questions that invite a brief example, explanation of how they work, or handling common real shifts/tasks.';
  }
  return 'Difficulty: ADVANCED. Ask realistic, higher-responsibility job scenarios (e.g., handling competing priorities, tricky customer/client problems, or deeper role expertise) while still keeping the wording clear and direct.';
}

function getIndustryEvaluationCriteria(
  roleLabel: string,
  industryLabel: string,
  category?: string,
  targetJob?: SanitizedJobPrepContext | null,
): string {
  const combined = `${industryLabel} ${roleLabel}`.toLowerCase();
  const isTech =
    combined.includes('it') ||
    /\b(software|developer|programmer|engineer|qa|tester|data analyst|cyber|support|devops|python|sql)\b/.test(
      combined,
    );
  const isHospitalityOrService =
    /(retail|sales|store|barista|food|beverage|service crew|hospitality|hotel|receptionist|customer service)/.test(
      combined,
    );
  const isAdmin = /(admin|administration|clerk|data entry|office|coordinator|marketing)/.test(
    combined,
  );

  if (targetJob) {
    return `Evaluate strictly against the Target Job ("${targetJob.jobTitle}") skills, tools, and responsibilities. Check technical accuracy if technical, or practical customer/admin/role execution if non-technical.`;
  }
  if (isTech && (category === 'technical' || category === 'debugging' || !isHospitalityOrService)) {
    return `For "${roleLabel}", evaluate technical understanding, accurate reasoning, and clear step-by-step problem solving appropriate to this level.`;
  }
  if (isHospitalityOrService) {
    return `For "${roleLabel}" (${industryLabel || 'Customer-facing service'}), evaluate customer care, politeness, order/task accuracy, teamwork, and calm practical problem solving—do NOT expect coding or IT jargon.`;
  }
  if (isAdmin) {
    return `For "${roleLabel}" (${industryLabel || 'Administration'}), evaluate organization, attention to detail, clear communication, reliability, and following procedures—do NOT expect software engineering jargon.`;
  }
  return `Evaluate accuracy, practical job understanding, reliability, and clear problem-solving tailored specifically to "${roleLabel}" (${industryLabel || 'General'}).`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (allowedOrigins.length > 0) {
    app.use('/api', (req: Request, res: Response, next) => {
      const origin = typeof req.headers.origin === 'string' ? req.headers.origin.replace(/\/+$/, '') : '';
      if (origin && (allowedOrigins.includes('*') || allowedOrigins.includes(origin))) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Accept');
      }
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
      next();
    });
  }

  const jsonStandard = express.json({ limit: '2mb' });
  const jsonUpload = express.json({ limit: '8mb' });
  app.use((req: Request, res: Response, next) => {
    const parser = req.path === '/api/job-prep/extract' ? jsonUpload : jsonStandard;
    parser(req, res, (err) => {
      if (err) {
        if (req.path.startsWith('/api/')) {
          res.status(400).json({ error: 'Invalid JSON request body.' });
          return;
        }
        next(err);
        return;
      }
      if (req.path.startsWith('/api/') && req.method !== 'GET' && req.method !== 'HEAD') {
        if (req.body === undefined || req.body === null) {
          req.body = {};
        } else if (typeof req.body !== 'object' || Array.isArray(req.body)) {
          res.status(400).json({ error: 'Request body must be a JSON object.' });
          return;
        }
      }
      next();
    });
  });

  app.get(['/api/health', '/healthz'], (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, service: 'Edu2Employ' });
  });

  // 1. Resume Builder AI Assistance (Multi-Industry & Job Prep Integrated)
  app.post('/api/resume/assist', async (req: Request, res: Response) => {
    try {
      const {
        mode,
        targetRole,
        targetJobTitle,
        industry,
        inputText,
        resumeContext,
        jobPrepContext,
        language,
        simpleLanguage,
      } = req.body as {
        mode:
          | 'polish_bullets'
          | 'generate_summary'
          | 'ats_audit'
          | 'strengths_translate'
          | 'job_suggestions';
        targetRole?: string;
        targetJobTitle?: string;
        industry?: string;
        inputText?: string;
        resumeContext?: Record<string, unknown>;
        jobPrepContext?: unknown;
        language: 'zh' | 'en' | 'ms';
        simpleLanguage?: boolean;
      };

      const rawJobTitle = String(targetJobTitle || targetRole || '').trim();
      if (!mode || !rawJobTitle) {
        res.status(400).json({
          error: 'Please select or enter your target job title before asking for resume help.',
        });
        return;
      }

      const cleanJobTitle = truncateText(rawJobTitle, 120);
      const cleanIndustry = typeof industry === 'string' ? truncateText(industry.trim(), 80) : '';
      const targetJob = sanitizeJobPrepContext(jobPrepContext);
      const effectiveTitle = targetJob?.jobTitle || cleanJobTitle;
      const combinedRoleSignal = `${cleanIndustry} ${effectiveTitle} ${
        targetJob ? targetJob.toolsAndTechnologies.join(' ') : ''
      }`.toLowerCase();
      const isItRole =
        cleanIndustry === 'it' ||
        /\b(software|developer|programmer|qa|tester|test automation|data analyst|cyber|it support|devops|frontend|backend|full[- ]?stack|python|javascript|typescript|sql|web dev)\b/.test(
          combinedRoleSignal,
        );

      const ai = getAiClient();
      const explanationLang = resolvePromptLanguage(language, 'English', false);
      const simpleRule = simpleLanguage
        ? 'Use very simple, short sentences in headline and rationaleNotes.'
        : '';
      const industryGuardrail = isItRole
        ? 'Tailor suggestions accurately for this IT/technical role using realistic tools from the user profile or job requirements.'
        : `IMPORTANT DOMAIN RULE: "${effectiveTitle}" (${cleanIndustry || 'non-IT role'}) is NOT an IT/software engineering job. NEVER suggest coding, programming languages (Python/JavaScript/SQL/Git), software debugging, DevOps, cloud platforms, or IT jargon unless explicitly stated in the Target Job Profile or user notes.`;

      const jobPrepBlock = targetJob
        ? `\nSaved Personalized Job Preparation Profile (single source of JD requirements — DO NOT invent unsupported requirements):\n${formatCompactJobPrepBlock(targetJob)}`
        : '\nNo specific company job description uploaded. Base suggestions strictly on this general role title and industry.';

      const systemInstruction = `Accessible, literal Multi-Industry Resume Coach for autistic and neurodivergent job seekers.
Target Job: "${effectiveTitle}"${cleanIndustry ? ` (Industry: ${cleanIndustry})` : ''}.
${industryGuardrail}
CRITICAL SAFETY RULE: Never invent degrees, certifications, past employers, achievements, or metrics that the user did not provide (use clear bracketed placeholders like [X%] or [Example: during a weekend shift / school activity] when illustrating how to fill details, and support applicants with limited experience by highlighting schoolwork, volunteering, training, or transferable habits).
${simpleRule}
Language rule: "suggestions", "keywords", and "recommendedSkills" MUST be English only (no Chinese or Malay). Write "headline" and "rationaleNotes" in ${explanationLang}.`;

      let prompt = '';
      if (mode === 'polish_bullets') {
        prompt = `Target Job: ${effectiveTitle}${jobPrepBlock}
User Notes: ${truncateText(inputText || '', 1200)}
Rewrite into 3-4 clear, concise English resume bullet points using practical action verbs appropriate to "${effectiveTitle}" without inventing experience, plus 3 brief tips and 5 relevant resume keywords.`;
      } else if (mode === 'generate_summary') {
        prompt = `Target Job: ${effectiveTitle}${jobPrepBlock}
Profile: ${truncateText(JSON.stringify(resumeContext || {}), 1800)}
Write 1 polished 2-3 sentence English Professional Summary tailored to "${effectiveTitle}" grounded strictly in the provided facts (or a gentle entry-level starter template if details are sparse), plus 3 brief tailoring tips and 5 keywords.`;
      } else if (mode === 'strengths_translate') {
        prompt = `Target Job: ${effectiveTitle}${jobPrepBlock}
Work habits / strengths: ${truncateText(inputText || '', 1200)}
Translate into 3-4 practical English resume bullet points suited to "${effectiveTitle}" without fabricating credentials, plus 3 tips and 5 keywords.`;
      } else if (mode === 'job_suggestions') {
        prompt = `Target Job: ${effectiveTitle}${jobPrepBlock}
Current Draft: ${truncateText(JSON.stringify(resumeContext || {}), 1400)}
Provide role-tailored resume building suggestions for "${effectiveTitle}":
- suggestions: 3 editable sample resume bullet points/templates realistic for "${effectiveTitle}" (use [Example: ...] placeholders where user needs to swap their own details).
- recommendedSkills: 6-10 honest, job-relevant skills/tools matching "${effectiveTitle}"${targetJob ? ' and the Job Preparation profile' : ''} (ONLY for "${effectiveTitle}" — zero IT skills if non-IT).
- keywords: 6-8 resume keywords employers look for in "${effectiveTitle}".
- rationaleNotes: 3 short tips explaining how to use these on the resume.`;
      } else {
        prompt = `Target Job: ${effectiveTitle}${jobPrepBlock}
Resume Draft: ${truncateText(JSON.stringify(resumeContext || {}), 2000)}
Provide a calm, honest resume check for "${effectiveTitle}": highlight what works well, list 3-4 missing relevant keywords or clarity gaps in rationaleNotes, and provide 2 ready-to-use English bullet suggestions.`;
      }

      const resumeCacheKey = `resume:${JSON.stringify({
        mode,
        effectiveTitle,
        cleanIndustry,
        inputText: inputText || '',
        resumeContext: resumeContext || {},
        jobPrepContext: targetJob || null,
        language,
        simpleLanguage: Boolean(simpleLanguage),
      })}`;

      const parsed = await withCoalescedCache(resumeCacheKey, 5 * 60_000, async () => {
        const response = await generateWithRetryAndFallback(ai, {
          contents: prompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                headline: {
                  type: Type.STRING,
                  description: 'Short summary title.',
                },
                suggestions: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'English resume bullets or summary.',
                },
                rationaleNotes: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Concise practical tips or audit notes.',
                },
                keywords: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Relevant English resume keywords.',
                },
                recommendedSkills: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Optional list of role-appropriate English skills.',
                },
              },
              required: ['headline', 'suggestions', 'rationaleNotes', 'keywords'],
            },
          },
        });

        const obj = safeParseJsonObject(response.text ?? '{}');
        if (Object.keys(obj).length === 0) {
          throw new Error('Empty structured response received from AI model.');
        }
        return obj;
      });

      res.json(parsed);
    } catch (error) {
      sendMappedError(res, error);
    }
  });

  // 2. Interview Lab — Generate Predictable Random Structured Question (SSE Streaming + JSON fallback)
  app.post('/api/interview/question', async (req: Request, res: Response) => {
    try {
      const {
        role,
        industry,
        roleFocusAreas,
        difficulty,
        category,
        domainFocus,
        language,
        previousQuestions,
        roundNumber,
        totalRounds,
        simpleLanguage,
        jobPrepContext,
      } = req.body as {
        role: string;
        industry?: string;
        roleFocusAreas?: string;
        difficulty?: string;
        category: 'random' | 'technical' | 'debugging' | 'behavioral' | 'workplace';
        domainFocus?: string;
        language: 'zh' | 'en' | 'ms';
        previousQuestions?: string[];
        roundNumber?: number;
        totalRounds?: number;
        simpleLanguage?: boolean;
        jobPrepContext?: unknown;
      };

      const targetJob = sanitizeJobPrepContext(jobPrepContext);
      const resolvedDifficulty = normalizeInterviewDifficulty(difficulty);
      const difficultyGuide = getDifficultyInstruction(resolvedDifficulty);
      const cleanRole = truncateText(String(role || 'Job Candidate').trim(), 120) || 'Job Candidate';
      const cleanIndustry = typeof industry === 'string' ? truncateText(industry.trim(), 80) : '';
      const cleanFocusAreas =
        typeof roleFocusAreas === 'string' && roleFocusAreas.trim()
          ? truncateText(roleFocusAreas.trim(), 320)
          : '';

      const pool: Array<'technical' | 'debugging' | 'behavioral' | 'workplace'> = [
        'technical',
        'debugging',
        'behavioral',
        'workplace',
      ];
      const resolvedCategory =
        category === 'random' || !pool.includes(category as 'technical')
          ? pool[Math.floor(Math.random() * pool.length)]
          : (category as 'technical' | 'debugging' | 'behavioral' | 'workplace');

      const ai = getAiClient();
      const outputLang = resolvePromptLanguage(language, 'Simple English', true);
      const randomAngle = Math.floor(Math.random() * 10000);
      const compactPrev = Array.isArray(previousQuestions)
        ? previousQuestions.slice(-6).map((q) => truncateText(String(q), 90))
        : [];
      const roundContext =
        roundNumber && totalRounds
          ? `Round ${roundNumber}/${totalRounds}: ${
              roundNumber === 1
                ? 'clear starter question.'
                : roundNumber === totalRounds
                  ? 'practical teamwork or priority scenario.'
                  : 'practical role-relevant scenario.'
            }`
          : '';
      const domainHint =
        !targetJob && domainFocus && domainFocus !== 'auto'
          ? ` | Topic Focus: ${domainFocus}`
          : '';
      const simpleNote = simpleLanguage
        ? 'Extra-simple wording requested: keep every sentence under 12 words.'
        : '';

      const personalizedPromptSection = targetJob
        ? `\nPERSONALIZED TARGET JOB PROFILE (USE ONLY THIS JOB CONTEXT):\n${formatCompactJobPrepBlock(targetJob)}`
        : '';

      const personalizedSystemRules = targetJob
        ? `
PERSONALIZED TARGET JOB MODE (CRITICAL):
- The candidate uploaded/analyzed a specific target job ("${targetJob.jobTitle}").
- Base the question STRICTLY on the skills, tools, responsibilities, soft skills, and expectations in the Target Job Profile.
- NEVER mix unrelated technical or IT topics that are absent from the Target Job Profile.
- Category guidance for this job:
  * technical = test one core role skill, duty, or tool named in the Target Job Profile.
  * debugging = practical problem-solving question realistic for this job's duties.
  * behavioral = behavioural (STAR) question aligned with this job's soft skills or expectations.
  * workplace = job-specific scenario matching this job's daily responsibilities or employer expectations.`
        : `
MULTI-INDUSTRY ROLE MODE (CRITICAL):
- Selected Job Title: "${cleanRole}"${cleanIndustry ? ` (Industry: ${cleanIndustry})` : ''}.
${cleanFocusAreas ? `- Core responsibilities & skills for this role: ${cleanFocusAreas}.` : ''}
- Ask a realistic question strictly matching THIS job's real daily work. NEVER assume programming/coding/IT skills unless this selected job is actually an IT/software/data/technical role!
- Category guidance adapted to "${cleanRole}":
  * technical = core role knowledge, daily tools, procedures, or product/craft skills for "${cleanRole}".
  * debugging = practical problem-solving or handling a tricky shift/task/customer/technical issue for "${cleanRole}".
  * behavioral = behavioural (STAR) or past-experience/habit question relevant to "${cleanRole}".
  * workplace = realistic daily scenario, teamwork, or supervisor/customer interaction for "${cleanRole}".`;

      const effectiveRoleLabel = targetJob ? targetJob.jobTitle : cleanRole;

      const params: Omit<Parameters<GoogleGenAI['models']['generateContentStream']>[0], 'model'> = {
        contents: `Role: ${effectiveRoleLabel}${cleanIndustry && !targetJob ? ` | Industry: ${cleanIndustry}` : ''} | Difficulty: ${resolvedDifficulty} | Category: ${resolvedCategory}${domainHint} | Seed: ${randomAngle} | Lang: ${outputLang}
${roundContext}${personalizedPromptSection}
Do not repeat these questions: ${JSON.stringify(compactPrev)}`,
        config: {
          systemInstruction: `Autism-friendly interviewer supporting candidates across all industries (IT, Retail, Food & Beverage, Hospitality, Administration, Customer Service, Marketing, and custom roles). ${difficultyGuide} ${simpleNote}${personalizedSystemRules}
Language & clarity rules:
- Use simple, common words and short, direct sentences (1-2 sentences max for the question).
- Avoid complicated multi-clause sentences and unnecessary jargon.
- Keep real role-appropriate terms when helpful for this specific job.
- Keep the question realistic and relevant to the selected role (not overly trivial).
Fields:
- question: 1 short, direct interview question (1-2 sentences).
- literalMeaning: 1-2 short sentences on what the interviewer wants to know.
- structureSteps: 3 brief, plain answer steps.
- keyConcepts: 3-4 concise skills or concepts relevant to THIS job.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              question: {
                type: Type.STRING,
                description: 'Short, direct 1-2 sentence interview question in plain words.',
              },
              literalMeaning: {
                type: Type.STRING,
                description: '1-2 short sentences explaining what the interviewer wants to know.',
              },
              structureSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 short ordered answer steps.',
              },
              keyConcepts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3-4 concise job-relevant concepts or skills.',
              },
            },
            required: ['question', 'literalMeaning', 'structureSteps', 'keyConcepts'],
          },
        },
      };

      if (req.headers.accept?.includes('text/event-stream')) {
        await streamStructuredJsonSse(
          res,
          ai,
          params,
          { resolvedCategory },
          undefined,
          'interview/question',
          (result) => assertNonEmptyFields(result, ['question']),
        );
      } else {
        const response = await generateWithRetryAndFallback(ai, params);
        const parsed = safeParseJsonObject(response.text ?? '{}');
        assertNonEmptyFields(parsed, ['question']);
        res.json({ ...parsed, resolvedCategory });
      }
    } catch (error) {
      sendMappedError(res, error);
    }
  });

  // 2b. Interview Lab — AI Question Simplifier (On-Demand Only)
  app.post('/api/interview/simplify', async (req: Request, res: Response) => {
    try {
      const { question, role, industry, language } = req.body as {
        question: string;
        role?: string;
        industry?: string;
        language?: 'zh' | 'en' | 'ms';
      };

      if (!question || !question.trim()) {
        res.status(400).json({ error: 'Question text is required to simplify.' });
        return;
      }

      const ai = getAiClient();
      const outputLang = resolvePromptLanguage(language, 'Simple English', true);

      const simplifyCacheKey = `simplify:${JSON.stringify({
        question: question.trim(),
        role: role || '',
        industry: industry || '',
        language: language || 'en',
      })}`;

      const result = await withCoalescedCache(simplifyCacheKey, 10 * 60_000, async () => {
        const response = await generateWithRetryAndFallback(ai, {
          contents: `Role: ${role || 'Job Candidate'}${industry ? ` | Industry: ${industry}` : ''} | Lang: ${outputLang}
Original Question: ${truncateText(question, 400)}`,
          config: {
            systemInstruction: `Autism-friendly interview coach. Rewrite the given interview question in simpler, clearer language while keeping its exact meaning and any important job-specific terms.
Do NOT create a different interview question. Use short sentences.
Return:
- easierQuestion: the original question rewritten in 1-2 short, plain sentences.
- wantsToKnow: 1-2 short sentences explaining what the interviewer wants to know.
- guidingPoints: 2-3 short guiding points (each under 12 words) to help the candidate answer.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                easierQuestion: { type: Type.STRING },
                wantsToKnow: { type: Type.STRING },
                guidingPoints: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['easierQuestion', 'wantsToKnow', 'guidingPoints'],
            },
          },
        });

        const parsed = safeParseJsonObject(response.text ?? '{}') as {
          easierQuestion?: string;
          wantsToKnow?: string;
          guidingPoints?: string[];
        };

        return {
          easierQuestion: (parsed.easierQuestion || '').trim() || question,
          wantsToKnow: (parsed.wantsToKnow || '').trim(),
          guidingPoints: Array.isArray(parsed.guidingPoints) ? parsed.guidingPoints.slice(0, 3) : [],
        };
      });

      res.json(result);
    } catch (error) {
      sendMappedError(res, error);
    }
  });

  // 2d. Interview Lab — Speaking Practice AI Suggested Sample Answer
  app.post('/api/interview/suggested-answer', async (req: Request, res: Response) => {
    try {
      const { role, industry, difficulty, category, question, language, simpleLanguage, jobPrepContext } =
        req.body as {
          role?: string;
          industry?: string;
          difficulty?: string;
          category?: string;
          question: string;
          language: 'zh' | 'en' | 'ms';
          simpleLanguage?: boolean;
          jobPrepContext?: unknown;
        };

      if (!question || !question.trim()) {
        res.status(400).json({ error: 'Interview question text is required to suggest an answer.' });
        return;
      }

      const targetJob = sanitizeJobPrepContext(jobPrepContext);
      const resolvedDifficulty = normalizeInterviewDifficulty(difficulty);
      const cleanRole = truncateText(String(role || 'Job Candidate').trim(), 120) || 'Job Candidate';
      const cleanIndustry = typeof industry === 'string' ? truncateText(industry.trim(), 80) : '';
      const effectiveRole = targetJob ? targetJob.jobTitle : cleanRole;
      const ai = getAiClient();
      const outputLang = resolvePromptLanguage(language, 'Simple English', true);
      const simpleNote = simpleLanguage
        ? 'Extra-simple wording: keep sentences short (under 14 words each).'
        : '';
      const jobBlock = targetJob ? `\n${formatCompactJobPrepBlock(targetJob)}` : '';

      const response = await generateWithRetryAndFallback(ai, {
        contents: `Target Job: ${effectiveRole}${cleanIndustry && !targetJob ? ` | Industry: ${cleanIndustry}` : ''} | Difficulty: ${resolvedDifficulty} | Category: ${category || 'general'} | Lang: ${outputLang}${jobBlock}
Interview Question: ${truncateText(question, 350)}`,
        config: {
          systemInstruction: `Supportive, autism-friendly interview speaking coach.
Write 1 short, natural spoken sample answer in ${outputLang} so the candidate can practise reading it aloud for "${effectiveRole}".
CRITICAL RULES:
- Keep it short and easy to say aloud (2-4 clear sentences, natural spoken rhythm, no stiff corporate jargon).
- Match ${resolvedDifficulty} level expectations and stay strictly relevant to "${effectiveRole}"${targetJob ? ' and the provided Target Job requirements' : ''}.
- Do NOT invent fake past employers, degrees, certifications, or achievements as if the candidate actually did them. Whenever a personal situation or example is needed, use a clear bracketed placeholder/labelled example like "[Example: at my school club / weekend shift]" so the user knows they can replace it with their own example.
- NEVER include unrelated IT/coding terminology for non-IT roles. ${simpleNote}`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedAnswer: {
                type: Type.STRING,
                description: 'Short, natural 2-4 sentence spoken sample answer in plain words.',
              },
            },
            required: ['suggestedAnswer'],
          },
        },
      });

      const parsed = safeParseJsonObject(response.text ?? '{}') as { suggestedAnswer?: string };
      const cleanAnswer = (parsed.suggestedAnswer || '').trim();
      if (!cleanAnswer) {
        throw new Error('Could not generate a suggested answer.');
      }

      res.json({ suggestedAnswer: cleanAnswer });
    } catch (error) {
      sendMappedError(res, error);
    }
  });

  // 2c. Interview Lab — Simple-Language Follow-Up Question (SSE Streaming + JSON fallback)
  app.post('/api/interview/followup', async (req: Request, res: Response) => {
    try {
      const {
        role,
        industry,
        difficulty,
        question,
        answer,
        category,
        previousQuestions,
        language,
        simpleLanguage,
        jobPrepContext,
      } = req.body as {
        role: string;
        industry?: string;
        difficulty?: string;
        question: string;
        answer: string;
        category?: 'technical' | 'debugging' | 'behavioral' | 'workplace';
        previousQuestions?: string[];
        language: 'zh' | 'en' | 'ms';
        simpleLanguage?: boolean;
        jobPrepContext?: unknown;
      };

      if (!question || !answer?.trim()) {
        res.status(400).json({ error: 'Previous question and answer are required for a follow-up.' });
        return;
      }

      const resolvedCategory =
        category && ['technical', 'debugging', 'behavioral', 'workplace'].includes(category)
          ? category
          : 'technical';
      const targetJob = sanitizeJobPrepContext(jobPrepContext);
      const resolvedDifficulty = normalizeInterviewDifficulty(difficulty);
      const cleanRole = truncateText(String(role || 'Job Candidate').trim(), 120) || 'Job Candidate';
      const cleanIndustry = typeof industry === 'string' ? truncateText(industry.trim(), 80) : '';
      const ai = getAiClient();
      const outputLang = resolvePromptLanguage(language, 'Simple English', true);
      const compactPrev = Array.isArray(previousQuestions)
        ? previousQuestions.slice(-6).map((q) => truncateText(String(q), 90))
        : [];
      const simpleNote = simpleLanguage
        ? 'Extra-simple wording requested: keep every sentence under 12 words.'
        : '';
      const jobFollowUpNote = targetJob
        ? `\nTarget Job Context:\n${formatCompactJobPrepBlock(targetJob)}\nKeep the follow-up relevant to this target job.`
        : '';

      const params: Omit<Parameters<GoogleGenAI['models']['generateContentStream']>[0], 'model'> = {
        contents: `Role: ${targetJob ? targetJob.jobTitle : cleanRole}${cleanIndustry && !targetJob ? ` | Industry: ${cleanIndustry}` : ''} | Difficulty: ${resolvedDifficulty} | Lang: ${outputLang}${jobFollowUpNote}
Previous Question: ${truncateText(question, 260)}
Candidate Answer: ${truncateText(answer, 600)}
Avoid repeating: ${JSON.stringify(compactPrev)}`,
        config: {
          systemInstruction: `Autism-friendly interviewer asking 1 natural, short follow-up question based on what the candidate just answered for "${targetJob ? targetJob.jobTitle : cleanRole}". ${getDifficultyInstruction(resolvedDifficulty)} ${simpleNote}
Language & clarity rules:
- Use simple, common words and short, direct sentences (1-2 sentences max).
- Avoid complicated sentence structures or unnecessary jargon.
- Stay strictly relevant to the selected role/industry (do not add IT concepts for non-IT roles).
- Do not repeat the original question or previous questions.
Return:
- question: 1 short, direct follow-up question (1-2 sentences).
- literalMeaning: 1-2 short sentences on what this follow-up checks.
- structureSteps: 3 brief answer steps.
- keyConcepts: 3 concise job-relevant concepts.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              literalMeaning: { type: Type.STRING },
              structureSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
              keyConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['question', 'literalMeaning', 'structureSteps', 'keyConcepts'],
          },
        },
      };

      if (req.headers.accept?.includes('text/event-stream')) {
        await streamStructuredJsonSse(
          res,
          ai,
          params,
          { resolvedCategory, isFollowUp: true },
          undefined,
          'interview/followup',
          (result) => assertNonEmptyFields(result, ['question']),
        );
      } else {
        const response = await generateWithRetryAndFallback(ai, params);
        const parsed = safeParseJsonObject(response.text ?? '{}');
        assertNonEmptyFields(parsed, ['question']);
        res.json({ ...parsed, resolvedCategory, isFollowUp: true });
      }
    } catch (error) {
      sendMappedError(res, error);
    }
  });

  // 3. Interview Lab — Score & Brief Constructive Feedback (SSE Streaming + JSON fallback)
  app.post('/api/interview/evaluate', async (req: Request, res: Response) => {
    try {
      const { role, industry, difficulty, category, question, answer, language, simpleLanguage, jobPrepContext } =
        req.body as {
          role: string;
          industry?: string;
          difficulty?: string;
          category?: string;
          question: string;
          answer: string;
          language: 'zh' | 'en' | 'ms';
          simpleLanguage?: boolean;
          jobPrepContext?: unknown;
        };

      if (!question || !answer?.trim()) {
        res.status(400).json({ error: 'Please provide an answer before requesting feedback.' });
        return;
      }

      const targetJob = sanitizeJobPrepContext(jobPrepContext);
      const resolvedDifficulty = normalizeInterviewDifficulty(difficulty);
      const cleanRole = truncateText(String(role || 'Job Candidate').trim(), 120) || 'Job Candidate';
      const cleanIndustry = typeof industry === 'string' ? truncateText(industry.trim(), 80) : '';
      const evalRubric = getIndustryEvaluationCriteria(
        targetJob ? targetJob.jobTitle : cleanRole,
        cleanIndustry,
        category,
        targetJob,
      );

      const ai = getAiClient();
      const outputLang = resolvePromptLanguage(language, 'Simple English', true);
      const simpleNote = simpleLanguage
        ? 'Extra-simple wording: keep sentences under 12 words.'
        : '';
      const jobEvalContext = targetJob
        ? `\nTarget Job Context:\n${formatCompactJobPrepBlock(targetJob)}`
        : '';

      const params: Omit<Parameters<GoogleGenAI['models']['generateContentStream']>[0], 'model'> = {
        contents: `Role: ${targetJob ? targetJob.jobTitle : cleanRole}${cleanIndustry && !targetJob ? ` | Industry: ${cleanIndustry}` : ''} | Difficulty: ${resolvedDifficulty} | Lang: ${outputLang}${jobEvalContext}
Q: ${truncateText(question, 300)}
Answer: ${truncateText(answer, 1200)}`,
        config: {
          systemInstruction: `Supportive, literal interview coach for autistic candidates. NEVER penalize eye contact, accent, speaking speed, pauses, or neurodivergent communication style. ${simpleNote}
Role-specific evaluation standard: ${evalRubric}
Difficulty calibration (${resolvedDifficulty}): judge fairly for a ${resolvedDifficulty}-level candidate.
Score 0-100 on accuracy, role relevance, and clarity (0-39 off-topic/vague, 40-64 partial, 65-84 solid, 85-100 strong). Set matchesStandard = score >= 65.
Use simple, common words and short sentences. Keep feedback brief, kind, and practical.
Return:
- overallSummary: 1 short, supportive sentence.
- strengths: 1-3 brief bullets on what the candidate did well.
- concreteImprovements: 1-3 brief, practical bullets on what they can improve for THIS job.
- polishedExample: 2-4 short sentences showing one simple example of an improved answer realistic for this exact job based only on the candidate's points (do NOT invent fake past jobs or technical/IT steps if the job is non-IT).`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              score: {
                type: Type.INTEGER,
                description: 'Integer score 0-100.',
              },
              matchesStandard: {
                type: Type.BOOLEAN,
                description: 'True only if score >= 65.',
              },
              overallSummary: {
                type: Type.STRING,
                description: '1 short encouraging summary sentence.',
              },
              strengths: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '1-3 brief bullets on what worked well.',
              },
              concreteImprovements: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '1-3 brief practical improvement suggestions.',
              },
              polishedExample: {
                type: Type.STRING,
                description: 'One simple 2-4 sentence example of an improved answer.',
              },
            },
            required: [
              'score',
              'matchesStandard',
              'overallSummary',
              'strengths',
              'concreteImprovements',
              'polishedExample',
            ],
          },
        },
      };

      const ensureSingleSampleShape = (parsed: Record<string, unknown>) => ({
        ...parsed,
        suitableAnswer: typeof parsed.suitableAnswer === 'string' ? parsed.suitableAnswer : '',
      });

      if (req.headers.accept?.includes('text/event-stream')) {
        await streamStructuredJsonSse(
          res,
          ai,
          params,
          {},
          ensureSingleSampleShape,
          'interview/evaluate',
          (result) => assertNonEmptyFields(result, ['overallSummary']),
        );
      } else {
        const response = await generateWithRetryAndFallback(ai, params);
        const parsed = safeParseJsonObject(response.text ?? '{}');
        const normalized = ensureSingleSampleShape(parsed);
        assertNonEmptyFields(normalized, ['overallSummary']);
        res.json(normalized);
      }
    } catch (error) {
      sendMappedError(res, error);
    }
  });

  // 3b. Interview Lab — Full Multi-Round Mock Interview Summary Report (SSE Streaming + JSON fallback)
  app.post('/api/interview/report', async (req: Request, res: Response) => {
    try {
      const { role, industry, difficulty, rounds, language, simpleLanguage } = req.body as {
        role: string;
        industry?: string;
        difficulty?: string;
        rounds: Array<{
          roundIndex: number;
          category: string;
          question: string;
          answer: string;
          score: number;
        }>;
        language: 'zh' | 'en' | 'ms';
        simpleLanguage?: boolean;
      };

      if (!Array.isArray(rounds) || rounds.length === 0) {
        res.status(400).json({ error: 'At least one completed round is required for a summary report.' });
        return;
      }

      const avgScore = Math.round(
        rounds.reduce((sum, r) => sum + (Number(r.score) || 0), 0) / rounds.length,
      );
      const ai = getAiClient();
      const outputLang = resolvePromptLanguage(language, 'English', true);
      const simpleNote = simpleLanguage ? 'Use short, plain sentences.' : '';
      const cleanRole = truncateText(String(role || 'Job Candidate').trim(), 120) || 'Job Candidate';
      const cleanIndustry = typeof industry === 'string' ? truncateText(industry.trim(), 80) : '';
      const resolvedDifficulty = normalizeInterviewDifficulty(difficulty);
      const compactRounds = rounds.map((r) => ({
        round: r.roundIndex,
        cat: r.category,
        score: r.score,
        q: truncateText(String(r.question || ''), 120),
        a: truncateText(String(r.answer || ''), 180),
      }));

      const params: Omit<Parameters<GoogleGenAI['models']['generateContentStream']>[0], 'model'> = {
        contents: `Role: ${cleanRole}${cleanIndustry ? ` | Industry: ${cleanIndustry}` : ''} | Difficulty: ${resolvedDifficulty} | Avg: ${avgScore}/100 (${rounds.length} rounds) | Lang: ${outputLang}
Rounds: ${JSON.stringify(compactRounds)}`,
        config: {
          systemInstruction: `Literal, supportive Interview Coach for "${cleanRole}". Write a concise end-of-interview report (never penalize body language, eye contact, pauses, or speaking style). ${simpleNote}
Keep fields brief: readinessLabel (short phrase), executiveSummary (2 sentences), topStrengths (2-3 short bullets), priorityImprovements (2-3 short bullets), nextPracticeFocus (1 sentence).`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              readinessLabel: {
                type: Type.STRING,
                description: 'Short readiness verdict.',
              },
              executiveSummary: {
                type: Type.STRING,
                description: '2 sentence performance summary.',
              },
              topStrengths: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-3 short strengths.',
              },
              priorityImprovements: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-3 short improvements.',
              },
              nextPracticeFocus: {
                type: Type.STRING,
                description: '1 concise next step.',
              },
            },
            required: [
              'readinessLabel',
              'executiveSummary',
              'topStrengths',
              'priorityImprovements',
              'nextPracticeFocus',
            ],
          },
        },
      };

      if (req.headers.accept?.includes('text/event-stream')) {
        await streamStructuredJsonSse(
          res,
          ai,
          params,
          { overallScore: avgScore },
          undefined,
          'interview/report',
          (result) => assertNonEmptyFields(result, ['executiveSummary']),
        );
      } else {
        const response = await generateWithRetryAndFallback(ai, params);
        const parsed = safeParseJsonObject(response.text ?? '{}');
        assertNonEmptyFields(parsed, ['executiveSummary']);
        res.json({ overallScore: avgScore, ...parsed });
      }
    } catch (error) {
      sendMappedError(res, error);
    }
  });

  // 3c. Interview Lab — Realistic Mode Conversational Turn (SSE Streaming + JSON fallback)
  app.post('/api/interview/realistic-turn', async (req: Request, res: Response) => {
    try {
      const {
        role,
        industry,
        difficulty,
        language,
        simpleLanguage,
        jobPrepContext,
        conversationHistory,
        mainQuestionsAsked,
        totalMainTopics,
        consecutiveFollowUps,
        followUpsUsed,
      } = req.body as {
        role?: string;
        industry?: string;
        difficulty?: string;
        language?: 'zh' | 'en' | 'ms';
        simpleLanguage?: boolean;
        jobPrepContext?: unknown;
        conversationHistory?: Array<{
          question?: string;
          answer?: string;
          isFollowUp?: boolean;
          interviewerReaction?: string;
        }>;
        mainQuestionsAsked?: number;
        totalMainTopics?: number;
        consecutiveFollowUps?: number;
        followUpsUsed?: number;
      };

      const targetJob = sanitizeJobPrepContext(jobPrepContext);
      const resolvedDifficulty = normalizeInterviewDifficulty(difficulty);
      const difficultyGuide = getDifficultyInstruction(resolvedDifficulty);
      const cleanRole = truncateText(String(role || 'Job Candidate').trim(), 120) || 'Job Candidate';
      const cleanIndustry = typeof industry === 'string' ? truncateText(industry.trim(), 80) : '';
      const effectiveRoleLabel = targetJob ? targetJob.jobTitle : cleanRole;
      const ai = getAiClient();
      const outputLang = resolvePromptLanguage(language, 'Simple English', true);
      const simpleNote = simpleLanguage
        ? 'Extra-simple wording requested: keep every sentence under 14 words.'
        : '';

      const history = Array.isArray(conversationHistory)
        ? conversationHistory
            .filter((item) => item && typeof item.question === 'string' && item.question.trim())
            .slice(-8)
            .map((item, idx) => ({
              turn: idx + 1,
              type: item.isFollowUp ? 'followup' : 'main',
              question: truncateText(String(item.question || ''), 240),
              answer: truncateText(String(item.answer || ''), 550),
            }))
        : [];

      const topicsAsked = Math.max(0, Number(mainQuestionsAsked) || 0);
      const targetTopics = Math.max(1, Number(totalMainTopics) || 5);
      const consecFollows = Math.max(0, Number(consecutiveFollowUps) || 0);
      const totalFollowsUsed = Math.max(0, Number(followUpsUsed) || 0);
      const maxFollowUpsBudget = Math.max(1, Math.floor(targetTopics * 0.6));
      const isOpeningTurn = history.length === 0;
      const canAskFollowUp =
        !isOpeningTurn && consecFollows < 1 && totalFollowsUsed < maxFollowUpsBudget;

      const lastTurn = history.length > 0 ? history[history.length - 1] : null;
      const jobBlock = targetJob ? `\n${formatCompactJobPrepBlock(targetJob)}` : '';
      const randomSeed = Math.floor(Math.random() * 10000);

      const turnDecisionGuide = isOpeningTurn
        ? `OPENING TURN:
- Set turnType = "new_topic".
- interviewerReaction: 1-2 brief, polite sentences welcoming the candidate to the interview for "${effectiveRoleLabel}".
- question: 1 clear, natural opening interview question relevant to "${effectiveRoleLabel}" (1-2 short sentences).`
        : canAskFollowUp
          ? `NEXT TURN DECISION (YOU CHOOSE "followup" OR "new_topic"):
- Carefully inspect the candidate's latest answer:
  Previous Q: ${lastTurn?.question}
  Candidate Answer: ${lastTurn?.answer}
- Choose turnType = "followup" ONLY IF the candidate's answer is quite short, misses an example or key reasoning, or mentions an interesting detail worth exploring 1 step deeper.
- Choose turnType = "new_topic" if the candidate already answered clearly and completely, OR if moving to a fresh skill/responsibility from the Target Job Profile creates a better balanced interview (avoid asking follow-ups after every single answer).
- interviewerReaction: 1-2 natural conversational sentences reacting respectfully to what the candidate actually just said (e.g., acknowledging a point they mentioned) and transitioning smoothly.
- CRITICAL GUARDRAIL: NEVER give coaching feedback, scores, evaluation ratings, or suggested sample answers inside interviewerReaction or question.
- If turnType = "followup": the question MUST directly reference something from their previous answer and ask 1 clear follow-up question (1-2 short sentences).
- If turnType = "new_topic": ask a fresh, non-repetitive job-relevant question covering another key duty, skill, tool, or workplace scenario for "${effectiveRoleLabel}" (1-2 short sentences).`
          : `NEXT TOPIC TURN (DO NOT ASK A FOLLOW-UP THIS TURN):
- Set turnType = "new_topic".
- Previous Q: ${lastTurn?.question}
- Candidate Answer: ${lastTurn?.answer}
- interviewerReaction: 1-2 natural conversational sentences respectfully acknowledging the candidate's previous answer and transitioning to the next topic. NEVER give coaching feedback, scores, or suggested answers.
- question: 1 fresh, non-repetitive question covering another important duty, skill, or scenario for "${effectiveRoleLabel}" (1-2 short sentences).`;

      const params: Omit<Parameters<GoogleGenAI['models']['generateContentStream']>[0], 'model'> = {
        contents: `Target Job: ${effectiveRoleLabel}${cleanIndustry && !targetJob ? ` | Industry: ${cleanIndustry}` : ''} | Difficulty: ${resolvedDifficulty} | Main Topics Covered: ${topicsAsked}/${targetTopics} | Follow-ups Used: ${totalFollowsUsed}/${maxFollowUpsBudget} | Seed: ${randomSeed} | Lang: ${outputLang}${jobBlock}
Recent Conversation History: ${JSON.stringify(history)}`,
        config: {
          systemInstruction: `Realistic, respectful, autism-friendly human interviewer conducting a live job interview for "${effectiveRoleLabel}". ${difficultyGuide} ${simpleNote}
${turnDecisionGuide}

STRICT RULES:
- Speak naturally like a calm, considerate interviewer—not a quiz robot or tutor.
- Use clear, direct sentences (1-2 sentences for the question). Avoid idioms, trick questions, or multi-part riddles.
- Stay strictly grounded in "${effectiveRoleLabel}"${targetJob ? ' and the provided Target Job Profile' : ''}. Never add coding/IT jargon for non-IT roles.
- NEVER reveal coaching critiques, scores, or sample answers during the interview.
- Do not repeat any question already in Recent Conversation History.
- Set category to one of: "technical", "debugging", "behavioral", "workplace".
- Set topicLabel to a short 2-4 word topic name (e.g., "Team Communication", "Problem Solving", "Customer Care", or "Follow-Up").`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              turnType: {
                type: Type.STRING,
                description: 'Either "followup" or "new_topic".',
              },
              interviewerReaction: {
                type: Type.STRING,
                description: '1-2 natural conversational sentences reacting to the candidate answer or welcoming them.',
              },
              question: {
                type: Type.STRING,
                description: '1-2 short, clear interview question sentences.',
              },
              topicLabel: {
                type: Type.STRING,
                description: 'Short 2-4 word topic label.',
              },
              category: {
                type: Type.STRING,
                description: 'One of: technical, debugging, behavioral, workplace.',
              },
            },
            required: ['turnType', 'interviewerReaction', 'question', 'topicLabel', 'category'],
          },
        },
      };

      const normalizeRealisticTurn = (parsed: Record<string, unknown>) => {
        const rawType = typeof parsed.turnType === 'string' ? parsed.turnType.toLowerCase() : 'new_topic';
        const allowedFollowUp = canAskFollowUp && rawType === 'followup';
        const validCategories = ['technical', 'debugging', 'behavioral', 'workplace'];
        const rawCategory = typeof parsed.category === 'string' ? parsed.category.toLowerCase() : 'behavioral';
        const resolvedCategory = validCategories.includes(rawCategory) ? rawCategory : 'behavioral';
        return {
          turnType: allowedFollowUp ? 'followup' : 'new_topic',
          isFollowUp: allowedFollowUp,
          interviewerReaction:
            typeof parsed.interviewerReaction === 'string' ? parsed.interviewerReaction.trim() : '',
          question: typeof parsed.question === 'string' ? parsed.question.trim() : '',
          topicLabel:
            typeof parsed.topicLabel === 'string' && parsed.topicLabel.trim()
              ? parsed.topicLabel.trim()
              : allowedFollowUp
                ? 'Follow-Up'
                : 'Interview Topic',
          resolvedCategory,
        };
      };

      if (req.headers.accept?.includes('text/event-stream')) {
        await streamStructuredJsonSse(
          res,
          ai,
          params,
          {},
          normalizeRealisticTurn,
          'interview/realistic-turn',
          (result) => assertNonEmptyFields(result, ['question']),
        );
      } else {
        const response = await generateWithRetryAndFallback(ai, params);
        const parsed = safeParseJsonObject(response.text ?? '{}');
        const normalized = normalizeRealisticTurn(parsed);
        assertNonEmptyFields(normalized, ['question']);
        res.json(normalized);
      }
    } catch (error) {
      sendMappedError(res, error);
    }
  });

  // 3d. Interview Lab — Realistic Mode Consolidated End-of-Interview Summary (SSE Streaming + JSON fallback)
  app.post('/api/interview/realistic-summary', async (req: Request, res: Response) => {
    try {
      const { role, industry, difficulty, paceMode, rounds, language, simpleLanguage, jobPrepContext } =
        req.body as {
          role?: string;
          industry?: string;
          difficulty?: string;
          paceMode?: string;
          rounds: Array<{
            roundIndex: number;
            isFollowUp?: boolean;
            category?: string;
            question: string;
            answer: string;
            speakingPractised?: boolean;
          }>;
          language?: 'zh' | 'en' | 'ms';
          simpleLanguage?: boolean;
          jobPrepContext?: unknown;
        };

      if (!Array.isArray(rounds) || rounds.length === 0) {
        res.status(400).json({ error: 'At least one answered question is required to generate your interview summary.' });
        return;
      }

      const targetJob = sanitizeJobPrepContext(jobPrepContext);
      const cleanRole = truncateText(String(role || 'Job Candidate').trim(), 120) || 'Job Candidate';
      const cleanIndustry = typeof industry === 'string' ? truncateText(industry.trim(), 80) : '';
      const effectiveRoleLabel = targetJob ? targetJob.jobTitle : cleanRole;
      const resolvedDifficulty = normalizeInterviewDifficulty(difficulty);
      const ai = getAiClient();
      const outputLang = resolvePromptLanguage(language, 'English', true);
      const simpleNote = simpleLanguage ? 'Use short, clear sentences in plain words.' : '';
      const jobBlock = targetJob ? `\n${formatCompactJobPrepBlock(targetJob)}` : '';
      const compactRounds = rounds.map((r, idx) => ({
        turn: idx + 1,
        isFollowUp: Boolean(r.isFollowUp),
        speakingPractised: Boolean(r.speakingPractised),
        q: truncateText(String(r.question || ''), 200),
        a: truncateText(String(r.answer || ''), 550),
      }));

      const params: Omit<Parameters<GoogleGenAI['models']['generateContentStream']>[0], 'model'> = {
        contents: `Target Job: ${effectiveRoleLabel}${cleanIndustry && !targetJob ? ` | Industry: ${cleanIndustry}` : ''} | Difficulty: ${resolvedDifficulty} | Pace: ${paceMode || 'natural'} | Lang: ${outputLang}${jobBlock}
Interview Transcript (${compactRounds.length} turns): ${JSON.stringify(compactRounds)}`,
        config: {
          systemInstruction: `Supportive, literal, autism-friendly Career Interview Coach reviewing a completed Realistic Interview for "${effectiveRoleLabel}". ${simpleNote}
CRITICAL FAIRNESS & ACCESSIBILITY RULES:
- NEVER evaluate or penalize eye contact, body language, accent, speaking speed, pauses, or neurodivergent communication style.
- The candidate completed a text-based interview simulation (and optional speaking practice). Judge answers fairly on content, relevance, clarity, examples, and job understanding—never criticize typed phrasing for not being spoken aloud.
- In suggestedImprovedAnswers: base every improved answer STRICTLY on what the candidate actually wrote. NEVER invent fake previous employers, degrees, certifications, or achievements. If an example detail is missing, use a clear bracketed prompt like "[add your own real example here]".

Return a complete, encouraging end-of-interview evaluation covering all sections:
- overallScore: fair integer 0-100 across all answers (40-64 partial, 65-84 solid, 85-100 strong).
- readinessLabel: short encouraging readiness phrase.
- executiveSummary: 2-3 clear sentences on Overall Performance.
- answerRelevance: 2-3 clear sentences on how directly answers addressed the questions and follow-ups.
- communicationClarity: 2-3 clear sentences on structure, readability, and clarity.
- useOfExamples: 2-3 clear sentences on how well concrete examples and supporting details were used.
- jobSpecificKnowledge: 2-3 clear sentences on demonstrated understanding of "${effectiveRoleLabel}" duties and workplace expectations.
- topStrengths: 2-4 concise strengths observed across the interview.
- priorityImprovements: 2-4 practical, specific areas to improve.
- suggestedImprovedAnswers: 2-3 objects for key questions from the transcript with { question, improvedAnswer, whyItWorks }.
- nextPracticeFocus: 1-2 concise sentences on what to practise next.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallScore: { type: Type.INTEGER },
              readinessLabel: { type: Type.STRING },
              executiveSummary: { type: Type.STRING },
              answerRelevance: { type: Type.STRING },
              communicationClarity: { type: Type.STRING },
              useOfExamples: { type: Type.STRING },
              jobSpecificKnowledge: { type: Type.STRING },
              topStrengths: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              priorityImprovements: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              suggestedImprovedAnswers: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    improvedAnswer: { type: Type.STRING },
                    whyItWorks: { type: Type.STRING },
                  },
                  required: ['question', 'improvedAnswer', 'whyItWorks'],
                },
              },
              nextPracticeFocus: { type: Type.STRING },
            },
            required: [
              'overallScore',
              'readinessLabel',
              'executiveSummary',
              'answerRelevance',
              'communicationClarity',
              'useOfExamples',
              'jobSpecificKnowledge',
              'topStrengths',
              'priorityImprovements',
              'suggestedImprovedAnswers',
              'nextPracticeFocus',
            ],
          },
        },
      };

      const normalizeSummary = (parsed: Record<string, unknown>) => {
        const scoreNum = Number(parsed.overallScore);
        const clampedScore = Number.isFinite(scoreNum)
          ? Math.max(0, Math.min(100, Math.round(scoreNum)))
          : 70;
        const suggested = Array.isArray(parsed.suggestedImprovedAnswers)
          ? parsed.suggestedImprovedAnswers
              .filter(
                (item): item is { question?: string; improvedAnswer?: string; whyItWorks?: string } =>
                  Boolean(item && typeof item === 'object'),
              )
              .slice(0, 4)
              .map((item) => ({
                question: String(item.question || '').trim(),
                improvedAnswer: String(item.improvedAnswer || '').trim(),
                whyItWorks: String(item.whyItWorks || '').trim(),
              }))
              .filter((item) => item.question && item.improvedAnswer)
          : [];
        return {
          ...parsed,
          isRealisticSummary: true,
          overallScore: clampedScore,
          suggestedImprovedAnswers: suggested,
        };
      };

      if (req.headers.accept?.includes('text/event-stream')) {
        await streamStructuredJsonSse(
          res,
          ai,
          params,
          { isRealisticSummary: true },
          normalizeSummary,
          'interview/realistic-summary',
          (result) => assertNonEmptyFields(result, ['executiveSummary']),
        );
      } else {
        const response = await generateWithRetryAndFallback(ai, params);
        const parsed = safeParseJsonObject(response.text ?? '{}');
        const normalized = normalizeSummary(parsed);
        assertNonEmptyFields(normalized, ['executiveSummary']);
        res.json(normalized);
      }
    } catch (error) {
      sendMappedError(res, error);
    }
  });

  // 4. AI Job Coach — Autism-Friendly Step-by-Step Guided Assistant (SSE Streaming + JSON fallback)
  app.post('/api/coach/chat', async (req: Request, res: Response) => {
    try {
      const { messages, targetRole, language, simpleLanguage, currentState, jobPrepContext } = req.body as {
        messages: Array<{ role: 'user' | 'model'; text: string }>;
        targetRole: string;
        language: 'zh' | 'en' | 'ms';
        simpleLanguage?: boolean;
        currentState?: {
          workflowId?: string;
          workflowTitle?: string;
          currentStep?: number;
          totalSteps?: number;
          stepTitle?: string;
          awaitingConfirmation?: boolean;
        };
        jobPrepContext?: unknown;
      };

      const targetJob = sanitizeJobPrepContext(jobPrepContext);

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Conversation messages cannot be empty.' });
        return;
      }

      const VALID_WORKFLOWS = new Set([
        'none',
        'workplace_comm',
        'workplace_social',
        'workplace_task',
        'resume',
        'application',
        'interview',
        'first_day',
        'custom',
      ]);
      const WORKFLOW_DEFAULT_STEPS: Record<string, number> = {
        none: 0,
        workplace_comm: 6,
        workplace_social: 7,
        workplace_task: 6,
        resume: 7,
        application: 6,
        interview: 6,
        first_day: 6,
        custom: 5,
      };
      const VALID_SUPPORT_ACTIONS = new Set([
        'example',
        'simpler',
        'hint',
        'repeat',
        'confused',
        'more_time',
        'go_back',
        'continue',
        'finish',
      ]);

      const lastUserRaw = [...messages].reverse().find((m) => m.role === 'user')?.text || '';
      const lastUserLower = lastUserRaw.trim().toLowerCase();

      const userAskedForBreak =
        /\b(need a break|take a break|break please|pause|stop for now)\b/i.test(lastUserLower) ||
        lastUserRaw.includes('休息') ||
        lastUserRaw.includes('暂停') ||
        /\b(rehat|jeda)\b/i.test(lastUserLower);

      const userAskedClarificationOnly =
        /\b(don'?t understand|do not understand|repeat|example|simpler|hint|not ready|more help|confused)\b/i.test(
          lastUserLower,
        ) ||
        /不太明白|不懂|看不懂|重复|例子|更简单|提示|还没准备好/.test(lastUserRaw) ||
        /\b(kurang faham|tidak faham|ulang|contoh|petunjuk)\b/i.test(lastUserLower);

      const userAskedUncertain =
        /\b(don'?t know|do not know|not sure|unsure|which is better|either is fine|whichever)\b/i.test(
          lastUserLower,
        ) ||
        /不知道哪种更好|不知道|不确定|不清楚|两个都不|随便|都可以/.test(lastUserRaw) ||
        /\b(tidak tahu|kurang pasti|mana satu|tidak pasti)\b/i.test(lastUserLower);

      const userConfirmedCompletion =
        /\b(i finished|yes, i finished|finished|i am done|i'm done|done with this step|completed)\b/i.test(
          lastUserLower,
        ) ||
        /我完成了|完成了|练完了|做完了|继续下一步/.test(lastUserRaw) ||
        /\b(saya selesai|sudah selesai|siap)\b/i.test(lastUserLower);

      const prevWf =
        typeof currentState?.workflowId === 'string' && VALID_WORKFLOWS.has(currentState.workflowId)
          ? currentState.workflowId
          : 'none';
      const prevStep =
        typeof currentState?.currentStep === 'number' && Number.isFinite(currentState.currentStep)
          ? Math.max(0, Math.round(currentState.currentStep))
          : 0;
      const prevTotal =
        typeof currentState?.totalSteps === 'number' && Number.isFinite(currentState.totalSteps)
          ? Math.max(0, Math.round(currentState.totalSteps))
          : 0;
      const prevAwaitingConfirmation = Boolean(currentState?.awaitingConfirmation);

      const fallbackByLanguage = (
        lang: 'zh' | 'en' | 'ms',
        wfId: string,
        completed: boolean,
        paused: boolean,
      ) => {
        if (lang === 'zh') {
          if (paused) {
            return {
              message: '没关系，我们现在先休息一下。你的进度已经保存，准备好时再回来继续。',
              quickReplies: ['继续刚才的步骤', '换一个更轻松的话题', '开始新的主题'],
              supportActions: ['continue'],
            };
          }
          if (completed) {
            return {
              message: '这一项已经完成。\n\n你刚才练习了一个实用步骤。接下来想做哪一项？',
              quickReplies: ['再练习一次', '开始新的主题', '总结刚才的内容'],
              supportActions: ['go_back', 'finish'],
            };
          }
          if (wfId === 'none') {
            return {
              message: '今天你想先处理哪一件事？选择下面一个情况，我们一步一步慢慢来。',
              quickReplies: ['我和同事说话时紧张', '需要向同事求助', '准备求职面试', '制作我的简历'],
              supportActions: ['simpler'],
            };
          }
          return {
            message: '没关系，我们一步一步慢慢来。你现在最想先做哪一项？',
            quickReplies: ['给我看一个例子', '我偏好用文字沟通', '让我自己输入回答'],
            supportActions: ['example', 'simpler'],
          };
        }
        if (lang === 'ms') {
          if (paused) {
            return {
              message: 'Tidak mengapa. Kita berhenti rehat sebentar. Kemajuan anda disimpan supaya anda boleh sambung nanti.',
              quickReplies: ['Sambung langkah tadi', 'Cuba sesuatu yang lebih mudah', 'Mula topik baharu'],
              supportActions: ['continue'],
            };
          }
          if (completed) {
            return {
              message: 'Langkah ini sudah selesai.\n\nApakah yang anda mahu lakukan seterusnya?',
              quickReplies: ['Berlatih sekali lagi', 'Mula topik baharu', 'Lihat ringkasan'],
              supportActions: ['go_back', 'finish'],
            };
          }
          if (wfId === 'none') {
            return {
              message: 'Apakah yang anda ingin bantuan hari ini? Pilih satu situasi untuk bermula.',
              quickReplies: ['Rasa gementar dengan rakan sekerja', 'Minta bantuan di tempat kerja', 'Sedia untuk temu duga', 'Bina resume saya'],
              supportActions: ['simpler'],
            };
          }
          return {
            message: "Tidak mengapa. Kita ambil satu langkah kecil dahulu. Apa pilihan anda?",
            quickReplies: ['Tunjukkan contoh', 'Saya lebih selesa menulis', 'Biar saya taip jawapan'],
            supportActions: ['example', 'simpler'],
          };
        }
        if (paused) {
          return {
            message: "That's okay. Let's pause and take a break. Your progress is saved, and you can continue whenever you feel ready.",
            quickReplies: ['Continue where we left off', 'Try something easier', 'Start a new topic'],
            supportActions: ['continue'],
          };
        }
        if (completed) {
          return {
            message: 'Good progress. You finished this task.\n\nWhat would you like to do next?',
            quickReplies: ['Practise again', 'Start a new topic', 'Review what we did'],
            supportActions: ['go_back', 'finish'],
          };
        }
        if (wfId === 'none') {
          return {
            message: 'What would you like help with today? Choose one situation to begin.',
            quickReplies: [
              'I feel nervous around colleagues',
              'I need help asking a colleague for help',
              'Prepare for a job interview',
              'Create my resume',
            ],
            supportActions: ['simpler'],
          };
        }
        return {
          message: "That's okay. We can take it slowly. What would help you most right now?",
          quickReplies: ['Show me an example', 'I prefer writing instead of speaking', 'Let me type my answer'],
          supportActions: ['example', 'simpler'],
        };
      };

      const validateAndNormalizeCoachPayload = (
        raw: Record<string, unknown>,
      ): Record<string, unknown> => {
        const rawWf = typeof raw.workflowId === 'string' ? raw.workflowId.trim() : '';
        const workflowId = VALID_WORKFLOWS.has(rawWf)
          ? rawWf
          : prevWf !== 'none'
            ? prevWf
            : 'custom';

        const shouldPause = Boolean(raw.shouldPause) || userAskedForBreak;
        const defaultTotal = WORKFLOW_DEFAULT_STEPS[workflowId] ?? 6;
        let totalSteps =
          typeof raw.totalSteps === 'number' && Number.isFinite(raw.totalSteps)
            ? Math.round(raw.totalSteps)
            : prevTotal || defaultTotal;

        if (workflowId === 'none') {
          totalSteps = 0;
        } else {
          totalSteps = Math.min(7, Math.max(4, totalSteps || defaultTotal));
        }

        let currentStep =
          typeof raw.currentStep === 'number' && Number.isFinite(raw.currentStep)
            ? Math.round(raw.currentStep)
            : prevStep || (workflowId === 'none' ? 0 : 1);

        let stepConfirmed =
          Boolean(raw.stepConfirmed) && !userAskedForBreak && !userAskedClarificationOnly && !userAskedUncertain;

        if (workflowId === 'none') {
          currentStep = 0;
          stepConfirmed = false;
        } else if (shouldPause || userAskedClarificationOnly) {
          // Never advance step when pausing or clarifying the current step
          currentStep = prevStep > 0 ? Math.min(totalSteps, prevStep) : 1;
          stepConfirmed = false;
        } else if (prevStep > 0) {
          if (userAskedUncertain || (prevAwaitingConfirmation && !userConfirmedCompletion && !stepConfirmed)) {
            // Do not advance when user is unsure or has not confirmed completion
            currentStep = Math.min(totalSteps, prevStep);
          } else {
            // Allow staying on currentStep or advancing at most 1 step
            currentStep = Math.min(totalSteps, Math.max(prevStep, Math.min(prevStep + 1, currentStep || prevStep)));
          }
        } else {
          currentStep = Math.min(totalSteps, Math.max(1, currentStep || 1));
        }

        const awaitingConfirmation = !shouldPause && Boolean(raw.awaitingConfirmation);
        const taskCompleted =
          !shouldPause &&
          Boolean(raw.taskCompleted) &&
          (currentStep >= totalSteps || userConfirmedCompletion || lastUserLower.includes('finish'));

        const fb = fallbackByLanguage(language, workflowId, taskCompleted, shouldPause);

        const message =
          shouldPause
            ? fb.message
            : typeof raw.message === 'string' && raw.message.trim().length > 0
              ? raw.message.trim()
              : fb.message;

        const rawQuick = Array.isArray(raw.quickReplies)
          ? raw.quickReplies
              .filter((item): item is string => typeof item === 'string')
              .map((item) => item.trim())
              .filter((item) => item.length > 0 && item.length <= 90)
          : [];
        const uniqueQuick = Array.from(new Set(rawQuick)).slice(0, 5);
        const quickReplies =
          shouldPause
            ? fb.quickReplies
            : uniqueQuick.length >= 2
              ? uniqueQuick
              : fb.quickReplies;

        const rawSupport = Array.isArray(raw.supportActions)
          ? raw.supportActions
              .filter((item): item is string => typeof item === 'string')
              .map((item) => item.trim())
              .filter((item) => VALID_SUPPORT_ACTIONS.has(item))
          : [];
        const uniqueSupport = Array.from(new Set(rawSupport)).slice(0, 2);
        const supportActions =
          shouldPause
            ? ['continue']
            : uniqueSupport.length > 0
              ? uniqueSupport
              : fb.supportActions.slice(0, 2);

        const workflowTitle =
          typeof raw.workflowTitle === 'string' && raw.workflowTitle.trim()
            ? raw.workflowTitle.trim()
            : typeof currentState?.workflowTitle === 'string'
              ? currentState.workflowTitle
              : '';
        const stepTitle =
          typeof raw.stepTitle === 'string' && raw.stepTitle.trim()
            ? raw.stepTitle.trim()
            : typeof currentState?.stepTitle === 'string'
              ? currentState.stepTitle
              : '';

        return {
          message,
          quickReplies,
          supportActions,
          workflowId,
          workflowTitle,
          currentStep,
          totalSteps,
          stepTitle,
          awaitingConfirmation,
          stepConfirmed,
          shouldPause,
          taskCompleted,
        };
      };

      const ai = getAiClient();
      const langRule =
        language === 'zh'
          ? 'Write "message", "quickReplies", "workflowTitle", and "stepTitle" in clear Simplified Chinese (keep standard IT terms like QA, SQL, Git, API in English).'
          : language === 'ms'
            ? 'Write "message", "quickReplies", "workflowTitle", and "stepTitle" in clear, simple Bahasa Melayu (keep standard IT terms like QA, SQL, Git, API in English).'
            : 'Write "message", "quickReplies", "workflowTitle", and "stepTitle" in simple, literal, calm English.';
      const simpleNote = simpleLanguage
        ? 'Extra-simple language mode is ON: keep sentences under 10 words and use only basic everyday vocabulary.'
        : '';

      const stateContext =
        prevWf !== 'none'
          ? `Current session state: workflowId=${prevWf}, workflowTitle="${currentState?.workflowTitle || ''}", currentStep=${prevStep}, totalSteps=${prevTotal || 6}, stepTitle="${currentState?.stepTitle || ''}", awaitingConfirmation=${prevAwaitingConfirmation}.`
          : 'Current session state: starting a new conversation (workflowId=none).';

      const targetJobBlock = targetJob
        ? `
SAVED PERSONALIZED TARGET JOB CONTEXT (User's uploaded/analyzed job):
${formatCompactJobPrepBlock(targetJob)}
PERSONALIZED JOB COACHING RULES:
- When the user asks about preparing for this job, interview readiness, missing skills (e.g., "I don't know Python very well"), or responsibilities, tailor your guidance to THIS target job's actual required skills, tools, and duties.
- Explain which specific basics matter for this job and give ONE practical, beginner-friendly step at a time.
- CRITICAL BREVITY RULE: NEVER repeat or dump the entire job description or full lists of skills in every reply. Only mention the 1-2 specific points relevant to the user's current question.`
        : '';

      const systemInstruction = `You are an autism-friendly, patient, step-by-step employment and workplace support coach in Edu2Employ (user track context: ${targetRole}).
${langRule}
${simpleNote}
${stateContext}${targetJobBlock}

CORE BEHAVIOUR (CRITICAL — READ CAREFULLY):
1. RESPOND DIRECTLY TO THE IMMEDIATE PROBLEM FIRST:
   - Never assume the user's personality or abilities.
   - NEVER immediately suggest or recommend different IT careers (like backend dev or QA) when the user shares a workplace difficulty (e.g., "I feel nervous when I see my colleagues"). Only discuss IT career choices if the user explicitly asks which job role suits them.
   - Focus strictly on understanding their immediate situation and guiding ONE small practical step at a time.

2. FOLLOW THIS 7-STEP GUIDED CONVERSATION STRUCTURE (1 step per turn):
   - Step 1 (Understand the Situation): Acknowledge the concern in 1-2 short calm sentences ("I understand. Seeing your colleagues can sometimes feel stressful."). Ask ONE simple question to understand when/where it happens (e.g., "When do you usually feel nervous?") + tailored quickReplies.
   - Step 2 (Understand the Specific Difficulty): Use the user's previous answer to ask ONE clarifying question (e.g., "That's okay. What is the hardest part for you?") with context-specific quickReplies (e.g., "I don't know what to say.", "I am afraid of saying something wrong.", "I prefer writing instead of speaking.").
   - Step 3 (Choose ONE Small Goal): Identify ONE tiny, manageable goal (e.g., "Let's practise saying hello to one colleague."). Do NOT introduce multiple tasks.
   - Step 4 (Guide Through the Action): Give ONE simple instruction + ONE short concrete sentence or written text template (respect written communication preferences!). Set awaitingConfirmation=true when giving something to try or practise.
   - Step 5 (Wait for Confirmation): Do NOT assume the user completed an action or move ahead automatically. Ask "Have you finished practising this step?" with options like "Yes, I finished.", "I want to practise again.", "I need more help.", "I need a break."
   - Step 6 (Move to Next Small Step): ONLY after the user confirms completion or asks to move on, set stepConfirmed=true, briefly confirm their progress, and introduce ONLY the next small step.
   - Step 7 (Summarise Progress): At the end (taskCompleted=true), write a short summary: what was practised, what was completed, and one suggested next action.

3. SUPPORTED WORKFLOWS (pick best workflowId):
   - "workplace_social": nervousness around colleagues, group conversations, lunch, misunderstandings, unexpected questions, setting boundaries.
   - "workplace_comm": greeting colleagues, starting conversations, asking for help, replying to messages, talking to supervisors, written alternatives, asking to repeat instructions.
   - "workplace_task": understanding instructions, breaking tasks into small steps, organising daily work, checking completed work, handling unfamiliar tasks.
   - "interview", "resume", "application", "first_day": step-by-step employment prep (one small step at a time).
   - "custom": other specific job/work concerns.

4. AUTISM-FRIENDLY COMMUNICATION RULES:
   - Keep "message" short (~30-70 words), literal, calm, and respectful.
   - Ask ONLY ONE question per message. Give ONLY ONE main action per turn.
   - Avoid idioms, sarcasm, countdowns, urgency, criticism, or childish praise.
   - If user expresses uncertainty (e.g., "我不知道哪种更好", "我不确定", "我不知道", "两个都不清楚", "I don't know", "I'm not sure"): NEVER repeat the same choice question or pressure them to choose. Immediately reassure them calmly (e.g., in Chinese: "没关系，你现在不需要做决定。我们可以先试一个简单的方法。如果不适合，我们再换另一个。" or in English: "That's okay. You don't have to decide right now. We can try one simple method first, and switch if it doesn't fit.") and offer 2 clear low-pressure quickReplies (e.g., ["试一个简短例子", "给我看固定短句模板"] in Chinese, or ["Try a short example.", "Show me a fixed sentence template."] in English).
   - If user says they don't know what to say (e.g., "I don't know what to say to my colleagues"): give ONE short, ready-to-use sentence (e.g., "Hi [Name], good morning.") and offer quickReplies to practise it or pick another situation.
   - If user says they prefer writing instead of speaking: NEVER ask why they prefer writing. Respect their choice immediately and provide ONE short written message template (Slack/Teams/email) they can copy or adapt, with quickReplies to practise or adjust it.
   - If user says "I don't understand": explain ONLY the CURRENT step in simpler words; keep currentStep unchanged.
   - If user says "I need a break": set shouldPause=true, keep currentStep unchanged, reassure calmly.

5. DYNAMIC QUICK REPLIES & SUPPORT ACTIONS:
   - "quickReplies": 2-5 short clickable options tailored directly to THIS exact turn and previous user answer. Never repeat identical generic menus.
   - "supportActions": pick ONLY 1-2 helpful keys from: "example", "simpler", "hint", "confused", "continue", "finish" (avoid "go_back", "repeat", "more_time" here as the UI already provides visible buttons for them).`;

      // Keep only recent turns to minimize prompt tokens & latency while preserving active context
      const boundedMessages = messages.slice(-MAX_COACH_HISTORY_MESSAGES);
      const contents = boundedMessages.map((m, idx) => {
        const isOlderTurn = idx < boundedMessages.length - 2;
        const text = isOlderTurn ? truncateText(String(m.text || ''), 320) : String(m.text || '');
        return {
          role: m.role === 'model' ? 'model' : 'user',
          parts: [{ text }],
        };
      });

      const params: Omit<Parameters<GoogleGenAI['models']['generateContentStream']>[0], 'model'> = {
        contents,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              message: {
                type: Type.STRING,
                description:
                  'Short, calm, literal message (~30-70 words) with ONE clear instruction and ONE question.',
              },
              quickReplies: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  '3 to 5 short dynamic clickable options tailored directly to this message and previous user answer.',
              },
              supportActions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  '1 to 2 relevant extra helper keys from: example, simpler, hint, confused, continue, finish.',
              },
              workflowId: {
                type: Type.STRING,
                description:
                  'One of: none, workplace_comm, workplace_social, workplace_task, resume, application, interview, first_day, custom.',
              },
              workflowTitle: {
                type: Type.STRING,
                description: 'Short localized title of the active workflow.',
              },
              currentStep: {
                type: Type.INTEGER,
                description: '1-based step index inside the workflow (0 if none).',
              },
              totalSteps: {
                type: Type.INTEGER,
                description: 'Total steps in the workflow (4-7 when active, 0 if none).',
              },
              stepTitle: {
                type: Type.STRING,
                description: 'Short 2-5 word label for the current step.',
              },
              awaitingConfirmation: {
                type: Type.BOOLEAN,
                description: 'True when waiting for user confirmation of completing/practising the current step.',
              },
              stepConfirmed: {
                type: Type.BOOLEAN,
                description: 'True ONLY when the user explicitly confirmed completion of the previous step.',
              },
              shouldPause: {
                type: Type.BOOLEAN,
                description: 'True ONLY if the user asked for a break or wants to pause.',
              },
              taskCompleted: {
                type: Type.BOOLEAN,
                description: 'True ONLY when the user completed the final step or asked to finish.',
              },
            },
            required: [
              'message',
              'quickReplies',
              'supportActions',
              'workflowId',
              'workflowTitle',
              'currentStep',
              'totalSteps',
              'stepTitle',
              'awaitingConfirmation',
              'stepConfirmed',
              'shouldPause',
              'taskCompleted',
            ],
            propertyOrdering: [
              'message',
              'quickReplies',
              'supportActions',
              'workflowId',
              'workflowTitle',
              'currentStep',
              'totalSteps',
              'stepTitle',
              'awaitingConfirmation',
              'stepConfirmed',
              'shouldPause',
              'taskCompleted',
            ],
          },
        },
      };

      if (req.headers.accept?.includes('text/event-stream')) {
        await streamStructuredJsonSse(res, ai, params, {}, validateAndNormalizeCoachPayload, 'coach/chat');
      } else {
        const startedAt = Date.now();
        const response = await generateWithRetryAndFallback(ai, params);
        const parsed = safeParseJsonObject(response.text ?? '{}');
        console.info(`[coach/chat] status=200 json durationMs=${Date.now() - startedAt}`);
        res.json(validateAndNormalizeCoachPayload(parsed));
      }
    } catch (error) {
      sendMappedError(res, error);
    }
  });

  // 6. Workplace Support — Step-by-Step Task Guidance (SSE Streaming + JSON fallback)
  app.post('/api/workplace/guide', async (req: Request, res: Response) => {
    try {
      const {
        question,
        detailLevel,
        targetRole,
        targetJobTitle,
        industryLabel,
        jobPrepContext,
        language,
        simpleLanguage,
      } = req.body as {
        question: string;
        detailLevel?: 'normal' | 'simpler';
        targetRole?: string;
        targetJobTitle?: string;
        industryLabel?: string;
        jobPrepContext?: unknown;
        language: 'zh' | 'en' | 'ms';
        simpleLanguage?: boolean;
      };

      if (!question || !question.trim()) {
        res.status(400).json({ error: 'Please enter a workplace task or question.' });
        return;
      }

      const targetJob = sanitizeJobPrepContext(jobPrepContext);
      const grounding = buildWorkplaceGroundingBlock({
        targetJob,
        targetJobTitle: targetJobTitle || targetRole,
        industryLabel,
      });

      const ai = getAiClient();
      const outputLang = resolvePromptLanguage(language, 'Plain, direct English', !grounding.isTechRole ? false : true);
      const extraSimple =
        detailLevel === 'simpler' || simpleLanguage
          ? 'Use ultra-short sentences, everyday words, zero jargon, and concrete micro-actions.'
          : '';

      const params: Omit<Parameters<GoogleGenAI['models']['generateContentStream']>[0], 'model'> = {
        contents: `${grounding.groundingText}
Mode: ${detailLevel || 'normal'} | Lang: ${outputLang}
Workplace Task/Question: ${truncateText(question, 700)}`,
        config: {
          systemInstruction: `Autism-friendly Workplace Support Assistant for "${grounding.roleTitle}"${
            grounding.industryText ? ` (${grounding.industryText})` : ''
          }. ${extraSimple} ${
            !grounding.isTechRole
              ? 'Keep examples and terms strictly realistic for this non-IT workplace (never assume coding or IT systems unless mentioned).'
              : ''
          }
Break unfamiliar workplace tasks into calm, predictable, small steps:
- taskTitle: short clear title.
- overview: 1-2 calming sentences explaining the goal.
- steps: 4-6 clear, small ordered steps (1 action per step).
- unfamiliarTerms: 2-4 workplace terms used or related, explained simply ("Term: meaning").
- example: 1 brief real-world example (e.g., short email line, shift note, command, or checklist example).
- safetyTip: 1 helpful reminder (e.g., when to double-check or ask a supervisor).`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              taskTitle: { type: Type.STRING },
              overview: { type: Type.STRING },
              steps: { type: Type.ARRAY, items: { type: Type.STRING } },
              unfamiliarTerms: { type: Type.ARRAY, items: { type: Type.STRING } },
              example: { type: Type.STRING },
              safetyTip: { type: Type.STRING },
            },
            required: ['taskTitle', 'overview', 'steps', 'unfamiliarTerms', 'example', 'safetyTip'],
          },
        },
      };

      const validateGuideResult = (obj: Record<string, unknown>) => {
        assertNonEmptyFields(obj, ['taskTitle']);
        if (!Array.isArray(obj.steps) || obj.steps.length === 0) {
          throw new Error('Empty structured response received from AI model.');
        }
      };

      if (req.headers.accept?.includes('text/event-stream')) {
        await streamStructuredJsonSse(
          res,
          ai,
          params,
          {},
          undefined,
          'workplace/guide',
          validateGuideResult,
        );
      } else {
        const guideCacheKey = `guide:${JSON.stringify({
          question: question.trim(),
          detailLevel: detailLevel || 'normal',
          roleTitle: grounding.roleTitle,
          industryText: grounding.industryText,
          language: language || 'en',
          simpleLanguage: Boolean(simpleLanguage),
        })}`;
        const parsed = await withCoalescedCache(guideCacheKey, 5 * 60_000, async () => {
          const startedAt = Date.now();
          const response = await generateWithRetryAndFallback(ai, params);
          const obj = safeParseJsonObject(response.text ?? '{}');
          validateGuideResult(obj);
          console.info(`[workplace/guide] status=200 json durationMs=${Date.now() - startedAt}`);
          return obj;
        });
        res.json(parsed);
      }
    } catch (error) {
      sendMappedError(res, error);
    }
  });

  function isWorkplaceTechRole(
    targetJob: SanitizedJobPrepContext | null,
    targetJobTitle?: string,
    industryLabel?: string,
  ): boolean {
    const industryLower = (industryLabel || '').toLowerCase();
    if (
      industryLower.includes('information technology') ||
      industryLower.includes('信息技术') ||
      industryLower.includes('teknologi maklumat')
    ) {
      return true;
    }
    const combined = [
      targetJob?.jobTitle || '',
      targetJobTitle || '',
      ...(targetJob?.requiredTechnicalSkills || []),
      ...(targetJob?.toolsAndTechnologies || []),
    ]
      .join(' ')
      .toLowerCase();

    return /\b(software developer|software engineer|web developer|mobile developer|frontend|backend|full[\s-]?stack|programmer|devops|qa tester|software tester|it support|helpdesk|sysadmin|system administrator|network engineer|data analyst|cybersecurity|coding|typescript|javascript|python|react|node\.js|rest api|docker|kubernetes|information technology)\b/.test(
      combined,
    );
  }

  function buildWorkplaceGroundingBlock(params: {
    targetJob: SanitizedJobPrepContext | null;
    targetJobTitle?: string;
    industryLabel?: string;
    rawDescriptionSnippet?: string;
  }): {
    roleTitle: string;
    industryText: string;
    isGeneralGuidance: boolean;
    isTechRole: boolean;
    groundingText: string;
  } {
    const roleTitle =
      params.targetJob?.jobTitle ||
      (typeof params.targetJobTitle === 'string' ? truncateText(params.targetJobTitle.trim(), 120) : '') ||
      'Entry-Level Employee';
    const industryText =
      typeof params.industryLabel === 'string' && params.industryLabel.trim()
        ? truncateText(params.industryLabel.trim(), 80)
        : '';
    const isGeneralGuidance = params.targetJob ? Boolean(params.targetJob.isGeneralGuidance) : true;
    const rawSnippet =
      !isGeneralGuidance &&
      typeof params.rawDescriptionSnippet === 'string' &&
      params.rawDescriptionSnippet.trim().length >= 20
        ? truncateText(params.rawDescriptionSnippet.trim(), 1500)
        : '';
    const isTechRole = isWorkplaceTechRole(params.targetJob, roleTitle, industryText);

    const sections: string[] = [
      `Target Job Title: ${roleTitle}${industryText ? ` | Industry: ${industryText}` : ''}`,
      isGeneralGuidance
        ? 'Mode: GENERAL GUIDANCE (No specific company JD provided — reflect general, everyday expectations for this role without inventing company-specific policies).'
        : 'Mode: JOB-DESCRIPTION GROUNDED (Prioritize actual duties, tools, customers/stakeholders, and workplace expectations from the saved Job Description below).',
    ];

    if (params.targetJob) {
      sections.push(`Personalized Job Prep Analysis:\n${formatCompactJobPrepBlock(params.targetJob)}`);
    }
    if (rawSnippet) {
      sections.push(`Saved Job Description Excerpt:\n${rawSnippet}`);
    }
    if (!isTechRole) {
      sections.push(
        'Domain Guardrail: This is NOT an IT or software development job. Do NOT mention coding, software bugs, Jira, Git, APIs, Slack/Teams engineering workflows, or IT helpdesk jargon unless the user explicitly mentions them.',
      );
    }

    return {
      roleTitle,
      industryText,
      isGeneralGuidance,
      isTechRole,
      groundingText: sections.join('\n\n'),
    };
  }

  // 7a. Workplace Support — Generate Job-Personalized Communication & Simulation Scenarios
  app.post('/api/workplace/personalize', async (req: Request, res: Response) => {
    try {
      const {
        jobPrepContext,
        targetJobTitle,
        industryLabel,
        rawDescriptionSnippet,
        language,
        simpleLanguage,
      } = req.body as {
        jobPrepContext?: unknown;
        targetJobTitle?: string;
        industryLabel?: string;
        rawDescriptionSnippet?: string;
        language: 'zh' | 'en' | 'ms';
        simpleLanguage?: boolean;
      };

      const targetJob = sanitizeJobPrepContext(jobPrepContext);
      const fallbackTitle =
        typeof targetJobTitle === 'string' ? truncateText(targetJobTitle.trim(), 120) : '';
      if (!targetJob && !fallbackTitle) {
        res.status(400).json({ error: 'Target job context is required for personalization.' });
        return;
      }

      const grounding = buildWorkplaceGroundingBlock({
        targetJob,
        targetJobTitle: fallbackTitle,
        industryLabel,
        rawDescriptionSnippet,
      });

      const ai = getAiClient();
      const outputLang = resolvePromptLanguage(language, 'English', false);
      const simpleRule = simpleLanguage
        ? 'Use ultra-clear, short sentences, concrete everyday words, and zero idioms or jargon.'
        : 'Use plain, direct, low-ambiguity workplace language.';

      const templateSchema = {
        type: Type.OBJECT,
        properties: {
          subject: { type: Type.STRING },
          message: { type: Type.STRING },
          whyItWorks: { type: Type.STRING },
        },
        required: ['subject', 'message', 'whyItWorks'],
      };

      const feedbackSchema = {
        type: Type.OBJECT,
        properties: {
          validationNote: { type: Type.STRING },
          practicalEffects: { type: Type.STRING },
          suggestedPhrase: { type: Type.STRING },
          nextSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['validationNote', 'practicalEffects', 'suggestedPhrase', 'nextSteps'],
      };

      const personalizeCacheKey = `personalize:${JSON.stringify({
        roleTitle: grounding.roleTitle,
        industryText: grounding.industryText,
        isGeneralGuidance: grounding.isGeneralGuidance,
        groundingText: grounding.groundingText,
        outputLang,
        simpleLanguage: Boolean(simpleLanguage),
      })}`;

      const result = await withCoalescedCache(personalizeCacheKey, 10 * 60_000, async () => {
        const response = await generateWithRetryAndFallback(ai, {
          contents: `Generate both Workplace Communication Helper scenarios and Workplace Situation Simulator scenarios in ${outputLang} for "${grounding.roleTitle}"${
            grounding.isGeneralGuidance
              ? ' (general typical duties for this job title/industry).'
              : ' grounded directly in the saved Job Description duties, tools, and interactions.'
          }

${grounding.groundingText}

Return:
1. commScenarios: 4 items. Each item needs id (unique slug), label (concise title), description (1 short sentence), and templates.simple.short, templates.simple.email, templates.professional.short, templates.professional.email (each with subject, message with [Name]-style placeholders if helpful, and short whyItWorks).
2. simScenarios: 4 items. Each item needs id (unique slug), title (starting with "Scenario N:" / "情景 N：" / "Situasi N:"), situation (2 concise sentences ending with a question), and options (2-3 realistic choices with validationNote, practicalEffects, suggestedPhrase, nextSteps with 2 short items).`,
          config: {
            systemInstruction: `Autism-friendly Workplace Support designer for "${grounding.roleTitle}". ${simpleRule} Keep messages concise (2-3 sentences), calm, non-judgmental, and strictly tailored to this role's actual workplace environment.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                commScenarios: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      label: { type: Type.STRING },
                      description: { type: Type.STRING },
                      templates: {
                        type: Type.OBJECT,
                        properties: {
                          simple: {
                            type: Type.OBJECT,
                            properties: {
                              short: templateSchema,
                              email: templateSchema,
                            },
                            required: ['short', 'email'],
                          },
                          professional: {
                            type: Type.OBJECT,
                            properties: {
                              short: templateSchema,
                              email: templateSchema,
                            },
                            required: ['short', 'email'],
                          },
                        },
                        required: ['simple', 'professional'],
                      },
                    },
                    required: ['id', 'label', 'description', 'templates'],
                  },
                },
                simScenarios: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      title: { type: Type.STRING },
                      situation: { type: Type.STRING },
                      options: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            id: { type: Type.STRING },
                            label: { type: Type.STRING },
                            feedback: feedbackSchema,
                          },
                          required: ['id', 'label', 'feedback'],
                        },
                      },
                    },
                    required: ['id', 'title', 'situation', 'options'],
                  },
                },
              },
              required: ['commScenarios', 'simScenarios'],
            },
          },
        });

        const parsed = safeParseJsonObject(response.text ?? '{}') as {
          commScenarios?: unknown[];
          simScenarios?: unknown[];
        };

        const normalizeTemplate = (raw: unknown) => {
          const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
          return {
            subject: typeof obj.subject === 'string' && obj.subject.trim() ? obj.subject.trim() : 'Workplace Update',
            message: typeof obj.message === 'string' ? obj.message.trim() : '',
            whyItWorks: typeof obj.whyItWorks === 'string' ? obj.whyItWorks.trim() : '',
          };
        };

        const commScenarios = Array.isArray(parsed.commScenarios)
          ? parsed.commScenarios
              .slice(0, 6)
              .map((raw, idx) => {
                const item = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
                const tpl = (item.templates && typeof item.templates === 'object'
                  ? item.templates
                  : {}) as Record<string, unknown>;
                const simple = (tpl.simple && typeof tpl.simple === 'object'
                  ? tpl.simple
                  : {}) as Record<string, unknown>;
                const prof = (tpl.professional && typeof tpl.professional === 'object'
                  ? tpl.professional
                  : {}) as Record<string, unknown>;
                const simpleShort = normalizeTemplate(simple.short);
                const simpleEmail = normalizeTemplate(simple.email);
                const profShort = normalizeTemplate(prof.short);
                const profEmail = normalizeTemplate(prof.email);
                return {
                  id:
                    typeof item.id === 'string' && item.id.trim()
                      ? `${item.id.trim()}_${idx}`
                      : `ai_comm_${idx + 1}`,
                  label: typeof item.label === 'string' ? item.label.trim() : '',
                  description: typeof item.description === 'string' ? item.description.trim() : '',
                  templates: {
                    simple: { short: simpleShort, email: simpleEmail },
                    professional: { short: profShort, email: profEmail },
                  },
                };
              })
              .filter((item) => item.label && item.templates.simple.short.message)
          : [];

        const simScenarios = Array.isArray(parsed.simScenarios)
          ? parsed.simScenarios
              .slice(0, 6)
              .map((raw, idx) => {
                const item = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
                const rawOptions = Array.isArray(item.options) ? item.options : [];
                const options = rawOptions
                  .slice(0, 4)
                  .map((optRaw, oIdx) => {
                    const opt = (optRaw && typeof optRaw === 'object'
                      ? optRaw
                      : {}) as Record<string, unknown>;
                    const fb = (opt.feedback && typeof opt.feedback === 'object'
                      ? opt.feedback
                      : {}) as Record<string, unknown>;
                    return {
                      id:
                        typeof opt.id === 'string' && opt.id.trim()
                          ? `${opt.id.trim()}_${oIdx}`
                          : `opt_${oIdx + 1}`,
                      label: typeof opt.label === 'string' ? opt.label.trim() : '',
                      feedback: {
                        validationNote:
                          typeof fb.validationNote === 'string' ? fb.validationNote.trim() : '',
                        practicalEffects:
                          typeof fb.practicalEffects === 'string' ? fb.practicalEffects.trim() : '',
                        suggestedPhrase:
                          typeof fb.suggestedPhrase === 'string' ? fb.suggestedPhrase.trim() : '',
                        nextSteps: Array.isArray(fb.nextSteps)
                          ? fb.nextSteps
                              .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
                              .map((s) => s.trim())
                              .slice(0, 3)
                          : [],
                      },
                    };
                  })
                  .filter((opt) => opt.label && opt.feedback.validationNote);

                return {
                  id:
                    typeof item.id === 'string' && item.id.trim()
                      ? `${item.id.trim()}_${idx}`
                      : `ai_sim_${idx + 1}`,
                  title: typeof item.title === 'string' ? item.title.trim() : '',
                  situation: typeof item.situation === 'string' ? item.situation.trim() : '',
                  options,
                };
              })
              .filter((item) => item.title && item.situation && item.options.length > 0)
          : [];

        if (commScenarios.length === 0 || simScenarios.length === 0) {
          throw new Error('Could not generate personalized workplace scenarios.');
        }

        return { commScenarios, simScenarios };
      });

      res.json(result);
    } catch (error) {
      sendMappedError(res, error);
    }
  });

  // 7. Workplace Communication Helper — Customize Practical Workplace Messages
  app.post('/api/workplace/communicate', async (req: Request, res: Response) => {
    try {
      const {
        scenarioLabel,
        details,
        wordingStyle,
        format,
        language,
        simpleLanguage,
        jobPrepContext,
        targetJobTitle,
        industryLabel,
        rawDescriptionSnippet,
      } = req.body as {
        scenarioLabel: string;
        details?: string;
        wordingStyle: 'simple' | 'professional';
        format: 'short' | 'email';
        language: 'zh' | 'en' | 'ms';
        simpleLanguage?: boolean;
        jobPrepContext?: unknown;
        targetJobTitle?: string;
        industryLabel?: string;
        rawDescriptionSnippet?: string;
      };

      if (!scenarioLabel) {
        res.status(400).json({ error: 'Scenario is required.' });
        return;
      }

      const targetJob = sanitizeJobPrepContext(jobPrepContext);
      const grounding = buildWorkplaceGroundingBlock({
        targetJob,
        targetJobTitle,
        industryLabel,
        rawDescriptionSnippet,
      });

      const ai = getAiClient();
      const outputLang = resolvePromptLanguage(language, 'English', false);
      const toneRule =
        wordingStyle === 'simple'
          ? 'Use simple, direct, low-ambiguity wording.'
          : 'Use polite, standard professional workplace wording without vague idioms.';
      const formatRule =
        format === 'email'
          ? 'Include a clear Subject line, short greeting, 2-4 concise sentences, and polite sign-off.'
          : 'Write a concise 2-3 sentence message suitable for quick workplace chat, SMS, or brief spoken follow-up.';
      const simpleNote = simpleLanguage ? 'Keep vocabulary easy to read.' : '';

      const response = await generateWithRetryAndFallback(ai, {
        contents: `Scenario: ${truncateText(scenarioLabel, 200)}
${grounding.groundingText}
User details/context: ${truncateText(
          details?.trim() ||
            `No custom recipient/task entered — generate a practical, realistic example tailored to ${grounding.roleTitle}.`,
          700,
        )}
Language: ${outputLang}`,
        config: {
          systemInstruction: `Workplace Communication Helper for autistic employees working as "${grounding.roleTitle}"${
            grounding.industryText ? ` (${grounding.industryText})` : ''
          }. ${toneRule} ${formatRule} ${simpleNote} ${
            !grounding.isTechRole
              ? 'Strictly avoid IT/software/coding terms unless explicitly included in the user details.'
              : ''
          }`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subject: { type: Type.STRING },
              message: { type: Type.STRING },
              whyItWorks: { type: Type.STRING },
            },
            required: ['subject', 'message', 'whyItWorks'],
          },
        },
      });

      const parsed = safeParseJsonObject(response.text ?? '{}');
      assertNonEmptyFields(parsed, ['message']);
      res.json(parsed);
    } catch (error) {
      sendMappedError(res, error);
    }
  });

  // 8. Workplace Situation Simulator — Non-Judgmental Feedback on User Response
  app.post('/api/workplace/simulate', async (req: Request, res: Response) => {
    try {
      const {
        scenarioTitle,
        situation,
        userResponse,
        language,
        simpleLanguage,
        jobPrepContext,
        targetJobTitle,
        industryLabel,
        rawDescriptionSnippet,
      } = req.body as {
        scenarioTitle: string;
        situation: string;
        userResponse: string;
        language: 'zh' | 'en' | 'ms';
        simpleLanguage?: boolean;
        jobPrepContext?: unknown;
        targetJobTitle?: string;
        industryLabel?: string;
        rawDescriptionSnippet?: string;
      };

      if (!situation || !userResponse?.trim()) {
        res.status(400).json({ error: 'Please write or select a response first.' });
        return;
      }

      const targetJob = sanitizeJobPrepContext(jobPrepContext);
      const grounding = buildWorkplaceGroundingBlock({
        targetJob,
        targetJobTitle,
        industryLabel,
        rawDescriptionSnippet,
      });

      const ai = getAiClient();
      const outputLang = resolvePromptLanguage(language, 'English', false);
      const simpleNote = simpleLanguage ? 'Keep sentences short and easy to follow.' : '';

      const response = await generateWithRetryAndFallback(ai, {
        contents: `Scenario: ${truncateText(scenarioTitle, 150)}
Situation: ${truncateText(situation, 500)}
${grounding.groundingText}
User Response: ${truncateText(userResponse, 800)}
Language: ${outputLang}`,
        config: {
          systemInstruction: `Supportive, non-judgmental Workplace Coach for autistic employees working as "${grounding.roleTitle}"${
            grounding.industryText ? ` (${grounding.industryText})` : ''
          }. ${simpleNote}
${
  !grounding.isTechRole
    ? 'Keep all feedback, likely outcomes, and suggested phrasing 100% realistic for this specific non-IT workplace. Never introduce coding or IT jargon.'
    : 'Keep feedback realistic for this software/IT workplace.'
}
Acknowledge that multiple communication styles (written, direct, polite, step-by-step) can work well. Never shame or judge the user.
Return:
- validationNote: 1-2 encouraging sentences recognizing what makes sense in their response.
- practicalEffects: 1-2 realistic, calm observations on what likely happens next at work in this specific job.
- suggestedPhrase: 1 clear optional phrasing example they can reuse in this job setting.
- nextSteps: 2-3 short practical action steps.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              validationNote: { type: Type.STRING },
              practicalEffects: { type: Type.STRING },
              suggestedPhrase: { type: Type.STRING },
              nextSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['validationNote', 'practicalEffects', 'suggestedPhrase', 'nextSteps'],
          },
        },
      });

      const parsed = safeParseJsonObject(response.text ?? '{}');
      assertNonEmptyFields(parsed, ['validationNote']);
      res.json(parsed);
    } catch (error) {
      sendMappedError(res, error);
    }
  });

  // 9. Daily Workplace Checklist — Break Large Task Into Small Sub-Steps (and simplify further iteratively)
  app.post('/api/workplace/breakdown', async (req: Request, res: Response) => {
    try {
      const {
        taskTitle,
        description,
        existingSteps,
        targetJobTitle,
        industryLabel,
        jobPrepContext,
        language,
        simpleLanguage,
      } = req.body as {
        taskTitle: string;
        description?: string;
        existingSteps?: string[];
        targetJobTitle?: string;
        industryLabel?: string;
        jobPrepContext?: unknown;
        language: 'zh' | 'en' | 'ms';
        simpleLanguage?: boolean;
      };

      if (!taskTitle || !taskTitle.trim()) {
        res.status(400).json({ error: 'Task title is required.' });
        return;
      }

      const targetJob = sanitizeJobPrepContext(jobPrepContext);
      const roleTitle =
        targetJob?.jobTitle ||
        (typeof targetJobTitle === 'string' ? truncateText(targetJobTitle.trim(), 120) : '') ||
        '';
      const cleanIndustryLabel =
        typeof industryLabel === 'string' && industryLabel.trim()
          ? truncateText(industryLabel.trim(), 80)
          : '';

      const ai = getAiClient();
      const outputLang = resolvePromptLanguage(language, 'English', false);
      const cleanDescription =
        typeof description === 'string' && description.trim()
          ? truncateText(description.trim(), 300)
          : '';
      const cleanExistingSteps = Array.isArray(existingSteps)
        ? existingSteps
            .map((s) => (typeof s === 'string' ? s.trim() : ''))
            .filter(Boolean)
            .slice(0, 8)
        : [];
      const isIterativeSimplify = cleanExistingSteps.length > 0;

      const simpleNote = simpleLanguage
        ? 'Use very simple words and keep each step under 10 words.'
        : 'Use plain, easy-to-follow words (around 6-14 words per step).';

      const roleLine = roleTitle
        ? `Role: ${roleTitle}${cleanIndustryLabel ? ` (${cleanIndustryLabel})` : ''}\n`
        : '';
      const taskContext = cleanDescription
        ? `${roleLine}Original Task: ${truncateText(taskTitle.trim(), 240)}\nTask Details: ${cleanDescription}`
        : `${roleLine}Original Task: ${truncateText(taskTitle.trim(), 240)}`;

      const promptContents = isIterativeSimplify
        ? `${taskContext}

Current Simplified Steps:
${cleanExistingSteps.map((s, idx) => `${idx + 1}. ${truncateText(s, 140)}`).join('\n')}

Rewrite and simplify these steps into an EVEN SIMPLER, shorter, calmer set of 3-5 replacement steps in ${outputLang}.
Rules:
- Keep the exact same task goal from the Original Task.
- Make each step noticeably simpler and easier to start than the current steps.
- Return ONLY the new replacement list (do not repeat or append duplicates).`
        : `${taskContext}

Break this workplace task into 3-5 clear, calm, concrete micro-steps in ${outputLang}.`;

      const breakdownCacheKey = `breakdown:${JSON.stringify({
        taskTitle: taskTitle.trim(),
        description: cleanDescription,
        existingSteps: cleanExistingSteps,
        roleTitle,
        language,
        simpleLanguage: Boolean(simpleLanguage),
      })}`;

      const dedupedSteps = await withCoalescedCache(breakdownCacheKey, 5 * 60_000, async () => {
        const response = await generateWithRetryAndFallback(ai, {
          contents: promptContents,
          config: {
            systemInstruction: `Task breakdown assistant for autistic workers${
              roleTitle ? ` working as ${roleTitle}` : ''
            }. Each sub-step must be a single concrete action with no jargon or vague advice. Preserve the user's real task objective. Never duplicate steps. ${simpleNote}`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                subSteps: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['subSteps'],
            },
          },
        });

        const parsed = safeParseJsonObject(response.text ?? '{}') as { subSteps?: unknown };
        const rawList = Array.isArray(parsed.subSteps) ? parsed.subSteps : [];
        const seen = new Set<string>();
        const out: string[] = [];
        for (const item of rawList) {
          if (typeof item !== 'string') continue;
          const trimmed = item.trim();
          if (!trimmed) continue;
          const key = trimmed.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          out.push(trimmed);
        }
        if (out.length === 0) {
          throw new Error('Empty structured response received from AI model.');
        }
        return out;
      });

      res.json({ subSteps: dedupedSteps });
    } catch (error) {
      sendMappedError(res, error);
    }
  });

  // 10. Personalized Job Preparation — Ephemeral Document Text Extraction (PDF / DOCX / TXT)
  app.post('/api/job-prep/extract', async (req: Request, res: Response) => {
    try {
      const { fileName, fileBase64 } = req.body as {
        fileName?: string;
        fileBase64?: string;
      };

      if (typeof fileName !== 'string' || !fileName.trim() || typeof fileBase64 !== 'string' || !fileBase64.trim()) {
        res.status(400).json({ error: 'Please select a PDF, DOCX, or TXT file to upload.' });
        return;
      }

      const lowerName = fileName.trim().toLowerCase();
      const ext = lowerName.endsWith('.pdf')
        ? 'pdf'
        : lowerName.endsWith('.docx')
          ? 'docx'
          : lowerName.endsWith('.txt')
            ? 'txt'
            : null;

      if (!ext) {
        res.status(400).json({
          error: 'Unsupported file format. Please upload a PDF (.pdf), Word (.docx), or plain text (.txt) file, or paste the job description directly.',
        });
        return;
      }

      const cleanBase64 = fileBase64.includes(',') ? fileBase64.split(',').pop() || '' : fileBase64;
      const buffer = Buffer.from(cleanBase64, 'base64');
      const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

      if (buffer.length === 0) {
        res.status(400).json({ error: 'The uploaded file appears to be empty.' });
        return;
      }
      if (buffer.length > MAX_FILE_BYTES) {
        res.status(400).json({ error: 'File is too large. Maximum supported size is 5 MB.' });
        return;
      }

      let extractedRaw = '';
      if (ext === 'pdf') {
        const headerSample = buffer.subarray(0, 16).toString('latin1');
        if (!headerSample.includes('%PDF-')) {
          res.status(400).json({
            error: 'Invalid or corrupted PDF file. Please upload a valid PDF or paste the job description text.',
          });
          return;
        }
        const { extractText } = await import('unpdf');
        const pdfResult = await extractText(new Uint8Array(buffer), { mergePages: true });
        extractedRaw = Array.isArray(pdfResult.text) ? pdfResult.text.join('\n') : String(pdfResult.text || '');
      } else if (ext === 'docx') {
        if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b || buffer[2] !== 0x03 || buffer[3] !== 0x04) {
          res.status(400).json({
            error: 'Invalid or corrupted DOCX file. Please upload a valid .docx document or paste the job description text.',
          });
          return;
        }
        const mammoth = await import('mammoth');
        const docxResult = await mammoth.extractRawText({ buffer });
        extractedRaw = String(docxResult.value || '');
      } else {
        if (buffer.includes(0)) {
          res.status(400).json({ error: 'The uploaded TXT file contains binary data and could not be read as text.' });
          return;
        }
        extractedRaw = buffer.toString('utf8');
      }

      const normalized = extractedRaw
        .replace(/\r\n?/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      if (normalized.length < 20) {
        res.status(400).json({
          error: 'Could not extract readable text from this document (it may be empty or scanned as an image). Please paste the job description directly.',
        });
        return;
      }

      const MAX_TEXT_CHARS = 20000;
      const truncated = normalized.length > MAX_TEXT_CHARS;
      const text = truncated ? normalized.slice(0, MAX_TEXT_CHARS).trimEnd() : normalized;

      res.json({
        text,
        charCount: text.length,
        truncated,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not read document.';
      res.status(400).json({
        error: `Could not extract text from the uploaded file (${truncateText(msg, 120)}). Please try another file or paste the text directly.`,
      });
    }
  });

  // 11. Personalized Job Preparation — JD Analysis OR Title-Only General Guidance
  app.post('/api/job-prep/analyze', async (req: Request, res: Response) => {
    try {
      const { jobTitle, companyName, jobDescription, language, simpleLanguage } = req.body as {
        jobTitle?: string;
        companyName?: string;
        jobDescription?: string;
        language?: 'zh' | 'en' | 'ms';
        simpleLanguage?: boolean;
      };

      const cleanTitle = typeof jobTitle === 'string' ? truncateText(jobTitle.trim(), 120) : '';
      const cleanDesc = typeof jobDescription === 'string' ? jobDescription.trim() : '';
      const cleanCompany = typeof companyName === 'string' ? truncateText(companyName.trim(), 100) : '';

      const isTitleOnlyMode = cleanDesc.length === 0;
      if (isTitleOnlyMode && cleanTitle.length < 2) {
        res.status(400).json({
          error: 'Please enter the job you want (for example: Barista, Admin Assistant, Software Developer).',
        });
        return;
      }
      if (!isTitleOnlyMode && cleanDesc.length < 20) {
        res.status(400).json({
          error:
            'Your job description is very short. Please paste more details (at least 20 characters) or leave it blank to prepare using just your job title.',
        });
        return;
      }

      const ai = getAiClient();
      const outputLang = resolvePromptLanguage(language, 'Simple English', true);
      const simpleNote = simpleLanguage
        ? 'Extra-simple language mode is ON: keep every sentence very short and easy to read.'
        : 'Keep wording calm, clear, plain, and easy for beginners and autistic job seekers to read.';

      const prompt = isTitleOnlyMode
        ? `Output Language: ${outputLang}
Target Job Title (No Job Description Provided): ${cleanTitle}`
        : `Output Language: ${outputLang}
Job Title Provided: ${cleanTitle || '(Not provided — extract exact title if written in description)'}
${cleanCompany ? `Company Name Provided: ${cleanCompany}\n` : ''}
Job Description:
${truncateText(cleanDesc, 14000)}`;

      const systemInstruction = isTitleOnlyMode
        ? `You are a calm, supportive Career Guide for Edu2Employ. ${simpleNote}
GENERAL GUIDANCE MODE (USER DID NOT PROVIDE A JOB DESCRIPTION):
1. Provide helpful, beginner-friendly GENERAL preparation guidance based ONLY on the job title "${cleanTitle}".
2. NEVER pretend this came from a specific employer's job description or invent company-specific rules or degree requirements.
3. Return qualifications = [] and employerExpectations = [] so no specific employer requirements are invented.
4. Keep every bullet short (5-12 words) in plain everyday English (or the requested output language).
5. Fields to return:
   - inferredJobTitle: "${cleanTitle}"
   - jobResponsibilities: 3 to 5 everyday tasks a person usually does in this job.
   - requiredTechnicalSkills: 2 to 4 common practical skills useful for this job.
   - requiredSoftSkills: 2 to 3 helpful people/workplace skills for this job.
   - toolsAndTechnologies: 1 to 4 everyday tools commonly used in this job (or [] if none).
   - qualifications: []
   - employerExpectations: []
   - likelyInterviewTopics: 3 to 4 simple sample questions or topics an interviewer often asks for this job.
   - technicalTermsExplained: 0 to 3 tricky terms explained in plain words (return [] if none needed).
   - preparationPlan: 4 to 5 easy, practical first steps to prepare for this job.`
        : `You are an autism-friendly Career & Job Description Analyst for Edu2Employ. ${simpleNote}
STRICT GROUNDING RULES (CRITICAL — NEVER VIOLATE):
1. Extract ONLY requirements, skills, tools, qualifications, responsibilities, and expectations that are explicitly supported by the provided Job Description.
2. NEVER invent, guess, or add requirements, years of experience, programming languages, frameworks, degrees, or company expectations that do NOT appear in the text.
3. If any category has no information in the job description (for example, qualifications or soft skills are not mentioned), return an empty array [] for that field. Do NOT fill empty categories with guessed items or filler text.
4. Keep each item short, clear, and easy to read (1 short phrase or sentence per item). Preserve standard technical terms (e.g., Python, SQL, Git, Docker, REST API).
5. Also provide:
   - inferredJobTitle: if Job Title Provided was empty, extract the job title written in the description (or "" if not stated).
   - likelyInterviewTopics: 3 to 4 simple sample interview questions or topics based strictly on THIS job description.
   - technicalTermsExplained: 0 to 5 technical terms found in THIS job description explained in simple plain words (term + short meaning). Return [] if none need explanation.
   - preparationPlan: 4 to 6 simple, practical preparation steps tailored strictly to THIS job's stated skills and responsibilities.`;

      const analyzeCacheKey = `analyze:${JSON.stringify({
        cleanTitle,
        cleanDesc,
        language,
        simpleLanguage: Boolean(simpleLanguage),
      })}`;

      const analyzeResult = await withCoalescedCache(analyzeCacheKey, 10 * 60_000, async () => {
        const response = await generateWithRetryAndFallback(ai, {
          contents: prompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                inferredJobTitle: { type: Type.STRING },
                jobResponsibilities: { type: Type.ARRAY, items: { type: Type.STRING } },
                requiredTechnicalSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                requiredSoftSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                qualifications: { type: Type.ARRAY, items: { type: Type.STRING } },
                toolsAndTechnologies: { type: Type.ARRAY, items: { type: Type.STRING } },
                employerExpectations: { type: Type.ARRAY, items: { type: Type.STRING } },
                likelyInterviewTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
                technicalTermsExplained: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      term: { type: Type.STRING },
                      meaning: { type: Type.STRING },
                    },
                    required: ['term', 'meaning'],
                  },
                },
                preparationPlan: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: [
                'inferredJobTitle',
                'jobResponsibilities',
                'requiredTechnicalSkills',
                'requiredSoftSkills',
                'qualifications',
                'toolsAndTechnologies',
                'employerExpectations',
                'likelyInterviewTopics',
                'technicalTermsExplained',
                'preparationPlan',
              ],
            },
          },
        });

        const rawParsed = safeParseJsonObject(response.text ?? '{}');
        const rawTerms = Array.isArray(rawParsed.technicalTermsExplained)
          ? rawParsed.technicalTermsExplained
              .filter(
                (item): item is { term: string; meaning: string } =>
                  Boolean(item) &&
                  typeof (item as { term?: unknown }).term === 'string' &&
                  typeof (item as { meaning?: unknown }).meaning === 'string',
              )
              .map((item) => ({
                term: truncateText(item.term.trim(), 60),
                meaning: truncateText(item.meaning.trim(), 180),
              }))
              .filter((item) => item.term.length > 0 && item.meaning.length > 0)
              .slice(0, 6)
          : [];

        const inferredTitle =
          !cleanTitle && typeof rawParsed.inferredJobTitle === 'string'
            ? truncateText(rawParsed.inferredJobTitle.trim(), 120)
            : '';

        const prepPlanStrings = sanitizeStringArray(rawParsed.preparationPlan, 6, 180);

        return {
          inferredJobTitle: cleanTitle || inferredTitle,
          isGeneralGuidance: isTitleOnlyMode,
          analysis: {
            jobResponsibilities: sanitizeStringArray(rawParsed.jobResponsibilities, 8, 220),
            requiredTechnicalSkills: sanitizeStringArray(rawParsed.requiredTechnicalSkills, 10, 120),
            requiredSoftSkills: sanitizeStringArray(rawParsed.requiredSoftSkills, 8, 120),
            qualifications: isTitleOnlyMode
              ? []
              : sanitizeStringArray(rawParsed.qualifications, 8, 200),
            toolsAndTechnologies: sanitizeStringArray(rawParsed.toolsAndTechnologies, 12, 100),
            employerExpectations: isTitleOnlyMode
              ? []
              : sanitizeStringArray(rawParsed.employerExpectations, 8, 220),
            likelyInterviewTopics: sanitizeStringArray(rawParsed.likelyInterviewTopics, 5, 180),
            technicalTermsExplained: rawTerms,
          },
          preparationPlan: prepPlanStrings,
        };
      });

      res.json(analyzeResult);
    } catch (error) {
      sendMappedError(res, error);
    }
  });

  // Never fall through unmatched /api/* routes to SPA HTML
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const httpServer = http.createServer(app);
  const distPath = path.resolve(__dirname, 'dist');
  const indexHtmlPath = path.join(distPath, 'index.html');
  const isDevRunner =
    process.env.npm_lifecycle_event === 'dev' ||
    process.execArgv.some((arg) => arg.includes('tsx')) ||
    process.argv.some((arg) => arg.includes('tsx'));
  const useViteMiddleware = process.env.NODE_ENV !== 'production' && isDevRunner;

  // Vite dev middleware or static dist serving
  if (useViteMiddleware) {
    const { createServer: createViteServer } = await import('vite');
    const hmrEnabled = process.env.DISABLE_HMR !== 'true';
    const vite = await createViteServer({
      base: process.env.VITE_BASE_PATH || '/',
      server: {
        middlewareMode: true,
        hmr: hmrEnabled ? { server: httpServer } : false,
        ...(hmrEnabled ? {} : { ws: false }),
      },
      ...(hmrEnabled
        ? {}
        : {
            plugins: [
              {
                name: 'disable-vite-hmr-client-ws',
                enforce: 'post',
                transform(code, id) {
                  const normalizedId = id.replace(/\\/g, '/').split('?')[0];
                  if (normalizedId.endsWith('/vite/dist/client/client.mjs')) {
                    return code.replace(
                      'transport.connect(createHMRHandler(handleMessage));',
                      '/* HMR disabled: WebSocket connection skipped */',
                    );
                  }
                },
              },
            ],
          }),
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    if (!fs.existsSync(indexHtmlPath)) {
      console.warn(`Missing production bundle at ${indexHtmlPath}. Building dist bundle now...`);
      const { build } = await import('vite');
      await build({ root: __dirname });
    }
    const staticDist = express.static(distPath, {
      index: 'index.html',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith(`${path.sep}index.html`) || filePath.endsWith('/index.html')) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        } else if (filePath.includes(`${path.sep}assets${path.sep}`) || filePath.includes('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    });
    app.use('/Edu2Employ', staticDist);
    app.use(staticDist);
    app.get('*', (req: Request, res: Response) => {
      // Avoid returning HTML with 200 OK for missing static assets
      if (/\.(?:js|mjs|css|map|png|jpg|jpeg|svg|webp|avif|ico|woff2?|ttf|json|txt|xml|wasm|webm|wav|mp3|ogg)$/i.test(req.path)) {
        res.status(404).end();
        return;
      }
      if (!fs.existsSync(indexHtmlPath)) {
        console.error(`Missing production bundle at ${indexHtmlPath}. Run "npm run build" first.`);
        res.status(503).send('Application bundle not found.');
        return;
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(indexHtmlPath);
    });
  }

  httpServer.on('error', (err) => {
    console.error('HTTP server error:', err);
    process.exit(1);
  });

  const shutdown = () => {
    httpServer.close(() => {
      process.exit(0);
    });
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Edu2Employ server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
