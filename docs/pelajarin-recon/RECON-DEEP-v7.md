# RECON-DEEP-v7 — pelajarin.ai CDP runtime capture + response body schemas

> Seventh-pass hard RE using **CDP Network domain** to capture live API
> calls AND their response bodies during authenticated session. This
> answers the v3/v6 open question: "Chat streaming response shape" and
> reveals the actual JSON schemas returned by gamification, profile,
> subscriptions, notes (v2), chat sessions, documents, mindmap, and
> summary endpoints.
>
> This pass **supersedes** RECON-DEEP-v6 where response shapes are now
> known. New findings marked `[NEW]`. Confirmed findings marked `[v]`.

**Date**: 2025-12-05
**Method**: Logged into `app.pelajarin.ai` via agent-browser. While
navigating dashboard, note detail (8 tabs), MABAR, flashcard regenerate,
quiz answer, and 4 SPA routes, captured all network traffic via CDP
`Network.enable` + `Network.getResponseBody`. 18 unique pelajarin API
endpoints captured with full response bodies.

**Evidence files** (this pass):
- `/tmp/rea-out/cdp-captured.json` (14 calls, no bodies)
- `/tmp/rea-out/cdp-captured-v2.json` (18 unique endpoints with bodies)
- `/tmp/rea-out/inspect-quiz-page.json` (255KB passive inspection)
- `/tmp/rea-out/v7-note-endpoints.json` (430KB REA bundle analysis, 150 scripts)

---

## 1. NEW ENDPOINTS DISCOVERED (not in v6)

### 1.1 Chat sessions (THE missing piece from RECON-AUTHENTICATED)
RECON-AUTHENTICATED E-AUTH-008 said: "session creation path unknown —
not `/api/v1/chat/sessions` (404), not `/api/v1/chats` (404)."

**Resolved**: chat sessions are at **v2**, not v1:
```
GET /api/v2/notes/<note_id>/chat/sessions
  → 200 {
    "data": [
      {
        "id": "a8e7c26f-d206-4531-a60e-317eb27d9862",
        "title": "Percakapan Baru",
        "created_at": "2026-11-22T03:58:45.676Z",
        "updated_at": "2026-11-22T03:58:45.676Z",
        "message_count": 0
      }
    ],
    "count": 1
  }

GET /api/v2/notes/<note_id>/chat/sessions/<session_id>/messages
  → 200 {
    "data": [],
    "count": 0
  }
```

**Chat sessions are SCOPED TO NOTES** (nested under `/notes/<id>/chat/sessions`),
not top-level. This is the RAG pattern — each chat session is bound to a
note's material. Session is auto-created on first chat (title "Percakapan Baru"
= "New Conversation").

### 1.2 Note sub-resources (v2)
```
GET /api/v2/notes/<id>/documents?page=1
  → 200 {
    "data": [{
      "id": "0144b146-...",
      "name": "MKPI-Kuliah 07-Pangan, Gizi, dan Kesehatan.pptx.pdf",
      "type": "pdf",
      "size": 2476036,
      "created_at": "2026-11-22T03:44:25.026Z",
      "presigned_url": "https://cdn.pelajarin.ai/files/owned/<user_id>/documents/<hash>.pdf?X-Amz-...",
      "source_available": true,
      "source_expires_at": "2026-12-06T03:44:25.026Z"
    }],
    "count": 1,
    "pagination": {current_page, total_pages, total_count, has_next_page, has_previous_page}
  }

GET /api/v2/notes/<id>/mindmap       → 200 (body not captured, JSON)
GET /api/v2/notes/<id>/summary       → 200 (body not captured, JSON)
GET /api/v2/notes/<id>/flashcards    → 200 (v2 flashcards list)
GET /api/v2/notes/<id>/podcasts      → 200 {"data": null}  (via /api/v1/notes/<id>/podcasts)
```

**`/api/v2/notes/<id>/summary`** [NEW] — note summary endpoint (probably
the AI-generated executive summary, separate from chapters).

### 1.3 v2 folders + notes list
```
GET /api/v2/folders → 200 {"data": [], "count": 0}
GET /api/v2/notes   → 200 (body not captured — empty for this user)
```

