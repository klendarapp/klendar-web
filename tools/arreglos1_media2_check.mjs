// Revisión de casos del 3-12, prioridad Media, tanda 2 (RUNBOOK de la app,
// «Prioridad Media, tanda 2»), en «Tu cuenta» con un Supabase de mentira:
//
//   A10  «Avísame si hay algo de «karaoke»» sin ubicación ni ciudad: lo dice
//        al guardar («… aún no sabemos dónde avisarte: elige tu ciudad…»);
//        con su ciudad, «… en Teruel»;
//   A15  «Para ir» +21 y tu fecha de nacimiento no llega ese día: «Es para
//        mayores de 21» antes de sacar el código, con «Seguir igualmente»;
//   A17  «Hoy aquí» del QR de mesa: de madrugada, la fiesta que empezó a las
//        23:00 sigue (deHoyMesa);
//   A18  la reseña a medias: un enlace de la página pregunta «¿Descartar la
//        reseña?» antes de irse;
//   A30  el QR de una reserva dice cuándo es el evento encima.
//
//   PW=<ruta a playwright> node tools/arreglos1_media2_check.mjs
import { playwright, REF, SUPA, realtimeMudo, servidorSeguro } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { deHoyMesa } from '../functions/_lib/mesa.js';

let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLA:', m); } else console.log('ok:', m); };

// ── A17, sin navegador ──────────────────────────────────────────────────────
{
  const tz = 'Europe/Madrid';
  // 1:30 del 12-12 en Madrid (00:30 UTC).
  const ahora = Date.parse('2026-12-12T00:30:00Z');
  const ofertas = [
    { id: 'fiesta', kind: 'future_event', event_at: '2026-12-11T22:00:00Z' }, // 23:00 de ayer, sigue
    { id: 'manana', kind: 'future_event', event_at: '2026-12-12T20:00:00Z' }, // hoy a las 21:00
    { id: 'pasado', kind: 'future_event', event_at: '2026-12-13T20:00:00Z' }, // mañana
    { id: 'flash', kind: 'flash_offer', redeem_start_at: '2026-12-11T18:00:00Z' }, // empezada
    { id: 'luego', kind: 'flash_offer', redeem_start_at: '2026-12-14T10:00:00Z' },
  ];
  const ids = deHoyMesa(ofertas, tz, ahora).map((o) => o.id);
  ok(ids.join(',') === 'fiesta,manana,flash', `A17: de madrugada, la fiesta de ayer sigue en «Hoy aquí» (${ids.join(',')})`);
}

