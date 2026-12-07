<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import TocList from "#fobos-components/TocList.vue";
import ArtifactJsonRenderer from "@/components/ArtifactJsonRenderer.vue";

const props = defineProps<{ content: string }>();
const reader = ref<HTMLElement>();
const headings = ref<{ id: string; label: string; level: number }[]>([]);

watch(() => [props.content, reader.value], async () => {
  await nextTick();
  headings.value = Array.from(reader.value?.querySelectorAll("h3, h4") ?? []).map((element, index) => {
    element.id = `document-heading-${index + 1}`;
    return { id: element.id, label: element.textContent?.trim() ?? "", level: Number(element.tagName[1]) - 2 };
  }).filter(({ label }) => label);
}, { immediate: true });
</script>

<template>
  <div class="flex items-start justify-between gap-10">
    <article ref="reader" class="w-full min-w-0 max-w-[640px] text-sm leading-relaxed break-words">
      <ArtifactJsonRenderer :content="content" />
    </article>
    <TocList v-if="headings.length" :items="headings" :active="headings[0]?.id" class="deck-fobos-muted sticky top-0 -mr-9 hidden w-[200px] shrink-0 text-[13px] xl:block" />
  </div>
</template>
