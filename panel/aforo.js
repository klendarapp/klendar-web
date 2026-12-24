/* Panel del negocio: «Aforo en directo» (migración 20261234100000 de la app).
 * Lo mismo que la app:
 *
 * - /panel/aforo: la pantalla de la puerta. La cifra grande («86 / 120») y el
 *   nivel del contador, dos botones enormes e iguales (−1 y +1, en tinta),
 *   lo que ve la gente en la ficha, «Esta noche…», cuántas personas esperan
 *   que haya sitio, los eventos de hoy y «Poner a 0». Cualquiera del equipo
 *   (también un empleado, varios a la vez: se pone al día cada 4 s mientras
 *   está abierta y la pestaña se ve).
 * - /panel/aforo/ajustes: activar, aforo máximo, porcentajes y «Enseñar en mi
 *   ficha si hay sitio» (encendido de serie; apagado, el contador es solo del
 *   equipo y la base no enseña nada fuera). Propietario o encargado; un
 *   empleado va a la puerta.
 * - «¿Has abierto hoy?» (migración 20261259100000): si se cuenta con el local
 *   cerrado en Klendar, la puerta lo pregunta una vez, debajo de los botones
 *   (`open_ask`): al propietario o encargado, «Sí, he abierto»
 *   (`capacity_open_today`) y «Ahora no»; al empleado, que se lo diga a ellos
 *   y «Entendido» (`capacity_open_later`). Nunca se marca abierto sin
 *   preguntar.
 * - En «Cifras»: «Aforo · A qué hora se llenó» (`aforoCifras`).
 *
 * Cada toque cuenta al momento en pantalla y se manda agrupado (la suma de
 * los toques seguidos, hasta ±50) con su identificador (`p_op`): si la red
 * falla se reenvía con el mismo, y la base no lo cuenta dos veces. Un
 * segundo toque del mismo botón a menos de 120 ms no cuenta (dedo que
 * rebota).
 *
 * Va después de panel.js y herramientas.js y usa lo suyo (`PAGES`, `rpc`,
 * `sb`, `BIZ`, `TZ`, `LOC`, `esc`, `bi`, `toast`, `friendly`, `gestiona`,
 * `confirmDlg`, `route`, `fmtNum`, `SVG`, `icono`, `cifrasPlegar`). Comparten
 * ámbito: los nombres de aquí empiezan por `afd` (y `aforoCifras`).
 */
'use strict';

Object.assign(SVG, {
  // tune (ajustes del aforo).
  ajustesAforo: 'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z',
});

const AFD_DOBLE_MS = 120;
const AFD_SONDEO_MS = 4000;
const AFD_AGRUPA_MS = 350;

const afdHora = (iso, tz = TZ) => (iso ? new Date(iso).toLocaleTimeString(LOC(), { hour: 'numeric', minute: '2-digit', timeZone: tz }) : '');
const afdNivelDe = (n, st) => {
  const max = Number(st?.max) || 0;
  if (max <= 0) return null;
  const casi = Number(st.almost_pct) || 70;
  const lleno = Number(st.full_pct) || 95;
  return n * 100 < max * casi ? 'quiet' : n * 100 < max * lleno ? 'lively' : 'full';
};
const afdNivel = (l) => (l && window.KlendarMarcas ? window.KlendarMarcas.nivel(l, I18N.lang) : '');
const afdUuid = () => (crypto.randomUUID ? crypto.randomUUID()
  : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));

// ── Lo que la puerta aún no ha mandado (revisión 3-12, A51) ─────────────────
// Antes vivía en la pantalla: si se salía sin red, los +1 y −1 sin enviar se
// perdían sin avisar y la cifra quedaba mal. Ahora se guardan en el navegador
// (por local, `localStorage`) y se mandan solos en cuanto vuelve la red, con
// la puerta abierta o no (y al volver a abrir el panel). Lo de hace más de 6 h
// ya no es de esta noche: se tira. Igual que la app (`CapacityOutbox`).
const AFD_BANDEJA = 'klendar.aforo.pendiente';
const AFD_EDAD_MS = 6 * 3600 * 1000;
const afdCola = (() => {
  let m = {};
  try { m = JSON.parse(localStorage.getItem(AFD_BANDEJA) || '{}') || {}; } catch { m = {}; }
  for (const [k, x] of Object.entries(m)) {
    const falta = x ? (x.vuelo ? Number(x.vuelo.d) || 0 : 0) + (Number(x.pend) || 0) : 0;
    if (!falta || !(Date.now() - (Number(x.t) || 0) < AFD_EDAD_MS)) delete m[k];
  }
  return m;
})();
const afdGuardaCola = () => {
  for (const [k, x] of Object.entries(afdCola)) if (!x.vuelo && !x.pend) delete afdCola[k];
  try {
    if (Object.keys(afdCola).length) localStorage.setItem(AFD_BANDEJA, JSON.stringify(afdCola));
    else localStorage.removeItem(AFD_BANDEJA);
  } catch { /* sin almacenamiento: como antes, solo en memoria */ }
};
/** Cuántos toques de `biz` faltan por llegar a la base. */
const afdFaltan = (biz) => {
  const x = afdCola[biz];
  return x ? (x.vuelo ? x.vuelo.d : 0) + x.pend : 0;
};
/** Un toque más de `biz` (cuenta al momento; sale agrupado). */
const afdSuma = (biz, d) => {
  const x = afdCola[biz] || (afdCola[biz] = { vuelo: null, pend: 0, t: Date.now() });
  x.pend += d;
  afdGuardaCola();
};
/** «Poner a 0»: lo que no había salido ya no cuenta. */
const afdVacia = (biz) => { delete afdCola[biz]; afdGuardaCola(); };
/** La puerta abierta de cada local escucha aquí: `{ st }` (lo que dice la
 * base), `{ sinRed }` o `{ error }` (rechazado: esos toques se tiran). */
