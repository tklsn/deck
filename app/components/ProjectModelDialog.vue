<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RefreshCw } from "@lucide/vue";
import ProviderModelSelect from "@/components/ProviderModelSelect.vue";
import Button from "#fobos-components/Button.vue";
import Modal from "#fobos-components/Modal.vue";
import { isProviderId, type ProviderId } from "@/core/adapters/LLMsManagement/providers";
import { runningProjects } from "@/core/composables/useProjectGeneration";
import type { StarterProjectRecord } from "@/core/database/StarterProjectDB";
import { StarterProjectService } from "@/core/services/starter_project";
import { t } from "@/lib/i18n";

const props = defineProps<{ project: StarterProjectRecord }>();
const open = defineModel<boolean>("open", { required: true });
const service = new StarterProjectService();
const provider = ref<ProviderId | "">("");
const model = ref("");
const detecting = ref(true);
const saving = ref(false);
const confirm = ref(false);
const error = ref("");
const visible = computed({ get: () => open.value, set: toggle });
const busy = computed(() => runningProjects.value.has(props.project.id));
const ready = computed(() => provider.value && model.value.trim() && !detecting.value && !saving.value && !busy.value);

watch(open, (value) => {
  if (!value) return;
  confirm.value = false;
  detecting.value = true;
  provider.value = isProviderId(props.project.provider) ? props.project.provider : "";
  model.value = props.project.model ?? "";
  error.value = "";
});

function toggle(value: boolean) {
  if (!saving.value) open.value = value;
}

async function save(regenerate: boolean, resume = true) {
  if (!ready.value || !provider.value) return;
  saving.value = true;
  error.value = "";
  try {
    await service.changeModel(props.project.id, provider.value, model.value.trim(), regenerate, resume);
    open.value = false;
  } catch {
    error.value = t("modelSaveError");
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Modal
    v-model:open="visible"
    :title="t('projectModel')"
    :dismissible="!saving"
    :hide-close="saving"
    class="deck-fobos-muted"
  >
    <div class="space-y-4">
      <ProviderModelSelect
        v-if="open"
        v-model:provider="provider"
        v-model:model="model"
        v-model:detecting="detecting"
        auto-detect
        :initial-provider="isProviderId(project.provider) ? project.provider : undefined"
        :initial-model="project.model"
      />
      <p v-if="busy" role="status" class="text-sm text-muted-foreground">{{ t("waitForGeneration") }}</p>
      <p v-if="error" role="alert" class="text-sm text-danger">{{ error }}</p>
      <div class="grid gap-2 pt-2">
        <Button :disabled="!ready" @click="save(false)">{{ t("saveAndResume") }}</Button>
        <Button variant="ghost" :disabled="!ready" @click="save(false, false)">{{ t("saveOnly") }}</Button>
      </div>
      <section class="flex items-center justify-between gap-4 border-t pt-4">
        <div>
          <p class="text-sm font-bold">{{ t("regenerate") }}</p>
          <p class="text-xs text-muted-foreground">{{ t("regenerateDescription") }}</p>
        </div>
        <Button
          v-if="!confirm"
          variant="dangerOutlined"
          :disabled="!ready"
          @click="confirm = true"
          class="[&_svg]:size-4"
          ><RefreshCw />{{ t("regenerate") }}</Button
        >
        <Button v-else variant="dangerOutlined" :disabled="!ready" @click="save(true)">{{
          t("confirmRegenerate")
        }}</Button>
      </section>
    </div>
    <template #footer>
      <Button variant="ghost" :disabled="saving" @click="toggle(false)">{{ t("cancel") }}</Button>
    </template>
  </Modal>
</template>
