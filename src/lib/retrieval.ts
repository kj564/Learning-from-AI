/**
 * Retrieval untuk chat Bimo — chunking + BM25 (diimplementasi dari nol).
 *
 * Menggantikan perilaku lama di /api/v1/chat/completions yang menggabung
 * konten note + teks dokumen lalu memotong 8.000 karakter tanpa ranking.
 *
 * Sesuai temuan RE pelajarin (pelajarin-backend-deep-re.md §4/§8):
 *  - konteks di-scope lewat `chapter_ids` (subset bab saja; bila field
 *    tidak ada, seluruh note jadi konteks);
 *  - detail cara server pelajarin me-retrieve (BM25 vs embedding, top-k,
 *    ukuran chunk) TIDAK teramati dari klien — jadi pilihan di sini
 *    (BM25 atas chunk ~1000 karakter, top-5) adalah keputusan implementasi
 *    repo sendiri, bukan klaim meniru pelajarin. BM25 adalah algoritma
 *    publik standar (Robertson & Sparck-Jones); kode ini ditulis dari nol.
 *  - pelajarin TIDAK menampilkan sitasi di klien chat; modul ini tidak
 *    menambahkan sitasi ke UI — ia hanya menyimpan metadata retrieval
 *    (chunk id + skor) ke `ChatMessage.sourcesJson` agar bisa diaudit.
 */

export const CHUNK_SIZE = 1000;
export const CHUNK_OVERLAP = 200;
export const DEFAULT_TOP_K = 5;
export const DEFAULT_MAX_CHARS = 6000;

// Kata umum Bahasa Indonesia yang diabaikan saat scoring — tanpa ini,
// kata seperti "yang"/"dan" yang muncul di semua chunk akan mendominasi.
const ID_STOPWORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'adalah', 'itu', 'ini', 'dengan',
  'untuk', 'pada', 'sebagai', 'atau', 'juga', 'dalam', 'oleh', 'akan',
  'telah', 'sudah', 'bisa', 'ada', 'tidak', 'tak', 'ya', 'lah', 'kah',
  'pun', 'saja', 'agar', 'supaya', 'jika', 'kalau', 'ketika', 'saat',
  'sampai', 'hingga', 'antara', 'setelah', 'sebelum', 'selama', 'karena',
  'sebab', 'namun', 'tetapi', 'tapi', 'serta', 'maupun', 'yaitu', 'yakni',
  'apa', 'bagaimana', 'mengapa', 'kapan', 'dimana', 'siapa', 'berapa',
  'saya', 'aku', 'kami', 'kita', 'dia', 'mereka', 'kamu', 'anda', 'nya',
  'the', 'of', 'to', 'in', 'and', 'is', 'are',
]);

export interface RetrievalSource {
  /** Id stabil sumber, mis. `chapter:<id>` / `note:<id>` / `doc:<id>`. */
  id: string;
  /** Label yang dibaca manusia, dipakai sebagai header konteks, mis. `Bab 2: Elektroforesis Gel`. */
  label: string;
  kind: 'chapter' | 'note' | 'document';
  text: string;
  chapterId?: string;
  chapterTitle?: string;
  docId?: string;
}

export interface RetrievalChunk {
  /** Id stabil chunk: `<sourceId>:c<index>`. */
  id: string;
  sourceId: string;
  label: string;
  kind: 'chapter' | 'note' | 'document';
  chapterId?: string;
  chapterTitle?: string;
  docId?: string;
  text: string;
}

export interface ScoredChunk extends RetrievalChunk {
  score: number;
}

export interface RetrievalResult {
  chunks: ScoredChunk[];
  /** Jumlah chunk di korpus sebelum ranking (untuk audit). */
  totalChunks: number;
  /** True bila tidak ada satu pun chunk yang cocok secara leksikal
   *  (semua skor 0) sehingga dipakai fallback urutan sumber. */
  fellBackToOrder: boolean;
}

/**
 * Potong teks menjadi chunk ~`chunkSize` karakter dengan overlap
 * ~`overlap` karakter antar chunk berurutan. Batas chunk diusahakan jatuh
 * di spasi/baris baru terdekat agar kata tidak terpotong di tengah.
 */
export function chunkText(
  text: string,
  chunkSize: number = CHUNK_SIZE,
  overlap: number = CHUNK_OVERLAP,
): string[] {
  const clean = text.replace(/\r\n?/g, '\n').trim();
  if (!clean) return [];
  if (clean.length <= chunkSize) return [clean];

  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + chunkSize, clean.length);
    if (end < clean.length) {
      // Mundurkan ujung ke spasi/baris baru terdekat (maks. 100 karakter
      // ke belakang) supaya kata tidak terpotong.
      const windowStart = Math.max(start + 100, end - 100);
      const slice = clean.slice(windowStart, end);
      const rel = Math.max(slice.lastIndexOf('\n'), slice.lastIndexOf(' '));
      if (rel >= 0) end = windowStart + rel;
    }
    const piece = clean.slice(start, end).trim();
    if (piece.length > 0) chunks.push(piece);
    if (end >= clean.length) break;

    // Jendela berikut mulai `overlap` karakter sebelum ujung chunk ini,
    // dimajukan ke spasi berikutnya agar tidak mulai di tengah kata.
    let next = end - overlap;
    if (next <= start) next = end; // pengaman: start harus selalu maju
    const ahead = clean.slice(next, next + 50).search(/\s/);
    if (ahead > 0) next += ahead + 1;
    start = next;
  }
  return chunks;
}

/** Token kata (huruf/angka Unicode, lowercase) tanpa stopword. */
export function tokenize(text: string): string[] {
  return rawTokens(text).filter((t) => !ID_STOPWORDS.has(t));
}

