// Ofertas «Sin código: solo informa» (Iván, 3-12-2026; RUNBOOK de la app
// §4zzz-sincodigo). Con la base simulada (no se escribe nada de verdad) y
// Chromium, a 390×844 y 1366×1024:
//
//  1. Panel › nueva oferta: «Códigos» empieza por «Sin código: solo informa»
//     y «Con código»; con «Sin código» se van el aforo, la caducidad y los
//     canjes por persona, y la fila cerrada dice «Sin código». «Guardar
//     borrador» manda `no_code: true`, sin aforo, un canje por persona y la
//     marca en `style`.
//  2. Otra audiencia: vuelve a «Con código» con un aviso y «Sin código» queda
//     apagada con su porqué. La oferta del partido, igual.
//  3. Un evento: sin la opción, y «Sin reserva: solo informa. La gente pulsa
//     «Voy».» mientras no tenga reserva.
//  4. La ficha pública (`/o/`): «Voy» es el botón principal, «No hace falta
//     código: ve y pídela» y ni rastro de «Conseguir el código»; la de
//     siempre sigue con «Conseguir el código».
//  5. La tarjeta: «Voy» en vez de «Conseguir el código».
//
// Capturas en OUT.
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/sincodigo_check.mjs
import { mkdirSync } from 'node:fs';
import { playwright, SUPA, realtimeMudo } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesion, rpcs } from './_panel_simulado.mjs';

const { chromium } = playwright();
const OUT = process.env.OUT || 'tools/out/sincodigo';
mkdirSync(OUT, { recursive: true });
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };
const ANCHOS = [[390, 844], [1366, 1024]];

const SIN = 'ab000000-0000-4000-8000-00000005c0d1';
const CON = 'ab000000-0000-4000-8000-00000005c0d2';
const PARTIDO = 'ab000000-0000-4000-8000-00000005c0d9';
const ahora = Date.now();
const iso = (h) => new Date(ahora + h * 3600e3).toISOString();
const ficha = (id, titulo, estilo) => ({
  id, kind: 'flash_offer', title: titulo, description: 'En la barra, de 18:00 a 20:00.',
  business_id: 'b1000000-0000-4000-8000-0000000097c1', business_name: 'Bar Sonda', business_city: 'Madrid',
  business_address: 'Calle Mayor 1', lat: 40.4168, lng: -3.7038, images: [], status: 'active', time_zone: 'Europe/Madrid',
  audience: 'all', locked: false, style: estilo, waitlist_count: 0, redemptions_count: 0, max_per_user: 1,
  price_cents: 250, currency: 'EUR', redeem_start_at: iso(-1), redeem_end_at: iso(3), seats_left: null,
  reservations_enabled: estilo.no_code !== true,
});
const web = await webConDatos({
  puerto: Number(process.env.PORT || 9071),
  rpc: {
    offer_detail: (a) => (a.p_id === SIN ? [ficha(SIN, 'Happy hour hasta las 20:00', { template: 'glass', no_code: true })]
      : a.p_id === CON ? [ficha(CON, 'Caña y tapa 2,50 €', { template: 'glass' })] : []),
  },
});
const nav = await chromium.launch();
const sinLado = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

