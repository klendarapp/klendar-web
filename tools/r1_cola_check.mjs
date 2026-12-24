// R1 · A-177 · C55: en la web, tras «Atendido» o «Salir», «Coger otro número»
// (como la app). Con la base simulada (no se escribe nada) y Chromium, a
// 390×844:
//
//  1. Atendido, con la cola abierta y con sitio: «Coger otro número» y «Ver
//     el local»; al tocarlo, sale el formulario de coger número.
//  2. Se salió, con la cola llena: solo «Ver el local».
//  3. No vino: solo «Ver el local» (en la puerta, pregunta).
//  4. C56 (panel): el tope cuenta personas: «13 personas de 20 en la cola» y
//     «Llena» (con su explicación) cuando ya no cabe nadie; «Abierta» si cabe;
//     sin tope, sin la línea.
//  5. Sin errores JS.
//
//   PW=<ruta a playwright> node tools/r1_cola_check.mjs
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesion, rpcs } from './_panel_simulado.mjs';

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
// ── C56: el panel de la cola ───────────────────────────────────────────────
const entrada = (i, estado, gente) => ({ id: `e${i}`, number: i, status: estado, party_size: gente, name: `P${i}`, guest: false,
  joined_at: new Date().toISOString(), call_deadline: null });
async function panel(cola) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  await conSesion(ctx, { ...rpcs('owner'), business_queue: { ok: true, can_manage: true, code: 'ABCDEFGHIJKLMNOP', max_people: 20, call_minutes: 5,
    join_from_profile: false, contact: false, now: new Date().toISOString(), queue: cola } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(String(e)));
  await p.goto(`${web.BASE}/panel/cola`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.cola-cifras', { timeout: 15000 });
  const r = { tag: (await p.locator('.page-head .tag').innerText()).trim(), txt: await p.locator('.cola-cifras').innerText() };
  await ctx.close();
  return r;
}
{
  const r = await panel({ id: 'q1', status: 'open', max_people: 20, call_minutes: 5, waiting: 3, served: 1,
    entries: [entrada(1, 'called', 4), entrada(2, 'waiting', 8), entrada(3, 'waiting', 5), entrada(4, 'waiting', 3), entrada(5, 'served', 2)] });
  ok(r.tag === 'Llena' && /20 personas de 20 en la cola/.test(r.txt) && /Nadie más cabe/.test(r.txt), 'panel: 20 de 20 personas, «Llena» y por qué', JSON.stringify(r));
}
{
  const r = await panel({ id: 'q1', status: 'open', max_people: 20, call_minutes: 5, waiting: 2, served: 0,
    entries: [entrada(1, 'waiting', 6), entrada(2, 'waiting', 7)] });
  ok(r.tag === 'Abierta' && /13 personas de 20 en la cola/.test(r.txt) && !/Nadie más cabe/.test(r.txt), 'panel: 13 de 20, «Abierta»', JSON.stringify(r));
}
{
  const r = await panel({ id: 'q1', status: 'open', max_people: 20, call_minutes: 5, unlimited_people: true, waiting: 1, served: 0,
    entries: [entrada(1, 'waiting', 30)] });
  ok(r.tag === 'Abierta' && !/personas de/.test(r.txt), 'panel: sin tope, sin la línea ni «Llena»', JSON.stringify(r));
}
// Con el servidor lento, el ⋮ que se abre mientras contesta «Ha llegado» sigue
// abierto al repintar la cola (24-12; lo mismo que en «Pedidos listos»).
{
  const con = (estado1) => ({ ok: true, can_manage: true, code: 'ABCDEFGHIJKLMNOP', max_people: 20, call_minutes: 5, join_from_profile: false, contact: false, now: new Date().toISOString(),
    queue: { id: 'q1', status: 'open', max_people: 20, call_minutes: 5, waiting: 2, served: estado1 === 'served' ? 1 : 0, entries: [entrada(1, estado1, 2), entrada(2, 'waiting', 2), entrada(3, 'waiting', 2)] } });
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  await conSesion(ctx, { ...rpcs('owner'), business_queue: con('called') });
  await ctx.route('**/rest/v1/rpc/queue_set_status', async (route) => {
    await new Promise((ya) => { setTimeout(ya, 900); });
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(con('served')) });
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(String(e)));
  await p.goto(`${web.BASE}/panel/cola`, { waitUntil: 'networkidle' });
  await p.click('button[data-llega="e1"]');
  await p.click('.cola-fila[data-entrada="e3"] details.mas summary');
  const llego = await p.waitForFunction(() => !document.querySelector('button[data-llega="e1"]'), null, { timeout: 10000 }).then(() => true, () => false);
  ok(llego && await p.locator('.cola-fila[data-entrada="e3"] details.mas[open]').count() === 1, 'panel: el menú abierto no se cierra al llegar la respuesta');
  await ctx.close();
}
ok(!errores.length, 'sin errores JS', errores.join(' | '));
await nav.close();
await web.cierra?.();
console.log(fallos ? `${fallos} fallo(s)` : 'Todo ok');
process.exit(fallos ? 1 : 0);