const afdOyentes = {};
const afdAvisa = (biz, ev) => { const f = afdOyentes[biz]; if (f) f(ev); };
const afdEnviando = new Set();
/** Sin sesión todavía (al abrir el panel) no es un «no»: se reintenta. */
const afdEsperable = (err) => !err.code || /not_authenticated|JWT/i.test(String(err.message || ''));
/** Manda lo pendiente de `biz`, de 50 en 50 como mucho, con su `p_op` (un
 * reintento con el mismo no cuenta dos veces). Sin red, insiste solo (de 2 s,
 * doblando, hasta 10 s). */
async function afdManda(biz) {
  if (afdEnviando.has(biz)) return;
  afdEnviando.add(biz);
  let espera = 2000;
  try {
    for (;;) {
      const x = afdCola[biz];
      if (!x) break;
      if (!x.vuelo) {
        if (!x.pend) break;
        const d = Math.max(-50, Math.min(50, x.pend));
        x.pend -= d;
        x.vuelo = { op: afdUuid(), d };
        afdGuardaCola();
      }
      const { op, d } = x.vuelo;
      let res;
      try { res = await sb.rpc('capacity_bump', { p_business: biz, p_delta: d, p_op: op }); } catch (e) { res = { error: { message: String(e?.message || e) } }; }
      const err = res?.error;
      if (err && afdEsperable(err)) {
        afdAvisa(biz, { sinRed: true });
        await new Promise((r) => { setTimeout(r, espera); });
        espera = Math.min(espera * 2, 10000);
        continue;
      }
      espera = 2000;
      if (err) {
        // La base lo ha rechazado (apagado, demasiado rápido…): se tira.
        afdVacia(biz);
        afdAvisa(biz, { error: err });
        break;
      }
      const y = afdCola[biz];
      if (y && y.vuelo && y.vuelo.op === op) { y.vuelo = null; if (y.pend) y.t = Date.now(); }
      afdGuardaCola();
      afdAvisa(biz, { st: res.data });
    }
  } finally { afdEnviando.delete(biz); }
}
/** Todo lo pendiente, de todos los locales: al volver la red y, mientras
 * quede algo, cada minuto (también sin la puerta abierta). */
const afdMandaTodo = () => {
  if (typeof BIZ === 'undefined' || !BIZ) return; // el panel aún no ha entrado
  Object.keys(afdCola).forEach((biz) => { afdManda(biz); });
};
window.addEventListener('online', afdMandaTodo);
setInterval(() => { if (Object.keys(afdCola).length) afdMandaTodo(); }, 60000);
setTimeout(afdMandaTodo, 3000);

/** «Sin conexión: 6 sin enviar…» debajo de los botones. */
const afdSinRedTxt = (n) => (n > 0
  ? (n === 1
    ? bi('Sin conexión: 1 toque sin enviar. Se manda solo en cuanto vuelva la red, aunque salgas de aquí.', 'Offline: 1 tap not sent yet. It’ll go by itself when you’re back online, even if you leave this screen.')
    : bi('Sin conexión: {n} toques sin enviar. Se mandan solos en cuanto vuelva la red, aunque salgas de aquí.', 'Offline: {n} taps not sent yet. They’ll go by themselves when you’re back online, even if you leave this screen.').replace('{n}', fmtNum(n)))
  : bi('Sin conexión: lo mandamos en cuanto vuelva.', 'No connection: we’ll send it as soon as it’s back.'));

