/* «Tu cuenta» → «Lo que sigues» › «Equipos y deportistas» (/cuenta/sigues?apartado=equipos), como la app
 * (/partidos/equipos; migraciones 20261201100000_partidos y
 * 20261260100070_seguir_lo_que_sea de la app).
 *
 * - La lista (equipos, deportistas y competiciones, con su etiqueta: «Piloto
 *   · Fórmula 1») con el próximo evento de cada uno (a su página pública,
 *   /partidos/<id>), «Dejar de seguir» y «Seguir», que abre el buscador
 *   único (`follow_search`).
 * - `/cuenta/sigues?apartado=equipos&seguir=<id>&nombre=<nombre>[&tipo=<kind>&deporte=<sport>]`
 *   (o `/cuenta/equipos?seguir=…`, la de antes, que lleva ahí):
 *   lo que manda «Seguir a Real Madrid» desde la web pública sin sesión. Al
 *   entrar, se sigue; si el
 *   enlace no viene de un botón de esta web (sin la marca de
 *   /assets/seguir.js), primero se pregunta (`confirmaEnlace`).
 * - El apartado de «Lo que sigues» (`apartadoEquipos`; la pantalla, en app.js).
 *
 * Va después de app.js y usa lo suyo (`RUTAS`, `llamar`, `pinta`, `esc`,
 * `ic`, `fila`, `toast`, `exigeSesion`, `confirmaEnlace`, `ocupado`…). Los
 * textos, de /assets/emisiones.js (los mismos que la app y la web pública).
 */
'use strict';

const KEm = globalThis.KlendarEmisiones;
const SE = () => KEm.t(LANG);
const UUID_EQ = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const partidoWeb = (id) => `${PUB_EN ? '/en/matches/' : '/partidos/'}${encodeURIComponent(id)}`;

const errorEquipo = (e) => (e?.clave === 'too_many' ? SE().tooMany : e?.message || amable(''));
const KINDS = ['team', 'athlete', 'competition'];

/** `/cuenta/equipos` (enlaces de antes, también con `?seguir=…`): a «Lo que
 * sigues», en su apartado y con lo que traiga. */
RUTAS.equipos = async (_partes, params) => {
  const q = new URLSearchParams([['apartado', 'equipos'], ...[...params].filter(([k]) => !FIJOS.includes(k) && k !== 'apartado')]);
  irA(`sigues?${q}`, { reemplaza: true });
};

/** Llega de «Seguir a Real Madrid» (la web pública, sin sesión:
 * `?seguir=<id>&nombre=…[&tipo=…&deporte=…]`): se sigue y se quita de la
 * dirección (recargar no lo vuelve a hacer). Sin la marca del botón de esta
 * web, primero se pregunta. false: aún no (la pantalla de confirmar está pintada). */
async function seguirEquipoDeEnlace(params) {
  const seguir = params.get('seguir') || '';
  if (!UUID_EQ.test(seguir)) return true;
  const nombre = String(params.get('nombre') || '').trim().slice(0, 60);
  const quien = nombre || (EN ? 'this team' : 'este equipo');
  const tipo = KINDS.includes(params.get('tipo')) ? params.get('tipo') : 'team';
  const dep = KEm.DEPORTES.includes(params.get('deporte')) ? params.get('deporte') : '';
  const item = { name: quien, kind: tipo, sport: dep };
  const sigue = await confirmaEnlace(`equipos?seguir=${seguir}`, {
    titulo: KEm.seguirTxt(item, LANG),
    texto: EN ? "We'll let you know before each match which bars nearby are showing it." : 'Te avisamos antes de cada partido con los bares que lo ponen cerca.',
    boton: KEm.seguirTxt(item, LANG),
    volver: '/cuenta/sigues?apartado=equipos',
  });
  if (!sigue) return false;
  ponRuta('sigues?apartado=equipos');
  try {
    await llamar('follow_broadcast_team', { p_team: seguir });
    guardaZonaAvisos();
    toast(KEm.seguidoTxt(item, LANG));
  } catch (e) { toast(errorEquipo(e), true); }
  return true;
}

/** «Equipos y deportistas» en «Lo que sigues» (/cuenta/sigues): «Seguir» (el
 * buscador) y la lista con el próximo partido de cada uno y «Dejar de
 * seguir»; sin ninguno, cómo se sigue y «Seguir». `alCambiar`: repinta. */
