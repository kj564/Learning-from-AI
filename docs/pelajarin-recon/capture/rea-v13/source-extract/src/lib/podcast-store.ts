import { useSyncExternalStore } from "react";
import {
	isPodcastReady,
	PODCAST_LENGTHS,
	type NewPodcast,
	type Podcast,
	type PodcastHostId,
	type PodcastLang,
	type PodcastLength,
	type PodcastStyle,
} from "@/types/podcast";

export type HostId = PodcastHostId;
export type { NewPodcast, Podcast, PodcastLang, PodcastLength, PodcastStyle };
export { PODCAST_LENGTHS };
export const PODCAST_SPEEDS = [1, 1.25, 1.5, 2, 0.75] as const;
export const PROMPT_MAX = 200;

interface Playback {
	podcastId: string;
	playing: boolean;
	speed: number;
	position: number;
	duration: number;
	waiting: boolean;
	error: boolean;
	/** stopped at the end of what is made so far; plays on when the next bab is ready */
	held: boolean;
}

interface PodcastState {
	playback: Playback | null;
}

let state: PodcastState = { playback: null };
const listeners = new Set<() => void>();
let element: HTMLAudioElement | null = null;
let loadedId: string | null = null;
/** seconds that can be played so far (an episode still being made), or null for all of it */
let limit: number | null = null;

/* ── where each podcast was left, so the list can say "sisa 4 menit" and playback resumes there ── */

const RESUME_KEY = "pelajarin_podcast_resume";
const RESUME_STEP_SECONDS = 3;

export interface PodcastResume {
	position: number;
	finished: boolean;
	/** ISO time of the last listen */
	at: string;
}

function readResume(): Record<string, PodcastResume> {
	try {
		const raw = localStorage.getItem(RESUME_KEY);
		const parsed: unknown = raw ? JSON.parse(raw) : {};
		return parsed && typeof parsed === "object" ? (parsed as Record<string, PodcastResume>) : {};
	} catch {
		return {};
	}
}

let lastSaved = -RESUME_STEP_SECONDS;

function saveResume(podcastId: string, position: number, finished: boolean) {
	try {
		const all = readResume();
		localStorage.setItem(RESUME_KEY, JSON.stringify({ ...all, [podcastId]: { position, finished, at: new Date().toISOString() } }));
		lastSaved = position;
	} catch {
		/* private mode: resuming is only a convenience */
	}
}

export function podcastResume(podcastId: string): PodcastResume | null {
	return readResume()[podcastId] ?? null;
}

const emit = () => listeners.forEach((l) => l());

function setState(next: PodcastState) {
	state = next;
	emit();
}

function patch(part: Partial<Playback>) {
	if (!state.playback) return;
	setState({ playback: { ...state.playback, ...part } });
}

const fresh = (podcastId: string, speed: number): Playback => ({
	podcastId,
	playing: false,
	speed,
	position: 0,
	duration: 0,
	waiting: false,
	error: false,
	held: false,
});

export function podcastDuration(e: Pick<Podcast, "id" | "duration_seconds" | "length_minutes">): number {
	const pb = state.playback;
	if (pb && pb.podcastId === e.id && pb.duration > 0) return pb.duration;
	return e.duration_seconds && e.duration_seconds > 0 ? e.duration_seconds : e.length_minutes * 60;
}

export const isReady = isPodcastReady;

function audio(): HTMLAudioElement {
	if (element) return element;
	const el = new Audio();
	el.preload = "metadata";
	el.addEventListener("timeupdate", () => {
		if (limit !== null && el.currentTime >= limit) {
			el.pause();
			el.currentTime = limit;
			patch({ position: limit, held: true });
			return;
		}
		patch({ position: el.currentTime });
		if (loadedId && Math.abs(el.currentTime - lastSaved) >= RESUME_STEP_SECONDS) saveResume(loadedId, el.currentTime, false);
	});
	el.addEventListener("durationchange", () => {
		if (Number.isFinite(el.duration)) patch({ duration: el.duration });
	});
	el.addEventListener("play", () => patch({ playing: true, error: false }));
	el.addEventListener("pause", () => patch({ playing: false }));
	el.addEventListener("waiting", () => patch({ waiting: true }));
	el.addEventListener("playing", () => patch({ waiting: false }));
	el.addEventListener("ended", () => {
		patch({ playing: false, position: el.duration || 0 });
		if (loadedId) saveResume(loadedId, 0, true);
	});
	el.addEventListener("error", () => patch({ playing: false, waiting: false, error: true }));
	element = el;
	return el;
}

export const player = {
	load(podcastId: string, url: string) {
		const el = audio();
		if (loadedId === podcastId && el.src) return;
		loadedId = podcastId;
		limit = null;
		el.src = url;
		el.playbackRate = state.playback?.speed ?? 1;
		setState({ playback: fresh(podcastId, state.playback?.speed ?? 1) });
		const resume = podcastResume(podcastId);
		if (resume && !resume.finished && resume.position > 1) {
			el.addEventListener(
				"loadedmetadata",
				() => {
					if (loadedId !== podcastId) return;
					el.currentTime = resume.position;
					patch({ position: resume.position });
				},
				{ once: true },
			);
		}
	},
	/** how far an episode that is still being made can play; null once all of it is ready */
	setLimit(podcastId: string, seconds: number | null) {
		if (loadedId !== podcastId) return;
		limit = seconds;
		const pb = state.playback;
		if (pb?.held && (seconds === null || seconds > pb.position + 0.5)) {
			patch({ held: false });
			player.play(podcastId);
		}
	},
	isLoaded(podcastId: string) {
		return loadedId === podcastId;
	},
	play(podcastId: string) {
		if (loadedId !== podcastId) return;
		const el = audio();
		if (el.ended) el.currentTime = 0;
		if (limit !== null && el.currentTime >= limit) {
			patch({ held: true });
			return;
		}
		void el.play().catch(() => patch({ playing: false, error: true }));
	},
	pause() {
		if (element) element.pause();
	},
	toggle(podcastId: string) {
		const pb = state.playback;
		if (pb?.podcastId === podcastId && pb.playing) player.pause();
		else player.play(podcastId);
	},
	seek(podcastId: string, seconds: number) {
		if (loadedId !== podcastId || !element) return;
		const end = Number.isFinite(element.duration) ? element.duration : seconds;
		const max = limit === null ? end : Math.min(end, limit);
		element.currentTime = Math.max(0, Math.min(max, seconds));
		patch({ position: element.currentTime });
	},
	/** step through the speeds; works before the first play too */
	cycleSpeed(podcastId: string) {
		const current = state.playback?.speed ?? 1;
		const i = PODCAST_SPEEDS.indexOf(current as (typeof PODCAST_SPEEDS)[number]);
		const speed = PODCAST_SPEEDS[(i + 1) % PODCAST_SPEEDS.length]!;
		if (element) element.playbackRate = speed;
		if (state.playback) patch({ speed });
		else setState({ playback: { ...fresh(podcastId, speed) } });
	},
	/** close the mini player: stop playback and forget which podcast was loaded */
	close() {
		if (element) {
			element.pause();
			element.removeAttribute("src");
			element.load();
		}
		loadedId = null;
		limit = null;
		setState({ playback: null });
	},
};

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export function podcastPlaying(): boolean {
	return state.playback?.playing ?? false;
}

export function usePodcastState(): PodcastState {
	return useSyncExternalStore(subscribe, () => state, () => state);
}
