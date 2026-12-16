// Tablet tumbada y plegable abierto (RUNBOOK §4zzz-horizontal, 2-12): lo mismo
// que test/horizontal_test.dart de la app. Con la base simulada y Chromium, a
// 1024×768 (iPad tumbado, lo más bajo de las grandes), 1280×800 (tablet
// Android de 10") y 841×701 (plegable abierto de lado: Pixel Fold), en
// español y en alemán (lo más largo) con la letra del navegador a 150 % (lo
// que hace «Muy grande» en Chrome; el panel y «Tu cuenta» van en rem):
//
//   · lo del barrido (_mira.mjs: scroll de lado, textos que se salen,
//     cortados o que se pisan);
//   · la ficha de una oferta o de un negocio, en dos columnas desde 840 con
//     la pantalla apaisada (como `Breakpoints.twoPane`) y el título a la
//     vista al entrar;
//   · nada fijo abajo o arriba (barra de acción, avisos) con un botón fuera
//     de la pantalla;
//   · el menú lateral del panel: lo último («Cerrar sesión») se alcanza
//     (cabe o el menú se desplaza);
//   · ☰ de Explorar (un cuadro en el centro): dentro de la pantalla con su
//     hueco arriba y abajo y «Ver N planes» alcanzable;
//   · y que las consultas de una o dos columnas de las fichas son las dos de
//     public.css y no otras.
//
//   PW=<ruta a playwright> node tools/horizontal_check.mjs        (~40 s; va en el pre-push)
//   OUT=<carpeta> …   además, capturas
import { mkdirSync, readFileSync } from 'node:fs';
import { playwright, realtimeMudo } from './_supabase_simulado.mjs';
import { webConDatos, NEGOCIOS, PLANES } from './_web_con_datos.mjs';
import { conSesion, rpcs } from './_panel_simulado.mjs';
import { conSesionCuenta } from './_cuenta_simulado.mjs';
import { mira } from './_mira.mjs';

const { chromium } = playwright();
const OUT = process.env.OUT || '';
if (OUT) mkdirSync(OUT, { recursive: true });
let fallos = 0;
const fallo = (m) => { fallos++; console.log('FALLO:', m); };

// 1. Las consultas de una y dos columnas, las mismas en los tres sitios.
const UNA = '(max-width: 839px), (max-width: 860px) and (max-aspect-ratio: 1/1), (max-width: 860px) and (max-height: 599px)';
const DOS = '(min-width: 861px), (min-width: 840px) and (min-aspect-ratio: 1/1) and (min-height: 600px)';
for (const f of ['assets/public.css', 'assets/grupos-sorteos.css']) {
  const css = readFileSync(f, 'utf8');
  for (const m of css.matchAll(/@media\s*([^{]*\b8[46]\dpx[^{]*)\{/g)) {
    const q = m[1].trim();
    if (q !== UNA && q !== DOS) fallo(`${f}: consulta de fichas distinta de las dos de §4zzz-horizontal: ${q}`);
  }
}
if (!readFileSync('assets/barra.js', 'utf8').includes(`matchMedia('${UNA}')`)) fallo('assets/barra.js no usa la consulta de una columna de public.css');

/** HORIZ_SOLO=/panel,/o/ …: solo esas rutas; HORIZ_TAMANOS=1024x768 …: solo esos tamaños. */
const solo = (process.env.HORIZ_SOLO || '').split(',').filter(Boolean);
/** HORIZ_RAPIDO=1 (el pre-push): lo más bajo de las tablets y el plegable de lado. */
const soloTam = (process.env.HORIZ_TAMANOS || (process.env.HORIZ_RAPIDO === '1' ? '1024x768,841x701' : '')).split(',').filter(Boolean);
const TAMANOS = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 841, height: 701 },
];
const oferta = PLANES.find((p) => p.kind === 'flash_offer');
const RUTAS = [
  ['/descubre', null], ['/explorar', null], [`/o/${oferta.id}`, null], [`/b/${NEGOCIOS[0].slug}`, null],
  ['/cuenta', 'cuenta'],
  ['/panel/hoy', 'panel'], ['/panel/publicar', 'panel'], ['/panel/negocio', 'panel'],
];

/** Lo fijo (position: fixed o sticky) con un botón fuera de la pantalla. */
const fijos = () => {
  const avisos = [];
  const H = window.innerHeight;
  const W = document.documentElement.clientWidth;
  for (const el of document.body.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed') continue;
    if (el.closest('[hidden], dialog:not([open]), [aria-hidden="true"]') || cs.display === 'none' || cs.visibility === 'hidden') continue;
    if (el.closest('details:not([open])') && !el.closest('summary')) continue;
    for (const b of el.querySelectorAll('button, a.pill, a.btn, .pill')) {
      const r = b.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (getComputedStyle(b).visibility === 'hidden' || b.closest('[hidden], details:not([open]) > :not(summary)')) continue;
      // Escondido a propósito por una caja que recorta (una fila plegada): no se ve nada de él.
      let tapado = false;
      for (let p = b.parentElement; p && p !== document.body; p = p.parentElement) {
        const ps = getComputedStyle(p);
        if (ps.overflowY === 'visible' && ps.overflowX === 'visible') continue;
        const c = p.getBoundingClientRect();
        if (r.bottom <= c.top + 1 || r.top >= c.bottom - 1 || r.right <= c.left + 1 || r.left >= c.right - 1) { tapado = true; break; }
      }
      if (tapado) continue;
      // Lo que va dentro de algo que se desplaza se alcanza desplazándolo.
      let desliza = false;
      for (let p = b.parentElement; p && p !== el.parentElement; p = p.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) { desliza = true; break; }
      }
      if (desliza) continue;
      if (r.top < -0.5 || r.bottom > H + 0.5 || r.left < -0.5 || r.right > W + 0.5) {
        avisos.push(`botón fijo fuera de la pantalla (${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)}): «${(b.innerText || b.getAttribute('aria-label') || '').trim().slice(0, 30)}»`);
      }
    }
  }
  return avisos;
};

