/**
 * API: /api/v2/notes/[id]/podcasts — get + create podcast for a note.
 * Per pelajarin RECON-DEEP-v13 source: queries/podcasts.ts confirmed.
 *
 * GET  → { data: Podcast | null } (one podcast per note)
 * POST → { data: PodcastWithJob } (creates + triggers generation job)
 *   body: { hosts: [host1, host2], length_minutes: 3|7, language, style?, voice_language?, format? }
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;

  const note = await db.studyNote.findUnique({ where: { id } });
  if (!note || note.userId !== user.id) {
    return setDevUserCookie(error('NOT_FOUND', 'Note not found', 404), user.id);
  }

  const podcast = await db.podcast.findFirst({
    where: { noteId: id },
    orderBy: { createdAt: 'desc' },
  });

  return setDevUserCookie(success(podcast ? {
    id: podcast.id,
    lesson_id: podcast.noteId,
    hosts: [podcast.host1, podcast.host2],
    prompt: podcast.prompt,
    length_minutes: podcast.lengthMinutes,
    language: podcast.language,
    style: podcast.style,
    voice_language: podcast.voiceLanguage,
    status: podcast.status,
    duration_seconds: podcast.durationSeconds,
    error_code: podcast.errorCode,
    created_at: podcast.createdAt.toISOString(),
    turns: JSON.parse(podcast.turnsJson || '[]'),
    progress: podcast.progress,
  } : null), user.id);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;

  const note = await db.studyNote.findUnique({ where: { id } });
  if (!note || note.userId !== user.id) {
    return setDevUserCookie(error('NOT_FOUND', 'Note not found', 404), user.id);
  }

  const body = await req.json().catch(() => ({}));
  const { hosts, length_minutes, language, style, voice_language, format, prompt } = body as any;

  const host1 = (hosts?.[0] as string) || 'pai';
  const host2 = (hosts?.[1] as string) || 'kiko';
  const lenMin = length_minutes === 7 ? 7 : 3;
  const lang = language === 'en' ? 'en' : 'id';

  // Create podcast record (queued status)
  const podcast = await db.podcast.create({
    data: {
      noteId: id,
      userId: user.id,
      host1, host2,
      prompt: prompt || '',
      lengthMinutes: lenMin,
      language: lang,
      style: style || 'podcast',
      voiceLanguage: voice_language || null,
      format: format || null,
      status: 'queued',
    },
  });

  // Create async job (per pelajarin pattern: POST creates → job_id → SSE stream)
  const job = await db.studyJob.create({
    data: {
      id: `podcast-${podcast.id}`,
      jobType: 'podcast',
      userId: user.id,
      noteId: id,
      status: 'queued',
      progress: 0,
    },
  });

  return setDevUserCookie(success({
    id: podcast.id,
    lesson_id: podcast.noteId,
    hosts: [podcast.host1, podcast.host2],
    prompt: podcast.prompt,
    length_minutes: podcast.lengthMinutes,
    language: podcast.language,
    style: podcast.style,
    status: podcast.status,
    created_at: podcast.createdAt.toISOString(),
    job_id: job.id,
  }), user.id);
}
