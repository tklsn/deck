import {
  starterProjectDB,
  type ContextFileRecord,
  type RepositoryLinkRecord,
} from "../database/StarterProjectDB";
import { buildDeckFiles } from "./deck_markdown";

const TOKEN_PREFIX = "repo:token:";
const MAX_INGEST_FILES = 60;

async function sha256Hex(text: string): Promise<string> {
  if (crypto.subtle) {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(text),
    );
    return [...new Uint8Array(digest)]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return `fast-${h.toString(16)}`;
}

async function encryptToken(token: string): Promise<string> {
  if (typeof window !== "undefined" && window.electronAPI) {
    return window.electronAPI.encryptString(token);
  }
  return token;
}

async function decryptToken(stored: string): Promise<string> {
  if (typeof window !== "undefined" && window.electronAPI) {
    return window.electronAPI.decryptString(stored);
  }
  return stored;
}

async function storeToken(repositoryId: string, token: string): Promise<void> {
  localStorage.setItem(TOKEN_PREFIX + repositoryId, await encryptToken(token));
}

async function loadToken(repositoryId: string): Promise<string | undefined> {
  const stored = localStorage.getItem(TOKEN_PREFIX + repositoryId);
  if (!stored) return undefined;
  try {
    return await decryptToken(stored);
  } catch {
    return undefined;
  }
}

export interface CloneParams {
  projectId: string;
  url: string;
  name?: string;
  branch?: string;
  token?: string;
}

export class RepositoryService {
  async list(projectId: string): Promise<RepositoryLinkRecord[]> {
    return starterProjectDB.repositories
      .where("projectId")
      .equals(projectId)
      .toArray();
  }

  async linkLocalFolder(projectId: string): Promise<RepositoryLinkRecord | null> {
    const dir = await window.deckFs.selectDirectory();
    if (!dir) return null;

    const check = await window.deckGit.checkLocal(dir);
    if (!check.ok || !check.repoPath) {
      throw new Error(check.error ?? "pasta inválida");
    }
    await window.deckGit.registerLocal(check.repoPath);
    const info = await window.deckGit.info(check.repoPath);

    const now = new Date();
    const record: RepositoryLinkRecord = {
      id: crypto.randomUUID(),
      projectId,
      name: check.repoPath.split(/[\\/]/).pop() ?? "repo",
      localPath: check.repoPath,
      remoteUrl: info.remoteUrl ? stripCredentials(info.remoteUrl) : undefined,
      branch: info.branch,
      createdAt: now,
      updatedAt: now,
    };
    await starterProjectDB.repositories.add(record);
    return record;
  }

  async clone(params: CloneParams): Promise<RepositoryLinkRecord> {
    const token = params.token?.trim() || undefined;
    const result = await window.deckGit.clone(params.projectId, params.url, {
      token,
      branch: params.branch?.trim() || undefined,
      name: params.name?.trim() || undefined,
    });
    if (!result.ok || !result.repoPath) {
      throw new Error(result.error ?? "clone falhou");
    }

    const info = await window.deckGit.info(result.repoPath);
    const now = new Date();
    const record: RepositoryLinkRecord = {
      id: crypto.randomUUID(),
      projectId: params.projectId,
      name: result.repoPath.split(/[\\/]/).pop() ?? "repo",
      localPath: result.repoPath,
      remoteUrl: stripCredentials(params.url),
      branch: info.branch,
      createdAt: now,
      updatedAt: now,
    };
    await starterProjectDB.repositories.add(record);
    if (token) await storeToken(record.id, token);
    return record;
  }

  async sync(repositoryId: string): Promise<void> {
    const repo = await this._require(repositoryId);
    const token = await loadToken(repositoryId);
    const result = await window.deckGit.sync(repo.localPath, token);
    if (!result.ok) throw new Error(result.error ?? "sync falhou");
    await starterProjectDB.repositories.update(repositoryId, {
      lastSyncAt: new Date(),
      updatedAt: new Date(),
    });
  }

  async log(repositoryId: string, limit = 30) {
    const repo = await this._require(repositoryId);
    return window.deckGit.log(repo.localPath, limit);
  }

  /** Imports markdown/text docs from the repo into the project context. */
  async ingestDocs(repositoryId: string): Promise<{ added: number; updated: number }> {
    const repo = await this._require(repositoryId);
    const docs = await window.deckGit.listDocs(repo.localPath);

    const existingFiles = await starterProjectDB.contextFiles
      .where("projectId")
      .equals(repo.projectId)
      .toArray();
    const bySource = new Map(
      existingFiles
        .filter((f) => f.repositoryId === repositoryId)
        .map((f) => [f.sourcePath, f]),
    );

    let added = 0;
    let updated = 0;

    for (const doc of docs.slice(0, MAX_INGEST_FILES)) {
      let text: string;
      try {
        text = await window.deckGit.readFile(repo.localPath, doc.relPath);
      } catch {
        continue;
      }
      const sha = await sha256Hex(text);
      const previous = bySource.get(doc.relPath);
      const name = `${repo.name}/${doc.relPath}`;
      const now = new Date();

      if (previous) {
        if (previous.sha256 === sha) continue;
        await starterProjectDB.contextFiles.update(previous.id, {
          text,
          sha256: sha,
          size: text.length,
          updatedAt: now,
        });
        updated++;
      } else {
        const record: ContextFileRecord = {
          id: crypto.randomUUID(),
          projectId: repo.projectId,
          name,
          kind: "repository",
          sourcePath: doc.relPath,
          size: text.length,
          sha256: sha,
          repositoryId,
          text,
          createdAt: now,
          updatedAt: now,
        };
        await starterProjectDB.contextFiles.add(record);
        added++;
      }
    }

    return { added, updated };
  }

  /** Explicitly export the generated deck as Markdown files and commit them (no push). */
  async commitDeck(
    repositoryId: string,
    message?: string,
  ): Promise<{ hash?: string; files: string[] }> {
    const repo = await this._require(repositoryId);
    const files = await buildDeckFiles(repo.projectId);
    if (!files.length) throw new Error("Nada para exportar ainda.");
    const result = await window.deckGit.commitFiles(
      repo.localPath,
      message?.trim() ||
        `docs(deck): exporta especificacao de "${repo.name}" via D.E.C.K.`,
      files,
    );
    if (!result.ok) throw new Error(result.error ?? "commit falhou");
    return { hash: result.hash, files: files.map((f) => f.relPath) };
  }

  async remove(repositoryId: string): Promise<void> {
    const repo = await this._require(repositoryId);
    const files = await starterProjectDB.contextFiles
      .where("projectId")
      .equals(repo.projectId)
      .toArray();
    const owned = files.filter((f) => f.repositoryId === repositoryId);
    await starterProjectDB.contextFiles.bulkDelete(owned.map((f) => f.id));
    await starterProjectDB.repositories.delete(repositoryId);
    localStorage.removeItem(TOKEN_PREFIX + repositoryId);
  }

  private async _require(repositoryId: string): Promise<RepositoryLinkRecord> {
    const repo = await starterProjectDB.repositories.get(repositoryId);
    if (!repo) throw new Error(`Repositório ${repositoryId} não encontrado`);
    return repo;
  }
}

function stripCredentials(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.username = "";
    parsed.password = "";
    return parsed.toString();
  } catch {
    return url;
  }
}

export function repoNeedsToken(remoteUrl?: string): boolean {
  return !!remoteUrl && /^https:\/\//i.test(remoteUrl);
}
