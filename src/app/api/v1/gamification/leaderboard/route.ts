/**
 * API: /api/v1/gamification/leaderboard — top users by XP.
 * Per pelajarin RE: GET /gamification/leaderboard. Supports period param
 * (daily/weekly/all-time) via ?period=.
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success } from '@/lib/learning';
import { db } from '@/lib/db';
import type { XPUserSumRow } from '@/lib/prisma-types';

export async function GET(req: NextRequest) {
  const user = await ensureDevUser(req);
  const url = new URL(req.url);
  const period = url.searchParams.get('period') || 'all';
  const limit = Math.min(100, parseInt(url.searchParams.get('limit') || '50', 10));

  let since: Date | null = null;
  if (period === 'daily') {
    since = new Date(); since.setHours(0, 0, 0, 0);
  } else if (period === 'weekly') {
    since = new Date(); since.setDate(since.getDate() - 7);
  }

  const where = since ? { createdAt: { gte: since } } : {};
  // NOTE: Prisma groupBy rejects this orderBy/_sum combination in typecheck,
  // so aggregate in JS instead (same result, same order, same limit).
  const xpEvents = await db.xPEvent.findMany({
    where,
    select: { userId: true, amount: true },
  });
  const xpTotals = new Map<string, number>();
  for (const e of xpEvents) {
    xpTotals.set(e.userId, (xpTotals.get(e.userId) || 0) + e.amount);
  }
  const rows: XPUserSumRow[] = [...xpTotals.entries()]
    .map(([userId, total]) => ({ userId, _sum: { amount: total } }))
    .sort((a, b) => (b._sum.amount ?? 0) - (a._sum.amount ?? 0))
    .slice(0, limit);

  const leaderboard = rows.map((r, i) => ({
    rank: i + 1,
    user_id: r.userId,
    name: r.userId.startsWith('dev_') ? 'Bimo Dev User' : r.userId,
    avatar: null,
    total_xp: r._sum.amount || 0,
    is_current_user: r.userId === user.id,
  }));

  const myRank = leaderboard.findIndex(u => u.is_current_user) + 1;

  return setDevUserCookie(success({
    period,
    my_rank: myRank || null,
    leaderboard,
  }), user.id);
}
