import type { AIStatus } from "../../domain/AIStatus";

export interface UseCase<I, O> {
  execute: (input: I) => Promise<O> | Promise<void>
}

export function langInstruction(lang?: string): string {
  return `Você deve retornar os resultados no seguinte idioma: ${lang ?? "pt-BR"}`;
}

export function readArtifactStatus(
  status: object | undefined,
  key: string,
): AIStatus | undefined {
  if (!status) return undefined;
  return (status as Record<string, AIStatus | undefined>)[key];
}

export function readArtifactField(source: object, key: string): unknown {
  return (source as Record<string, unknown>)[key];
}

export function setArtifactField(
  target: object,
  key: string,
  value: unknown,
): void {
  (target as Record<string, unknown>)[key] = value;
}

export function contextFromKeys(
  source: object,
  keys: string | string[],
): string {
  const list = Array.isArray(keys) ? keys : [keys];
  return list
    .map((key) => {
      const value = readArtifactField(source, key);
      return Array.isArray(value) ? value.join("\n") : value;
    })
    .filter(Boolean)
    .join("\n\n");
}
