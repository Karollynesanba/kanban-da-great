const stageDayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' });

export function stageDay(value) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return '';
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : stageDayFormat.format(Date.parse(value));
}

export function recordedStagePhase(stage) {
  return stage.fase || (stage.hoje ? 'hoje' : null);
}

export function plannedStageDay(stage) {
  return stageDay(stage.hojeAt) || stageDay(stage.faseDesde) || stageDay(stage.hoje);
}

export function effectiveStagePhase(stage, today = stageDay(new Date().toISOString())) {
  const phase = recordedStagePhase(stage);
  return phase === 'hoje' && plannedStageDay(stage) !== today ? null : phase;
}

export function stageStatus(stage, today = stageDay(new Date().toISOString())) {
  const items = stage.itens ?? [];
  const phase = effectiveStagePhase(stage, today);
  if (phase === 'a-fazer') return 'todo';
  if (!stage.movidaConcluida && items.length && items.every(item => item.done)) return 'done';
  if (phase === 'hoje') return 'today';
  if (phase === 'aguardando') return 'waiting';
  if (phase === 'andamento') return 'doing';
  if (stage.prazo === today) return 'today';
  return items.some(item => item.done) ? 'doing' : 'todo';
}

function normalizeMovementText(value) {
  return (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
}

const stageMovementPrefixes = {
  'MARCOU PARA HOJE A ETAPA': 'today',
  'COLOCOU EM ANDAMENTO A ETAPA': 'doing',
  'COLOCOU EM AGUARDANDO TERCEIROS A ETAPA': 'waiting',
  'TIROU DE HOJE/EM ANDAMENTO A ETAPA': 'todo',
  'TIROU A ETAPA': 'todo',
  'CONCLUIU A ETAPA': 'done',
  'REABRIU A ETAPA': 'todo'
};
const stageMovementDestinations = {
  'PARA HOJE': 'today', 'PARA EM ANDAMENTO': 'doing',
  'PARA AGUARDANDO TERCEIROS': 'waiting', 'PARA A FAZER': 'todo', 'PARA CONCLUIDA': 'done'
};

function stageMovements(task, stage) {
  const title = normalizeMovementText(stage.t);
  const uniqueTitle = task.maes.filter(item => normalizeMovementText(item.t) === title).length === 1;
  const moves = [];
  for (const event of task.hist ?? []) {
    const time = Date.parse(event.at);
    if (!Number.isFinite(time)) continue;
    if (event.stageId && event.stageId !== stage.id) continue;
    if (event.stageId && Object.hasOwn(event, 'stageStatus')) {
      if (event.stageStatus) moves.push({ at: event.at, status: event.stageStatus });
      continue;
    }
    const parts = (event.txt ?? '').match(/^(.*?)[“"](.+)[”"](.*)$/);
    if (!parts || (!event.stageId && (!uniqueTitle || normalizeMovementText(parts[2]) !== title))) continue;
    const before = normalizeMovementText(parts[1]);
    const status = before === 'MOVEU A ETAPA'
      ? stageMovementDestinations[normalizeMovementText(parts[3])]
      : stageMovementPrefixes[before];
    if (status) moves.push({ at: event.at, status });
  }
  return moves.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

export function stageEnteredAt(task, stage, status) {
  const [moved] = stageMovements(task, stage);
  if (moved?.status === status) return moved.at;
  if (status === 'done' && stageDay(stage.doneAt)) return stage.doneAt;
  if (stageDay(stage.faseDesde)) return stage.faseDesde;
  if (status !== 'doing') return undefined;
  return stage.itens.filter(item => item.done && stageDay(item.at))
    .map(item => item.at).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
}

export function latestActiveStage(task, today) {
  let active;
  for (const stage of task.maes ?? []) {
    if (stageStatus(stage, today) !== 'doing') continue;
    const at = stageEnteredAt(task, stage, 'doing');
    if (!active || (Date.parse(at) || 0) > (Date.parse(active.at) || 0)) active = { stage, at };
  }
  return active;
}

export function sprintAdvancement(task, cols, today) {
  const column = cols.find(col => col.id === task.status);
  if (!/\bBACKLOG\b.*\bSPRINT\b/.test(normalizeMovementText(column?.name))) return undefined;
  const doing = cols.find(col => normalizeMovementText(col.name) === 'EM ANDAMENTO');
  if (!doing) return undefined;
  const active = latestActiveStage(task, today);
  if (!active || (task.colunaManual && !(Date.parse(active.at) > Date.parse(task.colunaManual)))) return undefined;
  return { status: doing.id, colDesde: active.at };
}

function earliestActivity(values) {
  return values.filter(value => stageDay(value)).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
}

export function stageActivityStart(task, stage) {
  const moves = stageMovements(task, stage).filter(move => move.status === 'doing');
  const items = stage.itens ?? [];
  return earliestActivity([stage.iniciouAt, ...moves.map(move => move.at), ...items.map(item => item.at),
    ...(recordedStagePhase(stage) === 'andamento' && !moves.length ? [stage.faseDesde] : [])]);
}

export function taskActivityStart(task, activeColumn) {
  const checked = (task.checklist ?? []).map(item => item.at);
  const stages = (task.maes ?? []).map(stage => stageActivityStart(task, stage));
  const moves = (task.cardMoves ?? []).filter(event => event.cardStatus === activeColumn);
  return earliestActivity([task.iniciouAt, ...checked, ...stages, ...moves.map(move => move.at),
    ...(task.status === activeColumn && !task.projectedStatus && !task.virtual ? [cardColumnEnteredAt(task)] : [])]);
}

export function allStageWorkDone(stages) {
  const items = stages.flatMap(stage => stage.itens);
  return items.length > 0 && items.every(item => item.done) && !stages.some(stage => stage.movidaConcluida);
}

export function cardColumnEnteredAt(task) {
  const latest = (task.cardMoves ?? []).filter(event => stageDay(event.at))
    .reduce((last, event) => !last || Date.parse(event.at) > Date.parse(last.at) ? event : last, undefined);
  return [
    latest?.cardStatus === task.status ? latest.at : undefined,
    task.colDesde,
    task.etapaDesde,
    ['done', 'entregue'].includes(task.status) ? task.doneAt : undefined
  ].find(value => stageDay(value));
}
