// El formulario de publicar más corto (Iván, 30-11, «Publicar y Negocio con una
// regla clara», parte B; RUNBOOK de la app §4zzz-plegados). Con la base
// simulada (no se escribe nada de verdad) y Chromium, como la app:
//
//  1. Los bloques («Aspecto del anuncio», «Plazas y código», «Más opciones» y
//     «Para ir») plegados SIEMPRE: oferta, evento, para RRPP, exclusiva,
//     primera visita y al editar una de RRPP. Arriba, lo de siempre (título,
//     fotos, cuándo, descuento y precio) y lo imprescindible del tipo: «Quién
//     la ve» en una de RRPP, una exclusiva o una de primera visita. «Enlace de
//     entradas» y «Quién actúa», dentro de sus bloques.
//  2. «Falta: título» junto a «Publicar» (región viva): con un −% dice el
//     descuento y el precio anterior; se va cuando está todo; tocarlo lleva
//     al primero (con el foco). Lo de un bloque plegado (el sitio, en «Más
//     opciones»): tocarlo abre ese bloque y solo ese.
//  3. La excepción: al publicar con algo que falta en un bloque, se abre ese
//     y solo ese.
//
// A 390×844, 768×1024, 1024×768 y 1366×1024, sin desplazamiento de lado;
// capturas en OUT.
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/plegados_check.mjs
import { mkdirSync } from 'node:fs';
import { playwright, realtimeMudo } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesion, rpcs } from './_panel_simulado.mjs';

const { chromium } = playwright();
const OUT = process.env.OUT || 'tools/out/plegados';
mkdirSync(OUT, { recursive: true });
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };
const ANCHOS = [[390, 844], [768, 1024], [1024, 768], [1366, 1024]];
const web = await webConDatos({ puerto: Number(process.env.PORT || 9053) });
const nav = await chromium.launch();
const sinLado = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

const EDITADA = 'ed170000-0000-4000-8000-0000000000e1';
const TIPOS = {
  oferta: { ruta: 'nueva-flash' },
  evento: { ruta: 'nuevo-evento' },
  RRPP: { ruta: 'nueva-flash?rrpp=1', arriba: 'promoters' },
  exclusiva: { ruta: 'nueva-flash?exclusiva=1', arriba: 'favorites' },
  'primera visita': { ruta: 'nueva-flash?primera=1', arriba: 'primera' },
  'editar una de RRPP': { ruta: EDITADA, arriba: 'promoters', editada: true },
};

