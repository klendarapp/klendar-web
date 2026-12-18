// Prueba de «listas por partes» en la web local (docs/RUNBOOK.md §3g), con una
// sesión simulada (Supabase contestado aquí: no toca dev ni manda nada):
//
//  1. Panel › Resumen: las 8 últimas y «Ver todas (N) · M activas» con los
//     recuentos de la base.
//  2. Panel › Publicaciones: 24 y «Ver más» (cursor `created_at`, `id` y el
//     grupo de la última, con lo vivo primero), los chips con los recuentos
//     de la base, sin «Todas» y de varios a la vez (`p_statuses`,
//     `aria-pressed`), y el CSV entero, parte a parte.
//  3. Panel › Calendario: el mes que se ve (`my_business_offers_range`).
//  4. Panel › Reseñas: media y «sin responder» de la base; «Ver más».
//  5. Panel › Cifras: canjes validados por partes y el total de la base.
//  6. Panel › Asistentes: cuentas de la base y la búsqueda en la base.
//  7. Tu cuenta › Notificaciones y Tus códigos: «Ver más».
//  8. Ficha pública (Functions de verdad contra un Supabase falso): 24
//     publicaciones por página con `?p=`, «Ver todas (N)» de novedades y
//     reseñas y sus listas (`?ver=`).
//
// Chromium y WebKit, móvil y escritorio. Capturas en OUT.
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/listas_check.mjs
// Sin BASE arranca su serve_dev (con Supabase cortado) en PANEL_PORT, 8796;
// con BASE usa ese (SUPABASE_BLOQUEADO=1 PORT=… node tools/serve_dev.mjs).
// La ficha arranca otro en FICHA_PORT, 8797, contra un Supabase de mentira
// en FALSO_PORT, 8798.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { playwright, REF, SUPA, servidorSeguro } from './_supabase_simulado.mjs';

const { chromium, webkit } = playwright();

