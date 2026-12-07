import { app, ipcMain } from "electron";
import fs from "node:fs/promises";
import path from "node:path";
import { simpleGit, type SimpleGit } from "simple-git";

/**
 * Git operations run exclusively in the main process (renderer is sandboxed).
 * Every repository path must live under <userData>/projects (clones) or have
 * been chosen by the user through the directory dialog (allowlist below).
 * Access tokens are passed per call, never written to disk.
 */

const ALLOWED_LOCAL_PATHS = new Set<string>();
const MAX_DOC_BYTES = 2 * 1024 * 1024;
const TEXT_FILE_RE = /\.(md|markdown|txt|rst|json|ya?ml|toml)$/i;
const IGNORED_PATH_RE = /(^|\/)(node_modules|dist|build|\.git|vendor|target|out)\//;

function projectRoot(): string {
  return path.join(app.getPath("userData"), "projects");
}

function assertAllowedRepo(repoPath: string): void {
  const resolved = path.resolve(repoPath);
  const root = path.resolve(projectRoot());
  const insideProject =
    resolved === root || resolved.startsWith(root + path.sep);
  if (!insideProject && !ALLOWED_LOCAL_PATHS.has(resolved)) {
    throw new Error("repositório não autorizado nesta sessão");
  }
}

function git(repoPath: string): SimpleGit {
  return simpleGit({ baseDir: repoPath, maxConcurrentProcesses: 2 });
}

function sanitizeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 60);
}

function authenticatedUrl(url: string, token?: string): string {
  if (!token || !/^https:\/\//i.test(url)) return url;
  const parsed = new URL(url);
  parsed.username = "x-access-token";
  parsed.password = token;
  return parsed.toString();
}

export function registerGitIpc(): void {
  ipcMain.handle(
    "git:clone",
    async (
      _event,
      projectId: string,
      url: string,
      options: { token?: string; branch?: string; name?: string },
    ): Promise<{ ok: boolean; repoPath?: string; error?: string }> => {
      try {
        const parsed = new URL(url);
        if (!["https:", "http:", "git:", "ssh:"].includes(parsed.protocol)) {
          throw new Error("protocolo de URL não suportado");
        }
        const repoName = sanitizeSegment(
          options.name || path.basename(parsed.pathname, ".git") || "repo",
        );
        const repoPath = path.join(
          projectRoot(),
          projectId,
          "repos",
          `${repoName}-${Date.now()}`,
        );
        await fs.mkdir(path.dirname(repoPath), { recursive: true });
        await simpleGit()
          .clone(
            authenticatedUrl(url, options.token),
            repoPath,
            [
              "--depth",
              "50",
              ...(options.branch ? ["--branch", options.branch] : []),
            ],
          );
        await simpleGit({ baseDir: repoPath })
          .remote(["set-url", "origin", authenticatedUrl(url)])
          .catch(() => undefined);
        return { ok: true, repoPath };
      } catch (e) {
        return { ok: false, error: (e as Error).message };
      }
    },
  );

  ipcMain.handle("git:check-local", async (_event, repoPath: string) => {
    try {
      const resolved = path.resolve(repoPath);
      await fs.stat(path.join(resolved, ".git"));
      return { ok: true, repoPath: resolved };
    } catch {
      return { ok: false, error: "não é um repositório git (.git ausente)" };
    }
  });

  ipcMain.handle("git:register-local", (_event, repoPath: string) => {
    const resolved = path.resolve(repoPath);
    ALLOWED_LOCAL_PATHS.add(resolved);
    return true;
  });

  ipcMain.handle(
    "git:sync",
    async (
      _event,
      repoPath: string,
      token?: string,
    ): Promise<{ ok: boolean; error?: string; latest?: string }> => {
      try {
        assertAllowedRepo(repoPath);
        const g = git(repoPath);
        const remotes = await g.getRemotes(true);
        const origin = remotes.find((r) => r.name === "origin")?.refs?.fetch;
        if (token && origin && /^https:\/\//i.test(origin)) {
          await g.pull(authenticatedUrl(origin, token), "HEAD");
        } else {
          await g.pull(["--ff-only"]);
        }
        const log = await g.log({ maxCount: 1 });
        return { ok: true, latest: log.latest?.hash };
      } catch (e) {
        return { ok: false, error: (e as Error).message };
      }
    },
  );

  ipcMain.handle(
    "git:log",
    async (_event, repoPath: string, limit = 50): Promise<
      Array<{ hash: string; message: string; author: string; date: string }>
    > => {
      assertAllowedRepo(repoPath);
      const log = await git(repoPath).log({ maxCount: limit });
      return log.all.map((c) => ({
        hash: c.hash,
        message: c.message,
        author: c.author_name,
        date: c.date,
      }));
    },
  );

  ipcMain.handle(
    "git:info",
    async (_event, repoPath: string) => {
      assertAllowedRepo(repoPath);
      const g = git(repoPath);
      const [branch, remotes] = await Promise.all([
        g.revparse(["--abbrev-ref", "HEAD"]),
        g.getRemotes(true),
      ]);
      return {
        branch: branch.trim(),
        remoteUrl: remotes.find((r) => r.name === "origin")?.refs?.fetch,
      };
    },
  );

  ipcMain.handle(
    "git:list-docs",
    async (_event, repoPath: string): Promise<Array<{ relPath: string; size: number }>> => {
      assertAllowedRepo(repoPath);
      const out = await git(repoPath).raw([
        "ls-tree",
        "-r",
        "HEAD",
        "--name-only",
      ]);
      return out
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line && TEXT_FILE_RE.test(line) && !IGNORED_PATH_RE.test(line))
        .slice(0, 200)
        .map((relPath) => ({ relPath, size: 0 }));
    },
  );

  ipcMain.handle(
    "git:commit-files",
    async (
      _event,
      repoPath: string,
      message: string,
      files: Array<{ relPath: string; content: string }>,
    ): Promise<{ ok: boolean; hash?: string; error?: string }> => {
      try {
        assertAllowedRepo(repoPath);
        const written: string[] = [];
        for (const file of files) {
          const normalized = path.normalize(file.relPath);
          if (
            normalized.startsWith("..") ||
            path.isAbsolute(normalized) ||
            normalized.startsWith(".git")
          ) {
            throw new Error(`caminho inválido: ${file.relPath}`);
          }
          const abs = path.join(repoPath, normalized);
          await fs.mkdir(path.dirname(abs), { recursive: true });
          await fs.writeFile(abs, file.content, "utf8");
          written.push(normalized);
        }

        const g = git(repoPath);
        await g.add(written);
        const status = await g.status();
        const staged = status.files.filter((f) => f.index !== " ");
        if (!staged.length) return { ok: true, hash: undefined };

        const result = await g.commit(message, written);
        return { ok: true, hash: result.commit };
      } catch (e) {
        return { ok: false, error: (e as Error).message };
      }
    },
  );

  ipcMain.handle(
    "git:read-file",
    async (_event, repoPath: string, relPath: string): Promise<string> => {
      assertAllowedRepo(repoPath);
      const normalized = path.normalize(relPath);
      if (normalized.startsWith("..") || path.isAbsolute(normalized)) {
        throw new Error("caminho inválido");
      }
      const content = await git(repoPath).show([`HEAD:${normalized}`]);
      if (Buffer.byteLength(content) > MAX_DOC_BYTES) {
        throw new Error("arquivo grande demais");
      }
      return content;
    },
  );
}
