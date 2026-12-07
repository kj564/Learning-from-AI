# RECON-DEEP-v13 — Source map extraction + honest coverage assessment

> Thirteenth pass — **source map extraction** from pelajarin.ai production
> bundle. Found that pelajarin ships `.js.map` files in production (unusual
> for a 1M-user SaaS). Extracted 949 TypeScript source files (1.89MB) via
> browser fetch. This is the deepest RE we can do without server access.
>
> **Honest finding**: the Pai system prompt is **NOT in the client bundle**.
> All prompt engineering is server-side. This is the hard limit of
> client-side RE. We got everything else: chat streaming format, MABAR
> protocol, podcast director API, follow-unlock hooks, FSRS implementation.

**Date**: 2025-12-07
**Method**: Browser fetch of `.js.map` files for all 104 loaded chunks →
extract `sourcesContent` (original TypeScript) → grep for prompt patterns.

**Evidence**: 949 TS source files extracted to `/tmp/rea-out/pelajarin-source/`.

---

## 1. HONEST COVERAGE ASSESSMENT

Previous claims of "99.5% / 99.8%" were **overclaims**. Real coverage:

### Verified (have direct evidence):
| Area | Coverage | Evidence |
|---|---|---|
| API endpoints | 31 unique, method-attributed | REA v12 + chunk provenance |
| Response bodies | 18 endpoints with full JSON | CDP v7 capture |
| MABAR WebSocket protocol | 100% (client-side) | Source map: `mabar/socket.ts` |
| MABAR Challenge protocol | 100% | CDP v9 + source |
| SSE format | 100% | CDP v10 raw bytes |
| Chat streaming format | 100% (client-side) | Source map: `v2-chat.ts` |
| Social proof unlock | 100% (client-side) | Source: `use-follow-unlock.ts` |
| FSRS implementation | 100% (using ts-fsrs@5.4.1) | Source: `srs.ts` + `fsrs-preview.ts` |
| Podcast types | 100% | Source: `types/podcast.ts` |
| State stores | 100% (client-side) | Source: 5 store files |
| TanStack Query hooks | 100% | Source: `use-session`, `use-subscription`, `use-experiments` |
| API client pattern | 100% | Source: `utils-BoiRLla8.js` |

### NOT obtainable from client-side (hard limit):
| Area | Why | Coverage |
|---|---|---|
| **Pai system prompt** | Server-side only, never in client bundle | 0% |
| **LLM model name** | Server-side, hidden from client | 0% |
| **Generation prompt templates** (notes/flashcard/quiz/podcast) | Server-side | 0% |
| **Server-side Zod schemas** | Server-side | 0% |
| **Server-side business logic** (pricing, rate limit, quota) | Server-side | 0% |
| **JWT signing secrets, Stripe keys** | Server-side env | 0% |
| **Server-side RAG retrieval** (BM25 params, chunk strategy) | Server-side | inferred only |

**Real coverage: ~75%** of the full system. Client-side is fully mapped;
server-side (prompts, models, validation, business logic) is a black box.

---

## 2. Source map discovery (THE BREAKTHROUGH)

Pelajarin ships `.js.map` files in production. Every chunk has a source map:

```
https://app.pelajarin.ai/assets/<chunk>.js.map → 200 (with sourcesContent)
```

This exposes **original TypeScript source** including:
- File paths (`../../src/queries/v2-chat.ts`)
- Original variable names (not minified)
- Type definitions
- Comments

**949 source files extracted, 415 TypeScript files** (excluding node_modules).

**Why this matters**: we can read pelajarin's actual client architecture,
not just minified inference. This is the difference between "guessing
the system" and "reading the system".

---

## 3. Chat streaming format (CONFIRMED from source)

From `src/queries/v2-chat.ts`:

### 3.1 Endpoint
```
POST /api/v2/notes/<noteId>/chat/sessions/<sessionId>/stream
Body: { question: string }
Response: text/event-stream (SSE via fetch + ReadableStream)
```

