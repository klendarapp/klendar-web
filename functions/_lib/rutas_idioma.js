// Las páginas al vuelo de los idiomas nuevos: /ca/…, /gl/…, /eu/…, /fr/…, /de/…
// e /it/… (RUNBOOK §4zzz-web8).
//
// Usan las direcciones de /en/… con su prefijo y el primer tramo traducido
// (`/fr/decouvrir`, `/de/kalender/malaga`, `/it/o/<id>`; las palabras, en
// `SLUGS` de _lib/idioma.js): una sola tabla, la de aquí (en inglés), en vez
// de treinta ficheros por idioma en functions/. La entrada de cada idioma es
// `functions/<idioma>/[[ruta]].js` y solo llama a `rutaIdioma`. Las palabras
// inglesas bajo un idioma nuevo (`/fr/discover`) las manda _lib/direccion.js
// de un salto a las buenas.
//
// Con el idioma APAGADO (`IDIOMAS_PUBLICOS`, _lib/idioma.js) no se hace nada:
// `next()` y lo de siempre (la 404 normal). Lo que no está en la tabla (la
// portada `/fr`, `/fr/pricing` y demás páginas estáticas que genera
// build_pages.py) también sigue a `next()`.
//
// Las bases de un sorteo (`/fr/tirage/<id>/rules`…), desde el 15-12-2026
// también en los idiomas nuevos: las escribe la base de datos en los 8
// (`giveaway_bases`, migración 20261299802750 de la app).

import { configure } from './page.js';
import { guard } from './public.js';
import { deIngles, esPublico, NUEVOS, tramoEn, tramoIngles } from './idioma.js';
import { explorePage, kidsPage, collectionPage, categoryPage } from './explore.js';
import { agendaPage, todayPage, citiesPage, offerPage, businessPage, friendLinkPage } from './views.js';
import { artistaPage } from './artistas.js';
import { ofertasPage, provinciaPage } from './provincia.js';
import { basesPage, sorteoPage, sorteosPage } from './sorteos.js';
import { gruposPage } from './grupos.js';
import { guiaPage } from './guias.js';
import { tableQrPage } from './mesa.js';
import { partidoPage, partidosPage } from './partidos.js';
import { posterPage, queuePosterPage, ordersPosterPage, tablePosterPage, venuePosterPage } from './poster.js';
import { stickerPage } from './pegatina.js';
import { queuePublicPage, queueScreenPage } from './cola.js';
import { ordersPublicPage } from './listo.js';
import { promoterLinkPage } from './rrpp.js';
import { storyPage } from './historia.js';

const q = (u, k) => u.searchParams.get(k);

