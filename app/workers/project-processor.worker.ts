import { loadApiKeys, loadBaseUrls } from "../core/services/provider_settings";
import { generateProject } from "../core/services/generation";

// Um worker por geração: o sinal vale para ela, mesmo que o cancelamento chegue antes de começar.
const controller = new AbortController();

self.onmessage = async (event: MessageEvent) => {
  if (event.data.type === "cancel") {
    controller.abort();
    return;
  }
  const { projectId, apiKeys, baseUrls, settings, target } = event.data;
  loadApiKeys(apiKeys);
  loadBaseUrls(baseUrls);

  try {
    await generateProject(projectId, undefined, { settings, target, signal: controller.signal });
    self.postMessage({ type: "done" });
  } catch (error) {
    self.postMessage({ type: "error", message: String(error) });
  } finally {
    self.close();
  }
};
