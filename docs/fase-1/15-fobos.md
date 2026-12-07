# 15. Troca do shadcn-vue pelo Fobos

Os componentes locais de `app/components/ui` (e o `components.json`) foram removidos. Botões, menus e a barra lateral vêm do `@tklsn/fobos`; o selo de prioridade virou um `span`.

## Depende de uma versão nova do Fobos

`DropdownMenu`, `SideBarBase variant="flat"` e `Button` `dangerOutlined`/`iconSm` estão na branch `feat/deck-dropdown-sidebar` do Fobos, ainda não publicada. Esta branch **não compila com o 0.3.0**. Depois da publicação: `pnpm add @tklsn/fobos@^0.4.0`.

## Diferenças em relação à versão com shadcn

- O seletor de provedor é um menu suspenso do Fobos (o `Select` dele não tem grupos nem ícones).
- Botões seguem o estilo do Fobos (sombra leve no primário, borda e hover do contornado).
- Recolher a barra lateral não é mais animado; o estado fica em `localStorage`.
- A gaveta para telas estreitas saiu (a janela mínima é 1100 px).

## A decidir

Dependências que parecem sem uso: `class-variance-authority`, `vee-validate`, `@vee-validate/zod`, `zod`, `@iconify/vue`, `@iconify-json/radix-icons`, `ofetch`, e `clsx`/`tailwind-merge` (só no `cn()`, sem chamadas). Remover?

## Validação

65 testes, typecheck e build passaram. Telas conferidas no Electron no Linux, nos temas escuro e claro. macOS e instalador não foram testados.
