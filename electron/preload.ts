import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("electronMeta", {
  platform: process.platform,
  versions: {
    chrome: process.versions.chrome,
    electron: process.versions.electron,
    node: process.versions.node,
  },
});

// Exposes OS-backed encryption to the renderer. Keys never leave the process
// unencrypted — only the encrypted base64 blob is stored in localStorage.
contextBridge.exposeInMainWorld("electronAPI", {
  encryptString: (plaintext: string): Promise<string> =>
    ipcRenderer.invoke("safe-storage:encrypt", plaintext),
  decryptString: (ciphertext: string): Promise<string> =>
    ipcRenderer.invoke("safe-storage:decrypt", ciphertext),
  isStorageEncrypted: (): Promise<boolean> =>
    ipcRenderer.invoke("safe-storage:available"),
});

// Project context files and git integration. All operations are constrained
// by the main process to the per-project sandbox or dialog-approved paths.
contextBridge.exposeInMainWorld("deckFs", {
  selectFiles: (): Promise<string[] | null> =>
    ipcRenderer.invoke("fs:select-files"),
  copyIntoProject: (
    projectId: string,
    paths: string[],
  ): Promise<
    Array<{ name: string; storedPath: string; size: number; sha256: string }>
  > => ipcRenderer.invoke("fs:copy-into-project", projectId, paths),
  readProjectFile: (projectId: string, storedPath: string): Promise<ArrayBuffer> =>
    ipcRenderer.invoke("fs:read-project-file", projectId, storedPath),
  deleteProjectFile: (projectId: string, storedPath: string): Promise<void> =>
    ipcRenderer.invoke("fs:delete-project-file", projectId, storedPath),
  selectDirectory: (): Promise<string | null> =>
    ipcRenderer.invoke("fs:select-directory"),
});

contextBridge.exposeInMainWorld("deckGit", {
  clone: (
    projectId: string,
    url: string,
    options: { token?: string; branch?: string; name?: string },
  ): Promise<{ ok: boolean; repoPath?: string; error?: string }> =>
    ipcRenderer.invoke("git:clone", projectId, url, options),
  checkLocal: (
    repoPath: string,
  ): Promise<{ ok: boolean; repoPath?: string; error?: string }> =>
    ipcRenderer.invoke("git:check-local", repoPath),
  registerLocal: (repoPath: string): Promise<boolean> =>
    ipcRenderer.invoke("git:register-local", repoPath),
  sync: (
    repoPath: string,
    token?: string,
  ): Promise<{ ok: boolean; error?: string; latest?: string }> =>
    ipcRenderer.invoke("git:sync", repoPath, token),
  log: (
    repoPath: string,
    limit?: number,
  ): Promise<Array<{ hash: string; message: string; author: string; date: string }>> =>
    ipcRenderer.invoke("git:log", repoPath, limit),
  info: (
    repoPath: string,
  ): Promise<{ branch: string; remoteUrl?: string }> =>
    ipcRenderer.invoke("git:info", repoPath),
  listDocs: (
    repoPath: string,
  ): Promise<Array<{ relPath: string; size: number }>> =>
    ipcRenderer.invoke("git:list-docs", repoPath),
  readFile: (repoPath: string, relPath: string): Promise<string> =>
    ipcRenderer.invoke("git:read-file", repoPath, relPath),
  commitFiles: (
    repoPath: string,
    message: string,
    files: Array<{ relPath: string; content: string }>,
  ): Promise<{ ok: boolean; hash?: string; error?: string }> =>
    ipcRenderer.invoke("git:commit-files", repoPath, message, files),
});
