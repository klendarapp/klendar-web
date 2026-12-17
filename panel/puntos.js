/* Panel del negocio: Fidelizar › Puntos (§4zzz-puntos de la app;
 * migraciones 20261299600000…20261299600030). Como `PointsAdminScreen`:
 *
 * - /panel/puntos: cómo se ganan (UNA forma: por euro gastado, por visita o
 *   por reserva a la que va), cuántos, caducidad, tope del día (lo que pasa
 *   va a «Pendientes de aprobar»), los premios y las cifras, sin nombres.
 *   Cambiar la forma o apagarlo deja 3 meses para usar lo que ya tienen y se
 *   les avisa. Lo ve todo el equipo; cambiarlo y aprobar, propietario y
 *   encargado (la base también lo exige).
 * - En la puerta (`puntosPuerta`, panel.js): lo que suma el canje y lo que
 *   tiene; en un premio, lo que costó. Con puntos por gasto, la frase del
 *   importe del ticket (`puntosTicketFrase`).
 * - «Dar en el momento» › Puntos (panel/momento.js), con «Deshacer».
 * - «Últimos movimientos» (PEQ2 · A-118; `business_points_recent`,
 *   migración 20261299802050 de la app): lo dado y lo quitado a mano, con
 *   «Deshacer» de 10 minutos (`undo_points_lot`: quien los dio o quien
 *   gestiona, una vez) y «Quitar puntos…» con motivo (`remove_points`:
 *   propietario o encargado; a la persona le llega el motivo). El personal,
 *   lo de 48 h sin motivo ni quién. Sin la migración, no sale.
 *
 * Detrás de `app_config.loyalty_points` (`business_points` dice `on`). Sin
 * las migraciones (la web va contra prod antes de que Iván las suba), no sale
 * nada: ni la tarjeta en Fidelizar ni la pantalla.
 *
 * Va después de panel.js y usa lo suyo. Los nombres de aquí empiezan por
 * `puntos`.
 */
'use strict';

const PUNTOS_ERR = () => ({
  points_range: bi('Elige cuántos puntos da (por euro, de 1 a 10; por visita o reserva, de 1 a 100).', 'Choose how many points it gives (per euro, 1 to 10; per visit or booking, 1 to 100).'),
  cap_range: bi('El tope del día va de 10 a 100.000 puntos por persona, o sin tope.', 'The daily cap is 10 to 100,000 points per person, or no cap.'),
  expiry_range: bi('Elige cuándo caducan.', 'Choose when they expire.'),
  bad_mode: bi('Elige cómo se ganan los puntos.', 'Choose how points are earned.'),
  name_length: bi('El nombre del premio, de 3 a 60 caracteres.', 'The reward name must be 3 to 60 characters.'),
  description_length: bi('La descripción, como mucho 140 caracteres.', 'The description can be at most 140 characters.'),
  cost_range: bi('El coste va de 1 a 100.000 puntos.', 'The cost must be 1 to 100,000 points.'),
  too_many_prizes: bi('Como mucho 30 premios.', 'At most 30 rewards.'),
  offensive: bi('Ese texto no se puede usar. Cámbialo, por favor.', "That text can't be used. Please change it."),
  flagged: bi('El premio no puede ser tabaco ni apuestas.', "The reward can't be tobacco or gambling."),
  entity: bi('Las entidades no tienen programa de puntos.', "Organisations don't have a points programme."),
  not_authorized: bi('Solo el propietario o un encargado pueden cambiarlo.', 'Only the owner or a manager can change it.'),
  points_off: bi('El programa de puntos no está disponible.', 'The points programme is not available.'),
  // «Deshacer» y «Quitar puntos» (PEQ2 · A-118).
  undo_too_late: bi('Ya no se puede deshacer: han pasado más de 10 minutos.', "It can't be undone any more: more than 10 minutes have passed."),
  already_undone: bi('Ya estaban deshechos.', 'They were already undone.'),
  not_found: bi('Solo pueden deshacerlo quien dio los puntos o un encargado, y solo los de «Dar en el momento» o del QR del local.', 'Only whoever gave the points or a manager can undo them, and only those from “Give on the spot” or the venue QR.'),
  not_undoable: bi('Solo pueden deshacerlo quien dio los puntos o un encargado, y solo los de «Dar en el momento» o del QR del local.', 'Only whoever gave the points or a manager can undo them, and only those from “Give on the spot” or the venue QR.'),
  rate_limited: bi('Demasiados intentos seguidos. Espera un momento.', 'Too many attempts in a row. Wait a moment.'),
  reason_required: bi('Escribe el motivo, de 3 a 200 caracteres.', 'Write the reason, 3 to 200 characters.'),
  bad_amount: bi('Elige cuántos puntos quitar (como mucho, los que tiene).', 'Choose how many points to take away (at most, the ones they have).'),
  no_points: bi('Ya no tiene puntos aquí.', 'They no longer have points here.'),
  unknown_person: bi('Ya no tiene puntos aquí.', 'They no longer have points here.'),
});
const puntosErr = (c) => PUNTOS_ERR()[c] || friendly(c);
async function puntosRpc(fn, args) {
  const r = await rpc(fn, args);
  if (r && r.ok === false) throw Object.assign(new Error(puntosErr(r.error)), { clave: r.error });
  return r;
}
const puntosN = (n) => (Number(n) === 1 ? bi('1 punto', '1 point') : bi(`${fmtNum(n)} puntos`, `${fmtNum(n)} points`));

