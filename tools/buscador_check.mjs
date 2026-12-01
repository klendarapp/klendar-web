// Negocio con buscador y «Otras herramientas» en el panel (Iván, 30-11,
// «Publicar y Negocio con una regla clara», parte C; RUNBOOK de la app
// §4zzz-buscador). Con la base simulada (no se escribe nada de verdad) y
// Chromium, como la app (`test/negocio_buscador_test.dart`):
//
//  1. Un local cuyo tipo no trae cola, pedidos, aforo, grupos, wifi, menú del
//     día, antes de cerrar ni partidos, a 390×844, 768×1024, 1024×768 y
//     1366×1024: «Buscar herramienta: cola, bono, cartel…» arriba; «bonos»,
//     «numero» (sin tilde: la cola, aparte en «Otras herramientas» con su
//     línea), «QR», «te aviso» y nada («Ninguna herramienta con…», en la
//     región viva); al borrar, todo como estaba. «Otras herramientas» al
//     final, plegada, con su línea y qué hay dentro; abierta, sus baldosas
//     en filas equilibradas. Sin desplazamiento de lado en ningún paso.
//  2. El empleado no encuentra lo que no ve (equipo, horario, aforo,
//     avisador, wifi); la cola, que solo falta por su tipo, sí (aparte).
//  3. Una entidad: nada de «Otras herramientas» de local.
//  4. Su tipo lo trae todo (el bar de siempre): sin «Otras herramientas».
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/buscador_check.mjs
import { mkdirSync } from 'node:fs';
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesion, rpcs } from './_panel_simulado.mjs';

const { chromium } = playwright();
const OUT = process.env.OUT || 'tools/out/buscador';
mkdirSync(OUT, { recursive: true });
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };

/** Lo que su tipo no trae (una peluquería) y nada de eso usado. */
const SIN = {
  features: { queue: false, orders: false, capacity: false, groups: false, table_qr: false, daily_menu: false, before_closing: false, broadcasts: false },
  queue: { open: false, used_30d: false }, orders: { enabled: false }, capacity: { enabled: false }, groups: { enabled: false, pending: 0 },
  table_qr: { has: false, wifi: false }, daily_menu: { suggested: false }, before_closing: { suggested: false }, broadcasts: { suggested: false, upcoming: 0 },
};

const web = await webConDatos({ puerto: Number(process.env.PORT || 9043) });
const nav = await chromium.launch();
const errores = [];

async function abre(vp, papel = 'owner', tools = SIN) {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  const R = rpcs(papel);
  R.business_tools_overview = { ...R.business_tools_overview, ...tools };
  await conSesion(ctx, R);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(String(e)));
  await p.goto(`${web.BASE}/panel/negocio`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#negBusca', { timeout: 15000 });
  return { ctx, p };
}

const sinLado = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const escribe = async (p, q) => { await p.fill('#negBusca', q); await p.waitForTimeout(120); };
/** Las baldosas que se ven en los resultados: [las de Negocio, las de «Otras»]. */
const resultados = (p) => p.evaluate(() => {
  const caja = document.querySelector('#negResultados');
  if (!caja || caja.hidden) return null;
  const nombres = (ul) => (ul ? [...ul.querySelectorAll('.neg-tile > span:last-child')].map((s) => s.textContent.replace('↗', '').trim()) : []);
  return [nombres(caja.querySelector(':scope > ul')), nombres(caja.querySelector('.neg-otras-res ul'))];
});
const estado = (p) => p.$eval('#negBuscaN', (e) => e.textContent.trim());
/** Las filas de una lista de baldosas (cuántas por fila). */
const filas = (p, sel) => p.$eval(sel, (ul) => {
  const porY = new Map();
  for (const li of ul.children) {
    const y = Math.round(li.firstElementChild.getBoundingClientRect().top);
    porY.set(y, (porY.get(y) || 0) + 1);
  }
  return [...porY.entries()].sort((a, b) => a[0] - b[0]).map(([, n]) => n);
});

