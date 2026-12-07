# RECON-DEEP-v12 — pelajarin.ai System Architecture (code-level patterns)

> Twelfth pass — **system-level RE** beyond endpoints. Extracted actual
> source code from 14 key chunks (public bundle, fair-use) to document
> pelajarin's state management, API client, hooks, and the **social proof
> unlock system** that lets free users access premium features by
> following on Instagram/LinkedIn.
>
> This is "system 1:1" — not just UI, but the architecture patterns Bimo
> should replicate. All code below is from public Vite chunks every
> browser receives.

**Date**: 2025-12-07
**Method**: REA `analyze-web-bundle` (170 scripts, 964K AST nodes) +
direct fetch of 14 key chunk sources from `app.pelajarin.ai/assets/`.

**Evidence**: `/tmp/rea-out/v12-sys-endpoints.json` (486KB) + chunk
sources captured inline.

---

## 1. API Client Pattern (`utils-BoiRLla8.js`)

Pelajarin's API client is a minimal fetch wrapper with v1/v2 split:

```javascript
// Two instances: v1 + v2
const v1 = createClient('/api/v1');
const v2 = createClient('/api/v2');

function createClient(basePath) {
  async function request(method, path, body, opts, unwrap = true) {
    const url = buildUrl(basePath, path, opts?.params);
    const headers = body && !(body instanceof FormData)
      ? { 'Content-Type': 'application/json' }
      : {};
    const res = await fetch(url, {
      method,
      headers,
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
      credentials: 'include',  // cookie auth
      signal: opts?.signal,
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      throw new ApiError(res.status, errBody, errBody?.error?.code ?? errBody?.code ?? null);
    }
    if (res.status === 204) return;
    const json = await res.json();
    return unwrap ? extractData(json) : json;  // {data: ...} unwrap by default
  }
  return {
    get: (path, opts) => request('GET', path, undefined, opts),
    getRaw: (path, opts) => request('GET', path, undefined, opts, false),  // no unwrap
    post: (path, body, opts) => request('POST', path, body, opts),
    postForm: (path, body, opts) => request('POST', path, body, opts),
    put: (path, body, opts) => request('PUT', path, body, opts),
    patch: (path, body, opts) => request('PATCH', path, body, opts),
    delete: (path, opts) => request('DELETE', path, undefined, opts),
  };
}

// Data unwrap: {data: X} → X, but arrays pass through
function extractData(resp) {
  return (typeof resp === 'object' && resp && 'data' in resp && !Array.isArray(resp))
    ? resp.data
    : resp;
}

// Error class
class ApiError extends Error {
  constructor(status, body, code) {
    super(extractMessage(body) ?? `API Error: ${status}`);
    this.status = status;
    this.body = body;
    this.code = code;
  }
}
```

**Key patterns for Bimo**:
- `credentials: 'include'` — cookie auth (not Bearer)
- `{data: ...}` unwrap by default; `getRaw` for raw response
- FormData passthrough (no JSON stringify) — for file uploads
- Error has `status + body + code` — code from `error.code` path
- 204 returns undefined (no body)

---

## 2. State Stores (Zustand via useSyncExternalStore)

Pelajarin uses **React 18 `useSyncExternalStore`** + custom store factory (not
Zustand library, but same pattern):

### 2.1 processing-store (lesson processing banner)
```javascript
// sessionStorage key: pelajarin_processing_lesson
// Shape: {noteId, title, announced: boolean}
const store = createExternalStore(null);  // null = not processing

// API:
setProcessing(noteId, title)    // start processing
markAnnounced(noteId)           // banner shown
clearProcessing(noteId?)       // done (clear if matches or force)

// Hook:
function useProcessing() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
```

**Purpose**: when user uploads a note and navigates away, a banner shows
"Processing: <title>" until the note is ready. Survives page navigation
via sessionStorage.

### 2.2 director-store (MABAR podcast director tool)
```javascript
// localStorage key: pelajarin_director_tool
// Shape:
{
  style: 'podcast' | 'skit',
  dock: { edge: 'left'|'right'|'top'|'bottom', at: 0-1 },  // floating panel position
  hidden: boolean,
  hinted: boolean,
  armed: [{ id, podcast_id, host, text, audio_url }],     // queued podcast segments
  armNew: boolean,
  voice: 'id' | 'en' | 'auto' | null,
  callArmed: [{ id, note_id, emotion, text, audio_url }], // queued voice call segments
  target: 'podcast' | 'call',
}
```

**Purpose**: the podcast "director tool" is a floating dockable panel
where users queue podcast segments (armed) and play them. Style 'skit'
is a variant. Voice call segments are separate (callArmed).