// [segmentos (':x' = variable), página]. El orden no importa: cada patrón
// tiene su número de segmentos y sus partes fijas. `p`: las variables; `u`: la
// URL; `l`: el idioma; `r`: la petición.
const TABLA = [
  [['discover'], (p, u, l, r) => explorePage(u, l, 'descubre', r)],
  [['explore'], (p, u, l, r) => explorePage(u, l, 'explorar', r)],
  [['whats-on'], (p, u, l) => citiesPage(l)],
  [['whats-on', ':city'], (p, u, l) => agendaPage(p.city, l)],
  [['whats-on', ':city', ':category'], (p, u, l) => categoryPage(p.city, p.category, l)],
  [['today', ':city'], (p, u, l) => todayPage(p.city, l)],
  [['kids', ':city'], (p, u, l) => kidsPage(p.city, l)],
  [['deals', ':city'], (p, u, l) => ofertasPage(p.city, l)],
  [['province', ':slug'], (p, u, l) => provinciaPage(p.slug, l)],
  [['collection', ':slug'], (p, u, l) => collectionPage(p.slug, null, l, u.search)],
  [['collection', ':slug', ':city'], (p, u, l) => collectionPage(p.slug, p.city, l, u.search)],
  [['guide', ':slug'], (p, u, l, r) => guiaPage(p.slug, null, u, l, r)],
  [['guide', ':slug', ':city'], (p, u, l, r) => guiaPage(p.slug, p.city, u, l, r)],
  [['o', ':id'], (p, u, l, r) => offerPage(p.id, l, q(u, 'rp') || '', r)],
  [['b', ':id'], (p, u, l) => businessPage(p.id, l, u.search)],
  [['a', ':slug'], (p, u, l) => artistaPage(p.slug, u, l)],
  [['matches'], (p, u, l) => partidosPage(u, l)],
  [['matches', ':id'], (p, u, l) => partidoPage(p.id, u, l)],
  [['groups'], (p, u, l) => gruposPage(u, l)],
  [['giveaways'], (p, u, l) => sorteosPage(u, l)],
  [['giveaway', ':id'], (p, u, l) => sorteoPage(p.id, u, l)],
  [['giveaway', ':id', 'rules'], (p, u, l) => basesPage(p.id, l)],
  [['friend', ':code'], (p, u, l) => friendLinkPage(String(p.code || ''), l)],
  [['rp', ':code'], (p, u, l) => promoterLinkPage(String(p.code || ''), l)],
  [['m', ':token'], (p, u, l) => tableQrPage(String(p.token || ''), l)],
  [['queue', ':code'], (p, u, l) => (u.searchParams.has('pantalla') ? queueScreenPage(String(p.code || ''), l) : queuePublicPage(String(p.code || ''), l))],
  [['ready', ':code'], (p, u, l) => ordersPublicPage(String(p.code || ''), l)],
  [['story', ':kind', ':id'], (p, u, l) => storyPage(p.kind, p.id, l, q(u, 'rp') || '', q(u, 'para') || '')],
  [['poster', 'sticker'], (p, u, l) => stickerPage(null, l, u.searchParams)],
  [['poster', 'sticker', ':id'], (p, u, l) => stickerPage(p.id, l, u.searchParams)],
  [['poster', 'queue', ':code'], (p, u, l) => queuePosterPage(p.code, l)],
  [['poster', 'ready', ':code'], (p, u, l) => ordersPosterPage(p.code, l)],
  [['poster', 'table', ':token'], (p, u, l) => tablePosterPage(p.token, l, q(u, 'mesas'))],
  [['poster', 'venue', ':token'], (p, u, l) => venuePosterPage(p.token, l, q(u, 'mesa') === '1', q(u, 'agenda') === '1')],
  [['poster', ':id'], (p, u, l) => posterPage(p.id, l, q(u, 'rp') || '', u.searchParams)],
];

// Las que en inglés son un salto a otra (functions/en/today/index.js y
// functions/en/kids/index.js).
export const SALTOS = { today: 'whats-on', kids: 'collection/con-ninos' };

const decodifica = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

/** La página de `segs` (sin el prefijo del idioma), o null si no es de la tabla. */
export function buscaRuta(segs) {
  for (const [patron, pagina] of TABLA) {
    if (patron.length !== segs.length) continue;
    const p = {};
    let vale = true;
    for (let i = 0; i < patron.length && vale; i += 1) {
      if (patron[i].startsWith(':')) p[patron[i].slice(1)] = decodifica(segs[i]);
      else vale = patron[i] === segs[i];
    }
    if (vale) return { pagina, p };
  }
  return null;
}

/** La entrada de `functions/<idioma>/[[ruta]].js`. */
export async function rutaIdioma(ctx, lang) {
  if (!NUEVOS.includes(lang) || !esPublico(lang)) return ctx.next();
  const url = new URL(ctx.request.url);
  const segs = url.pathname.split('/').filter(Boolean).slice(1);
  // Solo con su palabra (`/fr/decouvrir`); `/fr/discover` no es de aquí.
  if (segs.length && tramoEn(lang, segs[0]) !== segs[0]) return ctx.next();
  if (segs.length) segs[0] = tramoIngles(lang, segs[0]);
  if (segs.length === 1 && SALTOS[segs[0]]) {
    return new Response(null, { status: 301, headers: { location: deIngles(`/en/${SALTOS[segs[0]]}`, lang), 'cache-control': 'public, max-age=86400' } });
  }
  const hay = segs.length ? buscaRuta(segs) : null;
  if (!hay) return ctx.next();
  configure(ctx.env);
  return guard(lang, url.pathname, () => hay.pagina(hay.p, url, lang, ctx.request));
}

/** Las rutas de la tabla, para las comprobaciones (tools/web8_check.py). */
export const RUTAS_IDIOMA = TABLA.map(([patron]) => `/${patron.join('/')}`);
