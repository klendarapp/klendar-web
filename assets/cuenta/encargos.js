/* «Tu cuenta»: Encargos (migraciones 20261284000000 y …010 de la app). Lo
 * mismo que la app:
 *
 * - `/cuenta/encargar/<negocio>[?item=<id>]`: «Hacer un encargo». Qué,
 *   cuántos, las opciones, los alérgenos a la vista (Reg. (UE) 1169/2011,
 *   art. 14), el día (solo con hueco) y la franja, la nota con «No escribas
 *   datos de salud…», el teléfono (como al reservar, con `contact_details`) y
 *   el resumen con «Se paga al recogerlo en X» y «El encargo es con el
 *   negocio; Klendar no cobra ni responde del pedido». Hace falta sesión.
 * - `/cuenta/encargo/<id>`: el encargo con su QR, el día y la franja, y
 *   «Anular el encargo» hasta el plazo.
 * - En «Tus códigos», «Tus encargos» (`encargosHtml`), con «Quitar de la
 *   lista» en los terminados.
 * - Varios productos en un encargo (migración 20261299500000 de la app, con
 *   `multi` en `preorder_menu`): tras el día y la franja, «Añadir otra cosa»
 *   (`preorder_slot_items`: lo que se puede ese día y en esa franja), el
 *   resumen con todo y el total orientativo, y un solo `place_preorder` con
 *   `p_more`. Sin la migración, como antes.
 *
 * Va después de app.js y comparte ámbito: los nombres empiezan por
 * `encargo`.
 */
'use strict';

/** Los 14 del anexo II, con su nombre oficial (las claves de la carta). */
const ENCARGO_ALERGENOS = [
  ['gluten', 'Cereales que contienen gluten', 'Cereals containing gluten'],
  ['crustaceos', 'Crustáceos', 'Crustaceans'],
  ['huevos', 'Huevos', 'Eggs'],
  ['pescado', 'Pescado', 'Fish'],
  ['cacahuetes', 'Cacahuetes', 'Peanuts'],
  ['soja', 'Soja', 'Soybeans'],
  ['lacteos', 'Leche (incluida la lactosa)', 'Milk (including lactose)'],
  ['frutos_cascara', 'Frutos de cáscara', 'Nuts'],
  ['apio', 'Apio', 'Celery'],
  ['mostaza', 'Mostaza', 'Mustard'],
  ['sesamo', 'Granos de sésamo', 'Sesame seeds'],
  ['sulfitos', 'Dióxido de azufre y sulfitos', 'Sulphur dioxide and sulphites'],
  ['altramuces', 'Altramuces', 'Lupin'],
  ['moluscos', 'Moluscos', 'Molluscs'],
];
const encargoAlergeno = (k) => {
  const a = ENCARGO_ALERGENOS.find((x) => x[0] === k);
  return a ? (EN ? a[2] : t(a[1])) : k;
};
/** «Alérgenos: Contiene: …», «Sin alérgenos de la lista» o nada. */
function encargoAlergenosTexto(i) {
  if (i.allergens_none) return EN ? 'None of the listed allergens' : t('Sin alérgenos de la lista');
  const l = ENCARGO_ALERGENOS.filter((a) => (i.allergens || []).includes(a[0])).map((a) => encargoAlergeno(a[0]));
  if (!l.length) return '';
  return EN ? `Contains: ${l.join(', ')}` : t('Contiene: {list}').replace('{list}', l.join(', '));
}

