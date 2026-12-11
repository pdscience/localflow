import type { Client, Plan } from "@/types";

export const plans: Plan[] = [
  {
    id: "starter",
    name: "Pequeno Comércio",
    price: "R$ 197",
    priceMonthly: 197,
    period: "/mês",
    description: "Assinatura para pequeno comércio sem site.",
    features: ["Site profissional", "Perfil Google otimizado", "Processo de avaliações", "Suporte via WhatsApp"],
  },
  {
    id: "pro",
    name: "Clínica / Empresa Estruturada",
    price: "R$ 497",
    priceMonthly: 497,
    period: "/mês",
    description: "Plano para clínicas e empresas estruturadas.",
    features: ["Site institucional", "Gestão de presença local", "Relatórios mensais", "Atendimento prioritário"],
    highlight: true,
  },
  {
    id: "owner",
    name: "Site por Preço Fixo",
    price: "R$ 2.497",
    priceMonthly: 0,
    period: "único",
    description: "Empresa que quer ser proprietária do projeto.",
    features: ["Site completo", "Domínio incluso 1 ano", "Entrega do código", "Manutenção opcional R$ 249/mês"],
  },
  {
    id: "presence",
    name: "Gestão de Presença Local",
    price: "R$ 297",
    priceMonthly: 297,
    period: "/mês",
    description: "Para cliente que já tem site.",
    features: ["Google Maps", "Reputação", "Atualização de informações", "Conteúdo e IA"],
  },
  {
    id: "maintenance",
    name: "Manutenção Avulsa",
    price: "R$ 249",
    priceMonthly: 249,
    period: "/mês",
    description: "Manutenção opcional conforme trabalho necessário.",
    features: ["Ajustes de conteúdo", "Correções", "Backup", "Monitoramento"],
  },
  {
    id: "localpro",
    name: "Presença Local Pro",
    price: "R$ 297",
    priceMonthly: 297,
    period: "/mês",
    description: "Implantação R$ 497. Criação + gestão contínua.",
    features: ["Site profissional", "Organização de serviços", "Perfil Google melhorado", "Processo de avaliações", "Acompanhamento contínuo"],
    highlight: true,
  },
];

const baseActions = (id: string): any[] => [
  { id: id + "-a1", title: "Responder avaliações pendentes", description: "3 avaliações sem resposta nos últimos 14 dias.", impact: "high", done: false },
  { id: id + "-a2", title: "Atualizar fotos do Google", description: "Adicionar 5 fotos recentes do estabelecimento.", impact: "medium", done: false },
  { id: id + "-a3", title: "Publicar post no Google", description: "Promoção da semana para aumentar visibilidade.", impact: "medium", done: false },
  { id: id + "-a4", title: "Revisar informações de horário", description: "Confirmar horário de funcionamento e feriados.", impact: "low", done: true },
];

