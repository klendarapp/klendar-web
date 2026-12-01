// «Publicar este día» en Panel › Calendario (Iván, 30-11: «realmente se puede
// crear cualquier tipo, ¿no?»; como la app). Antes, solo «Oferta este día» y
// «Evento este día». Con la base simulada (no se escribe nada de verdad) y
// Chromium, a 390×844, 768×1024, 1024×768 y 1366×1024:
//
//  1. Hoy: un solo botón, «Publicar este día», que abre «¿Qué quieres
//     publicar?» en un diálogo con «Hoy · …» debajo: arriba Oferta, Evento y
//     Menú del día (sin Novedad); en «Más formas de publicar», «Para hoy»
//     (antes de cerrar, la oferta para el partido) y «Para los tuyos»
//     (primera visita, exclusivas, para RRPP; sin Avisar); sin «Para vender o
//     dar en el local»; abajo, la línea de lo que no va en un día. Cada
//     enlace con fecha lleva `dia=`. Sin desplazamiento de lado; Esc lo
//     cierra y el foco vuelve al botón.
//  2. Otro día (pasado mañana): sin menú del día ni antes de cerrar; «Para
//     ese día»; elegir «Evento» cierra el diálogo y abre el formulario con
//     ese día a las 20:00.
//  3. La semana próxima: «Oferta para el partido» lleva a «Partidos que
//     pones» en «La semana que viene» (y la dirección queda sin `?semana=`).
//     Más allá de dos semanas, no sale.
//  4. Un día pasado: sin botón. El personal: sin botón. Una entidad: solo
//     Evento, y «Novedad no va en un día…».
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/publicar_dia_check.mjs
import { mkdirSync } from 'node:fs';
import { playwright, realtimeMudo } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesion, rpcs } from './_panel_simulado.mjs';

const { chromium } = playwright();
const OUT = process.env.OUT || 'tools/out/publicar_dia';
mkdirSync(OUT, { recursive: true });
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };

const madrid = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const HOY = madrid(new Date());
const masDias = (n) => { const d = new Date(`${HOY}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

const web = await webConDatos({ puerto: Number(process.env.PORT || 9071) });
const nav = await chromium.launch();

async function abre(vp, dia, papel = 'owner') {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  await conSesion(ctx, {
    ...rpcs(papel), my_business_offers_range: [], my_business_offer_next_day: null,
    business_broadcast_week: { ok: true, can_edit: true, items: [], rules: [] },
  });
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${web.BASE}/panel/calendario/${dia}`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#calDia', { timeout: 20000 });
  return { ctx, p, errores };
}
const sinLado = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const dlg = (p) => p.locator('dialog#modal[open]');
async function abreLista(p) {
  await p.click('#calPublicar');
  await dlg(p).waitFor();
  await p.waitForTimeout(300);
  const mas = dlg(p).locator('details.crear-mas');
  if (await mas.count() && !(await mas.evaluate((d) => d.open))) await mas.locator('summary').click();
  await p.waitForTimeout(250);
}
/** {clave: [nombre, enlace]} de lo que hay en la lista. */
const baldosas = (p) => dlg(p).locator('[data-crear]').evaluateAll((es) => Object.fromEntries(es.map((e) => [e.dataset.crear,
  [e.querySelector(':scope > span:last-child')?.textContent.trim(), e.getAttribute('href')]])));

// ── 1 y 2. Hoy y otro día, en los cuatro tamaños ────────────────────────────
for (const [w, h] of [[390, 844], [768, 1024], [1024, 768], [1366, 1024]]) {
  const t = `${w}×${h}`;
  {
    const { ctx, p, errores } = await abre({ width: w, height: h }, HOY);
    ok(await p.locator('#calPublicar').count() === 1, `${t} hoy: «Publicar este día»`);
    ok((await p.locator('#calPublicar').innerText()).trim() === 'Publicar este día', `${t} hoy: su texto`);
    ok(!(await p.getByText('Oferta este día').count()) && !(await p.getByText('Evento este día').count()), `${t} hoy: sin los dos botones de antes`);
    await abreLista(p);
    const texto = await dlg(p).innerText();
    ok(texto.includes('¿Qué quieres publicar?') && /Hoy · /.test(texto), `${t} hoy: la pregunta y el día`);
    const b = await baldosas(p);
    const claves = Object.keys(b);
    for (const k of ['offer', 'event', 'dailyMenu', 'beforeClosing', 'broadcastOffer', 'firstVisit', 'exclusives', 'promoterOffer']) ok(claves.includes(k), `${t} hoy: «${k}»`);
    for (const k of ['post', 'message', 'passes', 'stamps', 'preorders', 'giveaways']) ok(!claves.includes(k), `${t} hoy: sin «${k}»`);
    ok(texto.includes('Para hoy') && !texto.includes('Para vender o dar en el local'), `${t} hoy: «Para hoy» y sin «Para vender…»`);
    for (const k of ['offer', 'event', 'firstVisit', 'exclusives', 'promoterOffer']) ok(b[k][1].includes(`dia=${HOY}`), `${t} hoy: «${b[k][0]}» con el día`, b[k][1]);
    ok(b.broadcastOffer[1] === '/panel/partidos', `${t} hoy: el partido, esta semana`, b.broadcastOffer[1]);
    const linea = (await dlg(p).locator('.crear-sin-dia').innerText()).trim();
    ok(/^Novedad, Avisar, Bonos y Sellos no van en un día: están en Publicar\.$/.test(linea) || /^Novedad, .*Bonos.* no van en un día: están en Publicar\.$/.test(linea), `${t} hoy: la línea de lo que no va en un día`, linea);
    ok(await sinLado(p), `${t} hoy: sin desplazamiento de lado con la lista abierta`);
    const caja = await dlg(p).boundingBox();
    ok(caja && caja.x >= 0 && caja.x + caja.width <= w + 1, `${t} hoy: el diálogo dentro de la pantalla`, JSON.stringify(caja));
    await p.screenshot({ path: `${OUT}/hoy_${w}x${h}.png` });
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.querySelector('dialog#modal[open]'));
    ok(await p.evaluate(() => document.activeElement?.id === 'calPublicar'), `${t} hoy: Esc cierra y el foco vuelve al botón`);
    ok(!errores.length, `${t} hoy: sin errores`, errores.join(' | '));
    await ctx.close();
  }
  {
    const dia = masDias(2);
    const { ctx, p, errores } = await abre({ width: w, height: h }, dia);
    await abreLista(p);
    const texto = await dlg(p).innerText();
    const b = await baldosas(p);
    ok(!b.dailyMenu && !b.beforeClosing && !b.post, `${t} otro día: sin menú del día, antes de cerrar ni novedad`, Object.keys(b).join());
    ok(texto.includes('Para ese día') && !texto.includes('Para hoy'), `${t} otro día: «Para ese día»`);
    ok(b.event[1] === `/panel/publicaciones/nuevo-evento?dia=${dia}` && b.offer[1] === `/panel/publicaciones/nueva-flash?dia=${dia}`, `${t} otro día: oferta y evento con el día`);
    ok(await sinLado(p), `${t} otro día: sin desplazamiento de lado`);
    await p.screenshot({ path: `${OUT}/otro_dia_${w}x${h}.png` });
    await dlg(p).locator('[data-crear="event"]').click();
    await p.waitForURL(/nuevo-evento/);
    await p.waitForSelector('#form', { timeout: 20000 });
    ok(!(await dlg(p).count()), `${t} otro día: el diálogo se cierra al elegir`);
    const inicio = await p.locator('[name=start]').inputValue();
    ok(inicio === `${dia}T20:00`, `${t} otro día: el evento, ese día a las 20:00`, inicio);
    ok(!errores.length, `${t} otro día: sin errores`, errores.join(' | '));
    await ctx.close();
  }
}

