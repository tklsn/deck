import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, safeStorage, shell } from "electron";
import pkg from "electron-updater";
import { lstat, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { importPathFromUrl } from "./deepLink.js";
const { autoUpdater } = pkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
let mainWindow: BrowserWindow | null = null;

// O build do Nuxt usa caminhos absolutos (/_nuxt/...), que não funcionam em file://.
// ponytail: servimos .output/public por app://deck/; sem cache nem range requests.
const publicDir = path.join(__dirname, "..", ".output", "public");
protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function registerAppProtocol() {
  protocol.handle("app", (request) => {
    const { pathname } = new URL(request.url);
    const file = path.normalize(path.join(publicDir, decodeURIComponent(pathname)));
    const inside = file === publicDir || file.startsWith(publicDir + path.sep);
    const target = inside && path.extname(file) ? file : path.join(publicDir, "index.html");
    return net.fetch(pathToFileURL(target).toString());
  });
}

// Versão nova que o usuário precisa baixar à mão (só macOS); null se não há.
let manualUpdate: Promise<string | null> = Promise.resolve(null);

function initAutoUpdater() {
  if (!app.isPackaged) {
    return;
  }

  // Sem assinatura Developer ID, o macOS recusa trocar o app: só avisamos.
  if (process.platform === "darwin") {
    autoUpdater.autoDownload = false;
    manualUpdate = autoUpdater
      .checkForUpdates()
      .then((result) => (result?.isUpdateAvailable ? result.updateInfo.version : null))
      .catch((error: unknown) => {
        console.error("Falha ao procurar atualização:", error);
        return null;
      });
    return;
  }

  autoUpdater
    .checkForUpdatesAndNotify({
      title: "Atualização pronta",
      body: "A versão {version} do D.E.C.K será instalada quando você fechar o app.",
    })
    .catch((error: unknown) => console.error("Falha ao procurar atualização:", error));
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    // macOS mantém os botões nativos sobre a lateral; nos demais, o app desenha os seus.
    ...(process.platform === "darwin"
      ? { titleBarStyle: "hiddenInset" as const, trafficLightPosition: { x: 15, y: 20 } }
      : { titleBarStyle: "hidden" as const }),
    width: 1280,
    height: 800,
    minWidth: 1100,
    minHeight: 700,
    icon: path.join(__dirname, "../build/icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !app.isPackaged,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "https:") {
        void shell.openExternal(url);
      }
    } catch {
      // Ignore invalid URLs and deny creating a new window.
    }
    return { action: "deny" };
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadURL("app://deck/");
  }

  mainWindow.on("maximize", () => mainWindow?.webContents.send("window:maximized", true));
  mainWindow.on("unmaximize", () => mainWindow?.webContents.send("window:maximized", false));

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

// Projetos abertos por deck://import?file=..., à espera de o renderer buscar.
const pendingImports: string[] = [];
const maxImportBytes = 50 * 1024 * 1024;
let confirmingImport = false;

async function readProjectFile(file: string): Promise<string> {
  const info = await lstat(file);
  if (!info.isFile() || info.size > maxImportBytes) throw new Error("não é um arquivo regular de até 50 MB");
  return readFile(file, "utf8");
}

async function openDeckUrl(url: string) {
  await app.whenReady(); // no macOS o open-url pode chegar antes
  const file = importPathFromUrl(url);
  // Uma confirmação por vez: um clique repetido não importa em dobro e um site não empilha diálogos.
  if (!file || confirmingImport) return;
  confirmingImport = true;
  try {
    if (!mainWindow) createMainWindow();
    const { response } = await dialog.showMessageBox(mainWindow!, {
      type: "question",
      message: "Importar este projeto para o D.E.C.K?",
      detail: file,
      buttons: ["Importar", "Cancelar"],
      defaultId: 1,
      cancelId: 1,
    });
    if (response !== 0) return;
    const text = await readProjectFile(file).catch((error: unknown) => {
      console.error("Falha ao ler o projeto:", error);
      return ""; // texto inválido: o renderer mostra o erro de importação
    });
    pendingImports.push(text);
    mainWindow?.webContents.send("import:ready");
  } finally {
    confirmingImport = false;
  }
}

// No Windows e no Linux o link chega como argumento; no macOS, por open-url.
function openDeckUrlFrom(argv: string[]) {
  const url = argv.find((arg) => /^deck:/i.test(arg));
  if (url) void openDeckUrl(url);
}

// Cada pedido sai da fila uma única vez.
ipcMain.handle("import:take", () => pendingImports.shift() ?? null);

// Safe storage IPC handlers — encrypt/decrypt API keys using OS keychain
ipcMain.handle("safe-storage:encrypt", (_event, plaintext: string): string => {
  if (!safeStorage.isEncryptionAvailable()) return plaintext;
  return safeStorage.encryptString(plaintext).toString("base64");
});

ipcMain.handle("safe-storage:decrypt", (_event, ciphertext: string): string => {
  if (!safeStorage.isEncryptionAvailable()) return ciphertext;
  return safeStorage.decryptString(Buffer.from(ciphertext, "base64"));
});

ipcMain.on("window:minimize", () => mainWindow?.minimize());
ipcMain.on("window:toggle-maximize", () => {
  if (mainWindow?.isMaximized()) mainWindow.unmaximize();
  else mainWindow?.maximize();
});
ipcMain.on("window:close", () => mainWindow?.close());
ipcMain.handle("window:is-maximized", () => mainWindow?.isMaximized() ?? false);

ipcMain.handle("update:manual-version", () => manualUpdate);

app.on("open-url", (event, url) => {
  event.preventDefault();
  void openDeckUrl(url);
});

const isFirstInstance = app.requestSingleInstanceLock();
if (!isFirstInstance) app.quit();

app.on("second-instance", (_event, argv) => {
  if (mainWindow?.isMinimized()) mainWindow.restore();
  mainWindow?.show();
  mainWindow?.focus();
  openDeckUrlFrom(argv);
});

// Nome do .desktop gerado pelo electron-builder; sem o sufixo, o registro do protocolo falha no Linux.
if (process.platform === "linux") app.setDesktopName("deck.desktop");

app.whenReady().then(() => {
  if (!isFirstInstance) return;
  if (app.isPackaged) app.setAsDefaultProtocolClient("deck");
  registerAppProtocol();
  // Sem menu, o macOS perde Cmd+C, Cmd+V e Cmd+Q.
  Menu.setApplicationMenu(
    process.platform === "darwin"
      ? Menu.buildFromTemplate([{ role: "appMenu" }, { role: "editMenu" }, { role: "windowMenu" }])
      : null,
  );
  createMainWindow();
  initAutoUpdater();
  openDeckUrlFrom(process.argv);

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