/** Por qué no ha ido, dicho para el negocio. */
function afdError(msg) {
  const m = String(msg || '');
  if (m.includes('capacity_disabled')) return bi('El aforo en directo está apagado.', 'Live capacity is off.');
  if (m.includes('invalid_max')) return bi('Pon un aforo máximo entre 1 y 100.000 personas.', 'Enter a maximum capacity between 1 and 100,000 people.');
  if (m.includes('invalid_pct')) return bi('«Casi lleno» va del 10 al 95 % y «Lleno», al menos 5 puntos más, hasta el 100 %.', '“Nearly full” goes from 10 to 95% and “Full” at least 5 points higher, up to 100%.');
  if (m.includes('organizer')) return bi('Sin local fijo no hay aforo que contar.', 'Without a fixed venue there’s nothing to count.');
  if (m.includes('cannot_open')) return bi('Ahora no se puede marcar abierto: revisa tu horario o «Días cerrados».', 'It can’t be marked open right now: check your opening hours or “Closed days”.');
  if (m.includes('forbidden')) return friendly('not_authorized');
  return friendly(m);
}

/** Lo que dice la puerta debajo de los botones (lo que ve la gente, esta
 * noche, quién espera y los eventos de hoy). */
function afdLineas(st) {
  const lineas = [];
  // Lo que ve la gente en la ficha.
  let ficha = '';
  let volver = false;
  if (st.show_public === false) ficha = bi('Tu ficha no lo enseña: lo cuentas solo para tu equipo.', 'Your page doesn’t show it: you count only for your team.');
  else if (!st.crowd_enabled) ficha = bi('«¿Hay sitio ahora?» está apagado: tu ficha no lo enseña.', '“Room right now?” is off: your page doesn’t show it.');
  else if (!st.open_now) ficha = bi('Ahora estás cerrado: tu ficha no lo enseña.', 'You’re closed now: your page doesn’t show it.');
  else if (st.shown_source === 'manual' && st.shown_level) {
    const nivel = afdNivel(st.shown_level);
    ficha = st.manual_until
      ? bi(`Marcado a mano: ${nivel} · vuelve al contador a las ${afdHora(st.manual_until)}`, `Set by hand: ${nivel} · back to the counter at ${afdHora(st.manual_until)}`)
      : bi(`Marcado a mano: ${nivel}`, `Set by hand: ${nivel}`);
    volver = true;
  } else if (st.shown_level) ficha = bi(`En tu ficha: ${afdNivel(st.shown_level)}`, `On your page: ${afdNivel(st.shown_level)}`);
  // C76 (R1): ya contó hoy, pero hace más de 2 h (la ficha deja de enseñarlo).
  else if ((Number(st.people) || 0) > 0 || Number(st.tonight?.peak) > 0) ficha = bi('Hace más de 2 h que no cuentas: tu ficha ya no dice si hay sitio.', 'You haven’t counted for over 2 h: your page no longer says if there’s room.');
  else ficha = bi('Aún no has contado hoy: tu ficha no dice nada.', 'You haven’t counted today: your page says nothing.');
  lineas.push(`<p class="afd-linea afd-ficha"><span>${esc(ficha)}</span>${volver
    ? ` <button type="button" class="linkbtn" id="afdVolver">${esc(bi('Volver al contador', 'Back to the counter'))}</button>` : ''}</p>`);
  // Esta noche: el máximo y, si llegó, cuándo se llenó.
  const n = st.tonight;
  if (n && Number(n.peak) > 0) {
    const max = bi(`Esta noche: máximo ${fmtNum(n.peak)} a las ${afdHora(n.peak_at)}`, `Tonight: peak of ${fmtNum(n.peak)} at ${afdHora(n.peak_at)}`);
    const lleno = n.full_at ? bi(` · lleno a las ${afdHora(n.full_at)}`, ` · full at ${afdHora(n.full_at)}`) : '';
    lineas.push(`<p class="afd-linea">${esc(max + lleno)}</p>`);
  }
  const esperan = Number(st.alerts_waiting) || 0;
  if (esperan > 0) {
    lineas.push(`<p class="afd-linea">${esc(esperan === 1
      ? bi('1 persona espera que haya sitio', '1 person is waiting for there to be room')
      : bi(`${fmtNum(esperan)} personas esperan que haya sitio`, `${fmtNum(esperan)} people are waiting for there to be room`))}</p>`);
  }
  const eventos = Array.isArray(st.events_today) ? st.events_today : [];
  for (const e of eventos) {
    const faltan = Number(e.waiting) || 0;
    const titulo = String(e.title || '');
    const hora = afdHora(e.event_at);
    lineas.push(`<p class="afd-linea">${esc(faltan > 0
      ? bi(`Hoy: «${titulo}» a las ${hora} · ${fmtNum(faltan)} con reserva por llegar`, `Today: “${titulo}” at ${hora} · ${fmtNum(faltan)} with a booking still to arrive`)
      : bi(`Hoy: «${titulo}» a las ${hora}`, `Today: “${titulo}” at ${hora}`))}</p>`);
  }
  if (eventos.length) lineas.push(`<p class="afd-linea muted">${esc(bi('El aforo no cierra las reservas del evento.', 'Capacity doesn’t close the event’s reservations.'))}</p>`);
  return lineas.join('');
}