async function panel(vp, ruta) {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  await conSesion(ctx, {
    ...rpcs('owner'),
    broadcast_basic: { id: PARTIDO, title: 'Betis – Sevilla', starts_at: iso(4), ends_at: iso(6) },
  });
  const mandado = [];
  await ctx.route(`${SUPA}/rest/v1/**`, async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    const json = (b, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
    if (u.pathname === '/rest/v1/offers' && ['POST', 'PATCH'].includes(req.method())) {
      try { mandado.push(JSON.parse(req.postData() || '{}')); } catch { /* */ }
      const fila = { id: 'ab000000-0000-4000-8000-0000000000f1' };
      return json(/vnd\.pgrst\.object/.test(req.headers().accept || '') ? fila : [fila], 201);
    }
    return route.fallback();
  });
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${web.BASE}/panel/publicaciones/${ruta}`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#form', { timeout: 20000 });
  await p.waitForTimeout(200);
  return { ctx, p, mandado, errores };
}
const visible = (p, s) => p.locator(s).isVisible();
const res = async (p) => (await p.locator('#bPlazasRes').textContent()).trim();

for (const [w, h] of ANCHOS) {
  const vp = { width: w, height: h };
  // ── 1. La opción, lo que esconde, el resumen y lo que se guarda ──────────
  {
    const { ctx, p, mandado, errores } = await panel(vp, 'nueva-flash');
    await p.locator('#bPlazas > summary').click();
    ok(await visible(p, '#sinCodigoRow'), `${w}: «Sin código» arriba de «Códigos»`);
    const primero = await p.$eval('#bPlazas .b-cuerpo', (c) => c.firstElementChild?.id);
    ok(primero === 'sinCodigoRow', `${w}: es lo primero de la fila`, primero);
    ok((await p.locator('#sinCodigoAyuda').textContent()).includes('basta con venir'), `${w}: con su ayuda`);
    ok(await visible(p, '#aforoRow') && await visible(p, '#ttlRow'), `${w}: con código, el aforo y la caducidad`);
    await p.locator('[name=no_code][value=si] + span').click();
    ok(!(await visible(p, '#aforoRow')) && !(await visible(p, '#ttlRow')) && !(await visible(p, '#porPersonaRow')),
      `${w}: sin código, sin aforo, caducidad ni canjes por persona`);
    await p.screenshot({ path: `${OUT}/panel-sin-codigo-${w}.png`, fullPage: false });
    await p.locator('#bPlazas > summary').click();
    ok(await res(p) === 'Sin código', `${w}: la fila cerrada dice «Sin código»`, await res(p));
    ok(await sinLado(p), `${w}: sin desplazamiento de lado`);
    await p.fill('[name=title]', 'Happy hour hasta las 20:00');
    await p.locator('#btnBorrador').click();
    await p.waitForTimeout(2500);
    const d = mandado[0] || {};
    ok(d.no_code === true && d.max_redemptions === null && d.max_per_user === 1 && d.style?.no_code === true,
      `${w}: «Guardar borrador» manda sin código`, JSON.stringify({ no_code: d.no_code, max: d.max_redemptions, pp: d.max_per_user, style: d.style }));
    ok(!errores.length, `${w}: sin errores`, errores.join(' | '));
    await ctx.close();
  }
  // ── 2. Otra audiencia: vuelve a «Con código», con aviso ──────────────────
  {
    const { ctx, p, errores } = await panel(vp, 'nueva-flash');
    await p.locator('#bPlazas > summary').click();
    await p.locator('[name=no_code][value=si] + span').click();
    await p.locator('#bQuien > summary').click();
    await p.locator('[name=audience][value=favorites]').check({ force: true });
    await p.waitForTimeout(300);
    const aviso = await p.evaluate(() => document.body.innerText.includes('Para esa audiencia hace falta código'));
    ok(aviso, `${w}: aviso «vuelve a Con código»`);
    ok(await p.locator('[name=no_code][value=no]').isChecked(), `${w}: vuelve a «Con código»`);
    ok(await p.locator('[name=no_code][value=si]').isDisabled(), `${w}: «Sin código» apagada`);
    ok((await p.locator('#sinCodigoAyuda').textContent()).includes('Solo en ofertas para todo el mundo'), `${w}: con su porqué`);
    ok(await visible(p, '#aforoRow'), `${w}: el aforo vuelve`);
    ok(await res(p) !== 'Sin código', `${w}: el resumen ya no dice «Sin código»`, await res(p));
    await p.screenshot({ path: `${OUT}/panel-audiencia-${w}.png`, fullPage: false });
    ok(!errores.length, `${w}: sin errores (audiencia)`, errores.join(' | '));
    await ctx.close();
  }
  // ── 2b. La oferta del partido ──────────────────────────────────────────
  {
    const { ctx, p, errores } = await panel(vp, `nueva-flash?partido=${PARTIDO}`);
    await p.locator('#bPlazas > summary').click();
    ok(await p.locator('[name=no_code][value=si]').isDisabled(), `${w}: la del partido, «Sin código» apagada`);
    ok(!errores.length, `${w}: sin errores (partido)`, errores.join(' | '));
    await ctx.close();
  }
  // ── 3. Un evento ───────────────────────────────────────────────────────
  {
    const { ctx, p, errores } = await panel(vp, 'nuevo-evento');
    await p.locator('#bPlazas > summary').click();
    ok(!(await visible(p, '#sinCodigoRow')), `${w}: evento, sin la opción`);
    ok(await visible(p, '#sinReservaNota'), `${w}: evento sin reserva, «Sin reserva: solo informa»`);
    await p.locator('[name=reservations_enabled]').check({ force: true });
    ok(!(await visible(p, '#sinReservaNota')), `${w}: con reserva, la línea se va`);
    ok(!errores.length, `${w}: sin errores (evento)`, errores.join(' | '));
    await ctx.close();
  }
  // ── 4. La ficha pública ────────────────────────────────────────────────
  {
    const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
    await web.conDatos(ctx);
    const p = await ctx.newPage();
    const errores = [];
    p.on('pageerror', (e) => errores.push(e.message));
    await p.goto(`${web.BASE}/o/${SIN}`, { waitUntil: 'networkidle' });
    const voy = p.locator('aside.side #voy');
    ok(await voy.count() === 1 && /Voy/.test(await voy.textContent()), `${w}: ficha sin código, «Voy» es el botón`);
    ok(await voy.evaluate((a) => a.classList.contains('accent') && a.classList.contains('big')), `${w}: «Voy» es el principal (coral y grande)`);
    ok(await p.locator('#sin-codigo').isVisible(), `${w}: «No hace falta código: ve y pídela»`);
    ok(!(await p.evaluate(() => document.body.innerText.includes('Conseguir el código'))), `${w}: sin «Conseguir el código»`);
    ok(await sinLado(p), `${w}: ficha sin desplazamiento de lado`);
    await p.screenshot({ path: `${OUT}/ficha-sin-codigo-${w}.png`, fullPage: true });
    await p.goto(`${web.BASE}/o/${CON}`, { waitUntil: 'networkidle' });
    ok(await p.locator('[data-principal=codigo]').count() === 1, `${w}: la de siempre, «Conseguir el código»`);
    ok(await p.locator('#sin-codigo').count() === 0, `${w}: la de siempre, sin la línea`);
    ok(!errores.length, `${w}: ficha sin errores`, errores.join(' | '));
    await ctx.close();
  }
}

// ── 5. La tarjeta ─────────────────────────────────────────────────────────
{
  const { tarjeta: T } = await import('../functions/_lib/tarjeta.js');
  const base = { id: SIN, kind: 'flash_offer', title: 'Happy hour', business_name: 'Bar Sonda', images: [], redeem_start_at: iso(-1), redeem_end_at: iso(3) };
  const sin = T({ ...base, style: { no_code: true } }, 'es', { tz: 'Europe/Madrid' });
  const con = T({ ...base, style: {} }, 'es', { tz: 'Europe/Madrid' });
  ok(/tj-cta[^>]*>.*Voy/.test(sin) && !sin.includes('Conseguir el código'), 'tarjeta: sin código, «Voy»');
  ok(con.includes('Conseguir el código'), 'tarjeta: con código, como siempre');
}

await nav.close();
await web.cierra?.();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
