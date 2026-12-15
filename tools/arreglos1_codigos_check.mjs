// Arreglos de la revisión del 3-12, parte 1, grupo 2: los códigos del cliente
// (§4zzz-arreglos1), en «Tu cuenta» y el panel, con un Supabase de mentira:
//  1. A28. «Tus códigos»: «Para usar» arriba (antes que los regalos) y por lo
//     que toca antes (el flash que caduca en 10 min, luego la reserva).
//  2. A28. La píldora de arriba con tres vivos: «+2» (y el lector lo dice).
//  3. B10. «Tu código» con tres vivos: «Código 2 de 3», flechas con nombre y
//     deslizar de lado al siguiente.
//  4. A59. Al cerrar sesión, lo validado sin conexión se guarda aparte a nombre
//     de quien lo escaneó; al volver a entrar esa cuenta, vuelve a la cola
//     (y Hoy lo dice).
//  5. Sin errores en la consola.
// Chromium a 390, 820 y 1366.
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/arreglos1_codigos_check.mjs
import { mkdirSync } from 'node:fs';
import { playwright, REF, SUPA, realtimeMudo, servidorSeguro } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';

const { chromium } = playwright();
const web = process.env.BASE ? null : await webConDatos({ puerto: Number(process.env.PORT || 8847) });
const BASE = process.env.BASE || web.BASE;
await servidorSeguro(BASE);
const OUT = process.env.OUT || 'tools/out';
mkdirSync(OUT, { recursive: true });
const U = '0e7717e0-0000-4000-8000-00000000c0de';
const BIZ = 'b1000000-0000-4000-8000-00000000c0de';
const OF = (n) => `f1000000-0000-4000-8000-0000000000c${n}`;
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLA:', m); } else console.log('ok:', m); };

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
  sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal1',
  amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
})}.firma`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'codigos.prueba@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const sesion = () => JSON.stringify({ access_token: jwt(), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER });
const en = (min) => new Date(Date.now() + min * 60000).toISOString();
const canje = (n, titulo, caduca, evento = null) => ({
  id: `r${n}`, offer_id: OF(n), offer_title: titulo, business_id: BIZ, business_name: 'Sala Prueba', status: 'pending',
  code: `c0de${String(n).padStart(20, '0')}`, created_at: en(-60 * 24 * 20 + n), expires_at: caduca, validated_at: null,
  seats: 1, price_cents: null, currency: 'EUR', event_at: evento,
});
// La base los manda ya en orden (A27/A28); aquí al revés, para ver que la web también ordena.
const CODIGOS = [
  canje(3, 'Concierto de la semana que viene', en(60 * 24 * 7 + 300), en(60 * 24 * 7)),
  canje(2, 'Reserva de pasado mañana', en(60 * 24 * 2 + 300), en(60 * 24 * 2)),
  canje(1, 'Flash que caduca ya', en(10)),
];

function supabaseFalso(estado) {
  return async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname;
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (p.startsWith('/auth/v1/user')) return json(USER);
    if (p.startsWith('/auth/v1/logout')) { estado.salio = true; return route.fulfill({ status: 204, body: '' }); }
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
    if (p.startsWith('/rest/v1/businesses')) return json([{ id: BIZ, time_zone: 'Europe/Madrid', logo_url: null, cover_image_url: null, gallery: [] }]);
    if (p.startsWith('/rest/v1/')) return json([]);
    return json({});
  };
}

async function contexto(nav, vp, init = {}) {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.addInitScript(([k, v, extra]) => {
    try {
      if (!sessionStorage.getItem('puesto')) {
        localStorage.setItem(k, v); localStorage.setItem('klendar_lang', 'es');
        for (const [a, b] of Object.entries(extra)) localStorage.setItem(a, b);
        sessionStorage.setItem('puesto', '1');
      }
    } catch { /* */ }
  }, [`sb-${REF}-auth-token`, sesion(), init]);
  const estado = { llamadas: [], rpc: {}, salio: false };
  Object.assign(estado.rpc, {
    my_consents: { terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true },
    my_businesses: [{ id: BIZ, name: 'Sala Prueba', role: 'staff', verification_status: 'verified', is_active: true, time_zone: 'Europe/Madrid', city: 'Madrid' }],
    business_is_organizer: false,
    my_entity_application: { entity_kind: null, can_apply: true, why: null, application: null },
    my_subscription: { plan_slug: 'standard', status: 'active', billing: { blocked: false, hold: null } },
    business_tools_overview: { ok: true, can_edit: false, team: { members: 2 } },
    business_recent_validations: [],
    business_today: { today: [], next: [], recent: [], validated: 0, views: 0 },
    my_redemptions: CODIGOS,
    my_birthday_gifts: [{ id: 'g1', code: 'b1b1b1b1b1b1b1b1b1b1b1b1', status: 'pending', gift: 'Un postre', business_name: 'Sala Prueba', expires_at: en(60 * 24 * 5), created_at: en(-60) }],
    my_loyalty_gifts: [], my_stamp_rewards: [], my_spot_gifts: [], my_queue_turns: [], my_passes: [], my_saved_offers: [],
    start_redemption: (b) => {
      const c = CODIGOS.find((x) => x.offer_id === b.p_offer_id);
      return { ...c, ok: true, now: new Date().toISOString() };
    },
    offer_tz: 'Europe/Madrid',
    my_tastes: { categories: ['bares'], asked_at: '2026-01-01T00:00:00Z' },
    validate_redemption: { ok: false, error: 'too_many_bad' },
  });
  await ctx.route(`${SUPA}/**`, supabaseFalso(estado));
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errores.push(m.text()); });
  return { ctx, p, estado, errores };
}

async function prueba(nav, t, vp) {
  const foto = (n, pagina) => pagina.screenshot({ path: `${OUT}/web-arreglos1c-${n}-${t}.png`, fullPage: true });
  {
    const { ctx, p, errores } = await contexto(nav, vp);
    // 1. «Tus códigos»
    await p.goto(`${BASE}/cuenta/codigos`, { waitUntil: 'networkidle' });
    await p.waitForSelector('.olist');
    // A-153 (C49): arriba solo lo de hoy; las reservas de otro día, en
    // «Próximos», plegado (con lo de hoy, cerrado) y con cuántos hay.
    const cerrado = await p.locator('main, body').first().innerText();
    ok(cerrado.indexOf('Flash que caduca ya') > 0 && !cerrado.includes('Reserva de pasado mañana'), `${t} 1. «Para usar», solo lo de hoy`);
    ok(await p.locator('#plegado-proximos:not([open]) .plegado-n').innerText() === '2', `${t} 1. «Próximos» plegado, con 2`);
    await p.click('#plegado-proximos > summary');
    const txt = await p.locator('main, body').first().innerText();
    const iFlash = txt.indexOf('Flash que caduca ya');
    const iPasado = txt.indexOf('Reserva de pasado mañana');
    const iConc = txt.indexOf('Concierto de la semana que viene');
    const iRegalo = txt.indexOf('Regalos y premios');
    ok(iFlash > 0 && iFlash < iPasado && iPasado < iConc, `${t} 1. «Para usar» y «Próximos» por lo que toca antes`);
    ok(iRegalo < 0 || iRegalo > iConc, `${t} 1. «Para usar» antes que los regalos`);
    await foto('codigos', p);
    // 2. La píldora
    await p.goto(`${BASE}/cuenta`, { waitUntil: 'networkidle' });
    await p.waitForSelector('.arriba-codigo');
    ok((await p.locator('.arriba-mas').innerText()).trim() === '+2', `${t} 2. «+2» en la píldora`);
    ok(/y 2 códigos más/.test(await p.locator('.arriba-codigo').getAttribute('aria-label')), `${t} 2. el lector lo dice`);
    // 3. «Tu código»
    await p.goto(`${BASE}/cuenta/codigos`, { waitUntil: 'networkidle' });
    await p.click('#plegado-proximos > summary');
    await p.click(`a[href*="${OF(2)}"]`);
    await p.waitForSelector('.codigo-nav');
    ok(/Código 2 de 3/.test(await p.locator('.codigo-nav').innerText()), `${t} 3. «Código 2 de 3»`);
    ok(await p.locator('.codigo-nav [aria-label="Código anterior"]').count() === 1
      && await p.locator('.codigo-nav [aria-label="Código siguiente"]').count() === 1, `${t} 3. flechas con nombre`);
    await foto('tu-codigo', p);
    const caja = await p.locator('.ticket').boundingBox();
    const y = caja.y + 40;
    await p.mouse.move(caja.x + caja.width - 20, y);
    await p.mouse.down();
    await p.mouse.move(caja.x + 20, y, { steps: 8 });
    await p.mouse.up();
    await p.waitForFunction((id) => location.pathname.includes(id), OF(3));
    const llega = await p.waitForFunction(() => /Código 3 de 3/.test(document.querySelector('.codigo-nav')?.innerText || ''), null, { timeout: 10000 })
      .then(() => true, () => false);
    if (!llega) console.log('DEPURA', await p.evaluate(() => [location.pathname, document.querySelector('.codigo-nav')?.innerText, document.querySelector('main')?.innerText?.slice(0, 300)]));
    ok(llega, `${t} 3. deslizar lleva al siguiente`);
    ok(!errores.length, `${t} Tu cuenta sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  {
    // 4. A59
    const cola = JSON.stringify([{ code: 'a1a1a1a1a1a1a1a1a1a1a1a1', at: new Date(Date.now() - 60000).toISOString() }]);
    const { ctx, p, errores } = await contexto(nav, vp, { [`klendar.cola.${BIZ}`]: cola, 'klendar.coladuena': U });
    await p.goto(`${BASE}/panel`, { waitUntil: 'networkidle' });
    await p.waitForSelector('#colaSinRedCaja .cola-hoy');
    p.once('dialog', (d) => d.accept());
    await p.locator('#logout').dispatchEvent('click');
    // La ventana para confirmar (el panel usa su propio <dialog>).
    const confirma = p.locator('dialog[open] button[type=submit], dialog[open] .primary').first();
    await confirma.waitFor({ timeout: 10000 });
    ok(/sin enviar/.test(await p.locator('dialog[open]').innerText()), `${t} 4. al salir avisa de lo que no se ha mandado`);
    await confirma.click();
    await p.waitForURL((u) => !u.pathname.startsWith('/panel'), { timeout: 15000 });
    const guardado = await p.evaluate((u) => localStorage.getItem(`klendar.colaguardada.${u}`), U);
    const enCola = await p.evaluate((b) => localStorage.getItem(`klendar.cola.${b}`), BIZ);
    ok(guardado && /a1a1a1a1/.test(guardado) && !enCola, `${t} 4. se guarda aparte a su nombre`);
    // Vuelve a entrar la misma cuenta.
    await p.evaluate(([k, v]) => localStorage.setItem(k, v), [`sb-${REF}-auth-token`, sesion()]);
    await p.goto(`${BASE}/panel`, { waitUntil: 'networkidle' });
    await p.waitForSelector('#colaSinRedCaja .cola-hoy');
    ok(/1 código escaneado sin conexión/.test(await p.locator('#colaSinRedCaja').innerText()), `${t} 4. al volver, otra vez en su cola`);
    ok(!errores.length, `${t} panel sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
}

const VISTAS = [['390', { width: 390, height: 844 }], ['820', { width: 820, height: 1180 }], ['1366', { width: 1366, height: 900 }]];
const b = await chromium.launch();
for (const [t, vp] of VISTAS) await prueba(b, t, vp);
await b.close();
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
if (web) await web.cierra();
process.exit(fallos ? 1 : 0);
