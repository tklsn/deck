import { ExternalLLMModelsAdapter } from "../adapters/LLMsManagement/ExternalLLMModelsAdapter";
import { LocalLLMModelsAdapter } from "../adapters/LLMsManagement/LocalLLMModelsAdapter";
import { isLocal, resolveBaseURL, type ProviderId } from "../adapters/LLMsManagement/providers";
import { listOpenCodeModels } from "../adapters/LLMsManagement/OpenCodeServerProvider";

export function listProviderModels(provider: ProviderId, apiKey?: string | null, baseURL?: string | null) {
  if (isLocal(provider)) return new LocalLLMModelsAdapter({ provider, baseURL }).listModels();
  if (provider === "opencodeServer") return listOpenCodeModels(resolveBaseURL(provider, baseURL), apiKey ?? "");
  return new ExternalLLMModelsAdapter(provider, apiKey ?? "", baseURL).listModels();
}
