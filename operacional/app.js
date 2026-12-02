import { createProjectClient, createStore } from "./data.js";
let COLS=[
  {id:"todo",name:"A fazer"},{id:"today",name:"Hoje"},{id:"doing",name:"Em andamento"},
  {id:"waiting",name:"Aguardando terceiros"},{id:"done",name:"Concluído"}];
let SETORES={
  onb:{name:"Onboarding",cats:["Novo cliente"]},
  traf:{name:"Tráfego",cats:["Subir campanha","Otimização","Verba / orçamento","Erro na conta de anúncios","Criativos","Relatório","Outros"]},
  video:{name:"Vídeo / Conteúdo",cats:["Roteiro","Gravação","Edição","Entrega de mídia","Design","Outros"]},
  cs:{name:"CS",cats:["Reunião com cliente","Planejamento mensal","Plano de ação","Transição de cliente","Cancelamento / retenção","Feedback / satisfação","Outros"]},
  gest:{name:"Gestão (Heads)",cats:["Cobrança de gestor","Reunião de squad","Treinamento","Processos","Alinhamento operacional","Outros"]}};
let TABS=[["all","Todos"],["onb","Onboarding"],["traf","Tráfego"],["video","Vídeo / Conteúdo"],["cs","CS"],["gest","Gestão"]];
const PRIOS={urgente:{n:"Urgente",r:0,c:"var(--crit)"},alta:{n:"Alta",r:1,c:"var(--warn)"},media:{n:"Média",r:2,c:"var(--info)"},baixa:{n:"Baixa",r:3,c:"var(--line)"}};
const WAIT_OPTS=["","Cliente","Head","Gestor de tráfego","Diretor de vídeo","Designer","Meta (aprovação / bloqueio)","Interno"];
/* ---------- onboarding (Playbook Oficial de Onboarding) ---------- */
const STALE_DAYS=3;
let ONB_COLS=[
  {id:"pagamento",name:"Aguardando pagamento"},{id:"grupo",name:"Grupo e equipe"},{id:"contato",name:"Primeiro contato"},
  {id:"reuniao",name:"Reunião de onboarding"},{id:"ativos",name:"Ativos e acessos"},{id:"interno",name:"Feedback e organização interna"},
  {id:"insta",name:"Estruturação do Instagram"},{id:"aprovacao",name:"Aprovação"},{id:"entregue",name:"Entregue ao operacional"}];
const ONB_CK={
  pagamento:["Conferir a Planilha de Vendas do Comercial (9h às 13h)","Confirmar pagamento do pacote"],
  grupo:["Assumir o grupo oficial","Conferir o pacote contratado","Adicionar a equipe correta"],
  contato:["Enviar apresentação inicial","Enviar vídeo institucional","Solicitar reunião de onboarding","Registrar cliente na Planilha de Processo de Start"],
  reuniao:["Realizar reunião seguindo o roteiro padrão","Preencher o briefing na reunião","Alinhar meta, investimento e expectativas"],
  ativos:["Conferir/criar Página do Facebook","Conferir Instagram","Conferir WhatsApp Business","Organizar BM","Criar ou conferir Conta de Anúncios","Liberar acesso ao gestor","Configurar forma de pagamento"],
  interno:["Enviar feedback de satisfação (WhatsApp do Diretor)","Registrar resposta no Formulário de Satisfação","Criar cartão no Trello","Criar o Drive do cliente e colocar o briefing","Atualizar checklist do Trello","Registrar cliente na Planilha de Estruturação de Perfil","Realizar Diagnóstico do Lead","Enviar os 2 prints no grupo de Alinhamento Operacional"],
  insta:["Procedimento foco definido pelo Head","Salvar print do perfil antes","Verificar regras do conselho profissional","Enviar no grupo as alterações propostas"],
  aprovacao:["Dra. aprovou as alterações","Ajustar nome, biografia, destaques e 3 posts fixados","Salvar print depois e enviar comparativo Antes e Depois","Conferir todas as informações"],
  entregue:["Entregar para o time operacional"]};
const PACOTES={
  "Completo":["Head","Designer","Roteiro / vídeo","Gestor de tráfego","Atendimento","Diretor","Financeiro"],
  "Tráfego + Criativos":["Head","Gestor de tráfego","Designer","Editora de vídeo","Diretor","Financeiro"],
  "Somente Atendimento":["Atendente","Head","Financeiro","Diretor"],
  "Somente Tráfego":["Gestor de tráfego","Head","Diretor","Financeiro"],
  "Nova Era":["Designer","Treinamento comercial","Head","Roteiro / vídeo","Financeiro","Diretor"],
  "Tráfego + Artes + IA":["Gestor","Designer","Responsável pela IA","Coordenação","Head","Financeiro"],
  "Tráfego + Consultoria":["Gestor","Consultor","Head","Financeiro","Diretor"],
  "IA":["Responsável pela IA","Head","Diretor","Financeiro"],
  "Tráfego + Roteiro":["Gestor","Roteiros","Head","Diretor","Financeiro"],
  "Tráfego + IA":["Gestor","Responsável pela IA","Head","Diretor","Financeiro"],
  "Tráfego + Atendimento":["Gestor","Atendente","Head","Diretor","Financeiro"],
  "Atendimento + Artes":["Atendente","Designer","Head","Diretor","Financeiro"]};
const TIMES=["Tropa de Elite","Time 7"];
const isOnb=t=>t&&t.setor==="onb";
function colsFor(v){ return v==="onb"?ONB_COLS:COLS; }
function colOf(t,cols){ return cols.some(c=>c.id===t.status)?t.status:cols[0].id; }
function firstCol(setor){ return colsFor(setor)[0].id; }
function firstStd(){ const k=Object.keys(SETORES).find(x=>x!=="onb"); return k||"onb"; }
const FINAL_IDS=["done","entregue"];
/* ---------- configuração editável do quadro (abas e colunas) ---------- */
const clone=o=>JSON.parse(JSON.stringify(o));
const DEFAULT_CFG={
  tabs:TABS.slice(1).map(([id,name])=>({id,name,cats:SETORES[id].cats.slice()})),
  cols:clone(COLS), onbCols:clone(ONB_COLS)};
let CFG=clone(DEFAULT_CFG), editingCol=false;
function normCols(arr,fin,finName){
  let a=(Array.isArray(arr)?arr:[]).filter(c=>c&&c.id).map(c=>({id:String(c.id),name:String(c.name||"Sem nome")}));
  let f=a.find(c=>c.id===fin); a=a.filter(c=>c.id!==fin);
  if(!a.length) a.push({id:"c"+Date.now().toString(36),name:"A fazer"});
  a.push(f||{id:fin,name:finName}); return a;
}
function applyCfg(c){
  const n=c&&Array.isArray(c.tabs)?c:DEFAULT_CFG;
  CFG={tabs:n.tabs.filter(t=>t&&t.id).map(t=>({id:String(t.id),name:String(t.name||"Aba"),cats:(Array.isArray(t.cats)?t.cats:[]).map(String).filter(Boolean)})),
    cols:normCols(n.cols,"done","Concluído"), onbCols:normCols(n.onbCols,"entregue","Entregue ao operacional")};
  COLS=CFG.cols; ONB_COLS=CFG.onbCols;
  SETORES=Object.fromEntries(CFG.tabs.map(t=>[t.id,{name:t.name,cats:t.cats.length?t.cats:["Outros"]}]));
  TABS=[["all","Todos"],...CFG.tabs.map(t=>[t.id,t.name])];
  if(!TABS.some(x=>x[0]===view)) view="all";
}

async function saveCfg(next = CFG){
  if(!canWrite || !DB) return;
  try {
    await DB.saveConfig(next);
    applyCfg(await DB.config());
    tasks=await DB.listTasks();
    render(); setStatus("Quadro salvo · "+nowHM());
  } catch(error) {
    applyCfg(await DB.config().catch(()=>DEFAULT_CFG));
    render(); reportError("Falha ao salvar o quadro.",error);
  }
}
function cfgColsKey(v){ return v==="onb"?"onbCols":"cols"; }
function renameCol(v,id,name){ const c=CFG[cfgColsKey(v)].find(x=>x.id===id); if(c&&name.trim()&&c.name!==name.trim()){ c.name=name.trim(); saveCfg(); } else render(); }
function addCol(v){
  const arr=CFG[cfgColsKey(v)], id="c"+Date.now().toString(36);
  arr.splice(arr.length-1,0,{id,name:"Nova coluna"}); saveCfg().then(()=>startRename(id)); setTimeout(()=>startRename(id),50);
}

function deleteCol(v,id){
  const arr=CFG[cfgColsKey(v)];
  if(!canWrite||FINAL_IDS.includes(id)||arr.length<=2) return;
  const next=clone(CFG);
  next[cfgColsKey(v)]=arr.filter(c=>c.id!==id);
  void saveCfg(next);
}
function startRename(id){
  const hEl=document.querySelector('.col[data-col="'+id+'"] .col-name'); if(!hEl) return;
  const old=hEl.textContent; editingCol=true;
  const inp=h("input",{class:"col-in",value:old,"aria-label":"Nome da coluna"});
  let done=false; const end=ok=>{ if(done) return; done=true; editingCol=false; if(ok) renameCol(view,id,inp.value); else render(); };
  inp.addEventListener("keydown",e=>{ if(e.key==="Enter"){e.preventDefault();end(true);} if(e.key==="Escape"){e.preventDefault();end(false);} });
  inp.addEventListener("blur",()=>end(true));
  hEl.replaceWith(inp); inp.focus(); inp.select();
}
function onbChecklist(){ const out=[]; ONB_COLS.forEach(c=>(ONB_CK[c.id]||[]).forEach(t=>out.push({t,done:false,etapa:c.id}))); return out; }
function daysIn(t){ const d=new Date(t.etapaDesde||t.createdAt||Date.now()); return Math.floor((Date.now()-d.getTime())/864e5); }
function isStale(t){ return isOnb(t)&&t.status!=="entregue"&&daysIn(t)>STALE_DAYS; }
function pendentes(t){ return (t.checklist||[]).filter(c=>!c.done); }

let DB=null, canWrite=false, client=null, profile=null, allTeam=[];
let MODE="loading"; // loading | ok | offline
let tasks=[]; let team=[];
let view="all";
const F={q:"",resp:"",prio:"",mine:false,late:false,today:false,time:"",pac:""};
let ME_NAME="";
let draft=null, draftIsNew=false, saveTimer=null, draftBase=null;
const pendingFiles=new Map();
let showOlder=false;
const chains=new Map();

