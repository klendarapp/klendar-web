// Prueba de «Te aviso cuando esté listo» en la web local, con un Supabase de
// mentira (no toca dev ni manda nada). Desde el 1-12 el pedido lo crea el
// equipo («Nuevo pedido», migración 20261295100000 de la app):
//
//  1. Panel › /panel/pedidos («Te aviso cuando esté listo»): «Nuevo pedido»
//     con la nota → `order_create` y el QR de ese pedido (Nº y nota); al
//     escanearlo, «Marta se ha apuntado» sin recargar; «Nuevo pedido» desde
//     el QR y «Volver a la lista»; «Enseñar el código» de uno sin escanear;
//     «3 preparando · 1 listo», los avisados hoy y la espera media; «Listo»
//     de uno sin escanear («No escaneó el código…») y de uno apuntado
//     («Avisado el 24»); «Recogido»; «Quitar» con su pregunta; «Terminar por
//     hoy» → «Has terminado por hoy» y «Volver a abrir»; sin cartel del
//     mostrador; sin desplazamiento horizontal; en una tablet tumbada, el QR
//     a un lado.
//  2. Panel › apagado: los tres pasos y el propietario lo activa
//     (`set_orders_enabled`); un empleado ve «El avisador de pedidos está
//     apagado» con los pasos y sin los botones de gestión; sin la migración
//     (`per_order` ausente), «Nuevo pedido» desactivado con su aviso.
//  3. Panel › Negocio (la baldosa), Hoy (la fila «Pedidos de
//     hoy · 3 preparando»), «Validar códigos» (el botón) y «Cifras» (el
//     plegable).
//  4. «Tu cuenta» › /cuenta/listo/<código del pedido>: «Tu número 24» y
//     «Avísame cuando esté listo» → `order_join`, «Preparando…», «Mientras
//     esperas» con favoritos y lo de hoy; al marcarlo, «¡Listo! Pasa a
//     recogerlo» (sin recargar); «Ya no lo espero» con su pregunta (y luego
//     «Ver el local»); sin sesión, «Entrar para que te avisemos»; «Tus
//     códigos» con «Tu pedido en …»; un código que ya usó otra persona, el
//     cartel viejo y uno que no existe; en catalán.
//  5. Lo público (las Functions de verdad contra un Supabase falso):
//     /listo/<código> sin sesión con el número, en pausa, apagado, cogido,
//     el cartel viejo, uno que no existe, en inglés (/en/ready/<código>) y
//     /cartel/listo/<código>: «Este cartel ya no se usa» (con una base sin
//     la migración, el cartel de antes).
//
// Chromium y WebKit en 390 × 844, 768 × 1024, 1024 × 768 y 1366 × 1024
// (NAV=chromium para uno solo). Capturas en OUT.
//
//   SUPABASE_BLOQUEADO=1 PORT=8811 node tools/serve_dev.mjs &
//   BASE=http://localhost:8811 PW=<ruta a playwright> OUT=<carpeta> node tools/listo_check.mjs
// (lo público arranca su propio serve_dev en PUB_PORT, 8812, contra un
// Supabase de mentira en 8813)
// Las baldosas se cuentan en sus grupos: la fila «Lo que más usas» /
// «Para empezar» (R1, C103) repite algunas arriba, como en la app.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { playwright, REF, SUPA, servidorSeguro } from './_supabase_simulado.mjs';

const { chromium, webkit } = playwright();

