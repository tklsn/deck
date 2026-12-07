import type { StarterProject } from "../../domain/StarterProject/StarterProject";
import {
  REQUIREMENT_PRIORITIES,
  type Requirement,
  type RequirementCategory,
  type RequirementPriority,
} from "../../domain/Requirement/Requirement";
import type { RequirementsRepositoryPort } from "../../ports/Project/RequirementsRepositoryPort";
import type { UseCase } from "../_shared/Common";

const CATEGORY_BY_ARRAY_KEY: Record<string, RequirementCategory> = {
  functional_requirements: "functional",
  non_functional_requirements: "non_functional",
  interface_requirements: "interface",
  quality_attributes: "quality",
  constraints: "constraint",
};

const CODE_PREFIX_BY_CATEGORY: Record<RequirementCategory, string> = {
  functional: "RF",
  non_functional: "RNF",
  interface: "RI",
  quality: "RA",
  constraint: "RC",
  custom: "REQ",
};

const PRIORITY_MAP: Record<string, RequirementPriority> = {
  alta: "must",
  crítica: "must",
  must: "must",
  média: "should",
  media: "should",
  should: "should",
  baixa: "could",
  could: "could",
  wont: "wont",
};

function normalizePriority(raw: unknown): RequirementPriority {
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  const mapped = PRIORITY_MAP[value];
  if (mapped) return mapped;
  return REQUIREMENT_PRIORITIES.includes(value as RequirementPriority)
    ? (value as RequirementPriority)
    : "should";
}

function deriveTitle(description: string): string {
  const clean = description.replace(/\s+/g, " ").trim();
  const sentence = clean.split(/(?<=[.!?])\s/)[0] ?? clean;
  return sentence.length > 110 ? `${sentence.slice(0, 107)}...` : sentence;
}

function tryParseJson(text: string): unknown | null {
  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch {
        return null;
      }
    }
    return null;
  }
}

function fromStructured(
  doc: Record<string, unknown>,
  projectId: string,
): Requirement[] {
  const out: Requirement[] = [];
  for (const [key, value] of Object.entries(doc)) {
    const category = CATEGORY_BY_ARRAY_KEY[key];
    if (!category || !Array.isArray(value)) continue;
    let index = 0;
    for (const item of value) {
      if (!item || typeof item !== "object") continue;
      const entry = item as Record<string, unknown>;
      const description =
        typeof entry.description === "string" ? entry.description : "";
      if (!description.trim()) continue;
      index++;
      const prefix = CODE_PREFIX_BY_CATEGORY[category];
      const rawId = typeof entry.id === "string" ? entry.id.trim() : "";
      out.push({
        projectId,
        code: rawId || `${prefix}-${index}`,
        title: deriveTitle(description),
        description,
        category,
        priority: normalizePriority(entry.priority),
        status: "DRAFT",
        version: 1,
        source: "ai",
        rationale:
          typeof entry.category === "string" ? entry.category : undefined,
      });
    }
  }
  return out;
}

const MARKDOWN_CODE_RE =
  /\b((?:RF|RNF|RI|RA|RC|RQ|NFR)-\d+)\b[:.)\]]?\s*[-*]*\s*\**\s*([^\n]{6,})/gi;

function fromMarkdown(doc: string, projectId: string): Requirement[] {
  const out: Requirement[] = [];
  const seen = new Set<string>();
  for (const match of doc.matchAll(MARKDOWN_CODE_RE)) {
    const code = match[1]!.toUpperCase().replace(/^NFR-/, "RNF-");
    if (seen.has(code)) continue;
    seen.add(code);
    const description = match[2]!
      .replace(/\*\*/g, "")
      .replace(/\s+/g, " ")
      .trim();
    out.push({
      projectId,
      code,
      title: deriveTitle(description),
      description,
      category: code.startsWith("RNF")
        ? "non_functional"
        : code.startsWith("RF")
          ? "functional"
          : "custom",
      priority: "should",
      status: "DRAFT",
      version: 1,
      source: "ai",
    });
  }
  return out;
}

/**
 * Converts the generated requirement document (structured JSON when the
 * provider supports tool-calling, Markdown otherwise) into individual
 * `Requirement` records, matched per project by code (idempotent).
 */
export class ExtractRequirementsFromDocument
  implements UseCase<{ project: StarterProject }, Requirement[]>
{
  private repo: RequirementsRepositoryPort;

  constructor(repo: RequirementsRepositoryPort) {
    this.repo = repo;
  }

  async execute({ project }: { project: StarterProject }): Promise<Requirement[]> {
    const doc = project.requirementDocument;
    if (!doc) {
      throw new Error(
        "O Documento de Requisitos ainda não foi gerado para este projeto.",
      );
    }

    let requirements: Requirement[] = [];
    const parsed = tryParseJson(doc);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      requirements = fromStructured(
        parsed as Record<string, unknown>,
        project.id!,
      );
    }
    if (!requirements.length) {
      requirements = fromMarkdown(doc, project.id!);
    }
    if (!requirements.length) {
      throw new Error(
        "Nenhum requisito reconhecido no documento (procurados códigos como RF-1, RNF-1).",
      );
    }

    await this.repo.bulkUpsertByCode(project.id!, requirements);
    return this.repo.listByProjectId(project.id!);
  }
}
