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

Confirmar presença sem imprimir valores: rodar 'supabase secrets list'
FILTRANDO a saída para nomes (ex.: jq -r '.secrets[].name'); o output cru pode
conter digests, que não devem ser copiados para logs/chat. Nunca imprimir
valores reais. Verificar também que os valores não são strings vazias no
provedor; presença do nome por si só não prova que o valor é uma credencial
Google válida.

## Fase 2 — Edge Functions Google (somente leitura)

### Funções

- 'google-connect' (JWT de gestor; verify_jwt=true no gateway + checagem no
  servidor): body '{ clientId?, returnTo? }'. Valida gestor (settings/plans/clients)
  e posse quando clientId é informado (mesmo 403 para inexistente/não-pertencente).
  Cria/atualiza 'google_connections(status=pending)' por gestor; responde 302 ao
  consentimento OAuth com escopo(s) mínimos do spike
  ('https://www.googleapis.com/auth/business.manage'; demais escopos
  "to confirm with owner"), 'state' HMAC-SHA256 com
  clientId/returnTo/exp(10min)+userId, 'redirect_uri' pública da 'google-callback',
  'access_type=offline', 'prompt=consent' (to confirm with owner).
- 'google-callback' (público; verify_jwt=false): valida 'state' assinado,
  expiração e adulteração; troca 'code'; grava refresh/access token em
  'google_tokens' via service_role; preserva refresh token existente se o Google
  não reenviar; marca 'google_connections.status=connected'; preenche
  'google_email' se userinfo permitir. Redirect 302 só para 'returnTo' cuja
  ORIGEM está na allowlist (origem de produção via 'FRONTEND_URL' e/ou
  'GOOGLE_REDIRECT_BASE'; localhost/127.0.0.1 qualquer porta); senão '/'.
  Sufixo '?google=connected|error' (mescla query existente). Nada de token na URL,
  log, front ou commit.
- 'google-sync' (verify_jwt=false no gateway; auth no servidor):
  - Manual (JWT de gestor): body '{ clientId?, dryRun?, applyReconciliation? }'.
    'clientId' só sincroniza cliente da própria agência; inexistente/não-pertencente
    → mesmo 403. Sem clientId, todos os clientes do gestor.
  - Agendado (sem JWT de usuário): header 'x-cron-secret' == 'GOOGLE_CRON_SECRET'
    (comparação de tempo constante); sem clientId, todos os clientes conectados
    dos gestores com conexão 'connected'. Não aceitar 'dryRun'/'applyReconciliation'
    no agendamento.
  - Por cliente: token válido (renovação automática e persistida quando não-dryRun)
    → perfil → reviews → métricas → reconciliação se
    'clients.google_reconciled_at' nulo e 'applyReconciliation=true' → upserts →
    'google_profiles.last_synced_at' → 'sync_logs'. Resposta JSON
    '{ clients, upsertedReviews, upsertedMetrics, errors: [{clientId,error}], plans? }';
    'dryRun=true' não escreve nada (inclusive 'sync_logs') e devolve plano;
    erro de um cliente não derruba os outros.
  - Reconciliação da primeira sync: 'planReconciliation' por autor+data+nota+texto
    normalizados; matches recebem 'google_review_id'; 'unmatchedManual' é copiado
    para 'pre_google_backup(origem=reviews)' ANTES de remover; 'unmatchedGoogle'
    entra por upsert; revisões já em Google não são duplicadas; métricas por
    label são arquivadas/substituídas em backup ('pre_google_backup
    origem=performance_metrics'); 'Visitas ao site' manual é preservada;
    campos manuais não mapeados nunca são apagados; 'google_reconciled_at' só é
    marcado após aplicar reconciliação com sucesso.
  - Upserts: reviews por '(client_id,google_review_id)'; métricas por
    '(client_id,label,period)'; period atual 'YYYY-MM'; 'completeness' não vem
    da API (mantém cálculo manual); 'sync_logs(source=google,status,started_at,
    finished_at,records,error,detalhe)' em todo caminho não-dryRun; 'GoogleAuthError'
    (401/403 da API Google) marca conexão 'expired'; erros visíveis, últimos dados
    mantidos.
  - Desconexão: body '{ disconnect: true }' (JWT gestor); best-effort revoga no
    Google, apaga 'google_tokens', marca 'google_connections.status=pending'
    (não apaga sync/reviews/métricas; sinalizar dados desatualizados na UI).
    Endpoint de revogação e scope extras: "to confirm with owner".

### Configuração extra (não-secretos)

- 'FRONTEND_URL': origem de produção (ex.: 'https://<URL de produção>'); usada
  na allowlist de CORS/returnTo. 'GOOGLE_REDIRECT_BASE': base pública das Edge
  Functions ou callback; 'GOOGLE_REDIRECT_BASE=<SUPABASE_URL>/functions/v1' →
  'google-callback' é anexado; se já terminar com '/google-callback', usado como
  está. 'GOOGLE_CALLBACK_URL': override completo da URL pública da
  'google-callback'. Fallback: 'SUPABASE_URL' + '/functions/v1/google-callback'.
  Registrar a URL EXATA (com '/functions/v1/google-callback') no Google Cloud
  Console como redirect URI autorizado (ação do dono; nunca segredo).
