// Revisión de casos del 3-12, grupo 5 (segunda mitad), en el navegador, como
// la app (RUNBOOK de la app, «Grupo 5, segunda mitad»):
//
//   C121 Entrar con un correo sin confirmar: «Confirma tu correo» con el
//        código de 6 cifras y «Enviar otro código» ya a mano (antes solo el
//        aviso); confirmar abre la sesión y lleva a «Tu cuenta».
//   C139 «Avísame si…» en una sola pantalla (/cuenta/alertas) con sus dos
//        formas, «Con filtros» y «Por palabras» (el interruptor y las
//        palabras); Ajustes › Notificaciones solo lleva allí.
//   A92  Los avisos van aparte de «Ofertas cerca de ti» y se dice; un aviso
//        «Donde esté» sin tu última posición sale «en pausa» con el porqué.
//   B8   La lista del día: ‹ › en su cabecera («Hoy · …») y deslizar con el
//        dedo sobre ella, en Explorar › Calendario y Planes › Calendario; con el
//        teclado, el foco vuelve a la flecha en el día nuevo.
//
// Con la web en local (serve_dev con la base simulada, _web_con_datos.mjs) y
// la autenticación de mentira: no toca dev ni prod.
//
//   PW=<ruta a playwright> node tools/arreglos1_navega_check.mjs
import { playwright, REF, SUPA } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesionCuenta } from './_cuenta_simulado.mjs';
import KZ from '../assets/zona.js';

const { chromium } = playwright();
const web = await webConDatos({ puerto: Number(process.env.PORT || 9361) });
const BASE = web.BASE;
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };

const U = '0e7717e0-0000-4000-8000-00000000c121';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal1', amr: [{ method: 'otp', timestamp: 1 }] })}.firma`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'sin.confirmar@example.com', app_metadata: { provider: 'email' }, user_metadata: { display_name: 'Ana' }, created_at: '2026-01-01T00:00:00Z' };
const TOKENS = { access_token: JWT, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER };

