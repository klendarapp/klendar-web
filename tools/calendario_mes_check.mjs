// Ir a cualquier mes en los calendarios de la web (Iván, 30-11: «en las
// pantallas de calendario en general deberías poder ir a cualquier fecha»),
// igual que `MonthCalendar` en la app. Una sola pieza: /assets/mes-selector.js
// (+ .css). Con la base simulada (no se escribe nada de verdad) y Chromium,
// en Explorar › Calendario, «Tu cuenta» › Planes › Calendario y el panel ›
// Calendario, a 390×844, 768×1024, 1024×768 y 1366×1024:
//
//  1. La cabecera: ‹ título ▾ (Hoy) › en una fila; el título es un botón
//     («Cambiar de mes», aria-haspopup, aria-expanded) dentro del h2; «Hoy»
//     solo si no se ve hoy, con el nombre «Volver a hoy»; un solo «Hoy».
//  2. El selector: se abre con el título (hoja abajo en < 600 px; si no, en
//     el centro y como mucho 420 px); el mes que se ve, marcado; el de hoy,
//     con aro; fuera de los límites de cada sitio, desactivados (y el año sin
//     ninguno, también); Esc lo cierra y el foco vuelve al título; elegir un
//     mes salta a él y el foco queda en el título.
//  3. «Hoy» vuelve al mes de hoy y desaparece.
//  4. Deslizar con el dedo (táctil de verdad, CDP) a la izquierda = mes
//     siguiente y a la derecha = anterior; sin mes a ese lado, nada; en «Tu
//     cuenta» y el panel se anuncia el mes nuevo.
//  5. Sin desplazamiento de lado, también con el selector abierto.
//  6. Con «Reducir movimiento»: lo mismo, y la rejilla no se mueve con el dedo.
//  7. Capturas (cabecera y selector) en OUT, también en inglés y alemán.
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/calendario_mes_check.mjs
import { mkdirSync } from 'node:fs';
import { playwright, realtimeMudo } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesion, rpcs, PUBS } from './_panel_simulado.mjs';
import { conSesionCuenta } from './_cuenta_simulado.mjs';

const { chromium } = playwright();
const OUT = process.env.OUT || 'tools/out/calendario_mes';
mkdirSync(OUT, { recursive: true });
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };

const dos = (n) => String(n).padStart(2, '0');
const sumaMes = (ym, n) => { const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1)); return `${d.getUTCFullYear()}-${dos(d.getUTCMonth() + 1)}`; };
const hoyMadrid = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const HOY_MES = hoyMadrid.slice(0, 7);

const web = await webConDatos({ puerto: Number(process.env.PORT || 9061) });
const nav = await chromium.launch();

// Cada calendario: dónde está y sus límites.
const SITIOS = {
  explorar: { ruta: '/explorar?vista=calendario', min: HOY_MES, max: sumaMes(HOY_MES, 12), recarga: true },
  cuenta: { ruta: '/cuenta/planes?vista=calendario', min: sumaMes(HOY_MES, -12), max: sumaMes(HOY_MES, 12) },
  panel: { ruta: '/panel/calendario', min: '', max: '' },
};
const RPC_PANEL = { ...rpcs('owner'), my_business_offers_range: PUBS.slice(0, 3), my_business_offer_next_day: null };

async function abre(sitio, vp, { reduce = false, lang = 'es' } = {}) {
  const ctx = await nav.newContext({
    viewport: vp, locale: lang === 'de' ? 'de-DE' : lang === 'en' ? 'en-GB' : 'es-ES', timezoneId: 'Europe/Madrid',
    hasTouch: true, isMobile: vp.width < 800, reducedMotion: reduce ? 'reduce' : 'no-preference',
  });
  await web.conDatos(ctx);
  if (sitio === 'cuenta') await conSesionCuenta(ctx);
  if (sitio === 'panel') { await conSesion(ctx, RPC_PANEL); await realtimeMudo(ctx); }
  if (lang !== 'es') {
    await ctx.addInitScript((l) => { try { localStorage.setItem('klendar_lang', l); } catch { /* */ } }, lang);
    // El idioma de la cuenta manda («Tu cuenta» se pone en él al entrar): el mismo.
    await ctx.route(/\/rest\/v1\/profiles/, (route) => {
      const fila = { id: 'yo', display_name: 'Lucía', locale: lang };
      const uno = /vnd\.pgrst\.object/.test(route.request().headers().accept || '');
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(uno ? fila : [fila]) });
    });
  }
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  const ruta = sitio === 'explorar' && lang === 'en' ? '/en/explore?view=calendar' : SITIOS[sitio].ruta;
  await p.goto(`${web.BASE}${ruta}`, { waitUntil: 'load' });
  await p.waitForSelector('[data-mes-cab][data-mes-montado]', { timeout: 20000 });
  const cdp = await ctx.newCDPSession(p);
  return { ctx, p, cdp, errores };
}

