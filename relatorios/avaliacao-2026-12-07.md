# Avaliação da semana (30/11 a 07/12/2026) e melhorias no D.E.C.K

Referência: "Plano de 90 dias — The Koala Solution" (16/11/2026 a 13/02/2027).

**Escopo deste trabalho:** o D.E.C.K sozinho, como desktop grátis e com licença MIT. Tudo o que envolve o Sofia anda junto com ele depois: enviar, importar, autenticação (D9) e funil. Telemetria nenhuma por enquanto.

## O que a org entregou na semana

Contagem de commits na `main` pela API do GitHub, de 30/11 a 07/12, com os merges incluídos.

| Repositório | Commits (merges) | Destaques |
|---|---|---|
| sofia-app | 65 (8) | app único: API hexagonal, auth (e-mail, GitHub, termos), times, créditos e extrato, landing, provedores de IA |
| agents | 14 (6) | agentes da Metodologia Castor, `po-revisor`, aprendizados das sessões |
| site | 10 (3) | redesign, Nuxt 4.7 e Tailwind 4, Plausible |
| generation-core | 9 (4) | v0.1.3 (diagnóstico de erros: `onError`, motivo no `IncompleteResponseError`) e v0.1.4 (structured outputs) |
| sofia-engine | 2 (2) | READMEs e `sofia-core` (fase 1) |
| deck | 1 (1) | PR #23: geração pelo generation-core e exportar/importar JSON |
| FocusOS | 1 | logo no app e no favicon |

## Onde o D.E.C.K está

- **Última release:** v1.10.0, de 20/09/2026. O PR #23 nunca foi lançado, e o site aponta o download para essa versão.
- **Generation-core:** estava na 0.1.0. A 0.1.4 já existia, com saída estruturada estrita na OpenAI e diagnóstico de erros.
- **Falha de artefato:** o card mostra só "falhou", sem o motivo e sem o próximo passo.
- **Provedores:**
  - na nuvem, 3 (OpenAI, Anthropic, OpenRouter);
  - na máquina, 2 (Ollama, LM Studio);
  - o README ainda cita GPT-4o, o1 e o3-mini.
- **Código legado:** a geração antiga (usecases `Starter/*`, adapters `LLMsManagement` e `StarterProject`) ficou no repositório depois do PR #23. Ela concentra quase todos os 33 erros de `vue-tsc` que já existiam.
- **Issues e PRs parados desde abril:**
  - issues #4, #5, #6 e #11;
  - PRs #9 e #10.
- **Idioma:** a UI mistura português e inglês.

## Melhorias, em ordem

| # | Branch | O quê |
|---|---|---|
| 9 | `fase1/9-generation-core-0.1.4` | atualizar o generation-core para a 0.1.4 |
| 10 | `fase1/10-motivo-do-erro` | mostrar no card o que houve e o próximo passo |
| 12 | `fase1/12-codigo-morto` | remover a geração antiga, mantendo a garantia dos prompts num snapshot |
| 11 | `fase1/11-provedores` | registro único de provedores; novos na nuvem e na máquina; provedor custom |

**Fica com o responsável:**
- release v1.11.0 na `main`;
- fechar as issues e os PRs parados;
- língua da UI.
