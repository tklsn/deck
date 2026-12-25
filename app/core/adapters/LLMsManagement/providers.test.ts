import { createProvider, createState, exampleFromSchema, type ProviderName } from "@tklsn/generation-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listProviderModels } from "../../services/provider_models";
import { starterProjectDB as db } from "../../database/StarterProjectDB";
import { generateProject, saveState } from "../../services/generation";
import {
  getApiKey,
  getDefaultModel,
  setDefaultModel,
  loadApiKeys,
  loadApiKeysFromStorage,
  loadBaseUrls,
} from "../../services/provider_settings";
import {
  KEYED_PROVIDERS,
  PROVIDERS,
  PROVIDER_IDS,
  URL_PROVIDERS,
  createLLMProvider,
  resolveBaseURL,
} from "./providers";

/** Opções com que o OpenAICompatibleProvider foi montado (campo privado, lido só no teste). */
const optionsOf = (p: unknown) =>
  (p as { options: { baseURL: string; structuredMode: string; defaultHeaders?: Record<string, string> } }).options;

describe("registro de provedores", () => {
  it("os 5 provedores de antes continuam montados como no createProvider do pacote", () => {
    for (const id of ["openai", "anthropic", "openrouter", "ollama", "lmstudio"] as const) {
      const ours = optionsOf(createLLMProvider(id, { apiKey: "k" }));
      const headers = "headers" in PROVIDERS[id] ? PROVIDERS[id].headers : undefined;
      const pkg = optionsOf(createProvider({ provider: id as ProviderName, apiKey: "k", defaultHeaders: headers }));
      expect(ours.baseURL, id).toBe(pkg.baseURL);
      expect(ours.structuredMode, id).toBe(pkg.structuredMode);
      expect(ours.defaultHeaders ?? {}, id).toEqual(pkg.defaultHeaders);
    }
  });

  it("identifica o D.E.C.K no OpenRouter", () => {
    expect(optionsOf(createLLMProvider("openrouter", { apiKey: "k" })).defaultHeaders).toMatchObject({
      "HTTP-Referer": "https://github.com/tklsn/deck",
      "X-Title": "Deck",
    });
  });

  it.each(PROVIDER_IDS.filter((id) => id !== "custom" && id !== "opencodeServer"))(
    "%s: URL https/http terminada em / e modo coerente",
    (id) => {
      const def = PROVIDERS[id];
      const opts = optionsOf(createLLMProvider(id, { apiKey: "k" }));
      expect(opts.baseURL).toBe(def.url);
      expect(opts.baseURL).toMatch(/^https?:\/\/.+\/$/);
      if ("local" in def && def.local) expect(opts.structuredMode).toBe("json_schema");
      else expect(["tools", "structured_outputs"]).toContain(opts.structuredMode);
    },
  );

  it("URL escolhida pelo usuário vale e ganha a barra final", () => {
    expect(resolveBaseURL("ollama", "http://192.168.0.10:11434/v1")).toBe("http://192.168.0.10:11434/v1/");
    expect(resolveBaseURL("ollama", "  ")).toBe(PROVIDERS.ollama.url);
    expect(optionsOf(createLLMProvider("vllm", { baseURL: "http://gpu:8000/v1" })).baseURL).toBe("http://gpu:8000/v1/");
  });

  it("custom sem URL dá erro claro", () => {
    expect(() => createLLMProvider("custom")).toThrow(/precisa de uma URL/);
  });

  it("chaves só para nuvem e custom; URL só para locais e custom", () => {
    expect(KEYED_PROVIDERS).toEqual(
      expect.arrayContaining(["openai", "gemini", "groq", "deepseek", "mistral", "xai", "opencode", "custom"]),
    );
    expect(KEYED_PROVIDERS).not.toContain("ollama");
    expect(URL_PROVIDERS).toEqual(expect.arrayContaining(["ollama", "lmstudio", "llamacpp", "jan", "vllm", "custom"]));
    expect(URL_PROVIDERS).not.toContain("openai");
  });
});

describe("chaves salvas", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("a chave de um provedor novo é carregada no início do app", async () => {
    const store = new Map([["provider_settings:apiKey:gemini", "AIza-teste"]]);
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null });
    await loadApiKeysFromStorage();
    expect(getApiKey("gemini")).toBe("AIza-teste");
  });
});

interface Received {
  url: string;
  headers: Headers;
  body: {
    model: string;
    stream?: boolean;
    tools?: { function: { name: string; parameters: Record<string, unknown> } }[];
  };
}

const baseURL = "https://custom.example/v1";
const received: Received[] = [];

