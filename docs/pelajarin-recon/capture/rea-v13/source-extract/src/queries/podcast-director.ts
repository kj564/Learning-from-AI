import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { PodcastAudioUrl, PodcastHostId } from "@/types/podcast";
import type { DirectorQuota, NewAnswerTake, NewLineTake, PodcastTake } from "@/types/podcast-director";

const base = (podcastId: string) => `/podcasts/${podcastId}/director`;

export const directorTakesQuery = (podcastId: string) =>
	queryOptions({
		queryKey: ["podcasts", podcastId, "director", "takes"],
		queryFn: () => api.get<PodcastTake[]>(`${base(podcastId)}/takes`),
	});

export const directorQuotaQuery = (podcastId: string) =>
	queryOptions({
		queryKey: ["podcasts", podcastId, "director", "quota"],
		queryFn: () => api.get<DirectorQuota>(`${base(podcastId)}/quota`),
	});

export function takeAudio(podcastId: string, takeId: string, download = false): Promise<PodcastAudioUrl> {
	return api.get<PodcastAudioUrl>(`${base(podcastId)}/takes/${takeId}/audio`, download ? { params: { download: 1 } } : undefined);
}

export function createLineTake(podcastId: string, body: NewLineTake): Promise<PodcastTake> {
	return api.post<PodcastTake>(`${base(podcastId)}/line`, body);
}

export function createAnswerTake(podcastId: string, body: NewAnswerTake): Promise<PodcastTake> {
	return api.post<PodcastTake>(`${base(podcastId)}/answer`, body);
}

export function createVoiceTake(podcastId: string, host: PodcastHostId, audio: Blob, ext: string): Promise<PodcastTake> {
	const form = new FormData();
	form.append("file", audio, `take.${ext}`);
	return api.postForm<PodcastTake>(`${base(podcastId)}/voice`, form, { params: { host } });
}

export function deleteTake(podcastId: string, takeId: string): Promise<{ deleted: boolean }> {
	return api.delete<{ deleted: boolean }>(`${base(podcastId)}/takes/${takeId}`);
}
