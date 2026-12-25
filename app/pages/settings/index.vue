<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { Cloud, Cpu, Plug, Save } from "@lucide/vue";
import StatusBadge from "#fobos-components/StatusBadge.vue";
import Button from "#fobos-components/Button.vue";
import {
  KEYED_PROVIDERS,
  PROVIDER_IDS,
  PROVIDERS,
  URL_PROVIDERS,
  isLocal,
  type ProviderId,
} from "@/core/adapters/LLMsManagement/providers";
import { listProviderModels } from "@/core/services/provider_models";
import {
  getApiKey,
  getBaseUrl,
  getDefaultModel,
  getGenerationSettings,
  removeApiKey,
  setApiKey,
  setBaseUrl,
  setDefaultModel,
  setGenerationSettings,
  type GenerationSettings,
} from "@/core/services/provider_settings";
import type { LocalLLMModel } from "@/core/ports/UtilsAndLLMs/LocalLLMModelsPort";
import { t, providerDescription, providerLabel } from "@/lib/i18n";

const providers = [...PROVIDER_IDS.filter(isLocal), ...KEYED_PROVIDERS];
const selected = ref<ProviderId>(providers[0]!);
const local = computed(() => isLocal(selected.value));
const hasKey = computed(() => KEYED_PROVIDERS.includes(selected.value));
const hasUrl = computed(() => URL_PROVIDERS.includes(selected.value));
const connected = ref<Partial<Record<ProviderId, boolean>>>({});
const url = ref("");
const key = ref("");
const model = ref("");
const models = ref<LocalLLMModel[]>([]);
const profile = ref<GenerationSettings["profile"]>("default");
const concurrency = ref<number | "">(1);
const keySaved = ref(false);
const answered = ref("");
const showAll = ref(false);
const found = ref<Partial<Record<ProviderId, number | null>>>({});
const keyed = ref<Partial<Record<ProviderId, string>>>({});
const keyLast = computed(() => keyed.value[selected.value]?.slice(-4) ?? "");
const featured: ProviderId[] = [
  "ollama",
  "lmstudio",
  "opencodeServer",
  "openai",
  "anthropic",
  "gemini",
  "openrouter",
  "groq",
];
const groups = computed(() =>
  [true, false].map((machine) => ({
    label: t(machine ? "onMachine" : "inCloud"),
    items: providers.filter(
      (id) =>
        isLocal(id) === machine && id !== "custom" && (showAll.value || featured.includes(id) || id === selected.value),
    ),
  })),
);
const total = providers.filter((id) => !isLocal(id) && id !== "custom").length;

function readKeys() {
  keyed.value = Object.fromEntries(KEYED_PROVIDERS.map((id) => [id, getApiKey(id) ?? undefined]));
}
function available(id: ProviderId) {
  return isLocal(id) ? found.value[id] != null : Boolean(keyed.value[id]);
}
function subtitle(id: ProviderId) {
  if (!isLocal(id)) return t(keyed.value[id] ? "keyStored" : "noKey");
  const count = found.value[id];
  return count === undefined ? t("loading") : count === null ? t("notFound") : t("modelsFound", { count });
}
onMounted(() => {
  readKeys();
  for (const id of providers.filter(isLocal)) {
    void listProviderModels(id, null, getBaseUrl(id)).then(
      (result) => (found.value[id] = result.length),
      () => (found.value[id] = null),
    );
  }
});
const testing = ref(false);
const saving = ref(false);
const feedback = ref("");
const error = ref("");
let currentTest = 0;

watch(
  selected,
  (id) => {
    currentTest++;
    testing.value = false;
    feedback.value = "";
    error.value = "";
    url.value = getBaseUrl(id) ?? "";
    key.value = "";
    keySaved.value = Boolean(getApiKey(id));
    answered.value = "";
    model.value = getDefaultModel(id);
    ({ profile: profile.value, concurrency: concurrency.value } = getGenerationSettings(id));
    models.value = [];
  },
  { immediate: true },
);