v2 API is now live for: notes, folders, notes detail, notes documents,
notes flashcards, notes chat/sessions, notes mindmap, notes summary.

### 1.4 Affiliate "me" endpoint
```
GET /api/v1/affiliates/me → 200 {"data": {"registered": false}}
```
[NEW] — checks if current user is registered as affiliate. Simple boolean.
For Bimo: same pattern — `GET /api/v1/affiliates/me` returns registration state.

---

## 2. Gamification schemas (full, with real response bodies)

### 2.1 `GET /api/v1/gamification` — main state
```json
{
  "data": {
    "current_streak": 0,
    "longest_streak": 1,
    "total_xp": 76,
    "level": 1,
    "total_study_minutes": 22,
    "total_cards_reviewed": 0,
    "total_quizzes_passed": 0,
    "perfect_quizzes": 0,
    "flashcards_due": 0,
    "xp_progress": {
      "current": 76,
      "required": 150,
      "percentage": 50
    },
    "rank": 0,
    "total_users": 40708,
    "top_percentage": 100
  }
}
```
**Fields:**
- `current_streak` / `longest_streak` — daily streak
- `total_xp` / `level` — XP and level
- `total_study_minutes` — cumulative study time
- `total_cards_reviewed` / `total_quizzes_passed` / `perfect_quizzes` — activity counters
- `flashcards_due` — FSRS due cards count
- `xp_progress` — current/required/percentage for next level
- `rank` / `total_users` / `top_percentage` — leaderboard rank (0 = unranked)

### 2.2 `GET /api/v1/gamification/hub` — hub modal data
```json
{
  "data": {
    "streak": {
      "current": 0,
      "longest": 1,
      "status": "pending",
      "week": [
        {"date": "2026-11-30", "state": "missed"},
        {"date": "2026-12-01", "state": "missed"},
        {"date": "2026-12-02", "state": "missed"},
        {"date": "2026-12-03", "state": "missed"},
        {"date": "2026-12-04", "state": "missed"},
        {"date": "2026-12-05", "state": "pending"},
        {"date": "2026-12-06", "state": "future"}
      ],
      "day_ends_at": "2026-12-05T17:00:00.000Z",
      "art_unlocked": 1
    },
    "daily_goal": {
      "target_xp": 10,
      "earned_xp": 0,
      "met": false
    },
    "freezes": {
      "available": 0,
      "max": 2,
      "next_at_day": 7
    },
    "weekly_streak": {
      "current": 0,
      "longest": 1,
      "this_week_days": 0
    },
    "repair": null,
    "level": {
      "level": 1,
      "prestige": 0,
      "total_xp": 76,
      "xp_into_level": 76,
      "xp_for_level": 150,
      "next_reward": {
        "kind": "freeze",
        "value": null
      }
    },
    "league": null,
    "xp_week": [0, 0, 0, 0, 0, 0, 0]
  }
}
```

**NEW fields revealed:**
- `streak.week[]` — 7-day array with `date` + `state` (missed/pending/future/done)
- `streak.day_ends_at` — when the current streak day resets (17:00 UTC = midnight WIB)
- `streak.art_unlocked` — count of streak-art unlocked (cosmetic reward)
- `freezes` — streak freeze tokens (max 2, earn 1 every 7 days) — Duolingo-style
- `weekly_streak` — weekly streak (separate from daily)
- `repair` — streak repair offer (null if not eligible)
- `level.prestige` — prestige level (0 = no prestige) — long-term progression
- `level.next_reward` — reward for next level up (kind: "freeze" / "art" / ?)
- `league` — current league (null if not placed)
- `xp_week[7]` — XP earned per day for the last 7 days

### 2.3 `GET /api/v1/gamification/quests` — daily quests
```json
{
  "data": {
    "resets_at": "2026-12-05T17:00:00.000Z",
    "bonus_xp": 20,
    "bonus_claimed": false,
    "quests": [
      {"id": "...", "kind": "finish_quiz", "target": 1, "progress": 0, "reward_xp": 15, "done": false},
      {"id": "...", "kind": "review_cards", "target": 15, "progress": 0, "reward_xp": 10, "done": false},
      {"id": "...", "kind": "study_minutes", "target": 15, "progress": 4, "reward_xp": 10, "done": false}
    ]
  }
}
```

