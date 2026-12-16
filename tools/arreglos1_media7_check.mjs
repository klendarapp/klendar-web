// Revisión de casos del 3-12, prioridad Media, tanda 7 (RUNBOOK de la app,
// «Tanda 7»), en el panel y «Tu cuenta» con un Supabase de mentira (no toca
// dev ni prod):
//
//   A67  «Tus listas de RRPP» también en el menú del panel;
//   A85  eliminar la cuenta dice el equipo y las listas de RRPP que deja;
//   A86  un enlace de RRPP caducado o en pausa: QR atenuado, aviso y sin
//        «Compartir» (fuera de horario, sí);
//   A87  desde Edad 18 (Iván, 9-12-2026) ya no se mira la edad al empezar
//        el alta (todas las cuentas tienen 18): el formulario, sin más;
//   A88  el alta a medias se guarda, sigue al recargar y «Seguir con tu
//        alta» / «Descartar»;
//   A89  /panel?alta=1 con negocio abre el alta;
//   B-8  (limpieza RG, 16-12) el alta a medias de más de 30 días se borra
//        del navegador al leerla, no solo se ignora.
//
//   PW=<ruta a playwright> node tools/arreglos1_media7_check.mjs
import { playwright, REF, SUPA, realtimeMudo, servidorSeguro } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';

let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLA:', m); } else console.log('ok:', m); };