function validUrl(value: string): boolean {
  if (!value) return selected.value !== "custom";
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

// Campo vazio volta ao valor salvo; fora da faixa, vai para o limite mais próximo.
function clampConcurrency() {
  concurrency.value =
    concurrency.value === ""
      ? getGenerationSettings(selected.value).concurrency
      : Math.min(8, Math.max(1, Math.round(concurrency.value)));
  return concurrency.value;
}

function checkForm(checkCredentials = false) {
  error.value = "";
  feedback.value = "";
  if (hasUrl.value && !validUrl(url.value.trim())) error.value = t("invalidUrl");
  else if (checkCredentials && hasKey.value && selected.value !== "custom" && !key.value.trim() && !keySaved.value)
    error.value = t("missingApiKey");
  return !error.value;
}

async function testConnection() {
  if (testing.value || !checkForm(true)) return;
  const id = selected.value;
  const attempt = ++currentTest;
  testing.value = true;
  models.value = [];
  answered.value = "";
  const started = performance.now();
  try {
    const result = await listProviderModels(id, key.value.trim() || getApiKey(id), url.value.trim());
    if (attempt !== currentTest) return;
    models.value = result;
    connected.value[id] = true;
    answered.value = t("answeredIn", {
      seconds: ((performance.now() - started) / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }),
    });
    if (!result.length) feedback.value = t("connectionNoModels");
  } catch {
    if (attempt !== currentTest) return;
    connected.value[id] = false;
    error.value = t("connectionError");
  } finally {
    if (attempt === currentTest) testing.value = false;
  }
}

async function save() {
  if (saving.value || !checkForm()) return;
  const id = selected.value;
  const newKey = key.value.trim();
  saving.value = true;
  try {
    if (hasKey.value && newKey) await setApiKey(id, newKey);
    if (hasUrl.value) setBaseUrl(id, url.value);
    setDefaultModel(id, model.value);
    setGenerationSettings(id, { profile: profile.value, concurrency: clampConcurrency() });
    keySaved.value = Boolean(getApiKey(id));
    key.value = "";
    readKeys();
    delete connected.value[id];
    feedback.value = t("saved");
  } catch {
    error.value = t("saveError");
  } finally {
    saving.value = false;
  }
}

async function remove() {
  error.value = "";
  feedback.value = "";
  const id = selected.value;
  try {
    await removeApiKey(id);
    keySaved.value = false;
    readKeys();
    delete connected.value[id];
    feedback.value = t("keyRemoved");
  } catch {
    error.value = t("saveError");
  }
}
</script>

