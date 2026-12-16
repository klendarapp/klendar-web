// La pestaña Cuenta y Ajustes en filas iguales (Iván, 30-11; los cambios 9,
// 10 y 11 de la tanda del 30-11, igual que la app). Con la base simulada
// (tools/_cuenta_simulado.mjs) y Chromium, a 390×844, 768×1024, 1024×768 y
// 1366×1024, sin desplazamiento de lado, en español y en inglés:
//
//  1. La portada: «Tus códigos · Favoritos · Tarjetas y bonos · Notificaciones
//     · Amigos» y en Preferencias «Avísame si… · Lo que sigues (con el total)
//     · Ajustes», sin «Tus datos» ni las filas de series, equipos y artistas;
//     después, «Ideas y sugerencias»: «Sugerencias y mejoras · Pedir un local»
//     (Iván, 3-12; antes, «Pedir un local» iba en Preferencias).
//  2. Ajustes › Privacidad y datos: Tus datos · Ubicación · Personas
//     bloqueadas (con cuántas) · Planes con amigos · Términos y privacidad; los
//     permisos como filas con su interruptor (los de IA, solo cuando tocan) y
//     la nota de los 24 meses al final; sin el botón suelto «Tus datos». Las
//     hojas (idioma, ubicación, planes con amigos, términos): se abren desde
//     abajo en el móvil y en el centro en el escritorio, Esc las cierra y el
//     foco vuelve a la fila. Sesión y cuenta en filas (eliminar, en rojo).
//  3. /cuenta/ajustes/bloqueadas: su pantalla, con «Desbloquear».
//  4. /cuenta/tarjetas: «Tu QR de cliente» arriba, las tarjetas, los bonos en
//     uso y los gastados plegados con «Quitar» y «Quitar todos»; vacío (sin
//     bonos ni tarjetas, también la cuenta de alguien del equipo de un negocio).
//  5. /cuenta/sigues: series, equipos y artistas con su número; vacíos con su
//     línea y sus botones de seguir.
//  6. Las direcciones de antes: /cuenta/sellos?premio=…, /cuenta/series,
//     /cuenta/equipos (también con ?seguir=) y /cuenta/artistas acaban en la
//     nueva, con el apartado a la vista y sin dejar la vieja en «atrás».
//  7. «Tus códigos» sin el QR de cliente ni los bonos.
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/cuenta_ajustes_check.mjs
import { mkdirSync } from 'node:fs';
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesionCuenta } from './_cuenta_simulado.mjs';

const { chromium } = playwright();
const OUT = process.env.OUT || 'tools/out/cuenta_ajustes';
mkdirSync(OUT, { recursive: true });
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };

