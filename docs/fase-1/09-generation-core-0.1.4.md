# 09 — generation-core 0.1.4

## O que mudou
- `@tklsn/generation-core` subiu de `^0.1.0` para `^0.1.4`.
  - No `pnpm-lock.yaml` mudaram só as entradas do pacote. As dependências dele (openai 7.64.0, zod 4.6.7) são as mesmas.
- `pnpm-workspace.yaml`: `minimumReleaseAgeExclude` passou a ser `@tklsn/*`, como no sofia-app. Isso libera os pacotes internos da idade mínima de release.
- O que a 0.1.4 traz:
  - a OpenAI usa `structured_outputs` (`response_format` com `json_schema` estrito) e `parallel_tool_calls` desligado;
  - o pipeline aceita `onError`, e o `IncompleteResponseError` passa a trazer o motivo da falha.

## Verificação
- `pnpm install --frozen-lockfile` passou.
- `pnpm test`: 24 de 24 testes passaram, inclusive `equivalence.test.ts`.
- `vue-tsc --noEmit -p tsconfig.app.json --ignoreDeprecations 6.0`: 33 erros, os mesmos de antes da troca.
  - A flag é necessária porque o `baseUrl` está obsoleto no TS 6; sem ela a checagem nem roda.
- `vite build` passou.

## Não testado
- Geração real com OpenAI. Sem chave aqui, a mudança de `tools` para `structured_outputs` foi exercitada só com o `MockProvider`.
