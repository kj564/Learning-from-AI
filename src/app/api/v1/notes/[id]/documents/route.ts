/**
 * API: /api/v1/notes/[id]/documents — GET the documents linked to a note.
 *
 * This is the correct per-note target for the v2 proxy's
 * GET /notes/{id}/documents, which previously mapped to the GLOBAL
 * /api/v1/documents list. Item shape matches /api/v1/documents; page-based
 * pagination (the v2 client requests ?page=1&limit=50).
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, successWithPagination, notFound, forbidden, parsePagination, pagePaginationMeta } from '@/lib/learning';
import { db } from '@/lib/db';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;

  const note = await db.studyNote.findUnique({ where: { id } });
  if (!note) return setDevUserCookie(notFound('Note not found'), user.id);
  if (note.userId !== user.id && !note.isPublic) return setDevUserCookie(forbidden('You do not have access to this note'), user.id);

  const fileIds: string[] = JSON.parse(note.fileIdsJson || '[]');
  // NOTE: the generated Prisma client in this worktree is stale (it has no
  // model types — every .map over a Prisma result in the repo is already a
  // TS7006 in baseline), so the rows are typed structurally here.
  type DocRow = {
    id: string; filename: string; contentType: string; sizeBytes: number;
    extractionStatus: string; durationSeconds: number | null;
    youtubeVideoId: string | null; createdAt: Date;
  };
  // Preserve the note's attachment order.
  const docs = (await db.studyDocument.findMany({ where: { id: { in: fileIds } } })) as DocRow[];
  const byId = new Map<string, DocRow>(docs.map((d: DocRow): [string, DocRow] => [d.id, d]));
  const ordered: DocRow[] = fileIds
    .map((fid: string): DocRow | undefined => byId.get(fid))
    .filter((d: DocRow | undefined): d is DocRow => !!d);

  const { page, limit } = parsePagination(req);
  const totalCount = ordered.length;
  const pageItems = ordered.slice((page - 1) * limit, page * limit);

  return setDevUserCookie(successWithPagination(
    pageItems.map((d) => ({
      id: d.id,
      filename: d.filename,
      content_type: d.contentType,
      size_bytes: d.sizeBytes,
      extraction_status: d.extractionStatus,
      duration_seconds: d.durationSeconds,
      youtube_video_id: d.youtubeVideoId,
      created_at: d.createdAt,
    })),
    pagePaginationMeta(page, limit, totalCount),
  ), user.id);
}
