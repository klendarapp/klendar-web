/* Administración → «Crecer» (crecer, 2026-10-14; migración
 * 20261218100000_crecer de la app).
 *
 * - «Locales pedidos» (/pedidos, /pedidos/<id>): los sitios que la gente
 *   pide que estén en Klendar, agrupados (mismo nombre o muy parecido y
 *   cerca). Pestañas Abiertos / Enlazados / Descartados con sus cuentas,
 *   filtro por ciudad o zona y buscador; por ciudad y, dentro, por número
 *   («N personas lo piden»). Sin personas: solo cuántas y los nombres con que
 *   lo escriben. Acciones: «Preparar carta» (el mensaje de captación ya
 *   escrito, Copiar y «Carta para imprimir (PDF)», /carta en admin.klendar.app: admin/carta.html),
 *   «Enlazar con un negocio…» (al enlazarlo, si el negocio ya sale, se avisa
 *   a quien lo pidió) y en «Más acciones»: unir con otro, renombrar,
 *   descartar o reabrir y quitar el enlace.
 * - En la ficha de un negocio (`businessDetail` de admin.js): «Locales
 *   pedidos que pueden ser este» con «Enlazar» (`pedidosEnFicha`).
 * - «Dónde crecer» (/crecer): el ranking de zonas donde esperan a Klendar
 *   (`admin_city_waitlist`) con «Activar ciudad…» y «Avisar ahora» (los dos
 *   avisan a gente: no tienen vuelta atrás, se confirman), el «Gratis de
 *   lanzamiento»: arriba, «Gratis para todos» (migración 20261289000000 de
 *   la app: una fecha para todos los negocios, estén donde estén; desde la
 *   20261299804600, también «sin fecha de fin»); debajo,
 *   por provincia (20261260100003: las provincias con el gratis puesto o con
 *   negocios, «Sin provincia» y un selector para encender cualquier otra) y
 *   las ciudades de Klendar con Encender / Apagar.
 *
 * Va después de admin.js y artistas.js y usa lo suyo (`PAGES`, `rpc`, `$`,
 * `$$`, `esc`, `ms`, `modal`, `confirmDlg`, `table`, `toast`, `esperando`,
 * `params`, `ponUrl`, `menuAcciones`, `itemMenu`, `enlaceMenu`, `debounce`,
 * `downloadCsv`, `helpBox`, `fmtNum`, `fmtDay`, `fmtDate`, `ago`, `bi`,
 * `APP_URL`, `go`, `route`).
 */
'use strict';

const CR = { estado: 'open', ciudad: '', q: '' };
const CR_ESTADOS = [['open', () => bi('Abiertos', 'Open')], ['linked', () => bi('Enlazados', 'Linked')], ['dismissed', () => bi('Descartados', 'Dismissed')]];
const crPersonas = (n) => bi(Number(n) === 1 ? '1 persona lo pide' : `${fmtNum(n)} personas lo piden`, Number(n) === 1 ? '1 person wants it' : `${fmtNum(n)} people want it`);
const crDonde = (g) => g.city_name || g.area || '—';
const crEstado = (g) => (g.status === 'linked'
  ? `<span class="tag ok">${esc(bi('Enlazado', 'Linked'))}</span>${g.business_live === false ? ` <span class="tag warn">${esc(bi('aún no sale', 'not live yet'))}</span>` : ''}`
  : g.status === 'dismissed' ? `<span class="tag dim">${esc(bi('Descartado', 'Dismissed'))}</span>`
    : `<span class="tag dim">${esc(bi('Abierto', 'Open'))}</span>`);