const ahora = Date.now();
const iso = (h) => new Date(ahora + h * 3600e3).toISOString();
const NEG = '0b000000-0000-4000-8000-0000000c0e01';
const bono = (n, state, extra = {}) => ({
  id: `b0000000-0000-4000-8000-0000000000b${n}`, name: `Bono ${n}`, business_id: NEG, business_name: 'Bar Sonda', business_logo: null, business_slug: null,
  uses_left: state === 'active' ? 3 : 0, uses_total: 10, state, sold_at: iso(-100 * n), expires_at: state === 'expired' ? iso(-5) : iso(500), price_cents: 1200, currency: 'EUR', uses: [], ...extra,
});
const BONOS = [bono(1, 'active'), bono(2, 'active'), bono(3, 'used_up'), bono(4, 'expired', { uses_left: 2 })];
const SERIES = [
  { series_id: 's0000000-0000-4000-8000-000000000001', name: 'Micro abierto', business_id: NEG, business_name: 'Bar Sonda', weekdays: [4], start_time: '21:00', auto_plan: false, next: null },
  { series_id: 's0000000-0000-4000-8000-000000000002', name: 'Jam de jazz', business_id: NEG, business_name: 'Bar Sonda', weekdays: [2], start_time: '22:00', auto_plan: true, next: null },
];
const EQUIPOS = [
  { id: 'a0000000-0000-4000-8000-000000000001', kind: 'athlete', sport: 'motor', name: 'Alonso', full_name: 'Fernando Alonso', context: 'Fórmula 1', next: null },
  { id: 'a0000000-0000-4000-8000-000000000002', kind: 'competition', sport: 'motor', name: 'Fórmula 1', full_name: 'Fórmula 1', competition: 'f1', context: null, next: null },
  { id: 'a0000000-0000-4000-8000-000000000003', kind: 'team', sport: 'football', name: 'Real Madrid', full_name: 'Real Madrid CF', context: 'LaLiga', next: null },
];
const ARTISTAS = [
  { id: 'c0000000-0000-4000-8000-000000000001', name: 'DJ Nano', slug: 'dj-nano', photo_url: null, hidden: false, next: null },
  { id: 'c0000000-0000-4000-8000-000000000002', name: 'Rosalía Sonda', slug: 'rosalia-sonda', photo_url: null, hidden: false, next: null },
];
const CARD = 'c1000000-0000-4000-8000-0000000c0e01';
const COMUN = {
  hide_my_history: { ok: true, at: iso(0) },
  set_marketing_consent: { ok: true }, set_analytics_consent: { ok: true }, set_share_plans: { ok: true }, set_share_plans_together: { ok: true },
  revoke_location_consent: { ok: true }, set_ai_consent: { ok: true }, unblock_user: { ok: true },
  follow_broadcast_team: { ok: true, new: true }, set_broadcast_area: { ok: true, stored: true },
};
const LLENO = {
  ...COMUN,
  my_consents: {
    terms_accepted_at: '2026-01-01T00:00:00Z', terms_version: '2026-09-29', terms_outdated: false, has_display_name: true,
    marketing_consent: false, analytics_consent: true, analytics_consent_at: '2026-10-01T10:00:00Z',
    location_consent_at: '2026-11-03T10:00:00Z', share_plans: true, share_plans_together: true,
  },
  ai_consent_status: { active: true, granted: false },
  my_blocks: {
    blocks: [{ id: 'd0000000-0000-4000-8000-000000000001', name: 'Bea Sonda', since: iso(-300) }, { id: 'd0000000-0000-4000-8000-000000000002', name: 'Carlos Sonda', since: iso(-200) }],
    anonymous: [{ id: 'd0000000-0000-4000-8000-000000000003', business: 'Bar Sonda', since: iso(-100) }],
  },
  my_passes: (a) => (a.p_id ? BONOS.filter((b) => b.id === a.p_id) : a.p_part === 'active' ? BONOS.filter((b) => b.state === 'active')
    : a.p_part === 'done' ? BONOS.filter((b) => b.state !== 'active') : BONOS),
  my_stamp_cards: [{ id: CARD, business_id: NEG, business_name: 'Bar Sonda', name: 'Cafés', goal: 5, card_goal: 5, reward: 'Un café', stamps: 5, pending_code: null, is_active: true, applies_to: 'all' }],
  claim_stamp_reward: { code: 'ABCDEF123456', reward: 'Un café' },
  my_followed_series: SERIES, my_followed_teams: EQUIPOS, my_followed_artists: ARTISTAS,
};
const VACIO = {
  ...COMUN,
  my_blocks: { blocks: [], anonymous: [] }, my_passes: [], my_stamp_cards: [],
  my_followed_series: [], my_followed_teams: [], my_followed_artists: [], my_redemptions: [], my_preorders: [], my_queue_turns: [], my_orders: [],
  my_stamp_rewards: [], my_spot_gifts: [], my_birthday_gifts: [], my_loyalty_gifts: [],
};
// Alguien del equipo de un negocio, sin bonos ni tarjetas suyas.
const EMPLEADO = { ...VACIO, my_businesses: [{ id: NEG, name: 'Bar Sonda', role: 'staff', verification_status: 'verified', is_active: true }] };

const web = await webConDatos({ puerto: Number(process.env.PORT || 9071) });
const nav = await chromium.launch();