// ── La puerta ───────────────────────────────────────────────────────────────
PAGES.aforo = async (v, param) => {
  if (param === 'ajustes') return afdAjustes(v);
  let st = await rpc('capacity_status', { p_business: BIZ.id });
  if (!st) throw new Error('not_authorized');
  if (st.organizer) { go('/panel/hoy', true); return; }
  const puedeAjustar = st.can_edit === true;
  if (!st.enabled || !(Number(st.max) > 0)) {
    // Apagado: la pantalla vacía de siempre, centrada y con salida.
    v.innerHTML = `<div class="page-head"><h1>${esc(bi('Aforo en directo', 'Live capacity'))}</h1></div>
      <section class="vacio"><h2>${esc(bi('El aforo en directo está apagado', 'Live capacity is off'))}</h2>
        <p>${esc(bi('Cuenta en la puerta con +1 y −1, y «¿Hay sitio ahora?» se pone solo. Por ejemplo: «32 de 60». Actívalo y pon cuántas personas caben.', 'Count at the door with +1 and −1, and “Room right now?” updates itself. For example: “32 of 60”. Turn it on and say how many people fit.'))}</p>
        <div class="vacio-botones">${puedeAjustar
    ? `<a class="btn primary" href="/panel/aforo/ajustes">${esc(bi('Activar', 'Turn on'))}</a>`
    : `<a class="btn" href="/panel/hoy">${esc(bi('Volver a Hoy', 'Back to Today'))}</a>`}</div>
        ${puedeAjustar ? '' : `<p class="muted">${esc(bi('Lo activa el propietario o un encargado.', 'The owner or a manager turns it on.'))}</p>`}</section>`;
    return;
  }

  v.innerHTML = `<div class="afd">
    <div class="page-head"><h1>${esc(bi('Aforo en directo', 'Live capacity'))}</h1><span class="spacer"></span>
      ${puedeAjustar ? `<a class="btn sm ghost" href="/panel/aforo/ajustes" aria-label="${esc(bi('Ajustes del aforo', 'Capacity settings'))}" title="${esc(bi('Ajustes del aforo', 'Capacity settings'))}">${icono('ajustesAforo')}<span class="afd-ajustes-txt">${esc(bi('Ajustes del aforo', 'Capacity settings'))}</span></a>` : ''}</div>
    <section class="afd-puerta" aria-labelledby="afdCifra">
      <p class="afd-cifra" id="afdCifra" aria-live="polite" aria-atomic="true"><b id="afdN"></b><span class="afd-max"> / ${esc(fmtNum(st.max))}</span></p>
      <p class="afd-nivel" id="afdNivel"></p>
      <div class="afd-botones">
        <button type="button" class="afd-btn" data-d="-1" aria-label="${esc(bi('Sale una persona (−1)', 'One person leaves (−1)'))}">−1</button>
        <button type="button" class="afd-btn" data-d="1" aria-label="${esc(bi('Entra una persona (+1)', 'One person comes in (+1)'))}">+1</button>
      </div>
      <p class="afd-red" id="afdRed" role="status" hidden>${esc(bi('Sin conexión: lo mandamos en cuanto vuelva.', 'No connection: we’ll send it as soon as it’s back.'))}</p>
      <div id="afdAbre"></div>
      <div class="afd-lineas" id="afdLineas"></div>
      <p class="afd-cero"><button type="button" class="linkbtn" id="afdCero">${esc(bi('Poner a 0', 'Set to 0'))}</button></p>
    </section>
    <div id="afdSitio" style="margin-top:14px"></div></div>`;
  // «¿Hay sitio ahora?» a mano (manda 30 minutos sobre el contador): aquí y
  // no en el resumen, donde ya no se repite con el aforo encendido.
  // Sin enseñarlo en la ficha, no hace falta.
  if (st.show_public !== false && typeof pintaAforo === 'function') pintaAforo($('#afdSitio', v), null, { enPuerta: true });

  // Lo que aún no ha confirmado la base (lo que está en camino y lo tocado
  // mientras tanto) está en la bandeja del local (`afdCola`, A51): sobrevive
  // a salir de aquí y a cerrar la pestaña.
  const biz = BIZ.id;
  let tAgrupa = null;
  const ultimo = { '1': 0, '-1': 0 };
  const visto = () => (Number(st.people) || 0) + afdFaltan(biz);
  const red = () => {
    const n = afdFaltan(biz);
    const p = $('#afdRed', v);
    if (!p) return;
    p.textContent = afdSinRedTxt(n);
  };

  const pinta = () => {
    const n = Math.max(0, visto());
    $('#afdN', v).textContent = fmtNum(n);
    $('#afdNivel', v).textContent = afdNivel(afdNivelDe(n, st));
    $('#afdLineas', v).innerHTML = afdLineas(st);
    pintaAbre();
    const volverBtn = $('#afdVolver', v);
    if (volverBtn) {
      volverBtn.onclick = async () => {
        if (volverBtn.disabled) return;
        volverBtn.disabled = true;
        try {
          await rpc('set_business_crowd', { p_business: BIZ.id, p_level: null });
          toast(bi('Vuelve el contador', 'Back to the counter'));
          await refresca(true);
        } catch (e) { toast(afdError(e.clave || e.message), true); volverBtn.disabled = false; }
      };
    }
  };

  // «¿Has abierto hoy?»: una vez, debajo de los botones (no los mueve).
  let contestando = false;
  const pintaAbre = () => {
    const caja = $('#afdAbre', v);
    const ask = st.open_ask;
    const clave = ask || '';
    if (caja.dataset.ask === clave) return;
    caja.dataset.ask = clave;
    if (!ask) { caja.innerHTML = ''; return; }
    const encargado = ask === 'manager';
    caja.innerHTML = `<section class="afd-abre" aria-labelledby="afdAbreT">
      <h2 id="afdAbreT">${esc(bi('¿Has abierto hoy?', 'Are you open today?'))}</h2>
      <p>${esc(encargado
    ? bi('En Klendar figuras cerrado. Si has abierto, tu ficha sale abierta hoy hasta tu hora de cierre (o hasta las 6:00).', 'On Klendar you show as closed. If you’re open, your page shows open today until your closing time (or until 6:00).')
    : bi('En Klendar figuras cerrado. Díselo a quien lleva el local: lo puede marcar abierto desde el aforo.', 'On Klendar you show as closed. Tell whoever runs the place: they can mark it open from live capacity.'))}</p>
      <div class="afd-abre-botones">${encargado
    ? `<button type="button" class="btn" data-abre="si">${esc(bi('Sí, he abierto', 'Yes, I’m open'))}</button><button type="button" class="btn" data-abre="no">${esc(bi('Ahora no', 'Not now'))}</button>`
    : `<button type="button" class="btn" data-abre="no">${esc(bi('Entendido', 'Got it'))}</button>`}</div></section>`;
    $$('[data-abre]', caja).forEach((b) => {
      b.onclick = async () => {
        if (contestando) return;
        contestando = true;
        $$('[data-abre]', caja).forEach((x) => { x.disabled = true; });
        const abre = b.dataset.abre === 'si';
        try {
          const nuevo = await rpc(abre ? 'capacity_open_today' : 'capacity_open_later', { p_business: BIZ.id });
          if (nuevo) st = nuevo;
          if (abre) toast(bi('Hecho: hoy sales abierto en Klendar.', 'Done: today you show as open on Klendar.'));
          pinta();
        } catch (e) {
          toast(afdError(e.clave || e.message), true);
          $$('[data-abre]', caja).forEach((x) => { x.disabled = false; });
        } finally { contestando = false; }
      };
    });
  };

  const refresca = async (forzar = false) => {
    if (!v.isConnected) return;
    if (!forzar && afdFaltan(biz)) return;
    try {
      const nuevo = await rpc('capacity_status', { p_business: BIZ.id });
      if (!v.isConnected || !nuevo) return;
      if (!nuevo.enabled) { route(); return; }
      if (!forzar && afdFaltan(biz)) return;
      st = nuevo;
      pinta();
    } catch { /* sin red: lo de antes; el siguiente sondeo lo vuelve a intentar */ }
  };

  // Lo que cuenta la bandeja de este local, mientras se ve la puerta.
  afdOyentes[biz] = (ev) => {
    if (!v.isConnected) { if (afdOyentes[biz]) delete afdOyentes[biz]; return; }
    if (ev.sinRed) { $('#afdRed', v).hidden = false; red(); return; }
    $('#afdRed', v).hidden = true;
    if (ev.error) {
      toast(afdError(ev.error.message), true);
      if (String(ev.error.message).includes('capacity_disabled')) { route(); return; }
      refresca(true);
      return;
    }
    if (ev.st) st = ev.st;
    pinta();
  };
  const manda = () => { clearTimeout(tAgrupa); tAgrupa = null; afdManda(biz); };

  $$('.afd-btn', v).forEach((b) => {
    b.addEventListener('click', () => {
      const d = Number(b.dataset.d);
      const ahora = performance.now();
      // Un dedo que rebota: el segundo toque del mismo botón no cuenta.
      if (ahora - ultimo[b.dataset.d] < AFD_DOBLE_MS) return;
      ultimo[b.dataset.d] = ahora;
      if (d < 0 && visto() <= 0) return;
      afdSuma(biz, d);
      pinta();
      if (!$('#afdRed', v).hidden) red();
      if (navigator.vibrate) { try { navigator.vibrate(15); } catch { /* sin vibración */ } }
      if (!afdEnviando.has(biz)) { clearTimeout(tAgrupa); tAgrupa = setTimeout(manda, AFD_AGRUPA_MS); }
    });
  });

  $('#afdCero', v).onclick = async () => {
    const si = await confirmDlg(bi('¿Poner el aforo a 0?', 'Set capacity to 0?'),
      esc(bi('Hazlo al cerrar. Al empezar otro día vuelve a 0 solo.', 'Do it when you close. It goes back to 0 by itself when a new day starts.')),
      { submit: bi('Poner a 0', 'Set to 0') });
    if (!si || !v.isConnected) return;
    clearTimeout(tAgrupa); tAgrupa = null;
    afdVacia(biz);
    try {
      const nuevo = await rpc('capacity_reset', { p_business: BIZ.id });
      if (nuevo) st = nuevo;
      pinta();
      toast(bi('Aforo a 0', 'Capacity set to 0'));
    } catch (e) { toast(afdError(e.clave || e.message), true); }
  };

  pinta();
  // Lo que quedó sin enviar la última vez (aquí o en otra pantalla): sale ya.
  if (afdFaltan(biz)) afdManda(biz);
  // Varios del equipo a la vez: cada 4 s mientras se ve; con la pestaña
  // escondida, nada; al volver, al momento.
  const sondeo = setInterval(() => {
    if (!v.isConnected) { clearInterval(sondeo); document.removeEventListener('visibilitychange', alVolver); return; }
    if (!document.hidden) refresca();
  }, AFD_SONDEO_MS);
  const alVolver = () => {
    if (!v.isConnected) { clearInterval(sondeo); document.removeEventListener('visibilitychange', alVolver); return; }
    if (!document.hidden) refresca();
  };
  document.addEventListener('visibilitychange', alVolver);
};

