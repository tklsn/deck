<script setup lang="ts">
import { PanelLeft } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { useSidebar } from "@/components/ui/sidebar/utils";
import { t } from "@/lib/i18n";
import WindowControls from "@/components/WindowControls.vue";
import { hasWindowControls, isDesktopMac } from "@/lib/window";

defineProps<{ title: string }>();
const { toggleSidebar, state, isMobile } = useSidebar();
</script>

<template>
  <header class="deck-titlebar flex h-12 shrink-0 items-center gap-2 px-2" :class="isDesktopMac && (state === 'collapsed' || isMobile) && 'pl-20'">
    <Button variant="ghost" size="icon-sm" :aria-label="t('toggleSidebar')" :title="t('toggleSidebar') + ' (Ctrl+B)'" aria-keyshortcuts="Control+B" @click="toggleSidebar">
      <PanelLeft />
    </Button>
    <span class="h-5 w-px bg-border" aria-hidden="true" />
    <h1 class="min-w-0 flex-1 truncate pl-1 text-[13px] font-bold">{{ title }}</h1>
    <slot />
    <WindowControls v-if="hasWindowControls" />
  </header>
</template>

<style scoped>
.deck-titlebar {
  -webkit-app-region: drag;
  app-region: drag;
}
.deck-titlebar :deep(:is(button, a, input, summary)) {
  -webkit-app-region: no-drag;
  app-region: no-drag;
}
</style>
