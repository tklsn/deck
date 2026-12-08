# oxlint e oxfmt

Base `main` (`6986e25`), branch `fase1/16-oxlint-oxfmt`.

- Scripts `lint`, `lint:fix`, `fmt` e `fmt:check`.
- `unicorn/no-thenable` desligada: a única ocorrência é uma chave `then` do catálogo i18n.
- Removidas as variáveis sem uso `badgeBase` e `badgeCls` em `Roadmap.tsx`.
- Código formatado com largura 120. Markdown, `public/` e `pnpm-workspace.yaml` ficam de fora.

Validação: `lint` e `fmt:check` limpos, 65 testes, `vue-tsc -b --noEmit`, `build:main` e `build:web` passaram. Dez telas com dados de teste saíram idênticas à `main` no Electron (texto, classes do DOM e pixels, tema escuro); diálogos, menus, tema claro e geração em andamento não foram cobertos.

## Perguntas em aberto

- O CI deve rodar `lint` e `fmt:check`?
- `nuxt` deve ser fixado numa versão exata? `npm:nuxt-nightly@5x` é re-resolvido ao adicionar dependências.
