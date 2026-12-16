// Prueba del bloqueo sin pago y de la pausa por cierre en la web local, con
// una sesión simulada (Supabase contestado aquí: no toca dev ni manda nada).
//
//  1. Panel bloqueado (propietario): el menú solo lleva Resumen, Validar
//     códigos, Tu plan y Dar de baja; el resumen, el aviso con «Pagar»
//     (coral, a «Tu plan»), «Validar códigos», descargar los datos y darse de
//     baja; cualquier otra pantalla vuelve al resumen; «Tu plan» con el pago
//     (tarjeta o domiciliación) y, en Canarias, sin IVA y con su nota.
//  1b. Bloqueado con su causa (`block_cause`, migración 20261285610000 de la
//     app): el texto del aviso de la app con su fecha, la cola de
//     tranquilidad y «Elegir tu plan» / «Pagar el plan» / «Escríbenos»; el
//     encargado, sin botón; «Tu plan» igual; en francés, traducido.
//  2. Panel bloqueado (encargado): sin «Pagar», «Solo el propietario…».
//  2b. Panel bloqueado y en pausa (personal): lo que da la base al personal
//     (`billing_detail` false, migración 20261284700000 de la app): «Ahora
//     no se puede publicar… Habla con el propietario», sin el motivo ni nada
//     del cobro, y «Validar códigos».
//  3. Panel en pausa por cierre: «Cerrado temporalmente hasta el…» y «Volver
//     a abrir» (manda `resume` a la Edge Function `billing`).
//  4. Se bloquea pronto: un aviso arriba con «Pagar»; un recibo devuelto, con
//     «Escribir a soporte».
//  5. «Pausar mi plan…»: sin fecha (`days: null`) y hasta un día (`days`).
//  5b. «Tu plan» (Iván, 3-12, C108): la tarjeta «Pausar mi plan» y, al final y
//     separada, «Dar de baja el negocio» (antes «Dejar Klendar»; un solo
//     nombre desde P06 · L17) a /panel/baja, solo al propietario; con
//     Stripe, «Cancelar la suscripción, traspasarlo o eliminarlo». A 390, 820
//     y 1366, sin salirse de lado.
//  6. Admin, «Planes y pagos → Cobro con tarjeta»: bloqueados y en pausa,
//     «Se bloquean pronto», «Desbloquear hasta…», «Comprobar ahora» y los
//     ajustes (bloqueo, pausa, formas de pago, IVA no sujeto).
//  8. El arranque del bloqueo (`block_from`): «Mi negocio» con el aviso de
//     quien ya tenía la prueba acabada (motivo `start`) y el del «Gratis de
//     lanzamiento» con fecha de fin (se avisa con un mes); el admin enseña y
//     guarda la fecha del bloqueo.
//  7. La ficha pública (`/b/<id>`, las Functions de verdad con un Supabase de
//     mentira): «No disponible ahora mismo» / «Cerrado temporalmente hasta
//     el…», sin publicaciones ni novedades y con `noindex`.
//
// Chromium y WebKit, móvil y escritorio. Capturas en OUT.
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/bloqueo_check.mjs
// Sin BASE arranca su serve_dev (con Supabase cortado) en PANEL_PORT, 8795;
// con BASE usa ese (SUPABASE_BLOQUEADO=1 PORT=… node tools/serve_dev.mjs).
// La ficha arranca otro en FICHA_PORT, 8796, contra un Supabase de mentira
// en FALSO_PORT, 8797.
// Las baldosas se cuentan en sus grupos: la fila «Lo que más usas» /
// «Para empezar» (R1, C103) repite algunas arriba, como en la app.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { adminDe, playwright, REF, servidorSeguro, SUPA } from './_supabase_simulado.mjs';

const { chromium, webkit } = playwright();