const $=s=>document.querySelector(s);
function h(tag,attrs,...kids){
  const el=document.createElement(tag);
  if(attrs) for(const [k,v] of Object.entries(attrs)){
    if(v==null||v===false) continue;
    if(k.startsWith("on")) el.addEventListener(k.slice(2),v);
    else if(k==="class") el.className=v;
    else if(k==="style") el.setAttribute("style",v);
    else el.setAttribute(k,v===true?"":v);
  }
  for(const c of kids.flat()){ if(c==null||c===false) continue; el.append(c.nodeType?c:document.createTextNode(String(c))); }
  return el;
}
function ls(k,v){try{ if(v===undefined) return localStorage.getItem(k); localStorage.setItem(k,v);}catch(e){return null}}
function todayStr(){ return new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo"}).format(new Date()); }
function fmtDate(s){ if(!s) return ""; const [y,m,d]=s.split("-"); return d+"/"+m+(y!==String(new Date().getFullYear())?"/"+y.slice(2):""); }
function nowHM(){ const d=new Date(); return new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(d); }
function dueState(t){ if(isOnb(t)) return isStale(t)?"late":""; if(!t.prazo||t.status==="done") return ""; const td=todayStr(); if(t.prazo<td) return "late"; if(t.prazo===td) return (t.hora&&t.hora<nowHM())?"late":"today"; return ""; }
function initials(n){ const p=(n||"").trim().split(/\s+/); return ((p[0]||"?")[0]+(p.length>1?p[p.length-1][0]:"")).toUpperCase(); }
function respsOf(t){ return Array.isArray(t.resps)?t.resps:(t.resp?[t.resp]:[]); }
function member(email){ return allTeam.find(m=>m.email===email); }
function nameOf(email){ const m=member(email); return m?m.name:(email||""); }
function myEmail(){ return allTeam.find(m=>m.active&&m.userId===profile?.id)?.email || ls("great-op-me") || ""; }
function myName(){ const e=myEmail(); return (member(e)&&member(e).name)||ME_NAME||"Alguém da equipe"; }
function uid(){ return crypto.randomUUID(); }

function setStatus(txt,warn){ const s=$("#status"); s.textContent=txt; s.classList.toggle("warn",!!warn); }
function banner(txt){ const b=$("#banner"); if(!txt){b.hidden=true;return;} b.textContent=txt; b.hidden=false; }

/* ---------- filtros ---------- */
function inView(t){ return !hiddenFuture(t)&&(view==="all"?!isOnb(t):t.setor===view); }
function hiddenFuture(t){ return !!(t.visivelEm&&t.visivelEm>todayStr()); }
function passes(t){
  if(hiddenFuture(t)) return false;
  if(!inView(t)) return false;
  if(F.q){ const q=F.q.toLowerCase(); if(!((t.title||"")+" "+(t.cliente||"")+" "+(t.desc||"")).toLowerCase().includes(q)) return false; }
  if(F.resp==="__none"){ if(respsOf(t).length) return false; } else if(F.resp && !respsOf(t).includes(F.resp)) return false;
  if(F.prio && t.prio!==F.prio) return false;
  if(view==="onb"){ if(F.time&&t.time!==F.time) return false; if(F.pac&&t.pacote!==F.pac) return false; }
  if(F.mine && (!myEmail()||!respsOf(t).includes(myEmail()))) return false;
  if(F.late && dueState(t)!=="late") return false;
  if(F.today && dueState(t)!=="today") return false;
  return true;
}
function sortTasks(a,b){
  if(a.status==="done"&&b.status==="done") return (b.doneAt||"").localeCompare(a.doneAt||"");
  const pa=(PRIOS[a.prio]||PRIOS.media).r, pb=(PRIOS[b.prio]||PRIOS.media).r;
  if(pa!==pb) return pa-pb;
  return ((a.prazo||"9999")+(a.hora||"99:99")).localeCompare((b.prazo||"9999")+(b.hora||"99:99"));
}

/* ---------- render ---------- */
function renderTabs(){
  const tabs=$("#tabs"); tabs.replaceChildren();
  const open=t=>t.status!=="done"&&t.status!=="entregue";
  TABS.forEach(([id,n])=>{
    const count=tasks.filter(t=>open(t)&&!hiddenFuture(t)&&(id==="all"?!isOnb(t):t.setor===id)).length;
    tabs.append(h("button",{class:"tab",role:"tab","aria-selected":String(view===id),type:"button",onclick:()=>{view=id;ls("great-op-view",id);render();},ondblclick:()=>{ if(id!=="all") openBoardCfg(); },title:id==="all"?null:"Clique duas vezes para editar"},n,h("span",{class:"n"},count)));
  });
  if(canWrite&&MODE==="ok") tabs.append(h("button",{class:"tab tab-add",type:"button",title:"Adicionar ou editar abas",onclick:openBoardCfg},"+ Aba"));
}
function renderFilters(){
  const sel=$("#fResp"), cur=F.resp; sel.replaceChildren(h("option",{value:""},"Todos os responsáveis"),h("option",{value:"__none"},"Sem responsável"));
  team.forEach(m=>sel.append(h("option",{value:m.email},m.name)));
  sel.value=cur; if(sel.value!==cur){F.resp="";sel.value="";}
  const me=$("#meSel"), mcur=myEmail(); me.replaceChildren(h("option",{value:""},"Selecione seu nome"));
  team.forEach(m=>me.append(h("option",{value:m.email},m.name)));
  me.value=mcur; if(me.value!==mcur) me.value=""; me.disabled=allTeam.some(m=>m.active&&m.userId===profile?.id);
  const vis=tasks.filter(inView);
  $("#nMine").textContent=myEmail()?vis.filter(t=>respsOf(t).includes(myEmail())&&t.status!=="done"&&t.status!=="entregue").length:0;
  $("#nLate").textContent=vis.filter(t=>dueState(t)==="late").length;
  $("#nToday").textContent=vis.filter(t=>dueState(t)==="today").length;
  $("#fMine").setAttribute("aria-pressed",String(F.mine));
  $("#fLate").setAttribute("aria-pressed",String(F.late));
  $("#fToday").setAttribute("aria-pressed",String(F.today));
  const on=view==="onb"; document.querySelectorAll(".onbOnly").forEach(e=>e.hidden=!on); $("#fToday").hidden=on;
  $("#newBtn").textContent=on?"+ Novo cliente":"+ Nova tarefa";
  $("#lateLabel").textContent=on?"Paradas +"+STALE_DAYS+" dias":"Atrasadas";
  const ft=$("#fTime"); ft.replaceChildren(h("option",{value:""},"Todos os times"),...TIMES.map(x=>h("option",{value:x},x))); ft.value=F.time;
  const fp=$("#fPac"); fp.replaceChildren(h("option",{value:""},"Todos os pacotes"),...Object.keys(PACOTES).map(x=>h("option",{value:x},x))); fp.value=F.pac;
}
function onbCardEl(t){
  const ck=t.checklist||[], cur=ck.filter(c=>c.etapa===t.status), cd=cur.filter(c=>c.done).length, all=ck.filter(c=>c.done).length;
  const stale=isStale(t), days=daysIn(t), fim=t.status==="entregue";
  const el=h("button",{class:"card"+(fim?" done":"")+(stale?" late":""),type:"button",draggable:canWrite?"true":"false",style:"--prio:"+(stale?"var(--crit)":fim?"var(--ok)":"var(--warn)"),onclick:()=>openTask(t.id),"aria-label":t.title},
    h("div",{class:"meta"},
      t.pacote&&h("span",{class:"tag onb"},t.pacote),
      t.time&&h("span",{class:"tag"},t.time),
      t.reuniaoStatus&&h("span",{class:"tag"+(t.reuniaoStatus==="Realizada"?" ok":t.reuniaoStatus==="Não realizada"?" stale":"")},"Reunião "+t.reuniaoStatus.toLowerCase()),
      stale&&h("span",{class:"tag stale"},"Parado há "+days+" dias")),
    h("div",{class:"title"},t.title||"(sem nome)"),
    (t.insta||t.gestor)&&h("div",{class:"client"},[t.insta,t.gestor?"Gestor: "+t.gestor:""].filter(Boolean).join(" · ")),
    h("div",{class:"foot"},
      h("div",{class:"l"},
        t.reuniaoData&&!fim&&h("span",{class:"due"},"Reunião "+fmtDate(t.reuniaoData)+(t.reuniaoHora?" · "+t.reuniaoHora:"")),
        cur.length>0&&!fim&&h("span",{style:"display:flex;align-items:center;gap:5px",title:"Itens desta etapa"},h("span",{class:"progress"},h("i",{style:"width:"+Math.round(cd/cur.length*100)+"%"})),cd+"/"+cur.length),
        h("span",{title:"Checklist completo"},all+"/"+ck.length+" no total"),
        (t.comments||[]).length>0&&h("span",null,(t.comments.length)+" coment.")),
      respsOf(t).length?h("span",{class:"avs"},respsOf(t).slice(0,3).map(e=>h("span",{class:"av",title:nameOf(e)},initials(nameOf(e))))):h("span",{class:"av none",title:"Sem responsável"},"?")));
  el.addEventListener("dragstart",e=>{e.dataTransfer.setData("text/plain",t.id);e.dataTransfer.effectAllowed="move";el.classList.add("dragging");});
  el.addEventListener("dragend",()=>el.classList.remove("dragging"));
  return el;
}
function cardEl(t){
  if(isOnb(t)) return onbCardEl(t);
  const ds=dueState(t), ck=t.checklist||[], done=ck.filter(c=>c.done).length;
  const p=PRIOS[t.prio]||PRIOS.media;
  const el=h("button",{class:"card"+(t.status==="done"?" done":"")+(ds==="late"?" late":""),type:"button",draggable:canWrite?"true":"false",style:"--prio:"+p.c,onclick:()=>openTask(t.id),"aria-label":t.title},
    h("div",{class:"meta"},
      h("span",{class:"tag "+t.setor},(SETORES[t.setor]||{}).name||""),
      t.cat&&h("span",{class:"tag"},t.cat),
      (t.prio==="urgente"||t.prio==="alta")&&h("span",{class:"tag",style:"color:"+p.c},p.n),
      (t.serieId||(t.repetirDias&&t.repetirDias.length))&&h("span",{class:"tag fixa",title:"Tarefa recorrente"},"↻ Recorrente"),
      t.status==="waiting"&&t.aguardando&&h("span",{class:"tag"},"Aguarda: "+t.aguardando)),
    h("div",{class:"title"},t.title||"(sem título)"),
    t.cliente&&h("div",{class:"client"},t.cliente),
    h("div",{class:"foot"},
      h("div",{class:"l"},
        t.prazo&&h("span",{class:"due "+ds},(ds==="late"?"Atrasada · ":ds==="today"?"Hoje · ":"")+fmtDate(t.prazo)+(t.hora?" · "+t.hora:"")),
        ck.length>0&&h("span",{style:"display:flex;align-items:center;gap:5px"},h("span",{class:"progress"},h("i",{style:"width:"+Math.round(done/ck.length*100)+"%"})),done+"/"+ck.length),
        (t.comments||[]).length>0&&h("span",null,(t.comments.length)+" coment."),
        (t.anexos||[]).length>0&&h("span",{title:"Anexos"},"📎 "+t.anexos.length)),
      respsOf(t).length?h("span",{class:"avs"},respsOf(t).slice(0,4).map(e=>h("span",{class:"av",title:nameOf(e)},initials(nameOf(e)))),respsOf(t).length>4&&h("span",{class:"av"},"+"+(respsOf(t).length-4))):h("span",{class:"av none",title:"Sem responsável"},"?")));
  el.addEventListener("dragstart",e=>{e.dataTransfer.setData("text/plain",t.id);e.dataTransfer.effectAllowed="move";el.classList.add("dragging");});
  el.addEventListener("dragend",()=>el.classList.remove("dragging"));
  return el;
}
function renderBoard(){
  const board=$("#board"); board.replaceChildren();

  $("#newBtn").disabled=!canWrite || MODE!=="ok";
  $("#teamBtn").disabled=!canWrite || MODE!=="ok";
  $("#cfgBtn").disabled=!canWrite || MODE!=="ok";
  if(MODE!=="ok"){
    board.style.removeProperty("--ncol");
    board.append(loginPanel());
    return;
  }
  if(editingCol) return;
  const list=tasks.filter(passes), cols=colsFor(view), onb=view==="onb";
  board.classList.toggle("onb",onb); board.style.setProperty("--ncol",cols.length);
  cols.forEach(c=>{
    const items=list.filter(t=>colOf(t,cols)===c.id).sort(onb?((a,b)=>c.id==="entregue"?(b.doneAt||"").localeCompare(a.doneAt||""):(a.etapaDesde||a.createdAt||"").localeCompare(b.etapaDesde||b.createdAt||"")):sortTasks);
    const body=h("div",{class:"col-b"});

    const recent = new Date(Date.now()-30*864e5).toISOString();
    const shown = FINAL_IDS.includes(c.id) && !showOlder ? items.filter(t=>!t.doneAt||t.doneAt>=recent) : items;
    shown.forEach(t=>body.append(cardEl(t)));
    if(shown.length<items.length) body.append(h("button",{class:"add-inline",type:"button",onclick:()=>{showOlder=true;renderBoard();}},"Ver mais antigos"));
    if(!items.length) body.append(h("div",{class:"empty"},c.id==="done"?"Nada concluído ainda.":c.id==="entregue"?"Nenhum cliente entregue ainda.":onb?"Nenhum cliente nesta etapa.":"Nenhuma tarefa aqui."));
    if(canWrite&&c.id!=="done"&&c.id!=="entregue") body.append(h("button",{class:"add-inline",type:"button",onclick:()=>newTask(c.id)},onb?"+ Novo cliente":"+ Adicionar tarefa"));
    const fin=FINAL_IDS.includes(c.id); let armed=false;
    const del=!canWrite||fin||cols.length<=2?null:h("button",{class:"col-x",type:"button",title:"Excluir coluna","aria-label":"Excluir coluna "+c.name,onclick:e=>{
      if(!armed){ armed=true; del.textContent=items.length?"Excluir? cards vão para "+cols.find(x=>x.id!==c.id).name:"Excluir?"; del.classList.add("armed"); setTimeout(()=>{ armed=false; if(del.isConnected){ del.textContent="✕"; del.classList.remove("armed"); } },4000); return; }
      deleteCol(view,c.id); }},"✕");
    const col=h("section",{class:"col","aria-label":c.name,"data-col":c.id},
      h("div",{class:"col-h"},h("h2",null,h("button",{class:"col-name",type:"button",title:"Clique para renomear",disabled:!canWrite,onclick:()=>startRename(c.id)},c.name)),h("span",{class:"col-r"},h("span",{class:"n"},items.length),del)),body);
    col.addEventListener("dragover",e=>{e.preventDefault();col.classList.add("over");});
    col.addEventListener("dragleave",e=>{ if(!col.contains(e.relatedTarget)) col.classList.remove("over"); });
    col.addEventListener("drop",e=>{e.preventDefault();col.classList.remove("over");const id=e.dataTransfer.getData("text/plain");moveTask(id,c.id);});
    board.append(col);
  });
  if(!canWrite) return;
  board.style.setProperty("--ncol",cols.length+1);
  board.append(h("div",{class:"col-add"},h("button",{class:"add-inline",type:"button",onclick:()=>addCol(view)},"+ Nova coluna")));
}
function render(){ renderTabs(); renderFilters(); renderBoard(); }

/* ---------- gravação ---------- */

function reportError(label,error){ console.warn(label,error?.code||error?.name||"erro"); setStatus(label,true); }
function putTask(t){
  const index=tasks.findIndex(x=>x.id===t.id);
  if(index>=0) tasks[index]=t; else tasks.push(t);
}
function redrawTasks(){
  if(!$("#scrim").classList.contains("open")) render();
  else { renderTabs(); renderFilters(); renderBoard(); }
}
function enqueue(id, operation){
  const previous=chains.get(id)||Promise.resolve();
  const next=previous.catch(()=>{}).then(operation);
  chains.set(id,next);
  void next.finally(()=>{ if(chains.get(id)===next) chains.delete(id); }).catch(()=>{});
  return next;
}
function persist(t, base){
  if(MODE!=="ok"||!DB||!canWrite) return Promise.resolve(false);
  const prior=base??tasks.find(x=>x.id===t.id);
  putTask(t); redrawTasks();
  return enqueue(t.id,async()=>{
    try {
      await DB.saveTask(t,prior);
      if(!prior){
        if(t.copyFrom) await DB.copyAttachments(t.copyFrom,t.id);
        for(const item of pendingFiles.get(t.id)||[]) await DB.upload(t.id,item.blob,item.name,item.type,item.id);
        pendingFiles.delete(t.id);
        for(const comment of t.comments||[]) await DB.comment(t.id,comment);
      }
      await refreshTask(t.id);
      setStatus("Salvo · "+nowHM()); return true;
    } catch(error){
      try { await refreshTask(t.id); } catch {
        if(prior) putTask(prior); else tasks=tasks.filter(x=>x.id!==t.id);
      }
      redrawTasks(); reportError("Falha ao salvar a tarefa.",error); return false;
    }
  });
}
async function refreshTask(id){
  const fresh=await DB.getTask(id);
  if(fresh) putTask(fresh); else tasks=tasks.filter(t=>t.id!==id);
  redrawTasks();
  return fresh;
}
function moveTask(id,status,force){
  if(!canWrite) return;
  const t=tasks.find(x=>x.id===id); if(!t||t.status===status) return;
  const valid=colsFor(isOnb(t)?"onb":"all").some(c=>c.id===status); if(!valid) return;
  if(isOnb(t)&&status==="entregue"&&!force&&pendentes(t).length){ confirmEntrega(t,()=>moveTask(id,status,true)); return; }
  const n={...t,status,updatedAt:new Date().toISOString()};
  if(isOnb(t)){ n.etapaDesde=new Date().toISOString(); if(status==="entregue") n.doneAt=n.etapaDesde; else delete n.doneAt; persist(n); return; }
  if(status==="done") n.doneAt=new Date().toISOString(); else delete n.doneAt;
  if(status!=="waiting") n.aguardando="";
  persist(n);
}

function confirmEntrega(t,go){
  const m=$("#modal"); m.replaceChildren(); const pend=pendentes(t); draft=null;
  m.append(h("div",{class:"m-h"},h("h3",{id:"mTitle"},"Entregar "+(t.title||"cliente")+" ao operacional?"),h("button",{class:"btn ghost",type:"button","aria-label":"Fechar",onclick:closeScrim},"✕")),
    h("div",{class:"m-b"},h("div",{class:"field full"},h("p",{style:"margin:0"},"Ainda faltam "+pend.length+(pend.length>1?" itens":" item")+" da conferência antes da entrega:"),
      h("ul",{class:"pend"},pend.map(c=>h("li",null,c.t+" ("+((ONB_COLS.find(x=>x.id===c.etapa)||{}).name||"")+")"))))),
    h("div",{class:"m-f"},h("button",{class:"btn",type:"button",onclick:()=>{closeScrim();openTask(t.id);}},"Abrir checklist"),
      h("div",{style:"display:flex;gap:8px"},h("button",{class:"btn",type:"button",onclick:closeScrim},"Cancelar"),h("button",{class:"btn primary",type:"button",onclick:()=>{$("#scrim").classList.remove("open");go();}},"Entregar mesmo assim"))));
  openScrim();
}

/* ---------- modal de tarefa ---------- */
function newTask(status){
  if(MODE!=="ok"||!canWrite) return;
  draftBase=null;
  const s=view==="all"||!SETORES[view]?firstStd():view;
  if(s==="onb"){
    const st=ONB_COLS.some(c=>c.id===status)&&status!=="entregue"?status:ONB_COLS[0].id;
    draft={id:uid(),title:"",setor:"onb",cat:"Novo cliente",status:st,prio:"media",resps:myEmail()&&member(myEmail())?[myEmail()]:[],resp:"",insta:"",pacote:"",time:"",gestor:"",dataEntrada:todayStr(),contrato:"",orcamento:"",reuniaoData:"",reuniaoHora:"",reuniaoStatus:"",pagamento:"",procedimento:"",perfilStatus:"Pendente",linkDrive:"",linkTrello:"",desc:"",checklist:onbChecklist(),comments:[],anexos:[],createdAt:new Date().toISOString(),etapaDesde:new Date().toISOString(),createdBy:myName()};
    draftIsNew=true; renderModal(); openScrim(); setTimeout(()=>{const i=$("#fTitle"); i&&i.focus();},30); return;
  }
  draft={id:uid(),title:"",desc:"",setor:s,cat:SETORES[s].cats[0],status:COLS.some(c=>c.id===status)&&status!=="done"?status:COLS[0].id,prio:"media",prazo:"",hora:"",resps:[],resp:"",cliente:"",link:"",aguardando:"",checklist:[],comments:[],anexos:[],createdAt:new Date().toISOString(),createdBy:myName()};
  draftIsNew=true; renderModal(); openScrim(); setTimeout(()=>{const i=$("#fTitle"); i&&i.focus();},30);
}
function openTask(id){
  const t=tasks.find(x=>x.id===id); if(!t) return;
  draft=JSON.parse(JSON.stringify(t)); draft.resps=respsOf(draft).slice(); draft.hora=draft.hora||""; draft.checklist=draft.checklist||[]; draft.anexos=Array.isArray(draft.anexos)?draft.anexos:[]; draft.comments=draft.comments||[];
  draftBase=clone(draft); draftIsNew=false; renderModal(); openScrim();
}
function duplicate(){
  if(!draft||MODE!=="ok"||!canWrite) return;
  flush();
  const c=JSON.parse(JSON.stringify(draft));
  c.copyFrom=draft.id; c.id=uid(); c.title=(c.title||"")+" (cópia)";
  if(c.status==="done") c.status=COLS[0].id;
  delete c.doneAt; delete c.updatedAt; delete c.proxGerada; delete c.visivelEm;
  c.checklist=(c.checklist||[]).map(x=>Object.assign({t:x.t,done:false},x.etapa?{etapa:x.etapa}:{}));
  if(isOnb(c)){ c.status=ONB_COLS[0].id; c.etapaDesde=new Date().toISOString(); }
  c.comments=[]; c.createdAt=new Date().toISOString(); c.createdBy=myName();
  draft=c; draftBase=null; draftIsNew=true; renderModal();
  setTimeout(()=>{const i=$("#fTitle"); if(i){i.focus(); i.select();}},30);
}
function fmtSize(b){ return b>=1048576?(b/1048576).toFixed(1).replace(".",",")+" MB":Math.max(1,Math.round(b/1024))+" KB"; }
function kindOf(a){ return a.tipo||(/\.csv$/i.test(a.name||"")?"csv":"pdf"); }
async function toUtf8(f){
  const buf=await f.arrayBuffer();
  try{ return new TextDecoder("utf-8",{fatal:true}).decode(buf); }
  catch(e){ return new TextDecoder("windows-1252").decode(buf); }
}

async function fetchAsset(a){
  for(const files of pendingFiles.values()){
    const queued=files.find(file=>file.id===a.id);
    if(queued) return queued.blob;
  }
  return DB.openAttachment(a);
}
function saveFile(filename,blob){
  const url=URL.createObjectURL(blob);
  const a=h("a",{href:url,download:filename});
  a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function downloadAnx(a,btn){
  btn.disabled=true;
  try { saveFile(a.name||"arquivo."+kindOf(a),await fetchAsset(a)); }
  catch(error){ reportError("Não foi possível baixar o anexo.",error); }
  finally { if(btn.isConnected) btn.disabled=false; }
}
function loadScript(src){ return new Promise((ok,ko)=>{ const s=document.createElement("script"); s.src=src; s.onload=ok; s.onerror=()=>ko(new Error("script")); document.head.append(s); }); }
let pdfReady=null;
function ensurePdfJs(){
  if(!pdfReady) pdfReady=(async()=>{
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js");
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js");
    return window.pdfjsLib;
  })();
  return pdfReady;
}
function parseCsv(txt){
  const first=txt.split(/\r?\n/,1)[0]||"";
  const sep=(first.split(";").length>first.split(",").length)?";":(first.includes("\t")&&!first.includes(",")?"\t":",");
  const rows=[]; let row=[], cell="", q=false;
  for(let i=0;i<txt.length;i++){
    const ch=txt[i];
    if(q){ if(ch==='"'){ if(txt[i+1]==='"'){cell+='"';i++;} else q=false; } else cell+=ch; }
    else if(ch==='"') q=true;
    else if(ch===sep){ row.push(cell); cell=""; }
    else if(ch==="\n"||ch==="\r"){ if(ch==="\r"&&txt[i+1]==="\n") i++; row.push(cell); rows.push(row); row=[]; cell=""; }
    else cell+=ch;
  }
  if(cell!==""||row.length){ row.push(cell); rows.push(row); }
  return rows.filter(r=>r.some(c=>c.trim()!==""));
}
function closeViewer(){ $("#viewer").classList.remove("open"); $("#vBody").replaceChildren(); }
async function openViewer(a){
  const v=$("#viewer"), body=$("#vBody");
  $("#vName").textContent=a.name||"arquivo";
  const dl=$("#vDl"); dl.onclick=(e)=>downloadAnx(a,e.currentTarget);
  body.replaceChildren(h("div",{class:"hint",style:"padding:20px"},"Carregando arquivo…"));
  v.classList.add("open");
  try{
    const blob=await fetchAsset(a);
    if(kindOf(a)==="csv"){
      const rows=parseCsv(await blob.text()); const max=1000;
      const tbl=h("table",{class:"csv"});
      rows.slice(0,max).forEach((r,i)=>{ const tr=h("tr"); r.forEach(c=>tr.append(h(i===0?"th":"td",null,c))); tbl.append(tr); });
      body.replaceChildren(h("div",{class:"hint",style:"padding:8px 4px"},rows.length+" linhas"+(rows.length>max?" (mostrando as primeiras "+max+")":"")),h("div",{class:"tblwrap"},tbl));
    }else{
      const lib=await ensurePdfJs();
      const pdf=await lib.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false}).promise;
      body.replaceChildren(h("div",{class:"hint",style:"padding:8px 4px"},pdf.numPages+(pdf.numPages>1?" páginas":" página")));
      const w=Math.min(body.clientWidth-24,900);
      for(let p=1;p<=pdf.numPages;p++){
        if(!$("#viewer").classList.contains("open")) break;
        const page=await pdf.getPage(p); const vp0=page.getViewport({scale:1});
        const scale=(w/vp0.width)*(window.devicePixelRatio||1); const vp=page.getViewport({scale});
        const c=document.createElement("canvas"); c.width=vp.width; c.height=vp.height; c.style.width=w+"px"; c.className="pdfpage";
        body.append(c);
        await page.render({canvasContext:c.getContext("2d"),viewport:vp}).promise;
      }
    }
  }catch(e){
    body.replaceChildren(h("div",{class:"hint",style:"padding:20px"},"Não foi possível abrir este arquivo aqui. "+"Tente o botão Baixar."));
  }
}

