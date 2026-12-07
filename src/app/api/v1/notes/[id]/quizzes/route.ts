/**
 * API: /api/v1/notes/[id]/quizzes — GET list + POST generate.
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, successWithPagination, error, notFound, cursorPaginationMeta } from '@/lib/learning';
import { db } from '@/lib/db';
import { generateQuiz } from '@/lib/study-generator';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;
  const url = new URL(req.url);
  const limit = Math.min(100, parseInt(url.searchParams.get('limit') || '20', 10));
  const cursor = url.searchParams.get('cursor');

  const note = await db.studyNote.findUnique({ where: { id } });
  if (!note || note.userId !== user.id) return setDevUserCookie(notFound('Note not found'), user.id);

  const quizzes = await db.quiz.findMany({
    where: { noteId: id },
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
    include: { questions: true },
    ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
  });
  const hasMore = quizzes.length > limit;
  const items = hasMore ? quizzes.slice(0, limit) : quizzes;
  return setDevUserCookie(successWithPagination(
    items.map(q => ({ id: q.id, title: q.title, question_count: q.questions.length, questions: q.questions.map(qs => serializeQuestion(qs)) })),
    cursorPaginationMeta(hasMore ? items[items.length - 1].id : null, limit),
  ), user.id);
}

/**
 * Serialize a Question row.
 *
 * SA questions have no options: their grading keywords are stored JSON-encoded
 * in `optionsJson` until the staged `keywordsJson` column is activated
 * (see prisma/schema.prisma — needs `prisma generate` + `db push`).
 * For SA we expose them as `keywords` and return `options: null`.
 */
function serializeQuestion(qs: {
  id: string; type: string; question: string; optionsJson: string | null;
  answer: string; explanation: string | null; hint: string | null;
  difficulty: string; xp: number;
}) {
  const isSa = qs.type === 'sa';
  let parsed: string[] | null = null;
  try { parsed = qs.optionsJson ? JSON.parse(qs.optionsJson) : null; } catch { parsed = null; }
  return {
    id: qs.id,
    type: qs.type,
    question: qs.question,
    options: isSa ? null : parsed,
    keywords: isSa ? (parsed || []) : undefined,
    answer: qs.answer,
    explanation: qs.explanation,
    hint: qs.hint,
    difficulty: qs.difficulty,
    xp: qs.xp,
  };
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;

  const note = await db.studyNote.findUnique({ where: { id } });
  if (!note || note.userId !== user.id) return setDevUserCookie(notFound('Note not found'), user.id);

  const body = await req.json().catch(() => ({}));
  const count = body.count || 5;
  // Short-answer mix: { sa_count: 2 } generates 2 SA + (count - 2) MC.
  // { types: ['sa'] } generates all-SA; { types: ['mc', 'sa'] } splits evenly.
  const saCount = typeof body.sa_count === 'number' ? Math.max(0, Math.min(count, body.sa_count))
    : Array.isArray(body.types) && body.types.includes('sa') && !body.types.includes('mc') ? count
    : Array.isArray(body.types) && body.types.includes('sa') ? Math.floor(count / 2)
    : 0;
  const mcCount = typeof body.mc_count === 'number' ? Math.max(0, body.mc_count) : count - saCount;

  // Get text
  let text = note.content || '';
  const fileIds: string[] = JSON.parse(note.fileIdsJson || '[]');
  if (fileIds.length > 0) {
    const docs = await db.studyDocument.findMany({ where: { id: { in: fileIds } } });
    text = docs.map(d => d.extractedText || '').join('\n\n') + '\n\n' + text;
  }
  if (!text.trim()) return setDevUserCookie(error('NO_CONTENT', 'Note has no content.', 400), user.id);

  try {
    const questions = await generateQuiz(text, count, { mcCount, saCount });
    // Create quiz
    const quiz = await db.quiz.create({ data: { noteId: id, title: `Kuis - ${note.title}` } });
    // Create questions (SA: keywords stored JSON-encoded in optionsJson —
    // see serializeQuestion() + prisma/schema.prisma `keywordsJson` note).
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      await db.question.create({
        data: {
          quizId: quiz.id,
          order: i,
          type: q.type || 'mc',
          question: q.question,
          optionsJson: q.type === 'sa'
            ? JSON.stringify(q.keywords || [])
            : (q.options ? JSON.stringify(q.options) : null),
          answer: q.answer,
          explanation: q.explanation || '',
          hint: q.hint || '',
          difficulty: q.difficulty || 'medium',
          xp: q.xp || 10,
        },
      });
    }
    await db.studyNote.update({ where: { id }, data: { quizCount: 1 } });
    return setDevUserCookie(success({ id: quiz.id, question_count: questions.length, mc_count: mcCount, sa_count: saCount, questions }, 201), user.id);
  } catch (e) {
    return setDevUserCookie(error('GENERATION_FAILED', e instanceof Error ? e.message : String(e), 500), user.id);
  }
}
