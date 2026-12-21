export type TtsLang = 'zh-CN' | 'zh-TW' | 'en-US' | 'ms-MY';

export interface TtsSegment {
  index: number;
  /** Original segment text preserving words and punctuation */
  text: string;
  /** Clean text passed to SpeechSynthesisUtterance */
  speechText: string;
  lang: TtsLang;
  pauseAfterMs: number;
}

export type TtsPlaybackStatus =
  | 'idle'
  | 'starting'
  | 'playing'
  | 'paused'
  | 'completed'
  | 'error';

export interface TtsVoiceInfo {
  name: string;
  lang: string;
  localService: boolean;
  default: boolean;
}

export interface TtsPlaybackState {
  activeKey: string | null;
  status: TtsPlaybackStatus;
  currentIndex: number;
  totalSegments: number;
  currentLang: TtsLang | null;
  currentSegmentText: string;
  selectedVoiceName: string | null;
  selectedVoiceLang: string | null;
  segments: TtsSegment[];
  error: string | null;
  warning: string | null;
}

// Strictly Traditional-only characters (never used in standard Simplified Chinese)
const TRADITIONAL_ONLY_REGEX =
  /[體語國學電腦軟網開選確驟測試問題錯誤資料記錄檔案練習環境溝請謝這來個們說會對時為專業實務經驗發維護統設帳碼點鈕頁瀏覽視執應該協幫給讓還邊裡後麼無與從進過連寫讀講聽見觀關門間條標準備畫圖節簡繁轉換數據庫處變狀態報檢評職履歷優顯隱儲複製貼刪編輯濾尋載輸傳]/g;

// Strictly Simplified-only characters (never used in standard Traditional Chinese)
const SIMPLIFIED_ONLY_REGEX =
  /[体语国学电脑软网开选确骤测试问题错误资记录档练习环沟请谢这来个们说会对时为专业实务经验发维护统设账码点钮页浏览视执应该协帮给让还边里后么无与从进过连写读讲听见观关门间条标准备画图节简转换数据库处变状态报检评职履历优显隐储复制贴删编辑滤寻载输传]/g;

const CJK_CHAR_REGEX = /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/;
const LATIN_CHAR_REGEX = /[A-Za-z]/;

const SENTENCE_END_PUNCT = new Set(['.', '。', '!', '！', '?', '？', ';', '；']);
const CLAUSE_PAUSE_PUNCT = new Set([',', '，', '、', ':', '：', '—']);
const CLOSING_PUNCT = new Set([')', '）', ']', '】', '"', '”', "'", '’', '》', '」']);

export function detectChineseVariant(
  text: string,
  fallback: 'zh-CN' | 'zh-TW' = 'zh-CN',
): 'zh-CN' | 'zh-TW' {
  const tradMatches = text.match(TRADITIONAL_ONLY_REGEX)?.length ?? 0;
  const simpMatches = text.match(SIMPLIFIED_ONLY_REGEX)?.length ?? 0;
  if (tradMatches > simpMatches) return 'zh-TW';
  if (simpMatches > tradMatches) return 'zh-CN';
  return fallback;
}

function getPauseMsForPunct(ch: string): number {
  if (SENTENCE_END_PUNCT.has(ch)) return 240;
  if (CLAUSE_PAUSE_PUNCT.has(ch)) return 120;
  return 0;
}

interface RawToken {
  type: 'zh' | 'en' | 'num' | 'space' | 'punct';
  value: string;
  hasNewline?: boolean;
}

function tokenizeMixedText(input: string): RawToken[] {
  const tokens: RawToken[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    const ch = input[i];

    // Whitespace
    if (/\s/.test(ch)) {
      let j = i + 1;
      while (j < len && /\s/.test(input[j])) j++;
      const value = input.slice(i, j);
      tokens.push({ type: 'space', value, hasNewline: value.includes('\n') });
      i = j;
      continue;
    }

    // CJK run
    if (CJK_CHAR_REGEX.test(ch)) {
      let j = i + 1;
      while (j < len && CJK_CHAR_REGEX.test(input[j])) j++;
      tokens.push({ type: 'zh', value: input.slice(i, j) });
      i = j;
      continue;
    }

    // English / technical identifier run (keeps Node.js, CI/CD, Wi-Fi, don't, C++, C# together)
    if (LATIN_CHAR_REGEX.test(ch)) {
      let j = i + 1;
      while (j < len) {
        const cur = input[j];
        if (/[A-Za-z0-9]/.test(cur)) {
          j++;
          continue;
        }
        if (
          (cur === "'" ||
            cur === '’' ||
            cur === '-' ||
            cur === '_' ||
            cur === '/' ||
            cur === '.' ||
            cur === '&') &&
          j + 1 < len &&
          /[A-Za-z0-9]/.test(input[j + 1])
        ) {
          j++;
          continue;
        }
        if ((cur === '+' || cur === '#') && (j === i + 1 || input[j - 1] === '+')) {
          j++;
          continue;
        }
        break;
      }
      tokens.push({ type: 'en', value: input.slice(i, j) });
      i = j;
      continue;
    }

    // Number / version run
    if (/[0-9]/.test(ch)) {
      let j = i + 1;
      while (j < len) {
        const cur = input[j];
        if (/[0-9]/.test(cur)) {
          j++;
          continue;
        }
        if (
          (cur === '.' || cur === ',' || cur === ':' || cur === '/' || cur === '-') &&
          j + 1 < len &&
          /[0-9]/.test(input[j + 1])
        ) {
          j++;
          continue;
        }
        if (cur === '%') {
          j++;
          break;
        }
        break;
      }
      tokens.push({ type: 'num', value: input.slice(i, j) });
      i = j;
      continue;
    }

    // Single punctuation or symbol
    tokens.push({ type: 'punct', value: ch });
    i++;
  }

  return tokens;
}

