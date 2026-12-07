/**
 * API: /api/v1/chapters/[id] — get a single chapter.
 * (Detail shape mirrors the chapter objects in GET /api/v1/notes/[id].)
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, notFound, forbidden } from '@/lib/learning';
import { loadChapterForUser } from '@/lib/chapters';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;
  const res = await loadChapterForUser(id, user);
  if ('status' in res) {
    return setDevUserCookie(res.status === 404 ? notFound('Chapter not found') : forbidden('You can only access your own chapters'), user.id);
  }
  const c = res.chapter;
  return setDevUserCookie(success({
    id: c.id,
    note_id: c.noteId,
    order: c.order,
    title: c.title,
    content: c.content,
  }), user.id);
}
