import type { ArtifactResource } from "../../domain/ArtifactResource";

export interface ArtifactEnginePort<P> {
  // Retorna os artefatos disponíveis para um projeto
  getArtifactResource: (project: P) => Promise<ArtifactResource[]>;
}
