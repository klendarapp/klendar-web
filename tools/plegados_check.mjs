// El formulario de publicar más corto (Iván, 30-11, «Publicar y Negocio con una
// regla clara», parte B; RUNBOOK de la app §4zzz-plegados) y «Publicar fácil»,
// parte 1 (Iván, 2-12; §4zzz-pubfacil: fotos arriba, «Entrada», filas). Con la base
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
    const evento = tipo === 'evento' || tipo.includes('RRPP') && editada;
    ok(['bDesc', 'bDonde', 'bQuien', 'bPlazas', 'bActua', 'bAspecto', 'bMas'].every((x) => ids.includes(x)), `${w}×${h} ${tipo}: las filas están`, ids.join());
    const abiertas = await abiertos(p);
    ok(JSON.stringify(abiertas) === JSON.stringify(arriba ? ['bQuien'] : []), `${w}×${h} ${tipo}: plegadas (la del tipo, abierta)`, abiertas.join());
    if (arriba) ok(ids[0] === 'bQuien', `${w}×${h} ${tipo}: «Quién la ve», la primera fila`, ids.join());
    const quien = await p.locator('#quienSet').evaluate((el) => el.checkVisibility());
    if (arriba) {
      ok(quien, `${w}×${h} ${tipo}: «Quién la ve» a la vista`);
      if (arriba === 'primera') ok(await p.locator('[name=first_visit]').isChecked() && await p.locator('#primeraRow').isVisible(), `${w}×${h} ${tipo}: «Solo para quien viene por primera vez» marcado y a la vista`);
      else ok(await p.locator(`[name=audience][value=${arriba}]`).isChecked(), `${w}×${h} ${tipo}: «${arriba}» marcado`);
    } else {
      ok(!quien, `${w}×${h} ${tipo}: «Quién la ve» plegado en su fila`);
    }
    ok(!(await p.locator('#entradasRow').isVisible()) && !(await p.locator('#quienActua').isVisible()), `${w}×${h} ${tipo}: «Enlace de entradas» y «Quién actúa» no se ven de entrada`);
    const arribaVe = await p.locator('#photos').isVisible() && await p.locator('[name=title]').isVisible() && await p.locator('[name=start]').isVisible();
    const fotosAntes = await p.evaluate(() => document.querySelector('#photos').getBoundingClientRect().top < document.querySelector('[name=title]').getBoundingClientRect().top);
    ok(arribaVe && fotosAntes, `${w}×${h} ${tipo}: arriba fotos, título y cuándo (las fotos primero)`);
    if (evento) ok(await p.locator('#entradaSet').isVisible() && !(await p.locator('#descuento').isVisible()), `${w}×${h} ${tipo}: «Entrada» (el descuento, en «Más opciones»)`);
    else ok(await p.locator('#descuento').isVisible() && await p.locator('[name=price]').isVisible() && !(await p.locator('#entradaSet').isVisible()), `${w}×${h} ${tipo}: descuento y precio`);
    ok(await p.locator('#irPrevia2').isVisible() === (w < 1180), `${w}×${h} ${tipo}: «Ver cómo la verá la gente» solo sin la vista previa al lado`);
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
  // Lo de una fila plegada: el sitio, en «Dónde».
  await p.locator('#bDonde > summary').click();
  // En el centro: abajo la tapa la barra de publicar (fija) mientras el bloque se abre.
  await p.locator('[name=venue_on]').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await p.locator('[name=venue_on]').check();
  await p.locator('#bDonde > summary').click();
  ok(!(await abiertos(p)).length, `${w}: «Dónde» otra vez plegado`);
  ok(await falta(p) === 'Falta: sitio', `${w}: falta el sitio`, await falta(p));
  await p.locator('#faltaBtn').click();
  await p.waitForTimeout(600);
  ok(JSON.stringify(await abiertos(p)) === '["bDonde"]', `${w}: tocarla abre «Dónde» y solo esa`, (await abiertos(p)).join());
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
  await p.locator('#bDonde > summary').click();
  // En el centro: abajo la tapa la barra de publicar (fija) mientras el bloque se abre.
  await p.locator('[name=venue_on]').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await p.locator('[name=venue_on]').check();
  await p.locator('#bDonde > summary').click();
  // «Publicar» publica sin más (R1 · A-157 · C86).
  await p.locator('#btnPublicar').click();
  await p.waitForTimeout(500);
  ok(JSON.stringify(await abiertos(p)) === '["bDonde"]', `${w}: al publicar sin el sitio, se abre «Dónde» y solo esa`, (await abiertos(p)).join());
  ok((await p.locator('#formErr').textContent()).trim().length > 0, `${w}: con su error`);
  ok(!errores.length, `${w}: sin errores`, errores.join(' | '));
  await ctx.close();
}

