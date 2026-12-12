# Runbook — Aceite do piloto Google (Fase 2, somente leitura)

Data: 2026-12-11
Spec: docs/superpowers/specs/2026-12-11-portal-cliente-google-design.md (§6.6, §6.7, §8)
Plan: docs/superpowers/plans/2026-12-11-portal-cliente-google.md (Task 15)
Spike: docs/superpowers/spikes/2026-12-11-google-read-spike.md

Este checklist é para o **aceite final com evidências**. Não marcar item sem print/log
salvo. Nenhum valor real de token, senha, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET,
GOOGLE_STATE_SECRET, GOOGLE_CRON_SECRET, refresh token ou access token pode aparecer
em prints, logs ou este arquivo. **service_role nunca no front.**

---

## 0. Estado desta entrega (honestidade)

- [ ] **NÃO** há piloto real executado neste repositório. Evidência automatizada:
  testes unitários + type-check + build. Aceite real depende do que resta abaixo.
- [ ] Confirmar que **não** é usado cliente seed (00000000-0000-4000-8000-00000000000*
  nem qualquer fixture). Piloto = **1 empresa real escolhida com o dono**, nunca o seed.
- [ ] Confirmar que nenhuma sync foi simulada/fabricada. Erros como
  GBP location get path to confirm with owner, google_connection_not_connected ou
  cliente sem location vinculado são estados reais, não sucesso.

---

## 1. Pré-requisitos externos (dono / Google Cloud Console)

- [ ] **Projeto Google Cloud da agência** existe.
- [ ] **Google Business Profile API** (ou equivalente My Business Business Information,
  conforme doc vigente) **ativada** no projeto.
- [ ] **Tela de consentimento OAuth** configurada; app em produção ou teste com conta da
  agência autorizada.
- [ ] **Escopo OAuth** incluído: https://www.googleapis.com/auth/business.manage
  (escopo mínimo confirmado no spike; escopos extra só se a doc vigente exigir).
- [ ] **Credenciais OAuth** (client ID + segredo) criadas. Valores gravados em
  supabase secrets set GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... pelo dono/operador;
  nunca em repo, .env.local commitado, print ou log.
- [ ] **Redirect URI** exata registrada no Google Cloud Console:
  <SUPABASE_URL>/functions/v1/google-callback
  (ou GOOGLE_CALLBACK_URL configurado no servidor se apontando para ela).
- [ ] Segredos de servidor presentes **com valor real** (não vazio):
  GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_STATE_SECRET, GOOGLE_CRON_SECRET.
- [ ] Origem de produção permitida: https://prismalocal.pages.dev
  (e/ou FRONTEND_URL); returnTo restrito à allowlist + localhost.
- [ ] **Conta Google da agência** conecta; os perfis reais dos clientes estão sob ela
  (confirmado pelo dono 2026-12-11).
- [ ] **Location do piloto** aparece na lista de locations acessíveis após o callback;
  clients.google_location_id aponta ao location real do piloto.
- [ ] Se o location **não** aparece: pedir **acesso de gerente** ao perfil (com o cliente)
  — passo operacional fora do código — antes de sincronizar. Clientes sem location
  acessível ficam fora do sync com erro visível, sem bloquear os demais.
- [ ] **Endpoints exatos** confirmados no **SPIKE** / doc vigente antes do aceite real:
  - GBP_LOCATION_GET_PATH_TEMPLATE — get-location / perfil
  - GBP_REVIEWS_LIST_PATH_TEMPLATE — lista de reviews + review_id + resposta do dono
  - GBP_PERFORMANCE_METRICS_PATH_TEMPLATE — métricas disponíveis + período + rótulos
  - GOOGLE_OAUTH_REVOKE_URL e formato de revogação
  - campos reais (nome, categoria, endereço, telefone, horário, fotos, posts, verificado,
    profile_url, replied, data, nota, autor), paginação, readMask, período, scopes.
  Se a leitura pretendida não for liberada: avaliar **Places API (New)** como fallback
  com limitações explícitas (sem métricas de performance); não inventar endpoint.

