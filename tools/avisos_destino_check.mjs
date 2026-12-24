// Los avisos y los correos abren su local y su pantalla, y se sabe dónde se
// está (SABER_DONDE_ESTAS de la app: D2, D4, D5, D6, D13, D16; 24-12).
//
// Sin navegador (el pre-push, siempre; menos de 1 s):
//  1. Cada dirección `/my-business/<id>/…` que manda la base (se leen las
//     migraciones de la app y, sin ella al lado, la lista de aquí) y cada
//     pantalla de `my-business/:id` del router de la app tienen la suya en el
//     panel, que existe, y llevan `?biz=`. **Una dirección nueva de la base o
//     de la app sin traducir hace fallar esto**: se añade en `PANEL_DE_LA_APP`
//     (assets/cuenta/cuenta.js).
//  2. Los avisos ya enviados con la ruta a secas: por lo que dicen sus datos.
//  3. Las demás direcciones de la base no se quedan sin pantalla.
//  4. Direcciones manipuladas: nunca fuera de la web.
//
// Con navegador (Chromium, con la web local y datos de mentira): otro local,
// un local que no es tuyo (con y sin otros), sesión cerrada, otra cuenta,
// publicación borrada, local bloqueado, dos pestañas, «Atrás», el mismo enlace
// dos veces, los correos ya enviados sin local; recargar tu código, el nombre
// de la pestaña, «Negocio ›» en el móvil y «¿Salir sin guardar?».
//
//   node tools/avisos_destino_check.mjs                  (todo)
//   node tools/avisos_destino_check.mjs --sin-navegador  (solo 1–4)
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { esPantallaPanel } from '../functions/_lib/panel.js';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SIN_NAVEGADOR = process.argv.includes('--sin-navegador');
let fallos = 0;
const ok = (c, m, det = '') => { if (!c) { fallos++; console.log('FALLO:', m, det); } else console.log('ok:', m); };
const lee = (f) => readFileSync(join(RAIZ, f), 'utf8');

const B = '0e7717e0-0000-4000-8000-0000000097d4';
const O = '0ff00000-0000-4000-8000-0000000097d4';
const trozo = /\/\/ <destinos>[\s\S]*?\/\/ <\/destinos>/.exec(lee('assets/cuenta/cuenta.js'));
ok(!!trozo, 'cuenta.js: el trozo de las direcciones está');
// eslint-disable-next-line no-new-func
const destinoWeb = new Function('pre', 'I18N', `${trozo[0]}\nreturn destinoWeb;`)('', { web: (es) => es });

/** ¿Es una pantalla del panel que existe y dice el local? */
const bien = (d) => {
  const u = new URL(d, 'https://klendar.app');
  return esPantallaPanel(u.pathname) && u.pathname !== '/panel' && u.searchParams.get('biz') === B;
};

