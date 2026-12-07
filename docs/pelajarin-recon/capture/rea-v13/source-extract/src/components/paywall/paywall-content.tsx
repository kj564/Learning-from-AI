import type { PaywallReason, PaywallMeta } from "@/contexts/paywall-context";
import type { IconName } from "@/components/ui/icon";
import type { Dictionary } from "@/i18n/dictionaries";

export interface PaywallContent {
	icon: IconName;
	title: string;
	description: string;
	bullets: string[];
	ctaLabel: string;
	planTitle?: string;
	checkoutHref?: string;
}

type LimitFeature = keyof Dictionary["app"]["paywall"]["planLimitFeatures"];

const isLimitFeature = (feature: string | undefined): feature is LimitFeature => feature === "voice" || feature === "podcast" || feature === "exam_prediction";

const TEMPLATES: Record<
	PaywallReason,
	(meta: PaywallMeta, messages: Dictionary) => PaywallContent
> = {
	note_limit: (_meta, messages) => ({
		icon: "sparkle",
		title: messages.app.paywall.noteLimitTitle,
		description: messages.app.paywall.noteLimitDescription,
		bullets: [
			messages.app.paywall.noteLimitBullet1,
			messages.app.paywall.noteLimitBullet2,
			messages.app.paywall.noteLimitBullet3,
		],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	podcast_locked: (_meta, messages) => ({
		icon: "mic",
		title: messages.app.paywall.podcastLockedTitle,
		description: messages.app.paywall.podcastLockedDescription,
		bullets: [
			messages.app.paywall.podcastLockedBullet1,
			messages.app.paywall.podcastLockedBullet2,
			messages.app.paywall.podcastLockedBullet3,
		],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	chapter_generate_limit: (_meta, messages) => ({
		icon: "book-open",
		title: messages.app.paywall.chapterGenerateLimitTitle,
		description: messages.app.paywall.chapterGenerateLimitDescription,
		bullets: [
			messages.app.paywall.chapterGenerateLimitBullet1,
			messages.app.paywall.chapterGenerateLimitBullet2,
			messages.app.paywall.chapterGenerateLimitBullet3,
		],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	chapter_locked: (_meta, messages) => ({
		icon: "crown",
		title: messages.app.paywall.chapterLockedTitle,
		description: messages.app.paywall.chapterLockedDescription,
		bullets: [
			messages.app.paywall.chapterLockedBullet1,
			messages.app.paywall.chapterLockedBullet2,
			messages.app.paywall.chapterLockedBullet3,
		],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	flashcard_count_locked: (meta, messages) => ({
		icon: "card-flip",
		title: messages.app.paywall.flashcardCountLockedTitle.replace(
			"{count}",
			String(meta.count ?? messages.app.paywall.moreFallback),
		),
		description: messages.app.paywall.flashcardCountLockedDescription,
		bullets: [
			messages.app.paywall.flashcardCountLockedBullet1,
			messages.app.paywall.flashcardCountLockedBullet2,
			messages.app.paywall.flashcardCountLockedBullet3,
		],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	flashcard_regenerate: (_meta, messages) => ({
		icon: "arrow-counterclockwise",
		title: messages.app.paywall.flashcardRegenerateTitle,
		description: messages.app.paywall.flashcardRegenerateDescription,
		bullets: [
			messages.app.paywall.flashcardRegenerateBullet1,
			messages.app.paywall.flashcardRegenerateBullet2,
			messages.app.paywall.flashcardRegenerateBullet3,
		],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	flashcard_locked_card: (_meta, messages) => ({
		icon: "card-flip",
		title: messages.app.paywall.flashcardLockedCardTitle,
		description: messages.app.paywall.flashcardLockedCardDescription,
		bullets: [
			messages.app.paywall.flashcardLockedCardBullet1,
			messages.app.paywall.flashcardLockedCardBullet2,
			messages.app.paywall.flashcardLockedCardBullet3,
		],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	flashcard_manual_blocked: (_meta, messages) => ({
		icon: "add",
		title: messages.app.paywall.flashcardManualBlockedTitle,
		description: messages.app.paywall.flashcardManualBlockedDescription,
		bullets: [
			messages.app.paywall.flashcardManualBlockedBullet1,
			messages.app.paywall.flashcardManualBlockedBullet2,
			messages.app.paywall.flashcardManualBlockedBullet3,
		],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	quiz_manual_blocked: (_meta, messages) => ({
		icon: "add",
		title: messages.app.paywall.quizManualBlockedTitle,
		description: messages.app.paywall.quizManualBlockedDescription,
		bullets: [
			messages.app.paywall.quizManualBlockedBullet1,
			messages.app.paywall.quizManualBlockedBullet2,
			messages.app.paywall.quizManualBlockedBullet3,
		],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	quiz_count_locked: (meta, messages) => ({
		icon: "chat",
		title: messages.app.paywall.quizCountLockedTitle.replace(
			"{count}",
			String(meta.count ?? messages.app.paywall.moreFallback),
		),
		description: messages.app.paywall.quizCountLockedDescription,
		bullets: [
			messages.app.paywall.quizCountLockedBullet1,
			messages.app.paywall.quizCountLockedBullet2,
			messages.app.paywall.quizCountLockedBullet3,
		],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	quiz_regenerate: (_meta, messages) => ({
		icon: "arrow-counterclockwise",
		title: messages.app.paywall.quizRegenerateTitle,
		description: messages.app.paywall.quizRegenerateDescription,
		bullets: [
			messages.app.paywall.quizRegenerateBullet1,
			messages.app.paywall.quizRegenerateBullet2,
			messages.app.paywall.quizRegenerateBullet3,
		],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	quiz_locked_question: (_meta, messages) => ({
		icon: "chat",
		title: messages.app.paywall.quizLockedQuestionTitle,
		description: messages.app.paywall.quizLockedQuestionDescription,
		bullets: [
			messages.app.paywall.quizLockedQuestionBullet1,
			messages.app.paywall.quizLockedQuestionBullet2,
			messages.app.paywall.quizLockedQuestionBullet3,
		],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	quiz_settings_locked: (_meta, messages) => ({
		icon: "chat",
		title: messages.app.paywall.quizSettingsLockedTitle,
		description: messages.app.paywall.quizSettingsLockedDescription,
		bullets: [
			messages.app.paywall.quizSettingsLockedBullet1,
			messages.app.paywall.quizSettingsLockedBullet2,
			messages.app.paywall.quizSettingsLockedBullet3,
		],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	plan_limit: (meta, messages) => {
		const copy = messages.app.paywall;
		const feature = isLimitFeature(meta.feature) ? meta.feature : "voice";
		const date = meta.resetLabel ?? copy.planLimitSoon;
		return {
			icon: feature === "exam_prediction" ? "target" : "mic",
			title: copy.planLimitTitle.replace("{feature}", copy.planLimitFeatures[feature]),
			description: copy.planLimitDescription.replace("{date}", date),
			bullets: [copy.planLimitBullet1, copy.planLimitBullet2, copy.planLimitBullet3],
			ctaLabel: copy.planLimitCta,
			planTitle: copy.planLimitPlan,
			checkoutHref: "/checkout?tier=max",
		};
	},
	tanya_voice: (_meta, messages) => ({
		icon: "mic",
		title: messages.app.paywall.tanyaVoiceTitle,
		description: messages.app.paywall.tanyaVoiceDescription,
		bullets: [messages.app.paywall.tanyaVoiceBullet1, messages.app.paywall.tanyaVoiceBullet2, messages.app.paywall.tanyaVoiceBullet3],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	papan: (_meta, messages) => ({
		icon: "edit",
		title: messages.proGate.paywall.papan.title,
		description: messages.proGate.paywall.papan.description,
		bullets: [...messages.proGate.paywall.papan.bullets],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	flashcard_drill: (_meta, messages) => ({
		icon: "card-flip",
		title: messages.proGate.paywall.flashcardDrill.title,
		description: messages.proGate.paywall.flashcardDrill.description,
		bullets: [...messages.proGate.paywall.flashcardDrill.bullets],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	mabar_players: (_meta, messages) => ({
		icon: "people-team",
		title: messages.app.paywall.mabarPlayersTitle,
		description: messages.app.paywall.mabarPlayersDescription,
		bullets: [messages.app.paywall.mabarPlayersBullet1, messages.app.paywall.mabarPlayersBullet2, messages.app.paywall.mabarPlayersBullet3],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	mabar_generate: (_meta, messages) => ({
		icon: "sparkle",
		title: messages.app.paywall.mabarGenerateTitle,
		description: messages.app.paywall.mabarGenerateDescription,
		bullets: [messages.app.paywall.mabarGenerateBullet1, messages.app.paywall.mabarGenerateBullet2, messages.app.paywall.mabarGenerateBullet3],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	chat_blocked: (_meta, messages) => ({
		icon: "sparkle",
		title: messages.app.paywall.chatBlockedTitle,
		description: messages.app.paywall.chatBlockedDescription,
		bullets: [
			messages.app.paywall.chatBlockedBullet1,
			messages.app.paywall.chatBlockedBullet2,
			messages.app.paywall.chatBlockedBullet3,
		],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	exam_results_locked: (_meta, messages) => ({
		icon: "trophy",
		title: messages.app.paywall.examResultsLockedTitle,
		description: messages.app.paywall.examResultsLockedDescription,
		bullets: [
			messages.app.paywall.examResultsLockedBullet1,
			messages.app.paywall.examResultsLockedBullet2,
			messages.app.paywall.examResultsLockedBullet3,
		],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	chat_limit: (_meta, messages) => ({
		icon: "sparkle",
		title: messages.app.paywall.chatLimitTitle,
		description: messages.app.paywall.chatLimitDescription,
		bullets: [
			messages.app.paywall.chatLimitBullet1,
			messages.app.paywall.chatLimitBullet2,
			messages.app.paywall.chatLimitBullet3,
		],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
	exam_limit: (_meta, messages) => ({
		icon: "trophy",
		title: messages.app.paywall.examLimitTitle,
		description: messages.app.paywall.examLimitDescription,
		bullets: [
			messages.app.paywall.examLimitBullet1,
			messages.app.paywall.examLimitBullet2,
			messages.app.paywall.examLimitBullet3,
		],
		ctaLabel: messages.pricing.plans.pro.buttonText,
	}),
};

export function getPaywallContent(
	reason: PaywallReason,
	meta: PaywallMeta = {},
	messages: Dictionary,
): PaywallContent {
	return TEMPLATES[reason](meta, messages);
}
