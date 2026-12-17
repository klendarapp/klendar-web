/* Panel del negocio: «Dar en el momento» (migración 20261228100000). Lo
 * mismo que en la app (`SpotGiveScreen`), desde «Validar códigos».
 *
 * Cualquiera del equipo elige qué da (sellos de una tarjeta, un uso de un
 * bono que el cliente ya tiene o «algo del momento», un texto libre) y
 * enseña un QR del negocio que cambia cada 30 segundos y vale 1 minuto
 * (`klendar.app/m/<clave>.<ventana>.<firma>`; la firma HMAC-SHA256 se
 * calcula aquí con el secreto que da `spot_give_start`, como el QR de
 * cliente). El cliente lo escanea y lo acepta; aquí se ve en directo quién lo
 * ha recibido (`spot_give_status` cada 3 s). Se deja abierto para varias
 * personas hasta «Terminar» (como mucho 3 horas); irse de la pantalla
 * también lo cierra.
 *
 * Personal de verdad (migración 20261241100000): tope opcional de personas
 * («Para 1 persona» … «Para 20 personas»; al llegar, se cierra solo) y se
 * cierra solo si nadie lo usa en 10 minutos. Por qué se ha cerrado lo dice
 * `spot_give_status.closed_reason` (`full`, `idle`, `expired`, `ended`).
 *
 * Con el negocio parado (bloqueado o en pausa): usos de un bono que la
 * gente ya tiene, sí (prometidos); sellos nuevos (Fidelizar, bloqueado) y
 * «algo del momento», no (Iván, 2026-10-22). Como la app y la base.
 *
 * Va después de panel.js y usa lo suyo (`PAGES`, `rpc`, `BIZ`, `esc`, `ms`,
 * `bi`, `toast`, `helpBox`, `friendly`). Comparten ámbito: los nombres de
 * aquí empiezan por `momento`.
 */
'use strict';

const MOMENTO_ERR = {
  card_gone: 'Esa tarjeta de sellos ya no está activa.',
  bad_amount: 'De 1 a 5 sellos.',
  pass_type_not_found: 'Ese bono ya no está.',
  business_blocked: 'Tu negocio está parado: ahora solo puedes dar usos de bonos que la gente ya tiene.',
  bad_gift: 'Escribe qué das (de 2 a 60 caracteres).',
  bad_kind: 'Elige qué das.',
  offensive_text: 'Ese texto no se puede usar. Cámbialo.',
  not_allowed: 'En Klendar no se pueden dar apuestas ni juegos de azar.',
  business_inactive: 'Tu negocio no está activo.',
  rate_limited: 'Vas muy rápido. Espera un momento y vuelve a probar.',
  account_suspended: 'Tu cuenta está suspendida.',
  not_authorized: 'No tienes permiso para esto. Pídeselo a quien lleve el negocio.',
  bad_max_people: 'Elige para cuántas personas (de 1 a 20) o «Sin tope».',
  // Puntos (panel/puntos.js).
  points_off: 'El programa de puntos no está encendido.',
  points_mode: 'Con puntos por reserva no se dan puntos en el momento: se suman al validar la reserva.',
  bad_points_amount: 'Escribe el importe (de 1 a 300 €).',
  // «Deshacer» unos puntos dados (PEQ2 · A-118; `undo_points_receipt`).
  undo_too_late: 'Ya no se puede deshacer: han pasado más de 10 minutos.',
  already_undone: 'Ya estaban deshechos.',
  not_found: 'Solo pueden deshacerlo quien dio los puntos o un encargado, y solo los de «Dar en el momento» o del QR del local.',
  not_undoable: 'Solo pueden deshacerlo quien dio los puntos o un encargado, y solo los de «Dar en el momento» o del QR del local.',
};
/** Por qué se ha cerrado el QR (`closed_reason`), dicho al equipo. */
const MOMENTO_CERRADO = {
  full: 'Ya lo han recibido todos',
  idle: 'Se ha cerrado: 10 minutos sin usarse',
  expired: 'Se ha cerrado: llevaba 3 horas abierto',
};
/** «Para 1 persona», «Para 5 personas». */
const momentoParaN = (n) => (n === 1 ? 'Para 1 persona' : `Para ${n} personas`);
const momentoError = (code) => I18N.t(MOMENTO_ERR[code] || friendly(code));

/** HMAC-SHA256(secreto, texto) en hexadecimal. */
async function momentoFirma(secreto, texto) {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(texto)));
  return [...s].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Lo que da el QR, dicho al cliente (es quien mira la pantalla). */
