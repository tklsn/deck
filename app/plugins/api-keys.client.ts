import { loadApiKeysFromStorage } from "@/core/services/provider_settings";

export default defineNuxtPlugin(async () => {
  await loadApiKeysFromStorage();
});
