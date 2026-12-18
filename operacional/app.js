import { createStore } from "./data.js";
import { allStageWorkDone, cardColumnEnteredAt, effectiveStagePhase, latestActiveStage, plannedStageDay, recordedStagePhase, sprintAdvancement, stageActivityStart, stageDay, stageEnteredAt, stageStatus, taskActivityStart } from "./stage-state.js";
const snapshotElement=document.getElementById("exportData");
const snapshot=snapshotElement?JSON.parse(snapshotElement.textContent):null;
const offlineShell=snapshot?"<!DOCTYPE html>\n"+document.documentElement.outerHTML:null;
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
let CFG=clone(DEFAULT_CFG), editingCol=false, draggingBoardCard=false;
const isOnbTask=t=>t?.setor==="onbtask";
const ONBTASK_SETOR="onbtask";
const defaultStages=[
  {
    "t": "CRIAR GRUPO DE ATENDIMENTO",
    "itens": [
      "Adicionar Cliente(s) no grupo",
      "Adicionar Head",
      "Adicionar Diretor",
      "Adicionar Atendente"
    ]
  },
  {
    "t": "CONFIGURAR GRUPO + ADD MEMBROS",
    "itens": [
      "Adicionar Design",
      "Adicionar Roteirista/Editor(a) de vídeo",
      "Adicionar Gestor",
      "Adicionar número CEO ( número profissional )",
      "Adicionar financeiro",
      "Configurar foto do grupo",
      "Adicionar Monitor(a) de atendimento",
      "Editar a descrição do grupo com os integrantes da equipe e a função de cada profissional",
      "Incluir na descrição do grupo o link da pasta do cliente no Google Drive",
      "Apresentar o cronograma da jornada inicial"
    ]
  },
  {
    "t": "AGENDAR REUNIÃO C/CLIENTE ONBOARDING",
    "itens": [
      "Enviar link para agendar a reunião de onboarding",
      "Confirmar a participação do cliente na reunião",
      "Colocar na Agenda"
    ]
  },
  {
    "t": "APRESENTAR REUNIÃO DE ONBOARDING",
    "itens": [
      "Preencher o briefing junto com o cliente durante a reunião",
      "Reforçar que os resultados são uma construção, com estratégia, testes e otimimizações",
      "Apresentar a equipe e a responsabilidade de cada profissional",
      "Explicar o atendimento comercial e a curva de adaptação, quando contratado",
      "Apresentar os formatos de criativos e reforçar que a estratégia define o criativo",
      "Alinhar a comunicação pelo grupo de WhatsApp (segunda a sexta, das 9h às 18h)",
      "Explicar os momentos de alinhamento e o relatório semanal em PDF",
      "Apresentar o cronograma",
      "Entender a meta de faturamento do cliente Entender o investimento mensal disponível para tráfego",
      "Verificar os acessos à conta de anúncios",
      "Verificar os acessos ao portfólio empresarial",
      "Verificar a conexão da página do Facebook",
      "Verificar a conexão do Instagram",
      "Verificar o número de WhatsApp utilizado",
      "Verificar a forma de pagamento dos anúncios"
    ]
  },
  {
    "t": "ENVIAR FORMULÁRIO DE ATENDIMENTO",
    "itens": [
      "Enviar formulário de atendimento",
      "Verificar se foi preenchido"
    ]
  },
  {
    "t": "ESTRUTURAR PERFIL",
    "itens": [
      "Identificar o procedimento prioritário da estratégia",
      "Analisar a estrutura atual do perfil",
      "Identificar oportunidades de melhoria no posicionamento",
      "Estruturar a biografia do Instagram",
      "Verificar a adequação da foto de perfil",
      "Verificar e estruturar os destaques",
      "Verificar os links e canais de contato",
      "Orientar sobre conteúdos e publicações fixadas",
      "Revisar o perfil de acordo com o procedimento prioritário"
    ]
  },
  {
    "t": "PLANEJAR CAMPANHA",
    "itens": [
      "Analisar o posicionamento digital do cliente",
      "Analisar o perfil do Instagram",
      "Analisar os vídeos do Instagram da doutora e escolher quais serão utilizados nos criativos, quando houver",
      "Analisar o mercado e os concorrentes",
      "Estudar o público-alvo",
      "Analisar campanhas anteriores, quando disponíveis",
      "Identificar criativos com histórico positivo de desempenho",
      "Definir os procedimentos que serão anunciados inicialmente",
      "Definir a abordagem de comunicação",
      "Definir as ofertas que serão trabalhadas",
      "Definir a estrutura inicial das campanhas",
      "Definir a distribuição do orçamento",
      "Selecionar os criativos iniciais",
      "Elaborar o planejamento estratégico",
      "Revisar e validar o planejamento estratégico"
    ]
  },
  {
    "t": "PRODUZIR ROTEIROS P/VÍDEO",
    "itens": [
      "Verificar quais procedimentos serão utilizados",
      "Verificar persona do cliente",
      "Elaborar roteiros personalizados",
      "Acompanhar a gravação dos materiais solicitados",
      "Gravação concluída"
    ]
  },
  {
    "t": "PRODUZIR CONTEÚDOS",
    "itens": [
      "Verificar os materiais disponíveis do cliente",
      "Selecionar imagens da doutora com potencial de desempenho (ex.: mídias de resultados chamativos para a produção dos criativos)",
      "Identificar a necessidade de novos materiais (ex.:quando as imagens de resultados disponíveis não são atraentes para os criativos)",
      "Realizar produção dos materiais",
      "Revisar os criativos",
      "Validar materiais com o HEAD",
      "Validar os materiais com o cliente",
      "Colocar criativo estático na pasta do Goole Drive"
    ]
  },
  {
    "t": "APRESENTAR CAMPANHA ( REUNIÃO DE PLANEJAMENTO )",
    "itens": [
      "Agendar a reunião de planejamento",
      "Apresentar a estratégia desenvolvida",
      "Apresentar os procedimentos selecionados",
      "Explicar a abordagem dos anúncios",
      "Apresentar os criativos selecionados",
      "Confirmar a região de veiculação",
      "Confirmar o investimento",
      "Explicar como funcionará a captação dos leads",
      "Alinhar as expectativas de desempenho",
      "Esclarecer as dúvidas do cliente",
      "Confirmar a previsão de ativação"
    ]
  },
  {
    "t": "MONTAR CAMPANHA",
    "itens": [
      "Confirmar a disponibilidade de investimento",
      "Revisar a estrutura da campanha",
      "Conferir a localização dos anúncios",
      "Conferir o orçamento",
      "Conferir o número de WhatsApp",
      "Conferir os criativos",
      "Conferir as copys",
      "Conferir o destino dos anúncios"
    ]
  },
  {
    "t": "ENVIAR SCRIPT DE ATENDIMENTO",
    "itens": [
      "Verificar qual o procedimento será utilizado",
      "Verificar qual abordagem será utilizada"
    ]
  },
  {
    "t": "FAZER CONEXÃO COM ATENDIMENTO",
    "itens": [
      "Mandar QR Code de atendimento",
      "Conectar no CRM com o cliente"
    ]
  },
  {
    "t": "SUBIR CAMPANHA",
    "itens": [
      "Confirmar assinatura do contrato",
      "Verificar a aprovação dos anúncios",
      "Confirmar que as campanhas estão veiculando",
      "Publicar as campanhas",
      "Confirmar que as campanhas foram efetivamente publicadas",
      "Informar ao cliente que as campanhas estão ativas",
      "Informar quais criativos estão sendo utilizados",
      "Atualizar o status do cliente na planilha"
    ]
  }
];
const MAE_RE=/\|\s*M[ÃA]E\b/i;
const MAE_ORDER=["CRIAR GRUPO DE ATENDIMENTO","CONFIGURAR GRUPO","AGENDAR REUNI","APRESENTAR REUNI","ENVIAR FORMUL","ESTRUTURAR PERFIL","PLANEJAR CAMPANHA","PRODUZIR ROTEIROS","PRODUZIR CONTE","APRESENTAR CAMPANHA","MONTAR CAMPANHA","ENVIAR SCRIPT","FAZER CONEX","SUBIR CAMPANHA"];
function maeBase(title){ return (title||"").split("|")[0].replace(/\s+/g," ").trim(); }
function descLines(desc){
  const out=[];
  (desc||"").split(/\r?\n/).map(l=>l.trim()).filter(Boolean).forEach(l=>{
    if(out.length&&/^[a-zà-ú(]/.test(l)) out[out.length-1]+=" "+l; else out.push(l);
  });
  return out;
}
function maeTemplates(){
  const seen=new Map();
  tasks.filter(t=>!isOnbTask(t)&&MAE_RE.test(t.title||"")).sort((a,b)=>(a.createdAt||"").localeCompare(b.createdAt||"")).forEach(t=>{
    const base=maeBase(t.title); const key=base.toUpperCase();
    const lines=descLines(t.desc); if(!lines.length) return;
    if(!seen.has(key)) seen.set(key,{t:base,itens:lines,resps:respsOf(t).slice(),n:1});
    else { const s=seen.get(key); s.n++; s.resps=[]; }
  });
  const rank=k=>{ const i=MAE_ORDER.findIndex(p=>k.startsWith(p)); return i<0?999:i; };
  return [...seen.entries()].sort((a,b)=>rank(a[0])-rank(b[0])).map(([,v])=>v);
}
let MODELO=null;
function maeSource(){
  if(MODELO&&Array.isArray(MODELO.maes)&&MODELO.maes.length) return MODELO.maes.map(m=>({t:m.t,itens:(m.itens||[]).slice(),resps:m.resp?[m.resp]:[]}));
  return defaultStages.map(m=>({ ...m, resps:[] }));
}
function buildMaes(){
  return maeSource().map(m=>({id:uid(),t:m.t,resp:m.resps.length===1?m.resps[0]:null,
    itens:m.itens.map(x=>({id:uid(),t:x,done:false,resp:null}))}));
}
function maeStatus(m){
  return stageStatus(m,todayStr());
}
const ST_LABEL={today:"Hoje",doing:"Em andamento",waiting:"Aguardando terceiros",done:"Concluída",todo:"A fazer"};
const FLOW_LANES=["Head","Gestor","Designer","Roteirista / Editor","Monitor de atendimento","Atendente"];
const FLOW_WIDTH=1580, FLOW_HEIGHT=660;
const FLOW_NODES=[
  ["start",103,77,["Início"],"start"],
  ["setup",191,77,["Configurar grupo e","adicionar membros"],/^CONFIGURAR GRUPO/],
  ["fork1",273,77,[],"parallel"],
  ["reuniao",378,77,["Agendar reunião","com o cliente"],/^AGENDAR REUNIAO/],
  ["great",525,77,["Apresentar a GREAT","ao cliente"],/^APRESENTAR (REUNIAO|GREAT)/],
  ["conexaoOk",626,77,["Conexão ok?"],"decision"],
  ["planejar",767,77,["Planejar campanha"],/^PLANEJAR CAMPANHA/],
  ["fork2",865,77,[],"parallel"],
  ["apresentar",1245,77,["Apresentar","campanha"],/^APRESENTAR CAMPANHA/],
  ["campanhaOk",1435,77,["Campanha ok?"],"decision"],
  ["conectar",626,187,["Estabelecer conexão"],/^ESTABELECER CONEXAO/],
  ["perfil",767,187,["Estruturar o perfil"],/^ESTRUTURAR/],
  ["montar",1095,187,["Montar campanha"],/^MONTAR CAMPANHA/],
  ["subir",1435,187,["Subir campanha"],/^(SUBIR|PUBLICAR) CAMPANHA/],
  ["conteudo",950,297,["Produzir conteúdos"],/^PRODUZIR CONTEUDO/],
  ["conteudoOk",1095,297,["Conteúdo validado","pelo Head e cliente?"],"decision"],
  ["roteiro",865,407,["Produzir roteiro","para vídeo"],/^PRODUZIR ROTEIRO/],
  ["roteiroOk",1000,407,["Roteiro validado","pelo Head e cliente?"],"decision"],
  ["video",1135,407,["Editar ou gravar","vídeo"],/^(EDITAR|GRAVAR)/],
  ["videoOk",1290,407,["Vídeo validado","pelo Head e cliente?"],"decision"],
  ["grupo",273,517,["Criar grupo de","atendimento"],/^CRIAR GRUPO/],
  ["form",420,517,["Enviar formulário","ao cliente"],/^ENVIAR FORMULARIO/],
  ["script",570,517,["Enviar script de","atendimento"],/^ENVIAR SCRIPT/],
  ["trello",806,517,["Subir no Trello"],/TRELLO/],
  ["atConexao",965,517,["Fazer conexão com","atendimento"],/^FAZER CONEXAO/],
  ["atender",1435,627,["Iniciar atendimento"],/^INICIAR (O )?ATENDIMENTO/],
  ["end",1545,627,["Fim"],"end"]
];
// Multipontos mantêm as setas paralelas e os retornos afastados das caixas.
const FLOW_EDGES=[
  ["start","setup"],["setup","fork1"],["fork1","reuniao"],["reuniao","great"],["great","conexaoOk"],
  ["conexaoOk","planejar",{label:["Sim",691,68]}],
  ["conexaoOk","conectar",{from:"bottom",to:"top",label:["Não",638,137]}],
  ["conectar","perfil"],["perfil","planejar",{from:"top",to:"bottom"}],["planejar","fork2"],
  ["fork1","grupo",{from:"bottom",to:"top"}],
  ["grupo","form"],["form","script"],["script","trello"],["trello","atConexao"],
  ["fork2","montar",{from:"top",to:"top",via:[[865,35],[1078,35],[1078,151],[1095,151]]}],
  ["fork2","conteudo",{via:[[950,77]],to:"top"}],
  ["fork2","roteiro",{from:"bottom",to:"top"}],
  ["conteudo","conteudoOk"],
  ["conteudoOk","conteudo",{from:"top",to:"top",via:[[1095,252],[950,252]],label:["Não",1020,245]}],
  ["conteudoOk","montar",{via:[[1180,297],[1180,187]],to:"right",label:["Sim",1193,242]}],
  ["montar","apresentar",{from:"right",to:"left",via:[[1171,187],[1171,77]]}],
  ["apresentar","campanhaOk"],
  ["campanhaOk","montar",{from:"top",to:"top",via:[[1435,31],[1120,31],[1120,149],[1095,149]],label:["Não",1250,23]}],
  ["campanhaOk","subir",{from:"bottom",to:"top",label:["Sim",1448,137]}],
  ["roteiro","roteiroOk"],
  ["roteiroOk","roteiro",{from:"top",to:"top",via:[[1000,368],[865,368]],label:["Não",925,360]}],
  ["roteiroOk","video",{label:["Sim",1058,397]}],
  ["video","videoOk"],
  ["videoOk","video",{from:"top",to:"top",via:[[1290,368],[1135,368]],label:["Não",1207,360]}],
  ["videoOk","subir",{from:"right",to:"bottom",via:[[1435,407]],label:["Sim",1357,397]}],
  ["subir","atender",{from:"right",to:"top",via:[[1518,187],[1518,582],[1435,582]]}],
  ["atConexao","atender",{from:"bottom",to:"left",via:[[965,627]]}],
  ["atender","end"]
];
function onbStats(t){
  const maes=t.maes||[]; let total=0,done=0,maesOk=0;
  maes.forEach(m=>{ const n=m.itens.length, d=m.itens.filter(i=>i.done).length; total+=n; done+=d; if(n&&maeStatus(m)==="done") maesOk++; });
  const td=todayStr();
  const atual=latestActiveStage(t,td)?.stage||maes.find(m=>m.itens.some(i=>!i.done));
  const lateMaes=maes.filter(m=>m.prazo&&m.prazo<td&&m.itens.some(i=>!i.done));
  return {total,done,maesOk,nMaes:maes.length,atual,lateMaes,complete:allStageWorkDone(maes)};
}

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
  MODELO=n.onbModelo??null;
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
  if(!canWrite) return;
  const arr=CFG[cfgColsKey(v)], id="c"+Date.now().toString(36);
  arr.splice(arr.length-1,0,{id,name:"Nova coluna"}); saveCfg().then(()=>startRename(v,id)); setTimeout(()=>startRename(v,id),50);
}

function deleteCol(v,id){
  const arr=CFG[cfgColsKey(v)];
  if(!canWrite||FINAL_IDS.includes(id)||arr.length<=2) return;
  const next=clone(CFG);
  next[cfgColsKey(v)]=arr.filter(c=>c.id!==id);
  void saveCfg(next);
}
function startRename(v,id){
  if(!canWrite) return;
  const board=$(view==="all"&&v==="onb"?"#overview-onboarding-board":"#board");
  const hEl=board.querySelector('.col[data-col="'+id+'"] .col-name'); if(!hEl) return;
  const old=hEl.textContent; editingCol=true;
  const inp=h("input",{class:"col-in",value:old,"aria-label":"Nome da coluna"});
  let done=false; const end=ok=>{ if(done) return; done=true; editingCol=false; if(ok) renameCol(v,id,inp.value); else render(); };
  inp.addEventListener("keydown",e=>{ if(e.key==="Enter"){e.preventDefault();end(true);} if(e.key==="Escape"){e.preventDefault();end(false);} });
  inp.addEventListener("blur",()=>end(true));
  hEl.replaceWith(inp); inp.focus(); inp.select();
}
function onbChecklist(){ const out=[]; ONB_COLS.forEach(c=>(ONB_CK[c.id]||[]).forEach(t=>out.push({t,done:false,etapa:c.id}))); return out; }
function daysIn(t){ const d=new Date(t.etapaDesde||t.createdAt||Date.now()); return Math.floor((Date.now()-d.getTime())/864e5); }
function isStale(t){ return isOnb(t)&&t.status!=="entregue"&&daysIn(t)>STALE_DAYS; }
function pendentes(t){ return (t.checklist||[]).filter(c=>!c.done); }

