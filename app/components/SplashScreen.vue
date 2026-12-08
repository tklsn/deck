<script setup lang="ts">
import lottie from "lottie-web/build/player/lottie_light";
import { onBeforeUnmount, ref, watch } from "vue";

// Abertura do app: a animação da marca toca uma vez. Quem pede menos movimento não vê o splash.
const visible = ref(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
const box = ref<HTMLElement>();
const hide = () => {
  visible.value = false;
};
let animation: ReturnType<typeof lottie.loadAnimation> | undefined;
let timer = visible.value ? window.setTimeout(hide, 4000) : undefined; // se a animação não carregar, o app não fica preso

watch(box, (container) => {
  if (!container || animation) return;
  animation = lottie.loadAnimation({
    container,
    renderer: "svg",
    loop: false,
    autoplay: true,
    path: "/brand/deck-logo.json",
  });
  animation.addEventListener("complete", () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(hide, 250);
  });
});

onBeforeUnmount(() => {
  window.clearTimeout(timer);
  animation?.destroy();
});
</script>

<template>
  <Transition
    leave-active-class="transition-opacity duration-300"
    leave-to-class="opacity-0"
    @after-leave="animation?.destroy()"
  >
    <div
      v-if="visible"
      data-splash
      class="fixed inset-0 z-[100] grid place-items-center bg-background [-webkit-app-region:drag]"
      aria-hidden="true"
    >
      <div ref="box" class="size-40" />
    </div>
  </Transition>
</template>
