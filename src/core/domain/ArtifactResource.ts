import type { ProjectArtifactKey } from "./ArtifactPromptRef";

export interface ArtifactResource {
  title: string
  description: string
  endpoint: string
  statusKey: ProjectArtifactKey
}
