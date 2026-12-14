/* «Tu cuenta» — el correo de la cuenta (como la app, 2026-10-27):
 *
 * - «Correo» en Ajustes: con qué correo entras, un cambio a medias y
 *   «Cambiar correo» detrás de «Confirma que eres tú» (assets/identidad.js).
 *   Con «Secure email change» llega un código y un enlace al correo nuevo y
 *   otro al de ahora; el cambio se hace al confirmar los dos (aquí con los
 *   códigos, o con los enlaces en cualquier navegador: assets/acceso.js).
 * - «Tu correo nos devuelve los mensajes: revísalo» (webhook de Resend →
 *   `my_email_status`), en la portada de «Tu cuenta» y en Ajustes.
 * - Lo que sigue vivo al eliminar la cuenta (`my_account_live_items`).
 *
 * Script clásico que comparte ámbito con app.js y cuenta.js: todos los
 * nombres empiezan por `correo`/`cuentaViva` para no pisar ninguno.
 */
'use strict';

/** Estado del correo según la base, o null (sin red: sin aviso). */
async function correoEstado() {
  try { return await llamar('my_email_status', {}); } catch { return null; }
}

/** El aviso de que rebota (o nos marcó como spam), con «Cambiar correo» y
 * «Ya lo he revisado». `alCambiar`: qué hace el botón (en la portada, ir a
 * Ajustes). */
function correoAvisoHtml(st) {
  const queja = st.suppressed_reason === 'complaint';
  const correo = esc(st.email || '');
  const texto = queja
    ? (EN ? `You marked a Klendar email as spam, so we've stopped sending summaries to <b>${correo}</b>. If it was a mistake, tap “I've checked it”.`
      : `Marcaste un correo de Klendar como spam, así que hemos dejado de mandarte resúmenes a <b>${correo}</b>. Si fue sin querer, pulsa «Ya lo he revisado».`)
    : (EN ? `Klendar emails aren't reaching <b>${correo}</b>. Check it's spelt correctly and the mailbox works, or change it. We'll still send you login and confirmation emails.`
      : `Los correos de Klendar no llegan a <b>${correo}</b>. Comprueba que está bien escrito y que el buzón funciona, o cámbialo. Los de entrar y confirmar te los seguimos mandando.`);
  return `<div class="invitacion aviso-correo" role="status">
      <span class="inv-ic">${ic('mail')}</span>
      <span class="fila-t"><b>${esc(t('Tu correo nos devuelve los mensajes: revísalo'))}</b>
        <small>${texto}</small>
        <span class="acciones">
          <button type="button" class="pill" data-correo="cambiar">${esc(t('Cambiar correo'))}</button>
          <button type="button" class="pill" data-correo="revisado">${esc(t('Ya lo he revisado'))}</button>
        </span></span>
    </div>`;
}

function correoAvisoEnlaza(caja, alCambiar) {
  caja.querySelector('[data-correo=cambiar]')?.addEventListener('click', alCambiar);
  caja.querySelector('[data-correo=revisado]')?.addEventListener('click', (ev) => ocupado(ev.currentTarget, async () => {
    await llamar('clear_my_email_suppression', {});
    toast(t('Gracias: volveremos a intentarlo'));
    caja.innerHTML = '';
  }));
}

/** En la portada de «Tu cuenta»: el aviso si hace falta, nada si no. */
async function correoAvisoPortada(caja) {
  if (!caja) return;
  const st = await correoEstado();
  if (!st?.suppressed_at || !caja.isConnected) return;
  caja.innerHTML = correoAvisoHtml(st);
  correoAvisoEnlaza(caja, () => { irA('ajustes'); });
}

