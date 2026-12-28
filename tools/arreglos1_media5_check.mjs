// Revisión de casos del 3-12, prioridad Media, tanda 5 (RUNBOOK de la app,
// «Tanda 5»), en el panel con un Supabase de mentira (no toca dev ni prod ni
// llama a ninguna IA):
//
//   A72  una foto con varias cosas (`photo-fill` con `events`): la lista de
//        «Rellenar desde un enlace», «Evento 1 de 3» y la foto para usarla de
//        imagen; con una sola, al formulario como siempre;
//   A73  el formulario dice «no se verá» si ese día está cerrado («Cerrado
//        por hoy», «Días cerrados») y Hoy marca «Oculta: estás cerrado» con
//        hoy en «Días cerrados»;
//   A74  el calendario tacha los días cerrados y lo dice encima de «Publicar
//        este día»;
//   A75  «Antes de cerrar» pregunta «¿Abres hoy?» con `closed_today`, y
//        «Seguir igualmente» lo quita; sin él, nada;
//   A76  con varios locales, «Nueva oferta · Bar Tanda»;
//   A77  rechazado: Publicar enseña el aviso y no deja crear.
//
//   PW=<ruta a playwright> node tools/arreglos1_media5_check.mjs
import { playwright, REF, SUPA, realtimeMudo, servidorSeguro } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';

let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLA:', m); } else console.log('ok:', m); };

const { chromium } = playwright();
const web = process.env.BASE ? null : await webConDatos({ puerto: Number(process.env.PORT || 8857) });
const BASE = process.env.BASE || web.BASE;
await servidorSeguro(BASE);
const U = '0e7717e0-0000-4000-8000-00000000a5a0';
const BIZ = 'b1000000-0000-4000-8000-00000000a5a0';
const BIZ2 = 'b1000000-0000-4000-8000-00000000a5a1';
const CATS = [
  { id: 'c0000000-0000-4000-8000-000000000001', slug: 'music', names: { es: 'Música', en: 'Music' }, position: 1 },
  { id: 'c0000000-0000-4000-8000-000000000002', slug: 'bar', names: { es: 'Bares', en: 'Bars' }, position: 2 },
];
// Un JPEG de 1×1 de verdad: el navegador lo abre y lo reduce.
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const FOTO = { name: 'cartel.jpg', mimeType: 'image/jpeg', buffer: JPG };

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
  sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal2',
  amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
})}.firma`;
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'media5.prueba@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const sesion = () => JSON.stringify({ access_token: jwt(), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER });

// Fechas en Madrid: hoy y dentro de n días.
const diaMadrid = (n = 0) => {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const d = new Date(`${p}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const ev = (x) => ({
  injection: false, kind: 'future_event', title: '', description: '', price_cents: null, prior_price_cents: null, discount: null,
  start: null, end: null, repeat: null, category_id: null, category_name: null, doubts: [], no_code: false,
  venue_name: '', venue_address: '', image_url: null, ...x,
});
const PROGRAMA = [
  ev({ title: 'Jazz con Ana Trío', start: `${diaMadrid(9)}T21:00` }),
  ev({ title: 'Flamenco en directo', start: `${diaMadrid(16)}T22:00`, price_cents: 1000 }),
  ev({ title: 'Karaoke', start: `${diaMadrid(23)}T22:00` }),
];

