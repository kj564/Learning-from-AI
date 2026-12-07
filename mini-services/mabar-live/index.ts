/**
 * MABAR Live WebSocket Server (mini-service, port 3003)
 *
 * Per pelajarin RECON-DEEP-v13 source: mabar/socket.ts confirmed.
 *
 * Protocol (10 frame types):
 *   Server → Client:
 *     { type: "room", room: ServerRoom }          — full room state
 *     { type: "you.joined", playerId: string }     — join confirmed
 *     { type: "you.waiting" }                      — waiting for host
 *     { type: "you.refused", reason: string }      — join rejected
 *     { type: "you.answered", questionIndex: int } — answer recorded
 *     { type: "room.closed" }                      — game ended
 *     { type: "pong", serverNow: int }              — heartbeat
 *     { type: "photos", photos: {}, removed: [] }  — player photo updates
 *     { type: "view", serverNow: int }             — time sync
 *
 *   Client → Server:
 *     { type: "ping" }                             — heartbeat (20s)
 *     { type: "start" }                            — host: start game
 *     { type: "answer", questionIndex, choice }    — player: answer
 *     { type: "next" }                             — host: next question
 *     { type: "end" }                              — host: end game
 *     { type: "leave" }                            — player: leave
 *
 * Connection: ws://localhost:3003/?ticket=<JWT>
 * JWT (HS256): { room, pin, role, guest, name, avatar, iss, sub, iat, exp }
 *
 * Retry (client): [500, 1000, 2000, 4000, 8000]ms backoff
 * Final codes: 4401 (auth fail), 4403 (forbidden), 4404 (room not found)
 * Ping interval: 20s
 *
 * Note: This is a standalone mini-service (per project rules).
 * Frontend connects via io("/?XTransformPort=3003") pattern.
 * The Next.js BFF proxies WebSocket through Caddy gateway.
 */

import { WebSocketServer, WebSocket } from 'ws';
import { createHmac, verify } from 'crypto';

const PORT = 3003;
const JWT_SECRET = process.env.MABAR_JWT_SECRET || 'bimo-mabar-dev-secret';

interface Player {
  id: string;
  name: string;
  avatar: string;
  photo: string | null;
  role: 'host' | 'player';
  guest: boolean;
  score: number;
  joinedAt: number;
  ws: WebSocket | null;
}

interface Room {
  id: string;
  pin: string;
  hostId: string;
  quizId: string;
  state: 'lobby' | 'question' | 'results' | 'ended';
  currentQuestionIndex: number;
  questionStartTime: number | null;
  players: Map<string, Player>;
  questions: any[];
  createdAt: number;
  expiresAt: number;
}

// In-memory rooms (single-server dev; prod would use Redis)
const rooms = new Map<string, Room>();

// Verify JWT ticket
function verifyTicket(ticket: string): any | null {
  try {
    const parts = ticket.split('.');
    if (parts.length !== 3) return null;
    const header = parts[0];
    const payload = parts[1];
    const signature = parts[2];
    const expectedSig = createHmac('sha256', JWT_SECRET).update(`${header}.${payload}`).digest('base64url');
    if (signature !== expectedSig) return null;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (decoded.exp && Date.now() / 1000 > decoded.exp) return null;
    return decoded;
  } catch {
    return null;
  }
}

function buildRoomState(room: Room, offset: number = 0) {
  return {
    id: room.id,
    pin: room.pin,
    hostId: room.hostId,
    state: room.state,
    currentQuestionIndex: room.currentQuestionIndex,
    questionStartTime: room.questionStartTime ? room.questionStartTime + offset : null,
    players: Array.from(room.players.values()).map(p => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      photo: p.photo,
      role: p.role,
      guest: p.guest,
      score: p.score,
    })),
    questionCount: room.questions.length,
  };
}

function broadcast(room: Room, message: any, exceptWs?: WebSocket) {
  const data = JSON.stringify(message);
  for (const player of room.players.values()) {
    if (player.ws && player.ws !== exceptWs && player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(data);
    }
  }
}

function send(ws: WebSocket, message: any) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

const wss = new WebSocketServer({ port: PORT }, () => {
  console.log(`MABAR Live WebSocket server on port ${PORT}`);
});

