<script setup lang="ts">
import { Download, KeyRound, Layers, Monitor, Moon, Plus, Sun } from "@lucide/vue";
import { useColorMode } from "@vueuse/core";
import { computed, onMounted, ref } from "vue";
import SideBarBase from "#fobos-components/SideBarBase.vue";
import SideBarButton from "#fobos-components/SideBarButton.vue";
import { useSidebar } from "@/lib/sidebar";
import { t } from "@/lib/i18n";
import { isDesktopMac } from "@/lib/window";

defineProps<{ count?: number }>();
const { open } = useSidebar();
const mode = useColorMode({ emitAuto: true });
const themes = ["auto", "light", "dark"] as const;
const themeIcon = computed(
  () => ({ light: Sun, dark: Moon, auto: Monitor })[mode.value as (typeof themes)[number]] ?? Monitor,
);
const themeName = computed(() => t(mode.value === "light" ? "light" : mode.value === "dark" ? "dark" : "system"));

const updateVersion = ref<string | null>(null);
onMounted(async () => {
  updateVersion.value = (await window.electronUpdate?.manualVersion()) ?? null;
});

function nextTheme() {
  mode.value = themes[(themes.indexOf(mode.value as (typeof themes)[number]) + 1) % themes.length]!;
}
</script>

<template>
  <!-- Largura 256px, sem margem interna: a barra fica encostada na borda da janela. -->
  <SideBarBase v-show="open" variant="flat" class="deck-fobos-muted bg-sidebar p-0 [&>div]:gap-0 [&>div]:p-0">
    <div class="flex h-full flex-col">
      <header
        :class="[
          'px-2 pb-0',
          isDesktopMac ? 'pt-10 [-webkit-app-region:drag] [&_a]:[-webkit-app-region:no-drag]' : 'pt-3',
        ]"
      >
        <slot name="brand">
          <RouterLink to="/" class="flex items-center gap-2 px-2 pt-1">
            <img src="/logo.svg" alt="" class="size-8" />
            <span class="grid leading-tight">
              <span class="text-sm font-bold">D.E.C.K</span>
              <span class="text-[11px] text-muted-foreground">{{ t("poweredBy") }}</span>
            </span>
          </RouterLink>
        </slot>
      </header>
      <div class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 pt-8">
        <slot>
          <SideBarButton
            as-child
            :variant="$route.path === '/' ? 'active' : 'inactive'"
            class="h-9 gap-2.5 rounded-lg px-3 text-[13px] [&_svg]:size-4"
          >
            <RouterLink to="/">
              <Layers /><span class="flex-1">{{ t("projects") }}</span
              ><span class="text-xs text-muted-foreground">{{ count }}</span>
            </RouterLink>
          </SideBarButton>
          <SideBarButton
            as-child
            :variant="$route.path === '/project/create' ? 'active' : 'inactive'"
            class="h-9 gap-2.5 rounded-lg px-3 text-[13px] [&_svg]:size-4"
          >
            <RouterLink to="/project/create" aria-keyshortcuts="Control+N">
              <Plus /><span class="flex-1">{{ t("newIdea") }}</span
              ><span class="text-[11px] text-muted-foreground">Ctrl N</span>
            </RouterLink>
          </SideBarButton>
        </slot>
      </div>
      <div class="flex flex-col gap-1 pb-4">
        <div v-if="updateVersion" class="px-2">
          <SideBarButton as-child class="h-9 gap-2.5 rounded-lg px-3 text-[13px] [&_svg]:size-4">
            <a :href="`https://github.com/tklsn/deck/releases/tag/v${updateVersion}`" target="_blank" rel="noreferrer">
              <Download /><span>{{ t("downloadUpdate") }} {{ updateVersion }}</span>
            </a>
          </SideBarButton>
        </div>
        <slot name="footer">
          <div class="px-2">
            <SideBarButton
              as-child
              :variant="$route.path === '/settings' ? 'active' : 'inactive'"
              class="h-9 gap-2.5 rounded-lg px-3 text-[13px] [&_svg]:size-4"
            >
              <RouterLink to="/settings"> <KeyRound /><span>{{ t("providers") }}</span> </RouterLink>
            </SideBarButton>
            <SideBarButton
              class="h-9 gap-2.5 rounded-lg px-3 text-[13px] [&_svg]:size-4"
              :title="`${t('theme')}: ${themeName}`"
              :aria-label="`${t('theme')}: ${themeName}`"
              @click="nextTheme"
            >
              <component :is="themeIcon" /><span>{{ t("theme") }}</span>
            </SideBarButton>
          </div>
        </slot>
      </div>
    </div>
  </SideBarBase>
</template>
