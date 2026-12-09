import { parseArgs } from 'node:util';
import { createHash } from 'node:crypto';
import { basename, join } from 'node:path';
import { readFile, stat } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { aplicar: { type: 'boolean' }, arquivos: { type: 'string' }, configuracao: { type: 'boolean' } }
});
if (positionals.length !== 1) {
  throw new Error('Uso: npm run importar -- export.json|export.html [--arquivos PASTA] [--configuracao] [--aplicar]');
}
const source = (await readFile(positionals[0], 'utf8')).replace(/^\uFEFF/, '');
const htmlData = /<script\b(?=[^>]*\bid="exportData")(?=[^>]*\btype="application\/json")[^>]*>([\s\S]*?)<\/script>/i;
const exported = JSON.parse(htmlData.exec(source)?.[1] ?? source);
const cfg = exported.board ?? exported.config?.board ?? exported['config/board'] ?? exported.board_config;
const rawTeam = exported.team ?? exported.config?.team?.members ?? exported['config/team']?.members ?? exported.team_members ?? [];
const taskDocs = exported.tasks;
if (!taskDocs || typeof taskDocs !== 'object' || !Array.isArray(rawTeam)) throw new Error('Formato de export inválido.');
const tasks = Array.isArray(taskDocs) ? taskDocs : Object.entries(taskDocs).map(([id, data]) => ({ ...data, id }));
if (tasks.some(task => typeof task.id !== 'string' || !task.id || typeof task.title !== 'string' || !task.setor || !task.status)) {
  throw new Error('Há tarefas sem id, título, setor ou status.');
}

function stableId(scope, value) {
  const digest = createHash('sha256').update(scope + '\0' + value).digest('hex');
  return [digest.slice(0, 8), digest.slice(8, 12), '4' + digest.slice(13, 16),
    '8' + digest.slice(17, 20), digest.slice(20, 32)].join('-');
}

const people = new Map();
function person(id, name, active = true) {
  if (!people.has(id)) {
    const memberId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) ? id : stableId('great-pessoa', id);
    people.set(id, { id: memberId, nome: name || id, ativo: active });
  }
  return people.get(id).id;
}
for (const member of rawTeam) {
  const sourceId = member.email ?? member.id;
  if (!sourceId) continue;
  person(sourceId, member.name ?? member.nome, (member.active ?? member.ativo) !== false);
  if (typeof member.foto === 'string' && member.foto.length <= 100000 &&
      /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(member.foto)) people.get(sourceId).foto = member.foto;
}

const onbFields = ['insta', 'pacote', 'time', 'gestor', 'dataEntrada', 'contrato', 'orcamento', 'reuniaoData',
  'reuniaoHora', 'reuniaoStatus', 'pagamento', 'procedimento', 'perfilStatus', 'linkDrive', 'linkTrello'];
const comments = [];
const attachments = [];
const rows = tasks.map(t => {
  for (const [i, c] of (t.comments ?? []).entries()) {
    if (c.text?.trim()) comments.push({ id: stableId('great-comentario', t.id + '/' + (c.id ?? i)),
      task_id: t.id, autor_nome: c.by || 'Importado', texto: c.text, ...(c.at ? { created_at: c.at } : {}) });
  }
  for (const a of t.anexos ?? []) {
    if (!a.id) throw new Error('Um anexo do export não tem identificador.');
    const id = stableId('great-anexo', t.id + '/' + a.id);
    attachments.push({ sourceId: a.id, id, task_id: t.id, storage_path: id, nome: a.name || a.id,
      tipo: a.tipo === 'csv' || a.name?.toLowerCase().endsWith('.csv') ? 'csv' : 'pdf',
      enviado_por_nome: a.by || null, ...(a.at ? { created_at: a.at } : {}) });
  }
  const owners = [...new Set(t.resps ?? (t.resp ? [t.resp] : []))];
  return {
    id: t.id, title: t.title, setor: t.setor, cat: t.cat || '', status: t.status, prio: t.prio || 'media',
    prazo: t.prazo || null, hora: t.hora || null, resps: owners.map(owner => person(owner, owner, false)),
    cliente: t.cliente || '', link: t.link || '', aguardando: t.aguardando || '', descricao: t.desc ?? t.descricao ?? '',
    checklist: (t.checklist ?? []).map(item => item.resp ? { ...item, resp: person(item.resp, item.resp, false) } : item),
    repetir_dias: t.repetirDias ?? [], serie_id: t.serieId || null,
    instancia: t.instancia || null, auto_hoje: t.autoHoje || null, visivel_em: t.visivelEm || null,
    done_at: t.doneAt || null, etapa_desde: t.etapaDesde || null,
    ...(Number.isSafeInteger(t.ordem) && t.ordem > 0 && t.ordem <= 2147483647 ? { ordem: t.ordem } : {}),
    onb: t.setor === 'onb' ? Object.fromEntries(onbFields.filter(key => t[key] !== undefined).map(key => [key,t[key]])) : {},
    created_by_nome: t.createdBy || null, ...(t.createdAt ? { created_at: t.createdAt } : {})
  };
});
console.log('Registros encontrados', { tarefas: rows.length, pessoas: people.size, comentarios: comments.length, anexos: attachments.length });

if (!values.aplicar) {
  console.log('Simulação concluída. Execute com --aplicar para enviar os registros.');
  process.exit(0);
}
if (attachments.length && !values.arquivos) throw new Error('Informe --arquivos com os arquivos dos anexos nomeados por ID de origem.');
for (const a of attachments) {
  if (a.sourceId !== basename(a.sourceId) || ['.', '..'].includes(a.sourceId)) throw new Error('ID de anexo inválido.');
  a.file = join(values.arquivos, a.sourceId);
  const info = await stat(a.file);
  if (!info.isFile() || info.size > 20 * 1024 * 1024) throw new Error('Arquivo de anexo inválido: ' + a.sourceId);
  a.tamanho = info.size;
}
const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY?.startsWith('sb_secret_')) throw new Error('Configure a URL e a chave secreta no ambiente local.');
const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
async function unwrap(promise) {
  const { data, error } = await promise;
  if (error) throw new Error(error.message);
  return data;
}
async function insert(table, records) {
  for (let start = 0; start < records.length; start += 100) {
    await unwrap(supabase.from(table).upsert(records.slice(start, start + 100), {
      onConflict: 'id', ignoreDuplicates: true, defaultToNull: false
    }));
  }
}
await insert('team_members', [...people.values()]);
await insert('tasks', rows);
await insert('task_comments', comments);
for (const { sourceId, file, ...a } of attachments) {
  await insert('task_attachments', [a]);
  const bucket = supabase.storage.from('anexos');
  if (!await unwrap(bucket.exists(a.storage_path))) {
    await unwrap(bucket.upload(a.storage_path, await readFile(file), {
      contentType: a.tipo === 'pdf' ? 'application/pdf' : 'text/csv'
    }));
  }
  await unwrap(supabase.from('task_attachments').update({ pronto: true }).eq('id', a.id));
}
if (values.configuracao && cfg) {
  await unwrap(supabase.from('board_config').update({ data: cfg.data ?? cfg }).eq('id', 'board'));
}
console.log('Importação concluída.');