// ── 1. Las direcciones de la base y las pantallas de la app ───────────────
function appHermana() {
  if (process.env.KLENDAR_APP) return { dir: process.env.KLENDAR_APP, git: false };
  const hermano = /^klw-(.+)$/.exec(basename(RAIZ));
  if (hermano && existsSync(join(RAIZ, '..', `kl-${hermano[1]}`, 'supabase'))) return { dir: join(RAIZ, '..', `kl-${hermano[1]}`), git: false };
  if (existsSync(join(RAIZ, '..', 'klendar', '.git'))) return { dir: join(RAIZ, '..', 'klendar'), git: true };
  return null;
}
const app = appHermana();
const ROUTER = 'lib/core/router/app_router.dart';
const MIGRACIONES = 'supabase/migrations';
let sql = null;
let router = null;
if (app) {
  try {
    if (app.git) {
      const git = (...a) => execFileSync('git', ['-C', app.dir, ...a], { encoding: 'utf8', maxBuffer: 256e6, stdio: ['ignore', 'pipe', 'ignore'] });
      sql = git('grep', '-hE', "'/[a-z-]+[/?]?", 'origin/main', '--', MIGRACIONES);
      router = git('show', `origin/main:${ROUTER}`);
    } else {
      const d = join(app.dir, MIGRACIONES);
      sql = readdirSync(d).filter((f) => f.endsWith('.sql')).map((f) => readFileSync(join(d, f), 'utf8')).join('\n');
      router = readFileSync(join(app.dir, ROUTER), 'utf8');
    }
  } catch { sql = null; router = null; }
}
// Lo que manda la base hoy (24-12-2026) y lo que mandará con `today`,
// `report` y `offer/<id>` en vez de la ruta a secas.
const DE_LA_BASE = {
  '': 'hoy', '/today': 'hoy', '/report': 'informe', '/agenda': 'ficha', '/estaba-cerrado': 'estaba-cerrado', '/giveaways': 'sorteos', '/groups': 'grupos',
  '/holiday/2026-12-25': 'festivo/2026-12-25', '/leave': 'baja', '/loyalty/points': 'puntos', '/loyalty/thanks': 'habituales',
  '/message': 'mensajes', [`/offer/${O}`]: `publicaciones/${O}`, '/offers': 'publicaciones',
  '/preorders?day=2026-12-30': 'encargos', '/promoters': 'rrpp', '/questions': 'preguntas', '/series': 'series', '/team': 'equipo',
  '?before_closing=1': 'antes-de-cerrar', '?daily_menu=1': 'menu-del-dia', [`?extend=${O}`]: 'publicar',
};
for (const [r, pantalla] of Object.entries(DE_LA_BASE)) {
  const d = destinoWeb(`/my-business/${B}${r}`);
  ok(bien(d) && new URL(d, 'https://x').pathname === `/panel/${pantalla}`, `/my-business/<id>${r} → /panel/${pantalla}, con su local`, d);
}
ok(destinoWeb(`/my-business/${B}/preorders?day=2026-12-30`).endsWith('&day=2026-12-30'), 'los encargos, en su día');
ok(destinoWeb(`/my-business/${B}?extend=${O}`).endsWith(`&extend=${O}`), 'ampliar, con la publicación');
// Pantallas que hubo unas horas y ya nadie manda (migración 20261229100001).
const RETIRADA = /^\/que-tal(\/|$)/;
if (sql) {
  // `'/my-business/' || x || '/algo'` y `'…?algo='`, en cualquier migración.
  const vistas = new Set([...sql.matchAll(/'\/my-business\/'\s*\|\|\s*[\w.>'-]+(?:\([^)]*\))?(?:::text)?\s*\|\|\s*'([/?][^']*)'/g)].map((m) => m[1]));
  ok(vistas.size >= 15, `direcciones del negocio en las migraciones de la app: ${vistas.size}`);
  const sinTraducir = [...vistas].filter((x) => {
    if (RETIRADA.test(x)) return false;
    const limpia = x.replace(/=$/, `=${/day=$/.test(x) ? '2026-12-30' : O}`).replace(/\/$/, `/${/holiday/.test(x) ? '2026-12-25' : O}`);
    const d = destinoWeb(`/my-business/${B}${limpia}`);
    // Lo que cae en Hoy porque nadie lo ha traducido también es un fallo.
    return !bien(d) || (d.startsWith('/panel/hoy') && limpia !== '/today');
  });
  ok(!sinTraducir.length, `todas llevan a su pantalla (sin traducir: ${sinTraducir.join(' ') || '—'})`);
} else console.log('AVISO: no encuentro la app (KLENDAR_APP, kl-<x> o ../klendar): miro solo la lista de aquí.');
if (router) {
  // Las hijas directas de `my-business/:id` en el router: de su GoRoute al siguiente del mismo nivel.
  const ini = router.search(/path: 'today'/);
  const sangria = /( *)path: 'today'/.exec(router)?.[1] || '';
  const hijas = [];
  for (const l of router.slice(ini - sangria.length).split('\n')) {
    const m = /^( *)path: '([^']+)'/.exec(l);
    if (m && m[1].length < sangria.length) break;
    if (m && m[1] === sangria) hijas.push(m[2]);
  }
  ok(hijas.length > 30, `pantallas del negocio en el router de la app: ${hijas.length}`);
  const sueltas = hijas.filter((h) => {
    const d = destinoWeb(`/my-business/${B}/${h.replace(':offerId', O).replace(':day', '2026-12-25')}`);
    return !bien(d) || (h !== 'today' && d.startsWith('/panel/hoy'));
  });
  ok(!sueltas.length, `cada una tiene la suya en el panel (sin la suya: ${sueltas.join(' ') || '—'})`);
}

// ── 2. Los ya enviados, con la ruta a secas ───────────────────────────────
const seca = `/my-business/${B}`;
for (const [datos, clase, pantalla, que] of [
  [{ business_id: B, billing: true }, 'system', 'plan', 'el cobro'],
  [{ business_id: B }, 'weekly_digest', 'informe', 'el resumen de la semana'],
  [{ business_id: B, offer_id: O }, 'system', `publicaciones/${O}`, 'una publicación'],
  [{ business_id: B, post_id: O }, 'system', 'novedades', 'una novedad en revisión'],
  [{ business_id: B, offer_id: O, redemption_id: O }, 'offline_rejected', 'hoy', 'un código sin conexión que no valió'],
  [{ business_id: B }, 'business_verified', 'hoy', 'la verificación'],
  [null, '', 'hoy', 'sin datos'],
  [{ offer_id: '../../x' }, 'system', 'hoy', 'con una publicación que no es un id'],
]) {
  const d = destinoWeb(seca, datos, clase);
  ok(bien(d) && new URL(d, 'https://x').pathname === `/panel/${pantalla}`, `a secas, ${que} → /panel/${pantalla}`, d);
  // La base los mandará con `/today` (la app no tiene «Tu plan»): lo mismo.
  ok(destinoWeb(`${seca}/today`, datos, clase) === d, `con /today, ${que}: lo mismo`);
}

// ── 3. Las demás de la base ───────────────────────────────────────────────
if (sql) {
  const NO_SON = /^\/(my-business|rpc|storage|functions|ca|de|en|eu|fr|gl|it|notifications|preorder-mail|report-mail|send-push)([/?]|$)/;
  const otras = new Set([...sql.matchAll(/notify_user\([^;]*?'(\/[a-z][a-z-]*(?:\/[a-z-]+)*\/?)'/g)].map((m) => m[1]).filter((x) => !NO_SON.test(x) && !RETIRADA.test(x)));
  const sin = [...otras].filter((x) => !destinoWeb(x.endsWith('/') ? `${x}${/cola|listo/.test(x) ? 'abcdefghijklmnop' : O}` : x));
  ok(otras.size > 5 && !sin.length, `las ${otras.size} de personas, con pantalla (sin ella: ${sin.join(' ') || '—'})`);
}

// ── 4. Manipuladas ────────────────────────────────────────────────────────
for (const r of ['//evil.example/x', 'https://evil.example', 'javascript:alert(1)', '/my-business/../../evil', '/my-business//evil.example',
  `/my-business/${B}/../../evil`, `/my-business/${B}/constructor`, `/my-business/${B}/__proto__`, `/my-business/${B}/offer/x"><script>`,
  `/my-business/${B}?extend=//evil.example`, `/my-business/${B}%2f..%2f..`, `/my-business/${B}zz`, '\\\\evil.example', '']) {
  const d = destinoWeb(r, { offer_id: '//evil.example' }, 'x');
  const u = d && new URL(d, 'https://klendar.app');
  ok(!d || (d.startsWith('/') && !d.startsWith('//') && u.origin === 'https://klendar.app' && !/evil|script|function/i.test(d)), `manipulada ${JSON.stringify(r)} → ${d || '(nada)'}`);
}

if (SIN_NAVEGADOR) {
  console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien');
  process.exit(fallos ? 1 : 0);
}

// ── Con navegador ─────────────────────────────────────────────────────────
const { playwright, REF, SUPA } = await import('./_supabase_simulado.mjs');
const { webConDatos, NEGOCIOS, PLANES } = await import('./_web_con_datos.mjs');
const { rpcs, PUBS } = await import('./_panel_simulado.mjs');
const { RESPUESTAS } = await import('./_cuenta_simulado.mjs');
const { chromium } = playwright();
const B1 = NEGOCIOS[0].id;
const B2 = NEGOCIOS[1].id;
const AJENO = NEGOCIOS[5].id;
const U = '0e7717e0-0000-4000-8000-0000000a97d5';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal2', amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }] })}.firma`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'ana@example.com', app_metadata: { provider: 'email' }, user_metadata: { display_name: 'Ana' }, created_at: '2026-01-01T00:00:00Z' };
const SESION = JSON.stringify({ access_token: JWT, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER });
const aviso = (n, titulo, route, data, kind = 'system') => ({ id: `d0000000-0000-4000-8000-00000000000${n}`, user_id: U, kind, title: titulo, body: 'x', route, data, created_at: new Date(Date.now() - n * 6e4).toISOString(), read_at: '2026-01-01T00:00:00Z' });

const web = await webConDatos({ puerto: Number(process.env.PORT || 9397) });
const nav = await chromium.launch();
/** Un navegador con sesión (o sin ella) y el papel que se diga. A diferencia
 * de otras pruebas, lo guardado NO se borra en cada página (se recarga). */
async function contexto({ sesion = true, R = {}, tablas = {}, w = 1280, h = 900, ultimo = null, lang = 'es' } = {}) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, isMobile: w < 800, hasTouch: w < 800 });
  await web.conDatos(ctx);
  await ctx.addInitScript(([k, v, u, l]) => {
    try {
      if (localStorage.getItem('prueba.puesta')) return;
      localStorage.setItem('prueba.puesta', '1');
      if (v) localStorage.setItem(k, v);
      if (u) localStorage.setItem('klendar.biz', u);
      localStorage.setItem('klendar_lang', l);
    } catch { /* */ }
  }, [`sb-${REF}-auth-token`, sesion ? SESION : '', ultimo, lang]);
  const RT = { ...RESPUESTAS, ...rpcs('owner'), my_business_rows: null, business_pass_types: { types: [], totals: {} }, ...R };
  await ctx.route(`${SUPA}/**`, async (route) => {
    const u = new URL(route.request().url());
    const p = u.pathname;
    const json = (x) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
    if (p.startsWith('/auth/v1/user')) return json(USER);
    if (p.startsWith('/auth/v1/token')) return json(JSON.parse(SESION));
    if (p.startsWith('/auth/v1/logout')) return route.fulfill({ status: 204, body: '' });
    if (p.startsWith('/auth/v1/factors')) return json([]);
    if (p.startsWith('/rest/v1/rpc/')) {
      const fn = p.slice('/rest/v1/rpc/'.length);
      let args = {};
      try { args = route.request().postDataJSON() || {}; } catch { /* */ }
      if (fn in RT && RT[fn] !== null) return json(typeof RT[fn] === 'function' ? RT[fn](args) : RT[fn]);
    }
    const t = p.startsWith('/rest/v1/') ? p.slice('/rest/v1/'.length) : '';
    if (t in tablas) {
      const filas = typeof tablas[t] === 'function' ? tablas[t](u.searchParams) : tablas[t];
      return json(/vnd\.pgrst\.object/.test(route.request().headers().accept || '') ? filas[0] ?? null : filas);
    }
    return route.fallback();
  });
  const abre = async (ruta, sel = '#view h1') => {
    const p = await ctx.newPage();
    p.errores = [];
    p.on('pageerror', (e) => { if (!/Transition was aborted/.test(e.message)) p.errores.push(e.message); });
    await p.goto(`${web.BASE}${ruta}`);
    await p.waitForSelector(sel, { timeout: 15000 });
    await p.waitForTimeout(700);
    return p;
  };
  return { ctx, abre };
}
const ruta = (p) => p.evaluate(() => location.pathname + location.search);
const local = (p) => p.evaluate(() => document.querySelector('#bizSelect')?.value || '');
const h1 = (p) => p.$eval('#view h1', (e) => e.textContent.trim());

