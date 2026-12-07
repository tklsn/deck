export const REQUIREMENT_CATEGORIES = [
  "functional",
  "non_functional",
  "interface",
  "quality",
  "constraint",
  "custom",
] as const;
export type RequirementCategory = (typeof REQUIREMENT_CATEGORIES)[number];

export const REQUIREMENT_PRIORITIES = ["must", "should", "could", "wont"] as const;
export type RequirementPriority = (typeof REQUIREMENT_PRIORITIES)[number];

export const REQUIREMENT_STATUSES = [
  "DRAFT",
  "IN_REVIEW",
  "APPROVED",
  "IN_DEVELOPMENT",
  "VERIFIED",
  "OBSOLETE",
] as const;
export type RequirementStatus = (typeof REQUIREMENT_STATUSES)[number];

export const REQUIREMENT_SOURCES = ["ai", "manual", "import"] as const;
export type RequirementSource = (typeof REQUIREMENT_SOURCES)[number];

export interface Requirement {
  id?: string;
  projectId: string;
  code: string;
  title: string;
  description: string;
  category: RequirementCategory;
  priority: RequirementPriority;
  status: RequirementStatus;
  version: number;
  rationale?: string;
  source?: RequirementSource;
  createdAt?: Date;
  updatedAt?: Date;
}
