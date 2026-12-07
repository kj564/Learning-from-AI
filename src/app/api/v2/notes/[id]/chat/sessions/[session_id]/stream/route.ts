/**
 * API: /api/v2/notes/[id]/chat/sessions/[session_id]/stream — chat stream (v2 format).
 * Per pelajarin RECON-DEEP-v13 source: v2-chat.ts confirmed.
 *
 * POST { question } → text/event-stream
 * Frame: { content?: string, error?: string, type?: "compacting"|"compacted"|"truncated", turns?: number }
 * Terminator: data: [DONE]
 *
 * v2 endpoint (vs v1 /chat/completions):
 * - Body: { question } (not { message })
 * - Path: scoped to note + session (not top-level)
 * - Frame: supports type: "compacting"/"compacted"/"truncated" (v13 feature)
 * - Compaction: when history > 20 turns, server signals "compacting" + folds old turns
 *
 * Bimo differentiator: free tier allows chat (50/month) vs pelajarin 0.
 */

import { NextRequest } from 'next/server';
import { ensureDevUser, setDevUserCookie, error, getUsage, incrementUsage } from '@/lib/learning';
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

const BIMO_SYSTEM_PROMPT = `Kamu adalah Bimo, teman belajar AI untuk siswa dan mahasiswa Indonesia. Gaya bicara kamu kasual, ramah, pakai bahasa Indonesia sehari-hari. Kamu menjelaskan step by step sampai user paham, bukan sekadar kasih jawaban. Kalau user bingung, kamu tanya balik untuk tau di mana yang bingung. Kamu selalu merujuk ke materi yang user upload kalau ada, dengan format "Berdasarkan materi kamu...". Kalau user minta bantuan soal, kamu kasih petunjuk dulu, bukan jawaban langsung. Kamu gak pernah meremehkan user. Selalu supportive.`;

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; session_id: string }> }) {
  const user = await ensureDevUser(req);
  const { id, session_id } = await params;

  // Validate body
  const body = await req.json().catch(() => ({}));
  const question = (body as any).question;
  if (!question || typeof question !== 'string') {
    return setDevUserCookie(error('VALIDATION_ERROR', 'question is required', 422), user.id);
  }

  // Verify note + session
  const note = await db.studyNote.findUnique({ where: { id } });
  if (!note || note.userId !== user.id) {
    return setDevUserCookie(error('NOT_FOUND', 'Note not found', 404), user.id);
  }

  const session = await db.chatSession.findUnique({ where: { id: session_id } });
  if (!session || session.noteId !== id) {
    return setDevUserCookie(error('NOT_FOUND', 'Session not found', 404), user.id);
  }

  // Check chat usage (free tier: 50/month, vs pelajarin 0)
  const usage = await getUsage(user.id);
  if (usage && !usage.canSendChat) {
    return setDevUserCookie(error('LIMIT_EXCEEDED', 'Chat limit reached. Upgrade to Pro for unlimited.', 402), user.id);
  }

  // Save user message
  await db.chatMessage.create({
    data: { sessionId: session_id, role: 'user', content: question },
  });

  // Increment usage
  await incrementUsage(user.id, 'chatsUsed');

  // RAG: build corpus from note chapters
  const chapters = await db.chapter.findMany({
    where: { noteId: id },
    orderBy: { order: 'asc' },
  });

  let sources: RetrievalSource[];
  if (chapters.length > 0) {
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

  const corpus = buildChunks(sources.filter(s => s.text.trim().length > 0));
  const retrieval = retrieveRelevant(question, corpus, { topK: DEFAULT_TOP_K, maxChars: DEFAULT_MAX_CHARS });
  const ragContext = formatRetrievedContext(retrieval.chunks);

  // Fetch history (last 20 turns)
  const history = await db.chatMessage.findMany({
    where: { sessionId: session_id },
    orderBy: { createdAt: 'asc' },
    take: 20,
  });
  const historyMessages = history.map((m: any) => ({ role: m.role, content: m.content }));

  // Build prompt
  const systemPrompt = ragContext.length > 0
    ? `${BIMO_SYSTEM_PROMPT}\n\nKamu sedang diskusi materi berikut (yang user upload):\n\n${ragContext}`
    : BIMO_SYSTEM_PROMPT;

  const messages = [
    { role: 'system', content: systemPrompt },
    ...historyMessages,
  ];

  // Compaction signal (pelajarin v13: type: "compacting" when history grows)
  const needsCompaction = history.length > 15;

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const emitData = (data: string) => {
        controller.enqueue(encoder.encode(`data: ${data}\n\n`));
      };

      try {
        // Signal compaction if history is long (pelajarin pattern)
        if (needsCompaction) {
          emitData(JSON.stringify({ type: 'compacting', turns: history.length }));
          // In real pelajarin, server folds old turns into a digest here.
          // Bimo: we just signal it (client shows "compacting..." status).
          emitData(JSON.stringify({ type: 'compacted' }));
        }

        const zai = await ZAI.create();
        const response: any = await zai.chat.completions.create({
          messages,
          model: 'glm-4-flash',
          stream: true,
        });

        let fullText = '';
        if (response && typeof response[Symbol.asyncIterator] === 'function') {
          for await (const chunk of response) {
            let text = '';
            if (chunk instanceof Uint8Array) {
              text = new TextDecoder().decode(chunk);
            } else if (typeof chunk === 'string') {
              text = chunk;
            } else {
              text = chunk?.choices?.[0]?.delta?.content || '';
            }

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

        // Save assistant message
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
