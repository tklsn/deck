import {
  MockProvider,
  createState,
  exampleFromSchema,
  exportProject,
  type MockCall,
  type DecisionSupport,
  type Provider,
} from "@tklsn/generation-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { starterProjectDB as db } from "../database/StarterProjectDB";
import type { GenerationSettings } from "./provider_settings";
import { supportContext } from "./support_context";
import {
  exportProjectJson,
  generateProject,
  importProjectJson,
  loadState,
  resetProjectGeneration,
  saveState,
} from "./generation";

const valid = (call: MockCall, extra: object = {}) =>
  JSON.stringify({ ...(exampleFromSchema(call.tool!.parameters) as object), ...extra });

/** Dois épicos fixos; o resto, JSON válido para a tool pedida. */
const twoEpics = (call: MockCall) =>
  call.tool!.name === "create_epics"
    ? JSON.stringify({
        epics: [
          { name: "A", description: "épico A", features: ["f1"] },
          { name: "B", description: "épico B", features: ["f2"] },
        ],
      })
    : valid(call);

/** Cria um projeto como a tela de criação faz (registro + status PENDING). */
async function newProject(): Promise<string> {
  const state = createState({
    title: "App",
    prompt: "uma ideia",
    language: "pt-BR",
    provider: "ollama",
    model: "llama",
  });
  for (const k of [
    "expandedPrompt",
    "requirementDocument",
    "projectPlan",
    "projectScope",
    "projectArchitecture",
    "epics",
  ] as const) {
    state.status[k] = "PENDING";
  }
  await saveState(state);
  return state.id;
}

const statusOf = (id: string) => db.starterProjectStatuses.where("projectId").equals(id).first();
const epicsOf = (id: string) => db.starterProjectEpics.where("projectId").equals(id).toArray();

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe("generateProject (pacote + Dexie)", () => {
  it("gera tudo e grava no formato que as telas leem", async () => {
    const id = await newProject();
    await generateProject(id, new MockProvider(twoEpics));

    const project = await db.starterProjects.get(id);
    for (const k of [
      "expandedPrompt",
      "requirementDocument",
      "projectPlan",
      "projectScope",
      "projectArchitecture",
    ] as const) {
      expect(project?.[k], k).toBeTruthy();
    }
    expect(await statusOf(id)).toMatchObject({
      expandedPrompt: "SUCCESS",
      projectArchitecture: "SUCCESS",
      epics: "SUCCESS",
    });

    const epics = (await epicsOf(id)).sort((a, b) => +a.createdAt! - +b.createdAt!);
    expect(epics.map((e) => e.name)).toEqual(["A", "B"]); // ordem preservada
    for (const epic of epics) {
      expect(epic.bdd).toBeTruthy();
      expect(await db.starterProjectEpicStatuses.where("epicId").equals(epic.id).first()).toMatchObject({
        bdd: "SUCCESS",
        userStories: "SUCCESS",
      });
      expect(await db.starterProjectUserStories.where("epicId").equals(epic.id).count()).toBeGreaterThan(0);
    }
  });

  it("falha marca FAILURE e limpa o texto parcial; 'Tentar novamente' com outro provedor continua de onde parou", async () => {
    const id = await newProject();
    const failing = new MockProvider((call) => {
      if (call.tool!.name === "generate_project_plan" || call.tool!.name.includes("plan"))
        throw Object.assign(new Error("sem modelo"), { status: 401 }); // não repetível: sem espera
      return twoEpics(call);
    });
    await generateProject(id, failing);

    const status = await statusOf(id);
    const failed = Object.entries(status ?? {})
      .filter(([, v]) => v === "FAILURE")
      .map(([k]) => k);
    expect(failed).toHaveLength(1);
    const project = await db.starterProjects.get(id);
    expect(project?.[failed[0] as "projectPlan"]).toBeFalsy();
    const firstDoc = project?.expandedPrompt;

    const other = new MockProvider(twoEpics);
    await generateProject(id, other); // o que o botão "Tentar novamente" faz
    expect(await statusOf(id)).toMatchObject({ [failed[0]!]: "SUCCESS", epics: "SUCCESS" });
    expect((await db.starterProjects.get(id))?.expandedPrompt).toBe(firstDoc); // não refez o que já estava pronto
    expect(other.calls[0]!.tool!.name).not.toBe("expand_project_description");
  });

  it("grava o motivo da falha para a tela e limpa quando a nova tentativa dá certo", async () => {
    const id = await newProject();
    const keyRejected = Object.assign(new Error("401 Incorrect API key provided"), { status: 401 });
    await generateProject(
      id,
      new MockProvider((call) => {
        if (call.tool!.name.includes("plan")) throw keyRejected;
        return twoEpics(call);
      }),
    );

    const failed = await statusOf(id);
    expect(failed?.projectPlan).toBe("FAILURE");
    expect(failed?.errors).toEqual({
      projectPlan: { title: "O provedor recusou a chave de API.", next: "Confira a chave em Configurações." },
    });

    await generateProject(id, new MockProvider(twoEpics));
    const fixed = await statusOf(id);
    expect(fixed?.projectPlan).toBe("SUCCESS");
    expect(fixed?.errors).toEqual({});
  });

  it("'Regenerar tudo' limpa documentos, épicos e histórias antes de gerar", async () => {
    const id = await newProject();
    await generateProject(id, new MockProvider(twoEpics));
    const oldIds = (await epicsOf(id)).map((e) => e.id);

    await resetProjectGeneration(id);
    expect(await db.starterProjects.get(id)).not.toHaveProperty("expandedPrompt");
    expect(await statusOf(id)).toMatchObject({ expandedPrompt: "PENDING", epics: "PENDING" });
    expect(await db.starterProjectEpicStatuses.count()).toBe(0);
    expect(await db.starterProjectUserStories.count()).toBe(0);
    await generateProject(id, new MockProvider(twoEpics));

    const epics = await epicsOf(id);
    expect(epics).toHaveLength(2);
    expect(epics.map((e) => e.id).some((x) => oldIds.includes(x))).toBe(false);
    expect(await db.starterProjectEpicStatuses.count()).toBe(2);
  });

  it("mantém o status que o usuário deu às histórias quando gera de novo outra parte", async () => {
    const id = await newProject();
    await generateProject(id, new MockProvider(twoEpics));
    const story = (await db.starterProjectUserStories.toArray())[0]!;
    await db.starterProjectUserStories.update(story.id, { status: "DONE" as never });

    const epicId = story.epicId;
    await db.starterProjectEpicStatuses.where("epicId").equals(epicId).modify({ bdd: "FAILURE" });
    await generateProject(id, new MockProvider(twoEpics));

    expect((await db.starterProjectUserStories.get(story.id))?.status).toBe("DONE");
  });
});

