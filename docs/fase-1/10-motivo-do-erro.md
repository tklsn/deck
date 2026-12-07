# 10 — Motivo do erro na tela do projeto

## O que mudou
- `src/core/services/generation_errors.ts` (novo): `describeGenerationError(error)` devolve `{ title, next }`, com o que houve e o próximo passo.
  - Erros do generation-core: sem modelo, recusa, resposta cortada, incompleta ou vazia.
  - Erros HTTP do provedor, pelo campo `status`:
    - 401 e 403: chave recusada;
    - 404: modelo não encontrado;
    - 402 e 429: limite de requisições ou saldo;
    - 400 com `response_format`/`json_schema`/`tool`: o modelo não aceita saída estruturada;
    - 5xx: instabilidade no provedor.
  - Falha de conexão.
  - Erro desconhecido: mantém a mensagem original.
  - Não dá para usar `instanceof` nos erros do SDK porque o `openai` está instalado em duas versões: 7.15 no deck e 7.64 no pacote.
- `src/core/services/generation.ts`: o `onError` do `runPipeline` guarda o motivo da última tentativa por chave do `state.errors`. O `saveState` grava em `errors` só os motivos das chaves que ainda estão com erro, então uma nova tentativa limpa o motivo logo no começo.
- `StarterProjectStatusRecord.errors` (Dexie): campo novo, sem índice, então não precisa de nova versão do schema. Projetos antigos não têm motivo gravado; a tela mostra "sem detalhes desta falha. Tente novamente para ver o motivo."
- `src/pages/project/[id]/index.vue`:
  - o aviso de falha lista cada artefato com o que houve e o próximo passo (`role="alert"`);
  - os botões do aviso quebram linha em 360 px;
  - o card com falha mostra o motivo curto, com o texto inteiro no `title`.

## Verificação
- `pnpm test`: 38 de 38 testes passaram (eram 24).
  - Novo em `generation.test.ts`: a falha com status 401 grava o motivo, e a nova tentativa que dá certo deixa `errors` vazio.
  - Novo arquivo `generation_errors.test.ts`: cada tipo de erro produz o texto esperado.
- `vue-tsc --noEmit --ignoreDeprecations 6.0`: 33 erros, os mesmos do início, nenhum nos arquivos alterados.
- `vite build` passou.
- Navegador (Playwright headless, `vite preview`, projeto com falha gravado direto no IndexedDB):
  - desktop e 360 px, claro e escuro: o aviso e o card mostram o motivo;
  - contraste AA medido: texto do aviso 16,57:1 (claro) e 17,27:1 (escuro); motivo no card 4,77:1 e 6,13:1;
  - o cinza do "próximo passo" dava 4,02:1 no claro e foi trocado pela cor normal do texto.

## Pendências (fora do escopo)
- Em 360 px a página rola 161 px para o lado. Isso já acontece no `main`: é a linha de botões do cabeçalho (Exportar, Configurações, Apagar).
- Nos cards pequenos em 360 px, a área de baixo (motivo e "Tentar novamente") fica cortada pela proporção fixa do card. Também já era assim. O aviso no topo mostra o motivo inteiro.
- Falhas por épico (`bdd:<id>`, `userStories:<id>`) também são gravadas em `errors`, mas a tela de épicos ainda não as mostra.

## Não testado
- Erros reais de cada provedor. Os status HTTP foram simulados no `MockProvider`.
