import { locale, t, fieldLabel } from "@/lib/i18n";
import { documents } from "@/lib/pipeline";
import { downloadText } from "@/lib/utils";
import type {
  StarterProjectEpicRecord,
  StarterProjectRecord,
  StarterProjectUserStoryRecord,
} from "../database/StarterProjectDB";
import { starterProjectDB } from "../database/StarterProjectDB";

export function artifactToMarkdown(content: string, sectionLabel: string): string {
  let body: string;
  try {
    const obj = JSON.parse(content) as Record<string, unknown>;
    if (typeof obj !== "object" || obj === null || Array.isArray(obj)) {
      body = content;
    } else {
      const lines: string[] = [];
      if (typeof obj.section_title === "string") lines.push(`### ${obj.section_title}\n`);
      for (const [key, value] of Object.entries(obj)) {
        if (
          key === "section_title" ||
          value === null ||
          value === "" ||
          (Array.isArray(value) && (value as unknown[]).length === 0)
        )
          continue;
        const heading = fieldLabel(key);
        lines.push(`\n### ${heading}\n`);
        if (typeof value === "string") {
          lines.push(value);
        } else if (Array.isArray(value) && (value as unknown[]).every((v) => typeof v === "string")) {
          lines.push((value as string[]).map((v) => `- ${v}`).join("\n"));
        } else if (Array.isArray(value)) {
          for (const item of value as Record<string, unknown>[]) {
            if (!item || typeof item !== "object") continue;
            const itemTitle = item.title ?? item.name;
            if (itemTitle) lines.push(`\n#### ${itemTitle}\n`);
            if (item.description) lines.push(String(item.description));
            for (const [subKey, subVal] of Object.entries(item)) {
              if (
                Array.isArray(subVal) &&
                (subVal as unknown[]).every((v) => typeof v === "string") &&
                (subVal as unknown[]).length > 0
              ) {
                lines.push(`\n_${fieldLabel(subKey)}_\n`);
                lines.push((subVal as string[]).map((v) => `- ${v}`).join("\n"));
              }
            }
          }
        }
      }
      body = lines.join("\n");
    }
  } catch {
    body = content;
  }
  return `## ${sectionLabel}\n\n${body}`;
}

function epicsToMarkdown(
  epics: StarterProjectEpicRecord[],
  userStoriesByEpic: Map<string, StarterProjectUserStoryRecord[]>,
): string {
  const lines: string[] = [`## ${t("epics")}`];
  for (const epic of epics) {
    lines.push(`\n### ${epic.name}\n`);
    lines.push(epic.description);
    if (epic.features && epic.features.length > 0) {
      lines.push(`\n**${fieldLabel("features")}**\n`);
      lines.push(epic.features.map((f) => `- ${f}`).join("\n"));
    }
    if (epic.bdd) {
      lines.push(`\n**BDD**\n`);
      lines.push(epic.bdd);
    }
    const stories = userStoriesByEpic.get(epic.id) ?? [];
    if (stories.length > 0) {
      lines.push(`\n**${t("stories")}**\n`);
      for (const story of stories) {
        lines.push(`\n#### ${story.title}\n`);
        lines.push(story.description);
        if (story.acceptanceCriteria) {
          lines.push(`\n_${fieldLabel("acceptance_criteria")}_\n`);
          lines.push(story.acceptanceCriteria);
        }
        if (story.subtasks && story.subtasks.length > 0) {
          lines.push(`\n_${t("subtasks")}_\n`);
          lines.push(story.subtasks.map((s) => `- ${s}`).join("\n"));
        }
      }
    }
  }
  return lines.join("\n");
}

export function useProjectExport() {
  async function exportProject(project: StarterProjectRecord) {
    const date = new Date().toLocaleDateString(locale);
    const sections: string[] = [
      `# ${project.title}`,
      `> ${project.prompt}`,
      `\n_${t("exportedOn", { date })}_\n`,
      "---",
    ];

    for (const { key, label } of documents) {
      const raw = project[key];
      if (raw) sections.push(artifactToMarkdown(raw, t(label)));
    }

    const epics = await starterProjectDB.starterProjectEpics.where("projectId").equals(project.id).toArray();

    if (epics.length > 0) {
      const allStories = await starterProjectDB.starterProjectUserStories
        .where("epicId")
        .anyOf(epics.map((e) => e.id))
        .toArray();
      const userStoriesByEpic = new Map<string, StarterProjectUserStoryRecord[]>();
      for (const story of allStories) {
        const list = userStoriesByEpic.get(story.epicId) ?? [];
        list.push(story);
        userStoriesByEpic.set(story.epicId, list);
      }
      sections.push(epicsToMarkdown(epics, userStoriesByEpic));
    }

    downloadText(sections.join("\n\n"), `${project.title.replace(/[^a-z0-9]/gi, "_")}.md`, "text/markdown");
  }

  return { exportProject };
}
