import { InterviewEvaluation, InterviewQuestion } from '../types';

export interface CompactTextResult {
  text: string;
  isTruncated: boolean;
}

function splitSentences(raw: string): string[] {
  const normalized = raw.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  const sentences: string[] = [];
  let start = 0;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1] ?? '';
    const prev = normalized[i - 1] ?? '';

    const isCjkEnd = ch === '。' || ch === '！' || ch === '？';
    const isAsciiEnd =
      (ch === '!' || ch === '?' || ch === '.') &&
      (next === '' || /\s/.test(next));

    // Avoid splitting decimal numbers like "4.5" or single-letter abbreviations like "e.g."
    const isDecimalDot = ch === '.' && /\d/.test(prev) && /\d/.test(next);
    const tailSnippet = normalized.slice(Math.max(0, i - 3), i + 1).toLowerCase();
    const isAbbrevDot =
      ch === '.' && (tailSnippet.endsWith('e.g.') || tailSnippet.endsWith('i.e.'));

    if ((isCjkEnd || isAsciiEnd) && !isDecimalDot && !isAbbrevDot) {
      const segment = normalized.slice(start, i + 1).trim();
      if (segment) {
        sentences.push(segment);
      }
      start = i + 1;
    }
  }

  const tail = normalized.slice(start).trim();
  if (tail) {
    sentences.push(tail);
  }

  return sentences;
}

function truncateCleanly(text: string, maxChars: number): CompactTextResult {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return { text: '', isTruncated: false };
  if (normalized.length <= maxChars) return { text: normalized, isTruncated: false };

  const slice = normalized.slice(0, Math.max(1, maxChars - 1)).trimEnd();
  const lastSpace = slice.lastIndexOf(' ');
  const trimmed =
    lastSpace > Math.floor(maxChars * 0.55) ? slice.slice(0, lastSpace).trimEnd() : slice;

  return {
    text: `${trimmed}…`,
    isTruncated: true,
  };
}

/**
 * Formats overall feedback locally to at most 1-2 short sentences without modifying saved data.
 */
export function formatCompactOverallFeedback(
  summary: string,
  maxSentences = 2,
  maxChars = 190,
): CompactTextResult {
  const normalized = (summary || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return { text: '', isTruncated: false };

  const sentences = splitSentences(normalized);
  if (sentences.length === 0) return { text: '', isTruncated: false };

  const selected = sentences.slice(0, Math.max(1, maxSentences)).join(' ').trim();
  const truncated = truncateCleanly(selected, maxChars);

  return {
    text: truncated.text,
    isTruncated: truncated.text !== normalized,
  };
}

/**
 * Condenses a single strength or improvement item into a concise 1-sentence/1-line summary.
 */
export function summarizeFeedbackPoint(
  point: string | undefined,
  maxChars = 135,
): CompactTextResult {
  const normalized = (point || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return { text: '', isTruncated: false };

  const sentences = splitSentences(normalized);
  const firstSentence = sentences[0] ?? normalized;
  const truncated = truncateCleanly(firstSentence, maxChars);

  return {
    text: truncated.text,
    isTruncated: truncated.text !== normalized,
  };
}

export interface CompactFeedbackViewModel {
  compactOverall: CompactTextResult;
  compactStrength: CompactTextResult;
  compactImprovement: CompactTextResult;
  strengths: string[];
  improvements: string[];
  primaryExample: string;
  secondaryExample: string;
  fullOverallSummary: string;
  keyConcepts: string[];
  structureSteps: string[];
}

export function buildCompactFeedbackViewModel(
  evaluation: InterviewEvaluation,
  question?: InterviewQuestion | null,
): CompactFeedbackViewModel {
  const fullOverallSummary = (evaluation.overallSummary || '').replace(/\s+/g, ' ').trim();
  const strengths = Array.isArray(evaluation.strengths)
    ? evaluation.strengths.map((s) => s.trim()).filter(Boolean)
    : [];
  const improvements = Array.isArray(evaluation.concreteImprovements)
    ? evaluation.concreteImprovements.map((s) => s.trim()).filter(Boolean)
    : [];

  const polished = (evaluation.polishedExample || '').trim();
  const suitable = (evaluation.suitableAnswer || '').trim();
  const primaryExample = polished || suitable;
  const secondaryExample = polished && suitable && suitable !== polished ? suitable : '';

  const compactOverall = formatCompactOverallFeedback(fullOverallSummary, 2, 190);
  const compactStrength = summarizeFeedbackPoint(strengths[0], 135);
  const compactImprovement = summarizeFeedbackPoint(improvements[0], 135);

  const keyConcepts = Array.isArray(question?.keyConcepts)
    ? question.keyConcepts.map((s) => s.trim()).filter(Boolean)
    : [];
  const structureSteps = Array.isArray(question?.structureSteps)
    ? question.structureSteps.map((s) => s.trim()).filter(Boolean)
    : [];

  return {
    compactOverall,
    compactStrength,
    compactImprovement,
    strengths,
    improvements,
    primaryExample,
    secondaryExample,
    fullOverallSummary,
    keyConcepts,
    structureSteps,
  };
}
