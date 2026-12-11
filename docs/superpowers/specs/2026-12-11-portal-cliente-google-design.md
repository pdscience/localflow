# Design — LocalFlow Portal do Cliente + Automação Google

Data: 2026-12-11
Status: builder-check concluído em 2026-12-11 (5 pontos resolvidos em §11); aguardando aprovação final do dono

## 1. Intenção e o porquê

O LocalFlow foi construído como painel interno de um único gestor (login unico, CRUD manual de clientes em Supabase). A demanda real do dono é outra:

1. **Portal do cliente** — cada empresa atendida entra com seu próprio login e usa o sistema sem depender do gestor no WhatsApp/painel.
2. **Automação do Google** — perfil, avaliações e métricas do Google Business Profile sincronizados, em vez de digitados à mão.

O sistema continua sendo o LocalFlow estreito de hoje (presença digital local: site + Google + avaliações + solicitações + mensalidades). Ele **não** deve virar um mini-GoHighLevel (ver §3).

## 2. Objetivos

- Fase 1 (portal): cliente logado vê só o próprio negócio; cria solicitações e acompanha status; gestor recebe tudo numa caixa de entrada única.
- Fase 2 (Google leitura): dados do Google (perfil, avaliações, métricas disponíveis) sincronizam no servidor, com selo de "atualizado em…" e fallback manual se a conexão falhar.
- Deixar o painel atual usável: banco populado, MRR sem preço hardcoded, alertas respeitando as preferências salvas, histórico editável.

## 3. Não-objetivos / anti-objetivos

- Sem builder de site/funil, sem pipeline de CRM, sem campanhas de e-mail/SMS/WhatsApp, sem construtor de automações, sem calendário/cursos.
- Sem gateway de pagamento nesta entrega: fatura continua registro manual; portal só exibe status.
- Sem escrita no Google (responder avaliação, postar, editar perfil): Fase 3 opcional, com spec própria após a Fase 2 estável.
- Sem multi-agência/multi-tenant: continua 1 gestor (agência) com N clientes empresariais. Sem cadastro público de conta.
- Cliente não edita dados do Google/site direto: ele **pede** via solicitação.
- Sem monitoramento automático de uptime/SEO/Analytics: campos manuais atuais permanecem como estão.

## 4. Restrições e estado atual (relevante ao plano)

- Stack: Vue 3 + Vite + Pinia + Vue Router + Tailwind 4 + Supabase (Postgres, Auth, RLS). Segredos só no servidor: chave publishable no front, nunca service_role no navegador.
- Plano em docs/superpowers/plans/2026-11-27-usabilidade-backend.md: tabelas já existem no Supabase (11), **mas estão vazias** — o seed nunca foi aplicado porque a conta gestora (admin@localflow.com no seed) não foi criada no Auth. Sem planos semeados, nem criar cliente funciona (FK plan_id).
- RLS atual: dono = clients.user_id = auth.uid() (função owns_client). O usuário do portal **não** é esse dono — é um vínculo novo (ver §6.1).
- fetchBootstrap carrega todas as tabelas inteiras: aceitável na escala atual (um gestor, carteira pequena); portal do cliente **não** deve usar esse bootstrap — busca só os dados da própria empresa.
- Testes atuais: 39 unitários (Vitest), type-check e build verdes.
- Não existe ainda no repo: supabase/config.toml, supabase/functions/, qualquer hospedagem publicada ou README. O deploy do backend passa a ser via CLI (§11-1) e a hospedagem nova entra na Fase 1 (§11-2).

## 5. Abordagens consideradas

1. **Portal manual apenas** (sem Google): entrega rápida, mas descumpre metade da demanda ("automação"). Descartada como destino final; é só a Fase 1.
2. **Portal + sync de leitura do Google, escrita depois (escolhida):** portal usável mesmo se a aprovação da API do Google demorar; escrita no Google só após sync estável. É a aprovada pelo dono em 2026-12-11.
3. **Portal + leitura/escrita desde o dia 1:** bloqueada por aprovação/escopos do Google Business Profile API; meses de risco antes de qualquer entrega. Descartada.

