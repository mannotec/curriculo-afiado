// Currículo Afiado — leitor de link da vaga (Cloudflare Worker)
// Recebe POST {url} e devolve o texto principal da página pública da vaga.
// Só o link sai do aparelho do usuário; o currículo nunca passa por aqui.
// Sem dependências de terceiros. A chave do Firecrawl, quando existir,
// fica no segredo FIRECRAWL_API_KEY do Worker — nunca neste código.

const ORIGEM_PERMITIDA = "https://mannotec.github.io";
const MAX_TEXTO = 30000;          // caracteres devolvidos
const MAX_BYTES_DIRETO = 1500000; // teto de leitura no fetch direto
const TIMEOUT_FIRECRAWL_MS = 20000;
const TIMEOUT_DIRETO_MS = 10000;

// Limite simples por IP, em memória do isolate (melhor esforço:
// reinicia quando o isolate recicla e não é partilhado entre regiões).
const LIMITE_POR_MINUTO = 20;
const contagem = new Map();
function passouDoLimite(ip) {
  const agora = Date.now();
  const janela = Math.floor(agora / 60000);
  const chave = ip + ":" + janela;
  const n = (contagem.get(chave) || 0) + 1;
  contagem.set(chave, n);
  if (contagem.size > 5000) contagem.clear();
  return n > LIMITE_POR_MINUTO;
}

function cabecalhosCors(origem) {
  return {
    "Access-Control-Allow-Origin": origem,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}
function json(corpo, status, origem) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...cabecalhosCors(origem) },
  });
}

// --- Proteção contra SSRF: só endereços públicos http/https ---
function ipv4Privado(host) {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;              // link-local / metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0) return true;                // 192.0.0.0/24 e 192.0.2.0/24
  if (a === 198 && (b === 18 || b === 19 || b === 51)) return true;
  if (a === 203 && b === 0) return true;                // TEST-NET-3
  if (a >= 224) return true;                            // multicast/reservado
  return false;
}
function hostBloqueado(hostBruto) {
  const host = hostBruto.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!host || host === "localhost" || host.endsWith(".localhost")) return true;
  if (host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".intranet")) return true;
  if (host === "metadata.google.internal" || host === "metadata" || host === "instance-data") return true;
  if (!host.includes(".") && !host.includes(":")) return true; // nome curto interno
  if (ipv4Privado(host)) return true;
  // IPv6: loopback, link-local, unique-local, mapeado
  if (host === "::1" || host === "::") return true;
  if (/^fe[89ab]/.test(host) || /^f[cd]/.test(host)) return true;
  if (host.startsWith("::ffff:")) return ipv4Privado(host.slice(7)) || true;
  // Formas numéricas alternativas de IP (decimal/hex/octal num só número)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) return true;
  return false;
}
function validarUrl(texto) {
  let url;
  try { url = new URL(texto); } catch { return null; }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (hostBloqueado(url.hostname)) return null;
  return url;
}

// --- Via 1: Firecrawl (com chave do segredo, ou keyless sem chave) ---
async function viaFirecrawl(url, env) {
  const headers = { "Content-Type": "application/json" };
  if (env && env.FIRECRAWL_API_KEY) headers["Authorization"] = "Bearer " + env.FIRECRAWL_API_KEY;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_FIRECRAWL_MS);
  try {
    const r = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers,
      signal: ctrl.signal,
      body: JSON.stringify({ url: url.href, formats: ["markdown"], onlyMainContent: true, timeout: 15000 }),
    });
    if (!r.ok) throw new Error("firecrawl http " + r.status);
    const dados = await r.json();
    const d = (dados && dados.data) || {};
    const texto = String(d.markdown || d.content || "").trim();
    if (texto.length < 200) throw new Error("firecrawl texto curto");
    const titulo = (d.metadata && (d.metadata.title || d.metadata.ogTitle)) || "";
    return { title: String(titulo).slice(0, 300), text: texto.slice(0, MAX_TEXTO), source: "firecrawl" };
  } finally {
    clearTimeout(timer);
  }
}

