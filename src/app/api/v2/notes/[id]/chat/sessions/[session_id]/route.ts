/**
 * API: /api/v2/notes/[id]/chat/sessions/[session_id] — rename + delete session.
 * Per pelajarin RECON-DEEP-v13 source: v2-chat.ts confirmed.
 *
 * PATCH  { title } → { data: { id, title, message_count, created_at, updated_at } }
 * DELETE → { data: { deleted: true } }
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; session_id: string }> }) {
  const user = await ensureDevUser(req);
  const { id, session_id } = await params;

  const note = await db.studyNote.findUnique({ where: { id } });
  if (!note || note.userId !== user.id) {
    return error('NOT_FOUND', 'Note not found', 404);
  }

  const session = await db.chatSession.findUnique({
    where: { id: session_id },
    include: { messages: { select: { id: true } } },
  });
  if (!session || session.noteId !== id) {
    return error('NOT_FOUND', 'Session not found', 404);
  }

  const body = await req.json().catch(() => ({}));
  const title = (body as any).title;
  if (!title || typeof title !== 'string') {
    return error('VALIDATION_ERROR', 'title is required', 422);
  }

  const updated = await db.chatSession.update({
    where: { id: session_id },
    data: { title: title.slice(0, 200) },
  });

  return setDevUserCookie(success({
    id: updated.id,
    title: updated.title,
    message_count: session.messages.length,
    created_at: updated.createdAt.toISOString(),
    updated_at: updated.updatedAt.toISOString(),
  }), user.id);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string; session_id: string }> }) {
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

  await db.chatSession.delete({ where: { id: session_id } });

  return setDevUserCookie(success({ deleted: true }), user.id);
}