// ── 1. El propietario, en cuatro tamaños ─────────────────────────────────────
for (const [w, h] of [[390, 844], [768, 1024], [1024, 768], [1366, 1024]]) {
  const t = `${w}×${h}`;
  const { ctx, p } = await abre({ width: w, height: h });
  const ph = await p.getAttribute('#negBusca', 'placeholder');
  ok(ph === 'Buscar herramienta: cola, bono, cartel…', `${t} el buscador arriba`, ph);
  ok(await p.$eval('label[for="negBusca"]', (l) => l.textContent.trim()) === 'Buscar herramienta', `${t} el campo con su nombre`);
  ok(await p.$eval('#negBuscaN', (e) => e.getAttribute('aria-live') === 'polite' && e.getAttribute('role') === 'status'), `${t} lo que encuentra, en una región viva`);
  // «Otras herramientas», plegada al final de las baldosas.
  const otras = await p.$('details.neg-otras');
  ok(!!otras, `${t} «Otras herramientas» sale`);
  const resumen = await p.$eval('details.neg-otras > summary', (s) => s.innerText);
  ok(resumen.includes('Las que tu tipo de negocio no trae. Puedes usarlas igual.'), `${t} con su línea`, resumen);
  ok(resumen.includes('Cola virtual · Aforo · Pedido listo…'), `${t} plegada, qué hay dentro`, resumen);
  ok(!(await p.$eval('details.neg-otras', (d) => d.open)), `${t} plegada al llegar`);
  const orden = await p.evaluate(() => {
    const y = (s) => document.querySelector(s)?.getBoundingClientRect().top ?? NaN;
    return [y('#g-tu-ficha'), y('details.neg-otras'), y('#g-delicado')];
  });
  ok(orden[0] < orden[1] && orden[1] < orden[2], `${t} después de las baldosas y antes de lo delicado`, JSON.stringify(orden));
  await p.click('details.neg-otras > summary');
  await p.waitForTimeout(400);
  const dentro = await p.$$eval('details.neg-otras .neg-tile > span:last-child', (es) => es.map((e) => e.textContent.trim()));
  ok(JSON.stringify(dentro) === JSON.stringify(['Cola virtual', 'Aforo', 'Pedido listo', 'Menú del día', 'Antes de cerrar', 'Wifi', 'Partidos', 'Grupos']),
    `${t} abierta: las que su tipo no trae, en su orden`, JSON.stringify(dentro));
  const f = await filas(p, 'details.neg-otras ul.baldosas');
  ok(!f.includes(1) || w < 300, `${t} abierta: filas equilibradas ${JSON.stringify(f)}`);
  // Ninguna está también en su grupo.
  const enGrupos = await p.$$eval('section.neg-grupo .neg-tile > span:last-child', (es) => es.map((e) => e.textContent.trim()));
  ok(!dentro.some((x) => enGrupos.includes(x)), `${t} ninguna repetida en su grupo`);
  ok(await sinLado(p), `${t} abierta: sin desplazamiento de lado`);
  await p.screenshot({ path: `${OUT}/otras-${w}x${h}.png`, fullPage: true });

  // El buscador.
  await escribe(p, 'bonos');
  let r = await resultados(p);
  ok(r && JSON.stringify(r[0]) === '["Bonos"]' && r[1].length === 0, `${t} «bonos» → Bonos`, JSON.stringify(r));
  ok(await estado(p) === '1 herramienta', `${t} «1 herramienta»`, await estado(p));
  ok(await p.$eval('#negTodo', (e) => e.hidden), `${t} buscando, los grupos se apartan`);
  await escribe(p, 'numero');
  r = await resultados(p);
  ok(r && r[1].includes('Cola virtual'), `${t} «numero» → la cola, aparte`, JSON.stringify(r));
  ok((await p.$eval('#negResultados', (e) => e.innerText)).includes('Las que tu tipo de negocio no trae. Puedes usarlas igual.'), `${t} aparte, con su nombre y su línea`);
  await escribe(p, 'QR');
  r = await resultados(p);
  ok(r && ['Cartel', 'Pegatina'].every((x) => r[0].includes(x)) && r[1].includes('Wifi'), `${t} «QR» → cartel, pegatina y wifi`, JSON.stringify(r));
  await escribe(p, 'te aviso');
  r = await resultados(p);
  ok(r && r[1].includes('Pedido listo'), `${t} «te aviso» → Pedido listo`, JSON.stringify(r));
  await escribe(p, 'tarjeta');
  r = await resultados(p);
  ok(r && r[0].includes('Sellos'), `${t} «tarjeta» → Sellos`, JSON.stringify(r));
  await escribe(p, 'RELACIONES PÚBLICAS');
  r = await resultados(p);
  ok(r && r[0].includes('RRPP'), `${t} «RELACIONES PÚBLICAS» → RRPP`, JSON.stringify(r));
  for (const q of ['q', 'te aviso', 'QR']) {
    await escribe(p, q);
    for (const sel of ['#negResultados > ul.baldosas', '#negResultados .neg-otras-res ul.baldosas']) {
      if (!(await p.$(sel))) continue;
      const ff = await filas(p, sel);
      const cols = Math.max(...ff);
      ok(cols < 3 || !ff.includes(1), `${t} «${q}»: resultados en filas equilibradas ${JSON.stringify(ff)}`);
    }
    ok(await sinLado(p), `${t} «${q}»: sin desplazamiento de lado`);
  }
  await p.screenshot({ path: `${OUT}/buscar-${w}x${h}.png`, fullPage: true });
  await escribe(p, 'xyzzy');
  r = await resultados(p);
  ok(r && r[0].length === 0 && r[1].length === 0, `${t} «xyzzy» → nada`);
  const linea = await estado(p);
  ok(linea === 'Ninguna herramienta con «xyzzy». Prueba con otra palabra, como «cola», «bono» o «cartel».', `${t} sin resultados: una línea útil`, linea);
  ok(await sinLado(p), `${t} sin resultados: sin desplazamiento de lado`);
  await escribe(p, '');
  ok(!(await p.$eval('#negTodo', (e) => e.hidden)) && await resultados(p) === null && await estado(p) === '', `${t} vacío: todo como estaba`);
  // Tocar un resultado abre su pantalla, y al volver sigue lo escrito.
  await escribe(p, 'reseñas');
  await p.click('#negResultados [data-neg="reviews"]');
  await p.waitForURL(/\/panel\/resenas$/, { timeout: 10000 }).catch(() => null);
  ok(/\/panel\/resenas$/.test(p.url()), `${t} «Reseñas» abre lo suyo`, p.url());
  await p.goBack();
  await p.waitForSelector('#negBusca');
  await p.waitForTimeout(300);
  ok(await p.inputValue('#negBusca') === 'reseñas' && (await resultados(p))?.[0].includes('Reseñas'), `${t} al volver, lo escrito sigue`);
  await ctx.close();
}

