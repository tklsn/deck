import { describe, expect, it } from "vitest";
import { activeIndex, itemLabel } from "./toc";

describe("activeIndex", () => {
  it("segue a rolagem", () => {
    expect(activeIndex([24, 300, 600], false)).toBe(0);
    expect(activeIndex([-300, 40, 400], false)).toBe(1);
    expect(activeIndex([200, 500], false)).toBe(0);
  });
  it("marca o último no fim, mesmo sem ele chegar ao topo", () => {
    expect(activeIndex([-500, 100, 400], true)).toBe(2);
  });
});

describe("itemLabel", () => {
  it("junta id e título", () => {
    expect(itemLabel({ id: "RF-01", title: "Agenda" })).toBe("RF-01 · Agenda");
    expect(itemLabel({ name: "API", description: "texto" })).toBe("API");
  });
  it("sem título, usa o começo da descrição", () => {
    expect(
      itemLabel(
        { id: "RF-02", description: "**Lembrete** na véspera da consulta marcada pelo paciente na recepção" },
        20,
      ),
    ).toBe("RF-02 · Lembrete na véspera…");
  });
  it("sem nada, não entra no índice", () => {
    expect(itemLabel({ priority: "alta" })).toBeUndefined();
  });
});
