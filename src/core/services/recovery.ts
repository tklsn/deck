import {
  starterProjectDB,
  type StarterProjectEpicStatusRecord,
  type StarterProjectStatusRecord,
} from "../database/StarterProjectDB";
import type { AIStatus } from "../domain/AIStatus";

const PROJECT_STATUS_KEYS = [
  "expandedPrompt",
  "requirementDocument",
  "projectPlan",
  "projectScope",
  "projectArchitecture",
  "epics",
] as const;

const EPIC_STATUS_KEYS = ["bdd", "userStories"] as const;

/**
 * Web Workers do not survive an app reload/quit: any artifact stuck in DOING
 * belongs to a dead job. Mark those as FAILURE so the UI offers Retry /
 * Switch provider instead of spinning forever.
 */
async function flipDoingToFailure(
  projectId?: string,
): Promise<number> {
  let recovered = 0;
  const now = new Date();

  const statuses = projectId
    ? await starterProjectDB.starterProjectStatuses
        .where("projectId")
        .equals(projectId)
        .toArray()
    : await starterProjectDB.starterProjectStatuses.toArray();
  const statusPuts: StarterProjectStatusRecord[] = [];
  for (const status of statuses) {
    const interrupted = PROJECT_STATUS_KEYS.filter(
      (key) => status[key] === "DOING",
    );
    if (!interrupted.length) continue;
    const patch: Record<string, AIStatus> = {};
    for (const key of interrupted) {
      patch[key] = "FAILURE";
      recovered++;
    }
    statusPuts.push({ ...status, ...patch, updatedAt: now });
  }

  const epicStatuses = projectId
    ? await (async () => {
        const epicIds = (await starterProjectDB.starterProjectEpics
          .where("projectId")
          .equals(projectId)
          .toArray())
          .map((e) => e.id);
        if (!epicIds.length) return [] as StarterProjectEpicStatusRecord[];
        return starterProjectDB.starterProjectEpicStatuses
          .where("epicId")
          .anyOf(epicIds)
          .toArray() as Promise<StarterProjectEpicStatusRecord[]>;
      })()
    : await starterProjectDB.starterProjectEpicStatuses.toArray();
  const epicPuts: StarterProjectEpicStatusRecord[] = [];
  for (const status of epicStatuses) {
    const interrupted = EPIC_STATUS_KEYS.filter(
      (key) => status[key] === "DOING",
    );
    if (!interrupted.length) continue;
    const patch: Record<string, AIStatus> = {};
    for (const key of interrupted) {
      patch[key] = "FAILURE";
      recovered++;
    }
    epicPuts.push({ ...status, ...patch, updatedAt: now });
  }

  if (statusPuts.length)
    await starterProjectDB.starterProjectStatuses.bulkPut(statusPuts);
  if (epicPuts.length)
    await starterProjectDB.starterProjectEpicStatuses.bulkPut(epicPuts);

  return recovered;
}

export function resetInterruptedJobs(): Promise<number> {
  return flipDoingToFailure();
}

export function resetInterruptedJobsForProject(
  projectId: string,
): Promise<number> {
  return flipDoingToFailure(projectId);
}