// ── 2. El empleado ───────────────────────────────────────────────────────────
{
  const { ctx, p } = await abre({ width: 390, height: 844 }, 'staff');
  for (const q of ['empleados', 'horario', 'aforo', 'avisador', 'wifi']) {
    await escribe(p, q);
    const r = await resultados(p);
    ok(r && r[0].length === 0 && r[1].length === 0, `empleado: «${q}» no encuentra nada`, JSON.stringify(r));
  }
  await escribe(p, 'turno');
  const r = await resultados(p);
  ok(r && r[0].length === 0 && JSON.stringify(r[1]) === '["Cola virtual"]', 'empleado: «turno» → la cola, aparte', JSON.stringify(r));
  const otras = await p.$$eval('details.neg-otras .neg-tile > span:last-child', (es) => es.map((e) => e.textContent.trim()));
  ok(!otras.some((x) => ['Aforo', 'Pedido listo', 'Wifi', 'Grupos', 'Menú del día', 'Antes de cerrar'].includes(x)), 'empleado: en «Otras» nada de quien gestiona', JSON.stringify(otras));
  await ctx.close();
}

// ── 3. Una entidad ───────────────────────────────────────────────────────────
{
  const { ctx, p } = await abre({ width: 390, height: 844 }, 'entidad');
  const otras = await p.$$eval('details.neg-otras .neg-tile > span:last-child', (es) => es.map((e) => e.textContent.trim()));
  ok(otras.length === 0, 'entidad: sin «Otras herramientas» de local', JSON.stringify(otras));
  await ctx.close();
}

// ── 4. Su tipo lo trae todo ──────────────────────────────────────────────────
{
  const { ctx, p } = await abre({ width: 390, height: 844 }, 'owner', {});
  ok(!(await p.$('details.neg-otras')), 'el bar de siempre: sin «Otras herramientas»');
  await escribe(p, 'cola');
  const r = await resultados(p);
  ok(r && r[0].includes('Cola virtual') && r[1].length === 0, 'el bar: «cola» → en su grupo', JSON.stringify(r));
  await ctx.close();
}

ok(errores.length === 0, 'sin errores JS', errores.join(' | '));
await nav.close();
await web.cierra?.();
console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
