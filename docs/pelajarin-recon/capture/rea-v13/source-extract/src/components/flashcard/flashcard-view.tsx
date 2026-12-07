import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { RichText } from "@/components/ui/rich-text";
import { useI18n } from "@/i18n/provider";
import type { Flashcard } from "@/types/flashcard";

interface FlashcardViewProps {
	card: Flashcard;
	onRevealed?: () => void;
	/** every flip, in both directions, where onRevealed only fires on the reveal */
	onFlip?: (flipped: boolean) => void;
	/** when provided, the flip is controlled by the parent (e.g. keyboard-driven sessions) */
	flipped?: boolean;
	/** sizes the card to its content instead of the fixed 3:2 box */
	fluid?: boolean;
}

export function FlashcardView({ card, onRevealed, onFlip, flipped: controlledFlipped, fluid }: FlashcardViewProps) {
	const { messages } = useI18n();
	const [internalFlipped, setInternalFlipped] = useState(false);
	const flipped = controlledFlipped ?? internalFlipped;

	const handleFlip = () => {
		const next = !flipped;
		if (controlledFlipped === undefined) setInternalFlipped(next);
		onFlip?.(next);
		if (next) onRevealed?.();
	};

	return (
		<div className="perspective-[1000px] w-full">
			<motion.button
				type="button"
				onClick={handleFlip}
				animate={{ rotateY: flipped ? 180 : 0 }}
				transition={{ duration: 0.5, type: "spring", damping: 18 }}
				className={cn(
					"relative w-full rounded-3xl",
					fluid ? "min-h-[22rem]" : "aspect-[3/2]",
					"transform-style-preserve-3d cursor-pointer",
				)}
				style={{ transformStyle: "preserve-3d" }}
			>
				<CardFace side="front">
					<div className="text-xs font-semibold text-text-muted mb-3">
						{messages.studyTools.flashcards.page.card.question}
					</div>
					<div className="font-heading text-xl font-bold text-text-primary sm:text-2xl">
						<RichText content={card.question} />
					</div>
					<div className="absolute bottom-6 left-0 right-0 text-center text-xs text-text-muted">
						{messages.app.flashcards.clickToSeeAnswer}
					</div>
				</CardFace>
				<CardFace side="back">
					<div className="text-xs font-semibold text-text-muted mb-3">
						{messages.studyTools.flashcards.page.card.answer}
					</div>
					<div className="font-body text-base text-text-primary sm:text-lg leading-relaxed">
						<RichText content={card.answer} />
					</div>
				</CardFace>
			</motion.button>
		</div>
	);
}

interface CardFaceProps {
	side: "front" | "back";
	children: React.ReactNode;
}

function CardFace({ side, children }: CardFaceProps) {
	return (
		<div
			className={cn(
				"absolute inset-0 flex flex-col items-center justify-center text-center p-8",
				"rounded-3xl border-2 border-border bg-surface",
				"shadow-[0_4px_0_var(--color-border)]",
				side === "back" && "bg-primary-light/40",
			)}
			style={{
				backfaceVisibility: "hidden",
				transform: side === "back" ? "rotateY(180deg)" : "rotateY(0deg)",
			}}
		>
			{children}
		</div>
	);
}

export function FlashcardEmpty() {
	const { messages } = useI18n();
	return (
		<div className="rounded-3xl border-2 border-dashed border-border bg-surface-secondary/30 p-12 text-center">
			<div className="text-4xl mb-3">🎉</div>
			<h3 className="font-heading text-xl font-bold text-text-primary">
				{messages.app.flashcards.greatWork}
			</h3>
			<p className="mt-1 text-sm text-text-secondary">
				{messages.app.flashcards.nothingToReview}
			</p>
		</div>
	);
}

interface RatingButtonsProps {
	onRate: (rating: "again" | "hard" | "good" | "easy") => void;
	disabled?: boolean;
	/** real per-card FSRS intervals; when set they replace the static labels */
	intervals?: { again: string; hard: string; good: string; easy: string };
	/** renders the 1-4 shortcut under each interval, for surfaces that bind those keys */
	showKeys?: boolean;
}

export function RatingButtons({ onRate, disabled, intervals, showKeys }: RatingButtonsProps) {
	const { messages } = useI18n();
	const buttons = [
		{
			shortcut: "1",
			rating: "again" as const,
			label: messages.studyTools.flashcards.page.review.again,
			interval: intervals?.again ?? messages.app.flashcards.intervalAgain,
			variant: "destructive" as const,
		},
		{
			shortcut: "2",
			rating: "hard" as const,
			label: messages.studyTools.flashcards.page.review.hard,
			interval: intervals?.hard ?? messages.app.flashcards.intervalHard,
			variant: "secondary" as const,
		},
		{
			shortcut: "3",
			rating: "good" as const,
			label: messages.studyTools.flashcards.page.review.good,
			interval: intervals?.good ?? messages.app.flashcards.intervalGood,
			variant: "primary" as const,
		},
		{
			shortcut: "4",
			rating: "easy" as const,
			label: messages.studyTools.flashcards.page.review.easy,
			interval: intervals?.easy ?? messages.app.flashcards.intervalEasy,
			variant: "success" as const,
		},
	];

	const variantClasses = {
		destructive: "bg-error text-white shadow-[0_4px_0_var(--color-error-dark)]",
		secondary: "bg-secondary text-white shadow-[0_4px_0_var(--color-secondary-dark)]",
		primary: "bg-primary text-white shadow-[0_4px_0_var(--color-primary-dark)]",
		success: "bg-success text-white shadow-[0_4px_0_var(--color-success-dark)]",
	};

	return (
		<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
			{buttons.map((button) => (
				<motion.button
					key={button.rating}
					type="button"
					onClick={() => onRate(button.rating)}
					disabled={disabled}
					whileTap={{ y: 2, transition: { duration: 0.05 } }}
					className={cn(
						"flex flex-col items-center justify-center rounded-2xl px-4 py-4",
						"font-body font-semibold transition-all duration-100",
						"hover:brightness-105",
						"disabled:opacity-50 disabled:pointer-events-none",
						variantClasses[button.variant],
					)}
				>
					<span className="text-base">{button.label}</span>
					<span className="text-xs opacity-80 mt-0.5">{button.interval}</span>
					{showKeys && (
						<span className="mt-1 inline-flex h-[18px] w-[18px] items-center justify-center rounded-md bg-white/25 text-[10px] font-bold">
							{button.shortcut}
						</span>
					)}
				</motion.button>
			))}
		</div>
	);
}

interface ReviewProgressProps {
	current: number;
	total: number;
}

export function ReviewProgress({ current, total }: ReviewProgressProps) {
	const { messages } = useI18n();
	const percent = total > 0 ? (current / total) * 100 : 0;

	return (
		<div className="space-y-2">
			<div className="flex items-center justify-between text-xs">
				<span className="font-medium text-text-secondary">{messages.app.flashcards.progress}</span>
				<span className="text-text-muted">
					{current} / {total}
				</span>
			</div>
			<div className="h-2 w-full overflow-hidden rounded-full bg-surface-tertiary">
				<motion.div
					className="h-full bg-primary"
					initial={{ width: 0 }}
					animate={{ width: `${percent}%` }}
					transition={{ duration: 0.3 }}
				/>
			</div>
		</div>
	);
}

export { AnimatePresence };