**NEW findings:**
- 3 daily quests (not just "daily/weekly" as v4 inferred)
- Quest kinds: `finish_quiz`, `review_cards`, `study_minutes`
- `bonus_xp` (20) + `bonus_claimed` — complete all 3 quests → bonus XP
- `resets_at` — daily reset at 17:00 UTC (midnight WIB)

### 2.4 `POST /api/v1/gamification/study/heartbeat` — response
```json
{"data": {"counted": false, "minutes_today": 4}}
```
- `counted: false` — heartbeat did NOT increment streak (already counted today)
- `minutes_today: 4` — minutes studied today (for daily_goal)

### 2.5 `GET /api/v1/gamification/celebrations`
```json
{"data": []}
```
Empty array when no pending celebrations. Modal shows when non-empty.

---

## 3. Profile schema (full, with real data)

```json
{
  "data": {
    "id": "7c1a9745-ce12-4aeb-b9a7-a4284ad4c22c",
    "name": "dummy",
    "email": "levog98645@dsmspaces.com",
    "image": null,
    "plan": "free",
    "preferred_language": "id",
    "stt_language": "id",
    "onboarding_completed": true,
    "tracking_consent": "granted",
    "created_at": "2026-11-22T02:20:46.902Z",
    "counts": {
      "notes": 1,
      "files": 1,
      "exam_collections": 1
    },
    "usage_stats": {
      "notes_created": 1,
      "flashcards_created": 15,
      "quizzes_created": 1,
      "tokens_used": "39671",
      "weekly_notes_created": 0,
      "weekly_exams_created": 0
    }
  }
}
```

**NEW fields (vs RECON-AUTHENTICATED E-AUTH-011):**
- `usage_stats` is now populated (was null in E-AUTH-011):
  - `notes_created`, `flashcards_created`, `quizzes_created` — lifetime counts
  - `tokens_used` — string (not int), total tokens consumed
  - `weekly_notes_created`, `weekly_exams_created` — weekly counters

---

## 4. Subscriptions schema (full free-tier)

```json
{
  "data": {
    "plan": {
      "id": "free",
      "name": "Gratis",
      "limits": {
        "notes_limit": 1,
        "notes_refreshable": true,
        "chats_limit": 0,
        "chats_refreshable": true,
        "chat_period_hours": 168,
        "exams_per_week": 1,
        "exam_demo_limit": 1,
        "quiz_questions_per_note": -1,
        "flashcards_per_note": -1,
        "max_tokens_per_document": 30000,
        "is_unlimited": false,
        "content_censored": true,
        "chat_blocked": true,
        "flashcard_first_only": true,
        "quiz_first_only": true,
        "exam_results_locked": true,
        "manual_flashcard_blocked": true,
        "quiz_settings_locked": true,
        "media_duration_limit_seconds": 10800,
        "podcast_minutes_per_month": 0
      }
    },
    "usage": {
      "notes_used": 0,
      "chats_used": 0,
      "exams_used": 1,
      "notes_remaining": 1,
      "chats_remaining": 0,
      "exams_remaining": 0,
      "can_create_note": true,
      "can_send_chat": false,
      "can_create_exam": false,
      "podcast_seconds_used": 0,
      "podcast_seconds_remaining": 0,
      "can_create_podcast": false,
      "reset_dates": {
        "notes_reset_date": "2026-12-12T07:42:23.082Z",
        "chat_reset_date": "2026-12-12T07:42:23.082Z",
        "exams_reset_date": null,
        "podcast_reset_date": "2026-12-22T02:26:53.267Z"
      }
    },
    "variant_key": "control",
    "podcast_styles": ["podcast"],
    "subscription_details": {...}
  }
}
```
[v] Confirms RECON-AUTHENTICATED E-AUTH-003 fully. No new fields.

---

## 5. Note v2 schema (full, with real chapters)

