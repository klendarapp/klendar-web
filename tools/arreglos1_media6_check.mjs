// Revisión de casos del 3-12, prioridad Media, tanda 6 (RUNBOOK de la app,
// «Tanda 6»), en el panel con un Supabase de mentira (no toca dev ni prod):
//
//   A78  «Cada semana» de varios días: hasta 7 días, «Cada vez, de viernes …
//        a domingo …» y los días que se pisan;
//   A79  las «Otras fechas» que faltan se guardan para la próxima vez y una
//        fecha pasada no entra;
//   A82  un día con otro horario: «Editar», hasta tres tramos y, si se pisan,
//        lo dice sin guardar;
//   A83  el calendario: lo de varios días en todos sus días y las próximas de
//        «Cada semana» con su punto hueco;
//   A84  si falla responder una reseña, el cuadro sigue con lo escrito.
//
//   PW=<ruta a playwright> node tools/arreglos1_media6_check.mjs
//   PW=<ruta a playwright> node tools/arreglos1_media5_check.mjs
import { playwright, REF, SUPA, realtimeMudo, servidorSeguro } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';

let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLA:', m); } else console.log('ok:', m); };

const { chromium } = playwright();
const web = process.env.BASE ? null : await webConDatos({ puerto: Number(process.env.PORT || 8858) });
const BASE = process.env.BASE || web.BASE;
await servidorSeguro(BASE);
const U = '0e7717e0-0000-4000-8000-00000000a6a0';
const BIZ = 'b1000000-0000-4000-8000-00000000a6a0';
const BIZ2 = 'b1000000-0000-4000-8000-00000000a6a1';
const CATS = [
  { id: 'c0000000-0000-4000-8000-000000000001', slug: 'music', names: { es: 'Música', en: 'Music' }, position: 1 },
  { id: 'c0000000-0000-4000-8000-000000000002', slug: 'bar', names: { es: 'Bares', en: 'Bars' }, position: 2 },
];
// Un JPEG de 1×1 de verdad: el navegador lo abre y lo reduce.
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const FOTO = { name: 'cartel.jpg', mimeType: 'image/jpeg', buffer: JPG };

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
  sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal2',
  amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
})}.firma`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'media6.prueba@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const sesion = () => JSON.stringify({ access_token: jwt(), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER });

// Fechas en Madrid: hoy y dentro de n días.
const diaMadrid = (n = 0) => {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const d = new Date(`${p}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const ev = (x) => ({
  injection: false, kind: 'future_event', title: '', description: '', price_cents: null, prior_price_cents: null, discount: null,
  start: null, end: null, repeat: null, category_id: null, category_name: null, doubts: [], no_code: false,
  venue_name: '', venue_address: '', image_url: null, ...x,
});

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

async function contexto(nav, { rpc = {}, foto = () => ({ ok: true, kind: 'offer', read: null, left: 8 }), negocios = [NEGOCIO()] } = {}) {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.addInitScript(([k, v]) => {
    try { localStorage.setItem(k, v); localStorage.setItem('klendar_lang', 'es'); } catch { /* */ }
  }, [`sb-${REF}-auth-token`, sesion()]);
  const estado = { llamadas: [], insertadas: [], fotos: [], rpc: {}, foto };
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
  p.setDefaultTimeout(15000);
  return { ctx, p, estado, errores };
}

// Una sola vez por página: las funciones de panel.js (globales).
const enPanel = async (p) => {
  await p.goto(`${BASE}/panel/hoy`, { waitUntil: 'networkidle' });
  await p.waitForFunction(() => typeof window.repiteSePisa === 'function' || typeof repiteSePisa === 'function');
};

