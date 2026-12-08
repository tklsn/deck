<script setup lang="ts">
import { Copy, Minus, Square, X } from "@lucide/vue";
import { onMounted, onUnmounted, ref } from "vue";
import { t } from "@/lib/i18n";

const controls = window.electronWindow!;
const maximized = ref(false);
let stop: (() => void) | undefined;
onMounted(async () => {
  stop = controls.onMaximized((value) => (maximized.value = value));
  maximized.value = await controls.isMaximized();
});
onUnmounted(() => stop?.());
const button =
  "grid h-8 w-10 place-items-center rounded-md text-muted-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring outline-none";
</script>

<template>
  <div class="flex shrink-0 items-center gap-0.5 border-l pl-2">
    <button
      type="button"
      :class="[button, 'hover:bg-accent hover:text-foreground']"
      :aria-label="t('minimize')"
      :title="t('minimize')"
      @click="controls.minimize()"
    >
      <Minus class="size-4" />
    </button>
    <button
      type="button"
      :class="[button, 'hover:bg-accent hover:text-foreground']"
      :aria-label="t(maximized ? 'restore' : 'maximize')"
      :title="t(maximized ? 'restore' : 'maximize')"
      @click="controls.toggleMaximize()"
    >
      <component :is="maximized ? Copy : Square" class="size-3.5" />
    </button>
    <button
      type="button"
      :class="[button, 'hover:bg-danger-solid hover:text-white']"
      :aria-label="t('closeWindow')"
      :title="t('closeWindow')"
      @click="controls.close()"
    >
      <X class="size-4" />
    </button>
  </div>
</template>
