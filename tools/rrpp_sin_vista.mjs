// Dos cambios pequeños de Iván (30-11), en el navegador con la base simulada
// (no se escribe nada de verdad) y Chromium, como la app:
//
//  1. Panel › nueva oferta para RRPP sin ningún RRPP: ni «¿Para qué RRPP?» ni
//     «Todos / Solo algunos»; «Aún no tienes RRPP.» y «Invitar a un RRPP»
//     (abre RRPP en otra pestaña). Al volver a la pestaña con uno ya dado de
//     alta, la elección. Con una invitación pendiente, lo dice.
//  2. La etiqueta de edad común (§4zzz-parair): la lista de publicaciones del
//     panel dice «+21» (no «+18») y «+16» donde toca; sin la migración (la
//     columna `min_age` falla), el «+18» de siempre.
//  3. «Tu código» de «Tu cuenta» con edad mínima 21: «Lleva el DNI: +21»;
//     con 18, nada.
//
// A 390×844, 768×1024, 1024×768, 1366×1024 y 1920×1080, sin desplazamiento de
// lado; capturas en OUT.
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/rrpp_sin_vista.mjs
import { mkdirSync } from 'node:fs';
import { playwright, REF, SUPA, realtimeMudo } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesion, PUBS, rpcs } from './_panel_simulado.mjs';

const { chromium } = playwright();
const OUT = process.env.OUT || 'tools/out/rrpp_sin';
mkdirSync(OUT, { recursive: true });
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };
const ANCHOS = [[390, 844], [768, 1024], [1024, 768], [1366, 1024], [1920, 1080]];
const web = await webConDatos({ puerto: Number(process.env.PORT || 9047) });
const nav = await chromium.launch();
const sinLado = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

// ── 1. El formulario de RRPP sin RRPP ──────────────────────────────────────
async function formRrpp(vp, lista) {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  const R = rpcs('owner');
  await conSesion(ctx, { ...R, business_promoters_list: lista });
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${web.BASE}/panel/publicaciones/nuevo-evento?rrpp=1`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#form', { timeout: 20000 });
  // «Quién la ve» está en «Más opciones».
  const mas = p.locator('#bMas > summary');
  if (await mas.count() && !(await p.locator('#bMas').evaluate((d) => d.open))) await mas.click();
  return { ctx, p, R, errores };
}

for (const [w, h] of ANCHOS) {
  const { ctx, p, errores } = await formRrpp({ width: w, height: h }, []);
  const opc = p.locator('#rrppOpc');
  ok(await opc.isVisible(), `${w}: las opciones de RRPP se ven`);
  ok(await p.locator('#rrppSin').isVisible() && (await p.locator('#rrppSin').textContent()).includes('Aún no tienes RRPP.'), `${w}: «Aún no tienes RRPP.»`);
  ok(!(await p.locator('#rrppElige').isVisible()), `${w}: sin «¿Para qué RRPP?» ni «Todos / Solo algunos»`);
  const enlace = p.locator('#rrppSin a');
  ok((await enlace.textContent()).trim() === 'Invitar a un RRPP' && await enlace.getAttribute('href') === '/panel/rrpp'
    && await enlace.getAttribute('target') === '_blank', `${w}: «Invitar a un RRPP» a RRPP, en otra pestaña`);
  ok(await sinLado(p), `${w}: sin desplazamiento de lado`);
  await opc.scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${OUT}/sin_rrpp_${w}.png` });
  ok(!errores.length, `${w}: sin errores`, errores.join(' | '));
  await ctx.close();
}

{
  // Vuelve de dar de alta a alguien: al volver a la pestaña, la elección.
  const lista = [];
  const { ctx, p } = await formRrpp({ width: 390, height: 844 }, lista);
  await ctx.unroute(`${SUPA}/rest/v1/rpc/business_promoters_list`).catch(() => {});
  await ctx.route(`${SUPA}/rest/v1/rpc/business_promoters_list`, (r) => r.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify([{ id: 'p0000000-0000-4000-8000-000000000001', status: 'active', name: 'Ana RRPP' }]) }));
  await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  await p.waitForSelector('#rrppElige:not([hidden])', { timeout: 5000 }).catch(() => {});
  ok(await p.locator('#rrppElige').isVisible() && !(await p.locator('#rrppSin').isVisible()), 'al volver con un RRPP: la elección');
  await p.locator('[name=promoter_scope][value=some]').check();
  ok(await p.locator('[name=rrpp_elegido]').count() === 1 && (await p.locator('#rrppAlgunos').textContent()).includes('Ana RRPP'), '«Solo algunos» con el nuevo');
  await ctx.close();
}

{
  const { ctx, p } = await formRrpp({ width: 390, height: 844 }, [{ id: 'i1', status: 'invited', email: 'a@b.es' }]);
  ok((await p.locator('#rrppSin').textContent()).includes('Invitación pendiente'), 'con una invitación pendiente, lo dice');
  await ctx.close();
}