function supabaseFalso(estado) {
  return async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname;
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    let body = {};
    try { body = req.postDataJSON() || {}; } catch { /* sin cuerpo */ }
    if (p.startsWith('/auth/v1/user')) return json(USER);
    if (p.startsWith('/auth/v1/')) return json({});
    if (p === '/functions/v1/photo-fill') { estado.fotos.push(body); return json(estado.foto()); }
    if (p.startsWith('/functions/')) return json({ ok: true });
    if (p.startsWith('/rest/v1/rpc/')) {
      const fn = p.slice('/rest/v1/rpc/'.length);
      estado.llamadas.push([fn, body]);
      const r = estado.rpc[fn];
      if (r !== undefined) return json(typeof r === 'function' ? r(body) : r);
      return json(null);
    }
    if (p.startsWith('/rest/v1/categories')) return json(CATS);
    if (p.startsWith('/rest/v1/offers')) {
      if (req.method() === 'POST') { estado.insertadas.push(body); return json({ id: 'x' }, 201); }
      return json([]);
    }
    if (p.startsWith('/rest/v1/businesses')) {
      return json([{ id: BIZ, time_zone: 'Europe/Madrid', category_id: CATS[1].id, logo_url: null, cover_image_url: null, gallery: [], opening_hours: null, menu_url: null, menu_images: [], created_at: '2026-01-01T00:00:00Z' }]);
    }
    if (p.startsWith('/rest/v1/')) return json([]);
    return json({});
  };
}

const NEGOCIO = (x = {}) => ({ id: BIZ, name: 'Bar Tanda', role: 'owner', verification_status: 'verified', is_active: true, time_zone: 'Europe/Madrid', city: 'Málaga', ...x });

async function contexto(nav, { rpc = {}, foto = () => ({ ok: true, kind: 'offer', read: PROGRAMA[0], left: 8 }), negocios = [NEGOCIO()] } = {}) {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.addInitScript(([k, v]) => {
    try { localStorage.setItem(k, v); localStorage.setItem('klendar_lang', 'es'); } catch { /* */ }
  }, [`sb-${REF}-auth-token`, sesion()]);
  const estado = { llamadas: [], insertadas: [], fotos: [], rpc: {}, foto };
  Object.assign(estado.rpc, {
    my_consents: { terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true },
    my_businesses: negocios,
    business_is_organizer: false,
    my_entity_application: { entity_kind: null, can_apply: true, why: null, application: null },
    my_subscription: { plan_slug: 'standard', plan_names: { es: 'Klendar', en: 'Klendar' }, status: 'active', period_end: '2027-01-01T00:00:00Z',
      payment_method: 'transfer', price_cents: 1990, active_offers: 0, max_active_offers: null, has_analytics: true,
      billing: { enabled: true, blocked: false, hold: null, block_soon: false, block_kind: null } },
    my_business_offer_counts: { total: 1, todas: 1, activa: 1 },
    my_business_offers: [],
    my_business_offers_range: [],
    my_business_offer_next_day: null,
    business_tools_overview: { ok: true, can_edit: true, team: { members: 1 }, series: { rules_active: 0 } },
    business_closures: [],
    photo_fill_status: { available: true, consent: true, asked: true, offer_left: 10, menu_left: 12, max_menu_photos: 6 },
    link_fill_status: { available: false, consent: false, asked: false },
    business_today: { day: diaMadrid(), manager: true, validated: 0, views: 0, today: [], next: [], recent: [] },
    my_blocks: [],
  }, rpc);
  await ctx.route(`${SUPA}/**`, supabaseFalso(estado));
  await realtimeMudo(ctx);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  p.setDefaultTimeout(15000);
  return { ctx, p, estado, errores };
}

const leeFoto = async (p) => {
  await p.waitForSelector('#fotoCta');
  await p.click('#fotoCta');
  await p.waitForSelector('#fotoFuentes:not([hidden])');
  await p.locator('#fotoFuentes input[type=file]').last().setInputFiles(FOTO);
};