async function form(vp, ruta) {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  await conSesion(ctx, {
    ...rpcs('owner'),
    business_promoters_list: [{ id: 'p0000000-0000-4000-8000-000000000001', status: 'active', name: 'Ana RRPP' }],
    my_business_offer: [{
      id: EDITADA, business_id: 'x', kind: 'future_event', title: 'Noche de RRPP', status: 'active', audience: 'promoters',
      event_at: new Date(Date.now() + 3 * 864e5).toISOString(), images: [], style: {}, max_per_user: 1,
    }],
  });
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${web.BASE}/panel/publicaciones/${ruta}`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#form', { timeout: 20000 });
  await p.waitForTimeout(200);
  return { ctx, p, errores };
}
const abiertos = (p) => p.$$eval('details.bloque', (ds) => ds.filter((d) => d.open).map((d) => d.id));
const falta = async (p) => ((await p.locator('#faltaBtn').isVisible()) ? (await p.locator('#faltaBtn').textContent()).trim() : '');

// ── 1. Plegados siempre, en cada tipo y ancho ────────────────────────────────
for (const [w, h] of ANCHOS) {
  for (const [tipo, { ruta, arriba, editada }] of Object.entries(TIPOS)) {
    const { ctx, p, errores } = await form({ width: w, height: h }, ruta);
    const ids = await p.$$eval('details.bloque', (ds) => ds.map((d) => d.id));
    ok(['bAspecto', 'bPlazas', 'bMas'].every((x) => ids.includes(x)), `${w}×${h} ${tipo}: los bloques están`, ids.join());
    ok(!(await abiertos(p)).length, `${w}×${h} ${tipo}: todos plegados`, (await abiertos(p)).join());
    // «Quién la ve»: arriba (fuera de los bloques) solo en su tipo.
    const quien = await p.locator('#quienSet').evaluate((el) => ({ fuera: !el.closest('details.bloque'), visible: el.checkVisibility() }));
    if (arriba) {
      ok(quien.fuera && quien.visible, `${w}×${h} ${tipo}: «Quién la ve» arriba, a la vista`);
      if (arriba === 'primera') ok(await p.locator('[name=first_visit]').isChecked() && await p.locator('#primeraRow').isVisible(), `${w}×${h} ${tipo}: «Solo para quien viene por primera vez» marcado y a la vista`);
      else ok(await p.locator(`[name=audience][value=${arriba}]`).isChecked(), `${w}×${h} ${tipo}: «${arriba}» marcado`);
    } else {
      ok(!quien.fuera && !quien.visible, `${w}×${h} ${tipo}: «Quién la ve» plegado en «Más opciones»`);
    }
    ok(!(await p.locator('#entradasRow').isVisible()) && !(await p.locator('#quienActua').isVisible()), `${w}×${h} ${tipo}: «Enlace de entradas» y «Quién actúa» dentro de sus bloques`);
    ok(await p.locator('[name=title]').isVisible() && await p.locator('#photos').isVisible() && await p.locator('[name=start]').isVisible()
      && await p.locator('#descuento').isVisible() && await p.locator('[name=price]').isVisible(), `${w}×${h} ${tipo}: arriba título, fotos, cuándo, descuento y precio`);
    const f = await falta(p);
    ok(editada ? f === '' : f === 'Falta: título', `${w}×${h} ${tipo}: la línea de lo que falta`, JSON.stringify(f));
    ok(await sinLado(p), `${w}×${h} ${tipo}: sin desplazamiento de lado`);
    if (!editada) {
      const caja = await p.locator('#faltaBtn').boundingBox();
      ok(caja && caja.x >= 0 && caja.x + caja.width <= w + 1, `${w}×${h} ${tipo}: «Falta: …» dentro de la pantalla`);
    }
    await p.screenshot({ path: `${OUT}/${tipo.replace(/ /g, '_')}_${w}x${h}.png`, fullPage: true });
    ok(!errores.length, `${w}×${h} ${tipo}: sin errores`, errores.join(' | '));
    await ctx.close();
  }
}

// ── 2. «Falta: …» ─────────────────────────────────────────────────────────────
for (const [w, h] of [[390, 844], [768, 1024], [1366, 1024]]) {
  const { ctx, p, errores } = await form({ width: w, height: h }, 'nueva-flash');
  const linea = await p.locator('.falta-linea').evaluate((el) => [el.getAttribute('role'), el.getAttribute('aria-live')]);
  ok(linea[0] === 'status' && linea[1] === 'polite', `${w}: la línea se anuncia (role=status, aria-live=polite)`);
  await p.locator('#descuento label:has([value=percent])').click();
  ok(await falta(p) === 'Falta: título, descuento y precio anterior', `${w}: con −%, el descuento y el precio anterior`, await falta(p));
  await p.locator('#faltaBtn').click();
  await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.activeElement?.name) === 'title', `${w}: tocarla lleva al título, con el foco`);
  await p.locator('[name=title]').fill('Café y tostada');
  ok(await falta(p) === 'Falta: descuento y precio anterior', `${w}: escrito el título, se quita`, await falta(p));
  await p.locator('#faltaBtn').click();
  await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.activeElement?.name) === 'discount_value', `${w}: y luego al descuento`);
  await p.locator('[name=discount_value]').fill('20');
  await p.locator('[name=prior_price]').fill('4');
  ok(await falta(p) === '' && !(await p.locator('.falta-linea').isVisible()), `${w}: con todo, la línea se va (sin ocupar sitio)`);
  // Lo de un bloque plegado: el sitio, en «Más opciones».
  await p.locator('#bMas > summary').click();
  await p.locator('[name=venue_on]').check();
  await p.locator('#bMas > summary').click();
  ok(!(await abiertos(p)).length, `${w}: «Más opciones» otra vez plegado`);
  ok(await falta(p) === 'Falta: sitio', `${w}: falta el sitio`, await falta(p));
  await p.locator('#faltaBtn').click();
  await p.waitForTimeout(600);
  ok(JSON.stringify(await abiertos(p)) === '["bMas"]', `${w}: tocarla abre «Más opciones» y solo ese`, (await abiertos(p)).join());
  ok(await p.evaluate(() => document.activeElement?.name) === 'venue_address', `${w}: con el foco en la dirección del sitio`);
  ok(await sinLado(p), `${w}: sin desplazamiento de lado`);
  await p.screenshot({ path: `${OUT}/falta_${w}.png` });
  ok(!errores.length, `${w}: sin errores`, errores.join(' | '));
  await ctx.close();
}

// ── 3. La excepción: al publicar, se abre el bloque de lo que falta ──────────
for (const [w, h] of [[390, 844], [1366, 1024]]) {
  const { ctx, p, errores } = await form({ width: w, height: h }, 'nueva-flash');
  await p.locator('[name=title]').fill('Café y tostada');
  await p.locator('#bMas > summary').click();
  await p.locator('[name=venue_on]').check();
  await p.locator('#bMas > summary').click();
  await p.locator('#btnPublicar').click();
  await p.locator('#pubAhora').click();
  await p.waitForTimeout(500);
  ok(JSON.stringify(await abiertos(p)) === '["bMas"]', `${w}: al publicar sin el sitio, se abre «Más opciones» y solo ese`, (await abiertos(p)).join());
  ok((await p.locator('#formErr').textContent()).trim().length > 0, `${w}: con su error`);
  ok(!errores.length, `${w}: sin errores`, errores.join(' | '));
  await ctx.close();
}

await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
