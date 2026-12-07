<script setup lang="ts">
import Input from "#fobos-components/Input.vue";
import FormGroup from "#fobos-components/FormGroup.vue";
import Label from "#fobos-components/Label.vue";
import SelectMenu from "#fobos-components/SelectMenu.vue";
import {
  useProviderModelSelect,
  type ProviderValue,
} from "@/core/composables/useProviderModelSelect";
import { KeyRound, LoaderCircle } from "@lucide/vue";
import { t } from "@/lib/i18n";
import { computed, onMounted, useId, watch } from "vue";

const provider = defineModel<ProviderValue | undefined | "">("provider", {
  default: undefined,
});
const model = defineModel<string>("model", { default: "" });
const detectingModel = defineModel<boolean>("detecting", { default: false });

const props = withDefaults(
  defineProps<{
    providerError?: string;
    modelError?: string;
    initialProvider?: ProviderValue;
    initialModel?: string;
    autoDetect?: boolean;
  }>(),
  { autoDetect: false },
);

const {
  providers,
  availableModels,
  detecting,
  loadingModels,
  apiKeyMissing,
  detect,
  loadModels,
} = useProviderModelSelect({
  provider,
  setProvider: (v) => {
    provider.value = v;
  },
  setModel: (id) => {
    model.value = id;
  },
});

watch(detecting, (v) => {
  detectingModel.value = v;
});

onMounted(() => {
  if (props.autoDetect) {
    detect({
      provider: props.initialProvider,
      model: props.initialModel,
    });
  }
});

defineExpose({ detect, loadModels });

const modelListId = useId();
const modelInputId = useId();

// SelectMenu do Fobos não tem grupos nem ícones: lista plana, com o motivo entre parênteses nas opções indisponíveis.
const providerOptions = computed(() =>
  providers.value.map((p) => ({
    value: p.value,
    label: p.enabled ? p.label : `${p.label} (${p.local ? t("missingLocal") : t("missingConfig")})`,
    disabled: !p.enabled,
  })),
);
</script>

<template>
  <FormGroup class="w-full gap-3" :error="providerError">
    <Label>{{ t("provider") }}</Label>
    <SelectMenu v-model="provider" :options="providerOptions" :placeholder="t('select')" :disabled="detecting" />
    <p
      v-if="detecting"
      class="text-muted-foreground flex items-center gap-1.5 text-xs"
    >
      <LoaderCircle class="h-3 w-3 animate-spin" />
      {{ t("detecting") }}
    </p>
  </FormGroup>

  <FormGroup class="w-full gap-3" :error="modelError">
    <Label :for="modelInputId">{{ t("model") }}</Label>
    <Input :id="modelInputId" class="deck-fobos-muted" v-model="model" :list="modelListId" :placeholder="t('selectModel')" :aria-label="t('model')" :disabled="!provider || detecting || loadingModels || apiKeyMissing" :aria-invalid="!!modelError" />
    <datalist :id="modelListId">
      <option v-for="m in availableModels" :key="m.id" :value="m.id">{{ m.name }}</option>
    </datalist>
    <p v-if="loadingModels" class="text-muted-foreground text-xs">
      {{ t("loadingModels") }}
    </p>
    <p
      v-else-if="apiKeyMissing"
      class="text-muted-foreground flex items-center gap-1.5 text-xs"
    >
      <KeyRound class="h-3 w-3" />
      {{ t("configureProvider") }}
    </p>
    <p
      v-else-if="provider && availableModels.length === 0"
      class="text-muted-foreground text-xs"
    >
      {{ t("noModels") }}
    </p>
  </FormGroup>
</template>
