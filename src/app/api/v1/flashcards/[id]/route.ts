/**
 * API: /api/v1/flashcards/[id] — get, update, delete a single flashcard.
 *
 * GET    — single card with its FSRS state.
 * PATCH  — edit front/back, and/or record an FSRS review: when the body
 *          carries a grade (`grade` / `rating` / `review_grade` /
 *          `fsrs_rating`, 1-4 | Again/Hard/Good/Easy |
 *          Lupa/Susah/Bisa/Gampang), the new FSRS state is computed with
 *          src/lib/fsrs.ts and stored in `fsrsStateJson`. Without a grade
 *          the call is a plain edit.
 * DELETE — delete the card (note.flashcardCount is decremented).
 *
 * This route is what the v2 proxy maps PATCH/DELETE /flashcards/{id} to.
 * Previously the proxy sent those calls to /api/v1/notes/{flashcardId}/
 * flashcards, treating the flashcard id as a note id — wrong address.
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error, notFound, forbidden, validationError } from '@/lib/learning';
import { db } from '@/lib/db';
import { gradeFromBody, parseStoredState, reviewCard, serializeState } from '@/lib/fsrs';

type Ctx = { params: Promise<{ id: string }> };

async function loadCardForUser(req: NextRequest, id: string) {
  const user = await ensureDevUser(req);
  const card = await db.flashcard.findUnique({
    where: { id },
    include: { note: { select: { id: true, userId: true } } },
  });
  if (!card) return { user, card: null as null, status: 404 as const };
  if (card.note.userId !== user.id) return { user, card: null as null, status: 403 as const };
  return { user, card, status: 200 as const };
}

function present(card: { id: string; front: string; back: string; fsrsStateJson: string | null }) {
  return { id: card.id, front: card.front, back: card.back, fsrs_state: card.fsrsStateJson };
}

export async function GET(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const { user, card, status } = await loadCardForUser(req, id);
  if (!card) {
    return setDevUserCookie(status === 404 ? notFound('Flashcard not found') : forbidden('You can only access your own flashcards'), user.id);
  }
  return setDevUserCookie(success(present(card)), user.id);
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const { user, card, status } = await loadCardForUser(req, id);
  if (!card) {
    return setDevUserCookie(status === 404 ? notFound('Flashcard not found') : forbidden('You can only edit your own flashcards'), user.id);
  }

  const body = await req.json().catch(() => ({})) as Record<string, any>;
  const { front, back } = body;

  // A grade present but unrecognized is a client bug — fail loudly instead
  // of silently treating the review as a plain edit.
  const gradeFields = ['grade', 'rating', 'review_grade', 'fsrs_rating'];
  const hasGradeField = gradeFields.some((f) => body?.[f] !== undefined && body?.[f] !== null);
  const grade = gradeFromBody(body);
  if (hasGradeField && grade === null) {
    return setDevUserCookie(validationError([
      { field: 'grade', message: 'Expected 1-4, Again/Hard/Good/Easy, or Lupa/Susah/Bisa/Gampang', type: 'invalid_value' },
    ]), user.id);
  }

  const data: { front?: string; back?: string; fsrsStateJson?: string } = {};
  if (typeof front === 'string' && front.trim()) data.front = front;
  if (typeof back === 'string' && back.trim()) data.back = back;

  if (grade !== null) {
    const prev = parseStoredState(card.fsrsStateJson);
    const next = reviewCard(prev, grade);
    data.fsrsStateJson = serializeState(next);
  }

  if (Object.keys(data).length === 0) {
    return setDevUserCookie(error('NO_CHANGES', 'Nothing to update: send front, back, or a grade.', 400), user.id);
  }

  const updated = await db.flashcard.update({ where: { id }, data });

  if (grade !== null) {
    // Same fire-and-forget gamification event the generate route uses.
    await fetch(`${req.nextUrl.origin}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_name: 'flashcard_reviewed', note_id: card.noteId, flashcard_id: id }),
    }).catch(() => {});
  }

  return setDevUserCookie(success(present(updated)), user.id);
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const { user, card, status } = await loadCardForUser(req, id);
  if (!card) {
    return setDevUserCookie(status === 404 ? notFound('Flashcard not found') : forbidden('You can only delete your own flashcards'), user.id);
  }

  await db.flashcard.delete({ where: { id } });
  // Decrement the denormalized counter, never below zero.
  await db.studyNote.updateMany({
    where: { id: card.noteId, flashcardCount: { gt: 0 } },
    data: { flashcardCount: { decrement: 1 } },
  });

  return setDevUserCookie(success({ deleted: id }), user.id);
}