/** ¿Hay programa de puntos para este negocio? (interruptor y migraciones). */
async function puntosEnPanel() {
  try {
    const d = await rpc('business_points', { p_business: BIZ.id });
    return !!(d && d.ok !== false && d.on && !d.entity);
  } catch { return false; }
}

/** La tarjeta de Fidelizar (panel/fidelizar.js). '' sin programa. */
async function puntosTarjeta(configurar) {
  let d = null;
  try { d = await rpc('business_points', { p_business: BIZ.id }); } catch { return ''; }
  if (!d || d.ok === false || !d.on || d.entity) return '';
  const p = d.program || {};
  const como = puntosComoNegocio(p);
  return fielTarjeta({
    icono: 'star',
    titulo: bi('Puntos', 'Points'),
    frase: bi('Para premiar lo que gastan o lo que vienen: suman puntos y los cambian por los premios que tú decides.', 'To reward spending or visits: people collect points and swap them for rewards you choose.'),
    estado: p.enabled ? como : bi('Apagado', 'Off'),
    on: !!p.enabled,
    detalle: (d.stats?.pending || 0) > 0 ? bi(`${fmtNum(d.stats.pending)} pendientes de aprobar`, `${fmtNum(d.stats.pending)} waiting for approval`) : '',
    boton: configurar,
    href: '/panel/puntos',
  });
}

const puntosComoNegocio = (p) => (p.earn_mode === 'euro' ? bi(`${puntosN(p.earn_points)} por euro gastado`, `${puntosN(p.earn_points)} per euro spent`)
  : p.earn_mode === 'visit' ? bi(`${puntosN(p.earn_points)} por visita`, `${puntosN(p.earn_points)} per visit`)
    : p.earn_mode === 'attended' ? bi(`${puntosN(p.earn_points)} por reserva a la que va`, `${puntosN(p.earn_points)} per booking attended`) : '');

