/**
 * API: /api/v1/mabar/quizzes/generate — AI generate MABAR quiz from a note.
 * Per pelajarin RECON-DEEP-v6: POST { note_id, count } → async job → quiz.
 *
 * Generates MC questions from note material. Triggers async job
 * (same pattern as flashcard/quiz generation — SSE stream for progress).
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';

export async function POST(req: NextRequest) {
  const user = await ensureDevUser(req);
  const body = await req.json().catch(() => ({}));
  const { note_id, count = 5 } = body as any;

  if (!note_id) {
    return error('VALIDATION_ERROR', 'note_id is required', 422);
  }

  // Find the note
  const note = await db.studyNote.findUnique({ where: { id: note_id } });
  if (!note || note.userId !== user.id) {
    return error('NOT_FOUND', 'Note not found', 404);
  }

  // Create async job
  const job = await db.studyJob.create({
    data: {
      id: `mabar-quiz-${note_id}`,
      jobType: 'mabar-quiz',
      userId: user.id,
      noteId: note_id,
      status: 'queued',
      progress: 0,
    },
  });

  // In real impl: trigger background worker to generate questions via LLM.
  // For now, return job_id — client polls /api/v1/jobs/mabar-quiz-<note_id>/stream

  return setDevUserCookie(success({
    job_id: job.id,
    note_id: note_id,
    count,
    status: 'queued',
  }), user.id);
}
