import { describe, expect, it } from "vitest";
import { createLLMProvider } from "./providers";

describe("OpenCode neste computador", () => {
  it("separa provedor e modelo, autentica e extrai o JSON da resposta", async () => {
    let url = "",
      auth = "",
      body: { prompt: string; model: unknown } | undefined;
    const provider = createLLMProvider("opencodeServer", {
      apiKey: "senha",
      fetch: async (input, init) => {
        url = String(input);
        auth = new Headers(init?.headers).get("authorization") ?? "";
        body = JSON.parse(String(init?.body));
        return Response.json({ data: { text: 'Aqui está:\n```json\n{"a":1}\n```' } });
      },
    });
    const result = await provider.chatWithTool([{ role: "user", content: "oi" }], "opencode-go/x/y", {
      name: "t",
      description: "",
      parameters: { type: "object" },
    });
    expect(result).toBe('{"a":1}');
    expect(url).toBe("http://127.0.0.1:4096/api/experimental/generate/text");
    expect(auth).toBe(`Basic ${btoa("opencode:senha")}`);
    expect(body?.model).toEqual({ providerID: "opencode-go", id: "x/y" });
    expect(body?.prompt).toContain('{"type":"object"}');
  });

  it("repassa o status do provedor que vem no corpo", async () => {
    const provider = createLLMProvider("opencodeServer", {
      fetch: async () => Response.json({ message: "limite", status: 429 }, { status: 502 }),
    });
    await expect(provider.chat([{ role: "user", content: "oi" }], "a/b")).rejects.toMatchObject({ status: 429 });
  });

  it("cancelar pelo sinal interrompe o pedido", async () => {
    const provider = createLLMProvider("opencodeServer", {
      fetch: (_input, init) =>
        new Promise((_, reject) => init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason))),
    });
    const controller = new AbortController();
    const tool = { name: "t", parameters: { type: "object" } };
    const pending = [
      provider.chat([{ role: "user", content: "oi" }], "a/b", undefined, undefined, controller.signal),
      provider.chatWithTool([{ role: "user", content: "oi" }], "a/b", tool, undefined, undefined, controller.signal),
    ];
    controller.abort();
    for (const request of pending) await expect(request).rejects.toMatchObject({ name: "AbortError" });
  });
});
