import type { Requirement } from "../../domain/Requirement/Requirement";
import type { TraceLink } from "../../domain/Requirement/TraceLink";
import type { RequirementsRepositoryPort } from "../../ports/Project/RequirementsRepositoryPort";

export class InMemoryRequirementsRepository
  implements RequirementsRepositoryPort
{
  requirements = new Map<string, Requirement>();
  links = new Map<string, TraceLink>();

  async save(requirement: Requirement): Promise<Requirement> {
    const record = { ...requirement, id: requirement.id ?? crypto.randomUUID() };
    this.requirements.set(record.id!, record);
    return record;
  }

  async update(requirement: Requirement): Promise<Requirement> {
    this.requirements.set(requirement.id!, { ...requirement });
    return requirement;
  }

  async delete(id: string): Promise<void> {
    this.requirements.delete(id);
  }

  async findById(id: string): Promise<Requirement | null> {
    return this.requirements.get(id) ?? null;
  }

  async listByProjectId(projectId: string): Promise<Requirement[]> {
    return [...this.requirements.values()]
      .filter((r) => r.projectId === projectId)
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  async findByCode(
    projectId: string,
    code: string,
  ): Promise<Requirement | null> {
    return (
      [...this.requirements.values()].find(
        (r) => r.projectId === projectId && r.code === code,
      ) ?? null
    );
  }

  async nextCode(projectId: string, prefix: string): Promise<string> {
    const items = await this.listByProjectId(projectId);
    let max = 0;
    for (const item of items) {
      if (!item.code.startsWith(`${prefix}-`)) continue;
      const n = Number.parseInt(item.code.slice(prefix.length + 1), 10);
      if (n > max) max = n;
    }
    return `${prefix}-${max + 1}`;
  }

  async bulkUpsertByCode(
    projectId: string,
    requirements: Requirement[],
  ): Promise<number> {
    let written = 0;
    for (const requirement of requirements) {
      const existing = await this.findByCode(projectId, requirement.code);
      await this.save({
        ...requirement,
        id: existing?.id ?? crypto.randomUUID(),
        version: existing ? existing.version + 1 : 1,
      });
      written++;
    }
    return written;
  }

  async saveLink(link: TraceLink): Promise<TraceLink> {
    const record = { ...link, id: link.id ?? crypto.randomUUID() };
    this.links.set(record.id!, record);
    return record;
  }

  async deleteLink(id: string): Promise<void> {
    this.links.delete(id);
  }

  async listLinksByProjectId(projectId: string): Promise<TraceLink[]> {
    return [...this.links.values()].filter((l) => l.projectId === projectId);
  }

  async findLink(
    fromType: string,
    fromId: string,
    toType: string,
    toId: string,
    kind: string,
  ): Promise<TraceLink | null> {
    return (
      [...this.links.values()].find(
        (l) =>
          l.fromType === fromType &&
          l.fromId === fromId &&
          l.toType === toType &&
          l.toId === toId &&
          l.kind === kind,
      ) ?? null
    );
  }

  async deleteLinksReferencing(
    entityType: string,
    entityId: string,
  ): Promise<void> {
    for (const [id, link] of this.links) {
      if (
        (link.fromType === entityType && link.fromId === entityId) ||
        (link.toType === entityType && link.toId === entityId)
      ) {
        this.links.delete(id);
      }
    }
  }
}
