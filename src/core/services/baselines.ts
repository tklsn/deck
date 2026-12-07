import { starterProjectDB, type BaselineRecord } from "../database/StarterProjectDB";
import type { Requirement } from "../domain/Requirement/Requirement";

export interface BaselineChangedRequirement {
  code: string;
  before: Requirement;
  after: Requirement;
  fields: string[];
}

export interface BaselineDiff {
  added: Requirement[];
  removed: Requirement[];
  changed: BaselineChangedRequirement[];
  unchanged: number;
}

const COMPARED_FIELDS: Array<keyof Requirement> = [
  "description",
  "title",
  "priority",
  "status",
  "category",
  "rationale",
];

/**
 * Baselines freeze the requirement set (content + counts) so future
 * revisions can be compared against an approved state.
 */
export class BaselineService {
  async create(projectId: string, name: string): Promise<BaselineRecord> {
    const requirements = await starterProjectDB.requirements
      .where("projectId")
      .equals(projectId)
      .toArray();
    if (!requirements.length) {
      throw new Error(
        "Nenhum requisito cadastrado — extraia ou crie requisitos antes de abrir um baseline.",
      );
    }

    const [epicCount, storyCount] = await Promise.all([
      starterProjectDB.starterProjectEpics
        .where("projectId")
        .equals(projectId)
        .count(),
      (async () => {
        const epicIds = (await starterProjectDB.starterProjectEpics
          .where("projectId")
          .equals(projectId)
          .toArray())
          .map((e) => e.id);
        return epicIds.length
          ? starterProjectDB.starterProjectUserStories
              .where("epicId")
              .anyOf(epicIds)
              .count()
          : 0;
      })(),
    ]);

    const record: BaselineRecord = {
      id: crypto.randomUUID(),
      projectId,
      name: name.trim() || `Baseline ${new Date().toLocaleDateString("pt-BR")}`,
      requirements: requirements.map((r) => ({ ...r })),
      epicCount,
      storyCount,
      createdAt: new Date(),
    };
    await starterProjectDB.baselines.add(record);
    return record;
  }

  list(projectId: string): Promise<BaselineRecord[]> {
    return starterProjectDB.baselines
      .where("projectId")
      .equals(projectId)
      .toArray()
      .then((items) =>
        items.sort(
          (a, b) =>
            (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0),
        ),
      );
  }

  remove(id: string): Promise<void> {
    return starterProjectDB.baselines.delete(id);
  }

  async diff(baselineId: string): Promise<BaselineDiff> {
    const baseline = await starterProjectDB.baselines.get(baselineId);
    if (!baseline) throw new Error(`Baseline ${baselineId} não encontrado`);

    const current = await starterProjectDB.requirements
      .where("projectId")
      .equals(baseline.projectId)
      .toArray();

    const beforeByCode = new Map(baseline.requirements.map((r) => [r.code, r]));
    const afterByCode = new Map(current.map((r) => [r.code, r]));

    const added = current.filter((r) => !beforeByCode.has(r.code));
    const removed = baseline.requirements.filter((r) => !afterByCode.has(r.code));

    const changed: BaselineChangedRequirement[] = [];
    let unchanged = 0;
    for (const after of current) {
      const before = beforeByCode.get(after.code);
      if (!before) continue;
      const fields = COMPARED_FIELDS.filter(
        (field) =>
          String(before[field] ?? "") !== String(after[field] ?? ""),
      );
      if (fields.length) {
        changed.push({ code: after.code, before, after, fields });
      } else {
        unchanged++;
      }
    }

    return { added, removed, changed, unchanged };
  }
}
