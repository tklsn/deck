// Registro único dos provedores de IA do D.E.C.K. Todos falam Chat Completions
// (API compatível com a da OpenAI) pelo OpenAICompatibleProvider do generation-core;
// nenhum SDK novo. As URLs dos provedores na nuvem são as do sofia-app
// (server/adapters/generation/providers.ts).
import { OpenAICompatibleProvider, type Provider } from "@tklsn/generation-core";
import { createOpenCodeProvider } from "./OpenCodeServerProvider";

type StructuredMode = ConstructorParameters<typeof OpenAICompatibleProvider>[0]["structuredMode"];

export interface ProviderDef {
  label: string;
  /** URL padrão da API (termina em `/`). Vazia no `custom`, que o usuário informa. */
  url: string;
  /** Roda na máquina do usuário: não pede chave, e a URL pode ser trocada. */
  local?: boolean;
  /** `structured_outputs` (OpenAI), `tools` (APIs na nuvem) ou `json_schema` (servidores locais). */
  structuredMode: StructuredMode;
  headers?: Record<string, string>;
  normalizeModel?: (model: string) => string;
  /** Ícone do Iconify. */
  icon: string;
  /** Exemplo de chave (nuvem) ou de URL (local e custom). */
  placeholder: string;
}

export const PROVIDERS = {
  openai: {
    label: "OpenAI",
    url: "https://api.openai.com/v1/",
    structuredMode: "structured_outputs",
    normalizeModel: (m) => m.replace("openai/", ""),
    icon: "simple-icons:openai",
    placeholder: "sk-proj-...",
  },
  anthropic: {
    label: "Anthropic",
    url: "https://api.anthropic.com/v1/", // endpoint compatível com OpenAI
    structuredMode: "tools",
    headers: { "anthropic-version": "2023-06-01" },
    icon: "simple-icons:anthropic",
    placeholder: "sk-ant-api03-...",
  },
  gemini: {
    label: "Google Gemini",
    url: "https://generativelanguage.googleapis.com/v1beta/openai/",
    structuredMode: "tools",
    // A listagem devolve "models/gemini-...".
    normalizeModel: (m) => m.replace(/^models\//, ""),
    icon: "simple-icons:googlegemini",
    placeholder: "AIza...",
  },
  openrouter: {
    label: "OpenRouter",
    url: "https://openrouter.ai/api/v1/",
    structuredMode: "tools",
    headers: { "HTTP-Referer": "https://github.com/tklsn/deck", "X-Title": "Deck" },
    icon: "simple-icons:openrouter",
    placeholder: "sk-or-v1-...",
  },
  opencode: {
    label: "OpenCode Zen",
    // Só os modelos servidos por Chat Completions (GLM, Kimi, Qwen, DeepSeek...).
    url: "https://opencode.ai/zen/v1/",
    structuredMode: "tools",
    icon: "simple-icons:opencode",
    placeholder: "sk-...",
  },
  groq: {
    label: "Groq",
    url: "https://api.groq.com/openai/v1/",
    structuredMode: "tools",
    icon: "lucide:zap",
    placeholder: "gsk_...",
  },
  deepseek: {
    label: "DeepSeek",
    url: "https://api.deepseek.com/v1/",
    structuredMode: "tools",
    icon: "simple-icons:deepseek",
    placeholder: "sk-...",
  },
  mistral: {
    label: "Mistral",
    url: "https://api.mistral.ai/v1/",
    structuredMode: "tools",
    icon: "simple-icons:mistralai",
    placeholder: "...",
  },
  xai: {
    label: "xAI",
    url: "https://api.x.ai/v1/",
    structuredMode: "tools",
    icon: "lucide:bot",
    placeholder: "xai-...",
  },
  // Não é `local`: pede a senha do servidor, e a ideia segue para o provedor do modelo.
  opencodeServer: {
    label: "OpenCode (neste computador)",
    url: "http://127.0.0.1:4096/",
    structuredMode: "json_schema", // não usado: ver OpenCodeServerProvider
    icon: "simple-icons:opencode",
    placeholder: "senha do opencode serve",
  },
  custom: {
    label: "Endpoint compatível",
    url: "",
    structuredMode: "tools",
    icon: "lucide:plug",
    placeholder: "https://sua-api.exemplo.com/v1/",
  },
  ollama: {
    label: "Ollama",
    url: "http://localhost:11434/v1/",
    local: true,
    structuredMode: "json_schema",
    icon: "simple-icons:ollama",
    placeholder: "http://localhost:11434/v1/",
  },
  lmstudio: {
    label: "LM Studio",
    url: "http://localhost:1234/v1/",
    local: true,
    structuredMode: "json_schema",
    icon: "simple-icons:lmstudio",
    placeholder: "http://localhost:1234/v1/",
  },
  llamacpp: {
    label: "llama.cpp",
    url: "http://localhost:8080/v1/",
    local: true,
    structuredMode: "json_schema",
    icon: "lucide:cpu",
    placeholder: "http://localhost:8080/v1/",
  },
  jan: {
    label: "Jan",
    url: "http://localhost:1337/v1/",
    local: true,
    structuredMode: "json_schema",
    icon: "lucide:cpu",
    placeholder: "http://localhost:1337/v1/",
  },
  vllm: {
    label: "vLLM",
    url: "http://localhost:8000/v1/",
    local: true,
    structuredMode: "json_schema",
    icon: "simple-icons:vllm",
    placeholder: "http://localhost:8000/v1/",
  },
} satisfies Record<string, ProviderDef>;

export type ProviderId = keyof typeof PROVIDERS;

export const PROVIDER_IDS = Object.keys(PROVIDERS) as ProviderId[];

export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === "string" && value in PROVIDERS;
}