const SERVE_DEV = fileURLToPath(new URL('./serve_dev.mjs', import.meta.url));
/** Un serve_dev en [puerto] (hereda SUPABASE_BLOQUEADO), cuando ya contesta (como mucho 15 s). */
async function serveDev(puerto, entorno = {}) {
  const hijo = spawn(process.execPath, [SERVE_DEV], { env: { ...process.env, PORT: String(puerto), ...entorno }, stdio: 'ignore' });
  process.on('exit', () => { try { hijo.kill(); } catch { /* ya */ } });
  for (let i = 0; i < 150; i += 1) {
    try { if ((await fetch(`http://localhost:${puerto}/__supabase_bloqueado`)).ok) break; } catch { /* aún no */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  return hijo;
}

// El panel y el admin no leen nada de las Functions: un serve_dev con
// Supabase cortado basta (el navegador lo contesta supabaseFalso, abajo).
const servidorPanel = process.env.BASE ? null : await serveDev(Number(process.env.PANEL_PORT || 8795));
const BASE = process.env.BASE || `http://localhost:${Number(process.env.PANEL_PORT || 8795)}`;
// El admin, en su host (admin.localhost; §4zzz-admindom).
const ADMIN = adminDe(BASE);
// La web local no puede llegar a Supabase (ver _supabase_simulado).
await servidorSeguro(BASE);
// Las capturas, en tools/out/ (git las ignora): en la raíz se publicaban
// en klendar.app (revisión del 3-11-2026, 5.4).
const OUT = process.env.OUT || 'tools/out';
(await import('node:fs')).mkdirSync(OUT, { recursive: true });
const SOLO = process.env.SOLO || '';
const FICHA_PORT = Number(process.env.FICHA_PORT || 8796);
const FALSO_PORT = Number(process.env.FALSO_PORT || 8797);
const U = '0e7717e0-0000-4000-8000-00000000b10c';
const BIZ = 'b1000000-0000-4000-8000-00000000b10c';
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO:', m); } else console.log('ok:', m); };

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
  sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal2',
  amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
})}.firma`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'bloqueo.prueba@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const sesion = () => JSON.stringify({ access_token: jwt(), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER });

const hoy = () => new Date().toISOString().slice(0, 10);
const masDias = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

/** `billing` de `my_subscription` con lo de siempre y lo que cambie. */
const billing = (x = {}) => ({
  enabled: true, block_enabled: true, pause_enabled: true, provider: 'none', past_due_since: null, grace_until: null,
  hold: null, hold_since: null, blocked: false, block_kind: null, block_on: null, block_soon: false, processing: false,
  dispute: false, unblocked_until: null, interval: null, quantity: null, next_billing_at: null, next_amount_cents: null,
  cancel_at_period_end: false, ends_at: null, paused_until: null, paused_since: null, tax_region: 'peninsula', tax_exempt: false, ...x,
});
const NOMBRES = { es: 'Klendar', en: 'Klendar' };
const sub = (x = {}, b = {}) => ({
  plan_slug: 'standard', plan_names: NOMBRES, status: 'active', period_end: masDias(20), payment_method: 'transfer',
  price_cents: 1990, active_offers: 0, max_active_offers: null, has_analytics: true, boosts_included: 0, boosts_used: 0,
  ...x, billing: billing(b),
});
const PLANES = [{ slug: 'standard', names: NOMBRES, prices: {
  month: { tiers: [{ up_to: null, unit_cents: 1990 }], mode: 'graduated', currency: 'eur' },
  year: { tiers: [{ up_to: null, unit_cents: 19900 }], mode: 'graduated', currency: 'eur' },
} }];
const overview = (s, x = {}) => ({
  is_owner: true, ready: true, subscription: s, stripe: null, grace_days: 7, tax_mode: 'rate',
  tax_region: s.billing.tax_region, payment_methods: ['card', 'sepa_debit'], plans: PLANES,
  pause: { enabled: true, max_days: 183, min_days: 1, open: null },
  locales: [{ id: BIZ, name: 'Cafetería Prueba', city: 'Madrid', covered: false, blocked: s.billing.blocked, free_forever: false }],
  can_add_to: null, ...x,
});

/** Los casos del panel. */
const CASOS = {
  bloqueado: () => {
    const s = sub({ status: 'none', plan_slug: 'free', period_end: null, payment_method: null },
      { hold: 'ended', hold_since: `${hoy()}T08:00:00Z`, blocked: true, block_kind: 'trial', block_on: hoy(), tax_region: 'canarias', tax_exempt: true });
    return { role: 'owner', sub: s, ov: overview(s) };
  },
  encargado: () => {
    const s = sub({ status: 'none' }, { hold: 'unpaid', blocked: true, block_kind: 'unpaid', block_on: hoy() });
    return { role: 'manager', sub: s, ov: { ...overview(s), is_owner: false, plans: null, locales: null } };
  },
  // El personal: solo el plan y si está parado (sin estado, fechas ni motivo).
  personal: () => {
    const s = { plan_slug: 'standard', plan_names: NOMBRES, max_active_offers: null, has_analytics: true, boosts_included: 0,
      active_offers: 0, boosts_used: 0, billing_detail: false, billing: { blocked: true, hold: 'blocked', paused_until: null } };
    return { role: 'staff', sub: s, ov: { is_owner: false, can_manage: false, ready: false, subscription: s } };
  },
  personalPausa: () => {
    const s = { plan_slug: 'standard', plan_names: NOMBRES, max_active_offers: null, has_analytics: true, boosts_included: 0,
      active_offers: 0, boosts_used: 0, billing_detail: false, billing: { blocked: true, hold: 'paused', paused_until: '2026-11-03T13:36:31Z' } };
    return { role: 'staff', sub: s, ov: { is_owner: false, can_manage: false, ready: false, subscription: s } };
  },
  pausa: () => {
    const s = sub({ status: 'paused' }, { hold: 'paused', blocked: true, block_kind: 'paused', paused_until: '2026-11-03T13:36:31Z', paused_since: `${hoy()}T08:00:00Z`, provider: 'manual' });
    return { role: 'owner', sub: s, ov: overview(s, { pause: { enabled: true, max_days: 183, min_days: 1, open: { since: `${hoy()}T08:00:00Z`, until: '2026-11-03T13:36:31Z', kind: 'manual' } } }) };
  },
  pronto: () => {
    const s = sub({ status: 'trial', period_end: masDias(4), payment_method: null }, { block_kind: 'trial', block_on: masDias(5), block_soon: true });
    return { role: 'owner', sub: s, ov: overview(s) };
  },
  devuelto: () => {
    const s = sub({ status: 'past_due', payment_method: 'stripe' }, { block_kind: 'dispute', block_on: masDias(3), block_soon: true, dispute: true, provider: 'stripe', past_due_since: `${hoy()}T08:00:00Z` });
    return { role: 'owner', sub: s, ov: overview(s, { stripe: { status: 'past_due', interval: 'month', quantity: 1, processing: false, dispute: true, businesses: [{ id: BIZ, name: 'Cafetería Prueba' }], invoice: null }, plans: PLANES }) };
  },
  pagado: () => {
    const s = sub({}, {});
    return { role: 'owner', sub: s, ov: overview(s) };
  },
  arranque: () => {
    const s = sub({ status: 'trial', period_end: masDias(-20), payment_method: null }, { block_kind: 'start', block_on: masDias(6), block_soon: true, block_from: masDias(6) });
    return { role: 'owner', sub: s, ov: overview(s) };
  },
  // El aviso del fin del gratis sale en los últimos 30 días (a5110df, 3-11,
  // como el push y el correo); antes salía en cuanto había fecha de fin.
  gratis: () => {
    const s = sub({ plan_slug: 'free', plan_names: { es: 'Gratis de lanzamiento', en: 'Launch, free' }, price_cents: 0, period_end: masDias(25), payment_method: null },
      { block_kind: 'free', block_on: masDias(26), block_from: masDias(6) });
    return { role: 'owner', sub: s, ov: overview(s) };
  },
  // Una entidad no paga (Iván, 11-11): aunque la base dijera «bloqueado» o
  // «se bloquea pronto», el panel no lo enseña (`sinCobroEntidad`, segunda
  // defensa; `billing.entity`, migración 20261285400070 de la app).
  entidad: () => {
    const s = sub({ status: 'none', plan_slug: 'free', period_end: null, payment_method: null },
      { hold: 'ended', blocked: true, block_kind: 'trial', block_on: hoy(), entity: true });
    return { role: 'owner', sub: s, ov: overview(s), parado: false };
  },
  entidadPronto: () => {
    const s = sub({ status: 'trial', period_end: masDias(4), payment_method: null }, { block_kind: 'trial', block_on: masDias(5), block_soon: true, entity: true });
    return { role: 'owner', sub: s, ov: overview(s), parado: false };
  },
  // A más de un mes del fin: todavía sin aviso (la fecha va en «Tu plan»).
  gratisLejos: () => {
    const s = sub({ plan_slug: 'free', plan_names: { es: 'Gratis de lanzamiento', en: 'Launch, free' }, price_cents: 0, period_end: masDias(35), payment_method: null },
      { block_kind: 'free', block_on: masDias(36), block_from: masDias(6) });
    return { role: 'owner', sub: s, ov: overview(s) };
  },
};

// Bloqueado con su causa (`block_cause` y `block_ends`, migración
// 20261285610000 de la app): el texto del aviso de la app, la cola de
// tranquilidad y el botón que toca. Como lo da `billing_state`.
const FIN_CUBIERTO = '2026-11-11';
const CAUSAS = {
  trial: ['ended', 'Tu prueba gratis terminó el 11 de noviembre de 2026. Para seguir, elige tu plan.', 'Elegir tu plan'],
  free: ['ended', 'Tu periodo gratis terminó el 11 de noviembre de 2026. Para seguir, elige tu plan.', 'Elegir tu plan'],
  period: ['ended', 'Lo que tenías pagado cubría hasta el 11 de noviembre de 2026. Para seguir, paga el siguiente periodo.', 'Pagar el plan'],
  cancel: ['ended', 'Tu suscripción se canceló y terminó el 11 de noviembre de 2026. Para seguir, vuelve a contratar el plan.', 'Elegir tu plan'],
  unpaid: ['unpaid', 'No hemos podido cobrar el plan y ha pasado el margen para ponerlo al día. Para seguir, paga lo pendiente.', 'Pagar el plan'],
  dispute: ['unpaid', 'El banco ha devuelto el recibo del plan. Para resolverlo, escríbenos a info@klendar.app.', 'Escríbenos'],
  entity: ['ended', 'Ya no es una cuenta de entidad y no tiene ningún plan. Para seguir, elige tu plan.', 'Elegir tu plan'],
  none: ['ended', 'No tiene ningún plan. Para seguir, elige tu plan.', 'Elegir tu plan'],
};
const CON_FECHA = ['trial', 'free', 'period', 'cancel'];
for (const [causa, [hold]] of Object.entries(CAUSAS)) {
  const b = () => ({ hold, hold_since: `${hoy()}T08:00:00Z`, blocked: true, block_kind: causa, block_on: '2026-11-12',
    block_cause: causa, block_ends: CON_FECHA.includes(causa) ? FIN_CUBIERTO : null, dispute: causa === 'dispute' });
  CASOS[`causa_${causa}`] = () => {
    const s = sub({ status: 'none', plan_slug: 'free', period_end: null, payment_method: null }, b());
    return { role: 'owner', sub: s, ov: overview(s) };
  };
  CASOS[`causaEncargado_${causa}`] = () => {
    const s = sub({ status: 'none', plan_slug: 'free', period_end: null, payment_method: null }, b());
    return { role: 'manager', sub: s, ov: { ...overview(s), is_owner: false, plans: null, locales: null } };
  };
}

function supabaseFalso(estado) {
  return async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname;
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    let body = {};
    try { body = req.postDataJSON() || {}; } catch { /* sin cuerpo */ }
    if (p.startsWith('/auth/v1/user')) return json(USER);
    if (p.startsWith('/auth/v1/')) return json({});
    if (p.startsWith('/functions/v1/')) { estado.funciones.push([p.slice('/functions/v1/'.length), body]); return json({ ok: true, done: true }); }
    if (p.startsWith('/rest/v1/rpc/')) {
      const fn = p.slice('/rest/v1/rpc/'.length);
      estado.llamadas.push([fn, body]);
      const r = estado.rpc[fn];
      if (r !== undefined) return json(typeof r === 'function' ? r(body) : r);
      return json(null);
    }
    if (p.startsWith('/rest/v1/categories')) return json([]);
    if (p.startsWith('/rest/v1/businesses')) return json([{ id: BIZ, time_zone: 'Europe/Madrid', logo_url: null, cover_image_url: null, gallery: [] }]);
    if (p.startsWith('/rest/v1/')) return json([]);
    return json({});
  };
}

async function contextoPanel(nav, vp, caso, idioma = 'es') {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.addInitScript(([k, v, l]) => { try { localStorage.setItem(k, v); localStorage.setItem('klendar_lang', l); } catch { /* */ } }, [`sb-${REF}-auth-token`, sesion(), idioma]);
  const c = CASOS[caso]();
  const parado = c.parado ?? !!c.sub.billing.blocked;
  const estado = { llamadas: [], funciones: [], rpc: {} };
  Object.assign(estado.rpc, {
    my_consents: { terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true },
    my_businesses: [{ id: BIZ, name: 'Cafetería Prueba', role: c.role, verification_status: 'verified', is_active: true, time_zone: 'Europe/Madrid', city: 'Madrid' }],
    business_is_organizer: false,
    my_entity_application: { entity_kind: null, can_apply: true, why: null, application: null },
    my_subscription: () => c.sub,
    billing_overview: () => c.ov,
    // Lo de gestión lo niega la base con el negocio parado.
    business_stats: parado ? undefined : { redemptions_30d: 0 },
    my_business_offers: parado ? undefined : [],
    business_tools_overview: { ok: true, can_edit: true, team: { members: 1 }, series: { rules_active: 0 } },
    // El avisador de pedidos, activado (para ver que parado no se ofrece).
    business_orders: { ok: true, enabled: true, can_manage: true, blocked: parado, paused: false, board: { waiting: 2 }, items: [] },
  });
  await ctx.route(`${SUPA}/**`, supabaseFalso(estado));
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  return { ctx, p, estado, errores, c };
}

const texto = (p) => p.locator('#view').innerText();
const menu = (p) => p.locator('#nav').textContent();

async function panelBloqueado(nav, nombre, t, vp) {
  const { ctx, p, errores, estado } = await contextoPanel(nav, vp, 'bloqueado');
  const foto = (n, full = true) => p.screenshot({ path: `${OUT}/web-${n}-${nombre}-${t}.png`, fullPage: full });
  await p.goto(`${BASE}/panel`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.aviso-parado');
  const v = await texto(p);
  ok(/Tu negocio está bloqueado/.test(v) && /Ha terminado tu prueba gratis/.test(v) && /No disponible ahora mismo/.test(v), `${nombre}/${t} bloqueado: el aviso y el motivo`);
  ok(/bonos vendidos, sellos, premios, códigos y sorteos abiertos/.test(v), `${nombre}/${t} bloqueado: explica lo que se respeta`);
  const pagar = p.locator('.aviso-parado a.btn.primary');
  ok(await pagar.count() === 1 && (await pagar.getAttribute('href')) === '/panel/plan' && /Pagar/.test(await pagar.innerText()), `${nombre}/${t} bloqueado: «Pagar» coral a «Tu plan»`);
  // Hoy, solo el aviso (como la app); descargar los datos, darse de baja y
  // «Tu plan», en Negocio (§4zzz-panelapp).
  ok(!/Crear|Últimas publicaciones|Fidelizar/.test(v), `${nombre}/${t} bloqueado: nada de gestión en Hoy`);
  ok(!estado.llamadas.some(([fn]) => ['business_stats', 'my_business_offers', 'business_today'].includes(fn)), `${nombre}/${t} bloqueado: no pide lo de gestión`);
  const m = await menu(p);
  ok(/Hoy/.test(m) && /Validar/.test(m) && /Negocio/.test(m) && !/Calendario|Fidelizar|RRPP|Equipo|Tu ficha|Que vuelvan/.test(m), `${nombre}/${t} bloqueado: las secciones, sin los grupos de Negocio (${m.replace(/\s+/g, ' ')})`);
  await foto('bloqueado-resumen');
  await p.goto(`${BASE}/panel/negocio`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#g-delicado');
  ok(await p.locator('.neg-grupo:not(.neg-usos) [data-neg="plan"][href="/panel/plan"]').count() === 1 && await p.locator('[data-descarga]').count() === 2 && await p.locator('#view a[href="/panel/baja"]').count() === 1,
    `${nombre}/${t} bloqueado: en Negocio, «Tu plan», descargar los datos y darse de baja`);
  ok(await p.locator('.aviso-parado').count() === 1, `${nombre}/${t} bloqueado: Negocio con el aviso`);
  await foto('bloqueado-negocio');
  // Publicar: solo el aviso (como la app). Otra pantalla → a Hoy. Desde
  // «Publicar fácil» (§4zzz-pubfacil) Publicar es /panel/publicar y la lista
  // de lo publicado vive en Negocio › Publicaciones (/panel/publicaciones),
  // que, bloqueado, vuelve a Hoy como las demás de Negocio.
  await p.goto(`${BASE}/panel/publicar`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(300);
  await p.waitForSelector('.aviso-parado');
  ok(/\/panel\/publicar$/.test(p.url()) && await p.locator('.crear .neg-tile, #list').count() === 0, `${nombre}/${t} bloqueado: Publicar, solo el aviso (${p.url()})`);
  await p.goto(`${BASE}/panel/publicaciones`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(300);
  await p.waitForSelector('.aviso-parado');
  ok(/\/panel\/hoy$/.test(p.url()) && await p.locator('#list').count() === 0, `${nombre}/${t} bloqueado: /panel/publicaciones vuelve a Hoy (${p.url()})`);
  await p.goto(`${BASE}/panel/ficha`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(300);
  await p.waitForSelector('.aviso-parado');
  ok(/\/panel\/hoy$/.test(p.url()), `${nombre}/${t} bloqueado: /panel/ficha vuelve a Hoy`);
  // Las herramientas de la tanda D, también al resumen (revisión 2026-10-21).
  for (const r of ['menu-del-dia', 'wifi-clientes', 'aforo', 'pedidos', 'preguntas', 'festivo/2026-11-01', 'estaba-cerrado', 'ficha/que-pedir', 'cerrados']) {
    await p.goto(`${BASE}/panel/${r}`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(300);
    await p.waitForSelector('.aviso-parado');
    ok(/\/panel\/hoy$/.test(p.url()), `${nombre}/${t} bloqueado: /panel/${r} vuelve a Hoy`);
  }
  // «Pagar» → «Tu plan».
  await p.goto(`${BASE}/panel/hoy`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.aviso-parado');
  await p.click('.aviso-parado a.btn.primary');
  await p.waitForSelector('#plan-pagar');
  const plan = await texto(p);
  ok(/BLOQUEADO/.test(plan) && /Pagar el plan/.test(plan) && /domiciliación bancaria \(SEPA\)/.test(plan), `${nombre}/${t} «Tu plan» bloqueado: estado y pago con tarjeta o domiciliación`);
  const total = await p.locator('#plan-total').innerText();
  ok(/19,90\s?€ al mes/.test(total) && !/IVA/.test(total) && /Operación no sujeta al IVA \(Canarias, Ceuta y Melilla\)/.test(plan), `${nombre}/${t} «Tu plan» en Canarias: sin IVA y con la nota (${total})`);
  ok(/Al pagar, tu negocio vuelve a funcionar solo/.test(plan), `${nombre}/${t} «Tu plan» bloqueado: al pagar vuelve solo`);
  await foto('bloqueado-tu-plan');
  // Validar sí.
  await p.goto(`${BASE}/panel/validar`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#code');
  ok(/Tu negocio está bloqueado: puedes validar los códigos y bonos/.test(await texto(p)), `${nombre}/${t} bloqueado: «Validar códigos» se abre y lo explica`);
  // «Dar en el momento» sí (da lo que ya tenía la gente); «Pedidos de hoy»
  // no: llevaba al resumen.
  await p.waitForTimeout(400);
  ok(await p.locator('#view a[href="/panel/momento"]').count() === 1, `${nombre}/${t} bloqueado: «Dar en el momento» en Validar`);
  ok(await p.locator('#view a[href="/panel/pedidos"]').count() === 0, `${nombre}/${t} bloqueado: sin «Pedidos de hoy» en Validar`);
  ok(errores.length === 0, `${nombre}/${t} bloqueado sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

/** Bloqueado con su causa: el texto del aviso de la app (por qué, con su
 * fecha, y qué hacer), la cola de tranquilidad y el botón que toca, como el
 * correo («Elegir tu plan», «Pagar el plan»; recibo devuelto, «Escríbenos»).
 * Al encargado, la causa sin botón. «Tu plan» dice lo mismo. En francés,
 * traducido. */
