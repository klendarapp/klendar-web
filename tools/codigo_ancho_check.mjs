// «Tu código» de «Tu cuenta» en ventanas bajas o apaisadas (Iván, 1-12;
// RUNBOOK de la app §4zzz-codigoancho), como la app: en un Chromebook
// (1280×720), una ventana de 1024×820 o una pantalla de 2560×1440, el QR y
// su código a un lado y lo demás (cuenta atrás, «Enseña este código…», «Ya
// no voy: anular la reserva») al otro, todo a la vista sin desplazar; en el
// móvil, una columna como siempre. Nada se sale de lado, tampoco con la letra
// grande (el zoom del navegador al 200 %), y lo de abajo se alcanza
// desplazando.
// Con la base simulada (no se escribe nada de verdad) y Chromium.
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/codigo_ancho_check.mjs
import { mkdirSync } from 'node:fs';
import { playwright, REF, SUPA, realtimeMudo } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';

const { chromium } = playwright();
const OUT = process.env.OUT || 'tools/out';
mkdirSync(OUT, { recursive: true });
const web = await webConDatos({ puerto: Number(process.env.PORT || 9012) });
const BASE = web.BASE;

const U = '0e7717e0-0000-4000-8000-00000000c0de';
const OFFER = 'c0de0000-0000-4000-8000-00000000c0de';
const CODE = 'a1b2c3d4e5f60718293a4b5c';
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO:', m); } else console.log('ok:', m); };

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
  sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal1',
  amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
})}.firma`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'codigo.ancho@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const sesion = JSON.stringify({ access_token: jwt(), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER });

/** El código: una oferta de 5 minutos o la reserva de un evento (3 días). */
const ticket = (evento) => ({
  ok: true, code: CODE, named: false, seats: 1,
  expires_at: new Date(Date.now() + (evento ? 3 * 864e5 : 5 * 6e4)).toISOString(),
  offer_title: '2x1 en pizza al corte', business_name: 'Forno Nata', discount: { type: '2x1' },
  offer_kind: evento ? 'future_event' : 'flash_offer',
});

async function abre(nav, vp, { evento = false } = {}) {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.addInitScript(([k, v]) => {
    try { localStorage.setItem(k, v); localStorage.setItem('klendar_lang', 'es'); } catch { /* */ }
  }, [`sb-${REF}-auth-token`, sesion]);
  const rpc = {
    my_consents: { terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true },
    my_businesses: [], start_redemption: ticket(evento), offer_tz: 'Europe/Madrid', offer_marks: null,
    offer_detail: [{ id: OFFER, title: '2x1 en pizza al corte', kind: evento ? 'future_event' : 'flash_offer', business_name: 'Forno Nata' }],
    my_redemptions: [], my_spot_gifts: [], my_birthday_gifts: [], my_loyalty_gifts: [], my_stamp_rewards: [], my_passes: [], my_queue_turns: [],
  };
  await ctx.route(`${SUPA}/**`, async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname;
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (p.startsWith('/auth/v1/user')) return json(USER);
    if (p.startsWith('/rest/v1/rpc/')) {
      const fn = p.slice('/rest/v1/rpc/'.length);
      // `start_booking` (revisión 3-12, A34): la reserva con respuestas y teléfono, que es la de `start_redemption`.
      const r = rpc[fn] ?? (fn === 'start_booking' ? rpc.start_redemption : undefined);
      return json(r === undefined ? null : r);
    }
    if (p.startsWith('/rest/v1/')) return json([]);
    return json({});
  });
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${BASE}/cuenta/codigo/${OFFER}`, { waitUntil: 'networkidle' });
  const conf = p.locator('#confirmaEnlace');
  if (await conf.count()) await conf.click();
  await p.waitForSelector('#qr svg', { timeout: 10000 });
  await p.waitForTimeout(400);
  return { ctx, p, errores };
}

/** Dónde está cada cosa de «Tu código» (en la ventana, sin desplazar). */
const cajas = (p) => p.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width }; };
  const fuera = [...document.querySelectorAll('.ticket *')]
    .filter((e) => e.getClientRects().length && !e.closest('[hidden]'))
    .filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.left < -0.5 || b.right > innerWidth + 0.5); })
    .map((e) => e.outerHTML.slice(0, 80));
  return {
    qr: r('#qr'), copiar: r('#copiar'), ayuda: r('#instrucciones'), anular: r('#anular, #ya-no'),
    ancho: innerWidth, alto: innerHeight, scrollX: document.documentElement.scrollWidth > innerWidth + 1, fuera,
  };
});

const dentro = (c, k) => c[k] && c[k].t >= 0 && c[k].b <= c.alto + 0.5 && c[k].l >= 0 && c[k].r <= c.ancho + 0.5;

const nav = await chromium.launch();
// Ventanas bajas o apaisadas: a dos lados y todo a la vista.
for (const [nombre, vp, lados] of [
  ['chromebook', { width: 1280, height: 720 }, true],
  ['1024x820', { width: 1024, height: 820 }, true],
  ['2560x1440', { width: 2560, height: 1440 }, true],
  ['movil-tumbado', { width: 844, height: 390 }, true],
  ['movil', { width: 390, height: 844 }, false],
]) {
  for (const evento of [false, true]) {
    const { ctx, p, errores } = await abre(nav, vp, { evento });
    const c = await cajas(p);
    const que = `${nombre} (${evento ? 'reserva' : 'oferta'})`;
    await p.screenshot({ path: `${OUT}/web-codigo-ancho-${nombre}-${evento ? 'reserva' : 'oferta'}.png` });
    ok(!c.scrollX && !c.fuera.length, `${que}: nada se sale de lado ${c.fuera.join(' | ')}`);
    if (lados) {
      ok(c.qr.r <= c.anular.l && c.qr.r <= c.ayuda.l, `${que}: el QR a un lado y los textos al otro`);
      ok(c.qr.w >= 200, `${que}: el QR grande (${Math.round(c.qr.w)})`);
      if (vp.height >= 600) {
        ok(['qr', 'copiar', 'ayuda', 'anular'].every((k) => dentro(c, k)), `${que}: QR, código, ayuda y «${evento ? 'Ya no voy' : 'Ya no lo quiero'}» a la vista sin desplazar`);
      }
    } else {
      ok(c.anular.t > c.qr.b, `${que}: una columna, el QR encima`);
    }
    await p.locator('#anular, #ya-no').scrollIntoViewIfNeeded();
    ok(dentro(await cajas(p), 'anular'), `${que}: «anular» se alcanza`);
    ok(!errores.length, `${que}: sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
}
// Con el zoom del navegador al 200 % (la letra grande de la web): la ventana
// mide la mitad en CSS. Nada se sale de lado y lo de abajo se alcanza.
for (const [nombre, vp] of [['chromebook-200', { width: 640, height: 360 }], ['1024x820-200', { width: 512, height: 410 }]]) {
  const { ctx, p } = await abre(nav, vp, { evento: true });
  const c = await cajas(p);
  ok(!c.scrollX && !c.fuera.length, `${nombre}: nada se sale de lado ${c.fuera.join(' | ')}`);
  await p.locator('#anular').scrollIntoViewIfNeeded();
  ok(dentro(await cajas(p), 'anular'), `${nombre}: «Ya no voy» se alcanza`);
  await p.screenshot({ path: `${OUT}/web-codigo-ancho-${nombre}.png` });
  await ctx.close();
}
await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
