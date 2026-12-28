#!/usr/bin/env node
// scripts/check-security.mjs — two gates of build:next; exit 1 names what is wrong.
// 1. The headers of the static files (netlify.toml, for = "/*") are the ones the pages carry
//    (scripts/data/security-headers.json, sent by next.config.ts).
// 2. No private key stands in a text the site serves (content/, public/). One did until 28 Dec 2026.
//    A key inside a picture is not found here: look at a screenshot before it is published.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const { headers, csp } = JSON.parse(read('./data/security-headers.json'));
const want = {
  ...headers,
  'Content-Security-Policy': Object.entries(csp).map(([name, values]) => [name, ...values].join(' ')).join('; '),
};

const block = read('../netlify.toml').split('[[headers]]').find((b) => /^\s*for = "\/\*"/m.test(b)) ?? '';
const have = Object.fromEntries([...block.matchAll(/^\s*([A-Za-z-]+) = "(.*)"\s*$/gm)].filter((m) => m[1] !== 'for').map((m) => [m[1], m[2]]));

const wrong = [...new Set([...Object.keys(want), ...Object.keys(have)])].filter((name) => want[name] !== have[name]);
for (const name of wrong) console.error(`${name}\n  security-headers.json: ${want[name] ?? '(absent)'}\n  netlify.toml:          ${have[name] ?? '(absent)'}`);
if (wrong.length) { console.error('✗ security headers: netlify.toml and scripts/data/security-headers.json differ'); process.exit(1); }
console.log(`✓ security headers: ${Object.keys(want).length} the same on pages and static files`);

const root = fileURLToPath(new URL('..', import.meta.url));
const TEXT = /\.(json|md|txt|html?|xml|js|mjs|ts|css|csv|sh|pem|sig|ya?ml|svg)$/i;
const KEY = /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----(?:\\n|\\r|\s)*[A-Za-z0-9+/=]{40}/;
let texts = 0;
const shown = ['content', 'public'].flatMap((dir) => readdirSync(join(root, dir), { recursive: true }).filter((f) => TEXT.test(f)).map((f) => join(dir, f))).filter((f) => {
  try { texts += 1; return KEY.test(readFileSync(join(root, f), 'utf8')); } catch { return false; } // a folder with such a name
});
if (shown.length) { console.error(`✗ a private key stands in ${shown.length} served file(s):\n  ${shown.join('\n  ')}`); process.exit(1); }
console.log(`✓ no private key in ${texts} served text files`);
