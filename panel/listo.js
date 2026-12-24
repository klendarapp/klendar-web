/* Panel del negocio: «Te aviso cuando esté listo» (tanda D, migraciones
 * 20261235100000 y 20261295100000 de la app). Lo mismo que en Negocio de la
 * app.
 *
 * - Apagado: los tres pasos («Tomas el pedido y tocas Nuevo pedido → el
 *   cliente escanea el código de su pedido → tocas Listo y le avisamos») y
 *   «Activar el avisador» (propietario y encargado); el personal ve que está
 *   apagado.
 * - Activado: **«Nuevo pedido»** arriba, a un toque, con una nota corta
 *   opcional: crea el siguiente número del día (`order_create`) y enseña el
 *   QR de ese pedido para que lo escanee el cliente (un código, una persona;
 *   `klendar.app/listo/<código del pedido>`). En la pantalla del QR se ve al
 *   momento «Carla se ha apuntado» y se puede crear el siguiente sin volver.
 *   Debajo, cuántos se preparan y cuántos están listos, los avisados hoy y
 *   la espera media; «Preparando» con «Listo» (avisa al momento a quien
 *   escaneó; sin escanear, se marca igual), «Listos» con «Recogido», «Quitar»
 *   en los dos (con pregunta), «Enseñar el código» en los que nadie ha
 *   escaneado y «Terminados» plegados. «Terminar por hoy», «Volver a abrir»
 *   y «Apagar el avisador»: propietario y encargado. **Sin cartel del
 *   mostrador** (`/cartel/listo/<código>` dice que ya no se usa).
 * - Sin la migración en la base (`per_order` ausente): la lista como antes y
 *   «Nuevo pedido» desactivado con su aviso.
 * - En el resumen, la fila «Pedidos de hoy · 3 preparando» (`resumenListo`);
 *   en «Validar códigos», el botón (`listoEntradaValidar`); en «Cifras»,
 *   «Te aviso cuando esté listo» (`listoCifras`).
 *
 * Se vuelve a pedir cada 10 s (cada 3 s con el QR a la vista). Va después de
 * panel.js y usa lo suyo (`PAGES`, `rpc`, `BIZ`, `esc`, `ms`, `bi`, `toast`,
 * `confirmDlg`, `fmtNum`, `friendly`). Comparten ámbito: los nombres de aquí
 * empiezan por `listo`.
 */
'use strict';

// Iconos que no están en la fuente recortada del panel.
Object.assign(SVG, {
  // takeout_dining
  listo: 'm7.79 18-.51-7h9.46l-.51 7H7.79zM9.83 5h4.33l2.8 2.73L16.87 9H7.12l-.09-1.27L9.83 5zM22 7.46l-1.41-1.41L19 7.63l.03-.56L14.98 3H9.02L4.97 7.07l.03.5-1.59-1.56L2 7.44l3.23 3.11.7 9.45h12.14l.7-9.44L22 7.46z',
  // add_circle_outline
  listoNuevo: 'M13 7h-2v4H7v2h4v4h2v-4h4v-2h-4V7zm-1-5C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z',
  // qr_code_scanner
  listoEscanea: 'M9.5 6.5v3h-3v-3h3M11 5H5v6h6V5zm-1.5 9.5v3h-3v-3h3M11 13H5v6h6v-6zm6.5-6.5v3h-3v-3h3M19 5h-6v6h6V5zm-6 8h1.5v1.5H13V13zm1.5 1.5H16V16h-1.5v-1.5zM16 13h1.5v1.5H16V13zm-3 3h1.5v1.5H13V16zm1.5 1.5H16V19h-1.5v-1.5zM16 16h1.5v1.5H16V16zm1.5-1.5H19V16h-1.5v-1.5zm0 3H19V19h-1.5v-1.5zM22 7h-2V4h-3V2h5v5zm0 15v-5h-2v3h-3v2h5zM2 22h5v-2H4v-3H2v5zM2 2v5h2V4h3V2H2z',
  // notifications_active
  listoAvisa: 'M7.58 4.08 6.15 2.65C3.75 4.48 2.17 7.3 2.03 10.5h2a8.445 8.445 0 0 1 3.55-6.42zm12.39 6.42h2c-.15-3.2-1.73-6.02-4.12-7.85l-1.42 1.43a8.495 8.495 0 0 1 3.54 6.42zM18 11c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2v-5zm-6 11c.14 0 .27-.01.4-.04.65-.14 1.18-.58 1.44-1.18.1-.24.15-.5.15-.78h-4c.01 1.1.9 2 2.01 2z',
});