const sinLado = (p) => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
async function abre(vp, datos, lang = 'es') {
  const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid', hasTouch: vp.width < 800, isMobile: vp.width < 800 });
  await web.conDatos(ctx);
  await conSesionCuenta(ctx, datos);
  // El idioma elegido en este navegador (conSesionCuenta deja el español).
  // El de la cuenta manda (`profiles.locale`): el mismo, o la página se recarga en el de la cuenta.
  if (lang !== 'es') {
    await ctx.addInitScript((l) => { try { localStorage.setItem('klendar_lang', l); } catch { /* */ } }, lang);
    await ctx.route('**/rest/v1/profiles*', (route) => route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify({ id: 'x', display_name: 'Lucía', locale: lang, birth_date: null, avatar_url: null }) }));
  }
  // Después: así mira cada llamada antes que el Supabase simulado.
  const llamadas = [];
  await ctx.route('**/rest/v1/rpc/**', (route) => {
    try { llamadas.push([route.request().url().split('/rpc/')[1], route.request().postDataJSON() || {}]); } catch { /* */ }
    return route.fallback();
  });
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  return { ctx, p, errores, llamadas };
}
/** Va a una pantalla de «Tu cuenta» y espera a que pinte (sin esqueleto). */
async function ve(p, ruta, sel) {
  await p.goto(`${web.BASE}${ruta}`, { waitUntil: 'load' });
  await p.waitForSelector(sel, { timeout: 20000 });
  await p.waitForTimeout(250);
}
const dir = (p) => { const u = new URL(p.url()); return u.pathname + u.search; };
const conLang = (ruta) => ruta;
const TX = {
  es: { ideas: 'Ideas y sugerencias', sigues: 'Series, equipos y artistas · 7', bloq: '3 personas bloqueadas', tarj: 'Tarjetas y bonos', plegado: 'Gastados y caducados', planes: 'Planes con amigos', lo: 'Lo que sigues',
    sinBonos: 'Aún no tienes bonos. Se compran en el local enseñando tu QR de cliente.', noVa: 'No sales en el «quién va» de tus amigos', siVa: 'Tus amigos ven a qué vas' },
  en: { ideas: 'Ideas and suggestions', sigues: 'Series, teams and artists · 7', bloq: '3 blocked people', tarj: 'Stamp cards and passes', plegado: 'Used up and expired', planes: 'Plans with friends', lo: 'What you follow',
    sinBonos: 'You don’t have any passes yet. You buy them at the venue by showing your customer QR code.', noVa: "You don't appear in your friends' “who's going”", siVa: 'Your friends see what you’re going to' },
};

/** Una hoja abierta: abajo y a lo ancho en el móvil, en el centro en el escritorio; Esc la cierra y el foco vuelve a la fila. */
async function hoja(p, vp, fila, tag, mira) {
  await p.locator(fila).click();
  const dlg = 'dialog.hoja-ajuste[open]';
  await p.waitForSelector(dlg);
  await p.waitForTimeout(350);
  const caja = await p.locator(dlg).boundingBox();
  const hueco = Math.max(vp.height * 0.12, 48);
  ok(caja.y >= hueco - 1, `${tag}: deja el hueco arriba`, JSON.stringify(caja));
  if (vp.width < 600) ok(Math.abs(caja.y + caja.height - vp.height) < 2 && Math.abs(caja.width - vp.width) < 2, `${tag}: hoja desde abajo, a lo ancho`, JSON.stringify(caja));
  else {
    // El centro de lo que se ve (con la barra de desplazamiento del escritorio, unos 15 px).
    const ancho = await p.evaluate(() => document.documentElement.clientWidth);
    ok(Math.abs(caja.x + caja.width / 2 - ancho / 2) < 10 && caja.y + caja.height <= vp.height + 1, `${tag}: en el centro`, JSON.stringify(caja));
  }
  ok(await sinLado(p), `${tag}: sin desplazamiento de lado`);
  if (mira) await mira(p.locator(dlg));
  await p.screenshot({ path: `${OUT}/${tag.replace(/[^\w-]+/g, '-')}.png` });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(150);
  ok(await p.locator(dlg).count() === 0, `${tag}: Esc la cierra`);
  ok(await p.evaluate(() => document.activeElement?.id) === fila.slice(1), `${tag}: el foco vuelve a la fila`);
}