const momentoQue = (s) => (s.kind === 'stamps'
  ? (s.stamps === 1 ? `1 sello en ${s.label}` : `${s.stamps} sellos en ${s.label}`)
  : s.kind === 'pass_use' ? `1 uso de tu bono «${s.label}»`
    : s.kind === 'points' ? (Number(s.points) === 1 ? '1 punto' : `${s.points} puntos`) : s.label);

/** Cuántas personas tienen ese bono con usos (como la app: «2 personas lo tienen»). */
const momentoTienen = (n) => {
  const k = Number(n) || 0;
  return k === 0 ? bi('Nadie lo tiene ahora', 'Nobody has it right now')
    : k === 1 ? bi('1 persona lo tiene', '1 person has it')
      : bi(`${k} personas lo tienen`, `${k} people have it`);
};

/** ¿Es el QR de «Dar en el momento»? (lo escanea el cliente, no el equipo). */
const momentoEsQr = (raw) => /\/m\/[0-9a-f]{16}\.[0-9]{1,12}\.[0-9a-f]{12}/i.test(String(raw || ''));

/** Los relojes del QR abierto (uno a la vez). */
let MOMENTO_RELOJ = null;
let MOMENTO_SONDEO = null;
const momentoPara = () => {
  clearInterval(MOMENTO_RELOJ); MOMENTO_RELOJ = null;
  clearInterval(MOMENTO_SONDEO); MOMENTO_SONDEO = null;
};

