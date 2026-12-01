// «Que vuelvan» con la misma forma en todas (Iván, 30-11, «Publicar y Negocio
// con una regla clara», parte D; RUNBOOK de la app §4zzz-quevuelvan). Con la
// base simulada (no se escribe nada de verdad) y Chromium, como la app
// (`test/que_vuelvan_igual_test.dart`):
//
//  1. Bonos, Tarjetas de sellos y Sorteos a 390×844, 768×1024, 1024×768 y
//     1366×1024: de arriba abajo la línea de qué es · las cifras y de cuándo
//     son · la lista (cada fila con su etiqueta, de las cuatro de siempre, y
//     su flecha) · «Crear…» a lo ancho · «Escanear cliente» (bonos y
//     sellos). Sin desplazamiento de lado.
//  2. Cupón, Cumpleaños y Agradecer: la línea · su estado · las cifras · el
//     formulario.
//  3. El vacío: el propietario, título, una línea con un ejemplo y «Crear…»;
//     el empleado, su línea y sin «Crear…».
//  4. Desde Publicar (`?nuevo=1`): el formulario encima y «Atrás» a la
//     herramienta, con su forma.
//  5. En inglés, las etiquetas y «Scan customer».
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/quevuelvan_check.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import { playwright, SUPA } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesion, rpcs } from './_panel_simulado.mjs';

const { chromium } = playwright();
const OUT = process.env.OUT || 'tools/out/quevuelvan';
mkdirSync(OUT, { recursive: true });
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };

const dia = (d) => new Date(Date.now() + d * 864e5).toISOString();
const DATOS = (gestiona, vacio) => ({
  business_pass_types: {
    can_manage: gestiona,
    types: vacio ? [] : [
      { id: 'p1', name: '10 cafés', uses: 10, price_cents: 1200, currency: 'EUR', status: 'active', sold: 4, active: 3 },
      { id: 'p2', name: '5 clases de yoga por la mañana temprano', uses: 5, price_cents: 4000, currency: 'EUR', valid_months: 3, status: 'paused', sold: 0, active: 0 },
    ],
    totals: vacio ? {} : { sold: 4, uses: 9, active: 3 },
  },
  business_stamp_cards: {
    ok: true, can_edit: gestiona, max: 5, offers: [],
    cards: vacio ? [] : [
      { id: 'c1', name: 'Cafés', goal: 10, reward: 'Un café gratis', is_active: true, applies_to: 'all', people: 7, stamps: 30, stamps_redemption: 30, rewards_given: 2 },
      { id: 'c2', name: 'Menús', goal: 5, reward: 'El sexto menú', is_active: false, applies_to: 'all', people: 1, rewards_given: 1 },
    ],
  },
  business_giveaways: {
    can_manage: gestiona, tax_id: 'B12345674', has_more: false,
    giveaways: vacio ? [] : [
      { id: '9a000000-0000-4000-8000-000000000001', prize: 'Una cena para dos', status: 'active', ends_at: dia(5), stats: { participants: 12, new_favorites: 5 } },
      { id: '9a000000-0000-4000-8000-000000000002', prize: 'Una manicura', status: 'drawn', ends_at: dia(-10), stats: { participants: 12, new_favorites: 5 } },
      // Terminó hace más de 30 días: no suma en las cifras.
      { id: '9a000000-0000-4000-8000-000000000003', prize: 'Un brunch', status: 'cancelled', ends_at: dia(-60), stats: { participants: 12, new_favorites: 5 } },
    ],
  },
  business_loyalty: {
    ok: true, can_edit: gestiona,
    coupon: { enabled: true, kind: 'percent', percent: 10, valid_days: 30, monthly_cap: 2, given_month: 6, redeemed_month: 2 },
    thanks: { enabled: true, month: '2026-11-01', sent: true, recipients: 8, redeemed: 3 },
  },
  business_birthday_gift: { ok: true, can_edit: gestiona, enabled: true, gift: 'Un postre gratis', valid_days: 7, given_this_year: 14, redeemed_this_year: 9, reachable: 120 },
  loyalty_top_customers: {
    ok: true, month: '2026-11-01', enabled: true, sent: true, recipients: 8, sent_at: '2026-11-02T10:00:00Z',
    customers: [{ user_id: 'u1', name: 'Lucía', visits: 7, redemptions: 5, sent: true }],
  },
});