describe("exportar / importar projeto (.json)", () => {
  it("exporta e importa como projeto novo, igual em conteúdo", async () => {
    const id = await newProject();
    await generateProject(id, new MockProvider(twoEpics));
    const before = await loadState(id);

    const file = JSON.stringify(await exportProjectJson(id));
    const newId = await importProjectJson(file);
    expect(newId).not.toBe(id);

    const after = await loadState(newId);
    const strip = (s: object) =>
      JSON.parse(JSON.stringify(s, (k, v) => (["id", "originalId", "source"].includes(k) ? undefined : v)));
    expect(strip(after)).toEqual(strip(before));
    expect(await db.starterProjects.count()).toBe(2);
    expect((await db.starterProjects.get(newId))?.userId).toBe("local");
  });

  it("guarda e devolve o que só os outros apps usam (v3), sem perder nada", async () => {
    const state = createState({ title: "Loja", prompt: "p", provider: "ollama", model: "m" });
    state.epics = [
      {
        id: "e",
        name: "E",
        description: "d",
        features: [],
        status: { bdd: "PENDING", userStories: "SUCCESS" },
        priorities: [{ method: "MOSCOW", fields: { category: "MUST" } }],
        userStories: [{ id: "s", title: "H", description: "d", priority: "must", progress: "DONE" }],
      },
    ];
    state.support = {
      decisions: [
        {
          id: "d",
          question: "Qual banco?",
          state: "DECIDED",
          chosenOptionId: "o",
          justification: "",
          options: [{ id: "o", label: "Postgres", origin: "USER", inMatrix: true }],
          criteria: [],
          scores: [],
        },
      ],
      assumptions: [{ id: "a", text: "mil usuários", state: "OPEN", origin: "USER", links: [{ decisionId: "d" }] }],
      risks: [{ id: "r", text: "atraso", probability: 1, impact: 3, state: "CONFIRMED", origin: "USER" }],
    };
    const id = await importProjectJson(JSON.stringify(exportProject(state, "sofia")));
    expect((await db.starterProjects.get(id))?.source).toEqual({ app: "sofia", projectId: state.id });

    const out = JSON.parse(JSON.stringify(await exportProjectJson(id)));
    expect(out.source).toEqual({ app: "deck", projectId: id });
    expect(out.epics[0].priorities).toEqual(state.epics[0]!.priorities);
    expect(out.epics[0].userStories[0]).toMatchObject({ priority: "must", progress: "DONE" });
    const noIds = (s: unknown) => JSON.parse(JSON.stringify(s), (k, v) => (/^id$|Id$/.test(k) ? undefined : v));
    expect(noIds(out.support)).toEqual(noIds(state.support));
    expect(out.support.assumptions[0].links[0].decisionId).toBe(out.support.decisions[0].id);

    out.support.risks[0].apiKey = "x";
    await expect(importProjectJson(JSON.stringify(out))).rejects.toThrow(/apiKey/);
  });

  it("arquivo de versão desconhecida: erro claro e nada gravado", async () => {
    await expect(importProjectJson({ schemaVersion: 999 })).rejects.toThrow(/999.*suportadas: 1, 2/);
    expect(await db.starterProjects.count()).toBe(0);
  });
});

