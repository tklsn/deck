<script setup lang="ts">
import Input from "#fobos-components/Input.vue";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useProviderModelSelect,
  type ProviderValue,
} from "@/core/composables/useProviderModelSelect";
import { Cloud, Cpu, KeyRound, LoaderCircle } from "@lucide/vue";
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

const selectedProvider = computed(() =>
  providers.value.find((p) => p.value === provider.value),
);

const groups = computed(() => [
  { label: t("local"), items: providers.value.filter((p) => p.local) },
  { label: t("cloud"), items: providers.value.filter((p) => !p.local) },
]);
</script>

<template>
  <Field>
    <FieldLabel>{{ t("provider") }}</FieldLabel>
    <Select v-model="provider" :disabled="detecting">
      <SelectTrigger :aria-label="t('provider')" :aria-invalid="!!providerError">
        <SelectValue :placeholder="t('select')">
          <div
            v-if="provider && selectedProvider"
            class="flex items-center gap-2"
          >
            <component :is="selectedProvider.local ? Cpu : Cloud" class="h-4 w-4" aria-hidden="true" />
            <span>{{ selectedProvider.label }}</span>
          </div>
        </SelectValue>
      </SelectTrigger>
      <SelectContent position="item-aligned">
        <SelectGroup v-for="group in groups" :key="group.label">
          <SelectLabel>{{ group.label }}</SelectLabel>
          <SelectItem
            v-for="option in group.items"
            :key="option.value"
            :value="option.value"
            :disabled="!option.enabled"
          >
            <div class="flex items-center gap-2">
              <component :is="option.local ? Cpu : Cloud" class="h-4 w-4" aria-hidden="true" />
              <span>{{ option.label }}</span>
              <span
                v-if="!option.enabled"
                class="text-muted-foreground text-xs"
                >{{ option.local ? t("missingLocal") : t("missingConfig") }}</span
              >
            </div>
          </SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
    <p
      v-if="detecting"
      class="text-muted-foreground flex items-center gap-1.5 text-xs"
    >
      <LoaderCircle class="h-3 w-3 animate-spin" />
      {{ t("detecting") }}
    </p>
    <FieldError v-if="providerError" :errors="[providerError]" />
  </Field>

  <Field>
    <FieldLabel>{{ t("model") }}</FieldLabel>
    <Input class="deck-fobos-muted" v-model="model" :list="modelListId" :placeholder="t('selectModel')" :aria-label="t('model')" :disabled="!provider || detecting || loadingModels || apiKeyMissing" :aria-invalid="!!modelError" />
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
    <FieldError v-if="modelError" :errors="[modelError]" />
  </Field>
</template>
