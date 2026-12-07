import { queryOptions } from "@tanstack/react-query";
import { apiV2, ApiError } from "@/lib/api-client";
import type { TiptapDoc } from "@/lib/content";
import type { Flashcard } from "@/types/flashcard";
import type { DocumentFile } from "@/types/document";

export interface V2Chapter {
	id: string;
	title: string;
	order_index: number;
	state: "done" | "current" | "locked";
	status: "pending" | "generating" | "completed" | "failed" | "locked";
	step_count?: number;
}

export interface V2Note {
	id: string;
	title: string;
	description: string | null;
	status: string;
	error_message: string | null;
	error_code: string | null;
	progress: number;
	chapters: V2Chapter[];
}

export type V2StepKind = "prose" | "mcq" | "cloze" | "figure";
export interface V2Choice {
	index: number;
	text: string;
}
export interface V2Step {
	id: string;
	order_index: number;
	kind: V2StepKind;
	content: {
		markdown?: string;
		question?: string;
		options?: V2Choice[];
		sentence?: string;
		chips?: V2Choice[];
		figure?: unknown;
		// present for gradable steps: lets the player grade locally for instant feedback
		correct_choice?: number;
		explanation?: string;
	};
}

export interface V2AnswerResult {
	correct: boolean;
	correct_choice: number;
	explanation: string;
	xp_awarded: number;
}

export type V2SourceType = "youtube" | "slides" | "audio" | "document" | "text";

export interface V2NoteListItem {
	id: string;
	title: string;
	status: string;
	error_message: string | null;
	error_code: string | null;
	progress: number;
	created_at: string;
	source_type: V2SourceType;
	source_ext: string | null;
	cover_url: string | null;
	excerpt: string | null;
	subject_id: string | null;
}

export interface V2NoteFilters {
	sourceTypes?: readonly V2SourceType[];
	subjectId?: string | "none" | null;
}

export type V2Cover =
	| { status: "image"; url: string }
	| { status: "waveform"; peaks: number[]; duration_ms: number }
	| { status: "rendering" }
	| { status: "none" };

const BUSY_NOTE_STATUSES: ReadonlySet<string> = new Set(["extracting", "generating"]);
const BUSY_NOTE_POLL_MS = 10_000;

export function isNoteBusy(status: string): boolean {
	return BUSY_NOTE_STATUSES.has(status);
}

export const v2NotesListQuery = (filters: V2NoteFilters = {}) =>
	queryOptions({
		queryKey: ["v2", "notes", "list", filters.sourceTypes?.join(",") ?? "", filters.subjectId ?? ""],
		queryFn: () =>
			apiV2.get<V2NoteListItem[]>("/notes", {
				params: {
					source_type: filters.sourceTypes?.length ? filters.sourceTypes.join(",") : undefined,
					subject_id: filters.subjectId ?? undefined,
				},
			}),
		refetchInterval: (query) => (query.state.data?.some((note) => isNoteBusy(note.status)) ? BUSY_NOTE_POLL_MS : false),
	});

/** Rendered the first time a card is seen, so a miss returns "rendering" and is retried. */
export const v2NoteCoverQuery = (noteId: string) =>
	queryOptions({
		queryKey: ["v2", "notes", noteId, "cover"],
		queryFn: () => apiV2.get<V2Cover>(`/notes/${noteId}/cover`),
		staleTime: 5 * 60_000,
	});

export const v2NoteQuery = (noteId: string) =>
	queryOptions({
		queryKey: ["v2", "notes", noteId],
		queryFn: () => apiV2.get<V2Note>(`/notes/${noteId}`),
		refetchInterval: (query) => query.state.data?.chapters.some((chapter) => chapter.status === "pending" || chapter.status === "generating") ? 7500 : false,
	});

export const v2ChapterStepsQuery = (chapterId: string) =>
	queryOptions({
		queryKey: ["v2", "chapters", chapterId, "steps"],
		queryFn: () => apiV2.get<V2Step[]>(`/chapters/${chapterId}/steps`),
	});

export function answerV2Step(chapterId: string, stepId: string, choice: number): Promise<V2AnswerResult> {
	return apiV2.post<V2AnswerResult>(`/chapters/${chapterId}/steps/${stepId}/answer`, { choice });
}

export function completeV2Chapter(chapterId: string): Promise<{ done: boolean }> {
	return apiV2.post<{ done: boolean }>(`/chapters/${chapterId}/complete`, {});
}

export function generateV2Chapter(chapterId: string): Promise<{ chapter_id: string; lesson_id: string; job_id: string; status: "pending" }> {
	return apiV2.post(`/chapters/${chapterId}/generate`, {});
}

export function generateV2Lesson(body: {
	source_type: "text" | "file" | "youtube";
	source_text?: string;
	source_refs?: string[];
	subject_id?: string | null;
	generation_language?: string;
}): Promise<{ id: string; job_id: string }> {
	return apiV2.post<{ id: string; job_id: string }>("/notes/generate", body);
}

export interface V2Summary {
	markdown: string;
	doc: TiptapDoc | null;
}

export const v2SummaryQuery = (noteId: string) =>
	queryOptions({
		queryKey: ["v2", "notes", noteId, "summary"],
		queryFn: () => apiV2.get<V2Summary>(`/notes/${noteId}/summary`),
	});

