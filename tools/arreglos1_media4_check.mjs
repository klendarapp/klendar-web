// Revisión de casos del 3-12, prioridad Media, tanda 4 (RUNBOOK de la app,
// «Tanda 4»), en el panel con un Supabase de mentira:
//
//   A50  «Dar en el momento»: «Para 1 persona» de serie (no «Sin tope») y se
//        manda `p_max_people` 1;
//   A51  el aforo sin red: los toques sin enviar se guardan en el navegador
//        (`klendar.aforo.pendiente`), la puerta dice cuántos faltan, salen
//        solos al volver la red aunque se haya salido de la puerta (y tras
//        recargar la pestaña), cada uno una vez (mismo `p_op`);
//   A63  «Buscar en las listas de esta noche» sin red: la última lista que
//        llegó, con su hora, buscable y sin «Validar».
//
//   PW=<ruta a playwright> node tools/arreglos1_media4_check.mjs
import { playwright, REF, SUPA, realtimeMudo, servidorSeguro } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';

let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLA:', m); } else console.log('ok:', m); };

const { chromium } = playwright();
const web = process.env.BASE ? null : await webConDatos({ puerto: Number(process.env.PORT || 8856) });
const BASE = process.env.BASE || web.BASE;
await servidorSeguro(BASE);
const U = '0e7717e0-0000-4000-8000-00000000a4a0';
const BIZ = 'b1000000-0000-4000-8000-00000000a4a0';
const KEY = '0123456789abcdef';
const SECRET = '00112233445566778899aabbccddeeff00112233';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
  sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal2',
  amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
})}.firma`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'media4.prueba@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const sesion = () => JSON.stringify({ access_token: jwt(), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER });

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
      // Sin red para esas funciones: la petición no llega.
      if (estado.sinRed.has(fn)) { estado.llamadas.push([fn, body, 'sin red']); return route.abort('failed'); }
      estado.llamadas.push([fn, body]);
      const r = estado.rpc[fn];
      if (r !== undefined) {
        const v = typeof r === 'function' ? r(body) : r;
        return json(v);
      }
      return json(null);
    }
    if (p.startsWith('/rest/v1/')) return json([]);
    return json({});
  };
}

/** El aforo de mentira: como `capacity_bump` (un `p_op` repetido no cuenta). */
function aforoFalso() {
  const k = { people: 20, ops: new Set() };
  const estado = () => ({
    enabled: true, can_edit: true, organizer: false, max: 100, almost_pct: 70, full_pct: 95, people: k.people,
    day: '2026-12-08', counter_level: 'quiet', crowd_enabled: true, open_now: true, shown_level: 'quiet', shown_source: 'counter',
    show_public: true, open_ask: null, tonight: null, alerts_waiting: 0, events_today: [], now: new Date().toISOString(),
  });
  return {
    k,
    rpc: {
      capacity_status: () => estado(),
      capacity_bump: (b) => {
        if (!k.ops.has(b.p_op)) { k.ops.add(b.p_op); k.people = Math.max(0, k.people + b.p_delta); }
        return estado();
      },
      capacity_reset: () => { k.people = 0; return estado(); },
    },
  };
}

async function contexto(nav, { rpc = {} } = {}) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.addInitScript(([k, v]) => {
    try {
      // Solo la primera vez: lo que deje la página (la bandeja, la copia) se queda al recargar.
      if (!sessionStorage.getItem('media4.puesto')) {
        localStorage.setItem(k, v); localStorage.setItem('klendar_lang', 'es'); sessionStorage.setItem('media4.puesto', '1');
      }
    } catch { /* */ }
  }, [`sb-${REF}-auth-token`, sesion()]);
  const af = aforoFalso();
  const estado = { llamadas: [], rpc: {}, sinRed: new Set(), af };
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
    business_today: { day: '2026-12-08', manager: true, validated: 0, views: 0, today: [], next: [], recent: [] },
    business_recent_validations: [],
    door_list: {
      ok: true, night: '2026-12-08', items: [
        { id: 'r1', name: 'Lucía Pérez', offer_title: 'Fiesta', status: 'pending', seats: 1, promoter_name: 'Íñigo' },
        { id: 'r2', name: 'Marta Ruiz', offer_title: 'Fiesta', status: 'pending', seats: 2, promoter_name: 'Sara' },
      ],
    },
    ...af.rpc,
  }, rpc);
  await ctx.route(`${SUPA}/**`, supabaseFalso(estado));
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  p.setDefaultTimeout(15000);
  return { ctx, p, estado, errores };
}
const llamadas = (estado, fn, nota) => estado.llamadas.filter(([f, , n]) => f === fn && n === nota).map(([, b]) => b);
const bandeja = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('klendar.aforo.pendiente') || 'null'));

const nav = await chromium.launch();
try {
  // A50 — «Para 1 persona» de serie.
  {
    const { ctx, p, estado, errores } = await contexto(nav);
    await p.goto(`${BASE}/panel/momento`, { waitUntil: 'networkidle' });
    await p.waitForSelector('#momentoForm');
    ok(!(await p.locator('.dz:has([name=max_people]) .dz-sin input').isChecked()), 'A50: «Sin tope» no va de serie');
    ok(await p.locator('#momentoForm input[name=max_people]').inputValue() === '1', 'A50: de serie, para 1 persona');
    await p.check('input[name=kind][value=gift]');
    await p.fill('input[name=gift]', 'Un chupito');
    await p.click('#momentoForm button[type=submit]');
    await p.waitForSelector('#momentoCaja svg');
    const l = llamadas(estado, 'spot_give_start');
    ok(l.length === 1 && l[0].p_max_people === 1, `A50: se manda p_max_people 1 (${JSON.stringify(l[0] || {})})`);
    ok(!errores.length, `A50 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // A51 — el aforo sin red.
  {
    const { ctx, p, estado, errores } = await contexto(nav);
    const af = estado.af;
    await p.goto(`${BASE}/panel/aforo`, { waitUntil: 'networkidle' });
    await p.waitForSelector('.afd-btn');
    estado.sinRed.add('capacity_bump');
    for (let i = 0; i < 3; i++) { await p.click('.afd-btn[data-d="1"]'); await p.waitForTimeout(180); }
    await p.waitForFunction(() => !document.querySelector('#afdRed')?.hidden);
    await p.waitForFunction(() => /3 toques sin enviar/.test(document.querySelector('#afdRed')?.textContent || ''));
    ok(true, 'A51: sin red, «Sin conexión: 3 toques sin enviar…»');
    ok(/23 \/ 100/.test((await p.locator('#afdCifra').innerText()).replace(/\s+/g, ' ')), 'A51: en pantalla cuentan ya (23)');
    const b = await bandeja(p);
    ok(b && b[BIZ] && (b[BIZ].pend + (b[BIZ].vuelo ? b[BIZ].vuelo.d : 0)) === 3, `A51: guardados en el navegador (${JSON.stringify(b)})`);
    // Se sale de la puerta y se recarga la pestaña, todavía sin red.
    await p.goto(`${BASE}/panel/hoy`, { waitUntil: 'networkidle' });
    await p.reload({ waitUntil: 'networkidle' });
    await p.waitForTimeout(500);
    ok(af.k.people === 20, 'A51: sin red no llega nada');
    // Vuelve la red: salen solos (sin abrir la puerta).
    estado.sinRed.clear();
    await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await p.waitForFunction(() => !localStorage.getItem('klendar.aforo.pendiente'), null, { timeout: 20000 });
    ok(af.k.people === 23, `A51: al volver la red, los 3 llegan una vez (${af.k.people})`);
    const ops = llamadas(estado, 'capacity_bump').map((x) => x.p_op);
    const sinRedOps = llamadas(estado, 'capacity_bump', 'sin red').map((x) => x.p_op);
    ok(ops.every((o) => /^[0-9a-f-]{36}$/.test(o)) && ops.some((o) => sinRedOps.includes(o)),
      'A51: lo que salió sin red se repite con el mismo p_op');
    ok(!errores.length, `A51 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // A51 — «Poner a 0» tira lo que no había salido.
  {
    const { ctx, p, estado, errores } = await contexto(nav);
    await p.goto(`${BASE}/panel/aforo`, { waitUntil: 'networkidle' });
    await p.waitForSelector('.afd-btn');
    estado.sinRed.add('capacity_bump');
    await p.click('.afd-btn[data-d="1"]');
    await p.waitForFunction(() => !document.querySelector('#afdRed')?.hidden);
    await p.click('#afdCero');
    await p.waitForSelector('#modal[open]');
    await p.click('#modal button[type=submit]');
    await p.waitForTimeout(400);
    ok(!(await bandeja(p)), 'A51: «Poner a 0» vacía lo guardado');
    ok(!errores.length, `A51 (a 0) sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // A63 — listas sin red.
  {
    const { ctx, p, estado, errores } = await contexto(nav);
    await p.goto(`${BASE}/panel/validar`, { waitUntil: 'networkidle' });
    await p.waitForSelector('#rrppBusca');
    ok(await p.locator('[data-rrpp-valida]').count() === 2, 'A63: con red, la lista y «Validar»');
    estado.sinRed.add('door_list');
    await p.reload({ waitUntil: 'networkidle' });
    await p.waitForSelector('#rrppBusca');
    const aviso = p.locator('#rrppCopia');
    ok(await aviso.isVisible() && /Sin conexión: es la lista de las \d{1,2}:\d{2}\. Para dejar pasar a alguien, escanea su QR\./.test(await aviso.innerText()),
      `A63: sin red, la copia con su hora («${await aviso.innerText()}»)`);
    ok(await p.locator('[data-rrpp-valida]').count() === 0, 'A63: sin «Validar»');
    await p.fill('#rrppBusca', 'inigo');
    await p.waitForTimeout(500);
    const filas = await p.locator('#rrppPuertaLista tbody tr').allInnerTexts();
    ok(filas.length === 1 && /Lucía Pérez/.test(filas[0]), `A63: se busca en la copia, sin tildes (${filas.join(' | ')})`);
    // Vuelve la red: la lista de verdad.
    estado.sinRed.clear();
    await p.fill('#rrppBusca', '');
    await p.waitForTimeout(600);
    ok(await aviso.isHidden() && await p.locator('[data-rrpp-valida]').count() === 2, 'A63: con red otra vez, sin aviso y con «Validar»');
    ok(!errores.length, `A63 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
} finally {
  await nav.close();
}
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
if (web) await web.cierra();
process.exit(fallos ? 1 : 0);