const BASE = process.env.BASE || 'http://localhost:8811';
// La web local no puede llegar a Supabase (ver _supabase_simulado).
await servidorSeguro(BASE);
// Las capturas, en tools/out/ (git las ignora): en la raíz se publicaban
// en klendar.app (revisión del 3-11-2026, 5.4).
const OUT = process.env.OUT || 'tools/out';
(await import('node:fs')).mkdirSync(OUT, { recursive: true });
const SOLO = process.env.SOLO || '';
const PUB_PORT = Number(process.env.PUB_PORT || 8812);
const FALSO_PORT = Number(process.env.FALSO_PORT || 8813);
const U = '0e7717e0-0000-4000-8000-0000000115a1';
const BIZ = 'b1000000-0000-4000-8000-0000000115a1';
const CODE = 'Ab3_-Ab3_-Ab3_-A';
// El código de un pedido que ya tiene a alguien, el del cartel viejo y el de
// un cartel en una base sin la migración.
const COGIDO = 'Cog1d-Cog1d-Cog1';
const CARTEL = 'Car7e-Car7e-Car7';
const VIEJA = 'Vie7a-Vie7a-Vie7';
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO:', m); } else console.log('ok:', m); };

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
  sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal2',
  amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
})}.firma`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'listo.prueba@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const sesion = () => JSON.stringify({ access_token: jwt(), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER });
const masMin = (m) => new Date(Date.now() + m * 60e3).toISOString();
const SUB = { plan_slug: 'standard', plan_names: { es: 'Klendar', en: 'Klendar' }, status: 'active', period_end: masMin(60 * 480), payment_method: 'transfer',
  price_cents: 1990, active_offers: 0, max_active_offers: null, has_analytics: true, boosts_included: 0, boosts_used: 0,
  billing: { enabled: true, blocked: false, hold: null, block_soon: false } };
const NEGOCIO = { id: BIZ, name: 'Café Norte', logo_url: null, slug: 'cafe-norte', address: 'Calle Mayor 1, 28013 Madrid', city: 'Madrid', adults_only: false };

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
    if (p.startsWith('/rest/v1/rpc/')) {
      const fn = p.slice('/rest/v1/rpc/'.length);
      estado.llamadas.push([fn, body]);
      if (estado.tarda?.[fn]) await new Promise((ya) => { setTimeout(ya, estado.tarda[fn]); });
      const r = estado.rpc[fn];
      if (r !== undefined) return json(typeof r === 'function' ? r(body) : r);
      return json(null);
    }
    if (p.startsWith('/rest/v1/favorites')) return json(estado.fav ? [{ business_id: BIZ }] : []);
    if (p.startsWith('/rest/v1/businesses')) return json([{ id: BIZ, name: 'Café Norte', time_zone: 'Europe/Madrid', category_id: null, amenities: [], address: 'Calle Mayor 1', city: 'Madrid' }]);
    if (p.startsWith('/rest/v1/')) return json([]);
    return json({});
  };
}

/** La lista de mentira: lo mismo que `business_orders` en la base. */
function pedidosFalso(rol = 'owner', { enabled = true, perOrder = true } = {}) {
  const yaEscaneado = (person, note = null) => ({ name: note || person, note, person, linked: true, claim_code: null });
  const sinEscanear = (id, note = null) => ({ name: note, note, person: null, linked: false, claim_code: `Qr${id}-Qr${id}-Qr${id}`.slice(0, 16) });
  const k = {
    enabled, ended: false, next: 27,
    entries: [
      { id: 'o24', number: 24, status: 'waiting', ...yaEscaneado('Lucía'), created_at: masMin(-7) },
      { id: 'o25', number: 25, status: 'waiting', ...sinEscanear('o25', '2 cafés'), created_at: masMin(-4) },
      { id: 'o26', number: 26, status: 'waiting', ...yaEscaneado('Jorge'), created_at: masMin(0) },
      { id: 'o23', number: 23, status: 'ready', ...yaEscaneado('Carla'), created_at: masMin(-12), ready_at: masMin(-2) },
      { id: 'o22', number: 22, status: 'picked_up', ...yaEscaneado('Pablo'), created_at: masMin(-30), ready_at: masMin(-20), done_at: masMin(-15) },
    ],
    notified: 41,
  };
  const cuenta = (s) => k.entries.filter((e) => e.status === s).length;
  const estado = () => ({
    ok: true, ...(perOrder ? { per_order: true } : {}), enabled: k.enabled, can_manage: rol !== 'staff', blocked: false, paused: false, code: CODE,
    stats: { today: { notified: k.notified, avg_wait_minutes: 6.5 }, month: { notified: 812, avg_wait_minutes: 7.2 } },
    board: k.ended ? { status: 'ended', entries: [], waiting: 0, ready: 0 }
      : { status: 'open', waiting: cuenta('waiting'), ready: cuenta('ready'), picked_up: cuenta('picked_up'), entries: k.entries },
    now: new Date().toISOString(),
  });
  const pon = (id, status) => { const e = k.entries.find((x) => x.id === id); if (e) { e.status = status; if (status === 'ready') e.ready_at = masMin(0); else e.done_at = masMin(0); } };
  /** Alguien escanea el código del pedido. */
  const escanea = (id, person) => { const e = k.entries.find((x) => x.id === id); if (e) Object.assign(e, { person, linked: true, claim_code: null, name: e.note || person }); };
  return { k, estado, escanea, rpc: {
    business_orders: () => estado(),
    set_orders_enabled: (b) => { k.enabled = b.p_enabled; return estado(); },
    order_create: (b) => {
      const n = k.next++;
      const e = { id: `o${n}`, number: n, status: 'waiting', ...sinEscanear(`o${n}`, b.p_note || null), created_at: masMin(0) };
      k.entries.unshift(e);
      return { ...estado(), created: { id: e.id, number: n, claim_code: e.claim_code, note: e.note } };
    },
    order_set_ready: (b) => {
      const e = k.entries.find((x) => x.id === b.p_ticket);
      pon(b.p_ticket, 'ready');
      if (e?.linked) k.notified += 1;
      return { ...estado(), ready_id: b.p_ticket, ready_number: e?.number, ready_linked: !!e?.linked };
    },
    order_set_status: (b) => { pon(b.p_ticket, b.p_status); return estado(); },
    end_orders: () => { k.ended = true; return estado(); },
    reopen_orders: () => { k.ended = false; return estado(); },
    rotate_order_code: () => estado(),
  } };
}

async function contextoPanel(nav, vp, { rol = 'owner', enabled = true, perOrder = true } = {}) {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); localStorage.setItem('klendar_lang', 'es'); } catch { /* */ } }, [`sb-${REF}-auth-token`, sesion()]);
  const pf = pedidosFalso(rol, { enabled, perOrder });
  const estado = { llamadas: [], rpc: {}, pf };
  Object.assign(estado.rpc, {
    my_consents: { terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true },
    my_businesses: [{ id: BIZ, name: 'Café Norte', role: rol, verification_status: 'verified', is_active: true, time_zone: 'Europe/Madrid', city: 'Madrid' }],
    business_is_organizer: false,
    my_entity_application: { entity_kind: null, can_apply: true, why: null, application: null },
    my_subscription: SUB,
    business_stats: { redemptions_30d: 3 },
    my_business_offers: [],
    business_loyalty: { ok: true },
    business_tools_overview: () => ({ ok: true, can_edit: rol !== 'staff', team: { members: 2 }, series: { rules_active: 0 },
      orders: { enabled: pf.k.enabled, waiting: pf.k.entries.filter((e) => e.status === 'waiting').length, ready: 1, notified_today: pf.k.notified } }),
    business_private: { tax_id: '' },
    business_report: { ok: true, totals: {}, daily: [], offers: [], by_hour: [], redemptions: [], loyalty: {} },
    business_audience: null,
    business_link_taps_report: [],
    table_qr_stats: { ok: true, has: false },
    business_recent_validations: [],
    ...pf.rpc,
  });
  await ctx.route(`${SUPA}/**`, supabaseFalso(estado));
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  p.setDefaultTimeout(15000);
  return { ctx, p, estado, errores };
}
const vista = (p) => p.locator('#view').innerText();
const llamadas = (estado, fn) => estado.llamadas.filter(([f]) => f === fn);
const sinScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 0);

/** El QR se ve entero, sin salirse de la ventana. */
const qrDentro = (p) => p.evaluate(() => {
  const r = document.querySelector('.listo-qr-caja svg')?.getBoundingClientRect();
  return !!r && r.width >= 200 && r.left >= 0 && r.right <= document.documentElement.clientWidth;
});
/** En una ventana apaisada ancha, el QR a un lado del número. */
const qrAlLado = (p) => p.evaluate(() => {
  const q = document.querySelector('.listo-qr-caja')?.getBoundingClientRect();
  const n = document.querySelector('.listo-qr-cabeza')?.getBoundingClientRect();
  return !!q && !!n && q.left >= n.right - 1;
});

