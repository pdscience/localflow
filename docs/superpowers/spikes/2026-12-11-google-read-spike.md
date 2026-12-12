# Spike — Automação Google (somente leitura), Fase 2

**Data:** 2026-12-11  
**Status:** relatório escrito; validação final no console do dono (pendente)  
**Contexto:** LocalFlow, Fase 2 — sincronizar perfil/avaliações/métricas do Google Business Profile (leitura apenas). Cliente final não faz OAuth; uma conta Google da agência (gestora dos perfis) conecta uma vez; cada cliente mapeado ao seu `location`. Preço por hora: não há custos de API nas leituras pesquisadas (consultar console).  
**Decision:** seguir com Google Business Profile API como preferência; Places API (New) como fallback se a leitura pretendida não for liberada/aprovada.

---

## 1. O que foi confirmado com fonte oficial do Google

| Item | Valor | Fonte |
|------|-------|-------|
| Listar locais/perfis acessíveis | `GET https://mybusinessbusinessinformation.googleapis.com/v1/{parent=accounts/*}/locations` (páginação, `readMask`, `parent=accounts/-` para todos os da conta autenticada) | https://developers.google.com/my-business/reference/businessinformation/rest/v1/accounts.locations/list |
| Escopo OAuth mínimo (listagem) | `https://www.googleapis.com/auth/business.manage` | mesma fonte acima |

## 2. O que NÃO pôde ser verificado (documentação oficial inacessível no momento da pesquisa — 404 / rate limit na web)

- Detalhes de um location (`accounts.locations.get`): campos expostos (nome, categoria, endereço, telefone, horário, fotos, contagem de posts, `verified`, URL do perfil).
- Listagem de avaliações (`reviews`): endpoint, campos (autor, nota, texto, data, resposta do dono, review_id).
- Métricas/performance (`insights`): endpoint, métricas (visitas, cliques, ligações, rotas, pesquisas), granularidade/período.
- Escopos OAuth mínimos para get-location, reviews e insights (se `business.manage` cobre tudo ou se há escopos readonly separados).
- Diferenças formais entre GBP API e Places API (New): o que Places entrega vs. não entrega (avaliações, métricas de performance).
- Requisitos de aprovação/verificação do projeto Google Cloud (modo teste vs produção, tela de consentimento OAuth, justificativa de acesso, tempo típico).
- Quotas/rate limits e ausência de campos (ex.: "completude do perfil", uptime, SEO — que o LocalFlow continua calculando manualmente, per spec §6.7).

## 3. O que o dono confirmou (decisões de negócio, não de documentação)

- Os perfis reais dos clientes já estão sob a **conta Google da agência** (confirmado 2026-12-11).
- O piloto da Fase 2 é um cliente real, **nunca o seed**.
- Conexão única da agência; cliente final não faz OAuth.
- Fase 1 não depende do Google (portal já funciona sem sincronização).
- Escrita no Google (responder avaliação, postar, editar perfil) fica fora desta entrega (Fase 3 opcional).

## 4. Plano de ação — validação do dono no Google Cloud Console

Como a documentação oficial não pôde ser lida na sessão, o dono deve confirmar no console:

1. **Projeto Google Cloud da agência** existe e tem a API Google Business Profile (ou My Business Business Information) ativada.
2. **Tela de consentimento OAuth** configurada; escopo `https://www.googleapis.com/auth/business.manage` incluído (ou escopo de leitura equivalente, se existir).
3. **Credenciais OAuth** (cliente ID + segredo) geradas — esses segredos vão para `supabase secrets set GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_STATE_SECRET` (nunca no repo, nunca no `.env.local`).
4. **Listar locations acessíveis** com a conta da agência e confirmar que o location do piloto (cliente real escolhido com o dono) aparece.
5. Se a conta da agência **não** puder ver os perfis: solicitar acesso de gerente ao perfil junto ao cliente (passo operacional fora do código) antes de mapear/sincronizar.

## 5. Decisão e impacto no plano

- **Se a leitura for liberada:** Task 13 (schema 0004 + lógica pura de sync/reconciliação) e Task 14 (Edge Functions google-connect/google-callback/google-sync) seguem conforme o plano, usando os escopos/endpoints confirmados pelo dono. Os `urlpatterns`/endpoints atuais do _shared/google.ts são placeholders até a confirmação.
- **Se não for liberada:** usar **Places API (New)** como fallback para leitura pública de detalhes e avaliações parciais (sem métricas de performance, que caem para preenchimento manual). Isso é registrado no plano como ajuste, não como reescrita do LocalFlow.
- Em qualquer caso: a Fase 1 (portal) já está publicada e funcionando sem o Google; nada depende do spike para entregar valor ao cliente.

## 6. Mapeamento campo-a-campo provisório (ser ajustado com os endpoints confirmados)

| Campo LocalFlow | Origem provável (GBP API) | Observação |
|-----------------|---------------------------|------------|
| google_profiles.name | location.name / título | |
| google_profiles.category | categorias primária/secundária | |
| google_profiles.address | endereço formatado | |
| google_profiles.phone | telefones primários | |
| google_profiles.hours | horários de funcionamento | |
| google_profiles.photos | contagem de mídias | pode não vir da API |
| google_profiles.profile_url | link do perfil / maps | |
| google_profiles.verified | status de verificação | |
| reviews.* | lista de avaliações do location | review_id para upsert, sem duplicação |
| performance_metrics.* | métricas de desempenho/insights | apenas o que a API entregar |

Campos que o LocalFlow **não** tira da API (cálculo manual mantido): `completeness` do perfil, uptime, SEO score, visitas ao site (Analytics não entra no escopo do GBP).

## 7. Próximo passo

Após o dono confirmar os itens da seção 4 (ou definir o fallback Places), seguir para:
- Task 13: `supabase/migrations/0004_google_sync_schema.sql` + `supabase/functions/_shared/googleSync.ts` (lógica pura de mapeamento e reconciliação, testável no Vitest).
- Task 14: Edge Functions `google-connect`, `google-callback`, `google-sync` (deploy via Supabase CLI, segredos no servidor).
- Task 15: UI do gestor para o Google, frescor no portal e aceite do piloto com evidências.
