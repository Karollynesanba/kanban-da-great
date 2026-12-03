import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const source = new URL('./index.html', import.meta.url);
const html = readFileSync(source, 'utf8');
const worker = readFileSync(new URL('./worker.mjs', import.meta.url), 'utf8');
const target = new URL('./dist/server/', import.meta.url);
mkdirSync(target, { recursive: true });
writeFileSync(new URL('index.js', target), worker.replace('/* @HTML@ */ null', () => JSON.stringify(html)));

const setting = (...names) => names.map(name => process.env[name]?.trim()).find(Boolean) ?? '';
const publicConfig = JSON.parse(readFileSync(new URL('./operacional/supabase-public.json', import.meta.url), 'utf8'));
const url = setting('VITE_SUPABASE_URL', 'SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL') || publicConfig.url;
const key = setting('VITE_SUPABASE_ANON_KEY', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_PUBLISHABLE_KEY',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY') ||
  (url.replace(/\/$/, '') === publicConfig.url ? publicConfig.key : '');
if (key && !key.startsWith('sb_publishable_')) {
  let role;
  try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role; } catch {}
  if (role !== 'anon') throw new Error('VITE_SUPABASE_ANON_KEY deve conter apenas uma chave publicável ou anon.');
}
const dist = new URL('./public/', import.meta.url);
const operational = new URL('operacional/', dist);
mkdirSync(operational, { recursive: true });
for (const filename of ['index.html', 'app.js', 'data.js']) {
  copyFileSync(new URL('./operacional/' + filename, import.meta.url), new URL(filename, operational));
}
copyFileSync(new URL('index.html', operational), new URL('index.html', dist));
const sdk = new URL('./node_modules/@supabase/supabase-js/', import.meta.url);
copyFileSync(new URL('dist/umd/supabase.js', sdk), new URL('supabase.js', operational));
copyFileSync(new URL('LICENSE', sdk), new URL('supabase-license.txt', operational));
writeFileSync(new URL('config.js', operational), 'export default ' + JSON.stringify({ url, key }) + ';\n');
