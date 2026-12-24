// Flujo RRPP (decidido el 3-12, hecho el 10-12; RUNBOOK §4zzz-rrppqr de la
// app), como la app:
//   - «Tu cuenta»: «Tu lista: Sala · Enseñar QR» arriba solo con la lista
//     abierta (`my_promoter_lists_now`); tu código manda; varias, «Tus listas:
//     2 abiertas»; sin la migración (la función no está), nada;
//   - /cuenta/rrpp-qr/<id>: a pantalla completa, el local arriba (selector con
//     varios), un QR por oferta viva (`/o/<id>?rp=<código>`) y «Toda mi lista»
//     (`/rp/<código>`) al final, con puntos; «Compartir enlace» comparte lo
//     que se ve; sin desplazamiento de lado ni errores;
//   - en el código: «Más de …» sin repetir las de su lista (rrpp-enlace.js),
//     «Enseñar QR» en el «Más» de una publicación activa y abierta a todos
//     (panel.js), la ficha de un RRPP solo con su cupo (panel/rrpp.js) y
//     «Conseguir el código» con `?rp=` y sin cuenta → «Crea tu cuenta».
// Con la base simulada y Chromium, en español y en inglés, a 390×844 y
// 1366×1024.
//
//   PW=<ruta a playwright> node tools/rrpp_qr_check.mjs
import { readFileSync } from 'node:fs';
import { playwright, SUPA } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesionCuenta } from './_cuenta_simulado.mjs';
import { conSesion, rpcs, PUBS } from './_panel_simulado.mjs';

