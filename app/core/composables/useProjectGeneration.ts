import { ref } from "vue";
import { isProviderId } from "../adapters/LLMsManagement/providers";
import { starterProjectDB as db } from "../database/StarterProjectDB";
import type { GenerationTarget } from "../domain/GenerationTarget";
import { collectApiKeys, collectBaseUrls, getGenerationSettings } from "../services/provider_settings";
import { pipeline } from "@/lib/pipeline";

export type { GenerationTarget };

/** Quanto esperar o worker salvar depois do cancelamento antes de encerrá-lo à força. */
const STOP_TIMEOUT_MS = 5_000;

interface Run {
  worker: Worker;
  /** O pedido de geração já foi enviado ao worker. */
  posted: boolean;
  /** Resolve quando o worker termina (ou falha). */
  finished: Promise<void>;
  settle: () => void;
  stopping?: Promise<void>;
}

export const runningProjects = ref(new Set<string>());
const runs = new Map<string, Run>();

function release(id: string) {
  runs.delete(id);
  runningProjects.value.delete(id);
}

export function startProjectGeneration(id: string, target?: GenerationTarget): void {
  if (runningProjects.value.has(id)) return;
  const worker = new Worker(new URL("../../workers/project-processor.worker.ts", import.meta.url), { type: "module" });
  const { promise: finished, resolve: settle } = Promise.withResolvers<void>();
  const run: Run = { worker, posted: false, finished, settle };
  runningProjects.value.add(id);
  runs.set(id, run);

  const end = () => {
    worker.terminate();
    settle();
    // Parando, quem libera o projeto é o `stop`, depois de arrumar o banco.
    if (!run.stopping) release(id);
  };
  worker.onmessage = (event) => {
    if (event.data.type === "error") console.error(event.data.message);
    end();
  };
  worker.onerror = (error) => {
    console.error(error);
    end();
  };
  post(id, run, target).catch((error) => {
    console.error(error);
    end();
  });
}

/** O worker não tem localStorage: provedor, chaves e preferências vão daqui. */
async function post(id: string, run: Run, target?: GenerationTarget) {
  const project = await db.starterProjects.get(id);
  if (run.stopping) return;
  const provider = isProviderId(project?.provider) ? project.provider : "ollama";
  run.worker.postMessage({
    type: "generate",
    projectId: id,
    target: target && { kind: target.kind, epicId: target.epicId }, // um proxy do Vue não é clonável
    settings: getGenerationSettings(provider),
    apiKeys: collectApiKeys(),
    baseUrls: collectBaseUrls(),
  });
  run.posted = true;
}

/** Ao resolver, o worker não grava mais nada. */
export function stopProjectGeneration(id: string): Promise<void> {
  const run = runs.get(id);
  if (!run) return Promise.resolve();
  return (run.stopping ??= stop(id, run));
}

async function stop(id: string, run: Run) {
  try {
    if (run.posted) {
      run.worker.postMessage({ type: "cancel" });
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([run.finished, new Promise((resolve) => (timer = setTimeout(resolve, STOP_TIMEOUT_MS)))]);
      clearTimeout(timer);
    }
    run.worker.terminate();
    // Só faz diferença se o worker foi encerrado à força.
    await releaseDoing(id);
  } finally {
    release(id);
  }
}

async function releaseDoing(id: string) {
  const { starterProjectStatuses, starterProjectEpics, starterProjectEpicStatuses } = db;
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
}