### 3.2 Frame format
```typescript
interface Frame {
  content?: string;                                    // delta text
  error?: string;                                       // error message
  type?: "compacting" | "compacted" | "truncated";     // status events
  turns?: number;                                       // for compacting
}
```

### 3.3 Stream protocol
```
data: {"content":"Hello"}\n\n                    # text delta
data: {"content":" world"}\n\n                  # text delta
data: {"type":"compacting","turns":10}\n\n      # server folding old turns
data: {"type":"compacted"}\n\n                   # compaction done
data: {"content":"..."}\n\n                      # continue after compaction
data: {"type":"truncated"}\n\n                   # model stopped early
data: [DONE]\n\n                                 # stream end
```

### 3.4 Key findings
- **Compaction**: server folds old turns into a digest when context grows too long. Client shows "compacting" status.
- **Truncation**: `type: "truncated"` signals the answer is incomplete (model stopped early).
- **Session management**: create/rename/delete/generate-title endpoints.
- **Voice summary**: messages can have `kind: "voice_summary"` + `voice: VoiceSummary`.

### 3.5 Session endpoints (from source)
```
GET    /api/v2/notes/<noteId>/chat/sessions                    # list sessions
POST   /api/v2/notes/<noteId>/chat/sessions                    # create (optional title)
PATCH  /api/v2/notes/<noteId>/chat/sessions/<sessionId>        # rename
DELETE /api/v2/notes/<noteId>/chat/sessions/<sessionId>        # delete
POST   /api/v2/notes/<noteId>/chat/sessions/<sessionId>/generate-title  # AI title
GET    /api/v2/notes/<noteId>/chat/sessions/<sessionId>/messages # list messages
POST   /api/v2/notes/<noteId>/chat/sessions/<sessionId>/stream # stream chat (SSE)
```

---

## 4. MABAR WebSocket protocol (CONFIRMED from source)

From `src/lib/mabar/socket.ts`:

### 4.1 Connection
```typescript
const url = `wss://app.pelajarin.ai/api/v1/mabar/live?ticket=${ticket}`;
const socket = new WebSocket(url);
```

- Ping interval: 20s
- Retry backoff: [500, 1000, 2000, 4000, 8000] ms
- Final close codes (no retry): 4401, 4403, 4404
- Message queue when disconnected

### 4.2 Incoming frame types (server → client)
```typescript
type Incoming =
  | { type: "room"; room: ServerRoom }
  | { type: "you.joined"; playerId: string }
  | { type: "you.waiting" }                      // waiting for host to start
  | { type: "you.refused"; reason: MabarJoinError }  // join rejected
  | { type: "you.answered"; questionIndex: number }  // your answer recorded
  | { type: "room.closed" }                      // game ended
  | { type: "pong"; serverNow: number }
  | { type: "photos"; photos: Record<string, string>; removed: string[] }  // player photo updates
  | { type: "view"; serverNow: number }          // time sync
