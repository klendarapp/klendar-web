// Los 8 idiomas de «Tu cuenta» y del panel (2026-10-13): para cada idioma y
// navegador (Chromium y WebKit, móvil y escritorio) abre «Tu cuenta» y el
// panel sin sesión, mira que la página dice su idioma (`<html lang>`), que el
// botón «Entrar» y el título salen traducidos, que el selector trae los 8,
// que los enlaces legales van a la página en su idioma (desde el 3-12-2026 la
// web pública está en los 8, §4zzz-web8; antes iban a la española o la
// inglesa), que sale la nota de «traducción informativa: vale la española»
// y que no hay errores en la consola. Además: `/legal/<doc>` con Accept-Language. Capturas en OUT.
//
//   SUPABASE_BLOQUEADO=1 PORT=8791 node tools/serve_dev.mjs &
//   OUT=<carpeta> node tools/idiomas_check.mjs
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { playwright, servidorSeguro, supabaseVacio } from './_supabase_simulado.mjs';

// Playwright no es dependencia del repo: el de la caché de npx (PW=ruta) o el instalado.
const { chromium, webkit } = playwright();

const BASE = process.env.BASE || 'http://localhost:8791';
// La web local no puede llegar a Supabase (ver _supabase_simulado).
await servidorSeguro(BASE);
// Las capturas, en tools/out/ (git las ignora): en la raíz se publicaban
// en klendar.app (revisión del 3-11-2026, 5.4).
const OUT = process.env.OUT || 'tools/out';
(await import('node:fs')).mkdirSync(OUT, { recursive: true });
mkdirSync(OUT, { recursive: true });
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO:', m); } else console.log('ok:', m); };

const ENTRAR = { es: 'Entrar', en: 'Log in', ca: 'Entra', gl: 'Entrar', eu: 'Hasi saioa', fr: 'Se connecter', de: 'Anmelden', it: 'Accedi' };
const LANGS = Object.keys(ENTRAR);
const NUEVOS = ['ca', 'gl', 'eu', 'fr', 'de', 'it'];
// Las páginas legales de cada idioma (a mano, no de `SLUGS`: si una cambia sin
// querer, aquí se ve).
const LEGAL = {
  en: ['/en/privacy', '/en/terms'], ca: ['/ca/privadesa', '/ca/termes'], gl: ['/gl/privacidade', '/gl/termos'], eu: ['/eu/pribatutasuna', '/eu/baldintzak'],
  fr: ['/fr/confidentialite', '/fr/conditions'], de: ['/de/datenschutz', '/de/nutzungsbedingungen'], it: ['/it/privacy', '/it/termini'],
};
// Lo que dice la nota de cada idioma: que es una traducción y que vale la española.
const NOTA = { ca: /traducció informativa.*espanyol|castell/is, gl: /tradución informativa.*(español|castelán)/is, eu: /itzulpen.*(gaztelania|espainiera)/is,
  fr: /traduction.*espagnol/is, de: /Übersetzung.*spanisch/is, it: /traduzione.*spagnol/is };

// /legal/<doc>: la redirección por idioma del navegador.
{
  const mod = await import(new URL('../functions/legal/[doc].js', import.meta.url));
  const ir = (al, forced) => {
    const url = `https://klendar.app/legal/privacy${forced ? `?lang=${forced}` : ''}`;
    return mod.onRequestGet({ request: new Request(url, { headers: { 'accept-language': al } }), params: { doc: 'privacy' } })
      .headers.get('location');
  };
  ok(ir('fr-FR,fr;q=0.9').endsWith('klendar.app/fr/confidentialite'), 'legal: francés → el suyo');
  ok(ir('de-DE').endsWith('klendar.app/de/datenschutz'), 'legal: alemán → el suyo');
  ok(ir('ca-ES-valencia,ca;q=0.9').endsWith('klendar.app/ca/privadesa'), 'legal: valenciano → catalán');
  ok(ir('eu-ES').endsWith('klendar.app/eu/pribatutasuna'), 'legal: euskera → el suyo');
  ok(ir('pt-PT').endsWith('klendar.app/privacidad'), 'legal: un idioma sin web → español');
  ok(ir('es-ES').endsWith('/privacidad'), 'legal: español');
  ok(ir('en-GB').endsWith('/en/privacy'), 'legal: inglés');
  ok(ir('fr', 'es').endsWith('/privacidad'), 'legal: ?lang=es manda');
}

