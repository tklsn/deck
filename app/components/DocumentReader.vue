<script setup lang="ts">
import { ref } from "vue";
import ArtifactJsonRenderer from "@/components/ArtifactJsonRenderer.vue";
import DocumentToc from "@/components/DocumentToc.vue";

defineProps<{ content: string }>();
const reader = ref<HTMLElement>();
</script>

<template>
  <div class="flex items-start justify-between gap-10">
    <article ref="reader" class="w-full min-w-0 max-w-[640px] text-sm leading-relaxed break-words">
      <ArtifactJsonRenderer :content="content" />
    </article>
    <DocumentToc :root="reader" />
  </div>
</template>
