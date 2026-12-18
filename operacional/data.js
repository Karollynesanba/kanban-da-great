import config from './config.js';

const mutations = [
  'saveConfig', 'saveModelo', 'addMember', 'removeMember', 'deleteTask', 'setTaskPinned',
  'editChecklist', 'reorderCards', 'setMemberPhoto', 'comment', 'removeAttachment', 'copyAttachments'
];
const taskKeys = [
  'id', 'title', 'setor', 'cat', 'status', 'prio', 'prazo', 'hora', 'resps', 'cliente', 'link',
  'aguardando', 'desc', 'repetirDias', 'serieId', 'instancia', 'visivelEm', 'checklist', 'insta',
  'pacote', 'time', 'gestor', 'dataEntrada', 'contrato', 'orcamento', 'reuniaoData', 'reuniaoHora',
  'reuniaoStatus', 'pagamento', 'procedimento', 'perfilStatus', 'linkDrive', 'linkTrello', 'maes', 'hist',
  'hojeAt', 'colDesde', 'colunaManual', 'fixado'
];
const compactTask = task => task && Object.fromEntries(taskKeys.map(key => [key, task[key]]));

export function createStore() {
  async function call(action, ...args) {
    const response = await fetch('/api/operacional', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, args }),
      signal: AbortSignal.timeout(15000)
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error);
    return body.data;
  }

  let bucket;
  function uploadBucket() {
    if (!config.url || !config.key) throw new Error('Armazenamento indisponível.');
    bucket ??= globalThis.supabase.createClient(config.url, config.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    }).storage.from('anexos');
    return bucket;
  }
  return {
    ...Object.fromEntries(mutations.map(name => [name, (...args) => call(name, ...args)])),
    organizationReady: () => call('organizationReady'),
    memberPhotosReady: () => call('memberPhotosReady'),
    attachmentImagesReady: () => call('attachmentImagesReady'),
    listTeam: () => call('listTeam'),
    config: () => call('config'),
    getTask: id => call('getTask', id),
    exportBoard: () => call('exportBoard'),
    saveTask: (next, previous, actor) => call('saveTask', compactTask(next), compactTask(previous), actor),
    async listTasks() {
      const items = [];
      const pageSize = 75;
      for (let start = 0;; start += pageSize) {
        const page = await call('listTasksPage', start, pageSize);
        items.push(...page);
        if (page.length < pageSize) return items;
      }
    },
    async upload(taskId, blob, name, type, id = crypto.randomUUID()) {
      const storage = uploadBucket();
      const { token } = await call('prepareUpload', taskId, name, type, blob.size, id);
      try {
        const { error } = await storage.uploadToSignedUrl(id, token, blob, { contentType: type });
        if (error) throw error;
        return await call('finishUpload', id);
      } catch (error) {
        await call('removeAttachment', id).catch(() => {});
        throw error;
      }
    },
    async openAttachment(item) {
      const signedUrl = await call('signDownload', item.id);
      const response = await fetch(signedUrl);
      if (!response.ok) throw new Error('Arquivo indisponível.');
      return response.blob();
    }
  };
}
