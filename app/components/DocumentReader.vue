<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import ArtifactJsonRenderer from "@/components/ArtifactJsonRenderer.vue";
import { t } from "@/lib/i18n";

const props = defineProps<{ content: string }>();
const reader = ref<HTMLElement>();
const headings = ref<{ id: string; label: string }[]>([]);

watch(() => [props.content, reader.value], async () => {
  await nextTick();
  headings.value = Array.from(reader.value?.querySelectorAll("h2, h3, h4") ?? []).map((element, index) => {
    element.id = `document-heading-${index + 1}`;
    return { id: element.id, label: element.textContent?.trim() ?? "" };
  }).filter(({ label }) => label);
}, { immediate: true });

function jump(id: string) {
  reader.value?.querySelector(`#${id}`)?.scrollIntoView({ block: "start" });
}
</script>

<template>
  <div class="flex flex-col-reverse items-start gap-8 xl:flex-row">
    <article ref="reader" class="mx-auto w-full min-w-0 max-w-[70ch] break-words">
      <ArtifactJsonRenderer :content="content" />
    </article>
    <nav v-if="headings.length" class="w-full rounded-lg border p-3 text-sm xl:sticky xl:top-3 xl:w-48 xl:shrink-0" :aria-label="t('documentContents')">
      <details open>
        <summary class="cursor-pointer font-medium">{{ t('documentContents') }}</summary>
        <ul class="mt-2 space-y-1.5">
          <li v-for="heading in headings" :key="heading.id">
            <a :href="'#' + heading.id" class="block text-muted-foreground hover:text-primary" @click.prevent="jump(heading.id)">{{ heading.label }}</a>
          </li>
        </ul>
      </details>
    </nav>
  </div>
</template>
