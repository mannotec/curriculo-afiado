# Leitor de link da vaga — plano da peça de servidor

Estado em 29/12/2026: **construído e no ar** (ver "Estado real" no fim
deste documento). A página chama o Worker leitor e, quando o site bloqueia,
pede para colar a descrição. Ler LinkedIn de forma confiável continua sem
solução grátis medida — ver medições no fim.

## Por que a página sozinha não lê LinkedIn

- CORS: o navegador só deixa a página ler respostas de outros sites se eles
  autorizarem; o LinkedIn não autoriza.
- Anti-bot: mesmo fora do navegador, o LinkedIn bloqueia leitura automática
  com frequência (login wall, captcha, limite por IP).
- Termos: o Acordo de Usuário do LinkedIn proíbe usar robôs/scripts para
  copiar dados do serviço, incluindo vagas. Qualquer via automática carrega
  esse risco; a leitura é da vaga pública que o próprio usuário colou, sem
  login e sem dados de terceiros, mas o risco de bloqueio continua real.
  Nunca prometer "lê sempre".

## Opções avaliadas (preços verificados em dez/2026)

### A. Cloudflare Worker próprio (recomendado para começar)

- Custo: plano grátis com 100 mil pedidos/dia e 10 ms de CPU por pedido
  (tempo esperando a resposta do site não conta). Pago a partir de US$ 5/mês.
  Fonte: https://socketjournal.com/cloudflare-workers-free-tier/
- Como seria: a página envia o link ao Worker; o Worker busca a página
  pública da vaga, extrai o texto principal e devolve só o texto. Chave de
  serviço de leitura (se houver) fica guardada no Worker, nunca no site.
- Limite honesto: buscar LinkedIn direto de IP de datacenter é bloqueado
  muitas vezes. Serve bem para sites de empresas e portais abertos; para
  LinkedIn, provavelmente precisa combinar com a opção B.
- Privacidade: só o link da vaga sai do aparelho. O currículo continua local.

### B. Serviço de leitura (Firecrawl ou Jina Reader) atrás do Worker

- Firecrawl: grátis 1.000 créditos/mês sem cartão (1 crédito por página);
  Hobby US$ 19/mês (5.000). É o mesmo tipo de serviço que o ParakeetAI usa.
  Fonte: https://startupscredits.com/pricing/firecrawl/
- Jina Reader: grátis sem chave até 20 pedidos/minuto; chave grátis com
  10 milhões de tokens só para uso não comercial; uso comercial a partir de
  US$ 50 por 1 bilhão de tokens.
  Fonte: https://parallel.ai/articles/jina-reader-alternatives
- A chave fica no Worker (opção A) como segredo. Nunca no site público:
  quem visse o código roubava a chave e gastava o saldo.
- Privacidade: o link da vaga é enviado a esse serviço. O currículo, não.
- Por testar: nenhum dos dois foi testado com link real de vaga do LinkedIn
  nesta rodada (sem conta/chave e sem usar credenciais de ninguém). Antes de
  prometer, testar com 5–10 links reais e medir quantos leem de verdade.

### C. VM/n8n própria como leitor

- Custo: zero a mais (VM já existe), mas a VM fica exposta como serviço
  público, precisa de proteção contra abuso (limite por IP, só aceitar
  pedidos do nosso site) e manutenção. IP de VM também é bloqueado pelo
  LinkedIn com frequência. Não recomendado como primeira via.

## Decisão necessária do dono do produto

1. Criar conta grátis no Cloudflare (se ainda não tiver) e autorizar publicar
   o Worker leitor — ou dizer que prefere outra via.
2. Criar conta grátis no Firecrawl (1.000 páginas/mês) e guardar a chave como
   segredo no Worker — a chave nunca passa pelo chat nem pelo repositório.
3. Aceitar o texto honesto na interface: "tentamos ler o link; se o site
   bloquear, cole a descrição" — mesmo com servidor, LinkedIn pode bloquear.

Com isso, a implementação é pequena: um Worker de ~100 linhas (validar URL,
limite de tamanho/tempo, extrair texto, responder JSON), a página passa a
chamar o Worker antes do fallback de colar, e medimos a taxa real de leitura
antes de anunciar qualquer coisa.

---

## Estado real — construído em 29/12/2026 (autorização do dono)

O dono autorizou "Worker + Firecrawl grátis". Foi construído e publicado:

