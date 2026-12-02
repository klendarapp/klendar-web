// «Lo que se repite» (§4zzz-pubfacil de la app, parte 2): en una lista, lo que
// sale solo cada semana (con sus días, su hora y su «Hasta») y las fechas
// sueltas de lo mismo (cuántas), con cuántas personas lo siguen y su «Más»
// (Editar · Pausar · Terminar · Cancelar · Cambiar el nombre). Base simulada y
// Chromium, a 390×844, 768×1024, 1024×768 y 1366×1024; capturas en OUT.
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/se_repite_check.mjs
import { mkdirSync } from 'node:fs';
import { playwright, realtimeMudo } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesion, rpcs } from './_panel_simulado.mjs';

const { chromium } = playwright();
const OUT = process.env.OUT || 'tools/out/se_repite';
mkdirSync(OUT, { recursive: true });
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };
const web = await webConDatos({ puerto: Number(process.env.PORT || 9057) });
const nav = await chromium.launch();
const S1 = 'a1000000-0000-4000-8000-000000000001';
const S2 = 'a1000000-0000-4000-8000-000000000002';
const R1 = 'b1000000-0000-4000-8000-000000000001';
const O1 = 'c1000000-0000-4000-8000-000000000001';
const datos = {
  ...rpcs('owner'),
  my_business_series: [
    { id: S1, name: 'Café y tostada por 2,50 €', status: 'active', followers: 12, dates: 5, upcoming: 1, offer_ids: [O1], rule_id: R1 },
    { id: S2, name: 'Conciertos de enero', status: 'active', followers: 7, dates: 3, upcoming: 3, offer_ids: [O1] },
  ],
  my_offer_rules: [
    { id: R1, title: 'Café y tostada por 2,50 €', kind: 'flash_offer', weekdays: [1, 2, 3, 4], start_time: '08:00', duration_min: 180, is_active: true, series_id: S1, followers: 12, ends_on: '2026-12-31', offer_id: O1 },
  ],
};
for (const [w, h] of [[390, 844], [768, 1024], [1024, 768], [1366, 1024]]) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  await conSesion(ctx, datos);
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${web.BASE}/panel/series`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.lqr-lista', { timeout: 20000 });
  ok((await p.locator('h1').textContent()).trim() === 'Lo que se repite', `${w}: el título`);
  const filas = await p.locator('.lqr-fila').allTextContents();
  ok(filas.length === 2, `${w}: dos filas`, String(filas.length));
  ok(/lun, mar, mié, jue · 08:00–11:00 · hasta el \d+ dic\.? · La siguen 12 personas/i.test(filas[0].replace(/\s+/g, ' ')), `${w}: cada semana, con días, horas, «hasta» y quién la sigue`, filas[0].replace(/\s+/g, ' '));
  ok(/3 fechas/.test(filas[1]), `${w}: las fechas sueltas, cuántas`, filas[1].replace(/\s+/g, ' '));
  await p.locator('.lqr-fila').first().locator('summary').click();
  const menu = (await p.locator('.lqr-fila').first().locator('.mas-menu').textContent()).replace(/\s+/g, ' ');
  ok(['Editar', 'Pausar', 'Terminar (no habrá más fechas)', 'Cancelar (también las próximas)'].every((x) => menu.includes(x)), `${w}: Editar · Pausar · Terminar · Cancelar`, menu);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${w}: sin desplazamiento de lado`);
  await p.screenshot({ path: `${OUT}/lo_que_se_repite_${w}.png`, fullPage: true });
  ok(!errores.length, `${w}: sin errores`, errores.join(' | '));
  await ctx.close();
}
await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