function cleanSpeechText(raw: string, lang: TtsLang): string {
  let out = raw.trim();
  if (lang === 'en-US' || lang === 'ms-MY') {
    out = out.replace(/^[，。！？；：、（）【】「」『』《》“”‘’]+/, '');
    out = out.replace(/[，。！？；：、（）【】「」『』《》“”‘’]+$/, '');
  }
  return out.replace(/\s+/g, ' ').trim();
}

function splitOverlongSegment(
  text: string,
  lang: TtsLang,
  pauseAfterMs: number,
): Array<{ text: string; pauseAfterMs: number }> {
  const isLatin = lang === 'en-US' || lang === 'ms-MY';
  const maxLen = isLatin ? 180 : 120;
  if (text.length <= maxLen) {
    return [{ text, pauseAfterMs }];
  }

  const parts: Array<{ text: string; pauseAfterMs: number }> = [];
  let remaining = text.trim();

  while (remaining.length > maxLen) {
    const windowStr = remaining.slice(0, maxLen);
    let cutIdx = -1;

    for (let k = windowStr.length - 1; k >= Math.floor(maxLen * 0.45); k--) {
      if (SENTENCE_END_PUNCT.has(windowStr[k]) || CLAUSE_PAUSE_PUNCT.has(windowStr[k])) {
        cutIdx = k + 1;
        break;
      }
    }

    if (cutIdx === -1 && isLatin) {
      const lastSpace = windowStr.lastIndexOf(' ');
      if (lastSpace > Math.floor(maxLen * 0.4)) {
        cutIdx = lastSpace;
      }
    }

    if (cutIdx === -1) {
      cutIdx = maxLen;
    }

    const head = remaining.slice(0, cutIdx).trim();
    const lastCh = head[head.length - 1] || '';
    if (head) {
      parts.push({
        text: head,
        pauseAfterMs: getPauseMsForPunct(lastCh) || 90,
      });
    }
    remaining = remaining.slice(cutIdx).trim();
  }

  if (remaining) {
    parts.push({ text: remaining, pauseAfterMs });
  }

  return parts;
}

/**
 * Segment mixed Chinese + English text into sequential speech segments
 * while preserving original order, sentence structure, and punctuation pauses.
 */