const nav = await chromium.launch();
try {
  // ── A72: un cartel con el programa del mes ─────────────────────────────
  {
    const { ctx, p, estado, errores } = await contexto(nav, {
      foto: () => ({ ok: true, kind: 'offer', read: PROGRAMA[0], events: PROGRAMA, left: 8 }),
    });
    await p.goto(`${BASE}/panel/publicaciones/nuevo-evento`, { waitUntil: 'networkidle' });
    await leeFoto(p);
    await p.waitForSelector('#modal[open] [name=e0]');
    const lista = await p.locator('#modal').innerText();
    ok(/3 eventos encontrados/.test(lista), 'A72: la foto con tres cosas abre la lista («3 eventos encontrados»)');
    ok(await p.locator('#modal input[type=checkbox]:checked').count() === 3, 'A72: todas marcadas');
    await p.click('#modal button[type=submit]');
    await p.waitForSelector('.foto-hecho');
    ok(await p.inputValue('[name=title]') === PROGRAMA[0].title, 'A72: el primero, en el formulario');
    const aviso = await p.locator('.foto-hecho').innerText();
    ok(/Evento 1 de 3/.test(aviso) && /Saltar este/.test(aviso), 'A72: «Evento 1 de 3» y «Saltar este»');
    ok(/Rellenado desde tu foto/.test(aviso), 'A72: dice que viene de la foto');
    ok(await p.locator('#fotoImagen').count() === 1, 'A72: «Usar la foto como imagen»');
    await p.click('#fotoSaltar');
    await p.waitForFunction(() => location.search.includes('cola=2'));
    await p.waitForFunction(() => /Evento 2 de 3/.test(document.querySelector('.foto-hecho')?.innerText || ''), null, { timeout: 8000 }).catch(() => {});
    ok(await p.inputValue('[name=title]') === PROGRAMA[1].title, 'A72: saltar: el segundo, ya relleno');
    ok(await p.locator('#fotoImagen').count() === 1, 'A72: el segundo también puede usar la foto del cartel');
    ok(estado.insertadas.length === 0, 'A72: no publica nada solo');
    ok(estado.fotos.length === 1, 'A72: una sola lectura');
    ok(!errores.length, `A72 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  {
    // Una sola cosa (o una función de antes, sin `events`): al formulario, como siempre.
    const { ctx, p, errores } = await contexto(nav);
    await p.goto(`${BASE}/panel/publicaciones/nuevo-evento`, { waitUntil: 'networkidle' });
    await leeFoto(p);
    await p.waitForSelector('.foto-hecho');
    ok(await p.locator('#modal[open]').count() === 0, 'A72: con una, sin lista');
    ok(await p.inputValue('[name=title]') === PROGRAMA[0].title && !/Evento 1 de/.test(await p.locator('.foto-hecho').innerText()), 'A72: con una, al formulario sin «Evento 1 de…»');
    ok(!errores.length, `A72 (una) sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // ── A73: el formulario y Hoy con el local cerrado ──────────────────────
  {
    const cierre = { id: 'k1', starts_on: diaMadrid(9), ends_on: diaMadrid(10), reason: 'Vacaciones' };
    const { ctx, p, errores } = await contexto(nav, { rpc: { business_closures: [cierre] } });
    await p.goto(`${BASE}/panel/publicaciones/nuevo-evento`, { waitUntil: 'networkidle' });
    await p.waitForSelector('[name=start]');
    ok((await p.locator('#lineaCerrado').innerText()).trim() === '', 'A73: un evento sin fecha: nada');
    await p.fill('[name=start]', `${diaMadrid(9)}T21:00`);
    await p.locator('[name=start]').dispatchEvent('change');
    await p.waitForFunction(() => /no se verá/.test(document.querySelector('#lineaCerrado')?.innerText || ''));
    ok(/Ese día tienes cerrado: no se verá\./.test(await p.locator('#lineaCerrado').innerText()), 'A73: en un día de «Días cerrados», «Ese día tienes cerrado: no se verá.»');
    await p.fill('[name=start]', `${diaMadrid(12)}T21:00`);
    await p.locator('[name=start]').dispatchEvent('change');
    await p.waitForFunction(() => !(document.querySelector('#lineaCerrado')?.innerText || '').trim());
    ok(true, 'A73: otro día, sin la línea');
    ok(!errores.length, `A73 (cierre) sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  {
    const hasta = new Date(Date.now() + 8 * 3600e3).toISOString();
    const { ctx, p, errores } = await contexto(nav, { negocios: [NEGOCIO({ paused_until: hasta })] });
    await p.goto(`${BASE}/panel/publicaciones/nueva-flash`, { waitUntil: 'networkidle' });
    await p.waitForFunction(() => /Cerrado por hoy/.test(document.querySelector('#lineaCerrado')?.innerText || ''));
    ok(/Hoy tienes «Cerrado por hoy»: no se verá hasta que abras\./.test(await p.locator('#lineaCerrado').innerText()), 'A73: «Cerrado por hoy»: la oferta de hoy lo dice');
    ok(!errores.length, `A73 (cerrado por hoy) sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  {
    const hoy = diaMadrid();
    const ahora = Date.now();
    const oferta = { id: 'o1', kind: 'flash_offer', title: 'Caña y tapa', status: 'active', moderation_status: 'approved',
      redeem_start_at: new Date(ahora - 3600e3).toISOString(), redeem_end_at: new Date(ahora + 3 * 3600e3).toISOString(), views: 3 };
    const { ctx, p, errores } = await contexto(nav, {
      rpc: {
        business_closures: [{ id: 'k1', starts_on: hoy, ends_on: diaMadrid(1), reason: 'Obras' }],
        business_today: { day: hoy, manager: true, validated: 0, views: 0, today: [oferta], next: [], recent: [] },
      },
    });
    await p.goto(`${BASE}/panel/hoy`, { waitUntil: 'networkidle' });
    await p.waitForSelector('.hoy-linea');
    ok(/Oculta: estás cerrado/.test(await p.locator('.hoy-linea').first().innerText()), 'A73: Hoy, con hoy en «Días cerrados»: «Oculta: estás cerrado»');
    ok(!errores.length, `A73 (Hoy) sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // ── A74: el calendario ─────────────────────────────────────────────────
  {
    // Los dos días, del mismo mes: el calendario solo enseña el suyo (el 28-12
    // «dentro de 4 días» era enero y no estaba).
    let n = 3;
    while (diaMadrid(n).slice(0, 7) !== diaMadrid(n + 1).slice(0, 7)) n += 1;
    const d1 = diaMadrid(n);
    const { ctx, p, errores } = await contexto(nav, { rpc: { business_closures: [{ id: 'k1', starts_on: d1, ends_on: d1, reason: 'Festivo' }] } });
    await p.goto(`${BASE}/panel/calendario/${d1}`, { waitUntil: 'networkidle' });
    await p.waitForSelector('#calPublicar');
    const celda = p.locator(`.cal-dia[data-dia="${d1}"]`);
    ok(/cerrado/.test(await celda.getAttribute('class')), 'A74: el día cerrado, tachado');
    ok(/cerrado/i.test(await celda.getAttribute('aria-label')), 'A74: el lector dice «cerrado»');
    ok(await p.locator('.cal-dia.cerrado').count() === 1, 'A74: solo ese');
    ok(/Ese día tienes cerrado: no se verá\./.test(await p.locator('#calDia').innerText()), 'A74: encima de «Publicar este día», «no se verá»');
    await p.click(`.cal-dia[data-dia="${diaMadrid(n + 1)}"]`);
    await p.waitForFunction((d) => location.pathname.endsWith(d), diaMadrid(n + 1));
    // La dirección cambia antes de pintar el día: se espera a que se pinte.
    await p.waitForFunction(() => !/no se verá/.test(document.querySelector('#calDia')?.innerText || ''), null, { timeout: 5000 }).catch(() => {});
    ok(!/no se verá/.test(await p.locator('#calDia').innerText()), 'A74: otro día, sin la línea');
    ok(!errores.length, `A74 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // ── A75: «Antes de cerrar» ─────────────────────────────────────────────
  for (const [cerrado, texto] of [['hours', /Tu horario no tiene horas hoy: se publica igual/], ['closure', /Hoy está en «Días cerrados»/], [undefined, null]]) {
    const desde = new Date(Date.now() + 3600e3).toISOString();
    const hasta = new Date(Date.now() + 3 * 3600e3).toISOString();
    const { ctx, p, errores } = await contexto(nav, {
      rpc: {
        before_closing_setup: {
          suggested: true, can_publish: true, live: null, reminder_at: null,
          last: { id: 'o9', title: 'Bolsa sorpresa', discount: null, price_cents: 300, currency: 'EUR', terms: null, seats: 6, from_time: '20:00', image: null },
          window: { from: desde, until: hasta, at_close: false },
          ...(cerrado ? { closed_today: cerrado } : {}),
        },
      },
    });
    await p.goto(`${BASE}/panel/antes-de-cerrar`, { waitUntil: 'networkidle' });
    await p.waitForSelector('#publicaAntes');
    if (texto) {
      const caja = await p.locator('#antesCerrado').innerText();
      ok(/¿Abres hoy\?/.test(caja) && texto.test(caja), `A75 (${cerrado}): «¿Abres hoy?» con su porqué`);
      ok(await p.locator(`#antesCerrado a[href="${cerrado === 'closure' ? '/panel/cerrados' : '/panel/ficha/horario'}"]`).count() === 1, `A75 (${cerrado}): «Sí, abro hoy» lleva a donde se arregla`);
      await p.click('#antesSigue');
      ok(await p.locator('#antesCerrado').isHidden(), `A75 (${cerrado}): «Seguir igualmente» lo quita`);
    } else {
      ok(await p.locator('#antesCerrado').count() === 0, 'A75: abierto (o sin la migración): sin aviso');
    }
    ok(!errores.length, `A75 (${cerrado}) sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // ── A76: en qué local ──────────────────────────────────────────────────
  for (const [n, negocios, esperado] of [
    [2, [NEGOCIO(), NEGOCIO({ id: BIZ2, name: 'Bar Playa' })], 'Nueva oferta · Bar Tanda'],
    [1, [NEGOCIO()], 'Nueva oferta'],
  ]) {
    const { ctx, p, errores } = await contexto(nav, { negocios });
    await p.goto(`${BASE}/panel/publicaciones/nueva-flash`, { waitUntil: 'networkidle' });
    await p.waitForSelector('#pubTitulo');
    ok((await p.locator('#pubTitulo').innerText()).trim() === esperado, `A76: con ${n} local(es), «${esperado}»`);
    ok(!errores.length, `A76 (${n}) sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }

  // ── A77: rechazado ─────────────────────────────────────────────────────
  {
    const { ctx, p, errores } = await contexto(nav, { negocios: [NEGOCIO({ verification_status: 'rejected', rejection_reason: 'La foto no es del local.' })] });
    await p.goto(`${BASE}/panel/publicar`, { waitUntil: 'networkidle' });
    await p.waitForSelector('#pubRechazado');
    const txt = await p.locator('#pubRechazado').innerText();
    ok(/rechazado/i.test(txt) && /La foto no es del local\./.test(txt), 'A77: arriba, el aviso de rechazado con su motivo');
    ok(/no se puede publicar: nadie lo vería/.test(txt), 'A77: «no se puede publicar»');
    ok(await p.locator('#otra-revision').count() === 1, 'A77: «Pedir otra revisión»');
    ok(await p.locator('[data-crear]').count() === 0, 'A77: sin baldosas para crear');
    ok(await p.locator('.pub-fila-foto').count() === 0, 'A77: sin «Hazle una foto…»');
    ok(!errores.length, `A77 sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
  {
    const { ctx, p, errores } = await contexto(nav);
    await p.goto(`${BASE}/panel/publicar`, { waitUntil: 'networkidle' });
    await p.waitForSelector('[data-crear]');
    ok(await p.locator('#pubRechazado').count() === 0, 'A77: verificado: las baldosas, como siempre');
    ok(!errores.length, `A77 (verificado) sin errores (${errores.join(' | ')})`);
    await ctx.close();
  }
} finally {
  await nav.close();
  await web?.cierra();
}
console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
