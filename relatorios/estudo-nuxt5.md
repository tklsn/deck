# Estudo: migrar o D.E.C.K para Nuxt 5

**O que li:** `deck/` (vite, router, `electron/`, `scripts/electron-dev.mjs`, páginas, `featureFlags`, tsconfigs, vitest), o plugin `tklsn/agents` (skills `engenharia`, `filosofia`, `fluxo`) e o `castor/` como referência de Nuxt 5 na org. Li o guia de upgrade do Nuxt 5 (nuxt.com/docs/5.x), mas o fim da seção "Nitro v2 Compatibility" veio truncado.
**O que não fiz:** nenhum código foi alterado, nada foi instalado e nenhum build foi rodado. Tudo abaixo é leitura, a não ser onde diz "verificado".

## Resultado

Dá para migrar, e o desenho é pequeno: o D.E.C.K é uma SPA sem servidor (Dexie no navegador, chave de API no Electron), então vira Nuxt com `ssr: false` + `nuxt generate`. O Nitro quase não entra.

O custo e o risco estão em dois pontos:
1. **Nuxt 5 não tem versão estável.** O guia diz "Nuxt 5 is still in development" e "still working on Nitro v3 integration".
2. **O Electron carrega o build por `file://`.** Isso precisa de um teste prático antes de qualquer decisão (ver "Spike").

## Padrão `tklsn/agents` (o que a `engenharia` pede)

- Nuxt 5 nightly, pnpm, Tailwind 4, zod, vee-validate.
- Páginas e rotas: pasta com o nome + `index.vue`, sem exceção para parâmetro. Única exceção: página-pai com `<NuxtPage />`.
- Não trocar versão pedida: mostrar a opção (nightly/RC) e perguntar.
- Atalho com limite conhecido leva `ponytail:`.
- Como o `castor` faz (verificado no `package.json`): `"nuxt": "npm:nuxt-nightly@5x"`, `"nitro": "3.0.261103-rc"`, `vue-router ^5.3.1`, `nuxt prepare` no `postinstall`, tsconfig raiz só com `references` para `.nuxt/tsconfig.*.json`, `@tailwindcss/vite` em `vite.plugins`.

## Estado de lançamento (verificado em 2026-12-07)

- `npm view nuxt dist-tags`: `latest` = 4.7.1. Não existe tag 5 no pacote `nuxt`.
- `npm view nuxt-nightly dist-tags`: `5x` = `5.0.0-2612061958-52f2752`. É a que o `castor` usa.
- A página do canal nightly manda usar `nuxt-nightly@latest`, mas avisa que `latest` ainda acompanha o ramo v4. Use `@5x`.
- Requisitos do Nuxt 5: Node `^22.22.0`, `^24.15.0` ou `>=26`; Vite 8; `vue-router` 5; Nitro v3.
- O D.E.C.K **já está** em Vite `^8.3.0` e `vue-router ^5.3.1`. Esses dois itens não pesam.
- Não verificado: a versão de Node local e a do CI/electron-builder. Conferir antes.
- Não encontrei `future.compatibilityVersion: 5` no guia, então não dá para ensaiar a migração pelo Nuxt 4 com essa flag.

## Mapa de migração

