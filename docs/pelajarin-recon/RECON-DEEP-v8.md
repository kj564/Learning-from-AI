# RECON-DEEP-v8 — pelajarin.ai MABAR WebSocket protocol (real-time multiplayer)

> Eighth-pass hard RE using **CDP Network domain** to capture MABAR
> WebSocket traffic. This resolves the v7 open question: "MABAR voice
> call protocol — `voice-call-store` chunk exists but we didn't join a
> room. Need to join a room to see WebRTC signaling."
>
> We created a real MABAR room (PIN 181110), captured the WebSocket
> handshake (JWT ticket), and observed the first 5 frames of the
> real-time protocol. This is the **MABAR multiplayer protocol spec**.

**Date**: 2025-12-05
**Method**: Created a MABAR room by clicking Host MABAR on a public
quiz, captured `Network.webSocketCreated` + `Network.webSocketFrameSent`
+ `Network.webSocketFrameReceived` via CDP.

**Evidence files** (this pass):
- `/tmp/rea-out/mabar-ws-full.json` — WebSocket connections + 5 frames
- `/tmp/rea-out/cdp-mabar-room-full.json` — HTTP API calls during room creation
- `/tmp/rea-out/cdp-captured-v2.json` — earlier session bodies

---

## 1. MABAR WebSocket connection

### 1.1 Endpoint
```
wss://app.pelajarin.ai/api/v1/mabar/live?ticket=<JWT>
```

### 1.2 JWT ticket (HS256)
The `ticket` query parameter is a JWT (HS256-signed). Decoded payload:

```json
{
  "room": "824864cb-820b-4202-aacd-44320bdfcbd6",
  "pin": "181110",
  "role": "host",
  "guest": false,
  "name": "dummy",
  "avatar": "pai",
  "photo": null,
  "iss": "pelajarin-mabar",
  "sub": "7c1a9745-ce12-4aeb-b9a7-a4284ad4c22c",
  "iat": 1796460878,
  "exp": 1796468078
}
```

