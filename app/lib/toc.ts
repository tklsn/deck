/** Item ativo do índice: o último que já passou do topo; no fim da rolagem, o último de todos. */
export function activeIndex(tops: number[], atEnd: boolean, line = 80): number {
  if (atEnd) return tops.length - 1;
  return Math.max(
    0,
    tops.findLastIndex((top) => top <= line),
  );
}

/** Rótulo de um cartão de item: «id · título» ou, sem título, o começo da descrição. */
export function itemLabel(item: Record<string, unknown>, max = 48): string | undefined {
  const text = (...keys: string[]) =>
    keys.map((key) => item[key]).find((value): value is string => typeof value === "string" && !!value.trim());
  const title = text("title", "name");
  const body = text("description", "explanation", "body")
    ?.replace(/[*_`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const short = body && body.length > max ? `${body.slice(0, max).trimEnd()}…` : body;
  const id = typeof item.id === "number" ? String(item.id) : text("id");
  return [id, title ?? short].filter(Boolean).join(" · ") || undefined;
}
