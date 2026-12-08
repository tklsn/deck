<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Sparkles } from "@lucide/vue";
import AiCard from "@/components/AiCard.vue";
import Button from "#fobos-components/Button.vue";
import Input from "#fobos-components/Input.vue";
import Textarea from "#fobos-components/Textarea.vue";
import { createLLMProvider, isProviderId, type ProviderId } from "@/core/adapters/LLMsManagement/providers";
import { getApiKey, getBaseUrl } from "@/core/services/provider_settings";
import { suggestProjectTitle } from "@/core/services/project_title";
import { StarterProjectService } from "@/core/services/starter_project";
import { t } from "@/lib/i18n";

const router = useRouter();
const { query } = useRoute();
const initialProvider = typeof query.provider === "string" && isProviderId(query.provider) ? query.provider : undefined;
const initialModel = typeof query.model === "string" ? query.model : undefined;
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
    const projectTitle =
      title.value.trim() ||
      (await suggestProjectTitle(
        createLLMProvider(selected, {
          apiKey: getApiKey(selected),
          baseURL: getBaseUrl(selected),
          fetch: (request, options) => {
            const timeout = AbortSignal.timeout(10000);
            const signal = options?.signal ? AbortSignal.any([timeout, options.signal]) : timeout;
            return fetch(request, { ...options, signal });
          },
        }),
        input.model,
        input.prompt,
        input.lang,
      ).catch(() => input.prompt.slice(0, 100)));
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
  <form class="mx-auto w-full max-w-[680px] px-4 pt-14 pb-10" @submit.prevent="submit">
    <h2 id="idea-title" class="font-serif text-[28px] leading-tight">{{ t("whatToBuild") }}</h2>
    <textarea
      v-model="prompt"
      required
      minlength="3"
      aria-labelledby="idea-title"
      class="mt-5 h-[200px] w-full resize-y rounded-md border border-input bg-card p-3 text-sm outline-none focus:border-primary"
      :placeholder="t('ideaPlaceholder')"
    />
    <div class="mt-5 flex flex-wrap gap-4">
      <label class="grid flex-1 gap-2 text-[13px] font-bold">
        {{ t("optionalTitle") }}
        <input
          v-model="title"
          maxlength="100"
          class="h-9 rounded-md border border-input bg-card px-3 text-sm font-normal outline-none focus:border-primary"
          :placeholder="t('titleHint')"
        />
      </label>
      <label class="grid w-56 gap-2 text-[13px] font-bold">
        {{ t("documentLanguage") }}
        <select v-model="lang" class="h-9 rounded-md border border-input bg-card px-3 text-sm font-normal">
          <option value="pt-BR">{{ t("portuguese") }}</option>
          <option value="en">{{ t("english") }}</option>
        </select>
      </label>
    </div>
    <AiCard
      v-model:provider="provider"
      v-model:model="model"
      v-model:detecting="detecting"
      :initial-provider="initialProvider"
      :initial-model="initialModel"
      class="mt-8"
    />
    <p v-if="error" role="alert" class="mt-3 text-sm text-danger">{{ error }}</p>
    <div class="mt-7 flex justify-end">
      <Button
        type="submit"
        class="h-10 w-40 [&_svg]:size-4"
        :disabled="!ready || submitting || prompt.trim().length < 3"
        ><Sparkles />{{ t(submitting ? "creating" : "createProject") }}</Button
      >
    </div>
  </form>
</template>
