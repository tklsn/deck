import type { Requirement } from "../../domain/Requirement/Requirement";
import type { RequirementsRepositoryPort } from "../../ports/Project/RequirementsRepositoryPort";
import type { UseCase } from "../_shared/Common";

export class UpdateRequirement
  implements UseCase<Requirement, Requirement>
{
  private repo: RequirementsRepositoryPort

  constructor(repo: RequirementsRepositoryPort) {
    this.repo = repo;
  }

  async execute(requirement: Requirement): Promise<Requirement> {
    const current = await this.repo.findById(requirement.id!);
    if (!current) throw new Error(`Requirement ${requirement.id} not found`);
    if (requirement.code !== current.code) {
      const duplicate = await this.repo.findByCode(requirement.projectId, requirement.code);
      if (duplicate) throw new Error(`Código ${requirement.code} já existe neste projeto`);
    }
    return this.repo.update(requirement);
  }
}