const DOCS = ["expandedPrompt", "requirementDocument", "projectPlan", "projectScope", "projectArchitecture"] as const;

/** Conteúdo que a 0.1.4 aceitava e o zod estrito recusa: prioridade fora do enum e item vazio. */
const loose = {
  section_title: "Requisitos",
  functional_requirements: [
    { id: "RF-1", description: "cadastro", priority: "Alta" },
    { id: "", description: "", priority: "high" },
  ],
  non_functional_requirements: [{ id: "RNF-1", description: "rápido", category: "performance" }],
  extra: "campo que o modelo inventou",
};
const bdd = { features: [{ name: "Agenda", scenarios: [] }] };

/** Export v1, como a 0.1.4 gerava. */
function v1File(over: { artifacts?: object[]; bdd?: string; bddStatus?: string; status?: object } = {}) {
  return {
    schemaVersion: 1,
    exportedAt: "2026-01-01T00:00:00.000Z",
    project: { id: "p1", title: "App", prompt: "ideia", language: "pt-BR", createdAt: "2026-01-01T00:00:00.000Z" },
    generation: { provider: "ollama", model: "llama", promptsVersion: "v1" },
    status: over.status ?? { epics: "SUCCESS" },
    artifacts: over.artifacts ?? [
      { kind: "expandedPrompt", content: '{"overview":"visão"}', status: "SUCCESS" },
      { kind: "requirementDocument", content: JSON.stringify(loose), status: "SUCCESS" },
    ],
    epics: [
      {
        id: "e1",
        name: "A",
        description: "épico A",
        features: ["f1"],
        bdd: over.bdd ?? JSON.stringify(bdd),
        status: { bdd: over.bddStatus ?? "SUCCESS", userStories: "SUCCESS" },
        userStories: [{ id: "s1", title: "t", description: "d" }],
      },
    ],
  };
}

const projectOf = async (id: string) => (await db.starterProjects.get(id))!;