export function isLocal(id: ProviderId): boolean {
  return (PROVIDERS[id] as ProviderDef).local === true;
}

/** Provedores que guardam chave de API: os da nuvem e o `custom` (chave opcional). */
export const KEYED_PROVIDERS = PROVIDER_IDS.filter((id) => !isLocal(id));

/** Provedores cuja URL o usuário pode trocar: os locais e o `custom`. */
export const URL_PROVIDERS = PROVIDER_IDS.filter((id) => isLocal(id) || id === "custom" || id === "opencodeServer");

export interface ProviderConnection {
  apiKey?: string | null;
  /** URL escolhida pelo usuário; sem ela, a padrão do provedor. */
  baseURL?: string | null;
  fetch?: typeof fetch;
  /** Perfil "compact": em servidor local, limita a amostragem. */
  compact?: boolean;
}

/** URL efetiva, sempre terminada em `/`. Vazia quando o `custom` ainda não tem URL. */
export function resolveBaseURL(id: ProviderId, baseURL?: string | null): string {
  const url = (baseURL?.trim() || PROVIDERS[id].url).trim();
  if (!url) return "";
  return url.endsWith("/") ? url : `${url}/`;
}

// A amostragem local do generation-core (que não a exporta). Só no "compact", que pede um campo por vez:
// sem o limite, um modelo pequeno em loop só para no timeout; no "default", o artefato inteiro seria cortado.
const COMPACT_SAMPLING = {
  sampling: { max_tokens: 2048 },
  chatSampling: { temperature: 0.2, max_tokens: 2048 },
};

// O Ollama liga o raciocínio por padrão: modelos como o qwen3.5 gastam o contexto inteiro
// (4096 tokens) pensando e devolvem resposta vazia.
function withoutReasoning(base?: typeof fetch): typeof fetch {
  return (input, init) => {
    if (typeof init?.body === "string") {
      init = { ...init, body: JSON.stringify({ ...JSON.parse(init.body), reasoning_effort: "none" }) };
    }
    return (base ?? fetch)(input, init);
  };
}

/** Cliente de geração do generation-core para um provedor do registro. */
export function createLLMProvider(id: ProviderId, conn: ProviderConnection = {}): Provider {
  const def: ProviderDef = PROVIDERS[id];
  const baseURL = resolveBaseURL(id, conn.baseURL);
  if (!baseURL) throw new Error(`O provedor "${def.label}" precisa de uma URL nas configurações.`);
  if (id === "opencodeServer") return createOpenCodeProvider(baseURL, conn.apiKey ?? "", conn.fetch);
  return new OpenAICompatibleProvider({
    baseURL,
    // Servidores locais ignoram a chave, mas o SDK exige uma.
    apiKey: conn.apiKey || id,
    structuredMode: def.structuredMode,
    defaultHeaders: def.headers,
    normalizeModel: def.normalizeModel,
    fetch: id === "ollama" ? withoutReasoning(conn.fetch) : conn.fetch,
    ...(conn.compact && isLocal(id) ? COMPACT_SAMPLING : {}),
  });
}
