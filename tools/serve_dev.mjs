// Servidor de desarrollo mínimo: sirve los ficheros estáticos del repo y
// ejecuta las Pages Functions de /o/, /b/ (por id o por dirección), /r/, /rp/, /v/, /cola/, /listo/, /a/, /amigo/, /cartel/, /agenda/,
// /hoy/, /con-ninos/, /ofertas/, /provincia/, /partidos/, /grupos/, /sorteos/, /sorteo/ y los sitemaps de
// agenda, negocios, planes, artistas y guías.
// No sustituye a Cloudflare; es para ver las páginas mientras se escriben.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { direccionBuena } from '../functions/_lib/direccion.js';
import { CABECERAS_ADMIN, CABECERAS_PANEL, CSP_PUBLICA } from '../functions/_lib/csp.js';
import { decideHost } from '../functions/_lib/admin.js';
import { politicaPermisos } from '../functions/_lib/permisos.js';

// En las pruebas (SUPABASE_BLOQUEADO, lo pone tools/_supabase_simulado.mjs a
// los serve_dev que lanza; a mano, SUPABASE_BLOQUEADO=1): lo que las Functions
// pidan a `*.supabase.co` se corta y no sale (ni a prod ni a dev).
const SB = process.env.SUPABASE_BLOQUEADO ? await import('./_supabase_simulado.mjs') : null;

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const PORT = Number(process.env.PORT || 8788);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2',
};

// El token de Mapbox en producción vive en las variables de Cloudflare. En
// local, si no se ha puesto a mano, se toma el de la app (env/dev.json del
// repo hermano), que nunca se sube a ningún sitio.
if (!process.env.MAPBOX_TOKEN) {
  try {
    const dev = JSON.parse(await readFile(join(ROOT, '..', 'klendar', 'env', 'dev.json'), 'utf8'));
    if (dev.MAPBOX_ACCESS_TOKEN) process.env.MAPBOX_TOKEN = dev.MAPBOX_ACCESS_TOKEN;
  } catch { /* sin mapa en local */ }
}

