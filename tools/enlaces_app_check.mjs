// Los enlaces de klendar.app que abren la app y la barra «Klendar va mejor en
// la app» (A-115, A-124 y A-141; 11-12).
//
// Sin navegador (siempre, menos de 1 s):
//  1. .well-known/apple-app-site-association (iPhone), DE_LA_APP de
//     assets/cabecera-yo.js (el «Abrir» de la barra en Android) y el
//     intent-filter con autoVerify del AndroidManifest.xml de la app dicen
//     exactamente las mismas direcciones. El manifiesto se lee de la app: la de
//     KLENDAR_APP, la del worktree hermano (klw-x → kl-x) o la de origin/main
//     de ../klendar; sin ninguna, se avisa y se salta solo esa parte. La lista
//     de la app es lib/core/router/web_links.dart (y su test/enlaces_app_test.dart
//     mira que el manifiesto sea ella y que el router abra cada una).
//  2. Cada dirección es de una página de la web: en español, su Function (o
//     alta.html); en inglés y en los idiomas nuevos, la tabla de
//     functions/_lib/rutas_idioma.js, con la palabra de SLUGS (idioma.js).
//  3. Cada enlace inglés que abre la app está también en ca, gl, eu, fr, de e
//     it (A-124), con el interruptor de idiomas encendido o apagado.
//  4. DE_LA_APP no dice que sí a nada más (otras palabras, otros idiomas, la
//     palabra de un idioma en otro, /alta/x…).
//
// Con navegador (Chromium y WebKit; unos 40 s), con la web local y datos de
// mentira: la barra en los 8 idiomas en Android, iPhone e iPad (y nada en el
// escritorio), «Ábrelo en la app» en las páginas de enlaces (también en una
// que ya no existe), «Abrir» con intent:// a la misma dirección si es de la
// app (y a la app a secas si no), «muy pronto» al volver sin la app, cerrada
// no vuelve hasta los 7 días (1 en las de enlaces), el contraste en claro y en
// oscuro y lo que oye un lector de pantalla.
//
//   node tools/enlaces_app_check.mjs                  (todo)
//   node tools/enlaces_app_check.mjs --sin-navegador  (solo 1–4; el pre-push, siempre)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NUEVOS, SLUGS, tramoEn, tramoIngles } from '../functions/_lib/idioma.js';
import { buscaRuta } from '../functions/_lib/rutas_idioma.js';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SIN_NAVEGADOR = process.argv.includes('--sin-navegador');
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO:', m); } else console.log('ok:', m); };
const lee = (f) => readFileSync(join(RAIZ, f), 'utf8');

// ── 1. Las tres listas ─────────────────────────────────────────────────────
const aasa = JSON.parse(lee('.well-known/apple-app-site-association'));
const comps = aasa.applinks.details.flatMap((d) => d.components || []);
// "/o/*" → "/o/" (prefijo); "/alta" → "/alta" (exacta).
const AASA = comps.map((c) => c['/'].replace(/\*$/, ''));
const PREFIJO = new Set(comps.filter((c) => c['/'].endsWith('/*')).map((c) => c['/'].slice(0, -1)));
// ¿La abre la app según el AASA? Un prefijo, con algo detrás; una exacta, con o sin la barra final.
const enAasa = (ruta) => AASA.some((p) => (PREFIJO.has(p) ? ruta.startsWith(p) && ruta.length > p.length
  : ruta.replace(/\/+$/, '') === p.replace(/\/+$/, '')));
ok(AASA.every((p) => p.startsWith('/') && !p.includes('*')), 'AASA: solo «/x/*» o direcciones exactas');
ok(new Set(AASA).size === AASA.length, 'AASA: sin repetidas');
ok(aasa.applinks.details.every((d) => (d.appIDs || []).includes('PJ9F5AMML5.app.klendar')), 'AASA: la app de Klendar');

const js = lee('assets/cabecera-yo.js');
const m = /var DE_LA_APP = (new RegExp\([\s\S]*?\));/.exec(js);
ok(!!m, 'cabecera-yo.js: DE_LA_APP está');
// eslint-disable-next-line no-new-func
const DE_LA_APP = m ? new Function(`return ${m[1]};`)() : /^$/;
// La barra prueba `ruta + '/'` con la ruta sin barra final.
const deLaApp = (ruta) => DE_LA_APP.test(`${ruta.replace(/\/+$/, '') || '/'}/`);

