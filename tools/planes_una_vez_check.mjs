// «Tus planes»: lo guardado que además tiene un código, vivo o ya usado, sale
// una sola vez, en la lista (también tras «Ver más») y en el calendario, y ese
// día cuenta lo que hay (repaso del 25-12; en la app, test/planes_una_vez_test.dart).
// Con la base simulada.
//
//   PW=<ruta a playwright> node tools/planes_una_vez_check.mjs
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesionCuenta } from './_cuenta_simulado.mjs';

const { chromium } = playwright();
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };
// Con hora fija: con la de verdad, entre las 6:00 y las 6:05 lo de hace cinco
// minutos sería de anoche y la prueba fallaría sola.
const AHORA = '2027-01-15T21:00:00+01:00';
const iso = (min) => new Date(Date.parse(AHORA) + min * 60e3).toISOString();
const A = '0b000000-0000-4000-8000-0000000c0e01';
const id = (n) => `f0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// Eventos de hoy que acabaron hace un rato: `vivo`, con el código aún sin usar;
// `usado`, ya canjeado; `solo`, sin código. Y uno muy antiguo, en «Ver más».
const evento = (n, title, min) => ({
  id: id(n), business_id: A, business_name: 'Bar Sonda', kind: 'future_event', title, category_id: null, distance_m: 0, status: 'active',
  event_at: iso(min), event_end_at: iso(min + 1), moment: iso(min + 1), redeem_start_at: null, redeem_end_at: null,
});
const canje = (n, title, min, extra = {}) => ({
  id: `f1000000-0000-4000-8000-${String(n).padStart(12, '0')}`, offer_id: id(n), offer_title: title, business_id: A, business_name: 'Bar Sonda',
  status: 'pending', code: 'ABCDEF123456', created_at: iso(min), event_at: iso(min), expires_at: iso(60), kind: 'future_event', seats: 1, ...extra,
});
const HOY = [evento(1, 'Plan vivo', -5), evento(2, 'Plan usado', -5), evento(3, 'Plan solo', -5)];
// La primera parte de lo pasado, llena (20): así sale «Ver más».
const PRIMERA = [...HOY, ...[...Array(17)].map((_, i) => evento(20 + i, `Relleno ${i}`, -60 * 24 * (3 + i)))];
const SEGUNDA = [evento(4, 'Plan antiguo', -60 * 24 * 40), evento(5, 'Plan antiguo solo', -60 * 24 * 41)];
const usado = (n, title, min) => canje(n, title, min, { status: 'validated', validated_at: iso(min), expires_at: iso(min + 1) });
const DATOS = {
  my_saved_offers: (a) => (a.p_when !== 'past' ? [] : a.p_before ? SEGUNDA : PRIMERA),
  my_redemptions: [canje(1, 'Plan vivo', -5), usado(2, 'Plan usado', -5), usado(4, 'Plan antiguo', -60 * 24 * 40)],
};

const web = await webConDatos({ puerto: Number(process.env.PORT || 9273) });
const nav = await chromium.launch();
async function abre(ruta, datos = DATOS, reloj = AHORA) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.clock.setSystemTime(new Date(reloj));
  await web.conDatos(ctx);
  await conSesionCuenta(ctx, datos);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${web.BASE}${ruta}`, { waitUntil: 'load' });
  await p.waitForSelector('.olist', { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(400);
  const veces = (texto) => p.evaluate((t) => [...document.querySelectorAll('.olist')]
    .flatMap((l) => l.innerText.split('\n')).filter((x) => x.trim() === t).length, texto);
  return { ctx, p, errores, veces };
}

{
  const { ctx, p, errores, veces } = await abre('/cuenta/planes');
  for (const t of ['Plan vivo', 'Plan usado', 'Plan solo', 'Plan antiguo']) ok(await veces(t) === 1, `lista: «${t}», una vez`, String(await veces(t)));
  await p.locator('[data-ver-mas="pasados"]').click();
  await p.waitForFunction(() => document.body.innerText.includes('Plan antiguo solo'), null, { timeout: 10000 }).catch(() => {});
  for (const t of ['Plan antiguo', 'Plan antiguo solo']) ok(await veces(t) === 1, `lista, tras «Ver más»: «${t}», una vez`, String(await veces(t)));
  ok(!errores.length, 'lista: sin errores', errores.join(' | '));
  await ctx.close();
}
{
  const { ctx, p, errores, veces } = await abre('/cuenta/planes?vista=calendario');
  for (const t of ['Plan vivo', 'Plan usado', 'Plan solo']) ok(await veces(t) === 1, `calendario: «${t}», una vez`, String(await veces(t)));
  const dia = p.locator('.pl-dia.hoy');
  ok(/: 3$/.test(await dia.getAttribute('aria-label') || ''), 'calendario: hoy cuenta tres', await dia.getAttribute('aria-label'));
  ok(await dia.locator('.pe').count() === 1 && await dia.locator('.pf').count() === 0, 'calendario: el punto de «Eventos»');
  ok(!errores.length, 'calendario: sin errores', errores.join(' | '));
  await ctx.close();
}
// El grupo de esta noche sigue en Planes a la 1:30 (el día va hasta las 6:00,
// como en la app y en la base); a las 6:30, ya no.
const GRUPO = { id: 'f2000000-0000-4000-8000-000000000001', status: 'accepted', event_date: '2027-01-15', people: 12, kind: 'dinner', targets: [{ status: 'accepted', business: { id: A, name: 'Bar Sonda' } }] };
for (const [reloj, veces, caso] of [['2027-01-16T01:30:00+01:00', 1, 'a la 1:30, el grupo de esa noche'], ['2027-01-16T06:30:00+01:00', 0, 'a las 6:30, el de anoche ya no']]) {
  const { ctx, p } = await abre('/cuenta/planes', { ...DATOS, my_group_requests: [GRUPO] }, reloj);
  const n = await p.locator('[data-plan-grupo]').count();
  ok(n === veces, caso, String(n));
  await ctx.close();
}

await nav.close();
await web.cierra?.();
console.log(fallos ? `${fallos} fallo(s)` : 'Todo bien.');
process.exit(fallos ? 1 : 0);
