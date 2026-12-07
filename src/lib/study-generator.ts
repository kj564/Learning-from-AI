/**
 * Study material generation — LLM calls for notes, flashcards, quiz.
 *
 * Uses z-ai-web-dev-sdk (GLM models) with structured output prompts.
 * Each function takes extracted text + returns structured JSON.
 *
 * Generation is async: caller creates a StudyJob, calls these functions,
 * updates the job progress via SSE, and writes results to the DB.
 */

import ZAI from 'z-ai-web-dev-sdk';
import { truncateForLLM } from '@/lib/document-processing';

// ============================================================
// Notes generation — chapters from extracted text
// ============================================================

export interface GeneratedChapter {
  title: string;
  content: string;
  keyTerms: { term: string; definition: string }[];
}

export async function generateNotes(extractedText: string, noteTitle: string): Promise<{ chapters: GeneratedChapter[]; content: string }> {
  const zai = await ZAI.create();
  const text = truncateForLLM(extractedText, 30000);

  const prompt = `Anda adalah Bimo, AI tutor untuk siswa Indonesia. Berikut adalah materi yang diupload user berjudul "${noteTitle}".

Materi:
${text}

Tugas: Buat catatan belajar yang terstruktur dalam bahasa Indonesia. Bagus materi menjadi beberapa bab (chapter). Setiap bab punya:
1. Judul bab yang jelas
2. Ringkasan isi bab (dalam format markdown, 200-400 kata per bab)
3. Istilah penting (key terms) dengan definisinya

Output dalam format JSON persis seperti ini:
{
  "chapters": [
    {
      "title": "Judul Bab 1",
      "content": "Isi bab dalam markdown...",
      "keyTerms": [
        {"term": "Istilah", "definition": "Definisi singkat"}
      ]
    }
  ]
}

Jangan tambahkan teks di luar JSON. Output JSON saja.`;

  const response = await zai.chat.completions.create({
    model: 'glm-4-flash',
    messages: [{ role: 'user', content: prompt }],
  });

  const rawContent = response?.choices?.[0]?.message?.content || '';
  return parseJSONResponse(rawContent, { chapters: [], content: rawContent });
}

// ============================================================
// Notes generation from a text prompt (no uploaded file needed)
// ============================================================

/**
 * Generate a full note (chapters + content) from a short user prompt like
 * "Fotosintesis" or "Sejarah Indonesia kemerdekaan". This powers the
 * `POST /api/v1/notes/generate` endpoint that pelajarin exposes — the
 * "What would you like to learn?" textarea fires this instead of creating
 * an empty placeholder note.
 *
 * The LLM acts as a subject-matter expert and writes the teaching material
 * itself (chapters + key terms), in the same JSON shape as generateNotes
 * so the downstream pipeline is identical.
 */
export async function generateNotesFromPrompt(prompt: string, noteTitle: string): Promise<{ chapters: GeneratedChapter[]; content: string }> {
  const zai = await ZAI.create();
  const cleanPrompt = prompt.trim().slice(0, 500);

  const systemPrompt = `Anda adalah Bimo, AI tutor untuk siswa Indonesia. User minta materi belajar tentang: "${noteTitle}".

Prompt user: "${cleanPrompt}"

Tugas: Buat catatan belajar yang lengkap dan terstruktur dalam bahasa Indonesia tentang topik tersebut. Seolah-olah Anda adalah guru yang menjelaskan topik ini dari awal untuk siswa. Bagi materi menjadi 3-5 bab. Setiap bab punya:
1. Judul bab yang jelas
2. Isi bab dalam format markdown (200-400 kata per bab) — jelaskan konsep, beri contoh, pakai analogi yang relate ke kehidupan siswa Indonesia
3. Istilah penting (key terms) dengan definisinya

Pastikan materi akurat, lengkap, dan sesuai kurikulum. Output JSON persis:
{
  "chapters": [
    {
      "title": "Judul Bab 1",
      "content": "Isi bab dalam markdown...",
      "keyTerms": [
        {"term": "Istilah", "definition": "Definisi singkat"}
      ]
    }
  ]
}

JSON saja, tanpa teks lain.`;

  const response = await zai.chat.completions.create({
    model: 'glm-4-flash',
    messages: [{ role: 'user', content: systemPrompt }],
  });

  const rawContent = response?.choices?.[0]?.message?.content || '';
  return parseJSONResponse(rawContent, { chapters: [], content: rawContent });
}

