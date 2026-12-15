/* Panel del negocio: el estado de las herramientas y lo que se pinta con él
 * (Iván, 2026-10-10: «no quitar nada, cuantas más cosas extras mejor, pero
 * organizadas»; desde el 23-11, con las cuatro secciones de la app,
 * §4zzz-panelapp):
 *
 * - El estado de cada herramienta en una sola llamada
 *   (`business_tools_overview`, migración 20261212100000 de la app): qué está
 *   activo y cuánto, sin datos de personas. Lo ve todo el equipo. Se guarda
 *   en el navegador para que Hoy, Publicar y Negocio no esperen.
 * - En Hoy: «Por contestar» y las filas de «Ahora» (aforo, menú del día,
 *   cola cerrada, antes de cerrar, partidos, teles, lo que se publica solo).
 * - En Publicar: «¿Qué quieres publicar?» (las cuatro principales en
 *   baldosas grandes y «Más formas de publicar ▾» con tres grupos de
 *   baldosas, la pieza de filas equilibradas `.baldosas`).
 * - Las baldosas de Negocio, por grupos, están en panel/negocio.js (antes,
 *   «Lo esencial» del resumen y «Más herramientas»; hoy en /panel/negocio).
 *
 * Va después de panel.js y usa lo suyo (`PAGES`, `rpc`, `BIZ`, `gestiona`,
 * `esOrganizador`, `esc`, `ms`, `icono`, `SVG`, `bi`, `toast`, `fmtNum`).
 * Comparten ámbito: los nombres de aquí empiezan por `herr`.
 */
'use strict';

// Iconos que no están en la fuente recortada del panel.
Object.assign(SVG, {
  herramientas: 'M4 8h4V4H4v4zm6 12h4v-4h-4v4zm-6 0h4v-4H4v4zm0-6h4v-4H4v4zm6 0h4v-4h-4v4zm6-10v4h4V4h-4zm-6 4h4V4h-4v4zm6 6h4v-4h-4v4zm0 6h4v-4h-4v4z',
  enlace: 'M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z',
  codigo: 'M9.4 16.6 4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0 4.6-4.6-4.6-4.6L16 6l6 6-6 6-1.4-1.4z',
  // Aforo en directo (how_to_reg).
  aforo: 'M9 17l3-2.94c-.39-.04-.68-.06-1-.06-2.67 0-8 1.34-8 4v2h9l-3-3zm2-5c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm4.47 8.5L12 17l1.4-1.41 2.07 2.08 5.13-5.17 1.4 1.41-6.53 6.59z',
  // «Novedad» (post_add, como la app; antes campaign, el de «Avisar»).
  post_add: 'M17 19.22H5V7h7V5H5c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2v-7h-2v7.22zM19 2h-2v3h-3c.01.01 0 2 0 2h3v2.99c.01.01 2 0 2 0V7h3V5h-3V2zM7 9h8v2H7V9zm0 3v2h8v-2H7zm0 3v2h8v-2H7z',
  // «Publicar este día» del calendario (add).
  mas: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  candado: 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zM9 6c0-1.66 1.34-3 3-3s3 1.34 3 3v2H9V6zm9 14H6V10h12v10zm-6-3c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z',
});

/** El último estado leído (para «Crear»: «Menú del día» solo a los sitios
 * de comida). */
let herrUltimo = null;

/** Lo último que se supo de las herramientas de un negocio, guardado en el
 * navegador: el resumen pinta «Ahora» (Menú del día, antes de cerrar, cola…)
 * y «Crear» lo usa mientras llega lo de ahora, así que no aparecen tarde
 * empujando lo de debajo (Iván, 11-11; como la app). */
const HERR_GUARDADO = 'klendar.herr.';
function herrGuardado(biz) {
  try {
    const o = JSON.parse(localStorage.getItem(HERR_GUARDADO + biz) || 'null');
    return o && o.biz === biz ? o : null;
  } catch { return null; }
}

