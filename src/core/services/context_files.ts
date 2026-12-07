import { starterProjectDB } from "../database/StarterProjectDB";
import type { ContextFileRecord } from "../database/StarterProjectDB";

const TEXT_EXTENSIONS = [
  "md",
  "markdown",
  "txt",
  "rst",
  "json",
  "yaml",
  "yml",
  "toml",
  "csv",
  "ts",
  "tsx",
  "js",
  "jsx",
  "py",
  "java",
  "kt",
  "rs",
  "go",
  "rb",
  "php",
  "sql",
  "sh",
  "proto",
  "graphql",
];

let pdfWorkerConfigured = false;

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

async function extractPdfText(buffer: ArrayBuffer): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfWorkerConfigured) {
    const workerUrl = (await import("pdfjs-dist/build/pdf.worker.mjs?url"))
      .default;
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    pdfWorkerConfigured = true;
  }
  const doc = await pdfjs.getDocument({ data: buffer }).promise;
  const pages: string[] = [];
  for (let page = 1; page <= doc.numPages; page++) {
    const content = await (await doc.getPage(page)).getTextContent();
    pages.push(content.items.map((item) => ("str" in item ? item.str : "")).join(" "));
  }
  return pages.join("\n\n");
}

async function extractText(
  projectId: string,
  file: { name: string; storedPath: string },
): Promise<string | undefined> {
  const ext = extensionOf(file.name);
  try {
    if (TEXT_EXTENSIONS.includes(ext)) {
      const buffer = await window.deckFs.readProjectFile(
        projectId,
        file.storedPath,
      );
      return new TextDecoder().decode(buffer);
    }
    if (ext === "pdf") {
      const buffer = await window.deckFs.readProjectFile(
        projectId,
        file.storedPath,
      );
      const text = await extractPdfText(buffer);
      return text.trim() ? text : undefined;
    }
  } catch (e) {
    console.warn(`[context] falha ao extrair texto de ${file.name}:`, e);
  }
  return undefined;
}

function hasElectronFs(): boolean {
  return typeof window !== "undefined" && !!window.deckFs;
}

export async function addContextFilesViaDialog(projectId: string): Promise<number> {
  if (!hasElectronFs()) {
    throw new Error("Disponível apenas no aplicativo desktop.");
  }
  const paths = await window.deckFs.selectFiles();
  if (!paths?.length) return 0;

  const copied = await window.deckFs.copyIntoProject(projectId, paths);
  const existing = await starterProjectDB.contextFiles
    .where("projectId")
    .equals(projectId)
    .toArray();
  const knownHashes = new Set(existing.map((f) => f.sha256));

  let added = 0;
  for (const file of copied) {
    if (knownHashes.has(file.sha256)) continue;
    const now = new Date();
    const record: ContextFileRecord = {
      id: crypto.randomUUID(),
      projectId,
      name: file.name,
      storedPath: file.storedPath,
      kind: "file",
      size: file.size,
      sha256: file.sha256,
      text: await extractText(projectId, file),
      createdAt: now,
      updatedAt: now,
    };
    await starterProjectDB.contextFiles.add(record);
    added++;
  }
  return added;
}

export async function listContextFiles(
  projectId: string,
): Promise<ContextFileRecord[]> {
  return starterProjectDB.contextFiles
    .where("projectId")
    .equals(projectId)
    .toArray();
}

export async function removeContextFile(id: string): Promise<void> {
  const file = await starterProjectDB.contextFiles.get(id);
  if (!file) return;
  if (file.kind === "file" && file.storedPath && hasElectronFs()) {
    try {
      await window.deckFs.deleteProjectFile(file.projectId, file.storedPath);
    } catch {
      // Orphaned file on disk is harmless.
    }
  }
  await starterProjectDB.contextFiles.delete(id);
}

export function contextFileHasText(file: ContextFileRecord): boolean {
  return Boolean(file.text && file.text.trim());
}
