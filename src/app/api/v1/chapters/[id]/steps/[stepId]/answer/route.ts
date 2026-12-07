/**
 * API: /api/v1/chapters/[id]/steps/[stepId]/answer — POST {choice}.
 *
 * Local steps are all `read` steps (derived from chapter content — see
 * src/lib/chapters.ts), so there is no right/wrong answer to validate:
 * answering a step acknowledges it as read. `choice` is required (same
 * body shape as pelajarin: {choice}) and echoed back.
 *
 * NOTE: per-step progress is NOT persisted — there is no Step/ChapterProgress
 * model in the schema, and no DB migration is in scope for this change.
 * If durable step progress is wanted later, add a ChapterProgress model.
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, notFound, forbidden, validationError } from '@/lib/learning';
import { loadChapterForUser, findStep } from '@/lib/chapters';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; stepId: string }> }) {
  const user = await ensureDevUser(req);
  const { id, stepId } = await params;
  const res = await loadChapterForUser(id, user);
  if ('status' in res) {
    return setDevUserCookie(res.status === 404 ? notFound('Chapter not found') : forbidden('You can only access your own chapters'), user.id);
  }
  const step = findStep(res.chapter, stepId);
  if (!step) {
    return setDevUserCookie(notFound('Step not found'), user.id);
  }

  const body = await req.json().catch(() => ({})) as Record<string, any>;
  if (body?.choice === undefined) {
    return setDevUserCookie(validationError([
      { field: 'body.choice', message: 'Required', type: 'invalid_type' },
    ]), user.id);
  }

  return setDevUserCookie(success({
    chapter_id: id,
    step_id: step.id,
    completed: true,
    correct: null, // read steps have no right/wrong answer
    choice: body.choice,
  }), user.id);
}
