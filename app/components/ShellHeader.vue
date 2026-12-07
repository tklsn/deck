<script setup lang="ts">
import { PanelLeft, Plus } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { useSidebar } from "@/components/ui/sidebar/utils";
import { t } from "@/lib/i18n";

defineProps<{ title: string; global: boolean }>();
const { toggleSidebar } = useSidebar();
</script>

<template>
  <header class="deck-titlebar flex h-12 shrink-0 items-center gap-2 border-b px-3">
    <Button variant="ghost" size="icon-sm" :aria-label="t('toggleSidebar')" :title="t('toggleSidebar') + ' (Ctrl+B)'" aria-keyshortcuts="Control+B" @click="toggleSidebar">
      <PanelLeft />
    </Button>
    <h1 class="min-w-0 flex-1 truncate text-sm font-semibold">{{ title }}</h1>
    <slot />
    <Button v-if="global" as-child variant="ghost" size="icon-sm">
      <RouterLink to="/project/create" :aria-label="t('newIdea')" :title="t('newIdea') + ' (Ctrl+N)'" aria-keyshortcuts="Control+N">
        <Plus />
      </RouterLink>
    </Button>
  </header>
</template>

<style scoped>
.deck-titlebar {
  -webkit-app-region: drag;
  app-region: drag;
  padding-inline-start: max(0.75rem, env(titlebar-area-x, 0px));
  padding-inline-end: max(0.75rem, calc(100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw)));
}
.deck-titlebar :deep(:is(button, a, input, summary)) {
  -webkit-app-region: no-drag;
  app-region: no-drag;
}
</style>
