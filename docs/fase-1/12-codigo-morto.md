# 12 — Código morto

Depois do PR #23, a geração passou a ser feita pelo `@tklsn/generation-core`, mas a geração antiga continuou no repositório. Esta tarefa remove o que nenhum ponto de entrada usa mais.

## Como foi verificado
- Grafo de imports a partir das entradas do app. Entram:
  - `src/main.ts`, `App.vue` e `router.ts`;
  - todas as páginas em `src/pages`;
  - o worker, via `new URL(..., import.meta.url)`;
  - `electron/main.ts` e `electron/preload.ts`.

  São resolvidos imports relativos e o alias `@/`.
- Antes de cada remoção: grep pelo nome de cada arquivo em `src/`, `electron/`, `scripts/` e configs. Nenhum arquivo vivo apontava para eles.
- O que só os testes usavam era a geração antiga, comparada pelo `equivalence.test.ts`. Antes de remover esse teste foi criado `src/core/services/prompts.test.ts`, um snapshot dos prompts v1, das tools e da ordem dos passos do pacote. O snapshot foi gerado com o teste de equivalência ainda passando, ou seja, igual à geração antiga. Se uma atualização do generation-core mudar prompts ou tools, esse teste falha.

## O que saiu
| Commit | Conteúdo |
|---|---|
| `refactor: remove a geração antiga ...` | usecases `Starter/*` (Base, HandleProject, Epics, BDD, histórias), `Chat/*`, quatro usecases de `_Project` sem uso, `createLLMAdapter`, `OpenAICompatibleAdapter`, `LLMSToolEngineAdapter`, `LocalSynomilia*`, `ArtifactEpicEngineAdapter`, `StarterProjectToolDeclarations`, `types/tool`, `domain/Prompt`, portas `LLMSEngineRepository`, `LLMsToolsEngine` e `PromptEngineRepository`, `services/artifact_generation.ts`, `prompts.ts` (raiz, 78 KB) e `equivalence.test.ts` |
| `refactor: remove tipos de domínio órfãos ...` | `ArtifactInput`, `BillingProfile`, `ChatMessage`, `CreditsOrder`, `IntegrationAccount(Provider)`, `OAuthProfile`, `Profile`, `User`, `types/MultiPart` |
| `refactor: remove as referências de prompt ...` | `_artifactsPromptRef`, `getArtifactPromptRef` e `getArtifactPromptRefByKeyOnProject` no `ArtifactEngineAdapter` e na porta, e `domain/ArtifactPromptRef` (a ordem dos passos agora é o `DOCUMENT_STEPS` do pacote) |
| `fix(electron): remove a ponte http:get-json ...` | IPC `http:get-json` (`electron/main.ts`, `preload.ts`, `electron.d.ts`). Nada a chamava, e ela fazia GET em qualquer URL que o renderer mandasse, o que fere a regra de IPC da tklsn. A listagem de modelos usa `fetch` direto do renderer. |

## Verificação
- `pnpm test`: 30 de 30 testes passaram.
  - Saíram os 18 testes de equivalência e entraram 10 de snapshot (11 snapshots).
  - 38 − 18 + 10 = 30.
- `vue-tsc --noEmit --ignoreDeprecations 6.0`: os erros caíram de 33 para 8. Os 25 que saíram estavam no código removido. Os 8 que ficaram já existiam: `ArtifactJsonRenderer.vue`, os adapters de repositório de `StarterProject` e `[artifact].vue`.
- `tsc -p tsconfig.electron.json`: 0 erros. `pnpm build:main` passou.
- `vite build` passou.

## Pendências
- `ofetch` está no `package.json` e não é usado nem no `main`. Removê-lo com o pnpm desta sessão (10.28) reescreveria o lockfile inteiro. Melhor rodar `pnpm remove ofetch` na máquina de quem mantém o lockfile.
- Os 8 erros de tipo que restam e o aviso de `baseUrl` obsoleto no `tsconfig.app.json` (TS 6) ficam para outra tarefa.