// Otro de tus locales, desde la bandeja (el último usado es el primero).
{
  const { ctx, abre } = await contexto({ ultimo: B1, tablas: { notifications: (q) => (q.get('select')?.includes('title') ? [
    aviso(1, 'No hemos podido verificar', `/my-business/${B2}`, { business_id: B2 }, 'business_rejected'),
    aviso(2, 'Encargo nuevo', `/my-business/${B2}/preorders?day=2026-12-30`, { business_id: B2 }),
  ] : []) } });
  const p = await abre('/cuenta/notificaciones', '.aviso');
  await p.click('.aviso >> nth=0');
  await p.waitForSelector('#view .hoy-cab');
  ok(await local(p) === B2 && (await ruta(p)).startsWith('/panel/hoy?biz='), 'un aviso a secas del otro local abre Hoy de ese local', await ruta(p));
  await p.goBack();
  await p.waitForSelector('.aviso');
  ok(await ruta(p) === '/cuenta/notificaciones', '«Atrás» vuelve a Notificaciones');
  const vuelve = async () => { await p.click('.aviso >> nth=1'); await p.waitForFunction(() => location.pathname === '/panel/encargos'); await p.waitForTimeout(600); };
  await vuelve();
  ok(await local(p) === B2 && (await ruta(p)).includes('day=2026-12-30'), 'el encargo, en su local y su día', await ruta(p));
  await p.goBack();
  await p.waitForSelector('.aviso');
  await vuelve();
  ok(await local(p) === B2 && !p.errores.length, 'el mismo aviso dos veces abre lo mismo', p.errores.join(' '));
  await ctx.close();
}

