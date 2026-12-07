/**
 * Quiz grading helpers — pure functions, safe to import from both
 * server routes and client components (no server-only imports).
 *
 * Short-answer (SA) grading is keyword-based, not LLM-based:
 * - exact match (after normalization) → correct, score 1
 * - otherwise the fraction of expected keywords present in the answer
 *   decides: correct when at least half of the keywords match
 *   (a single-keyword question needs that keyword).
 *
 * This mirrors the `keywords` field that SA generation produces in
 * `src/lib/study-generator.ts`.
 */

/** Lowercase, trim, collapse whitespace, strip punctuation. */
export function normalizeAnswer(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[.,;:!?()"'`«»„“”]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ShortAnswerGrade {
  /** True when the answer counts as correct. */
  correct: boolean;
  /** 0..1 — 1 for exact match, otherwise matched-keyword fraction. */
  score: number;
  /** Keywords (lowercased) that were found in the answer. */
  matchedKeywords: string[];
  /** Keywords that were expected (lowercased, deduped). */
  expectedKeywords: string[];
}

/**
 * Grade a short answer against the expected answer + keywords.
 * `keywords` may be empty — then only an exact (normalized) match counts.
 */
export function gradeShortAnswer(
  userAnswer: string,
  expectedAnswer: string,
  keywords: string[] = [],
): ShortAnswerGrade {
  const normalizedUser = normalizeAnswer(userAnswer);
  const normalizedExpected = normalizeAnswer(expectedAnswer);

  const expectedKeywords = Array.from(
    new Set(
      (keywords || [])
        .map((k) => normalizeAnswer(k))
        .filter((k) => k.length > 0),
    ),
  );

  if (normalizedUser.length > 0 && normalizedUser === normalizedExpected) {
    return { correct: true, score: 1, matchedKeywords: expectedKeywords, expectedKeywords };
  }

  if (expectedKeywords.length === 0 || normalizedUser.length === 0) {
    return { correct: false, score: 0, matchedKeywords: [], expectedKeywords };
  }

  // Match a keyword when it appears as a whole word (or phrase) in the answer.
  const matchedKeywords = expectedKeywords.filter((kw) => {
    const re = new RegExp(`(^|\\s)${escapeRegExp(kw)}(\\s|$)`);
    return re.test(normalizedUser);
  });

  const score = matchedKeywords.length / expectedKeywords.length;
  // Half or more of the keywords → correct (single keyword must match).
  const correct = score >= 0.5;
  return { correct, score, matchedKeywords, expectedKeywords };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Grade a multiple-choice answer. `selected` is the option index the user
 * picked (or the option text); `options` is the full option list.
 */
export function gradeMultipleChoice(
  selected: number | string | null | undefined,
  options: string[],
  answer: string,
): boolean {
  if (selected === null || selected === undefined) return false;
  const picked =
    typeof selected === 'number' ? options[selected] : String(selected);
  if (!picked) return false;
  return normalizeAnswer(picked) === normalizeAnswer(answer);
}
