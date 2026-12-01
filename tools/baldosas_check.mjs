// La pieza común de baldosas con filas equilibradas en el panel (Iván, 30-11,
// «Publicar y Negocio con una regla clara», parte A; RUNBOOK de la app
// §4zzz-baldosas). Con la base simulada (no se escribe nada de verdad) y
// Chromium:
//
//  1. La regla en CSS (`.baldosas` de panel.css) es la de la app
//     (`balancedRows` de lib/shared/widgets/tile_grid.dart): de 1 a 12
//     baldosas en cajas de 260, 390, 520, 640 y 900 de ancho (2, 3, 4, 5 y 6
//     columnas), nunca una sola en una fila (con 3 o más columnas), cada fila
//     de lado a lado y todas del mismo alto.
//  2. Publicar («¿Qué quieres publicar?») y Negocio a 390×844, 768×1024,
//     1024×768 y 1366×1024: sin desplazamiento de lado, las cuatro grandes
//     de dos en dos en el móvil (en una fila con sitio), «Más formas de
//     publicar» con «Para hoy», «Para los tuyos» y «Para vender o dar en el
//     local», ninguna rejilla con una baldosa sola en una fila, y lo que
//     también está en Negocio con el mismo nombre, icono y pantalla.
//  3. «Bonos» desde Publicar abre «Crear un bono» con los bonos debajo
//     (`?nuevo=1`: «Atrás» vuelve a /panel/bonos).
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/baldosas_check.mjs
import { mkdirSync } from 'node:fs';
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesion, rpcs } from './_panel_simulado.mjs';

const { chromium } = playwright();
const OUT = process.env.OUT || 'tools/out/baldosas';
mkdirSync(OUT, { recursive: true });
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };

/** La regla de la app (`balancedRows`). */
function filasApp(n, c) {
  if (n <= 0) return [];
  const llenas = Math.floor(n / c);
  const resto = n % c;
  if (resto === 0) return Array(llenas).fill(c);
  if (resto === 1 && llenas > 0 && c >= 3) return [...Array(llenas - 1).fill(c), Math.ceil((c + 1) / 2), Math.floor((c + 1) / 2)];
  return [...Array(llenas).fill(c), resto];
}

/** Las filas de una lista de baldosas como se ven: [n por fila], si cada
 * fila llega de lado a lado y si todas miden lo mismo de alto. */
const filasDe = (ul) => {
  // (Cada baldosa: su primer hijo; la lista, 4px más ancha que su caja.)
  const cajas = [...ul.children].map((li) => li.firstElementChild?.getBoundingClientRect() || li.getBoundingClientRect());
  const porY = new Map();
  for (const r of cajas) {
    const y = Math.round(r.top);
    if (!porY.has(y)) porY.set(y, []);
    porY.get(y).push(r);
  }
  const ys = [...porY.keys()].sort((a, b) => a - b);
  const uno = ul.children[0]?.firstElementChild?.getBoundingClientRect();
  const caja = ul.parentElement.getBoundingClientRect();
  const fila = (rs) => ({ izq: Math.min(...rs.map((r) => r.left)), der: Math.max(...rs.map((r) => r.right)) });
  const bordes = ys.map((y) => fila(porY.get(y)));
  return {
    filas: ys.map((y) => porY.get(y).length),
    llenas: bordes.every((b) => Math.abs(b.izq - bordes[0].izq) < 1.5 && Math.abs(b.der - bordes[0].der) < 1.5),
    dentro: bordes.every((b) => b.izq >= caja.left - 0.5 && b.der <= caja.right + 0.5),
    altos: new Set(cajas.map((r) => Math.round(r.height))).size === 1 && !!uno,
  };
};

// Con los sorteos encendidos (`app_config.giveaways`), para ver «Sorteos».
const web = await webConDatos({
  puerto: Number(process.env.PORT || 9041),
  tablas: { app_config: [{ key: 'giveaways', value: { enabled: true, platforms: ['web', 'android', 'ios'] } }] },
});
const nav = await chromium.launch();
const errores = [];

async function abre(vp, ruta) {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  // Con encargos y sorteos, para ver los cuatro de «Para vender…».
  const R = rpcs('owner');
  R.business_tools_overview = { ...R.business_tools_overview, preorders: { enabled: true, items_all: 0 } };
  await conSesion(ctx, R);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(String(e)));
  await p.goto(`${web.BASE}${ruta}`, { waitUntil: 'networkidle' });
  return { ctx, p };
}

// ── 1. La regla en CSS ───────────────────────────────────────────────────────
{
  const { ctx, p } = await abre({ width: 1366, height: 1024 }, '/panel/negocio');
  await p.waitForSelector('.neg-tiles.baldosas');
  for (const [ancho, c] of [[260, 2], [390, 3], [520, 4], [640, 5], [900, 6]]) {
    for (let n = 1; n <= 12; n++) {
      const r = await p.evaluate(([ancho, n, filasDeTxt]) => {
        const caja = document.createElement('div');
        caja.style.cssText = `width:${ancho}px;position:absolute;left:0;top:0;`;
        caja.innerHTML = `<ul class="neg-tiles baldosas">${Array.from({ length: n }, (_, i) => `<li><a class="neg-tile" href="#">B${i}</a></li>`).join('')}</ul>`;
        document.body.append(caja);
        // eslint-disable-next-line no-new-func
        const res = new Function(`return (${filasDeTxt})`)()(caja.firstElementChild);
        caja.remove();
        return res;
      }, [ancho, n, filasDe.toString()]);
      const esperado = filasApp(n, c);
      ok(JSON.stringify(r.filas) === JSON.stringify(esperado) && r.llenas && r.dentro && r.altos,
        `regla: ${n} en ${ancho}px (${c} col.) = ${JSON.stringify(esperado)}`, JSON.stringify(r));
    }
  }
  await ctx.close();
}

