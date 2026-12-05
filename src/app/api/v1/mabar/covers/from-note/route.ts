/**
 * API: /api/v1/mabar/covers/from-note — AI generate cover image from a note.
 * Per pelajarin RECON-DEEP-v6: POST { note_id } → { data: { cover_url } }
 *
 * Generates a cover image (webp) for a MABAR quiz from a note's content.
 * Stored on CDN under owned/<user_id>/mabar-images/<uuid>.webp
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';
import { randomUUID } from 'crypto';

export async function POST(req: NextRequest) {
  const user = await ensureDevUser(req);
  const body = await req.json().catch(() => ({}));
  const { note_id, quiz_id } = body as any;

  if (!note_id && !quiz_id) {
    return error('VALIDATION_ERROR', 'note_id or quiz_id is required', 422);
  }

  // In real impl: call image generation API (DALL-E, Stable Diffusion) with note title as prompt.
  // For now, return a placeholder cover URL.
  const coverId = randomUUID();
  const coverUrl = `https://cdn.bimo.id/files/owned/${user.id}/mabar-images/${coverId}.webp`;

  // If quiz_id provided, update the quiz's cover
  if (quiz_id) {
    await db.mabarQuiz.update({
      where: { id: quiz_id },
      data: { coverUrl },
    });
  }

  return setDevUserCookie(success({
    cover_url: coverUrl,
    cover_id: coverId,
  }), user.id);
}