// Un local que no es tuyo (o ya no está), con otros y sin ninguno.
{
  const { ctx, abre } = await contexto({ ultimo: B1 });
  const p = await abre(`/panel/equipo?biz=${AJENO}`);
  ok(await h1(p) === 'No puedes abrir este negocio', 'un local que ya no es tuyo: se dice (antes, otro local sin decirlo)', await h1(p));
  ok((await p.textContent('#view')).includes('ana@example.com'), 'dice con qué cuenta has entrado');
  ok(await p.title() === 'No puedes abrir este negocio · Bar Sonda · Klendar' || /No puedes abrir este negocio/.test(await p.title()), 'la pestaña del navegador también', await p.title());
  await p.click('#view a.btn.primary');
  await p.waitForSelector('#view .hoy-cab');
  ok(await local(p) === B1 && await ruta(p) === '/panel/hoy', '«Ir a Bar Sonda» abre el tuyo');
  await p.goBack();
  await p.waitForSelector('#otraCuenta');
  await p.click('#otraCuenta');
  await p.waitForFunction(() => location.pathname === '/cuenta/entrar', null, { timeout: 15000 });
  ok(new URL(p.url()).searchParams.get('destino') === `/panel/equipo?biz=${AJENO}`, '«Entrar con otra cuenta»: a entrar, con vuelta al mismo enlace', p.url());
  ok(await p.evaluate(() => !localStorage.getItem('klendar.biz') && !sessionStorage.getItem('klendar.biz')), 'al salir no queda qué local llevabas');
  await ctx.close();
  const s = await contexto({ R: { my_businesses: [] } });
  const q = await s.abre(`/panel/plan?biz=${AJENO}`);
  ok(await h1(q) === 'No puedes abrir este negocio' && await q.$eval('#view a.btn.primary', (a) => a.getAttribute('href')) === '/cuenta', 'sin ningún negocio: se dice (antes, el alta) y lleva a tu cuenta', await h1(q));
  await s.ctx.close();
}

