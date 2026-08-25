# Visão horizontal (matriz) dos lançamentos

Na página de Lançamentos, ao girar o celular para a horizontal, a lista vira uma tabela: cada lançamento é uma linha e cada mês é uma coluna. Também haverá um botão para alternar lista/tabela em qualquer orientação.

## Como vai funcionar

- **Colunas**: os meses do mês atual até dezembro (mais os meses passados quando o filtro Histórico estiver ligado), com nome curto do mês.
- **Linhas**: um lançamento recorrente/parcelado aparece como uma única linha, com um valor por mês. Lançamentos avulsos ocupam uma linha própria com valor só no mês em que existem.
- **Agrupadores**: quatro blocos com cabeçalho e subtotal por mês — Receitas, Despesas, Faturas e Investimentos.
- **Sem centavos**: todos os valores arredondados (R$ 1.250), para manter a leitura limpa.
- **Edição no toque**: tocar em qualquer valor abre um campo numérico na própria célula; ao confirmar, o valor é salvo naquele mês (só naquele mês, sem afetar os outros).
- **Célula vazia**: tocar e digitar cria o lançamento naquele mês, copiando descrição, categoria, conta, tipo e dia do lançamento da linha.
- **Totais**: última coluna com o total da linha no período; linha de total por mês em cada grupo; e um rodapé geral com receitas, despesas, saldo do mês e saldo acumulado por coluna.
- **Concluídos**: continuam visíveis com o valor tachado, respeitando as chaves de Concluídas e Histórico já existentes.
- **Filtros**: a busca por descrição e o filtro de tipo continuam valendo; quando um filtro específico está ativo, só o grupo correspondente é exibido.
- **Rolagem**: a coluna de descrição fica fixa à esquerda e os meses rolam na horizontal.

## Ativação

- Troca automática para a tabela quando a orientação é paisagem (e volta para a lista no retrato).
- Botão de alternância no topo da página (ícone lista/tabela) que sobrepõe a detecção automática; a escolha manual fica lembrada.

## Detalhes técnicos

- Novo componente `src/components/finance/TransactionsMatrix.tsx` recebendo a lista já filtrada da rota; `src/routes/lancamentos.tsx` decide entre lista e matriz.
- Novo hook `src/lib/use-orientation.ts` com `matchMedia("(orientation: landscape)")`, combinado com `usePersistedState("ora.txView")` para o override manual.
- Identidade da linha: `groupId` quando existir; senão uma chave derivada de tipo + descrição normalizada + categoria + conta. Agrupamento feito em `useMemo` numa única passagem sobre a lista.
- Edição de célula existente: `updateTransaction(id, { amount })`. Célula vazia: `addTransaction` com os campos herdados da linha e a data no mês da coluna (mesmo dia, ajustado ao último dia do mês quando necessário).
- Formatação com `brlShort` (sem centavos); números com `tabular-nums`.
- Inputs mantêm 16px para não disparar zoom do navegador.