const web = await webConDatos({ puerto: Number(process.env.PORT || 9047) });
const nav = await chromium.launch();
const errores = [];

async function abre(vp, ruta, { papel = 'owner', gestiona = true, vacio = false, lang = 'es' } = {}) {
  const ctx = await nav.newContext({ viewport: vp, locale: lang === 'en' ? 'en-GB' : 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  const R = { ...rpcs(papel), ...DATOS(gestiona, vacio) };
  await conSesion(ctx, R);
  // Los sorteos, encendidos (`app_config.giveaways`).
  await ctx.route(`${SUPA}/rest/v1/app_config**`, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ value: { enabled: true, platforms: ['web', 'android', 'ios'] } }]) }));
  if (lang === 'en') await ctx.addInitScript(() => { try { localStorage.setItem('klendar_lang', 'en'); } catch { /* */ } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(`${ruta}: ${e}`));
  await p.goto(`${web.BASE}${ruta}`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#view .qv, #view form', { timeout: 15000 });
  await p.waitForTimeout(150);
  return { ctx, p };
}

const sinLado = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
/** La parte de arriba de cada cosa (NaN si no está). */
const ys = (p, sels) => p.evaluate((ss) => ss.map((s) => document.querySelector(`#view ${s}`)?.getBoundingClientRect().top ?? NaN), sels);
const crece = (a) => a.every((y, i) => !Number.isNaN(y) && (i === 0 || y > a[i - 1]));
const ESTADOS = ['En marcha', 'En pausa', 'En revisión', 'Terminó'];
/** Los iconos que tiene la fuente recortada del panel (los demás salen como
 * letras sueltas: `add` se veía así). */
const PANEL_HTML = readFileSync(new URL('../panel.html', import.meta.url), 'utf8');
const FUENTE = PANEL_HTML.match(/\/assets\/fonts\/(material-symbols-panel-[^"?]+\.css)/)[1];
const ICONOS = new Set(readFileSync(new URL(`../assets/fonts/${FUENTE}`, import.meta.url), 'utf8').match(/\* (ac_unit,[^.]+)\./)[1].split(/,\s*/));
const iconosFuera = (p) => p.$$eval('#view .qv .ms:not(.svg)', (es) => es.map((e) => e.textContent.trim())).then((xs) => xs.filter((x) => !ICONOS.has(x)));

const LISTAS = [
  { ruta: '/panel/bonos', nombre: 'Bonos', escanear: true, cifras: ['4', '9', '3'] },
  { ruta: '/panel/sellos', nombre: 'Tarjetas de sellos', escanear: true, cifras: ['1', '8', '3'] },
  { ruta: '/panel/sorteos', nombre: 'Sorteos', escanear: false, cifras: ['1', '24', '10'] },
];
const UNA = [
  { ruta: '/panel/cupon', nombre: 'Cupón', cifras: ['6', '2'] },
  { ruta: '/panel/cumpleanos', nombre: 'Cumpleaños', cifras: ['14', '9', '120'] },
  { ruta: '/panel/habituales', nombre: 'Agradecer', cifras: ['8', '3'] },
];

// ── 1 y 2. En los cuatro tamaños ─────────────────────────────────────────────
for (const [w, h] of [[390, 844], [768, 1024], [1024, 768], [1366, 1024]]) {
  const t = `${w}×${h}`;
  for (const L of LISTAS) {
    const { ctx, p } = await abre({ width: w, height: h }, L.ruta);
    const orden = await ys(p, ['.qv-frase', '.qv-cifras', '.qv-lista .qv-fila', '.qv-crear', ...(L.escanear ? ['.qv-escanear'] : [])]);
    ok(crece(orden), `${t} ${L.nombre}: qué es · cifras · lista · Crear${L.escanear ? ' · Escanear cliente' : ''}`, JSON.stringify(orden));
    if (!L.escanear) ok(!(await p.$('#view .qv-escanear')), `${t} ${L.nombre}: sin «Escanear cliente»`);
    const cifras = await p.$$eval('#view .qv-cifras .kpi b', (bs) => bs.map((b) => b.textContent.trim()));
    ok(JSON.stringify(cifras) === JSON.stringify(L.cifras), `${t} ${L.nombre}: las cifras`, JSON.stringify(cifras));
    ok(!!(await p.$('#view .qv-periodo')), `${t} ${L.nombre}: de cuándo son`);
    const filas = await p.$$eval('#view .qv-fila', (fs) => fs.map((f) => ({
      a: f.tagName === 'A', flecha: !!f.querySelector('.ms'), estado: f.querySelector('.qv-estado')?.textContent.trim(),
    })));
    ok(filas.length > 1 && filas.every((f) => f.a && f.flecha && ESTADOS.includes(f.estado)), `${t} ${L.nombre}: cada fila con su etiqueta y su flecha`, JSON.stringify(filas));
    const [anchoBoton, anchoLista] = await p.evaluate(() => [document.querySelector('#view .qv-crear .btn').getBoundingClientRect().width, document.querySelector('#view .qv-lista').getBoundingClientRect().width]);
    ok(Math.abs(anchoBoton - anchoLista) < 2, `${t} ${L.nombre}: «Crear» a lo ancho, como la lista`, `${anchoBoton} / ${anchoLista}`);
    ok((await iconosFuera(p)).length === 0, `${t} ${L.nombre}: iconos de la fuente del panel`, JSON.stringify(await iconosFuera(p)));
    ok(await sinLado(p), `${t} ${L.nombre}: sin desplazamiento de lado`);
    await p.screenshot({ path: `${OUT}/${L.ruta.split('/').pop()}-${w}x${h}.png`, fullPage: true });
    await ctx.close();
  }
  for (const U of UNA) {
    const { ctx, p } = await abre({ width: w, height: h }, U.ruta);
    const orden = await ys(p, ['.qv-frase', '.qv-estado-linea', '.qv-cifras', 'form']);
    ok(crece(orden), `${t} ${U.nombre}: qué es · su estado · cifras · el formulario`, JSON.stringify(orden));
    ok(await p.$eval('#view .qv-estado-linea .qv-estado', (e) => e.textContent.trim()) === 'En marcha', `${t} ${U.nombre}: «En marcha»`);
    const cifras = await p.$$eval('#view .qv-cifras .kpi b', (bs) => bs.map((b) => b.textContent.trim()));
    ok(JSON.stringify(cifras) === JSON.stringify(U.cifras), `${t} ${U.nombre}: las cifras`, JSON.stringify(cifras));
    ok(!(await p.$('#view .qv-crear')) && !(await p.$('#view .qv-fila')), `${t} ${U.nombre}: sin lista ni «Crear»`);
    ok(await sinLado(p), `${t} ${U.nombre}: sin desplazamiento de lado`);
    await p.screenshot({ path: `${OUT}/${U.ruta.split('/').pop()}-${w}x${h}.png`, fullPage: true });
    await ctx.close();
  }
}

// ── 3. El vacío ──────────────────────────────────────────────────────────────
for (const gestiona of [true, false]) {
  const quien = gestiona ? 'propietario' : 'empleado';
  const ejemplos = {
    '/panel/bonos': gestiona ? '10 cafés por 12 €' : 'lo verás aquí',
    '/panel/sellos': gestiona ? 'al décimo café, uno gratis' : 'la verás aquí',
    '/panel/sorteos': gestiona ? 'una cena para dos' : 'lo verás aquí',
  };
  for (const L of LISTAS) {
    const { ctx, p } = await abre({ width: 390, height: 844 }, L.ruta, { papel: gestiona ? 'owner' : 'staff', gestiona, vacio: true });
    const vacio = await p.$eval('#view .qv-vacio', (e) => ({ titulo: e.querySelector('b')?.textContent.trim(), texto: e.textContent })).catch(() => null);
    ok(vacio && vacio.titulo && vacio.texto.includes(ejemplos[L.ruta]), `vacío ${quien} ${L.nombre}: título y su línea`, JSON.stringify(vacio));
    ok(!(await p.$('#view .qv-cifras')) && !(await p.$('#view .qv-escanear')), `vacío ${quien} ${L.nombre}: sin cifras ni «Escanear»`);
    ok(!!(await p.$('#view .qv-crear')) === gestiona, `vacío ${quien} ${L.nombre}: «Crear» ${gestiona ? 'debajo' : 'no sale'}`);
    if (gestiona) {
      const [a, b] = await ys(p, ['.qv-vacio', '.qv-crear']);
      ok(a < b, `vacío ${quien} ${L.nombre}: «Crear» debajo del vacío`);
    }
    ok(await sinLado(p), `vacío ${quien} ${L.nombre}: sin desplazamiento de lado`);
    await p.screenshot({ path: `${OUT}/vacio-${quien}-${L.ruta.split('/').pop()}.png`, fullPage: true });
    await ctx.close();
  }
  // El empleado ve la lista, pero no crea (y los bonos no los cambia).
  if (!gestiona) {
    const { ctx, p } = await abre({ width: 390, height: 844 }, '/panel/bonos', { papel: 'staff', gestiona: false });
    ok(!(await p.$('#view .qv-crear')) && (await p.$$('#view .qv-fila')).length === 2, 'empleado: bonos sin «Crear»');
    ok(await p.$$eval('#view .qv-fila', (fs) => fs.every((f) => f.tagName === 'DIV' && !f.querySelector('.ms'))), 'empleado: los bonos, sin flecha');
    ok(!!(await p.$('#view .qv-escanear')), 'empleado: «Escanear cliente»');
    await ctx.close();
  }
}

// ── 4. Desde Publicar (`?nuevo=1`) ───────────────────────────────────────────
for (const [ruta, nuevo] of [['/panel/bonos', '/panel/bonos/nuevo'], ['/panel/sellos', '/panel/sellos/nueva'], ['/panel/sorteos', '/panel/sorteos/nuevo']]) {
  const { ctx, p } = await abre({ width: 390, height: 844 }, `${ruta}?nuevo=1`);
  await p.waitForURL((u) => u.pathname === nuevo, { timeout: 10000 }).catch(() => null);
  ok(new URL(p.url()).pathname === nuevo && !!(await p.$('#view form')), `${ruta}?nuevo=1: el formulario encima`, p.url());
  await p.goBack();
  await p.waitForSelector('#view .qv', { timeout: 10000 }).catch(() => null);
  ok(new URL(p.url()).pathname === ruta && !!(await p.$('#view .qv-lista')), `${ruta}?nuevo=1: «Atrás» a la herramienta, con su forma`, p.url());
  await ctx.close();
}

// ── 5. En inglés ─────────────────────────────────────────────────────────────
{
  const { ctx, p } = await abre({ width: 390, height: 844 }, '/panel/bonos', { lang: 'en' });
  const estados = await p.$$eval('#view .qv-estado', (es) => es.map((e) => e.textContent.trim()));
  ok(JSON.stringify(estados) === '["Active","Paused"]', 'inglés: las etiquetas', JSON.stringify(estados));
  ok((await p.$eval('#view .qv-escanear', (e) => e.textContent)).includes('Scan customer'), 'inglés: «Scan customer»');
  await ctx.close();
}

ok(errores.length === 0, 'sin errores JS', errores.join(' | '));
await nav.close();
await web.cierra?.();
console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
