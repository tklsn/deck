import type { Requirement } from "../../domain/Requirement/Requirement";
import type { RequirementsRepositoryPort } from "../../ports/Project/RequirementsRepositoryPort";
import type { UseCase } from "../_shared/Common";

export class CreateRequirement
  implements UseCase<Omit<Requirement, "id" | "version">, Requirement>
{
  private repo: RequirementsRepositoryPort

  constructor(repo: RequirementsRepositoryPort) {
    this.repo = repo;
  }

  async execute(requirement: Omit<Requirement, "id" | "version">): Promise<Requirement> {
    const duplicate = await this.repo.findByCode(requirement.projectId, requirement.code);
    if (duplicate) throw new Error(`Código ${requirement.code} já existe neste projeto`);
    return this.repo.save({ ...requirement, version: 1 });
  }
}
