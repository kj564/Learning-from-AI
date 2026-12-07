/**
 * API: /api/v1/chat/completions — chat with Bimo (the study AI).
 *
 * Per pelajarin E-AUTH-008: POST { note_id, session_id, message, chapter_ids? }
 * where session_id is UUID. Sessions must exist — BUT we improve on pelajarin:
 * auto-create the session if it doesn't exist (simpler UX, pelajarin
 * requires a separate session-creation step we couldn't find).
 *
 * RAG (per pelajarin deep-RE §4/§8, gap #1): context is retrieved, not
 * pasted whole. `chapter_ids` scopes retrieval to a SUBSET of chapters —
 * it is only sent when the user picked some (not all) chapters; when the
 * field is absent, the whole note is the corpus. Sources are chunked
 * (~1000 chars, ~200 overlap) and ranked with BM25 (see src/lib/retrieval.ts),
 * top-5 chunks become the context. The chunks actually used (+ scores) are
 * stored in the assistant message's `sourcesJson` for audit — they are NOT
 * rendered as citations in the client (pelajarin shows no citations in chat
 * either; the system prompt's "Berdasarkan materi [halaman X]..." wording is
 * kept as-is from the existing repo behaviour).
 *
 * Stream format (per pelajarin deep-RE §4.1, gap #2): plain
 * `data: {"content": "..."}` delta lines + terminator `data: [DONE]`,
 * no named `event:` lines, no heartbeat. Errors mid-stream are
 * `data: {"error": "..."}`.
 *
 * Free tier: 50 chats/month (vs pelajarin 0 — chat_blocked=true on free).
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, error, validationError, notFound, getUsage, incrementUsage } from '@/lib/learning';
import { db } from '@/lib/db';
import ZAI from 'z-ai-web-dev-sdk';
import {
  buildChunks,
  retrieveRelevant,
  formatRetrievedContext,
  auditEntries,
  DEFAULT_TOP_K,
  DEFAULT_MAX_CHARS,
  type RetrievalSource,
} from '@/lib/retrieval';

const BIMO_SYSTEM_PROMPT = `Kamu adalah Bimo, teman belajar AI untuk siswa dan mahasiswa Indonesia. Gaya bicara kamu kasual, ramah, pakai bahasa Indonesia sehari-hari. Kamu menjelaskan step by step sampai user paham, bukan sekadar kasih jawaban. Kalau user bingung, kamu tanya balik untuk tau di mana yang bingung. Kamu selalu merujuk ke materi yang user upload kalau ada, dengan format "Berdasarkan materi [halaman X]...". Kalau user minta bantuan soal, kamu kasih petunjuk dulu, bukan jawaban langsung — biar user mikir. Tapi kalau user stuck, kamu jelasin jawabannya pelan-pelan. Kamu gak pernah meremehkan user. Gak pernah bilang "itu kan gampang". Selalu supportive.`;

export async function POST(req: NextRequest) {
  const user = await ensureDevUser(req);
  const body = await req.json().catch(() => ({}));
  const { note_id, session_id, message, chapter_ids } = body as any;

  // Validate (per pelajarin 422 pattern)
  const errors: any[] = [];
  if (!note_id) errors.push({ field: 'body.note_id', message: 'Required', type: 'invalid_type' });
  if (!session_id) errors.push({ field: 'body.session_id', message: 'Required', type: 'invalid_type' });
  if (!message) errors.push({ field: 'body.message', message: 'Required', type: 'invalid_type' });
  if (chapter_ids !== undefined && chapter_ids !== null) {
    if (!Array.isArray(chapter_ids)) {
      errors.push({ field: 'body.chapter_ids', message: 'Expected array, received ' + typeof chapter_ids, type: 'invalid_type' });
    } else {
      chapter_ids.forEach((id: any, i: number) => {
        if (typeof id !== 'string') errors.push({ field: `body.chapter_ids.${i}`, message: 'Expected string', type: 'invalid_type' });
      });
    }
  }
  if (errors.length > 0) return setDevUserCookie(validationError(errors), user.id);

  // Check note exists + belongs to user
  const note = await db.studyNote.findUnique({ where: { id: note_id } });
  if (!note || note.userId !== user.id) return setDevUserCookie(notFound('Note not found'), user.id);

  // Check chat usage limit
  const usage = await getUsage(user.id);
  if (usage && !usage.canSendChat) {
    return setDevUserCookie(error('LIMIT_EXCEEDED', 'Chat limit reached for this period. Upgrade to Pro for unlimited chat.', 402), user.id);
  }

  // Auto-create session if it doesn't exist (IMPROVEMENT over pelajarin)
  let session = await db.chatSession.findUnique({ where: { id: session_id } });
  if (!session) {
    session = await db.chatSession.create({
      data: { id: session_id, noteId: note_id },
    });
  } else if (session.noteId !== note_id) {
    return setDevUserCookie(error('INVALID_SESSION', 'Chat session does not belong to this note', 400), user.id);
  }

  // Save user message
  await db.chatMessage.create({
    data: { sessionId: session_id, role: 'user', content: message },
  });

  // Increment chat usage
  await incrementUsage(user.id, 'chatsUsed');

  // RAG: build the retrieval corpus, scoped by chapter_ids when given.
  // - chapter_ids non-empty → ONLY those chapters (of this note) are the corpus.
  // - chapter_ids absent/empty → all chapters of the note.
  // - note has no chapters at all → fall back to note content + doc texts.
  const chapters = await db.chapter.findMany({
    where: { noteId: note_id },
    orderBy: { order: 'asc' },
  });

  let sources: RetrievalSource[];
  if (Array.isArray(chapter_ids) && chapter_ids.length > 0) {
    const selected = chapters.filter((c: any) => chapter_ids.includes(c.id));
    if (selected.length === 0 && chapters.length > 0) {
      return setDevUserCookie(validationError([
        { field: 'body.chapter_ids', message: 'No chapters found for this note', type: 'invalid_value' },
      ]), user.id);
    }
    sources = selected.map((c: any) => ({
      id: `chapter:${c.id}`,
      label: `Bab: ${c.title}`,
      kind: 'chapter' as const,
      text: c.content || '',
      chapterId: c.id,
      chapterTitle: c.title,
    }));
  } else if (chapters.length > 0) {
    sources = chapters.map((c: any) => ({
      id: `chapter:${c.id}`,
      label: `Bab: ${c.title}`,
      kind: 'chapter' as const,
      text: c.content || '',
      chapterId: c.id,
      chapterTitle: c.title,
    }));
  } else {
    const fileIds: string[] = JSON.parse(note.fileIdsJson || '[]');
    const docs = fileIds.length > 0 ? await db.studyDocument.findMany({ where: { id: { in: fileIds } } }) : [];
    sources = [
      { id: `note:${note.id}`, label: `Catatan: ${note.title}`, kind: 'note' as const, text: note.content || '' },
      ...docs.map((d: any) => ({
        id: `doc:${d.id}`,
        label: `Dokumen: ${d.filename}`,
        kind: 'document' as const,
        text: d.extractedText || d.transcriptText || '',
        docId: d.id,
      })),
    ];
  }

  // Chunk + BM25 retrieval (replaces the old join-everything + slice(0, 8000)).
  const corpus = buildChunks(sources.filter((s) => s.text.trim().length > 0));
  const retrieval = retrieveRelevant(message, corpus, { topK: DEFAULT_TOP_K, maxChars: DEFAULT_MAX_CHARS });
  const ragContext = formatRetrievedContext(retrieval.chunks);

  // Fetch chat history (last 20 messages for context)
  const history = await db.chatMessage.findMany({
    where: { sessionId: session_id },
    orderBy: { createdAt: 'asc' },
    take: 20,
  });
  const historyMessages = history.map((m: any) => ({ role: m.role, content: m.content }));

  // Build the full prompt
  const systemPrompt = ragContext.length > 0
    ? `${BIMO_SYSTEM_PROMPT}\n\nKamu sedang diskusi materi berikut (yang user upload):\n\n${ragContext}`
    : BIMO_SYSTEM_PROMPT;

  const messages = [
    { role: 'system', content: systemPrompt },
    ...historyMessages,
    { role: 'user', content: message },
  ];

  // Stream via ZAI SDK — pelajarin-compatible wire format:
  // `data: {"content": "..."}` deltas + `data: [DONE]`, no event names, no heartbeat.
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const emitData = (data: string) => {
        controller.enqueue(encoder.encode(`data: ${data}\n\n`));
      };

      try {
        const zai = await ZAI.create();
        const response: any = await zai.chat.completions.create({
          messages,
          stream: true,
          model: 'glm-4-flash',  // fast + cheap for chat
        });

        let fullText = '';
        if (response && typeof response[Symbol.asyncIterator] === 'function') {
          for await (const chunk of response) {
            let text: string = '';
            if (chunk instanceof Uint8Array) {
              text = new TextDecoder().decode(chunk);
            } else if (typeof chunk === 'string') {
              text = chunk;
            } else {
              text = chunk?.choices?.[0]?.delta?.content || chunk?.choices?.[0]?.message?.content || '';
            }

            // Parse SSE lines from the upstream (ZAI) stream
            for (const line of text.split('\n')) {
              if (!line.startsWith('data:')) continue;
              const data = line.slice(5).trim();
              if (data === '[DONE]' || !data) continue;
              try {
                const parsed = JSON.parse(data);
                const delta = parsed?.choices?.[0]?.delta?.content || '';
                if (delta) {
                  fullText += delta;
                  emitData(JSON.stringify({ content: delta }));
                }
              } catch {}
            }
          }
        } else {
          fullText = response?.choices?.[0]?.message?.content || '';
          if (fullText) emitData(JSON.stringify({ content: fullText }));
        }

        // Save assistant message, with the retrieval audit trail
        // (which chunks + scores were used as context).
        await db.chatMessage.create({
          data: {
            sessionId: session_id,
            role: 'assistant',
            content: fullText,
            sourcesJson: JSON.stringify(auditEntries(retrieval.chunks)),
          },
        });

        emitData('[DONE]');
      } catch (e: any) {
        emitData(JSON.stringify({ error: e.message || String(e) }));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