export function segmentMixedText(
  rawInput: string,
  fallbackLang: TtsLang = 'zh-CN',
): TtsSegment[] {
  const input = rawInput.replace(/\r\n/g, '\n').trim();
  if (!input) return [];

  const docZhFallback: 'zh-CN' | 'zh-TW' =
    fallbackLang === 'zh-TW' ? 'zh-TW' : detectChineseVariant(input, 'zh-CN');
  const hasAnyCjk = CJK_CHAR_REGEX.test(input);
  const latinLang: 'en-US' | 'ms-MY' =
    !hasAnyCjk && fallbackLang === 'ms-MY' ? 'ms-MY' : 'en-US';
  const docDefaultLang: TtsLang = hasAnyCjk ? docZhFallback : latinLang;

  const tokens = tokenizeMixedText(input);
  const rawSegments: Array<{ text: string; lang: TtsLang; pauseAfterMs: number }> = [];

  let currentText = '';
  let currentLang: TtsLang | null = null;
  let currentPause = 0;

  const flush = (extraPause = 0) => {
    const trimmed = currentText.trim();
    if (!trimmed) {
      currentText = '';
      currentLang = null;
      currentPause = 0;
      return;
    }
    const baseLang = currentLang ?? docDefaultLang;
    const resolvedLang: TtsLang =
      baseLang === 'en-US' || baseLang === 'ms-MY'
        ? baseLang
        : detectChineseVariant(trimmed, docZhFallback);
    rawSegments.push({
      text: trimmed,
      lang: resolvedLang,
      pauseAfterMs: Math.max(currentPause, extraPause),
    });
    currentText = '';
    currentLang = null;
    currentPause = 0;
  };

  const peekNextContentType = (fromIdx: number): 'zh' | 'en' | null => {
    for (let k = fromIdx + 1; k < tokens.length; k++) {
      if (tokens[k].type === 'zh') return 'zh';
      if (tokens[k].type === 'en') return 'en';
      if (tokens[k].type === 'space' && tokens[k].hasNewline) return null;
    }
    return null;
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];

    if (tok.type === 'space') {
      if (tok.hasNewline) {
        flush(320);
        continue;
      }
      const nextType = peekNextContentType(i);
      const isCurLatin = currentLang === 'en-US' || currentLang === 'ms-MY';
      if (isCurLatin && nextType === 'en' && currentText && !currentText.endsWith(' ')) {
        currentText += ' ';
      } else if (
        currentLang &&
        !isCurLatin &&
        nextType === 'zh' &&
        currentText &&
        !currentText.endsWith(' ')
      ) {
        const prevChar = currentText[currentText.length - 1];
        if (/[0-9A-Za-z]/.test(prevChar)) {
          currentText += ' ';
        }
      }
      continue;
    }

    if (tok.type === 'zh') {
      const segVariant = detectChineseVariant(tok.value, docZhFallback);
      if (currentLang === 'en-US' || currentLang === 'ms-MY') {
        flush(40);
      }
      if (!currentLang) currentLang = segVariant;
      currentPause = 0;
      currentText += tok.value;
      continue;
    }

    if (tok.type === 'en') {
      if (currentLang && currentLang !== latinLang) {
        flush(40);
      }
      if (!currentLang) currentLang = latinLang;
      currentPause = 0;
      currentText += tok.value;
      continue;
    }

    if (tok.type === 'num') {
      if (!currentLang) {
        const nextType = peekNextContentType(i);
        currentLang = nextType === 'zh' ? docZhFallback : nextType === 'en' ? latinLang : docDefaultLang;
      }
      currentPause = 0;
      if (
        currentText &&
        (currentLang === 'en-US' || currentLang === 'ms-MY') &&
        !currentText.endsWith(' ') &&
        /[A-Za-z]$/.test(currentText)
      ) {
        currentText += ' ';
      }
      currentText += tok.value;
      continue;
    }

    // Punctuation
    const p = tok.value;
    const pPause = getPauseMsForPunct(p);

    if (SENTENCE_END_PUNCT.has(p)) {
      currentText += p;
      flush(pPause);
      continue;
    }

    if (CLAUSE_PAUSE_PUNCT.has(p)) {
      currentText += p;
      const nextType = peekNextContentType(i);
      const currentKind = currentLang === 'en-US' || currentLang === 'ms-MY' ? 'en' : 'zh';
      if ((nextType && nextType !== currentKind) || currentText.length > 90) {
        flush(pPause);
      }
      continue;
    }

    if (CLOSING_PUNCT.has(p)) {
      currentText += p;
      continue;
    }

    if (!currentLang) {
      const nextType = peekNextContentType(i);
      currentLang = nextType === 'zh' ? docZhFallback : nextType === 'en' ? latinLang : docDefaultLang;
    }
    currentText += p;
  }

  flush(0);

  const finalSegments: TtsSegment[] = [];
  for (const seg of rawSegments) {
    const chunks = splitOverlongSegment(seg.text, seg.lang, seg.pauseAfterMs);
    for (const chunk of chunks) {
      const speechText = cleanSpeechText(chunk.text, seg.lang);
      if (!speechText) continue;
      finalSegments.push({
        index: finalSegments.length,
        text: chunk.text,
        speechText,
        lang: seg.lang,
        pauseAfterMs: chunk.pauseAfterMs,
      });
    }
  }

  return finalSegments;
}

function isChineseVoice(langNorm: string, nameLower: string): boolean {
  if (
    langNorm.startsWith('zh') ||
    langNorm.startsWith('cmn') ||
    langNorm.startsWith('yue')
  ) {
    return true;
  }
  return (
    nameLower.includes('chinese') ||
    nameLower.includes('mandarin') ||
    nameLower.includes('普通话') ||
    nameLower.includes('國語') ||
    nameLower.includes('中文')
  );
}

function isEnglishVoice(langNorm: string): boolean {
  return langNorm === 'en' || langNorm.startsWith('en-');
}

function isMalayVoice(langNorm: string, nameLower: string): boolean {
  return (
    langNorm === 'ms' ||
    langNorm.startsWith('ms-') ||
    nameLower.includes('malay') ||
    nameLower.includes('melayu')
  );
}

/**
 * STRICT voice selection:
 * Never assign an English voice to a Chinese segment (or vice versa).
 * Returns exactFamilyMatch=false and voice=null if no voice in that language family exists.
 */
