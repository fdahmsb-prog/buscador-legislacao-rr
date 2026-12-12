/* =====================================================================
   Módulo 9 – Reforma Tributária (acervo + busca ao vivo)
   Aba própria com: acervo curado (data/reforma.json), agenda da transição,
   notícias ao vivo (função /api/rt-noticias no Vercel) e atalhos de busca
   em portais oficiais, imprensa, academia e redes sociais.
   ===================================================================== */
(function(){
const $ = s => document.querySelector(s);
const esc = s => (s==null?"":String(s)).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const norm = s => (s||"").toString().normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
const enc = encodeURIComponent;
const fmtD = d => { if(!d) return ""; const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(d); return m?`${m[3]}/${m[2]}/${m[1]}`:d; };
let D = null, carregando = null, built = false;

const CATS = [
  ["videos","Videoaulas e cursos"],
  ["normas","Constituição, leis e MPs"],
  ["regulamentos","Regulamentos e atos"],
  ["fiscal","Para o fiscal: fiscalização, ALC e capacitação"],
  ["tecnicos","Documentos técnicos"],
  ["oficiais","Portais oficiais"],
  ["institutos","Academia e institutos"],
  ["contabil","Contabilidade e consultorias"],
  ["imprensa","Imprensa especializada"],
  ["pessoas","Professores e especialistas"]
];

/* Atalhos de busca ao vivo: [grupo, nome, função(q) -> url] */
const G = q => "https://www.google.com/search?q="+enc(q);
const SITE = (q,s) => G(q+" site:"+s);
const tag = q => norm(q).replace(/[^a-z0-9]/g,"") || "reformatributaria";
const BUSCAS = [
  ["Oficiais","Google – só gov.br", q=>SITE(q,"gov.br")],
  ["Oficiais","Comitê Gestor do IBS", q=>SITE(q,"cgibs.gov.br")],
  ["Oficiais","Receita Federal", q=>SITE(q,"gov.br/receitafederal")],
  ["Oficiais","Diário Oficial da União", q=>"https://www.in.gov.br/consulta/-/buscar/dou?q="+enc(q)+"&s=todos&exactDate=all&sortType=0"],
  ["Oficiais","LexML (leis e projetos)", q=>"https://www.lexml.gov.br/busca/search?keyword="+enc(q)],
  ["Oficiais","Senado Federal", q=>SITE(q,"senado.leg.br")],
  ["Oficiais","Câmara dos Deputados", q=>SITE(q,"camara.leg.br")],
  ["Oficiais","CONFAZ / Portal NF-e", q=>G(q+" (site:confaz.fazenda.gov.br OR site:nfe.fazenda.gov.br)")],
  ["Oficiais","SEFAZ estaduais", q=>G(q+" site:sefaz.*.gov.br OR site:fazenda.*.gov.br")],
  ["Jurisprudência","STF", q=>"https://portal.stf.jus.br/jurisprudencia/?termo="+enc(q)],
  ["Jurisprudência","STJ", q=>"https://scon.stj.jus.br/SCON/pesquisar.jsp?livre="+enc(q)],
  ["Jurisprudência","Jusbrasil (artigos e decisões)", q=>"https://www.jusbrasil.com.br/busca?q="+enc(q)],
  ["Notícias","Google Notícias", q=>"https://news.google.com/search?q="+enc(q)+"&hl=pt-BR&gl=BR&ceid=BR:pt-419"],
  ["Notícias","JOTA", q=>SITE(q,"jota.info")],
  ["Notícias","ConJur", q=>SITE(q,"conjur.com.br")],
  ["Notícias","Migalhas", q=>SITE(q,"migalhas.com.br")],
  ["Notícias","Valor Econômico", q=>SITE(q,"valor.globo.com")],
  ["Contabilidade","Contábeis / Jornal Contábil", q=>G(q+" (site:contabeis.com.br OR site:jornalcontabil.com.br)")],
  ["Contabilidade","CFC / CRC / Fenacon", q=>G(q+" (site:cfc.org.br OR site:crcsp.org.br OR site:fenacon.org.br)")],
  ["Contabilidade","Big Four (PwC, EY, Deloitte, KPMG)", q=>G(q+" (site:pwc.com.br OR site:ey.com OR site:deloitte.com OR site:kpmg.com)")],
  ["Contabilidade","Escritórios de advocacia", q=>G(q+" (site:mattosfilho.com.br OR site:pinheironeto.com.br OR site:machadomeyer.com.br OR site:tozzinifreire.com.br OR site:demarest.com.br)")],
  ["Contabilidade","Arquivos PDF (cartilhas, estudos)", q=>G(q+" filetype:pdf")],
  ["Academia","Google Acadêmico", q=>"https://scholar.google.com.br/scholar?q="+enc(q)+"&as_ylo=2024"],
  ["Academia","SciELO", q=>"https://search.scielo.org/?q="+enc(q)+"&lang=pt"],
  ["Academia","Periódicos CAPES", q=>"https://www.periodicos.capes.gov.br/index.php/acervo/buscador.html?q="+enc(q)],
  ["Redes sociais","YouTube", q=>"https://www.youtube.com/results?search_query="+enc(q)],
  ["Redes sociais","YouTube – mais recentes", q=>"https://www.youtube.com/results?search_query="+enc(q)+"&sp=CAI%253D"],
  ["Redes sociais","LinkedIn (publicações)", q=>"https://www.linkedin.com/search/results/content/?keywords="+enc(q)+"&sortBy=%22date_posted%22"],
  ["Redes sociais","X / Twitter (recentes)", q=>"https://x.com/search?q="+enc(q)+"&f=live"],
  ["Redes sociais","Instagram (hashtag)", q=>"https://www.instagram.com/explore/tags/"+tag(q)+"/"],
  ["Redes sociais","TikTok", q=>"https://www.tiktok.com/search?q="+enc(q)],
  ["Redes sociais","Facebook (publicações)", q=>"https://www.facebook.com/search/posts?q="+enc(q)],
  ["Redes sociais","Threads", q=>"https://www.threads.net/search?q="+enc(q)],
  ["Redes sociais","Reddit", q=>"https://www.reddit.com/search/?q="+enc(q)+"&sort=new"],
  ["Redes sociais","Spotify (podcasts)", q=>"https://open.spotify.com/search/"+enc(q)+"/podcasts"]
];
const TEMAS = ["videoaula","IBS","CBS","Imposto Seletivo","split payment","cashback","Comitê Gestor do IBS","regulamento do IBS","regulamento da CBS","DeRE","cClassTrib","NT 2025.002","alíquota de referência","Área de Livre Comércio","Zona Franca de Manaus","fiscalização do IBS","processo administrativo do IBS","Simples Nacional","crédito presumido","regimes específicos","transição ICMS ISS","combustíveis monofásico","Roraima"];

function carregar(){
  if(D) return Promise.resolve(D);
  if(!carregando) carregando = fetch("data/reforma.json").then(r=>r.json()).then(j=>(D=j)).catch(e=>{ carregando=null; throw e; });
  return carregando;
}

/* ---------------- Acervo ---------------- */
let fCat = "todos", fq = "";
function pessoaLinks(nome){
  const q = `"${nome}" reforma tributária`;
  return [["Google",G(q)],["YouTube","https://www.youtube.com/results?search_query="+enc(q)],["Acadêmico","https://scholar.google.com.br/scholar?q="+enc('"'+nome+'" IBS CBS')],["LinkedIn","https://www.linkedin.com/search/results/content/?keywords="+enc(q)]];
}
function itemHtml(it){
  const cat = (CATS.find(c=>c[0]===it.c)||[,""])[1];
  const base = it.base ? `<button class="btn rtBase" data-id="${esc(it.base)}" title="Abrir o resumo desta norma na aba Legislação">Ver resumo no Buscador</button>` : "";
  return `<div class="rtItem">
    <div class="rtMeta"><span class="rtTipo">${esc(it.s||cat)}</span>${it.d?`<span class="rtData">${fmtD(it.d)}</span>`:""}</div>
    <a class="rtTit" href="${esc(it.u)}" target="_blank" rel="noopener">${esc(it.t)} ↗</a>
    ${it.e?`<div class="rtEm">${esc(it.e)}</div>`:""}
    ${it.obs?`<div class="note" style="margin:2px 0 0">${esc(it.obs)}</div>`:""}
    <div class="rtAct">${it.yt?`<button class="btn gold rtPlay" data-yt="${esc(it.yt)}">▶ Assistir aqui</button>`:""}${it.u2?`<a class="btn" href="${esc(it.u2)}" target="_blank" rel="noopener">Fonte alternativa ↗</a>`:""}${base}${(it.tags||[]).map(t=>`<button class="rtTag" data-t="${esc(t)}">${esc(t)}</button>`).join("")}</div>
  </div>`;
}
function renderAcervo(){
  if(!D) return;
  const f = norm(fq);
  const STOP = new Set(["de","da","do","das","dos","e","a","o","em","no","na","para","por"]);
  const ALIAS = {"area livre comercio":"alc","zona franca manaus":"zfm","comite gestor ibs":"cgibs"};
  let words = f.split(/\s+/).filter(w=>w && !STOP.has(w));
  const joined = words.join(" "); if(ALIAS[joined]) words=[ALIAS[joined]];
  const okTxt = s => !words.length || words.every(w=>norm(s).includes(w));
  let html = "";
  const cats = fCat==="todos" ? CATS : CATS.filter(c=>c[0]===fCat);
  let total = 0;
  cats.forEach(([id,nome])=>{
    let blocos = "";
    if(id==="pessoas"){
      const ps = (D.pessoas||[]).filter(p=>okTxt(p[0]+" "+p[1]+" professor especialista"));
      total += ps.length;
      blocos = ps.map(p=>`<div class="rtItem"><div class="rtTit" style="color:var(--ink)">${esc(p[0])}</div><div class="rtEm">${esc(p[1])}</div><div class="rtAct">${pessoaLinks(p[0]).map(l=>`<a class="btn" href="${esc(l[1])}" target="_blank" rel="noopener">${l[0]} ↗</a>`).join("")}</div></div>`).join("");
      if(ps.length) blocos += `<div class="note">Os links pesquisam artigos, vídeos e publicações de cada nome sobre a reforma.</div>`;
    } else {
      let its = (D.itens||[]).filter(it=>it.c===id && okTxt([it.t,it.s,it.e,it.obs,(it.tags||[]).join(" ")].join(" ")));
      its.sort((a,b)=>(b.d||"").localeCompare(a.d||""));
      total += its.length;
      blocos = its.map(itemHtml).join("");
    }
    if(blocos) html += `<div class="card rtCat"><h3>${esc(nome)}</h3>${blocos}</div>`;
  });
  $("#rtAcervo").classList.toggle("one", (html.match(/rtCat"/g)||[]).length<2);
  $("#rtAcervo").innerHTML = html || `<div class="card empty">Nada no acervo para “${esc(fq)}”. Use a busca ao vivo acima para procurar na internet.</div>`;
  $("#rtCount").textContent = total+" "+(total===1?"item":"itens");
  $("#rtAcervo").querySelectorAll(".rtTag").forEach(b=>b.onclick=()=>{ setQ(b.dataset.t); });
  $("#rtAcervo").querySelectorAll(".rtPlay").forEach(b=>b.onclick=()=>{ const box=b.closest(".rtItem"); const ex=box.querySelector(".rtVid"); if(ex){ ex.remove(); b.textContent="▶ Assistir aqui"; return; } box.insertAdjacentHTML("beforeend",`<div class="rtVid"><iframe src="https://www.youtube-nocookie.com/embed/videoseries?list=${enc(b.dataset.yt)}" title="Vídeo" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe></div>`); b.textContent="Fechar vídeo"; });
  $("#rtAcervo").querySelectorAll(".rtBase").forEach(b=>b.onclick=()=>{ const id=b.dataset.id; location.hash="#legislacao"; setTimeout(()=>{ try{ window.select && window.select(id); }catch(e){} },80); });
}

/* ---------------- Agenda ---------------- */
function renderAgenda(){
  const hoje = new Date().toISOString().slice(0,10);
  $("#rtAgenda").innerHTML = (D.agenda||[]).map(a=>{ const past=a[0]<hoje; return `<li class="${past?"past":""}"><b>${fmtD(a[0])}</b><span>${esc(a[1])}</span></li>`; }).join("");
}

/* ---------------- Busca ao vivo ---------------- */
function q(){ return ($("#rtQ").value||"").trim() || "reforma tributária"; }
function qFull(){ const v=q(); return /reforma|ibs|cbs|seletivo|cgibs|lc 214|lc 227|dere|split|cclasstrib/i.test(v) ? v : v+" reforma tributária"; }
function renderBuscas(){
  const v = qFull(); const grupos = {};
  BUSCAS.forEach(b=>{ (grupos[b[0]]=grupos[b[0]]||[]).push(b); });
  $("#rtLinks").innerHTML = Object.keys(grupos).map(g=>`<div class="rtGrp"><h4>${esc(g)}</h4><div class="rtBtns">${grupos[g].map(b=>`<a class="btn" href="${esc(b[2](v))}" target="_blank" rel="noopener">${esc(b[1])} ↗</a>`).join("")}</div></div>`).join("");
  $("#rtQlbl").textContent = v;
}
function setQ(t){ $("#rtQ").value=t; fq=t; $("#rtF").value=t; renderBuscas(); renderAcervo(); buscarNoticias(); document.getElementById("rtLive").scrollIntoView({behavior:"smooth",block:"start"}); }

/* ---------------- Notícias ao vivo ---------------- */
let notTok = 0;
async function buscarNoticias(){
  const box = $("#rtNews"), per = $("#rtPer").value, v = qFull(), tok = ++notTok;
  const key = "rtn2|"+per+"|"+v;
  try{ const c = JSON.parse(sessionStorage.getItem(key)||"null"); if(c && Date.now()-c.t < 10*60000){ mostrar(c.itens, v); return; } }catch(e){}
  box.innerHTML = `<div class="note">Buscando notícias recentes sobre “${esc(v)}”…</div>`;
  try{
    const r = await fetch("api/rt-noticias?q="+enc(v)+"&p="+enc(per), {cache:"no-store"});
    if(!r.ok) throw new Error("HTTP "+r.status);
    const j = await r.json(); if(tok!==notTok) return;
    try{ sessionStorage.setItem(key, JSON.stringify({t:Date.now(), itens:j.itens||[]})); }catch(e){}
    mostrar(j.itens||[], v);
  }catch(e){
    if(tok!==notTok) return;
    box.innerHTML = `<div class="note">Não foi possível carregar as notícias aqui${navigator.onLine?"":" (sem internet)"}. Abra direto no <a href="https://news.google.com/search?q=${enc(v+" when:"+per)}&hl=pt-BR&gl=BR&ceid=BR:pt-419" target="_blank" rel="noopener">Google Notícias ↗</a>.</div>`;
  }
}
function mostrar(itens, v){
  const box = $("#rtNews");
  if(!itens.length){ box.innerHTML = `<div class="note">Nenhuma notícia no período para “${esc(v)}”. Amplie o período ou mude o termo.</div>`; return; }
  box.innerHTML = itens.slice(0,30).map(n=>`<a class="rtNew" href="${esc(n.link)}" target="_blank" rel="noopener"><span class="rtNt">${esc(n.titulo)}</span><span class="rtNs">${esc(n.fonte||"")}${n.data?" · "+esc(new Date(n.data).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"})):""}</span></a>`).join("");
}

/* ---------------- Montagem ---------------- */
const CSS = `
#view-reforma .rtTop{background:#14284b;color:#fff;padding:18px 0 22px}
@media (prefers-color-scheme:dark){#view-reforma .rtTop{background:#0b1830}}
#view-reforma .rtTop .wrap,#view-reforma>.wrap{padding-left:22px;padding-right:22px}
@media(max-width:700px){nav.tabs{overflow-x:auto;scrollbar-width:none}nav.tabs::-webkit-scrollbar{display:none}nav.tabs .tab{white-space:nowrap;flex:none}#view-reforma .rtTop .wrap,#view-reforma>.wrap{padding-left:16px;padding-right:16px}}
#view-reforma .card{padding:16px 18px}
#view-reforma .card h3{font:600 16px "Source Serif 4",serif;margin:0 0 10px;color:var(--navy)}
#view-reforma .rtTop h2{margin:0 0 4px;font-size:22px}
#view-reforma .rtTop p{margin:0 0 12px;color:#d6deeb;font-size:13.5px}
#view-reforma .rtRow{display:flex;gap:8px;flex-wrap:wrap}
#view-reforma #rtQ{flex:1;min-width:220px;border:1.5px solid var(--line2);border-radius:9px;padding:12px 14px;font:inherit;font-size:16px;background:var(--panel);color:var(--ink)}
#view-reforma .rtChips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
#view-reforma .rtChips button,.rtTag{border:1px solid var(--line2);background:var(--bg);color:var(--ink2);border-radius:999px;padding:3px 10px;font-size:12.5px;cursor:pointer}
#view-reforma .rtTop .rtChips button{background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.25);color:#fff}
#view-reforma .rtChips button:hover,.rtTag:hover{border-color:var(--gold)}
#view-reforma .rtGridTop{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:14px;margin:16px 0}
@media(max-width:860px){#view-reforma .rtGridTop{grid-template-columns:1fr}}
#view-reforma .rtGrp h4{margin:10px 0 6px;font-size:11.5px;text-transform:uppercase;letter-spacing:.05em;color:var(--ink3)}
#view-reforma .rtBtns{display:flex;flex-wrap:wrap;gap:6px}
#view-reforma .rtBtns .btn,.rtAct .btn{font-size:12.5px;padding:5px 10px;text-decoration:none}
#view-reforma .rtNew{display:block;padding:8px 0;border-bottom:1px solid var(--line);text-decoration:none}
#view-reforma .rtNt{display:block;color:var(--ink);font-weight:500;line-height:1.35}
#view-reforma .rtNs{display:block;color:var(--ink3);font-size:12px;margin-top:2px}
#view-reforma #rtNews{max-height:520px;overflow:auto}
#view-reforma .rtAg{list-style:none;margin:0;padding:0}
#view-reforma .rtAg li{display:grid;grid-template-columns:92px 1fr;gap:10px;padding:7px 0;border-bottom:1px solid var(--line);font-size:13.5px}
#view-reforma .rtAg li b{color:var(--gold);font-variant-numeric:tabular-nums}
#view-reforma .rtAg li.past{opacity:.6}
#view-reforma .rtFilt{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:6px 0 12px}
#view-reforma .rtFilt input{flex:1;min-width:200px;border:1px solid var(--line2);border-radius:8px;padding:8px 10px;font:inherit;background:var(--panel);color:var(--ink)}
#view-reforma .rtFilt select{border:1px solid var(--line2);border-radius:8px;padding:8px;font:inherit;background:var(--panel);color:var(--ink)}
#view-reforma .rtCats{columns:2 420px;column-gap:14px}
#view-reforma .rtCats.one{columns:1}
#view-reforma .rtCat{break-inside:avoid;margin:0 0 14px;display:inline-block;width:100%;box-sizing:border-box}
#view-reforma .rtItem{padding:9px 0;border-bottom:1px solid var(--line)}
#view-reforma .rtItem:last-child{border-bottom:0}
#view-reforma .rtMeta{display:flex;gap:8px;font-size:11.5px;color:var(--ink3);text-transform:uppercase;letter-spacing:.04em}
#view-reforma .rtData{color:var(--gold)}
#view-reforma .rtTit{display:block;font-weight:600;margin:2px 0;text-decoration:none}
#view-reforma .rtEm{font-size:13.5px;color:var(--ink2)}
#view-reforma .rtAct{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;align-items:center}
#view-reforma .rtVid{position:relative;padding-top:56.25%;margin-top:8px;border-radius:8px;overflow:hidden;background:#000}
#view-reforma .rtVid iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
#view-reforma .rtAviso{font-size:12.5px;color:var(--ink3);margin:0 0 20px}
`;
function build(){
  const v = $("#view-reforma"); if(!v || built) return; built = true;
  v.innerHTML = `
  <section class="rtTop"><div class="wrap">
    <h2>Reforma Tributária do Consumo</h2>
    <p>Acervo de normas, regulamentos, documentos técnicos e fontes, com busca ao vivo em portais oficiais, imprensa, academia e redes sociais.</p>
    <div class="rtRow"><input id="rtQ" type="search" placeholder="Ex.: split payment · DeRE · Área de Livre Comércio · crédito presumido · cClassTrib" aria-label="Termo de busca"><button class="btn gold" id="rtGo">Buscar em tudo</button></div>
    <div class="rtChips">${TEMAS.map(t=>`<button data-t="${esc(t)}">${esc(t)}</button>`).join("")}</div>
  </div></section>
  <div class="wrap">
    <div class="rtGridTop" id="rtLive">
      <div class="card"><h3>Notícias ao vivo</h3>
        <div class="rtFilt" style="margin:0 0 6px"><span class="note" style="margin:0">Termo: <b id="rtQlbl"></b></span>
          <select id="rtPer" aria-label="Período"><option value="1d">Últimas 24 h</option><option value="7d" selected>Últimos 7 dias</option><option value="30d">Últimos 30 dias</option><option value="1y">Último ano</option></select></div>
        <div id="rtNews"></div></div>
      <div class="card"><h3>Agenda da transição</h3><ul class="rtAg" id="rtAgenda"></ul>
        <p class="note">Datas conforme EC 132/2023, LC 214/2025 e atos publicados até a atualização do acervo.</p></div>
    </div>
    <div class="card" style="margin-bottom:16px"><h3>Pesquisar agora em outras fontes</h3><p class="note" style="margin-top:0">Cada botão abre a busca do termo acima direto na fonte. Redes sociais podem pedir login.</p><div id="rtLinks"></div></div>
    <h2 style="margin:4px 0 0;font-size:18px">Acervo <small class="note" id="rtCount"></small></h2>
    <div class="rtFilt"><input id="rtF" type="search" placeholder="Filtrar acervo (ex.: CGIBS, DeRE, Simples, ALC)" aria-label="Filtrar acervo">
      <select id="rtCatSel" aria-label="Categoria"><option value="todos">Todas as categorias</option>${CATS.map(c=>`<option value="${c[0]}">${esc(c[1])}</option>`).join("")}</select></div>
    <div class="rtCats" id="rtAcervo"><div class="note">Carregando acervo…</div></div>
    <p class="rtAviso" id="rtAviso"></p>
  </div>`;
  renderBuscas();
  $("#rtQ").addEventListener("input",()=>{ clearTimeout(window.__rtq); window.__rtq=setTimeout(renderBuscas,120); });
  $("#rtQ").addEventListener("keydown",e=>{ if(e.key==="Enter"){ e.preventDefault(); setQ($("#rtQ").value.trim()); } });
  $("#rtGo").onclick=()=>setQ($("#rtQ").value.trim());
  v.querySelectorAll(".rtTop .rtChips button").forEach(b=>b.onclick=()=>setQ(b.dataset.t));
  $("#rtF").addEventListener("input",()=>{ fq=$("#rtF").value; renderAcervo(); });
  $("#rtCatSel").onchange=()=>{ fCat=$("#rtCatSel").value; renderAcervo(); };
  $("#rtPer").onchange=buscarNoticias;
  carregar().then(()=>{ renderAgenda(); renderAcervo(); $("#rtAviso").textContent = (D.aviso||"")+" Acervo atualizado em "+fmtD(D.atualizado_em)+"."; })
    .catch(()=>{ $("#rtAcervo").innerHTML=`<div class="card empty">Não foi possível carregar o acervo.</div>`; });
  buscarNoticias();
}

function mount(){
  document.head.insertAdjacentHTML("beforeend",`<style id="rtCss">${CSS}</style>`);
  const nav=document.querySelector("nav.tabs");
  if(nav && !nav.querySelector('[data-view="reforma"]')){
    const a = nav.querySelector('[data-view="tabelas"]');
    const html = `<a href="#reforma" data-view="reforma" class="tab">Reforma Tributária</a>`;
    if(a) a.insertAdjacentHTML("beforebegin",html); else nav.insertAdjacentHTML("beforeend",html);
  }
  if(!$("#view-reforma")) $("#view-legislacao").insertAdjacentHTML("afterend",`<div id="view-reforma" class="view" hidden></div>`);
  const onHash=()=>{ const on=location.hash==="#reforma"; const r=$("#view-reforma");
    if(on){ document.querySelectorAll(".view").forEach(v=>v.hidden = v.id!=="view-reforma"); document.querySelectorAll(".tab").forEach(a=>a.classList.toggle("on",a.dataset.view==="reforma")); build(); }
    else if(r) r.hidden=true; };
  addEventListener("hashchange",onHash); onHash();
}
mount();
})();
