import {
  Check,
  Clock,
  Layers,
  ListChecks,
  LoaderCircle,
  Map,
  Network,
  Sparkles,
  Target,
  TriangleAlert,
} from "@lucide/vue";

export const documents = [
  { key: "expandedPrompt", label: "context", icon: Sparkles },
  { key: "requirementDocument", label: "requirements", icon: ListChecks },
  { key: "projectPlan", label: "plan", icon: Map },
  { key: "projectScope", label: "scope", icon: Target },
  { key: "projectArchitecture", label: "architecture", icon: Network },
] as const;

export const pipeline = [...documents, { key: "epics", label: "epics", icon: Layers }] as const;
export type PipelineKey = (typeof pipeline)[number]["key"];

export const statuses = {
  SUCCESS: { label: "SUCCESS", icon: Check, color: "text-success", segment: "bg-primary" },
  DOING: {
    label: "PROCESSING",
    icon: LoaderCircle,
    color: "animate-spin text-primary",
    segment: "animate-pulse bg-primary",
  },
  FAILURE: { label: "ERROR", icon: TriangleAlert, color: "text-danger", segment: "bg-danger-solid" },
  PENDING: { label: "PENDING", icon: Clock, color: "text-muted-foreground", segment: "bg-border" },
  SKIPPED: { label: "SKIPPED", icon: Clock, color: "text-muted-foreground", segment: "bg-border" },
} as const;
