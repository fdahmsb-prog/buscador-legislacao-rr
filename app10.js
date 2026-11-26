/* =====================================================================
   Módulo 10 – Simulador da Reforma Tributária (IBS/CBS no regime regular)
   Ciclo didático de uma empresa fictícia: emissão de NF-e, aquisições,
   NF-e complementar, notas de crédito e de débito, devoluções, eventos,
   liquidação por split payment / recolhimento pelo adquirente (RAD) e
   apuração assistida. Os tributos são calculados pelo motor calc_rtc.js
   (tabelas oficiais da Receita Federal). Códigos conforme a NT 2025.002-RTC.
   ===================================================================== */
(function(){
const $ = s => document.querySelector(s);
const esc = s => (s==null?"":String(s)).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const r2 = v => Math.round((v + Number.EPSILON) * 100) / 100;
const fR = v => "R$ " + (v||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
const fP = v => (v||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:4}) + "%";
const fD = d => (d||"").split("-").reverse().join("/");
const num = v => { let t = String(v==null?"":v).trim().replace(/\s|R\$/g,""); if(!t) return null;
  if(/,/.test(t)) t = t.replace(/\./g,"").replace(",", "."); else if(/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g,"");
  const n = parseFloat(t); return isFinite(n) ? n : null; };
const hoje = () => new Date(Date.now() - new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
function toast(m){ const t = $("#toast"); if(!t) return; t.textContent = m; t.classList.add("on"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("on"), 2200); }

/* ---------- Tabelas da NT 2025.002-RTC ---------- */
const FIN = { 1:"NF-e normal", 2:"NF-e complementar", 3:"NF-e de ajuste", 4:"NF-e de devolução", 5:"Nota de Crédito", 6:"Nota de Débito" };
const TP_DEB = {
  "01":"Transferência de créditos para cooperativas",
  "02":"Anulação de crédito por saídas imunes/isentas",
  "03":"Débitos de notas fiscais não processadas na apuração",
  "04":"Multa e juros",
  "05":"Transferência de crédito na sucessão",
  "06":"Pagamento antecipado",
  "07":"Perda em estoque (perecimento, perda, roubo ou furto)",
  "08":"Desenquadramento do Simples Nacional" };
const TP_CRED = {
  "01":"Multa e juros (redução)",
  "02":"Apropriação de crédito presumido de IBS sobre saldo devedor na ZFM",
  "03":"Retorno por recusa na entrega ou por não localização do destinatário",
  "04":"Redução de valores",
  "05":"Transferência de crédito na sucessão",
  "06":"Retorno de mercadoria por recusa parcial na entrega" };
/* autor: E = emitente, D = destinatário/adquirente, F = Fisco */
const EVENTOS = [
  ["110111","E","Cancelamento de NF-e","Anula a nota (só antes da liquidação, nesta simulação). Depois disso, use nota de crédito ou devolução."],
  ["110001","E","Cancelamento de evento","Cancela o último evento registrado na nota."],
  ["112110","E","Informação de efetivo pagamento integral","Informa que a operação foi paga por inteiro, liberando crédito presumido ao adquirente quando condicionado ao pagamento."],
  ["112120","E","Importação em ALC/ZFM não convertida em isenção","Informa que a suspensão da importação em ALC/ZFM não se converteu em isenção."],
  ["112130","E","Perecimento, perda, roubo ou furto durante o transporte (fornecedor – CIF)","O fornecedor informa a perda no transporte contratado por ele."],
  ["112140","E","Fornecimento não realizado com pagamento antecipado","Informa que o fornecimento pago antecipadamente não se realizou."],
  ["112150","E","Atualização da data de previsão de entrega","Atualiza a data prevista de entrega em fornecimento com pagamento antecipado."],
  ["211110","D","Solicitação de apropriação de crédito presumido","O adquirente pede a apropriação do crédito presumido da operação."],
  ["211124","D","Perecimento, perda, roubo ou furto durante o transporte (adquirente – FOB)","O adquirente informa a perda no transporte contratado por ele."],
  ["211128","D","Aceite de débito na apuração por emissão de nota de crédito","O adquirente aceita reduzir o próprio crédito; com isso o débito do emitente da nota de crédito é reduzido."],
  ["211130","D","Imobilização de item","O adquirente informa que o bem foi incorporado ao ativo imobilizado."],
  ["211140","D","Solicitação de apropriação de crédito de combustível","O adquirente pede o crédito de combustível adquirido em operação monofásica."],
  ["211150","D","Solicitação de crédito para bens e serviços que dependem de atividade do adquirente","O adquirente informa a atividade que dá direito ao crédito."],
  ["212110","D","Manifestação sobre transferência de crédito de IBS (sucessora)","A sucessora manifesta-se sobre o crédito de IBS transferido."],
  ["212120","D","Manifestação sobre transferência de crédito de CBS (sucessora)","A sucessora manifesta-se sobre o crédito de CBS transferido."],
  ["412120","F","Manifestação do Fisco sobre pedido de transferência de crédito de IBS","Evento do Fisco (somente leitura nesta simulação)."],
  ["412130","F","Manifestação do Fisco sobre pedido de transferência de crédito de CBS","Evento do Fisco (somente leitura nesta simulação)."]
];
const EV = Object.fromEntries(EVENTOS.map(e => [e[0], e]));
const LIQ = { split:"Split payment", rad:"Recolhimento pelo adquirente (RAD)", normal:"Pagamento comum (sem split)" };

/* ---------- Motor de cálculo ---------- */
let E = null, carregando = null;
function carregar(){
  if(E) return Promise.resolve(E);
  if(!carregando) carregando = fetch("data/calc_rtc.json").then(r => r.json()).then(D => (E = window.CalcRTC.criar(D)));
  return carregando;
}

/* ---------- Estado (fica salvo neste navegador) ---------- */
const CHAVE_LS = "simRTC.v1";
const CNPJ_EMP = "12345678000195", CNPJ_FORN = "98765432000110";
let S = novoEstado();
function novoEstado(){ return { cfg:{ data:hoje(), uf:"14", modo:"tabela", cbs:8.8, ibsuf:10.0, ibsmun:7.7, cond47:true }, seq:1, docs:[], pagtos:[], fechadas:{} }; }
function salvar(){ try{ localStorage.setItem(CHAVE_LS, JSON.stringify(S)); }catch(e){} }
function restaurar(){ try{ const t = localStorage.getItem(CHAVE_LS); if(t){ const o = JSON.parse(t); if(o && o.cfg && Array.isArray(o.docs)) S = Object.assign(novoEstado(), o); } }catch(e){} }

function dvChave(s){ let soma = 0, p = 2; for(let i = s.length-1; i >= 0; i--){ soma += +s[i]*p; p = p===9 ? 2 : p+1; } const r = soma % 11; return (r < 2) ? 0 : 11 - r; }
function gerarChave(data, cnpj, nNF){
  const aamm = data.slice(2,4) + data.slice(5,7);
  const cNF = String(Math.floor(Math.random()*1e8)).padStart(8,"0");
  const s = S.cfg.uf.padStart(2,"0") + aamm + cnpj + "55" + "001" + String(nNF).padStart(9,"0") + "1" + cNF;
  return s + dvChave(s);
}
const chaveFmt = k => (k||"").replace(/(\d{4})(?=\d)/g,"$1 ");

/* Calcula IBS/CBS pela calculadora oficial */
function tributar(cct, base, data){
  if(!E) return { erro:"Base oficial ainda não carregada." };
  const nominais = S.cfg.modo === "hipotetica" ? { 2:S.cfg.cbs, 3:S.cfg.ibsuf, 4:S.cfg.ibsmun } : { 2:null, 3:null, 4:null };
  const r = E.calcular({ data: data || S.cfg.data, ufCod: +S.cfg.uf || null, cClassTrib: cct, base, quantidade:1, nominais });
  if(r.erro) return { erro: r.erro, classe: r.classe };
  const [cbs, uf, mun] = r.itens;
  return { classe:r.classe, cst:r.classe.cst, base:r2(base), pCBS:cbs.aliquotaEfetiva ?? cbs.aliquota, pUF:uf.aliquotaEfetiva ?? uf.aliquota, pMun:mun.aliquotaEfetiva ?? mun.aliquota,
    cbs:cbs.devido, ibsUF:uf.devido, ibsMun:mun.devido, ibs:r2(uf.devido + mun.devido), credCbs:!!r.classe.credCbs, credIbs:!!r.classe.credIbs, avisos:r.avisos };
}

/* ---------- Efeito de cada documento na apuração da empresa ---------- */
function z(){ return { cbs:0, ibs:0 }; }
function soma(a, b, k=1){ a.cbs = r2(a.cbs + k*(b.cbs||0)); a.ibs = r2(a.ibs + k*(b.ibs||0)); return a; }
const doc = id => S.docs.find(d => d.id === id);
function efeito(d){
  const f = { deb:z(), red:z(), ext:z(), cred:z(), estCred:z(), pend:z() };
  if(d.status === "cancelada") return f;
  const t = { cbs:d.cbs, ibs:d.ibs };
  if(d.lado === "saida"){
    if(d.fin === 1 || d.fin === 2 || d.fin === 6){ soma(f.deb, t); if(d.liq === "split" || d.liq === "rad") soma(f.ext, t); }
    else if(d.fin === 5){ if(d.aceite) soma(f.red, t); }                          // nota de crédito emitida: reduz débito após aceite (211128)
    else if(d.fin === 4){ soma(f.estCred, d.credApr || z()); }                    // devolução a fornecedor: estorna o crédito
  } else { // entrada
    if(d.fin === 1 || d.fin === 2){
      const ce = { cbs: (d.usoPessoal || !d.credCbs) ? 0 : d.cbs, ibs: (d.usoPessoal || !d.credIbs) ? 0 : d.ibs };
      const liberado = !S.cfg.cond47 || d.liq === "split" || d.liq === "rad" || d.fornPagou;
      soma(liberado ? f.cred : f.pend, ce);
    }
    else if(d.fin === 4){ soma(f.red, t); }                                       // devolução de venda recebida: reduz o débito
    else if(d.fin === 5){ if(d.aceite) soma(f.estCred, t); }                      // nota de crédito recebida e aceita: reduz o crédito
    else if(d.fin === 6){ const ce = { cbs: d.credCbs ? d.cbs : 0, ibs: d.credIbs ? d.ibs : 0 };
      soma((!S.cfg.cond47 || d.liq === "split" || d.liq === "rad" || d.fornPagou) ? f.cred : f.pend, ce); }
  }
  return f;
}
const per = d => (d.data||"").slice(0,7);

/* ---------- Interface ---------- */
let acaoAtual = "venda";
const ACOES = [
  ["venda","🧾 Emitir NF-e (venda)"], ["compra","📥 Lançar aquisição"], ["compl","➕ NF-e complementar"],
  ["nd","🔺 Nota de Débito"], ["nc","🔻 Nota de Crédito"], ["dev","↩️ Devolução"],
  ["evento","📌 Evento da NF-e"], ["exemplo","🎓 Exemplo guiado"]
];
function montar(){
  const v = $("#view-simulador"); if(!v || $("#simRTC")) return;
  restaurar();
  v.innerHTML = `<div id="simRTC">
  <div class="card tool" style="margin-bottom:16px">
    <h3 style="margin-top:0">Simulador da Reforma Tributária – ciclo do IBS e da CBS</h3>
    <p class="sub" style="margin:4px 0 10px">Empresa fictícia <b>Comércio Exemplo Ltda</b> (CNPJ 12.345.678/0001-95, RR). Emita notas, lance aquisições, liquide por <b>split payment</b> ou <b>RAD</b> e veja a <b>apuração assistida</b>. Os tributos saem do mesmo motor da calculadora oficial da Receita Federal; os códigos seguem a NT 2025.002-RTC. <span id="simVer" class="note"></span></p>
    <div class="frm" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr))">
      <label>Data das operações<input id="sim_data" type="date"></label>
      <label>UF<select id="sim_uf"></select></label>
      <label>Alíquotas<select id="sim_modo"><option value="tabela">Tabela oficial (ano-teste 2026)</option><option value="hipotetica">Hipotéticas (informar)</option></select></label>
      <label class="simH">CBS (%)<input id="sim_cbs" inputmode="decimal"></label>
      <label class="simH">IBS estadual (%)<input id="sim_ibsuf" inputmode="decimal"></label>
      <label class="simH">IBS municipal (%)<input id="sim_ibsmun" inputmode="decimal"></label>
      <label class="chk" style="grid-column:1/-1"><input type="checkbox" id="sim_c47" style="width:auto"> Crédito do adquirente só depois que o débito do fornecedor for extinto (LC 214/2025, art. 47)</label>
    </div>
    <p class="note simH" style="margin:4px 0 0">As alíquotas hipotéticas servem só para ensaiar o regime pleno; as de referência de 2027 em diante ainda não foram fixadas.</p>
  </div>
  <div class="simGrid">
    <div class="card tool">
      <div class="chips" id="simAcoes" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px">${ACOES.map(a => `<button class="btn" data-a="${a[0]}">${a[1]}</button>`).join("")}</div>
      <div id="simForm"></div>
    </div>
    <div class="card tool">
      <h3 style="margin-top:0">Apuração assistida <select id="sim_per" style="font:inherit;font-size:13px;margin-left:6px"></select></h3>
      <div id="simApur"></div>
    </div>
  </div>
  <div class="card tool" style="margin-top:16px">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><h3 style="margin:0">Livro de documentos fiscais</h3>
      <span><button class="btn" id="simExp">⬇ Exportar (.csv)</button> <button class="btn" id="simZerar">🗑 Recomeçar</button></span></div>
    <div id="simLivro" style="margin-top:8px"></div>
  </div>
  <details class="card tool" style="margin-top:16px"><summary style="cursor:pointer;font-weight:600">Como funciona e fundamentos</summary><div id="simFund" style="font-size:13.5px;line-height:1.6"></div></details>
  </div>`;
  document.head.insertAdjacentHTML("beforeend", `<style>
    .simGrid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:16px}
    @media (max-width:900px){.simGrid{grid-template-columns:1fr}}
    #simAcoes .btn.on{background:var(--navy);color:#fff;border-color:var(--navy)}
    .simT{width:100%;border-collapse:collapse;font-size:12.5px}.simT th,.simT td{border-bottom:1px solid var(--line);padding:5px 6px;text-align:left;vertical-align:top}
    .simT th{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--ink3)}.simT .n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
    .simT tr.tot td{border-top:2px solid var(--line2);font-weight:600}.simT tr.sub td{color:var(--ink2)}
    .simB{display:inline-block;border-radius:4px;padding:0 6px;font-size:11px;font-weight:600;background:var(--gold-bg);color:var(--gold);white-space:nowrap}
    .simB.ok{background:var(--ok-bg);color:var(--ok)}.simB.w{background:var(--warn-bg);color:var(--warn)}.simB.x{background:var(--bad-bg);color:var(--bad)}
    .simFlow{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12.5px;margin:8px 0}.simFlow span.b{border:1px solid var(--line2);border-radius:6px;padding:4px 8px;background:var(--panel)}
    #simRTC pre{background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:8px;font-size:11.5px;overflow-x:auto;white-space:pre}
    .simAct .btn{padding:3px 8px;font-size:12px}
  </style>`);
  // configuração
  const c = S.cfg;
  $("#sim_data").value = c.data; $("#sim_modo").value = c.modo; $("#sim_c47").checked = c.cond47;
  $("#sim_cbs").value = String(c.cbs).replace(".",","); $("#sim_ibsuf").value = String(c.ibsuf).replace(".",","); $("#sim_ibsmun").value = String(c.ibsmun).replace(".",",");
  const cfgMudou = () => { const c = S.cfg;
    c.data = $("#sim_data").value || hoje(); c.uf = $("#sim_uf").value || "14"; c.modo = $("#sim_modo").value; c.cond47 = $("#sim_c47").checked;
    c.cbs = num($("#sim_cbs").value) ?? 0; c.ibsuf = num($("#sim_ibsuf").value) ?? 0; c.ibsmun = num($("#sim_ibsmun").value) ?? 0;
    document.querySelectorAll("#simRTC .simH").forEach(el => el.style.display = c.modo === "hipotetica" ? "" : "none");
    salvar(); preencherClasses(); renderForm(); renderTudo();
  };
  ["sim_data","sim_uf","sim_modo","sim_c47","sim_cbs","sim_ibsuf","sim_ibsmun"].forEach(i => $("#"+i).addEventListener("change", cfgMudou));
  document.querySelectorAll("#simRTC .simH").forEach(el => el.style.display = c.modo === "hipotetica" ? "" : "none");
  $("#simAcoes").addEventListener("click", ev => { const b = ev.target.closest("button[data-a]"); if(!b) return;
    if(b.dataset.a === "exemplo"){ exemplo(); return; } acaoAtual = b.dataset.a; renderForm(); });
  $("#sim_per").addEventListener("change", renderApur);
  $("#simZerar").addEventListener("click", () => { if(!S.docs.length || confirmarZerar()){ const cf = S.cfg; S = novoEstado(); S.cfg = cf; salvar(); renderTudo(); renderForm(); toast("Simulação reiniciada"); } });
  $("#simExp").addEventListener("click", exportar);
  $("#simLivro").addEventListener("click", acaoLivro);
  $("#simApur").addEventListener("click", acaoApur);
  $("#simFund").innerHTML = fundamentos();
  carregar().then(E => {
    const v = E.dados.versaoBase || {};
    $("#simVer").textContent = `Base oficial ${v.v||""}.`;
    $("#sim_uf").innerHTML = (E.dados.ufs||[]).map(u => `<option value="${u.cd}" ${String(u.cd)===String(c.uf)?"selected":""}>${u.s}</option>`).join("");
    preencherClasses(); renderForm(); renderTudo();
  }).catch(() => { $("#simForm").innerHTML = `<p class="bad">Não foi possível carregar a base oficial (data/calc_rtc.json). Abra uma vez com internet.</p>`; });
}
function confirmarZerar(){ const b = $("#simZerar"); if(b.dataset.c){ delete b.dataset.c; b.textContent = "🗑 Recomeçar"; return true; }
  b.dataset.c = 1; b.textContent = "Clique de novo para apagar tudo"; setTimeout(() => { delete b.dataset.c; b.textContent = "🗑 Recomeçar"; }, 3500); return false; }

function preencherClasses(){
  if(!E) return; let dl = $("#sim_cl"); if(!dl){ document.body.insertAdjacentHTML("beforeend", `<datalist id="sim_cl"></datalist>`); dl = $("#sim_cl"); }
  dl.innerHTML = E.listaClasses(S.cfg.data).map(c => `<option value="${c.cd}">${esc(c.cd)} – ${esc(c.d.slice(0,100))} (CST ${c.cst})</option>`).join("");
}
const campoCct = (id, val="000001") => `<label class="full">cClassTrib<input id="${id}" list="sim_cl" value="${val}" placeholder="ex.: 000001 – tributação integral"></label>`;
const opts = (o, sel) => Object.entries(o).map(([k,v]) => `<option value="${k}" ${k===sel?"selected":""}>${k} – ${esc(v)}</option>`).join("");
const docsOpt = (f, vazio) => { const l = S.docs.filter(f); return l.length ? l.map(d => `<option value="${d.id}">${esc(rotulo(d))}</option>`).join("") : `<option value="">${vazio}</option>`; };
const rotulo = d => `${d.lado==="saida"?"Saída":"Entrada"} nº ${d.nNF} · ${FIN[d.fin]} · ${d.part} · ${fR(d.base)}`;

function renderForm(){
  document.querySelectorAll("#simAcoes .btn").forEach(b => b.classList.toggle("on", b.dataset.a === acaoAtual));
  const F = $("#simForm"); let h = "";
  const vendasAut = d => d.lado==="saida" && (d.fin===1) && d.status!=="cancelada";
  if(acaoAtual === "venda") h = `<h4 style="margin:0 0 6px">Emitir NF-e de venda (finNFe 1)</h4><div class="frm">
      <label>Destinatário<input id="f_part" value="Cliente ${S.seq}"></label>
      <label>Tipo de destinatário<select id="f_dest"><option value="pj">Contribuinte do IBS/CBS (B2B)</option><option value="cf">Consumidor final (B2C)</option></select></label>
      ${campoCct("f_cct")}
      <label>Valor da operação (R$)<input id="f_base" inputmode="decimal" placeholder="10.000,00"></label>
      <label>Forma de liquidação<select id="f_liq"><option value="">Decidir depois (no livro)</option>${Object.entries(LIQ).map(([k,v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
    </div>`;
  else if(acaoAtual === "compra") h = `<h4 style="margin:0 0 6px">Lançar aquisição (NF-e recebida, finNFe 1)</h4><div class="frm">
      <label>Fornecedor<input id="f_part" value="Fornecedor ${S.seq}"></label>
      <label>Forma de liquidação<select id="f_liq"><option value="">Decidir depois (no livro)</option>${Object.entries(LIQ).map(([k,v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
      ${campoCct("f_cct")}
      <label>Valor da aquisição (R$)<input id="f_base" inputmode="decimal" placeholder="4.000,00"></label>
      <label>Destino do bem<select id="f_uso"><option value="op">Atividade da empresa</option><option value="imob">Ativo imobilizado (gera evento 211130)</option><option value="pes">Uso ou consumo pessoal (sem crédito)</option></select></label>
    </div>`;
  else if(acaoAtual === "compl") h = `<h4 style="margin:0 0 6px">NF-e complementar (finNFe 2)</h4><p class="note" style="margin:0 0 6px">Complementa valor ou tributo de uma NF-e já emitida (por exemplo, reajuste de preço). O débito adicional segue o tratamento tributário da nota original.</p><div class="frm">
      <label class="full">NF-e referenciada<select id="f_ref">${docsOpt(vendasAut,"Emita uma NF-e de venda antes")}</select></label>
      <label>Valor complementar (R$)<input id="f_base" inputmode="decimal" placeholder="500,00"></label>
    </div>`;
  else if(acaoAtual === "nd") h = `<h4 style="margin:0 0 6px">Nota de Débito (finNFe 6)</h4><p class="note" style="margin:0 0 6px">Documento só de IBS/CBS (regra B25-80), para lançar débito sem nova operação. Vigência prevista: 03/08/2026 (Ajuste SINIEF 49/2025).</p><div class="frm">
      <label class="full">Tipo de débito (tpNFDebito)<select id="f_tp">${opts(TP_DEB,"04")}</select></label>
      <label class="full">NF-e referenciada (opcional)<select id="f_ref"><option value="">— sem referência —</option>${docsOpt(d => d.status!=="cancelada" && (d.fin===1),"")}</select></label>
      <label>Destinatário<input id="f_part" value="Cliente 1"></label>
      <label>Base do débito (R$)<input id="f_base" inputmode="decimal" placeholder="200,00"></label>
      ${campoCct("f_cct")}
    </div>`;
  else if(acaoAtual === "nc") h = `<h4 style="margin:0 0 6px">Nota de Crédito (finNFe 5)</h4><p class="note" style="margin:0 0 6px">Reduz o débito do emitente sem nova operação (desconto, abatimento, redução de multa e juros). O adquirente registra o <b>evento 211128</b> (aceite), reduzindo o crédito dele; só então o débito do emitente diminui.</p><div class="frm">
      <label class="full">Quem emite<select id="f_lado"><option value="saida">Nós emitimos para um cliente</option><option value="entrada">Recebemos de um fornecedor</option></select></label>
      <label class="full">Tipo de crédito (tpNFCredito)<select id="f_tp">${opts(TP_CRED,"04")}</select></label>
      <label class="full">NF-e referenciada<select id="f_ref"></select></label>
      <label>Valor da redução (R$)<input id="f_base" inputmode="decimal" placeholder="300,00"></label>
    </div>`;
  else if(acaoAtual === "dev") h = `<h4 style="margin:0 0 6px">NF-e de devolução (finNFe 4)</h4><div class="frm">
      <label class="full">Situação<select id="f_lado"><option value="entrada">Cliente devolveu mercadoria vendida (reduz nosso débito)</option><option value="saida">Devolvemos mercadoria ao fornecedor (estorna nosso crédito)</option></select></label>
      <label class="full">NF-e referenciada<select id="f_ref"></select></label>
      <label>Valor devolvido (R$)<input id="f_base" inputmode="decimal" placeholder="1.000,00"></label>
    </div>`;
  else if(acaoAtual === "evento") h = `<h4 style="margin:0 0 6px">Registrar evento da NF-e</h4><div class="frm">
      <label class="full">NF-e<select id="f_ref">${docsOpt(d => true,"Nenhum documento no livro")}</select></label>
      <label class="full">Evento<select id="f_ev"></select></label>
      <label class="full">Observação<input id="f_obs" placeholder="opcional"></label>
    </div><p class="note" id="f_evd" style="margin:6px 0 0"></p>`;
  h += `<div style="margin-top:10px;display:flex;gap:8px;align-items:center"><button class="btn primary" id="f_ok">${acaoAtual==="evento"?"Registrar evento":"Emitir / lançar"}</button><span class="note" id="f_prev" style="margin:0"></span></div><div id="f_res"></div>`;
  F.innerHTML = h;
  if(acaoAtual === "nc" || acaoAtual === "dev"){
    const upd = () => { const lado = $("#f_lado").value;
      const alvo = acaoAtual === "nc" ? (lado === "saida" ? "saida" : "entrada") : (lado === "entrada" ? "saida" : "entrada");
      $("#f_ref").innerHTML = docsOpt(d => d.lado === alvo && (d.fin === 1 || d.fin === 2) && d.status !== "cancelada", alvo === "saida" ? "Emita uma NF-e de venda antes" : "Lance uma aquisição antes"); prev(); };
    $("#f_lado").addEventListener("change", upd); upd();
  }
  if(acaoAtual === "evento"){
    const upd = () => { const d = doc(+$("#f_ref").value);
      const lista = EVENTOS.filter(e => !d ? true : (d.lado === "saida" ? e[1] !== "D" || e[0]==="211128" && d.fin===5 : e[1] !== "E" || e[0]==="110111"));
      $("#f_ev").innerHTML = lista.map(e => `<option value="${e[0]}">${e[0]} – ${esc(e[2])} (${e[1]==="E"?"emitente":e[1]==="D"?"adquirente":"Fisco"})</option>`).join(""); desc(); };
    const desc = () => { const e = EV[$("#f_ev").value]; $("#f_evd").textContent = e ? e[3] : ""; };
    $("#f_ref").addEventListener("change", upd); $("#f_ev").addEventListener("change", desc); upd();
  }
  F.querySelectorAll("input,select").forEach(el => { el.addEventListener("input", prev); el.addEventListener("change", prev); });
  $("#f_ok").addEventListener("click", executar);
  prev();
}
function prev(){
  const p = $("#f_prev"); if(!p || acaoAtual === "evento") { if(p) p.textContent = ""; return; }
  const base = num(($("#f_base")||{}).value); if(base == null){ p.textContent = ""; return; }
  const ref = $("#f_ref") ? doc(+$("#f_ref").value) : null;
  const cct = $("#f_cct") ? ($("#f_cct").value.match(/\d{6}/)||[])[0] : ref && ref.cct;
  if(!cct){ p.textContent = "Escolha o cClassTrib."; return; }
  const t = tributar(cct, base, S.cfg.data);
  p.innerHTML = t.erro ? `<span class="bad">${esc(t.erro)}</span>` : `CBS ${fR(t.cbs)} · IBS ${fR(t.ibs)} · total ${fR(t.cbs+t.ibs)}`;
}

function novoDoc(o){
  const d = Object.assign({ id:S.seq, nNF:S.seq, data:S.cfg.data, status:"autorizada", eventos:[], liq:null }, o);
  S.seq++;
  d.chave = gerarChave(d.data, d.emitCnpj || (d.lado === "saida" ? CNPJ_EMP : CNPJ_FORN), d.nNF);
  S.docs.push(d); return d;
}
function executar(){
  const R = $("#f_res"), erro = m => { R.innerHTML = `<p class="bad" style="margin:8px 0 0">${esc(m)}</p>`; };
  if(!E) return erro("Base oficial ainda não carregada.");
  if(S.fechadas[S.cfg.data.slice(0,7)] && acaoAtual !== "evento") return erro(`A apuração de ${S.cfg.data.slice(5,7)}/${S.cfg.data.slice(0,4)} já foi confirmada. Mude a data das operações para o período seguinte.`);
  if(acaoAtual === "evento") return registrarEvento(R, erro);
  const base = num($("#f_base").value); if(!base || base <= 0) return erro("Informe um valor maior que zero.");
  const ref = $("#f_ref") ? doc(+$("#f_ref").value) : null;
  let d, msg = "";
  if(acaoAtual === "venda" || acaoAtual === "compra"){
    const cct = ($("#f_cct").value.match(/\d{6}/)||[])[0]; if(!cct) return erro("Escolha o cClassTrib (6 dígitos).");
    const t = tributar(cct, base); if(t.erro) return erro(t.erro);
    const liq = $("#f_liq").value || null;
    if(acaoAtual === "venda"){
      const dest = $("#f_dest").value;
      if(liq === "rad" && dest === "cf") return erro("O recolhimento pelo adquirente (RAD) só se aplica a adquirente contribuinte (B2B).");
      d = novoDoc(Object.assign({ lado:"saida", fin:1, part:$("#f_part").value || "Cliente", dest, cct }, t, { classe:undefined, avisos:undefined }));
      if(liq) liquidar(d, liq, true);
      msg = `NF-e nº ${d.nNF} autorizada. Débito de CBS ${fR(d.cbs)} e IBS ${fR(d.ibs)}.` + (liq ? "" : " Escolha a liquidação no livro.");
    } else {
      const uso = $("#f_uso").value;
      d = novoDoc(Object.assign({ lado:"entrada", fin:1, part:$("#f_part").value || "Fornecedor", cct, usoPessoal: uso === "pes" }, t, { classe:undefined, avisos:undefined }));
      if(uso === "imob") d.eventos.push({ cod:"211130", data:d.data, obs:"bem incorporado ao ativo imobilizado" });
      if(liq) liquidar(d, liq, true);
      const semCred = d.usoPessoal ? " Sem crédito: uso ou consumo pessoal." : (!d.credCbs || !d.credIbs) ? ` Esta classificação não dá crédito de ${[!d.credCbs?"CBS":"",!d.credIbs?"IBS":""].filter(Boolean).join(" e ")}.` : "";
      msg = `Aquisição nº ${d.nNF} lançada.${semCred}`;
    }
  }
  else if(acaoAtual === "compl"){
    if(!ref) return erro("Escolha a NF-e referenciada.");
    const t = tributar(ref.cct, base); if(t.erro) return erro(t.erro);
    d = novoDoc(Object.assign({ lado:"saida", fin:2, part:ref.part, dest:ref.dest, cct:ref.cct, ref:ref.id }, t, { classe:undefined, avisos:undefined }));
    msg = `NF-e complementar nº ${d.nNF} emitida, referenciando a nº ${ref.nNF}. Débito adicional de ${fR(d.cbs + d.ibs)}.`;
  }
  else if(acaoAtual === "nd"){
    const cct = ($("#f_cct").value.match(/\d{6}/)||[])[0]; if(!cct) return erro("Escolha o cClassTrib (6 dígitos).");
    const t = tributar(cct, base); if(t.erro) return erro(t.erro);
    const tp = $("#f_tp").value;
    d = novoDoc(Object.assign({ lado:"saida", fin:6, tp, part: ref ? ref.part : ($("#f_part").value || "—"), dest: ref ? ref.dest : "pj", cct, ref: ref ? ref.id : null }, t, { classe:undefined, avisos:undefined }));
    msg = `Nota de Débito nº ${d.nNF} (tpNFDebito ${tp} – ${TP_DEB[tp]}) emitida. Débito adicional de ${fR(d.cbs + d.ibs)}.`;
  }
  else if(acaoAtual === "nc" || acaoAtual === "dev"){
    if(!ref) return erro("Escolha a NF-e referenciada.");
    const t = tributar(ref.cct, base); if(t.erro) return erro(t.erro);
    const lado = $("#f_lado").value;
    if(acaoAtual === "nc"){
      const tp = $("#f_tp").value;
      d = novoDoc(Object.assign({ lado, fin:5, tp, part:ref.part, cct:ref.cct, ref:ref.id, credCbs:ref.credCbs, credIbs:ref.credIbs, emitCnpj: lado==="saida"?CNPJ_EMP:CNPJ_FORN }, t, { classe:undefined, avisos:undefined, credCbs:ref.credCbs, credIbs:ref.credIbs }));
      msg = lado === "saida" ? `Nota de Crédito nº ${d.nNF} emitida. O débito só será reduzido depois do aceite do cliente (evento 211128) – use “Simular aceite” no livro.`
                             : `Nota de Crédito do fornecedor registrada. Registre o aceite (evento 211128) para reduzir o seu crédito e permitir a redução do débito dele.`;
    } else {
      d = novoDoc(Object.assign({ lado, fin:4, part:ref.part, cct:ref.cct, ref:ref.id, emitCnpj: CNPJ_EMP }, t, { classe:undefined, avisos:undefined }));
      if(lado === "saida"){ // devolução a fornecedor: estorna a parcela do crédito correspondente
        const fr = Math.min(1, base / ref.base);
        const ce = { cbs: (ref.usoPessoal||!ref.credCbs) ? 0 : ref.cbs, ibs: (ref.usoPessoal||!ref.credIbs) ? 0 : ref.ibs };
        d.credApr = { cbs: r2(ce.cbs*fr), ibs: r2(ce.ibs*fr) };
        msg = `NF-e de devolução nº ${d.nNF} emitida ao fornecedor. Estorno de crédito: ${fR(d.credApr.cbs + d.credApr.ibs)}.`;
      } else msg = `Devolução da venda nº ${ref.nNF} registrada. Redução de débito: ${fR(d.cbs + d.ibs)}.`;
    }
  }
  salvar(); renderTudo(); renderForm();
  $("#f_res").innerHTML = `<p class="ok" style="margin:8px 0 0">${esc(msg)}</p>` + cardDoc(d, true);
}
function registrarEvento(R, erro){
  const d = doc(+$("#f_ref").value); if(!d) return erro("Escolha a NF-e.");
  const cod = $("#f_ev").value, ev = EV[cod]; if(!ev) return erro("Escolha o evento.");
  if(ev[1] === "F") return erro("Eventos do Fisco não são registrados pelo contribuinte.");
  let msg = `Evento ${cod} – ${ev[2]} registrado na nota nº ${d.nNF}.`;
  if(cod === "110111"){
    if(d.status === "cancelada") return erro("A nota já está cancelada.");
    if(d.liq === "split" || d.liq === "rad" || d.fornPagou) return erro("Nota já liquidada: nesta simulação, use nota de crédito ou devolução em vez de cancelar.");
    d.status = "cancelada"; msg += " A nota deixa de produzir débito e crédito.";
  } else if(cod === "110001"){
    const ult = d.eventos.filter(e => e.cod !== "110001" && !e.anulado).pop(); if(!ult) return erro("Não há evento a cancelar nesta nota.");
    ult.anulado = true; if(ult.cod === "211128") d.aceite = false; if(ult.cod === "110111") d.status = "autorizada";
    msg = `Evento ${ult.cod} cancelado na nota nº ${d.nNF}.`;
  } else if(cod === "211128"){
    if(d.fin !== 5) return erro("O aceite 211128 só se aplica a nota de crédito.");
    if(d.aceite) return erro("Aceite já registrado.");
    d.aceite = true; msg += d.lado === "saida" ? " O débito da nota de crédito foi reduzido." : " O seu crédito foi reduzido no valor da nota.";
  }
  d.eventos.push({ cod, data:S.cfg.data, obs:$("#f_obs").value || "" });
  salvar(); renderTudo(); renderForm(); $("#f_res").innerHTML = `<p class="ok" style="margin:8px 0 0">${esc(msg)}</p>`;
}

/* Liquidação financeira */
function liquidar(d, modo, silencioso){
  if(modo === "rad" && d.lado === "saida" && d.dest === "cf"){ toast("RAD só para adquirente contribuinte"); return; }
  d.liq = modo; d.liqData = S.cfg.data;
  if(!silencioso) toast(`Nota nº ${d.nNF}: ${LIQ[modo]}`);
}
function fluxo(d){
  const tot = r2(d.cbs + d.ibs);
  const pagto = r2(d.base + tot);
  const nos = d.lado === "saida" ? "Sua empresa" : d.part, cli = d.lado === "saida" ? d.part : "Sua empresa";
  if(d.liq === "split") return `<div class="simFlow"><span class="b">${esc(cli)} paga ${fR(pagto)}</span>→<span class="b">PSP / banco segrega ${fR(tot)}</span>→<span class="b">CBS ${fR(d.cbs)} → RFB · IBS ${fR(d.ibs)} → CG-IBS</span>→<span class="b">${esc(nos)} recebe ${fR(d.base)}</span></div><p class="note" style="margin:0">Débito do fornecedor extinto na liquidação (art. 27, III); crédito do adquirente liberado.</p>`;
  if(d.liq === "rad") return `<div class="simFlow"><span class="b">${esc(cli)} recolhe ${fR(tot)} em guia própria</span>→<span class="b">paga ${fR(d.base)} líquido a ${esc(nos)}</span></div><p class="note" style="margin:0">Recolhimento pelo adquirente (art. 27, IV e art. 36): extingue o débito do fornecedor e libera o crédito do adquirente.</p>`;
  if(d.liq === "normal") return `<div class="simFlow"><span class="b">${esc(cli)} paga ${fR(pagto)} a ${esc(nos)}</span>→<span class="b">${esc(nos)} recolhe o saldo na apuração</span></div><p class="note" style="margin:0">Sem split: o débito do fornecedor é extinto por compensação com créditos ou pelo pagamento do saldo (art. 27, I e II).${d.lado==="entrada" && S.cfg.cond47 ? " O seu crédito fica pendente até o fornecedor extinguir o débito (art. 47)." : ""}</p>`;
  return "";
}

/* Trecho XML ilustrativo do grupo IBS/CBS (leiaute RTC) */
function xml(d){
  const ref = d.ref ? doc(d.ref) : null;
  const v = x => (x||0).toFixed(2), p = x => (x||0).toFixed(4);
  const ide = `<ide>\n  <cUF>${S.cfg.uf}</cUF><mod>55</mod><serie>1</serie><nNF>${d.nNF}</nNF>\n  <finNFe>${d.fin}</finNFe>` +
    (d.fin === 6 ? `\n  <tpNFDebito>${d.tp}</tpNFDebito>` : "") + (d.fin === 5 ? `\n  <tpNFCredito>${d.tp}</tpNFCredito>` : "") +
    (ref ? `\n  <NFref><refNFe>${ref.chave}</refNFe></NFref>` : "") + `\n</ide>`;
  const g = `<IBSCBS>\n  <CST>${d.cst}</CST>\n  <cClassTrib>${d.cct}</cClassTrib>\n  <gIBSCBS>\n    <vBC>${v(d.base)}</vBC>\n    <gIBSUF><pIBSUF>${p(d.pUF)}</pIBSUF><vIBSUF>${v(d.ibsUF)}</vIBSUF></gIBSUF>\n    <gIBSMun><pIBSMun>${p(d.pMun)}</pIBSMun><vIBSMun>${v(d.ibsMun)}</vIBSMun></gIBSMun>\n    <vIBS>${v(d.ibs)}</vIBS>\n    <gCBS><pCBS>${p(d.pCBS)}</pCBS><vCBS>${v(d.cbs)}</vCBS></gCBS>\n  </gIBSCBS>\n</IBSCBS>`;
  return `<!-- Chave ${d.chave} (fictícia) -->\n${ide}\n<!-- no item (det/imposto): -->\n${g}`;
}
function cardDoc(d, aberto){
  return `<details ${aberto?"open":""} style="margin-top:8px"><summary style="cursor:pointer;font-size:12.5px">XML ilustrativo e fluxo – nota nº ${d.nNF}</summary>
    <p class="note" style="margin:6px 0">Chave de acesso: <code>${chaveFmt(d.chave)}</code></p>${fluxo(d)}<pre>${esc(xml(d))}</pre></details>`;
}

/* ---------- Livro ---------- */
function situacao(d){
  if(d.status === "cancelada") return `<span class="simB x">cancelada</span>`;
  const b = [];
  if(d.fin === 5) b.push(d.aceite ? `<span class="simB ok">aceite 211128</span>` : `<span class="simB w">aguardando aceite</span>`);
  if([1,2,6].includes(d.fin) && !(d.lado === "saida" && d.fin === 4)){
    if(d.liq) b.push(`<span class="simB ${d.liq==="normal"?"":"ok"}">${d.liq==="split"?"split payment":d.liq==="rad"?"RAD":"pagto comum"}</span>`);
    else b.push(`<span class="simB w">a liquidar</span>`);
    if(d.lado === "entrada" && d.usoPessoal) b.push(`<span class="simB x">uso pessoal – sem crédito</span>`);
    else if(d.lado === "entrada" && S.cfg.cond47 && d.liq !== "split" && d.liq !== "rad") b.push(d.fornPagou ? `<span class="simB ok">fornecedor quitou</span>` : `<span class="simB w">crédito pendente</span>`);
  }
  d.eventos.filter(e => !e.anulado && e.cod !== "211128").forEach(e => b.push(`<span class="simB" title="${esc(EV[e.cod] ? EV[e.cod][2] : "")}">ev. ${e.cod}</span>`));
  return b.join(" ");
}
function acoesDoc(d){
  if(d.status === "cancelada") return "";
  const a = [];
  if([1,2,6].includes(d.fin) && !d.liq){
    a.push(`<button class="btn" data-liq="split" data-id="${d.id}">Split</button>`);
    if(!(d.lado === "saida" && d.dest === "cf")) a.push(`<button class="btn" data-liq="rad" data-id="${d.id}">RAD</button>`);
    a.push(`<button class="btn" data-liq="normal" data-id="${d.id}">Comum</button>`);
  }
  if(d.lado === "entrada" && !d.usoPessoal && [1,2,6].includes(d.fin) && S.cfg.cond47 && d.liq === "normal" && !d.fornPagou) a.push(`<button class="btn" data-forn="${d.id}" title="Simula que o fornecedor extinguiu o débito na apuração dele">Fornecedor quitou</button>`);
  if(d.fin === 5 && !d.aceite) a.push(`<button class="btn" data-aceite="${d.id}">${d.lado==="saida"?"Simular aceite do cliente":"Registrar aceite 211128"}</button>`);
  a.push(`<button class="btn" data-xml="${d.id}">XML</button>`);
  return `<span class="simAct">${a.join(" ")}</span>`;
}
function renderLivro(){
  const L = $("#simLivro");
  if(!S.docs.length){ L.innerHTML = `<p class="note">Nenhum documento ainda. Comece por “Emitir NF-e” ou clique em “Exemplo guiado”.</p>`; return; }
  L.innerHTML = `<div style="overflow-x:auto"><table class="simT"><thead><tr><th>Nº</th><th>Data</th><th>E/S</th><th>Documento</th><th>Participante</th><th>cClassTrib</th><th class="n">Valor</th><th class="n">CBS</th><th class="n">IBS</th><th>Situação</th><th>Ações</th></tr></thead><tbody>` +
    S.docs.map(d => { const ref = d.ref ? doc(d.ref) : null;
      return `<tr><td>${d.nNF}</td><td>${fD(d.data)}</td><td>${d.lado==="saida"?"S":"E"}</td><td>${FIN[d.fin]}${d.tp?` <small>(${d.fin===6?"tpNFDebito":"tpNFCredito"} ${d.tp})</small>`:""}${ref?`<br><small class="note">ref. nº ${ref.nNF}</small>`:""}</td><td>${esc(d.part)}</td><td>${d.cct} <small>CST ${d.cst}</small></td><td class="n">${fR(d.base)}</td><td class="n">${fR(d.cbs)}</td><td class="n">${fR(d.ibs)}</td><td>${situacao(d)}</td><td>${acoesDoc(d)}</td></tr>
      <tr id="simX${d.id}" hidden><td colspan="11">${cardDoc(d, true)}</td></tr>`; }).join("") + `</tbody></table></div>`;
}
function acaoLivro(ev){
  const b = ev.target.closest("button"); if(!b) return;
  if(b.dataset.xml){ const tr = $("#simX"+b.dataset.xml); tr.hidden = !tr.hidden; return; }
  if(b.dataset.liq){ const d = doc(+b.dataset.id); liquidar(d, b.dataset.liq); }
  if(b.dataset.forn){ const d = doc(+b.dataset.forn); d.fornPagou = true; toast(`Crédito da aquisição nº ${d.nNF} liberado`); }
  if(b.dataset.aceite){ const d = doc(+b.dataset.aceite); d.aceite = true; d.eventos.push({ cod:"211128", data:S.cfg.data, obs:"aceite do adquirente" }); toast("Aceite 211128 registrado"); }
  salvar(); renderTudo();
}

/* ---------- Apuração assistida ---------- */
function periodos(){ const s = new Set(S.docs.map(per)); s.add(S.cfg.data.slice(0,7)); return [...s].sort(); }
function apurar(){
  // percorre os períodos em ordem, levando o saldo credor adiante
  const res = {}; let credAnt = z();
  for(const p of periodos()){
    const A = { deb:z(), red:z(), ext:z(), cred:z(), estCred:z(), pend:z(), credAnt:{ ...credAnt }, pago:z() };
    S.docs.filter(d => per(d) === p).forEach(d => { const f = efeito(d); for(const k of ["deb","red","ext","cred","estCred","pend"]) soma(A[k], f[k]); });
    // créditos de períodos anteriores liberados agora (fornecedor quitou / liquidação posterior) entram no período em que a nota foi lançada, para simplificar
    S.pagtos.filter(x => x.per === p).forEach(x => soma(A.pago, x));
    A.debLiq = { cbs: r2(A.deb.cbs - A.red.cbs), ibs: r2(A.deb.ibs - A.red.ibs) };
    A.aPagarBruto = { cbs: r2(A.debLiq.cbs - A.ext.cbs), ibs: r2(A.debLiq.ibs - A.ext.ibs) };
    A.credLiq = { cbs: r2(A.cred.cbs - A.estCred.cbs + A.credAnt.cbs), ibs: r2(A.cred.ibs - A.estCred.ibs + A.credAnt.ibs) };
    A.saldo = { cbs: r2(A.aPagarBruto.cbs - A.credLiq.cbs - A.pago.cbs), ibs: r2(A.aPagarBruto.ibs - A.credLiq.ibs - A.pago.ibs) };
    res[p] = A;
    credAnt = { cbs: A.saldo.cbs < 0 && !A.ressarcir ? -A.saldo.cbs : 0, ibs: A.saldo.ibs < 0 ? -A.saldo.ibs : 0 };
    if(S.fechadas[p] === "ressarcimento") credAnt = z();
  }
  return res;
}
function renderApur(){
  const sel = $("#sim_per"), ps = periodos(), atual = sel.value && ps.includes(sel.value) ? sel.value : S.cfg.data.slice(0,7);
  sel.innerHTML = ps.map(p => `<option value="${p}" ${p===atual?"selected":""}>${p.slice(5,7)}/${p.slice(0,4)}</option>`).join("");
  const A = apurar()[atual], X = $("#simApur");
  if(!A){ X.innerHTML = ""; return; }
  const ln = (rot, o, cls="", sinal="") => `<tr class="${cls}"><td>${rot}</td><td class="n">${sinal}${fR(o.cbs)}</td><td class="n">${sinal}${fR(o.ibs)}</td><td class="n">${sinal}${fR(o.cbs+o.ibs)}</td></tr>`;
  const sd = A.saldo, fech = S.fechadas[atual];
  const txt = (v, t) => v > 0.004 ? `<b>${t}: ${fR(v)} a recolher</b>` : v < -0.004 ? `<b>${t}: saldo credor de ${fR(-v)}</b>` : `${t}: zerado`;
  const venc = (() => { const [y,m] = atual.split("-").map(Number); const ny = m === 12 ? y+1 : y, nm = m === 12 ? 1 : m+1; return `${String(nm).padStart(2,"0")}/${ny}`; })();
  X.innerHTML = `<table class="simT"><thead><tr><th></th><th class="n">CBS (RFB)</th><th class="n">IBS (CG-IBS)</th><th class="n">Total</th></tr></thead><tbody>
    ${ln("Débitos das notas emitidas (normais, complementares e notas de débito)", A.deb)}
    ${ln("(−) Reduções: notas de crédito aceitas e devoluções recebidas", A.red, "sub", "−")}
    ${ln("(−) Débitos já extintos na liquidação (split payment e RAD)", A.ext, "sub", "−")}
    ${ln("= Débitos ainda não extintos", A.aPagarBruto, "tot")}
    ${ln("Créditos apropriados no período", A.cred)}
    ${ln("(−) Estornos: devoluções a fornecedor e notas de crédito recebidas", A.estCred, "sub", "−")}
    ${(A.credAnt.cbs||A.credAnt.ibs) ? ln("(+) Saldo credor do período anterior", A.credAnt, "sub", "+") : ""}
    ${ln("= Créditos para compensar", A.credLiq, "tot")}
    ${(A.pago.cbs||A.pago.ibs) ? ln("(−) Pagamento do saldo já feito", A.pago, "sub", "−") : ""}
    ${ln("Saldo do período (+ a recolher / − credor)", sd, "tot")}
    ${(A.pend.cbs||A.pend.ibs) ? ln("Créditos pendentes (aguardam extinção do débito do fornecedor)", A.pend, "sub") : ""}
  </tbody></table>
  <p style="margin:10px 0 4px;font-size:13.5px">${txt(sd.cbs,"CBS")} · ${txt(sd.ibs,"IBS")}</p>
  <p class="note" style="margin:0 0 8px">A CBS e o IBS são apurados em separado: crédito de CBS só compensa débito de CBS, e o mesmo vale para o IBS. O pagamento do saldo vence no mês seguinte (${venc}), em data definida no regulamento.${S.cfg.data < "2027-01-01" ? " Em 2026 (ano-teste) os valores destacados não são recolhidos quando cumpridas as obrigações acessórias, e podem ser compensados com PIS/Cofins." : ""}</p>
  ${fech ? `<p class="ok" style="margin:0">Apuração confirmada${fech==="ressarcimento"?" com pedido de ressarcimento do saldo credor":""}.</p> <button class="btn" data-reabrir="${atual}">Reabrir</button>` :
   `<div style="display:flex;gap:6px;flex-wrap:wrap">${(sd.cbs>0.004||sd.ibs>0.004)?`<button class="btn gold" data-pagar="${atual}">Pagar saldo a recolher (guia)</button>`:""}
    <button class="btn primary" data-fechar="${atual}">Confirmar apuração assistida</button>
    ${(sd.cbs<-0.004||sd.ibs<-0.004)?`<button class="btn" data-ress="${atual}">Confirmar e pedir ressarcimento do saldo credor</button>`:""}</div>`}
  <details style="margin-top:8px"><summary style="cursor:pointer;font-size:12.5px">Notas do período</summary><ul style="font-size:12.5px;padding-left:18px;margin:6px 0">${S.docs.filter(d => per(d)===atual).map(d => `<li>${esc(rotulo(d))}${d.status==="cancelada"?" (cancelada)":""}</li>`).join("") || "<li>Nenhuma.</li>"}</ul></details>`;
}
function acaoApur(ev){
  const b = ev.target.closest("button"); if(!b) return;
  if(b.dataset.pagar){ const p = b.dataset.pagar, A = apurar()[p]; S.pagtos.push({ per:p, cbs: Math.max(0, A.saldo.cbs), ibs: Math.max(0, A.saldo.ibs), data:S.cfg.data }); toast("Pagamento do saldo registrado (art. 27, II)"); }
  if(b.dataset.fechar){ S.fechadas[b.dataset.fechar] = true; toast("Apuração confirmada"); }
  if(b.dataset.ress){ S.fechadas[b.dataset.ress] = "ressarcimento"; toast("Pedido de ressarcimento registrado"); }
  if(b.dataset.reabrir){ delete S.fechadas[b.dataset.reabrir]; }
  salvar(); renderApur();
}

function renderTudo(){ renderLivro(); renderApur(); }

/* ---------- Exemplo guiado ---------- */
function exemplo(){
  if(!E) return;
  const dt = S.cfg.data;
  S = novoEstado(); S.cfg = Object.assign(S.cfg, { data:dt, uf:$("#sim_uf").value || "14", modo:$("#sim_modo").value, cond47:true,
    cbs: num($("#sim_cbs").value) ?? 8.8, ibsuf: num($("#sim_ibsuf").value) ?? 10, ibsmun: num($("#sim_ibsmun").value) ?? 7.7 });
  $("#sim_c47").checked = true;
  const mk = (o, cct, base) => { const t = tributar(cct, base); if(t.erro) throw new Error(t.erro); return novoDoc(Object.assign(o, t, { classe:undefined, avisos:undefined })); };
  try{
    const v1 = mk({ lado:"saida", fin:1, part:"Mercado Boa Vista Ltda", dest:"pj", cct:"000001" }, "000001", 10000); liquidar(v1, "split", true);
    const v2 = mk({ lado:"saida", fin:1, part:"Consumidor final", dest:"cf", cct:"000001" }, "000001", 5000); liquidar(v2, "normal", true);
    const v3 = mk({ lado:"saida", fin:1, part:"Construtora Norte S/A", dest:"pj", cct:"000001" }, "000001", 8000); liquidar(v3, "rad", true);
    const c1 = mk({ lado:"entrada", fin:1, part:"Distribuidora Amazônia", cct:"000001" }, "000001", 4000); liquidar(c1, "split", true);
    const c2 = mk({ lado:"entrada", fin:1, part:"Atacado Manaus", cct:"000001" }, "000001", 3000); liquidar(c2, "normal", true);
    const c3 = mk({ lado:"entrada", fin:1, part:"Loja de móveis", cct:"000001", usoPessoal:true }, "000001", 1200); liquidar(c3, "normal", true);
    const nc = mk({ lado:"saida", fin:5, tp:"04", part:v2.part, cct:"000001", ref:v2.id }, "000001", 500); nc.aceite = true; nc.eventos.push({ cod:"211128", data:dt, obs:"aceite do adquirente" });
    mk({ lado:"saida", fin:6, tp:"04", part:v3.part, dest:"pj", cct:"000001", ref:v3.id }, "000001", 200);
    mk({ lado:"saida", fin:2, part:v1.part, dest:"pj", cct:"000001", ref:v1.id }, "000001", 1000);
  }catch(e){ toast("Exemplo: " + e.message); }
  salvar(); renderTudo(); acaoAtual = "venda"; renderForm();
  $("#f_res").innerHTML = `<div class="res2"><b>Exemplo carregado.</b> Três vendas (uma com split payment, uma ao consumidor com pagamento comum e uma com RAD), três aquisições (split, comum e uma de uso pessoal, sem crédito), uma nota de crédito de desconto já aceita, uma nota de débito de multa e juros e uma NF-e complementar. A complementar e a nota de débito ainda estão “a liquidar”: escolha a forma no livro. Depois clique em <b>Fornecedor quitou</b> na compra do Atacado Manaus e veja o crédito sair de “pendente” para “apropriado” na apuração.</div>`;
}

function exportar(){
  const l = [["nNF","data","entrada_saida","finNFe","documento","tp","referencia","participante","cClassTrib","CST","valor","CBS","IBS_UF","IBS_Mun","IBS","liquidacao","situacao","eventos","chave"]];
  S.docs.forEach(d => l.push([d.nNF, d.data, d.lado, d.fin, FIN[d.fin], d.tp||"", d.ref?doc(d.ref).nNF:"", d.part, d.cct, d.cst, d.base, d.cbs, d.ibsUF, d.ibsMun, d.ibs, d.liq||"", d.status, d.eventos.filter(e=>!e.anulado).map(e=>e.cod).join(" "), d.chave]));
  const csv = "﻿" + l.map(r => r.map(x => { const s = typeof x === "number" ? String(x).replace(".",",") : String(x); return /[;"\n]/.test(s) ? `"${s.replace(/"/g,'""')}"` : s; }).join(";")).join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type:"text/csv;charset=utf-8" })); a.download = "simulacao-reforma-tributaria.csv"; document.body.appendChild(a); a.click(); a.remove();
}

function fundamentos(){
  return `<p><b>Etapas do ciclo simulado</b></p><ol style="padding-left:18px;margin:0 0 8px">
  <li><b>Emissão da NF-e</b> (finNFe 1): gera o débito de CBS (Receita Federal) e de IBS (Comitê Gestor), calculados pelo cClassTrib com as tabelas oficiais.</li>
  <li><b>Liquidação financeira</b>, que extingue o débito (LC 214/2025, art. 27): compensação com créditos (I), pagamento pelo contribuinte (II), <b>split payment</b> (III, arts. 31 a 35) ou <b>recolhimento pelo adquirente – RAD</b> (IV, art. 36).</li>
  <li><b>Aquisições</b>: o crédito do adquirente fica condicionado à extinção do débito do fornecedor (art. 47). No split e no RAD isso ocorre na própria liquidação; no pagamento comum, só quando o fornecedor quita o débito na apuração dele. O art. 48 afasta essa condição enquanto o split payment e o RAD não estiverem disponíveis; desmarque a opção no topo para simular esse cenário. Bens de uso ou consumo pessoal não dão crédito.</li>
  <li><b>Ajustes sem nova operação</b>: NF-e complementar (finNFe 2), Nota de Débito (finNFe 6, tpNFDebito 01 a 08) e Nota de Crédito (finNFe 5, tpNFCredito 01 a 06). Estas duas notas são exclusivas de IBS/CBS (regra B25-80 da NT 2025.002-RTC), com vigência prevista a partir de 03/08/2026 (Ajuste SINIEF 49/2025). A nota de crédito só reduz o débito do emitente depois do aceite do adquirente (evento 211128).</li>
  <li><b>Devoluções</b> (finNFe 4): a devolução recebida reduz o débito da venda; a devolução ao fornecedor estorna o crédito proporcional.</li>
  <li><b>Eventos</b>: os de emitente (11xxxx), de adquirente (21xxxx) e do Fisco (41xxxx), conforme a NT 2025.002-RTC. O evento 211120 (consumo pessoal) foi suprimido na versão atual da NT.</li>
  <li><b>Apuração assistida</b>: o Fisco consolida débitos, créditos e extinções; o contribuinte confirma, paga o saldo a recolher ou pede o ressarcimento do saldo credor. A CBS e o IBS têm apurações separadas.</li></ol>
  <p class="note" style="margin:0"><b>Simplificações:</b> empresa e chaves fictícias; o valor da operação é tratado como base de cálculo; não simula split “inteligente” ou “simplificado”, crédito presumido, regimes específicos nem monofasia; créditos liberados depois ficam no período da nota. O RAD funciona por API a partir de janeiro de 2027 (opcional e só B2B); a data de início do split payment ainda não foi definida. Use o simulador para estudo e treinamento, nunca como cálculo oficial.</p>`;
}

/* ---------- Integração com a navegação ---------- */
window.__buildSimulador = montar;
if((location.hash||"") === "#simulador") montar();
})();
