import { describe, expect, it, vi } from "vitest";

const { files } = vi.hoisted(() => ({
  files: [] as Array<Record<string, unknown>>,
}));

vi.mock("../../database/StarterProjectDB", () => ({
  starterProjectDB: {
    contextFiles: {
      where: () => ({
        equals: () => ({ toArray: () => Promise.resolve(files) }),
      }),
    },
  },
}));

import {
  appendProjectContext,
  buildContextBlock,
} from "../context_retrieval";

function resetFiles(
  projectId: string,
  list: Array<{ id: string; name: string; text: string }>,
) {
  files.length = 0;
  for (const item of list) {
    files.push({
      id: item.id,
      projectId,
      name: item.name,
      text: item.text,
      updatedAt: new Date(),
    });
  }
}

describe("context_retrieval BM25", () => {
  it("returns an empty block when there are no context files", async () => {
    resetFiles("p-none", []);
    expect(await buildContextBlock("p-none", "qualquer consulta")).toBe("");
  });

  it("ranks chunks by query term overlap", async () => {
    resetFiles("p-rank", [
      {
        id: "f1",
        name: "arquitetura.md",
        text: "A arquitetura usa Postgres e filas RabbitMQ para mensageria assíncrona.",
      },
      {
        id: "f2",
        name: "marketing.txt",
        text: "Campanha de lançamento com foco em redes sociais e identidade visual.",
      },
    ]);

    const block = await buildContextBlock(
      "p-rank",
      "arquitetura postgres filas mensageria",
    );
    expect(block).toContain("arquitetura.md");
    expect(block).not.toContain("Campanha de lançamento");
  });

  it("appendProjectContext enriches only when relevant and never throws", async () => {
    resetFiles("p-ctx", [
      {
        id: "f1",
        name: "doc.md",
        text: "requisito de login com mfa obrigatório e políticas de sessão",
      },
    ]);

    const enriched = await appendProjectContext("p-ctx", "login mfa", "BASE");
    expect(enriched).toContain("BASE");
    expect(enriched).toContain("Documentos de referência");

    expect(await appendProjectContext("p-ctx", "zumbis aquáticos", "BASE")).toBe(
      "BASE",
    );
    expect(await appendProjectContext(undefined, "x", "BASE")).toBe("BASE");
  });
});
