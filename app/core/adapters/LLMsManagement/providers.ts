// Registro único dos provedores de IA do D.E.C.K. Todos falam Chat Completions
// (API compatível com a da OpenAI) pelo OpenAICompatibleProvider do generation-core;
// nenhum SDK novo. As URLs dos provedores na nuvem são as do sofia-app
// (server/adapters/generation/providers.ts).
import { OpenAICompatibleProvider, type Provider } from "@tklsn/generation-core";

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
  /** Uma frase para a tela de configurações. */
  description: string;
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
    description: "Modelos GPT da OpenAI.",
    placeholder: "sk-proj-...",
  },
  anthropic: {
    label: "Anthropic",
    url: "https://api.anthropic.com/v1/", // endpoint compatível com OpenAI
    structuredMode: "tools",
    headers: { "anthropic-version": "2023-06-01" },
    icon: "simple-icons:anthropic",
    description: "Modelos Claude da Anthropic.",
    placeholder: "sk-ant-api03-...",
  },
  gemini: {
    label: "Google Gemini",
    url: "https://generativelanguage.googleapis.com/v1beta/openai/",
    structuredMode: "tools",
    // A listagem devolve "models/gemini-...".
    normalizeModel: (m) => m.replace(/^models\//, ""),
    icon: "simple-icons:googlegemini",
    description: "Modelos Gemini do Google AI Studio.",
    placeholder: "AIza...",
  },
  openrouter: {
    label: "OpenRouter",
    url: "https://openrouter.ai/api/v1/",
    structuredMode: "tools",
    headers: { "HTTP-Referer": "https://github.com/tklsn/deck", "X-Title": "Deck" },
    icon: "simple-icons:openrouter",
    description: "Centenas de modelos de vários fornecedores com uma chave só.",
    placeholder: "sk-or-v1-...",
  },
  opencode: {
    label: "OpenCode Zen",
    // Só os modelos servidos por Chat Completions (GLM, Kimi, Qwen, DeepSeek...).
    url: "https://opencode.ai/zen/v1/",
    structuredMode: "tools",
    icon: "simple-icons:opencode",
    description: "Modelos abertos do OpenCode Zen que usam Chat Completions (GLM, Kimi, Qwen).",
    placeholder: "sk-...",
  },
  groq: {
    label: "Groq",
    url: "https://api.groq.com/openai/v1/",
    structuredMode: "tools",
    icon: "lucide:zap",
    description: "Modelos abertos com inferência rápida.",
    placeholder: "gsk_...",
  },
  deepseek: {
    label: "DeepSeek",
    url: "https://api.deepseek.com/v1/",
    structuredMode: "tools",
    icon: "simple-icons:deepseek",
    description: "Modelos DeepSeek.",
    placeholder: "sk-...",
  },
  mistral: {
    label: "Mistral",
    url: "https://api.mistral.ai/v1/",
    structuredMode: "tools",
    icon: "simple-icons:mistralai",
    description: "Modelos da Mistral AI.",
    placeholder: "...",
  },
  xai: {
    label: "xAI",
    url: "https://api.x.ai/v1/",
    structuredMode: "tools",
    icon: "lucide:bot",
    description: "Modelos Grok da xAI.",
    placeholder: "xai-...",
  },
  custom: {
    label: "Endpoint compatível",
    url: "",
    structuredMode: "tools",
    icon: "lucide:plug",
    description: "Qualquer API compatível com a da OpenAI (Together, Fireworks, Azure OpenAI, LocalAI...).",
    placeholder: "https://sua-api.exemplo.com/v1/",
  },
  ollama: {
    label: "Ollama",
    url: "http://localhost:11434/v1/",
    local: true,
    structuredMode: "json_schema",
    icon: "simple-icons:ollama",
    description: "Modelos rodando no Ollama.",
    placeholder: "http://localhost:11434/v1/",
  },
  lmstudio: {
    label: "LM Studio",
    url: "http://localhost:1234/v1/",
    local: true,
    structuredMode: "json_schema",
    icon: "simple-icons:lmstudio",
    description: "Servidor local do LM Studio.",
    placeholder: "http://localhost:1234/v1/",
  },
  llamacpp: {
    label: "llama.cpp",
    url: "http://localhost:8080/v1/",
    local: true,
    structuredMode: "json_schema",
    icon: "lucide:cpu",
    description: "llama-server do llama.cpp.",
    placeholder: "http://localhost:8080/v1/",
  },
  jan: {
    label: "Jan",
    url: "http://localhost:1337/v1/",
    local: true,
    structuredMode: "json_schema",
    icon: "lucide:cpu",
    description: "Servidor local do Jan.",
    placeholder: "http://localhost:1337/v1/",
  },
  vllm: {
    label: "vLLM",
    url: "http://localhost:8000/v1/",
    local: true,
    structuredMode: "json_schema",
    icon: "simple-icons:vllm",
    description: "Servidor do vLLM, na sua máquina ou na rede.",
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
export const URL_PROVIDERS = PROVIDER_IDS.filter((id) => isLocal(id) || id === "custom");

export interface ProviderConnection {
  apiKey?: string | null;
  /** URL escolhida pelo usuário; sem ela, a padrão do provedor. */
  baseURL?: string | null;
}

/** URL efetiva, sempre terminada em `/`. Vazia quando o `custom` ainda não tem URL. */
export function resolveBaseURL(id: ProviderId, baseURL?: string | null): string {
  const url = (baseURL?.trim() || PROVIDERS[id].url).trim();
  if (!url) return "";
  return url.endsWith("/") ? url : `${url}/`;
}

/** Cliente de geração do generation-core para um provedor do registro. */
export function createLLMProvider(id: ProviderId, conn: ProviderConnection = {}): Provider {
  const def: ProviderDef = PROVIDERS[id];
  const baseURL = resolveBaseURL(id, conn.baseURL);
  if (!baseURL) throw new Error(`O provedor "${def.label}" precisa de uma URL nas configurações.`);
  return new OpenAICompatibleProvider({
    baseURL,
    // Servidores locais ignoram a chave, mas o SDK exige uma.
    apiKey: conn.apiKey || id,
    structuredMode: def.structuredMode,
    defaultHeaders: def.headers,
    normalizeModel: def.normalizeModel,
  });
}