// Sesión cerrada: a entrar, y de vuelta a la misma pantalla, local y día.
{
  const { ctx, abre } = await contexto({ sesion: false });
  for (const r of [`/panel/encargos?biz=${B2}&day=2026-12-30`, `/panel/publicaciones/${O}?biz=${B2}`, `/panel/festivo/2026-12-25?biz=${B2}`, `/panel/menu-del-dia?biz=${B2}`]) {
    const p = await ctx.newPage();
    await p.goto(`${web.BASE}${r}`);
    await p.waitForFunction(() => location.pathname === '/cuenta/entrar', null, { timeout: 15000 });
    await p.waitForFunction(() => typeof rutaInterna === 'function'); // eslint-disable-line no-undef
    const vuelta = await p.evaluate(() => destinoTrasEntrar()); // eslint-disable-line no-undef
    ok(new URL(vuelta || '/', web.BASE).pathname === new URL(r, web.BASE).pathname && vuelta.includes(`biz=${B2}`) && (!r.includes('day=') || vuelta.includes('day=2026-12-30')), `sin sesión, ${r.split('?')[0]} se guarda para después de entrar`, vuelta);
    await p.close();
  }
  const p = await ctx.newPage();
  await p.goto(`${web.BASE}/panel/plan?lang=fr`);
  await p.waitForFunction(() => location.pathname === '/cuenta/entrar', null, { timeout: 15000 });
  await p.waitForFunction(() => typeof rutaInterna === 'function'); // eslint-disable-line no-undef
  ok(await p.evaluate(() => destinoTrasEntrar()) === '/panel/plan?lang=fr', 'el idioma del correo también vuelve'); // eslint-disable-line no-undef
  const malas = await p.evaluate(() => ['https://evil.example', '//evil.example', '/\\evil.example', '/panel/..//evil', 'javascript:alert(1)', '/o/x', '/panelx'].map((x) => rutaInterna(x))); // eslint-disable-line no-undef
  ok(malas.every((x) => x === '' || x === '/panel'), 'una vuelta manipulada no sale de la web', malas.join(' | '));
  await ctx.close();
}

