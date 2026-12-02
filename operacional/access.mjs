import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import publicConfig from './supabase-public.json' with { type: 'json' };
const linkHash = Buffer.from('edd507956463f7e5a66d484f8917985d722b6121a06891aca948c6d993c5759c', 'hex');
const accountId = '88a713977db193f52f';
const accountName = 'Equipe GREAT';
const email = 'portal-' + accountId + '@great-access.example.com';
const clientOptions = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
export function validManagementToken(token) {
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

export async function openServerSession(env = process.env, makeClient = createClient) {
  const url = env.VITE_SUPABASE_URL?.trim() || env.SUPABASE_URL?.trim() || env.NEXT_PUBLIC_SUPABASE_URL?.trim() || publicConfig.url;
  const publicKey = (env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_PUBLISHABLE_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    (url.replace(/\/$/, '') === publicConfig.url ? publicConfig.key : '')).trim();
  const secret = env.SUPABASE_SECRET_KEY;
  if (!publicKey || !secret?.startsWith('sb_secret_')) throw new Error('Acesso da equipe não configurado.');
  const password = 'G!9' + createHmac('sha256', secret).update('great-team-access:' + accountId).digest('base64url');
  const client = makeClient(url, publicKey, clientOptions);
  const auth = client.auth;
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
  return { client, admin, expiration: session.data.session.expires_at };
}
