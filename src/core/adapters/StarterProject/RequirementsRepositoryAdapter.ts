import {
  starterProjectDB,
  type RequirementRecord,
  type TraceLinkRecord,
} from "../../database/StarterProjectDB";
import type { Requirement } from "../../domain/Requirement/Requirement";
import type { TraceLink } from "../../domain/Requirement/TraceLink";
import type { RequirementsRepositoryPort } from "../../ports/Project/RequirementsRepositoryPort";

export class RequirementsRepositoryAdapter implements RequirementsRepositoryPort {
  private db: typeof starterProjectDB;

  constructor() {
    this.db = starterProjectDB;
  }

  async save(requirement: Requirement): Promise<Requirement> {
    const id = requirement.id ?? crypto.randomUUID();
    const now = new Date();
    const record: RequirementRecord = {
      ...requirement,
      id,
      version: requirement.version ?? 1,
      createdAt: requirement.createdAt ?? now,
      updatedAt: now,
    };
    await this.db.requirements.add(record);
    return record;
  }

  async update(requirement: Requirement): Promise<Requirement> {
    const current = await this.db.requirements.get(requirement.id!);
    const record: RequirementRecord = {
      ...requirement,
      version: (current?.version ?? requirement.version ?? 1) + 1,
      updatedAt: new Date(),
    } as RequirementRecord;
    await this.db.requirements.put(record);
    return record;
  }

  async delete(id: string): Promise<void> {
    await this.deleteLinksReferencing("requirement", id);
    await this.db.requirements.delete(id);
  }

  async findById(id: string): Promise<Requirement | null> {
    return (await this.db.requirements.get(id)) ?? null;
  }

  async listByProjectId(projectId: string): Promise<Requirement[]> {
    const items = await this.db.requirements
      .where("projectId")
      .equals(projectId)
      .toArray();
    return items.sort((a, b) => compareRequirementCodes(a.code, b.code));
  }

  async findByCode(projectId: string, code: string): Promise<Requirement | null> {
    return (
      (await this.db.requirements
        .where("[projectId+code]")
        .equals([projectId, code])
        .first()) ?? null
    );
  }

  async nextCode(projectId: string, prefix: string): Promise<string> {
    const items = await this.db.requirements
      .where("projectId")
      .equals(projectId)
      .toArray();
    let max = 0;
    for (const item of items) {
      if (!item.code.startsWith(`${prefix}-`)) continue;
      const n = Number.parseInt(item.code.slice(prefix.length + 1), 10);
      if (Number.isFinite(n) && n > max) max = n;
    }
    return `${prefix}-${max + 1}`;
  }

  async bulkUpsertByCode(
    projectId: string,
    requirements: Requirement[],
  ): Promise<number> {
    const now = new Date();
    let written = 0;
    for (const requirement of requirements) {
      const existing = await this.findByCode(projectId, requirement.code);
      const record: RequirementRecord = existing
        ? ({
            ...existing,
            ...requirement,
            id: existing.id,
            projectId,
            version: existing.version + 1,
            createdAt: existing.createdAt ?? now,
            updatedAt: now,
          } as RequirementRecord)
        : ({
            ...requirement,
            id: crypto.randomUUID(),
            projectId,
            version: 1,
            createdAt: now,
            updatedAt: now,
          } as RequirementRecord);
      await this.db.requirements.put(record);
      written++;
    }
    return written;
  }

  async saveLink(link: TraceLink): Promise<TraceLink> {
    const id = link.id ?? crypto.randomUUID();
    const record: TraceLinkRecord = {
      ...link,
      id,
      createdAt: link.createdAt ?? new Date(),
    };
    await this.db.traceLinks.add(record);
    return record;
  }

  async deleteLink(id: string): Promise<void> {
    await this.db.traceLinks.delete(id);
  }

  async listLinksByProjectId(projectId: string): Promise<TraceLink[]> {
    return this.db.traceLinks.where("projectId").equals(projectId).toArray();
  }

  async findLink(
    fromType: string,
    fromId: string,
    toType: string,
    toId: string,
    kind: string,
  ): Promise<TraceLink | null> {
    const candidates = await this.db.traceLinks
      .where("[fromType+fromId]")
      .equals([fromType, fromId])
      .toArray();
    return (
      candidates.find(
        (l) =>
          l.toType === toType && l.toId === toId && l.kind === kind,
      ) ?? null
    );
  }

  async deleteLinksReferencing(
    entityType: string,
    entityId: string,
  ): Promise<void> {
    const byFrom = this.db.traceLinks
      .where("[fromType+fromId]")
      .equals([entityType, entityId]);
    const byTo = this.db.traceLinks
      .where("[toType+toId]")
      .equals([entityType, entityId]);
    const [from, to] = await Promise.all([byFrom.toArray(), byTo.toArray()]);
    const ids = new Set([...from, ...to].map((l) => l.id));
    await this.db.traceLinks.bulkDelete([...ids]);
  }
}

export function compareRequirementCodes(a: string, b: string): number {
  const prefixA = a.replace(/[\d\s.-]+$/, "");
  const prefixB = b.replace(/[\d\s.-]+$/, "");
  const byPrefix = prefixA.localeCompare(prefixB);
  if (byPrefix !== 0) return byPrefix;
  const na = Number.parseInt(a.replace(/^\D+/, ""), 10);
  const nb = Number.parseInt(b.replace(/^\D+/, ""), 10);
  if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
  return a.localeCompare(b);
}
