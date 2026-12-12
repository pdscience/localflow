# Documentação do Sistema — Pulsar GO

**Pulsar GO** — *Presença digital local que traz clientes*

É um painel de gestão de presença digital local para uma agência de marketing. O sistema permite que um gestor (agência) administre a carteira de clientes empresariais — sites, perfis do Google Business Profile, avaliações, solicitações de atualização, faturas, métricas e ações recomendadas — enquanto cada cliente tem seu próprio portal com login restrito aos dados da própria empresa.

> **Versão:** 0.0.0 · **Stack:** Vue 3 + Vite + Pinia + Vue Router + Tailwind CSS 4 + Supabase (Postgres, Auth, RLS, Edge Functions) · **Testes:** Vitest · **Idioma:** português do Brasil

---

## 1. Visão Geral

O Pulsar GO nasceu como um painel interno de um único gestor. A evolução do sistema adicionou:

| Fase | O que entrega |
|------|---------------|
| **Base** | Painel do gestor com dashboard, carteira de clientes, solicitações, histórico, financeiro, métricas e planos |
| **Fase 1** | Portal do cliente com login próprio, RLS restritivo, convite de acesso, troca de senha, caixa de entrada do gestor, alertas por preferência |
| **Fase 2** | Sincronização somente-leitura do Google Business Profile (perfil, avaliações, métricas) com reconciliação segura da primeira sync |

O sistema **não** é um mini-GoHighLevel: não tem builder de site/funil, pipeline de CRM, campanhas de e-mail/SMS/WhatsApp, gateway de pagamento, calendário, cursos ou escrita no Google (fase 3 opcional).

---

## 2. Arquitetura de Alto Nível

