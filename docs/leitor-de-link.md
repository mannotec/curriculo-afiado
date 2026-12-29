# Leitor de link da vaga — plano da peça de servidor

Estado em 29/12/2026: **planejado, não construído.** A página atual tenta ler o
link pelo navegador do usuário e, quando o site bloqueia, pede para colar a
descrição. Ler LinkedIn de forma confiável exige servidor, como fazem os
concorrentes (o ParakeetAI usa serviços externos pagos de leitura: Enrich
Layer para perfil e Firecrawl para a vaga).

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
