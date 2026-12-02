// Página de enlace compartido (/o/<id>, /b/<id>) con Open Graph dinámico.
// Se ejecuta en Cloudflare Pages Functions; lee la ficha pública de Supabase
// (clave publishable, la misma que lleva la app) y devuelve la misma página
// que 404.html pero con título, descripción e imagen del contenido, para que
// WhatsApp, Telegram, X, etc. muestren una vista previa útil.

import { enDe, rx, scriptsIdioma, trObj, tx } from './traduce.js';
import { siteHeader } from './chrome.js';
import KZ from '../../assets/zona.js';
import { idiomaDeCabecera } from './idioma.js';

// A qué Supabase apuntamos. Lo mandan las variables de Cloudflare Pages
// (SUPABASE_URL / SUPABASE_KEY) y, si no están, se usa dev, que es lo que hay
// hoy. Igual que `/config.js` para el panel: un solo sitio que cambiar.
let CFG = {
  url: 'https://hcxurneiftwyxuebpndf.supabase.co',
  key: 'sb_publishable_k8KYqQGIYsoI38kZzaeK3A_vPJ0PdJK',
};

/** ¿Estamos enseñando los datos de dev (negocios y ofertas de prueba)? Mientras
 * sí, las páginas con datos no se indexan: Google no debe guardar negocios
 * inventados ni fotos de relleno con el nombre de Klendar. Se apaga solo el
 * día que la web apunte a prod. */
export const datosDePrueba = () => CFG.url.includes('dpbbtgwxrlqlplbrtjuq');

/** Dirección y clave pública de Supabase (para lo que se llama desde el navegador). */
export const supabasePublic = () => ({ ...CFG });

/** Cada petición pasa por aquí antes de tocar la base. */
export function configure(env) {
  if (env?.SUPABASE_URL && env?.SUPABASE_KEY) {
    CFG = { url: env.SUPABASE_URL, key: env.SUPABASE_KEY };
  }
}
const BASE = 'https://klendar.app';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Cloudflare Web Analytics (sin cookies). En las páginas estáticas lo mete
 * Cloudflare solo; las que pintan las Functions no lo llevan, así que va aquí.
 * El token es público: Cloudflare lo escribe en el HTML de cada página. */
export const CONTADOR = `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "2b00b2503582440ea0309eee67d10210"}'></script>`;

/** Los errores del navegador van a «Errores de la web» del admin
 * (assets/errores.js). Estas páginas no cargan config.js: la dirección y la
 * clave pública de Supabase van en la etiqueta (las mismas que usa la
 * Function, que manda sobre config.js). En el <head>, antes que los demás. */
export const ERRORES_V = '20261123admin';
// `async`: sin frenar el primer pintado; se pide el primero y corre antes que
// los `defer` (`document.currentScript` sigue valiendo para leer data-*).
export const erroresScript = () =>
  `<script src="/assets/errores.js?v=${ERRORES_V}" async data-url="${esc(CFG.url)}" data-key="${esc(CFG.key)}"></script>`;

// La tabla, una sola vez (antes, un objeto nuevo por cada carácter escapado; RUNBOOK §4zzz-cpu-web).
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

/**
 * Compilar al arrancar (RUNBOOK §4zzz-cpu-web). V8 compila cada función la
 * primera vez que se llama, y en una copia nueva de la Function (con poco
 * tráfico, casi todas) eso caía dentro de la primera petición: solo compilar
 * `explorePage` (96 KB de código) eran ~5 ms de los 10 de CPU del plan gratis.
 * Lo que se hace al cargar el módulo no cuenta en la petición (Cloudflare lo
 * mide aparte: «startup time», 1 s). Una función de página llamada con
 * `ARRANQUE` vuelve en su primera línea sin hacer nada (ni red, ni cachés),
 * pero ya queda compilada.
 */