// --- Via 2: busca direta com extração simples de texto ---
function textoDeHtml(html) {
  const tituloMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const titulo = tituloMatch ? tituloMatch[1].replace(/\s+/g, " ").trim() : "";
  let corpo = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<(nav|footer|header)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  corpo = corpo
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
  return { title: titulo.slice(0, 300), text: corpo.slice(0, MAX_TEXTO) };
}

async function viaDireta(urlInicial) {
  let url = urlInicial;
  for (let salto = 0; salto <= 3; salto++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_DIRETO_MS);
    let r;
    try {
      r = await fetch(url.href, {
        redirect: "manual",
        signal: ctrl.signal,
        headers: {
          "Accept": "text/html,application/xhtml+xml",
          "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.7",
          "User-Agent": "Mozilla/5.0 (compatible; CurriculoAfiadoLeitor/1.0)",
        },
      });
    } finally {
      clearTimeout(timer);
    }
    if (r.status >= 300 && r.status < 400) {
      const destino = r.headers.get("location");
      if (!destino) throw new Error("redirect sem destino");
      const proxima = validarUrl(new URL(destino, url.href).href);
      if (!proxima) throw new Error("redirect bloqueado");
      url = proxima;
      continue;
    }
    if (!r.ok) throw new Error("direto http " + r.status);
    const tipo = r.headers.get("content-type") || "";
    if (!/text\/html|text\/plain|application\/xhtml/.test(tipo)) throw new Error("tipo não suportado");
    // Lê com teto de tamanho, sem baixar a página inteira se for gigante.
    const leitor = r.body.getReader();
    const pedacos = [];
    let total = 0;
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES_DIRETO) { await leitor.cancel(); break; }
      pedacos.push(value);
    }
    const html = new TextDecoder("utf-8", { fatal: false }).decode(
      pedacos.reduce((acc, p) => { const n = new Uint8Array(acc.length + p.length); n.set(acc); n.set(p, acc.length); return n; }, new Uint8Array(0))
    );
    const { title, text } = textoDeHtml(html);
    if (text.length < 200) throw new Error("direto texto curto");
    return { title, text, source: "direct" };
  }
  throw new Error("redirects demais");
}

export default {
  async fetch(request, env) {
    const origem = request.headers.get("Origin") || "";
    if (origem !== ORIGEM_PERMITIDA) {
      return json({ ok: false, error: "Origem não permitida." }, 403, ORIGEM_PERMITIDA);
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cabecalhosCors(origem) });
    }
    if (request.method !== "POST") {
      return json({ ok: false, error: "Use POST com o link da vaga." }, 405, origem);
    }
    const ip = request.headers.get("CF-Connecting-IP") || "sem-ip";
    if (passouDoLimite(ip)) {
      return json({ ok: false, error: "Muitas leituras seguidas. Espere um minuto ou cole a descrição da vaga." }, 429, origem);
    }
    let corpo;
    try { corpo = await request.json(); } catch {
      return json({ ok: false, error: "Pedido inválido. Cole a descrição da vaga." }, 400, origem);
    }
    const url = validarUrl(String((corpo && corpo.url) || "").trim());
    if (!url) {
      return json({ ok: false, error: "Esse link não é um endereço público válido. Confira o link ou cole a descrição da vaga." }, 400, origem);
    }
    try {
      const resultado = await viaFirecrawl(url, env);
      return json({ ok: true, ...resultado }, 200, origem);
    } catch (e1) {
      try {
        const resultado = await viaDireta(url);
        return json({ ok: true, ...resultado }, 200, origem);
      } catch (e2) {
        const ehLinkedIn = /(^|\.)linkedin\.com$/i.test(url.hostname);
        return json({
          ok: false,
          error: ehLinkedIn
            ? "O LinkedIn bloqueou a leitura automática deste link (é o comportamento normal dele). Abra a vaga, copie a descrição e cole na alternativa — o resto funciona igual."
            : "Não consegui ler esse link (o site bloqueou ou demorou demais). Cole a descrição da vaga na alternativa — o resto funciona igual.",
        }, 502, origem);
      }
    }
  },
};
