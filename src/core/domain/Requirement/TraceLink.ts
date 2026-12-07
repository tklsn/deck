export const TRACE_ENTITY_TYPES = [
  "requirement",
  "epic",
  "userStory",
  "artifact",
  "contextFile",
  "repository",
  "commit",
] as const;
export type TraceEntityType = (typeof TRACE_ENTITY_TYPES)[number];

export const TRACE_LINK_KINDS = [
  "implements",
  "verifies",
  "references",
  "derivesFrom",
] as const;
export type TraceLinkKind = (typeof TRACE_LINK_KINDS)[number];

export interface TraceLink {
  id?: string;
  projectId: string;
  fromType: TraceEntityType;
  fromId: string;
  toType: TraceEntityType;
  toId: string;
  kind: TraceLinkKind;
  createdAt?: Date;
}
