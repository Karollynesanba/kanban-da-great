const html = /* @HTML@ */ null;
const columns = {
  op: ['backlog', 'atend', 'pend', 'solv'],
  com: ['backlog', 'neg', 'pend', 'fech'],
  mkt: ['backlog', 'atend', 'pend', 'solv'],
  jur: ['backlog', 'atend', 'pend', 'solv'],
  fin: ['backlog', 'atend', 'pend', 'solv']
};
const maxBytes = 1024 * 1024;
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const json = (data, status = 200) => Response.json(data, { status, headers });

function validDate(date) {
  if (date === '') return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function validBoard(data) {
  if (!Number.isSafeInteger(data?.revision) || data.revision < 0 ||
      !Array.isArray(data.members) || !Array.isArray(data.cards)) return false;
  const members = new Set(data.members);
  if (members.size !== data.members.length ||
      data.members.some(name => typeof name !== 'string' || !name.trim() || name === '__none')) return false;
  const ids = new Set();
  for (const card of data.cards) {
    if (!card || !['id', 'sec', 'col', 'title', 'desc', 'owner', 'due'].every(key => typeof card[key] === 'string') ||
        !card.id || ids.has(card.id) || !Object.hasOwn(columns, card.sec) ||
        !columns[card.sec].includes(card.col) || (card.owner && !members.has(card.owner)) ||
        !validDate(card.due)) return false;
    ids.add(card.id);
  }
  return true;
}

async function supabase(env, name, parameters) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY?.startsWith('sb_secret_')) {
    throw new Error('Configuração do Supabase ausente.');
  }
  const url = new URL('/rest/v1/rpc/' + name, env.SUPABASE_URL);
  if (url.protocol !== 'https:') throw new Error('A URL do Supabase precisa usar HTTPS.');
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_SECRET_KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify(parameters),
    redirect: 'error',
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    const code = detail?.code;
    const suffix = typeof code === 'string' && /^[A-Z0-9]{5,9}$/.test(code) ? ` (código ${code})` : '';
    throw new Error(`Supabase RPC ${name} retornou HTTP ${response.status}${suffix}.`);
  }
  return response.json();
}

async function boardRequest(request, env) {
  if (request.method === 'GET') {
    const board = await supabase(env, 'kanban_carregar', {});
    if (!validBoard(board)) throw new Error('O Supabase retornou um quadro inválido.');
    return json(board);
  }

  if (request.method !== 'PUT') return json({ error: 'Método indisponível.' }, 405);
  if (request.headers.get('Origin') !== new URL(request.url).origin ||
      request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') {
    return json({ error: 'Solicitação recusada.' }, 403);
  }
  if (Number(request.headers.get('Content-Length')) > maxBytes) {
    return json({ error: 'O quadro excede o limite de 1 MB.' }, 413);
  }
  const raw = await request.arrayBuffer();
  if (raw.byteLength > maxBytes) return json({ error: 'O quadro excede o limite de 1 MB.' }, 413);
  let data;
  try {
    data = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return json({ error: 'Envie um JSON válido.' }, 400);
  }
  if (!validBoard(data)) return json({ error: 'Há cartões ou membros com dados inválidos.' }, 400);

  const members = data.members;
  const cards = data.cards.map(({ id, sec, col, title, desc, owner, due }) =>
    ({ id, sec, col, title, desc, owner, due }));
  const saved = await supabase(env, 'kanban_salvar', {
    p_revision: data.revision,
    p_members: members,
    p_cards: cards
  });

  if (saved === null) return json({ error: 'O quadro mudou em outra aba. A versão atual será carregada.' }, 409);
  if (!validBoard(saved)) throw new Error('O Supabase retornou um quadro inválido.');
  return json(saved);
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/board') {
      try {
        return await boardRequest(request, env);
      } catch (error) {
        console.error(error);
        return json({ error: 'O banco de dados está indisponível. Tente novamente.' }, 503);
      }
    }
    if (pathname === '/' && request.method === 'GET') {
      return new Response(html, {
        headers: {
          ...headers,
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"
        }
      });
    }
    return new Response(null, { status: 404 });
  }
};
