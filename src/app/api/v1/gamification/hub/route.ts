/**
 * API: /api/v1/gamification/hub — composite hub view.
 * Per pelajarin RECON-DEEP-v7: full hub schema confirmed.
 *
 * Schema (matches pelajarin v7):
 * {
 *   streak: { current, longest, status, week: [{date, state}], day_ends_at, art_unlocked },
 *   daily_goal: { target_xp, earned_xp, met },
 *   freezes: { available, max, next_at_day },
 *   weekly_streak: { current, longest, this_week_days },
 *   repair: null,
 *   level: { level, prestige, total_xp, xp_into_level, xp_for_level, next_reward: {kind, value} },
 *   league: null,
 *   xp_week: [7]  // XP per day for last 7 days
 * }
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success } from '@/lib/learning';
import { db } from '@/lib/db';
import { getTotalXp, calcLevel, ensureAchievements, ensureDailyQuests } from '@/lib/gamification';

export async function GET(req: NextRequest) {
  const user = await ensureDevUser(req);
  await Promise.all([ensureAchievements(), ensureDailyQuests(user.id)]);

  const now = new Date();
  const todayStart = new Date(now); todayStart.setHours(0, 0, 0, 0);
  // Pelajarin day ends at 17:00 UTC = midnight WIB (UTC+7)
  const dayEndsAt = new Date(now);
  dayEndsAt.setUTCHours(17, 0, 0, 0);
  if (dayEndsAt < now) dayEndsAt.setUTCDate(dayEndsAt.getUTCDate() + 1);

  const [totalXp, streak, quests, achievementsUnlocked] = await Promise.all([
    getTotalXp(user.id),
    db.userStreak.findUnique({ where: { userId: user.id } }),
    db.quest.findMany({
      where: { isActive: true, type: 'daily', startsAt: todayStart },
      include: { progress: { where: { userId: user.id } } },
    }),
    db.userAchievement.count({ where: { userId: user.id } }),
  ]);

  const { level, xpIntoLevel, xpToNext } = calcLevel(totalXp);
  const xpForLevel = xpIntoLevel + xpToNext;

  // Build streak week (7 days: 6 past + today + future)
  const week: { date: string; state: 'missed' | 'pending' | 'future' | 'done' }[] = [];
  for (let i = -5; i <= 1; i++) {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() + i);
    const dateStr = d.toISOString().slice(0, 10);
    let state: 'missed' | 'pending' | 'future' | 'done' = 'pending';
    if (i < 0) {
      // Past days: missed unless activity on that day
      const dayStart = new Date(d); dayStart.setUTCHours(0, 0, 0, 0);
      const dayEnd = new Date(d); dayEnd.setUTCHours(23, 59, 59, 999);
      const hasActivity = streak?.lastActivityDate && streak.lastActivityDate >= dayStart && streak.lastActivityDate <= dayEnd;
      state = hasActivity ? 'done' : 'missed';
    } else if (i === 0) {
      state = 'pending'; // today
    } else {
      state = 'future';
    }
    week.push({ date: dateStr, state });
  }

  // XP per day for last 7 days (xp_week)
  const xpWeek: number[] = [];
  for (let i = 6; i >= 0; i--) {
    const dayStart = new Date(now); dayStart.setUTCDate(dayStart.getUTCDate() - i); dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart); dayEnd.setUTCHours(23, 59, 59, 999);
    const events: { amount: number }[] = await db.xPEvent.findMany({
      where: { userId: user.id, createdAt: { gte: dayStart, lte: dayEnd } },
      select: { amount: true },
    });
    xpWeek.push(events.reduce((sum, e) => sum + e.amount, 0));
  }

  // Daily goal: target 10 XP (pelajarin default), earned today
  const todayXpEvents: { amount: number }[] = await db.xPEvent.findMany({
    where: { userId: user.id, createdAt: { gte: todayStart } },
    select: { amount: true },
  });
  const earnedXp = todayXpEvents.reduce((s, e) => s + e.amount, 0);
  const targetXp = 10;
  const dailyGoal = { target_xp: targetXp, earned_xp: earnedXp, met: earnedXp >= targetXp };

  // Streak freezes (Duolingo-style, max 2, earn 1 every 7 days)
  const streakDay = streak?.currentStreak || 0;
  const freezesAvailable = Math.min(2, Math.floor(streakDay / 7));
  const freezes = { available: freezesAvailable, max: 2, next_at_day: (Math.floor(streakDay / 7) + 1) * 7 };

  // Prestige (0 until level 50, then increments)
  const prestige = Math.floor((level - 1) / 50);

  // Next reward preview
  const nextReward = { kind: 'freeze', value: null };

  // Streak status
  const streakStatus = streak?.lastActivityDate && isSameDay(streak.lastActivityDate, now) ? 'done' : 'pending';

  return setDevUserCookie(success({
    streak: {
      current: streak?.currentStreak || 0,
      longest: streak?.longestStreak || 0,
      status: streakStatus,
      week,
      day_ends_at: dayEndsAt.toISOString(),
      art_unlocked: Math.floor(streakDay / 7), // 1 art per 7-day streak
    },
    daily_goal: dailyGoal,
    freezes,
    weekly_streak: {
      current: 0,
      longest: streak?.longestStreak || 0,
      this_week_days: week.filter(d => d.state === 'done').length,
    },
    repair: null,
    level: {
      level,
      prestige,
      total_xp: totalXp,
      xp_into_level: xpIntoLevel,
      xp_for_level: xpForLevel,
      next_reward: nextReward,
    },
    league: null,
    xp_week: xpWeek,
  }), user.id);
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate();
}