## 6. Desenho por fase

### Fase 0 — Desbloqueio (pré-requisito operacional, não é código novo)

1. Dono cria a conta gestora no Auth do Supabase (e-mail = o do seed; conferir antes de rodar o seed — e-mail divergente = seed vazio silencioso).
2. Dono roda supabase/seed.sql no SQL Editor.
3. Verificação: login entra, Dashboard mostra os 5 clientes, planos listados.
4. Desabilitar cadastro público (sign-up) no projeto Supabase, se ainda não estiver — contas só nascem pelo gestor (painel) ou pela Edge Function (§6.2).

### Fase 1 — Portal do cliente

#### 6.1 Modelo de acesso (migration nova)

- Tabela public.client_access: id uuid PK, user_id uuid UNIQUE NOT NULL refs auth.users (1 login ↔ 1 empresa; vários logins da mesma empresa são permitidos e têm os mesmos direitos — decisão do dono 2026-12-11: v1 só papel dono, sem funcionário restrito; coluna role adiada), client_id uuid NOT NULL refs clients ON DELETE CASCADE, active boolean NOT NULL default true, must_change_password boolean NOT NULL default false, created_at.
- Funções SQL (security definer, search_path=public, padrão da casa):
  - is_client_of(p_client_id): existe client_access com user_id=auth.uid() AND active.
  - can_access_client(p_client_id): owns_client(...) OR is_client_of(...).
- Resolução de papel no front (store auth estendida): após login, consultar client_access do usuário e posse de gestor (linhas em settings/clients com user_id=auth.uid()). Papéis: manager → / ; client → /portal ; nenhum → tela "acesso não vinculado" com logout (não deixar cair no painel do gestor com lista vazia).
  - Correção necessária: hoje o guard aceita qualquer autenticado no painel do gestor. Colaborador de cliente não pode mais passar por ali.

#### 6.2 Criação do login do cliente (gestor)

- Edge Function invite-client-user (service_role **só no servidor**): valida JWT do chamador, exige que ele seja o dono do cliente (owns_client), cria o usuário no Auth com e-mail informado e senha temporária aleatória, grava client_access(must_change_password=true), devolve a senha temporária **uma única vez** ao gestor (entregar fora do sistema, ex.: WhatsApp).
- Gestor também pode: desativar (active=false) e reativar o acesso na tela do cliente — desativar bloqueia o portal sem apagar histórico.
- Portal: enquanto must_change_password, forçar troca via supabase.auth.updateUser({password}) antes de liberar as telas.
- "Esqueci minha senha": fluxo padrão do Supabase (resetPasswordForEmail + rota /reset-password) — hoje inexistente e necessário para os dois papéis.

#### 6.3 RLS do portal (migration nova, aditiva)

Princípio: cliente lê/escreve só o que é dele; financeiro e avaliações são somente leitura para ele; itens internos continuam só do gestor.

- clients, client_sites, google_profiles: SELECT também via is_client_of. notes de clients é comentário interno — **mover** para tabela nova client_internal_notes(client_id PK, notes, updated_at), só gestor; ClientsView/formulário passam a usar a tabela nova. (O portal nunca lê essa tabela.)
- reviews: SELECT via is_client_of; INSERT/UPDATE/DELETE só gestor.
- update_requests: SELECT via is_client_of; INSERT do cliente **só se** client_id for dele **e** status='pending' (WITH CHECK) e origin='client'; UPDATE/DELETE só gestor. Coluna nova origin text CHECK IN ('manager','client','system') NOT NULL DEFAULT 'manager' e requested_by uuid NULL refs auth.users.
- invoices: SELECT via is_client_of; escrita só gestor.
- service_entries, performance_metrics, recommended_actions: sem policy para cliente (são operação interna do gestor; portal não exibe).
- settings: SELECT para cliente cujo gestor é o dono da empresa dele (para exibir contato da agência no portal), mantendo escrita só do próprio gestor. plans: SELECT para cliente autenticado (necessário para exibir o nome do próprio plano); escrita só gestor.
- client_access: gestor CRUD nas linhas dos próprios clientes; cliente SELECT só da própria linha.

