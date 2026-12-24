// Las fechas en los 8 idiomas, en toda la web (assets/fechas.js: el gallego y
// el euskera, en un solo sitio): iguales en Chrome (que no trae ninguno de
// los dos), en Safari (que en euskera escribe «2026(e)ko otsailaren 21(a)») y
// en el servidor, lo mire quien lo mire (navegador en inglés, en Canarias).
//
//  1. Las formas, una a una, en los tres (CASOS).
//  2. Que todas las páginas lo lleven: «Tu cuenta», el panel, la tele y el
//     diccionario de gl y eu (`python tools/web8_dic.py --web`).
//  3. Los diccionarios: ninguna terminación pegada a una fecha («21a(e)an»)
//     ni «de» a un mes que empieza por vocal en catalán y francés.
//  4. Las páginas públicas en los 8 idiomas, con datos de mentira: ninguna
//     fecha en otro idioma, las mismas en Chrome y en Safari, y las que pinta
//     el servidor siguen igual cuando el navegador acaba (nada parpadea).
//
//   PW=<ruta a playwright> node tools/fechas_idiomas_check.mjs            (1 min)
//   … --formas    solo 1–3 (unos 3 s)      SOLO=eu,gl …    solo esos idiomas
import { readFileSync } from 'node:fs';
import { playwright } from './_supabase_simulado.mjs';
import { DATOS, webConDatos } from './_web_con_datos.mjs';
import '../assets/fechas.js';
import '../assets/zona.js';
import { TODOS, deIngles } from '../functions/_lib/idioma.js';
import '../functions/_lib/traduce.js';
import KA from '../assets/artistas.js';
import KE from '../assets/emisiones.js';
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

