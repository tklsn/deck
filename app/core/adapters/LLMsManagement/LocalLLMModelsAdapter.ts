import OpenAI from "openai";
import type {
  LocalLLMModel,
  LocalLLMModelsPort,
} from "../../ports/UtilsAndLLMs/LocalLLMModelsPort";
import { resolveBaseURL, type ProviderId } from "./providers";

export interface LocalLLMConfig {
  provider: ProviderId;
  /** URL escolhida pelo usuário; sem ela, a padrão do provedor. */
  baseURL?: string | null;
}

export class LocalLLMModelsAdapter implements LocalLLMModelsPort {
  private client: OpenAI;

  constructor(config: LocalLLMConfig) {
    this.client = new OpenAI({
      baseURL: resolveBaseURL(config.provider, config.baseURL),
      apiKey: config.provider, // servidores locais ignoram a chave, mas o SDK exige uma
      dangerouslyAllowBrowser: true,
      timeout: 5000,
      maxRetries: 0,
    });
  }

  async listModels(): Promise<LocalLLMModel[]> {
    const response = await this.client.models.list();
    return response.data.map((m) => ({ id: m.id, name: m.id }));
  }
}
