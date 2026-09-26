# Tabela de lançamentos em tela cheia

## Resultado
- Adicionar um botão claro para entrar e sair da visão horizontal em tela cheia.
- Ao entrar, ocupar toda a área visível do celular, inclusive em paisagem e respeitando as áreas seguras do iPhone.
- Mostrar somente a tabela e o controle de saída: sem cabeçalho da página, busca, filtros, Dock ou calculadora.
- Manter os meses fixos no topo e a coluna “Lançamento” fixa à esquerda durante as duas direções de rolagem.
- Corrigir a última linha para exibir um único “Saldo final acumulado” com o valor total calculado, visível junto ao rótulo em vez de ficar perdido no fim da rolagem horizontal.

## Detalhes técnicos
- O modo dedicado será controlado pela página de Lançamentos e tentará usar a API de tela cheia do navegador, com uma camada fixa cobrindo `100dvh` como garantia para o Safari do iOS.
- A matriz receberá o estado de tela cheia e o comando de saída, ajustando altura, bordas, espaçamento e camadas dos cabeçalhos fixos.
- A visão normal continuará com lista, busca e Dock; somente o modo de tabela em tela cheia ficará isolado.
- Validar em retrato e paisagem, incluindo rolagem horizontal/vertical e o cálculo do saldo final.
