/**
 * Chapter helpers — shared by the /api/v1/chapters/* routes.
 *
 * NOTE on steps: Bimo has no Step/Question model for chapters (Prisma
 * `Chapter` only carries title + content), and pelajarin's step payload
 * was never observed — only the endpoint surface (GET /chapters/{id}/steps,
 * POST .../steps/{stepId}/answer {choice}, POST .../complete,
 * POST .../generate). So steps are DERIVED deterministically from the
 * chapter's own content: each blank-line-separated section becomes one
 * "read" step. No step content is invented; a chapter with no content
 * yields no steps. If interactive quiz steps are wanted later, they need
 * a real Step model (schema change + migration).
 */

import { db } from '@/lib/db';
import type { LearningUser } from '@/lib/learning';

export interface ChapterStep {
  id: string;
  order: number;
  type: 'read';
  title: string;
  content: string;
}

export interface ChapterWithNote {
  id: string;
  noteId: string;
  order: number;
  title: string;
  content: string | null;
  note: { id: string; userId: string; title: string; content: string | null; fileIdsJson: string };
}

/**
 * Load a chapter + its parent note, enforcing ownership.
 * Returns `{ chapter }` on success, `{ status: 404 }` when the chapter
 * does not exist, `{ status: 403 }` when it belongs to someone else.
 */
export async function loadChapterForUser(
  chapterId: string,
  user: LearningUser,
): Promise<
  | { chapter: ChapterWithNote }
  | { status: 404 | 403 }
> {
  const chapter = await db.chapter.findUnique({
    where: { id: chapterId },
    include: { note: true },
  });
  if (!chapter) return { status: 404 };
  if (chapter.note.userId !== user.id) return { status: 403 };
  return {
    chapter: {
      id: chapter.id,
      noteId: chapter.noteId,
      order: chapter.order,
      title: chapter.title,
      content: chapter.content,
      note: {
        id: chapter.note.id,
        userId: chapter.note.userId,
        title: chapter.note.title,
        content: chapter.note.content,
        fileIdsJson: chapter.note.fileIdsJson,
      },
    },
  };
}

/** Split chapter markdown into sections; each section is one read step. */
export function deriveSteps(chapter: { title: string; content: string | null }): ChapterStep[] {
  const content = (chapter.content || '').trim();
  if (!content) return [];
  const chunks = content
    .split(/\n\s*\n/)
    .map((c) => c.trim())
    .filter(Boolean);
  return chunks.map((chunk, i) => {
    const firstLine = chunk.split('\n')[0].replace(/^#{1,6}\s*/, '').trim();
    return {
      id: `step-${i + 1}`,
      order: i + 1,
      type: 'read' as const,
      title: firstLine.length > 0 ? firstLine.slice(0, 80) : `Bagian ${i + 1}`,
      content: chunk,
    };
  });
}

/** Find one derived step by id, or null. */
export function findStep(chapter: { title: string; content: string | null }, stepId: string): ChapterStep | null {
  return deriveSteps(chapter).find((s) => s.id === stepId) ?? null;
}

/** Source text for (re)generating a chapter: note content + linked docs. */
export async function chapterSourceText(note: { content: string | null; fileIdsJson: string }): Promise<string> {
  let text = note.content || '';
  const fileIds: string[] = JSON.parse(note.fileIdsJson || '[]');
  if (fileIds.length > 0) {
    // Structural typing: the generated Prisma client in this worktree is
    // stale and carries no model types (see documents route note).
    const docs = (await db.studyDocument.findMany({ where: { id: { in: fileIds } } })) as { extractedText: string | null }[];
    text = docs.map((d: { extractedText: string | null }) => d.extractedText || '').join('\n\n') + '\n\n' + text;
  }
  return text;
}
