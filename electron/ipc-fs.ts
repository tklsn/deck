import { app, dialog, ipcMain } from "electron";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

/**
 * File ingestion for project context. Renderer may only touch files under
 * <userData>/projects/<projectId>/ — anything else must first pass through
 * the native open dialog, which records the user's explicit intent.
 */

const MAX_FILE_BYTES = 25 * 1024 * 1024;

function contextDir(projectId: string): string {
  if (!/^[a-zA-Z0-9-]+$/.test(projectId)) throw new Error("invalid project id");
  return path.join(app.getPath("userData"), "projects", projectId, "context");
}

function assertInside(dir: string, target: string): void {
  const resolved = path.resolve(target);
  const root = path.resolve(dir);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error("path outside project sandbox");
  }
}

export function registerFsIpc(): void {
  ipcMain.handle("fs:select-files", async () => {
    const result = await dialog.showOpenDialog({
      properties: ["openFile", "multiSelections"],
      title: "Selecionar arquivos de contexto",
    });
    if (result.canceled) return null;
    return result.filePaths;
  });

  ipcMain.handle(
    "fs:copy-into-project",
    async (
      _event,
      projectId: string,
      sourcePaths: string[],
    ): Promise<
      Array<{
        name: string;
        storedPath: string;
        size: number;
        sha256: string;
      }>
    > => {
      const dir = contextDir(projectId);
      await fs.mkdir(dir, { recursive: true });

      const copied: Array<{
        name: string;
        storedPath: string;
        size: number;
        sha256: string;
      }> = [];

      for (const sourcePath of sourcePaths) {
        const stat = await fs.stat(sourcePath);
        if (!stat.isFile() || stat.size > MAX_FILE_BYTES) continue;

        const name = path.basename(sourcePath);
        const data = await fs.readFile(sourcePath);
        const hash = crypto.createHash("sha256").update(data).digest("hex");
        const safeName = name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-60);
        const storedPath = path.join(dir, `${hash.slice(0, 12)}-${safeName}`);
        await fs.writeFile(storedPath, data);
        copied.push({ name, storedPath, size: stat.size, sha256: hash });
      }
      return copied;
    },
  );

  ipcMain.handle(
    "fs:read-project-file",
    async (_event, projectId: string, storedPath: string): Promise<ArrayBuffer> => {
      assertInside(contextDir(projectId), storedPath);
      const buffer = await fs.readFile(storedPath);
      return buffer.buffer.slice(
        buffer.byteOffset,
        buffer.byteOffset + buffer.byteLength,
      );
    },
  );

  ipcMain.handle(
    "fs:delete-project-file",
    async (_event, projectId: string, storedPath: string): Promise<void> => {
      assertInside(contextDir(projectId), storedPath);
      await fs.rm(storedPath, { force: true });
    },
  );

  ipcMain.handle("fs:select-directory", async () => {
    const result = await dialog.showOpenDialog({
      properties: ["openDirectory", "createDirectory"],
      title: "Selecionar pasta do repositório",
    });
    if (result.canceled || !result.filePaths.length) return null;
    return result.filePaths[0];
  });
}
