interface Window {
  electronAPI: {
    encryptString(plaintext: string): Promise<string>;
    decryptString(ciphertext: string): Promise<string>;
    isStorageEncrypted(): Promise<boolean>;
  };
  deckFs: {
    selectFiles(): Promise<string[] | null>;
    copyIntoProject(
      projectId: string,
      paths: string[],
    ): Promise<
      Array<{ name: string; storedPath: string; size: number; sha256: string }>
    >;
    readProjectFile(projectId: string, storedPath: string): Promise<ArrayBuffer>;
    deleteProjectFile(projectId: string, storedPath: string): Promise<void>;
    selectDirectory(): Promise<string | null>;
  };
  deckGit: {
    clone(
      projectId: string,
      url: string,
      options: { token?: string; branch?: string; name?: string },
    ): Promise<{ ok: boolean; repoPath?: string; error?: string }>;
    checkLocal(
      repoPath: string,
    ): Promise<{ ok: boolean; repoPath?: string; error?: string }>;
    registerLocal(repoPath: string): Promise<boolean>;
    sync(
      repoPath: string,
      token?: string,
    ): Promise<{ ok: boolean; error?: string; latest?: string }>;
    log(
      repoPath: string,
      limit?: number,
    ): Promise<Array<{ hash: string; message: string; author: string; date: string }>>;
    info(repoPath: string): Promise<{ branch: string; remoteUrl?: string }>;
    listDocs(repoPath: string): Promise<Array<{ relPath: string; size: number }>>;
    readFile(repoPath: string, relPath: string): Promise<string>;
    commitFiles(
      repoPath: string,
      message: string,
      files: Array<{ relPath: string; content: string }>,
    ): Promise<{ ok: boolean; hash?: string; error?: string }>;
  };
}
