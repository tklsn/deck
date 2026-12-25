import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { starterProjectDB as db } from "../database/StarterProjectDB";
import { runningProjects, startProjectGeneration, stopProjectGeneration } from "./useProjectGeneration";

class FakeWorker {
  static all: FakeWorker[] = [];
  messages: { type: string; [key: string]: unknown }[] = [];
  terminated = false;
  onmessage?: (event: { data: { type: string } }) => void;
  onerror?: (error: unknown) => void;
  constructor() {
    FakeWorker.all.push(this);
  }
  postMessage(message: FakeWorker["messages"][number]) {
    this.messages.push(structuredClone(message));
  }
  terminate() {
    this.terminated = true;
  }
  done() {
    this.onmessage?.({ data: { type: "done" } });
  }
}

const worker = () => FakeWorker.all.at(-1)!;
const types = () => worker().messages.map((m) => m.type);
const statusOf = () => db.starterProjectStatuses.where("projectId").equals("p").first();

/** Inicia e espera o pedido chegar ao worker (depende de uma leitura no Dexie). */
async function started(...args: Parameters<typeof startProjectGeneration>) {
  startProjectGeneration(...args);
  await vi.waitFor(() => expect(types()).toContain("generate"));
}

beforeEach(async () => {
  FakeWorker.all = [];
  vi.stubGlobal("Worker", FakeWorker);
  await Promise.all(db.tables.map((t) => t.clear()));
  await db.starterProjects.put({ id: "p", userId: "local", title: "t", prompt: "p", provider: "openai" });
  await db.starterProjectStatuses.put({ id: "s", projectId: "p", expandedPrompt: "DOING" });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("iniciar e parar a geração", () => {
  it("marca como rodando na hora, envia as preferências e o alvo, e não inicia duas vezes", async () => {
    startProjectGeneration("p", { kind: "bdd", epicId: "e" });
    expect(runningProjects.value.has("p")).toBe(true);
    startProjectGeneration("p");
    expect(FakeWorker.all).toHaveLength(1);
    await vi.waitFor(() => expect(worker().messages).toHaveLength(1));
    expect(worker().messages[0]).toMatchObject({
      projectId: "p",
      target: { kind: "bdd", epicId: "e" },
      settings: { profile: "default", concurrency: 4 },
    });
    worker().done();
    expect(runningProjects.value.has("p")).toBe(false);
    expect(worker().terminated).toBe(true);
  });

  it("parar cancela e espera o worker salvar; chamadas repetidas resolvem juntas", async () => {
    await started("p");
    let stopped = false;
    const first = stopProjectGeneration("p").then(() => (stopped = true));
    const second = stopProjectGeneration("p");
    expect(types()).toEqual(["generate", "cancel"]);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(stopped).toBe(false);
    expect(worker().terminated).toBe(false);

    worker().done();
    expect(runningProjects.value.has("p")).toBe(true); // só libera com o banco arrumado
    await Promise.all([first, second]);
    expect(runningProjects.value.has("p")).toBe(false);
    await expect(stopProjectGeneration("p")).resolves.toBeUndefined();
  });

  it("worker que não responde em 5 s é encerrado e o banco sai de DOING", async () => {
    await started("p");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const stopping = stopProjectGeneration("p");
    await vi.advanceTimersByTimeAsync(4_999);
    expect(worker().terminated).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    vi.useRealTimers();
    await stopping;
    expect(worker().terminated).toBe(true);
    expect((await statusOf())?.expandedPrompt).toBe("PENDING");
    expect(runningProjects.value.has("p")).toBe(false);
  });

  it("parar antes de o pedido sair não o envia", async () => {
    startProjectGeneration("p");
    await stopProjectGeneration("p");
    expect(worker().messages).toEqual([]);
    expect(worker().terminated).toBe(true);
    expect(runningProjects.value.has("p")).toBe(false);
  });
});
