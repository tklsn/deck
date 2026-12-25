import Dexie, { type EntityTable } from "dexie";
import type { AIStatus } from "../domain/AIStatus";
import type { GenerationErrorInfo } from "../domain/GenerationErrorInfo";
import type { TaskStatus } from "../domain/TaskStatus";
import type {
  DecisionSupport,
  Epic,
  EpicPriority,
  PipelineState,
  ProjectSource,
  StoryPriority,
} from "@tklsn/generation-core";

export interface StarterProjectRecord {
  id: string;
  userId: string;
  title: string;
  prompt: string;
  lang?: string;
  provider?: string;
  model?: string;
  expandedPrompt?: string;
  requirementDocument?: string;
  projectPlan?: string;
  projectScope?: string;
  projectArchitecture?: string;
  /** Tokens gastos na geração, quando o provedor informa. */
  usage?: { inputTokens: number; outputTokens: number };
  /** Decisões, premissas e riscos do arquivo importado: o D.E.C.K guarda para devolver na exportação. */
  support?: DecisionSupport;
  /** App e projeto de onde veio. */
  source?: ProjectSource;
  /** Passos criados por outro app: o D.E.C.K não os gera, só devolve na exportação. */
  extras?: PipelineState["extras"];
  createdAt?: Date;
  updatedAt?: Date;
}

export interface StarterProjectStatusRecord {
  id: string;
  projectId: string;
  expandedPrompt?: AIStatus;
  requirementDocument?: AIStatus;
  projectPlan?: AIStatus;
  projectScope?: AIStatus;
  projectArchitecture?: AIStatus;
  epics?: AIStatus;
  /** Motivo da última falha por artefato (chave do `state.errors` do generation-core). */
  errors?: Record<string, GenerationErrorInfo>;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface StarterProjectEpicRecord {
  id: string;
  projectId: string;
  name: string;
  description: string;
  features?: string[];
  bdd?: string;
  priorities?: EpicPriority[];
  extras?: Epic["extras"];
  createdAt?: Date;
  updatedAt?: Date;
}

export interface StarterProjectEpicStatusRecord {
  id: string;
  epicId: string;
  bdd?: AIStatus;
  userStories?: AIStatus;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface StarterProjectUserStoryRecord {
  id: string;
  epicId: string;
  title: string;
  description: string;
  acceptanceCriteria?: string;
  subtasks?: string[];
  status?: TaskStatus;
  priority?: StoryPriority;
  createdAt?: Date;
  updatedAt?: Date;
}

export const starterProjectDB = new Dexie("StarterProjectDB") as Dexie & {
  starterProjects: EntityTable<StarterProjectRecord, "id">;
  starterProjectStatuses: EntityTable<StarterProjectStatusRecord, "id">;
  starterProjectEpics: EntityTable<StarterProjectEpicRecord, "id">;
  starterProjectEpicStatuses: EntityTable<StarterProjectEpicStatusRecord, "id">;
  starterProjectUserStories: EntityTable<StarterProjectUserStoryRecord, "id">;
};

starterProjectDB.version(1).stores({
  starterProjects: "id, userId",
  starterProjectStatuses: "id, projectId",
  starterProjectEpics: "id, projectId",
  starterProjectEpicStatuses: "id, epicId",
  starterProjectUserStories: "id, epicId",
});

starterProjectDB.version(2).stores({
  starterProjects: "id, userId",
  starterProjectStatuses: "id, &projectId",
  starterProjectEpics: "id, projectId",
  starterProjectEpicStatuses: "id, &epicId",
  starterProjectUserStories: "id, epicId",
});
