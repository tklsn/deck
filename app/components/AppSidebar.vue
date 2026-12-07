<script setup lang="ts">
import { Cpu, LayoutGrid, Plus } from "@lucide/vue";
import { useColorMode } from "@vueuse/core";
import logo from "@/assets/logo.svg";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenuButton } from "@/components/ui/sidebar";
import { useSidebar } from "@/components/ui/sidebar/utils";
import { appName } from "@/lib/featureFlags";
import { t } from "@/lib/i18n";

defineProps<{ count?: number }>();
const mode = useColorMode();
const { setOpenMobile } = useSidebar();

function closeAfterNavigation(event: MouseEvent) {
  if (event.target instanceof Element && event.target.closest("a")) setOpenMobile(false);
}
</script>

<template>
  <Sidebar variant="inset">
    <SidebarHeader @click="closeAfterNavigation">
      <slot name="brand">
        <RouterLink to="/" class="flex items-center gap-2 px-2 py-1">
          <img :src="logo" alt="" class="size-8" />
          <span class="font-semibold">{{ appName }}</span>
        </RouterLink>
      </slot>
    </SidebarHeader>
    <SidebarContent class="p-2" @click="closeAfterNavigation">
      <slot>
        <SidebarMenuButton as-child :is-active="$route.path === '/'">
          <RouterLink to="/">
            <LayoutGrid /><span class="flex-1">{{ t('projects') }}</span><span>{{ count }}</span>
          </RouterLink>
        </SidebarMenuButton>
        <SidebarMenuButton as-child :is-active="$route.path === '/project/create'">
          <RouterLink to="/project/create">
            <Plus /><span>{{ t('newIdea') }}</span>
          </RouterLink>
        </SidebarMenuButton>
      </slot>
    </SidebarContent>
    <SidebarFooter class="gap-2">
      <slot name="footer">
        <SidebarMenuButton as-child :is-active="$route.path === '/settings'">
          <RouterLink to="/settings" @click="setOpenMobile(false)">
            <Cpu /><span>{{ t('providers') }}</span>
          </RouterLink>
        </SidebarMenuButton>
        <label class="flex items-center justify-between gap-2 px-2 pb-2 text-sm">
          {{ t('theme') }}
          <select v-model="mode" class="rounded-md border bg-background px-2 py-1">
            <option value="auto">{{ t('system') }}</option>
            <option value="light">{{ t('light') }}</option>
            <option value="dark">{{ t('dark') }}</option>
          </select>
        </label>
      </slot>
    </SidebarFooter>
  </Sidebar>
</template>
