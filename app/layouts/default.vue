<script setup lang="ts">
import { useEventListener } from "@vueuse/core";
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import AppSidebar from "@/components/AppSidebar.vue";
import ShellHeader from "@/components/ShellHeader.vue";
import SidebarInset from "@/components/ui/sidebar/SidebarInset.vue";
import SidebarProvider from "@/components/ui/sidebar/SidebarProvider.vue";
import { useLiveQuery } from "@/core/composables/useLiveQuery";
import { starterProjectDB } from "@/core/database/StarterProjectDB";
import { t } from "@/lib/i18n";
import { appName } from "@/lib/featureFlags";

const route = useRoute();
const router = useRouter();
const count = useLiveQuery(() => starterProjectDB.starterProjects.where("userId").equals("local").count(), 0);
const title = computed(() => {
  if (route.path === "/settings") return t("providers");
  if (route.path === "/project/create") return t("newIdea");
  return route.path === "/" ? t("projects") : appName;
});

useEventListener("keydown", (event: KeyboardEvent) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "n" && !event.repeat) {
    event.preventDefault();
    void router.push("/project/create");
  }
});
</script>

<template>
  <SidebarProvider>
    <AppSidebar :count="count" />
    <SidebarInset class="m-2 min-w-0 overflow-hidden rounded-xl">
      <ShellHeader :title="title" global />
      <slot />
    </SidebarInset>
  </SidebarProvider>
</template>
