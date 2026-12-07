import { StarterProjectArtifactEngineAdapter } from "../adapters/StarterProject/ArtifactEngineAdapter";
import { EpicsRepositoryAdapter } from "../adapters/StarterProject/EpicsRepositoryAdapter";
import { ProjectRepositoryAdapter } from "../adapters/StarterProject/RepositoryAdapter";
import { UserStoriesRepositoryAdapter } from "../adapters/StarterProject/UserStoriesRepositoryAdapter";
import { starterProjectDB } from "../database/StarterProjectDB";
import { isProviderId, type ProviderId } from "../adapters/LLMsManagement/providers";
import { runningProjects, startProjectGeneration, stopProjectGeneration } from "../composables/useProjectGeneration";
import { resetProjectGeneration } from "./generation";
import type { ArtifactResource } from "../domain/ArtifactResource";
import type { StarterProject } from "../domain/StarterProject/StarterProject";
import type { StarterProjectEpic } from "../domain/StarterProject/StarterProjectEpic";
import type { StarterProjectStatus } from "../domain/StarterProject/StarterProjectStatus";
import type { StarterProjectUserStory } from "../domain/StarterProject/StarterProjectUserStory";
import { CreateStarterProject } from "../usecases/Starter/CreateProject";
import { DeleteProjectById } from "../usecases/_Project/DeleteProjectById";
import { GetEpicsByProjectId } from "../usecases/_Project/GetEpicsByProjectId";
import { GetProjectById } from "../usecases/_Project/GetProjectById";
import { GetProjectEpicById } from "../usecases/_Project/GetProjectEpicById";
import { GetUSByEpicId } from "../usecases/_Project/GetUSByEpicId";
import { GetUSById } from "../usecases/_Project/GetUSById";
import { UpdateProjectById } from "../usecases/_Project/UpdateProjectById";

export class StarterProjectService {
  private projectRepository: ProjectRepositoryAdapter;
  private epicsRepository: EpicsRepositoryAdapter;
  private usRepository: UserStoriesRepositoryAdapter;

  private artifactEngine: StarterProjectArtifactEngineAdapter;

  private createProjectUseCase: CreateStarterProject;
  private getProjectByIdUseCase: GetProjectById<StarterProject, StarterProjectStatus>;
  private updateProjectByIdUseCase: UpdateProjectById<StarterProject, StarterProjectStatus>;
  private deleteProjectByIdUseCase: DeleteProjectById<StarterProject, StarterProjectStatus>;
  private getEpicsByProjectIdUseCase: GetEpicsByProjectId;
  private getProjectEpicByIdUseCase: GetProjectEpicById;
  private getUSByEpicIdUseCase: GetUSByEpicId;
  private getUSByIdUseCase: GetUSById;

  constructor() {
    this.projectRepository = new ProjectRepositoryAdapter();
    this.epicsRepository = new EpicsRepositoryAdapter();
    this.usRepository = new UserStoriesRepositoryAdapter();

    this.artifactEngine = new StarterProjectArtifactEngineAdapter();

    this.createProjectUseCase = new CreateStarterProject(this.projectRepository);
    this.getProjectByIdUseCase = new GetProjectById(this.projectRepository);
    this.updateProjectByIdUseCase = new UpdateProjectById(this.projectRepository);
    this.deleteProjectByIdUseCase = new DeleteProjectById(this.projectRepository);
    this.getEpicsByProjectIdUseCase = new GetEpicsByProjectId(this.epicsRepository);
    this.getProjectEpicByIdUseCase = new GetProjectEpicById(this.epicsRepository);
    this.getUSByEpicIdUseCase = new GetUSByEpicId(this.usRepository);
    this.getUSByIdUseCase = new GetUSById(this.usRepository);
  }

  async createProject(
    params: Pick<StarterProject, "prompt" | "title" | "lang" | "userId"> & {
      provider: string;
      model?: string;
    },
  ): Promise<StarterProject> {
    const provider = isProviderId(params.provider) ? params.provider : "ollama";
    const model = params.model;
    const project = await this.createProjectUseCase.execute({
      ...params,
      provider,
      model,
    });
    startProjectGeneration(project.id!);
    return project;
  }

  async listProjects(userId: string): Promise<StarterProject[]> {
    return this.projectRepository.listByUserId(userId);
  }

  async getProjectById(id: string): Promise<StarterProject> {
    return this.getProjectByIdUseCase.execute(id);
  }

  async updateProject(
    id: string,
    payload: Partial<StarterProject>,
  ): Promise<StarterProject> {
    const current = await this.getProjectByIdUseCase.execute(id);
    return this.updateProjectByIdUseCase.execute({
      id,
      payload: { ...current, ...payload },
    });
  }

  async deleteProject(id: string): Promise<void> {
    await stopProjectGeneration(id);
    await this.deleteProjectByIdUseCase.execute({ id });
  }

  async changeModel(id: string, provider: ProviderId, model: string, regenerate: boolean, resume = true): Promise<void> {
    if (runningProjects.value.has(id)) throw new Error("Generation in progress");
    await starterProjectDB.transaction("rw", starterProjectDB.tables, async () => {
      const updated = await starterProjectDB.starterProjects.update(id, { provider, model, updatedAt: new Date() });
      if (!updated) throw new Error("Project not found");
      if (regenerate) await resetProjectGeneration(id);
    });
    if (resume) startProjectGeneration(id);
  }

  async getProjectStatus(id: string): Promise<StarterProjectStatus> {
    return this.projectRepository.getStatus(id);
  }

  async getProjectArtifacts(id: string): Promise<ArtifactResource[]> {
    const project = await this._requireProject(id);
    return this.artifactEngine.getArtifactResource(project);
  }

  async getEpics(id: string): Promise<StarterProjectEpic[]> {
    return this.getEpicsByProjectIdUseCase.execute(id);
  }

  async getEpic(_id: string, epicId: string): Promise<StarterProjectEpic> {
    return this.getProjectEpicByIdUseCase.execute({ epicId });
  }

  async getEpicUserStories(
    _id: string,
    epicId: string,
  ): Promise<StarterProjectUserStory[]> {
    return this.getUSByEpicIdUseCase.execute({ epicId });
  }

  async getUserStory(
    _id: string,
    _epicId: string,
    usId: string,
  ): Promise<StarterProjectUserStory> {
    return this.getUSByIdUseCase.execute({ usId });
  }

  private async _requireProject(id: string): Promise<StarterProject> {
    const project = await this.projectRepository.findById(id);
    if (!project) throw new Error(`Project with id ${id} not found`);
    return project;
  }
}