// Publicación borrada, local bloqueado y personal sin permiso.
{
  const { ctx, abre } = await contexto({ ultimo: B1, tablas: { offers: [] } });
  const p = await abre(`/panel/publicaciones/${O}?biz=${B2}`);
  await p.waitForFunction(() => location.pathname === '/panel/publicaciones', null, { timeout: 8000 }).catch(() => {});
  await p.waitForSelector('#pubsT');
  ok(await ruta(p) === '/panel/publicaciones' && await local(p) === B2, 'una publicación borrada: a la lista de su local', await ruta(p));
  ok((await p.textContent('body')).includes('Esa publicación ya no está en Otro Local.'), 'y se dice');
  await ctx.close();
  const sub = rpcs('owner').my_subscription;
  const c = await contexto({ ultimo: B1, R: { my_subscription: (a) => (a.p_business === B2 ? { ...sub, status: 'past_due', billing: { ...sub.billing, blocked: true, hold: 'blocked', block_kind: 'unpaid' } } : sub) } });
  const q = await c.abre(`/panel/publicaciones/${PUBS[0].id}?biz=${B2}`);
  ok((await ruta(q)).startsWith('/panel/hoy') && await local(q) === B2, 'local bloqueado: a su Hoy, que lo explica', await ruta(q));
  const q2 = await c.abre(`/panel/plan?biz=${B2}`);
  ok((await ruta(q2)).startsWith('/panel/plan') && await local(q2) === B2, 'y «Tu plan» sí se abre, el de ese local');
  await c.ctx.close();
  const s = await contexto({ R: rpcs('staff') });
  const q3 = await s.abre(`/panel/equipo?biz=${B1}`);
  ok(await h1(q3) === 'Esta sección es del propietario o de un encargado', 'el personal sin permiso: se dice, con salida a Hoy');
  await s.ctx.close();
}

// Dos locales en dos pestañas, y «Atrás» después de cambiar de local.
{
  const { ctx, abre } = await contexto({ ultimo: B1 });
  const a = await abre(`/panel/hoy?biz=${B1}`);
  const b = await abre(`/panel/hoy?biz=${B2}`);
  await a.click('#nav a[href="/panel/negocio"]');
  await a.waitForSelector('.neg-tiles');
  await a.reload();
  await a.waitForSelector('.neg-tiles');
  ok(await local(a) === B1 && await local(b) === B2, 'recargar una pestaña no la cambia al local de la otra');
  await b.evaluate(() => go('/panel/equipo?biz=' + document.querySelector('#bizSelect').value)); // eslint-disable-line no-undef
  await b.waitForTimeout(500);
  await b.evaluate(() => go('/panel/negocio')); // eslint-disable-line no-undef
  await b.waitForSelector('.neg-tiles');
  await b.selectOption('#bizSelect', B1);
  await b.waitForTimeout(700);
  await b.goBack();
  await b.waitForFunction(() => location.pathname === '/panel/equipo');
  await b.waitForTimeout(700);
  ok(await local(b) === B2, '«Atrás» a una pantalla de otro local vuelve a ese local');
  await ctx.close();
}

