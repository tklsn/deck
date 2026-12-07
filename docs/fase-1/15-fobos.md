# 15. Troca do shadcn-vue pelo Fobos

Os componentes locais de `app/components/ui` (e o `components.json`) foram removidos. Botões, menus e a barra lateral vêm do `@tklsn/fobos`; o selo de prioridade virou um `span`.

## Versão do Fobos

Usa o `@tklsn/fobos@0.4.0`, que acrescentou `DropdownMenu`, `SideBarBase variant="flat"` e `Button` `dangerOutlined`/`iconSm`.

## Diferenças em relação à versão com shadcn

- O seletor de provedor é um menu suspenso do Fobos (o `Select` dele não tem grupos nem ícones).
- Botões seguem o estilo do Fobos (sombra leve no primário, borda e hover do contornado).
- Recolher a barra lateral não é mais animado; o estado fica em `localStorage`.
- A gaveta para telas estreitas saiu (a janela mínima é 1100 px).

## Dependências removidas

Sem uso depois da troca: `class-variance-authority`, `vee-validate`, `@vee-validate/zod`, `zod`, `@iconify/vue`, `@iconify-json/radix-icons`, `ofetch`, `clsx` e `tailwind-merge` (com o `cn()` que as usava).

## Validação

65 testes, typecheck e build passaram. Telas conferidas no Electron no Linux, nos temas escuro e claro. macOS e instalador não foram testados.