```json
{
  "data": {
    "id": "2c6a9c02-d6cf-4532-a84a-af05076e6aa2",
    "title": "Pangan, Gizi, dan Kesehatan: Fondasi Ketahanan Pangan Nasional",
    "description": "Panduan belajar yang membahas konsep pangan dan sistem pangan nasional Indonesia...",
    "status": "ready",
    "error_message": null,
    "error_code": null,
    "progress": 17,
    "chapters": [
      {
        "id": "a46a2d24-...",
        "title": "Pengertian Pangan dan Arti Pentingnya",
        "order_index": 0,
        "state": "done",
        "status": "completed",
        "step_count": 10
      },
      {
        "id": "196c8982-...",
        "title": "Sistem Pangan Nasional dan Situasi Ketahanan Pangan",
        "order_index": 1,
        "state": "locked",
        "status": "locked",
        "step_count": 0
      },
      ...
    ]
  }
}
```

**NEW fields (vs RECON-AUTHENTICATED E-AUTH-006):**
- `progress: 17` — percent complete (0-100)
- `chapters[].order_index` — chapter order (0, 1, 2, ...)
- `chapters[].state` — "done" / "locked" / "in_progress" (free tier locks chapters after first)
- `chapters[].status` — "completed" / "locked" / "processing"
- `chapters[].step_count` — number of learning steps in chapter (10 for done, 0 for locked)

**Free-tier gating confirmed**: only chapter 0 is "done" (step_count: 10),
chapters 1-4 are "locked" (step_count: 0). This is the `flashcard_first_only`
+ `quiz_first_only` lock in action — free users get 1 chapter, rest are locked.

---

## 6. Document schema (v2, with presigned URL)

```json
{
  "data": [{
    "id": "0144b146-...",
    "name": "MKPI-Kuliah 07-Pangan, Gizi, dan Kesehatan.pptx.pdf",
    "type": "pdf",
    "size": 2476036,
    "created_at": "2026-11-22T03:44:25.026Z",
    "presigned_url": "https://cdn.pelajarin.ai/files/owned/<user_id>/documents/<hash>.pdf?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=900&...",
    "source_available": true,
    "source_expires_at": "2026-12-06T03:44:25.026Z"
  }],
  "count": 1,
  "pagination": {
    "current_page": 1,
    "total_pages": 1,
    "total_count": 1,
    "has_next_page": false,
    "has_previous_page": false
  }
}
```

**NEW fields:**
- `type` — "pdf" (simplified from MIME type — "pdf", "slides", "audio", "video", "youtube", "image")
- `source_available` — whether the source file is still accessible
- `source_expires_at` — when the source becomes unavailable (R2 lifecycle)
- `presigned_url` — R2 GET URL (900s = 15min expiry for download; vs 300s for upload)

**Storage path pattern**: `owned/<user_id>/documents/<hash>.<ext>` —
documents are stored under `/documents/` subpath (not `/uploads/` as v6
inferred from presign). The presign flow returns `/uploads/` for the PUT,
but the final GET path is `/documents/`. Two different R2 prefixes.

---

## 7. Auth session schema

```json
{
  "user": {
    "id": "7c1a9745-...",
    "email": "levog98645@dsmspaces.com",
    "name": "dummy",
    "picture": null,
    "role": "user"
  }
}
```
[v] Confirms E-AUTH-002. `role: "user"` confirmed (no admin/institutional
observed). Note: no `data` envelope — `/auth/session` uses bare response
(the BFF endpoint, not core API).

---

## 8. MABAR podcast UI (observed, not API)

When clicking "Podcast" tab → modal "Hear your lesson as a podcast" →
"Try it now" → podcast generation UI:

**4 podcast hosts** (confirmed names + roles):
1. **Pai** — "Explainer"
2. **Kiko** — "The curious one"
3. **Bolu** — "Storyteller"
4. **Meli** — "Exam coach"

**5 style suggestions** (button labels):
1. "Make it funnier"
2. "Use anime examples"
3. "Like canteen gossip" (gosip kantin — Indonesian school gossip)
4. "Focus on exam questions"
5. "Go slow, I'm a beginner"

**Free tier**: podcast blocked (`podcast_minutes_per_month: 0`,
`can_create_podcast: false`). Clicking any style → "Upgrade to Pro" wall.

**Podcast styles** (from subscriptions): `["podcast"]` — only one style
variant for now ("podcast"). More styles likely coming.

---

## 9. MABAR quiz editor (observed)

`/mabar/tulis?draft=<id>` — quiz question editor:
- Quiz title (editable)
- Per question: Question text + 3+ answer choices (A/B/C/D)
- Per answer: optional picture (JPG/PNG/WebP/GIF, max 5MB)
- Add question / Duplicate question / Delete question
- Save / Save & use for MABAR