PAGES.puntos = async (v) => {
  let d = null;
  try { d = await puntosRpc('business_points', { p_business: BIZ.id }); } catch (e) { if (!/PGRST202|Could not find/i.test(String(e?.clave || e?.message))) throw e; }
  if (!d || !d.on || d.entity) {
    v.innerHTML = `<p style="margin:0 0 6px"><a class="link" href="/panel/fidelizar">${esc(bi('‹ Fidelizar', '‹ Loyalty'))}</a></p>
      <div class="card"><p style="margin:0">${esc(d?.entity ? PUNTOS_ERR().entity : PUNTOS_ERR().points_off)}</p></div>`;
    return;
  }
  const edita = d.can_edit === true;
  const ro = edita ? '' : 'disabled';
  const p = d.program || {};
  const s = d.stats || {};
  // Un programa nuevo empieza como en la app (`points_admin_screen`):
  // encendido, por euro gastado y 1 punto (revisión general 3, W-22). Sin
  // guardar, no se da ningún punto.
  const nuevo = !p.earn_mode;
  const modo = p.earn_mode || 'euro';
  const tope = p.daily_cap === undefined ? 500 : p.daily_cap;
  const [pend, premios] = [await (edita ? rpc('business_points_pending', { p_business: BIZ.id }).catch(() => null) : null), d.prizes || []];
  const movs = await puntosMovimientos();
  const pendientes = (pend?.items || []);
  const radio = (k, texto, ayuda) => `<label class="opcion"><input type="radio" name="modo" value="${k}" ${modo === k ? 'checked' : ''} ${ro}><span>${esc(texto)}<br><small class="muted">${esc(ayuda)}</small></span></label>`;
  v.innerHTML = qvPagina({
    volver: `<p style="margin:0 0 6px"><a class="link" href="/panel/fidelizar">${esc(bi('‹ Fidelizar', '‹ Loyalty'))}</a></p>`,
    titulo: bi('Puntos', 'Points'),
    frase: bi('Para premiar lo que gastan o lo que vienen: suman puntos y los cambian por los premios que tú decides. Convive con los sellos, los bonos y los cupones.', 'To reward spending or visits: people collect points and swap them for rewards you choose. It works alongside stamps, passes and coupons.'),
    estado: p.enabled ? 'live' : 'paused',
    cifras: [[s.given_month || 0, bi('Dados este mes', 'Given this month')], [s.prizes_given || 0, bi('Premios canjeados', 'Rewards redeemed')], [s.people || 0, bi('Personas con puntos', 'People with points')]],
    cifrasSinNada: true,
    periodo: bi('Sin nombres: solo cifras.', 'No names: just figures.'),
    cuerpo: `${edita ? '' : fielLectura()}
    <form id="pf" class="form" novalidate>
      <label class="f full" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="on" ${p.enabled || nuevo ? 'checked' : ''} ${ro}><span><b>${esc(bi('Dar puntos', 'Give points'))}</b></span></label>
      <fieldset class="f full filtro-sellos"><legend>${esc(bi('Cómo se ganan (elige una)', 'How they are earned (choose one)'))}</legend>
        ${radio('euro', bi('Por euro gastado', 'Per euro spent'), bi('Al validar, el precio de la oferta por las plazas; si apuntas el importe del ticket, manda el ticket. Euros enteros, hacia abajo.', "When you validate, the offer price times the places; if you enter the receipt total, the receipt counts. Whole euros, rounded down."))}
        ${radio('visit', bi('Por visita', 'Per visit'), bi('Cada canje validado o el QR del local; como mucho una visita al día.', 'Each validated redemption or the venue QR; at most one visit a day.'))}
        ${radio('attended', bi('Por reserva a la que va', 'Per booking attended'), bi('Solo las reservas de eventos a las que va (no si marcas «No vino»).', "Only event bookings they attend (not if you mark “Didn't come”)."))}
      </fieldset>
      <label class="f"><span>${esc(bi('Cuántos puntos', 'How many points'))}</span><input name="n" type="number" inputmode="numeric" min="1" max="100" value="${esc(p.earn_points || (modo === 'euro' ? 1 : 10))}" ${ro}></label>
      <label class="f"><span>${esc(bi('Caducan', 'They expire'))}</span><select name="cad" ${ro}>
        ${[['', bi('Nunca', 'Never')], ['3', bi('A los 3 meses', 'After 3 months')], ['6', bi('A los 6 meses', 'After 6 months')], ['12', bi('Al año', 'After a year')], ['24', bi('A los 2 años', 'After 2 years')]]
    .map(([k, l]) => `<option value="${k}" ${String(p.expiry_months || '') === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      <label class="f full" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="contope" ${tope != null ? 'checked' : ''} ${ro}><span>${esc(bi('Tope por persona y día (lo que pase, lo apruebas tú)', 'Cap per person per day (anything above it, you approve)'))}</span></label>
      <label class="f" id="topeRow"><span>${esc(bi('Puntos al día', 'Points a day'))}</span><input name="tope" type="number" inputmode="numeric" min="10" max="100000" value="${esc(tope ?? 500)}" ${ro}></label>
      <p class="hint full">${esc(bi('Si lo apagas o cambias cómo se ganan, quien ya tenga puntos tiene 3 meses para usarlos y le avisamos. Tu equipo no suma puntos.', 'If you turn it off or change how points are earned, people who already have points get 3 months to use them and we let them know. Your team does not collect points.'))}</p>
      ${edita ? `<div class="full"><button class="btn primary" type="submit">${esc(bi('Guardar', 'Save'))}</button></div>` : ''}
      <p class="err full" id="pErr" role="alert"></p>
    </form>
    ${pendientes.length ? `<div class="card" style="max-width:820px"><h2>${esc(bi('Pendientes de aprobar', 'Waiting for approval'))}</h2>
      <p class="muted">${esc(bi('Pasan del tope del día. Si no haces nada, no se suman.', "They're above the daily cap. If you do nothing, they're not added."))}</p>
      <ul class="puntos-pend">${pendientes.map((x) => `<li><span><b>${esc(puntosN(x.points))}</b> · ${esc([x.user_name || I18N.t('Usuario de Klendar'), x.what].filter(Boolean).join(' · '))}</span>
        <span class="actions"><button class="btn sm" type="button" data-aprobar="${esc(x.id)}">${esc(bi('Aprobar', 'Approve'))}</button>
        <button class="btn sm ghost" type="button" data-rechazar="${esc(x.id)}">${esc(bi('Rechazar', 'Reject'))}</button></span></li>`).join('')}</ul></div>` : ''}
    ${movs?.items?.length ? `<div class="card" style="max-width:820px" id="puntosMovs"><h2>${esc(bi('Últimos movimientos', 'Latest activity'))}</h2>
      <p class="muted">${esc(movs.can_remove
    ? bi('Los puntos que se han dado y quitado. «Deshacer» dura 10 minutos y solo una vez: lo puede usar quien los dio o un encargado.', 'Points given and taken away. “Undo” lasts 10 minutes and works once: whoever gave them or a manager can use it.')
    : bi('Lo de las últimas 48 horas. «Deshacer» dura 10 minutos, solo una vez y solo para los puntos que diste tú.', 'The last 48 hours. “Undo” lasts 10 minutes, works once and only for points you gave.'))}</p>
      <ul class="puntos-pend" id="puntosMovsLista">${movs.items.map((x) => puntosFila(x, movs.can_remove)).join('')}</ul>
      ${movs.items.length >= PUNTOS_PAGINA ? `<p class="actions"><button class="btn sm ghost" type="button" id="puntosMas">${esc(bi('Ver más', 'See more'))}</button></p>` : ''}
    </div>` : ''}
    <div class="card" style="max-width:820px"><h2>${esc(bi('Premios', 'Rewards'))}</h2>
      ${premios.length ? `<ul class="puntos-premios">${premios.map((z) => `<li><span><b>${esc(z.name)}</b> · ${esc(puntosN(z.cost))}${z.is_active ? '' : ` · ${esc(bi('Pausado', 'Paused'))}`}
        ${z.description ? `<br><small class="muted">${esc(z.description)}</small>` : ''}</span>
        ${edita ? `<span class="actions"><button class="btn sm ghost" type="button" data-premio="${esc(z.id)}">${esc(bi('Editar', 'Edit'))}</button>
          <button class="btn sm ghost" type="button" data-quitar="${esc(z.id)}">${esc(bi('Quitar', 'Remove'))}</button></span>` : ''}</li>`).join('')}</ul>`
    : `<p class="muted">${esc(bi('Todavía no hay premios. Añade al menos uno para que puedan canjear.', 'No rewards yet. Add at least one so people can redeem.'))}</p>`}
      ${edita ? `<p class="actions"><button class="btn" type="button" data-premio="">${ms('add_box')}${esc(bi('Añadir premio', 'Add reward'))}</button></p>` : ''}
      <p class="hint">${esc(bi('Al canjear, la persona recibe un código que validas en la puerta. Si sube el coste, los códigos ya dados se respetan; si no lo usa, recupera los puntos.', 'When someone redeems, they get a code you validate at the door. If you raise the cost, codes already given still count; if they don’t use it, they get the points back.'))}</p>
    </div>`,
  });
  const f = $('#pf', v);
  const topeVis = () => { $('#topeRow', v).hidden = !f.elements.contope.checked; };
  f.elements.contope.addEventListener('change', topeVis);
  topeVis();
  if (movs?.items?.length) puntosMovsActiva(v, movs);
  if (!edita) return;
  f.onsubmit = async (e) => {
    e.preventDefault();
    const err = $('#pErr', v);
    err.textContent = '';
    const on = f.elements.on.checked;
    const nuevo = f.elements.modo.value;
    const n = Number(f.elements.n.value);
    const max = nuevo === 'euro' ? 10 : 100;
    if (!Number.isInteger(n) || n < 1 || n > max) { err.textContent = puntosErr('points_range'); return; }
    const conTope = f.elements.contope.checked;
    const t = Number(f.elements.tope.value);
    if (conTope && (!Number.isInteger(t) || t < 10 || t > 100000)) { err.textContent = puntosErr('cap_range'); return; }
    // Apagar o cambiar la forma: 3 meses y aviso; se pregunta antes.
    if (p.enabled && (!on || (p.earn_mode && nuevo !== p.earn_mode))) {
      const ok = await confirmDlg(!on ? bi('¿Apagar los puntos?', 'Turn points off?') : bi('¿Cambiar cómo se ganan?', 'Change how points are earned?'),
        esc(bi('Quien ya tiene puntos tendrá 3 meses para usarlos y le avisaremos.', 'People who already have points will get 3 months to use them and we’ll let them know.')),
        { submit: bi('Sí, guardar', 'Yes, save') });
      if (!ok) return;
    }
    try {
      const r = await puntosRpc('save_points_program', {
        p_business: BIZ.id, p_enabled: on, p_mode: nuevo, p_points: n,
        p_expiry_months: f.elements.cad.value ? Number(f.elements.cad.value) : null,
        p_daily_cap: conTope ? t : 0,
      });
      toast(r?.notified ? bi(`Guardado. Avisamos a ${fmtNum(r.notified)} personas.`, `Saved. We let ${fmtNum(r.notified)} people know.`) : bi('Guardado', 'Saved'));
      PAGES.puntos(v);
    } catch (x) { err.textContent = x.message; }
  };
  const decide = async (id, si) => {
    try {
      await puntosRpc('decide_points_pending', { p_lot: id, p_approve: si });
      toast(si ? bi('Aprobados', 'Approved') : bi('Rechazados', 'Rejected'));
      PAGES.puntos(v);
    } catch (x) { toast(x.message, true); }
  };
  $$('[data-aprobar]', v).forEach((b) => { b.onclick = () => decide(b.dataset.aprobar, true); });
  $$('[data-rechazar]', v).forEach((b) => { b.onclick = () => decide(b.dataset.rechazar, false); });
  $$('[data-premio]', v).forEach((b) => { b.onclick = () => puntosPremio(v, premios.find((z) => z.id === b.dataset.premio) || null); });
  $$('[data-quitar]', v).forEach((b) => {
    b.onclick = async () => {
      const z = premios.find((x) => x.id === b.dataset.quitar);
      if (!z || !(await confirmDlg(bi(`¿Quitar «${z.name}»?`, `Remove “${z.name}”?`),
        esc(bi('Los códigos que ya se dieron siguen valiendo.', 'Codes already given still work.')), { submit: bi('Quitar', 'Remove'), danger: true }))) return;
      try {
        await puntosRpc('delete_points_prize', { p_prize: z.id });
        toast(bi('Premio quitado', 'Reward removed'));
        PAGES.puntos(v);
      } catch (x) { toast(x.message, true); }
    };
  });
  // Se repinta sola (sin `route()`): «Guardar», una vez cada vez.
  sinDobleEnvio(v);
};

// ── «Últimos movimientos» (PEQ2 · A-118) ──────────────────────────────────
const PUNTOS_PAGINA = 30;
/** Una página de `business_points_recent`; null sin la migración (prod),
 * con el programa apagado o si no contesta: no sale la tarjeta. */
async function puntosMovimientos(antes) {
  try {
    const r = await rpc('business_points_recent', { p_business: BIZ.id, p_limit: PUNTOS_PAGINA, p_before: antes || null });
    return r && r.ok !== false && Array.isArray(r.items) ? r : null;
  } catch { return null; }
}
const puntosOrigen = (s) => (s === 'spot_visit' || s === 'spot_euro' ? bi('Dar en el momento', 'Give on the spot')
  : s === 'visit_qr' ? bi('QR del local', 'Venue QR')
    : s === 'euro' ? bi('Por gasto', 'For spending')
      : s === 'visit' ? bi('Por visita', 'For a visit')
        : s === 'attended' ? bi('Por reserva', 'For a booking')
          : s === 'preorder' ? bi('Encargo', 'Pre-order') : bi('Puntos', 'Points'));
/** ¿Aún se puede deshacer? (lo dice la base con `undo_until`: quien los dio o
 * quien gestiona, 10 minutos y una vez). */
const puntosDeshacible = (x) => !x.undone && !!x.undo_until && new Date(x.undo_until) > new Date();
function puntosFila(x, gestiona) {
  const quitado = x.kind === 'removed';
  const nombre = x.person || I18N.t('Usuario de Klendar');
  const cuando = new Date(x.at).toLocaleString(LOC(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ });
  const quien = !x.by ? '' : quitado ? bi(`Los quitó ${x.by}`, `Taken away by ${x.by}`) : bi(`Los dio ${x.by}`, `Given by ${x.by}`);
  const estado = x.undone ? (x.undone_by ? bi(`Deshechos por ${x.undone_by}`, `Undone by ${x.undone_by}`) : bi('Deshechos', 'Undone'))
    : x.pending ? bi('Pendientes de aprobar', 'Waiting for approval') : x.expired ? bi('Caducados', 'Expired') : '';
  const quitar = gestiona && !quitado && x.user_key && Number(x.balance) > 0;
  return `<li data-mov="${esc(x.id)}"><span><b${x.undone ? ' style="text-decoration:line-through"' : ''}>${esc(nombre)} · ${quitado ? '−' : '+'}${esc(puntosN(x.points))}</b>
    <br><small class="muted">${esc([quitado ? bi('Quitados a mano', 'Taken away by hand') : puntosOrigen(x.source), cuando, quien, estado].filter(Boolean).join(' · '))}</small>
    ${quitado && x.note ? `<br><small class="muted">${esc(bi(`Motivo: ${x.note}`, `Reason: ${x.note}`))}</small>` : ''}</span>
    <span class="actions">${puntosDeshacible(x) ? `<button class="btn sm ghost" type="button" data-deshacer="${esc(x.id)}" aria-label="${esc(bi(`Deshacer los puntos de ${nombre}`, `Undo ${nombre}’s points`))}">${esc(bi('Deshacer', 'Undo'))}</button>` : ''}
    ${quitar ? `<button class="btn sm ghost" type="button" data-quitarp="${esc(x.id)}" aria-label="${esc(bi(`Quitar puntos a ${nombre}`, `Take away points from ${nombre}`))}">${esc(bi('Quitar puntos…', 'Take away points…'))}</button>` : ''}</span></li>`;
}
/** Los botones de la tarjeta (y los de «Ver más»). Tras deshacer o quitar,
 * la pantalla entera otra vez (saldo, cifras y lista). */
function puntosMovsActiva(v, movs) {
  const todos = [...movs.items];
  const lista = $('#puntosMovsLista', v);
  const pinta = () => {
    lista.innerHTML = todos.map((x) => puntosFila(x, movs.can_remove)).join('');
    I18N.translate(lista);
    $$('[data-deshacer]', lista).forEach((b) => { b.onclick = () => puntosDeshacer(v, b.dataset.deshacer); });
    $$('[data-quitarp]', lista).forEach((b) => { b.onclick = () => puntosQuitar(v, todos.find((x) => x.id === b.dataset.quitarp)); });
  };
  pinta();
  // «Deshacer» se va solo a los 10 minutos (sin recargar).
  const reloj = setInterval(() => {
    if (!lista.isConnected) { clearInterval(reloj); return; }
    if ($$('[data-deshacer]', lista).some((b) => !puntosDeshacible(todos.find((x) => x.id === b.dataset.deshacer) || {}))) pinta();
  }, 20000);
  const mas = $('#puntosMas', v);
  if (mas) {
    mas.onclick = async () => {
      mas.disabled = true;
      const r = await puntosMovimientos(todos[todos.length - 1]?.at);
      mas.disabled = false;
      if (!r) { toast(friendly(''), true); return; }
      todos.push(...r.items);
      pinta();
      if (r.items.length < PUNTOS_PAGINA) mas.remove();
    };
  }
}
async function puntosDeshacer(v, id) {
  if (!(await confirmDlg(bi('¿Deshacer estos puntos?', 'Undo these points?'),
    esc(bi('Se le restan a la persona. Si ya los ha cambiado por un premio que aún no ha usado, el premio se anula y se le avisa. Solo se puede una vez y durante 10 minutos.',
      'They’re taken off the person. If they’ve already swapped them for a reward they haven’t used yet, the reward is cancelled and they’re told. It can only be done once and within 10 minutes.')),
    { submit: bi('Sí, deshacer', 'Yes, undo') }))) return;
  try {
    await puntosRpc('undo_points_lot', { p_lot: id });
    toast(bi('Puntos deshechos.', 'Points undone.'));
  } catch (x) { toast(x.clave ? x.message : friendly(x.message), true); }
  PAGES.puntos(v);
}
async function puntosQuitar(v, x) {
  if (!x?.user_key) return;
  const nombre = x.person || I18N.t('Usuario de Klendar');
  const max = Number(x.balance) || 0;
  // Sin `enviar`: el error, en un aviso, y el cuadro otra vez con lo escrito
  // (los mensajes van en el idioma de la persona, también en inglés).
  let antes = { n: '', motivo: '' };
  for (;;) {
    const r = await modal({
      title: bi(`Quitar puntos a ${nombre}`, `Take away points from ${nombre}`),
      intro: esc(bi(`Ahora tiene ${puntosN(max)} aquí.`, `They have ${puntosN(max)} here now.`)),
      fields: [
        { name: 'n', label: bi('Cuántos puntos', 'How many points'), type: 'number', min: 1, max, required: true, value: antes.n },
        { name: 'motivo', label: bi('Motivo', 'Reason'), type: 'textarea', rows: 3, maxlength: 200, required: true, value: antes.motivo,
          help: bi('De 3 a 200 caracteres. Le llega un aviso con el motivo.', '3 to 200 characters. They get a notification with the reason.') },
      ],
      submit: bi('Quitar', 'Take away'),
      cancel: bi('Cancelar', 'Cancel'),
      danger: true,
    });
    if (r === null) return;
    antes = r;
    const n = Number(r.n);
    const motivo = String(r.motivo || '').trim();
    let error = '';
    if (!Number.isInteger(n) || n < 1 || n > max) error = puntosErr('bad_amount');
    else if ([...motivo].length < 3 || [...motivo].length > 200) error = puntosErr('reason_required');
    if (!error) {
      try {
        const res = await puntosRpc('remove_points', { p_business: BIZ.id, p_user: x.user_key, p_points: n, p_reason: motivo });
        const quitados = Number(res?.taken) || n;
        toast(bi(`Le has quitado ${puntosN(quitados)}.`, `You took away ${puntosN(quitados)}.`));
        PAGES.puntos(v);
        return;
      } catch (e) {
        // Sin `clave`, un fallo de red o de la base: el texto de siempre.
        error = e.clave ? e.message : friendly(e.message);
        // Ya no tiene puntos: no tiene sentido volver a preguntar.
        if (['no_points', 'unknown_person', 'not_authorized'].includes(e.clave)) { toast(error, true); PAGES.puntos(v); return; }
      }
    }
    toast(error, true);
  }
}

/** Añadir o editar un premio (nombre, descripción corta, coste, activo). */
async function puntosPremio(v, z) {
  const r = await modal({
    title: z ? bi('Editar premio', 'Edit reward') : bi('Añadir premio', 'Add reward'),
    fields: [
      { name: 'name', label: bi('Nombre', 'Name'), value: z?.name || '', maxlength: 60, required: true, placeholder: bi('Por ejemplo: Café gratis', 'For example: Free coffee') },
      { name: 'desc', label: bi('Descripción corta (opcional)', 'Short description (optional)'), value: z?.description || '', maxlength: 140 },
      { name: 'cost', label: bi('Cuántos puntos cuesta', 'How many points it costs'), type: 'number', value: z?.cost || 100, min: 1, max: 100000, required: true },
      { name: 'active', label: bi('Se puede canjear', 'Can be redeemed'), type: 'checkbox', value: z ? z.is_active : true },
    ],
    submit: bi('Guardar', 'Save'),
    cancel: bi('Cancelar', 'Cancel'),
    enviar: async (vals) => {
      await puntosRpc('save_points_prize', {
        p_business: BIZ.id, p_prize: z?.id || null, p_name: String(vals.name || '').trim(),
        p_description: String(vals.desc || '').trim() || null, p_cost: Number(vals.cost), p_active: !!vals.active,
      });
    },
  });
  if (r !== null) { toast(bi('Premio guardado', 'Reward saved')); PAGES.puntos(v); }
}
/** Los puntos en la puerta: «+12 puntos con este canje · Tiene 40 puntos
 * aquí»; en un premio, lo que costó. '' sin programa (o sin migración). */
function puntosPuerta(r) {
  if (r.points_balance == null) return '';
  const ganados = Number(r.points_earned || 0) - Number(r.points_pending || 0);
  return [
    r.kind === 'points_prize' && r.points_cost ? bi(`Costó ${puntosN(r.points_cost)}`, `Cost ${puntosN(r.points_cost)}`) : '',
    ganados > 0 ? bi(`+${puntosN(ganados)} con este canje`, `+${puntosN(ganados)} from this redemption`) : '',
    Number(r.points_pending) > 0 ? bi(`${puntosN(r.points_pending)} pendientes de aprobar (pasan del tope del día)`, `${puntosN(r.points_pending)} waiting for approval (above the daily cap)`) : '',
    bi(`Tiene ${puntosN(r.points_balance)} aquí`, `Has ${puntosN(r.points_balance)} here`),
  ].filter(Boolean).join(' · ');
}

/** La frase del importe del ticket con puntos por gasto; '' si no. */
const puntosTicketFrase = (r) => (!r?.points_ticket ? ''
  : r.points_price ? bi('Si gastó más, apunta el importe y suma más puntos (euros enteros, hacia abajo).', 'If they spent more, enter the total and they get more points (whole euros, rounded down).')
    : bi('Apunta el importe para que sume puntos (euros enteros, hacia abajo).', 'Enter the total so they get points (whole euros, rounded down).'));
