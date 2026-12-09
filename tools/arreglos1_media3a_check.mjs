// Revisión de casos del 3-12, prioridad Media, tanda 3a (RUNBOOK de la app,
// «Prioridad Media, tanda 3a»), en el panel y «Tu cuenta» con un Supabase de
// mentira:
//
//   A42  «Dar en el momento»: con el permiso de ubicación ya dado, el QR se
//        abre con dónde está (`p_lat`/`p_lng`); contra una base sin eso
//        (PGRST202), otra vez sin él; sin permiso, nunca se pide;
//   A44  el QR de cliente: «Descontar varios» (solo con `multi_use` y dos usos
//        o más) pregunta cuántos y llama a `use_pass` con `p_count`;
//   A45  Desde Edad 18 (Iván, 9-12-2026) no hay bonos ni premios +18: si una
//        base de antes aún dice `adults_only`, nada de «mayores de 18».
//
//   PW=<ruta a playwright> node tools/arreglos1_media3a_check.mjs
import { playwright, REF, SUPA, realtimeMudo, servidorSeguro } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';

let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLA:', m); } else console.log('ok:', m); };

const { chromium } = playwright();
const web = process.env.BASE ? null : await webConDatos({ puerto: Number(process.env.PORT || 8854) });
const BASE = process.env.BASE || web.BASE;
await servidorSeguro(BASE);
const U = '0e7717e0-0000-4000-8000-00000000a3a0';
const BIZ = 'b1000000-0000-4000-8000-00000000a3a0';
const KEY = '0123456789abcdef';
const SECRET = '00112233445566778899aabbccddeeff00112233';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
  sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal2',
  amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
})}.firma`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'media3a.prueba@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const sesion = () => JSON.stringify({ access_token: jwt(), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER });
/** Lo que contesta la base cuando no tiene la función con esos argumentos. */
const SIN_FUNCION = { __status: 404, code: 'PGRST202', message: 'Could not find the function public.spot_give_start(p_accuracy, p_lat, p_lng) in the schema cache' };

function supabaseFalso(estado) {
  return async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname;
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    let body = {};
    try { body = req.postDataJSON() || {}; } catch { /* sin cuerpo */ }
    if (p.startsWith('/auth/v1/user')) return json(USER);
    if (p.startsWith('/auth/v1/')) return json({});
    if (p.startsWith('/functions/')) return json({ ok: true });
    if (p.startsWith('/rest/v1/rpc/')) {
      const fn = p.slice('/rest/v1/rpc/'.length);
      estado.llamadas.push([fn, body]);
      const r = estado.rpc[fn];
      if (r !== undefined) {
        const v = typeof r === 'function' ? r(body) : r;
        if (v && v.__status) { const { __status, ...resto } = v; return json(resto, __status); }
        return json(v);
      }
      return json(null);
    }
    if (p.startsWith('/rest/v1/app_config')) return json([]);
    if (p.startsWith('/rest/v1/')) return json([]);
    return json({});
  };
}

async function contexto(nav, { rpc = {}, ubicacion = false } = {}) {
  const ctx = await nav.newContext({
    viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid',
    ...(ubicacion ? { geolocation: { latitude: 36.218, longitude: -4.4, accuracy: 15 }, permissions: ['geolocation'] } : {}),
  });
  await ctx.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); localStorage.setItem('klendar_lang', 'es'); } catch { /* */ } }, [`sb-${REF}-auth-token`, sesion()]);
  const estado = { llamadas: [], rpc: {} };
  Object.assign(estado.rpc, {
    my_consents: { terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true },
    my_businesses: [{ id: BIZ, name: 'Bar Tanda', role: 'owner', verification_status: 'verified', is_active: true, time_zone: 'Europe/Madrid', city: 'Málaga' }],
    business_is_organizer: false,
    my_entity_application: { entity_kind: null, can_apply: true, why: null, application: null },
    my_subscription: { plan_slug: 'standard', plan_names: { es: 'Klendar', en: 'Klendar' }, status: 'active', period_end: '2027-01-01T00:00:00Z',
      payment_method: 'transfer', price_cents: 1990, active_offers: 0, max_active_offers: null, has_analytics: true,
      billing: { enabled: true, blocked: false, hold: null, block_soon: false, block_kind: null } },
    business_stats: { redemptions_30d: 0 },
    my_business_offers: [],
    business_tools_overview: { ok: true, can_edit: true, team: { members: 1 }, series: { rules_active: 0 } },
    my_blocks: [],
    my_tastes: { categories: ['bares'], asked_at: '2026-01-01T00:00:00Z' },
    spot_give_options: { ok: true, blocked: false, cards: [], passes: [], recent_gifts: [] },
    spot_give_start: (b) => ({
      ok: true, id: 's1', key: KEY, secret: SECRET, step: 30, now: Math.floor(Date.now() / 1000),
      expires_at: new Date(Date.now() + 3 * 3600e3).toISOString(), idle_at: new Date(Date.now() + 600e3).toISOString(),
      max_people: b.p_max_people ?? null, business_id: BIZ, kind: b.p_kind, label: b.p_gift, gift: b.p_gift, adults_only: false,
    }),
    spot_give_status: { ok: true, live: true, count: 0, recent: [] },
    spot_give_end: { ok: true },
  }, rpc);
  await ctx.route(`${SUPA}/**`, supabaseFalso(estado));
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  p.setDefaultTimeout(15000);
  return { ctx, p, estado, errores };
}
const llamadas = (estado, fn) => estado.llamadas.filter(([f]) => f === fn).map(([, b]) => b);

async function momento(p) {
  await p.goto(`${BASE}/panel/momento`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#momentoForm');
  await p.check('input[name=kind][value=gift]');
  await p.fill('input[name=gift]', 'Un llavero');
  await p.click('#momentoForm button[type=submit]');
  await p.waitForSelector('#momentoCaja svg');
}

const scan = (extra = {}) => ({
  ok: true, scan_id: 's1', scan_until: '2099-01-01T00:00:00Z', business_id: BIZ, customer: { name: 'Ana' }, can_manage: true,
  passes: [{ id: 'p1', name: '10 cafés', uses_left: 4, uses_total: 10, state: 'active', uses: [] }],
  types: [{ id: 't1', name: '10 cañas', uses: 10, price_cents: 1500 }], stamp_cards: [], ...extra,
});
async function escanea(p) {
  await p.goto(`${BASE}/panel/validar`);
  await p.waitForSelector('#code');
  await p.fill('#code', '0123456789abcdef.1234567890.0123456789ab');
  await p.click('#go');
  await p.waitForSelector('.bono-cliente');
}

const nav = await chromium.launch();
try {
  // A42 — con permiso: manda dónde.
  {
    const { ctx, p, estado, errores } = await contexto(nav, { ubicacion: true });
    await momento(p);
    const l = llamadas(estado, 'spot_give_start');
    ok(l.length === 1 && Math.abs(l[0].p_lat - 36.218) < 1e-6 && Math.abs(l[0].p_lng + 4.4) < 1e-6 && l[0].p_accuracy > 0,
      `A42: con el permiso dado, el QR se abre con dónde está (${JSON.stringify(l[0] || {})})`);
    ok(!errores.length, `A42 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  // A42 — una base sin eso: otra vez, sin dónde.
  {
    const { ctx, p, estado, errores } = await contexto(nav, {
      ubicacion: true,
      rpc: {
        spot_give_start: (b) => ('p_lat' in b ? SIN_FUNCION : {
          ok: true, id: 's1', key: KEY, secret: SECRET, step: 30, now: Math.floor(Date.now() / 1000),
          expires_at: new Date(Date.now() + 3 * 3600e3).toISOString(), business_id: BIZ, kind: b.p_kind, label: b.p_gift, gift: b.p_gift,
        }),
      },
    });
    await momento(p);
    const l = llamadas(estado, 'spot_give_start');
    ok(l.length === 2 && 'p_lat' in l[0] && !('p_lat' in l[1]), `A42: sin la migración, se repite sin dónde (${l.length} llamadas)`);
    ok(!errores.length, `A42 (base de antes) sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  // A42 — sin permiso: ni se pide ni se manda.
  {
    const { ctx, p, estado, errores } = await contexto(nav);
    await momento(p);
    const l = llamadas(estado, 'spot_give_start');
    ok(l.length === 1 && !('p_lat' in l[0]), 'A42: sin permiso, como antes');
    ok(!errores.length, `A42 (sin permiso) sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  // A44 — «Descontar varios».
  {
    const usado = (b) => ({ ...scan({ multi_use: true }), use_id: 'u1', count: b.p_count || 1, pass_id: 'p1', uses_left: 4 - (b.p_count || 1), uses_total: 10, name: '10 cafés' });
    const { ctx, p, estado, errores } = await contexto(nav, { rpc: { pass_scan: scan({ multi_use: true }), use_pass: usado } });
    await escanea(p);
    ok(await p.locator('[data-usa-varios]').count() === 1, 'A44: con `multi_use`, «Descontar varios»');
    await p.click('[data-usa-varios]');
    const dlg = p.locator('#modal[open]');
    await dlg.waitFor();
    ok(/¿Cuántos usos descuentas\?/.test(await dlg.innerText()), 'A44: pregunta cuántos');
    ok((await dlg.locator('button[type=submit]').innerText()).trim() === 'Descontar 2 usos', 'A44: de serie, 2');
    await dlg.locator('[data-ct-paso="1"]').click();
    ok((await dlg.locator('button[type=submit]').innerText()).trim() === 'Descontar 3 usos', 'A44: el botón dice cuántos');
    await dlg.locator('[data-ct-paso="1"]').click();
    ok(await dlg.locator('[data-ct-paso="1"]').isDisabled(), 'A44: no más de los que quedan (4)');
    await dlg.locator('[data-ct-paso="-1"]').click();
    await dlg.locator('button[type=submit]').click();
    await p.waitForFunction(() => /usos descontados/.test(document.querySelector('#toasts')?.textContent || ''));
    const l = llamadas(estado, 'use_pass');
    ok(l.length === 1 && l[0].p_count === 3 && l[0].p_scan === 's1', `A44: \`use_pass\` con p_count = 3 (${JSON.stringify(l[0] || {})})`);
    ok(/3 usos descontados\. Queda 1 de 10\./.test(await p.locator('#toasts').textContent()), 'A44: «3 usos descontados. Queda 1 de 10.»');
    ok(!errores.length, `A44 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  // A44 — una base de antes (sin `multi_use`): solo «Descontar un uso».
  {
    const { ctx, p, errores } = await contexto(nav, { rpc: { pass_scan: scan() } });
    await escanea(p);
    ok(await p.locator('[data-usa-varios]').count() === 0 && await p.locator('[data-usa]').count() === 1, 'A44: sin `multi_use`, como antes');
    ok(!errores.length, `A44 (base de antes) sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  // A45 — Edad 18: ya no hay «Es para mayores de 18…» (la base de antes aún
  // podría decir `adults_only`: sale el error general, sin hablar de edad).
  {
    const { ctx, p, errores } = await contexto(nav, { rpc: { pass_scan: scan({ multi_use: true }), sell_pass: { ok: false, error: 'adults_only' } } });
    await escanea(p);
    await p.click('#bono-cargar');
    const dlg = p.locator('#modal[open]');
    await dlg.waitFor();
    await dlg.locator('button[type=submit]').click();
    // Tras elegir el bono, «¿Seguro?» (si lo pregunta).
    const seguro = p.locator('#modal[open] button[type=submit]');
    await seguro.click({ timeout: 3000 }).catch(() => null);
    await p.waitForTimeout(1500);
    const texto = await p.locator('body').textContent().catch(() => '');
    ok(!/mayores de 18/.test(texto || ''), 'A45: sin «Es para mayores de 18…» al cargar un bono (Edad 18)');
    ok(!errores.length, `A45 (bono) sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
} finally {
  await nav.close();
}
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
if (web) await web.cierra();
process.exit(fallos ? 1 : 0);