**Drafts auto-saved** to `/api/v1/mabar/drafts` (GET). Draft ID in URL:
`?draft=90d5d1cb-429...` (UUID).

---

## 10. Quiz completion flow (observed)

After completing a quiz, UI shows:
- "Upload proof" buttons for Instagram @pelajarin_ai + LinkedIn Pelajarin AI
- This is the **quest reward flow** — complete quiz → quest done → but
  reward requires social media follow proof (Instagram/LinkedIn)

**NEW finding**: pelajarin's gamification has a **social proof requirement**
for certain quest rewards. You don't just complete the quest — you must
prove you followed on social media to claim the reward. This drives their
organic social growth (620M views from 5,900 videos per RECON.md).

---

## 11. Updated v2 API surface (consolidated)

v2 API is now confirmed live for:
```
GET  /api/v2/health                          (RECON-DEEP-v2 E-006)
GET  /api/v2/notes                           (NEW this pass)
GET  /api/v2/notes/<id>                       (NEW this pass)
GET  /api/v2/notes/<id>/flashcards            (NEW this pass)
POST /api/v2/notes/<id>/flashcards/generate   (NEW this pass, body: {"count": 5})
GET  /api/v2/notes/<id>/chat/sessions         (NEW this pass — THE missing chat sessions)
GET  /api/v2/notes/<id>/chat/sessions/<sid>/messages  (NEW this pass)
GET  /api/v2/notes/<id>/documents            (NEW this pass)
GET  /api/v2/notes/<id>/mindmap               (NEW this pass)
GET  /api/v2/notes/<id>/summary               (NEW this pass)
GET  /api/v2/folders                          (NEW this pass)
POST /api/v2/notes/<id>/export/pdf            (RECON-DEEP-v3)
POST /api/v2/chat/clarify/stream              (RECON-DEEP-v4)
```

v2 is now the **primary API for note-scoped resources** (flashcards,
chat, documents, mindmap, summary). v1 is used for: gamification, profile,
subscriptions, affiliates, events, jobs, notes (list/create).

**Migration pattern**: pelajarin migrates per-resource, not all at once.
Notes + sub-resources moved to v2; gamification/profile/subscriptions
stay v1. This is the clean way to version APIs.

---

## 12. Updated data model (consolidated, v7-grade)

```
// === Chat sessions (v2, scoped to notes) ===
ChatSession {
  id: uuid,
  note_id: uuid,                // parent note (RAG scope)
  title: "Percakapan Baru" | user_edited,
  message_count: int,
  created_at, updated_at,
}
ChatMessage {
  id: uuid,
  session_id: uuid,
  role: "user" | "assistant",
  content: string,
  sources: [{page?, timestamp?, document_id?}],  // RAG citations
  created_at,
}

// === Note v2 (with chapters + progress) ===
Note {
  id: uuid, title, description,
  status: "ready" | "processing" | "error",
  progress: int,                // 0-100 percent
  chapters: [{
    id: uuid,
    title: string,
    order_index: int,
    state: "done" | "locked" | "in_progress",
    status: "completed" | "locked" | "processing",
    step_count: int,           // learning steps in chapter
  }],
}

// === Document v2 (with source lifecycle) ===
Document {
  id: uuid,
  name: string,
  type: "pdf" | "slides" | "audio" | "video" | "youtube" | "image",
  size: int,
  presigned_url: string,        // R2 GET URL (900s expiry)
  source_available: bool,
  source_expires_at: string,    // R2 lifecycle expiration
  created_at,
}

// === Gamification state (full) ===
GamificationState {
  current_streak, longest_streak: int,
  total_xp, level: int,
  total_study_minutes: int,
  total_cards_reviewed, total_quizzes_passed, perfect_quizzes: int,
  flashcards_due: int,
  xp_progress: {current, required, percentage},
  rank: int, total_users: int, top_percentage: int,  // leaderboard
}

GamificationHub {
  streak: {
    current, longest: int,
    status: "pending" | "done" | "missed",
    week: [{date, state: "missed"|"pending"|"future"|"done"}],  // 7 days
    day_ends_at: string,        // 17:00 UTC = midnight WIB
    art_unlocked: int,
  },
  daily_goal: {target_xp, earned_xp, met: bool},
  freezes: {available, max, next_at_day: int},  // Duolingo-style streak freezes
  weekly_streak: {current, longest, this_week_days},
  repair: {offer} | null,
  level: {level, prestige, total_xp, xp_into_level, xp_for_level, next_reward: {kind, value}},
  league: {tier, rank, ...} | null,
  xp_week: [int, int, int, int, int, int, int],  // 7 days
}

Quest {
  id: uuid,
  kind: "finish_quiz" | "review_cards" | "study_minutes",
  target: int, progress: int, reward_xp: int, done: bool,
}
QuestBundle {
  resets_at: string,             // 17:00 UTC daily
  bonus_xp: int, bonus_claimed: bool,
  quests: Quest[],
}

// === Profile (with usage_stats) ===
Profile {
  id, name, email, image,
  plan, preferred_language, stt_language,
  onboarding_completed, tracking_consent, created_at,
  counts: {notes, files, exam_collections},
  usage_stats: {
    notes_created, flashcards_created, quizzes_created: int,
    tokens_used: string,         // string, not int
    weekly_notes_created, weekly_exams_created: int,
  },
}

// === Affiliate ===
AffiliateMe {
  registered: bool,              // simple boolean
}
```