| Hoje | Depois | Observação |
|---|---|---|
| `vite.config.ts` (vue, vueJsx, tailwind, `VueRouter`) | `nuxt.config.ts`: `ssr: false`, `vite.plugins: [tailwindcss()]`, `css: ["~/assets/css/main.css"]` | Nuxt já traz Vue e o roteador. No Nuxt 5 o plugin JSX é opcional e instalado sob demanda; o `Roadmap.tsx` continua funcionando (a confirmar no spike). |
| `index.html`, `src/main.ts`, `src/router.ts` | `app/app.vue` + `app.head` (favicon, título) | `document.title = appName` vira `useHead`. |
| `src/App.vue` (sidebar + `RouterView`) | `app/layouts/default.vue` + `<NuxtPage />` | `loadApiKeysFromStorage()` no `onMounted` vira plugin só de cliente. |
| `src/` | `app/` (padrão do castor) | Alternativa mais barata: `srcDir: "src"`. Foge do padrão. O alias `@/` continua valendo (o Nuxt já aliasa `@` e `~` para o `srcDir`; inferido). |
| `src/pages/*` e `vue-router/auto-routes`, `route-map.d.ts`, plugins Volar do `tsconfig.json` | `app/pages/*` com typed pages do Nuxt | Remover `route-map.d.ts` e `vueCompilerOptions`. |
| `createWebHistory()` em dev, `createWebHashHistory()` em produção | `app/router.options.ts` com `hashMode` em produção | Necessário no `file://`. No Nuxt 5 o roteamento passa a diferenciar maiúsculas de minúsculas: não afeta, as URLs já são minúsculas. |
| `import.meta.env.VITE_FEATURE_THE_DECK` | manter | O Nuxt usa Vite, então deve continuar (inferido; checar no spike). |
| `base: "./"` | `app.baseURL: "./"` e `app.buildAssetsDir` | Ponto de maior risco, ver spike. |
| `vitest.config.ts` própria, alias `@` → `src` | manter, trocando o alias para `app` | Não precisa de `@nuxt/test-utils`: os testes são de `core/` (Dexie, geração), sem componentes Nuxt. |
| `tsconfig.app.json`, `tsconfig.node.json` | `references` para `.nuxt/tsconfig.*.json` | `tsconfig.electron.json` fica como está. O Nuxt 5 ignora `baseUrl` nos tsconfigs gerados. |
| `components.json` (shadcn-vue) | trocar `css` e os aliases para `~/` | A estrutura `components/ui/*` não muda. |
| `package.json` | tirar `vite`, `@vitejs/plugin-vue`; pôr `nuxt: npm:nuxt-nightly@5x`, `nitro` fixado como no castor; `postinstall: nuxt prepare`; `build:web` → `nuxt generate` | `vue-router` e `vue` ficam, agora como peers exigidos. |
| `pnpm-workspace.yaml` (`minimumReleaseAgeExclude`) | incluir `nuxt-nightly` e `nitro` | Nightly sai todo dia e esbarra na idade mínima de release (inferido pela regra que já existe para `@tklsn/*`). |
| `electron/main.ts`: `loadFile("dist/index.html")`; `electron-builder.files: dist/**` | apontar para `.output/public` (saída do `generate`) | Atualizar também o `build.files`. |
| `scripts/electron-dev.mjs` (`createServer` do Vite + `VITE_DEV_SERVER_URL`) | subir `nuxt dev` e passar a URL ao Electron | É o script que mais muda; hoje depende da API do Vite. |

**Páginas a renomear** para o padrão pasta/`index` (as 8 páginas; as URLs não mudam):

- `index.vue` fica como está.
- `roadmap.vue` → `roadmap/index.vue`.
- `settings.vue` → `settings/index.vue`. Só vira página-pai com `<NuxtPage />` se houver subpáginas.
- `project/create.vue` → `project/create/index.vue`.
- `project/[id]/index.vue` fica.
- `project/[id]/[artifact].vue` → `project/[id]/[artifact]/index.vue`.
- `project/[id]/epics/index.vue` fica.
- `project/[id]/epics/[epicId].vue` → `project/[id]/epics/[epicId]/index.vue`.

Os 8 arquivos que usam `useRoute`, `useRouter` ou `RouterLink` seguem funcionando. Os nomes de rota tipados mudam (typed pages do Nuxt), então os `router.push({ name })` precisam de conferência.

## O que não entra