const nav = await chromium.launch();
try {
  // ── A78: «Cada semana» de varios días ──────────────────────────────────
  {
    const { ctx, p, errores } = await contexto(nav);
    await enPanel(p);
    const r = await p.evaluate(() => [
      REPITE_MAX_MIN,
      repiteSePisa([5, 6, 0], 3 * 1440),
      repiteSePisa([5], 3 * 1440),
      repiteSePisa([1, 4], 48 * 60),
      repiteSePisa([1, 2], 25 * 60),
      repiteSePisa([0, 1, 2, 3, 4, 5, 6], 1440),
    ]);
    ok(r[0] === 7 * 1440, 'A78: hasta 7 días cada vez');
    ok(r[1] === true && r[2] === false, 'A78: viernes a domingo marcando los tres se pisa; solo el viernes, no');
    ok(r[3] === false && r[4] === true && r[5] === false, 'A78: lunes y jueves con 48 h, bien; lunes y martes con 25 h, se pisan; un día o menos, nunca');
    await p.goto(`${BASE}/panel/publicaciones/nuevo-evento`, { waitUntil: 'networkidle' });
    await p.waitForSelector('[name=start]');
    // Un viernes que viene, de 20:00 al domingo a las 23:00.
    let n = 1; while (new Date(`${diaMadrid(n)}T12:00:00Z`).getUTCDay() !== 5) n++;
    await p.fill('[name=start]', `${diaMadrid(n)}T20:00`);
    await p.locator('[name=start]').dispatchEvent('change');
    await p.fill('[name=end]', `${diaMadrid(n + 2)}T23:00`);
    await p.locator('[name=end]').dispatchEvent('change');
    await p.locator('#repiteSet label:has([value=semana])').click();
    await p.waitForFunction(() => /Cada vez, de/.test(document.querySelector('#repSemanaAyuda')?.innerText || ''));
    const ayuda = await p.locator('#repSemanaAyuda').innerText();
    ok(/Cada vez, de viernes.* a domingo/i.test(ayuda), `A78: «Cada vez, de viernes … a domingo …» (${ayuda})`);
    ok(!errores.length, `A78 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // ── A79: «Otras fechas» que faltan y fechas pasadas ────────────────────
  {
    const { ctx, p, errores } = await contexto(nav);
    await enPanel(p);
    const r = await p.evaluate(([fut, pas]) => {
      fechasPendientes('o1', [fut, pas]);
      const leidas = fechasPendientes('o1');
      fechasPendientes('o1', []);
      return [leidas, fechasPendientes('o1')];
    }, [`${diaMadrid(5)}T21:00`, `${diaMadrid(-2)}T21:00`]);
    ok(r[0].length === 1 && r[0][0] === `${diaMadrid(5)}T21:00`, 'A79: se guardan las que faltan y no vuelven las pasadas');
    ok(r[1].length === 0, 'A79: al crearlas todas, nada');
    await p.goto(`${BASE}/panel/publicaciones/nuevo-evento`, { waitUntil: 'networkidle' });
    await p.waitForSelector('[name=start]');
    await p.locator('#repiteSet label:has([value=fechas])').click();
    await p.fill('[name=rep_nueva]', `${diaMadrid(-1)}T21:00`);
    await p.click('#repAnadir');
    await p.waitForFunction(() => /Esa fecha ya ha pasado/.test(document.querySelector('#toasts')?.innerText || ''));
    ok(await p.locator('#repLista [data-quita-fecha]').count() === 0, 'A79: una fecha pasada no entra («Esa fecha ya ha pasado.»)');
    await p.fill('[name=rep_nueva]', `${diaMadrid(6)}T21:00`);
    await p.click('#repAnadir');
    ok(await p.locator('#repLista [data-quita-fecha]').count() === 1, 'A79: una que viene, sí');
    ok(!errores.length, `A79 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // ── A82: un día con otro horario, con varios tramos ────────────────────
  {
    const dia = diaMadrid(20);
    const guardados = [];
    const { ctx, p, errores } = await contexto(nav, { rpc: {
      business_special_days: [{ id: 'd1', day: dia, hours: [['10:00', '14:00']], holiday: null }],
      save_business_day_hours: (b) => { guardados.push(b); return { ok: true, id: 'd1' }; },
    } });
    await p.goto(`${BASE}/panel/cerrados`, { waitUntil: 'networkidle' });
    await p.waitForSelector('[data-edit-dia]');
    ok(true, 'A82: «Editar» en cada día con otro horario');
    await p.click('[data-edit-dia]');
    await p.waitForSelector('#modal[open] .ped-tramo');
    ok(await p.inputValue('#modal [name=day]') === dia, 'A82: «Editar» abre con su día');
    ok(await p.locator('#modal .ped-tramo').count() === 1, 'A82: con su tramo');
    await p.click('#modal [data-mas-tramo]');
    ok(await p.locator('#modal .ped-tramo').count() === 2, 'A82: «+ Tramo» añade otro');
    await p.locator('#modal [data-de]').nth(1).fill('13:00');
    await p.locator('#modal [data-a]').nth(1).fill('16:00');
    await p.click('#modal button[type=submit]');
    await p.waitForFunction(() => /se pisan/.test(document.querySelector('#modal .modal-err')?.innerText || ''));
    ok(await p.locator('#modal[open]').count() === 1 && guardados.length === 0, 'A82: si se pisan, lo dice y no guarda');
    await p.locator('#modal [data-de]').nth(1).fill('18:00');
    await p.locator('#modal [data-a]').nth(1).fill('22:00');
    await p.click('#modal [data-mas-tramo]');
    ok(await p.locator('#modal .ped-tramo').count() === 3 && await p.locator('#modal [data-mas-tramo]').isHidden(), 'A82: hasta tres');
    await p.locator('#modal [data-quita-tramo]').nth(2).click();
    await p.click('#modal button[type=submit]');
    await p.waitForFunction(() => !document.querySelector('#modal[open]'));
    ok(JSON.stringify(guardados[0]?.p_hours) === JSON.stringify([['10:00', '14:00'], ['18:00', '22:00']]) && guardados[0]?.p_day === dia, `A82: guarda el horario partido (${JSON.stringify(guardados[0])})`);
    ok(!errores.length, `A82 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // ── A83: el calendario: todos los días y lo que se repite ──────────────
  {
    // Un evento de tres días dentro de un mismo mes y una regla de los
    // domingos sin crear.
    // El domingo tiene que caer en ese mismo mes: a final de mes puede no quedar
    // ninguno (26-12-2026), y entonces se busca en el mes siguiente.
    const mes = (n) => diaMadrid(n).slice(0, 7);
    const domingo = (n) => n + (7 - new Date(`${diaMadrid(n)}T12:00:00Z`).getUTCDay()) % 7;
    let a = 2; while (mes(a) !== mes(a + 2) || mes(a) !== mes(domingo(a))) a++;
    const evento = { id: 'e1', kind: 'future_event', title: 'Feria de tres días', status: 'active', moderation_status: 'approved',
      event_at: `${diaMadrid(a)}T18:00:00Z`, event_end_at: `${diaMadrid(a + 2)}T20:00:00Z`, images: [], views: 0, redemptions_count: 0, panel_state: 'activa' };
    const dom = domingo(a);
    const { ctx, p, estado, errores } = await contexto(nav, { rpc: {
      my_business_offers_range: [evento],
      my_offer_rules: [{ id: 'r1', title: 'Brunch del domingo', weekdays: [0], start_time: '11:00:00', duration_min: 180, is_active: true, series_id: 's1', ends_on: null }],
      my_business_series: [{ id: 's1', name: 'Brunch del domingo', status: 'active', offer_ids: [] }],
    } });
    await p.goto(`${BASE}/panel/calendario/${diaMadrid(a + 1)}`, { waitUntil: 'networkidle' });
    await p.waitForSelector(`.cal-dia[data-dia="${diaMadrid(a + 1)}"]`);
    const con = async (d, cls) => p.locator(`.cal-dia[data-dia="${d}"] i.${cls}`).count();
    ok(await con(diaMadrid(a), 'pe') === 1 && await con(diaMadrid(a + 1), 'pe') === 1 && await con(diaMadrid(a + 2), 'pe') === 1,
      'A83: el evento de tres días, en sus tres días');
    ok(/Feria de tres días/.test(await p.locator('#calDia').innerText()), 'A83: y en la lista de su segundo día');
    const desde = estado.llamadas.find(([f]) => f === 'my_business_offers_range')?.[1]?.p_from;
    ok(desde && desde < `${diaMadrid(a).slice(0, 7)}-01`, `A83: pide también lo que empezó antes del mes (${desde})`);
    ok(await con(diaMadrid(dom), 'pr') === 1, 'A83: el domingo, el punto hueco de lo que se repite');
    ok(/se repite algo/.test(await p.locator(`.cal-dia[data-dia="${diaMadrid(dom)}"]`).getAttribute('aria-label')), 'A83: el lector lo dice');
    ok(/Se repite/.test(await p.locator('.cal-leyenda').innerText()), 'A83: y la leyenda');
    await p.click(`.cal-dia[data-dia="${diaMadrid(dom)}"]`);
    await p.waitForSelector('.cal-prevista');
    ok(/Brunch del domingo/.test(await p.locator('.cal-prevista').innerText()) && /Saldrá sola a las 11:00/.test(await p.locator('.cal-prevista').innerText()),
      'A83: en el día, «Saldrá sola a las 11:00 · cada semana»');
    ok(!errores.length, `A83 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // ── A84: si falla responder, el cuadro sigue con lo escrito ────────────
  {
    let veces = 0;
    const { ctx, p, errores } = await contexto(nav, { rpc: {
      business_reviews: [{ id: 'rv1', rating: 4, comment: 'Muy bien', display_name: 'Ana', created_at: '2026-12-01T10:00:00Z', reply: null }],
      business_review_summary: { count: 1, avg: 4, unanswered: 1 },
      reply_to_review: () => (++veces === 1 ? { ok: false, error: 'algo' } : { ok: true, status: 'published' }),
    } });
    await p.goto(`${BASE}/panel/resenas`, { waitUntil: 'networkidle' });
    await p.waitForSelector('[data-resp]');
    await p.click('[data-resp]');
    await p.waitForSelector('#modal[open] [name=reply]');
    await p.fill('#modal [name=reply]', 'Gracias por venir, Ana. Te esperamos pronto.');
    await p.click('#modal button[type=submit]');
    await p.waitForFunction(() => (document.querySelector('#modal .modal-err')?.innerText || '').trim().length > 0);
    ok(await p.locator('#modal[open]').count() === 1, 'A84: si falla, el cuadro sigue abierto');
    ok(await p.inputValue('#modal [name=reply]') === 'Gracias por venir, Ana. Te esperamos pronto.', 'A84: con lo escrito');
    ok(/No se ha podido guardar/.test(await p.locator('#modal .modal-err').innerText()), 'A84: y el error debajo');
    await p.click('#modal button[type=submit]');
    await p.waitForFunction(() => !document.querySelector('#modal[open]'));
    ok(veces === 2, 'A84: al reintentar, se manda y se cierra');
    ok(!errores.length, `A84 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
} finally {
  await nav.close();
  await web?.cierra();
}
console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
