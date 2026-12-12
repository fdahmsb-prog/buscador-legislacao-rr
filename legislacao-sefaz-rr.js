(() => {
'use strict';
const portal='https://www.sefaz.rr.gov.br/downloads/legislacao';
const base='data/sefaz-rr/';
const view=document.getElementById('view-sefaz-pdf');
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const link=(k,p)=>portal+'?'+new URLSearchParams({[k]:p});
const date=s=>s?s.split('-').reverse().join('/'):'—';
const fmt=n=>n.toLocaleString('pt-BR');
const $=id=>document.getElementById('rr'+id);
let docs=[],page=1,loaded=false,raw,reading=false,blocks=new Set(),texts=new Map();
view.innerHTML=`<style>
#rrShell{padding-top:22px;padding-bottom:60px}
#rrShell .lineup{display:flex;align-items:center;flex-wrap:wrap;gap:10px;justify-content:space-between}
#rrShell .card{padding:18px;margin-bottom:12px}
#rrShell h2{font:600 25px "Source Serif 4",serif;margin:4px 0;color:var(--navy)}
#rrShell h3{margin:6px 0 10px;font-size:16px;overflow-wrap:anywhere}
#rrShell p{font-size:14px;color:var(--ink2);margin:7px 0;line-height:1.55}
#rrShell .muted{color:var(--ink2);font-size:12px;overflow-wrap:anywhere}
#rrShell .badge{padding:4px 9px;border-radius:6px;background:var(--gold-bg);color:var(--gold);font-size:12px}
#rrShell .ok{background:var(--ok-bg);color:var(--ok)}
#rrShell .controls{display:grid;grid-template-columns:2fr 1.4fr 1fr;gap:10px;margin:16px 0 10px}
#rrShell input[type=search],#rrShell select{width:100%;min-width:0;padding:12px;border:1px solid var(--line2);color:var(--ink);background:var(--panel);border-radius:8px;font:inherit;font-size:14px}
#rrShell label{font-size:13px}#rrShell .btn{text-decoration:none}
#rrShell .links{display:flex;flex-wrap:wrap;gap:9px;align-items:center}
#rrShell .links a:not(.btn){font-size:13px;color:var(--navy);text-decoration:underline}
#rrShell button:disabled{opacity:.5}
#rrShell details{margin-top:10px;font-size:13px}
#rrShell summary{cursor:pointer}
#rrShell pre{white-space:pre-wrap;max-height:350px;overflow:auto;font:inherit;line-height:1.6;overflow-wrap:anywhere}
@media(max-width:720px){#rrShell .controls{grid-template-columns:1fr}#rrShell .card{padding:13px}}
</style><div class="wrap" id="rrShell">
<div class="card"><div class="lineup"><div><span class="muted">BIBLIOTECA NORMATIVA · RORAIMA</span><h2>Legislação SEFAZ-RR</h2></div>
<a class="btn" href="${portal}" target="_blank" rel="noopener">Portal oficial ↗</a></div>
<p id="rrStatus" role="status">Carregando catálogo…</p>
<div class="controls">
<input type="search" id="rrQuery" placeholder="PMPF, portaria 1225, ICMS…" aria-label="Buscar nos PDFs">
<select id="rrCat" aria-label="Categoria"><option value="">Todas as categorias</option></select>
<select id="rrType" aria-label="Disponibilidade"><option value="">Todos os PDFs</option><option value="copy">Com cópia no app</option><option value="text">Com texto</option><option value="sem_texto">Sem texto extraível</option><option value="pending">Aguardando coleta</option><option value="missing">Ausentes na última lista</option></select>
</div><div class="lineup"><label><input type="checkbox" id="rrFull"> Incluir texto interno dos PDFs na busca</label><button class="linkbtn" id="rrClear">Limpar filtros</button></div>
<p id="rrProgress" aria-live="polite"></p>
</div><div class="lineup" style="margin:18px 0 10px"><b id="rrCount" aria-live="polite"></b><span class="muted">Confira a vigência no documento oficial.</span></div>
<div id="rrList"></div><div class="lineup" id="rrPages"></div></div>`;
function organize(files){
 const groups=new Map();
 for(const f of files){
   const key=f.sha||f.path;
   if(!groups.has(key))groups.set(key,{...f,paths:[],cats:new Set(),missing:true});
   const r=groups.get(key);
   r.paths.push(f.path); r.cats.add(f.path.split('/')[0]); if(!f.missing)r.missing=false;
 }
 for(const r of groups.values()){
   r.name=r.paths[0].split('/').pop();
   r.search=norm(r.paths.join(' '));
 }
 return [...groups.values()].sort((a,b)=>(b.updated||b.added||'').localeCompare(a.updated||a.added||'')||a.name.localeCompare(b.name,'pt-BR',{numeric:true}));
}
function card(r){
 const path=r.paths[0], d=path.slice(0,path.lastIndexOf('/'));
 const badge=r.status==='texto'?'Texto indexado':r.status==='sem_texto'?'Sem texto extraível':r.status==='erro'?'Falha de leitura':raw.seed?'Referência inicial':'Aguardando coleta';
 const a=(u,t,cls='')=>`<a class="${cls}" href="${esc(u)}" rel="noopener" target="_blank">${esc(t)} ↗</a>`;
 const t=texts.get(r.sha);
 return `<article class="card"><div class="lineup"><span class="muted">${esc(d.replaceAll('/',' › '))}</span><span class="badge ${r.status==='texto'?'ok':''}">${badge}</span></div>
 <h3>${esc(r.name)}</h3>${r.missing?'<p>Ausente na última listagem. Verifique a fonte.</p>':''}
 <div class="links">${r.copy?a(base+'pdf/'+r.sha+'.pdf','Abrir cópia','btn'):''}
 ${a(link('file',path),'PDF oficial',r.copy?'':'btn')} ${a(link('dir',d),'Pasta oficial')}
 ${r.checked?'<span class="muted">Verificado em '+esc(date(r.checked))+'</span>':''}</div>
 ${r.paths.length>1?'<details><summary>Outras ocorrências do mesmo PDF</summary>'+r.paths.slice(1).map(x=>'<p>'+a(link('file',x),x)+'</p>').join('')+'</details>':''}
 ${t?'<details><summary>Consultar texto extraído</summary><pre>'+esc(t.original)+'</pre></details>':''}</article>`;
}
function render(){
 if(!loaded)return;
 const words=norm($('Query').value).split(' ').filter(Boolean),cat=$('Cat').value,type=$('Type').value;
 const hits=docs.filter(r=>{
   if(cat&&!r.cats.has(cat))return false;
   if(type&&!(type==='copy'?r.copy:type==='text'?r.status==='texto':type==='pending'?!r.sha:type==='missing'?r.missing:r.status===type))return false;
   return words.every(w=>r.search.includes(w)||($('Full').checked&&texts.get(r.sha)?.normalized.includes(w)));
 });
 const pages=Math.ceil(hits.length/12);page=Math.min(page,pages||1);
 $('Count').textContent=fmt(hits.length)+(hits.length===1?' documento':' documentos');
 $('List').innerHTML=hits.slice((page-1)*12,page*12).map(card).join('')||'<div class="card">Nenhum resultado no catálogo carregado. Confira os filtros e a cobertura da coleta.</div>';
 $('Pages').innerHTML=pages>1?`<button class="btn" data-go="-1" ${page===1?'disabled':''}>← Anterior</button> Página ${page} de ${pages} <button class="btn" data-go="1" ${page===pages?'disabled':''}>Próxima →</button>`:'';
}
async function json(path){
 const r=await fetch(base+path,{cache:'no-cache'});
 if(!r.ok)throw Error(r.status);
 return r.json();
}
async function full(){
 if(!loaded||reading)return;
 if(!$('Full').checked){$('Progress').textContent='';render();return;}
 if(!raw.blocks.length){$('Progress').textContent='Ainda não há textos indexados. Execute o robô para habilitar esta busca.';$('Full').checked=false;render();return;}
 reading=true;
 const pending=raw.blocks.filter(x=>!blocks.has(x));
 async function worker(){
  while(pending.length&&$('Full').checked){
   const id=pending.shift();
   try{
    const data=await json('texto/'+id+'.json');
    for(const [sha,t] of Object.entries(data))texts.set(sha,{original:t,normalized:norm(t)});
    blocks.add(id);
   }catch{}
   $('Progress').textContent='Carregando textos · '+blocks.size+' de '+raw.blocks.length+' blocos';
  }
 }
 await Promise.all([worker(),worker(),worker()]);
 reading=false;
 $('Progress').textContent=!$('Full').checked?'':fmt(texts.size)+' textos disponíveis nesta sessão.'+(blocks.size<raw.blocks.length?' Busca parcial. Desmarque e marque novamente para tentar carregar os demais blocos.':'');
 render();
}
async function open(){
 if(location.hash!=='#sefaz-pdf')return;
 if(loaded){render();return;}
 try{
  raw=await json('catalogo.json');
  docs=organize(raw.files);
  const cats=[...new Set(raw.files.map(f=>f.path.split('/')[0]))].sort();
  for(const c of cats)$('Cat').add(new Option(c,c));
  $('Status').textContent=(raw.seed?'Catálogo inicial parcial de '+date(raw.date)+' · '+fmt(docs.length)+' referências. Execute o robô para baixar e indexar os arquivos. Se um link falhar, consulte a pasta oficial.':'Coleta de '+date(raw.date)+' · '+fmt(docs.length)+' documentos · '+fmt(docs.filter(x=>x.copy).length)+' cópias · '+fmt(docs.filter(x=>x.status==='texto').length)+' com texto · '+raw.pending+' pendentes · '+raw.errors+' falhas.');
  loaded=true;render();if($('Full').checked)full();
 }catch{$('Status').textContent='Não foi possível abrir o catálogo. No Windows use Abrir_APP.cmd ou recarregue a página publicada.'}
}
$('Go').onclick=()=>{$('Query').value=document.getElementById('q').value;page=1;$('Cat').value='';$('Type').value='';render()};
for(const k of ['Query','Cat','Type'])$(k).oninput=()=>{page=1;render()};
$('Full').onchange=()=>{page=1;full()};
$('Clear').onclick=()=>{for(const k of ['Query','Cat','Type'])$(k).value='';$('Full').checked=false;$('Progress').textContent='';page=1;render()};
$('Pages').onclick=e=>{if(e.target.dataset.go){page+=Number(e.target.dataset.go);render();$('Count').scrollIntoView({block:'center'})}};
addEventListener('hashchange',open);open();
})();