function apartadoEquipos(lista, alCambiar) {
  const S = SE();
  // Neutro con borde (el coral, solo para el botón principal y las ofertas).
  const botonSeguir = `<p class="acciones"><button type="button" class="pill" data-seguir-equipo>${esc(S.followTeam)}</button></p>`;
  const engancha = () => {
    // Dejar de seguir se confirma, como en la app.
    $$('[data-dejar-equipo]').forEach((b) => b.addEventListener('click', async () => {
      const x = lista.find((y) => y.id === b.dataset.dejarEquipo) || { name: '' };
      if (!(await confirma({ titulo: S.unfollow, texto: KEm.siguesTxt(x, LANG), aceptar: S.unfollow, peligro: true }))) return;
      ocupado(b, async () => {
        try {
          await llamar('unfollow_broadcast_team', { p_team: b.dataset.dejarEquipo });
          toast(KEm.yaNoTxt(x, LANG));
          alCambiar();
        } catch (e) { toast(errorEquipo(e), true); }
      });
    }));
    $$('[data-seguir-equipo]').forEach((b) => b.addEventListener('click', () => buscaEquipo(alCambiar)));
  };
  if (!lista.length) return { html: `<p class="muted apartado-vacio">${esc(S.noTeams)}</p>${botonSeguir}`, engancha };
  const tz = KZ ? KZ.MADRID : undefined;
  return {
    html: `${botonSeguir}
      <div class="equipos-lista">${lista.map((x) => {
        const n = x.next;
        const sub = KEm.detalleSeguir(x, LANG);
        const proximo = n && UUID_EQ.test(n.id || '')
          ? `<div class="lista">${fila({ href: partidoWeb(n.id), icono: 'explore', titulo: n.title,
            detalle: [KEm.cuandoLargo(n, tz, LANG), n.competition].filter(Boolean).join(' · ') })}</div>`
          : `<p class="muted">${esc(EN ? 'No matches coming up' : 'Sin partidos a la vista')}</p>`;
        return `<section class="bloque equipo">
          <h3>${esc(KEm.tituloSeguir(x))}</h3>
          ${sub ? `<p class="muted">${esc(sub)}</p>` : ''}
          ${proximo}
          <p><button type="button" class="pill" data-dejar-equipo="${esc(x.id)}">${esc(S.unfollow)}</button></p>
        </section>`;
      }).join('')}</div>`,
    engancha,
  };
}

/** «Seguir»: el buscador único (equipos, deportistas y competiciones, por
 * nombre, siglas o alias) y seguir o dejar de seguir desde la lista. Al
 * cerrar, `alCerrar` (si ha cambiado algo). */
function buscaEquipo(alCerrar) {
  const S = SE();
  const lang = LANG;
  hojaSeguir({
    titulo: S.followTeam,
    etiqueta: S.searchTeam,
    nada: S.noTeamFound,
    buscar: (q) => llamar('follow_search', { p_q: q, p_lang: lang === 'en' ? 'en' : 'es', p_limit: 20 }),
    fila: (x) => ({
      titulo: KEm.tituloSeguir(x),
      detalle: KEm.detalleSeguir(x, lang),
      si: KEm.siguesTxt(x, lang), no: KEm.seguirTxt(x, lang),
    }),
    cambia: (id, on) => llamar(on ? 'unfollow_broadcast_team' : 'follow_broadcast_team', { p_team: id }),
    error: errorEquipo,
    alCerrar,
  });
}

/** La hoja de «Seguir» (equipos y deportistas) y «Seguir a un artista» (assets/cuenta/artistas.js):
 * un buscador y, por cada resultado, su nombre, una línea y el botón de seguir
 * (en activo si ya lo sigues), que sigue o deja de seguir sin cerrarla. Al
 * seguir, se guarda la zona para los avisos (`guardaZonaAvisos`). Al cerrar,
 * `alCerrar` si ha cambiado algo.
 * `fila(x)` → { detalle, si, no, foto?, titulo? } (`foto`: HTML a la
 * izquierda; `titulo`: si no, `x.name`). */