const { chromium } = playwright();
const web = process.env.BASE ? null : await webConDatos({ puerto: Number(process.env.PORT || 8853) });
const BASE = process.env.BASE || web.BASE;
await servidorSeguro(BASE);
const U = '0e7717e0-0000-4000-8000-00000000a102';
const BIZ = 'b1000000-0000-4000-8000-00000000a102';
const OF = 'f1000000-0000-4000-8000-0000000000a2';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
  sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal1',
  amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
})}.firma`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'media2.prueba@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const sesion = () => JSON.stringify({ access_token: jwt(), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER });
const en = (min) => new Date(Date.now() + min * 60000).toISOString();
// El evento: dentro de tres días a las 23:00 de Madrid.
const EVENTO = (() => {
  const d = new Date(Date.now() + 3 * 86400e3);
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(d);
  return new Date(`${dia}T22:00:00Z`).toISOString(); // 23:00 en invierno
})();
// 18 años recién cumplidos: no llega a 21.
const NACIO = (() => { const d = new Date(); return `${d.getFullYear() - 18}-01-01`; })();

function supabaseFalso(estado) {
  return async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname;
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (p.startsWith('/auth/v1/user')) return json(USER);
    if (p.startsWith('/auth/v1/')) return json({});
    if (p.startsWith('/functions/')) return json({ ok: true });
    if (p.startsWith('/rest/v1/rpc/')) {
      const fn = p.slice('/rest/v1/rpc/'.length);
      let body = {};
      try { body = req.postDataJSON() || {}; } catch { /* sin cuerpo */ }
      estado.llamadas.push([fn, body]);
      const r = estado.rpc[fn];
      if (r !== undefined) return json(typeof r === 'function' ? r(body) : r);
      return json(null);
    }
    if (p.startsWith('/rest/v1/profiles')) {
      const fila = { birth_date: NACIO, display_name: 'Prueba', avatar_url: null, locale: 'es' };
      return json(/object/.test(req.headers().accept || '') ? fila : [fila]);
    }
    if (p.startsWith('/rest/v1/businesses')) return json([{ id: BIZ, time_zone: 'Europe/Madrid', logo_url: null, cover_image_url: null, gallery: [] }]);
    if (p.startsWith('/rest/v1/')) return json([]);
    return json({});
  };
}

async function contexto(nav, rpc = {}) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.addInitScript(([k, v]) => {
    try {
      if (!sessionStorage.getItem('puesto')) {
        localStorage.setItem(k, v); localStorage.setItem('klendar_lang', 'es');
        sessionStorage.setItem('puesto', '1');
      }
    } catch { /* */ }
  }, [`sb-${REF}-auth-token`, sesion()]);
  const estado = { llamadas: [], rpc: {} };
  Object.assign(estado.rpc, {
    my_consents: { terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true },
    my_businesses: [], business_is_organizer: false,
    my_redemptions: [], my_birthday_gifts: [], my_loyalty_gifts: [], my_stamp_rewards: [], my_spot_gifts: [],
    my_queue_turns: [], my_passes: [], my_saved_offers: [],
    my_tastes: { categories: ['bares'], asked_at: '2026-01-01T00:00:00Z' },
    offer_tz: 'Europe/Madrid',
    offer_detail: [{ id: OF, title: 'Fiesta +21', business_id: BIZ, business_name: 'Sala Prueba', kind: 'future_event', event_at: EVENTO, adults_only: false }],
    offer_marks: { min_age: 21, card_requirements: [] },
    start_redemption: () => ({
      ok: true, now: new Date().toISOString(), offer_kind: 'future_event', event_at: EVENTO,
      code: 'a30a30a30a30a30a30a30a30', named: false, expires_at: en(60 * 24 * 3 + 420), seats: 1,
      offer_title: 'Fiesta +21', business_name: 'Sala Prueba', currency: 'EUR',
    }),
    add_alert_word: (b) => ({ ok: true, word: b.p_word, already: false }),
    my_alert_words: { on: true, max: 10, words: [{ word: 'karaoke' }], area: { how: 'none' } },
    business_profile: [{ id: BIZ, name: 'Sala Prueba' }],
    my_review: {},
    review_ai_notice: false,
    review_media_limits: null,
  }, rpc);
  await ctx.route(`${SUPA}/**`, supabaseFalso(estado));
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errores.push(m.text()); });
  return { ctx, p, estado, errores };
}

const nav = await chromium.launch();
try {
  // A15 y A30
  {
    const { ctx, p, estado, errores } = await contexto(nav);
    await p.goto(`${BASE}/cuenta/codigo/${OF}`, { waitUntil: 'networkidle' });
    await p.click('#confirmaEnlace');
    await p.waitForSelector('#avisoEdad', { timeout: 10000 });
    const txt = await p.locator('#avisoEdad').innerText();
    ok(/Es para mayores de 21/.test(txt) && /no tendrás 21 años/.test(txt), `A15: «Es para mayores de 21» antes del código (${txt.slice(0, 80)})`);
    ok(!estado.llamadas.some(([fn]) => fn === 'start_redemption'), 'A15: aún no se ha sacado el código');
    await p.click('#edadSigue');
    await p.waitForSelector('.codigo-qr .tk-cuando', { timeout: 10000 });
    const cuando = await p.locator('.tk-cuando').innerText();
    const esperado = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric' }).format(new Date(EVENTO));
    ok(/^[A-ZÁÉ]/.test(cuando) && cuando.includes(esperado) && /23:00/.test(cuando), `A30: encima del QR, cuándo es («${cuando}»)`);
    ok(!errores.length, `A15/A30 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  // A15: con 25 años, nada que avisar (a la primera, el código).
  {
    const { ctx, p, errores } = await contexto(nav, { offer_marks: { min_age: 16, card_requirements: [] } });
    await p.goto(`${BASE}/cuenta/codigo/${OF}`, { waitUntil: 'networkidle' });
    await p.click('#confirmaEnlace');
    await p.waitForSelector('.codigo-qr', { timeout: 10000 });
    ok(await p.locator('#avisoEdad').count() === 0, 'A15: si la edad llega (+16), sin aviso');
    ok(!errores.length, `A15 (+16) sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  // A10
  for (const [area, re, nombre] of [
    [{ how: 'none' }, /aún no sabemos dónde avisarte: elige tu ciudad en Tus gustos/, 'sin ubicación ni ciudad'],
    [{ how: 'city', city: 'Teruel' }, /Te avisaremos si hay algo de «karaoke» en Teruel/, 'con su ciudad'],
    [{ how: 'nearby', radius_m: 3000 }, /Te avisaremos si hay algo de «karaoke» cerca/, 'cerca'],
  ]) {
    const { ctx, p, errores } = await contexto(nav, { my_alert_words: { on: true, max: 10, words: [{ word: 'karaoke' }], area } });
    await p.goto(`${BASE}/cuenta/avisame-palabra?palabra=karaoke`, { waitUntil: 'networkidle' });
    await p.click('#confirmaEnlace');
    await p.waitForFunction((s) => new RegExp(s).test(document.querySelector('#toast')?.textContent || ''), re.source, { timeout: 10000 })
      .then(() => ok(true, `A10: ${nombre}`), async () => ok(false, `A10: ${nombre} («${await p.locator('#toast').textContent()}»)`));
    ok(!errores.length, `A10 ${nombre} sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  // A18
  {
    const { ctx, p, errores } = await contexto(nav);
    await p.goto(`${BASE}/cuenta/opinar/${BIZ}`, { waitUntil: 'networkidle' });
    await p.waitForSelector('#f');
    await p.fill('#f [name=texto]', 'Muy buen sitio, volveré');
    await p.click('.crumbs a');
    const dlg = p.locator('dialog.dialogo[open]');
    await dlg.waitFor({ timeout: 5000 }).catch(() => null);
    ok(/¿Descartar la reseña\?/.test(await dlg.innerText().catch(() => '')), 'A18: con algo escrito, «¿Descartar la reseña?»');
    await dlg.locator('button[value=no]').click();
    ok(new URL(p.url()).pathname.startsWith('/cuenta/opinar/'), 'A18: «Seguir editando» se queda');
    ok((await p.inputValue('#f [name=texto]')) === 'Muy buen sitio, volveré', 'A18: con lo escrito');
    await p.click('.crumbs a');
    await dlg.waitFor({ timeout: 5000 });
    await Promise.all([p.waitForURL((u) => !u.pathname.startsWith('/cuenta/'), { timeout: 10000 }).catch(() => null), dlg.locator('button[value=si]').click()]);
    ok(!new URL(p.url()).pathname.startsWith('/cuenta/'), `A18: «Descartar» se va (${new URL(p.url()).pathname})`);
    ok(!errores.filter((e) => !/404/.test(e)).length, `A18 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
} finally {
  await nav.close();
}
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
if (web) await web.cierra();
process.exit(fallos ? 1 : 0);
