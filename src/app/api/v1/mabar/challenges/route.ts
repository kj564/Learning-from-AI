/**
 * API: /api/v1/mabar/challenges — create a MABAR challenge.
 * Per pelajarin RECON-DEEP-v9: POST { quiz_id } → { data: { code, ... } }
 *
 * Creates an async challenge link. Players play at their own pace within 72h.
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';
import { randomBytes } from 'crypto';

function generateCode(): string {
  // 6-char alphanumeric slug (URL-friendly)
  return randomBytes(4).toString('base64url').slice(0, 6).toLowerCase();
}

export async function POST(req: NextRequest) {
  const user = await ensureDevUser(req);
  const body = await req.json().catch(() => ({}));
  const { quiz_id } = body as any;

  if (!quiz_id) {
    return error('VALIDATION_ERROR', 'quiz_id is required', 422);
  }

  // Find the MABAR quiz
  const quiz = await db.mabarQuiz.findUnique({ where: { id: quiz_id } });
  if (!quiz) {
    return error('NOT_FOUND', 'Quiz not found', 404);
  }

  // Generate unique code (retry on collision)
  let code = generateCode();
  for (let i = 0; i < 5; i++) {
    const existing = await db.mabarChallenge.findUnique({ where: { code } });
    if (!existing) break;
    code = generateCode();
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 72 * 60 * 60 * 1000); // 72h

  const questions = JSON.parse(quiz.questionsJson || '[]');
  const challenge = await db.mabarChallenge.create({
    data: {
      code,
      quizId: quiz.id,
      quizVersionId: quiz.versionId,
      hostId: user.id,
      hostName: user.name || 'Bimo User',
      title: quiz.title,
      subject: quiz.subject,
      coverUrl: quiz.coverUrl,
      questionCount: questions.length,
      secondsPerQuestion: 20,
      expiresAt,
      entriesJson: '[]',
    },
  });

  return setDevUserCookie(success({
    code: challenge.code,
    challenge_id: challenge.id,
    expires_at: expiresAt.getTime(),
  }), user.id);
}
