/**
 * API: /api/v1/podcasts/[podcast_id]/director/takes — list takes.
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

  const segments = JSON.parse(podcast.segmentsJson || '[]');
  return setDevUserCookie(success(segments.map((s: any) => ({
    id: String(s.idx),
    podcast_id: podcast_id,
    host: s.speaker,
    text: s.text,
    audio_url: s.url,
    status: 'ready',
  }))), user.id);
}
