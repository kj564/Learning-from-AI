/**
 * API: /api/v1/podcasts/[podcast_id] — get podcast detail.
 * Per pelajarin RECON-DEEP-v13 source: queries/podcasts.ts confirmed.
 *
 * GET → { data: Podcast }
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

  return setDevUserCookie(success({
    id: podcast.id,
    lesson_id: podcast.noteId,
    hosts: [podcast.host1, podcast.host2],
    prompt: podcast.prompt,
    length_minutes: podcast.lengthMinutes,
    language: podcast.language,
    style: podcast.style,
    voice_language: podcast.voiceLanguage,
    format: podcast.format,
    status: podcast.status,
    duration_seconds: podcast.durationSeconds,
    error_code: podcast.errorCode,
    created_at: podcast.createdAt.toISOString(),
    turns: JSON.parse(podcast.turnsJson || '[]'),
    progress: podcast.progress,
  }), user.id);
}
