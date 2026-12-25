// Ponte entre o @tklsn/generation-core e o IndexedDB (Dexie) do D.E.C.K.
// O pacote gera; este arquivo carrega o projeto do Dexie para o estado do pacote
// e grava de volta cada mudança, no mesmo formato de antes (as telas não mudam):
// no Dexie, documentos e BDD são string JSON; no estado do pacote, objetos.
import {
  DOCUMENT_KINDS,
  ExportV1Schema,
  InvalidExportError,
  createState,
  exportProject,
  importProject,
  retryArtifact,
  runPipeline,
  type AIStatus,
  type DocumentKind,
  type Epic,
  type PipelineOptions,
  type PipelineState,
  type Provider,
} from "@tklsn/generation-core";
import { createLLMProvider, isLocal, isProviderId } from "../adapters/LLMsManagement/providers";
import { starterProjectDB as db } from "../database/StarterProjectDB";
import type { GenerationErrorInfo } from "../domain/GenerationErrorInfo";
import type { GenerationTarget } from "../domain/GenerationTarget";
import type { TaskStatus } from "../domain/TaskStatus";
import { describeGenerationError } from "./generation_errors";
import { getApiKey, getBaseUrl, getGenerationSettings, type GenerationSettings } from "./provider_settings";
import { supportContext } from "./support_context";

// Modelo padrão que o deck usava quando o projeto não tinha modelo.
const DEFAULT_MODEL = "openai/gpt-4o-mini";
const PROGRESS_FLUSH_MS = 300;
const STATUS_KEYS = [...DOCUMENT_KINDS, "epics"] as const;

