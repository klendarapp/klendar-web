// «Para ir» en el navegador (RUNBOOK de la app §4zzz-parair; Iván, 1-12: igual
// en la web y bien en tablet, plegables y pantallas anchas). Con la base
// simulada (no se escribe nada de verdad) y Chromium:
//
//  1. Panel › publicar: el bloque «Para ir» con «Como el local» (el local
//     tiene vestimenta y música), sin el +18 de «Más opciones»; apagarlo deja
//     lo del local para cambiarlo; la edad 21 esconde «¿Para niños?» y dice que
//     lo mira el local; «Guardar borrador» manda dress_code, music_styles,
//     dress_banned, min_age 21 y adults_only.
//  2. Sin la migración (la consulta de las columnas falla): sin el bloque y
//     con el +18 de siempre, que se guarda como antes.
//  3. Anchos: el formulario con el bloque abierto, la ficha (/o/…) y ¿Qué? con
//     «Música», a 390×844, 768×1024, 1024×768, 1366×1024 y 1920×1080, sin
//     desplazamiento de lado; con capturas en OUT para mirarlas.
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/para_ir_vista.mjs
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { playwright, SUPA, realtimeMudo } from './_supabase_simulado.mjs';
import { DATOS, webConDatos } from './_web_con_datos.mjs';
import { conSesion, rpcs } from './_panel_simulado.mjs';

const KM = createRequire(import.meta.url)('../assets/marcas.js');
const { chromium } = playwright();
const OUT = process.env.OUT || 'tools/out/para_ir';
mkdirSync(OUT, { recursive: true });
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };

const oferta = DATOS.PLANES.find((o) => o.kind === 'flash_offer' && !o.adults_only);
const MARCAS = { solo: false, charity: false, kid_ages: [], card_requirements: [], listen_url: null,
  dress: 'themed', dress_theme: 'Años 80', dress_banned: ['caps', 'flip_flops'], music: ['pop', 'rock', 'commercial', 'reggaeton'], min_age: 21,
  entry_notes: 'Se reserva el derecho de admisión. Trae el DNI o el pasaporte, no vale la foto en el móvil.' };
const web = await webConDatos({
  puerto: Number(process.env.PORT || 9031),
  rpc: { music_style_slugs: () => KM.MUSICA, offer_marks: (a) => (a.p_offer === oferta.id ? MARCAS : {}) },
});
const nav = await chromium.launch();

async function panel(vp, { migracion = true } = {}) {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  await conSesion(ctx, rpcs('owner'));
  const mandado = [];
  await ctx.route(`${SUPA}/rest/v1/**`, async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    const json = (b, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
    const sel = u.searchParams.get('select') || '';
    if (u.pathname === '/rest/v1/businesses' && /dress_code/.test(sel)) {
      if (!migracion) return json({ code: '42703', message: 'column businesses.dress_code does not exist' }, 400);
      const fila = { dress_code: 'elegant', dress_banned: ['caps'], music_styles: ['pop'], min_age: null, adults_only: false };
      return json(/vnd\.pgrst\.object/.test(req.headers().accept || '') ? fila : [fila]);
    }
    if (u.pathname === '/rest/v1/offers' && ['POST', 'PATCH'].includes(req.method())) {
      try { mandado.push(JSON.parse(req.postData() || '{}')); } catch { /* */ }
      const fila = { id: 'ab000000-0000-4000-8000-0000000000f1' };
      return json(/vnd\.pgrst\.object/.test(req.headers().accept || '') ? fila : [fila], 201);
    }
    return route.fallback();
  });
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${web.BASE}/panel/publicaciones/nuevo-evento`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#form', { timeout: 20000 });
  return { ctx, p, mandado, errores };
}

const sinLado = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

// ── 1. El bloque, con el local que tiene algo ───────────────────────────────
{
  const { ctx, p, mandado, errores } = await panel({ width: 1280, height: 900 });
  ok(await p.locator('#bParaIr').count() === 1, 'panel: bloque «Para ir»');
  ok(await p.locator('[name=adults_only]').count() === 0, 'panel: sin el +18 de «Más opciones» (es la edad mínima)');
  ok((await p.locator('#bParaIrRes').textContent()).trim() === 'Como el local', 'panel: cerrado dice «Como el local»', await p.locator('#bParaIrRes').textContent());
  await p.locator('#bParaIr > summary').click();
  ok(await p.locator('#piComoRow').isVisible() && !(await p.locator('#piPropio').isVisible()), 'panel: «Como el local» encendido y lo suyo escondido');
  ok(/En tu local: Elegante · Pop · No se permite: gorras/.test(await p.locator('#piComoTxt').textContent()), 'panel: «En tu local: …»', await p.locator('#piComoTxt').textContent());
  await p.locator('#piComoRow input').uncheck();
  ok(await p.locator('#piPropio').isVisible(), 'panel: apagado, lo suyo a la vista');
  ok(await p.locator('[name=pi_dress][value=elegant]').isChecked() && await p.locator('[name=music_styles][value=pop]').isChecked(), 'panel: empieza con lo del local');
  await p.locator('[name=music_styles][value=jazz] + span').click();
  await p.locator('[name=min_age][value="21"] + span').click();
  ok(!(await p.locator('#ninosRow').isVisible()), 'panel: con edad mínima no pregunta «¿Para niños?»');
  ok((await p.locator('#piEdadAyuda').textContent()).includes('lo mira tu equipo en la puerta'), 'panel: 21, lo mira el local');
  ok((await p.locator('#bParaIrRes').textContent()).trim() === 'Elegante · Pop +1 · +21', 'panel: el resumen', await p.locator('#bParaIrRes').textContent());
  // Tocar la elegida la quita.
  await p.locator('[name=pi_dress][value=elegant] + span').click();
  ok(!(await p.locator('[name=pi_dress][value=elegant]').isChecked()), 'panel: tocar la vestimenta elegida la quita');
  await p.locator('[name=pi_dress][value=themed] + span').click();
  ok(await p.locator('#piTemaRow').isVisible(), 'panel: Temática pide «¿cuál?»');
  await p.fill('[name=dress_theme]', 'Años 80');
  await p.fill('[name=entry_notes]', 'Trae el DNI');
  await p.fill('[name=title]', 'Fiesta de prueba');
  const fecha = new Date(Date.now() + 3 * 864e5);
  const loc = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}T22:00`;
  await p.fill('[name=start]', loc);
  await p.locator('#btnBorrador').click();
  await p.waitForTimeout(2500);
  const d = mandado[0] || {};
  ok(d.dress_code === 'themed' && d.dress_theme === 'Años 80' && JSON.stringify(d.music_styles) === JSON.stringify(['jazz', 'pop'])
    && JSON.stringify(d.dress_banned) === JSON.stringify(['caps']) && d.min_age === 21 && d.adults_only === true && d.entry_notes === 'Trae el DNI' && d.for_kids == null,
  'panel: «Guardar borrador» manda «Para ir»', JSON.stringify({ ...d, description: undefined, images: undefined }).slice(0, 600));
  ok(!errores.length, 'panel: sin errores', errores.join(' | '));
  await ctx.close();
}

