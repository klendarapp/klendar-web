// Revisión de casos del 3-12, prioridad Media, tanda 3b (RUNBOOK de la app,
// «Prioridad Media, tanda 3b»), en «Tu cuenta» y lo común de las preguntas,
// con un Supabase de mentira:
//
//   A36  «Una plaza menos» en el código de una reserva de varias: pregunta,
//        llama a `drop_redemption_seat` y lo dice; contra una base sin la
//        función (PGRST202), no sale;
//   A37  «¿Cuántos sois?» al apuntarse a la lista de espera de algo que deja
//        varias plazas: `join_waitlist` con `p_party`; sin la función, como
//        antes (`toggle_waitlist`);
//   A38  «Una respuesta por persona»: la hoja de antes de reservar repite esas
//        preguntas por persona (las de «¿Para cuántos?») y lo guarda en `p`;
//        KlPreguntas: `per_person` (nunca en las de salud), `juntas` («M /
//        L») y el resumen que cuenta personas.
//
//   PW=<ruta a playwright> node tools/arreglos1_media3b_check.mjs
import { createRequire } from 'node:module';
import { playwright, REF, SUPA, realtimeMudo, servidorSeguro } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';

let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLA:', m); } else console.log('ok:', m); };

// ── KlPreguntas, sin navegador ─────────────────────────────────────────────
{
  const KP = createRequire(import.meta.url)('../assets/cuenta/reservar_preguntas.js');
  const tr = (s) => s;
  const [talla, salud] = KP.paraGuardar([
    { id: 'q1', text: '¿Talla?', type: 'choice', options: ['S', 'M', 'L'], per_person: true },
    { id: 'h1', text: '¿Alguna alergia?', type: 'text', health: true, per_person: true },
  ]);
  ok(talla.per_person === true, 'A38: `per_person` se guarda');
  ok(!('per_person' in salud), 'A38: la de salud, nunca por persona');
  ok(!KP.igual(talla, { ...talla, per_person: false }), 'A38: cambiar «por persona» es cambiar la pregunta (con respuestas, no se puede)');
  ok(KP.juntas([talla], { q1: 'M', _p: [{ q1: 'L' }, {}] }, tr).q1 === 'M / L / –', 'A38: el CSV, lo de cada uno en la misma celda');
  ok(KP.resumen({ ...talla, type: 'text' }, { answered: 3 }, 1, tr) === '3 personas han respondido',
    'A38: el resumen de una «por persona» cuenta personas');
}