function appHermana() {
  if (process.env.KLENDAR_APP) return { dir: process.env.KLENDAR_APP, git: false };
  const yo = basename(RAIZ);
  const hermano = /^klw-(.+)$/.exec(yo);
  if (hermano && existsSync(join(RAIZ, '..', `kl-${hermano[1]}`, 'android'))) return { dir: join(RAIZ, '..', `kl-${hermano[1]}`), git: false };
  if (existsSync(join(RAIZ, '..', 'klendar', '.git'))) return { dir: join(RAIZ, '..', 'klendar'), git: true };
  return null;
}
const MANIFIESTO = 'android/app/src/main/AndroidManifest.xml';
let manifiesto = null;
const app = appHermana();
if (app) {
  try {
    manifiesto = app.git
      ? execFileSync('git', ['-C', app.dir, 'show', `origin/main:${MANIFIESTO}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      : readFileSync(join(app.dir, MANIFIESTO), 'utf8');
  } catch { manifiesto = null; }
}
if (manifiesto) {
  const sin = manifiesto.replace(/<!--[\s\S]*?-->/g, '');
  const filtro = [...sin.matchAll(/<intent-filter android:autoVerify="true">([\s\S]*?)<\/intent-filter>/g)]
    .map((x) => x[1]).filter((f) => f.includes('android:host="klendar.app"'));
  ok(filtro.length === 1, `manifiesto (${app.dir}${app.git ? ', origin/main' : ''}): un intent-filter de klendar.app`);
  const ANDROID = [...(filtro[0] || '').matchAll(/android:path(Prefix)?="([^"]+)"/g)].map((x) => x[2]);
  const soloA = ANDROID.filter((p) => !AASA.includes(p));
  const soloI = AASA.filter((p) => !ANDROID.includes(p));
  ok(!soloA.length && !soloI.length, `Android = iPhone (solo en el manifiesto: ${soloA.join(' ') || '—'}; solo en el AASA: ${soloI.join(' ') || '—'})`);
} else {
  console.log('AVISO: no encuentro el AndroidManifest.xml de la app (KLENDAR_APP, kl-<x> o ../klendar): no lo comparo.');
}
const sinDeLaApp = AASA.filter((p) => !deLaApp(PREFIJO.has(p) ? `${p}x` : p));
ok(!sinDeLaApp.length, `DE_LA_APP abre todo lo del AASA (le faltan: ${sinDeLaApp.join(' ') || '—'})`);

// ── 2. Cada una, una página de la web ─────────────────────────────────────
const IDIOMAS = ['en', ...NUEVOS];
const noEsPagina = AASA.filter((p) => {
  const segs = p.split('/').filter(Boolean);
  if (IDIOMAS.includes(segs[0])) {
    const lang = segs[0];
    const ingles = lang === 'en' ? segs[1] : tramoIngles(lang, segs[1]);
    // La palabra del idioma (`/fr/tirage`, no `/fr/giveaway` si hay traducción).
    if (lang !== 'en' && tramoEn(lang, ingles) !== segs[1]) return true;
    return !buscaRuta([ingles, ...segs.slice(2), 'x']);
  }
  if (p === '/alta' || p === '/alta/') return !existsSync(join(RAIZ, 'alta.html'));
  return !existsSync(join(RAIZ, 'functions', ...segs)) && !existsSync(join(RAIZ, 'functions', `${segs.join('/')}.js`));
});
ok(!noEsPagina.length, `todas son páginas de la web (no: ${noEsPagina.join(' ') || '—'})`);

// ── 3. Lo inglés, también en los idiomas nuevos ───────────────────────────
const EN = AASA.filter((p) => p.startsWith('/en/')).map((p) => p.split('/')[2]);
const falta = NUEVOS.flatMap((l) => EN.map((w) => `/${l}/${tramoEn(l, w)}/`)).filter((p) => !AASA.includes(p));
ok(!falta.length, `cada enlace inglés de la app, también en ${NUEVOS.join(', ')} (faltan: ${falta.join(' ') || '—'})`);

// ── 4. DE_LA_APP, nada más ────────────────────────────────────────────────
const palabras = new Set(['alta', 'cuenta', 'panel', 'admin', 'tv', 'descubre', 'agenda', 'cartel', 'poster', 'story', 'historia', 'legal', 'enlazar', 'nada']);
for (const p of AASA) p.split('/').filter(Boolean).forEach((w) => palabras.add(w));
for (const l of Object.keys(SLUGS)) for (const [k, v] of Object.entries(SLUGS[l])) { palabras.add(k); palabras.add(v); }
const prefijos = ['', 'es/', 'xx/', ...IDIOMAS.map((l) => `${l}/`)];
const deMas = [];
for (const pre of prefijos) {
  for (const w of palabras) {
    for (const cola of ['/x', '']) {
      const ruta = `/${pre}${w}${cola}`;
      const esperado = enAasa(ruta);
      if (deLaApp(ruta) !== esperado) deMas.push(`${ruta} (${esperado ? 'debería' : 'no debería'})`);
    }
  }
}
for (const ruta of ['/o/', '/en/o/', '/fr/tirage/', '/alta/', '/alta/x', '/tv/x', '/tv/enlazar', '/en/alta', '/fr/alta', '/en/tv/enlazar/x', '/en/r/x', '/en/sorteo/x', '/fr/giveaway/x', '/gl/giveaway/x', '/de/matches/x']) {
  const esperado = enAasa(ruta);
  if (deLaApp(ruta) !== esperado) deMas.push(`${ruta} (${esperado ? 'debería' : 'no debería'})`);
}
ok(!deMas.length, `DE_LA_APP dice que sí solo a lo del AASA (${deMas.slice(0, 8).join(', ') || 'bien'})`);

if (SIN_NAVEGADOR) {
  console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien (sin navegador).');
  process.exit(fallos ? 1 : 0);
}

// ── 5. La barra, en el navegador ──────────────────────────────────────────
const { playwright, servidorSeguro } = await import('./_supabase_simulado.mjs');
const { webConDatos } = await import('./_web_con_datos.mjs');
const { chromium, webkit, devices } = playwright();
const web = process.env.BASE ? null : await webConDatos({ puerto: Number(process.env.PORT || 9141) });
const BASE = process.env.BASE || web.BASE;
await servidorSeguro(BASE);

const textos = new Function(`${/var TEXTOS = (\{[\s\S]*?\n {2}\});/.exec(js)[1].replace(/^/, 'return ')}`)();
const PAGINA = {
  es: '/como-funciona', en: '/en/how-it-works', ca: '/ca/com-funciona', gl: '/gl/como-funciona',
  eu: '/eu/nola-dabilen', fr: '/fr/comment-ca-marche', de: '/de/so-gehts', it: '/it/come-funziona',
};
// Un artista que no existe: una página de enlace (y «ya no existe»).
const ENLACE = { es: '/a/no-existe-1', en: '/en/a/no-existe-1', fr: '/fr/a/no-existe-1', de: '/de/a/no-existe-1' };
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const DIA = 864e5;

async function barra(nav, ruta, opciones = {}, antes = null) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, ...opciones });
  if (web) await web.conDatos(ctx);
  if (antes) await ctx.addInitScript(antes);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${BASE}${ruta}`, { waitUntil: 'domcontentloaded' });
  const b = await p.$('.barra-app');
  const d = b ? await p.evaluate(() => {
    const x = document.querySelector('.barra-app');
    const bt = x.querySelector('.ba-b');
    const cierra = x.querySelector('.ba-x');
    const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
    const fondo = (e) => {
      for (let n = e; n; n = n.parentElement) {
        const c = rgb(getComputedStyle(n).backgroundColor);
        if (c.length >= 3 && (c[3] === undefined || c[3] > 0.5)) return c;
      }
      return rgb(getComputedStyle(document.documentElement).backgroundColor).length ? rgb(getComputedStyle(document.documentElement).backgroundColor) : [255, 255, 255];
    };
    const lum = ([r, g, bb]) => [r, g, bb].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; })
      .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const contraste = (a, c) => { const [l1, l2] = [lum(a), lum(c)].sort((u, v) => v - u); return (l1 + 0.05) / (l2 + 0.05); };
    const tx = x.querySelector('.ba-t');
    return {
      texto: tx.textContent, boton: bt.hidden ? null : bt.textContent, href: bt.hidden ? null : bt.getAttribute('href'),
      rol: x.getAttribute('role'), etiqueta: x.getAttribute('aria-label'), cerrar: cierra.getAttribute('aria-label'),
      cruzOculta: cierra.querySelector('span').getAttribute('aria-hidden') === 'true',
      contraste: contraste(rgb(getComputedStyle(tx).color), fondo(tx)),
      contrasteBoton: bt.hidden ? 99 : contraste(rgb(getComputedStyle(bt).color), fondo(bt)),
      enlace: x.classList.contains('es-enlace'), ancho: document.documentElement.scrollWidth <= innerWidth,
    };
  }) : null;
  return { ctx, p, d, errores };
}

