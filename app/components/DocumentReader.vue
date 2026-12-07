<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import TocList from "#fobos-components/TocList.vue";
import ArtifactJsonRenderer from "@/components/ArtifactJsonRenderer.vue";

const props = defineProps<{ content: string }>();
const reader = ref<HTMLElement>();
const headings = ref<{ id: string; label: string; level: number }[]>([]);

watch(() => [props.content, reader.value], async () => {
  await nextTick();
  headings.value = Array.from(reader.value?.querySelectorAll("h2, h3, h4") ?? []).map((element, index) => {
    element.id = `document-heading-${index + 1}`;
    return { id: element.id, label: element.textContent?.trim() ?? "", level: Number(element.tagName[1]) - 1 };
  }).filter(({ label }) => label);
}, { immediate: true });
</script>

<template>
  <div class="flex flex-col-reverse items-start gap-8 xl:flex-row">
    <article ref="reader" class="mx-auto w-full min-w-0 max-w-[70ch] break-words">
      <ArtifactJsonRenderer :content="content" />
    </article>
    <TocList v-if="headings.length" :items="headings" class="deck-fobos-muted w-full rounded-lg border p-3 xl:sticky xl:top-3 xl:max-h-[70vh] xl:w-48 xl:shrink-0 xl:overflow-y-auto" />
  </div>
</template>
