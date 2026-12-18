import { isDeepStrictEqual } from 'node:util';
import { randomUUID } from 'node:crypto';
import { allStageWorkDone, cardColumnEnteredAt, sprintAdvancement, stageActivityStart, stageDay, stageEnteredAt, stageStatus } from './stage-state.js';

const columns = {
  title: 'title', setor: 'setor', cat: 'cat', status: 'status', prio: 'prio', prazo: 'prazo',
  hora: 'hora', resps: 'resps', cliente: 'cliente', link: 'link', aguardando: 'aguardando',
  desc: 'descricao', repetirDias: 'repetir_dias', serieId: 'serie_id',
  instancia: 'instancia', visivelEm: 'visivel_em'
};
const nullable = new Set(['prazo', 'hora', 'serieId', 'instancia', 'visivelEm']);
const arrays = new Set(['resps', 'repetirDias']);
const onboardingFields = ['insta', 'pacote', 'time', 'gestor', 'dataEntrada', 'contrato', 'orcamento',
  'reuniaoData', 'reuniaoHora', 'reuniaoStatus', 'pagamento', 'procedimento', 'perfilStatus', 'linkDrive', 'linkTrello'];
const taskFields = '*,task_comments(*),task_attachments(*)';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const attachmentTypes = {
  pdf: 'application/pdf', csv: 'text/csv', jpg: 'image/jpeg',
  png: 'image/png', webp: 'image/webp', gif: 'image/gif'
};

function read(result) {
  if (result.error) throw result.error;
  return result.data;
}

function attachment(row) {
  return { id: row.id, name: row.nome, tipo: row.tipo, size: row.tamanho, by: row.enviado_por_nome,
    at: row.created_at, pronto: row.pronto, path: row.storage_path };
}

function teamMember(row) {
  return { email: row.id, name: row.nome, active: row.ativo, foto: row.foto ?? null };
}

function task(row) {
  const data = Object.fromEntries(Object.entries(columns).map(([key, column]) =>
    [key, row[column] ?? (arrays.has(key) ? [] : '')]));
  data.hora = data.hora.slice(0, 5);
  return {
    ...data, ...row.onb, id: row.id, checklist: row.checklist ?? [],
    comments: (row.task_comments ?? []).map(c => ({ id: c.id, by: c.autor_nome, text: c.texto, at: c.created_at }))
      .sort((a, b) => a.at.localeCompare(b.at)),
    anexos: (row.task_attachments ?? []).map(attachment),
    createdAt: row.created_at, createdBy: row.created_by_nome, updatedAt: row.updated_at,
    doneAt: row.done_at, etapaDesde: row.etapa_desde, ordem: row.ordem ?? null
  };
}

function fields(next, previous) {
  const changed = {};
  for (const [key, column] of Object.entries(columns)) {
    if (previous && same(next[key], previous[key])) continue;
    if (next[key] === undefined) continue;
    changed[column] = nullable.has(key) && next[key] === '' ? null : next[key];
  }
  return changed;
}

function onboarding(next, previous) {
  return Object.fromEntries(onboardingFields.filter(key =>
    next[key] !== undefined && (!previous || next[key] !== previous[key])).map(key => [key, next[key]]));
}

function mergeFields(base, next, current, nested) {
  const result = { ...current };
  for (const key of new Set([...Object.keys(base), ...Object.keys(next)])) {
    if (key === nested || isDeepStrictEqual(base[key], next[key])) continue;
    if (Object.hasOwn(next, key)) result[key] = next[key];
    else delete result[key];
  }
  return result;
}

function mergeEntries(base, next, current, merge) {
  const byId = list => new Map(list.map(item => [item.id, item]));
  const before = byId(base), edited = byId(next), stored = byId(current);
  const orderChanged = !isDeepStrictEqual([...before.keys()], [...edited.keys()]);
  const order = orderChanged ? [...edited.keys(), ...stored.keys()] : [...stored.keys(), ...edited.keys()];
  return [...new Set(order)].flatMap(id => {
    const original = before.get(id), local = edited.get(id), remote = stored.get(id);
    if (original && (!local || !remote)) return [];
    return [local && remote ? merge(original ?? {}, local, remote) : local ?? remote];
  });
}

