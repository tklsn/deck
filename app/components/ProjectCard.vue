<script setup lang="ts">
import { Ellipsis } from "@lucide/vue";
import { computed } from "vue";
import StatusBadge from "#fobos-components/StatusBadge.vue";
import DropdownMenu from "#fobos-components/DropdownMenu.vue";
import DropdownMenuContent from "#fobos-components/DropdownMenuContent.vue";
import DropdownMenuItem from "#fobos-components/DropdownMenuItem.vue";
import DropdownMenuTrigger from "#fobos-components/DropdownMenuTrigger.vue";
import { isProviderId } from "@/core/adapters/LLMsManagement/providers";
import type { StarterProjectRecord } from "@/core/database/StarterProjectDB";
import type { AIStatus } from "@/core/domain/AIStatus";
import { statuses } from "@/lib/pipeline";
import { locale, providerLabel, t } from "@/lib/i18n";

const props = defineProps<{
  project: StarterProjectRecord;
  steps: readonly AIStatus[];
  overall: "SUCCESS" | "DOING" | "FAILURE" | "PENDING";
}>();
defineEmits<{ export: []; delete: [] }>();

const initial = computed(() => props.project.title.trim().charAt(0).toUpperCase() || "?");
const meta = computed(() =>
  [
    isProviderId(props.project.provider) ? providerLabel(props.project.provider) : props.project.model,
    props.project.createdAt &&
      new Date(props.project.createdAt).toLocaleDateString(locale, { day: "2-digit", month: "2-digit" }),
  ]
    .filter(Boolean)
    .join(" · "),
);
const badge = computed(() => {
  const done = props.steps.filter((step) => step === "SUCCESS").length;
  return {
    SUCCESS: { status: "success", label: t("cardDone") },
    DOING: {
      status: "progress",
      label: t("cardDoing", { step: Math.min(done + 1, props.steps.length), total: props.steps.length }),
    },
    FAILURE: { status: "failure", label: t("cardFailed") },
    PENDING: { status: "pending", label: t("PENDING") },
  }[props.overall] as { status: "success" | "progress" | "failure" | "pending"; label: string };
});
</script>

<template>
  <article class="relative h-[252px] w-44 rounded-[14px] border bg-card transition-colors hover:border-primary">
    <RouterLink :to="`/project/${project.id}`" class="absolute inset-0 rounded-[14px]" :aria-label="project.title" />
    <div class="pointer-events-none absolute inset-2 rounded-[9px] border" />
    <div class="pointer-events-none absolute top-4 left-[18px] flex flex-col items-center gap-2" aria-hidden="true">
      <span class="font-serif text-xl leading-none font-bold">{{ initial }}</span>
      <span class="size-[9px] rotate-45 rounded-[1px] bg-primary" />
    </div>
    <div
      class="pointer-events-none absolute right-[18px] bottom-4 flex rotate-180 flex-col items-center gap-2"
      aria-hidden="true"
    >
      <span class="font-serif text-xl leading-none font-bold">{{ initial }}</span>
      <span class="size-[9px] rotate-45 rounded-[1px] bg-primary" />
    </div>
    <p class="pointer-events-none absolute inset-x-4 top-16 line-clamp-2 text-center text-sm leading-5 font-bold">
      {{ project.title }}
    </p>
    <p
      class="pointer-events-none absolute inset-x-3 top-[124px] truncate text-center text-[11px] text-muted-foreground"
    >
      {{ meta }}
    </p>
    <div
      class="pointer-events-none absolute inset-x-[22px] top-[150px] grid grid-cols-6 gap-[5px]"
      :aria-label="steps.map((step) => t(statuses[step].label)).join(', ')"
    >
      <span v-for="(step, index) in steps" :key="index" class="h-[5px] rounded-[2px]" :class="statuses[step].segment" />
    </div>
    <div class="pointer-events-none absolute inset-x-0 top-[168px] flex justify-center">
      <StatusBadge :status="badge.status" :label="badge.label" class="deck-fobos-muted border border-current/30 py-1" />
    </div>
    <DropdownMenu>
      <DropdownMenuTrigger
        class="absolute top-3 right-3 grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-accent"
        :aria-label="t('projectActions')"
        :title="t('projectActions')"
      >
        <Ellipsis class="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem @select="$emit('export')">{{ t("exportProject") }}</DropdownMenuItem>
        <DropdownMenuItem @select="$emit('delete')">{{ t("deleteProject") }}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </article>
</template>
