import { createApp } from "vue";
import App from "./App.vue";
import { router } from "./router";
import "./style.css";
import { appName } from "./lib/featureFlags";
import { resetInterruptedJobs } from "./core/services/recovery";

document.title = appName;

async function bootstrap() {
  // Workers do not survive reloads: free any artifact stuck in DOING before UI.
  await resetInterruptedJobs();

  const app = createApp(App);
  app.use(router);
  app.mount("#app");
}

void bootstrap();
