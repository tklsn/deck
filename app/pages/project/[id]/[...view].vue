<script setup lang="ts">
import { useEventListener } from "@vueuse/core";
import { computed, ref, watch } from "vue";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  CircleStop,
  Cloud,
  Copy,
  Cpu,
  Download,
  Ellipsis,
  FileCode,
  LoaderCircle,
  Share2,
} from "@lucide/vue";
import ArtifactRedoDialog, { type RedoRequest } from "@/components/ArtifactRedoDialog.vue";
import ProjectDeleteDialog from "@/components/ProjectDeleteDialog.vue";
import ProjectModelDialog from "@/components/ProjectModelDialog.vue";
import StatusBadge from "#fobos-components/StatusBadge.vue";
import AppSidebar from "@/components/AppSidebar.vue";
import ShellHeader from "@/components/ShellHeader.vue";
import DocumentReader from "@/components/DocumentReader.vue";
import EpicReader from "@/components/EpicReader.vue";
import GenerationNotice from "@/components/GenerationNotice.vue";
import Button from "#fobos-components/Button.vue";
import DropdownMenu from "#fobos-components/DropdownMenu.vue";
import DropdownMenuContent from "#fobos-components/DropdownMenuContent.vue";
import DropdownMenuItem from "#fobos-components/DropdownMenuItem.vue";
import DropdownMenuTrigger from "#fobos-components/DropdownMenuTrigger.vue";
import SideBarButton from "#fobos-components/SideBarButton.vue";
import { useSidebar } from "@/lib/sidebar";
import { useLiveQuery } from "@/core/composables/useLiveQuery";
import {
  runningProjects,
  startProjectGeneration,
  stopProjectGeneration,
} from "@/core/composables/useProjectGeneration";
import { artifactToMarkdown, useProjectExport } from "@/core/composables/useProjectExport";
import { starterProjectDB as db, type StarterProjectRecord } from "@/core/database/StarterProjectDB";
import { exportProjectJson } from "@/core/services/generation";
import { isLocal, isProviderId } from "@/core/adapters/LLMsManagement/providers";
import type { AIStatus } from "@/core/domain/AIStatus";
import { formatFeature, parseFeatures } from "@/lib/gherkin";
import { pipeline, documents, statuses } from "@/lib/pipeline";
import { downloadJson, downloadText } from "@/lib/utils";
import { locale, providerLabel, t, type MessageKey } from "@/lib/i18n";

definePageMeta({ layout: false, key: (route) => String("id" in route.params ? route.params.id : "") });

