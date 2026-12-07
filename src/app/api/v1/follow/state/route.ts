/**
 * API: /api/v1/follow/state — social proof unlock state.
 * Per pelajarin RECON-DEEP-v12 §4: GET /follow/state?lesson_id=X|note_id=X
 * → { data: { targets, proofs, unlocked, coins } }
 *
 * Gate logic:
 *   coins ≤ 5 OR target unlocked → open (free access)
 *   coins > 15 → pro (need Pro subscription)
 *   else (5 < coins ≤ 15) → followable (unlock by following on social)
 *
 * Bimo differentiator: TikTok follow (pelajarin uses IG/LinkedIn).
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success } from '@/lib/learning';
import { db } from '@/lib/db';

export async function GET(req: NextRequest) {
  const user = await ensureDevUser(req);
  const { searchParams } = new URL(req.url);
  const lessonId = searchParams.get('lesson_id');
  const noteId = searchParams.get('note_id');

  // Get or create user coins record
  let userCoins = await db.userCoins.findUnique({ where: { userId: user.id } });
  if (!userCoins) {
    userCoins = await db.userCoins.create({ data: { userId: user.id, coins: 0 } });
  }

  // Find targets matching the query (feature = lesson or note, scoped to resource)
  const targetWhere: any = { active: true };
  if (lessonId) {
    targetWhere.feature = 'lesson';
    targetWhere.resourceId = lessonId;
  } else if (noteId) {
    targetWhere.feature = 'note';
    targetWhere.resourceId = noteId;
  } else {
    // No scope → return all available feature targets (voice, podcast, exam_prediction)
    targetWhere.feature = { in: ['voice', 'podcast', 'exam_prediction'] };
  }

  const targets = await db.followTarget.findMany({ where: targetWhere });

  // Get user's accepted proofs (unlocked targets)
  const proofs = await db.followProof.findMany({
    where: { userId: user.id, status: 'accepted' },
    select: { targetId: true, feature: true, lessonId: true, noteId: true, createdAt: true },
  });
  const unlocked = proofs.map(p => p.targetId);

  return setDevUserCookie(success({
    targets: targets.map(t => ({
      id: t.id,
      feature: t.feature,
      platform: t.platform,
      handle: t.handle,
      follow_url: t.followUrl,
      coins_required: t.coinsRequired,
    })),
    proofs: proofs.map(p => ({
      target_id: p.targetId,
      feature: p.feature,
      created_at: p.createdAt.toISOString(),
    })),
    unlocked,
    coins: userCoins.coins,
  }), user.id);
}
