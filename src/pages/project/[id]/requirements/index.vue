<script setup lang="ts">
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Icon } from "@iconify/vue";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useLiveQuery } from "../../../../core/composables/useLiveQuery";
import { starterProjectDB } from "../../../../core/database/StarterProjectDB";
import {
  REQUIREMENT_CATEGORIES,
  REQUIREMENT_PRIORITIES,
  REQUIREMENT_STATUSES,
  type Requirement,
  type RequirementCategory,
  type RequirementPriority,
  type RequirementStatus,
} from "../../../../core/domain/Requirement/Requirement";
import { RequirementsService } from "../../../../core/services/requirements";
import {
  BaselineService,
  type BaselineDiff,
} from "../../../../core/services/baselines";
import type { BaselineRecord } from "../../../../core/database/StarterProjectDB";

const route = useRoute();
const router = useRouter();
const id = String((route.params as Record<string, string>).id);

const service = new RequirementsService();
const baselineService = new BaselineService();

const CATEGORY_LABELS: Record<RequirementCategory, string> = {
  functional: "Funcional",
  non_functional: "Não funcional",
  interface: "Interface",
  quality: "Qualidade",
  constraint: "Restrição",
  custom: "Personalizado",
};

const CATEGORY_CODE_PREFIX: Record<RequirementCategory, string> = {
  functional: "RF",
  non_functional: "RNF",
  interface: "RI",
  quality: "RA",
  constraint: "RC",
  custom: "REQ",
};

const PRIORITY_LABELS: Record<RequirementPriority, string> = {
  must: "Must (essencial)",
  should: "Should (importante)",
  could: "Could (desejável)",
  wont: "Won't (fora do escopo)",
};

const STATUS_LABELS: Record<RequirementStatus, string> = {
  DRAFT: "Rascunho",
  IN_REVIEW: "Em revisão",
  APPROVED: "Aprovado",
  IN_DEVELOPMENT: "Em desenvolvimento",
  VERIFIED: "Verificado",
  OBSOLETE: "Obsoleto",
};

const STATUS_VARIANT: Record<RequirementStatus, "default" | "secondary" | "outline" | "destructive"> = {
  DRAFT: "outline",
  IN_REVIEW: "secondary",
  APPROVED: "default",
  IN_DEVELOPMENT: "default",
  VERIFIED: "default",
  OBSOLETE: "destructive",
};

const requirements = useLiveQuery(
  () => service.listByProject(id),
  [],
);

const links = useLiveQuery(() => service.listLinks(id), []);

const epics = useLiveQuery(
  () => starterProjectDB.starterProjectEpics.where("projectId").equals(id).toArray(),
  [],
);

const userStories = useLiveQuery(
  async () => {
    const epicIds = (await starterProjectDB.starterProjectEpics
      .where("projectId")
      .equals(id)
      .toArray())
      .map((e) => e.id);
    if (!epicIds.length) return [];
    return starterProjectDB.starterProjectUserStories
      .where("epicId")
      .anyOf(epicIds)
      .toArray();
  },
  [],
);

const requirementDocumentReady = useLiveQuery(
  async () => {
    const status = await starterProjectDB.starterProjectStatuses
      .where("projectId")
      .equals(id)
      .first();
    return status?.requirementDocument === "SUCCESS";
  },
  false,
);

const coverageByRequirement = computed(() => {
  const map: Record<string, { epicIds: string[]; storyIds: string[] }> = {};
  for (const requirement of requirements.value ?? []) {
    map[requirement.id!] = { epicIds: [], storyIds: [] };
  }
  for (const link of links.value ?? []) {
    if (link.kind !== "implements" || link.toType !== "requirement") continue;
    const entry = map[link.toId];
    if (!entry) continue;
    if (link.fromType === "epic") entry.epicIds.push(link.fromId);
    if (link.fromType === "userStory") entry.storyIds.push(link.fromId);
  }
  return map;
});

const coverageStats = computed(() => {
  const items = requirements.value ?? [];
  const covered = items.filter((r) => {
    const c = coverageByRequirement.value[r.id!];
    return c && (c.epicIds.length > 0 || c.storyIds.length > 0);
  }).length;
  return { total: items.length, covered };
});