const sinLado = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const mesVisto = (p) => p.evaluate(() => document.querySelector('[data-mes-cab]')?.dataset.mesVer);
const esperaMes = (p, ym) => p.waitForFunction((m) => document.querySelector('[data-mes-cab][data-mes-montado]')?.dataset.mesVer === m, ym, { timeout: 15000 });
const foco = (p) => p.evaluate(() => (document.activeElement?.matches('.mes-titulo') ? 'titulo' : document.activeElement?.className || document.activeElement?.tagName));

/** Un deslizamiento con el dedo sobre la rejilla del mes (dx < 0: a la izquierda). */
async function desliza(p, cdp, dx, { soltar = true } = {}) {
  const r = p.locator('[data-mes-rejilla]');
  // En el centro: pegada arriba, el dedo caía en la barra fija del panel y no en la rejilla.
  await r.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const b = await r.boundingBox();
  const x0 = b.x + b.width / 2;
  const y0 = b.y + Math.min(b.height / 2, 100);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 1 }] });
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (dx * i) / 10, y: y0 + i * 0.4, id: 1 }] });
  }
  if (soltar) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function prueba(sitio, vp, { reduce = false } = {}) {
  const tag = `${sitio} ${vp.width}×${vp.height}${reduce ? ' (reducir movimiento)' : ''}`;
  const { min, max } = SITIOS[sitio];
  const { ctx, p, cdp, errores } = await abre(sitio, vp, { reduce });
  const cab = p.locator('[data-mes-cab]');

  // 1. La cabecera.
  ok(await mesVisto(p) === HOY_MES, `${tag}: abre en el mes de hoy`, await mesVisto(p));
  const t = p.locator('.mes-titulo');
  ok(await p.locator('h2 > .mes-titulo').count() === 1 && await t.getAttribute('aria-haspopup') === 'dialog' && await t.getAttribute('aria-expanded') === 'false'
    && await t.locator('svg.mes-despliega').count() === 1, `${tag}: el título es un botón con ▾ dentro del h2`);
  const desc = await p.evaluate(() => { const b = document.querySelector('.mes-titulo'); return document.getElementById(b.getAttribute('aria-describedby'))?.textContent; });
  ok(desc === 'Cambiar de mes', `${tag}: descripción «Cambiar de mes»`, desc);
  ok(await p.locator('[data-mes-hoy]').count() === 0, `${tag}: sin «Hoy» viendo hoy`);
  ok(await p.locator('#calHoy, .pl-hoy').count() === 0, `${tag}: ningún «Hoy» fuera de la cabecera`);
  const fila = await p.evaluate(() => {
    const c = document.querySelector('[data-mes-cab]');
    const navs = [...c.querySelectorAll('.mes-nav')].map((n) => n.getBoundingClientRect());
    const b = c.querySelector('.mes-titulo').getBoundingClientRect();
    return { una: b.height < 60, centrado: Math.abs((b.left + b.right) / 2 - (navs[0].left + navs[1].right) / 2) < 30, entre: b.left >= navs[0].right - 1 && b.right <= navs[1].left + 1 };
  });
  ok(fila.una && fila.entre && fila.centrado, `${tag}: el título en una línea, centrado entre las flechas`, JSON.stringify(fila));
  ok(await sinLado(p), `${tag}: sin desplazamiento de lado`);

  // 2. El selector: abrir, límites, Esc.
  await t.click();
  const dlg = p.locator('dialog.mes-dlg[open]');
  await dlg.waitFor();
  ok(await t.getAttribute('aria-expanded') === 'true', `${tag}: aria-expanded al abrir`);
  ok((await dlg.locator('h2').innerText()).trim() === 'Cambiar de mes', `${tag}: el selector se titula «Cambiar de mes»`);
  await p.waitForTimeout(350); // lo que tarda en entrar
  const caja = await dlg.boundingBox();
  if (vp.width < 600) ok(Math.abs(caja.y + caja.height - vp.height) < 2 && Math.abs(caja.width - vp.width) < 2, `${tag}: hoja desde abajo`, JSON.stringify(caja));
  else {
    // En el centro (con el hueco de la barra de desplazamiento de `scrollbar-gutter: stable`, unos px a un lado).
    const ancho = await p.evaluate(() => document.documentElement.clientWidth);
    ok(caja.width <= 422 && Math.abs(caja.x + caja.width / 2 - ancho / 2) < 10 && caja.y > 0 && caja.y + caja.height < vp.height, `${tag}: en el centro, como mucho 420 px`, JSON.stringify({ ...caja, ancho }));
  }
  ok(await sinLado(p), `${tag}: sin desplazamiento de lado con el selector abierto`);
  await p.waitForTimeout(250);
  if (vp.width === 390 && !reduce) await p.screenshot({ path: `${OUT}/${sitio}-selector-${vp.width}.png` });
  else await dlg.screenshot({ path: `${OUT}/${sitio}-selector-${vp.width}x${vp.height}${reduce ? '-reduce' : ''}.png` });
  ok(await dlg.locator('.mes-dlg-mes[aria-current="true"]').getAttribute('data-ym') === HOY_MES && await dlg.locator('.mes-dlg-mes.hoy').count() === 1,
    `${tag}: el mes que se ve, marcado, y el de hoy con aro`);
  ok(await p.evaluate(() => document.activeElement?.matches('.mes-dlg-mes[aria-current]')), `${tag}: el foco, en el mes que se ve`);
  // Los meses de este año y del siguiente (y del anterior): desactivados los de fuera.
  const anio = Number(HOY_MES.slice(0, 4));
  const revisaAnio = async (y) => {
    const celdas = await dlg.locator('.mes-dlg-mes').evaluateAll((cs) => cs.map((c) => ({ ym: c.dataset.ym || null, off: c.matches(':disabled') })));
    const malos = celdas.map((c, i) => ({ ...c, ym2: `${y}-${dos(i + 1)}` })).filter((c) => c.off !== Boolean((min && c.ym2 < min) || (max && c.ym2 > max)));
    ok(celdas.length === 12 && !malos.length, `${tag}: ${y}, desactivados justo los de fuera de los límites`, JSON.stringify(malos));
  };
  await revisaAnio(anio);
  const ant = dlg.locator('[data-anio="-1"]');
  const sig = dlg.locator('[data-anio="1"]');
  const hayAnio = (y) => (!min || `${y}-12` >= min) && (!max || `${y}-01` <= max);
  ok(await ant.isDisabled() === !hayAnio(anio - 1) && await sig.isDisabled() === !hayAnio(anio + 1), `${tag}: «Año anterior/siguiente» apagados si ese año no tiene ningún mes`);
  ok(await ant.getAttribute('aria-label') === 'Año anterior' && await sig.getAttribute('aria-label') === 'Año siguiente', `${tag}: nombres de las flechas del año`);
  if (!(await sig.isDisabled())) {
    await sig.click();
    ok((await dlg.locator('.mes-dlg-y').innerText()).trim() === String(anio + 1), `${tag}: «Año siguiente» pasa a ${anio + 1}`);
    await revisaAnio(anio + 1);
    await dlg.locator('[data-anio="-1"]').click();
  }
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !document.querySelector('dialog.mes-dlg[open]') && document.querySelector('.mes-titulo').getAttribute('aria-expanded') === 'false');
  ok(await foco(p) === 'titulo' && await t.getAttribute('aria-expanded') === 'false', `${tag}: Esc cierra y el foco vuelve al título`, await foco(p));
  // Fuera del cuadro también lo cierra.
  await t.click();
  await dlg.waitFor();
  await p.mouse.click(5, 5);
  await p.waitForFunction(() => !document.querySelector('dialog.mes-dlg[open]'));
  ok(true, `${tag}: tocar fuera lo cierra`);

  // Elegir un mes: dos más allá (puede ser del año siguiente).
  const destino = sumaMes(HOY_MES, 2);
  await t.click();
  await dlg.waitFor();
  if (destino.slice(0, 4) !== HOY_MES.slice(0, 4)) await dlg.locator('[data-anio="1"]').click();
  await dlg.locator(`.mes-dlg-mes[data-ym="${destino}"]`).click();
  await esperaMes(p, destino);
  if (SITIOS[sitio].recarga) ok(new URL(p.url()).searchParams.get('mes') === destino && !new URL(p.url()).searchParams.get('dia'), `${tag}: el enlace del mes (sin día)`, p.url());
  await p.waitForTimeout(100);
  // Con el ratón: el foco vuelve al título sin recargar; tras recargar (Explorar), no (solo con el teclado).
  if (SITIOS[sitio].recarga) ok(await foco(p) !== 'titulo', `${tag}: tras elegir ${destino} con el ratón y recargar, sin aro en el título`, await foco(p));
  else ok(await foco(p) === 'titulo', `${tag}: tras elegir ${destino}, el foco en el título`, await foco(p));
  ok(await sinLado(p), `${tag}: sin desplazamiento de lado en ${destino}`);

  // 3. «Hoy».
  const hoyB = p.locator('[data-mes-hoy]');
  ok(await hoyB.count() === 1 && await hoyB.getAttribute('aria-label') === 'Volver a hoy' && (await hoyB.innerText()).trim() === 'Hoy', `${tag}: «Hoy» (Volver a hoy) en otro mes`);
  const fila2 = await p.evaluate(() => {
    const c = document.querySelector('[data-mes-cab]');
    const [a, z] = [...c.querySelectorAll('.mes-nav')].map((n) => n.getBoundingClientRect());
    const b = c.querySelector('.mes-titulo').getBoundingClientRect();
    const h = c.querySelector('[data-mes-hoy]').getBoundingClientRect();
    return { mismaFila: Math.abs((h.top + h.bottom) / 2 - (b.top + b.bottom) / 2) < 4, dentro: h.left >= a.right - 1 && h.right <= z.left + 1, tituloUnaLinea: b.height < 60 };
  });
  ok(fila2.dentro && fila2.tituloUnaLinea, `${tag}: título y «Hoy» entre las flechas${fila2.mismaFila ? ', en la misma fila' : ' (Hoy debajo)'}`, JSON.stringify(fila2));
  await cab.screenshot({ path: `${OUT}/${sitio}-cabecera-${vp.width}x${vp.height}${reduce ? '-reduce' : ''}.png` });
  await hoyB.click();
  await esperaMes(p, HOY_MES);
  await p.waitForTimeout(150);
  ok(await p.locator('[data-mes-hoy]').count() === 0, `${tag}: «Hoy» vuelve a hoy y desaparece`);

  // Con el teclado: la flecha «Mes siguiente» y el selector (Intro); el foco
  // se queda en la flecha o vuelve al título (también tras recargar).
  await p.locator('[data-mes-paso="1"]').focus();
  await p.keyboard.press('Enter');
  await esperaMes(p, sumaMes(HOY_MES, 1));
  await p.waitForTimeout(150);
  ok(await p.evaluate(() => document.activeElement?.matches('[data-mes-paso="1"]')), `${tag}: teclado, «Mes siguiente»: el foco sigue en la flecha`, await foco(p));
  await t.focus();
  await p.keyboard.press('Enter');
  await dlg.waitFor();
  ok(await p.evaluate(() => document.activeElement?.matches('.mes-dlg-mes[aria-current]')), `${tag}: teclado, Intro abre el selector en el mes que se ve`);
  // ← (o →, si se ve enero: ← no sale del año) y Intro.
  const enero = sumaMes(HOY_MES, 1).endsWith('-01');
  const otro = enero ? sumaMes(HOY_MES, 2) : HOY_MES;
  await p.keyboard.press(enero ? 'ArrowRight' : 'ArrowLeft');
  const movido = await p.evaluate(() => document.activeElement?.dataset?.ym || '');
  ok(movido === otro, `${tag}: teclado, ${enero ? '→' : '←'} pasa a ${otro}`, movido);
  await p.keyboard.press('Enter');
  await esperaMes(p, otro);
  await p.waitForTimeout(150);
  ok(await foco(p) === 'titulo', `${tag}: teclado, elegido con Intro: el foco en el título`, await foco(p));
  if (otro !== HOY_MES) {
    await p.locator('[data-mes-hoy]').click();
    await esperaMes(p, HOY_MES);
  }

  // 4. Deslizar.
  const antesDeDeslizar = new URL(p.url()).pathname;
  await desliza(p, cdp, -140);
  await esperaMes(p, sumaMes(HOY_MES, 1)).catch(() => {});
  ok(await mesVisto(p) === sumaMes(HOY_MES, 1), `${tag}: deslizar a la izquierda, el mes siguiente`, await mesVisto(p));
  if (!SITIOS[sitio].recarga) {
    await p.waitForTimeout(400);
    const dicho = await p.evaluate(() => document.querySelector('.mes-anuncio')?.textContent || '');
    const titulo = (await t.innerText()).trim();
    ok(dicho === titulo, `${tag}: anuncia «${titulo}»`, dicho);
  }
  ok(await p.locator('.cal-dia.sel, .pl-dia.sel').count() <= 1 && new URL(p.url()).pathname === antesDeDeslizar && !new URL(p.url()).searchParams.get('dia'),
    `${tag}: deslizar no abre el día de debajo`, p.url());
  await desliza(p, cdp, 140);
  await esperaMes(p, HOY_MES).catch(() => {});
  ok(await mesVisto(p) === HOY_MES, `${tag}: deslizar a la derecha, el anterior`, await mesVisto(p));
  // Un toque corto (o casi vertical) no cambia de mes.
  await desliza(p, cdp, -30);
  await p.waitForTimeout(400);
  ok(await mesVisto(p) === HOY_MES, `${tag}: deslizar poco no cambia de mes`);
  if (min === HOY_MES) {
    await desliza(p, cdp, 140);
    await p.waitForTimeout(600);
    ok(await mesVisto(p) === HOY_MES, `${tag}: sin mes anterior, deslizar a la derecha no hace nada`);
  }
  // Con el dedo puesto, la rejilla lo sigue (sin «Reducir movimiento»).
  await desliza(p, cdp, -80, { soltar: false });
  const mueve = await p.evaluate(() => document.querySelector('[data-mes-rejilla]').style.transform);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await p.waitForTimeout(300);
  ok(reduce ? !mueve : /translateX\(-/.test(mueve), reduce ? `${tag}: la rejilla no se mueve con el dedo` : `${tag}: la rejilla sigue al dedo`, mueve);
  ok(await mesVisto(p) === HOY_MES, `${tag}: cancelar el toque no cambia de mes`);
  ok(await sinLado(p), `${tag}: sin desplazamiento de lado al final`);
  ok(!errores.length, `${tag}: sin errores`, errores.join(' | '));
  await ctx.close();
}