async function panelCausa(nav, nombre, t, vp) {
  const cola = 'Tus publicaciones no se ven y no puedes publicar ni editar. Puedes seguir validando los códigos y bonos que ya tiene la gente; no se ha borrado nada.';
  const causas = t === 'escritorio' ? Object.keys(CAUSAS) : ['trial', 'dispute'];
  for (const causa of causas) {
    const [, frase, boton] = CAUSAS[causa];
    const { ctx, p, errores } = await contextoPanel(nav, vp, `causa_${causa}`);
    await p.goto(`${BASE}/panel`, { waitUntil: 'networkidle' });
    await p.waitForSelector('.aviso-parado');
    const a = (await p.locator('.aviso-parado').innerText()).replace(/\s+/g, ' ');
    ok(/Tu negocio está bloqueado/.test(a) && a.includes(`${frase} ${cola} Te hemos enviado los detalles a tu correo.`),
      `${nombre}/${t} causa ${causa}: el texto del aviso de la app y la cola (${a.slice(0, 160)})`);
    ok(!/bonos vendidos, sellos|Tu plan no está al día|No disponible ahora mismo/.test(a), `${nombre}/${t} causa ${causa}: sin el texto de siempre`);
    const b = p.locator('.aviso-parado a.btn.primary');
    const href = await b.getAttribute('href');
    ok(await b.count() === 1 && (await b.innerText()).trim().endsWith(boton)
      && (causa === 'dispute' ? href.startsWith('mailto:info@klendar.app') : href === '/panel/plan'),
      `${nombre}/${t} causa ${causa}: botón «${boton}» (${href})`);
    if (causa === 'trial' || causa === 'period') {
      await p.goto(`${BASE}/panel/plan`, { waitUntil: 'networkidle' });
      await p.waitForSelector('#plan-pagar');
      const plan = (await texto(p)).replace(/\s+/g, ' ');
      ok(/BLOQUEADO/.test(plan) && plan.includes(`${frase} ${cola}`), `${nombre}/${t} causa ${causa}: «Tu plan» con la causa`);
    }
    if (t === 'escritorio' && nombre === 'chromium') await p.screenshot({ path: `${OUT}/web-causa-${causa}-${nombre}-${t}.png`, fullPage: true });
    ok(errores.length === 0, `${nombre}/${t} causa ${causa} sin errores JS ${errores.join(' | ')}`);
    await ctx.close();
  }
  // El encargado: la causa, sin botón ni lo del correo.
  {
    const { ctx, p, errores } = await contextoPanel(nav, vp, 'causaEncargado_unpaid');
    await p.goto(`${BASE}/panel`, { waitUntil: 'networkidle' });
    await p.waitForSelector('.aviso-parado');
    const a = (await p.locator('.aviso-parado').innerText()).replace(/\s+/g, ' ');
    ok(a.includes(CAUSAS.unpaid[1]) && /Solo el propietario del negocio puede pagar el plan/.test(a)
      && !/Te hemos enviado/.test(a) && await p.locator('.aviso-parado .btn').count() === 0,
      `${nombre}/${t} causa (encargado): la causa sin botón`);
    ok(errores.length === 0, `${nombre}/${t} causa (encargado) sin errores JS ${errores.join(' | ')}`);
    await ctx.close();
  }
  // En francés: la frase y el botón traducidos.
  if (t === 'escritorio') {
    const { ctx, p, errores } = await contextoPanel(nav, vp, 'causa_trial', 'fr');
    await p.goto(`${BASE}/panel`, { waitUntil: 'networkidle' });
    await p.waitForSelector('.aviso-parado');
    await p.waitForTimeout(300);
    const a = (await p.locator('.aviso-parado').innerText()).replace(/\s+/g, ' ');
    ok(/Ton essai gratuit s’est terminé le 11 novembre 2026\. Pour continuer, choisis ton abonnement\./.test(a)
      && /rien n’a été supprimé/.test(a) && /Choisir ton abonnement/.test(a) && !/Tu prueba|Elegir tu plan/.test(a),
      `${nombre}/${t} causa en francés: traducida (${a.slice(0, 160)})`);
    ok(errores.length === 0, `${nombre}/${t} causa en francés sin errores JS ${errores.join(' | ')}`);
    await ctx.close();
  }
}

