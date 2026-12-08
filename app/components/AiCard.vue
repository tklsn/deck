<script setup lang="ts">
import { Cloud, Monitor, Repeat } from "@lucide/vue";
import { computed, ref } from "vue";
import ProviderModelSelect from "@/components/ProviderModelSelect.vue";
import Button from "#fobos-components/Button.vue";
import { isLocal, type ProviderId } from "@/core/adapters/LLMsManagement/providers";
import { providerLabel, t } from "@/lib/i18n";

const provider = defineModel<ProviderId | "">("provider", { default: "" });
const model = defineModel<string>("model", { default: "" });
const detecting = defineModel<boolean>("detecting", { default: true });
const props = defineProps<{ initialProvider?: ProviderId; initialModel?: string; announce?: boolean }>();

const open = ref(false);
const ready = computed(() => Boolean(provider.value && model.value.trim()));
const local = computed(() => !provider.value || isLocal(provider.value));
const title = computed(() => {
  if (detecting.value) return t("detecting");
  if (!provider.value || !ready.value) return t("noAI");
  const values = { provider: providerLabel(provider.value), model: model.value };
  return props.announce && local.value ? t("found", values) : `${values.provider} · ${values.model}`;
});
</script>

<template>
  <div class="rounded-[10px] border bg-card">
    <div class="flex items-center gap-4 px-5 py-3.5">
      <component :is="local ? Monitor : Cloud" class="size-4 shrink-0 text-muted-foreground" />
      <div class="min-w-0 flex-1">
        <p class="truncate text-sm font-bold">{{ title }}</p>
        <p class="text-xs text-muted-foreground">{{ t(local ? "localHint" : "cloudHint") }}</p>
      </div>
      <Button
        type="button"
        variant="outlined"
        size="sm"
        :aria-expanded="open"
        @click="open = !open"
        class="[&_svg]:size-4"
        ><Repeat />{{ t("change") }}</Button
      >
    </div>
    <div v-show="open || (!detecting && !ready)" class="space-y-3 border-t p-5">
      <ProviderModelSelect
        v-model:provider="provider"
        v-model:model="model"
        v-model:detecting="detecting"
        auto-detect
        :initial-provider="initialProvider"
        :initial-model="initialModel"
      />
    </div>
  </div>
</template>
