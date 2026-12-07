/**
 * API: /api/v1/mabar/quizzes — list + create MABAR quizzes.
 * Per pelajarin RECON-DEEP-v6: GET (list public), POST (create).
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';
import type { MabarQuizRow } from '@/lib/prisma-types';

export async function GET(req: NextRequest) {
  const user = await ensureDevUser(req);
  const { searchParams } = new URL(req.url);
  const limit = Math.min(50, Number(searchParams.get('limit') || 20));

  // List public quizzes (or user's own)
  const quizzes: Pick<MabarQuizRow, 'id' | 'title' | 'subject' | 'coverUrl' | 'isPublic' | 'playCount' | 'createdAt'>[] = await db.mabarQuiz.findMany({
    where: { OR: [{ isPublic: true }, { creatorId: user.id }] },
    orderBy: { playCount: 'desc' },
    take: limit,
    select: {
      id: true, title: true, subject: true, coverUrl: true,
      isPublic: true, playCount: true, createdAt: true,
    },
  });

  return setDevUserCookie(success(quizzes.map(q => ({
    id: q.id,
    title: q.title,
    subject: q.subject,
    cover: q.coverUrl,
    is_public: q.isPublic,
    play_count: q.playCount,
    created_at: q.createdAt.toISOString(),
  }))), user.id);
}

export async function POST(req: NextRequest) {
  const user = await ensureDevUser(req);
  const body = await req.json().catch(() => ({}));
  const { title, subject, questions, is_public } = body as any;

  if (!title) {
    return error('VALIDATION_ERROR', 'title is required', 422);
  }
  if (!Array.isArray(questions) || questions.length === 0) {
    return error('VALIDATION_ERROR', 'questions array is required', 422);
  }

  const quiz = await db.mabarQuiz.create({
    data: {
      creatorId: user.id,
      title,
      subject: subject || null,
      questionsJson: JSON.stringify(questions),
      isPublic: is_public !== false,
    },
  });

  return setDevUserCookie(success({
    id: quiz.id,
    title: quiz.title,
    subject: quiz.subject,
    question_count: questions.length,
    is_public: quiz.isPublic,
    created_at: quiz.createdAt.toISOString(),
  }), user.id);
}