// ── Ajustes del aforo ───────────────────────────────────────────────────────
async function afdAjustes(v) {
  const st = await rpc('capacity_status', { p_business: BIZ.id });
  if (!st) throw new Error('not_authorized');
  if (st.organizer) { go('/panel/hoy', true); return; }
  if (!(st.can_edit === true)) { go('/panel/aforo', true); return; }
  const casiTxt = (n) => bi(`Por debajo del ${n} %, «Hay sitio».`, `Below ${n}%, “There’s room”.`);
  v.innerHTML = `
    <p class="crumbs"><a class="link" href="/panel/aforo">${esc(bi('Aforo en directo', 'Live capacity'))}</a></p>
    <div class="page-head"><h1>${esc(bi('Ajustes del aforo', 'Capacity settings'))}</h1></div>
    <form class="form afd-form" id="afdForm" novalidate>
      <label class="f full casilla"><input type="checkbox" name="on" ${st.enabled ? 'checked' : ''}>
        <span><b>${esc(bi('Aforo en directo', 'Live capacity'))}</b> <small class="muted">${esc(bi('Cuenta en la puerta con +1 y −1, y «¿Hay sitio ahora?» se pone solo.', 'Count at the door with +1 and −1, and “Room right now?” sets itself.'))}</small></span></label>
      <label class="f full casilla"><input type="checkbox" name="show" ${st.show_public === false ? '' : 'checked'}>
        <span><b>${esc(bi('Enseñar en mi ficha si hay sitio', 'Show on my page if there’s room'))}</b> <small class="muted" id="afdShowTxt"></small></span></label>
      ${Deslizador.html({
    name: 'max', etiqueta: bi('Aforo máximo', 'Maximum capacity'), valor: st.max ?? 120, min: 1, max: 100000, crecientes: true, hasta: 2000, clase: 'full',
    texto: (n) => (n === 1 ? bi('1 persona', '1 person') : bi(`${n} personas`, `${n} people`)),
  })}
      <small class="err-txt full" data-err="max" hidden></small>
      ${Deslizador.html({ name: 'almost', etiqueta: bi('Casi lleno desde', 'Nearly full from'), valor: st.almost_pct ?? 70, min: 10, max: 95, paso: 5, texto: (n) => fmtPct(n) })}
      ${Deslizador.html({ name: 'full', etiqueta: bi('Lleno desde', 'Full from'), valor: st.full_pct ?? 95, min: 15, max: 100, paso: 5, texto: (n) => fmtPct(n) })}
      <p class="hint full" id="afdCasiTxt">${esc(casiTxt(st.almost_pct ?? 70))}</p>
      <small class="err-txt full" data-err="pct" hidden></small>
      <p class="help full afd-aviso">${esc(bi('El aforo lo pones y lo cuentas tú, y tiene que ser real. Klendar no controla el aforo legal de tu local.', 'You set the capacity and you do the counting, and it has to be real. Klendar doesn’t check your venue’s legal capacity.'))}</p>
      <div class="full"><button type="submit" class="btn primary">${esc(bi('Guardar', 'Save'))}</button></div>
    </form>`;
  const f = $('#afdForm', v);
  const el = f.elements;
  const err = (k, txt) => { const s = $(`[data-err="${k}"]`, f); s.textContent = txt || ''; s.hidden = !txt; };
  // Contar sin enseñarlo: lo dice al momento.
  const showTxt = () => {
    $('#afdShowTxt', v).textContent = el.show.checked
      ? bi('Tu ficha, el mapa y la tele dicen «Hay sitio», «Casi lleno» o «Lleno» (nunca la cifra).', 'Your page, the map and the TV say “There’s room”, “Nearly full” or “Full” (never the number).')
      : bi('Solo lo ve tu equipo: tu ficha no dice si hay sitio y nadie puede pedir «Avísame cuando haya sitio». A quien ya lo hubiera pedido, se lo quitamos y se lo decimos.', 'Only your team sees it: your page doesn’t say if there’s room and nobody can ask “Tell me when there’s room”. If someone already had, we remove it and let them know.');
  };
  showTxt();
  el.show.addEventListener('change', showTxt);
  // «Casi lleno» manda: «Lleno» queda al menos 5 puntos por encima (como la app).
  const casi = () => {
    const n = Number(el.almost.value);
    if (!Number.isFinite(n) || n <= 0) return;
    $('#afdCasiTxt', v).textContent = casiTxt(n);
    if (Number(el.full.value) < n + 5) Deslizador.pon(el.full, Math.min(100, n + 5));
  };
  const almostDz = el.almost.closest('.dz');
  almostDz.addEventListener('input', casi);
  almostDz.addEventListener('change', casi);
  f.onsubmit = async (e) => {
    e.preventDefault();
    err('max', ''); err('pct', '');
    const on = el.on.checked;
    const maxTxt = String(el.max.value).trim();
    const max = maxTxt === '' ? null : Number(maxTxt);
    const casi = Number(el.almost.value);
    const lleno = Number(el.full.value);
    // Las mismas reglas que la base (y la app).
    if ((on && max == null) || (max != null && !(Number.isInteger(max) && max >= 1 && max <= 100000))) {
      err('max', afdError('invalid_max')); el.max.focus(); return;
    }
    if (!(Number.isInteger(casi) && casi >= 10 && casi <= 95 && Number.isInteger(lleno) && lleno >= casi + 5 && lleno <= 100)) {
      err('pct', afdError('invalid_pct')); el.almost.focus(); return;
    }
    try {
      await rpc('set_capacity_settings', { p_business: BIZ.id, p_enabled: on, p_max: max, p_almost: casi, p_full: lleno, p_show: el.show.checked });
      toast(bi('Guardado', 'Saved'));
      go(on ? '/panel/aforo' : '/panel/negocio/en-el-local');
    } catch (x) {
      const c = String(x.clave || x.message);
      if (c.includes('invalid_max')) err('max', afdError(c));
      else if (c.includes('invalid_pct')) err('pct', afdError(c));
      else toast(afdError(c), true);
    }
  };
}