function persistDraft(){
  if(draftIsNew||!draft||!canWrite) return;
  const next=clone(draft), before=draftBase;
  draftBase=next;
  void persist(next,before).then(ok=>{
    if(draft?.id===next.id && !ok && draftBase===next) draftBase=before;
    const label=$("#savedLbl");
    if(label&&draft?.id===next.id) label.textContent=ok?"Salvo":"Falha ao salvar";
  });
}
function touch(){
  if(draftIsNew||!canWrite) return;
  const label=$("#savedLbl"); if(label) label.textContent="Salvando…";
  clearTimeout(saveTimer);
  saveTimer=setTimeout(()=>{saveTimer=null;persistDraft();},600);
}
function flush(){
  if(saveTimer){clearTimeout(saveTimer);saveTimer=null;persistDraft();}
}
function openScrim(){ $("#scrim").classList.add("open"); }
function closeScrim(){
  flush();
  if(draftIsNew&&draft) pendingFiles.delete(draft.id);
  $("#scrim").classList.remove("open"); draft=null; draftBase=null; render();
}

function field(label,ctrl,full,id){ return h("div",{class:"field"+(full?" full":"")},h("label",{for:id},label),ctrl); }
function bind(el,key,after){ el.addEventListener(el.tagName==="SELECT"||el.type==="date"?"change":"input",()=>{ draft[key]=el.value; if(after) after(); touch(); }); return el; }

