/**
 * API: /api/v2/notes/[id]/chat/sessions/[session_id]/messages — list messages.
 * Per pelajarin RECON-DEEP-v7: GET → { data: Message[], count: N }
 *
 * Returns chat messages for a session. POST (send message + stream) is handled
 * by /api/v1/chat/completions (which accepts note_id + session_id).
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';
import type { ChatMessageRow } from '@/lib/prisma-types';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; session_id: string }> }) {
  const user = await ensureDevUser(req);
  const { id, session_id } = await params;

  // Verify session belongs to user's note
  const session = await db.chatSession.findUnique({
    where: { id: session_id },
    include: { note: true },
  });
  if (!session || session.noteId !== id || session.note.userId !== user.id) {
    return error('NOT_FOUND', 'Session not found', 404);
  }

  const messages: ChatMessageRow[] = await db.chatMessage.findMany({
    where: { sessionId: session_id },
    orderBy: { createdAt: 'asc' },
  });

  return setDevUserCookie(success(messages.map(m => ({
    id: m.id,
    role: m.role,
    content: m.content,
    created_at: m.createdAt.toISOString(),
  }))), user.id);
}
