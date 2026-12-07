import type { RequirementsRepositoryPort } from "../../ports/Project/RequirementsRepositoryPort";
import type { UseCase } from "../_shared/Common";

export class DeleteTraceLink implements UseCase<{ id: string }, void> {
  private repo: RequirementsRepositoryPort

  constructor(repo: RequirementsRepositoryPort) {
    this.repo = repo;
  }

  async execute({ id }: { id: string }): Promise<void> {
    await this.repo.deleteLink(id);
  }
}
