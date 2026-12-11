with gestor as (select id from auth.users where email = 'admin@localflow.com')
insert into public.plans (id, name, price, price_monthly, period, description, features, highlight, user_id)
select v.id, v.name, v.price, v.price_monthly, v.period, v.description, v.features::text[], v.highlight, g.id
from (values
  ('starter', 'Pequeno Comércio', 'R$ 197', 197, '/mês', 'Assinatura para pequeno comércio sem site.', array['Site profissional', 'Perfil Google otimizado', 'Processo de avaliações', 'Suporte via WhatsApp']::text[], false),
  ('pro', 'Clínica / Empresa Estruturada', 'R$ 497', 497, '/mês', 'Plano para clínicas e empresas estruturadas.', array['Site institucional', 'Gestão de presença local', 'Relatórios mensais', 'Atendimento prioritário']::text[], true),
  ('owner', 'Site por Preço Fixo', 'R$ 2.497', null, 'único', 'Empresa que quer ser proprietária do projeto.', array['Site completo', 'Domínio incluso 1 ano', 'Entrega do código', 'Manutenção opcional R$ 249/mês']::text[], false),
  ('presence', 'Gestão de Presença Local', 'R$ 297', 297, '/mês', 'Para cliente que já tem site.', array['Google Maps', 'Reputação', 'Atualização de informações', 'Conteúdo e IA']::text[], false),
  ('maintenance', 'Manutenção Avulsa', 'R$ 249', 249, '/mês', 'Manutenção opcional conforme trabalho necessário.', array['Ajustes de conteúdo', 'Correções', 'Backup', 'Monitoramento']::text[], false),
  ('localpro', 'Presença Local Pro', 'R$ 297', 297, '/mês', 'Implantação R$ 497. Criação + gestão contínua.', array['Site profissional', 'Organização de serviços', 'Perfil Google melhorado', 'Processo de avaliações', 'Acompanhamento contínuo']::text[], true)
) as v(id, name, price, price_monthly, period, description, features, highlight)
cross join gestor g
on conflict (id) do nothing;

with gestor as (select id from auth.users where email = 'admin@localflow.com')
insert into public.clients (id, user_id, name, segment, city, owner, phone, email, plan_id, status, created_at)
select '00000000-0000-4000-8000-000000000001'::uuid, g.id, 'Oficina Mecânica Exemplo', 'Oficina mecânica', 'Dourados - MS', 'Carlos Silva', '(67) 99999-1111', 'oficina@exemplo.com', 'localpro', 'active', date '2026-01-12' from gestor g
union all select '00000000-0000-4000-8000-000000000002'::uuid, g.id, 'Clínica Sorriso', 'Clínica odontológica', 'Dourados - MS', 'Dra. Mariana', '(67) 99999-2222', 'contato@clinicasorriso.com', 'pro', 'active', date '2026-02-20' from gestor g
union all select '00000000-0000-4000-8000-000000000003'::uuid, g.id, 'Mercado Central', 'Supermercado', 'Dourados - MS', 'Fernando Gomes', '(67) 99999-3333', 'mercado@central.com', 'starter', 'onboarding', date '2026-11-01' from gestor g
union all select '00000000-0000-4000-8000-000000000004'::uuid, g.id, 'Studio Beleza', 'Salão de beleza', 'Dourados - MS', 'Juliana', '(67) 99999-4444', 'studio@beleza.com', 'owner', 'active', date '2026-05-10' from gestor g
union all select '00000000-0000-4000-8000-000000000005'::uuid, g.id, 'Academia Fit', 'Academia', 'Dourados - MS', 'Rafael', '(67) 99999-5555', 'fit@academia.com', 'presence', 'paused', date '2026-04-01' from gestor g
on conflict (id) do nothing;

insert into public.client_internal_notes (client_id, notes) values
('00000000-0000-4000-8000-000000000001', 'Cliente conquistado via diagnóstico visual.')
on conflict (client_id) do nothing;

insert into public.client_sites (client_id, url, domain, domain_expiry, ssl, uptime, last_deploy, pages, seo_score) values
('00000000-0000-4000-8000-000000000001', 'https://oficinaexemplo.com.br', 'oficinaexemplo.com.br', date '2027-01-12', true, 99.8, date '2026-11-20', 8, 78),
('00000000-0000-4000-8000-000000000002', 'https://clinicasorriso.com.br', 'clinicasorriso.com.br', date '2027-02-20', true, 99.9, date '2026-11-15', 12, 91),
('00000000-0000-4000-8000-000000000003', 'https://mercadocentral.com.br', 'mercadocentral.com.br', date '2027-11-01', true, 99.5, date '2026-11-23', 6, 62),
('00000000-0000-4000-8000-000000000004', 'https://studiobeleza.com.br', 'studiobeleza.com.br', date '2027-05-10', true, 99.7, date '2026-10-30', 10, 85),
('00000000-0000-4000-8000-000000000005', 'https://academiafit.com.br', 'academiafit.com.br', date '2026-12-15', true, 98.2, date '2026-09-20', 7, 55)
on conflict (client_id) do nothing;