// Los correos ya enviados: sin local. Con varios se pregunta; con uno, no.
{
  const { ctx, abre } = await contexto({ ultimo: B1 });
  const p = await abre('/panel/baja');
  ok(await h1(p) === '¿De qué negocio?', 'un correo de antes (/panel/baja) con dos locales: pregunta cuál', await h1(p));
  await p.click(`[data-negocio="${B2}"]`);
  await p.waitForFunction(() => document.querySelector('#view h1')?.textContent.includes('Dar de baja'));
  ok(await local(p) === B2 && await ruta(p) === '/panel/baja', 'elegido, abre esa pantalla de ese local');
  await p.reload();
  await p.waitForSelector('#view h1');
  await p.waitForTimeout(600);
  ok(await local(p) === B2 && (await h1(p)).includes('Dar de baja'), 'y al recargar no vuelve a preguntar');
  const q = await abre(`/panel/plan?biz=${B2}`);
  const fi = await abre('/panel/ficha/horario');
  ok(await h1(fi) !== '¿De qué negocio?', 'un marcador a un apartado, que ningún correo lleva, no pregunta');
  const se = await abre(`/panel?biz=${B2}&lang=es`);
  ok(await local(se) === B2 && (await ruta(se)).startsWith('/panel'), 'los correos nuevos a Hoy (/panel?biz=): ese local', await ruta(se));
  ok(await local(q) === B2 && await h1(q) !== '¿De qué negocio?', 'con el local en el enlace, no pregunta');
  await ctx.close();
  const uno = await contexto({ R: { my_businesses: rpcs('owner').my_businesses.slice(0, 1) } });
  const r = await uno.abre('/panel/baja');
  ok((await h1(r)).includes('Dar de baja'), 'con un solo local, directo');
  const raro = await uno.abre('/panel/equipo?biz=//evil.example');
  ok(await local(raro) === B1 && await h1(raro) === 'Equipo', 'un ?biz= que no es un id no cuenta');
  await uno.ctx.close();
}

// «Negocio ›», «Volver a Klendar» sin flecha y el nombre de la pestaña.
{
  const { ctx, abre } = await contexto({ w: 390, h: 844, ultimo: B1 });
  const p = await abre(`/panel/resenas?biz=${B1}`);
  ok(await p.title() === 'Reseñas · Bar Sonda · Klendar', 'la pestaña del navegador: «Reseñas · Bar Sonda · Klendar»', await p.title());
  const miga = await p.$eval('#view > .miga-negocio', (e) => ({ t: e.textContent.trim(), h: e.querySelector('a').getBoundingClientRect().height, antes: e.getBoundingClientRect().bottom <= document.querySelector('#view h1').getBoundingClientRect().top + 1 }));
  ok(miga.t === 'Negocio ›' && miga.h >= 44 && miga.antes, 'en el móvil, «Negocio ›» encima del título, con altura de dedo', JSON.stringify(miga));
  const volver = await p.$eval('.panel-volver', (e) => e.innerHTML);
  ok(!volver.includes('M20 11H7.83') && volver.includes('Volver a Klendar'), '«Volver a Klendar», sin flecha');
  await p.click('#view > .miga-negocio a');
  await p.waitForSelector('.neg-tiles');
  ok((await ruta(p)).startsWith('/panel/negocio') && !(await p.$('.miga-negocio')), 'lleva a Negocio, que ya no la lleva', await ruta(p));
  ok(await p.title() === 'Negocio · Bar Sonda · Klendar', 'Negocio, en la pestaña', await p.title());
  await p.evaluate(() => go('/panel/hoy')); // eslint-disable-line no-undef
  await p.waitForSelector('#view .hoy-cab');
  await p.waitForTimeout(400);
  ok(await p.title() === 'Hoy · Bar Sonda · Klendar' && !(await p.$('.miga-negocio')), 'Hoy, con su nombre y sin miga', await p.title());
  ok(!p.errores.length, 'sin errores', p.errores.join(' '));
  await ctx.close();
}