// ── 3. Los partidos: la semana próxima y más allá ───────────────────────────
{
  const { ctx, p } = await abre({ width: 390, height: 844 }, masDias(9));
  await abreLista(p);
  const b = await baldosas(p);
  ok(b.broadcastOffer?.[1] === '/panel/partidos?semana=1', 'semana próxima: el partido, en esa semana', JSON.stringify(b.broadcastOffer));
  await dlg(p).locator('[data-crear="broadcastOffer"]').click();
  await p.waitForURL(/\/panel\/partidos/);
  await p.waitForSelector('input[name=ptSemana]');
  ok(await p.locator('input[name=ptSemana][value="1"]').isChecked(), 'semana próxima: «Partidos que pones» en la semana que viene');
  ok(!new URL(p.url()).search, 'semana próxima: la dirección, sin ?semana=', p.url());
  await ctx.close();
}
{
  const { ctx, p } = await abre({ width: 390, height: 844 }, masDias(20));
  await abreLista(p);
  const b = await baldosas(p);
  ok(!b.broadcastOffer && !!b.firstVisit, 'más allá de dos semanas: sin partido (y lo demás sí)', Object.keys(b).join());
  await ctx.close();
}

// ── 4. Día pasado, personal y entidad ───────────────────────────────────────
{
  const { ctx, p } = await abre({ width: 390, height: 844 }, masDias(-3));
  ok(!(await p.locator('#calPublicar').count()), 'día pasado: sin «Publicar este día»');
  ok((await p.locator('.cal-nada').innerText()).includes('Ese día no tuviste nada publicado.'), 'día pasado: «Ese día no tuviste nada publicado.»');
  await ctx.close();
}
{
  const { ctx, p } = await abre({ width: 390, height: 844 }, HOY, 'staff');
  ok(!(await p.locator('#calPublicar').count()), 'personal: sin «Publicar este día»');
  await ctx.close();
}
{
  const { ctx, p } = await abre({ width: 390, height: 844 }, masDias(2), 'entidad');
  await abreLista(p);
  const b = await baldosas(p);
  ok(JSON.stringify(Object.keys(b)) === '["event"]', 'entidad: solo Evento', Object.keys(b).join());
  ok((await dlg(p).locator('.crear-sin-dia').innerText()).trim() === 'Novedad no va en un día: está en Publicar.', 'entidad: «Novedad no va en un día…»');
  await ctx.close();
}

await nav.close();
await web.cierra?.();
console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