insert into public.google_profiles (client_id, name, category, address, phone, hours, photos, posts, completeness, verified) values
('00000000-0000-4000-8000-000000000001', 'Oficina Mecânica Exemplo', 'Oficina mecânica', 'Rua das Flores, 120 - Dourados/MS', '(67) 99999-1111', 'Seg-Sex 08:00-18:00; Sáb 08:00-12:00', 12, 4, 82, true),
('00000000-0000-4000-8000-000000000002', 'Clínica Sorriso', 'Dentista', 'Av. Marcelino Pires, 450 - Dourados/MS', '(67) 99999-2222', 'Seg-Sex 08:00-19:00', 24, 8, 96, true),
('00000000-0000-4000-8000-000000000003', 'Mercado Central', 'Supermercado', 'Rua Cuiabá, 88 - Dourados/MS', '(67) 99999-3333', 'Todos os dias 07:00-22:00', 8, 2, 70, false),
('00000000-0000-4000-8000-000000000004', 'Studio Beleza', 'Salão de beleza', 'Rua Weimar Torres, 210 - Dourados/MS', '(67) 99999-4444', 'Ter-Sáb 09:00-19:00', 30, 12, 92, true),
('00000000-0000-4000-8000-000000000005', 'Academia Fit', 'Academia', 'Av. Guaicurus, 1000 - Dourados/MS', '(67) 99999-5555', 'Seg-Sex 05:00-22:00; Sáb 07:00-14:00', 15, 1, 65, true)
on conflict (client_id) do nothing;

