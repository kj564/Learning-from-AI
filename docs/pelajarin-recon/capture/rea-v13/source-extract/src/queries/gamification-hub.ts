import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type {
	AchievementsResponse,
	Celebration,
	DailyGoal,
	DailyGoalTarget,
	GamificationHub,
	LeagueBy,
	LeagueResponse,
	QuestsResponse,
} from "@/types/gamification";

export const hubKeys = {
	all: ["gamification"] as const,
	hub: () => ["gamification", "hub"] as const,
	quests: () => ["gamification", "quests"] as const,
	league: (by: LeagueBy) => ["gamification", "league", by] as const,
	achievements: () => ["gamification", "achievements"] as const,
	celebrations: () => ["gamification", "celebrations"] as const,
};

export const gamificationHubQuery = () =>
	queryOptions({
		queryKey: hubKeys.hub(),
		queryFn: () => api.get<GamificationHub>("/gamification/hub"),
		staleTime: 30_000,
	});

export const questsQuery = () =>
	queryOptions({
		queryKey: hubKeys.quests(),
		queryFn: () => api.get<QuestsResponse>("/gamification/quests"),
		staleTime: 30_000,
	});

export const leagueQuery = (by: LeagueBy) =>
	queryOptions({
		queryKey: hubKeys.league(by),
		queryFn: () => api.get<LeagueResponse>("/gamification/league", { params: { by } }),
		staleTime: 60_000,
	});

export const achievementsQuery = () =>
	queryOptions({
		queryKey: hubKeys.achievements(),
		queryFn: () => api.get<AchievementsResponse>("/gamification/achievements"),
		staleTime: 5 * 60_000,
	});

export const celebrationsQuery = () =>
	queryOptions({
		queryKey: hubKeys.celebrations(),
		queryFn: () => api.get<Celebration[]>("/gamification/celebrations"),
		staleTime: 0,
		retry: false,
	});

export function sendStudyBeat(): Promise<{ counted: boolean; minutes_today: number }> {
	return api.post<{ counted: boolean; minutes_today: number }>("/gamification/study/heartbeat");
}

export function ackCelebrations(ids: string[]): Promise<{ acked: number }> {
	return api.post<{ acked: number }>("/gamification/celebrations/ack", { ids });
}

export function useSetDailyGoal() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (target: DailyGoalTarget) => api.put<DailyGoal>("/gamification/daily-goal", { target_xp: target }),
		onSuccess: (goal) => {
			queryClient.setQueryData<GamificationHub>(hubKeys.hub(), (hub) => (hub ? { ...hub, daily_goal: goal } : hub));
			void queryClient.invalidateQueries({ queryKey: hubKeys.hub() });
		},
	});
}

export function useRepairStreak() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () => api.post<{ restored: boolean; current_streak: number }>("/gamification/streak/repair"),
		onSuccess: () => void queryClient.invalidateQueries({ queryKey: hubKeys.all }),
	});
}