// ─── baselines ──────────────────────────────────────────────────────────────

const baselines = useLiveQuery(
  () => baselineService.list(id),
  [],
);
const baselineName = ref("");
const creatingBaseline = ref(false);
const baselineError = ref<string | null>(null);

async function createBaseline() {
  creatingBaseline.value = true;
  baselineError.value = null;
  try {
    await baselineService.create(id, baselineName.value);
    baselineName.value = "";
  } catch (e) {
    baselineError.value = (e as Error).message;
  } finally {
    creatingBaseline.value = false;
  }
}

async function removeBaseline(baselineId: string) {
  if (!window.confirm("Excluir este baseline?")) return;
  await baselineService.remove(baselineId);
}

const showDiff = ref(false);
const diffBaseline = ref<BaselineRecord | null>(null);
const diffResult = ref<BaselineDiff | null>(null);

async function openDiff(baseline: BaselineRecord) {
  diffBaseline.value = baseline;
  diffResult.value = await baselineService.diff(baseline.id);
  showDiff.value = true;
}

const FIELD_LABELS: Record<string, string> = {
  description: "descrição",
  title: "título",
  priority: "prioridade",
  status: "status",
  category: "categoria",
  rationale: "justificativa",
};

// ─── extraction ─────────────────────────────────────────────────────────────

const extracting = ref(false);
const extractMessage = ref<string | null>(null);

async function extractNow() {
  extracting.value = true;
  extractMessage.value = null;
  try {
    const result = await service.extractAndLink(id);
    extractMessage.value = `${result.requirements.length} requisitos no documento; ${result.createdLinks} vínculos automáticos criados.`;
  } catch (e) {
    extractMessage.value = `Falha ao extrair: ${(e as Error).message}`;
  } finally {
    extracting.value = false;
  }
}

// ─── create/edit dialog ─────────────────────────────────────────────────────

type FormState = Requirement & { id?: string };

const emptyForm = (): FormState => ({
  projectId: id,
  code: "",
  title: "",
  description: "",
  category: "functional",
  priority: "should",
  status: "DRAFT",
  version: 1,
});

const showEditor = ref(false);
const isEditing = ref(false);
const form = ref<FormState>(emptyForm());
const saving = ref(false);
const editorError = ref<string | null>(null);

function openCreate() {
  form.value = emptyForm();
  isEditing.value = false;
  editorError.value = null;
  showEditor.value = true;
  void suggestCode();
}

function openEdit(requirement: Requirement) {
  form.value = { ...requirement };
  isEditing.value = true;
  editorError.value = null;
  showEditor.value = true;
}

async function suggestCode() {
  if (isEditing.value) return;
  const prefix = CATEGORY_CODE_PREFIX[form.value.category as RequirementCategory];
  form.value.code = await service.nextCode(id, prefix);
}

async function saveRequirement() {
  saving.value = true;
  editorError.value = null;
  try {
    const payload = {
      projectId: id,
      code: form.value.code.trim(),
      title: form.value.title.trim() || form.value.description.slice(0, 110),
      description: form.value.description.trim(),
      category: form.value.category as RequirementCategory,
      priority: form.value.priority as RequirementPriority,
      status: form.value.status as RequirementStatus,
      rationale: form.value.rationale?.trim() || undefined,
    };
    if (!payload.code || !payload.description) {
      throw new Error("Código e descrição são obrigatórios.");
    }
    if (isEditing.value && form.value.id) {
      await service.update({ ...payload, id: form.value.id, version: form.value.version });
    } else {
      await service.create({ ...payload, source: "manual" });
    }
    showEditor.value = false;
  } catch (e) {
    editorError.value = (e as Error).message;
  } finally {
    saving.value = false;
  }
}

async function removeRequirement(requirement: Requirement) {
  if (!window.confirm(`Excluir o requisito ${requirement.code}?`)) return;
  await service.remove(requirement.id!);
}

// ─── link dialog ────────────────────────────────────────────────────────────

const showLinkDialog = ref(false);
const linkTarget = ref<Requirement | null>(null);