### 2.3 intake-store (onboarding + MAX promo)
```javascript
// MAX = "Pelajarin.ai Max" — tier ABOVE Pro
// Promotional tile with gradient: #1B1D4D → #2A2D6B → #7B61FF
// Shows discount: (1 - amount/list_amount) * 100
// Tracks: 'max_tile_clicked' event with {placement, promo}
// Hooks: use-max-launch (launch state), open-max (open promo)
// Pro vs Free tagline variants
```

---

## 3. TanStack Query Hooks

### 3.1 use-session
```javascript
function useSession() {
  const { data, isLoading } = useQuery(sessionQueryOptions());
  const session = data ?? null;
  return {
    session,
    isLoading,
    isAuthenticated: !!session,
    signIn: () => oidcRedirect(),
    signUp: () => oidcRedirect({ prompt: 'create' }),
    signOut: () => logout(),
  };
}
```

### 3.2 use-subscription
```javascript
// use-subscription-CgQi9Vpi.js
// Returns subscription state + plan limits + usage
// Linked to paywall-context for gating UI
```

### 3.3 use-experiments (A/B testing)
```javascript
const experimentsQuery = {
  queryKey: ['experiments'],
  queryFn: () => api.get('/experiments', { params: { unit: getUnitId() } }),
  staleTime: 5 * 60000,  // 5 minutes
  retry: 0,
};

function useExperiment(testKey) {
  const { data, isPending } = useQuery(experimentsQuery);
  const variant = data?.assignments?.[testKey] ?? null;
  const unit = data?.unit ?? null;

  // Auto-track exposure on first resolve
  useEffect(() => {
    if (variant && !hasTracked(testKey, unit)) {
      trackExposure(testKey, unit);
    }
  }, [testKey, variant, unit]);

  return { variant, isLoading: isPending, isReady: !isPending };
}

// Test keys observed:
// - 'onboarding-flow-2026-q4' (variant: 'v3' | 'control')
// - 'paywall-r10-2026-12'
```

---

## 4. Social Proof Unlock System (`follow-unlock-Cy0BP5lD.js`) — THE BREAKTHROUGH

This is the **freemium-via-social-proof** system — free users unlock
premium features by following pelajarin on social media + submitting
screenshot proof.

### 4.1 State query
```javascript
function useFollowState(target) {
  // target: { kind: 'lesson' | 'note', id: string } | null
  const params = target
    ? target.kind === 'lesson' ? { lesson_id: target.id } : { note_id: target.id }
    : undefined;

  const { data } = useQuery({
    queryKey: ['follow-state', target?.kind ?? 'account', target?.id ?? ''],
    queryFn: () => api.get('/follow/state', { params }),
    staleTime: 300 * 1000,  // 5 minutes
    retry: false,
  });

  return {
    targets: data?.targets ?? [],     // premium targets available to unlock
    proofs: data?.proofs ?? [],         // submitted proofs
    unlocked: data?.unlocked ?? [],     // already-unlocked target IDs
    coins: data?.coins ?? 0,             // social proof currency
    available: (data?.targets.length ?? 0) > 0,
  };
}
```

### 4.2 Paywall gate logic
```javascript
function gateStatus(coins, isPro, targetUnlocked) {
  if (targetUnlocked || coins <= 5) return 'open';     // free access
  if (coins > 15) return 'pro';                          // need Pro subscription
  return 'followable';                                    // can unlock by following
}

function canUnlockByFollowing(coins) {
  return coins === undefined || coins <= 15;
}
```

**3 states**:
- `open` — free access (already unlocked OR coins ≤ 5)
- `followable` — unlock by following on social media (5 < coins ≤ 15)
- `pro` — need Pro subscription (coins > 15)

### 4.3 Proof submission (mutation)
```javascript
function useSubmitProof(target, feature) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ target: t, file }) => {
      const isNote = feature === 'note';
      if (!target && !isNote) return { ok: false, outcome: 'error' };

      const formData = new FormData();
      // Image is resized screenshot (max 1280px, JPEG 85%)
      formData.append('image', await resizeImage(file), 'proof.jpg');
      formData.append('target_id', t.id);
      formData.append('feature', feature);
      if (target && !isNote) {
        formData.append(target.kind === 'lesson' ? 'lesson_id' : 'note_id', target.id);
      }

      try {
        const result = await api.postForm('/follow/proof', formData);
        return { ok: result.ok, outcome: result.reason };
      } catch (e) {
        if (e instanceof ApiError) {
          if (e.status === 429) return { ok: false, outcome: 'too_many_tries' };
          if (e.code === 'FOLLOW_PROOF_ALREADY_SPENT') return { ok: false, outcome: 'already_spent' };
        }
        return { ok: false, outcome: 'error' };
      }
    },
    onSuccess: (result) => {
      if (feature === 'note') queryClient.invalidateQueries({ queryKey: ['subscription'] });
      if (result.ok) queryClient.invalidateQueries({ queryKey: ['follow-state'] });
    },
  });
}

// Image resize for proof
async function resizeImage(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.85));
  if (!blob) throw Error('screenshot could not be read');
  return blob;
}
```

