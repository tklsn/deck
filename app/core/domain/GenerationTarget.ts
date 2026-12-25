import type { ArtifactKind } from "@tklsn/generation-core";

/** Artefato a refazer. Sem `epicId`, um passo por épico é refeito em todos. */
export interface GenerationTarget {
  kind: ArtifactKind;
  epicId?: string;
}
