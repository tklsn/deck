<script setup lang="ts">
const route = useRoute();
await navigateTo(`/project/${route.params.id}/expandedPrompt`, { replace: true });
</script>

<template><div /></template>
