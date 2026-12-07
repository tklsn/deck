import type { RequirementsRepositoryPort } from "../../ports/Project/RequirementsRepositoryPort";
import type { UseCase } from "../_shared/Common";

export class DeleteRequirement implements UseCase<{ id: string }, void> {
  private repo: RequirementsRepositoryPort

  constructor(repo: RequirementsRepositoryPort) {
    this.repo = repo;
  }

  async execute({ id }: { id: string }): Promise<void> {
    await this.repo.delete(id);
  }
}