export const ARRANQUE = Symbol('arranque');
/** Llama a cada una con `ARRANQUE`; nada de lo que pase aquí puede tumbar el arranque. */
export function compilaAlArrancar(...fns) {
  for (const f of fns) {
    try {
      const r = f(ARRANQUE);
      if (r && typeof r.catch === 'function') r.catch(() => {});
    } catch { /* nada */ }
  }
}
export const isUuid = (s) => UUID.test(s || '');
/** Un valor para meterlo en un `<script>` en línea: JSON con `<`, U+2028 y
 *  U+2029 escapados. `JSON.stringify` solo no basta: un nombre de negocio con
 *  «</script>» cerraría el bloque (revisión de seguridad, 20-11). */
export const jsonEnScript = (v) => (JSON.stringify(v) ?? 'null')
  .replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/** El servidor no ha contestado (caído, sin red, 500). No es que no exista. */
export class BackendDown extends Error {}

/** Lo más que se espera a la base al pintar una página (ms): si no contesta,
 * `BackendDown` («Ahora mismo no podemos cargar…», 503), no una página que
 * no acaba de llegar. Sin tope, una petición colgada de la base dejaba
 * esperando a esa visita y a todas las que compartían su llamada en `memo`.
 * (Las pruebas lo bajan con `KLENDAR_ESPERA_MS`.) */
export const esperaBase = () => (typeof process !== 'undefined' && Number(process?.env?.KLENDAR_ESPERA_MS)) || 10_000;
/** `fetch` a la base con el tope de `esperaBase()`; el cuerpo, también dentro. */
export async function fetchBase(quien, url, init) {
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(esperaBase()) });
    if (!r.ok) throw new BackendDown(`${quien}: ${r.status}`);
    return await r.text();
  } catch (e) {
    if (e instanceof BackendDown) throw e;
    throw new BackendDown(`${quien}: ${e.message}`);
  }
}