const { chromium } = playwright();
const web = process.env.BASE ? null : await webConDatos({ puerto: Number(process.env.PORT || 8855) });
const BASE = process.env.BASE || web.BASE;
await servidorSeguro(BASE);
const U = '0e7717e0-0000-4000-8000-00000000a3b0';
const BIZ = 'b1000000-0000-4000-8000-00000000a3b0';
const OF = 'f1000000-0000-4000-8000-00000000a3b0';

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
  sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal1',
  amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
})}.firma`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'media3b.prueba@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const sesion = () => JSON.stringify({ access_token: jwt(), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER });
const en = (min) => new Date(Date.now() + min * 60000).toISOString();
/** Lo que contesta la base cuando no tiene la función. */
const SIN_FUNCION = (fn) => ({ __status: 404, code: 'PGRST202', message: `Could not find the function public.${fn} in the schema cache` });
const OFERTA = {
  id: OF, title: 'Cena de Navidad', business_id: BIZ, business_name: 'Sala Prueba', kind: 'future_event', status: 'active',
  reservations_enabled: true, max_seats: 4, seats_left: 10, event_at: en(60 * 24 * 5), currency: 'EUR',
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
    if (p.startsWith('/rest/v1/businesses')) return json([{ id: BIZ, time_zone: 'Europe/Madrid', logo_url: null, cover_image_url: null, gallery: [] }]);
    if (p.startsWith('/rest/v1/')) return json([]);
    return json({});
  };
}

async function contexto(nav, rpc = {}) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); localStorage.setItem('klendar_lang', 'es'); } catch { /* */ } }, [`sb-${REF}-auth-token`, sesion()]);
  const estado = { llamadas: [], rpc: {} };
  Object.assign(estado.rpc, {
    my_consents: { terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true },
    my_businesses: [],
    my_tastes: { categories: ['bares'], asked_at: '2026-01-01T00:00:00Z' },
    my_redemptions: [],
    offer_detail: OFERTA,
    offer_tz: 'Europe/Madrid',
    offer_marks: null,
    my_contact: { enabled: false },
    my_waitlist_status: { state: 'none', notices: 0 },
    start_redemption: () => ({
      ok: true, now: new Date().toISOString(), offer_kind: 'future_event', event_at: OFERTA.event_at, code: 'a3b0a3b0a3b0a3b0a3b0a3b0',
      named: false, expires_at: en(60 * 24 * 5), seats: 3, offer_title: OFERTA.title, business_name: 'Sala Prueba', currency: 'EUR',
    }),
  }, rpc);
  await ctx.route(`${SUPA}/**`, supabaseFalso(estado));
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  p.setDefaultTimeout(15000);
  return { ctx, p, estado, errores };
}
const estado0 = {
  start_redemption: () => ({
    ok: true, now: new Date().toISOString(), offer_kind: 'future_event', event_at: OFERTA.event_at, code: 'a3b0a3b0a3b0a3b0a3b0a3b0',
    named: false, expires_at: en(60 * 24 * 5), seats: 3, offer_title: OFERTA.title, business_name: 'Sala Prueba', currency: 'EUR',
  }),
};
const llamadas = (estado, fn) => estado.llamadas.filter(([f]) => f === fn).map(([, b]) => b);

const nav = await chromium.launch();
try {
  // A36 — «Una plaza menos».
  {
    const { ctx, p, estado, errores } = await contexto(nav, {
      drop_redemption_seat: (b) => (b.p_code ? { ok: true, seats: 2 } : { ok: false, error: 'not_found' }),
    });
    await p.goto(`${BASE}/cuenta/codigo/${OF}`, { waitUntil: 'networkidle' });
    await p.click('#confirmaEnlace');
    await p.waitForSelector('#anular');
    await p.waitForSelector('#una-menos', { state: 'visible' });
    ok(true, 'A36: con 3 plazas, «Una plaza menos»');
    await p.click('#una-menos');
    const dlg = p.locator('dialog.dialogo');
    await dlg.waitFor();
    ok(/La reserva se queda en 2 plazas/.test(await dlg.innerText()), 'A36: pregunta antes («se queda en 2 plazas»)');
    await dlg.locator('button[value=si]').click();
    await p.waitForFunction(() => /ahora sois 2/.test(document.body.textContent || ''));
    const l = llamadas(estado, 'drop_redemption_seat').filter((b) => b.p_code);
    ok(l.length === 1 && l[0].p_code === 'a3b0a3b0a3b0a3b0a3b0a3b0', 'A36: `drop_redemption_seat` con el código');
    ok(!errores.length, `A36 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  // A36 — una base sin la función: no sale.
  {
    const { ctx, p, errores } = await contexto(nav, { drop_redemption_seat: SIN_FUNCION('drop_redemption_seat(p_code)') });
    await p.goto(`${BASE}/cuenta/codigo/${OF}`, { waitUntil: 'networkidle' });
    await p.click('#confirmaEnlace');
    await p.waitForSelector('#anular');
    await p.waitForTimeout(300);
    ok(!(await p.locator('#una-menos').isVisible()), 'A36: sin la migración, sin «Una plaza menos»');
    ok(!errores.length, `A36 (base de antes) sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  // A37 — «¿Cuántos sois?».
  for (const vieja of [false, true]) {
    const { ctx, p, estado, errores } = await contexto(nav, {
      offer_detail: { ...OFERTA, seats_left: 0, status: 'sold_out' },
      join_waitlist: vieja ? SIN_FUNCION('join_waitlist(p_offer, p_party)') : true,
      toggle_waitlist: true,
    });
    await p.goto(`${BASE}/cuenta/espera/${OF}`, { waitUntil: 'networkidle' });
    await p.click('#confirmaEnlace');
    await p.waitForSelector('#f-cuantos');
    ok(/Te avisamos solo cuando haya sitio para todos/.test(await p.locator('main, body').first().innerText()), `A37${vieja ? ' (base de antes)' : ''}: «¿Cuántos sois?»`);
    ok(await p.locator('#f-cuantos input[name=grupo]').count() === 4, 'A37: de 1 a las plazas por código (4), aunque esté agotado');
    await p.check('#f-cuantos input[name=grupo][value="3"]');
    await p.click('#g-cuantos');
    await p.waitForFunction(() => /Estás en la lista de espera/.test(document.body.textContent || ''));
    const j = llamadas(estado, 'join_waitlist');
    const tg = llamadas(estado, 'toggle_waitlist');
    if (vieja) ok(j.length === 1 && tg.length === 1, 'A37: sin la migración, como antes (`toggle_waitlist`)');
    else ok(j.length === 1 && j[0].p_party === 3 && tg.length === 0, `A37: \`join_waitlist\` con p_party = 3 (${JSON.stringify(j[0] || {})})`);
    ok(!errores.length, `A37 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  // A38 — la hoja de antes de reservar repite la talla por persona.
  {
    const qs = [
      { id: 'q1', text: '¿Talla de camiseta?', type: 'choice', options: ['S', 'M', 'L'], required: true, health: false, per_person: true },
      { id: 'q2', text: '¿Algo más?', type: 'text', required: false, health: false, options: [] },
    ];
    const { ctx, p, estado, errores } = await contexto(nav, {
      booking_questions_for: { enabled: true, questions: qs },
      start_booking: () => ({ ...estado0.start_redemption(), seats: 3 }),
    });
    await p.goto(`${BASE}/cuenta/reservar/${OF}`, { waitUntil: 'networkidle' });
    await p.waitForSelector('#f-preguntas');
    const visibles = () => p.locator('fieldset.persona:not([hidden])').count();
    ok(await p.locator('fieldset.persona').count() === 3 && await visibles() === 0, 'A38: con «Solo yo», sin cajas de más');
    await p.check('input[name=plazas][value="3"]');
    ok(await visibles() === 2, 'A38: con 3 personas, «Persona 2» y «Persona 3»');
    ok(await p.locator('fieldset.persona[data-p="2"] [data-q="q2"]').count() === 0, 'A38: la nota no se repite');
    await p.check('fieldset.pregunta[data-q="q1"]:not(fieldset.persona *) input[value="M"]');
    await p.check('fieldset.persona[data-p="2"] input[value="L"]');
    await p.click('#g-preguntas');
    ok(/Responde a las preguntas obligatorias/.test(await p.locator('fieldset.persona[data-p="3"] .err').innerText()), 'A38: obligatoria también para la persona 3');
    await p.check('fieldset.persona[data-p="3"] input[value="S"]');
    await p.click('#g-preguntas');
    // Al pulsar «Reservar plaza», la reserva sale con todo junto (`start_booking`):
    // lo de quien reserva arriba y lo de las personas 2 y 3 en `_p`.
    await p.waitForFunction(() => !document.querySelector('#f-preguntas'));
    await p.waitForSelector('.codigo-qr');
    const sb = llamadas(estado, 'start_booking');
    const a = sb[0]?.p_answers || {};
    ok(sb.length === 1 && sb[0].p_seats === 3 && a.q1 === 'M' && JSON.stringify(a._p) === JSON.stringify([{ q1: 'L' }, { q1: 'S' }]),
      `A38: lo de cada persona va con la reserva (${JSON.stringify(sb[0] || {})})`);
    ok(!errores.length, `A38 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
} finally {
  await nav.close();
}
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
if (web) await web.cierra();
process.exit(fallos ? 1 : 0);
