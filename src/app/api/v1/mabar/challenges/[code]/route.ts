/**
 * API: /api/v1/mabar/challenges/[code] — get challenge metadata.
 * Per pelajarin RECON-DEEP-v9: GET → { data: { code, title, subject, questionCount, cover, hostName, secondsPerQuestion, createdAt, expiresAt, entries[] } }
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';

export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const user = await ensureDevUser(req);
  const { code } = await params;

  const challenge = await db.mabarChallenge.findUnique({ where: { code } });
  if (!challenge) {
    return error('NOT_FOUND', 'Challenge not found', 404);
  }

  return setDevUserCookie(success({
    code: challenge.code,
    title: challenge.title,
    subject: challenge.subject,
    questionCount: challenge.questionCount,
    cover: challenge.coverUrl,
    hostName: challenge.hostName,
    secondsPerQuestion: challenge.secondsPerQuestion,
    createdAt: challenge.createdAt.getTime(),
    expiresAt: challenge.expiresAt.getTime(),
    entries: JSON.parse(challenge.entriesJson || '[]'),
  }), user.id);
}