insert into public.reviews (id, client_id, author, rating, text, date, replied) values
('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'Marcos P.', 5, 'Serviço rápido e honesto. Recomendo.', date '2023-09-14', false),
('20000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'Ana L.', 4, 'Bom atendimento, preço justo.', date '2023-07-02', true),
('20000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', 'João R.', 3, 'Demorou um pouco mas resolveu.', date '2023-04-18', false),
('20000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000002', 'Beatriz M.', 5, 'Atendimento impecável, equipe muito atenciosa.', date '2026-11-20', true),
('20000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000002', 'Ricardo T.', 5, 'Clínica moderna e limpa. Recomendo.', date '2026-11-12', true),
('20000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000002', 'Patrícia K.', 4, 'Bom, mas demorou um pouco no agendamento.', date '2026-10-30', false),
('20000000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-000000000003', 'Lucas F.', 2, 'Falta de organização nas prateleiras.', date '2026-09-10', false),
('20000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000003', 'Sandra M.', 5, 'Bom atendimento e variedade.', date '2026-08-22', true),
('20000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-000000000004', 'Camila R.', 5, 'Profissionais incríveis, ambiente lindo.', date '2026-11-18', true),
('20000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000004', 'Vanessa P.', 4, 'Gostei, mas preço um pouco alto.', date '2026-11-05', false),
('20000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000005', 'Diego A.', 3, 'Equipamentos velhos, precisa renovar.', date '2026-07-15', false),
('20000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000005', 'Fernanda B.', 5, 'Ótimos professores.', date '2026-06-20', true)
on conflict (id) do nothing;

insert into public.update_requests (id, client_id, title, description, status, priority, created_at) values
('30000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'Atualizar lista de serviços', 'Incluir troca de óleo sintético e revisão completa.', 'in_progress', 'high', date '2026-11-18'),
('30000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'Novo telefone de contato', 'Trocar número principal para (67) 98888-2222.', 'pending', 'medium', date '2026-11-22'),
('30000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000002', 'Adicionar novo serviço', 'Clareamento dental a laser.', 'done', 'medium', date '2026-11-10'),
('30000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000003', 'Corrigir horário no Google', 'Atualizar para novo horário de domingo.', 'pending', 'high', date '2026-11-24'),
('30000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000005', 'Renovar domínio', 'Domínio expira em 15/12/2026.', 'pending', 'high', date '2026-11-20')
on conflict (id) do nothing;

insert into public.service_entries (id, client_id, date, type, description, responsible, status) values
('40000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', date '2026-01-12', 'Implantação', 'Criação do site e configuração do perfil Google.', 'Agência', 'done'),
('40000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', date '2026-03-05', 'SEO', 'Otimização de palavras-chave locais.', 'Agência', 'done'),
('40000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', date '2026-12-01', 'Revisão', 'Revisão trimestral de presença digital.', 'Agência', 'scheduled'),
('40000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000002', date '2026-02-20', 'Implantação', 'Site institucional + perfil Google.', 'Agência', 'done'),
('40000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000002', date '2026-06-15', 'Campanha', 'Campanha de avaliações.', 'Agência', 'done'),
('40000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000003', date '2026-11-01', 'Implantação', 'Início do onboarding.', 'Agência', 'done'),
('40000000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-000000000004', date '2026-05-10', 'Implantação', 'Site por preço fixo entregue.', 'Agência', 'done'),
('40000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000004', date '2026-08-01', 'Manutenção', 'Atualização de portfólio de serviços.', 'Agência', 'done'),
('40000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-000000000005', date '2026-04-01', 'Implantação', 'Gestão de presença local.', 'Agência', 'done'),
('40000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000005', date '2026-09-15', 'Pausa', 'Cliente pausou gestão por 60 dias.', 'Agência', 'done')
on conflict (id) do nothing;

insert into public.invoices (id, client_id, month, amount, status, paid_at, method) values
('50000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'Nov/2026', 297.00, 'paid', date '2026-11-05', 'Pix'),
('50000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'Dez/2026', 297.00, 'pending', null, null),
('50000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000002', 'Nov/2026', 497.00, 'paid', date '2026-11-03', 'Cartão'),
('50000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000002', 'Dez/2026', 497.00, 'pending', null, null),
('50000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000003', 'Nov/2026', 197.00, 'overdue', null, null),
('50000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000004', 'Manutenção Nov/2026', 249.00, 'paid', date '2026-11-08', 'Pix'),
('50000000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-000000000005', 'Out/2026', 297.00, 'overdue', null, null),
('50000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000005', 'Nov/2026', 297.00, 'pending', null, null)
on conflict (id) do nothing;

insert into public.performance_metrics (id, client_id, label, value, delta, trend, period) values
('60000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'Visitas ao site', '1240', '+18%', 'up', '2026-11'),
('60000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'Cliques no Google', '312', '+7%', 'up', '2026-11'),
('60000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', 'Ligações', '48', '-2%', 'down', '2026-11'),
('60000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000001', 'Rotas (Maps)', '67', '+12%', 'up', '2026-11'),
('60000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000002', 'Visitas ao site', '3890', '+31%', 'up', '2026-11'),
('60000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000002', 'Cliques no Google', '1120', '+22%', 'up', '2026-11'),
('60000000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-000000000002', 'Ligações', '134', '+9%', 'up', '2026-11'),
('60000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000002', 'Rotas (Maps)', '201', '+15%', 'up', '2026-11'),
('60000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-000000000003', 'Visitas ao site', '540', '-4%', 'down', '2026-11'),
('60000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000003', 'Cliques no Google', '198', '+2%', 'up', '2026-11'),
('60000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000003', 'Ligações', '21', '0%', 'flat', '2026-11'),
('60000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000003', 'Rotas (Maps)', '44', '+5%', 'up', '2026-11'),
('60000000-0000-4000-8000-000000000013', '00000000-0000-4000-8000-000000000004', 'Visitas ao site', '2100', '+12%', 'up', '2026-11'),
('60000000-0000-4000-8000-000000000014', '00000000-0000-4000-8000-000000000004', 'Cliques no Google', '780', '+14%', 'up', '2026-11'),
('60000000-0000-4000-8000-000000000015', '00000000-0000-4000-8000-000000000004', 'Ligações', '62', '+6%', 'up', '2026-11'),
('60000000-0000-4000-8000-000000000016', '00000000-0000-4000-8000-000000000004', 'Rotas (Maps)', '95', '+8%', 'up', '2026-11'),
('60000000-0000-4000-8000-000000000017', '00000000-0000-4000-8000-000000000005', 'Visitas ao site', '320', '-22%', 'down', '2026-11'),
('60000000-0000-4000-8000-000000000018', '00000000-0000-4000-8000-000000000005', 'Cliques no Google', '88', '-10%', 'down', '2026-11'),
('60000000-0000-4000-8000-000000000019', '00000000-0000-4000-8000-000000000005', 'Ligações', '12', '-15%', 'down', '2026-11'),
('60000000-0000-4000-8000-000000000020', '00000000-0000-4000-8000-000000000005', 'Rotas (Maps)', '20', '-5%', 'down', '2026-11')
on conflict (id) do nothing;

insert into public.recommended_actions (id, client_id, title, description, impact, done)
select a.id, a.client_id, a.title, a.description, a.impact, a.done
from (values
  ('70000000-0000-4000-8000-000000000001'::uuid, '00000000-0000-4000-8000-000000000001'::uuid, 'Responder avaliações pendentes', 'Avaliações sem resposta nos últimos 14 dias.', 'high', false),
  ('70000000-0000-4000-8000-000000000002'::uuid, '00000000-0000-4000-8000-000000000001'::uuid, 'Atualizar fotos do Google', 'Adicionar 5 fotos recentes do estabelecimento.', 'medium', false),
  ('70000000-0000-4000-8000-000000000003'::uuid, '00000000-0000-4000-8000-000000000001'::uuid, 'Publicar post no Google', 'Promoção da semana para aumentar visibilidade.', 'medium', false),
  ('70000000-0000-4000-8000-000000000004'::uuid, '00000000-0000-4000-8000-000000000001'::uuid, 'Revisar informações de horário', 'Confirmar horário de funcionamento e feriados.', 'low', true),
  ('70000000-0000-4000-8000-000000000005'::uuid, '00000000-0000-4000-8000-000000000002'::uuid, 'Responder avaliações pendentes', 'Avaliações sem resposta nos últimos 14 dias.', 'high', false),
  ('70000000-0000-4000-8000-000000000006'::uuid, '00000000-0000-4000-8000-000000000002'::uuid, 'Atualizar fotos do Google', 'Adicionar 5 fotos recentes do estabelecimento.', 'medium', false),
  ('70000000-0000-4000-8000-000000000007'::uuid, '00000000-0000-4000-8000-000000000002'::uuid, 'Publicar post no Google', 'Promoção da semana para aumentar visibilidade.', 'medium', false),
  ('70000000-0000-4000-8000-000000000008'::uuid, '00000000-0000-4000-8000-000000000002'::uuid, 'Revisar informações de horário', 'Confirmar horário de funcionamento e feriados.', 'low', true),
  ('70000000-0000-4000-8000-000000000009'::uuid, '00000000-0000-4000-8000-000000000003'::uuid, 'Responder avaliações pendentes', 'Avaliações sem resposta nos últimos 14 dias.', 'high', false),
  ('70000000-0000-4000-8000-000000000010'::uuid, '00000000-0000-4000-8000-000000000003'::uuid, 'Atualizar fotos do Google', 'Adicionar 5 fotos recentes do estabelecimento.', 'medium', false),
  ('70000000-0000-4000-8000-000000000011'::uuid, '00000000-0000-4000-8000-000000000003'::uuid, 'Publicar post no Google', 'Promoção da semana para aumentar visibilidade.', 'medium', false),
  ('70000000-0000-4000-8000-000000000012'::uuid, '00000000-0000-4000-8000-000000000003'::uuid, 'Revisar informações de horário', 'Confirmar horário de funcionamento e feriados.', 'low', true),
  ('70000000-0000-4000-8000-000000000013'::uuid, '00000000-0000-4000-8000-000000000004'::uuid, 'Responder avaliações pendentes', 'Avaliações sem resposta nos últimos 14 dias.', 'high', false),
  ('70000000-0000-4000-8000-000000000014'::uuid, '00000000-0000-4000-8000-000000000004'::uuid, 'Atualizar fotos do Google', 'Adicionar 5 fotos recentes do estabelecimento.', 'medium', false),
  ('70000000-0000-4000-8000-000000000015'::uuid, '00000000-0000-4000-8000-000000000004'::uuid, 'Publicar post no Google', 'Promoção da semana para aumentar visibilidade.', 'medium', false),
  ('70000000-0000-4000-8000-000000000016'::uuid, '00000000-0000-4000-8000-000000000004'::uuid, 'Revisar informações de horário', 'Confirmar horário de funcionamento e feriados.', 'low', true),
  ('70000000-0000-4000-8000-000000000017'::uuid, '00000000-0000-4000-8000-000000000005'::uuid, 'Responder avaliações pendentes', 'Avaliações sem resposta nos últimos 14 dias.', 'high', false),
  ('70000000-0000-4000-8000-000000000018'::uuid, '00000000-0000-4000-8000-000000000005'::uuid, 'Atualizar fotos do Google', 'Adicionar 5 fotos recentes do estabelecimento.', 'medium', false),
  ('70000000-0000-4000-8000-000000000019'::uuid, '00000000-0000-4000-8000-000000000005'::uuid, 'Publicar post no Google', 'Promoção da semana para aumentar visibilidade.', 'medium', false),
  ('70000000-0000-4000-8000-000000000020'::uuid, '00000000-0000-4000-8000-000000000005'::uuid, 'Revisar informações de horário', 'Confirmar horário de funcionamento e feriados.', 'low', true)
) as a(id, client_id, title, description, impact, done)
on conflict (id) do nothing;

with gestor as (select id from auth.users where email = 'admin@localflow.com')
insert into public.settings (user_id, agency, email, phone, city, currency, timezone, date_format, notify_requests, notify_reviews, notify_domains, notify_invoices)
select g.id, 'Agência Local', 'admin@localflow.com', '(67) 99999-0000', 'Dourados - MS', 'BRL', 'America/Campo_Grande', 'DD/MM/AAAA', true, true, true, false
from gestor g
on conflict (user_id) do nothing;