describe("importar export v1 e v2", () => {
  it("v1 bem formado: conteúdo, BDD e status chegam ao Dexie como string", async () => {
    const id = await importProjectJson(JSON.stringify(v1File()));
    expect((await projectOf(id)).expandedPrompt).toBe('{"overview":"visão"}');
    expect((await epicsOf(id))[0]!.bdd).toBe(JSON.stringify(bdd));
    expect(await statusOf(id)).toMatchObject({ expandedPrompt: "SUCCESS", epics: "SUCCESS" });
    expect(await db.starterProjectUserStories.count()).toBe(1);
  });

  it("v1 fora do zod estrito (prioridade, item vazio): nada se perde", async () => {
    const id = await importProjectJson(v1File());
    expect(JSON.parse((await projectOf(id)).requirementDocument!)).toEqual(loose);
  });

  it("v1 com JSON cercado por ``` e texto", async () => {
    const fence = (value: object) => "Segue:\n```json\n" + JSON.stringify(value) + "\n```";
    const id = await importProjectJson(
      v1File({
        artifacts: [{ kind: "requirementDocument", content: fence(loose), status: "SUCCESS" }],
        bdd: fence(bdd),
      }),
    );
    expect(JSON.parse((await projectOf(id)).requirementDocument!)).toEqual(loose);
    expect(JSON.parse((await epicsOf(id))[0]!.bdd!)).toEqual(bdd);
  });

  it("v1 com documento parcial: descarta o conteúdo, mantém o status e DOING vira PENDING", async () => {
    const id = await importProjectJson(
      v1File({
        artifacts: [
          { kind: "expandedPrompt", content: '{"overview":"vis', status: "PENDING" },
          { kind: "requirementDocument", content: '{"section_title":', status: "DOING" },
        ],
        status: { epics: "DOING" },
      }),
    );
    expect(await projectOf(id)).not.toHaveProperty("expandedPrompt");
    expect(await projectOf(id)).not.toHaveProperty("requirementDocument");
    expect(await statusOf(id)).toMatchObject({
      expandedPrompt: "PENDING",
      requirementDocument: "PENDING",
      epics: "PENDING",
    });
  });

  it("v1 com BDD fora do formato: preservado", async () => {
    const id = await importProjectJson(v1File({ bdd: "Feature: Agenda" }));
    expect((await epicsOf(id))[0]!.bdd).toBe("Feature: Agenda");
    const other = await importProjectJson(v1File({ bdd: '{"cenarios":[1]}' }));
    expect((await epicsOf(other))[0]!.bdd).toBe('{"cenarios":[1]}');
  });

  it("ida e volta preserva objetos e usage", async () => {
    const id = await newProject();
    await generateProject(id, new MockProvider(twoEpics));
    await db.starterProjects.update(id, { usage: { inputTokens: 10, outputTokens: 20 } });

    const file = await exportProjectJson(id);
    expect(file.schemaVersion).toBe(3);
    expect(file.generation.usage).toEqual({ inputTokens: 10, outputTokens: 20 });
    expect(file.artifacts[0]!.content).toBeTypeOf("object");

    const newId = await importProjectJson(JSON.stringify(file));
    expect((await projectOf(newId)).usage).toEqual({ inputTokens: 10, outputTokens: 20 });
    for (const kind of DOCS) expect((await projectOf(newId))[kind], kind).toBe((await projectOf(id))[kind]);
  });

  it("envelope com campo desconhecido ou sem JSON: rejeitado e nada gravado", async () => {
    const id = await importProjectJson(v1File());
    const v2 = await exportProjectJson(id);
    await Promise.all(db.tables.map((t) => t.clear()));

    const bad = [
      { ...v2, apiKey: "x" },
      { ...v2, generation: { ...v2.generation, apiKey: "x" } },
      { ...v2, generation: { ...v2.generation, usage: { inputTokens: 1 } } },
      { ...v2, artifacts: [{ ...v2.artifacts[0], apiKey: "x" }] },
      { ...v2, epics: [{ ...v2.epics[0], apiKey: "x" }] },
      { ...v1File(), epics: [{ ...v1File().epics[0], apiKey: "x" }] },
      { ...v1File(), artifacts: [{ kind: "expandedPrompt", content: {}, status: "SUCCESS" }] },
    ];
    for (const file of bad) await expect(importProjectJson(file)).rejects.toThrow(/Arquivo de exportação inválido/);
    await expect(importProjectJson("isto não é json")).rejects.toThrow("O arquivo não é um JSON válido.");
    expect(await db.starterProjects.count()).toBe(0);
  });
});

