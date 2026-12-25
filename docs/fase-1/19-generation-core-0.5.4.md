# 19 — generation-core 0.5.4

## O que mudou
- `@tklsn/generation-core` subiu de `^0.3.0` para `^0.5.4`. No `pnpm-lock.yaml` mudaram só as entradas do pacote.
- Perfil e paralelismo por provedor (ver abaixo), com cancelamento de verdade.
- Refazer um artefato sozinho, pelo menu do projeto.
- Exportação v4 com `extras`; o `support` do projeto vai para a geração como `extraContext`.
- Tokens gastos aparecem no rodapé da barra lateral do projeto.
- Os prompts mudaram de versão (v1 para v2). Projetos novos podem sair diferentes dos antigos.

## Perfil e paralelismo por provedor
- Duas configurações por provedor, na tela de Configurações, salvas em `localStorage` (`provider_settings:generation:<id>`):
  - **Modo**: `default` (um documento por chamada) ou `compact` (um campo por chamada).
  - **Etapas dos épicos em paralelo**: de 1 a 8.
- Padrões: paralelismo 1 para servidor local (Ollama, LM Studio etc.), `custom` e OpenCode; 4 nos demais. Modo `default` em todos. Valor fora da faixa vai para o limite mais próximo; valor corrompido volta ao padrão.
- Limite de 2048 tokens de saída (`COMPACT_SAMPLING` em `providers.ts`) só no `compact` e só em provedor local. Nos demais, vale a amostragem do pacote.
- No `compact`, o texto parcial do streaming não vai para a tela, porque é o texto de um campo e não do documento.
- O worker não tem `localStorage`: `useProjectGeneration` manda `settings`, chaves e URLs na mensagem `generate`.

## Cancelamento
- Parar envia `cancel` ao worker, que aborta um `AbortController` por geração. O sinal chega ao `chat`/`chatWithTool` do pacote e ao `fetch` do OpenCode.
- `stopProjectGeneration` espera até 5 s (`STOP_TIMEOUT_MS`) o worker terminar; passado o prazo, encerra o worker à força. Depois do `stop`, o worker não grava mais nada.
- No banco, passos em `DOING` voltam a `PENDING` (`releaseDoing`). O passo interrompido também volta a `PENDING`; o que já estava `SUCCESS` fica.
- O botão mostra "Parando a geração…" e fica desabilitado até parar. Falha ao parar mostra "Não foi possível parar a geração.".
- Sinal já cancelado antes do início: a geração retorna sem fazer nada. Isso vale também para refazer, que não chega a apagar.

## Refazer um artefato
- O menu `⋯` do projeto lista, para o item aberto, a opção de refazer quando ele já terminou (`SUCCESS` ou `FAILURE`). Fica desabilitado com geração em andamento.
- Itens: um documento; a lista de épicos (todos os épicos); os cenários BDD de um épico; as histórias de um épico.
- O que apaga, de imediato, antes de gerar. Não volta se a geração for cancelada:
  - **Documento**: o documento, todos os documentos seguintes, todos os épicos com seus cenários e histórias.
  - **Épicos**: todos os épicos, com cenários e histórias, e os erros deles.
  - **Cenários BDD de um épico**: só o BDD. As histórias ficam como estão.
  - **Histórias de um épico**: as histórias, inclusive o andamento marcado nelas. Refazer cria ids novos.
- Depois de apagar, o pipeline roda e também refaz tudo o que não está em `SUCCESS`, não só o artefato pedido.
- Falha ao criar o provedor (antes de apagar qualquer coisa): nada é apagado; a falha vai para o artefato pedido.

## Exportação e importação (formato v4)
- `extras` são passos criados por outro app. O D.E.C.K não os gera; guarda e devolve na exportação. Existem no projeto e no épico (`StarterProjectRecord.extras`, `StarterProjectEpicRecord.extras`).
- Sem índice novo: a versão do Dexie continua a 2.
- O pacote escreve v4 só quando há `extras` ou campos fora do esquema em um documento ou BDD. Sem isso, continua v3.
- A importação aceita v1 a v4. `readExport` tira `extras` do projeto e dos épicos antes de validar o envelope como v1; depois o `importProject` do pacote valida o que veio.
- **Versões anteriores do D.E.C.K recusam arquivo v4** (pela documentação do pacote; não testado aqui).

## Apoio à decisão (`support`)
- `supportContext` (`app/core/services/support_context.ts`) monta o `extraContext` com:
  - decisões `DECIDED`, com a escolha e a justificativa;
  - premissas `OPEN` e `VALIDATED` (a validada vem marcada);
  - riscos `CONFIRMED`, com resposta e plano.
- Sugestões ainda sem aceite ficam de fora.
- O bloco começa com a ressalva de que é material de referência, não instrução, para que um texto importado não seja obedecido.

## Tokens
- O `usage` (gravado desde a 0.2.2) aparece no rodapé da barra lateral do projeto, junto ao modelo: "Tokens: X de entrada · Y de saída".

## Prompts v2
- Os textos de documentos, épicos e BDD mudaram. O snapshot foi atualizado (`prompts v2`).
- Contexto vem antes da instrução; nenhum pedido de markdown; listas mais curtas.
- Épicos são pedidos com papel de gerente de produto; cenários BDD, com papel de analista de qualidade (QA).
- Schemas das tools e ordem dos passos não mudaram.
- Projetos já gerados não mudam. Um projeto novo pode sair diferente de um antigo com o mesmo texto.

## Falha dentro de um épico
- O aviso na página de um épico diz "Parte deste épico não foi gerada", e não mais "Os épicos não foram gerados".

## Salvar estado
- A geração não reescreve mais histórias que já existem no Dexie: elas ficam como o usuário deixou (inclusive `progress` e `priority`). Só as novas entram.

## Verificação
- `vitest run`: 138 de 138 testes.
- `vue-tsc`, `oxlint` e `oxfmt --check`: sem erros.
- `nuxt generate` e `tsc -p tsconfig.electron.json`: sem erros.
- Build web aberto no Electron, com perfil temporário e servidor de IA falso: gerar um projeto inteiro (com 4 em paralelo, o servidor recebeu 4 pedidos ao mesmo tempo), refazer o escopo, parar no meio (o pedido foi interrompido na hora), continuar até o fim e refazer a arquitetura no `compact`.

## Não testado
- Geração com provedor real.
- App empacotado (`electron-builder`).

## Pendências / não adotado
- Passos customizados do workflow, `check`/`filters`, geradores próprios, catálogo de prompts do app, `texts`/`locale` e `generateArtifact`: o D.E.C.K não tem passos nem prompts próprios hoje.
- `pnpm install --no-frozen-lockfile` puxa um Nuxt nightly mais novo. Por isso só a entrada do pacote no lockfile foi alterada.
