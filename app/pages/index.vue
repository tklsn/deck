<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { useRouter } from "vue-router";
import { Plus, Search, Upload } from "@lucide/vue";
import Button from "#fobos-components/Button.vue";
import AiCard from "@/components/AiCard.vue";
import ProjectCard from "@/components/ProjectCard.vue";
import type { ProviderId } from "@/core/adapters/LLMsManagement/providers";
import { useLiveQuery } from "@/core/composables/useLiveQuery";
import { starterProjectDB, type StarterProjectRecord } from "@/core/database/StarterProjectDB";
import { exportProjectJson, importProjectJson } from "@/core/services/generation";
import ProjectDeleteDialog from "@/components/ProjectDeleteDialog.vue";
import { downloadJson } from "@/lib/utils";
import { pipeline } from "@/lib/pipeline";
import { locale, t } from "@/lib/i18n";

const router = useRouter();
const deleting = ref<StarterProjectRecord>();
const data = useLiveQuery(async () => {
  const projects = await starterProjectDB.starterProjects.where("userId").equals("local").toArray();
  const entries = await Promise.all(
    projects.map(async (project) => {
      const status = await starterProjectDB.starterProjectStatuses.where("projectId").equals(project.id).first();
      const steps = pipeline.map(({ key }) => status?.[key] ?? "PENDING");
      const overall = steps.includes("FAILURE")
        ? "FAILURE"
        : steps.includes("DOING")
          ? "DOING"
          : steps.every((step) => step === "SUCCESS")
            ? "SUCCESS"
            : "PENDING";
      return { project, steps, overall } as const;
    }),
  );
  return entries.sort((a, b) => Number(b.project.updatedAt ?? 0) - Number(a.project.updatedAt ?? 0));
}, null);
const search = ref("");
const filter = ref("");
const filters = [
  ["", "filterAll"],
  ["DOING", "filterDoing"],
  ["FAILURE", "filterFailed"],
] as const;
const provider = ref<ProviderId | "">("");
const model = ref("");
const filtered = computed(() =>
  data.value?.filter(
    ({ project, overall }) =>
      (!filter.value || overall === filter.value) &&
      [project.title, project.prompt, project.model].some((value) =>
        value?.toLocaleLowerCase(locale).includes(search.value.trim().toLocaleLowerCase(locale)),
      ),
  ),
);
const input = ref<HTMLInputElement>();
const error = useState("projectsError", () => ""); // app.vue também escreve, ao importar por deck://
onBeforeUnmount(() => (error.value = ""));
async function loadFile(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  target.value = "";
  if (!file) return;
  error.value = "";
  try {
    await router.push(`/project/${await importProjectJson(await file.text())}`);
  } catch {
    error.value = t("importError");
  }
}
async function exportFile(project: StarterProjectRecord) {
  try {
    downloadJson(await exportProjectJson(project.id), `${project.title.replace(/[^a-z0-9]/gi, "_")}.deck.json`);
  } catch {
    error.value = t("exportError");
  }
}
</script>

<template>
  <input ref="input" type="file" accept=".json,application/json" class="hidden" @change="loadFile" />
  <p v-if="!data" role="status" class="p-10 text-muted-foreground">{{ t("loading") }}</p>

  <section v-else-if="!data.length" class="mx-auto w-full max-w-[600px] px-4 pt-16 pb-10">
    <h2 class="font-serif text-[28px] leading-tight">{{ t("startTitle") }}</h2>
    <p class="mt-2 text-sm text-muted-foreground">{{ t("startSubtitle") }}</p>
    <h3 class="mt-9 mb-3 text-base font-bold">{{ t("stepAI") }}</h3>
    <AiCard v-model:provider="provider" v-model:model="model" announce />
    <RouterLink to="/settings" class="mt-3 inline-block text-[13px] font-bold text-primary">{{
      t("pasteKey")
    }}</RouterLink>
    <h3 class="mt-12 mb-2 text-base font-bold">{{ t("stepIdea") }}</h3>
    <p class="text-[13px] text-muted-foreground">{{ t("stepIdeaDescription") }}</p>
    <Button as-child class="mt-5 w-[140px]">
      <RouterLink :to="{ path: '/project/create', query: provider ? { provider, model } : {} }"
        ><Plus />{{ t("newIdea") }}</RouterLink
      >
    </Button>
    <div class="mt-9 flex items-center justify-between gap-4 border-t pt-3">
      <span class="text-[13px] text-muted-foreground">{{ t("haveFile") }}</span>
      <Button variant="outlined" @click="input?.click()" class="[&_svg]:size-4"
        ><Upload />{{ t("importProject") }}</Button
      >
    </div>
    <p v-if="error" role="alert" class="mt-3 text-sm text-danger">{{ error }}</p>
  </section>

  <section v-else class="pt-6 pr-6 pb-10 pl-10">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h2 class="font-serif text-[28px] leading-tight">{{ t("projects") }}</h2>
        <p class="mt-1 text-[13px] text-muted-foreground">
          {{ data.length === 1 ? t("projectStored") : t("projectsStored", { count: data.length }) }}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <label class="flex h-9 w-[280px] items-center gap-2 rounded-md border border-input bg-card px-3">
          <Search class="size-4 text-muted-foreground" />
          <input
            v-model="search"
            type="search"
            class="min-w-0 flex-1 bg-transparent text-sm outline-none"
            :placeholder="t('searchProjects')"
            :aria-label="t('searchProjects')"
          />
        </label>
        <div class="flex h-9 items-center rounded-lg border bg-card p-0.5" role="group" :aria-label="t('filterStatus')">
          <button
            v-for="[value, label] in filters"
            :key="value"
            type="button"
            class="h-full rounded-md px-4 text-sm"
            :class="filter === value ? 'bg-accent font-medium' : 'text-muted-foreground'"
            :aria-pressed="filter === value"
            @click="filter = value"
          >
            {{ t(label) }}
          </button>
        </div>
        <Button variant="outlined" @click="input?.click()" class="[&_svg]:size-4"><Upload />{{ t("import") }}</Button>
      </div>
    </div>
    <p v-if="error" role="alert" class="mt-3 text-sm text-danger">{{ error }}</p>
    <p v-if="!filtered?.length" class="mt-10 text-sm text-muted-foreground">{{ t("noMatches") }}</p>
    <div v-else class="mt-14 flex flex-wrap gap-4">
      <ProjectCard
        v-for="entry in filtered"
        :key="entry.project.id"
        :project="entry.project"
        :steps="entry.steps"
        :overall="entry.overall"
        @export="exportFile(entry.project)"
        @delete="deleting = entry.project"
      />
    </div>
  </section>
  <ProjectDeleteDialog v-model="deleting" />
</template>