/** El estado de las herramientas del negocio de ahora (null si falla). */
async function herrEstado() {
  const r = await rpc('business_tools_overview', { p_business: BIZ.id }).catch(() => null);
  herrUltimo = r && r.ok !== false ? { ...r, biz: BIZ.id } : null;
  if (herrUltimo) {
    try { localStorage.setItem(HERR_GUARDADO + BIZ.id, JSON.stringify(herrUltimo)); } catch { /* sin almacenamiento */ }
  }
  return herrUltimo;
}
/** «Menú del día» sugerido (sitio de comida o ya ha publicado uno). */
const herrAhora = () => (herrUltimo?.biz === BIZ?.id ? herrUltimo : herrGuardado(BIZ?.id));
const herrMenuSugerido = () => gestiona() && !esOrganizador() && !esEntidad()
  && herrSi(herrAhora(), 'daily_menu', 'suggested');
/** «Antes de cerrar» sugerido (panaderías, cafeterías, restaurantes…). */
const herrAntesSugerido = () => gestiona() && !esOrganizador() && !esEntidad()
  && herrSi(herrAhora(), 'before_closing', 'suggested');
const herrNum = (o, k, f) => Number(o?.[k]?.[f]) || 0;
const herrSi = (o, k, f) => o?.[k]?.[f] === true;
/** ¿Se enseña la herramienta [k]? Si su tipo de negocio la lleva (`features`
 * de `business_tools_overview`, migración 20261275100000 de la app: la suma
 * de sus categorías) o si ya la usa ([usa]): a nadie se le esconde lo que
 * tiene puesto. Sin `features` (una base sin la migración), sí, como antes. */
const herrLleva = (o, k, usa) => !!usa || o?.features?.[k] !== false;
/** Plural sencillo: herrPl(n, ['1 tele', 'teles'], ['1 TV', 'TVs']). Con
 * varios se traduce la plantilla «{n} teles» (en los idiomas nuevos, el
 * diccionario la tiene así) y luego se pone el número. */
const herrPl = (n, [es1, esN], [en1, enN]) => (n === 1
  ? bi(es1, en1)
  : bi(`{n} ${esN}`, `{n} ${enN}`).replace('{n}', fmtNum(n)));

// ── «Crear»: qué publicar ───────────────────────────────────────────────────
/** ¿Está abierto «Más formas de publicar»? Se recuerda mientras dura la
 * página (entre visitas pediría una línea más en la política de cookies). */
let herrMasAbierto = false;

/** «¿Qué quieres publicar?», arriba en Publicar, como la pestaña Publicar
 * de la app (Iván, 30-11, «Publicar y Negocio con una regla clara»: Publicar
 * = crear algo nuevo; Negocio = gestionar lo que ya tienes; si algo sale en
 * los dos, sale idéntico). Arriba, **las cuatro principales en baldosas
 * grandes** (oferta, evento, menú del día o, si no lo lleva, antes de cerrar,
 * y novedad; de dos en dos, o en una fila con sitio): icono y nombre, y para
 * qué sirve cada una lo dice su formulario. Debajo, «Más formas de publicar
 * ▾» (plegado, recordado y diciendo qué hay dentro) con **tres grupos de
 * baldosas pequeñas**, la pieza común de filas equilibradas (`.baldosas`):
 * «Para hoy» (antes de cerrar si no está arriba, la oferta para el partido),
 * «Para los tuyos» (primera visita, exclusivas, para RRPP, avisar) y «Para
 * vender o dar en el local» (bonos, sellos, encargos, sorteos). Un grupo sin
 * nada no sale.
 *
 * Lo que también está en Negocio sale con **su misma baldosa**: el nombre,
 * el icono y la pantalla de `negHerramientas` (panel/negocio.js); bonos,
 * sellos, encargos y sorteos, con el formulario de uno nuevo encima
 * (`?nuevo=1`: la pantalla de la herramienta queda debajo, en «Atrás»;
 * `herrNuevoEncima`). Solo sale lo que va con ese negocio, con las reglas
 * de su sitio: sin local fijo, sin menú del día, antes de cerrar ni partidos;
 * una entidad, solo evento y novedad; los encargos con `app_config.preorders`
 * y su tipo; los sorteos con `app_config.giveaways`.
 *
 * Con `dia` (AAAA-MM-DD; «Publicar este día» del calendario, Iván, 30-11,
 * como `PublishOptions.day` de la app): solo lo que va en un día, con ese
 * día ya puesto (`?dia=`): oferta, evento, primera visita, exclusivas y
 * para RRPP; el menú del día y antes de cerrar publican para hoy, así que
 * solo salen si es hoy; «Oferta para el partido», si cae en las dos semanas
 * de «Partidos que pones» (que abre en la de ese día, `?semana=1`). Lo que no
 * tiene fecha (novedad, avisar, bonos, sellos, encargos, sorteos) no sale:
 * una línea abajo dice que está en Publicar. `diaTexto`, el día como lo
 * titula el calendario, va debajo de la pregunta. */