async function pedidos(nav, nombre, t, vp) {
  const { ctx, p, estado, errores } = await contextoPanel(nav, vp);
  const { pf } = estado;
  await p.goto(`${BASE}/panel/pedidos`);
  await p.waitForSelector('.listo-fila');
  let txt = await vista(p);
  ok(/Te aviso cuando esté listo/.test(await p.locator('#view h1').innerText()), `${nombre}/${t} pedidos: se llama como la herramienta`);
  ok(/3 preparando · 1 listo/.test(txt), `${nombre}/${t} pedidos: «3 preparando · 1 listo»`);
  ok(/Hoy: 41 pedidos avisados · Espera media: 6,5 min/.test(txt), `${nombre}/${t} pedidos: avisados hoy y espera media`);
  ok(/Lucía/.test(txt) && /hace 7 min/.test(txt) && /ahora mismo/.test(txt) && /listo hace 2 min/.test(txt), `${nombre}/${t} pedidos: quién y cuánto llevan`);
  ok(/2 cafés/.test(txt) && /sin escanear/.test(txt), `${nombre}/${t} pedidos: la nota y «sin escanear»`);
  ok(/Terminados \(1\)/.test(txt), `${nombre}/${t} pedidos: «Terminados (1)» plegado`);
  ok(!/Cartel para el mostrador|Cambiar el código del cartel/.test(txt), `${nombre}/${t} pedidos: sin cartel del mostrador`);
  ok(await p.locator('#listoNuevo button[type=submit].primary').count() === 1, `${nombre}/${t} pedidos: «Nuevo pedido» arriba`);
  ok(await p.locator('[data-qr]').count() === 1, `${nombre}/${t} pedidos: «Enseñar el código» solo en el que no se ha escaneado`);
  ok(await sinScroll(p), `${nombre}/${t} pedidos: sin desplazamiento horizontal`);
  await p.screenshot({ path: `${OUT}/panel-pedidos-${nombre}-${t}.png`, fullPage: true });
  // «Nuevo pedido» con la nota: su QR.
  await p.fill('#listoNuevo input[name=nota]', 'Ana');
  await p.click('#listoNuevo button[type=submit]');
  await p.waitForSelector('.listo-qr-caja svg');
  ok(llamadas(estado, 'order_create')[0]?.[1]?.p_note === 'Ana', `${nombre}/${t} nuevo: order_create con la nota`);
  txt = await vista(p);
  ok(/Código del pedido/.test(txt) && /Nº 27/.test(txt) && /Ana/.test(txt) && /Esperando a que lo escanee…/.test(txt), `${nombre}/${t} nuevo: «Nº 27», la nota y «Esperando a que lo escanee…»`);
  ok(await qrDentro(p), `${nombre}/${t} nuevo: el QR grande y entero`);
  ok(await sinScroll(p), `${nombre}/${t} nuevo: sin desplazamiento horizontal`);
  const ancho = vp.width >= 900 && vp.width > vp.height;
  if (ancho) ok(await qrAlLado(p), `${nombre}/${t} nuevo: apaisado, el QR a un lado`);
  const codigo = await p.locator('.listo-qr-caja').getAttribute('aria-label');
  ok(/Código QR del pedido 27/.test(codigo || ''), `${nombre}/${t} nuevo: el lector oye «Código QR del pedido 27»`);
  await p.screenshot({ path: `${OUT}/panel-pedido-qr-${nombre}-${t}.png`, fullPage: true });
  // Lo escanea Marta: se ve sin recargar.
  pf.escanea('o27', 'Marta');
  await p.waitForFunction(() => /Marta se ha apuntado/.test(document.querySelector('#view')?.innerText || ''), null, { timeout: 12000 });
  ok(await p.locator('.listo-qr-caja').count() === 0, `${nombre}/${t} nuevo: «Marta se ha apuntado» y el QR se quita`);
  await p.screenshot({ path: `${OUT}/panel-pedido-apuntado-${nombre}-${t}.png`, fullPage: true });
  // El siguiente desde ahí.
  await p.click('[data-listo="nuevo"]');
  await p.waitForFunction(() => /Nº 28/.test(document.querySelector('#view')?.innerText || ''));
  ok(llamadas(estado, 'order_create').length === 2 && await p.locator('.listo-qr-caja svg').count() === 1, `${nombre}/${t} nuevo: «Nuevo pedido» desde el QR → Nº 28`);
  await p.click('[data-listo="lista"]');
  await p.waitForSelector('.listo-fila');
  // «Enseñar el código» del 25.
  await p.click('.listo-fila[data-pedido="o25"] [data-qr]');
  await p.waitForSelector('.listo-qr-caja svg');
  ok(/Nº 25/.test(await vista(p)) && /2 cafés/.test(await vista(p)), `${nombre}/${t} pedidos: «Enseñar el código» del 25`);
  await p.click('[data-listo="lista"]');
  await p.waitForSelector('.listo-fila');
  // «Listo» en el 25 (sin escanear) y en el 24 (apuntada).
  await p.click('button[data-listo-ya="o25"]');
  await p.waitForTimeout(500);
  ok(/No escaneó el código: dilo en el mostrador/.test(await p.locator('body').innerText()), `${nombre}/${t} pedidos: «Listo» sin escanear lo dice`);
  await p.click('button[data-listo-ya="o24"]');
  await p.waitForTimeout(500);
  ok(llamadas(estado, 'order_set_ready').some(([, b]) => b.p_ticket === 'o24'), `${nombre}/${t} pedidos: «Listo» → order_set_ready(o24)`);
  ok(/Avisado el 24/.test(await p.locator('body').innerText()), `${nombre}/${t} pedidos: «Avisado el 24»`);
  // «Recogido» en el 23.
  // Con el servidor lento: lo que se abre o se escribe mientras contesta sigue
  // ahí al repintar la lista (el ⋮ se cerraba y la nota se borraba; 24-12).
  estado.tarda = { order_set_status: 900 };
  await p.click('.listo-fila[data-pedido="o23"] button[data-recogido]');
  await p.fill('#listoNuevo input[name=nota]', 'Mesa 4');
  await p.click('.listo-fila[data-pedido="o26"] details.mas summary');
  await p.waitForFunction(() => !document.querySelector('.listo-fila[data-pedido="o23"]'), null, { timeout: 10000 }).catch(() => {});
  ok(await p.locator('.listo-fila[data-pedido="o26"] details.mas[open]').count() === 1, `${nombre}/${t} pedidos: el menú abierto no se cierra al llegar la respuesta`);
  ok(await p.locator('#listoNuevo input[name=nota]').inputValue() === 'Mesa 4', `${nombre}/${t} pedidos: la nota a medio escribir no se borra`);
  if (await p.locator('.listo-fila[data-pedido="o26"] details.mas[open]').count()) await p.click('.listo-fila[data-pedido="o26"] details.mas summary');
  await p.fill('#listoNuevo input[name=nota]', '');
  estado.tarda = null;
  ok(llamadas(estado, 'order_set_status').some(([, b]) => b.p_ticket === 'o23' && b.p_status === 'picked_up'), `${nombre}/${t} pedidos: «Recogido» → picked_up`);
  // «Quitar» el 26, con su pregunta.
  await p.click('.listo-fila[data-pedido="o26"] details.mas summary');
  await p.click('.listo-fila[data-pedido="o26"] button[data-quita]');
  await p.waitForSelector('#modal[open]');
  const dlg = await p.locator('#modal').innerText();
  ok(/¿Quitar el 26\?/.test(dlg) && /Si escaneó el código, le avisamos/.test(dlg), `${nombre}/${t} pedidos: «¿Quitar el 26?»`);
  await p.click('#modal button[type=submit]');
  await p.waitForTimeout(500);
  ok(llamadas(estado, 'order_set_status').some(([, b]) => b.p_ticket === 'o26' && b.p_status === 'removed'), `${nombre}/${t} pedidos: «Quitar» → removed`);
  // «Terminar por hoy».
  await p.click('[data-listo="terminar"]');
  await p.waitForSelector('#modal[open]');
  ok(/¿Terminar por hoy\?/.test(await p.locator('#modal').innerText()), `${nombre}/${t} pedidos: «¿Terminar por hoy?»`);
  await p.click('#modal button[type=submit]');
  await p.waitForSelector('[data-listo="reabrir"]');
  ok(/Has terminado por hoy/.test(await vista(p)) && /No entran pedidos nuevos hasta mañana a las 6:00\./.test(await vista(p)), `${nombre}/${t} pedidos: «Has terminado por hoy»`);
  await p.click('[data-listo="reabrir"]');
  await p.waitForSelector('.listo-fila');
  ok(llamadas(estado, 'reopen_orders').length === 1, `${nombre}/${t} pedidos: «Volver a abrir»`);
  ok(errores.length === 0, `${nombre}/${t} pedidos: sin errores de JavaScript (${errores.join(' | ')})`);
  await ctx.close();
}