export function selectBestVoice(
  voices: SpeechSynthesisVoice[],
  targetLang: TtsLang,
): { voice: SpeechSynthesisVoice | null; exactFamilyMatch: boolean } {
  if (!voices || voices.length === 0) {
    return { voice: null, exactFamilyMatch: false };
  }

  const normalized = voices.map((v) => ({
    v,
    lang: (v.lang || '').toLowerCase().replace(/_/g, '-'),
    name: (v.name || '').toLowerCase(),
  }));

  const scoreVoice = (item: (typeof normalized)[number]): number => {
    let score = -1;

    if (targetLang === 'en-US') {
      if (!isEnglishVoice(item.lang)) return -1;
      score = item.lang === 'en-us' ? 120 : 75;
    } else if (targetLang === 'ms-MY') {
      if (!isMalayVoice(item.lang, item.name)) return -1;
      score = item.lang === 'ms-my' ? 130 : 100;
    } else if (targetLang === 'zh-TW') {
      if (!isChineseVoice(item.lang, item.name)) return -1;
      if (
        item.lang === 'zh-tw' ||
        item.lang.includes('cmn-hant') ||
        item.lang.includes('zh-hant')
      ) {
        score = 130;
      } else if (item.lang === 'zh-hk' || item.lang.startsWith('yue')) {
        score = 80;
      } else if (
        item.lang === 'zh-cn' ||
        item.lang.includes('cmn-hans') ||
        item.lang.includes('zh-hans')
      ) {
        score = 70;
      } else {
        score = 60;
      }
    } else {
      // zh-CN
      if (!isChineseVoice(item.lang, item.name)) return -1;
      if (
        item.lang === 'zh-cn' ||
        item.lang.includes('cmn-hans') ||
        item.lang.includes('zh-hans')
      ) {
        score = 130;
      } else if (item.lang === 'zh-sg' || item.lang === 'zh') {
        score = 100;
      } else if (
        item.lang === 'zh-tw' ||
        item.lang.includes('cmn-hant') ||
        item.lang.includes('zh-hant')
      ) {
        score = 85;
      } else if (item.lang === 'zh-hk' || item.lang.startsWith('yue')) {
        score = 45;
      } else {
        score = 60;
      }
    }

    if (
      item.name.includes('natural') ||
      item.name.includes('neural') ||
      item.name.includes('google') ||
      item.name.includes('xiaoxiao') ||
      item.name.includes('yunxi') ||
      item.name.includes('tingting') ||
      item.name.includes('meijia')
    ) {
      score += 20;
    }
    if (item.v.localService) score += 8;
    if (item.v.default) score += 5;
    return score;
  };

  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -1;

  for (const item of normalized) {
    const sc = scoreVoice(item);
    if (sc > bestScore) {
      bestScore = sc;
      best = item.v;
    }
  }

  if (best) {
    return { voice: best, exactFamilyMatch: true };
  }

  // Strictly refuse cross-language fallback so an English voice is never assigned to Chinese text
  return { voice: null, exactFamilyMatch: false };
}

export function inspectAvailableVoices(voices: SpeechSynthesisVoice[]): {
  all: TtsVoiceInfo[];
  chinese: TtsVoiceInfo[];
  english: TtsVoiceInfo[];
  malay: TtsVoiceInfo[];
  bestZhCn: TtsVoiceInfo | null;
  bestZhTw: TtsVoiceInfo | null;
  bestEnUs: TtsVoiceInfo | null;
  bestMsMy: TtsVoiceInfo | null;
} {
  const toInfo = (v: SpeechSynthesisVoice): TtsVoiceInfo => ({
    name: v.name,
    lang: v.lang,
    localService: Boolean(v.localService),
    default: Boolean(v.default),
  });

  const all = voices.map(toInfo);
  const chinese = voices
    .filter((v) =>
      isChineseVoice((v.lang || '').toLowerCase().replace(/_/g, '-'), (v.name || '').toLowerCase()),
    )
    .map(toInfo);
  const english = voices
    .filter((v) => isEnglishVoice((v.lang || '').toLowerCase().replace(/_/g, '-')))
    .map(toInfo);
  const malay = voices
    .filter((v) =>
      isMalayVoice((v.lang || '').toLowerCase().replace(/_/g, '-'), (v.name || '').toLowerCase()),
    )
    .map(toInfo);

  const zhCn = selectBestVoice(voices, 'zh-CN').voice;
  const zhTw = selectBestVoice(voices, 'zh-TW').voice;
  const enUs = selectBestVoice(voices, 'en-US').voice;
  const msMy = selectBestVoice(voices, 'ms-MY').voice;

  return {
    all,
    chinese,
    english,
    malay,
    bestZhCn: zhCn ? toInfo(zhCn) : null,
    bestZhTw: zhTw ? toInfo(zhTw) : null,
    bestEnUs: enUs ? toInfo(enUs) : null,
    bestMsMy: msMy ? toInfo(msMy) : null,
  };
}

export function isTtsSupported(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      Boolean(window.speechSynthesis) &&
      typeof window.speechSynthesis.getVoices === 'function' &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    );
  } catch {
    return false;
  }
}

export async function waitForVoices(timeoutMs = 1500): Promise<SpeechSynthesisVoice[]> {
  if (!isTtsSupported()) return [];
  const synth = window.speechSynthesis;
  const immediate = synth.getVoices();
  if (immediate.length > 0) return immediate;

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      synth.removeEventListener?.('voiceschanged', onVoicesChanged);
      resolve(synth.getVoices());
    };
    const onVoicesChanged = () => {
      if (synth.getVoices().length > 0) {
        finish();
      }
    };
    synth.addEventListener?.('voiceschanged', onVoicesChanged);
    window.setTimeout(finish, timeoutMs);
  });
}

type TtsListener = (state: TtsPlaybackState) => void;