async function herrCrearHtml({ dia = null, diaTexto = '' } = {}) {
  const o = herrAhora();
  // Desde un día: ¿es hoy? y en qué semana de «Partidos que pones» cae.
  const hoyD = KZ.hoy(TZ);
  const esHoy = !dia || dia === hoyD;
  const diasHasta = dia ? Math.round((Date.parse(`${dia}T12:00:00Z`) - Date.parse(`${hoyD}T12:00:00Z`)) / 864e5) : 0;
  const semana = Math.floor(diasHasta / 7);
  const conPartidos = !dia || (diasHasta >= 0 && semana <= 1);
  // El formulario empezando ese día.
  const conDia = (destino) => (dia ? `${destino}${destino.includes('?') ? '&' : '?'}dia=${dia}` : destino);
  const ent = esEntidad();
  const local = !esOrganizador() && !ent;
  // «Crear un sorteo», solo encendidos y si su tipo puede (P17, A-203).
  const conSorteos = !ent && typeof sorteosEnPanel === 'function' && await sorteosEnPanel().catch(() => false)
    && o?.giveaways?.allowed !== false;
  const cosas = herrNum(o, 'preorders', 'items_all');
  const conEncargos = !ent && herrSi(o, 'preorders', 'enabled') && herrLleva(o, 'preorders', cosas > 0);
  // El menú del día y antes de cerrar son de hoy.
  const menu = herrMenuSugerido() && esHoy;
  const antes = herrAntesSugerido() && esHoy;
  // Las de Negocio, tal cual: [clave, grupo, icono, corto, completo, destino].
  const neg = typeof negHerramientas === 'function' ? negHerramientas({ ...negContexto(), sorteos: conSorteos }) : [];
  const deNegocio = (clave, nuevo = false) => {
    const t = neg.find((x) => x[0] === clave);
    if (!t) return null;
    const x = [...t];
    if (nuevo) x[5] = `${x[5]}${x[5].includes('?') ? '&' : '?'}nuevo=1`;
    // Primera visita y exclusivas: su formulario, empezando ese día.
    else if (x[5].startsWith('/panel/publicaciones/')) x[5] = conDia(x[5]);
    return x;
  };
  // Una propia de Publicar: [clave, grupo, icono, corto, completo, destino].
  const propia = (clave, ic, corto, completo, destino) => [clave, 'publicar', ic, corto, completo, destino];
  const grande = ([clave, , ic, corto, , destino]) => `<li><a class="neg-tile grande" href="${esc(destino)}" data-crear="${clave}">${icono(ic)}<span>${esc(corto)}</span></a></li>`;
  const pequena = (t) => negBaldosa(t).replace('class="neg-tile"', `class="neg-tile" data-crear="${t[0]}"`);
  // Una entidad publica eventos y novedades, gratis (la base tampoco le deja
  // crear una oferta; §4zzz-propent).
  // C88 (R1 · A-157): directo a escribirla, no a la lista.
  const novedad = propia('post', 'post_add', bi('Novedad', 'News'), null, '/panel/novedades?nueva=1');
  const arriba = [
    ent ? null : propia('offer', 'local_offer', bi('Oferta', 'Offer'), null, conDia('/panel/publicaciones/nueva-flash')),
    propia('event', 'event', bi('Evento', 'Event'), null, conDia('/panel/publicaciones/nuevo-evento')),
    menu ? deNegocio('dailyMenu') : antes ? deNegocio('beforeClosing') : null,
    // Una novedad no tiene fecha: se publica al momento.
    dia ? null : novedad,
  ].filter(Boolean);
  const delDia = [
    menu && antes ? deNegocio('beforeClosing') : null,
    // Se elige el partido en «Partidos que pones».
    local && gestiona() && herrSi(o, 'broadcasts', 'suggested') && conPartidos
      ? propia('broadcastOffer', 'live_tv', bi('Oferta para el partido', 'Offer for the match'), null, `/panel/partidos${dia && semana === 1 ? '?semana=1' : ''}`) : null,
  ].filter(Boolean);
  // Lo que no va en un día: desde un día, no sale (lo dice una línea).
  const avisar = deNegocio('message');
  const sinFecha = ent ? [] : [
    deNegocio('passes', true),
    deNegocio('stamps', true),
    conEncargos ? deNegocio('preorders', true) : null,
    conSorteos ? deNegocio('giveaways', true) : null,
  ].filter(Boolean);
  const tuyos = ent ? [] : [
    deNegocio('firstVisit'),
    deNegocio('exclusives'),
    // Una oferta que solo se ve con el enlace de un RRPP (no es «RRPP» de
    // Negocio: por eso otro nombre).
    propia('promoterOffer', 'badge', bi('Para RRPP', 'For promoters'), bi('Oferta para RRPP', 'Promoter offer'), conDia('/panel/publicaciones/nueva-flash?rrpp=1')),
    dia ? null : avisar,
  ].filter(Boolean);
  const vender = dia ? [] : sinFecha;
  const fuera = dia ? [novedad, ent ? null : avisar, ...sinFecha].filter(Boolean).map((x) => x[3]) : [];
  const grupo = (titulo, lista) => (lista.length ? `<h3 class="crear-grupo">${esc(titulo)}</h3>
    <ul class="neg-tiles baldosas">${lista.map(pequena).join('')}</ul>` : '');
  // Plegado, qué hay dentro (los tres primeros nombres).
  const dentro = [...delDia, ...tuyos, ...vender].map((x) => x[3]);
  const resumen = dentro.slice(0, 3).join(' · ') + (dentro.length > 3 ? '…' : '');
  const lista = (xs) => (xs.length > 1 && typeof Intl.ListFormat === 'function'
    ? new Intl.ListFormat(LOC(), { type: 'conjunction' }).format(xs) : xs.join(', '));
  const linea = !fuera.length ? '' : (fuera.length === 1
    ? bi('{lista} no va en un día: está en Publicar.', '{lista} isn’t tied to a day: it’s in Publish.')
    : bi('{lista} no van en un día: están en Publicar.', '{lista} aren’t tied to a day: they’re in Publish.')).replace('{lista}', lista(fuera));
  return `<section class="crear${dia ? ' crear-dia' : ''}" aria-labelledby="crearT"><h2 id="crearT">${esc(bi('¿Qué quieres publicar?', 'What do you want to publish?'))}</h2>
    ${dia && diaTexto ? `<p class="muted crear-cuando">${esc(diaTexto)}</p>` : ''}
    <ul class="baldosas grandes crear-arriba">${arriba.map(grande).join('')}</ul>
    ${dentro.length ? `<details class="bloque crear-mas"${herrMasAbierto ? ' open' : ''}>
      <summary><span class="b-tit">${esc(bi('Más formas de publicar', 'More ways to publish'))}</span><span class="b-res" translate="no">${esc(resumen)}</span></summary>
      <div class="b-cuerpo">
        ${grupo(esHoy ? bi('Para hoy', 'For today') : bi('Para ese día', 'For that day'), delDia)}
        ${grupo(bi('Para los tuyos', 'For your people'), tuyos)}
        ${grupo(bi('Para vender o dar en el local', 'To sell or give at your venue'), vender)}
      </div></details>` : ''}
    ${linea ? `<p class="crear-sin-dia">${esc(linea)}</p>` : ''}</section>`;
}

