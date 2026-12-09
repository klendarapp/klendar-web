// Revisión de casos del 3-12, prioridad Media, tanda 8 (RUNBOOK de la app,
// «Tanda 8»), con un Supabase de mentira (no toca dev ni prod):
//
//   A23  Planes (lista y calendario) con los encargos vivos, las listas de
//        espera (con la plaza guardada) y los grupos aceptados;
//   A91  «Edad» en los Ajustes sin sesión: «Soy menor» se puede cambiar;
//   A95  la tele sin red más de 10 minutos quita «¿Hay sitio?» y las plazas;
//   A97  «Compartir en historias» avisa si acaba en menos de una hora.
//
//   PW=<ruta a playwright> node tools/arreglos1_media8_check.mjs
import { readFileSync } from 'node:fs';
import { playwright, REF, SUPA, realtimeMudo, servidorSeguro } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';

let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLA:', m); } else console.log('ok:', m); };

const { chromium } = playwright();
const web = process.env.BASE ? null : await webConDatos({ puerto: Number(process.env.PORT || 8860) });
const BASE = process.env.BASE || web.BASE;
await servidorSeguro(BASE);
const U = '0e7717e0-0000-4000-8000-00000000a8a0';
const BIZ = 'b1000000-0000-4000-8000-00000000a8a0';
const BIZ2 = 'b1000000-0000-4000-8000-00000000a8a1';
const CATS = [
  { id: 'c0000000-0000-4000-8000-000000000001', slug: 'music', names: { es: 'Música', en: 'Music' }, position: 1 },
  { id: 'c0000000-0000-4000-8000-000000000002', slug: 'bar', names: { es: 'Bares', en: 'Bars' }, position: 2 },
];

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
  sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal2',
  amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
})}.firma`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'media8.prueba@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const sesion = () => JSON.stringify({ access_token: jwt(), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER });

// Fechas en Madrid: hoy y dentro de n días.
const diaMadrid = (n = 0) => {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const d = new Date(`${p}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

function supabaseFalso(estado) {
  return async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname;
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    let body = {};
    try { body = req.postDataJSON() || {}; } catch { /* sin cuerpo */ }
    if (p.startsWith('/auth/v1/user')) return json(USER);
    if (p.startsWith('/auth/v1/')) return json({});
    if (p === '/functions/v1/photo-fill') { estado.fotos.push(body); return json(estado.foto()); }
    if (p.startsWith('/functions/')) return json({ ok: true });
    if (p.startsWith('/rest/v1/rpc/')) {
      const fn = p.slice('/rest/v1/rpc/'.length);
      estado.llamadas.push([fn, body]);
      const r = estado.rpc[fn];
      if (r !== undefined) return json(typeof r === 'function' ? r(body) : r);
      return json(null);
    }
    if (p.startsWith('/rest/v1/categories')) return json(CATS);
    // La fecha de nacimiento (A87): la de [estado.nacimiento].
    if (p.startsWith('/rest/v1/profiles')) {
      const f = { birth_date: estado.nacimiento === undefined ? '1990-01-01' : estado.nacimiento };
      return json(/vnd\.pgrst\.object/.test(req.headers().accept || '') ? f : [f]);
    }
    if (p.startsWith('/rest/v1/offers')) {
      if (req.method() === 'POST') { estado.insertadas.push(body); return json({ id: 'x' }, 201); }
      return json([]);
    }
    if (p.startsWith('/rest/v1/businesses')) {
      return json([{ id: BIZ, time_zone: 'Europe/Madrid', category_id: CATS[1].id, logo_url: null, cover_image_url: null, gallery: [], opening_hours: null, menu_url: null, menu_images: [], created_at: '2026-01-01T00:00:00Z' }]);
    }
    if (p.startsWith('/rest/v1/')) return json([]);
    return json({});
  };
}

const NEGOCIO = (x = {}) => ({ id: BIZ, name: 'Bar Tanda', role: 'owner', verification_status: 'verified', is_active: true, time_zone: 'Europe/Madrid', city: 'Málaga', ...x });