const SERVE_DEV = fileURLToPath(new URL('./serve_dev.mjs', import.meta.url));
/** Un serve_dev en [puerto] (hereda SUPABASE_BLOQUEADO), cuando ya contesta (como mucho 15 s). */
async function serveDev(puerto, entorno = {}) {
  const hijo = spawn(process.execPath, [SERVE_DEV], { env: { ...process.env, PORT: String(puerto), ...entorno }, stdio: 'ignore' });
  process.on('exit', () => { try { hijo.kill(); } catch { /* ya */ } });
  for (let i = 0; i < 150; i += 1) {
    try { if ((await fetch(`http://localhost:${puerto}/__supabase_bloqueado`)).ok) break; } catch { /* aún no */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  return hijo;
}

// El panel y «Tu cuenta» no leen nada de las Functions: un serve_dev con
// Supabase cortado basta (el navegador lo contesta supabaseFalso, abajo).
const PANEL_PORT = Number(process.env.PANEL_PORT || 8796);
const servidorPanel = process.env.BASE ? null : await serveDev(PANEL_PORT);
const BASE = process.env.BASE || `http://localhost:${PANEL_PORT}`;
// La web local no puede llegar a Supabase (ver _supabase_simulado).
await servidorSeguro(BASE);
// Las capturas, en tools/out/ (git las ignora): en la raíz se publicaban
// en klendar.app (revisión del 3-11-2026, 5.4).
const OUT = process.env.OUT || 'tools/out';
(await import('node:fs')).mkdirSync(OUT, { recursive: true });
const FICHA_PORT = Number(process.env.FICHA_PORT || 8797);
const FALSO_PORT = Number(process.env.FALSO_PORT || 8798);
const U = '0e7717e0-0000-4000-8000-0000000011a5';
const BIZ = 'b1000000-0000-4000-8000-0000000011a5';
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO:', m); } else console.log('ok:', m); };

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
  sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal2',
  amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
})}.firma`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'listas@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const sesion = () => JSON.stringify({ access_token: jwt(), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER });
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const hace = (min) => new Date(Date.now() - min * 6e4).toISOString();

// Publicaciones inventadas: 40 (la 1, la más nueva), una por minuto; las
// 3 más nuevas, terminadas (con lo vivo primero, van al final).
const PUBS = Array.from({ length: 40 }, (_, i) => ({
  id: uuid(i + 1), kind: i % 3 ? 'flash_offer' : 'future_event', title: `Publicación ${i + 1}`,
  status: i < 3 ? 'expired' : 'active', moderation_status: 'approved', panel_state: i < 3 ? 'terminada' : 'activa', created_at: hace(i + 1),
  redeem_start_at: hace(-60), redeem_end_at: hace(-180), event_at: hace(-600), images: [], views: i, redemptions_count: 0,
  audience: 'all',
}));
const PUBS_VIVAS_PRIMERO = [...PUBS.slice(3), ...PUBS.slice(0, 3)];
const pagina = (lista, args, campo = 'created_at') => {
  let desde = 0;
  if (args.p_before) desde = lista.findIndex((x) => x.id === args.p_before_id) + 1;
  return lista.slice(desde, desde + (args.p_limit || 24));
};
// Como la base con `p_live_first` (migración 20261287300000 de la app):
// lo vivo antes que lo terminado, y `p_statuses` (claves de los chips) filtra.
const CHIP = { activas: ['activa', 'agotada'], revisiones: ['revision', 'rechazada'], terminada: ['terminada', 'cancelada'] };
const paginaPanel = (lista, args) => {
  if (!args.p_live_first) return pagina(lista, args);
  const estados = (args.p_statuses || []).flatMap((k) => CHIP[k] || [k]);
  const grupo = (o) => (['terminada', 'cancelada'].includes(o.panel_state) ? 1 : 0);
  const orden = lista
    .filter((o) => (estados.length ? estados.includes(o.panel_state) : o.panel_state !== 'archivada'))
    .map((o, i) => [o, i]).sort((a, b) => grupo(a[0]) - grupo(b[0]) || a[1] - b[1]).map(([o]) => o);
  if (args.p_before) {
    const i = orden.findIndex((x) => x.id === args.p_before_id);
    ok(i >= 0 && grupo(orden[i]) === args.p_before_group, `cursor con el grupo de la última (${args.p_before_group})`);
  }
  return pagina(orden, args);
};

function supabaseFalso(estado) {
  return async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname;
    const json = (body, status = 200, extra = {}) => route.fulfill({ status, contentType: 'application/json', headers: extra, body: JSON.stringify(body) });
    let body = {};
    try { body = req.postDataJSON() || {}; } catch { /* sin cuerpo */ }
    if (p.startsWith('/auth/v1/user')) return json(USER);
    if (p.startsWith('/auth/v1/')) return json({});
    if (p.startsWith('/functions/v1/')) return json({ ok: true });
    if (p.startsWith('/rest/v1/rpc/')) {
      const fn = p.slice('/rest/v1/rpc/'.length);
      estado.llamadas.push([fn, body]);
      const r = estado.rpc[fn];
      const res = typeof r === 'function' ? r(body) : r;
      // Un error de PostgREST (p. ej. la firma que aún no está en la base).
      if (res && res.__error) return json({ code: res.__error.code, message: res.__error.message }, res.__error.status || 400);
      if (r !== undefined) return json(res);
      return json(null);
    }
    if (p.startsWith('/rest/v1/notifications')) {
      estado.llamadas.push(['notifications', Object.fromEntries(url.searchParams)]);
      if (req.method === 'HEAD' || url.searchParams.get('select') === 'id') return json([], 200, { 'content-range': '0-0/45' });
      const otra = url.searchParams.get('or');
      const todas = Array.from({ length: 45 }, (_, i) => ({ id: uuid(500 + i), kind: 'favorite_offer', title: `Aviso ${i + 1}`, body: 'Algo nuevo', route: null, data: {}, read_at: i > 2 ? hace(1) : null, created_at: hace(i + 1) }));
      if (!otra) return json(todas.slice(0, 30));
      return json(todas.slice(30));
    }
    if (p.startsWith('/rest/v1/businesses')) return json([{ id: BIZ, time_zone: 'Europe/Madrid', logo_url: null, cover_image_url: null, gallery: [] }]);
    if (p.startsWith('/rest/v1/')) return json([]);
    return json({});
  };
}

async function contexto(nav, vp, rpc) {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid', acceptDownloads: true });
  await ctx.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); localStorage.setItem('klendar_lang', 'es'); } catch { /* */ } }, [`sb-${REF}-auth-token`, sesion()]);
  const estado = { llamadas: [], rpc };
  await ctx.route(`${SUPA}/**`, supabaseFalso(estado));
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  p.setDefaultTimeout(15000);
  return { ctx, p, estado, errores };
}
const llamadas = (estado, fn) => estado.llamadas.filter(([f]) => f === fn).map(([, b]) => b);

const PANEL = (x = {}) => ({
  my_consents: { terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true },
  my_businesses: [{ id: BIZ, name: 'Bar Sonda', role: 'owner', verification_status: 'verified', is_active: true, time_zone: 'Europe/Madrid', city: 'Madrid' }],
  business_is_organizer: false,
  my_entity_application: { entity_kind: null, can_apply: true, why: null, application: null },
  business_tools_overview: { ok: true, can_edit: true, team: { members: 1 }, series: { rules_active: 0 } },
  my_business_offers_page: (a) => paginaPanel(PUBS, a),
  // Como la base (migración 20261240400000 de la app): el chip «Activas»
  // cuenta `activas` (activa + agotada); el resumen, `activa`.
  my_business_offer_counts: { total: 41, todas: 40, activa: 37, activas: 37, terminada: 3, archivada: 1 },
  my_business_offer: (a) => PUBS.filter((o) => o.id === a.p_id),
  business_stats: { views_30d: 10, redemptions_30d: 2 },
  my_subscription: { status: 'active', plan_slug: 'pro' },
  ...x,
});

async function panelResumen(nav, n, t, vp) {
  const { ctx, p, estado, errores } = await contexto(nav, vp, PANEL());
  // Hoy (antes, el resumen con «Últimas publicaciones»; §4zzz-panelapp): lo
  // del día sale de `business_today`; las publicaciones, solo en Publicar.
  await p.goto(`${BASE}/panel/hoy`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.hoy-cab');
  ok(/\/panel\/hoy$/.test(p.url()), `${n}/${t} /panel/hoy lleva a Hoy`);
  ok(!llamadas(estado, 'my_business_offers_page').length && !llamadas(estado, 'my_business_offers').length, `${n}/${t} Hoy: no pide las publicaciones`);
  ok(errores.length === 0, `${n}/${t} Hoy sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

async function panelPublicaciones(nav, n, t, vp) {
  const { ctx, p, estado, errores } = await contexto(nav, vp, PANEL());
  await p.goto(`${BASE}/panel/publicaciones`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-ver-mas="pubs"]');
  ok(await p.locator('.pub-item').count() === 24, `${n}/${t} publicaciones: las 24 primeras`);
  const chips = await p.locator('#filtroArch').innerText();
  ok(/Activas\s*37/.test(chips), `${n}/${t} publicaciones: los chips con los recuentos de la base`);
  ok(!/Todas/.test(chips), `${n}/${t} publicaciones: sin el chip «Todas»`);
  ok(await p.locator('[data-filtro][aria-pressed="true"]').count() === 0, `${n}/${t} publicaciones: de entrada, ningún chip pulsado`);
  const pri = llamadas(estado, 'my_business_offers_page').find((a) => a.p_limit === 24 && !a.p_before);
  ok(pri && pri.p_live_first === true && !pri.p_statuses, `${n}/${t} publicaciones: lo vivo primero y sin estados (todas menos archivadas)`);
  ok(!/Publicación 1\b/.test(await p.locator('.pub-item').first().innerText()), `${n}/${t} publicaciones: la terminada más nueva ya no va arriba`);
  await p.screenshot({ path: `${OUT}/web-panel-publicaciones-${n}-${t}.png`, fullPage: false });
  await p.click('[data-ver-mas="pubs"]');
  await p.waitForFunction(() => document.querySelectorAll('.pub-item').length === 40);
  const seg = llamadas(estado, 'my_business_offers_page').pop();
  const ult = PUBS_VIVAS_PRIMERO[23];
  ok(seg.p_before === ult.created_at && seg.p_before_id === ult.id && seg.p_before_group === 0, `${n}/${t} publicaciones: «Ver más» con el cursor de la última (y su grupo)`);
  ok(await p.locator('[data-ver-mas="pubs"]').count() === 0, `${n}/${t} publicaciones: sin «Ver más» al acabar`);
  const ids = await p.locator('.pub-item').evaluateAll((xs) => xs.map((x) => x.textContent));
  ok(/Publicación 3\b/.test(ids[ids.length - 1] || '') && new Set(ids).size === 40, `${n}/${t} publicaciones: las terminadas al final, sin repetir`);
  // Varios chips a la vez.
  await p.click('[data-filtro="terminada"]');
  await p.waitForFunction(() => document.querySelectorAll('.pub-item').length === 3);
  ok(await p.locator('[data-filtro="terminada"]').getAttribute('aria-pressed') === 'true', `${n}/${t} publicaciones: «Terminadas» pulsado (aria-pressed)`);
  await p.click('[data-filtro="archivada"]');
  await p.waitForFunction(() => document.querySelectorAll('[data-filtro][aria-pressed="true"]').length === 2);
  const dos = llamadas(estado, 'my_business_offers_page').pop();
  ok(JSON.stringify(dos.p_statuses) === JSON.stringify(['terminada', 'archivada']) && dos.p_live_first === true, `${n}/${t} publicaciones: dos chips a la vez (${JSON.stringify(dos.p_statuses)})`);
  await p.click('[data-filtro="terminada"]');
  await p.click('[data-filtro="archivada"]');
  await p.waitForFunction(() => document.querySelectorAll('[data-filtro][aria-pressed="true"]').length === 0 && document.querySelectorAll('.pub-item').length === 24);
  ok(!llamadas(estado, 'my_business_offers_page').pop().p_statuses, `${n}/${t} publicaciones: sin ninguno pulsado, otra vez todas`);
  const descarga = p.waitForEvent('download');
  await p.click('#csv');
  await descarga;
  ok(llamadas(estado, 'my_business_offers_page').some((a) => a.p_status === 'cualquiera' && a.p_limit === 100), `${n}/${t} publicaciones: el CSV las pide todas, parte a parte`);
  ok(errores.length === 0, `${n}/${t} publicaciones sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

// Una base sin la migración 20261287300000 (prod hasta que Iván la lance):
// la lista de antes, sin romperse.
async function panelPublicacionesBaseVieja(nav, n, t, vp) {
  const { ctx, p, estado, errores } = await contexto(nav, vp, PANEL({
    my_business_offers_page: (a) => (a.p_live_first || a.p_statuses
      ? { __error: { status: 404, code: 'PGRST202', message: 'Could not find the function public.my_business_offers_page(p_business, p_limit, p_live_first, p_status) in the schema cache' } }
      : pagina(PUBS, a)),
  }));
  await p.goto(`${BASE}/panel/publicaciones`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-ver-mas="pubs"]');
  ok(await p.locator('.pub-item').count() === 24, `${n}/${t} base vieja: las 24 primeras, como antes`);
  await p.click('[data-ver-mas="pubs"]');
  await p.waitForFunction(() => document.querySelectorAll('.pub-item').length === 40);
  const seg = llamadas(estado, 'my_business_offers_page').pop();
  ok(!seg.p_live_first && seg.p_before_id === PUBS[23].id, `${n}/${t} base vieja: «Ver más» con el cursor de antes`);
  await p.click('[data-filtro="terminada"]');
  await p.waitForFunction(() => document.querySelector('[data-filtro="terminada"]')?.getAttribute('aria-pressed') === 'true');
  ok(llamadas(estado, 'my_business_offers_page').pop().p_status === 'terminada', `${n}/${t} base vieja: un chip, su estado de antes`);
  ok(errores.length === 0, `${n}/${t} base vieja sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

// «En pausa» aparte de «Borradores» (P-5, migración 20261299804400 de la app):
// solo si los recuentos lo separan; con una base de antes, todo en
// «Borradores» y con `borrador`, como la app 0.1.15.
async function panelEnPausa(nav, n, t, vp) {
  for (const separa of [true, false]) {
    const que = separa ? 'en pausa' : 'en pausa, base de antes';
    const { ctx, p, estado, errores } = await contexto(nav, vp, PANEL({
      my_business_offer_counts: { total: 45, todas: 45, activa: 37, activas: 37, terminada: 3, borrador: 5, ...(separa ? { pausada: 2, sin_publicar: 3 } : {}) },
    }));
    const pedidos = () => llamadas(estado, 'my_business_offers_page').map((a) => JSON.stringify(a.p_statuses || null));
    await p.goto(`${BASE}/panel/publicaciones?estado=borrador`, { waitUntil: 'networkidle' });
    await p.waitForSelector('[data-filtro="borrador"]');
    ok(pedidos().includes(separa ? '["sin_publicar"]' : '["borrador"]') && !(separa && pedidos().includes('["borrador"]')),
      `${n}/${t} ${que}: «?estado=borrador» pide los suyos (${pedidos()})`);
    const chips = (await p.locator('#filtroArch').innerText()).replace(/\s+/g, ' ');
    ok(separa ? /Borradores 3/.test(chips) && /En pausa 2/.test(chips) : /Borradores 5/.test(chips) && !/En pausa/.test(chips), `${n}/${t} ${que}: los chips (${chips.trim()})`);
    await p.click('[data-filtro="borrador"]');
    if (separa) {
      await p.waitForSelector('[data-filtro="borrador"][aria-pressed="false"]');
      await p.click('[data-filtro="pausada"]');
      await p.waitForSelector('[data-filtro="pausada"][aria-pressed="true"]');
      ok(pedidos().pop() === '["pausada"]', `${n}/${t} ${que}: el chip pide las suyas (${pedidos().pop()})`);
      await p.screenshot({ path: `${OUT}/web-panel-en-pausa-${n}-${t}.png`, fullPage: false });
    }
    // Sin nada a medias: WebKit cuenta como error lo que corta el cambio de página.
    await p.waitForLoadState('networkidle');
    await p.waitForTimeout(500);
    await p.goto(`${BASE}/panel/publicar`, { waitUntil: 'networkidle' });
    await p.waitForSelector('a.pub-fila[href="/panel/publicaciones"]');
    const resumen = await p.locator('a.pub-fila[href="/panel/publicaciones"] small').innerText();
    ok(resumen === (separa ? '37 activas · 3 borradores · En pausa 2' : '37 activas · 5 borradores'), `${n}/${t} ${que}: el resumen de Publicar (${resumen})`);
    ok(errores.length === 0, `${n}/${t} ${que}: sin errores JS ${errores.join(' | ')}`);
    await ctx.close();
  }
}

async function panelCalendario(nav, n, t, vp) {
  const { ctx, p, estado, errores } = await contexto(nav, vp, PANEL({
    my_business_offers_range: () => PUBS.slice(0, 3).map((o) => ({ ...o, redeem_start_at: new Date().toISOString() })),
    my_business_offer_next_day: null,
  }));
  await p.goto(`${BASE}/panel/calendario`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.cal-mes');
  const r = llamadas(estado, 'my_business_offers_range')[0];
  ok(r && /^\d{4}-\d{2}-01$/.test(r.p_from), `${n}/${t} calendario: pide el mes (${r && r.p_from}–${r && r.p_to})`);
  await p.click('[data-mes="1"]');
  await p.waitForTimeout(500);
  ok(llamadas(estado, 'my_business_offers_range').length === 2, `${n}/${t} calendario: el mes siguiente, al ir a él`);
  ok(errores.length === 0, `${n}/${t} calendario sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

const RESENAS = Array.from({ length: 30 }, (_, i) => ({ id: uuid(100 + i), rating: 1 + (i % 5), comment: `Reseña ${i + 1}`, created_at: hace(i + 1), user_id: uuid(900), display_name: 'Ana', reply: i % 2 ? 'Gracias' : null }));
async function panelResenas(nav, n, t, vp) {
  const { ctx, p, estado, errores } = await contexto(nav, vp, PANEL({
    business_reviews: (a) => pagina(RESENAS, a),
    business_review_summary: { count: 120, avg: 4.2, unanswered: 35 },
  }));
  await p.goto(`${BASE}/panel/resenas`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.resumen-resenas');
  const v = await p.locator('.resumen-resenas').innerText();
  ok(/4,2 de media · 120 reseñas/.test(v) && /35 sin responder/.test(v), `${n}/${t} reseñas: media y «sin responder» de la base (${v.replace(/\s+/g, ' ')})`);
  ok(await p.locator('#resenasLista > article').count() === 20, `${n}/${t} reseñas: las 20 primeras`);
  await p.click('[data-ver-mas="resenas"]');
  await p.waitForFunction(() => document.querySelectorAll('#resenasLista > article').length === 30);
  ok(llamadas(estado, 'business_reviews').pop().p_before_id === RESENAS[19].id, `${n}/${t} reseñas: «Ver más» con el cursor`);
  await p.screenshot({ path: `${OUT}/web-panel-resenas-${n}-${t}.png`, fullPage: false });
  ok(errores.length === 0, `${n}/${t} reseñas sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

const CANJES = Array.from({ length: 70 }, (_, i) => ({ id: uuid(200 + i), at: hace(i + 1), title: `Canje ${i + 1}`, kind: 'flash_offer', code: 'ABCDEF12', by: 'Marta', seats: 1 }));
async function panelCifras(nav, n, t, vp) {
  const { ctx, p, estado, errores } = await contexto(nav, vp, PANEL({
    business_report: { from: hace(30 * 1440), totals: { views: 10, codes: 70, redeemed: 70 }, redemptions_total: 70, redemptions: CANJES.slice(0, 70), offers: [], daily: [], by_hour: [] },
    business_redemptions_page: (a) => pagina(CANJES, a, 'at'),
  }));
  await p.goto(`${BASE}/panel/informe`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#canjesTabla', { state: 'attached' });
  await p.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
  ok(await p.locator('#canjesTabla tbody tr').count() === 50, `${n}/${t} Cifras: los 50 primeros canjes`);
  await p.click('[data-ver-mas="canjes"]');
  await p.waitForFunction(() => document.querySelectorAll('#canjesTabla tbody tr').length === 70);
  ok(llamadas(estado, 'business_redemptions_page').pop().p_before_id === CANJES[49].id, `${n}/${t} Cifras: «Ver más» con el cursor`);
  ok(await p.locator('.periodo-anos').count() === 0, `${n}/${t} Cifras: sin años de la base (prod sin la migración), sin selector de año`);
  ok(errores.length === 0, `${n}/${t} Cifras sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

// Historial (17-12): Cifras por años, todos los del negocio.
async function panelCifrasAnos(nav, n, t, vp) {
  const { ctx, p, estado, errores } = await contexto(nav, vp, PANEL({
    business_report: (a) => ({ from: a.p_year ? `${a.p_year}-01-01T05:00:00Z` : hace(30 * 1440), until: a.p_year ? `${a.p_year + 1}-01-01T05:00:00Z` : null,
      year: a.p_year || null, years: [2026, 2025, 2024], days: a.p_year ? 365 : 30,
      totals: { views: 10, codes: 70, redeemed: 70 }, redemptions_total: 70, redemptions: CANJES.slice(0, 70), offers: [], daily: [], by_hour: [] }),
    business_redemptions_page: (a) => pagina(CANJES, a, 'at'),
  }));
  await p.goto(`${BASE}/panel/informe`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.periodo-anos');
  ok(await p.locator('.periodo-anos a').count() === 3, `${n}/${t} Cifras: un enlace por año`);
  await p.goto(`${BASE}/panel/informe/2025`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.periodo-anos a[aria-current="true"]');
  ok((await p.locator('.periodo-anos a[aria-current="true"]').innerText()).trim() === '2025', `${n}/${t} Cifras 2025: marcado`);
  ok(llamadas(estado, 'business_report').pop().p_year === 2025, `${n}/${t} Cifras 2025: pide el año a la base`);
  ok(llamadas(estado, 'business_redemptions_page').pop().p_to === '2026-01-01T05:00:00Z', `${n}/${t} Cifras 2025: los canjes, hasta el fin del año`);
  ok(await p.locator('.periodo a[aria-current="true"]').count() === 1, `${n}/${t} Cifras 2025: ningún «N días» marcado`);
  ok(errores.length === 0, `${n}/${t} Cifras por años sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

const ASIST = Array.from({ length: 60 }, (_, i) => ({ id: uuid(300 + i), code: `C0DE${String(i).padStart(4, '0')}`, user_name: i === 7 ? 'Lucía Prueba' : `Persona ${i}`, status: i < 10 ? 'validated' : 'pending', created_at: hace(i), seats: 1 }));
async function panelAsistentes(nav, n, t, vp) {
  const { ctx, p, estado, errores } = await contexto(nav, vp, PANEL({
    offer_attendees: (a) => (a.p_q ? ASIST.filter((x) => x.user_name.toLowerCase().includes(a.p_q.toLowerCase())) : ASIST.slice(a.p_offset, a.p_offset + a.p_limit)),
    offer_attendees_summary: { codes: 60, codes_in: 10, people: 60, people_in: 10 },
  }));
  await p.goto(`${BASE}/panel/asistentes/${PUBS[0].id}`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#q');
  ok(/10 de 60 han entrado · 10 de 60 personas/.test(await p.locator('#view').innerText()), `${n}/${t} asistentes: las cuentas de la base`);
  ok(await p.locator('#list tbody tr').count() === 50, `${n}/${t} asistentes: los 50 primeros`);
  await p.fill('#q', 'lucía');
  await p.waitForFunction(() => document.querySelectorAll('#list tbody tr').length === 1);
  ok(llamadas(estado, 'offer_attendees').pop().p_q === 'lucía', `${n}/${t} asistentes: la búsqueda va a la base`);
  ok(errores.length === 0, `${n}/${t} asistentes sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

const CUENTA = (x = {}) => ({ my_consents: { terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true }, my_businesses: [], ...x });
async function cuentaAvisos(nav, n, t, vp) {
  const { ctx, p, estado, errores } = await contexto(nav, vp, CUENTA({ mark_notifications_read: null }));
  await p.goto(`${BASE}/cuenta/notificaciones`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-ver-mas="avisos"]');
  ok(await p.locator('#avisos .aviso').count() === 30, `${n}/${t} notificaciones: las 30 primeras`);
  await p.click('[data-ver-mas="avisos"]');
  await p.waitForFunction(() => document.querySelectorAll('#avisos .aviso').length === 45);
  ok(llamadas(estado, 'notifications').some((q) => /created_at\.lt\./.test(q.or || '')), `${n}/${t} notificaciones: «Ver más» con el cursor`);
  await p.screenshot({ path: `${OUT}/web-cuenta-notificaciones-${n}-${t}.png`, fullPage: false });
  ok(errores.length === 0, `${n}/${t} notificaciones sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

const CODIGOS = Array.from({ length: 70 }, (_, i) => ({ id: uuid(400 + i), offer_id: uuid(1), offer_title: `Plan ${i + 1}`, business_id: BIZ, business_name: 'Bar Sonda', status: 'validated', code: 'ABCD1234', created_at: hace(i + 10), validated_at: hace(i + 5), expires_at: hace(i), seats: 1 }));
async function cuentaCodigos(nav, n, t, vp) {
  const { ctx, p, estado, errores } = await contexto(nav, vp, CUENTA({
    my_redemptions: (a) => CODIGOS.slice(a.p_offset || 0, (a.p_offset || 0) + (a.p_limit || 50)),
    my_birthday_gifts: [], my_loyalty_gifts: [], my_stamp_rewards: [], my_passes: [], my_queue_turns: [], my_spot_gifts: [],
  }));
  await p.goto(`${BASE}/cuenta/codigos`, { waitUntil: 'networkidle' });
  await p.waitForSelector('[data-ver-mas="codigos"]');
  const antes = await p.locator('#codigosPasados > *').count();
  await p.click('[data-ver-mas="codigos"]');
  await p.waitForFunction((a) => document.querySelectorAll('#codigosPasados > *').length > a, antes);
  ok(llamadas(estado, 'my_redemptions').some((a) => a.p_offset === 50), `${n}/${t} Tus códigos: «Ver más» pide los siguientes (${antes} → ${await p.locator('#codigosPasados > *').count()})`);
  ok(errores.length === 0, `${n}/${t} Tus códigos sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

// Historial (17-12): todos los premios de sellos, de 50 en 50.
const PREMIOS = Array.from({ length: 70 }, (_, i) => ({ id: uuid(450 + i), card_id: uuid(2), business_id: BIZ, business_name: 'Bar Sonda', reward: `Premio ${i + 1}`, status: 'validated', code: 'ABCD1234', created_at: hace(i + 10), validated_at: hace(i + 5), expires_at: hace(i) }));
async function cuentaPremios(nav, n, t, vp) {
  const { ctx, p, estado, errores } = await contexto(nav, vp, CUENTA({
    my_redemptions: [], my_birthday_gifts: [], my_loyalty_gifts: [], my_passes: [], my_queue_turns: [], my_spot_gifts: [],
    my_stamp_rewards: (a) => pagina(PREMIOS, { ...a, p_limit: a.p_limit || 50 }, 'validated_at'),
  }));
  await p.goto(`${BASE}/cuenta/codigos`, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
  await p.waitForSelector('[data-ver-mas="premios"]');
  ok(await p.locator('#codigosPremios > *').count() === 50, `${n}/${t} premios de sellos: los 50 primeros`);
  await p.click('[data-ver-mas="premios"]');
  await p.waitForFunction(() => document.querySelectorAll('#codigosPremios > *').length === 70);
  ok(llamadas(estado, 'my_stamp_rewards').pop().p_before_id === PREMIOS[49].id, `${n}/${t} premios de sellos: «Ver más» con el cursor`);
  ok(await p.locator('[data-ver-mas="premios"]').count() === 0, `${n}/${t} premios de sellos: sin más, sin botón`);
  ok(errores.length === 0, `${n}/${t} premios de sellos sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

// Historial (17-12), tanda 5: lo de un negocio que ya no está, con su nombre y sin enlace.
async function cuentaNegocioBorrado(nav, n, t, vp) {
  const ido = { business_id: BIZ, business_name: 'Bar Cerrado', business_gone: true, offer_gone: true };
  const { ctx, p, errores } = await contexto(nav, vp, CUENTA({
    my_redemptions: (a) => ((a.p_offset || 0) ? [] : [
      { ...ido, id: uuid(1500), offer_id: uuid(1501), offer_title: 'Plan validado', status: 'validated', code: 'ABCD1234', created_at: hace(30), validated_at: hace(29), expires_at: hace(20), seats: 1 },
      { ...ido, id: uuid(1502), offer_id: uuid(1503), offer_title: 'Plan anulado', status: 'cancelled', cancelled_by: 'system', code: 'ABCD1235', created_at: hace(40), expires_at: hace(39), seats: 1 },
    ]),
    my_birthday_gifts: [{ ...ido, id: uuid(1504), gift: 'Postre', status: 'expired', created_at: hace(50), expires_at: hace(10) }],
    my_loyalty_gifts: [], my_passes: [], my_queue_turns: [], my_spot_gifts: [],
    my_stamp_rewards: [{ ...ido, id: uuid(1505), card_id: uuid(1506), card_name: 'Tarjeta', reward: 'Café', status: 'validated', created_at: hace(60), validated_at: hace(59), expires_at: hace(1) }],
  }));
  await p.goto(`${BASE}/cuenta/codigos`, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
  await p.waitForFunction(() => document.querySelector('#view')?.innerText.includes('Plan anulado'));
  const v = await p.locator('#view').innerText();
  ok((v.match(/Bar Cerrado \(ya no está en Klendar\)/g) || []).length >= 4, `${n}/${t} negocio borrado: con su nombre y «(ya no está en Klendar)»`);
  ok(await p.locator(`a[href="/cuenta/recibo/${uuid(1500)}"]`).count() === 1, `${n}/${t} negocio borrado: el recibo, sí`);
  ok(await p.locator(`a[href*="${uuid(1503)}"]`).count() === 0, `${n}/${t} negocio borrado: sin enlace a la publicación`);
  ok(errores.length === 0, `${n}/${t} negocio borrado sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

// Historial (17-12): lo ahorrado entero (los 200 de `my_savings` y el resto por partes).
const AHORROS = Array.from({ length: 230 }, (_, i) => ({ redemption_id: uuid(1000 + i), offer_id: null, offer_title: `Oferta ${i + 1}`, business_name: 'Bar Sonda', validated_at: hace(i * 1440 + 5), saved_cents: 100, seats: 1, time_zone: 'Europe/Madrid' }));
async function cuentaAhorro(nav, n, t, vp) {
  const { ctx, p, estado, errores } = await contexto(nav, vp, CUENTA({
    my_savings: { total_cents: 23000, month_cents: 100, unpriced: 0, items: AHORROS.slice(0, 200) },
    my_savings_items: (a) => { const i = AHORROS.findIndex((x) => x.redemption_id === a.p_before_id) + 1; return AHORROS.slice(i, i + a.p_limit); },
  }));
  await p.goto(`${BASE}/cuenta/ahorro`, { waitUntil: 'networkidle' });
  await p.waitForSelector('#ahorroMas');
  ok(await p.locator('#ahorroLista > *').count() === 200, `${n}/${t} ahorro: los 200 primeros`);
  await p.click('#ahorroMas');
  await p.waitForFunction(() => document.querySelectorAll('#ahorroLista > *').length === 230);
  ok(llamadas(estado, 'my_savings_items').pop().p_before_id === AHORROS[199].redemption_id, `${n}/${t} ahorro: «Ver más» con el cursor`);
  ok(await p.locator('#ahorroMas').count() === 0, `${n}/${t} ahorro: sin más, sin botón`);
  ok(/Oferta 230/.test(await p.locator('#ahorroLista').innerText()), `${n}/${t} ahorro: hasta el más antiguo`);
  ok(errores.length === 0, `${n}/${t} ahorro sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

// ── La ficha pública, con las Functions de verdad ───────────────────────────
function supabaseFicha() {
  return createServer((req, res) => {
    // Con CORS, como Supabase: la ficha pide desde el navegador la cola y los
    // encargos (assets/cola-ficha.js, assets/encargo-ficha.js) a esta base, y
    // sin estas cabeceras WebKit lo cuenta como error de la página.
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
    const url = new URL(req.url, 'http://x');
    let cuerpo = '';
    req.on('data', (c) => { cuerpo += c; });
    req.on('end', () => {
      const json = (b) => { res.writeHead(200, { 'content-type': 'application/json', ...cors }); res.end(JSON.stringify(b)); };
      let args = {};
      try { args = JSON.parse(cuerpo || '{}'); } catch { /* */ }
      const f = url.pathname.replace('/rest/v1/rpc/', '');
      if (f === 'business_profile') {
        return json([{ id: args.p_id, name: 'Bar Sonda', city: 'Madrid', address: 'Calle Mayor 1', lat: 40.4, lng: -3.7, is_verified: true, rating: 4.5, ratings: 40, posts: 15,
          member_since: '2026-01-01T00:00:00Z', time_zone: 'Europe/Madrid', social: {} }]);
      }
      if (f === 'business_offer_counts') return json({ flash: 10, events: 50, total: 60 });
      if (f === 'business_offers_page') {
        const todas = Array.from({ length: 60 }, (_, i) => ({ id: uuid(600 + i), business_id: BIZ, business_name: 'Bar Sonda', kind: i < 10 ? 'flash_offer' : 'future_event', title: `Plan ${i + 1}`,
          redeem_start_at: hace(10), redeem_end_at: hace(-120), event_at: hace(-1440 * (i + 1)), images: [], audience: 'all' }));
        return json(todas.slice(args.p_offset || 0, (args.p_offset || 0) + (args.p_limit || 24)));
      }
      if (f === 'business_reviews') return json(Array.from({ length: Math.min(args.p_limit || 12, 40 - (args.p_offset || 0)) }, (_, i) => ({ id: uuid(700 + i), rating: 4, comment: 'Bien', created_at: hace(i), display_name: 'Ana' })));
      if (url.pathname.startsWith('/rest/v1/business_posts')) {
        const lim = Number(url.searchParams.get('limit') || 6);
        const off = Number(url.searchParams.get('offset') || 0);
        return json(Array.from({ length: Math.max(0, Math.min(lim, 15 - off)) }, (_, i) => ({ id: uuid(800 + off + i), body: `Novedad ${off + i + 1}`, created_at: hace(off + i) })));
      }
      if (f === 'resolve_business_slug') return json({ id: BIZ, slug: 'bar-sonda-madrid' });
      return json([]);
    });
  });
}

