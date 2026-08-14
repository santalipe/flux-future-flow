# Sincronização em todas as plataformas com Lovable Cloud

## Objetivo
Transformar o app "Ora" em um serviço online real, onde cada usuário logado tem seus dados salvos no backend e acessíveis de qualquer dispositivo.

## O que vamos fazer

### 1. Autenticação
- Habilitar login por **e-mail/senha** e **Google** no Lovable Cloud.
- Criar tela pública `/auth` com formulário de login, cadastro e recuperação de senha.
- Criar layout protegido `/_authenticated` para todas as abas atuais (Dashboard, Lançamentos, Faturas, Simulações, Contas).

### 2. Banco de dados
Criar tabelas no Lovable Cloud vinculadas ao usuário logado:
- `profiles` — vínculo com `auth.users` e preferências.
- `accounts` — contas/cartões do usuário.
- `categories` — categorias personalizadas.
- `transactions` — receitas, despesas, transferências, investimentos.
- `scenarios` — cenários de simulação.
- `goals` — metas financeiras.
- `user_settings` — configurações gerais (ex.: mês de início do planejamento).

Todas as tabelas terão:
- `GRANT` adequado.
- Row Level Security (RLS) ativado.
- Políticas que garantem que cada usuário só veja/edite seus próprios dados.

### 3. Backend no app
- Criar server functions para leitura e escrita dos dados (substituir acesso direto ao `localStorage`).
- Substituir o `FinanceProvider` local por um provedor que carrega/salva no Lovable Cloud.
- Manter o `localStorage` como **cache offline temporário** e fallback de carregamento inicial rápido.

### 4. Migração dos dados locais
- Na primeira vez que o usuário criar conta ou fazer login, oferecer a opção de **importar os dados que já estão no navegador** para a nuvem.
- Isso evita perder o planejamento que já foi montado.

### 5. Ajustes de UX
- Mostrar indicador de "salvando... / sincronizado" discreto.
- Botão de logout no perfil.
- Redirecionamento automático para `/auth` quando não houver sessão.

## Resultado esperado
O usuário abre o link em qualquer celular, tablet ou computador, faz login e vê exatamente os mesmos saldos, lançamentos, faturas e simulações. Os dados deixam de depender de um único navegador.
