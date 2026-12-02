import config from './config.js';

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
    doneAt: row.done_at, etapaDesde: row.etapa_desde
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

export function createProjectClient() {
  const { url, key } = config;
  if (!url || !key) return null;
  if (key.startsWith('sb_secret_')) throw new Error('Use apenas a chave publicável do Supabase no navegador.');
  return globalThis.supabase.createClient(url, key);
}

export function createStore(client) {
  const bucket = client.storage.from('anexos');
  const rpc = async (name, args) => read(await client.rpc(name, args));
  const getTask = async id => {
    const row = read(await client.from('tasks').select(taskFields).eq('id', id).maybeSingle());
    return row ? task(row) : null;
  };
  return {
    async profile(userId) {
      return read(await client.from('profiles').select('id,nome,email,role').eq('id', userId).single());
    },
    async listTasks() {
      const items = [];
      for (let start = 0;; start += 200) {
        const rows = read(await client.from('tasks').select(taskFields).order('id').range(start, start + 199));
        items.push(...rows.map(task));
        if (rows.length < 200) return items;
      }
    },
    async listTeam() {
      const rows = read(await client.from('team_members').select('*,profiles(email)').order('nome'));
      return rows.map(row => ({ email: row.id, name: row.nome, mail: row.profiles?.email, userId: row.user_id, active: row.ativo }));
    },
    async config() {
      return read(await client.from('board_config').select('data').eq('id', 'board').single()).data;
    },
    async saveConfig(config) {
      read(await client.from('board_config').update({ data: config }).eq('id', 'board').select('id').single());
    },
    async addMember(name) {
      read(await client.from('team_members').insert({ nome: name }));
    },
    async removeMember(id) {
      read(await client.from('team_members').update({ ativo: false }).eq('id', id).select('id').single());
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
      const args = { p_task_id: id, p_acao: action };
      if (action === 'adicionar') args.p_texto = item.t;
      else Object.assign(args, { p_indice: index, p_item_id: item.id, p_done: item.done });
      return rpc('editar_checklist', args);
    },
    async comment(id, comment) {
      read(await client.from('task_comments').insert({ id: comment.id, task_id: id, texto: comment.text }));
    },
    async upload(taskId, blob, name, type, id = crypto.randomUUID()) {
      const row = read(await client.from('task_attachments').insert({
        id, task_id: taskId, storage_path: id, nome: name, tipo: type === 'application/pdf' ? 'pdf' : 'csv',
        tamanho: blob.size
      }).select().single());
      try {
        read(await bucket.upload(id, blob, { contentType: type, upsert: false }));
        read(await client.from('task_attachments').update({ pronto: true }).eq('id', id).select('id').single());
      } catch (error) {
        await client.from('task_attachments').delete().eq('id', id);
        throw error;
      }
      return attachment({ ...row, pronto: true });
    },
    async removeAttachment(id) {
      read(await client.from('task_attachments').delete().eq('id', id).select('id').single());
    },
    async openAttachment(item) {
      const data = read(await bucket.createSignedUrl(item.path ?? item.id, 60));
      const response = await fetch(data.signedUrl);
      if (!response.ok) throw new Error('Arquivo indisponível.');
      return response.blob();
    },
    copyAttachments: (from, to) => rpc('copiar_anexos', { p_origem: from, p_destino: to }),
    exportBoard: () => rpc('exportar_quadro'),
    getTask,
    watch(onChange, onStatus) {
      const channel = client.channel('quadro-operacional');
      for (const table of ['tasks', 'task_comments', 'task_attachments', 'team_members', 'board_config']) {
        channel.on('postgres_changes', { schema: 'public', table, event: '*' }, payload => onChange(table, payload));
      }
      channel.subscribe(onStatus);
      return () => client.removeChannel(channel);
    }
  };
}