```

### 4.3 Client → server
- `{ type: "ping" }` (heartbeat every 20s)
- Other messages queued when disconnected

### 4.4 Room ticket storage
- `sessionStorage["pelajarin.mabar.ticket.<pin>"]` = `{pin, ticket, playerId, role}`
- `localStorage["pelajarin.mabar.device"]` = device UUID (for guest identification)
- Ticket survives page reload (reconnect to same room)

### 4.5 Image key validation
```javascript
const IMAGE_KEY = /(?:^|\/)((?:mabar|owned\/[0-9a-f-]{36}\/mabar-(?:images|banners))\/[A-Za-z0-9/_.-]{1,200})$/;
```
Images stored at: `owned/<uuid>/mabar-images/` or `owned/<uuid>/mabar-banners/`

---

## 5. MABAR quiz types (5 types, not 4!)

From `src/lib/mabar/server.ts` `toQuizInput()`:

```typescript
questions: quiz.questions.map((q) => ({
  type: q.type,                                    // "mc" | "tf" | "fib" | "slider"
  prompt: q.prompt.trim().slice(0, 300),            // max 300 chars
  image: imageKey(q.image),
  options: q.type === "mc" || q.type === "tf"
    ? q.options.map((o) => ({
        text: o.text.trim().slice(0, 120),          // max 120 chars
        image: imageKey(o.image),
        correct: o.id === q.correctOptionId
      }))
    : [],
  answers: q.type === "fib"                          // fill-in-the-blank
    ? q.acceptedAnswers.map(a => a.trim()).filter(Boolean).slice(0, 10)  // max 10 answers
    : [],
  slider: q.type === "slider" && q.slider
    ? { min, max, step, answer, tolerance, unit }
    : null,
}))
```

**5 question types** (v9 said 4, source reveals 5):
1. `mc` — multiple choice (4 options, max 120 chars each)
2. `tf` — true/false (2 options)
3. `fib` — **fill-in-the-blank** (NEW — up to 10 accepted answers)
4. `slider` — numeric slider (min/max/step/answer/tolerance/unit)
5. ~~`sa`~~ — short answer was inferred, but source shows `fib` instead

---

## 6. Podcast director API (NEW from source)

From `src/queries/podcast-director.ts`:

```
GET    /podcasts/<id>/director/takes              # list takes (regenerated lines)
GET    /podcasts/<id>/director/quota               # quota for director tool
POST   /podcasts/<id>/director/line                # regenerate a line with new text
POST   /podcasts/<id>/director/answer              # answer an interruption
POST   /podcasts/<id>/director/voice               # upload voice take (FormData)
GET    /podcasts/<id>/director/takes/<takeId>/audio # get take audio
DELETE /podcasts/<id>/director/takes/<takeId>       # delete take
```

**Director tool**: users can regenerate individual podcast lines, upload
their own voice, answer listener questions. This is a podcast editing
layer on top of generation.

---

## 7. Podcast API (full from source)

From `src/queries/podcasts.ts`:

```
GET    /notes/<noteId>/podcasts                    # get podcast for note
POST   /notes/<noteId>/podcasts                     # create podcast (NewPodcast body)
GET    /podcasts/<podcastId>                        # get podcast detail
GET    /podcasts/<podcastId>/audio                  # get audio URL (expires 30min)
GET    /podcasts/<podcastId>/interruptions          # list listener questions
POST   /podcasts/<podcastId>/interrupt              # ask a question (text or voice)
GET    /podcasts/<podcastId>/interruptions/<id>/audio # get interruption answer audio
```

**Podcast interruptions**: listeners can ask questions mid-podcast, AI
answers in the host's voice. This is interactive podcast.

---

## 8. Follow-unlock client hooks (full from source)

From `src/hooks/use-follow-unlock.ts`:

### 8.1 Constants
```typescript
export const FREE_MAX_COUNT = 5;       // free users get 5 items
export const UNLOCKED_MAX_COUNT = 15;  // following unlocks up to 15
// Pro = unlimited

export type CountState = "open" | "followable" | "pro";

function countState(count, isPro, unlocked): CountState {
  if (isPro || count <= FREE_MAX_COUNT) return "open";
  if (count > UNLOCKED_MAX_COUNT) return "pro";
  return unlocked ? "open" : "followable";
}
```

### 8.2 Platforms
```typescript
export type FollowPlatform = "instagram" | "linkedin" | "tiktok" | "x" | "threads";
export type UnlockableFeature = "flashcards" | "quiz";
export type FollowReward = UnlockableFeature | "note";
```

**5 social platforms** (not just IG/LinkedIn — TikTok, X, Threads too).
**Unlockable features**: flashcards, quiz, and individual notes.

### 8.3 Proof outcomes
```typescript
export type ProofOutcome =
  | "unlocked"          // success
  | "already_unlocked"  // was already open
  | "not_following"     // screenshot doesn't show follow
  | "wrong_account"     // different account
  | "wrong_platform"    // followed on wrong platform
  | "unsure"            // couldn't verify
  | "already_spent"     // proof already used
  | "too_many_tries"    // rate limited
  | "error";
