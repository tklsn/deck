# 17 — generation-core 0.2.2

## O que mudou
- `@tklsn/generation-core` subiu de `^0.1.4` para `^0.2.2`. No `pnpm-lock.yaml` mudaram só as entradas do pacote.
- Documentos e BDD passaram de string JSON a objeto no estado do pacote. No Dexie continuam string (sem migração); a conversão fica em `app/core/services/generation.ts`.
- `StarterProjectRecord` ganhou `usage` (tokens), opcional, sem índice nem versão nova do Dexie. Não aparece na interface.
- O que o modelo recebe:
  - o texto dos prompts não mudou;
  - os schemas das tools ganharam `additionalProperties: false`, `minLength: 1` e `minItems: 1`;
  - `features` da tool `expand_project_description` passou de `minItems: 10` para `1` (a descrição ainda pede 10).
- Comportamento novo do pacote: valida com zod e refaz só o trecho ruim (chamadas extras), e gera o BDD antes das histórias, um épico por vez (antes, BDD e histórias em paralelo).

## Formato de exportação v2
- `content` e `bdd` são objetos; `generation.usage` é opcional.
- **O D.E.C.K 2.0.1 ou anterior não abre arquivos v2.**

## Dados antigos
- A importação aceita v1 e v2. O envelope é estrito (campo ou versão desconhecida é rejeitado); o conteúdo não passa pelo zod do pacote, então `priority: "Alta"`, item vazio e campo extra continuam.
- JSON cercado por ``` ou texto é lido. Ao importar, é regravado só o objeto; no projeto que já está no Dexie, o texto original fica.
- Texto que não é JSON: em `SUCCESS` é mantido como está; fora disso é parcial do streaming e é descartado, e a geração refaz.
- Status `DOING` importado vira `PENDING`, para a tela oferecer "continuar".
- Um projeto com texto não JSON exporta um v2 com string no lugar do objeto. O D.E.C.K reimporta; o `importProject` do pacote, sozinho, recusa.

## Verificação
- `vitest run`: 74 de 74 testes.
- `vue-tsc -b --noEmit`, `oxlint` e `oxfmt --check`: sem erros nem avisos.
- O snapshot dos prompts foi atualizado.
- `nuxt generate` e `tsc -p tsconfig.electron.json` passaram.
  - O `pnpm add` tinha trazido o Nuxt nightly `5.0.0-2612221612`, com o qual o `nuxt generate` falha (pede um `nitro` mais novo). O lockfile ficou no nightly anterior.
- Build web aberto no Electron, com perfil temporário e servidor de IA falso (`json_schema`, streaming): importar v1 gerado pela 0.1.5 (com `"Alta"`, itens vazios e JSON cercado), ver as telas, exportar v2, reimportar, continuar uma geração parada no meio e recusar arquivo inválido.

## Não testado
- Geração com provedor real, inclusive se a redução do mínimo de `features` diminui a quantidade gerada.
- Um banco de um usuário real e o app empacotado (`electron-builder`).

## Pendências
- Perfil `compact` e `extraContext` não foram adotados.
- Já era assim na 0.1.4: uma história gravada com tipo errado (ex.: `acceptanceCriteria` em lista) é exportada, mas a importação a recusa.
