// Las fechas, los números y el dinero en los 8 idiomas, en toda la web (assets/fechas.js: el gallego y
// el euskera, en un solo sitio): iguales en Chrome (que no trae ninguno de
// los dos), en Safari (que en euskera escribe «2026(e)ko otsailaren 21(a)») y
// en el servidor, lo mire quien lo mire (navegador en inglés, en Canarias).
//
//  1. Las formas, una a una, en los tres (CASOS y NUMEROS): con y sin
//     decimales, 0 €, miles, negativos, otra moneda, kilómetros, notas, %.
//  2. Que todas las páginas lo lleven: «Tu cuenta», el panel, la tele y el
//     diccionario de gl y eu (`python tools/web8_dic.py --web`).
//  3. Los diccionarios: ninguna terminación pegada a una fecha («21a(e)an»)
//     ni «de» a un mes que empieza por vocal en catalán y francés.
//  4. Las páginas públicas en los 8 idiomas, con datos de mentira: ninguna
//     fecha en otro idioma, las mismas en Chrome y en Safari, y las que pinta
//     el servidor siguen igual cuando el navegador acaba (nada parpadea). Lo
//     mismo con los precios, los kilómetros y las notas (`malNumero`).
//     También la lista de un RRPP (abierta, cerrada, en pausa, caducada,
//     dado de baja, que no existe, y la que abre el navegador) y la fuente de
//     un evento importado: ninguna frase en español ni en inglés en otro.
//
//   PW=<ruta a playwright> node tools/fechas_idiomas_check.mjs            (1 min)
//   … --formas    solo 1–3 (unos 3 s)      SOLO=eu,gl …    solo esos idiomas
import { readFileSync } from 'node:fs';
import { playwright } from './_supabase_simulado.mjs';
import { DATOS, webConDatos } from './_web_con_datos.mjs';
import '../assets/fechas.js';
import '../assets/zona.js';
import { TODOS, deIngles } from '../functions/_lib/idioma.js';
import { DICCIONARIOS } from '../functions/_lib/traduce.js';
import KA from '../assets/artistas.js';
import KE from '../assets/emisiones.js';
import KEN from '../assets/enlaces.js';
import KSI from '../assets/sitios.js';
import KT from '../assets/tarjeta.js';
import KR from '../assets/rrpp-enlace.js';
import KG from '../assets/textos-grupos.js';
import KS from '../assets/textos-sorteos.js';

const pw = playwright();
let fallos = 0;
let bien = 0;
const igual = (a, b, m) => { if (a !== b) { fallos += 1; console.log(`FALLO: ${m}: «${a}», y es «${b}»`); } else bien += 1; };
const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const L = { es: 'es-ES', en: 'en-GB', ca: 'ca-ES', gl: 'gl-ES', eu: 'eu-ES', fr: 'fr-FR', de: 'de-DE', it: 'it-IT' };

