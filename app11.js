/* =====================================================================
   Módulo 11 – Texto integral pelo acervo "Leis do Brasil" (github.com/ctresb/leis)
   - Índice local (data/leis/*.json) com o caminho de cada norma no acervo;
   - Leitor do texto integral (Markdown baixado de raw.githubusercontent.com),
     com ficha (ementa, revogada, versão do texto, fonte oficial) e busca no texto;
   - Botão "📜 Texto integral" na ficha das normas e ferramenta própria;
   - Cartão no Guia com o passo a passo para usar o acervo no Claude Code.
   Acervo mantido por João Davi (ctresb), scripts sob licença MIT; os textos
   das normas não têm proteção autoral (Lei 9.610/1998, art. 8º, IV).
   ===================================================================== */
(function(){
const $ = s => document.querySelector(s);
const esc = s => (s==null?"":String(s)).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm = s => (s||"").toString().normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
const REPO = "ctresb/leis", RAW = "https://raw.githubusercontent.com/ctresb/leis/main/", GH = "https://github.com/ctresb/leis/blob/main/";
function toast(m){ const t = $("#toast"); if(!t) return; t.textContent = m; t.classList.add("on"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("on"), 2400); }

/* Tipos do acervo usados pelo Buscador */
const TIPOS = [
  ["cf",     "Constituição Federal de 1988"],
  ["emc",    "Emenda Constitucional (federal)"],
  ["lcp",    "Lei Complementar (federal)"],
  ["lei",    "Lei ordinária (federal)"],
  ["mpv",    "Medida Provisória"],
  ["del",    "Decreto-Lei"],
  ["dec",    "Decreto (federal)"],
  ["rr-ce",  "Constituição do Estado de Roraima"],
  ["rr-emc", "Emenda à Constituição de Roraima"],
  ["rr-lcp", "Lei Complementar de Roraima"],
  ["rr-lei", "Lei ordinária de Roraima"],
  ["cfz-cv", "Convênio ICMS (CONFAZ – acervo parcial)"],
  ["cfz-atos","Ato COTEPE/ICMS (2018 em diante)"]
];
const TNOME = Object.fromEntries(TIPOS);
const SEM_NUMERO = new Set(["cf","rr-ce"]);

/* ---------- índice ---------- */
const cache = {};
function indice(k){
  if(!cache[k]) cache[k] = fetch(`data/leis/${k}.json`).then(r => { if(!r.ok) throw new Error("índice"); return r.json(); });
  return cache[k];
}
const numLimpo = s => String(s||"").replace(/[^\d]/g,"").replace(/^0+(?=\d)/,"");
/* Casa o número no nome do arquivo conforme o padrão de cada pasta */
function casa(k, stem, n){
  if(k === "cfz-atos") return new RegExp(`-n-0*${n}-de-`).test(stem);
  const sn = stem.replace(/\./g,"");
  return new RegExp(`^0*${n}(?:-|[a-z]-|$)`, "i").test(sn);
}
async function procurar(k, numero, ano){
  if(k === "cf") return [{ k, path:"constituicao.md", nome:"Constituição Federal de 1988", ano:"1988" }];
  const ix = await indice(k), n = numLimpo(numero), out = [];
  const anos = ano ? [String(ano)] : Object.keys(ix.anos);
  for(const a of anos){
    for(const s of (ix.anos[a] || [])){
      if(SEM_NUMERO.has(k) || (n && casa(k, s, n))) out.push({ k, ano:a, stem:ix.pref + s, path:`${ix.pasta}/${a}/${ix.pref}${s}.md` });
    }
  }
  // fora do índice (norma nova): lista a pasta do ano pela API do GitHub, quando o navegador permitir
  if(!out.length && ano && n && !SEM_NUMERO.has(k)){
    try{
      const r = await fetch(`https://api.github.com/repos/${REPO}/contents/${ix.pasta}/${ano}`);
      if(r.ok){ (await r.json()).forEach(f => { const st = (f.name||"").replace(/\.md$/,""); if(f.name.endsWith(".md") && st.startsWith(ix.pref) && casa(k, st.slice(ix.pref.length), n)) out.push({ k, ano:String(ano), stem:st, path:f.path }); }); }
    }catch(e){}
  }
  return out;
}
function rotulo(c){
  const s = c.stem || "", T = TNOME[c.k] || c.k; let m;
  if(c.nome) return c.nome;
  if(c.k === "cfz-atos" && (m = s.match(/-n-(\d+)-de-(.+?)-de-(\d{4})-/))) return `Ato COTEPE/ICMS nº ${m[1]}, de ${m[2].replace(/-de-/g," de ").replace(/-/g," ")} de ${m[3]}`;
  if(c.k === "cfz-cv" && (m = s.match(/(\d+)-(\d{4})$/))) return `Convênio ICMS nº ${m[1]}/${m[2]}`;
  if(/^rr-/.test(c.k) && (m = s.match(/-([\dA-Za-z.]+)-(\d{4})-id\d+$/))) return `${T} nº ${m[1]}/${m[2]}`;
  if((m = s.match(/^[a-z]+-(.+?)-(\d{4})-(\d{2})-(\d{2})$/))) return `${T} nº ${m[1].replace(/-/g," ")}, de ${m[4]}/${m[3]}/${m[2]}`;
  return `${T} – ${s.replace(/-/g," ")}`;
}

/* ---------- mapeia as normas do Buscador ---------- */
function consultaDe(n){
  if(!n) return null;
  const t = n.tipo, e = n.esfera, num = n.numero, ano = n.ano;
  if(e === "Federal"){
    if(t === "Constituição") return { k:"cf" };
    const m = { "Lei Complementar":"lcp", "Lei":"lei", "Decreto-Lei":"del", "Emenda Constitucional":"emc", "Medida Provisória":"mpv", "Decreto":"dec" }[t];
    return m && numLimpo(num) ? { k:m, numero:num, ano } : null;
  }
  if(e === "Roraima"){
    if(/complementar/i.test(t) || /^LC/i.test(n.sigla||"")) return numLimpo(num) ? { k:"rr-lcp", numero:num, ano } : null;
    if(/^Lei/i.test(t)) return numLimpo(num) ? { k:"rr-lei", numero:num, ano } : null;
    return null;
  }
  if(e === "CONFAZ" && t === "Convênio ICMS" && (ano === 2021 || ano === 2026)) return { k:"cfz-cv", numero:num, ano };
  return null;
}

/* ---------- leitor ---------- */
document.head.insertAdjacentHTML("beforeend", `<style>
#lbModal{position:fixed;inset:0;background:rgba(10,18,32,.55);z-index:80;display:flex;align-items:flex-start;justify-content:center;padding:4vh 12px;overflow:auto}
#lbModal[hidden]{display:none!important}
#lbModal .box{background:var(--panel);color:var(--ink);border-radius:12px;max-width:900px;width:100%;box-shadow:0 18px 50px rgba(0,0,0,.35);display:flex;flex-direction:column;max-height:92vh}
#lbModal header{padding:16px 18px 10px;border-bottom:1px solid var(--line)}
#lbModal h3{margin:0 0 4px;font:600 18px "Source Serif 4",serif;color:var(--navy)}
#lbModal .lbMeta{font-size:13px;color:var(--ink2);line-height:1.5}
#lbModal .lbMeta b{color:var(--ink)}
#lbModal .lbBar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:10px}
#lbModal .lbBar input{flex:1;min-width:180px;border:1px solid var(--line2);border-radius:8px;padding:8px 10px;font:inherit;font-size:15px;background:var(--bg);color:var(--ink)}
#lbModal .lbBar .btn{font-size:12.5px;padding:6px 10px;text-decoration:none}
#lbTxt{padding:14px 18px 18px;overflow:auto;font-size:14.5px;line-height:1.6}
#lbTxt p{margin:0 0 .7em}#lbTxt h4{font:600 16px "Source Serif 4",serif;margin:1em 0 .4em;color:var(--navy)}
#lbTxt blockquote{margin:0 0 .8em;padding:6px 10px;border-left:3px solid var(--gold);background:var(--gold-bg);font-size:13px}
#lbTxt mark{background:#ffe066;color:#111;border-radius:2px}#lbTxt mark.cur{background:#ff9f1c}
.lbAviso{font-size:12.5px;padding:6px 10px;border-radius:6px;background:var(--warn-bg);color:var(--warn);margin-top:8px}
.lbRev{background:var(--bad-bg);color:var(--bad)}
.lbList{list-style:none;margin:8px 0 0;padding:0}.lbList li{padding:6px 0;border-bottom:1px solid var(--line);display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;font-size:13.5px}
</style>`);
document.body.insertAdjacentHTML("beforeend", `<div id="lbModal" hidden role="dialog" aria-modal="true" aria-labelledby="lbTit"><div class="box">
  <header><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><h3 id="lbTit">Texto integral</h3><button class="btn" id="lbFechar" aria-label="Fechar">✕</button></div>
  <div class="lbMeta" id="lbMeta"></div>
  <div class="lbBar" id="lbBar"></div></header>
  <div id="lbTxt"></div></div></div>`);
const M = $("#lbModal");
$("#lbFechar").onclick = fechar;
M.addEventListener("click", e => { if(e.target === M) fechar(); });
document.addEventListener("keydown", e => { if(e.key === "Escape" && !M.hidden) fechar(); });
function fechar(){ M.hidden = true; document.body.style.overflow = ""; }

function frontMatter(md){
  const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/); const f = {};
  if(!m) return { f, corpo: md };
  m[1].split(/\r?\n/).forEach(l => { const i = l.indexOf(":"); if(i > 0){ let v = l.slice(i+1).trim(); if(/^".*"$/.test(v)) v = v.slice(1,-1).replace(/\\"/g,'"'); f[l.slice(0,i).trim()] = v; } });
  return { f, corpo: md.slice(m[0].length) };
}
/* Converte o Markdown (ou o HTML nativo do CONFAZ) em parágrafos de texto seguro */
function paragrafos(corpo){
  if(/<(p|div|table)\b/i.test(corpo)){
    const doc = new DOMParser().parseFromString(corpo, "text/html");
    const out = []; doc.querySelectorAll("p,h1,h2,h3,h4,li,tr").forEach(el => { const t = el.textContent.replace(/\s+/g," ").trim(); if(t) out.push(t); });
    return out.map(t => ({ t }));
  }
  return corpo.split(/\n{2,}/).map(b => b.trim()).filter(Boolean).map(b => {
    if(/^#{1,6}\s/.test(b)) return { h:true, t:b.replace(/^#{1,6}\s+/,"") };
    if(/^>/.test(b)) return { q:true, t:b.replace(/^>\s?/gm,"") };
    return { t:b };
  });
}
function inline(t){ return esc(t).replace(/\*\*(.+?)\*\*/g,"<b>$1</b>").replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g,"$1<i>$2</i>").replace(/\n/g,"<br>"); }
let PARS = [], TEXTO = "", ATUAL = null;
function renderTexto(q){
  const box = $("#lbTxt"), termo = norm(q||"").trim();
  let html = PARS.map(p => p.h ? `<h4>${inline(p.t)}</h4>` : p.q ? `<blockquote>${inline(p.t)}</blockquote>` : `<p>${inline(p.t)}</p>`).join("");
  box.innerHTML = html;
  const cnt = $("#lbCnt"); if(cnt) cnt.textContent = "";
  if(termo.length < 2) return;
  // destaca as ocorrências (sem acento e sem diferenciar maiúsculas)
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT); const nos = []; let n; while((n = walker.nextNode())) nos.push(n);
  let total = 0;
  nos.forEach(no => {
    const t = no.nodeValue, tn = norm(t); let i = tn.indexOf(termo); if(i < 0) return;
    const frag = document.createDocumentFragment(); let pos = 0;
    while(i >= 0){ frag.append(t.slice(pos, i)); const mk = document.createElement("mark"); mk.textContent = t.slice(i, i + termo.length); frag.append(mk); total++; pos = i + termo.length; i = tn.indexOf(termo, pos); }
    frag.append(t.slice(pos)); no.replaceWith(frag);
  });
  if(cnt) cnt.textContent = total ? `${total} ocorrência(s)` : "nada encontrado";
  const marks = box.querySelectorAll("mark"); if(marks.length){ marks[0].classList.add("cur"); marks[0].scrollIntoView({ block:"center" }); }
  box._i = 0;
}
function proxima(){ const ms = $("#lbTxt").querySelectorAll("mark"); if(!ms.length) return; const b = $("#lbTxt"); ms[b._i||0].classList.remove("cur"); b._i = ((b._i||0) + 1) % ms.length; ms[b._i].classList.add("cur"); ms[b._i].scrollIntoView({ block:"center" }); }

async function abrir(c, titulo){
  ATUAL = c; M.hidden = false; document.body.style.overflow = "hidden";
  $("#lbTit").textContent = titulo || rotulo(c);
  $("#lbMeta").innerHTML = `Acervo <a href="https://github.com/${REPO}" target="_blank" rel="noopener">Leis do Brasil (github.com/${REPO})</a> · <code>${esc(c.path)}</code>`;
  $("#lbBar").innerHTML = `<a class="btn" href="${GH + c.path}" target="_blank" rel="noopener">Abrir no GitHub ↗</a>`;
  $("#lbTxt").innerHTML = `<p class="note">Baixando o texto integral…</p>`;
  let md;
  try{ const r = await fetch(RAW + c.path); if(!r.ok) throw new Error("HTTP " + r.status); md = await r.text(); }
  catch(e){
    $("#lbTxt").innerHTML = `<p>Este navegador não deixou baixar o texto do GitHub aqui dentro (na versão do Buscador publicada no Claude, o acesso a outros sites é bloqueado; no app instalado pelo Vercel funciona).</p>
      <p><a class="btn primary" href="${GH + c.path}" target="_blank" rel="noopener">Ler no GitHub ↗</a> <a class="btn" href="${RAW + c.path}" target="_blank" rel="noopener">Texto puro ↗</a></p>`;
    return;
  }
  const { f, corpo } = frontMatter(md);
  if(f.titulo) $("#lbTit").textContent = f.titulo;
  const rev = f.revogada === "true", meta = [];
  if(f.ementa) meta.push(`<div style="margin:2px 0 6px"><b>Ementa:</b> ${esc(f.ementa)}</div>`);
  meta.push([f.data ? `<b>Data:</b> ${esc(f.data.split("-").reverse().join("/"))}` : "", f.versao_texto ? `<b>Versão do texto:</b> ${esc(f.versao_texto)}` : "",
    f.revogada === "true" ? `<span class="simB x lbRev" style="padding:1px 6px;border-radius:4px">REVOGADA</span>` : f.revogada === "false" ? `<b>Revogada:</b> não` : "",
    f.baixado_em ? `<b>Captura:</b> ${esc(String(f.baixado_em).split("-").reverse().join("/"))}` : ""].filter(Boolean).join(" · "));
  if(f.publicacao_fonte) meta.push(`<div>${esc(f.publicacao_fonte)}</div>`);
  const fonte = /^https?:\/\//.test(f.fonte||"") ? f.fonte : null, arq = /^https?:\/\//.test(f.arquivo||"") ? f.arquivo : null;
  meta.push(`<div class="lbAviso">Texto convertido automaticamente${/OCR/i.test(corpo.slice(0,600)) ? " por OCR" : ""}: não substitui a publicação oficial. Confira a fonte antes de citar.${corpo.length < 4000 ? " <b>Atenção:</b> o arquivo é curto e pode trazer só parte da norma (por exemplo, partes vetadas promulgadas)." : ""}</div>`);
  $("#lbMeta").innerHTML = meta.join("") + `<div style="margin-top:4px;font-size:12px">Acervo <a href="https://github.com/${REPO}" target="_blank" rel="noopener">github.com/${REPO}</a> · <code>${esc(c.path)}</code></div>`;
  $("#lbBar").innerHTML = `<input id="lbQ" type="search" placeholder="Procurar no texto (ex.: art. 12, crédito, alíquota)…" aria-label="Procurar no texto"><button class="btn" id="lbNext" title="Próxima ocorrência">↓ Próxima</button><span class="note" id="lbCnt" style="margin:0"></span>
    ${fonte ? `<a class="btn primary" href="${esc(fonte)}" target="_blank" rel="noopener">Fonte oficial ↗</a>` : ""}${arq ? `<a class="btn" href="${esc(arq)}" target="_blank" rel="noopener">PDF original ↗</a>` : ""}
    <a class="btn" href="${GH + c.path}" target="_blank" rel="noopener">GitHub ↗</a><button class="btn" id="lbCopy">Copiar texto</button>`;
  PARS = paragrafos(corpo.replace(/^#\s.*\n/,"")); TEXTO = PARS.map(p => p.t).join("\n\n");
  renderTexto("");
  $("#lbQ").addEventListener("input", e => { clearTimeout(window.__lbq); window.__lbq = setTimeout(() => renderTexto(e.target.value), 200); });
  $("#lbQ").addEventListener("keydown", e => { if(e.key === "Enter"){ e.preventDefault(); proxima(); } });
  $("#lbNext").onclick = proxima;
  $("#lbCopy").onclick = () => { try{ navigator.clipboard.writeText(`${f.titulo||""}\n\n${TEXTO}\n\nFonte: ${fonte||GH + c.path}`).then(() => toast("Texto copiado"), () => toast("Não foi possível copiar")); }catch(e){ toast("Não foi possível copiar"); } };
}

/* Abre a norma: um resultado vai direto; vários viram lista; nenhum mostra o caminho para conferir */
async function abrirConsulta(q, titulo, alvo){
  let lista;
  try{ lista = await procurar(q.k, q.numero, q.ano); }catch(e){ toast("Índice do acervo indisponível"); return; }
  if(lista.length === 1 && !alvo){ abrir(lista[0], titulo); return lista; }
  if(alvo) return lista;
  M.hidden = false; document.body.style.overflow = "hidden";
  $("#lbTit").textContent = titulo || "Acervo Leis do Brasil";
  $("#lbBar").innerHTML = ""; $("#lbMeta").innerHTML = lista.length ? `${lista.length} arquivo(s) encontrado(s) no acervo.` : "";
  $("#lbTxt").innerHTML = lista.length ? `<ul class="lbList">${lista.map((c,i) => `<li><span>${esc(rotulo(c))}</span><button class="btn" data-i="${i}">Abrir</button></li>`).join("")}</ul>`
    : `<p>Não achei esta norma no índice do acervo.</p><p><a class="btn" href="https://github.com/${REPO}" target="_blank" rel="noopener">Procurar no GitHub ↗</a></p>`;
  $("#lbTxt").querySelectorAll("button[data-i]").forEach(b => b.onclick = () => abrir(lista[+b.dataset.i], titulo));
  return lista;
}
window.__leisBR = { abrirConsulta, consultaDe, procurar };

/* ---------- botão na ficha ---------- */
const _sel = window.select;
if(typeof _sel === "function"){
  window.select = function(id, silent){
    _sel(id, silent);
    const n = (window.BYID || {})[id] || (typeof BYID !== "undefined" ? BYID[id] : null);
    const q = consultaDe(n), acts = document.querySelector("#dcard .dhead .actions");
    if(q && acts && !acts.querySelector("#btnLeisBR")){
      acts.insertAdjacentHTML("beforeend", `<button class="btn" id="btnLeisBR" title="Texto integral pelo acervo Leis do Brasil (github.com/ctresb/leis)">📜 Texto integral</button>`);
      acts.querySelector("#btnLeisBR").onclick = () => abrirConsulta(q, `${n.sigla||n.tipo} ${n.numero||""}${n.ano?"/"+n.ano:""}`.trim());
    }
  };
  try{ if(typeof state !== "undefined" && state.sel) window.select(state.sel, true); }catch(e){}
}

/* ---------- ferramenta ---------- */
function montarTool(){
  const tools = document.querySelector("#view-ferramentas .tools"); if(!tools || $("#lbTool")) return;
  const ref = $("#rtcTool");
  const html = `<div class="card tool" id="lbTool" style="grid-column:1/-1">
    <h3 style="margin-top:0">📜 Texto integral de leis – acervo “Leis do Brasil”</h3>
    <p class="sub" style="margin:2px 0 10px">Mais de um milhão de normas em texto, convertidas de fontes oficiais pelo projeto aberto <a href="https://github.com/${REPO}" target="_blank" rel="noopener">github.com/${REPO}</a>. Escolha o tipo, informe número e ano e leia o texto com busca por palavra.</p>
    <div class="frm" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr) minmax(0,1fr) auto;align-items:end">
      <label>Tipo<select id="lb_t">${TIPOS.map(t => `<option value="${t[0]}" ${t[0]==="lcp"?"selected":""}>${esc(t[1])}</option>`).join("")}</select></label>
      <label>Número<input id="lb_n" inputmode="numeric" placeholder="214"></label>
      <label>Ano<input id="lb_a" inputmode="numeric" placeholder="2025"></label>
      <button class="btn primary" id="lb_go">Buscar</button>
    </div>
    <div id="lb_res" style="margin-top:8px"></div>
    <p class="note" id="lb_meta" style="margin:8px 0 0"></p>
  </div>`;
  if(ref) ref.insertAdjacentHTML("afterend", html); else tools.insertAdjacentHTML("afterbegin", html);
  const upd = () => { const sn = SEM_NUMERO.has($("#lb_t").value); $("#lb_n").disabled = sn; $("#lb_a").disabled = sn; };
  $("#lb_t").onchange = upd; upd();
  const go = async () => {
    const k = $("#lb_t").value, n = $("#lb_n").value.trim(), a = $("#lb_a").value.trim(), R = $("#lb_res");
    if(!SEM_NUMERO.has(k) && !numLimpo(n)){ R.innerHTML = `<p class="bad" style="margin:0">Informe o número.</p>`; return; }
    if(k === "dec" && !/^\d{4}$/.test(a)){ R.innerHTML = `<p class="bad" style="margin:0">Para decretos, informe também o ano (são mais de 100 mil).</p>`; return; }
    R.innerHTML = `<p class="note" style="margin:0">Procurando…</p>`;
    let lista; try{ lista = await procurar(k, n, /^\d{4}$/.test(a) ? a : ""); }catch(e){ R.innerHTML = `<p class="bad" style="margin:0">Não foi possível carregar o índice do acervo.</p>`; return; }
    if(!lista.length){ R.innerHTML = `<p style="margin:0">Nada encontrado no acervo para ${esc(TNOME[k])} ${esc(n)}${a?"/"+esc(a):""}. <a href="https://github.com/${REPO}" target="_blank" rel="noopener">Procurar no GitHub ↗</a></p>`; return; }
    if(lista.length > 40) lista = lista.slice(0, 40);
    R.innerHTML = `<ul class="lbList">${lista.map((c,i) => `<li><span>${esc(rotulo(c))}</span><span><button class="btn primary" data-i="${i}">Ler texto</button> <a class="btn" href="${GH + c.path}" target="_blank" rel="noopener">GitHub ↗</a></span></li>`).join("")}</ul>`;
    R.querySelectorAll("button[data-i]").forEach(b => b.onclick = () => abrir(lista[+b.dataset.i]));
  };
  $("#lb_go").onclick = go;
  ["lb_n","lb_a"].forEach(i => $("#"+i).addEventListener("keydown", e => { if(e.key === "Enter"){ e.preventDefault(); go(); } }));
  fetch("data/leis/meta.json").then(r => r.json()).then(m => {
    const tot = Object.values(m.arquivos||{}).reduce((a,b) => a+b, 0);
    $("#lb_meta").textContent = `Índice local: ${tot.toLocaleString("pt-BR")} normas (federais, Roraima e CONFAZ), versão do acervo de ${String(m.data||"").split("-").reverse().join("/")}. Textos convertidos automaticamente (às vezes por OCR): confira sempre a fonte oficial antes de citar.`;
  }).catch(() => {});
}
const vf = document.getElementById("view-ferramentas");
if(vf){ new MutationObserver(() => { if(document.querySelector("#view-ferramentas .tools")) montarTool(); }).observe(vf, { childList:true, subtree:true }); montarTool(); }

/* ---------- guia: passo a passo do acervo no Claude Code ---------- */
function montarGuia(){
  const g = $("#gbox"); if(!g || $("#lbGuia")) return;
  const pre = t => `<pre style="background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:8px 10px;font-size:12.5px;overflow-x:auto;white-space:pre">${esc(t)}</pre>`;
  g.insertAdjacentHTML("afterbegin", `<div class="card gcard" id="lbGuia" data-g="leis do brasil ctresb acervo claude code git sparse checkout texto integral claude.md passo a passo"><h3>Leis do Brasil no Claude Code – passo a passo</h3>
  <p style="margin-top:0">O projeto <a href="https://github.com/${REPO}" target="_blank" rel="noopener">github.com/${REPO}</a> reúne mais de 1,2 milhão de normas em Markdown (Constituição e emendas, leis federais desde 1822, leis das 27 UFs, normas de órgãos como Receita Federal e CONFAZ, súmulas do STF e do STJ). Cada arquivo traz um cabeçalho com título, ementa, situação e o link da fonte oficial. No Buscador, o botão <b>📜 Texto integral</b> e a ferramenta do mesmo nome leem esse acervo. Para fazer o Claude Code responder citando o texto da lei no seu computador:</p>
  <ol style="padding-left:20px">
   <li><b>Pré-requisitos:</b> Claude Code instalado e logado, e Git instalado (confira com <code>git --version</code>). O acervo completo tem cerca de 8,5 GB; baixe só as pastas que vai usar.</li>
   <li><b>Baixar só a estrutura</b> (leva segundos) e escolher as pastas do auditor:${pre(`git clone --filter=blob:none --sparse --depth 1 https://github.com/ctresb/leis.git
cd leis
git sparse-checkout set federal/leis-complementares federal/leis-ordinarias \\
  reguladores/confaz reguladores/rfb estaduais/RR`)}</li>
   <li><b>Acrescentar pastas quando precisar:</b>${pre(`git sparse-checkout add federal/decretos              # decretos federais (grande)
git sparse-checkout add jurisprudencia/stf jurisprudencia/stj
git sparse-checkout add estaduais/AM estaduais/AP    # outras UFs: troque a sigla`)}</li>
   <li><b>Ensinar o Claude a pesquisar:</b> crie o arquivo <code>CLAUDE.md</code> dentro da pasta <code>leis</code>; o Claude Code o lê sempre que é aberto ali. Sugestão para o trabalho fiscal:${pre(`# CLAUDE.md
Esta pasta é um acervo de normas brasileiras em Markdown.
Ao responder perguntas tributárias:
1. Pesquise com grep nas linhas "ementa:" e no texto (ex.: grep -ril "substituição tributária").
2. Abra só os arquivos relevantes; não leia pastas inteiras.
3. Cite norma, artigo e o link do campo "fonte:".
4. Avise se o cabeçalho trouxer "revogada: true" ou se o texto for OCR.
5. Para ICMS de Roraima, confira também estaduais/RR e reguladores/confaz.`)}</li>
   <li><b>Perguntar em linguagem natural:</b> na pasta, rode <code>claude</code> e pergunte, por exemplo, “Qual o prazo de decadência do ICMS lançado de ofício?” ou “O que o Convênio ICMS 1/2026 dispõe?”. Ele localiza a norma, abre o arquivo e responde com base no texto.</li>
   <li><b>Conferir a ficha:</b> antes de usar a resposta, veja no cabeçalho do arquivo os campos <code>titulo</code>, <code>revogada</code>, <code>versao_texto</code> (compilada ou original) e <code>fonte</code>, e abra o link oficial quando for citar em auto de infração, parecer ou decisão.</li>
   <li><b>Manter atualizado:</b> dentro da pasta <code>leis</code>, rode <code>git pull</code> de tempos em tempos.</li>
  </ol>
  <p class="note" style="margin-bottom:0"><b>Cuidados:</b> os textos vêm de conversão automática e de OCR e não substituem o Diário Oficial; o Claude interpreta, mas a decisão é do auditor; o acervo é mantido por uma única pessoa (João Davi, ctresb), aceita apoio voluntário pelo README e tem os scripts sob licença MIT. Passo a passo baseado no guia “Todas as leis do Brasil no seu Claude” (@fernandobiagioni.ia).</p></div>`);
}
const vg = document.getElementById("view-guia");
if(vg){ new MutationObserver(() => { if($("#gbox") && !$("#lbGuia")) montarGuia(); }).observe(vg, { childList:true, subtree:true }); montarGuia(); }
})();
