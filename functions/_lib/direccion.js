// Direcciones sin barra al final (Iván, 2026-11-11): la oficial es
// `/privacidad`, `/en/privacy`, `/cuenta/entrar`; la portada sigue siendo `/`.
// Lo viejo (`/privacidad/`, `/privacidad/index.html`, `/privacidad.html`, las
// direcciones «en inglés» de antes) llega aquí porque `_routes.json` solo deja
// fuera de las Functions la dirección exacta de cada página estática, y se
// manda de un solo salto (301, con su `?…`; el `#…` lo conserva el navegador)
// a la buena. `/legal/<doc>` y `/.well-known/` se quedan como están: lo
// primero lo resuelve su Function (también con barra) y lo segundo lo leen
// Android e iOS tal cual.
import { NUEVOS_PUBLICOS, deIngles, tramoEn, tramoIngles } from './idioma.js';

const ALIAS = [
  [/^\/privacy$/, '/privacidad'],
  [/^\/terms$/, '/terminos'],
  // «Agenda» en inglés es el orden del día de una reunión; la cartelera es
  // «what's on». Lo de antes estuvo publicado un rato.
  [/^\/en\/agenda(\/.*)?$/, '/en/whats-on$1'],
  // Las que su Function ya mandaba a otra (functions/hoy/index.js…): directas,
  // para que `/hoy/` no dé dos saltos.
  [/^\/hoy$/, '/agenda'],
  [/^\/en\/today$/, '/en/whats-on'],
  [/^\/con-ninos$/, '/coleccion/con-ninos'],
  [/^\/en\/kids$/, '/en/collection/con-ninos'],
];

/** La dirección buena de `pathname` (la misma si ya lo es). */
export function direccionBuena(pathname) {
  // `/captcha/`: la app hasta la 0.1.7 solo deja cargar `/captcha/…` en su vista
  // web; se sirve tal cual (`_redirects`, regla 200).
  if (pathname === '/' || pathname === '/captcha/' || /^\/(\.well-known|legal|assets)\//.test(pathname)) return pathname;
  let ruta = pathname
    .replace(/\/index\.html$/i, '/')
    .replace(/^(\/.+)\.html$/i, '$1')
    .replace(/\/+$/, '') || '/';
  for (const [patron, destino] of ALIAS) if (patron.test(ruta)) { ruta = ruta.replace(patron, destino); break; }
  return enSuIdioma(ruta);
}

// Las que en inglés son un salto a otra (las de `ALIAS`), también en los
// idiomas nuevos: `/fr/aujourdhui` y `/fr/today` → `/fr/agenda` de un salto.
const SALTOS_IDIOMA = { today: '/en/whats-on', kids: '/en/collection/con-ninos' };

// Los idiomas nuevos encendidos (§4zzz-web8) llevan su palabra en el primer
// tramo (`SLUGS` de _lib/idioma.js): con la inglesa (`/fr/discover/x`, lo
// que se escribe a mano o se copia de /en/), un salto a la suya
// (`/fr/decouvrir/x`). Apagados, nada.
function enSuIdioma(ruta) {
  const m = /^\/([a-z]{2})\/([^/]+)(.*)$/.exec(ruta);
  if (!m || !NUEVOS_PUBLICOS.includes(m[1])) return ruta;
  const [, l, tramo, resto] = m;
  const ingles = tramoIngles(l, tramo);
  if (!resto && SALTOS_IDIOMA[ingles]) return deIngles(SALTOS_IDIOMA[ingles], l);
  const suyo = tramoEn(l, ingles);
  return suyo === tramo ? ruta : `/${l}/${suyo}${resto}`;
}