const route = useRoute();
const { open } = useSidebar();
const id = String(route.params.id);
const base = `/project/${id}`;
const path = computed(() => [route.params.view ?? []].flat());
const data = useLiveQuery(async () => {
  const project = await db.starterProjects.get(id);
  const status = await db.starterProjectStatuses.where("projectId").equals(id).first();
  const records = await db.starterProjectEpics.where("projectId").equals(id).sortBy("createdAt");
  const epics = await Promise.all(
    records.map(async (epic) => {
      const stories = await db.starterProjectUserStories.where("epicId").equals(epic.id).sortBy("createdAt");
      const status = await db.starterProjectEpicStatuses.where("epicId").equals(epic.id).first();
      const phases = [status?.bdd, status?.userStories];
      const state: AIStatus = phases.includes("FAILURE")
        ? "FAILURE"
        : phases.includes("DOING")
          ? "DOING"
          : phases.every((phase) => phase === "SUCCESS")
            ? "SUCCESS"
            : "PENDING";
      return {
        epic,
        stories,
        state,
        phases: status,
        scenarioCount: parseFeatures(epic.bdd).reduce((total, feature) => total + feature.scenarios.length, 0),
      };
    }),
  );
  return { project, status, epics };
}, null);
const project = computed(() => data.value?.project);
const status = computed(() => data.value?.status);
const epics = computed(() => data.value?.epics ?? []);
const inEpics = computed(() => path.value[0] === "epics" && path.value.length <= 2);
const activeEpic = computed(() =>
  inEpics.value && path.value[1] ? epics.value.find(({ epic }) => epic.id === path.value[1]) : undefined,
);
const activeDocument = computed(() =>
  path.value.length === 1 ? documents.find(({ key }) => key === path.value[0]) : undefined,
);
const step = computed(() => activeDocument.value ?? (inEpics.value ? pipeline[5] : undefined));
const title = computed(() =>
  activeEpic.value
    ? `${t("epics")} › ${activeEpic.value.epic.name}`
    : step.value
      ? t(step.value.label)
      : t("unavailable"),
);
const activeStatus = computed(
  () => activeEpic.value?.state ?? (step.value ? (status.value?.[step.value.key] ?? "PENDING") : "PENDING"),
);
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
const content = computed(() => (activeDocument.value ? (project.value?.[activeDocument.value.key] ?? "") : ""));
const markdown = computed(() => (content.value ? artifactToMarkdown(content.value, title.value) : ""));
const currentIndex = computed(() => pipeline.findIndex((item) => item.key === step.value?.key));
const previous = computed(() => pipeline[currentIndex.value - 1]);
const next = computed(() => (currentIndex.value >= 0 ? pipeline[currentIndex.value + 1] : undefined));
const epicTab = ref("stories");
const doing = computed(() => pipeline.find(({ key }) => status.value?.[key] === "DOING"));
const totals = computed(() => ({
  epics: epics.value.length,
  stories: epics.value.reduce((total, entry) => total + entry.stories.length, 0),
  scenarios: epics.value.reduce((total, entry) => total + entry.scenarioCount, 0),
}));
const epicBadges = {
  SUCCESS: ["success", "cardDone"],
  DOING: ["progress", "PROCESSING"],
  FAILURE: ["failure", "cardFailed"],
  PENDING: ["pending", "PENDING"],
  SKIPPED: ["pending", "SKIPPED"],
} as const;
const dots = {
  SUCCESS: "bg-success",
  DOING: "bg-primary animate-pulse",
  FAILURE: "bg-danger-solid",
  PENDING: "bg-border",
  SKIPPED: "bg-border",
} as const;
const feedback = ref("");
const modelDialog = ref(false);
const redoing = ref<RedoRequest>();
const stopping = ref(false);
// Só o que já terminou, bem ou mal, pode ser gerado de novo.
const redoItems = computed(() => {
  const items: (RedoRequest & { label: MessageKey })[] = [];
  const add = (current: AIStatus | undefined, label: MessageKey, name: string, target: RedoRequest["target"]) => {
    if (current === "SUCCESS" || current === "FAILURE") items.push({ label, name, target });
  };
  if (activeDocument.value) {
    const { key, label } = activeDocument.value;
    add(status.value?.[key], "redoDocument", t(label), { kind: key });
  } else if (activeEpic.value) {
    const { epic, phases } = activeEpic.value;
    add(phases?.bdd, "redoScenarios", epic.name, { kind: "bdd", epicId: epic.id });
    add(phases?.userStories, "redoStories", epic.name, { kind: "userStories", epicId: epic.id });
  } else if (inEpics.value && !path.value[1]) {
    add(status.value?.epics, "redoEpics", t("epics"), { kind: "epics" });
  }
  return items;
});
const usage = computed(() => {
  const value = project.value?.usage;
  return (
    value &&
    t("tokensUsed", {
      input: value.inputTokens.toLocaleString(locale),
      output: value.outputTokens.toLocaleString(locale),
    })
  );
});
const deleting = ref<StarterProjectRecord>();
const { exportProject } = useProjectExport();

useEventListener("keydown", (event: KeyboardEvent) => {
  if (
    !markdown.value ||
    !event.ctrlKey ||
    !event.altKey ||
    event.repeat ||
    modelDialog.value ||
    deleting.value ||
    redoing.value
  )
    return;
  if (event.code === "KeyC") {
    event.preventDefault();
    void copy(markdown.value);
  } else if (event.code === "KeyS") {
    event.preventDefault();
    saveDocument();
  }
});

watch(path, () => {
  feedback.value = "";
  epicTab.value = "stories";
});

async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    feedback.value = t("copied");
  } catch {
    feedback.value = t("copyError");
  }
}

async function stop() {
  if (stopping.value) return;
  stopping.value = true;
  try {
    await stopProjectGeneration(id);
  } catch {
    feedback.value = t("stopError");
  } finally {
    stopping.value = false;
  }
}

