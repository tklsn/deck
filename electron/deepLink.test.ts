import { expect, it } from "vitest";
import { importPathFromUrl } from "./deepLink";

const link = (file: string) => `deck://import?file=${encodeURIComponent(file)}`;

it("aceita caminho absoluto local, com espaço, acento, & e #", () => {
  const file = "/home/ana/Meus projetos/Ação & reação #1 + 100%.deck.json";
  expect(importPathFromUrl(link(file), "linux")).toBe(file);
  expect(importPathFromUrl(link(file).replace("import?", "import/?"), "darwin")).toBe(file);
  expect(importPathFromUrl(link("C:\\Users\\Ana\\Olá & #1.deck.json"), "win32")).toBe(
    "C:\\Users\\Ana\\Olá & #1.deck.json",
  );
});

it("mostra o caminho real quando há ..", () => {
  expect(importPathFromUrl(link("/home/ana/../bia/a.deck.json"), "linux")).toBe("/home/bia/a.deck.json");
});

it.each([
  ["relativo", link("a.deck.json"), "linux"],
  ["relativo no Windows", link("C:a.deck.json"), "win32"],
  ["sem unidade no Windows", link("\\a.deck.json"), "win32"],
  ["Windows fora do Windows", link("C:\\a.deck.json"), "linux"],
  ["UNC", link("\\\\servidor\\a.deck.json"), "win32"],
  ["UNC com barras", link("//servidor/a.deck.json"), "win32"],
  ["dispositivo", link("\\\\?\\UNC\\servidor\\a.deck.json"), "win32"],
  ["// fora do Windows", link("//servidor/a.deck.json"), "linux"],
  ["outra rota", "deck://open?file=%2Fa.deck.json", "linux"],
  ["subrota", "deck://import/x?file=%2Fa.deck.json", "linux"],
  ["outro protocolo", "http://import?file=%2Fa.deck.json", "linux"],
  ["outra extensão", link("/etc/passwd"), "linux"],
  ["json comum", link("/a.json"), "linux"],
  ["parâmetro a mais", `${link("/a.deck.json")}&x=1`, "linux"],
  ["quebra de linha", link("/a\n.deck.json"), "linux"],
  ["texto invertido", link("/a\u202e.deck.json"), "linux"],
  ["nulo", link("/a\0.deck.json"), "linux"],
  ["codificação quebrada", "deck://import?file=%2Fa%ZZ.deck.json", "linux"],
  ["sem arquivo", "deck://import", "linux"],
  ["vazio", "", "linux"],
])("recusa: %s", (_name, url, platform) => {
  expect(importPathFromUrl(url, platform)).toBeNull();
});
