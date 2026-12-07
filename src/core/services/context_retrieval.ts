import { starterProjectDB } from "../database/StarterProjectDB";

const CHUNK_CHARS = 1400;
const CHUNK_OVERLAP = 120;
const DEFAULT_MAX_CHARS = 6000;
const K1 = 1.4;
const B = 0.75;

interface Chunk {
  fileId: string;
  fileName: string;
  text: string;
  terms: Map<string, number>;
  length: number;
}

const cache = new Map<
  string,
  { key: string; chunks: Chunk[] }
>();

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2);
}

function termFreq(tokens: string[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const token of tokens) map.set(token, (map.get(token) ?? 0) + 1);
  return map;
}

function chunkText(text: string): string[] {
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + CHUNK_CHARS, text.length);
    if (end < text.length) {
      const breakAt = text.lastIndexOf("\n\n", end);
      if (breakAt > start + CHUNK_CHARS / 2) end = breakAt;
    }
    chunks.push(text.slice(start, end).trim());
    if (end >= text.length) break;
    start = Math.max(end - CHUNK_OVERLAP, start + 1);
  }
  return chunks.filter(Boolean);
}

async function loadChunks(projectId: string): Promise<Chunk[]> {
  const files = await starterProjectDB.contextFiles
    .where("projectId")
    .equals(projectId)
    .toArray();
  const docsWithText = files.filter((f) => f.text && f.text.trim());

  const key = docsWithText
    .map((f) => `${f.id}:${f.updatedAt?.getTime?.() ?? 0}`)
    .join("|");
  const cached = cache.get(projectId);
  if (cached && cached.key === key) return cached.chunks;

  const chunks: Chunk[] = [];
  for (const file of docsWithText) {
    for (const text of chunkText(file.text!)) {
      const tokens = tokenize(text);
      chunks.push({
        fileId: file.id,
        fileName: file.name,
        text,
        terms: termFreq(tokens),
        length: tokens.length,
      });
    }
  }
  cache.set(projectId, { key, chunks });
  return chunks;
}

function bm25Score(
  queryTerms: Map<string, number>,
  chunk: Chunk,
  avgLength: number,
  idf: Map<string, number>,
): number {
  let score = 0;
  for (const [term, qFreq] of queryTerms) {
    const tf = chunk.terms.get(term);
    if (!tf) continue;
    const denom = tf + K1 * (1 - B + (B * chunk.length) / (avgLength || 1));
    score += qFreq * idf.get(term)! * ((tf * (K1 + 1)) / denom);
  }
  return score;
}

/**
 * BM25 retrieval over the project's context files. Returns a formatted
 * reference block for LLM prompts, or "" when there is no context.
 */
export async function buildContextBlock(
  projectId: string,
  query: string,
  maxChars: number = DEFAULT_MAX_CHARS,
): Promise<string> {
  if (!query?.trim()) return "";
  const chunks = await loadChunks(projectId);
  if (!chunks.length) return "";

  const queryTokens = tokenize(query);
  if (!queryTokens.length) return "";
  const queryTerms = termFreq(queryTokens);

  const docFreq = new Map<string, number>();
  for (const chunk of chunks) {
    for (const term of chunk.terms.keys()) {
      if (queryTerms.has(term)) docFreq.set(term, (docFreq.get(term) ?? 0) + 1);
    }
  }
  const idf = new Map<string, number>();
  for (const [term, df] of docFreq) {
    idf.set(
      term,
      Math.log(1 + (chunks.length - df + 0.5) / (df + 0.5)),
    );
  }
  if (!idf.size) return "";

  const avgLength =
    chunks.reduce((acc, c) => acc + c.length, 0) / chunks.length;

  const scored = chunks
    .map((chunk) => ({ chunk, score: bm25Score(queryTerms, chunk, avgLength, idf) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const used: string[] = [];
  let total = 0;
  for (const { chunk } of scored) {
    const section = `### ${chunk.fileName}\n${chunk.text}`;
    if (total + section.length > maxChars) {
      if (used.length) break;
      used.push(section.slice(0, maxChars));
      break;
    }
    used.push(section);
    total += section.length;
    if (used.length >= 8) break;
  }
  if (!used.length) return "";
  return used.join("\n\n");
}

/** Safe wrapper used by the generation loops: never breaks a run. */
export async function appendProjectContext(
  projectId: string | undefined,
  query: string | undefined,
  context: string,
): Promise<string> {
  if (!projectId) return context;
  try {
    const block = await buildContextBlock(projectId, query ?? context);
    if (!block) return context;
    return `${context}\n\n---\n\n## Documentos de referência do projeto (recuperados por relevância)\n\n${block}\n\n---`;
  } catch (e) {
    console.warn("[context] falha ao anexar contexto do projeto:", e);
    return context;
  }
}
