import { ref } from "vue";
import { starterProjectDB as db } from "../database/StarterProjectDB";
import { collectApiKeys, collectBaseUrls } from "../services/provider_settings";
import { pipeline } from "@/lib/pipeline";

export const runningProjects = ref(new Set<string>());
const workers = new Map<string, Worker>();

export function startProjectGeneration(id: string) {
  if (runningProjects.value.has(id)) return;
  const worker = new Worker(new URL("../../workers/project-processor.worker.ts", import.meta.url), { type: "module" });
  runningProjects.value.add(id);
  workers.set(id, worker);
  const finish = () => {
    worker.terminate();
    workers.delete(id);
    runningProjects.value.delete(id);
  };
  worker.onmessage = (event) => {
    if (event.data.type === "error") console.error(event.data.message);
    finish();
  };
  worker.onerror = (error) => {
    console.error(error);
    finish();
  };
  worker.postMessage({ type: "handle", projectId: id, apiKeys: collectApiKeys(), baseUrls: collectBaseUrls() });
}

export async function stopProjectGeneration(id: string) {
  const worker = workers.get(id);
  if (!worker) return;
  worker.terminate();
  workers.delete(id);

  const { starterProjectStatuses, starterProjectEpics, starterProjectEpicStatuses } = db;
  try {
    await db.transaction("rw", [starterProjectStatuses, starterProjectEpics, starterProjectEpicStatuses], async () => {
      await starterProjectStatuses
        .where("projectId")
        .equals(id)
        .modify((status) => {
          for (const { key } of pipeline) {
            if (status[key] === "DOING") status[key] = "PENDING";
          }
        });
      const epics = await starterProjectEpics.where("projectId").equals(id).primaryKeys();
      await starterProjectEpicStatuses
        .where("epicId")
        .anyOf(epics)
        .modify((status) => {
          if (status.bdd === "DOING") status.bdd = "PENDING";
          if (status.userStories === "DOING") status.userStories = "PENDING";
        });
    });
  } finally {
    runningProjects.value.delete(id);
  }
}
