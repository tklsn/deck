import type { TraceLink } from "../../domain/Requirement/TraceLink";
import type { RequirementsRepositoryPort } from "../../ports/Project/RequirementsRepositoryPort";
import type { UseCase } from "../_shared/Common";

export class CreateTraceLink implements UseCase<TraceLink, TraceLink> {
  private repo: RequirementsRepositoryPort

  constructor(repo: RequirementsRepositoryPort) {
    this.repo = repo;
  }

  async execute(link: TraceLink): Promise<TraceLink> {
    const existing = await this.repo.findLink(
      link.fromType,
      link.fromId,
      link.toType,
      link.toId,
      link.kind,
    );
    if (existing) return existing;
    return this.repo.saveLink(link);
  }
}