PAGES.momento = async (v) => {
  momentoPara();
  const o = await rpc('spot_give_options', { p_business: BIZ.id });
  if (o?.ok === false) { v.innerHTML = `<div class="card"><p>${esc(momentoError(o.error))}</p></div>`; return; }
  const cards = o.cards || [];
  const passes = o.passes || [];
  const bloq = o.blocked === true;
  // Puntos (§4zzz-puntos): solo con el programa encendido y por gasto o
  // por visita (`spot_give_options` lo dice en `points`).
  const pts = o.points && o.points.earn_mode !== 'attended' ? o.points : null;
  // «Algo del momento», solo propietario y encargados (`can_gift`; sin el
  // campo, la base de antes: sí), como la app (revisión general 3, P-6).
  const regalo = o.can_gift !== false;
  const primero = cards.length && !bloq ? 'stamps' : passes.length ? 'pass_use' : bloq || !regalo ? '' : 'gift';
  const radio = (k, texto, ok, nota) => `<label class="opcion"><input type="radio" name="kind" value="${k}" ${k === primero ? 'checked' : ''} ${ok ? '' : 'disabled'}><span>${esc(texto)}${nota ? `<br><small class="muted">${esc(nota)}</small>` : ''}</span></label>`;
  v.innerHTML = `
    <div class="page-head"><h1>Dar en el momento</h1></div>
    <p class="muted"><a class="link" href="/panel/validar">← Validar códigos</a></p>
    <form class="card momento-form" id="momentoForm">
      <fieldset class="f full"><legend>¿Qué das?</legend>
        ${bloq ? `<p class="hint">${esc('Con el negocio parado solo puedes dar usos de bonos que la gente ya tiene: los sellos nuevos y «algo del momento» vuelven cuando se reactive.')}</p>` : ''}
        ${radio('stamps', 'Sellos', cards.length > 0 && !bloq, cards.length ? '' : 'No tienes tarjetas de sellos activas.')}
        ${radio('pass_use', 'Un uso de un bono', passes.length > 0, passes.length ? '' : 'No tienes bonos.')}
        ${pts ? radio('points', 'Puntos', !bloq, '') : ''}
        ${radio('gift', 'Algo del momento', !bloq && regalo, regalo ? '' : '«Algo del momento» lo dan el propietario y los encargados.')}
      </fieldset>
      <div data-para="stamps" hidden>
        <label class="f"><span>¿De qué tarjeta?</span><select name="card">${cards.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} · ${esc(`Premio: ${c.reward}`)}</option>`).join('')}</select></label>
        ${Contador.html({ name: 'stamps', etiqueta: I18N.t('¿Cuántos?'), valor: 1, min: 1, max: 5,
    texto: (n) => (n === 1 ? bi('1 sello', '1 stamp') : bi(`${n} sellos`, `${n} stamps`)) })}
      </div>
      <div data-para="pass_use" hidden>
        <label class="f"><span>¿De qué bono?</span><select name="pass">${passes.map((p) => `<option value="${esc(p.id)}">${esc(p.name)} · ${esc(momentoTienen(p.active))}</option>`).join('')}</select></label>
        <p class="hint">Para cuando no puedes escanear su QR de cliente (lo normal): el cliente escanea tu QR y se descuenta un uso del bono que ya tiene.</p>
      </div>
      ${pts ? `<div data-para="points" hidden>
        ${pts.earn_mode === 'euro' ? `<label class="f"><span>${esc(I18N.t('Importe del ticket'))}</span>
          <span class="ticket-fila"><input name="importe" inputmode="decimal" autocomplete="off" placeholder="12,50"><span aria-hidden="true">€</span></span></label>
        <p class="hint">${esc(bi(`${Number(pts.earn_points) === 1 ? '1 punto' : `${pts.earn_points} puntos`} por euro (euros enteros, hacia abajo: 12,90 € son 12 €). Para una persona.`,
    `${Number(pts.earn_points) === 1 ? '1 point' : `${pts.earn_points} points`} per euro (whole euros, rounded down: €12.90 counts as €12). For one person.`))}</p>`
    : `<p class="hint">${esc(bi(`${Number(pts.earn_points) === 1 ? '1 punto' : `${pts.earn_points} puntos`} por visita, como mucho una al día por persona.`,
      `${Number(pts.earn_points) === 1 ? '1 point' : `${pts.earn_points} points`} per visit, at most one a day per person.`))}</p>`}
      </div>` : ''}
      <div data-para="gift" hidden>
        <label class="f"><span>Qué das</span><input name="gift" maxlength="60" placeholder="Chupito de la casa, 10 % en tu cuenta, Postre invitado…" autocomplete="off"></label>
        ${(o.recent_gifts || []).length ? `<p class="hint">Lo último que has dado</p>
          <div class="momento-recientes">${o.recent_gifts.map((g) => `<button type="button" class="pill" data-reciente="${esc(g)}">${esc(g)}</button>`).join('')}</div>` : ''}
      </div>
      ${Deslizador.html({
    name: 'max_people', etiqueta: I18N.t('¿Para cuántas personas?'), valor: 1, min: 1, max: 20,
    texto: (n) => I18N.t(momentoParaN(n)),
    sin: { etiqueta: I18N.t('Sin tope de personas'), valor: I18N.t('Sin tope'), defecto: 10 },
  })}
      <p class="hint">Al llegar a ese número, el QR se cierra solo.</p>
      <p class="hint">El cliente escanea el QR con la app o con la cámara del móvil y lo acepta. Una vez por persona; como mucho 5 al día en tu negocio.</p>
      <button class="btn primary grande" type="submit" ${primero ? '' : 'disabled'}>${ms('qr_code_2')}Enseñar el QR</button>
    </form>`;
  const form = $('#momentoForm', v);
  const muestra = () => {
    const k = form.elements.kind.value;
    $$('[data-para]', form).forEach((d) => { d.hidden = d.dataset.para !== k; });
    // Puntos por gasto: una persona (el importe es suyo).
    const unaSola = k === 'points' && pts?.earn_mode === 'euro';
    const desl = form.elements.max_people?.closest('.f, .deslizador, fieldset');
    if (desl) desl.hidden = unaSola;
  };
  form.addEventListener('change', muestra);
  muestra();
  $$('[data-reciente]', form).forEach((b) => { b.onclick = () => { form.elements.gift.value = b.dataset.reciente; }; });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const k = form.elements.kind.value;
    if (!k) return;
    const gift = (form.elements.gift?.value || '').trim();
    if (k === 'gift' && (gift.length < 2 || gift.length > 60)) { toast(momentoError('bad_gift'), true); return; }
    const euro = k === 'points' && pts?.earn_mode === 'euro';
    const importe = euro ? centimosTicket(form.elements.importe.value) : null;
    // De 1 a 300 € (A-118; prod sin la migración aún admite hasta 1.000 €).
    if (euro && (importe == null || importe < 100 || importe > 30000)) { toast(momentoError('bad_points_amount'), true); return; }
    if (!window.crypto?.subtle) { toast(I18N.t('Este navegador no puede enseñar el QR. Ábrelo en la app de Klendar o en otro navegador.'), true); return; }
    const boton = $('button[type=submit]', form);
    boton.disabled = true;
    try {
      const args = {
        p_business: BIZ.id,
        p_kind: k,
        p_card: k === 'stamps' ? form.elements.card.value : null,
        p_stamps: k === 'stamps' ? Number(form.elements.stamps.value) : null,
        p_pass_type: k === 'pass_use' ? form.elements.pass.value : null,
        p_gift: k === 'gift' ? gift : null,
        // Vacío = sin tope (null, como la app).
        p_max_people: form.elements.max_people.value ? Number(form.elements.max_people.value) : null,
      };
      const donde = await momentoDonde();
      const s = k === 'points'
        ? await rpc('spot_give_points_start', {
          p_business: BIZ.id, p_amount_cents: importe, p_max_people: euro ? 1 : args.p_max_people, ...(donde || {}),
        })
        : await momentoEmpieza(args, donde);
      if (s?.ok === false) {
        toast(momentoError(k === 'points' && s.error === 'bad_amount' ? 'bad_points_amount' : s.error), true);
        boton.disabled = false;
        return;
      }
      momentoQr(v, s);
    } catch (err) {
      toast(friendly(err.message), true);
      boton.disabled = false;
    }
  };
};

/**
 * Dónde se abre el QR (A42), solo si el navegador ya tenía permiso de
 * ubicación (nunca se pide aquí): así vale también lejos del local, en una
 * feria. Sin permiso, sin GPS o tardando más de 2 s, null.
 */
async function momentoDonde() {
  try {
    const p = await navigator.permissions?.query({ name: 'geolocation' });
    if (p?.state !== 'granted' || !navigator.geolocation) return null;
    return await new Promise((ok) => {
      const fin = setTimeout(() => ok(null), 2500);
      navigator.geolocation.getCurrentPosition(
        (pos) => { clearTimeout(fin); ok({ p_lat: pos.coords.latitude, p_lng: pos.coords.longitude, p_accuracy: pos.coords.accuracy }); },
        () => { clearTimeout(fin); ok(null); },
        { timeout: 2000, maximumAge: 60000 },
      );
    });
  } catch {
    return null;
  }
}

/** `spot_give_start` con dónde se abre; contra una base sin eso (migración
 *  20261297900000 de la app), otra vez sin él. */
async function momentoEmpieza(args, donde) {
  if (donde) {
    try {
      return await rpc('spot_give_start', { ...args, ...donde });
    } catch (e) {
      if (!/Could not find the function|PGRST202/i.test(String(e?.clave || ''))) throw e;
    }
  }
  return rpc('spot_give_start', args);
}

/** El QR abierto: lo que se da, el QR que cambia y quién lo ha recibido. */
function momentoQr(v, s) {
  momentoPara();
  const desfase = Number(s.now || 0) - Math.floor(Date.now() / 1000);
  const paso = Number(s.step || 30);
  const cierra = new Date(s.expires_at).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit', timeZone: TZ });
  v.innerHTML = `
    <div class="page-head"><h1>Dar en el momento</h1></div>
    <div class="card momento-qr">
      <p class="muted">${esc(`${s.business?.name || BIZ.name} te da:`)}</p>
      <h2 class="momento-que">${esc(momentoQue(s))}</h2>
      <div class="momento-caja" id="momentoCaja" role="img" aria-label="QR"></div>
      <p class="muted" id="momentoCambia" aria-hidden="true"></p>
      <p class="muted" id="momentoAyuda">Escanéalo con la app de Klendar o con la cámara del móvil</p>
      <p class="momento-cuantos" id="momentoCuantos" aria-live="polite"></p>
      <p class="muted" id="momentoSolo">Si nadie lo usa en 10 minutos, se cierra solo.</p>
      <ul class="momento-lista" id="momentoLista"></ul>
      <button class="btn grande" type="button" id="momentoFin">Terminar</button>
      <p class="muted" id="momentoCierra">${esc(`Se cierra solo a las ${cierra}`)}</p>
    </div>`;
  I18N.translate(v);
  let vista = -1;
  let cuantos = 0;
  let abierto = true;
  const caja = $('#momentoCaja', v);
  const fuera = () => !document.contains(caja);
  const cerrar = (seguro) => {
    momentoPara();
    if (abierto && seguro) rpc('spot_give_end', { p_session: s.id }).catch(() => {});
    abierto = false;
  };
  const tick = async () => {
    // Al irse de la pantalla, el QR se cierra: nadie más puede usarlo.
    if (fuera()) { cerrar(true); return; }
    const ahora = Math.floor(Date.now() / 1000) + desfase;
    const w = Math.floor(ahora / paso);
    $('#momentoCambia', v).textContent = I18N.t(`Cambia en ${paso - (ahora % paso)} s: una captura no sirve`);
    if (w === vista) return;
    vista = w;
    const firma = (await momentoFirma(s.secret, `${s.key}.${w}`)).slice(0, 12);
    const qr = window.qrcode(0, 'M');
    qr.addData(`https://klendar.app/m/${s.key}.${w}.${firma}`);
    qr.make();
    caja.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  };
  const tope = Number(s.max_people) || null;
  // La lista se repinta cada 3 s: solo si ha cambiado (si no, el foco de
  // «Deshacer» se perdía con el teclado o el lector de pantalla).
  let listaAntes = '';
  const pintaEstado = (st) => {
    const n = Number(st.count || 0);
    const max = Number(st.max_people ?? tope) || null;
    // Con tope, cuántos de cuántos («1 de 2 lo han recibido»).
    $('#momentoCuantos', v).textContent = max ? `${n} de ${max} lo han recibido`
      : n === 0 ? 'Nadie lo ha recibido todavía'
        : n === 1 ? '1 persona lo ha recibido' : `${n} personas lo han recibido`;
    // Puntos (PEQ2 · A-118): «Deshacer» 10 minutos, a quien los dio o a quien
    // gestiona (lo dice `undo_until`; una base sin la migración no lo manda).
    const ahoraMs = Date.now();
    const lista = (st.receipts || []).slice(0, 12).map((r) => `<li>${ms('check_circle')}<span>${esc(`${r.name || 'Alguien'} lo ha recibido`)}</span><small class="muted">${esc(new Date(r.at).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit', timeZone: TZ }))}</small>${
      r.undone ? `<small class="muted">${esc('Deshechos')}</small>`
        : r.undo_until && new Date(r.undo_until).getTime() > ahoraMs ? `<button class="btn sm ghost" type="button" data-deshacer="${esc(r.id)}" aria-label="${esc(`Deshacer los puntos de ${r.name || 'Alguien'}`)}">${esc('Deshacer')}</button>` : ''}</li>`).join('');
    if (lista !== listaAntes) {
      listaAntes = lista;
      $('#momentoLista', v).innerHTML = lista;
      I18N.translate($('#momentoLista', v));
    }
    I18N.translate($('#momentoCuantos', v));
    if (n > cuantos && navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(120);
    cuantos = n;
    if (st.live === false) {
      cerrar(false);
      // Por qué: lleno, 10 minutos sin usarse, 3 horas o «Terminar».
      const porQue = MOMENTO_CERRADO[st.closed_reason] || 'Este QR ya no vale';
      caja.innerHTML = `<p class="momento-fin">${ms(st.closed_reason === 'full' ? 'check_circle' : 'timer_off')}${esc(I18N.t(porQue))}</p>`;
      $('#momentoCambia', v).textContent = '';
      $('#momentoAyuda', v).hidden = true;
      $('#momentoSolo', v).hidden = true;
      $('#momentoCierra', v).hidden = true;
      const b = $('#momentoFin', v);
      b.textContent = I18N.t('Dar otra cosa');
      b.onclick = () => PAGES.momento(v).then(() => I18N.translate(v));
    }
  };
  const sondea = async () => {
    if (fuera()) { cerrar(true); return; }
    try {
      const st = await rpc('spot_give_status', { p_session: s.id });
      if (st?.ok !== false && !fuera()) pintaEstado(st);
    } catch { /* sin red un momento: en 3 s otra vez */ }
  };
  pintaEstado({ count: 0, receipts: [], live: true, max_people: tope });
  // «Deshacer» unos puntos dados por error (PEQ2 · A-118).
  $('#momentoLista', v).onclick = async (e) => {
    const b = e.target.closest('[data-deshacer]');
    if (!b || b.disabled) return;
    const ok = await confirmDlg(I18N.t('¿Deshacer estos puntos?'),
      esc(I18N.t('Se le restan a la persona. Si ya los ha cambiado por un premio que aún no ha usado, el premio se anula y se le avisa. Solo se puede una vez y durante 10 minutos.')),
      { submit: I18N.t('Sí, deshacer') });
    if (!ok) return;
    b.disabled = true;
    try {
      const r = await rpc('undo_points_receipt', { p_receipt: b.dataset.deshacer });
      if (r?.ok === false) toast(momentoError(r.error), true);
      else toast(I18N.t('Puntos deshechos.'));
    } catch (err) {
      toast(friendly(err.message), true);
    }
    b.disabled = false;
    // Cerrado o no, la lista al día.
    try {
      const st = await rpc('spot_give_status', { p_session: s.id });
      if (st?.ok !== false && !fuera()) pintaEstado(st);
    } catch { /* sin red: se queda como estaba */ }
  };
  $('#momentoFin', v).onclick = async () => {
    cerrar(true);
    toast(cuantos === 0 ? 'Nadie lo ha recibido todavía' : cuantos === 1 ? '1 persona lo ha recibido' : `${cuantos} personas lo han recibido`);
    await PAGES.momento(v);
    I18N.translate(v);
  };
  MOMENTO_RELOJ = setInterval(tick, 1000);
  MOMENTO_SONDEO = setInterval(sondea, 3000);
  tick();
}
