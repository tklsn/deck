<script setup lang="ts">
import { ArrowUp, TableOfContents } from "@lucide/vue";
import { nextTick, onBeforeUnmount, ref, watch } from "vue";
import TocList from "#fobos-components/TocList.vue";
import Button from "#fobos-components/Button.vue";
import DropdownMenu from "#fobos-components/DropdownMenu.vue";
import DropdownMenuContent from "#fobos-components/DropdownMenuContent.vue";
import DropdownMenuItem from "#fobos-components/DropdownMenuItem.vue";
import DropdownMenuTrigger from "#fobos-components/DropdownMenuTrigger.vue";
import { t } from "@/lib/i18n";
import { activeIndex } from "@/lib/toc";

const props = withDefaults(defineProps<{ root?: HTMLElement; selector?: string }>(), {
  selector: "h3, h4, [data-toc]",
});
const emit = defineEmits<{ select: [element: HTMLElement] }>();

const items = ref<{ id: string; label: string; level: number }[]>([]);
const active = ref<string>();
const list = ref<HTMLElement>();
// Depois de um clique a marca fica presa até a pessoa rolar por conta própria.
let locked = false;

const scroller = () => props.root?.closest<HTMLElement>("[data-scroll]");
const behavior = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

function spy() {
  const area = scroller();
  if (locked || !area || !items.value.length) return;
  const start = area.getBoundingClientRect().top;
  const tops = items.value.map(({ id }) => (document.getElementById(id)?.getBoundingClientRect().top ?? 0) - start);
  const atEnd = area.scrollTop > 0 && area.scrollTop + area.clientHeight >= area.scrollHeight - 2;
  active.value = items.value[activeIndex(tops, atEnd)]?.id;
}

function collect() {
  items.value = Array.from(props.root?.querySelectorAll<HTMLElement>(props.selector) ?? [])
    .map((element, index) => {
      element.id = `document-heading-${index + 1}`;
      const label = (element.getAttribute("data-toc") || element.textContent || "").trim();
      return { id: element.id, label, level: Number(element.dataset.level) || (element.tagName === "H3" ? 1 : 2) };
    })
    .filter(({ label }) => label);
  if (!items.value.some(({ id }) => id === active.value)) locked = false;
  spy();
}

async function pick(id: string) {
  const element = document.getElementById(id);
  if (!element) return;
  locked = true;
  active.value = id;
  emit("select", element);
  await nextTick();
  requestAnimationFrame(() => element.scrollIntoView({ behavior: behavior(), block: "start" }));
}

function pickLink(event: MouseEvent) {
  const href = (event.target as HTMLElement).closest("a")?.getAttribute("href");
  if (href) void pick(href.slice(1));
}

function toTop() {
  locked = false;
  scroller()?.scrollTo({ top: 0, behavior: behavior() });
}

// Mantém o item ativo à vista quando a lista é mais alta que a janela (sem mexer na rolagem do documento).
watch(active, async () => {
  await nextTick();
  const box = list.value;
  const link = box?.querySelector<HTMLElement>("[aria-current]");
  if (!box || !link) return;
  const top = link.getBoundingClientRect().top - box.getBoundingClientRect().top;
  if (top < 0 || top + link.offsetHeight > box.clientHeight) box.scrollTop += top - box.clientHeight / 2;
});

const release = () => {
  locked = false;
};
const releaseOn = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
document.addEventListener("scroll", spy, true);
releaseOn.forEach((name) => document.addEventListener(name, release, true));
const observer = new MutationObserver(collect);
watch(
  () => props.root,
  async (root) => {
    observer.disconnect();
    if (!root) return;
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    await nextTick();
    collect();
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  observer.disconnect();
  document.removeEventListener("scroll", spy, true);
  releaseOn.forEach((name) => document.removeEventListener(name, release, true));
});
</script>

<template>
  <aside
    v-if="items.length"
    class="sticky top-0 -mr-9 hidden max-h-[calc(100svh-8rem)] w-[200px] shrink-0 flex-col text-[13px] xl:flex"
  >
    <div ref="list" class="min-h-0 overflow-y-auto [scrollbar-width:thin]" @click="pickLink">
      <TocList :items="items" :active="active" class="deck-fobos-muted text-[13px] [&_a]:truncate" />
    </div>
    <div class="mt-3 flex items-center justify-between gap-2 border-t pt-2 text-xs text-muted-foreground">
      <span>{{
        t("tocPosition", { current: items.findIndex(({ id }) => id === active) + 1, total: items.length })
      }}</span>
      <button type="button" class="flex items-center gap-1 hover:text-foreground" @click="toTop">
        <ArrowUp class="size-3.5" />{{ t("backToTop") }}
      </button>
    </div>
  </aside>
  <Teleport v-if="items.length" defer to="#deck-toc">
    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <Button variant="ghost" size="iconSm" class="[&_svg]:size-4 xl:hidden" :aria-label="t('toc')" :title="t('toc')"
          ><TableOfContents
        /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" class="max-h-[70svh] w-72">
        <DropdownMenuItem
          v-for="item in items"
          :key="item.id"
          :class="[item.level > 1 && 'pl-6', item.id === active && 'font-bold text-primary']"
          @select="pick(item.id)"
        >
          <span class="truncate">{{ item.label }}</span>
        </DropdownMenuItem>
        <DropdownMenuItem class="rounded-none border-t text-muted-foreground" @select="toTop"
          ><ArrowUp />{{ t("backToTop") }}</DropdownMenuItem
        >
      </DropdownMenuContent>
    </DropdownMenu>
  </Teleport>
</template>
