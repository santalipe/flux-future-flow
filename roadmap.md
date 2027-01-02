# Roadmap

- [x] Faturas: editar/incluir orçamento tocando na caixa da categoria, preservando itens individuais e outros meses; inclusão, redução de orçamento composto e persistência local verificadas em celular/computador; 122 testes financeiros passaram. Sincronização com Lovable Cloud não exercitada.

- [x] Faturas: swipe à direita cria cópia individual prevista da compra categorizada, aumentando planejamento sem duplicar uso; soma, gesto, desfazer e releitura da nuvem verificados em espaço de teste separado.

- [x] Faturas: isolar o total já usado por categoria em cada aba individual de cartão (incluindo o cartão principal e o subtotal "sem planejamento"), mantendo o abatimento compartilhado apenas no restante/progresso das categorias com orçamento.

- [x] Inicial: histórico à vista ao lado das transferências, datas/horas de cadastro e confirmação e filtros de busca, tipo, status, conta, categoria e período; 115 testes passaram. Criação de despesa/receita efetuada, despesa pendente, confirmação por toque e releitura após recarregar verificadas em sessão local isolada no celular/computador; sincronização autenticada não verificada (conta de teste não autorizada). Datas financeiras e registros antigos preservados.

- [x] Despesas e receitas: sugerir status pela data (futura não efetuada; hoje/passado efetuada), preservar escolha manual e aplicar por ocorrência em repetições e parcelas.

- [x] Faturas: preservar despesas legadas ainda não usadas (recorrentes e individuais com nome próprio) visíveis nas categorias expandidas, mantendo como orçamento apenas itens criados como orçamento ou cujo nome coincide com a categoria.

- [x] Restaurar despesas de cartão ainda não usadas, somadas ao orçamento compartilhado; separar orçamento e itens individuais em texto discreto nas categorias expandidas. Testes financeiros e criação/edição/releitura no celular conferidos em sessão local isolada; sincronização autenticada não verificada (conta de teste não autorizada).

- [x] Agenda e Lançamentos: descrições em uma linha com reticências; toque prolongado abre o texto completo nas listas, sem interferir em cliques ou swipes.

- [x] Campos compactos de parcelas e repetição: remover o “x” sobre o número, limpar ao tocar e abrir teclado numérico em lançamentos à vista, cartão e orçamentos.

- [x] Ritmo dos cartões: reunir todos os CSV, sobrepor curva mensal e média das faturas anteriores com valor, disponibilizar mês atual e dois seguintes; conferido com importação em dois cartões e leitura semanal no celular e computador.

- [x] Inicial: filtro de meses do primeiro card com todos os meses; análise de ritmo apenas no mês atual e nos dois seguintes.

- [x] Inicial: duas trilhas de ritmo de compras CSV, comparação com a fatura anterior e leitura semanal.
- [x] CSV: recuperar datas originais dos lançamentos históricos sem alterar valores ou o mês da fatura.
- [x] Orçamentos de cartão: unificar valores planejados por categoria entre todos os cartões, projetando o restante só no cartão principal; remover "ainda vou gastar" do lançamento de cartão e adicionar "Orçamentos" no "+" de Faturas, preservando dados existentes.
- [x] CSV em outros cartões: habilitar importação de CSV para qualquer cartão e revisar impactos/implicações na estrutura atual.

- [x] Gráfico das faturas: criar fotografia persistida por cartão/mês, barras comparativas e comparação mensal, sem alterar valores financeiros.

- [x] Parcelas: mover subtotal para card final com composição por fatura, categoria e transação, respeitando o mês/cartão selecionado e preservando os totais financeiros.

- [x] Transferências: corrigir movimentação dos saldos e validar criação, edição, conclusão, exclusão e desfazer.
- [x] Transferências: opção no “+” e terceiro botão no card de contas com detalhamento e histórico.

- [x] Compras CSV: limpar desconsideradas preservando categorizadas; total do agrupamento, fatura à esquerda, pendentes à direita e atualização no rodapé.

- [x] Inicial: meses no topo do primeiro card e fundo dos valores usados na cor de cada cartão.

- [x] Inicial: faturas por cartão com trilha fina de progresso no lugar da barra cheia e valor usado em botão.
- [x] Agenda: deixar o controle de itens ocultos discreto e evitar salto ao recolher.

- [x] Tabela horizontal: incluir concluídos nos subtotais quando selecionados, preservando os valores riscados.

- [x] Dock: esconder no gesto para cima em paisagem e reaparecer no gesto para baixo.
- [x] Dock: padronizar Contas e Evolução com Início e Adicionar, preservando as barras existentes e a inicial.

- [x] Tabela: unificar nomes iguais e testar IPTU recorrente com dezembro avulso; IPTU real não está disponível na sessão de verificação.

- [x] Tabela em tela cheia: abrir horizontal no celular, centralizar com margens e escurecer subtotais quando houver tópicos abertos.

- [x] Pedido atual: suavizar e animar o swipe de concluído da Agenda e de Lançamentos.
- [x] Pedido atual: mover avisos padrão para o topo, mantendo o círculo de desfazer no centro direito.

- [ ] Cartão: escolher fatura no lançamento, inclusive pelo botão flutuante.
- [ ] Cartão: alinhar layout do lançamento do botão flutuante ao fluxo do card Fatura Prevista.
- [ ] Cartões: editar itens previstos com opção de aplicar nas próximas faturas.
- [ ] Cartões: agrupar lançamentos por categoria com seções expansíveis.
- [ ] Valores projetados: limpar automaticamente campos ao focar em todas as telas relevantes.
- [ ] Cartões: aplicar cor e ordem definida pelo usuário nos seletores e listagens.
- [ ] Comum: destacar botão Home com accent e centralizar teclado do PIN.
- [ ] Swipe: desfazer ações na parte inferior e perguntar escopo ao excluir recorrentes.
- [x] Lançamentos: trocar o saldo acumulado da tabela pelo patrimônio projetado e mostrar sempre as concluídas.
- [ ] Evolução: adicionar título à tabela.
- [ ] Inicial: remover item consolidado “Faturas dos cartões” da Agenda.
- [x] Cartões: descontar o usado do previsto restante e manter os quatro indicadores visíveis nos agrupadores.
- [x] Cartões: excluir só da fatura atual pelo botão à esquerda e integrar o detalhamento visualmente ao cabeçalho.
- [x] Inicial: trocar a lista de itens previstos por uma visão mensal com total previsto, composição usado/previsto e saldo disponível, navegando para o mês em Cartões.
- [x] Inicial: mover a chave de meses da Agenda para a linha da data e dispensar o título "Agenda".
- [x] Inicial: linhas de fatura por cartão só com o valor usado em botão alto à esquerda, nome e trilha fina, sem disponível/previstos/percentual.
- [x] Inicial: linha do cartão abre /cartoes no cartão e mês; só a caixinha do valor abre a edição.
- [x] Categorias: chave Usado/Planejado no cartão, linha "sem categoria atribuída", valores alinhados à direita e card inicial espelhando a visão da página.
- [x] Inicial: novo card "a considerar" abaixo do último card — checklist minimalista, colapsado por padrão.
- [x] Comum: substituída a antiga preferência de quebra de linhas pela leitura sob demanda com toque prolongado.
- [ ] a considerar: opção de reordenar os itens.
