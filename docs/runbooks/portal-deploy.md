# Runbook — Deploy do Portal do Cliente + Google (LocalFlow)

> Estado em 2026-12-11 (Task 1): Fase 0 FECHADA. CLI 2.119.0 instalado e logado
> (login do dono); projeto LocalFlow linkado (ref 'gxbixfqquxhnmznvjvve', extraída
> do host de 'VITE_SUPABASE_URL' em '.env.local'); migration '0001' reparada para
> applied em 2026-12-11 após confirmar as 11 tabelas/policies no remoto; seed
> verificado com 6 planos/5 clientes (executado/confirmado pelo dono); conta
> gestora verificada; sign-up público desabilitado (confirmação do dono).
> As seções abaixo são instruções de replay/reprodução — não refazer seed/repair
> sem necessidade. Nada de segredo neste arquivo.

## Fase 0 — Desbloqueio (dono, nesta ordem)

1. **Criar a conta gestora no Auth** — Dashboard Supabase → Authentication → Users →
   Add user, com e-mail **'admin@localflow.com'** (o mesmo do seed) e senha forte
   definida pelo dono. Não compartilhar a senha.
2. **Conferir antes do seed** — SQL Editor:
   `select id, email from auth.users where email = 'admin@localflow.com';`
   Deve retornar 1 linha. E-mail divergente = seed vazio silencioso (as CTEs
   'gestor' não casam ninguém e nada é inserido).
3. **Aplicar o seed** — SQL Editor → colar o conteúdo de 'supabase/seed.sql' → Run.
4. **Verificar** — login no app com a conta gestora: Dashboard mostra **5 clientes**
   e **6 planos** listados; criar um cliente novo deve funcionar (FK 'plan_id').
5. **Desligar sign-up público** — Authentication → Providers → Email: desativar
   'Allow new users to sign up'. Contas novas só nascem pelo gestor ou pela Edge
   Function 'invite-client-user' (Fase 1).

## CLI — scaffold, link e migration 0001

- 'supabase/config.toml' já foi criado com 'supabase init' (sem apagar
  'supabase/migrations/' ou 'supabase/seed.sql').
- Link (feito em 2026-12-11 com o login do dono já ativo):
  'supabase link --project-ref gxbixfqquxhnmznvjvve'
- **Antes de qualquer repair:** conferir no banco (SQL Editor) que as 11 tabelas e
  as policies de '0001_initial.sql' já existem no remoto
  (ex.: `select tablename from pg_tables where schemaname = 'public';`).
  Só então, e só com essa conferência feita:
  'supabase migration repair --status applied 0001'
  Depois conferir com 'supabase migration list' (0001 local e remoto).
- Nunca rodar 'supabase db push' da 0001 num banco que já tem as tabelas sem essa
  conferência — pode falhar ou duplicar estrutura.

## Segredos de servidor (Edge Functions)

Nomes (valores nunca em '.env.local', no front ou em commit):
'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_STATE_SECRET',
'GOOGLE_CRON_SECRET'. A 'service_role' é injetada pelo runtime do Supabase nas
Edge Functions. Definir com 'supabase secrets set NOME=valor' (login do dono),
somente na Fase 2 (Google). Chave publishable ('VITE_SUPABASE_PUBLISHABLE_KEY')
é a única chave no navegador.

## Deploy (resumo das fases seguintes)

- Front: hospedagem estática nova (conta do dono) com fallback SPA para
  '/portal/*' e '/reset-password'; URL de produção na allowlist de redirect do
  Auth; variáveis 'VITE_SUPABASE_URL' / 'VITE_SUPABASE_PUBLISHABLE_KEY' de produção.
- Backend: 'supabase functions deploy' pelo builder, com login do dono (§11-1 da spec).

## Segurança

- Nunca imprimir/copiar 'service_role' key ou senhas em logs, chat ou commits.
- '.env.local' fica só na máquina do dono; '.env.example' só com placeholders públicos.
- Usuários descartáveis de teste de RLS: criar/apagar via script service_role do
  builder, nunca pelo front.
