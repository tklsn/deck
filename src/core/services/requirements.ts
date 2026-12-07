import { RequirementsRepositoryAdapter } from "../adapters/StarterProject/RequirementsRepositoryAdapter";
import { ProjectRepositoryAdapter } from "../adapters/StarterProject/RepositoryAdapter";
import type { Requirement } from "../domain/Requirement/Requirement";
import type { TraceLink } from "../domain/Requirement/TraceLink";
import { AutoLinkRequirements } from "../usecases/Requirements/AutoLinkRequirements";
import { CreateRequirement } from "../usecases/_Requirements/CreateRequirement";
import { CreateTraceLink } from "../usecases/_Requirements/CreateTraceLink";
import { DeleteRequirement } from "../usecases/_Requirements/DeleteRequirement";
import { DeleteTraceLink } from "../usecases/_Requirements/DeleteTraceLink";
import { GetRequirementById } from "../usecases/_Requirements/GetRequirementById";
import { GetRequirementsByProjectId } from "../usecases/_Requirements/GetRequirementsByProjectId";
import { UpdateRequirement } from "../usecases/_Requirements/UpdateRequirement";
import { ExtractRequirementsFromDocument } from "../usecases/Requirements/ExtractRequirements";
import type { RequirementsRepositoryPort } from "../ports/Project/RequirementsRepositoryPort";

export interface RequirementCoverage {
  requirementId: string;
  epicIds: string[];
  storyIds: string[];
  covered: boolean;
}

export class RequirementsService {
  private repo: RequirementsRepositoryPort;
  private projectRepository: ProjectRepositoryAdapter;

  constructor() {
    this.repo = new RequirementsRepositoryAdapter();
    this.projectRepository = new ProjectRepositoryAdapter();
  }

  listByProject(projectId: string): Promise<Requirement[]> {
    return new GetRequirementsByProjectId(this.repo).execute(projectId);
  }

  getById(id: string): Promise<Requirement> {
    return new GetRequirementById(this.repo).execute(id);
  }

  create(requirement: Omit<Requirement, "id" | "version">): Promise<Requirement> {
    return new CreateRequirement(this.repo).execute(requirement);
  }

  update(requirement: Requirement): Promise<Requirement> {
    return new UpdateRequirement(this.repo).execute(requirement);
  }

  remove(id: string): Promise<void> {
    return new DeleteRequirement(this.repo).execute({ id });
  }

  nextCode(projectId: string, prefix: string): Promise<string> {
    return this.repo.nextCode(projectId, prefix);
  }

  link(link: TraceLink): Promise<TraceLink> {
    return new CreateTraceLink(this.repo).execute(link);
  }

  unlink(id: string): Promise<void> {
    return new DeleteTraceLink(this.repo).execute({ id });
  }

  listLinks(projectId: string): Promise<TraceLink[]> {
    return this.repo.listLinksByProjectId(projectId);
  }

  /** Parse the generated requirement document into structured requirements. */
  async extractFromDocument(projectId: string): Promise<Requirement[]> {
    const project = await this.projectRepository.findById(projectId);
    if (!project) throw new Error(`Project ${projectId} not found`);
    return new ExtractRequirementsFromDocument(this.repo).execute({ project });
  }

  /** Detect RF/RNF codes referenced in stories/epics and create links. */
  autoLink(projectId: string): Promise<{ created: number }> {
    return new AutoLinkRequirements(this.repo).execute({ projectId });
  }

  async extractAndLink(projectId: string): Promise<{
    requirements: Requirement[];
    createdLinks: number;
  }> {
    const requirements = await this.extractFromDocument(projectId);
    const { created } = await this.autoLink(projectId);
    return { requirements, createdLinks: created };
  }

  async coverage(projectId: string): Promise<Record<string, RequirementCoverage>> {
    const [requirements, links] = await Promise.all([
      this.repo.listByProjectId(projectId),
      this.repo.listLinksByProjectId(projectId),
    ]);

    const out: Record<string, RequirementCoverage> = {};
    for (const requirement of requirements) {
      const incoming = links.filter(
        (l) => l.toType === "requirement" && l.toId === requirement.id,
      );
      out[requirement.id!] = {
        requirementId: requirement.id!,
        epicIds: [
          ...new Set(
            incoming.filter((l) => l.fromType === "epic").map((l) => l.fromId),
          ),
        ],
        storyIds: [
          ...new Set(
            incoming
              .filter((l) => l.fromType === "userStory")
              .map((l) => l.fromId),
          ),
        ],
        covered: incoming.length > 0,
      };
    }
    return out;
  }
}
