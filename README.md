# Flow Planner

Crie uma aplicação web responsiva (mobile-first), com qualidade de produto, para gestão e planejamento financeiro pessoal. O foco principal é o planejamento do fluxo de caixa e da evolução do patrimônio até o final do ano, e não apenas o registro histórico de movimentações.

A aplicação deve ter aparência de um produto premium, extremamente intuitiva para uso no celular, com interface moderna, minimalista e limpa, inspirada em Apple Wallet, Revolut, Linear e Notion.



Objetivo

Permitir que o usuário:

informe seu patrimônio atual (saldo inicial);

cadastre receitas e despesas futuras;

visualize automaticamente a evolução financeira mês a mês;

saiba exatamente qual será seu saldo previsto ao final de cada mês e ao final do ano;

simule decisões financeiras antes de efetivá-las.

O sistema deve ser rápido, agradável de usar e transmitir sensação de organização e controle.



Design

Desenvolva uma interface premium.

Características:

Mobile First

Responsiva

Minimalista

Muito espaço em branco

Cantos arredondados

Sombras suaves

Micro animações discretas

Ícones simples

Componentes grandes para facilitar o toque

Modo claro (prioritário)

Preparado para Dark Mode

Paleta:

Branco

Off-white

Cinza claro

Verde para receitas

Vermelho para despesas

Azul discreto para informações

Utilize tipografia elegante e excelente hierarquia visual.



Estrutura

Criar navegação inferior com cinco abas.

Dashboard

Exibir:

Saldo Atual

Patrimônio Atual

Saldo previsto para Dezembro

Economia prevista

Receitas futuras

Despesas futuras

Fluxo líquido

Indicador de quanto falta para o fim do planejamento.

Adicionar gráficos:

evolução do saldo

patrimônio

receitas x despesas

gastos por categoria

Mostrar também:

Próximos lançamentos

Contas com maior saldo

Alertas importantes



Planejamento

Mostrar uma timeline mensal.

Cada mês deve possuir um card contendo:

Saldo Inicial

Receitas

Despesas

Investimentos

Transferências

Saldo Final

Barra visual indicando se o mês fecha positivo ou negativo.

Ao tocar no card:

abrir os detalhes do mês.

Dentro do mês:

lista completa dos lançamentos.



Lançamentos

Botão flutuante “+”

Cadastro extremamente rápido.

Campos:

Tipo

Receita

Despesa

Transferência

Investimento

Descrição

Valor

Data

Competência

Categoria

Conta

Observação

Recorrência

Parcelamento

Etiquetas

Anexo opcional.

Caso seja recorrente:

gerar automaticamente todos os meses seguintes.

Caso seja parcelado:

distribuir automaticamente as parcelas.



Simulações (grande diferencial)

Criar uma área exclusiva chamada:

Simulações

Esta área NÃO altera o planejamento oficial.

Funciona como um laboratório financeiro.

O usuário poderá criar cenários.

Exemplo:

“Comprar carro em setembro”

“Receber bônus em novembro”

“Trocar apartamento”

“Viajar em dezembro”

Cada cenário pode adicionar:

receitas

despesas

investimentos

financiamentos

parcelas

empréstimos

aumento salarial

redução salarial

novas contas

O sistema deve recalcular instantaneamente:

saldo mensal

patrimônio

fluxo de caixa

economia

saldo final do ano

O usuário poderá ativar/desativar cenários através de um simples switch.

Exemplo:

Cenário A → Comprar carro

OFF

ON

Ao ligar:

todos os gráficos mudam instantaneamente.

Nunca alterar o planejamento original.



Contas

Permitir criar múltiplas contas.

Exemplos:

Nubank

Itaú

Banco do Brasil

Carteira

Investimentos

Cartão

Conta conjunta

Conta internacional

Cada conta deve mostrar:

saldo

movimentações

evolução

percentual do patrimônio.



Categorias

Permitir categorias personalizadas.

Exemplo:

Alimentação

Mercado

Restaurantes

Transporte

Moradia

Saúde

Educação

Lazer

Investimentos

Impostos

Viagens

Pets

Salário

Dividendos

Freelance

Outros



Regras Financeiras

O sistema deve funcionar como uma linha do tempo financeira.

Exemplo:

Saldo Inicial

●

Receitas

●

Despesas

±

Transferências

±

Investimentos

=

Saldo Final

O saldo final de um mês será automaticamente o saldo inicial do mês seguinte.

Sempre recalcular todos os meses posteriores quando qualquer lançamento for alterado.



Inteligência

Criar indicadores como:

Maior gasto do período

Categoria que mais consome dinheiro

Média de receitas

Média de despesas

Taxa de poupança

Patrimônio previsto

Evolução percentual

Economia acumulada

Saldo mínimo previsto

Mês mais crítico

Melhor mês financeiro



Alertas Inteligentes

Destacar automaticamente:

meses com saldo negativo

patrimônio em queda

gastos muito acima da média

excesso de despesas em determinada categoria

contas que ficarão negativas

parcelas futuras elevadas

Criar alertas visuais discretos.



Experiência de uso

O aplicativo deve permitir:

editar qualquer lançamento com apenas um toque;

duplicar lançamentos;

arrastar para alterar datas;

pesquisa instantânea;

filtros rápidos;

favoritos;

navegação extremamente fluida.



Arquitetura

Componentes reutilizáveis.

Código organizado.

Preparado para integração futura com Supabase/Firebase.

Persistência local enquanto não houver backend.

Estrutura escalável.



Objetivo final

O resultado deve parecer um aplicativo financeiro profissional, elegante e intuitivo, onde o usuário consiga entender sua situação financeira em menos de 30 segundos, planejar todo o restante do ano e simular diferentes decisões antes de tomá-las, visualizando instantaneamente o impacto de cada escolha sobre o patrimônio e o fluxo de caixa.

Bônus (opcional, mas desejável):

Permitir importação e exportação em CSV e Excel.

Permitir anexar comprovantes às movimentações.

Criar uma tela de Metas, onde o usuário possa definir objetivos (ex.: “Guardar R$ 30.000 até dezembro”) e acompanhar automaticamente o progresso.

Adicionar um calendário financeiro com vencimentos recorrentes e lembretes visuais.

Utilizar gráficos suaves e animações discretas para transmitir uma sensação de aplicativo premium, sem comprometer a velocidade de carregamento.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://flux-future-flow.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/2267b04d-eaa4-492f-99be-d0722a704766).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