- **Nitro v3 e `server/`.** O D.E.C.K não tem servidor. Os breaking changes de Nitro v3 do guia (h3 v2, `useStorage`→`useKV`, route rules) não se aplicam. Não vamos criar `server/` nem hexagonal nesta tarefa. A arquitetura de `src/core/` (ports/adapters/domain) fica como está.
- **Fobos no lugar do shadcn-vue.** O padrão diz que o design system é o `@tklsn/fobos`, mas trocar os componentes é outro trabalho e muda a tela. Fica como pergunta.
- **Oxlint/oxfmt/husky como no castor.** Não foi pedido.

## Spike (primeira coisa a fazer, descartável)

Objetivo: provar que o app gerado abre no Electron empacotado. Passos:

1. Branch `fase1/13-nuxt-5` a partir da `main`.
2. `nuxt.config.ts` mínimo com `ssr: false`, `app.baseURL: "./"` e `router.options` em hash; mover `src/` para `app/`.
3. `nuxt generate` e `pnpm app:dir`; abrir o AppImage.
4. Conferir: os assets (`/_nuxt/...`) carregam por `file://`, o hash router navega, o Dexie persiste, `safeStorage` cifra a chave, `Roadmap.tsx` renderiza.

Se o passo 4 falhar em assets, o fallback conhecido é registrar um protocolo `app://` no Electron. É uma mudança maior em `electron/main.ts`, e eu a marcaria com `ponytail:`.

## Ordem das tarefas (depois do spike aprovado)

1. Dependências, `nuxt.config.ts`, `app.vue`, layout, plugin de chaves, `router.options.ts`.
2. Mover `src/` → `app/` e renomear as páginas.
3. tsconfig, vitest (alias), `components.json`.
4. Electron: `main.ts`, `electron-dev.mjs`, `build.files`.
5. README e `CHANGELOG`/registro em `docs/fase-1/`.

Teste de cada etapa: `pnpm test`, `vue-tsc` (os 33 erros antigos vieram da geração legada, já removida na tarefa 12; contar de novo), `pnpm app:dir` e smoke manual no Electron. Provedores de IA simulados, como nos testes atuais.

## Riscos

- Nightly muda todo dia. Fixar a versão exata no lockfile e só atualizar de propósito. O risco em produção é menor do que parece: o Nuxt entra só no build, e o usuário recebe HTML/JS estático. Mas um bug do nightly no bundle chega ao instalador.
- Auto-update (`electron-updater`) e o release v1.11.0 não devem sair com uma migração junto. Recomendo separar: primeiro o release já planejado, depois a migração.
- O guia ainda muda ("this page changes as further work lands"). Reler antes de começar.
- Seção "Nitro v2 Compatibility" do guia não lida por inteiro; irrelevante enquanto não houver `server/`.

## Perguntas ao usuário (com recomendação)

1. **Qual Nuxt?** (a) Nuxt 5 nightly `@5x`, igual ao castor; (b) Nuxt 4.7 estável; (c) ficar em Vite puro.
   **Recomendo (a)**, já que o padrão pede Nuxt 5, mas só em branch de spike. Não merge até o spike passar no Electron empacotado. Se preferir estabilidade para os instaladores, (b) tem o mesmo mapa de migração; a diferença é o `nuxt` no `package.json`.
2. **Vale migrar um app sem servidor?** O ganho é convergência (mesma estrutura de pastas, auto-imports, typed pages, mesma stack dos outros projetos), não funcionalidade. Se o objetivo for só funcionalidade, (c) é o mais simples. **Recomendo seguir se a meta é unificar o time**, e dizer isso no PR.
3. **`src/` → `app/` ou `srcDir: "src"`?** Recomendo `app/`, como o padrão.
4. **Renomear as páginas para pasta/`index` junto?** Recomendo sim, na mesma tarefa: é só `git mv` e as URLs não mudam.
5. **Fobos no lugar do shadcn-vue**: entra agora ou depois? Recomendo depois, em tarefa própria.
6. **Ordem com o release v1.11.0**: recomendo lançar a v1.11.0 antes, pelo Vite atual.
