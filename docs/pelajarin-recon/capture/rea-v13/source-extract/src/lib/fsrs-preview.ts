import { fsrs, generatorParameters, createEmptyCard, Rating, type Card, type Grade } from "ts-fsrs";
import type { Flashcard, FlashcardProgress } from "@/types/flashcard";

type RatingKey = "again" | "hard" | "good" | "easy";
const RATING_MAP: Record<RatingKey, Grade> = {
	again: Rating.Again,
	hard: Rating.Hard,
	good: Rating.Good,
	easy: Rating.Easy,
};

// MUST match the backend (api-new/src/lib/fsrs.ts): FSRS-6, learning steps, 0.9 retention.
const f = fsrs(generatorParameters({ enable_short_term: true, request_retention: 0.9 }));

export interface RatingIntervals {
	again: string;
	hard: string;
	good: string;
	easy: string;
}

/** Rebuild an FSRS Card from a flashcard's stored progress (or a fresh one when unreviewed). */
function toFsrsCard(card: Flashcard, now: Date): Card {
	const base = createEmptyCard(now);
	const p = card.progress;
	if (!p || p.stability == null || p.difficulty == null) return base;
	return {
		...base,
		due: p.next_review ? new Date(p.next_review) : now,
		stability: p.stability,
		difficulty: p.difficulty,
		scheduled_days: p.scheduled_days,
		reps: p.repetitions,
		lapses: p.lapses,
		state: p.state as Card["state"],
		last_review: p.last_reviewed ? new Date(p.last_reviewed) : undefined,
	};
}

/** Compact human label for how far away a due date is: "<1m", "10m", "1h", "3d", "2mo". */
export function formatDueShort(due: Date, now: Date): string {
	const mins = Math.round((due.getTime() - now.getTime()) / 60000);
	if (mins < 1) return "<1m";
	if (mins < 60) return `${mins}m`;
	const hours = Math.round(mins / 60);
	if (hours < 24) return `${hours}h`;
	const days = Math.round(hours / 24);
	if (days < 30) return `${days}d`;
	const months = Math.round(days / 30);
	if (months < 12) return `${months}mo`;
	return `${Math.round(months / 12)}y`;
}

/** The next interval each rating would produce for this card — shown on the review buttons. */
export function previewIntervals(card: Flashcard, now: Date = new Date()): RatingIntervals {
	const fsrsCard = toFsrsCard(card, now);
	const record = f.repeat(fsrsCard, now);
	return {
		again: formatDueShort(record[Rating.Again].card.due, now),
		hard: formatDueShort(record[Rating.Hard].card.due, now),
		good: formatDueShort(record[Rating.Good].card.due, now),
		easy: formatDueShort(record[Rating.Easy].card.due, now),
	};
}

/**
 * Locally schedule a card for a rating (same config as the backend), returning the new due
 * date + the projected progress. Used to drive the in-session learning-step re-queue
 * optimistically without waiting for the server round-trip.
 */
export function schedule(card: Flashcard, rating: RatingKey, now: Date = new Date()): { due: Date; progress: FlashcardProgress } {
	const nc = f.next(toFsrsCard(card, now), now, RATING_MAP[rating]).card;
	return {
		due: nc.due,
		progress: {
			ease_factor: card.progress?.ease_factor ?? 2.5,
			interval: nc.scheduled_days,
			repetitions: nc.reps,
			next_review: nc.due.toISOString(),
			last_reviewed: now.toISOString(),
			stability: nc.stability,
			difficulty: nc.difficulty,
			state: nc.state as number,
			lapses: nc.lapses,
			scheduled_days: nc.scheduled_days,
		},
	};
}

/** A card is due when it's never been reviewed or its next_review has passed. */
export function isDue(card: Flashcard, now: Date = new Date()): boolean {
	const p = card.progress;
	if (!p) return true;
	return !p.next_review || new Date(p.next_review) <= now;
}