// ── Cifras: «Aforo · A qué hora se llenó» ──────────────────────────────────
/** Las barras de una noche: un tramo de 15 min por barra (alto = el máximo
 * del tramo), en tinta, y el aforo máximo en discontinua. Solo números. */
function afdBarras(noche, tz) {
  const slots = Array.isArray(noche.slots) ? noche.slots : [];
  if (!slots.length) return '';
  const max = Number(noche.max) || 0;
  const tope = Math.max(1, max, ...slots.map((s) => Number(s.peak) || 0));
  const W = 320; const H = 120; const pie = 18;
  const ancho = W / slots.length;
  const alto = (n) => Math.round(((Number(n) || 0) / tope) * (H - 4));
  const barras = slots.map((s, i) => {
    const h = alto(s.peak);
    return `<rect x="${(i * ancho + ancho * 0.12).toFixed(1)}" y="${H - h}" width="${Math.max(1, ancho * 0.76).toFixed(1)}" height="${h}" rx="1.5"><title>${esc(`${afdHora(s.at, tz)} · ${fmtNum(Number(s.peak) || 0)}`)}</title></rect>`;
  }).join('');
  const linea = max > 0 ? `<line class="afd-tope" x1="0" x2="${W}" y1="${H - alto(max)}" y2="${H - alto(max)}"/>` : '';
  const marcas = [0, Math.floor((slots.length - 1) / 2), slots.length - 1]
    .filter((x, i, a) => a.indexOf(x) === i)
    .map((i) => `<text x="${Math.min(W - 2, Math.max(2, i * ancho + ancho / 2)).toFixed(1)}" y="${H + pie - 4}" text-anchor="${i === 0 ? 'start' : i === slots.length - 1 ? 'end' : 'middle'}">${esc(afdHora(slots[i].at, tz))}</text>`).join('');
  return `<svg class="afd-grafica" viewBox="0 0 ${W} ${H + pie}" role="img" aria-label="${esc(bi(`Cuánta gente había, cada 15 minutos. Aforo máximo: ${fmtNum(max)}`, `How many people there were, every 15 minutes. Maximum capacity: ${fmtNum(max)}`))}">${barras}${linea}${marcas}</svg>`;
}

