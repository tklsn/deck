import { loadApiKeys, loadBaseUrls } from "../core/services/provider_settings";
import { generateProject } from "../core/services/generation";

self.onmessage = async (event: MessageEvent) => {
  const { projectId, apiKeys, baseUrls } = event.data;
  loadApiKeys(apiKeys);
  loadBaseUrls(baseUrls);

  try {
    await generateProject(projectId);
    self.postMessage({ type: "done" });
  } catch (error) {
    self.postMessage({ type: "error", message: String(error) });
  } finally {
    self.close();
  }
};
