<script setup lang="ts">
import { AccordionRoot as Accordion, AccordionContent, AccordionItem, AccordionTrigger, AccordionHeader } from "reka-ui";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { FileCode } from "@lucide/vue";
import MarkdownRenderer from "@/components/MarkdownRenderer.vue";
import type { StarterProjectEpicRecord, StarterProjectUserStoryRecord } from "@/core/database/StarterProjectDB";
import { formatFeature, formatScenario, parseFeatures } from "@/lib/gherkin";
import { fieldLabel, t } from "@/lib/i18n";
import { computed } from "vue";

const props = defineProps<{ epic: StarterProjectEpicRecord; stories: StarterProjectUserStoryRecord[] }>();
defineEmits<{ copy: [string] }>();
const features = computed(() => parseFeatures(props.epic.bdd));
</script>

<template>
  <section class="mx-auto max-w-[70ch] space-y-5">
    <MarkdownRenderer :content="epic.description" />
    <Tabs default-value="stories">
      <TabsList>
        <TabsTrigger value="stories">{{ t('stories') }}</TabsTrigger>
        <TabsTrigger value="scenarios">{{ t('scenarios') }}</TabsTrigger>
        <TabsTrigger value="features">{{ t('features') }}</TabsTrigger>
      </TabsList>
      <TabsContent value="stories">
        <p v-if="!stories.length" class="py-3 text-sm text-muted-foreground">{{ t('unavailable') }}</p>
        <Accordion v-else type="single" collapsible>
          <AccordionItem v-for="story in stories" :key="story.id" :value="story.id" class="border-b">
            <AccordionHeader><AccordionTrigger class="w-full py-3 text-left font-medium">{{ story.title }}</AccordionTrigger></AccordionHeader>
            <AccordionContent class="space-y-3 pb-4">
              <MarkdownRenderer :content="story.description" />
              <template v-if="story.acceptanceCriteria">
                <h3 class="font-medium">{{ fieldLabel('acceptance_criteria') }}</h3>
                <MarkdownRenderer :content="story.acceptanceCriteria" />
              </template>
              <template v-if="story.subtasks?.length">
                <h3 class="font-medium">{{ t('subtasks') }}</h3>
                <ul class="list-disc space-y-1 pl-5">
                  <li v-for="(task, index) in story.subtasks" :key="index"><MarkdownRenderer inline :content="task" /></li>
                </ul>
              </template>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </TabsContent>
      <TabsContent value="scenarios" class="space-y-4">
        <p v-if="!features.length" class="py-3 text-sm text-muted-foreground">{{ t('unavailable') }}</p>
        <section v-for="(feature, index) in features" :key="index" class="space-y-3 pb-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="font-medium">{{ feature.name }}</h3>
            <Button size="sm" variant="outline" @click="$emit('copy', formatFeature(feature))"><FileCode />{{ t('copyFeature') }}</Button>
          </div>
          <pre v-for="(scenario, scenarioIndex) in feature.scenarios" :key="scenarioIndex" class="whitespace-pre-wrap rounded-lg border bg-muted p-3 text-sm">{{ formatScenario(scenario) }}</pre>
        </section>
      </TabsContent>
      <TabsContent value="features">
        <p v-if="!epic.features?.length" class="py-3 text-sm text-muted-foreground">{{ t('unavailable') }}</p>
        <ul v-else class="list-disc space-y-2 px-5 py-2 text-sm">
          <li v-for="(feature, index) in epic.features" :key="index"><MarkdownRenderer inline :content="feature" /></li>
        </ul>
      </TabsContent>
    </Tabs>
  </section>
</template>
