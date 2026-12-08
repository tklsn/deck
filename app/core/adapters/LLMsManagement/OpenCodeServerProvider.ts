// Fala com o `opencode serve` rodando na máquina, que já está autenticado no OpenCode (Zen/Go).
// A API dele recebe só um texto e devolve só um texto: sem mensagens, schema nem streaming.
import type { Provider } from "@tklsn/generation-core";

const TIMEOUT_MS = 300_000;

async function call(baseURL: string, password: string, path: string, body?: unknown, fetcher?: typeof fetch) {
  const response = await (fetcher ?? fetch)(baseURL + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Basic ${btoa(`opencode:${password}`)}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    // O servidor responde 502 e põe o status do provedor no corpo.
    throw Object.assign(new Error(json.message ?? `HTTP ${response.status}`), {
      status: json.status ?? response.status,
    });
  }
  return json.data;
}

/** Modelos como "provedor/modelo", na mesma forma em que o OpenCode os nomeia. */
export async function listOpenCodeModels(baseURL: string, password: string) {
  const models: { providerID: string; id: string }[] = await call(baseURL, password, "api/model");
  return models.map((m) => ({ id: `${m.providerID}/${m.id}`, name: `${m.providerID}/${m.id}` }));
}

export function createOpenCodeProvider(baseURL: string, password: string, fetcher?: typeof fetch): Provider {
  async function generate(prompt: string, model: string): Promise<string> {
    const slash = model.indexOf("/");
    const ref = slash > 0 ? { providerID: model.slice(0, slash), id: model.slice(slash + 1) } : null;
    const data = await call(baseURL, password, "api/experimental/generate/text", { prompt, model: ref }, fetcher);
    return data.text;
  }
  const flatten = (messages: Parameters<Provider["chat"]>[0]) =>
    messages.map((m) => (m.role === "system" ? m.content : `[${m.role}]\n${m.content}`)).join("\n\n");

  return {
    async chat(messages, model, onChunk) {
      const text = await generate(flatten(messages), model);
      onChunk?.(text);
      return text;
    },
    async chatWithTool(messages, model, tool, onChunk) {
      const text = await generate(
        `${flatten(messages)}\n\nResponda somente com um objeto JSON válido, sem texto antes ou depois, que siga este JSON Schema:\n${JSON.stringify(tool.parameters)}`,
        model,
      );
      // Modelos às vezes cercam o JSON com ``` ou uma frase.
      const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1) || text;
      onChunk?.(json);
      return json;
    },
  };
}
