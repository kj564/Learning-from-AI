/**
 * FSRS — Free Spaced Repetition Scheduler (FSRS-4.5), implemented from the
 * public specification.
 *
 * Source: open-spaced-repetition/awesome-fsrs wiki, "The Algorithm"
 * (github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm).
 * FSRS-4.5 = the FSRS v4 update rules + the revised forgetting curve
 * (DECAY = -0.5, FACTOR = 19/81) + the published FSRS-4.5 default
 * parameters below. This is an independent implementation of the published
 * math — NOT copied from pelajarin.ai (whose FSRS lives server-side and
 * was never observed).
 *
 * Model (DSR): each card carries Difficulty D in [1,10], Stability S
 * (days until retrievability drops to 90%), and Retrievability R.
 *
 * Grades (1-4): 1 Again / 2 Hard / 3 Good / 4 Easy.
 * Bimo UI labels map: Lupa -> Again, Susah -> Hard, Bisa -> Good,
 * Gampang -> Easy.
 */

export type FsrsRating = 1 | 2 | 3 | 4;

export const FSRS_RATING = {
  Again: 1,
  Hard: 2,
  Good: 3,
  Easy: 4,
} as const;

/** Published FSRS-4.5 default parameters (w[0..16]). */
export const FSRS_4_5_DEFAULT_PARAMS: readonly number[] = [
  0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474,
  0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755,
];

/** FSRS-4.5 forgetting-curve constants: R(t,S) = (1 + FACTOR*t/S)^DECAY. */
export const FSRS_FACTOR = 19 / 81;
export const FSRS_DECAY = -0.5;

export const FSRS_REQUEST_RETENTION = 0.9;
export const FSRS_MAX_INTERVAL_DAYS = 36500;

/** Learning steps for a brand-new card (minutes until next due). */
export const FSRS_NEW_CARD_STEPS_MINUTES: Record<FsrsRating, number> = {
  1: 1, // Again -> 1 minute (relearn)
  2: 5, // Hard -> 5 minutes
  3: 10, // Good -> 10 minutes
  4: 0, // Easy -> straight to the interval from initial stability
};

/**
 * Persisted per-card FSRS state. Stored as JSON in
 * Flashcard.fsrsStateJson — same keys the schema comment documents.
 */
export interface FsrsState {
  stability: number; // S, days until R drops to 90%
  difficulty: number; // D, 1..10
  retrievability: number; // R at the moment of the last review (0..1)
  lastReview: string; // ISO timestamp of the last review
  nextReview: string; // ISO timestamp when the card is due again
  reps: number; // total FSRS reviews
  lapses: number; // times rated Again
  intervalDays: number; // scheduled interval that produced nextReview
}

const DAY_MS = 24 * 60 * 60 * 1000;

function clampDifficulty(d: number): number {
  return Math.min(10, Math.max(1, d));
}

/** S0(G) = w[G-1] — initial stability after the first rating. */
export function initialStability(grade: FsrsRating): number {
  return FSRS_4_5_DEFAULT_PARAMS[grade - 1];
}

/**
 * D0(G) = w4 - (G-3)*w5, clamped to [1,10] — initial difficulty.
 * (FSRS v4 / 4.5 linear form; the exponential form arrived in FSRS-5.)
 */
export function initialDifficulty(grade: FsrsRating): number {
  const w = FSRS_4_5_DEFAULT_PARAMS;
  return clampDifficulty(w[4] - (grade - 3) * w[5]);
}

/**
 * D' = w7*D0(3) + (1-w7)*(D - w6*(G-3)), clamped to [1,10].
 * Mean reversion towards D0(3) = w4 avoids "ease hell".
 */
export function nextDifficulty(difficulty: number, grade: FsrsRating): number {
  const w = FSRS_4_5_DEFAULT_PARAMS;
  const d0Good = w[4];
  const raw = difficulty - w[6] * (grade - 3);
  return clampDifficulty(w[7] * d0Good + (1 - w[7]) * raw);
}

/** R(t,S) = (1 + FACTOR*t/S)^DECAY — retrievability t days after review. */
export function retrievability(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0;
  const t = Math.max(0, elapsedDays);
  return Math.pow(1 + (FSRS_FACTOR * t) / stability, FSRS_DECAY);
}

