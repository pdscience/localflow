# Plano de Usabilidade + Backend Real — LocalFlow

> Execução nativa. Workspace sem git: sem commits; este arquivo é o ledger.

**Goal:** painel operacional com Supabase, login de gestor, CRUD completo, dados derivados do banco e foco em exceções.

**Decisões do usuário:** Supabase; login único do gestor; seed dos 5 clientes mock; métricas calculadas do banco e o que depender de API externa rotulado/oculto; escopo P0+P1+P2; CRUD completo; migrations/RLS escritas por mim e aplicadas pelo usuário no SQL Editor; conta gestora criada pelo usuário no Auth do dashboard.

**Global Constraints:** Tailwind 4.2; Node ≥20.19; valores BRL; datas ISO no banco; segredos apenas em `.env.local` (gitignore); chave publishable no front, nunca service_role.

**Rulings:**
- Sem repositório git e sem arquivo de plano salvo em modo plano: plano recriado aqui; etapas de commit/workspace do executing-plans ignoradas (não aplicáveis). Custo: menos rastreabilidade por commit; ledger compensa.
- E-mail do gestor não informado: seed usa `admin@localflow.com` (padrão já presente na UI); usuário pode ajustar no SQL antes de rodar. Custo: seed vazio se o e-mail divergir.
- Exemplo `todos` do snippet do Supabase não foi usado: `App.vue` é o shell do painel. Custo: nenhum.

---

## Tasks

1. Schema, RLS e seed SQL — `supabase/migrations/0001_initial.sql`, `supabase/seed.sql`
2. SDK/env/tipos, auth store, LoginView e guard de rota
3. Camada de dados (`src/api/localflow.ts`) e store assíncrona
4. CRUD de clientes na UI
5. CRUD de apoio (solicitações, ações, faturas, avaliações, configurações) e fim dos dados fixos
6. Busca unificada e notificações reais
7. Deep-link de cliente/aba na URL
8. Painel de exceções e métricas do banco
9. Polimento mobile/acessibilidade/diagnóstico
10. Verificação final: testes, typecheck, build

## Progress

- Setup: SDK instalado; `.env.local`, `.env.example`, `.gitignore`, `src/utils/supabase.ts` criados.
- Task 1: completo — migration com 11 tabelas, RLS por `auth.uid()`/`owns_client`, seed dos 5 clientes e 6 planos. Testes: verificação REST (tabelas presentes, vazias).
- Task 2: completo — auth store, LoginView, guard; 12 testes verdes.
- Task 3: completo — `src/api/localflow.ts` + store assíncrona; 18 testes verdes.
- Task 4: completo — ClientForm, ConfirmDialog, CRUD de clientes; 20 testes verdes.
- Task 5: completo — Dashboard reescrito (site/Google, avaliações, solicitações, ações, faturas), Settings e planos via banco; 30 testes verdes.
- Task 6: completo — busca normalizada na store; sino com alertas reais.
- Task 7: completo — `resolveRouteSelection` + sincronização `?client=&tab=` na URL.
- Task 8: completo — `buildAlerts` com 5 testes; gráfico fixo removido do Reports.
- Task 9: completo — diagnóstico validado, checkbox de propriedade, alvos de toque maiores, termos unificados.
- Verificação final: 30 testes, type-check e build passando; REST do Supabase responde 200 nas tabelas (schema presente, seed pendente).

**Ruling adicional:** as tabelas já existem no projeto Supabase (REST 200), mas estão vazias. O seed não foi aplicado porque a conta gestora ainda não foi criada no Auth; o usuário deve criar a conta e rodar `supabase/seed.sql`. Custo: painel vazio até esse passo.

## Final review

- Revisão por subagent (fresh context) apontou 1 Crítico e 8 Importantes. Corrigidos: criação de cliente sem `user_id` (payload + `default auth.uid()` e rollback), formulários que limpavam dados em falha (`run()` retorna booleano), sessão expirada com dados velhos (`clear()` + redirect), divisão por zero em Reports, datas malformadas no diagnóstico, domínio vencido, média ignorando clientes sem avaliações, aba correta nos alertas, PATCH vazio em `updateClientRecord`.
- Verificação final: 39 testes, type-check e build passando.
- Final: Ruling: erro de refresh pós-gravação ainda usa o canal `error` único — com conta única e gravação confirmada isso mostra aviso de carregamento, não perda de dados — custo: mensagem de erro pode parecer de gravação.
- Final: minor (deferred): migration não idempotente (`create policy` sem `drop policy if exists`); reaplicar a migration exige remover policies manualmente.
- Final: minor (deferred): `plans` com PK texto global; multi-gestor exigiria escopo por tenant.
- Final: minor (deferred): subscription de `onAuthStateChange` sem unsubscribe; o store vive durante toda a sessão, então não há acúmulo prático.
