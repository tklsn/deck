<script setup lang="ts">
import { KeyRound, Layers, Monitor, Moon, Plus, Sun } from "@lucide/vue";
import { useColorMode } from "@vueuse/core";
import { computed } from "vue";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenuButton } from "@/components/ui/sidebar";
import { useSidebar } from "@/components/ui/sidebar/utils";
import { t } from "@/lib/i18n";
import { isDesktopMac } from "@/lib/window";

defineProps<{ count?: number }>();
const mode = useColorMode({ emitAuto: true });
const { setOpenMobile } = useSidebar();
const themes = ["auto", "light", "dark"] as const;
const themeIcon = computed(() => ({ light: Sun, dark: Moon, auto: Monitor })[mode.value as (typeof themes)[number]] ?? Monitor);
const themeName = computed(() => t(mode.value === "light" ? "light" : mode.value === "dark" ? "dark" : "system"));

function nextTheme() {
  mode.value = themes[(themes.indexOf(mode.value as (typeof themes)[number]) + 1) % themes.length]!;
}
function closeAfterNavigation(event: MouseEvent) {
  if (event.target instanceof Element && event.target.closest("a")) setOpenMobile(false);
}
</script>

<template>
  <Sidebar variant="inset" class="p-0">
    <SidebarHeader class="px-2 pt-3 pb-0" :class="isDesktopMac && 'pt-10 [-webkit-app-region:drag] [&_a]:[-webkit-app-region:no-drag]'" @click="closeAfterNavigation">
      <slot name="brand">
        <RouterLink to="/" class="flex items-center gap-2 px-2 pt-1">
          <span class="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground"><Layers class="size-4" /></span>
          <span class="grid leading-tight">
            <span class="text-sm font-bold">D.E.C.K</span>
            <span class="text-[11px] text-muted-foreground">{{ t('poweredBy') }}</span>
          </span>
        </RouterLink>
      </slot>
    </SidebarHeader>
    <SidebarContent class="gap-1 pt-8 px-2" @click="closeAfterNavigation">
      <slot>
        <SidebarMenuButton as-child :is-active="$route.path === '/'" class="h-9 gap-2.5 rounded-lg px-3 text-[13px]">
          <RouterLink to="/">
            <Layers /><span class="flex-1">{{ t('projects') }}</span><span class="text-xs text-muted-foreground">{{ count }}</span>
          </RouterLink>
        </SidebarMenuButton>
        <SidebarMenuButton as-child :is-active="$route.path === '/project/create'" class="h-9 gap-2.5 rounded-lg px-3 text-[13px]">
          <RouterLink to="/project/create" aria-keyshortcuts="Control+N">
            <Plus /><span class="flex-1">{{ t('newIdea') }}</span><span class="text-[11px] text-muted-foreground">Ctrl N</span>
          </RouterLink>
        </SidebarMenuButton>
      </slot>
    </SidebarContent>
    <SidebarFooter class="gap-1 px-0">
      <slot name="footer">
      <div class="px-2">
          <SidebarMenuButton as-child :is-active="$route.path === '/settings'" class="h-9 gap-2.5 rounded-lg px-3 text-[13px]">
          <RouterLink to="/settings" @click="setOpenMobile(false)">
            <KeyRound /><span>{{ t('providers') }}</span>
          </RouterLink>
        </SidebarMenuButton>
        <SidebarMenuButton class="h-9 gap-2.5 rounded-lg px-3 text-[13px]" :title="`${t('theme')}: ${themeName}`" :aria-label="`${t('theme')}: ${themeName}`" @click="nextTheme">
          <component :is="themeIcon" /><span>{{ t('theme') }}</span>
        </SidebarMenuButton>
      </div>
      </slot>
    </SidebarFooter>
  </Sidebar>
</template>