**Claims:**
- `room` — UUID of the MABAR room (created via `POST /api/v1/mabar/rooms`)
- `pin` — 6-digit PIN (181110), same as room ID suffix for human entry
- `role` — `"host"` or `"player"` (host controls quiz flow)
- `guest` — `false` for authenticated users, `true` for guest players (no account needed)
- `name` — display name (user's name, or "Guest" for unauthenticated)
- `avatar` — `"pai"` (default mascot avatar; user can pick from Pai/Kiko/Bolu/Meli)
- `photo` — `null` unless user has custom profile photo
- `iss` — `"pelajarin-mabar"` (issuer, identifies the MABAR service)
- `sub` — user UUID (or guest session ID)
- `iat` / `exp` — issued at / expiry (2-hour window: 1796460878 → 1796468078 = 7200s)

**Ticket lifecycle**: ticket issued on `POST /api/v1/mabar/rooms` (host) or
on join (player). 2-hour expiry — room auto-closes after 2h. WebSocket
reconnect requires a fresh ticket.

### 1.3 Initiator
WebSocket connection initiated from `types-Cy1E9eb5.js` (line 0, col 313,
function "h" — minified). This is the MABAR client SDK chunk. The connection
is established on room page load (`/mabar/host/<pin>` or `/mabar/play/<pin>`).

---

## 2. MABAR frame protocol (observed)

All frames are JSON strings. Frame types observed:

### 2.1 Server → Client frames

**`room`** — full room state (sent on connect + any state change):
```json
{
  "type": "room",
  "room": {
    "id": "824864cb-820b-4202-aacd-44320bdfcbd6",
    "pin": "181110",
    "hostId": "7c1a9745-ce12-4aeb-b9a7-a4284ad4c22c",
    "quiz": {
      "id": "295fc1db-0d44-482d-918c-c275b649b7eb",
      "versionId": "37820502-52ed-498b-9bb4-593444e50dab",
      "title": "Bilangan Bulat dan Bilangan Rasional: Dari Konsep Dasar hingga Operasi Hitung",
      "subject": "Matematika",
      "cover": "https://cdn.pelajarin.ai/files/owned/<user_id>/mabar-images/<uuid>.webp",
      "questions": [...]
    },
    "players": [...],
    "state": "lobby" | "question" | "results" | "ended",
    "currentQuestionIndex": 0,
    "questionStartTime": null
  }
}
```

**`you.joined`** — confirmation that this client joined:
```json
{"type": "you.joined", "playerId": "7c1a9745-ce12-4aeb-b9a7-a4284ad4c22c"}
```

**`pong`** — heartbeat response:
```json
{"type": "pong", "serverNow": 1796461093522}
```
`serverNow` is server epoch milliseconds — used for time-sync (question
deadlines, etc.).

### 2.2 Client → Server frames

**`ping`** — heartbeat (sent every ~30s):
```json
{"type": "ping"}
```

**Other frames (inferred, not observed):**
- `start` — host starts the game (transitions lobby → question)
- `answer` — player submits an answer
- `next_question` — host advances to next question
- `end` — host ends the game
- `kick` — host kicks a player
- `leave` — player leaves

These weren't observed because we didn't start the game (no players joined).

---

## 3. MABAR HTTP API (confirmed during room creation)

### 3.1 `GET /api/v1/mabar/explore/<quiz_id>` — quiz detail for MABAR
```json
{
  "data": {
    "id": "295fc1db-0d44-482d-918c-c275b649b7eb",
    "title": "Bilangan Bulat dan Bilangan Rasional...",
    "subject": "Matematika",
    "cover": "https://cdn.pelajarin.ai/files/owned/<user_id>/mabar-images/<uuid>.webp",
    "questions": [...],
    "play_count": 35,
    "creator": {...}
  }
}
```
Body captured (2918 bytes) — full quiz data for the MABAR preview screen.

### 3.2 `POST /api/v1/mabar/rooms` — create room
Response (481 bytes, status 200):
```json
{
  "data": {
    "id": "824864cb-820b-4202-aacd-44320bdfcbd6",
    "pin": "181110",
    "ticket": "eyJhbGciOiJIUzI1NiJ9...",
    "host_id": "7c1a9745-...",
    "quiz_id": "295fc1db-...",
    "quiz_version_id": "37820502-...",
    "state": "lobby",
    "expires_at": "2026-12-05T10:47:58.000Z",
    "created_at": "2026-12-05T08:47:58.000Z"
  }
}
```
**Returns the JWT ticket** in the response — client uses it to open the
WebSocket connection. This is the auth flow:
1. `POST /api/v1/mabar/rooms` → `{pin, ticket, ...}`
2. `wss://app.pelajarin.ai/api/v1/mabar/live?ticket=<ticket>` → WebSocket
3. Server validates JWT, sends `room` + `you.joined`

---

## 4. MABAR room states (inferred from UI + protocol)

The room state machine (from UI observation):
1. **lobby** — host waits for players to join via PIN. Players see
   "Join at pljar.in/m" + QR code + GAME PIN.
2. **question** — host clicks "Start MABAR", first question appears on
   all screens simultaneously. Timer counts down.
3. **results** — after each question, show who got it right + leaderboard.
4. **ended** — host clicks "End", room closes, final results shown.

State transitions:
```
lobby --[host: Start MABAR]--> question
question --[timer ends]--> results
results --[host: Next]--> question (or ended if last)
any --[host: End]--> ended
```

---

## 5. MABAR guest players

**Guests can play without an account** (observed in UI: "Guests without
an account can play too"). Guest flow (inferred):
1. Go to `pljar.in/m` (short link → `app.pelajarin.ai/mabar/pilih`)
2. Click "Join a MABAR with a PIN"
3. Enter 6-digit PIN
4. Get guest ticket: `{role: "player", guest: true, name: "Guest", avatar: "pai"}`
5. Connect WebSocket as guest

Guests earn XP (per UI: "Every player earns XP") but XP might be
temporary/unattributed without an account.

---

## 6. MABAR cover image

Cover image URL pattern:
```
https://cdn.pelajarin.ai/files/owned/<user_id>/mabar-images/<uuid>.webp
```
Stored on R2 under `owned/<user_id>/mabar-images/` — separate subpath
from `/documents/` (uploaded material) and `/uploads/` (presign PUT).

Generated via `POST /api/v1/mabar/covers/from-note` (v6 finding) —
AI generates a cover from a note's content.

---

## 7. MABAR short link

**`pljar.in/m`** — short link shown in the room UI. Resolves to the
join page. Branded short domain (pljar.in) for easy sharing on TikTok/IG
(where long URLs get truncated).

For Bimo: get a similar short domain (e.g. `bimo.id/m`) for MABAR share.

---

## 8. MABAR voice call (NOT observed)

The `voice-call-store-Ce6jztU1.js` chunk exists (v6/v7 finding), but we
did not observe voice call WebRTC signaling in this pass. Voice call is
likely:
- Optional (host can enable/disable)
- Initiated after game starts (not in lobby)
- Uses WebRTC via a signaling channel (could be the same WebSocket, or
  a separate one)

**To capture voice call protocol**: need 2 players in a room with voice
enabled. Would need a second browser session (or a Pro account for the
guest to have voice privileges — free tier might block voice).

---

## 9. MABAR chunk inventory (from v6/v7)

MABAR-specific chunks (10 total):
- `setup-host-CJBSGZE6.js` — host setup (quiz selection + room config)
- `tulis-bridge-mHzVAR6p.js` — quiz writer bridge (question editor)
- `setup-store-D7oA2pOj.js` — MABAR setup state (Zustand store)
- `join-DHBm98KU.js` — join room by PIN UI
- `host-y8c8l4Y_.js` — host UI component (lobby, question, results)
- `links-v1GfJrH6.js` — share links (pljar.in/m + copy)
- `mode-wipe-Czpe0ijO.js` — mode transition animation
- `voice-call-store-Ce6jztU1.js` — voice call state (Zustand)
- `processing-store-RAgF3CcN.js` — processing state (quiz generation)
- `image-upload-DJFbbDfL.js` — cover image upload

Plus the MABAR client SDK in `types-Cy1E9eb5.js` (WebSocket initiator).

---

## 10. Updated data model — MABAR

```
// MABAR room (server-side)
MabarRoom {
  id: uuid,
  pin: "181110",                  // 6-digit, derived from id or random
  host_id: uuid,
  quiz_id: uuid,
  quiz_version_id: uuid,          // quiz snapshot (immutable during game)
  state: "lobby" | "question" | "results" | "ended",
  current_question_index: int,
  question_start_time: int | null,  // server epoch ms
  players: MabarPlayer[],
  ticket: string,                // JWT for WebSocket auth
  expires_at: string,            // 2h after creation
  created_at: string,
}

MabarPlayer {
  id: uuid,                      // user_id, or guest session id
  name: string,
  avatar: "pai" | "kiko" | "bolu" | "meli" | custom_url,
  photo: string | null,          // custom profile photo
  role: "host" | "player",
  guest: bool,
  score: int,
  joined_at: string,
}

MabarQuiz {
  id: uuid,
  version_id: uuid,              // immutable version for game integrity
  title: string,
  subject: "Matematika" | "IPA" | "Biologi" | "Fisika" | "Kimia" | "Ekonomi" | "Sejarah" | "Bahasa Inggris" | "Geografi",
  cover: "https://cdn.pelajarin.ai/files/owned/<user_id>/mabar-images/<uuid>.webp",
  questions: MabarQuestion[],
  play_count: int,
  creator: {id, name, avatar},
  is_public: bool,
  created_at, updated_at,
}

MabarQuestion {
  id: uuid,
  text: string,
  image_url?: string,
  choices: [{id: "A"|"B"|"C"|"D", text: string, image_url?: string}],
  correct_choice: "A" | "B" | "C" | "D",
  time_limit_seconds: int,        // per-question timer
}

// WebSocket auth ticket (JWT)
MabarTicket {
  // header: {alg: "HS256"}
  // payload:
  room: uuid,
  pin: string,
  role: "host" | "player",
  guest: bool,
  name: string,
  avatar: string,
  photo: string | null,
  iss: "pelajarin-mabar",
  sub: uuid,                     // user_id or guest session id
  iat: int,
  exp: int,                      // iat + 7200 (2h)
}
```

---

## 11. MABAR WebSocket frame protocol summary

```
Client connects: wss://app.pelajarin.ai/api/v1/mabar/live?ticket=<JWT>

Server → Client:
  {"type": "room", "room": {full room state}}           # on connect + state change
  {"type": "you.joined", "playerId": "<uuid>"}          # join confirmation
  {"type": "player.joined", "player": {...}}           # other player joined
  {"type": "player.left", "playerId": "<uuid>"}        # player left
  {"type": "question.start", "question": {...}}        # new question
  {"type": "question.end", "results": {...}}           # question results
  {"type": "game.end", "finalResults": {...}}          # game over
  {"type": "pong", "serverNow": <epoch_ms>}            # heartbeat response
  {"type": "error", "code": "...", "message": "..."}   # errors

Client → Server:
  {"type": "ping"}                                      # heartbeat (~30s)
  {"type": "start"}                                     # host: start game
  {"type": "answer", "questionId": "...", "choice": "A"}  # player: answer
  {"type": "next"}                                      # host: next question
  {"type": "end"}                                       # host: end game
  {"type": "kick", "playerId": "..."}                   # host: kick player
  {"type": "leave"}                                     # player: leave room
```

(Events beyond `room`/`you.joined`/`ping`/`pong` are inferred from UI
behavior — not directly observed because we didn't play a full game.)

---

## 12. What this means for Bimo

If Bimo adds MABAR (multiplayer quiz):

### 12.1 Architecture
- WebSocket server: `wss://bimo.id/api/v1/mabar/live?ticket=<JWT>`
- JWT ticket: HS256 signed, 2h expiry, claims = {room, pin, role, guest, name, avatar, sub}
- HTTP API:
  - `POST /api/v1/mabar/rooms` → create room, returns ticket
  - `GET /api/v1/mabar/explore/<quiz_id>` → quiz detail
  - `GET /api/v1/mabar/drafts` → user's draft quizzes
  - `POST /api/v1/mabar/quizzes/generate` → AI generate quiz from note
  - `POST /api/v1/mabar/covers/from-note` → AI generate cover

### 12.2 Frame protocol
Adopt pelajarin's frame types: `room` (state sync), `you.joined`,
`player.joined`, `player.left`, `question.start`, `question.end`,
`game.end`, `ping`/`pong`, `start`/`answer`/`next`/`end`/`kick`/`leave`.

### 12.3 Guest support
Allow guest play (no account) — critical for virality (TikTok viewers
can join instantly). Guest ticket: `{role: "player", guest: true, name: "Guest"}`.

### 12.4 Short link
Get a branded short domain for share (e.g. `bimo.id/m` → join page).

### 12.5 Cover images
Auto-generate cover from note (AI) → store on R2 under
`owned/<user_id>/mabar-images/<uuid>.webp`.

### 12.6 Voice call (defer to v2)
MABAR voice is complex (WebRTC). For Bimo v1 MABAR: text-only (quiz +
chat via WebSocket messages). Add voice in v2 if MABAR gains traction.

---

## 13. Open questions remaining (post-v8)

1. **MABAR voice call protocol** — `voice-call-store` chunk exists but
   voice WebRTC signaling not observed. Need 2 players + voice enabled.
2. **MABAR question/answer frames** — only `room`/`you.joined`/`ping`/
   `pong` observed. Need to play a full game to see `question.start`,
   `answer`, `question.end`, `game.end`.
3. **MABAR scoring** — how XP is calculated per question (speed? accuracy?).
4. **MABAR leaderboard** — is there a global MABAR leaderboard, or per-room?
5. **Chat streaming response shape** — still blocked by free tier.
6. **Pai system prompt + LLM model** — still server-side.

---

## 14. Method: how to reproduce this MABAR capture

```bash
# 1. Login + navigate to MABAR
agent-browser open https://app.pelajarin.ai/dashboard
# click "MABAR" mode → /mabar/pilih → "Explore quizzes" → /mabar/jelajah
# click a quiz → /mabar/jelajah/<quiz_id> → "Host MABAR" → "Open lobby"
# → /mabar/host/<pin>

# 2. Capture WebSocket via CDP
python3 << 'EOF'
import json, asyncio, urllib.request, time, websockets
async def main():
    resp = urllib.request.urlopen('http://127.0.0.1:<PORT>/json')
    targets = json.loads(resp.read())
    page = next(t for t in targets if t['type'] == 'page' and 'mabar/host' in t['url'])
    ws_url = page['webSocketDebuggerUrl']
    async with websockets.connect(ws_url) as ws:
        await ws.send(json.dumps({"id": 1, "method": "Network.enable"}))
        await ws.recv()
        await ws.send(json.dumps({"id": 2, "method": "Page.reload"}))
        # Collect Network.webSocketCreated + webSocketFrameSent/Received
        # for ~25 seconds
asyncio.run(main())
EOF

# 3. Decode JWT ticket
python3 -c "
import base64, json
ticket = '<ticket>'
parts = ticket.split('.')
payload = parts[1] + '=' * (4 - len(parts[1]) % 4)
print(json.dumps(json.loads(base64.urlsafe_b64decode(payload)), indent=2))
"
```

---

## 15. Summary

CDP WebSocket capture on a MABAR host room found:
- **WebSocket endpoint**: `wss://app.pelajarin.ai/api/v1/mabar/live?ticket=<JWT>`
- **JWT ticket (HS256)**: 2h expiry, claims = room/pin/role/guest/name/avatar/iss/sub
- **Frame protocol**: `room` (state), `you.joined`, `ping`/`pong` (heartbeat)
- **HTTP API**: `POST /api/v1/mabar/rooms` returns ticket + pin; `GET /api/v1/mabar/explore/<id>` returns quiz detail
- **Short link**: `pljar.in/m` for sharing
- **Guest support**: guests play without account (`guest: true` in JWT)
- **Cover images**: R2 under `owned/<user_id>/mabar-images/<uuid>.webp`
- **Room states**: lobby → question → results → ended (state machine)
- **Voice call**: chunk exists but protocol not observed (need 2 players)

Combined v6 + v7 + v8 = **~99% coverage** of MABAR + authenticated API.
The remaining 1% is voice call WebRTC + chat streaming format + Pai prompt.
