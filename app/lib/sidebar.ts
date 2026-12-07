import { useStorage } from "@vueuse/core";
import { computed } from "vue";

const open = useStorage("sidebar_state", true);

export function useSidebar() {
  return {
    open,
    state: computed(() => (open.value ? "expanded" : "collapsed")),
    toggleSidebar: () => {
      open.value = !open.value;
    },
  };
}

// Ctrl/Cmd+B em qualquer tela, registrado uma única vez.
if (typeof window !== "undefined" && !(window as { __sidebarKey?: boolean }).__sidebarKey) {
  (window as { __sidebarKey?: boolean }).__sidebarKey = true;
  window.addEventListener("keydown", (event) => {
    if (event.key === "b" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      open.value = !open.value;
    }
  });
}