export function updateV2Summary(noteId: string, doc: TiptapDoc): Promise<V2Summary> {
	return apiV2.patch<V2Summary>(`/notes/${noteId}/summary`, { doc });
}

export const v2MindmapQuery = (noteId: string) =>
	queryOptions({
		queryKey: ["v2", "notes", noteId, "mindmap"],
		queryFn: () => apiV2.get<import("@/types/mindmap").MindmapData>(`/notes/${noteId}/mindmap`),
	});

export const v2SourceQuery = (noteId: string) =>
	queryOptions({
		queryKey: ["v2", "notes", noteId, "source"],
		queryFn: () => apiV2.get<{ text: string }>(`/notes/${noteId}/source`),
	});

export const v2DocumentsQuery = (noteId: string) =>
	queryOptions({
		queryKey: ["v2", "notes", noteId, "documents"],
		queryFn: () => apiV2.get<DocumentFile[]>(`/notes/${noteId}/documents?page=1&limit=50`),
	});

interface StreamFrame {
	content?: string;
	error?: string;
	meta?: { ready: boolean; options: string[]; brief: string };
}

function parseFrame(data: string): StreamFrame | null {
	try {
		return JSON.parse(data) as StreamFrame;
	} catch {
		return null;
	}
}


export interface V2ClarifyResult {
	ready: boolean;
	question: string;
	options: string[];
	brief: string;
}
export interface V2ChatTurn {
	role: string;
	content: string;
}
/** The question arrives as prose deltas; the server sends one meta frame once it is complete. */
export async function streamClarifyV2(
	body: { prompt: string; history?: V2ChatTurn[]; generation_language?: string },
	onDelta: (chunk: string) => void,
	signal?: AbortSignal,
): Promise<V2ClarifyResult> {
	const res = await fetch("/api/v2/chat/clarify/stream", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
		credentials: "include",
		signal,
	});
	if (!res.ok || !res.body) {
		const payload = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
		throw new ApiError(res.status, payload, payload?.error?.code ?? null);
	}

	const reader = res.body.getReader();
	const decoder = new TextDecoder();
	let buffer = "";
	let question = "";
	let meta: Omit<V2ClarifyResult, "question"> = { ready: false, options: [], brief: "" };

	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		buffer += decoder.decode(value, { stream: true });
		const lines = buffer.split("\n");
		buffer = lines.pop() ?? "";
		for (const line of lines) {
			const trimmed = line.trimEnd();
			if (!trimmed.startsWith("data: ")) continue;
			const data = trimmed.slice(6);
			if (data === "[DONE]") return { ...meta, question: question.trim() };
			const parsed = parseFrame(data);
			if (parsed?.error) throw new Error(parsed.error);
			if (parsed?.meta) meta = parsed.meta;
			if (parsed?.content) {
				question += parsed.content;
				onDelta(parsed.content);
			}
		}
	}
	return { ...meta, question: question.trim() };
}

export interface V2QuizListItem {
	id: string;
	title: string;
	status: string;
	max_questions: number;
	question_count: number;
	created_at: string;
}

export const v2QuizzesListQuery = (noteId: string) =>
	queryOptions({
		queryKey: ["v2", "notes", noteId, "quizzes"],
		queryFn: () => apiV2.get<V2QuizListItem[]>(`/notes/${noteId}/quizzes`),
	});

export function generateV2Quiz(noteId: string, body: { types: string[]; count: number }): Promise<{ quiz_id: string; status: string; job_id: string }> {
	return apiV2.post<{ quiz_id: string; status: string; job_id: string }>(`/notes/${noteId}/quizzes/generate`, body);
}

export const v2FlashcardsQuery = (noteId: string) =>
	queryOptions({
		queryKey: ["v2", "notes", noteId, "flashcards"],
		queryFn: () => apiV2.get<Flashcard[]>(`/notes/${noteId}/flashcards`),
	});

export function generateV2Flashcards(noteId: string, body: { count: number }): Promise<{ job_id: string; status: string }> {
	return apiV2.post<{ job_id: string; status: string }>(`/notes/${noteId}/flashcards/generate`, body);
}

export function createV2Flashcard(noteId: string, body: { question: string; answer: string }): Promise<Flashcard> {
	return apiV2.post<Flashcard>(`/notes/${noteId}/flashcards`, body);
}

export function updateV2Flashcard(cardId: string, body: { question: string; answer: string }): Promise<Flashcard> {
	return apiV2.patch<Flashcard>(`/flashcards/${cardId}`, body);
}

export function deleteV2Flashcard(cardId: string): Promise<{ deleted: boolean }> {
	return apiV2.delete<{ deleted: boolean }>(`/flashcards/${cardId}`);
}

/** Folders are classic subjects surfaced for v3, counting lessons rather than notes. */
export interface V2Folder {
	id: string;
	name: string;
	icon: string | null;
	icon_color: string | null;
	created_at: string;
	note_count: number;
}

export const v2FoldersQuery = () =>
	queryOptions({
		queryKey: ["v2", "folders"],
		queryFn: () => apiV2.get<V2Folder[]>("/folders"),
	});