function openLinkDialog(requirement: Requirement) {
  linkTarget.value = requirement;
  showLinkDialog.value = true;
}

function isLinked(requirement: Requirement, entityType: "epic" | "userStory", entityId: string): boolean {
  return (links.value ?? []).some(
    (l) =>
      l.kind === "implements" &&
      l.toType === "requirement" &&
      l.toId === requirement.id &&
      l.fromType === entityType &&
      l.fromId === entityId,
  );
}

function linkedRequirementIds(entityType: "epic" | "userStory", entityId: string): string[] {
  return (links.value ?? [])
    .filter(
      (l) =>
        l.kind === "implements" &&
        l.toType === "requirement" &&
        l.fromType === entityType &&
        l.fromId === entityId,
    )
    .map((l) => l.toId);
}

async function toggleLink(
  requirement: Requirement,
  entityType: "epic" | "userStory",
  entityId: string,
) {
  const existing = (links.value ?? []).find(
    (l) =>
      l.kind === "implements" &&
      l.toType === "requirement" &&
      l.toId === requirement.id &&
      l.fromType === entityType &&
      l.fromId === entityId,
  );
  if (existing) {
    await service.unlink(existing.id!);
    return;
  }
  await service.link({
    projectId: id,
    fromType: entityType,
    fromId: entityId,
    toType: "requirement",
    toId: requirement.id!,
    kind: "implements",
  });
}

const epicName = (epicId: string) =>
  (epics.value ?? []).find((e) => e.id === epicId)?.name ?? "Épico";
const storyTitle = (storyId: string) => {
  const story = (userStories.value ?? []).find((s) => s.id === storyId);
  return story ? `${story.title}` : "História";
};
</script>

