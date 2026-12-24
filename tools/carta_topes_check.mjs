// La carta del panel cuando no cabe (migración 20261299805000 de la app): el
// aviso dice qué sección o qué plato es, con los números que manda la base, en
// los 8 idiomas, y lo escrito sigue en pantalla para volver a guardar. Y con
// una base sin la migración (guarda 80 por sección y dice que sí), se cuenta lo
// guardado y se avisa. Con la base simulada: no toca dev ni prod.
//
//   PW=<ruta a playwright> node tools/carta_topes_check.mjs
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesion, rpcs } from './_panel_simulado.mjs';

const { chromium } = playwright();
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };

const CARTA = [{ id: 's1', name: 'Vinos', items: Array.from({ length: 82 }, (_, i) => ({ id: `i${i}`, name: `Vino ${i + 1}`, description: null, price_cents: 300, allergens: [], is_available: true })) }];
const web = await webConDatos({ puerto: Number(process.env.PORT || 9061) });
const nav = await chromium.launch();
const errores = [];

async function prueba(lang, respuesta) {
  const ctx = await nav.newContext({ viewport: { width: 1200, height: 900 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  await conSesion(ctx, { ...rpcs('owner'), business_menu: CARTA, save_business_menu: respuesta, update_business: { ok: true }, set_menu_files: [] });
  await ctx.addInitScript((l) => { try { localStorage.setItem('klendar_lang', l); } catch { /* */ } }, lang);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(String(e)));
  await p.goto(`${web.BASE}/panel/carta`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-item-del="0:0"]');
  // Un cambio cualquiera enciende «Guardar».
  await p.fill('#menu-url', 'https://ejemplo.com/carta');
  await p.click('#save');
  await p.waitForSelector('.toast:not([hidden]), #toast', { state: 'visible' });
  await p.waitForTimeout(300);
  const r = await p.evaluate(() => ({
    aviso: [...document.querySelectorAll('.toast, #toast')].map((x) => x.textContent.trim()).join(' | '),
    platos: document.querySelectorAll('[data-item-del^="0:"]').length,
    apagado: document.querySelector('#save')?.disabled,
  }));
  await ctx.close();
  return r;
}

const demasiados = { ok: false, error: 'too_many_dishes', section: 'Vinos', count: 501, max: 500 };
const vistos = new Set();
for (const lang of ['es', 'en', 'ca', 'gl', 'eu', 'fr', 'de', 'it']) {
  const r = await prueba(lang, demasiados);
  ok(r.aviso.includes('Vinos') && r.aviso.includes('501') && r.aviso.includes('500') && !vistos.has(r.aviso), `${lang}: dice la sección, cuántos hay y cuántos caben`, r.aviso);
  vistos.add(r.aviso);
  ok(r.platos === 82 && r.apagado === false, `${lang}: lo escrito sigue y se puede volver a guardar`, JSON.stringify(r));
}
for (const [nombre, resp, trozos] of [
  ['secciones', { ok: false, error: 'too_many_sections', count: 101, max: 100 }, ['101', '100']],
  ['secciones sin números (base de antes)', { ok: false, error: 'too_many_sections' }, ['Demasiadas secciones']],
  ['descripción larga', { ok: false, error: 'menu_text_too_long', field: 'description', section: 'Vinos', item: 'Vino 3', count: 600, max: 500 }, ['Vino 3', '500']],
  ['nombre largo', { ok: false, error: 'menu_text_too_long', field: 'item', section: 'Vinos', item: 'Vino 4', count: 130, max: 120 }, ['Vino 4', '120']],
  ['sin nombre', { ok: false, error: 'menu_name_missing', field: 'item', section: 'Vinos', item: '' }, ['Vinos', 'sin nombre']],
  ['sección sin nombre', { ok: false, error: 'menu_name_missing', field: 'section', count: 2 }, ['sección sin nombre']],
  ['precio', { ok: false, error: 'menu_bad_price', section: 'Vinos', item: 'Vino 5' }, ['Vino 5']],
  ['base de antes: guarda 80 de 82', { ok: true, sections: 1, items: 80 }, ['80', '82']],
]) {
  const r = await prueba('es', resp);
  ok(trozos.every((t) => r.aviso.includes(t)) && r.platos === 82 && r.apagado === false, `${nombre}: se dice y no se pierde nada`, JSON.stringify(r));
}
const bien = await prueba('es', { ok: true, sections: 1, items: 82 });
ok(/guardad/i.test(bien.aviso) && !/Solo/.test(bien.aviso) && bien.apagado === true, 'si cabe todo, «guardada» y sin cambios pendientes', JSON.stringify(bien));
ok(!errores.length, 'sin errores de la página', errores.join(' · '));
await nav.close();
await web.cierra?.();
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
