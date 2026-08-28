# Teclado sobrepondo cards + ações de fatura direto na tela inicial

## Problemas

1. Na página **Contas**, ao tocar para editar o saldo, o teclado numérico do iPhone cobre as informações do sheet de edição.
2. Na **tela inicial**, ao tocar em "Já usado" / "Previsto" no card de simulação das faturas, o app navega para `/cartoes` e abre um sheet lá — o teclado também cobre o conteúdo, e o usuário não quer sair da página inicial.

## O que será feito

### 1. Ações de fatura sem sair da tela inicial
- Criar um componente compartilhado `CardActionSheet` (em `src/components/finance/`) contendo:
  - o sheet "Total já usado" com uma linha editável por cartão (`UsedRow`, zerando ao focar, teclado numérico, salva ao sair do campo);
  - o sheet "Nova despesa prevista" com o `CardEntryForm` (status `previsto` pré-selecionado).
- Mover a lógica `setUsedFor` (ajuste do valor manual de "já usado") e o `UsedRow` de `src/routes/cartoes.tsx` para esse componente/hook compartilhado, reutilizado pelas duas páginas.
- Em `src/routes/index.tsx`: os cliques em "Já usado" e "Previsto" do `CardProgressCard` passam a abrir esse sheet **na própria tela inicial**, sem navegar para `/cartoes`. O clique no restante do card continua navegando para `/cartoes`.
- `/cartoes` mantém o mesmo comportamento (incluindo suporte a `?action=` via URL, que continuará funcionando).

### 2. Sheet à prova de teclado (Contas, Cartões e Início)
- Criar um hook `useKeyboardInset()` baseado em `window.visualViewport`: calcula a altura do teclado (`window.innerHeight - visualViewport.height`) e atualiza em `resize`/`scroll`.
- Aplicar nos sheets de edição (`/contas` editar saldo, sheets de ação dos cartões na home e em `/cartoes`): o conteúdo do sheet recebe `padding-bottom` igual à altura do teclado e `max-height` com rolagem, fazendo o card "subir" acima do teclado automaticamente.
- No focus dos campos de valor, chamar `scrollIntoView({ block: "nearest" })` após pequeno delay, garantindo que o campo focado fique visível.
- Fallback seguro: quando `visualViewport` não existir (desktop), o inset é 0 e nada muda.

## Arquivos tocados
- `src/components/finance/CardActionSheet.tsx` (novo) — sheet compartilhado + `UsedRow`.
- `src/lib/use-keyboard-inset.ts` (novo) — hook de altura do teclado.
- `src/routes/index.tsx` — "Já usado"/"Previsto" abrem sheet local, sem navegar.
- `src/routes/cartoes.tsx` — passa a usar o componente compartilhado.
- `src/routes/contas.tsx` — sheet de edição com inset de teclado + scrollIntoView.
