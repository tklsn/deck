<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Download, Trash2 } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import Modal from "#fobos-components/Modal.vue";
import { useRouter } from "vue-router";
import { StarterProjectService } from "@/core/services/starter_project";
import { exportProjectJson } from "@/core/services/generation";
import type { StarterProjectRecord } from "@/core/database/StarterProjectDB";
import { downloadJson } from "@/lib/utils";
import { t } from "@/lib/i18n";

const project = defineModel<StarterProjectRecord | undefined>();
const props = defineProps<{ redirect?: boolean }>();
const router = useRouter();
const service = new StarterProjectService();
const busy = ref(false);
const error = ref("");
watch(project, () => { error.value = ""; });
const visible = computed({ get: () => Boolean(project.value), set: toggle });

function toggle(open: boolean) {
  if (!open && !busy.value) project.value = undefined;
}

async function act(action: "export" | "delete") {
  const record = project.value;
  if (!record || busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    if (action === "export") {
      downloadJson(await exportProjectJson(record.id), `${record.title.replace(/[^a-z0-9]/gi, "_")}.deck.json`);
    } else {
      await service.deleteProject(record.id);
      project.value = undefined;
      if (props.redirect) await router.replace("/");
    }
  } catch {
    error.value = t(action === "export" ? "exportError" : "deleteError");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Modal v-model:open="visible" :title="t('deleteProject')" :description="t('deleteDescription', { title: project?.title ?? '' })" :dismissible="!busy" :hide-close="busy" class="deck-fobos-muted">
    <p v-if="error" role="alert" class="text-sm text-danger">{{ error }}</p>
    <template #footer>
      <Button variant="ghost" :disabled="busy" @click="toggle(false)">{{ t('cancel') }}</Button>
      <Button variant="outline" :disabled="busy" @click="act('export')"><Download />{{ t('exportProject') }}</Button>
      <Button variant="destructive" :disabled="busy" @click="act('delete')"><Trash2 />{{ t('deleteProject') }}</Button>
    </template>
  </Modal>
</template>