/** «Publicar este día» del calendario (Iván, 30-11; como la hoja de la
 * app): «¿Qué quieres publicar?» en un diálogo, con [dia] ya puesto en lo que
 * tiene fecha (ver `herrCrearHtml`). Al elegir algo se cierra y se va allí;
 * «Cerrar», Esc o fuera lo cierran y el foco vuelve al botón. */
async function herrPublicarDia(dia, diaTexto, boton) {
  const d = $('#modal');
  // Qué sale depende de su tipo (menú del día, partidos…): si no está
  // guardado de antes, se pide (como Publicar).
  if (!herrAhora()) await herrEstado();
  const html = await herrCrearHtml({ dia, diaTexto });
  d.innerHTML = `<form method="dialog" class="crear-dlg">${html}
    <div class="foot"><button type="button" class="btn" data-cancel>${esc(bi('Cerrar', 'Close'))}</button></div></form>`;
  const form = $('form', d);
  const cerrar = () => { d.onclick = null; d.close(); boton?.focus(); };
  $('[data-cancel]', d).onclick = cerrar;
  d.oncancel = (e) => { e.preventDefault(); cerrar(); };
  // Fuera del cuadro lo cierra (como «Cambiar de mes»).
  d.onclick = (e) => { if (e.target === d) cerrar(); };
  // Un enlace de dentro: se cierra y el panel navega (el clic sigue hasta el
  // documento, donde está el enrutador).
  form.addEventListener('click', (e) => {
    if (e.target.closest('a[href]')) { d.onclick = null; d.close(); }
  });
  herrCrearActiva(form);
  d.showModal();
}
/** Después de pintarlo: recordar si «Más formas de publicar» está abierto. */
function herrCrearActiva(caja) {
  const mas = $('.crear-mas', caja);
  if (mas) mas.addEventListener('toggle', () => { herrMasAbierto = mas.open; });
}

