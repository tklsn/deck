<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import AppSidebar from "@/components/AppSidebar.vue";
import ShellHeader from "@/components/ShellHeader.vue";
import SidebarInset from "@/components/ui/sidebar/SidebarInset.vue";
import SidebarProvider from "@/components/ui/sidebar/SidebarProvider.vue";
import { useLiveQuery } from "@/core/composables/useLiveQuery";
import { starterProjectDB } from "@/core/database/StarterProjectDB";
import { t } from "@/lib/i18n";
import { appName } from "@/lib/featureFlags";

const route = useRoute();
const count = useLiveQuery(() => starterProjectDB.starterProjects.where("userId").equals("local").count(), undefined);
const title = computed(() => {
  if (route.path === "/settings") return t("providers");
  if (route.path === "/project/create") return t("newIdea");
  if (route.path === "/") return t(count.value === 0 ? "home" : "projects");
  return appName;
});
</script>

<template>
  <SidebarProvider class="h-svh overflow-hidden">
    <AppSidebar :count="count" />
    <SidebarInset class="min-w-0 overflow-hidden border">
      <ShellHeader :title="title" />
      <div class="flex min-h-0 flex-1 flex-col overflow-y-auto"><slot /></div>
    </SidebarInset>
  </SidebarProvider>
</template>