// «¿Salir sin guardar?»: bono, tarjeta de sellos y mensaje.
{
  const { ctx, abre } = await contexto({ ultimo: B1, R: {
    my_businesses: rpcs('owner').my_businesses,
    business_preorder_items: { enabled: true, can_edit: true, items: [], stats: {} },
    business_broadcast_status: { ok: true, can_send: true, favorites: 10, with_customers: 10, history: [] },
  } });
  const casos = [
    ['/panel/bonos/nuevo', '[name="name"]', null, 'un bono'],
    ['/panel/sellos/nueva', '[name="reward"]', null, 'una tarjeta de sellos'],
    ['/panel/encargos-cosas', '[name="name"]', '#encNuevo', 'algo para encargar'],
    ['/panel/mensajes', '[name="titulo"]', null, 'un mensaje a tus clientes'],
  ];
  for (const [r, campo, antes, que] of casos) {
    const p = await abre(`${r}?biz=${B1}`);
    if (antes) await p.click(antes);
    await p.waitForSelector(`#view ${campo}`, { timeout: 6000 }).catch(() => {});
    if (!(await p.$(`#view ${campo}`))) { ok(false, `${que}: no se pinta el formulario`, (await p.textContent('#view')).slice(0, 200)); await p.close(); continue; }
    await p.waitForTimeout(400);
    await p.click('#nav a[href="/panel/hoy"]');
    await p.waitForSelector('#view .hoy-cab', { timeout: 6000 }).catch(() => {});
    ok(!!(await p.$('#view .hoy-cab')), `${que} sin tocar: sale sin preguntar`);
    await p.goBack();
    await p.waitForTimeout(900);
    if (antes) await p.click(antes);
    await p.waitForSelector(`#view ${campo}`);
    await p.waitForTimeout(300);
    await p.fill(`#view ${campo}`, 'Diez cafés');
    await p.click('#nav a[href="/panel/hoy"]');
    await p.waitForSelector('#modal[open]', { timeout: 5000 }).catch(() => {});
    ok(/Salir sin guardar/.test(await p.textContent('#modal').catch(() => '')), `${que} a medias: pregunta antes de salir`);
    await p.click('#modal [data-cancel]').catch(() => {});
    await p.waitForTimeout(300);
    ok(await p.inputValue(`#view ${campo}`).catch(() => '') === 'Diez cafés' && (await ruta(p)).startsWith(r), `${que}: «Cancelar» se queda con lo escrito`, await ruta(p));
    ok(!p.errores.length, `${que}: sin errores`, p.errores.join(' '));
    p.removeAllListeners('dialog');
    p.on('dialog', (d) => d.accept());
    await p.close();
  }
  await ctx.close();
}

// Tu código: recargar lo enseña; un enlace de fuera, sin tenerlo, pregunta.
{
  const of = PLANES.find((x) => x.kind === 'flash_offer');
  const code = { ok: true, id: 'e1', code: 'AB12CD34', offer_id: of.id, offer_title: of.title, business_id: of.business_id, business_name: of.business_name, expires_at: new Date(Date.now() + 36e5).toISOString(), seats: 1, kind: 'flash_offer', status: 'pending' };
  let tengo = true;
  let sacados = 0;
  const { ctx, abre } = await contexto({ w: 390, h: 844, R: { start_redemption: () => { sacados += 1; tengo = true; return code; }, offer_tz: 'Europe/Madrid' },
    tablas: { redemptions: (q) => (!tengo ? [] : (q.get('select') || '').includes('seats') && q.get('offer_id') ? [{ seats: 1 }] : [{ status: 'pending', seats: 1, seats_in: null }]) } });
  const p = await abre(`/cuenta/codigo/${of.id}`, '#qr svg');
  ok(!(await p.$('#confirmaEnlace')), 'con el código ya sacado, abrirlo lo enseña (antes: «¿Conseguir tu código?»)');
  await p.reload();
  await p.waitForSelector('#qr svg', { timeout: 10000 });
  ok(true, 'y recargar, también');
  ok(/ · Klendar$/.test(await p.title()) && await p.title() !== 'Tu cuenta · Klendar', 'la pestaña dice la pantalla', await p.title());
  const q3 = await abre(`/cuenta/codigo/${of.id}?plazas=3`, '#view h1');
  ok(!!(await q3.$('#confirmaEnlace')), 'un enlace que pide otras plazas sí pregunta');
  tengo = false;
  const antes = sacados;
  const q = await abre(`/cuenta/codigo/${of.id}`, '#view h1');
  ok(!!(await q.$('#confirmaEnlace')) && sacados === antes, 'sin código (o anulado desde otro sitio), un enlace de fuera pregunta y no saca nada');
  await q.evaluate(() => { location.href = '/cuenta/planes'; });
  await q.waitForFunction(() => location.pathname === '/cuenta/planes' && document.querySelector('#view h1'));
  await q.waitForTimeout(800);
  ok(await q.title() === 'Tus planes · Klendar' && !(await q.$('#view .crumbs')), 'Planes: su nombre en la pestaña y sin «Tu cuenta» encima', await q.title());
  await q.evaluate(() => { location.href = '/cuenta'; });
  await q.waitForFunction(() => location.pathname === '/cuenta');
  await q.waitForTimeout(1200);
  ok(await q.title() === 'Tu cuenta · Klendar', 'la portada, «Tu cuenta»', await q.title());
  await ctx.close();
}

await nav.close();
await web.cierra?.();
console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
