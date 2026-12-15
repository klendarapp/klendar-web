// R1 · A-166 · C103: «Lo que más usas» en el panel web (Negocio), como la app
// (`tool_usage.dart`, §4zzc). Con la base simulada (no se escribe nada de
// verdad) y Chromium, a 390×844:
//
//  1. Sin uso y sin la migración (`merge_tool_usage` no existe): «Para
//     empezar» con las típicas de su tipo, solo de lo que ya sale en Negocio.
//  2. Tocar una baldosa la cuenta en este navegador
//     (`klendar.herr.usos.<cuenta>.<negocio>`, que se borra al cerrar sesión).
//  3. Con el interruptor encendido (la base devuelve lo de la cuenta): «Lo que
//     más usas» con lo más usado primero, lo junta en el navegador (el mayor)
//     y cada toque se manda a la cuenta.
//  4. Sin errores JS.
//
//   PW=<ruta a playwright> node tools/r1_usos_check.mjs
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesion, rpcs } from './_panel_simulado.mjs';

const { chromium } = playwright();
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };

const web = await webConDatos({ puerto: Number(process.env.PORT || 9047) });
const nav = await chromium.launch();
const errores = [];

async function abre(cuenta) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  const R = rpcs('owner');
  const llamadas = [];
  if (cuenta) R.merge_tool_usage = cuenta;
  await conSesion(ctx, R);
  await ctx.route('**/rest/v1/rpc/merge_tool_usage', async (route) => {
    llamadas.push(JSON.parse(route.request().postData() || '{}'));
    if (cuenta) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(cuenta) });
    return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST202', message: 'no existe' }) });
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(String(e)));
  await p.goto(`${web.BASE}/panel/negocio`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#negTodo .neg-tiles', { timeout: 15000 });
  return { ctx, p, llamadas };
}
const fila = (p) => p.evaluate(() => {
  const s = document.querySelector('#negUsos section');
  return s ? { titulo: s.querySelector('h2').textContent.trim(), claves: [...s.querySelectorAll('[data-neg]')].map((a) => a.dataset.neg) } : null;
});
const enGrupos = (p) => p.$$eval('#negTodo .neg-grupo:not(.neg-usos) [data-neg]', (as) => as.map((a) => a.dataset.neg));
const usos = (p) => p.evaluate(() => {
  const k = Object.keys(localStorage).find((x) => x.startsWith('klendar.herr.usos.'));
  return k ? { k, v: JSON.parse(localStorage.getItem(k)) } : null;
});

// ── 1 y 2. Sin migración ───────────────────────────────────────────────────
{
  const { ctx, p } = await abre(null);
  const f = await fila(p);
  const grupos = await enGrupos(p);
  ok(f && f.titulo === 'Para empezar' && f.claves.length >= 3 && f.claves.length <= 6, 'sin uso: «Para empezar» con 3 a 6', JSON.stringify(f));
  ok(f && f.claves.every((k) => grupos.includes(k)), 'solo lo que ya sale en Negocio', JSON.stringify(f));
  // Una baldosa que navega dentro del panel: «Reseñas».
  await p.click('#negTodo .neg-grupo:not(.neg-usos) [data-neg="reviews"]');
  await p.waitForTimeout(400);
  const u = await usos(p);
  ok(u && u.k.endsWith('.' + (await p.evaluate(() => BIZ.id))) && u.v.reviews?.[0] === 1, 'tocar una baldosa la cuenta en este navegador', JSON.stringify(u));
  await ctx.close();
}

// ── 3. Con el interruptor encendido ────────────────────────────────────────
{
  const ahora = Date.now();
  const { ctx, p, llamadas } = await abre({ queue: [9, ahora - 1000], stamps: [4, ahora - 5000], report: [4, ahora] });
  await p.waitForTimeout(500);
  const f = await fila(p);
  ok(f && f.titulo === 'Lo que más usas' && JSON.stringify(f.claves.slice(0, 3)) === JSON.stringify(['queue', 'report', 'stamps']),
    'con la cuenta: «Lo que más usas», lo más usado primero (a igualdad, lo último)', JSON.stringify(f));
  const u = await usos(p);
  ok(u && u.v.queue?.[0] === 9, 'lo de la cuenta, también en el navegador', JSON.stringify(u));
  const antes = llamadas.length;
  await p.click('#negUsos [data-neg="queue"]');
  await p.waitForTimeout(400);
  ok(llamadas.length === antes + 1 && llamadas.at(-1)?.p_usage?.queue?.[0] === 10, 'cada toque se manda a la cuenta (una vez más)', JSON.stringify(llamadas.at(-1)));
  await ctx.close();
}

ok(!errores.length, 'sin errores JS', errores.join('\n'));
await nav.close();
await web.cierra?.();
console.log(fallos ? `\n${fallos} fallo(s).` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