- **Worker novo** `curriculo-afiado-leitor` na conta Cloudflare do dono
  (mannofama), sem alterar nenhum Worker existente:
  https://curriculo-afiado-leitor.mannofama.workers.dev
  Código em `worker/leitor.js` (~220 linhas, sem dependências).
- Recebe POST JSON `{url}`; só aceita pedidos com origem
  `https://mannotec.github.io` (preflight tratado); valida URL pública
  http/https e bloqueia SSRF (localhost, IPs privados/reservados, metadata,
  redirects para esses destinos); limite de tempo/tamanho; limite simples
  de 20 pedidos/minuto por IP em memória do isolate (melhor esforço:
  reinicia quando o isolate recicla, não é partilhado entre regiões).
- Via 1: Firecrawl `POST https://api.firecrawl.dev/v2/scrape`. Se o segredo
  `FIRECRAWL_API_KEY` existir no Worker, usa-o; se não, chama sem chave
  (tier keyless, limite diário por IP). Via 2: busca direta com extração
  simples de texto. Devolve `{ok, title, text, source}` ou erro honesto
  em pt-BR. Só o link sai do aparelho; o currículo nunca vai ao Worker.
- A página (branch do PR) chama o Worker antes do fallback de colar a
  descrição. Merge/publicação do site continua a precisar de aprovação.

### Como a chave entra depois (sem passar por chat nem repo)

1. Criar conta grátis no Firecrawl (1.000 créditos/mês, sem cartão) pelo
   navegador, com o dono presente.
2. No painel Cloudflare → Workers → `curriculo-afiado-leitor` → Settings →
   Variables and Secrets → adicionar segredo `FIRECRAWL_API_KEY` com a chave.
3. Testar de novo os links e registar aqui a taxa de leitura com chave.

### Medido ao vivo em 29/12/2026 (sem chave, keyless)

| Caso | Resultado |
|---|---|
| example.com | leu via Firecrawl, ~0,7 s |
| 127.0.0.1, 169.254.169.254, localhost, URL inválida | recusados (400) |
| Origem CORS errada / sem origem | recusado (403) |
| Vaga Workable (RIA helpdesk) | leu via Firecrawl, 3.410 caracteres, ~8,1 s |
| Vaga Lever (CI&T suporte) | leu via Firecrawl, 3.920 caracteres, ~2,0 s |
| Vaga Workable (European Dynamics) | leu via Firecrawl, 3.558 caracteres, ~2,2 s |
| LinkedIn `jobs/search` público | bloqueado (502 honesto) |
| LinkedIn `jobs/view` × 3 vagas reais | bloqueadas na maioria das tentativas (502 honesto, 3–6 s); 2 leituras com sucesso em testes do fluxo integrado (~10–11 mil caracteres) — **intermitente, não confiável** |
| LinkedIn página de empresa | leu via Firecrawl (dado enriquecido, não é vaga) |

Achado importante: chamando a API do Firecrawl diretamente para uma vaga do
LinkedIn, a resposta foi 403 dizendo que **não suportam esse site**
(conversa enterprise/sales). Ou seja: com a chave grátis, o LinkedIn
provavelmente continua a não ler pelo Firecrawl; a busca direta também é
bloqueada. Não prometer leitura de LinkedIn. Para LinkedIn, colar a
descrição continua a ser o caminho garantido.

Outro limite medido: o tier keyless do Firecrawl bateu no limite por IP
depois de poucas chamadas seguidas do mesmo endereço. Com a chave da conta
grátis (1.000 páginas/mês), esse teto sobe e fica previsível.

### Custos e onde deixa de ser grátis

- Worker: grátis até 100 mil pedidos/dia; acima disso, plano pago.
- Firecrawl: grátis 1.000 páginas/mês com conta; acima, Hobby US$ 19/mês.
  Sem chave (keyless), limite diário por IP bem menor e não garantido.

### Falta testar

- Com a chave Firecrawl no segredo: repetir vagas Workable/Lever/LinkedIn
  e medir de novo (esperado: LinkedIn continua bloqueado pelo 403 acima).
- Links reais de vaga que o dono usa no dia a dia (5–10), incluindo
  portais PT/ES (IEFP, vagas.pt, InfoJobs, SEXPE) — taxa real por portal.
- Fluxo na página publicada (origem mannotec.github.io) no iPhone dele;
  na prévia local a origem não é a permitida e o leitor recusa — esperado.
