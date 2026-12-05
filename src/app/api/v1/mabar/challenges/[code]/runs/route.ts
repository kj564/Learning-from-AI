/**
 * API: /api/v1/mabar/challenges/[code]/runs — start a challenge run.
 * Per pelajarin RECON-DEEP-v9: POST → { data: { runId, token, playerId, index, total, seconds, question, serverNow } }
 *
 * Returns first question (correctOptionId hidden — anti-cheat).
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';
import { randomBytes } from 'crypto';

function generateToken(): string {
  return randomBytes(16).toString('base64url').slice(0, 32);
}

function sanitizeQuestion(q: any) {
  // Hide correctOptionId until answered (anti-cheat)
  return {
    id: q.id,
    type: q.type || 'mc',
    prompt: q.prompt,
    image: q.image || null,
    options: (q.options || []).map((o: any) => ({ id: o.id, text: o.text, image: o.image || null })),
    correctOptionId: null,
    acceptedAnswers: q.acceptedAnswers || [],
    slider: q.slider || null,
  };
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const user = await ensureDevUser(req);
  const { code } = await params;

  const challenge = await db.mabarChallenge.findUnique({ where: { code } });
  if (!challenge) {
    return error('NOT_FOUND', 'Challenge not found', 404);
  }

  if (new Date() > challenge.expiresAt) {
    return error('GONE', 'Challenge expired', 410);
  }

  // Get quiz questions
  const quiz = await db.mabarQuiz.findUnique({ where: { id: challenge.quizId } });
  if (!quiz) {
    return error('NOT_FOUND', 'Quiz not found', 404);
  }
  const questions = JSON.parse(quiz.questionsJson || '[]');
  if (questions.length === 0) {
    return error('VALIDATION_ERROR', 'Quiz has no questions', 422);
  }

  // Create run
  const token = generateToken();
  const run = await db.mabarRun.create({
    data: {
      challengeId: challenge.id,
      playerId: user.id,
      playerName: user.name || 'Bimo User',
      playerAvatar: null,
      token,
      currentIndex: 0,
      total: questions.length,
      answersJson: '[]',
    },
  });

  const firstQuestion = sanitizeQuestion(questions[0]);

  return setDevUserCookie(success({
    runId: run.id,
    token,
    playerId: user.id,
    index: 0,
    total: questions.length,
    seconds: challenge.secondsPerQuestion,
    question: firstQuestion,
    serverNow: Date.now(),
  }), user.id);
}
