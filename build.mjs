import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const worker = readFileSync(new URL('./worker.mjs', import.meta.url), 'utf8');
const target = new URL('./dist/server/', import.meta.url);
mkdirSync(target, { recursive: true });
writeFileSync(new URL('index.js', target), worker.replace('/* @HTML@ */ null', () => JSON.stringify(html)));
