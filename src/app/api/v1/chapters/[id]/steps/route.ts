/**
 * API: /api/v1/chapters/[id]/steps — GET the chapter's learning steps.
 *
 * Steps are derived from the chapter's own content (see src/lib/chapters.ts):
 * each blank-line-separated section is one `read` step. A chapter with no
 * content has no steps. No step content is invented.
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, notFound, forbidden } from '@/lib/learning';
import { loadChapterForUser, deriveSteps } from '@/lib/chapters';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;
  const res = await loadChapterForUser(id, user);
  if ('status' in res) {
    return setDevUserCookie(res.status === 404 ? notFound('Chapter not found') : forbidden('You can only access your own chapters'), user.id);
  }
  const c = res.chapter;
  return setDevUserCookie(success({
    chapter_id: c.id,
    note_id: c.noteId,
    title: c.title,
    steps: deriveSteps(c),
  }), user.id);
}
