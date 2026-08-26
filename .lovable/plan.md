# Tabela horizontal: tópicos recolhíveis + margem para o notch

## O que muda

1. **Grupos recolhíveis** (Receitas, Despesas, Faturas, Investimentos)
   - A linha do grupo passa a ser clicável, com uma setinha (chevron) que gira ao abrir/fechar.
   - Ao recolher, as linhas de lançamento do grupo desaparecem e continua visível apenas a linha de subtotal do grupo (valores por mês + total).
   - Estado salvo no dispositivo (mesmo padrão já usado nos filtros), então a escolha se mantém ao voltar à página. Padrão: todos abertos.
   - O rodapé (Saldo do mês / Acumulado) continua somando tudo, independentemente do que estiver recolhido.

2. **Margem esquerda para o recorte da câmera do iPhone**
   - Na visão horizontal, o conteúdo respeita a área segura do aparelho: a página ganha um respiro à esquerda equivalente ao recorte (`env(safe-area-inset-left)`), com um mínimo confortável.
   - O botão Home fixo no canto inferior esquerdo também é deslocado para não ficar sob o recorte.

## Detalhes técnicos

- `src/components/finance/TransactionsMatrix.tsx`: estado `collapsed: Record<GroupKey, boolean>` via `usePersistedState` (`ora.matrixCollapsed`); linha de cabeçalho do grupo vira `<button>` com `ChevronDown`/`ChevronRight`; `g.rows.map` condicionado a não-recolhido.
- `src/components/finance/AppShell.tsx`: padding esquerdo do container/`main` e `left` do botão Home usando `max(env(safe-area-inset-left), …)` quando em modo `wide`.
