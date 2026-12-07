/**
 * API: /api/v1/podcasts/[podcast_id]/director/voice — upload voice take.
 * Per pelajarin RECON-DEEP-v13 source: podcast-director.ts confirmed.
 *
 * POST FormData { file: Blob, host?: string } → { data: PodcastTake }
 * Upload user's own voice for a podcast segment.
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';
import { randomUUID } from 'crypto';
import path from 'path';
import { mkdir, writeFile } from 'fs/promises';

const STORAGE_ROOT = process.env.WORKSPACE_STORAGE_ROOT || '/home/z/agent-workspaces';

export async function POST(req: NextRequest, { params }: { params: Promise<{ podcast_id: string }> }) {
  const user = await ensureDevUser(req);
  const { podcast_id } = await params;

  const podcast = await db.podcast.findUnique({ where: { id: podcast_id } });
  if (!podcast || podcast.userId !== user.id) {
    return setDevUserCookie(error('NOT_FOUND', 'Podcast not found', 404), user.id);
  }

  const formData = await req.formData();
  const file = formData.get('file') as File | null;
  const host = (formData.get('host') as string) || 'pai';

  if (!file) {
    return setDevUserCookie(error('VALIDATION_ERROR', 'file is required', 422), user.id);
  }

  // Save voice file
  const takeId = randomUUID();
  const dir = path.join(STORAGE_ROOT, user.id, 'podcast-voice');
  await mkdir(dir, { recursive: true });
  const ext = file.name.split('.').pop() || 'webm';
  const filePath = path.join(dir, `${takeId}.${ext}`);
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(filePath, buffer);

  const audioUrl = `/api/v1/documents/${user.id}/file?path=podcast-voice/${takeId}.${ext}`;

  return setDevUserCookie(success({
    id: takeId,
    podcast_id: podcast_id,
    host,
    audio_url: audioUrl,
    status: 'ready',
  }), user.id);
}