/** En francés (uno de los seis idiomas nuevos): el aviso traducido, también con la fecha dentro. */
async function panelIdioma(nav, nombre, t, vp) {
  if (t !== 'escritorio') return;
  for (const [caso, frase] of [['bloqueado', /Ton commerce est bloqué/], ['pausa', /Fermé temporairement jusqu'au 3 novembre 2026/]]) {
    const { ctx, p, errores } = await contextoPanel(nav, vp, caso, 'fr');
    await p.goto(`${BASE}/panel`, { waitUntil: 'networkidle' });
    await p.waitForSelector('.aviso-parado');
    await p.waitForTimeout(300);
    const v = await texto(p);
    ok(frase.test(v) && !/Tu negocio está|Cerrado temporalmente|Sí puedes validar/.test(v), `${nombre}/${t} ${caso} en francés: traducido`);
    await p.screenshot({ path: `${OUT}/web-${caso}-fr-${nombre}-${t}.png`, fullPage: true });
    ok(errores.length === 0, `${nombre}/${t} ${caso} en francés sin errores JS ${errores.join(' | ')}`);
    await ctx.close();
  }
}

async function panelEncargado(nav, nombre, t, vp) {
  const { ctx, p, errores } = await contextoPanel(nav, vp, 'encargado');
  await p.goto(`${BASE}/panel`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.aviso-parado');
  const v = await texto(p);
  ok(/Hay un pago pendiente del plan/.test(v) && /Solo el propietario del negocio puede pagar el plan/.test(v) && await p.locator('.aviso-parado .btn.primary').count() === 0,
    `${nombre}/${t} encargado bloqueado: sin «Pagar»`);
  await p.goto(`${BASE}/panel/negocio`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.neg-tiles');
  ok(await p.locator('#g-delicado, #view a[href="/panel/baja"]').count() === 0 && await p.locator('.neg-grupo:not(.neg-usos) [data-neg="plan"]').count() === 1, `${nombre}/${t} encargado bloqueado: Negocio con «Tu plan», sin la baja`);
  if (t === 'escritorio') await p.screenshot({ path: `${OUT}/web-bloqueado-encargado-${nombre}-${t}.png`, fullPage: true });
  ok(errores.length === 0, `${nombre}/${t} encargado sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

async function panelPersonal(nav, nombre, t, vp) {
  for (const caso of ['personal', 'personalPausa']) {
    const { ctx, p, errores } = await contextoPanel(nav, vp, caso);
    await p.goto(`${BASE}/panel`, { waitUntil: 'networkidle' });
    await p.waitForSelector('.aviso-parado');
    const v = await texto(p);
    const titulo = caso === 'personal' ? /Ahora no se puede publicar/ : /Cerrado temporalmente hasta el 3 de noviembre de 2026/;
    // Validar, en su sección (el botón de antes la repetía; §4zzz-propnegB).
    ok(titulo.test(v) && /Habla con el propietario del negocio/.test(v) && /Validar/.test(await menu(p) + await p.locator('#tabbar').textContent()),
      `${nombre}/${t} ${caso}: aviso neutro y «Validar»`);
    ok(!/bloqueado|pago|pagar|cobra|plan no está|prueba gratis|Volver a abrir/i.test(await p.locator('.aviso-parado').innerText())
      && await p.locator('.aviso-parado .btn').count() === 0,
      `${nombre}/${t} ${caso}: nada del cobro ni botones`);
    ok(!/Tu plan/.test(await menu(p)), `${nombre}/${t} ${caso}: el menú sin «Tu plan»`);
    if (t === 'escritorio') await p.screenshot({ path: `${OUT}/web-${caso}-${nombre}-${t}.png`, fullPage: true });
    ok(errores.length === 0, `${nombre}/${t} ${caso} sin errores JS ${errores.join(' | ')}`);
    await ctx.close();
  }
}

async function panelPausa(nav, nombre, t, vp) {
  const { ctx, p, errores, estado } = await contextoPanel(nav, vp, 'pausa');
  await p.goto(`${BASE}/panel`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.aviso-parado');
  const v = await texto(p);
  ok(/Cerrado temporalmente hasta el 3 de noviembre de 2026/.test(v) && /días que tenías pagados se guardan/.test(v), `${nombre}/${t} en pausa: el aviso con la fecha`);
  ok(await p.locator('#volver-abrir.btn.primary').count() === 1, `${nombre}/${t} en pausa: «Volver a abrir» coral`);
  await p.screenshot({ path: `${OUT}/web-pausa-resumen-${nombre}-${t}.png`, fullPage: true });
  await p.goto(`${BASE}/panel/plan`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#plan-reanudar');
  ok(/EN PAUSA/.test(await texto(p)) && /Cerrado temporalmente hasta el 3 de noviembre de 2026/.test(await texto(p)) && await p.locator('#plan-pagar').count() === 0,
    `${nombre}/${t} «Tu plan» en pausa: estado, «Volver a abrir» y sin pagar`);
  await p.screenshot({ path: `${OUT}/web-pausa-tu-plan-${nombre}-${t}.png`, fullPage: true });
  await p.click('#plan-reanudar');
  await p.waitForSelector('#modal[open]');
  await p.screenshot({ path: `${OUT}/web-pausa-volver-${nombre}-${t}.png` });
  await p.click('#modal[open] button[type=submit]');
  await p.waitForTimeout(500);
  ok(estado.funciones.some(([f, b]) => f === 'billing' && b.op === 'resume' && b.business_id === BIZ), `${nombre}/${t} «Volver a abrir» manda resume`);
  ok(errores.length === 0, `${nombre}/${t} en pausa sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

async function panelArranque(nav, nombre, t, vp) {
  for (const caso of ['arranque', 'gratis', 'gratisLejos']) {
    const { ctx, p, errores } = await contextoPanel(nav, vp, caso);
    await p.goto(`${BASE}/panel`, { waitUntil: 'networkidle' });
    if (caso === 'gratisLejos') {
      // Hoy ya pintado (las cifras de hoy) y sin el aviso.
      await p.waitForSelector('.hoy-cab');
      await p.waitForTimeout(300);
      ok(await p.locator('.aviso-cobro').count() === 0 && !/Gratis de lanzamiento» termina/.test(await texto(p)),
        `${nombre}/${t} gratis a más de un mes del fin: sin aviso arriba`);
      ok(errores.length === 0, `${nombre}/${t} ${caso} sin errores JS ${errores.join(' | ')}`);
      await ctx.close();
      continue;
    }
    await p.waitForSelector('.aviso-cobro');
    const v = await texto(p);
    ok(await p.locator('.aviso-cobro').count() === 1, `${nombre}/${t} ${caso}: un solo aviso arriba`);
    if (caso === 'arranque') {
      ok(/Tu negocio se bloquea el/.test(v) && /ya ha terminado: desde ese día hay que tener el plan pagado/.test(v),
        `${nombre}/${t} arranque: «Tu negocio se bloquea el…» y que la prueba ya acabó`);
    } else {
      ok(/Tu «Gratis de lanzamiento» termina el/.test(v) && (await p.locator('.aviso-cobro a.btn').getAttribute('href')) === '/panel/plan',
        `${nombre}/${t} gratis con fin: el aviso y «Ver tu plan»`);
    }
    await p.screenshot({ path: `${OUT}/web-${caso}-resumen-${nombre}-${t}.png`, fullPage: false });
    ok(errores.length === 0, `${nombre}/${t} ${caso} sin errores JS ${errores.join(' | ')}`);
    await ctx.close();
  }
}

async function panelPronto(nav, nombre, t, vp) {
  for (const caso of ['pronto', 'devuelto']) {
    const { ctx, p, errores } = await contextoPanel(nav, vp, caso);
    await p.goto(`${BASE}/panel`, { waitUntil: 'networkidle' });
    await p.waitForSelector('.aviso-cobro');
    const v = await texto(p);
    ok(await p.locator('.aviso-cobro').count() === 1 && /Tu negocio se bloquea el/.test(v), `${nombre}/${t} ${caso}: un solo aviso arriba`);
    if (caso === 'pronto') {
      ok(/Tu prueba gratis está a punto de acabar/.test(v) && (await p.locator('.aviso-cobro a.btn.primary').getAttribute('href')) === '/panel/plan', `${nombre}/${t} se bloquea pronto: «Pagar» a «Tu plan»`);
      ok(/Publicar/.test(await menu(p)) && /Que vuelvan/.test(await menu(p)), `${nombre}/${t} se bloquea pronto: el menú de siempre`);
      await p.screenshot({ path: `${OUT}/web-pronto-resumen-${nombre}-${t}.png`, fullPage: false });
      await p.goto(`${BASE}/panel/plan`, { waitUntil: 'networkidle' });
      await p.waitForSelector('#plan-pagar');
      const plan = await texto(p);
      ok(/Si no se paga antes, tu negocio se bloquea el/.test(plan) && /19,90\s?€ \+ IVA al mes/.test(await p.locator('#plan-total').innerText()), `${nombre}/${t} «Tu plan» se bloquea pronto: lo dice y con IVA`);
      ok(/no durante la prueba/.test(plan) && await p.locator('#plan-pausar').count() === 0, `${nombre}/${t} en la prueba no se pausa`);
      if (t === 'escritorio') await p.screenshot({ path: `${OUT}/web-pronto-tu-plan-${nombre}-${t}.png`, fullPage: true });
    } else {
      ok(/El banco ha devuelto el recibo del plan/.test(v) && /^mailto:info@klendar\.app/.test(await p.locator('.aviso-cobro a.btn.primary').getAttribute('href')), `${nombre}/${t} recibo devuelto: «Escribir a soporte»`);
      await p.goto(`${BASE}/panel/plan`, { waitUntil: 'networkidle' });
      await p.waitForSelector('.plan-card');
      const plan = await texto(p);
      ok(/El banco ha devuelto el recibo\. Escríbenos a info@klendar\.app para ponerlo al día/.test(plan) && !/Pagar la factura pendiente/.test(plan), `${nombre}/${t} «Tu plan» recibo devuelto: escribir, sin factura`);
      if (t === 'escritorio') await p.screenshot({ path: `${OUT}/web-devuelto-tu-plan-${nombre}-${t}.png`, fullPage: true });
    }
    ok(errores.length === 0, `${nombre}/${t} ${caso} sin errores JS ${errores.join(' | ')}`);
    await ctx.close();
  }
}

/** Una entidad: ni bloqueo ni avisos de cobro, aunque la base los mandara. */
async function panelEntidad(nav, nombre, t, vp) {
  for (const caso of ['entidad', 'entidadPronto']) {
    const { ctx, p, errores } = await contextoPanel(nav, vp, caso);
    await p.goto(`${BASE}/panel`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(400);
    const v = await texto(p);
    ok(await p.locator('.aviso-parado').count() === 0 && await p.locator('.aviso-cobro').count() === 0
      && !/bloquea|Pagar|prueba gratis/i.test(v), `${nombre}/${t} ${caso}: sin bloqueo ni avisos de cobro`);
    ok(/Publicar/.test(await menu(p)) && /Agenda y equipo/.test(await menu(p)), `${nombre}/${t} ${caso}: el menú de siempre`);
    // Publicar crea (las baldosas) y la lista está en Negocio › Publicaciones
    // (§4zzz-pubfacil).
    await p.goto(`${BASE}/panel/publicar`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(300);
    ok(/\/panel\/publicar$/.test(p.url()) && await p.locator('.crear .neg-tile').count() > 0 && await p.locator('.aviso-parado').count() === 0, `${nombre}/${t} ${caso}: Publicar se abre (${p.url()})`);
    await p.goto(`${BASE}/panel/publicaciones`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(300);
    ok(/\/panel\/publicaciones$/.test(p.url()) && await p.locator('#list').count() === 1, `${nombre}/${t} ${caso}: la lista de lo publicado se abre (${p.url()})`);
    if (t === 'escritorio' && caso === 'entidad') await p.screenshot({ path: `${OUT}/web-entidad-${nombre}-${t}.png`, fullPage: false });
    ok(errores.length === 0, `${nombre}/${t} ${caso} sin errores JS ${errores.join(' | ')}`);
    await ctx.close();
  }
}

async function panelPausar(nav, nombre, t, vp) {
  const { ctx, p, errores, estado } = await contextoPanel(nav, vp, 'pagado');
  await p.goto(`${BASE}/panel/plan`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#plan-pausar');
  // Sin fecha.
  await p.click('#plan-pausar');
  await p.waitForSelector('#modal[open] select[name=modo]');
  await p.selectOption('#modal[open] select[name=modo]', 'sin');
  ok(await p.locator('#modal[open] input[name=dia]').isHidden(), `${nombre}/${t} «Sin fecha» esconde el día`);
  if (t === 'escritorio') await p.screenshot({ path: `${OUT}/web-pausar-elegir-${nombre}-${t}.png` });
  await p.click('#modal[open] button[type=submit]');
  await p.waitForFunction(() => /Mientras dure, tu negocio queda parado/.test(document.querySelector('#modal')?.innerText || ''));
  ok(/Cerrado temporalmente hasta el/.test(await p.locator('#modal').innerText()), `${nombre}/${t} la confirmación con el texto de Iván`);
  if (t === 'escritorio') await p.screenshot({ path: `${OUT}/web-pausar-confirmar-${nombre}-${t}.png` });
  await p.click('#modal[open] button[type=submit]');
  await p.waitForTimeout(500);
  ok(estado.funciones.some(([f, b]) => f === 'billing' && b.op === 'pause' && b.days === null), `${nombre}/${t} pausar sin fecha: days null`);
  // Hasta un día (dentro de 10).
  await p.goto(`${BASE}/panel/plan`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#plan-pausar');
  await p.click('#plan-pausar');
  await p.waitForSelector('#modal[open] input[name=dia]');
  await p.fill('#modal[open] input[name=dia]', masDias(10));
  await p.click('#modal[open] button[type=submit]');
  await p.waitForFunction(() => /Mientras dure/.test(document.querySelector('#modal')?.innerText || ''));
  await p.click('#modal[open] button[type=submit]');
  await p.waitForTimeout(500);
  const dias = estado.funciones.filter(([f, b]) => f === 'billing' && b.op === 'pause').map(([, b]) => b.days);
  ok(dias.length === 2 && (dias[1] === 10 || dias[1] === 9 || dias[1] === 11), `${nombre}/${t} pausar hasta un día: days ${JSON.stringify(dias)}`);
  ok(errores.length === 0, `${nombre}/${t} pausar sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

async function panelTuPlan(nav, nombre, t) {
  // El móvil, a 390; el escritorio, a 820 y a 1366.
  const anchos = t === 'movil' ? [390] : [820, 1366];
  for (const ancho of anchos) {
    const vp = { width: ancho, height: 900 };
    for (const caso of ['pagado', 'devuelto', 'encargado']) {
      const { ctx, p, errores } = await contextoPanel(nav, vp, caso);
      await p.goto(`${BASE}/panel/plan`, { waitUntil: 'networkidle' });
      await p.waitForSelector('.plan-card');
      const tag = `${nombre}/${t}/${ancho} ${caso}`;
      const dejar = p.locator('#plan-dejar');
      if (caso === 'encargado') {
        ok(await dejar.count() === 0, `${tag}: sin «Dar de baja el negocio» (no es el propietario)`);
      } else {
        ok(await dejar.count() === 1, `${tag}: «Dar de baja el negocio»`);
        ok(await p.evaluate(() => [...document.querySelectorAll('#view .card')].pop()?.id === 'plan-dejar'), `${tag}: «Dar de baja el negocio» es lo último`);
        const txt = await dejar.innerText();
        ok(/Dar de baja el negocio/.test(txt) && await dejar.locator('a[href="/panel/baja"]').count() >= 1, `${tag}: lleva a /panel/baja`);
        ok(caso === 'devuelto' ? /Cancelar la suscripción, traspasarlo o eliminarlo/.test(txt) : /Traspasarlo o eliminarlo/.test(txt), `${tag}: lo que hay dentro`);
        ok(!/nuevo aviso/.test(await texto(p)), `${tag}: sin «Cerrar hasta nuevo aviso»`);
        if (caso === 'pagado') {
          ok(/Pausar mi plan/.test(await p.locator('#plan-pausa h2').innerText()), `${tag}: la tarjeta «Pausar mi plan»`);
          ok(/Pausar mi plan…/.test(await p.locator('#plan-pausar').innerText()), `${tag}: el botón «Pausar mi plan…»`);
        }
      }
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${tag}: no se sale de lado`);
      if (caso !== 'encargado') await p.screenshot({ path: `${OUT}/web-tuplan-${caso}-${nombre}-${ancho}.png`, fullPage: true });
      ok(errores.length === 0, `${tag}: sin errores JS ${errores.join(' | ')}`);
      await ctx.close();
    }
  }
}

async function admin(nav, nombre, t, vp) {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch { /* */ } }, [`sb-${REF}-admin-auth-token`, sesion()]);
  const estado = { llamadas: [], funciones: [], rpc: {} };
  Object.assign(estado.rpc, {
    is_admin: true,
    admin_mfa_status: { required: false, enrolled: true },
    admin_billing: {
      config: { enabled: true, block_enabled: false, block_from: masDias(15), pause_enabled: true, grace_days: 7, warn_days: 7, pause_max_days: 183, pause_min_days: 1,
        payment_methods: ['card', 'sepa_debit'], tax: { mode: 'rate', rate_id: 'txr_123', rate_id_exempt: 'txr_456' }, portal_configuration: '', allow_promotion_codes: false },
      prices: [], subscriptions: { total: 0, by_status: {} }, events: [], past_due: [],
      holds: [
        { id: 'h1', name: 'Cafetería Prueba Q', city: 'Madrid', hold: 'ended', since: `${hoy()}T08:00:00Z`, kind: 'trial', until: null, unblocked_until: null },
        { id: 'h2', name: 'Fiestas Lunares QA', city: 'Madrid', hold: 'paused', since: `${hoy()}T08:00:00Z`, kind: 'paused', until: '2026-11-03', unblocked_until: null },
      ],
      upcoming: [{ id: 'u1', name: 'Bar Pronto', city: 'Getafe', kind: 'free', on_date: masDias(5) }],
      unblocked: [{ id: 'x1', name: 'Bar Perdonado', until: masDias(3) }],
    },
    admin_unblock_business: (b) => { estado.desbloqueos = [...(estado.desbloqueos || []), b]; return { ok: true, hold: null }; },
    admin_billing_run: () => { estado.run = (estado.run || 0) + 1; return { ok: true, changed: 2 }; },
    admin_set_billing_config: (b) => { estado.config = b.p; return null; },
  });
  await ctx.route(`${SUPA}/**`, supabaseFalso(estado));
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${ADMIN}/planes?tab=stripe`, { waitUntil: 'networkidle' });
  await p.waitForSelector('text=Bloqueados y en pausa');
  const v = await p.locator('#view').innerText();
  ok(/Cafetería Prueba Q/.test(v) && /bloqueado/.test(v) && /fin de la prueba/.test(v) && /Fiestas Lunares QA/.test(v) && /en pausa/.test(v), `${nombre}/${t} admin: bloqueados y en pausa con el motivo`);
  ok(/Se bloquean pronto/.test(v) && /Bar Pronto/.test(v) && /fin del gratis de lanzamiento/.test(v) && /Desbloqueados a mano/.test(v), `${nombre}/${t} admin: se bloquean pronto y desbloqueados`);
  ok(await p.locator('[data-desbloquear="h1"]').count() === 1 && await p.locator('[data-desbloquear="h2"]').count() === 0, `${nombre}/${t} admin: «Desbloquear hasta…» no vale para una pausa`);
  await p.screenshot({ path: `${OUT}/web-admin-bloqueo-${nombre}-${t}.png`, fullPage: true });
  await p.click('[data-desbloquear="h1"]');
  await p.waitForSelector('#modal[open] [name=until]');
  await p.fill('#modal[open] [name=until]', masDias(7));
  await p.fill('#modal[open] [name=note]', 'Pagó por transferencia');
  await p.click('#modal[open] button[type=submit]');
  await p.waitForTimeout(500);
  const d = estado.desbloqueos || [];
  ok(d.length === 1 && d[0].p_business === 'h1' && d[0].p_until === masDias(7) && d[0].p_note === 'Pagó por transferencia', `${nombre}/${t} admin: desbloquear hasta un día ${JSON.stringify(d)}`);
  await p.waitForSelector('#cobro-run');
  await p.click('#cobro-run');
  await p.waitForTimeout(500);
  ok(estado.run === 1, `${nombre}/${t} admin: «Comprobar ahora»`);
  await p.waitForSelector('#sbf');
  ok(/El bloqueo empieza el/.test(await p.locator('#view').innerText()) && await p.inputValue('#sbf [name=block_from]') === masDias(15),
    `${nombre}/${t} admin: enseña la fecha del bloqueo`);
  await p.fill('#sbf [name=block_from]', masDias(20));
  await p.uncheck('#sbf [name=pause]');
  ok(await p.locator('#sbf .pausa-campos').isHidden(), `${nombre}/${t} admin: la pausa apagada esconde sus ajustes`);
  await p.uncheck('#sbf [name=pm_sepa]');
  await p.fill('#sbf [name=ratec]', 'txr_789');
  await p.click('#sbf button');
  await p.waitForSelector('#modal[open] button[type=submit]');
  await p.click('#modal[open] button[type=submit]');
  await p.waitForTimeout(500);
  const c = estado.config || {};
  ok(c.block_from === masDias(20) && !('block_enabled' in c) && c.pause_enabled === false && JSON.stringify(c.payment_methods) === '["card"]' && c.tax?.rate_id_exempt === 'txr_789' && c.warn_days === 7,
    `${nombre}/${t} admin: guarda bloqueo, pausa, formas de pago e IVA no sujeto ${JSON.stringify(c)}`);
  ok(errores.length === 0, `${nombre}/${t} admin sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

// ── La ficha pública, con las Functions de verdad ───────────────────────────
const FICHAS = {
  'f1000000-0000-4000-8000-00000000b10c': { name: 'Bar Bloqueado', unavailable: 'blocked', reopens_on: null },
  'f2000000-0000-4000-8000-00000000b10c': { name: 'Bar en Pausa', unavailable: 'paused', reopens_on: '2026-11-03' },
  'f3000000-0000-4000-8000-00000000b10c': { name: 'Bar Abierto', unavailable: null, reopens_on: null },
  // Cerrado hasta nuevo aviso (sin estar parado): solo el aviso (Iván, 2026-10-22).
  'f4000000-0000-4000-8000-00000000b10c': { name: 'Bar Sin Fecha', unavailable: null, reopens_on: null, closed_indefinitely: true },
};
// «Abre…» salta los «Días cerrados»: hoy no abre (su horario) y mañana está
// cerrado; abre pasado mañana a las 10:00 (antes decía «abre mañana»).
const MADRID = (n) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date(Date.now() + n * 864e5));
const DIA_SEM = (n) => ((new Date(`${MADRID(n)}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
const DIAS_ES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const CIERRE = 'f5000000-0000-4000-8000-00000000b10c';
FICHAS[CIERRE] = { name: 'Bar Cierra Mañana', unavailable: null, reopens_on: null,
  opening_hours: Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((d) => [d, d === DIA_SEM(0) ? [] : [['10:00', '11:00']]])) };
function supabaseFichas() {
  return createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    let cuerpo = '';
    req.on('data', (c) => { cuerpo += c; });
    req.on('end', () => {
      const json = (b) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(b)); };
      let args = {};
      try { args = JSON.parse(cuerpo || '{}'); } catch { /* */ }
      if (url.pathname === '/rest/v1/rpc/business_profile') {
        const f = FICHAS[args.p_id];
        if (!f) return json(null);
        return json([{ id: args.p_id, ...f, city: 'Madrid', address: 'Calle Mayor 1, 28013 Madrid', lat: 40.4168, lng: -3.7038, is_verified: true,
          member_since: '2026-01-01T00:00:00Z', time_zone: 'Europe/Madrid', description: 'Un bar de prueba.', closed_indefinitely: false, social: {},
          opening_hours: Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((d) => [d, [['00:00', '00:00']]])), ...f }]);
      }
      if (url.pathname === '/rest/v1/rpc/business_closures') {
        return json(args.p_business === CIERRE ? [{ id: 'c1', starts_on: MADRID(1), ends_on: MADRID(1), reason: null }] : []);
      }
      if (url.pathname === '/rest/v1/business_posts') return json([{ id: 'p0000000-0000-4000-8000-00000000b10c', body: 'Hoy, croquetas caseras', created_at: new Date().toISOString() }]);
      // «El sitio», el aforo y «Reservar» (parado no salen, como la app).
      if (url.pathname === '/rest/v1/businesses') return json([{ amenities: ['terrace', 'wifi'], price_level: 2, crowd_enabled: true, entity_kind: null, kitchen_hours: null }]);
      if (url.pathname === '/rest/v1/rpc/business_links') return json({ links: [{ kind: 'book', url: 'https://reservas.example.com/bar' }], menu_files: [] });
      if (url.pathname.startsWith('/rest/v1/rpc/')) return json([]);
      return json([]);
    });
  });
}

async function fichas(nav, nombre, t, vp) {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES' });
  const p = await ctx.newPage();
  for (const [id, f] of Object.entries(FICHAS)) {
    const r = await p.goto(`http://localhost:${FICHA_PORT}/b/${id}`, { waitUntil: 'domcontentloaded' });
    ok(r.status() === 200, `${nombre}/${t} ficha ${f.name}: 200`);
    const html = await p.content();
    const cuerpo = await p.locator('body').innerText();
    const noindex = /<meta name="robots" content="noindex">/.test(html);
    if (f.unavailable === 'blocked') {
      ok(/No disponible ahora mismo/.test(cuerpo) && !/croquetas/.test(cuerpo) && noindex, `${nombre}/${t} ficha bloqueada: «No disponible ahora mismo», sin novedades y noindex`);
    } else if (f.unavailable === 'paused') {
      ok(/Cerrado temporalmente hasta el 3 de noviembre/.test(cuerpo) && !/croquetas/.test(cuerpo) && noindex, `${nombre}/${t} ficha en pausa: «Cerrado temporalmente hasta el 3 de noviembre» y noindex`);
    } else if (f.closed_indefinitely) {
      ok(/Cerrado hasta nuevo aviso/.test(cuerpo), `${nombre}/${t} ficha cerrada hasta nuevo aviso: lo dice`);
    } else if (id === CIERRE) {
      await p.waitForSelector('.estado-hoy:not([hidden])', { timeout: 5000 }).catch(() => {});
      const estado = await p.locator('.estado-hoy').innerText().catch(() => '');
      ok(estado.includes(`abre el ${DIAS_ES[DIA_SEM(2) - 1]} a las 10:00`) && !/mañana/.test(estado),
        `${nombre}/${t} ficha con mañana en «Días cerrados»: «abre el ${DIAS_ES[DIA_SEM(2) - 1]} a las 10:00» (${estado})`);
      continue;
    } else {
      ok(!/No disponible ahora mismo|Cerrado temporalmente/.test(cuerpo) && /croquetas/.test(cuerpo) && !noindex, `${nombre}/${t} ficha abierta: como siempre`);
    }
    const extras = { aforo: await p.locator('[data-sitio-ahora], [data-hay-sitio]').count(), reservar: await p.locator('a.enlace-neg').count(), sitio: /El sitio/.test(cuerpo),
      horario: await p.locator('.estado-hoy, table.horario, [data-cerrado]').count() };
    if (f.closed_indefinitely) {
      ok(!extras.aforo && !extras.horario,
        `${nombre}/${t} ficha cerrada hasta nuevo aviso: sin horario, «Abierto», «Estaba cerrado» ni «¿Hay sitio ahora?» (${JSON.stringify(extras)})`);
    } else if (f.unavailable) {
      ok(!extras.aforo && !extras.reservar && !extras.sitio && !extras.horario,
        `${nombre}/${t} ficha ${f.unavailable}: sin «¿Hay sitio ahora?», «Reservar», «El sitio», horario ni «Estaba cerrado» (${JSON.stringify(extras)})`);
    } else {
      ok(extras.aforo === 2 && extras.reservar === 1 && extras.sitio && extras.horario === 3,
        `${nombre}/${t} ficha abierta: con «¿Hay sitio ahora?», «Reservar», «El sitio» y el horario (${JSON.stringify(extras)})`);
    }
    if (f.unavailable) await p.screenshot({ path: `${OUT}/web-ficha-${f.unavailable}-${nombre}-${t}.png`, fullPage: false });
  }
  await ctx.close();
}

let servidorFichas = null;
let falso = null;
if (!SOLO || SOLO.includes('ficha')) {
  falso = supabaseFichas();
  await new Promise((ok2) => falso.listen(FALSO_PORT, ok2));
  servidorFichas = await serveDev(FICHA_PORT, { SUPABASE_URL: `http://localhost:${FALSO_PORT}`, SUPABASE_KEY: 'falsa' });
}

const PRUEBAS = { idioma: panelIdioma, bloqueado: panelBloqueado, causa: panelCausa, encargado: panelEncargado, personal: panelPersonal, pausa: panelPausa, pronto: panelPronto, entidad: panelEntidad, arranque: panelArranque, pausar: panelPausar, tuplan: panelTuPlan, admin, ficha: fichas };
for (const [nombre, tipo] of [['chromium', chromium], ['webkit', webkit]]) {
  const nav = await tipo.launch();
  for (const [t, vp] of [['movil', { width: 390, height: 844 }], ['escritorio', { width: 1280, height: 900 }]]) {
    for (const [k, f] of Object.entries(PRUEBAS)) {
      if (SOLO && !SOLO.includes(k)) continue;
      await f(nav, nombre, t, vp).catch((e) => ok(false, `${nombre}/${t} ${k}: ${e.message}`));
    }
  }
  await nav.close();
}
if (servidorFichas) servidorFichas.kill();
if (servidorPanel) servidorPanel.kill();
if (falso) falso.close();
console.log(fallos ? `${fallos} fallo(s)` : 'Todo bien');
process.exit(fallos ? 1 : 0);