async function apagado(nav, nombre, t, vp) {
  let { ctx, p, estado, errores } = await contextoPanel(nav, vp, { enabled: false });
  await p.goto(`${BASE}/panel/pedidos`);
  await p.waitForSelector('[data-listo="activar"]');
  ok(/Te aviso cuando esté listo/.test(await vista(p)) && /Así funciona/.test(await vista(p))
    && await p.locator('.listo-pasos li').count() === 3 && /Tomas el pedido y tocas «Nuevo pedido»\./.test(await vista(p)), `${nombre}/${t} apagado: los tres pasos`);
  ok(await sinScroll(p), `${nombre}/${t} apagado: sin desplazamiento horizontal`);
  await p.screenshot({ path: `${OUT}/panel-pedidos-apagado-${nombre}-${t}.png`, fullPage: true });
  await p.click('[data-listo="activar"]');
  await p.waitForSelector('.listo-fila');
  ok(llamadas(estado, 'set_orders_enabled')[0]?.[1]?.p_enabled === true, `${nombre}/${t} apagado: «Activar el avisador» → set_orders_enabled(true)`);
  ok(errores.length === 0, `${nombre}/${t} apagado: sin errores de JavaScript (${errores.join(' | ')})`);
  await ctx.close();
  ({ ctx, p, estado, errores } = await contextoPanel(nav, vp, { rol: 'staff', enabled: false }));
  await p.goto(`${BASE}/panel/pedidos`);
  await p.waitForSelector('.listo-apagado');
  ok(/El avisador de pedidos está apagado/.test(await vista(p)) && await p.locator('[data-listo="activar"]').count() === 0
    && await p.locator('.listo-pasos li').count() === 3, `${nombre}/${t} empleado: apagado, con los pasos y sin «Activar»`);
  await ctx.close();
  ({ ctx, p, estado, errores } = await contextoPanel(nav, vp, { rol: 'staff' }));
  await p.goto(`${BASE}/panel/pedidos`);
  await p.waitForSelector('.listo-fila');
  ok(await p.locator('[data-listo="terminar"]').count() === 0 && await p.locator('button[data-listo-ya]').count() === 3
    && await p.locator('#listoNuevo button[type=submit]:not([disabled])').count() === 1, `${nombre}/${t} empleado: crea pedidos y marca «Listo», sin terminar por hoy`);
  ok(errores.length === 0, `${nombre}/${t} empleado: sin errores de JavaScript (${errores.join(' | ')})`);
  await ctx.close();
  // Sin la migración en la base: la lista de antes y «Nuevo pedido» desactivado.
  ({ ctx, p, estado, errores } = await contextoPanel(nav, vp, { perOrder: false }));
  await p.goto(`${BASE}/panel/pedidos`);
  await p.waitForSelector('.listo-fila');
  ok(await p.locator('#listoNuevo button[type=submit][disabled]').count() === 1
    && /falta una actualización del servidor/.test(await vista(p)), `${nombre}/${t} sin la migración: «Nuevo pedido» desactivado con su aviso`);
  ok(errores.length === 0, `${nombre}/${t} sin la migración: sin errores de JavaScript (${errores.join(' | ')})`);
  await ctx.close();
}