<template>
  <div class="container mx-auto flex flex-col gap-5 py-5 px-4">
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink class="cursor-pointer" @click="router.push('/')">Projetos</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbLink class="cursor-pointer" @click="router.push(`/project/${id}`)">
            Projeto
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>Requisitos</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>

    <div class="flex items-start justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold">Requisitos</h1>
        <p class="text-sm text-muted-foreground mt-1">
          {{ coverageStats.covered }}/{{ coverageStats.total }} cobertos por épicos/histórias
        </p>
      </div>
      <div class="flex gap-2 shrink-0">
        <Button v-if="requirementDocumentReady" variant="outline" size="sm" :disabled="extracting" @click="extractNow">
          <Icon :icon="extracting ? 'lucide:loader' : 'lucide:wand-2'" :class="extracting ? 'animate-spin' : ''" />
          {{ extracting ? "Extraindo..." : "Extrair do documento" }}
        </Button>
        <Button size="sm" @click="openCreate">
          <Icon icon="lucide:plus" />
          Novo requisito
        </Button>
      </div>
    </div>

    <p v-if="extractMessage" class="text-xs text-muted-foreground">{{ extractMessage }}</p>

    <Tabs default-value="list">
      <TabsList>
        <TabsTrigger value="list">Lista</TabsTrigger>
        <TabsTrigger value="matrix">Matriz de rastreabilidade</TabsTrigger>
        <TabsTrigger value="baselines">Baselines</TabsTrigger>
      </TabsList>

      <!-- LIST TAB -->
      <TabsContent value="list" class="flex flex-col gap-2 mt-4">
        <p v-if="!requirements?.length" class="text-sm text-muted-foreground py-10 text-center">
          Nenhum requisito ainda. Gere o Documento de Requisitos e clique em
          <strong>Extrair do documento</strong>, ou cadastre manualmente.
        </p>

        <div
          v-for="requirement in requirements"
          :key="requirement.id"
          class="rounded-xl border bg-card p-4 flex flex-col gap-2"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-mono text-xs font-semibold bg-muted px-1.5 py-0.5 rounded">
                {{ requirement.code }}
              </span>
              <Badge :variant="STATUS_VARIANT[requirement.status]" class="text-[10px]">
                {{ STATUS_LABELS[requirement.status] }}
              </Badge>
              <Badge variant="outline" class="text-[10px]">
                {{ CATEGORY_LABELS[requirement.category] }}
              </Badge>
              <Badge variant="secondary" class="text-[10px]">
                {{ PRIORITY_LABELS[requirement.priority] }}
              </Badge>
              <span class="text-[10px] text-muted-foreground">v{{ requirement.version }}</span>
            </div>
            <div class="flex gap-1 shrink-0">
              <Button variant="ghost" size="sm" @click="openEdit(requirement)" title="Editar">
                <Icon icon="lucide:pencil" class="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="sm" @click="removeRequirement(requirement)" title="Excluir">
                <Icon icon="lucide:trash-2" class="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <p class="text-sm">{{ requirement.description }}</p>

          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 flex-wrap text-xs text-muted-foreground">
              <template v-if="coverageByRequirement[requirement.id!]?.epicIds.length || coverageByRequirement[requirement.id!]?.storyIds.length">
                <Icon icon="lucide:link-2" class="h-3 w-3" />
                <Badge v-for="epicId in coverageByRequirement[requirement.id!].epicIds" :key="epicId" variant="outline" class="text-[10px]">
                  {{ epicName(epicId) }}
                </Badge>
                <span>{{ coverageByRequirement[requirement.id!].storyIds.length }} história(s)</span>
              </template>
              <span v-else class="text-amber-600 dark:text-amber-500 flex items-center gap-1">
                <Icon icon="lucide:unlink" class="h-3 w-3" /> sem cobertura
              </span>
            </div>
            <Button variant="outline" size="sm" @click="openLinkDialog(requirement)">
              <Icon icon="lucide:link" class="h-3.5 w-3.5" />
              Vincular
            </Button>
          </div>
        </div>
      </TabsContent>

      <!-- BASELINES TAB -->
      <TabsContent value="baselines" class="flex flex-col gap-3 mt-4">
        <div class="flex gap-2 items-start">
          <Input
            v-model="baselineName"
            placeholder="Nome do baseline (ex.: Versão 1.0 aprovada)"
            class="max-w-xs"
          />
          <Button size="sm" :disabled="creatingBaseline" @click="createBaseline">
            <Icon icon="lucide:camera" class="h-3.5 w-3.5" />
            {{ creatingBaseline ? "Salvando..." : "Congelar estado atual" }}
          </Button>
        </div>
        <p v-if="baselineError" class="text-xs text-destructive">{{ baselineError }}</p>
        <p class="text-xs text-muted-foreground">
          Um baseline congela os requisitos (código, conteúdo e status) para
          comparação futura. Requisito que mudar de código é tratado como
          adição + remoção.
        </p>

        <p v-if="!baselines?.length" class="text-sm text-muted-foreground py-6 text-center">
          Nenhum baseline ainda.
        </p>
        <div class="flex flex-col gap-2">
          <div
            v-for="baseline in baselines"
            :key="baseline.id"
            class="flex items-center justify-between gap-3 rounded-lg border bg-card px-4 py-2.5"
          >
            <div class="min-w-0">
              <span class="text-sm font-medium">{{ baseline.name }}</span>
              <p class="text-xs text-muted-foreground">
                {{ baseline.requirements.length }} requisitos ·
                {{ baseline.epicCount }} épicos ·
                {{ baseline.storyCount }} histórias ·
                {{ baseline.createdAt ? new Date(baseline.createdAt).toLocaleString("pt-BR") : "" }}
              </p>
            </div>
            <div class="flex gap-1 shrink-0">
              <Button variant="outline" size="sm" @click="openDiff(baseline)">
                <Icon icon="lucide:git-compare-arrows" class="h-3.5 w-3.5" />
                Diff
              </Button>
              <Button variant="ghost" size="sm" @click="removeBaseline(baseline.id)">
                <Icon icon="lucide:trash-2" class="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </TabsContent>

      <!-- MATRIX TAB -->
      <TabsContent value="matrix" class="mt-4">
        <p v-if="!requirements?.length || !epics?.length" class="text-sm text-muted-foreground py-10 text-center">
          Gere épicos e extraia requisitos para visualizar a matriz.
        </p>
        <div v-else class="overflow-x-auto rounded-xl border">
          <table class="w-full text-xs">
            <thead>
              <tr class="border-b bg-muted/40">
                <th class="p-3 text-left font-medium sticky left-0 bg-muted/40 min-w-40">Requisito</th>
                <th v-for="epic in epics" :key="epic.id" class="p-3 text-left font-medium min-w-36">
                  {{ epic.name }}
                </th>
                <th class="p-3 text-left font-medium">Cobertura</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="requirement in requirements" :key="requirement.id" class="border-b last:border-b-0">
                <td class="p-3 sticky left-0 bg-card">
                  <span class="font-mono font-semibold">{{ requirement.code }}</span>
                  <span class="block text-muted-foreground truncate max-w-40">{{ requirement.title }}</span>
                </td>
                <td v-for="epic in epics" :key="epic.id" class="p-3 text-center">
                  <Icon
                    v-if="isLinked(requirement, 'epic', epic.id!)"
                    icon="lucide:check-circle-2"
                    class="h-4 w-4 inline text-emerald-500"
                  />
                  <span v-else-if="linkedRequirementIds('epic', epic.id!).length === 0" class="text-muted-foreground/30">—</span>
                  <span v-else class="text-muted-foreground/30">·</span>
                </td>
                <td class="p-3">
                  <Badge :variant="(coverageByRequirement[requirement.id!]?.storyIds.length || coverageByRequirement[requirement.id!]?.epicIds.length) ? 'default' : 'destructive'" class="text-[10px]">
                    {{ (coverageByRequirement[requirement.id!]?.storyIds.length || coverageByRequirement[requirement.id!]?.epicIds.length) ? 'Coberto' : 'Descoberto' }}
                  </Badge>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </TabsContent>
    </Tabs>

    <!-- BASELINE DIFF DIALOG -->
    <Dialog v-model:open="showDiff">
      <DialogContent class="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Diff — {{ diffBaseline?.name }}</DialogTitle>
          <DialogDescription>
            Estado atual dos requisitos comparado ao baseline congelado em
            {{ diffBaseline?.createdAt ? new Date(diffBaseline.createdAt).toLocaleDateString("pt-BR") : "" }}.
          </DialogDescription>
        </DialogHeader>

        <div v-if="diffResult" class="flex flex-col gap-4 max-h-[60vh] overflow-y-auto text-sm">
          <div class="flex gap-2 flex-wrap text-xs">
            <Badge variant="outline">+{{ diffResult.added.length }} adicionados</Badge>
            <Badge variant="destructive">-{{ diffResult.removed.length }} removidos</Badge>
            <Badge variant="secondary">~{{ diffResult.changed.length }} alterados</Badge>
            <Badge variant="default">{{ diffResult.unchanged }} inalterados</Badge>
          </div>

          <div v-if="diffResult.added.length" class="flex flex-col gap-1">
            <Label class="text-xs">Adicionados</Label>
            <p v-for="r in diffResult.added" :key="r.code" class="text-xs">
              <span class="font-mono text-emerald-600">{{ r.code }}</span> {{ r.title }}
            </p>
          </div>

          <div v-if="diffResult.removed.length" class="flex flex-col gap-1">
            <Label class="text-xs">Removidos</Label>
            <p v-for="r in diffResult.removed" :key="r.code" class="text-xs line-through opacity-70">
              {{ r.code }} {{ r.title }}
            </p>
          </div>

          <div v-if="diffResult.changed.length" class="flex flex-col gap-1">
            <Label class="text-xs">Alterados</Label>
            <p v-for="entry in diffResult.changed" :key="entry.code" class="text-xs">
              <span class="font-mono text-amber-600">{{ entry.code }}</span>
              campos: {{ entry.fields.map((field) => FIELD_LABELS[field] ?? field).join(", ") }}
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button @click="showDiff = false">Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- EDITOR DIALOG -->
    <Dialog v-model:open="showEditor">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{{ isEditing ? `Editar ${form.code}` : "Novo requisito" }}</DialogTitle>
          <DialogDescription>
            Requisitos são versionados automaticamente a cada edição.
          </DialogDescription>
        </DialogHeader>

        <div class="flex flex-col gap-4">
          <div class="grid grid-cols-2 gap-3">
            <div class="flex flex-col gap-1.5">
              <Label class="text-xs">Categoria</Label>
              <Select v-model="form.category" @update:model-value="suggestCode">
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="category in REQUIREMENT_CATEGORIES" :key="category" :value="category">
                    {{ CATEGORY_LABELS[category] }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div class="flex flex-col gap-1.5">
              <Label class="text-xs">Código</Label>
              <Input v-model="form.code" class="font-mono text-xs" placeholder="RF-1" />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div class="flex flex-col gap-1.5">
              <Label class="text-xs">Prioridade (MoSCoW)</Label>
              <Select v-model="form.priority">
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="priority in REQUIREMENT_PRIORITIES" :key="priority" :value="priority">
                    {{ PRIORITY_LABELS[priority] }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div class="flex flex-col gap-1.5">
              <Label class="text-xs">Status</Label>
              <Select v-model="form.status">
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="status in REQUIREMENT_STATUSES" :key="status" :value="status">
                    {{ STATUS_LABELS[status] }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div class="flex flex-col gap-1.5">
            <Label class="text-xs">Descrição</Label>
            <Textarea v-model="form.description" rows="4" placeholder="O sistema deve..." />
          </div>

          <div class="flex flex-col gap-1.5">
            <Label class="text-xs">Justificativa / origem (opcional)</Label>
            <Input v-model="form.rationale" placeholder="ex.: exigência LGPD, demanda do cliente..." />
          </div>

          <p v-if="editorError" class="text-xs text-destructive">{{ editorError }}</p>
        </div>

        <DialogFooter>
          <Button variant="outline" :disabled="saving" @click="showEditor = false">Cancelar</Button>
          <Button :disabled="saving" @click="saveRequirement">
            {{ saving ? "Salvando..." : "Salvar" }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- LINK DIALOG -->
    <Dialog v-model:open="showLinkDialog">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Vincular {{ linkTarget?.code }}</DialogTitle>
          <DialogDescription>
            Marque os épicos e histórias que implementam este requisito.
          </DialogDescription>
        </DialogHeader>

        <div v-if="linkTarget" class="flex flex-col gap-4 max-h-[60vh] overflow-y-auto">
          <div class="flex flex-col gap-2">
            <Label class="text-xs">Épicos</Label>
            <p v-if="!epics?.length" class="text-xs text-muted-foreground">Nenhum épico gerado ainda.</p>
            <button
              v-for="epic in epics"
              :key="epic.id"
              class="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm text-left cursor-pointer hover:bg-muted/50 transition-colors"
              :class="isLinked(linkTarget, 'epic', epic.id!) ? 'border-primary/50 bg-primary/5' : ''"
              @click="toggleLink(linkTarget, 'epic', epic.id!)"
            >
              <Icon
                :icon="isLinked(linkTarget, 'epic', epic.id!) ? 'lucide:check-square' : 'lucide:square'"
                class="h-4 w-4 shrink-0"
                :class="isLinked(linkTarget, 'epic', epic.id!) ? 'text-primary' : 'text-muted-foreground'"
              />
              <span class="truncate">{{ epic.name }}</span>
            </button>
          </div>

          <Separator />

          <div class="flex flex-col gap-2">
            <Label class="text-xs">User Stories</Label>
            <p v-if="!userStories?.length" class="text-xs text-muted-foreground">Nenhuma história gerada ainda.</p>
            <button
              v-for="story in userStories"
              :key="story.id"
              class="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm text-left cursor-pointer hover:bg-muted/50 transition-colors"
              :class="isLinked(linkTarget, 'userStory', story.id!) ? 'border-primary/50 bg-primary/5' : ''"
              @click="toggleLink(linkTarget, 'userStory', story.id!)"
            >
              <Icon
                :icon="isLinked(linkTarget, 'userStory', story.id!) ? 'lucide:check-square' : 'lucide:square'"
                class="h-4 w-4 shrink-0"
                :class="isLinked(linkTarget, 'userStory', story.id!) ? 'text-primary' : 'text-muted-foreground'"
              />
              <span class="truncate">{{ storyTitle(story.id!) }}</span>
            </button>
          </div>
        </div>

        <DialogFooter>
          <Button @click="showLinkDialog = false">Concluir</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