const byCreatedAt = <T extends { createdAt?: Date }>(a: T, b: T) =>
  new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime();

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Lê o JSON de um documento ou BDD guardado em string, com a folga da 0.1.4 (cercado por ``` ou por texto).
 * De propósito não valida o formato nem usa `parseDocuments`: dado antigo (ex.: `priority: "Alta"`) não bate
 * no zod estrito, e o pipeline só serializa o objeto no contexto.
 */
function readJson(text: string): Record<string, unknown> | undefined {
  for (const candidate of [text, text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)]) {
    try {
      const value: unknown = JSON.parse(candidate);
      if (isObject(value)) return value;
    } catch {
      // Não é JSON: tenta o próximo trecho.
    }
  }
  return undefined;
}

/**
 * String guardada -> valor do estado. Texto ilegível fora de SUCCESS é parcial do streaming: fica de fora.
 * Em SUCCESS é conteúdo do usuário (ex.: Markdown) e segue como string: o pacote a aceita no contexto em
 * runtime, mesmo com o tipo pedindo objeto (daí o cast em quem chama).
 */
function readContent(text: string | undefined, status: AIStatus | undefined) {
  if (!text) return undefined;
  return readJson(text) ?? (status === "SUCCESS" ? text : undefined);
}

/** Valor do estado -> string do Dexie. Se o texto guardado já diz o mesmo, fica como está. */
function writeContent(value: unknown, stored: string | undefined): string {
  if (typeof value === "string") return value;
  const text = JSON.stringify(value);
  return stored && JSON.stringify(readJson(stored)) === text ? stored : text;
}

/** Lê o projeto do Dexie no formato do pacote. */
export async function loadState(projectId: string): Promise<PipelineState> {
  const project = await db.starterProjects.get(projectId);
  if (!project) throw new Error(`Project with id ${projectId} not found`);

  const status = await db.starterProjectStatuses.where("projectId").equals(projectId).first();
  const epics = (await db.starterProjectEpics.where("projectId").equals(projectId).toArray()).sort(byCreatedAt);

  const state = createState({
    id: project.id,
    title: project.title,
    prompt: project.prompt,
    language: project.lang,
    provider: project.provider,
    model: project.model,
  });
  state.createdAt = new Date(project.createdAt ?? Date.now()).toISOString();
  if (project.usage) state.usage = { ...project.usage };
  if (project.support) state.support = project.support;
  if (project.source) state.source = project.source;
  if (project.extras) state.extras = project.extras;

  for (const kind of DOCUMENT_KINDS) {
    const content = readContent(project[kind], status?.[kind]);
    if (content !== undefined) (state.documents as Record<string, unknown>)[kind] = content;
  }
  for (const key of STATUS_KEYS) {
    if (status?.[key]) state.status[key] = status[key];
  }
  for (const [key, reason] of Object.entries(status?.errors ?? {})) state.errors[key] = reason.title;

  for (const epic of epics) {
    const epicStatus = await db.starterProjectEpicStatuses.where("epicId").equals(epic.id).first();
    const stories = (await db.starterProjectUserStories.where("epicId").equals(epic.id).toArray()).sort(byCreatedAt);
    const bdd = readContent(epic.bdd, epicStatus?.bdd) as Epic["bdd"];
    state.epics.push({
      id: epic.id,
      name: epic.name,
      description: epic.description,
      features: epic.features ?? [],
      ...(bdd !== undefined ? { bdd } : {}),
      ...(epic.priorities ? { priorities: epic.priorities } : {}),
      ...(epic.extras ? { extras: epic.extras } : {}),
      status: {
        ...(epicStatus?.bdd ? { bdd: epicStatus.bdd } : {}),
        ...(epicStatus?.userStories ? { userStories: epicStatus.userStories } : {}),
      },
      userStories: stories.map((s) => ({
        id: s.id,
        title: s.title,
        description: s.description,
        acceptanceCriteria: s.acceptanceCriteria,
        subtasks: s.subtasks,
        ...(s.priority ? { priority: s.priority } : {}),
        ...(s.status ? { progress: s.status } : {}),
      })),
    });
  }
  return state;
}

/**
 * Grava o estado no Dexie. Projeto já existente: só o conteúdo gerado e os status
 * (título, prompt, provedor e modelo continuam os do registro, que o usuário pode
 * ter mudado durante a geração). Histórias mantêm campos que o usuário editou (status).
 */
export async function saveState(
  state: PipelineState,
  userId = "local",
  reasons: Record<string, GenerationErrorInfo> = {},
  requireExisting = false,
): Promise<void> {
  const tables = [
    db.starterProjects,
    db.starterProjectStatuses,
    db.starterProjectEpics,
    db.starterProjectEpicStatuses,
    db.starterProjectUserStories,
  ];
  await db.transaction("rw", tables, async () => {
    const now = new Date();
    const existing = await db.starterProjects.get(state.id);
    if (requireExisting && !existing) return;

    const docs: Partial<Record<DocumentKind, string>> = {};
    for (const kind of DOCUMENT_KINDS) {
      const value = state.documents[kind];
      // Em DOING o campo guarda o texto parcial do streaming; não apaga.
      if (value !== undefined) docs[kind] = writeContent(value, existing?.[kind]);
      else if (state.status[kind] === "DOING" && existing?.[kind]) docs[kind] = existing[kind];
    }
    const {
      expandedPrompt: _a,
      requirementDocument: _b,
      projectPlan: _c,
      projectScope: _d,
      projectArchitecture: _e,
      ...base
    } = existing ?? {
      id: state.id,
      userId,
      title: state.title,
      prompt: state.prompt,
      lang: state.language,
      provider: state.provider,
      model: state.model,
      createdAt: new Date(state.createdAt),
    };
    await db.starterProjects.put({
      ...base,
      ...docs,
      ...(state.usage ? { usage: state.usage } : {}),
      ...(state.support ? { support: state.support } : {}),
      ...(state.source ? { source: state.source } : {}),
      ...(state.extras ? { extras: state.extras } : {}),
      updatedAt: now,
    });

    const status = await db.starterProjectStatuses.where("projectId").equals(state.id).first();
    await db.starterProjectStatuses.put({
      ...status,
      ...(state.status as Record<string, AIStatus>),
      // Só os motivos de artefatos que ainda estão com erro no estado.
      errors: Object.fromEntries(
        Object.keys(state.errors).flatMap((key) => (reasons[key] ? [[key, reasons[key]]] : [])),
      ),
      id: status?.id ?? crypto.randomUUID(),
      projectId: state.id,
      createdAt: status?.createdAt ?? now,
      updatedAt: now,
    });

    // Épicos que não estão mais no estado (ex.: épicos refeitos) saem com status e histórias.
    const keep = new Set(state.epics.map((e) => e.id));
    for (const old of await db.starterProjectEpics.where("projectId").equals(state.id).toArray()) {
      if (keep.has(old.id)) continue;
      await db.starterProjectEpicStatuses.where("epicId").equals(old.id).delete();
      await db.starterProjectUserStories.where("epicId").equals(old.id).delete();
      await db.starterProjectEpics.delete(old.id);
    }

    for (const [i, epic] of state.epics.entries()) {
      const oldEpic = await db.starterProjectEpics.get(epic.id);
      // createdAt crescente preserva a ordem gerada (a listagem ordena por ele).
      const createdAt = oldEpic?.createdAt ?? new Date(now.getTime() + i);
      await db.starterProjectEpics.put({
        id: epic.id,
        projectId: state.id,
        name: epic.name,
        description: epic.description,
        features: epic.features,
        bdd: epic.bdd === undefined ? undefined : writeContent(epic.bdd, oldEpic?.bdd),
        ...(epic.priorities ? { priorities: epic.priorities } : {}),
        ...(epic.extras ? { extras: epic.extras } : {}),
        createdAt,
        updatedAt: now,
      });

      const epicStatus = await db.starterProjectEpicStatuses.where("epicId").equals(epic.id).first();
      await db.starterProjectEpicStatuses.put({
        ...epicStatus,
        id: epicStatus?.id ?? crypto.randomUUID(),
        epicId: epic.id,
        bdd: epic.status.bdd ?? "PENDING",
        userStories: epic.status.userStories ?? "PENDING",
        createdAt: epicStatus?.createdAt ?? now,
        updatedAt: now,
      });

      const oldStories = new Map(
        (await db.starterProjectUserStories.where("epicId").equals(epic.id).toArray()).map((s) => [s.id, s]),
      );
      const storyIds = new Set(epic.userStories.map((s) => s.id));
      for (const id of oldStories.keys()) if (!storyIds.has(id)) await db.starterProjectUserStories.delete(id);
      for (const [j, story] of epic.userStories.entries()) {
        // A geração nunca altera uma história (refazer cria ids novos): a que já existe fica como o usuário deixou.
        if (oldStories.has(story.id)) continue;
        await db.starterProjectUserStories.put({
          ...(story.progress ? { status: story.progress satisfies TaskStatus } : {}),
          ...(story.priority ? { priority: story.priority } : {}),
          id: story.id,
          epicId: epic.id,
          title: story.title,
          description: story.description,
          acceptanceCriteria: story.acceptanceCriteria,
          subtasks: story.subtasks,
          createdAt: new Date(now.getTime() + j),
          updatedAt: now,
        });
      }
    }
  });
}

const providerIdOf = (state: PipelineState) => (isProviderId(state.provider) ? state.provider : "ollama");

function providerFor(state: PipelineState, settings: GenerationSettings) {
  const id = providerIdOf(state);
  return createLLMProvider(id, {
    apiKey: isLocal(id) ? null : getApiKey(id),
    baseURL: getBaseUrl(id),
    compact: settings.profile === "compact",
  });
}

export interface GenerateOptions {
  /** Sem elas, as salvas para o provedor (um worker não tem localStorage: mande sempre). */
  settings?: GenerationSettings;
  /** Cancela: o passo interrompido volta a PENDING e o que já estava pronto fica. */
  signal?: AbortSignal;
  /** Refaz este artefato e o que depende dele; sem ele, continua de onde parou. */
  target?: GenerationTarget;
}

/**
 * Roda o pipeline do pacote sobre o projeto salvo: continua de onde parou e tenta
 * de novo tudo o que não está em SUCCESS (documentos, épicos, BDD e histórias).
 * Grava no Dexie a cada mudança, e o texto parcial dos documentos a cada 300 ms.
 */
export async function generateProject(
  projectId: string,
  provider?: Provider,
  options: GenerateOptions = {},
): Promise<PipelineState> {
  const { signal, target } = options;
  const state = await loadState(projectId);
  const settings = options.settings ?? getGenerationSettings(providerIdOf(state));

  // Uma fila só para todas as escritas: o parcial nunca passa na frente do resultado final.
  let chain: Promise<void> = Promise.resolve();
  const enqueue = (fn: () => Promise<unknown>) => {
    chain = chain.then(fn).then(() => undefined, console.error);
  };

  const partials = new Map<DocumentKind, string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flushPartials = () => {
    timer = undefined;
    const entries = [...partials];
    partials.clear();
    enqueue(async () => {
      for (const [kind, text] of entries) {
        // Só grava se o documento ainda está em geração (senão o final já foi gravado).
        if (state.status[kind] === "DOING")
          await db.starterProjects.update(projectId, { [kind as "projectPlan"]: text, updatedAt: new Date() });
      }
    });
  };

  // Motivo da última tentativa que falhou, por chave de `state.errors`.
  const storedStatus = await db.starterProjectStatuses.where("projectId").equals(projectId).first();
  const reasons: Record<string, GenerationErrorInfo> = { ...storedStatus?.errors };
  const save = (s: PipelineState) => {
    const snapshot = structuredClone(s);
    const snapshotReasons = { ...reasons };
    enqueue(() => saveState(snapshot, undefined, snapshotReasons, true));
  };

  // Antes de tudo: o `retryArtifact` apaga o artefato mesmo com o sinal já cancelado.
  if (signal?.aborted) return state;

  let client: Provider;
  try {
    client = provider ?? providerFor(state, settings);
  } catch (error) {
    // Ao refazer, a falha vai no artefato pedido; o conteúdo dele fica.
    const kind = target?.kind ?? STATUS_KEYS.find((k) => state.status[k] !== "SUCCESS");
    if (!kind) throw error;
    const reason = describeGenerationError(error);
    const key = target?.epicId ? `${kind}:${target.epicId}` : kind;
    reasons[key] = reason;
    state.errors[key] = reason.title;
    if (kind === "bdd" || kind === "userStories") {
      for (const epic of state.epics) {
        if (!target?.epicId || epic.id === target.epicId) epic.status[kind] = "FAILURE";
      }
    } else state.status[kind] = "FAILURE";
    save(state);
    await chain;
    return state;
  }
  const opts: PipelineOptions = {
    provider: client,
    model: state.model ?? DEFAULT_MODEL,
    onChange: save,
    onError: ({ key, error }) => {
      reasons[key] = describeGenerationError(error);
    },
    profile: settings.profile,
    concurrency: settings.concurrency,
    signal,
    extraContext: supportContext(state.support),
    onProgress: (kind, partial, epicId) => {
      // No "compact" o parcial é o texto de um campo, não o documento.
      if (settings.profile === "compact" || epicId || !(DOCUMENT_KINDS as string[]).includes(kind)) return;
      partials.set(kind as DocumentKind, partial);
      timer ??= setTimeout(flushPartials, PROGRESS_FLUSH_MS);
    },
  };

  try {
    if (target) await retryArtifact(state, opts, target.kind, target.epicId);
    else await runPipeline(state, opts);
  } finally {
    clearTimeout(timer);
    partials.clear();
    save(state);
    await chain;
  }
  return state;
}

/** Limpa os artefatos e suas dependências dentro da transação da troca de modelo. */
export async function resetProjectGeneration(id: string): Promise<void> {
  const state = await loadState(id);
  state.documents = {};
  state.epics = [];
  state.errors = {};
  for (const key of STATUS_KEYS) state.status[key] = "PENDING";
  await saveState(state, undefined, {}, true);
}

/** JSON versionado do projeto (formato do @tklsn/generation-core). */
export async function exportProjectJson(projectId: string): Promise<ReturnType<typeof exportProject>> {
  return exportProject(await loadState(projectId), "deck");
}

/**
 * Lê um export v1 a v4. O envelope é validado de forma estrita (campo desconhecido é rejeitado); o conteúdo
 * passa pelo leitor tolerante, porque o `importProject` do pacote recusaria dados gerados pela 0.1.4.
 */
function readExport(json: unknown): PipelineState {
  let file: any = json;
  if (typeof json === "string") {
    try {
      file = JSON.parse(json);
    } catch {
      // O importProject abaixo lança o erro de arquivo inválido.
    }
  }
  const version = file?.schemaVersion;
  // Sem versão conhecida o pacote sempre lança (arquivo inválido ou versão não suportada).
  if (![1, 2, 3, 4].includes(version)) importProject(json);

  // O envelope é conferido como v1, o formato em que o conteúdo é string livre.
  const asText = (value: unknown) => (version !== 1 && isObject(value) ? JSON.stringify(value) : value);
  const map = (list: unknown, fn: (item: Record<string, unknown>) => unknown) =>
    Array.isArray(list) ? list.map((item) => (isObject(item) ? fn(item) : item)) : list;
  const { usage: _usage, ...generation } = file.generation ?? {};
  // Os campos da v3 e da v4 saem do envelope; o importProject do fim os valida (e os recusa em arquivo mais antigo).
  const { source: _source, support: _support, ...base } = file;
  const story = ({ priority: _priority, progress: _progress, ...rest }: Record<string, unknown>) => rest;
  const withoutExtras = ({ extras: _extras, ...rest }: Record<string, unknown>) => rest;
  const v1 = {
    ...base,
    project: isObject(file.project) ? withoutExtras(file.project) : file.project,
    schemaVersion: 1,
    generation: version === 1 ? file.generation : generation,
    artifacts: map(file.artifacts, (a) => ({ ...a, content: asText(a.content) })),
    epics: map(file.epics, ({ priorities: _priorities, extras: _extras, ...e }) => ({
      ...e,
      ...(e.bdd === undefined ? {} : { bdd: asText(e.bdd) }),
      userStories: map(e.userStories, story),
    })),
  };
  const envelope = ExportV1Schema.safeParse(v1);
  if (!envelope.success) {
    importProject(v1); // lança com a mensagem formatada do pacote
    throw new InvalidExportError(envelope.error.message);
  }

  // Sem o conteúdo, o pacote cria o estado (ids novos) e valida o que veio depois da v1.
  const state = importProject({
    ...file,
    artifacts: [],
    epics: file.epics.map(({ bdd: _bdd, ...epic }: Record<string, unknown>) => epic),
  });
  for (const { kind, content, status } of envelope.data.artifacts) {
    state.status[kind] = status;
    const value = readContent(content, status);
    if (value !== undefined) (state.documents as Record<string, unknown>)[kind] = value;
  }
  envelope.data.epics.forEach((epic, i) => {
    const bdd = readContent(epic.bdd, epic.status.bdd) as Epic["bdd"];
    if (bdd !== undefined) state.epics[i]!.bdd = bdd;
  });

  // Não há worker gerando um projeto importado: DOING vira PENDING, como no "parar".
  for (const statuses of [state.status, ...state.epics.map((e) => e.status)] as Record<string, AIStatus>[]) {
    for (const [key, status] of Object.entries(statuses)) if (status === "DOING") statuses[key] = "PENDING";
  }
  return state;
}

/** Importa um export como projeto novo (ids novos). Lança erro claro se o arquivo for inválido. */
export async function importProjectJson(json: unknown, userId = "local"): Promise<string> {
  const state = readExport(json);
  await saveState(state, userId);
  return state.id;
}
