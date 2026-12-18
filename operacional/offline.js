function createOfflineStore(snapshot) {
  const key = 'great-op-export-' + snapshot.exportedAt;
  const copy = value => structuredClone(value);
  let data = copy(snapshot);
  try {
    const saved = localStorage.getItem(key);
    if (saved) data = JSON.parse(saved);
  } catch {}

  const save = () => {
    try { localStorage.setItem(key, JSON.stringify(data)); }
    catch { document.querySelector('#offline-note').textContent = 'O navegador não conseguiu gravar as alterações desta cópia.'; }
  };
  const find = id => data.tasks.find(task => task.id === id);
  const getMember = id => data.team.find(member => member.email === id);
  const decorateChecklist = items => (items ?? []).map(item => ({ ...item, id: item.id ?? uid() }));
  data.team = data.team.map(member => ({ ...member, active: member.active ?? true }));
  data.tasks.forEach(task => { task.checklist = decorateChecklist(task.checklist); });

  return {
    offline: true,
    organizationReady: async () => true,
    memberPhotosReady: async () => true,
    attachmentImagesReady: async () => false,
    listTasks: async () => copy(data.tasks),
    getTask: async id => copy(find(id) ?? null),
    listTeam: async () => copy(data.team),
    config: async () => copy(data.board),
    saveConfig: async board => {
      data.board = copy({ ...data.board, tabs: board.tabs, cols: board.cols, onbCols: board.onbCols });
      for (const task of data.tasks) {
        const cols = isOnb(task) ? board.onbCols : board.cols;
        if (!cols.some(col => col.id === task.status)) {
          task.status = cols[0].id;
          task.ordem = null;
        }
      }
      save();
    },
    saveModelo: async model => { data.board.onbModelo = copy(model); save(); },
    addMember: async (name, foto) => {
      const member = { email: uid(), name, active: true, foto: foto ?? null };
      data.team.push(member);
      save();
      return copy(member);
    },
    removeMember: async id => { getMember(id).active = false; save(); },
    setMemberPhoto: async (id, foto) => { getMember(id).foto = foto; save(); },
    saveTask: async (next, previous, actor) => {
      const index = data.tasks.findIndex(task => task.id === next.id);
      const today = stageDay(new Date().toISOString());
      const cols = data.board.cols;
      const previousTask = data.tasks[index];
      const previousStatus = previousTask?.status;
      const activeColumn = cols.find(column => column.name.trim().toUpperCase() === 'EM ANDAMENTO');
      const recordedStart = previousTask && taskActivityStart(previousTask, activeColumn?.id);
      const manual = isOnbTask(next) && next.colunaManual && next.colunaManual !== previous?.colunaManual;
      const previousAdvance = isOnbTask(previousTask) && sprintAdvancement(previousTask, cols, today);
      if (index < 0) {
        const task = copy(next);
        task.checklist = decorateChecklist(task.checklist);
        task.comments = [];
        task.anexos = [];
        data.tasks.push(task);
      } else {
        const task = data.tasks[index];
        const protectedKeys = new Set(['checklist', 'comments', 'anexos', 'copyFrom']);
        const patch = Object.entries(next).filter(([key, value]) =>
          !protectedKeys.has(key) && JSON.stringify(previous?.[key]) !== JSON.stringify(value));
        if (task.status !== next.status) task.ordem = null;
        for (const field of ['doneAt', 'serieId', 'instancia']) {
          if (previous?.[field] && !(field in next)) delete task[field];
        }
        Object.assign(task, copy(Object.fromEntries(patch)));
      }
      const task = find(next.id);
      const advance = !manual && isOnbTask(task) && sprintAdvancement(task, cols, today);
      if (!task.iniciouAt && recordedStart) task.iniciouAt = recordedStart;
      if (!task.iniciouAt && !advance && task.status === activeColumn?.id) task.iniciouAt = task.colDesde;
      if (advance) Object.assign(task, previousAdvance || advance, { ordem: null });
      if (isOnbTask(task) && previousStatus && (task.status !== previousStatus || (manual && previousAdvance)) && task.colDesde) {
        const column = cols.find(column => column.id === task.status);
        const event = { id: uid(), cardStatus: task.status, at: task.colDesde, by: actor?.name || (actor?.memberId && nameOf(actor.memberId)) || myName(),
          txt: 'moveu o cartão para ' + (column?.name ?? task.status) + (advance ? ' automaticamente' : '') };
        task.cardMoves = [event, ...(task.cardMoves ?? [])];
      }
      save();
    },
    deleteTask: async id => {
      data.tasks = data.tasks.filter(task => task.id !== id);
      save();
    },
    setTaskPinned: async (id, fixado) => {
      const task = find(id);
      if (!task || !['onb', 'onbtask'].includes(task.setor)) throw new Error('Cartão de cliente inexistente.');
      task.fixado = fixado;
      save();
      return copy(task);
    },
    reorderCards: async (status, onb, ids) => {
      const tasks = ids.map(find);
      if (tasks.some(task => !task || task.status !== status || isOnb(task) !== onb)) throw new Error('A coluna mudou.');
      tasks.forEach((task, index) => { task.ordem = (index + 1) * 10; });
      save();
    },
    editChecklist: async (id, action, value) => {
      const task = find(id);
      const items = task.checklist;
      if (action === 'adicionar' || action === 'adicionar-varios') {
        const lines = action === 'adicionar' ? [value.t] : value.lines;
        const last = isOnb(task) ? items.findLastIndex(item => item.etapa === task.status) : -1;
        const added = lines.map(t => ({ id: uid(), t, done: false, ...(isOnb(task) ? { etapa: task.status } : {}) }));
        items.splice(last < 0 ? items.length : last + 1, 0, ...added);
      } else {
        const index = items.findIndex(item => item.id === value.id);
        if (index < 0) throw new Error('Item inexistente');
        const item = items[index];
        if (action === 'marcar') item.done = value.done;
        if (action === 'atribuir') item.resp = value.resp;
        if (action === 'remover') items.splice(index, 1);
        if (action === 'mover') {
          const target = items.find(row => row.id === value.target);
          if (!target || target === item) throw new Error('Destino inválido');
          if (isOnb(task) && target.etapa) item.etapa = target.etapa;
          items.splice(index, 1);
          items.splice(items.indexOf(target) + Number(value.after), 0, item);
        }
      }
      save();
      return copy(items);
    },
    comment: async (id, comment) => { (find(id).comments ??= []).push(copy(comment)); save(); },
    copyAttachments: async (source, destination) => {
      find(destination).anexos = copy(find(source)?.anexos ?? []);
      save();
    },
    removeAttachment: async id => {
      const task = data.tasks.find(task => task.anexos?.some(item => item.id === id));
      if (task) task.anexos = task.anexos.filter(item => item.id !== id);
      save();
    },
    exportBoard: async () => copy({ ...data, exportedAt: new Date().toISOString() })
  };
}
