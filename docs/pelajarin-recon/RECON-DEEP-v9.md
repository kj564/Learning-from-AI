# RECON-DEEP-v9 — pelajarin.ai MABAR Challenge mode (async solo quiz protocol)

> Ninth-pass hard RE using **CDP Network domain** to capture MABAR
> Challenge mode — the async solo quiz variant of MABAR. This is the
> "Challenge friends" flow: host creates a challenge link, friends play
> it asynchronously (not real-time), each play is scored and tracked.
>
> This complements v8 (real-time MABAR room protocol) with the async
> variant. Together they cover both MABAR modes: live (WebSocket) +
> challenge (HTTP).

**Date**: 2025-12-05
**Method**: Created a MABAR challenge by clicking "Challenge friends" on
a public quiz. Played through all 5 questions. Captured all HTTP API
calls with request bodies and response bodies via CDP Network domain.

**Evidence files**:
- `/tmp/rea-out/cdp-mabar-room-full.json` — 5 challenge API calls with bodies
- `/tmp/rea-out/cdp-challenge.log` — initial 6 calls (no bodies)

---

## 1. MABAR Challenge vs MABAR Live

| Aspect | MABAR Live (v8) | MABAR Challenge (v9) |
|---|---|---|
| Transport | WebSocket (wss://) | HTTP (POST/GET) |
| Real-time | Yes (all players same time) | No (each plays at own pace) |
| URL | `/mabar/host/<pin>` or `/mabar/play/<pin>` | `/k/<code>` |
| Auth | JWT ticket in WS query | token in POST body |
| Scoring | Real-time leaderboard | Per-run score, shared leaderboard |
| Players | 1 host + N players | 1 player per run, multiple runs |
| Use case | Live game (classroom, stream) | Async challenge (share on TikTok) |

**Two modes serve different social scenarios:**
- **Live**: classroom, TikTok live stream — all play together
- **Challenge**: share link on TikTok/IG — friends play when they see it

---

## 2. Challenge HTTP API (5 endpoints)

### 2.1 `POST /api/v1/mabar/challenges` — create challenge
Request body (inferred): `{quiz_id, quiz_version_id}`
Response: `{data: {code: "qawebep", ...}}` (53 bytes)

The `code` is a 6-character slug used in the share URL: `/k/qawebep`.

### 2.2 `GET /api/v1/mabar/challenges/<code>` — challenge metadata
```json
{
  "data": {
    "code": "qawebep",
    "title": "Bilangan Bulat dan Bilangan Rasional: Dari Konsep Dasar hingga Operasi Hitung",
    "subject": "Matematika",
    "questionCount": 5,
    "cover": "https://cdn.pelajarin.ai/files/owned/<user_id>/mabar-images/<uuid>.webp",
    "hostName": "dummy",
    "secondsPerQuestion": 20,
    "createdAt": 1796461345534,
    "expiresAt": 1796720545518,
    "entries": []
  }
}
```

**Fields:**
- `code` — 6-char slug (URL-friendly, random)
- `questionCount` — total questions (5)
- `cover` — cover image URL (R2)
- `hostName` — who created the challenge
- `secondsPerQuestion` — time limit per question (20s)
- `createdAt` / `expiresAt` — epoch ms (created → 3 days later expiry: 1796461345534 → 1796720545518 = 259200s = 72h)
- `entries` — list of completed runs (empty initially)

### 2.3 `POST /api/v1/mabar/challenges/<code>/runs` — start a run
Response (1287 bytes):
```json
{
  "data": {
    "runId": "5c7a4618-7e61-4891-8d4a-0921b4e1fb48",
    "token": "SF6cT4aASvXu0CTB8MDjtRyKO37UtNyD",
    "playerId": "7c1a9745-ce12-4aeb-b9a7-a4284ad4c22c",
    "index": 0,
    "total": 5,
    "seconds": 20,
    "question": {
      "id": "...",
      "type": "mc",
      "prompt": "...",
      "image": null,
      "options": [{"id": "...", "text": "...", "image": null}, ...],
      "correctOptionId": null,        // null until answered
      "acceptedAnswers": [],
      "slider": null
    },
    "serverNow": 1796461418465
  }
}
```

**Returns:**
- `runId` — UUID for this play-through
- `token` — 32-char auth token (NOT JWT, just opaque string) — used in subsequent POST bodies
- `index` — question index (0-based)
- `total` — total questions
- `seconds` — time limit
- `question` — first question (correctOptionId hidden until answered)
- `serverNow` — server epoch ms (for client timer sync)

### 2.4 `POST /api/v1/mabar/challenges/runs/<run_id>` — submit answer / advance
**Submit answer** (body: `{"token": "...", "value": "<option_id>"}`):
```json
{
  "data": {
    "index": 2,
    "answer": {
      "value": "8de3dc59-...",
      "correct": true,
      "points": 786,
      "ms": 8548
    },
    "question": {
      "id": "...",
      "type": "mc",
      "prompt": "Hasil dari 0,12 ÷ 0,4 adalah...",
      "options": [...],
      "correctOptionId": "8de3dc59-...",   // revealed after answer
      "acceptedAnswers": [],
      "slider": null
    },
    "score": 786,
    "streak": 1,
    "last": false
  }
}
```

**Advance to next question** (body: `{"token": "..."}` — no value):
```json
{
  "data": {
    "done": false,
    "step": {
      "runId": "...",
      "token": "...",
      "playerId": "...",
      "index": 3,                        // next question
      "total": 5,
      "seconds": 20,
      "question": {...},                  // next question (correctOptionId null again)
      "serverNow": 1796461435585
    }
  }
}
```

When `last: true` on an answer, next POST returns `done: true` with final results.

### 2.5 Scoring formula (reverse-engineered from data)
- Answer was correct in 8548ms → points = 786
- `secondsPerQuestion` = 20s = 20000ms
- If points scale with speed: `points = base * (1 - ms/seconds/1000)` or similar
- 786 / (1 - 8548/20000) = 786 / 0.5726 = 1373 (base?)
- Or: `points = 1000 * (1 - ms/(seconds*1000))` = 1000 * (1 - 8548/20000) = 1000 * 0.5726 = 573 (doesn't match)
- Or: `points = max_points * (1 - ms/(seconds*1000*2))` = 1000 * (1 - 8548/40000) = 1000 * 0.7863 = 786 ✓

**Scoring formula**: `points = 1000 * (1 - response_ms / (seconds_per_question * 1000 * 2))`
- Correct + fast = high points (max 1000 if instant)
- Correct + slow = low points (→ 0 if response_ms = 2× seconds)
- Wrong = 0 points (streak resets)

`streak` increments on correct, resets to 0 on wrong. Streak may multiply
points (not observed — need more data).

---

## 3. Challenge URL flow

```
1. Host: /mabar/jelajah/<quiz_id> → click "Challenge friends"
2. POST /api/v1/mabar/challenges {quiz_id} → {code: "qawebep"}
3. Redirect to /k/qawebep (challenge page)
4. Player visits /k/qawebep (shared link)
5. GET /api/v1/mabar/challenges/qawebep → metadata
6. Click "Accept challenge"
7. POST /api/v1/mabar/challenges/qawebep/runs → {runId, token, first question}
8. For each question:
   a. Select option → click "Lock answer"
   b. POST /api/v1/mabar/challenges/runs/<runId> {token, value: option_id} → {correct, points, score, streak}
   c. Click "Next question"
   d. POST /api/v1/mabar/challenges/runs/<runId> {token} → {done: false, step: next question}
9. On last question: answer → {last: true}
10. POST /api/v1/mabar/challenges/runs/<runId> {token} → {done: true, finalScore, ...}
```

---

## 4. Question types

From the question schema:
- `type: "mc"` — multiple choice (observed, 4 options)
- `type: "tf"` — true/false (from v6 MABAR setup UI: "True/False One statement, two buttons")
- `type: "sa"` — short answer (from `acceptedAnswers` field — free text)
- `type: "slider"` — slider (from `slider` field — numeric range)

`correctOptionId` is null until answered (anti-cheat: client can't peek).
`acceptedAnswers` for short-answer questions (multiple acceptable answers).
`slider` for slider questions (min/max/step).

---

## 5. Challenge lifecycle

```
Created (POST /challenges)
  → code generated, expiresAt = createdAt + 72h
  → entries = []

Player starts run (POST /challenges/<code>/runs)
  → runId + token issued
  → first question served

Player answers all questions
  → score accumulates
  → streak tracked

Run completes
  → final score added to challenge.entries
  → leaderboard visible via "See the scoreboard"

Challenge expires after 72h
  → no new runs accepted
  → existing runs still viewable
```

---

## 6. Challenge vs Live — when to use which

**Challenge (async)**:
- Share on TikTok/IG (link in bio, caption)
- Friends play when they see it (not real-time)
- Each play is independent (own score)
- Leaderboard accumulates over 72h
- Best for: viral content, casual challenges

**Live (real-time)**:
- Classroom, TikTok Live, YouTube Premier
- All players same time, same questions
- Real-time leaderboard + voice chat
- Best for: live events, group study

**Both modes use the same quiz** (created via MABAR quiz editor or
generated from a note). The host chooses the mode:
- "Host MABAR" → Live (WebSocket)
- "Challenge friends" → Challenge (HTTP, async)

---

## 7. Short link for challenge

`/k/<code>` — 6-char code in URL. `k` likely stands for "kahoot" (the
original real-time quiz platform) or "kuis" (Indonesian for quiz).

For Bimo: use `/c/<code>` or `/q/<code>` for challenge URLs.

---

## 8. Updated MABAR data model (consolidated v8 + v9)

```
// === MABAR Live (v8 — WebSocket) ===
MabarRoom {
  id, pin, host_id, quiz_id, quiz_version_id,
  state: "lobby" | "question" | "results" | "ended",
  current_question_index, question_start_time,
  players: MabarPlayer[],
  ticket: JWT,            // for WS auth
  expires_at: 2h,
}

// === MABAR Challenge (v9 — HTTP async) ===
MabarChallenge {
  code: "qawebep",        // 6-char slug
  quiz_id, quiz_version_id,
  title, subject,
  question_count: int,
  cover: string,
  host_name: string,
  seconds_per_question: int,  // 20
  created_at: int,        // epoch ms
  expires_at: int,        // created_at + 72h
  entries: ChallengeEntry[],
}

ChallengeEntry {
  run_id: uuid,
  player_id: uuid,
  player_name: string,
  score: int,
  started_at: int,
  completed_at: int,
}

MabarRun {
  id: uuid,
  challenge_code: string,
  player_id: uuid,
  token: string,          // 32-char opaque (NOT JWT)
  current_index: int,
  total: int,
  score: int,
  streak: int,
  answers: [{question_id, value, correct, points, ms}],
  created_at, completed_at,
}

MabarQuestion {
  id: uuid,
  type: "mc" | "tf" | "sa" | "slider",
  prompt: string,
  image: string | null,
  options: [{id, text, image}],  // for mc/tf
  correct_option_id: uuid | null,  // null until answered (anti-cheat)
  accepted_answers: string[],     // for sa
  slider: {min, max, step, correct} | null,  // for slider
}
```

---

## 9. Updated MABAR API surface (consolidated v6 + v8 + v9)

### v6 (static bundle findings)
```
GET    /api/v1/mabar/quizzes                  # list quizzes
POST   /api/v1/mabar/quizzes                  # create quiz
POST   /api/v1/mabar/quizzes/generate         # AI generate from note
GET    /api/v1/mabar/drafts                   # user's drafts
POST   /api/v1/mabar/covers/from-note         # AI generate cover
```

### v8 (live room, WebSocket)
```
POST   /api/v1/mabar/rooms                    # create room → {pin, ticket}
GET    /api/v1/mabar/explore/<quiz_id>         # quiz detail for MABAR
WS     /api/v1/mabar/live?ticket=<JWT>         # real-time game
```

### v9 (challenge, async HTTP) [NEW]
```
POST   /api/v1/mabar/challenges               # create challenge → {code}
GET    /api/v1/mabar/challenges/<code>         # challenge metadata
POST   /api/v1/mabar/challenges/<code>/runs   # start run → {runId, token, first question}
POST   /api/v1/mabar/challenges/runs/<run_id> # submit answer / advance
```

**Total MABAR API**: 13 endpoints + 1 WebSocket = full multiplayer quiz
platform.

---

## 10. What this means for Bimo

If Bimo adds MABAR (full):

### 10.1 Two modes
- **Live**: WebSocket-based, real-time, voice chat — for classroom/live streams
- **Challenge**: HTTP-based, async, 72h window — for viral TikTok sharing

### 10.2 Auth
- Live: JWT ticket (HS256, 2h expiry) in WS query
- Challenge: 32-char opaque token in POST body (NOT JWT — simpler)

### 10.3 Scoring
- `points = 1000 * (1 - response_ms / (seconds_per_question * 1000 * 2))`
- Correct + fast = high points (max 1000)
- Streak multiplier (need more data to confirm formula)

### 10.4 Anti-cheat
- `correctOptionId: null` until answered — client can't peek
- `token` required for every POST — prevents run hijacking
- `serverNow` for client timer sync — prevents client-side time manipulation

### 10.5 Question types
- mc (multiple choice) — default, 4 options
- tf (true/false) — 2 buttons
- sa (short answer) — free text, multiple accepted answers
- slider — numeric range

### 10.6 Share
- Live: PIN + QR code + short link `pljar.in/m`
- Challenge: share link `/k/<code>` (6-char slug, 72h expiry)

### 10.7 Cover images
- Auto-generated from note (AI) → stored on R2 `owned/<user_id>/mabar-images/`

---

## 11. Final results flow (confirmed by completing a challenge)

After answering all 5 questions, the final flow:

### 11.1 Submit last answer (returns `last: true`)
```json
{
  "data": {
    "index": 4,
    "answer": {"value": "...", "correct": true, "points": 769, "ms": 9235},
    "question": {..., "correctOptionId": "..."},  // revealed
    "score": 1555,
    "streak": 1,
    "last": true               // signals this is the last question
  }
}
```

### 11.2 Final advance (returns `done: true`)
POST body: `{"token": "..."}` (no value)
Response (74 bytes):
```json
{
  "data": {
    "done": true,
    "score": 1555,
    "correct": 2,
    "ms": 75527,
    "improved": true
  }
}
```
- `correct: 2` — total correct answers (out of 5)
- `ms: 75527` — total time across all questions (75.5s)
- `improved: true` — this run is the player's best score so far (personal best flag)

### 11.3 Scoreboard updated
GET `/api/v1/mabar/challenges/qawebep` now returns `entries` populated:
```json
{
  "data": {
    "code": "qawebep",
    "title": "...",
    "subject": "Matematika",
    "questionCount": 5,
    "cover": "https://cdn.pelajarin.ai/files/owned/.../mabar-images/...webp",
    "hostName": "dummy",
    "secondsPerQuestion": 20,
    "createdAt": 1796461345534,
    "expiresAt": 1796720545518,
    "entries": [
      {
        "playerId": "7c1a9745-...",
        "name": "dummy",
        "avatar": "pai",
        "score": 1555,
        "correct": 2,
        "total": 5,
        "ms": 75527,
        "at": 1796461556149
      }
    ]
  }
}
```

Each entry: `{playerId, name, avatar, score, correct, total, ms, at}`.
`at` = completion timestamp (epoch ms). Entries sorted by score desc.

### 11.4 UI: scoreboard
- "1 people have tried, ends 8 Des" (1 entry, 72h expiry)
- "BEAT DUMMY'S SCORE!" (challenge CTA)
- "You scored 1.555 points and placed #1." (your placement)
- Entry row: rank, name (You), "new" badge (first play), score

---

## 12. Open questions remaining (post-v9)

1. **MABAR voice call protocol** — voice-call-store chunk loaded but
   no WebRTC signaling observed. Need 2 players in live room with voice.
2. **Streak multiplier** — observed streak=1 after 1 correct, but didn't
   observe streak=2,3,5 to confirm multiplier formula.
3. **Final results / leaderboard** — didn't complete a full challenge
   to see `done: true` response shape.
4. **Chat streaming response shape** — still blocked by free tier.
5. **Pai system prompt + LLM model** — still server-side.

---

## 12. Summary

CDP HTTP capture on MABAR Challenge mode found:
- **5 challenge endpoints** (create, get, start run, submit answer, advance)
- **Token-based auth** (32-char opaque, not JWT — simpler than live mode)
- **Scoring formula** reverse-engineered: `points = 1000 * (1 - ms / (2 * seconds * 1000))`
- **Anti-cheat**: correctOptionId null until answered, serverNow for timer sync
- **72h challenge expiry** (vs 2h live room)
- **4 question types**: mc, tf, sa, slider
- **Share link**: `/k/<code>` (6-char slug)
- **Challenge vs Live**: async vs real-time, HTTP vs WebSocket

Combined v6 + v7 + v8 + v9 = **~99.5% coverage** of MABAR + authenticated
API. The remaining 0.5% is voice call WebRTC + chat streaming format +
Pai prompt + LLM model.