// ── 2. Publicar y Negocio en cuatro tamaños ──────────────────────────────────
const ANCHOS = [[390, 844], [768, 1024], [1024, 768], [1366, 1024]];
const sinLado = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const rejillas = (p) => p.$$eval('ul.baldosas', (uls, txt) => {
  // eslint-disable-next-line no-new-func
  const f = new Function(`return (${txt})`)();
  return uls.filter((u) => u.offsetParent).map((u) => ({ grandes: u.classList.contains('grandes'), n: u.children.length, ...f(u) }));
}, filasDe.toString());

for (const [w, h] of ANCHOS) {
  const t = `${w}×${h}`;
  // Publicar.
  const { ctx, p } = await abre({ width: w, height: h }, '/panel/publicar');
  await p.waitForSelector('.crear .neg-tile.grande', { timeout: 15000 });
  const arriba = await p.$$eval('.crear-arriba .neg-tile.grande > span:last-child', (es) => es.map((e) => e.textContent.trim()));
  ok(JSON.stringify(arriba) === JSON.stringify(['Oferta', 'Evento', 'Menú del día', 'Novedad']), `${t} Publicar: las cuatro principales`, JSON.stringify(arriba));
  await p.click('.crear .crear-mas > summary');
  await p.waitForTimeout(500);
  const hoja = await p.locator('.crear').innerText();
  for (const g of ['Para hoy', 'Para los tuyos', 'Para vender o dar en el local']) ok(hoja.includes(g), `${t} Publicar: «${g}»`);
  for (const x of ['Antes de cerrar', 'Oferta para el partido', 'Primera visita', 'Exclusivas', 'Para RRPP', 'Avisar', 'Bonos', 'Sellos', 'Encargos', 'Sorteos']) {
    ok(hoja.includes(x), `${t} Publicar: «${x}»`);
  }
  const rs = await rejillas(p);
  const grandes = rs.find((r) => r.grandes);
  ok(grandes && JSON.stringify(grandes.filas) === JSON.stringify(w >= 600 ? [4] : [2, 2]), `${t} Publicar: las grandes ${w >= 600 ? 'en una fila' : 'de dos en dos'}`, JSON.stringify(grandes));
  for (const r of rs) {
    ok(r.llenas && r.dentro && r.altos && (r.n < 2 || !r.filas.includes(1) || r.grandes), `${t} Publicar: rejilla de ${r.n} ${JSON.stringify(r.filas)} equilibrada`, JSON.stringify(r));
  }
  ok(await sinLado(p), `${t} Publicar: sin desplazamiento de lado`);
  await p.screenshot({ path: `${OUT}/publicar-${w}x${h}.png`, fullPage: true });
  // Lo que también está en Negocio: el mismo nombre, icono y pantalla.
  const pub = await p.$$eval('.crear-mas [data-crear]', (es) => Object.fromEntries(es.map((e) => [e.dataset.crear, [e.querySelector(':scope > span:last-child').textContent.trim(), e.querySelector('.ms, svg')?.outerHTML || '', e.getAttribute('href'), e.getAttribute('aria-label')]])));
  await p.goto(`${web.BASE}/panel/negocio`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.neg-tiles.baldosas');
  const neg = await p.$$eval('[data-neg]', (es) => Object.fromEntries(es.map((e) => [e.dataset.neg, [e.querySelector(':scope > span:last-child').textContent.trim(), e.querySelector('.ms, svg')?.outerHTML || '', e.getAttribute('href'), e.getAttribute('aria-label')]])));
  for (const k of ['beforeClosing', 'firstVisit', 'exclusives', 'message', 'passes', 'stamps', 'preorders', 'giveaways']) {
    const a = pub[k];
    const b = neg[k];
    ok(a && b && a[0] === b[0] && a[1] === b[1] && a[3] === b[3] && a[2].replace(/[?&]nuevo=1$/, '') === b[2], `${t} «${k}» igual en Publicar y en Negocio`, JSON.stringify([a, b]));
  }
  for (const r of await rejillas(p)) {
    ok(r.llenas && r.dentro && r.altos && (r.n < 2 || !r.filas.includes(1)), `${t} Negocio: rejilla de ${r.n} ${JSON.stringify(r.filas)} equilibrada`, JSON.stringify(r));
  }
  ok(await sinLado(p), `${t} Negocio: sin desplazamiento de lado`);
  await p.screenshot({ path: `${OUT}/negocio-${w}x${h}.png`, fullPage: true });
  await ctx.close();
}

// ── 3. «Bonos» desde Publicar: el formulario con los bonos debajo ───────────
{
  const { ctx, p } = await abre({ width: 390, height: 844 }, '/panel/publicar');
  await p.waitForSelector('.crear .neg-tile.grande');
  await p.click('.crear .crear-mas > summary');
  await p.click('[data-crear="passes"]');
  await p.waitForURL(/\/panel\/bonos\/nuevo$/, { timeout: 10000 }).catch(() => null);
  ok(/\/panel\/bonos\/nuevo$/.test(p.url()), '«Bonos» desde Publicar: «Crear un bono»', p.url());
  await p.goBack();
  await p.waitForTimeout(600);
  ok(/\/panel\/bonos$/.test(p.url()), '«Atrás»: los bonos (la misma pantalla que Negocio)', p.url());
  await ctx.close();
}

ok(errores.length === 0, 'sin errores JS', errores.join(' | '));
await nav.close();
await web.cierra?.();
console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
