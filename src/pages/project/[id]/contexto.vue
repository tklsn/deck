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
import { Separator } from "@/components/ui/separator";
import { Icon } from "@iconify/vue";
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useLiveQuery } from "../../../core/composables/useLiveQuery";
import {
  addContextFilesViaDialog,
  contextFileHasText,
  listContextFiles,
  removeContextFile,
} from "../../../core/services/context_files";
import { RepositoryService } from "../../../core/services/repositories";

const route = useRoute();
const router = useRouter();
const id = String((route.params as Record<string, string>).id);

const repoService = new RepositoryService();

const files = useLiveQuery(() => listContextFiles(id), []);
const repositories = useLiveQuery(() => repoService.list(id), []);

const busy = ref(false);
const message = ref<string | null>(null);
const error = ref<string | null>(null);

async function run(action: () => Promise<string>) {
  busy.value = true;
  error.value = null;
  message.value = null;
  try {
    message.value = await action();
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}

async function addFiles() {
  await run(async () => {
    const added = await addContextFilesViaDialog(id);
    return added
      ? `${added} arquivo(s) adicionados ao contexto.`
      : "Nenhum arquivo novo (já conhecidos ou seleção cancelada).";
  });
}

async function removeFile(fileId: string) {
  await run(async () => {
    await removeContextFile(fileId);
    return "Arquivo removido.";
  });
}

async function linkLocal() {
  await run(async () => {
    const repo = await repoService.linkLocalFolder(id);
    return repo ? `Repositório "${repo.name}" vinculado.` : "Seleção cancelada.";
  });
}

// ─── clone dialog ─────────────────────────────────────────────────────────────

const showClone = ref(false);
const cloneUrl = ref("");
const cloneBranch = ref("");
const cloneToken = ref("");
const cloning = ref(false);

async function doClone() {
  cloning.value = true;
  error.value = null;
  try {
    const repo = await repoService.clone({
      projectId: id,
      url: cloneUrl.value.trim(),
      branch: cloneBranch.value.trim(),
      token: cloneToken.value.trim(),
    });
    showClone.value = false;
    cloneUrl.value = "";
    cloneBranch.value = "";
    cloneToken.value = "";
    message.value = `Repositório "${repo.name}" clonado. Use "Importar docs" para trazê-lo ao contexto.`;
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    cloning.value = false;
  }
}

function syncRepo(repositoryId: string) {
  return run(async () => {
    await repoService.sync(repositoryId);
    return "Branch atualizada (git pull).";
  });
}

function ingestDocs(repositoryId: string) {
  return run(async () => {
    const result = await repoService.ingestDocs(repositoryId);
    return `${result.added} documento(s) importados, ${result.updated} atualizados.`;
  });
}

function commitDeck(repositoryId: string, repoName: string) {
  if (
    !window.confirm(
      `Gerar os arquivos do deck em docs/deck/ e commitar no repositorio "${repoName}"?\n\n(O push continua sendo manual, feito por voce.)`,
    )
  ) {
    return Promise.resolve();
  }
  return run(async () => {
    const result = await repoService.commitDeck(repositoryId);
    return result.hash
      ? `Deck commitado: ${result.files.join(", ")} (commit ${result.hash.slice(0, 7)})`
      : "Sem alteracoes — o deck ja estava atualizado no repo.";
  });
}

function removeRepo(repositoryId: string) {
  if (!window.confirm("Desvincular repositório e remover seus documentos do contexto?")) {
    return Promise.resolve();
  }
  return run(async () => {
    await repoService.remove(repositoryId);
    return "Repositório desvinculado.";
  });
}

const logFor = ref<{ repoName: string; entries: Array<{ hash: string; message: string; author: string; date: string }> } | null>(null);

function showLog(repositoryId: string, repoName: string) {
  return run(async () => {
    const entries = await repoService.log(repositoryId, 20);
    logFor.value = { repoName, entries };
    return "";
  });
}

function formatSize(bytes?: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const isDesktop = ref(true);
onMounted(() => {
  isDesktop.value = typeof window !== "undefined" && !!window.deckFs;
});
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
          <BreadcrumbLink class="cursor-pointer" @click="router.push(`/project/${id}`)">Projeto</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>Contexto & Git</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>

    <div class="flex items-start justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold">Contexto & Git</h1>
        <p class="text-sm text-muted-foreground mt-1">
          Documentos e repositórios aqui anexados alimentam a geração de artefatos
          (recuperação por relevância — BM25) e a rastreabilidade.
        </p>
      </div>
    </div>

    <p v-if="!isDesktop" class="text-sm text-amber-600">
      Arquivos e git exigem o aplicativo desktop (Electron).
    </p>

    <div v-if="message" class="rounded-md border bg-muted/40 px-4 py-2 text-sm">{{ message }}</div>
    <div v-if="error" class="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm text-destructive">{{ error }}</div>

    <!-- Context files -->
    <section class="flex flex-col gap-3">
      <div class="flex items-center justify-between">
        <h2 class="text-lg font-semibold flex items-center gap-2">
          <Icon icon="lucide:paperclip" class="h-4 w-4" />
          Arquivos de contexto ({{ files?.length ?? 0 }})
        </h2>
        <Button size="sm" :disabled="busy || !isDesktop" @click="addFiles">
          <Icon icon="lucide:upload" />
          Adicionar arquivos
        </Button>
      </div>

      <p v-if="!files?.length" class="text-sm text-muted-foreground">
        Nenhum arquivo ainda. Adicione especificações, transcrições de reunião,
        contratos de API — PDFs e texto puro são suportados.
      </p>

      <div class="flex flex-col gap-2">
        <div
          v-for="file in files"
          :key="file.id"
          class="flex items-center justify-between gap-3 rounded-lg border bg-card px-4 py-2.5"
        >
          <div class="flex items-center gap-3 min-w-0">
            <Icon
              :icon="file.kind === 'repository' ? 'lucide:git-branch' : 'lucide:file-text'"
              class="h-4 w-4 shrink-0 text-muted-foreground"
            />
            <span class="truncate text-sm">{{ file.name }}</span>
            <Badge v-if="!contextFileHasText(file)" variant="destructive" class="text-[10px] shrink-0">
              sem texto extraído
            </Badge>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span class="text-xs text-muted-foreground">{{ formatSize(file.size) }}</span>
            <Button variant="ghost" size="sm" @click="removeFile(file.id)">
              <Icon icon="lucide:trash-2" class="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </section>

    <Separator />

    <!-- Repositories -->
    <section class="flex flex-col gap-3">
      <div class="flex items-center justify-between">
        <h2 class="text-lg font-semibold flex items-center gap-2">
          <Icon icon="lucide:git-repository" class="h-4 w-4" />
          Repositórios Git ({{ repositories?.length ?? 0 }})
        </h2>
        <div class="flex gap-2">
          <Button variant="outline" size="sm" :disabled="busy || !isDesktop" @click="linkLocal">
            <Icon icon="lucide:folder-search" />
            Vincular pasta local
          </Button>
          <Button size="sm" :disabled="!isDesktop" @click="showClone = true">
            <Icon icon="lucide:git-branch-plus" />
            Clonar repositório
          </Button>
        </div>
      </div>

      <p v-if="!repositories?.length" class="text-sm text-muted-foreground">
        Nenhum repositório vinculado. Ao vincular, use commits/branches com
        códigos de requisito (ex.: "REQ-12") na mensagem para rastreabilidade.
      </p>

      <div class="flex flex-col gap-2">
        <div
          v-for="repo in repositories"
          :key="repo.id"
          class="flex flex-col gap-2 rounded-lg border bg-card px-4 py-3"
        >
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <Icon icon="lucide:git-commit-horizontal" class="h-4 w-4 shrink-0 text-muted-foreground" />
              <div class="min-w-0">
                <span class="text-sm font-medium">{{ repo.name }}</span>
                <span v-if="repo.branch" class="ml-2 font-mono text-xs text-muted-foreground">{{ repo.branch }}</span>
                <p v-if="repo.remoteUrl" class="truncate text-xs text-muted-foreground">{{ repo.remoteUrl }}</p>
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <Button variant="outline" size="sm" :disabled="busy" @click="syncRepo(repo.id)">
                <Icon icon="lucide:refresh-cw" class="h-3.5 w-3.5" />
                Pull
              </Button>
              <Button variant="outline" size="sm" :disabled="busy" @click="ingestDocs(repo.id)">
                <Icon icon="lucide:file-down" class="h-3.5 w-3.5" />
                Importar docs
              </Button>
              <Button variant="outline" size="sm" :disabled="busy" @click="commitDeck(repo.id, repo.name)">
                <Icon icon="lucide:git-commit-horizontal" class="h-3.5 w-3.5" />
                Exportar deck
              </Button>
              <Button variant="ghost" size="sm" :disabled="busy" @click="showLog(repo.id, repo.name)" title="Commits recentes">
                <Icon icon="lucide:history" class="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="sm" @click="removeRepo(repo.id)" title="Desvincular">
                <Icon icon="lucide:trash-2" class="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <p v-if="repo.lastSyncAt" class="text-[10px] text-muted-foreground">
            Sincronizado em {{ new Date(repo.lastSyncAt).toLocaleString("pt-BR") }}
          </p>
        </div>
      </div>
    </section>

    <!-- Commit log dialog -->
    <Dialog :open="!!logFor" @update:open="logFor = null">
      <DialogContent class="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Commits — {{ logFor?.repoName }}</DialogTitle>
          <DialogDescription>Commits recentes na branch atual.</DialogDescription>
        </DialogHeader>
        <div class="flex flex-col gap-1 max-h-[50vh] overflow-y-auto">
          <div
            v-for="entry in logFor?.entries ?? []"
            :key="entry.hash"
            class="flex items-baseline gap-2 rounded px-2 py-1.5 hover:bg-muted/50 text-xs"
          >
            <span class="font-mono text-muted-foreground shrink-0">{{ entry.hash.slice(0, 7) }}</span>
            <span class="flex-1 truncate">{{ entry.message }}</span>
            <span class="text-muted-foreground shrink-0">{{ entry.author }}</span>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    <!-- Clone dialog -->
    <Dialog v-model:open="showClone">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Clonar repositório</DialogTitle>
          <DialogDescription>
            O clone fica na pasta de dados do app, isolado por projeto. Tokens
            HTTPS são criptografados no chaveiro e nunca gravados em disco.
          </DialogDescription>
        </DialogHeader>
        <div class="flex flex-col gap-3">
          <div class="flex flex-col gap-1.5">
            <Label class="text-xs">URL (https ou ssh)</Label>
            <Input v-model="cloneUrl" placeholder="https://github.com/empresa/produto.git" class="font-mono text-xs" />
          </div>
          <div class="flex flex-col gap-1.5">
            <Label class="text-xs">Branch (opcional)</Label>
            <Input v-model="cloneBranch" placeholder="main" class="font-mono text-xs" />
          </div>
          <div class="flex flex-col gap-1.5">
            <Label class="text-xs">Token de acesso (privados HTTPS)</Label>
            <Input v-model="cloneToken" type="password" placeholder="ghp_..." />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" :disabled="cloning" @click="showClone = false">Cancelar</Button>
          <Button :disabled="cloning || !cloneUrl.trim()" @click="doClone">
            <Icon :icon="cloning ? 'lucide:loader' : 'lucide:download'" :class="cloning ? 'animate-spin' : ''" />
            {{ cloning ? "Clonando..." : "Clonar" }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
