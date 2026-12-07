import { providerLabel } from "@/lib/i18n";
import { ref, watch, type Ref } from "vue";
import {
  PROVIDERS,
  PROVIDER_IDS,
  isLocal,
  type ProviderId,
} from "../adapters/LLMsManagement/providers";
import type { LocalLLMModel } from "../ports/UtilsAndLLMs/LocalLLMModelsPort";
import { listProviderModels } from "../services/provider_models";
import { getApiKey, getBaseUrl, getDefaultModel } from "../services/provider_settings";

export type ProviderValue = ProviderId;

export interface ProviderEntry {
  value: ProviderValue;
  label: string;
  enabled: boolean;
  icon: string;
  local: boolean;
}

// Na lista: primeiro os que rodam na máquina, depois os da nuvem, e o endpoint custom por último.
const LOCAL_IDS = PROVIDER_IDS.filter(isLocal);
const ORDER: ProviderId[] = [
  ...LOCAL_IDS,
  ...PROVIDER_IDS.filter((id) => !isLocal(id) && id !== "custom"),
  "custom",
];

const DEFAULT_PROVIDERS: ProviderEntry[] = ORDER.map((id) => ({
  value: id,
  label: providerLabel(id),
  enabled: false,
  icon: PROVIDERS[id].icon,
  local: isLocal(id),
}));

export interface UseProviderModelSelectOptions {
  provider: Ref<ProviderValue | undefined | "">;
  setProvider: (value: ProviderValue) => void;
  setModel: (id: string) => void;
}

export function useProviderModelSelect(opts: UseProviderModelSelectOptions) {
  const providers = ref<ProviderEntry[]>(
    DEFAULT_PROVIDERS.map((p) => ({ ...p })),
  );
  const availableModels = ref<LocalLLMModel[]>([]);
  const detecting = ref(false);
  const loadingModels = ref(false);
  const apiKeyMissing = ref(false);
  let suppressWatch = false;
  let requestId = 0;

  async function tryListLocal(p: ProviderId): Promise<LocalLLMModel[] | null> {
    try {
      return await listProviderModels(p, null, getBaseUrl(p));
    } catch {
      return null;
    }
  }

  /** Nuvem: precisa da chave. Custom: precisa da URL; a chave é opcional. */
  function isConfigured(p: ProviderId): boolean {
    if (p === "custom") return getBaseUrl(p) !== null;
    return getApiKey(p) !== null;
  }

  function findEntry(v: ProviderValue): ProviderEntry {
    return providers.value.find((p) => p.value === v)!;
  }

  async function loadModels(p: ProviderValue, initialModel?: string): Promise<void> {
    const request = ++requestId;
    loadingModels.value = true;
    apiKeyMissing.value = false;
    availableModels.value = [];
    opts.setModel("");
    try {
      if (!isLocal(p) && !isConfigured(p)) {
        apiKeyMissing.value = true;
        return;
      }
      const preferred = initialModel || getDefaultModel(p);
      try {
        const models = await listProviderModels(p, getApiKey(p), getBaseUrl(p));
        if (request === requestId) availableModels.value = models;
      } catch {
        // Alguns endpoints aceitam geração, mas a listagem exige outra permissão.
      }
      if (request === requestId) opts.setModel(preferred || availableModels.value[0]?.id || "");
    } finally {
      if (request === requestId) loadingModels.value = false;
    }
  }

  async function detect(initial?: {
    provider?: ProviderValue;
    model?: string;
  }): Promise<void> {
    detecting.value = true;
    suppressWatch = true;
    availableModels.value = [];
    apiKeyMissing.value = false;
    try {
      const localModels = new Map(
        await Promise.all(LOCAL_IDS.map(async (id) => [id, await tryListLocal(id)] as const)),
      );
      for (const entry of providers.value) {
        entry.enabled = entry.local ? localModels.get(entry.value) != null : isConfigured(entry.value);
      }

      const currentValue = (opts.provider.value ?? undefined) as
        | ProviderValue
        | undefined;
      let target: ProviderValue | undefined = initial?.provider ?? currentValue;
      if (!target || (!findEntry(target).enabled && !initial?.provider)) {
        target = providers.value.find((p) => p.enabled && (localModels.get(p.value)?.length ?? 1) > 0)?.value
          ?? providers.value.find((p) => p.enabled)?.value;
      }
      if (!target) return;

      if (target === initial?.provider) findEntry(target).enabled = true;
      opts.setProvider(target);

      const cached = localModels.get(target) ?? null;

      if (cached !== null) {
        availableModels.value = cached;
        const wantedModel = (target === initial?.provider ? initial.model : undefined) || getDefaultModel(target) || cached[0]?.id || "";
        opts.setModel(wantedModel);
      } else {
        await loadModels(target, target === initial?.provider ? initial.model : undefined);
      }
    } finally {
      detecting.value = false;
      suppressWatch = false;
    }
  }

  watch(
    () => opts.provider.value,
    (newProvider) => {
      if (suppressWatch || !newProvider) return;
      loadModels(newProvider as ProviderValue);
    },
    { flush: "sync" },
  );

  return {
    providers,
    availableModels,
    detecting,
    loadingModels,
    apiKeyMissing,
    detect,
    loadModels,
  };
}
