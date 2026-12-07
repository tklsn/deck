import { starterProjectDB } from "../../database/StarterProjectDB";
import type { Requirement } from "../../domain/Requirement/Requirement";
import type { RequirementsRepositoryPort } from "../../ports/Project/RequirementsRepositoryPort";
import type { UseCase } from "../_shared/Common";

const CODE_RE = /\b((?:RF|RNF|RI|RA|RC|RQ)-\d+)\b/gi;

/**
 * Scans epics and user stories (title, description, acceptance criteria,
 * BDD and subtasks) for requirement codes (RF-1, RNF-2, ...) and creates
 * `implements` trace links story/epic -> requirement. Idempotent.
 */
export class AutoLinkRequirements implements UseCase<
  { projectId: string },
  { created: number }
> {
  private repo: RequirementsRepositoryPort

  constructor(repo: RequirementsRepositoryPort) {
    this.repo = repo;
  }

  async execute({
    projectId,
  }: {
    projectId: string;
  }): Promise<{ created: number }> {
    const requirements = await this.repo.listByProjectId(projectId);
    if (!requirements.length) return { created: 0 };

    const byCode = new Map<string, Requirement>();
    for (const req of requirements) byCode.set(req.code.toUpperCase(), req);

    const epics = await starterProjectDB.starterProjectEpics
      .where("projectId")
      .equals(projectId)
      .toArray();

    const userStories = epics.length
      ? await starterProjectDB.starterProjectUserStories
          .where("epicId")
          .anyOf(epics.map((e) => e.id))
          .toArray()
      : [];

    const allLinks = await this.repo.listLinksByProjectId(projectId);
    let created = 0;

    for (const story of userStories) {
      const haystack = [
        story.title,
        story.description,
        story.acceptanceCriteria,
        ...(story.subtasks ?? []),
      ].join("\n");
      for (const code of extractCodes(haystack)) {
        const req = byCode.get(code);
        if (!req) continue;
        const exists = allLinks.some(
          (l) =>
            l.fromType === "userStory" &&
            l.fromId === story.id &&
            l.toType === "requirement" &&
            l.toId === req.id &&
            l.kind === "implements",
        );
        if (!exists) {
          allLinks.push({
            projectId,
            fromType: "userStory",
            fromId: story.id,
            toType: "requirement",
            toId: req.id!,
            kind: "implements",
          });
          await this.repo.saveLink({
            projectId,
            fromType: "userStory",
            fromId: story.id,
            toType: "requirement",
            toId: req.id!,
            kind: "implements",
          });
          created++;
        }
      }
    }

    for (const epic of epics) {
      const epicStoryIds = new Set(
        userStories.filter((s) => s.epicId === epic.id).map((s) => s.id),
      );
      const covered = new Set(
        allLinks
          .filter(
            (l) => l.fromType === "userStory" && epicStoryIds.has(l.fromId),
          )
          .map((l) => l.toId),
      );
      if (!covered.size) continue;
      for (const reqId of covered) {
        const linkExists = allLinks.some(
          (l) =>
            l.fromType === "epic" &&
            l.fromId === epic.id &&
            l.toType === "requirement" &&
            l.toId === reqId &&
            l.kind === "implements",
        );
        if (!linkExists) {
          allLinks.push({
            projectId,
            fromType: "epic",
            fromId: epic.id,
            toType: "requirement",
            toId: reqId,
            kind: "implements",
          });
          await this.repo.saveLink({
            projectId,
            fromType: "epic",
            fromId: epic.id,
            toType: "requirement",
            toId: reqId,
            kind: "implements",
          });
          created++;
        }
      }
    }

    return { created };
  }
}

function extractCodes(text: string): string[] {
  const codes = new Set<string>();
  for (const match of text.matchAll(CODE_RE)) {
    codes.add(match[1]!.toUpperCase());
  }
  return [...codes];
}
