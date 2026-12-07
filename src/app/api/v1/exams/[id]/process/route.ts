/**
 * API: POST /api/v1/exams/[id]/process — assemble an ExamPaper from
 * questions that already exist across the exam's source notes.
 *
 * Body (all optional):
 *   { note_ids?: string[], count?: number, mc_count?: number, sa_count?: number }
 * Source notes resolve in this order:
 *   1. `note_ids` from the body (must belong to the user)
 *   2. all notes of the exam's subject (when the exam has a subject_id)
 *   3. otherwise 422 NO_SOURCE_NOTES
 *
 * The paper stores a snapshot of the picked questions as JSON
 * ({question_id, note_id, quiz_id, type, question, options, keywords,
 * answer, explanation, hint, difficulty, xp}) so the exam player can run
 * fully offline from the paper — the same shape the quiz list endpoint
 * returns per question. Exam status moves pending → completed; if no
 * usable questions exist the exam is left untouched and 400 NO_QUESTIONS
 * is returned.
 *
 * This is a synchronous build (questions already exist — no LLM call),
 * so there is no job/polling step.
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error, notFound, forbidden, validationError } from '@/lib/learning';
import { db } from '@/lib/db';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;

  const exam = await db.exam.findUnique({ where: { id } });
  if (!exam) return setDevUserCookie(notFound('Exam not found'), user.id);
  if (exam.userId !== user.id) return setDevUserCookie(forbidden('You can only process your own exams'), user.id);

  const body = await req.json().catch(() => ({}));
  const count = Math.max(1, Math.min(100, typeof body.count === 'number' ? body.count : 10));
  const mcCount = typeof body.mc_count === 'number' ? Math.max(0, body.mc_count) : undefined;
  const saCount = typeof body.sa_count === 'number' ? Math.max(0, body.sa_count) : undefined;

  // Resolve source notes.
  let noteIds: string[] = Array.isArray(body.note_ids) ? body.note_ids.filter((n: any) => typeof n === 'string') : [];
  if (noteIds.length === 0 && exam.subjectId) {
    const subjectNotes = await db.studyNote.findMany({
      where: { userId: user.id, subjectId: exam.subjectId },
      select: { id: true },
    });
    noteIds = subjectNotes.map((n: { id: string }) => n.id);
  }
  if (noteIds.length === 0) {
    return setDevUserCookie(error('NO_SOURCE_NOTES', 'No source notes: pass note_ids or set a subject on the exam.', 422), user.id);
  }

  const notes = await db.studyNote.findMany({
    where: { id: { in: noteIds }, userId: user.id },
    select: { id: true, title: true },
  });
  if (notes.length === 0) {
    return setDevUserCookie(validationError([{ field: 'body.note_ids', message: 'No matching notes found', type: 'invalid_type' }]), user.id);
  }
  const noteTitleById: Map<string, string> = new Map(notes.map((n: { id: string; title: string }) => [n.id, n.title] as [string, string]));

  // All questions from quizzes of those notes.
  const quizzes = await db.quiz.findMany({
    where: { noteId: { in: notes.map((n: { id: string; title: string }) => n.id) } },
    include: { questions: { orderBy: { order: 'asc' } } },
  });

  interface ExamQuestionSnapshot {
    question_id: string;
    quiz_id: string;
    note_id: string;
    note_title: string | null;
    type: string;
    question: string;
    options: string[] | null;
    keywords: string[] | undefined;
    answer: string;
    explanation: string | null;
    hint: string | null;
    difficulty: string;
    xp: number;
  }

  interface QuizRow {
    id: string;
    noteId: string;
    questions: Array<{
      id: string; type: string; question: string; optionsJson: string | null;
      answer: string; explanation: string | null; hint: string | null;
      difficulty: string; xp: number;
    }>;
  }

  const pool: ExamQuestionSnapshot[] = (quizzes as QuizRow[]).flatMap((quiz) =>
    quiz.questions.map((q) => {
      let parsed: string[] | null = null;
      try { parsed = q.optionsJson ? JSON.parse(q.optionsJson) : null; } catch { parsed = null; }
      const isSa = q.type === 'sa';
      return {
        question_id: q.id,
        quiz_id: quiz.id,
        note_id: quiz.noteId,
        note_title: noteTitleById.get(quiz.noteId) || null,
        type: q.type,
        question: q.question,
        options: isSa ? null : parsed,
        keywords: isSa ? (parsed || []) : undefined,
        answer: q.answer,
        explanation: q.explanation,
        hint: q.hint,
        difficulty: q.difficulty,
        xp: q.xp,
      };
    }),
  );

  if (pool.length === 0) {
    return setDevUserCookie(error('NO_QUESTIONS', 'Source notes have no quiz questions yet. Generate a quiz first.', 400), user.id);
  }

  // Pick questions: honour mc/sa counts when given, otherwise take `count`
  // mixed. Shuffle so repeated processing gives a different paper.
  const shuffled = shuffle(pool);
  let picked: typeof pool;
  if (mcCount !== undefined || saCount !== undefined) {
    const mcPool = shuffled.filter((q) => q.type !== 'sa');
    const saPool = shuffled.filter((q) => q.type === 'sa');
    const takeMc = mcCount ?? Math.max(0, count - (saCount ?? 0));
    const takeSa = saCount ?? Math.max(0, count - (mcCount ?? 0));
    picked = [...mcPool.slice(0, takeMc), ...saPool.slice(0, takeSa)];
    picked = shuffle(picked);
  } else {
    picked = shuffled.slice(0, count);
  }
  if (picked.length === 0) {
    return setDevUserCookie(error('NO_QUESTIONS', 'No questions match the requested mc/sa mix.', 400), user.id);
  }

  const sourceNoteIds = Array.from(new Set(picked.map((q) => q.note_id)));
  const paper = await db.examPaper.create({
    data: {
      examId: id,
      title: exam.title,
      sourceNoteIdsJson: JSON.stringify(sourceNoteIds),
      questionsJson: JSON.stringify(picked),
    },
  });

  await db.exam.update({
    where: { id },
    data: { status: 'completed', paperCount: { increment: 1 } },
  });

  return setDevUserCookie(success({
    exam_id: id,
    paper_id: paper.id,
    question_count: picked.length,
    source_note_ids: sourceNoteIds,
    questions: picked,
  }, 201), user.id);
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
