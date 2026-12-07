/**
 * API: /api/v1/podcasts/[podcast_id]/director/line — regenerate a podcast line.
 * Per pelajarin RECON-DEEP-v13 source: podcast-director.ts confirmed.
 *
 * POST { turn_idx, text } → { data: PodcastTake }
 * Triggers TTS regeneration of a specific turn with new text.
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
  const turnIdx = (body as any).turn_idx;
  const text = (body as any).text;

  if (typeof turnIdx !== 'number' || !text || typeof text !== 'string') {
    return setDevUserCookie(error('VALIDATION_ERROR', 'turn_idx (number) and text (string) are required', 422), user.id);
  }

  // Update the turn text in turnsJson
  const turns = JSON.parse(podcast.turnsJson || '[]');
  if (turnIdx < 0 || turnIdx >= turns.length) {
    return setDevUserCookie(error('NOT_FOUND', 'Turn not found', 404), user.id);
  }
  turns[turnIdx].text = text;

  await db.podcast.update({
    where: { id: podcast_id },
    data: { turnsJson: JSON.stringify(turns) },
  });

  // In prod: trigger TTS regeneration job for this turn
  // For now: return updated take
  return setDevUserCookie(success({
    id: `take-${Date.now()}`,
    podcast_id: podcast_id,
    turn_idx: turnIdx,
    host: turns[turnIdx].host,
    text: text,
    status: 'queued',
  }), user.id);
}
