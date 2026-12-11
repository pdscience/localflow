# Portal do Cliente + Google (Fases 0-1 + spike/sync Google) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Tornar o LocalFlow usável (gestor com banco populado, MRR sem preço fixo no código), dar a cada cliente um portal com login próprio onde ele só vê o próprio negócio e cria solicitações, ligar a caixa de entrada do gestor, publicar em hospedagem real, e sincronizar perfil/avaliações/métricas do Google Business Profile (leitura) com reconciliação segura da primeira sync.

**Architecture:** Papel do usuário resolvido no login (gestor x cliente) via tabela client_access + RLS aditiva (is_client_of/can_access_client). Portal é sub-app separado (/portal/*) com shell próprio e queries filtradas por client_id (nunca o bootstrap completo do gestor). Convite de cliente e integração Google vivem em Edge Functions Supabase (service_role só no servidor); lógica pura de sync/reconciliação em módulo compartilhado testável pelo Vitest. Fase 3 (escrita no Google) fica fora, conforme a spec.

**Tech Stack:** Vue 3, Vite 7, Pinia 3, Vue Router 5, Tailwind CSS 4, Supabase (Postgres/Auth/RLS/Edge Functions), Vitest 4, TypeScript ~5.9, Node >=20.19.

**Spec:** docs/superpowers/specs/2026-12-11-portal-cliente-google-design.md

## Global Constraints

- Login único de gestor (1 agência) com N clientes empresariais; vários logins por empresa, todos papel dono, sem acesso restrito de funcionário na v1.
- Valores monetários em BRL; datas ISO no banco; segredos apenas no servidor (chave publishable no front; service_role e segredos OAuth do Google nunca no navegador nem commitados).
- Sem cadastro público de contas: contas nascem pelo gestor (cliente via Edge Function) ou no Auth por ação do dono.
- Não vira mini-GHL: sem builder de site/funil, sem pipeline de CRM, sem campanhas, sem gateway de pagamento, sem escrita no Google nesta entrega.
- Conta Google conectada é a da agência (dono confirmou 2026-12-11 que os perfis reais já estão sob ela); piloto da Fase 2 é cliente real, nunca o seed.
- Deploy de backend via Supabase CLI com login do dono (spec §11); SQL novo sempre como migration numerada versionada.
- Workspace sem repositório git (decisão anterior): cada tarefa termina em checkpoint verde (testes + type-check + build) e registro no ledger ao final. Não inicializar git sem pedido explícito do dono.
- Baseline verificada: 39 testes unitários verdes, type-check e build verdes; banco Supabase com as 11 tabelas mas vazias (seed pendente).

## Review Focus

1. Usuário-cliente sem vínculo (ou desativado) abre /portal e o painel do gestor — esperado: tela de acesso não vinculado, nenhum dado na tela nem via REST (Tasks 3-4).
2. Cliente A, via API direta com seu JWT, lê a empresa B ou grava fatura/avaliação/solicitação concluída — esperado: zero linhas e escrita recusada pela RLS (Task 3).
3. Primeira sincronização do Google encontra avaliações digitadas à mão — esperado: nenhuma duplicação; divergentes só saem com backup e confirmação do gestor (Tasks 13 e 15).
4. Token do Google revogado/expirado — esperado: selo de desatualizado e erro visível; nada do manual é apagado (Tasks 14-15).
5. Refresh em deep-link (/portal/avaliacoes, /reset-password) e link de reset aberto do e-mail — esperado: carrega o app publicado, não 404 (Task 11).

## File Structure

Criar:
- supabase/config.toml — projeto CLI versionado.
- supabase/migrations/0002_preco_notas_origem.sql — price_monthly, client_internal_notes (cópia de clients.notes + remoção da coluna), origin/requested_by em update_requests.
- supabase/migrations/0003_portal_access_rls.sql — client_access, funções is_client_of/can_access_client/get_my_agency_contact, policies aditivas do portal.
- supabase/migrations/0004_google_sync_schema.sql — google_connections, google_tokens (sem acesso a authenticated/anon), sync_logs, pre_google_backup, colunas google_*, uniques de sync.
- supabase/functions/_shared/manager.ts — autenticação de gestor para Edge Functions.
- supabase/functions/_shared/google.ts — state OAuth assinado, troca de código, HTTP da GBP API (endpoints do spike, Task 12).
- supabase/functions/_shared/googleSync.ts — funções puras de mapeamento e reconciliação (testáveis no Vitest).
- supabase/functions/invite-client-user/index.ts; supabase/functions/google-connect/index.ts; supabase/functions/google-callback/index.ts; supabase/functions/google-sync/index.ts.
- scripts/portal-rls-check.mjs — aceite de RLS com 2 empresas/usuários de teste descartáveis.
- src/utils/roles.ts (+test) — resolução pura de papel/rota pós-login.
- src/api/portal.ts (+test), src/utils/portal.ts (+test), src/stores/portal.ts (+test).
- src/components/portal/PortalLayout.vue; src/views/portal/PortalHomeView.vue, PortalGoogleView.vue, PortalReviewsView.vue, PortalRequestsView.vue, PortalInvoicesView.vue, PortalChangePasswordView.vue (+testes de montagem das telas com store mockada).
- src/views/ResetPasswordView.vue; src/views/UnlinkedAccessView.vue; src/views/InboxView.vue.
- src/components/ClientAccessManager.vue; src/api/clientAccess.ts (+test); src/api/google.ts.
- docs/runbooks/portal-deploy.md; docs/runbooks/production-deploy.md; docs/runbooks/google-pilot-acceptance.md.
- docs/superpowers/spikes/2026-12-11-google-read-spike.md — relatório do spike (gate da Fase 2).

Modificar:
- src/types/database.ts, src/types/index.ts; src/stores/auth.ts; src/router/index.ts; src/App.vue.
- src/api/localflow.ts, src/stores/localflow.ts, src/utils/insights.ts (+testes).
- src/views/DashboardView.vue, src/views/ClientsView.vue, src/views/LoginView.vue, src/views/SettingsView.vue; src/components/ClientForm.vue.
- src/data/mock.ts (priceMonthly nos planos; clients[] permanece como fixture de testes), supabase/seed.sql (notas para client_internal_notes), .env.example (só nomes públicos), package.json (remover leaflet/@types/leaflet não usados).

---

### Task 1: Fase 0 operacional + scaffold Supabase CLI

**Files:**
- Create: supabase/config.toml; docs/runbooks/portal-deploy.md
- Modify: .env.example

**Interfaces:**
- Consumes: VITE_SUPABASE_URL/VITE_SUPABASE_PUBLISHABLE_KEY atuais (.env.local).
- Produces: projeto linkado no CLI (project ref extraído do host da URL); nomes de segredos de servidor para as Edge Functions: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_STATE_SECRET, GOOGLE_CRON_SECRET (service_role é injetado pelo runtime).

- [ ] **Step 1: Criar a conta gestora e aplicar o seed (dono, builder guiando)**
Seguir docs/runbooks/portal-deploy.md: criar usuário no Auth com o mesmo e-mail do seed; conferir em auth.users antes; rodar supabase/seed.sql; desligar sign-up público. Verificação: login mostra 5 clientes e 6 planos.
- [ ] **Step 2: Scaffold CLI sem apagar o existente**
Rodar supabase init apenas se config.toml não existir. Conferir supabase migration list: se 0001 constar só como local, marcar como aplicado no remoto somente após conferir tabelas/policies no banco (supabase migration repair --status applied 0001). Linkar com supabase link --project-ref <ref da URL>.
- [ ] **Step 3: Verificação**
Run: supabase --version && supabase migration list && npm run test:unit -- --run
Expected: CLI responde, projeto linkado, 39 testes seguem verdes.
- [ ] **Step 4: Checkpoint** — registrar no ledger; se a Fase 0 não fechar, parar aqui (Tasks seguintes presumem banco populado).

### Task 2: Preço numérico, notas internas e origem da solicitação

**Files:**
- Create: supabase/migrations/0002_preco_notas_origem.sql
- Modify: src/types/database.ts, src/types/index.ts, src/api/localflow.ts, src/stores/localflow.ts, src/utils/insights.ts, src/utils/insights.test.ts, src/api/localflow.test.ts, src/data/mock.ts, supabase/seed.sql, src/components/ClientForm.vue

**Interfaces:**
- Consumes: schema 0001 + seed (Task 1).
- Produces: PlanRow.price_monthly (number|null) e Plan.priceMonthly (number|null, em types/index.ts, para o mock tipar); Company.planPriceMonthly (number); ClientRow sem notes; InternalNoteRow {client_id, notes, updated_at}; UpdateRequest.origin ('manager'|'client'|'system') e requestedBy; summarizeClients lê planPriceMonthly (owner/null conta 0); createClientRecord/updateClientRecord aceitam internalNotes no lugar de notes; novo api.saveInternalNote(clientId, notes).

- [ ] **Step 1: Teste que falha (preço vindo do cadastro)**
insights.test.ts: mocks com priceMonthly (starter 197, pro 497, presence 297, maintenance 249, localpro 297, owner 0) mantêm o revenueByPlan atual; novo caso: cliente pro com planPriceMonthly=600 muda revenueByPlan.pro para 600.
- [ ] **Step 2: Migration 0002**
plans.price_monthly numeric NULL + backfill por id (owner NULL); client_internal_notes (PK client_id, FK cascade, RLS só dono via owns_client) recebe cópia de clients.notes e então clients.notes é removida; update_requests.origin default 'manager' (backfill 'manager') e requested_by uuid NULL refs auth.users. Aplicar via CLI ou SQL Editor guardando o arquivo; conferir colunas.
- [ ] **Step 3: Tipos e mapeamento**
mapRowsToClients recebe plans e internalNotes no BootstrapRows: company.notes vem da nota interna, company.planPriceMonthly = price_monthly ?? 0. fetchBootstrap busca client_internal_notes. createClientRecord grava cliente sem notes e a nota interna; updateClientRecord persiste internalNotes via upsert na tabela nova. ClientForm: rótulo "Observações internas", emite internalNotes.
- [ ] **Step 4: Remover preços fixos e faxina de dependências**
Apagar monthlyPrice (insights.ts) e o mapa de mrr (stores/localflow.ts); ambos somam planPriceMonthly só para active/onboarding. Adicionar priceMonthly aos 6 planos de mock.ts (owner=0) e à interface Plan. Remover leaflet e @types/leaflet (npm uninstall), conferindo antes com grep -rn leaflet src (esperado: vazio). Os dados de src/data/mock.ts permanecem como fixture de testes (não remover clients[] nesta entrega).
- [ ] **Step 5: Seed continua válido**
supabase/seed.sql: remover coluna notes do INSERT de clients; inserir as 2 notas em client_internal_notes.
- [ ] **Step 6: Verificar**
Run: npm run test:unit -- --run && npm run type-check && npm run build
Expected: verde; grep -rn monthlyPrice src retorna vazio.

### Task 3: Acesso do cliente (client_access + RLS) e convite por Edge Function

**Files:**
- Create: supabase/migrations/0003_portal_access_rls.sql, supabase/functions/_shared/manager.ts, supabase/functions/invite-client-user/index.ts, scripts/portal-rls-check.mjs
- Modify: src/types/database.ts (ClientAccessRow + tabela)

**Interfaces:**
- Consumes: owns_client (0001), nota interna só-gestor (Task 2).
- Produces: is_client_of(uuid)->boolean, can_access_client(uuid)->boolean (security definer); rpc get_my_agency_contact() -> {agency,phone,email}|null; tabela client_access {id, user_id UNIQUE, client_id, active, must_change_password, created_at} (sem role na v1: todo vínculo é dono); Edge Function invite-client-user POST {clientId,email} com JWT de gestor dono -> 201 {userId,tempPassword,clientId}; erros JSON {error} com 400/401/403/409.
- _shared/manager.ts: export async function requireManagerForClient(req, clientId): Promise<{userId:string}> — valida Bearer via auth.getUser, confere clients.user_id com service client, lança erro com status para o handler mapear.

- [ ] **Step 1: Migration 0003 (RLS aditiva)**
client_access com RLS (gestor CRUD nas linhas dos próprios clientes; cliente SELECT só a própria). Funções acima. Policies novas: clients/client_sites/google_profiles SELECT via is_client_of; reviews SELECT via is_client_of (escrita só gestor, como em 0001); update_requests SELECT via is_client_of e INSERT WITH CHECK (is_client_of(client_id) AND status='pending' AND origin='client'); invoices SELECT via is_client_of; plans SELECT para authenticated; service_entries/performance_metrics/recommended_actions sem policy de cliente. get_my_agency_contact() security definer retorna o settings do gestor dono da empresa do chamador. drop policy if exists antes de recriar onde houver sobreposição.
- [ ] **Step 2: invite-client-user**
Handler: Authorization -> requireManagerForClient; validar e-mail; senha temporária via crypto.getRandomValues (16+ chars); auth.admin.createUser({email,password,email_confirm:true,user_metadata:{portal_must_change_password:true}}); inserir client_access(active=true,must_change_password=true); responder tempPassword uma única vez. Deploy: supabase functions deploy invite-client-user.
- [ ] **Step 3: Script de aceite de RLS**
scripts/portal-rls-check.mjs (Node; SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY do ambiente local, nunca commitadas): cria 2 empresas+usuários de teste sob o gestor, acessos A/B, e assert: JWT de A lê só A (clients, reviews, invoices) e zero de B; A insere solicitação pending origin client (ok), tenta status done (rejeitado) e update em invoices (recusado); A lê get_my_agency_contact. Apaga os dados de teste ao final. Expected: todas as linhas PASS.
- [ ] **Step 4: Verificar**
Adicionar tipos; Run: npm run test:unit -- --run && npm run type-check; deploy da função e rodar o script. Expected: script PASS; 403 para usuário sem posse.


### Task 4: Papel do usuário, guardas de rota, reset de senha e shells separados

**Files:**
- Create: src/utils/roles.ts, src/utils/roles.test.ts, src/views/ResetPasswordView.vue, src/views/UnlinkedAccessView.vue
- Modify: src/stores/auth.ts, src/stores/auth.test.ts, src/router/index.ts, src/router/index.test.ts, src/App.vue, src/views/LoginView.vue

**Interfaces:**
- Consumes: client_access e posse de gestor via settings/clients/plans (Tasks 1-3).
- Produces: type AccessRole = 'manager'|'client'|'none'; resolvePostLoginPath({role, mustChangePassword, redirect}): string — client+mustChange -> '/portal/trocar-senha'; manager+mustChange -> '/reset-password?first=1'; senão home do papel ('/' ou '/portal'), respeitando redirect apenas se for do mesmo papel; none -> '/sem-acesso'. Store auth expõe role, portalClientId, mustChangePassword, resolveAccess(), requestPasswordReset(email), updatePassword(password). Rotas com meta.role ('manager'|'client'|'public'), incl. /portal/trocar-senha, /reset-password, /sem-acesso, /inbox (tela na Task 9).

- [ ] **Step 1: Testes puros de papel/rota**
roles.test.ts: manager->'/', client->'/portal', mustChange client->'/portal/trocar-senha', mustChange manager->'/reset-password?first=1', none->'/sem-acesso', redirect cruzado ignorado (client com redirect='/' cai em /portal).
- [ ] **Step 2: resolveAccess na store**
Após init/signIn: buscar client_access do usuário (client_id, must_change_password, active=false conta como none) e checar gestor (settings OU clients.user_id OU plans.user_id; o seed garante settings/plans). Gravar role/portalClientId/mustChangePassword (aceitar também user_metadata.portal_must_change_password). Estender mocks de auth.test.ts (supabase.from encadeado) sem quebrar os testes atuais.
- [ ] **Step 3: Rotas e guard**
Adicionar /reset-password e /sem-acesso (públicas com sessão), /inbox (manager), /portal + filhas (client) com componentes preguiçosos (telas reais nas Tasks 6-7; aqui, placeholders mínimos que renderizam o título). Guard: público passa; sem sessão -> /login com redirect; manager em rota client -> '/'; client em rota manager -> '/portal'; none em rota protegida -> '/sem-acesso'; mustChange só atravessa para a rota de troca do seu papel.
- [ ] **Step 4: Shell separado**
App.vue: shell do gestor somente para role manager em rotas manager; rotas client/public renderizam só <router-view/> (PortalLayout entra na Task 6). O watch que carrega a store do gestor só roda para manager; demais papéis limpam a store. LoginView usa resolvePostLoginPath.
- [ ] **Step 5: Verificar**
Run: npm run test:unit -- --run && npm run type-check && npm run build
Expected: roles/auth/router verdes (incluir novas rotas em router/index.test.ts); manual: cliente de teste cai em /portal sem sidebar do gestor; usuário sem vínculo cai em /sem-acesso.

### Task 5: API e store do portal + resumo puro

**Files:**
- Create: src/api/portal.ts, src/api/portal.test.ts, src/utils/portal.ts, src/utils/portal.test.ts, src/stores/portal.ts, src/stores/portal.test.ts

**Interfaces:**
- Produces: PortalData {client, site, google, planName, reviews, requests, invoices, agency} (tipos Row existentes; agency:{agency,phone,email}|null); fetchPortalData(clientId): Promise<PortalData> — queries paralelas filtradas por client_id, planName via plans.id, agency via rpc get_my_agency_contact; createPortalRequest(clientId, requestedBy, {title,description}): Promise<RequestRow> insere status 'pending', origin 'client'.
- buildPortalSummary(data): {rating, count, distribution (5 valores, 5->1), lastReviewDate, lastReviewReplied (boolean|null), googleCompleteness, hasSite, openRequests, currentInvoice} — currentInvoice: primeiro overdue, senão primeiro pending, senão null.
- Store portal: {data, summary (computed), loading, saving, error, load(clientId), addRequest(input): Promise<boolean> (usa auth.user.id; valida título não vazio; recarrega ao concluir), clear()}.

- [ ] **Step 1: Testes do resumo puro**
Fixture PortalData: média/distribuição sobre as reviews; sem reviews -> rating 0, count 0, lastReviewReplied null; overdue tem prioridade sobre pending como currentInvoice.
- [ ] **Step 2: api/portal.ts**
Padrão de mock de api/localflow.test.ts (from/select/eq/order). Toda query com eq('client_id', clientId); createPortalRequest envia exatamente {client_id, status:'pending', origin:'client', requested_by, title, description} já trimados pelo chamador.
- [ ] **Step 3: Store do portal**
load()/addRequest() espelhando o padrão run() da store do gestor (saving/error/retorno boolean), sem importar fetchBootstrap.
- [ ] **Step 4: Verificar**
Run: npm run test:unit -- --run src/api/portal.test.ts src/utils/portal.test.ts src/stores/portal.test.ts && npm run type-check. Expected: PASS.

### Task 6: Telas do portal — layout e leituras (início, Google, avaliações, financeiro, trocar senha)

**Files:**
- Create: src/components/portal/PortalLayout.vue, src/views/portal/PortalHomeView.vue, src/views/portal/PortalGoogleView.vue, src/views/portal/PortalReviewsView.vue, src/views/portal/PortalInvoicesView.vue, src/views/portal/PortalChangePasswordView.vue
- Modify: src/router/index.ts (filhas de /portal apontando para as telas reais)
- Test: src/views/portal/PortalHomeView.test.ts

**Interfaces:**
- Consumes: usePortalStore (data, summary, loading, error), auth store (updatePassword, signOut).
- Produces: /portal, /portal/google, /portal/avaliacoes, /portal/financeiro, /portal/trocar-senha. PortalChangePasswordView: valida senha >= 8 e confirmação, chama updatePassword, sucesso -> mustChangePassword=false e navega para /portal.

- [ ] **Step 1: Layout do cliente**
Cabeçalho com agência/empresa e Sair; navegação inferior no mobile (Início, Google, Avaliações, Pedidos, Financeiro) e superior no desktop; alvos de toque >= 44px; sem busca/sino do gestor.
- [ ] **Step 2: Telas de leitura sobre o summary**
Home: ★ média (1 casa), nº de avaliações, completude do Google, site ou "Sem site cadastrado", última avaliação + respondida/aguardando, pedidos em aberto, fatura atual traduzida. Google: nome, categoria, endereço, telefone, horário, fotos, posts, completude, verificado (+ link externo se profile_url existir — campo da Task 13, renderizar só quando presente). Avaliações: distribuição 5->1 com barras e lista completa. Financeiro: Mês/Valor/Status/Pago em, sem ações.
- [ ] **Step 3: Troca de senha forçada**
Formulário da Task 4 (rota de troca do cliente); erro não limpa os campos.
- [ ] **Step 4: Verificar**
Teste de montagem da Home com store mockada (fixture: nota 4.5, sem site) assertindo textos-chave. Run: npm run test:unit -- --run src/views/portal/PortalHomeView.test.ts && npm run build. Manual a 375px: navegar pelas telas como cliente A.


### Task 7: Portal — solicitações do cliente

**Files:**
- Create: src/views/portal/PortalRequestsView.vue, src/views/portal/PortalRequestsView.test.ts
- Modify: src/router/index.ts (rota /portal/solicitacoes)

**Interfaces:**
- Consumes: portal store addRequest({title,description}) e data.requests.
- Produces: formulário Título*/Descrição (sem prioridade — quem prioriza é o gestor); lista com badge traduzido (Pendente/Em andamento/Concluído) + data; campos só limpam quando addRequest retorna true.

- [ ] **Step 1: Teste do formulário**
Store mockada: título vazio não chama addRequest; título válido chama 1 vez com valores trimados e limpa campos; retorno false mantém valores e mostra erro.
- [ ] **Step 2: Implementar a tela**
Linguagem visual do gestor, textos do cliente. Vazio: "Nenhuma solicitação ainda. Peça uma atualização quando precisar."
- [ ] **Step 3: Verificar**
Run: npm run test:unit -- --run src/views/portal/PortalRequestsView.test.ts && npm run type-check. Manual: cliente A cria pedido (Pendente) -> gestor conclui no Dashboard -> portal mostra Concluído ao recarregar.

### Task 8: Gestor — gerenciar o login do cliente na tela Clientes

**Files:**
- Create: src/components/ClientAccessManager.vue, src/api/clientAccess.ts, src/api/clientAccess.test.ts
- Modify: src/views/ClientsView.vue (seção no painel do cliente selecionado)

**Interfaces:**
- Produces: listClientAccess(clientId): Promise<ClientAccessRow[]>; inviteClientUser(clientId,email): Promise<{userId,tempPassword}> via supabase.functions.invoke('invite-client-user',{body:{clientId,email}}); setClientAccessActive(id,active): Promise<void>.
- ClientAccessManager: props {clientId, clientName}; lista acessos (status ativo/inativo, criado em — o e-mail não fica em client_access na v1); formulário de convite exibe tempPassword uma única vez com botão Copiar e aviso para entregar fora do sistema.

- [ ] **Step 1: Testes da API**
Mock de functions.invoke e from(): body {clientId,email} exato, retorno repassado, erro da função vira Error com a mensagem.
- [ ] **Step 2: Componente**
Convite com validação de e-mail; lista com Desativar/Reativar (confirmação simples); senha temporária em destaque somente após sucesso.
- [ ] **Step 3: Integrar em ClientsView**
Seção "Acesso do cliente ao portal" no painel do cliente selecionado, montando ClientAccessManager com o id corrente.
- [ ] **Step 4: Verificar**
Run: npm run test:unit -- --run src/api/clientAccess.test.ts && npm run build. Manual: convidar cliente de teste pela UI, entrar com a temporária, trocar senha, desativar acesso e confirmar bloqueio.

### Task 9: Gestor — caixa de entrada de solicitações e alertas por preferência

**Files:**
- Create: src/views/InboxView.vue
- Modify: src/utils/insights.ts, src/utils/insights.test.ts (e alerts.test.ts se usar buildAlerts), src/App.vue, src/views/DashboardView.vue, src/router/index.ts (nav "Solicitações")

**Interfaces:**
- Produces: flattenOpenRequests(clients): Array<{clientId, clientName, request}> — só status != done, ordenado por prioridade (high, medium, low) e depois createdAt crescente.
- buildAlerts(clients, options?: {today?: Date; prefs?: {notify_requests,notify_reviews,notify_domains,notify_invoices}|null}) — prefs null mantém comportamento atual; cada tipo respeita sua preferência; solicitação origin='client' pendente gera alerta severity 'high' imediato (se notify_requests ligado).

- [ ] **Step 1: Testes primeiro**
(a) notify_requests=false suprime alertas de solicitação mas mantém fatura; (b) pedido do cliente de hoje (origin client, pending) gera alerta high sem esperar 14 dias; (c) flattenOpenRequests ordena prioridade->data e ignora done.
- [ ] **Step 2: Implementar em insights.ts**
Options com parse retrocompatível nos testes existentes (atualizar chamadas). Cada bloco condicionado à preferência. Demais regras intactas (domínio -60d, review sem resposta >14d, review velha >30d, solicitação antiga >14d).
- [ ] **Step 3: InboxView**
Linhas: empresa, título, resumo, prioridade, idade ("hoje"/"há X dias"), origem (Cliente/Gestor); botão para /dashboard?client=<id>&tab=requests; contagem de pendentes do cliente no item de menu do App.
- [ ] **Step 4: Verificar**
Run: npm run test:unit -- --run && npm run type-check. Manual: desligar notify_requests some com alertas de solicitação no sino; novo pedido do cliente gera alerta imediato ao religar.

### Task 10: Histórico editável e registro automático ao concluir solicitação

**Files:**
- Modify: src/api/localflow.ts, src/api/localflow.writes.test.ts, src/stores/localflow.ts, src/views/DashboardView.vue

**Interfaces:**
- Produces: api.createHistoryRecord(clientId,{type,description,responsible,status,date}): Promise<HistoryRow>; store.addHistory(clientId,input) via run(); store.finishRequest(clientId, request:{id,title}): Promise<boolean> — no mesmo run(): saveRequestStatus(done) e então createHistoryRecord({type:'Solicitação concluída', description:title, responsible:'Agência', status:'done', date:hoje ISO}).

- [ ] **Step 1: Teste da API**
Insert em service_entries com client_id/campos exatos; erro propaga (padrão de localflow.writes.test.ts).
- [ ] **Step 2: Store**
addHistory e finishRequest conforme o contrato; se o histórico falhar após o status salvo, erro visível (aceito na v1, sem transação multi-tabela — registrar no runbook).
- [ ] **Step 3: UI**
Aba Histórico ganha formulário (tipo, descrição, responsável, status, data default hoje). Select de status em Solicitações chama finishRequest quando o valor novo é done; setRequestStatus nos demais.
- [ ] **Step 4: Verificar**
Run: npm run test:unit -- --run && npm run build. Manual: concluir pedido do cliente de teste -> entrada nova aparece no Histórico e o portal mostra Concluído.


### Task 11: Hospedagem de produção (portal acessível de verdade)

**Files:**
- Create: public/_redirects (Cloudflare Pages) ou vercel.json (fallback, um só); docs/runbooks/production-deploy.md

**Interfaces:**
- Consumes: npm run build (dist), URL pública final.
- Produces: URL de produção estável com SPA fallback; Auth com redirect URLs de produção; somente variáveis públicas (VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY) no provedor.

- [ ] **Step 1: Criar a hospedagem**
Padrão: Cloudflare Pages — conta criada/autorizada pelo dono, build command npm run build, output dist. Se indisponível para o dono, parar, registrar a troca para Vercel no runbook e usar vercel.json com rewrites equivalentes.
- [ ] **Step 2: Fallback e ambiente**
_registro da regra /* /index.html 200 (ou rewrite Vercel); variáveis públicas no painel; rebuild.
- [ ] **Step 3: Auth no domínio real**
Adicionar a URL de produção e /reset-password às Redirect URLs do Supabase Auth; testar "esqueci minha senha" abrindo o link recebido já no domínio publicado.
- [ ] **Step 4: Aceite externo**
curl -I na raiz, /portal/avaliacoes e /reset-password (200 com index.html); login de gestor e de cliente pelo domínio; refresh em deep-link sem 404. Registrar a URL no runbook.

### Task 12: Spike Google (somente leitura) — gate da Fase 2

**Files:**
- Create: docs/superpowers/spikes/2026-12-11-google-read-spike.md (sem código de produto)

**Interfaces:**
- Produces: relatório com endpoints exatos, escopos OAuth, status da solicitação à GBP API (ou fallback Places API), location_id do piloto, quotas, e o mapeamento campo-a-campo que as Tasks 13-15 devem usar.

- [ ] **Step 1: Documentação vigente**
Na doc oficial atual da Google Business Profile API e da Performance API: endpoints de locations/perfil, reviews (listar e identificar respondida), performance; escopos mínimos; limites Places API (New) como fallback. Registrar URLs e data no relatório.
- [ ] **Step 2: Provar acesso com a conta da agência**
Com o projeto Google Cloud do dono: autorizar (modo teste se necessário) e listar locations acessíveis; confirmar o piloto (cliente real escolhido com o dono). Se o location não aparecer, registrar o passo operacional (pedir acesso de gerente) — a Fase 2 não avança para código até resolver.
- [ ] **Step 3: Decisão escrita**
Escolher GBP API (preferência) ou fallback Places API com limitações explícitas. Fixar no relatório: base URLs/paths, formato do review_id, campos de perfil disponíveis (completeness não vem da API), labels de métricas disponíveis.
- [ ] **Step 4: Gate**
Leitura pretendida não liberada -> atualizar spec/plano e pedir ok do dono antes de codar. Liberada -> Tasks 13-15 usam exatamente os valores do relatório.

### Task 13: Schema do sync e lógica pura (mapeamento + reconciliação)

**Files:**
- Create: supabase/migrations/0004_google_sync_schema.sql, supabase/functions/_shared/googleSync.ts, supabase/functions/_shared/googleSync.test.ts
- Modify: src/types/database.ts (GoogleConnectionRow, SyncLogRow; google_profiles.last_synced_at/profile_url; reviews.google_review_id; clients.google_location_id/google_place_id/google_reconciled_at)

**Interfaces:**
- Schema 0004: google_connections(id, user_id único refs auth.users, google_email, status pending|connected|expired|error, scopes text[], timestamps) RLS SELECT só do próprio gestor, escrita só service_role (revoke insert/update/delete de authenticated); google_tokens(connection_id PK, refresh_token, access_token, expires_at) com RLS habilitada, nenhuma policy e nenhum grant para authenticated/anon; sync_logs(id, client_id, source, status, started_at, finished_at, records, error, detalhe jsonb) SELECT só gestor dono; pre_google_backup(id, client_id, origem, payload jsonb, criado_em) SELECT só gestor dono; UNIQUE parcial reviews(client_id,google_review_id) WHERE NOT NULL; UNIQUE performance_metrics(client_id,label,period); google_profiles.last_synced_at timestamptz NULL.
- googleSync.ts (puro, sem I/O):
  - interface GoogleReviewInput {id, author, rating, text, date, replied}
  - normalizeReviewText(s): string (minúsculas, sem acento, espaços colapsados, trim)
  - planReconciliation(manual: ReviewRow[], google: GoogleReviewInput[]): {matches:{manualId,google}[]; unmatchedManual:ReviewRow[]; unmatchedGoogle:GoogleReviewInput[]} — casa só por autor normalizado + date + rating + texto normalizado exatos; duplicata no Google: primeira vence.
  - toProfilePatch(input: GoogleProfileInput): Partial<GoogleRow> — somente campos presentes; nunca completeness.
  - toMetricUpserts(clientId, period, values:{label,value,delta,trend}[]): Omit<MetricRow,'id'>[]
  - GoogleProfileInput/GooglePerformanceInput declarados com os nomes do relatório do spike.

- [ ] **Step 1: Testes puros primeiro**
(a) match exato após normalização; (b) texto divergente não casa (unmatched dos dois lados); (c) duplicatas no Google geram 1 entrada; (d) patch de perfil não toca completeness; (e) upserts de métricas com o period informado.
- [ ] **Step 2: Migration 0004**
Criar o schema acima; aplicar via CLI; conferir por SQL que authenticated não tem grant/policy em google_tokens e que as uniques existem.
- [ ] **Step 3: Implementar googleSync.ts** somente com as funções do contrato.
- [ ] **Step 4: Verificar**
Run: npm run test:unit -- --run supabase/functions/_shared/googleSync.test.ts && npm run type-check. Expected: PASS nos 5 casos.


### Task 14: Edge Functions do Google (connect, callback, sync + agendamento)

**Files:**
- Create: supabase/functions/_shared/google.ts, supabase/functions/_shared/google.test.ts, supabase/functions/google-connect/index.ts, supabase/functions/google-callback/index.ts, supabase/functions/google-sync/index.ts
- Modify: supabase/config.toml, docs/runbooks/portal-deploy.md (segredos)

**Interfaces:**
- _shared/google.ts: signState({clientId,returnTo,exp}): Promise<string> e verifyState(state): Promise<...> (HMAC-SHA256 com GOOGLE_STATE_SECRET; rejeita expirado/adulterado); exchangeCodeForTokens(code); ensureAccessToken(connection) renova se expirado; fetchJson autenticado com erro tipado GoogleAuthError('expired') para 401/403. Endpoints/base URLs exatamente os do relatório do spike (Task 12).
- google-connect (JWT de gestor): cria/atualiza google_connections(pending) e responde 302 ao consentimento com escopos do spike, redirect_uri = URL pública da google-callback, state com clientId/returnTo/exp(10min). Helper em _shared/manager.ts: getManagerUser(req) valida JWT e posse de gestor (settings/plans/clients) sem exigir clientId.
- google-callback (público, validado pelo state): troca o código, grava tokens via service_role, marca connected (+google_email se userinfo permitir), redireciona para returnTo somente se estiver na allowlist (origem de produção ou localhost), senão '/'; sufixo ?google=connected|error.
- google-sync: (a) manual = JWT de gestor, body {clientId?, dryRun?, applyReconciliation?}; (b) agendado = header x-cron-secret igual a GOOGLE_CRON_SECRET (comparação constante) sem clientId, processa todos os clientes conectados do(s) gestor(es). Por cliente: token válido -> perfil -> reviews -> métricas -> se google_reconciled_at nulo e apply=true: arquiva unmatchedManual em pre_google_backup, remove arquivados, atribui google_review_id aos matches, insere unmatchedGoogle (dryRun=true: não escreve nada, só devolve o plano) -> upserts -> google_profiles.last_synced_at -> sync_logs sempre. Resposta: {clients, upsertedReviews, upsertedMetrics, errors:[{clientId,error}]}; erro de um cliente não derruba os outros. Desconexão: body {disconnect:true} (JWT gestor) revoga/apaga tokens e marca status error/pending conforme o spike.
- Segredos via supabase secrets set: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_STATE_SECRET, GOOGLE_CRON_SECRET.

- [ ] **Step 1: Testes de state**
google.test.ts: sign+verify roundtrip; adulterado rejeita; exp passado rejeita. (WebCrypto do Node 20+.)
- [ ] **Step 2: _shared/google.ts + getManagerUser**
HMAC com crypto.subtle; troca/renovação de token; chamadas GBP com os paths do spike; GoogleAuthError em 401/403.
- [ ] **Step 3: connect + callback** conforme o contrato, com a allowlist de returnTo lida de env (GOOGLE_REDIRECT_BASE/FRONTEND_URL de produção + localhost).
- [ ] **Step 4: sync + reconciliação + agendamento**
Orquestrar googleSync.ts; dryRun sem escrita; apply com backup antes de remover; sync_logs em todo caminho. Configurar o agendamento do spike (pg_cron via pg_net para a URL da função com o header secreto, ou equivalente do projeto) — registrar o mecanismo escolhido no runbook.
- [ ] **Step 5: Deploy e prova**
supabase functions deploy google-connect google-callback google-sync; supabase secrets set dos 4 segredos; conectar pela UI/URL e rodar sync manual do piloto conferindo sync_logs. Run: testes das Tasks 13-14 verdes; supabase functions list mostra invite-client-user e as 3 do Google.

### Task 15: UI do gestor para o Google, frescor no portal e aceite do piloto

**Files:**
- Create: src/api/google.ts, src/api/google.test.ts, docs/runbooks/google-pilot-acceptance.md
- Modify: src/views/SettingsView.vue, src/views/DashboardView.vue (aba Google), src/views/portal/PortalHomeView.vue, src/views/portal/PortalGoogleView.vue, src/utils/portal.ts (estale: lastSyncedAt -> isStale)

**Interfaces:**
- api/google.ts: getGoogleConnection(): Promise<GoogleConnectionRow|null>; getLastSync(clientId?): Promise<SyncLogRow|null>; startGoogleConnect(returnTo): Promise<void> — obtém access_token da sessão, faz fetch na google-connect COM Authorization header e segue manualmente o redirect (token nunca na URL); requestGoogleSync({clientId?,dryRun?,applyReconciliation?}): Promise<SyncResult> via supabase.functions.invoke('google-sync'); disconnectGoogle(): Promise<void>.
- buildPortalSummary ganha lastSyncedAt (de google_profiles.last_synced_at) e isStale (lastSyncedAt nulo ou >48h em relação a hoje).

- [ ] **Step 1: api/google.ts + testes**
Mocks: sync manual envia {clientId}; dryRun envia {clientId,dryRun:true}; startGoogleConnect não coloca token na URL (assert sobre a chamada).
- [ ] **Step 2: Settings real**
Integrações: estado vindo de getGoogleConnection (Não conectado / Conectado como <email> / Expirado), última sync, botões Conectar Google e Desconectar (com confirmação).
- [ ] **Step 3: Dashboard aba Google**
Selo "atualizado em ..." por cliente; botões Sincronizar agora; na primeira sync (google_reconciled_at nulo): Ver prévia (dryRun) mostrando contagens matched/só-manual/só-Google, depois Aplicar reconciliação chamando apply; erros da função visíveis na tela; sucesso recarrega a store.
- [ ] **Step 4: Portal mostra frescor**
Home/Google: "Google atualizado em dd/mm/aaaa hh:mm" quando lastSyncedAt existe; se isStale, tarja "Dados do Google desatualizados — a agência já está cuidando disso."
- [ ] **Step 5: Aceite do piloto (runbook)**
Checklist executado com evidências: conectar a conta da agência; conferir DryRun contra o painel real do Google do piloto; aplicar reconciliação; contagem/média no portal batendo com o Google; segunda sync sem duplicatas; revogar no Google -> selo de desatualizado sem perder dados; reconectar e sincronizar OK. Arquivar prints/logs no runbook ao fechar.
- [ ] **Step 6: Verificação final**
Run: npm run test:unit -- --run && npm run type-check && npm run build && node scripts/portal-rls-check.mjs
Expected: tudo verde; registrar no ledger.

## Ledger (preencher ao executar)

- [ ] Fase 0 (Task 1)
- [ ] Task 2 — preço/notas/origem
- [ ] Task 3 — acesso/RLS/convite
- [ ] Task 4 — papéis/guardas
- [ ] Task 5 — API/store portal
- [ ] Task 6 — telas de leitura
- [ ] Task 7 — solicitações do cliente
- [ ] Task 8 — convite na UI do gestor
- [ ] Task 9 — inbox/alertas
- [ ] Task 10 — histórico
- [ ] Task 11 — hospedagem
- [ ] Task 12 — spike Google
- [ ] Task 13 — schema/puro sync
- [ ] Task 14 — Edge Functions Google
- [ ] Task 15 — UI/frescor/piloto

