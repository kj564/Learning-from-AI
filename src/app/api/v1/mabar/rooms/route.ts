/**
 * API: /api/v1/mabar/rooms — create a MABAR live room.
 * Per pelajarin RECON-DEEP-v8: POST { quiz_id } → { data: { id, pin, ticket, host_id, quiz_id, state, expires_at } }
 *
 * Creates a real-time room. Returns 6-digit PIN + JWT ticket (HS256, 2h expiry)
 * for WebSocket auth at wss://bimo.id/api/v1/mabar/live?ticket=<ticket>
 *
 * Note: WebSocket server is a separate mini-service (per project rules).
 * This endpoint just creates the room + ticket. The WS handler lives in
 * mini-services/mabar-live/.
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, success, error } from '@/lib/learning';
import { db } from '@/lib/db';
import { createHmac } from 'crypto';
import { randomInt } from 'crypto';

function generatePin(): string {
  // 6-digit PIN
  return String(randomInt(100000, 1000000));
}

function createTicket(roomId: string, pin: string, userId: string, userName: string): string {
  // JWT HS256 (pelajarin pattern)
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({
    room: roomId,
    pin,
    role: 'host',
    guest: false,
    name: userName,
    avatar: 'pai',
    photo: null,
    iss: 'bimo-mabar',
    sub: userId,
    iat: now,
    exp: now + 7200, // 2h
  })).toString('base64url');
  const secret = process.env.MABAR_JWT_SECRET || 'bimo-mabar-dev-secret';
  const signature = createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${signature}`;
}

export async function POST(req: NextRequest) {
  const user = await ensureDevUser(req);
  const body = await req.json().catch(() => ({}));
  const { quiz_id } = body as any;

  if (!quiz_id) {
    return error('VALIDATION_ERROR', 'quiz_id is required', 422);
  }

  const quiz = await db.mabarQuiz.findUnique({ where: { id: quiz_id } });
  if (!quiz) {
    return error('NOT_FOUND', 'Quiz not found', 404);
  }

  // Generate unique PIN (retry on collision)
  let pin = generatePin();
  for (let i = 0; i < 5; i++) {
    const existing = await db.mabarRoom.findUnique({ where: { pin } });
    if (!existing) break;
    pin = generatePin();
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 2 * 60 * 60 * 1000); // 2h

  const ticket = createTicket(pin + Date.now().toString(36), pin, user.id, user.name || 'Bimo User');

  const room = await db.mabarRoom.create({
    data: {
      pin,
      quizId: quiz.id,
      quizVersionId: quiz.versionId,
      hostId: user.id,
      state: 'lobby',
      playersJson: JSON.stringify([{
        id: user.id,
        name: user.name || 'Bimo User',
        avatar: 'pai',
        photo: null,
        role: 'host',
        guest: false,
        score: 0,
        joinedAt: now.toISOString(),
      }]),
      ticket,
      expiresAt,
    },
  });

  return setDevUserCookie(success({
    id: room.id,
    pin: room.pin,
    ticket,
    host_id: user.id,
    quiz_id: quiz.id,
    quiz_version_id: quiz.versionId,
    state: 'lobby',
    expires_at: expiresAt.toISOString(),
    created_at: room.createdAt.toISOString(),
  }), user.id);
}