// ============================================================
// Single-chapter generation — rewrite one chapter from note source text.
// Powers POST /api/v1/chapters/[id]/generate.
// ============================================================

export async function generateChapterContent(
  noteTitle: string,
  chapterTitle: string,
  sourceText: string,
): Promise<string> {
  const zai = await ZAI.create();
  const text = truncateForLLM(sourceText, 20000);

  const prompt = `Anda adalah Bimo, AI tutor untuk siswa Indonesia. Berikut adalah materi dari catatan berjudul "${noteTitle}".

Materi:
${text}

Tugas: Tulis ulang isi untuk bab berjudul "${chapterTitle}" dalam bahasa Indonesia, berdasarkan materi di atas saja. Format markdown, 200-400 kata. Jelaskan konsep dengan jelas, beri contoh bila relevan.

Output dalam format JSON persis seperti ini:
{
  "content": "Isi bab dalam markdown..."
}

Jangan tambahkan teks di luar JSON. Output JSON saja.`;

  const response = await zai.chat.completions.create({
    model: 'glm-4-flash',
    messages: [{ role: 'user', content: prompt }],
  });

  const rawContent = response?.choices?.[0]?.message?.content || '';
  const parsed = parseJSONResponse(rawContent, { content: '' });
  return typeof parsed.content === 'string' ? parsed.content : '';
}

// ============================================================
// Flashcard generation — Q/A pairs from text
// ============================================================

export interface GeneratedFlashcard {
  front: string;
  back: string;
}

export async function generateFlashcards(extractedText: string, count: number = 10): Promise<GeneratedFlashcard[]> {
  const zai = await ZAI.create();
  const text = truncateForLLM(extractedText, 20000);

  const prompt = `Anda adalah Bimo, AI tutor. Dari materi berikut, buat ${count} flashcard untuk belajar.

Materi:
${text}

Setiap flashcard punya:
- front: pertanyaan singkat (maks 100 kata)
- back: jawaban yang jelas dan lengkap (maks 200 kata)

Output JSON:
{"flashcards": [{"front": "pertanyaan", "back": "jawaban"}]}

JSON saja, tanpa teks lain.`;

  const response = await zai.chat.completions.create({
    model: 'glm-4-flash',
    messages: [{ role: 'user', content: prompt }],
  });

  const rawContent = response?.choices?.[0]?.message?.content || '';
  const parsed = parseJSONResponse(rawContent, { flashcards: [] });
  return parsed.flashcards || [];
}

// ============================================================
// Quiz generation — MC questions from text
// ============================================================

export interface GeneratedQuestion {
  type: 'mc' | 'sa';
  question: string;
  options?: string[];
  answer: string;
  /** Short-answer only: expected keywords for automatic grading. */
  keywords?: string[];
  explanation: string;
  hint: string;
  difficulty: 'easy' | 'medium' | 'hard';
  xp: number;
}

export interface GenerateQuizOptions {
  /** Number of multiple-choice questions (default: count). */
  mcCount?: number;
  /** Number of short-answer questions (default: 0 — MC-only, as before). */
  saCount?: number;
}

/**
 * Generate quiz questions from text.
 *
 * Default (no options): same behaviour as before — `count` MC questions.
 * Pass `{ saCount }` to mix in short-answer questions; `mcCount` overrides
 * how many of the `count` slots are MC. The total returned is
 * mcCount + saCount (or `count` MC when no options are given).
 */
