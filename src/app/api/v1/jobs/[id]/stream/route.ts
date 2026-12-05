/**
 * API: /api/v1/jobs/[id]/stream — SSE progress stream for async jobs.
 * Per pelajarin RECON-DEEP-v10: SSE format confirmed.
 *
 * Format (matches pelajarin exactly):
 *   data: {"job_id":"flashcard-<note_id>","type":"flashcard","user_id":"<uuid>","status":"processing","result_id":"<note_id>","created_at":"<ISO>","updated_at":"<ISO>","progress":5}
 *   data: {"job_id":"...","status":"processing","progress":95}
 *   data: {"job_id":"...","status":"completed","progress":100,"count":5}
 *   data: [DONE]
 *
 * Key differences from old Bimo impl:
 * - NO `event: <name>` line — just `data: <JSON>\n\n`
 * - JobEvent schema: {job_id, type, user_id, status, result_id, created_at, updated_at, progress, count?, error?}
 * - Terminator: `data: [DONE]` (OpenAI-style)
 * - job_id format: `<type>-<resource_id>` (e.g. "flashcard-<note_id>")
 */

import { NextRequest } from 'next/server';
import { ensureDevUser } from '@/lib/learning';
import { db } from '@/lib/db';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;

  // Verify the job belongs to the user
  const job = await db.studyJob.findUnique({ where: { id } });
  if (!job || job.userId !== user.id) {
    return new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Job not found', request_id: crypto.randomUUID().slice(0, 8) } }), { status: 404, headers: { 'Content-Type': 'application/json' } });
  }

  // Derive job_id in pelajarin format: <type>-<resource_id>
  // job.id in DB is "flashcard-<note_id>" or "note-<note_id>" etc. (matches pelajarin)
  const jobId = job.id;
  const jobType = job.id.split('-')[0]; // "flashcard" | "note" | "quiz" | "podcast" | "exam"
  const resultId = job.id.split('-').slice(1).join('-'); // resource UUID

  const buildEvent = (overrides: Record<string, any> = {}) => ({
    job_id: jobId,
    type: jobType,
    user_id: user.id,
    status: job.status === 'running' ? 'processing' : job.status,
    result_id: resultId,
    created_at: job.createdAt.toISOString(),
    updated_at: new Date().toISOString(),
    progress: job.progress,
    ...overrides,
  });

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const emit = (data: any) => {
        if (data === '[DONE]') {
          controller.enqueue(encoder.encode(`data: [DONE]\n\n`));
        } else {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        }
      };

      // Poll DB every 2s for status changes
      let lastProgress = -1;
      let lastStatus = '';
      const pollInterval = setInterval(async () => {
        try {
          const current = await db.studyJob.findUnique({ where: { id } });
          if (!current) {
            emit(buildEvent({ status: 'error', error: { code: 'NOT_FOUND', message: 'Job not found' } }));
            emit('[DONE]');
            clearInterval(pollInterval);
            controller.close();
            return;
          }

          if (current.progress !== lastProgress || current.status !== lastStatus) {
            lastProgress = current.progress;
            lastStatus = current.status;
            emit(buildEvent({
              status: current.status === 'running' ? 'processing' : current.status,
              progress: current.progress,
              updated_at: current.updatedAt.toISOString(),
            }));
          }

          if (current.status === 'completed') {
            const result = current.resultJson ? JSON.parse(current.resultJson) : null;
            emit(buildEvent({
              status: 'completed',
              progress: 100,
              updated_at: current.updatedAt.toISOString(),
              ...(result?.count != null ? { count: result.count } : {}),
              ...(result ? { result } : {}),
            }));
            emit('[DONE]');
            clearInterval(pollInterval);
            controller.close();
          } else if (current.status === 'failed' || current.status === 'timeout' || current.status === 'cancelled') {
            emit(buildEvent({
              status: 'error',
              error: { code: current.status.toUpperCase(), message: current.errorMessage || current.status },
            }));
            emit('[DONE]');
            clearInterval(pollInterval);
            controller.close();
          }
        } catch {
          // continue polling
        }
      }, 2000);

      // Emit initial state
      emit(buildEvent({
        status: job.status === 'running' ? 'processing' : job.status,
        progress: job.progress,
      }));

      // Clean up on abort
      req.signal.addEventListener('abort', () => {
        clearInterval(pollInterval);
        try { controller.close(); } catch {}
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