// ── Listas comunes, un rato en memoria (rendimiento, Iván, 18-11) ─────────
// Las ciudades, las categorías, las colecciones, las «Populares» de «Busca tu
// municipio» y el municipio de un slug las piden casi todas las páginas (y
// alguna, dos veces): cambian poco y prod iba saturada (`search_municipalities`
// con `p_q: ''` en cada Explorar, 209 ms de media). Se guardan en la memoria
// de cada copia de la Function (`MEMO`, minutos), solo lo que va sin
// cabeceras de quien mira (ni +18 ni sesión) y solo las respuestas buenas; dos
// peticiones a la vez comparten la misma llamada. Se guarda el texto y se lee
// cada vez: nadie puede cambiar lo guardado para la siguiente visita. Solo en
// Cloudflare (o con `KLENDAR_MEMO=1`): las pruebas de tools/ cambian sus
// datos de mentira entre una página y otra.
const MIN = 60_000;
const MEMO = {
  public_cities: 10 * MIN,
  public_categories: 10 * MIN,
  public_collections: 10 * MIN,
  // Lo publicado en cada municipio, para los umbrales de los buscadores (`_lib/seo.js`).
  public_seo_places: 10 * MIN,
  resolve_municipality: 60 * MIN,
  rated_sort_available: 10 * MIN,
  // Solo las «Populares» (sin texto): lo que se escribe va desde el navegador.
  search_municipalities: (args) => (args && args.p_q === '' && Object.keys(args).length === 1 ? 30 * MIN : 0),
  'tabla:cities': 10 * MIN,
  'tabla:categories': 10 * MIN,
};
const MEMO_MAX = 400;
const memo = new Map(); // clave → { hasta, texto } o { promesa }
const memoEncendida = () => (typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers')
  || typeof globalThis.caches?.default?.match === 'function'
  || (typeof process !== 'undefined' && process?.env?.KLENDAR_MEMO === '1');

/** Cuánto se puede recordar esta llamada (ms; 0: nada). */
function msDeMemo(nombre, args, extra) {
  if (extra && Object.keys(extra).length) return 0;
  const m = MEMO[nombre];
  const ms = typeof m === 'function' ? m(args) : m || 0;
  return ms > 0 && memoEncendida() ? ms : 0;
}

/** El texto de la respuesta: de la memoria o de `pide()` (que da el texto o lanza). */
async function conMemo(nombre, clave, ms, pide) {
  if (!ms) return pide();
  const k = `${CFG.url}|${nombre}|${clave}`;
  const ahora = Date.now();
  const g = memo.get(k);
  if (g?.texto != null && g.hasta > ahora) return g.texto;
  if (g?.promesa) return g.promesa;
  const promesa = (async () => {
    try {
      const texto = await pide();
      JSON.parse(texto); // lo que no se puede leer no se recuerda (lanza aquí)
      memo.delete(k);
      if (memo.size >= MEMO_MAX) memo.delete(memo.keys().next().value);
      memo.set(k, { hasta: Date.now() + ms, texto });
      return texto;
    } catch (e) {
      // Un fallo no se recuerda; si había algo de antes, vuelve a valer un rato.
      if (g?.texto != null) { memo.set(k, { hasta: Date.now() + MIN, texto: g.texto }); return g.texto; }
      memo.delete(k);
      throw e;
    }
  })();
  memo.set(k, { ...(g?.texto != null ? { texto: g.texto, hasta: 0 } : {}), promesa });
  return promesa;
}

/** Solo para las pruebas: vacía la memoria. */
export const olvidaMemo = () => memo.clear();

async function postRpc(fn, args, extra) {
  const ms = msDeMemo(fn, args, extra);
  const texto = await conMemo(fn, JSON.stringify(args ?? {}), ms, () => fetchBase(fn, `${CFG.url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    // `extra`: p. ej. «18 o más» (`x-klendar-18`, ver `cabeceraEdad`).
    headers: { apikey: CFG.key, 'Content-Type': 'application/json', ...(extra || {}) },
    body: JSON.stringify(args),
  }));
  return JSON.parse(texto);
}

export async function rpc(fn, args, extra = null) {
  const data = await postRpc(fn, args, extra);
  return Array.isArray(data) ? data[0] || null : data;
}

/** Igual que `rpc`, pero para funciones que devuelven una lista. */
export async function rpcAll(fn, args, extra = null) {
  const data = await postRpc(fn, args, extra);
  return Array.isArray(data) ? data : [];
}

/** Lee filas de una tabla pública (con su RLS de lectura) por REST.
 * `query` va tal cual detrás del `?`: `select=...&business_id=eq.X`. */
export async function rows(table, query) {
  const ms = msDeMemo(`tabla:${table}`, null, null);
  const texto = await conMemo(`tabla:${table}`, query, ms, () => fetchBase(table, `${CFG.url}/rest/v1/${table}?${query}`, {
    headers: { apikey: CFG.key },
  }));
  const data = JSON.parse(texto);
  return Array.isArray(data) ? data : [];
}

/** «mié 24 sept, 18:00» en la hora del negocio (`tz`; sin ella, Madrid). */
export const fmtWhen = (iso, lang, tz) => KZ.fmt(iso, tz, tx(enDe(lang), 'es-ES', 'en-GB'), {
  weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

export function render({ lang, path, kind, title, description, image, ogTitle, ogDescription, jsonLd, notFound = false }) {
  const en = enDe(lang);
  const S = trObj(en, { open: 'Abrir en la app', gp: 'Google Play · próximamente', as: 'App Store · próximamente', home: 'Ir a klendar.app', d: 'Si tienes la app instalada, se abrirá sola. Si no, descárgala y vuelve a abrir el enlace.', nf: 'Página no encontrada', inv: 'El enlace no es válido.', near: 'Ver qué hay cerca', how: 'Cómo funciona', biz: 'Negocios', sup: 'Soporte' }, { open: 'Open in the app', gp: 'Google Play · coming soon', as: 'App Store · coming soon', home: 'Go to klendar.app', d: "If you have the app installed, it'll open automatically. If not, download it and open the link again.", nf: 'Page not found', inv: "This link isn't valid.", near: "See what's nearby", how: 'How it works', biz: 'Businesses', sup: 'Support' });
  const t = notFound ? S.nf : title;
  const desc = notFound ? S.inv : (description || S.d);
  const og = image || `${BASE}/assets/og.png`;
  const intent = `intent://klendar.app${path}#Intent;scheme=https;package=app.klendar;S.browser_fallback_url=${encodeURIComponent(BASE + '/')};end`;
  const head = [
    `<title>${esc(ogTitle || t)} · Klendar</title>`,
    `<meta name="description" content="${esc(ogDescription || desc)}">`,
    `<meta name="robots" content="${notFound || datosDePrueba() ? 'noindex' : 'index, follow'}">`,
    `<link rel="canonical" href="${BASE}${esc(path)}">`,
    '<meta property="og:site_name" content="Klendar">',
    `<meta property="og:type" content="${kind === 'b' ? 'business.business' : 'website'}">`,
    `<meta property="og:title" content="${esc(ogTitle || t)}">`,
    `<meta property="og:description" content="${esc(ogDescription || desc)}">`,
    `<meta property="og:image" content="${esc(og)}">`,
    `<meta property="og:url" content="${BASE}${esc(path)}">`,
    `<meta property="og:locale" content="${tx(en, 'es_ES', 'en_GB')}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${esc(ogTitle || t)}">`,
    `<meta name="twitter:description" content="${esc(ogDescription || desc)}">`,
    `<meta name="twitter:image" content="${esc(og)}">`,
    jsonLd ? `<script type="application/ld+json">${jsonEnScript(jsonLd)}</script>` : '',
  ].join('\n');
  const hero = image && !notFound ? `<img class="hero-img" src="${esc(image)}" alt="" fetchpriority="high">` : '<img class="logo" src="/assets/icon-192.png" alt="Klendar" width="72" height="72">';
  const open = notFound ? '' : `<a id="open" class="pill accent" href="${esc(intent)}" data-web="${BASE}${esc(path)}">${S.open}</a>`;
  // Sin nada que abrir, una salida (no las tiendas, que aún no están); y los
  // botones uno debajo de otro, del mismo ancho (`.vacio-botones`).
  const botones = notFound
    ? `<a class="pill accent" href="${rx(en, '/explorar', '/en/explore')}">${S.near}</a>`
    : `${open}
  <a class="pill" href="#" aria-disabled="true">${S.gp}</a>
  <a class="pill" href="#" aria-disabled="true">${S.as}</a>`;
  return `<!doctype html>
<html lang="${en || 'es'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${erroresScript()}${scriptsIdioma(en)}
${head}
<meta name="theme-color" content="#0A0A0A">
<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" type="image/png" sizes="96x96" href="/assets/favicon-96.png"><link rel="manifest" href="/site.webmanifest">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="preload" href="/assets/fonts/manrope-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/sora-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/site.css?v=20261202abajo">
<style>.open .card{max-width:460px}.open .hero-img{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:18px;margin-bottom:14px}.open .meta{color:var(--ink-2);font-size:14px;margin:0 0 12px}</style>
</head>
<body>
${siteHeader(lang, '/', '/en')}
<div class="open"><div class="card">
  ${hero}
  <h1>${esc(t)}</h1>
  <p class="meta">${esc(desc)}</p>
  <div class="vacio-botones">${botones}</div>
  <p style="margin-top:16px;font-size:13px"><a href="/">${S.home}</a></p>
</div></div>
<script src="/assets/abrir-app.js?v=1" data-modo="salta"></script>
${CONTADOR}
</body></html>`;
}

/**
 * Contenido +18 sin cuenta (Iván, 2026-10-27; GLOSARIO «Contenido para
 * mayores»): lo que se contestó a «¿Tienes 18 años o más?» en este navegador
 * (cookie `klendar_18`: '1' o '0'; con sesión, la pone la cuenta). null si
 * no se ha contestado.
 */
export function edadDeclarada(request) {
  const m = /(?:^|;\s*)klendar_18=([01])(?![0-9])/.exec(request?.headers?.get('cookie') || '');
  return m ? m[1] : null;
}

/** La cabecera que lee la base (`viewer_sees_adults()`) con «18 o más». */
export const cabeceraEdad = (edad) => (edad === '1' ? { 'x-klendar-18': '1' } : null);

/** El interruptor de la pregunta (`app_config.adults_gate`); 60 s en memoria.
 * Sin respuesta de la base, encendido. */
let PUERTA = { valor: true, hasta: 0 };
export async function preguntaEdadEncendida() {
  if (Date.now() < PUERTA.hasta) return PUERTA.valor;
  let valor = PUERTA.valor;
  try {
    const r = await rows('app_config', 'select=value&key=eq.adults_gate');
    valor = !(Array.isArray(r) && r[0] && r[0].value && r[0].value.enabled === false);
  } catch { /* lo último que se supo */ }
  PUERTA = { valor, hasta: Date.now() + 60_000 };
  return valor;
}

/** «Lo ya visto, al final» (Iván, 2026-10-28; `app_config.seen_last`,
 * `{"from": "2026-11-…T00:00:00+01:00"}`): encendido desde esa fecha, como
 * en la app. Sin la fila, sin fecha o sin respuesta de la base, apagado (ni
 * se reordena ni se guarda nada en el navegador). Apagado mientras no esté
 * publicado el retoque legal (VI1–VI4). 60 s en memoria. En local,
 * `VISTOS_FORZADO=1` lo enciende para probarlo (tools/vistos_check.mjs). */
let VISTOS = { valor: false, hasta: 0 };
export function vistosEncendidoDe(valor, ahora = Date.now()) {
  const desde = valor && typeof valor === 'object' ? Date.parse(valor.from || '') : NaN;
  return Number.isFinite(desde) && ahora >= desde;
}
export async function vistosEncendido() {
  if (typeof process !== 'undefined' && process?.env?.VISTOS_FORZADO === '1') return true;
  if (Date.now() < VISTOS.hasta) return VISTOS.valor;
  let valor = VISTOS.valor;
  try {
    const r = await rows('app_config', 'select=value&key=eq.seen_last');
    valor = vistosEncendidoDe(Array.isArray(r) && r[0] ? r[0].value : null);
  } catch { /* lo último que se supo */ }
  VISTOS = { valor, hasta: Date.now() + 60_000 };
  return valor;
}

/** ¿Sabe la base de «Para ir»? (migración 20261293100000 de la app: la
 * música para filtrar, `music_<estilo>` en los traits). Hasta que llegue a
 * prod, el filtro «Música» no sale y una dirección con `?musica=` no filtra
 * (si no, no saldría nada). Se pregunta por `music_style_slugs`: sabido que
 * sí, 10 min en memoria; que no, 60 s. En local, `PARA_IR_FORZADO=1` (o `0`)
 * lo fija para probarlo (tools/para_ir_check.mjs). */
let MUSICA = { valor: false, hasta: 0 };
export async function musicaDisponible() {
  const forzado = typeof process !== 'undefined' ? process?.env?.PARA_IR_FORZADO : undefined;
  if (forzado === '1' || forzado === '0') return forzado === '1';
  if (Date.now() < MUSICA.hasta) return MUSICA.valor;
  let valor = false;
  try {
    const r = await rpcAll('music_style_slugs', {});
    valor = Array.isArray(r) && r.includes('pop');
  } catch { valor = false; }
  MUSICA = { valor, hasta: Date.now() + (valor ? 600_000 : 60_000) };
  return valor;
}

/** 'es' o 'en' según el navegador (francés, alemán, italiano → inglés;
 * catalán, gallego, euskera → español: ver _lib/idioma.js). */
export function pickLang(request) {
  return idiomaDeCabecera(request.headers.get('accept-language'));
}

export const html = (body, status = 200, cache = 'public, max-age=60, s-maxage=300') =>
  new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': cache, 'x-robots-tag': status === 404 || datosDePrueba() ? 'noindex' : 'all' } });