/** Bonos, sellos, encargos y sorteos desde Publicar (`?nuevo=1`): la
 * pantalla de la herramienta se queda en «Atrás» y encima se abre el
 * formulario de uno nuevo, como la app (Iván, 30-11). Devuelve adónde ir o
 * null. «Lo que se encarga» abre su formulario en la misma pantalla. */
const HERR_NUEVO = {
  bonos: '/panel/bonos/nuevo',
  sellos: '/panel/sellos/nueva',
  sorteos: '/panel/sorteos/nuevo',
  encargos: '/panel/encargos-cosas?nuevo=1',
};
function herrNuevoEncima(page, param) {
  if (param || new URLSearchParams(location.search).get('nuevo') !== '1') return null;
  return HERR_NUEVO[page] || null;
}

// ── En Hoy: «Por contestar» y «Ahora» ───────────────────────────────────────
/** Pinta «Por contestar» y las filas de «Ahora» de Hoy: lo de la última vez
 * ya (si lo hay) y, al llegar lo de ahora, otra vez. */
async function herrHoy(v, { cajaFilas, cajaPendiente }) {
  const negocio = BIZ.id;
  const guardado = herrGuardado(negocio);
  if (guardado) herrFilas(guardado, null, { cajaFilas, cajaPendiente });
  const [o, demanda] = await Promise.all([
    herrEstado(),
    // «Pedir un local»: cuántas personas lo pidieron antes de que estuviera
    // en Klendar (solo el número, nunca quién). Como la app.
    gestiona() ? rpc('business_venue_demand', { p_business: negocio }).catch(() => null) : null,
  ]);
  if (!v.isConnected || BIZ?.id !== negocio || !o) return;
  herrFilas(o, demanda, { cajaFilas, cajaPendiente });
  // El menú de la izquierda: los grupos de Negocio dependen de lo que tiene.
  renderNav(currentRoute()[0]);
}

