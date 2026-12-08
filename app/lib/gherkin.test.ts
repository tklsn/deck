import { describe, expect, it } from "vitest";
import { formatFeature, parseFeatures } from "./gherkin";

describe("exportação Gherkin", () => {
  it("exporta cada cenário do JSON com as palavras-chave e a indentação do Gherkin", () => {
    const features = parseFeatures(`{"features":[{"name":"Agenda","scenarios":[
      {"title":"Reservar","given":["horário livre","conta ativa"],"when":["reservar"],"then":["confirmar"]},
      {"title":"Cancelar","given":["reserva"],"when":["cancelar"],"then":["liberar horário"]}
    ]}]}`);
    expect(formatFeature(features[0]!)).toBe(
      [
        "Feature: Agenda",
        "",
        "  Scenario: Reservar",
        "    Given horário livre",
        "    And conta ativa",
        "    When reservar",
        "    Then confirmar",
        "",
        "  Scenario: Cancelar",
        "    Given reserva",
        "    When cancelar",
        "    Then liberar horário",
        "",
      ].join("\n"),
    );
  });

  it("aceita registros antigos ou ainda incompletos sem quebrar a contagem", () => {
    expect(
      parseFeatures(
        '{"features":[null,{"name":"Agenda","scenarios":[null,{"title":"Reservar","given":"inválido"}]}]}',
      )[0]?.scenarios[0]?.given,
    ).toEqual([]);
    expect(parseFeatures('{"features":[')).toEqual([]);
  });
});