function hojaSeguir({ titulo, etiqueta, nada, buscar, fila, cambia, error, alCerrar, clase = 'hoja-equipos' }) {
  const d = document.createElement('dialog');
  d.className = `dialogo ${clase}`;
  d.setAttribute('aria-labelledby', 'eq-t');
  d.innerHTML = `<button type="button" class="cerrar-hoja" aria-label="${esc(t('Cerrar'))}">×</button>
    <h2 id="eq-t">${esc(titulo)}</h2>
    <form class="formu" novalidate><label>${esc(etiqueta)}<input name="q" type="search" autocomplete="off" maxlength="40" enterkeyhint="search"></label></form>
    <p class="eq-err" role="alert" hidden></p>
    <div class="eq-res" aria-live="polite"></div>`;
  document.body.appendChild(d);
  const campo = d.querySelector('input[name=q]');
  const res = d.querySelector('.eq-res');
  // Los avisos, dentro del diálogo (el de la página queda detrás).
  const err = d.querySelector('.eq-err');
  const falla = (m) => { err.textContent = m; err.hidden = false; };
  let cambiado = false;
  let pedido = 0;
  let espera = null;
  const pintaRes = (lista, q) => {
    if (q.length < 2) { res.innerHTML = ''; return; }
    if (!lista.length) { res.innerHTML = `<p class="muted eq-nada">${esc(nada)}</p>`; return; }
    res.innerHTML = lista.map((x) => {
      const f = fila(x);
      return `<div class="eq-fila">
        ${f.foto || ''}<span class="eq-t"><b>${esc(f.titulo || x.name)}</b>${f.detalle ? `<small>${esc(f.detalle)}</small>` : ''}</span>
        <button type="button" class="pill${x.following ? ' on' : ''}" data-equipo="${esc(x.id)}" data-si="${esc(f.si)}" data-no="${esc(f.no)}" aria-pressed="${x.following ? 'true' : 'false'}">${esc(x.following ? f.si : f.no)}</button>
      </div>`;
    }).join('');
  };
  const busca = async () => {
    const q = campo.value.trim();
    const n = ++pedido;
    if (q.length < 2) { pintaRes([], q); return; }
    try {
      const lista = (await buscar(q)) || [];
      if (n === pedido) pintaRes(lista, q);
    } catch (e) { if (n === pedido) res.innerHTML = `<p class="muted">${esc(e.message || amable(''))}</p>`; }
  };
  campo.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(busca, 300); });
  d.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(espera); busca(); });
  res.addEventListener('click', (e) => {
    const b = e.target instanceof Element ? e.target.closest('button[data-equipo]') : null;
    if (!b || b.disabled) return;
    // Sin `ocupado`: el botón cambia de texto al terminar («Sigues a …»).
    const on = b.getAttribute('aria-pressed') === 'true';
    b.disabled = true;
    cambia(b.dataset.equipo, on).then(() => {
      cambiado = true;
      if (!on) guardaZonaAvisos();
      b.setAttribute('aria-pressed', on ? 'false' : 'true');
      b.classList.toggle('on', !on);
      b.textContent = on ? b.dataset.no : b.dataset.si;
      err.hidden = true;
    }, (e2) => falla(error(e2))).then(() => { b.disabled = false; });
  });
  d.querySelector('.cerrar-hoja').onclick = () => d.close();
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => { d.remove(); if (cambiado && alCerrar) alCerrar(); });
  d.showModal();
  campo.focus();
}

/** La zona de los filtros de Explorar (la de este navegador) para los avisos
 * de lo que sigues (antes de los partidos de tus equipos y las fechas nuevas
 * de tus artistas): la distancia y, con una ciudad, esa ciudad (migración
 * 20261203100002 de la app). La base solo la guarda si sigue algún equipo o
 * artista. No falla nunca. */
function guardaZonaAvisos() {
  const z = { p_radius_m: 5000, p_lat: null, p_lng: null, p_city: null };
  try {
    const g = JSON.parse(localStorage.getItem('klendar.filtros') || 'null');
    const a = new URLSearchParams((g && g[I18N.pub]) || ''); // los filtros se guardan por versión de la web pública
    const km = Number.parseInt(a.get('km') || '', 10);
    // La barra de Explorar: de 1 a 100 km.
    if (Number.isFinite(km)) z.p_radius_m = Math.min(Math.max(km, 1), 100) * 1000;
    const c = a.get('ciudad') || a.get('city');
    if (!(a.get('lat') && a.get('lng')) && !a.get('celda') && !a.get('cell') && c) z.p_city = c;
  } catch { /* sin almacenamiento: la de siempre */ }
  // Una base de antes deja como mucho 50 km: entonces, 50.
  return llamar('set_broadcast_area', z)
    .then((r) => (r?.error === 'invalid_radius' && z.p_radius_m > 50000
      ? llamar('set_broadcast_area', { ...z, p_radius_m: 50000 }) : r))
    .catch(() => null);
}
