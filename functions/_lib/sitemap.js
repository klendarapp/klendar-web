// Piezas comunes de los sitemaps dinámicos (agenda, artistas y negocios).
import { BASE } from './public.js';
import { IDIOMAS_PUBLICOS, NUEVOS_PUBLICOS, deIngles } from './idioma.js';

const NL = String.fromCharCode(10);
const CABECERA = { 'content-type': 'application/xml; charset=utf-8' };

const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// La dirección inglesa en un idioma nuevo (`https://klendar.app/en/whats-on/x`
// → `…/fr/agenda/x`: su prefijo y su palabra, `deIngles`, §4zzz-web8).
const enIdiomaNuevo = (en, l) => String(en).replace(/^(https:\/\/[^/]+)(\/en(?=[/?#]|$).*)$/, (m, host, ruta) => host + deIngles(ruta, l));

/** La misma página en cada idioma con páginas públicas (español e inglés; con
 * el interruptor de idiomas encendido, los ocho): un <url> por idioma,
 * enlazados con hreflang. */
export function urlPar(es, en, { lastmod, freq = 'daily', prio = '0.5' } = {}) {
  const locs = [es, en, ...NUEVOS_PUBLICOS.map((l) => enIdiomaNuevo(en, l))];
  const alt = [
    ...IDIOMAS_PUBLICOS.map((l, i) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${xml(locs[i])}"/>`),
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${xml(es)}"/>`,
  ].join(NL);
  return locs.map((loc) => [
    '  <url>',
    `    <loc>${xml(loc)}</loc>`,
    lastmod ? `    <lastmod>${lastmod}</lastmod>` : '',
    `    <changefreq>${freq}</changefreq>`,
    `    <priority>${prio}</priority>`,
    alt,
    '  </url>',
  ].filter(Boolean).join(NL)).join(NL);
}

/** Lo que lleva un sitemap que se queda sin nada: Google Search Console da
 * «Falta la etiqueta XML» con un <urlset> vacío (sitemap-artistas.xml, sin
 * artistas con fechas en prod, 11-11). Con al menos una URL buena y de lo
 * suyo no hay error: la agenda para los de agenda y artistas, Explorar para
 * el de negocios. */
export const RESPALDO = {
  agenda: ['/agenda', '/en/whats-on'],
  negocios: ['/explorar', '/en/explore'],
};

/** Lo que cabe en un sitemap: 50 000 <url> (sitemaps.org; con más, Google y
 * Bing lo rechazan entero). Cada elemento de `urls` es un grupo de urlPar (la
 * española y la inglesa: 25 000; con los ocho idiomas encendidos, 6250). Hoy
 * ninguno se acerca (el mayor, planes y negocios, se queda en 20 000 pares
 * como mucho); si alguno llega, partirlo con un índice de sitemaps en vez de
 * subir esto (RUNBOOK §4zzz-web8). */
export const TOPE_PARES = Math.floor(50000 / IDIOMAS_PUBLICOS.length);

/** El sitemap entero; sin nada, el respaldo ([es, en]) para que no esté vacío. */
export const urlset = (urls, cache, respaldo = RESPALDO.agenda) => new Response([
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
  ...(urls.length ? urls.slice(0, TOPE_PARES) : [urlPar(`${BASE}${respaldo[0]}`, `${BASE}${respaldo[1]}`, { freq: 'daily', prio: '0.5' })]),
  '</urlset>',
  '',
].join(NL), { headers: { ...CABECERA, 'cache-control': cache } });

/** Mientras la web enseña los datos de prueba de dev: nada que indexar, solo
 * el respaldo (un sitemap vacío da error en Search Console). */
export const sitemapVacio = (respaldo = RESPALDO.agenda) => urlset([], 'public, max-age=3600', respaldo);