// ── 2. La lista de publicaciones ─────────────────────────────────────────────
async function lista(vp, { migracion = true } = {}) {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  const pubs = [{ ...PUBS[0], adults_only: true }, { ...PUBS[1], adults_only: true }, { ...PUBS[2] }, { ...PUBS[3], adults_only: true }];
  await conSesion(ctx, { ...rpcs('owner'), my_business_offers_page: pubs });
  await ctx.route(`${SUPA}/rest/v1/**`, async (route) => {
    const u = new URL(route.request().url());
    const json = (b, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
    const sel = u.searchParams.get('select') || '';
    if (/min_age/.test(sel) && !migracion) return json({ code: '42703', message: 'column offers.min_age does not exist' }, 400);
    if (u.pathname === '/rest/v1/offers' && /min_age/.test(sel)) return json([{ id: pubs[0].id, min_age: 21 }, { id: pubs[1].id, min_age: 25 }, { id: pubs[2].id, min_age: 16 }, { id: pubs[3].id, min_age: null }]);
    if (u.pathname === '/rest/v1/businesses' && /min_age/.test(sel)) {
      const fila = { min_age: null, adults_only: false };
      return json(/vnd\.pgrst\.object/.test(route.request().headers().accept || '') ? fila : [fila]);
    }
    return route.fallback();
  });
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  await p.goto(`${web.BASE}/panel/publicaciones`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.pub-item', { timeout: 20000 });
  const tags = await p.$$eval('.pub-estado .tag.dim', (xs) => xs.map((x) => x.textContent.trim()).filter((t) => /^\+\d+$/.test(t)));
  return { ctx, p, tags, pubs };
}
for (const [w, h] of ANCHOS) {
  const { ctx, p, tags } = await lista({ width: w, height: h });
  ok(JSON.stringify(tags) === JSON.stringify(['+21', '+25', '+16', '+18']), `${w}: la lista dice la edad de verdad`, JSON.stringify(tags));
  ok(await sinLado(p), `${w}: la lista sin desplazamiento de lado`);
  await p.screenshot({ path: `${OUT}/lista_${w}.png` });
  await ctx.close();
}
{
  const { ctx, tags } = await lista({ width: 390, height: 844 }, { migracion: false });
  ok(JSON.stringify(tags) === JSON.stringify(['+18', '+18', '+18']), 'sin la migración: el +18 de siempre', JSON.stringify(tags));
  await ctx.close();
}

// ── 3. «Tu código» ────────────────────────────────────────────────────────────
const U = '0e7717e0-0000-4000-8000-00000000c0de';
const OFFER = 'c0de0000-0000-4000-8000-00000000c0de';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal1', amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }] })}.firma`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'edad@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const SESION = JSON.stringify({ access_token: JWT, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER });
async function codigo(vp, edad) {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); localStorage.setItem('klendar_lang', 'es'); } catch { /* */ } }, [`sb-${REF}-auth-token`, SESION]);
  const rpc = {
    my_consents: { terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true },
    my_businesses: [], offer_tz: 'Europe/Madrid',
    start_redemption: { ok: true, code: 'a1b2c3d4e5f60718293a4b5c', named: false, seats: 1, expires_at: new Date(Date.now() + 3 * 864e5).toISOString(),
      offer_title: 'Sesión de techno', business_name: 'Sala Prueba', offer_kind: 'future_event' },
    offer_marks: { solo: false, charity: false, kid_ages: [], card_requirements: [], listen_url: null, dress: null, dress_banned: [], music: [], min_age: edad, entry_notes: null },
    offer_detail: [{ id: OFFER, title: 'Sesión de techno', kind: 'future_event', business_name: 'Sala Prueba' }],
    my_redemptions: [], my_spot_gifts: [], my_birthday_gifts: [], my_loyalty_gifts: [], my_stamp_rewards: [], my_passes: [], my_queue_turns: [],
  };
  await ctx.route(`${SUPA}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
    if (path.startsWith('/auth/v1/user')) return json(USER);
    if (path.startsWith('/rest/v1/rpc/')) {
      const fn = path.slice('/rest/v1/rpc/'.length);
      // `start_booking` (revisión 3-12, A34): la reserva con respuestas y teléfono, que es la de `start_redemption`.
      const r = rpc[fn] ?? (fn === 'start_booking' ? rpc.start_redemption : undefined);
      return json(r === undefined ? null : r);
    }
    if (path.startsWith('/rest/v1/')) return json([]);
    return json({});
  });
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${web.BASE}/cuenta/codigo/${OFFER}`, { waitUntil: 'networkidle' });
  const conf = p.locator('#confirmaEnlace');
  if (await conf.count()) await conf.click();
  await p.waitForSelector('#qr svg', { timeout: 10000 });
  await p.waitForTimeout(400);
  return { ctx, p, errores };
}
for (const [w, h] of ANCHOS) {
  const { ctx, p, errores } = await codigo({ width: w, height: h }, 21);
  const nota = p.locator('#notaEdad');
  ok(await nota.isVisible() && (await nota.textContent()).trim() === 'Lleva el DNI: +21', `${w}: «Tu código» dice «Lleva el DNI: +21»`);
  ok(await sinLado(p), `${w}: «Tu código» sin desplazamiento de lado`);
  ok(!errores.length, `${w}: «Tu código» sin errores`, errores.join(' | '));
  await p.screenshot({ path: `${OUT}/codigo_${w}.png` });
  await ctx.close();
}
{
  const { ctx, p } = await codigo({ width: 390, height: 844 }, 18);
  ok(!(await p.locator('#notaEdad').isVisible()), 'con 18 (lo mira Klendar), sin la nota');
  await ctx.close();
}

await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