async function ficha(nav, n, t, vp) {
  // El WebKit de Playwright para Windows se cae («page crashed», siempre) al
  // pulsar un enlace a otra página con la View Transition de site.css
  // (`@view-transition`, 2ed2151); con `goto` no, y sin esa regla tampoco
  // (lo mismo que en crecer_check). Aquí se miran las listas, no el
  // movimiento: en WebKit, con «Reducir movimiento» (sin la transición).
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', reducedMotion: n === 'webkit' ? 'reduce' : 'no-preference' });
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`http://localhost:${FICHA_PORT}/b/bar-sonda-madrid`, { waitUntil: 'networkidle' });
  let v = await p.locator('main').innerText();
  ok(/Página 1\/3/.test(v) && /Ofertas\s*10/.test(v) && /Eventos\s*50/.test(v), `${n}/${t} ficha: chips con los recuentos y «Página 1/3»`);
  ok(await p.locator('.d-body .tj, .d-body [data-o]').count() > 0, `${n}/${t} ficha: con publicaciones`);
  ok(await p.locator('a[href$="?ver=novedades"]').count() === 1 && /Ver todas \(15\)/.test(v), `${n}/${t} ficha: «Ver todas (15)» de las novedades`);
  await p.screenshot({ path: `${OUT}/web-ficha-pagina1-${n}-${t}.png`, fullPage: false });
  await p.click('a[rel="next"]');
  await p.waitForLoadState('networkidle');
  v = await p.locator('main').innerText();
  ok(/Página 2\/3/.test(v) && /\?p=2$/.test(p.url()), `${n}/${t} ficha: «Siguiente» lleva a ?p=2`);
  ok(await p.locator('meta[name="robots"][content*="noindex"]').count() === 1, `${n}/${t} ficha ?p=2: noindex, follow`);
  await p.goto(`http://localhost:${FICHA_PORT}/b/bar-sonda-madrid?ver=novedades`, { waitUntil: 'networkidle' });
  v = await p.locator('main').innerText();
  ok(/Novedades · Bar Sonda/.test(v) && (await p.locator('.novedades article').count()) === 15 && /Volver a la ficha/.test(v), `${n}/${t} ficha ?ver=novedades: la lista entera`);
  await p.screenshot({ path: `${OUT}/web-ficha-novedades-${n}-${t}.png`, fullPage: false });
  ok(errores.length === 0, `${n}/${t} ficha sin errores JS ${errores.join(' | ')}`);
  await ctx.close();
}

