import type { Requirement } from "../../domain/Requirement/Requirement";
import type { RequirementsRepositoryPort } from "../../ports/Project/RequirementsRepositoryPort";
import type { UseCase } from "../_shared/Common";

export class GetRequirementById implements UseCase<string, Requirement> {
  private repo: RequirementsRepositoryPort

  constructor(repo: RequirementsRepositoryPort) {
    this.repo = repo;
  }

  async execute(id: string): Promise<Requirement> {
    const found = await this.repo.findById(id);
    if (!found) throw new Error(`Requirement ${id} not found`);
    return found;
  }
}
