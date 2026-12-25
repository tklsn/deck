import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getGenerationSettings, setGenerationSettings } from "./provider_settings";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("preferências de geração", () => {
  it.each([
    ["openai", 4],
    ["anthropic", 4],
    ["ollama", 1],
    ["vllm", 1],
    ["custom", 1],
    ["opencodeServer", 1],
  ] as const)("padrão de %s: concurrency %i", (provider, concurrency) => {
    expect(getGenerationSettings(provider)).toEqual({ profile: "default", concurrency });
  });

  it("grava por provedor", () => {
    setGenerationSettings("ollama", { profile: "compact", concurrency: 2 });
    expect(getGenerationSettings("ollama")).toEqual({ profile: "compact", concurrency: 2 });
    expect(getGenerationSettings("lmstudio")).toEqual({ profile: "default", concurrency: 1 });
  });

  it.each([
    [0, 1],
    [99, 8],
    [2.6, 3],
    ["5", 4],
    [Number.NaN, 4],
  ])("concurrency %j vira %i", (given, expected) => {
    setGenerationSettings("openai", { profile: "default", concurrency: given as number });
    expect(getGenerationSettings("openai").concurrency).toBe(expected);
  });

  it.each(["{quebrado", "null", "7", '{"profile":"outro","concurrency":null}'])(
    "valor salvo inválido (%s) cai no padrão",
    (stored) => {
      store.set("provider_settings:generation:openai", stored);
      expect(getGenerationSettings("openai")).toEqual({ profile: "default", concurrency: 4 });
    },
  );
});
