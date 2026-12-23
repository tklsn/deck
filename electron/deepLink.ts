import path from "node:path";

/**
 * Caminho do projeto em `deck://import?file=<caminho absoluto percent-encoded>`, ou null se o link não serve.
 * Qualquer site pode disparar deck://, então só passa arquivo local `.deck.json`.
 */
export function importPathFromUrl(url: string, platform: string = process.platform): string | null {
  const encoded = /^deck:\/\/import\/?\?file=([^&#]+)$/i.exec(url)?.[1];
  if (!encoded) return null;
  let file: string;
  try {
    file = decodeURIComponent(encoded);
  } catch {
    return null;
  }
  const windows = platform === "win32";
  // Caminho de rede (\\servidor ou //servidor) faria o Windows enviar as credenciais do usuário.
  const local = windows ? /^[a-z]:[\\/]/i.test(file) : /^\/(?!\/)/.test(file);
  // Quebra de linha e inversão de texto mudariam o caminho mostrado na confirmação.
  if (!local || !file.endsWith(".deck.json") || /[\p{Cc}\p{Bidi_Control}]/u.test(file)) return null;
  return (windows ? path.win32 : path.posix).normalize(file);
}
