export interface FlashcardRating {
	quality: number;
	interval: number;
	repetitions: number;
	easeFactor: number;
	nextReview: Date;
}

export interface FlashcardState {
	interval: number;
	repetitions: number;
	easeFactor: number;
}

const MIN_EASE_FACTOR = 1.3;

export function calculateSRS(
	quality: number,
	state: FlashcardState,
): FlashcardRating {
	let { interval, repetitions, easeFactor } = state;

	if (quality < 3) {
		repetitions = 0;
		interval = 1;
		easeFactor = Math.max(MIN_EASE_FACTOR, easeFactor - 0.2);
	} else {
		if (repetitions === 0) {
			interval = 1;
		} else if (repetitions === 1) {
			interval = 6;
		} else {
			interval = Math.round(interval * easeFactor);
		}

		repetitions += 1;
		easeFactor = Math.max(
			MIN_EASE_FACTOR,
			easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)),
		);
	}

	const nextReview = new Date();
	nextReview.setDate(nextReview.getDate() + interval);

	return {
		quality,
		interval,
		repetitions,
		easeFactor,
		nextReview,
	};
}

export function qualityFromRating(rating: "again" | "hard" | "good" | "easy"): number {
	switch (rating) {
		case "again":
			return 0;
		case "hard":
			return 2;
		case "good":
			return 3;
		case "easy":
			return 5;
	}
}
