// Arreglos de la revisión del 3-12, parte 1: la puerta (§4zzz-arreglos1), en
// el panel, con un Supabase de mentira (no toca dev ni manda nada):
//  1. A55. Un código de otro día: ámbar «Es para otro día», «Empieza el …»,
//     «No se ha gastado…» y «Validar igualmente», que manda `p_any_day`.
//  2. A54. «Demasiados códigos que no existen seguidos»: ámbar (no rojo) y el
//     código queda guardado para comprobarlo solo.
//  3. A58. Un wifi sin internet (la base no contesta): a los 12 s, guardado
//     como sin conexión.
//  4. A57. En Hoy, sin abrir Validar: «1 código escaneado sin conexión, por
//     comprobar»; se manda solo y, si la base dice «espera», se queda.
//  5. Sin errores en la consola.
// Chromium a 390, 820 y 1366. Capturas en OUT.
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/arreglos1_puerta_check.mjs
import { mkdirSync } from 'node:fs';
import { playwright, REF, SUPA, realtimeMudo, servidorSeguro } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';

const { chromium } = playwright();
const web = process.env.BASE ? null : await webConDatos({ puerto: Number(process.env.PORT || 8846) });
const BASE = process.env.BASE || web.BASE;
await servidorSeguro(BASE);
const OUT = process.env.OUT || 'tools/out';
mkdirSync(OUT, { recursive: true });
const U = '0e7717e0-0000-4000-8000-00000000a1a1';
const BIZ = 'b1000000-0000-4000-8000-00000000a1a1';
const CODE = 'a1a1a1a1a1a1a1a1a1a1a1a1';
const COLA = `klendar.cola.${BIZ}`;
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLA:', m); } else console.log('ok:', m); };

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
  sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal1',
  amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
})}.firma`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'puerta.prueba@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const sesion = () => JSON.stringify({ access_token: jwt(), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER });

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
      // La base que no contesta (un wifi sin internet): nunca responde.
      if (fn === 'validate_redemption' && estado.cuelga) return new Promise(() => {});
      const r = estado.rpc[fn];
      if (r !== undefined) return json(typeof r === 'function' ? r(body) : r);
      return json(null);
    }
    if (p.startsWith('/rest/v1/businesses')) return json([{ id: BIZ, time_zone: 'Europe/Madrid', logo_url: null, cover_image_url: null, gallery: [] }]);
    if (p.startsWith('/rest/v1/')) return json([]);
    return json({});
  };
}

async function contexto(nav, vp, cola = null) {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.addInitScript(([k, v, ck, cv]) => {
    try {
      localStorage.setItem(k, v); localStorage.setItem('klendar_lang', 'es');
      if (cv && !sessionStorage.getItem('cola_puesta')) { localStorage.setItem(ck, cv); sessionStorage.setItem('cola_puesta', '1'); }
    } catch { /* */ }
  }, [`sb-${REF}-auth-token`, sesion(), COLA, cola ? JSON.stringify(cola) : null]);
  const estado = { llamadas: [], rpc: {}, cuelga: false };
  const manana = new Date(Date.now() + 3 * 86400e3).toISOString();
  Object.assign(estado.rpc, {
    my_consents: { terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true },
    my_businesses: [{ id: BIZ, name: 'Sala Prueba', role: 'staff', verification_status: 'verified', is_active: true, time_zone: 'Europe/Madrid', city: 'Madrid' }],
    business_is_organizer: false,
    my_entity_application: { entity_kind: null, can_apply: true, why: null, application: null },
    my_subscription: { plan_slug: 'standard', status: 'active', billing: { blocked: false, hold: null } },
    business_tools_overview: { ok: true, can_edit: false, team: { members: 2 } },
    business_recent_validations: [],
    business_today: { today: [], next: [], recent: [], validated: 0, views: 0 },
    validate_redemption: (b) => (b.p_any_day
      ? { ok: true, status: 'validated', kind: 'offer', offer_title: 'Fiesta del sábado', offer_kind: 'future_event', business_id: BIZ, seats: 1 }
      : { ok: false, error: 'not_today', starts_at: manana, event_at: manana, kind: 'offer', offer_title: 'Fiesta del sábado', offer_kind: 'future_event', business_id: BIZ, seats: 1, status: 'pending' }),
  });
  await ctx.route(`${SUPA}/**`, supabaseFalso(estado));
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errores.push(m.text()); });
  return { ctx, p, estado, errores };
}

const texto = (p) => p.locator('body').innerText();
const cola = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), COLA);

async function prueba(nav, t, vp) {
  const foto = (n, pagina) => pagina.screenshot({ path: `${OUT}/web-arreglos1-${n}-${t}.png`, fullPage: true });
  // 1–3. Validar
  {
    const { ctx, p, estado, errores } = await contexto(nav, vp);
    await p.goto(`${BASE}/panel/validar`, { waitUntil: 'networkidle' });
    await p.fill('#code', CODE);
    await p.click('#go');
    await p.waitForSelector('#validaIgual');
    const r = await p.locator('#result').innerText();
    ok(/Es para otro día/.test(r) && /Empieza el/.test(r) && /No se ha gastado/.test(r), `${t} 1. «Es para otro día» con cuándo empieza`);
    ok(await p.locator('#result .scan-result.warn').count() === 1 && await p.locator('#result .scan-result.bad').count() === 0, `${t} 1. en ámbar, no en rojo`);
    await foto('otro-dia', p);
    await p.click('#validaIgual');
    await p.waitForFunction(() => /Validado/.test(document.querySelector('#result')?.innerText || ''));
    const ultima = estado.llamadas.filter(([fn]) => fn === 'validate_redemption').pop();
    ok(ultima && ultima[1].p_any_day === true, `${t} 1. «Validar igualmente» manda p_any_day`);

    estado.rpc.validate_redemption = { ok: false, error: 'too_many_bad' };
    await p.fill('#code', CODE);
    await p.click('#go');
    await p.waitForFunction(() => /Demasiados códigos que no existen/.test(document.querySelector('#result')?.innerText || ''));
    ok(await p.locator('#result .scan-result.warn').count() === 1, `${t} 2. «Demasiados códigos que no existen seguidos», en ámbar`);
    ok((await cola(p)).some((x) => x.code === CODE), `${t} 2. el código queda guardado`);
    await foto('espera', p);
    await p.evaluate((k) => localStorage.removeItem(k), COLA);

    estado.cuelga = true;
    const otro = 'b2b2b2b2b2b2b2b2b2b2b2b2';
    await p.fill('#code', otro);
    await p.click('#go');
    await p.waitForFunction(() => /Sin conexión: código guardado/.test(document.querySelector('#result')?.innerText || ''), null, { timeout: 20000 });
    ok((await cola(p)).some((x) => x.code === otro), `${t} 3. la base no contesta: a los 12 s, guardado`);
    ok(!errores.length, `${t} validar sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  // 4. Hoy, sin abrir Validar
  {
    const guardado = [{ code: CODE, at: new Date(Date.now() - 60000).toISOString() }];
    const { ctx, p, estado, errores } = await contexto(nav, vp, guardado);
    estado.rpc.validate_redemption = { ok: false, error: 'too_many_bad' };
    await p.goto(`${BASE}/panel`, { waitUntil: 'networkidle' });
    await p.waitForSelector('#colaSinRedCaja .cola-hoy');
    ok(/1 código escaneado sin conexión, por comprobar/.test(await texto(p)), `${t} 4. Hoy dice cuántos quedan por comprobar`);
    ok(estado.llamadas.some(([fn, b]) => fn === 'validate_redemption' && b.p_scanned_at), `${t} 4. se manda solo, con la hora del escaneo`);
    ok((await cola(p)).length === 1, `${t} 4. con «espera», se queda guardado`);
    await foto('hoy-pendientes', p);
    estado.rpc.validate_redemption = { ok: true, status: 'validated', kind: 'offer', offer_title: 'X', business_id: BIZ };
    await p.click('[data-cola-ya]');
    await p.waitForFunction(() => !document.querySelector('#colaSinRedCaja .cola-hoy'));
    ok((await cola(p)).length === 0, `${t} 4. «Comprobar ahora»: enviado y fuera de la cola`);
    ok(/Pendientes enviados: 1 validados, 0 rechazados/.test(await texto(p)), `${t} 4. y lo dice`);
    ok(!errores.length, `${t} Hoy sin errores (${errores.join(' | ')})`);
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
