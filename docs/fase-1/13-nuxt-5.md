# 13 · Migração para Nuxt 5 (`fase1/13-nuxt-5`)

Estudo e decisões: `relatorios/estudo-nuxt5.md`. App 100% cliente (`ssr: false`); o Nuxt entra como base e estrutura compartilhada com os outros projetos.

## O que mudou
- `nuxt: npm:nuxt-nightly@5x` e `nitro` fixado como no `castor` (em `devDependencies`: só o build usa, o instalador não os carrega). `vite` e `@vitejs/plugin-vue` saíram. `vue ^3.5.46` e `vue-router ^5.5.1` (peers exigidos pelo Nuxt 5).
- `src/` virou `app/`; `vite.config.ts`, `index.html`, `main.ts`, `router.ts` e os tsconfigs de app/node foram substituídos por `nuxt.config.ts`, `app/app.vue`, `app/layouts/default.vue`, `app/plugins/api-keys.client.ts` e `app/router.options.ts` (hash fora do dev).
- Páginas no padrão pasta/`index` (URLs iguais); imports relativos das páginas viraram `@/`.
- Electron: o Nuxt gera caminhos absolutos (`/_nuxt/…`) e descarta `baseURL: "./"`, então o `file://` não serve. `electron/main.ts` agora serve `.output/public` pelo protocolo `app://deck/` (`ponytail:` no código). `scripts/electron-dev.mjs` sobe o `nuxt dev` em vez do Vite.
- `build:web` = `nuxt generate`; `electron-builder.files` aponta para `.output/public`.

## Conferido
- `pnpm test`: 50 de 50.
- `nuxt generate` e `pnpm app:dir` terminam sem erro.
- AppImage desempacotado aberto no Linux (Wayland), lido pelo DevTools remoto: carrega `app://deck/#/`, sidebar e tela inicial renderizam, `#/settings` navega, título "D.E.C.K.".
- `nuxt typecheck`: 7 erros (a contagem antiga era 33), em `ArtifactJsonRenderer` e nos adapters `StarterProject`. Não mexi neles.

## Não testado
- `pnpm electron:dev` (script novo, nunca rodado), Windows e macOS, instaladores completos (`pnpm build`), auto-update.
- Fluxo de geração, importar/exportar e Dexie com dados reais no app empacotado.
- O app abriu uma vez; `indexedDB.databases()` vinha vazio por não haver projeto.

## Achado que já existia (não é da migração)
`window.electronAPI` fica `undefined` no app empacotado: `dist-electron/preload.js` sai em ESM (`import`) e o preload com `sandbox: true` não carrega ESM. Mesmo código na `main`. Na prática as chaves de API caem no armazenamento sem cifra. Corrigir é decisão à parte (emitir o preload em CJS).

## Deploy
Quem clonar precisa de `pnpm install` (roda `nuxt prepare`). O `GITHUB_TOKEN` do `.npmrc` apareceu como aviso no electron-builder; sem ele, o `@tklsn/generation-core` não instala.