const { chromium } = playwright();
const web = process.env.BASE ? null : await webConDatos({ puerto: Number(process.env.PORT || 8859) });
const BASE = process.env.BASE || web.BASE;
await servidorSeguro(BASE);
const U = '0e7717e0-0000-4000-8000-00000000a7a0';
const BIZ = 'b1000000-0000-4000-8000-00000000a7a0';
const BIZ2 = 'b1000000-0000-4000-8000-00000000a7a1';
const CATS = [
  { id: 'c0000000-0000-4000-8000-000000000001', slug: 'music', names: { es: 'Música', en: 'Music' }, position: 1 },
  { id: 'c0000000-0000-4000-8000-000000000002', slug: 'bar', names: { es: 'Bares', en: 'Bars' }, position: 2 },
];

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
  sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal2',
  amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
})}.firma`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'media7.prueba@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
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

const confirmaVisible = (p) => p.waitForSelector('dialog.dialogo[open]');
const ENLACE = (x = {}) => ({ id: 'l1', code: 'abcd1234', state: 'ok', label: null, expires_at: null, opens: 1, schedule: null, opens_at: null, ...x });
const PROMO = 'a7000000-0000-4000-8000-00000000a7a7';
const HOGAR = (links, x = {}) => ({
  business: { id: BIZ2, name: 'Club Luna' }, status: 'active', tonight: diaMadrid(), night: diaMadrid(), nights: [],
  schedule: null, links, offers: [], list: [], ...x,
});

const nav = await chromium.launch();
try {
  // ── A67: «Tus listas de RRPP» también desde el panel ───────────────────
  {
    const { ctx, p, errores } = await contexto(nav, { rpc: { my_promoter_roles: [{ promoter_id: PROMO, business_id: BIZ2, business_name: 'Club Luna', status: 'active', tonight: 0 }] } });
    await p.goto(`${BASE}/panel/hoy`, { waitUntil: 'networkidle' });
    await p.waitForSelector('#meRrpp', { state: 'attached' });
    ok(await p.getAttribute('#meRrpp', 'href') === '/cuenta/rrpp', 'A67: «Tus listas de RRPP» en el menú del panel, a /cuenta/rrpp');
    ok(/Tus listas de RRPP/.test(await p.locator('#meRrpp').textContent()), 'A67: con su nombre');
    ok(!errores.length, `A67 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  {
    const { ctx, p, errores } = await contexto(nav, { rpc: { my_promoter_roles: [] } });
    await p.goto(`${BASE}/panel/hoy`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(400);
    ok(await p.locator('#meRrpp').count() === 0, 'A67: sin ser RRPP, nada');
    ok(!errores.length, `A67 (sin RRPP) sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // ── A85: eliminar la cuenta dice el equipo y las listas de RRPP ────────
  {
    const { ctx, p, errores } = await contexto(nav, { negocios: [NEGOCIO({ role: 'staff', name: 'Bar Sol' })], rpc: {
      my_promoter_roles: [{ promoter_id: PROMO, business_id: BIZ2, business_name: 'Club Luna', status: 'active', tonight: 0 }],
      my_account_live_items: { reservations: [], codes: [], rewards: [], stamps: [], passes: [] },
    } });
    await p.goto(`${BASE}/cuenta/ajustes`, { waitUntil: 'networkidle' });
    await p.click('#borrar');
    await confirmaVisible(p);
    const txt = await p.locator('dialog.dialogo[open]').innerText();
    ok(/Dejarás el equipo de Bar Sol\./.test(txt), `A85: «Dejarás el equipo de Bar Sol.» (${txt.replace(/\s+/g, ' ').slice(0, 200)})`);
    ok(/Dejarás de ser RRPP de Club Luna\./.test(txt), 'A85: «Dejarás de ser RRPP de Club Luna.»');
    await p.click('dialog.dialogo[open] button[value=no]');
    ok(!errores.length, `A85 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // ── A86: un enlace de RRPP que no funciona no se comparte ──────────────
  for (const [caso, links, x] of [
    ['caducado', [ENLACE({ state: 'expired' })], {}],
    ['en pausa (el RRPP)', [ENLACE()], { status: 'paused' }],
  ]) {
    const { ctx, p, errores } = await contexto(nav, { rpc: { promoter_home: HOGAR(links, x) } });
    await p.goto(`${BASE}/cuenta/rrpp/${PROMO}`, { waitUntil: 'networkidle' });
    await p.waitForSelector('#rrpp-qr');
    ok(await p.locator('#rrpp-qr.caducado').count() === 1, `A86 ${caso}: el QR atenuado`);
    ok(/no funciona ahora/.test(await p.locator('#rrpp-no-va').innerText()), `A86 ${caso}: el aviso`);
    ok(await p.locator('#rrpp-compartir, #rrpp-copiar, #rrpp-copiar-url').count() === 0, `A86 ${caso}: sin «Compartir» ni «Copiar»`);
    ok(!errores.length, `A86 ${caso} sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  {
    const { ctx, p, errores } = await contexto(nav, { rpc: { promoter_home: HOGAR([ENLACE({ state: 'closed', opens_at: new Date(Date.now() + 5 * 3600e3).toISOString() })]) } });
    await p.goto(`${BASE}/cuenta/rrpp/${PROMO}`, { waitUntil: 'networkidle' });
    await p.waitForSelector('#rrpp-qr');
    ok(await p.locator('#rrpp-compartir').count() === 1 && await p.locator('#rrpp-no-va').count() === 0, 'A86: fuera de horario, sí se comparte (abre luego)');
    ok(!errores.length, `A86 (fuera de horario) sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // ── A87 (Edad 18): el alta de un local empieza sin mirar la edad ──────
  {
    const { ctx, p, errores } = await contexto(nav, { nacimiento: null });
    await p.goto(`${BASE}/panel/alta/local`, { waitUntil: 'networkidle' });
    await p.waitForSelector('[name=name]');
    ok(await p.locator('#entEdadT').count() === 0, 'A87: sin «Hace falta tener 18 años» (Edad 18)');
    ok(!errores.length, `A87 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // ── A88: el alta a medias se guarda y se sigue; A89: el QR abre el alta ─
  {
    const { ctx, p, errores } = await contexto(nav, { nacimiento: '1990-01-01' });
    await p.goto(`${BASE}/panel/alta/local`, { waitUntil: 'networkidle' });
    await p.waitForSelector('[name=name]');
    await p.fill('[name=name]', 'Bar Borrador');
    await p.waitForTimeout(900);
    const guardado = await p.evaluate((u) => JSON.parse(localStorage.getItem(`klendar.altaBorrador.${u}`) || 'null'), U);
    ok(guardado?.datos?.name === 'Bar Borrador' && guardado?.tipo === 'local', `A88: lo escrito se guarda en el navegador (${JSON.stringify(guardado)?.slice(0, 120)})`);
    // Recargar a mitad: sigue ahí.
    await p.reload({ waitUntil: 'networkidle' });
    await p.waitForSelector('[name=name]');
    ok(await p.inputValue('[name=name]') === 'Bar Borrador', 'A88: al recargar, sigue lo escrito');
    // A «¿Qué vas a dar de alta?» en otra visita: «Seguir con tu alta».
    await p.goto(`${BASE}/panel?alta=1`, { waitUntil: 'networkidle' });
    await p.waitForSelector('#altaBorrador');
    ok(new URL(p.url()).pathname === '/panel/alta', `A89: /panel?alta=1 con negocio abre el alta (${new URL(p.url()).pathname})`);
    ok(/Bar Borrador/.test(await p.locator('#altaBorrador').innerText()), 'A88: «Tienes un alta a medias» con su nombre');
    await p.click('[data-alta-seguir]');
    await p.waitForSelector('[name=name]');
    ok(await p.inputValue('[name=name]') === 'Bar Borrador', 'A88: «Seguir con tu alta» vuelve con lo escrito');
    await p.goto(`${BASE}/panel/alta`, { waitUntil: 'networkidle' });
    await p.waitForSelector('[data-alta-descartar]').catch(() => {});
    if (await p.locator('[data-alta-descartar]').count()) await p.click('[data-alta-descartar]');
    await p.waitForTimeout(300);
    const tras = await p.evaluate((u) => JSON.parse(localStorage.getItem(`klendar.altaBorrador.${u}`) || 'null'), U);
    ok(tras === null && await p.locator('#altaBorrador').count() === 0, 'A88: «Descartar» lo borra');
    ok(!errores.length, `A88/A89 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // ── B-8 (limpieza RG, 16-12): el alta a medias caducada (30 días) se borra
  // del navegador al leerla, la suya y la de otra cuenta; la de hace 29, no.
  {
    const { ctx, p, errores } = await contexto(nav, { nacimiento: '1990-01-01' });
    const OTRA = '0e7717e0-0000-4000-8000-00000000a7b1';
    const OTRA_BIEN = '0e7717e0-0000-4000-8000-00000000a7b2';
    await ctx.addInitScript(([u, o, ob]) => {
      if (sessionStorage.getItem('__b8')) return;
      sessionStorage.setItem('__b8', '1');
      const d = (n) => Date.now() - n * 864e5;
      const b = (n, name) => JSON.stringify({ at: d(n), tipo: 'local', paso: '1', datos: { name } });
      localStorage.setItem(`klendar.altaBorrador.${u}`, b(31, 'Bar Caducado'));
      localStorage.setItem(`klendar.altaBorrador.${o}`, b(40, 'Bar De Otra'));
      localStorage.setItem(`klendar.altaBorrador.${ob}`, b(29, 'Bar Vigente'));
    }, [U, OTRA, OTRA_BIEN]);
    await p.goto(`${BASE}/panel/alta`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(500);
    const quedan = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('klendar.altaBorrador.')).sort());
    ok(await p.locator('#altaBorrador').count() === 0, 'B-8: el alta caducada no se ofrece');
    ok(JSON.stringify(quedan) === JSON.stringify([`klendar.altaBorrador.${OTRA_BIEN}`]),
      `B-8: la caducada (suya y de otra cuenta) fuera del navegador; la de hace 29 días se queda (${quedan.join(', ')})`);
    ok(!errores.length, `B-8 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
} finally {
  await nav.close();
  await web?.cierra();
}
console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
