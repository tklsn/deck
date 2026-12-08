export interface Scenario {
  title: string;
  given: string[];
  when: string[];
  outcomes: string[];
}

interface Feature {
  name: string;
  scenarios: Scenario[];
}

function textList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export function parseFeatures(raw?: string): Feature[] {
  try {
    const { features } = JSON.parse(raw ?? "") as { features?: unknown };
    if (!Array.isArray(features)) return [];
    return features.flatMap((feature) => {
      if (typeof feature?.name !== "string" || !Array.isArray(feature.scenarios)) return [];
      const scenarios = feature.scenarios.flatMap((scenario: (Partial<Scenario> & { then?: unknown }) | null) =>
        typeof scenario?.title === "string"
          ? [
              {
                title: scenario.title,
                given: textList(scenario.given),
                when: textList(scenario.when),
                outcomes: textList(scenario.then),
              },
            ]
          : [],
      );
      return [{ name: feature.name, scenarios }];
    });
  } catch {
    return [];
  }
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

export function formatScenario(scenario: Scenario): string {
  const steps = [
    ...scenario.given.map((text, i) => `${i === 0 ? "Given" : "And"} ${oneLine(text)}`),
    ...scenario.when.map((text, i) => `${i === 0 ? "When" : "And"} ${oneLine(text)}`),
    ...scenario.outcomes.map((text, i) => `${i === 0 ? "Then" : "And"} ${oneLine(text)}`),
  ];
  return [`Scenario: ${oneLine(scenario.title)}`, ...steps.map((step) => `  ${step}`)].join("\n");
}

export function formatFeature(feature: Feature): string {
  return `Feature: ${oneLine(feature.name)}\n\n${feature.scenarios.map((scenario) => formatScenario(scenario).replace(/^/gm, "  ")).join("\n\n")}\n`;
}