---

## 2. Conectar a conta da agência (UI)

- [ ] Login de **gestor**; abrir **Configurações → Integrações**.
- [ ] Estado inicial claro: **Não conectado** + botão **Conectar Google**.
- [ ] Clicar **Conectar Google**; confirmar; concluir consentimento do Google.
- [ ] Volta para /settings?google=connected; estado **Conectado como <email da agência>**;
  google_connections.status = connected. Em erro: ?google=error, estado erro, nada apagado.
- [ ] **Última sync** (de sync_logs, source=google) mostra
  Nenhuma sincronização registrada. até a primeira execução; depois
  Google atualizado em dd/mm/aaaa hh:mm.

---

## 3. Reconciliação da primeira sync — prévia antes de gravar

Nenhuma escrita na prévia. dryRun=true **não** toca google_profiles, reviews,
performance_metrics, google_tokens, sync_logs, pre_google_backup, google_reconciled_at.
**Não aplicar** sem conferir.

Dashboard → cliente piloto → aba **Google**.

### 3.1 Localizar o que está sendo reconciliado
- [ ] Registrar clients.google_reconciled_at **nulo** (primeira sync).
- [ ] Registrar contagens antes no LocalFlow (avaliações manuais, métricas por
      rótulo/período, perfil) e no **painel real do Google** do piloto.
- [ ] Registrar clients.google_location_id correto.

### 3.2 Clicar **Ver prévia da reconciliação**
Confere requestGoogleSync({ clientId, dryRun: true }). **Sem gravar.**

Contagem mostrada (por cliente; ver plans[].reconciliation):
- [ ] **Casadas** (matches): avaliações manuais casadas com linhas do Google por
      **autor normalizado + data + nota + texto normalizado exatos**; duplicata no Google
      não duplica; primeira vence. Espera-se nenhuma duplicação em contagem/média.
- [ ] **Só manuais** (unmatchedManual): linhas manuais sem par. Serão **arquivadas em
      pre_google_backup (origem reviews) ANTES de remover**; nunca apagar sem backup.
- [ ] **Só no Google** (unmatchedGoogle): linhas do Google sem par manual; serão inseridas.
- [ ] **Métricas por rótulo** (metricReplaceableManual, metricIncomingLabels;
      period, label, UNIQUE(client_id,label,period)): linhas manuais com rótulo
      entregue pelo Google serão arquivadas/substituídas **com backup**. Só entra o que a
      Performance API entregar. **"Visitas ao site" manual é preservada**; rótulos não
      mapeados e completeness não são apagados; nenhuma métrica é inventada.
- [ ] sync_logs desta prévia permanece inalterado (dry-run).
- [ ] Comparar contagens/média previstas contra o Google real do piloto; resolver
      divergências **antes** de aplicar.

### 3.3 Clicar **Aplicar reconciliação** (confirmação obrigatória)
Confere requestGoogleSync({ clientId, applyReconciliation: true }). Botão pede
**confirmação**; só aplica quando reconciliation.needed (primeira sync pendente).
A ordem aplicada é: matches recebem google_review_id; unmatchedManual →
pre_google_backup → remover; unmatchedGoogle → inserir; upserts de reviews
(client_id, google_review_id); upserts de métricas; perfil; google_reconciled_at.
**Backup antes de remover/substituir. Nada é apagado sem backup.** Falha per-client
não marca google_reconciled_at; não assumir rollback atômico entre chamadas até
confirmar — fazer conferência antes de repetir.

Evidências a anexar:
- [ ] print da prévia com contagens Casadas / Só manuais / Só no Google
- [ ] pre_google_backup com origem, payload, criado_em (sem segredos) para linhas removidas/substituídas
- [ ] contagens antes/depois em LocalFlow + Google real
- [ ] sync_logs status=success + detalhe.reconciliation (applied=true; contagens)

