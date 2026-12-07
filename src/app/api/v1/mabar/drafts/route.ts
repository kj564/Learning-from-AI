/**
 * API: /api/v1/mabar/drafts — list user's draft MABAR quizzes.
 * Per pelajarin RECON-DEEP-v6: GET → { data: MabarQuiz[] }
 *
 * Drafts are quizzes created via "Write my own" that haven't been published.
 * In our schema, we use MabarQuiz with isPublic=false as drafts.
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success } from '@/lib/learning';
import { db } from '@/lib/db';
import type { MabarQuizRow } from '@/lib/prisma-types';

export async function GET(req: NextRequest) {
  const user = await ensureDevUser(req);

  const drafts: Pick<MabarQuizRow, 'id' | 'title' | 'subject' | 'coverUrl' | 'questionsJson' | 'createdAt' | 'updatedAt'>[] = await db.mabarQuiz.findMany({
    where: { creatorId: user.id, isPublic: false },
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true, title: true, subject: true, coverUrl: true,
      questionsJson: true, createdAt: true, updatedAt: true,
    },
  });

  return setDevUserCookie(success(drafts.map(d => ({
    id: d.id,
    title: d.title,
    subject: d.subject,
    cover: d.coverUrl,
    question_count: JSON.parse(d.questionsJson || '[]').length,
    created_at: d.createdAt.toISOString(),
    updated_at: d.updatedAt.toISOString(),
  }))), user.id);
}