class MixedTtsController {
  private state: TtsPlaybackState = {
    activeKey: null,
    status: 'idle',
    currentIndex: 0,
    totalSegments: 0,
    currentLang: null,
    currentSegmentText: '',
    selectedVoiceName: null,
    selectedVoiceLang: null,
    segments: [],
    error: null,
    warning: null,
  };

  private listeners = new Set<TtsListener>();
  private sessionId = 0;
  private pauseTimerId: number | null = null;
  private cancelSettleTimerId: number | null = null;
  private startWatchdogId: number | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private lastText = '';
  private lastFallbackLang: TtsLang = 'zh-CN';
  private lastRate?: number;
  private cachedVoices: SpeechSynthesisVoice[] = [];
  private voicesListenerBound = false;

  constructor() {
    if (isTtsSupported()) {
      this.bindVoicesListener();
    }
  }

  private bindVoicesListener() {
    if (this.voicesListenerBound || !isTtsSupported()) return;
    this.voicesListenerBound = true;
    try {
      this.cachedVoices = window.speechSynthesis.getVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        try {
          this.cachedVoices = window.speechSynthesis.getVoices();
          console.log(
            '[Edu2Employ TTS] voiceschanged fired:',
            this.cachedVoices.map((v) => `${v.name} (${v.lang})`),
          );
        } catch {
          // ignore voice list refresh error
        }
      });
    } catch {
      this.cachedVoices = [];
    }
  }

  public getState(): TtsPlaybackState {
    return this.state;
  }

  public subscribe(listener: TtsListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(partial: Partial<TtsPlaybackState>) {
    this.state = { ...this.state, ...partial };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  private clearTimers() {
    if (this.pauseTimerId !== null) {
      window.clearTimeout(this.pauseTimerId);
      this.pauseTimerId = null;
    }
    if (this.cancelSettleTimerId !== null) {
      window.clearTimeout(this.cancelSettleTimerId);
      this.cancelSettleTimerId = null;
    }
    if (this.startWatchdogId !== null) {
      window.clearTimeout(this.startWatchdogId);
      this.startWatchdogId = null;
    }
  }

  public stop(clearActiveKey = true) {
    console.log('[Edu2Employ TTS] stop() called, canceling playback queue');
    this.sessionId += 1;
    this.clearTimers();
    this.activeUtterance = null;
    if (isTtsSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
    this.emit({
      activeKey: clearActiveKey ? null : this.state.activeKey,
      status: 'idle',
      currentIndex: 0,
      currentLang: null,
      currentSegmentText: '',
      selectedVoiceName: null,
      selectedVoiceLang: null,
      error: null,
      warning: null,
    });
  }

  public pause() {
    if (this.state.status !== 'playing' || !isTtsSupported()) return;
    this.clearTimers();
    try {
      if (window.speechSynthesis.speaking) {
        window.speechSynthesis.pause();
      }
    } catch {
      // Fallback handled on resume
    }
    console.log('[Edu2Employ TTS] paused at segment', this.state.currentIndex + 1);
    this.emit({ status: 'paused' });
  }

  public resume() {
    if (this.state.status !== 'paused' || !isTtsSupported()) return;
    console.log('[Edu2Employ TTS] resuming at segment', this.state.currentIndex + 1);

    try {
      if (window.speechSynthesis.paused && window.speechSynthesis.speaking) {
        this.emit({ status: 'playing', error: null });
        window.speechSynthesis.resume();
        return;
      }
    } catch {
      // Fall through to re-speak current segment
    }

    const sid = this.sessionId;
    this.speakSegmentAt(this.state.currentIndex, sid, this.lastRate);
  }

  public async retry(): Promise<void> {
    if (!this.lastText) return;
    await this.play(this.lastText, {
      key: this.state.activeKey ?? 'default',
      fallbackLang: this.lastFallbackLang,
      rate: this.lastRate,
    });
  }

  public async play(
    text: string,
    options?: {
      key?: string;
      fallbackLang?: 'zh' | 'en' | 'ms' | TtsLang;
      rate?: number;
    },
  ): Promise<void> {
    const key = options?.key ?? 'default';
    const rawFallback = options?.fallbackLang ?? 'zh';
    const fallbackLang: TtsLang =
      rawFallback === 'en' || rawFallback === 'en-US'
        ? 'en-US'
        : rawFallback === 'ms' || rawFallback === 'ms-MY'
          ? 'ms-MY'
          : rawFallback === 'zh-TW'
            ? 'zh-TW'
            : 'zh-CN';

    if (!isTtsSupported()) {
      const msg =
        fallbackLang === 'en-US'
          ? 'Speech synthesis is not supported in this browser.'
          : fallbackLang === 'ms-MY'
            ? 'Sintesis suara tidak disokong dalam pelayar ini (Web Speech API).'
            : '当前浏览器不支持语音朗读（Web Speech API）。';
      console.error('[Edu2Employ TTS]', msg);
      this.emit({
        activeKey: key,
        status: 'error',
        error: msg,
      });
      return;
    }

    const trimmed = text.trim();
    if (!trimmed) return;

    const wasActive = window.speechSynthesis.speaking || window.speechSynthesis.pending;
    this.sessionId += 1;
    const currentSession = this.sessionId;
    this.clearTimers();
    this.activeUtterance = null;
    try {
      window.speechSynthesis.cancel();
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch {
      // ignore
    }

    this.lastText = trimmed;
    this.lastFallbackLang = fallbackLang;
    this.lastRate = options?.rate;

    const segments = segmentMixedText(trimmed, fallbackLang);
    console.log('[Edu2Employ TTS] Original text:', trimmed);
    console.log(
      '[Edu2Employ TTS] Generated segments:',
      segments.map((s) => ({
        index: s.index,
        lang: s.lang,
        text: s.text,
        speechText: s.speechText,
        pauseAfterMs: s.pauseAfterMs,
      })),
    );
    if (segments.length === 0) return;

    this.bindVoicesListener();
    const voices = await waitForVoices(1500);
    if (currentSession !== this.sessionId) return;
    this.cachedVoices = voices;

    const voiceReport = inspectAvailableVoices(voices);
    console.log(
      '[Edu2Employ TTS] Available voices:',
      voiceReport.all.map((v) => `${v.name} [${v.lang}]`),
    );
    console.log(
      '[Edu2Employ TTS] Chinese voices available:',
      voiceReport.chinese.map((v) => `${v.name} [${v.lang}]`),
    );
    console.log(
      '[Edu2Employ TTS] English voices available:',
      voiceReport.english.map((v) => `${v.name} [${v.lang}]`),
    );
    console.log(
      '[Edu2Employ TTS] Malay voices available:',
      voiceReport.malay.map((v) => `${v.name} [${v.lang}]`),
    );

    const needsZh = segments.some((s) => s.lang === 'zh-CN' || s.lang === 'zh-TW');
    const needsEn = segments.some((s) => s.lang === 'en-US');
    const needsMs = segments.some((s) => s.lang === 'ms-MY');
    let playbackWarning: string | null = null;

    // Strictly validate voice availability when browser populated its voice list
    if (voices.length > 0) {
      const zhAvailableLangs =
        voiceReport.chinese.map((v) => `${v.name} (${v.lang})`).join(', ') || 'none';
      const allAvailableLangs =
        Array.from(new Set(voiceReport.all.map((v) => v.lang))).join(', ') || 'none';

      if (needsZh && voiceReport.chinese.length === 0) {
        const errMsg =
          fallbackLang === 'en-US'
            ? `No Chinese voice (zh-CN / zh-TW) is available in this browser. Available Chinese voices: none. Installed voice languages: ${allAvailableLangs}.`
            : fallbackLang === 'ms-MY'
              ? `Suara Bahasa Cina (zh-CN / zh-TW) tiada dalam pelayar ini. Bahasa suara tersedia: ${allAvailableLangs}.`
              : `当前浏览器未检测到可用的中文语音包（zh-CN / zh-TW）。可用中文语音：无。当前已安装的语音语言：${allAvailableLangs}。请在系统或浏览器语音设置中安装中文语音后重试。`;
        console.error('[Edu2Employ TTS] Missing Chinese voice:', errMsg);
        this.emit({
          activeKey: key,
          status: 'error',
          currentIndex: 0,
          totalSegments: segments.length,
          currentLang: segments[0].lang,
          currentSegmentText: segments[0].text,
          selectedVoiceName: null,
          selectedVoiceLang: null,
          segments,
          error: errMsg,
          warning: null,
        });
        return;
      }

      if (needsEn && voiceReport.english.length === 0) {
        const errMsg =
          fallbackLang === 'en-US'
            ? `No English voice (en-US) is available in this browser. Available Chinese voices: ${zhAvailableLangs}. Installed voice languages: ${allAvailableLangs}.`
            : fallbackLang === 'ms-MY'
              ? `Suara Bahasa Inggeris (en-US) tiada dalam pelayar ini. Bahasa suara tersedia: ${allAvailableLangs}.`
              : `当前浏览器未检测到可用的英文语音包（en-US）。当前已安装的语音语言：${allAvailableLangs}。`;
        console.error('[Edu2Employ TTS] Missing English voice:', errMsg);
        this.emit({
          activeKey: key,
          status: 'error',
          currentIndex: 0,
          totalSegments: segments.length,
          currentLang: segments[0].lang,
          currentSegmentText: segments[0].text,
          selectedVoiceName: null,
          selectedVoiceLang: null,
          segments,
          error: errMsg,
          warning: null,
        });
        return;
      }

      if (needsMs && voiceReport.malay.length === 0) {
        if (voiceReport.english.length === 0) {
          const errMsg = `Tiada suara Bahasa Melayu (ms-MY) atau sandaran ditemui dalam pelayar ini. Bahasa tersedia: ${allAvailableLangs}.`;
          console.error('[Edu2Employ TTS] Missing Malay voice and fallback:', errMsg);
          this.emit({
            activeKey: key,
            status: 'error',
            currentIndex: 0,
            totalSegments: segments.length,
            currentLang: segments[0].lang,
            currentSegmentText: segments[0].text,
            selectedVoiceName: null,
            selectedVoiceLang: null,
            segments,
            error: errMsg,
            warning: null,
          });
          return;
        }
        playbackWarning =
          fallbackLang === 'ms-MY'
            ? 'Suara Bahasa Melayu (ms-MY) tidak dipasang pada pelayar ini; menggunakan suara sandaran sementara.'
            : 'Malay voice (ms-MY) not installed; using fallback Latin voice.';
      }
    }

    // Do NOT mark as 'playing' yet — start in 'starting' until actual utter.onstart fires
    this.emit({
      activeKey: key,
      status: 'starting',
      currentIndex: 0,
      totalSegments: segments.length,
      currentLang: segments[0].lang,
      currentSegmentText: segments[0].text,
      selectedVoiceName: null,
      selectedVoiceLang: null,
      segments,
      error: null,
      warning: playbackWarning,
    });

    if (wasActive) {
      // Allow Chromium's async cancel() to settle so it doesn't cancel the next speak() call
      this.cancelSettleTimerId = window.setTimeout(() => {
        this.cancelSettleTimerId = null;
        if (currentSession !== this.sessionId) return;
        this.speakSegmentAt(0, currentSession, options?.rate);
      }, 60);
    } else {
      this.speakSegmentAt(0, currentSession, options?.rate);
    }
  }

  public async replay(): Promise<void> {
    if (!this.lastText) return;
    await this.play(this.lastText, {
      key: this.state.activeKey ?? 'default',
      fallbackLang: this.lastFallbackLang,
      rate: this.lastRate,
    });
  }

  private speakSegmentAt(idx: number, sid: number, rateOverride?: number) {
    if (sid !== this.sessionId) return;

    const segments = this.state.segments;
    if (idx >= segments.length) {
      this.activeUtterance = null;
      this.emit({
        status: 'completed',
        currentIndex: segments.length,
        currentLang: null,
        currentSegmentText: '',
      });
      return;
    }

    const seg = segments[idx];
    const voices =
      this.cachedVoices.length > 0 ? this.cachedVoices : window.speechSynthesis.getVoices();
    let { voice, exactFamilyMatch } = selectBestVoice(voices, seg.lang);

    // For Malay (Latin script), allow graceful fallback to an English voice if ms-MY isn't installed
    if (voices.length > 0 && !exactFamilyMatch && seg.lang === 'ms-MY') {
      const enFallback = selectBestVoice(voices, 'en-US');
      if (enFallback.voice) {
        voice = enFallback.voice;
        exactFamilyMatch = true;
      }
    }

    // Double guard: if voices list is populated and target family is missing, fail loudly
    if (voices.length > 0 && !exactFamilyMatch) {
      const avail = Array.from(new Set(voices.map((v) => v.lang))).join(', ') || 'none';
      const msg =
        this.lastFallbackLang === 'en-US'
          ? `No matching voice found for ${seg.lang}. Available voice languages: ${avail}.`
          : this.lastFallbackLang === 'ms-MY'
            ? `Tiada suara sepadan ditemui untuk ${seg.lang}. Bahasa suara tersedia: ${avail}.`
            : `未找到匹配 ${seg.lang} 的语音包。当前可用语音语言：${avail}。`;
      console.error('[Edu2Employ TTS] Voice mismatch guard triggered:', msg);
      this.emit({ status: 'error', error: msg });
      return;
    }

    const utter = new SpeechSynthesisUtterance(seg.speechText);
    utter.lang = voice?.lang || seg.lang;
    if (voice) {
      utter.voice = voice;
    }
    utter.rate = rateOverride ?? (seg.lang === 'en-US' || seg.lang === 'ms-MY' ? 0.94 : 0.96);

    console.log(
      `[Edu2Employ TTS] Preparing segment ${idx + 1}/${segments.length}: lang=${seg.lang}, speechText="${seg.speechText}", selectedVoice=${voice ? `${voice.name} (${voice.lang})` : 'system-default-by-lang'}`,
    );

    // Keep strong reference so Chromium doesn't GC the utterance mid-playback
    this.activeUtterance = utter;
    let segmentStarted = false;

    this.emit({
      status: 'starting',
      currentIndex: idx,
      currentLang: seg.lang,
      currentSegmentText: seg.text,
      selectedVoiceName: voice?.name ?? null,
      selectedVoiceLang: voice?.lang ?? seg.lang,
    });

    if (this.startWatchdogId !== null) {
      window.clearTimeout(this.startWatchdogId);
      this.startWatchdogId = null;
    }

    // Watchdog: if utter.onstart never fires within 4000ms, report real failure instead of faking playback
    this.startWatchdogId = window.setTimeout(() => {
      this.startWatchdogId = null;
      if (sid !== this.sessionId || segmentStarted || this.state.status === 'paused') return;
      const errMsg =
        this.lastFallbackLang === 'en-US'
          ? `Audio did not start for ${seg.lang} (voice: ${voice?.name || 'none'}). Your browser or OS speech engine may be blocked or missing this voice.`
          : this.lastFallbackLang === 'ms-MY'
            ? `Audio gagal dimulakan untuk ${seg.lang} (suara: ${voice?.name || 'tiada'}). Enjin suara pelayar mungkin disekat atau tiada suara dipasang.`
            : `语音未能启动（${seg.lang}，语音：${voice?.name || '无'}）。浏览器或系统语音引擎可能未响应或缺少该语言语音包。`;
      console.error('[Edu2Employ TTS] onstart watchdog timeout:', errMsg);
      this.activeUtterance = null;
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
      this.emit({ status: 'error', error: errMsg });
    }, 4000);

    const advanceToNext = () => {
      if (sid !== this.sessionId) return;
      if (this.state.status === 'paused') return;

      const nextIdx = idx + 1;
      if (nextIdx >= segments.length) {
        this.activeUtterance = null;
        this.emit({
          status: 'completed',
          currentIndex: segments.length,
          currentLang: null,
          currentSegmentText: '',
        });
        return;
      }

      if (seg.pauseAfterMs > 0) {
        this.pauseTimerId = window.setTimeout(() => {
          this.pauseTimerId = null;
          if (sid !== this.sessionId || this.state.status === 'paused') return;
          this.speakSegmentAt(nextIdx, sid, rateOverride);
        }, seg.pauseAfterMs);
      } else {
        this.speakSegmentAt(nextIdx, sid, rateOverride);
      }
    };

    utter.onstart = () => {
      if (sid !== this.sessionId) return;
      segmentStarted = true;
      if (this.startWatchdogId !== null) {
        window.clearTimeout(this.startWatchdogId);
        this.startWatchdogId = null;
      }
      console.log(
        `[Edu2Employ TTS] onstart fired for segment ${idx + 1}/${segments.length} (${seg.lang}, voice=${voice?.name || utter.lang})`,
      );
      this.emit({
        status: 'playing',
        currentIndex: idx,
        currentLang: seg.lang,
        currentSegmentText: seg.text,
        selectedVoiceName: voice?.name ?? null,
        selectedVoiceLang: voice?.lang ?? seg.lang,
      });
    };

    utter.onend = () => {
      if (sid !== this.sessionId) return;
      if (this.startWatchdogId !== null) {
        window.clearTimeout(this.startWatchdogId);
        this.startWatchdogId = null;
      }
      console.log(
        `[Edu2Employ TTS] onend fired for segment ${idx + 1}/${segments.length} (started=${segmentStarted})`,
      );
      if (!segmentStarted) {
        const silentFailMsg =
          this.lastFallbackLang === 'en-US'
            ? `Browser ended ${seg.lang} speech without playing audio (voice: ${voice?.name || 'none'}).`
            : this.lastFallbackLang === 'ms-MY'
              ? `Pelayar menamatkan bacaan ${seg.lang} tanpa memainkan bunyi (suara: ${voice?.name || 'tiada'}).`
              : `浏览器在未实际播放声音的情况下结束了 ${seg.lang} 朗读（语音：${voice?.name || '无'}）。`;
        console.error('[Edu2Employ TTS] Silent skip detected:', silentFailMsg);
        this.activeUtterance = null;
        this.emit({ status: 'error', error: silentFailMsg });
        return;
      }
      advanceToNext();
    };

    utter.onerror = (event: SpeechSynthesisErrorEvent) => {
      if (sid !== this.sessionId) return;
      if (this.startWatchdogId !== null) {
        window.clearTimeout(this.startWatchdogId);
        this.startWatchdogId = null;
      }
      const errCode = event?.error || 'unknown';
      console.error(
        `[Edu2Employ TTS] onerror fired for segment ${idx + 1}/${segments.length}: error="${errCode}"`,
      );
      if (errCode === 'canceled' || errCode === 'interrupted') return;

      this.activeUtterance = null;
      this.clearTimers();
      this.emit({
        status: 'error',
        error:
          this.lastFallbackLang === 'en-US'
            ? `Voice playback failed for ${seg.lang} (${errCode}).`
            : this.lastFallbackLang === 'ms-MY'
              ? `Main balik suara gagal untuk ${seg.lang} (${errCode}).`
              : `语音播放失败（${seg.lang}，错误码：${errCode}）。`,
      });
    };

    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      console.log(`[Edu2Employ TTS] Calling speechSynthesis.speak() for segment ${idx + 1}`);
      window.speechSynthesis.speak(utter);
    } catch (err) {
      if (sid !== this.sessionId) return;
      if (this.startWatchdogId !== null) {
        window.clearTimeout(this.startWatchdogId);
        this.startWatchdogId = null;
      }
      console.error('[Edu2Employ TTS] speechSynthesis.speak() threw:', err);
      this.activeUtterance = null;
      this.emit({
        status: 'error',
        error:
          this.lastFallbackLang === 'en-US'
            ? 'Unable to start browser speech playback.'
            : this.lastFallbackLang === 'ms-MY'
              ? 'Tidak dapat memulakan main balik suara pelayar.'
              : '无法启动浏览器语音朗读。',
      });
    }
  }
}

export const ttsController = new MixedTtsController();
