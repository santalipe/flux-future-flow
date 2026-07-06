Vou refazer a verificação do zero, sem alterar arquivos inicialmente.

1. Abrir uma sessão nova do navegador automatizado, sem estado anterior.
2. Carregar a preview a partir da rota inicial e capturar erros de console/rede.
3. Testar as rotas principais uma por uma: `/`, `/contas`, `/simulacoes`, `/planejamento` e `/lancamentos`.
4. Testar também `/dashboard` separadamente para confirmar se ela existe, redireciona, ou cai em 404.
5. Registrar para cada rota: status HTTP, título/conteúdo renderizado, travamento/timeout, erros de console e screenshot.
6. Se alguma rota travar ou quebrar, isolar a causa antes de propor qualquer edição.

Resultado esperado: eu retorno com a lista de rotas funcionando, a rota exata que falha se houver, e só faço correção de código se o teste apontar um problema concreto.