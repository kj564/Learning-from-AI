/**
 * API: /api/v1/chapters/[id]/complete — POST marks a chapter complete.
 *
 * Completion is recorded as a `chapter_completed` activity event (same
 * fire-and-forget pattern the flashcard/quiz routes use for gamification:
 * it updates the user's streak). There is no per-chapter progress column
 * in the schema, so completion is NOT durably stored per chapter — the
 * Belajar tab still derives progress the way it does today. A
 * ChapterProgress model (schema change + migration) is needed for durable
 * per-chapter completion.
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, notFound, forbidden } from '@/lib/learning';
import { loadChapterForUser } from '@/lib/chapters';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;
  const res = await loadChapterForUser(id, user);
  if ('status' in res) {
    return setDevUserCookie(res.status === 404 ? notFound('Chapter not found') : forbidden('You can only access your own chapters'), user.id);
  }

  await fetch(`${req.nextUrl.origin}/api/v1/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event_name: 'chapter_completed', note_id: res.chapter.noteId, chapter_id: id }),
  }).catch(() => {});

  return setDevUserCookie(success({ chapter_id: id, note_id: res.chapter.noteId, completed: true }), user.id);
}