function notifyText(){
  const n=draft.resps.length===1?(nameOf(draft.resps[0]).split(" ")[0]||""):"pessoal";
  const st=(colsFor(isOnb(draft)?"onb":"all").find(c=>c.id===draft.status)||{}).name;
  return "Olá, "+n+"! Você foi marcado(a) em "+(isOnb(draft)?"um onboarding":"uma tarefa")+" do quadro operacional da GREAT.\n\n"+
    (isOnb(draft)?"Cliente: ":"Tarefa: ")+(draft.title||"(sem título)")+"\n"+
    "Setor: "+SETORES[draft.setor].name+(isOnb(draft)?(draft.pacote?" · "+draft.pacote:""):" · "+draft.cat)+"\n"+
    (draft.cliente?"Cliente: "+draft.cliente+"\n":"")+
    "Prioridade: "+(PRIOS[draft.prio]||PRIOS.media).n+"\n"+
    (draft.prazo?"Prazo: "+draft.prazo.split("-").reverse().join("/")+(draft.hora?" às "+draft.hora:"")+"\n":"")+
    (isOnb(draft)?"Etapa: ":"Status: ")+st+"\n\nAbra o quadro para ver os detalhes.";
}

function renderModal(){
  const m=$("#modal"); m.replaceChildren();
  const d=draft;
  const onb=isOnb(d);
  const title=bind(h("input",{id:"fTitle",class:"big",value:d.title,placeholder:onb?"Nome do Dr.(a). Ex.: Dra. Joana Kim":"Ex.: Subir campanha de WhatsApp – Dra. Joana"}),"title");
  const setor=h("select",{id:"fSetor"},Object.entries(SETORES).filter(([k])=>k!=="onb").map(([k,s])=>h("option",{value:k,selected:d.setor===k},s.name)));
  const cat=h("select",{id:"fCat"});
  const fillCats=()=>{ cat.replaceChildren(...SETORES[d.setor].cats.map(c=>h("option",{value:c,selected:d.cat===c},c))); if(!SETORES[d.setor].cats.includes(d.cat)){d.cat=SETORES[d.setor].cats[0];cat.value=d.cat;} };
  fillCats();
  bind(setor,"setor",fillCats); bind(cat,"cat");
  const status=bind(h("select",{id:"fStatus"},colsFor(onb?"onb":"all").map(c=>h("option",{value:c.id,selected:d.status===c.id},c.name))),"status",()=>{
    if(onb){ d.etapaDesde=new Date().toISOString(); if(d.status==="entregue") d.doneAt=d.etapaDesde; else delete d.doneAt; renderCk(); return; }
    if(d.status==="done") d.doneAt=new Date().toISOString(); else delete d.doneAt;
    waitWrap.hidden=d.status!=="waiting";
  });
  // recorrência
  // recorrência: em qualquer tarefa da série dá para mudar a regra (ela vale para a série inteira)
  const seriesModel=()=>d.serieId?tasks.find(t=>t.id===d.serieId):null;
  const isInst=!!d.serieId;
  let recDays=(()=>{ const m=seriesModel(); const arr=m?m.repetirDias:d.repetirDias; return Array.isArray(arr)?arr.slice():[]; })();
  if(!isInst) d.repetirDias=recDays.slice();
  function saveDays(arr){
    recDays=[...new Set(arr)].sort();
    const m=seriesModel();
    if(m){ persist({...JSON.parse(JSON.stringify(m)),repetirDias:recDays,updatedAt:new Date().toISOString()}); }
    else{
      if(d.serieId){ delete d.serieId; delete d.instancia; } // a original foi apagada: esta tarefa passa a ser a original
      d.repetirDias=recDays.slice(); touch();
    }
  }
  const recCk=h("input",{type:"checkbox",id:"fRec",checked:recDays.length>0});
  const recCal=h("div",{class:"rec-cal"});
  let calMonth=(()=>{ const f=recDays.filter(x=>x>=todayStr()).sort()[0]||todayStr(); const [y,m]=f.split("-").map(Number); return new Date(y,m-1,1); })();
  const WD=["D","S","T","Q","Q","S","S"];
  const MES=["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
  function setDays(arr){ saveDays(arr); renderCal(); }
  function renderCal(){
    recCal.replaceChildren();
    recCal.hidden=!recCk.checked;
    if(!recCk.checked) return;
    const y=calMonth.getFullYear(), m=calMonth.getMonth(), today=todayStr();
    const head=h("div",{class:"rc-h"},
      h("button",{class:"btn small",type:"button","aria-label":"Mês anterior",onclick:()=>{calMonth=new Date(y,m-1,1);renderCal();}},"‹"),
      h("b",null,MES[m]+" de "+y),
      h("button",{class:"btn small",type:"button","aria-label":"Próximo mês",onclick:()=>{calMonth=new Date(y,m+1,1);renderCal();}},"›"));
    const grid=h("div",{class:"rc-g"}); WD.forEach(w=>grid.append(h("span",{class:"rc-w"},w)));
    const first=new Date(y,m,1).getDay(), n=new Date(y,m+1,0).getDate();
    for(let i=0;i<first;i++) grid.append(h("span"));
    for(let day=1;day<=n;day++){
      const ds=dstr(new Date(y,m,day)), on=recDays.includes(ds), past=ds<today;
      grid.append(h("button",{type:"button",class:"rc-d"+(on?" on":"")+(ds===today?" today":""),disabled:past,"aria-pressed":String(on),
        onclick:()=>setDays(on?recDays.filter(x=>x!==ds):recDays.concat(ds))},day));
    }
    const bizMonth=()=>{ const out=[]; for(let day=1;day<=n;day++){ const dt=new Date(y,m,day), ds=dstr(dt); if(ds>=today&&dt.getDay()%6!==0) out.push(ds);} return out; };
    const sel=recDays.filter(x=>x>=today);
    recCal.append(head,grid,
      h("div",{class:"rc-a"},
        h("button",{class:"btn small",type:"button",onclick:()=>setDays(recDays.concat(bizMonth()))},"Marcar dias úteis do mês"),
        h("button",{class:"btn small",type:"button",onclick:()=>{ const pref=dstr(new Date(y,m,1)).slice(0,7); setDays(recDays.filter(x=>!x.startsWith(pref))); }},"Limpar este mês")),
      h("div",{class:"hint"},sel.length?(sel.length+(sel.length>1?" dias marcados: ":" dia marcado: ")+sel.slice(0,12).map(x=>x.slice(8)+"/"+x.slice(5,7)).join(", ")+(sel.length>12?"…":"")):"Clique nos dias em que a tarefa deve aparecer."),
      isInst?h("div",{class:"hint"},"A mudança vale para todas as próximas tarefas desta recorrência."):null);
  }
  recCk.addEventListener("change",()=>{ if(!recCk.checked) saveDays([]); renderCal(); });
  if(!onb) renderCal();
  const fixaBox=onb?null:h("div",{class:"rec-box"},h("label",{class:"fixa-box",for:"fRec"},recCk,h("span",null,h("b",null,"Tarefa recorrente"),h("span",{class:"hint"},isInst&&d.instancia?" · ocorrência de "+d.instancia.split("-").reverse().join("/")+". Altere os dias abaixo quando quiser":" · escolha no calendário os dias em que ela deve se repetir"))),recCal);
  const prio=bind(h("select",{id:"fPrio2"},Object.entries(PRIOS).map(([k,p])=>h("option",{value:k,selected:d.prio===k},p.n))),"prio");
  const prazo=bind(h("input",{id:"fPrazo",type:"date",value:d.prazo}),"prazo");
  const hora=h("input",{id:"fHora",type:"time",value:d.hora||""});
  hora.addEventListener("change",()=>{ d.hora=hora.value; touch(); });
  const prazoBox=h("div",{class:"dt"},prazo,hora);
  const resp=h("div",{class:"people",id:"fResp2",role:"group","aria-label":"Responsáveis"});
  function renderPeople(){
    resp.replaceChildren();
    const all=team.map(t=>t.email); d.resps.forEach(e=>{ if(!all.includes(e)) all.push(e); });
    all.forEach(e=>{
      const on=d.resps.includes(e);
      resp.append(h("button",{type:"button",class:"person","aria-pressed":String(on),onclick:()=>{
        d.resps=on?d.resps.filter(x=>x!==e):d.resps.concat(e); d.resp=d.resps[0]||""; renderPeople(); renderNotify(); touch(); }},
        h("span",{class:"av"},initials(nameOf(e))),nameOf(e)));
    });
  }
  renderPeople();
  const cliente=bind(h("input",{id:"fCliente",value:d.cliente,placeholder:"Nome do Dr.(a)"}),"cliente");
  const link=bind(h("input",{id:"fLink",value:d.link,placeholder:"Link da campanha, planilha, Drive ou Trello"}),"link",()=>renderLink());
  const linkOpen=h("div",{class:"hint",id:"linkOpen"});
  function renderLink(){ linkOpen.replaceChildren(); if(/^https?:\/\//i.test(d.link||"")) linkOpen.append(h("a",{href:d.link,target:"_blank",rel:"noopener"},"Abrir link")); }
  renderLink();
  const wait=bind(h("select",{id:"fWait"},WAIT_OPTS.map(o=>h("option",{value:o,selected:(d.aguardando||"")===o},o||"Selecione"))),"aguardando");
  const waitWrap=field("Aguardando quem?",wait,false,"fWait"); waitWrap.hidden=d.status!=="waiting";
  const desc=bind(h("textarea",{id:"fDesc",placeholder:"O que precisa ser feito, contexto, observações"},d.desc||""),"desc");

  const notify=h("div",{class:"notify",id:"notify"});
  function renderNotify(){
    notify.replaceChildren();
    if(!d.resps.length){ notify.hidden=true; return; }
    notify.hidden=false;
    const copyBtn=h("button",{class:"btn small",type:"button",onclick:async()=>{ try{ await navigator.clipboard.writeText(notifyText()); copyBtn.textContent="Aviso copiado"; }catch(e){ copyBtn.textContent="Não foi possível copiar"; } setTimeout(()=>copyBtn.textContent="Copiar aviso",2000); }},"Copiar aviso");
    const subj=(isOnb(draft)?"Onboarding: ":"Nova tarefa: ")+(d.title||"");
    notify.append(h("span",null,(d.resps.length>1?"Responsáveis: ":"Responsável: "),h("span",{class:"addr"},d.resps.map(nameOf).join(", "))),
      h("span",{class:"spacer"}),copyBtn,
      d.resps.some(e=>member(e)?.mail)&&h("a",{class:"btn small",href:"mailto:"+d.resps.map(e=>member(e)?.mail).filter(Boolean).map(encodeURIComponent).join(",")+"?subject="+encodeURIComponent(subj)+"&body="+encodeURIComponent(notifyText())},"Abrir e-mail"));
  }
  renderNotify();

  // checklist
  const ckBox=h("div",{class:"check"});
  function renderCk(){
    ckBox.replaceChildren();
    let lastG=null;
    d.checklist.forEach((c,i)=>{
      if(onb&&c.etapa!==lastG){ lastG=c.etapa; const col=ONB_COLS.find(x=>x.id===c.etapa); const grp=d.checklist.filter(x=>x.etapa===c.etapa);
        ckBox.append(h("div",{class:"ck-g"+(c.etapa===d.status?" cur":"")},((col&&col.name)||"Outros")+" · "+grp.filter(x=>x.done).length+"/"+grp.length+(c.etapa===d.status?" · etapa atual":""))); }
      const cb=h("input",{type:"checkbox",id:"ck"+i,checked:c.done,onchange:()=>{if(draftIsNew){c.done=cb.checked;renderCk();}else void changeChecklist("marcar",{...c,done:cb.checked},i);}});
      ckBox.append(h("div",{class:"ck"+(c.done?" done":"")},cb,h("span",null,c.t),h("button",{class:"btn ghost small",type:"button","aria-label":"Remover item",onclick:()=>{if(draftIsNew){d.checklist.splice(i,1);renderCk();}else void changeChecklist("remover",c,i);}},"Remover")));
    });
    if(!d.checklist.length) ckBox.append(h("div",{class:"hint"},"Quebre a tarefa em etapas. Ex.: subir campanha → conferir criativos → enviar print no grupo."));
  }
  renderCk();
  const ckIn=h("input",{id:"ckNew",placeholder:"Nova etapa",onkeydown:e=>{if(e.key==="Enter"){e.preventDefault();addCk();}}});
  function addCk(){ const v=ckIn.value.trim(); if(!v) return;
    if(!draftIsNew){ckIn.value="";void changeChecklist("adicionar",{t:v});return;}
    if(onb){ const it={t:v,done:false,etapa:d.status}; let k=-1; d.checklist.forEach((x,i)=>{ if(x.etapa===d.status) k=i; }); if(k<0) d.checklist.push(it); else d.checklist.splice(k+1,0,it); }
    else d.checklist.push({t:v,done:false}); ckIn.value=""; renderCk(); touch(); ckIn.focus(); }


  async function changeChecklist(action,item,index){
    if(!canWrite) return;
    flush();
    try{
      const items=await enqueue(d.id,()=>DB.editChecklist(d.id,action,item,index));
      d.checklist=items; renderCk(); await refreshTask(d.id);
    }catch(error){ renderCk(); reportError("Falha ao alterar o checklist.",error); }
  }

  // anexos (PDF e CSV)
  const anxBox=h("div",{class:"anexos"});
  const anxMsg=h("div",{class:"hint",id:"anxMsg"});
  function renderAnx(){
    anxBox.replaceChildren();
    d.anexos.forEach((a,i)=>{
      let armed=false;
      const k=kindOf(a);
      const rm=h("button",{class:"btn ghost small",type:"button",onclick:async()=>{
        if(!armed){ armed=true; rm.textContent="Confirmar remoção"; setTimeout(()=>{armed=false; if(rm.isConnected) rm.textContent="Remover";},4000); return; }

        try {
          if(draftIsNew) pendingFiles.set(d.id,(pendingFiles.get(d.id)||[]).filter(file=>file.id!==a.id));
          else await DB.removeAttachment(a.id);
          d.anexos=d.anexos.filter(item=>item.id!==a.id); renderAnx();
          if(!draftIsNew) await refreshTask(d.id);
        }catch(error){ reportError("Falha ao remover o anexo.",error); } }},"Remover");
      anxBox.append(h("div",{class:"anx"},
        h("span",{class:"ftype "+k},k.toUpperCase()),
        h("div",{class:"anx-i"},h("button",{class:"linkbtn",type:"button",onclick:()=>openViewer(a)},a.name||"arquivo"),
          h("div",{class:"hint"},[fmtSize(a.size||0),a.by,a.at?new Date(a.at).toLocaleDateString("pt-BR"):""].filter(Boolean).join(" · "))),
        h("button",{class:"btn small",type:"button",onclick:()=>openViewer(a)},"Abrir"),
        h("button",{class:"btn small",type:"button",onclick:(e)=>downloadAnx(a,e.currentTarget)},"Baixar"),rm));
    });
    if(!d.anexos.length) anxBox.append(h("div",{class:"hint"},"Nenhum arquivo anexado."));
  }
  renderAnx();
  const fileIn=h("input",{type:"file",id:"anxFile",accept:"application/pdf,.pdf,text/csv,.csv",multiple:true,hidden:true});
  const anxBtn=h("button",{class:"btn",type:"button",onclick:()=>fileIn.click()},"+ Anexar PDF ou CSV");
  if(!canWrite) anxBtn.disabled=true;
  fileIn.addEventListener("change",async()=>{
    const files=[...fileIn.files]; fileIn.value="";
    for(const f of files){
      const isPdf=/\.pdf$/i.test(f.name)||f.type==="application/pdf";
      const isCsv=/\.csv$/i.test(f.name)||/csv/i.test(f.type);
      if(!isPdf&&!isCsv){ anxMsg.textContent="“"+f.name+"” não é PDF nem CSV."; continue; }
      if(f.size>20*1048576){ anxMsg.textContent="“"+f.name+"” passa de 20 MB, o limite por arquivo."; continue; }
      anxBtn.disabled=true; anxMsg.textContent="Enviando "+f.name+"…";
      try{
        let blob=f, type="application/pdf";
        if(isCsv){ type="text/csv"; blob=new Blob([await toUtf8(f)],{type:"text/csv"}); }

const id=crypto.randomUUID();
        if(draftIsNew){
          pendingFiles.set(d.id,[...(pendingFiles.get(d.id)||[]),{id,blob,name:f.name,type}]);
          d.anexos.push({id,name:f.name,tipo:isCsv?"csv":"pdf",size:blob.size,by:myName(),at:new Date().toISOString()});
        }else{
          d.anexos.push(await DB.upload(d.id,blob,f.name,type,id));
          await refreshTask(d.id);
        }
        renderAnx(); anxMsg.textContent=draftIsNew?"Anexado. Clique em “"+(onb?"Criar cliente":"Criar tarefa")+"” para salvar.":"Anexado e salvo.";
      }catch(e){
        const c=e&&e.code;
        anxMsg.textContent=c==="too_large"?"Arquivo grande demais (limite de 20 MB).":c==="quota_or_state"?"O espaço de anexos do quadro está cheio.":c==="unsupported_type"?"Esse arquivo não é um PDF ou CSV válido.":"Não foi possível anexar ("+(c||"erro")+"). Tente de novo.";
      }
      anxBtn.disabled=false;
    }
  });

  // comentários
  const cmBox=h("div",{class:"comments"});
  function renderCm(){
    cmBox.replaceChildren();
    d.comments.slice().reverse().forEach(c=>{
      const dt=new Date(c.at); const when=isNaN(dt)?"":dt.toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
      cmBox.append(h("div",{class:"cm"},h("div",{class:"who"},h("b",null,c.by||"Alguém")," · "+when),h("div",{class:"txt"},c.text)));
    });
    if(!d.comments.length) cmBox.append(h("div",{class:"hint"},"Nenhum comentário."));
  }
  renderCm();
  const cmIn=h("input",{id:"cmNew",placeholder:"Escreva um comentário e pressione Enter",onkeydown:e=>{if(e.key==="Enter"){e.preventDefault();addCm();}}});

  async function addCm(){
    const v=cmIn.value.trim();
    if(!v||!canWrite) return;
    const comment={id:crypto.randomUUID(),by:myName(),text:v,at:new Date().toISOString()};
    cmIn.value="";
    if(draftIsNew){d.comments.push(comment);renderCm();return;}
    try{
      await DB.comment(d.id,comment);
      const fresh=await refreshTask(d.id); if(fresh) d.comments=fresh.comments;
      renderCm();
    }catch(error){
      if(!cmIn.value) cmIn.value=v;
      reportError("Falha ao salvar o comentário.",error);
    }
  }

  // rodapé
  let delArmed=false;
  const delBtn=h("button",{class:"btn danger",type:"button",onclick:async()=>{
    if(!delArmed){ delArmed=true; delBtn.textContent="Confirmar exclusão"; setTimeout(()=>{delArmed=false; if(delBtn.isConnected) delBtn.textContent="Excluir tarefa";},4000); return; }

    const id=d.id; clearTimeout(saveTimer); saveTimer=null;
    try{
      await enqueue(id,()=>DB.deleteTask(id));
      tasks=tasks.filter(x=>x.id!==id); closeScrim();
    }catch(error){ reportError("Falha ao excluir.",error); }
  }},"Excluir tarefa");
  const dupBtn=h("button",{class:"btn",type:"button",onclick:()=>duplicate()},"Duplicar tarefa");
  const footL=!canWrite?h("span",{class:"hint"},"Somente leitura"):draftIsNew?h("span",{class:"hint"},"Criada por "+myName()):h("div",{style:"display:flex;gap:10px;align-items:center;flex-wrap:wrap"},dupBtn,delBtn,h("span",{class:"saved",id:"savedLbl"},"Salvo automaticamente"));
  const footR=canWrite&&draftIsNew
    ? h("div",{style:"display:flex;gap:8px"},h("button",{class:"btn",type:"button",onclick:closeScrim},"Cancelar"),
        h("button",{class:"btn primary",type:"button",onclick:async e=>{ if(!draft.title.trim()){ title.focus(); title.placeholder=onb?"Informe o nome do Dr.(a)":"Dê um título à tarefa"; return; } const t={...JSON.parse(JSON.stringify(draft)),updatedAt:new Date().toISOString()};
const button=e.currentTarget;button.disabled=true;
          if(await persist(t)){draftIsNew=false;closeScrim();}
          else if(button.isConnected) button.disabled=false; }},onb?"Criar cliente":"Criar tarefa"))
    : h("button",{class:"btn primary",type:"button",onclick:closeScrim},"Fechar");

  let body;
  if(onb){
    const inp=(id,key,attrs)=>bind(h("input",Object.assign({id,value:d[key]||""},attrs||{})),key);
    const sel=(id,key,opts,ph)=>bind(h("select",{id},h("option",{value:""},ph||"Selecione"),opts.map(o=>h("option",{value:o,selected:d[key]===o},o))),key);
    const roles=h("div",{class:"roles"});
    const renderRoles=()=>{ roles.replaceChildren(); const r=PACOTES[d.pacote]; roles.hidden=!r; if(r) roles.append(h("b",null,"Equipe do grupo ("+d.pacote+"): "),r.join(" · ")); };
    renderRoles();
    const pac=sel("fPac2","pacote",Object.keys(PACOTES),"Selecione o pacote"); pac.addEventListener("change",renderRoles);
    const rTime=h("div",{class:"dt"},inp("fReuData","reuniaoData",{type:"date"}),(()=>{ const x=h("input",{id:"fReuHora",type:"time",value:d.reuniaoHora||""}); x.addEventListener("change",()=>{d.reuniaoHora=x.value;touch();}); return x; })());
    const lnk=(id,key,ph)=>{ const w=h("div",{class:"hint"}); const i=bind(h("input",{id,value:d[key]||"",placeholder:ph}),key,()=>rl()); const rl=()=>{ w.replaceChildren(); if(/^https:\/\//i.test(d[key]||"")) w.append(h("a",{href:d[key],target:"_blank",rel:"noopener"},"Abrir link")); }; rl(); return [i,w]; };
    const [dr,drw]=lnk("fDrive","linkDrive","Link da pasta do cliente no Drive"), [tr,trw]=lnk("fTrello","linkTrello","Link do cartão no Trello");
    body=h("div",{class:"m-b"},
      field("Nome do Dr.(a)",title,true,"fTitle"),
      field("@ do Instagram",inp("fInsta","insta",{placeholder:"@dra.exemplo"}),false,"fInsta"), field("Etapa",status,false,"fStatus"),
      field("Pacote contratado",pac,false,"fPac2"), field("Time",sel("fTime2","time",TIMES),false,"fTime2"), roles,
      h("div",{class:"field"},h("label",null,"Head / responsáveis"),resp), field("Gestor de tráfego responsável",inp("fGestor","gestor",{placeholder:"Nome do gestor"}),false,"fGestor"),
      notify,
      field("Data de entrada",inp("fEntrada","dataEntrada",{type:"date"}),false,"fEntrada"), field("Período do contrato",inp("fContrato","contrato",{placeholder:"Ex.: 6 meses"}),false,"fContrato"),
      field("Orçamento de tráfego",inp("fOrc","orcamento",{placeholder:"Ex.: R$ 3.000/mês"}),false,"fOrc"), field("Forma de pagamento (conta de anúncios)",sel("fPag","pagamento",["Pix","Boleto","Cartão"]),false,"fPag"),
      field("Reunião de onboarding (data e horário)",rTime,false,"fReuData"), field("Status da reunião",sel("fReuSt","reuniaoStatus",["Marcada","Realizada","Não realizada"]),false,"fReuSt"),
      field("Procedimento foco",inp("fProc","procedimento",{placeholder:"Definido pelo Head no planejamento"}),false,"fProc"), field("Estruturação do perfil",sel("fPerfil","perfilStatus",["Pendente","Concluído","Perfil não alinhável"]),false,"fPerfil"),
      h("div",{class:"field"},h("label",{for:"fDrive"},"Drive do cliente"),dr,drw), h("div",{class:"field"},h("label",{for:"fTrello"},"Cartão no Trello"),tr,trw),
      field("Observações",desc,true,"fDesc"),
      h("div",{class:"section-t"},"Checklist do onboarding"), ckBox,
      h("div",{class:"row"},ckIn,h("button",{class:"btn",type:"button",onclick:addCk},"Adicionar")),
      h("div",{class:"section-t"},"Anexos (briefing, prints)",anxBtn), fileIn, anxBox, h("div",{class:"row"},anxMsg),
      h("div",{class:"section-t"},"Comentários"),
      h("div",{class:"row"},cmIn,h("button",{class:"btn",type:"button",onclick:addCm},"Comentar")),
      cmBox);
  }
  m.append(
    h("div",{class:"m-h"},h("h3",{id:"mTitle"},onb?(draftIsNew?"Novo cliente em onboarding":"Onboarding"):draftIsNew?(/\(cópia\)$/.test(d.title||"")?"Cópia da tarefa":"Nova tarefa"):"Tarefa"),h("button",{class:"btn ghost",type:"button","aria-label":"Fechar",onclick:closeScrim},"✕")),
    body||h("div",{class:"m-b"},
      field("Título",title,true,"fTitle"),
      field("Setor",setor,false,"fSetor"), field("Categoria",cat,false,"fCat"),
      fixaBox, field("Coluna",status,false,"fStatus"), field("Prioridade",prio,false,"fPrio2"),
      field("Prazo (data e horário)",prazoBox,false,"fPrazo"), h("div",{class:"field"},h("label",null,"Responsáveis"),resp),
      notify,
      field("Cliente (doutora)",cliente,false,"fCliente"), waitWrap,
      h("div",{class:"field full"},h("label",{for:"fLink"},"Link do documento"),link,linkOpen),
      field("Descrição",desc,true,"fDesc"),
      h("div",{class:"section-t"},"Checklist"), ckBox,
      h("div",{class:"row"},ckIn,h("button",{class:"btn",type:"button",onclick:addCk},"Adicionar")),
      h("div",{class:"section-t"},"Anexos (PDF e CSV)",anxBtn), fileIn, anxBox, h("div",{class:"row"},anxMsg),
      h("div",{class:"section-t"},"Comentários"),
      h("div",{class:"row"},cmIn,h("button",{class:"btn",type:"button",onclick:addCm},"Comentar")),
      cmBox),
    h("div",{class:"m-f"},footL,footR));

  if(!canWrite){
    for(const element of m.querySelectorAll(".m-b input,.m-b select,.m-b textarea,.m-b button")){
      if(element.tagName==="BUTTON"&&["Abrir","Baixar","Copiar aviso"].includes(element.textContent)) continue;
      if(element.classList.contains("linkbtn")) continue;
      element.disabled=true;
    }
  }
  if(onb) ckIn.placeholder="Novo item na etapa atual";
  if(!team.length) resp.append(h("div",{class:"hint"},"Cadastre a equipe no botão Equipe para marcar responsáveis."));
}

/* ---------- modal de abas e colunas ---------- */
function openBoardCfg(){
  if(MODE!=="ok"||!canWrite) return;
  flush(); draft=null; const W=clone(CFG); const m=$("#modal");
  const err=h("div",{class:"hint",style:"grid-column:1/-1;color:var(--crit)"});
  const used=id=>tasks.filter(t=>t.setor===id).length;
  const usedCol=(key,id)=>tasks.filter(t=>(key==="onbCols"?isOnb(t):!isOnb(t))&&t.status===id).length;
  const mv=(arr,i,d,lockLast)=>{ const j=i+d; if(j<0||j>=arr.length||(lockLast&&(j===arr.length-1||i===arr.length-1))) return; [arr[i],arr[j]]=[arr[j],arr[i]]; draw(); };
  const tabsBox=h("div",{style:"display:contents"}), colsBox=h("div",{style:"display:contents"}), onbBox=h("div",{style:"display:contents"});
  function drawTabs(){
    tabsBox.replaceChildren();
    W.tabs.forEach((t,i)=>{
      const nm=h("input",{value:t.name,"aria-label":"Nome da aba",oninput:e=>{t.name=e.target.value;}});
      const cats=t.id==="onb"?h("span",{class:"hint cats"},"Aba de onboarding (cards de clientes)"):h("input",{class:"cats",value:t.cats.join(", "),placeholder:"Categorias separadas por vírgula","aria-label":"Categorias da aba",oninput:e=>{t.cats=e.target.value.split(",").map(x=>x.trim()).filter(Boolean);}});
      const del=h("button",{class:"btn ghost small",type:"button",onclick:()=>{ const n=used(t.id); if(n){ err.textContent="A aba “"+t.name+"” tem "+n+(n>1?" tarefas":" tarefa")+". Mova ou exclua antes de remover a aba."; return; } if(W.tabs.length<=1){ err.textContent="O quadro precisa de pelo menos uma aba."; return; } W.tabs.splice(i,1); err.textContent=""; draw(); }},"Excluir");
      tabsBox.append(h("div",{class:"cfg-row"},nm,cats,
        h("button",{class:"btn small",type:"button","aria-label":"Subir",onclick:()=>mv(W.tabs,i,-1)},"↑"),h("button",{class:"btn small",type:"button","aria-label":"Descer",onclick:()=>mv(W.tabs,i,1)},"↓"),del));
    });
    const nIn=h("input",{placeholder:"Nome da nova aba","aria-label":"Nome da nova aba"});
    const add=()=>{ const v=nIn.value.trim(); if(!v) return; W.tabs.push({id:"a"+Date.now().toString(36),name:v,cats:["Geral","Outros"]}); draw(); };
    nIn.addEventListener("keydown",e=>{ if(e.key==="Enter"){e.preventDefault();add();} });
    tabsBox.append(h("div",{class:"row"},nIn,h("button",{class:"btn",type:"button",onclick:add},"Adicionar aba")));
  }
  function drawCols(box,key){
    box.replaceChildren(); const arr=W[key];
    arr.forEach((c,i)=>{
      const fin=FINAL_IDS.includes(c.id);
      const nm=h("input",{value:c.name,"aria-label":"Nome da coluna",oninput:e=>{c.name=e.target.value;}});
      box.append(h("div",{class:"cfg-row c"},nm,
        fin?h("span",{class:"lock"},"Coluna final"):h("button",{class:"btn small",type:"button","aria-label":"Subir",onclick:()=>mv(arr,i,-1,true)},"↑"),
        fin?h("span"):h("button",{class:"btn small",type:"button","aria-label":"Descer",onclick:()=>mv(arr,i,1,true)},"↓"),
        fin?h("span"):h("button",{class:"btn ghost small",type:"button",onclick:()=>{ if(arr.length<=2){ err.textContent="Mantenha pelo menos duas colunas."; return; } arr.splice(i,1); err.textContent=""; draw(); }},"Excluir")));
    });
    const nIn=h("input",{placeholder:"Nome da nova coluna","aria-label":"Nome da nova coluna"});
    const add=()=>{ const v=nIn.value.trim(); if(!v) return; arr.splice(arr.length-1,0,{id:"c"+Date.now().toString(36)+Math.random().toString(36).slice(2,4),name:v}); draw(); };
    nIn.addEventListener("keydown",e=>{ if(e.key==="Enter"){e.preventDefault();add();} });
    box.append(h("div",{class:"row"},nIn,h("button",{class:"btn",type:"button",onclick:add},"Adicionar coluna")));
  }
  function draw(){ drawTabs(); drawCols(colsBox,"cols"); drawCols(onbBox,"onbCols"); }
  draw();
  const save=()=>{
    const lost=CFG.tabs.filter(t=>!W.tabs.some(x=>x.id===t.id)&&used(t.id));
    if(lost.length){ err.textContent="Não dá para remover “"+lost.map(t=>t.name).join("”, “")+"”: ainda há tarefas nessa aba. Mova ou exclua as tarefas antes."; return; }
    if(!W.tabs.length){ err.textContent="O quadro precisa de pelo menos uma aba."; return; }
    W.tabs.forEach(t=>{ t.name=t.name.trim()||"Aba"; }); ["cols","onbCols"].forEach(k=>W[k].forEach(c=>{ c.name=c.name.trim()||"Sem nome"; }));
    $("#scrim").classList.remove("open"); void saveCfg(W);
  };
  m.replaceChildren(
    h("div",{class:"m-h"},h("h3",{id:"mTitle"},"Editar abas e colunas"),h("button",{class:"btn ghost",type:"button","aria-label":"Fechar",onclick:closeScrim},"✕")),
    h("div",{class:"m-b"},
      h("div",{class:"section-t"},"Abas"), tabsBox,
      h("div",{class:"section-t"},"Colunas das abas de tarefas"), colsBox,
      h("div",{class:"section-t"},"Colunas do Onboarding"), onbBox,
      h("div",{class:"hint",style:"grid-column:1/-1"},"Excluir uma coluna leva os cards dela para a primeira coluna. A coluna final (Concluído / Entregue) pode ser renomeada, mas não excluída. Também dá para renomear clicando no nome da coluna no quadro."),
      err),
    h("div",{class:"m-f"},h("button",{class:"btn",type:"button",onclick:()=>{ W.tabs=clone(DEFAULT_CFG.tabs); W.cols=clone(DEFAULT_CFG.cols); W.onbCols=clone(DEFAULT_CFG.onbCols); err.textContent="Padrão restaurado. Clique em Salvar para aplicar."; draw(); }},"Restaurar padrão"),
      h("div",{style:"display:flex;gap:8px"},h("button",{class:"btn",type:"button",onclick:closeScrim},"Cancelar"),h("button",{class:"btn primary",type:"button",onclick:save},"Salvar"))));
  openScrim();
}

/* ---------- modal de equipe ---------- */
function openTeam(){
  if(MODE!=="ok"||!canWrite) return;
  draft=null; const m=$("#modal"); m.replaceChildren();
  const list=h("div",{class:"team-list"});
  function renderList(){
    list.replaceChildren();
    if(!team.length) list.append(h("div",{class:"hint"},"Nenhuma pessoa cadastrada. Adicione o nome e sobrenome de cada integrante do operacional."));
    team.forEach((p,i)=>{
      const open=tasks.filter(t=>respsOf(t).includes(p.email)&&!FINAL_IDS.includes(t.status)).length;
      list.append(h("div",{class:"tm"},h("span",{class:"av"},initials(p.name)),
        h("div",null,h("div",{style:"font-weight:600"},p.name),p.mail?h("div",{class:"em"},p.mail):null),
        h("span",{class:"tag st"},open?open+(open>1?" abertas":" aberta"):"Sem tarefas"),
        h("button",{class:"btn ghost small",type:"button",onclick:async()=>{ if(open&&!confirmArm[i]){ confirmArm[i]=true; renderList(); return; } try{await DB.removeMember(p.email);await refreshTeam();confirmArm.length=0;renderList();}catch(error){reportError("Falha ao remover o membro.",error);} }},
          confirmArm[i]?"Remover mesmo ("+open+" abertas)":"Remover")));
    });
  }
  const confirmArm=[];
  const nm=h("input",{id:"tmName",placeholder:"Nome e sobrenome","aria-label":"Nome e sobrenome"});
  const err=h("div",{class:"hint",style:"grid-column:1/-1;color:var(--crit)"});
  const add=async()=>{
    const n=nm.value.trim().replace(/\s+/g," ");
    if(!n){ err.textContent="Escreva o nome e o sobrenome."; return; }
    if(team.some(p=>(p.name||"").toLowerCase()===n.toLowerCase())){ err.textContent="Essa pessoa já está na equipe."; return; }
    err.textContent=""; try{await DB.addMember(n);await refreshTeam();nm.value="";renderList();nm.focus();}catch(error){reportError("Falha ao adicionar o membro.",error);}
  };
  nm.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();add();}});
  renderList();
  m.append(
    h("div",{class:"m-h"},h("h3",{id:"mTitle"},"Equipe do operacional"),h("button",{class:"btn ghost",type:"button","aria-label":"Fechar",onclick:closeScrim},"✕")),
    h("div",{class:"m-b"},list,
      h("div",{class:"section-t"},"Adicionar pessoa"),
      h("div",{class:"team-add"},nm,h("button",{class:"btn primary",type:"button",onclick:add},"Adicionar")),err,
      h("div",{class:"hint",style:"grid-column:1/-1"},"Cadastre os responsáveis aqui. Os convites de acesso e as permissões são gerenciados no Supabase.")),
    h("div",{class:"m-f"},h("span"),h("button",{class:"btn primary",type:"button",onclick:closeScrim},"Fechar")));
  openScrim();
}

/* ---------- eventos ---------- */
$("#newBtn").addEventListener("click",()=>newTask(null));
$("#cfgBtn").addEventListener("click",openBoardCfg);
$("#teamBtn").addEventListener("click",openTeam);
$("#q").addEventListener("input",e=>{F.q=e.target.value;renderBoard();});
$("#fResp").addEventListener("change",e=>{F.resp=e.target.value;renderBoard();});
$("#fPrio").addEventListener("change",e=>{F.prio=e.target.value;renderBoard();});
$("#fTime").addEventListener("change",e=>{F.time=e.target.value;renderBoard();});
$("#fPac").addEventListener("change",e=>{F.pac=e.target.value;renderBoard();});
$("#fMine").addEventListener("click",()=>{ if(!myEmail()){ $("#meSel").focus(); banner("Selecione seu nome em “Você” para ver suas tarefas."); return; } banner(""); F.mine=!F.mine; render(); });
$("#fLate").addEventListener("click",()=>{F.late=!F.late; if(F.late)F.today=false; render();});
$("#fToday").addEventListener("click",()=>{F.today=!F.today; if(F.today)F.late=false; render();});
$("#meSel").addEventListener("change",e=>{ ls("great-op-me",e.target.value); banner(""); render(); });
$("#vClose").addEventListener("click",closeViewer);
$("#viewer").addEventListener("click",e=>{ if(e.target.id==="viewer") closeViewer(); });
$("#scrim").addEventListener("click",e=>{ if(e.target.id==="scrim") closeScrim(); });
document.addEventListener("keydown",e=>{ if(e.key==="Escape"&&$("#viewer").classList.contains("open")){ closeViewer(); return; } if(e.key==="Escape"&&$("#scrim").classList.contains("open")) closeScrim(); });

setInterval(()=>{ if(MODE==="ok"&&!$("#scrim").classList.contains("open")) render(); },60000);
view=ls("great-op-view")||"onb"; if(!TABS.some(x=>x[0]===view)) view="onb";
let teamLink=new URLSearchParams(location.hash.slice(1)).get("acesso");
let openingTeamLink=false;
let teamLinkError="";
render();

function loginPanel(){
  if(MODE==="loading") return h("section",{class:"gate"},h("h2",null,"Carregando tarefas…"));
  if(!client) return h("section",{class:"gate"},h("h2",null,"Conexão do Quadro Operacional pendente"),
    h("p",null,"O endereço e a chave publicável do Supabase precisam ser configurados para liberar o login."));
  if(profile) return h("section",{class:"gate"},h("h2",null,"Não foi possível carregar o quadro"),
    h("button",{class:"btn",type:"button",onclick:()=>{activeUser=null;void connect(session);}},"Tentar novamente"));

  return h("section",{class:"gate"},h("h2",null,"Acesso ao Quadro Operacional"),
    h("p",{role:"status"},teamLinkError||"Abra o link privado compartilhado com a equipe."),
    teamLink&&teamLinkError&&h("button",{class:"btn",type:"button",onclick:openTeamLink},"Tentar novamente"));
}

async function openTeamLink(){
  if(!teamLink||openingTeamLink) return;
  openingTeamLink=true; teamLinkError=""; MODE="loading";
  setStatus("Abrindo o quadro da equipe…"); render();
  let nextSession;
  try{
    const reply=await fetch("/api/operacional-acesso",{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:teamLink})
    });
    const result=await reply.json();
    if(!reply.ok) throw new Error(result.error);
    const {data,error}=await client.auth.setSession(result);
    if(error||!data.session) throw new Error("Não foi possível iniciar a sessão neste navegador.");
    nextSession=data.session;
    teamLink=null;
    history.replaceState(history.state,"",location.pathname+location.search);
  }catch(error){
    teamLinkError=error instanceof TypeError?"A conexão falhou. Tente novamente.":error.message;
    MODE="login"; setStatus("Acesso indisponível",true); render();
  }finally{
    openingTeamLink=false;
  }
  if(nextSession) await connect(nextSession);
}

let dispose=null, activeUser=null, session=null, connectionVersion=0;
const refreshIds=new Set();
let refreshTimer=null;

async function refreshTeam(){
  allTeam=await DB.listTeam();
  team=allTeam.filter(m=>m.active);
  redrawTasks();
}

function queueRefresh(table,event){
  if(table==="board_config"||table==="team_members"){
    const refresh=table==="team_members"?refreshTeam():DB.config().then(config=>{applyCfg(config);redrawTasks();});
    void refresh.catch(error=>reportError("Falha na sincronização.",error));
    return;
  }
  const id=table==="tasks"?(event.new.id??event.old.id)
    :(event.new.task_id??event.old.task_id??tasks.find(t=>
      (table==="task_comments"?t.comments:t.anexos)?.some(item=>item.id===event.old.id))?.id);
  if(!id) return;
  refreshIds.add(id);
  clearTimeout(refreshTimer);
  refreshTimer=setTimeout(()=>{
    const ids=[...refreshIds];
    refreshIds.clear();
    for(const taskId of ids){
      void (chains.get(taskId)||Promise.resolve()).catch(()=>{}).then(async()=>{
        const fresh=await refreshTask(taskId);
        if(draft?.id===taskId&&!draftIsNew&&fresh&&draftBase&&!saveTimer){
          const changed=JSON.stringify([draft.comments,draft.anexos,draft.checklist])!==JSON.stringify([fresh.comments,fresh.anexos,fresh.checklist]);
          if(changed){
            draft.comments=fresh.comments; draft.anexos=fresh.anexos; draft.checklist=fresh.checklist;
            const split=$("#modal");
            if(!split.contains(document.activeElement)||document.activeElement.tagName==="BUTTON") renderModal();
          }
        }
      }).catch(error=>reportError("Falha na sincronização.",error));
    }
  },150);
}

async function connect(newSession){
  session=newSession;
  if(newSession&&activeUser===newSession.user.id) return;
  const version=++connectionVersion;
  if(dispose){dispose();dispose=null;}
  clearTimeout(refreshTimer); refreshIds.clear(); clearTimeout(saveTimer); saveTimer=null;
  activeUser=newSession?.user.id??null;
  profile=null; canWrite=false; DB=null; tasks=[]; team=[]; allTeam=[]; draft=null; draftBase=null;
  pendingFiles.clear();
  $("#scrim").classList.remove("open");
  closeViewer();
  $("#logout").hidden=!newSession;
  $("#exportBoard").hidden=true;
  $("#account").textContent="";
  MODE=newSession?"loading":"login";
  setStatus(newSession?"Conectando…":"Acesso pelo link da equipe");
  render();
  if(!newSession) return;
  try{
    DB=createStore(client);
    const [account,rows,members,config]=await Promise.all([
      DB.profile(newSession.user.id),DB.listTasks(),DB.listTeam(),DB.config()
    ]);
    if(version!==connectionVersion) return;
    profile=account; canWrite=profile.role==="editor"; ME_NAME=profile.nome||profile.email;
    tasks=rows; allTeam=members; team=members.filter(m=>m.active);
    applyCfg(config); MODE="ok";
    $("#account").textContent=ME_NAME+(canWrite?" · Editor":" · Leitor");
    $("#exportBoard").hidden=!canWrite;
    setStatus(canWrite?"Quadro conectado":"Somente leitura");
    render();
    dispose=DB.watch(queueRefresh,status=>{
      if(status==="CHANNEL_ERROR"||status==="TIMED_OUT") setStatus("Atualizações ao vivo indisponíveis.",true);
    });
  }catch(error){
    if(version!==connectionVersion) return;
    MODE="offline";
    profile={id:newSession.user.id};
    render(); reportError("Falha ao carregar o Quadro Operacional.",error);
  }
}

$("#logout").addEventListener("click",async()=>{
  const {error}=await client.auth.signOut({scope:"local"});
  if(error) reportError("Falha ao sair.",error);
});
$("#exportBoard").addEventListener("click",async()=>{
  if(!canWrite) return;
  try{
    const backup=await DB.exportBoard();
    saveFile("quadro-operacional-"+todayStr()+".json",new Blob([JSON.stringify(backup,null,2)],{type:"application/json"}));
  }catch(error){reportError("Falha ao exportar o quadro.",error);}
});

try{
  client=createProjectClient();
  if(client){
    client.auth.onAuthStateChange((event,currentSession)=>{
      if(openingTeamLink) return;
      if(event==="INITIAL_SESSION"||event==="SIGNED_IN"||event==="SIGNED_OUT"){
        setTimeout(()=>connect(currentSession),0);
      }
    });
    if(teamLink) void openTeamLink();
  } else {
    MODE="offline"; setStatus("Configuração pendente",true); render();
  }
}catch(error){
  MODE="offline"; reportError("Falha na configuração do Supabase.",error); render();
}
