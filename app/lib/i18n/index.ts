import ptBR from "./pt-BR";

export type MessageKey = keyof typeof ptBR;
export const locale = "pt-BR";
const messages: Record<string, Record<MessageKey, string>> = { "pt-BR": ptBR };

export function t(key: MessageKey, values: Record<string, string | number> = {}): string {
  return (messages[locale]?.[key] ?? ptBR[key]).replace(
    /\{(\w+)\}/g,
    (placeholder, name: string) => String(values[name] ?? placeholder),
  );
}
