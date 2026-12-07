/**
 * API: /api/v1/podcasts/[podcast_id]/audio — get podcast audio URL.
 * Per pelajarin RECON-DEEP-v13 source: queries/podcasts.ts confirmed.
 *
 * GET → { data: { url, expires_in } }
 *
 * Returns a URL to the combined podcast audio (or segments).
 * In dev: return segment URLs. In prod: return presigned R2 URL (30min expiry).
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

  if (podcast.status !== 'ready') {
    return setDevUserCookie(error('NOT_READY', 'Podcast is not ready yet', 409), user.id);
  }

  const segments = JSON.parse(podcast.segmentsJson || '[]');
  // In prod: generate presigned R2 URL (30min expiry). In dev: return first segment URL.
  const url = segments[0]?.url || '';

  return setDevUserCookie(success({
    url,
    expires_in: 1800, // 30 minutes
  }), user.id);
}