```
┌─────────────────────────────────────────────────────────────┐
│                    CLIENTE (navegador)                      │
│  Vue 3 SPA  ·  Pinia stores  ·  Vue Router  ·  Tailwind CSS │
└──────────────────────────┬──────────────────────────────────┘
                           │ HTTPS (REST + Realtime opcional)
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                    SUPABASE PLATFORM                        │
│  ┌─────────────┐  ┌─────────────┐  ┌────────────────────┐  │
│  │  Auth       │  │  Postgres   │  │  Edge Functions    │  │
│  │  (identidade)│ │  (dados + RLS)│ │  (serve_role, servidor)│  │
│  └─────────────┘  └─────────────┘  └────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### Frontend (`src/`)
- **Vue 3** com Composition API (`<script setup>`)
- **Pinia** para gerenciamento de estado global (`auth`, `pulsar-go`, `portal`)
- **Vue Router 5** com rotas protegidas por papel (`manager`, `client`, `public`)
- **Tailwind CSS 4** para estilização
- **TypeScript** (~5.9) em todo o código

### Backend / Infraestrutura (`supabase/`)
- **Supabase Auth** — autenticação de e-mail/senha, redefinição de senha, sessões
- **PostgreSQL** — 16 tabelas com Row Level Security (RLS)
- **Edge Functions** (Deno) — convite de cliente, conexão/sincronização Google, troca de senha
- **pgcrypto** — extensão para UUIDs e criptografia

---

## 3. Papéis de Usuário e Controle de Acesso

Existem três papéis (`AccessRole`):

| Papel | Descrição | Destino após login |
|-------|-----------|-------------------|
| `manager` | Gestor da agência. Possui clientes/planos/settings no banco. | `/` (Dashboard) |
| `client` | Cliente vinculado via tabela `client_access`. Vê apenas sua própria empresa. | `/portal` |
| `none` | Usuário autenticado sem vínculo (não é gestor nem cliente de nenhuma empresa). | `/sem-acesso` |

### Resolução de papel (`src/stores/auth.ts`)
Após o login, o sistema consulta `client_access` (para cliente) e verifica posse de gestor via `settings`, `clients` ou `plans` (por `user_id = auth.uid()`). O resultado define `role`, `portalClientId` e `mustChangePassword`.

### Guardas de rota (`src/router/index.ts`)
Cada rota tem `meta.role`. O `beforeEach` redireciona:
- Não autenticado → `/login` (com `redirect`)
- Gestor em rota de cliente → `/portal`
- Cliente em rota de gestor → `/`
- Sem vínculo em rota protegida → `/sem-acesso`
- Senha forçada (`must_change_password`) só permite a rota de troca do próprio papel

---

## 4. Módulos e Telas

### 4.1 Painel do Gestor (rotas `/`, `/dashboard`, etc.)

A sidebar do gestor é exibida apenas para `manager` em rotas `manager` (`src/App.vue`).

| Rota | Tela | Função |
|------|------|--------|
| `/login` | `LoginView` | Login de e-mail/senha |
| `/reset-password` | `ResetPasswordView` | Redefinição de senha (público com sessão) |
| `/sem-acesso` | `UnlinkedAccessView` | Tela para usuário sem vínculo a nenhuma empresa |
| `/` ou `/dashboard` | `DashboardView` | Visão geral: MRR, alertas, resumo por cliente, busca |
| `/clients` | `ClientsView` | Carteira de clientes: CRUD, convite de acesso ao portal, histórico |
| `/diagnostic` | `DiagnosticView` | Diagnóstico de presença digital do cliente selecionado |
| `/plans` | `PlansView` | Catálogo de planos da agência |
| `/reports` | `ReportsView` | Relatórios de desempenho |
| `/inbox` | `InboxView` | Caixa de entrada: solicitações pendentes de todos os clientes |
| `/settings` | `SettingsView` | Configurações da agência e integrações (Google) |

Componentes principais do gestor:
- `ClientForm.vue` — cadastro/edição de cliente (inclui notas internas e preço do plano)
- `ClientAccessManager.vue` — gerencia logins de clientes vinculados (convite, ativar/desativar)
- `StatusBadge.vue` — badge de status visual
- `ConfirmDialog.vue` — confirmação de exclusão

### 4.2 Portal do Cliente (rotas `/portal/*`)

Shell próprio (`PortalLayout.vue`), sem sidebar/busca/sino do gestor. Navegação inferior no mobile, superior no desktop.

| Rota | Tela | Função |
|------|------|--------|
| `/portal` | `PortalHomeView` | "Meu negócio": nota média, avaliações, completude Google, site, solicitações abertas, fatura atual |
| `/portal/google` | `PortalGoogleView` | Perfil Google: nome, categoria, endereço, telefone, horário, fotos, posts, verificado |
| `/portal/avaliacoes` | `PortalReviewsView` | Distribuição de estrelas e lista de avaliações (respondida ou não) |
| `/portal/solicitacoes` | `PortalRequestsView` | Lista de solicitações + formulário "Nova solicitação" (sem prioridade — o gestor prioriza) |
| `/portal/financeiro` | `PortalInvoicesView` | Tabela de faturas: mês, valor, status, pago em (somente leitura) |
| `/portal/trocar-senha` | `PortalChangePasswordView` | Troca de senha (forçada no primeiro acesso ou por opção) |

---

## 5. Modelo de Dados (Supabase / Postgres)

O banco tem **16 tabelas** + **3 funções SQL** (security definer). Todas as tabelas de dados têm RLS habilitado.

### Tabelas principais

| Tabela | Descrição | Chave principal |
|--------|-----------|-----------------|
| `auth.users` (Supabase Auth) | Usuários do sistema | `id` (uuid) |
| `plans` | Planos da agência (starter, pro, owner, presence, maintenance, localpro) | `id` (text) |
| `clients` | Clientes empresariais da carteira | `id` (uuid) |
| `client_internal_notes` | Observações internas do gestor (só ele lê/escreve) | `client_id` (uuid) |
| `client_access` | Vínculo login ↔ empresa (portal do cliente) | `id` (uuid) |
| `client_sites` | Dados do site do cliente (URL, domínio, SSL, uptime, SEO) | `client_id` (uuid) |
| `google_profiles` | Perfil do Google Business Profile | `client_id` (uuid) |
| `google_connections` | Conexão OAuth da agência com o Google | `id` (uuid) |
| `google_tokens` | Tokens de acesso/refresh (só service_role lê) | `connection_id` (uuid) |
| `reviews` | Avaliações dos clientes | `id` (uuid) |
| `update_requests` | Solicitações de atualização (gestor ou cliente) | `id` (uuid) |
| `service_entries` | Histórico de serviços executados/agendados | `id` (uuid) |
| `invoices` | Faturas/mensalidades | `id` (uuid) |
| `performance_metrics` | Métricas de desempenho por período | `id` (uuid) |
| `recommended_actions` | Ações recomendadas para o cliente | `id` (uuid) |
| `settings` | Configurações da agência (contato, notificações) | `user_id` (uuid) |
| `sync_logs` | Logs de sincronização Google | `id` (uuid) |
| `pre_google_backup` | Backup antes da primeira sync do Google | `id` (uuid) |

### Funções SQL (security definer)

| Função | Parâmetro | Retorna | Uso |
|--------|-----------|---------|-----|
| `owns_client(p_client_id)` | uuid | boolean | Verifica se o usuário é dono da empresa |
| `is_client_of(p_client_id)` | uuid | boolean | Verifica se o usuário tem acesso ativo de cliente à empresa |
| `can_access_client(p_client_id)` | uuid | boolean | `owns_client` OU `is_client_of` |
| `get_my_agency_contact()` | — | `{agency, phone, email}` | Contato da agência para o portal do cliente |

### Row Level Security (RLS)

- **Gestor**: CRUD completo nas linhas de suas próprias clientes (via `owns_client`)
- **Cliente**: SELECT apenas em `clients`, `client_sites`, `google_profiles`, `reviews`, `invoices`, `update_requests`, `plans` (via `is_client_of`). INSERT apenas em `update_requests` (status `pending`, origin `client`, `requested_by` próprio ou null)
- **Sem acesso de cliente**: `service_entries`, `performance_metrics`, `recommended_actions`, `client_internal_notes`, `google_tokens` (nenhuma policy para authenticated/anon)

---

## 6. Tipos TypeScript (`src/types/`)

### `src/types/index.ts` — tipos de domínio (front)

- **`Plan`** — id, nome, preço, preço mensal, período, descrição, features, destaque
- **`Company`** — id, nome, segmento, cidade, proprietário, telefone, e-mail, plano, status (active/onboarding/paused/churned)
- **`SiteInfo`** — URL, domínio, expiração, SSL, uptime, último deploy, páginas, score SEO
- **`GoogleProfile`** — nome, categoria, endereço, telefone, horário, fotos, posts, completude, verificado
- **`Review`** — autor, nota, texto, data, respondida
- **`ReviewsSummary`** — média, contagem, última data, tendência, distribuição por estrela
- **`UpdateRequest`** — título, descrição, status (pending/in_progress/done), prioridade, origem (manager/client/system), solicitado por
- **`ServiceEntry`** — data, tipo, descrição, responsável, status
- **`Invoice`** — mês, valor, status (paid/pending/overdue), pago em, método
- **`PerformanceMetric`** — label, valor, delta, tendência
- **`RecommendedAction`** — título, descrição, impacto, concluída
- **`Client`** — agrega tudo acima (company, site, google, reviews, updateRequests, history, invoices, metrics, actions)

### `src/types/database.ts` — tipos do Supabase (gerados)

Interface `Database` com todas as tabelas (`Row`, `Insert`, `Update`, `Relationships`), views, funções e enums. Usado pelo client tipado do Supabase.

---

## 7. Stores Pinia (`src/stores/`)

### `auth.ts`
Gerencia identidade e papel:
- `user`, `loading`, `error`, `role`, `portalClientId`, `mustChangePassword`
- `init()` — inicializa sessão e escuta mudanças de auth
- `signIn(email, password)`, `signOut()`
- `resolveAccess()` — consulta `client_access` e posse de gestor; resolve o papel com deduplicação de requisições em voo
- `requestPasswordReset(email)`, `updatePassword(password)`

### `pulsar-go.ts`
Gerencia dados do gestor:
- `clientsList`, `plans`, `settings`, `selectedId`, `activeTab`, `search`, `loading`, `saving`, `error`
- `selected` (cliente atualmente selecionado), `filtered` (busca normalizada), `mrr` (receita recorrente mensal de clientes active/onboarding)
- `load()` — busca bootstrap completo via `api.fetchBootstrap()`
- `addClient`, `editClient`, `removeClient`, `addRequest`, `finishRequest`, `addHistory`, `addAction`, `saveInvoice`, `toggleReview`, `saveSettings`, etc.

### `portal.ts`
Gerencia dados do portal do cliente:
- `data` (PortalData), `summary` (computed via `buildPortalSummary`), `loading`, `saving`, `error`
- `load(clientId)` — busca apenas os dados da própria empresa (nunca o bootstrap do gestor)
- `addRequest(input)` — cria solicitação de cliente (status `pending`, origin `client`)

---

## 8. Camada de API (`src/api/`)

Todas as chamadas usam o client Supabase tipado (`src/utils/supabase.ts`). Variáveis de ambiente: `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` (chave publishable — nunca service_role no navegador).

### `src/api/pulsar-go.ts`
- `fetchBootstrap()` — carrega planos, clientes, notas internas, sites, perfis Google, avaliações, solicitações, histórico, faturas, métricas, ações, configurações
- `mapRowsToClients()` — une todas as linhas em objetos `Client` tipados
- CRUD: `createClientRecord`, `updateClientRecord`, `deleteClientRecord`, `saveRequestStatus`, `createRequestRecord`, `deleteRequestRecord`, `setActionDone`, `createActionRecord`, `deleteActionRecord`, `saveInvoiceRecord`, `deleteInvoiceRecord`, `setReviewReplied`, `createReviewRecord`, `deleteReviewRecord`, `createHistoryRecord`, `saveSettings`

### `src/api/portal.ts`
- `fetchPortalData(clientId)` — dados filtrados por `client_id` da empresa do usuário logado
- `createPortalRequest(clientId, requestedBy, input)` — solicitação do cliente (pending, origin client)
- `changeMyPassword(currentPassword, newPassword)` — invoca Edge Function `change-my-password`

### `src/api/clientAccess.ts`
- `listClientAccess(clientId)` — lista vínculos de acesso de um cliente
- `inviteClientUser(clientId, email)` — invoca Edge Function `invite-client-user` (cria usuário Auth + client_access, devolve senha temporária uma vez)
- `setClientAccessActive(id, active)` — ativa/desativa acesso ao portal

### `src/api/google.ts` (Fase 2)
- `getGoogleConnection()`, `getLastSync(clientId?)`, `startGoogleConnect(returnTo)`, `requestGoogleSync(...)`, `disconnectGoogle()`

---

## 9. Utils (`src/utils/`)

| Arquivo | Função |
|---------|--------|
| `supabase.ts` | Cria e exporta o client Supabase tipado |
| `roles.ts` | `AccessRole`, `RouteRole`, `roleForPath(path)`, `resolvePostLoginPath(...)` |
| `insights.ts` | `buildAlerts(clients, options)` — gera alertas críticos (solicitações pendentes de cliente, faturas vencidas, domínios próximos, avaliações sem resposta) respeitando `settings.notify_*` |
| `portal.ts` | `buildPortalSummary(data)` — resumo para o portal (média, distribuição, fatura atual, stale check) |
| `deeplink.ts` | Utilitários de deep link |
| `alerts.test.ts` | Testes dos alertas |

---

## 10. Autenticação e Segurança

### Fluxo de login
1. Usuário digita e-mail/senha em `LoginView`
2. `auth.signIn()` chama `supabase.auth.signInWithPassword`
3. `resolveAccess()` consulta `client_access` e verifica posse de gestor
4. O guard de rota redireciona para o destino correto por papel

### Redefinição de senha
- Gestor e cliente usam o fluxo padrão do Supabase (`resetPasswordForEmail`) com redirecionamento para `/reset-password`
- Cliente com `must_change_password = true` é forçado a trocar a senha em `/portal/trocar-senha` antes de acessar o portal

### Convite de cliente (Edge Function `invite-client-user`)
1. Gestor informa o e-mail do cliente na tela do cliente (`ClientAccessManager`)
2. A Edge Function (service_role, só no servidor) valida que o chamador é dono da empresa
3. Cria o usuário no Supabase Auth com senha temporária aleatória
4. Insere linha em `client_access` com `active = true` e `must_change_password = true`
5. Devolve a senha temporária **uma única vez** ao gestor (entregar fora do sistema, ex.: WhatsApp)

### RLS e proteção de dados
- Cada cliente (`client_access`) vê apenas dados da própria empresa
- Cliente não pode alterar faturas, avaliações ou dados do Google (somente leitura)
- Cliente insere solicitações apenas com `status = 'pending'` e `origin = 'client'`
- `google_tokens` não tem grant nem policy para `authenticated`/`anon` — acesso restrito a `service_role` via Edge Functions

---

## 11. Integração Google (Fase 2)

### Modelo
- **Uma conta Google da agência** conecta uma vez (OAuth)
- Cada cliente é mapeado ao seu location no Google Business Profile
- Cliente final **não** faz OAuth — apenas o gestor conecta

### Edge Functions
| Função | Propósito |
|--------|-----------|
| `google-connect` | Gera URL de consentimento OAuth (state assinado com HMAC-SHA256) |
| `google-callback` | Troca código por tokens, grava `google_connections` + `google_tokens` |
| `google-sync` | Sincroniza perfil, avaliações e métricas de um cliente ou todos; invocável manualmente ou por agendamento (cron) |

### O que sincroniza (somente leitura)
- `google_profiles`: nome, categoria, endereço, telefone, horário, fotos, posts, verificado, profile_url
- `reviews`: upsert por `google_review_id` (único parcial quando não nulo)
- `performance_metrics`: upsert por `(client_id, label, period)` único

### Reconciliação da primeira sync
Avaliações digitadas manualmente (sem `google_review_id`) podem conflitar com as do Google. O processo:
1. Modo prévia (dry run) casa manualmente por autor normalizado + data + nota + texto normalizado
2. Linhas casadas recebem o `google_review_id`; não casadas são listadas para confirmação do gestor
3. Backup em `pre_google_backup` antes de qualquer remoção
4. Só então aplica as mudanças

### Selo de frescor
`last_synced_at` em `google_profiles`; se nulo ou >48h, o portal exibe tarja "Dados do Google desatualizados".

---

## 12. Migrações do Banco (`supabase/migrations/`)

| Arquivo | O que faz |
|---------|-----------|
| `0001_initial.sql` | Tabelas iniciais (plans, clients, client_sites, google_profiles, reviews, update_requests, service_entries, invoices, performance_metrics, recommended_actions, settings), RLS, funções `owns_client`, políticas do gestor |
| `0002_preco_notas_origem.sql` | Adiciona `price_monthly` a plans, cria `client_internal_notes`, adiciona `origin` e `requested_by` a `update_requests` |
| `0003_portal_access_rls.sql` | Cria `client_access`, funções `is_client_of`/`can_access_client`/`get_my_agency_contact`, políticas aditivas do portal (cliente lê seus dados; insere apenas solicitações pending) |
| `0004_google_sync_schema.sql` | Cria `google_connections`, `google_tokens`, `sync_logs`, `pre_google_backup`; adiciona colunas Google a clients/google_profiles/reviews; uniques para reviews e métricas |
| `0005_request_priority_default.sql` | Define default `'medium'` para prioridade em `update_requests` |

### Seed (`supabase/seed.sql`)
Popula dados de exemplo: 6 planos, 5 clientes (Oficina Mecânica, Clínica Sorriso, Mercado Central, Studio Beleza, Academia Fit), notas internas, sites, perfis Google, avaliações, solicitações, histórico, faturas, métricas, ações recomendadas, configurações da agência.

**Observação:** o seed exige que a conta gestora (`admin@pulsar-go.com`) exista no Supabase Auth antes de ser executado.

---

## 13. Execução e Desenvolvimento

### Pré-requisitos
- Node.js ^20.19.0 ou >=22.12.0
- Conta Supabase com projeto criado
- Variáveis de ambiente em `.env.local`:
  ```
  VITE_SUPABASE_URL=<sua-url>
  VITE_SUPABASE_PUBLISHABLE_KEY=<sua-chave-publica>
  ```

### Scripts (`package.json`)
| Script | Descrição |
|--------|-----------|
| `npm run dev` | Servidor de desenvolvimento (Vite) |
| `npm run build` | Build de produção (type-check + vite build) |
| `npm run preview` | Visualiza o build de produção localmente |
| `npm run test:unit` | Executa testes Vitest |
| `npm run type-check` | Verificação de tipos TypeScript (vue-tsc) |
| `npm run format` | Formatação com oxfmt |

### Testes
- **Vitest** para testes unitários
- Testes coestão stores, API, utils, views e componentes
- Baseline: 39 testes unitários verdes, type-check e build verdes

### Supabase CLI
- `supabase/config.toml` — configuração do projeto CLI (Fase 1+)
- Migrações numeradas e versionadas
- Edge Functions em `supabase/functions/`
- Segredos do servidor via `supabase secrets set` (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_STATE_SECRET, GOOGLE_CRON_SECRET)

---

## 14. Implantação

Existem dois runbooks em `docs/runbooks/`:

| Runbook | Conteúdo |
|---------|----------|
| `portal-deploy.md` | Implantação do backend Supabase (CLI, Edge Functions, segredos, Auth) |
| `production-deploy.md` | Implantação do front em hospedagem estática (Cloudflare Pages ou Vercel), SPA fallback, variáveis públicas, URLs de redirect no Auth |

### Hospedagem do front
- Build: `npm run build` → pasta `dist`
- Hospedagem recomendada: Cloudflare Pages (build command `npm run build`, output `dist`)
- `_redirects`: fallback SPA (`/* /index.html 200`)
- Apenas variáveis públicas (`VITE_SUPABASE_*`) no provedor de hospedagem
- URL de produção adicionada às Redirect URLs do Supabase Auth

---

## 15. Fluxo de Funcionamento (Resumo)

1. **Gestor faz login** → acessa Dashboard com visão geral da carteira
2. **Gestor cadastra cliente** → preenchido em `ClientForm`, salvo no Supabase com RLS do gestor
3. **Gestor convida cliente** → `invite-client-user` cria login do cliente + senha temporária
4. **Cliente faz login** → cai em `/portal`, vê apenas seus dados (site, Google, avaliações, faturas, solicitações)
5. **Cliente cria solicitação** → aparece na caixa de entrada do gestor (`/inbox`) com alerta imediato
6. **Gestor conclui solicitação** → status muda para `done`, histórico é registrado automaticamente; cliente vê atualizado no portal
7. **Google sync (Fase 2)** → gestor conecta conta Google, sincroniza perfil/avaliações/métricas; portal exibe selo de atualização

---

## 16. Não-Objetivos / Anti-Objetivos

O sistema deliberadamente **não** inclui:
- ❌ Builder de site ou funil de vendas
- ❌ Pipeline de CRM
- ❌ Campanhas de e-mail, SMS ou WhatsApp
- ❌ Gateway de pagamento (faturas são registros manuais; portal só exibe status)
- ❌ Escrita no Google (responder avaliações, postar, editar perfil) — Fase 3 opcional
- ❌ Multi-agência / multi-tenant (1 gestor, N clientes)
- ❌ Cadastro público de conta (contas nascem pelo gestor ou pelo dono no Auth)
- ❌ Cliente edita dados do Google ou site diretamente (ele pede via solicitação)
- ❌ Monitoramento automático de uptime/SEO/Analytics (campos manuais)

---

## 17. Estrutura de Pastas do Projeto

```
Vue-Localflow/
├── src/
│   ├── App.vue                 # Shell da app (sidebar gestor / portal bare)
│   ├── main.ts                 # Entry point (Vue + Pinia + Router)
│   ├── api/                    # Camada de dados (Supabase)
│   │   ├── pulsar-go.ts        # API do gestor (bootstrap + CRUD)
│   │   ├── portal.ts           # API do portal do cliente
│   │   ├── clientAccess.ts     # API de convite/acesso de cliente
│   │   └── google.ts           # API Google (Fase 2)
│   ├── components/             # Componentes reutilizáveis
│   │   ├── portal/PortalLayout.vue
│   │   ├── ClientAccessManager.vue
│   │   ├── ClientForm.vue
│   │   ├── StatusBadge.vue
│   │   └── ConfirmDialog.vue
│   ├── router/                 # Rotas e guardas
│   ├── stores/                 # Stores Pinia (auth, pulsar-go, portal)
│   ├── types/                  # Tipos TypeScript (domínio + banco)
│   ├── utils/                  # Utilitários (supabase, roles, insights, portal)
│   ├── views/                  # Telas (gestor + portal)
│   │   ├── portal/             # Telas do cliente
│   │   └── *.vue               # Telas do gestor
│   ├── assets/main.css         # Estilos globais (Tailwind)
│   └── data/mock.ts            # Dados mock (fixture de testes)
├── supabase/
│   ├── migrations/             # 0001-0005 (schema + RLS)
│   ├── functions/              # Edge Functions (convite, Google, senha)
│   ├── seed.sql                # Dados de exemplo
│   └── config.toml             # Config CLI (Fase 1+)
├── docs/
│   ├── runbooks/               # portal-deploy.md, production-deploy.md
│   └── superpowers/            # specs, plans, spikes (documentação de desenvolvimento)
├── public/_redirects           # Fallback SPA
├── package.json
├── vite.config.ts
└── index.html
```

---

## 18. Como Contribuir / Próximos Passos

1. Leia esta documentação e os arquivos em `docs/superpowers/specs/` e `docs/superpowers/plans/`
2. Verifique o estado atual: `npm run test:unit -- --run`, `npm run type-check`, `npm run build`
3. Para novas funcionalidades, siga o padrão existente: tipos → migration → API → store → componente/view → testes
4. Qualquer mudança no banco deve ser uma migration numerada (`supabase/migrations/NNNN_descricao.sql`)
5. Segredos nunca são commitados: use `.env.local` (front) e `supabase secrets set` (servidor)

---

*Documentação gerada a partir do código-fonte do repositório Pulsar GO. Mantenha este arquivo atualizado conforme o sistema evolui.*