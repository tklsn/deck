<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import Input from "#fobos-components/Input.vue";
import Textarea from "#fobos-components/Textarea.vue";
import ProviderModelSelect from "@/components/ProviderModelSelect.vue";
import { createLLMProvider, type ProviderId } from "@/core/adapters/LLMsManagement/providers";
import { useLiveQuery } from "@/core/composables/useLiveQuery";
import { starterProjectDB } from "@/core/database/StarterProjectDB";
import { getApiKey, getBaseUrl } from "@/core/services/provider_settings";
import { suggestProjectTitle } from "@/core/services/project_title";
import { StarterProjectService } from "@/core/services/starter_project";
import { providerLabel, t } from "@/lib/i18n";

const router = useRouter();
const count = useLiveQuery(() => starterProjectDB.starterProjects.where("userId").equals("local").count(), null);
const next = ref(false);
const ideaStep = computed(() => count.value !== null && (count.value > 0 || next.value));
const change = ref(false);
const detecting = ref(true);
const provider = ref<ProviderId | "">("");
const model = ref("");
const title = ref("");
const prompt = ref("");
const lang = ref("pt-BR");
const submitting = ref(false);
const error = ref("");
const ready = computed(() => Boolean(provider.value && model.value.trim() && !detecting.value));
const service = new StarterProjectService();

async function submit() {
  const selected = provider.value;
  if (!selected || !ready.value || submitting.value || prompt.value.trim().length < 3) return;
  submitting.value = true;
  error.value = "";
  const input = { prompt: prompt.value.trim(), model: model.value.trim(), lang: lang.value };
  try {
    const projectTitle = title.value.trim() || await suggestProjectTitle(
      createLLMProvider(selected, {
        apiKey: getApiKey(selected),
        baseURL: getBaseUrl(selected),
        fetch: (request, options) => {
          const timeout = AbortSignal.timeout(10000);
          const signal = options?.signal ? AbortSignal.any([timeout, options.signal]) : timeout;
          return fetch(request, { ...options, signal });
        },
      }),
      input.model, input.prompt, input.lang,
    ).catch(() => input.prompt.slice(0, 100));
    const project = await service.createProject({ ...input, userId: "local", provider: selected, title: projectTitle });
    await router.push(`/project/${project.id}`);
  } catch {
    error.value = t("createError");
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <section v-if="count !== null" class="mx-auto w-full max-w-2xl p-6">
    <form class="space-y-5" @submit.prevent="submit">
      <div v-if="ideaStep" class="space-y-4">
        <label class="grid gap-2 text-sm font-medium">
          {{ t('describeIdea') }}
          <Textarea class="deck-fobos-muted" v-model="prompt" required minlength="3" rows="7" :placeholder="t('ideaPlaceholder')" />
        </label>
        <label class="grid gap-2 text-sm font-medium">
          {{ t('optionalTitle') }}
          <Input class="deck-fobos-muted" v-model="title" maxlength="100" />
        </label>
        <label class="flex items-center gap-3 text-sm">
          {{ t('documentLanguage') }}
          <select v-model="lang" class="rounded-md border bg-background px-2 py-1">
            <option value="pt-BR">{{ t('portuguese') }}</option>
            <option value="en">{{ t('english') }}</option>
          </select>
        </label>
      </div>
      <h2 v-else class="text-lg font-semibold">{{ t('chooseAI') }}</h2>
      <div class="rounded-lg border p-4">
        <div v-if="ideaStep && ready" class="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>{{ provider && providerLabel(provider) }} · {{ model }}</span>
          <Button variant="outline" size="sm" type="button" :aria-expanded="change" @click="change = !change">{{ t('changeModel') }}</Button>
        </div>
        <div v-show="!ideaStep || change || !ready" class="space-y-3">
          <ProviderModelSelect v-model:provider="provider" v-model:model="model" v-model:detecting="detecting" auto-detect />
          <Button as-child variant="link"><RouterLink to="/settings">{{ t('providers') }}</RouterLink></Button>
        </div>
      </div>
      <p v-if="error" role="alert" class="text-danger">{{ error }}</p>
      <div class="flex gap-2">
        <Button as-child variant="outline"><RouterLink to="/">{{ t('cancel') }}</RouterLink></Button>
        <Button v-if="!ideaStep" type="button" :disabled="!ready" @click="next = true">{{ t('continue') }}</Button>
        <Button v-else type="submit" :disabled="!ready || submitting">{{ t(submitting ? 'creating' : 'createProject') }}</Button>
      </div>
    </form>
  </section>
</template>