const LISTO_ERR = {
  not_authorized: 'No tienes permiso para esto. Pídeselo a quien lleve el negocio.',
  business_blocked: 'Tu negocio está bloqueado: ahora no se pueden avisar pedidos.',
  business_not_visible: 'Tu negocio aún no sale en Klendar.',
  not_yet: 'Disponible desde el 4 de noviembre',
  already_done: 'Ese pedido ya no está en la lista.',
  not_found: 'Ese pedido ya no está en la lista.',
  rate_limited: 'Demasiados intentos. Espera un minuto.',
  orders_off: 'El avisador de pedidos está apagado',
  orders_paused: 'Tu local está en pausa: no entran pedidos nuevos.',
  orders_ended: 'Has terminado por hoy',
  bad_note: 'La nota puede tener hasta 40 letras.',
};
const listoError = (code) => I18N.t(LISTO_ERR[code] || friendly(code));
async function listoRpc(fn, args) {
  const r = await rpc(fn, args);
  if (r && r.ok === false) throw Object.assign(new Error(listoError(r.error)), { clave: r.error });
  return r;
}
/** El QR de un pedido: lo abre la app o, sin ella, «Tu cuenta». */
const listoQrUrl = (code) => `${APP_URL}/listo/${encodeURIComponent(code || '')}`;
const listoNumero = (n) => bi(`Nº ${n}`, `No. ${n}`);
/** Minutos desde `iso`. */
const listoMin = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
const listoHace = (iso) => {
  const m = listoMin(iso);
  return m === 0 ? bi('ahora mismo', 'just now') : bi(`hace ${m} min`, `${m} min ago`);
};
const listoDecimal = (x) => Number(x).toLocaleString(LOC(), { maximumFractionDigits: 1 });
const LISTO_ESTADO = {
  picked_up: 'Recogido', removed: 'Quitado', left: 'Ya no lo espera', expired: 'Se cerró solo',
};

/** Los tres pasos, con su dibujo (antes de activarlo y, plegados, después). */
const listoPasos = () => `<ol class="listo-pasos">
    <li>${svg('listoNuevo', 26)}<span>${esc(I18N.t('Tomas el pedido y tocas «Nuevo pedido».'))}</span></li>
    <li>${svg('listoEscanea', 26)}<span>${esc(I18N.t('El cliente escanea el código de su pedido con la cámara o la app.'))}</span></li>
    <li>${svg('listoAvisa', 26)}<span>${esc(I18N.t('Tocas «Listo» y le avisamos en el móvil.'))}</span></li>
  </ol>`;

