import type { ArtifactResource } from "../../domain/ArtifactResource";
import type { StarterProject } from "../../domain/StarterProject/StarterProject";
import type { ArtifactEnginePort } from "../../ports/UtilsAndLLMs/ArtifactEnginePort";

export class StarterProjectArtifactEngineAdapter implements ArtifactEnginePort<StarterProject> {
  private _artifactsResources: (ArtifactResource & { statusKey: keyof StarterProject })[] = [
    {
      title: "Contexto Aprimorado",
      description:
        "Expandimos o contexto da sua ideia de forma a tornar mais objetiva a jornada no ciclo de desenvolvimento de software.",
      endpoint: "/context-enhanced",
      statusKey: "expandedPrompt",
    },
    {
      title: "Documento de Requisitos",
      description:
        "Utilizamos o contexto aprimorado da sua ideia para listar uma série de requisitos que devem ser atendidos para o desenvolvimento do seu software.",
      endpoint: "/requirements",
      statusKey: "requirementDocument",
    },
    {
      title: "Plano do Projeto",
      description:
        "Um plano estruturado de desenvolvimento com fases, entregas e estimativas baseado nos requisitos do seu software.",
      endpoint: "/project-plan",
      statusKey: "projectPlan",
    },
    {
      title: "Escopo do Projeto",
      description:
        "Delimitação clara do escopo do projeto, definindo o que está dentro e fora do desenvolvimento planejado.",
      endpoint: "/project-scope",
      statusKey: "projectScope",
    },
    {
      title: "Arquitetura do Projeto",
      description:
        "Proposta de arquitetura técnica do software, incluindo tecnologias, padrões e estrutura de componentes.",
      endpoint: "/project-architecture",
      statusKey: "projectArchitecture",
    },
  ];

  async getArtifactResource(
    project: StarterProject,
  ): Promise<ArtifactResource[]> {
    const artifactsResourcesInProject: ArtifactResource[] = [];

    for (const artifactResource of this._artifactsResources) {
      if (project[artifactResource.statusKey]) {
        artifactsResourcesInProject.push(artifactResource);
      }
    }

    return artifactsResourcesInProject;
  }
}