// ── 1. Las formas ─────────────────────────────────────────────────────────
const dm = { day: 'numeric', month: 'long' };
const dmc = { day: 'numeric', month: 'short' };
const dmy = { ...dm, year: 'numeric' };
const hm = { hour: '2-digit', minute: '2-digit' };
const corta = { weekday: 'short', ...dmc, ...hm };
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
  ['eu', { weekday: 'long', ...dm, ...hm }, '2026-02-21T20:30Z', 'otsailaren 21a, larunbata, 20:30'],
  ['eu', corta, '2026-02-21T20:30Z', 'ots. 21a, lr., 20:30'],
  ['eu', { weekday: 'short', ...dmc }, '2026-12-23T20:30Z', 'abe. 23a, az.'],
  ['eu', dmc, '2026-08-05T20:30Z', 'abu. 5a'],
  ['eu', { ...dmc, year: 'numeric' }, '2026-12-23T20:30Z', '2026ko abe. 23a'],
  ['eu', { month: 'long', year: 'numeric' }, '2026-02-21T20:30Z', '2026ko otsaila'],
  ['eu', { month: 'long' }, '2026-02-21T20:30Z', 'otsaila'],
  ['eu', { weekday: 'long' }, '2026-02-21T20:30Z', 'larunbata'],
  ['eu', { weekday: 'short' }, '2026-02-21T20:30Z', 'lr.'],
  ['eu', { weekday: 'short', day: 'numeric' }, '2026-02-21T20:30Z', 'lr. 21'],
  ['eu', { year: 'numeric' }, '2026-02-21T20:30Z', '2026'],
  ['eu', hm, '2026-02-21T20:30Z', '20:30'],
  ['eu', {}, '2026-02-21T20:30Z', '2026/2/21'],
  ['gl', dm, '2026-04-01T09:05Z', '1 de abril'],
  ['gl', dmy, '2026-10-11T09:05Z', '11 de outubro de 2026'],
  ['gl', { weekday: 'long', ...dm }, '2026-12-23T09:05Z', 'mércores, 23 de decembro'],
  ['gl', { weekday: 'long', ...dm, ...hm }, '2026-12-23T09:05Z', 'mércores, 23 de decembro, 09:05'],
  ['gl', corta, '2026-12-23T09:05Z', 'mér., 23 de dec., 09:05'],
  ['gl', dmc, '2027-01-03T09:05Z', '3 de xan.'],
  ['gl', { ...dmc, year: 'numeric' }, '2027-01-03T09:05Z', '3 de xan. de 2027'],
  ['gl', { month: 'long', year: 'numeric' }, '2026-06-03T09:05Z', 'xuño de 2026'],
  ['gl', { month: 'long' }, '2026-06-03T09:05Z', 'xuño'],
  ['gl', { weekday: 'long' }, '2026-12-24T09:05Z', 'xoves'],
  ['gl', { weekday: 'short', day: 'numeric' }, '2026-12-25T09:05Z', 'ven. 25'],
  ['gl', hm, '2026-12-25T09:05Z', '09:05'],
  ['gl', {}, '2026-12-25T09:05Z', '25/12/2026'],
  ['ca', dm, '2026-04-01T09:05Z', '1 d’abril'],
  ['ca', dm, '2026-08-05T09:05Z', '5 d’agost'],
  ['ca', dm, '2026-10-11T09:05Z', '11 d’octubre'],
  ['ca', dm, '2026-02-21T09:05Z', '21 de febrer'],
  ['es', dmy, '2026-02-21T09:05Z', '21 de febrero de 2026'],
  ['es', { weekday: 'short', ...dmc }, '2026-12-23T09:05Z', 'mié, 23 dic'],
  ['en', dmy, '2026-02-21T09:05Z', '21 February 2026'],
  ['fr', dmy, '2026-08-05T09:05Z', '5 août 2026'],
  ['fr', { weekday: 'short', ...dmc }, '2026-12-23T09:05Z', 'mer. 23 déc.'],
  ['de', dmy, '2026-02-21T09:05Z', '21. Februar 2026'],
  ['de', { weekday: 'short', ...dmc }, '2026-12-23T09:05Z', 'Mi., 23. Dez.'],
  ['it', dmy, '2026-02-21T09:05Z', '21 febbraio 2026'],
  ['it', { weekday: 'short', ...dmc }, '2026-12-23T09:05Z', 'mer 23 dic'],
];
const escribe = (casos) => casos.map(([loc, o, d]) => {
  const f = new Intl.DateTimeFormat(loc, { ...o, timeZone: 'UTC' });
  return [f.format(new Date(d)), new Date(d).toLocaleDateString(loc, { ...o, timeZone: 'UTC' }), f.formatToParts(new Date(d)).map((x) => x.value).join('')];
});
const casosLoc = CASOS.map(([l, o, d]) => [L[l], o, d]);
const mira = (sale, donde) => CASOS.forEach(([l, o, , b], i) => {
  const m = `${donde} ${l} ${Object.keys(o).join('+')}`;
  igual(sale[i][0], b, m);
  if (!o.hour) igual(sale[i][1], b, `${m} (toLocaleDateString)`);
  igual(sale[i][2], b, `${m} (formatToParts)`);
});
mira(escribe(casosLoc), 'servidor');
const navegadores = {};
for (const tipo of ['chromium', 'webkit']) {
  try { navegadores[tipo] = await pw[tipo].launch(); } catch { console.log(`(sin ${tipo}: me lo salto)`); continue; }
  // Un navegador en inglés: lo que no traiga no puede salir en su idioma.
  const p = await (await navegadores[tipo].newContext({ locale: 'en-US' })).newPage();
  await p.addScriptTag({ content: lee('assets/fechas.js') });
  mira(await p.evaluate(`(${escribe})(${JSON.stringify(casosLoc)})`), tipo);
  await p.close();
}
// Los números, igual: «~» es un espacio que no se parte y «^», el fino del francés.
const EUR = { style: 'currency', currency: 'EUR' };
const DEC1 = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
const PRECIOS = [[0, EUR], [12.5, EUR], [1234.5, EUR], [12345.5, EUR], [1234567, EUR], [12, { ...EUR, minimumFractionDigits: 0 }], [1.2, {}], [4, DEC1], [1234, {}], [12345.67, { maximumFractionDigits: 1 }], [0.3, { style: 'percent' }]];
const LATINO = ['0,00~€', '12,50~€', '1.234,50~€', '12.345,50~€', '1.234.567,00~€', '12~€', '1,2', '4,0', '1.234', '12.345,7', '30~%'];
// En español e italiano, cuatro cifras van juntas.
const JUNTAS = ['0,00~€', '12,50~€', '1234,50~€', '12.345,50~€', '1.234.567,00~€', '12~€', '1,2', '4,0', '1234', '12.345,7', '30~%'];
const NUMEROS = {
  es: JUNTAS, ca: LATINO, gl: LATINO, eu: LATINO, de: LATINO, it: [...JUNTAS.slice(0, 10), '30%'],
  en: ['€0.00', '€12.50', '€1,234.50', '€12,345.50', '€1,234,567.00', '€12', '1.2', '4.0', '1,234', '12,345.7', '30%'],
  fr: ['0,00~€', '12,50~€', '1^234,50~€', '12^345,50~€', '1^234^567,00~€', '12~€', '1,2', '4,0', '1^234', '12^345,7', '30~%'],
};
const cuenta = (precios, locs) => locs.map((loc) => precios.map(([n, o]) => [n.toLocaleString(loc, o), new Intl.NumberFormat(loc, o).format(n), new Intl.NumberFormat(loc, o).formatToParts(n).map((x) => x.value).join('')]));
const listas = (locs) => locs.map((l) => ['conjunction', 'disjunction'].map((type) => new Intl.ListFormat(l, { type }).format(['a', 'b', 'c'])).join(' · '));
const miraNumeros = (sale, donde) => Object.keys(L).forEach((l, i) => PRECIOS.forEach(([n, o], j) => sale[i][j].forEach((x, k) => {
  igual(x.replace(/\u00a0/g, '~').replace(/\u202f/g, '^'), NUMEROS[l][j], `${donde} ${l} ${n} ${JSON.stringify(o)} (${['toLocaleString', 'NumberFormat', 'formatToParts'][k]})`);
})));
miraNumeros(cuenta(PRECIOS, Object.values(L)), 'servidor');
for (const [tipo, nav] of Object.entries(navegadores)) for (const locale of ['en-US', 'es-ES', 'de-DE']) {
  const p = await (await nav.newContext({ locale })).newPage();
  await p.addScriptTag({ content: lee('assets/fechas.js') });
  miraNumeros(await p.evaluate(`(${cuenta})(${JSON.stringify(PRECIOS)}, ${JSON.stringify(Object.values(L))})`), `${tipo} (${locale})`);
  igual((await p.evaluate(`(${listas})(['gl-ES', 'eu-ES'])`)).join(' | '), 'a, b e c · a, b ou c | a, b eta c · a, b edo c', `${tipo} (${locale}): las listas en gallego y euskera`);
  await p.close();
}
// Nadie pone la coma a mano: una página nueva saldría con el punto del inglés
// (o al revés). Solo los campos del panel, que solo distinguen el inglés.
for (const f of ['functions/_lib/sitios.js', 'functions/_lib/partidos.js', 'functions/_lib/views.js', 'functions/_lib/historia.js', 'assets/sitios.js', 'assets/tarjeta.js', 'assets/visita.js', 'assets/enlaces.js', 'assets/textos-grupos.js', 'assets/live.js', 'assets/amigos.js']) {
  igual((lee(f).match(/replace\('\.', ','\)/) || [''])[0], '', `${f}: los números, con Intl y el idioma de la página`);
}
const F = globalThis.KlendarFechas;
igual(F.conAnio('abe. 28a', '2026', 'eu'), '2026ko abe. 28a', 'un rango que cruza de año, en euskera');
igual(F.conAnio('28 dic', '2026', 'es'), '28 dic 2026', 'un rango que cruza de año, en español');
igual(F.mismoMes('abenduaren 27a', 'abenduaren 29a', 'eu').join(' – '), 'abenduaren 27a – 29a', 'un rango del mismo mes, en euskera');
igual(F.mismoMes('27 de decembro', '29 de decembro', 'gl').join(' ao '), '27 ao 29 de decembro', 'un rango del mismo mes, en gallego');

