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
  encryptString: (plaintext: string): Promise<string> => ipcRenderer.invoke("safe-storage:encrypt", plaintext),
  decryptString: (ciphertext: string): Promise<string> => ipcRenderer.invoke("safe-storage:decrypt", ciphertext),
});

// Versão nova para baixar à mão (macOS), ou null.
contextBridge.exposeInMainWorld("electronUpdate", {
  manualVersion: (): Promise<string | null> => ipcRenderer.invoke("update:manual-version"),
});

// Projeto aberto por deck://import: entrega só o texto do arquivo que o usuário confirmou.
contextBridge.exposeInMainWorld("electronImport", {
  onProject: (listener: (text: string) => void) => {
    const take = async () => {
      let text: string | null;
      while ((text = await ipcRenderer.invoke("import:take")) !== null) listener(text);
    };
    ipcRenderer.on("import:ready", take);
    void take(); // o pedido pode ter chegado antes desta tela
  },
});

// Botões da janela desenhados no app (no macOS ficam os nativos).
contextBridge.exposeInMainWorld("electronWindow", {
  minimize: () => ipcRenderer.send("window:minimize"),
  toggleMaximize: () => ipcRenderer.send("window:toggle-maximize"),
  close: () => ipcRenderer.send("window:close"),
  isMaximized: (): Promise<boolean> => ipcRenderer.invoke("window:is-maximized"),
  onMaximized: (listener: (value: boolean) => void) => {
    const handler = (_event: unknown, value: boolean) => listener(value);
    ipcRenderer.on("window:maximized", handler);
    return () => ipcRenderer.removeListener("window:maximized", handler);
  },
});