Aceitação de segurança (obrigatória): com **dois** usuários-cliente de empresas A e B, chamadas REST com o JWT de A retornam zero linhas de B em todas as tabelas acima; A não consegue dar INSERT/UPDATE em invoices/reviews; A só insere solicitação pending para A. Os usuários de teste são descartáveis, criados/apagados via service_role em script do builder (nunca pelo front).

#### 6.4 Telas do portal (mobile-first)

Shell próprio: rota /portal/* **não** mostra a sidebar/busca/sino do gestor (hoje App.vue mostra em tudo que não é /login — refatorar por papel/rota). Navegação inferior no mobile, topo no desktop. Sem preço/MRR/seoScore/uptime na cara do cliente: linguagem simples, números grandes.

- /portal — "Meu negócio": nome, ★ média e nº de avaliações, completude do Google (%), site (ou "sem site cadastrado"), última avaliação e se foi respondida, solicitações em aberto (contagem), próxima fatura/mês e status.
- /portal/google — perfil Google: nome, categoria, endereço, telefone, horário, fotos, posts, completude, verificado; link externo quando houver URL.
- /portal/avaliacoes — média, distribuição 5→1★, lista (autor, estrelas, texto, data, respondida ou "aguardando resposta").
- /portal/solicitacoes — lista com status traduzido; formulário "Nova solicitação" (título, descrição; prioridade removida do formulário do cliente — quem prioriza é o gestor).
- /portal/financeiro — tabela mês/valor/status/pago em; sem botão de pagar.

Busca de dados do portal: queries filtradas por client_id da empresa do usuário (nunca o fetchBootstrap completo).

#### 6.5 Gestor: caixa de entrada e alertas

- Nova tela "Solicitações" na navegação do gestor: todas as solicitações em aberto de **todos** os clientes, ordenadas por prioridade e data, com botão para o deep-link existente (/dashboard?client=…&tab=requests).
- buildAlerts (manager): solicitação origin='client' pendente gera alerta **alta** imediato ("Nova solicitação do cliente"), não só após 14 dias.
- Respeitar settings.notify_* de verdade: buildAlerts recebe as preferências e suprime os tipos desligados (requests/reviews/domains/invoices). Sem envio externo (e-mail/WhatsApp) nesta fase.
- Histórico editável: formulário "nova entrada" na aba Histórico; e ao concluir uma solicitação, registrar automaticamente uma entrada ("Solicitação concluída: título") via API.

### Fase 2 — Automação Google (somente leitura)

#### 6.6 Conexão e segredos (servidor)

- Modelo escolhido: **uma conta Google da agência** (gestora dos perfis no Google Business Profile) conecta uma vez; cada cliente é mapeado ao seu location acessível por essa conta. Cliente final não faz OAuth. Confirmado pelo dono em 2026-12-11: os perfis reais já estão sob a conta da agência; a empresa-piloto da Fase 2 é escolhida entre os clientes reais no início da fase (nunca o seed). Pré-condição operacional do mapeamento: o location do piloto precisa aparecer na lista de locations acessíveis após o callback; se não aparecer, o passo é obter acesso de gerente ao perfil (com o cliente), fora do código. Fora do piloto, cliente cujo location não aparece fica fora do sync com erro visível, sem bloquear os demais.
- Edge Functions (todas validam JWT de gestor no servidor):
  - google-connect: gera URL OAuth (state assinado com client_id+gestor+expiração) — escopos mínimos a confirmar na documentação/API atual no spike (§9).
  - google-callback: troca o código, guarda refresh token, lista as locations acessíveis para o mapeamento.
  - google-sync: sincroniza um cliente ou todos os do gestor; invocável por botão ("Sincronizar agora") e por agendamento (Supabase Cron/pg_cron ou mecanismo equivalente disponível no projeto).
- Tabelas: google_connections (1 por gestor: conta e-mail, status connected/expired/error, escopos, timestamps) e google_tokens em schema **sem nenhuma policy para authenticated/anon** (só service_role acessa; front nunca seleciona token). Criptografia em repouso do banco; se o Vault/pgcrypto estiver disponível, o builder decide em §9. clients ganha google_location_id text NULL e google_place_id text NULL.
- Pré-requisito externo (dono/projeto Google Cloud): projeto, tela de consentimento OAuth e solicitação de acesso à Google Business Profile API (pode exigir justificativa/demonstração e levar semanas). **A Fase 1 não depende disso.** Antes de codar o mapeamento, spike (§9) confirma quais leituras a API liberada realmente entrega; se a leitura de perfil/avaliações não for liberada, a alternativa é Places API (detalhes públicos do lugar, avaliações parciais) — decisão registrada no plano, não no código às cegas.

#### 6.7 O que sincroniza (mapeamento)

- google_profiles: nome, categoria, endereço, telefone, horário, fotos (contagem), posts (contagem quando a API entregar), verificado, profile_url; completeness **não** vem da API — manter cálculo manual atual ou recomputar por presença de campos (builder decide no plano e documenta; nunca inventar número).
- reviews: upsert por google_review_id (coluna nova, UNIQUE parcial por cliente quando não nula) — autor, nota, texto, data, replied = existe resposta do dono na origem. Segunda sync não duplica nada. **Reconciliação da primeira sync (decisão do builder-check, §11):** avaliações manuais têm google_review_id NULL, então upsert direto duplicaria contagem/média. Antes da primeira sync de cada cliente: (1) rodar modo prévia que casa manualmente — autor normalizado + data + nota + texto normalizado — com as avaliações vindas do Google; linhas casadas recebem o google_review_id; (2) linhas manuais sem par e linhas do Google sem par são listadas em relatório ao gestor, que confirma a limpeza pontual do piloto (arquivar linhas manuais excedentes em tabela de backup pre_google_backup, só gestor, antes de removê-las — nunca apagar sem backup); (3) só então aplicar. Métricas: mesma lógica por rótulo — linhas manuais de rótulos mapeados pelo Google são arquivadas/substituídas nas prévias; "Visitas ao site" manual é preservada.
- performance_metrics: só o que a Performance API entregar (ex.: visualizações, ligações, rotas, pesquisas), com UNIQUE (client_id,label,period) novo para upsert. "Visitas ao site" (Analytics) **não** é inventada: métrica manual permanece como está.
- sync_logs(client_id, fonte, status, iniciou_em, terminou_em, registros, erro): toda execução grava log; UI mostra "Google atualizado em dd/mm hh:mm" ou alerta de erro/conexão expirada. Dado manual de campos não mapeados nunca é apagado pelo sync.
- Tela Configurações → Integrações passa a mostrar o estado real (conectado, conta, última sync, botão Desconectar = revogar/apagar token) em vez do texto fixo de hoje.

### Fase 3 — Escrita no Google (fora desta entrega)

Responder avaliação e atualizar/postar pelo painel, com aprovação do gestor. Spec separada, aberta somente após: Fase 2 estável em produção (sync sem duplicação, erro tratado) e escopos de escrita aprovados. Nada da Fase 1/2 deve ser desenhado "pensando" na Fase 3 além de não fechar portas.

## 7. Correções de base incluídas no escopo

- **Preço numérico do plano:** coluna plans.price_monthly numeric NULL (backfill a partir dos textos atuais: starter 197, pro 497, presence 297, maintenance 249, localpro 297, owner NULL=preço único), FK clients.plan_id mantida. MRR (store Reports/Dashboard) passa a ler o banco; apagar os dois mapas hardcoded (stores/localflow.ts, utils/insights.ts).
- **Settings:** notify_* filtrando alertas (§6.5).
- **Histórico:** CRUD mínimo (§6.5).
- Remover dependência leaflet não usada e dados mortos de src/data/mock.ts exceto o exemplo do diagnóstico (faxina pequena, sem mudança de tela).

## 8. Critérios de aceite

Fase 0: login do gestor entra; 5 clientes e 6 planos visíveis; criar cliente novo funciona (FK satisfeita).

Fase 1:
- Cliente A loga e só vê A em todas as telas e via REST; B idem; gestor vê tudo.
- Cliente cria solicitação → aparece "Pendente" para ele e na caixa de entrada do gestor com alerta imediato; gestor muda status → cliente vê atualizado.
- Senha temporária força troca no primeiro acesso; acesso desativado bloqueia; "esqueci minha senha" funciona para gestor e cliente.
- Cliente não consegue alterar fatura/avaliação/dados do Google via API.
- Testes: suíte atual continua verde + testes novos (papel do usuário, filtros de alerta por settings, origem da solicitação, componentes do portal); type-check e build verdes.
- Hospedagem (decisão do dono 2026-12-11: ainda não existe): a Fase 1 inclui publicar o front em hospedagem estática nova (conta criada pelo dono; plataforma decidida no plano — SPA fallback para /portal/* e /reset-password, variáveis VITE_SUPABASE_* de produção, URL de produção na allowlist de redirect do Auth). Aceite inclui abrir deep-link do portal e link de reset já publicado, não só localhost.

Fase 2:
- Piloto com 1 empresa real (não-seed): location visível na conta da agência; reconciliação da primeira sync (§6.7) sem duplicar contagem/média; conectar, sincronizar perfil+avaliações+métricas disponíveis; rodar sync 2x sem duplicar; revogar conexão gera erro visível e mantém últimos dados com selo de desatualizado.
- Nenhum token acessível ao front (verificar policies/grants por SQL).

## 9. Decisões que ficam para o plano/spike (builder)

- Plataforma da hospedagem nova da Fase 1 (conta criada pelo dono) e configuração de fallback SPA/variáveis de produção.
- Escopos OAuth exatos e endpoints atuais da GBP API (confirmar na doc vigente na época da Fase 2) e o plano B Places API se a leitura não for liberada.
- Mecanismo de agendamento do sync no Supabase (pg_cron+pg_net vs. outro).
- Forma de guardar o refresh token (tabela service_role-only x Vault).
- Como recomputar completeness se sair do manual.
- Sequência da migration de notes → client_internal_notes (inclui migrar os dados do seed se já aplicados).
- Granularidade final dos testes de RLS (aceite §6.3 pode ser por script REST com JWTs de teste descartáveis, criado e apagado no projeto).

## 10. Ordem de construção sugerida

Fase 0 (dono, manual) → scaffold Supabase por CLI (config.toml + functions, deploy e segredos pelo builder com login do dono — decisão §11) → Fase 1 acesso/RLS → telas do portal → hospedagem de produção → inbox/alertas do gestor → correções de base (§7) → spike Google → Fase 2 conexão → reconciliação/primeira sync do piloto → sync → agendamento/logs. Cada fase termina com testes + build verdes e é entregável sozinha.

## 11. Resoluções do builder-check (2026-12-11)

Revisor independente leu este documento como builder e levantou 5 pontos. Resoluções incorporadas acima:

1. **Quem publica backend/segredos:** dono tem acesso ao Supabase CLI (login dele, momento único). Builder faz scaffold versionado (supabase/config.toml, supabase/functions/), deploy das Edge Functions, secrets (segredo OAuth do Google, segredo de assinatura do state) e configuração do Auth (sign-up desligado, redirect allowlist). Usuários descartáveis dos testes de RLS são criados/apagados por script service_role do builder.
2. **Hospedagem:** não existe ainda; criar a hospedagem faz parte da entrega da Fase 1 (conta do dono, plataforma no plano), com SPA fallback e URL de produção no Auth.
3. **Conta Google dos perfis:** já são da agência (confirmado pelo dono). Mapeamento depende apenas de o location aparecer na lista acessível; piloto é cliente real escolhido no início da Fase 2.
4. **Funcionário vs dono:** v1 só dono — vários logins por empresa, todos com acesso igual (inclusive financeiro); sem UI/sem regras de staff restrito.
5. **Primeira sync vs dados manuais (chamada do builder):** reconciliação com prévia + backup antes de limpar excedentes (§6.7); nada é duplicado nem apagado sem backup.
