import type { Requirement } from "../../domain/Requirement/Requirement";
import type { RequirementsRepositoryPort } from "../../ports/Project/RequirementsRepositoryPort";
import type { UseCase } from "../_shared/Common";

export class GetRequirementsByProjectId implements UseCase<string, Requirement[]> {
  private repo: RequirementsRepositoryPort

  constructor(repo: RequirementsRepositoryPort) {
    this.repo = repo;
  }

  async execute(projectId: string): Promise<Requirement[]> {
    return this.repo.listByProjectId(projectId);
  }
}
