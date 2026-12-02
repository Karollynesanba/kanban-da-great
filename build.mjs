import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const source = new URL('./index.html', import.meta.url);
const html = readFileSync(source, 'utf8');
const worker = readFileSync(new URL('./worker.mjs', import.meta.url), 'utf8');
const target = new URL('./dist/server/', import.meta.url);
mkdirSync(target, { recursive: true });
writeFileSync(new URL('index.js', target), worker.replace('/* @HTML@ */ null', () => JSON.stringify(html)));

const publicDir = new URL('./public/', import.meta.url);
mkdirSync(publicDir, { recursive: true });
copyFileSync(source, new URL('index.html', publicDir));
