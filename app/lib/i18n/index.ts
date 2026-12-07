import ptBR from "./pt-BR";

export type MessageKey = Exclude<keyof typeof ptBR, "fields">;
export const locale = "pt-BR";
const messages: Record<string, Record<MessageKey, string>> = { "pt-BR": ptBR };

export function t(key: MessageKey, values: Record<string, string | number> = {}): string {
  return (messages[locale]?.[key] ?? ptBR[key]).replace(
    /\{(\w+)\}/g,
    (placeholder, name: string) => String(values[name] ?? placeholder),
  );
}

export function fieldLabel(key: string): string {
  const fields: Record<string, string> = ptBR.fields;
  return fields[key] ?? key.replace(/_/g, " ");
}
