<script setup lang="ts">
import { useEventListener } from "@vueuse/core";
import { useRouter } from "vue-router";
import SplashScreen from "@/components/SplashScreen.vue";
import { appName } from "@/lib/featureFlags";

import { locale } from "@/lib/i18n";

const router = useRouter();
useEventListener("keydown", (event: KeyboardEvent) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "n" && !event.repeat) {
    event.preventDefault();
    void router.push("/project/create");
  }
});

useHead({ title: appName, htmlAttrs: { lang: locale } });
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <SplashScreen />
</template>
