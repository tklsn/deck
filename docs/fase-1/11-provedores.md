# 11 — Provedores de IA

## Decisão
Os provedores ficam definidos só no D.E.C.K, porque os provedores locais também precisam entrar (Ollama, LM Studio e outros). A lista do `@tklsn/generation-core` não muda. O D.E.C.K monta o `OpenAICompatibleProvider` que o pacote exporta. Nenhum SDK novo.

## O que mudou
- **`src/core/adapters/LLMsManagement/providers.ts`** é o registro único. Cada provedor tem label, URL, se é local, `structuredMode`, headers, `normalizeModel`, ícone, descrição e placeholder.
  - Ele substitui `externalLLMDefaults.ts` e `localLLMDefaults.ts`, que foram apagados, o `KNOWN_PROVIDERS` (em `provider_settings.ts`), o `EXTERNAL` (em `generation.ts`), as listas fixas do seletor e da tela de configurações e o `z.enum` da criação.
  - **Na nuvem:** OpenAI (`structured_outputs`), Anthropic, Google Gemini, OpenRouter, OpenCode Zen, Groq, DeepSeek, Mistral e xAI (todos com `tools`). As URLs são as do `sofia-app`.
  - **Na máquina:** Ollama, LM Studio, llama.cpp (`:8080`), Jan (`:1337`) e vLLM (`:8000`), todos com `json_schema` e sem chave.
    - O LocalAI ficou de fora como provedor próprio porque também usa a porta `:8080`, e a detecção marcaria os dois. Ele funciona pelo endpoint compatível.
    - O Foundry Local também ficou de fora: a porta dele muda a cada execução.
  - **Endpoint compatível (`custom`):** a URL é obrigatória e a chave é opcional.
- **`provider_settings.ts`:**
  - as chaves passam a valer para todos os provedores com chave;
  - entram `getBaseUrl`, `setBaseUrl`, `collectBaseUrls` e `loadBaseUrls`. As URLs não são segredo e ficam em texto no `localStorage`; o worker as recebe pela mensagem, como as chaves;
  - entra `collectApiKeys`.
- **`generation.ts`** (`providerFor`), **`starter_project.ts`** e o **worker** usam o registro, com a chave e a URL do usuário.
- **Listagem de modelos** (`ExternalLLMModelsAdapter`, `LocalLLMModelsAdapter`): usa a URL do registro ou a do usuário. O `custom` não manda `Authorization` quando não tem chave.
- **Seletor** (`ProviderModelSelect.vue`, `useProviderModelSelect.ts`):
  - grupos "Na sua máquina" e "Na nuvem";
  - ícones pelo Iconify, como no resto do app (antes eram favicons baixados dos sites dos provedores);
  - status "não encontrado" para os locais e "sem configuração" para os da nuvem;
  - a detecção procura todos os servidores locais em paralelo.
- **Configurações** (`settings.vue`): seções "Na nuvem", "Endpoint compatível" e "Na sua máquina".
  - A URL é validada (http ou https) e os campos têm rótulo ligado.
  - Saíram as chips de modelos fixos, que estavam desatualizadas ("GPT-4o", "o1"), e as cores próprias de cada provedor com classes `dark:`. Agora são usados os tokens do tema.
- **README:** a tabela de provedores foi refeita.

## Verificação
- `pnpm test`: 50 de 50 testes passaram. Novo arquivo `providers.test.ts`, com 20 testes:
  - os 5 provedores de antes são montados com a mesma URL, o mesmo modo e os mesmos headers que o `createProvider` do pacote;
  - cada provedor tem URL válida e modo coerente (`json_schema` nos locais);
  - a URL do usuário é usada e ganha a barra final;
  - o `custom` sem URL dá erro claro;
  - a chave de um provedor novo (Gemini) é carregada no início do app;
  - **geração de ponta a ponta** contra um servidor HTTP falso compatível com a OpenAI (provedor `custom`, com stream): todos os artefatos chegam a SUCCESS, e cada chamada traz o modelo, a chave e a tool certos.
- `vue-tsc --noEmit --ignoreDeprecations 6.0`: 8 erros, os mesmos do fim da tarefa 12. `tsc -p tsconfig.electron.json`: 0 erros. `vite build` passou.
- Navegador (Playwright contra `vite preview`, com um servidor falso com CORS em `127.0.0.1:4320`):
  1. Configurações: uma URL inválida mostra o erro. A URL e a chave do custom e a chave do Gemini ficam salvas.
  2. Criação: o seletor mostra os 15 provedores em dois grupos. Os locais aparecem como "não encontrado", e o Gemini e o custom ficam habilitados. O endpoint compatível lista os modelos do servidor (`modelo-falso-1`).
  3. Geração: 8 chamadas a `/v1/chat/completions`, todas com `modelo-falso-1` e `Bearer chave-teste`, em stream. Os 6 cards chegaram a "Concluído".
  4. Configurações em 360 px, claro e escuro: sem rolagem lateral.

## Não testado
- Provedores reais. Não há chaves nem servidores locais aqui, então os novos provedores na nuvem (Gemini, Groq, DeepSeek, Mistral, xAI, OpenCode) e os locais novos não foram chamados de verdade.
  - **Suposição:** que aceitam `tool_choice: "required"` e `parallel_tool_calls: false` no modo `tools`. Se algum recusar, a tarefa 10 mostra "O modelo não aceita saída estruturada".
  - **Suposição:** que o Gemini aceita o id `models/...` vindo da listagem. O `normalizeModel` tira o prefixo `models/`.
- CORS dentro do Electron: a listagem e a geração rodam no renderer, como antes. Os provedores novos na nuvem não foram testados quanto a CORS.
- Os ícones vêm da API do Iconify, que a rede desta sessão bloqueia. Nas capturas eles aparecem vazios, assim como os ícones que já existiam.
