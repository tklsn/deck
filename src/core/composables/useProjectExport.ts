import type { StarterProjectRecord } from "../database/StarterProjectDB";
import {
  ARTIFACT_KEYS,
  ARTIFACT_LABELS,
  artifactToMarkdown,
  buildTraceabilityMarkdown,
  epicsToMarkdown,
  loadProjectDeckData,
} from "../services/deck_markdown";

export function useProjectExport() {
  async function exportProject(project: StarterProjectRecord) {
    const { epics, stories } = await loadProjectDeckData(project.id);

    const date = new Date().toLocaleDateString("pt-BR");
    const sections: string[] = [
      `# ${project.title}`,
      `> ${project.prompt}`,
      `\n_Exportado em ${date}_\n`,
      "---",
    ];

    for (const key of ARTIFACT_KEYS) {
      const raw = project[key];
      if (raw) sections.push(artifactToMarkdown(raw, ARTIFACT_LABELS[key]));
    }

    if (epics.length > 0) {
      const userStoriesByEpic = new Map<string, typeof stories>();
      for (const story of stories) {
        const list = userStoriesByEpic.get(story.epicId) ?? [];
        list.push(story);
        userStoriesByEpic.set(story.epicId, list);
      }
      sections.push(epicsToMarkdown(epics, userStoriesByEpic));
    }

    const traceability = await buildTraceabilityMarkdown(project.id);
    if (traceability) {
      sections.push(
        `## Matriz de Rastreabilidade\n\n${traceability.replace(/^# .*\n+/, "")}`,
      );
    }

    const blob = new Blob([sections.join("\n\n")], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.title.replace(/[^a-z0-9]/gi, "_")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return { exportProject };
}
