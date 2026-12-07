import tailwindcss from "@tailwindcss/vite";

export default defineNuxtConfig({
  compatibilityDate: "2026-12-07",
  ssr: false, // app 100% cliente (Dexie + Electron); o Nuxt entra como base compartilhada
  devtools: { enabled: false },
  css: ["~/assets/css/main.css"],
  components: { dirs: [] }, // os imports são explícitos
  app: {
    head: {
      link: [{ rel: "icon", type: "image/svg+xml", href: "/logo.svg" }],
    },
  },
  vite: { plugins: [tailwindcss()] },
});
