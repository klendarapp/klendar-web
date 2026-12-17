// Programa de puntos en la web (assets/cuenta/puntos.js y panel/puntos.js;
// RUNBOOK §4zzz-puntos de la app), como la app:
// - «Tu cuenta»: /cuenta/puntos con el saldo en cada negocio y los premios
//   por usar; /cuenta/puntos/<negocio> con el saldo, cómo se ganan (euros
//   enteros hacia abajo), los premios y «Canjear» (con su confirmación) y los
//   movimientos; el código del premio con su QR y «Ya no lo quiero»;
//   «Tarjetas y bonos» con «Tus puntos» (antes en «Tus códigos»; A-153, C49).
//   Apagado o sin la migración: nada.
// - Panel: /panel/puntos con la forma de ganarlos, el tope del día, los
//   pendientes, los premios y las cifras; guardar llama a save_points_program;
//   apagado, nada (ni la tarjeta en Fidelizar).
// - «Últimos movimientos» (PEQ2 · A-118): «Deshacer» con su pregunta
//   (undo_points_lot) solo con `undo_until`; «Quitar puntos…» con cuántos y
//   el motivo (remove_points; un motivo corto no llama a la base y el cuadro
//   vuelve con lo escrito). Apagado o sin la migración (prod), sin la tarjeta.
// - En el código: el aviso de la app (/points/<id>) abre la pantalla; la
//   puerta dice lo que suma y lo que tiene; «Dar en el momento › Puntos».
// Con la base simulada y Chromium, en español y en inglés, a 390×844 y
// 1366×1024, sin errores ni desplazamiento de lado.
//
//   PW=<ruta a playwright> node tools/puntos_check.mjs
import { readFileSync } from 'node:fs';
import { playwright, SUPA } from './_supabase_simulado.mjs';
import { webConDatos, NEGOCIOS } from './_web_con_datos.mjs';
import { conSesionCuenta } from './_cuenta_simulado.mjs';
import { conSesion, rpcs } from './_panel_simulado.mjs';

const { chromium } = playwright();
let fallos = 0;
const ok = (c, m, extra = '') => { console.log(`${c ? 'ok' : 'MAL'}: ${m}${c || !extra ? '' : `\n    ${extra}`}`); if (!c) fallos++; };
const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// ── En el código ──────────────────────────────────────────────────────────
const cuenta = lee('assets/cuenta/cuenta.js');
const panel = lee('panel/panel.js');
ok(/\/cuenta\/puntos\/\$\{m\[1\]\}/.test(cuenta) && /points/.test(cuenta), 'el aviso de la app (/points/<id>) abre /cuenta/puntos/<id>');
ok(/puntos\.js\?v=/.test(lee('cuenta.html')) && /puntos\.js\?v=/.test(lee('panel.html')), 'cuenta.html y panel.html cargan puntos.js');
ok(/puntosPuerta\(r\)/.test(panel) && /points_prize/.test(panel), 'la puerta: lo que suma y el premio de puntos');
ok(/puntosTicketFrase\(res\)/.test(panel), 'el importe del ticket con la frase de los puntos');
ok(/spot_give_points_start/.test(lee('panel/momento.js')), '«Dar en el momento › Puntos»');
ok(/id="puntos-ficha"/.test(lee('functions/_lib/views.js')) && /function misPuntos\(sb\)/.test(lee('assets/amigos.js')), 'la ficha pública: el sitio de tus puntos, que pinta amigos.js con sesión');

