<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import { Ellipsis, Spade, Upload } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useLiveQuery } from "@/core/composables/useLiveQuery";
import { starterProjectDB, type StarterProjectRecord } from "@/core/database/StarterProjectDB";
import { exportProjectJson, importProjectJson } from "@/core/services/generation";
import { StarterProjectService } from "@/core/services/starter_project";
import { downloadJson } from "@/lib/utils";
import { pipeline, statuses } from "@/lib/pipeline";
import { locale, t } from "@/lib/i18n";

const router = useRouter();
const service = new StarterProjectService();
const data = useLiveQuery(async () => {
  const projects = await starterProjectDB.starterProjects.where("userId").equals("local").toArray();
  const entries = await Promise.all(projects.map(async (project) => {
    const status = await starterProjectDB.starterProjectStatuses.where("projectId").equals(project.id).first();
    const steps = pipeline.map(({ key }) => status?.[key] ?? "PENDING");
    const overall = steps.includes("FAILURE") ? "FAILURE" : steps.includes("DOING") ? "DOING" : steps.every((step) => step === "SUCCESS") ? "SUCCESS" : "PENDING";
    return { project, steps, overall } as const;
  }));
  return entries.sort((a, b) => Number(b.project.updatedAt ?? 0) - Number(a.project.updatedAt ?? 0));
}, null);
const search = ref("");
const filter = ref("");
const filtered = computed(() => data.value?.filter(({ project, overall }) =>
  (!filter.value || overall === filter.value)
  && [project.title, project.prompt, project.model].some((value) =>
    value?.toLocaleLowerCase(locale).includes(search.value.trim().toLocaleLowerCase(locale))),
));
const input = ref<HTMLInputElement>();
const error = ref("");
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
async function remove(project: StarterProjectRecord) {
  if (window.confirm(t("deleteDescription", { title: project.title }))) {
    await service.deleteProject(project.id);
  }
}
</script>

<template>
  <section class="space-y-5 p-5">
    <div class="flex flex-wrap items-center gap-2">
      <template v-if="data?.length">
        <Input v-model="search" class="max-w-xs" :placeholder="t('searchProjects')" :aria-label="t('searchProjects')" type="search" />
        <select v-model="filter" class="h-9 rounded-md border bg-background px-2 text-sm" :aria-label="t('filterStatus')">
          <option value="">{{ t('allStatuses') }}</option>
          <option v-for="(status, key) in statuses" :key="key" :value="key">{{ t(status.label) }}</option>
        </select>
      </template>
      <input ref="input" type="file" accept=".json,application/json" class="hidden" @change="loadFile" />
      <Button class="ml-auto" variant="outline" :aria-label="t('importProject')" :title="t('importProject')" @click="input?.click()"><Upload />{{ t('importProject') }}</Button>
    </div>
    <p v-if="error" role="alert" class="text-danger">{{ error }}</p>
    <p v-if="!data" role="status" class="text-muted-foreground">{{ t('loading') }}</p>
    <div v-else-if="!data.length" class="grid min-h-80 place-content-center justify-items-center gap-4 text-center">
      <Spade class="size-11 text-primary" aria-hidden="true" />
      <h2 class="text-xl font-semibold">{{ t('firstProject') }}</h2>
      <p class="text-sm text-muted-foreground">{{ t('firstProjectDescription') }}</p>
      <Button as-child><RouterLink to="/project/create">{{ t('start') }}</RouterLink></Button>
    </div>
    <p v-else-if="!filtered?.length" class="text-sm text-muted-foreground">{{ t('noMatches') }}</p>
    <div v-else class="flex flex-wrap gap-4">
      <article v-for="{ project, steps, overall } in filtered" :key="project.id" class="relative h-[252px] w-44 rounded-xl border bg-card shadow-sm hover:border-primary">
        <RouterLink :to="`/project/${project.id}`" class="flex h-full flex-col gap-2 rounded-xl p-3">
          <span class="grid justify-items-start text-base font-bold leading-none text-primary" aria-hidden="true">
            {{ project.title.trim().charAt(0).toUpperCase() || '?' }}<Spade class="mt-1 size-3 fill-current" />
          </span>
          <span class="line-clamp-3 text-sm font-semibold">{{ project.title }}</span>
          <span class="line-clamp-2 text-xs text-muted-foreground">{{ project.prompt }}</span>
          <span class="mt-auto grid grid-cols-6 gap-1" :aria-label="steps.map((step) => t(statuses[step].label)).join(', ')">
            <span v-for="(step, index) in steps" :key="index" class="h-1 rounded-full" :class="statuses[step].segment" />
          </span>
          <span class="flex items-center gap-2">
            <span class="rounded-full px-2 py-0.5 text-xs" :class="overall === 'FAILURE' ? 'bg-danger-soft text-danger' : 'bg-primary-soft text-primary-soft-foreground'">{{ t(statuses[overall].label) }}</span>
            <Spade class="ml-auto size-3 rotate-180 fill-current text-primary" aria-hidden="true" />
          </span>
          <span class="flex justify-between gap-2 text-xs text-muted-foreground">
            <span class="truncate" :title="project.model">{{ project.model }}</span>
            <time v-if="project.createdAt" class="shrink-0" :datetime="new Date(project.createdAt).toISOString()">{{ new Date(project.createdAt).toLocaleDateString(locale) }}</time>
          </span>
        </RouterLink>
        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <Button class="absolute right-2 top-2" size="icon-sm" variant="ghost" :aria-label="t('projectActions')" :title="t('projectActions')"><Ellipsis /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem @select="exportFile(project)">{{ t('exportProject') }}</DropdownMenuItem>
            <DropdownMenuItem @select="remove(project)">{{ t('deleteProject') }}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </article>
    </div>
  </section>
</template>
