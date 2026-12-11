# Runbook — Hospedagem de produção (LocalFlow / portal do cliente)

> Estado em 2026-12-11 (Task 11): **preparado, aguardando o dono**.
> Plataforma padrão do plano: **Cloudflare Pages** (conta criada/autorizada
> pelo dono). Nenhuma conta de hospedagem existe ainda neste ambiente:
> `wrangler` não está instalado/autenticado (verificado com
> `wrangler whoami` → 'You are not authenticated'), não há CLI do Vercel,
> nem variáveis Cloudflare no ambiente. **Não houve deploy nem aceite
> externo ainda** — os itens da seção 'Aceite externo' só podem ser
> executados depois que a URL pública existir.
>
> O repositório vai existir em https://github.com/pdscience/localflow.git
> (o controller faz `git init` + remote + commit/push inicial depois que
> os arquivos da Task 11 assentarem — o dono NÃO precisa inicializar git).
> Com o repo publicado, os dois caminhos de deploy abaixo são viáveis;
> o passo de conta/autorização do dono continua sendo o portão.
>
> O que já está pronto no repositório:
> - `public/_redirects` com a regra SPA `/* /index.html 200` (arquivo
>   único; `vercel.json` NÃO foi criado — ver 'Fallback' abaixo).
> - Build verde (`npm run build`, exit 0) com `dist/_redirects` presente
>   e `dist/index.html` gerado. Smoke local de deep-links
>   (`/`, `/portal/avaliacoes`, `/reset-password`) via `vite preview`:
>   HTTP 200 com o `index.html` da SPA nos três caminhos.
> - Sign-up público reconfirmado **desligado no remoto** em 2026-12-11:
>   `supabase config diff` (CLI logado, somente leitura) mostra
>   `auth.enable_signup` remoto = `false`, e o endpoint público
>   `GET /auth/v1/settings` responde `disable_signup: true`.
> - Redirect URLs de produção no Supabase Auth: **ainda não configuradas**
>   (`supabase config diff`: remoto `site_url = http://localhost:3000`,
>   `additional_redirect_urls = []`). Só é possível após existir a URL
>   pública (passos abaixo, nesta ordem).
>
> URL de produção final: _________________________________ (preencher ao publicar)
> Executado por: __________________  Data: __________________
>
> Nada de segredo neste arquivo: só nomes de variáveis. Valores reais ficam
> em `.env.local` (máquina do dono) e, quando aplicável, no painel do
> provedor — nunca neste runbook nem em commit.

## Pré-requisitos (dono, nesta ordem)

1. **Criar/logar na conta Cloudflare** — é o dono quem cria e autoriza a
   conta (passos de conta/login nunca são do builder). Se a Cloudflare
   estiver indisponível para o dono: **parar**, avisar o builder para
   registrar a troca para o Vercel neste runbook e só então usar o
   fallback (abaixo). Não trocar de plataforma silenciosamente.
2. **Publicar no Cloudflare Pages — dois caminhos, mesma configuração.**
   O repo estará em https://github.com/pdscience/localflow.git (push
   inicial do controller; ver topo). Em ambos: **build command
   `npm run build`**, **output directory `dist`**, e as duas variáveis
   públicas da seção seguinte.

   **Caminho A — integração git (recomendado):** Cloudflare Dashboard →
   Workers & Pages → Create → Pages → Connect to Git → conectar/autorizar
   o repo `pdscience/localflow` (autorização é do dono, na conta dele) →
   framework preset Vite (ou manual: build `npm run build`, output
   `dist`) → definir as variáveis públicas em Production **antes** do
   primeiro build → Deploy. Pushes subsequentes no repo redeployam.

   **Caminho B — Wrangler/upload direto desta máquina:**

   ```bash
   # uma vez só (abre o navegador para autorizar na conta do dono)
   npx wrangler login
   npx wrangler pages project create localflow

   # a cada deploy (build local usa o .env.local desta máquina)
   npm run build
   npx wrangler pages deploy dist --project-name localflow
   ```

   Alternativa ao login interativo: o dono fornece um API token do
   Cloudflare para o builder rodar o Wrangler/headless a partir desta
   máquina (token com permissão mínima de Pages; nunca colar o token em
   arquivo versionado — só variável de ambiente da sessão). Pelo painel
   também dá: Pages → Upload assets → enviar a pasta `dist/`; o
   `dist/_redirects` viaja junto e aplica o fallback SPA.

