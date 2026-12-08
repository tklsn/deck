import { fileURLToPath } from "node:url";
import ptBR from "./app/lib/i18n/pt-BR.ts";
import tailwindcss from "@tailwindcss/vite";

const fobos = new URL("./runtime/components", import.meta.resolve("@tklsn/fobos"));

export default defineNuxtConfig({
  alias: { "#fobos-components": fileURLToPath(fobos) },
  runtimeConfig: {
    public: {
      fobos: {
        locale: "pt-BR",
        messages: {
          "pt-BR": {
            close: ptBR.close,
            toc: ptBR.documentContents,
            previous: ptBR.previous,
            next: ptBR.next,
            pagination: ptBR.documentNavigation,
          },
        },
      },
    },
  },
  compatibilityDate: "2026-12-07",
  ssr: false, // app 100% cliente (Dexie + Electron); o Nuxt entra como base compartilhada
  devtools: { enabled: true },
  css: ["~/assets/css/main.css"],
  components: { dirs: [] }, // os imports são explícitos
  app: {
    head: {
      link: [{ rel: "icon", type: "image/svg+xml", href: "/logo.svg" }],
    },
  },
  vite: { plugins: [tailwindcss()], resolve: { dedupe: ["vue"] } },
});
