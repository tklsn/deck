<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  PROVIDERS,
  PROVIDER_IDS,
  isLocal,
  type ProviderId,
} from "@/core/adapters/LLMsManagement/providers";
import {
  getApiKey,
  getBaseUrl,
  removeApiKey,
  setApiKey,
  setBaseUrl,
} from "@/core/services/provider_settings";
import { Icon } from "@iconify/vue";
import { computed, onMounted, ref } from "vue";

interface KeyEntry {
  id: ProviderId;
  configured: boolean;
  inputValue: string;
  showKey: boolean;
  saved: boolean;
}

interface UrlEntry {
  id: ProviderId;
  inputValue: string;
  saved: boolean;
  error: string;
}

const CLOUD_IDS = PROVIDER_IDS.filter((id) => !isLocal(id) && id !== "custom");
const LOCAL_IDS = PROVIDER_IDS.filter(isLocal);

const keys = ref<KeyEntry[]>(
  [...CLOUD_IDS, "custom" as const].map((id) => ({
    id,
    configured: false,
    inputValue: "",
    showKey: false,
    saved: false,
  })),
);
const cloud = computed(() => keys.value.filter((k) => k.id !== "custom"));
const customKey = computed(() => keys.value.find((k) => k.id === "custom")!);

const urls = ref<UrlEntry[]>(
  [...LOCAL_IDS, "custom" as const].map((id) => ({ id, inputValue: "", saved: false, error: "" })),
);
const localUrls = computed(() => urls.value.filter((u) => u.id !== "custom"));
const customUrl = computed(() => urls.value.find((u) => u.id === "custom")!);

const configuredCount = computed(() => cloud.value.filter((p) => p.configured).length);

onMounted(() => {
  for (const k of keys.value) k.configured = getApiKey(k.id) !== null;
  for (const u of urls.value) u.inputValue = getBaseUrl(u.id) ?? "";
});

function flashSaved(entry: { saved: boolean }) {
  entry.saved = true;
  setTimeout(() => (entry.saved = false), 2000);
}

async function saveKey(k: KeyEntry) {
  const key = k.inputValue.trim();
  if (!key) return;
  await setApiKey(k.id, key);
  k.configured = true;
  k.inputValue = "";
  k.showKey = false;
  flashSaved(k);
}

async function removeKey(k: KeyEntry) {
  await removeApiKey(k.id);
  k.configured = false;
  k.inputValue = "";
  k.showKey = false;
}

function saveUrl(u: UrlEntry) {
  const value = u.inputValue.trim();
  u.error = "";
  if (value) {
    try {
      const parsed = new URL(value);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error();
    } catch {
      u.error = "Use uma URL completa, começando com http:// ou https://.";
      return;
    }
  }
  setBaseUrl(u.id, value);
  flashSaved(u);
}

function maskedPreview(id: ProviderId): string {
  const key = getApiKey(id);
  if (!key) return "";
  return key.slice(0, 8) + "••••••••••••••••";
}
</script>

