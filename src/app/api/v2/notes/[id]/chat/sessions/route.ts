/**
 * API: /api/v2/notes/[id]/chat/sessions — list + create chat sessions for a note.
 * Per pelajarin RECON-DEEP-v7: chat sessions are SCOPED TO NOTES (not top-level).
 *
 * GET  → { data: [{ id, title, message_count, created_at, updated_at }] }
 * POST → { data: { id, title, message_count: 0, created_at, updated_at } }
 *
 * Session title defaults to "Percakapan Baru" (pelajarin pattern).
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';
import type { ChatSessionRow } from '@/lib/prisma-types';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;

  // Verify note ownership
  const note = await db.studyNote.findUnique({ where: { id } });
  if (!note || note.userId !== user.id) {
    return error('NOT_FOUND', 'Note not found', 404);
  }

  const sessions: (ChatSessionRow & { messages: { id: string }[] })[] = await db.chatSession.findMany({
    where: { noteId: id },
    orderBy: { updatedAt: 'desc' },
    include: { messages: { select: { id: true } } },
  });

  return setDevUserCookie(success(sessions.map(s => ({
    id: s.id,
    title: 'Percakapan Baru', // pelajarin default title
    message_count: s.messages.length,
    created_at: s.createdAt.toISOString(),
    updated_at: s.updatedAt.toISOString(),
  }))), user.id);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;

  const note = await db.studyNote.findUnique({ where: { id } });
  if (!note || note.userId !== user.id) {
    return error('NOT_FOUND', 'Note not found', 404);
  }

  const session = await db.chatSession.create({
    data: { noteId: id },
  });

  return setDevUserCookie(success({
    id: session.id,
    title: 'Percakapan Baru',
    message_count: 0,
    created_at: session.createdAt.toISOString(),
    updated_at: session.updatedAt.toISOString(),
  }, 201), user.id);
}
