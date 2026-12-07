// Revisión de casos del 3-12, grupo 5 (segunda mitad), en el navegador, como
// la app (RUNBOOK de la app, «Grupo 5, segunda mitad»):
//
//   C121 Entrar con un correo sin confirmar: «Confirma tu correo» con el
//        código de 6 cifras y «Enviar otro código» ya a mano (antes solo el
//        aviso); confirmar abre la sesión y lleva a «Tu cuenta».
//
// Con la web en local (serve_dev con la base simulada, _web_con_datos.mjs) y
// la autenticación de mentira: no toca dev ni prod.
//
//   PW=<ruta a playwright> node tools/arreglos1_navega_check.mjs
import { playwright, REF, SUPA } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';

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
} finally {
  await nav.close();
  await web.cierra();
}

console.log(fallos ? `\n${fallos} fallos` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
