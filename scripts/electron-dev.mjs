import electronPath from "electron";
import { spawn, spawnSync } from "node:child_process";
import process from "node:process";

const PORT = 5173;
const url = `http://localhost:${PORT}`;
const shell = process.platform === "win32";

const tsc = spawnSync("pnpm", ["exec", "tsc", "-p", "tsconfig.electron.json"], {
  stdio: "inherit",
  shell,
});
if (tsc.status !== 0) process.exit(tsc.status ?? 1);

const nuxt = spawn("pnpm", ["exec", "nuxt", "dev", "--port", String(PORT)], {
  stdio: "inherit",
  shell,
});
nuxt.once("exit", (code) => process.exit(code ?? 0));

// Espera o servidor do Nuxt responder antes de abrir a janela.
for (let i = 0; i < 120; i++) {
  if (
    await fetch(url).then(
      (r) => r.ok,
      () => false,
    )
  )
    break;
  await new Promise((r) => setTimeout(r, 500));
}

const electronProcess = spawn(electronPath, ["."], {
  stdio: "inherit",
  env: { ...process.env, VITE_DEV_SERVER_URL: url },
});

electronProcess.once("exit", (code) => {
  nuxt.kill();
  process.exit(code ?? 0);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => electronProcess.kill(signal));
}