- A allowlist localhost cobre 'http(s)://localhost', '127.0.0.1', '::1' em
  qualquer porta; produção só pela origem configurada; returnTo fora → '/'.

### Deploy

'supabase functions deploy google-connect google-callback google-sync'
(CLI logado do dono; projeto linkado). 'supabase functions list' deve mostrar
'invite-client-user', 'change-my-password', 'google-connect' ACTIVE
verify_jwt=true; 'google-callback' ACTIVE verify_jwt=false; 'google-sync' ACTIVE
verify_jwt=false (auth interna). 'supabase secrets set' para os quatro segredos
Google acima (nunca imprimir valores; nunca em '.env.local'/front/commit).

### Agendamento (escolha: pg_cron + pg_net + Vault)

Mecanismo registrado: **Supabase pg_cron + pg_net**, horário '0 * * * *'
(ajustável), POST para '<SUPABASE_URL>/functions/v1/google-sync' com headers
'Content-Type: application/json' e 'x-cron-secret'. O segredo NÃO é versionado:
no Vault do Supabase, nome 'GOOGLE_CRON_SECRET', valor idêntico ao segredo da
Edge Function; no SQL registra-se apenas a referência
'vault.decrypted_secrets'. Condição para habilitar no remoto: extensões
'pg_cron'/'pg_net' disponíveis, Vault preenchido, função 'google-sync' ACTIVE
verify_jwt=false. Agendamento real só vale com conexões 'connected'; sem piloto
conectado, execução agendada processa zero clientes sem erro.

Modelo (rodar no SQL Editor / CLI pelo dono; placeholders, nada de segredo real
neste runbook):

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Rodar separadamente, com o valor fora do repo/chat/logs:
-- select vault.create_secret('<GOOGLE_CRON_SECRET value>',
--   'GOOGLE_CRON_SECRET', 'Google sync cron secret');

select cron.schedule(
  'google-sync-hourly',
  '0 * * * *',
  $cron$
    select net.http_post(
      url := '<SUPABASE_URL>/functions/v1/google-sync',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'GOOGLE_CRON_SECRET'
          limit 1
        )
      ),
      body := '{}'::jsonb
    );
  $cron$
);

-- Verificação sem expor segredo:
-- select jobid, jobname, schedule, active from cron.job
--   where jobname = 'google-sync-hourly';
-- select id, client_id, source, status, started_at, finished_at, records, error
--   from public.sync_logs order by started_at desc limit 20;
```

Alternativa equivalente: job externo (Cron/GitHub Actions/etc.) chamando POST
com o mesmo header; registrar aqui o mecanismo escolhido antes de desligar
syncs manuais.

Estado verificado neste ambiente (2026-12-12): extensões 'pg_cron' e 'pg_net'
ativas; Vault contém nome 'GOOGLE_CRON_SECRET' (valor nunca impresso); segredo
da Edge Function e Vault foram rotacionados para um valor gerado localmente e
casado sem imprimir; schedule 'google-sync-hourly' ACTIVE em '0 * * * *';
PG_NET + Vault + Edge + header 'x-cron-secret' verificado com HTTP 200 e
'{clients:0,upsertedReviews:0,upsertedMetrics:0,errors:[]}'. Sem conexões
'connected', nenhuma linha de 'sync_logs' por cliente é criada e nenhum piloto
real foi sincronizado. Agendamento real só produz sync quando um piloto
não-seed estiver conectado + location + endpoints GBP confirmados.

### Endpoints ainda "to confirm with owner" (spike §2/§4)

A documentação oficial da Google Business Profile não pôde ser lida (404 /
rate limit). _shared/google.ts isola em constantes: 'GOOGLE_OAUTH_*',
'GBP_API_BASE_URL', 'GBP_ACCOUNTS_LOCATIONS_LIST_PATH' (confirmado no spike §1),
'GBP_LOCATION_GET_PATH_TEMPLATE', 'GBP_REVIEWS_LIST_PATH_TEMPLATE',
'GBP_PERFORMANCE_METRICS_PATH_TEMPLATE'. Confirmado pelo dono no Google Cloud:
projeto, tela de consentimento, API ativada, credenciais OAuth, escopo
'business.manage' (ou readonly equivalente), location do piloto (cliente real,
não seed) visível; o piloto só sincroniza depois que esses paths + campos +
escopos forem preenchidos. Sem eles, per-client error visível; os demais
clientes não são afetados. Fallback registrado: Places API (New), sem métricas
de performance, se a leitura GBP não for liberada. Estado da verificação real
neste ambiente: ver task-14-report.md.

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
