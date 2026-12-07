// Fotografia do que o D.E.C.K manda ao modelo (prompts v1 do @tklsn/generation-core).
// O snapshot foi gerado quando o pacote ainda era idêntico à geração antiga do deck
// (teste de equivalência, removido junto com ela). Se uma atualização do pacote mudar
// prompts ou tools, este teste falha: confira a mudança e atualize com `vitest -u`.
import {
  DOCUMENT_STEPS,
  MockProvider,
  PROMPTS_VERSION,
  createState,
  getPrompt,
  getToolDefinition,
  listPromptKeys,
  runPipeline,
} from "@tklsn/generation-core";
import { describe, expect, it } from "vitest";
import { langInstruction } from "../usecases/_shared/Common";

const params = { context: "CONTEXTO\n\nCOM VÁRIAS PARTES", general_instructions: langInstruction("en"), lang: "en" };

describe(`prompts ${PROMPTS_VERSION} do generation-core`, () => {
  it.each(listPromptKeys())("%s: texto do prompt e tool", (key) => {
    expect({ prompt: getPrompt(key, params), tool: getToolDefinition(key) }).toMatchSnapshot();
  });

  it("ordem dos passos e entradas de cada documento", () => {
    expect(DOCUMENT_STEPS.map((s) => [s.promptRef, s.kind, s.accumulated])).toMatchSnapshot();
  });

  it("tools finais de épicos e histórias", async () => {
    const provider = new MockProvider();
    await runPipeline(createState({ title: "t", prompt: "p", model: "m" }), { provider, retryDelayMs: 0 });
    const tools = provider.calls.map((c) => c.tool!);
    expect(tools.find((t) => t.name === "create_epics")).toMatchSnapshot();
    expect(tools.find((t) => t.name === "create_user_stories")).toMatchSnapshot();
  });
});
