// R1 · A-177 · C55: en la web, tras «Atendido» o «Salir», «Coger otro número»
// (como la app). Con la base simulada (no se escribe nada) y Chromium, a
// 390×844:
//
//  1. Atendido, con la cola abierta y con sitio: «Coger otro número» y «Ver
//     el local»; al tocarlo, sale el formulario de coger número.
//  2. Se salió, con la cola llena: solo «Ver el local».
//  3. No vino: solo «Ver el local» (en la puerta, pregunta).
//  4. Sin errores JS.
//
//   PW=<ruta a playwright> node tools/r1_cola_check.mjs
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesion } from './_panel_simulado.mjs';

const { chromium } = playwright();
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };
const web = await webConDatos({ puerto: Number(process.env.PORT || 9051) });
const nav = await chromium.launch();
const errores = [];
const BIZ = { id: '00000000-0000-4000-8000-000000000b01', name: 'Bar Sonda' };
const cola = (estado, lleno = false) => ({
  business: BIZ, queue: { status: 'open', waiting: 2, full: lleno, wait_minutes: 10, call_minutes: 5 },
  me: { id: '00000000-0000-4000-8000-0000000000e1', number: 7, status: estado, party: 2 }, team: false,
});
async function abre(info) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  await conSesion(ctx, { queue_info: info, my_businesses: [], my_notification_preferences: {},
    my_consents: { terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true, share_plans: true } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(String(e)));
  await p.goto(`${web.BASE}/cuenta/cola/ABCDEFGHIJKLMNOP`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#view h1', { timeout: 15000 });
  return { ctx, p };
}

{
  const { ctx, p } = await abre(cola('served'));
  ok(await p.locator('#cola-otro').count() === 1 && await p.locator('#view a.pill', { hasText: 'Ver el local' }).count() === 1, 'atendido: «Coger otro número» y «Ver el local»');
  await p.click('#cola-otro');
  await p.waitForSelector('#f-cola', { timeout: 5000 }).catch(() => {});
  ok(await p.locator('#f-cola button[type=submit]').count() === 1, 'al tocarlo, el formulario de coger número');
  ok(await p.evaluate(() => document.activeElement?.matches?.('#f-cola button[type=submit]')), 'el foco va a «Coger número»');
  await ctx.close();
}
{
  const { ctx, p } = await abre(cola('left', true));
  ok(await p.locator('#cola-otro').count() === 0 && await p.locator('#view a.pill', { hasText: 'Ver el local' }).count() === 1, 'se salió con la cola llena: solo «Ver el local»');
  await ctx.close();
}
{
  const { ctx, p } = await abre(cola('no_show'));
  ok(await p.locator('#cola-otro').count() === 0, 'no vino: sin «Coger otro número»');
  await ctx.close();
}
ok(!errores.length, 'sin errores JS', errores.join(' | '));
await nav.close();
await web.cierra?.();
console.log(fallos ? `${fallos} fallo(s)` : 'Todo ok');
process.exit(fallos ? 1 : 0);
