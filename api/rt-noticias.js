/* Função do Vercel: notícias recentes sobre a Reforma Tributária.
   GET /api/rt-noticias?q=termo&p=1d|7d|30d|1y
   Lê o RSS do Google Notícias (com o Bing Notícias como alternativa) e devolve JSON. */
const PER = { "1d": "1d", "7d": "7d", "30d": "30d", "1y": "1y" };

function decode(s) {
  return String(s || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&amp;/g, "&")
    .replace(/<[^>]+>/g, "")
    .trim();
}
function tagv(xml, t) { const m = new RegExp("<" + t + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + t + ">", "i").exec(xml); return m ? decode(m[1]) : ""; }

function parse(xml) {
  const out = [];
  const re = /<item>([\s\S]*?)<\/item>/gi; let m;
  while ((m = re.exec(xml))) {
    const it = m[1];
    let titulo = tagv(it, "title"), fonte = tagv(it, "source") || tagv(it, "News:Source");
    if (fonte && titulo.endsWith(" - " + fonte)) titulo = titulo.slice(0, -(fonte.length + 3));
    const link = tagv(it, "link"), data = tagv(it, "pubDate");
    if (titulo && /^https?:\/\//.test(link)) out.push({ titulo, link, fonte, data: data ? new Date(data).toISOString() : "" });
  }
  return out;
}

async function get(url) {
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (BuscadorLegislacaoRR)" } });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.text();
}

module.exports = async (req, res) => {
  const q = String((req.query && req.query.q) || "reforma tributária").slice(0, 200);
  const p = PER[(req.query && req.query.p) || "7d"] || "7d";
  let itens = [], origem = "google";
  try {
    itens = parse(await get("https://news.google.com/rss/search?q=" + encodeURIComponent(q + " when:" + p) + "&hl=pt-BR&gl=BR&ceid=BR:pt-419"));
  } catch (e) { itens = []; }
  if (!itens.length) {
    origem = "bing";
    try { itens = parse(await get("https://www.bing.com/news/search?q=" + encodeURIComponent(q) + "&format=rss&setlang=pt-BR&cc=BR")); } catch (e) { itens = []; }
  }
  const vistos = new Set();
  itens = itens.filter(n => { const k = n.titulo.toLowerCase(); if (vistos.has(k)) return false; vistos.add(k); return true; })
    .sort((a, b) => (b.data || "").localeCompare(a.data || "")).slice(0, 40);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=3600");
  res.status(200).send(JSON.stringify({ q, periodo: p, origem, atualizado: new Date().toISOString(), itens }));
};

module.exports.parse = parse;