<template>
  <section class="px-8 pt-6 pb-10">
    <h2 class="font-serif text-[28px] leading-tight">{{ t("providers") }}</h2>
    <p class="mt-1 text-[13px] text-muted-foreground">{{ t("providersSubtitle") }}</p>
    <div class="mt-5 flex items-start gap-4">
      <nav class="w-[280px] shrink-0" :aria-label="t('providers')">
        <template v-for="group in groups" :key="group.label">
          <h3 class="mt-2 mb-2 text-[11px] font-bold text-muted-foreground uppercase">{{ group.label }}</h3>
          <button
            v-for="id in group.items"
            :key="id"
            type="button"
            :disabled="saving"
            class="mb-1.5 flex h-[52px] w-full items-center gap-2.5 rounded-[10px] border px-4 text-left"
            :class="selected === id ? 'bg-primary-soft' : 'bg-card'"
            :aria-pressed="selected === id"
            @click="selected = id"
          >
            <component :is="isLocal(id) ? Cpu : Cloud" class="size-4 shrink-0 text-muted-foreground" />
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-bold">{{ providerLabel(id) }}</span>
              <span class="block text-xs text-muted-foreground">{{ subtitle(id) }}</span>
            </span>
            <span class="size-2 rounded-full" :class="available(id) ? 'bg-success' : 'bg-input'" aria-hidden="true" />
          </button>
        </template>
        <button
          v-if="!showAll"
          type="button"
          class="mt-1 block text-[13px] font-bold text-primary"
          @click="showAll = true"
        >
          {{ t("showAll", { count: total }) }}
        </button>
        <button type="button" class="mt-2 block text-[13px] font-bold text-primary" @click="selected = 'custom'">
          {{ t("addEndpoint") }}
        </button>
      </nav>

      <form class="min-w-0 max-w-[660px] flex-1 rounded-xl border bg-card p-6" @submit.prevent="save">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h3 class="font-serif text-xl font-bold">{{ providerLabel(selected) }}</h3>
            <p class="mt-1 text-[13px] text-muted-foreground">{{ providerDescription(selected) }}</p>
          </div>
          <StatusBadge
            v-if="hasKey && keySaved"
            status="success"
            :label="t('keyStoredBadge')"
            class="border border-current/30 py-1"
          />
        </div>

        <label v-if="hasUrl" class="mt-6 grid gap-2 text-sm font-bold">
          {{ t("apiUrl") }}
          <input
            v-model="url"
            type="url"
            autocomplete="off"
            class="h-9 rounded-md border border-input bg-card px-3 font-normal outline-none focus:border-primary"
            :placeholder="PROVIDERS[selected].placeholder"
            :disabled="saving || testing"
          />
        </label>
        <div v-if="hasKey" class="mt-6">
          <label for="provider-key" class="mb-2 block text-sm font-bold">{{
            t(keySaved ? "replaceKey" : selected === "custom" ? "optionalKey" : "apiKey")
          }}</label>
          <input
            id="provider-key"
            v-model="key"
            type="password"
            autocomplete="off"
            class="h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-primary"
            :placeholder="selected === 'custom' ? undefined : PROVIDERS[selected].placeholder"
            :disabled="saving || testing"
          />
          <p v-if="keySaved" class="mt-2 text-xs text-muted-foreground">{{ t("keyHint", { last: keyLast }) }}</p>
        </div>

        <label class="mt-6 grid max-w-[320px] gap-2 text-sm font-bold">
          {{ t("defaultModelNew") }}
          <input
            v-model="model"
            list="provider-models"
            class="h-9 rounded-md border border-input bg-card px-3 font-normal outline-none focus:border-primary"
            :placeholder="t('selectModel')"
            :disabled="saving || testing"
          />
          <datalist id="provider-models">
            <option v-for="entry in models" :key="entry.id" :value="entry.id">{{ entry.name }}</option>
          </datalist>
        </label>

        <div class="mt-6 grid max-w-[320px] gap-2">
          <label for="provider-profile" class="text-sm font-bold">{{ t("generationMode") }}</label>
          <select
            id="provider-profile"
            v-model="profile"
            aria-describedby="provider-profile-hint"
            class="h-9 rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-primary"
            :disabled="saving || testing"
          >
            <option value="default">{{ t("generationModeDefault") }}</option>
            <option value="compact">{{ t("generationModeCompact") }}</option>
          </select>
        </div>
        <p id="provider-profile-hint" class="mt-2 text-xs text-muted-foreground">{{ t("generationModeHint") }}</p>

        <div class="mt-6 grid max-w-[320px] gap-2">
          <label for="provider-concurrency" class="text-sm font-bold">{{ t("concurrency") }}</label>
          <input
            id="provider-concurrency"
            v-model.number="concurrency"
            type="number"
            min="1"
            max="8"
            step="1"
            aria-describedby="provider-concurrency-hint"
            class="h-9 w-24 rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-primary"
            :disabled="saving || testing"
            @change="clampConcurrency"
          />
        </div>
        <p id="provider-concurrency-hint" class="mt-2 text-xs text-muted-foreground">{{ t("concurrencyHint") }}</p>

        <div class="mt-8 flex flex-wrap items-center gap-4">
          <Button
            type="button"
            variant="outlined"
            :disabled="testing || saving"
            @click="testConnection"
            class="[&_svg]:size-4"
            ><Plug />{{ t(testing ? "testingConnection" : "testConnection") }}</Button
          >
          <StatusBadge v-if="answered" status="success" :label="answered" class="border border-current/30 py-1" />
        </div>
        <p v-if="error" role="alert" class="mt-3 text-sm text-danger">{{ error }}</p>
        <p v-else-if="feedback" role="status" class="mt-3 text-sm">{{ feedback }}</p>

        <div class="mt-6 flex items-center justify-end gap-3">
          <Button
            v-if="hasKey && keySaved"
            type="button"
            variant="ghost"
            :disabled="saving || testing"
            @click="remove"
            >{{ t("removeKey") }}</Button
          >
          <Button type="submit" class="[&_svg]:size-4 w-[108px]" :disabled="saving || testing"
            ><Save />{{ t("save") }}</Button
          >
        </div>
      </form>
    </div>
  </section>
</template>