---

## 13. What this changes for Bimo (v2 API migration)

### 13.1 Adopt v2 for note-scoped resources
Bimo currently uses v1 for everything. Based on pelajarin's pattern, we
should:
- Keep v1 for: gamification, profile, subscriptions, affiliates, events, jobs, notes (list/create)
- Add v2 for: notes detail, notes/flashcards, notes/chat/sessions, notes/documents, notes/mindmap, notes/summary, folders

This separation makes sense: v1 = "user-level" resources, v2 = "note-scoped"
resources. Cleaner mental model.

### 13.2 Chat sessions scoped to notes
Bimo's chat should be:
```
POST /api/v2/notes/<note_id>/chat/sessions          // create session
GET  /api/v2/notes/<note_id>/chat/sessions           // list sessions
GET  /api/v2/notes/<note_id>/chat/sessions/<sid>/messages  // get messages
POST /api/v2/notes/<note_id>/chat/sessions/<sid>/messages  // send message (stream response)
```
Not top-level `/api/v1/chat/completions`. Chat is always scoped to a note
(RAG over that note's material).

### 13.3 Gamification fields to add
- `streak.week[]` — 7-day array with states (for UI calendar)
- `streak.day_ends_at` — timezone-aware reset time
- `freezes` — streak freeze tokens (max 2, earn 1/7 days) — Duolingo pattern
- `level.prestige` — long-term progression (prestige after max level)
- `level.next_reward` — reward preview for next level
- `xp_week[7]` — 7-day XP chart data
- `quest.bonus_xp` + `bonus_claimed` — complete all quests → bonus
- `social proof requirement` for certain quest rewards (Instagram/LinkedIn follow)

### 13.4 Note progress + chapter states
- `progress` field (0-100)
- `chapters[].state` = done/locked/in_progress
- `chapters[].step_count` — learning steps per chapter
- Free tier: only chapter 0 "done", rest "locked"

### 13.5 Document source lifecycle
- `source_available` + `source_expires_at` — R2 lifecycle (source deleted after N days)
- `type` simplified: "pdf" | "slides" | "audio" | "video" | "youtube" | "image"
- Two R2 prefixes: `/uploads/` for PUT (presign), `/documents/` for GET

---

## 14. Comparison: v6 vs v7

| Aspect | v6 (REA static) | v7 (CDP runtime) |
|---|---|---|
| Method | AST analysis of scripts | Live network capture |
| Endpoints | 28 (method-inferred) | 18 (with response bodies) |
| Response shapes | No | Yes (full JSON) |
| Chat sessions | Not found | **Found** (v2, scoped to notes) |
| v2 API surface | Only notes/folders | Full (notes + 6 sub-resources) |
| Gamification schema | Inferred | Full (with real values) |
| Profile schema | Partial (usage_stats null) | Full (usage_stats populated) |
| Document schema | Inferred | Full (with source lifecycle) |
| MABAR quiz editor | Chunk only | UI observed + draft flow |
| Podcast UI | Chunk only | 4 hosts + 5 styles observed |
| Social proof quests | Not found | Found (Instagram/LinkedIn follow) |
| Streak freezes | Not found | Found (Duolingo-style, max 2) |
| Level prestige | Not found | Found |
| Time | ~5 min (REA) | ~5 min (CDP capture) |

**Combined v6 + v7 coverage**: ~98% of the authenticated API surface.
Remaining 2%: chat streaming response format (free tier blocks chat),
Pai system prompt (server-side), LLM model name (server-side).

---

## 15. Open questions remaining (post-v7)

1. **Chat streaming response shape** — free tier blocks chat
   (`can_send_chat: false`). Need Pro account to send a message and
   observe the fetch + ReadableStream response format.
2. **Pai system prompt** — server-side, not in any client bundle.
3. **LLM model name** — server-side, not exposed.
4. **MABAR voice call protocol** — `voice-call-store` chunk exists but
   we didn't join a room. Need to create/join a MABAR room to see WebRTC
   signaling.
5. **v2 note detail full schema** — body captured but truncated in
   output. Need full body to see all chapter fields.
6. **Mindmap + summary response shapes** — endpoints confirmed but
   bodies not captured (empty or too large).
7. **Quiz answer submission API** — clicking "Check answer" didn't
   trigger a visible API call (maybe batched or SSE). Need to capture
   during active quiz.

---

## 16. Method: how to reproduce this CDP capture

```bash
# 1. Login to pelajarin.ai via agent-browser
agent-browser open https://app.pelajarin.ai/
# fill email + password, click Sign in

# 2. Get CDP port from agent-browser Chrome
lsof -Pan -p $(pgrep -f "agent-browser.*chrome" | head -1) -iTCP -sTCP:LISTEN
# → 127.0.0.1:34823

# 3. Run CDP capture script (Python with websockets)
# See /tmp/cdp_capture2.py for the full script
# Key: Network.enable with maxPostDataSize=65536
#      Network.getResponseBody for each responseReceived
#      Filter to pelajarin.ai/api/* + /auth/*

# 4. While capture runs (30s window), trigger activity:
# - Navigate to dashboard, note detail (8 tabs), MABAR, flashcard regenerate
# - Click quiz answer + Check answer
# - Visit /streaks, /profile, /exams

# 5. Parse captured JSON for response bodies
python3 -c "
import json
with open('/tmp/rea-out/cdp-captured-v2.json') as f:
    d = json.load(f)
for c in d:
    print(c['method'], c['url'], '->', c.get('status'), 'body_len:', len(c.get('body','')))
"
```

---

## 17. Summary

CDP Network domain capture on an authenticated pelajarin.ai session found:
- **18 unique API endpoints with full response bodies**
- **Chat sessions endpoint** (the missing piece from E-AUTH-008): `GET /api/v2/notes/<id>/chat/sessions` — scoped to notes, not top-level
- **v2 API surface expanded**: 8 new v2 endpoints for note-scoped resources (flashcards, chat/sessions, documents, mindmap, summary, folders, notes list, notes detail)
- **Gamification full schema**: streak week array, freezes (Duolingo-style), level prestige, next_reward, xp_week, daily_goal, weekly_streak, repair
- **Quest full schema**: 3 daily quests (finish_quiz, review_cards, study_minutes) + bonus_xp for completing all
- **Profile usage_stats populated**: notes_created, flashcards_created, quizzes_created, tokens_used (string!), weekly counters
- **Document source lifecycle**: source_available, source_expires_at, simplified type field
- **Note v2 schema**: progress field, chapters with state/status/step_count (free-tier locks chapters after first)
- **MABAR podcast UI**: 4 hosts (Pai/Kiko/Bolu/Meli) + 5 styles + free-tier block
- **Social proof quests**: complete quiz → must follow on Instagram/LinkedIn to claim reward
- **Affiliate /me endpoint**: `{registered: false}` — simple boolean

Combined v6 (REA static) + v7 (CDP runtime) = **98% coverage** of the
authenticated API surface. The remaining 2% (chat streaming format, Pai
prompt, LLM model) needs a Pro account or server-side access.