/** Simula a API compatível com a OpenAI no limite de rede do SDK. */
async function fakeOpenAI(input: RequestInfo | URL, init?: RequestInit) {
  const req = new Request(input, init);
  const body = (await req.json()) as Received["body"];
  received.push({ url: req.url, headers: req.headers, body });
  const tool = body.tools?.[0]?.function;
  const args = JSON.stringify(exampleFromSchema(tool?.parameters ?? {}));
  const base = { id: "chatcmpl-teste", created: 0, model: body.model };

  if (body.stream) {
    const chunk = (delta: object, finish_reason: string | null) =>
      `data: ${JSON.stringify({ ...base, object: "chat.completion.chunk", choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
    const stream =
      chunk(
        {
          role: "assistant",
          tool_calls: [{ index: 0, id: "call_1", type: "function", function: { name: tool?.name, arguments: "" } }],
        },
        null,
      ) +
      chunk({ tool_calls: [{ index: 0, function: { arguments: args } }] }, null) +
      chunk({}, "tool_calls") +
      "data: [DONE]\n\n";
    return new Response(stream, { headers: { "Content-Type": "text/event-stream" } });
  }

  return Response.json({
    ...base,
    object: "chat.completion",
    choices: [
      {
        index: 0,
        finish_reason: "tool_calls",
        message: {
          role: "assistant",
          content: null,
          tool_calls: [{ id: "call_1", type: "function", function: { name: tool?.name, arguments: args } }],
        },
      },
    ],
  });
}

describe("provedor custom com API simulada", () => {
  beforeEach(() => {
    received.length = 0;
    vi.stubGlobal("fetch", fakeOpenAI);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("gera o projeto inteiro com a URL, a chave e o modelo escolhidos", async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
    loadBaseUrls({ custom: baseURL });
    loadApiKeys({ custom: "chave-do-custom" });

    const state = createState({
      title: "App",
      prompt: "uma ideia",
      language: "pt-BR",
      provider: "custom",
      model: "meu-modelo",
    });
    await saveState(state);
    const result = await generateProject(state.id); // sem provider injetado: usa o registro

    expect(result.errors).toEqual({});
    expect(result.status).toMatchObject({
      expandedPrompt: "SUCCESS",
      projectArchitecture: "SUCCESS",
      epics: "SUCCESS",
    });
    expect(received.length).toBeGreaterThan(5);
    for (const r of received) {
      expect(r.url).toBe(`${baseURL}/chat/completions`);
      expect(r.body.model).toBe("meu-modelo");
      expect(r.headers.get("authorization")).toBe("Bearer chave-do-custom");
      expect(r.body.tools?.[0]?.function.name).toBeTruthy(); // custom usa function calling
    }
  });
});

describe("preferências e teste de conexão", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("grava a preferência por provedor e permite limpá-la", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    });
    setDefaultModel("openrouter", "  modelo-a  ");
    setDefaultModel("ollama", "modelo-b");
    expect(getDefaultModel("openrouter")).toBe("modelo-a");
    expect(getDefaultModel("ollama")).toBe("modelo-b");
    setDefaultModel("openrouter", "");
    expect(getDefaultModel("openrouter")).toBe("");
    expect(getDefaultModel("ollama")).toBe("modelo-b");
  });

  it("testa a conexão com uma única chamada de listagem", async () => {
    const fetch = vi.fn(async () => Response.json({ data: [{ id: "meu-modelo" }] }));
    vi.stubGlobal("fetch", fetch);
    await expect(listProviderModels("custom", "chave-simulada", baseURL)).resolves.toEqual([
      { id: "meu-modelo", name: "meu-modelo" },
    ]);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      `${baseURL}/models`,
      expect.objectContaining({
        headers: { Authorization: "Bearer chave-simulada" },
      }),
    );
  });
});

describe("raciocínio no Ollama", () => {
  it.each([
    ["ollama", "none"],
    ["lmstudio", undefined],
  ] as const)("%s envia reasoning_effort=%s", async (id, expected) => {
    let sent: { reasoning_effort?: string } = {};
    const provider = createLLMProvider(id, {
      fetch: async (_input, init) => {
        sent = JSON.parse(String(init?.body));
        return Response.json({
          id: "x",
          object: "chat.completion",
          created: 0,
          model: "m",
          choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "ok" } }],
        });
      },
    });
    await provider.chat([{ role: "user", content: "oi" }], "m");
    expect(sent.reasoning_effort).toBe(expected);
  });
});

describe("amostragem do perfil compact", () => {
  type Sent = { max_tokens?: number; temperature?: number };
  it.each([
    ["ollama", true, { max_tokens: 2048, temperature: 0.2 }],
    ["lmstudio", true, { max_tokens: 2048, temperature: 0.2 }],
    ["lmstudio", false, {}],
    ["openai", true, {}],
    ["custom", true, {}],
  ] as const)("%s, compact=%s", async (id, compact, expected) => {
    let sent: Sent = {};
    const provider = createLLMProvider(id, {
      compact,
      baseURL: id === "custom" ? "https://custom.example/v1" : null,
      fetch: async (_input, init) => {
        sent = JSON.parse(String(init?.body));
        return Response.json({
          id: "x",
          object: "chat.completion",
          created: 0,
          model: "m",
          choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "ok" } }],
        });
      },
    });
    await provider.chat([{ role: "user", content: "oi" }], "m");
    const { max_tokens, temperature } = sent;
    expect(JSON.parse(JSON.stringify({ max_tokens, temperature }))).toEqual(expected);
  });
});