// ── 2. Que esté en todas las páginas ──────────────────────────────────────
for (const l of ['gl', 'eu']) igual(lee(`assets/web-i18n/${l}.js`).includes(lee('assets/fechas.js')), true, `assets/web-i18n/${l}.js lleva assets/fechas.js (python tools/web8_dic.py --web)`);
for (const [f, antes] of [['cuenta.html', '/assets/i18n.js'], ['panel.html', '/assets/i18n.js'], ['tv.html', '/tv/tv.js']]) {
  const t = lee(f);
  const i = t.indexOf('src="/assets/fechas.js');
  igual(i > 0 && i < t.indexOf(`src="${antes}`), true, `${f} carga /assets/fechas.js antes que ${antes}`);
}

// ── 3. Los diccionarios ───────────────────────────────────────────────────
for (const area of ['assets/cuenta', 'panel']) {
  const dic = (l) => lee(`${area}/i18n/${l}.js`).split('\n');
  const eu = dic('eu').filter((x) => /\{(fecha|date|desde|dia|cuando|when)\}\(e\)/.test(x));
  igual(eu.join('\n'), '', `${area} eu: ninguna terminación pegada a una fecha`);
  for (const l of ['ca', 'fr']) igual(dic(l).filter((x) => /": ".*\bde \{mes\}/.test(x)).join('\n'), '', `${area} ${l}: ningún «de {mes}»`);
}