/** I(r,S) = S/FACTOR * (r^(1/DECAY) - 1) — interval for target retention. */
export function nextIntervalDays(stability: number, requestRetention: number = FSRS_REQUEST_RETENTION): number {
  const raw =
    (stability / FSRS_FACTOR) *
    (Math.pow(requestRetention, 1 / FSRS_DECAY) - 1);
  return Math.min(
    FSRS_MAX_INTERVAL_DAYS,
    Math.max(1, Math.round(raw)),
  );
}

/**
 * S'_r — stability after a successful review (Hard/Good/Easy):
 * S * (e^w8 * (11-D) * S^-w9 * (e^(w10*(1-R)) - 1) * w15[if Hard] *
 * w16[if Easy] + 1). D here is the NEW difficulty.
 */
export function nextRecallStability(
  newDifficulty: number,
  stability: number,
  recall: number,
  grade: Exclude<FsrsRating, 1>,
): number {
  const w = FSRS_4_5_DEFAULT_PARAMS;
  const hardPenalty = grade === 2 ? w[15] : 1;
  const easyBonus = grade === 4 ? w[16] : 1;
  const increase =
    Math.exp(w[8]) *
    (11 - newDifficulty) *
    Math.pow(stability, -w[9]) *
    (Math.exp(w[10] * (1 - recall)) - 1) *
    hardPenalty *
    easyBonus;
  // SInc >= 1 for a successful review; guard against float noise.
  return stability * Math.max(1, 1 + increase);
}

/**
 * S'_f — stability after forgetting (Again):
 * w11 * D^-w12 * ((S+1)^w13 - 1) * e^(w14*(1-R)). D is the NEW difficulty.
 * Capped at the pre-lapse stability: a lapse never increases stability.
 */
export function nextForgetStability(
  newDifficulty: number,
  stability: number,
  recall: number,
): number {
  const w = FSRS_4_5_DEFAULT_PARAMS;
  const s =
    w[11] *
    Math.pow(newDifficulty, -w[12]) *
    (Math.pow(stability + 1, w[13]) - 1) *
    Math.exp(w[14] * (1 - recall));
  return Math.min(stability, Math.max(0.01, s));
}

// ============================================================
// Grade parsing — accept every shape the client may send.
// ============================================================

const GRADE_ALIASES: Record<string, FsrsRating> = {
  '1': 1, '2': 2, '3': 3, '4': 4,
  again: 1, hard: 2, good: 3, easy: 4,
  lupa: 1, susah: 2, bisa: 3, gampang: 4,
  fail: 1, failed: 1, forgot: 1,
};

/**
 * Normalize a grade from a request body. Returns null when the value is
 * absent or not a recognized grade (caller decides: no grade = plain edit).
 */
export function parseGrade(value: unknown): FsrsRating | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 4) {
    return value as FsrsRating;
  }
  if (typeof value === 'string') {
    const key = value.trim().toLowerCase();
    return GRADE_ALIASES[key] ?? null;
  }
  return null;
}

/** Pull a grade out of a PATCH body, checking the known field names. */
export function gradeFromBody(body: Record<string, any>): FsrsRating | null {
  for (const field of ['grade', 'rating', 'review_grade', 'fsrs_rating']) {
    const g = parseGrade(body?.[field]);
    if (g !== null) return g;
  }
  return null;
}

export const GRADE_LABELS_ID: Record<FsrsRating, string> = {
  1: 'Lupa',
  2: 'Susah',
  3: 'Bisa',
  4: 'Gampang',
};

// ============================================================
// State (de)serialization — tolerant of missing/corrupt stored JSON.
// ============================================================