PAGES.pedidos = async (v) => {
  let d = await listoRpc('business_orders', { p_business: BIZ.id });
  let firma = '';
  /** El pedido cuyo QR se enseña (null: la lista). */
  let qrDe = null;
  let despierta = null;
  const firmaDe = (x) => JSON.stringify([qrDe, x.enabled, x.paused, x.blocked, x.per_order, x.board && [x.board.status,
    (x.board.entries || []).map((e) => [e.id, e.status, e.linked, e.person])], x.stats]);
  const entrada = (id) => (d.board?.entries || []).find((x) => x.id === id) || null;

  /** Con el QR a la vista, la pantalla no se apaga (como la app sube el brillo). */
  const pideDespierta = async () => {
    if (!qrDe || despierta || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    try { despierta = await navigator.wakeLock.request('screen'); despierta.addEventListener?.('release', () => { despierta = null; }); } catch { despierta = null; }
  };
  const sueltaDespierta = () => { try { despierta?.release(); } catch { /* ya suelta */ } despierta = null; };

  const pintaQr = () => {
    const e = entrada(qrDe);
    const vivo = e && (e.status === 'waiting' || e.status === 'ready');
    const puede = d.enabled && d.per_order && !d.blocked && !d.paused;
    const botones = `<div class="listo-qr-botones">
        <button class="btn primary grande" type="button" data-listo="nuevo"${puede ? '' : ' disabled'}>${svg('listoNuevo', 24)}${esc(I18N.t('Nuevo pedido'))}</button>
        <button class="btn" type="button" data-listo="lista">${esc(I18N.t('Volver a la lista'))}</button>
      </div>`;
    const titulo = `<div class="page-head"><h1>${esc(I18N.t('Código del pedido'))}</h1></div>`;
    if (!vivo) {
      v.innerHTML = `${titulo}<div class="card listo-qr"><p class="listo-qr-estado">${esc(I18N.t('Este pedido ya no está en la lista.'))}</p>${botones}</div>`;
      return;
    }
    const code = e.claim_code;
    v.innerHTML = `${titulo}
      <div class="card listo-qr${code ? '' : ' apuntado'}">
        <div class="listo-qr-cabeza">
          <p class="muted listo-qr-local">${esc(BIZ.name || '')}</p>
          <p class="listo-qr-num">${esc(listoNumero(e.number))}</p>
          ${e.note ? `<p class="listo-qr-nota" translate="no">${esc(e.note)}</p>` : ''}
        </div>
        ${code ? `<div class="listo-qr-caja" role="img" aria-label="${esc(bi(`Código QR del pedido ${e.number}`, `QR code for order ${e.number}`))}"></div>` : ''}
        <div class="listo-qr-resto">
          ${code ? `<p class="listo-qr-ayuda">${esc(I18N.t('Escanéalo con la cámara o con la app de Klendar y te avisamos en el móvil cuando esté listo.'))}</p>` : ''}
          <p class="listo-qr-estado" aria-live="polite">${code
    ? esc(I18N.t('Esperando a que lo escanee…'))
    : `${ms('check_circle')}<span>${esc(e.person ? bi(`${e.person} se ha apuntado: le avisaremos cuando toques «Listo».`, `${e.person} is signed up: we’ll tell them when you tap “Ready”.`)
      : I18N.t('Se ha apuntado: le avisaremos cuando toques «Listo».'))}</span>`}</p>
          ${botones}
        </div>
      </div>`;
    const caja = $('.listo-qr-caja', v);
    if (caja && typeof window.qrcode === 'function') {
      const qr = window.qrcode(0, 'M');
      qr.addData(listoQrUrl(code));
      qr.make();
      caja.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    }
  };

  const pinta = () => {
    firma = firmaDe(d);
    if (qrDe) { pintaQr(); engancha(); pideDespierta(); return; }
    sueltaDespierta();
    const titulo = `<div class="page-head"><h1>${esc(bi('Te aviso cuando esté listo', 'Ready alert'))}</h1></div>`;
    const pie = `<p class="muted">${esc(I18N.t('La lista se borra sola a las 6:00. Un pedido listo que nadie recoge se cierra solo a las 2 h.'))}</p>`;
    if (!d.enabled) {
      v.innerHTML = `${titulo}
        <div class="card listo-apagado">
          <h2>${icono('listo')}<span>${esc(I18N.t(d.can_manage ? 'Te aviso cuando esté listo' : 'El avisador de pedidos está apagado'))}</span></h2>
          <p class="muted">${esc(I18N.t(d.can_manage ? 'Le avisamos en el móvil cuando su pedido esté listo.' : 'Lo activa el propietario o un encargado.'))}</p>
          <h3 class="listo-pasos-t">${esc(I18N.t('Así funciona'))}</h3>
          ${listoPasos()}
          ${!d.can_manage ? '' : d.available === false
    // Hasta el 4-11-2026 no se podía activar (TL1, migración 20261235100001).
    ? `<p class="listo-pronto"><b>${esc(I18N.t('Disponible desde el 4 de noviembre'))}</b></p>`
    : `<button class="btn primary principal" type="button" data-listo="activar">${esc(I18N.t('Activar el avisador'))}</button>`}
        </div>
        ${pie}`;
      engancha();
      return;
    }
    const b = d.board;
    if (b?.status === 'ended') {
      v.innerHTML = `${titulo}
        <section class="vacio"><h2>${esc(I18N.t('Has terminado por hoy'))}</h2>
          <p>${esc(I18N.t('No entran pedidos nuevos hasta mañana a las 6:00.'))}</p>
          ${d.can_manage ? `<div class="vacio-botones"><button class="btn primary" type="button" data-listo="reabrir">${esc(I18N.t('Volver a abrir'))}</button></div>` : ''}
        </section>
        ${pie}`;
      engancha();
      return;
    }
    const es = b?.entries || [];
    const preparando = es.filter((e) => e.status === 'waiting');
    const listos = es.filter((e) => e.status === 'ready');
    const hechos = es.filter((e) => e.status !== 'waiting' && e.status !== 'ready');
    const hoy = d.stats?.today || {};
    // La nota del equipo y quien se apuntó (si son distintos, los dos). Sin
    // la migración solo hay `name`.
    const quien = (e) => {
      const partes = d.per_order ? [e.note, e.person && e.person !== e.note ? e.person : null].filter(Boolean) : [e.name].filter(Boolean);
      return partes.length ? `<b translate="no">${esc(partes.join(' · '))}</b>` : '';
    };
    const sinEscanear = (e) => (d.per_order && e.linked === false ? ` · ${I18N.t('sin escanear')}` : '');
    const fila = (e, boton, menu) => `<div class="listo-fila" data-pedido="${esc(e.id)}">
        <span class="listo-num" aria-label="${esc(listoNumero(e.number))}">${esc(String(e.number))}</span>
        <span class="listo-t">${quien(e)}<span class="${e.status === 'ready' ? 'listo-ya' : 'muted'}" data-desde="${esc(e.status === 'ready' ? e.ready_at : e.created_at)}" data-listo-ya="${e.status === 'ready' ? '1' : ''}" data-sin="${esc(sinEscanear(e))}">${esc((e.status === 'ready' ? bi(`listo hace ${listoMin(e.ready_at)} min`, `ready ${listoMin(e.ready_at)} min ago`) : listoHace(e.created_at)) + sinEscanear(e))}</span></span>
        ${boton}
        ${e.claim_code ? `<button class="btn sm ghost listo-ver-qr" type="button" data-qr="${esc(e.id)}" aria-label="${esc(I18N.t('Enseñar el código'))}" title="${esc(I18N.t('Enseñar el código'))}">${ms('qr_code_2')}</button>` : ''}
        <details class="mas cola-mas"><summary class="btn sm ghost" aria-label="${esc(bi(`Más opciones para el ${listoNumero(e.number)}`, `More options for ${listoNumero(e.number)}`))}">${ms('more_horiz')}</summary>
          <div class="mas-menu">${menu}</div></details>
      </div>`;
    const bloq = d.blocked ? ' disabled' : '';
    const puede = d.per_order && !d.blocked && !d.paused;
    v.innerHTML = `${titulo}
      ${d.blocked || d.paused ? `<div class="scan-result warn">${esc(I18N.t(d.blocked ? 'Tu negocio está bloqueado: ahora no se pueden avisar pedidos.' : 'Tu local está en pausa: no entran pedidos nuevos.'))}</div>` : ''}
      <form class="card listo-nuevo" id="listoNuevo" novalidate>
        <label class="full"><span>${esc(I18N.t('Nota (opcional)'))}</span>
          <input name="nota" maxlength="40" autocomplete="off" placeholder="${esc(I18N.t('Un nombre o lo que ha pedido'))}"${puede ? '' : ' disabled'}></label>
        <button class="btn primary grande" type="submit"${puede ? '' : ' disabled'}>${svg('listoNuevo', 24)}${esc(I18N.t('Nuevo pedido'))}</button>
        ${d.per_order ? '' : `<p class="muted">${esc(I18N.t('Para crear pedidos falta una actualización del servidor. Vuelve a intentarlo más tarde.'))}</p>`}
      </form>
      <div class="card listo-cifras">
        <p class="cola-n">${esc(bi(`${fmtNum(b?.waiting || 0)} preparando · ${fmtNum(b?.ready || 0)} ${Number(b?.ready) === 1 ? 'listo' : 'listos'}`, `${fmtNum(b?.waiting || 0)} being prepared · ${fmtNum(b?.ready || 0)} ready`))}</p>
        <p class="muted">${esc([
    Number(hoy.notified) === 0 ? bi('Hoy: ningún pedido avisado', 'Today: no orders alerted')
      : bi(`Hoy: ${fmtNum(hoy.notified)} ${Number(hoy.notified) === 1 ? 'pedido avisado' : 'pedidos avisados'}`, `Today: ${fmtNum(hoy.notified)} ${Number(hoy.notified) === 1 ? 'order' : 'orders'} alerted`),
    hoy.avg_wait_minutes != null ? bi(`Espera media: ${listoDecimal(hoy.avg_wait_minutes)} min`, `Average wait: ${listoDecimal(hoy.avg_wait_minutes)} min`) : '',
  ].filter(Boolean).join(' · '))}</p>
      </div>
      <h2 class="cola-h2">${esc(I18N.t('Preparando'))}</h2>
      ${preparando.length ? `<div class="card cola-lista">${preparando.map((e) => fila(e,
    `<button class="btn" type="button" data-listo-ya="${esc(e.id)}"${bloq}>${ms('check')}${esc(I18N.t('Listo'))}</button>`,
    `<button type="button" data-recogido="${esc(e.id)}"${bloq}>${esc(I18N.t('Recogido'))}</button>
           <button type="button" class="bad" data-quita="${esc(e.id)}"${bloq}>${esc(I18N.t('Quitar'))}</button>`)).join('')}</div>`
    : `<p class="muted">${esc(I18N.t('No hay pedidos preparándose. Toca «Nuevo pedido» al tomar uno.'))}</p>`}
      ${listos.length ? `<h2 class="cola-h2">${esc(I18N.t('Listos'))}</h2>
        <div class="card cola-lista">${listos.map((e) => fila(e,
    `<button class="btn" type="button" data-recogido="${esc(e.id)}"${bloq}>${ms('check_circle')}${esc(I18N.t('Recogido'))}</button>`,
    `<button type="button" class="bad" data-quita="${esc(e.id)}"${bloq}>${esc(I18N.t('Quitar'))}</button>`)).join('')}</div>` : ''}
      ${hechos.length ? `<details class="help cola-hechos"><summary>${esc(bi(`Terminados (${hechos.length})`, `Finished (${hechos.length})`))}</summary>
        <div class="cola-lista">${hechos.map((e) => `<p class="listo-hecho">${esc([listoNumero(e.number), e.name, I18N.t(LISTO_ESTADO[e.status] || e.status)].filter(Boolean).join(' · '))}</p>`).join('')}</div></details>` : ''}
      ${helpBox(I18N.t('Así funciona'), listoPasos())}
      ${d.can_manage ? `<div class="card"><div class="cola-acciones">
          <button class="btn bad ghost" type="button" data-listo="terminar">${esc(I18N.t('Terminar por hoy'))}</button>
          <button class="btn ghost" type="button" data-listo="apagar">${esc(I18N.t('Apagar el avisador'))}</button>
        </div></div>` : ''}
      ${pie}`;
    engancha();
  };

  const recarga = async (nuevo = null) => {
    try {
      d = nuevo || await listoRpc('business_orders', { p_business: BIZ.id });
    } catch (e) { if (nuevo === null) return; toast(e.message, true); return; }
    if (!v.isConnected) return;
    if (nuevo || firmaDe(d) !== firma) { repintaViva(v, 'pedido', '#listoNuevo input[name=nota]', pinta); I18N.translate(v); }
  };
  const haz = async (boton, fn, args, ok) => {
    if (boton) boton.disabled = true;
    // Lo elegido en un ⋮ lo cierra (repintaViva dejaría abierto el de su fila).
    const suyo = boton?.closest('details.mas');
    if (suyo) suyo.open = false;
    try {
      const r = await listoRpc(fn, args);
      if (ok) toast(typeof ok === 'string' ? I18N.t(ok) : ok(r));
      await recarga(r);
      return r;
    } catch (e) {
      toast(e.message, true);
      if (boton?.isConnected) boton.disabled = false;
      recarga();
      return null;
    }
  };
  /** «Nuevo pedido»: lo crea y enseña su QR. */
  const nuevo = async (boton, nota) => {
    if (boton) boton.disabled = true;
    try {
      const r = await listoRpc('order_create', { p_business: BIZ.id, p_note: (nota || '').trim() || null });
      d = r;
      qrDe = r.created?.id || null;
      pinta();
      I18N.translate(v);
      window.scrollTo?.(0, 0);
    } catch (e) {
      toast(e.message, true);
      if (boton?.isConnected) boton.disabled = false;
    }
  };

  function engancha() {
    $('#listoNuevo', v)?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const f = ev.currentTarget;
      nuevo($('button[type=submit]', f), f.elements.nota?.value);
    });
    $$('[data-qr]', v).forEach((b) => { b.onclick = () => { qrDe = b.dataset.qr; pinta(); I18N.translate(v); window.scrollTo?.(0, 0); }; });
    $$('[data-listo]', v).forEach((b) => {
      b.onclick = async () => {
        const que = b.dataset.listo;
        if (que === 'nuevo') return nuevo(b, '');
        if (que === 'lista') { qrDe = null; pinta(); I18N.translate(v); return null; }
        if (que === 'activar') return haz(b, 'set_orders_enabled', { p_business: BIZ.id, p_enabled: true }, 'Activado');
        if (que === 'reabrir') return haz(b, 'reopen_orders', { p_business: BIZ.id });
        if (que === 'terminar') {
          if (!await confirmDlg(I18N.t('¿Terminar por hoy?'), esc(I18N.t('Se avisa a quien siga esperando y se borra la lista de hoy. Mañana vuelve a funcionar solo.')), { submit: I18N.t('Terminar por hoy'), danger: true })) return null;
          return haz(b, 'end_orders', { p_business: BIZ.id });
        }
        if (que === 'apagar') {
          if (!await confirmDlg(I18N.t('¿Apagar el avisador?'), esc(I18N.t('Se avisa a quien siga esperando y se borra la lista de hoy. El avisador se queda apagado hasta que lo vuelvas a encender.')), { submit: I18N.t('Apagar'), danger: true })) return null;
          return haz(b, 'set_orders_enabled', { p_business: BIZ.id, p_enabled: false });
        }
        return null;
      };
    });
    const numeroDe = (id) => entrada(id)?.number;
    $$('button[data-listo-ya]', v).forEach((b) => {
      b.onclick = () => haz(b, 'order_set_ready', { p_ticket: b.dataset.listoYa }, (r) => {
        const n = r?.ready_number ?? numeroDe(b.dataset.listoYa) ?? '';
        // Sin escanear no le llega nada: que lo digan en el mostrador.
        return r?.ready_linked === false
          ? bi(`El ${n}, listo. No escaneó el código: dilo en el mostrador.`, `No. ${n} is ready. They didn’t scan the code: call it out at the counter.`)
          : bi(`Avisado el ${n}`, `No. ${n} alerted`);
      });
    });
    $$('[data-recogido]', v).forEach((b) => { b.onclick = () => haz(b, 'order_set_status', { p_ticket: b.dataset.recogido, p_status: 'picked_up' }); });
    $$('[data-quita]', v).forEach((b) => {
      b.onclick = async () => {
        const n = numeroDe(b.dataset.quita);
        if (!await confirmDlg(bi(`¿Quitar el ${n}?`, `Remove no. ${n}?`), esc(I18N.t('Si escaneó el código, le avisamos de que su pedido ya no está en la lista.')), { submit: I18N.t('Quitar'), danger: true })) return;
        haz(null, 'order_set_status', { p_ticket: b.dataset.quita, p_status: 'removed' });
      };
    });
  }

  pinta();
  // Cada 10 s (cada 3 s con el QR: el equipo ve al momento que se ha
  // apuntado), sin pisar un menú, un diálogo o la nota a medio escribir, y
  // «hace 3 min» cada 30 s. Se apaga al irse de la pantalla.
  let vuelta = 0;
  const reloj = setInterval(() => {
    if (!v.isConnected) { clearInterval(reloj); sueltaDespierta(); document.removeEventListener('visibilitychange', alVolver); return; }
    vuelta += 1;
    if (!qrDe && vuelta % 3 !== 0) return;
    if ($('#modal')?.open || $('details.mas[open]', v) || document.visibilityState === 'hidden') return;
    const nota = $('#listoNuevo input[name=nota]', v);
    if (nota && (document.activeElement === nota || nota.value)) return;
    recarga();
  }, 3400);
  const alVolver = () => { if (document.visibilityState === 'visible') pideDespierta(); };
  document.addEventListener('visibilitychange', alVolver);
  const minutos = setInterval(() => {
    if (!v.isConnected) { clearInterval(minutos); return; }
    $$('[data-desde]', v).forEach((s) => {
      s.textContent = (s.dataset.listoYa
        ? bi(`listo hace ${listoMin(s.dataset.desde)} min`, `ready ${listoMin(s.dataset.desde)} min ago`)
        : listoHace(s.dataset.desde)) + (s.dataset.sin || '');
    });
  }, 30000);
};