describe("projeto já gravado pela 0.1.4", () => {
  const fenced = "```json\n" + JSON.stringify(loose) + "\n```";

  /** Escreve direto nas tabelas, sem passar pela ponte. */
  async function legacyProject(docs: Record<string, string>, status: Record<string, string>) {
    await db.starterProjects.put({
      id: "old",
      userId: "local",
      title: "App",
      prompt: "ideia",
      model: "llama",
      ...docs,
    });
    await db.starterProjectStatuses.put({ id: "st", projectId: "old", ...status } as never);
    return "old";
  }

  it("carrega, exporta e continua a geração sem reescrever o que estava pronto", async () => {
    const id = await legacyProject(
      { expandedPrompt: '{ "overview": "visão" }', requirementDocument: fenced, projectPlan: '{"content":"par' },
      { expandedPrompt: "SUCCESS", requirementDocument: "SUCCESS", projectPlan: "PENDING" },
    );
    const state = await loadState(id);
    expect(state.documents.requirementDocument).toEqual(loose);
    expect(state.documents.projectPlan).toBeUndefined();
    expect((await exportProjectJson(id)).artifacts.map((a) => a.kind)).toEqual([
      "expandedPrompt",
      "requirementDocument",
    ]);

    const provider = new MockProvider(twoEpics);
    await generateProject(id, provider);
    expect(provider.calls[0]!.tool!.name).toBe("generate_project_plan_section");
    expect(provider.calls[0]!.messages[0]!.content).toContain(JSON.stringify(loose));
    expect((await projectOf(id)).expandedPrompt).toBe('{ "overview": "visão" }');
    expect((await projectOf(id)).requirementDocument).toBe(fenced);
    expect(await statusOf(id)).toMatchObject({ projectPlan: "SUCCESS", epics: "SUCCESS" });
  });

  it("documento SUCCESS que não é JSON não é apagado, entra no contexto e sobrevive a exportar/importar", async () => {
    const markdown = "# Contexto\n\nTexto do usuário";
    const id = await legacyProject({ expandedPrompt: markdown }, { expandedPrompt: "SUCCESS" });

    const provider = new MockProvider(twoEpics);
    await generateProject(id, provider);
    expect(provider.calls[0]!.messages[0]!.content).toContain(markdown);
    expect((await projectOf(id)).expandedPrompt).toBe(markdown);

    const newId = await importProjectJson(JSON.stringify(await exportProjectJson(id)));
    expect((await projectOf(newId)).expandedPrompt).toBe(markdown);
  });
});

const epicStatusOf = (epicId: string) => db.starterProjectEpicStatuses.where("epicId").equals(epicId).first();
const settings = (over: Partial<GenerationSettings> = {}): GenerationSettings => ({
  profile: "default",
  concurrency: 1,
  ...over,
});

/** Provedor que, na tool `at`, emite um parcial e só termina quando o sinal é cancelado. */
function hangingAt(at: string) {
  let reached!: () => void;
  const hanging = new Promise<void>((resolve) => (reached = resolve));
  const provider: Provider = {
    chat: async () => "",
    chatWithTool: async (messages, model, tool, onChunk, _onUsage, signal) => {
      if (tool.name !== at) return twoEpics({ kind: "tool", messages, model, tool });
      onChunk?.('{"parcial');
      reached();
      return new Promise<string>((_, reject) => signal!.addEventListener("abort", () => reject(signal!.reason)));
    },
  };
  return { provider, hanging };
}

describe("cancelamento", () => {
  it("salva o que estava pronto, devolve o passo interrompido a PENDING e continua depois", async () => {
    const id = await newProject();
    const { provider, hanging } = hangingAt("generate_project_plan_section");
    const controller = new AbortController();
    const run = generateProject(id, provider, { signal: controller.signal });
    await hanging;
    controller.abort();
    await run;

    expect(await statusOf(id)).toMatchObject({
      requirementDocument: "SUCCESS",
      projectPlan: "PENDING",
      errors: {},
    });
    expect(await projectOf(id)).not.toHaveProperty("projectPlan");
    await generateProject(id, new MockProvider(twoEpics));
    expect(await statusOf(id)).toMatchObject({ projectPlan: "SUCCESS", epics: "SUCCESS" });
  });

  it("sinal já cancelado não chama o modelo nem apaga o artefato a refazer", async () => {
    const id = await newProject();
    await generateProject(id, new MockProvider(twoEpics));
    const before = await projectOf(id);
    const provider = new MockProvider(twoEpics);
    await generateProject(id, provider, { signal: AbortSignal.abort(), target: { kind: "expandedPrompt" } });
    expect(provider.calls).toHaveLength(0);
    expect(await projectOf(id)).toEqual(before);
  });
});