const ENCARGO_ERR = {
  full: 'Ese día ya no queda hueco. Elige otro.',
  too_soon: 'Ese día ya no llega a tiempo. Elige otro.',
  bad_day: 'Ese día ya no llega a tiempo. Elige otro.',
  closed_day: 'Ese día el negocio cierra. Elige otro.',
  unavailable: 'Ahora no se puede encargar aquí.',
  paused: 'Ahora no se puede encargar aquí.',
  not_found: 'Ahora no se puede encargar aquí.',
  off: 'Ahora no se puede encargar aquí.',
  allergens_missing: 'Ahora no se puede encargar aquí.',
  team_member: 'Eres del equipo: no puedes encargar en tu negocio.',
  too_many: 'Ya tienes muchos encargos aquí por recoger.',
  // El «+» también vale: el texto y la regla de contacto.js (revisión general 3).
  bad_phone: 'Escribe solo números, espacios y «+» (de 9 a 15 cifras).',
  bad_options: 'Elige una opción de cada.',
  too_late: 'Ya ha pasado el plazo para anularlo. Habla con el negocio.',
  // EIPD PA-07 (migración 20261298900010 de la app): salud en la nota.
  health_in_note: 'Parece un dato de salud. Quítalo de la nota: si tienes una alergia, consulta los alérgenos o pregunta al negocio.',
  // P14 · A-151.
  too_many_lines: 'Como mucho 10 productos distintos por encargo.',
  rate_limited: 'Demasiados encargos seguidos. Espera unos minutos y vuelve a probar.',
  note_too_long: 'La nota es demasiado larga: como mucho 300 caracteres.',
  bad_quantity: 'Como mucho 20 de cada producto, sumando todas las líneas.',
};
const encargoError = (e) => (ENCARGO_ERR[e?.clave] ? t(ENCARGO_ERR[e.clave]) : (e?.message || amable('')));

const ENCARGO_ESTADO = {
  pending: ['Por aceptar', 'To accept'],
  accepted: ['Aceptado', 'Accepted'],
  ready: ['Listo para recoger', 'Ready to pick up'],
  picked_up: ['Recogido', 'Picked up'],
  no_show: ['No vino', 'Didn’t come'],
  rejected: ['Rechazado', 'Declined'],
  // Esto es «Tu cuenta»: lo anuló quien lo mira (P14 · A-151).
  cancelled: ['Lo anulaste', 'You cancelled it'],
  closed: ['Cancelado por cierre', 'Cancelled: closed'],
  expired: ['Sin confirmar', 'Not confirmed'],
};
/** El estado; con el encargo entero, «No recogido» si nadie lo recogió
 * (`missed`, P14 · A-151; la base de antes no lo manda). */
const encargoEstado = (s) => {
  if (s && typeof s === 'object') {
    if (s.missed) return EN ? 'Not picked up' : t('No recogido');
    s = s.status;
  }
  const x = ENCARGO_ESTADO[s] || ENCARGO_ESTADO.pending;
  return EN ? x[1] : t(x[0]);
};
const encargoVivo = (p) => ['pending', 'accepted', 'ready'].includes(p.status);
/** Las líneas de un encargo (varios productos en un encargo, migración
 * 20261299500000 de la app: `lines`); sin ella, una con lo de arriba. */
const encargoLineas = (p) => (Array.isArray(p.lines) && p.lines.length ? p.lines
  : [{ item_name: p.item_name, quantity: p.quantity, options: p.options || [], price_from_cents: p.price_from_cents, currency: p.currency }]);
const encargoLinea = (l) => (l.quantity > 1 ? `${l.quantity} × ${l.item_name}` : l.item_name);
/** «2 × Tarta de queso, Bandeja». */
const encargoQue = (p) => encargoLineas(p).map(encargoLinea).join(', ');
const encargoOpciones = (o) => (o || []).map((x) => `${x.group}: ${x.value}`).join(' · ');
/** El total orientativo: solo si todas las líneas llevan precio. */
const encargoTotal = (lineas) => (lineas.length && lineas.every((l) => l.price_from_cents != null)
  ? lineas.reduce((s, l) => s + l.price_from_cents * l.quantity, 0) : null);
