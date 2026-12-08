<script setup lang="ts">
import Input from "#fobos-components/Input.vue";
import FormGroup from "#fobos-components/FormGroup.vue";
import Label from "#fobos-components/Label.vue";
import Button from "#fobos-components/Button.vue";
import DropdownMenu from "#fobos-components/DropdownMenu.vue";
import DropdownMenuContent from "#fobos-components/DropdownMenuContent.vue";
import DropdownMenuItem from "#fobos-components/DropdownMenuItem.vue";
import DropdownMenuTrigger from "#fobos-components/DropdownMenuTrigger.vue";
import { useProviderModelSelect, type ProviderValue } from "@/core/composables/useProviderModelSelect";
import { Check, ChevronDown, Cloud, Cpu, KeyRound, LoaderCircle } from "@lucide/vue";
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

const { providers, availableModels, detecting, loadingModels, apiKeyMissing, detect, loadModels } =
  useProviderModelSelect({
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

const selected = computed(() => providers.value.find((p) => p.value === provider.value));
// O Select do Fobos não tem grupos nem ícones; o menu suspenso dá conta dos dois.
const groups = computed(() =>
  [true, false]
    .map((local) => ({ label: t(local ? "local" : "cloud"), items: providers.value.filter((p) => p.local === local) }))
    .filter((group) => group.items.length),
);
</script>

<template>
  <FormGroup class="w-full gap-3" :error="providerError">
    <Label>{{ t("provider") }}</Label>
    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <Button
          variant="outlined"
          class="w-full justify-start font-normal [&_svg]:size-4"
          :disabled="detecting"
          :aria-label="`${t('provider')}: ${selected?.label ?? t('select')}`"
          :aria-invalid="!!providerError"
        >
          <component :is="selected.local ? Cpu : Cloud" v-if="selected" aria-hidden="true" />
          <span class="flex-1 truncate text-left">{{ selected?.label ?? t("select") }}</span>
          <ChevronDown class="opacity-50" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent class="z-[60] max-h-72 w-(--reka-dropdown-menu-trigger-width)">
        <template v-for="group in groups" :key="group.label">
          <p class="px-2 py-1.5 text-xs text-muted-foreground">{{ group.label }}</p>
          <DropdownMenuItem
            v-for="option in group.items"
            :key="option.value"
            :disabled="!option.enabled"
            @select="provider = option.value"
          >
            <component :is="option.local ? Cpu : Cloud" aria-hidden="true" />
            <span class="truncate">{{ option.label }}</span>
            <span v-if="!option.enabled" class="text-xs text-muted-foreground">{{
              option.local ? t("missingLocal") : t("missingConfig")
            }}</span>
            <Check v-if="option.value === provider" class="ml-auto" />
          </DropdownMenuItem>
        </template>
      </DropdownMenuContent>
    </DropdownMenu>
    <p v-if="detecting" class="text-muted-foreground flex items-center gap-1.5 text-xs">
      <LoaderCircle class="h-3 w-3 animate-spin" />
      {{ t("detecting") }}
    </p>
  </FormGroup>

  <FormGroup class="w-full gap-3" :error="modelError">
    <Label :for="modelInputId">{{ t("model") }}</Label>
    <Input
      :id="modelInputId"
      class="deck-fobos-muted"
      v-model="model"
      :list="modelListId"
      :placeholder="t('selectModel')"
      :aria-label="t('model')"
      :disabled="!provider || detecting || loadingModels || apiKeyMissing"
      :aria-invalid="!!modelError"
    />
    <datalist :id="modelListId">
      <option v-for="m in availableModels" :key="m.id" :value="m.id">{{ m.name }}</option>
    </datalist>
    <p v-if="loadingModels" class="text-muted-foreground text-xs">
      {{ t("loadingModels") }}
    </p>
    <p v-else-if="apiKeyMissing" class="text-muted-foreground flex items-center gap-1.5 text-xs">
      <KeyRound class="h-3 w-3" />
      {{ t("configureProvider") }}
    </p>
    <p v-else-if="provider && availableModels.length === 0" class="text-muted-foreground text-xs">
      {{ t("noModels") }}
    </p>
  </FormGroup>
</template>
