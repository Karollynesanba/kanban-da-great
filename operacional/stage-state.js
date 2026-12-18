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
  if (items.length && items.every(item => item.done)) return 'done';
  const phase = effectiveStagePhase(stage, today);
  if (phase === 'hoje') return 'today';
  if (phase === 'aguardando') return 'waiting';
  if (phase === 'andamento') return 'doing';
  if (stage.prazo === today) return 'today';
  return items.some(item => item.done) ? 'doing' : 'todo';
}