/** Con varias líneas, cada una con sus opciones (en una, las opciones solas). */
const encargoLineasHtml = (p) => {
  const ls = encargoLineas(p);
  if (ls.length < 2) return (ls[0]?.options || []).length ? `<p>${esc(encargoOpciones(ls[0].options))}</p>` : '';
  return `<ul class="enc-lineas">${ls.map((l) => `<li><b>${esc(encargoLinea(l))}</b>${(l.options || []).length
    ? ` · ${esc(encargoOpciones(l.options))}` : ''}</li>`).join('')}</ul>`;
};
const encargoDia = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(LOC, { weekday: 'short', day: 'numeric', month: 'short' });
const encargoEuros = (c, cur) => (c == null ? '' : (c / 100).toLocaleString(LOC, { style: 'currency', currency: cur || 'EUR' }));
const encargoPrecio = (c, cur) => (c == null
  ? (EN ? 'Price: the business will tell you.' : t('Precio: te lo dice el negocio.'))
  : EN ? `Approximate price: from ${encargoEuros(c, cur)}.` : t('Precio orientativo: desde {price}.').replace('{price}', encargoEuros(c, cur)));
const encargoPaga = (n) => (EN ? `You pay when you pick it up at ${n}.` : t('Se paga al recogerlo en {business}.').replace('{business}', n));
const encargoAviso = () => (EN ? 'The pre-order is with the business; Klendar doesn’t charge or answer for the order.'
  : t('El encargo es con el negocio; Klendar no cobra ni responde del pedido.'));

/** «Tus encargos» en «Tus códigos» (vacío sin encargos). */
function encargosHtml(lista, quitar) {
  if (!Array.isArray(lista) || !lista.length) return '';
  const fila = (p) => `<a class="ocard" href="${pre}/cuenta/encargo/${esc(p.id)}">
      <span class="otxt"><b>${esc(encargoQue(p))}</b>
      <span class="muted">${esc(p.business_name)} · ${esc(encargoDia(p.pickup_day))} · ${esc(p.slot_start)}–${esc(p.slot_end)}</span>
      <span>${esc(encargoEstado(p))}</span></span>
      ${ic(encargoVivo(p) ? 'qr_code_2' : 'chevron_right')}</a>`;
  // Plegado, con cuántos hay; los que aún valen, primero (A-153, C49; como la app).
  const orden = [...lista.filter(encargoVivo), ...lista.filter((p) => !encargoVivo(p))];
  return plegadoHtml({
    id: 'plegado-encargos', titulo: EN ? 'Your pre-orders' : t('Tus encargos'), n: lista.length,
    tipo: quitar && lista.some((p) => !encargoVivo(p)) ? 'preorders' : '',
    cuerpo: `<div class="olist" id="codigosEncargos">${orden.map((p) => quitable(fila(p), p.id, quitar && !encargoVivo(p))).join('')}</div>`,
  });
}