// ── 4. «Entrada» de un evento y «Publicar» con su flecha (§4zzz-pubfacil; C86) ──
for (const [w, h] of [[390, 844], [1366, 1024]]) {
  const { ctx, p, errores } = await form({ width: w, height: h }, 'nuevo-evento');
  ok(await p.locator('[name=entrada][value=free]').isChecked(), `${w}: «Entrada», gratis de entrada`);
  ok(!(await p.locator('[name=price]').isVisible()) && !(await p.locator('[name=external_url]').isVisible()), `${w}: gratis, sin precio ni enlace`);
  await p.locator('#entradaSet label:has([value=price])').click();
  ok(await p.locator('[name=price]').isVisible() && (await p.locator('#precioTxt').textContent()).includes('Precio de la entrada'), `${w}: con precio, «Precio de la entrada»`);
  await p.locator('#entradaSet label:has([value=link])').click();
  ok(await p.locator('[name=external_url]').isVisible() && await p.locator('[name=price]').isVisible(), `${w}: con enlace, el enlace y el precio (opcional)`);
  await p.locator('[name=title]').fill('Micro abierto');
  // C86: la flecha de al lado («Más formas de publicar») abre el menú;
  // «Publicar», publica.
  await p.locator('#btnPubMas').click();
  ok(await p.locator('#pubPlantilla').isVisible() && await p.locator('#btnPubMas').getAttribute('aria-expanded') === 'true',
    `${w}: «Más formas de publicar» con «Guardar como plantilla…»`);
  await p.keyboard.press('Escape');
  await p.locator('#btnPublicar').click();
  await p.waitForTimeout(400);
  ok(await p.evaluate(() => document.activeElement?.name) === 'external_url', `${w}: sin enlace no publica y lleva al enlace`);
  await p.screenshot({ path: `${OUT}/entrada_${w}.png`, fullPage: true });
  ok(!errores.length, `${w}: sin errores`, errores.join(' | '));
  await ctx.close();
}

// ── 5. «¿Se repite?» y «Veröffentlichen ▾» sin partir (§4zzz-pubfacil, parte 2) ──
for (const [w, h] of [[390, 844], [768, 1024], [1024, 768], [1366, 1024]]) {
  const { ctx, p, errores } = await form({ width: w, height: h }, 'nuevo-evento');
  ok(await p.locator('#repiteSet').isVisible() && await p.locator('[name=repite][value=no]').isChecked(), `${w}: «¿Se repite?», «No» de entrada`);
  await p.locator('#repiteSet label:has([value=semana])').click();
  const dias = await p.$$eval('[name=rep_dias]:checked', (cs) => cs.map((c) => c.value));
  ok(dias.length === 1 && await p.locator('[name=rep_hasta]').isVisible(), `${w}: cada semana, con el día del evento y «Hasta»`, dias.join());
  ok((await p.locator('#repSemanaAyuda').textContent()).includes('una semana antes'), `${w}: dice cuándo sale cada fecha`);
  await p.locator('#repiteSet label:has([value=fechas])').click();
  ok(await p.locator('#repAnadir').isVisible() && (await p.locator('#repLista li').count()) === 1, `${w}: otras fechas, con la de esta y «+ Añadir fecha»`);
  await p.locator('[name=rep_nueva]').fill('2030-01-10T21:00');
  await p.locator('#repAnadir').click();
  ok((await p.locator('#repLista li').count()) === 2, `${w}: añadida otra fecha`);
  ok(await sinLado(p), `${w}: sin desplazamiento de lado`);
  await p.locator('#repiteSet').screenshot({ path: `${OUT}/repite_${w}.png` });
  ok(!errores.length, `${w}: sin errores`, errores.join(' | '));
  await ctx.close();
}
{
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  await conSesion(ctx, rpcs('owner'));
  await realtimeMudo(ctx);
  await ctx.addInitScript(() => { try { localStorage.setItem('klendar_lang', 'de'); } catch { /* */ } });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Page.setFontSizes', { fontSizes: { standard: 24 } });
  await p.goto(`${web.BASE}/panel/publicaciones/nueva-flash`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#form', { timeout: 20000 });
  await p.waitForTimeout(400);
  const apilada = await p.locator('.barra-botones').evaluate((el) => el.classList.contains('apilados'));
  const partida = await p.locator('#btnPublicar').evaluate((b) => {
    const r = document.createRange(); r.selectNodeContents(b);
    const rs = [...r.getClientRects()].filter((x) => x.width > 1);
    return Math.max(...rs.map((x) => x.bottom)) - Math.min(...rs.map((x) => x.top)) < 1.6 * parseFloat(getComputedStyle(b).fontSize) ? 1 : 2;
  });
  ok(apilada, '390 de ×1,5: «Entwurf speichern» y «Veröffentlichen» (con su flecha), uno encima del otro');
  ok(partida === 1, '390 de ×1,5: «Veröffentlichen» en una línea', String(partida));
  await p.locator('#barraPub').screenshot({ path: `${OUT}/barra_de_390.png` });
  await ctx.close();
}

// ── 6. «Plantillas»: en la fila del título y su menú, anclado (Iván, 2-12) ─────
for (const [w, h] of [[390, 844], [768, 1024], [1024, 768], [1366, 1024]]) {
  const { ctx, p, errores } = await form({ width: w, height: h }, 'nueva-flash');
  const t = await p.locator('#pubTitulo').boundingBox();
  const b = await p.locator('.tpl-menu > summary').boundingBox();
  ok(Math.abs((b.y + b.height / 2) - (t.y + t.height / 2)) < 24 && b.x > t.x, `${w}: «Plantillas» en la fila del título, a la derecha`);
  await p.locator('.tpl-menu > summary').click();
  await p.waitForTimeout(200);
  const b2 = await p.locator('.tpl-menu > summary').boundingBox();
  const m = await p.locator('.tpl-menu .mas-menu').boundingBox();
  ok(Math.abs(b2.x - b.x) < 1 && Math.abs(b2.y - b.y) < 1, `${w}: al abrirlo, el botón no salta`);
  ok(w <= 600 ? m.y + m.height >= h - 2 : m.y >= b.y + b.height - 1 && Math.abs((m.x + m.width) - (b.x + b.width)) < 2,
    `${w}: el menú, ${w <= 600 ? 'en una hoja abajo' : 'debajo del botón y alineado a su borde'}`);
  ok(m.x >= 0 && m.x + m.width <= w + 1, `${w}: el menú, dentro de la pantalla`);
  ok(!errores.length, `${w}: sin errores`, errores.join(' | '));
  await ctx.close();
}

await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
