<script setup lang="ts">
import { computed } from "vue";
import MarkdownRenderer from "./MarkdownRenderer.vue";
import { parsePartialJson } from "@/core/services/partial_json";
import { fieldLabel } from "@/lib/i18n";
import { itemLabel } from "@/lib/toc";

const props = defineProps<{ content: string }>();

const PRIORITY_CLASS: Record<string, string> = {
  alta: "border-transparent bg-destructive text-white dark:bg-destructive/60",
  média: "border-transparent bg-secondary text-secondary-foreground",
  baixa: "border-transparent bg-primary text-primary-foreground",
};
const BADGE =
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium";
const BADGE_SECONDARY = "border-transparent bg-secondary text-secondary-foreground";
const BADGE_OUTLINE = "border-border text-foreground";

type JsonValue = string | number | boolean | null | JsonValue[] | JsonObject;
interface JsonObject {
  [key: string]: JsonValue;
}

const parsed = computed<JsonObject | null>(() => {
  try {
    const obj = JSON.parse(props.content);
    return typeof obj === "object" && obj !== null && !Array.isArray(obj) ? obj : null;
  } catch {
    // JSON ainda incompleto (streaming): tenta fechar o que estiver aberto.
    return parsePartialJson(props.content) as JsonObject | null;
  }
});

const sectionTitle = computed<string | null>(() => {
  const obj = parsed.value;
  return obj && typeof obj["section_title"] === "string" ? obj["section_title"] : null;
});

const fields = computed(() => {
  const obj = parsed.value;
  if (!obj) return [];
  return Object.entries(obj).filter(([key]) => key !== "section_title");
});

function isStringArray(val: JsonValue): val is string[] {
  return Array.isArray(val) && val.every((v) => typeof v === "string");
}

function isObjectArray(val: JsonValue): val is JsonObject[] {
  return Array.isArray(val) && val.every((v) => typeof v === "object" && v !== null && !Array.isArray(v));
}

function itemText(item: JsonObject): string {
  const val = item["description"] ?? item["explanation"] ?? item["body"];
  return typeof val === "string" ? val : "";
}
</script>

<template>
  <!-- Fallback to raw text if not valid JSON -->
  <MarkdownRenderer v-if="!parsed" :content="content" />

  <div v-else class="space-y-8">
    <h2 v-if="sectionTitle" class="font-serif text-[26px] leading-tight">{{ sectionTitle }}</h2>

    <template v-for="[key, value] in fields" :key="key">
      <!-- Skip empty values -->
      <template
        v-if="value !== null && value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0)"
      >
        <section class="space-y-3">
          <h3 v-if="fieldLabel(key)" class="text-[17px] font-bold">
            {{ fieldLabel(key) }}
          </h3>

          <!-- Plain string (possibly with markdown) -->
          <MarkdownRenderer v-if="typeof value === 'string'" :content="value" />

          <!-- Array of strings → bullet list -->
          <ul v-else-if="isStringArray(value)" class="space-y-2 pl-1">
            <li v-for="(item, i) in value" :key="i" class="flex gap-3">
              <span class="h-1.5 w-1.5 shrink-0 rounded-full bg-foreground/40 mt-[9px]" />
              <MarkdownRenderer inline :content="item" />
            </li>
          </ul>

          <!-- Array of objects -->
          <div v-else-if="isObjectArray(value)" class="space-y-3">
            <div
              v-for="(item, i) in value"
              :key="i"
              :data-toc="itemLabel(item)"
              class="rounded-md border bg-card p-4 space-y-2"
            >
              <!-- id + badges row -->
              <div v-if="item['id'] || item['priority'] || item['category']" class="flex items-center gap-2 flex-wrap">
                <span v-if="item['id']" class="font-mono text-xs font-semibold text-muted-foreground">{{
                  item["id"]
                }}</span>
                <span
                  v-if="item['priority']"
                  :class="[BADGE, PRIORITY_CLASS[item['priority'] as string] ?? PRIORITY_CLASS.baixa]"
                  >{{ item["priority"] }}
                </span>
                <span v-if="item['category']" :class="[BADGE, BADGE_SECONDARY]">
                  {{ item["category"] }}
                </span>
                <span v-if="item['technology']" :class="[BADGE, BADGE_OUTLINE]">
                  {{ item["technology"] }}
                </span>
              </div>

              <!-- title / name -->
              <p v-if="item['title'] ?? item['name']" class="font-medium text-base leading-snug">
                {{ item["title"] ?? item["name"] }}
              </p>

              <!-- description / explanation / body -->
              <MarkdownRenderer
                v-if="itemText(item)"
                :content="itemText(item)"
                class="text-muted-foreground leading-relaxed"
              />

              <!-- nested string arrays (acceptance_criteria, given, when, then…) -->
              <template v-for="[subKey, subVal] in Object.entries(item)" :key="subKey">
                <template v-if="isStringArray(subVal) && subVal.length > 0">
                  <p class="text-xs font-semibold uppercase tracking-widest text-muted-foreground mt-3">
                    {{ fieldLabel(subKey) }}
                  </p>
                  <ul class="space-y-1.5 pl-1">
                    <li v-for="(s, j) in subVal" :key="j" class="flex gap-3">
                      <span class="h-1.5 w-1.5 shrink-0 rounded-full bg-foreground/40 mt-[9px]" />
                      <MarkdownRenderer inline :content="s" />
                    </li>
                  </ul>
                </template>
              </template>
            </div>
          </div>
        </section>
      </template>
    </template>
  </div>
</template>
