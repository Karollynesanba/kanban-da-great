import { openServerSession } from './access.mjs';
import { attachmentTypes, createStore } from './store.mjs';

let currentStore;
let expiry = 0;
let opening;
async function getStore() {
  if (currentStore && Date.now() < expiry) return currentStore;
  if (!opening) {
    opening = openServerSession().then(({ client, admin, expiration }) => {
      currentStore = createStore(client, admin);
      expiry = Number(expiration ?? Date.now() / 1000 + 120) * 1000 - 60_000;
      return currentStore;
    }).finally(() => { opening = undefined; });
  }
  return opening;
}

const text = (value, size) => typeof value === 'string' && value.length > 0 && value.length <= size;
const id = value => text(value, 180);
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const natural = (value, max) => Number.isSafeInteger(value) && value >= 0 && value <= max;
const noArgs = args => args.length === 0;
const oneId = args => args.length === 1 && id(args[0]);
const oneUUID = args => args.length === 1 && uuid(args[0]);
const memberPhoto = photo => text(photo, 100000) && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(photo);
const list = (value, max, valid) => Array.isArray(value) && value.length <= max && value.every(valid);
const optional = (value, valid) => value == null || valid(value);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const timestamp = value => text(value, 40) && Number.isFinite(Date.parse(value));
const subtask = item => object(item) && uuid(item.id) && text(item.t, 2000) &&
  typeof item.done === 'boolean' && optional(item.resp, uuid) &&
  optional(item.by, value => text(value, 120)) && optional(item.at, value => text(value, 40));
const stage = value => object(value) && uuid(value.id) && text(value.t, 500) &&
  optional(value.resp, uuid) && optional(value.prazo, date) &&
  optional(value.fase, phase => ['hoje', 'andamento', 'aguardando', 'a-fazer'].includes(phase)) &&
  optional(value.colunaManual, id) && optional(value.movidaConcluida, flag => typeof flag === 'boolean') && optional(value.hojeAt, timestamp) && optional(value.faseDesde, timestamp) && list(value.itens, 150, subtask);
const onboardingTask = value => value.setor === 'onbtask'
  ? list(value.maes, 100, stage) && (value.hist == null || list(value.hist, 80, entry =>
    object(entry) && uuid(entry.id) && text(entry.txt, 4000) && text(entry.at, 40) && text(entry.by, 120) &&
    optional(entry.stageId, uuid)))
  : value.maes === undefined && value.hist === undefined;
const validActor = actor => object(actor) && (uuid(actor.memberId) || (typeof actor.name === 'string' && text(actor.name.trim(), 120)));
const actions = {
  listTasksPage: ([start, limit]) => natural(start, 200_000) && natural(limit, 100) && limit >= 1,
  listTeam: noArgs,
  organizationReady: noArgs,
  memberPhotosReady: noArgs,
  attachmentImagesReady: noArgs,
  addMember: ([name, photo]) => typeof name === 'string' && text(name.trim(), 100) &&
    (photo == null || memberPhoto(photo)),
  config: noArgs,
  getTask: oneId,
  saveTask: ([next, previous, actor]) => optional(actor, validActor) && object(next) && id(next.id) && text(next.title, 500) && onboardingTask(next) &&
    optional(next.colunaManual, timestamp) && optional(next.hojeAt, timestamp) && optional(next.colDesde, timestamp) &&
    (!previous || (object(previous) && previous.id === next.id && onboardingTask(previous))),
  deleteTask: oneId,
  setTaskPinned: ([taskId, pinned]) => id(taskId) && typeof pinned === 'boolean',
  editChecklist: ([taskId, action, item, index]) => id(taskId) && object(item) && (
    action === 'adicionar' ? text(item.t, 2000) :
    action === 'adicionar-varios' ? Array.isArray(item.lines) && item.lines.length >= 1 &&
      item.lines.length <= 100 && item.lines.every(line => text(line, 2000)) :
    action === 'atribuir' ? uuid(item.id) && (item.resp === null || uuid(item.resp)) :
    action === 'mover' ? uuid(item.id) && uuid(item.target) && typeof item.after === 'boolean' :
      ['marcar', 'remover'].includes(action) && uuid(item.id) && natural(index, 10000) &&
      (action === 'remover' || typeof item.done === 'boolean')
  ),
  reorderCards: ([status, onb, ids]) => id(status) && typeof onb === 'boolean' &&
    Array.isArray(ids) && ids.length > 0 && ids.length <= 5000 &&
    new Set(ids).size === ids.length && ids.every(id),
  comment: ([taskId, value]) => id(taskId) && object(value) && uuid(value.id) && text(value.text, 12000),
  prepareUpload: ([taskId, name, type, size, fileId]) => id(taskId) && text(name, 255) &&
    Object.values(attachmentTypes).includes(type) && natural(size, 20 * 1024 * 1024) && uuid(fileId),
  finishUpload: oneUUID,
  removeAttachment: oneUUID,
  signDownload: oneUUID,
  copyAttachments: ([source, destination]) => id(source) && id(destination) && source !== destination,
  exportBoard: noArgs,
  saveConfig: ([config]) => object(config) && Array.isArray(config.tabs) && Array.isArray(config.cols) && Array.isArray(config.onbCols),
  saveModelo: ([model]) => object(model) && list(model.maes, 100, item => object(item) && text(item.t, 500) &&
    (item.resp === null || uuid(item.resp)) && list(item.itens, 150, value => text(value, 2000))) && model.maes.length > 0,
  removeMember: oneUUID,
  setMemberPhoto: ([memberId, photo]) => uuid(memberId) && (photo === null || memberPhoto(photo))
};
const maxBody = 256 * 1024;
const json = (data, status = 200) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
});

export async function handleOperational(request, loadStore = getStore) {
  if (request.method !== 'POST') return json({ error: 'Método indisponível.' }, 405);
  if (request.headers.get('Origin') !== new URL(request.url).origin ||
      request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') {
    return json({ error: 'Solicitação recusada.' }, 403);
  }
  if (Number(request.headers.get('Content-Length')) > maxBody) return json({ error: 'Dados acima do limite.' }, 413);
  const bytes = await request.arrayBuffer().catch(() => null);
  if (!bytes) return json({ error: 'Solicitação inválida.' }, 400);
  if (bytes.byteLength > maxBody) return json({ error: 'Dados acima do limite.' }, 413);
  let body;
  try { body = JSON.parse(new TextDecoder().decode(bytes)); }
  catch { return json({ error: 'Solicitação inválida.' }, 400); }

  const { action, args } = body ?? {};
  if (typeof action !== 'string') return json({ error: 'Operação inválida.' }, 400);
  if (action === 'permissions') return json({ data: { manage: true } });
  if (!Object.hasOwn(actions, action) || !Array.isArray(args) || !actions[action](args)) {
    return json({ error: 'Operação inválida.' }, 400);
  }

  try {
    const store = await loadStore();
    return json({ data: await store[action](...args) ?? null });
  } catch (error) {
    console.error('Quadro Operacional', action, error?.code || error?.name || 'erro');
    return json({ error: 'Não foi possível concluir a operação no quadro.' }, 503);
  }
}
