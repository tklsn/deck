import { MockProvider } from "@tklsn/generation-core";
import { expect, it } from "vitest";
import { suggestProjectTitle } from "./project_title";

it("gera um título curto no idioma do projeto a partir da ideia", async () => {
  const provider = new MockProvider(() => '"Agenda comunitária"\nOutro título');
  await expect(suggestProjectTitle(provider, "simulado", "Organizar horários", "pt-BR")).resolves.toBe(
    "Agenda comunitária",
  );
  expect(provider.calls[0]?.model).toBe("simulado");
});
