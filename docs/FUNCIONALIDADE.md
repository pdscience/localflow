# Pulsar GO — O que é, para que serve e como usar

**Presença digital local que traz clientes**

Este documento explica a funcionalidade do sistema em linguagem de negócio: qual problema ele resolve, quem o usa, para que serve cada parte e como deve ser usado no dia a dia.

---

## 1. O que é o Pulsar GO

O **Pulsar GO** é um sistema de gestão de presença digital local para agências de marketing. Ele funciona como um painel de controle onde a agência administra a carteira de clientes empresariais — sites, perfis do Google, avaliações, solicitações de atualização, faturas, métricas e ações recomendadas — enquanto cada cliente tem seu próprio portal com login restrito aos dados da própria empresa.

Em resumo: o Pulsar GO tira do WhatsApp e de planilhas a gestão da presença digital dos clientes da agência, centralizando tudo em um só lugar.

---

## 2. Para que foi criado

O sistema nasceu para resolver um problema comum de agências de marketing local:

**O problema:** o gestor da agência gerencia tudo manualmente — anotando solicitações dos clientes no WhatsApp, atualizando planilhas, enviando informações de faturamento por e-mail e não tendo um histórico claro do que foi feito para cada cliente.

**A solução:** um sistema onde:
- O gestor tem um painel com todos os clientes, métricas, tarefas e financeiro em um só lugar.
- Cada cliente entra com seu próprio login e vê apenas o seu negócio.
- O cliente pode pedir atualizações (ex.: "mude o telefone no site") sem precisar mandar WhatsApp.
- O gestor responde, conclui e o cliente acompanha o status da solicitação.

**Valor entregue:**
- Menos trabalho manual para a agência.
- Mais transparência para o cliente.
- Histórico organizado de tudo o que foi feito para cada empresa.
- Controle de faturamento e MRR (receita recorrente mensal).

---

## 3. Quem usa o sistema

Existem dois tipos de usuário:

| Usuário | O que faz | Onde entra |
|---------|-----------|------------|
| **Gestor da agência** | Cadastra clientes, cria solicitações, acompanha métricas, controla faturas, responde aos pedidos dos clientes | Painel do gestor (`/`) |
| **Cliente empresarial** | Acompanha seu próprio negócio, vê avaliações, faturas e solicitações, pede atualizações | Portal do cliente (`/portal`) |

Cada cliente pode ter vários logins (por exemplo, o dono e um funcionário), e todos veem os mesmos dados daquela empresa.

---

## 4. Como o gestor usa (passo a passo)

### 4.1 Primeiro acesso e login
O gestor entra com seu e-mail e senha no login do sistema. Após entrar, cai no **Dashboard**, que mostra uma visão geral da carteira: quantos clientes tem, quantas solicitações estão pendentes, faturas atrasadas e alertas importantes.

### 4.2 Cadastrar um cliente
No menu **Clientes**, o gestor cadastra cada empresa atendida, informando:
- Nome da empresa, segmento, cidade, proprietário, telefone e e-mail
- Plano contratado (ex.: Starter, Pro, LocalPro)
- Status (ativo, em onboarding, pausado ou cancelado)

O sistema já vem com planos pré-cadastrados e exemplos de clientes para teste.

### 4.3 Criar acesso ao cliente no portal
Para que o cliente possa entrar no portal, o gestor cria um login para ele na tela do cliente (seção **Acesso do cliente ao portal**). O sistema gera uma senha temporária que o gestor deve entregar ao cliente fora do sistema (ex.: por WhatsApp). No primeiro acesso, o cliente é obrigado a trocar essa senha.

### 4.4 Acompanhar solicitações
Os clientes podem enviar solicitações pelo portal (ex.: "atualizar horário de funcionamento"). Essas solicitações aparecem na **Caixa de entrada** do gestor, organizada por prioridade. O gestor pode:
- Mudar o status (pendente → em andamento → concluído)
- Abrir o cliente diretamente para ver o histórico
- Quando concluir, o sistema registra automaticamente no histórico do cliente

### 4.5 Ver histórico de serviços
Na tela de cada cliente, há um **histórico** de tudo o que foi feito: implantação do site, SEO, campanhas de avaliações, manutenções, etc. O gestor pode adicionar novas entradas manualmente.

### 4.6 Controlar faturas
No menu financeiro ou na tela do cliente, o gestor vê as faturas mensais, se estão pagas, pendentes ou atrasadas, e em que data foram pagas.

### 4.7 Ver métricas e ações recomendadas
Para cada cliente, o sistema mostra métricas de desempenho (visitas ao site, cliques no Google, ligações, rotas no Maps) e ações recomendadas (ex.: "responder avaliações pendentes", "atualizar fotos do Google"). O gestor pode marcar essas ações como concluídas.

### 4.8 Configurações da agência
No menu **Configurações**, o gestor define os dados da agência (nome, telefone, e-mail, cidade) e as preferências de notificação (quais alertas quer receber: solicitações, avaliações, domínios, faturas).

---

## 5. Como o cliente usa (passo a passo)

### 5.1 Primeiro acesso
O cliente recebe um e-mail e uma senha temporária do gestor. Ele entra no portal do cliente (`/portal`) e, no primeiro acesso, é obrigado a criar uma senha própria.

### 5.2 Página inicial ("Meu negócio")
O cliente vê um resumo do seu próprio negócio:
- Nota média e número de avaliações
- Completude do perfil no Google (%)
- Se tem site cadastrado ou não
- Quantas solicitações estão em aberto
- Qual é a fatura atual e se está paga ou atrasada