export const clients: Client[] = [
  {
    company: { id: "c1", name: "Oficina Mecânica Exemplo", segment: "Oficina mecânica", city: "Dourados - MS", owner: "Carlos Silva", phone: "(67) 99999-1111", email: "oficina@exemplo.com", plan: "localpro", planPriceMonthly: 297, status: "active", createdAt: "2026-01-12", notes: "Cliente conquistado via diagnóstico visual." },
    site: { url: "https://oficinaexemplo.com.br", domain: "oficinaexemplo.com.br", domainExpiry: "2027-01-12", ssl: true, uptime: 99.8, lastDeploy: "2026-11-20", pages: 8, seoScore: 78 },
    google: { name: "Oficina Mecânica Exemplo", category: "Oficina mecânica", address: "Rua das Flores, 120 - Dourados/MS", phone: "(67) 99999-1111", hours: "Seg-Sex 08:00-18:00; Sáb 08:00-12:00", photos: 12, posts: 4, completeness: 82, verified: true },
    reviews: { rating: 4.3, count: 18, lastDate: "2023-09-14", trend: "flat", distribution: [10, 4, 2, 1, 1] },
    latestReviews: [
      { id: "r1", author: "Marcos P.", rating: 5, text: "Serviço rápido e honesto. Recomendo.", date: "2023-09-14", replied: false },
      { id: "r2", author: "Ana L.", rating: 4, text: "Bom atendimento, preço justo.", date: "2023-07-02", replied: true },
      { id: "r3", author: "João R.", rating: 3, text: "Demorou um pouco mas resolveu.", date: "2023-04-18", replied: false },
    ],
    updateRequests: [
      { id: "u1", title: "Atualizar lista de serviços", description: "Incluir troca de óleo sintético e revisão completa.", status: "in_progress", createdAt: "2026-11-18", priority: "high", origin: "manager", requestedBy: null },
      { id: "u2", title: "Novo telefone de contato", description: "Trocar número principal para (67) 98888-2222.", status: "pending", createdAt: "2026-11-22", priority: "medium", origin: "manager", requestedBy: null },
    ],
    history: [
      { id: "h1", date: "2026-01-12", type: "Implantação", description: "Criação do site e configuração do perfil Google.", responsible: "Agência", status: "done" },
      { id: "h2", date: "2026-03-05", type: "SEO", description: "Otimização de palavras-chave locais.", responsible: "Agência", status: "done" },
      { id: "h3", date: "2026-12-01", type: "Revisão", description: "Revisão trimestral de presença digital.", responsible: "Agência", status: "scheduled" },
    ],
    invoices: [
      { id: "i1", month: "Nov/2026", amount: "R$ 297,00", status: "paid", paidAt: "2026-11-05", method: "Pix" },
      { id: "i2", month: "Dez/2026", amount: "R$ 297,00", status: "pending" },
    ],
    metrics: [
      { label: "Visitas ao site", value: "1.240", delta: "+18%", trend: "up" },
      { label: "Cliques no Google", value: "312", delta: "+7%", trend: "up" },
      { label: "Ligações", value: "48", delta: "-2%", trend: "down" },
      { label: "Rotas (Maps)", value: "67", delta: "+12%", trend: "up" },
    ],
    actions: baseActions("c1"),
  },
  {
    company: { id: "c2", name: "Clínica Sorriso", segment: "Clínica odontológica", city: "Dourados - MS", owner: "Dra. Mariana", phone: "(67) 99999-2222", email: "contato@clinicasorriso.com", plan: "pro", planPriceMonthly: 497, status: "active", createdAt: "2026-02-20" },
    site: { url: "https://clinicasorriso.com.br", domain: "clinicasorriso.com.br", domainExpiry: "2027-02-20", ssl: true, uptime: 99.9, lastDeploy: "2026-11-15", pages: 12, seoScore: 91 },
    google: { name: "Clínica Sorriso", category: "Dentista", address: "Av. Marcelino Pires, 450 - Dourados/MS", phone: "(67) 99999-2222", hours: "Seg-Sex 08:00-19:00", photos: 24, posts: 8, completeness: 96, verified: true },
    reviews: { rating: 4.8, count: 64, lastDate: "2026-11-20", trend: "up", distribution: [52, 8, 2, 1, 1] },
    latestReviews: [
      { id: "r4", author: "Beatriz M.", rating: 5, text: "Atendimento impecável, equipe muito atenciosa.", date: "2026-11-20", replied: true },
      { id: "r5", author: "Ricardo T.", rating: 5, text: "Clínica moderna e limpa. Recomendo.", date: "2026-11-12", replied: true },
      { id: "r6", author: "Patrícia K.", rating: 4, text: "Bom, mas demorou um pouco no agendamento.", date: "2026-10-30", replied: false },
    ],
    updateRequests: [
      { id: "u3", title: "Adicionar novo serviço", description: "Clareamento dental a laser.", status: "done", createdAt: "2026-11-10", priority: "medium", origin: "manager", requestedBy: null },
    ],
    history: [
      { id: "h4", date: "2026-02-20", type: "Implantação", description: "Site institucional + perfil Google.", responsible: "Agência", status: "done" },
      { id: "h5", date: "2026-06-15", type: "Campanha", description: "Campanha de avaliações.", responsible: "Agência", status: "done" },
    ],
    invoices: [
      { id: "i3", month: "Nov/2026", amount: "R$ 497,00", status: "paid", paidAt: "2026-11-03", method: "Cartão" },
      { id: "i4", month: "Dez/2026", amount: "R$ 497,00", status: "pending" },
    ],
    metrics: [
      { label: "Visitas ao site", value: "3.890", delta: "+31%", trend: "up" },
      { label: "Cliques no Google", value: "1.120", delta: "+22%", trend: "up" },
      { label: "Ligações", value: "134", delta: "+9%", trend: "up" },
      { label: "Rotas (Maps)", value: "201", delta: "+15%", trend: "up" },
    ],
    actions: baseActions("c2"),
  },
  {
    company: { id: "c3", name: "Mercado Central", segment: "Supermercado", city: "Dourados - MS", owner: "Fernando Gomes", phone: "(67) 99999-3333", email: "mercado@central.com", plan: "starter", planPriceMonthly: 197, status: "onboarding", createdAt: "2026-11-01" },
    site: { url: "https://mercadocentral.com.br", domain: "mercadocentral.com.br", domainExpiry: "2027-11-01", ssl: true, uptime: 99.5, lastDeploy: "2026-11-23", pages: 6, seoScore: 62 },
    google: { name: "Mercado Central", category: "Supermercado", address: "Rua Cuiabá, 88 - Dourados/MS", phone: "(67) 99999-3333", hours: "Todos os dias 07:00-22:00", photos: 8, posts: 2, completeness: 70, verified: false },
    reviews: { rating: 4.1, count: 37, lastDate: "2026-09-10", trend: "down", distribution: [18, 9, 5, 3, 2] },
    latestReviews: [
      { id: "r7", author: "Lucas F.", rating: 2, text: "Falta de organização nas prateleiras.", date: "2026-09-10", replied: false },
      { id: "r8", author: "Sandra M.", rating: 5, text: "Bom atendimento e variedade.", date: "2026-08-22", replied: true },
    ],
    updateRequests: [
      { id: "u4", title: "Corrigir horário no Google", description: "Atualizar para novo horário de domingo.", status: "pending", createdAt: "2026-11-24", priority: "high", origin: "manager", requestedBy: null },
    ],
    history: [
      { id: "h6", date: "2026-11-01", type: "Implantação", description: "Início do onboarding.", responsible: "Agência", status: "done" },
    ],
    invoices: [
      { id: "i5", month: "Nov/2026", amount: "R$ 197,00", status: "overdue" },
    ],
    metrics: [
      { label: "Visitas ao site", value: "540", delta: "-4%", trend: "down" },
      { label: "Cliques no Google", value: "198", delta: "+2%", trend: "up" },
      { label: "Ligações", value: "21", delta: "0%", trend: "flat" },
      { label: "Rotas (Maps)", value: "44", delta: "+5%", trend: "up" },
    ],
    actions: baseActions("c3"),
  },
  {
    company: { id: "c4", name: "Studio Beleza", segment: "Salão de beleza", city: "Dourados - MS", owner: "Juliana", phone: "(67) 99999-4444", email: "studio@beleza.com", plan: "owner", planPriceMonthly: 0, status: "active", createdAt: "2026-05-10" },
    site: { url: "https://studiobeleza.com.br", domain: "studiobeleza.com.br", domainExpiry: "2027-05-10", ssl: true, uptime: 99.7, lastDeploy: "2026-10-30", pages: 10, seoScore: 85 },
    google: { name: "Studio Beleza", category: "Salão de beleza", address: "Rua Weimar Torres, 210 - Dourados/MS", phone: "(67) 99999-4444", hours: "Ter-Sáb 09:00-19:00", photos: 30, posts: 12, completeness: 92, verified: true },
    reviews: { rating: 4.6, count: 52, lastDate: "2026-11-18", trend: "up", distribution: [38, 8, 3, 2, 1] },
    latestReviews: [
      { id: "r9", author: "Camila R.", rating: 5, text: "Profissionais incríveis, ambiente lindo.", date: "2026-11-18", replied: true },
      { id: "r10", author: "Vanessa P.", rating: 4, text: "Gostei, mas preço um pouco alto.", date: "2026-11-05", replied: false },
    ],
    updateRequests: [],
    history: [
      { id: "h7", date: "2026-05-10", type: "Implantação", description: "Site por preço fixo entregue.", responsible: "Agência", status: "done" },
      { id: "h8", date: "2026-08-01", type: "Manutenção", description: "Atualização de portfólio de serviços.", responsible: "Agência", status: "done" },
    ],
    invoices: [
      { id: "i6", month: "Manutenção Nov/2026", amount: "R$ 249,00", status: "paid", paidAt: "2026-11-08", method: "Pix" },
    ],
    metrics: [
      { label: "Visitas ao site", value: "2.100", delta: "+12%", trend: "up" },
      { label: "Cliques no Google", value: "780", delta: "+14%", trend: "up" },
      { label: "Ligações", value: "62", delta: "+6%", trend: "up" },
      { label: "Rotas (Maps)", value: "95", delta: "+8%", trend: "up" },
    ],
    actions: baseActions("c4"),
  },
  {
    company: { id: "c5", name: "Academia Fit", segment: "Academia", city: "Dourados - MS", owner: "Rafael", phone: "(67) 99999-5555", email: "fit@academia.com", plan: "presence", planPriceMonthly: 297, status: "paused", createdAt: "2026-04-01" },
    site: { url: "https://academiafit.com.br", domain: "academiafit.com.br", domainExpiry: "2026-12-15", ssl: true, uptime: 98.2, lastDeploy: "2026-09-20", pages: 7, seoScore: 55 },
    google: { name: "Academia Fit", category: "Academia", address: "Av. Guaicurus, 1000 - Dourados/MS", phone: "(67) 99999-5555", hours: "Seg-Sex 05:00-22:00; Sáb 07:00-14:00", photos: 15, posts: 1, completeness: 65, verified: true },
    reviews: { rating: 4.0, count: 28, lastDate: "2026-07-15", trend: "down", distribution: [12, 6, 5, 3, 2] },
    latestReviews: [
      { id: "r11", author: "Diego A.", rating: 3, text: "Equipamentos velhos, precisa renovar.", date: "2026-07-15", replied: false },
      { id: "r12", author: "Fernanda B.", rating: 5, text: "Ótimos professores.", date: "2026-06-20", replied: true },
    ],
    updateRequests: [
      { id: "u5", title: "Renovar domínio", description: "Domínio expira em 15/12/2026.", status: "pending", createdAt: "2026-11-20", priority: "high", origin: "manager", requestedBy: null },
    ],
    history: [
      { id: "h9", date: "2026-04-01", type: "Implantação", description: "Gestão de presença local.", responsible: "Agência", status: "done" },
      { id: "h10", date: "2026-09-15", type: "Pausa", description: "Cliente pausou gestão por 60 dias.", responsible: "Agência", status: "done" },
    ],
    invoices: [
      { id: "i7", month: "Out/2026", amount: "R$ 297,00", status: "overdue" },
      { id: "i8", month: "Nov/2026", amount: "R$ 297,00", status: "pending" },
    ],
    metrics: [
      { label: "Visitas ao site", value: "320", delta: "-22%", trend: "down" },
      { label: "Cliques no Google", value: "88", delta: "-10%", trend: "down" },
      { label: "Ligações", value: "12", delta: "-15%", trend: "down" },
      { label: "Rotas (Maps)", value: "20", delta: "-5%", trend: "down" },
    ],
    actions: baseActions("c5"),
  },
];

export const diagnosticExample = {
  name: "Oficina Mecânica Exemplo",
  hasSite: false,
  lastReview: "2023",
  reviewCount: 18,
  digitalPresence: "Baixa",
  opportunity: "Criar site profissional, organizar serviços e contatos, melhorar perfil do Google, implantar processo de avaliações, acompanhar presença digital continuamente.",
  plan: "Presença Local Pro",
  price: "R$ 297/mês",
  implantation: "R$ 497",
};
