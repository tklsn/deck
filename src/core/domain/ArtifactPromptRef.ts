export type ProjectArtifactKey =
  | "expandedPrompt"
  | "requirementDocument"
  | "projectPlan"
  | "projectScope"
  | "projectArchitecture"
  | "epics";

export type EpicArtifactKey = "bdd" | "userStories";

export type ArtifactKey = ProjectArtifactKey | EpicArtifactKey;

export interface ArtifactPromptRef {
  promptRef: string
  model: string
  keyOfInput: string | string[]
  keyOnProject: ArtifactKey
  rag: string
}