async function aforoCifras(caja) {
  if (!caja) return;
  const s = await rpc('capacity_stats', { p_business: BIZ.id, p_days: 14 }).catch(() => null);
  if (!s || !caja.isConnected) return;
  const noches = Array.isArray(s.nights) ? s.nights : [];
  if (!s.enabled && !noches.length) return;
  const tz = s.time_zone || TZ;
  const dia = (d) => new Date(`${String(d).slice(0, 10)}T12:00:00Z`)
    .toLocaleDateString(LOC(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '');
  const resumen = (n) => bi(`Máximo: ${fmtNum(n.peak)} a las ${afdHora(n.peak_at, tz)}`, `Peak: ${fmtNum(n.peak)} at ${afdHora(n.peak_at, tz)}`);
  let elegida = 0;
  const detalle = (n) => `${afdBarras(n, tz)}
    <p class="afd-dato"><b>${esc(resumen(n))}</b></p>
    <p class="afd-dato">${esc(n.full_at ? bi(`Lleno a las ${afdHora(n.full_at, tz)}`, `Full at ${afdHora(n.full_at, tz)}`) : bi('No llegó a llenarse', 'It didn’t fill up'))}</p>
    ${n.almost_at ? `<p class="afd-dato muted">${esc(bi(`Casi lleno a las ${afdHora(n.almost_at, tz)}`, `Nearly full at ${afdHora(n.almost_at, tz)}`))}</p>` : ''}`;
  caja.innerHTML = `<div class="card afd-cifras" data-res="${esc(noches.length ? resumen(noches[0]) : bi('Aún no hay noches contadas.', 'No nights counted yet.'))}"><h2>${esc(bi('Aforo', 'Head count'))}</h2>
    <h3 class="afd-cifras-t">${esc(bi('A qué hora se llenó', 'What time it filled up'))}</h3>
    ${noches.length ? `<div class="afd-noches" role="group" aria-label="${esc(bi('Noches', 'Nights'))}">${noches.map((n, i) => `<button type="button" class="btn sm${i === 0 ? ' on' : ''}" data-noche="${i}" aria-pressed="${i === 0}">${esc(dia(n.day))}</button>`).join('')}</div>
      <div id="afdNoche">${detalle(noches[0])}</div>
      <p class="muted" style="margin:8px 0 0">${esc(bi('Cada barra son 15 minutos: la altura, cuánta gente había como mucho. La línea discontinua es tu aforo máximo. Solo números: nunca quién.', 'Each bar is 15 minutes: its height, the most people there were. The dashed line is your maximum capacity. Only numbers: never who.'))}</p>`
    : `<p class="muted" style="margin:0">${esc(bi('Aún no hay noches contadas.', 'No nights counted yet.'))}</p>`}
  </div>`;
  if (typeof cifrasPlegar === 'function') cifrasPlegar(caja);
  $$('[data-noche]', caja).forEach((b) => {
    b.onclick = () => {
      elegida = Number(b.dataset.noche);
      $$('[data-noche]', caja).forEach((x) => { const on = Number(x.dataset.noche) === elegida; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
      $('#afdNoche', caja).innerHTML = detalle(noches[elegida]);
    };
  });
}