async function lleno(vp, lang) {
  const tag = `${lang} ${vp.width}×${vp.height}`;
  const T = TX[lang];
  const { ctx, p, errores, llamadas } = await abre(vp, LLENO, lang);

  // 1. La portada.
  await ve(p, conLang('/cuenta', lang), '.lista-arriba');
  await p.waitForFunction(() => /\d/.test(document.getElementById('sigues-n')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
  const arriba = await p.locator('.lista-arriba > a').evaluateAll((l) => l.map((a) => a.getAttribute('href')));
  // P10 (A-80, 14-12): «Tus reseñas» al final, como en la app; y detrás,
  // «Grupos y empresas» (R1, C130: tus peticiones de grupo, como la app).
  ok(JSON.stringify(arriba) === JSON.stringify(['/cuenta/codigos', '/cuenta/favoritos', '/cuenta/tarjetas', '/cuenta/notificaciones', '/cuenta/amigos', '/cuenta/resenas', '/cuenta/grupos']), `${tag} portada: las filas de arriba en su orden`, JSON.stringify(arriba));
  ok((await p.locator('a[href="/cuenta/tarjetas"]').innerText()).includes(T.tarj), `${tag} portada: «${T.tarj}»`);
  const prefs = await p.locator('a[href="/cuenta/alertas"]').evaluate((a) => [...a.parentElement.querySelectorAll(':scope > a')].map((x) => x.getAttribute('href')));
  ok(JSON.stringify(prefs) === JSON.stringify(['/cuenta/alertas', '/cuenta/sigues', '/cuenta/ajustes']),
    `${tag} portada: Preferencias = Avísame si… · Lo que sigues · Ajustes`, JSON.stringify(prefs));
  const ideas = await p.locator('#ideas > a').evaluateAll((l) => l.map((a) => a.getAttribute('href')));
  ok(JSON.stringify(ideas) === JSON.stringify(['/cuenta/sugerencias', '/cuenta/pedidos']), `${tag} portada: «${T.ideas}» = Sugerencias y mejoras · Pedir un local`, JSON.stringify(ideas));
  ok((await p.locator('#ideas-t').innerText()).trim() === T.ideas, `${tag} portada: el título «${T.ideas}»`, await p.locator('#ideas-t').innerText());
  ok(await p.evaluate(() => {
    const h = [...document.querySelectorAll('#view h2.seccion-t')].map((x) => x.id || x.textContent.trim());
    return h.indexOf('ideas-t') === h.length - 2;
  }), `${tag} portada: «${T.ideas}» justo antes de «Ayuda»`);
  ok((await p.locator('a[href="/cuenta/sigues"]').innerText()).replace(/\s+/g, ' ').includes(T.sigues), `${tag} portada: «${T.sigues}»`, await p.locator('a[href="/cuenta/sigues"]').innerText());
  ok(await p.locator('#view a[href^="/cuenta/tus-datos"], #view a[href^="/cuenta/series"], #view a[href^="/cuenta/equipos"], #view a[href^="/cuenta/artistas"], #view a[href^="/cuenta/sellos"]').count() === 0,
    `${tag} portada: sin «Tus datos» ni las filas de antes`);
  ok(await sinLado(p), `${tag} portada: sin desplazamiento de lado`);
  await p.screenshot({ path: `${OUT}/portada-${lang}-${vp.width}x${vp.height}.png`, fullPage: true });

  // 2. Ajustes.
  await ve(p, conLang('/cuenta/ajustes', lang), '#privacidad-filas');
  await p.waitForFunction(() => !/…/.test(document.getElementById('bloqueadas-linea')?.textContent || '…'), null, { timeout: 10000 }).catch(() => {});
  const filas = await p.locator('#privacidad-filas > .fila').evaluateAll((l) => l.map((a) => a.id));
  ok(JSON.stringify(filas) === JSON.stringify(['fila-tus-datos', 'fila-ubicacion', 'fila-bloqueadas', 'fila-denuncias', 'fila-planes', 'fila-terminos', 'fila-historial']), `${tag} ajustes: Privacidad en su orden (con «Historial de permisos», P02 · A-176, y «Tus denuncias», P12 · A-173)`, JSON.stringify(filas));
  ok(await p.locator('#fila-tus-datos').getAttribute('href') === '/cuenta/tus-datos' && await p.locator('#fila-bloqueadas').getAttribute('href') === '/cuenta/ajustes/bloqueadas', `${tag} ajustes: Tus datos y Personas bloqueadas, a su pantalla`);
  ok((await p.locator('#bloqueadas-linea').innerText()) === T.bloq, `${tag} ajustes: «${T.bloq}»`, await p.locator('#bloqueadas-linea').innerText());
  ok((await p.locator('#planes-linea').innerText()) === T.siVa, `${tag} ajustes: «${T.siVa}»`);
  ok(await p.locator('#sec-privacidad a.pill, #sec-privacidad dl').count() === 0, `${tag} ajustes: sin el botón suelto «Tus datos» ni la lista de antes`);
  const permisos = await p.locator('#permisos-filas > label.fila.fila-sw:not([hidden])').evaluateAll((l) => l.map((x) => x.querySelector('input.interruptor')?.id));
  ok(JSON.stringify(permisos.slice(0, 2)) === JSON.stringify(['marketing', 'estadisticas']), `${tag} ajustes: los permisos como filas con interruptor`, JSON.stringify(permisos));
  await p.waitForSelector('#dt-ia:not([hidden])', { timeout: 5000 }).catch(() => {});
  ok(permisos.includes('permiso-ia') || await p.locator('#dt-ia:not([hidden]) #permiso-ia').count() === 1, `${tag} ajustes: el permiso del moderador, con el moderador encendido`);
  ok(await p.locator('#dt-ia-foto[hidden]').count() === 1, `${tag} ajustes: el de las fotos, oculto sin haber contestado`);
  ok(await p.locator('#sec-privacidad > p.muted').last().evaluate((x) => /24/.test(x.textContent) && !x.nextElementSibling), `${tag} ajustes: la nota de los 24 meses, al final`);
  // Toda la fila cambia el interruptor.
  await p.locator('label.fila-sw:has(#marketing) .fila-t b').click();
  await p.waitForTimeout(300);
  ok(await p.locator('#marketing').isChecked() && llamadas.some(([f, b]) => f === 'set_marketing_consent' && b.p_value === true), `${tag} ajustes: tocar la fila enciende el interruptor`);
  ok(await p.locator('#salir-todo.fila.fila-btn').count() === 1 && await p.locator('#borrar.fila.fila-btn.peligro-t').count() === 1, `${tag} ajustes: Sesión y cuenta en filas, eliminar en rojo`);
  ok(await p.locator('#fila-idioma').count() === 1 && await p.locator('select#idioma').count() === 0, `${tag} ajustes: el idioma como fila (sin desplegable)`);
  ok(await sinLado(p), `${tag} ajustes: sin desplazamiento de lado`);
  await p.screenshot({ path: `${OUT}/ajustes-${lang}-${vp.width}x${vp.height}.png`, fullPage: true });

  await hoja(p, vp, '#fila-idioma', `${tag} hoja idioma`, async (d) => {
    ok(await d.locator('[data-idioma-elige]').count() === 9, `${tag} hoja idioma: el del móvil y los 8 idiomas`);
  });
  await hoja(p, vp, '#fila-ubicacion', `${tag} hoja ubicación`, async (d) => {
    ok(await d.locator('#sin-ubicacion').count() === 1, `${tag} hoja ubicación: «Dejar de compartir» con posición guardada`);
  });
  await hoja(p, vp, '#fila-planes', `${tag} hoja planes`, async (d) => {
    // EIPD PA-17 (Iván, 9-12): un solo interruptor; el de «juntos» ya no sale.
    ok(await d.locator('label.fila-sw #compartir-planes').isChecked() && await d.locator('#planes-juntos').count() === 0, `${tag} hoja planes: un solo interruptor`);
    await d.locator('label.fila-sw:has(#compartir-planes) .fila-t b').click();
    await p.waitForTimeout(300);
    ok(!(await d.locator('#compartir-planes').isChecked()), `${tag} hoja planes: se apaga`);
    ok(['set_share_plans', 'set_share_plans_together'].every((n) => llamadas.some(([f, x]) => f === n && x.p_value === false)), `${tag} hoja planes: guarda las dos columnas`, JSON.stringify(llamadas.map(([f]) => f)));
    ok((await p.locator('#planes-linea').innerText()) === T.noVa, `${tag} hoja planes: la línea de la fila se pone al día`, await p.locator('#planes-linea').innerText());
  });
  await hoja(p, vp, '#fila-terminos', `${tag} hoja términos`, async (d) => {
    const enl = await d.locator('a.fila').evaluateAll((l) => l.map((a) => [a.getAttribute('href'), a.target]));
    ok(enl.length === 3 && enl.every(([, tg]) => tg === '_blank'), `${tag} hoja términos: los tres textos, en otra pestaña`, JSON.stringify(enl));
  });

  // 3. Personas bloqueadas, su pantalla.
  await ve(p, conLang('/cuenta/ajustes/bloqueadas', lang), '#lista-bloqueadas .bloqueadas');
  ok(await p.locator('.crumbs a').count() === 2 && await p.locator('#lista-bloqueadas [data-desbloquear], #lista-bloqueadas [data-desbloquear-anonima]').count() === 3, `${tag} bloqueadas: su pantalla con migas y «Desbloquear»`);
  ok(await sinLado(p), `${tag} bloqueadas: sin desplazamiento de lado`);
  await p.screenshot({ path: `${OUT}/bloqueadas-${lang}-${vp.width}x${vp.height}.png`, fullPage: true });

  // 4. Tarjetas y bonos.
  await ve(p, conLang('/cuenta/tarjetas', lang), '#ap-bonos');
  ok((await p.locator('h1').innerText()) === T.tarj, `${tag} tarjetas: el título`);
  const orden = await p.locator('#view').evaluate((v) => {
    const qr = v.querySelector('#fila-qr-cliente'); const s = v.querySelector('#ap-sellos'); const b = v.querySelector('#ap-bonos');
    return !!(qr && s && b && (qr.compareDocumentPosition(s) & 4) && (s.compareDocumentPosition(b) & 4));
  });
  ok(orden, `${tag} tarjetas: QR de cliente · tarjetas · bonos`);
  ok(await p.locator('#ap-sellos .sello').count() === 1 && await p.locator('#bonosEnUso .ocard').count() === 2, `${tag} tarjetas: la tarjeta y los 2 bonos en uso`);
  ok(!(await p.locator('#bonosHechos').evaluate((d) => d.open)) && (await p.locator('#bonosHechos > summary').innerText()).includes(T.plegado), `${tag} tarjetas: «${T.plegado}» plegado`);
  await p.locator('#bonosHechos > summary').click();
  ok(await p.locator('#bonosHechos .quitable [data-quitar]').count() === 2 && await p.locator('#bonosHechos [data-quitar-todos="passes"]').count() === 1, `${tag} tarjetas: «Quitar» en cada gastado y «Quitar todos»`);
  ok(await sinLado(p), `${tag} tarjetas: sin desplazamiento de lado`);
  await p.screenshot({ path: `${OUT}/tarjetas-${lang}-${vp.width}x${vp.height}.png`, fullPage: true });

  // 5. Lo que sigues.
  await ve(p, conLang('/cuenta/sigues', lang), '#ap-artistas');
  const ap = await p.locator('section.apartado').evaluateAll((l) => l.map((s) => [s.id, s.querySelector('h2').textContent.replace(/\s+/g, ' ').trim()]));
  ok(ap.map((x) => x[0]).join() === 'ap-series,ap-equipos,ap-artistas' && /· 2$/.test(ap[0][1]) && /· 3$/.test(ap[1][1]) && /· 2$/.test(ap[2][1]), `${tag} sigues: los tres apartados con su número`, JSON.stringify(ap));
  ok(await p.locator('#ap-series .serie').count() === 2 && await p.locator('#ap-equipos .equipo').count() === 3 && await p.locator('#ap-artistas .artista').count() === 2, `${tag} sigues: las listas de siempre`);
  ok(await p.locator('#ap-equipos [data-seguir-equipo]').count() === 1 && await p.locator('#ap-artistas [data-seguir-artista]').count() === 1, `${tag} sigues: «Seguir» de equipos y de artistas`);
  ok(await sinLado(p), `${tag} sigues: sin desplazamiento de lado`);
  await p.screenshot({ path: `${OUT}/sigues-${lang}-${vp.width}x${vp.height}.png`, fullPage: true });

  // 6. Las direcciones de antes.
  for (const [vieja, nueva] of [
    [`/cuenta/sellos?premio=${CARD}`, `/cuenta/tarjetas?premio=${CARD}`],
    ['/cuenta/series', '/cuenta/sigues?apartado=series'],
    ['/cuenta/equipos', '/cuenta/sigues?apartado=equipos'],
    ['/cuenta/artistas', '/cuenta/sigues?apartado=artistas'],
  ]) {
    await p.goto(`${web.BASE}${conLang('/cuenta', lang)}`, { waitUntil: 'load' });
    await p.waitForSelector('.lista-arriba');
    // Como un enlace de dentro: otra entrada en el historial y `popstate`.
    const antes = await p.evaluate((u) => { history.pushState(null, '', u); const n = history.length; dispatchEvent(new PopStateEvent('popstate')); return n; }, conLang(vieja, lang));
    await p.waitForFunction((n) => location.pathname + location.search !== n, conLang(vieja, lang), { timeout: 10000 }).catch(() => {});
    await p.waitForTimeout(400);
    ok(dir(p) === conLang(nueva, lang), `${tag} ${vieja} → ${nueva}`, dir(p));
    ok(await p.evaluate(() => history.length) === antes, `${tag} ${vieja}: sin dejar la vieja en «atrás»`);
    if (vieja.includes('premio')) {
      await p.waitForSelector('.ticket .qr', { timeout: 10000 }).catch(() => {});
      ok(await p.locator('.ticket .qr').count() === 1 && await p.locator('.crumbs a[href="/cuenta/tarjetas"]').count() === 1, `${tag} ?premio=: el QR del premio, con migas a «Tarjetas y bonos»`);
    } else {
      const id = `#ap-${nueva.split('=')[1]}`;
      await p.waitForSelector(id);
      await p.waitForTimeout(200);
      const r = await p.locator(id).evaluate((s) => { const b = s.getBoundingClientRect(); return [Math.round(b.top), innerHeight, scrollY]; });
      ok(r[0] >= -1 && r[0] < r[1], `${tag} ${vieja}: el apartado, a la vista`, JSON.stringify(r));
    }
    await p.goBack();
    await p.waitForTimeout(300);
    ok(new URL(p.url()).pathname === '/cuenta', `${tag} ${vieja}: «atrás» vuelve a la portada`, p.url());
  }

  // 7. Tus códigos: sin QR de cliente ni bonos.
  await ve(p, conLang('/cuenta/codigos', lang), '.pl-titulo');
  ok(await p.locator('#view a[href="/cuenta/qr-cliente"], #view a[href^="/cuenta/bono/"], #codigosBonos').count() === 0, `${tag} códigos: sin QR de cliente ni bonos`);

  ok(!errores.length, `${tag}: sin errores`, errores.join(' | '));
  await ctx.close();
}

async function vacio(vp, lang, quien, datos) {
  const tag = `${lang} ${vp.width}×${vp.height} ${quien}`;
  const T = TX[lang];
  const { ctx, p, errores } = await abre(vp, datos, lang);
  await ve(p, conLang('/cuenta/tarjetas', lang), '#ap-bonos');
  ok(await p.locator('#fila-qr-cliente').count() === 1, `${tag} tarjetas: el QR de cliente también sin nada`);
  ok(await p.locator('#ap-sellos .apartado-vacio').count() === 1 && await p.locator('#ap-sellos .sello').count() === 0, `${tag} tarjetas: sin tarjetas, cómo funcionan`);
  ok((await p.locator('#ap-bonos .apartado-vacio').innerText()) === T.sinBonos, `${tag} tarjetas: «${T.sinBonos.slice(0, 24)}…»`);
  ok(await p.locator('#bonosHechos').count() === 0, `${tag} tarjetas: sin plegados`);
  ok(await sinLado(p), `${tag} tarjetas: sin desplazamiento de lado`);
  await p.screenshot({ path: `${OUT}/tarjetas-vacio-${quien}-${lang}-${vp.width}x${vp.height}.png`, fullPage: true });

  await ve(p, conLang('/cuenta/sigues', lang), '#ap-artistas');
  const ap = await p.locator('section.apartado h2').allInnerTexts();
  ok(ap.length === 3 && ap.every((x) => /· 0$/.test(x.replace(/\s+/g, ' ').trim())), `${tag} sigues: los tres con 0`, JSON.stringify(ap));
  ok(await p.locator('section.apartado .apartado-vacio').count() === 3, `${tag} sigues: cada uno con su línea de cómo seguir`);
  ok(await p.locator('#ap-equipos [data-seguir-equipo]').count() === 1 && await p.locator('#ap-artistas [data-seguir-artista]').count() === 1, `${tag} sigues: con sus botones de seguir`);
  ok(await sinLado(p), `${tag} sigues: sin desplazamiento de lado`);
  await p.screenshot({ path: `${OUT}/sigues-vacio-${quien}-${lang}-${vp.width}x${vp.height}.png`, fullPage: true });

  await ve(p, conLang('/cuenta', lang), '.lista-arriba');
  await p.waitForFunction(() => /\d/.test(document.getElementById('sigues-n')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
  ok(/· 0/.test(await p.locator('a[href="/cuenta/sigues"]').innerText()), `${tag} portada: «· 0»`);

  await ve(p, conLang('/cuenta/codigos', lang), '.vacio');
  const botones = await p.locator('.vacio .vacio-botones a').evaluateAll((l) => l.map((a) => a.getAttribute('href')));
  ok(botones.length === 1 && !botones.includes('/cuenta/qr-cliente'), `${tag} códigos vacío: solo «Ver ofertas»`, JSON.stringify(botones));
  ok(!errores.length, `${tag}: sin errores`, errores.join(' | '));
  await ctx.close();
}

/** `/cuenta/equipos?seguir=…` de la web pública sin la marca: se pregunta, se sigue y queda en «Lo que sigues». */
async function seguirDesdeFuera(vp) {
  const { ctx, p, errores, llamadas } = await abre(vp, { ...VACIO, my_followed_teams: [] });
  const id = EQUIPOS[2].id;
  await p.goto(`${web.BASE}/cuenta/equipos?seguir=${id}&nombre=Real%20Madrid`, { waitUntil: 'load' });
  await p.waitForSelector('#confirmaEnlace', { timeout: 15000 });
  ok(new URL(p.url()).pathname === '/cuenta/sigues' && new URL(p.url()).searchParams.get('seguir') === id, 'seguir desde fuera: en «Lo que sigues» con lo que traía', dir(p));
  await p.locator('#confirmaEnlace').click();
  await p.waitForSelector('#ap-equipos');
  ok(llamadas.some(([f, b]) => f === 'follow_broadcast_team' && b.p_team === id), 'seguir desde fuera: sigue al equipo');
  ok(dir(p) === '/cuenta/sigues?apartado=equipos', 'seguir desde fuera: se quita de la dirección', dir(p));
  ok(!errores.length, 'seguir desde fuera: sin errores', errores.join(' | '));
  await ctx.close();
}

const ANCHOS = (process.env.ANCHOS || '390x844,768x1024,1024x768,1366x1024').split(',').map((x) => { const [width, height] = x.split('x').map(Number); return { width, height }; });
for (const vp of ANCHOS) {
  for (const lang of ['es', 'en']) {
    await lleno(vp, lang);
    await vacio(vp, lang, 'nada', VACIO);
  }
  await vacio(vp, 'es', 'empleado', EMPLEADO);
}
await seguirDesdeFuera(ANCHOS[0]);

await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
