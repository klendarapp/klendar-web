// La etiqueta de un descuento, igual en la web y en la app, en los ocho
// idiomas (Iván, 24-12). Manda la app (`Formatters.discountPercent`): «−20 %»
// con el menos de verdad (U+2212) y el espacio que no parte la línea (U+00A0);
// en inglés e italiano, «−20%»; con decimales, los del idioma («−12,5 %»).
//
//   node tools/descuento_check.mjs
//
// Cada sitio que la escribe (la tarjeta, la lista de la portada, «Van mis
// amigos», «Tu cuenta», el panel, la tele, el cartel y el panel de admin) se
// saca del código y se prueba tal cual; y ninguno la monta a mano.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const trae = (f) => import(pathToFileURL(join(RAIZ, f)).href);
await trae('functions/_lib/traduce.js');
const KT = (await trae('assets/tarjeta.js')).default;
const LOC = { es: 'es-ES', en: 'en-GB', ca: 'ca-ES', gl: 'gl-ES', eu: 'eu-ES', fr: 'fr-FR', de: 'de-DE', it: 'it-IT' };
let bien = 0;
const mal = [];
const ok = (c, que, dio = '') => { if (c) bien++; else mal.push(`${que}${dio ? `: «${dio}»` : ''}`); };
const espera = (l, v) => {
  const n = l === 'en' ? String(v) : String(v).replace('.', ',');
  return `−${n}${l === 'en' || l === 'it' ? '' : '\u00a0'}%`;
};

// ── La tarjeta (la web pública, el panel y el cartel) ─────────────────────
for (const l of Object.keys(LOC)) {
  for (const v of [5, 20, 12.5, 100]) {
    const t = KT.benefit({ type: 'percent', value: v }, 1200, 'EUR', l);
    ok(t === espera(l, v), `tarjeta, ${l}, ${v}`, t);
  }
  ok(KT.benefit({ type: 'percent', value: '20' }, null, 'EUR', l) === espera(l, 20), `tarjeta, ${l}, con el número como texto`);
}
ok(KT.descuento('20 a 30', 'es') === '−20 a 30 %', 'lo que no es un número, tal cual');

// ── Los demás, con su propia expresión ────────────────────────────────────
const SITIOS = [
  ['assets/live.js', 'v'], ['assets/amigos.js', 'd.value'], ['assets/cuenta/app.js', 'v'],
  ['panel/panel.js', 'n'], ['tv/tv.js', 'd.value'], ['admin/admin.js', 'd.value'],
];
for (const [f, dato] of SITIOS) {
  const s = readFileSync(join(RAIZ, f), 'utf8');
  const e = /\(Number\((?:v|n|d\.value)\) \/ 100\)\.toLocaleString\([^{]*\{ style: 'percent'[^}]*\}\)(?:\.replace\([^\n]*?'\))?/.exec(s)?.[0];
  ok(Boolean(e) && e.includes(`Number(${dato})`), `${f}: escribe el tanto por ciento como la app`);
  if (!e) continue;
  for (const l of f.startsWith('admin') ? ['es', 'en'] : Object.keys(LOC)) {
    for (const v of [20, 12.5]) {
      // eslint-disable-next-line no-new-func
      const t = `−${new Function('v', 'n', 'd', 'loc', 'dec', 'LOC', `return ${e.replace('LOC()', 'LOC')};`)(v, v, { value: v }, LOC[l], 2, LOC[l])}`;
      ok(t === espera(l, v), `${f}, ${l}, ${v}`, t);
    }
  }
}

// ── Nadie la monta a mano ─────────────────────────────────────────────────
const ficheros = [];
const lista = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (!/^(i18n|web-i18n|vendor|node_modules)$/.test(f)) lista(p); } else if (/\.js$/.test(f)) ficheros.push(p); } };
for (const d of ['functions', 'assets', 'panel', 'tv', 'admin']) lista(join(RAIZ, d));
for (const f of ficheros) {
  if (/tarjeta\.js$/.test(f)) continue;
  readFileSync(f, 'utf8').split('\n').forEach((x, i) => {
    if (/[−-]\$\{[^}]*\}[ \u00a0]?%|'[−-]' ?\+ ?[\w.]+ ?\+ ?'[ \u00a0]?%/.test(x)) mal.push(`${relative(RAIZ, f)}:${i + 1}: un descuento a mano: ${x.trim().slice(0, 120)}`);
  });
}

for (const m of mal) console.log(`MAL ${m}`);
console.log(mal.length ? `descuento_check: ${mal.length} mal, ${bien} bien` : `descuento_check: todo bien (${bien})`);
process.exit(mal.length ? 1 : 0);
