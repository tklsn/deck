import { describe, expect, it, vi } from "vitest";

vi.mock("../../database/StarterProjectDB", () => ({
  starterProjectDB: {},
}));

import {
  ARTIFACT_LABELS,
  artifactToMarkdown,
  slugifyTitle,
} from "../deck_markdown";

describe("artifactToMarkdown", () => {
  it("renders structured JSON documents", () => {
    const doc = JSON.stringify({
      section_title: "Requisitos do produto",
      functional_requirements: [
        {
          id: "RF-1",
          title: "Autenticação",
          description: "Login com e-mail e senha.",
          subtasks: ["validar token", "mfa opcional"],
        },
      ],
    });

    const out = artifactToMarkdown(doc, ARTIFACT_LABELS.requirementDocument);
    expect(out).toContain("## Documento de Requisitos");
    expect(out).toContain("### Requisitos do produto");
    expect(out).toContain("**Requisitos Funcionais**");
    expect(out).toContain("#### Autenticação");
    expect(out).toContain("- validar token");
  });

  it("passes through markdown fallback content unchanged", () => {
    const md = "## RF-1\nO sistema deve...";
    expect(artifactToMarkdown(md, "Seção")).toBe(`## Seção\n\n${md}`);
  });
});

describe("slugifyTitle", () => {
  it("normalizes accents and separators", () => {
    expect(slugifyTitle("Clínica Vida & Saúde! (v2)")).toBe(
      "clinica-vida-saude-v2",
    );
    expect(slugifyTitle("   ")).toBe("");
  });
});
