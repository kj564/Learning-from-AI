import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { FREE_MEDIA_SECONDS, PRO_MEDIA_SECONDS } from "@/components/v3/upload-accept";
import type { Subscription, SubscriptionState } from "@/types/subscription";
import { DEV_SUBSCRIPTION, devAuthBypass, devPlanFromMock } from "@/lib/dev-auth";

export const subscriptionQuery = () =>
	queryOptions({
		queryKey: ["subscription"],
		queryFn: () =>
			devAuthBypass && !devPlanFromMock ? Promise.resolve(DEV_SUBSCRIPTION) : api.get<Subscription>("/subscriptions"),
		staleTime: 5 * 60 * 1000,
	});

export function useSubscription(): SubscriptionState {
	const queryClient = useQueryClient();

	const { data: subscription, isLoading } = useQuery(subscriptionQuery());

	// backend plan.id already accounts for grace (canceled/past_due until the period ends),
	// so trust it — gating on the subscription status would drop grace users to free early
	const tier = subscription?.plan.id ?? "free";
	const isPro = tier !== "free";
	const isMax = tier === "max";
	const storeBilled = subscription?.store_billed === true;
	const limits = subscription?.plan.limits;
	const usage = subscription?.usage;

	const canCreateNote = isPro || (usage?.can_create_note ?? true);
	const canCreateExam = usage?.can_create_exam ?? true;
	const contentCensored = limits?.content_censored ?? !isPro;
	const chatBlocked = limits?.chat_blocked ?? !isPro;
	const examResultsLocked = limits?.exam_results_locked ?? !isPro;
	const mediaDurationLimitSeconds = limits?.media_duration_limit_seconds ?? (isPro ? PRO_MEDIA_SECONDS : FREE_MEDIA_SECONDS);

	const refresh = () => {
		queryClient.invalidateQueries({ queryKey: ["subscription"] });
	};

	return {
		subscription: subscription ?? null,
		isPro,
		isMax,
		storeBilled,
		tier,
		isLoading,
		contentCensored,
		chatBlocked,
		examResultsLocked,
		mediaDurationLimitSeconds,
		canCreateNote,
		canCreateExam,
		refresh,
	};
}
