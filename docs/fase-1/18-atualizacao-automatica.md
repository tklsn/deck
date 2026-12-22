# 18 — atualização do app

## Problema
- O release não tinha os `latest*.yml`, que o `electron-updater` lê para achar a versão nova. O app recebia 404 e não avisava.
- No macOS o app tem assinatura ad-hoc (`"identity": "-"`), que só reconhece o próprio build. O sistema recusaria a troca mesmo com o arquivo publicado.

## O que mudou
- O workflow publica `latest.yml`, `latest-mac.yml`, `latest-linux.yml` e o `.exe.blockmap`. Antes de publicar, para se faltar um `.yml` ou se ele apontar para um arquivo que não existe.
- O instalador do Windows passou a se chamar `deck-Setup-<versão>.exe`. Com espaços, o GitHub trocava por pontos e o nome não batia com o do `latest.yml`.
- Windows e Linux: continua automático (baixa e instala ao fechar), com o aviso em português.
- macOS: o app não baixa nada; mostra "Baixar versão X" na barra lateral, com link para a página da versão.
- Falha na procura vai para o log do processo principal.

## Verificação
- `vitest run` (74 de 74), `vue-tsc`, `oxlint`, `oxfmt --check` e `tsc -p tsconfig.electron.json`: sem erros.
- App de macOS empacotado, com perfil temporário e servidor local: mostra o link com versão maior; não mostra com a mesma versão nem com 404; não baixa o instalador.
- Trava do workflow com arquivos simulados: passa completo; para com nome errado e com `.yml` ausente.

## Não testado
- Instaladores de Windows e Linux: não empacotam no Mac usado (ferramentas x86, sem Rosetta). A atualização real nesses sistemas só pode ser vista a partir do próximo release.
- O workflow no GitHub.

## Pendências
- Mac com a 2.1.0 ou anterior não mostra o link: precisa de uma instalação manual. Com o `latest-mac.yml` publicado, essas versões devem baixar o `.zip` e falhar ao instalar, talvez com um aviso em inglês de que a atualização está pronta (inferido do código).
- Atualização automática no macOS exige assinatura Developer ID e notarização.