/** Token kata mentah (termasuk stopword) — dipakai sebagai fallback bila
 *  query hanya berisi stopword sehingga `tokenize` mengembalikan []. */
export function rawTokens(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

/**
 * Skor BM25 (k1=1.5, b=0.75 — default standar) untuk tiap dokumen terhadap
 * satu query. Mengembalikan array skor sejajar dengan `docsTokens`.
 * Implementasi dari nol mengikuti rumus Robertson/Sparck-Jones:
 *   idf(t) = ln(1 + (N - df + 0.5) / (df + 0.5))
 *   score(d, q) = Σ idf(t) * tf*(k1+1) / (tf + k1*(1 - b + b*|d|/avgdl))
 */
export function bm25Scores(
  queryTokens: string[],
  docsTokens: string[][],
  k1: number = 1.5,
  b: number = 0.75,
): number[] {
  const n = docsTokens.length;
  if (n === 0) return [];
  const avgdl = docsTokens.reduce((sum, d) => sum + d.length, 0) / n;

  const df = new Map<string, number>();
  for (const doc of docsTokens) {
    for (const t of new Set(doc)) df.set(t, (df.get(t) ?? 0) + 1);
  }

  const scores = new Array<number>(n).fill(0);
  for (const term of new Set(queryTokens)) {
    const docFreq = df.get(term) ?? 0;
    if (docFreq === 0) continue;
    const idf = Math.log(1 + (n - docFreq + 0.5) / (docFreq + 0.5));
    for (let i = 0; i < n; i++) {
      const doc = docsTokens[i];
      let tf = 0;
      for (const tok of doc) if (tok === term) tf++;
      if (tf === 0) continue;
      scores[i] +=
        (idf * (tf * (k1 + 1))) /
        (tf + k1 * (1 - b + (b * doc.length) / avgdl));
    }
  }
  return scores;
}

/** Bangun korpus chunk dari daftar sumber. Chunk id stabil per sumber. */
export function buildChunks(
  sources: RetrievalSource[],
  chunkSize: number = CHUNK_SIZE,
  overlap: number = CHUNK_OVERLAP,
): RetrievalChunk[] {
  const chunks: RetrievalChunk[] = [];
  for (const src of sources) {
    const pieces = chunkText(src.text, chunkSize, overlap);
    pieces.forEach((text, i) => {
      chunks.push({
        id: `${src.id}:c${i}`,
        sourceId: src.id,
        label: src.label,
        kind: src.kind,
        chapterId: src.chapterId,
        chapterTitle: src.chapterTitle,
        docId: src.docId,
        text,
      });
    });
  }
  return chunks;
}

/**
 * Ambil chunk paling relevan untuk `query` (BM25, top-k, dibatasi total
 * `maxChars` karakter). Bila tidak ada chunk yang cocok secara leksikal
 * (semua skor 0 — mis. pertanyaan generik seperti "jelaskan materi ini"),
 * kembalikan chunk pertama sesuai urutan sumber agar model tetap punya
 * konteks; `fellBackToOrder` menandai kasus ini untuk audit.
 */
export function retrieveRelevant(
  query: string,
  chunks: RetrievalChunk[],
  opts: { topK?: number; maxChars?: number } = {},
): RetrievalResult {
  const topK = opts.topK ?? DEFAULT_TOP_K;
  const maxChars = opts.maxChars ?? DEFAULT_MAX_CHARS;
  if (chunks.length === 0) {
    return { chunks: [], totalChunks: 0, fellBackToOrder: false };
  }

  let queryTokens = tokenize(query);
  if (queryTokens.length === 0) queryTokens = rawTokens(query);

  const docsTokens = chunks.map((c) => tokenize(c.text));
  const scores = bm25Scores(queryTokens, docsTokens);

  const ranked = chunks
    .map((chunk, i) => ({ chunk, score: scores[i], index: i }))
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const fellBackToOrder = ranked.length > 0 && ranked[0].score === 0;
  const ordered = fellBackToOrder
    ? chunks.map((chunk, i) => ({ chunk, score: 0, index: i }))
    : ranked;

  const picked: ScoredChunk[] = [];
  let usedChars = 0;
  for (const { chunk, score } of ordered) {
    if (picked.length >= topK) break;
    if (picked.length > 0 && usedChars + chunk.text.length > maxChars) continue;
    picked.push({ ...chunk, score: Math.round(score * 10000) / 10000 });
    usedChars += chunk.text.length;
  }
  return { chunks: picked, totalChunks: chunks.length, fellBackToOrder };
}

/** Format chunk terpilih menjadi blok konteks untuk system prompt. */
export function formatRetrievedContext(chunks: ScoredChunk[]): string {
  return chunks.map((c) => `[${c.label}]\n${c.text}`).join('\n\n---\n\n');
}

/**
 * Entri audit untuk `ChatMessage.sourcesJson`: chunk apa yang dipakai
 * sebagai konteks + skornya. Bukan sitasi untuk UI — klien tidak
 * merender field ini (sesuai perilaku pelajarin: chat tanpa sitasi).
 */
export function auditEntries(chunks: ScoredChunk[]): {
  chunk_id: string;
  chapter_id?: string;
  chapter_title?: string;
  score: number;
  snippet: string;
}[] {
  return chunks.map((c) => ({
    chunk_id: c.id,
    ...(c.chapterId ? { chapter_id: c.chapterId } : {}),
    ...(c.chapterTitle ? { chapter_title: c.chapterTitle } : {}),
    score: c.score,
    snippet: c.text.slice(0, 120),
  }));
}