/** «Ahora» (las filas de acceso rápido) y «Por contestar» de Hoy. */
function herrFilas(o, demanda, { cajaFilas, cajaPendiente }) {
  if (!o || !cajaFilas) return;
  // Sin local (organizador o entidad): sin antes de cerrar ni partidos.
  const ent = esEntidad();
  const org = esOrganizador() || ent;
  const fila = (href, icon, texto, attrs = '') => `<a class="fila-inicio" href="${href}" ${attrs}>${icono(icon)}<span>${esc(texto)}</span>${ms('chevron_right')}</a>`;
  const pend = herrNum(o, 'groups', 'pending');
  const resenas = herrNum(o, 'reviews', 'unanswered');
  const preguntas = herrNum(o, 'questions', 'unanswered');
  const bc = o.before_closing || {};
  const dm = o.daily_menu || {};
  const horaMenu = dm.live_until ? new Date(dm.live_until).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit', timeZone: TZ }) : '';
  const filas = [
    // Aforo en directo: la puerta, con la cifra de ahora (panel/aforo.js).
    !org && herrSi(o, 'capacity', 'enabled') ? fila('/panel/aforo', 'aforo', bi('Aforo en directo · ', 'Live capacity · ')
      + `${fmtNum(herrNum(o, 'capacity', 'people'))} / ${fmtNum(herrNum(o, 'capacity', 'max'))}`) : '',
    // Menú del día: a mano, en los sitios de comida (una fila).
    gestiona() && !org && dm.suggested ? fila('/panel/menu-del-dia', 'restaurant_menu', horaMenu
      ? bi(`Menú del día · hasta las ${horaMenu}`, `Daily menu · until ${horaMenu}`)
      : bi('Menú del día · publicar el de hoy', 'Daily menu · publish today’s')) : '',
    // La cola abierta ya sale en su fila (panel/cola.js); si la usa y ahora
    // está cerrada, la fila para abrirla.
    // Con cola hoy (abierta o cerrada) ya sale su fila «· N esperando».
    !ent && !herrSi(o, 'queue', 'open') && !herrSi(o, 'queue', 'today') && herrSi(o, 'queue', 'used_30d') ? fila('/panel/cola', 'cola', bi('Cola virtual · cerrada', 'Virtual queue · closed')) : '',
    gestiona() && !org && bc.suggested && (bc.live || bc.reminder_at) ? fila('/panel/antes-de-cerrar', 'bolsa', bc.live
      ? bi('Antes de cerrar · publicada hoy', 'Before closing · published today')
      : bi(`Antes de cerrar · aviso a las ${bc.reminder_at}`, `Before closing · reminder at ${bc.reminder_at}`)) : '',
    !org && herrNum(o, 'broadcasts', 'upcoming') > 0 ? fila('/panel/partidos', 'partido', bi(`Partidos que pones · ${herrNum(o, 'broadcasts', 'upcoming')} esta semana`, `Matches you're showing · ${herrNum(o, 'broadcasts', 'upcoming')} this week`)) : '',
    gestiona() && herrNum(o, 'tv', 'screens') > 0 ? fila('/panel/tele', 'tele', bi('Poner en la tele · ', 'Show on TV · ') + herrPl(herrNum(o, 'tv', 'screens'), ['1 tele', 'teles'], ['1 TV', 'TVs'])) : '',
    !ent && herrNum(o, 'series', 'rules_active') > 0 ? fila('/panel/series', 'repite', bi('Lo que se repite · ', 'What repeats · ')
      + herrPl(herrNum(o, 'series', 'rules_active'), ['1 sale sola', 'salen solas'], ['1 goes out by itself', 'go out by themselves'])) : '',
    herrDemanda(demanda) > 0 ? fila('/panel', 'campaign', herrDemandaTxt(herrDemanda(demanda)), 'data-demanda') : '',
  ].filter(Boolean);
  cajaFilas.innerHTML = filas.length ? `<div class="filas-inicio">${filas.join('')}</div>` : '';
  const filaDemanda = $('[data-demanda]', cajaFilas);
  if (filaDemanda) {
    filaDemanda.onclick = (e) => {
      e.preventDefault();
      modal({
        title: herrDemandaTxt(herrDemanda(demanda)),
        intro: esc(I18N.t('Antes de que estuvieras en Klendar, esta gente pidió que estuvieras con «Pedir un local». No sabemos (ni te decimos) quiénes son: solo cuántos. Ya les hemos avisado de que estás.')),
        submit: I18N.t('Cerrar'),
        cancel: null,
      });
    };
  }
  // «Por contestar: 2 preguntas · 1 reseña · 2 grupos»: una sola fila y cada
  // trozo a su sitio (antes, una fila para cada cosa). Como la app.
  if (cajaPendiente) {
    const trozos = [
      // Las preguntas las contestan propietario y encargado.
      gestiona() && preguntas > 0 ? ['/panel/preguntas', preguntas === 1 ? bi('1 pregunta', '1 question')
        : bi('{n} preguntas', '{n} questions').replace('{n}', fmtNum(preguntas))] : null,
      resenas > 0 ? ['/panel/resenas', resenas === 1 ? bi('1 reseña', '1 review')
        : bi('{n} reseñas', '{n} reviews').replace('{n}', fmtNum(resenas))] : null,
      !ent && gestiona() && herrSi(o, 'groups', 'enabled') && pend > 0 ? ['/panel/grupos', pend === 1 ? bi('1 grupo', '1 group')
        : bi('{n} grupos', '{n} groups').replace('{n}', fmtNum(pend))] : null,
      // Encargos por aceptar (P14 · A-91), como el aviso: lo ve quien los
      // gestiona en el panel.
      !ent && Number(o?.preorders?.pending) > 0 ? ['/panel/encargos', Number(o.preorders.pending) === 1
        ? bi('1 encargo por aceptar', '1 pre-order to accept')
        : bi('{n} encargos por aceptar', '{n} pre-orders to accept').replace('{n}', fmtNum(Number(o.preorders.pending)))] : null,
      // Puntos pendientes de aprobar (P09 · A-23): solo con el programa
      // encendido y una base que lo diga (en prod sin la migración, nada).
      !ent && gestiona() && o?.points?.on && Number(o?.points?.pending) > 0 ? ['/panel/puntos', Number(o.points.pending) === 1
        ? bi('1 pendiente en Puntos', '1 pending in Points')
        : bi('{n} pendientes en Puntos', '{n} pending in Points').replace('{n}', fmtNum(Number(o.points.pending)))] : null,
    ].filter(Boolean);
    const titulo = bi('Por contestar', 'To answer');
    cajaPendiente.innerHTML = trozos.length ? `<p class="por-contestar">${icono('reviews')}<span><b>${esc(titulo)}:</b> ${trozos
      .map(([href, txt]) => `<a href="${href}" aria-label="${esc(`${titulo}: ${txt}`)}">${esc(txt)}</a>`).join('<span aria-hidden="true"> · </span>')}</span></p>` : '';
  }
}

