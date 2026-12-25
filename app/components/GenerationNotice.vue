<script setup lang="ts">
import { KeyRound, RefreshCw, TriangleAlert } from "@lucide/vue";
import Button from "#fobos-components/Button.vue";
import type { AIStatus } from "@/core/domain/AIStatus";
import type { GenerationErrorInfo } from "@/core/domain/GenerationErrorInfo";
import { locale, t } from "@/lib/i18n";
import type { PipelineKey } from "@/lib/pipeline";

defineProps<{
  status: AIStatus;
  reason?: GenerationErrorInfo;
  stepKey: PipelineKey;
  /** Página de um épico: a falha é nos cenários ou nas histórias dele. */
  insideEpic?: boolean;
  saved: string[];
  current: string;
  done: number;
  total: number;
  busy: boolean;
}>();
defineEmits<{ retry: [] }>();
const skeleton = [300, 640, 610, 630, 420, 0, 240, 640, 590, 360];
</script>

<template>
  <section v-if="status === 'FAILURE'" role="alert" class="mx-7 max-w-[640px] rounded-xl bg-danger-soft p-7">
    <h2 class="flex items-center gap-2.5 text-lg font-bold">
      <TriangleAlert class="size-4 shrink-0 text-danger-solid" />{{
        t(insideEpic ? "failedEpicContent" : `failed_${stepKey}`)
      }}
    </h2>
    <p class="mt-3 text-sm">{{ reason?.title || t("generationFailed") }} {{ reason?.next }}</p>
    <p class="mt-3 text-[13px] text-muted-foreground">
      {{ saved.length ? t("stillSaved", { list: new Intl.ListFormat(locale).format(saved) }) : t("completedSaved") }}
    </p>
    <div class="mt-10 flex flex-wrap gap-3">
      <Button :disabled="busy" @click="$emit('retry')" class="[&_svg]:size-4"><RefreshCw />{{ t("retry") }}</Button>
      <Button as-child variant="outlined" class="[&_svg]:size-4"
        ><RouterLink to="/settings"><KeyRound />{{ t("openProviders") }}</RouterLink></Button
      >
    </div>
  </section>

  <section v-else role="status" class="mx-7 max-w-[640px]">
    <div class="rounded-xl border bg-card p-4">
      <h2 class="font-serif text-base font-bold">{{ t(busy ? "generatingProject" : "generationPending") }}</h2>
      <progress
        class="mt-3 block h-2 w-3/5 overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-primary"
        :value="done"
        :max="total"
        :aria-label="t('readyCount', { done, total })"
      />
      <p v-if="busy" class="mt-3 text-[13px]">{{ t("generatingNow", { step: current }) }}</p>
      <p class="mt-1 text-[13px] text-muted-foreground">{{ t("readyCount", { done, total }) }}</p>
      <Button v-if="!busy" class="[&_svg]:size-4 mt-3" size="sm" @click="$emit('retry')"
        ><RefreshCw />{{ t("resume") }}</Button
      >
    </div>
    <template v-if="busy">
      <p class="mt-6 text-[13px] text-muted-foreground">{{ t("writing", { step: current }) }}</p>
      <div class="mt-10 space-y-3" aria-hidden="true">
        <div
          v-for="(width, index) in skeleton"
          :key="index"
          class="h-3.5 animate-pulse rounded bg-card"
          :class="!width && 'opacity-0'"
          :style="{ width: `${width}px`, maxWidth: '100%' }"
        />
      </div>
    </template>
  </section>
</template>