export async function generateQuiz(
  extractedText: string,
  count: number = 5,
  options: GenerateQuizOptions = {},
): Promise<GeneratedQuestion[]> {
  const saCount = Math.max(0, options.saCount ?? 0);
  const mcCount = Math.max(0, options.mcCount ?? (saCount > 0 ? Math.max(0, count - saCount) : count));

  const questions: GeneratedQuestion[] = [];
  if (mcCount > 0) questions.push(...(await generateMultipleChoiceQuestions(extractedText, mcCount)));
  if (saCount > 0) questions.push(...(await generateShortAnswerQuestions(extractedText, saCount)));
  return questions;
}

async function generateMultipleChoiceQuestions(extractedText: string, count: number): Promise<GeneratedQuestion[]> {
  const zai = await ZAI.create();
  const text = truncateForLLM(extractedText, 20000);

  const prompt = `Anda adalah Bimo, AI tutor. Dari materi berikut, buat ${count} soal kuis pilihan ganda.

Materi:
${text}

Setiap soal punya:
- type: "mc" (pilihan ganda)
- question: pertanyaan yang jelas
- options: 4 pilihan jawaban (array string, teks lengkap BUKAN huruf A/B/C/D)
- answer: TEKS JAWABAN YANG BENAR — harus SALAH SATU STRING di options, persis sama. BUKAN huruf.
- explanation: penjelasan kenapa jawaban itu benar (1-2 kalimat)
- hint: petunjuk singkat untuk membantu siswa (tanpa memberikan jawaban langsung)
- difficulty: "easy" | "medium" | "hard"
- xp: 10 (default)

Output JSON:
{"questions": [
  {"type":"mc","question":"Proses fotosintesis terutama terjadi di organel?","options":["Mitokondria","Kloroplas","Nukleus","Vakuola"],"answer":"Kloroplas","explanation":"...","hint":"...","difficulty":"easy","xp":10}
]}

JSON saja, tanpa teks lain.`;

  const response = await zai.chat.completions.create({
    model: 'glm-4-flash',
    messages: [{ role: 'user', content: prompt }],
  });

  const rawContent = response?.choices?.[0]?.message?.content || '';
  const parsed = parseJSONResponse(rawContent, { questions: [] });
  const questions: GeneratedQuestion[] = parsed.questions || [];
  // Normalize answers: the LLM sometimes returns a letter ("B") instead of the
  // option text even when asked. Map letters → option text, and if the answer
  // text is missing from options, replace the closest-matching option so the
  // quiz is always answerable.
  for (const q of questions) {
    if (q.options && q.options.length > 0) {
      if (/^[A-Da-d]$/.test(q.answer || '')) {
        const idx = q.answer.toUpperCase().charCodeAt(0) - 65;
        if (idx >= 0 && idx < q.options.length) q.answer = q.options[idx];
      }
      if (q.answer && !q.options.some(o => o.trim().toLowerCase() === q.answer.trim().toLowerCase())) {
        q.options[q.options.length - 1] = q.answer;
      }
    }
  }
  return questions;
}

// ============================================================
// Short-answer questions — same LLM call pattern as MC, but the
// student types a free-text answer instead of picking an option.
// Each question carries the expected answer + keywords so the answer
// can be graded automatically (see src/lib/quiz-grading.ts).
// ============================================================

