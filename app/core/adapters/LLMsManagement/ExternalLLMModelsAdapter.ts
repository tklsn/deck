import type {
  LocalLLMModel,
  LocalLLMModelsPort,
} from "../../ports/UtilsAndLLMs/LocalLLMModelsPort";
import { resolveBaseURL, type ProviderId } from "./providers";

interface OpenAIModelsResponse {
  data: Array<{ id: string }>;
}

interface AnthropicModelsResponse {
  data: Array<{ id: string; display_name?: string }>;
}

interface OpenRouterModelsResponse {
  data: Array<{ id: string; name?: string }>;
}

async function mainProcessGet<T>(url: string, headers: Record<string, string>): Promise<T> {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export class ExternalLLMModelsAdapter implements LocalLLMModelsPort {
  private provider: ProviderId;
  private apiKey: string;
  private baseURL: string;

  constructor(provider: ProviderId, apiKey: string, baseURL?: string | null) {
    this.provider = provider;
    this.apiKey = apiKey;
    this.baseURL = resolveBaseURL(provider, baseURL);
  }

  async listModels(): Promise<LocalLLMModel[]> {
    if (this.provider === "anthropic") {
      return this._listAnthropicModels();
    }
    if (this.provider === "openrouter") {
      return this._listOpenRouterModels();
    }
    return this._listOpenAICompatibleModels();
  }

  private async _listOpenRouterModels(): Promise<LocalLLMModel[]> {
    const url = `${this.baseURL}models`;
    const data = await mainProcessGet<OpenRouterModelsResponse>(url, {
      Authorization: `Bearer ${this.apiKey}`,
    });
    return data.data.map((m) => ({ id: m.id, name: m.name ?? m.id }));
  }

  private async _listOpenAICompatibleModels(): Promise<LocalLLMModel[]> {
    const url = `${this.baseURL}models`;
    // O `custom` pode não pedir chave.
    const headers: Record<string, string> = this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {};
    const data = await mainProcessGet<OpenAIModelsResponse>(url, headers);
    return data.data.map((m) => ({ id: m.id, name: m.id }));
  }

  private async _listAnthropicModels(): Promise<LocalLLMModel[]> {
    const data = await mainProcessGet<AnthropicModelsResponse>(
      `${this.baseURL}models`,
      {
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
      },
    );
    return data.data.map((m) => ({ id: m.id, name: m.display_name ?? m.id }));
  }
}