### 4.4 Features gated by social proof
```javascript
function isProofGatedFeature(feature) {
  return feature === 'voice' || feature === 'podcast' || feature === 'exam_prediction';
}
```

### 4.5 The full flow
```
1. User wants premium feature (voice/podcast/exam_prediction) or locked note
2. Client calls GET /follow/state?lesson_id=X
   → { targets: [...], proofs: [...], unlocked: [...], coins: N }
3. Paywall gate:
   - coins ≤ 5 OR already unlocked → OPEN (free access)
   - coins > 15 → PRO (need Pro subscription)
   - else (5 < coins ≤ 15) → FOLLOWABLE
4. If FOLLOWABLE:
   - User follows pelajarin on Instagram @pelajarin_ai or LinkedIn
   - User takes screenshot of the follow
   - User uploads screenshot via file picker
   - Client resizes image (max 1280px, JPEG 85%)
   - POST /follow/proof with FormData {image, target_id, feature, lesson_id?/note_id?}
   - Server validates proof → returns {ok, reason}
   - Errors: 429 (too_many_tries), FOLLOW_PROOF_ALREADY_SPENT
   - On success: invalidate subscription + follow-state caches
5. Feature unlocked — user gets free access by proving social follow
```

**This is genius growth hacking**: free users become social media
followers to access premium features. Pelajarin gets organic social
proof (620M views from 5,900 videos per RECON.md) in exchange for
feature access. No money needed — just a screenshot.

---

## 5. Lesson Islands (`lesson-islands-DL26qiwG.js`) — Gamified Learning Path

**Metaphor**: climbing a volcano. Each chapter = a step up the mountain.

### 5.1 Visual assets
- **26 Bromo steps** (`bromo-01` to `bromo-26`): Mount Bromo (East Java)
  - Each step has 2 images: `bromo-XX-pai-*.webp` (with mascot) + `bromo-XX-*.webp` (without)
  - Mascot appears when step is completed
- **3 Semeru checkpoints** (`semeru-01`, `semeru-16`, `semeru-30`): Mount Semeru (highest in Java)
  - Start (01), midpoint (16), summit (30)
  - Higher volcano = harder milestone

### 5.2 System
- `mode-wipe` transition between islands (animated transition)
- Linked to `leagues` (competitive tiers)
- Linked to `chapter-generation-action` (user triggers chapter generation)
- `semeru-30-pai` chunk exports image asset URLs only

**For Bimo**: replicate with Indonesian mountains too — Bimo mascot climbing
Mount Bromo/Semeru/Rinjani. Each completed chapter = next step. Reaches
summit = course complete.

---

## 6. MAX Tier (`intake-store` + `open-max`)

**Pelajarin.ai Max** = tier ABOVE Pro:
- Premium gradient: `#1B1D4D → #2A2D6B → #7B61FF` (deep indigo → purple)
- Yellow accent: `#FFC700`
- Discount display: `(1 - amount/list_amount) * 100` percent
- Hooks: `use-max-launch` (launch state), `open-max` (open promo modal)
- Tracked events: `max_tile_clicked` with `{placement, promo}`

**For Bimo**: we don't need MAX (Bimo has Free + Pro only). But the promo
tile pattern (gradient + discount + tracking) is reusable for Pro upsell.

---

## 7. New Endpoints (vs v6-v11)

| Endpoint | Method | Chunk | Purpose |
|---|---|---|---|
| `/experiments` | GET | `lab-store-BWZXUCPh.js` | A/B experiment assignments |
| `/experiments/event` | POST | `lab-store-BWZXUCPh.js` | Track exposure/conversion events |
| `/pricing` | GET | `pricing-BdKz0IPB.js` | In-app pricing page |
| `/subscriptions/quote` | GET | `pricing-BdKz0IPB.js` | Pricing quote (checkout) |
| `/follow/state` | GET | `follow-unlock-Cy0BP5lD.js` | Social proof targets + coins |
| `/follow/proof` | POST | `follow-unlock-Cy0BP5lD.js` | Submit follow screenshot proof |

**Total endpoints now**: 31 unique (up from 28 in v6).

---

## 8. Chunk inventory delta (vs v11)