<template>
  <main class="min-h-full w-full p-6 lg:p-8">
    <div class="mx-auto flex max-w-2xl flex-col gap-8">
      <!-- Header -->
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div class="mb-1 flex items-center gap-2.5">
            <div class="bg-muted rounded-lg p-1.5">
              <Icon icon="lucide:key-round" class="text-muted-foreground h-4 w-4" />
            </div>
            <h1 class="text-lg font-semibold tracking-tight">Provedores de IA</h1>
          </div>
          <p class="text-muted-foreground ml-0.5 text-sm">
            Chaves dos provedores na nuvem e endereços dos servidores na sua máquina.
          </p>
        </div>
        <div class="text-muted-foreground bg-muted flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs">
          <span
            class="h-1.5 w-1.5 rounded-full"
            :class="configuredCount > 0 ? 'bg-primary' : 'bg-muted-foreground/40'"
          />
          {{ configuredCount }}/{{ cloud.length }} com chave
        </div>
      </div>

      <!-- Nuvem -->
      <section class="flex flex-col gap-3" aria-labelledby="cloud-title">
        <h2 id="cloud-title" class="text-sm font-semibold">Na nuvem</h2>
        <div
          v-for="p in cloud"
          :key="p.id"
          class="bg-card rounded-xl border transition-colors duration-200"
          :class="p.configured ? 'border-primary/30' : 'border-border'"
        >
          <div class="flex items-center justify-between gap-3 px-5 py-4">
            <div class="flex min-w-0 items-center gap-3">
              <div class="bg-background border-border/60 rounded-lg border p-2 shadow-xs">
                <Icon
                  :icon="PROVIDERS[p.id].icon"
                  class="h-4 w-4"
                  :class="p.configured ? 'text-foreground' : 'text-muted-foreground'"
                  aria-hidden="true"
                />
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="text-sm font-medium">{{ PROVIDERS[p.id].label }}</span>
                  <span
                    v-if="p.configured"
                    class="border-primary/30 bg-primary/10 text-foreground inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium"
                  >
                    <Icon icon="lucide:check" class="h-2.5 w-2.5" aria-hidden="true" />
                    Ativa
                  </span>
                </div>
                <p class="text-muted-foreground mt-0.5 text-xs">{{ PROVIDERS[p.id].description }}</p>
              </div>
            </div>
            <button
              v-if="p.configured"
              class="text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer rounded-md p-1.5 transition-colors duration-150"
              :aria-label="`Remover chave de ${PROVIDERS[p.id].label}`"
              title="Remover chave"
              @click="removeKey(p)"
            >
              <Icon icon="lucide:trash-2" class="h-3.5 w-3.5" />
            </button>
          </div>

          <div class="bg-border h-px" />

          <div class="space-y-3 px-5 py-4">
            <div
              v-if="p.configured"
              class="bg-muted/50 border-border/50 flex items-center gap-2 rounded-lg border px-3 py-2"
            >
              <Icon icon="lucide:lock-keyhole" class="text-muted-foreground h-3.5 w-3.5 shrink-0" />
              <span class="text-muted-foreground flex-1 truncate font-mono text-xs tracking-widest">
                {{ maskedPreview(p.id) }}
              </span>
              <span class="text-muted-foreground shrink-0 text-[10px]">armazenada</span>
            </div>

            <div class="space-y-2">
              <label :for="`key-${p.id}`" class="text-muted-foreground text-xs font-medium">
                {{ p.configured ? "Atualizar chave" : "Chave de API" }}
              </label>
              <div class="flex gap-2">
                <div class="relative flex-1">
                  <Input
                    :id="`key-${p.id}`"
                    v-model="p.inputValue"
                    :type="p.showKey ? 'text' : 'password'"
                    :placeholder="PROVIDERS[p.id].placeholder"
                    autocomplete="off"
                    class="pr-9 font-mono text-xs"
                    @keydown.enter="saveKey(p)"
                  />
                  <button
                    type="button"
                    class="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer transition-colors"
                    :aria-label="p.showKey ? 'Esconder chave' : 'Mostrar chave'"
                    @click="p.showKey = !p.showKey"
                  >
                    <Icon :icon="p.showKey ? 'lucide:eye-off' : 'lucide:eye'" class="h-3.5 w-3.5" />
                  </button>
                </div>
                <Button
                  :disabled="!p.inputValue.trim()"
                  size="sm"
                  class="min-w-16 shrink-0"
                  @click="saveKey(p)"
                >
                  <Icon v-if="p.saved" icon="lucide:check" class="mr-1.5 h-3.5 w-3.5" />
                  {{ p.saved ? "Salvo!" : "Salvar" }}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Endpoint compatível -->
      <section class="flex flex-col gap-3" aria-labelledby="custom-title">
        <h2 id="custom-title" class="text-sm font-semibold">{{ PROVIDERS.custom.label }}</h2>
        <div class="bg-card space-y-4 rounded-xl border px-5 py-4">
          <p class="text-muted-foreground text-xs">{{ PROVIDERS.custom.description }}</p>

          <div class="space-y-2">
            <label for="url-custom" class="text-muted-foreground text-xs font-medium">URL da API</label>
            <div class="flex gap-2">
              <Input
                id="url-custom"
                v-model="customUrl.inputValue"
                type="url"
                inputmode="url"
                autocomplete="off"
                :placeholder="PROVIDERS.custom.placeholder"
                :aria-invalid="!!customUrl.error"
                class="flex-1 font-mono text-xs"
                @keydown.enter="saveUrl(customUrl)"
              />
              <Button size="sm" class="min-w-16 shrink-0" @click="saveUrl(customUrl)">
                <Icon v-if="customUrl.saved" icon="lucide:check" class="mr-1.5 h-3.5 w-3.5" />
                {{ customUrl.saved ? "Salvo!" : "Salvar" }}
              </Button>
            </div>
            <p v-if="customUrl.error" class="text-destructive text-xs">{{ customUrl.error }}</p>
          </div>

          <div class="space-y-2">
            <label for="key-custom" class="text-muted-foreground text-xs font-medium">
              Chave de API (opcional)
            </label>
            <p
              v-if="customKey.configured"
              class="text-muted-foreground flex items-center gap-2 font-mono text-xs tracking-widest"
            >
              <Icon icon="lucide:lock-keyhole" class="h-3.5 w-3.5 shrink-0" />
              {{ maskedPreview("custom") }}
              <button
                class="text-muted-foreground hover:text-destructive ml-auto cursor-pointer font-sans tracking-normal underline-offset-2 hover:underline"
                @click="removeKey(customKey)"
              >
                Remover
              </button>
            </p>
            <div class="flex gap-2">
              <Input
                id="key-custom"
                v-model="customKey.inputValue"
                type="password"
                autocomplete="off"
                placeholder="Deixe em branco se o servidor não pede chave"
                class="flex-1 font-mono text-xs"
                @keydown.enter="saveKey(customKey)"
              />
              <Button
                :disabled="!customKey.inputValue.trim()"
                size="sm"
                class="min-w-16 shrink-0"
                @click="saveKey(customKey)"
              >
                <Icon v-if="customKey.saved" icon="lucide:check" class="mr-1.5 h-3.5 w-3.5" />
                {{ customKey.saved ? "Salvo!" : "Salvar" }}
              </Button>
            </div>
          </div>
        </div>
      </section>

      <!-- Na máquina -->
      <section class="flex flex-col gap-3" aria-labelledby="local-title">
        <div>
          <h2 id="local-title" class="text-sm font-semibold">Na sua máquina</h2>
          <p class="text-muted-foreground mt-0.5 text-xs">
            Não pedem chave. Deixe a URL em branco para usar a padrão, ou aponte para outro computador da rede.
          </p>
        </div>
        <div class="bg-card divide-y rounded-xl border">
          <div v-for="u in localUrls" :key="u.id" class="space-y-2 px-5 py-4">
            <label :for="`url-${u.id}`" class="flex items-center gap-2 text-sm font-medium">
              <Icon :icon="PROVIDERS[u.id].icon" class="text-muted-foreground h-4 w-4" aria-hidden="true" />
              {{ PROVIDERS[u.id].label }}
            </label>
            <div class="flex gap-2">
              <Input
                :id="`url-${u.id}`"
                v-model="u.inputValue"
                type="url"
                inputmode="url"
                autocomplete="off"
                :placeholder="PROVIDERS[u.id].placeholder"
                :aria-invalid="!!u.error"
                class="flex-1 font-mono text-xs"
                @keydown.enter="saveUrl(u)"
              />
              <Button variant="outline" size="sm" class="min-w-16 shrink-0" @click="saveUrl(u)">
                <Icon v-if="u.saved" icon="lucide:check" class="mr-1.5 h-3.5 w-3.5" />
                {{ u.saved ? "Salvo!" : "Salvar" }}
              </Button>
            </div>
            <p v-if="u.error" class="text-destructive text-xs">{{ u.error }}</p>
          </div>
        </div>
      </section>

      <p class="text-muted-foreground text-center text-xs">
        As chaves ficam no seu dispositivo, criptografadas pelo sistema operacional, e só vão para o provedor escolhido em cada geração.
      </p>
    </div>
  </main>
</template>