if (!process.argv.includes('--formas') && navegadores.chromium) {
  const H = (h) => new Date(Date.now() + h * 36e5).toISOString();
  const AHORA = new Date();
  const D = (o) => new Date(Date.UTC(AHORA.getUTCFullYear(), AHORA.getUTCMonth(), AHORA.getUTCDate() + o)).toISOString().slice(0, 10);
  const monologos = DATOS.PLANES.find((x) => x.title === 'Monólogos');
  const FIN_ANIO = Date.UTC(AHORA.getUTCFullYear(), 11, 30, 20);
  // Un evento que cruza de año, uno en Canarias, uno con las reservas por abrir.
  const cruza = { ...monologos, id: 'a9000000-0000-4000-8000-000000000901', title: 'Feria que cruza', event_at: new Date(FIN_ANIO).toISOString(), starts_at: new Date(FIN_ANIO).toISOString(), event_end_at: new Date(FIN_ANIO + 4 * 864e5).toISOString() };
  const canarias = { ...monologos, id: 'a9000000-0000-4000-8000-000000000902', title: 'Folías', time_zone: 'Atlantic/Canary', lat: 28.1, lng: -15.4, event_at: H(80), starts_at: H(80), reservations_enabled: true };
  const datos = {
    ...DATOS,
    PLANES: [...DATOS.PLANES, cruza, canarias],
    NEGOCIOS: DATOS.NEGOCIOS.map((b, i) => ({
      ...b,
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
      reservation_opening_info: () => ({ enabled: true, open: false, opens_at: H(50) }),
      guide_info: () => ({ id: DATOS.PLANES[0].id, slug: 'navidad', title: { es: 'Navidad', en: 'Christmas' }, status: 'soon', starts_on: D(9), ends_on: D(25) }),
    },
  });
  const PAGINAS = {
    portada: '/en', descubre: '/en/discover', explorar: '/en/explore', sitios: '/en/explore?what=places', calendario: '/en/explore?view=calendar',
    agenda: '/en/whats-on/madrid', hoy: '/en/today/madrid', evento: `/en/o/${monologos.id}`, 'cruza de año': `/en/o/${cruza.id}`, Canarias: `/en/o/${canarias.id}`,
    negocio: `/en/b/${DATOS.NEGOCIOS[0].slug}`, historia: `/en/story/o/${monologos.id}`, cartel: `/en/poster/${monologos.id}`, novedades: '/en/whats-new',
    guía: '/en/guide/navidad', recuadro: `/widget/${DATOS.NEGOCIOS[0].id}`,
  };
  // Los módulos que comparten el servidor y el navegador, con los mismos datos.
  const modulos = ({ KA, KE, KG, KS }, l, F) => [
    KA.cuando(F.a, 'Europe/Madrid', l), KE.cuandoCorto({ starts_at: F.a }, 'Atlantic/Canary', l), KE.cuandoLargo({ starts_at: F.a }, 'Europe/Madrid', l), KE.etiquetaDia(F.a, 'Europe/Madrid', l),
    KG.fecha(F.a.slice(0, 10), l), KG.cuando(F.a, l, 'Atlantic/Canary'), KS.cuando(F.a, l, 'Europe/Madrid', true), KS.dia(F.a, l),
  ];
  const FM = { a: H(24 * 9) };
  const JS = ['zona', 'artistas', 'emisiones', 'textos-grupos', 'textos-sorteos'].map((f) => lee(`assets/${f}.js`));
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
          .replace('/explore', '/explorar').replace('/whats-on', '/agenda').replace('/today', '/hoy').replace('/story', '/historia').replace('/poster', '/cartel').replace('/whats-new', '/novedades').replace('/guide', '/guia'));
        // Cada una en su contexto: Explorar recuerda cómo se miró la última vez.
        const ctx = await abre(true);
        const sinJs = tipo === 'chromium' ? await abre(false) : null;
        const p = await ctx.newPage();
        const r = await p.goto(url, { waitUntil: 'load' });
        await p.waitForTimeout(nombre === 'portada' || nombre === 'descubre' ? 1200 : 500);
        const t = (await p.evaluate(lineas)).filter(conFecha);
        const donde = `${tipo} ${l} ${nombre}`;
        igual(r.status(), 200, `${donde}: abre (${url.replace(web.BASE, '')})`);
        if (!t.length && !['historia', 'novedades'].includes(nombre)) igual('ninguna', 'alguna', `${donde}: fechas a la vista`);
        for (const x of new Set(t)) {
          igual(ajenas(x, l).join(' '), '', `${donde}: «${x}», sin palabras de otro idioma`);
          if (/\([ae]\)/.test(x) && l === 'eu') igual(x, '', `${donde}: sin «(a)» ni «(e)ko»`);
        }
        salen[tipo] ??= {};
        salen[tipo][nombre] = [...new Set(t)].sort();
        if (process.env.VER) console.log(`   ${donde}: ${[...new Set(t)].join(' ¦ ')}`);
        if (process.env.FOTOS && ['gl', 'eu'].includes(l)) await p.screenshot({ path: `${process.env.FOTOS}/${l}_${nombre.replace(/ /g, '_')}_${tipo}.png` });
        if (nombre === 'explorar') {
          for (const js of JS) await p.evaluate(js);
          const enNav = await p.evaluate(`(${modulos})({ KA: KlendarArtistas, KE: KlendarEmisiones, KG: KlendarGrupos, KS: KlendarSorteos }, document.documentElement.lang, ${JSON.stringify(FM)})`);
          const enServidor = modulos({ KA, KE, KG, KS }, l, FM);
          if (process.env.VER) console.log(`   ${tipo} ${l} módulos: ${enNav.join(' ¦ ')}`);
          enNav.forEach((x, i) => {
            igual(x, enServidor[i], `${tipo} ${l}: el módulo ${i} dice lo mismo que en el servidor`);
            igual(ajenas(x, l).join(' '), '', `${tipo} ${l}: «${x}», sin palabras de otro idioma`);
          });
        }
        await ctx.close();
        // Lo del servidor (la página sin JavaScript) sigue igual al acabar.
        if (sinJs) {
          const q = await sinJs.newPage();
          await q.goto(url, { waitUntil: 'load' });
          const s = (await q.evaluate(lineas).catch(() => [])).filter(conFecha);
          igual([...new Set(s)].filter((x) => !t.includes(x)).join(' ¦ '), '', `${l} ${nombre}: las fechas del servidor no cambian al cargar`);
          await sinJs.close();
        }
      };
      await Promise.all([1, 2, 3, 4].map(async () => { while (cola.length) await una(cola.shift()); }));
    }));
    if (salen.webkit) for (const n of Object.keys(PAGINAS)) igual(salen.chromium[n].join(' ¦ '), salen.webkit[n].join(' ¦ '), `${l} ${n}: las mismas fechas en Chrome y en Safari`);
  }
  await web.cierra();
}
for (const nav of Object.values(navegadores)) await nav.close();
console.log(fallos ? `${fallos} fallos (${bien} bien)` : `Todo bien (${bien}).`);
process.exit(fallos ? 1 : 0);
