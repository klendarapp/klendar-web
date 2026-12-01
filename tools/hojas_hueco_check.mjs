// Toda hoja deja el mismo hueco arriba (Iván, 30-11: «el espacio que deja
// arriba es muy poco y cuesta deslizar para abajo… deberían ser todos los
// componentes iguales»). En la web, `--hoja-hueco` y `--hoja-max` de
// site.css (el 12 % del alto y, como poco, 48 + la zona de arriba del
// sistema; el mismo criterio que `sheetTopGap` de la app). Con la base
// simulada y Chromium, a 390×844, 768×1024, 1024×768 y 1366×1024:
//
//  1. Panel › Novedades › «Nueva novedad» (un paso: hoja). En < 600 px sube
//     desde abajo a lo ancho; con mucho contenido no pasa del hueco; tocar el
//     hueco la cierra. En ≥ 600, en el centro y dentro de la pantalla.
//  2. Panel › un «¿Seguro?» (`confirmDlg`, sin campos): en el centro también
//     en el móvil, con el hueco arriba.
//  3. «Tu cuenta» › Legal (`.hoja-legal`): en < 600 px, hoja desde abajo con
//     el mismo tope.
//  4. Explorar › ☰ Filtros (`.hoja-cuerpo`) y el selector de mes del panel
//     (`.mes-dlg`): el mismo tope con mucho contenido.
//  5. Sin desplazamiento de lado, con la hoja abierta.
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/hojas_hueco_check.mjs
import { mkdirSync } from 'node:fs';
import { playwright, realtimeMudo } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesion, rpcs } from './_panel_simulado.mjs';
import { conSesionCuenta } from './_cuenta_simulado.mjs';

const { chromium } = playwright();
const OUT = process.env.OUT || 'tools/out/hojas_hueco';
mkdirSync(OUT, { recursive: true });
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };

const web = await webConDatos({ puerto: Number(process.env.PORT || 9063) });
const nav = await chromium.launch();

/** El hueco que toca a esta altura (sin zona de arriba del sistema en Chromium). */
const hueco = (vp) => Math.max(vp.height * 0.12, 48);
const sinLado = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
/** Mete mucho contenido en la hoja abierta (`sel`, dentro de `dentro`). */
const llena = (p, sel, dentro = null) => p.evaluate(([s, d]) => {
  const caja = document.querySelector(s);
  const donde = (d && caja.querySelector(d)) || caja;
  for (let i = 0; i < 60; i++) { const x = document.createElement('p'); x.textContent = `Línea de relleno ${i + 1}`; donde.append(x); }
}, [sel, dentro]);

