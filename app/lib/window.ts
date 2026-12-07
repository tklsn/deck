/** macOS no Electron: os botões nativos ficam sobre o topo da lateral. */
export const isDesktopMac = typeof window !== "undefined" && window.electronMeta?.platform === "darwin";
/** Windows e Linux no Electron: o app desenha minimizar, maximizar e fechar. */
export const hasWindowControls = typeof window !== "undefined" && Boolean(window.electronWindow) && !isDesktopMac;
