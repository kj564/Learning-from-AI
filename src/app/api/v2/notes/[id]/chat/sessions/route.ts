/**
 * API: /api/v2/notes/[id]/chat/sessions — list + create chat sessions for a note.
 * Per pelajarin RECON-DEEP-v13 source: v2-chat.ts confirmed.
 *
 * GET  → { data: [{ id, title, message_count, created_at, updated_at }] }
 * POST → { data: { id, title, message_count: 0, created_at, updated_at } }
 *   body: { title?: string } — optional title, defaults to "Percakapan Baru"
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;

  const note = await db.studyNote.findUnique({ where: { id } });
  if (!note || note.userId !== user.id) {
    return error('NOT_FOUND', 'Note not found', 404);
  }

  const sessions = await db.chatSession.findMany({
    where: { noteId: id },
    orderBy: { updatedAt: 'desc' },
    include: { messages: { select: { id: true } } },
  });

  return setDevUserCookie(success(sessions.map(s => ({
    id: s.id,
    title: s.title,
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

  const body = await req.json().catch(() => ({}));
  const title = (body as any).title || 'Percakapan Baru';

  const session = await db.chatSession.create({
    data: { noteId: id, title },
  });

  return setDevUserCookie(success({
    id: session.id,
    title: session.title,
    message_count: 0,
    created_at: session.createdAt.toISOString(),
    updated_at: session.updatedAt.toISOString(),
  }), user.id);
}