async function resto(nav, nombre, t, vp) {
  const { ctx, p, errores } = await contextoPanel(nav, vp);
  // Negocio › En el local: la baldosa (antes, la tarjeta de «Más herramientas»).
  await p.goto(`${BASE}/panel/negocio`);
  await p.waitForSelector('.neg-tiles');
  let txt = await vista(p);
  ok(/Pedido listo/.test(txt) && await p.locator('.neg-grupo:not(.neg-usos) [data-neg="orders"][href="/panel/pedidos"]').count() === 1, `${nombre}/${t} Negocio: la baldosa «Pedido listo» lleva a /panel/pedidos`);
  ok(/Te aviso cuando esté listo/.test(await p.locator('[data-neg="orders"]').getAttribute('aria-label')), `${nombre}/${t} Negocio: el lector oye «Te aviso cuando esté listo»`);
  await p.goto(`${BASE}/panel/hoy`);
  await p.waitForSelector('#listoCaja .fila-inicio');
  ok(/Pedidos de hoy · 3 preparando/.test(await p.locator('#listoCaja').innerText()), `${nombre}/${t} resumen: «Pedidos de hoy · 3 preparando»`);
  await p.goto(`${BASE}/panel/validar`);
  await p.waitForSelector('#listoEntrada a[href="/panel/pedidos"]');
  ok(true, `${nombre}/${t} validar: el botón «Pedidos de hoy»`);
  await p.goto(`${BASE}/panel/informe`);
  await p.waitForSelector('#informeListo details.plegable');
  const d = p.locator('#informeListo details');
  ok(/Te aviso cuando esté listo/.test(await d.locator('summary').innerText()) && /Pedidos avisados: 41 hoy · 812 este mes/.test(await d.locator('summary').innerText()), `${nombre}/${t} cifras: plegable con su resumen`);
  await d.locator('summary').click();
  txt = await d.innerText();
  ok(/Espera media: 6,5 min hoy · 7,2 min este mes/.test(txt), `${nombre}/${t} cifras: espera media`);
  ok(errores.length === 0, `${nombre}/${t} resto del panel: sin errores de JavaScript (${errores.join(' | ')})`);
  await ctx.close();
}

