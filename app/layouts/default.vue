<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import AppSidebar from "@/components/AppSidebar.vue";
import ShellHeader from "@/components/ShellHeader.vue";
import { useLiveQuery } from "@/core/composables/useLiveQuery";
import { starterProjectDB } from "@/core/database/StarterProjectDB";
import { t } from "@/lib/i18n";
import { appName } from "@/lib/featureFlags";
import { useSidebar } from "@/lib/sidebar";

const route = useRoute();
const { open } = useSidebar();
const count = useLiveQuery(() => starterProjectDB.starterProjects.where("userId").equals("local").count(), undefined);
const title = computed(() => {
  if (route.path === "/settings") return t("providers");
  if (route.path === "/project/create") return t("newIdea");
  if (route.path === "/") return t(count.value === 0 ? "home" : "projects");
  return appName;
});
</script>

<template>
  <div class="flex h-svh w-full overflow-hidden bg-sidebar">
    <AppSidebar :count="count" />
    <main
      :class="[
        'relative m-2 flex min-w-0 flex-1 flex-col overflow-hidden rounded-[12px] border bg-background shadow-sm',
        open ? 'ml-0' : 'ml-2',
      ]"
    >
      <ShellHeader :title="title" />
      <div class="flex min-h-0 flex-1 flex-col overflow-y-auto"><slot /></div>
    </main>
  </div>
</template>