async function abre(vp, sitio) {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid', hasTouch: vp.width < 800, isMobile: vp.width < 800 });
  await web.conDatos(ctx);
  if (sitio === 'panel') { await conSesion(ctx, rpcs('owner')); await realtimeMudo(ctx); }
  if (sitio === 'cuenta') await conSesionCuenta(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  return { ctx, p, errores };
}

/** Comprueba dónde queda la hoja abierta `sel`: abajo y a lo ancho en el móvil, nunca por encima del hueco. */
async function mide(p, vp, sel, tag, { centro = false } = {}) {
  await p.waitForTimeout(350); // lo que tarda en entrar
  const caja = await p.locator(sel).boundingBox();
  const h = hueco(vp);
  ok(caja.y >= h - 1, `${tag}: deja el hueco arriba (${Math.round(caja.y)} ≥ ${Math.round(h)})`, JSON.stringify(caja));
  if (vp.width < 600 && !centro) {
    ok(Math.abs(caja.y + caja.height - vp.height) < 2 && Math.abs(caja.width - vp.width) < 2, `${tag}: hoja desde abajo, a lo ancho`, JSON.stringify(caja));
  } else {
    ok(caja.y + caja.height <= vp.height + 1, `${tag}: dentro de la pantalla`, JSON.stringify(caja));
  }
  ok(await sinLado(p), `${tag}: sin desplazamiento de lado`);
  return caja;
}

async function panel(vp) {
  const tag = `panel ${vp.width}×${vp.height}`;
  const { ctx, p, errores } = await abre(vp, 'panel');
  await p.goto(`${web.BASE}/panel/novedades`, { waitUntil: 'load' });
  await p.locator('#nueva').click();
  const dlg = 'dialog#modal[open]';
  await p.waitForSelector(dlg);
  ok(!(await p.locator(dlg).evaluate((d) => d.classList.contains('confirma'))), `${tag}: «Nueva novedad» no es un «¿Seguro?»`);
  await mide(p, vp, dlg, `${tag} Nueva novedad`);
  await p.screenshot({ path: `${OUT}/panel-novedad-${vp.width}x${vp.height}.png` });
  await llena(p, dlg, 'form');
  await mide(p, vp, dlg, `${tag} Nueva novedad con mucho contenido`);
  await p.screenshot({ path: `${OUT}/panel-novedad-larga-${vp.width}x${vp.height}.png` });
  // Tocar el hueco de arriba la cierra.
  await p.mouse.click(vp.width / 2, 6);
  await p.waitForTimeout(150);
  ok(await p.locator(dlg).count() === 0, `${tag}: tocar fuera la cierra`);

  // Un «¿Seguro?»: en el centro.
  await p.evaluate(() => { globalThis.__r = confirmDlg('¿Borrar la novedad?', 'Desaparece de tu ficha. No se puede deshacer.', { danger: true, submit: 'Borrar' }); });
  await p.waitForSelector(dlg);
  ok(await p.locator(dlg).evaluate((d) => d.classList.contains('confirma')), `${tag}: el «¿Seguro?» lleva .confirma`);
  const c = await mide(p, vp, dlg, `${tag} ¿Seguro?`, { centro: true });
  ok(Math.abs(c.y + c.height / 2 - vp.height / 2) < 4, `${tag}: el «¿Seguro?» en el centro`, JSON.stringify(c));
  await p.screenshot({ path: `${OUT}/panel-seguro-${vp.width}x${vp.height}.png` });
  await p.locator(`${dlg} [data-cancel]`).click();
  ok(await p.evaluate(() => globalThis.__r) === false, `${tag}: «Cancelar» devuelve false`);
  // Lo siguiente que usa #modal (no por `modal`) no hereda .confirma.
  ok(!(await p.locator('dialog#modal').evaluate((d) => d.classList.contains('confirma'))), `${tag}: .confirma se quita al cerrar`);

  // El selector de mes del panel, con mucho contenido.
  await p.goto(`${web.BASE}/panel/calendario`, { waitUntil: 'load' });
  await p.waitForSelector('[data-mes-cab][data-mes-montado]', { timeout: 20000 });
  await p.locator('.mes-titulo').click();
  await p.waitForSelector('dialog.mes-dlg[open]');
  await llena(p, 'dialog.mes-dlg[open]', '.mes-dlg-caja');
  await mide(p, vp, 'dialog.mes-dlg[open]', `${tag} Cambiar de mes con mucho contenido`, { centro: vp.width >= 600 });
  ok(!errores.length, `${tag}: sin errores`, errores.join(' | '));
  await ctx.close();
}

async function cuenta(vp) {
  const tag = `cuenta ${vp.width}×${vp.height}`;
  const { ctx, p, errores } = await abre(vp, 'cuenta');
  await p.goto(`${web.BASE}/cuenta`, { waitUntil: 'load' });
  await p.locator('#legal').click();
  const dlg = 'dialog.hoja-legal[open]';
  await p.waitForSelector(dlg);
  await mide(p, vp, dlg, `${tag} Legal`, { centro: vp.width >= 600 });
  await llena(p, dlg);
  await mide(p, vp, dlg, `${tag} Legal con mucho contenido`, { centro: vp.width >= 600 });
  await p.screenshot({ path: `${OUT}/cuenta-legal-${vp.width}x${vp.height}.png` });
  ok(!errores.length, `${tag}: sin errores`, errores.join(' | '));
  await ctx.close();
}

async function explorar(vp) {
  if (vp.width > 640) return; // en el escritorio, ☰ es un cuadro en el centro
  const tag = `explorar ${vp.width}×${vp.height}`;
  const { ctx, p, errores } = await abre(vp, 'explorar');
  await p.goto(`${web.BASE}/explorar`, { waitUntil: 'load' });
  await p.locator('details#filtros > summary').click();
  const cuerpo = 'details#filtros[open] > .hoja-cuerpo';
  await p.waitForSelector(cuerpo);
  await llena(p, cuerpo, '.hoja-scroll');
  await mide(p, vp, cuerpo, `${tag} ☰ con mucho contenido`);
  await p.screenshot({ path: `${OUT}/explorar-filtros-${vp.width}x${vp.height}.png` });
  ok(!errores.length, `${tag}: sin errores`, errores.join(' | '));
  await ctx.close();
}

const ANCHOS = (process.env.ANCHOS || '390x844,768x1024,1024x768,1366x1024').split(',').map((x) => { const [width, height] = x.split('x').map(Number); return { width, height }; });
for (const vp of ANCHOS) {
  await panel(vp);
  await cuenta(vp);
  await explorar(vp);
}

await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