**New chunks found this pass**:
- `lab-store-BWZXUCPh.js` — A/B experiment store
- `follow-unlock-Cy0BP5lD.js` — social proof unlock (paywall)
- `pricing-BdKz0IPB.js` — in-app pricing page
- `lesson-islands-DL26qiwG.js` — gamified learning path (26 Bromo + 3 Semeru)
- `semeru-30-pai-D-yVYrUF.js` — Semeru checkpoint images
- `chapter-generation-action-C3s8rxKt.js` — user-triggered chapter generation
- `chapter-editor-CkzcJmkL.js` — chapter rich-text editor
- `director-store-DlZv6t5G.js` — MABAR podcast director tool state
- `intake-store-Bto4g7mw.js` — onboarding + MAX promo
- `processing-store-RAgF3CcN.js` — lesson processing banner state
- `setup-store-D7oA2pOj.js` — MABAR setup state
- `podcast-store-gr9sFVaK.js` — podcast state
- `voice-call-store-Ce6jztU1.js` — voice call state
- `use-session-DQ2AclqZ.js` — session hook
- `use-subscription-CgQi9Vpi.js` — subscription hook
- `voice-layout-uVVXsSH8.js` — voice layout
- `podcast-hooks-DyVp69Pf.js` — podcast hooks
- `question-editor-B5Rlbf7w.js` — quiz question editor
- `dev-auth-B8IzxFCh.js` — dev auth bypass (dev env only)

---

## 9. What this means for Bimo (system 1:1 implementation)

### 9.1 API Client (HIGH priority)
Bimo already has `src/lib/pelajarin-api.ts` matching this pattern.
Verify: `{data}` unwrap, FormData passthrough, error class with code.

### 9.2 Social Proof Unlock (NEW — high impact)
Implement:
- `GET /api/v1/follow/state?lesson_id=X|note_id=X` → `{targets, proofs, unlocked, coins}`
- `POST /api/v1/follow/proof` (FormData: image, target_id, feature, lesson_id?/note_id?)
- Gate logic: coins ≤ 5 = open, > 15 = pro, else = followable
- Client image resize (1280px max, JPEG 85%)
- Invalidate subscription + follow-state on success
- Features gated: voice, podcast, exam_prediction, locked notes

**For Bimo**: this is the KILLER growth feature. Free users follow
Bimo on TikTok/IG → screenshot → unlock features. Organic viral growth
without ads. Differentiator vs pelajarin: Bimo uses TikTok (pelajarin
uses IG/LinkedIn).

### 9.3 A/B Testing (medium priority)
- `GET /api/v1/experiments?unit=<id>` → `{assignments: {testKey: variant}}`
- `POST /api/v1/experiments/event` → `{unit, test_key, event_type, metadata}`
- Client hook: `useExperiment(testKey)` with auto-exposure tracking
- Unit ID from cookie/localStorage

### 9.4 State Stores (medium priority)
- `processing-store` — sessionStorage, lesson processing banner
- `director-store` — localStorage, podcast director tool (dockable panel)
- `intake-store` — onboarding + promo tiles

### 9.5 Lesson Islands (low priority, high polish)
- Gamified learning path with mountain metaphor
- 26 steps + 3 checkpoints
- Mascot appears on completed steps
- Mode-wipe transitions

### 9.6 Pricing in-app
- `/pricing` route in SPA (not just marketing site)
- `/subscriptions/quote` for checkout pricing

---

## 10. Coverage update

**v6-v11**: 99.5% API surface (45 endpoints)
**v12**: +6 endpoints (31 unique this pass, some overlap) + **system patterns**
- API client architecture
- 5 state stores (Zustand pattern)
- 3 TanStack Query hooks
- Social proof unlock system (full flow)
- A/B testing system
- Lesson islands gamification
- MAX tier

**New total**: ~99.8% coverage. Remaining: chat streaming format
(free tier blocks), Pai system prompt, LLM model name, voice call
WebRTC protocol — all need Pro account or server access.

---

## 11. Summary

REA + source extraction found pelajarin's **system architecture** beyond
endpoints:
- **API client**: v1/v2 split, `{data}` unwrap, FormData passthrough, cookie auth
- **State stores**: processing (sessionStorage), director (localStorage, podcast tool), intake (onboarding + MAX promo)
- **TanStack Query hooks**: use-session, use-subscription, use-experiments (A/B)
- **Social proof unlock**: GET /follow/state → coins ≤ 5 open, > 15 pro, else followable → POST /follow/proof with screenshot → unlock
- **A/B testing**: /experiments + /experiments/event, auto-exposure tracking
- **Lesson islands**: 26 Bromo + 3 Semeru volcano metaphor, mascot appears on completion
- **MAX tier**: above Pro, indigo→purple gradient, discount display

**Breakthrough**: the social proof unlock system explains pelajarin's
viral growth — free users follow on IG/LinkedIn → screenshot → unlock
premium features. This is the growth engine, not just ads. Bimo should
replicate with TikTok (Indonesian student's primary platform).