// NAVS=chromium para uno solo. (WebKit para Windows se caía al pasar del
// panel sin sesión a «Tu cuenta»: ver «Panel sin sesión» abajo.)
const NAVS = (process.env.NAVS || 'chromium,webkit').split(',');
for (const [nombre, tipo] of [['chromium', chromium], ['webkit', webkit]].filter(([n]) => NAVS.includes(n))) {
  const browser = await tipo.launch();
  for (const [disp, vista] of [['movil', { width: 390, height: 844 }], ['escritorio', { width: 1280, height: 860 }]]) {
    for (const lang of LANGS) {
      const ctx = await browser.newContext({ viewport: vista, locale: 'es-ES' });
      // Lo que lee de pasada (formas de entrar, ciudades…): base vacía simulada.
      await supabaseVacio(ctx);
      const page = await ctx.newPage();
      const errores = [];
      page.on('pageerror', (e) => errores.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error' && !/favicon|supabase|Failed to load resource|ERR_|net::/i.test(m.text())) errores.push(m.text()); });

      // «Tu cuenta» sin sesión: la pantalla de entrar.
      await page.goto(`${BASE}/cuenta/entrar?lang=${lang}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1500);
      const htmlLang = await page.evaluate(() => document.documentElement.lang);
      ok(htmlLang === lang, `${nombre}/${disp}/${lang}: «Tu cuenta» <html lang=${htmlLang}>`);
      const botones = await page.locator('button, a.pill').allInnerTexts();
      ok(botones.some((b) => b.trim() === ENTRAR[lang]), `${nombre}/${disp}/${lang}: botón «${ENTRAR[lang]}»`);
      // El selector de la cabecera (el mismo en todas las páginas): los 8, y
      // marcado el de la página.
      const sel = await page.evaluate(() => {
        const ls = [...new Set([...document.querySelectorAll('header.top [data-idioma] a[data-lang]')].map((a) => a.dataset.lang))];
        return { ls, actual: document.querySelector('header.top [data-idioma] a[aria-current="true"]')?.dataset.lang };
      });
      ok(sel.ls.length === 8 && sel.actual === lang, `${nombre}/${disp}/${lang}: selector con los 8 idiomas y «${lang}» marcado (${sel.ls.length}, ${sel.actual})`);
      // Lo que se sale del ancho (alemán, sobre todo).
      const ancho = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      ok(ancho <= 1, `${nombre}/${disp}/${lang}: nada se sale a lo ancho (${ancho}px)`);
      if (NUEVOS.includes(lang) || lang === 'en') {
        // Los de privacidad y términos, en cualquier idioma: todos, los del suyo.
        const todas = ['/privacidad', '/terminos', ...Object.values(LEGAL).flat()];
        const pie = await page.evaluate((t) => [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href').replace(/[?#].*$/, '')).filter((h) => t.includes(h)), todas);
        ok(pie.length > 0 && LEGAL[lang].every((h) => pie.includes(h)) && pie.every((h) => LEGAL[lang].includes(h)), `${nombre}/${disp}/${lang}: enlaces legales a los de su idioma (${[...new Set(pie)].join(', ')})`);
      }
      await page.screenshot({ path: join(OUT, `cuenta-${lang}-${nombre}-${disp}.png`) });

      // Crear cuenta: la nota de los textos legales en los idiomas nuevos.
      await page.goto(`${BASE}/cuenta/registro?lang=${lang}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1200);
      const texto = await page.evaluate(() => document.body.innerText);
      if (NUEVOS.includes(lang)) {
        ok(NOTA[lang].test(texto), `${nombre}/${disp}/${lang}: crear cuenta dice que los textos legales son una traducción y que vale el español`);
      }
      await page.screenshot({ path: join(OUT, `registro-${lang}-${nombre}-${disp}.png`), fullPage: true });

      // Panel sin sesión: manda a la pantalla de entrar de «Tu cuenta» con su
      // idioma y la vuelta al panel. La redirección se mira sin cargarla
      // (se corta) y luego se abre esa dirección: WebKit para Windows
      // tumbaba la página (el proceso, sin ningún error de JavaScript) al
      // cargar /cuenta/entrar justo después del `location.replace` del panel.
      // Pasaba también con el panel ya cargado y sin cabeceras CSP ni
      // Permissions-Policy, y no con una página mínima que hace lo mismo ni
      // abriendo /cuenta directamente: es del motor, no de la web (Safari de
      // verdad no lo hace). Revisión del 2-11-2026.
      let destino = null;
      await page.route('**/cuenta/**', (r) => {
        if (r.request().isNavigationRequest() && !destino) { destino = r.request().url(); return r.abort(); }
        return r.continue();
      });
      await page.goto(`${BASE}/panel?lang=${lang}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1500);
      await page.unroute('**/cuenta/**');
      const dUrl = destino ? new URL(destino) : null;
      ok(dUrl && dUrl.pathname === '/cuenta/entrar' && /^\/panel(\?lang=[a-z]{2})?$/.test(dUrl.searchParams.get('destino') || '')
        // El destino lleva el idioma del enlace (`rutaDeVuelta` del panel): al entrar se vuelve en ese idioma.
        && (new URL(dUrl.searchParams.get('destino'), BASE).searchParams.get('lang') || lang) === lang
        && (dUrl.searchParams.get('lang') || 'es') === lang, `${nombre}/${disp}/${lang}: el panel sin sesión manda a entrar en su idioma (${destino})`);
      if (destino) {
        await page.goto(destino, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(1500);
      }
      const pLang = await page.evaluate(() => document.documentElement.lang);
      ok(pLang === lang, `${nombre}/${disp}/${lang}: panel <html lang=${pLang}>`);
      const pTexto = await page.evaluate(() => document.body.innerText);
      ok(lang === 'es' || !/Entra en tu panel/.test(pTexto), `${nombre}/${disp}/${lang}: panel traducido (sin «Entra en tu panel»)`);
      await page.screenshot({ path: join(OUT, `panel-${lang}-${nombre}-${disp}.png`) });

      ok(errores.length === 0, `${nombre}/${disp}/${lang}: sin errores en la consola ${errores.slice(0, 2).join(' | ')}`);
      await ctx.close();
    }
  }
  await browser.close();
}

console.log(fallos ? `\n${fallos} fallos` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