const stageStatusLabel = {
  todo: 'A fazer', today: 'Hoje', doing: 'Em andamento', waiting: 'Aguardando terceiros', done: 'Concluída'
};

function taskOnboarding(next, previous = {}, current = {}, now = new Date().toISOString(), actor) {
  const maes = mergeEntries(previous.maes ?? [], next.maes, current.maes ?? [], (base, local, remote) => ({
    ...mergeFields(base, local, remote, 'itens'),
    itens: mergeEntries(base.itens ?? [], local.itens, remote.itens, (a, b, c) => mergeFields(a, b, c))
  }));
  const seen = new Set([...(previous.hist ?? []), ...(current.hist ?? [])].map(event => event.id));
  const added = (next.hist ?? []).filter(event => !seen.has(event.id)).map(({ stageStatus: _stageStatus, cardStatus: _cardStatus, ...event }) => ({
    ...event, ...(actor ? { by: actor } : {}), ...(event.stageId ? { stageStatus: null } : {})
  }));
  const baseById = new Map((previous.maes ?? []).map(stage => [stage.id, stage]));
  const nextById = new Map(next.maes.map(stage => [stage.id, stage]));
  const currentById = new Map((current.maes ?? []).map(stage => [stage.id, stage]));
  const today = stageDay(now);
  for (const stage of maes) {
    const base = baseById.get(stage.id);
    const local = nextById.get(stage.id);
    const remote = currentById.get(stage.id) ?? { itens: [] };
    const before = stageStatus(remote, today);
    const newlyPlanned = stage.fase === 'hoje' && local?.fase === 'hoje' &&
      (base?.fase !== 'hoje' || local.hojeAt !== base.hojeAt);
    const todayAt = newlyPlanned ? now : remote.hojeAt;
    if (todayAt) stage.hojeAt = todayAt;
    else delete stage.hojeAt;

    const after = stageStatus(stage, today);
    const recordedStart = stageActivityStart({ ...current, maes: current.maes ?? [] }, remote);
    const previousItems = new Map((remote.itens ?? []).map(item => [item.id, item]));
    const newlyChecked = stage.itens.some(item => item.done && !previousItems.get(item.id)?.done);
    const started = recordedStart || ((after === 'doing' && before !== after) || newlyChecked ? now : undefined);
    if (started) stage.iniciouAt = started;
    else delete stage.iniciouAt;
    if (after === before && stage.colunaManual === remote.colunaManual) {
      const enteredAt = stageEnteredAt({ ...current, maes: current.maes ?? [] }, remote, before);
      if (enteredAt) stage.faseDesde = enteredAt;
      else delete stage.faseDesde;
      if (remote.doneAt) stage.doneAt = remote.doneAt;
      else delete stage.doneAt;
      continue;
    }

    stage.faseDesde = now;
    if (after === 'done') stage.doneAt = now;
    else delete stage.doneAt;
    const event = added.find(entry =>
      /^(moveu a etapa|marcou para hoje|colocou em |tirou de Hoje|tirou a etapa|concluiu a etapa|reabriu a etapa)/i.test(entry.txt) &&
      (entry.stageId === stage.id || (!entry.stageId && entry.txt.includes('“' + stage.t + '”'))));
    const details = { at: now, stageId: stage.id, stageStatus: after };
    if (event) Object.assign(event, details);
    else added.unshift({ ...details, id: randomUUID(), by: actor ?? added[0]?.by ?? 'Quadro',
      txt: 'moveu a etapa “' + stage.t + '” para ' + stageStatusLabel[after] });
  }
  const hist = [...new Map([...(current.hist ?? []), ...added].map(event => [event.id, event])).values()]
    .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 80);
  return { ...current, maes, hist };
}

function stampColumn(data, now, isToday) {
  return { ...data, colDesde: now, ...(isToday ? { hojeAt: now } : {}) };
}