## Variáveis de ambiente (somente as públicas)

No provedor (ou no `.env.local` local, para o build de upload direto),
**somente** estas duas — são embutidas no build pelo Vite:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Valores: copiar de `.env.local` na máquina do dono. Nunca colocar
`service_role`, senhas ou segredos do Google nestas variáveis nem no
painel de hospedagem (a chave publishable é pública por desenho; é a
única chave no navegador). Depois de definir/alterar variáveis no
painel, **refazer o deploy** (rebuild) para valerem.

## Fallback SPA

Já pronto: `public/_redirects` contém exatamente:

```
/* /index.html 200
```

O Vite copia `public/` para a raiz de `dist/`; conferir após cada build
com `cat dist/_redirects`. Não criar `vercel.json` enquanto a plataforma
for Cloudflare (um só mecanismo, conforme o plano).

## Fallback de plataforma (só se Cloudflare indisponível ao dono)

Parar e registrar a troca aqui antes de prosseguir. Se o dono autorizar
Vercel: criar `vercel.json` com rewrite equivalente ao `_redirects`
(`/(.*)` → `/index.html`), build command `npm run build`, output `dist`,
mesmas duas variáveis públicas, e repetir as seções Auth/Aceite abaixo.

## Supabase Auth no domínio real (depois da URL existir)

Dashboard Supabase → Authentication → URL Configuration:

1. **Site URL** = URL de produção (ex.: `https://localflow.pages.dev` —
   usar a URL real publicada; se houver domínio customizado, usar o domínio).
2. **Redirect URLs** — adicionar:
   - `<URL de produção>/reset-password` (**obrigatório**: o app chama
     `resetPasswordForEmail` com `redirectTo = <origin>/reset-password`,
     ver `src/stores/auth.ts`; sem esta entrada o link do e-mail de
     redefinição não volta para a tela de nova senha).
   - `<URL de produção>/**` (recomendado: cobre retornos pós-login e
     futuros fluxos de e-mail).
3. **Reconfirmar sign-up público desligado**: Authentication → Providers
   → Email → 'Allow new users to sign up' **desativado**. (Já verificado
   remotamente em 2026-12-11 — `disable_signup: true` — mas reconfirmar
   visualmente ao mexer nesta tela.)

> ⚠️ **NUNCA rodar `supabase config push` com o `supabase/config.toml`
> atual**: o arquivo local tem `enable_signup = true` e
> `site_url = http://127.0.0.1:3000`, e um push cego religaria o sign-up
> público e sobrescreveria a Site URL de produção. Para mexer só nas
> URLs, usar o Dashboard (acima) ou a Management API com PATCH
> apenas em `site_url`/`additional_redirect_urls` — nunca o push do
> config local inteiro.

## Aceite externo (só com a URL publicada — ainda não executado)

Substituir `<URL>` pela URL de produção e registrar os resultados:

```bash
curl -I <URL>/
curl -I <URL>/portal/avaliacoes
curl -I <URL>/reset-password
```

Checklist:

- [ ] `curl -I` na raiz, em `/portal/avaliacoes` e em `/reset-password`:
      HTTP 200 servindo o `index.html` (SPA), sem 404.
- [ ] Login de gestor **pelo domínio publicado** funciona.
- [ ] Login de cliente **pelo domínio publicado** funciona (cai no portal).
- [ ] Refresh (F5) em deep-link (`/portal/avaliacoes`, `/reset-password`)
      não retorna 404 — o fallback do `_redirects` está ativo.
- [ ] 'Esqueci minha senha': o link recebido por e-mail abre **já no
      domínio publicado**, em `/reset-password`; definir a nova senha e
      logar com ela funciona.
- [ ] URL de produção registrada no topo deste runbook.

## Problemas comuns

- Deep-link 404 após deploy: `dist/_redirects` ausente ou sem a regra
  `/* /index.html 200` — refazer `npm run build` a partir da raiz (o
  `public/_redirects` só é copiado em build feito neste diretório).
- App abre mas login/e-mail falha contra produção: variáveis
  `VITE_SUPABASE_*` erradas/ausentes no build → corrigir e **rebuildar**
  (variável de build não muda em runtime).
- Link de reset cai em `localhost`: Redirect URLs do Auth sem a entrada
  de produção (seção acima) — ou env de build antigo embutido.
- **Não** expor `service_role` em log/chat/commit; `.env.local` fica só
  na máquina do dono; `dist/` nunca é versionado.
