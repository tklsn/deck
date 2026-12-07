import { describe, expect, it } from "vitest";
import type { StarterProject } from "../../../domain/StarterProject/StarterProject";
import { ExtractRequirementsFromDocument } from "../ExtractRequirements";
import { InMemoryRequirementsRepository } from "../../../__tests__/helpers/InMemoryRequirementsRepository";

const project = (requirementDocument: string | undefined): StarterProject =>
  ({
    id: "p1",
    projectId: "p1",
    title: "Teste",
    prompt: "ideia",
    userId: "local",
    requirementDocument,
  }) as unknown as StarterProject;

describe("ExtractRequirementsFromDocument", () => {
  it("parses the structured JSON produced by the tool-calling pipeline", async () => {
    const repo = new InMemoryRequirementsRepository();
    const doc = JSON.stringify({
      section_title: "Requisitos",
      functional_requirements: [
        { id: "RF-1", description: "O sistema deve autenticar usuários.", priority: "alta" },
        { id: "RF-2", description: "O sistema deve emitir relatórios.", priority: "média" },
      ],
      non_functional_requirements: [
        { id: "RNF-1", description: "Latência < 200ms p95.", category: "performance" },
      ],
    });

    const result = await new ExtractRequirementsFromDocument(repo).execute({
      project: project(doc),
    });

    expect(result.map((r) => r.code)).toEqual(["RF-1", "RF-2", "RNF-1"]);
    expect(result[0]!.category).toBe("functional");
    expect(result[0]!.priority).toBe("must");
    expect(result[1]!.priority).toBe("should");
    expect(result[2]!.category).toBe("non_functional");
    expect(result[2]!.rationale).toBe("performance");
    expect(result[0]!.status).toBe("DRAFT");
    expect(result[0]!.source).toBe("ai");
  });

  it("parses markdown documents with RF/RNF codes as fallback", async () => {
    const repo = new InMemoryRequirementsRepository();
    const doc = [
      "## Requisitos Funcionais",
      "- **RF-1:** O usuário deve conseguir reimar senhas via e-mail.",
      "- RF-2. O painel administrativo lista todos os agendamentos do dia.",
      "## Não Funcionais",
      "- RNF-1: disponibilidade mínima de 99,5% mensal.",
    ].join("\n");

    const result = await new ExtractRequirementsFromDocument(repo).execute({
      project: project(doc),
    });

    expect(result.map((r) => r.code)).toEqual(["RF-1", "RF-2", "RNF-1"]);
    expect(result.find((r) => r.code === "RNF-1")!.category).toBe(
      "non_functional",
    );
  });

  it("is idempotent: re-extraction updates instead of duplicating", async () => {
    const repo = new InMemoryRequirementsRepository();
    const doc = JSON.stringify({
      functional_requirements: [
        { id: "RF-1", description: "descrição original", priority: "alta" },
      ],
    });
    const usecase = new ExtractRequirementsFromDocument(repo);

    const first = await usecase.execute({ project: project(doc) });
    expect(first[0]!.version).toBe(1);

    const updatedDoc = doc.replace("descrição original", "descrição revisada");
    const second = await usecase.execute({ project: project(updatedDoc) });

    expect(second.length).toBe(1);
    expect(second[0]!.description).toBe("descrição revisada");
    expect(second[0]!.version).toBe(2);
  });

  it("throws when the document is missing", async () => {
    const repo = new InMemoryRequirementsRepository();
    await expect(
      new ExtractRequirementsFromDocument(repo).execute({
        project: project(undefined),
      }),
    ).rejects.toThrow(/não foi gerado/);
  });

  it("throws when no requirement codes are found", async () => {
    const repo = new InMemoryRequirementsRepository();
    await expect(
      new ExtractRequirementsFromDocument(repo).execute({
        project: project("texto qualquer sem códigos estruturados"),
      }),
    ).rejects.toThrow(/Nenhum requisito reconhecido/);
  });
});