/** La sección «Correo» de Ajustes. */
async function correoSeccion(caja) {
  if (!caja) return;
  const st = (await correoEstado()) || { email: YO?.email || '' };
  if (!caja.isConnected) return;
  const actual = st.email || YO?.email || '';
  const pendiente = st.new_email || YO?.new_email || '';
  caja.innerHTML = `
    <h2>${esc(t('Correo'))}</h2>
    ${st.suppressed_at ? `<div class="aviso-correo-caja">${correoAvisoHtml(st)}</div>` : ''}
    <p>${actual ? (EN ? `You log in with <b>${esc(actual)}</b>.` : `Entras con <b>${esc(actual)}</b>.`) : esc(t('Tu cuenta no tiene correo.'))}</p>
    ${pendiente && actual ? `<p class="muted">${EN
      ? `The change to <b>${esc(pendiente)}</b> still needs confirming: check both inboxes.`
      : `Falta confirmar el cambio a <b>${esc(pendiente)}</b>: mira los dos correos.`}
      <button type="button" class="linkbtn" id="correo-codigos">${esc(t('Escribir los códigos'))}</button></p>` : ''}
    ${actual ? `<p><button type="button" class="pill" id="correo-cambiar">${ic('mail')} ${esc(t('Cambiar correo'))}</button></p>` : ''}`;
  const cambiar = () => correoCambiar(caja);
  if (st.suppressed_at) correoAvisoEnlaza(caja.querySelector('.aviso-correo-caja'), cambiar);
  caja.querySelector('#correo-cambiar')?.addEventListener('click', cambiar);
  caja.querySelector('#correo-codigos')?.addEventListener('click', async () => {
    if (await correoCodigos(pendiente, actual)) correoSeccion(caja);
  });
}

/** «Cambiar correo»: confirmar que eres tú, el correo nuevo, y los códigos. */
async function correoCambiar(caja) {
  const id = await confirmaIdentidad();
  if (!id) return;
  try {
    if (!await cuentaSegundoPaso(id.cliente)) return;
    const nuevo = await correoPideNuevo(id.email, (n) => id.cambiarCorreo(n));
    if (!nuevo) return;
    if (caja?.isConnected) correoSeccion(caja);
    const hecho = await correoCodigos(nuevo, id.email);
    if (hecho) {
      toast(EN ? `Done: you now log in with ${nuevo}` : `Listo: ahora entras con ${nuevo}`);
      if (caja?.isConnected) correoSeccion(caja);
      window.KL_CABECERA?.();
    }
  } finally {
    await id.cerrar();
  }
}

/** Pide el correo nuevo (válido y distinto) y llama a `enviar` con él.
 * Devuelve el correo si se envió, o null si se cancela. */
