import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { usePaywall } from "@/contexts/paywall-context";
import { useSubscription } from "@/hooks/use-subscription";
import { useI18n } from "@/i18n/provider";
import { ApiError } from "@/lib/api-client";
import { generateV2Chapter, type V2Chapter, type V2Note } from "@/queries/v2-lessons";
import { Ico } from "./v3-icons";
import { ThinkingDots } from "./v3-bits";
import { btnPrimary } from "./v3-ui";

export function ChapterGenerationAction({ noteId, chapter }: { noteId: string; chapter: V2Chapter }) {
	const t = useI18n().messages.v3.journey;
	const queryClient = useQueryClient();
	const { isPro, isLoading, refresh } = useSubscription();
	const { show } = usePaywall();
	const mutation = useMutation({
		mutationFn: () => generateV2Chapter(chapter.id),
		onSuccess: () => {
			queryClient.setQueryData<V2Note>(["v2", "notes", noteId], (note) => note ? {
				...note,
				status: "generating",
				chapters: note.chapters.map((item) => item.id === chapter.id ? { ...item, status: "pending" } : item),
			} : note);
			void queryClient.invalidateQueries({ queryKey: ["v2", "notes"] });
			void queryClient.invalidateQueries({ queryKey: ["v2", "chapters", chapter.id] });
		},
		onError: (error) => {
			if (error instanceof ApiError && error.code === "PRO_REQUIRED") {
				refresh();
				show("chapter_generate_limit");
			} else if (error instanceof ApiError && (error.code === "CHAPTER_ALREADY_GENERATING" || error.code === "CHAPTER_HAS_CONTENT")) {
				void queryClient.invalidateQueries({ queryKey: ["v2", "notes", noteId] });
				void queryClient.invalidateQueries({ queryKey: ["v2", "chapters", chapter.id] });
			} else {
				toast.error(error instanceof ApiError && error.code === "SOURCE_EXPIRED" ? t.sourceUnavailable : t.generationFailed);
			}
		},
	});
	const writing = mutation.isPending || chapter.status === "pending" || chapter.status === "generating";
	if (writing) return <span role="status" className="inline-flex items-center gap-2 text-sm font-medium text-primary"><ThinkingDots />{t.beingBuilt}</span>;
	return (
		<button
			type="button"
			className={btnPrimary}
			disabled={isLoading}
			onClick={() => isPro ? mutation.mutate() : show("chapter_generate_limit")}
		>
			<Ico name={isPro ? "sparkle" : "lock-closed"} size={18} />
			{isPro ? chapter.status === "failed" || chapter.status === "completed" ? t.retryGeneration : t.generateChapter : t.upgradeToPro}
		</button>
	);
}