// Como Cloudflare Pages: las reglas de `_headers` se aplican a los ficheros
// estáticos (no a lo que devuelven las Functions). Así, en local, «Tu cuenta»,
// el panel y el admin llevan la misma CSP (y los avisos salen en la consola).
const REGLAS = [];
try {
  let actual = null;
  for (const linea of (await readFile(join(ROOT, '_headers'), 'utf8')).split(/\r?\n/)) {
    if (!linea.trim() || linea.trim().startsWith('#')) continue;
    if (!/^\s/.test(linea)) {
      // En `_headers` solo hay rutas con `*`: lo demás se toma literal.
      const patron = linea.trim().split('*').map((t) => t.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
      actual = { re: new RegExp(`^${patron}$`), poner: [], quitar: [] };
      REGLAS.push(actual);
    } else if (actual) {
      const t = linea.trim();
      if (t.startsWith('!')) actual.quitar.push(t.slice(1).trim().toLowerCase());
      else { const i = t.indexOf(':'); actual.poner.push([t.slice(0, i).trim().toLowerCase(), t.slice(i + 1).trim()]); }
    }
  }
} catch { /* sin _headers */ }
const cabecerasDe = (ruta) => {
  const h = {};
  for (const r of REGLAS) {
    if (!r.re.test(ruta)) continue;
    for (const q of r.quitar) delete h[q];
    for (const [k, v] of r.poner) h[k] = h[k] ? `${h[k]}, ${v}` : v;
  }
  return h;
};

// `_routes.json`: lo de `exclude` no pasa por las Functions (ni por el middleware).
let FUERA = [];
try {
  FUERA = JSON.parse(await readFile(join(ROOT, '_routes.json'), 'utf8')).exclude
    .map((r) => new RegExp(`^${r.split('*').map((t) => t.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`));
} catch { /* sin _routes.json: todo pasa */ }
const FUERA_DE_FUNCTIONS = (ruta) => FUERA.some((re) => re.test(ruta));

// Como Cloudflare Pages: `/privacidad` es `privacidad.html` y `/` es `index.html`.
const aFichero = (ruta) => (ruta === '/captcha/' ? '/captcha.html' : ruta.endsWith('/') ? `${ruta}index.html` : extname(ruta) ? ruta : `${ruta}.html`);

const load = (p) => import(`file://${join(ROOT, p).replace(/\\/g, '/')}`);

createServer(async (req, res) => {
  // El host de verdad: `admin.localhost:<puerto>` hace de admin.klendar.app
  // (§4zzz-admindom; Chromium y WebKit resuelven `*.localhost` solos).
  const url = new URL(req.url, `http://${req.headers.host || `localhost:${PORT}`}`);
  const path = url.pathname;
  // Para las pruebas (servidorSeguro de _supabase_simulado): ¿corta Supabase y dónde lo apunta?
  // tools/web8_check.mjs: lo que ha faltado en los diccionarios de los
  // idiomas nuevos (con KLENDAR_WEB8_FALTAN=1; functions/_lib/traduce.js).
  if (path === '/__web8_faltan') {
    const { faltan } = await load('functions/_lib/traduce.js');
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(faltan()));
    return;
  }
  if (path === '/__supabase_bloqueado') {
    res.writeHead(200, { 'content-type': 'application/json' });
    // `pid`: la prueba que lo ha lanzado sabe que contesta él y no otro en ese puerto.
    res.end(JSON.stringify({ bloqueado: Boolean(SB), registro: SB ? SB.REGISTRO : null, pid: process.pid }));
    return;
  }
  // Como functions/_middleware.js: las direcciones van sin barra al final
  // (/privacidad, /cuenta/entrar); lo viejo, con un 301 a la buena.
  const buena = direccionBuena(path);
  // Como functions/_middleware.js (_lib/admin.js): el admin en la raíz de
  // admin.localhost (`/`, las rutas de sus apartados y `/carta`, reescritos a
  // sus ficheros; §4zzz-adminlimpio); `/admin…`, la
  // 404 normal en los dos hosts. El panel, en `/panel` y `/panel/<pantalla>…`
  // (§4zzz-panellimpio, _lib/panel.js). Lo que `_routes.json` deja fuera de las
  // Functions (assets, config.js…) no pasa por aquí, como en Cloudflare.
  const host = !FUERA_DE_FUNCTIONS(path) && (req.method === 'GET' || req.method === 'HEAD') ? decideHost(url, buena) : null;
  if (host?.salto) {
    res.writeHead(301, { Location: host.salto });
    res.end();
    return;
  }
  if (host?.noExiste) {
    res.writeHead(404, { ...cabecerasDe('/404.html'), 'content-type': TYPES['.html'] });
    res.end(req.method === 'HEAD' ? undefined : await readFile(join(ROOT, '404.html')));
    return;
  }
  if (host?.reescribe) {
    res.writeHead(200, { ...(host.zona === 'panel' ? CABECERAS_PANEL : CABECERAS_ADMIN), 'content-type': TYPES['.html'] });
    res.end(req.method === 'HEAD' ? undefined : await readFile(join(ROOT, aFichero(host.reescribe))));
    return;
  }
  if (buena !== path && (req.method === 'GET' || req.method === 'HEAD')) {
    res.writeHead(301, { Location: `${buena}${url.search}` });
    res.end();
    return;
  }
  try {
    let mod = null; let params = {};
    let m;
    // El prefijo /en/ elige la versión inglesa de la misma página.
    const en = path.startsWith('/en/') ? 'en/' : '';
    const rest = en ? path.slice(3) : path;
    // Los idiomas nuevos (/ca/…, /fr/…; §4zzz-web8): su entrada, como en
    // Cloudflare (functions/<idioma>/[[ruta]].js; apagados, sigue a lo estático).
    if ((m = path.match(/^\/(ca|gl|eu|fr|de|it)(\/.*)?$/))) { mod = await load(`functions/${m[1]}/[[ruta]].js`); params = { ruta: (m[2] || '').split('/').filter(Boolean) }; }
    else if ((m = rest.match(/^\/o\/([^/]+)\/?$/))) { mod = await load(`functions/${en}o/[id].js`); params = { id: m[1] }; }
    // El cartel del local: /cartel/local/<código> y /en/poster/venue/<código>.
    else if ((m = rest.match(/^\/(cartel\/local|poster\/venue)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'poster/venue' : 'cartel/local'}/[token].js`); params = { token: m[2] }; }
    // Los carteles de mesa: /cartel/mesa/<código> y /en/poster/table/<código>.
    else if ((m = rest.match(/^\/(cartel\/mesa|poster\/table)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'poster/table' : 'cartel/mesa'}/[token].js`); params = { token: m[2] }; }
    // /m/<…>: el QR de mesa (/m/<código>, /en/m/<código>) y «Dar en el
    // momento» (/m/<clave>.<ventana>.<firma>, a «Tu cuenta»).
    else if ((m = rest.match(/^\/m\/([^/]+)\/?$/))) { mod = await load(`functions/${en}m/[token].js`); params = { token: m[1] }; }
    // El cartel de la cola virtual: /cartel/cola/<código> y /en/poster/queue/<código>.
    else if ((m = rest.match(/^\/(cartel\/cola|poster\/queue)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'poster/queue' : 'cartel/cola'}/[code].js`); params = { code: m[2] }; }
    // El cartel de «Te aviso cuando esté listo»: /cartel/listo/<código> y /en/poster/ready/<código>.
    else if ((m = rest.match(/^\/(cartel\/listo|poster\/ready)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'poster/ready' : 'cartel/listo'}/[code].js`); params = { code: m[2] }; }
    // «Te aviso cuando esté listo» (el QR del mostrador): /listo/<código> y /en/ready/<código>.
    else if ((m = rest.match(en ? /^\/(ready)\/([^/]+)\/?$/ : /^\/(listo)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'ready' : 'listo'}/[code].js`); params = { code: m[2] }; }
    // La cola virtual (el QR del cartel): /cola/<código> y /en/queue/<código>.
    else if ((m = rest.match(en ? /^\/(queue)\/([^/]+)\/?$/ : /^\/(cola)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'queue' : 'cola'}/[code].js`); params = { code: m[2] }; }
    // La pegatina de escaparate: /cartel/pegatina[/<id>] y /en/poster/sticker[/<id>] (sin id, la genérica).
    else if ((m = rest.match(/^\/(cartel\/pegatina|poster\/sticker)\/?$/))) { mod = await load(`functions/${en}${en ? 'poster/sticker' : 'cartel/pegatina'}/index.js`); params = {}; }
    else if ((m = rest.match(/^\/(cartel\/pegatina|poster\/sticker)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'poster/sticker' : 'cartel/pegatina'}/[id].js`); params = { id: m[2] }; }
    else if ((m = rest.match(/^\/(cartel|poster)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'poster' : 'cartel'}/[id].js`); params = { id: m[2] }; }
    // «Compartir en historias»: /historia/<o|b|c|s>/<…> y /en/story/<o|b|c|s>/<…>.
    else if ((m = rest.match(/^\/(historia|story)\/([obcs])\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'story' : 'historia'}/[kind]/[id].js`); params = { kind: m[2], id: m[3] }; }
    else if ((m = rest.match(/^\/b\/([^/]+)\/?$/))) { mod = await load(`functions/${en}b/[id].js`); params = { id: m[1] }; }
    // La página de un artista: /a/<slug> y /en/a/<slug>.
    else if ((m = rest.match(/^\/a\/([^/]+)\/?$/))) { mod = await load(`functions/${en}a/[slug].js`); params = { slug: m[1] }; }
    // En inglés la cartelera se llama «what's on», no «agenda».
    else if ((m = rest.match(/^\/(agenda|whats-on)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'whats-on' : 'agenda'}/[city].js`); params = { city: m[2] }; }
    else if (/^\/(agenda|whats-on)\/?$/.test(rest)) { mod = await load(`functions/${en}${en ? 'whats-on' : 'agenda'}/index.js`); }
    // «Qué hacer hoy en <ciudad>»: /hoy/<ciudad>/ y /en/today/<city>/.
    else if ((m = rest.match(/^\/(hoy|today)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'today' : 'hoy'}/[city].js`); params = { city: m[2] }; }
    else if (/^\/(hoy|today)\/?$/.test(rest)) { mod = await load(`functions/${en}${en ? 'today' : 'hoy'}/index.js`); }
    // «Ofertas en <municipio>»: /ofertas/<m> y /en/deals/<m>; la provincia: /provincia/<p> y /en/province/<p>.
    else if ((m = rest.match(/^\/(ofertas|deals)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'deals' : 'ofertas'}/[city].js`); params = { city: m[2] }; }
    else if ((m = rest.match(/^\/(provincia|province)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'province' : 'provincia'}/[slug].js`); params = { slug: m[2] }; }
    // «Planes con niños en <ciudad>»: /con-ninos/<ciudad>/ y /en/kids/<city>/.
    else if ((m = rest.match(/^\/(con-ninos|kids)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'kids' : 'con-ninos'}/[city].js`); params = { city: m[2] }; }
    else if (/^\/(con-ninos|kids)\/?$/.test(rest)) { mod = await load(`functions/${en}${en ? 'kids' : 'con-ninos'}/index.js`); }
    // Explorar, categoria dentro de una ciudad y colecciones.
    else if ((m = rest.match(/^\/(explorar|explore)\/?$/))) { mod = await load(`functions/${en}${en ? 'explore' : 'explorar'}/index.js`); }
    else if ((m = rest.match(/^\/(descubre|discover)\/?$/))) { mod = await load(`functions/${en}${en ? 'discover' : 'descubre'}/index.js`); }
    else if ((m = rest.match(/^\/(agenda|whats-on)\/([^/]+)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'whats-on' : 'agenda'}/[city]/[category].js`); params = { city: m[2], category: m[3] }; }
    else if ((m = rest.match(/^\/(coleccion|collection)\/([^/]+)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'collection' : 'coleccion'}/[slug]/[city].js`); params = { slug: m[2], city: m[3] }; }
    else if ((m = rest.match(/^\/(coleccion|collection)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'collection' : 'coleccion'}/[slug].js`); params = { slug: m[2] }; }
    // «Dónde ver el partido»: /partidos/[<id>] y /en/matches/[<id>].
    else if ((m = rest.match(/^\/(partidos|matches)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'matches' : 'partidos'}/[id].js`); params = { id: m[2] }; }
    else if (/^\/(partidos|matches)\/?$/.test(rest)) { mod = await load(`functions/${en}${en ? 'matches' : 'partidos'}/index.js`); }
    // «Grupos y empresas» y «Sorteos» (tanda C): /grupos/, /sorteos/,
    // /sorteo/<id>[/bases] y en inglés /en/groups/, /en/giveaways/,
    // /en/giveaway/<id>[/rules].
    else if (/^\/(grupos|groups)\/?$/.test(rest)) { mod = await load(`functions/${en}${en ? 'groups' : 'grupos'}/index.js`); }
    else if (/^\/(sorteos|giveaways)\/?$/.test(rest)) { mod = await load(`functions/${en}${en ? 'giveaways' : 'sorteos'}/index.js`); }
    else if ((m = rest.match(/^\/(sorteo\/([^/]+)\/bases|giveaway\/([^/]+)\/rules)\/?$/))) { mod = await load(`functions/${en}${en ? 'giveaway/[id]/rules' : 'sorteo/[id]/bases'}.js`); params = { id: m[2] || m[3] }; }
    else if ((m = rest.match(/^\/(sorteo|giveaway)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'giveaway' : 'sorteo'}/[id].js`); params = { id: m[2] }; }
    // Las guías de temporada: /guia/<slug>[/<municipio>] y /en/guide/….
    else if ((m = rest.match(/^\/(guia|guide)\/([^/]+)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'guide' : 'guia'}/[slug]/[city].js`); params = { slug: m[2], city: m[3] }; }
    else if ((m = rest.match(/^\/(guia|guide)\/([^/]+)\/?$/))) { mod = await load(`functions/${en}${en ? 'guide' : 'guia'}/[slug].js`); params = { slug: m[2] }; }
    // El enlace de amigo: /amigo/<código> y /en/friend/<código>.
    else if ((m = path.match(/^\/amigo\/([^/]+)\/?$/))) { mod = await load('functions/amigo/[code].js'); params = { code: m[1] }; }
    else if ((m = path.match(/^\/en\/friend\/([^/]+)\/?$/))) { mod = await load('functions/en/friend/[code].js'); params = { code: m[1] }; }
    else if ((m = path.match(/^\/r\/([^/]+)\/?$/))) { mod = await load('functions/r/[code].js'); params = { code: m[1] }; }
    // El QR de cliente (bonos): /c/<clave>.<ventana>.<firma>.
    else if ((m = path.match(/^\/c\/([^/]+)\/?$/))) { mod = await load('functions/c/[token].js'); params = { token: m[1] }; }
    // El enlace de un RRPP: /rp/<código> y /en/rp/<código>.
    else if ((m = path.match(/^\/rp\/([^/]+)\/?$/))) { mod = await load('functions/rp/[code].js'); params = { code: m[1] }; }
    else if ((m = path.match(/^\/en\/rp\/([^/]+)\/?$/))) { mod = await load('functions/en/rp/[code].js'); params = { code: m[1] }; }
    // El QR del cartel del local: a la ficha del negocio.
    // «Klendar en la tele»: el QR de la tele por enlazar, al panel.
    else if ((m = path.match(/^\/tv\/enlazar\/([^/]+)\/?$/))) { mod = await load('functions/tv/enlazar/[code].js'); params = { code: m[1] }; }
    else if ((m = path.match(/^\/v\/([^/]+)\/?$/))) { mod = await load('functions/v/[token].js'); params = { token: m[1] }; }
    // «Tus planes en tu calendario»: /cal/<token>.ics.
    else if ((m = path.match(/^\/cal\/([^/]+)$/))) { mod = await load('functions/cal/[token].js'); params = { token: m[1] }; }
    else if ((m = path.match(/^\/baja\/([^/]+)\/?$/))) { mod = await load('functions/baja/[token].js'); params = { token: m[1] }; }
    // Los enlaces del correo de «Avísame cuando Klendar llegue».
    else if ((m = path.match(/^\/avisame\/(confirmar|baja)\/([^/]+)\/?$/))) { mod = await load(`functions/avisame/${m[1]}/[token].js`); params = { token: m[2] }; }
    else if ((m = path.match(/^\/widget\/([^/]+)\/?$/))) { mod = await load('functions/widget/[id].js'); params = { id: m[1] }; }
    // «Tu cuenta»: la misma página en cualquier /cuenta/… (como en Cloudflare).
    else if (/^\/cuenta(\/|$)/.test(path)) { mod = await load('functions/cuenta/[[ruta]].js'); }
    else if (path === '/api/mapbox-token') { mod = await load('functions/api/mapbox-token.js'); }
    else if (path === '/sitemap-agenda.xml') { mod = await load('functions/sitemap-agenda.xml.js'); }
    else if (path === '/sitemap-negocios.xml') { mod = await load('functions/sitemap-negocios.xml.js'); }
    else if (path === '/sitemap-artistas.xml') { mod = await load('functions/sitemap-artistas.xml.js'); }
    else if (path === '/sitemap-planes.xml') { mod = await load('functions/sitemap-planes.xml.js'); }
    else if (path === '/sitemap-guias.xml') { mod = await load('functions/sitemap-guias.xml.js'); }

    if (mod) {
      // POST (los botones de /baja/ y /avisame/), si la página lo tiene.
      const post = req.method === 'POST' && mod.onRequestPost;
      // Con la cookie y la sesión de la ficha (`x-klendar-sesion`, la que manda
      // /assets/ficha-con-codigo.js; revisión 3-12, A14), como en Cloudflare.
      const request = new Request(`https://klendar.app${path}${url.search}`, { method: post ? 'POST' : 'GET', headers: { 'accept-language': 'es', ...(req.headers.cookie ? { cookie: req.headers.cookie } : {}),
        ...(req.headers['x-klendar-sesion'] ? { 'x-klendar-sesion': req.headers['x-klendar-sesion'] } : {}) } });
      // `request.cf` de Cloudflare (la zona aproximada de la conexión) no existe
      // en local: CF_PRUEBA='{"country":"ES","city":"Madrid","latitude":"40.41","longitude":"-3.70"}'
      // lo simula, para probar «Ubicación aproximada».
      if (process.env.CF_PRUEBA) Object.defineProperty(request, 'cf', { value: JSON.parse(process.env.CF_PRUEBA) });
      // `env.ASSETS` y `next()` de Pages: lo estático, con su `_headers`.
      const SIGUE = Symbol('sigue');
      const ASSETS = { fetch: async (r) => {
        const ruta = new URL(r.url).pathname;
        return new Response(await readFile(join(ROOT, aFichero(ruta))), { headers: { ...cabecerasDe(ruta), 'content-type': TYPES[extname(aFichero(ruta))] || 'application/octet-stream' } });
      } };
      const out = await (post ? mod.onRequestPost : mod.onRequestGet)({ request, params, env: { ...process.env, ASSETS }, next: async () => SIGUE });
      if (out !== SIGUE) {
      const cabeceras = Object.fromEntries(out.headers);
      // Como functions/_middleware.js: lo que pintan las Functions lleva la CSP
      // pública si no trae la suya (§4zzz-csp). Sin nonce: en local Cloudflare
      // no mete su script.
      if (!cabeceras['content-security-policy']) cabeceras['content-security-policy'] = CSP_PUBLICA;
      // Y la misma Permissions-Policy (dónde se puede usar la ubicación; _lib/permisos.js).
      if (!cabeceras['permissions-policy']) cabeceras['permissions-policy'] = politicaPermisos(path);
      if (cabeceras.location) cabeceras.location = cabeceras.location.replace(/^https:\/\/klendar\.app/, '');
      res.writeHead(out.status, cabeceras);
      // En local, sin el contador de Cloudflare (su servidor no acepta
      // localhost y la consola se llenaba de errores que en producción no hay).
      let html = (await out.text()).replace(/<script defer src="https:\/\/static\.cloudflareinsights\.com[^>]*><\/script>/g, '');
      // Pruebas: las Functions leen de un Supabase falso (SUPABASE_URL) y el
      // navegador habla con el de config.js (SUPABASE_URL_NAVEGADOR), que la
      // prueba simula; como en producción, la página y config.js dicen el mismo.
      if (process.env.SUPABASE_URL_NAVEGADOR && process.env.SUPABASE_URL) html = html.split(process.env.SUPABASE_URL).join(process.env.SUPABASE_URL_NAVEGADOR);
      res.end(html);
      return;
      }
    }

    const file = aFichero(path);
    const buf = await readFile(join(ROOT, file));
    res.writeHead(200, { ...cabecerasDe(path), 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(buf);
  } catch (e) {
    // Como Cloudflare: si no existe, la 404.html más cercana (/en/404.html
    // para /en/…). Una carpeta sin página (/assets/fonts) también es un 404.
    if (e.code === 'ENOENT' || e.code === 'EISDIR') {
      try {
        // La de su idioma si la hay (/fr/404.html con los idiomas nuevos encendidos).
        const pre = /^\/(en|ca|gl|eu|fr|de|it)(\/|$)/.exec(path)?.[1];
        let nf; let cual = '/404.html';
        try { nf = pre ? await readFile(join(ROOT, `${pre}/404.html`)) : null; if (nf) cual = `/${pre}/404.html`; } catch { nf = null; }
        nf = nf || await readFile(join(ROOT, '404.html'));
        res.writeHead(404, { ...cabecerasDe(cual), 'content-type': TYPES['.html'] });
        res.end(nf);
        return;
      } catch { /* sin 404.html: el texto de abajo */ }
    }
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(`404 ${e.message}`);
  }
}).listen(PORT, () => console.log(`http://localhost:${PORT}`));
