/**
 * API: /api/v1/follow/proof — submit social media follow screenshot.
 * Per pelajarin RECON-DEEP-v12 §4.3: POST FormData {image, target_id, feature, lesson_id?, note_id?}
 * → { data: { ok: bool, reason: string } }
 *
 * Server validates proof → on accept: +1 coin, unlock target.
 * Errors: 429 (too_many_tries), FOLLOW_PROOF_ALREADY_SPENT (duplicate).
 *
 * Bimo differentiator: TikTok follow (pelajarin uses IG/LinkedIn).
 * In dev: auto-accept all proofs (no manual review). In prod: add review queue.
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';
import { randomUUID } from 'crypto';
import path from 'path';
import { mkdir, writeFile } from 'fs/promises';

const STORAGE_ROOT = process.env.WORKSPACE_STORAGE_ROOT || '/home/z/agent-workspaces';

export async function POST(req: NextRequest) {
  const user = await ensureDevUser(req);

  // Parse FormData (not JSON — per pelajarin pattern)
  const formData = await req.formData();
  const image = formData.get('image') as File | null;
  const targetId = formData.get('target_id') as string | null;
  const feature = formData.get('feature') as string | null;
  const lessonId = formData.get('lesson_id') as string | null;
  const noteId = formData.get('note_id') as string | null;

  if (!image || !targetId || !feature) {
    return error('VALIDATION_ERROR', 'image, target_id, and feature are required', 422);
  }

  // Verify target exists
  const target = await db.followTarget.findUnique({ where: { id: targetId } });
  if (!target) {
    return error('NOT_FOUND', 'Target not found', 404);
  }

  // Check for duplicate proof (already spent)
  const existing = await db.followProof.findFirst({
    where: { userId: user.id, targetId, status: 'accepted' },
  });
  if (existing) {
    return error('FOLLOW_PROOF_ALREADY_SPENT', 'Proof already submitted for this target', 409);
  }

  // Rate limit: max 5 proofs per hour per user
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recentProofs = await db.followProof.count({
    where: { userId: user.id, createdAt: { gte: oneHourAgo } },
  });
  if (recentProofs >= 5) {
    return error('TOO_MANY_TRIES', 'Too many proof submissions. Try again later.', 429);
  }

  // Save proof image to local storage (in prod: upload to R2/CDN)
  const proofId = randomUUID();
  const proofDir = path.join(STORAGE_ROOT, user.id, 'follow-proofs');
  await mkdir(proofDir, { recursive: true });
  const proofPath = path.join(proofDir, `${proofId}.jpg`);
  const imageBuffer = Buffer.from(await image.arrayBuffer());
  await writeFile(proofPath, imageBuffer);
  const proofUrl = `/api/v1/documents/${user.id}/file?path=follow-proofs/${proofId}.jpg`;

  // Create proof record (auto-accept in dev)
  const proof = await db.followProof.create({
    data: {
      userId: user.id,
      targetId,
      feature,
      proofUrl,
      status: 'accepted',  // auto-accept in dev; manual review in prod
      lessonId: lessonId || null,
      noteId: noteId || null,
      reviewedAt: new Date(),
    },
  });

  // Award coin to user
  await db.userCoins.upsert({
    where: { userId: user.id },
    create: { userId: user.id, coins: 1 },
    update: { coins: { increment: 1 } },
  });

  return setDevUserCookie(success({
    ok: true,
    reason: 'accepted',
    proof_id: proof.id,
    coins: (await db.userCoins.findUnique({ where: { userId: user.id } }))?.coins || 1,
  }), user.id);
}