async function contexto(nav, { rpc = {}, foto = () => ({ ok: true, kind: 'offer', read: null, left: 8 }), negocios = [NEGOCIO()], nacimiento } = {}) {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.addInitScript(([k, v]) => {
    try { localStorage.setItem(k, v); localStorage.setItem('klendar_lang', 'es'); } catch { /* */ }
  }, [`sb-${REF}-auth-token`, sesion()]);
  const estado = { llamadas: [], insertadas: [], fotos: [], rpc: {}, foto, nacimiento };
  Object.assign(estado.rpc, {
    my_consents: { terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true },
    my_businesses: negocios,
    business_is_organizer: false,
    my_entity_application: { entity_kind: null, can_apply: true, why: null, application: null },
    my_subscription: { plan_slug: 'standard', plan_names: { es: 'Klendar', en: 'Klendar' }, status: 'active', period_end: '2027-01-01T00:00:00Z',
      payment_method: 'transfer', price_cents: 1990, active_offers: 0, max_active_offers: null, has_analytics: true,
      billing: { enabled: true, blocked: false, hold: null, block_soon: false, block_kind: null } },
    my_business_offer_counts: { total: 1, todas: 1, activa: 1 },
    my_business_offers: [],
    my_business_offers_range: [],
    my_business_offer_next_day: null,
    business_tools_overview: { ok: true, can_edit: true, team: { members: 1 }, series: { rules_active: 0 } },
    business_closures: [],
    photo_fill_status: { available: true, consent: true, asked: true, offer_left: 10, menu_left: 12, max_menu_photos: 6 },
    link_fill_status: { available: false, consent: false, asked: false },
    business_today: { day: diaMadrid(), manager: true, validated: 0, views: 0, today: [], next: [], recent: [] },
    my_blocks: [],
  }, rpc);
  await ctx.route(`${SUPA}/**`, supabaseFalso(estado));
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  // «¿Salir sin guardar?» del navegador al recargar el alta: se sale.
  p.on('dialog', (d) => d.accept().catch(() => {}));
  p.setDefaultTimeout(15000);
  return { ctx, p, estado, errores };
}


const raiz = new URL('..', import.meta.url);
const lee = (f) => readFileSync(new URL(f, raiz), 'utf8');
const enHoras = (h) => new Date(Date.now() + h * 3600e3).toISOString();