async function contextoCuenta(nav, vp, { conSesion = true, locale = 'es-ES', lang = 'es' } = {}) {
  const ctx = await nav.newContext({ viewport: vp, locale, timezoneId: 'Europe/Madrid' });
  await ctx.addInitScript(([k, v, l, con]) => { try { if (con) localStorage.setItem(k, v); localStorage.setItem('klendar_lang', l); } catch { /* */ } }, [`sb-${REF}-auth-token`, sesion(), lang, conSesion]);
  const m = { status: null };
  const ticket = () => ({ id: 't1', number: 24, status: m.status, created_at: masMin(-3), ready_at: m.status === 'ready' ? masMin(0) : null,
    expires_at: m.status === 'ready' ? masMin(120) : null, ahead: 1, code: CODE, business: NEGOCIO });
  const estado = { llamadas: [], fav: false, m, rpc: {
    my_consents: { terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true },
    my_businesses: [],
    orders_info: (b) => (b.p_code === CODE
      ? { ok: true, kind: 'order', business: NEGOCIO, state: 'available', team: false, order: { number: 24, status: 'waiting' }, me: m.status ? ticket() : null }
      : b.p_code === COGIDO ? { ok: false, error: 'bad_code', reason: 'taken', business: NEGOCIO }
        : b.p_code === CARTEL ? { ok: false, error: 'bad_code', reason: 'counter', business: NEGOCIO }
          : { ok: false, error: 'bad_code' }),
    order_join: () => { m.status = 'waiting'; return { ok: true, ...ticket() }; },
    order_leave: () => { m.status = 'left'; return { ok: true }; },
    my_orders: () => (m.status === 'waiting' || m.status === 'ready' ? [ticket()] : []),
    // Desde A17 (46f8f852, 8-12) la web pide las del local sin día y se queda
    // con lo que empieza hoy o ya ha empezado (como `todayOffers` de la app):
    // la oferta, empezada hace una hora; el evento, dentro de tres días, no sale.
    business_offers_page: [
      { id: 'f1000000-0000-4000-8000-0000000115a1', title: 'Café + tostada 2,50 €', kind: 'flash_offer', images: [], redeem_start_at: new Date(Date.now() - 3600e3).toISOString() },
      { id: 'f1000000-0000-4000-8000-0000000115a2', title: 'Concierto del jueves', kind: 'event', images: [], event_at: new Date(Date.now() + 3 * 86400e3).toISOString() },
    ],
    toggle_favorite: () => { estado.fav = !estado.fav; return estado.fav; },
    my_redemptions: [], my_passes: [], my_stamp_rewards: [], my_queue_turns: [], my_spot_gifts: [], my_birthday_gifts: [],
  } };
  await ctx.route(`${SUPA}/**`, supabaseFalso(estado));
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  p.setDefaultTimeout(15000);
  return { ctx, p, estado, errores };
}

