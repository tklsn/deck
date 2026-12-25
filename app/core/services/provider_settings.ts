import { KEYED_PROVIDERS, URL_PROVIDERS, isLocal, type ProviderId } from "../adapters/LLMsManagement/providers";

const KEY_PREFIX = "provider_settings:apiKey:";
const URL_PREFIX = "provider_settings:baseUrl:";

// In-memory cache of decrypted keys — populated at startup via loadApiKeysFromStorage()
// and kept in sync by setApiKey/removeApiKey. Synchronous reads are safe after init.
const _decryptedCache = new Map<string, string>();

// In-memory fallback used in Web Worker contexts (no localStorage / no IPC).
// Populated by the worker host via loadApiKeys() before any LLM call is made.
const _memoryStore: Record<string, string> = {};

// URLs escolhidas pelo usuário (provedores locais e custom). Não são segredo: ficam
// em texto no localStorage; nos workers, chegam por loadBaseUrls().
const _baseUrlMemory: Record<string, string> = {};

// ─── encryption helpers ───────────────────────────────────────────────────────

async function _encrypt(plaintext: string): Promise<string> {
  if (typeof window !== "undefined" && window.electronAPI) {
    return window.electronAPI.encryptString(plaintext);
  }
  return plaintext;
}

async function _decrypt(ciphertext: string): Promise<string> {
  // "djE" é o "v1…" do safeStorage em base64. Sem ele a chave foi salva em texto puro
  // (o preload não carregava) e é usada como está até ser salva de novo.
  if (typeof window !== "undefined" && window.electronAPI && ciphertext.startsWith("djE")) {
    return window.electronAPI.decryptString(ciphertext);
  }
  return ciphertext;
}

// ─── public API ───────────────────────────────────────────────────────────────

/**
 * Called once at app startup to load and decrypt all stored API keys into the
 * in-memory cache. Must be awaited before any call to getApiKey().
 */
export async function loadApiKeysFromStorage(): Promise<void> {
  for (const provider of KEYED_PROVIDERS) {
    const stored = localStorage.getItem(KEY_PREFIX + provider);
    if (!stored) continue;
    try {
      const key = await _decrypt(stored);
      _decryptedCache.set(provider, key);
    } catch {
      // Ignore corrupt or unreadable entries.
    }
  }
}

/** Synchronous read — safe after loadApiKeysFromStorage() has resolved. */
export function getApiKey(provider: string): string | null {
  // Workers: read from the in-memory store injected via loadApiKeys().
  if (_memoryStore[provider] !== undefined) return _memoryStore[provider] || null;
  // Renderer: read from the decrypted cache.
  return _decryptedCache.get(provider) ?? null;
}

/** Encrypts the key and persists it; updates the in-memory cache immediately. */
export async function setApiKey(provider: string, key: string): Promise<void> {
  const encrypted = await _encrypt(key);
  localStorage.setItem(KEY_PREFIX + provider, encrypted);
  _decryptedCache.set(provider, key);
}

/** Removes the stored key and clears it from all caches. */
export async function removeApiKey(provider: string): Promise<void> {
  localStorage.removeItem(KEY_PREFIX + provider);
  _decryptedCache.delete(provider);
  delete _memoryStore[provider];
}

/** Called by Web Workers to inject keys passed from the main thread. */
export function loadApiKeys(keys: Record<string, string | null>): void {
  for (const [provider, key] of Object.entries(keys)) {
    if (key) _memoryStore[provider] = key;
  }
}

/** Chaves de todos os provedores com chave, para repassar a um worker. */
export function collectApiKeys(): Record<string, string | null> {
  return Object.fromEntries(KEYED_PROVIDERS.map((p) => [p, getApiKey(p)]));
}

// ─── URLs (provedores locais e custom) ────────────────────────────────────────

function _hasLocalStorage(): boolean {
  return typeof localStorage !== "undefined";
}

/** URL escolhida pelo usuário, ou null para usar a padrão do provedor. */
export function getBaseUrl(provider: string): string | null {
  if (_baseUrlMemory[provider] !== undefined) return _baseUrlMemory[provider] || null;
  if (!_hasLocalStorage()) return null;
  return localStorage.getItem(URL_PREFIX + provider) || null;
}

export function setBaseUrl(provider: string, url: string): void {
  const value = url.trim();
  if (value) localStorage.setItem(URL_PREFIX + provider, value);
  else localStorage.removeItem(URL_PREFIX + provider);
}

/** URLs de todos os provedores que aceitam URL, para repassar a um worker. */
export function collectBaseUrls(): Record<string, string | null> {
  return Object.fromEntries(URL_PROVIDERS.map((p) => [p, getBaseUrl(p)]));
}

/** Chamado pelos workers com as URLs vindas da thread principal. */
export function loadBaseUrls(urls: Record<string, string | null>): void {
  for (const [provider, url] of Object.entries(urls)) {
    if (url) _baseUrlMemory[provider] = url;
  }
}

const MODEL_PREFIX = "provider_settings:defaultModel:";

export function getDefaultModel(provider: string): string {
  return _hasLocalStorage() ? (localStorage.getItem(MODEL_PREFIX + provider) ?? "") : "";
}

export function setDefaultModel(provider: string, model: string): void {
  const value = model.trim();
  if (value) localStorage.setItem(MODEL_PREFIX + provider, value);
  else localStorage.removeItem(MODEL_PREFIX + provider);
}

// ─── geração (perfil e paralelismo) ──────────────────────────────────────────

export interface GenerationSettings {
  profile: "default" | "compact";
  concurrency: number;
}

const GENERATION_PREFIX = "provider_settings:generation:";
const MAX_CONCURRENCY = 8;

// Servidor local atende um pedido por vez; no custom e no OpenCode não se sabe o que há atrás.
function defaultConcurrency(provider: ProviderId): number {
  return isLocal(provider) || provider === "custom" || provider === "opencodeServer" ? 1 : 4;
}

function sanitize(provider: ProviderId, settings: Partial<GenerationSettings> | null): GenerationSettings {
  const concurrency = settings?.concurrency;
  return {
    profile: settings?.profile === "compact" ? "compact" : "default",
    concurrency:
      typeof concurrency === "number" && Number.isFinite(concurrency)
        ? Math.min(MAX_CONCURRENCY, Math.max(1, Math.round(concurrency)))
        : defaultConcurrency(provider),
  };
}

export function getGenerationSettings(provider: ProviderId): GenerationSettings {
  let stored: Partial<GenerationSettings> | null = null;
  try {
    if (_hasLocalStorage()) stored = JSON.parse(localStorage.getItem(GENERATION_PREFIX + provider) ?? "null");
  } catch {
    // Valor corrompido: vale o padrão.
  }
  return sanitize(provider, stored);
}

export function setGenerationSettings(provider: ProviderId, settings: GenerationSettings): void {
  localStorage.setItem(GENERATION_PREFIX + provider, JSON.stringify(sanitize(provider, settings)));
}
