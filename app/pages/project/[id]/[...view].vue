<script setup lang="ts">
import { useEventListener } from "@vueuse/core";
import { computed, ref, watch } from "vue";
import { ArrowLeft, ChevronDown, CircleStop, Copy, Download, Ellipsis, Repeat, Share2 } from "@lucide/vue";
import ProjectDeleteDialog from "@/components/ProjectDeleteDialog.vue";
import ProjectModelDialog from "@/components/ProjectModelDialog.vue";
import Pager from "#fobos-components/Pager.vue";
import AppSidebar from "@/components/AppSidebar.vue";
import ShellHeader from "@/components/ShellHeader.vue";
import DocumentReader from "@/components/DocumentReader.vue";
import EpicReader from "@/components/EpicReader.vue";
import GenerationNotice from "@/components/GenerationNotice.vue";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SidebarInset, SidebarMenuButton, SidebarProvider } from "@/components/ui/sidebar";
import { useLiveQuery } from "@/core/composables/useLiveQuery";
import { runningProjects, startProjectGeneration, stopProjectGeneration } from "@/core/composables/useProjectGeneration";
import { artifactToMarkdown, useProjectExport } from "@/core/composables/useProjectExport";
import { starterProjectDB as db, type StarterProjectRecord } from "@/core/database/StarterProjectDB";
import { exportProjectJson } from "@/core/services/generation";
import { isProviderId } from "@/core/adapters/LLMsManagement/providers";
import type { AIStatus } from "@/core/domain/AIStatus";
import { parseFeatures } from "@/lib/gherkin";
import { pipeline, documents, statuses } from "@/lib/pipeline";
import { downloadJson, downloadText } from "@/lib/utils";
import { providerLabel, t } from "@/lib/i18n";

definePageMeta({ layout: false, key: (route) => String("id" in route.params ? route.params.id : "") });

const route = useRoute();
const id = String(route.params.id);
const base = `/project/${id}`;
const path = computed(() => [route.params.view ?? []].flat());
const data = useLiveQuery(async () => {
  const project = await db.starterProjects.get(id);
  const status = await db.starterProjectStatuses.where("projectId").equals(id).first();
  const records = await db.starterProjectEpics.where("projectId").equals(id).sortBy("createdAt");
  const epics = await Promise.all(records.map(async (epic) => {
    const stories = await db.starterProjectUserStories.where("epicId").equals(epic.id).sortBy("createdAt");
    const status = await db.starterProjectEpicStatuses.where("epicId").equals(epic.id).first();
    const phases = [status?.bdd, status?.userStories];
    const state: AIStatus = phases.includes("FAILURE") ? "FAILURE" : phases.includes("DOING") ? "DOING" : phases.every((phase) => phase === "SUCCESS") ? "SUCCESS" : "PENDING";
    return { epic, stories, state, scenarioCount: parseFeatures(epic.bdd).reduce((total, feature) => total + feature.scenarios.length, 0) };
  }));
  return { project, status, epics };
}, null);
const project = computed(() => data.value?.project);
const status = computed(() => data.value?.status);
const epics = computed(() => data.value?.epics ?? []);
const inEpics = computed(() => path.value[0] === "epics" && path.value.length <= 2);
const activeEpic = computed(() => inEpics.value && path.value[1] ? epics.value.find(({ epic }) => epic.id === path.value[1]) : undefined);
const activeDocument = computed(() => path.value.length === 1 ? documents.find(({ key }) => key === path.value[0]) : undefined);
const step = computed(() => activeDocument.value ?? (inEpics.value ? pipeline[5] : undefined));
const title = computed(() => activeEpic.value?.epic.name ?? (step.value ? t(step.value.label) : t("unavailable")));
const activeStatus = computed(() => activeEpic.value?.state ?? (step.value ? status.value?.[step.value.key] ?? "PENDING" : "PENDING"));
const reason = computed(() => {
  const reasons = status.value?.errors;
  if (activeEpic.value) {
    const epicId = activeEpic.value.epic.id;
    return reasons?.[`userStories:${epicId}`] ?? reasons?.[`bdd:${epicId}`];
  }
  return step.value ? reasons?.[step.value.key] : undefined;
});
const done = computed(() => pipeline.filter(({ key }) => status.value?.[key] === "SUCCESS").length);
const busy = computed(() => runningProjects.value.has(id));
const content = computed(() => activeDocument.value ? project.value?.[activeDocument.value.key] ?? "" : "");
const markdown = computed(() => content.value ? artifactToMarkdown(content.value, title.value) : "");
const currentIndex = computed(() => pipeline.findIndex((item) => item.key === step.value?.key));
const previous = computed(() => pipeline[currentIndex.value - 1]);
const next = computed(() => currentIndex.value >= 0 ? pipeline[currentIndex.value + 1] : undefined);
const epicsExpanded = ref(inEpics.value);
const feedback = ref("");
const modelDialog = ref(false);
const deleting = ref<StarterProjectRecord>();
const { exportProject } = useProjectExport();