function copyScenarios() {
  if (activeEpic.value) void copy(parseFeatures(activeEpic.value.epic.bdd).map(formatFeature).join("\n"));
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
  <div class="flex h-svh w-full overflow-hidden bg-sidebar">
    <AppSidebar>
      <template #brand>
        <RouterLink
          to="/"
          class="flex items-center gap-2 px-2 pt-2 text-[13px] text-muted-foreground hover:text-foreground"
          ><ArrowLeft class="size-4" />{{ t("back") }}</RouterLink
        >
        <p class="truncate px-2 text-[15px] font-bold" :title="project?.title">{{ project?.title }}</p>
      </template>
      <template #default>
        <template v-for="item in pipeline" :key="item.key">
          <SideBarButton
            as-child
            :variant="step?.key === item.key && !activeEpic ? 'active' : 'inactive'"
            class="h-9 gap-2.5 rounded-lg px-3 text-[13px] [&_svg]:size-4"
          >
            <RouterLink :to="`${base}/${item.key}`">
              <component :is="item.icon" />
              <span class="flex-1 truncate">{{ t(item.label) }}</span>
              <ChevronDown v-if="item.key === 'epics' && inEpics" class="text-muted-foreground" />
              <component
                :is="statuses[status?.[item.key] ?? 'PENDING'].icon"
                :class="statuses[status?.[item.key] ?? 'PENDING'].color"
                :aria-label="t(statuses[status?.[item.key] ?? 'PENDING'].label)"
              />
            </RouterLink>
          </SideBarButton>
        </template>
        <template v-if="inEpics">
          <SideBarButton
            v-for="{ epic, state } in epics"
            :key="epic.id"
            as-child
            :variant="activeEpic?.epic.id === epic.id ? 'active' : 'inactive'"
            class="ml-3.5 h-9 w-[calc(100%-0.875rem)] gap-2.5 rounded-lg px-3 text-[13px] [&_svg]:size-4"
          >
            <RouterLink :to="`${base}/epics/${epic.id}`">
              <span class="size-2 shrink-0 rounded-full" :class="dots[state]" :aria-label="t(statuses[state].label)" />
              <span class="truncate">{{ epic.name }}</span>
            </RouterLink>
          </SideBarButton>
        </template>
      </template>
      <template #footer>
        <div v-if="project" class="mx-2 flex items-start gap-2.5 border-t px-3 pt-3 pb-1">
          <component
            :is="isProviderId(project.provider) && !isLocal(project.provider) ? Cloud : Cpu"
            class="mt-0.5 size-4 shrink-0"
          />
          <div class="min-w-0">
            <p class="truncate text-xs">
              {{
                [isProviderId(project.provider) && providerLabel(project.provider), project.model]
                  .filter(Boolean)
                  .join(" · ")
              }}
            </p>
            <p v-if="usage" class="text-[11px] text-muted-foreground">{{ usage }}</p>
            <button type="button" class="text-[11px] text-primary hover:underline" @click="modelDialog = true">
              {{ t("changeModel") }}
            </button>
          </div>
        </div>
      </template>
    </AppSidebar>

    <main
      :class="[
        'relative m-2 flex min-w-0 flex-1 flex-col overflow-hidden rounded-[12px] border bg-background shadow-sm',
        open ? 'ml-0' : 'ml-2',
      ]"
    >
      <ShellHeader :title="title">
        <template v-if="project">
          <span id="deck-toc" class="contents" />
          <Button
            v-if="busy || stopping"
            variant="ghost"
            size="iconSm"
            :disabled="stopping"
            :aria-label="t(stopping ? 'stoppingGeneration' : 'stopGeneration')"
            :title="t(stopping ? 'stoppingGeneration' : 'stopGeneration')"
            @click="stop"
            class="[&_svg]:size-4"
            ><LoaderCircle v-if="stopping" class="animate-spin" /><CircleStop v-else
          /></Button>
          <Button
            v-if="markdown"
            variant="ghost"
            size="iconSm"
            :aria-label="t('copy')"
            :title="t('copy') + ' (Ctrl+Alt+C)'"
            aria-keyshortcuts="Control+Alt+C"
            @click="copy(markdown)"
            class="[&_svg]:size-4"
            ><Copy
          /></Button>
          <Button
            v-if="markdown"
            variant="ghost"
            size="iconSm"
            :aria-label="t('downloadMarkdown')"
            :title="t('downloadMarkdown') + ' (Ctrl+Alt+S)'"
            aria-keyshortcuts="Control+Alt+S"
            @click="saveDocument"
            class="[&_svg]:size-4"
            ><Download
          /></Button>
          <Button
            v-if="inEpics && !activeEpic"
            variant="ghost"
            size="iconSm"
            :aria-label="t('shareProject')"
            :title="t('shareProject')"
            @click="exportFile(true)"
            class="[&_svg]:size-4"
            ><Share2
          /></Button>
          <Button
            v-if="activeEpic && epicTab === 'scenarios'"
            variant="ghost"
            size="iconSm"
            :aria-label="t('copyFeature')"
            :title="t('copyFeature')"
            @click="copyScenarios"
            class="[&_svg]:size-4"
            ><FileCode
          /></Button>
          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <Button
                size="iconSm"
                variant="ghost"
                :aria-label="t('projectActions')"
                :title="t('projectActions')"
                class="[&_svg]:size-4"
                ><Ellipsis
              /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                v-for="item in redoItems"
                :key="item.target.kind"
                :disabled="busy"
                @select="redoing = item"
                >{{ t(item.label) }}</DropdownMenuItem
              >
              <DropdownMenuItem @select="exportFile()">{{ t("exportProject") }}</DropdownMenuItem>
              <DropdownMenuItem @select="exportMarkdown">{{ t("exportMarkdown") }}</DropdownMenuItem>
              <DropdownMenuItem @select="deleting = project">{{ t("deleteProject") }}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </template>
      </ShellHeader>
      <div class="min-h-0 flex-1 overflow-y-auto px-[60px] pt-6 pb-10" :key="route.path" data-scroll>
        <p v-if="!data" role="status">{{ t("loading") }}</p>
        <p v-else-if="!project || !step || (inEpics && path[1] && !activeEpic)" class="text-muted-foreground">
          {{ t("unavailable") }}
        </p>
        <template v-else>
          <p v-if="feedback" role="status" class="mb-3 text-sm">{{ feedback }}</p>
          <GenerationNotice
            v-if="activeStatus !== 'SUCCESS' && !(activeStatus === 'DOING' && content)"
            :status="activeStatus"
            :reason="reason"
            :step-key="step.key"
            :inside-epic="Boolean(activeEpic)"
            :saved="
              pipeline.filter(({ key }) => status?.[key] === 'SUCCESS').map(({ label }) => t(label).toLowerCase())
            "
            :current="t((doing ?? step).label)"
            :done="done"
            :total="pipeline.length"
            :busy="busy"
            @retry="startProjectGeneration(id)"
          />
          <template v-if="activeDocument && content">
            <DocumentReader :content="content" />
            <nav
              v-if="previous || next"
              class="mt-12 flex max-w-[640px] justify-between gap-5"
              :aria-label="t('documentNavigation')"
            >
              <Button v-if="previous" as-child variant="outlined" class="h-10 px-6"
                ><RouterLink :to="`${base}/${previous.key}`">← {{ t(previous.label) }}</RouterLink></Button
              >
              <Button v-if="next" as-child class="ml-auto h-10 px-6"
                ><RouterLink :to="`${base}/${next.key}`">{{ t(next.label) }} →</RouterLink></Button
              >
            </nav>
          </template>
          <p
            v-else-if="activeStatus === 'SUCCESS' && !activeEpic && !(inEpics && epics.length)"
            class="text-sm text-muted-foreground"
          >
            {{ t("emptyDocument") }}
          </p>
          <EpicReader
            v-else-if="activeEpic"
            v-model:tab="epicTab"
            :epic="activeEpic.epic"
            :stories="activeEpic.stories"
          />
          <div v-else-if="inEpics && epics.length" class="max-w-[700px]">
            <p class="mb-3 text-[13px] text-muted-foreground">{{ t("epicsSummary", totals) }}</p>
            <ul class="space-y-3">
              <li v-for="{ epic, state, stories, scenarioCount } in epics" :key="epic.id">
                <RouterLink
                  :to="`${base}/epics/${epic.id}`"
                  class="relative block rounded-[10px] border bg-card py-3.5 pr-28 pl-5 hover:border-primary"
                >
                  <p class="text-[15px] font-bold">{{ epic.name }}</p>
                  <p class="mt-1 line-clamp-1 text-[13px] text-muted-foreground">{{ epic.description }}</p>
                  <p class="mt-1 text-xs text-muted-foreground">
                    {{ t("epicCounts", { stories: stories.length, scenarios: scenarioCount }) }}
                  </p>
                  <StatusBadge
                    class="deck-fobos-muted absolute top-3.5 right-5 border border-current/30 py-1"
                    :status="epicBadges[state][0]"
                    :label="t(epicBadges[state][1])"
                  />
                  <ChevronRight class="absolute right-5 bottom-4 size-4 text-muted-foreground" />
                </RouterLink>
              </li>
            </ul>
          </div>
        </template>
      </div>
      <ProjectModelDialog v-if="project" v-model:open="modelDialog" :project="project" />
      <ProjectDeleteDialog v-model="deleting" redirect />
      <ArtifactRedoDialog v-model="redoing" :project-id="id" />
    </main>
  </div>
</template>