RUTAS.encargo = async ([id]) => {
  if (!exigeSesion(`encargo/${id || ''}`)) return;
  const lista = await llamar('my_preorders', { p_limit: 100, p_offset: 0 }).catch(() => []);
  const p = (lista || []).find((x) => x.id === id);
  if (!p) {
    pinta(pantallaVacia({ icono: 'qr_code_2', titulo: EN ? 'Pre-order not found' : t('No encontramos el encargo'), texto: '' }));
    return;
  }
  const precio = encargoTotal(encargoLineas(p));
  pinta(`
    <p class="crumbs"><a href="${pre}/cuenta/codigos">${esc(t('Tus códigos'))}</a></p>
    <div class="card codigo-card">
      <h1>${esc(encargoQue(p))}</h1>
      <p>${esc(p.business_name)}</p>
      <p><b>${esc(new Date(`${p.pickup_day}T12:00:00`).toLocaleDateString(LOC, { weekday: 'long', day: 'numeric', month: 'long' }))} · ${esc(p.slot_start)}–${esc(p.slot_end)}</b></p>
      <p><b>${esc(encargoEstado(p))}</b></p>
      ${p.status === 'rejected' && p.reject_reason ? `<p>${esc(EN ? `Reason: ${p.reject_reason}` : t('Motivo: {reason}').replace('{reason}', p.reject_reason))}</p>` : ''}
      ${encargoLineasHtml(p)}
      ${encargoVivo(p) ? `<div class="qr" id="qr" role="img" aria-label="${esc(t('Código QR para que el negocio valide tu canje'))}"></div>
      <p class="muted">${esc(EN ? 'Show it when you pick it up.' : t('Enséñalo al recogerlo.'))}</p>
      <p><b>${esc(encargoPaga(p.business_name))}</b> ${esc(encargoPrecio(precio, p.currency))}</p>
      ${p.can_cancel ? `<p class="muted">${esc(EN ? `You can cancel until ${fecha(p.cancel_until)}.` : t('Puedes anularlo hasta el {when}.').replace('{when}', fecha(p.cancel_until)))}</p>
        <p><button type="button" class="pill peligro" id="anular">${esc(EN ? 'Cancel pre-order' : t('Anular el encargo'))}</button></p>` : ''}` : ''}
      <p class="muted">${esc(encargoAviso())}</p>
    </div>`);
  if (encargoVivo(p)) {
    const qr = window.qrcode(0, 'M');
    qr.addData(`https://klendar.app/r/${p.code}`);
    qr.make();
    $('#qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  }
  $('#anular')?.addEventListener('click', async (ev) => {
    const ok = await confirma({
      titulo: EN ? 'Cancel the pre-order?' : t('¿Anular el encargo?'),
      texto: EN ? 'We’ll let the business know.' : t('Se lo decimos al negocio.'),
      aceptar: EN ? 'Cancel pre-order' : t('Anular el encargo'),
      peligro: true,
    });
    if (!ok) return;
    await ocupado(ev.currentTarget, async () => {
      try {
        await llamar('cancel_preorder', { p_id: p.id });
        toast(EN ? 'Pre-order cancelled.' : t('Encargo anulado.'));
        navegar();
      } catch (e) { toast(encargoError(e), true); }
    });
  });
};

RUTAS.encargar = async ([negocio], params) => {
  if (!exigeSesion(`encargar/${negocio || ''}`)) return;
  const m = await llamar('preorder_menu', { p_business: negocio }).catch(() => null);
  if (!m || !m.enabled || !(m.items || []).length) {
    pinta(pantallaVacia({ icono: 'qr_code_2', titulo: EN ? 'Place a pre-order' : t('Hacer un encargo'),
      texto: EN ? 'You can’t pre-order here right now.' : t('Ahora no se puede encargar aquí.') }));
    return;
  }
  const contacto = m.contact ? await llamar('my_contact', {}).catch(() => null) : null;
  // `extra`: lo añadido con «Añadir otra cosa» (varios productos en un
  // encargo; solo con `m.multi`, que trae la base con la migración
  // 20261299500000 de la app). `encaja`: lo que se puede encargar ese día y
  // en esa franja, con lo que queda; `nueva`: lo que se está añadiendo.
  const st = { item: (m.items.find((i) => i.id === params?.get('item')) || (m.items.length === 1 ? m.items[0] : null)), qty: 1, opts: {}, day: null, slot: null, days: null,
    extra: [], encaja: null, nueva: null, anadiendo: false };
  const L = (es, en) => (EN ? en : t(es));

  /** Lo añadido se quita al cambiar el día, la franja, el producto o cuántos. */
  const quitaOtras = (avisa = true) => {
    if (st.extra.length && avisa) toast(L('Lo que habías añadido se ha quitado: vuelve a añadirlo.', 'What you’d added has been removed: add it again.'));
    st.extra = []; st.encaja = null; st.nueva = null; st.anadiendo = false;
  };
  const cargaDias = async (avisa = true) => {
    quitaOtras(avisa);
    st.days = null; st.day = null; st.slot = null;
    if (!st.item) return;
    try {
      const r = await llamar('preorder_days', { p_item: st.item.id, p_quantity: st.qty });
      st.days = r.days || [];
      st.diasFallo = false;
    } catch {
      // C60: sin red (o si falla), decirlo y dejar reintentar; no «no quedan días».
      st.days = []; st.diasFallo = true;
    }
  };
  const franja = () => ((st.days || []).find((d) => d.day === st.day)?.slots || []).find((s) => s.start === st.slot);
  const cargaEncaja = async () => {
    const f = franja();
    if (!m.multi || !f) { st.encaja = null; return; }
    try {
      const r = await llamar('preorder_slot_items', { p_business: negocio, p_day: st.day, p_start: f.start, p_end: f.end });
      st.encaja = Object.fromEntries((r.items || []).map((x) => [x.id, x.left]));
    } catch { st.encaja = {}; }
  };
  /** Cuántas quedan de un producto para este encargo (lo ya puesto, restado). */
  const quedan = (id) => {
    if (!st.encaja || !(id in st.encaja)) return 0;
    const x = m.items.find((i) => i.id === id);
    const tope = Math.min(20, (x && x.daily_max) || 20);
    const left = st.encaja[id] == null ? tope : st.encaja[id];
    const puestas = (st.item && st.item.id === id ? st.qty : 0) + st.extra.filter((e) => e.item.id === id).reduce((s, e) => s + e.qty, 0);
    return Math.max(0, Math.min(tope, left - puestas));
  };
  const lineas = () => [
    { item_name: st.item.name, quantity: st.qty, price_from_cents: st.item.price_from_cents,
      options: (st.item.options || []).filter((g) => st.opts[g.name]).map((g) => ({ group: g.name, value: st.opts[g.name] })) },
    ...st.extra.map((e) => ({ item_name: e.item.name, quantity: e.qty, price_from_cents: e.item.price_from_cents,
      options: (e.item.options || []).map((g) => ({ group: g.name, value: e.opts[g.name] })) })),
  ];
  const tarjeta = (x, activa, attr) => {
    const al = encargoAlergenosTexto(x);
    return `<button type="button" class="ocard${activa ? ' activa' : ''}" ${attr}="${esc(x.id)}" aria-pressed="${activa}">
          <span class="otxt"><b>${esc(x.name)}</b>
          ${x.description ? `<span class="muted">${esc(x.description)}</span>` : ''}
          ${x.price_from_cents != null ? `<span>${esc(EN ? `From ${encargoEuros(x.price_from_cents, x.currency)}` : t('Desde {price}').replace('{price}', encargoEuros(x.price_from_cents, x.currency)))}</span>` : ''}
          ${al ? `<span><b>${esc(L('Alérgenos', 'Allergens'))}:</b> ${esc(al)}</span>` : ''}</span></button>`;
  };
  const opcionesHtml = (item, elegidas, attr) => (item.options || []).map((g) => `<h2 class="seccion-t">${esc(g.name)}</h2>
          <p class="chips">${g.values.map((v) => `<button type="button" class="pill${elegidas[g.name] === v ? ' accent' : ''}" ${attr}="${esc(g.name)}" data-val="${esc(v)}" aria-pressed="${elegidas[g.name] === v}">${esc(v)}</button>`).join(' ')}</p>`).join('');
  const pasoHtml = (n, max, attr) => `<div class="cola-paso" role="group" aria-label="${esc(L('Cuántos', 'How many'))}">
          <button type="button" class="cola-paso-b" ${attr}="-1" aria-label="${esc(L('Uno menos', 'One fewer'))}"${n <= 1 ? ' disabled' : ''}>−</button>
          <output class="cola-paso-v encargo-n" aria-live="polite">${n}</output>
          <button type="button" class="cola-paso-b" ${attr}="1" aria-label="${esc(L('Uno más', 'One more'))}"${n >= max ? ' disabled' : ''}>+</button></div>`;
  /** «Añadir otra cosa» (mismo día y franja) y lo ya añadido, con «Quitar». */
  const otrasHtml = () => {
    if (!m.multi || !st.encaja || !franja()) return '';
    const encajan = m.items.filter((x) => quedan(x.id) > 0 || (st.nueva && st.nueva.item.id === x.id));
    const n = st.nueva;
    return `${st.extra.length ? `<h2 class="seccion-t">${esc(L('También encargas', 'You’re also ordering'))}</h2>
        <div class="olist">${st.extra.map((e, k) => {
    const o = encargoOpciones((e.item.options || []).map((g) => ({ group: g.name, value: e.opts[g.name] })));
    return `<div class="ocard"><span class="otxt"><b>${esc(encargoLinea({ quantity: e.qty, item_name: e.item.name }))}</b>${o ? `<span class="muted">${esc(o)}</span>` : ''}</span>
          <button type="button" class="pill" data-quita="${k}" aria-label="${esc(`${L('Quitar', 'Remove')}: ${e.item.name}`)}">${esc(L('Quitar', 'Remove'))}</button></div>`;
  }).join('')}</div>` : ''}
      ${st.anadiendo ? `<div class="card">
        <h2 class="seccion-t">${esc(L('¿Qué más encargas?', 'What else are you ordering?'))}</h2>
        ${encajan.length ? `<div class="olist">${encajan.map((x) => tarjeta(x, n && n.item.id === x.id, 'data-otra')).join('')}</div>`
    : `<p class="muted">${esc(L('Ese día y en esa franja no hay nada más para encargar.', 'There’s nothing else to pre-order on that day and time slot.'))}</p>`}
        ${n ? `<h2 class="seccion-t">${esc(L('Cuántos', 'How many'))}</h2>${pasoHtml(n.qty, Math.max(1, quedan(n.item.id)), 'data-oqty')}${opcionesHtml(n.item, n.opts, 'data-oop')}` : ''}
        <p><button type="button" class="pill accent" id="otraAnadir"${n ? '' : ' disabled'}>${esc(L('Añadir', 'Add'))}</button>
          <button type="button" class="pill" id="otraCancelar">${esc(L('Cancelar', 'Cancel'))}</button></p></div>`
    : st.extra.length < 9 && encajan.length ? `<p><button type="button" class="pill" id="encargoOtra">${esc(L('Añadir otra cosa', 'Add something else'))}</button></p>` : ''}`;
  };
  const repinta = () => {
    const i = st.item;
    const ls = i ? lineas() : [];
    const precio = encargoTotal(ls);
    const dia = (st.days || []).find((d) => d.day === st.day);
    pinta(`
      <p class="crumbs"><a href="${pre}/b/${esc(negocio)}">${esc(m.business_name)}</a></p>
      <h1>${esc(L('Hacer un encargo', 'Place a pre-order'))}</h1>
      <h2 class="seccion-t">${esc(L('¿Qué encargas?', 'What are you ordering?'))}</h2>
      <div class="olist">${m.items.map((x) => tarjeta(x, i && i.id === x.id, 'data-item')).join('')}</div>
      ${i ? `
        <h2 class="seccion-t">${esc(L('Cuántos', 'How many'))}</h2>
        ${pasoHtml(st.qty, Math.min(20, i.daily_max || 20), 'data-qty')}
        ${opcionesHtml(i, st.opts, 'data-op')}
        <h2 class="seccion-t">${esc(L('Día de recogida', 'Pick-up day'))}</h2>
        ${st.days == null ? '<p class="muted">…</p>' : st.diasFallo
    ? `<p class="muted" role="alert">${esc(L('No hemos podido cargar los días. Revisa tu conexión.', 'We couldn’t load the days. Check your connection.'))}</p>
      <p><button type="button" class="pill" id="encargoDiasOtraVez">${esc(L('Reintentar', 'Retry'))}</button></p>`
    : !st.days.length
    ? `<p class="muted">${esc(L('Ahora no quedan días con hueco. Prueba con menos o más adelante.', 'No days with room right now. Try fewer or later on.'))}</p>`
    : `<p class="chips">${st.days.slice(0, 60).map((d) => `<button type="button" class="pill${d.day === st.day ? ' accent' : ''}" data-dia="${esc(d.day)}" aria-pressed="${d.day === st.day}">${esc(encargoDia(d.day))}</button>`).join(' ')}</p>`}
        ${dia ? `<h2 class="seccion-t">${esc(L('Franja', 'Time slot'))}</h2>
          <p class="chips">${dia.slots.map((s) => `<button type="button" class="pill${st.slot === s.start ? ' accent' : ''}" data-franja="${esc(s.start)}" aria-pressed="${st.slot === s.start}">${esc(s.start)}–${esc(s.end)}</button>`).join(' ')}</p>` : ''}
        ${otrasHtml()}
        <label class="campo"><span>${esc(L('Nota (opcional)', 'Note (optional)'))}</span>
          <textarea id="encargoNota" maxlength="300" rows="2" placeholder="${esc(L('Ej.: Que ponga «Feliz cumpleaños, Lucía»', 'E.g. Please write “Happy birthday, Lucía”'))}"></textarea></label>
        <p class="muted">${esc(L('No escribas datos de salud. Si tienes una alergia, consulta los alérgenos o contacta con el negocio.', 'Don’t write health information. If you have an allergy, check the allergens or contact the business.'))}</p>
        ${contacto && contacto.enabled ? `<label class="campo"><span>${esc(t('Teléfono (opcional)'))}</span>
          <input id="encargoTel" type="tel" inputmode="tel" maxlength="24" value="${esc(contacto.phone || '')}"></label>
          <p class="muted">${esc(EN ? `${m.business_name} will see your email and phone only to let you know about this pre-order. Never for advertising.`
    : t('{name} verá tu correo y tu teléfono solo para avisarte de este encargo. Nunca para publicidad.').replace('{name}', m.business_name))}</p>` : ''}
        <div class="card">
          <p><b>${esc(ls.map(encargoLinea).join(', '))}</b></p>
          ${ls.length > 1 ? `<ul class="enc-lineas">${ls.filter((l) => l.options.length).map((l) => `<li>${esc(`${l.item_name} · ${encargoOpciones(l.options)}`)}</li>`).join('')}</ul>` : ''}
          <p><b>${esc(encargoPaga(m.business_name))}</b></p>
          <p>${esc(encargoPrecio(precio, i.currency))}</p>
          <p class="muted">${esc(encargoAviso())}</p>
        </div>
        <p><button type="button" class="pill accent grande" id="encargar">${esc(L('Encargar', 'Order'))}</button></p>` : ''}`);
    const nota = $('#encargoNota');
    if (nota) nota.value = st.nota || '';
    nota?.addEventListener('input', () => { st.nota = nota.value; });
    $$('[data-item]').forEach((b) => { b.onclick = async () => { st.item = m.items.find((x) => x.id === b.dataset.item); st.qty = 1; st.opts = {}; await cargaDias(); repinta(); }; });
    $$('[data-qty]').forEach((b) => {
      b.onclick = async () => {
        const max = Math.min(20, i.daily_max || 20);
        st.qty = Math.max(1, Math.min(max, st.qty + Number(b.dataset.qty)));
        await cargaDias(); repinta();
      };
    });
    $$('[data-op]').forEach((b) => { b.onclick = () => { st.opts[b.dataset.op] = b.dataset.val; repinta(); }; });
    $('#encargoDiasOtraVez')?.addEventListener('click', async () => { await cargaDias(false); repinta(); });
    $$('[data-dia]').forEach((b) => {
      b.onclick = async () => {
        if (b.dataset.dia === st.day) return;
        quitaOtras();
        st.day = b.dataset.dia;
        const d = st.days.find((x) => x.day === st.day);
        st.slot = d && d.slots.length === 1 ? d.slots[0].start : null;
        await cargaEncaja(); repinta();
      };
    });
    $$('[data-franja]').forEach((b) => {
      b.onclick = async () => {
        if (b.dataset.franja === st.slot) return;
        quitaOtras();
        st.slot = b.dataset.franja;
        await cargaEncaja(); repinta();
      };
    });
    // «Añadir otra cosa».
    $('#encargoOtra')?.addEventListener('click', () => { st.anadiendo = true; st.nueva = null; repinta(); });
    $('#otraCancelar')?.addEventListener('click', () => { st.anadiendo = false; st.nueva = null; repinta(); });
    $$('[data-otra]').forEach((b) => { b.onclick = () => { st.nueva = { item: m.items.find((x) => x.id === b.dataset.otra), qty: 1, opts: {} }; repinta(); }; });
    $$('[data-oqty]').forEach((b) => {
      b.onclick = () => {
        const n = st.nueva;
        n.qty = Math.max(1, Math.min(Math.max(1, quedan(n.item.id)), n.qty + Number(b.dataset.oqty)));
        repinta();
      };
    });
    $$('[data-oop]').forEach((b) => { b.onclick = () => { st.nueva.opts[b.dataset.oop] = b.dataset.val; repinta(); }; });
    $('#otraAnadir')?.addEventListener('click', () => {
      const n = st.nueva;
      if (!n) return;
      if ((n.item.options || []).some((g) => !n.opts[g.name])) { toast(L('Elige una opción de cada.', 'Choose one of each option.'), true); return; }
      if (n.qty > quedan(n.item.id)) { toast(t(ENCARGO_ERR.full), true); return; }
      st.extra.push(n); st.nueva = null; st.anadiendo = false;
      repinta();
    });
    $$('[data-quita]').forEach((b) => { b.onclick = () => { st.extra.splice(Number(b.dataset.quita), 1); repinta(); }; });
    $('#encargar')?.addEventListener('click', (ev) => ocupado(ev.currentTarget, async () => {
      if ((i.options || []).some((g) => !st.opts[g.name])) { toast(L('Elige una opción de cada.', 'Choose one of each option.'), true); return; }
      if (!st.day || !st.slot) { toast(L('Elige el día y la franja.', 'Choose the day and time slot.'), true); return; }
      // EIPD PA-07: nada de salud en la nota (con la lista de la base; la
      // base lo mira igual).
      // P14 · A-70: «sin gluten» o «sin lactosa» hablan del producto, no de
      // la persona (`n: false`; la base de antes no lo manda y todo cuenta).
      const terminos = (typeof terminosSalud === 'function' ? await terminosSalud() : []).filter((x) => x && x.n !== false);
      if (typeof KlPreguntas !== 'undefined' && KlPreguntas.palabrasSalud(st.nota || '', terminos).length) {
        toast(t(ENCARGO_ERR.health_in_note), true);
        return;
      }
      // El teléfono, comprobado y limpio antes de mandarlo, como la app
      // (preorder_screen) y la reserva (KlContacto; revisión general 3).
      const tel = $('#encargoTel')?.value || '';
      if (tel.trim() && !KlContacto.valido(tel)) {
        toast(t(ENCARGO_ERR.bad_phone), true);
        $('#encargoTel').focus();
        return;
      }
      try {
        const args = {
          p_item: i.id, p_quantity: st.qty, p_options: st.opts, p_day: st.day, p_start: st.slot,
          p_note: (st.nota || '').trim() || null, p_phone: KlContacto.limpio(tel),
          // Sin nada añadido no va: contra una base sin la migración, como antes.
          ...(st.extra.length ? { p_more: st.extra.map((e) => ({ item: e.item.id, quantity: e.qty, options: e.opts })) } : {}),
        };
        // TANDA 2: el negocio solo ve el correo si se vio la línea «X verá tu
        // correo» (sale con el teléfono); sin la función (prod de antes), la
        // de siempre, y el negocio no lo ve.
        const vioLinea = !!(contacto && contacto.enabled);
        const r = vioLinea
          ? await llamar('place_preorder_shown', { ...args, p_contact_shown: true }).catch((e) => {
            if (/PGRST202|place_preorder_shown/.test(`${e.clave} ${e.message}`)) return llamar('place_preorder', args);
            throw e;
          })
          : await llamar('place_preorder', args);
        toast(L('Encargo hecho. Está en «Tus códigos».', 'Pre-order placed. It’s in “Your codes”.'));
        irA(`encargo/${r.id}`);
      } catch (e) {
        // Una línea de las añadidas: con su nombre delante.
        const k = e?.datos?.line;
        const cual = k > 0 && st.extra[k - 1] ? `${st.extra[k - 1].item.name}: ` : '';
        toast(cual + encargoError(e), true);
        if (['full', 'too_soon', 'closed_day'].includes(e?.clave)) { await cargaDias(false); repinta(); }
      }
    }));
  };
  await cargaDias();
  repinta();
};
