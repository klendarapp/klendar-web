// Avisos7 · M1: una cuenta de antes del 11-12 sin fecha de nacimiento ve en
// «Un último paso» hasta cuándo tiene para ponerla (`my_consents`
// `birth_date_deadline`). Contra prod sin la migración (no llega el campo), con
// la fecha ya puesta o si no le toca (propietaria de un negocio), la pantalla
// es la de siempre. En los 8 idiomas, con el tema oscuro y el texto al 200 %,
// sin que nada se salga. Supabase se contesta aquí (no toca dev ni prod ni
// manda nada).
//
// Chromium, a 390 px.
//
//   SUPABASE_BLOQUEADO=1 PORT=8872 node tools/serve_dev.mjs &
//   BASE=http://localhost:8872 PW=<ruta a playwright> node tools/avisos7_check.mjs
import { playwright, REF, SUPA, realtimeMudo, servidorSeguro } from './_supabase_simulado.mjs';

const { chromium } = playwright();

const BASE = process.env.BASE || 'http://localhost:8872';
await servidorSeguro(BASE);

const U = '0e7717e0-0000-4000-8000-0000000a7a71';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: U, role: 'authenticated', exp: 4102444800 })}.x`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'plazo@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-10-01T00:00:00Z' };
const SESION = JSON.stringify({ access_token: jwt(), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER });
const PLAZO = '2027-01-16T05:35:00+00:00';

// Lo que debe decir en cada idioma (la fecha, larga y en su idioma).
const ESPERA = {
  es: 'Si no la pones antes del 16 de enero de 2027, borraremos tu cuenta y no se podrá recuperar.',
  en: 'If you don\'t add it before 16 January 2027, we\'ll delete your account and it can\'t be recovered.',
  ca: '16 de gener del 2027',
  gl: '16 de xaneiro de 2027',
  eu: '2027',
  fr: 'avant le 16 janvier 2027',
  de: 'bis zum 16. Januar 2027',
  it: '16 gennaio 2027',
};

let fallos = 0;
function ok(cond, nombre, extra = '') {
  if (cond) console.log(`  ok  ${nombre}`);
  else { fallos += 1; console.log(`  MAL ${nombre} ${extra}`); }
}

async function abre(nav, { lang = 'es', consents = {}, oscuro = false, escala = 1 }) {
  const ctx = await nav.newContext({
    viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid',
    colorScheme: oscuro ? 'dark' : 'light',
  });
  await ctx.addInitScript(([k, v, l, e]) => {
    try {
      localStorage.setItem(k, v);
      localStorage.setItem('klendar_lang', l);
    } catch { /* */ }
    if (e !== 1) {
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${e * 100}%`; });
    }
  }, [`sb-${REF}-auth-token`, SESION, lang, escala]);
  await ctx.route(`${BASE}/api/**`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await ctx.route(`${SUPA}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (b, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
    if (url.pathname.startsWith('/auth/v1/user')) return json(USER);
    if (url.pathname.startsWith('/auth/v1/settings')) return json({ external: { email: true, google: true } });
    if (url.pathname.startsWith('/auth/v1/')) return json({});
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      const fn = url.pathname.slice('/rest/v1/rpc/'.length);
      if (fn === 'my_consents') {
        return json({ terms_accepted_at: '2026-10-01T00:00:00Z', terms_outdated: false, has_display_name: true,
          has_birth_date: false, account_created_at: '2026-10-01T00:00:00Z', ...consents });
      }
      return json(null);
    }
    if (url.pathname.startsWith('/rest/v1/profiles')) {
      const fila = { id: U, display_name: 'Ana', avatar_url: null, birth_date: null };
      return json(req.headers().accept?.includes('vnd.pgrst.object') ? fila : [fila]);
    }
    if (url.pathname.startsWith('/rest/v1/')) return json([]);
    return json({});
  });
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  p.setDefaultTimeout(15000);
  await p.goto(`${BASE}/cuenta/ultimo-paso`, { waitUntil: 'load' });
  return { ctx, p, errores };
}

const nav = await chromium.launch();
try {
  console.log('Con plazo, en los 8 idiomas (claro, oscuro y al 200 %)');
  for (const [i, lang] of Object.keys(ESPERA).entries()) {
    const oscuro = i % 2 === 1;
    const { ctx, p, errores } = await abre(nav, { lang, consents: { birth_date_deadline: PLAZO }, oscuro, escala: 2 });
    await p.waitForSelector('[name=birth]');
    const linea = p.locator('#plazo-fecha');
    const texto = (await linea.count()) ? (await linea.textContent()).trim() : '';
    ok(texto.includes(ESPERA[lang]), `${lang}: dice el plazo con su fecha`, JSON.stringify(texto));
    ok(!texto.includes('{fecha}'), `${lang}: sin el hueco sin rellenar`);
    const sale = await linea.evaluate((n) => n.scrollWidth > n.clientWidth + 1 || n.getBoundingClientRect().right > innerWidth + 1);
    ok(!sale, `${lang}${oscuro ? ', oscuro' : ''}, al 200 %: no se sale de la pantalla`);
    // Va antes del campo de la fecha y el lector de pantalla lo lee en orden.
    const antes = await p.evaluate(() => {
      const a = document.querySelector('#plazo-fecha');
      const b = document.querySelector('[name=birth]');
      return Boolean(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING));
    });
    ok(antes, `${lang}: antes del campo de la fecha`);
    ok(errores.length === 0, `${lang}: sin errores`, errores.join(' | '));
    await ctx.close();
  }

  console.log('\nSin plazo: la pantalla de siempre');
  for (const [nombre, consents] of [
    ['prod sin la migración (no llega el campo)', {}],
    ['propietaria de un negocio (null)', { birth_date_deadline: null }],
  ]) {
    const { ctx, p, errores } = await abre(nav, { consents });
    await p.waitForSelector('[name=birth]');
    ok(await p.locator('#plazo-fecha').count() === 0, `${nombre}: sin la línea`);
    ok(errores.length === 0, `${nombre}: sin errores`, errores.join(' | '));
    await ctx.close();
  }
  {
    // Ya tiene la fecha (un plazo viejo en caché no sale): no hay «Un último paso».
    const { ctx, p, errores } = await abre(nav, { consents: { has_birth_date: true, birth_date_deadline: PLAZO } });
    await p.waitForLoadState('networkidle');
    ok(await p.locator('#plazo-fecha').count() === 0, 'con la fecha ya puesta: sin la línea');
    ok(errores.length === 0, 'con la fecha ya puesta: sin errores', errores.join(' | '));
    await ctx.close();
  }
} finally {
  await nav.close();
}

console.log(fallos ? `\n${fallos} MAL` : '\nTODO BIEN');
process.exit(fallos ? 1 : 0);
