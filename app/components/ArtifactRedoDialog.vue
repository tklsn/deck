<script lang="ts">
import type { GenerationTarget } from "@/core/composables/useProjectGeneration";

export interface RedoRequest {
  target: GenerationTarget;
  name: string;
}
</script>

<script setup lang="ts">
import { computed } from "vue";
import Button from "#fobos-components/Button.vue";
import Modal from "#fobos-components/Modal.vue";
import { runningProjects, startProjectGeneration } from "@/core/composables/useProjectGeneration";
import { t } from "@/lib/i18n";

const request = defineModel<RedoRequest | undefined>();
const props = defineProps<{ projectId: string }>();
const busy = computed(() => runningProjects.value.has(props.projectId));
const visible = computed({ get: () => Boolean(request.value), set: toggle });
// Os demais tipos são documentos.
const warning = computed(() => {
  const kind = request.value?.target.kind;
  if (kind === "epics") return t("redoEpicsWarning");
  if (kind === "bdd") return t("redoScenariosWarning");
  if (kind === "userStories") return t("redoStoriesWarning");
  return t("redoDocumentWarning");
});

function toggle(open: boolean) {
  if (!open) request.value = undefined;
}

function redo() {
  if (!request.value || busy.value) return;
  startProjectGeneration(props.projectId, request.value.target);
  request.value = undefined;
}
</script>

<template>
  <Modal
    v-model:open="visible"
    size="sm"
    :title="t('redoTitle', { name: request?.name ?? '' })"
    :description="t('irreversible')"
    class="deck-fobos-muted"
  >
    <p class="text-sm">{{ warning }}</p>
    <p class="mt-2 text-sm">{{ t("exportFirst") }}</p>
    <template #footer>
      <Button variant="outlined" @click="toggle(false)">{{ t("cancel") }}</Button>
      <Button variant="dangerOutlined" :disabled="busy" @click="redo">{{ t("confirmRedo") }}</Button>
    </template>
  </Modal>
</template>