// Los huecos de una traducción, los de su frase: ni de más («{{0}}») ni otro.
for (const [l, d] of Object.entries(DICCIONARIOS)) for (const [k, v] of Object.entries(d)) {
  const de = new Set(k.match(/\{\w+\}/g));
  igual(/\{\{|\}\}/.test(v) || (v.match(/\{\w+\}/g) || []).some((x) => !de.has(x)) ? v : 'ok', 'ok', `${l}: los huecos de «${k}»`);
}
// La lista de un RRPP, entera en cada idioma (también lo que casi nunca se ve).
for (const l of Object.keys(DICCIONARIOS)) for (const [k, v] of Object.entries(KR.textos('es'))) {
  const clave = typeof v === 'function' ? v('{0}', '{1}') : v;
  igual(DICCIONARIOS[l][clave] === undefined ? 'sin traducir' : 'ok', 'ok', `/rp/ ${l}: ${k} («${clave}»)`);
}
const enRp = (l) => [KR.lineas({ quota_left: 1, code_until: '01:00' }, 'Marta', l), KR.lineas({ quota_left: 0, code_hours: 1 }, 'Marta', l), KR.lineas({ quota_left: 4, code_until: '22:30:00' }, 'Marta', l), KR.lineas({ code_hours: 3 }, 'Marta', l)].flat().join(' ¦ ');
igual(enRp('es'), 'Queda 1 plaza en la lista de Marta ¦ El código vale hasta la 1:00 ¦ Ya no quedan plazas en la lista de Marta ¦ El código vale 1 hora desde que lo consigues ¦ Quedan 4 plazas en la lista de Marta ¦ El código vale hasta las 22:30 ¦ El código vale 3 horas desde que lo consigues', '/rp/ es: plazas y horas');
igual(enRp('en'), "1 place left on Marta's list ¦ The code is valid until 01:00 ¦ There are no places left on Marta's list ¦ The code is valid for 1 hour after you get it ¦ 4 places left on Marta's list ¦ The code is valid until 22:30 ¦ The code is valid for 3 hours after you get it", '/rp/ en: plazas y horas');
igual(enRp('it'), 'Resta 1 posto nella lista di Marta ¦ Il codice vale fino all’1:00 ¦ Non ci sono più posti nella lista di Marta ¦ Il codice vale 1 ora da quando lo ottieni ¦ Restano 4 posti nella lista di Marta ¦ Il codice vale fino alle 22:30 ¦ Il codice vale 3 ore da quando lo ottieni', '/rp/ it: plazas y horas');
igual(enRp('eu'), 'Plaza 1 geratzen da Marta RRPParen zerrendan ¦ Kodeak 1:00 arte balio du ¦ Jada ez dago plazarik Marta RRPParen zerrendan ¦ Kodeak ordubete balio du, lortzen duzunetik ¦ 4 plaza geratzen dira Marta RRPParen zerrendan ¦ Kodeak 22:30 arte balio du ¦ Kodeak 3 orduz balio du, lortzen duzunetik', '/rp/ eu: plazas y horas');

