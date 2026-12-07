/**
 * API: /api/v1/podcasts/[podcast_id]/director/answer — answer interruption via director.
 * Per pelajarin RECON-DEEP-v13 source: podcast-director.ts confirmed.
 *
 * POST { interruption_id, answer } → { data: PodcastTake }
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';

export async function POST(req: NextRequest, { params }: { params: Promise<{ podcast_id: string }> }) {
  const user = await ensureDevUser(req);
  const { podcast_id } = await params;

  const podcast = await db.podcast.findUnique({ where: { id: podcast_id } });
  if (!podcast || podcast.userId !== user.id) {
    return setDevUserCookie(error('NOT_FOUND', 'Podcast not found', 404), user.id);
  }

  const body = await req.json().catch(() => ({}));
  const interruptionId = (body as any).interruption_id;
  const answer = (body as any).answer;

  if (!interruptionId || !answer) {
    return setDevUserCookie(error('VALIDATION_ERROR', 'interruption_id and answer are required', 422), user.id);
  }

  const interruption = await db.podcastInterruption.findUnique({ where: { id: interruptionId } });
  if (!interruption || interruption.podcastId !== podcast_id) {
    return setDevUserCookie(error('NOT_FOUND', 'Interruption not found', 404), user.id);
  }

  await db.podcastInterruption.update({
    where: { id: interruptionId },
    data: { answer, status: 'ready' },
  });

  return setDevUserCookie(success({
    id: `take-${Date.now()}`,
    podcast_id: podcast_id,
    interruption_id: interruptionId,
    text: answer,
    status: 'ready',
  }), user.id);
}