/** Cuántas personas pidieron el local (`business_venue_demand`), 0 si nada. */
const herrDemanda = (d) => Number(d?.people) || 0;
const herrDemandaTxt = (n) => (n === 1
  ? bi('1 persona pidió tu local antes de que estuvieras', '1 person asked for your venue before you were here')
  : bi('{n} personas pidieron tu local antes de que estuvieras', '{n} people asked for your venue before you were here').replace('{n}', fmtNum(n)));

/** «Ahora» en Hoy: como mucho 3 filas a la vista y «Ver N más» (la
 * cola, «Pedidos de hoy» y el resto llegan cada una por su lado: se cuenta
 * cada vez que cambia algo dentro). Como la app. */
function herrLimitaAhora(caja) {
  if (!caja) return;
  const MAX = 3;
  let todas = false;
  const aplica = () => {
    const filas = $$('.fila-inicio', caja);
    const sobran = filas.length - MAX;
    filas.forEach((f, i) => { f.hidden = !todas && i >= MAX; });
    let btn = $('.ahora-mas', caja);
    if (sobran <= 0) { if (btn) btn.remove(); return; }
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'linkbtn ahora-mas';
      btn.onclick = () => { todas = !todas; aplica(); };
      caja.append(btn);
    }
    btn.textContent = todas ? bi('Ver menos', 'See fewer')
      : sobran === 1 ? bi('Ver 1 más', 'See 1 more') : bi(`Ver {n} más`, 'See {n} more').replace('{n}', fmtNum(sobran));
  };
  const obs = new MutationObserver((cambios) => {
    // Lo que cambia el propio botón no cuenta.
    if (cambios.every((c) => c.target.classList?.contains('ahora-mas') || [...c.addedNodes].every((n) => n.classList?.contains('ahora-mas')))) return;
    aplica();
  });
  obs.observe(caja, { childList: true, subtree: true });
  aplica();
}
