import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useI18n } from "@/i18n/provider";
import { useSubscription } from "@/hooks/use-subscription";
import { v2NoteQuery } from "@/queries/v2-lessons";
import type { Podcast } from "@/lib/podcast-store";
import { buildScript, hostById, type PodcastScript } from "./podcast-script";

/** "{a} dan {b}" → "Pai dan Kiko" */
export function fmt(template: string, vars: Record<string, string | number>): string {
	return Object.entries(vars).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), template);
}

export function hostNames(podcast: Pick<Podcast, "hosts">): { a: string; b: string } {
	return { a: hostById(podcast.hosts[0]).name, b: hostById(podcast.hosts[1]).name };
}

/** The lesson's title and chapter names, which the podcast script and headers are built from. */
export function useLessonOutline(noteId: string): { title: string; chapters: readonly string[] } {
	const { messages } = useI18n();
	const { data: note } = useQuery(v2NoteQuery(noteId));
	return useMemo(
		() => ({
			title: note?.title ?? messages.v3.shell.lesson,
			chapters: [...(note?.chapters ?? [])].sort((x, y) => x.order_index - y.order_index).map((c) => c.title),
		}),
		[note, messages.v3.shell.lesson],
	);
}

export function usePodcastScript(podcast: Podcast): PodcastScript {
	// the script is the podcast's turns, so it changes only when those are refetched
	const { id, turns } = podcast;
	// eslint-disable-next-line react-hooks/exhaustive-deps
	return useMemo(() => buildScript(podcast), [id, turns]);
}

export interface PodcastMinutes {
	used: number;
	cap: number;
	resetAt: string | null;
}

/** Podcast minutes used this month against the plan's cap; null when the plan has no cap to show. */
export function usePodcastMinutes(): PodcastMinutes | null {
	const { subscription } = useSubscription();
	const cap = subscription?.plan.limits?.podcast_minutes_per_month ?? 0;
	if (!subscription || cap <= 0) return null;
	return {
		used: Math.round((subscription.usage?.podcast_seconds_used ?? 0) / 60),
		cap,
		resetAt: subscription.usage?.reset_dates?.podcast_reset_date ?? null,
	};
}