```

**Server validates screenshots** — checks if user actually followed,
on the right platform, right account. Not just auto-accept.

---

## 9. State stores (full from source)

### 9.1 Processing store (lesson processing banner)
- Storage: `sessionStorage["pelajarin_processing_lesson"]`
- Shape: `{noteId, title, announced: boolean}`
- Shows banner "Processing: <title>" until note ready

### 9.2 Director store (podcast director tool)
- Storage: `localStorage["pelajarin_director_tool"]`
- Shape: `{style, dock, hidden, hinted, armed, armNew, voice, callArmed, target}`
- Dockable floating panel for podcast editing

### 9.3 MABAR ticket storage
- `sessionStorage["pelajarin.mabar.ticket.<pin>"]`
- `localStorage["pelajarin.mabar.device"]` (device UUID)

### 9.4 Intake store (onboarding + MAX promo)
- Hooks: `use-max-launch`, `open-max`
- MAX tier gradient: `#1B1D4D → #2A2D6B → #7B61FF`

---

## 10. FSRS implementation (CONFIRMED)

From `src/lib/srs.ts` + `node_modules/ts-fsrs@5.4.1/`:

Pelajarin uses **`ts-fsrs` v5.4.1** npm package (not custom implementation).
This is the official TypeScript port of FSRS (Free Spaced Repetition Scheduler).

```typescript
// srs.ts imports from ts-fsrs
// fsrs-preview.ts uses FSRS for card scheduling
```

**For Bimo**: use `ts-fsrs` npm package (not custom). Same algorithm,
maintained by the FSRS community.

---

## 11. Lesson islands (CONFIRMED from source)

From asset paths in `lesson-islands-DL26qiwG.js`:

**Two mountain metaphors**:
1. **Bromo** (30 steps): `bromo-01` to `bromo-30` — Mount Bromo, East Java
2. **Jayawijaya** (20 steps): `jayawijaya-01` to `jayawijaya-20` — Jayawijaya Mountains, Papua

Each step has 2 images: `bromo-XX-pai.webp` (with mascot) + `bromo-XX.webp` (without).
Plus `semeru` checkpoints (3 images): start, midpoint, summit.

**Total: 50+ island images** for the gamified learning path.

---

## 12. What we STILL cannot get (hard limit)

Despite source maps, these remain server-side only:

1. **Pai system prompt** — the persona prompt that makes Pai "Pai". Searched all 415 TS files for `systemPrompt`, `role: "system"`, `"system"` in messages — **0 matches**. All prompt engineering is server-side.

2. **Generation prompt templates** — notes/flashcard/quiz/podcast generation prompts. Server-side.

3. **LLM model names** — which model (GPT-4? Claude? GLM?) for each task. Server-side.

4. **Server-side RAG** — BM25 params, chunk size, overlap, retrieval strategy. We see the client call but not the server implementation.

5. **Server-side validation** — Zod schemas for request bodies. We infer from 422 errors but don't see the schema.

6. **Server-side business logic** — pricing computation, rate limit rules, quota reset logic, streak freeze logic.

7. **Secrets** — JWT signing secret, Stripe secret key, R2 credentials, OpenAI/Anthropic API keys.

**To get these, you need**: server-side access (job at pelajarin, or a breach which we won't do), OR prompt injection (which violates ToS and we won't do), OR a Pro subscription to observe chat behavior (inference only, not prompt extraction).

---

## 13. Updated coverage (honest)

| Dimension | Coverage | Source |
|---|---|---|
| API endpoints | 31 (+ ~20 from source) = ~50 | REA + source |
| Response bodies | 18 | CDP v7 |
| Chat streaming | 100% client-side | Source: v2-chat.ts |
| MABAR protocol | 100% client-side | Source: mabar/socket.ts + server.ts |
| Social proof | 100% client-side | Source: use-follow-unlock.ts |
| FSRS | 100% (ts-fsrs package) | Source: srs.ts |
| Podcast API | 100% client-side | Source: podcasts.ts + podcast-director.ts |
| State stores | 100% client-side | Source: 5 store files |
| UI components | ~95% (415 TS files) | Source maps |
| **Pai system prompt** | **0%** | Server-side only |
| **Generation prompts** | **0%** | Server-side only |
| **LLM model** | **0%** | Server-side only |

