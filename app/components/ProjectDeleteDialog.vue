<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "#fobos-components/Button.vue";
import Modal from "#fobos-components/Modal.vue";
import { useRouter } from "vue-router";
import { StarterProjectService } from "@/core/services/starter_project";
import type { StarterProjectRecord } from "@/core/database/StarterProjectDB";
import { t } from "@/lib/i18n";

const project = defineModel<StarterProjectRecord | undefined>();
const props = defineProps<{ redirect?: boolean }>();
const router = useRouter();
const service = new StarterProjectService();
const busy = ref(false);
const error = ref("");
watch(project, () => {
  error.value = "";
});
const visible = computed({ get: () => Boolean(project.value), set: toggle });

function toggle(open: boolean) {
  if (!open && !busy.value) project.value = undefined;
}

async function remove() {
  const record = project.value;
  if (!record || busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await service.deleteProject(record.id);
    project.value = undefined;
    if (props.redirect) await router.replace("/");
  } catch {
    error.value = t("deleteError");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Modal
    v-model:open="visible"
    size="sm"
    :title="t('deleteTitle', { title: project?.title ?? '' })"
    :description="t('irreversible')"
    :dismissible="!busy"
    :hide-close="busy"
    class="deck-fobos-muted"
  >
    <p class="text-sm">{{ t("exportFirst") }}</p>
    <p v-if="error" role="alert" class="mt-2 text-sm text-danger">{{ error }}</p>
    <template #footer>
      <Button variant="outlined" :disabled="busy" @click="toggle(false)">{{ t("cancel") }}</Button>
      <Button variant="dangerOutlined" :disabled="busy" @click="remove">{{ t("delete") }}</Button>
    </template>
  </Modal>
</template>
