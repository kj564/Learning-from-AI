/**
 * API: /api/v1/podcasts/[podcast_id]/interruptions — list listener questions.
 * Per pelajarin RECON-DEEP-v13 source: queries/podcasts.ts confirmed.
 *
 * GET → { data: PodcastInterruption[] }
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

  const interruptions = await db.podcastInterruption.findMany({
    where: { podcastId: podcast_id },
    orderBy: { createdAt: 'asc' },
  });

  return setDevUserCookie(success(interruptions.map(i => ({
    id: i.id,
    at_seconds: i.atSeconds,
    question: i.question,
    answer: i.answer,
    answer_audio_url: i.answerAudioUrl,
    duration_seconds: i.answerDuration,
    status: i.status,
    error_code: i.errorCode,
    created_at: i.createdAt.toISOString(),
  }))), user.id);
}