let DB=null, canWrite=false, organizationReady=false, memberPhotosReady=false, allTeam=[];
let attachmentImagesReady=false;
let taskEpoch=0;
let MODE="loading"; // loading | ok | offline
let tasks=[]; let team=[];
let view="all";
let sessionMember=ls("great-op-me")||"";
let sessionName=ls("great-op-display-name")||"";
let identityPrompt;
const F={q:"",resp:"",prio:"",mine:false,late:false,today:false,time:"",pac:"",onbOnly:false,cli:"",stale:"",period:""};
const F_KEY="great-op-v2-filtros";
try{ const sv=JSON.parse(localStorage.getItem(F_KEY)||"null"); if(sv&&typeof sv==="object") Object.keys(F).forEach(k=>{ if(k in sv&&typeof sv[k]===typeof F[k]) F[k]=sv[k]; }); }catch(e){}
function saveF(){ try{ localStorage.setItem(F_KEY,JSON.stringify(F)); }catch(e){} }
function clienteOf(t){ return (t.cliente||(isOnb(t)?t.title:"")||"").replace(/\s+/g," ").trim(); }
function cliKey(x){ return norm(x).replace(/[^A-Z0-9]/g,""); }
function staleDays(t){ const d=new Date(t.updatedAt||t.createdAt||Date.now()); return Math.floor((Date.now()-d.getTime())/864e5); }
function activeFilters(){ return ["q","resp","prio","cli","stale","time","pac","period"].filter(k=>F[k]).length+["mine","late","today","onbOnly"].filter(k=>F[k]).length; }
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
const saoPaulo="America/Sao_Paulo";
const dayFormat=new Intl.DateTimeFormat("sv-SE",{timeZone:saoPaulo});
const hourFormat=new Intl.DateTimeFormat("pt-BR",{timeZone:saoPaulo,hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const dayKey=stageDay;
function todayStr(){ return dayFormat.format(new Date()); }
function dayDistance(from,to){ return Math.round((Date.parse(to)-Date.parse(from))/864e5); }
function dayLabel(value){
  const key=dayKey(value), age=dayDistance(key,todayStr());
  return {age,label:age===0?"hoje":age===1?"ontem":key.slice(8)+"/"+key.slice(5,7)};
}
function exactTime(value){
  if(value===dayKey(value)) return value.split("-").reverse().join("/");
  return new Date(value).toLocaleString("pt-BR",{timeZone:saoPaulo,dateStyle:"short",timeStyle:"short"});
}
function completionMark(task,masculine=false,total){
  if(!FINAL_IDS.includes(task.status)||!dayKey(task.doneAt)) return null;
  const {label}=dayLabel(task.doneAt);
  return h("div",{class:"card-completed",title:exactTime(task.doneAt)},
    "✓ "+(masculine?"Concluído":"Concluída")+" "+label+" às "+hourFormat.format(new Date(task.doneAt))+
    (total===undefined?"":" · "+total+(total===1?" etapa":" etapas")));
}
function columnAge(task,column){
  const since=task.status===column.id?(task.projectedStatus?task.colDesde:cardColumnEnteredAt(task)):undefined;
  const day=dayKey(since);
  if(!day) return null;
  const {age,label}=dayLabel(since);
  const entryDate=task.virtual&&age===1?day.slice(8)+"/"+day.slice(5,7):label;
  return h("div",{class:"card-column-age"+(age>=3?" stale":""),title:exactTime(since)},
    "Em “"+column.name.toUpperCase()+"” desde "+entryDate+(age>0?" ("+age+(age===1?" dia)":" dias)"):""));
}
function activityMark(task){
  const start=taskActivityStart(task,etapaCols().doing);
  return h("div",{class:"card-activity-start",title:start&&exactTime(start)},
    start?"Atividades iniciadas em "+fmtDate(dayKey(start)):"Início das atividades sem registro");
}
function passesPeriod(task){
  if(!F.period) return true;
  const today=todayStr(), planned=dayKey(task.hojeAt), done=dayKey(task.doneAt);
  const plannedYesterday=dayDistance(planned,today)===1;
  const isToday=task.etapaSt==="today"||(!isOnb(task)&&task.status===etapaCols().today);
  if(F.period==="doneToday") return done===today;
  if(F.period==="doneYesterday") return dayDistance(done,today)===1;
  if(F.period==="plannedYesterdayDoneToday") return plannedYesterday&&done===today;
  if(F.period==="plannedYesterday") return plannedYesterday;
  return isToday||planned===today||task.prazo===today;
}
function fmtDate(s){ if(!s) return ""; const [y,m,d]=s.split("-"); return d+"/"+m+(y!==String(new Date().getFullYear())?"/"+y.slice(2):""); }
function nowHM(){ const d=new Date(); return new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(d); }
function dueState(t){ if(isOnb(t)) return isStale(t)?"late":"";
  if(isOnbTask(t)&&t.status!=="done"){ const s=onbStats(t); if(s.lateMaes.length) return "late"; if((t.maes||[]).some(m=>m.prazo===todayStr()&&m.itens.some(i=>!i.done))) return "today"; } if(!t.prazo||t.status==="done") return ""; const td=todayStr(); if(t.prazo<td) return "late"; if(t.prazo===td) return (t.hora&&t.hora<nowHM())?"late":"today"; return ""; }
function initials(n){ const p=(n||"").trim().split(/\s+/); return ((p[0]||"?")[0]+(p.length>1?p[p.length-1][0]:"")).toUpperCase(); }
function respsOf(t){ return Array.isArray(t.resps)?t.resps:(t.resp?[t.resp]:[]); }
function peopleOf(t){
  const extra=isOnbTask(t)?(t.maes||[]).flatMap(m=>[m.resp,...m.itens.map(i=>i.resp)]):[];
  return [...new Set([...respsOf(t),...(t.checklist||[]).map(i=>i.resp),...extra].filter(Boolean))];
}
function member(email){ return allTeam.find(m=>m.email===email); }
function nameOf(email){ const m=member(email); return m?m.name:(email||""); }
function avatar(id){
  const name=nameOf(id), photo=member(id)?.foto;
  return photo?.startsWith("data:image/jpeg;base64,")
    ? h("span",{class:"av ph",title:name},h("img",{src:photo,alt:""}))
    : h("span",{class:"av",title:name},initials(name));
}
function myEmail(){ return member(sessionMember)?.active?sessionMember:""; }
function myName(){ return member(myEmail())?.name||sessionName||"Equipe GREAT"; }
function rememberIdentity(id,name=""){
  sessionMember=id;
  sessionName=name;
  ls("great-op-me",id);
  ls("great-op-display-name",name);
}
function editingIdentity(){
  const id=myEmail();
  if(id) return {memberId:id};
  return sessionName?{name:sessionName}:null;
}
function chooseEditingIdentity(){
  const current=editingIdentity();
  if(current) return Promise.resolve(current);
  if(identityPrompt) return identityPrompt;
  const select=h("select",{id:"history-member"},h("option",{value:""},"Escolher integrante"),
    team.map(person=>h("option",{value:person.email},person.name)));
  const name=h("input",{id:"history-name",maxlength:120,autocomplete:"name",placeholder:"Seu nome",required:true});
  select.addEventListener("change",()=>{ name.disabled=Boolean(select.value); name.required=!select.value; });
  const dialog=h("dialog",{class:"identity-dialog","aria-labelledby":"history-identity-title"});
  const form=h("form",null,h("h3",{id:"history-identity-title"},"Quem está fazendo esta alteração?"),
    h("p",null,"Escolha seu nome na equipe ou digite seu nome para assinar o Histórico."),
    team.length>0&&field("Integrante da equipe",select,true,"history-member"),
    field("Nome para o Histórico",name,true,"history-name"),
    h("div",{class:"identity-actions"},
      h("button",{class:"btn",type:"button",onclick:()=>dialog.close()},"Cancelar"),
      h("button",{class:"btn primary",type:"submit"},"Salvar alteração")));
  dialog.append(form);
  form.addEventListener("submit",event=>{
    event.preventDefault();
    const typed=name.value.trim().replace(/\s+/g," ");
    if(!select.value&&!typed){ name.value=""; name.reportValidity(); return; }
    rememberIdentity(select.value,select.value?"":typed);
    dialog.close();
  });
  identityPrompt=new Promise(resolve=>dialog.addEventListener("close",()=>{
    dialog.remove();
    identityPrompt=null;
    resolve(editingIdentity());
  },{once:true}));
  document.body.append(dialog);
  dialog.showModal();
  return identityPrompt;
}
function uid(){ return crypto.randomUUID(); }

function setStatus(txt,warn){ const s=$("#status"); s.textContent=txt; s.classList.toggle("warn",!!warn); }
let toastTimer=null;
function showUndo(msg,undo){
  document.querySelector(".toast")?.remove(); clearTimeout(toastTimer);
  const el=h("div",{class:"toast",role:"status"},h("span",null,msg),h("button",{class:"btn small",type:"button",onclick:()=>{ el.remove(); undo(); }},"Desfazer"));
  document.body.append(el); toastTimer=setTimeout(()=>el.remove(),7000);
}

function banner(txt){ const b=$("#banner"); if(!txt){b.hidden=true;return;} b.textContent=txt; b.hidden=false; }

/* ---------- filtros ---------- */
function inView(t,sector=view){ return !hiddenFuture(t)&&(sector==="all"||t.setor===sector); }
function hiddenFuture(t){ return !!(t.visivelEm&&t.visivelEm>todayStr()); }
function passes(t){
  if(!inView(t)) return false;
  if(!passesPeriod(t)) return false;
  if(F.cli&&cliKey(clienteOf(t))!==F.cli) return false;
  if(F.stale&&(FINAL_IDS.includes(t.status)||staleDays(t)<Number(F.stale))) return false;
  if(F.q){ const q=F.q.toLowerCase(); if(!((t.title||"")+" "+(t.cliente||"")+" "+(t.desc||"")).toLowerCase().includes(q)) return false; }
  if(F.resp==="__none"){ if(peopleOf(t).length) return false; } else if(F.resp&&!peopleOf(t).includes(F.resp)) return false;
  if(F.prio&&t.prio!==F.prio) return false;
  if(F.onbOnly&&view==="all"&&!isOnbTask(t)) return false;
  if(view==="onb"){ if(F.time&&t.time!==F.time) return false; if(F.pac&&t.pacote!==F.pac) return false; }
  if(F.mine&&!peopleOf(t).includes(myEmail())) return false;
  if(F.late&&dueState(t)!=="late") return false;
  if(F.today&&dueState(t)!=="today") return false;
  return true;
}
function sortTasks(a,b){
  if(a.status==="done"&&b.status==="done") return (b.doneAt||"").localeCompare(a.doneAt||"");
  const pa=(PRIOS[a.prio]||PRIOS.media).r, pb=(PRIOS[b.prio]||PRIOS.media).r;
  if(pa!==pb) return pa-pb;
  return ((a.prazo||"9999")+(a.hora||"99:99")).localeCompare((b.prazo||"9999")+(b.hora||"99:99"));
}
function sortColumn(items,status,onb){
  return items.sort((a,b)=>{
    const pinnedOrder=Number(isClientPinned(b))-Number(isClientPinned(a));
    if(pinnedOrder) return pinnedOrder;
    const stageOrder=Number(Boolean(a.virtual))-Number(Boolean(b.virtual));
    if(stageOrder) return stageOrder;
    if(a.ordem!==b.ordem) return (a.ordem??0)-(b.ordem??0);
    if(!onb) return sortTasks(a,b);
    if(status==="entregue") return (b.doneAt||"").localeCompare(a.doneAt||"");
    return (a.etapaDesde||a.createdAt||"").localeCompare(b.etapaDesde||b.createdAt||"");
  });
}
function clearCardDropMarks(){
  document.querySelectorAll(".card.drop-before,.card.drop-after,.col.over").forEach(
    node=>node.classList.remove("drop-before","drop-after","over"));
}
function cardDropTarget(body,y){
  const cards=[...body.querySelectorAll(".card:not(.dragging):not(.etapa)")];
  const next=cards.find(card=>{
    const box=card.getBoundingClientRect();
    return y<box.top+box.height/2;
  });
  return next?{node:next,after:false}:{node:cards.at(-1),after:true};
}
async function reorderCards(task,status,targetId,after){
  const onb=isOnb(task);
  const items=sortColumn(tasks.filter(t=>t.id!==task.id&&t.status===status&&isOnb(t)===onb),status,onb);
  const target=items.findIndex(t=>t.id===targetId);
  items.splice(target<0?items.length:target+Number(after),0,task);
  try{
    await enqueue(task.id,async()=>{
      await DB.reorderCards(status,onb,items.map(t=>t.id));
      items.forEach(({id},index)=>{
        const current=tasks.find(t=>t.id===id&&t.status===status);
        if(current) putTask({...current,ordem:(index+1)*10});
      });
      redrawTasks();
    });
  }catch(error){ reportError("Falha ao ordenar os cartões.",error); }
}

/* ---------- render ---------- */
function selectView(id){ view=id; render(); }
function renderTabs(){
  const tabs=$("#tabs"); tabs.replaceChildren();
  const open=t=>t.status!=="done"&&t.status!=="entregue";
  TABS.forEach(([id,n])=>{
    const count=tasks.filter(t=>open(t)&&inView(t,id)).length;
    tabs.append(h("button",{class:"tab",role:"tab","aria-selected":String(view===id),type:"button",onclick:()=>selectView(id),ondblclick:()=>{ if(id!=="all") openBoardCfg(); },title:id==="all"?null:"Clique duas vezes para editar"},n,h("span",{class:"n"},count)));
  });
  if(canWrite&&MODE==="ok") tabs.append(h("button",{class:"tab tab-add",type:"button",title:"Adicionar ou editar abas",onclick:openBoardCfg},"+ Aba"));
}
function renderFilters(){
  const fc=$("#fCli"), seen=new Map();
  tasks.forEach(t=>{ const c=clienteOf(t); if(c&&!/^CLIENTE\s*\d+$/i.test(c)){ const k=cliKey(c); if(k&&!seen.has(k)) seen.set(k,c); } });
  fc.replaceChildren(h("option",{value:""},"Todos os clientes"),...[...seen.entries()].sort((a,b)=>a[1].localeCompare(b[1],"pt-BR")).map(([k,c])=>h("option",{value:k},c)));
  if(MODE==="ok"&&F.cli&&!seen.has(F.cli)) F.cli=""; fc.value=F.cli;
  $("#fStale").value=F.stale; $("#fPeriod").value=F.period; $("#fPrio").value=F.prio; if($("#q").value!==F.q) $("#q").value=F.q;
  const n=activeFilters(), cl=$("#fClear"); cl.hidden=!n; cl.textContent="Limpar ("+n+(n===1?" filtro)":" filtros)");
  if(MODE==="ok") saveF();
  const sel=$("#fResp"), cur=F.resp; sel.replaceChildren(h("option",{value:""},"Todos os responsáveis"),h("option",{value:"__none"},"Sem responsável"));
  team.forEach(m=>sel.append(h("option",{value:m.email},m.name)));
  sel.value=cur; if(MODE==="ok"&&sel.value!==cur){F.resp="";sel.value="";}
  const me=$("#meSel"), mcur=myEmail()||(sessionName?"__display_name":"");
  me.replaceChildren(h("option",{value:""},"Selecione seu nome"));
  if(sessionName) me.append(h("option",{value:"__display_name"},sessionName));
  team.forEach(m=>me.append(h("option",{value:m.email},m.name)));
  me.value=mcur; if(me.value!==mcur) me.value="";
  const vis=tasks.filter(t=>inView(t));
  $("#nMine").textContent=myEmail()?vis.filter(t=>peopleOf(t).includes(myEmail())&&!FINAL_IDS.includes(t.status)).length:0;
  $("#nLate").textContent=vis.filter(t=>dueState(t)==="late").length;
  $("#nToday").textContent=vis.filter(t=>dueState(t)==="today").length;
  $("#fMine").setAttribute("aria-pressed",String(F.mine));
  $("#fLate").setAttribute("aria-pressed",String(F.late));
  $("#fToday").setAttribute("aria-pressed",String(F.today));
  $("#fOnbOnly").setAttribute("aria-pressed",String(F.onbOnly)); $("#fOnbOnly").hidden=view!=="all";
  $("#nOnb").textContent=tasks.filter(t=>isOnbTask(t)&&t.status!=="done").length;
  const on=view==="onb"; document.querySelectorAll(".onbOnly").forEach(e=>e.hidden=!on); $("#fToday").hidden=on;
  $("#newBtn").textContent=on?"+ Novo cliente":"+ Nova tarefa";
  $("#lateLabel").textContent=on?"Paradas +"+STALE_DAYS+" dias":"Atrasadas";
  const ft=$("#fTime"); ft.replaceChildren(h("option",{value:""},"Todos os times"),...TIMES.map(x=>h("option",{value:x},x))); ft.value=F.time;
  const fp=$("#fPac"); fp.replaceChildren(h("option",{value:""},"Todos os pacotes"),...Object.keys(PACOTES).map(x=>h("option",{value:x},x))); fp.value=F.pac;
}
const trashIcon='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6m4-6v6"/></svg>';
const descriptionIcon='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12zM8.5 10.5h7m-7 3h4.5"/></svg>';
function removeButton(cls,label,onclick){
  const button=h("button",{type:"button",class:cls,title:label,"aria-label":label,onclick});
  button.innerHTML=trashIcon;
  return button;
}
function descriptionMark(t){
  if(!t.desc?.trim()) return null;
  const mark=h("span",{class:"desc-ic",role:"img",title:"Tem descrição","aria-label":"Tem descrição"});
  mark.innerHTML=descriptionIcon;
  return mark;
}
function cardPeople(t){
  const ids=peopleOf(t);
  if(!ids.length) return null;
  return h("ul",{class:"card-people","aria-label":"Responsáveis"},ids.map(id=>
    h("li",null,avatar(id),h("span",null,nameOf(id)))));
}
function isClientPinned(task){
  return (isOnb(task)||isOnbTask(task))&&task.fixado===true;
}
function clientPinButton(task){
  if(!canWrite) return null;
  const pinned=isClientPinned(task), name=task.cliente||task.title||"cliente";
  const button=h("button",{class:"pin-client",type:"button","aria-pressed":String(pinned),
    "aria-label":(pinned?"Desafixar ":"Fixar ")+name,onclick:async()=>{
      const wasFocused=document.activeElement===button;
      button.disabled=true;
      try{
        await enqueue(task.id,async()=>{
          const saved=await DB.setTaskPinned(task.id,!pinned);
          putTask(saved);
          const restoreFocus=wasFocused&&(document.activeElement===button||document.activeElement===document.body);
          redrawTasks();
          if(restoreFocus) $(".card[data-id=\""+CSS.escape(task.id)+"\"] .pin-client")?.focus();
          setStatus(pinned?"Cliente desafixado.":"Cliente fixado no topo da coluna.");
        });
      }catch(error){
        button.disabled=false;
        reportError("Falha ao atualizar a fixação do cliente.",error);
      }
    }},"📌");
  return button;
}
function wireCard(el,t){
  el.append(h("button",{class:"card-open",type:"button","aria-label":t.title||"Abrir cartão",onclick:()=>openTask(t.id)}));
  if(!canWrite) return el;
  const label=isOnb(t)?"Excluir cliente":"Excluir tarefa";
  let timer;
  const remove=removeButton("card-x",label,async()=>{
    if(!timer){
      remove.classList.add("armed"); remove.textContent="Excluir?";
      remove.setAttribute("aria-label","Confirmar: "+label.toLowerCase());
      timer=setTimeout(()=>{
        timer=null; remove.classList.remove("armed"); remove.innerHTML=trashIcon;
        remove.setAttribute("aria-label",label);
      },3500);
      return;
    }
    clearTimeout(timer); timer=null; remove.disabled=true;
    if(!await deleteTask(t.id)){
      remove.disabled=false; remove.classList.remove("armed"); remove.innerHTML=trashIcon;
      remove.setAttribute("aria-label",label);
    }
  });
  el.append(remove);
  el.addEventListener("dragstart",e=>{
    draggingBoardCard=true; e.dataTransfer.setData("text/plain",t.id); e.dataTransfer.effectAllowed="move"; el.classList.add("dragging");
  });
  el.addEventListener("dragend",()=>{
    draggingBoardCard=false; el.classList.remove("dragging"); clearCardDropMarks();
  });
  return el;
}
function onbCardEl(t){
  const ck=t.checklist||[], cur=ck.filter(c=>c.etapa===t.status), cd=cur.filter(c=>c.done).length, all=ck.filter(c=>c.done).length;
  const stale=isStale(t), days=daysIn(t), fim=t.status==="entregue";
  const el=h("article",{class:"card"+(isClientPinned(t)?" client-pinned":"")+(fim?" done":"")+(stale?" late":""),"data-id":t.id,draggable:canWrite?"true":"false",style:"--prio:"+(stale?"var(--crit)":fim?"var(--ok)":"var(--warn)")},
    h("div",{class:"meta"},
      clientPinButton(t),
      t.pacote&&h("span",{class:"tag onb"},t.pacote),
      t.time&&h("span",{class:"tag"},t.time),
      t.reuniaoStatus&&h("span",{class:"tag"+(t.reuniaoStatus==="Realizada"?" ok":t.reuniaoStatus==="Não realizada"?" stale":"")},"Reunião "+t.reuniaoStatus.toLowerCase()),
      stale&&h("span",{class:"tag stale"},"Parado há "+days+" dias")),
    h("div",{class:"title"},t.title||"(sem nome)"),
    (t.insta||t.gestor)&&h("div",{class:"client"},[t.insta,t.gestor?"Gestor: "+t.gestor:""].filter(Boolean).join(" · ")),
    h("div",{class:"foot"},
      h("div",{class:"l"},
        t.reuniaoData&&!fim&&h("span",{class:"due"},"Reunião "+fmtDate(t.reuniaoData)+(t.reuniaoHora?" · "+t.reuniaoHora:"")),
        descriptionMark(t),
        cur.length>0&&!fim&&h("span",{style:"display:flex;align-items:center;gap:5px",title:"Itens desta etapa"},h("span",{class:"progress"},h("i",{style:"width:"+Math.round(cd/cur.length*100)+"%"})),cd+"/"+cur.length),
        h("span",{title:"Checklist completo"},all+"/"+ck.length+" no total"),
        (t.comments||[]).length>0&&h("span",null,(t.comments.length)+" coment."))),
    cardPeople(t));
  return wireCard(el,t);
}
function onbTaskCardEl(t){
  const s=onbStats(t), pct=s.total?Math.round(s.done/s.total*100):0, ds=dueState(t);
  const p=PRIOS[t.prio]||PRIOS.media;
  const nome=t.cliente||t.title||"(sem nome)";
  const fin=t.status==="done";
  const quem=s.atual&&(s.atual.resp?[s.atual.resp]:[...new Set(s.atual.itens.filter(i=>!i.done).map(i=>i.resp).filter(Boolean))]);
  const el=h("article",{class:"card onbtask"+(isClientPinned(t)?" client-pinned":"")+(fin?" done":"")+(ds==="late"?" late":""),"data-id":t.id,draggable:canWrite?"true":"false"},
    h("div",{class:"meta"},h("span",{class:"kind"},"MÃE · ONBOARDING"),
      clientPinButton(t),
      h("button",{class:"client-flow-shortcut",type:"button","aria-label":"Ver fluxo de "+nome,
        onclick:()=>openTask(t.id,null,true)},"Ver fluxo"),
      (t.prio==="urgente"||t.prio==="alta")&&h("span",{class:"tag",style:"color:"+p.c},p.n),
      s.lateMaes.length>0&&h("span",{class:"tag stale"},s.lateMaes.length===1?"Etapa atrasada":s.lateMaes.length+" etapas atrasadas")),
    h("div",{class:"title"},nome),
    completionMark(t,true,s.nMaes),
    t.cliente&&t.title&&t.title!==t.cliente&&h("div",{class:"client"},t.title),
    h("div",{class:"bigbar",title:pct+"% concluído"},h("i",{style:"width:"+pct+"%"})),
    h("div",{class:"cur"},s.atual?["Etapa atual: ",h("b",null,s.atual.t),s.atual.prazo?" · até "+fmtDate(s.atual.prazo):""]:"Todas as etapas concluídas"),
    quem&&quem.length?h("div",{class:"who-now"},"Com: ",quem.flatMap(id=>[avatar(id),h("span",null,nameOf(id))])):null,
    h("div",{class:"foot"},h("div",{class:"l"},
      (()=>{ const c={today:0,doing:0,waiting:0}; (t.maes||[]).forEach(m=>{ const x=maeStatus(m); if(c[x]!==undefined) c[x]++; }); return [c.today?h("span",{class:"mst today"},"Hoje "+c.today):null,c.doing?h("span",{class:"mst doing"},"Andamento "+c.doing):null,c.waiting?h("span",{class:"mst waiting"},"Aguardando "+c.waiting):null]; })(),
      h("span",null,s.maesOk+"/"+s.nMaes+" etapas"),
      h("span",null,s.done+"/"+s.total+" subtarefas"),
      t.prazo&&h("span",{class:"due"},"Prazo final "+fmtDate(t.prazo)),
      (t.comments||[]).length>0&&h("span",null,t.comments.length+" coment."),
      (t.anexos||[]).length>0&&h("span",{title:"Anexos"},"📎 "+t.anexos.length))),cardPeople(t));
  return wireCard(el,t);
}

function cardEl(t){
  if(t.virtual) return etapaCardEl(t);
  if(isOnb(t)) return onbCardEl(t);
  if(isOnbTask(t)) return onbTaskCardEl(t);
  const ds=dueState(t), ck=t.checklist||[], done=ck.filter(c=>c.done).length;
  const p=PRIOS[t.prio]||PRIOS.media;
  const el=h("article",{class:"card"+(t.status==="done"?" done":"")+(ds==="late"?" late":""),"data-id":t.id,draggable:canWrite?"true":"false",style:"--prio:"+p.c},
    h("div",{class:"meta"},
      h("span",{class:"tag "+t.setor},(SETORES[t.setor]||{}).name||""),
      t.cat&&h("span",{class:"tag"},t.cat),
      (t.prio==="urgente"||t.prio==="alta")&&h("span",{class:"tag",style:"color:"+p.c},p.n),
      !!(t.serieId||t.repetirDias?.length)&&h("span",{class:"tag fixa",title:"Tarefa recorrente"},"↻ Recorrente"),
      t.status==="waiting"&&t.aguardando&&h("span",{class:"tag"},"Aguarda: "+t.aguardando)),
    h("div",{class:"title"},t.title||"(sem título)"),
    t.cliente&&h("div",{class:"client"},t.cliente),
    h("div",{class:"foot"},
      h("div",{class:"l"},
        t.prazo&&h("span",{class:"due "+ds},(ds==="late"?"Atrasada · ":ds==="today"?"Hoje · ":"")+fmtDate(t.prazo)+(t.hora?" · "+t.hora:"")),
        descriptionMark(t),
        ck.length>0&&h("span",{style:"display:flex;align-items:center;gap:5px"},h("span",{class:"progress"},h("i",{style:"width:"+Math.round(done/ck.length*100)+"%"})),done+"/"+ck.length),
        (t.comments||[]).length>0&&h("span",null,(t.comments.length)+" coment."),
        (t.anexos||[]).length>0&&h("span",{title:"Anexos"},"📎 "+t.anexos.length))),
    cardPeople(t));
  return wireCard(el,t);
}
function renderBoard(){
  if(editingCol||draggingBoardCard) return;
  const board=$("#board");
  const overview=$("#overview-onboarding");
  const emptySector=$("#sector-empty");
  board.replaceChildren();
  overview.hidden=true;
  emptySector.hidden=true;

  $("#newBtn").disabled=!canWrite || MODE!=="ok";
  $("#teamBtn").hidden=!canWrite || MODE!=="ok";
  $("#cfgBtn").hidden=!canWrite || MODE!=="ok";
  $("#modelBtn").hidden=!canWrite || MODE!=="ok";
  $("#onbStrip").hidden=true;
  if(MODE!=="ok"){
    board.style.removeProperty("--ncol");
    board.append(connectionPanel());
    return;
  }
  const displayed=tasks.map(task=>{
    const current=saveTimer&&draft?.id===task.id&&isOnbTask(draft)?draft:task;
    const advance=isOnbTask(current)&&sprintAdvancement(current,COLS,todayStr());
    return advance?{...current,...advance,projectedStatus:true,ordem:null}:current;
  });
  const list=displayed.filter(passes);
  renderOnbStrip(list);
  emptySector.hidden=view==="all"||list.length>0||!tasks.some(t=>inView(t,"all")&&!inView(t));
  const vcards=view==="all"?etapaCards(displayed).filter(v=>{
    if(!passesPeriod(v)) return false;
    if(F.q){ const q=F.q.toLowerCase(); if(!(v.title+" "+v.cliente).toLowerCase().includes(q)) return false; }
    if(F.resp==="__none"){ if(v.resps.length) return false; } else if(F.resp&&!v.resps.includes(F.resp)) return false;
    if(F.prio&&v.prio!==F.prio) return false;
    if(F.cli&&cliKey(v.cliente)!==F.cli) return false;
    if(F.stale){ const p=tasks.find(x=>x.id===v.parentId); if(v.etapaSt==="done"||!p||staleDays(p)<Number(F.stale)) return false; }
    if(F.mine&&!v.resps.includes(myEmail())) return false;
    if(F.late&&dueState(v)!=="late") return false;
    if(F.today&&dueState(v)!=="today") return false;
    return true; }):[];
  renderColumns(board,view==="all"?list.filter(t=>!isOnb(t)).concat(vcards):list,view);
  const onboarding=view==="all"?list.filter(isOnb):[];
  if(onboarding.length){
    renderColumns($("#overview-onboarding-board"),onboarding,"onb");
    overview.hidden=false;
  } else {
    $("#overview-onboarding-board").replaceChildren();
  }
}
function norm(x){ return (x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().trim(); }
function etapaCols(){
  const by=n=>COLS.find(c=>norm(c.name)===n);
  const hoje=by("HOJE")||COLS.find(c=>c.id==="today")||COLS[1]||COLS[0];
  const and=by("EM ANDAMENTO")||COLS.find(c=>c.id==="doing"&&c!==hoje)||COLS[2]||COLS[0];
  const done=COLS.find(c=>c.id==="done")||COLS[COLS.length-1];
  const wait=COLS.find(c=>norm(c.name).startsWith("AGUARDANDO"))||COLS.find(c=>c.id==="waiting"&&c!==and)||and;
  return {todo:COLS[0].id,today:hoje.id,doing:and.id,waiting:wait.id,done:done.id};
}
function dayAfter(day){
  return day?new Date(Date.parse(day)+864e5).toISOString().slice(0,10):"";
}
function etapaCards(displayed){
  const map=etapaCols(), out=[], today=todayStr();
  displayed.filter(t=>isOnbTask(t)&&!hiddenFuture(t)).forEach(t=>{
    const complete=onbStats(t).complete;
    (t.maes||[]).forEach((m,mi)=>{
    const st=maeStatus(m), phase=effectiveStagePhase(m,today);
    const plannedDay=plannedStageDay(m);
    const expiredPlan=recordedStagePhase(m)==="hoje"&&(!plannedDay||plannedDay<today);
    const overdue=Boolean(m.prazo&&m.prazo<today);
    const column=COLS.find(c=>c.id===m.colunaManual);
    if((st==="todo"&&!expiredPlan&&!overdue&&!column)||(st==="done"&&complete)) return;
    const n=m.itens.length, dn=m.itens.filter(i=>i.done).length;
    const resps=[...new Set([...respsOf(t),m.resp,...m.itens.map(i=>i.resp)].filter(Boolean))];
    const checkTimes=m.itens.filter(i=>i.done&&i.at).map(i=>i.at).sort();
    const enteredAt=stageEnteredAt(t,m,st);
    const doneAt=st==="done"?(enteredAt||checkTimes.at(-1)):undefined;
    let colDesde=enteredAt||doneAt;
    if(st==="today"){
      colDesde=phase==="hoje"?[enteredAt,m.hojeAt,m.faseDesde,m.hoje].find(value=>dayKey(value)===today):today;
    }else if(expiredPlan&&st!=="done"){
      const exitDay=dayAfter(plannedDay);
      colDesde=st==="doing"&&dayKey(checkTimes[0])>exitDay?checkTimes[0]:exitDay;
    }else if(st==="todo"&&overdue&&!enteredAt){
      colDesde=dayAfter(m.prazo);
    }
    out.push({virtual:true,id:"v:"+t.id+":"+m.id,parentId:t.id,maeId:m.id,etapaSt:st,ordem:null,
      title:(mi+1)+". "+m.t,cliente:t.cliente||t.title,desc:"",setor:ONBTASK_SETOR,prio:t.prio,status:column?.id||map[st],
      prazo:m.prazo||"",resps,checklist:[],n,dn,hojeAt:m.hojeAt,doneAt,colDesde,iniciouAt:stageActivityStart(t,m),customColumn:column?.name});
    });
  });
  return out;
}
function etapaCardEl(v){
  const ds=dueState(v), pct=v.n?Math.round(v.dn/v.n*100):0;
  const el=h("article",{class:"card etapa"+(v.etapaSt==="done"?" done":"")+(ds==="late"?" late":""),"data-id":v.id,draggable:canWrite?"true":"false"},
    h("div",{class:"meta"},h("span",{class:"kind"},"FILHO · ETAPA"),h("span",{class:"mst "+v.etapaSt},v.customColumn||ST_LABEL[v.etapaSt])),
    h("div",{class:"client"},v.cliente),
    h("div",{class:"title"},v.title),
    completionMark(v),
    h("div",{class:"foot"},h("div",{class:"l"},
      h("span",{style:"display:flex;align-items:center;gap:5px"},h("span",{class:"progress"},h("i",{style:"width:"+pct+"%"})),v.dn+"/"+v.n),
      v.prazo&&h("span",{class:"due "+ds},(ds==="late"?"Atrasada · ":ds==="today"?"Hoje · ":"Até ")+fmtDate(v.prazo)))),
    cardPeople(v));
  el.append(h("button",{class:"card-open",type:"button","aria-label":"Abrir etapa "+v.title,onclick:()=>openTask(v.parentId,v.maeId)}));
  if(canWrite){
    el.addEventListener("dragstart",e=>{ draggingBoardCard=true; e.dataTransfer.setData("text/plain",v.id); e.dataTransfer.effectAllowed="move"; el.classList.add("dragging"); });
    el.addEventListener("dragend",()=>{ draggingBoardCard=false; el.classList.remove("dragging"); clearCardDropMarks(); });
  }
  return el;
}
function moveEtapa(vid,colId){
  const [,pid,mid]=vid.split(":"); const t=tasks.find(x=>x.id===pid); if(!t) return;
  const prior=clone(t), n=clone(t), m=(n.maes||[]).find(x=>x.id===mid); if(!m) return;
  const map=etapaCols(), now=new Date().toISOString(), who=myName();
  const previousStatus=maeStatus(m);
  const log=txt=>{ n.hist=n.hist||[]; n.hist.unshift({id:uid(),at:now,by:who,txt,stageId:m.id,stageStatus:maeStatus(m)}); n.hist.length=Math.min(n.hist.length,80); };
  const column=COLS.find(c=>c.id===colId);
  if(!column||(m.colunaManual||map[previousStatus])===colId) return;
  const previousColumn=m.colunaManual;
  delete m.colunaManual;
  m.hoje=null;
  if(colId===map.done){
    delete m.movidaConcluida;
    m.itens.forEach(i=>{ if(!i.done){ i.done=true; i.by=who; i.at=now; } });
    m.doneAt=now; m.fase=null;
    log("concluiu a etapa “"+m.t+"” pelo quadro");
  }else{
    m.movidaConcluida=Boolean(m.itens.length&&m.itens.every(i=>i.done));
    if(colId===map.today){ m.fase="hoje"; m.hojeAt=now; }
    else if(colId===map.waiting&&map.waiting!==map.doing) m.fase="aguardando";
    else if(colId===map.doing) m.fase="andamento";
    else { m.fase="a-fazer"; m.colunaManual=column.id; }
    log("moveu a etapa “"+m.t+"” para "+column.name);
  }
  stampStagePhase(m,previousStatus,now);
  if(m.colunaManual!==previousColumn) m.faseDesde=now;
  autoStatus(n,prior); n.updatedAt=now;
  void persist(n,prior).then(ok=>{ if(ok) showUndo("Etapa “"+m.t+"” atualizada.",()=>{ const cur=tasks.find(x=>x.id===pid); if(cur) void persist(prior,n); }); });
}
function stampStagePhase(stage,previousStatus,now=new Date().toISOString()){
  if(stage.fase==="hoje"&&dayKey(stage.hojeAt)!==dayKey(now)) stage.hojeAt=now;
  const status=maeStatus(stage);
  if(status===previousStatus) return;
  stage.faseDesde=now;
  if(status==="doing"&&!stage.iniciouAt) stage.iniciouAt=now;
  if(status==="done") stage.doneAt=now;
  else if(previousStatus==="done") delete stage.doneAt;
}
function stampCardColumn(task,now=new Date().toISOString()){
  task.colDesde=now;
  if(!isOnb(task)&&task.status===etapaCols().today) task.hojeAt=now;
}
function renderOnbStrip(list){
  const el=$("#onbStrip"); el.replaceChildren();
  if(!(F.onbOnly&&view==="all")){ el.hidden=true; return; }
  const open=list.filter(t=>isOnbTask(t)&&t.status!=="done");
  const counts=new Map();
  open.forEach(t=>{ const a=onbStats(t).atual; const k=a?a.t:"Todas concluídas"; counts.set(k,(counts.get(k)||0)+1); });
  el.hidden=false;
  el.append(h("span",{class:"hint"},open.length+(open.length===1?" cliente em onboarding · etapa atual:":" clientes em onboarding · etapa atual:")));
  if(!open.length) el.append(h("span",{class:"hint"},"nenhum"));
  [...counts.entries()].forEach(([k,n])=>el.append(h("span",{class:"st"},k+" ",h("b",null,n))));
}

function renderColumns(board,list,sector){
  const cols=colsFor(sector), onb=sector==="onb";
  board.replaceChildren();
  board.classList.toggle("onb",onb); board.style.setProperty("--ncol",cols.length);
  cols.forEach(c=>{
    const items=sortColumn(list.filter(t=>colOf(t,cols)===c.id),c.id,onb);
    const body=h("div",{class:"col-b"});

    const recent = new Date(Date.now()-30*864e5).toISOString();
    const shown = FINAL_IDS.includes(c.id) && !showOlder ? items.filter(t=>isClientPinned(t)||!t.doneAt||t.doneAt>=recent) : items;
    shown.forEach(t=>{
      const card=cardEl(t);
      if(!t.virtual&&!isOnbTask(t)){
        const completion=completionMark(t);
        if(completion) card.append(completion);
      }
      card.append(activityMark(t));
      const age=columnAge(t,c);
      if(age) card.append(age);
      body.append(card);
    });
    const etapas=items.filter(t=>t.virtual).length;
    const maes=items.filter(t=>!t.virtual&&(isOnbTask(t)||isOnb(t))).length;
    const regular=items.length-etapas-maes;
    const countText=regular+(etapas?" +"+etapas+(etapas===1?" etapa":" etapas"):"")+
      (maes?" · "+maes+(maes===1?" mãe":" mães"):"");
    if(shown.length<items.length) body.append(h("button",{class:"add-inline",type:"button",onclick:()=>{showOlder=true;renderBoard();}},"Ver mais antigos"));
    if(!items.length) body.append(h("div",{class:"empty"},c.id==="done"?"Nada concluído ainda.":c.id==="entregue"?"Nenhum cliente entregue ainda.":onb?"Nenhum cliente nesta etapa.":"Nenhuma tarefa aqui."));
    if(canWrite&&c.id!=="done"&&c.id!=="entregue") body.append(h("button",{class:"add-inline",type:"button",onclick:()=>newTask(c.id,sector)},onb?"+ Novo cliente":"+ Adicionar tarefa"));
    const fin=FINAL_IDS.includes(c.id); let armed=false;
    const del=!canWrite||fin||cols.length<=2?null:h("button",{class:"col-x",type:"button",title:"Excluir coluna","aria-label":"Excluir coluna "+c.name,onclick:e=>{
      if(!armed){ armed=true; del.textContent=items.length?"Excluir? cards vão para "+cols.find(x=>x.id!==c.id).name:"Excluir?"; del.classList.add("armed"); setTimeout(()=>{ armed=false; if(del.isConnected){ del.textContent="✕"; del.classList.remove("armed"); } },4000); return; }
      deleteCol(sector,c.id); }},"✕");
    const col=h("section",{class:"col","aria-label":c.name,"data-col":c.id},
      h("div",{class:"col-h"},h("h2",null,canWrite?h("button",{class:"col-name",type:"button",title:"Clique para renomear",onclick:()=>startRename(sector,c.id)},c.name):c.name),h("span",{class:"col-r"},h("span",{class:"n"},countText),del)),body);
    col.addEventListener("dragover",e=>{
      if(!canWrite||!e.dataTransfer.types.includes("text/plain")) return;
      e.preventDefault(); clearCardDropMarks(); col.classList.add("over");
      if(!organizationReady) return;
      const {node,after}=cardDropTarget(body,e.clientY);
      node?.classList.add(after?"drop-after":"drop-before");
    });
    col.addEventListener("dragleave",e=>{ if(!col.contains(e.relatedTarget)) clearCardDropMarks(); });
    col.addEventListener("drop",e=>{
      e.preventDefault(); draggingBoardCard=false; clearCardDropMarks();
      const dragged=e.dataTransfer.getData("text/plain");
      if(!onb&&canWrite&&dragged.startsWith("v:")){ moveEtapa(dragged,c.id); return; }
      const task=tasks.find(t=>t.id===dragged);
      if(!canWrite||!task||isOnb(task)!==onb) return;
      const shown=(isOnbTask(task)&&sprintAdvancement(task,COLS,todayStr())?.status)||task.status;
      if(!organizationReady){
        if(shown!==c.id) moveTask(task.id,c.id,false);
        return;
      }
      const {node,after}=cardDropTarget(body,e.clientY);
      const reorder=()=>reorderCards(task,c.id,node?.dataset.id,after);
      if(shown!==c.id) moveTask(task.id,c.id,false,reorder);
      else if(node) void reorder();
    });
    board.append(col);
  });
  if(!canWrite) return;
  board.style.setProperty("--ncol",cols.length+1);
  board.append(h("div",{class:"col-add"},h("button",{class:"add-inline",type:"button",onclick:()=>addCol(sector)},"+ Nova coluna")));
}
function render(){ renderTabs(); renderFilters(); renderBoard(); }

/* ---------- gravação ---------- */

function reportError(label,error){ console.warn(label,error?.code||error?.name||"erro"); setStatus(label,true); }
function putTask(t){
  taskEpoch+=1;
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
async function persist(t, base){
  if(MODE!=="ok"||!DB||!canWrite) return false;
  const prior=base??tasks.find(x=>x.id===t.id);
  let actor;
  if(isOnbTask(t)){
    actor=editingIdentity()||await chooseEditingIdentity();
    if(!actor) return false;
    const existing=new Set((prior?.hist||[]).map(event=>event.id));
    const by=actor.name||nameOf(actor.memberId);
    for(const event of t.hist||[]) if(!existing.has(event.id)) event.by=by;
    const previousItems=new Map((prior?.maes||[]).flatMap(stage=>stage.itens).map(item=>[item.id,item]));
    for(const stage of t.maes||[]) for(const item of stage.itens){
      if(item.done&&!previousItems.get(item.id)?.done) item.by=by;
    }
  }
  putTask(t); redrawTasks();
  return enqueue(t.id,async()=>{
    try {
      await DB.saveTask(t,prior,actor);
      if(!prior){
        if(t.copyFrom) await DB.copyAttachments(t.copyFrom,t.id);
        for(const item of pendingFiles.get(t.id)||[]) await DB.upload(t.id,item.blob,item.name,item.type,item.id);
        pendingFiles.delete(t.id);
        for(const comment of t.comments||[]) await DB.comment(t.id,comment);
      }
      await refreshTask(t.id,t);
      setStatus("Salvo · "+nowHM()); return true;
    } catch(error){
      try { await refreshTask(t.id,t); } catch {
        if(tasks.find(x=>x.id===t.id)===t){
          if(prior) putTask(prior); else tasks=tasks.filter(x=>x.id!==t.id);
        }
      }
      redrawTasks(); reportError("Falha ao salvar a tarefa.",error); return false;
    }
  });
}
async function refreshTask(id,expected){
  const fresh=await DB.getTask(id);
  if(expected&&tasks.find(task=>task.id===id)!==expected) return fresh;
  if(fresh) putTask(fresh); else { taskEpoch+=1; tasks=tasks.filter(t=>t.id!==id); }
  redrawTasks();
  return fresh;
}
function moveTask(id,status,force,after){
  if(!canWrite) return;
  const t=tasks.find(x=>x.id===id); if(!t) return;
  const shown=(isOnbTask(t)&&sprintAdvancement(t,COLS,todayStr())?.status)||t.status;
  if(shown===status) return;
  const valid=colsFor(isOnb(t)?"onb":"all").some(c=>c.id===status); if(!valid) return;
  if(isOnb(t)&&status==="entregue"&&!force&&pendentes(t).length){ confirmEntrega(t,()=>moveTask(id,status,true,after)); return; }
  const n={...t,status,ordem:null,updatedAt:new Date().toISOString()};
  stampCardColumn(n,n.updatedAt);
  if(isOnbTask(n)) n.colunaManual=n.updatedAt;
  if(isOnb(t)){
    n.etapaDesde=n.updatedAt;
    if(status==="entregue") n.doneAt=n.etapaDesde; else delete n.doneAt;
  }else{
    if(status==="done") n.doneAt=n.updatedAt; else delete n.doneAt;
    if(status!=="waiting") n.aguardando="";
  }
  void persist(n).then(ok=>{ if(ok) after?.(); });
}

async function deleteTask(id){
  if(!canWrite) return false;
  const opened=draft?.id===id;
  if(opened){ clearTimeout(saveTimer); saveTimer=null; }
  try{
    await enqueue(id,()=>DB.deleteTask(id));
    taskEpoch+=1; tasks=tasks.filter(t=>t.id!==id);
    if(draft?.id===id) closeScrim(); else redrawTasks();
    return true;
  }catch(error){ reportError("Falha ao excluir.",error); return false; }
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
function newTask(status,sector=view){
  if(MODE!=="ok"||!canWrite) return;
  draftBase=null;
  const s=sector==="all"||!SETORES[sector]?firstStd():sector;
  if(s==="onb"){
    const st=ONB_COLS.some(c=>c.id===status)&&status!=="entregue"?status:ONB_COLS[0].id;
    draft={id:uid(),title:"",setor:"onb",cat:"Novo cliente",status:st,prio:"media",resps:myEmail()&&member(myEmail())?[myEmail()]:[],resp:"",insta:"",pacote:"",time:"",gestor:"",dataEntrada:todayStr(),contrato:"",orcamento:"",reuniaoData:"",reuniaoHora:"",reuniaoStatus:"",pagamento:"",procedimento:"",perfilStatus:"Pendente",linkDrive:"",linkTrello:"",desc:"",checklist:onbChecklist(),comments:[],anexos:[],createdAt:new Date().toISOString(),etapaDesde:new Date().toISOString(),createdBy:myName()};
    draftIsNew=true; renderModal(); openScrim(); setTimeout(()=>{const i=$("#fTitle"); i&&i.focus();},30); return;
  }
  draft={id:uid(),title:"",desc:"",setor:s,cat:SETORES[s].cats[0],status:COLS.some(c=>c.id===status)&&status!=="done"?status:COLS[0].id,prio:"media",prazo:"",hora:"",resps:[],resp:"",cliente:"",link:"",aguardando:"",checklist:[],comments:[],anexos:[],createdAt:new Date().toISOString(),createdBy:myName()};
  draftIsNew=true; renderModal(); openScrim(); setTimeout(()=>{const i=$("#fTitle"); i&&i.focus();},30);
}
let FOCUS_MAE=null;
let focusClientFlow=false, clientFlowOpen=false;
function setDraftKind(kind){
  if(!draftIsNew||!draft) return;
  if(kind==="onboarding"&&!isOnbTask(draft)) draft={...draft,setor:ONBTASK_SETOR,cat:"Onboarding",maes:buildMaes(),hist:[],repetirDias:[]};
  else if(kind==="normal"&&isOnbTask(draft)){
    const setor=firstStd(), {maes,hist,...normal}=draft;
    draft={...normal,setor,cat:SETORES[setor].cats[0]};
  }
  renderModal(); $("#fTitle")?.focus();
}

function openTask(id,focusMae,showFlow=false){
  const t=tasks.find(x=>x.id===id); if(!t) return;
  FOCUS_MAE=focusMae??null;
  focusClientFlow=clientFlowOpen=showFlow;
  draft=JSON.parse(JSON.stringify(t)); draft.resps=respsOf(draft).slice(); draft.hora=draft.hora||""; draft.checklist=draft.checklist||[]; draft.anexos=Array.isArray(draft.anexos)?draft.anexos:[]; draft.comments=draft.comments||[];
  draftBase=clone(draft); draftIsNew=false; renderModal(); openScrim();
}
function makeCopy(source,suffix){
  const c=clone(source);
  c.copyFrom=source.id; c.id=uid(); c.title=(c.title||"").slice(0,500-suffix.length)+suffix;
  if(c.status==="done") c.status=COLS[0].id;
  for(const key of ["doneAt","updatedAt","proxGerada","visivelEm","ordem","repetirDias","serieId","instancia","autoHoje","fixado","hojeAt","colDesde","colunaManual","iniciouAt"]) delete c[key];
  c.checklist=(c.checklist||[]).map(x=>Object.assign({t:x.t,done:false},x.etapa?{etapa:x.etapa}:{}));
  if(isOnb(c)){ c.status=ONB_COLS[0].id; c.etapaDesde=new Date().toISOString(); }
  if(isOnbTask(c)){
    c.maes=(c.maes||[]).map(m=>({id:uid(),t:m.t,resp:m.resp,itens:m.itens.map(i=>({id:uid(),t:i.t,resp:i.resp,done:false}))}));
    c.hist=[];
    delete c.cardMoves;
  }
  c.comments=[]; c.createdAt=new Date().toISOString(); c.createdBy=myName();
  return c;
}
async function duplicate(amount){
  if(!draft||MODE!=="ok"||!canWrite) return;
  flush();
  const count=Math.max(1,Math.min(50,parseInt(amount,10)||1));
  if(count===1){
    draft=makeCopy(draft," (cópia)"); draftBase=null; draftIsNew=true; renderModal();
    setTimeout(()=>{const i=$("#fTitle"); if(i){i.focus(); i.select();}},30);
    return;
  }
  const source=clone(draft);
  closeScrim();
  let saved=0;
  for(let i=1;i<=count;i++){
    if(await persist(makeCopy(source," (cópia "+i+")"))) saved++;
  }
  banner(saved+" de "+count+" cópias salvas.");
}
function fmtSize(b){ return b>=1048576?(b/1048576).toFixed(1).replace(".",",")+" MB":Math.max(1,Math.round(b/1024))+" KB"; }
function kindOf(a){ return a.tipo||(/\.csv$/i.test(a.name||"")?"csv":"pdf"); }
const imageTypes={jpg:"image/jpeg",png:"image/png",webp:"image/webp",gif:"image/gif"};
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
let viewerEpoch=0, viewerUrl=null;
function closeViewer(){
  viewerEpoch++;
  if(viewerUrl){
    const oldUrl=viewerUrl;
    setTimeout(()=>URL.revokeObjectURL(oldUrl),30000);
    viewerUrl=null;
  }
  const open=$("#vOpen");
  open.hidden=true;
  open.removeAttribute("href");
  $("#viewer").classList.remove("open");
  $("#vBody").replaceChildren();
}
async function openViewer(a){
  closeViewer();
  const epoch=viewerEpoch;
  const v=$("#viewer"), body=$("#vBody");
  $("#vName").textContent=a.name||"arquivo";
  const dl=$("#vDl"); dl.onclick=(e)=>downloadAnx(a,e.currentTarget);
  body.replaceChildren(h("div",{class:"hint",style:"padding:20px"},"Carregando arquivo…"));
  v.classList.add("open");
  try{
    const blob=await fetchAsset(a);
    if(epoch!==viewerEpoch) return;
    const kind=kindOf(a);
    const mime=imageTypes[kind]??(kind==="csv"?"text/csv":"application/pdf");
    viewerUrl=URL.createObjectURL(blob.slice(0,blob.size,mime));
    const open=$("#vOpen");
    open.href=viewerUrl; open.hidden=false;
    if(Object.hasOwn(imageTypes,kind)){
      body.replaceChildren(h("img",{src:viewerUrl,alt:a.name||"Imagem anexada",class:"viewer-image"}));
    }else if(kind==="csv"){
      const rows=parseCsv(await blob.text()); const max=1000;
      if(epoch!==viewerEpoch) return;
      const tbl=h("table",{class:"csv"});
      rows.slice(0,max).forEach((r,i)=>{ const tr=h("tr"); r.forEach(c=>tr.append(h(i===0?"th":"td",null,c))); tbl.append(tr); });
      body.replaceChildren(h("div",{class:"hint",style:"padding:8px 4px"},rows.length+" linhas"+(rows.length>max?" (mostrando as primeiras "+max+")":"")),h("div",{class:"tblwrap"},tbl));
    }else{
      const lib=await ensurePdfJs();
      const pdf=await lib.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false}).promise;
      if(epoch!==viewerEpoch){ void pdf.destroy(); return; }
      body.replaceChildren(h("div",{class:"hint",style:"padding:8px 4px"},pdf.numPages+(pdf.numPages>1?" páginas":" página")));
      const w=Math.min(body.clientWidth-24,900);
      for(let p=1;p<=pdf.numPages;p++){
        if(epoch!==viewerEpoch) break;
        const page=await pdf.getPage(p); const vp0=page.getViewport({scale:1});
        if(epoch!==viewerEpoch) break;
        const scale=(w/vp0.width)*(window.devicePixelRatio||1); const vp=page.getViewport({scale});
        const c=document.createElement("canvas"); c.width=vp.width; c.height=vp.height; c.style.width=w+"px"; c.className="pdfpage";
        body.append(c);
        await page.render({canvasContext:c.getContext("2d"),viewport:vp}).promise;
      }
      void pdf.destroy();
    }
  }catch(e){
    if(epoch===viewerEpoch) body.replaceChildren(h("div",{class:"hint",style:"padding:20px"},"Não foi possível visualizar o arquivo. Use Baixar ou Abrir em nova aba quando disponível."));
  }
}

function persistDraft(){
  if(draftIsNew||!draft||!canWrite) return;
  const next=clone(draft), before=draftBase;
  draftBase=next;
  void persist(next,before).then(ok=>{
    if(draft?.id===next.id && !ok && draftBase===next){
      draftBase=before;
      if(!editingIdentity()){ refreshOpenTask(); redrawTasks(); }
    }
    if(ok&&isOnbTask(next)&&draft?.id===next.id&&draftBase===next&&!saveTimer) refreshOpenTask();
    const label=$("#savedLbl");
    if(label&&draft?.id===next.id) label.textContent=ok?"Salvo":editingIdentity()?"Falha ao salvar":"Alteração cancelada";
  });
}
function autoStatus(d,before){
  if(!isOnbTask(d)) return;
  (d.maes||[]).forEach(m=>{ const full=maeStatus(m)==="done";
    if(full){ if(!m.doneAt) m.doneAt=new Date().toISOString(); m.fase=null; m.hoje=null; } else if(m.doneAt) delete m.doneAt; });
  const s=onbStats(d);
  const wasComplete=before&&allStageWorkDone(before.maes||[]);
  if(d.colunaManual!==before?.colunaManual) return;
  if(s.complete&&!wasComplete&&d.status!=="done"){ d.status="done"; d.doneAt=new Date().toISOString(); stampCardColumn(d,d.doneAt); banner("Onboarding de "+(d.cliente||d.title)+" concluído e movido para "+(COLS.find(c=>c.id==="done")||{name:"Concluído"}).name+"."); }
  else if(!s.complete&&wasComplete&&d.status==="done"){ d.status=COLS[0].id; stampCardColumn(d); delete d.doneAt; }

}

function touch(){
  if(draft) autoStatus(draft,draftBase);
  if(isOnbTask(draft)&&$("#fStatus")) $("#fStatus").value=sprintAdvancement(draft,COLS,todayStr())?.status||draft.status;
  if(draftIsNew||!canWrite) return;
  const label=$("#savedLbl"); if(label) label.textContent="Salvando…";
  clearTimeout(saveTimer);
  saveTimer=setTimeout(()=>{saveTimer=null;persistDraft();},600);
  if(isOnbTask(draft)) renderBoard();
}
function flush(){
  if(saveTimer){clearTimeout(saveTimer);saveTimer=null;persistDraft();}
}
function openScrim(){ $("#scrim").classList.add("open"); }
function closeScrim(){
  flush();
  if(draftIsNew&&draft) pendingFiles.delete(draft.id);
  $("#scrim").classList.remove("open"); $("#modal").classList.remove("wide"); draft=null; draftBase=null;
  focusClientFlow=clientFlowOpen=false;
  render();
}

function field(label,ctrl,full,id){ return h("div",{class:"field"+(full?" full":"")},h("label",{for:id},label),ctrl); }
function bind(el,key,after){ el.addEventListener(el.tagName==="SELECT"||el.type==="date"?"change":"input",()=>{ draft[key]=el.value; if(after) after(); touch(); }); return el; }

function notifyText(){
  const n=draft.resps.length===1?(nameOf(draft.resps[0]).split(" ")[0]||""):"pessoal";
  const st=(colsFor(isOnb(draft)?"onb":"all").find(c=>c.id===draft.status)||{}).name;
  return "Olá, "+n+"! Você foi marcado(a) em "+(isOnb(draft)?"um onboarding":"uma tarefa")+" do quadro operacional da GREAT.\n\n"+
    (isOnb(draft)?"Cliente: ":"Tarefa: ")+(draft.title||"(sem título)")+"\n"+
    "Setor: "+(isOnbTask(draft)?"Onboarding":SETORES[draft.setor].name)+(isOnb(draft)?(draft.pacote?" · "+draft.pacote:""):" · "+draft.cat)+"\n"+
    (draft.cliente?"Cliente: "+draft.cliente+"\n":"")+
    "Prioridade: "+(PRIOS[draft.prio]||PRIOS.media).n+"\n"+
    (draft.prazo?"Prazo: "+draft.prazo.split("-").reverse().join("/")+(draft.hora?" às "+draft.hora:"")+"\n":"")+
    (isOnb(draft)?"Etapa: ":"Status: ")+st+"\n\nAbra o quadro para ver os detalhes.";
}

function flowSvg(tag,attributes={},text){
  const node=document.createElementNS("http://www.w3.org/2000/svg",tag);
  for(const [key,value] of Object.entries(attributes)) node.setAttribute(key,value);
  if(text!==undefined) node.textContent=text;
  return node;
}
function flowAnchor([,x,y,,kind],side){
  const halfWidth=kind instanceof RegExp?59:kind==="start"||kind==="end"?10:16;
  const halfHeight=kind instanceof RegExp?22:halfWidth;
  return {left:[x-halfWidth,y],right:[x+halfWidth,y],top:[x,y-halfHeight],bottom:[x,y+halfHeight]}[side];
}
function renderFlow(svg,stages,goToStage){
  const nodes=new Map(FLOW_NODES.map(node=>[node[0],node]));
  const used=new Set();
  const arrowId="flow-arrow-"+uid();
  const defs=flowSvg("defs");
  const arrow=flowSvg("marker",{id:arrowId,markerWidth:8,markerHeight:8,refX:7,refY:4,orient:"auto"});
  arrow.append(flowSvg("path",{d:"M0 0 8 4 0 8Z",fill:"#655861"}));
  defs.append(arrow);
  svg.replaceChildren(defs);
  FLOW_LANES.forEach((role,index)=>{
    svg.append(flowSvg("rect",{x:1,y:index*110,width:FLOW_WIDTH-2,height:110,class:"flow-lane lane-"+(index%2)}),
      flowSvg("text",{x:13,y:index*110+22,class:"flow-role"},role));
  });
  for(const [source,target,{from="right",to="left",via=[],label}={}] of FLOW_EDGES){
    const points=[flowAnchor(nodes.get(source),from),...via,flowAnchor(nodes.get(target),to)];
    svg.append(flowSvg("polyline",{class:"flow-edge",points:points.map(point=>point.join(",")).join(" "),"marker-end":"url(#"+arrowId+")"}));
    if(label) svg.append(flowSvg("text",{x:label[1],y:label[2],class:"flow-edge-label"},label[0]));
  }
  for(const [,x,y,lines,kind] of FLOW_NODES){
    const group=flowSvg("g",{transform:"translate("+x+" "+y+")"});
    svg.append(group);
    if(kind==="start"||kind==="end"){
      group.append(flowSvg("circle",{r:10,class:"flow-"+kind}),flowSvg("text",{y:27,class:"flow-node-label"},lines[0]));
      continue;
    }
    if(!(kind instanceof RegExp)){
      group.append(flowSvg("path",{d:"M0 -16 16 0 0 16 -16 0Z",class:"flow-gateway"}));
      if(kind==="parallel") group.append(flowSvg("text",{y:5,class:"flow-plus"},"+"));
      else lines.forEach((line,i)=>group.append(flowSvg("text",{y:29+i*12,class:"flow-node-label"},line)));
      continue;
    }
    const stage=stages.find(item=>!used.has(item.id)&&kind.test(norm(maeBase(item.t))));
    const status=stage?maeStatus(stage):"unlinked";
    group.setAttribute("class","flow-node "+status);
    group.append(flowSvg("rect",{x:-59,y:-22,width:118,height:44,rx:6}));
    lines.forEach((line,i)=>group.append(flowSvg("text",{y:-2+(i-(lines.length-1)/2)*12,class:"flow-node-label"},line)));
    if(!stage) continue;
    used.add(stage.id);
    const count=stage.itens.filter(item=>item.done).length+"/"+stage.itens.length;
    group.append(flowSvg("text",{y:16,class:"flow-node-count"},count));
    group.setAttribute("role","button");
    group.setAttribute("tabindex","0");
    group.setAttribute("aria-label",stage.t+" · "+ST_LABEL[status]+" · "+count);
    group.addEventListener("click",()=>goToStage(stage.id));
    group.addEventListener("keydown",event=>{
      if(event.key!=="Enter"&&event.key!==" ") return;
      event.preventDefault(); goToStage(stage.id);
    });
  }
  return stages.filter(stage=>!used.has(stage.id));
}
function createClientFlow(container,goToStage){
  const svg=flowSvg("svg",{viewBox:"0 0 "+FLOW_WIDTH+" "+FLOW_HEIGHT,role:"group","aria-label":"Fluxo do processo em raias"});
  const scroll=h("div",{class:"flow-scroll",tabindex:0,"aria-label":"Navegar pelo fluxo"},svg);
  const extra=h("div",{class:"flow-extra"});
  const legend=h("div",{class:"flow-legend"},
    h("span",{class:"flow-key todo"},"Não iniciada"),h("span",{class:"flow-key doing"},"Em andamento"),
    h("span",{class:"flow-key done"},"Concluída"),h("span",{class:"flow-key unlinked"},"Sem vínculo"));
  const inline=h("div",{class:"flow-inline"},scroll);
  let scale=.85, previousView, pinch;
  function zoom(value,x=scroll.clientWidth/2,y=scroll.clientHeight/2){
    const point=[(scroll.scrollLeft+x)/scale,(scroll.scrollTop+y)/scale];
    scale=Math.max(.16,Math.min(3,value));
    svg.style.width=(FLOW_WIDTH*scale)+"px";
    svg.style.height=(FLOW_HEIGHT*scale)+"px";
    scroll.scrollLeft=point[0]*scale-x;
    scroll.scrollTop=point[1]*scale-y;
  }
  function fit(){
    zoom(Math.min(scroll.clientWidth/FLOW_WIDTH,scroll.clientHeight/FLOW_HEIGHT),0,0);
    scroll.scrollTo(0,0);
  }
  const full=h("dialog",{class:"flow-full","aria-label":"Fluxo do cliente em tela cheia"});
  const fullView=h("div",{class:"flow-full-view"});
  const close=()=>full.close();
  function tools(fullscreen){
    return h("div",{class:"flow-tools"},
      h("button",{class:"btn small",type:"button","aria-label":"Diminuir zoom",onclick:()=>zoom(scale/1.25)},"−"),
      h("button",{class:"btn small",type:"button","aria-label":"Aumentar zoom",onclick:()=>zoom(scale*1.25)},"+"),
      fullscreen?h("button",{class:"btn small",type:"button",onclick:fit},"Ajustar à tela"):null,
      fullscreen?h("button",{class:"btn small",type:"button",onclick:close},"Fechar")
        :h("button",{class:"btn small",type:"button",onclick:()=>{
          previousView={scale,x:scroll.scrollLeft,y:scroll.scrollTop};
          fullView.append(scroll); full.showModal();
          requestAnimationFrame(fit);
        }},"⤢ Ampliar"));
  }
  full.append(tools(true),fullView);
  full.addEventListener("close",()=>{
    inline.append(scroll);
    zoom(previousView.scale,0,0);
    scroll.scrollTo(previousView.x,previousView.y);
  });
  scroll.addEventListener("wheel",event=>{
    if(!event.ctrlKey) return;
    event.preventDefault();
    const box=scroll.getBoundingClientRect();
    zoom(scale*Math.exp(-event.deltaY/350),event.clientX-box.left,event.clientY-box.top);
  },{passive:false});
  scroll.addEventListener("touchmove",event=>{
    if(event.touches.length!==2) { pinch=null; return; }
    event.preventDefault();
    const [a,b]=event.touches;
    const box=scroll.getBoundingClientRect();
    const next={distance:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),
      x:(a.clientX+b.clientX)/2-box.left,y:(a.clientY+b.clientY)/2-box.top};
    if(pinch?.distance&&next.distance){
      zoom(scale*next.distance/pinch.distance,pinch.x,pinch.y);
      scroll.scrollLeft+=pinch.x-next.x; scroll.scrollTop+=pinch.y-next.y;
    }
    pinch=next;
  },{passive:false});
  for(const event of ["touchend","touchcancel"]) scroll.addEventListener(event,()=>{ pinch=null; });
  container.append(legend,tools(false),inline,extra,full);
  zoom(scale,0,0);
  return stages=>{
    const jump=id=>{
      if(full.open) close();
      goToStage(id);
    };
    const remaining=renderFlow(svg,stages,jump);
    extra.replaceChildren();
    if(remaining.length) extra.append(h("strong",null,"Outras etapas do onboarding"),
      h("ul",null,remaining.map(stage=>h("li",null,h("button",{class:"btn small",type:"button",
        onclick:()=>jump(stage.id)},stage.t+" · "+ST_LABEL[maeStatus(stage)])))));
  };
}

function renderModal(){
  const m=$("#modal"); m.replaceChildren();
  const d=draft;
  const onb=isOnb(d), ot=isOnbTask(d);
  m.classList.toggle("wide",ot);
  const title=bind(h("input",{id:"fTitle",class:"big",value:d.title,placeholder:onb?"Nome do Dr.(a). Ex.: Dra. Joana Kim":"Ex.: Subir campanha de WhatsApp – Dra. Joana"}),"title");
  const setor=h("select",{id:"fSetor"},Object.entries(SETORES).filter(([k])=>k!=="onb").map(([k,s])=>h("option",{value:k,selected:d.setor===k},s.name)));
  const cat=h("select",{id:"fCat"});
  const fillCats=()=>{ if(ot) return; cat.replaceChildren(...SETORES[d.setor].cats.map(c=>h("option",{value:c,selected:d.cat===c},c))); if(!SETORES[d.setor].cats.includes(d.cat)){d.cat=SETORES[d.setor].cats[0];cat.value=d.cat;} };
  fillCats();
  bind(setor,"setor",fillCats); bind(cat,"cat");
  const shownStatus=(ot&&sprintAdvancement(d,COLS,todayStr())?.status)||d.status;
  const status=bind(h("select",{id:"fStatus"},colsFor(onb?"onb":"all").map(c=>h("option",{value:c.id,selected:shownStatus===c.id},c.name))),"status",()=>{
    stampCardColumn(d);
    if(ot) d.colunaManual=d.colDesde;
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
        avatar(e),nameOf(e)));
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
  const desc=bind(h("textarea",{id:"fDesc",class:"desc-full",placeholder:"O que precisa ser feito, contexto, observações"},d.desc||""),"desc");
  const grow=(field,min,max=Infinity)=>{
    field.style.height="auto";
    field.style.height=Math.max(min,Math.min(max,field.scrollHeight+2))+"px";
  };
  desc.addEventListener("input",()=>grow(desc,80));
  requestAnimationFrame(()=>grow(desc,80));

  const notify=h("div",{class:"notify",id:"notify"});
  function renderNotify(){
    notify.replaceChildren();
    if(!d.resps.length){ notify.hidden=true; return; }
    notify.hidden=false;
    const copyBtn=h("button",{class:"btn small",type:"button",onclick:async()=>{ try{ await navigator.clipboard.writeText(notifyText()); copyBtn.textContent="Aviso copiado"; }catch(e){ copyBtn.textContent="Não foi possível copiar"; } setTimeout(()=>copyBtn.textContent="Copiar aviso",2000); }},"Copiar aviso");
    notify.append(h("span",null,(d.resps.length>1?"Responsáveis: ":"Responsável: "),h("span",{class:"addr"},d.resps.map(nameOf).join(", "))),
      h("span",{class:"spacer"}),copyBtn);
  }
  renderNotify();

  // checklist
  const ckBox=h("div",{class:"check"});
  let draggingItem=null;
  const ckNote=h("div",{class:"hint ck-note","aria-live":"polite"});
  function checklistOwner(item,index){
    const ids=team.map(m=>m.email);
    if(item.resp&&!ids.includes(item.resp)) ids.push(item.resp);
    const select=h("select",{"aria-label":"Responsável pelo item “"+item.t+"”",disabled:!canWrite},
      h("option",{value:""},"Sem responsável"),
      ids.map(id=>h("option",{value:id,selected:item.resp===id},nameOf(id))));
    select.addEventListener("change",()=>{
      if(draftIsNew){ item.resp=select.value||null; renderCk(); }
      else void changeChecklist("atribuir",{id:item.id,resp:select.value||null},index);
    });
    return h("span",{class:"ck-resp"+(item.resp?"":" empty")},
      item.resp?avatar(item.resp):h("span",{class:"av none",title:"Definir responsável"},"+"),select);
  }
  async function moveChecklist(from,to,after){
    const item=d.checklist[from], target=d.checklist[to];
    if(!canWrite||!item||!target||from===to) return false;
    if(!draftIsNew) return changeChecklist("mover",{id:item.id,target:target.id,after},from);
    if(onb&&target.etapa) item.etapa=target.etapa;
    d.checklist.splice(from,1);
    d.checklist.splice(d.checklist.indexOf(target)+Number(after),0,item);
    renderCk();
    return true;
  }
  function clearChecklistMarks(){
    ckBox.querySelectorAll(".ck-before,.ck-after").forEach(row=>row.classList.remove("ck-before","ck-after"));
  }
  function checklistTarget(y){
    const rows=[...ckBox.querySelectorAll(".ck:not(.dragging)")];
    const next=rows.find(row=>{
      const box=row.getBoundingClientRect();
      return y<box.top+box.height/2;
    });
    return next?{row:next,after:false}:{row:rows.at(-1),after:true};
  }
  ckBox.addEventListener("dragover",event=>{
    if(draggingItem===null) return;
    event.preventDefault(); clearChecklistMarks();
    const {row,after}=checklistTarget(event.clientY);
    row?.classList.add(after?"ck-after":"ck-before");
  });
  ckBox.addEventListener("drop",event=>{
    if(draggingItem===null) return;
    event.preventDefault(); clearChecklistMarks();
    const {row,after}=checklistTarget(event.clientY);
    if(row) void moveChecklist(draggingItem,Number(row.dataset.index),after);
    draggingItem=null;
  });
  function renderCk(){
    ckBox.replaceChildren();
    let lastG=null;
    d.checklist.forEach((c,i)=>{
      if(onb&&c.etapa!==lastG){ lastG=c.etapa; const col=ONB_COLS.find(x=>x.id===c.etapa); const grp=d.checklist.filter(x=>x.etapa===c.etapa);
        ckBox.append(h("div",{class:"ck-g"+(c.etapa===d.status?" cur":"")},((col&&col.name)||"Outros")+" · "+grp.filter(x=>x.done).length+"/"+grp.length+(c.etapa===d.status?" · etapa atual":""))); }
      const cb=h("input",{type:"checkbox",id:"ck"+i,checked:c.done,onchange:()=>{if(draftIsNew){c.done=cb.checked;renderCk();}else void changeChecklist("marcar",{...c,done:cb.checked},i);}});
      cb.setAttribute("aria-label",c.t); cb.disabled=!canWrite;
      const handle=h("button",{type:"button",class:"ck-h",draggable:"true",title:"Arraste ou use as setas para mudar a ordem",
        "aria-label":"Mover item “"+c.t+"”",onkeydown:async event=>{
          if(!["ArrowUp","ArrowDown"].includes(event.key)) return;
          event.preventDefault();
          const after=event.key==="ArrowDown", target=i+(after?1:-1);
          if(await moveChecklist(i,target,after)) ckBox.querySelector('.ck[data-index="'+target+'"] .ck-h')?.focus();
        }},"⋮⋮");
      const remove=removeButton("ck-x","Excluir item “"+c.t+"”",()=>{
        if(draftIsNew){d.checklist.splice(i,1);renderCk();}
        else void changeChecklist("remover",c,i);
      });
      const row=h("div",{class:"ck"+(c.done?" done":""),"data-index":i},
        canWrite&&(draftIsNew||organizationReady)&&handle,cb,h("span",null,c.t),
        (draftIsNew||organizationReady)&&checklistOwner(c,i),canWrite&&remove);
      handle.addEventListener("dragstart",event=>{
        draggingItem=i; event.dataTransfer.setData("text/ck",String(i)); event.dataTransfer.effectAllowed="move";
        row.classList.add("dragging");
      });
      handle.addEventListener("dragend",()=>{
        draggingItem=null; row.classList.remove("dragging"); clearChecklistMarks();
      });
      ckBox.append(row);
    });
    if(!d.checklist.length) ckBox.append(h("div",{class:"hint"},"Quebre a tarefa em etapas. Ex.: subir campanha → conferir criativos → enviar print no grupo."));
  }
  if(!ot) renderCk();
  const ckIn=h("textarea",{id:"ckNew",rows:1,class:"ck-in",placeholder:"Nova etapa ou vários itens, um por linha",
    "aria-label":"Novos itens do checklist",onkeydown:e=>{
      if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){ e.preventDefault(); void addCk(); }
    }});
  ckIn.addEventListener("input",()=>grow(ckIn,38,220));
  async function addCk(){
    if(!canWrite||ckIn.disabled) return;
    const lines=ckIn.value.split(/\r?\n/).map(line=>line.replace(
      /^\s*(?:[-–—•*·▪●○◦☐☑✓✔]+|\[\s?[xX]?\s?\]|\(?\d{1,3}[.)-]|[a-zA-Z][.)])\s+/,"").trim()).filter(Boolean);
    if(!lines.length) return;
    if(lines.length>100||lines.some(line=>line.length>2000)){
      ckNote.textContent="Adicione até 100 itens, com até 2.000 caracteres por item.";
      return;
    }
    if(draftIsNew){
      const items=lines.map(t=>onb?{t,done:false,etapa:d.status}:{t,done:false});
      const last=onb?d.checklist.findLastIndex(item=>item.etapa===d.status):-1;
      d.checklist.splice(last<0?d.checklist.length:last+1,0,...items);
      renderCk();
    }else{
      ckIn.disabled=true;
      const saved=lines.length===1||!organizationReady
        ? await addChecklistLines(lines) : await changeChecklist("adicionar-varios",{lines});
      ckIn.disabled=false;
      if(!saved) return;
    }
    ckIn.value=""; grow(ckIn,38,220); ckIn.focus();
    ckNote.textContent=lines.length===1?"":"Itens adicionados: "+lines.length+".";
  }
  async function addChecklistLines(lines){
    for(let i=0;i<lines.length;i++){
      if(!await changeChecklist("adicionar",{t:lines[i]})){
        ckIn.value=lines.slice(i).join("\n");
        return false;
      }
    }
    return true;
  }
  const ckEntry=h("div",{class:"row ck-row"},ckIn,h("button",{class:"btn",type:"button",onclick:addCk},"Adicionar"));

  async function changeChecklist(action,item,index){
    if(!canWrite) return false;
    flush();
    try{
      const items=await enqueue(d.id,()=>DB.editChecklist(d.id,action,item,index));
      if(draft===d){ d.checklist=items; renderCk(); }
      await refreshTask(d.id);
      return true;
    }catch(error){ if(draft===d) renderCk(); reportError("Falha ao alterar o checklist.",error); return false; }
  }

  function ownerPicker(cur,label,onpick){
    const ids=team.map(x=>x.email); if(cur&&!ids.includes(cur)) ids.push(cur);
    const s=h("select",{"aria-label":label,disabled:!canWrite},h("option",{value:""},"Sem responsável"),ids.map(id=>h("option",{value:id,selected:cur===id},nameOf(id))));
    s.addEventListener("change",()=>onpick(s.value||null));
    return h("span",{class:"ck-resp"+(cur?"":" empty")},cur?avatar(cur):h("span",{class:"av none",title:"Definir responsável"},"+"),s);
  }

  // cards-mãe da tarefa de onboarding
  const maeBox=h("div",{class:"maes"});
  const openMaes=new Set();
  const me=myEmail();
  let soMinhas=false, stFil="";
  const flowBody=ot?h("div",{class:"client-flow-body"}):null;
  const flowDetails=ot?h("details",{class:"client-flow",open:clientFlowOpen},
    h("summary",null,"Fluxo do cliente"),flowBody):null;
  const refreshFlow=flowBody?createClientFlow(flowBody,jumpToStage):null;
  function jumpToStage(id){
    openMaes.add(id);
    soMinhas=false; stFil="";
    mineTog.querySelector("input").checked=false;
    renderMaes();
    const target=maeBox.querySelector('.mae[data-m="'+CSS.escape(id)+'"]>summary');
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:"center"});
  }
  function updateFlow(){
    if(flowDetails?.open) refreshFlow(d.maes??[]);
  }
  flowDetails?.addEventListener("toggle",()=>{
    if(draft!==d||!flowDetails.isConnected) return;
    clientFlowOpen=flowDetails.open;
    updateFlow();
  });
  const stBar=h("div",{class:"stfil",role:"group","aria-label":"Filtrar etapas por situação"});
  function renderStBar(){
    stBar.replaceChildren();
    const cnt={today:0,doing:0,waiting:0,done:0,todo:0}; (d.maes||[]).forEach(m=>cnt[maeStatus(m)]++);
    [["","Todas",(d.maes||[]).length],["today","Hoje",cnt.today],["doing","Em andamento",cnt.doing],["waiting","Aguardando terceiros",cnt.waiting],["todo","A fazer",cnt.todo],["done","Concluídas",cnt.done]].forEach(([k,l,n])=>
      stBar.append(h("button",{type:"button",class:"chip","aria-pressed":String(stFil===k),onclick:()=>{ stFil=k; renderMaes(); }},l+" ",h("b",null,n))));
  }
  const mineTog=h("label",{class:"mine-tog"},h("input",{type:"checkbox",onchange:e=>{ soMinhas=e.target.checked; renderMaes(); }}),"Só as minhas");
  const logEv=(txt,at=new Date().toISOString(),stageId,stageStatus)=>{ d.hist=d.hist||[]; d.hist.unshift({id:uid(),at,by:myName(),txt,stageId,stageStatus}); if(d.hist.length>80) d.hist.length=80; renderHist(); };
  const snapshot=()=>clone(d.maes);
  const undoTo=snap=>()=>{ if(draft!==d) return; d.maes=snap; renderMaes(); touch(); };
  let maeDrag=null;
  const clearMaeMarks=()=>maeBox.querySelectorAll(".mae.ck-before,.mae.ck-after").forEach(r=>r.classList.remove("ck-before","ck-after"));
  const maeTarget=y=>{ const rows=[...maeBox.querySelectorAll(".mae:not(.dragging)")]; const nx=rows.find(r=>{ const b=r.getBoundingClientRect(); return y<b.top+b.height/2; }); return nx?{row:nx,after:false}:{row:rows.at(-1),after:true}; };
  maeBox.addEventListener("dragover",e=>{ if(maeDrag===null) return; e.preventDefault(); clearMaeMarks(); const {row,after}=maeTarget(e.clientY); row?.classList.add(after?"ck-after":"ck-before"); });
  maeBox.addEventListener("drop",e=>{ if(maeDrag===null) return; e.preventDefault(); clearMaeMarks(); const {row,after}=maeTarget(e.clientY);
    if(row){ const ids=d.maes.map(m=>m.id); let to=ids.indexOf(row.dataset.m)+Number(after); if(maeDrag<to) to--; const f=maeDrag; maeDrag=null; const [x]=d.maes.splice(f,1); d.maes.splice(to,0,x); renderMaes(); touch(); } maeDrag=null; });
  const whenTxt=iso=>{ const dt=new Date(iso); return isNaN(dt)?"":dt.toLocaleString("pt-BR",{timeZone:saoPaulo,day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}); };
  function renderMaes(){
    d.maes=d.maes||[];
    const st=onbStats(d), td=todayStr();
    maeBox.replaceChildren();
    if(!d.maes.length) maeBox.append(h("div",{class:"hint"},"Nenhum card-mãe ainda. Adicione abaixo."));
    if(FOCUS_MAE){ openMaes.add(FOCUS_MAE); const fm=FOCUS_MAE; FOCUS_MAE=null; setTimeout(()=>maeBox.querySelector('.mae[data-m="'+fm+'"]')?.scrollIntoView({block:"center"}),60); }
    if(!openMaes.size){ d.maes.filter(m=>maeStatus(m)==="today").forEach(m=>openMaes.add(m.id)); if(!openMaes.size&&st.atual) openMaes.add(st.atual.id); }
    const moveMae=(from,to)=>{ if(to<0||to>=d.maes.length||from===to) return false; const [x]=d.maes.splice(from,1); d.maes.splice(to,0,x); renderMaes(); touch(); return true; };
    d.maes.forEach((mm,mi)=>{
      const n=mm.itens.length, dn=mm.itens.filter(x=>x.done).length, full=maeStatus(mm)==="done";
      const maeMine=!!me&&mm.resp===me;
      const visItens=mm.itens.map((it,ii)=>({it,ii})).filter(({it})=>!soMinhas||maeMine||it.resp===me);
      if(soMinhas&&!visItens.length) return;
      const mst=maeStatus(mm);
      if(stFil&&mst!==stFil) return;
      const det=h("details",{class:"mae st-"+mst+(full?" full":""),"data-m":mm.id,open:openMaes.has(mm.id)||soMinhas||(!!stFil&&stFil!=="done")});
      det.addEventListener("toggle",()=>{ if(det.open) openMaes.add(mm.id); else openMaes.delete(mm.id); });
      const mh=canWrite&&h("button",{type:"button",class:"ck-h",draggable:"true",title:"Arraste ou use as setas ↑ ↓ para mudar a ordem da etapa","aria-label":"Mover etapa “"+mm.t+"”",
        onclick:e=>e.preventDefault(),
        onkeydown:e=>{ if(!["ArrowUp","ArrowDown"].includes(e.key)) return; e.preventDefault(); const to=mi+(e.key==="ArrowDown"?1:-1);
          if(moveMae(mi,to)) maeBox.querySelectorAll(".mae>summary>.ck-h")[to]?.focus(); }},"⋮⋮");
      if(mh){ mh.addEventListener("dragstart",e=>{ e.stopPropagation(); maeDrag=mi; e.dataTransfer.setData("text/maecard",String(mi)); e.dataTransfer.effectAllowed="move"; det.classList.add("dragging"); });
        mh.addEventListener("dragend",()=>{ maeDrag=null; det.classList.remove("dragging"); clearMaeMarks(); }); }
      const late=mm.prazo&&mm.prazo<td&&!full;
      const sum=h("summary",null,mh,h("span",{class:"chev"},"▶"),h("span",{class:"mt"},(mi+1)+". "+mm.t),h("span",{class:"mst "+mst},ST_LABEL[mst]),
        mm.prazo&&h("span",{class:"mdate"+(late?" late":"")},(late?"Atrasada · ":"Até ")+fmtDate(mm.prazo)),
        h("span",{class:"progress"},h("i",{style:"width:"+(n?Math.round(dn/n*100):0)+"%"})),h("span",{class:"mn"},dn+"/"+n),
        ownerPicker(mm.resp,"Responsável pela etapa “"+mm.t+"”",v=>{ mm.resp=v; logEv("definiu "+(v?nameOf(v):"ninguém")+" como responsável por “"+mm.t+"”"); renderMaes(); touch(); }));
      const body=h("div",{class:"mae-b"});
      const moveItem=(from,to)=>{ if(to<0||to>=mm.itens.length||from===to) return false; const [x]=mm.itens.splice(from,1); mm.itens.splice(to,0,x); renderMaes(); touch(); return true; };
      let dragFrom=null;
      const clearMarks=()=>body.querySelectorAll(".ck-before,.ck-after").forEach(r=>r.classList.remove("ck-before","ck-after"));
      const target=y=>{ const rows=[...body.querySelectorAll(".ck:not(.dragging)")]; const nx=rows.find(r=>{ const b=r.getBoundingClientRect(); return y<b.top+b.height/2; }); return nx?{row:nx,after:false}:{row:rows.at(-1),after:true}; };
      body.addEventListener("dragover",e=>{ if(dragFrom===null) return; e.preventDefault(); clearMarks(); const {row,after}=target(e.clientY); row?.classList.add(after?"ck-after":"ck-before"); });
      body.addEventListener("drop",e=>{ if(dragFrom===null) return; e.preventDefault(); clearMarks(); const {row,after}=target(e.clientY);
        if(row){ let to=Number(row.dataset.i)+Number(after); if(dragFrom<to) to--; moveItem(dragFrom,to); } dragFrom=null; });
      visItens.forEach(({it,ii})=>{
        const cb=h("input",{type:"checkbox",checked:it.done,disabled:!canWrite,"aria-label":it.t,onchange:()=>{
          const now=new Date().toISOString(), previous=maeStatus(mm);
          delete mm.movidaConcluida;
          if(cb.checked&&!mm.iniciouAt) mm.iniciouAt=now;
          if(mm.fase==="a-fazer"){ mm.fase=null; delete mm.colunaManual; }
          it.done=cb.checked; if(it.done){ it.by=myName(); it.at=now; } else { delete it.by; delete it.at; }
          stampStagePhase(mm,previous,now);
          logEv((it.done?"concluiu":"reabriu")+" “"+it.t+"” ("+mm.t+")",now,mm.id,previous!==maeStatus(mm)?maeStatus(mm):null); renderMaes(); touch(); }});
        const handle=canWrite&&!soMinhas&&h("button",{type:"button",class:"ck-h",draggable:"true",title:"Arraste ou use as setas ↑ ↓ para mudar a ordem","aria-label":"Mover subtarefa “"+it.t+"”",
          onkeydown:e=>{ if(!["ArrowUp","ArrowDown"].includes(e.key)) return; e.preventDefault(); const to=ii+(e.key==="ArrowDown"?1:-1);
            if(moveItem(ii,to)) maeBox.querySelector('.mae[data-m="'+mm.id+'"] .ck[data-i="'+to+'"] .ck-h')?.focus(); }},"⋮⋮");
        const mine=!!me&&(it.resp===me||(maeMine&&!it.resp));
        const row=h("div",{class:"ck"+(it.done?" done":"")+(mine?" mine":""),"data-i":ii},handle,cb,
          h("span",{class:"wrap"},h("span",{class:"tx"},it.t),it.done&&it.by?h("small",{class:"who"},"✓ "+it.by+(it.at?" · "+whenTxt(it.at):"")):null),
          ownerPicker(it.resp,"Responsável pela subtarefa “"+it.t+"”",v=>{ it.resp=v; renderMaes(); touch(); }),
          canWrite&&removeButton("ck-x","Excluir subtarefa “"+it.t+"”",()=>{
            const snap=snapshot(), previous=maeStatus(mm), now=new Date().toISOString();
            mm.itens.splice(ii,1); stampStagePhase(mm,previous,now);
            logEv("excluiu a subtarefa “"+it.t+"”",now); renderMaes(); touch();
            showUndo("Subtarefa excluída.",undoTo(snap));
          }));
        if(handle){ handle.addEventListener("dragstart",e=>{ dragFrom=ii; e.dataTransfer.setData("text/mae",String(ii)); e.dataTransfer.effectAllowed="move"; row.classList.add("dragging"); });
          handle.addEventListener("dragend",()=>{ dragFrom=null; row.classList.remove("dragging"); clearMarks(); }); }
        body.append(row);
      });
      if(canWrite&&!soMinhas){
        const inp=h("input",{placeholder:"Nova subtarefa nesta etapa","aria-label":"Nova subtarefa em "+mm.t});
        const add=()=>{ const v=inp.value.trim(); if(!v) return; const previous=maeStatus(mm);
          mm.itens.push({id:uid(),t:v,done:false,resp:null}); stampStagePhase(mm,previous); renderMaes(); touch(); };
        inp.addEventListener("keydown",e=>{ if(e.key==="Enter"){e.preventDefault();add();} });
        body.append(h("div",{class:"mae-add"},inp,h("button",{class:"btn small",type:"button",onclick:add},"Adicionar")));
        let armed=false;
        const allBtn=h("button",{class:"btn small",type:"button",onclick:()=>{
          const snap=snapshot(), to=!full, now=new Date().toISOString(), previous=maeStatus(mm);
          delete mm.movidaConcluida; delete mm.colunaManual; mm.fase=null;
          if(to&&!mm.iniciouAt) mm.iniciouAt=now;
          mm.itens.forEach(i=>{ if(i.done!==to){ i.done=to; if(to){ i.by=myName(); i.at=now; } else { delete i.by; delete i.at; } } });
          stampStagePhase(mm,previous,now);
          logEv((to?"concluiu a etapa":"reabriu a etapa")+" “"+mm.t+"”",now,mm.id,maeStatus(mm)); renderMaes(); touch();
          showUndo(to?"Etapa marcada como concluída.":"Etapa reaberta.",undoTo(snap)); }},full?"Reabrir etapa":"Concluir etapa inteira");
        const fase=effectiveStagePhase(mm);
        const setFase=f=>{
          const previous=maeStatus(mm), now=new Date().toISOString();
          mm.hoje=null; delete mm.colunaManual; mm.fase=fase===f?null:f;
          if(f==="a-fazer"&&mm.fase) mm.colunaManual=etapaCols().todo;
          stampStagePhase(mm,previous,now);
          const action=mm.fase==="aguardando"?"colocou em aguardando terceiros a etapa":
            mm.fase==="hoje"?"marcou para hoje a etapa":
            mm.fase==="andamento"?"colocou em andamento a etapa":mm.fase==="a-fazer"?"moveu a etapa":"tirou de Hoje/Em andamento a etapa";
          logEv(action+" “"+mm.t+"”"+(mm.fase==="a-fazer"?" para A fazer":""),now,mm.id,previous!==maeStatus(mm)?maeStatus(mm):null);
          renderMaes(); touch();
        };
        const hojeBtn=!full&&h("span",{class:"seg",role:"group","aria-label":"Situação da etapa"},
          h("button",{type:"button","aria-pressed":String(fase==="a-fazer"),onclick:()=>setFase("a-fazer")},"A fazer"),
          h("button",{type:"button","aria-pressed":String(fase==="hoje"),onclick:()=>setFase("hoje")},"Fazer hoje"),
          h("button",{type:"button","aria-pressed":String(fase==="andamento"),onclick:()=>setFase("andamento")},"Em andamento"),
          h("button",{type:"button","aria-pressed":String(fase==="aguardando"),onclick:()=>setFase("aguardando")},"Aguardando terceiros"));
        const date=h("input",{type:"date",value:mm.prazo||"","aria-label":"Prazo da etapa "+mm.t});
        date.addEventListener("change",()=>{ const previous=maeStatus(mm); mm.prazo=date.value||null;
          stampStagePhase(mm,previous); renderMaes(); touch(); });
        const ren=h("button",{class:"btn ghost small",type:"button",onclick:()=>{
          const ri=h("input",{class:"col-in",value:mm.t,"aria-label":"Nome do card-mãe"});
          const end=ok=>{ if(ok&&ri.value.trim()&&ri.value.trim()!==mm.t){ mm.t=ri.value.trim(); touch(); } renderMaes(); };
          ri.addEventListener("keydown",e=>{ if(e.key==="Enter"){e.preventDefault();end(true);} if(e.key==="Escape"){e.preventDefault();end(false);} });
          ri.addEventListener("blur",()=>end(true));
          sum.querySelector(".mt").replaceWith(ri); ri.focus(); ri.select(); }},"Renomear");
        const del=h("button",{class:"btn ghost small",type:"button",style:"color:var(--crit)",onclick:()=>{
          if(!armed){ armed=true; del.textContent="Confirmar exclusão"; setTimeout(()=>{ armed=false; if(del.isConnected) del.textContent="Excluir etapa"; },4000); return; }
          const snap=snapshot(); d.maes.splice(mi,1); openMaes.delete(mm.id); logEv("excluiu a etapa “"+mm.t+"”"); renderMaes(); touch(); showUndo("Etapa excluída.",undoTo(snap)); }},"Excluir etapa");
        body.append(h("div",{class:"mae-tools"},hojeBtn,allBtn,h("label",{class:"hint",style:"display:flex;gap:6px;align-items:center"},"Prazo da etapa",date),h("span",{class:"grow"}),ren,del));
      }
      det.append(sum,body); maeBox.append(det);
    });
    renderStBar();
    if(stFil&&!maeBox.querySelector(".mae")) maeBox.append(h("div",{class:"hint"},"Nenhuma etapa "+(stFil==="today"?"para hoje":stFil==="doing"?"em andamento":stFil==="waiting"?"aguardando terceiros":stFil==="done"?"concluída":"a fazer")+"."));
    if(soMinhas&&!maeBox.querySelector(".mae")) maeBox.append(h("div",{class:"hint"},me?"Nenhuma subtarefa com você neste onboarding.":"Selecione seu nome em “Você” no topo para ver as suas."));
    if(canWrite&&!soMinhas){
      const src=maeSource(); const names=[...new Set([...src.map(t=>t.t),...maeTemplates().map(t=>t.t)])];
      const dl=h("datalist",{id:"maeTpl"},names.map(t=>h("option",{value:t})));
      const inp=h("input",{placeholder:"Nome do novo card-mãe (escolha um do modelo ou escreva outro)","aria-label":"Novo card-mãe",list:"maeTpl"});
      const add=()=>{ const v=inp.value.trim(); if(!v) return;
        const tp=src.find(t=>t.t.toUpperCase()===v.toUpperCase())||maeTemplates().find(t=>t.t.toUpperCase()===v.toUpperCase());
        const nm={id:uid(),t:tp?tp.t:v,resp:tp&&tp.resps.length===1?tp.resps[0]:null,itens:(tp?tp.itens:[]).map(x=>({id:uid(),t:x,done:false,resp:null}))};
        d.maes.push(nm); openMaes.add(nm.id); logEv("adicionou a etapa “"+nm.t+"”"); renderMaes(); touch();
        setTimeout(()=>maeBox.querySelector('.mae[data-m="'+nm.id+'"]')?.scrollIntoView({block:"nearest"}),30); };
      inp.addEventListener("keydown",e=>{ if(e.key==="Enter"){e.preventDefault();add();} });
      maeBox.append(h("div",{class:"mae-new"},inp,dl,h("button",{class:"btn primary small",type:"button",onclick:add},"+ Card-mãe")),
        h("div",{class:"hint"},"Se o nome for de um card-mãe do modelo, as subtarefas dele já vêm junto."));
    }
    const tot=$("#maeTot"); if(tot) tot.textContent=st.maesOk+"/"+st.nMaes+" etapas · "+st.done+"/"+st.total+" subtarefas";
    updateFlow();
  }
  const histBox=h("div",{class:"hist"});
  function renderHist(){
    histBox.replaceChildren();
    const hs=[...(d.cardMoves||[]),...(d.hist||[])].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
    if(!hs.length){ histBox.append(h("div",null,"Nada registrado ainda.")); return; }
    hs.slice(0,40).forEach(e=>histBox.append(h("div",null,h("b",null,e.by||"Alguém")," "+e.txt+" · "+whenTxt(e.at))));
  }
  renderHist();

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
        h("div",{class:"anx-i"},DB.offline?a.name:h("button",{class:"linkbtn",type:"button",onclick:()=>openViewer(a)},a.name||"arquivo"),
          h("div",{class:"hint"},[fmtSize(a.size||0),a.by,a.at?new Date(a.at).toLocaleDateString("pt-BR"):""].filter(Boolean).join(" · "))),
        !DB.offline&&h("button",{class:"btn small",type:"button",onclick:()=>openViewer(a)},"Abrir"),
        !DB.offline&&h("button",{class:"btn small",type:"button",onclick:(e)=>downloadAnx(a,e.currentTarget)},"Baixar"),
        !DB.offline&&rm));
    });
    if(!d.anexos.length) anxBox.append(h("div",{class:"hint"},"Nenhum arquivo anexado."));
  }
  renderAnx();
  const acceptedFiles="application/pdf,.pdf,text/csv,.csv"+(attachmentImagesReady?",.jpg,.jpeg,.png,.webp,.gif":"");
  const fileIn=h("input",{type:"file",id:"anxFile",accept:acceptedFiles,multiple:true,hidden:true});
  const anxBtn=h("button",{class:"btn",type:"button",onclick:()=>fileIn.click()},
    attachmentImagesReady?"+ Anexar PDF, CSV ou imagem":"+ Anexar PDF ou CSV");
  if(!canWrite||DB.offline) anxBtn.disabled=true;
  fileIn.addEventListener("change",async()=>{
    const files=[...fileIn.files]; fileIn.value="";
    for(const f of files){
      const isPdf=/\.pdf$/i.test(f.name)||f.type==="application/pdf";
      const isCsv=/\.csv$/i.test(f.name)||/csv/i.test(f.type);
      const imageKind=attachmentImagesReady&&Object.keys(imageTypes).find(key=>imageTypes[key]===f.type||
        f.name.toLowerCase().endsWith("."+key)||(key==="jpg"&&/\.jpeg$/i.test(f.name)));
      if(!isPdf&&!isCsv&&!imageKind){ anxMsg.textContent="Formato de arquivo indisponível."; continue; }
      if(f.size>20*1048576){ anxMsg.textContent="“"+f.name+"” passa de 20 MB, o limite por arquivo."; continue; }
      anxBtn.disabled=true; anxMsg.textContent="Enviando "+f.name+"…";
      try{
        let blob=f, type=imageKind?imageTypes[imageKind]:"application/pdf";
        if(isCsv){ type="text/csv"; blob=new Blob([await toUtf8(f)],{type:"text/csv"}); }

const id=crypto.randomUUID();
        if(draftIsNew){
          pendingFiles.set(d.id,[...(pendingFiles.get(d.id)||[]),{id,blob,name:f.name,type}]);
          d.anexos.push({id,name:f.name,tipo:isCsv?"csv":imageKind||"pdf",size:blob.size,by:myName(),at:new Date().toISOString()});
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

    delBtn.disabled=true;
    if(!await deleteTask(d.id)) delBtn.disabled=false;
  }},"Excluir tarefa");
  const dupN=h("input",{type:"number",min:1,max:50,value:1,class:"dup-n","aria-label":"Quantidade de cópias"});
  const dupBtn=h("span",{class:"dup"},h("button",{class:"btn",type:"button",onclick:()=>duplicate(dupN.value)},"Duplicar"),dupN,h("span",{class:"hint"},"vez(es)"));
  const footL=!canWrite?h("span",{class:"hint"},"Somente leitura"):draftIsNew?h("span",{class:"hint"},"Criada por "+myName()):h("div",{style:"display:flex;gap:10px;align-items:center;flex-wrap:wrap"},dupBtn,delBtn,h("span",{class:"saved",id:"savedLbl"},"Salvo automaticamente"));
  const footR=canWrite&&draftIsNew
    ? h("div",{style:"display:flex;gap:8px"},h("button",{class:"btn",type:"button",onclick:closeScrim},"Cancelar"),
        h("button",{class:"btn primary",type:"button",onclick:async e=>{ if(!draft.title.trim()){ title.focus(); title.placeholder=onb?"Informe o nome do Dr.(a)":"Dê um título à tarefa"; return; } const t={...JSON.parse(JSON.stringify(draft)),updatedAt:new Date().toISOString()};
const button=e.currentTarget;button.disabled=true;
          stampCardColumn(t,t.updatedAt);
          if(await persist(t)){draftIsNew=false;closeScrim();}
          else if(button.isConnected) button.disabled=false; }},onb?"Criar cliente":"Criar tarefa"))
    : h("button",{class:"btn primary",type:"button",onclick:closeScrim},"Fechar");

  const kindSel=draftIsNew&&!onb?h("div",{class:"kind-sel",role:"group","aria-label":"Tipo de tarefa"},
    h("button",{type:"button",class:"kind-opt","aria-pressed":String(!ot),onclick:()=>setDraftKind("normal")},h("b",null,"Tarefa normal"),h("span",{class:"hint"},"Setor, categoria e checklist próprio")),
    h("button",{type:"button",class:"kind-opt","aria-pressed":String(ot),onclick:()=>setDraftKind("onboarding")},h("b",null,"Tarefa de onboarding"),h("span",{class:"hint"},"Já vem com todos os cards-mãe e subtarefas"))):null;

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
      ckEntry,ckNote,
      h("div",{class:"section-t"},"Anexos (briefing, prints)",anxBtn), fileIn, anxBox, h("div",{class:"row"},anxMsg),
      h("div",{class:"section-t"},"Comentários"),
      h("div",{class:"row"},cmIn,h("button",{class:"btn",type:"button",onclick:addCm},"Comentar")),
      cmBox);
  } else if(ot){
    body=h("div",{class:"m-b"},kindSel,
      field("Nome do onboarding / cliente",title,true,"fTitle"),
      field("Cliente (doutora)",cliente,false,"fCliente"), field("Coluna",status,false,"fStatus"),
      field("Prioridade",prio,false,"fPrio2"), field("Prazo (data e horário)",prazoBox,false,"fPrazo"),
      h("div",{class:"field full"},h("label",null,"Responsáveis"),resp), notify,
      field("Observações",desc,true,"fDesc"),
      flowDetails,
      h("div",{class:"section-t"},h("span",null,"Cards-mãe do onboarding"),h("span",{style:"display:flex;gap:12px;align-items:center"},mineTog,h("span",{class:"hint",id:"maeTot"}))), stBar, maeBox,
      h("div",{class:"section-t"},"Anexos (PDF e CSV)",anxBtn), fileIn, anxBox, h("div",{class:"row"},anxMsg),
      h("div",{class:"section-t"},"Histórico"), histBox,
      h("div",{class:"section-t"},"Comentários"), h("div",{class:"row"},cmIn,h("button",{class:"btn",type:"button",onclick:addCm},"Comentar")), cmBox);
  }
  m.append(
    h("div",{class:"m-h"},h("h3",{id:"mTitle"},ot?(draftIsNew?"Nova tarefa de onboarding":"Tarefa de onboarding"):onb?(draftIsNew?"Novo cliente em onboarding":"Onboarding"):draftIsNew?(/\(cópia\)$/.test(d.title||"")?"Cópia da tarefa":"Nova tarefa"):"Tarefa"),h("button",{class:"btn ghost",type:"button","aria-label":"Fechar",onclick:closeScrim},"✕")),
    body||h("div",{class:"m-b"},kindSel,
      field("Título",title,true,"fTitle"),
      field("Setor",setor,false,"fSetor"), field("Categoria",cat,false,"fCat"),
      fixaBox, field("Coluna",status,false,"fStatus"), field("Prioridade",prio,false,"fPrio2"),
      field("Prazo (data e horário)",prazoBox,false,"fPrazo"), h("div",{class:"field"},h("label",null,"Responsáveis"),resp),
      notify,
      field("Cliente (doutora)",cliente,false,"fCliente"), waitWrap,
      h("div",{class:"field full"},h("label",{for:"fLink"},"Link do documento"),link,linkOpen),
      field("Descrição",desc,true,"fDesc"),
      h("div",{class:"section-t"},"Checklist"), ckBox,
      ckEntry,ckNote,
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
  if(ot){
    renderMaes();
    if(focusClientFlow){
      focusClientFlow=false;
      requestAnimationFrame(()=>{
        if(!flowDetails.isConnected) return;
        flowDetails.querySelector("summary").focus({preventScroll:true});
        flowDetails.scrollIntoView({block:"start"});
      });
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

function openModelo(){
  if(MODE!=="ok"||!canWrite) return;
  flush(); draft=null; const m=$("#modal"); m.className="modal wide";
  let W=maeSource().map(x=>({id:uid(),t:x.t,resp:x.resps&&x.resps.length===1?x.resps[0]:null,itens:x.itens.slice()}));
  const err=h("div",{class:"hint",style:"grid-column:1/-1;color:var(--crit)"});
  const list=h("div",{style:"display:contents"});
  function draw(){
    list.replaceChildren();
    W.forEach((x,i)=>{
      const ids=team.map(p=>p.email); if(x.resp&&!ids.includes(x.resp)) ids.push(x.resp);
      const resp=h("select",{"aria-label":"Responsável padrão"},h("option",{value:""},"Sem responsável padrão"),ids.map(id=>h("option",{value:id,selected:x.resp===id},nameOf(id))));
      resp.addEventListener("change",()=>{ x.resp=resp.value||null; });
      const nm=h("input",{value:x.t,"aria-label":"Nome do card-mãe",oninput:e=>{ x.t=e.target.value; }});
      const ta=h("textarea",{"aria-label":"Subtarefas, uma por linha",oninput:e=>{ x.itens=e.target.value.split(/\r?\n/).map(l=>l.trim()).filter(Boolean); }},x.itens.join("\n"));
      list.append(h("div",{class:"mdl-row"},
        h("div",{class:"ord"},h("span",{class:"hint"},String(i+1)),
          h("button",{class:"btn small",type:"button","aria-label":"Subir",onclick:()=>{ if(i>0){ [W[i-1],W[i]]=[W[i],W[i-1]]; draw(); } }},"↑"),
          h("button",{class:"btn small",type:"button","aria-label":"Descer",onclick:()=>{ if(i<W.length-1){ [W[i+1],W[i]]=[W[i],W[i+1]]; draw(); } }},"↓")),
        h("div",{class:"f"},nm,resp,h("label",{class:"hint"},"Subtarefas (uma por linha)"),ta),
        h("button",{class:"btn ghost small",type:"button",style:"color:var(--crit)",onclick:()=>{ W.splice(i,1); draw(); }},"Excluir")));
    });
    const nIn=h("input",{placeholder:"Nome do novo card-mãe","aria-label":"Nome do novo card-mãe"});
    const add=()=>{ const v=nIn.value.trim(); if(!v) return; W.push({id:uid(),t:v,resp:null,itens:[]}); draw(); };
    nIn.addEventListener("keydown",e=>{ if(e.key==="Enter"){e.preventDefault();add();} });
    list.append(h("div",{class:"row"},nIn,h("button",{class:"btn",type:"button",onclick:add},"+ Card-mãe")));
  }
  draw();
  const save=async()=>{
    const clean=W.map(x=>({t:x.t.trim(),resp:x.resp||null,itens:x.itens})).filter(x=>x.t);
    if(!clean.length){ err.textContent="O modelo precisa de pelo menos um card-mãe."; return; }
    try{ await DB.saveModelo({maes:clean}); MODELO={maes:clean}; closeScrim(); banner("Modelo de onboarding salvo. Ele vale para os onboardings criados a partir de agora."); }
    catch(e){ err.textContent="Não foi possível salvar o modelo."; }
  };
  m.replaceChildren(
    h("div",{class:"m-h"},h("h3",{id:"mTitle"},"Modelo de onboarding"),h("button",{class:"btn ghost",type:"button","aria-label":"Fechar",onclick:closeScrim},"✕")),
    h("div",{class:"m-b"},
      h("div",{class:"hint",style:"grid-column:1/-1"},"Estas etapas e subtarefas entram nas novas tarefas de onboarding."),
      list,err),
    h("div",{class:"m-f"},h("button",{class:"btn",type:"button",onclick:()=>{ W=maeTemplates().map(x=>({id:uid(),t:x.t,resp:x.resps.length===1?x.resps[0]:null,itens:x.itens.slice()})); draw(); err.textContent="Recarregado dos cards “| MÃE” do quadro. Clique em Salvar para aplicar."; }},"Recarregar dos cards | MÃE"),
      h("div",{style:"display:flex;gap:8px"},h("button",{class:"btn",type:"button",onclick:closeScrim},"Cancelar"),h("button",{class:"btn primary",type:"button",onclick:save},"Salvar modelo"))));
  openScrim();
}

/* ---------- modal de equipe ---------- */
async function memberThumbnail(file){
  const image=await createImageBitmap(file);
  try{
    const size=Math.min(image.width,image.height);
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=160;
    canvas.getContext("2d").drawImage(image,(image.width-size)/2,(image.height-size)/2,size,size,0,0,160,160);
    const photo=canvas.toDataURL("image/jpeg",0.82);
    if(!photo.startsWith("data:image/jpeg;base64,")||photo.length>100000) throw new Error("Foto inválida");
    return photo;
  }finally{ image.close(); }
}
function openTeam(){
  if(MODE!=="ok"||!canWrite) return;
  draft=null; const m=$("#modal"); m.replaceChildren();
  const list=h("div",{class:"team-list"});
  function renderList(){
    list.replaceChildren();
    if(!team.length) list.append(h("div",{class:"hint"},"Nenhuma pessoa cadastrada. Adicione o nome e sobrenome de cada integrante do operacional."));
    team.forEach((p,i)=>{
      const open=tasks.filter(t=>peopleOf(t).includes(p.email)&&!FINAL_IDS.includes(t.status)).length;
      list.append(h("div",{class:"tm"},
        h("div",{class:"tm-person"},avatar(p.email),h("strong",null,p.name)),
        h("span",{class:"tag st"},open?open+(open>1?" abertas":" aberta"):"Sem tarefas"),
        h("div",{class:"tm-actions"},
          memberPhotosReady&&photoControl(p),
          h("button",{class:"btn ghost small",type:"button",onclick:async()=>{ if(open&&!confirmArm[i]){ confirmArm[i]=true; renderList(); return; } try{await DB.removeMember(p.email);await refreshTeam();confirmArm.length=0;renderList();}catch(error){reportError("Falha ao remover o membro.",error);} }},
            confirmArm[i]?"Remover mesmo ("+open+" abertas)":"Remover integrante"))));
    });
  }
  const confirmArm=[];
  const nm=h("input",{id:"tmName",maxlength:100,placeholder:"Nome e sobrenome","aria-label":"Nome e sobrenome"});
  const addButton=h("button",{class:"btn primary",type:"button",onclick:()=>add()},"Adicionar integrante");
  const err=h("div",{class:"hint","aria-live":"polite",style:"grid-column:1/-1;color:var(--crit)"});
  let newPhoto=null;
  const photoInput=h("input",{type:"file",accept:"image/*",hidden:true});
  const photoPreview=h("span",{class:"team-photo-preview"});
  const photoButton=h("button",{class:"btn",type:"button",onclick:()=>photoInput.click()},"Foto (opcional)");
  const removeNewPhoto=h("button",{class:"btn ghost small",type:"button",onclick:()=>previewPhoto(null)},"Limpar foto");
  function previewPhoto(photo){
    newPhoto=photo;
    photoPreview.replaceChildren();
    if(photo) photoPreview.append(h("span",{class:"av ph"},h("img",{src:photo,alt:"Foto selecionada"})),removeNewPhoto);
    photoButton.textContent=photo?"Trocar foto selecionada":"Foto (opcional)";
  }
  photoInput.addEventListener("change",async()=>{
    const file=photoInput.files[0]; photoInput.value="";
    if(!file) return;
    err.textContent="";
    addButton.disabled=photoButton.disabled=removeNewPhoto.disabled=true;
    try{ previewPhoto(await memberThumbnail(file)); }
    catch{ err.textContent="Não foi possível abrir a imagem. Tente uma foto JPG ou PNG."; }
    finally{ addButton.disabled=photoButton.disabled=removeNewPhoto.disabled=false; }
  });
  function photoControl(person){
    const input=h("input",{type:"file",accept:"image/*",hidden:true});
    const photoLabel=person.foto?"Trocar foto":"Adicionar foto";
    const pick=h("button",{class:"btn small",type:"button","aria-label":photoLabel+" de "+person.name,
      onclick:()=>input.click()},photoLabel);
    const remove=person.foto?h("button",{class:"btn ghost small",type:"button",
      "aria-label":"Remover foto de "+person.name,onclick:()=>setPhoto(null)},"Remover foto"):null;
    async function setPhoto(file){
      pick.disabled=true;
      if(remove) remove.disabled=true;
      err.textContent="";
      try{
        const photo=file?await memberThumbnail(file):null;
        await DB.setMemberPhoto(person.email,photo);
        await refreshTeam();
        if(list.isConnected) renderList();
      }catch(error){
        err.textContent="Não foi possível salvar a foto de "+person.name+". Tente novamente com uma imagem JPG ou PNG.";
        reportError("Falha ao atualizar a foto.",error);
      }finally{ pick.disabled=false; if(remove) remove.disabled=false; }
    }
    input.addEventListener("change",()=>{
      const file=input.files[0]; input.value="";
      if(file) void setPhoto(file);
    });
    return [pick,input,remove];
  }
  const add=async()=>{
    const n=nm.value.trim().replace(/\s+/g," ");
    if(addButton.disabled) return;
    if(!n){ err.textContent="Escreva o nome e o sobrenome."; return; }
    if(team.some(p=>(p.name||"").toLowerCase()===n.toLowerCase())){ err.textContent="Essa pessoa já está na equipe."; return; }
    err.textContent="";
    addButton.disabled=photoButton.disabled=removeNewPhoto.disabled=true;
    try{
      const member=await DB.addMember(n,newPhoto);
      taskEpoch+=1;
      allTeam=[...allTeam.filter(p=>p.email!==member.email),member].sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
      team=allTeam.filter(p=>p.active);
      redrawTasks();
      nm.value="";
      previewPhoto(null);
      renderList();
      nm.focus();
    }catch(error){
      err.textContent="Não foi possível adicionar o integrante.";
      reportError("Falha ao adicionar o membro.",error);
    }finally{ addButton.disabled=photoButton.disabled=removeNewPhoto.disabled=false; }
  };
  nm.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();add();}});
  renderList();
  m.append(
    h("div",{class:"m-h"},h("h3",{id:"mTitle"},"Equipe do operacional"),h("button",{class:"btn ghost",type:"button","aria-label":"Fechar",onclick:closeScrim},"✕")),
    h("div",{class:"m-b"},list,
      h("div",{class:"team-add"},nm,memberPhotosReady&&photoButton,addButton,
        memberPhotosReady&&photoInput,memberPhotosReady&&photoPreview),err),
    h("div",{class:"m-f"},h("span"),h("button",{class:"btn primary",type:"button",onclick:closeScrim},"Fechar")));
  openScrim();
}

/* ---------- eventos ---------- */
$("#newBtn").addEventListener("click",()=>newTask(null));
$("#show-all-tasks").addEventListener("click",()=>selectView("all"));
$("#cfgBtn").addEventListener("click",openBoardCfg);
$("#modelBtn").addEventListener("click",openModelo);
$("#fOnbOnly").addEventListener("click",()=>{ F.onbOnly=!F.onbOnly; render(); });
$("#teamBtn").addEventListener("click",openTeam);
$("#q").addEventListener("input",e=>{F.q=e.target.value;render();});
$("#fResp").addEventListener("change",e=>{F.resp=e.target.value;render();});
$("#fCli").addEventListener("change",e=>{F.cli=e.target.value;render();});
$("#fStale").addEventListener("change",e=>{F.stale=e.target.value;render();});
$("#fPeriod").addEventListener("change",e=>{F.period=e.target.value;render();});
$("#fClear").addEventListener("click",()=>{ Object.assign(F,{q:"",resp:"",prio:"",mine:false,late:false,today:false,time:"",pac:"",onbOnly:false,cli:"",stale:"",period:""}); banner(""); render(); });
$("#fPrio").addEventListener("change",e=>{F.prio=e.target.value;render();});
$("#fTime").addEventListener("change",e=>{F.time=e.target.value;render();});
$("#fPac").addEventListener("change",e=>{F.pac=e.target.value;render();});
$("#fMine").addEventListener("click",()=>{ if(!myEmail()){ $("#meSel").focus(); banner("Selecione seu nome em “Você” para ver suas tarefas."); return; } banner(""); F.mine=!F.mine; render(); });
$("#fLate").addEventListener("click",()=>{F.late=!F.late; if(F.late)F.today=false; render();});
$("#fToday").addEventListener("click",()=>{F.today=!F.today; if(F.today)F.late=false; render();});
$("#meSel").addEventListener("change",e=>{ if(e.target.value!=="__display_name") rememberIdentity(e.target.value); banner(""); render(); });
$("#vClose").addEventListener("click",closeViewer);
$("#viewer").addEventListener("click",e=>{ if(e.target.id==="viewer") closeViewer(); });
$("#scrim").addEventListener("click",e=>{ if(e.target.id==="scrim") closeScrim(); });
document.addEventListener("keydown",e=>{ if(e.key!=="Escape"||$(".flow-full[open],.identity-dialog[open]")) return; if($("#viewer").classList.contains("open")) closeViewer(); else if($("#scrim").classList.contains("open")) closeScrim(); });

setInterval(()=>{ if(MODE==="ok"&&!$("#scrim").classList.contains("open")) render(); },60000);
if(new URLSearchParams(location.hash.slice(1)).has("acesso")) history.replaceState(history.state,"",location.pathname+location.search);
DB=snapshot?createOfflineStore(snapshot):createStore();
if(snapshot){
  const note=$("#offline-note");
  note.hidden=false;
  note.textContent="Cópia local. As alterações ficam neste navegador. Os anexos abrem no quadro online.";
}
let syncing=false;
let lastStatus="";

function connectionPanel(){
  if(MODE==="loading") return h("section",{class:"gate"},h("h2",null,"Carregando tarefas…"));
  return h("section",{class:"gate"},h("h2",null,"Não foi possível carregar o quadro"),
    h("button",{class:"btn",type:"button",onclick:()=>void synchronizeBoard(true)},"Tentar novamente"));
}

async function refreshTeam(){
  allTeam=await DB.listTeam();
  taskEpoch+=1;
  team=allTeam.filter(m=>m.active);
  redrawTasks();
}

function refreshOpenTask(){
  if(!draft||draftIsNew) return;
  const fresh=tasks.find(t=>t.id===draft.id);
  if(!fresh) return;
  const arrays=["comments","anexos","checklist",...(isOnbTask(fresh)?["maes","hist","cardMoves"]:[])];
  const fields=[...arrays,...(isOnbTask(fresh)?["status","colDesde","colunaManual","iniciouAt","doneAt","ordem"]:[])];
  const value=key=>arrays.includes(key)?fresh[key]??[]:fresh[key];
  if(fields.every(key=>JSON.stringify(draft[key])===JSON.stringify(value(key)))) return;
  for(const key of fields){
    if(value(key)===undefined){ delete draft[key]; if(draftBase) delete draftBase[key]; continue; }
    draft[key]=clone(value(key));
    if(draftBase) draftBase[key]=clone(draft[key]);
  }
  const modal=$("#modal");
  if(!modal.contains(document.activeElement)||document.activeElement.tagName==="BUTTON") renderModal();
}

async function synchronizeBoard(initial=false){
  if(syncing||(!initial&&(document.hidden||editingCol||draggingBoardCard||chains.size||saveTimer))) return;
  syncing=true;
  const startedAt=taskEpoch;
  if(initial){ MODE="loading"; setStatus("Carregando quadro…"); render(); }
  try{
    const [rows,members,config,organization,photos,images]=await Promise.all([
      DB.listTasks(),DB.listTeam(),DB.config(),
      initial?DB.organizationReady().catch(()=>false):null,
      initial?DB.memberPhotosReady().catch(()=>false):null,
      initial?DB.attachmentImagesReady().catch(()=>false):null
    ]);
    if(startedAt!==taskEpoch||draggingBoardCard||chains.size||saveTimer) return;
    const previous=JSON.stringify([tasks,allTeam,CFG,MODELO]);
    tasks=rows; allTeam=members; team=allTeam.filter(m=>m.active);
    applyCfg(config);
    if(organization!==null) organizationReady=organization;
    if(photos!==null) memberPhotosReady=photos;
    if(images!==null) attachmentImagesReady=images;
    const loaded=MODE!=="ok";
    MODE="ok"; canWrite=true;
    $("#account").textContent=snapshot?"Cópia local":"Acesso público";
    $("#exportHtml").hidden=false;
    $("#exportBoard").hidden=false;
    if(loaded||previous!==JSON.stringify([tasks,allTeam,CFG,MODELO])){
      refreshOpenTask();
      redrawTasks();
    }
    if(initial||loaded||lastStatus){
      setStatus("Quadro atualizado");
      lastStatus="";
    }
  }catch(error){
    if(initial){ MODE="offline"; canWrite=false; render(); }
    if(!lastStatus){
      lastStatus="Falha ao atualizar o quadro.";
      reportError(lastStatus,error);
    }
  }finally{syncing=false;}
}

$("#exportBoard").addEventListener("click",async()=>{
  if(!canWrite) return;
  try{
    const backup=await DB.exportBoard();
    saveFile("quadro-operacional-"+todayStr()+".json",new Blob([JSON.stringify(backup,null,2)],{type:"application/json"}));
  }catch(error){reportError("Falha ao exportar o quadro.",error);}
});

$("#exportHtml").addEventListener("click",async event=>{
  if(!canWrite) return;
  const button=event.currentTarget;
  button.disabled=true;
  try{
    flush();
    await Promise.allSettled([...chains.values()]);
    const [template,board,team,tasks]=await Promise.all([
      offlineShell??fetch("/operacional/export-template.html").then(response=>{
        if(!response.ok) throw new Error("Modelo indisponível.");
        return response.text();
      }),
      DB.config(),DB.listTeam(),DB.listTasks()
    ]);
    const data=JSON.stringify({exportedAt:new Date().toISOString(),board,team,tasks}).replace(/</g,"\\u003c");
    const tag=/<script id="exportData" type="application\/json">[\s\S]*?<\/script>/;
    if(!tag.test(template)) throw new Error("Modelo inválido.");
    const html=template.replace(tag,()=>'<script id="exportData" type="application/json">'+data+'<\/script>');
    saveFile("Quadro_Operacional_GREAT_"+todayStr()+".html",new Blob([html],{type:"text/html;charset=utf-8"}));
  }catch(error){ reportError("Falha ao exportar o HTML.",error); }
  finally{ button.disabled=false; }
});

void synchronizeBoard(true);
if(!snapshot) setInterval(()=>{ if(MODE==="ok") void synchronizeBoard(); },3500);
document.addEventListener("visibilitychange",()=>{
  if(MODE==="ok"&&!document.hidden) void synchronizeBoard();
});