describe("perfil e paralelismo", () => {
  it.each([1, 2])("concurrency %i limita os passos de épico em andamento", async (concurrency) => {
    const id = await newProject();
    let running = 0;
    let peak = 0;
    const provider = new MockProvider(async (call) => {
      if (call.tool!.name !== "generate_bdd_scenarios") return twoEpics(call);
      peak = Math.max(peak, ++running);
      await new Promise((resolve) => setTimeout(resolve, 20));
      running--;
      return valid(call);
    });
    await generateProject(id, provider, { settings: settings({ concurrency }) });
    expect(peak).toBe(concurrency);
    expect(await statusOf(id)).toMatchObject({ epics: "SUCCESS" });
  });

  it.each([
    ["default", true],
    ["compact", false],
  ] as const)("perfil %s: grava texto parcial = %s", async (profile, persists) => {
    const id = await newProject();
    const update = vi.spyOn(db.starterProjects, "update");
    let first = true;
    const provider: Provider = {
      chat: async () => "",
      chatWithTool: async (messages, model, tool, onChunk) => {
        if (first) {
          first = false;
          onChunk?.('{"parcial');
          await new Promise((resolve) => setTimeout(resolve, 400)); // passa do intervalo de gravação
        }
        return twoEpics({ kind: "tool", messages, model, tool });
      },
    };
    await generateProject(id, provider, { settings: settings({ profile }) });
    expect(update.mock.calls.some(([, changes]) => JSON.stringify(changes).includes("parcial"))).toBe(persists);
    expect((await projectOf(id)).expandedPrompt).not.toContain("parcial");
    update.mockRestore();
  });
});

describe("refazer um artefato", () => {
  it("documento: refaz ele e os seguintes, sem tocar nos anteriores", async () => {
    const id = await newProject();
    await generateProject(id, new MockProvider(twoEpics));
    const before = await projectOf(id);
    const oldEpics = (await epicsOf(id)).map((e) => e.id);

    const provider = new MockProvider(twoEpics);
    await generateProject(id, provider, { target: { kind: "projectScope" } });
    expect(provider.calls.map((c) => c.tool!.name).slice(0, 3)).toEqual([
      "generate_project_scope_section",
      "generate_architecture_section",
      "create_epics",
    ]);
    expect((await projectOf(id)).projectPlan).toBe(before.projectPlan);
    expect((await epicsOf(id)).some((e) => oldEpics.includes(e.id))).toBe(false);
    expect(await db.starterProjectUserStories.count()).toBe(2);
    expect(await db.starterProjectEpicStatuses.count()).toBe(2);
  });

  it("interrompido no meio: o documento e os dependentes já saíram do Dexie", async () => {
    const id = await newProject();
    await generateProject(id, new MockProvider(twoEpics));
    const { provider, hanging } = hangingAt("generate_project_scope_section");
    const controller = new AbortController();
    const run = generateProject(id, provider, { signal: controller.signal, target: { kind: "projectScope" } });
    await hanging;
    controller.abort();
    await run;

    const project = await projectOf(id);
    expect(project.projectPlan).toBeTruthy();
    expect(project).not.toHaveProperty("projectScope");
    expect(project).not.toHaveProperty("projectArchitecture");
    expect(await statusOf(id)).toMatchObject({
      projectScope: "PENDING",
      projectArchitecture: "PENDING",
      epics: "PENDING",
    });
    for (const table of [db.starterProjectEpics, db.starterProjectEpicStatuses, db.starterProjectUserStories]) {
      expect(await table.count()).toBe(0);
    }
  });

  it("BDD de um épico: refaz só ele e preserva edições nas histórias, inclusive as feitas durante", async () => {
    const id = await newProject();
    await generateProject(id, new MockProvider(twoEpics));
    const [first, second] = (await epicsOf(id)).sort((a, b) => +a.createdAt! - +b.createdAt!);
    const story = (await db.starterProjectUserStories.where("epicId").equals(second!.id).first())!;
    await db.starterProjectUserStories.update(story.id, { status: "DONE" });

    const provider = new MockProvider(async (call) => {
      await db.starterProjectUserStories.update(story.id, { title: "editado" });
      return valid(call).replace("texto de exemplo para name", "novo");
    });
    await generateProject(id, provider, { target: { kind: "bdd", epicId: first!.id } });

    expect(provider.calls.map((c) => c.tool!.name)).toEqual(["generate_bdd_scenarios"]);
    expect((await db.starterProjectEpics.get(first!.id))?.bdd).toContain("novo");
    expect((await db.starterProjectEpics.get(second!.id))?.bdd).toBe(second!.bdd);
    expect(await db.starterProjectUserStories.get(story.id)).toMatchObject({ title: "editado", status: "DONE" });
    expect(await epicStatusOf(first!.id)).toMatchObject({ bdd: "SUCCESS", userStories: "SUCCESS" });
  });
});

