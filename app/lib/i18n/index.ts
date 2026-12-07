import { PROVIDERS, type ProviderId } from "@/core/adapters/LLMsManagement/providers";
import ptBR from "./pt-BR";

type Catalog = Record<Exclude<keyof typeof ptBR, "fields" | "providersDescription">, string> & {
  fields: Record<string, string>;
  providersDescription: Record<ProviderId, string>;
};

export type MessageKey = Exclude<keyof Catalog, "fields" | "providersDescription">;
export const locale: string = "pt-BR";
const catalogs: Partial<Record<string, Catalog>> = { "pt-BR": ptBR };
const messages = catalogs[locale] ?? ptBR;

export function t(key: MessageKey, values: Record<string, string | number> = {}): string {
  return messages[key].replace(
    /\{(\w+)\}/g,
    (placeholder, name: string) => String(values[name] ?? placeholder),
  );
}

export function fieldLabel(key: string): string {
  const fields: Record<string, string> = messages.fields;
  return fields[key] ?? key.replace(/_/g, " ");
}

export function providerDescription(id: ProviderId): string {
  return messages.providersDescription[id];
}

export function providerLabel(id: ProviderId): string {
  return id === "custom" ? t("compatibleProvider") : PROVIDERS[id].label;
}
