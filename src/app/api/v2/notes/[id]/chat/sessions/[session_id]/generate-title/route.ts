/**
 * API: /api/v2/notes/[id]/chat/sessions/[session_id]/generate-title — AI title for session.
 * Per pelajarin RECON-DEEP-v13 source: v2-chat.ts confirmed.
 *
 * POST { message } → { data: { title: string } }
 *
 * Server generates a short title from the first user message.
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; session_id: string }> }) {
  const user = await ensureDevUser(req);
  const { id, session_id } = await params;

  const note = await db.studyNote.findUnique({ where: { id } });
  if (!note || note.userId !== user.id) {
    return error('NOT_FOUND', 'Note not found', 404);
  }

  const session = await db.chatSession.findUnique({ where: { id: session_id } });
  if (!session || session.noteId !== id) {
    return error('NOT_FOUND', 'Session not found', 404);
  }

  const body = await req.json().catch(() => ({}));
  const message = (body as any).message;
  if (!message || typeof message !== 'string') {
    return error('VALIDATION_ERROR', 'message is required', 422);
  }

  // Generate title: first 60 chars of first message, truncated
  const title = message.trim().slice(0, 60) + (message.length > 60 ? '…' : '') || 'Percakapan Baru';

  await db.chatSession.update({
    where: { id: session_id },
    data: { title },
  });

  return setDevUserCookie(success({ title }), user.id);
}