// ── 4. Las páginas públicas ───────────────────────────────────────────────
// Las palabras de fecha de cada idioma que no lo son (o no igual) en otro.
const MESES = {
  es: 'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|ene|abr|ago|sept|dic|lunes|martes|miércoles|jueves|viernes|sábado|domingo|mié|jue|vie|sáb|dom|lun|mar',
  en: 'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Apr|Aug|Oct|Dec|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tue|Wed|Thu|Fri|Sat|Sun',
  gl: 'xaneiro|febreiro|marzo|abril|maio|xuño|xullo|agosto|setembro|outubro|novembro|decembro|xan|abr|ago|set|out|dec|luns|martes|mércores|xoves|venres|sábado|domingo|mér|xov|ven|sáb|dom|mar',
  eu: 'urtarril\\p{L}*|otsail\\p{L}*|martxo\\p{L}*|apiril\\p{L}*|maiatz\\p{L}*|ekain\\p{L}*|uztail\\p{L}*|abuztu\\p{L}*|irail\\p{L}*|urri\\p{L}*|azaro\\p{L}*|abendu\\p{L}*|urt|ots|api|eka|uzt|abu|ira|urr|aza|abe|igandea|astelehena|asteartea|asteazkena|osteguna|ostirala|larunbata|ig|al|ar|az|og|or|lr',
  ca: 'gener|febrer|març|abril|maig|juny|juliol|agost|setembre|octubre|novembre|desembre|des|gen|dilluns|dimarts|dimecres|dijous|divendres|dissabte|diumenge|dl|dt|dc|dj|dv|ds|dg',
  fr: 'janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|janv|déc|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|lun|mar|mer|jeu|ven|sam|dim',
  de: 'Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Jan|Dez|Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag|Mo|Di|Mi|Do|Fr|Sa|So',
  it: 'gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|gen|dic|lunedì|martedì|mercoledì|giovedì|venerdì|sabato|domenica|lun|mar|mer|gio|ven|sab|dom',
};
const palabras = Object.fromEntries(TODOS.map((l) => [l, new Set(MESES[l].split('|').filter((x) => !x.includes('\\')).map((x) => x.toLowerCase()))]));
const suya = Object.fromEntries(TODOS.map((l) => [l, new RegExp(`^(?:${MESES[l]})$`, 'iu')]));
const TODAS = new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...new Set(TODOS.flatMap((l) => MESES[l].split('|')))].sort((a, b) => b.length - a.length).join('|')})(?![\\p{L}])`, 'giu');
/** Las líneas con una fecha o una hora («abe. 23a, az. · 10:00»): un día o un
 * mes pegado a un número, o una hora. */
const conFecha = (t) => (/\d{1,2}[:.]\d{2}/.test(t) || (/\d/.test(t) && new RegExp(TODAS.source, 'iu').test(t)));
/** Lo que no es de este idioma en una línea con fecha, si la palabra va junto a
 * un número. Las que también son palabras de otro idioma («al 29», «18 or
 * over», «Sold out»), solo con su punto. */
const ajenas = (t, l) => {
  const malas = [];
  for (const m of t.matchAll(TODAS)) {
    const cerca = t.slice(Math.max(0, m.index - 8), m.index + m[0].length + 8);
    const dudosa = (m[0].length <= 2 || /^(out|des)$/i.test(m[0])) && t[m.index + m[0].length] !== '.';
    if (!dudosa && /\d/.test(cerca) && !suya[l].test(m[0]) && !palabras[l].has(m[0].toLowerCase())) malas.push(m[0]);
  }
  return malas;
};

/** Los precios, kilómetros y porcentajes de una línea que no van como en su
 * idioma: «€12.50» o «1.2 km» fuera del inglés, y «12,50 €» o «1,2 km» en él. */
const malNumero = (t, l) => (l === 'en' ? t.match(/\d[\d.]*,\d{1,2}(?!\d)\s?(?:€|km|%)|\d\s?€(?!\d)/g) : t.match(/(?<![\d€]\s?)€\s?\d|\d\.\d{1,2}(?!\d)\s?(?:€|km|%)/g)) || [];
const conNumero = (t) => /€|\d\s?(?:km|%)|\d[.,]\d(?!\d)/.test(t);

if (!process.argv.includes('--formas') && navegadores.chromium) {
  const AHORA = new Date();
  const H = (h) => new Date(AHORA.getTime() + h * 36e5).toISOString();
  const D = (o) => new Date(Date.UTC(AHORA.getUTCFullYear(), AHORA.getUTCMonth(), AHORA.getUTCDate() + o)).toISOString().slice(0, 10);
  const monologos = DATOS.PLANES.find((x) => x.title === 'Monólogos');
  const FIN_ANIO = Date.UTC(AHORA.getUTCFullYear(), 11, 30, 20);
  // Un evento que cruza de año, uno en Canarias, uno con las reservas por abrir.
  const cruza = { ...monologos, id: 'a9000000-0000-4000-8000-000000000901', title: 'Feria que cruza', event_at: new Date(FIN_ANIO).toISOString(), starts_at: new Date(FIN_ANIO).toISOString(), event_end_at: new Date(FIN_ANIO + 4 * 864e5).toISOString() };
  const canarias = { ...monologos, id: 'a9000000-0000-4000-8000-000000000902', title: 'Folías', time_zone: 'Atlantic/Canary', lat: 28.1, lng: -15.4, event_at: H(80), starts_at: H(80), reservations_enabled: true };
  // Los enlaces de un RRPP: el código dice cómo está.
  const NEG_RP = DATOS.NEGOCIOS[7];
  const persona = { name: 'Marta', avatar: null };
  const local = { id: NEG_RP.id, name: NEG_RP.name, slug: NEG_RP.slug, city: NEG_RP.city };
  const abierta = (code) => ({ ok: true, code, promoter: persona, business: local, session_ends_at: H(5), self: false, team: false, offers: [
    { ...DATOS.PLANES.find((x) => x.title === 'Noche de salsa'), id: 'a9000000-0000-4000-8000-000000000911', audience: 'promoters', price_cents: 123450, quota_left: 1, code_until: '01:00' },
    { ...DATOS.PLANES.find((x) => x.title === 'Espetos 2x1'), id: 'a9000000-0000-4000-8000-000000000912', audience: 'promoters', quota_left: 0, code_hours: 1 },
  ] });
  const cerrada = (h) => ({ ok: false, error: 'link_closed', opens_at: H(h), promoter: persona, business: local });
  const RP = {
    rrppabierta: abierta, rrppvacia: (c) => ({ ...abierta(c), promoter: { name: '' }, offers: [] }),
    rrppcerrada: () => cerrada(60), rrpplejos: () => cerrada(24 * 20), rrppsinhora: () => ({ ...cerrada(1), opens_at: null }),
    rrpppausa: () => ({ ok: false, error: 'link_paused', business: local }), rrppcaducada: () => ({ ok: false, error: 'link_expired', business: local }),
    rrppdebaja: () => ({ ok: false, error: 'link_inactive', business: null }),
  };
  const datos = {
    ...DATOS,
    PLANES: [...DATOS.PLANES.map((x) => (x.id === monologos.id ? { ...x, price_cents: 123450 } : x.title === 'Cata de vinos' ? { ...x, price_cents: 0 } : x)), cruza, canarias],
    NEGOCIOS: DATOS.NEGOCIOS.map((b, i) => ({
      ...b,
      // El local de la lista del RRPP, en Canarias.
      ...(b.id === NEG_RP.id ? { time_zone: 'Atlantic/Canary' } : {}),
      daily_menu: i % 2 ? { price_cents: 1250 } : null,
      hours: i % 2 ? { open: false, opens_at: H(i % 4 === 1 ? 60 : 24) } : { open: true, closes_at: H(3), kitchen: { open: true, until: H(2) } },
      holiday: { day: D(2), state: ['open', 'closed', 'unknown'][i % 3], hours: [['10:00', '14:00']] },
    })),
  };
  const web = await webConDatos({
    puerto: 8973,
    datos,
    rpc: {
      business_closures: () => [{ starts_on: D(3), ends_on: D(5) }],
      business_ficha_info: () => ({ holiday: { day: D(2), state: 'open', hours: [['10:00', '14:00']] } }),
      // «rrpptope…»: al servidor le dice que hay demasiadas visitas y el navegador lo abre él.
      promoter_link_open: ({ p_code: c }, req) => {
        const m = /^rrpptope(.*)$/.exec(c);
        if (m && !/Mozilla/.test(req.headers['user-agent'] || '')) return { ok: false, error: 'rate_limited' };
        const f = RP[m ? `rrpp${m[1]}` : c];
        return f ? f(c) : { ok: false, error: m ? 'rate_limited' : 'link_not_found' };
      },
      reservation_opening_info: () => ({ enabled: true, open: false, opens_at: H(50) }),
      guide_info: () => ({ id: DATOS.PLANES[0].id, slug: 'navidad', title: { es: 'Navidad', en: 'Christmas' }, status: 'soon', starts_on: D(9), ends_on: D(25) }),
    },
  });
  const PAGINAS = {
    portada: '/en', descubre: '/en/discover', explorar: '/en/explore', sitios: '/en/explore?what=places', calendario: '/en/explore?view=calendar',
    agenda: '/en/whats-on/madrid', hoy: '/en/today/madrid', evento: `/en/o/${monologos.id}`, 'cruza de año': `/en/o/${cruza.id}`, Canarias: `/en/o/${canarias.id}`,
    negocio: `/en/b/${DATOS.NEGOCIOS[0].slug}`, historia: `/en/story/o/${monologos.id}`, cartel: `/en/poster/${monologos.id}`, novedades: '/en/whats-new',
    guía: '/en/guide/navidad', recuadro: `/widget/${DATOS.NEGOCIOS[0].id}`,
    'sitios en Málaga': '/en/explore?what=places&city=malaga', fuente: `/en/o/${DATOS.PLANES.find((x) => x.imported).id}`,
    'rp abierta': '/en/rp/rrppabierta', 'rp vacía': '/en/rp/rrppvacia', 'rp cerrada': '/en/rp/rrppcerrada', 'rp lejos': '/en/rp/rrpplejos', 'rp sin hora': '/en/rp/rrppsinhora',
    'rp en pausa': '/en/rp/rrpppausa', 'rp caducada': '/en/rp/rrppcaducada', 'rp de baja': '/en/rp/rrppdebaja', 'rp no existe': '/en/rp/rrppnoexiste',
    'rp en el navegador': '/en/rp/rrpptopeabierta', 'rp cerrada en el navegador': '/en/rp/rrpptopecerrada', 'rp sin abrir': '/en/rp/rrpptopenada',
  };
  // Los módulos que comparten el servidor y el navegador, con los mismos datos.
  const modulos = ({ KA, KE, KG, KS, KT, KSI, KEN }, l, F) => [
    KA.cuando(F.a, 'Europe/Madrid', l), KE.cuandoCorto({ starts_at: F.a }, 'Atlantic/Canary', l), KE.cuandoLargo({ starts_at: F.a }, 'Europe/Madrid', l), KE.etiquetaDia(F.a, 'Europe/Madrid', l),
    KG.dinero(123450, l), KG.dinero(0, l), KG.distancia(1234, l), KG.distancia(12345, l), KS.dinero(5000, l), KS.nf(12345, l), KT.money(123450, 'EUR', l), KT.distancia(1200, l),
    KSI.partes({ daily_menu: { price_cents: 123450 }, plans_today: 1 }, l).extra.texto, KEN.tamano(1468006, l),
    KG.fecha(F.a.slice(0, 10), l), KG.cuando(F.a, l, 'Atlantic/Canary'), KS.cuando(F.a, l, 'Europe/Madrid', true), KS.dia(F.a, l),
  ];
  const FM = { a: H(24 * 9) };
  const JS = ['zona', 'artistas', 'emisiones', 'textos-grupos', 'textos-sorteos', 'tarjeta', 'sitios', 'enlaces'].map((f) => lee(`assets/${f}.js`));
  const frases = {};
  const SOLO = (process.env.SOLO || '').split(',').filter(Boolean);
  // El texto de cada elemento que solo lleva texto y las etiquetas del lector de
  // pantalla, fuera de los formularios de filtros. Sin las ofertas de ahora
  // (`data-fin`): el navegador cambia su franja por la cuenta atrás.
  const lineas = () => [...document.querySelectorAll('main *, [data-largo], .box *')]
    .filter((e) => !e.closest('script,style,noscript,template,select,[role="dialog"],dialog,[data-fin]') && !e.querySelector('[data-fin]'))
    .flatMap((e) => [
      [...e.childNodes].every((n) => n.nodeType === 3 || /^(B|I|SMALL|SPAN|STRONG|TIME|SVG)$/i.test(n.nodeName)) ? e.textContent : '',
      e.getAttribute('aria-label') || '', e.getAttribute('data-largo') || '',
    ]).concat([...document.querySelectorAll('meta[name="description"]')].map((e) => e.content.split(' · ').slice(0, 2).join(' · ')))
    .map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s && s.length < 160);
  for (const l of TODOS.filter((x) => !SOLO.length || SOLO.includes(x))) {
    const salen = {};
    await Promise.all(Object.entries(navegadores).map(async ([tipo, nav]) => {
      // El reloj de quien mira, en Canarias, y el navegador, en inglés.
      const abre = async (js) => {
        const ctx = await nav.newContext({ viewport: { width: 390, height: 1400 }, locale: l === 'es' ? 'es-ES' : 'en-US', timezoneId: 'Atlantic/Canary', javaScriptEnabled: js });
        await web.conDatos(ctx);
        return ctx;
      };
      // De cuatro en cuatro páginas.
      const cola = Object.entries(PAGINAS);
      const una = async ([nombre, en]) => {
        const ruta = nombre === 'recuadro' ? `${en}?lang=${l}` : l === 'en' ? en : l === 'es' ? null : deIngles(en, l);
        const url = web.BASE + (ruta ?? en.replace(/^\/en(?=\/|$)/, '').replace('/discover', '/descubre').replace('/explore?what=places', '/explorar?que=sitios').replace('/explore?view=calendar', '/explorar?vista=calendario')
          .replace('&city=', '&ciudad=').replace('/explore', '/explorar').replace('/whats-on', '/agenda').replace('/today', '/hoy').replace('/story', '/historia').replace('/poster', '/cartel').replace('/whats-new', '/novedades').replace('/guide', '/guia'));
        // Cada una en su contexto: Explorar recuerda cómo se miró la última vez.
        const ctx = await abre(true);
        const sinJs = tipo === 'chromium' ? await abre(false) : null;
        const p = await ctx.newPage();
        const r = await p.goto(url, { waitUntil: 'load' });
        await p.waitForTimeout(nombre === 'portada' || nombre === 'descubre' ? 1200 : 500);
        const todas = await p.evaluate(lineas);
        const t = todas.filter((x) => conFecha(x) || conNumero(x));
        const donde = `${tipo} ${l} ${nombre}`;
        igual(todas.filter((x) => /\{\w+\}/.test(x)).join(' ¦ '), '', `${donde}: ningún hueco sin rellenar`);
        igual(r.status(), nombre === 'rp no existe' ? 404 : 200, `${donde}: abre (${url.replace(web.BASE, '')})`);
        // La lista del RRPP y la fuente, enteras y con el título de la pestaña.
        if (/^(rp |fuente)/.test(nombre)) {
          const partes = nombre === 'fuente' ? await p.evaluate(() => [...document.querySelectorAll('.fuente-evento p')].map((e) => e.innerText.trim()).concat(document.querySelector('.fuente-evento').previousElementSibling.innerText))
            : [await p.title(), await p.evaluate(() => document.querySelector('meta[property="og:title"]').content), await p.evaluate(() => document.querySelector('meta[name="description"]').content), await p.evaluate(() => document.querySelector('main').innerText)];
          frases[`${tipo} ${l}`] ??= {};
          frases[`${tipo} ${l}`][nombre] = partes.join('\n').replace(/[ \u00a0\u202f]+/g, ' ');
          if (process.env.VER) console.log(`   ${donde}: ${partes.join(' ¦ ').replace(/\n+/g, ' ¦ ')}`);
        }
        if (!t.length && !/^(historia|novedades|rp (?!abierta|cerrada$|lejos))/.test(nombre)) igual('ninguna', 'alguna', `${donde}: fechas a la vista`);
        for (const x of new Set(t)) {
          igual(ajenas(x, l).join(' '), '', `${donde}: «${x}», sin palabras de otro idioma`);
          igual(malNumero(x, l).join(' '), '', `${donde}: «${x}», los números como en su idioma`);
          if (/\([ae]\)/.test(x) && l === 'eu') igual(x, '', `${donde}: sin «(a)» ni «(e)ko»`);
        }
        salen[tipo] ??= {};
        salen[tipo][nombre] = [...new Set(t)].sort();
        if (process.env.VER) console.log(`   ${donde}: ${[...new Set(t)].join(' ¦ ')}`);
        if (process.env.FOTOS && ['gl', 'eu'].includes(l)) await p.screenshot({ path: `${process.env.FOTOS}/${l}_${nombre.replace(/ /g, '_')}_${tipo}.png` });
        if (nombre === 'explorar') {
          for (const js of JS) await p.evaluate(js);
          const enNav = await p.evaluate(`(${modulos})({ KA: KlendarArtistas, KE: KlendarEmisiones, KG: KlendarGrupos, KS: KlendarSorteos, KT: KlendarTarjeta, KSI: KlendarSitios, KEN: KlendarEnlaces }, document.documentElement.lang === 'es' ? 'es' : 'en', ${JSON.stringify(FM)})`);
          const enServidor = modulos({ KA, KE, KG, KS, KT, KSI, KEN }, l, FM);
          if (process.env.VER) console.log(`   ${tipo} ${l} módulos: ${enNav.join(' ¦ ')}`);
          enNav.forEach((x, i) => {
            igual(x, enServidor[i], `${tipo} ${l}: el módulo ${i} dice lo mismo que en el servidor`);
            igual(ajenas(x, l).join(' '), '', `${tipo} ${l}: «${x}», sin palabras de otro idioma`);
            igual(malNumero(x, l).join(' '), '', `${tipo} ${l}: «${x}», los números como en su idioma`);
          });
        }
        await ctx.close();
        // Lo del servidor (la página sin JavaScript) sigue igual al acabar.
        if (sinJs) {
          const q = await sinJs.newPage();
          await q.goto(url, { waitUntil: 'load' });
          const s = (await q.evaluate(lineas).catch(() => [])).filter((x) => conFecha(x) || conNumero(x));
          igual([...new Set(s)].filter((x) => !todas.includes(x)).join(' ¦ '), '', `${l} ${nombre}: las fechas del servidor no cambian al cargar`);
          await sinJs.close();
        }
      };
      await Promise.all([1, 2, 3, 4].map(async () => { while (cola.length) await una(cola.shift()); }));
    }));
    if (salen.webkit) for (const n of Object.keys(PAGINAS)) igual(salen.chromium[n].join(' ¦ '), salen.webkit[n].join(' ¦ '), `${l} ${n}: las mismas fechas en Chrome y en Safari`);
  }
  // Ninguna frase de la página en español ni en inglés en otro idioma (sale de
  // las tablas de los módulos y de lo que dice la página en esos dos).
  const FUENTE = { es: ['Fuente', 'Datos actualizados el', 'Adaptados por Klendar (fechas', 'no organiza este evento', 'Ver en', 'Licencia', 'Todas las fuentes'], en: ['Source', 'Data updated', 'Adapted by', "doesn't organise", 'See it on', 'Licence:', 'All sources'] };
  const trozos = (l) => Object.values(KR.textos(l)).map((v) => (typeof v === 'function' ? v('Marta', NEG_RP.name) : v)).filter((x) => x.length > 12);
  for (const [k, paginas] of Object.entries(frases)) {
    const l = k.split(' ')[1];
    for (const [nombre, t] of Object.entries(paginas)) for (const otro of ['es', 'en'].filter((x) => x !== l)) {
      const suyas = new Set(trozos(l));
      // La atribución que pide la licencia va tal cual; en francés «Source» es la suya.
      const texto = nombre === 'fuente' ? t.split('\n').filter((x) => !/datos\.madrid\.es$/.test(x) || /^(Ver|See)/.test(x)).join('\n') : t;
      const malas = (nombre === 'fuente' ? FUENTE[otro].filter((x) => !(l === 'fr' && x === 'Source') && !(l === 'gl' && x === 'Ver en')) : trozos(otro).filter((x) => !suyas.has(x))).filter((x) => texto.includes(x));
      igual(malas.join(' ¦ '), '', `${k} ${nombre}: nada en ${otro === 'es' ? 'español' : 'inglés'}`);
    }
    // La hora de Canarias, la del local, también si lo abre el navegador; y la
    // atribución de la licencia, tal cual.
    igual(paginas['rp cerrada en el navegador'].split('\n').filter((x) => /\d:\d\d/.test(x)).at(-1), paginas['rp cerrada'].split('\n').filter((x) => /\d:\d\d/.test(x)).at(-1), `${k}: la lista cerrada dice la misma hora en el servidor y en el navegador`);
    for (const x of ['abierta', 'cerrada']) igual(paginas[`rp ${x} en el navegador`.replace(' abierta', '')].split('\n')[0], paginas[`rp ${x}`].split('\n')[0], `${k}: la lista ${x}, el mismo título en la pestaña si la abre el navegador`);
    igual(paginas.fuente.includes(['en', 'fr', 'de', 'it'].includes(l) ? 'Source: Madrid City Council, datos.madrid.es' : 'Fuente: Ayuntamiento de Madrid, datos.madrid.es'), true, `${k}: la atribución de la licencia, tal cual`);
  }
  await web.cierra();
}
for (const nav of Object.values(navegadores)) await nav.close();
console.log(fallos ? `${fallos} fallos (${bien} bien)` : `Todo bien (${bien}).`);
process.exit(fallos ? 1 : 0);
