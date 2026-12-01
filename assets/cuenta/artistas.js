/* «Tu cuenta» → «Lo que sigues» › «Artistas» (/cuenta/sigues?apartado=artistas), como la app (tanda C;
 * migración 20261205100000_artistas de la app).
 *
 * - La lista con la próxima fecha de cada artista (a su ficha, /o/<id>), su
 *   página pública (/a/<slug>), «Dejar de seguir» y «Seguir a un artista»,
 *   que abre el buscador (`artist_search`) con la misma hoja que «Seguir a un
 *   equipo» (`hojaSeguir`, assets/cuenta/partidos.js).
 * - `/cuenta/sigues?apartado=artistas&seguir=<id>&nombre=<nombre>` (o
 *   `/cuenta/artistas?seguir=…`, la de antes, que lleva ahí): lo que manda «Seguir» desde la
 *   página pública de un artista sin sesión. Al entrar, se sigue; si el
 *   enlace no viene de un botón de esta web (sin la marca de
 *   /assets/seguir.js), primero se pregunta (`confirmaEnlace`).
 * - Al seguir, se guarda la zona de los filtros para los avisos
 *   (`guardaZonaAvisos`, la misma que con los equipos).
 * - El apartado de «Lo que sigues» (`apartadoArtistas`; la pantalla, en app.js).
 *
 * Va después de app.js y partidos.js y usa lo suyo (`RUTAS`, `llamar`,
 * `pinta`, `esc`, `fila`, `toast`, `exigeSesion`, `confirmaEnlace`,
 * `ocupado`, `pantallaVacia`, `hojaSeguir`, `guardaZonaAvisos`…). Los textos,
 * de /assets/artistas.js (los mismos que la app y la web pública).
 */
'use strict';

const KAr = globalThis.KlendarArtistas;
const SA = () => KAr.t(LANG);
const UUID_AR = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const artistaWeb = (slug) => `${PUB_EN ? '/en' : ''}/a/${encodeURIComponent(slug)}`;
/** La foto (o la inicial) de un artista, pequeña. */
const avatarArtista = (a) => (KAr.seguro(a.photo_url)
  ? `<img class="art-av" src="${esc(a.photo_url)}" alt="" width="44" height="44" loading="lazy" decoding="async">`
  : `<span class="art-av" aria-hidden="true">${esc(KAr.inicial(a.name))}</span>`);

const errorArtista = (e) => (e?.clave === 'too_many' ? SA().tooManyFollow
  : e?.clave === 'rate_limited' ? SA().rateLimited
    : e?.clave === 'not_found' ? SA().notFound
      : e?.message || amable(''));

/** `/cuenta/artistas` (enlaces de antes, también con `?seguir=…`): a «Lo que
 * sigues», en su apartado y con lo que traiga. */
RUTAS.artistas = async (_partes, params) => {
  const q = new URLSearchParams([['apartado', 'artistas'], ...[...params].filter(([k]) => !FIJOS.includes(k) && k !== 'apartado')]);
  irA(`sigues?${q}`, { reemplaza: true });
};

/** Llega de «Seguir» (la página pública del artista, sin sesión:
 * `?seguir=<id>&nombre=…`): se sigue y se quita de la dirección (recargar no
 * lo vuelve a hacer). Sin la marca del botón de esta web, primero se
 * pregunta. false: aún no (la pantalla de confirmar está pintada). */
async function seguirArtistaDeEnlace(params) {
  const S = SA();
  const seguir = params.get('seguir') || '';
  if (!UUID_AR.test(seguir)) return true;
  const nombre = String(params.get('nombre') || '').trim().slice(0, 60);
  const quien = nombre || (EN ? 'this artist' : 'este artista');
  const sigue = await confirmaEnlace(`artistas?seguir=${seguir}`, {
    titulo: `${S.follow} · ${quien}`,
    texto: S.weTell,
    boton: S.follow,
    volver: '/cuenta/sigues?apartado=artistas',
  });
  if (!sigue) return false;
  ponRuta('sigues?apartado=artistas');
  try {
    await llamar('follow_artist', { p_artist: seguir });
    guardaZonaAvisos();
    toast(S.on(quien));
  } catch (e) { toast(errorArtista(e), true); }
  return true;
}

/** «Artistas» en «Lo que sigues» (/cuenta/sigues): «Seguir a un artista» (el
 * buscador) y la lista con la próxima fecha de cada uno, su página y «Dejar
 * de seguir»; sin ninguno, cómo se sigue y el botón. `alCambiar`: repinta. */
function apartadoArtistas(lista, alCambiar) {
  const S = SA();
  // Neutro con borde (el coral, solo para el botón principal y las ofertas).
  const botonSeguir = `<p class="acciones"><button type="button" class="pill" data-seguir-artista>${esc(S.followOne)}</button></p>`;
  const engancha = () => {
    // Dejar de seguir se confirma, como en la app.
    $$('[data-dejar-artista]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await confirma({ titulo: S.unfollow, texto: S.unfollowQ(b.dataset.nombre || ''), aceptar: S.unfollow, peligro: true }))) return;
      ocupado(b, async () => {
        try {
          await llamar('unfollow_artist', { p_artist: b.dataset.dejarArtista });
          toast(S.off(b.dataset.nombre || ''));
          alCambiar();
        } catch (e) { toast(errorArtista(e), true); }
      });
    }));
    $$('[data-seguir-artista]').forEach((b) => b.addEventListener('click', () => buscaArtista(alCambiar)));
  };
  if (!lista.length) return { html: `<p class="muted apartado-vacio">${esc(S.noneYetText)}</p>${botonSeguir}`, engancha };
  return {
    html: `${botonSeguir}
      <div class="equipos-lista artistas-lista">${lista.map((x) => {
        const n = x.next;
        const conPagina = !x.hidden && KAr.esSlug(x.slug);
        const proximo = x.hidden ? `<p class="muted">${esc(S.notPublic)}</p>`
          : n && UUID_AR.test(n.offer_id || '')
            ? `<div class="lista">${fila({ href: `${pre}/o/${n.offer_id}`, icono: 'local_activity', titulo: n.title, detalle: KAr.linea(n, LANG) })}</div>`
            : `<p class="muted">${esc(S.noNext)}</p>`;
        return `<section class="bloque equipo artista">
          <div class="art-fila">${avatarArtista(x)}
            <h3>${conPagina ? `<a href="${esc(artistaWeb(x.slug))}">${esc(x.name)}</a>` : esc(x.name)}</h3></div>
          ${proximo}
          <p><button type="button" class="pill" data-dejar-artista="${esc(x.id)}" data-nombre="${esc(x.name)}">${esc(S.unfollow)}</button></p>
        </section>`;
      }).join('')}</div>`,
    engancha,
  };
}

/** «Seguir a un artista»: buscar por nombre y seguir o dejar de seguir desde
 * la lista (la misma hoja que los equipos). */
function buscaArtista(alCerrar) {
  const S = SA();
  hojaSeguir({
    titulo: S.followOne,
    etiqueta: S.searchArtist,
    nada: S.noneFoundArtist,
    buscar: (q) => llamar('artist_search', { p_q: q, p_limit: 20 }),
    fila: (x) => ({
      foto: avatarArtista(x),
      detalle: Number(x.upcoming) > 0 ? S.dates(Number(x.upcoming)) : S.noNext,
      si: S.following, no: S.follow,
    }),
    cambia: (id, on) => llamar(on ? 'unfollow_artist' : 'follow_artist', { p_artist: id }),
    error: errorArtista,
    alCerrar,
  });
}
