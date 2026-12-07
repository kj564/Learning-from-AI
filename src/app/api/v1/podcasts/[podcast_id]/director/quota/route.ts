/**
 * API: /api/v1/podcasts/[podcast_id]/director/quota — director tool quota.
 * Per pelajarin RECON-DEEP-v13 source: podcast-director.ts confirmed.
 *
 * GET → { data: { remaining, max, reset_at? } }
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';

export async function GET(req: NextRequest, { params }: { params: Promise<{ podcast_id: string }> }) {
  const user = await ensureDevUser(req);
  const { podcast_id } = await params;

  const podcast = await db.podcast.findUnique({ where: { id: podcast_id } });
  if (!podcast || podcast.userId !== user.id) {
    return setDevUserCookie(error('NOT_FOUND', 'Podcast not found', 404), user.id);
  }

  // Quota: 5 regenerations per podcast (dev). Prod would check subscription tier.
  return setDevUserCookie(success({
    remaining: 5,
    max: 5,
  }), user.id);
}
