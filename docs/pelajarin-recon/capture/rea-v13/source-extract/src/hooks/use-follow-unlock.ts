import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouterState } from "@tanstack/react-router";
import { api, ApiError } from "@/lib/api-client";

export type FollowPlatform = "instagram" | "linkedin" | "tiktok" | "x" | "threads";
export type UnlockableFeature = "flashcards" | "quiz";
export const NOTE_REWARD = "note";
export type FollowReward = UnlockableFeature | typeof NOTE_REWARD;

export interface FollowTarget {
	id: string;
	platform: FollowPlatform;
	handle: string;
	display_name: string | null;
}

export interface FollowStateResponse {
	targets: FollowTarget[];
	proofs: { target_id: string; spent_on: string | null }[];
	unlocked: string[];
	coins: number;
}

export interface UnlockOwner {
	kind: "note" | "lesson";
	id: string;
}

export type ProofOutcome = "unlocked" | "already_unlocked" | "not_following" | "wrong_account" | "wrong_platform" | "unsure" | "already_spent" | "too_many_tries" | "error";

const ownerParam = (owner: UnlockOwner) => (owner.kind === "lesson" ? { lesson_id: owner.id } : { note_id: owner.id });

export const followStateQuery = (owner: UnlockOwner | null) =>
	queryOptions({
		queryKey: ["follow-state", owner?.kind ?? "account", owner?.id ?? ""],
		queryFn: () => api.get<FollowStateResponse>("/follow/state", { params: owner ? ownerParam(owner) : undefined }),
		staleTime: 5 * 60 * 1000,
		retry: false,
	});

export const FREE_MAX_COUNT = 5;
export const UNLOCKED_MAX_COUNT = 15;

// A size is one of three things, and they need to look different: free to pick, reachable by
// following an account, or Pro only. Showing a crown on all of them told students that following
// would open 50 when it only ever opens 15.
export type CountState = "open" | "followable" | "pro";

export function countState(count: number, isPro: boolean, unlocked: boolean): CountState {
	if (isPro || count <= FREE_MAX_COUNT) return "open";
	if (count > UNLOCKED_MAX_COUNT) return "pro";
	return unlocked ? "open" : "followable";
}

export function countLocked(count: number, isPro: boolean, unlocked: boolean): boolean {
	return countState(count, isPro, unlocked) !== "open";
}

// A follow cannot reach past UNLOCKED_MAX_COUNT, so offering it on a bigger size is a promise
// the unlock will not keep.
export function followCanReach(count: number | undefined): boolean {
	return count === undefined || count <= UNLOCKED_MAX_COUNT;
}

export function unlockOwnerFrom(pathname: string, noteId: string | undefined): UnlockOwner | null {
	if (!noteId) return null;
	return { kind: pathname.startsWith("/lesson/") ? "lesson" : "note", id: noteId };
}

export function useUnlockOwner(): UnlockOwner | null {
	const pathname = useRouterState({ select: (state) => state.location.pathname });
	const params = useParams({ strict: false }) as { noteId?: string };
	return unlockOwnerFrom(pathname, params.noteId);
}

export function useFollowState(owner: UnlockOwner | null, ownerless = false) {
	const { data } = useQuery({ ...followStateQuery(ownerless ? null : (owner ?? { kind: "note", id: "" })), enabled: ownerless || Boolean(owner?.id) });
	return {
		targets: data?.targets ?? [],
		proofs: data?.proofs ?? [],
		unlocked: data?.unlocked ?? [],
		coins: data?.coins ?? 0,
		available: (data?.targets.length ?? 0) > 0,
	};
}

export function useFeatureUnlocked(owner: UnlockOwner | null, feature: UnlockableFeature): boolean {
	return useFollowState(owner).unlocked.includes(feature);
}

async function shrink(file: File): Promise<Blob> {
	const bitmap = await createImageBitmap(file);
	const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(bitmap.width * scale);
	canvas.height = Math.round(bitmap.height * scale);
	canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
	if (!blob) throw new Error("the screenshot could not be read");
	return blob;
}

export function useFollowProof(owner: UnlockOwner | null, feature: FollowReward) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async ({ target, file }: { target: FollowTarget; file: File }): Promise<{ ok: boolean; outcome: ProofOutcome; spentOn?: string }> => {
			const noteReward = feature === NOTE_REWARD;
			if (!owner && !noteReward) return { ok: false, outcome: "error" };
			const form = new FormData();
			form.append("image", await shrink(file), "proof.jpg");
			form.append("target_id", target.id);
			form.append("feature", feature);
			if (owner && !noteReward) form.append(owner.kind === "lesson" ? "lesson_id" : "note_id", owner.id);
			try {
				const result = await api.postForm<{ ok: boolean; reason: string; feature: string | null; unlocked: string[] }>("/follow/proof", form);
				return { ok: result.ok, outcome: result.reason as ProofOutcome };
			} catch (err) {
				if (err instanceof ApiError) {
					if (err.status === 429) return { ok: false, outcome: "too_many_tries" };
					if (err.code === "FOLLOW_PROOF_ALREADY_SPENT") return { ok: false, outcome: "already_spent" };
				}
				return { ok: false, outcome: "error" };
			}
		},
		onSuccess: (result) => {
			if (feature === NOTE_REWARD) void queryClient.invalidateQueries({ queryKey: ["subscription"] });
			if (result.ok) void queryClient.invalidateQueries({ queryKey: ["follow-state"] });
		},
	});
}