export function parseStoredState(json: string | null | undefined): FsrsState | null {
  if (!json) return null;
  try {
    const raw = JSON.parse(json) as Partial<FsrsState>;
    if (
      typeof raw.stability !== 'number' || !Number.isFinite(raw.stability) || raw.stability <= 0 ||
      typeof raw.difficulty !== 'number' || !Number.isFinite(raw.difficulty) ||
      typeof raw.lastReview !== 'string' || !raw.nextReview
    ) {
      return null;
    }
    return {
      stability: raw.stability,
      difficulty: clampDifficulty(raw.difficulty),
      retrievability:
        typeof raw.retrievability === 'number' && Number.isFinite(raw.retrievability)
          ? Math.min(1, Math.max(0, raw.retrievability))
          : 1,
      lastReview: raw.lastReview,
      nextReview: raw.nextReview,
      reps: typeof raw.reps === 'number' && raw.reps >= 0 ? Math.floor(raw.reps) : 0,
      lapses: typeof raw.lapses === 'number' && raw.lapses >= 0 ? Math.floor(raw.lapses) : 0,
      intervalDays:
        typeof raw.intervalDays === 'number' && Number.isFinite(raw.intervalDays)
          ? raw.intervalDays
          : 0,
    };
  } catch {
    return null;
  }
}

export function serializeState(state: FsrsState): string {
  return JSON.stringify(state);
}

// ============================================================
// Review — the single entry point for scheduling a card.
// ============================================================

/**
 * Compute the next FSRS state after a review with the given grade.
 * `now` defaults to the current time; pass it explicitly in tests.
 */
export function reviewCard(
  prev: FsrsState | null,
  grade: FsrsRating,
  now: Date = new Date(),
): FsrsState {
  const nowMs = now.getTime();

  // --- First review: no prior state, use initial S/D. ---
  if (!prev) {
    const stability = initialStability(grade);
    const difficulty = initialDifficulty(grade);
    const minutes = FSRS_NEW_CARD_STEPS_MINUTES[grade];
    const intervalDays =
      minutes > 0 ? minutes / (24 * 60) : nextIntervalDays(stability);
    const dueMs =
      minutes > 0 ? nowMs + minutes * 60 * 1000 : nowMs + intervalDays * DAY_MS;
    return {
      stability,
      difficulty,
      retrievability: 1,
      lastReview: now.toISOString(),
      nextReview: new Date(dueMs).toISOString(),
      reps: 1,
      lapses: grade === 1 ? 1 : 0,
      intervalDays: Math.round(intervalDays * 10000) / 10000,
    };
  }

  // --- Later review: R from elapsed time + previous stability. ---
  const lastReviewMs = Date.parse(prev.lastReview);
  const elapsedDays = Number.isFinite(lastReviewMs)
    ? Math.max(0, (nowMs - lastReviewMs) / DAY_MS)
    : 0;
  const recall = retrievability(elapsedDays, prev.stability);
  const difficulty = nextDifficulty(prev.difficulty, grade);

  let stability: number;
  let dueMs: number;
  let intervalDays: number;
  if (grade === 1) {
    // Lapse: stability drops (never above pre-lapse S), relearn in 1 minute.
    stability = nextForgetStability(difficulty, prev.stability, recall);
    intervalDays = 1 / (24 * 60);
    dueMs = nowMs + 60 * 1000;
  } else {
    stability = nextRecallStability(difficulty, prev.stability, recall, grade);
    intervalDays = nextIntervalDays(stability);
    dueMs = nowMs + intervalDays * DAY_MS;
  }

  return {
    stability: Math.round(stability * 10000) / 10000,
    difficulty: Math.round(difficulty * 100) / 100,
    retrievability: Math.round(recall * 10000) / 10000,
    lastReview: now.toISOString(),
    nextReview: new Date(dueMs).toISOString(),
    reps: prev.reps + 1,
    lapses: prev.lapses + (grade === 1 ? 1 : 0),
    intervalDays: Math.round(intervalDays * 10000) / 10000,
  };
}

/** Is the card due for review at `now`? Never-reviewed cards are due. */
export function isDue(state: FsrsState | null, now: Date = new Date()): boolean {
  if (!state) return true;
  return Date.parse(state.nextReview) <= now.getTime();
}

/** Short Indonesian label for an interval, for toasts ("10 menit", "3 hari"). */
export function describeInterval(state: FsrsState): string {
  const minutes = Math.round(
    (Date.parse(state.nextReview) - Date.parse(state.lastReview)) / 60000,
  );
  if (minutes < 60) return `${Math.max(1, minutes)} menit`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} jam`;
  const days = Math.round(minutes / (24 * 60));
  if (days < 30) return `${days} hari`;
  if (days < 365) return `${Math.round(days / 30)} bulan`;
  return `${(days / 365).toFixed(1)} tahun`;
}
