import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  net,
  protocol,
  safeStorage,
  shell,
} from "electron";
import pkg from "electron-updater";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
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

function initAutoUpdater() {
  if (!app.isPackaged) {
    return;
  }

  autoUpdater.checkForUpdatesAndNotify();
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    titleBarStyle: "hidden",
    // ponytail: fundo transparente e símbolo cinza servem aos dois temas; setTitleBarOverlay por IPC se precisar.
    titleBarOverlay: { color: "#00000000", symbolColor: "#8a8f91", height: 56 },
    minWidth: 1100,
    minHeight: 700,
    width: 1280,
    height: 800,
    icon: path.join(__dirname, "../build/icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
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

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

// Safe storage IPC handlers — encrypt/decrypt API keys using OS keychain
ipcMain.handle("safe-storage:encrypt", (_event, plaintext: string): string => {
  if (!safeStorage.isEncryptionAvailable()) return plaintext;
  return safeStorage.encryptString(plaintext).toString("base64");
});

ipcMain.handle("safe-storage:decrypt", (_event, ciphertext: string): string => {
  if (!safeStorage.isEncryptionAvailable()) return ciphertext;
  return safeStorage.decryptString(Buffer.from(ciphertext, "base64"));
});

app.whenReady().then(() => {
  registerAppProtocol();
  Menu.setApplicationMenu(null);
  createMainWindow();
  initAutoUpdater();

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