const BIZ = NEGOCIOS[0].id;
const ahora = Date.now();
const iso = (d) => new Date(ahora + d * 86400e3).toISOString();
const CLAIM = 'c1a10000-0000-4000-8000-000000000001';
const PRIZE = 'p1a10000-0000-4000-8000-000000000001'.replace(/^p/, 'a');
const PROGRAMA = {
  business_id: BIZ, live: true, enabled: true, earn_mode: 'euro', earn_points: 2, expiry_months: 6, daily_cap: 500,
  signed_in: true, balance: 120, pending_points: 0, blocked_until: null, team: false, cap: null,
  prizes: [{ id: PRIZE, name: 'Café gratis', description: 'Uno al día', cost: 100 }, { id: 'a2a10000-0000-4000-8000-000000000002', name: 'Comida para dos', cost: 900 }],
  next_expiry: { points: 20, at: iso(30) }, claims: [],
  history: [{ kind: 'earn', source: 'euro', points: 24, what: '2x1 en cañas', at: iso(-1) }, { kind: 'prize', points: 100, what: 'Café gratis', at: iso(-5), status: 'validated' }],
};
const SALDOS = [{ business_id: BIZ, business_name: NEGOCIOS[0].name, business_logo: null, balance: 120, pending_claims: 0, next_expiry_points: 20, next_expiry_at: iso(30), live: true, earn_mode: 'euro', earn_points: 2 }];
const CASOS = { on: { on: true, base: true }, apagado: { on: false, base: true }, sinMigracion: { on: false, base: false } };

const web = await webConDatos({ puerto: Number(process.env.PORT || 9081) });
const nav = await chromium.launch();
const sinLado = (p) => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

