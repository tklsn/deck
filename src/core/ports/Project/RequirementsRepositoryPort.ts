import type { Requirement } from "../../domain/Requirement/Requirement";
import type { TraceLink } from "../../domain/Requirement/TraceLink";

export interface RequirementsRepositoryPort {
  save(requirement: Requirement): Promise<Requirement>;
  update(requirement: Requirement): Promise<Requirement>;
  delete(id: string): Promise<void>;
  findById(id: string): Promise<Requirement | null>;
  listByProjectId(projectId: string): Promise<Requirement[]>;
  findByCode(projectId: string, code: string): Promise<Requirement | null>;
  nextCode(projectId: string, prefix: string): Promise<string>;
  bulkUpsertByCode(projectId: string, requirements: Requirement[]): Promise<number>;
  saveLink(link: TraceLink): Promise<TraceLink>;
  deleteLink(id: string): Promise<void>;
  listLinksByProjectId(projectId: string): Promise<TraceLink[]>;
  findLink(
    fromType: string,
    fromId: string,
    toType: string,
    toId: string,
    kind: string,
  ): Promise<TraceLink | null>;
  deleteLinksReferencing(entityType: string, entityId: string): Promise<void>;
}
