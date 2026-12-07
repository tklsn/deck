<script setup lang="ts">
import { appName } from "@/lib/featureFlags";

import { locale } from "@/lib/i18n";

useHead({ title: appName, htmlAttrs: { lang: locale } });
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