function stampOnboardingColumn(data, column, at, automatically, actor) {
  if (!at) return { ...data, colDesde: null };
  const latest = data.hist.find(event => event.at === at);
  const movement = { id: randomUUID(), at, cardStatus: column.id, by: (automatically && latest?.by) || actor || 'Quadro',
    txt: 'moveu o cartão para ' + column.name + (automatically ? ' automaticamente' : '') };
  return { ...data, cardMoves: [movement, ...(data.cardMoves ?? [])], colDesde: at };
}

export function createStore(client, admin) {
  const bucket = client.storage.from('anexos');
  const rpc = async (name, args) => read(await client.rpc(name, args));
  const getTask = async id => {
    const row = read(await client.from('tasks').select(taskFields).eq('id', id).maybeSingle());
    return row ? task(row) : null;
  };
  async function updateConfig(patch) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const current = read(await client.from('board_config').select('data,updated_at').eq('id', 'board').single());
      const saved = read(await client.from('board_config').update({ data: { ...current.data, ...patch } })
        .eq('id', 'board').eq('updated_at', current.updated_at).select('id').maybeSingle());
      if (saved) return;
    }
    throw new Error('O quadro mudou durante a gravação.');
  }
  const config = async () => read(await client.from('board_config').select('data').eq('id', 'board').single()).data;
  async function updateTaskWithMetadata(next, previous, patch, actor) {
    const board = await config();
    const cols = board?.cols ?? [];
    const columnFor = (status, setor) => (setor === 'onb' ? board?.onbCols ?? [] : cols)
      .find(column => column.id === status) ?? { id: status, name: status };
    for (let attempt = 0; attempt < 5; attempt++) {
      const current = read(await client.from('tasks').select('onb,status,setor,updated_at').eq('id', next.id).single());
      const update = { ...patch };
      let onb = current.onb ?? {};
      const now = new Date().toISOString();
      const today = stageDay(now);
      let advance, previousAdvance;
      const manual = next.setor === 'onbtask' && next.colunaManual && next.colunaManual !== previous?.colunaManual;
      if (next.setor === 'onbtask' && current.setor === 'onbtask') {
        previousAdvance = sprintAdvancement({ ...onb, status: current.status }, cols, today);
        const wasComplete = allStageWorkDone(onb.maes ?? []);
        onb = taskOnboarding(next, previous, onb, now, actor);
        const completed = allStageWorkDone(onb.maes);
        if (manual) {
          update.status = next.status;
          onb.colunaManual = now;
        } else if (completed && !wasComplete) update.status = 'done';
        else if (!completed && wasComplete && current.status === 'done') update.status = cols[0]?.id ?? 'todo';
        const candidate = update.status ?? current.status;
        advance = !manual && sprintAdvancement({ ...onb, status: candidate }, cols, today);
        if (advance) update.status = advance.status;
      } else if (next.setor === 'onb') {
        onb = { ...onb, ...onboarding(next, previous) };
      }
      if (update.status && (update.status !== current.status || (manual && previousAdvance))) {
        const previousColumn = columnFor(current.status, current.setor);
        if (!onb.iniciouAt && previousColumn.name.trim().toUpperCase() === 'EM ANDAMENTO') {
          const started = cardColumnEnteredAt({ ...current.onb, status: current.status });
          if (started) onb.iniciouAt = started;
        }
        const column = columnFor(update.status, next.setor);
        if (column.name.trim().toUpperCase() === 'EM ANDAMENTO' && !onb.iniciouAt && !advance) onb.iniciouAt = now;
        if (next.setor === 'onbtask' && current.setor === 'onbtask') {
          const at = advance && current.status === (patch.status ?? current.status)
            ? (previousAdvance ? previousAdvance.colDesde : advance.colDesde) : now;
          onb = stampOnboardingColumn(onb, column, at, Boolean(advance), at === now ? actor : undefined);
          if (column.name.trim().toUpperCase() === 'HOJE') onb.hojeAt = now;
        } else {
          onb = stampColumn(onb, now, next.setor !== 'onb' && column.name.trim().toUpperCase() === 'HOJE');
        }
      }
      const saved = read(await admin.from('tasks').update({ ...update, onb })
        .eq('id', next.id).eq('updated_at', current.updated_at).select('id').maybeSingle());
      if (saved) return;
    }
    throw new Error('O cartão mudou durante a gravação.');
  }
  async function resolveActor(identity) {
    if (!identity) return undefined;
    if (!identity.memberId) return identity.name.trim().replace(/\s+/g, ' ');
    const person = read(await client.from('team_members').select('nome').eq('id', identity.memberId).maybeSingle());
    return person?.nome;
  }
  return {
    async listTasksPage(start, limit) {
      const rows = read(await client.from('tasks').select(taskFields).order('id').range(start, start + limit - 1));
      return rows.map(task);
    },
    async listTeam() {
      const selection = await client.from('team_members').select('id,nome,ativo,foto').order('nome');
      const rows = read(selection.error?.code === '42703'
        ? await client.from('team_members').select('id,nome,ativo').order('nome')
        : selection);
      return rows.map(teamMember);
    },
    async organizationReady() {
      const result = await client.from('tasks').select('ordem').limit(0);
      if (result.error?.code === '42703') return false;
      read(result);
      return true;
    },
    async memberPhotosReady() {
      const result = await client.from('team_members').select('foto').limit(0);
      if (result.error?.code === '42703') return false;
      read(result);
      return true;
    },
    async attachmentImagesReady() {
      const details = read(await admin.storage.getBucket('anexos'));
      return ['jpg', 'png', 'webp', 'gif'].every(type => details.allowed_mime_types?.includes(attachmentTypes[type]));
    },
    config,
    saveConfig: ({ tabs, cols, onbCols }) => updateConfig({ tabs, cols, onbCols }),
    saveModelo: ({ maes }) => updateConfig({ onbModelo: { maes } }),
    async addMember(name, foto) {
      const nome = name.trim().replace(/\s+/g, ' ');
      const photoFields = foto ? { foto } : {};
      // The editor role can update photos but cannot insert them. Keep creation with a photo atomic.
      const database = foto ? admin : client;
      const fields = foto ? 'id,nome,ativo,foto' : 'id,nome,ativo';
      const row = read(await database.from('team_members').insert({ nome, ...photoFields }).select(fields).single());
      return teamMember(row);
    },
    async removeMember(id) {
      read(await client.from('team_members').update({ ativo: false }).eq('id', id).select('id').single());
    },
    async setMemberPhoto(id, foto) {
      read(await client.from('team_members').update({ foto }).eq('id', id).select('id').single());
    },
    async saveTask(next, previous, identity) {
      const actor = next.setor === 'onbtask' ? await resolveActor(identity) : undefined;
      if (!previous) {
        const payload = { id: next.id, ...fields(next), checklist: next.checklist ?? [] };
        if (next.setor === 'onb') payload.onb = onboarding(next);
        const now = new Date().toISOString();
        if (next.setor === 'onbtask') payload.onb = taskOnboarding(next, undefined, undefined, now, actor);
        if (next.status) {
          const board = next.setor === 'onb' ? null : await config();
          const cols = board?.cols ?? [];
          const today = cols.find(column => column.name.trim().toUpperCase() === 'HOJE');
          payload.onb = stampColumn(payload.onb, now, today?.id === next.status);
          if (cols.some(col => col.id === next.status && col.name.trim().toUpperCase() === 'EM ANDAMENTO')) payload.onb.iniciouAt = now;
          if (next.setor === 'onbtask' && next.colunaManual) payload.onb.colunaManual = now;
          const advance = next.setor === 'onbtask' &&
            sprintAdvancement({ ...payload.onb, status: payload.status }, cols, stageDay(now));
          if (advance) {
            payload.status = advance.status;
            payload.onb = stampOnboardingColumn(payload.onb, cols.find(column => column.id === advance.status), now, true, actor);
          }
        }
        read(await client.from('tasks').insert(payload));
      } else {
        const patch = fields(next, previous);
        if (next.setor === 'onbtask' || patch.status !== undefined) {
          await updateTaskWithMetadata(next, previous, patch, actor);
          return getTask(next.id);
        }
        if (Object.keys(patch).length) {
          read(await client.from('tasks').update(patch).eq('id', next.id).select('id').single());
        }
        const onb = next.setor === 'onb' ? onboarding(next, previous) : {};
        if (Object.keys(onb).length) await rpc('editar_onboarding', { p_task_id: next.id, p_campos: onb });
      }
      return getTask(next.id);
    },
    async deleteTask(id) {
      read(await client.from('tasks').delete().eq('id', id).select('id').single());
    },
    async setTaskPinned(id, fixado) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const row = read(await client.from('tasks').select('onb,updated_at')
          .eq('id', id).in('setor', ['onb', 'onbtask']).single());
        if ((row.onb?.fixado === true) === fixado) return getTask(id);
        const saved = read(await admin.from('tasks').update({ onb: { ...row.onb, fixado } })
          .eq('id', id).in('setor', ['onb', 'onbtask']).eq('updated_at', row.updated_at)
          .select(taskFields).maybeSingle());
        if (saved) return task(saved);
      }
      throw new Error('O cartão mudou durante a gravação.');
    },
    async editChecklist(id, action, item, index) {
      if (['adicionar-varios', 'atribuir', 'mover'].includes(action)) {
        return rpc('organizar_checklist', { p_task_id: id, p_acao: action, p_dados: item });
      }
      const args = { p_task_id: id, p_acao: action };
      if (action === 'adicionar') args.p_texto = item.t;
      else Object.assign(args, { p_indice: index, p_item_id: item.id, p_done: item.done });
      const items = await rpc('editar_checklist', args);
      if (action === 'marcar' && item.done) {
        const now = new Date().toISOString();
        for (let attempt = 0; attempt < 5; attempt++) {
          const row = read(await client.from('tasks').select('onb,updated_at').eq('id', id).single());
          if (row.onb?.iniciouAt) break;
          const saved = read(await admin.from('tasks').update({ onb: { ...row.onb, iniciouAt: now } })
            .eq('id', id).eq('updated_at', row.updated_at).select('id').maybeSingle());
          if (saved) break;
        }
      }
      return items;
    },
    reorderCards: (status, onb, ids) => rpc('ordenar_cartoes', { p_status: status, p_onb: onb, p_ids: ids }),
    async comment(id, comment) {
      read(await client.from('task_comments').insert({ id: comment.id, task_id: id, texto: comment.text }));
    },
    async prepareUpload(taskId, name, type, size, id) {
      const kind = Object.keys(attachmentTypes).find(key => attachmentTypes[key] === type);
      if (!kind) throw new Error('Tipo de anexo inválido.');
      read(await client.from('task_attachments').insert({
        id, task_id: taskId, storage_path: id, nome: name, tipo: kind,
        tamanho: size
      }));
      try {
        const signed = read(await bucket.createSignedUploadUrl(id));
        return { token: signed.token };
      } catch (error) {
        await client.from('task_attachments').delete().eq('id', id);
        throw error;
      }
    },
    async finishUpload(id) {
      const row = read(await client.from('task_attachments').select('*').eq('id', id).single());
      if (!row.pronto) {
        const file = read(await admin.storage.from('anexos').info(id));
        const receivedSize = file.size ?? file.metadata?.size;
        const receivedType = file.contentType?.split(';')[0];
        const expectedType = attachmentTypes[row.tipo];
        if (Number(receivedSize) !== Number(row.tamanho) || (receivedType && receivedType !== expectedType)) {
          throw new Error('Arquivo incompatível com os dados do anexo.');
        }
        read(await client.from('task_attachments').update({ pronto: true }).eq('id', id).select('id').single());
      }
      return attachment({ ...row, pronto: true });
    },
    async removeAttachment(id) {
      read(await client.from('task_attachments').delete().eq('id', id).select('id').single());
    },
    async signDownload(id) {
      const data = read(await bucket.createSignedUrl(id, 60));
      return data.signedUrl;
    },
    copyAttachments: (from, to) => rpc('copiar_anexos', { p_origem: from, p_destino: to }),
    async exportBoard() {
      const data = await rpc('exportar_quadro');
      for (const [table, field] of [
        ['team_members', 'user_id'], ['tasks', 'created_by'],
        ['task_comments', 'autor_id'], ['task_attachments', 'enviado_por']
      ]) {
        for (const record of data[table]) delete record[field];
      }
      return data;
    },
    getTask
  };
}
