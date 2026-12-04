/* =====================================================================
   Módulo 12 – Código Tributário do Estado de Roraima (Lei nº 59/1993)
   Aba própria com o site de consulta consolidada (pasta cte/), que tem busca
   por artigo ou palavra, mapa do código, sumário, redações anteriores e anexos.
   Integra-se à ficha da Lei 59/1993 e à busca do Buscador ("CTE art 32").
   ===================================================================== */
(function(){
const $ = s => document.querySelector(s);
const esc = s => (s==null?"":String(s)).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let alvo = "";            // artigo pedido (ex.: "art-32-A")
let ART = null;           // lista de artigos do código, para a busca do Buscador

document.head.insertAdjacentHTML("beforeend", `<style>
#view-cte .cteBar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin:0 0 10px}
#view-cte .cteBar h2{margin:0;font:600 20px "Source Serif 4",serif;color:var(--navy)}
#view-cte .cteBar .note{margin:2px 0 0}
#view-cte .cteBar .btn{text-decoration:none}
#cteFrame{width:100%;height:calc(100vh - 170px);min-height:560px;border:1px solid var(--line);border-radius:10px;background:#fff;display:block}
@media(max-width:700px){#cteFrame{height:calc(100vh - 150px)}}
.cteHits{margin:10px 0 0;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--panel);font-size:13.5px}
.cteHits b{color:var(--navy)}.cteHits a{margin-right:10px;white-space:nowrap}
</style>`);

function montar(){
  const nav = document.querySelector("nav.tabs");
  if(nav && !nav.querySelector('[data-view="cte"]')){
    const ref = nav.querySelector('[data-view="tabelas"]');
    const html = `<a href="#cte" data-view="cte" class="tab">Código Tributário RR</a>`;
    if(ref) ref.insertAdjacentHTML("beforebegin", html); else nav.insertAdjacentHTML("beforeend", html);
  }
  if(!$("#view-cte")){
    const ref = $("#view-reforma") || $("#view-legislacao");
    ref.insertAdjacentHTML("afterend", `<div id="view-cte" class="view" hidden><div class="wrap" style="padding-top:16px;padding-bottom:16px">
      <div class="cteBar"><div><h2>Código Tributário do Estado de Roraima</h2>
        <p class="note">Lei nº 59/1993 consolidada até a Lei nº 2.192/2025, com redações anteriores, mapa por tributo e busca por artigo ou palavra. Consulta não oficial: em caso de dúvida, vale o DOE.</p></div>
        <span><a class="btn" id="cteFull" href="cte/index.html" target="_blank" rel="noopener">Abrir em tela cheia ↗</a></span></div>
      <iframe id="cteFrame" title="Código Tributário do Estado de Roraima" loading="lazy"></iframe></div></div>`);
  }
}
function irPara(art){
  const f = $("#cteFrame"); if(!f) return;
  const url = "cte/index.html" + (art ? "#" + art : "");
  $("#cteFull").href = url;
  if(!f.src){ f.src = url; return; }
  try{
    const w = f.contentWindow;
    if(art){ if(w.location.hash === "#" + art) w.dispatchEvent(new HashChangeEvent("hashchange")); else w.location.hash = art; }
  }catch(e){ f.src = url; }
}
function onHash(){
  const on = location.hash === "#cte";
  const v = $("#view-cte");
  if(on){
    document.querySelectorAll(".view").forEach(x => x.hidden = x.id !== "view-cte");
    document.querySelectorAll(".tab").forEach(a => a.classList.toggle("on", a.dataset.view === "cte"));
    irPara(alvo); alvo = "";
    window.scrollTo({ top:0 });
  } else if(v) v.hidden = true;
}
/* abre o código num artigo: abrirCTE("32-A") */
function abrirCTE(n){
  alvo = n ? "art-" + String(n).toUpperCase().replace(/\s+/g,"").replace(/º|°/g,"").replace(/^(\d+)([A-Z])$/,"$1-$2") : "";
  if(location.hash === "#cte") onHash(); else location.hash = "cte";
}
window.__abrirCTE = abrirCTE;

/* ---------- ficha da Lei 59/1993: botão e artigos clicáveis ---------- */
const _sel = window.select;
if(typeof _sel === "function"){
  window.select = function(id, silent){
    _sel(id, silent);
    if(id !== "lei59-1993-rr") return;
    const acts = document.querySelector("#dcard .dhead .actions");
    if(acts && !acts.querySelector("#btnCTE")){
      acts.insertAdjacentHTML("afterbegin", `<button class="btn primary" id="btnCTE" title="Texto consolidado com redações anteriores">📖 Ler o Código consolidado</button>`);
      acts.querySelector("#btnCTE").onclick = () => abrirCTE("");
    }
    linkarDisp();
  };
}
function linkarDisp(){
  let sel = ""; try{ sel = state.sel; }catch(e){}
  if(sel !== "lei59-1993-rr") return;
  document.querySelectorAll("#dispList .ref").forEach(el => {
    const m = el.textContent.match(/^Art\.\s*(\d+(?:-[A-Z])?)/i);
    if(m && !el.querySelector("a")) el.innerHTML = `<a href="#cte" data-cte="${esc(m[1])}" title="Abrir no Código consolidado">${esc(el.textContent)}</a>`;
  });
}
const dl = document.getElementById("dispList");
if(dl) new MutationObserver(linkarDisp).observe(dl, { childList:true });
document.addEventListener("click", e => { const a = e.target.closest("a[data-cte]"); if(!a) return; e.preventDefault(); abrirCTE(a.dataset.cte); });

/* ---------- busca do Buscador: "CTE art 32", "código tributário alíquota" ---------- */
function carregarArts(){
  if(!ART) ART = fetch("cte/cte.json").then(r => r.json()).then(d => d.arts.map(a => ({ n:a.n, t:fold(a.paras.join(" ")), p:a.paras[0] })));
  return ART;
}
const fold = s => (s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
async function sugerir(){
  const q = ($("#q") || {}).value || "", box = $("#cteHits"), res = $("#results");
  const fq = fold(q);
  const pede = /\b(cte|codigo tributario( estadual| de roraima| rr)?|lei (n[ºo.]*\s*)?0?59(\/1993|\/93)?)\b/.test(fq);
  if(!pede){ if(box) box.remove(); return; }
  if(!res) return;
  let html = "";
  const m = fq.match(/\bart(?:igo)?\.?\s*(\d{1,3})(?:\s*-?\s*([a-c]))?\b/);
  let arts; try{ arts = await carregarArts(); }catch(e){ return; }
  if(m){
    const n = m[1] + (m[2] ? "-" + m[2].toUpperCase() : "");
    const a = arts.find(x => x.n === n);
    html = a ? `<b>Código Tributário de RR:</b> <a href="#cte" data-cte="${esc(n)}">Art. ${esc(n)} ↗</a><span class="note">${esc(a.p.replace(/^Art\.\s*\S+\s*/,"").slice(0,160))}…</span>`
             : `<b>Código Tributário de RR:</b> o art. ${esc(n)} não foi encontrado. <a href="#cte" data-cte="">Abrir o Código ↗</a>`;
  } else {
    const termos = fq.replace(/\b(cte|codigo|tributario|estadual|de|roraima|rr|lei|n[ºo.]*|0?59(\/1993|\/93)?)\b/g," ").split(/\s+/).filter(t => t.length > 2);
    const hits = termos.length ? arts.filter(a => termos.every(t => a.t.includes(t))).slice(0, 12) : [];
    html = `<b>Código Tributário de RR:</b> ` + (hits.length ? hits.map(a => `<a href="#cte" data-cte="${esc(a.n)}">Art. ${esc(a.n)}</a>`).join("") : "") +
      `<a href="#cte" data-cte="">${hits.length ? "Abrir o Código ↗" : "Abrir o Código consolidado ↗"}</a>`;
  }
  let b = $("#cteHits");
  if(!b){ res.insertAdjacentHTML("beforebegin", `<div class="cteHits" id="cteHits"></div>`); b = $("#cteHits"); }
  b.innerHTML = html;
}
const qi = $("#q");
if(qi) qi.addEventListener("input", () => { clearTimeout(window.__cteq); window.__cteq = setTimeout(sugerir, 250); });

montar();
addEventListener("hashchange", onHash); onHash();
})();
