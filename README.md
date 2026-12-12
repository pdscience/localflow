# Pulsar GO

**Pulsar GO** é um sistema de gestão de presença digital local para agências de marketing. Ele centraliza em um só lugar a administração da carteira de clientes — sites, perfis do Google Business Profile, avaliações, solicitações de atualização, faturas, métricas e ações recomendadas — enquanto cada cliente tem seu próprio portal com login restrito aos dados da própria empresa.

> **Presença digital local que traz clientes**

---

## O que o sistema resolve

Muitas agências de marketing gerenciam pequenos negócios locais (oficinas, clínicas, salões, academias, mercados) de forma manual: solicitações no WhatsApp, planilhas de controle, faturas por e-mail e histórico disperso.

O Pulsar GO tira essa operação do papel e do WhatsApp, oferecendo:

- **Painel do gestor**: visão geral da carteira, MRR, alertas, caixa de entrada de solicitações e histórico por cliente
- **Portal do cliente**: cada empresa entra com seu próprio login e vê apenas o seu negócio (avaliações, faturas, site, perfil Google, solicitações)
- **Sincronização com o Google Business Profile**: perfil, avaliações e métricas atualizadas automaticamente (Fase 2)

---

## Para quem é

| Usuário | O que faz | Onde entra |
|---------|-----------|------------|
| **Gestor da agência** | Cadastra clientes, cria solicitações, acompanha métricas, controla faturas, responde pedidos dos clientes | Painel do gestor (`/`) |
| **Cliente empresarial** | Acompanha seu próprio negócio, vê avaliações, faturas e solicitações, pede atualizações | Portal do cliente (`/portal`) |

---

## Stack de tecnologia

- **Frontend:** Vue 3, Pinia, Vue Router 5, Tailwind CSS 4, TypeScript
- **Backend/Banco:** Supabase (PostgreSQL, Auth, Row Level Security, Edge Functions)
- **Testes:** Vitest
- **Build:** Vite

---

## Começando rápido

### Pré-requisitos

- Node.js ^20.19.0 ou >=22.12.0
- Conta no Supabase com projeto criado

### Instalação

```bash
# Instale as dependências
npm install

# Configure as variáveis de ambiente
cp .env.example .env.local
# Edite o .env.local com sua VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY

# Rode em desenvolvimento
npm run dev

# Build de produção
npm run build

# Execute os testes
npm run test:unit

# Verifique tipos TypeScript
npm run type-check
```

### Primeiros passos no sistema

1. Faça login com as credenciais da agência
2. No Dashboard, confira se os clientes aparecem na carteira
3. Cadastre novos clientes no menu **Clientes**
4. Crie acessos ao portal para cada cliente (seção de acesso do cliente)
5. Acompanhe a caixa de entrada para ver solicitações dos clientes
6. Atualize o histórico e as faturas conforme for trabalhando

---

## Documentação

| Documento | Conteúdo |
|-----------|----------|
| `docs/FUNCIONALIDADE.md` | O que o sistema faz, para quem serve e como usar no dia a dia (negócio) |
| `docs/SISTEMA.md` | Arquitetura, banco de dados, rotas, API, segurança e implantação (técnico) |
| `docs/runbooks/` | Guias de implantação (portal e produção) |

---

## Funcionalidades principais

- Cadastro e gestão de clientes empresariais
- Planos de assinatura e controle de MRR
- Portal do cliente com login próprio e dados restritos
- Solicitações de atualização (cliente pede, gestor conclui)
- Caixa de entrada do gestor com alertas por prioridade
- Histórico de serviços por cliente
- Controle de faturas e status de pagamento
- Métricas de desempenho e ações recomendadas
- Perfil e avaliações do Google Business Profile
- Configurações da agência e preferências de notificação

---

## O que o sistema NÃO faz

- ❌ Não é construtor de sites/funis
- ❌ Não é CRM de vendas ou pipeline de oportunidades
- ❌ Não envia e-mails, SMS ou WhatsApp automaticamente
- ❌ Não é gateway de pagamento (faturas são registros de controle)
- ❌ O cliente não edita site ou Google diretamente (pede via solicitação)
- ❌ Não é multi-agência (uma agência, N clientes)

---

## Licença

Privado — uso interno da agência.

---

*Desenvolvido com foco em pequenos negócios locais e agências de marketing de presença digital.*