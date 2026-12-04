/* =====================================================================
   Módulo 12 – Códigos consolidados de Roraima dentro do Buscador
   - Código Tributário do Estado (Lei nº 59/1993), pasta cte/
   - Regulamento do ICMS (Decreto nº 4.335-E/2001), pasta ricms/
   Cada um ganha uma aba, um botão na ficha da norma, links nos artigos
   citados nos dispositivos e atalhos na busca ("CTE art 32", "RICMS art 46").
   ===================================================================== */
(function(){
const $ = s => document.querySelector(s);
const esc = s => (s==null?"":String(s)).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fold = s => (s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();

const CODS = [
  { k:"cte", aba:"Código Tributário RR", nome:"Código Tributário de RR", norma:"lei59-1993-rr", btn:"📖 Ler o Código consolidado",
    titulo:"Código Tributário do Estado de Roraima",
    sub:"Lei nº 59/1993 consolidada até a Lei nº 2.192/2025, com redações anteriores, mapa por tributo e busca por artigo ou palavra. Consulta não oficial: em caso de dúvida, vale o DOE.",
    dados:"cte/cte.json",
    pede:/\b(cte|codigo tributario( estadual| do estado| de roraima| rr)?|lei (n[ºo.]*\s*)?0?59(\/1993|\/93)?)\b/,
    limpa:/\b(cte|codigo|tributario|estadual|do|estado|de|roraima|rr|lei|n[ºo.]*|0?59(\/1993|\/93)?)\b/g },
  { k:"ricms", aba:"RICMS-RR", nome:"RICMS-RR", norma:"ricms-rr", btn:"📖 Ler o RICMS consolidado",
    titulo:"Regulamento do ICMS de Roraima",
    sub:"Decreto nº 4.335-E/2001 consolidado até o Decreto nº 41.572-E/2026, com redações anteriores, mapa dos livros, benefícios do Anexo I e listas de produtos. Consulta não oficial: em caso de dúvida, vale o DOE.",
    dados:"ricms/ricms.json",
    pede:/\b(ricms(\s*[-/]?\s*rr)?|regulamento do icms|4\.?335(-e)?)\b/,
    limpa:/\b(ricms|rr|regulamento|do|icms|de|roraima|decreto|4\.?335(-e)?)\b/g }
];
const POR = Object.fromEntries(CODS.map(c => [c.k, c]));
const alvo = {}, ARTS = {};

document.head.insertAdjacentHTML("beforeend", `<style>
.codView .cteBar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin:0 0 10px}
.codView .cteBar h2{margin:0;font:600 20px "Source Serif 4",serif;color:var(--navy)}
.codView .cteBar .note{margin:2px 0 0}
.codView .cteBar .btn{text-decoration:none}
.codFrame{width:100%;height:calc(100vh - 170px);min-height:560px;border:1px solid var(--line);border-radius:10px;background:#fff;display:block}
@media(max-width:700px){.codFrame{height:calc(100vh - 150px)}}
.cteHits{margin:10px 0 0;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--panel);font-size:13.5px}
.cteHits+.cteHits{margin-top:6px}
.cteHits b{color:var(--navy)}.cteHits a{margin-right:10px;white-space:nowrap}
</style>`);

function montar(){
  const nav = document.querySelector("nav.tabs");
  let depois = $("#view-reforma") || $("#view-legislacao");
  CODS.forEach(c => {
    if(nav && !nav.querySelector(`[data-view="${c.k}"]`)){
      const ref = nav.querySelector('[data-view="tabelas"]');
      const html = `<a href="#${c.k}" data-view="${c.k}" class="tab">${esc(c.aba)}</a>`;
      if(ref) ref.insertAdjacentHTML("beforebegin", html); else nav.insertAdjacentHTML("beforeend", html);
    }
    if(!$("#view-" + c.k)){
      depois.insertAdjacentHTML("afterend", `<div id="view-${c.k}" class="view codView" hidden><div class="wrap" style="padding-top:16px;padding-bottom:16px">
        <div class="cteBar"><div><h2>${esc(c.titulo)}</h2><p class="note">${esc(c.sub)}</p></div>
          <span><a class="btn" id="full-${c.k}" href="${c.k}/index.html" target="_blank" rel="noopener">Abrir em tela cheia ↗</a></span></div>
        <iframe id="frame-${c.k}" class="codFrame" title="${esc(c.titulo)}" loading="lazy"></iframe></div></div>`);
    }
    depois = $("#view-" + c.k);
  });
}
function irPara(c, art){
  const f = $("#frame-" + c.k); if(!f) return;
  const url = `${c.k}/index.html` + (art ? "#" + art : "");
  $("#full-" + c.k).href = url;
  if(!f.src){ f.src = url; return; }
  try{
    const w = f.contentWindow;
    if(art){ if(w.location.hash === "#" + art) w.dispatchEvent(new HashChangeEvent("hashchange")); else w.location.hash = art; }
  }catch(e){ f.src = url; }
}
function onHash(){
  const k = location.hash.slice(1), c = POR[k];
  CODS.forEach(x => { const v = $("#view-" + x.k); if(v && x !== c) v.hidden = true; });
  if(!c) return;
  document.querySelectorAll(".view").forEach(x => x.hidden = x.id !== "view-" + c.k);
  document.querySelectorAll(".tab").forEach(a => a.classList.toggle("on", a.dataset.view === c.k));
  irPara(c, alvo[c.k] || ""); alvo[c.k] = "";
  window.scrollTo({ top:0 });
}
/* abre um código num artigo: abrirCodigo("cte","32-A"), abrirCodigo("ricms","704-AA") */
function abrirCodigo(k, n){
  alvo[k] = n ? "art-" + String(n).toUpperCase().replace(/\s+/g,"").replace(/º|°/g,"").replace(/^(\d+)([A-Z]{1,3})$/,"$1-$2") : "";
  if(location.hash === "#" + k) onHash(); else location.hash = k;
}
window.__abrirCodigo = abrirCodigo;
window.__abrirCTE = n => abrirCodigo("cte", n);

/* ---------- fichas: botão e artigos clicáveis ---------- */
const codDaNorma = () => { let sel = ""; try{ sel = state.sel; }catch(e){} return CODS.find(c => c.norma === sel); };
const _sel = window.select;
if(typeof _sel === "function"){
  window.select = function(id, silent){
    _sel(id, silent);
    const c = CODS.find(x => x.norma === id); if(!c) return;
    const acts = document.querySelector("#dcard .dhead .actions");
    if(acts && !acts.querySelector(".btnCod")){
      acts.insertAdjacentHTML("afterbegin", `<button class="btn primary btnCod" title="Texto consolidado com redações anteriores">${esc(c.btn)}</button>`);
      acts.querySelector(".btnCod").onclick = () => abrirCodigo(c.k, "");
    }
    linkarDisp();
  };
}
function linkarDisp(){
  const c = codDaNorma(); if(!c) return;
  document.querySelectorAll("#dispList .ref").forEach(el => {
    const m = el.textContent.match(/^Arts?\.\s*(\d+(?:-[A-Z]{1,3})?)/i);
    if(m && !el.querySelector("a")) el.innerHTML = `<a href="#${c.k}" data-cod="${c.k}" data-art="${esc(m[1])}" title="Abrir no texto consolidado">${esc(el.textContent)}</a>`;
  });
}
const dl = document.getElementById("dispList");
if(dl) new MutationObserver(linkarDisp).observe(dl, { childList:true });
document.addEventListener("click", e => { const a = e.target.closest("a[data-cod]"); if(!a) return; e.preventDefault(); abrirCodigo(a.dataset.cod, a.dataset.art); });

/* ---------- atalhos na busca da aba Legislação ---------- */
function carregarArts(c){
  if(!ARTS[c.k]) ARTS[c.k] = fetch(c.dados).then(r => r.json()).then(d => d.arts.map(a => ({ n:a.n, t:fold(a.paras.join(" ")), p:a.paras[0] })));
  return ARTS[c.k];
}
async function sugerir(){
  const q = ($("#q") || {}).value || "", fq = fold(q), res = $("#results");
  for(const c of CODS){
    const id = "hits-" + c.k; let b = document.getElementById(id);
    if(!c.pede.test(fq) || !res){ if(b) b.remove(); continue; }
    let arts; try{ arts = await carregarArts(c); }catch(e){ continue; }
    let html;
    const m = fq.match(/\bart(?:igo)?s?\.?\s*(\d{1,4})(?:\s*-?\s*([a-z]{1,3})\b)?/);
    if(m){
      const n = m[1] + (m[2] ? "-" + m[2].toUpperCase() : "");
      const a = arts.find(x => x.n === n);
      html = a ? `<b>${esc(c.nome)}:</b> <a href="#${c.k}" data-cod="${c.k}" data-art="${esc(n)}">Art. ${esc(n)} ↗</a><span class="note">${esc(a.p.replace(/^[“"]?Art\.\s*\S+\s*/,"").slice(0,160))}…</span>`
               : `<b>${esc(c.nome)}:</b> o art. ${esc(n)} não foi encontrado. <a href="#${c.k}" data-cod="${c.k}" data-art="">Abrir o texto ↗</a>`;
    } else {
      const termos = fq.replace(c.limpa, " ").split(/\s+/).filter(t => t.length > 2);
      const hits = termos.length ? arts.filter(a => termos.every(t => a.t.includes(t))) : [];
      html = `<b>${esc(c.nome)}:</b> ` + hits.slice(0, 12).map(a => `<a href="#${c.k}" data-cod="${c.k}" data-art="${esc(a.n)}">Art. ${esc(a.n)}</a>`).join("") +
        (hits.length > 12 ? `<span class="note">+${hits.length - 12} artigos</span> ` : "") +
        `<a href="#${c.k}" data-cod="${c.k}" data-art="">Abrir o texto consolidado ↗</a>`;
    }
    if(!b){ res.insertAdjacentHTML("beforebegin", `<div class="cteHits" id="${id}"></div>`); b = document.getElementById(id); }
    b.innerHTML = html;
  }
}
const qi = $("#q");
if(qi) qi.addEventListener("input", () => { clearTimeout(window.__cteq); window.__cteq = setTimeout(sugerir, 250); });

montar();
addEventListener("hashchange", onHash); onHash();
})();