const { chromium } = playwright();
let fallos = 0;
const ok = (c, m, extra = '') => { console.log(`${c ? 'ok' : 'MAL'}: ${m}${c || !extra ? '' : `\n    ${extra}`}`); if (!c) fallos++; };
const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// ── En el código ─────────────────────────────────────────────────────────
const enlace = lee('assets/rrpp-enlace.js');
ok(/deSuLista = new Set\(\(d\.offers/.test(enlace) && /!deSuLista\.has\(o\.id\)/.test(enlace), '/rp/: «Más de …» sin las de su lista');
ok(/rrpp-enlace\.js\?v=20261224idiomas/.test(lee('functions/_lib/rrpp.js')), '/rp/ carga la versión nueva de rrpp-enlace.js');
const panel = lee('panel/panel.js');
ok(/estadoPub\(o\) === 'activa' && o\.audience === 'all' && seComparte\(o\)/.test(panel) && /data-act="qr"/.test(panel)
  && /function qrPublicacion\(o, volver = null\)/.test(panel), 'panel: «Enseñar QR» solo en una activa y abierta a todos');
ok(/const difundir = seComparte\(o\) && o\.audience !== 'promoters'\s*\?\s*`\$\{ensenar\}/.test(panel), 'panel: también para el personal (va con «Compartir en historias»)');
ok(/promoters: \(o\.promoters \|\| \[\]\)\.filter\(\(x\) => x\.id === p\.id\)/.test(lee('panel/rrpp.js')), 'panel: la ficha de un RRPP, solo con su cupo');
const app = lee('assets/cuenta/app.js');
ok(/\{ alta: !!rrppDeParams\(params\) \}/.test(app) && /\{ alta: !!rp \}/.test(app) && /alta \? 'registro' : 'entrar'/.test(app),
  'con `?rp=` y sin cuenta, «Conseguir el código» lleva a crear la cuenta');
// En la lista «ficha» de ESQUELETO_DE, esté donde esté (tools/esqueletos_check.py mira que sea una de las que hay).
ok(/\n  ficha: \[[^\]]*'rrpp-qr'[^\]]*\]/.test(app), 'la pantalla del QR tiene esqueleto');

// ── En el navegador ──────────────────────────────────────────────────────
const NEG = { id: 'b0000000-0000-4000-8000-0000000c0e51', name: 'Sala Clamores' };
const NEG2 = { id: 'b0000000-0000-4000-8000-0000000c0e52', name: 'Bar Dos' };
const P1 = 'a0000000-0000-4000-8000-0000000c0e51';
const P2 = 'a0000000-0000-4000-8000-0000000c0e52';
const O1 = 'f0000000-0000-4000-8000-0000000c0e51';
const O2 = 'f0000000-0000-4000-8000-0000000c0e52';
const O3 = 'f0000000-0000-4000-8000-0000000c0e53';
const ahora = Date.now();
const iso = (h) => new Date(ahora + h * 3600e3).toISOString();
const roles = [
  { promoter_id: P1, business_id: NEG.id, business_name: NEG.name, status: 'active', tonight: 3 },
  { promoter_id: P2, business_id: NEG2.id, business_name: NEG2.name, status: 'active', tonight: 0 },
];
const home = (p) => ({
  ok: true, promoter_id: p, status: 'active', active: true,
  business: p === P1 ? { ...NEG, slug: 'sala-clamores' } : { ...NEG2, slug: 'bar-dos' },
  links: [{ id: 'l1', code: p === P1 ? 'martaqr001' : 'martaqr002', state: 'ok', opens: 4, schedule: null }],
  schedule: null,
  offers: p === P1 ? [
    { id: O1, title: 'Entrada gratis hasta la 1:00', kind: 'future_event', event_at: iso(3), quota: 50, used: 38, live: true },
    { id: O2, title: '2x1 en copas', kind: 'flash_offer', redeem_start_at: iso(-1), quota: null, used: 2, live: true },
    { id: O3, title: 'Ya terminada', kind: 'flash_offer', redeem_start_at: iso(-30), quota: 5, used: 5, live: false },
  ] : [],
  night: new Date().toISOString().slice(0, 10), tonight: new Date().toISOString().slice(0, 10), list: [], nights: [],
});
const abierta = (p, n, extra = {}) => ({ promoter_id: p, business_id: n.id, business_name: n.name, code: 'martaqr001', open: true, opens_at: null, tonight: 0, ...extra });

const web = await webConDatos({ puerto: Number(process.env.PORT || 9079) });
const nav = await chromium.launch();
const E = (lang, es, en) => (lang === 'es' ? es : en);
for (const lang of ['es', 'en']) {
  for (const vp of [{ width: 390, height: 844 }, { width: 1366, height: 1024 }]) {
    const tag = `${lang} ${vp.width}×${vp.height}`;
    const nuevo = async (extra, sinFuncion = false) => {
      const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
      await web.conDatos(ctx);
      await conSesionCuenta(ctx, {
        my_promoter_roles: roles, promoter_home: (a) => home(a.p_promoter),
        my_redemptions: [], my_saved_offers: () => [], ...extra,
      });
      if (sinFuncion) {
        await ctx.route(`${SUPA}/rest/v1/rpc/my_promoter_lists_now`, (route) => route.fulfill({ status: 404, contentType: 'application/json',
          body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.my_promoter_lists_now' }) }));
      }
      if (lang !== 'es') {
        await ctx.addInitScript((l) => { try { localStorage.setItem('klendar_lang', l); } catch { /* */ } }, lang);
        await ctx.route('**/rest/v1/profiles*', (route) => route.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ id: 'x', display_name: 'Lucía', locale: lang, birth_date: null, avatar_url: null }) }));
      }
      const p = await ctx.newPage();
      const errores = [];
      p.on('pageerror', (e) => errores.push(e.message));
      return { ctx, p, errores };
    };
    const arriba = async (p) => {
      await p.goto(`${web.BASE}/cuenta`, { waitUntil: 'load' });
      await p.waitForFunction(() => document.querySelector('#view h1')?.textContent.trim().length > 0, null, { timeout: 20000 });
      await p.waitForTimeout(600);
      const caja = p.locator('#arriba-codigo');
      if (await caja.isHidden()) return { texto: '', href: '' };
      return { texto: (await caja.innerText()).replace(/\s+/g, ' '), href: await caja.locator('a').getAttribute('href') };
    };

    // Una abierta.
    let { ctx, p, errores } = await nuevo({ my_promoter_lists_now: [abierta(P1, NEG), { ...abierta(P2, NEG2), open: false, code: null, opens_at: iso(5) }] });
    let a = await arriba(p);
    ok(a.texto.includes(E(lang, 'Tu lista:', 'Your list:')) && a.texto.includes(NEG.name) && a.texto.includes(E(lang, 'Enseñar QR', 'Show QR')),
      `${tag}: «Tu lista: ${NEG.name} · Enseñar QR»`, a.texto);
    ok(a.href === `/cuenta/rrpp-qr/${P1}`, `${tag}: abre su QR`, a.href);
    ok(errores.length === 0, `${tag}: sin errores (arriba)`, errores.join(' | '));
    await ctx.close();

    // Dos abiertas.
    ({ ctx, p, errores } = await nuevo({ my_promoter_lists_now: [abierta(P1, NEG), abierta(P2, NEG2, { code: 'martaqr002' })] }));
    a = await arriba(p);
    ok(a.texto.includes(E(lang, 'Tus listas:', 'Your lists:')) && a.texto.includes(E(lang, '2 abiertas', '2 open')) && a.href === '/cuenta/rrpp-qr',
      `${tag}: «Tus listas: 2 abiertas»`, `${a.texto} ${a.href}`);
    await ctx.close();

    // Con un código tuyo, manda el código.
    ({ ctx, p, errores } = await nuevo({
      my_promoter_lists_now: [abierta(P1, NEG)],
      my_redemptions: [{ id: 'c1', offer_id: O2, offer_title: 'Mi código', business_id: NEG2.id, business_name: NEG2.name, status: 'pending',
        code: 'K1AB1C', created_at: iso(-0.2), expires_at: iso(0.5), event_at: null, seats: 1, kind: 'flash_offer' }],
    }));
    a = await arriba(p);
    ok(a.texto.includes(E(lang, 'Tu código', 'Your code')) && !a.texto.includes(NEG.name), `${tag}: tu código manda`, a.texto);
    await ctx.close();

    // Cerrada o sin la migración: nada.
    ({ ctx, p, errores } = await nuevo({ my_promoter_lists_now: [{ ...abierta(P1, NEG), open: false, code: null, opens_at: iso(4) }] }));
    a = await arriba(p);
    ok(a.texto === '', `${tag}: con la lista cerrada, nada`, a.texto);
    await ctx.close();
    ({ ctx, p, errores } = await nuevo({}, true));
    a = await arriba(p);
    ok(a.texto === '' && errores.length === 0, `${tag}: sin la migración, nada y sin errores`, `${a.texto} ${errores.join(' | ')}`);
    await ctx.close();

    // La pantalla completa.
    const compartidos = [];
    ({ ctx, p, errores } = await nuevo({ my_promoter_lists_now: [abierta(P1, NEG)] }));
    await ctx.exposeFunction('__comparte', (x) => { compartidos.push(x); });
    await ctx.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { configurable: true, value: (d) => { window.__comparte(d.url || d.text || ''); return Promise.resolve(); } });
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    });
    await p.goto(`${web.BASE}/cuenta/rrpp-qr`, { waitUntil: 'load' });
    await p.waitForFunction(() => document.querySelectorAll('.rrpp-qr-tj .qr svg').length > 0, null, { timeout: 20000 });
    ok(new URL(p.url()).pathname === `/cuenta/rrpp-qr/${P1}`, `${tag}: sin uno concreto, el de la lista abierta`, p.url());
    const urls = await p.locator('.rrpp-qr-tj .qr').evaluateAll((xs) => xs.map((x) => x.dataset.url));
    ok(urls.length === 3 && urls[0].endsWith(`/o/${O1}?rp=martaqr001`) && urls[1].endsWith(`/o/${O2}?rp=martaqr001`) && urls[2].endsWith('/rp/martaqr001'),
      `${tag}: una por oferta viva y «Toda mi lista» al final`, JSON.stringify(urls));
    const texto = await p.locator('.rrpp-qr-full').innerText();
    ok(texto.includes(E(lang, 'Toda mi lista', 'My whole list')) && texto.includes(E(lang, 'Quedan 12 plazas en tu lista', '12 places left on your list')),
      `${tag}: «Toda mi lista» y lo que queda`, texto);
    ok((await p.locator('#rrpp-qr-local option').count()) === 2, `${tag}: el selector con los dos locales`);
    ok((await p.locator('[data-rrpp-punto]').count()) === 3, `${tag}: tres puntos`);
    await p.waitForTimeout(700); // la entrada animada de la pantalla
    const caja = await p.locator('.rrpp-qr-full').boundingBox();
    ok(caja && caja.x <= 1 && caja.y <= 2 && caja.width >= vp.width - 1 && caja.height >= vp.height - 1, `${tag}: a pantalla completa`, JSON.stringify(caja));
    // Al segundo punto y «Compartir enlace»: comparte la segunda.
    await p.locator('[data-rrpp-punto="1"]').click();
    await p.waitForFunction(() => document.querySelector('[data-rrpp-punto="1"]')?.getAttribute('aria-current') === 'true', null, { timeout: 5000 }).catch(() => {});
    await p.locator('#rrpp-qr-compartir').click();
    await p.waitForTimeout(300);
    ok(compartidos.some((x) => x.endsWith(`/o/${O2}?rp=martaqr001`)), `${tag}: «Compartir enlace» comparte lo que se ve`, JSON.stringify(compartidos));
    // Otro local desde el selector.
    await p.locator('#rrpp-qr-local').selectOption(P2);
    await p.waitForFunction((id) => location.pathname.endsWith(id), P2, { timeout: 8000 }).catch(() => {});
    await p.waitForFunction(() => document.querySelector('.rrpp-qr-tj .qr[data-url$="martaqr002"] svg'), null, { timeout: 8000 }).catch(() => {});
    const urls2 = await p.locator('.rrpp-qr-tj .qr').evaluateAll((xs) => xs.map((x) => x.dataset.url));
    ok(urls2.length === 1 && urls2[0].endsWith('/rp/martaqr002'), `${tag}: otro local, solo lo suyo (nunca juntos)`, JSON.stringify(urls2));
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), `${tag}: sin desplazamiento de lado`);
    ok(errores.length === 0, `${tag}: sin errores (QR)`, errores.join(' | '));
    await ctx.close();
  }
}
// El panel: «Enseñar QR» en el «Más» de una publicación activa y abierta a
// todos (también para el personal), a pantalla completa, y Esc lo cierra.
for (const papel of ['owner', 'staff']) {
  for (const vp of [{ width: 390, height: 844 }, { width: 1366, height: 1024 }]) {
    const tag = `panel ${papel} ${vp.width}×${vp.height}`;
    const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
    await web.conDatos(ctx);
    const BORRADOR = { ...PUBS[2], id: '0ff00000-0000-4000-8000-00000000c0e9', title: 'Borrador', status: 'draft', panel_state: 'borrador' };
    const SOLO_RRPP = { ...PUBS[0], id: '0ff00000-0000-4000-8000-00000000c0e8', title: 'Solo RRPP', audience: 'promoters' };
    await conSesion(ctx, { ...rpcs(papel), my_business_offers_page: [...PUBS, BORRADOR, SOLO_RRPP] });
    const p = await ctx.newPage();
    const errores = [];
    p.on('pageerror', (e) => errores.push(e.message));
    await p.goto(`${web.BASE}/panel/publicaciones`, { waitUntil: 'load' });
    await p.waitForFunction(() => document.querySelector('#list [data-act]'), null, { timeout: 20000 }).catch(() => {});
    const activa = PUBS[0];
    const boton = p.locator(`[data-act="qr"][data-id="${activa.id}"]`);
    ok((await boton.count()) === 1, `${tag}: «Enseñar QR» en la activa`);
    ok((await p.locator('[data-act="qr"][data-id="0ff00000-0000-4000-8000-00000000c0e9"]').count()) === 0, `${tag}: no en un borrador`);
    ok((await p.locator('[data-act="qr"][data-id="0ff00000-0000-4000-8000-00000000c0e8"]').count()) === 0, `${tag}: no en una solo para RRPP`);
    if (await boton.count()) {
      await boton.evaluate((b) => b.closest('details')?.setAttribute('open', ''));
      await boton.click();
      await p.waitForSelector('.qr-pub-full svg', { timeout: 5000 }).catch(() => {});
      const caja = await p.locator('.qr-pub-full').boundingBox().catch(() => null);
      ok(caja && caja.width >= vp.width - 20 && caja.height >= vp.height - 1, `${tag}: a pantalla completa`, JSON.stringify(caja));
      ok((await p.locator('.qr-pub-full').innerText().catch(() => '')).includes(activa.title), `${tag}: con su título`);
      await p.keyboard.press('Escape');
      ok((await p.locator('.qr-pub-full').count()) === 0, `${tag}: Esc lo cierra`);
    }
    ok(errores.length === 0, `${tag}: sin errores`, errores.join(' | '));
    await ctx.close();
  }
}
await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