---

## 4. Conteúdo sincronizado + frescor

### 4.1 Perfil do Google (google_profiles)
- [ ] name, category, address, phone, hours, photos, posts, verified, profile_url
      quando a API entregar. **Campos não mapeados permanecem**.
- [ ] completeness **não vem da API**; nunca inventar; valor manual/recomputado atual preservado.
- [ ] last_synced_at atualizado em sync com sucesso; last_synced_at/dados antigos
      preservados em erro.

### 4.2 Avaliações (reviews)
- [ ] google_review_id, autor, nota, texto, data, replied (resposta do dono na origem).
- [ ] Contagem e média no portal e no painel batem com o Google real; **não há duplicação**
      após segunda sync; avaliações manuais não casadas só removidas com backup;
      google_review_id NULL manual sem par reconciliado conforme prévia.

### 4.3 Métricas (performance_metrics)
- [ ] Só o que a Performance API entregar (ex.: visualizações, ligações, rotas, pesquisas),
      label, value, delta, trend, period; upsert (client_id,label,period).
- [ ] **"Visitas ao site" (Analytics) não é inventada**; métrica manual permanece.

### 4.4 Selo de frescor
- [ ] Portal **Início** e **Google**: Google atualizado em dd/mm/aaaa hh:mm quando
      google_profiles.last_synced_at não é nulo e idade < **48h**.
- [ ] Âmbar Dados do Google desatualizados — a agência já está cuidando disso. quando
      isStale (nulo ou >48h em relação a hoje) **ou erro recente**; dados antigos
      permanecem, nada manual é apagado.
- [ ] Dashboard aba Google: selo Google atualizado em … / Google sem sincronização,
      erros da função visíveis; **Sincronizar agora**.

---

## 5. Sync 2x sem duplicar + agendamento

- [ ] **Sincronizar agora** (requestGoogleSync({ clientId })) com sucesso; registrar
      sync_logs status=success, records, started_at, finished_at, detalhe;
      store recarregado.
- [ ] **Segunda sync** imediata; contagens/média idênticas; reviews sem novas linhas
      duplicadas por google_review_id; métricas upsertadas por (client_id,label,period);
      perfil atualizado; google_reconciled_at já preenchido.
- [ ] Agendamento ativo e testado quando aplicável (mecanismo escolhido no runbook
      portal-deploy; referência google-sync-hourly, header x-cron-secret em
      **servidor**, nunca no front); scheduled processa todos os clientes conectados;
      per-client errors não derrubam os demais; scheduled applyReconciliation=false.
- [ ] sync_logs em erro para clientes com falha; outros clientes continuam; erro
      sanitizado; nenhum segredo em logs.

---

## 6. Revogação / erro / desconexão

### 6.1 Token revogado ou expirado no Google
- [ ] Revogar acesso da agência no Google (ou simular 401/403 confirmado pela doc).
- [ ] Rodar **Sincronizar agora**; sync_logs.status=error, erro visível no Dashboard;
      google_connections.status=expired quando GoogleAuthError(expired).
- [ ] google_profiles, reviews, performance_metrics, google_review_id, backups,
      pre_google_backup, sync_logs antigos **não são apagados**; dados manuais
      não mapeados intactos.
- [ ] Portal mostra dados já sincronizados + selo **Dados do Google desatualizados…**
      (conforme last_synced_at >48h / erro recente); nada foi inventado.
- [ ] **Reconectar** (Conectar Google) e sincronizar; google_connections.status=connected;
      last_synced_at atualiza; contagens/média voltam a bater; sem duplicação.

### 6.2 Desconectar (botão **Desconectar** com confirmação)
- [ ] Confirmar diálogo; chamar disconnectGoogle() ({ disconnect: true }).
- [ ] Revogação no Google **best-effort**; tokens locais em google_tokens **removidos**;
      google_connections.status=pending; google_email não é necessário apagar;
      estado na UI volta a **Não conectado**.
