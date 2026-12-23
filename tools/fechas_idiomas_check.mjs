// Las fechas de «Tu cuenta» y del panel en los 8 idiomas (assets/i18n.js,
// `klFechasGlEu`): igual en Chrome (que no trae gallego ni euskera) y en
// Safari (que escribe «2026(e)ko otsailaren 21(a)»). Y que los diccionarios no
// peguen una terminación a una fecha («21a(e)an») ni «de» a un mes que empieza
// por vocal en catalán y francés («de abril»). Sin servidor ni red, unos 3 s.
//
//   PW=<ruta a playwright> node tools/fechas_idiomas_check.mjs
import { readFileSync } from 'node:fs';
import { playwright } from './_supabase_simulado.mjs';

const pw = playwright();
let fallos = 0;
const igual = (a, b, m) => { if (a !== b) { fallos += 1; console.log(`FALLO: ${m}: «${a}», y es «${b}»`); } else console.log('ok:', m, a); };
const L = { es: 'es-ES', en: 'en-GB', ca: 'ca-ES', gl: 'gl-ES', eu: 'eu-ES', fr: 'fr-FR', de: 'de-DE', it: 'it-IT' };
const dm = { day: 'numeric', month: 'long' };
const dmy = { ...dm, year: 'numeric' };
const corta = { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' };
// [idioma, opciones, fecha UTC, lo que tiene que salir]
const CASOS = [
  ['eu', dm, '2026-02-21T20:30Z', 'otsailaren 21a'],
  ['eu', dm, '2026-10-01T09:05Z', 'urriaren 1a'],
  ['eu', dmy, '2026-02-21T20:30Z', '2026ko otsailaren 21a'],
  ['eu', dmy, '2025-12-31T09:05Z', '2025eko abenduaren 31a'],
  ['eu', dmy, '1990-04-08T09:05Z', '1990eko apirilaren 8a'],
  ['eu', dmy, '1991-04-08T09:05Z', '1991ko apirilaren 8a'],
  ['eu', dmy, '2000-04-08T09:05Z', '2000ko apirilaren 8a'],
  ['eu', { weekday: 'long', ...dm }, '2026-02-21T20:30Z', 'otsailaren 21a, larunbata'],
  ['eu', corta, '2026-02-21T20:30Z', 'ots. 21a, lr., 20:30'],
  ['eu', { day: 'numeric', month: 'short' }, '2026-08-05T20:30Z', 'abu. 5a'],
  ['eu', { month: 'long', year: 'numeric' }, '2026-02-21T20:30Z', '2026ko otsaila'],
  ['eu', { month: 'long' }, '2026-02-21T20:30Z', 'otsaila'],
  ['eu', { weekday: 'long' }, '2026-02-21T20:30Z', 'larunbata'],
  ['eu', { hour: '2-digit', minute: '2-digit' }, '2026-02-21T20:30Z', '20:30'],
  ['eu', {}, '2026-02-21T20:30Z', '2026/2/21'],
  ['gl', dm, '2026-04-01T09:05Z', '1 de abril'],
  ['gl', dmy, '2026-10-11T09:05Z', '11 de outubro de 2026'],
  ['ca', dm, '2026-04-01T09:05Z', '1 d’abril'],
  ['ca', dm, '2026-08-05T09:05Z', '5 d’agost'],
  ['ca', dm, '2026-10-11T09:05Z', '11 d’octubre'],
  ['ca', dm, '2026-02-21T09:05Z', '21 de febrer'],
  ['es', dmy, '2026-02-21T09:05Z', '21 de febrero de 2026'],
  ['en', dmy, '2026-02-21T09:05Z', '21 February 2026'],
  ['fr', dmy, '2026-08-05T09:05Z', '5 août 2026'],
  ['de', dmy, '2026-02-21T09:05Z', '21. Februar 2026'],
  ['it', dmy, '2026-02-21T09:05Z', '21 febbraio 2026'],
];

const codigo = readFileSync(new URL('../assets/i18n.js', import.meta.url), 'utf8');
for (const tipo of ['chromium', 'webkit']) {
  let nav;
  try { nav = await pw[tipo].launch(); } catch { console.log(`(sin ${tipo}: me lo salto)`); continue; }
  const p = await nav.newPage();
  await p.addScriptTag({ content: codigo });
  const sale = await p.evaluate((casos) => casos.map(([loc, o, d]) => [
    new Intl.DateTimeFormat(loc, { ...o, timeZone: 'UTC' }).format(new Date(d)),
    new Date(d).toLocaleDateString(loc, { ...o, timeZone: 'UTC' }),
    new Intl.DateTimeFormat(loc, { ...o, timeZone: 'UTC' }).formatToParts(new Date(d)).map((x) => x.value).join(''),
  ]), CASOS.map(([l, o, d]) => [L[l], o, d]));
  CASOS.forEach(([l, o, , b], i) => {
    const m = `${tipo} ${l} ${Object.keys(o).join('+')}`;
    igual(sale[i][0], b, m);
    if (!o.hour) igual(sale[i][1], b, `${m} (toLocaleDateString)`);
    igual(sale[i][2], b, `${m} (formatToParts)`);
  });
  await nav.close();
}

for (const area of ['assets/cuenta', 'panel']) {
  const dic = (l) => readFileSync(new URL(`../${area}/i18n/${l}.js`, import.meta.url), 'utf8').split('\n');
  const eu = dic('eu').filter((x) => /\{(fecha|date|desde|dia|cuando|when)\}\(e\)/.test(x));
  igual(eu.join('\n'), '', `${area} eu: ninguna terminación pegada a una fecha`);
  for (const l of ['ca', 'fr']) igual(dic(l).filter((x) => /": ".*\bde \{mes\}/.test(x)).join('\n'), '', `${area} ${l}: ningún «de {mes}»`);
}
console.log(fallos ? `${fallos} fallos` : 'Todo bien.');
process.exit(fallos ? 1 : 0);
