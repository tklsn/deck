<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Cloud, Cpu, Eye, EyeOff, KeyRound, Plug } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import Input from "#fobos-components/Input.vue";
import {
  KEYED_PROVIDERS, PROVIDER_IDS, PROVIDERS, URL_PROVIDERS, isLocal,
  type ProviderId,
} from "@/core/adapters/LLMsManagement/providers";
import { listProviderModels } from "@/core/services/provider_models";
import {
  getApiKey, getBaseUrl, getDefaultModel, removeApiKey, setApiKey, setBaseUrl, setDefaultModel,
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
const keySaved = ref(false);
const showKey = ref(false);
const testing = ref(false);
const saving = ref(false);
const feedback = ref("");
const error = ref("");
let currentTest = 0;

watch(selected, (id) => {
  currentTest++;
  testing.value = false;
  feedback.value = "";
  error.value = "";
  url.value = getBaseUrl(id) ?? "";
  key.value = "";
  keySaved.value = Boolean(getApiKey(id));
  showKey.value = false;
  model.value = getDefaultModel(id);
  models.value = [];
}, { immediate: true });

function validUrl(value: string): boolean {
  if (!value) return selected.value !== "custom";
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function checkForm(checkCredentials = false) {
  error.value = "";
  feedback.value = "";
  if (hasUrl.value && !validUrl(url.value.trim())) error.value = t("invalidUrl");
  else if (checkCredentials && hasKey.value && selected.value !== "custom" && !key.value.trim() && !keySaved.value) error.value = t("missingApiKey");
  return !error.value;
}

async function testConnection() {
  if (testing.value || !checkForm(true)) return;
  const id = selected.value;
  const attempt = ++currentTest;
  testing.value = true;
  models.value = [];
  try {
    const result = await listProviderModels(id, key.value.trim() || getApiKey(id), url.value.trim());
    if (attempt !== currentTest) return;
    models.value = result;
    connected.value[id] = true;
    feedback.value = t(result.length ? "connectionOk" : "connectionNoModels");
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
    keySaved.value = Boolean(getApiKey(id));
    key.value = "";
    showKey.value = false;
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
    delete connected.value[id];
    feedback.value = t("keyRemoved");
  } catch {
    error.value = t("saveError");
  }
}
</script>

<template>
  <div class="grid flex-1 gap-0 sm:grid-cols-[13rem_minmax(0,1fr)]">
    <nav class="max-h-48 space-y-1 overflow-auto border-b p-3 sm:max-h-none sm:border-r sm:border-b-0" :aria-label="t('providers')">
      <Button v-for="id in providers" :key="id" :disabled="saving" variant="ghost" class="w-full justify-start" :class="{ 'bg-primary-soft text-primary-soft-foreground': selected === id }" :aria-pressed="selected === id" @click="selected = id">
        <component :is="isLocal(id) ? Cpu : Cloud" />
        <span class="flex-1 truncate text-left">{{ providerLabel(id) }}</span>
        <span v-if="connected[id] !== undefined" class="size-2 rounded-full" :class="connected[id] ? 'bg-primary' : 'bg-danger'" :aria-label="t(connected[id] ? 'connectionOk' : 'connectionError')" />
      </Button>
    </nav>
    <section class="p-5 sm:p-7">
      <header class="mb-6 space-y-1">
        <h2 class="flex items-center gap-2 text-lg font-semibold">
          <component :is="local ? Cpu : Cloud" class="size-5 text-primary" />{{ providerLabel(selected) }}
        </h2>
        <p class="text-sm text-muted-foreground">{{ providerDescription(selected) }}</p>
      </header>
      <form class="max-w-lg space-y-4" @submit.prevent="save">
        <label v-if="hasUrl" class="grid gap-2 text-sm font-medium">
          {{ t('apiUrl') }}
          <Input class="deck-fobos-muted" v-model="url" type="url" autocomplete="off" :placeholder="PROVIDERS[selected].placeholder" :disabled="saving || testing" />
        </label>
        <div v-if="hasKey" class="space-y-2">
          <label for="provider-key" class="flex items-center gap-2 text-sm font-medium">
            <KeyRound class="size-4" />{{ t(selected === 'custom' ? 'optionalKey' : 'apiKey') }}
          </label>
          <div class="flex gap-2">
            <Input class="deck-fobos-muted" id="provider-key" v-model="key" :type="showKey ? 'text' : 'password'" autocomplete="off" :placeholder="keySaved ? '••••••••' : selected === 'custom' ? undefined : PROVIDERS[selected].placeholder" :disabled="saving || testing" />
            <Button size="icon" variant="outline" type="button" :aria-label="t(showKey ? 'hideKey' : 'showKey')" :title="t(showKey ? 'hideKey' : 'showKey')" @click="showKey = !showKey"><component :is="showKey ? EyeOff : Eye" /></Button>
          </div>
          <Button v-if="keySaved" type="button" variant="destructive" size="sm" :disabled="saving || testing" @click="remove">{{ t('removeKey') }}</Button>
        </div>
        <label class="grid gap-2 text-sm font-medium">
          {{ t('defaultModel') }}
          <Input class="deck-fobos-muted" v-model="model" list="provider-models" :placeholder="t('selectModel')" :disabled="saving || testing" />
          <datalist id="provider-models">
            <option v-for="entry in models" :key="entry.id" :value="entry.id">{{ entry.name }}</option>
          </datalist>
        </label>
        <div class="flex flex-wrap gap-2">
          <Button type="submit" :disabled="saving || testing">{{ t('save') }}</Button>
          <Button type="button" variant="outline" :disabled="testing || saving" @click="testConnection"><Plug />{{ t(testing ? 'testingConnection' : 'testConnection') }}</Button>
        </div>
        <p v-if="error" role="alert" class="text-sm text-danger">{{ error }}</p>
        <p v-else-if="feedback" role="status" class="text-sm">{{ feedback }}</p>
      </form>
    </section>
  </div>
</template>