const CR_ERR = {
  business_not_found: () => bi('Ese negocio ya no existe.', 'That business no longer exists.'),
  same_group: () => bi('Es el mismo sitio.', "It's the same place."),
  invalid_name: () => bi('El nombre tiene que tener al menos 2 letras, sin correos, enlaces ni teléfonos.', 'The name needs at least 2 letters, with no emails, links or phone numbers.'),
  invalid_city_id: () => bi('El identificador va en minúsculas, sin espacios, tildes ni números (2 a 32 letras; puede llevar guiones entre palabras): «teruel», «san-sebastian».', 'The id is lowercase letters, no spaces, accents or numbers (2 to 32 letters; hyphens between words are fine): “teruel”, “san-sebastian”.'),
  invalid_point: () => bi('La latitud o la longitud no valen.', "The latitude or longitude isn't valid."),
  invalid_zone: () => bi('Esa zona no vale.', "That area isn't valid."),
  free_end_too_soon: () => bi('Para adelantar el fin del «Gratis de lanzamiento» hace falta un mes de aviso: la fecha, como pronto dentro de 30 días. Alargarlo se puede siempre.', 'Bringing the end of “Free launch” forward needs a month’s notice: the date must be at least 30 days away. Extending it is always possible.'),
  launch_free_until_past: () => bi('La fecha, como pronto mañana.', 'The date must be tomorrow at the earliest.'),
  // Base sin la migración 20261299804600 (la función de «Sin fecha de fin» no existe).
  admin_set_launch_free_all_open: () => bi('Falta la migración 20261299804600 de la app en esta base: hasta entonces, solo con fecha.', 'This database is missing app migration 20261299804600: until then, only with a date.'),
  invalid_province: () => bi('Esa provincia no existe.', "That province doesn't exist."),
  stripe_managed: () => bi('Uno de los negocios ya paga con tarjeta: cancélalo antes en Stripe.', 'One of the businesses already pays by card: cancel it in Stripe first.'),
};
/** «1 mar 2027» de un día AAAA-MM-DD. */
const crDiaLargo = (d) => new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString(I18N.lang === 'en' ? 'en-GB' : 'es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
/** La regla del alta en el último mes (`province_launch_free_signup_until`
 * en la base; confirmada por Iván el 2026-11-04): si se cambia allí, cambiar esto. */
const crGratisReglaAlta = (en = false) => (en
  ? 'In the last 30 days before the date, new sign-ups already get the 30-day trial (it gives them more time).'
  : 'En los últimos 30 días antes de la fecha, las altas ya entran en la prueba de 30 días (les da más tiempo).');
const crNegocios = (n) => bi(Number(n) === 1 ? '1 negocio' : `${fmtNum(n || 0)} negocios`, Number(n) === 1 ? '1 business' : `${fmtNum(n || 0)} businesses`);
/** La fila de una provincia: «Málaga · gratis hasta el 31 mar 2027 · 12
 * negocios · 0 en prueba», y debajo lo que conviene saber. */
function crGratisProvincia(p, abierto = false) {
  const cuentas = `${crNegocios(p.businesses)} · ${bi(`${fmtNum(p.trials || 0)} en prueba`, `${fmtNum(p.trials || 0)} on trial`)}`;
  const notas = [esc(p.region_name || '')];
  let estado;
  if (p.launch_free_until && p.launch_free_until < KZ.hoy('Europe/Madrid')) {
    const dia = crDiaLargo(p.launch_free_until);
    estado = bi(`terminó el ${dia}`, `ended on ${dia}`);
    notas.push(esc(bi('las altas nuevas, con la prueba de 30 días', 'new sign-ups get the 30-day trial')));
  } else if (p.launch_free_until) {
    const dia = crDiaLargo(p.launch_free_until);
    estado = bi(`gratis hasta el ${dia}`, `free until ${dia}`);
    notas.push(esc(bi(`${fmtNum(p.free_launch || 0)} con el gratis hasta esa fecha`, `${fmtNum(p.free_launch || 0)} free until that date`)));
    if (!p.signups_free) notas.push(esc(bi('las altas nuevas ya van a la prueba (queda menos de un mes)', 'new sign-ups already get the trial (less than a month left)')));
  } else {
    estado = abierto ? bi('altas gratis sin fecha (para todos)', 'sign-ups free with no end date (everyone)') : bi('altas con prueba', 'sign-ups on trial');
  }
  if (abierto && p.launch_free_until) notas.push(esc(bi('mientras «para todos» no tenga fecha, manda el sin fecha', 'while “everyone” has no end date, no end date wins')));
  if (Number(p.free_open) > 0) notas.push(esc(bi(`${fmtNum(p.free_open)} gratis sin fecha`, `${fmtNum(p.free_open)} free with no end date`)));
  return `<span><b>${esc(p.name)}</b> · ${esc(estado)} · ${esc(cuentas)}</span><span class="sub">${notas.filter(Boolean).join(' · ')}</span>`;
}
/** Un error de las RPC de crecer, en cristiano. */
const crError = (e) => {
  const m = String(e?.codigo || e?.message || '');
  for (const [k, txt] of Object.entries(CR_ERR)) if (m.includes(k)) return txt();
  return e?.message || bi('No se ha podido completar. Prueba otra vez.', "Couldn't complete it. Try again.");
};

// ── La carta ────────────────────────────────────────────────────────────────
/** El mensaje de captación (en español: va a negocios de aquí). Sin precios,
 * sin cifras de usuarios, sin «te traemos clientes» y nunca quién lo pidió
 * (docs/negocios/correos.md de la app). */
function crCarta(g) {
  const n = Number(g.people) || 0;
  const titulo = n === 1 ? `Una persona ha pedido verte en Klendar` : `${fmtNum(n)} personas han pedido verte en Klendar`;
  const quien = n === 1 ? `Una persona ha pedido` : `${fmtNum(n)} personas han pedido`;
  const donde = crDonde(g) !== '—' ? ` (${crDonde(g)})` : '';
  // Una sola plantilla (sin comillas): la carta va siempre en español.
  const texto = `${titulo}

Hola:

${quien} en Klendar que ${g.name} esté en la app${donde}. Por privacidad no compartimos quién lo pide: solo contamos cuántas personas son.

Klendar es una app y una web donde los negocios de cada ciudad publican ofertas con cuenta atrás y eventos con reserva de plaza. La gente los descubre por cercanía y los canjea con un código QR de un solo uso que validas con tu móvil. Puedes darte de alta por tu cuenta en unos 10 minutos y, si prefieres que te ayudemos, solo tienes que decírnoslo.

Ahora no cuesta nada. Más adelante será de pago: te avisaremos al menos 30 días antes y tú decides si sigues. Nunca cobramos comisión por canje y no hay permanencia.

Si te interesa, entra en klendar.app/para-negocios o contesta a este mensaje. Si no, no te volveremos a escribir.

Un saludo,
Iván · Klendar
info@klendar.app · klendar.app/para-negocios`;
  return { titulo, texto };
}
/** La página imprimible (A4) de la carta: solo el número, el sitio y la zona. */
const crCartaUrl = (g) => `/carta?${new URLSearchParams({ n: String(Number(g.people) || 0), local: g.name || '', zona: crDonde(g) === '—' ? '' : crDonde(g) })}`;

function crPreparaCarta(g) {
  const d = $('#modal');
  const { texto } = crCarta(g);
  d.classList.add('ancho');
  d.innerHTML = `<form method="dialog">
    <h2>${esc(bi(`Carta para «${g.name}»`, `Letter for “${g.name}”`))}</h2>
    <div class="warn">${bi('<b>Solo a quien te ha dado su contacto o en mano.</b> Un correo o un WhatsApp comercial que no se ha pedido está prohibido, también a una empresa (LSSI, art. 21). Lo más fácil: imprime la carta y llévala al local.',
      "<b>Only to someone who gave you their contact details, or by hand.</b> An unsolicited commercial email or WhatsApp is forbidden, even to a business (Spain's LSSI, art. 21). Easiest: print the letter and take it to the venue.")}</div>
    <label class="f ancho"><span>${esc(bi('El mensaje (en español)', 'The message (in Spanish)'))}</span><textarea id="crCartaTxt" rows="14" readonly>${esc(texto)}</textarea></label>
    <p class="muted small" style="margin:0">${esc(bi('Nunca lleva quién lo pidió: solo cuántas personas son.', 'It never says who asked: only how many people.'))}</p>
    <div class="foot"><button type="button" class="btn ghost" data-cancel>${esc(bi('Cerrar', 'Close'))}</button>
      <a class="btn" href="${esc(crCartaUrl(g))}" target="_blank" rel="noopener">${ms('print')} ${esc(bi('Carta para imprimir (PDF)', 'Printable letter (PDF)'))}</a>
      <button type="submit" class="btn primary">${ms('content_copy')} ${esc(bi('Copiar', 'Copy'))}</button></div>
  </form>`;
  const cerrar = () => { d.classList.remove('ancho'); d.close(); };
  $('[data-cancel]', d).onclick = cerrar;
  d.oncancel = (e) => { e.preventDefault(); cerrar(); };
  $('form', d).onsubmit = async (e) => {
    e.preventDefault();
    try { await navigator.clipboard.writeText(texto); toast(bi('Copiada', 'Copied')); } catch {
      const ta = $('#crCartaTxt', d); ta.focus(); ta.select();
      toast(bi('Seleccionada: cópiala con Ctrl+C', 'Selected: copy it with Ctrl+C'));
    }
  };
  d.showModal();
}

// ── Buscar y elegir (negocio o grupo) ───────────────────────────────────────
/** Una ventana con un buscador y una lista para elegir uno. `busca(q)` →
 * filas; `fila(x)` → { titulo, sub }. Devuelve la fila elegida o null. */
function crElige({ titulo, intro = '', placeholder, busca, fila, boton, vacio }) {
  return new Promise((resolve) => {
    const d = $('#modal');
    d.classList.add('ancho');
    d.innerHTML = `<form method="dialog">
      <h2>${esc(titulo)}</h2>
      ${intro ? `<p class="muted" style="margin:0">${intro}</p>` : ''}
      <label class="f ancho"><span>${esc(bi('Buscar', 'Search'))}</span><input id="crBusca" type="search" autocomplete="off" placeholder="${esc(placeholder)}"></label>
      <div id="crRes" class="cr-res" aria-live="polite"></div>
      <div class="foot"><button type="button" class="btn ghost" data-cancel>${esc(bi('Cancelar', 'Cancel'))}</button></div>
    </form>`;
    let filas = [];
    const cerrar = (v) => { d.classList.remove('ancho'); d.close(); resolve(v); };
    $('[data-cancel]', d).onclick = () => cerrar(null);
    d.oncancel = (e) => { e.preventDefault(); cerrar(null); };
    $('form', d).onsubmit = (e) => e.preventDefault();
    const pinta = async () => {
      const q = $('#crBusca', d).value.trim();
      try { filas = (await busca(q)) || []; } catch (e) { $('#crRes', d).innerHTML = `<p class="err">${esc(crError(e))}</p>`; return; }
      $('#crRes', d).innerHTML = filas.length
        ? `<ul class="cr-lista">${filas.map((x, i) => { const f = fila(x); return `<li><span><b>${esc(f.titulo)}</b>${f.sub ? `<span class="sub">${esc(f.sub)}</span>` : ''}</span><button type="button" class="btn sm" data-i="${i}">${esc(boton)}</button></li>`; }).join('')}</ul>`
        : `<p class="muted">${esc(vacio)}</p>`;
      $$('[data-i]', d).forEach((b) => { b.onclick = () => cerrar(filas[Number(b.dataset.i)]); });
    };
    $('#crBusca', d).oninput = debounce(pinta, 300);
    d.showModal();
    $('#crBusca', d).focus();
    pinta();
  });
}

const crBuscaNegocios = (q) => rpc('admin_businesses_page', { p_status: 'all', p_query: q || null, p_plan: 'all', p_active: null, p_sort: q ? 'name' : 'created_desc', p_limit: 12, p_offset: 0 }).then((r) => r?.rows || []);

/** Enlazar un grupo con un negocio (avisa a quien lo pidió si ya sale). */
async function crEnlaza(g, negocio) {
  const b = negocio || await crElige({
    titulo: bi(`Enlazar «${g.name}» con un negocio`, `Link “${g.name}” to a business`),
    intro: esc(bi('El negocio que se ha dado de alta y es este sitio.', 'The business that has signed up and is this place.')),
    placeholder: bi('Nombre, ciudad o id del negocio…', 'Business name, city or id…'),
    busca: crBuscaNegocios,
    fila: (x) => ({ titulo: x.name, sub: [x.category, x.city, x.address, LABELS[x.verification_status] || x.verification_status].filter(Boolean).join(' · ') }),
    boton: bi('Enlazar', 'Link'),
    vacio: bi('Ningún negocio con eso.', 'No business matches.'),
  });
  if (!b) return false;
  const n = Number(g.people) || 0;
  if (!await confirmDlg(bi('¿Enlazar?', 'Link?'), esc(bi(
    `«${g.name}» quedará enlazado con «${b.name}». Si el negocio ya sale en Klendar (verificado y activo), se avisa ahora a ${n === 1 ? 'la persona que lo pidió' : `las ${n} personas que lo pidieron`} («${b.name} ya está en Klendar», según sus preferencias); si no, en cuanto salga. Los avisos no se pueden retirar.`,
    `“${g.name}” will be linked to “${b.name}”. If the business is already live on Klendar (verified and active), ${n === 1 ? 'the person who asked' : `the ${n} people who asked`} get a notice now (“${b.name} is now on Klendar”, depending on their settings); otherwise, as soon as it goes live. Notices can't be taken back.`)),
  { submit: bi('Enlazar', 'Link') })) return false;
  try {
    const r = await rpc('admin_link_venue_request', { p_group: g.id, p_business: b.id });
    toast(r?.business_live
      ? bi(`Enlazado. Avisadas ahora: ${fmtNum(r.notified_now || 0)}.`, `Linked. Notified now: ${fmtNum(r.notified_now || 0)}.`)
      : bi('Enlazado. Se avisará en cuanto el negocio salga en Klendar.', 'Linked. People will be told as soon as the business goes live.'));
    return true;
  } catch (e) { toast(crError(e), true); return false; }
}

/** Unir con otro grupo que es el mismo sitio: se elige cuál se queda. */
async function crUne(g) {
  const otro = await crElige({
    titulo: bi(`Unir «${g.name}» con otro`, `Merge “${g.name}” with another`),
    intro: esc(bi('Si es el mismo sitio pedido con otro nombre. Quien lo pidió en los dos cuenta una vez.', 'If it is the same place asked for under another name. Anyone who asked in both counts once.')),
    placeholder: bi('Nombre del sitio…', 'Name of the place…'),
    busca: (q) => rpc('admin_venue_requests', { p_status: null, p_city: null, p_q: q || g.name.split(/\s+/)[0] || null, p_limit: 20, p_offset: 0 })
      .then((r) => (r?.items || []).filter((x) => x.id !== g.id && x.status !== 'dismissed')),
    fila: (x) => ({ titulo: x.name, sub: `${crDonde(x)} · ${crPersonas(x.people)}${x.status === 'linked' ? ` · ${bi('enlazado', 'linked')}` : ''}` }),
    boton: bi('Elegir', 'Choose'),
    vacio: bi('Ningún otro sitio pedido con eso.', 'No other requested place matches.'),
  });
  if (!otro) return false;
  const r = await modal({
    title: bi('¿Cuál se queda?', 'Which one stays?'),
    intro: esc(bi('El otro pasa a este (con su gente y sus nombres) y deja de salir en la lista.', 'The other one moves into this one (with its people and names) and leaves the list.')),
    fields: [{ name: 'queda', label: bi('Se queda', 'Keep'), type: 'select', value: otro.status === 'linked' ? otro.id : g.id,
      options: [[g.id, `${g.name} · ${crDonde(g)} · ${crPersonas(g.people)}`], [otro.id, `${otro.name} · ${crDonde(otro)} · ${crPersonas(otro.people)}`]] }],
    submit: bi('Unir', 'Merge'),
  });
  if (!r) return false;
  const into = r.queda === otro.id ? otro : g;
  const from = into === g ? otro : g;
  try {
    const x = await rpc('admin_merge_venue_requests', { p_from: from.id, p_into: into.id });
    toast(bi(`Unidos: ${crPersonas(x?.people ?? 0)}.`, `Merged: ${crPersonas(x?.people ?? 0)}.`));
    return into.id;
  } catch (e) { toast(crError(e), true); return false; }
}

async function crRenombra(g) {
  const r = await modal({ title: bi('Renombrar', 'Rename'), intro: esc(bi('El nombre con que se ve y se agrupa (por ejemplo, el de su rótulo).', 'The name it shows and groups by (for example, the one on its sign).')),
    fields: [{ name: 'nombre', label: bi('Nombre', 'Name'), value: g.name, required: true }], submit: bi('Guardar', 'Save') });
  if (!r) return false;
  try { await rpc('admin_rename_venue_request', { p_group: g.id, p_name: r.nombre }); toast(bi('Guardado', 'Saved')); return true; } catch (e) { toast(crError(e), true); return false; }
}

async function crDescarta(g) {
  if (g.status === 'dismissed') {
    if (!await confirmDlg(bi('¿Reabrir?', 'Reopen?'), esc(bi('Vuelve a la lista de abiertos y la gente lo verá otra vez como «Esperando».', 'It goes back to the open list and people will see it as “Waiting” again.')), { submit: bi('Reabrir', 'Reopen') })) return false;
    try { await rpc('admin_dismiss_venue_request', { p_group: g.id, p_reason: null, p_reopen: true }); toast(bi('Reabierto', 'Reopened')); return true; } catch (e) { toast(crError(e), true); return false; }
  }
  const r = await modal({ title: bi(`Descartar «${g.name}»`, `Dismiss “${g.name}”`),
    intro: esc(bi('No es un sitio, ya cerró o no encaja en Klendar. Quien lo pidió lo verá como «No va a estar» (no se le avisa).', "It isn't a real place, has closed or doesn't fit Klendar. Whoever asked will see it as “Won't be on Klendar” (they aren't notified).")),
    fields: [{ name: 'motivo', label: bi('Motivo (solo para administración)', 'Reason (admin only)'), type: 'textarea' }], submit: bi('Descartar', 'Dismiss'), danger: true });
  if (!r) return false;
  try { await rpc('admin_dismiss_venue_request', { p_group: g.id, p_reason: r.motivo || null, p_reopen: false }); toast(bi('Descartado', 'Dismissed')); return true; } catch (e) { toast(crError(e), true); return false; }
}

async function crDesenlaza(g) {
  if (!await confirmDlg(bi('¿Quitar el enlace?', 'Remove the link?'), esc(bi('Vuelve a abiertos. Los avisos que ya salieron, salieron.', 'It goes back to open. Notices already sent stay sent.')), { submit: bi('Quitar el enlace', 'Remove the link'), danger: true })) return false;
  try { await rpc('admin_unlink_venue_request', { p_group: g.id }); toast(bi('Enlace quitado', 'Link removed')); return true; } catch (e) { toast(crError(e), true); return false; }
}

/** Lo que hace cada botón o elemento de menú (`data-cr="accion"`) de `g`. */
async function crAccion(accion, g, tras) {
  let hecho = false;
  if (accion === 'carta') { crPreparaCarta(g); return; }
  if (accion === 'enlazar') hecho = await crEnlaza(g);
  else if (accion === 'unir') {
    const queda = await crUne(g);
    if (queda && queda !== g.id && currentRoute()[1] === g.id) { go(`/pedidos/${queda}`); return; }
    hecho = Boolean(queda);
  } else if (accion === 'renombrar') hecho = await crRenombra(g);
  else if (accion === 'descartar' || accion === 'reabrir') hecho = await crDescarta(g);
  else if (accion === 'desenlazar') hecho = await crDesenlaza(g);
  if (hecho) tras();
}

const crMenu = (g, sm = false) => menuAcciones([
  g.status === 'linked' ? '' : itemMenu('data-cr="enlazar"', esc(bi('Enlazar con un negocio…', 'Link to a business…'))),
  itemMenu('data-cr="unir"', esc(bi('Unir con otro…', 'Merge with another…'))),
  itemMenu('data-cr="renombrar"', esc(bi('Renombrar…', 'Rename…'))),
  '-',
  g.status === 'linked' ? itemMenu('data-cr="desenlazar"', esc(bi('Quitar el enlace…', 'Remove the link…')), { peligro: true }) : '',
  g.status === 'dismissed' ? itemMenu('data-cr="reabrir"', esc(bi('Reabrir…', 'Reopen…')))
    : itemMenu('data-cr="descartar"', esc(bi('Descartar…', 'Dismiss…')), { peligro: true }),
], { label: bi('Más acciones', 'More actions'), icono: sm, sm });

// ── Locales pedidos ─────────────────────────────────────────────────────────
PAGES.pedidos = async (v, id) => {
  if (id) return crDetalle(v, id);
  const p = params();
  if (CR_ESTADOS.some(([k]) => k === p.estado)) CR.estado = p.estado;
  if (p.ciudad != null) CR.ciudad = p.ciudad;
  const aUrl = () => ponUrl('pedidos', { estado: CR.estado === 'open' ? null : CR.estado, ciudad: CR.ciudad || null });
  aUrl();
  v.innerHTML = `
    <div class="page-head"><h1>${esc(bi('Locales pedidos', 'Requested places'))}</h1><span class="spacer"></span><button class="btn sm ghost" id="crCsv">${esc(bi('Exportar CSV', 'Export CSV'))}</button></div>
    ${helpBox(bi('¿Qué es esto?', 'What is this?'), bi(
      `<p>Los sitios que la gente pide que estén en Klendar («Pedir un local», en la app y en la web: al buscar algo que no está o desde su cuenta). Se agrupan solos si tienen el mismo nombre (o muy parecido) y están cerca; si dos son el mismo, <b>Únelos</b>. La lista va por ciudad y, dentro, por cuánta gente lo pide: son los negocios a los que ir primero.</p>
       <p><b>Preparar carta</b> deja escrito el mensaje para el negocio y una carta para imprimir. <b>Enlazar</b> cuando ese sitio se dé de alta: quien lo pidió recibe «[Local] ya está en Klendar» en cuanto el negocio salga (verificado y activo). <b>Descartar</b> si no es un sitio o ya cerró: lo verán como «No va a estar».</p>
       <p><b>Privacidad</b>: aquí nunca sale quién lo pide, solo cuántas personas y los nombres con que lo escriben. El negocio, tampoco: solo el número. No lo cuentes de otra forma.</p>`,
      `<p>Places people ask to see on Klendar (“Ask for a place”, in the app and on the website: when a search finds nothing or from their account). They group automatically when the name is the same (or very similar) and they are close; if two are the same place, <b>Merge</b> them. The list goes by city and, within it, by how many people ask: those are the businesses to visit first.</p>
       <p><b>Prepare letter</b> writes the message for the business and a printable letter. <b>Link</b> it when the place signs up: whoever asked gets “[Place] is now on Klendar” as soon as the business is live (verified and active). <b>Dismiss</b> it if it isn't a real place or has closed: they'll see “Won't be on Klendar”.</p>
       <p><b>Privacy</b>: who asks never shows here, only how many people and the names they type. The business doesn't see it either: just the number. Don't share it any other way.</p>`))}
    <div class="tabs" id="crTabs"></div>
    <div class="toolbar"><input id="q" class="grow" type="search" placeholder="${esc(bi('Buscar por nombre…', 'Search by name…'))}" aria-label="${esc(bi('Buscar locales pedidos', 'Search requested places'))}" value="${esc(CR.q)}">
      <select id="crCiudad" aria-label="${esc(bi('Ciudad o zona', 'City or area'))}"></select></div>
    <div id="list"><div class="loading" role="status">${esc(bi('Cargando…', 'Loading…'))}</div></div>`;
  let filas = [];
  // Por partes, con «Ver más» (antes se cortaba en 200 sin avisar); la
  // primera trae además los recuentos y las ciudades.
  let r = null;
  const partes = porPartes('admin_venue_requests', async (n, ya) => {
    const x = await rpc('admin_venue_requests', { p_status: CR.estado, p_city: CR.ciudad || null, p_q: CR.q || null, p_limit: n, p_offset: ya.length });
    if (!ya.length) r = x;
    return x?.items || [];
  });
  const load = enOrden(() => cargaLista());
  const cargaLista = async () => {
    await partes.primera();
    const c = r?.counts || {};
    $('#crTabs').innerHTML = CR_ESTADOS.map(([k, nombre]) => `<button type="button" data-t="${k}" class="${CR.estado === k ? 'on' : ''}" aria-pressed="${CR.estado === k}">${esc(nombre())} <span class="muted">${fmtNum(c[k] || 0)}</span></button>`).join('');
    $$('#crTabs button').forEach((b) => { b.onclick = () => { CR.estado = b.dataset.t; aUrl(); load(); }; });
    const ciudades = r?.cities || [];
    const sel = $('#crCiudad');
    sel.innerHTML = `<option value="">${esc(bi('Todas las ciudades y zonas', 'All cities and areas'))}</option>${ciudades.map((x) => `<option value="${esc(x.id || '')}"${String(x.id || '') === CR.ciudad ? ' selected' : ''}>${esc(x.name)} (${fmtNum(x.people)})</option>`).join('')}${CR.ciudad && !ciudades.some((x) => String(x.id) === CR.ciudad) ? `<option value="${esc(CR.ciudad)}" selected>${esc(CR.ciudad)}</option>` : ''}`;
    pintaFilas(c);
  };
  const pintaFilas = (c = r?.counts || {}) => {
    filas = partes.filas;
    $('#list').innerHTML = `${CR.estado === 'open' && c.people_open ? `<p class="muted small" style="margin:0 0 10px">${esc(bi(`${fmtNum(c.people_open)} peticiones en ${fmtNum(c.open || 0)} sitios abiertos.`, `${fmtNum(c.people_open)} requests across ${fmtNum(c.open || 0)} open places.`))}</p>` : ''}${table({
      cols: [
        { h: bi('Local', 'Place'), r: (g) => `<a class="link title" href="/pedidos/${esc(g.id)}">${esc(g.name)}</a>${g.business_name ? `<span class="sub">→ ${esc(g.business_name)}</span>` : ''}` },
        { h: bi('Ciudad o zona', 'City or area'), r: (g) => esc(crDonde(g)) },
        { h: bi('Lo piden', 'Asked by'), num: true, r: (g) => `<b>${fmtNum(g.people)}</b> <span class="muted small">${esc(bi(Number(g.people) === 1 ? 'persona' : 'personas', Number(g.people) === 1 ? 'person' : 'people'))}</span>` },
        { h: bi('Último', 'Latest'), r: (g) => `<span class="nowrap">${esc(ago(g.last_request_at))}</span>` },
        { h: bi('Estado', 'Status'), r: (g) => crEstado(g) },
        { h: '', r: (g, i) => `<div class="actions cr-acciones" data-fila="${i}">${g.status === 'dismissed' ? '' : `<button type="button" class="btn sm" data-cr="carta">${esc(bi('Preparar carta', 'Prepare letter'))}</button>`}${crMenu(g, true)}</div>` },
      ],
      rows: filas,
      empty: CR.q || CR.ciudad ? bi('Nada con esos filtros.', 'Nothing with those filters.')
        : CR.estado === 'open' ? bi('Nadie ha pedido ningún sitio todavía.', 'Nobody has asked for a place yet.') : bi('Ninguno.', 'None.'),
    })}${partes.hayMas ? botonVerMas('pedidos') : ''}`;
    $$('#list tbody tr').forEach((tr) => tr.setAttribute('data-parte-fila', ''));
    $$('#list [data-fila]').forEach((caja) => {
      const g = filas[Number(caja.dataset.fila)];
      $$('[data-cr]', caja).forEach((b) => { b.onclick = () => esperando(b, () => crAccion(b.dataset.cr, g, load)); });
    });
    enlazaVerMas($('#list'), partes, () => pintaFilas());
    I18N.translate($('#list'));
  };
  $('#q').oninput = debounce(() => { CR.q = $('#q').value.trim(); load(); });
  $('#crCiudad').onchange = () => { CR.ciudad = $('#crCiudad').value; aUrl(); load(); };
  // El CSV, con todas (parte a parte), no solo las que se ven.
  $('#crCsv').onclick = (e) => esperando(e.currentTarget, async () => downloadCsv('locales-pedidos', await partes.todas(), [['name', bi('local', 'place')], [(g) => crDonde(g), bi('ciudad o zona', 'city or area')], ['people', bi('personas', 'people')], ['status', bi('estado', 'status')], ['business_name', bi('negocio', 'business')], ['last_request_at', bi('último', 'latest')], ['created_at', bi('primero', 'first')]]));
  await load();
};

async function crDetalle(v, id) {
  const g = ES_ID.test(id) ? await rpc('admin_venue_request_detail', { p_group: id }) : null;
  if (!g) throw Object.assign(new Error(bi('Ese sitio pedido no existe (o se ha unido con otro).', "That requested place doesn't exist (or was merged into another).")), { noEsta: true });
  const nombres = g.names || [];
  const lista = (xs) => (xs.length ? `<ul class="cr-nombres">${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="muted">—</p>');
  v.innerHTML = `
    <div class="page-head"><a class="btn sm ghost" href="/pedidos">← ${esc(bi('Locales pedidos', 'Requested places'))}</a></div>
    <div class="detail-head">
      <div class="ph">${ms('add_business')}</div>
      <div><h1>${esc(g.name)}</h1><div class="tags">${crEstado(g)} <span class="tag dim">${esc(crPersonas(g.people))}</span></div></div>
      <span class="spacer"></span>
      <div class="actions">
        ${g.status === 'dismissed' ? '' : `<button class="btn" data-cr="carta">${esc(bi('Preparar carta', 'Prepare letter'))}</button>`}
        ${g.status === 'linked' && g.business_id ? `<a class="btn" href="/negocios/${esc(g.business_id)}">${esc(bi('Ver el negocio', 'See the business'))}</a>`
          : g.status === 'open' ? `<button class="btn" data-cr="enlazar">${esc(bi('Enlazar con un negocio…', 'Link to a business…'))}</button>` : `<button class="btn" data-cr="reabrir">${esc(bi('Reabrir…', 'Reopen…'))}</button>`}
        ${crMenu(g)}
      </div>
    </div>
    <div class="grid2">
      <div class="card"><h2>${esc(bi('Datos', 'Details'))}</h2><dl class="kv">
        <dt>${esc(bi('Ciudad o zona', 'City or area'))}</dt><dd>${esc(crDonde(g))}</dd>
        <dt>${esc(bi('Lo piden', 'Asked by'))}</dt><dd>${esc(crPersonas(g.people))}</dd>
        <dt>${esc(bi('Primera petición', 'First request'))}</dt><dd>${fmtDate(g.created_at)}</dd>
        <dt>${esc(bi('Última', 'Latest'))}</dt><dd>${fmtDate(g.last_request_at)}</dd>
        <dt>${esc(bi('Punto del local', "Place's location"))}</dt><dd>${g.lat != null ? `<a class="link" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${Number(g.lat)},${Number(g.lng)}">${esc(bi('ver en el mapa', 'see on the map'))} ↗</a>` : '—'}</dd>
        ${g.business_id ? `<dt>${esc(bi('Negocio', 'Business'))}</dt><dd><a class="link" href="/negocios/${esc(g.business_id)}">${esc(g.business_name || g.business_id)}</a> ${g.business_live ? `<span class="tag ok">${esc(bi('sale en Klendar', 'live'))}</span>` : `<span class="tag warn">${esc(bi('aún no sale', 'not live yet'))}</span>`}</dd>
          <dt>${esc(bi('Avisos', 'Notices'))}</dt><dd>${esc(bi(`${fmtNum(g.notified || 0)} enviados · ${fmtNum(g.pending_notices || 0)} pendientes`, `${fmtNum(g.notified || 0)} sent · ${fmtNum(g.pending_notices || 0)} pending`))}</dd>` : ''}
        ${g.dismissed_reason ? `<dt>${esc(bi('Motivo del descarte', 'Reason for dismissing'))}</dt><dd>${esc(g.dismissed_reason)}</dd>` : ''}
      </dl></div>
      <div class="card"><h2>${esc(bi('Cómo lo piden', 'How people ask for it'))}</h2>
        <p class="muted small">${esc(bi('Los nombres con que lo escriben y cuántas veces. Sin personas.', 'The names people type and how many times. No people.'))}</p>
        ${nombres.length ? `<ul class="cr-nombres">${nombres.map((x) => `<li>${esc(x.name)} <span class="muted">× ${fmtNum(x.count)}</span></li>`).join('')}</ul>` : '<p class="muted">—</p>'}
        <h3 style="margin-top:12px">${esc(bi('Direcciones que escriben', 'Addresses typed'))}</h3>${lista(g.addresses || [])}
        <h3 style="margin-top:12px">${esc(bi('Ciudades o zonas que escriben', 'Cities or areas typed'))}</h3>${lista(g.places || [])}
      </div>
    </div>`;
  $$('[data-cr]', v).forEach((b) => { b.onclick = () => esperando(b, () => crAccion(b.dataset.cr, g, () => route())); });
}

// ── En la ficha de un negocio ───────────────────────────────────────────────
/** «Locales pedidos que pueden ser este» (nombre parecido y cerca), con
 * «Enlazar». Lo llama `businessDetail` (admin.js) en su hueco `#crecerPedidos`. */
async function pedidosEnFicha(v, b) {
  const caja = v.querySelector('#crecerPedidos');
  if (!caja) return;
  let filas = [];
  try { filas = (await rpc('admin_venue_request_matches', { p_business: b.id })) || []; } catch { filas = []; }
  if (!filas.length || !caja.isConnected) { caja.remove(); return; }
  caja.className = 'card';
  caja.innerHTML = `<h2>${esc(bi('Locales pedidos que pueden ser este', 'Requested places that may be this one'))}</h2>
    <p class="muted small" style="margin:0 0 8px">${esc(bi('Gente que pidió en Klendar un sitio con un nombre parecido, cerca. Al enlazarlo, cuando el negocio salga se les avisa.', 'People who asked on Klendar for a place with a similar name, nearby. Once linked, they are told when the business goes live.'))}</p>
    ${table({
      cols: [
        { h: bi('Local pedido', 'Requested place'), r: (g) => `<a class="link title" href="/pedidos/${esc(g.id)}">${esc(g.name)}</a>` },
        { h: bi('Ciudad o zona', 'City or area'), r: (g) => esc(crDonde(g)) },
        { h: bi('Lo piden', 'Asked by'), num: true, r: (g) => fmtNum(g.people) },
        { h: '', r: (g, i) => (g.linked_here ? `<span class="tag ok">${esc(bi('Enlazado aquí', 'Linked here'))}</span>` : `<button type="button" class="btn sm" data-enlaza="${i}">${esc(bi('Enlazar', 'Link'))}</button>`) },
      ],
      rows: filas,
    })}`;
  $$('[data-enlaza]', caja).forEach((btn) => {
    btn.onclick = () => esperando(btn, async () => {
      if (await crEnlaza(filas[Number(btn.dataset.enlaza)], b)) pedidosEnFicha(v, b).catch(() => {});
    });
  });
  I18N.translate(caja);
}

// ── Dónde crecer ────────────────────────────────────────────────────────────
/** Un identificador de ciudad a partir de un nombre: «San Sebastián» → «sansebastian». */
/** La comunidad de la ciudad de Klendar más cercana (para proponerla al dar de alta una). */
const crRegionCerca = (C, lat, lng) => {
  const la = Number(lat), lo = Number(lng);
  const conReg = (C || []).filter((c) => c.region);
  if (!conReg.length || !Number.isFinite(la) || !Number.isFinite(lo)) return 'MD';
  return conReg.reduce((a, c) => ((c.lat - la) ** 2 + (c.lng - lo) ** 2 < (a.lat - la) ** 2 + (a.lng - lo) ** 2 ? c : a)).region;
};
const crIdCiudad = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 32);
/** El que escribe el admin: igual, pero respeta los guiones entre palabras
 *  (P12 · A-169: «vitoria-gasteiz»). Las versiones de la app anteriores a la
 *  que los acepta no ven una ciudad con guion: por eso el propuesto va sin. */
const crIdEscrito = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 32).replace(/-$/, '');

PAGES.crecer = async (v) => {
  const [zonas, ciudades, gratis] = await Promise.all([rpc('admin_city_waitlist'), rpc('admin_klendar_cities'), rpc('admin_launch_free_provinces')]);
  const Z = zonas || [];
  const C = ciudades || [];
  const G = gratis || {};
  const P = G.provinces || [];
  const SIN = G.unknown || { businesses: 0, trials: 0, list: [] };
  // La fecha para todos (20261289000000). Sin la migración, la lista no trae
  // `all_until` y el bloque lo dice en vez de enseñar botones que fallarían.
  const CON_TODOS = Object.prototype.hasOwnProperty.call(G, 'all_until');
  const TODOS = G.all_until || null;
  // «Sin fecha de fin» (20261299804600): sin la migración, la lista no trae
  // `all_open` y no se ofrece (lo dice).
  const CON_ABIERTO = Object.prototype.hasOwnProperty.call(G, 'all_open');
  const ABIERTO = G.all_open === true;
  const SIN_FECHA_N = Number(G.launch_open) || 0;
  // Para el selector: las provincias que no están ya en la lista.
  const OTRAS = (G.all || []).filter((x) => !P.some((p) => p.code === x.code));
  v.innerHTML = `
    <div class="page-head"><h1>${esc(bi('Dónde crecer', 'Where to grow'))}</h1></div>
    ${helpBox(bi('¿Qué es esto?', 'What is this?'), bi(
      `<p>Las zonas donde la gente ha pedido «Avísame cuando Klendar llegue» (en Descubre, cuando cerca no hay ningún negocio). Arriba, las que más gente esperan: confirmadas y aún sin avisar. Con cuenta cuenta ya; sin cuenta, solo cuando confirman el correo (lo que no se confirma se borra a los 7 días).</p>
       <p><b>Activar ciudad…</b> da de alta (o vuelve a encender) una ciudad de Klendar y avisa una sola vez, por notificación y por correo, a quien espera a menos de 40 km. <b>Avisar ahora</b> avisa solo a esa zona (por ejemplo, un barrio de una ciudad que ya está y donde ya hay negocios). Los dos <b>no tienen vuelta atrás</b>: hazlo cuando de verdad haya negocios publicando.</p>
       <p><b>Privacidad</b>: no se guarda la posición de nadie, solo la zona redondeada (unos 10 km) y su nombre; aquí no salen correos ni personas, solo cuántas.</p>`,
      `<p>Areas where people asked “Tell me when Klendar arrives” (in Discover, when there are no businesses nearby). At the top, those with the most people waiting: confirmed and not yet notified. With an account it counts straight away; without one, only after confirming the email (anything unconfirmed is deleted after 7 days).</p>
       <p><b>Activate city…</b> adds (or switches back on) a Klendar city and notifies once, by notification and email, everyone waiting within 40 km. <b>Notify now</b> only notifies that area (for example, a neighbourhood in a city that is already live and has businesses). Neither <b>can be undone</b>: do it when businesses are really posting.</p>
       <p><b>Privacy</b>: nobody's position is stored, only the rounded area (about 10 km) and its name; no emails or people show here, only how many.</p>`))}
    <div class="card"><h2>${esc(bi('Dónde esperan a Klendar', 'Where people are waiting for Klendar'))}</h2>
      <div id="crZonas"></div></div>
    <div class="card"><h2>${esc(bi('Gratis de lanzamiento para todos', 'Free launch for everyone'))}</h2>
      <div id="crTodos"></div></div>
    <div class="card"><h2>${esc(bi('Gratis de lanzamiento por provincia', 'Free launch by province'))}</h2>
      <p class="muted small" style="margin:0 0 8px">${esc(bi(
        `Con el «Gratis para todos» puesto, cada alta entra gratis hasta la fecha más tardía de las dos (la de todos o la de su provincia). Un negocio que se da de alta en una provincia con el gratis puesto entra gratis hasta esa fecha, en vez de la prueba de 30 días. Su provincia sale del código postal de su dirección o, si no lo tiene, de su punto en el mapa. ${crGratisReglaAlta()} Aquí salen las provincias con el gratis puesto o con negocios.`,
        `A business that signs up in a province with free launch on is free until that date instead of getting the 30-day trial. Its province comes from the postcode in its address or, without one, from its point on the map. ${crGratisReglaAlta(true)} Listed here: provinces with free launch on or with businesses. With “Free for everyone” on, each sign-up is free until the later of the two dates (everyone’s or its province’s).`))}</p>
      <div class="toolbar"><select id="crProvOtra" aria-label="${esc(bi('Otra provincia', 'Another province'))}"><option value="">${esc(bi('Otra provincia…', 'Another province…'))}</option>${OTRAS.map((x) => `<option value="${esc(x.code)}">${esc(x.name)}</option>`).join('')}</select>
        <button type="button" class="btn sm" id="crProvOtraBtn" disabled>${esc(bi('Gratis de lanzamiento…', 'Free launch…'))}</button></div>
      <div id="crProvincias"></div></div>
    <div class="card"><h2>${esc(bi('Ciudades de Klendar', 'Klendar cities'))}</h2>
      <p class="muted small" style="margin:0 0 8px">${esc(bi('Las que salen en las listas de ciudades (y desde las que se cuenta la zona de cada uno). Apagar una no borra nada. El «Gratis de lanzamiento» va por provincia, arriba.', 'The ones shown in city lists (and used to place each area). Switching one off deletes nothing. “Free launch” goes by province, above.'))}</p>
      <div id="crCiudades"></div></div>`;
  const cerca = (z) => (z.nearest_city ? `${esc(z.nearest_city.name)} <span class="muted small">· ${fmtNum(z.nearest_city.km)} km</span> ${z.nearest_city.active ? `<span class="tag ok">${esc(bi('activa', 'live'))}</span>` : `<span class="tag dim">${esc(bi('apagada', 'off'))}</span>`}` : '—');
  $('#crZonas').innerHTML = table({
    cols: [
      { h: bi('Zona', 'Area'), r: (z) => `<span class="title">${esc(z.zone)}</span>${z.lat != null ? `<span class="sub">${String(z.lat).replace('.', ',')}, ${String(z.lng).replace('.', ',')}</span>` : ''}` },
      { h: bi('Esperando', 'Waiting'), num: true, r: (z) => `<b>${fmtNum(z.people)}</b><span class="sub">${esc(bi(`${fmtNum(z.accounts)} con cuenta · ${fmtNum(z.emails)} por correo`, `${fmtNum(z.accounts)} with account · ${fmtNum(z.emails)} by email`))}</span>` },
      { h: bi('Sin confirmar', 'Unconfirmed'), num: true, r: (z) => fmtNum(z.unconfirmed) },
      { h: bi('Ciudad de Klendar más cercana', 'Nearest Klendar city'), r: cerca },
      { h: bi('Negocios cerca', 'Businesses nearby'), num: true, r: (z) => fmtNum(z.businesses_near) },
      { h: bi('Último', 'Latest'), r: (z) => `<span class="nowrap">${esc(ago(z.last_at))}</span>` },
      { h: '', r: (z, i) => `<div class="actions cr-acciones"><button type="button" class="btn sm" data-activa="${i}">${esc(bi('Activar ciudad…', 'Activate city…'))}</button><button type="button" class="btn sm" data-avisa="${i}"${Number(z.people) > 0 ? '' : ' disabled'}>${esc(bi('Avisar ahora', 'Notify now'))}</button></div>` },
    ],
    rows: Z,
    empty: bi('Nadie espera a Klendar en ninguna zona todavía.', 'Nobody is waiting for Klendar anywhere yet.'),
  });
  $('#crCiudades').innerHTML = table({
    cols: [
      { h: bi('Ciudad', 'City'), r: (c) => `<span class="title">${esc(c.name)}</span><span class="sub"><code>${esc(c.id)}</code></span>` },
      { h: bi('Centro', 'Centre'), r: (c) => `<a class="link" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${Number(c.lat)},${Number(c.lng)}">${Number(c.lat).toFixed(3)}, ${Number(c.lng).toFixed(3)} ↗</a>` },
      { h: bi('Comunidad', 'Region'), r: (c) => (c.region ? esc(festCcaa(c.region)) : `<span class="tag warn">${esc(bi('sin comunidad', 'no region'))}</span>`) },
      { h: bi('Estado', 'Status'), r: (c) => (c.active ? `<span class="tag ok">${esc(bi('Encendida', 'On'))}</span>` : `<span class="tag dim">${esc(bi('Apagada', 'Off'))}</span>`) },
      { h: '', r: (c, i) => `<div class="actions cr-acciones">${c.active ? `<button type="button" class="btn sm" data-apaga="${i}">${esc(bi('Apagar…', 'Switch off…'))}</button>` : `<button type="button" class="btn sm" data-enciende="${i}">${esc(bi('Encender…', 'Switch on…'))}</button>`}</div>` },
    ],
    rows: C,
    empty: bi('No hay ciudades.', 'No cities.'),
  });
  // «Gratis de lanzamiento» por provincia (migración 20261260100003 de la
  // app): «Málaga · gratis hasta el 31 mar 2027 · 12 negocios · 0 en prueba».
  // Al final, «Sin provincia»: los que no se sabe de dónde son (entran en la
  // prueba); se arreglan en su ficha con «Cambiar plan…».
  const sinProvincia = Number(SIN.businesses) > 0
    ? `<div class="cr-sinprov"><p style="margin:12px 0 4px"><b>${esc(bi('Sin provincia', 'No province'))}</b> · ${esc(crNegocios(SIN.businesses))} · ${esc(bi(`${fmtNum(SIN.trials || 0)} en prueba`, `${fmtNum(SIN.trials || 0)} on trial`))}</p>
       <p class="muted small" style="margin:0 0 6px">${esc(ABIERTO
         ? bi('Ni código postal en la dirección ni un punto dentro de España. Con el «Gratis para todos» sin fecha, también entran gratis, sin fecha.', 'No postcode in the address and no point inside Spain. With “Free for everyone” with no end date, they are also free, with no end date.')
         : TODOS
         ? bi('Ni código postal en la dirección ni un punto dentro de España. Con el «Gratis para todos» puesto, también entran gratis hasta esa fecha.', 'No postcode in the address and no point inside Spain. With “Free for everyone” on, they are also free until that date.')
         : bi('Ni código postal en la dirección ni un punto dentro de España: entran en la prueba de 30 días. Si alguno debería tener el gratis, ábrelo y usa «Cambiar plan…».', 'No postcode in the address and no point inside Spain: they get the 30-day trial. If one should be free, open it and use “Change plan…”.'))}</p>
       <ul class="cr-lista">${(SIN.list || []).map((b) => `<li><span><a class="link" href="/negocios/${esc(b.id)}">${esc(b.name)}</a>${b.city ? `<span class="sub">${esc(b.city)}</span>` : ''}</span></li>`).join('')}</ul></div>`
    : '';
  const accionesGratis = (p, i) => `<div class="cr-acciones">${p.launch_free_until
    ? `<button type="button" class="btn sm" data-gratis-fecha="${i}">${esc(bi('Cambiar la fecha…', 'Change the date…'))}</button><button type="button" class="btn sm" data-gratis-quita="${i}">${esc(bi('Quitar el gratis…', 'Stop free sign-ups…'))}</button>`
    : `<button type="button" class="btn sm" data-gratis="${i}">${esc(bi('Gratis de lanzamiento…', 'Free launch…'))}</button>`}</div>`;
  $('#crProvincias').innerHTML = (P.length
    ? `<ul class="cr-lista cr-prov">${P.map((p, i) => `<li><span>${crGratisProvincia(p, ABIERTO)}</span>${accionesGratis(p, i)}</li>`).join('')}</ul>`
    : `<p class="muted">${esc(bi('Ninguna provincia tiene el gratis puesto ni negocios todavía.', 'No province has free launch on or any businesses yet.'))}</p>`) + sinProvincia;

  // «Gratis de lanzamiento para todos» (20261289000000 de la app): una fecha
  // para todos los negocios, estén donde estén (también fuera de España); o,
  // desde la 20261299804600, sin fecha de fin (lo que dicen las condiciones:
  // «Mientras no tenga fecha de fin, no termina»).
  const enMarcha = TODOS && TODOS >= KZ.hoy('Europe/Madrid');
  const estadoTodos = ABIERTO
    ? `<b>${esc(bi('Gratis para todos, sin fecha de fin', 'Free for everyone, with no end date'))}</b>`
    : TODOS
      ? `<b>${esc(bi(`Gratis hasta el ${crDiaLargo(TODOS)}`, `Free until ${crDiaLargo(TODOS)}`))}</b>${enMarcha ? '' : ` · ${esc(bi('ya terminó', 'already ended'))}`}`
      : `<b>${esc(bi('Sin gratis para todos', 'No free launch for everyone'))}</b> · ${esc(bi('cada provincia, con lo suyo (abajo)', 'each province on its own (below)'))}`;
  const quedanSin = !ABIERTO && SIN_FECHA_N > 0
    ? `<p class="muted small" style="margin:0 0 6px">${esc(bi(`${crNegocios(SIN_FECHA_N)} siguen con el gratis sin fecha: lo conservan hasta que pongas una fecha para todos (con un mes de aviso).`,
      `${crNegocios(SIN_FECHA_N)} still have it with no end date: they keep it until you set a date for everyone (with a month’s notice).`))}</p>`
    : '';
  $('#crTodos').innerHTML = !CON_TODOS
    ? `<p class="muted">${esc(bi('Falta la migración 20261289000000 de la app en esta base: hasta entonces, solo por provincia (abajo).', 'This database is missing app migration 20261289000000: until then, by province only (below).'))}</p>`
    : `<p style="margin:0 0 6px">${estadoTodos}</p>${quedanSin}
       <p class="muted small" style="margin:0 0 8px">${esc(ABIERTO
        ? bi(`Todos los negocios que se den de alta, estén donde estén (también fuera de España), entran gratis sin fecha de fin en vez de la prueba de 30 días, y nadie recibe avisos de fin ni se bloquea. Tampoco se enseña ninguna fecha (ni en la app ni en el panel). Para empezar a cobrar: «Poner fecha de fin…», como pronto dentro de 30 días; entonces todos los que lo tienen sin fecha pasan a esa fecha y reciben los avisos de siempre.`,
          `Every business that signs up, wherever it is (also outside Spain), is free with no end date instead of getting the 30-day trial, and nobody gets end-of-period notices or is blocked. No date is shown anywhere (app or dashboard). To start charging: “Set an end date…”, 30 days away at the earliest; then everyone who has it with no end date moves to that date and gets the usual notices.`)
        : bi(`Todos los negocios que se den de alta, estén donde estén (también fuera de España), entran gratis hasta ese día en vez de la prueba de 30 días; las pruebas que acaben antes pasan también a gratis. Si su provincia tiene una fecha más tardía, la suya. ${crGratisReglaAlta()} Para volver a limitarlo por provincias: quítalo aquí y deja o pon la fecha en las provincias que quieras.`,
          `Every business that signs up, wherever it is (also outside Spain), is free until that day instead of getting the 30-day trial; trials ending earlier also become free. If its province has a later date, that one. ${crGratisReglaAlta(true)} To limit it by province again: switch it off here and keep or set the date in the provinces you want.`))}</p>
       ${CON_ABIERTO ? '' : `<p class="muted small" style="margin:0 0 8px">${esc(bi('«Sin fecha de fin» necesita la migración 20261299804600 de la app en esta base.', '“No end date” needs app migration 20261299804600 in this database.'))}</p>`}
       <div class="cr-acciones">${ABIERTO
        ? `<button type="button" class="btn sm" id="crTodosFecha">${esc(bi('Poner fecha de fin…', 'Set an end date…'))}</button><button type="button" class="btn sm" id="crTodosQuita">${esc(bi('Quitar el gratis para todos…', 'Stop free for everyone…'))}</button>`
        : TODOS
          ? `<button type="button" class="btn sm" id="crTodosFecha">${esc(bi('Cambiar la fecha…', 'Change the date…'))}</button>${CON_ABIERTO ? `<button type="button" class="btn sm" id="crTodosSin">${esc(bi('Sin fecha de fin…', 'No end date…'))}</button>` : ''}<button type="button" class="btn sm" id="crTodosQuita">${esc(bi('Quitar el gratis para todos…', 'Stop free for everyone…'))}</button>`
          : `${CON_ABIERTO ? `<button type="button" class="btn sm" id="crTodosSin">${esc(bi('Gratis para todos, sin fecha…', 'Free for everyone, no end date…'))}</button>` : ''}<button type="button" class="btn sm" id="crTodosFecha">${esc(bi('Gratis para todos hasta una fecha…', 'Free for everyone until a date…'))}</button>`}</div>`;
  const todosFecha = $('#crTodosFecha', v);
  if (todosFecha) {
    todosFecha.onclick = () => esperando(todosFecha, async () => {
      // Ponérsela a quien lo tiene sin fecha es adelantar el fin: un mes de aviso.
      const desdeSin = ABIERTO || SIN_FECHA_N > 0;
      const minimo = KZ.hoy('Europe/Madrid', desdeSin ? 30 : 1);
      const r = await modal({
        title: ABIERTO ? bi('Poner fecha de fin para todos', 'Set an end date for everyone')
          : TODOS ? bi('Cambiar la fecha para todos', 'Change the date for everyone') : bi('Gratis de lanzamiento para todos', 'Free launch for everyone'),
        intro: esc(desdeSin
          ? bi(`Para todos los negocios, estén donde estén. Los que lo tienen sin fecha${SIN_FECHA_N ? ` (${crNegocios(SIN_FECHA_N)})` : ''} pasan a esta fecha (o a la de su provincia, si es más tardía), y las pruebas sin tarjeta que acaben antes, también. Es poner fin a lo que no lo tenía: como pronto dentro de 30 días (un mes de aviso, como dicen las condiciones). ${crGratisReglaAlta()}`,
            `For every business, wherever it is. Those who have it with no end date${SIN_FECHA_N ? ` (${crNegocios(SIN_FECHA_N)})` : ''} move to this date (or their province’s, if later), and so do trials without a card that end earlier. It puts an end to something that had none: 30 days away at the earliest (a month’s notice, as the terms say). ${crGratisReglaAlta(true)}`)
          : bi(`Para todos los negocios, estén donde estén. Las pruebas sin tarjeta que acaben antes de la fecha y los que tienen la fecha de antes pasan a gratis hasta ese día. Alargar se puede siempre; adelantarla, solo con un mes de aviso (como pronto dentro de 30 días). ${crGratisReglaAlta()}`,
            `For every business, wherever it is. Trials without a card that end before the date, and those on the previous date, become free until that day. Extending is always possible; bringing it forward only with a month’s notice (30 days away at the earliest). ${crGratisReglaAlta(true)}`)),
        warn: esc(bi('Un mes antes del fin, cada negocio recibe una notificación y un correo, y otra vez 7 días y 1 día antes. Después, para seguir, el plan tiene que estar al día.',
          'A month before the end, each business gets a notification and an email, and again 7 days and 1 day before. After that, the plan has to be paid to keep going.')),
        fields: [{ name: 'until', label: bi('Gratis hasta el (incluido)', 'Free until (inclusive)'), type: 'date', value: TODOS && TODOS >= minimo ? TODOS : '', min: minimo, required: true }],
        submit: ABIERTO ? bi('Poner la fecha', 'Set the date') : TODOS ? bi('Cambiar la fecha', 'Change the date') : bi('Encender', 'Switch on'),
      });
      if (!r) return;
      try {
        const x = await rpc('admin_set_launch_free_all', { p_until: r.until });
        toast(bi(`Hecho: gratis para todos hasta el ${crDiaLargo(r.until)}. Cambiados ahora: ${fmtNum(x?.businesses || 0)}.`,
          `Done: free for everyone until ${crDiaLargo(r.until)}. Changed now: ${fmtNum(x?.businesses || 0)}.`));
        route();
      } catch (e) { toast(crError(e), true); }
    });
  }
  const todosSin = $('#crTodosSin', v);
  if (todosSin) {
    todosSin.onclick = () => esperando(todosSin, async () => {
      if (!await confirmDlg(bi('¿Gratis para todos, sin fecha de fin?', 'Free for everyone, with no end date?'), esc(TODOS
        ? bi(`Los que lo tienen hasta el ${crDiaLargo(TODOS)} (y los de la fecha de su provincia) pasan a sin fecha, y las pruebas sin tarjeta, a gratis sin fecha. Las altas nuevas, gratis sin fecha. Nadie recibe avisos de fin ni se bloquea, y no se enseña ninguna fecha. Los avisos del fin que ya hayan salido no se pueden retirar.`,
          `Those who have it until ${crDiaLargo(TODOS)} (and those on their province’s date) move to no end date, and trials without a card become free with no end date. New sign-ups, free with no end date. Nobody gets end-of-period notices or is blocked, and no date is shown. End notices already sent can’t be withdrawn.`)
        : bi('Todos los negocios, estén donde estén, entran gratis sin fecha de fin; las pruebas sin tarjeta (también las ya acabadas) pasan a gratis sin fecha, y los que tienen el gratis de lanzamiento con fecha, a sin fecha. Nadie recibe avisos de fin ni se bloquea. Los regalos a mano («Cambiar plan…») y lo pagado no se tocan.',
          'Every business, wherever it is, is free with no end date; trials without a card (also ended ones) become free with no end date, and those with the free launch period until a date move to no end date. Nobody gets end-of-period notices or is blocked. Manual gifts (“Change plan…”) and paid plans are not touched.')),
      { submit: bi('Sin fecha de fin', 'No end date') })) return;
      try {
        const x = await rpc('admin_set_launch_free_all_open');
        toast(bi(`Hecho: gratis para todos, sin fecha de fin. Cambiados ahora: ${fmtNum(x?.businesses || 0)}.`,
          `Done: free for everyone, with no end date. Changed now: ${fmtNum(x?.businesses || 0)}.`));
        route();
      } catch (e) { toast(faltaFirma(e) ? CR_ERR.admin_set_launch_free_all_open() : crError(e), true); }
    });
  }
  const todosQuita = $('#crTodosQuita', v);
  if (todosQuita) {
    todosQuita.onclick = () => esperando(todosQuita, async () => {
      if (!await confirmDlg(bi('¿Quitar el gratis para todos?', 'Stop free for everyone?'), esc(ABIERTO
        ? bi('Las altas nuevas vuelven a la prueba de 30 días, salvo en las provincias que tengan su fecha (abajo). Los negocios que ya lo tienen lo conservan sin fecha, hasta que pongas una fecha para todos (con un mes de aviso).',
          'New sign-ups go back to the 30-day trial, except in provinces with their own date (below). Businesses that already have it keep it with no end date, until you set a date for everyone (with a month’s notice).')
        : bi(`Las altas nuevas vuelven a la prueba de 30 días, salvo en las provincias que tengan su fecha (abajo). Los negocios que ya tienen el gratis lo conservan hasta el ${crDiaLargo(TODOS)}.`,
          `New sign-ups go back to the 30-day trial, except in provinces with their own date (below). Businesses that already have it keep it until ${crDiaLargo(TODOS)}.`)),
      { submit: bi('Quitar', 'Stop') })) return;
      try {
        await rpc('admin_set_launch_free_all', { p_until: null });
        toast(bi('Quitado para las altas nuevas.', 'Stopped for new sign-ups.'));
        route();
      } catch (e) { toast(crError(e), true); }
    });
  }

  /** Activar (o volver a encender) una ciudad: datos y luego confirmar. */
  const activa = async (pre, zona) => {
    const r = await modal({
      title: bi('Activar ciudad', 'Activate city'),
      intro: esc(bi('Una ciudad de Klendar: sale en las listas y, al activarla, se avisa a quien espera a menos de 40 km de este centro.', 'A Klendar city: it shows in lists and, when activated, everyone waiting within 40 km of this centre is notified.')),
      fields: [
        { name: 'id', label: bi('Identificador', 'Id'), value: pre.id, required: true, help: bi('minúsculas, sin espacios ni tildes', 'lowercase, no spaces or accents') },
        { name: 'name', label: bi('Nombre', 'Name'), value: pre.name, required: true },
        { name: 'lat', label: bi('Latitud del centro', 'Centre latitude'), type: 'number', step: 'any', value: pre.lat, required: true },
        { name: 'lng', label: bi('Longitud del centro', 'Centre longitude'), type: 'number', step: 'any', value: pre.lng, required: true },
        // Para los festivos (festivos.js): sin comunidad, sus negocios solo
        // reciben los nacionales.
        { name: 'region', label: bi('Comunidad autónoma', 'Region'), type: 'select', value: pre.region || crRegionCerca(C, pre.lat, pre.lng),
          options: FEST_CCAA.map(([c, n]) => [c, `${n} (${c})`]), help: bi('para los festivos', 'for public holidays') },
        { name: 'cp', label: bi('Código postal del municipio (primeras cifras)', 'Municipality postcode (first digits)'), value: pre.postal_prefix || '',
          placeholder: '440', help: bi('opcional: 440 para Teruel capital', 'optional: 440 for Teruel city') },
      ],
      submit: bi('Seguir', 'Continue'),
    });
    if (!r) return;
    const enZona = zona ? Number(zona.people) || 0 : 0;
    if (!await confirmDlg(bi(`¿Activar «${r.name}» y avisar?`, `Activate “${r.name}” and notify?`), esc(bi(
      `Se enciende la ciudad y se avisa una sola vez (notificación a quien tiene cuenta y correo a todos) a quien espera a menos de 40 km${zona ? `: solo en «${zona.zone}» son ${fmtNum(enZona)}` : ''}. Los avisos salen ya y no se pueden retirar.`,
      `The city goes live and everyone waiting within 40 km gets one notice (a notification if they have an account, and an email)${zona ? `: “${zona.zone}” alone has ${fmtNum(enZona)}` : ''}. Notices go out now and can't be taken back.`)),
    { submit: bi('Activar y avisar', 'Activate and notify') })) return;
    try {
      const x = await rpc('admin_activate_city', { p_id: crIdEscrito(r.id), p_name: r.name, p_lat: Number(String(r.lat).replace(',', '.')), p_lng: Number(String(r.lng).replace(',', '.')) });
      toast(bi(`Ciudad activada. Avisadas: ${fmtNum(x?.notified || 0)}.`, `City activated. Notified: ${fmtNum(x?.notified || 0)}.`));
      // Comunidad y código postal, y si le faltan los festivos locales.
      const f = await rpc('admin_set_city_holiday_info', { p_id: x?.id || crIdEscrito(r.id), p_region: r.region, p_postal_prefix: r.cp || null }).catch(() => null);
      const faltan = f?.holidays?.missing_years || [];
      if (!f?.ok) toast(bi('No se ha podido guardar la comunidad: ponla en Festivos.', "Couldn't save the region: set it in Public holidays."), true);
      else if (faltan.length) {
        const b = f.holidays.bulletin || {};
        if (await confirmDlg(bi(`A «${r.name}» le faltan los festivos locales`, `“${r.name}” has no local holidays`), `${esc(bi(
          `No tiene sus dos fiestas locales de ${faltan.join(' y ')}: hasta que estén, a sus negocios solo se les pregunta por los nacionales y los de su comunidad. Salen en el`,
          `It doesn't have its two local holidays for ${faltan.join(' and ')}: until they're added, its businesses are only asked about national and regional ones. They're published in the`))} ${b.url ? `<a class="link" target="_blank" rel="noopener" href="${esc(b.url)}">${esc(b.name || '')} ↗</a>` : esc(b.name || '')}.`,
        { submit: bi('Añadirlos ahora', 'Add them now') })) {
          go(`/festivos/${faltan[0]}`);
          return;
        }
      }
      route();
    } catch (e) { toast(crError(e), true); }
  };
  $$('[data-activa]', v).forEach((b) => {
    b.onclick = () => esperando(b, async () => {
      const z = Z[Number(b.dataset.activa)];
      const nc = z.nearest_city;
      // Si la más cercana es una ciudad apagada a menos de 30 km, es esa.
      const pre = nc && !nc.active && Number(nc.km) <= 30
        ? (() => { const c = C.find((x) => x.id === nc.id) || {}; return { id: nc.id, name: nc.name, lat: c.lat ?? z.lat, lng: c.lng ?? z.lng, region: c.region, postal_prefix: c.postal_prefix }; })()
        : { id: crIdCiudad(z.zone), name: z.zone, lat: z.lat, lng: z.lng };
      await activa(pre, z);
    });
  });
  $$('[data-avisa]', v).forEach((b) => {
    b.onclick = () => esperando(b, async () => {
      const z = Z[Number(b.dataset.avisa)];
      if (!await confirmDlg(bi(`¿Avisar ahora a «${z.zone}»?`, `Notify “${z.zone}” now?`), esc(bi(
        `Se avisa una sola vez a las ${fmtNum(z.people)} personas que esperan en esta zona («Klendar ya está en ${z.zone}»: notificación a quien tiene cuenta y correo a todos). Úsalo cuando ya haya negocios publicando aquí. No se puede deshacer.`,
        `The ${fmtNum(z.people)} people waiting in this area get one notice (“Klendar is now in ${z.zone}”: a notification if they have an account, and an email). Use it when businesses are already posting here. It can't be undone.`)),
      { submit: bi('Avisar ahora', 'Notify now') })) return;
      try {
        const x = await rpc('admin_notify_city_waitlist', { p_zone_key: z.zone_key });
        toast(bi(`Avisadas: ${fmtNum(x?.notified || 0)}.`, `Notified: ${fmtNum(x?.notified || 0)}.`));
        route();
      } catch (e) { toast(crError(e), true); }
    });
  });
  $$('[data-enciende]', v).forEach((b) => {
    b.onclick = () => esperando(b, async () => {
      const c = C[Number(b.dataset.enciende)];
      await activa({ id: c.id, name: c.name, lat: c.lat, lng: c.lng, region: c.region, postal_prefix: c.postal_prefix }, null);
    });
  });
  /** Encender o cambiar la fecha del gratis de una provincia: elegir el último día gratis. */
  const gratisFecha = async (p) => {
    const cambia = !!p.launch_free_until;
    const manana = KZ.hoy('Europe/Madrid', 1);
    const actual = p.launch_free_until && p.launch_free_until >= manana ? p.launch_free_until : '';
    const n = fmtNum(p.free_launch || 0);
    const r = await modal({
      title: cambia ? bi(`Cambiar la fecha en ${p.name}`, `Change the date in ${p.name}`) : bi(`Gratis de lanzamiento en ${p.name}`, `Free launch in ${p.name}`),
      intro: esc(cambia
        ? bi(`Se cambia para los ${n} negocios de la provincia de ${p.name} que tienen su gratis y para las altas nuevas. Los que están en la prueba aquí y la acaban antes de la fecha pasan también a gratis. Alargar se puede siempre; adelantarla, solo con un mes de aviso (como pronto dentro de 30 días). ${crGratisReglaAlta()}`,
          `It changes for the ${n} businesses in the province of ${p.name} that have its free period and for new sign-ups. Those on trial here whose trial ends before the date also become free. Extending is always possible; bringing it forward only with a month’s notice (30 days away at the earliest). ${crGratisReglaAlta(true)}`)
        : bi(`Los negocios que se den de alta en la provincia de ${p.name} (por el código postal de su dirección o, si no lo tiene, por su punto en el mapa) entran gratis hasta ese día, en vez de la prueba de 30 días. Los que ya están en la prueba aquí (${fmtNum(p.trials || 0)}) y la acaban antes pasan también a gratis. Al pasar la fecha, las altas nuevas entran solas en la prueba de 30 días. ${crGratisReglaAlta()}`,
          `Businesses signing up in the province of ${p.name} (by the postcode in their address or, without one, by their point on the map) are free until that day instead of getting the 30-day trial. Those already on trial here (${fmtNum(p.trials || 0)}) whose trial ends earlier also become free. After the date, new sign-ups get the 30-day trial on their own. ${crGratisReglaAlta(true)}`)),
      warn: esc(bi('Un mes antes del fin, cada negocio recibe una notificación y un correo, y otra vez 7 días y 1 día antes. Después, para seguir, el plan tiene que estar al día.',
        'A month before the end, each business gets a notification and an email, and again 7 days and 1 day before. After that, the plan has to be paid to keep going.')),
      fields: [{ name: 'until', label: bi('Gratis hasta el (incluido)', 'Free until (inclusive)'), type: 'date', value: actual, min: manana, required: true }],
      submit: cambia ? bi('Cambiar la fecha', 'Change the date') : bi('Encender', 'Switch on'),
    });
    if (!r) return;
    try {
      const x = await rpc('admin_set_province_launch_free', { p_province: p.code, p_until: r.until });
      toast(bi(`Hecho: ${p.name}, gratis hasta el ${crDiaLargo(r.until)}. Cambiados ahora: ${fmtNum(x?.businesses || 0)}.`,
        `Done: ${p.name}, free until ${crDiaLargo(r.until)}. Changed now: ${fmtNum(x?.businesses || 0)}.`));
      route();
    } catch (e) { toast(crError(e), true); }
  };
  $$('[data-gratis]', v).forEach((b) => {
    b.onclick = () => esperando(b, () => gratisFecha(P[Number(b.dataset.gratis)]));
  });
  $$('[data-gratis-fecha]', v).forEach((b) => {
    b.onclick = () => esperando(b, () => gratisFecha(P[Number(b.dataset.gratisFecha)]));
  });
  // Cualquier otra provincia, desde el selector.
  const otra = $('#crProvOtra', v);
  const otraBtn = $('#crProvOtraBtn', v);
  otra.onchange = () => { otraBtn.disabled = !otra.value; };
  otraBtn.onclick = () => esperando(otraBtn, async () => {
    const x = OTRAS.find((o) => o.code === otra.value);
    if (x) await gratisFecha({ code: x.code, name: x.name, launch_free_until: null, free_launch: 0, trials: 0 });
  });
  $$('[data-gratis-quita]', v).forEach((b) => {
    b.onclick = () => esperando(b, async () => {
      const p = P[Number(b.dataset.gratisQuita)];
      const hasta = crDiaLargo(p.launch_free_until);
      if (!await confirmDlg(bi(`¿Quitar el gratis en «${p.name}»?`, `Stop free sign-ups in “${p.name}”?`), esc(
        bi(`Las altas nuevas en la provincia de ${p.name} vuelven a la prueba de 30 días. Los negocios que ya tienen el gratis lo conservan hasta el ${hasta}.`,
          `New sign-ups in the province of ${p.name} go back to the 30-day trial. Businesses that already have it keep it until ${hasta}.`)),
      { submit: bi('Quitar', 'Stop') })) return;
      try {
        await rpc('admin_set_province_launch_free', { p_province: p.code, p_until: null });
        toast(bi('Quitado para las altas nuevas.', 'Stopped for new sign-ups.'));
        route();
      } catch (e) { toast(crError(e), true); }
    });
  });
  $$('[data-apaga]', v).forEach((b) => {
    b.onclick = () => esperando(b, async () => {
      const c = C[Number(b.dataset.apaga)];
      // P12 · A-169: cuántos negocios tiene (sin la migración, sin cifras).
      const imp = await rpc('admin_city_impact', { p_id: c.id }).catch((e) => { if (e?.obsoleta) throw e; return null; });
      const cifras = imp ? bi(
        ` Tiene ${fmtNum(imp.businesses || 0)} ${imp.businesses === 1 ? 'negocio' : 'negocios'} (${fmtNum(imp.businesses_visible || 0)} a la vista): siguen publicados y se ven por cercanía, y quien la tenía elegida en la app la conserva.`,
        ` It has ${fmtNum(imp.businesses || 0)} ${imp.businesses === 1 ? 'business' : 'businesses'} (${fmtNum(imp.businesses_visible || 0)} visible): they stay up and show by distance, and anyone who had it chosen in the app keeps it.`) : '';
      if (!await confirmDlg(bi(`¿Apagar «${c.name}»?`, `Switch off “${c.name}”?`), esc(bi('Deja de salir en las listas de ciudades. No se borra nada y se puede volver a encender (al encenderla se avisa a quien espere).', "It stops showing in city lists. Nothing is deleted and it can be switched back on (switching it on notifies anyone waiting).") + cifras), { submit: bi('Apagar', 'Switch off'), danger: true })) return;
      try { await rpc('admin_deactivate_city', { p_id: c.id }); toast(bi('Apagada', 'Switched off')); route(); } catch (e) { toast(crError(e), true); }
    });
  });
};
