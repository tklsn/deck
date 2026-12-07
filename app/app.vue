<script setup lang="ts">
import { appName } from "@/lib/featureFlags";

useHead({ title: appName });
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
