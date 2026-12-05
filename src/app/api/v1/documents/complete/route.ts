/**
 * API: /api/v1/documents/complete — upload completion callback.
 * Per pelajarin RECON-DEEP-v6: 3-step upload flow confirmed.
 *
 * Flow: presign → PUT to cdn → POST /documents/complete → process.
 * After PUT to R2/CDN, client tells server the upload is done.
 * Server marks document as READY and triggers async processing.
 *
 * Request: { document_id: string }
 * Response: { data: { id, status: "ready", created_at } }
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';

export async function POST(req: NextRequest) {
  const user = await ensureDevUser(req);
  const body = await req.json().catch(() => ({}));
  const { document_id } = body as any;

  if (!document_id) {
    return error('VALIDATION_ERROR', 'document_id is required', 422);
  }

  // Find the document (workspace file in our schema)
  const doc = await db.workspaceFile.findUnique({ where: { id: document_id } });
  if (!doc || doc.workspaceId !== user.id) {
    return error('NOT_FOUND', 'Document not found', 404);
  }

  // Mark as READY (UPLOADED → READY for processing)
  await db.workspaceFile.update({
    where: { id: document_id },
    data: { status: 'READY' },
  });

  return setDevUserCookie(success({
    id: doc.id,
    status: 'ready',
    created_at: doc.createdAt.toISOString(),
  }), user.id);
}
