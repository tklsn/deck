# Registro de implementação — D.E.C.K. como ferramenta de gestão de requisitos

> Documento técnico das mudanças implementadas nas sessões de setembro/2026.
> Estado verificado: `pnpm run typecheck` limpo, `pnpm run test` 16/16, `vite build` OK.

## Sumário

1. [Contexto e objetivos](#1-contexto-e-objetivos)
2. [Fase 0 — Fundação e segurança](#2-fase--0--fundação-e-segurança)
3. [Fase 1 — Gestão de requisitos](#3-fase--1--gestão-de-requisitos)
4. [Fase 2 — Baselines e diff](#4-fase--2--baselines-e-diff)
5. [Fase 5 — Arquivos de contexto e integração Git](#5-fase--5--arquivos-de-contexto-e-integração-git)
6. [Export e deck Markdown unificado](#6-export-e-deck-markdown-unificado)
7. [Testes unitários e CI](#7-testes-unitários-e-ci)
8. [Modelo de dados consolidado](#8-modelo-de-dados-consolidado)
9. [API IPC do processo principal](#9-api-ipc-do-processo-principal)
10. [Pendências conhecidas](#10-pendências-conhecidas)

---

## 1. Contexto e objetivos

O projeto partiu de um analisador de ideias com geração sequencial de artefatos
(contexto, requisitos, plano, escopo, arquitetura, épicos, histórias, BDD).
O objetivo traçado foi transformá-lo em ferramenta completa de gestão de
requisitos e software, seguindo este plano faseado:

| Fase | Escopo | Status |
| ---- | ------ | ------ |
| 0 | Fundação: typecheck, CI, segurança, recovery, unificação de pipeline | ✅ concluída |
| 1 | Requisitos estruturados + rastreabilidade | ✅ concluída |
| 2 | Ciclo de vida: baselines/diff | ✅ parcial (approvação/auditoria pendentes) |
| 3 | Execução ágil (backlog/kanban/sprint) | ⬜ não iniciada |
| 4 | IA assistente (chat RAG, impacto, validação) | ⬜ não iniciada |
| 5 | Arquivos de contexto + integração Git | ✅ concluída |
| 6 | Integrações externas (Jira/GitHub, backup) | ⬜ não iniciada |

## 2. Fase 0 — Fundação e segurança

### 2.1 Correção de 55 erros de tipo pré-existentes

O baseline real de typecheck tinha 55 erros (uma contagem anterior de "1" era
artefato de cache incremental do `tsconfig.app.tsbuildinfo`). Correções:

- **Índices dinâmicos com string** (`TS7053`): criados tipos nominais de chave
  em `src/core/domain/ArtifactPromptRef.ts` (`ProjectArtifactKey`,
  `EpicArtifactKey`, `ArtifactKey`) e helpers centralizados em
  `src/core/usecases/_shared/Common.ts` (`readArtifactStatus`,
  `readArtifactField`, `setArtifactField`, `contextFromKeys`), que substituíram
  o code duplication de montagem de contexto em 3 usecases.
- **Variância da porta** (`ProjectRepositoryPort`): propriedades do tipo
  mudaram para **assinaturas de método** (bivariância TS), resolvendo erros de
  atribuição de `StarterProject` em `Partial<ProjectBase<S>>`.
- **`project.projectStatus[key]` sem guarda**: `RepositoryAdapter.updateStatus`
  e `EpicsRepositoryAdapter.updateStatus` agora validam a existência do status
  (antes mutavam `undefined!` silenciosamente) e removem mutação redundante.
- **`lang` opcional**: `ArtifactInput.lang` e `langInstruction()` passaram a
  aceitar `undefined` (fallback `pt-BR`).
- **OpenAI SDK v6** (`ChatCompletionMessageToolCall`): narrowing correto com
  `toolCall.type === "function"` em `LocalLLMRepositoryAdapter` (2 locais).
- **`ArtifactJsonRenderer.vue`**: tipos recursivos circulares viraram
  `interface JsonObject`.
- **`baseUrl` deprecated no TS 6**: removido de `tsconfig.app.json` (paths já
  relativos ao tsconfig; alias `@` do Vite cobria runtime).
- Lixos: import/instância `StarterProjectService` sem uso em
  `pages/project/[id]/[artifact].vue`.

### 2.2 Toolchain

- `pnpm-workspace.yaml`: config de build do pnpm 11 (`onlyBuiltDependencies`)
  migrada do campo `pnpm` do `package.json` (warning de ignorar).
- `package.json` scripts: `typecheck` (app + electron), `test`/`test:watch`.
- `package.json` release: **`git push --force` de tags removido**.
- `.env` **removido do versionamento** (`git rm --cached`) + `.gitignore`.

### 2.3 Segurança

- **IPC `http:get-json` (fetch arbitrária com headers) removido** — era código
  morto no renderer e um canal de exfiltração. `ExternalLLMModelsAdapter` usa
  `fetch` direto, sem main.
- **Fallback de criptografia fica visível**: novo `safe-storage:available` IPC;
  tela de Configurações mostra banner âmbar quando o chaveiro do SO não está
  disponível e as chaves estão sendo salvas sem criptografia.
- `safeStorage` loga warning ao criptografar sem availability.

### 2.4 Recovery e cancelamento de jobs

- `src/core/services/recovery.ts`: jobs presos em `DOING` (worker não sobrevive
  a reload/quit) são marcados `FAILURE` — startup (`src/main.ts`) chama
  `resetInterruptedJobs()` antes do `mount`; função compartilhada com o
  cancelamento por projeto (`resetInterruptedJobsForProject`).
- **Pipeline unificada no worker**: `StarterProjectService.createProject` agora
  usa `handleProject()` (worker) em vez de rodar `_fireHandle` no thread da UI —
  fim dos dois caminhos divergentes.
- **Registry de workers** (`Map<projectId, Worker>`): spawn de novo job do
  mesmo projeto termina o anterior; `cancelProject(id)` termina e limpa
  statuses `DOING`; botão **Cancelar** no dashboard durante processamento.

### 2.5 CI

- Novo `.github/workflows/ci.yml`: PR + push na `main` rodam
  `pnpm install --frozen-lockfile`, `pnpm run typecheck`, `pnpm run test`,
  `pnpm run build:web`. (`release.yml` permanece inalterado para tags `v*`.)

## 3. Fase 1 — Gestão de requisitos

### 3.1 Modelo

`src/core/domain/Requirement/Requirement.ts`:

```ts
Requirement {
  id?, projectId, code,          // ex.: "RF-12", único por projeto
  title, description,
  category: functional | non_functional | interface | quality | constraint | custom
  priority: must | should | could | wont   // MoSCoW
  status:   DRAFT | IN_REVIEW | APPROVED | IN_DEVELOPMENT | VERIFIED | OBSOLETE
  version, rationale?, source?: ai | manual | import
}
```

`src/core/domain/Requirement/TraceLink.ts` — aresta genérica de rastreabilidade:
`{projectId, fromType/fromId, toType/toId, kind: implements|verifies|references|derivesFrom}`,
onde tipos incluem `requirement`, `epic`, `userStory`, `artifact`, `contextFile`,
`repository`, `commit` (commit já pensado para a Fase 5/futuro).

Camada hexagonal seguindo o padrão do repo: porta
`ports/Project/RequirementsRepositoryPort.ts`, adaptador Dexie
`adapters/StarterProject/RequirementsRepositoryAdapter.ts` (inclui
`compareRequirementCodes` — agrupa por prefixo e ordena numericamente), usecases
em `usecases/_Requirements/*` e `usecases/Requirements/*`, fachada
`services/requirements.ts` (`RequirementsService`).

### 3.2 Extração do documento (sem custo de LLM)

Descoberta-chave: o artefato `sofia:starter:requirement-document` **já é
gerado como JSON estruturado** via tool-calling (`functional_requirements[]`,
`non_functional_requirements[]` com `id`/`description`/`priority`/`category`).
A extração virou parsing determinístico:

- `usecases/Requirements/ExtractRequirements.ts`: tenta JSON (com regex
  de resgate de objeto embutido); fallback para parsing de Markdown
  (códigos `RF|RNF|RI|RA|RC|RQ|NFR` + `-\d+`); mapeia prioridade
  `alta→must / média→should / baixa→could`; deriva `title` da 1ª sentença.
- `bulkUpsertByCode` torna a extração **idempotente**: re-extrair atualiza e
  incrementa `version` (não duplica). Erros amigáveis em pt-BR quando o
  documento não existe ou não é reconhecido.

### 3.3 Auto-link (cobertura automática)

`usecases/Requirements/AutoLinkRequirements.ts`: varre épicos, user stories
(título, descrição, critérios de aceite, subtasks) em busca de códigos de
requisito citados (`RF-3` etc.) e cria links `implements`
(story→requisito) e propaga (épico→requisito via stories cobertas). Idempotente.
Fluxo único no service: `extractAndLink(projectId)`.

### 3.4 UI — `src/pages/project/[id]/requirements/index.vue`

Rota `/project/:id/requirements` (auto-routing), com:

- **Lista**: CRUD completo (dialog com categoria→sugestão de código via
  `nextCode`, prioridade, status, justificativa), badge de versão, filtros por
  badges de status, indicar sem cobertura (âmbar), botão **Vincular** (dialog
  com checkboxes de épicos e stories).
- **Matriz de rastreabilidade**: tabela requisito × épico com ✅ cobertura.
- Botões: **Extrair do documento** (aparece quando `requirementDocument` está
  SUCCESS) e **Novo requisito**.
- Dashboard (`[id]/index.vue`) ganha o botão **Gerenciar Requisitos**.

## 4. Fase 2 — Baselines e diff

- Dexie **v4**: tabela `baselines` (`id, projectId, createdAt`), snapshot
  completo dos requisitos + `epicCount`/`storyCount` congelados no momento.
- `src/core/services/baselines.ts` (`BaselineService`): `create` (recusa sem
  requisitos), `list` (mais recentes primeiro), `remove`,
  **`diff(baselineId)`** → `{added[], removed[], changed[{before, after,
  fields[]}], unchanged}` comparando código a código os campos
  `description,title,priority,status,category,rationale`.
- UI: aba **Baselines** na página de requisitos — "Congelar estado atual",
  lista com metadados, dialog de diff com badges de contagem e campos alterados.
- Requisito que some do estado atual aparece como `removed` (impacto bruto);
  o *alerta automático ao editar/obsoletar* (parte do plano de Fase 2) segue
  pendente.

## 5. Fase 5 — Arquivos de contexto e integração Git

### 5.1 Processos e isolamento

Todo acesso a disco/git acontece no **main process** (renderer sandboxed),
com dois módulos novos: `electron/ipc-fs.ts` e `electron/ipc-git.ts`,
registrados em `app.whenReady()`.

Política de caminhos (documentada no código):

- Arquivos de contexto vivem no sandbox do projeto:
  `<userData>/projects/<projectId>/context/`; cópias levam nome sanitizado +
  prefixo de sha256; limite 25 MB/arquivo.
- Leitura/exclusão via IPC exige `storedPath` dentro do sandbox (`assertInside`).
- Repo Git: clones em `<userData>/projects/<id>/repos/...`; pastas locais só
  após dialog + `git:check-local` + registro em allowlist da sessão
  (`ALLOWED_LOCAL_PATHS`); `relPath` de leitura/commit normalizado e vetado a
  sair do repo (`..`, absoluto, `.git`).
- **Tokens**: passados por chamada, nunca gravados em disco pelo main; no
  clone o `origin` é reescrito sem credenciais (token embutido na URL não
  persiste em `.git/config`). Persistência no renderer é via
  `safeStorage` (`repo:token:<id>` no localStorage, criptografado).

### 5.2 Ingestão de arquivos (`src/core/services/context_files.ts`)

- `addContextFilesViaDialog`: `deckFs.selectFiles` →
  `copyIntoProject` → sha256 (dedup por hash) → **extração de texto**:
  extensões texto/código via `TextDecoder`; **PDF via `pdfjs-dist`**
  (worker URL do Vite, `?url`, lazy import) — falha degrada para registro sem
  texto com badge "sem texto extraído" na UI (não quebra o app).
- `ContextFileRecord` (Dexie v3): `kind: file | repository`, `storedPath`,
  `sha256`, `repositoryId`, `text`.

### 5.3 Recuperação BM25 (`src/core/services/context_retrieval.ts`)

Implementação própria (~150 linhas, sem deps):

- Chunking por ~1400 chars com corte em parágrafo + overlap de 120.
- Tokenização lowercase, NFD→strip de acentos, termos com 3+ chars.
- BM25 (`k1=1.4`, `b=0.75`), IDF calculado só dos termos da query que ocorrem
  no corpus; top-8 chunks respeitando orçamento de 6000 chars.
- Cache de chunks por `projectId` + chave de `id:updatedAt`.
- `appendProjectContext(projectId, query, context)`: injeta
  `## Documentos de referência do projeto (recuperados por relevância)` no
  **contexto de toda a geração** — artefatos de projeto
  (`BaseHandleStarterProject`), geração de épicos (`HandleProjectEpics`) e
  stories/BDD (`BaseHandleEpicsArtifact`). Envolve tudo em try/catch — retrieval
  nunca derruba uma corrida.

### 5.4 Git (`electron/ipc-git.ts` + `src/core/services/repositories.ts`)

`simple-git` (dependência production — empacotada pelo electron-builder):

| Operação | IPC | Service |
| -------- | --- | ------- |
| Clonar (https/ssh, branch opcional, token https) | `git:clone` | `clone()` |
| Vincular pasta local (dialog + `.git` check + allowlist) | `fs:select-directory` + `git:check-local` + `git:register-local` | `linkLocalFolder()` |
| Branch/remote atual | `git:info` | — |
| Pull (re-injeta token no fetch se salvo) | `git:sync` | `sync()` |
| Log de commits (hash, msg, autor) | `git:log` | `log()` |
| Listar docs textuais do HEAD (`*.md|txt|rst|json|yaml...`, ignora `node_modules/dist/.git/...`, cap 200) | `git:list-docs` | `ingestDocs()` |
| Ler arquivo do HEAD (cap 2 MB) | `git:read-file` | `ingestDocs()` |
| **Commit de arquivos do deck** (sem push) | `git:commit-files` | `commitDeck()` |

`ingestDocs` grava como `ContextFileRecord` com `repositoryId`/`sourcePath` e
deduplica por sha256 do conteúdo (update apenas quando muda → cache BM25
invalidado via `updatedAt`). `remove()` apaga registro + context files do repo
+ token.

### 5.5 UI — `src/pages/project/[id]/contexto.vue`

Rota `/project/:id/contexto` ("Contexto & Git" no dashboard):

- Lista de arquivos de contexto (ícone tipo, tamanho, badge sem-texto, excluir).
- Repositórios: vincular pasta local; dialog de clonar (URL/branch/token com
  explicação de que token vai pro chaveiro); botões por repo **Pull**,
  **Importar docs**, **Exportar deck** e **Excluir**; dialog de log de commits.
- **Exportar deck**: confirma → monta `buildDeckFiles` →
  `git:commit-files` → retorna hash/paths dos arquivos commitados (push continua
  manual). Sem alterações pendentes: "Sem alterações — deck já atualizado".

## 6. Export e deck Markdown unificado

- Novo `src/core/services/deck_markdown.ts`: move `artifactToMarkdown` e
  `epicsToMarkdown` do composable (duplicação ~120 linhas eliminada),
  `slugifyTitle`, `loadProjectDeckData`,
  `buildTraceabilityMarkdown` (tabela da matriz) e `buildDeckFiles` (deck
  completo + matriz em `docs/deck/`).
- `useProjectExport` (download do dashboard) agora inclui a matriz de
  rastreabilidade e usa as funções do serviço.

## 7. Testes unitários e CI

Vitest (`vitest.config.ts`, environment node, alias `@`) + 16 testes:

| Arquivo | Cobre |
| ------- | ----- |
| `usecases/Requirements/__tests__/ExtractRequirements.test.ts` | parsing JSON estruturado, fallback Markdown, idempotência com bump de versão, erros amigáveis |
| `services/__tests__/context_retrieval.test.ts` | BM25: sem contexto, ranking por termos, enriquecimento/não-enriquecimento, `appendProjectContext` nunca lança |
| `services/__tests__/deck_markdown.test.ts` | `artifactToMarkdown` (JSON + fallback md), `slugifyTitle` |
| `adapters/StarterProject/__tests__/compareRequirementCodes.test.ts` | agrupamento por prefixo + ordem numérica |
| `usecases/_shared/__tests__/Common.test.ts` | `contextFromKeys`, `readArtifactStatus`, `setArtifactField` |

Helpers: `src/core/__tests__/helpers/InMemoryRequirementsRepository.ts`
(implementa a porta em memória; versiona no `bulkUpsertByCode` como o
adaptador real). Mocks de Dexie com `vi.mock` + `vi.hoisted`. Etapa
`pnpm run test` no `ci.yml`.

## 8. Modelo de dados consolidado

```
StarterProjectDB (Dexie)
 v1–v2 (existentes)
   starterProjects 'id, userId'
   starterProjectStatuses 'id, &projectId'        + recovery DOING→FAILURE no startup
   starterProjectEpics 'id, projectId'
   starterProjectEpicStatuses 'id, &epicId'
   starterProjectUserStories 'id, epicId'
 v3 (nova)
   requirements        'id, projectId, [projectId+code], [projectId+status]'
   traceLinks          'id, projectId, [fromType+fromId], [toType+toId]'
   contextFiles        'id, projectId, [projectId+sha256]'   // text: corpo extraído
   repositories        'id, projectId'
 v4 (nova)
   baselines           'id, projectId, createdAt'            // snapshot de requisitos
```

Disco (app userData):

```
<userData>/projects/<projectId>/
  context/<sha-prefix>-<arquivo>     // cópias de arquivos de contexto
  repos/<nome>-<ts>                  // clones (origin sem credenciais)
```

localStorage: `provider_settings:apiKey:*` (safeStorage), `repo:token:<id>`
(safeStorage).

## 9. API IPC do processo principal

`window.electronAPI`: `encryptString`, `decryptString`, **`isStorageEncrypted`** (novo).
`window.deckFs` (novo): `selectFiles`, `copyIntoProject`, `readProjectFile`,
`deleteProjectFile`, `selectDirectory`.
`window.deckGit` (novo): `clone`, `checkLocal`, `registerLocal`, `sync`,
`log`, `info`, `listDocs`, `readFile`, `commitFiles`.
Tipos em `src/electron.d.ts`; exposição via `contextBridge`
(`electron/preload.ts`), `contextIsolation: true`, `sandbox: true` inalterados.

## 10. Pendências conhecidas

Funcional (do plano):

- Fase 2: workflow de aprovação (revisores, comentários, auditoria),
  `ChangeRequest`, alerta automático de impacto ao editar/obsoletar requisito.
- Fase 3: backlog, kanban, sprints, atribuições (modelo `TaskStatus` existe).
- Fase 4: chat com o projeto reaproveitando `buildContextBlock`; análise de
  impacto e validação de cobertura por IA.
- Fase 6: Jira/GitHub Issues, backup/restore JSON do projeto.
- UI de vínculo commit↔requisito (tipos já existem; commit com código de
  requisito na mensagem é o caminho previsto).
- Botão cancelar na tela de épicos (só no dashboard hoje).

Qualidade/segurança:

- Smoke test manual dos fluxos novos (extração, BM25 no worker, commit de
  deck, clonamento com token).
- Nada do que foi feito aqui está commitado (58 arquivos).
- ESLint/formatting ainda ausente; domínio morto legado
  (`User`, `BillingProfile`, …) não removido; nomes "Synomilia"/"sofia:"
  persistem (compatibilidade com prompt registry).
- Builds de release continuam sem code signing (macOS/Windows).
- Extração de PDF usa worker do pdfjs via asset URL do Vite — confirmar em
  ambiente de produção empacotado (`file://`); fallback já degrada com aviso.