for (const lang of ['es', 'en']) {
  const E = (es, en) => (lang === 'es' ? es : en);
  for (const vp of [{ width: 390, height: 844 }, { width: 1366, height: 1024 }]) {
    // ── «Tu cuenta» ──────────────────────────────────────────────────────
    for (const [caso, datos] of Object.entries(CASOS)) {
      const tag = `cuenta ${lang} ${vp.width} ${caso}`;
      const canjes = [];
      const anulados = [];
      const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
      await web.conDatos(ctx);
      const base = datos.base ? {
        my_points: () => SALDOS,
        my_points_claims: () => (canjes.length ? [{ id: CLAIM, business_id: BIZ, business_name: NEGOCIOS[0].name, prize: 'Café gratis', cost: 100, status: 'pending', code: 'PUNT0123ABCD', created_at: iso(0), expires_at: iso(30) }] : []),
        points_program_of: () => PROGRAMA,
        // Historial (17-12): todos los movimientos, con el negocio, el motivo
        // y uno de un negocio que ya no está (nombre guardado, sin id).
        my_points_movements: (a) => (a.p_business ? PROGRAMA.history : [
          ...PROGRAMA.history.map((h) => ({ ...h, business_id: BIZ, business_name: NEGOCIOS[0].name })),
          { kind: 'removed', source: 'staff', points: 5, at: iso(-40), note: 'Puntos de más', business_id: BIZ, business_name: NEGOCIOS[0].name },
          { kind: 'earn', source: 'visit', points: 10, at: iso(-400), business_id: null, business_name: 'Bar Cerrado' },
        ]),
        claim_points_prize: (a) => { canjes.push(a.p_prize); return { ok: true, id: CLAIM, code: 'PUNT0123ABCD', prize: 'Café gratis', cost: 100, expires_at: iso(30), balance: 20 }; },
        cancel_points_claim: (a) => { anulados.push(a.p_claim); return { ok: true, refunded: 100, balance: 120 }; },
        points_claim_status: () => ({ status: 'pending' }),
      } : {};
      await conSesionCuenta(ctx, base);
      await ctx.route(`${SUPA}/**`, async (route) => {
        const p = new URL(route.request().url()).pathname;
        const json = (b, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
        if (!datos.base && /\/rest\/v1\/rpc\/(my_points|my_points_claims|points_program_of)$/.test(p)) {
          return json({ code: 'PGRST202', message: 'Could not find the function' }, 404);
        }
        if (p === '/rest/v1/app_config') return json(datos.on ? [{ value: { enabled: true } }] : []);
        return route.fallback();
      });
      if (lang !== 'es') {
        await ctx.addInitScript((l) => { try { localStorage.setItem('klendar_lang', l); } catch { /* */ } }, lang);
        await ctx.route('**/rest/v1/profiles*', (route) => route.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ id: 'x', display_name: 'Lucía', locale: lang, birth_date: null, avatar_url: null }) }));
      }
      const p = await ctx.newPage();
      const errores = [];
      p.on('pageerror', (e) => errores.push(e.message));
      const abre = async (ruta) => {
        await p.goto(`${web.BASE}${ruta}`, { waitUntil: 'load' });
        await p.waitForFunction(() => document.querySelector('#view h1, #view h2')?.textContent.trim().length > 0, null, { timeout: 20000 });
        await p.waitForTimeout(250);
        return p.locator('#view').innerText();
      };
      let texto = await abre('/cuenta/puntos');
      if (caso === 'on') {
        ok(texto.includes(E('Tus puntos', 'Your points')) && texto.includes(NEGOCIOS[0].name) && texto.includes(E('120 puntos', '120 points')), `${tag}: la lista con el saldo`, texto);
        ok(texto.includes(E('Motivo: Puntos de más', 'Reason: Puntos de más')) && texto.includes(E('Bar Cerrado (ya no está en Klendar)', 'Bar Cerrado (no longer on Klendar)')), `${tag}: todos los movimientos, con motivo y negocio que ya no está`, texto);
        texto = await abre(`/cuenta/puntos/${BIZ}`);
        ok(/120/.test(texto) && texto.includes(E('2 puntos por cada euro que gastas', '2 points for every euro you spend')), `${tag}: saldo y cómo se ganan`, texto);
        ok(texto.includes(E('12,90 € cuentan como 12 €', '€12.90 counts as €12')), `${tag}: euros enteros, hacia abajo`, texto);
        ok(texto.includes(E('Te faltan 780 puntos', '780 points to go')), `${tag}: lo que falta para el premio caro`, texto);
        ok(texto.includes('2x1 en cañas'), `${tag}: los movimientos`, texto);
        await p.locator(`[data-canjear="${PRIZE}"]`).click();
        await p.locator('dialog.dialogo button[value=si]').click();
        await p.waitForSelector('#view .qr svg', { timeout: 10000 }).catch(() => {});
        ok(canjes.length === 1 && canjes[0] === PRIZE, `${tag}: canjea el premio que se pide`, JSON.stringify(canjes));
        ok((await p.locator('#view .qr svg').count()) === 1, `${tag}: el código con su QR`);
        await p.locator('#noLoQuiero').click();
        await p.locator('dialog.dialogo button[value=si]').click();
        await p.waitForTimeout(400);
        ok(anulados.length === 1 && anulados[0] === CLAIM, `${tag}: «Ya no lo quiero» devuelve los puntos`, JSON.stringify(anulados));
        // En «Tarjetas y bonos», junto a los sellos (A-153, C49), y ya no en «Tus códigos».
        texto = await abre('/cuenta/tarjetas');
        ok(texto.includes(E('Tus puntos', 'Your points')), `${tag}: «Tarjetas y bonos» con «Tus puntos»`, texto);
        texto = await abre('/cuenta/codigos');
        ok(!texto.includes(E('Tus puntos', 'Your points')), `${tag}: «Tus códigos» sin «Tus puntos»`, texto);
      } else {
        ok(texto.includes(E('Esto ya no está disponible.', 'This is no longer available.')), `${tag}: apagado, nada`, texto);
        texto = await abre('/cuenta/tarjetas');
        ok(!texto.includes(E('Tus puntos', 'Your points')), `${tag}: «Tarjetas y bonos» sin puntos`, texto);
      }
      ok(await sinLado(p), `${tag}: sin desplazamiento de lado`);
      ok(errores.length === 0, `${tag}: sin errores`, errores.join(' | '));
      await ctx.close();
    }

    // ── Panel ─────────────────────────────────────────────────────────────
    for (const caso of ['on', 'apagado', 'sinMigracion']) {
      const tag = `panel ${lang} ${vp.width} ${caso}`;
      const guardados = [];
      const llamadas = [];
      const ctx = await nav.newContext({ viewport: vp, locale: lang === 'en' ? 'en-GB' : 'es-ES', timezoneId: 'Europe/Madrid' });
      await web.conDatos(ctx);
      await conSesion(ctx, rpcs('owner'));
      await ctx.route(`${SUPA}/rest/v1/rpc/**`, async (route) => {
        const fn = new URL(route.request().url()).pathname.split('/').pop();
        const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
        let cuerpo = {};
        try { cuerpo = route.request().postDataJSON() || {}; } catch { /* */ }
        llamadas.push([fn, cuerpo]);
        if (fn === 'business_points_recent') {
          // Prod sin la migración: la función no existe (404 de PostgREST).
          if (caso === 'sinMigracion') return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function' }) });
          if (caso === 'apagado') return json({ ok: false, error: 'points_off' });
          return json({ ok: true, can_remove: true, items: [
            { kind: 'lot', id: 'l1', at: iso(0), source: 'spot_euro', points: 24, person: 'Lucía M.', user_key: 'k1', balance: 124, by: 'Ana', undo_until: new Date(ahora + 8 * 60e3).toISOString() },
            { kind: 'lot', id: 'l2', at: iso(-1), source: 'visit_qr', points: 10, person: 'Pablo R.', user_key: 'k2', balance: 10, undone: false },
            { kind: 'removed', id: 'm1', at: iso(-2), source: null, points: 5, person: 'Pablo R.', user_key: 'k2', by: 'Ana', note: 'Puntos de más' },
            { kind: 'lot', id: 'l3', at: iso(-3), source: 'spot_visit', points: 10, person: null, user_key: 'k3', balance: 0, undone: true, undone_by: 'Ana' },
          ] });
        }
        if (fn === 'undo_points_lot') return json({ ok: true, balance: 100 });
        if (fn === 'remove_points') return json({ ok: true, taken: cuerpo.p_points });
        if (fn === 'business_points') {
          return json(caso !== 'apagado' ? {
            ok: true, on: true, entity: false, blocked: false, can_edit: true,
            program: { enabled: true, earn_mode: 'visit', earn_points: 10, expiry_months: null, daily_cap: 500 },
            prizes: [{ id: PRIZE, name: 'Café gratis', description: null, cost: 100, is_active: true, claimed: 3 }],
            stats: { given: 900, pending: 1, given_month: 240, redeemed: 3, prizes_given: 3, prizes_pending: 1, expired: 0, people: 31, people_ever: 40 },
          } : { ok: true, on: false });
        }
        if (fn === 'business_points_pending') return json({ ok: true, items: [{ id: 'b0000000-0000-4000-8000-000000000001', points: 60, source: 'spot', created_at: iso(0), user_name: 'Lucía M.', what: null, today: 560 }] });
        if (fn === 'save_points_program') {
          let a = {};
          try { a = route.request().postDataJSON() || {}; } catch { /* */ }
          guardados.push(a);
          return json({ ok: true, notified: 0 });
        }
        return route.fallback();
      });
      if (lang === 'en') await ctx.addInitScript(() => { try { localStorage.setItem('klendar_lang', 'en'); } catch { /* */ } });
      const p = await ctx.newPage();
      const errores = [];
      p.on('pageerror', (e) => errores.push(e.message));
      await p.goto(`${web.BASE}/panel/puntos`, { waitUntil: 'networkidle' });
      await p.waitForSelector('#view .qv, #view .card', { timeout: 15000 });
      await p.waitForTimeout(200);
      const texto = await p.locator('#view').innerText();
      if (caso === 'on') {
        ok(texto.includes(E('Por euro gastado', 'Per euro spent')) && texto.includes(E('Por visita', 'Per visit')), `${tag}: las tres formas`, texto);
        ok(texto.includes(E('Pendientes de aprobar', 'Waiting for approval')) && texto.includes('Lucía M.'), `${tag}: lo pendiente con quién`, texto);
        ok(texto.includes('Café gratis') && texto.includes(E('Personas con puntos', 'People with points')), `${tag}: premios y cifras`, texto);
        await p.locator('#pf button[type=submit]').click();
        await p.waitForTimeout(400);
        ok(guardados.length === 1 && guardados[0].p_mode === 'visit' && guardados[0].p_points === 10 && guardados[0].p_daily_cap === 500, `${tag}: guarda lo que hay`, JSON.stringify(guardados));
        // «Últimos movimientos».
        const movs = await p.locator('#puntosMovs').innerText();
        ok(movs.includes(E('Últimos movimientos', 'Latest activity')) && movs.includes('Lucía M.') && movs.includes(E('Los dio Ana', 'Given by Ana'))
          && movs.includes(E('Motivo: Puntos de más', 'Reason: Puntos de más')) && movs.includes(E('Deshechos por Ana', 'Undone by Ana')), `${tag}: los movimientos con quién y el motivo`, movs);
        ok(await p.locator('#puntosMovs [data-deshacer]').count() === 1 && await p.locator('#puntosMovs [data-deshacer="l1"]').count() === 1, `${tag}: «Deshacer» solo con undo_until`);
        ok(await p.locator('#puntosMovs [data-quitarp]').count() === 2, `${tag}: «Quitar puntos…» solo con saldo`);
        await p.locator('#puntosMovs [data-deshacer]').click();
        await p.waitForSelector('#modal[open]');
        ok((await p.locator('#modal').innerText()).includes(E('Sí, deshacer', 'Yes, undo')), `${tag}: «Deshacer» pregunta antes`);
        await p.locator('#modal button[type=submit]').click();
        await p.waitForTimeout(500);
        ok(llamadas.some(([fn, b]) => fn === 'undo_points_lot' && b.p_lot === 'l1'), `${tag}: deshacer llama a undo_points_lot`, JSON.stringify(llamadas.map((x) => x[0])));
        await p.waitForSelector('#puntosMovs [data-quitarp="l2"]');
        await p.locator('#puntosMovs [data-quitarp="l2"]').click();
        await p.waitForSelector('#modal[open] textarea[name=motivo]');
        await p.fill('#modal input[name=n]', '3');
        await p.fill('#modal textarea[name=motivo]', 'no');
        await p.locator('#modal button[type=submit]').click();
        await p.waitForSelector('#modal[open] textarea[name=motivo]');
        ok(!llamadas.some(([fn]) => fn === 'remove_points') && await p.inputValue('#modal input[name=n]') === '3', `${tag}: motivo corto, sin llamar y con lo escrito`);
        await p.fill('#modal textarea[name=motivo]', 'Se los di de más');
        await p.locator('#modal button[type=submit]').click();
        await p.waitForTimeout(500);
        ok(llamadas.some(([fn, b]) => fn === 'remove_points' && b.p_user === 'k2' && b.p_points === 3 && b.p_reason === 'Se los di de más'), `${tag}: quitar llama a remove_points`, JSON.stringify(llamadas.filter((x) => x[0] === 'remove_points')));
      } else if (caso === 'sinMigracion') {
        // La base de prod sin la migración: lo de siempre, sin la tarjeta.
        ok(await p.locator('#puntosMovs').count() === 0 && texto.includes('Café gratis'), `${tag}: sin la migración, lo de siempre sin «Últimos movimientos»`, texto);
      } else {
        ok(texto.includes(E('El programa de puntos no está disponible.', 'The points programme is not available.')), `${tag}: apagado, nada`, texto);
      }
      ok(await sinLado(p), `${tag}: sin desplazamiento de lado`);
      ok(errores.length === 0, `${tag}: sin errores`, errores.join(' | '));
      await ctx.close();
    }
  }
}
await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