const nav = await chromium.launch();
try {
  // ── C121 ─────────────────────────────────────────────────────────────────
  {
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
    await ctx.addInitScript(() => { try { localStorage.setItem('klendar_lang', 'es'); } catch { /* */ } });
    const visto = { resend: [], verify: [] };
    await ctx.route(`${SUPA}/**`, async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const p = url.pathname;
      const json = (b, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
      let body = {};
      try { body = req.postDataJSON() || {}; } catch { /* sin cuerpo */ }
      if (p === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password') {
        return json({ code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' }, 400);
      }
      if (p === '/auth/v1/resend') { visto.resend.push(body); return json({}); }
      if (p === '/auth/v1/verify') { visto.verify.push(body); return json(TOKENS); }
      if (p === '/auth/v1/user') return json(USER);
      if (p.startsWith('/rest/v1/rpc/my_consents')) return json({ terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true });
      // Ya se le preguntó por sus gustos (si no, «Tu cuenta» salta a «¿Qué te gusta?»).
      if (p.startsWith('/rest/v1/rpc/my_tastes')) return json({ c: [] });
      if (p.startsWith('/rest/v1/')) return json(null);
      return route.fallback();
    });
    if (ctx.routeWebSocket) await ctx.routeWebSocket(new RegExp(`^wss://${REF}\\.supabase\\.co/realtime/`), () => { /* mudo */ });
    const pg = await ctx.newPage();
    const errores = [];
    pg.on('pageerror', (e) => errores.push(e.message));
    pg.setDefaultTimeout(15000);
    await pg.goto(`${BASE}/cuenta/entrar`);
    await pg.fill('#f input[name=email]', 'sin.confirmar@example.com');
    await pg.fill('#f input[name=password]', 'una-clave-larga');
    await pg.click('#f button[type=submit]');
    await pg.waitForSelector('#fc input[name=code]');
    ok(await pg.$eval('#view h1', (e) => e.textContent.trim()) === 'Confirma tu correo', 'C121. sin confirmar: «Confirma tu correo»');
    ok(/sin\.confirmar@example\.com/.test(await pg.$eval('#view p.muted', (e) => e.textContent)), 'C121. dice qué correo');
    ok(await pg.$eval('#otro', (b) => !b.disabled && /Enviar otro código/.test(b.textContent)), 'C121. «Enviar otro código» ya a mano (no acaba de salir ninguno)');
    await pg.click('#otro');
    await pg.waitForFunction(() => document.querySelector('#otro')?.disabled);
    ok(visto.resend.length === 1 && visto.resend[0].type === 'signup' && visto.resend[0].email === 'sin.confirmar@example.com', 'C121. pide otro correo de alta a ese correo', JSON.stringify(visto.resend));
    ok(/\d+ s/.test(await pg.$eval('#otro', (b) => b.textContent)), 'C121. y luego espera 60 s para otro');
    await pg.fill('#fc input[name=code]', '123456');
    await pg.click('#fc button[type=submit]');
    await pg.waitForFunction(() => !location.pathname.startsWith('/cuenta/entrar'));
    ok(visto.verify.length === 1 && visto.verify[0].token === '123456' && visto.verify[0].type === 'signup', 'C121. confirma con el código', JSON.stringify(visto.verify));
    ok(new URL(pg.url()).pathname === '/cuenta', 'C121. y entra en «Tu cuenta»', pg.url());
    ok(!errores.length, 'C121. sin errores en la página', errores.join(' | '));
    await ctx.close();
  }

  // ── C139 y A92 ───────────────────────────────────────────────────────────
  const alertas = async ({ savedAt, conDondeEste = true }) => {
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
    await ctx.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); localStorage.setItem('klendar_lang', 'es'); } catch { /* */ } },
      [`sb-${REF}-auth-token`, JSON.stringify(TOKENS)]);
    const llamadas = [];
    const rpc = {
      my_consents: { terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true, push_devices: 1 },
      my_businesses: [],
      my_notification_preferences: { notify_favorites: true, notify_nearby: false, nearby_radius_m: 1000, nearby_categories: null,
        quiet_hours_start: null, quiet_hours_end: null, weekly_email: false, notify_word_alerts: true },
      my_offer_alerts: conDondeEste
        ? [{ id: 'al1', label: 'Sushi', active: true, lat: null, lng: null, radius_m: 1000, category_ids: null, max_price_cents: null }]
        : [{ id: 'al2', label: 'Centro', active: true, lat: 36.72, lng: -4.42, radius_m: 1000, category_ids: null, max_price_cents: null }],
      my_nearby_location: { saved_at: savedAt },
      my_alert_words: { words: [{ word: 'sushi', created_at: '2026-10-17T10:00:00Z' }], max: 10, on: true, area: { how: 'nearby', radius_m: 1000, city: null } },
    };
    await ctx.route(`${SUPA}/**`, async (route) => {
      const req = route.request();
      const p = new URL(req.url()).pathname;
      const json = (b) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
      if (p.startsWith('/auth/v1/user')) return json(USER);
      if (p.startsWith('/auth/v1/')) return json({});
      if (p.startsWith('/rest/v1/rpc/')) {
        const fn = p.slice('/rest/v1/rpc/'.length);
        let body = {};
        try { body = req.postDataJSON() || {}; } catch { /* */ }
        llamadas.push([fn, body]);
        return json(rpc[fn] === undefined ? null : rpc[fn]);
      }
      if (p.startsWith('/rest/v1/')) return json([]);
      return json({});
    });
    if (ctx.routeWebSocket) await ctx.routeWebSocket(new RegExp(`^wss://${REF}\\.supabase\\.co/realtime/`), () => { /* mudo */ });
    const pg = await ctx.newPage();
    const errores = [];
    pg.on('pageerror', (e) => errores.push(e.message));
    pg.setDefaultTimeout(15000);
    return { ctx, pg, llamadas, errores };
  };
  {
    const { ctx, pg, llamadas, errores } = await alertas({ savedAt: null });
    await pg.goto(`${BASE}/cuenta/alertas`);
    await pg.waitForSelector('#palabras-mas .palabras');
    const h2 = await pg.$$eval('#view h2', (hs) => hs.map((h) => h.textContent.trim()));
    ok(h2.includes('Con filtros') && h2.includes('Por palabras'), 'C139. «Avísame si…» con sus dos formas', JSON.stringify(h2));
    ok(/sushi/.test(await pg.locator('#palabras-mas').innerText()) && await pg.locator('#palabras-on').isChecked(), 'C139. las palabras y su interruptor, aquí');
    ok(/te llegan aunque lo apagues/.test(await pg.locator('#view').innerText()), 'A92. dice que van aparte de «Ofertas cerca de ti»');
    ok(await pg.locator('#alertas-pausa').isVisible() && /en pausa/.test(await pg.locator('#alertas-pausa').innerText()),
      'A92. «Donde esté» sin tu posición: en pausa y por qué');
    await pg.locator('label:has(#palabras-on)').click();
    await pg.waitForFunction(() => !document.querySelector('#palabras-on')?.disabled);
    await pg.waitForTimeout(300);
    const pr = llamadas.filter(([f]) => f === 'update_notification_preferences').map(([, b]) => b).slice(-1)[0];
    ok(pr?.p?.notify_word_alerts === false && JSON.stringify(Object.keys(pr.p)) === '["notify_word_alerts"]' && await pg.locator('#palabras-mas').isHidden(),
      'C139. apagar «Por palabras» guarda solo eso', JSON.stringify(pr));
    await pg.goto(`${BASE}/cuenta/ajustes/notificaciones`);
    await pg.waitForSelector('#view a[href="/cuenta/alertas"]');
    ok(/Con filtros y por palabras/.test(await pg.locator('#view a[href="/cuenta/alertas"]').innerText())
      && await pg.locator('#palabras-on, #palabras-mas, input[name=palabras]').count() === 0,
    'C139. Notificaciones: una fila a «Avísame si…», sin las palabras repetidas');
    ok(!errores.length, 'C139. sin errores en la página', errores.join(' | '));
    await ctx.close();
  }
  for (const [caso, opc] of [['con tu posición', { savedAt: '2026-12-07T10:00:00Z' }], ['sin avisos «Donde esté»', { savedAt: null, conDondeEste: false }]]) {
    const { ctx, pg, llamadas } = await alertas(opc);
    await pg.goto(`${BASE}/cuenta/alertas`);
    await pg.waitForSelector('#palabras-on');
    ok(await pg.locator('#alertas-pausa').count() === 0, `A92. ${caso}: sin «en pausa»`);
    if (!opc.conDondeEste && opc.conDondeEste !== undefined) {
      ok(!llamadas.some(([f]) => f === 'my_nearby_location'), 'A92. sin «Donde esté» no pregunta por tu posición');
    }
    await ctx.close();
  }

  // ── B8 ───────────────────────────────────────────────────────────────────
  // «Hoy» de la web: el día de 6:00 a 6:00 (KZ.hoyNoche); de madrugada aún es ayer.
  const hoyMadrid = KZ.hoyNoche('Europe/Madrid');
  const masDia = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  for (const [sitio, ruta] of [['Explorar', '/explorar?vista=calendario'], ['Planes', '/cuenta/planes?vista=calendario']]) {
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid', hasTouch: true, isMobile: true });
    await web.conDatos(ctx);
    if (sitio === 'Planes') await conSesionCuenta(ctx);
    const pg = await ctx.newPage();
    const errores = [];
    pg.on('pageerror', (e) => errores.push(e.message));
    pg.setDefaultTimeout(20000);
    await pg.goto(`${BASE}${ruta}`, { waitUntil: 'load' });
    await pg.waitForSelector('[data-dia-cab] h2');
    const titulo = () => pg.$eval('[data-dia-cab] h2', (h) => h.textContent.trim());
    const diaUrl = () => new URL(pg.url()).searchParams.get('dia');
    ok(/^Hoy · /.test(await titulo()), `B8. ${sitio}: la cabecera del día, «Hoy · …»`, await titulo());
    const ant = pg.locator('[data-dia-cab] a[data-dia-paso="-1"]');
    const sig = pg.locator('[data-dia-cab] a[data-dia-paso="1"]');
    ok(await sig.count() === 1 && await sig.getAttribute('aria-label') === 'Día siguiente', `B8. ${sitio}: «Día siguiente» (›)`);
    // Explorar empieza hoy: sin día de antes (el hueco); Planes va un año atrás.
    ok(sitio === 'Explorar' ? await ant.count() === 0 && await pg.locator('[data-dia-cab] span.dia-nav').count() === 1 : await ant.count() === 1,
      `B8. ${sitio}: ‹ ${sitio === 'Explorar' ? 'apagado hoy (el primer día)' : 'también hoy (va un año atrás)'}`);
    // El título cambia (Explorar recarga; Planes vuelve a pintar).
    const esperaTitulo = (antes) => pg.waitForFunction((a) => {
      const t = document.querySelector('[data-dia-cab] h2')?.textContent.trim();
      return t && t !== a;
    }, antes).catch(() => {});
    const manana = String(Number(masDia(hoyMadrid, 1).slice(8)));
    let antes = await titulo();
    await sig.click();
    await pg.waitForFunction((d) => new URL(location.href).searchParams.get('dia') === d, masDia(hoyMadrid, 1));
    await esperaTitulo(antes);
    // Explorar dice «Mañana · …»; Planes, como la app, solo «Hoy».
    ok(!/^Hoy/.test(await titulo()) && (await titulo()).includes(` ${manana} `) && (sitio === 'Planes' || /^Mañana · /.test(await titulo())),
      `B8. ${sitio}: › pasa a mañana`, `${await titulo()} ${diaUrl()}`);
    // Deslizar con el dedo sobre la cabecera, a la derecha: el día de antes.
    const cdp = await ctx.newCDPSession(pg);
    // Con mes-selector.js ya cargado (va con `defer`) y en medio de la
    // pantalla (abajo está la barra de pestañas).
    await pg.waitForLoadState('load');
    await pg.waitForFunction(() => typeof window.KL_MES?.diaFoco === 'function');
    // Explorar recarga con `#dia` y va hasta la lista con un scroll suave que
    // sigue después de «load»: con el dedo puesto a medio camino, la cabecera
    // ya no estaba donde se midió (fallaba 1 de cada 2 veces con el ordenador
    // ocupado). Se espera a que no se mueva durante 15 fotogramas.
    const quieta = () => pg.waitForFunction(() => new Promise((listo) => {
      let y = null; let n = 0;
      const mira = () => {
        const t = document.querySelector('[data-dia-cab]')?.getBoundingClientRect().top;
        if (t !== undefined && t === y) n += 1; else { n = 0; y = t; }
        if (n >= 15) listo(true); else requestAnimationFrame(mira);
      };
      mira();
    }));
    await quieta();
    // Sin animación: si la cabecera queda más abajo (como con la línea de la
    // edad arriba, Edad 18), el scroll suave aún no ha llegado al medir.
    await pg.locator('[data-dia-cab]').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await quieta();
    const b = await pg.locator('[data-dia-cab] h2').boundingBox();
    const x0 = b.x + b.width / 2;
    // Un punto del título que no tape nada (la barra de pestañas va fija abajo).
    const y0 = await pg.evaluate(([x, y1, y2]) => {
      for (let y = y1 + 2; y < y2; y += 2) if (document.elementFromPoint(x, y)?.closest('[data-dia-cab]')) return y;
      return (y1 + y2) / 2;
    }, [x0, b.y, b.y + b.height]);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 1 }] });
    for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + 12 * i, y: y0 + i * 0.3, id: 1 }] });
    antes = await titulo();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await pg.waitForFunction((d) => new URL(location.href).searchParams.get('dia') === d, hoyMadrid).catch(() => {});
    await esperaTitulo(antes);
    ok(diaUrl() === hoyMadrid && /^Hoy · /.test(await titulo()), `B8. ${sitio}: deslizar a la derecha sobre la cabecera vuelve a hoy`, `${diaUrl()} ${await titulo()}`);
    // Con el teclado, el foco sigue en la flecha en el día nuevo.
    await pg.focus('[data-dia-cab] a[data-dia-paso="1"]');
    await pg.keyboard.press('Enter');
    await pg.waitForFunction((d) => new URL(location.href).searchParams.get('dia') === d, masDia(hoyMadrid, 1));
    await pg.waitForFunction(() => document.activeElement?.matches?.('[data-dia-cab] a[data-dia-paso="1"]'), null, { timeout: 5000 }).catch(() => {});
    ok(await pg.evaluate(() => document.activeElement?.matches?.('[data-dia-cab] a[data-dia-paso="1"]')), `B8. ${sitio}: con el teclado, el foco vuelve a ›`);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `B8. ${sitio}: sin desplazamiento de lado`);
    ok(!errores.length, `B8. ${sitio}: sin errores en la página`, errores.join(' | '));
    await ctx.close();
  }
} finally {
  await nav.close();
  await web.cierra();
}

console.log(fallos ? `\n${fallos} fallos` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
