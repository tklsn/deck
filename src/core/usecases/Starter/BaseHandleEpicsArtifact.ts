import type { StarterProjectEpic } from "../../domain/StarterProject/StarterProjectEpic";
import type { StarterProjectEpicStatus } from "../../domain/StarterProject/StarterProjectEpicStatus";
import type { EpicsRepositoryPort } from "../../ports/Project/EpicsRepositoryPort";
import { appendProjectContext } from "../../services/context_retrieval";
import { GetProjectEpicById } from "../_Project/GetProjectEpicById";
import { UpdateProjectEpicStatus } from "../_Project/UpdateProjectEpicStatus";
import { contextFromKeys, readArtifactStatus } from "../_shared/Common";

export abstract class BaseHandleEpicsArtifact {
  protected getProjectEpic: GetProjectEpicById;
  protected updateProjectStatus: UpdateProjectEpicStatus;
  protected projectEpicRepository: EpicsRepositoryPort<
    StarterProjectEpic,
    StarterProjectEpicStatus
  >;

  constructor(
    projectEpicRepository: EpicsRepositoryPort<
      StarterProjectEpic,
      StarterProjectEpicStatus
    >,
  ) {
    this.projectEpicRepository = projectEpicRepository;
    this.getProjectEpic = new GetProjectEpicById(this.projectEpicRepository);
    this.updateProjectStatus = new UpdateProjectEpicStatus(
      this.projectEpicRepository,
    );
  }

  protected async _runEpicLoop(
    epics: StarterProjectEpic[],
    keyOnProject: string,
    keyOfInput: string | string[],
    processEpic: (epic: StarterProjectEpic, context: string) => Promise<void>,
  ): Promise<void> {
    const MAX_RETRIES = 2;

    for (const item of epics) {
      let epic = await this.getProjectEpic.execute({ epicId: item.id! });

      if (readArtifactStatus(epic.epicStatus, keyOnProject) === "SUCCESS")
        continue;

      for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        if (attempt > 0)
          await new Promise((r) => setTimeout(r, 1500 * attempt));

        try {
          await this.updateProjectStatus.execute({
            project: epic,
            keyOnProject,
            status: "DOING",
          });

          epic = await this.getProjectEpic.execute({ epicId: item.id! });

          const context = await appendProjectContext(
            epic.projectId,
            `${epic.name} ${contextFromKeys(epic, keyOfInput)}`.slice(0, 2000),
            contextFromKeys(epic, keyOfInput),
          );

          await processEpic(epic, context);

          await this.updateProjectStatus.execute({
            project: epic,
            keyOnProject,
            status: "SUCCESS",
          });

          break;
        } catch (error) {
          console.error(`[epic:${keyOnProject}] tentativa ${attempt + 1} falhou:`, error);
          if (attempt === MAX_RETRIES) {
            await this.updateProjectStatus.execute({
              project: epic,
              keyOnProject,
              status: "FAILURE",
            });
          }
        }
      }
    }
  }
}