const SOLO = process.env.SOLO || '';
let servidorFicha = null;
let falso = null;
if (!SOLO || SOLO.includes('ficha')) {
  falso = supabaseFicha();
  await new Promise((r) => falso.listen(FALSO_PORT, r));
  servidorFicha = await serveDev(FICHA_PORT, { SUPABASE_URL: `http://localhost:${FALSO_PORT}`, SUPABASE_KEY: 'falsa' });
}

const PRUEBAS = { panelResumen, panelPublicaciones, panelPublicacionesBaseVieja, panelEnPausa, panelCalendario, panelResenas, panelCifras, panelCifrasAnos, panelAsistentes, cuentaAvisos, cuentaCodigos, cuentaPremios, cuentaAhorro, cuentaNegocioBorrado, ficha };
for (const [nombre, tipo] of [['chromium', chromium], ['webkit', webkit]]) {
  const nav = await tipo.launch();
  for (const [t, vp] of [['movil', { width: 390, height: 844 }], ['escritorio', { width: 1280, height: 900 }]]) {
    for (const [k, f] of Object.entries(PRUEBAS)) {
      if (SOLO && !SOLO.split(',').includes(k)) continue;
      await f(nav, nombre, t, vp).catch((e) => ok(false, `${nombre}/${t} ${k}: ${e.message.split('\n')[0]}`));
    }
  }
  await nav.close();
}
if (servidorFicha) servidorFicha.kill();
if (servidorPanel) servidorPanel.kill();
if (falso) falso.close();
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