async function cuenta(nav, nombre, t, vp) {
  let { ctx, p, estado, errores } = await contextoCuenta(nav, vp);
  await p.goto(`${BASE}/cuenta/listo/${CODE}`);
  await p.waitForSelector('#listo-pedir');
  let txt = await vista(p);
  ok(/Café Norte/.test(txt) && /Tu número/.test(txt) && /24/.test(txt) && /Te avisamos en el móvil cuando esté listo\./.test(txt), `${nombre}/${t} cuenta: el local, «Tu número 24» y la frase`);
  ok(await sinScroll(p), `${nombre}/${t} cuenta: sin desplazamiento horizontal (apuntarse)`);
  ok(await p.locator('#listo-pedir.accent').count() === 1, `${nombre}/${t} cuenta: «Avísame cuando esté listo» en coral`);
  await p.screenshot({ path: `${OUT}/cuenta-listo-pedir-${nombre}-${t}.png`, fullPage: true });
  await p.click('#listo-pedir');
  await p.waitForSelector('#listo-salir');
  txt = await vista(p);
  ok(llamadas(estado, 'order_join').length === 1 && /Tu número/.test(txt) && /24/.test(txt) && /Preparando…/.test(txt), `${nombre}/${t} cuenta: «Tu número 24 · Preparando…»`);
  await p.waitForSelector('#listo-fav');
  txt = await vista(p);
  ok(/Mientras esperas/.test(txt) && /Añadir a favoritos/.test(txt) && /Café \+ tostada 2,50 €/.test(txt), `${nombre}/${t} cuenta: «Mientras esperas» con favoritos y lo de hoy`);
  ok(!/Concierto del jueves/.test(txt), `${nombre}/${t} cuenta: «Mientras esperas» sin lo de otro día`);
  ok(await p.locator('.listo-mientras .accent').count() === 0, `${nombre}/${t} cuenta: «Mientras esperas» sin coral`);
  await p.click('#listo-fav');
  await p.waitForFunction(() => /Quitar de favoritos/.test(document.querySelector('#listo-fav')?.innerText || ''));
  ok(llamadas(estado, 'toggle_favorite').length === 1, `${nombre}/${t} cuenta: «Añadir a favoritos» → toggle_favorite`);
  ok(await sinScroll(p), `${nombre}/${t} cuenta: sin desplazamiento horizontal`);
  await p.screenshot({ path: `${OUT}/cuenta-listo-preparando-${nombre}-${t}.png`, fullPage: true });
  // Lo marcan: en 10 s se ve, sin recargar.
  estado.m.status = 'ready';
  await p.waitForFunction(() => /¡Listo! Pasa a recogerlo/.test(document.querySelector('#view')?.innerText || ''), null, { timeout: 15000 });
  ok(/Di tu número en el mostrador\./.test(await vista(p)), `${nombre}/${t} cuenta: «¡Listo! Pasa a recogerlo» al momento`);
  await p.screenshot({ path: `${OUT}/cuenta-listo-listo-${nombre}-${t}.png`, fullPage: true });
  // «Tus códigos».
  await p.goto(`${BASE}/cuenta/codigos`);
  await p.waitForSelector('a[href="/cuenta/listo/' + CODE + '"]');
  ok(/Tu pedido en Café Norte/.test(await vista(p)), `${nombre}/${t} cuenta: «Tu pedido en Café Norte» en «Tus códigos»`);
  // «Ya no lo espero».
  await p.goto(`${BASE}/cuenta/listo/${CODE}`);
  await p.waitForSelector('#listo-salir');
  await p.click('#listo-salir');
  await p.waitForSelector('dialog[open]');
  ok(/¿Ya no lo esperas\?/.test(await p.locator('dialog[open]').innerText()), `${nombre}/${t} cuenta: «¿Ya no lo esperas?»`);
  await p.locator('dialog[open] button').filter({ hasText: 'Ya no lo espero' }).click();
  await p.waitForFunction(() => /Ya no esperas este pedido/.test(document.querySelector('#view')?.innerText || ''));
  ok(llamadas(estado, 'order_leave').length === 1 && /Ver el local/.test(await vista(p)) && await p.locator('#listo-otro').count() === 0, `${nombre}/${t} cuenta: «Ya no esperas este pedido» con «Ver el local»`);
  // Un código que ya usó otra persona y el cartel viejo.
  await p.goto(`${BASE}/cuenta/listo/${COGIDO}`);
  await p.waitForFunction(() => /Este pedido ya tiene a alguien apuntado/.test(document.querySelector('#view')?.innerText || ''));
  ok(/Cada código vale para una sola persona/.test(await vista(p)) && await p.locator('#listo-pedir').count() === 0, `${nombre}/${t} cuenta: código de otra persona`);
  await p.goto(`${BASE}/cuenta/listo/${CARTEL}`);
  await p.waitForFunction(() => /Pide en el mostrador y escanea el código de tu pedido/.test(document.querySelector('#view')?.innerText || ''));
  ok(await sinScroll(p), `${nombre}/${t} cuenta: el cartel viejo, sin desplazamiento horizontal`);
  // Uno que no existe.
  await p.goto(`${BASE}/cuenta/listo/XXXXXXXXXXXXXXXX`);
  await p.waitForFunction(() => /Este código ya no vale/.test(document.querySelector('#view')?.innerText || ''));
  ok(true, `${nombre}/${t} cuenta: código que no existe`);
  ok(errores.length === 0, `${nombre}/${t} cuenta: sin errores de JavaScript (${errores.join(' | ')})`);
  await ctx.close();
  // Sin sesión.
  ({ ctx, p, estado, errores } = await contextoCuenta(nav, vp, { conSesion: false }));
  await p.goto(`${BASE}/cuenta/listo/${CODE}`);
  await p.waitForSelector('#view a[href*="entrar"]');
  ok(/Entrar para que te avisemos/.test(await vista(p)), `${nombre}/${t} cuenta sin sesión: «Entrar para que te avisemos»`);
  await ctx.close();
  // En catalán.
  ({ ctx, p, estado, errores } = await contextoCuenta(nav, vp, { locale: 'ca-ES', lang: 'ca' }));
  await p.goto(`${BASE}/cuenta/listo/${CODE}?lang=ca`);
  await p.waitForSelector('#listo-pedir');
  await p.waitForTimeout(800);
  ok(/Avisa’m quan estigui a punt/.test(await vista(p)), `${nombre}/${t} cuenta en catalán: «Avisa’m quan estigui a punt»`);
  await ctx.close();
}

// ── Lo público, con las Functions de verdad ────────────────────────────────
const PUB = { state: 'available' };
function supabasePublico() {
  return createServer((req, res) => {
    let datos = '';
    req.on('data', (c) => { datos += c; });
    req.on('end', () => {
      const p = new URL(req.url, 'http://x').pathname;
      let body = {};
      try { body = JSON.parse(datos || '{}'); } catch { /* */ }
      const json = (b) => { res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(JSON.stringify(b)); };
      const fn = p.startsWith('/rest/v1/rpc/') ? p.slice('/rest/v1/rpc/'.length) : null;
      if (fn === 'orders_info') {
        if (body.p_code === CODE) return json({ ok: true, kind: 'order', business: NEGOCIO, state: PUB.state, team: false, order: { number: 24, status: 'waiting' }, me: null });
        if (body.p_code === COGIDO) return json({ ok: false, error: 'bad_code', reason: 'taken', business: NEGOCIO });
        if (body.p_code === CARTEL) return json({ ok: false, error: 'bad_code', reason: 'counter', business: NEGOCIO });
        // Una base sin la migración: el cartel fijo de antes.
        if (body.p_code === VIEJA) return json({ ok: true, business: NEGOCIO, state: 'available', team: false, me: null });
        return json({ ok: false, error: 'bad_code' });
      }
      return json([]);
    });
  });
}