// ── En el inicio del panel ──────────────────────────────────────────────────
/** «Pedidos de hoy · 3 preparando», si el avisador está activado. */
async function resumenListo(caja) {
  if (!caja) return;
  const negocio = BIZ.id;
  const r = await rpc('business_orders', { p_business: negocio }).catch(() => null);
  if (!caja.isConnected || BIZ?.id !== negocio) return;
  if (r?.ok === false || !r?.enabled) { caja.innerHTML = ''; return; }
  const n = Number(r.board?.waiting) || 0;
  caja.innerHTML = `<div class="filas-inicio"><a class="fila-inicio" href="/panel/pedidos">${icono('listo')}<span>${esc(bi(`Pedidos de hoy · ${n} preparando`, `Today’s orders · ${n} being prepared`))}</span>${ms('chevron_right')}</a></div>`;
}

/** En «Validar códigos», debajo de «Escanear» y «Dar en el momento»: la fila
 * «Pedidos de hoy».
 * Con el negocio parado (bloqueado o en pausa) no: «Pedidos de hoy» no es de
 * lo que se puede abrir entonces y el botón llevaba al resumen. */
async function listoEntradaValidar(caja) {
  if (!caja || (typeof bloqueado === 'function' && bloqueado())) return;
  const negocio = BIZ.id;
  const r = await rpc('business_orders', { p_business: negocio }).catch(() => null);
  if (!caja.isConnected || BIZ?.id !== negocio || !r?.enabled) return;
  // Una fila (como en el resumen), no un tercer botón al lado de los dos.
  caja.innerHTML = `<a class="fila-inicio" href="/panel/pedidos">${icono('listo')}<span>${esc(bi('Pedidos de hoy', 'Today’s orders'))}</span>${ms('chevron_right')}</a>`;
}