useEventListener("keydown", (event: KeyboardEvent) => {
  if (!markdown.value || !event.ctrlKey || !event.altKey || event.repeat || modelDialog.value || deleting.value) return;
  if (event.code === "KeyC") {
    event.preventDefault();
    void copy(markdown.value);
  } else if (event.code === "KeyS") {
    event.preventDefault();
    saveDocument();
  }
});

watch(inEpics, (value) => { if (value) epicsExpanded.value = true; });
watch(path, () => { feedback.value = ""; });

async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    feedback.value = t("copied");
  } catch {
    feedback.value = t("copyError");
  }
}

function saveDocument() {
  if (markdown.value) downloadText(markdown.value, `${step.value?.key}.md`, "text/markdown");
}

async function exportFile(share = false) {
  if (!project.value) return;
  try {
    const data = await exportProjectJson(id);
    const filename = `${project.value.title.replace(/[^a-z0-9]/gi, "_")}.deck.json`;
    if (share && navigator.canShare) {
      const file = new File([JSON.stringify(data, null, 2)], filename, { type: "application/json" });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: project.value.title });
        return;
      }
    }
    downloadJson(data, filename);
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError")) feedback.value = t("exportError");
  }
}

async function exportMarkdown() {
  if (!project.value) return;
  try {
    await exportProject(project.value);
  } catch {
    feedback.value = t("exportError");
  }
}
</script>

