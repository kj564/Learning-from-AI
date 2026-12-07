import paiImg from "@/assets/podcast/pai.png";
import kikoImg from "@/assets/podcast/kiko.png";
import boluImg from "@/assets/podcast/bolu.png";
import meliImg from "@/assets/podcast/meli.png";
import type { HostId, Podcast } from "@/lib/podcast-store";

export interface PodcastHost {
	id: HostId;
	name: string;
	img: string;
	/** Tailwind classes for the selected card, the speaking ring and the name chip */
	tint: string;
	ring: string;
	text: string;
}

export const HOSTS: readonly PodcastHost[] = [
	{ id: "pai", name: "Pai", img: paiImg, tint: "bg-host-pai-light", ring: "border-host-pai", text: "text-host-pai" },
	{ id: "kiko", name: "Kiko", img: kikoImg, tint: "bg-host-kiko-light", ring: "border-host-kiko", text: "text-host-kiko" },
	{ id: "bolu", name: "Bolu", img: boluImg, tint: "bg-host-bolu-light", ring: "border-host-bolu", text: "text-host-bolu" },
	{ id: "meli", name: "Meli", img: meliImg, tint: "bg-host-meli-light", ring: "border-host-meli", text: "text-host-meli" },
];

export const hostById = (id: HostId): PodcastHost => HOSTS.find((h) => h.id === id) ?? HOSTS[0];

export interface ScriptLine {
	host: HostId;
	at: number;
	text: string;
}

export interface PodcastScript {
	lines: readonly ScriptLine[];
}

export function buildScript(podcast: Podcast): PodcastScript {
	const lines = [...podcast.turns]
		.sort((x, y) => x.idx - y.idx)
		.map((turn) => ({ host: turn.host, at: turn.start_seconds ?? 0, text: turn.text }));
	return { lines };
}

/** index of the line being spoken at `t` (the last one that started) */
export function lineAt(script: PodcastScript, t: number): number {
	let idx = 0;
	script.lines.forEach((l, i) => {
		if (l.at <= t) idx = i;
	});
	return idx;
}

export const fmtTime = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function spokenText(text: string): string {
	return text.replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
}
