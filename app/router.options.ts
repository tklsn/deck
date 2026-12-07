import type { RouterConfig } from "@nuxt/schema";

// Electron carrega o build por file://, onde só o hash funciona.
export default {
  hashMode: !import.meta.dev,
} satisfies RouterConfig;