### 5.3 Perfil do Google
O cliente vê as informações da empresa no Google: nome, categoria, endereço, telefone, horário de funcionamento, quantidade de fotos e posts, e se o perfil está verificado.

### 5.4 Avaliações
O cliente vê a distribuição de estrelas (5, 4, 3, 2, 1) e a lista de avaliações dos seus clientes, com quem escreveu, a nota, o texto, a data e se a avaliação já foi respondida.

### 5.5 Solicitações
O cliente pode:
- Ver todas as solicitações que já fez (pendente, em andamento ou concluído)
- Criar uma nova solicitação (título e descrição; a prioridade é definida pelo gestor)

### 5.6 Financeiro
O cliente vê suas faturas: mês, valor, status (paga, pendente ou atrasada) e data de pagamento. Não é possível pagar diretamente pelo sistema — é apenas consulta.

### 5.7 Trocar senha
O cliente pode trocar sua senha a qualquer momento. Se o gestor tiver forçado a troca, o cliente é direcionado para essa tela antes de ver qualquer outra coisa.

---

## 6. Fluxo de trabalho típico (exemplo prático)

1. **Gestor cadastra** a "Oficina Mecânica Exemplo" no Pulsar GO, com o plano LocalPro.
2. **Gestor cria** um acesso para o dono da oficina (Carlos Silva) no portal.
3. **Carlos entra** no portal com a senha temporária e cria sua senha própria.
4. **Carlos percebe** que o telefone do Google está errado e cria uma solicitação: "Atualizar telefone no Google".
5. **Gestor vê** a solicitação na caixa de entrada, muda o status para "em andamento" e atualiza o telefone no Google fora do sistema (ou via integração futura).
6. **Gestor conclui** a solicitação. O sistema registra automaticamente no histórico: "Solicitação concluída: Atualizar telefone no Google".
7. **Carlos entra** no portal e vê que a solicitação agora está como "Concluído".

---

## 7. Funcionalidades principais (resumo)

| Funcionalidade | Para quem | O que resolve |
|----------------|-----------|---------------|
| Painel de clientes | Gestor | Ver todos os clientes da agência em um só lugar |
| Cadastro de clientes | Gestor | Manter dados cadastrais atualizados de cada empresa |
| Planos de assinatura | Gestor | Controlar qual plano cada cliente tem e quanto paga |
| Portal do cliente | Cliente | Acompanhar o próprio negócio sem depender do gestor |
| Solicitações de atualização | Ambos | Cliente pede mudanças; gestor acompanha e conclui |
| Caixa de entrada do gestor | Gestor | Ver todas as solicitações pendentes de todos os clientes |
| Histórico de serviços | Gestor | Registrar o que foi feito para cada cliente |
| Controle de faturas | Ambos | Gestor controla cobranças; cliente consulta status |
| Métricas de desempenho | Gestor | Acompanhar visitas, cliques, ligações e rotas por cliente |
| Ações recomendadas | Gestor | Lista de tarefas sugeridas para melhorar a presença de cada cliente |
| Perfil e avaliações do Google | Cliente | Ver como a empresa aparece no Google e o que os clientes estão dizendo |
| Configurações da agência | Gestor | Dados de contato e preferências de notificação |

---

## 8. O que o sistema NÃO faz (expectativas)

Para evitar frustrações, é importante saber o que o Pulsar GO **não** é:

- ❌ **Não é um construtor de sites** — ele gerencia sites que já existem, não cria sites do zero.
- ❌ **Não é um CRM de vendas** — não gerencia pipeline de oportunidades nem funil de conversão.
- ❌ **Não envia e-mails, SMS ou WhatsApp automaticamente** — as comunicações continuam fora do sistema.
- ❌ **Não é um gateway de pagamento** — as faturas são registros de controle; não há botão de pagar online.
- ❌ **O cliente não edita o site ou o Google diretamente** — ele pede mudanças via solicitação, e o gestor executa.
- ❌ **Não é para múltiplas agências** — uma agência usa o sistema para seus próprios clientes.

---

## 9. Começando a usar

Se você é o gestor da agência:

1. Faça login com as credenênciais fornecidas pela sua equipe de tecnologia.
2. No Dashboard, confira se seus clientes aparecem na lista.
3. Cadastre novos clientes no menu **Clientes**.
4. Crie acessos ao portal para cada cliente (seção de acesso do cliente).
5. Acompanhe a caixa de entrada para ver solicitações dos clientes.
6. Atualize o histórico e as faturas conforme for trabalhando.

Se você é um cliente empresarial:

1. Aguarde o gestor da agência criar seu acesso e entregar a senha temporária.
2. Entre no portal com o link fornecido.
3. Troque a senha no primeiro acesso.
4. Acompanhe seu negócio: avaliações, solicitações e faturas.
5. Sempre que precisar de uma mudança, crie uma solicitação no portal.

---

## 10. Suporte

Para dúvidas sobre o uso do sistema, procure o gestor da sua agência ou a equipe responsável pela implantação do Pulsar GO. Problemas técnicos (erros de login, tela não carrega, etc.) devem ser reportados para quem administra o sistema.

---

*Este documento descreve a funcionalidade de negócio do Pulsar GO. Para detalhes técnicos (banco de dados, código, API, implantação), consulte o arquivo `docs/SISTEMA.md`.*