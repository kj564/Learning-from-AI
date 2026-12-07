/**
 * API: POST /api/v1/quizzes/[id]/complete — submit a quiz attempt, get a score.
 *
 * Body: { answers: [{ question_id: string, answer: number | string }] }
 *   - MC: `answer` is the chosen option index (or the option text).
 *   - SA: `answer` is the free-text answer, graded by keyword match
 *     (see src/lib/quiz-grading.ts).
 *
 * Response: { quiz_id, score (0..1), correct, total, xp_earned, results: [...] }
 * The attempt summary is stored as an XPEvent (reason `quiz_passed`,
 * metadataJson { quiz_id, score, correct, total }) so score/progress stays
 * queryable through the existing gamification endpoints. A dedicated
 * QuizAttempt table is the proper follow-up (see report) — it needs a
 * `prisma generate` + `db push`, which is out of scope for this pass.
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error, notFound, validationError } from '@/lib/learning';
import { db } from '@/lib/db';
import { gradeShortAnswer, gradeMultipleChoice } from '@/lib/quiz-grading';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await ensureDevUser(req);
  const { id } = await params;

  const quiz = await db.quiz.findUnique({
    where: { id },
    include: { note: true, questions: { orderBy: { order: 'asc' } } },
  });
  if (!quiz || quiz.note.userId !== user.id) return setDevUserCookie(notFound('Quiz not found'), user.id);

  const body = await req.json().catch(() => ({}));
  const answers: Array<{ question_id: string; answer: number | string }> = body.answers;
  if (!Array.isArray(answers) || answers.length === 0) {
    return setDevUserCookie(validationError([{ field: 'body.answers', message: 'Required, non-empty array', type: 'invalid_type' }]), user.id);
  }

  const answerById = new Map(answers.map((a) => [a.question_id, a.answer]));
  const results = [];
  let correctCount = 0;
  let xpEarned = 0;

  for (const q of quiz.questions) {
    const given = answerById.get(q.id);
    let correct = false;
    let score = 0;
    let matchedKeywords: string[] = [];

    if (q.type === 'sa') {
      const keywords: string[] = (() => {
        try { return q.optionsJson ? JSON.parse(q.optionsJson) : []; } catch { return []; }
      })();
      const grade = gradeShortAnswer(typeof given === 'string' ? given : '', q.answer, keywords);
      correct = grade.correct;
      score = grade.score;
      matchedKeywords = grade.matchedKeywords;
    } else {
      const options: string[] = (() => {
        try { return q.optionsJson ? JSON.parse(q.optionsJson) : []; } catch { return []; }
      })();
      correct = gradeMultipleChoice(typeof given === 'number' ? given : (given ?? null) as string | null, options, q.answer);
      score = correct ? 1 : 0;
    }

    if (correct) {
      correctCount += 1;
      xpEarned += q.xp;
    }

    results.push({
      question_id: q.id,
      type: q.type,
      correct,
      score,
      ...(q.type === 'sa' ? { matched_keywords: matchedKeywords } : {}),
      expected_answer: q.answer,
      explanation: q.explanation,
      xp: q.xp,
    });
  }

  const total = quiz.questions.length;
  const scoreRatio = total > 0 ? correctCount / total : 0;

  // Persist the attempt summary + award XP (same XPEvent pattern the
  // gamification hub/leaderboard already aggregate over).
  await db.xPEvent.create({
    data: {
      userId: user.id,
      amount: xpEarned,
      reason: 'quiz_passed',
      metadataJson: JSON.stringify({
        quiz_id: quiz.id,
        note_id: quiz.noteId,
        score: scoreRatio,
        correct: correctCount,
        total,
        xp_earned: xpEarned,
      }),
    },
  });

  return setDevUserCookie(success({
    quiz_id: quiz.id,
    score: scoreRatio,
    correct: correctCount,
    total,
    xp_earned: xpEarned,
    results,
  }), user.id);
}