async function publico(nav, nombre, t, vp) {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  const URLP = `http://localhost:${PUB_PORT}`;
  PUB.state = 'available';
  let r = await p.goto(`${URLP}/listo/${CODE}?lang=es`, { waitUntil: 'load' });
  let txt = await p.locator('main').innerText();
  ok(r.status() === 200 && /Café Norte/.test(txt) && /Entrar para que te avisemos/.test(txt) && /Tu número/i.test(txt) && /24/.test(txt)
    && /Es el número que te dicen en el mostrador/.test(txt), `${nombre}/${t} público: el local, el número y «Entrar para que te avisemos»`);
  ok((r.headers()['x-robots-tag'] || '').includes('noindex'), `${nombre}/${t} público: noindex`);
  ok(await p.locator(`a[href*="siguiente=listo%2F${CODE}"]`).count() === 1, `${nombre}/${t} público: entrar vuelve a /cuenta/listo/<código>`);
  ok(await sinScroll(p), `${nombre}/${t} público: sin desplazamiento horizontal`);
  await p.screenshot({ path: `${OUT}/publico-listo-${nombre}-${t}.png`, fullPage: true });
  PUB.state = 'paused';
  await p.goto(`${URLP}/listo/${CODE}?lang=es`);
  ok(/Ahora no se pueden pedir avisos aquí/.test(await p.locator('main').innerText()), `${nombre}/${t} público: en pausa`);
  PUB.state = 'off';
  await p.goto(`${URLP}/listo/${CODE}?lang=es`);
  ok(/Este local no avisa de pedidos ahora/.test(await p.locator('main').innerText()), `${nombre}/${t} público: apagado`);
  PUB.state = 'available';
  r = await p.goto(`${URLP}/listo/${COGIDO}?lang=es`);
  ok(r.status() === 200 && /Este pedido ya tiene a alguien apuntado/.test(await p.locator('main').innerText()), `${nombre}/${t} público: código de otra persona`);
  r = await p.goto(`${URLP}/listo/${CARTEL}?lang=es`);
  txt = await p.locator('main').innerText();
  ok(r.status() === 200 && /Pide en el mostrador y escanea el código de tu pedido/.test(txt) && /Café Norte/.test(txt), `${nombre}/${t} público: el cartel viejo dice qué hacer`);
  ok(await sinScroll(p), `${nombre}/${t} público: el cartel viejo, sin desplazamiento horizontal`);
  r = await p.goto(`${URLP}/listo/XXXXXXXXXXXXXXXX?lang=es`);
  ok(r.status() === 404 && /Este código ya no vale/.test(await p.locator('main').innerText()), `${nombre}/${t} público: código que no existe (404)`);
  await p.goto(`${URLP}/en/ready/${CODE}`);
  txt = await p.locator('main').innerText();
  ok(/Ready alert/i.test(txt) && /Log in so we can tell you/.test(txt), `${nombre}/${t} público en inglés`);
  r = await p.goto(`${URLP}/cartel/listo/${CARTEL}`);
  ok(r.status() === 410 && /Este cartel ya no se usa/.test(await p.locator('body').innerText()), `${nombre}/${t} el cartel para imprimir ya no se usa`);
  r = await p.goto(`${URLP}/cartel/listo/${VIEJA}`);
  txt = await p.locator('body').innerText();
  ok(r.status() === 200 && /Café Norte/.test(txt) && /Te aviso cuando esté listo/i.test(txt) && /¿Has pedido\? Escanea/.test(txt), `${nombre}/${t} con una base sin la migración, el cartel de antes`);
  await p.waitForSelector('.qr svg');
  if (t === 'escritorio') await p.screenshot({ path: `${OUT}/cartel-listo-viejo-${nombre}.png`, fullPage: true });
  ok(errores.length === 0, `${nombre}/${t} público: sin errores de JavaScript (${errores.join(' | ')})`);
  await ctx.close();
}

let servidor = null;
let falso = null;
if (!SOLO || /publico/.test(SOLO)) {
  falso = supabasePublico();
  await new Promise((r) => falso.listen(FALSO_PORT, r));
  servidor = spawn(process.execPath, [fileURLToPath(new URL('./serve_dev.mjs', import.meta.url))], {
    env: { ...process.env, PORT: String(PUB_PORT), SUPABASE_URL: `http://localhost:${FALSO_PORT}`, SUPABASE_KEY: 'falsa' }, stdio: 'ignore',
  });
  await new Promise((r) => setTimeout(r, 2500));
}

const PRUEBAS = { pedidos, apagado, resto, cuenta, publico };
for (const [nombre, tipo] of [['chromium', chromium], ['webkit', webkit]].filter(([n]) => !process.env.NAV || n === process.env.NAV)) {
  const nav = await tipo.launch();
  for (const [t, vp] of [['movil', { width: 390, height: 844 }], ['tablet', { width: 768, height: 1024 }],
    ['tablet-tumbada', { width: 1024, height: 768 }], ['escritorio', { width: 1366, height: 1024 }]]) {
    for (const [k, f] of Object.entries(PRUEBAS)) {
      if (SOLO && !SOLO.split(',').includes(k)) continue;
      await f(nav, nombre, t, vp).catch((e) => ok(false, `${nombre}/${t} ${k}: ${e.message.split('\n')[0]}`));
    }
  }
  await nav.close();
}
if (servidor) servidor.kill();
if (falso) falso.close();
console.log(fallos ? `${fallos} fallo(s)` : 'Todo bien');
process.exit(fallos ? 1 : 0);