<template>
  <SidebarProvider class="h-svh overflow-hidden">
    <AppSidebar>
      <template #brand>
        <SidebarMenuButton as-child><RouterLink to="/"><ArrowLeft />{{ t('back') }}</RouterLink></SidebarMenuButton>
        <p class="truncate px-2 py-2 text-sm font-semibold" :title="project?.title">{{ project?.title }}</p>
      </template>
      <template #default>
        <div v-for="item in pipeline" :key="item.key" class="flex items-center gap-1">
          <SidebarMenuButton as-child :is-active="step?.key === item.key">
            <RouterLink :to="`${base}/${item.key}`">
              <component :is="item.icon" />
              <span class="flex-1">{{ t(item.label) }}</span>
              <component :is="statuses[status?.[item.key] ?? 'PENDING'].icon" :class="statuses[status?.[item.key] ?? 'PENDING'].color" :aria-label="t(statuses[status?.[item.key] ?? 'PENDING'].label)" :title="t(statuses[status?.[item.key] ?? 'PENDING'].label)" />
            </RouterLink>
          </SidebarMenuButton>
          <Button v-if="item.key === 'epics'" size="icon-sm" variant="ghost" :aria-expanded="epicsExpanded" :aria-label="t('epics')" :title="t('epics')" @click="epicsExpanded = !epicsExpanded"><ChevronDown :class="{ 'rotate-180': epicsExpanded }" /></Button>
        </div>
        <SidebarMenuButton v-for="{ epic, state } in epicsExpanded ? epics : []" :key="epic.id" as-child :is-active="activeEpic?.epic.id === epic.id">
          <RouterLink class="pl-7" :to="`${base}/epics/${epic.id}`">
            <span class="flex-1 truncate">{{ epic.name }}</span>
            <component :is="statuses[state].icon" :class="statuses[state].color" :aria-label="t(statuses[state].label)" />
          </RouterLink>
        </SidebarMenuButton>
      </template>
      <template #footer>
        <div v-if="project" class="p-2 text-xs">
          <p class="truncate font-medium">{{ project.model || t('model') }}</p>
          <p v-if="isProviderId(project.provider)" class="text-muted-foreground">{{ providerLabel(project.provider) }}</p>
        </div>
        <SidebarMenuButton v-if="project" @click="modelDialog = true"><Repeat />{{ t('changeModel') }}</SidebarMenuButton>
      </template>
    </AppSidebar>

    <SidebarInset class="m-2 min-w-0 overflow-hidden rounded-[12px]">
      <ShellHeader :title="title" :global="false">
        <template v-if="project">
          <Button v-if="busy" variant="outline" size="icon-sm" :aria-label="t('stopGeneration')" :title="t('stopGeneration')" @click="stopProjectGeneration(id)"><CircleStop /></Button>
          <Button v-if="markdown" variant="ghost" size="icon-sm" :aria-label="t('copy')" :title="t('copy') + ' (Ctrl+Alt+C)'" aria-keyshortcuts="Control+Alt+C" @click="copy(markdown)"><Copy /></Button>
          <Button v-if="markdown" variant="ghost" size="icon-sm" :aria-label="t('downloadMarkdown')" :title="t('downloadMarkdown') + ' (Ctrl+Alt+S)'" aria-keyshortcuts="Control+Alt+S" @click="saveDocument"><Download /></Button>
          <Button variant="ghost" size="icon-sm" :aria-label="t('shareProject')" :title="t('shareProject')" @click="exportFile(true)"><Share2 /></Button>
          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <Button size="icon-sm" variant="ghost" :aria-label="t('projectActions')" :title="t('projectActions')"><Ellipsis /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem @select="exportFile()">{{ t('exportProject') }}</DropdownMenuItem>
              <DropdownMenuItem @select="exportMarkdown">{{ t('exportMarkdown') }}</DropdownMenuItem>
              <DropdownMenuItem @select="deleting = project">{{ t('deleteProject') }}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </template>
      </ShellHeader>
      <div class="min-h-0 flex-1 space-y-4 overflow-y-auto p-5" :key="route.path">
        <p v-if="!data" role="status">{{ t('loading') }}</p>
        <p v-else-if="!project || !step || (inEpics && path[1] && !activeEpic)" class="text-muted-foreground">{{ t('unavailable') }}</p>
        <template v-else>
          <p v-if="feedback" role="status" class="text-sm">{{ feedback }}</p>
          <GenerationNotice :status="activeStatus" :reason="reason" :done="done" :total="pipeline.length" :busy="busy" @retry="startProjectGeneration(id)" @change="modelDialog = true" />
          <DocumentReader v-if="activeDocument && content" :content="content" />
          <EpicReader v-else-if="activeEpic" :epic="activeEpic.epic" :stories="activeEpic.stories" @copy="copy" />
          <ul v-else-if="inEpics" class="divide-y rounded-lg border">
            <li v-for="{ epic, state, stories, scenarioCount } in epics" :key="epic.id">
              <RouterLink :to="`${base}/epics/${epic.id}`" class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-3 py-2.5 hover:bg-muted">
                <span class="font-medium">{{ epic.name }}</span>
                <span class="text-xs text-muted-foreground">{{ t('epicCounts', { stories: stories.length, scenarios: scenarioCount }) }}</span>
                <span class="flex items-center gap-1 text-xs" :class="state === 'FAILURE' ? 'text-danger' : 'text-muted-foreground'">
                  <component :is="statuses[state].icon" class="size-3.5" :class="statuses[state].color" />{{ t(statuses[state].label) }}
                </span>
              </RouterLink>
            </li>
          </ul>
          <Pager
            v-if="previous || next"
            :prev="previous && { to: `${base}/${previous.key}`, label: t(previous.label) }"
            :next="next && { to: `${base}/${next.key}`, label: t(next.label) }"
            class="deck-fobos-muted mx-auto max-w-[70ch] border-t pt-4"
          />
        </template>
      </div>
      <ProjectModelDialog v-if="project" v-model:open="modelDialog" :project="project" />
      <ProjectDeleteDialog v-model="deleting" redirect />
    </SidebarInset>
  </SidebarProvider>
</template>
