import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import publicConfig from './supabase-public.json' with { type: 'json' };
const linkHash = Buffer.from('edd507956463f7e5a66d484f8917985d722b6121a06891aca948c6d993c5759c', 'hex');
const accountId = '88a713977db193f52f';
const accountName = 'Equipe GREAT';
const email = 'portal-' + accountId + '@great-access.example.com';
const clientOptions = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const json = (data, status = 200) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
});

function validToken(token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return false;
  const received = createHash('sha256').update(token).digest();
  return timingSafeEqual(received, linkHash);
}

function ownsAccount(user) {
  return user?.email?.toLowerCase() === email && user.app_metadata?.great_team_access === accountId;
}

async function ensureAccount(admin, password) {
  const { data: profile, error: lookupError } = await admin.from('profiles').select('id').eq('email', email).maybeSingle();
  if (lookupError) throw lookupError;
  if (!profile) {
    const { error } = await admin.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { nome: accountName },
      app_metadata: { great_team_access: accountId }
    });
    if (error && !['email_exists', 'user_already_exists'].includes(error.code)) throw error;
    return;
  }
  const { data, error } = await admin.auth.admin.getUserById(profile.id);
  if (error || !ownsAccount(data.user)) throw new Error('Conta técnica incompatível.');
  const updated = await admin.auth.admin.updateUserById(profile.id, { password });
  if (updated.error) throw updated.error;
}

export async function handleTeamAccess(request, env = process.env, makeClient = createClient) {
  if (request.method !== 'POST') return json({ error: 'Método indisponível.' }, 405);
  if (request.headers.get('Origin') !== new URL(request.url).origin ||
      request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') {
    return json({ error: 'Solicitação recusada.' }, 403);
  }
  if (Number(request.headers.get('Content-Length')) > 256) return json({ error: 'Solicitação inválida.' }, 400);
  const text = await request.text().catch(() => '');
  if (text.length > 256) return json({ error: 'Solicitação inválida.' }, 400);
  const data = (() => { try { return JSON.parse(text); } catch { return null; } })();
  if (!validToken(data?.token)) return json({ error: 'Este link de acesso é inválido.' }, 403);

  try {
    const url = env.VITE_SUPABASE_URL?.trim() || env.SUPABASE_URL?.trim() || env.NEXT_PUBLIC_SUPABASE_URL?.trim() || publicConfig.url;
    const publicKey = (env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_PUBLISHABLE_KEY ||
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      (url.replace(/\/$/, '') === publicConfig.url ? publicConfig.key : '')).trim();
    const secret = env.SUPABASE_SECRET_KEY;
    if (!publicKey || !secret?.startsWith('sb_secret_')) throw new Error('Acesso da equipe não configurado.');
    const password = 'G!9' + createHmac('sha256', secret).update('great-team-access:' + accountId).digest('base64url');
    const auth = makeClient(url, publicKey, clientOptions).auth;
    const admin = makeClient(url, secret, clientOptions);

    let session = await auth.signInWithPassword({ email, password });
    if (session.error?.code === 'invalid_credentials') {
      await ensureAccount(admin, password);
      session = await auth.signInWithPassword({ email, password });
    }
    if (session.error || !session.data.session || !ownsAccount(session.data.user)) {
      throw new Error('Falha ao abrir a sessão da equipe.');
    }
    const id = session.data.user.id;
    const { data: profile, error } = await admin.from('profiles').select('id,role').eq('id', id).single();
    if (error) throw error;
    if (profile.role !== 'editor') {
      const updated = await admin.from('profiles').update({ role: 'editor' }).eq('id', id).select('id').single();
      if (updated.error) throw updated.error;
    }
    const { access_token, refresh_token } = session.data.session;
    return json({ access_token, refresh_token });
  } catch (error) {
    console.error('Acesso GREAT:', error?.code || error?.name || 'erro');
    return json({ error: 'Não foi possível abrir o quadro. Tente novamente.' }, 503);
  }
}