- [ ] **Nenhum dado sincronizado é removido**; dados manuais intactos; sync_logs
      antigos permanecem.

---

## 7. Segurança (self-review obrigatório)

- [ ] google_tokens sem grant/policy para authenticated/anon; só service_role;
      **nenhum token acessível ao front**. Verificação por SQL de policies/grants.
- [ ] service_role nunca no navegador; front só usa chave publishable + JWT da sessão.
- [ ] startGoogleConnect coloca o access token da sessão **somente** no header
      Authorization, nunca na URL; token de Google nunca no front.
- [ ] Edge Functions validam JWT de gestor + posse do cliente; scheduled exige
      x-cron-secret comparado em tempo constante; returnTo + CORS allowlist;
      state OAuth assinado + expiração.
- [ ] dryRun **não grava nada**; aplicar reconciliação exige **confirmação**;
      backup antes de remover/substituir; nada é duplicado; Visitas ao site,
      completeness, campos não mapeados e dados manuais preservados.
- [ ] Frescor respeita google_profiles.last_synced_at; limite **48h**; isStale
      nulo ou >48h; selo mostra dd/mm/aaaa hh:mm.
- [ ] Nenhum segredo impresso em console, prints, runbook, relatório, commit ou log;
      erros sanitizados.

---

## 8. O que resta para o aceite final (não feito nesta sessão)

1. **Dono confirma no Google Cloud Console**: projeto, API ativada, tela de consentimento
   OAuth, escopo business.manage, credenciais, redirect URI, conta da agência.
2. **Dono confirma segredos reais** no Supabase (não vazios): GOOGLE_CLIENT_ID,
   GOOGLE_CLIENT_SECRET, GOOGLE_STATE_SECRET, GOOGLE_CRON_SECRET.
3. **Spike — endpoints/scopes a confirmar com o dono**: GBP_LOCATION_GET_PATH_TEMPLATE,
   GBP_REVIEWS_LIST_PATH_TEMPLATE, GBP_PERFORMANCE_METRICS_PATH_TEMPLATE,
   GOOGLE_OAUTH_REVOKE_URL, campos, paginação, readMask, período, métricas; ou
   fallback Places API (New) com limitações.
4. **Piloto real** com 1 cliente real (não-seed); location visível na conta da agência;
   google_location_id mapeado; acesso de gerente se necessário.
5. **Aceite Fase 2 executado** (esta checklist): conectar; prévia dry-run contra painel
   real; aplicar reconciliação; pre_google_backup; contagens/média no portal batendo
   com o Google; perfil + avaliações + métricas disponíveis; Visitas ao site;
   **sync 2x sem duplicar**; sync_logs; agendamento; **revogar → desatualizado sem
   perder dados**; reconectar e sincronizar OK; desconectar.
6. **Arquivar evidências** (prints/logs sanitizados) neste runbook ao fechar.

---

## 9. Referências de implementação

- src/api/google.ts — getGoogleConnection, getLastSync, startGoogleConnect,
  requestGoogleSync, disconnectGoogle.
- src/views/SettingsView.vue — Integrações reais; Conectar Google / Desconectar com
  confirmação; estado Não conectado / Conectado como <email> / Expirado / Erro;
  última sync de sync_logs.
- src/views/DashboardView.vue — aba Google; selo; **Sincronizar agora**;
  **Ver prévia da reconciliação** (dry-run); contagens Casadas / Só manuais / Só no Google;
  **Aplicar reconciliação** (confirmação); erros; reload.
- src/views/portal/PortalHomeView.vue, src/views/portal/PortalGoogleView.vue — frescor.
- src/utils/portal.ts — lastSyncedAt, isStale, formatGoogleSyncDateTime.
- supabase/functions/google-connect, google-callback, google-sync — backend (Task 14);
  reconciliação e backup; sync_logs; disconnect.
- Schema supabase/migrations/0004_google_sync_schema.sql.
