<script setup lang="ts">
import { useEventListener } from "@vueuse/core";
import { onMounted } from "vue";
import { useRouter } from "vue-router";
import SplashScreen from "@/components/SplashScreen.vue";
import { importProjectJson } from "@/core/services/generation";
import { appName } from "@/lib/featureFlags";

import { locale, t } from "@/lib/i18n";

const router = useRouter();
useEventListener("keydown", (event: KeyboardEvent) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "n" && !event.repeat) {
    event.preventDefault();
    void router.push("/project/create");
  }
});

const projectsError = useState("projectsError", () => "");
onMounted(() =>
  window.electronImport?.onProject(async (text) => {
    try {
      await router.push(`/project/${await importProjectJson(text)}`);
    } catch {
      projectsError.value = t("importError");
      await router.push("/");
    }
  }),
);

useHead({ title: appName, htmlAttrs: { lang: locale } });
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <SplashScreen />
</template>
