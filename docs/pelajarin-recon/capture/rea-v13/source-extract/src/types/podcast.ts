export type PodcastHostId = "pai" | "kiko" | "bolu" | "meli";
export type PodcastLang = "id" | "en";
export const PODCAST_LENGTHS = [3, 7] as const;
export type PodcastLength = (typeof PODCAST_LENGTHS)[number];
export type PodcastStyle = "podcast" | "skit";
export type VoiceLanguage = "id" | "en" | "auto";
export type PodcastStatus = "queued" | "scripting" | "synthesizing" | "ready" | "failed";
/** Ngobrol mendalam / Ringkas */
export type PodcastFormat = "deep_dive" | "brief";
export type PodcastChapterStatus = "pending" | "writing" | "ready";

/** One bab of the lesson as a stretch of the episode; it can be ready before the rest. */
export interface PodcastChapter {
	idx: number;
	title: string;
	start_seconds: number | null;
	status: PodcastChapterStatus;
}

export interface PodcastTurn {
	idx: number;
	host: PodcastHostId;
	text: string;
	start_seconds: number | null;
	duration_seconds: number | null;
	/** which of `Podcast.chapters` this turn belongs to */
	chapter_idx?: number;
}

export interface Podcast {
	id: string;
	lesson_id: string;
	hosts: readonly [PodcastHostId, PodcastHostId];
	prompt: string;
	length_minutes: PodcastLength;
	language: PodcastLang;
	style?: PodcastStyle;
	voice_language?: VoiceLanguage | null;
	status: PodcastStatus;
	duration_seconds: number | null;
	error_code: string | null;
	created_at: string;
	turns: readonly PodcastTurn[];
	/* ── optional until the API ships them (docs/podcast/api-contract.md) ── */
	format?: PodcastFormat;
	/** the bab the episode covers; null or missing = the whole lesson */
	chapter_ids?: readonly string[] | null;
	chapters?: readonly PodcastChapter[];
	/** 0–100 while it is being made */
	progress?: number;
	/** how many seconds from the start can already be played while later bab are still being made */
	ready_seconds?: number | null;
}

export type PodcastInterruptionStatus = "thinking" | "ready" | "failed";

export interface PodcastInterruption {
	id: string;
	at_seconds: number;
	host: PodcastHostId;
	question: string;
	answer: string;
	duration_seconds: number | null;
	status: PodcastInterruptionStatus;
	error_code: string | null;
	created_at: string;
}

export interface NewInterruption {
	question: string;
	at_seconds: number;
}

export interface PodcastWithJob extends Podcast {
	job_id: string;
}

export interface PodcastAudioUrl {
	url: string;
	expires_in: number;
}

export interface NewPodcast {
	hosts: readonly [PodcastHostId, PodcastHostId];
	prompt: string;
	length_minutes: PodcastLength;
	language: PodcastLang;
	style?: PodcastStyle;
	voice_language?: VoiceLanguage;
	format?: PodcastFormat;
	chapter_ids?: readonly string[] | null;
}

export const isPodcastReady = (e: Pick<Podcast, "status">): boolean => e.status === "ready";
export const isPodcastFailed = (e: Pick<Podcast, "status">): boolean => e.status === "failed";
export const isPodcastWorking = (e: Pick<Podcast, "status">): boolean =>
	e.status === "queued" || e.status === "scripting" || e.status === "synthesizing";
