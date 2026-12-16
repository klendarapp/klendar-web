// R1 · A-177 · C104: nombres que dicen lo que hay. Con la base simulada (no se
// escribe nada de verdad) y Chromium, a 390×844:
//
//  1. La baldosa «Reservar y pedir» de Negocio lleva a «Contacto y redes»
//     con `?a=enlaces` y deja la pantalla en el apartado «Reservar y pedir»
//     (con el foco en su título, para el lector de pantalla).
//  2. En «Tu ficha», la parte que era «Datos para Klendar» se llama
//     «NIF o CIF (no se ve en tu ficha)» (solo la ve el propietario).
//  3. Sin errores JS.
//
//   PW=<ruta a playwright> node tools/r1_c104_check.mjs
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesion, rpcs } from './_panel_simulado.mjs';

const { chromium } = playwright();
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };

const web = await webConDatos({ puerto: Number(process.env.PORT || 9049) });
const nav = await chromium.launch();
const errores = [];
const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
await web.conDatos(ctx);
await conSesion(ctx, rpcs('owner'));
const p = await ctx.newPage();
p.on('pageerror', (e) => errores.push(String(e)));

// ── 1. La baldosa ──────────────────────────────────────────────────────────
await p.goto(`${web.BASE}/panel/negocio`, { waitUntil: 'networkidle' });
await p.waitForSelector('#negTodo .neg-tiles', { timeout: 15000 });
const href = await p.getAttribute('#negTodo [data-neg="links"]', 'href');
ok(href && href.startsWith('/panel/ficha/contacto?a=enlaces'), 'la baldosa lleva a «Reservar y pedir» dentro de Contacto', String(href));
await p.click('#negTodo [data-neg="links"]');
await p.waitForSelector('#enlacesTit', { timeout: 15000 });
await p.waitForTimeout(800);
const llega = await p.evaluate(() => {
  const t = document.querySelector('#enlacesTit');
  const r = t.getBoundingClientRect();
  return { foco: document.activeElement === t, texto: t.textContent.trim(), top: Math.round(r.top), y: scrollY, visible: r.top >= 0 && r.bottom <= innerHeight };
});
ok(llega.texto === 'Reservar y pedir', 'el apartado se llama como la baldosa', llega.texto);
ok(llega.foco, 'el foco queda en el título «Reservar y pedir»');
ok(llega.visible, 'el título queda a la vista (arriba, o abajo del todo si la página no da para más)', JSON.stringify(llega));

// ── 2. «Tu ficha» ──────────────────────────────────────────────────────────
await p.goto(`${web.BASE}/panel/ficha`, { waitUntil: 'networkidle' });
await p.waitForTimeout(800);
const cuerpo = await p.evaluate(() => document.body.innerText);
ok(cuerpo.includes('NIF o CIF (no se ve en tu ficha)'), 'la parte del NIF dice lo que es');
ok(!cuerpo.includes('Datos para Klendar'), 'ya no sale «Datos para Klendar»');

ok(!errores.length, 'sin errores JS', errores.join(' | '));
await nav.close();
await web.cierra?.();
console.log(fallos ? `${fallos} fallo(s)` : 'Todo ok');
process.exit(fallos ? 1 : 0);