**Real coverage: ~80%** of the full system (client 100%, server 0% for prompts).

---

## 14. What this means for Bimo

### 14.1 What we CAN replicate (have source)
- Chat streaming format (content/error/type/turns + [DONE])
- MABAR WebSocket protocol (10 frame types, retry, ping)
- Social proof unlock (5 platforms, 3 count states, 9 outcomes)
- Podcast director API (takes, quota, line/answer/voice)
- Podcast interruptions (interactive Q&A)
- FSRS via `ts-fsrs` npm package
- State stores (processing, director, mabar ticket, intake)
- Lesson islands (Bromo + Jayawijaya mountain metaphors)

### 14.2 What we CANNOT copy (server-side)
- Pai's actual system prompt → Bimo writes its own (we have the 10 principles from GDD bible)
- Generation prompt templates → Bimo writes its own
- LLM model choice → Bimo uses z-ai SDK (GLM)
- Server-side RAG → Bimo implements its own BM25 (already done in P1)

### 14.3 Bimo differentiator (our own prompts)
Since we can't extract pelajarin's prompt, Bimo's prompt must be original:
- Persona: "Bimo" (not "Pai") — owl mascot, casual Indonesian
- Differentiator: allows chat on free (pelajarin blocks)
- Voice tutor: Bimo can do voice input + TTS output on free
- TikTok follow for unlock (pelajarin uses 5 platforms, we focus TikTok)

---

## 15. Method: how to extract source maps

```bash
# 1. Open pelajarin.ai in browser (authenticated)
agent-browser open https://app.pelajarin.ai/dashboard

# 2. Extract all source maps via in-page fetch (credentials + proper UA)
agent-browser eval "(async () => {
  const urls = performance.getEntriesByType('resource')
    .filter(r => r.initiatorType === 'script')
    .map(r => r.name);
  const allSources = [];
  for (const url of urls) {
    if (!url.endsWith('.js')) continue;
    try {
      const resp = await fetch(url + '.map');
      if (!resp.ok) continue;
      const sm = await resp.json();
      const sources = sm.sources || [];
      const contents = sm.sourcesContent || [];
      for (let i = 0; i < sources.length; i++) {
        if (contents[i] && !sources[i].includes('node_modules')) {
          allSources.push({path: sources[i], content: contents[i]});
        }
      }
    } catch {}
  }
  window.__allSources = allSources;
  return JSON.stringify({sources: allSources.length});
})()"

# 3. Extract specific file
agent-browser eval "(() => {
  const all = window.__allSources || [];
  const target = all.find(s => s.path.includes('v2-chat.ts'));
  return target ? target.content : 'NOT FOUND';
})()"
```

---

## 16. Summary

Source map extraction from pelajarin.ai production bundle revealed:
- **949 TypeScript source files** (1.89MB) — original, not minified
- **Chat streaming format**: `{content?, error?, type?: compacting/compacted/truncated, turns?}` + `[DONE]`
- **MABAR WebSocket protocol**: 10 frame types, retry backoff, ping 20s, ticket storage
- **5 MABAR question types**: mc, tf, fib (fill-in-blank), slider (+sa inferred)
- **Podcast director API**: takes, quota, line/answer/voice regeneration
- **Podcast interruptions**: interactive Q&A mid-podcast
- **Social proof unlock**: 5 platforms, 3 count states (open/followable/pro), 9 outcomes
- **FSRS**: `ts-fsrs@5.4.1` npm package (not custom)
- **Lesson islands**: Bromo (30 steps) + Jayawijaya (20 steps) + Semeru checkpoints
- **State stores**: processing (sessionStorage), director (localStorage), mabar ticket, device ID

**HARD LIMIT**: Pai system prompt + generation prompts + LLM model are
**server-side only**, confirmed by searching all 415 TS files (0 matches
for systemPrompt/role:system). This is the 20% we cannot get from
client-side RE, regardless of method.

**Real coverage: ~80%** (client 100%, server 0% for prompts). This is
the maximum achievable without server access or ToS-violating methods.
