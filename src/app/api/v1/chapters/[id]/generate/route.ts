/**
 * API: /api/v1/chapters/[id]/generate — POST regenerates a chapter's
 * content from the parent note's source text (note content + linked
 * documents) via the local LLM generator, then saves it.
 * Returns 400 NO_CONTENT when the note has no source text to work from.
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error, notFound, forbidden } from '@/lib/learning';
import { db } from '@/lib/db';
import { loadChapterForUser, chapterSourceText } from '@/lib/chapters';
import { generateChapterContent } from '@/lib/study-generator';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;
  const res = await loadChapterForUser(id, user);
  if ('status' in res) {
    return setDevUserCookie(res.status === 404 ? notFound('Chapter not found') : forbidden('You can only access your own chapters'), user.id);
  }
  const chapter = res.chapter;

  const text = await chapterSourceText(chapter.note);
  if (!text.trim()) {
    return setDevUserCookie(error('NO_CONTENT', 'Note has no content. Upload a file first.', 400), user.id);
  }

  try {
    const content = await generateChapterContent(chapter.note.title, chapter.title, text);
    if (!content.trim()) {
      return setDevUserCookie(error('GENERATION_FAILED', 'Generator returned empty content.', 500), user.id);
    }
    const updated = await db.chapter.update({
      where: { id },
      data: { content },
    });
    return setDevUserCookie(success({ id: updated.id, note_id: updated.noteId, title: updated.title, content: updated.content }), user.id);
  } catch (e) {
    return setDevUserCookie(error('GENERATION_FAILED', e instanceof Error ? e.message : String(e), 500), user.id);
  }
}
