import { createProvider, createState, exampleFromSchema, type ProviderName } from "@tklsn/generation-core";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { starterProjectDB as db } from "../../database/StarterProjectDB";
import { generateProject, saveState } from "../../services/generation";
import {
  getApiKey,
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
      const pkg = optionsOf(createProvider({ provider: id as ProviderName, apiKey: "k" }));
      expect(ours.baseURL, id).toBe(pkg.baseURL);
      expect(ours.structuredMode, id).toBe(pkg.structuredMode);
      expect(ours.defaultHeaders, id).toEqual(pkg.defaultHeaders);
    }
  });

  it.each(PROVIDER_IDS.filter((id) => id !== "custom"))("%s: URL https/http terminada em / e modo coerente", (id) => {
    const def = PROVIDERS[id];
    const opts = optionsOf(createLLMProvider(id, { apiKey: "k" }));
    expect(opts.baseURL).toBe(def.url);
    expect(opts.baseURL).toMatch(/^https?:\/\/.+\/$/);
    if ("local" in def && def.local) expect(opts.structuredMode).toBe("json_schema");
    else expect(["tools", "structured_outputs"]).toContain(opts.structuredMode);
  });

  it("URL escolhida pelo usuário vale e ganha a barra final", () => {
    expect(resolveBaseURL("ollama", "http://192.168.0.10:11434/v1")).toBe("http://192.168.0.10:11434/v1/");
    expect(resolveBaseURL("ollama", "  ")).toBe(PROVIDERS.ollama.url);
    expect(optionsOf(createLLMProvider("vllm", { baseURL: "http://gpu:8000/v1" })).baseURL).toBe("http://gpu:8000/v1/");
  });

  it("custom sem URL dá erro claro", () => {
    expect(() => createLLMProvider("custom")).toThrow(/precisa de uma URL/);
  });

  it("chaves só para nuvem e custom; URL só para locais e custom", () => {
    expect(KEYED_PROVIDERS).toEqual(expect.arrayContaining(["openai", "gemini", "groq", "deepseek", "mistral", "xai", "opencode", "custom"]));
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

// ─── geração ponta a ponta contra um servidor falso compatível com a OpenAI ──────

interface Received {
  url: string;
  headers: IncomingHttpHeaders;
  body: { model: string; stream?: boolean; tools?: { function: { name: string; parameters: Record<string, unknown> } }[] };
}

let server: Server;
let baseURL: string;
const received: Received[] = [];

/** Responde a cada chamada com uma tool call válida para o schema pedido (em stream ou não). */
function fakeOpenAI(req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse) {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const body = JSON.parse(raw || "{}") as Received["body"];
    received.push({ url: req.url ?? "", headers: req.headers, body });
    const tool = body.tools?.[0]?.function;
    const args = JSON.stringify(exampleFromSchema(tool?.parameters ?? {}));
    const id = "chatcmpl-teste";
    if (body.stream) {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      const chunk = (delta: object, finish: string | null) =>
        res.write(`data: ${JSON.stringify({ id, object: "chat.completion.chunk", created: 0, model: body.model, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
      chunk({ role: "assistant", tool_calls: [{ index: 0, id: "call_1", type: "function", function: { name: tool?.name, arguments: "" } }] }, null);
      chunk({ tool_calls: [{ index: 0, function: { arguments: args } }] }, null);
      chunk({}, "tool_calls");
      res.end("data: [DONE]\n\n");
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      id, object: "chat.completion", created: 0, model: body.model,
      choices: [{ index: 0, finish_reason: "tool_calls", message: { role: "assistant", content: null, tool_calls: [{ id: "call_1", type: "function", function: { name: tool?.name, arguments: args } }] } }],
    }));
  });
}

beforeAll(async () => {
  server = createServer(fakeOpenAI);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  baseURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
});

afterAll(() => new Promise<void>((r) => server.close(() => r())));

describe("provedor custom contra um servidor falso", () => {
  it("gera o projeto inteiro com a URL, a chave e o modelo escolhidos", async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
    loadBaseUrls({ custom: baseURL });
    loadApiKeys({ custom: "chave-do-custom" });

    const state = createState({ title: "App", prompt: "uma ideia", language: "pt-BR", provider: "custom", model: "meu-modelo" });
    await saveState(state);
    const result = await generateProject(state.id); // sem provider injetado: usa o registro

    expect(result.errors).toEqual({});
    expect(result.status).toMatchObject({ expandedPrompt: "SUCCESS", projectArchitecture: "SUCCESS", epics: "SUCCESS" });
    expect(received.length).toBeGreaterThan(5);
    for (const r of received) {
      expect(r.url).toBe("/v1/chat/completions");
      expect(r.body.model).toBe("meu-modelo");
      expect(r.headers.authorization).toBe("Bearer chave-do-custom");
      expect(r.body.tools?.[0]?.function.name).toBeTruthy(); // custom usa function calling
    }
  });
});
