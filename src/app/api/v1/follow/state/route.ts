/**
 * API: /api/v1/follow/state — social follow state.
 * Per pelajarin RECON-DEEP-v6: GET /follow/state?lesson_id=<id>
 * → { data: { following: bool } }
 *
 * Paywall-gated (Pro feature). In Bimo free tier, we allow following
 * (our differentiator — pelajarin blocks social on free).
 *
 * Query params:
 *   lesson_id: string — check follow state for a specific note/lesson creator
 *   user_id: string   — check follow state for a user (future)
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success } from '@/lib/learning';
import { db } from '@/lib/db';

export async function GET(req: NextRequest) {
  const user = await ensureDevUser(req);
  const { searchParams } = new URL(req.url);
  const lessonId = searchParams.get('lesson_id');
  const userId = searchParams.get('user_id');

  // In dev, follow state is always false (no Follow model yet).
  // When we add Follow model, query: db.follow.findUnique({ where: { followerId_followedId: { followerId: user.id, followedId: targetId } } })
  // For now, return not-following for everyone.
  void lessonId; void userId; void db;

  return setDevUserCookie(success({
    following: false,
  }), user.id);
}
