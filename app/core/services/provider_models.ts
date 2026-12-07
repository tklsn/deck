import { ExternalLLMModelsAdapter } from "../adapters/LLMsManagement/ExternalLLMModelsAdapter";
import { LocalLLMModelsAdapter } from "../adapters/LLMsManagement/LocalLLMModelsAdapter";
import { isLocal, type ProviderId } from "../adapters/LLMsManagement/providers";

export function listProviderModels(provider: ProviderId, apiKey?: string | null, baseURL?: string | null) {
  if (isLocal(provider)) return new LocalLLMModelsAdapter({ provider, baseURL }).listModels();
  return new ExternalLLMModelsAdapter(provider, apiKey ?? "", baseURL).listModels();
}