// ── 2. Sin la migración ───────────────────────────────────────────────────
{
  const { ctx, p, mandado, errores } = await panel({ width: 1280, height: 900 }, { migracion: false });
  ok(await p.locator('#bParaIr').count() === 0 && await p.locator('[name=adults_only]').count() === 1, 'sin la migración: sin el bloque y con el +18 de siempre');
  await p.locator('#bMas > summary').click();
  await p.locator('[name=adults_only]').check();
  await p.fill('[name=title]', 'Fiesta de prueba');
  const fecha = new Date(Date.now() + 3 * 864e5);
  await p.fill('[name=start]', `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}T22:00`);
  await p.locator('#btnBorrador').click();
  await p.waitForTimeout(2500);
  const d = mandado[0] || {};
  ok(d.adults_only === true && !('min_age' in d) && !('music_styles' in d) && !('dress_code' in d), 'sin la migración: se guarda como antes, sin las columnas nuevas', JSON.stringify(Object.keys(d)));
  ok(!errores.length, 'sin la migración: sin errores', errores.join(' | '));
  await ctx.close();
}

// ── 3. Anchos ─────────────────────────────────────────────────────────────
const ANCHOS = [[390, 844], [768, 1024], [1024, 768], [1366, 1024], [1920, 1080]];
for (const [w, h] of ANCHOS) {
  const vp = { width: w, height: h };
  {
    const { ctx, p } = await panel(vp);
    await p.locator('#bParaIr > summary').click();
    await p.locator('#piComoRow input').uncheck();
    await p.locator('[name=min_age][value="25"] + span').click();
    ok(await sinLado(p), `panel ${w}×${h}: sin desplazamiento de lado`);
    await p.locator('#bParaIr').screenshot({ path: `${OUT}/panel-${w}x${h}.png` });
    await ctx.close();
  }
  {
    const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
    await web.conDatos(ctx);
    const p = await ctx.newPage();
    await p.goto(`${web.BASE}/o/${oferta.id}`, { waitUntil: 'networkidle' });
    ok(await p.locator('#para-ir').count() === 1 && await sinLado(p), `ficha ${w}×${h}: «Para ir» y sin desplazamiento de lado`);
    await p.locator('ul.para-ir').scrollIntoViewIfNeeded();
    await p.screenshot({ path: `${OUT}/ficha-${w}x${h}.png`, clip: await p.locator('ul.para-ir').boundingBox().then((b) => ({ x: 0, y: Math.max(0, b.y - 60), width: w, height: Math.min(h, b.height + 120) })) });
    await p.goto(`${web.BASE}/explorar?vista=lista&musica=pop&musica=techno`, { waitUntil: 'networkidle' });
    await p.locator('#que-hoja > summary').click();
    await p.locator('.hoja-musica').scrollIntoViewIfNeeded();
    ok(await p.locator('.hoja-musica input:checked').count() === 2 && await sinLado(p), `¿Qué? ${w}×${h}: «Música» y sin desplazamiento de lado`);
    const caja = await p.locator('.hoja-musica').boundingBox();
    const dentro = await p.evaluate(() => { const f = document.querySelector('.hoja-musica'); const r = f.getBoundingClientRect(); return [...f.querySelectorAll('label')].every((l) => { const x = l.getBoundingClientRect(); return x.left >= r.left - 1 && x.right <= r.right + 1; }); });
    ok(dentro, `¿Qué? ${w}×${h}: las píldoras dentro de su caja`);
    await p.screenshot({ path: `${OUT}/que-${w}x${h}.png`, clip: { x: 0, y: Math.max(0, caja.y - 20), width: w, height: Math.min(h, caja.height + 40) } });
    await ctx.close();
  }
}

await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
