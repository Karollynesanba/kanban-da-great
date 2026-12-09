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

export function createStore(client, admin) {
  const bucket = client.storage.from('anexos');
  const rpc = async (name, args) => read(await client.rpc(name, args));
  const getTask = async id => {
    const row = read(await client.from('tasks').select(taskFields).eq('id', id).maybeSingle());
    return row ? task(row) : null;
  };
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
    async config() {
      return read(await client.from('board_config').select('data').eq('id', 'board').single()).data;
    },
    async saveConfig(config) {
      read(await client.from('board_config').update({ data: config }).eq('id', 'board').select('id').single());
    },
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
    async saveTask(next, previous) {
      if (!previous) {
        const payload = { id: next.id, ...fields(next), checklist: next.checklist ?? [] };
        if (next.setor === 'onb') payload.onb = onboarding(next);
        read(await client.from('tasks').insert(payload));
      } else {
        const patch = fields(next, previous);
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
    async editChecklist(id, action, item, index) {
      if (['adicionar-varios', 'atribuir', 'mover'].includes(action)) {
        return rpc('organizar_checklist', { p_task_id: id, p_acao: action, p_dados: item });
      }
      const args = { p_task_id: id, p_acao: action };
      if (action === 'adicionar') args.p_texto = item.t;
      else Object.assign(args, { p_indice: index, p_item_id: item.id, p_done: item.done });
      return rpc('editar_checklist', args);
    },
    reorderCards: (status, onb, ids) => rpc('ordenar_cartoes', { p_status: status, p_onb: onb, p_ids: ids }),
    async comment(id, comment) {
      read(await client.from('task_comments').insert({ id: comment.id, task_id: id, texto: comment.text }));
    },
    async prepareUpload(taskId, name, type, size, id) {
      read(await client.from('task_attachments').insert({
        id, task_id: taskId, storage_path: id, nome: name, tipo: type === 'application/pdf' ? 'pdf' : 'csv',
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
        const expectedType = row.tipo === 'csv' ? 'text/csv' : 'application/pdf';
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