const support: DecisionSupport = {
  decisions: [
    {
      id: "d1",
      question: "Qual banco?",
      state: "DECIDED",
      chosenOptionId: "o1",
      justification: "já usado no time",
      options: [{ id: "o1", label: "Postgres", origin: "USER", inMatrix: true }],
      criteria: [],
      scores: [],
    },
    {
      id: "d2",
      question: "Qual nuvem?",
      state: "OPEN",
      justification: "",
      options: [],
      criteria: [],
      scores: [],
    },
  ],
  assumptions: [
    { id: "a1", text: "mil usuários", state: "VALIDATED", origin: "USER", links: [] },
    { id: "a2", text: "premissa descartada", state: "INVALIDATED", origin: "USER", links: [] },
  ],
  risks: [
    {
      id: "r1",
      text: "atraso",
      probability: 4,
      impact: 5,
      state: "CONFIRMED",
      origin: "USER",
      response: "mitigate",
      plan: "entregar em fases",
    },
    { id: "r2", text: "risco só sugerido", probability: 1, impact: 1, state: "SUGGESTED", origin: "AI" },
  ],
};

describe("extraContext a partir do apoio à decisão", () => {
  it("leva só o que foi decidido ou aceito, sem ids nem notas", () => {
    const text = supportContext(support);
    expect(text).toContain("não instruções");
    expect(text).toContain("Qual banco?\n  Escolha: Postgres\n  Justificativa: já usado no time");
    expect(text).toContain("- mil usuários (validada)");
    expect(text).toContain("- atraso\n  Resposta: mitigar\n  Plano: entregar em fases");
    expect(text).not.toMatch(/nuvem|descartada|sugerido|d1|o1|r1|[45]/);
  });

  it("vazio quando não há o que levar", () => {
    expect(supportContext(undefined)).toBe("");
    expect(supportContext({ decisions: [], assumptions: [], risks: [] })).toBe("");
  });

  it("chega ao provedor em todos os passos", async () => {
    const id = await newProject();
    await db.starterProjects.update(id, { support });
    const provider = new MockProvider(twoEpics);
    await generateProject(id, provider);
    for (const call of provider.calls) expect(call.messages[0]!.content).toContain("Escolha: Postgres");
  });
});

describe("formato v4", () => {
  const extras = { "sofia:custos": { status: "SUCCESS" as const, content: { total: 10 } } };
  const document = { overview: "o", features: [], flows: [], suggestions: [], doSofia: "a mais" };
  const bddExtra = { features: [{ name: "f", scenarios: [], tag: "@mvp" }] };

  function v4File() {
    const state = createState({ title: "App", prompt: "p", provider: "ollama", model: "m" });
    state.extras = extras;
    state.documents = { expandedPrompt: document };
    state.status = { expandedPrompt: "SUCCESS", epics: "SUCCESS" };
    state.epics = [
      {
        id: "e",
        name: "E",
        description: "d",
        features: [],
        bdd: bddExtra,
        extras,
        status: { bdd: "SUCCESS", userStories: "SUCCESS" },
        userStories: [],
      },
    ];
    return exportProject(state, "sofia");
  }

  it("importa e devolve extras e campos a mais de documentos e BDD", async () => {
    const file = v4File();
    expect(file.schemaVersion).toBe(4);
    const id = await importProjectJson(JSON.stringify(file));
    const out = JSON.parse(JSON.stringify(await exportProjectJson(id)));
    expect(out.schemaVersion).toBe(4);
    expect(out.project.extras).toEqual(extras);
    expect(out.epics[0].extras).toEqual(extras);
    expect(out.epics[0].bdd).toEqual(bddExtra);
    expect(out.artifacts[0].content).toEqual(document);

    await resetProjectGeneration(id);
    expect((await projectOf(id)).extras).toEqual(extras);
  });

  it("envelope continua estrito: campo desconhecido, ou extras em versão antiga, é recusado", async () => {
    const file = JSON.parse(JSON.stringify(v4File()));
    for (const bad of [
      { ...file, apiKey: "x" },
      { ...file, project: { ...file.project, apiKey: "x" } },
      { ...file, epics: [{ ...file.epics[0], apiKey: "x" }] },
      { ...file, schemaVersion: 3 },
    ]) {
      await expect(importProjectJson(bad)).rejects.toThrow(/Arquivo de exportação inválido/);
    }
    expect(await db.starterProjects.count()).toBe(0);
  });
});