/** En «Cifras»: pedidos avisados hoy y este mes, y la espera media. */
async function listoCifras(caja) {
  if (!caja) return;
  const r = await rpc('business_orders', { p_business: BIZ.id }).catch(() => null);
  if (!caja.isConnected || !r || r.ok === false) return;
  const hoy = r.stats?.today || {};
  const mes = r.stats?.month || {};
  if (!r.enabled && !Number(mes.notified)) return;
  const media = (s) => (s.avg_wait_minutes == null ? '—' : `${listoDecimal(s.avg_wait_minutes)} min`);
  const avisados = bi(`Pedidos avisados: ${fmtNum(hoy.notified || 0)} hoy · ${fmtNum(mes.notified || 0)} este mes`,
    `Orders alerted: ${fmtNum(hoy.notified || 0)} today · ${fmtNum(mes.notified || 0)} this month`);
  caja.innerHTML = `<div class="card" data-res="${esc(avisados)}"><h2>${esc(bi('Te aviso cuando esté listo', 'Ready alert'))}</h2>
    <p style="margin:0 0 4px"><b>${esc(avisados)}</b></p>
    <p class="muted" style="margin:0">${esc(bi(`Espera media: ${media(hoy)} hoy · ${media(mes)} este mes`, `Average wait: ${media(hoy)} today · ${media(mes)} this month`))}</p>
  </div>`;
  if (typeof cifrasPlegar === 'function') cifrasPlegar(caja);
}
