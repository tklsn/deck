import Dexie, { type EntityTable } from 'dexie';
import type { AIStatus } from '../domain/AIStatus';
import type { TaskStatus } from '../domain/TaskStatus';
import type { Requirement } from '../domain/Requirement/Requirement';
import type { TraceLink } from '../domain/Requirement/TraceLink';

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

export type RequirementRecord = Omit<Requirement, "id"> & { id: string };

export type TraceLinkRecord = Omit<TraceLink, "id"> & { id: string };

export interface ContextFileRecord {
  id: string;
  projectId: string;
  name: string;
  storedPath?: string;
  kind: "file" | "repository";
  sourcePath?: string;
  mimeType?: string;
  size?: number;
  sha256?: string;
  repositoryId?: string;
  text?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RepositoryLinkRecord {
  id: string;
  projectId: string;
  name: string;
  localPath: string;
  remoteUrl?: string;
  branch?: string;
  lastSyncAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface BaselineRecord {
  id: string;
  projectId: string;
  name: string;
  requirements: Requirement[];
  epicCount: number;
  storyCount: number;
  createdAt?: Date;
}

export interface StarterProjectUserStoryRecord {
  id: string;
  epicId: string;
  title: string;
  description: string;
  acceptanceCriteria?: string;
  subtasks?: string[];
  status?: TaskStatus;
  createdAt?: Date;
  updatedAt?: Date;
}

export const starterProjectDB = new Dexie('StarterProjectDB') as Dexie & {
  starterProjects: EntityTable<StarterProjectRecord, 'id'>;
  starterProjectStatuses: EntityTable<StarterProjectStatusRecord, 'id'>;
  starterProjectEpics: EntityTable<StarterProjectEpicRecord, 'id'>;
  starterProjectEpicStatuses: EntityTable<StarterProjectEpicStatusRecord, 'id'>;
  starterProjectUserStories: EntityTable<StarterProjectUserStoryRecord, 'id'>;
  requirements: EntityTable<RequirementRecord, 'id'>;
  traceLinks: EntityTable<TraceLinkRecord, 'id'>;
  contextFiles: EntityTable<ContextFileRecord, 'id'>;
  repositories: EntityTable<RepositoryLinkRecord, 'id'>;
  baselines: EntityTable<BaselineRecord, 'id'>;
};

starterProjectDB.version(1).stores({
  starterProjects: 'id, userId',
  starterProjectStatuses: 'id, projectId',
  starterProjectEpics: 'id, projectId',
  starterProjectEpicStatuses: 'id, epicId',
  starterProjectUserStories: 'id, epicId',
});

starterProjectDB.version(2).stores({
  starterProjects: 'id, userId',
  starterProjectStatuses: 'id, &projectId',
  starterProjectEpics: 'id, projectId',
  starterProjectEpicStatuses: 'id, &epicId',
  starterProjectUserStories: 'id, epicId',
});

starterProjectDB.version(3).stores({
  starterProjects: 'id, userId',
  starterProjectStatuses: 'id, &projectId',
  starterProjectEpics: 'id, projectId',
  starterProjectEpicStatuses: 'id, &epicId',
  starterProjectUserStories: 'id, epicId',
  requirements: 'id, projectId, [projectId+code], [projectId+status]',
  traceLinks: 'id, projectId, [fromType+fromId], [toType+toId]',
  contextFiles: 'id, projectId, [projectId+sha256]',
  repositories: 'id, projectId',
});

starterProjectDB.version(4).stores({
  baselines: 'id, projectId, createdAt',
});