wss.on('connection', (ws: WebSocket, req: any) => {
  const url = new URL(req.url || '', `http://localhost:${PORT}`);
  const ticket = url.searchParams.get('ticket');

  if (!ticket) {
    ws.close(4401, 'missing ticket');
    return;
  }

  const claims = verifyTicket(ticket);
  if (!claims) {
    ws.close(4401, 'invalid ticket');
    return;
  }

  const { room: roomId, pin, role, guest, name, avatar, sub: playerId } = claims;

  let room = rooms.get(roomId);
  if (!room) {
    // Create room (host connection creates room)
    if (role !== 'host') {
      ws.close(4404, 'room not found');
      return;
    }
    room = {
      id: roomId,
      pin,
      hostId: playerId,
      quizId: '',
      state: 'lobby',
      currentQuestionIndex: 0,
      questionStartTime: null,
      players: new Map(),
      questions: [],
      createdAt: Date.now(),
      expiresAt: Date.now() + 2 * 60 * 60 * 1000,
    };
    rooms.set(roomId, room);
    console.log(`Room created: ${roomId} (pin: ${pin})`);
  }

  // Add/update player
  const player: Player = {
    id: playerId,
    name: name || 'Guest',
    avatar: avatar || 'pai',
    photo: null,
    role: role || 'player',
    guest: guest || false,
    score: 0,
    joinedAt: Date.now(),
    ws,
  };
  room.players.set(playerId, player);

  // Send room state + join confirmation
  send(ws, { type: 'room', room: buildRoomState(room) });
  send(ws, { type: 'you.joined', playerId });

  // Broadcast to others
  broadcast(room, { type: 'room', room: buildRoomState(room) }, ws);

  // Handle messages
  ws.on('message', (data: Buffer) => {
    try {
      const msg = JSON.parse(data.toString());
      const offset = 0;

      switch (msg.type) {
        case 'ping':
          send(ws, { type: 'pong', serverNow: Date.now() });
          break;

        case 'start':
          if (player.role !== 'host' || !room) break;
          room.state = 'question';
          room.currentQuestionIndex = 0;
          room.questionStartTime = Date.now();
          broadcast(room, { type: 'room', room: buildRoomState(room, offset) });
          break;

        case 'answer':
          if (!room) break;
          player.score += msg.points || 0;
          send(ws, { type: 'you.answered', questionIndex: msg.questionIndex });
          broadcast(room, { type: 'room', room: buildRoomState(room, offset) }, ws);
          break;

        case 'next':
          if (player.role !== 'host' || !room) break;
          room.currentQuestionIndex++;
          room.questionStartTime = Date.now();
          if (room.currentQuestionIndex >= room.questions.length) {
            room.state = 'ended';
          }
          broadcast(room, { type: 'room', room: buildRoomState(room, offset) });
          break;

        case 'end':
          if (player.role !== 'host' || !room) break;
          room.state = 'ended';
          broadcast(room, { type: 'room.closed' });
          broadcast(room, { type: 'room', room: buildRoomState(room, offset) });
          break;

        case 'leave':
          ws.close(1000);
          break;
      }
    } catch {}
  });

  // Handle disconnect
  ws.on('close', () => {
    if (!room) return;
    room.players.delete(playerId);
    broadcast(room, { type: 'room', room: buildRoomState(room) });
    // If host leaves, close room
    if (player.role === 'host') {
      broadcast(room, { type: 'room.closed' });
      rooms.delete(room.id);
      console.log(`Room closed (host left): ${roomId}`);
    }
  });

  // Heartbeat timeout (60s no ping = disconnect)
  const timeout = setTimeout(() => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.close(4401, 'heartbeat timeout');
    }
  }, 60000);
  ws.on('close', () => clearTimeout(timeout));
});

// Cleanup expired rooms every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [id, room] of rooms) {
    if (now > room.expiresAt) {
      for (const player of room.players.values()) {
        if (player.ws?.readyState === WebSocket.OPEN) {
          player.ws.close(4404, 'room expired');
        }
      }
      rooms.delete(id);
      console.log(`Room expired: ${id}`);
    }
  }
}, 5 * 60 * 1000);
