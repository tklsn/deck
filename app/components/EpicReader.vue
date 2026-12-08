<script setup lang="ts">
import { ChevronDown, ChevronRight } from "@lucide/vue";
import { AccordionContent, AccordionHeader, AccordionItem, AccordionRoot, AccordionTrigger } from "reka-ui";
import { computed, ref, watch } from "vue";
import DocumentToc from "@/components/DocumentToc.vue";
import MarkdownRenderer from "@/components/MarkdownRenderer.vue";
import type { StarterProjectEpicRecord, StarterProjectUserStoryRecord } from "@/core/database/StarterProjectDB";
import { parseFeatures } from "@/lib/gherkin";
import { t } from "@/lib/i18n";

const props = defineProps<{ epic: StarterProjectEpicRecord; stories: StarterProjectUserStoryRecord[] }>();
const tab = defineModel<string>("tab", { default: "stories" });
const features = computed(() => parseFeatures(props.epic.bdd));
const tabs = computed(() => [
  { value: "features", label: t("features"), count: props.epic.features?.length ?? 0 },
  { value: "stories", label: t("stories"), count: props.stories.length },
  {
    value: "scenarios",
    label: t("scenarios"),
    count: features.value.reduce((total, feature) => total + feature.scenarios.length, 0),
  },
]);
const root = ref<HTMLElement>();
const open = ref<string>();
watch(
  () => props.stories[0]?.id,
  (id) => {
    open.value ??= id;
  },
  { immediate: true },
);
// Escolher uma história no índice abre o acordeão dela.
function show(element: HTMLElement) {
  if (element.dataset.story) open.value = element.dataset.story;
}
const steps = (scenario: { given: string[]; when: string[]; outcomes: string[] }) =>
  [
    [t("given"), scenario.given],
    [t("when"), scenario.when],
    [t("then"), scenario.outcomes],
  ] as const;
</script>

<template>
  <div class="flex items-start justify-between gap-10">
    <section class="w-full min-w-0 max-w-[700px]">
      <div class="flex gap-1 border-b" role="tablist">
        <button
          v-for="item in tabs"
          :key="item.value"
          type="button"
          role="tab"
          :aria-selected="tab === item.value"
          class="flex h-11 w-[190px] items-center justify-between border-b-2 bg-card px-4 text-sm"
          :class="
            tab === item.value ? 'border-primary font-bold text-primary' : 'border-transparent text-muted-foreground'
          "
          @click="tab = item.value"
        >
          {{ item.label }}
          <span
            class="rounded-full px-2 text-xs font-bold"
            :class="tab === item.value && 'bg-primary-soft text-primary-soft-foreground'"
            >{{ item.count }}</span
          >
        </button>
      </div>

      <div ref="root" class="pt-5">
        <template v-if="tab === 'stories'">
          <p v-if="!stories.length" class="text-sm text-muted-foreground">{{ t("unavailable") }}</p>
          <AccordionRoot v-else v-model="open" type="single" collapsible class="space-y-2">
            <AccordionItem
              v-for="(story, index) in stories"
              :key="story.id"
              :value="story.id"
              :data-toc="`US-${index + 1} · ${story.title}`"
              data-level="1"
              :data-story="story.id"
              class="group rounded-[10px] border bg-card"
            >
              <AccordionHeader>
                <AccordionTrigger
                  class="flex w-full items-center justify-between gap-3 px-6 py-3.5 text-left text-[15px] font-bold"
                >
                  US-{{ index + 1 }} · {{ story.title }}
                  <ChevronDown class="hidden size-4 shrink-0 text-muted-foreground group-data-[state=open]:block" />
                  <ChevronRight class="size-4 shrink-0 text-muted-foreground group-data-[state=open]:hidden" />
                </AccordionTrigger>
              </AccordionHeader>
              <AccordionContent class="space-y-3 px-6 pb-6 text-[13px]">
                <MarkdownRenderer :content="story.description" class="text-muted-foreground" />
                <template v-if="story.acceptanceCriteria">
                  <h3 class="pt-2 font-bold">{{ t("acceptance") }}</h3>
                  <MarkdownRenderer :content="story.acceptanceCriteria" />
                </template>
                <template v-if="story.subtasks?.length">
                  <h3 class="pt-2 font-bold">{{ t("subtasks") }}</h3>
                  <ul class="space-y-1">
                    <li v-for="(task, taskIndex) in story.subtasks" :key="taskIndex" class="flex gap-2">
                      <span aria-hidden="true">–</span><MarkdownRenderer inline :content="task" />
                    </li>
                  </ul>
                </template>
              </AccordionContent>
            </AccordionItem>
          </AccordionRoot>
        </template>

        <div v-else-if="tab === 'scenarios'" class="space-y-3">
          <p v-if="!features.length" class="text-sm text-muted-foreground">{{ t("unavailable") }}</p>
          <template v-for="(feature, index) in features" :key="index">
            <h3
              v-if="features.length > 1"
              data-toc=""
              data-level="1"
              class="pt-2 text-xs font-bold text-muted-foreground uppercase"
            >
              {{ feature.name }}
            </h3>
            <article
              v-for="(scenario, scenarioIndex) in feature.scenarios"
              :key="scenarioIndex"
              :data-toc="scenario.title"
              :data-level="features.length > 1 ? 2 : 1"
              class="rounded-[10px] border bg-card px-5 py-3 text-[13px]"
            >
              <h4 class="mb-2 text-sm font-bold">{{ scenario.title }}</h4>
              <dl class="grid grid-cols-[72px_1fr] gap-y-1">
                <template v-for="[word, lines] in steps(scenario)" :key="word">
                  <dt class="font-bold text-primary">{{ word }}</dt>
                  <dd>{{ lines.join("; ") }}</dd>
                </template>
              </dl>
            </article>
          </template>
        </div>

        <div v-else>
          <p v-if="!epic.features?.length" class="text-sm text-muted-foreground">{{ t("unavailable") }}</p>
          <ul v-else class="space-y-2">
            <li
              v-for="(feature, index) in epic.features"
              :key="index"
              class="rounded-[10px] border bg-card px-5 py-3 text-sm"
            >
              <MarkdownRenderer inline :content="feature" />
            </li>
          </ul>
        </div>
      </div>
    </section>
    <DocumentToc :root="root" selector="[data-toc]" @select="show" />
  </div>
</template>