/** Capturas en español, inglés y alemán con el mes más largo (y que título y «Hoy» caben). */
async function idioma(sitio, lang, vp) {
  if (sitio === 'explorar' && lang === 'de') return;
  const tag = `${sitio} ${lang} ${vp.width}`;
  const { ctx, p, errores } = await abre(sitio, vp, { lang });
  const t = p.locator('.mes-titulo');
  await t.click();
  const dlg = p.locator('dialog.mes-dlg[open]');
  await dlg.waitFor();
  const esperado = { es: 'Cambiar de mes', en: 'Change month', de: 'Monat wechseln' }[lang];
  ok((await dlg.locator('h2').innerText()).trim() === esperado, `${tag}: «${esperado}»`, await dlg.locator('h2').innerText());
  await p.waitForTimeout(250);
  await p.screenshot({ path: `${OUT}/${sitio}-selector-${lang}-${vp.width}.png` });
  // El mes más largo del año con «Hoy» al lado.
  const masLargo = () => p.evaluate(() => {
    const cs = [...document.querySelectorAll('.mes-dlg-mes[data-ym]:not([aria-current])')];
    return cs.sort((a, b) => b.textContent.length - a.textContent.length)[0]?.dataset.ym;
  });
  let largo = await masLargo();
  if (!largo) { await dlg.locator('[data-anio="1"]').click(); largo = await masLargo(); }
  await dlg.locator(`.mes-dlg-mes[data-ym="${largo}"]`).click();
  await esperaMes(p, largo);
  const hoyB = p.locator('[data-mes-hoy]');
  const dentro = await p.evaluate(() => {
    const c = document.querySelector('[data-mes-cab]');
    const [a, z] = [...c.querySelectorAll('.mes-nav')].map((n) => n.getBoundingClientRect());
    const b = c.querySelector('.mes-titulo').getBoundingClientRect();
    const h = c.querySelector('[data-mes-hoy]')?.getBoundingClientRect();
    return Boolean(h) && b.height < 60 && b.left >= a.right - 1 && b.right <= z.left + 1 && h.left >= a.right - 1 && h.right <= z.left + 1;
  });
  ok(await hoyB.count() === 1 && dentro && await sinLado(p), `${tag}: el mes más largo (${largo}) y «Hoy» caben`);
  await p.locator('[data-mes-cab]').screenshot({ path: `${OUT}/${sitio}-cabecera-${lang}-${vp.width}.png` });
  ok(!errores.length, `${tag}: sin errores`, errores.join(' | '));
  await ctx.close();
}

const ANCHOS = (process.env.ANCHOS || '390x844,768x1024,1024x768,1366x1024').split(',').map((x) => { const [width, height] = x.split('x').map(Number); return { width, height }; });
const SOLO = (process.env.SOLO || 'explorar,cuenta,panel').split(',');
for (const sitio of SOLO) {
  for (const vp of ANCHOS) await prueba(sitio, vp);
  await prueba(sitio, { width: 390, height: 844 }, { reduce: true });
  for (const lang of ['es', 'en', 'de']) await idioma(sitio, lang, { width: 390, height: 844 });
}

await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