const nav = await chromium.launch();
try {
  // ── A23: Planes con encargos, listas de espera y grupos ────────────────
  const ENCARGO = { id: 'e1', code: 'ENC1', status: 'accepted', item_name: 'Tarta de queso', quantity: 2, pickup_day: diaMadrid(2),
    slot_start: '10:00', slot_end: '11:00', business_id: BIZ, business_name: 'Horno Sol', options: [], can_cancel: true, cancel_until: enHoras(24) };
  const ESPERA = { offer_id: 'o1', title: 'Concierto lleno', kind: 'future_event', business_id: BIZ2, business_name: 'Sala Luna',
    event_at: enHoras(26), event_end_at: null, redeem_start_at: null, redeem_end_at: null, state: 'notified', notified_until: enHoras(1), party: 2 };
  const GRUPO = { id: 'g1', kind: 'dinner', event_date: diaMadrid(3), people: 8, status: 'accepted', note: null,
    targets: [{ id: 't1', status: 'accepted', business: { id: BIZ, name: 'Bar Grupo' } }] };
  const rpcPlanes = {
    my_saved_offers: [], my_redemptions: [], my_followed_series: [], my_queue_turns: [], my_orders: [],
    my_preorders: [ENCARGO, { ...ENCARGO, id: 'e2', status: 'picked_up', item_name: 'Ya recogido' }],
    my_waitlists: [ESPERA],
    my_group_requests: [GRUPO, { ...GRUPO, id: 'g2', status: 'open' }],
  };
  {
    const { ctx, p, errores } = await contexto(nav, { rpc: rpcPlanes });
    await p.goto(`${BASE}/cuenta/planes`, { waitUntil: 'networkidle' });
    await p.waitForSelector('[data-plan-encargo]');
    const txt = (await p.locator('main, body').first().innerText()).replace(/\s+/g, ' ');
    ok(/Tus encargos/.test(txt) && /2 × Tarta de queso/.test(txt), 'A23: «Tus encargos» con el encargo vivo');
    ok(await p.locator('[data-plan-encargo="e2"]').count() === 0, 'A23: sin el encargo ya recogido');
    ok(/Listas de espera/.test(txt) && /Concierto lleno/.test(txt) && /te la guardamos hasta las/.test(txt), `A23: la lista de espera con la plaza guardada (${txt.slice(0, 300)})`);
    ok(/Tus grupos/.test(txt) && await p.locator('[data-plan-grupo="g1"]').count() === 1 && await p.locator('[data-plan-grupo="g2"]').count() === 0, 'A23: el grupo aceptado (no el abierto)');
    ok(!/Aún no tienes planes/.test(txt), 'A23: no sale «Aún no tienes planes»');
    // El calendario: el día del encargo con su punto y su fila.
    await p.goto(`${BASE}/cuenta/planes?vista=calendario&dia=${diaMadrid(2)}`, { waitUntil: 'networkidle' });
    await p.waitForSelector('.pl-rejilla');
    const sel = p.locator('.pl-dia.sel');
    ok(await sel.locator('.pe').count() === 1, 'A23: el día del encargo tiene su punto');
    ok(await p.locator('[data-plan-encargo="e1"]').count() === 1, 'A23: y su fila en el día');
    await p.goto(`${BASE}/cuenta/planes?vista=calendario&dia=${diaMadrid(3)}`, { waitUntil: 'networkidle' });
    await p.waitForSelector('.pl-rejilla');
    ok(await p.locator('[data-plan-grupo="g1"]').count() === 1, 'A23: el grupo, en su día');
    ok(!errores.length, `A23 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  {
    // Sin la migración (my_waitlists no existe): Planes sale igual.
    const { ctx, p, errores } = await contexto(nav, { rpc: { ...rpcPlanes, my_waitlists: undefined } });
    await ctx.route(`${SUPA}/rest/v1/rpc/my_waitlists`, (r) => r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST202', message: 'no existe' }) }));
    await p.goto(`${BASE}/cuenta/planes`, { waitUntil: 'networkidle' });
    await p.waitForSelector('[data-plan-encargo]');
    ok(await p.locator('[data-plan-espera]').count() === 0, 'A23: sin my_waitlists en la base, sin listas de espera y sin fallar');
    ok(!errores.length, `A23 (sin migración) sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // ── A91: «Edad» sin sesión ──────────────────────────────────────────────
  {
    const ctx = await nav.newContext({ locale: 'es-ES', timezoneId: 'Europe/Madrid' });
    await realtimeMudo(ctx);
    await ctx.route(`${SUPA}/**`, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    const host = new URL(BASE).hostname;
    await ctx.addCookies([{ name: 'klendar_18', value: '0', domain: host, path: '/' }]);
    const p = await ctx.newPage();
    const errores = [];
    p.on('pageerror', (e) => errores.push(e.message));
    await p.goto(`${BASE}/cuenta/idioma`, { waitUntil: 'networkidle' });
    await p.waitForSelector('#edadSinSesion');
    ok(await p.getAttribute('[data-edad-v="0"]', 'aria-pressed') === 'true', 'A91: dice «Soy menor» (lo contestado)');
    await p.click('[data-edad-v="1"]');
    await p.waitForFunction(() => document.querySelector('[data-edad-v="1"]')?.getAttribute('aria-pressed') === 'true');
    const galleta = (await ctx.cookies()).find((c) => c.name === 'klendar_18');
    ok(galleta?.value === '1', `A91: «Tengo 18 años o más» lo cambia (${galleta?.value})`);
    await ctx.clearCookies();
    await p.goto(`${BASE}/cuenta/idioma`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(300);
    ok(await p.locator('#edadSinSesion').count() === 0, 'A91: sin haber contestado, no sale');
    ok(!errores.length, `A91 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // ── A95: la tele sin red ────────────────────────────────────────────────
  const FEED = (guardado) => ({
    ok: true, now: new Date(guardado).toISOString(), guardado, crowd: 'full',
    business: { id: BIZ, name: 'Bar Tele', time_zone: 'Europe/Madrid', visible: false },
    offers: [{ id: 'o9', title: 'Noche de jazz', kind: 'future_event', event_at: enHoras(3), ends_at: enHoras(5), seats_left: 3, images: [], style: {}, time_zone: 'Europe/Madrid' }],
  });
  for (const [caso, hace, red, viejo] of [
    ['sin red desde hace 20 min', 20, false, true],
    ['sin red desde hace 2 min', 2, false, false],
  ]) {
    const ctx = await nav.newContext({ viewport: { width: 1280, height: 720 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
    const guardado = Date.now() - hace * 60e3;
    await ctx.addInitScript(([f]) => {
      try { localStorage.setItem('klendar.tv.llave', 'llave-prueba'); localStorage.setItem('klendar.tv.ultimo', f); } catch { /* */ }
    }, [JSON.stringify(FEED(guardado))]);
    await ctx.route(`${SUPA}/**`, (r) => (red ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(FEED(Date.now())) }) : r.abort()));
    const p = await ctx.newPage();
    const errores = [];
    p.on('pageerror', (e) => errores.push(e.message));
    await p.goto(`${BASE}/tv`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.KlendarTele && window.KlendarTele.estado().offline, null, { timeout: 20000 });
    const e = await p.evaluate(() => window.KlendarTele.estado());
    ok(e.sinDatos === viejo, `A95 ${caso}: ${viejo ? 'sin «¿Hay sitio?» ni plazas' : 'con «¿Hay sitio?» y plazas'} (${JSON.stringify(e)})`);
    ok(await p.locator('#sitio').isVisible() === !viejo, `A95 ${caso}: «¿Hay sitio?» ${viejo ? 'oculto' : 'a la vista'}`);
    const chip = p.locator('.chip.plazas').first();
    if (await chip.count()) ok(await chip.isVisible() === !viejo, `A95 ${caso}: las plazas ${viejo ? 'ocultas' : 'a la vista'}`);
    ok(!errores.length, `A95 ${caso} sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // ── A97: «Acaba en menos de una hora» al compartir ──────────────────────
  {
    const src = lee('assets/historia.js');
    const ini = src.indexOf('function acabaPronto(');
    ok(ini > 0, 'A97: acabaPronto en assets/historia.js');
    const fin = src.indexOf('\n  }\n', ini) + 4;
    const acabaPronto = new Function(`${src.slice(ini, fin)}; return acabaPronto;`)();
    const ahora = Date.parse('2026-12-09T20:00:00Z');
    ok(acabaPronto('2026-12-09T20:10:00Z', ahora) === true, 'A97: acaba en 10 min → aviso');
    ok(acabaPronto('2026-12-09T21:30:00Z', ahora) === false, 'A97: en hora y media → nada');
    ok(acabaPronto('2026-12-09T19:00:00Z', ahora) === false && acabaPronto(null, ahora) === false, 'A97: ya acabada o sin fin → nada');
    const lib = lee('functions/_lib/historia.js');
    ok(/ends: flash \? o\.redeem_end_at/.test(lib) && /id="historia-pronto"[^>]*hidden/.test(lib), 'A97: la página lleva el fin y el aviso escondido');
    ok(/soon: 'Acaba en menos de una hora/.test(lib) && /soon: 'It ends in less than an hour/.test(lib), 'A97: el texto en español e inglés');
  }
} finally {
  await nav.close();
  await web?.cierra();
}
console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