for (const [nombre, tipo] of [['chromium', chromium], ['webkit', webkit]]) {
  const nav = await tipo.launch();
  const movil = nombre === 'chromium'
    ? { userAgent: ANDROID_UA, isMobile: true, hasTouch: true }
    : { ...devices['iPhone 13'] };
  const so = nombre === 'chromium' ? 'Android' : 'iPhone';
  for (const [l, ruta] of Object.entries(PAGINA)) {
    for (const oscuro of [false, true]) {
      const { ctx, d, errores } = await barra(nav, ruta, { ...movil, colorScheme: oscuro ? 'dark' : 'light' });
      const T = textos[l];
      const modo = oscuro ? 'oscuro' : 'claro';
      if (!d) { ok(false, `${so} ${ruta} (${modo}): sale la barra`); await ctx.close(); continue; }
      if (so === 'Android') {
        ok(d.texto === T.t && d.boton === T.ab, `${so} ${ruta} (${modo}): «${d.texto}» · «${d.boton}» en su idioma`);
        ok(/^intent:\/\/auth-callback\/#Intent;scheme=app\.klendar;package=app\.klendar;/.test(d.href || ''), `${so} ${ruta}: «${T.ab}» abre la app a secas (no es de la app)`);
      } else {
        ok(d.texto === T.pronto && d.boton === null, `${so} ${ruta} (${modo}): «${d.texto}» (la app aún no está en la tienda) y sin botón`);
      }
      ok(d.rol === 'region' && d.etiqueta === 'Klendar app' && d.cerrar === T.x && d.cruzOculta,
        `${so} ${ruta} (${modo}): lector de pantalla: región «Klendar app» y «${d.cerrar}» (la × no se lee)`);
      ok(d.contraste >= 4.5 && d.contrasteBoton >= 4.5, `${so} ${ruta} (${modo}): contraste ${d.contraste.toFixed(1)} y ${d.contrasteBoton.toFixed(1)} (≥ 4,5)`);
      ok(d.ancho && !errores.length, `${so} ${ruta} (${modo}): sin salirse de la pantalla ni errores (${errores.join(' | ')})`);
      await ctx.close();
    }
  }
  // Las páginas de enlaces (aquí, un artista que no existe).
  for (const [l, ruta] of Object.entries(ENLACE)) {
    const { ctx, d } = await barra(nav, ruta, movil);
    const T = textos[l];
    ok(d && d.enlace && d.texto === (so === 'Android' ? T.te : T.pronto) && (so !== 'Android' || d.boton === T.abe),
      `${so} ${ruta} (enlace que ya no existe): «${d?.texto}» · «${d?.boton}»`);
    if (so === 'Android') {
      ok((d?.href || '').startsWith(`intent://klendar.app${ruta}#Intent;scheme=https;package=app.klendar;S.browser_fallback_url=`),
        `${so} ${ruta}: «${T.abe}» abre esa misma dirección en la app (${(d?.href || '').slice(0, 60)}…)`);
    }
    await ctx.close();
  }
  // Sin la app: Android vuelve con #sin-app y dice «muy pronto».
  if (so === 'Android') {
    const { ctx, p } = await barra(nav, '/fr/a/no-existe-1#sin-app', movil);
    const t = await p.locator('.barra-app .ba-t').textContent();
    ok(t === textos.fr.pronto && await p.locator('.barra-app .ba-b').isHidden(), `${so} sin la app (#sin-app): «${t}» y sin botón`);
    await ctx.close();
  }
  // Cerrada: no vuelve en 7 días (1 en las de enlaces).
  {
    const { ctx, p } = await barra(nav, PAGINA.de, movil);
    await p.click('.barra-app .ba-x');
    ok(await p.locator('.barra-app').count() === 0, `${so} «${textos.de.x}»: se quita`);
    await p.reload();
    ok(await p.locator('.barra-app').count() === 0, `${so} cerrada: al volver, no sale`);
    await ctx.close();
  }
  const conCierre = (hace) => `try { localStorage.setItem('klendar.barraApp', String(Date.now() - ${hace})); } catch (e) {}`;
  for (const [ruta, hace, sale, que] of [
    [PAGINA.es, 6 * DIA, false, '6 días después, no'],
    [PAGINA.es, 7 * DIA + 60e3, true, 'a los 7 días, otra vez'],
    [ENLACE.es, 0.5 * DIA, false, 'en una de enlace, medio día después, no'],
    [ENLACE.es, DIA + 60e3, true, 'en una de enlace, al día siguiente, otra vez'],
  ]) {
    const { ctx, d } = await barra(nav, ruta, movil, conCierre(hace));
    ok(!!d === sale, `${so} cerrada, ${que}`);
    await ctx.close();
  }
  // iPad (con el «Macintosh» de iPadOS y pantalla táctil) y escritorio.
  if (nombre === 'webkit') {
    const { ctx, d } = await barra(nav, PAGINA.it, {
      viewport: { width: 1024, height: 1366 },
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
      hasTouch: true, isMobile: false,
    }, "Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });");
    ok(d && d.texto === textos.it.pronto, `iPad ${PAGINA.it}: «${d?.texto}»`);
    await ctx.close();
  }
  {
    const { ctx, d } = await barra(nav, PAGINA.fr, { viewport: { width: 1280, height: 800 } });
    ok(!d, `${nombre} escritorio ${PAGINA.fr}: sin barra`);
    await ctx.close();
  }
  await nav.close();
}
await web?.cierra();
console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