/** Una palabra partida en dos renglones sin guion, o un nombre cortado con «…» (un nombre del menú o un botón que no cabe). */
const partidas = () => {
  const avisos = [];
  const SEL = 'a, button, summary, h1, h2, h3, label, th, .pill, .chip';
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.closest('[hidden], dialog:not([open]), [aria-hidden="true"]'); };
  const nombre = (el) => `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/)[0]}` : ''}`;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const el = n.parentElement?.closest(SEL);
    if (!el || !visible(n.parentElement)) continue;
    const cs = getComputedStyle(n.parentElement);
    if (cs.hyphens === 'auto') continue;
    for (const m of n.textContent.matchAll(/[\p{L}\p{N}]{4,}/gu)) {
      const rg = document.createRange();
      rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
      const tops = new Set([...rg.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top)));
      if (tops.size > 1) avisos.push(`palabra partida «${m[0]}» en ${nombre(el)}`);
    }
  }
  // Los nombres del menú lateral y los botones, enteros: nada de «Zurück zu Klen…».
  for (const el of document.body.querySelectorAll('.side a, .side button, button, a.pill, .pill')) {
    if (!visible(el)) continue;
    // El aviso de Descubre («Mira lo que hay cerca de ti · Activar») va en una línea a propósito, como en la app.
    if (el.closest('.feed-aviso')) continue;
    for (const x of [el, ...el.querySelectorAll('*')]) {
      const cs = getComputedStyle(x);
      if (cs.textOverflow === 'ellipsis' && x.scrollWidth > x.clientWidth + 1 && x.innerText.trim()) {
        avisos.push(`cortado con «…»: «${x.innerText.trim().slice(0, 30)}» en ${nombre(el)}`);
        break;
      }
    }
  }
  return avisos;
};

/** La ficha: dos columnas con apaisado desde 840 y el título a la vista. */
const ficha = () => {
  const d = document.querySelector('.detail');
  if (!d) return ['sin .detail'];
  const avisos = [];
  const cols = getComputedStyle(d).gridTemplateColumns.split(' ').filter(Boolean).length;
  const W = window.innerWidth;
  const H = window.innerHeight;
  const dos = W >= 861 || (W >= 840 && W >= H && H >= 600);
  if (dos && cols !== 2) avisos.push(`ficha en ${cols} columna(s) a ${W}×${H}`);
  const h1 = document.querySelector('.detail h1');
  if (h1 && h1.getBoundingClientRect().bottom > H) avisos.push(`título debajo de la vista (${Math.round(h1.getBoundingClientRect().top)} de ${H})`);
  return avisos;
};

/** El menú lateral del panel: «Cerrar sesión» se ve o el menú se desplaza hasta él. */
const menuPanel = () => {
  const nav = document.querySelector('aside, nav.side, .admin-nav, #nav');
  if (!nav) return [];
  const ult = [...nav.querySelectorAll('a, button')].filter((x) => x.getBoundingClientRect().height > 0).pop();
  if (!ult) return [];
  const r = ult.getBoundingClientRect();
  if (r.bottom <= window.innerHeight + 0.5) return [];
  for (let p = ult.parentElement; p; p = p.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return [];
    if (p === document.body) break;
  }
  // El documento entero se desplaza (el menú no es fijo): también se llega.
  if (getComputedStyle(nav).position !== 'fixed' && document.documentElement.scrollHeight > window.innerHeight) return [];
  return [`menú lateral cortado: «${(ult.innerText || '').trim().slice(0, 30)}» en ${Math.round(r.bottom)} de ${window.innerHeight}`];
};

/** `page.evaluate`, otra vez si la página se ha recargado sola en medio (pasa con la primera carga de «Tu cuenta»). */
async function evalua(p, fn) {
  for (let i = 0; ; i++) {
    try { return await p.evaluate(fn); } catch (e) {
      if (i >= 2 || !/context was destroyed|navigation/i.test(String(e))) throw e;
      await p.waitForLoadState('load').catch(() => {});
      await p.waitForTimeout(400);
    }
  }
}

const web = await webConDatos({ puerto: Number(process.env.PORT || 9373) });
const nav = await chromium.launch();
const t0 = Date.now();
let vistas = 0;
try {
  for (const vp of TAMANOS.filter((t) => !soloTam.length || soloTam.includes(`${t.width}x${t.height}`))) {
    for (const [lang, letra] of [['es', 100], ['de', 150]]) {
      for (const zona of [null, 'cuenta', 'panel']) {
        // Rápido (el pre-push): el plegable de lado, solo las fichas (lo que cambia a 841).
        const rapidoFuera = (r) => process.env.HORIZ_RAPIDO === '1' && vp.width === 841 && !/^\/[ob]\//.test(r);
        const rutas = RUTAS.filter(([r, z]) => z === zona && !rapidoFuera(r) && (!solo.length || solo.some((x) => r.startsWith(x))));
        if (!rutas.length) continue;
        const ctx = await nav.newContext({ viewport: vp, locale: lang === 'de' ? 'de-DE' : 'es-ES', timezoneId: 'Europe/Madrid', hasTouch: true });
        await web.conDatos(ctx);
        if (zona === 'panel') { await conSesion(ctx, rpcs('owner')); await realtimeMudo(ctx); }
        if (zona === 'cuenta') await conSesionCuenta(ctx);
        // La cuenta en el idioma de esta vuelta: con «es» en la cuenta y «de» en
        // el navegador, «Tu cuenta» se pone en el de la cuenta y recarga, y el
        // initScript de abajo vuelve a poner «de»: recargaba sin parar y la
        // comprobación fallaba a ratos («Execution context was destroyed»).
        if (zona === 'cuenta' && lang !== 'es') {
          await ctx.route('**/rest/v1/profiles**', (route) => {
            const uno = /vnd\.pgrst\.object/.test(route.request().headers().accept || '');
            const fila = { id: '0e7717e0-0000-4000-8000-0000000c0e22', display_name: 'Lucía', locale: lang, birth_date: null, avatar_url: null, phone: null, marketing_consent: false, analytics_consent: false, share_plans: false };
            return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(uno ? fila : [fila]) });
          });
        }
        // Después de los de la sesión (que ponen «es»): el idioma de esta vuelta.
        await ctx.addInitScript((l) => { try { localStorage.setItem('klendar_lang', l); } catch { /* */ } }, lang);
        const p = await ctx.newPage();
        // La letra del navegador (Ajustes › Aspecto › Tamaño de fuente; «Muy grande» = 24 px):
        // cambia los rem y los em de las consultas, como en un navegador de verdad.
        const cdp = await ctx.newCDPSession(p);
        await cdp.send('Page.setFontSizes', { fontSizes: { standard: Math.round(16 * letra / 100) } });
        const errores = [];
        // Una transición de vista cortada por la siguiente navegación no es un fallo.
        p.on('pageerror', (e) => { if (!/Transition was aborted/.test(e.message)) errores.push(e.message); });
        for (const [ruta] of rutas) {
          errores.length = 0;
          const tag = `${ruta} · ${vp.width}×${vp.height} · ${lang} ${letra} %`;
          await p.goto(`${web.BASE}${ruta}`, { waitUntil: 'networkidle' }).catch(() => {});
          if (zona === 'panel') await p.waitForSelector('#view h1', { timeout: 10000 }).catch(() => {});
          await p.waitForTimeout(zona ? 500 : 250);
          // Lo que se redirige solo (p. ej. «Tu cuenta» a su pantalla) aún puede estar cargando.
          await p.waitForLoadState('load').catch(() => {});
          await p.waitForFunction(() => document.body, null, { timeout: 5000 }).catch(() => {});
          vistas++;
          const avisos = [...await evalua(p, mira), ...await evalua(p, fijos), ...await evalua(p, partidas), ...errores.map((e) => `error de JS: ${e}`)];
          if (/^\/[ob]\//.test(ruta)) avisos.push(...await evalua(p, ficha));
          if (zona === 'panel') avisos.push(...await evalua(p, menuPanel));
          if (ruta === '/explorar') {
            const sum = p.locator('details#filtros > summary');
            if (await sum.count()) {
              await sum.click();
              await p.waitForTimeout(350);
              const caja = await p.locator('details#filtros[open] > .hoja-cuerpo').boundingBox();
              if (!caja) avisos.push('☰ no se abre');
              else {
                const hueco = Math.max(vp.height * 0.12, 48);
                if (caja.y < hueco - 1) avisos.push(`☰ sube a ${Math.round(caja.y)} (hueco ${Math.round(hueco)})`);
                if (caja.y + caja.height > vp.height + 1) avisos.push(`☰ se sale por abajo (${Math.round(caja.y + caja.height)} de ${vp.height})`);
                // El botón de aplicar: a la vista o dentro de lo que se desplaza.
                const ok = await p.evaluate(() => {
                  const c = document.querySelector('details#filtros[open] > .hoja-cuerpo');
                  if (!c) return 'cerrado';
                  const b = [...c.querySelectorAll('button')].filter((x) => x.getBoundingClientRect().height > 0).pop();
                  if (!b) return true;
                  const r = b.getBoundingClientRect();
                  if (r.bottom <= window.innerHeight + 0.5) return true;
                  for (let q = b.parentElement; q && q !== document.body; q = q.parentElement) {
                    if (/auto|scroll/.test(getComputedStyle(q).overflowY) && q.scrollHeight > q.clientHeight + 1) return true;
                  }
                  return false;
                });
                if (ok === 'cerrado') avisos.push('☰ se cierra solo');
                else if (!ok) avisos.push('☰: el último botón no se alcanza');
                avisos.push(...(await p.evaluate(mira)).map((a) => `☰ ${a}`));
                if (OUT) await p.screenshot({ path: `${OUT}/explorar-filtros-${vp.width}x${vp.height}-${lang}.png`, timeout: 8000 }).catch(() => {});
              }
            }
          }
          if (OUT) await p.screenshot({ path: `${OUT}/${(ruta.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '')).slice(0, 30)}-${vp.width}x${vp.height}-${lang}.png`, timeout: 8000 }).catch(() => {});
          for (const a of new Set(avisos)) fallo(`${tag}: ${a}`);
        }
        await ctx.close();
      }
    }
  }
} finally {
  await nav.close();
  await web.cierra();
}
console.log(`\n${vistas} páginas en ${Math.round((Date.now() - t0) / 1000)} s.`);
console.log(fallos ? `${fallos} fallo(s)` : 'horizontal: todo bien.');
process.exit(fallos ? 1 : 0);
