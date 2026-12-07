<script setup lang="ts">
import { RefreshCw } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import type { AIStatus } from "@/core/domain/AIStatus";
import type { GenerationErrorInfo } from "@/core/domain/GenerationErrorInfo";
import { statuses } from "@/lib/pipeline";
import { t } from "@/lib/i18n";

defineProps<{ status: AIStatus; reason?: GenerationErrorInfo; done: number; total: number; busy: boolean }>();
defineEmits<{ retry: []; change: [] }>();
</script>

<template>
  <section v-if="status !== 'SUCCESS'" :role="status === 'FAILURE' ? 'alert' : 'status'" class="rounded-lg border p-4 text-sm" :class="status === 'FAILURE' ? 'border-danger/40 bg-danger-soft' : 'bg-muted'">
    <div class="flex items-start gap-3">
      <component :is="statuses[status].icon" class="mt-0.5 size-4 shrink-0" :class="statuses[status].color" />
      <div class="space-y-2">
        <p class="font-medium">{{ status === 'FAILURE' ? reason?.title || t('generationFailed') : t(status === 'DOING' ? 'generationActive' : 'generationPending') }}</p>
        <p v-if="status === 'FAILURE'">{{ reason?.next }} {{ t('completedSaved') }}</p>
        <p class="text-muted-foreground">{{ t('documentsProgress', { done, total }) }}</p>
        <progress class="w-full accent-primary" :value="done" :max="total" :aria-label="t('documentsProgress', { done, total })" />
        <div v-if="!busy" class="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" @click="$emit('retry')"><RefreshCw />{{ t(status === 'FAILURE' ? 'retry' : 'resume') }}</Button>
          <Button v-if="status === 'FAILURE'" size="sm" variant="outline" @click="$emit('change')">{{ t('changeModel') }}</Button>
        </div>
      </div>
    </div>
  </section>
</template>