export async function generateShortAnswerQuestions(extractedText: string, count: number = 3): Promise<GeneratedQuestion[]> {
  const zai = await ZAI.create();
  const text = truncateForLLM(extractedText, 20000);

  const prompt = `Anda adalah Bimo, AI tutor. Dari materi berikut, buat ${count} soal jawaban singkat (short answer) — siswa mengetik jawabannya sendiri, BUKAN memilih dari pilihan.

Materi:
${text}

Setiap soal punya:
- type: "sa" (jawaban singkat)
- question: pertanyaan yang jawabannya singkat dan spesifik (satu istilah, satu nama, satu angka, atau satu frasa pendek — bukan esai)
- answer: jawaban yang diharapkan (singkat, maks ~10 kata)
- keywords: array 2-4 kata kunci dari jawaban yang diharapkan, dipakai untuk penilaian otomatis (contoh: jawaban "Kloroplas" → keywords ["kloroplas"]; jawaban "Fotosintesis terjadi di kloroplas" → keywords ["fotosintesis", "kloroplas"])
- explanation: penjelasan kenapa jawaban itu benar (1-2 kalimat)
- hint: petunjuk singkat untuk membantu siswa (tanpa memberikan jawaban langsung)
- difficulty: "easy" | "medium" | "hard"
- xp: 10 (default)

JANGAN sertakan field "options" — soal jawaban singkat tidak punya pilihan.

Output JSON:
{"questions": [
  {"type":"sa","question":"Organel tempat fotosintesis terjadi disebut?","answer":"Kloroplas","keywords":["kloroplas"],"explanation":"...","hint":"...","difficulty":"easy","xp":10}
]}

JSON saja, tanpa teks lain.`;

  const response = await zai.chat.completions.create({
    model: 'glm-4-flash',
    messages: [{ role: 'user', content: prompt }],
  });

  const rawContent = response?.choices?.[0]?.message?.content || '';
  const parsed = parseJSONResponse(rawContent, { questions: [] });
  const questions: GeneratedQuestion[] = parsed.questions || [];
  // Normalize SA questions: force type 'sa', drop any options the LLM added,
  // and make sure keywords is a non-empty string array (fall back to words
  // of the expected answer so grading never has zero keywords).
  for (const q of questions) {
    q.type = 'sa';
    delete q.options;
    const kws = (q.keywords || []).filter((k) => typeof k === 'string' && k.trim().length > 0);
    q.keywords = kws.length > 0
      ? kws
      : (q.answer || '').split(/\s+/).filter((w) => w.length > 2).slice(0, 3);
    if (!q.answer) q.answer = (q.keywords || []).join(' ');
  }
  return questions;
}

// ============================================================
// Mindmap generation — node-edge graph from text
// ============================================================

export interface MindmapNode {
  id: string;
  label: string;
  level: number;
  parentId: string | null;
}
export interface MindmapEdge {
  source: string;
  target: string;
}
export interface GeneratedMindmap {
  nodes: MindmapNode[];
  edges: MindmapEdge[];
}

export async function generateMindmap(extractedText: string, noteTitle: string): Promise<GeneratedMindmap> {
  const zai = await ZAI.create();
  const text = truncateForLLM(extractedText, 15000);

  const prompt = `Dari materi berjudul "${noteTitle}", buat mindmap dalam format JSON.

Materi:
${text}

Mindmap punya:
- nodes: array node dengan {id, label, level (1=root, 2=subtopic, 3=detail), parentId}
- edges: array edge dengan {source, target}

Contoh:
{
  "nodes": [
    {"id":"node-0","label":"${noteTitle}","level":1,"parentId":null},
    {"id":"node-1","label":"Subtopic 1","level":2,"parentId":"node-0"},
    {"id":"node-2","label":"Detail 1","level":3,"parentId":"node-1"}
  ],
  "edges": [
    {"source":"node-0","target":"node-1"},
    {"source":"node-1","target":"node-2"}
  ]
}

Buat 5-15 node. JSON saja.`;

  const response = await zai.chat.completions.create({
    model: 'glm-4-flash',
    messages: [{ role: 'user', content: prompt }],
  });

  const rawContent = response?.choices?.[0]?.message?.content || '';
  return parseJSONResponse(rawContent, { nodes: [{ id: 'node-0', label: noteTitle, level: 1, parentId: null }], edges: [] });
}

// ============================================================
// Helper: parse JSON from LLM response (handles markdown code blocks)
// ============================================================

function parseJSONResponse<T>(raw: string, fallback: T): T {
  try {
    // Try direct parse
    return JSON.parse(raw);
  } catch {
    // Try extracting from markdown code block
    const jsonMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      try { return JSON.parse(jsonMatch[1].trim()); } catch {}
    }
    // Try finding first { ... } block
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try { return JSON.parse(raw.slice(start, end + 1)); } catch {}
    }
    console.error('[generator] JSON parse failed, returning fallback');
    return fallback;
  }
}
