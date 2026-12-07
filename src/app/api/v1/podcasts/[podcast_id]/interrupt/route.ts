/**
 * API: /api/v1/podcasts/[podcast_id]/interrupt — ask a question mid-podcast.
 * Per pelajarin RECON-DEEP-v13 source: queries/podcasts.ts confirmed.
 *
 * POST { question, at_seconds?, voice_language? } → { data: PodcastInterruption }
 *
 * The AI answers the question in the host's voice. This is interactive podcast.
 * In dev: create interruption record + answer via LLM + TTS.
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';
import ZAI from 'z-ai-web-dev-sdk';

export async function POST(req: NextRequest, { params }: { params: Promise<{ podcast_id: string }> }) {
  const user = await ensureDevUser(req);
  const { podcast_id } = await params;

  const podcast = await db.podcast.findUnique({ where: { id: podcast_id } });
  if (!podcast || podcast.userId !== user.id) {
    return setDevUserCookie(error('NOT_FOUND', 'Podcast not found', 404), user.id);
  }

  if (podcast.status !== 'ready') {
    return setDevUserCookie(error('NOT_READY', 'Podcast is not ready yet', 409), user.id);
  }

  const body = await req.json().catch(() => ({}));
  const question = (body as any).question;
  const atSeconds = (body as any).at_seconds || 0;

  if (!question || typeof question !== 'string') {
    return setDevUserCookie(error('VALIDATION_ERROR', 'question is required', 422), user.id);
  }

  // Create interruption record (thinking status)
  const interruption = await db.podcastInterruption.create({
    data: {
      podcastId: podcast_id,
      question,
      atSeconds: atSeconds,
      status: 'thinking',
    },
  });

  // In background: answer via LLM (using note context) + TTS
  // For now: return interruption with status "thinking"
  // Real impl would trigger async job for answer + TTS synthesis

  return setDevUserCookie(success({
    id: interruption.id,
    at_seconds: interruption.atSeconds,
    question: interruption.question,
    answer: null,
    answer_audio_url: null,
    duration_seconds: null,
    status: 'thinking',
    error_code: null,
    created_at: interruption.createdAt.toISOString(),
  }), user.id);
}