function correoPideNuevo(actual, enviar) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'dialogo';
    d.setAttribute('aria-labelledby', 'correo-nuevo-t');
    d.innerHTML = `<h2 id="correo-nuevo-t">${esc(t('Cambiar correo'))}</h2>
      <form class="formu" novalidate>
        <p class="muted">${EN
          ? `Type your new email. We'll send a code to it and another to your current one (<b>${esc(actual)}</b>): the change happens once you confirm both.`
          : `Escribe el correo nuevo. Te mandaremos un código a ese correo y otro al de ahora (<b>${esc(actual)}</b>): el cambio se hace al confirmar los dos.`}</p>
        <label>${esc(t('Correo nuevo'))}<input name="correo" type="email" autocomplete="email" maxlength="254"></label>
        <p class="err" role="alert"></p>
        <div class="dialogo-botones">
          <button type="button" class="pill" value="no">${esc(t('Cancelar'))}</button>
          <button type="submit" class="pill accent">${esc(t('Enviar los códigos'))}</button>
        </div>
      </form>`;
    document.body.appendChild(d);
    let enviado = null;
    const form = d.querySelector('form');
    d.querySelector('button[value=no]').onclick = () => d.close();
    form.onsubmit = (e) => {
      e.preventDefault();
      const campo = form.elements.correo;
      const v = campo.value.trim().toLowerCase();
      if (!validaForm(form, { correo: VALIDA.correo })) return;
      if (v === String(actual || '').toLowerCase()) { errorCampo(campo, t('Es el mismo correo que ya tienes.')); return; }
      ocupado(form.querySelector('button[type=submit]'), async () => {
        try {
          await enviar(v);
        } catch (x) {
          const ya = x?.code === 'email_exists' || /already been registered/i.test(x?.message || '');
          form.querySelector('.err').textContent = ya ? t('Ya existe una cuenta con ese correo') : errAuth(x);
          return;
        }
        enviado = v;
        d.close();
      });
    };
    d.addEventListener('close', () => { d.remove(); resolve(enviado); });
    d.showModal();
    form.elements.correo.focus();
  });
}

/** Los dos códigos (uno de cada correo). Cada código se prueba con las dos
 * direcciones, así da igual en qué casilla se escriba. true si el cambio ya
 * está hecho; false si se deja para luego. */
function correoCodigos(nuevo, actual) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'dialogo';
    d.setAttribute('aria-labelledby', 'correo-codigos-t');
    const campo = (n, correo) => `<label>${EN ? `Code sent to ${esc(correo)}` : `Código enviado a ${esc(correo)}`}
      <input name="${n}" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></label>`;
    d.innerHTML = `<h2 id="correo-codigos-t">${esc(t('Confirma el cambio'))}</h2>
      <form class="formu" novalidate>
        <p class="muted">${esc(t('Escribe los dos códigos de 6 cifras, o toca el botón de cada correo.'))}</p>
        ${campo('a', nuevo)}${campo('b', actual)}
        <p class="err" role="alert"></p>
        <div class="dialogo-botones">
          <button type="button" class="pill" value="no">${esc(t('Lo hago luego'))}</button>
          <button type="submit" class="pill accent">${esc(t('Seguir'))}</button>
        </div>
      </form>`;
    document.body.appendChild(d);
    let hecho = false;
    const form = d.querySelector('form');
    const err = form.querySelector('.err');
    d.querySelector('button[value=no]').onclick = () => d.close();
    const prueba = async (codigo) => {
      let ultimo = null;
      for (const email of [nuevo, actual]) {
        const { data, error } = await sb.auth.verifyOtp({ email, token: codigo, type: 'email_change' });
        if (!error) return !!data?.session;
        ultimo = error;
      }
      throw ultimo;
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      err.textContent = '';
      const campos = [form.elements.a, form.elements.b];
      const llenos = campos.filter((c) => c.value.replace(/\D/g, ''));
      if (!llenos.length || llenos.some((c) => !/^\d{6}$/.test(c.value.replace(/\D/g, '')))) {
        err.textContent = t('Escribe el código completo que te hemos enviado.');
        return;
      }
      ocupado(form.querySelector('button[type=submit]'), async () => {
        for (const c of llenos) {
          let listo;
          try { listo = await prueba(c.value.replace(/\D/g, '')); } catch (x) {
            err.textContent = /otp_expired|expired|invalid/i.test(`${x?.code} ${x?.message}`)
              ? t('Ese código no vale o ha caducado.') : errAuth(x);
            return;
          }
          c.value = '';
          if (listo) { hecho = true; d.close(); return; }
        }
        err.textContent = t('Hecho. Falta el código del otro correo.');
      });
    };
    d.addEventListener('close', () => { d.remove(); resolve(hecho); });
    d.showModal();
    form.elements.a.focus();
  });
}

/** Debajo de la lista de lo que se pierde al eliminar la cuenta. */
const PIE_VIVO = 'Las reservas y los códigos se anulan (si hay lista de espera, la plaza pasa a otra persona) y los premios, los regalos y los sellos se pierden.';
/** Debajo, si tiene bonos en uso (revisión 3-12, A90). */
const PIE_BONOS = 'Los usos que te quedan de tus bonos también se pierden.';
/** El pie de la lista: el de siempre y, con bonos, el de los bonos. */
// El justificante de cada bono, antes (decisión de Iván n.º 6, 9-12; T25).
const PIE_BONOS_JUSTIFICANTE = 'Antes, descarga el justificante de cada bono (Tarjetas y bonos → el bono → «Descargar justificante») para reclamárselos al negocio.';
/** Con encargos o peticiones de grupo, y con entradas guardadas (P04 · A-35). */
const PIE_ENCARGOS = 'Los encargos se anulan y avisamos al negocio. Si tienes peticiones de grupo, también avisamos a los negocios.';
const PIE_ENTRADAS = 'Las entradas que guardaste en «Ya tengo entrada» se borran: descárgalas antes.';
const pieVivo = (vivo) => [t(PIE_VIVO), vivo.bonos ? t(PIE_BONOS) : '', vivo.bonos ? t(PIE_BONOS_JUSTIFICANTE) : '',
  vivo.encargos ? t(PIE_ENCARGOS) : '', vivo.entradas ? t(PIE_ENTRADAS) : ''].filter(Boolean).join(' ');

/** Lo que se deja al eliminar la cuenta (revisión 3-12, A85): «Dejarás el
 * equipo de X.» y «Dejarás de ser RRPP de Y.» ('' si nada). Antes solo se
 * frenaba al propietario. Como la app (`leavingText`). */
async function cuentaDejaTexto() {
  const [negocios, roles] = await Promise.all([
    llamar('my_businesses', {}).catch(() => []),
    llamar('my_promoter_roles', {}).catch(() => []),
  ]);
  const y = (xs) => {
    try { return new Intl.ListFormat(LOC, { type: 'conjunction' }).format(xs); } catch { return xs.join(', '); }
  };
  const equipos = (Array.isArray(negocios) ? negocios : []).map((b) => b.name).filter(Boolean);
  const rrpp = (Array.isArray(roles) ? roles : []).map((r) => r.business_name).filter(Boolean);
  return [
    equipos.length ? t('Dejarás el equipo de {names}.').replace('{names}', y(equipos)) : '',
    rrpp.length ? t('Dejarás de ser RRPP de {names}.').replace('{names}', y(rrpp)) : '',
  ].filter(Boolean).join(' ');
}

/** Lo que se pierde al eliminar la cuenta, en líneas (vacío si nada). En los
 * 8 idiomas con `t()` (P04 · A-35; antes, solo español e inglés) y con lo
 * que se añadió en P04: encargos, entradas guardadas, colas, listas de espera,
 * peticiones de grupo y premios de sorteos (sin la migración no llegan). */
async function cuentaVivaLineas() {
  let v = null;
  try { v = await llamar('my_account_live_items', {}); } catch { return []; }
  if (!v) return [];
  const cuando = (iso, tz) => fecha(iso, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, tz);
  const dia = (iso) => (iso ? fecha(`${iso}T12:00:00`, { weekday: 'short', day: 'numeric', month: 'short' }, 'Europe/Madrid') : '');
  const q = (s) => (EN ? `“${s}”` : `«${s}»`);
  /** El texto traducido con sus huecos rellenos. */
  const tx = (clave, huecos) => Object.entries(huecos).reduce((x, [k, val]) => x.split(`{${k}}`).join(String(val ?? '')), t(clave));
  const lista = (k) => (Array.isArray(v[k]) ? v[k] : []);
  const lineas = [
    ...lista('reservations').map((r) => tx('Reserva en {title} ({business}), {time_zone}', { title: q(r.title), business: r.business, time_zone: cuando(r.at, r.time_zone) })),
    ...lista('codes').map((c) => tx('Un código sin usar de {title} ({business})', { title: q(c.title), business: c.business })),
    ...lista('rewards').map((r) => (r.kind === 'birthday_gift'
      ? tx('Un regalo de cumpleaños: {reward} ({business})', r)
      // Cupón de visita o regalo a habituales: como la app (`profileDeleteLiveCoupon`).
      : r.kind === 'visit_coupon' || r.kind === 'thanks_gift'
        ? tx('Un cupón o regalo sin usar: {reward} ({business})', r)
        : tx('Un premio por recoger: {reward} ({business})', r))),
    ...lista('stamps').map((s) => tx('{count} de {goal} sellos en {card} ({business})', { ...s, card: q(s.card) })),
    // Los bonos en uso, con sus usos (A90; como la app, `profileDeleteLivePass`).
    ...lista('passes').map((p) => (p.uses_left === 1
      ? tx('Bono {name} en {business}: te queda 1 uso', { name: q(p.name), business: p.business })
      : tx('Bono {name} en {business}: te quedan {n} usos', { name: q(p.name), business: p.business, n: p.uses_left }))),
    // P04 · A-35.
    ...lista('preorders').map((p) => tx('Un encargo: {item} en {business}, {when}', { item: p.item, business: p.business, when: cuando(p.at, p.time_zone) })),
    ...lista('tickets').map((x) => tx('Una entrada guardada de {title} ({business})', { title: q(x.title), business: x.business })),
    ...lista('queue').map((x) => tx('Un turno en la cola de {business}', x)),
    ...lista('waitlist').map((x) => tx('La lista de espera de {title} ({business})', { title: q(x.title), business: x.business })),
    ...lista('group_requests').map((g) => (g.people === 1
      ? tx('Una petición de grupo para 1 persona, {date}', { date: dia(g.date) })
      : tx('Una petición de grupo para {n} personas, {date}', { n: g.people, date: dia(g.date) }))),
    ...lista('giveaway_prizes').map((g) => tx('Un premio de sorteo por recoger: {prize} ({business})', g)),
  ];
  // Los puntos en cada negocio (assets/cuenta/puntos.js; apagado, nada).
  if (typeof puntosBorrarLineas === 'function') lineas.push(...(await puntosBorrarLineas()));
  lineas.bonos = lista('passes').length > 0;
  lineas.encargos = lista('preorders').length > 0 || lista('group_requests').length > 0;
  lineas.entradas = lista('tickets').length > 0;
  return lineas;
}

/** «Los términos y la privacidad cambian el X» en la portada (P04 · A-34):
 * unos días antes de que valga una versión anunciada (`my_consents.terms_next`)
 * y hasta que se acepta o se dice «Entendido» (en este navegador, por
 * versión). «Aceptar ya» la guarda; ese día no se pregunta nada. Sin la
 * migración o sin próxima versión, nada. */
async function terminosProximosAviso(caja) {
  const n = typeof CONSENTIMIENTO === 'object' ? CONSENTIMIENTO.proxima : null;
  if (!caja || !n || n.accepted || !n.applies_on) return;
  const clave = 'klendar.terminos_proximos';
  try { if (localStorage.getItem(clave) === n.version) return; } catch { /* sin almacenamiento: se enseña */ }
  const diaTxt = fecha(`${n.applies_on}T12:00:00`, { day: 'numeric', month: 'long' }, 'Europe/Madrid');
  const cambios = (n.changes && (n.changes[LANG] || n.changes.es)) || '';
  const titulo = t('Los términos y la privacidad cambian el {date}').replace('{date}', diaTxt);
  caja.innerHTML = `<div class="invitacion aviso-terminos" role="status">
      <span class="inv-ic" aria-hidden="true">${ic('description')}</span>
      <span class="fila-t"><b>${esc(titulo)}</b>
        ${cambios ? `<small><strong>${esc(t('Qué cambia'))}:</strong> ${esc(cambios)}</small>` : ''}
        <small>${esc(t('Desde el {date} te pediremos que los aceptes para seguir usando Klendar. Si los aceptas ahora, ese día no te preguntaremos nada. Si no estás de acuerdo, puedes descargar tus datos y eliminar tu cuenta en Ajustes.').replace('{date}', diaTxt))}</small>
        <small><a href="${I18N.web('/terminos', '/en/terms')}" target="_blank" rel="noopener">${esc(t('Términos de uso'))}</a> ·
          <a href="${I18N.web('/privacidad', '/en/privacy')}" target="_blank" rel="noopener">${esc(t('Política de privacidad'))}</a></small>
        <span class="acciones">
          <button type="button" class="pill accent" id="terminos-aceptar">${esc(t('Aceptar ya'))}</button>
          <button type="button" class="pill ghost" id="terminos-luego">${esc(t('Entendido'))}</button>
        </span></span>
    </div>`;
  caja.querySelector('#terminos-luego').addEventListener('click', () => {
    try { localStorage.setItem(clave, n.version); } catch { /* sin almacenamiento */ }
    caja.innerHTML = '';
  });
  caja.querySelector('#terminos-aceptar').addEventListener('click', (ev) => {
    ocupado(ev.currentTarget, async () => {
      await llamar('accept_terms', { p_version: n.version, p_birth_date: null });
      CONSENTIMIENTO = { ...CONSENTIMIENTO, proxima: { ...n, accepted: true } };
      caja.innerHTML = '';
      toast(t('Hecho: ya has aceptado los términos nuevos.'));
    });
  });
}

// ── Sanciones (P03 · A-29) ────────────────────────────────────────────────
/** Los motivos de la lista (los mismos que la app, el admin y los correos). */
const SANCION_MOTIVOS = {
  offensive: 'Insultos o contenido ofensivo',
  harassment: 'Acoso o amenazas',
  illegal_content: 'Contenido ilegal',
  fraud: 'Fraude o trampas',
  fake_reviews: 'Reseñas o valoraciones falsas',
  false_closed: 'Avisos falsos de «Estaba cerrado»',
  spam: 'Spam o mensajes para molestar',
  impersonation: 'Hacerse pasar por otra persona o negocio',
  unfounded_reports: 'Denuncias sin fundamento repetidas',
  carried: 'Sanción de una cuenta anterior con este correo',
  other: 'Otro motivo',
};

/** En la portada: «Cuenta suspendida hasta el X a las HH:MM» (o «Cuenta
 * cerrada», o «Sin denuncias desde tu cuenta hasta…»), el motivo, qué se
 * puede hacer y «Pedir revisión». Nada sin sanción, sin red o contra una
 * base sin P03 (`my_sanctions` no existe). Como la franja de la app. */
async function sancionAvisoPortada(caja) {
  if (!caja) return;
  let lista = null;
  try { lista = await llamar('my_sanctions', {}); } catch { return; }
  if (!Array.isArray(lista) || !lista.length || !caja.isConnected) return;
  const orden = { ban: 0, suspension: 1, no_reports: 2 };
  const s = [...lista].sort((a, b) => (orden[a.kind] ?? 3) - (orden[b.kind] ?? 3))[0];
  const { dia, hora } = s.ends_at ? sancionCuando(s.ends_at) : { dia: '', hora: '' };
  const titulo = s.kind === 'ban' ? t('Cuenta cerrada')
    : s.kind === 'no_reports' ? t('Sin denuncias desde tu cuenta hasta el {fecha} a las {hora}').replace('{fecha}', dia).replace('{hora}', hora)
    : t('Cuenta suspendida hasta el {fecha} a las {hora}').replace('{fecha}', dia).replace('{hora}', hora);
  const cuerpo = s.kind === 'ban'
    ? t('Ya no puedes reservar, canjear, publicar, reseñar ni denunciar. Puedes seguir entrando para descargar tus datos o eliminar la cuenta.')
    : s.kind === 'no_reports'
      ? t('Lo demás sigue igual. Lo ilegal y grave puedes denunciarlo sin cuenta desde klendar.app.')
      : t('Hasta entonces no puedes reservar, canjear, publicar, reseñar ni denunciar. Lo que ya tenías reservado sigue en pie. Ese día la cuenta vuelve a funcionar sola.');
  const etiqueta = SANCION_MOTIVOS[s.reason_code] ? t(SANCION_MOTIVOS[s.reason_code]) : '';
  const nota = String(s.reason || '').trim();
  const motivo = etiqueta && nota ? `${etiqueta} (${nota})` : (etiqueta || nota);
  const asunto = encodeURIComponent(t('Klendar · pedir que revisen la sanción de mi cuenta'));
  caja.innerHTML = `<div class="invitacion aviso-sancion" role="status">
      <span class="inv-ic" aria-hidden="true">${ic(s.kind === 'ban' ? 'block' : 'gavel')}</span>
      <span class="fila-t"><b>${esc(titulo)}</b>
        ${motivo ? `<small>${esc(t('Motivo: {motivo}').replace('{motivo}', motivo))}</small>` : ''}
        <small>${esc(cuerpo)}</small>
        <small>${esc(t('Puedes pedir que lo revise una persona en 6 meses en info@klendar.app; también puedes acudir a los tribunales.'))}</small>
        <span class="acciones">
          <a class="pill" href="mailto:info@klendar.app?subject=${asunto}">${esc(t('Pedir revisión'))}</a>
        </span></span>
    </div>`;
}
