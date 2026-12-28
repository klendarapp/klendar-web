/* Panel del negocio de Klendar (web).
   Lo mismo que hace la app, pero desde el ordenador: publicar, ver cómo va,
   validar códigos en la puerta y llevar el equipo. Todo pasa por las mismas
   RPC y políticas RLS que la app; la clave de aquí es pública por diseño. */
'use strict';

// El proyecto al que apuntamos viene de `config.js` (un solo sitio para
// cambiar dev por producción). Si faltara, no se inventa nada: se avisa.
const ENV = globalThis.KLENDAR_ENV || {};
const SUPABASE_URL = ENV.url;
const SUPABASE_KEY = ENV.key;
if (!SUPABASE_URL || !SUPABASE_KEY) {
  document.body.innerHTML = '<p style="padding:24px">Falta la configuración '
    + '(<code>/config.js</code>). Avisa a soporte.</p>';
  throw new Error('sin configuración');
}
const APP_URL = 'https://klendar.app';
const BUCKET = 'business-images';
// PKCE y los enlaces de los correos (el de confirmar el alta de negocio
// vuelve aquí): /assets/acceso.js.
const sb = window.KL_SUPABASE();

// ── Utilidades ──────────────────────────────────────────────────────────────
const $ = (s, r = document) => r.querySelector(s);
/** Repinta una lista viva (pedidos, cola) sin quitar lo que la persona tiene
 * entre manos si la respuesta llega tarde: el ⋮ abierto de una fila
 * ([clave], el `data-…` de la fila) y la nota a medio escribir ([campo]). */
function repintaViva(v, clave, campo, pinta) {
  const menu = $('details.mas[open]', v);
  const fila = menu?.closest(`[data-${clave}]`)?.getAttribute(`data-${clave}`);
  const enMenu = !!menu?.contains(document.activeElement);
  const antes = campo && $(campo, v);
  const escrito = antes?.value || '';
  const enNota = !!antes && document.activeElement === antes;
  pinta();
  const otro = fila && $(`[data-${clave}="${CSS.escape(fila)}"] details.mas`, v);
  if (otro) { otro.open = true; if (enMenu) $('summary', otro)?.focus({ preventScroll: true }); }
  const nota = campo && $(campo, v);
  if (nota && escrito) nota.value = escrito;
  if (nota && enNota) nota.focus({ preventScroll: true });
}
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
// Iconos de Material Symbols, como en «Tu cuenta» y en la app (no emojis).
const ms = (name) => `<span class="ms" aria-hidden="true">${name}</span>`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LOC = () => I18N.locale;
// Desplazar «suave» solo si la persona no ha pedido «Reducir movimiento».
// `localStorage` puede lanzar (ventana privada, datos del sitio bloqueados):
// sin él, el panel funciona igual, solo no recuerda el último local.
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin permisos */ } };
const lsDel = (k) => { try { localStorage.removeItem(k); } catch { /* sin permisos */ } };
const scrollSuave = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
// Publicar, el plan y la ficha son de propietarios y encargados; el personal
// valida códigos. La base lo hace cumplir igual: esto solo evita botones que
// no van a funcionar.
/** Segundos que dura un vídeo elegido (0 si el navegador no lo sabe leer). */
const duracion = (file) => new Promise((ok) => {
  const v = document.createElement('video');
  const url = URL.createObjectURL(file);
  v.preload = 'metadata';
  v.onloadedmetadata = () => { URL.revokeObjectURL(url); ok(v.duration || 0); };
  v.onerror = () => { URL.revokeObjectURL(url); ok(0); };
  v.src = url;
});

// Las publicaciones guardan fotos y vídeos en la misma lista.
const esVideo = (u) => /\.(mp4|mov|webm)(\?|$)/i.test(u || '');
const primeraFoto = (lista) => (lista || []).find((u) => !esVideo(u)) || null;

const gestiona = () => ['owner', 'manager'].includes(BIZ?.role);
const pausado = () => !!BIZ?.paused_until && new Date(BIZ.paused_until) > new Date();
/** Por qué no se ve lo de un día (revisión 3-12, A73 y A74; como `closedWhyOn`
 * de la app): 'indefinido' (cerrado hasta nuevo aviso), 'cierre' (un día de
 * «Días cerrados», de `business_closures`) u 'hoy' («Cerrado por hoy»).
 * `dia`: AAAA-MM-DD en la zona del local. */
const cerradoEl = (dia, cierres) => {
  const hasta = BIZ?.paused_until ? new Date(BIZ.paused_until) : null;
  if (hasta && hasta.getUTCFullYear() >= 9000) return 'indefinido';
  if (dia && (cierres || []).some((c) => c.starts_on <= dia && dia <= c.ends_on)) return 'cierre';
  if (hasta && hasta > new Date() && dia === KZ.hoy(TZ)) return 'hoy';
  return null;
};
const TXT_CERRADO = {
  hoy: 'Hoy tienes «Cerrado por hoy»: no se verá hasta que abras.',
  cierre: 'Ese día tienes cerrado: no se verá.',
  indefinido: 'Estás cerrado hasta nuevo aviso: no se verá hasta que abras.',
};
/** La línea «no se verá» (formulario y calendario), o nada. */
const lineaCerrado = (porque) => (porque
  ? `<p class="linea-pendiente linea-cerrado" role="status"><span><b>${esc(I18N.t(TXT_CERRADO[porque]))}</b></span></p>` : '');
/** Los «Días cerrados» que quedan; sin red, ninguno. */
const cierresDe = () => rpc('business_closures', { p_business: BIZ.id }).then((l) => l || [], () => []);
/** Hoy en «Días cerrados» (lo pone Hoy al cargar): «Oculta: estás cerrado». */
let CIERRE_HOY = false;
// ── Bloqueado (sin pagar) o en pausa por cierre ─────────────────────────────
// `my_subscription(...).billing` (migración 20261222100000): `blocked` = el
// negocio está parado, por no pagar (`hold` 'unpaid' | 'ended') o por la
// pausa por cierre ('paused'). Parado, nadie del equipo gestiona nada: el
// panel solo deja pagar («Tu plan»), descargar los datos, darse de baja y
// validar los códigos y bonos que ya tiene la gente. Lo carga
// `preparaNegocio` y lo refresca el resumen. Como la app.
let SUB = null;
/** Una entidad (ayuntamiento, asociación…) o con su alta pendiente no paga:
 * nunca bloqueo ni avisos de cobro (Iván, 11-11). La base ya no la bloquea
 * (migración 20261285400070, que manda `billing.entity`); esto es la segunda
 * defensa, como la app: de lo que la para, solo su propia pausa por cierre. */
function sinCobroEntidad(s) {
  const b = s?.billing;
  const entidad = b?.entity === true || (typeof esEntidad === 'function' && esEntidad());
  if (!b || !entidad || b.hold === 'paused') return s;
  return { ...s, billing: { ...b, blocked: false, hold: null, block_soon: false, block_kind: null, block_on: null } };
}
const cobro = () => SUB?.billing || {};
const bloqueado = () => cobro().blocked === true;
const enPausaCierre = () => bloqueado() && cobro().hold === 'paused';
/** Lo único que se abre con el negocio parado (lo demás, a Hoy, que enseña
 * el aviso; Publicar y Negocio, con el mismo aviso, como la app). `alta` es
 * otro negocio. */
/** Solo le faltan los términos nuevos y viene a «Dar de baja el negocio» para
 * poder eliminar su cuenta (P04 · A-33): entra ahí y a nada más. */
let SOLO_BAJA = false;
const RUTAS_BLOQUEO = ['hoy', 'validar', 'publicar', 'negocio', 'momento', 'plan', 'baja', 'alta', 'ayuda'];
async function cargaCobro() {
  const negocio = BIZ?.id;
  if (!negocio) { SUB = null; return; }
  try {
    const s = await rpc('my_subscription', { p_business: negocio });
    if (BIZ?.id === negocio) SUB = sinCobroEntidad(s);
  } catch { if (BIZ?.id === negocio) SUB = null; }
}
// ── La hora, la del negocio ─────────────────────────────────────────────────
// Una oferta de 18:00 es a las 18:00 del local, abra quien abra el panel (un
// encargado de viaje, un portátil con la hora de fábrica en UTC…). Canarias
// va una hora por detrás de la península: cada negocio lleva su zona
// (`businesses.time_zone`, o la de sus coordenadas; ver /assets/zona.js). Se
// enseña y se escribe en esa hora, con su cambio de horario, y a la base va
// el instante exacto. `TZ` cambia al elegir otro local (`preparaNegocio`).
const KZ = globalThis.KlendarZona;
// La tarjeta de una publicación, la misma que ve la gente en la web y en la
// app (/assets/tarjeta.js): «Tus publicaciones», el calendario y la vista
// previa del formulario la pintan con ella.
const KT = globalThis.KlendarTarjeta;
let TZ = KZ.MADRID;
/** Año, mes, día, hora y minuto que marca el reloj del negocio en ese instante. */
const partesNegocio = (d) => KZ.partes(d, TZ);
/** «Mañana» (o dentro de `dias`) en el negocio, a esa hora de allí. */
const enDiasNegocio = (dias, h, min = 0) => KZ.enDias(TZ, dias, h, min);
// Horas siempre con dos cifras («07:12»): `timeStyle: 'short'` en español da «7:12».
const fmtDate = (s) => s ? new Date(s).toLocaleString(LOC(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TZ }) : '—';
const fmtHora = (s) => new Date(s).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit', timeZone: TZ });
// El mismo idioma que las fechas y los números: «2,50 €» / «€2.50».
const fmtMoney = (c, cur = 'EUR') => (c == null ? '—' : (c / 100).toLocaleString(LOC(), { style: 'currency', currency: cur || 'EUR' }));
const fmtNum = (n) => (n ?? 0).toLocaleString(LOC());
/** «20 %» / «20%», según el idioma, como la app (`Formatters.percent`). */
const fmtPct = (n, dec = 2) => (Number(n) / 100).toLocaleString(LOC(), { style: 'percent', maximumFractionDigits: dec }).replace(/\u202f/g, '\u00a0');
const LABELS = {
  active: 'activa', draft: 'borrador', expired: 'terminada', sold_out: 'agotada', cancelled: 'cancelada',
  archived: 'archivada',
  pending: 'en revisión', approved: 'aprobada', rejected: 'rechazada',
  flash_offer: 'oferta', future_event: 'evento',
  owner: 'propietario', manager: 'encargado', staff: 'empleado',
  validated: 'dentro',
};
// El estado del negocio va en masculino y no es el de una publicación.
const BIZ_LABELS = { verified: 'verificado', pending: 'en revisión', rejected: 'rechazado' };
const tag = (v, cls) => v ? `<span class="tag ${cls || 'st-' + esc(v)}">${esc(I18N.t(LABELS[v] || v))}</span>` : '';
/** El estado que se enseña, como en la app: una activa cuyo final ya pasó
 * está «terminada» aunque el cron aún no la haya marcado. */
const finDe = (o) => (o.kind === 'flash_offer' ? o.redeem_end_at : (o.event_end_at || o.event_at));
const estadoVisible = (o) => (o.status === 'active' && finDe(o) && new Date(finDe(o)) < new Date() ? 'expired' : o.status);
/** Activa o agotada y sin terminar: se puede pausar (una agotada también,
 * Iván 16-11; al activarla vuelve a «Agotada» si sigue llena). Como
 * `PanelOffer.canPause` de la app. */
const sePuedePausar = (o) => ['active', 'sold_out'].includes(o.status) && !(finDe(o) && new Date(finDe(o)) < new Date());
/** Se ve en Klendar (activa o agotada, aprobada y sin terminar): solo eso se
 * comparte o tiene cartel; el enlace de una programada daba «Ya no está».
 * Como `PanelOffer.isShareable` de la app. */
const seComparte = (o) => o.moderation_status === 'approved' && sePuedePausar(o);
const toast = (msg, bad = false) => {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  // Los de error, como los de la app (P3 de §4zzz-revfinal, assets/aviso-error.js):
  // con los colores del aviso normal, el icono de su tipo y 4 s, igual que los demás.
  if (bad && window.KL_AVISO) t.innerHTML = `${window.KL_AVISO.icono(msg)}<span>${esc(I18N.t(msg))}</span>`;
  else t.textContent = I18N.t(msg);
  $('#toasts').appendChild(t);
  // Se va con un fundido corto (sin él con «Reducir movimiento»).
  const quita = () => {
    if (!t.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) { t.remove(); return; }
    t.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(6px)' }], { duration: 150, easing: 'cubic-bezier(.4, 0, 1, 1)' })
      .finished.then(() => t.remove(), () => t.remove());
  };
  setTimeout(quita, window.KL_AVISO?.DURA || 4000);
};
/** Hecho y con «Deshacer» unos segundos, en lugar de preguntar antes lo que
 * se puede deshacer (como `showUndoSnack` en la app): días cerrados, una
 * sección de la carta, cancelar una invitación, «Cerrar por hoy»… */
function toastDeshacer(msg, alDeshacer) {
  const aviso = document.createElement('div');
  aviso.className = 'toast';
  aviso.innerHTML = `<span>${esc(I18N.t(msg))}</span> <button type="button" class="toast-accion">${esc(I18N.t('Deshacer'))}</button>`;
  $('#toasts').appendChild(aviso);
  const fuera = () => aviso.isConnected && aviso.parentNode.removeChild(aviso);
  aviso.querySelector('button').onclick = () => { fuera(); alDeshacer(); };
  setTimeout(fuera, window.KL_AVISO?.DURA_BOTON || 6000);
}
/** Quitar algo que se puede deshacer sin preguntar: `ocultar()` ya, y
 * `hacer()` de verdad cuando se va el aviso sin «Deshacer» (`mostrar()` lo
 * devuelve). Para lo que, hecho y deshecho, dejaría rastro (un correo a otra
 * persona, un id nuevo). Como `removeWithUndo` en la app. */
function quitaConDeshacer(msg, { ocultar, mostrar, hacer }) {
  let deshecho = false;
  ocultar();
  toastDeshacer(msg, () => { deshecho = true; mostrar(); });
  setTimeout(() => { if (!deshecho) hacer(); }, 6000);
}
/** Confirmación breve al terminar un formulario (publicar, una solicitud):
 * una tarjeta en el centro con la marca de «hecho» que se dibuja, que se va
 * sola (como `showDone` en la app). No tapa nada que se pueda tocar. */
const hechoBreve = (msg) => {
  const d = document.createElement('div');
  d.className = 'mov-hecho';
  d.setAttribute('role', 'status');
  d.innerHTML = `<span class="hecho-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30"><path pathLength="1" d="M5 12.5l4.6 4.5L19 7.4"/></svg></span><b></b>`;
  d.querySelector('b').textContent = I18N.t(msg);
  document.body.appendChild(d);
  setTimeout(() => {
    if (!d.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) { d.remove(); return; }
    d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'cubic-bezier(.4, 0, 1, 1)' }).finished.then(() => d.remove(), () => d.remove());
  }, 1300);
};
const ERRORS = {
  // «Sin código: solo informa» (§4zzz-sincodigo): la base no deja pasar a sin
  // código una oferta con códigos sin usar.
  no_code_has_codes: 'Hay códigos sin usar de esta oferta: no puede pasar a «Sin código» hasta que se usen o caduquen.',
  invalid_name: 'Pon el nombre del negocio (dos letras como mínimo).',
  invalid_location: 'Marca en el mapa dónde está el local.',
  not_authorized: 'No tienes permiso para esto. Pídeselo a quien lleve el negocio.',
  // P14 · A-156: antes, «No se ha podido guardar».
  entity_pending: 'Podrás publicar cuando verifiquemos la entidad.',
  series_not_found: 'Esa serie ya no existe. Quítala de la publicación o elige otra.',
  series_ended: 'Esa serie ya ha terminado.',
  // Bloqueado o en pausa por cierre (migración 20261222100000).
  business_blocked: 'Tu negocio está parado: ahora solo puedes validar los códigos y bonos que ya tiene la gente.',
  // Klendar lo ha desactivado o suspendido, o deja Klendar en una fecha (P06 · A-15, A-16).
  business_inactive: 'Este negocio no se ve en Klendar ahora mismo: no se puede publicar ni vender nada.',
  business_leaving: 'Este negocio deja Klendar pronto: ya no se pueden vender bonos nuevos, sumar a nadie ni publicar nada para después de su último día.',
  user_not_found: 'No hay ninguna cuenta con ese correo.',
  owner_untouchable: 'Al propietario no se le cambia el rol desde aquí.',
  not_a_member: 'Esa persona ya no está en el equipo.',
  // P07 · equipo y traspaso (migraciones 20261299800900… de la app).
  owner_only: 'Solo el propietario puede hacer encargado a alguien.',
  managers_only: '«Algo del momento» lo dan el propietario y los encargados.',
  session_closed: 'Este QR ya no vale: quien lo abrió ya no está en el equipo del negocio.',
  owner_suspended: 'Quien te lo ofreció tiene la cuenta suspendida, así que el traspaso no puede seguir.',
  invalid_role: 'Ese rol no existe.',
  plan_limit_reached: 'Has llegado al máximo de publicaciones activas de tu plan. Espera a que termine alguna o escríbenos.',
  // 50 plantillas por negocio (migración 20261280500000).
  templates_limit: 'Puedes guardar 50 plantillas como mucho: borra alguna que ya no uses.',
  prior_price_required: 'Pon el precio anterior: la ley obliga a enseñarlo junto al descuento.',
  prior_price_not_lower: 'El precio anterior tiene que ser mayor que el de ahora.',
  alcohol_declaration_required: 'Di si el 2x1 incluye bebidas alcohólicas.',
  already_copied: 'Esa publicación ya estaba copiada en ese local.',
  no_targets: 'No has marcado ningún local.',
  too_many: 'Demasiados locales de una vez.',
  bad_goal: 'Los sellos para el premio tienen que estar entre 2 y 20.',
  bad_reward: 'Escribe qué premio se lleva la gente.',
  offer_not_found: 'Esa publicación ya no existe.',
  not_found: 'Eso ya no existe.',
  rate_limited: 'Vas muy rápido. Espera un momento y vuelve a probar.',
  no_2x1_alcohol: 'Di si el 2x1 incluye bebidas alcohólicas.',
  plan_no_boosts: 'Tu plan no incluye publicaciones destacadas.',
  invalid_email: 'Ese correo no parece válido.',
  already_member: 'Esa persona ya está en el equipo. Su papel se cambia en la lista.',
  bad_menu: 'La carta tiene algo mal escrito. Revisa los precios y los nombres.',
  too_many_sections: 'Demasiadas secciones en la carta.',
  sold_out: 'Aforo completo: ya han entrado todas las plazas.',
  code_expired: 'Código caducado: pide al cliente que genere otro.',
  code_cancelled: 'Reserva anulada: este código ya no vale.',
  already_validated: 'Este código ya se usó.',
  invalid_code: 'Código no válido.',
  auth_required: 'Tu sesión ha caducado. Vuelve a entrar para continuar.',
  invalid_reply: 'Escribe al menos 2 caracteres.',
  offer_archived: 'Una publicación archivada no se vuelve a publicar: crea otra a partir de ella.',
  // Lugar propio (20261101100000).
  venue_too_far: 'Ese sitio está a más de 200 km de tu local: revisa la dirección.',
  venue_location_required: 'Marca el sitio en el mapa.',
  // Apertura de las reservas (20261284200000).
  opening_in_past: 'Esa hora ya ha pasado: elige una que esté por venir.',
  opening_after_event: 'Las reservas tienen que abrir antes del evento.',
  opening_has_reservations: 'Ya hay reservas: una apertura las cerraría. Déjalo sin apertura.',
  opening_already_open: 'Las reservas ya han abierto: la apertura ya no se cambia.',
  // Preguntas al reservar (20261284300000).
  questions_locked: 'Ya hay respuestas: las preguntas que había no se pueden cambiar ni quitar. Puedes añadir otras al final.',
  bad_questions: 'Revisa las preguntas: cada una necesita un texto de 3 a 120 letras; las de elegir, de 2 a 12 opciones distintas, y las de número, un mínimo que no pase del máximo.',
  // EIPD PA-04: el contrato de encargo para las de salud (20261298800030).
  health_dpa_required: 'Para preguntar por salud, acepta antes el Encargo de tratamiento.',
  // Organizador sin local fijo (20261205100001).
  offers_at_venue: 'Antes, pasa a «en otro sitio» o retira lo que tienes publicado en el local.',
  address_required: 'Escribe la dirección del local.',
  venue_required: 'Di dónde es: como no tienes local fijo, cada publicación lleva su sitio.',
  // Edad y suspensión (20261028100000).
  adult_required: 'Para esto hace falta tener 18 años y la fecha de nacimiento en el perfil.',
  paused_by_klendar: 'Klendar ha pausado este negocio y no se puede abrir desde aquí. Si tienes dudas, escríbenos a info@klendar.app.',
  account_suspended: 'Tu cuenta está suspendida: no puedes publicar ni cambiar nada del negocio. Si crees que es un error, escribe a info@klendar.app.',
  member_suspended: 'Esa cuenta está suspendida y no puede entrar en un equipo.',
  // Una entidad: solo eventos y novedades, gratis (§4zzz-propent); el texto de la app (revisión general 3).
  entity_events_only: 'Una entidad publica eventos y novedades, gratis: sin ofertas, descuentos ni precio.',
  // Enlaces de la ficha y archivos de la carta (20261210100000).
  invalid_link_url: 'El enlace tiene que empezar por https:// y ser una dirección web válida.',
  invalid_link_label: 'Ponle un nombre de 2 a 30 caracteres.',
  offensive_link_label: 'Ese nombre no se puede usar.',
  too_many_links: 'Como mucho 8 enlaces.',
  menu_too_many_files: 'Como mucho 12 archivos.',
  menu_file_too_big: 'Cada archivo puede pesar como mucho 10 MB.',
  menu_files_too_big: 'Entre todos, como mucho 40 MB.',
  menu_file_type: 'Solo fotos (JPG, PNG, WebP o HEIC) y PDF.',
  // Los demás, el genérico (si no, «not_found» diría «Eso ya no existe.»).
  invalid_link_kind: 'No se ha podido guardar. Si vuelve a pasar, escríbenos a info@klendar.app.',
  menu_file_not_found: 'No se ha podido guardar. Si vuelve a pasar, escríbenos a info@klendar.app.',
  menu_file_not_allowed: 'No se ha podido guardar. Si vuelve a pasar, escríbenos a info@klendar.app.',
  image_not_allowed: 'No se ha podido guardar. Si vuelve a pasar, escríbenos a info@klendar.app.',
  // Lo que devuelve Storage al subir una foto.
  'Payload too large': 'Esa foto pesa demasiado. Prueba con otra más pequeña.',
  'maximum allowed size': 'Esa foto pesa demasiado. Prueba con otra más pequeña.',
  'mime type': 'Ese archivo no es una foto. Prueba con una JPG o PNG.',
};

// Sin red, lento, sesión caducada o servidor caído: lo mismo que la app
// (`classifyError`), nunca el texto técnico.
function familiaError(m) {
  if (/Failed to fetch|NetworkError|network|Load failed/i.test(m) || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return 'No hay conexión. Revisa tu internet y vuelve a probar.';
  }
  if (/timed? ?out|AbortError|aborted/i.test(m)) return 'La conexión va lenta. Inténtalo de nuevo en un momento.';
  if (/JWT expired|PGRST301|invalid JWT|refresh_token_not_found|session_not_found/i.test(m)) {
    return 'Tu sesión ha caducado. Vuelve a entrar para continuar.';
  }
  if (/server_error|upstream|Bad Gateway|Service Unavailable|Gateway Time|PGRST00[0-3]/i.test(m)) {
    return 'Problema en nuestro lado. Ya estamos en ello. Inténtalo de nuevo en unos minutos.';
  }
  return '';
}

/** El error tal y como se lo enseñamos a quien lleva el negocio.
 *
 * Los códigos conocidos tienen su frase; lo que viene de Postgres (permisos,
 * claves repetidas, columnas) no se enseña crudo: no dice nada útil y asusta.
 */
function friendly(msg) {
  const texto = friendly0(msg);
  return window.KL_AVISO ? window.KL_AVISO.apunta(String(msg || ''), texto) : texto;
}
function friendly0(msg) {
  const m = String(msg || '');
  if (ERRORS[m]) return ERRORS[m];
  // Los más largos primero: «too_many_sections» antes que «too_many».
  for (const codigo of Object.keys(ERRORS).sort((a, b) => b.length - a.length)) {
    if (m.includes(codigo)) return ERRORS[codigo];
  }
  const familia = familiaError(m);
  if (familia) return familia;
  // Lo que ya viene escrito para la persona (nuestras frases, en español) se
  // enseña tal cual; lo demás (Postgres, Storage, un código sin traducir) no.
  if (Object.values(ERRORS).includes(m) || /[áéíóúñ¿¡]/i.test(m)) return m;
  return 'No se ha podido guardar. Si vuelve a pasar, escríbenos a info@klendar.app.';
}
/** El token público de Mapbox (lo da la web; vacío si no hay): sin él no
 * hay mapa ni búsqueda de direcciones y se marca el punto de otra forma. */
let MAPBOX_TOKEN = null;
async function tokenMapbox() {
  if (MAPBOX_TOKEN !== null) return MAPBOX_TOKEN;
  try {
    const r = await fetch('/api/mapbox-token');
    MAPBOX_TOKEN = r.ok ? (await r.json()).token || '' : '';
  } catch { MAPBOX_TOKEN = ''; }
  return MAPBOX_TOKEN;
}

/** Una dirección → punto, calle y ciudad (para rellenar el formulario). */
async function buscaDireccion(texto) {
  const token = await tokenMapbox();
  if (!token || !String(texto).trim()) return null;
  try {
    const r = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(texto)}.json?limit=1&country=es&language=es&types=address,poi,place&access_token=${token}`);
    if (!r.ok) return null;
    const f = (await r.json()).features?.[0];
    return f ? lugarDe(f) : null;
  } catch { return null; }
}
/** Un punto del mapa → la calle y la ciudad que hay ahí. */
async function direccionDe(lat, lng) {
  const token = await tokenMapbox();
  if (!token) return null;
  try {
    // Sin filtrar por tipo: en un pueblo o en una carretera puede no haber
    // «dirección» y aun así hay que sacar la ciudad. El primero es el más
    // concreto (calle y número si los hay); la ciudad sale de su contexto.
    const r = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?language=es&access_token=${token}`);
    if (!r.ok) return null;
    const f = (await r.json()).features?.[0];
    return f ? lugarDe(f) : null;
  } catch { return null; }
}
function lugarDe(f) {
  const ctx = f.context || [];
  const ciudad = (ctx.find((c) => String(c.id).startsWith('place.')) || (String(f.id).startsWith('place.') ? f : null))?.text || '';
  const calle = f.place_type?.includes('address') ? [f.text, f.address].filter(Boolean).join(' ') : (f.place_type?.includes('poi') ? f.properties?.address || f.text : '');
  return { lng: f.center[0], lat: f.center[1], address: calle, city: ciudad, label: f.place_name || '' };
}

// ── Diseños de publicación (docs/DISENOS_PUBLICACION.md en la app) ─────────
/** Diseños, en el orden del selector: valor y nombre. */
const PLANTILLAS = [['glass', 'Clásica'], ['photo', 'Foto grande'], ['poster', 'Cartel'], ['bold', 'A todo color'], ['minimal', 'Minimal']];
const PLANTILLA_AYUDA = {
  glass: 'La foto de fondo y todo en un panel de cristal.',
  photo: 'La foto o el vídeo mandan: los datos van pequeños, abajo.',
  poster: 'Como un cartel: el título enorme y la fecha arriba. Ideal para eventos.',
  bold: 'Un panel del color de tu marca.',
  minimal: 'Sobria: panel liso y el color solo en el precio.',
};
/** Paleta de 16 colores con texto encima que pasa AA (igual que la app). */
const PALETA = [
  ['#FF4D6D', 'Coral'], ['#E5484D', 'Rojo'], ['#FF8A3D', 'Naranja'], ['#F5B041', 'Ámbar'],
  ['#C2410C', 'Teja'], ['#34D399', 'Menta'], ['#15803D', 'Verde'], ['#0F766E', 'Verde azulado'],
  ['#0EA5E9', 'Azul cielo'], ['#2563EB', 'Azul'], ['#1E3A8A', 'Azul marino'], ['#6D28D9', 'Morado'],
  ['#E879F9', 'Orquídea'], ['#BE185D', 'Frambuesa'], ['#E7D7B8', 'Arena'], ['#111827', 'Negro'],
];
const hexDe = (r, g, b) => '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
/** El color con el texto encima legible (AA): si ni la tinta ni el blanco
 * llegan a 4,5:1, se aclara u oscurece en pasos de 1/25. El de la tarjeta
 * (`/assets/tarjeta.js`): el mismo que `color_seguro` en la base y
 * `OfferStyle.safeAccent` en la app. */
const colorSeguro = (hex) => KT.colorSeguro(hex);
/** Los colores con más presencia del logo (32×32, sin grises ni blancos):
 * lo mismo que `dominantColors` en la app. Vacío si no se puede leer. */
async function coloresDelLogo(url) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise((ok, ko) => { img.onload = ok; img.onerror = ko; img.src = url; });
  const lienzo = document.createElement('canvas');
  lienzo.width = 32; lienzo.height = 32;
  const ctx = lienzo.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, 32, 32);
  const px = ctx.getImageData(0, 0, 32, 32).data;
  const N = 24;
  const peso = new Array(N).fill(0); const sr = new Array(N).fill(0); const sg = new Array(N).fill(0); const sb2 = new Array(N).fill(0);
  for (let i = 0; i + 3 < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
    const max = Math.max(r, g, b) / 255; const min = Math.min(r, g, b) / 255;
    const luz = (max + min) / 2;
    const d = max - min;
    const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * luz - 1));
    if (luz > 0.92 || luz < 0.08 || sat < 0.25) continue;
    let tono;
    const [R, G, B] = [r / 255, g / 255, b / 255];
    if (max === R) tono = 60 * (((G - B) / d) % 6);
    else if (max === G) tono = 60 * ((B - R) / d + 2);
    else tono = 60 * ((R - G) / d + 4);
    if (tono < 0) tono += 360;
    const k = Math.floor(tono / 360 * N) % N;
    peso[k] += sat; sr[k] += r * sat; sg[k] += g * sat; sb2[k] += b * sat;
  }
  const orden = [...Array(N).keys()].sort((a, b) => peso[b] - peso[a]);
  const out = []; const cajas = [];
  for (const k of orden) {
    if (peso[k] <= 0 || out.length >= 3) break;
    if (cajas.some((c) => Math.abs(c - k) <= 1 || Math.abs(c - k) >= N - 1)) continue;
    cajas.push(k);
    out.push(hexDe(Math.round(sr[k] / peso[k]), Math.round(sg[k] / peso[k]), Math.round(sb2[k] / peso[k])));
  }
  return out;
}

/** { plataforma, dominio } de un enlace de entradas (o null): el botón dirá
 * «Entradas en DICE». La lista de la tarjeta, la misma que la app
 * (`ticket_platforms.dart`). */
const plataformaEntradas = (url) => KT.plataformaEntradas(url);

/** Metros entre dos puntos. */
function metrosEntre(a, b) {
  const rad = (d) => d * Math.PI / 180;
  const dLat = rad(b.lat - a.lat); const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Mapbox GL se carga solo cuando hace falta un mapa (pesa lo suyo). */
let MAPBOX_GL = null;
function cargaMapbox() {
  if (!MAPBOX_GL) {
    MAPBOX_GL = new Promise((ok, ko) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = 'https://api.mapbox.com/mapbox-gl-js/v3.15.0/mapbox-gl.css';
      document.head.append(css);
      const js = document.createElement('script');
      js.src = 'https://api.mapbox.com/mapbox-gl-js/v3.15.0/mapbox-gl.js';
      js.onload = () => ok(window.mapboxgl);
      js.onerror = () => { MAPBOX_GL = null; ko(new Error('mapbox')); };
      document.head.append(js);
    });
  }
  return MAPBOX_GL;
}

/** Un mapa con una chincheta que se arrastra (o se pone con un clic).
 * Devuelve { mueve(punto) } o null si no hay mapa (sin token o sin red): el
 * formulario sigue funcionando con la dirección escrita. */
async function mapaPunto(caja, punto, alMover) {
  const token = await tokenMapbox();
  let gl = null;
  if (token) { try { gl = await cargaMapbox(); } catch { gl = null; } }
  if (!gl) {
    caja.classList.add('sin-mapa');
    caja.innerHTML = '<p class="muted">El mapa no se puede cargar ahora mismo. Escribe la dirección y pulsa «Buscar en el mapa»: la localizamos igual.</p>';
    return null;
  }
  gl.accessToken = token;
  const hay = punto && punto.lat != null;
  const centro = hay ? [punto.lng, punto.lat] : [-3.7038, 40.4168];
  const mapa = new gl.Map({ container: caja, style: 'mapbox://styles/mapbox/streets-v12', center: centro, zoom: hay ? 16 : 5, cooperativeGestures: true,
    // Sin métricas de uso para Mapbox (lo que se puede apagar; las cargas de
    // mapa las cuenta igual, para la factura).
    performanceMetricsCollection: false, collectResourceTiming: false });
  mapa.addControl(new gl.NavigationControl({ showCompass: false }));
  const chincheta = new gl.Marker({ draggable: true, color: '#0A0A0A' }).setLngLat(centro);
  if (hay) chincheta.addTo(mapa);
  const avisa = () => { const p = chincheta.getLngLat(); alMover({ lat: p.lat, lng: p.lng }); };
  chincheta.on('dragend', avisa);
  mapa.on('click', (e) => { chincheta.setLngLat(e.lngLat).addTo(mapa); avisa(); });
  return {
    mueve(p, zoom = 17) {
      chincheta.setLngLat([p.lng, p.lat]).addTo(mapa);
      mapa.flyTo({ center: [p.lng, p.lat], zoom });
    },
  };
}

/** Quishing: el lector solo se fía de klendar.app (y de localhost en
 * desarrollo). Un QR o enlace que lleva a otra web devuelve su dominio
 * («otra-web.com»); un código, un QR de Klendar o un texto sin dirección,
 * null. */
const WEBS_QR = ['klendar.app', 'www.klendar.app',
  ...(['localhost', '127.0.0.1'].includes(location.hostname) ? ['localhost', '127.0.0.1'] : [])];
function webAjenaQr(raw) {
  const t = String(raw || '').trim();
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t) && !/^www\./i.test(t)) return null;
  let host = '';
  try { host = new URL(/^www\./i.test(t) ? `https://${t}` : t).hostname.toLowerCase(); } catch { return t.slice(0, 60); }
  if (WEBS_QR.includes(host)) return null;
  return host.replace(/^www\./, '') || t.slice(0, 60);
}

/** Lector de QR con la cámara del navegador.
 *
 * Chrome y Android traen `BarcodeDetector`; Safari y Firefox no, y para
 * ellos se carga jsQR (solo entonces). Devuelve la función para apagar la
 * cámara, que se llama también al cambiar de pantalla. */
let JSQR = null;
function cargaJsQR() {
  if (!JSQR) {
    JSQR = new Promise((ok, ko) => {
      const js = document.createElement('script');
      // jsQR 1.4.0, servido desde klendar.app (mismo archivo que el de npm).
      js.src = '/assets/vendor/jsqr-1.4.0.js';
      js.integrity = 'sha384-b5Ya4Bq3qCyz39m2ISh+4DxjAIljdeFwK/BsXLuj9gugaNwAcj/ia15fxNZL9Nlx';
      js.onload = () => ok(window.jsQR);
      js.onerror = () => { JSQR = null; ko(new Error('jsqr')); };
      document.head.append(js);
    });
  }
  return JSQR;
}
let PARA_CAMARA = null;
/** Cada arranque de la cámara tiene su turno: parar (o salir de la pantalla)
 * mientras se pide el permiso deja el arranque sin efecto. Antes la cámara
 * se encendía igual sobre un vídeo que ya no estaba y no se apagaba nunca
 * (y un segundo toque abría otra). */
let CAMARA_TURNO = 0;
let CAMARA_ARRANCA = false;
function paraCamara() {
  CAMARA_TURNO++;
  CAMARA_ARRANCA = false;
  if (PARA_CAMARA) { PARA_CAMARA(); PARA_CAMARA = null; }
}
async function escanerQR(video, alLeer) {
  paraCamara();
  const turno = CAMARA_TURNO;
  const sigue = () => turno === CAMARA_TURNO && video.isConnected;
  CAMARA_ARRANCA = true;
  let flujo;
  try {
    flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  } finally {
    if (turno === CAMARA_TURNO) CAMARA_ARRANCA = false;
  }
  if (!sigue()) { flujo.getTracks().forEach((t) => t.stop()); return null; }
  let vivo = true;
  let despierta = null;
  let alVolver = null;
  PARA_CAMARA = () => {
    vivo = false;
    flujo.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
    if (alVolver) document.removeEventListener('visibilitychange', alVolver);
    if (despierta) despierta.release().catch(() => {});
    despierta = null;
  };
  video.srcObject = flujo;
  video.setAttribute('playsinline', '');
  await video.play();
  if (!vivo) return null;
  let detector = null;
  if ('BarcodeDetector' in window) {
    try {
      const formatos = await window.BarcodeDetector.getSupportedFormats();
      if (formatos.includes('qr_code')) detector = new window.BarcodeDetector({ formats: ['qr_code'] });
    } catch { detector = null; }
  }
  const jsqr = detector ? null : await cargaJsQR();
  if (!vivo) return null;
  const lienzo = document.createElement('canvas');
  const ctx = lienzo.getContext('2d', { willReadFrequently: true });
  let ultimo = '';
  let pausa = 0;
  const vuelta = async () => {
    if (!vivo) return;
    if (video.readyState >= 2 && Date.now() > pausa) {
      let texto = null;
      try {
        if (detector) {
          texto = (await detector.detect(video))[0]?.rawValue || null;
        } else {
          const w = video.videoWidth;
          const h = video.videoHeight;
          if (w && h) {
            lienzo.width = w; lienzo.height = h;
            ctx.drawImage(video, 0, 0, w, h);
            texto = jsqr(ctx.getImageData(0, 0, w, h).data, w, h)?.data || null;
          }
        }
      } catch { texto = null; }
      // El mismo QR delante de la cámara no se valida veinte veces.
      if (texto && texto !== ultimo) {
        ultimo = texto;
        pausa = Date.now() + 2500;
        alLeer(texto);
      }
    }
    setTimeout(vuelta, 200);
  };
  vuelta();
  // Con la cámara puesta, la pantalla no se apaga (como el escáner de la
  // app). El navegador la suelta al cambiar de pestaña: se vuelve a pedir.
  const pideDespierta = async () => {
    if (!vivo || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    try { despierta = await navigator.wakeLock.request('screen'); } catch { despierta = null; }
  };
  alVolver = () => { if (document.visibilityState === 'visible') pideDespierta(); };
  document.addEventListener('visibilitychange', alVolver);
  pideDespierta();
  return PARA_CAMARA;
}

/** Las fotos que caben: los mismos topes que la app (galería 12, publicación
 * 6; los archivos de la carta, 12, van en `KlendarEnlaces`). Si se eligen
 * más, se dice cuántas se quedan fuera en vez de perderlas en silencio. */
const TOPE = { galeria: 12, publicacion: 6 };
const topeLleno = (max) => bi(`Ya tienes ${max}, el máximo. Quita alguna para poner otra.`, `You already have ${max}, the maximum. Remove one to add another.`);
const topeHasta = (max) => bi(`Hasta ${max} fotos.`, `Up to ${max} photos.`);
function caben(archivos, hay, max) {
  const lista = [...archivos];
  const hueco = Math.max(0, max - hay);
  if (lista.length > hueco) {
    toast(hueco
      ? bi(`Caben ${hueco} más (el máximo son ${max}). Las demás no se han subido.`,
        `Only ${hueco} more fit (${max} at most). The rest weren't uploaded.`)
      : topeLleno(max), true);
  }
  return lista.slice(0, hueco);
}

/** «−20 %», «2x1», «Gratis»… lo que hay que leer de un vistazo. */
function etiquetaDescuento(d) {
  if (!d) return '';
  if (d.type === 'percent') return `−${fmtPct(d.value)}`;
  if (d.type === 'fixed') return fmtMoney(Math.round(Number(d.value) * 100));
  if (d.type === '2x1') return '2x1';
  if (d.type === 'free') return 'Gratis';
  if (d.type === 'other' && d.value) return String(d.value);
  return d.label || d.text || '';
}

/** «Avisar de esta respuesta» junto a lo que ha escrito la IA (/assets/aviso-ia.js, política de IA
 * de Play; migración 20261281600000 de la app). Sin el script o sin texto, no pone nada. */
function avisoIA(donde, use, texto) {
  const A = globalThis.KlendarAvisoIA;
  if (!donde || !A || !String(texto || '').trim()) return;
  donde.appendChild(A.boton({ use, texto: String(texto), enviar: (a) => rpc('report_ai_response', a) }));
}

async function rpc(fn, args = {}) {
  let res;
  try {
    res = await sb.rpc(fn, args);
  } catch (e) {
    throw new Error(friendly(e?.message));
  }
  // Nunca el texto de Postgres tal cual: el código, si lo hay, se traduce.
  // Cortada por el tope de 25 s (`KL_FETCH_CON_TOPE`): supabase-js lo dice en
  // `details`, y el `message` puede llegar vacío según el navegador.
  if (res.error && /Request was aborted/.test(res.error.details || '')) throw Object.assign(new Error(friendly('timed out')), { clave: 'timed out' });
  if (res.error) throw Object.assign(new Error(friendly(res.error.message || (res.status >= 500 ? 'server_error' : ''))), { clave: res.error.message });
  return res.data;
}

// ── Listas por partes (docs/RUNBOOK.md §3g) ────────────────────────────────
// Nada se pide entero: las listas llegan de POR_PARTE en POR_PARTE («Ver
// más» al final), los recuentos y las medias los da la base y las descargas
// en CSV piden todo, parte a parte.
const POR_PARTE = 24;
/** El cursor de la parte siguiente: el instante y el id de la última. */
const cursorDe = (ultima, campo = 'created_at') => (ultima ? { p_before: ultima[campo], p_before_id: ultima.id } : {});
/** Todas, parte a parte: `pide(ultima, tam)` da la parte siguiente a `ultima`. */
async function todasLasPartes(pide, tam = 100, max = 20000) {
  const todas = [];
  for (;;) {
    const parte = (await pide(todas[todas.length - 1], tam)) || [];
    todas.push(...parte);
    if (parte.length < tam || todas.length >= max) return todas;
  }
}
/** «Ver más» al pie de una lista por partes (`data-ver-mas`). */
const botonVerMas = (id) => `<p class="ver-mas"><button type="button" class="btn sm" data-ver-mas="${esc(id)}">${esc(bi('Ver más', 'See more'))}</button></p>`;
/** Las publicaciones del negocio por partes (`my_business_offers_page`):
 * `todas` (sin archivadas), `archivada`, `vigentes`, `cualquiera` o un estado. */
const misPublicaciones = (status = 'todas', limite = POR_PARTE, ultima = null) => rpc('my_business_offers_page', {
  p_business: BIZ.id, p_status: status, p_limit: limite, ...cursorDe(ultima),
}).then((x) => x || []);
/** «Publicaciones»: con los chips pulsados (`estados`, varios a la vez;
 * ninguno = todas menos las archivadas) y lo vivo primero (activas,
 * programadas, borradores, en revisión…) y después las terminadas y
 * canceladas, como la app (Iván, 19-11; migración 20261287300000 de la app).
 * El cursor lleva también el grupo de la última. */
const grupoPub = (o) => (['terminada', 'cancelada'].includes(o && o.panel_state) ? 1 : 0);
// Una base sin esa migración (PostgREST no encuentra la firma): la lista de
// antes (de la más nueva a la más vieja; con varios chips, la de un chip o
// todas), hasta volver a cargar la página.
let pubsSinOrdenNuevo = false;
async function pubsElegidas(estados, ultima = null, limite = POR_PARTE) {
  if (!pubsSinOrdenNuevo) {
    try {
      return conEdadPub((await rpc('my_business_offers_page', {
        p_business: BIZ.id, p_status: 'todas', p_limit: limite, p_live_first: true,
        ...(estados.length ? { p_statuses: estados } : {}),
        ...cursorDe(ultima), ...(ultima ? { p_before_group: grupoPub(ultima) } : {}),
      })) || []);
    } catch (e) {
      if (!/could not find the function/i.test(e.clave || '')) throw e;
      pubsSinOrdenNuevo = true;
    }
  }
  const uno = estados.length === 1 ? estados[0] : estados.includes('archivada') ? 'cualquiera' : 'todas';
  return conEdadPub(await misPublicaciones(uno, limite, ultima));
}
/** La edad de cada publicación de la lista (§4zzz-parair): la lista no
 * trae la edad mínima. La `min_age` de cada una y
 * la del local se piden aparte (la mayor vale, como `para_ir_min_age` en la
 * base) y quedan en `edad_min`. Sin la migración (prod hasta que la lance
 * Iván) la consulta falla y no sale etiqueta. */
let EDAD_LOCAL = null; // { id, edad } del negocio activo
async function conEdadPub(filas) {
  const K = globalThis.KlendarMarcas;
  if (!K || !filas.length) return filas;
  try {
    const [{ data: pubs, error }, local] = await Promise.all([
      sb.from('offers').select('id, min_age').in('id', filas.map((o) => o.id)),
      EDAD_LOCAL && EDAD_LOCAL.id === BIZ.id ? EDAD_LOCAL
        : sb.from('businesses').select('min_age').eq('id', BIZ.id).maybeSingle()
          .then(({ data, error: e }) => (e ? null : (EDAD_LOCAL = { id: BIZ.id, edad: K.edadDe(false, data?.min_age) }))),
    ]);
    if (error || !local) return filas;
    const min = new Map((pubs || []).map((x) => [x.id, x.min_age]));
    filas.forEach((o) => { o.edad_min = K.edadMayor(K.edadDe(false, min.get(o.id)), local.edad); });
  } catch { /* sin la columna o sin red: sin etiqueta */ }
  return filas;
}
/** La etiqueta de edad de una publicación de la lista («+21», «+16»…). */
const etiquetaEdadPub = (o) => {
  const K = globalThis.KlendarMarcas;
  // Edad 18 (9-12): sin +18; solo +21, +25 u «Otra» de más de 18.
  const e = o.edad_min ?? null;
  if (!e) return '';
  const txt = K ? K.etiquetaEdad(false, e, I18N.lang) : `+${e}`;
  const a11y = K ? K.etiquetaEdadA11y(false, e, I18N.lang) : '';
  return ` <span class="tag dim"${a11y ? ` aria-label="${esc(a11y)}"` : ''}>${esc(txt)}</span>`;
};
/** Una publicación del negocio (`my_business_offer`), o null. */
const miPublicacion = async (id) => (id ? ((await rpc('my_business_offer', { p_id: id })) || [])[0] || null : null);

/** Fecha para <input type="datetime-local">: la hora del negocio, sin zona. */
const toLocalInput = (iso) => KZ.aInput(iso, TZ);
/** Lo escrito en un datetime-local se lee como hora del negocio (no la del
 * ordenador) y se devuelve el instante en ISO. */
const fromLocalInput = (v) => KZ.deInput(v, TZ);

/** A71: qué decir al publicar algo que no sale tal cual (en revisión;
 * `offers.moderation_*`), o null. El alcohol ya no se marca (Edad 18, 9-12). */
async function textoRevisionOferta(id) {
  try {
    const { data: o } = await sb.from('offers').select('moderation_status, moderation_flags').eq('id', id).maybeSingle();
    if (!o) return null;
    const marcas = o.moderation_flags || [];
    if (o.moderation_status !== 'pending') return null;
    if (marcas.includes('offensive')) return I18N.t('Lo revisamos antes de publicarlo porque puede contener lenguaje ofensivo. Normalmente en menos de 24 h.');
    if (marcas.includes('tobacco') || marcas.includes('gambling')) return I18N.t('Lo revisamos antes de publicarlo porque menciona tabaco o apuestas. Normalmente en menos de 24 h.');
    return I18N.t('En revisión: la miramos pronto y sale en cuanto esté.');
  } catch { return null; }
}

/** «Cada semana» (revisión 3-12, A78): cada vez dura hasta 7 días (antes,
 * 24 h). Con más de un día, los días marcados se pisan si entre dos (dando la
 * vuelta a la semana) hay menos que lo que dura. Como la app. */
const REPITE_MAX_MIN = 7 * 24 * 60;
function repiteSePisa(dias, min) {
  if (dias.length < 2 || min <= 1440) return false;
  const d = [...dias].sort((a, b) => a - b);
  return d.some((x, i) => ((i + 1 < d.length ? d[i + 1] : d[0] + 7) - x) * 1440 < min);
}

/** «Otras fechas» que faltan por crear de una publicación (A79), en el
 * navegador: si algo falla a medias se sabe cuáles y al abrirla salen
 * puestas. Sin `fechas`, las lee (solo las que no han pasado). */
function fechasPendientes(offerId, fechas) {
  const k = `klendar.fechasPendientes.${offerId}`;
  try {
    if (fechas === undefined) {
      const ahora = Date.now();
      return (JSON.parse(localStorage.getItem(k) || '[]') || []).filter((f) => new Date(fromLocalInput(f)).getTime() > ahora);
    }
    if (fechas.length) localStorage.setItem(k, JSON.stringify(fechas));
    else localStorage.setItem(k, '[]');
  } catch { /* sin almacenamiento: como antes */ }
  return [];
}

// Modal sencillo (mismo patrón que el panel de administración).
// `enviar` (revisión 3-12, A84): se llama al pulsar con lo escrito; si
// devuelve un texto, es el error: el cuadro sigue abierto con lo escrito y el
// error debajo. Sin `enviar`, se cierra al pulsar, como siempre.
function modal({ title, intro, html = '', fields = [], submit = 'Guardar', danger = false, cancel = 'Cancelar', enviar = null }) {
  return new Promise((resolve) => {
    const d = $('#modal');
    const field = (f) => {
      if (f.type === 'select') return `<label class="f"><span>${esc(f.label)}</span><select name="${f.name}">${f.options.map((o) => `<option value="${esc(o[0])}" ${o[0] == f.value ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
      if (f.type === 'checkbox') return `<label class="f" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="${f.name}" ${f.value ? 'checked' : ''}><span>${esc(f.label)}</span></label>`;
      // Lo que se cuenta en directo («¿Cuántas personas?»): − / +.
      if (f.type === 'contador') return Contador.html({ name: f.name, etiqueta: f.label, valor: Number(f.value) || f.min, min: f.min, max: f.max, texto: f.texto });
      const extra = `${f.required ? 'required' : ''} ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''} ${f.maxlength ? `maxlength="${f.maxlength}"` : ''} ${f.min ? `min="${esc(f.min)}"` : ''} ${f.max ? `max="${esc(f.max)}"` : ''}`;
      const help = f.help ? `<small class="muted">${esc(f.help)}</small>` : '';
      if (f.type === 'textarea') return `<label class="f"><span>${esc(f.label)}</span><textarea name="${f.name}" rows="${f.rows || 5}" ${extra}>${esc(f.value ?? '')}</textarea>${help}</label>`;
      return `<label class="f"><span>${esc(f.label)}</span><input name="${f.name}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}" ${extra}>${help}</label>`;
    };
    d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>${intro ? `<p class="muted" style="margin:0">${intro}</p>` : ''}
      ${fields.map(field).join('')}
      ${html}
      ${enviar ? '<p class="err modal-err" role="alert"></p>' : ''}
      <div class="foot">${cancel ? `<button type="button" class="btn ghost" data-cancel>${esc(cancel)}</button>` : ''}<button type="submit" class="btn ${danger ? 'bad' : 'primary'}">${esc(submit)}</button></div></form>`;
    const form = $('form', d);
    // Sin campos es un «¿Seguro?»: en el móvil, en el centro; lo demás sube
    // desde abajo (panel.css).
    d.classList.toggle('confirma', !fields.length && !html);
    const close = (v) => {
      // Los otros cuadros que usan #modal (Crear, el wifi…) no la heredan.
      d.classList.remove('confirma'); d.onclick = null; d.onpointerdown = null; d.close(); resolve(v);
    };
    const c = $('[data-cancel]', d);
    if (c) c.onclick = () => close(null);
    d.oncancel = (e) => { e.preventDefault(); close(null); };
    // Tocar fuera (el hueco de arriba de la hoja) cancela, como en la app y
    // en «Cambiar de mes». Solo si el toque empieza y acaba fuera: al
    // seleccionar texto de un campo y soltar fuera, no.
    let fuera = false;
    d.onpointerdown = (e) => { fuera = e.target === d; };
    d.onclick = (e) => { if (fuera && e.target === d) close(null); };
    form.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(form); const out = {};
      for (const f of fields) out[f.name] = f.type === 'checkbox' ? form.elements[f.name].checked : (fd.get(f.name) ?? '').toString().trim();
      if (!enviar) { close(out); return; }
      const boton = $('[type=submit]', form);
      if (boton.disabled) return;
      const err = $('.modal-err', form);
      err.textContent = '';
      boton.disabled = true;
      boton.setAttribute('aria-busy', 'true');
      Promise.resolve().then(() => enviar(out)).catch((x) => friendly(x?.message || '')).then((fallo) => {
        boton.disabled = false;
        boton.removeAttribute('aria-busy');
        if (fallo) { err.textContent = fallo; return; }
        close(out);
      });
    };
    d.showModal();
  });
}
const confirmDlg = (title, text, opts = {}) => modal({ title, intro: text, submit: opts.submit || 'Confirmar', danger: opts.danger }).then((v) => v !== null);

/** Después de cerrar («Cerrado por hoy», unos «Días cerrados», un festivo
 * cerrado o «Cerrar hasta nuevo aviso»): si el cierre coge eventos con
 * reservas o con lista de espera (`closure_events`), se enseñan con
 * «Cancelar y avisar» (`cancel_offer`: anula las reservas y avisa a cada
 * persona y a la lista) y «Dejarlo». Como la app. Si la base no contesta, no
 * se pregunta: el cierre ya está hecho. */

/** Lo mismo con los encargos de esos días (Encargos, `closure_preorders`):
 * «Cancelar y avisar» (`cancel_closure_preorders`) o «Dejarlo». */
async function avisaEncargosDelCierre(params) {
  const dias = await rpc('closure_preorders', { p_business: BIZ.id, ...params }).catch(() => null);
  if (!Array.isArray(dias) || !dias.length) return;
  const n = dias.reduce((a, d) => a + (d.orders || 0), 0);
  const ok = await confirmDlg(
    bi(n === 1 ? 'Tienes un encargo para cuando cierras' : `Tienes ${n} encargos para cuando cierras`,
      n === 1 ? 'You have a pre-order for when you’re closed' : `You have ${n} pre-orders for when you’re closed`),
    esc(bi('Quien te encargó algo para esos días no sabe que cierras. «Cancelar y avisar» cancela los encargos y se lo decimos a cada persona. Si lo dejas, siguen en pie.', 'People who pre-ordered for those days don’t know you’re closing. “Cancel and let them know” cancels the pre-orders and we tell each person. If you leave it, they stay as they are.')),
    { submit: I18N.t('Cancelar y avisar'), danger: true });
  if (!ok) return;
  try {
    const r = await rpc('cancel_closure_preorders', { p_business: BIZ.id, ...params });
    if (r?.ok && r.cancelled) {
      toast(bi(r.cancelled === 1 ? 'Encargo cancelado. Se lo hemos dicho a quien lo hizo.' : `${r.cancelled} encargos cancelados. Se lo hemos dicho a cada persona.`,
        r.cancelled === 1 ? 'Pre-order cancelled. We’ve told the person who made it.' : `${r.cancelled} pre-orders cancelled. We’ve told each person.`));
    } else if (r?.ok === false) toast(friendly(r.error || ''), true);
  } catch (err) { toast(friendly(err.message), true); }
}

async function avisaEventosDelCierre(params) {
  // Después, los encargos de esos días (Encargos, `avisaEncargosDelCierre`).
  const encargos = () => (typeof avisaEncargosDelCierre === 'function' ? avisaEncargosDelCierre(params) : null);
  const eventos = await rpc('closure_events', { p_business: BIZ.id, ...params }).catch(() => null);
  if (!Array.isArray(eventos) || !eventos.length) { await encargos(); return; }
  const n = eventos.length;
  const linea = (e) => [
    e.event_at ? fmtDate(e.event_at) : '',
    e.reserved ? bi(e.reserved === 1 ? '1 plaza reservada' : `${fmtNum(e.reserved)} plazas reservadas`,
      e.reserved === 1 ? '1 place booked' : `${fmtNum(e.reserved)} places booked`) : '',
    e.waiting ? bi(e.waiting === 1 ? '1 persona en lista de espera' : `${fmtNum(e.waiting)} personas en lista de espera`,
      e.waiting === 1 ? '1 person on the waiting list' : `${fmtNum(e.waiting)} people on the waiting list`) : '',
  ].filter(Boolean).join(' · ');
  const r = await modal({
    title: bi(n === 1 ? 'Tienes un evento con reservas mientras cierras' : `Tienes ${n} eventos con reservas mientras cierras`,
      n === 1 ? "You have an event with bookings while you're closed" : `You have ${n} events with bookings while you're closed`),
    intro: esc(I18N.t('Quien tiene reserva o está en la lista de espera no sabe que cierras. «Cancelar y avisar» anula las reservas y se lo decimos a cada persona y a la lista de espera. Si lo dejas, el evento sigue en pie y las reservas siguen valiendo.')),
    // Con uno solo no hace falta elegir; con varios, marcados todos.
    fields: n === 1 ? [] : eventos.map((e, i) => ({ name: `e${i}`, type: 'checkbox', value: true, label: `${e.title} · ${linea(e)}` })),
    html: n === 1 ? `<p style="margin:0"><b>${esc(eventos[0].title)}</b><br><span class="muted">${esc(linea(eventos[0]))}</span></p>` : '',
    submit: I18N.t('Cancelar y avisar'),
    cancel: I18N.t('Dejarlo'),
    danger: true,
  });
  if (!r) { await encargos(); return; }
  const elegidos = n === 1 ? eventos : eventos.filter((_, i) => r[`e${i}`]);
  let hechos = 0;
  for (const e of elegidos) {
    try {
      const res = await rpc('cancel_offer', { p_offer: e.id });
      if (res?.ok) hechos++; else toast(friendly(res?.error || ''), true);
    } catch (err) { toast(friendly(err.message), true); }
  }
  if (hechos) {
    toast(bi(hechos === 1 ? 'Evento cancelado. Hemos avisado a quien tenía reserva y a la lista de espera.'
      : `${hechos} eventos cancelados. Hemos avisado a quien tenía reserva y a la lista de espera.`,
    hechos === 1 ? 'Event cancelled. We told everyone with a booking and the waiting list.'
      : `${hechos} events cancelled. We told everyone with a booking and the waiting list.`));
  }
  await encargos();
}

/** Una fecha y hora del CSV en el reloj del negocio («2026-11-17 10:30»), como
 * el CSV de la app: el timestamptz tal cual sale en UTC y, cerca de medianoche,
 * de otro día. */
const csvFecha = (iso) => (iso ? `${KZ.dia(iso, TZ)} ${new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: TZ,
}).format(new Date(iso))}` : '');

function downloadCsv(name, rows, cols) {
  const lines = [cols.map((c) => c[1]), ...rows.map((r) => cols.map((c) => {
    const v = typeof c[0] === 'function' ? c[0](r) : r[c[0]];
    if (v == null) return '';
    const t = String(v);
    return /^[=+\-@\t\r]/.test(t) ? `'${t}` : t;
  }))];
  const csv = lines.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `${name}-${KZ.hoy(TZ)}.csv`;
  a.click();
}

function table({ cols, rows, empty = 'Nada por aquí.' }) {
  if (!rows.length) return `<div class="tbl-wrap"><div class="empty">${esc(empty)}</div></div>`;
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr>${cols.map((c) => `<th ${c.num ? 'class="num"' : ''}>${esc(c.h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr data-i="${i}">${cols.map((c) => `<td ${c.num ? 'class="num"' : ''}${c.h ? ` data-label="${esc(I18N.t(c.h))}"` : ''}>${c.r(r, i)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
/** Un texto con negritas o datos dentro, que no se puede traducir trozo a trozo.
 * En los idiomas nuevos va el español por su diccionario (con huecos: «{n}
 * vistas»), porque muchos se pintan dentro de `translate="no"`. */
const bi = (es, en) => (I18N.lang === 'en' ? en : I18N.t(es));
/** Lo mismo con HTML dentro (`<b>44</b> códigos…`) pintado fuera de
 * `translate="no"`: en los idiomas nuevos va el español tal cual y lo traduce
 * el repaso de lo pintado, trozo a trozo. Con `bi`, una plantilla suelta del
 * diccionario («{x} a las {y}») cogía el HTML entero y lo dejaba a medias. */
const biTrozos = (es, en) => (I18N.lang === 'en' ? en : es);
const helpBox = (title, body) => `<details class="help"><summary>${esc(title)}</summary>${body}</details>`;

// ── Pantallas de editar: vacío y «Guardar» (Iván, 2-12; RUNBOOK §4zzz-vacios) ─
/** El estado vacío común de una pantalla de editar (como `EmptyState` en la
 * app): icono, para qué sirve, el botón principal de añadir y, si encajan,
 * atajos (`.vacio`, centrado). `principal` y cada atajo: { texto, attrs }
 * (los atributos para engancharle el clic). Sin `principal` (el personal),
 * solo el texto. */
function vacioEditor({ icono, titulo, texto, principal = null, atajos = [] }) {
  const boton = (b, clase) => `<button type="button" class="btn${clase}" ${b.attrs || ''}>${esc(b.texto)}</button>`;
  const botones = [principal && boton(principal, ' primary'), ...atajos.map((a) => boton(a, ''))].filter(Boolean);
  return `<section class="vacio vacio-editor full">
    <span class="vacio-ic" aria-hidden="true">${ms(icono)}</span>
    <h2>${esc(titulo)}</h2>${texto ? `<p>${esc(texto)}</p>` : ''}
    ${botones.length ? `<div class="vacio-botones">${botones.join('')}</div>` : ''}</section>`;
}

/** «Guardar» de una pantalla de editar (como `SaveBar` en la app): abajo y
 * fijo (`.barra-guardar`, con `--abajo`) y apagado hasta que hay cambios. Va
 * justo después del formulario `formId` (fuera de su rejilla, para poder
 * quedarse abajo del todo con poco contenido) y lo envía con `form=`. */
const barraGuardar = (formId, texto = I18N.t('Guardar')) => `<div class="barra-guardar">
  <button class="btn primary" type="submit" form="${esc(formId)}" disabled>${esc(texto)}</button></div>`;

/** Enciende o apaga el «Guardar» de `.barra-guardar` dentro de `form` según
 * `sucia()`: al escribir, al tocar y cuando algo se repinta (un diálogo que
 * añade un enlace, el editor del horario). Devuelve la función que lo
 * comprueba, para llamarla a mano. */
function activaGuardar(form, sucia) {
  const boton = () => document.querySelector(`.barra-guardar button[form="${form.id}"]`);
  let pendiente = false;
  const mira = () => {
    pendiente = false;
    const b = boton();
    if (!b || b.getAttribute('aria-busy') === 'true') return;
    let s = false;
    try { s = !!sucia(); } catch { s = true; }
    b.disabled = !s;
  };
  const luego = () => { if (!pendiente) { pendiente = true; setTimeout(mira, 0); } };
  ['input', 'change', 'click'].forEach((t) => form.addEventListener(t, luego));
  // (`aria-busy`: al acabar de guardar, `sinDobleEnvio` los vuelve a encender.)
  const obs = new MutationObserver(luego);
  obs.observe(form, { childList: true, subtree: true });
  if (boton()) obs.observe(boton(), { attributes: true, attributeFilter: ['aria-busy'] });
  mira();
  return mira;
}

// ── «Que vuelvan»: la misma forma en todas (parte D, Iván 30-11) ────────────
// Bonos, Tarjetas de sellos, Sorteos, Cupón, Cumpleaños y Agradecer se leen
// igual (como la app, `ComeBackToolView` de `widgets/come_back_tool.dart`;
// RUNBOOK de la app §4zzz-quevuelvan), de arriba abajo: una línea de qué es
// (la de Fidelizar) y, en las de una sola cosa, su estado · «¿Cómo
// funciona?» plegado · las cifras y de cuándo son · la lista (cada fila con
// su etiqueta y su flecha) o el vacío (título y una línea con un ejemplo; al
// empleado, qué verá aquí) · lo de las de una sola cosa (su formulario) ·
// «Crear…» (solo a quien crea) · «Escanear cliente» · lo demás.

/** El estado de lo creado, con la misma etiqueta en todas: en marcha (a la
 * venta, encendida, abierto, activado), en pausa (pausado o apagado), en
 * revisión y terminó (un sorteo sorteado o cancelado). */
const QV_CLASE = { live: 'st-active', paused: 'dim', review: 'warn', ended: 'dim' };
const qvEstadoTexto = (e) => (e === 'live' ? bi('En marcha', 'Active') : e === 'paused' ? bi('En pausa', 'Paused')
  : e === 'review' ? bi('En revisión', 'In review') : bi('Terminó', 'Ended'));
const qvEtiqueta = (e) => `<span class="tag ${QV_CLASE[e]} qv-estado" data-estado="${e}">${esc(qvEstadoTexto(e))}</span>`;
/** Una fila de la lista: el nombre con su estado, la primera línea en
 * negrita y las demás en gris, y la flecha si se abre (sin `href`, no: el
 * personal no cambia un bono). */
function qvFila({ titulo, estado, lineas = [], href }) {
  const dentro = `<div class="ts-top"><h2>${esc(titulo)}</h2>${qvEtiqueta(estado)}${href ? '<span class="ms" aria-hidden="true">chevron_right</span>' : ''}</div>
    ${lineas.filter(Boolean).map((l, i) => (i === 0 ? `<p class="ts-meta"><b>${esc(l)}</b></p>` : `<p class="muted">${esc(l)}</p>`)).join('')}`;
  return href ? `<a class="card tarjeta-sellos qv-fila" href="${esc(href)}">${dentro}</a>` : `<div class="card tarjeta-sellos qv-fila">${dentro}</div>`;
}
/** La página de una herramienta de «Que vuelvan». `filas` null en las de una
 * sola cosa (van en `cuerpo`); `cifras`, [[número, nombre]…]; `crear`,
 * { texto, href, desactivado, nota } o nada (quien no crea). El icono de
 * crear, `add_box` (el de Publicar): `add` no está en la fuente recortada. */
function qvPagina({ titulo, volver = '', frase, estado, ayuda, cifras = [], cifrasSinNada = false, periodo, filas = null, vacio, trasLista = '', cuerpo = '', crear, escanear = false, mas = '', pie = '' }) {
  const vacia = Array.isArray(filas) && !filas.length;
  const boton = !crear ? '' : `<p class="qv-crear">${crear.desactivado
    ? `<button class="btn primary" type="button" disabled>${ms('add_box')}<span>${esc(crear.texto)}</span></button>`
    : `<a class="btn primary" href="${esc(crear.href)}">${ms('add_box')}<span>${esc(crear.texto)}</span></a>`}</p>
    ${crear.nota ? `<p class="muted qv-nota">${esc(crear.nota)}</p>` : ''}`;
  return `${volver}
    <div class="page-head"><h1>${esc(titulo)}</h1></div>
    <div class="qv">
    <p class="muted qv-frase">${esc(frase)}</p>
    ${estado ? `<p class="qv-estado-linea">${qvEtiqueta(estado)}</p>` : ''}
    ${ayuda ? helpBox(bi('¿Cómo funciona?', 'How does it work?'), ayuda) : ''}
    ${cifras.length && (!vacia || cifrasSinNada) ? `<div class="kpis qv-cifras">${cifras.map(([n, l]) => `<div class="kpi"><b>${esc(fmtNum(n))}</b><span>${esc(l)}</span></div>`).join('')}</div>
    ${periodo ? `<p class="muted qv-periodo">${esc(periodo)}</p>` : ''}` : ''}
    ${Array.isArray(filas) ? `<div class="qv-lista">${vacia && vacio
    ? `<div class="empty qv-vacio"><b>${esc(vacio.titulo)}</b><br>${esc(vacio.linea)}</div>`
    : filas.join('')}${trasLista}</div>` : ''}
    ${cuerpo}
    ${boton}
    ${escanear ? `<p class="qv-escanear"><a class="btn ghost" href="/panel/validar">${ms('qr_code_scanner')}<span>${esc(bi('Escanear cliente', 'Scan customer'))}</span></a></p>` : ''}
    ${mas}
    ${pie}
    </div>`;
}

// ── Ofertas sugeridas que se repiten solas (alta rápida, 2026-11-05) ──────
// Las mismas que la app (`panel/sugerencias.js`, generado desde
// `tool/ofertas_sugeridas.json` de la app): títulos en los 8 idiomas, sus
// días, su hora y lo que dura. Un toque abre la hoja (título, precio, días,
// hora, duración) y «Publicar» deja la primera publicada y la regla hecha
// («Repetir cada semana»). Sin alcohol y sin rebajas sobre un precio.
// Días y precios con el idioma del panel (`LOC()`, también ca, gl y eu: antes
// salían en español; revisión general 3, P-9).
const sugLang = () => (['es', 'en', 'ca', 'gl', 'eu', 'fr', 'de', 'it'].includes(I18N.lang) ? I18N.lang : 'es');
const sugPrecio = (n) => new Intl.NumberFormat(LOC(), { style: 'currency', currency: 'EUR' }).format(n);
const sugTitulo = (s, precio) => (s.title[sugLang()] || s.title.es).replace('{precio}', sugPrecio(precio ?? s.price ?? 0));
const sugDia = (d) => new Date(2024, 0, 7 + d).toLocaleDateString(LOC(), { weekday: 'short' });
const sugHora = (h, m) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
function sugHorario(s, dias = s.days, at = s.at, min = s.min) {
  const [h, m] = at.split(':').map(Number);
  const fin = new Date(2024, 0, 1, h, m + min);
  const lista = [1, 2, 3, 4, 5, 6, 0].filter((d) => dias.includes(d)).map(sugDia).join(', ');
  return `${lista} · ${s.kind === 'event' ? at : `${at}–${sugHora(fin.getHours(), fin.getMinutes())}`}`;
}
/** Las del gremio del negocio activo (las generales si no tiene). */
async function sugerenciasDelNegocio() {
  const S = window.KLENDAR_SUGERENCIAS;
  if (!S) return [];
  await categoriaDelNegocio();
  const slug = CATS.find((c) => c.id === BIZ.category_id)?.slug;
  return S.ideas[S.grupos[slug] || 'general'] || S.ideas.general || [];
}
/** Lo que falta de la ficha, como en la app (`_FirstSteps.items`). */
function fichaFaltan(f) {
  const out = [{ titulo: 'Pon tu logo y una foto', href: '/panel/ficha/fotos', hecho: !!f.logo_url && !!f.cover_image_url }];
  if (!esOrganizador() && !esEntidad()) {
    out.push({ titulo: 'Pon tu horario', href: '/panel/ficha/horario', hecho: !!f.opening_hours && Object.keys(f.opening_hours).length > 0 });
    out.push({ titulo: 'Añade fotos del local', href: '/panel/ficha/fotos', hecho: (f.gallery || []).length >= 2 });
    const hecho = !!f.menu_url || (f.menu_images || []).length > 0;
    // La carta, con el nombre de su tipo; a un tipo sin carta (un
    // ayuntamiento) no se le pide, salvo que ya tenga algo (Iván, 18-11).
    if (hecho || cartaEncaja(f.category_id)) {
      out.push({ titulo: segunCarta([bi('Sube tu carta', 'Upload your menu'), bi('Pon tus servicios y precios', 'Add your services and prices'), bi('Pon tus productos y precios', 'Add your products and prices'), bi('Pon tus precios y tarifas', 'Add your prices and rates')], tipoCarta(f.category_id)),
      href: '/panel/carta', hecho });
    }
  }
  return out;
}
/** Lo que le falta a la ficha para salir antes en Sitios: 'ambos', 'horario'
 * o 'foto' (portada o una del local; el logo no cuenta), o null. Ya sale en
 * Sitios: los de ficha completa, antes (migración 20261274500000 de la app).
 * Como `_PlacesProfileNotice` en la app. */
function fichaSitiosFalta(f) {
  const h = f.opening_hours;
  const horario = !!h && typeof h === 'object' && !Array.isArray(h) && Object.keys(h).length > 0;
  const foto = !!String(f.cover_image_url || '').trim() || (f.gallery || []).some((g) => String(g || '').trim());
  return horario && foto ? null : !horario && !foto ? 'ambos' : !horario ? 'horario' : 'foto';
}
/** El aviso discreto (en tinta, sin coral) con el botón a lo que falta. */
function avisoFichaSitios(falta) {
  const [texto, href] = falta === 'ambos'
    ? ['Completa tu ficha: añade el horario y una foto para salir antes en Sitios.', '/panel/ficha']
    : falta === 'horario'
      ? ['Completa tu ficha: añade el horario para salir antes en Sitios.', '/panel/ficha/horario']
      : ['Completa tu ficha: añade una foto para salir antes en Sitios.', '/panel/ficha/fotos'];
  return `<div class="help aviso-ficha-sitios">${esc(I18N.t(texto))}
    <p style="margin:8px 0 0"><a class="btn sm" href="${href}">${ms('storefront')}${esc(I18N.t('Completar la ficha'))}</a></p></div>`;
}
const sugLista = (lista) => `<div class="sug-lista">${lista.map((s, i) => `<button type="button" class="sug" data-sug="${i}">
  <span><b>${esc(sugTitulo(s))}</b><small>${esc(sugHorario(s))}</small></span>${ms('chevron_right')}</button>`).join('')}</div>`;
function sugActiva(v, lista, alPublicar) {
  $$('[data-sug]', v).forEach((b) => { b.onclick = () => sugAbrir(lista[+b.dataset.sug], alPublicar); });
}
/** La primera vez que toca: hoy si aún queda (desde ahora, con media hora
 * por delante), si no el siguiente día marcado. Un evento, nunca hoy si ya
 * empezó. Como `firstSlot` de la app. */
function sugPrimera(dias, h, m, min, evento) {
  const ahora = new Date();
  for (let i = 0; i < 8; i++) {
    const d = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + i, h, m);
    if (!dias.includes(d.getDay())) continue;
    const fin = new Date(d.getTime() + min * 60e3);
    if (d > ahora) return { start: d, end: fin };
    if (!evento && fin - ahora >= 30 * 60e3) return { start: ahora, end: fin };
  }
  const d = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 7, h, m);
  return { start: d, end: new Date(d.getTime() + min * 60e3) };
}
async function sugAbrir(s, alPublicar) {
  const lang = sugLang();
  const evento = s.kind === 'event';
  const durs = [...new Set([60, 90, 120, 150, 180, 240, s.min])].sort((a, b) => a - b)
    .map((n) => [String(n), n % 60 ? `${Math.floor(n / 60)} h ${n % 60} min` : `${n / 60} h`]);
  const pendiente = BIZ.verification_status !== 'verified';
  const auto = sugTitulo(s);
  const r = await modal({
    title: I18N.t('Tu primera oferta, que se repite sola'),
    intro: esc(I18N.t(evento
      ? 'Cada fecha nueva sale sola una semana antes, a su hora.'
      : 'La primera sale en cuanto toque y después, sola cada semana a su hora.'))
      + (pendiente ? `<br>${esc(I18N.t('Se verá en cuanto verifiquemos tu negocio.'))}` : ''),
    submit: 'Publicar',
    fields: [
      { name: 'titulo', label: 'Título', value: auto, required: true, maxlength: 80 },
      ...(s.discount === 'price' ? [{ name: 'precio', label: 'Precio', value: String(s.price).replace('.', lang === 'en' ? '.' : ','), required: true }] : []),
      ...[[1, 'Lunes'], [2, 'Martes'], [3, 'Miércoles'], [4, 'Jueves'], [5, 'Viernes'], [6, 'Sábado'], [0, 'Domingo']]
        .map(([d, n]) => ({ name: `d${d}`, type: 'checkbox', label: n, value: s.days.includes(d) })),
      { name: 'hora', type: 'time', label: '¿A qué hora empieza?', required: true, value: s.at },
      { name: 'duracion', type: 'select', label: '¿Cuánto dura?', value: String(s.min), options: durs },
    ],
  });
  if (!r) return;
  const precio = s.discount === 'price' ? Number(String(r.precio).replace(',', '.').replace(/[^\d.]/g, '')) : null;
  if (s.discount === 'price' && !(precio > 0)) { toast('Pon el precio.', true); return; }
  const dias = [0, 1, 2, 3, 4, 5, 6].filter((d) => r[`d${d}`]);
  if (!dias.length) { toast('Marca al menos un día.', true); return; }
  let titulo = r.titulo.trim();
  if (titulo === auto && precio) titulo = sugTitulo(s, precio);
  if (titulo.length < 3) { toast('El título necesita al menos 3 caracteres.', true); return; }
  const [h, m] = r.hora.split(':').map(Number);
  const min = Number(r.duracion);
  const t = sugPrimera(dias, h, m, min, evento);
  const datos = {
    business_id: BIZ.id, kind: evento ? 'future_event' : 'flash_offer', title: titulo,
    discount: s.discount === 'free' ? { type: 'free', value: null }
      : s.discount === 'other' ? { type: 'other', value: (s.label || {})[lang] || (s.label || {}).es || null } : null,
    price_cents: precio ? Math.round(precio * 100) : null, currency: 'EUR',
    redeem_start_at: evento ? null : t.start.toISOString(), redeem_end_at: evento ? null : t.end.toISOString(),
    event_at: evento ? t.start.toISOString() : null, event_end_at: evento ? t.end.toISOString() : null,
    max_per_user: 1, audience: 'all', status: 'active',
  };
  try {
    const { data: fila, error } = await sb.from('offers').insert(datos).select('id').single();
    if (error) throw error;
    try {
      await rpc('save_offer_rule', { p_business: BIZ.id, p_offer: fila.id, p_weekdays: dias, p_start_time: r.hora, p_duration_min: min });
    } catch (e) {
      // Sin regla no es lo que ha pedido: se quita y, al reintentar, no sale dos veces.
      await sb.from('offers').delete().eq('id', fila.id);
      throw e;
    }
    hechoBreve('Publicada: se repite sola cada semana');
    alPublicar?.();
  } catch (e) { toast(friendly(e.message), true); }
}

// ── Sesión y negocio activo ─────────────────────────────────────────────────
const insecure = location.protocol === 'http:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
if (insecure) {
  document.body.innerHTML = '<div class="login"><h2>Conexión no segura</h2><p class="muted">Este panel solo funciona por HTTPS: <a href="https://klendar.app/panel">https://klendar.app/panel</a>.</p></div>';
  throw new Error('insecure');
}

let ME = null;
let BIZ = null;          // negocio activo
let BIZZES = [];         // todos los del usuario
let CATS = [];

/** Lo que `my_businesses` no trae del negocio activo: su zona horaria (para
 * todas las fechas del panel) y el motivo de rechazo en inglés. Se lee al
 * entrar y cada vez que se cambia de local; si falla, se deduce de las
 * coordenadas y, sin ellas, Madrid. */
async function preparaNegocio() {
  SUB = null;
  if (!BIZ) { TZ = KZ.MADRID; return; }
  // Bloqueado o en pausa: se sabe antes de pintar nada (el menú y las rutas).
  const cobroListo = cargaCobro();
  // Organizador sin local fijo (`no_fixed_venue`): sin las herramientas que
  // necesitan un local y con «Dónde» siempre en otro sitio. Sin la función,
  // como un negocio con local. Ayuntamiento, asociación u ONG (o a punto de
  // serlo): su panel no enseña plan, Fidelizar, RRPP ni partidos
  // (entidades.js). Las tres preguntas van a la vez (antes, una tras otra).
  const conLocal = BIZ.id;
  const orgP = rpc('business_is_organizer', { p_business: conLocal }).catch(() => false);
  // entidades.js carga detrás de panel.js: con la red lenta, esto llegaba
  // antes que él (sin `entCarga`) y el panel de una entidad salía como el de
  // un negocio más, con aforo, wifi, menú del día o pedidos por la dirección
  // (revision_d_check, WebKit). Se espera a que estén todos los scripts.
  const entidadLista = (async () => {
    if (document.readyState === 'loading') await new Promise((listo) => document.addEventListener('DOMContentLoaded', listo, { once: true }));
    return typeof entCarga === 'function' ? entCarga() : null;
  })();
  if (!KZ.valida(BIZ.time_zone)) {
    try {
      const { data } = await sb.from('businesses').select('time_zone, rejection_reason_en').eq('id', BIZ.id).maybeSingle();
      if (data) Object.assign(BIZ, data);
    } catch { /* se prueba abajo */ }
  }
  if (!KZ.valida(BIZ.time_zone)) {
    try {
      const fila = await rpc('business_profile', { p_id: BIZ.id });
      const perfil = Array.isArray(fila) ? fila[0] : fila;
      if (perfil) BIZ.time_zone = KZ.de(perfil);
    } catch { /* Madrid */ }
  }
  TZ = KZ.de(BIZ);
  const org = await orgP;
  if (BIZ?.id === conLocal) BIZ.no_fixed_venue = org === true;
  await entidadLista;
  await cobroListo;
  // Lo que sale en Negocio (antes de cerrar, partidos…) lo dice
  // `business_tools_overview` (panel/negocio.js): el menú ya no lo pregunta
  // aparte (dos peticiones menos al entrar y al cambiar de local).
}
/** Lo de «Antes de cerrar» del negocio (`before_closing_setup`), cuando se abre. */
let ANTES = null;
/** ¿El negocio activo es un organizador sin local fijo? (`preparaNegocio`). */
const esOrganizador = () => BIZ?.no_fixed_venue === true;
/** Lo que el panel no enseña a un organizador: necesita un local (tanda C). */
const SIN_LOCAL_FIJO = ['partidos', 'antes-de-cerrar', 'cartel-local', 'cerrados', 'menu-del-dia', 'wifi-clientes', 'aforo', 'festivo'];

/** A dónde volver después de entrar o de aceptar los términos: la página del
 * panel con lo que traía (el código de un QR escaneado sin sesión, «Crear a
 * partir de esta», ampliar una oferta, el día del calendario…) y nada más.
 * La dirección puede traer de todo (un `?email=` escrito a mano) y viajaba
 * entera en `?volver=`: solo pasan las pantallas del panel y los parámetros
 * de esta lista, cada uno con su forma. Siempre dentro de /panel. */
const VUELTA_PARAMS = {
  biz: /^[0-9a-f-]{36}$/i,
  codigo: /^[0-9a-f]{8,64}$/i,
  from: /^[0-9a-f-]{36}$/i,
  repeat: /^1$/,
  extend: /^[0-9a-f-]{36}$/i,
  estado: /^[a-z_]{1,20}$/,
  dia: /^\d{4}-\d{2}-\d{2}$/,
  day: /^\d{4}-\d{2}-\d{2}$/,
  idea: /^(1|before_closing)$/,
  primera: /^1$/,
  exclusiva: /^1$/,
  partido: /^[0-9a-f-]{36}$/i,
  editar: /^1$/,
};
function rutaDeVuelta() {
  // `/panel/<pantalla>` y hasta dos trozos más (`/panel/sellos/<id>/editar`).
  const m = /^\/panel\/([a-z0-9-]{1,30})((\/[A-Za-z0-9-]{1,40}){0,2})$/.exec(location.pathname);
  // No se mira en `PAGES`: sus ficheros cargan detrás y, sin sesión, esto
  // puede correr antes (el aviso de los encargos acababa en Hoy). El servidor
  // ya solo sirve el panel en sus pantallas (functions/_lib/panel.js).
  const conocida = !!m;
  const dentro = new URLSearchParams(location.search);
  const fuera = new URLSearchParams();
  if (dentro.has('alta')) fuera.set('alta', '1');
  // El idioma con el que venía el correo, también después de entrar.
  if (/^[a-z]{2}$/.test(dentro.get('lang') || '')) fuera.set('lang', dentro.get('lang'));
  // `/panel` (Hoy) también lleva los suyos (`/panel?biz=…`).
  if (conocida || location.pathname === '/panel') {
    for (const [k, re] of Object.entries(VUELTA_PARAMS)) {
      const val = dentro.get(k);
      if (val && re.test(val)) fuera.set(k, val);
    }
  }
  const resto = fuera.toString();
  return `${conocida ? `/panel/${m[1]}${m[2]}` : '/panel'}${resto ? `?${resto}` : ''}`;
}

/** Los códigos guardados sin conexión son de quien tenía la sesión: al salir
 * se olvidan (si no, los mandaría la siguiente persona que entre aquí). */
function olvidaColas() {
  // Lo que no se ha mandado, antes, aparte a nombre de quien lo escaneó
  // (revisión 3-12, A59; assets/cabecera-yo.js).
  window.KL_YO?.aparcaColas?.();
  try {
    // La lista primero (al borrar, Chromium puede reordenar las claves y se
    // saltaba alguna; limpieza RG, 16-12).
    const claves = [];
    for (let i = 0; i < localStorage.length; i++) claves.push(localStorage.key(i));
    for (const k of claves) {
      if (k && k.startsWith('klendar.cola.')) localStorage.removeItem(k);
      // El borrador a medias de «Publicar algo» (R1 · A-157 · C84): aquí
      // también, por si cabecera-yo.js viene de la caché sin ese prefijo.
      else if (k && k.startsWith('klendar.medias.')) localStorage.removeItem(k);
      // Las «Otras fechas» por crear (A79): igual (limpieza RG, M-4).
      else if (k && k.startsWith('klendar.fechasPendientes.')) localStorage.removeItem(k);
    }
    // Qué negocio llevabas: tampoco se queda para quien entre después. Ni los
    // toques de la puerta sin enviar ni la marca de cuenta completa (M-4).
    localStorage.removeItem('klendar.biz');
    sessionStorage.removeItem('klendar.biz');
    localStorage.removeItem('klendar.aforo.pendiente');
    localStorage.removeItem('klendar_cuenta_completa');
  } catch { /* sin permisos */ }
  // Y todo lo demás de la persona (assets/cabecera-yo.js: lo último de las
  // herramientas, los códigos sin conexión, los gustos…). Iván, 2-12.
  window.KL_YO?.olvida?.();
}

/** Dentro del panel, solo el menú del negocio, como el modo negocio de la
 * app (Iván, 23-11; RUNBOOK §4zzz-tabletojo): de la barra de la web se
 * quedan la campana y el idioma, y en lugar del logo, «Volver a Klendar»
 * (Descubre, como «Volver al modo cliente» de la app), con la brújula y no con
 * una flecha: la flecha parecía «atrás» y sacaba del panel. Las pestañas de
 * cliente, «Para negocios», tu cuenta y ☰ se esconden (panel.css,
 * `body.en-panel`). */
function cabeceraDePanel() {
  document.body.classList.add('en-panel');
  for (const wrap of document.querySelectorAll('header.top .wrap')) {
    if (wrap.querySelector('.panel-volver')) continue;
    const en = !!wrap.closest('[data-only="en"]');
    const a = document.createElement('a');
    a.className = 'panel-volver';
    a.href = en ? '/en/discover' : '/descubre';
    a.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 10.9c-.61 0-1.1.49-1.1 1.1s.49 1.1 1.1 1.1c.61 0 1.1-.49 1.1-1.1s-.49-1.1-1.1-1.1zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm2.19 12.19L6 18l3.81-8.19L18 6l-3.81 8.19z"/></svg>'
      + `<span>${esc(en ? 'Back to Klendar' : I18N.t('Volver a Klendar'))}</span>`;
    wrap.prepend(a);
  }
  menuConCabecera();
}

/** En el escritorio y la tablet tumbada (con menú lateral, desde 901 px), sin
 * barra de arriba (§4zzz-sinfoto, Iván 24-11): la campana va arriba del menú,
 * junto al logo, y «Volver a Klendar» y el idioma abajo, encima de la
 * sesión. En el móvil y la tablet en vertical (barra de abajo de 4) vuelven a
 * la cabecera mínima de siempre. Se mueven los mismos elementos (no copias):
 * la campana sigue con su cifra (/assets/cabecera.js) y el idioma con su
 * menú, y el lector y el teclado los encuentran donde se ven. */
function menuConCabecera() {
  const wrap = document.querySelector('header.top .wrap');
  const side = $('#side');
  if (!wrap || !side || side.querySelector('.side-pie')) return;
  const piezas = [wrap.querySelector('.panel-volver'), wrap.querySelector('.top-campana'), wrap.querySelector('details.idioma')].filter(Boolean);
  // Dónde estaba cada una, para devolverla al estrechar la ventana.
  const sitio = new Map(piezas.map((el) => {
    const marca = document.createComment('');
    el.before(marca);
    return [el, marca];
  }));
  const [volver, campana, idioma] = ['.panel-volver', '.top-campana', 'details.idioma'].map((s) => piezas.find((el) => el.matches(s)) || null);
  // La palabra «Idioma» al lado del código (en la cabecera solo se ve «ES»).
  const palabra = idioma?.querySelector('summary.idioma-b');
  if (palabra && !palabra.querySelector('.idioma-palabra')) {
    const t = document.createElement('span');
    t.className = 'idioma-palabra';
    t.textContent = I18N.t('Idioma');
    palabra.querySelector('[data-idioma-cod]')?.before(t);
  }
  const pie = document.createElement('div');
  pie.className = 'side-pie';
  side.querySelector('.me')?.before(pie);
  const arriba = side.querySelector('.side-cab');
  const ancho = matchMedia('(min-width: 901px)');
  const coloca = () => {
    if (ancho.matches) {
      if (campana) arriba.append(campana);
      for (const el of [volver, idioma]) if (el) pie.append(el);
    } else {
      idioma?.removeAttribute('open');
      for (const el of piezas) sitio.get(el).after(el);
    }
    document.body.classList.toggle('panel-sin-barra', ancho.matches);
  };
  // Abierto en el menú lateral (abajo del todo), que se vea entero.
  idioma?.addEventListener('toggle', () => {
    if (!idioma.open || !idioma.closest('#side')) return;
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    idioma.querySelector('.idioma-menu')?.scrollIntoView({ block: 'nearest', behavior: quieto ? 'auto' : 'smooth' });
  });
  coloca();
  ancho.addEventListener('change', coloca);
}

async function boot() {
  await window.KL_ENLACE(sb);
  const { data: { session } } = await sb.auth.getSession();
  // Sin sesión, el aviso de un enlace que no ha servido lo da «Tu cuenta».
  if (!session) return showLogin();
  ME = session.user;
  const aviso = window.KL_ENLACE.aviso(I18N.lang);
  if (aviso) toast(aviso, true);
  // Tus negocios y las categorías se piden ya, a la vez que los términos (antes
  // iban uno detrás de otro): solo leen, y si toca ir a otra pantalla se tiran.
  const negociosP = rpc('my_businesses').then((v) => ({ v }), (e) => ({ e }));
  // Todas las columnas: `category_group` (el grupo del selector de
  // categorías) solo existe con la migración 20261114100000.
  const categoriasP = Promise.resolve().then(() => sb.from('categories').select('*').order('position'))
    .then((r) => r.data || [], () => []);
  // Quien entró con Google y aún no ha aceptado los términos ni dicho su
  // edad lo hace primero en «Tu cuenta», y vuelve aquí. Igual si los aceptó
  // en una versión anterior a la vigente («Hemos actualizado los términos…»).
  try {
    const c = await rpc('my_consents');
    if (!c) { await sb.auth.signOut({ scope: 'local' }).catch(() => {}); return showLogin(); }
    // Y sin nombre (entró con un código por correo): «¿Cómo te llamas?». Y
    // sin fecha de nacimiento (A-07): Klendar es solo para mayores de 18.
    if (!c.terms_accepted_at || c.terms_outdated === true || c.has_birth_date === false
        || (c.has_display_name === false && !c.name_asked_at)) {
      // Solo los términos nuevos sin aceptar y viene a «Dar de baja el
      // negocio» (desde «Eliminar mi cuenta»): entra ahí, y a nada más.
      const soloTerminos = c.terms_accepted_at && c.terms_outdated === true && c.has_birth_date !== false
        && !(c.has_display_name === false && !c.name_asked_at);
      if (soloTerminos && currentRoute()[0] === 'baja') SOLO_BAJA = true;
      else {
        location.href = `/cuenta/ultimo-paso?volver=${encodeURIComponent(rutaDeVuelta())}`;
        return;
      }
    }
    try { localStorage.setItem('klendar_cuenta_completa', ME.id); } catch { /* sin almacenamiento */ }
  } catch {
    // Sin red o un error (A-07): sigue solo una cuenta que este navegador ya
    // vio completa (en «Tu cuenta» o aquí); otra va a «Un último paso», que
    // dice «No hemos podido comprobar tu cuenta» con «Reintentar».
    let completa = false;
    try { completa = localStorage.getItem('klendar_cuenta_completa') === ME.id; } catch { /* sin almacenamiento */ }
    if (!completa) {
      location.href = `/cuenta/ultimo-paso?volver=${encodeURIComponent(rutaDeVuelta())}`;
      return;
    }
  }
  $('#who').textContent = ME.email || ME.phone || '';
  // «Tus listas de RRPP» también desde el panel (revisión 3-12, A67): el
  // empleado de un local que es RRPP de otro no la encontraba. Como la app.
  rpc('my_promoter_roles', {}).then((roles) => {
    if (!Array.isArray(roles) || !roles.length || $('#meRrpp')) return;
    $('#logout').insertAdjacentHTML('beforebegin', `<a href="/cuenta/rrpp" id="meRrpp">${esc(I18N.t('Tus listas de RRPP'))}</a>`);
  }).catch(() => {});
  cabeceraDePanel();
  $('#app').hidden = false;
  // Mientras llegan tus negocios: la aguja, no la zona en blanco.
  if (!$('#view').childElementCount) $('#view').innerHTML = esqueletoPanel(currentRoute()[0] || 'hoy');

  const negocios = await negociosP;
  if (negocios.e) {
    const e = negocios.e;
    // La pantalla de error, centrada (`.vacio`, como en la app).
    $('#view').innerHTML = `<section class="vacio"><h2>${esc(I18N.t('Algo ha fallado'))}</h2><p>${esc(friendly(e.message))}</p><div class="vacio-botones"><button class="btn primary" data-recargar>${esc(I18N.t('Reintentar'))}</button></div></section>`;
    $('[data-recargar]', $('#view')).onclick = () => location.reload();
    return;
  }
  BIZZES = negocios.v;
  // Quien llega del registro de negocio trae ?alta=1: se limpia la dirección.
  if (new URLSearchParams(location.search).has('alta')) {
    // Siempre al alta (revisión 3-12, A89: con equipo se quedaba en Hoy de
    // ese local y un empleado no podía dar de alta lo suyo; la app ya abría
    // el alta). En `/panel/alta/…`, ahí mismo.
    const q = new URLSearchParams(location.search);
    q.delete('alta');
    const camino = currentRoute()[0] === 'alta' ? location.pathname : '/panel/alta';
    history.replaceState(null, '', `${camino}${q.toString() ? `?${q}` : ''}`);
  }
  // ?biz= (un aviso o un correo) manda; si no, el de esta pestaña (con dos
  // locales en dos pestañas, recargar una no la cambia al de la otra) y, si
  // no, el último usado.
  const pedido = bizPedido();
  if (!BIZZES.length) {
    if (!pedido || currentRoute()[0] === 'alta') return noBusiness();
    sinEseNegocio($('#view'));
    ponTitulo($('#view'));
    return;
  }
  const deEsta = bizDeLaPestana();
  const saved = lsGet('klendar.biz');
  BIZ = BIZZES.find((b) => b.id === pedido) || BIZZES.find((b) => b.id === deEsta) || BIZZES.find((b) => b.id === saved) || BIZZES[0];
  PREGUNTA_NEGOCIO = !pedido && !deEsta && BIZZES.length > 1 && DE_UN_CORREO.includes(currentRoute().join('/')) && !vieneDelPropioPanel();
  await preparaNegocio();
  renderBizPicker();
  CATS = await categoriasP;
  // Sin foto, el icono de la categoría de cada publicación (§4zzz-sinfoto).
  globalThis.KlendarSinFoto?.categorias(CATS);
  route();
  // Lo escaneado sin conexión se manda solo, en cualquier pantalla.
  vigilaColas();
}
// ── Qué local (los avisos, los correos y varias pestañas) ───────────────────
/** El local que pide la dirección (`?biz=`), si tiene forma de id. */
const bizPedido = () => {
  const b = new URLSearchParams(location.search).get('biz') || '';
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(b) ? b.toLowerCase() : null;
};
/** El que se estaba llevando en esta pestaña (`sessionStorage`). */
const bizDeLaPestana = () => { try { return sessionStorage.getItem('klendar.biz'); } catch { return null; } };
/** El elegido: en esta pestaña y, para la próxima vez, en el navegador. */
function recuerdaNegocio(id) {
  try { sessionStorage.setItem('klendar.biz', id); } catch { /* sin permisos */ }
  lsSet('klendar.biz', id);
}
/** Las pantallas a las que llevan los correos. Los enviados hasta ahora no
 * dicen de qué local son (`/panel/plan`): con varios, se pregunta una vez en
 * vez de abrir el último usado (dar de baja o pagar el que no era). */
const DE_UN_CORREO = ['plan', 'baja', 'informe', 'equipo', 'rrpp', 'ficha'];
let PREGUNTA_NEGOCIO = false;
/** ¿Se abrió desde el propio panel («Abrir en otra pestaña»)? */
const vieneDelPropioPanel = () => {
  try {
    const u = new URL(document.referrer);
    return u.origin === location.origin && /^\/panel(\/|$)/.test(u.pathname);
  } catch { return false; }
};
/** Pasa a otro de tus locales (quien llama pinta la pantalla después). */
async function cambiaNegocio(negocio) {
  BIZ = negocio;
  recuerdaNegocio(BIZ.id);
  for (const sel of $$('#bizSelect, #bizTop')) sel.value = BIZ.id;
  await preparaNegocio();
}
/** «¿De qué negocio?»: el correo no lo decía y tienes varios. */
function preguntaNegocio(v) {
  v.innerHTML = `<section class="vacio" aria-labelledby="queNegocioT">
      <span class="vacio-ic" aria-hidden="true">${ms('storefront')}</span>
      <h1 id="queNegocioT">${esc(I18N.t('¿De qué negocio?'))}</h1>
      <p>${esc(I18N.t('Tienes varios. Elige cuál quieres abrir.'))}</p>
      <div class="vacio-botones">${BIZZES.map((b) => `<button type="button" class="btn" data-negocio="${esc(b.id)}">${esc(b.name)}</button>`).join('')}</div></section>`;
  for (const b of $$('[data-negocio]', v)) {
    b.onclick = () => enBoton(b, async () => {
      PREGUNTA_NEGOCIO = false;
      await cambiaNegocio(BIZZES.find((x) => x.id === b.dataset.negocio));
      route();
    });
  }
}
/** El enlace es de un local que no es tuyo (te quitaron del equipo, ya no
 * está en Klendar, o el aviso era de otra cuenta). Antes se abría otro local
 * en su lugar, sin decirlo. La dirección se queda: con otra cuenta, sigue. */
function sinEseNegocio(v) {
  if (!BIZ) {
    $('#nav').innerHTML = '';
    $('#tabbar').innerHTML = '';
    $('.bizpick').hidden = true;
    $('#bizTop').hidden = true;
  }
  const quien = ME?.email || ME?.phone || '';
  v.innerHTML = `<section class="vacio" aria-labelledby="sinNegocioT">
      <span class="vacio-ic" aria-hidden="true">${ms('storefront')}</span>
      <h1 id="sinNegocioT">${esc(I18N.t('No puedes abrir este negocio'))}</h1>
      <p>${esc(I18N.t('Ya no estás en su equipo, el negocio ya no está en Klendar o el enlace era para otra cuenta.'))}</p>
      ${quien ? `<p class="muted">${esc(I18N.t('Has entrado con {cuenta}').replace('{cuenta}', quien))}</p>` : ''}
      <div class="vacio-botones">${BIZ
    ? `<a class="btn primary" href="/panel/hoy">${esc(I18N.t('Ir a {negocio}').replace('{negocio}', BIZ.name))}</a>`
    : `<a class="btn primary" href="/cuenta">${esc(I18N.t('Ir a tu cuenta'))}</a>`}
        <button type="button" class="btn" id="otraCuenta">${esc(I18N.t('Entrar con otra cuenta'))}</button></div></section>`;
  // Al cerrar la sesión, `onAuthStateChange` guarda aparte lo escaneado sin
  // conexión y lleva a entrar, con vuelta a esta misma dirección.
  $('#otraCuenta', v).onclick = (e) => enBoton(e.currentTarget, () => sb.auth.signOut({ scope: 'local' }));
}
/** Sin sesión: a la pantalla de entrar de siempre (la de «Tu cuenta»), que
 * devuelve aquí, a la misma página del panel, al entrar. Una sola cuenta y
 * una sola forma de entrar, como en la app. */
function showLogin() {
  ME = null;
  const aqui = rutaDeVuelta();
  // El idioma del panel sigue en la pantalla de entrar (llegar con
  // `?lang=fr` desde un correo y acabar en español no tiene sentido).
  const idioma = I18N.lang !== 'es' ? `lang=${encodeURIComponent(I18N.lang)}&` : '';
  // Desde «Dar de alta un negocio» (klendar.app/alta): a «Crea tu cuenta de
  // negocio» (quien ya la tiene, «¿Ya tienes cuenta? Entra»).
  const alta = new URLSearchParams(location.search).has('alta');
  location.replace(`/cuenta/${alta ? 'registro' : 'entrar'}?${idioma}destino=${encodeURIComponent(aqui)}${alta ? '&para=negocio' : ''}`);
}
async function noBusiness() {
  // El alta vive en ficha.js y entidades.js, que cargan detrás (ver `route`).
  if (document.readyState === 'loading') await new Promise((listo) => document.addEventListener('DOMContentLoaded', listo, { once: true }));
  $('#nav').innerHTML = '';
  $('#tabbar').innerHTML = '';
  $('.bizpick').hidden = true;
  $('#bizTop').hidden = true;
  const v = $('#view');
  try {
    await PAGES.alta(v);
    sinDobleEnvio(v);
    I18N.translate(v);
    ponTitulo(v);
  } catch (e) {
    v.innerHTML = `<section class="vacio"><h2>Algo ha fallado</h2><p>${esc(friendly(e.message))}</p><div class="vacio-botones"><button class="btn primary" data-recargar>Reintentar</button></div></section>`;
    $('[data-recargar]', v).onclick = () => location.reload();
    I18N.translate(v);
  }
}
/** El selector de local: en la barra lateral y, en el móvil, arriba (donde
 * la app pone «Nails & Co ▾»). Tus locales y, al final, «Nuevo negocio» (el
 * alta). Recuerda el último usado (`klendar.biz`). */
function renderBizPicker() {
  // Cada local dice lo más grave, uno solo (como «Cambiar de local» en la
  // app): parado por el cobro, cerrado y, si no, la verificación. El actual
  // es el elegido.
  const estado = (b) => {
    const hasta = b.paused_until ? new Date(b.paused_until) : null;
    return b.hold === 'blocked' ? I18N.t('Bloqueado')
      : b.hold === 'paused' ? I18N.t('En pausa')
      : hasta && hasta.getUTCFullYear() >= 9000 ? I18N.t('Cerrado hasta nuevo aviso')
      : hasta && hasta > new Date() ? I18N.t('Cerrado por hoy')
      : b.verification_status === 'rejected' ? I18N.t('Rechazado')
      : b.verification_status === 'pending' ? I18N.t('Pendiente de verificación')
      : '';
  };
  const opciones = BIZZES.map((b) => `<option value="${esc(b.id)}" ${b.id === BIZ.id ? 'selected' : ''}>${esc(b.name)}${estado(b) ? ` · ${esc(estado(b))}` : ''}</option>`).join('')
    + `<option value="__nuevo">${esc(bi('+ Nuevo negocio', '+ New business'))}</option>`;
  for (const sel of $$('#bizSelect, #bizTop')) {
    sel.innerHTML = opciones;
    sel.hidden = false;
    sel.onchange = async () => {
      const elegido = sel.value;
      if (elegido === '__nuevo') {
        sel.value = BIZ.id;
        go('/panel/alta');
        return;
      }
      if (!await puedeSalir()) { sel.value = BIZ.id; return; }
      PREGUNTA_NEGOCIO = false;
      await cambiaNegocio(BIZZES.find((b) => b.id === elegido));
      const [pag, param] = currentRoute();
      if (param) { go(`/panel/${pag}`); return; }
      // El `?biz=` de la dirección era del otro local: fuera (al recargar,
      // manda el elegido, que se recuerda en `klendar.biz`).
      const q = new URLSearchParams(location.search);
      if (q.has('biz')) { q.delete('biz'); history.replaceState(null, '', `${location.pathname}${q.toString() ? `?${q}` : ''}`); }
      route();
    };
  }
}

let saliendo = false;
$('#logout').onclick = async (e) => {
  e.preventDefault();
  if (!await puedeSalir({ cuenta: true })) return;
  // Códigos escaneados sin conexión sin mandar (revisión 3-12, A59): primero
  // se intenta; si no se puede, se dice que se guardan para cuando vuelvas.
  if (pendientesSinRed()) await enviaColas();
  const quedan = pendientesSinRed();
  if (quedan && !(await confirmDlg(
    bi(quedan === 1 ? 'Tienes 1 código sin enviar' : `Tienes ${quedan} códigos sin enviar`,
      quedan === 1 ? 'You have 1 code not sent yet' : `You have ${quedan} codes not sent yet`),
    I18N.t('Los escaneaste sin conexión. Se guardan en este dispositivo y se envían solos cuando vuelvas a entrar con esta cuenta.'),
    { submit: I18N.t('Cerrar sesión') }))) return;
  saliendo = true;
  olvidaColas();
  await sb.auth.signOut({ scope: 'local' }); // solo este navegador
  location.href = '/';
};
sb.auth.onAuthStateChange((ev, s) => {
  // Entra otra cuenta (en otra pestaña o aquí) con el panel abierto: el panel
  // era de la anterior (sus negocios); se olvida y se vuelve a abrir.
  if (ev === 'SIGNED_IN' && ME && s?.user && s.user.id !== ME.id) {
    olvidaColas();
    location.reload();
    return;
  }
  // También si se sale desde otra pestaña o desde «Tu cuenta». La cookie de
  // la edad (`klendar_18`) la pone la cuenta: al salir, fuera (RF22).
  if (ev === 'SIGNED_OUT') {
    olvidaColas();
    try { document.cookie = `klendar_18=; Max-Age=0; Path=/; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`; } catch { /* sin cookies */ }
  }
  if (ev === 'SIGNED_OUT' && !saliendo) showLogin();
  // Un enlace de «he olvidado la contraseña» antiguo que traiga aquí: la
  // contraseña nueva se pone en «Tu cuenta» y se vuelve al panel.
  if (ev === 'PASSWORD_RECOVERY') location.href = '/cuenta/nueva-clave?destino=%2Fpanel';
});

// ── Idioma ──────────────────────────────────────────────────────────────────
// El panel se escribió en español; la versión inglesa se pinta encima (ver
// i18n.js). Lo que no esté traducido se queda en español, nunca en blanco.
// La cabecera es la de toda la web (la misma en todas las páginas; Iván,
// 2026-11-02), con el selector de idioma de los ocho (/assets/cabecera.js):
// se queda la del idioma que toca (en uno nuevo, la española traducida, con
// sus enlaces públicos a la versión que le toca).
(() => {
  const en = I18N.lang === 'en';
  const nuevo = !en && I18N.lang !== 'es';
  // Con su idioma encendido en la web pública (§4zzz-web8) hay barra propia
  // (`data-only="fr"`): esa, y fuera la española.
  const propia = nuevo && $$(`[data-only="${I18N.lang}"]`).length > 0;
  // Las de los demás idiomas nuevos, fuera (llevan los mismos id que la buena).
  for (const el of $$('[data-only]')) if (/^(ca|gl|eu|fr|de|it)$/.test(el.dataset.only) && el.dataset.only !== I18N.lang) el.remove();
  if (propia) {
    for (const el of $$('[data-only="es"]')) el.remove();
    for (const el of $$(`[data-only="${I18N.lang}"]`)) el.hidden = false;
  }
  if (nuevo && I18N.pub === 'en' && !propia) {
    const es = $$('[data-only="es"]');
    const ing = $$('[data-only="en"]');
    es.forEach((bloque, i) => {
      const a1 = $$('a[href]', bloque);
      const a2 = ing[i] ? $$('a[href]', ing[i]) : [];
      if (a1.length !== a2.length) return;
      a1.forEach((a, j) => {
        const h = a.getAttribute('href');
        if (!/^\/(?!app\/|panel\/|en\/$)/.test(h)) return;
        a.setAttribute('href', a2[j].getAttribute('href'));
      });
    });
  }
  for (const el of $$(`[data-only="${en ? 'es' : 'en'}"]`)) el.remove();
  for (const el of $$(`[data-only="${en ? 'en' : 'es'}"]`)) {
    el.hidden = false;
    for (const b of $$('[data-cuenta-txt]', el)) b.dataset.cuentaTxt = I18N.t('Tu cuenta');
    for (const b of $$('[data-campana]', el)) b.dataset.n = I18N.t('Notificaciones, {n} sin leer');
  }
})();
I18N.translate(document.body);
window.KL_CABECERA?.();
document.documentElement.lang = I18N.lang;
document.title = `${I18N.t('Panel del negocio')} · Klendar`;
/** La pestaña del navegador (y el historial) dice la pantalla y el local:
 * «Reseñas · Bar Sonda · Klendar» (con varias abiertas no se distinguían). */
function ponTitulo(v, page = '') {
  // Hoy lleva la fecha de título: aquí, «Hoy».
  const h = page === 'hoy' ? I18N.t('Hoy') : ($('h1', v)?.textContent || '');
  const txt = h.replace(/\s+/g, ' ').trim().replace(/[.:…]+$/, '') || I18N.t('Panel del negocio');
  const partes = [txt.length > 60 ? `${txt.slice(0, 59).trim()}…` : txt];
  if (BIZ?.name && BIZ.name !== txt) partes.push(BIZ.name);
  document.title = `${partes.join(' · ')} · Klendar`;
}

// ── Navegación ──────────────────────────────────────────────────────────────
// Iconos que no están en la fuente recortada del panel (Material Symbols,
// solo los que ya se usaban): en SVG, con los trazos de Material.
const SVG = {
  calendario: 'M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Zm0 16H5V10h14v10Zm0-12H5V6h14v2Z',
  izq: 'M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z',
  der: 'M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z',
  salir: 'M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z',
  cerrar: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  // La pegatina de escaparate (el escaparate: «window» de Material).
  escaparate: 'M3 3v18h18V3H3zm8 16H5v-6h6v6zm0-8H5V5h6v6zm8 8h-6v-6h6v6zm0-8h-6V5h6v6z',
  vista: 'M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z',
  rejilla: 'M3 3h8v8H3V3zm2 2v4h4V5H5zm8-2h8v8h-8V3zm2 2v4h4V5h-4zM3 13h8v8H3v-8zm2 2v4h4v-4H5zm8-2h8v8h-8v-8zm2 2v4h4v-4h-4z',
  lista: 'M3 5h2v2H3V5zm4 0h14v2H7V5zM3 11h2v2H3v-2zm4 0h14v2H7v-2zm-4 6h2v2H3v-2zm4 0h14v2H7v-2z',
  // Series y repeticiones (event_repeat; no está en la fuente recortada).
  repite: 'M21 12V6c0-1.1-.9-2-2-2h-1V2h-2v2H8V2H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h7v-2H5V10h14v2h2zm-5.36 8c.43 1.45 1.77 2.5 3.36 2.5 1.93 0 3.5-1.57 3.5-3.5s-1.57-3.5-3.5-3.5c-.95 0-1.82.38-2.45 1H18v2h-4v-4h2v1.4c.9-.87 2.13-1.4 3.5-1.4 2.76 0 5 2.24 5 5s-2.24 5-5 5c-2.42 0-4.44-1.72-4.9-4h1.54z',
  // «Antes de cerrar» (shopping_bag).
  bolsa: 'M18 6h-2c0-2.21-1.79-4-4-4S8 3.79 8 6H6c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-6-2c1.1 0 2 .9 2 2h-4c0-1.1.9-2 2-2zm6 16H6V8h2v2c0 .55.45 1 1 1s1-.45 1-1V8h4v2c0 .55.45 1 1 1s1-.45 1-1V8h2v12z',
  // «Partidos que pones» (sports_soccer).
  partido: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 3.3 1.35-.95c1.82.56 3.37 1.76 4.38 3.34l-.39 1.34-1.35.46L13 6.7V5.3zm-3.35-.95L11 5.3v1.4L7.01 9.49l-1.35-.46-.39-1.34c1.01-1.57 2.56-2.77 4.38-3.34zM7.08 17.11l-1.14.1C4.73 15.81 4 13.99 4 12c0-.12.01-.23.02-.35l1-.73 1.38.48 1.46 4.34-.78 1.37zm7.42 2.48c-.79.26-1.63.41-2.5.41s-1.71-.15-2.5-.41l-.69-1.49.64-1.1h5.11l.64 1.11-.7 1.48zM14.27 15H9.73l-1.35-4.02L12 8.44l3.63 2.54L14.27 15zm3.79 2.21-1.14-.1-.79-1.37 1.46-4.34 1.39-.47 1 .73c.01.11.02.22.02.34 0 1.99-.73 3.81-1.94 5.21z',
  // RRPP (record_voice_over).
  // «Poner en la tele» (tv; no está en la fuente recortada).
  tele: 'M21 3H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h5v2h8v-2h5c1.1 0 1.99-.9 1.99-2L23 5c0-1.1-.9-2-2-2zm0 14H3V5h18v12z',
  // Grupos y empresas (groups).
  grupos: 'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
  rrpp: 'M9 13c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0-6c1.1 0 2 .9 2 2s-.9 2-2 2-2-.9-2-2 .9-2 2-2zm0 8c-2.67 0-8 1.34-8 4v3h16v-3c0-2.66-5.33-4-8-4zm6 5H3v-.99C3.2 18.29 6.3 17 9 17s5.8 1.29 6 2v1zM15.08 7.05c.84 1.18.84 2.71 0 3.89l1.68 1.69c2.02-2.02 2.02-5.07 0-7.27l-1.68 1.69zM20.07 2l-1.63 1.63c2.77 3.02 2.77 7.56 0 10.74L20.07 16c3.9-3.89 3.91-9.95 0-14z',
  // «Cola virtual» (format_list_numbered).
  cola: 'M2 17h2v.5H3v1h1v.5H2v1h3v-4H2v1zm1-9h1V4H2v1h1v3zm-1 3h1.8L2 13.1v.9h3v-1H3.2L5 10.9V10H2v1zm5-6v2h14V5H7zm0 14h14v-2H7v2zm0-6h14v-2H7v2z',
  // «Crear» (add, el «+» de la app; no está en la fuente recortada).
  mas: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  // Aviso (info) y carné que hay que enseñar (school).
  info: 'M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z',
  school: 'M12 3 1 9l4 2.18v6L12 21l7-3.82v-6l2-1.09V17h2V9L12 3zm6.82 6L12 12.72 5.18 9 12 5.28 18.82 9zM17 15.99l-5 2.73-5-2.73v-3.72L12 15l5-2.73v3.72z',
  // QR que lleva a otra web en «Validar códigos» (gpp_maybe; no está en la
  // fuente recortada y salía «G»).
  // Pendiente de verificación (hourglass_top: no está en la fuente recortada).
  reloj: 'M6 2l.01 6L10 12l-3.99 4.01L6 22h12v-6l-4-4 4-3.99V2H6zm10 14.5V20H8v-3.5l4-4 4 4z',
  gpp_maybe: 'M12 2 4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm6 9.09c0 4-2.55 7.7-6 8.83-3.45-1.13-6-4.82-6-8.83v-4.7l6-2.25 6 2.25v4.7zM11 15h2v2h-2zm0-8h2v6h-2z',
};
const svg = (n, s = 20) => `<svg class="ms svg" viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true"><path fill="currentColor" d="${SVG[n]}"/></svg>`;
const icono = (n) => (SVG[n] ? svg(n) : ms(n));

// ── Las cuatro secciones, como el modo negocio de la app ────────────────────
// (Iván, 23-11; RUNBOOK §4zzz-panelapp). Hoy · Validar · Publicar · Negocio,
// con los mismos nombres, iconos y orden que la barra de la app, las cuatro
// iguales. El personal ve tres (sin Publicar) y una entidad, «Entidad» con su
// icono. En el escritorio y la tablet en horizontal, a la izquierda, con los
// grupos de Negocio debajo (siempre a la vista: son cinco); en el móvil y la
// tablet en vertical, abajo, como la app. Antes: un menú con «Resumen»,
// «Lo esencial», «Más herramientas», «Tu negocio»… y una barra «Lo
// principal» distinta en el móvil.
//
// Cada pantalla de siempre sigue en su dirección (`/panel/ficha`,
// `/panel/sellos`…) y marca su sección y su grupo.
const SECCIONES = [
  ['hoy', 'today', 'Hoy'],
  ['validar', 'qr_code_scanner', 'Validar'],
  ['publicar', 'add_box', 'Publicar'],
  ['negocio', 'storefront', 'Negocio'],
];
/** Los grupos de Negocio, en el orden de la app (`BizToolSection`): su
 * dirección (`/panel/negocio/<grupo>`) y las pantallas que cuentan como suyas
 * (para marcarlo en el menú). Lo delicado y «Salir del equipo» van al final
 * de Negocio, sin entrada propia (como la app). */
const GRUPOS_NEGOCIO = [
  // Arriba, la lista de lo publicado (antes en Publicar), «Lo que se repite» y
  // el Calendario (§4zzz-pubfacil de la app, parte 3).
  ['publicaciones', ['publicaciones', 'series', 'calendario']],
  ['tu-ficha', ['ficha', 'carta', 'cerrados', 'resenas', 'preguntas', 'estaba-cerrado']],
  ['que-vuelvan', ['fidelizar', 'sellos', 'puntos', 'bonos', 'cupon', 'cumpleanos', 'habituales', 'mensajes', 'sorteos']],
  ['en-el-local', ['cola', 'aforo', 'pedidos', 'encargos', 'encargos-cosas', 'menu-del-dia', 'antes-de-cerrar', 'wifi-clientes', 'cartel-local', 'tele', 'partidos', 'grupos']],
  ['agenda-y-equipo', ['equipo', 'rrpp']],
  ['cifras', ['informe', 'plan', 'ayuda']],
];
/** La sección de una pantalla. Lo de publicar es de Publicar para quien
 * gestiona; el personal no tiene Publicar (la lista de lo publicado, de solo
 * mirar, cuelga de Hoy, como «Ver todo» de la app). */
function seccionDe(page) {
  if (page === 'alta') return null;
  // La lista de lo publicado vive en Negocio (§4zzz-pubfacil); el formulario
  // (`/panel/publicaciones/<id>`), en Publicar.
  if (page === 'publicaciones' && !currentRoute()[1]) return 'negocio';
  if (['hoy', 'festivo'].includes(page)) return 'hoy';
  if (['validar', 'momento'].includes(page)) return 'validar';
  if (['publicar', 'publicaciones', 'novedades', 'asistentes', 'cartel'].includes(page)) return gestiona() && !bloqueado() ? 'publicar' : 'hoy';
  return 'negocio';
}
const grupoDe = (page) => (GRUPOS_NEGOCIO.find(([, ps]) => ps.includes(page)) || [])[0] || null;
/** Las secciones que ve este papel: el personal, sin Publicar (como la app). */
const seccionesVisibles = () => SECCIONES.filter(([k]) => k !== 'publicar' || gestiona());
/** Icono y nombre de una sección: «Negocio» o, en una entidad, «Entidad»
 * con su icono (la app, `bizModeTabEntity`). */
const nombreSeccion = ([k, ic, txt]) => (k === 'negocio' && typeof esEntidad === 'function' && esEntidad()
  ? ['account_balance', bi('Entidad', 'Organisation')] : [ic, bi(txt, { Hoy: 'Today', Validar: 'Validate', Publicar: 'Publish', Negocio: 'Business' }[txt])]);

/** En una entidad, sus palabras: «Tu entidad», «Dar de baja la entidad»…
 * (Iván, 20-11; §4zzz-propent). Lo demás, tal cual. */
const PALABRAS_ENTIDAD = {
  'Tu negocio': 'Tu entidad',
  'Dar de baja el negocio': 'Dar de baja la entidad',
  '← Dar de baja el negocio': '← Dar de baja la entidad',
  'Eliminar el negocio': 'Eliminar la entidad',
  'Traspasar el negocio': 'Traspasar la entidad',
  'Descargar los datos del negocio': 'Descargar los datos de la entidad',
  'Solo el propietario puede dar de baja el negocio.': 'Solo el propietario puede dar de baja la entidad.',
  'Cartel del local': 'Cartel «Sigue nuestra agenda»',
};
const palabraEntidad = (t) => (t && typeof esEntidad === 'function' && esEntidad() && PALABRAS_ENTIDAD[t]) || t;
/** Lo mismo en una pantalla ya pintada (antes de traducirla): los títulos y
 * botones de «Dar de baja», la ficha… sin tocar cada plantilla. */
function palabrasEntidadEn(root) {
  if (!root || typeof esEntidad !== 'function' || !esEntidad()) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const t = n.nodeValue.trim();
    if (t && PALABRAS_ENTIDAD[t]) n.nodeValue = n.nodeValue.replace(t, PALABRAS_ENTIDAD[t]);
  }
}
/** «Esta sección es del propietario o de un encargado»: el único aviso para
 * el personal que llega a algo que no es suyo, por la dirección, un enlace o
 * «Nueva oferta» (antes había dos distintos; Iván, 20-11). Con el candado y
 * salida a Hoy, centrado como las pantallas vacías. */
function pintaSoloGestion(v) {
  v.innerHTML = `<section class="vacio" aria-labelledby="soloGestionT">
      <span class="vacio-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/></svg></span>
      <h1 id="soloGestionT">Esta sección es del propietario o de un encargado</h1>
      <div class="vacio-botones"><a class="btn primary" href="/panel/hoy">Ir a Hoy</a></div></section>`;
  I18N.translate(v);
}

/** «Negocio ›» encima del título de una herramienta (en una entidad,
 * «Entidad ›»), como «Tu cuenta › Ajustes»: en el móvil no había forma de
 * subir un nivel desde la propia pantalla. Va fuera de la caja de la pantalla
 * (hay algunas que se repintan solas). Las de dentro de una herramienta y las
 * que ya dicen de dónde cuelgan, con lo suyo. */
const CON_SU_VUELTA = ['negocio', 'baja', 'cartel-local'];
function migaNegocio(page, param) {
  if (param || seccionDe(page) !== 'negocio' || CON_SU_VUELTA.includes(page)) return null;
  const p = document.createElement('p');
  p.className = 'crumbs miga-negocio';
  p.dataset.de = page;
  const grupo = grupoDe(page);
  const [href, txt] = page === 'encargos-cosas' ? ['/panel/encargos', bi('Encargos', 'Pre-orders')]
    : [grupo && !bloqueado() ? `/panel/negocio/${grupo}` : '/panel/negocio', nombreSeccion(SECCIONES[3])[1]];
  p.innerHTML = `<a href="${href}">${esc(txt)}</a> <span aria-hidden="true">›</span>`;
  return p;
}

/** El menú de la izquierda y la barra de abajo: las mismas secciones. En el
 * menú, debajo de Negocio, sus grupos (los que tiene este papel y este
 * negocio, `negGrupos` de panel/negocio.js); el de la pantalla abierta,
 * marcado. La sección de una pantalla de dentro se marca como «actual»
 * (`aria-current="true"`); su portada, como la página. */
function renderNav(current) {
  const [, param] = currentRoute();
  const sec = seccionDe(current);
  const secs = seccionesVisibles();
  const grupo = sec === 'negocio' ? (current === 'negocio' ? param || null : grupoDe(current)) : null;
  const marca = (on, tipo) => (on ? ` aria-current="${tipo}"` : '');
  const grupos = !bloqueado() && typeof negGrupos === 'function' ? negGrupos().filter(([g]) => g !== 'delicado') : [];
  $('#nav').innerHTML = secs.map((s) => {
    const [ic, txt] = nombreSeccion(s);
    const on = sec === s[0];
    const portada = on && current === s[0] && !(s[0] === 'negocio' && param);
    const a = `<a class="nav${on ? ' on' : ''}" href="/panel/${s[0]}"${marca(on, portada ? 'page' : 'true')}>${icono(ic)}<span>${esc(txt)}</span></a>`;
    if (s[0] !== 'negocio' || !grupos.length) return a;
    return `${a}<ul class="nav-sub" aria-label="${esc(txt)}">${grupos.map(([g, titulo]) => `<li><a href="/panel/negocio/${g}"${grupo === g
      ? ` class="on"${marca(true, current === 'negocio' ? 'page' : 'true')}` : ''}>${esc(titulo)}</a></li>`).join('')}</ul>`;
  }).join('');
  $('#tabbar').innerHTML = secs.map((s) => {
    const [ic, txt] = nombreSeccion(s);
    const on = sec === s[0];
    return `<a href="/panel/${s[0]}"${on ? ' class="on"' : ''}${marca(on, current === s[0] ? 'page' : 'true')}>${icono(ic)}<span>${esc(txt)}</span></a>`;
  }).join('');
  $('#tabbar').style.setProperty('--n', String(secs.length));
}
// ── Direcciones ─────────────────────────────────────────────────────────────
// Sin `#` (Iván, 24-11; RUNBOOK §4zzz-panellimpio), como el admin: `/panel` es
// Hoy y cada pantalla va en su ruta (`/panel/validar`, `/panel/sellos/<id>`,
// `/panel/publicar?estado=draft`). El servidor sirve esta misma página en
// todas (functions/_lib/panel.js, `SECCIONES_PANEL`). Los enlaces de dentro
// se abren sin recargar (`go`, con `history.pushState`) y «Atrás» y
// «Adelante» vuelven a pintar (`popstate`). Los enlaces viejos con almohadilla
// (los de antes del 24-11) ya no llevan a ningún apartado: el `#` se quita de la
// barra sin moverse de donde se está.
const currentRoute = () => (location.pathname.replace(/^\/panel\/?/, '').replace(/\/+$/, '') || 'hoy').split('/');
/** ¿Es `ruta` (sin `?`) una pantalla del panel? (`/panel`, `/panel/sellos/x`). */
const esPantalla = (ruta) => ruta === '/panel' || (/^\/panel\/[a-z0-9-]+(\/[^/]+)*$/.test(ruta) && Object.hasOwn(PAGES, ruta.split('/')[2]));
/** Lo que se está viendo: la ruta con su `?…` (sin el `#`). */
const aqui = () => location.pathname + location.search;
const sinAlmohadilla = () => {
  if (location.hash || location.href.endsWith('#')) history.replaceState(history.state, '', aqui());
};
sinAlmohadilla();
/** `destino` (ruta y `?…`) con el `?lang=` de ahora, si lo hay y no lleva otro. */
function conIdioma(destino) {
  const u = new URL(destino, location.origin);
  const lang = new URLSearchParams(location.search).get('lang');
  if (lang && !u.searchParams.has('lang')) u.searchParams.set('lang', lang);
  return u.pathname + u.search;
}
/** Cambia la dirección sin pintar nada ni dejar la de antes en «Atrás». */
function cambiaDireccion(destino) { history.replaceState(null, '', conIdioma(destino)); }
/** A otra pantalla del panel (`/panel/sellos/x`, `/panel/publicar?estado=draft`),
 * sin recargar. Con `reemplaza`, sin dejar la de ahora en «Atrás». A la misma
 * en la que se está, nada (como un `#` igual al de antes). Se pinta justo
 * después, como el `hashchange` de antes. El `?lang=` de un correo se queda
 * (si no, al recargar cambiaría el idioma). */
function go(destino, reemplaza = false) {
  const nueva = conIdioma(destino);
  if (nueva === aqui() && !location.hash) return;
  history[reemplaza ? 'replaceState' : 'pushState'](null, '', nueva);
  setTimeout(cambiaDePantalla, 0);
}
const PAGES = {};
/** El esqueleto de cada pantalla mientras carga (§4zzz-cargas, P3; los tipos,
 * assets/esqueleto.js). Una pantalla nueva: aquí también (lo mira
 * tools/esqueletos_check.py en el pre-push). */
const ESQUELETO_DE = {
  hoy: ['hoy'],
  publicar: ['publicar', 'publicaciones'],
  cifras: ['informe'],
  menu: ['negocio'],
  calendario: ['calendario'],
  validar: ['validar'],
  lista: ['resenas', 'preguntas', 'equipo', 'asistentes', 'mensajes', 'habituales', 'grupos', 'rrpp', 'sorteos', 'bonos',
    'sellos', 'series', 'cola', 'pedidos', 'encargos', 'encargos-cosas', 'partidos', 'fidelizar', 'puntos'],
  filas: ['ficha', 'novedades', 'cerrados', 'estaba-cerrado', 'ayuda'],
  formulario: ['alta', 'plan', 'baja', 'cumpleanos', 'cupon', 'festivo', 'menu-del-dia', 'wifi-clientes', 'tele',
    'cartel', 'cartel-local', 'carta', 'antes-de-cerrar', 'momento', 'aforo'],
};
const esqueletoPanel = (pagina) => window.KL_ESQUELETO(
  Object.keys(ESQUELETO_DE).find((t) => ESQUELETO_DE[t].includes(pagina)) || 'lista', I18N.t('Cargando…'), true);
// Cada pintada lleva su número: si mientras carga una se pide otra (cambiar
// de negocio y de pantalla seguido), lo que termine tarde no pisa ni saca
// errores sobre la nueva.
let RUTA_N = 0;
/** Un botón suelto (no de formulario) que lanza algo: mientras trabaja,
 * desactivado, con la aguja en su sitio (`.mov-ocupado`, sin cambiar de ancho)
 * y `aria-busy`; no se manda dos veces (§4zzz-cargas; como `ocupado()` de «Tu
 * cuenta»). Los errores los atiende `trabajo`. */
async function enBoton(boton, trabajo) {
  if (!boton || boton.disabled) return undefined;
  boton.disabled = true;
  boton.classList.add('mov-ocupado');
  boton.setAttribute('aria-busy', 'true');
  try { return await trabajo(); } finally {
    if (boton.isConnected) {
      boton.disabled = false;
      boton.classList.remove('mov-ocupado');
      boton.removeAttribute('aria-busy');
    }
  }
}
/** Un formulario no se manda dos veces: mientras trabaja, sus botones de
 * enviar se bloquean. Se aplica solo a los formularios de cada pantalla. */
function sinDobleEnvio(caja) {
  for (const form of caja.querySelectorAll('form')) {
    const original = form.onsubmit;
    if (!original || form.dataset.unaVez) continue;
    form.dataset.unaVez = '1';
    let ocupado = false;
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (ocupado) return;
      ocupado = true;
      // También los de fuera que lo envían con `form=` (la barra de «Guardar»).
      const botones = [...form.querySelectorAll('button[type=submit], button:not([type])'),
        ...(form.id ? document.querySelectorAll(`button[type=submit][form="${form.id}"]`) : [])];
      // El que se ha pulsado se funde en la rueda (GLOSARIO, «Botón
      // ocupado»: `.mov-ocupado`, sin cambiar de ancho).
      const pulsado = e.submitter && botones.includes(e.submitter) ? e.submitter : botones[0];
      botones.forEach((b) => { b.disabled = true; });
      pulsado?.classList.add('mov-ocupado');
      pulsado?.setAttribute('aria-busy', 'true');
      try { await original.call(form, e); } finally {
        ocupado = false;
        botones.forEach((b) => { b.disabled = false; });
        pulsado?.classList.remove('mov-ocupado');
        pulsado?.removeAttribute('aria-busy');
      }
    };
  }
}

/** Marca un campo con error: borde y tiembla una vez (GLOSARIO, «Campo con
 * error»; web `[aria-invalid]`, el temblor lo pone site.css). Si ya estaba
 * marcado, vuelve a temblar. Se desmarca al escribir en él. */
function marcaCampo(el) {
  if (!el) return;
  el.removeAttribute('aria-invalid');
  void el.offsetWidth;
  el.setAttribute('aria-invalid', 'true');
  el.addEventListener('input', () => el.removeAttribute('aria-invalid'), { once: true });
}
// Lo que el propio navegador da por malo al enviar (obligatorio y vacío,
// fuera de rango…) también se marca y tiembla, en las pantallas y en los
// diálogos del panel; el aviso del navegador sigue saliendo.
document.addEventListener('invalid', (e) => {
  if (e.target instanceof HTMLElement && e.target.closest('#app, #modal')) marcaCampo(e.target);
}, true);

// Lo que no es de un empleado: solo propietario y encargados (como la app).
// «Regalo de cumpleaños» no está: el personal lo ve, en solo lectura. Las
// tarjetas de sellos tampoco (20261283400000): el personal las ve y suma o
// quita sellos a mano; crear, cambiar, poner a 0 y entregar sin código, no.
const SOLO_GESTION = ['carta', 'novedades', 'mensajes', 'ficha', 'cerrados', 'equipo', 'cartel-local', 'tele', 'rrpp', 'antes-de-cerrar', 'grupos', 'plan', 'menu-del-dia', 'wifi-clientes', 'festivo'];

// ── Salir con cambios sin guardar ───────────────────────────────────────────
// Una vista con cambios se apunta aquí: si se va a otra pantalla, se vuelve
// a la de antes y se pregunta. `dentro(ruta)` dice qué rutas no cuentan como
// salir (los pasos del alta entre sí).
let GUARDA = null;
/** La dirección de la pantalla pintada (para volver a ella si no se sale). */
let RUTA_ANTES = aqui();
/** La de antes de la pintada (R1 · A-157 · C85: al guardar una publicación
 * que se editaba desde Hoy, Cifras, una ficha…, se vuelve allí). */
let RUTA_PREVIA = null;
async function confirmaSalir() {
  return confirmDlg(I18N.t('¿Salir sin guardar?'), I18N.t('Hay cambios que todavía no has guardado.'),
    { submit: I18N.t('Salir sin guardar'), danger: true });
}
/** Un formulario suelto de una herramienta (un bono, una tarjeta, un
 * encargo, un mensaje): si lo escrito ha cambiado, salir pregunta. Se compara
 * con lo que había (deshacer un cambio a mano no pregunta) y se llama con el
 * formulario ya pintado. `extra`: lo que no es un campo (la foto). Lo que se
 * guarda al tocarlo lleva `data-al-momento` y no cuenta. Al guardar o borrar,
 * `GUARDA = null` antes de irse. */
function guardaFormulario(f, extra = () => '') {
  const estado = () => JSON.stringify([extra(), [...f.querySelectorAll('input:not([type="file"]):not([data-al-momento]), select, textarea, [aria-pressed]')]
    .map((x) => (x.hasAttribute('aria-pressed') ? x.getAttribute('aria-pressed') : ['checkbox', 'radio'].includes(x.type) ? x.checked : x.value))]);
  const antes = estado();
  GUARDA = { sucia: () => f.isConnected && estado() !== antes };
}
window.addEventListener('beforeunload', (e) => {
  if (GUARDA && GUARDA.sucia()) { e.preventDefault(); e.returnValue = ''; }
  // A-211: sin red, recargar o cerrar deja sin panel hasta que vuelva (la web
  // no se guarda para abrirse sin conexión). Los códigos guardados siguen en
  // este navegador, pero la puerta se quedaría sin pantalla: se pregunta.
  else if (navigator.onLine === false && (pendientesSinRed() > 0 || /^\/panel\/(validar|puerta|rrpp|aforo|cola)/.test(location.pathname))) {
    e.preventDefault(); e.returnValue = '';
  }
});
// A-211: al quedarse sin red, una vez por corte, qué pasa con lo que se escanea.
window.addEventListener('offline', () => {
  toast(I18N.t('Sin conexión: no recargues ni cierres el panel. Lo que valides se guarda aquí y se envía al volver la red.'));
});
/** El enrutador pregunta aquí antes de pintar otra pantalla. Una vista
 * puede preguntar a su manera (`GUARDA.preguntaSalir`: «Publicar algo» nuevo,
 * con «Guardar borrador», C84); `cuenta` (cerrar sesión) pregunta lo de
 * siempre: lo que se guarda en el navegador se borra al salir de la cuenta. */
async function puedeSalir({ cuenta = false } = {}) {
  const destino = aqui();
  if (!GUARDA || !GUARDA.sucia() || (GUARDA.dentro && GUARDA.dentro(destino))) {
    if (destino !== RUTA_ANTES) RUTA_PREVIA = RUTA_ANTES;
    RUTA_ANTES = destino;
    return true;
  }
  // Se vuelve a la pantalla de antes sin pintarla otra vez y se pregunta.
  history.replaceState(null, '', RUTA_ANTES || '/panel');
  if (!(await (GUARDA.preguntaSalir && !cuenta ? GUARDA.preguntaSalir() : confirmaSalir()))) return false;
  GUARDA?.alSalir?.();
  GUARDA = null;
  RUTA_PREVIA = RUTA_ANTES;
  RUTA_ANTES = destino;
  history.replaceState(null, '', destino);
  return true;
}

/** Pinta la pantalla de la dirección. Lo que falle antes de llegar a la
 * pantalla (el menú, el papel en el negocio…) también acaba en «Algo ha
 * fallado» con «Reintentar» (17-12: con un i18n.js viejo guardado, `renderNav`
 * se caía fuera del `try` y el esqueleto se quedaba para siempre). */
async function route() {
  const n = RUTA_N;
  try {
    await routeDentro();
  } catch (e) {
    // Otra pantalla pedida mientras tanto: esa manda.
    if (n + 1 < RUTA_N) return;
    console.error(e);
    // Un fallo del código (un script viejo o caído) no es «No se ha podido guardar».
    const codigo = e instanceof TypeError || e instanceof ReferenceError || e instanceof SyntaxError;
    $('#app').hidden = false;
    const v = document.createElement('div');
    v.innerHTML = `<section class="vacio"><h2>${esc(I18N.t('Algo ha fallado'))}</h2><p>${esc(codigo ? I18N.t('Algo no ha ido bien. Si vuelve a pasar, escríbenos a info@klendar.app.') : friendly(e?.message))}</p><div class="vacio-botones"><button class="btn primary" type="button" data-reintentar>${esc(I18N.t('Reintentar'))}</button></div></section>`;
    $('[data-reintentar]', v).onclick = () => route();
    $('#view').replaceChildren(v);
  }
}
async function routeDentro() {
  // Con la sesión guardada, la primera pintada puede llegar antes de que
  // carguen los ficheros de detrás (mesa.js, herramientas.js, entidades.js…):
  // se espera a que estén (como el admin). Con las rutas limpias se abre
  // directamente cualquier pantalla (un enlace, recargar), no solo Hoy.
  if (document.readyState === 'loading') await new Promise((listo) => document.addEventListener('DOMContentLoaded', listo, { once: true }));
  paraCamara();
  GUARDA = null;
  if (!ME) return;
  if (!BIZ) return noBusiness();
  const n = ++RUTA_N;
  // Con la barra de abajo del móvil, que el formulario de publicación esconde.
  document.body.classList.remove('con-barra-pub');
  let [page, param] = currentRoute();
  // El local de la dirección: si es otro de los tuyos («Atrás» a un aviso
  // después de cambiar de local), se pasa a él; si no es tuyo, se dice.
  const pedido = bizPedido();
  if (pedido && pedido !== BIZ.id && page !== 'alta') {
    const otro = BIZZES.find((b) => b.id === pedido);
    if (!otro) {
      renderNav('hoy');
      const caja = document.createElement('div');
      sinEseNegocio(caja);
      $('#view').replaceChildren(caja);
      ponTitulo(caja);
      return;
    }
    await cambiaNegocio(otro);
    if (n !== RUTA_N) return;
  }
  if (PREGUNTA_NEGOCIO && DE_UN_CORREO.includes(currentRoute().join('/'))) {
    renderNav(page);
    const caja = document.createElement('div');
    preguntaNegocio(caja);
    $('#view').replaceChildren(caja);
    ponTitulo(caja);
    return;
  }
  // Ya se sabe con cuál se está (esta pestaña no vuelve a preguntar).
  PREGUNTA_NEGOCIO = false;
  recuerdaNegocio(BIZ.id);
  // Sin aceptar los términos nuevos, solo «Dar de baja el negocio» (P04).
  if (SOLO_BAJA && page !== 'baja') {
    location.href = `/cuenta/ultimo-paso?volver=${encodeURIComponent(rutaDeVuelta())}`;
    return;
  }
  // La lista de lo publicado pasa a Negocio › Publicaciones (§4zzz-pubfacil):
  // `/panel/publicar?estado=…` (enlaces de avisos y de antes), a su sitio.
  if (page === 'publicar' && !param && ['estado', 'extend'].some((k) => new URLSearchParams(location.search).has(k))) {
    page = 'publicaciones';
    history.replaceState(null, '', `/panel/publicaciones${location.search}`);
    RUTA_ANTES = aqui();
  }
  const pedida = page;
  // Un empleado que llega por un enlace a algo del propietario o de un
  // encargado (sellos, equipo, ficha…): un aviso corto con salida a Hoy,
  // no Hoy sin más (Iván, 2026-10-28). La dirección se queda.
  const soloGestion = !gestiona() && SOLO_GESTION.includes(page) && !bloqueado();
  if (soloGestion) {
    renderNav(page);
    const v = document.createElement('div');
    pintaSoloGestion(v);
    $('#view').replaceChildren(v);
    ponTitulo(v);
    return;
  }
  if (!gestiona() && SOLO_GESTION.includes(page)) page = 'hoy';
  if (esOrganizador() && SIN_LOCAL_FIJO.includes(page)) page = 'hoy';
  if (typeof esEntidad === 'function' && esEntidad() && SIN_ENTIDAD.includes(page)) page = 'hoy';
  // Lo que este papel no abre lleva a Hoy y la dirección lo dice (antes
  // se quedaba, por ejemplo, en /panel/sellos con el resumen pintado).
  if (page !== pedida) { param = undefined; cambiaDireccion('/panel/hoy'); RUTA_ANTES = aqui(); }
  // Parado (bloqueado o en pausa): lo demás lleva a Hoy, que lo explica.
  if (bloqueado() && !RUTAS_BLOQUEO.includes(page)) {
    page = 'hoy';
    param = undefined;
    if (!['/panel', '/panel/hoy'].includes(location.pathname)) { cambiaDireccion('/panel/hoy'); RUTA_ANTES = aqui(); }
  }
  // Bonos, sellos, encargos o sorteos desde Publicar (`?nuevo=1`): la
  // herramienta se queda en «Atrás» y encima, el formulario de uno nuevo
  // (como la app; herramientas.js, `herrNuevoEncima`).
  const encima = typeof herrNuevoEncima === 'function' ? herrNuevoEncima(page, param) : null;
  if (encima) {
    cambiaDireccion(`/panel/${page}`);
    RUTA_ANTES = aqui();
    go(encima);
    return;
  }
  renderNav(page);
  // Si el foco se ha quedado sin sitio (el menú se repinta), pasa a la
  // pantalla nueva.
  if (!document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected) $('#view').focus({ preventScroll: true });
  // Cada pintada va en su propia caja: si una vieja termina tarde, escribe
  // en una caja que ya no está en la página y no se ve.
  const v = document.createElement('div');
  // Qué pantalla es: las de lista y las de formulario van en una columna
  // de lectura en una pantalla ancha (panel.css, `data-pagina`).
  v.dataset.pagina = page;
  v.innerHTML = esqueletoPanel(page);
  $('#view').replaceChildren(...[migaNegocio(page, param), v].filter(Boolean));
  try {
    await (PAGES[page] || PAGES.hoy)(v, param);
    if (n === RUTA_N) {
      sinDobleEnvio(v); palabrasEntidadEn(v); I18N.translate(v);
      ponTitulo(v, page);
      // Cambiar de pantalla con el teclado o un lector de pantalla: el foco va
      // al título de la nueva (si no, se queda en un enlace que ya no está).
      if (FOCO_AL_TITULO) {
        FOCO_AL_TITULO = false;
        const h1 = $('h1', v);
        if (h1 && !v.contains(document.activeElement)) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); scrollTo(0, 0); }
      }
    }
  } catch (e) {
    if (n !== RUTA_N) return;
    console.error(e);
    // «Reintentar» vuelve a pintar la pantalla, sin recargar todo el panel.
    v.innerHTML = `<section class="vacio"><h2>Algo ha fallado</h2><p>${esc(friendly(e?.message))}</p><div class="vacio-botones"><button class="btn primary" type="button" data-reintentar>Reintentar</button></div></section>`;
    $('[data-reintentar]', v).onclick = () => route();
    I18N.translate(v);
  }
}
let FOCO_AL_TITULO = false;
/** Ha cambiado la dirección (`go`, «Atrás», «Adelante»): se pinta la pantalla nueva. */
async function cambiaDePantalla() {
  // Un diálogo abierto (con «Atrás» del navegador, un enlace…) se cierra
  // como con «Cancelar»: si no, se quedaba encima con lo de la pantalla
  // anterior.
  const dlg = $('#modal');
  if (dlg?.open) {
    const cancelar = $('[data-cancel]', dlg);
    if (cancelar) cancelar.click(); else dlg.close();
  }
  if (!(await puedeSalir())) return;
  FOCO_AL_TITULO = true; route();
}
window.addEventListener('popstate', () => {
  sinAlmohadilla();
  // Solo ha cambiado el `#` (escrito a mano): se quita y nada más.
  if (aqui() === RUTA_ANTES) return;
  cambiaDePantalla();
});
// Un `#…` escrito a mano en la barra no lleva a ningún sitio: se quita.
window.addEventListener('hashchange', sinAlmohadilla);
// Los enlaces a pantallas del panel, sin recargar la página (con Ctrl, Mayús,
// la rueda o «Abrir en otra pestaña», como cualquier enlace).
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest?.('a[href]');
  if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || a.getAttribute('href').startsWith('#')) return;
  const u = new URL(a.href, location.href);
  if (u.origin !== location.origin || !esPantalla(u.pathname)) return;
  e.preventDefault();
  go(u.pathname + u.search);
});

// El alta (`/panel/alta/1…3`) y «Tu ficha» (`/panel/ficha/…`) están en ficha.js.

// ── Los avisos de arriba de Hoy ─────────────────────────────────────────────
/** En revisión o rechazado: qué pasa y cómo escribirnos, como en la app. Si
 * lo rechazamos, el motivo (en inglés si el admin lo escribió). */
function avisoVerificacion() {
  const rechazado = BIZ.verification_status === 'rejected';
  const motivo = (I18N.pub === 'en' && BIZ.rejection_reason_en) || BIZ.rejection_reason || '';
  const en = I18N.lang === 'en';
  const asunto = encodeURIComponent(en ? 'Klendar · my business verification' : 'Klendar · verificación de mi negocio');
  const cuerpo = encodeURIComponent(en ? `Business: ${BIZ.id}` : `Negocio: ${BIZ.id}`);
  return `<div class="help"><b>${esc(I18N.t(rechazado ? 'Tu negocio está rechazado.' : 'Tu negocio está en revisión.'))}</b>
    ${rechazado
      ? (motivo ? `<span>${esc(I18N.t('Motivo:'))}</span> <span>${esc(motivo)}</span>` : esc(I18N.t('No hemos podido verificar el negocio. Escríbenos a info@klendar.app.')))
      : esc(I18N.t('Estamos revisando tu negocio; normalmente tardamos 24–48 h. Mientras tanto puedes preparar la ficha y tus publicaciones: se harán públicas al verificarlo. Si pasan más de 48 h sin noticias, escríbenos.'))}
    <p style="margin:8px 0 0"><a class="btn sm" href="mailto:info@klendar.app?subject=${asunto}&body=${cuerpo}">${ms('mail')}${esc(I18N.t('Escribir a soporte'))}</a>
      ${rechazado && gestiona() && BIZ.entity?.application?.status === 'rejected'
    // Una entidad rechazada lo vuelve a pedir con otro documento.
    ? `<a class="btn sm primary" href="/panel/ficha/entidad">${esc(I18N.t('Volver a pedirlo'))}</a>`
    : rechazado && gestiona() ? `<button class="btn sm primary" type="button" id="otra-revision">${ms('check')}${esc(I18N.t('Pedir otra revisión'))}</button>` : ''}</p></div>`;
}

/** «Pendiente de verificación · Lo que publiques se verá cuando…», en una
 * línea: cuando arriba hay otro aviso más grave y el de la verificación no
 * cabe (como la app; §4zzz-propent). */
function lineaVerificacion() {
  const ent = typeof esEntidad === 'function' && esEntidad();
  // Con el alta de entidad aún sin comprobar no se puede publicar.
  const txt = BIZ.entity?.pending ? 'Podrás publicar cuando verifiquemos la entidad.'
    : ent ? 'Lo que publiques se verá cuando verifiquemos la entidad.'
      : 'Lo que publiques se verá cuando verifiquemos tu negocio.';
  return `<p class="linea-pendiente">${svg('reloj', 18)}<span><b>${esc(I18N.t('Pendiente de verificación'))}</b> · ${esc(I18N.t(txt))}</span></p>`;
}

/** Cambian las condiciones para negocios (Reglamento (UE) 2019/1150, art.
 * 3.2; `business_terms_notice`): qué cambia, desde cuándo, las condiciones y
 * su historial, «Dar de baja el negocio» (sin coste hasta esa fecha) y
 * «Entendido», que lo quita. El correo sale aunque no se marque. Como la app.
 * El resumen lo escribe administración en español y en inglés y, si quiere,
 * en los otros 6 idiomas (R2, A-116). */
function avisoCondiciones(t) {
  const en = I18N.pub === 'en';
  const dia = new Date(`${String(t.applies_on).slice(0, 10)}T12:00:00Z`)
    .toLocaleDateString(LOC(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  // En su idioma (traducción informativa; P15 · A-116), como la app.
  const url = `${APP_URL}${I18N.web('/negocios', '/en/business-terms')}`;
  // Una entidad: lo que escribe administración suele ser de un apartado de
  // negocios («Dónde verlo», el cobro…); a ella, lo general y el historial
  // para ver qué cambia. Y «la entidad», no «el negocio» (§4zzz-propent).
  const ent = typeof esEntidad === 'function' && esEntidad();
  const resumen = ent
    ? I18N.t('Hemos actualizado las condiciones. Puedes ver qué cambia, apartado por apartado, en «Historial de cambios».')
    // R2 (A-116): el de su idioma si administración lo escribió (migración
    // 20261299802860 de la app); si no (o sin ella), el de siempre.
    : String(t[`summary_${I18N.lang}`] || '').trim() || (en && t.summary_en) || t.summary_es || '';
  const n = t.more || 0;
  const otros = n > 0
    ? ' ' + bi(n === 1 ? 'Hay 1 cambio más en el historial.' : `Hay ${n} cambios más en el historial.`,
      n === 1 ? "There's 1 more change in the history." : `There are ${n} more changes in the history.`)
    : '';
  const cuando = t.applied
    ? bi(`Se aplican desde el ${dia}.`, `They apply from ${dia}.`)
    : ent ? bi(`Se aplican desde el ${dia}. Si no estás de acuerdo, puedes dar de baja la entidad sin coste antes de esa fecha.`,
      `They apply from ${dia}. If you don't agree, you can take your organisation off Klendar at no cost before then.`)
    : bi(`Se aplican desde el ${dia}. Si no estás de acuerdo, puedes dar de baja el negocio sin coste antes de esa fecha.`,
      `They apply from ${dia}. If you don't agree, you can close your business on Klendar at no cost before then.`);
  // En catalán, gallego, euskera, francés, alemán e italiano: en qué idioma
  // está lo que se abre.
  const nota = I18N.lang !== 'es' && I18N.lang !== 'en'
    ? `<p class="muted small" style="margin:2px 0 0">${esc(en ? I18N.t('Las condiciones se abren en inglés. La versión que vale es la española.') : I18N.t('Las condiciones están en español, que es la versión que vale.'))}</p>`
    : '';
  return `<div class="help aviso-condiciones"><b>${esc(I18N.t('Cambian las condiciones para negocios'))}</b>
    <p style="margin:6px 0 0"${ent ? '' : ' translate="no"'}>${esc(resumen)}</p>${nota}
    <p class="muted" style="margin:6px 0 0">${esc(cuando + otros)}</p>
    <p style="margin:8px 0 0"><a class="link" href="${esc(url)}" target="_blank" rel="noopener">${esc(I18N.t('Ver las condiciones'))}</a>
      &nbsp;·&nbsp; <a class="link" href="${esc(url)}#historial" target="_blank" rel="noopener">${esc(I18N.t('Historial de cambios'))}</a></p>
    <p class="botones-iguales" style="margin:10px 0 0"><a class="btn sm" href="/panel/baja">${esc(I18N.t(ent ? 'Dar de baja la entidad' : 'Dar de baja el negocio'))}</a>
      <button class="btn sm" type="button" id="condiciones-ok">${esc(I18N.t('Entendido'))}</button></p></div>`;
}

/** Administración lo ha marcado como cerrado de verdad (`business_closure_state`). */
function avisoCerrado() {
  const en = I18N.lang === 'en';
  const asunto = encodeURIComponent(en ? 'Klendar · my business has not closed' : 'Klendar · mi negocio no ha cerrado');
  const cuerpo = encodeURIComponent(en ? `Business: ${BIZ.id}` : `Negocio: ${BIZ.id}`);
  return `<div class="help"><b>${esc(I18N.t('Hemos marcado tu negocio como cerrado.'))}</b>
    ${esc(I18N.t('Ya no aparece en Klendar y sus publicaciones se han cancelado. Si es un error o vuelve a abrir, escríbenos.'))}
    <p style="margin:8px 0 0"><a class="btn sm" href="mailto:info@klendar.app?subject=${asunto}&body=${cuerpo}">${ms('mail')}${esc(I18N.t('Escribir a soporte'))}</a></p></div>`;
}

/** Klendar da de baja o ha desactivado el negocio (P06 · A-15, A-16;
 *  `business_klendar_notice`; sin la migración, null y no sale): qué pasa,
 *  hasta cuándo, el motivo (a quien toca) y qué hacer. Como la app. */
function avisoKlendar(n) {
  const dia = n.delete_at ? diaLargoFecha(n.delete_at) : '';
  // P03 · A-30: pausado porque Klendar ha suspendido la cuenta del
  // propietario hasta una fecha (antes salía «Cerrado hasta nuevo aviso»).
  const hasta = n.until ? new Intl.DateTimeFormat(LOC(), { day: 'numeric', month: 'long', timeZone: 'Europe/Madrid' }).format(new Date(n.until)) : '';
  const [icono, titulo, texto] = n.kind === 'paused'
    ? ['schedule', I18N.t('Pausado por Klendar hasta el {fecha}').replace('{fecha}', hasta),
      n.is_owner
        ? I18N.t('Tu cuenta está suspendida hasta el {fecha} y el negocio no se ve mientras tanto. Ese día vuelve a verse solo.').replace('{fecha}', hasta)
        : I18N.t('Klendar ha pausado el negocio por una suspensión de la cuenta del propietario. Mientras tanto no se ve; ese día vuelve a verse solo.')]
    : n.kind === 'leaving'
    ? ['event_busy', I18N.t('Este negocio deja Klendar el {fecha}').replace('{fecha}', dia),
      I18N.t('Hasta ese día sigue a la vista y funcionando. Ya no se pueden vender bonos nuevos, sumar a nadie al equipo ni publicar nada para después de esa fecha.')]
    : n.kind === 'suspended'
      ? ['gavel', I18N.t('Klendar ha suspendido este negocio'),
        I18N.t('No se ve en Klendar, no se puede publicar nada y se eliminará el {fecha}.').replace('{fecha}', dia)]
      : ['visibility_off', I18N.t('Klendar ha desactivado este negocio'),
        I18N.t('No se ve en Klendar y no se puede publicar nada. No se borra nada.')];
  const asunto = encodeURIComponent(I18N.t('Klendar · revisar la baja o desactivación de mi negocio'));
  const cuerpo = encodeURIComponent(`${bi('Negocio', 'Business')}: ${BIZ.id}`);
  return `<div class="help aviso-klendar" role="status" data-aviso-klendar="${esc(n.kind)}"><b>${ms(icono)} ${esc(titulo)}</b>
    <p style="margin:6px 0 0">${esc(texto)}</p>
    ${n.reason ? `<p style="margin:6px 0 0">${esc(I18N.t('Motivo:'))} <span translate="no">${esc(n.reason)}</span></p>` : ''}
    <p class="botones-iguales" style="margin:10px 0 0">${n.is_owner && (n.kind === 'leaving' || n.kind === 'suspended')
      ? `<a class="btn sm" href="/panel/baja">${ms('download')}${esc(I18N.t('Ver la baja y descargar los datos'))}</a> ` : ''}<a class="btn sm" href="mailto:info@klendar.app?subject=${asunto}&body=${cuerpo}">${ms('mail')}${esc(I18N.t('Pedir que lo revisemos'))}</a></p></div>`;
}

/** `business_klendar_notice` (null si no hay nada o sin la migración). */
const avisoKlendarDe = () => rpc('business_klendar_notice', { p_business: BIZ.id })
  .then((n) => (n && (['leaving', 'suspended', 'deactivated'].includes(n.kind) || (n.kind === 'paused' && n.until)) ? n : null), () => null);

/** Pago pendiente del plan (aún en el margen): una línea y a «Tu plan». */
function avisoCobro() {
  return `<div class="help"><b>${esc(bi('Pago pendiente del plan.', 'Plan payment due.'))}</b>
    <a href="/panel/plan">${esc(bi('Ver tu plan', 'See your plan'))}</a></div>`;
}

/** El correo a soporte con el negocio dentro (un recibo devuelto se arregla
 * escribiendo: no hay factura que pagar). */
const correoCobro = () => `mailto:info@klendar.app?subject=${encodeURIComponent(bi('Klendar · el pago de mi plan', 'Klendar · my plan payment'))}&body=${encodeURIComponent(`${bi('Negocio', 'Business')}: ${BIZ.id}`)}`;

/** Por qué se bloquea (o se ha bloqueado) el negocio, en una frase. */
function motivoBloqueo(kind, yaBloqueado) {
  const M = yaBloqueado ? {
    trial: ['Ha terminado tu prueba gratis y el plan no está pagado.', 'Your free trial has ended and the plan isn’t paid.'],
    free: ['Ha terminado el gratis de lanzamiento y el plan no está pagado.', 'The free launch period has ended and the plan isn’t paid.'],
    period: ['Se ha acabado lo que tenías pagado.', 'What you had paid for has run out.'],
    cancel: ['Cancelaste la suscripción y ya se ha acabado.', 'You cancelled the subscription and it has now ended.'],
    unpaid: ['Hay un pago pendiente del plan.', 'There’s an outstanding plan payment.'],
    dispute: ['El banco ha devuelto el recibo del plan.', 'The bank has returned the plan direct debit.'],
    ended: ['Se ha acabado tu plan.', 'Your plan has ended.'],
  } : {
    trial: ['Tu prueba gratis está a punto de acabar.', 'Your free trial is about to end.'],
    // Lo suyo ya había acabado y manda el día en que arranca el bloqueo.
    start: ['Tu prueba (o lo que tenías pagado) ya ha terminado: desde ese día hay que tener el plan pagado.', 'Your trial (or what you had paid for) has already ended: from that day the plan has to be paid.'],
    free: ['El gratis de lanzamiento está a punto de acabar.', 'The free launch period is about to end.'],
    period: ['Lo que tienes pagado está a punto de acabarse.', 'What you’ve paid for is about to run out.'],
    cancel: ['Cancelaste la suscripción y está a punto de acabarse.', 'You cancelled the subscription and it’s about to end.'],
    unpaid: ['Hay un pago pendiente del plan.', 'There’s an outstanding plan payment.'],
    dispute: ['El banco ha devuelto el recibo del plan.', 'The bank has returned the plan direct debit.'],
    ended: ['Se ha acabado tu plan.', 'Your plan has ended.'],
  };
  const [es, en] = M[kind] || M.ended;
  return bi(es, en);
}

/** Ya bloqueado, por qué (con su fecha) y qué hacer: el mismo texto que el
 * aviso del bloqueo en la app (`billing_block_body`, migración 20261285400110
 * de la app). La causa la da `billing_state.block_cause` y el último día
 * cubierto `block_ends` (migración 20261285610000). null si no se sabe
 * (`ended`, una base de antes) o falta la fecha que necesita. */
function causaBloqueo(bill) {
  const dia = bill.block_ends ? diaLargoFecha(bill.block_ends) : '';
  const conDia = ['trial', 'free', 'period', 'cancel'];
  if (conDia.includes(bill.block_cause) && !dia) return null;
  switch (bill.block_cause) {
    case 'trial': return bi(`Tu prueba gratis terminó el ${dia}. Para seguir, elige tu plan.`, `Your free trial ended on ${dia}. To carry on, choose your plan.`);
    case 'free': return bi(`Tu periodo gratis terminó el ${dia}. Para seguir, elige tu plan.`, `Your free period ended on ${dia}. To carry on, choose your plan.`);
    case 'period': return bi(`Lo que tenías pagado cubría hasta el ${dia}. Para seguir, paga el siguiente periodo.`, `What you had paid for covered until ${dia}. To carry on, pay for the next period.`);
    case 'cancel': return bi(`Tu suscripción se canceló y terminó el ${dia}. Para seguir, vuelve a contratar el plan.`, `Your subscription was cancelled and ended on ${dia}. To carry on, sign up for the plan again.`);
    case 'unpaid': return bi('No hemos podido cobrar el plan y ha pasado el margen para ponerlo al día. Para seguir, paga lo pendiente.', 'We couldn’t take the payment for the plan and the time to settle it has run out. To carry on, pay what’s due.');
    case 'dispute': return bi('El banco ha devuelto el recibo del plan. Para resolverlo, escríbenos a info@klendar.app.', 'The bank returned the payment for the plan. To sort it out, write to us at info@klendar.app.');
    case 'entity': {
      // Con el motivo que escribió administración (`block_reason`, en inglés
      // si lo hay para en, fr, de e it; migración 20261288800000 de la app).
      const m0 = String((I18N.pub === 'en' && bill.block_reason_en) || bill.block_reason || '').trim();
      const m = m0 && !/[.!?…]$/.test(m0) ? `${m0}.` : m0;
      return m
        ? bi(`Ya no es una cuenta de entidad y no tiene ningún plan. Motivo: ${m} Para seguir, elige tu plan.`, `It’s no longer an organisation account and has no plan. Reason: ${m} To carry on, choose your plan.`)
        : bi('Ya no es una cuenta de entidad y no tiene ningún plan. Para seguir, elige tu plan.', 'It’s no longer an organisation account and has no plan. To carry on, choose your plan.');
    }
    case 'none': return bi('No tiene ningún plan. Para seguir, elige tu plan.', 'It has no plan. To carry on, choose your plan.');
    default: return null;
  }
}

/** La cola de tranquilidad del aviso del bloqueo (la misma que en la app). */
const colaBloqueo = () => bi('Tus publicaciones no se ven y no puedes publicar ni editar. Puedes seguir validando los códigos y bonos que ya tiene la gente; no se ha borrado nada.',
  'Your publications are hidden and you can’t publish or edit. You can still validate the codes and passes people already have; nothing has been deleted.');

/** El botón del propietario con el negocio bloqueado, según la causa (como
 * el correo del bloqueo): recibo devuelto → «Escríbenos» (no hay factura que
 * pagar); lo pagado acabado o un impago → «Pagar el plan»; lo demás (la
 * prueba, el gratis, una suscripción cancelada, sin plan) → «Elegir tu plan». */
function botonBloqueo(cause) {
  if (cause === 'dispute') return `<a class="btn primary" href="${esc(correoCobro())}">${ms('mail')}${esc(bi('Escríbenos', 'Write to us'))}</a>`;
  const pagar = cause === 'period' || cause === 'unpaid';
  return `<a class="btn primary" href="/panel/plan">${ms('credit_card')}${esc(pagar ? bi('Pagar el plan', 'Pay for the plan') : bi('Elegir tu plan', 'Choose your plan'))}</a>`;
}

/** Antes del bloqueo (7 días, `block_soon`): un aviso arriba, el único, con
 * «Pagar» para el propietario (a «Tu plan»). Un recibo devuelto se arregla
 * escribiéndonos. */
function avisoBloqueoPronto(bill) {
  const dia = diaLargoFecha(bill.block_on);
  const dispute = bill.block_kind === 'dispute' || bill.dispute;
  const boton = !esPropietario() ? ''
    : dispute ? `<a class="btn sm primary" href="${esc(correoCobro())}">${ms('mail')}${esc(I18N.t('Escribir a soporte'))}</a>`
      : `<a class="btn sm primary" href="/panel/plan">${ms('credit_card')}${esc(bi('Pagar', 'Pay'))}</a>`;
  return `<div class="help aviso-cobro"><b>${esc(bi(`Tu negocio se bloquea el ${dia}.`, `Your business will be blocked on ${dia}.`))}</b>
    ${esc(motivoBloqueo(bill.block_kind, false))} ${esc(dispute
    ? bi('Escríbenos a info@klendar.app para ponerlo al día. Si no, tus publicaciones dejarán de verse y solo podrás validar los códigos y bonos que ya tiene la gente. No se borra nada.',
      'Write to us at info@klendar.app to sort it out. Otherwise your publications will stop showing and you’ll only be able to validate the codes and passes people already have. Nothing is deleted.')
    : bi('Si no se paga antes, tus publicaciones dejarán de verse y solo podrás validar los códigos y bonos que ya tiene la gente. No se borra nada.',
      'If it isn’t paid before then, your publications will stop showing and you’ll only be able to validate the codes and passes people already have. Nothing is deleted.'))}
    ${boton ? `<p style="margin:8px 0 0">${boton}</p>` : ''}</div>`;
}

/** Días antes del fin en los que se avisa del fin del gratis (como la base y
 * `PanelSubscription.freeLaunchNoticeDays` en la app). */
const GRATIS_AVISO_DIAS = 30;
/** El «Gratis de lanzamiento» acaba en 30 días o menos (y sigue en marcha). */
function gratisAcabaPronto(sub) {
  return sub?.plan_slug === 'free' && !!sub.period_end && ['active', 'trial'].includes(sub.status)
    && String(sub.period_end).slice(0, 10) <= KZ.hoy(TZ, GRATIS_AVISO_DIAS);
}

/** El «Gratis de lanzamiento» acaba en un mes o menos: una línea arriba hasta
 * que quedan 7 días y entra el aviso del bloqueo. Como «Mi negocio» en la
 * app. */
function avisoGratisFin(sub) {
  const dia = diaLargoFecha(sub.period_end);
  return `<div class="help aviso-cobro">${esc(bi(`Tu «Gratis de lanzamiento» termina el ${dia}. Después, para seguir hay que pagar el plan; si no, el negocio quedará bloqueado (no se borra nada).`,
    `Your free launch period ends on ${dia}. After that, to carry on the plan has to be paid; otherwise the business will be blocked (nothing is deleted).`))}
    ${esPropietario() ? `<p style="margin:8px 0 0"><a class="btn sm" href="/panel/plan">${ms('credit_card')}${esc(bi('Ver tu plan', 'See your plan'))}</a></p>` : ''}</div>`;
}

/** El negocio parado: bloqueado por no pagar o en pausa por cierre. Lo único
 * que se puede hacer: pagar (o volver a abrir), validar, descargar los datos
 * y darse de baja. Como «Mi negocio» en la app. Al personal, sin el motivo:
 * la base no le da el detalle del cobro (`billing_detail` false, migración
 * 20261284700000 de la app); solo que no se puede publicar y que hable con
 * el propietario. Con la causa del bloqueo (`block_cause`), el texto del
 * aviso de la app y el botón que toca («Elegir tu plan», «Pagar el plan» o,
 * con el recibo devuelto, «Escríbenos»). */
function avisoParado(bill) {
  const pausa = bill.hold === 'paused';
  const dueno = esPropietario();
  const personal = !gestiona() || SUB?.billing_detail === false;
  // Con la causa (migración 20261285610000 de la app): el texto del aviso de
  // la app, la cola de tranquilidad y el botón que toca.
  const causa = personal || pausa ? null : causaBloqueo(bill);
  const dispute = causa ? bill.block_cause === 'dispute' : bill.block_kind === 'dispute' || bill.dispute;
  const titulo = pausa
    ? bi(`Cerrado temporalmente hasta el ${planDia(bill.paused_until)}`, `Temporarily closed until ${planDia(bill.paused_until)}`)
    : personal ? bi('Ahora no se puede publicar', 'Publishing isn’t possible right now')
    : bi('Tu negocio está bloqueado', 'Your business is blocked');
  const texto = personal
    ? bi('Por ahora las publicaciones de este negocio no se ven y no se puede publicar ni cambiar nada. Habla con el propietario del negocio.',
      'For now this business’s publications are hidden and nothing can be published or changed. Talk to the business owner.')
    : pausa
    ? bi('Tus publicaciones no se ven y tu ficha lo dice. No se cobra nada y los días que tenías pagados se guardan para cuando vuelvas. Vuelve solo ese día y avisamos a quien te tiene en favoritos.',
      'Your publications are hidden and your page says so. Nothing is charged and the days you’d already paid for are kept for when you’re back. It reopens on its own that day and we let the people who have you in their favourites know.')
    : causa
    ? `${causa} ${colaBloqueo()} ${dueno ? bi('Te hemos enviado los detalles a tu correo.', 'We’ve sent you the details by email.') : ''}`
    : `${motivoBloqueo(bill.block_kind, true)} ${dispute
      ? bi('Escríbenos a info@klendar.app para ponerlo al día.', 'Write to us at info@klendar.app to sort it out.')
      : ''} ${bi('Tus publicaciones no se ven y tu ficha dice «No disponible ahora mismo». Hasta que se pague, nadie del equipo puede publicar ni cambiar nada. No se ha borrado nada: al pagar, todo vuelve solo.',
      'Your publications are hidden and your page says “Not available right now”. Until it’s paid, nobody on the team can publish or change anything. Nothing has been deleted: once paid, everything comes back on its own.')}`;
  const excepcion = bi('Sí puedes validar los códigos y bonos que ya tiene la gente: lo que ya diste se respeta (bonos vendidos, sellos, premios, códigos y sorteos abiertos).',
    'You can still validate the codes and passes people already have: what you’ve already given is honoured (passes sold, stamps, rewards, codes and open giveaways).');
  const boton = personal ? ''
    : pausa
    ? (dueno ? `<button class="btn primary" type="button" id="volver-abrir">${ms('play_circle')}${esc(bi('Volver a abrir', 'Reopen'))}</button>`
      : `<p class="muted small" style="margin:0">${esc(bi('Solo el propietario puede volver a abrirlo.', 'Only the owner can reopen it.'))}</p>`)
    : !dueno ? `<p class="muted small" style="margin:0">${esc(I18N.t('Solo el propietario del negocio puede pagar el plan.'))}</p>`
      : causa ? botonBloqueo(bill.block_cause)
        : dispute ? `<a class="btn primary" href="${esc(correoCobro())}">${ms('mail')}${esc(I18N.t('Escribir a soporte'))}</a>`
          : `<a class="btn primary" href="/panel/plan">${ms('credit_card')}${esc(bi('Pagar', 'Pay'))}</a>`;
  // Con la causa, la cola ya dice que se puede seguir validando.
  return `<div class="card aviso-parado" role="status">
    <h2>${ms(pausa ? 'event_busy' : 'lock_clock')} ${esc(titulo)}</h2>
    <p style="margin:0 0 ${causa ? 12 : 8}px">${esc(texto.replace(/\s+/g, ' ').trim())}</p>
    ${causa ? '' : `<p class="muted" style="margin:0 0 12px">${esc(excepcion)}</p>`}
    ${boton}</div>`;
}

/** Hoy (y Publicar) de un negocio parado: solo el aviso, como el modo negocio
 * de la app. Descargar los datos, darse de baja, «Tu plan» y «Salir del
 * equipo» están en Negocio (`negParado`); Validar, en su sección. */
function pintaParado(v) {
  v.innerHTML = `
    <div class="page-head"><h1>${esc(BIZ.name)}</h1><span class="spacer"></span></div>
    ${avisoParado(cobro())}`;
  activaParado(v);
}

/** «Volver a abrir» (pausa por cierre): la Edge Function `billing` (`resume`)
 * la quita, y los días guardados se empiezan a gastar. */
async function volverAAbrir(boton) {
  if (!(await confirmDlg(bi('¿Volver a abrir?', 'Reopen?'),
    esc(bi('Tus publicaciones vuelven a verse ahora y empiezan a gastarse los días que tenías guardados. Avisamos a quien te tiene en favoritos.',
      'Your publications show again straight away and the days you had saved start being used. We let the people who have you in their favourites know.')),
    { submit: bi('Volver a abrir', 'Reopen') }))) return;
  boton.disabled = true;
  try {
    await planFn('resume');
    toast(bi('Has vuelto a abrir', 'You’re open again'));
    await cargaCobro();
    route();
  } catch (e) { toast(e.message, true); boton.disabled = false; }
}

/** «Pedir otra revisión»: tras corregir lo del rechazo, otra vez a la cola
 * del admin, con lo que ha cambiado si lo cuenta (`request_business_review`). */
async function pideOtraRevision(boton) {
  const r = await modal({
    title: 'Pedir otra revisión',
    intro: esc(I18N.t('Cuando hayas corregido lo que te dijimos, pídenos que lo miremos otra vez. Si quieres, cuéntanos qué has cambiado. Normalmente contestamos en 24–48 h.')),
    fields: [{ name: 'note', label: 'Qué has corregido (opcional)', type: 'textarea', rows: 3, maxlength: 500 }],
    submit: 'Pedir la revisión',
  });
  if (!r) return;
  boton.disabled = true;
  try {
    const res = await rpc('request_business_review', { p_business: BIZ.id, p_note: r.note || null });
    toast(I18N.t(res?.ok ? 'Hecho: tu negocio vuelve a estar en revisión' : 'Tu negocio ya no está rechazado.'));
    await recargaNegocios();
    route();
  } catch (e) {
    toast(e.message, true);
    boton.disabled = false;
  }
}

// ── Hoy ─────────────────────────────────────────────────────────────────────
// Lo del día de un local, como la pestaña Hoy del modo negocio de la app
// (RUNBOOK §4zzb, parte 3, y §4zzz-panelapp): el único aviso de arriba, el
// día con «Cerrar por hoy» al lado, las cifras de hoy (`business_today`: lo
// de Cifras para hoy), «Por contestar», «¿Hay sitio ahora?», las filas de
// «Ahora», «Para hoy», en una entidad «Lo próximo», y «Lo último validado».
// Lo que el antiguo «Resumen» tenía y no es del día está en su sección:
// publicar y las publicaciones, en Publicar; la ficha, Fidelizar, Cifras,
// RRPP, «Más herramientas», «Tu negocio», el plan, «Primeros pasos» y
// «Salir del equipo», en Negocio. Validar, en su sección (era el botón de
// al lado de «Crear»: un solo camino).
/** Lo que hay que conectar de un aviso parado o de cobro (los botones). */
function activaParado(v) {
  activaDescarga(v);
  const volver = $('#volver-abrir', v);
  if (volver) volver.onclick = () => volverAAbrir(volver);
}
/** El día del negocio, «Lunes, 23 de noviembre», con mayúscula. */
const diaDeHoy = () => {
  const t = new Date().toLocaleDateString(LOC(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
  return t.charAt(0).toLocaleUpperCase(LOC()) + t.slice(1);
};
/** Una línea de «Para hoy» o «Lo próximo»: el título, cuándo y cómo va. Quien
 * gestiona abre la publicación; el personal, los asistentes de un evento con
 * reserva (lo demás, solo mirar). Como `TodayOffersCard` de la app. */
function lineaDelDia(o, { conDia = false } = {}) {
  const evento = o.kind === 'future_event';
  const ini = evento ? o.event_at : o.redeem_start_at;
  const fin = evento ? o.event_end_at : o.redeem_end_at;
  const cuando = conDia
    ? new Date(ini).toLocaleString(LOC(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ })
    : `${fmtHora(ini)}${fin ? `–${fmtHora(fin)}` : ''}`;
  const href = gestiona() ? `/panel/publicaciones/${o.id}` : evento && o.reservations_enabled ? `/panel/asistentes/${o.id}` : '';
  const dentro = `<span class="hoy-linea-t"><b class="title" translate="no">${esc(o.title)}</b>
      <small>${esc(cuando)} · ${etiquetaEstado(o)}${etiquetaOculta(o)}</small></span>${cifrasRapidas(o)}`;
  return href ? `<li><a class="hoy-linea" href="${esc(href)}">${dentro}${ms('chevron_right')}</a></li>`
    : `<li><div class="hoy-linea">${dentro}</div></li>`;
}
/** Un título de Hoy con su botón a la derecha («Ver todo», «Ver todos»). */
const tituloHoy = (id, texto, accion = '') => `<div class="hoy-tit"><h2 id="${id}">${esc(texto)}</h2>${accion}</div>`;

PAGES.hoy = async (v) => {
  // Parado (bloqueado o en pausa): solo el aviso, como Hoy en la app. Lo de
  // gestión lo niega la base, así que su error solo cuenta si no lo está.
  if (bloqueado()) { await cargaCobro(); if (bloqueado()) { renderNav('hoy'); return pintaParado(v); } }
  const ent = esEntidad();
  // «Primeros pasos» y el aviso de la ficha a medias (para salir antes en
  // Sitios) solo a quien gestiona y con el negocio a la vista.
  const candidato = gestiona() && BIZ.verification_status !== 'rejected' && !BIZ.entity?.pending
    && (!ent || BIZ.verification_status === 'verified');
  const sinLocal = esOrganizador() || ent;
  const conFicha = candidato && !sinLocal && BIZ.verification_status === 'verified';
  const [hoy, sub, cerradoDeVerdad, condiciones, cuentas, ficha, cierres, klendar] = await Promise.all([
    // Si falla, lo demás sale igual y su parte dice el error.
    rpc('business_today', { p_business: BIZ.id }).catch((e) => ({ error: e })),
    rpc('my_subscription', { p_business: BIZ.id }).catch(() => null),
    rpc('business_closure_state', { p_ref: BIZ.id }).catch(() => null),
    // Un cambio en las condiciones (solo al propietario; la base lo apunta
    // como visto). Si no llega, no sale: nunca tapa Hoy.
    esPropietario() ? rpc('business_terms_notice', { p_business: BIZ.id }).catch(() => null) : null,
    conFicha ? rpc('my_business_offer_counts', { p_business: BIZ.id }).catch(() => null) : null,
    conFicha ? sb.from('businesses').select('logo_url, cover_image_url, gallery, opening_hours, menu_url, menu_images, created_at, category_id').eq('id', BIZ.id).maybeSingle()
      .then((r) => r.data || {}, () => ({})) : {},
    // Hoy en «Días cerrados»: lo de «Para hoy» no se ve (revisión 3-12, A73).
    cierresDe(),
    // Klendar lo da de baja o lo ha desactivado (P06).
    avisoKlendarDe(),
  ]);
  CIERRE_HOY = cerradoEl(KZ.hoy(TZ), cierres) === 'cierre';
  if (sub) SUB = sinCobroEntidad(sub);
  // Se acaba de bloquear (o de pausar desde otro sitio): a lo que se puede hacer.
  if (bloqueado()) { renderNav('hoy'); return pintaParado(v); }
  // Sin respuesta (una base sin `business_today`), como un día sin nada; un
  // fallo, con su aviso y «Reintentar».
  const d = hoy?.error ? null : hoy && typeof hoy === 'object' && !Array.isArray(hoy) ? hoy : {};
  if (conFicha && ficha.category_id !== undefined) BIZ.category_id = ficha.category_id ?? null;
  // Sin nada publicado o recién dado de alta con la ficha a medias: lo dice
  // «Primeros pasos» (en Negocio) y aquí no se repite el aviso de la ficha.
  const sinNada = cuentas?.publicadas != null ? cuentas.publicadas === 0 : !(cuentas?.total);
  const reciente = ficha.created_at && Date.now() - new Date(ficha.created_at).getTime() < 30 * 86400e3;
  const primeros = conFicha && (sinNada || (reciente && fichaFaltan(ficha).some((f) => !f.hecho)));
  // Un solo aviso arriba: lo más grave primero (cerrado por Klendar, un
  // cambio en las condiciones, cerrado por hoy, en revisión o rechazado, lo
  // del cobro, cerrado hasta nuevo aviso). Como la app. Una entidad que se
  // dio de alta y aún no hemos comprobado lo dice en su lugar (entidades.js).
  const sinCobro = ent || cobro().entity === true;
  const aviso = cerradoDeVerdad ? avisoCerrado()
    : klendar ? avisoKlendar(klendar)
    : condiciones ? avisoCondiciones(condiciones)
    : pausado() && !cerradoIndef() ? avisoCerradoHoy()
    : BIZ.verification_status !== 'verified' && BIZ.entity?.pending ? entAvisoPendiente()
    : BIZ.verification_status !== 'verified' ? avisoVerificacion()
      // Se bloquea en 7 días o menos (prueba, gratis, lo pagado o un impago).
      // Una entidad no paga: ningún aviso de cobro ni de bloqueo (Iván, 11-11).
      : gestiona() && !sinCobro && sub?.billing?.block_soon && sub.billing.block_on ? avisoBloqueoPronto(sub.billing)
      : gestiona() && !sinCobro && sub?.status === 'past_due' ? avisoCobro()
      : gestiona() && !sinCobro && gratisAcabaPronto(sub) ? avisoGratisFin(sub)
      : cerradoIndef() ? `<div class="card pausa"><div>
        <h2 style="margin:0">Cerrado hasta nuevo aviso</h2>
        <p class="muted" style="margin:4px 0 0">${esPropietario()
          ? esc(I18N.t('Ahora mismo no se ve nada de tu negocio. Lo abres de nuevo cuando quieras.'))
          : esc(I18N.t('Solo el propietario puede abrirlo de nuevo.'))}</p></div>
        ${esPropietario() ? '<a class="btn primary" href="/panel/baja">Abrir de nuevo</a>' : ''}</div>` : '';
  // Pendiente de verificación con otro aviso más grave arriba: en una línea,
  // que se vea igual (como Hoy en la app; §4zzz-propent).
  const avisoEsVerif = !cerradoDeVerdad && !klendar && !condiciones && !(pausado() && !cerradoIndef())
    && BIZ.verification_status !== 'verified';
  const lineaPendiente = BIZ.verification_status === 'pending' && !avisoEsVerif ? lineaVerificacion() : '';
  const fichaSitios = !aviso && conFicha && !primeros ? fichaSitiosFalta(ficha) : null;
  // «Cerrar por hoy», junto al día, a quien gestiona y con el local abierto;
  // una entidad no lo tiene (no tiene local ni horario).
  const puedeCerrar = !cerradoIndef() && !pausado() && gestiona() && BIZ.verification_status === 'verified' && !ent && !cerradoDeVerdad;

  // Las cifras de hoy: «validados hoy» (no a una entidad sin eventos con
  // reserva: casi siempre 0), «vistas hoy» y, si hay eventos con reserva
  // hoy, «reservas de hoy» (plazas cogidas de las que hay). Como la app.
  let cifras = '';
  let delDia = '';
  if (d) {
    const hoyL = d.today || [];
    const prox = d.next || [];
    const recientes = d.recent || [];
    const conReserva = hoyL.filter((o) => o.kind === 'future_event' && o.reservations_enabled);
    const valida = !ent || Number(d.validated) > 0 || [...hoyL, ...prox].some((o) => o.kind === 'future_event' && o.reservations_enabled);
    let cogidas = 0;
    let aforo = 0;
    for (const o of conReserva) {
      cogidas += o.seats_taken ?? ((Number(o.redemptions_count) || 0) + (Number(o.reserved_seats) || 0));
      aforo = aforo == null || o.max_redemptions == null ? null : aforo + Number(o.max_redemptions);
    }
    const cifra = (n, de, txt) => `<div class="hoy-cifra"><b>${fmtNum(n)}${de != null ? `<small> /${fmtNum(de)}</small>` : ''}</b><span>${esc(txt)}</span></div>`;
    const nV = Number(d.validated) || 0;
    const nVi = Number(d.views) || 0;
    cifras = `<section class="hoy-cifras" aria-label="${esc(bi('Cifras de hoy', 'Today’s numbers'))}">
      ${valida ? cifra(nV, null, nV === 1 ? bi('validado hoy', 'validated today') : bi('validados hoy', 'validated today')) : ''}
      ${cifra(nVi, null, nVi === 1 ? bi('vista hoy', 'view today') : bi('vistas hoy', 'views today'))}
      ${conReserva.length ? cifra(cogidas, aforo, bi('reservas de hoy', 'booked today')) : ''}</section>`;
    // C81 (P15): «Ver todo» abre la lista (Publicaciones), no la de crear.
    const verTodo = ent && prox.length >= 5
      ? `<a class="linkbtn" href="/panel/publicaciones">${esc(bi('Ver todo', 'See all'))}</a>` : '';
    delDia = `
      ${hoyL.length ? `<section class="hoy-bloque" aria-labelledby="hoyParaHoy">${tituloHoy('hoyParaHoy', bi('Para hoy', 'For today'))}
        <ul class="hoy-lineas card">${hoyL.map((o) => lineaDelDia(o)).join('')}</ul></section>` : ''}
      ${ent ? `<section class="hoy-bloque" aria-labelledby="hoyProximo">${tituloHoy('hoyProximo', bi('Lo próximo', 'Coming up'), verTodo)}
        ${prox.length ? `<ul class="hoy-lineas card">${prox.map((o) => lineaDelDia(o, { conDia: true })).join('')}</ul>`
          : `<p class="muted">${esc(bi('No tienes nada publicado para los próximos días.', 'You have nothing published for the coming days.'))}</p>`}</section>` : ''}
      ${recientes.length ? `<section class="hoy-bloque" aria-labelledby="hoyUltimo">${tituloHoy('hoyUltimo', bi('Lo último validado', 'Latest validated'),
        `<a class="linkbtn" href="/panel/validar?recientes=1">${esc(bi('Ver todos', 'See all'))}</a>`)}
        <ul class="hoy-lineas card">${recientes.map((r) => `<li><a class="hoy-linea" href="/panel/validar?recientes=1"><span class="hoy-linea-t"><b class="title" translate="no">${esc(r.title || queValidado(r))}</b>
          <small>${esc([fmtHora(r.at), queValidado(r), entranTxt(r)].filter(Boolean).join(' · '))}${etiquetaDeshecha(r)}</small></span>${ms('chevron_right')}</a></li>`).join('')}</ul></section>` : ''}`;
    // Sin nada del día en ninguna parte (una entidad tiene «Lo próximo»,
    // que ya dice si no hay nada): lo que saldrá aquí.
    if (!hoyL.length && !recientes.length && !ent) {
      delDia += `<p class="muted hoy-nada" data-hoy-nada>${esc(bi('Nada pendiente ahora mismo. Aquí sale lo del día: lo que hay que contestar, lo publicado para hoy, la cola y lo último validado.',
        "Nothing pending right now. Today's things show up here: what needs a reply, what's published for today, the queue and the latest validated."))}</p>`;
    }
  } else {
    // Lo del día no ha llegado: lo dice y deja reintentar (lo demás sigue).
    delDia = `<div class="card hoy-error"><p class="muted" style="margin:0 0 10px">${esc(friendly(hoy?.error?.message))}</p>
      <button class="btn sm" type="button" data-hoy-otra>${esc(I18N.t('Reintentar'))}</button></div>`;
  }

  v.innerHTML = `
    <div class="page-head hoy-cab"><h1>${esc(diaDeHoy())}</h1><span class="spacer"></span>
      ${puedeCerrar ? `<button class="btn sm ghost" type="button" id="pausa" title="${esc(I18N.t('Hoy no sales como abierto ni salen tus ofertas de hoy. Mañana vuelve a verse solo.'))}">${esc(I18N.t('Hoy no abro'))}</button>` : ''}</div>
    ${aviso}
    ${lineaPendiente}
    <div id="colaSinRedCaja"></div>
    ${aviso ? '' : '<div id="festivoCaja"></div>'}
    ${fichaSitios ? '<div id="fichaSitiosCaja"></div>' : ''}
    ${cifras}
    <div id="pendienteCaja"></div>
    <div id="aforoCaja"></div>
    <div id="ahoraCaja">
      <div id="colaCaja"></div>
      <div id="listoCaja"></div>
      <div id="filasCaja"></div>
    </div>
    ${delDia}`;
  // Con algo en «Ahora», la frase de «Nada pendiente» sobra (llega después).
  const nada = $('[data-hoy-nada]', v);
  if (nada) new MutationObserver(() => { nada.hidden = !!$('#ahoraCaja .fila-inicio, #pendienteCaja .por-contestar, #aforoCaja .card', v); })
    .observe(v, { childList: true, subtree: true });
  const otra = $('[data-hoy-otra]', v);
  if (otra) otra.onclick = () => route();
  // Lo validado sin conexión que aún no ha llegado (revisión 3-12, A57).
  pintaColaSinRed($('#colaSinRedCaja', v));
  herrHoy(v, { cajaFilas: $('#filasCaja', v), cajaPendiente: $('#pendienteCaja', v) });
  herrLimitaAhora($('#ahoraCaja', v));
  const revision = $('#otra-revision', v);
  if (revision) revision.onclick = () => pideOtraRevision(revision);
  const entendido = $('#condiciones-ok', v);
  if (entendido) {
    entendido.onclick = async () => {
      if (entendido.disabled) return;
      entendido.disabled = true;
      try {
        await rpc('acknowledge_business_terms', { p_business: BIZ.id });
        route();
      } catch (e) { toast(friendly(e.message), true); entendido.disabled = false; }
    };
  }
  pintaAforo($('#aforoCaja', v));
  // «¿Abres el 1 de noviembre?» (pedir.js), si no hay otro aviso; si no, el
  // aviso de la ficha a medias (nunca dos avisos apilados).
  {
    const festivo = $('#festivoCaja', v);
    const pinta = () => {
      const caja = $('#fichaSitiosCaja', v);
      if (caja && fichaSitios && !festivo?.childElementCount) caja.innerHTML = avisoFichaSitios(fichaSitios);
    };
    if (typeof pedFestivo === 'function') Promise.resolve(pedFestivo(festivo)).then(pinta, pinta);
    else pinta();
  }
  // «Cola virtual · N esperando», si está abierta (panel/cola.js).
  if (typeof resumenCola === 'function') resumenCola($('#colaCaja', v));
  // «Pedidos de hoy · N preparando», si el avisador está activado (panel/listo.js).
  if (typeof resumenListo === 'function') resumenListo($('#listoCaja', v));
  // «Cerrar por hoy» (junto al día) y «Abrir de nuevo» (en el aviso): sin
  // preguntar antes, con «Deshacer» en el aviso de abajo.
  for (const b of [$('#pausa', v), $('#pausa-abrir', v)]) {
    if (b) b.onclick = () => cambiaCerradoHoy(b, b.id === 'pausa');
  }
};

/** Cerrado por hoy: el único aviso de arriba de Hoy, con «Abrir de
 * nuevo» a quien gestiona (el personal sabe que está cerrado). */
function avisoCerradoHoy() {
  return `<div class="card pausa" role="status"><div>
        <h2 style="margin:0">${esc(I18N.t('Hoy estás cerrado'))}</h2>
        <p class="muted" style="margin:4px 0 0">${esc(I18N.t('Ahora mismo no se ve nada de tu negocio. Mañana vuelve a verse solo.'))}${gestiona() ? '' : ` ${esc(I18N.t('Solo el propietario o un encargado puede abrirlo de nuevo.'))}`}</p></div>
        ${gestiona() ? `<button class="btn primary" type="button" id="pausa-abrir">${esc(I18N.t('Abrir de nuevo'))}</button>` : ''}</div>`;
}

/** Cierra hasta las 6 de la mañana del negocio (mañana abre solo; de
 * madrugada, antes de las 6, las de hoy: no 27 horas) o abre de nuevo. El
 * día del negocio va de 6:00 a 6:00, como las cifras y «Hoy» (P14 · A-92;
 * antes, las 5). Lo mismo que la app. Se deshace desde el aviso. */
async function cambiaCerradoHoy(boton, cerrar, { deshacer = true, negocio = BIZ.id } = {}) {
  if (boton?.disabled) return;
  if (boton) boton.disabled = true;
  const hasta = enDiasNegocio(partesNegocio(new Date()).h < 6 ? 0 : 1, 6);
  try {
    await rpc('set_business_pause', { p_business: negocio, p_until: cerrar ? hasta.toISOString() : null });
    if (BIZ?.id !== negocio) return;
    BIZ.paused_until = cerrar ? hasta.toISOString() : null;
    // Eventos con reservas o lista de espera hasta mañana: ¿cancelar y avisar o dejarlos?
    if (cerrar && deshacer) await avisaEventosDelCierre({ p_until: hasta.toISOString() });
    if (deshacer) {
      toastDeshacer(cerrar ? 'Ahora mismo no se ve nada de tu negocio. Mañana vuelve a verse solo.' : 'Abierto de nuevo',
        // El de entonces: el aviso dura 6 s y sobrevive a cambiar de local
        // (antes «Deshacer» cerraba o abría el otro).
        () => cambiaCerradoHoy(null, !cerrar, { deshacer: false, negocio }));
    }
    route();
  } catch (e) { toast(friendly(e.message), true); if (boton) boton.disabled = false; }
}

/** «¿Hay sitio ahora?» en el resumen: tres botones iguales (Hay sitio ·
 * Casi lleno · Lleno), lo marcado y cuándo, y «Quitar». Cualquiera del
 * equipo; solo si el negocio lo ha activado en «Cómo es tu local». Como
 * `CrowdPanel` en la app. Con el aforo en directo (`capacity_on`, migración
 * 20261234100000) lo marcado a mano manda 30 minutos y luego vuelve el
 * contador: «Marcado a mano · vuelve al contador a las 23:40» y «Volver al
 * contador» (= quitar lo marcado). */
async function pintaAforo(caja, estado = null, { enPuerta = false } = {}) {
  if (!caja) return;
  const KMa = window.KlendarMarcas;
  let st = estado;
  if (!st) {
    try { st = await rpc('business_crowd_status', { p_business: BIZ.id }); } catch { st = null; }
  }
  // Con el aforo en directo no se repite en el resumen: lo pone solo el
  // contador (y su fila, «Aforo en directo · 34 / 60», está en «Ahora»).
  // Marcarlo a mano (manda 30 minutos), en la puerta (`enPuerta`). Como la app.
  if (!KMa || !st || !st.enabled || (st.capacity_on === true) !== enPuerta) { caja.innerHTML = ''; return; }
  const M = KMa.t(I18N.lang);
  const hora = (iso) => new Date(iso).toLocaleTimeString(LOC(), { hour: 'numeric', minute: '2-digit', timeZone: TZ });
  const contador = st.capacity_on === true;
  // Con el aforo, lo marcado a mano que manda ahora (30 min).
  const aMano = contador && st.shown_source === 'manual' && !!st.level;
  // Cerrado, lo marcado en las últimas 2 horas también sale marcado: se
  // verá al abrir (si no, el botón parecía no hacer nada). Como la app.
  const reciente = st.set_at && Date.now() - new Date(st.set_at).getTime() < 2 * 3600 * 1000;
  const actual = contador ? (aMano || (!st.open_now && st.manual_until) ? st.level : null)
    : st.live || (!st.open_now && reciente) ? st.level : null;
  const linea = !st.open_now ? bi('Ahora estás cerrado: no se ve hasta que abras.', "You're closed now: it won't show until you open.")
    : contador ? (aMano && st.manual_until
      ? bi(`Marcado a mano · vuelve al contador a las ${hora(st.manual_until)}`, `Set by hand · back to the counter at ${hora(st.manual_until)}`)
      : bi('Con el aforo en directo, lo que marques manda 30 minutos.', 'With live capacity, what you set by hand wins for 30 minutes.'))
    : actual && st.set_at ? bi(`Marcado ${KMa.hace(st.set_at, 'es')}. Se quita solo a las 2 horas.`, `Set ${KMa.hace(st.set_at, 'en')}. Clears itself after 2 hours.`)
      : st.level ? bi('Lo último que marcaste ya no se ve: ha pasado más de 2 horas.', "What you last set no longer shows: it's been over 2 hours.")
        : bi('Sin marcar: en tu ficha no sale nada.', 'Not set: nothing shows on your page.');
  // Con el aforo, «Quitar» es «Volver al contador» (y solo si manda lo de a mano).
  const quitar = contador ? (actual ? bi('Volver al contador', 'Back to the counter') : '')
    : st.level ? bi('Quitar', 'Clear') : '';
  caja.innerHTML = `<div class="card aforo"><div class="aforo-cab"><h2>${esc(M.crowdTitle)}</h2>
      ${quitar ? `<button type="button" class="linkbtn" data-aforo="">${esc(quitar)}</button>` : ''}</div>
    <div class="aforo-botones" role="group" aria-label="${esc(M.crowdTitle)}">
      ${KMa.CROWD.map((l) => `<button type="button" class="btn${actual === l ? ' on' : ''}" data-aforo="${l}" aria-pressed="${actual === l}">${esc(M.crowd[l])}</button>`).join('')}
    </div>
    <p class="muted" style="margin:8px 0 0">${esc(linea)}</p></div>`;
  $$('[data-aforo]', caja).forEach((b) => {
    b.onclick = async () => {
      const nivel = b.dataset.aforo || null;
      $$('[data-aforo]', caja).forEach((x) => { x.disabled = true; });
      try {
        const nuevo = await rpc('set_business_crowd', { p_business: BIZ.id, p_level: nivel });
        toast(nivel ? bi(`Marcado: ${M.crowd[nivel]}`, `Set: ${M.crowd[nivel]}`) : contador ? bi('Vuelve el contador', 'Back to the counter') : bi('Quitado', 'Cleared'));
        pintaAforo(caja, nuevo, { enPuerta });
      } catch (e) {
        toast(friendly(e.message), true);
        $$('[data-aforo]', caja).forEach((x) => { x.disabled = false; });
      }
    };
  });
}

// ── Publicaciones ───────────────────────────────────────────────────────────
PAGES.publicaciones = async (v, param) => {
  if (!gestiona() && (param === 'nueva-flash' || param === 'nuevo-evento')) {
    pintaSoloGestion(v);
    return;
  }
  // «Crear a partir de esta» (?from=) y «Repetir mañana» (?from=&repeat=1),
  // como en la app.
  const q = new URLSearchParams(location.search);
  const desde = q.get('from') ? { from: q.get('from'), repeat: q.get('repeat') === '1' } : null;
  if (q.get('rrpp') === '1') { const d = desde || {}; d.rrpp = true; return offerForm(v, null, param === 'nuevo-evento' ? 'future_event' : 'flash_offer', d.from ? d : { rrpp: true }); }
  if (param === 'nueva-flash') return offerForm(v, null, 'flash_offer', desde);
  if (param === 'nuevo-evento') return offerForm(v, null, 'future_event', desde);
  if (param) return offerForm(v, param);
  // Sin más, la lista de lo publicado (Negocio › Publicaciones).
  return PAGES.publicar(v, 'lista');
};

// ── Publicar: solo crear (§4zzz-pubfacil, parte 3) ───────────────────────────
/** Arriba «Hazle una foto a tu pizarra o cartel» (el formulario con la foto
 * ya pedida: la IA lo deja como oferta o evento), las baldosas de «¿Qué
 * quieres publicar?», «Tus publicaciones» con su resumen (lleva a Negocio ›
 * Publicaciones) y «Seguir con un borrador» con los tres últimos. */
async function publicarCrea(v) {
  const [cuentasRaw, borradores, , fotoSt, klendar] = await Promise.all([
    rpc('my_business_offer_counts', { p_business: BIZ.id }).catch(() => null),
    pubsElegidas(['borrador']).catch(() => []),
    !herrAhora() ? herrEstado() : null,
    // «Hazle una foto…» solo si ahora se pueden leer fotos: apagado, sin
    // poder usarlo o sin red, no sale (antes abría el formulario en blanco;
    // revisión del 3-12, C83). Como la app.
    BIZ.entity?.pending ? null : rpc('photo_fill_status', { p_business: BIZ.id }).catch(() => null),
    avisoKlendarDe(),
    // C96: en «Seguir con un borrador», las pausadas dicen «En pausa».
    cargaPausadas(),
  ]);
  // Suspendido o desactivado por Klendar: no se publica (P06 · A-16); con
  // preaviso, sí hasta su último día (el aviso arriba).
  const oculto = !!klendar && klendar.kind !== 'leaving';
  const cuentas = cuentasRaw || {};
  const n = (k) => Number(cuentas[k]) || 0;
  // En pausa, aparte de los borradores (como los chips de la lista; P-5).
  const nBorr = n(clavePub('borrador', cuentas));
  const crear = BIZ.entity?.pending ? `<p class="muted crear-bloqueado">${esc(I18N.t('Podrás publicar cuando verifiquemos la entidad.'))}</p>`
    : await herrCrearHtml();
  const resumen = [
    n('activas') ? bi(n('activas') === 1 ? '1 activa' : `${n('activas')} activas`, `${n('activas')} active`) : '',
    nBorr ? bi(nBorr === 1 ? '1 borrador' : `${nBorr} borradores`, nBorr === 1 ? '1 draft' : `${nBorr} drafts`) : '',
    n('pausada') ? `${bi('En pausa', 'Paused')} ${n('pausada')}` : '',
  ].filter(Boolean).join(' · ') || (n('total') ? `${I18N.t('Terminadas')} ${n('terminada')}` : bi('Aún no has publicado nada', 'You haven’t published anything yet'));
  const fila = (href, icono, tit, sub, extra = '') => `<a class="pub-fila${extra}" href="${href}">${ms(icono)}<span class="pub-fila-txt"><b>${esc(tit)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>${ms('chevron_right')}</a>`;
  const ultimos = (borradores || []).filter((o) => o.status === 'draft').slice(0, 3);
  // Rechazado: lo publicado no lo vería nadie. Arriba, el aviso de Hoy (motivo,
  // soporte y «Pedir otra revisión») y sin crear (revisión 3-12, A77; como la app).
  const rechazado = BIZ.verification_status === 'rejected';
  v.innerHTML = `
    <div class="page-head"><h1>${esc(bi('Publicar', 'Publish'))}</h1></div>
    ${klendar ? avisoKlendar(klendar) : ''}
    ${BIZ.verification_status === 'pending' ? lineaVerificacion() : ''}
    ${rechazado ? `<div id="pubRechazado">${avisoVerificacion()}<p class="muted crear-bloqueado">${esc(I18N.t('Mientras tu negocio esté rechazado no se puede publicar: nadie lo vería.'))}</p></div>` : ''}
    ${oculto || rechazado || BIZ.entity?.pending || !fotoSt?.available ? '' : fila('/panel/publicaciones/nueva-flash?foto=1', 'photo_camera', bi('Hazle una foto a tu pizarra o cartel', 'Take a photo of your chalkboard or poster'), bi('Lo preparamos por ti: oferta o evento. Tú lo revisas y publicas.', 'We get it ready for you: an offer or an event. You check it and publish.'), ' pub-fila-foto')}
    ${oculto || rechazado ? '' : crear}
    ${oculto ? '' : '<div id="ideasIA" class="publicar-ideas"></div>'}
    ${fila('/panel/publicaciones', 'campaign', bi('Tus publicaciones', 'Your publications'), resumen)}
    ${ultimos.length ? `<h2 class="pub-borr-tit">${esc(bi('Seguir con un borrador', 'Continue a draft'))}</h2>
      ${ultimos.map((o) => fila(`/panel/publicaciones/${esc(o.id)}`, o.kind === 'flash_offer' ? 'local_offer' : 'event', o.title || '—', PAUSADAS.ids.has(o.id) ? `${bi('En pausa', 'Paused')} · ${fmtDate(o.created_at)}` : fmtDate(o.created_at))).join('')}` : ''}`;
  I18N.translate(v);
  herrCrearActiva(v);
  const revision = $('#otra-revision', v);
  if (revision) revision.onclick = () => pideOtraRevision(revision);
  // «Ideas para esta semana» (como la pestaña Publicar de la app).
  if (window.KAyudas && BIZ.verification_status !== 'rejected' && $('#ideasIA', v)) KAyudas.tarjeta($('#ideasIA', v));
}

// ── Publicar ────────────────────────────────────────────────────────────────
// Como la pestaña Publicar del modo negocio de la app (Iván, 23-11;
// §4zzz-panelapp): arriba «¿Qué quieres publicar?» (las cuatro de siempre y
// «Más formas de publicar ▾», panel/herramientas.js) con las ideas de la
// semana y, debajo, «Publicaciones», la lista entera con sus chips. Antes,
// «Crear» abría una ventana desde el resumen y las publicaciones eran otra
// entrada del menú con «Nueva oferta» y «Nuevo evento» arriba (un camino
// doble). Solo quien gestiona: el personal no tiene Publicar y, si llega
// aquí (un enlace, «Ver todo» de Hoy en una entidad), ve la lista para
// mirar, como «Ver todo» en la app. Parado, solo el aviso (como la app).
PAGES.publicar = async (v, modo) => {
  // Publicar solo crea (§4zzz-pubfacil): la lista, en Negocio › Publicaciones
  // (`modo` «lista»). El personal no publica: su lista, para mirar.
  if (modo !== 'lista' && gestiona() && !bloqueado()) return publicarCrea(v);
  if (bloqueado()) {
    if (!gestiona()) { go('/panel/hoy', true); return; }
    v.innerHTML = `<div class="page-head"><h1>${esc(bi('Publicar', 'Publish'))}</h1></div>${avisoParado(cobro())}`;
    activaParado(v);
    return;
  }
  // Por partes: los recuentos de cada estado los da la base y la lista llega
  // de 24 en 24, ya filtrada («Ver más» al final).
  const qf = new URLSearchParams(location.search).get('estado');
  // Los chips pulsados (varios a la vez); `?estado=` entra con uno.
  const elegidos = new Set(FILTROS_PUB.some(([k]) => k === qf) ? [qf] : []);
  let cuentas = {};
  const pulsados = () => FILTROS_PUB.map(([k]) => k).filter((k) => elegidos.has(k)).map((k) => clavePub(k, cuentas));
  const cuentasP = rpc('my_business_offer_counts', { p_business: BIZ.id }).then((c) => { cuentas = c || {}; });
  const [, primera, otros] = await Promise.all([
    cuentasP,
    // Con `?estado=`, primero los recuentos: dicen si «En pausa» va aparte.
    elegidos.size ? cuentasP.then(() => pubsElegidas(pulsados())) : pubsElegidas([]),
    rpc('my_publishable_businesses', { p_except: BIZ.id }).catch(() => []),
    portadaNegocio(),
    // Qué publicar depende de su tipo (menú del día, antes de cerrar…): si
    // no está guardado de antes, se pide.
    gestiona() && !herrAhora() ? herrEstado() : null,
    // C96: cuáles están en pausa (sin la migración, ninguna).
    cargaPausadas(),
  ]);
  // «¿Qué quieres publicar?»: a quien gestiona. Una entidad aún sin
  // comprobar no publica (la base tampoco la deja); sin verificar, puede
  // preparar, con la línea de arriba (como la app).
  // Las cargadas del filtro elegido; las acciones buscan aquí la suya.
  const offers = [...primera];
  let hayMas = primera.length >= POR_PARTE;
  OTROS_LOCALES = otros || [];
  // El personal: la lista para mirar, con su título de siempre.
  const pubTit = `<h1 id="pubsT">${esc(bi('Publicaciones', 'Publications'))}</h1>`;
  v.innerHTML = `
    <div class="page-head pubs-cab">${pubTit}<span class="spacer"></span>
      <a class="btn sm ghost" href="/panel/calendario">${esc(bi('Calendario', 'Calendar'))}</a>
      <button class="btn sm ghost" id="csv">Exportar CSV</button></div>
    ${esEntidad() ? '' : helpBox('¿Oferta o evento?', bi('<p><b>Oferta</b>: de unas horas a varios días, o cada semana, con cuenta atrás y aforo («café + tostada 2,50 € hasta mediodía»). <b>Evento</b>: algo con fecha, que se guarda en la agenda y puede admitir reserva de plaza.</p>',
      '<p><b>Offer</b>: from a few hours to several days, or every week, with a countdown and a limit (“coffee + toast €2.50 until noon”). <b>Event</b>: something with a date, which people save to their agenda and where people can reserve a place.</p>'))}
    <div class="pubs-barra"><div id="filtroArch"></div><div id="vistaSw"></div></div>
    <div id="list"></div>
    <div id="rules"></div>`;
  // Las archivadas (se borraron con canjes validados) no salen sin pulsar
  // nada: solo con el chip «Archivadas», para ver sus cifras o crear otra a
  // partir de ellas. No se editan ni se vuelven a publicar.
  // Filtro por estado (como en la app: activa, programada, borrador, en
  // revisión, agotada, terminada, archivada) y la vista: las tarjetas que verá
  // la gente o la lista de siempre (más densa). La vista se recuerda.
  let vista = 'tarjetas';
  try { vista = localStorage.getItem('klendar.panel.vista') === 'lista' ? 'lista' : 'tarjetas'; } catch { /* sin permisos */ }

  // Lo que se repite vive en «Lo que se repite» (panel/series.js; se crea en
  // el formulario, «¿Se repite?»): aquí, solo cuántas hay y el enlace.
  const renderRules = async () => {
    const reglas = (await rpc('my_offer_rules', { p_business: BIZ.id })) || [];
    if (!$('#rules')) return;
    $('#rules').innerHTML = reglas.length ? `<p class="muted small">${esc(bi(`${reglas.length === 1 ? '1 publicación se repite sola' : `${reglas.length} publicaciones se repiten solas`}: las ves en «Lo que se repite».`,
      `${reglas.length === 1 ? '1 publication repeats' : `${reglas.length} publications repeat`} automatically: see them in “What repeats”.`))} <a class="link" href="/panel/series">${esc(bi('Abrir', 'Open'))}</a></p>` : '';
  };

  // Otros chips: la primera parte de esos estados.
  const cambiaFiltro = async () => {
    const parte = await pubsElegidas(pulsados());
    offers.length = 0;
    offers.push(...parte);
    hayMas = parte.length >= POR_PARTE;
    render();
  };
  const render = () => {
    // Un botón por estado que tenga alguna (las archivadas, solo aquí).
    const cuenta = (k) => Number(cuentas[clavePub(k, cuentas)]) || 0;
    const nTotal = Number(cuentas.total) || 0;
    // Sin «Todas» y de varios a la vez (Iván, 19-11): ninguno pulsado, todo
    // menos las archivadas; unos cuantos, solo esos estados. Las archivadas
    // salen solo con su chip (también con todos pulsados).
    const chips = FILTROS_PUB.filter(([k]) => cuenta(k) > 0);
    const sobran = [...elegidos].filter((k) => !chips.some(([c]) => c === k));
    if (sobran.length) {
      sobran.forEach((k) => elegidos.delete(k));
      cambiaFiltro().catch((e) => toast(friendly(e.message), true));
      return;
    }
    // Con un solo chip que no sea «Archivadas», pulsarlo no cambia nada.
    const conChips = chips.length > 1 || chips.some(([k]) => k === 'archivada');
    $('#filtroArch', v).innerHTML = conChips ? `<div class="pills" role="group" aria-label="${esc(I18N.t('Filtrar por estado'))}">
      ${chips.map(([k, nombre]) => `<button type="button" data-filtro="${k}" class="${elegidos.has(k) ? 'on' : ''}" aria-pressed="${elegidos.has(k)}" translate="no">${esc(nombre)} <span class="n">${fmtNum(cuenta(k))}</span></button>`).join('')}
    </div>${elegidos.has('archivada') ? `<p class="hint" style="margin:10px 0 0">${esc(I18N.t('Se borraron con canjes validados: ya no se ven en ninguna parte, pero siguen contando en Cifras.'))}</p>` : ''}` : '';
    $$('[data-filtro]', $('#filtroArch', v)).forEach((b) => {
      b.onclick = async () => {
        const k = b.dataset.filtro;
        b.disabled = true;
        const cambia = () => { if (elegidos.has(k)) elegidos.delete(k); else elegidos.add(k); };
        cambia();
        try { await cambiaFiltro(); } catch (e) {
          toast(friendly(e.message), true);
          cambia();
          b.disabled = false;
          return;
        }
        $(`[data-filtro="${k}"]`, $('#filtroArch', v))?.focus();
      };
    });
    $('#vistaSw', v).innerHTML = nTotal ? `<div class="pills vista-sw" role="group" aria-label="${esc(I18N.t('Cómo verlas'))}">
      <button type="button" data-vista="tarjetas" class="${vista === 'tarjetas' ? 'on' : ''}" aria-pressed="${vista === 'tarjetas'}">${svg('rejilla', 18)}${esc(I18N.t('Tarjetas'))}</button>
      <button type="button" data-vista="lista" class="${vista === 'lista' ? 'on' : ''}" aria-pressed="${vista === 'lista'}">${svg('lista', 18)}${esc(I18N.t('Lista'))}</button></div>` : '';
    $$('[data-vista]', $('#vistaSw', v)).forEach((b) => {
      b.onclick = () => {
        vista = b.dataset.vista;
        try { localStorage.setItem('klendar.panel.vista', vista); } catch { /* sin permisos */ }
        render(); $(`[data-vista="${vista}"]`, $('#vistaSw', v))?.focus();
      };
    });
    const filas = offers;
    $('#list', v).innerHTML = !nTotal && !offers.length
      // Qué publicar ya está justo encima (un solo camino).
      ? `<div class="card sin-pubs"><h3>${esc(I18N.t('Todavía no has publicado nada.'))}</h3>
          <p class="muted">${esc(I18N.t('Lo que publiques sale aquí con la misma tarjeta que verá la gente, con su estado y sus cifras.'))}</p></div>`
      : (vista === 'lista' ? tablaPublicaciones(filas) : tarjetasPublicaciones(filas)) + (hayMas ? botonVerMas('pubs') : '');
    activaVideos($('#list', v));
    const mas = $('[data-ver-mas="pubs"]', $('#list', v));
    if (mas) {
      mas.onclick = async () => {
        mas.disabled = true;
        try {
          const antes = offers.length;
          const parte = await pubsElegidas(pulsados(), offers[offers.length - 1]);
          offers.push(...parte);
          hayMas = parte.length >= POR_PARTE;
          render();
          // El foco, en la primera de las nuevas (o en lo que quede).
          ($$('.tj, tbody tr a', $('#list', v))[antes] || $('[data-ver-mas="pubs"]', $('#list', v)))?.focus?.();
        } catch (e) { toast(friendly(e.message), true); mas.disabled = false; }
      };
    }
    $$('[data-act]', $('#list', v)).forEach((b) => {
      b.onclick = async () => {
        const id = b.dataset.id;
        try {
          if (b.dataset.act === 'extend') {
            await ampliarDialogo(offers.find((x) => x.id === id));
            return;
          }
          if (b.dataset.act === 'stats') {
            try { await cifrasDialogo(offers.find((x) => x.id === id), b); } finally {
              b.classList.remove('mov-ocupado'); b.removeAttribute('aria-busy'); b.disabled = false;
            }
            return;
          }
          if (b.dataset.act === 'locales') {
            await localesDialogo(id);
            return;
          }
          if (b.dataset.act === 'cartel-no') {
            toast(cartelNoMotivo(offers.find((x) => x.id === id)));
            return;
          }
          if (b.dataset.act === 'qr') {
            b.closest('details')?.removeAttribute('open');
            qrPublicacion(offers.find((x) => x.id === id), b);
            return;
          }
          if (b.dataset.act === 'cancel-event') {
            // C97: con reservas, cuántas se anulan y que avisamos; sin
            // reservas, solo que sale cancelado.
            const o = offers.find((x) => x.id === id);
            const n = Number(o?.pending_count) || 0;
            if (!await confirmDlg(bi('¿Cancelar el evento?', 'Cancel the event?'), esc(n === 1
              ? bi('Anulamos la reserva y avisamos a la persona. El evento sale como cancelado y nadie más puede reservar.', 'We cancel the booking and tell the person. The event shows as cancelled and nobody else can book.')
              : n > 1
                ? bi(`Anulamos las ${fmtNum(n)} reservas y avisamos a cada persona. El evento sale como cancelado y nadie más puede reservar.`, `We cancel the ${fmtNum(n)} bookings and tell each person. The event shows as cancelled and nobody else can book.`)
                : bi('El evento sale como cancelado y nadie puede reservar. No se borra: sigue en tu lista.', 'The event shows as cancelled and nobody can book. It isn’t deleted: it stays in your list.')),
            { danger: true, submit: bi('Cancelar evento', 'Cancel event') })) return;
            const r = await rpc('cancel_offer', { p_offer: id });
            if (!r?.ok) throw new Error(r?.error || 'unknown');
            toast(r.notified === 1
              ? bi('Evento cancelado. Hemos avisado a la persona que tenía reserva.', 'Event cancelled. We told the person who had booked.')
              : r.notified > 1
                ? bi(`Evento cancelado. Hemos avisado a las ${fmtNum(r.notified)} personas con reserva.`, `Event cancelled. We told the ${fmtNum(r.notified)} people who had booked.`)
                : bi('Evento cancelado.', 'Event cancelled.'));
            route();
            return;
          }
          if (b.dataset.act === 'delete') {
            // Con canjes validados la base no la borra: la archiva (los canjes
            // son del negocio y cuentan en el Informe). Se dice antes.
            const conCanjes = (offers.find((x) => x.id === id)?.redemptions_count || 0) > 0;
            // R1 · A-157 · C94: una fecha de «Cada semana» (`rule_id`) con la
            // regla en marcha: borrarla no para las siguientes (la regla
            // publica una por día y no repite un día ya hecho). Se dice. Sin
            // red o sin saberlo, como antes.
            const filaR = await sb.from('offers').select('rule_id').eq('id', id).maybeSingle().then((r) => r.data, () => null);
            const reglaViva = filaR?.rule_id
              ? ((await rpc('my_offer_rules', { p_business: BIZ.id }).catch(() => null)) || []).some((r) => r.id === filaR.rule_id && r.is_active !== false)
              : false;
            const texto = I18N.t(conCanjes
              ? 'Tiene canjes validados, así que no se borra: se archiva. Deja de verse, sigue contando en Cifras y puedes crear otra a partir de ella.'
              : 'Se borra para siempre, junto con sus estadísticas. Si solo quieres que deje de verse, púlsale a «Pausar».');
            if (!await confirmDlg('Borrar publicación', esc(reglaViva
              ? `${texto} ${I18N.t('Esta fecha sale de «Cada semana»: se seguirán publicando las siguientes. Para que no salgan más, quita ese día de la regla o páusala en «Lo que se repite».')}`
              : texto), { danger: true, submit: 'Borrar' })) return;
            const { error } = await sb.from('offers').delete().eq('id', id);
            if (error) {
              // Con gente que tiene reserva la base no deja borrar (perdería su
              // código sin enterarse): se ofrece cancelarla y avisarles.
              if (!String(error.message).includes('offer_has_reservations')) throw error;
              if (!await confirmDlg('Hay gente con reserva', 'No se puede borrar mientras alguien tenga reserva: perdería su código sin enterarse. Si la cancelas, anulamos las reservas y avisamos a cada persona.', { danger: true, submit: 'Cancelar publicación' })) return;
              const r = await rpc('cancel_offer', { p_offer: id });
              if (!r?.ok) throw new Error(r?.error || 'unknown');
              const en = I18N.lang === 'en';
              toast(r.notified === 1
                ? (en ? 'Publication cancelled. We told the person who had booked.' : 'Publicación cancelada. Hemos avisado a la persona que tenía reserva.')
                : r.notified > 1
                  ? (en ? `Publication cancelled. We told the ${r.notified} people who had booked.` : `Publicación cancelada. Hemos avisado a las ${r.notified} personas con reserva.`)
                  : (en ? 'Publication cancelled.' : 'Publicación cancelada.'));
              route();
              return;
            }
            if (conCanjes) { toast('Archivada'); route(); return; }
          } else {
            // Pausar con gente que tiene reserva o código: la base les avisa;
            // el negocio lo sabe antes.
            const o = offers.find((x) => x.id === id);
            if (b.dataset.act === 'pause' && o?.pending_count > 0
              && !await confirmaAvisos(o.pending_count, o.kind === 'future_event', ['pausa'], bi('¿Pausar la publicación?', 'Pause the publication?'), 'Pausar')) return;
            const { error } = await sb.from('offers').update({ status: b.dataset.act === 'pause' ? 'draft' : 'active' }).eq('id', id);
            if (error) throw error;
          }
          toast('Hecho');
          route();
        } catch (e) { toast(friendly(e.message), true); }
      };
    });
  };
  // Todas (también las archivadas), parte a parte: nunca solo lo que se ve.
  $('#csv').onclick = async () => {
    const b = $('#csv');
    b.disabled = true;
    let todas;
    try { todas = await todasLasPartes((ultima, tam) => misPublicaciones('cualquiera', tam, ultima)); } catch (e) { toast(friendly(e.message), true); b.disabled = false; return; }
    b.disabled = false;
    downloadCsv(`klendar-${BIZ.name}`, todas, [
    ['title', 'Publicación'], [(o) => I18N.t(LABELS[o.kind]), 'Tipo'], [(o) => I18N.t(LABELS[estadoVisible(o)]), 'Estado'],
    ['views', 'Vistas'], ['redemptions_count', 'Canjes'], ['max_redemptions', 'Aforo'], [(o) => plazasOcupadas(o), 'Plazas ocupadas'],
    [(o) => csvFecha(o.kind === 'flash_offer' ? o.redeem_start_at : o.event_at), 'Cuándo'],
    // Las cabeceras en el idioma del panel, como los CSV de Cifras.
  ].map(([c, h]) => [c, I18N.t(h)]));
  };
  render();
  if (gestiona()) renderRules().catch((e) => toast(friendly(e.message), true));
  // Desde el aviso «tu oferta termina en 1 h» (Tu cuenta → notificaciones).
  const qx = new URLSearchParams(location.search);
  const aAmpliar = qx.get('extend') && (offers.find((x) => x.id === qx.get('extend')) || await miPublicacion(qx.get('extend')).catch(() => null));
  if (aAmpliar) {
    cambiaDireccion('/panel/publicaciones');
    ampliarDialogo(aAmpliar);
  }
};

/** Quién ve una publicación (`offers.audience`), las mismas palabras que la
 * app. «Todo el mundo» es lo normal y no lleva etiqueta. */
const AUDIENCIAS = [
  ['all', 'Todo el mundo'],
  ['favorites', 'Solo quien tiene tu negocio en favoritos'],
  ['customers', 'Solo clientes con sellos en alguna de tus tarjetas'],
  // Solo por el enlace o el QR de un RRPP (panel/rrpp.js).
  ['promoters', bi('Solo con el enlace de un RRPP', "Only through a promoter's link")],
];
const etiquetaAudiencia = (o) => (o?.audience === 'favorites' ? ` <span class="tag dim">${esc(I18N.t('Para favoritos'))}</span>`
  : o?.audience === 'customers' ? ` <span class="tag dim">${esc(I18N.t('Para clientes'))}</span>`
    : o?.audience === 'promoters' ? ` <span class="tag rrpp-tag">${esc(bi('Oferta de RRPP', 'Promoter offer'))}</span>` : '');

/** Plazas ocupadas (personas) de una publicación con aforo: lo que dice la
 * base (`seats_left`, según guarde plaza o vaya por orden de llegada) o, con
 * una respuesta antigua, la cuenta de códigos. */
function plazasOcupadas(o) {
  if (o.max_redemptions == null) return null;
  if (o.seats_left != null) return Math.max(0, o.max_redemptions - o.seats_left);
  return o.redemptions_count + (o.holds_seats === false ? 0 : (o.pending_count || 0));
}
const plazasTxt = (o, n) => `${fmtNum(n)}/${fmtNum(o.max_redemptions)}`;

// ── La tarjeta que verá la gente, en el panel ──────────────────────────────
/** La portada del local (la tarjeta la usa si la publicación no trae fotos,
 * como la base). Se lee una vez por negocio. */
async function portadaNegocio() {
  if (BIZ._portada !== undefined) return BIZ._portada;
  try {
    const { data } = await sb.from('businesses').select('cover_image_url').eq('id', BIZ.id).maybeSingle();
    BIZ._portada = data?.cover_image_url || null;
  } catch { BIZ._portada = null; }
  return BIZ._portada;
}
/** Una fila de `my_business_offers` con lo que la tarjeta pública saca del
 * negocio (nombre, logo y portada). */
const conNegocio = (o) => ({ ...o, business_name: BIZ.name, business_logo: BIZ.logo, business_cover: BIZ._portada || null });
/** La tarjeta, en el idioma del panel y en la hora del local. Va dentro de
 * `.tjv` (los estilos de /assets/tarjeta.css) y con `translate="no"`: ya sale
 * en su idioma y el título lo ha escrito el negocio. */
const tarjetaPanel = (o, opts = {}) => KT.tarjeta(conNegocio(o), I18N.lang, { tz: TZ, h: 'h2', ...opts });
/** A dónde lleva la tarjeta de una publicación: a editarla o, a quien no
 * publica (o si está archivada), a su ficha. Una oferta de RRPP no tiene
 * ficha pública (sin el enlace de un RRPP no se abre): a la sección RRPP,
 * con sus enlaces, o se queda en Publicaciones. */
const hrefPub = (o) => (gestiona() && o.status !== 'archived' ? `/panel/publicaciones/${o.id}`
  : o.audience !== 'promoters' ? `/o/${o.id}`
    : gestiona() ? '/panel/rrpp' : '/panel/publicar');
/** Los vídeos de las tarjetas: el primer fotograma (o la portada) y, si
 * `mover`, en marcha y en silencio (nunca con «reducir movimiento»). */
function activaVideos(caja, mover = false) {
  const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const vid of $$('video[data-src]', caja)) {
    if (!vid.getAttribute('src')) vid.setAttribute('src', vid.dataset.src);
    vid.muted = true;
    if (mover && !quieto) vid.play?.().catch(() => { /* se queda la portada */ });
  }
}

/** El estado de una publicación, uno solo y en el orden de la app
 * (`business_dashboard_screen`): archivada, rechazada, en revisión, borrador
 * (o programada, si tiene hora de publicarse), cancelada, terminada, agotada
 * y activa. */
/** R1 · A-157 · C96: las que están en pausa (pausadas con «Pausar»: en
 * borrador, ya salieron alguna vez y sin programar), de
 * `my_paused_offer_ids` (migración 20261299802810 de la app). Salen «En
 * pausa» con «Reanudar», no «Borrador» con «Activar». Tienen su chip si los
 * recuentos las separan (`filtrosPub`, P-5). Sin la migración (prod hasta que la lance Iván) o sin red, la lista se queda
 * vacía y todo sale como antes. */
const PAUSADAS = { biz: null, ids: new Set() };
async function cargaPausadas() {
  try {
    const ids = await rpc('my_paused_offer_ids', { p_business: BIZ.id });
    PAUSADAS.biz = BIZ.id;
    PAUSADAS.ids = new Set(Array.isArray(ids) ? ids : []);
  } catch {
    PAUSADAS.biz = BIZ.id;
    PAUSADAS.ids = new Set();
  }
}
function estadoPub(o) {
  if (o.status === 'archived') return 'archivada';
  if (o.moderation_status === 'rejected') return 'rechazada';
  if (o.moderation_status === 'pending') return 'revision';
  if (o.status === 'draft') {
    return o.publish_at && new Date(o.publish_at) > new Date() ? 'programada'
      : PAUSADAS.ids.has(o.id) ? 'pausa' : 'borrador';
  }
  if (o.status === 'cancelled') return 'cancelada';
  if (estadoVisible(o) === 'expired') return 'terminada';
  if (o.status === 'sold_out' || (o.seats_left != null && o.seats_left <= 0)) return 'agotada';
  return 'activa';
}
/** Estado → [nombre, clase de la etiqueta]. Las mismas palabras que la app. */
const ESTADOS_PUB = {
  activa: [bi('Activa', 'Active'), 'st-active'],
  programada: [bi('Programada', 'Scheduled'), 'st-scheduled'],
  borrador: [bi('Borrador', 'Draft'), 'st-draft'],
  pausa: [bi('En pausa', 'Paused'), 'st-draft'],
  revision: [bi('En revisión', 'In review'), 'st-pending'],
  rechazada: [bi('Rechazada', 'Rejected'), 'st-rejected'],
  agotada: [bi('Agotada', 'Sold out'), 'st-sold_out'],
  terminada: [bi('Terminada', 'Ended'), 'st-expired'],
  cancelada: [bi('Cancelada', 'Cancelled'), 'st-cancelled'],
  archivada: [bi('Archivada', 'Archived'), 'st-archived'],
};
/** Los filtros de «Tus publicaciones»: [clave, nombre]. */
// Los mismos siete que la app (migración 20261240400000): cubren los diez
// estados sin huecos. «Activas» lleva también las agotadas (una agotada de
// esta noche sigue en curso), «Revisión» las que están en revisión y las
// rechazadas, y «Terminadas» también las canceladas. «En pausa», aparte de
// «Borradores», si la base los separa (P-5, migración 20261299804400): entonces
// los recuentos traen `pausada` y `sin_publicar` (los dos juntos, `borrador`,
// que es lo que sigue pidiendo la app 0.1.15). Sin ella, `pausada` no viene,
// no sale su chip y «Borradores» son todos, como antes.
const FILTROS_PUB = [
  ['activas', bi('Activas', 'Active')],
  ['programada', bi('Programadas', 'Scheduled')],
  ['borrador', bi('Borradores', 'Drafts')],
  ['pausada', bi('En pausa', 'Paused')],
  ['revisiones', bi('Revisión', 'Review')],
  ['terminada', bi('Terminadas', 'Ended')],
  ['archivada', bi('Archivadas', 'Archived')],
];
/** El estado de la base de cada chip, según lo que traigan los recuentos. */
const clavePub = (k, cuentas) => (k === 'borrador' && cuentas && 'pausada' in cuentas ? 'sin_publicar' : k);
/** Cerrado (por hoy o hasta nuevo aviso): una activa no la ve nadie. Como
 * «Oculta: estás cerrado» en «Para hoy» de la app. */
const etiquetaOculta = (o) => ((pausado() || CIERRE_HOY) && sePuedePausar(o)
  ? ` <span class="tag" translate="no">${esc(I18N.t('Oculta: estás cerrado'))}</span>` : '');
const etiquetaEstado = (o) => {
  const [nombre, cls] = ESTADOS_PUB[estadoPub(o)];
  const cuando = estadoPub(o) === 'programada' ? ` · ${fmtDate(o.publish_at)}` : '';
  return `<span class="tag ${cls}" translate="no">${esc(nombre)}${esc(cuando)}</span>`;
};
/** Las cifras de un vistazo: vistas, canjes, plazas, reservas y lista de espera. */
/** Una oferta «Sin código: solo informa» (§4zzz-sincodigo): no hay canjes
 * que contar, solo las vistas y los «Voy». */
const sinCodigoPub = (o) => o?.kind === 'flash_offer' && (o.no_code === true || o.style?.no_code === true);
function cifrasRapidas(o) {
  const v = o.views || 0;
  const c = o.redemptions_count || 0;
  const partes = [
    esc(bi(`${fmtNum(v)} ${v === 1 ? 'vista' : 'vistas'}`, `${fmtNum(v)} ${v === 1 ? 'view' : 'views'}`)),
    sinCodigoPub(o) ? esc(I18N.t('Sin código'))
      : esc(bi(`${fmtNum(c)} ${c === 1 ? 'canje' : 'canjes'}`, `${fmtNum(c)} ${c === 1 ? 'redemption' : 'redemptions'}`)),
  ];
  if (o.max_redemptions != null) partes.push(esc(bi(`${plazasTxt(o, plazasOcupadas(o))} plazas`, `${plazasTxt(o, plazasOcupadas(o))} places`)));
  if (o.kind === 'future_event' && o.reservations_enabled && o.reserved_seats) partes.push(esc(bi(`${fmtNum(o.reserved_seats)} ${o.reserved_seats === 1 ? 'reservada' : 'reservadas'}`, `${fmtNum(o.reserved_seats)} reserved`)));
  if (o.waitlist_count) partes.push(esc(bi(`${fmtNum(o.waitlist_count)} en lista de espera`, `${fmtNum(o.waitlist_count)} on the waiting list`)));
  if (o.views >= 20 && o.redemptions_count) {
    const c = (o.redemptions_count / o.views * 100).toLocaleString(LOC(), { maximumFractionDigits: 1 });
    partes.push(esc(bi(`${c} % de conversión`, `${c}% conversion`)));
  }
  return `<p class="pub-cifras" translate="no">${partes.join('<span aria-hidden="true"> · </span>')}</p>`;
}
/** «Enseñar QR» de una publicación activa y abierta a todos (flujo RRPP,
 * 10-12; como la app): el QR de su ficha a pantalla completa, para que
 * alguien lo escanee en la calle o en la barra. Lo puede enseñar todo el
 * equipo. En la web no se puede subir el brillo: fondo claro y la pantalla
 * sin apagarse. Esc o «Cerrar» vuelven a donde estaba el foco. */
function qrPublicacion(o, volver = null) {
  if (!o) return;
  const url = `${location.origin.replace('://www.', '://')}${I18N.web('/o', '/en/o')}/${encodeURIComponent(o.id)}`;
  const caja = document.createElement('div');
  caja.className = 'qr-pub-full';
  caja.setAttribute('role', 'dialog');
  caja.setAttribute('aria-modal', 'true');
  caja.setAttribute('aria-labelledby', 'qr-pub-t');
  caja.innerHTML = `
    <button type="button" class="btn ghost qr-pub-cerrar" data-qr-cerrar>${esc(I18N.t('Cerrar'))}</button>
    <div class="qr-pub-caja" role="img" aria-label="${esc(`${I18N.t('Código QR')}: ${o.title || ''}`)}"></div>
    <h2 id="qr-pub-t">${esc(o.title || '')}</h2>
    <p class="muted">${esc(BIZ?.name || '')}</p>
    <p class="muted small">${esc(I18N.t('Escanéalo con la cámara del móvil: se abre en Klendar.'))}</p>`;
  const qr = window.qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  caja.querySelector('.qr-pub-caja').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  document.body.appendChild(caja);
  let despierta = null;
  const pide = async () => {
    if (despierta || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    try { despierta = await navigator.wakeLock.request('screen'); } catch { despierta = null; }
  };
  pide();
  document.addEventListener('visibilitychange', pide);
  const cierra = () => {
    document.removeEventListener('visibilitychange', pide);
    document.removeEventListener('keydown', tecla);
    if (despierta) despierta.release().catch(() => {});
    caja.remove();
    volver?.closest?.('.actions')?.querySelector('summary')?.focus();
  };
  const tecla = (ev) => { if (ev.key === 'Escape') cierra(); };
  document.addEventListener('keydown', tecla);
  caja.querySelector('[data-qr-cerrar]').onclick = cierra;
  caja.querySelector('[data-qr-cerrar]').focus();
}
/** «Imprimir cartel» de una publicación (§4zzz-cartel): la página de la web,
 * en el idioma del panel (los ocho; la ficha del QR, en español o inglés). */
const cartelPubUrl = (id) => `${I18N.web('/cartel', '/en/poster')}/${encodeURIComponent(id)}${['es', 'en'].includes(I18N.lang) ? '' : `?lang=${encodeURIComponent(I18N.lang)}`}`;
/** Por qué una publicación no tiene cartel ('' si lo tiene): una exclusiva
 * (solo la ven favoritos o clientes). Sin +18 desde Edad 18 (9-12). */
const cartelNoMotivo = (o) => (!o ? ''
  : o.audience === 'favorites' || o.audience === 'customers' ? I18N.t('Una exclusiva no tiene cartel: solo la ven tus favoritos o tus clientes. Avísales con «Avisar a mis clientes».')
    : '');
/** R1 · A-157 · C97: «Cancelar evento», aparte de «Borrar»: un evento por
 * venir (ni terminado, ni cancelado, ni archivado). `cancel_offer` anula las
 * reservas, avisa a cada persona y vacía la lista de espera; el evento queda
 * «Cancelado» (no se borra). */
const seCancelaEvento = (o) => o.kind === 'future_event' && !['cancelled', 'archived'].includes(o.status)
  && !(finDe(o) && new Date(finDe(o)) < new Date());
/** Las acciones de una publicación (las mismas en las tarjetas y en la lista). */
function accionesPub(o) {
  // Las mismas opciones y en el mismo orden que el ⋮ de la app (paridad
  // 2026-10-22): Editar · Cifras · Asistentes · Pausar/Activar y, en «Más»,
  // Crear a partir de esta · Repetir mañana / Repetir · Ampliar 1 h · Repetir
  // cada semana… · Serie… · Publicar en otros locales… · Compartir en
  // historias · Imprimir cartel · Borrar.
  const crear = `/panel/publicaciones/${o.kind === 'flash_offer' ? 'nueva-flash' : 'nuevo-evento'}?from=${esc(o.id)}`;
  const asistentes = o.kind === 'future_event' && o.reservations_enabled ? `<a class="btn sm ghost" href="/panel/asistentes/${esc(o.id)}">Asistentes</a>` : '';
  const cifras = `<button type="button" class="btn sm ghost" data-act="stats" data-id="${esc(o.id)}">Cifras</button>`;
  // Archivada: solo sus cifras y, a quien publica, crear otra igual.
  // Rechazada (P11, A-20): no se copia, no se repite ni se publica en otros
  // locales; se edita (vuelve a «En revisión») o se borra.
  const rechazada = o.moderation_status === 'rejected';
  if (o.status === 'archived') {
    return `<div class="actions">${cifras}${gestiona() && !rechazada ? `<a class="btn sm ghost" href="${crear}">Crear a partir de esta</a>` : ''}</div>`;
  }
  // Solo se comparte lo que se ve: activa o agotada (una programada, un
  // borrador o una terminada daban «Ya no está»); una oferta de RRPP tampoco
  // (su QR no la abre sin el enlace de un RRPP).
  // «Imprimir cartel» (§4zzz-cartel): una exclusiva no tiene
  // (su QR no la enseñaría a quien pasa): el botón sigue y dice por qué.
  // «Enseñar QR» (flujo RRPP, 10-12): una activa y abierta a todos, su QR a
  // pantalla completa para que alguien la escanee en la calle o en la barra.
  const ensenar = estadoPub(o) === 'activa' && o.audience === 'all' && seComparte(o)
    ? `<button type="button" data-act="qr" data-id="${esc(o.id)}">${esc(I18N.t('Enseñar QR'))}</button>` : '';
  const difundir = seComparte(o) && o.audience !== 'promoters'
    ? `${ensenar}<a href="${I18N.web('/historia/o', '/en/story/o')}/${esc(o.id)}" target="_blank" rel="noopener">Compartir en historias</a>
      ${cartelNoMotivo(o) ? `<button type="button" data-act="cartel-no" data-id="${esc(o.id)}">Imprimir cartel</button>`
    : `<a href="${esc(cartelPubUrl(o.id))}" target="_blank" rel="noopener">Imprimir cartel<span class="sr-only"> (${esc(bi('se abre en otra pestaña', 'opens in a new tab'))})</span></a>`}` : '';
  // El personal ve cifras, asistentes y lo que se comparte.
  if (!gestiona()) {
    return `<div class="actions">${cifras}${asistentes}${difundir ? `<details class="mas"><summary class="btn sm ghost">Más</summary><div class="mas-menu">${difundir}</div></details>` : ''}</div>`;
  }
  // «Repetir» con una sola regla (como la app): agotada, terminada o
  // cancelada. Una oferta, mañana a la misma hora; un evento, el mismo
  // día de la semana siguiente a la misma hora.
  const repetir = !rechazada && (estadoPub(o) === 'agotada' || estadoPub(o) === 'terminada' || estadoPub(o) === 'cancelada');
  // El botón según el estado (§4zzz-pubfacil): Repetir (agotada, terminada o
  // cancelada), Activar (un borrador por venir) o Editar; lo demás, en «Más».
  const activable = o.status === 'draft' && !o.publish_at && !(finDe(o) && new Date(finDe(o)) < new Date());
  const editar = `/panel/publicaciones/${esc(o.id)}`;
  const principal = repetir ? `<a class="btn sm" href="${crear}&repeat=1">${o.kind === 'flash_offer' ? 'Repetir mañana' : 'Repetir'}</a>`
    : activable ? `<button type="button" class="btn sm" data-act="activate" data-id="${esc(o.id)}">${estadoPub(o) === 'pausa' ? esc(bi('Reanudar', 'Resume')) : 'Activar'}</button>`
      : `<a class="btn sm" href="${editar}">Editar</a>`;
  return `<div class="actions">
    ${principal}
    <details class="mas"><summary class="btn sm ghost">Más</summary><div class="mas-menu">
      ${repetir || activable ? `<a href="${editar}">Editar</a>` : ''}
      <button type="button" data-act="stats" data-id="${esc(o.id)}">Cifras</button>
      ${o.kind === 'future_event' && o.reservations_enabled ? `<a href="/panel/asistentes/${esc(o.id)}">Asistentes</a>` : ''}
      ${sePuedePausar(o) ? `<button type="button" data-act="pause" data-id="${esc(o.id)}">Pausar</button>` : ''}
      ${rechazada ? '' : `<a href="${crear}">Crear a partir de esta</a>`}
      ${o.kind === 'flash_offer' && o.status === 'active' && new Date(o.redeem_end_at) > new Date() ? `<button type="button" data-act="extend" data-id="${esc(o.id)}">Ampliar 1 h</button>` : ''}
      ${OTROS_LOCALES.length && o.status !== 'cancelled' && !rechazada ? `<button type="button" data-act="locales" data-id="${esc(o.id)}">Publicar en otros locales…</button>` : ''}
      ${difundir}
      ${seCancelaEvento(o) ? `<button type="button" class="bad" data-act="cancel-event" data-id="${esc(o.id)}">${esc(bi('Cancelar evento', 'Cancel event'))}</button>` : ''}
      <button type="button" class="bad" data-act="delete" data-id="${esc(o.id)}">Borrar</button>
    </div></details>
  </div>`;
}
/** «Tus publicaciones» en tarjetas: la misma que verá la gente y, debajo,
 * su estado, sus cifras y lo que se puede hacer con ella. Pulsar la tarjeta
 * la edita (o, a quien no publica, abre su ficha). */
const tarjetasPublicaciones = (rows) => `<div class="pubs pubs-negocio">${rows.map((o) => `
  <div class="pub-item pub-${estadoPub(o)}">
    <div class="tjv" translate="no">${tarjetaPanel(o, { href: hrefPub(o) })}</div>
    <div class="pub-meta">
      <p class="pub-estado">${etiquetaEstado(o)}${etiquetaAudiencia(o)}${etiquetaEdadPub(o)}</p>
      ${cifrasRapidas(o)}
      ${accionesPub(o)}
    </div>
  </div>`).join('')}</div>`;
/** La lista de siempre (más densa), con las mismas acciones. */
const tablaPublicaciones = (rows) => table({
  cols: [
    { h: 'Publicación', r: (o) => `${primeraFoto(o.images) ? `<img class="thumb" src="${esc(KFotos.mini(primeraFoto(o.images)))}" data-original="${esc(primeraFoto(o.images))}" alt="" loading="lazy">` : ((o.images || []).some(esVideo) || !globalThis.KlendarSinFoto ? `<span class="ph">${ms((o.images || []).some(esVideo) ? 'play_circle' : o.kind === 'flash_offer' ? 'local_offer' : 'event')}</span>` : KlendarSinFoto.html({ categoria: o.category_id, clase: 'ph' }))}<b class="title" translate="no">${esc(o.title)}</b><span class="sub">${esc(I18N.t(LABELS[o.kind]))} · ${fmtDate(o.kind === 'flash_offer' ? o.redeem_start_at : o.event_at)}${etiquetaAudiencia(o)}</span>` },
    { h: 'Estado', r: (o) => etiquetaEstado(o) },
    { h: 'Plazas', r: (o) => o.max_redemptions == null ? '—' : `<span data-plazas="${esc(o.id)}">${plazasTxt(o, plazasOcupadas(o))}</span>` },
    { h: 'Vistas', num: true, r: (o) => fmtNum(o.views) },
    { h: 'Canjes', num: true, r: (o) => fmtNum(o.redemptions_count) },
    { h: '', r: (o) => accionesPub(o) },
  ],
  rows,
  empty: 'Ninguna con este filtro.',
});

/** Antes de un cambio que avisa a quien ya tiene reserva o código (fechas o
 * pausa): la base les manda la notificación al guardar; el negocio lo
 * decide sabiéndolo, como con la bajada de precio. `n`: códigos vivos
 * (`offer_pending_codes` / `pending_count`); `motivos`: fechas | pausa.
 * Devuelve true si sigue adelante. */
async function confirmaAvisos(n, evento, motivos, titulo, boton) {
  const quien = evento
    ? bi(n === 1 ? '1 persona con reserva recibirá un aviso.' : `${n} personas con reserva recibirán un aviso.`,
      n === 1 ? '1 person with a booking will be notified.' : `${n} people with a booking will be notified.`)
    : bi(n === 1 ? '1 persona con código recibirá un aviso.' : `${n} personas con código recibirán un aviso.`,
      n === 1 ? '1 person with a code will be notified.' : `${n} people with a code will be notified.`);
  const QUE = evento ? {
    fechas: bi('Les avisamos del cambio de fecha; su reserva sigue valiendo y la pueden anular.',
      "We'll tell them about the new date; their booking is still valid and they can cancel it."),
    pausa: bi('Su reserva sigue valiendo; les avisamos de que está en pausa.',
      "Their booking is still valid; we'll tell them it's paused."),
    // P05 (A-19, A-158): el sitio y la edad mínima también se avisan.
    sitio: bi('Les contamos el sitio nuevo. Su reserva o código sigue valiendo.',
      "We'll tell them about the new place. Their booking or code is still valid."),
    edad: bi('Les avisamos de la edad mínima nueva: en la puerta pueden pedirles el DNI.',
      "We'll tell them about the new minimum age: they may be asked for ID at the door."),
  } : {
    fechas: bi('Les avisamos del cambio de fecha; su código sigue valiendo y lo pueden anular.',
      "We'll tell them about the new date; their code is still valid and they can cancel it."),
    pausa: bi('Su código sigue valiendo; les avisamos de que está en pausa.',
      "Their code is still valid; we'll tell them it's paused."),
    sitio: bi('Les contamos el sitio nuevo. Su reserva o código sigue valiendo.',
      "We'll tell them about the new place. Their booking or code is still valid."),
    edad: bi('Les avisamos de la edad mínima nueva: en la puerta pueden pedirles el DNI.',
      "We'll tell them about the new minimum age: they may be asked for ID at the door."),
  };
  const html = `<p style="margin:0"><b>${esc(quien)}</b></p>${motivos.map((m) => `<p class="muted" style="margin:0">${esc(QUE[m])}</p>`).join('')}`;
  return (await modal({ title: titulo, html, submit: boton })) !== null;
}

/** «Ampliar 1 h»: con la hora nueva a la vista, como en la app. */
async function ampliarDialogo(o) {
  if (!o || !o.redeem_end_at) return;
  const hm = fmtHora;
  const nueva = new Date(new Date(o.redeem_end_at).getTime() + 36e5);
  const en = I18N.lang === 'en';
  // Ya terminada (el aviso «termina en 1 h» abierto tarde): se dice, sin
  // preguntar «terminará a las 17:35» con una hora que ya pasó (revisión
  // 10-11, como la app).
  if (new Date(o.redeem_end_at).getTime() <= Date.now()) {
    toast('Esa oferta ya ha terminado. Puedes repetirla mañana.', true);
    return;
  }
  if (!await confirmDlg(en ? 'Extend by an hour?' : '¿Ampliar una hora?',
    esc(en ? `“${o.title}” will end at ${hm(nueva)}. Anyone who already has a code can use it until then.`
      : `«${o.title}» terminará a las ${hm(nueva)}. Quien ya tenga su código lo podrá usar hasta entonces.`),
    { submit: 'Ampliar 1 h' })) return;
  const r = await rpc('extend_offer', { p_offer: o.id, p_minutes: 60 }).catch((e) => ({ ok: false, error: e.message }));
  if (!r?.ok) {
    toast(r?.error === 'already_over' ? 'Esa oferta ya ha terminado. Puedes repetirla mañana.'
      : r?.error === 'too_long' ? '«Ampliar 1 h» llega como mucho a 24 h en total. Para más, edita la oferta y cambia cuándo acaba.'
        : r?.error === 'not_authorized' ? ERRORS.not_authorized : 'No se ha podido guardar', true);
    return;
  }
  toast(en ? `Extended until ${hm(r.redeem_end_at)}` : `Ampliada hasta las ${hm(r.redeem_end_at)}`);
  route();
}

/** «Cifras» de una publicación: los últimos 14 días, cómo va frente a las
 * demás del negocio y, en eventos con reserva, la asistencia. Lo mismo que la
 * hoja de estadísticas de la app. */
async function cifrasDialogo(o, boton = null) {
  if (!o) return;
  // Mientras llegan las cifras, el botón se funde en la rueda (GLOSARIO,
  // «Botón ocupado»): antes no daba ninguna señal y parecía que no iba.
  boton?.classList.add('mov-ocupado');
  boton?.setAttribute('aria-busy', 'true');
  if (boton) boton.disabled = true;
  const listo = () => {
    boton?.classList.remove('mov-ocupado');
    boton?.removeAttribute('aria-busy');
    if (boton) boton.disabled = false;
  };
  const sinCod = sinCodigoPub(o);
  const [dias, bench, asis, voy] = await Promise.all([
    rpc('offer_daily_stats', { p_offer: o.id, p_days: 14 }).catch(() => []),
    rpc('offer_benchmark', { p_offer: o.id }).catch(() => null),
    o.kind === 'future_event' && o.reservations_enabled
      ? rpc('offer_attendance', { p_offer: o.id }).catch(() => null) : Promise.resolve(null),
    sinCod ? rpc('offer_going_count', { p_offer: o.id }).catch(() => null) : Promise.resolve(null),
  ]);
  const d = dias || [];
  // A81: el periodo de verdad, los días en que estuvo publicada (como mucho 14).
  const periodoCifras = (filas, fmt) => {
    if (!filas.length) return I18N.t('Últimos 14 días');
    const de = fmt(filas[0].day);
    const a = fmt(filas[filas.length - 1].day);
    return de === a ? I18N.t('El {day}').replace('{day}', de) : I18N.t('Del {from} al {to}').replace('{from}', de).replace('{to}', a);
  };
  const vistas = d.reduce((a, x) => a + (x.views || 0), 0);
  const canjes = d.reduce((a, x) => a + (x.redemptions || 0), 0);
  const conv = vistas ? fmtPct(canjes / vistas * 100, 1) : '—';
  const max = Math.max(1, ...d.map((x) => x.views || 0));
  // `day` es una fecha sin hora («2026-09-27»): se lee tal cual, sin zona.
  const dia = (s) => new Date(`${String(s).slice(0, 10)}T12:00:00Z`).toLocaleDateString(LOC(), { day: 'numeric', month: 'short', timeZone: 'UTC' });
  let comparativa = '';
  if (bench && bench.conversion != null && bench.business_avg && bench.compared_with >= 2) {
    const delta = Math.round(((bench.conversion - bench.business_avg) / bench.business_avg) * 100);
    const en = I18N.lang === 'en';
    comparativa = delta >= 0
      ? (en ? `Doing ${delta}% better than your average.` : `Va un ${delta} % mejor que tu media.`)
      : (en ? `Doing ${-delta}% below your average.` : `Va un ${-delta} % por debajo de tu media.`);
  }
  // Frente a las parecidas de otros negocios de la zona (P14 · A-92, C107;
  // la base de antes no lo da).
  if (bench && bench.conversion != null && bench.zone_avg && bench.zone_compared_with >= 3) {
    const zona = Math.round(((bench.conversion - bench.zone_avg) / bench.zone_avg) * 100);
    const en = I18N.lang === 'en';
    if (Math.abs(zona) >= 15) {
      comparativa = [comparativa, zona >= 0
        ? (en ? `Compared with similar ones in your area, it’s doing ${zona}% better.` : `Frente a las parecidas de tu zona, va un ${zona} % mejor.`)
        : (en ? `Compared with similar ones in your area, it’s doing ${-zona}% worse.` : `Frente a las parecidas de tu zona, va un ${-zona} % peor.`)].filter(Boolean).join(' ');
    }
  }
  const hora = bench?.best_hours?.[0]?.hour;
  const pad = (n) => String(n).padStart(2, '0');
  const html = sinCod ? `
    <div class="kpis">
      <div class="kpi"><b>${fmtNum(vistas)}</b><span>Vistas</span></div>
      <div class="kpi"><b>${voy == null ? '—' : fmtNum(Number(voy))}</b><span>«Voy»</span></div>
    </div>
    <p class="muted" style="margin:0">Sin código: no se cuentan los canjes.</p>
    <h3 style="margin:6px 0 0">${esc(periodoCifras(d, dia))}</h3>
    ${vistas ? `<div class="spark">${d.map((x) => `<i title="${esc(dia(x.day))}: ${x.views}" style="height:${Math.round((x.views / max) * 100)}%"></i>`).join('')}</div>`
      : `<p class="muted" style="margin:0">${esc(I18N.t('Todavía nadie la ha visto.'))}</p>`}` : `
    <div class="kpis">
      <div class="kpi"><b>${fmtNum(vistas)}</b><span>Vistas</span></div>
      <div class="kpi"><b>${fmtNum(canjes)}</b><span>Canjes</span></div>
      <div class="kpi"><b>${conv}</b><span>Conversión</span></div>
    </div>
    <h3 style="margin:6px 0 0">${esc(periodoCifras(d, dia))}</h3>
    ${vistas ? `<div class="spark">${d.map((x) => `<i title="${esc(dia(x.day))}: ${x.views} · ${x.redemptions}" style="height:${Math.round((x.views / max) * 100)}%"><u style="height:${x.views ? Math.round((x.redemptions / Math.max(x.views, 1)) * 100) : 0}%"></u></i>`).join('')}</div>`
      : '<p class="muted" style="margin:0">Todavía nadie la ha visto. En cuanto lleguen visitas y canjes, los verás aquí día a día.</p>'}
    ${comparativa ? `<p style="margin:0">${esc(comparativa)}</p>` : ''}
    ${hora != null ? `<p class="muted" style="margin:0">${I18N.lang === 'en'
      ? `Your busiest time for redemptions is ${pad(hora)}:00–${pad((hora + 1) % 24)}:00.`
      : `Cuando más te canjean es entre las ${pad(hora)}:00 y las ${pad((hora + 1) % 24)}:00.`}</p>` : ''}
    ${asis ? `<h3 style="margin:6px 0 0">Asistencia</h3>
      <div class="kpis">
        ${/* En personas, como la app: una reserva para tres son tres (antes
          «Reservas» contaba códigos sin los ya entrados y «Han entrado», códigos). */
        o.max_redemptions != null
          ? `<div class="kpi"><b>${plazasTxt(o, plazasOcupadas(o))}</b><span>Plazas</span></div>`
          : `<div class="kpi"><b>${fmtNum((asis.reserved_seats ?? asis.reserved) + (asis.attended_seats ?? asis.attended))}</b><span>Reservas</span></div>`}
        <div class="kpi"><b>${fmtNum(asis.attended_seats ?? asis.attended)}</b><span>Han entrado</span></div>
        ${asis.expected_cents && gestiona() ? `<div class="kpi"><b>${fmtMoney(asis.expected_cents)}</b><span>Si viene todo el mundo</span></div>` : ''}
      </div>
      <p class="muted" style="margin:0">${asis.waitlist ? `${fmtNum(asis.waitlist)} ${I18N.lang === 'en' ? 'on the waiting list' : 'en lista de espera'} · ` : ''}${esc(I18N.t('El cobro es tuyo, en la puerta: aquí solo contamos plazas a precio de tarifa.'))}</p>` : ''}
    ${vistas ? '<p style="margin:0"><button type="button" class="btn sm" data-csvdia>Exportar CSV</button></p>' : ''}`;
  listo();
  const abierto = modal({ title: o.title, html, submit: 'Cerrar', cancel: '' });
  I18N.translate($('#modal'));
  const csv = $('#modal [data-csvdia]');
  if (csv) {
    csv.onclick = () => downloadCsv(`klendar-${o.title}-diario`, d, [
      [(x) => String(x.day).slice(0, 10), 'Día'], ['views', 'Vistas'], ['redemptions', 'Canjes'],
    ].map(([c, h]) => [c, I18N.t(h)]));
  }
  await abierto;
}

/** Los otros locales que lleva quien ha entrado. Se llena al abrir
 * Publicaciones; si solo tienes uno, el botón ni aparece. */
let OTROS_LOCALES = [];

/** «En otros locales…»: copiar la misma publicación a los que elijas.
 *
 * Cada copia es una publicación de verdad, con la dirección de su local, sus
 * códigos y sus cifras. El QR de la calle Mayor no puede valer en la
 * sucursal de al lado. */
async function localesDialogo(offerId) {
  const r = await modal({
    title: 'Publicar también en…',
    intro: 'Se crea una copia en cada local que marques, con su dirección y su propio código. Las cifras de cada uno van por separado.',
    fields: OTROS_LOCALES.map((b) => ({
      name: `b_${b.id}`,
      type: 'checkbox',
      value: false,
      label: [b.name, b.address, b.city].filter(Boolean).join(' · ')
        + (b.verification_status !== 'verified' ? bi(' (sin verificar todavía)', ' (not verified yet)') : ''),
    })),
    submit: 'Publicar',
  });
  if (!r) return;
  const elegidos = OTROS_LOCALES.map((b) => b.id).filter((id) => r[`b_${id}`]);
  if (!elegidos.length) return;

  const res = await rpc('copy_offer_to_businesses', { p_offer: offerId, p_businesses: elegidos })
    .catch((e) => ({ ok: false, error: e.message }));
  if (!res?.ok) { toast(res?.error ? friendly(res.error) : 'No se ha podido copiar', true); return; }

  const fallos = res.failed || [];
  if (res.copies && !fallos.length) {
    toast(res.copies === 1 ? 'Publicada en 1 local' : bi(`Publicada en ${res.copies} locales`, `Posted at ${res.copies} venues`));
  } else if (res.copies) {
    toast(bi(`Copiada en ${res.copies}; ${fallos.length} no se han podido`, `Copied to ${res.copies}; ${fallos.length} failed`), true);
  } else {
    // El caso más común y el más útil de explicar: una publicación vieja con
    // un −X % a la que le falta el precio anterior que exige la ley.
    const motivo = fallos[0]?.error || '';
    toast(motivo === 'prior_price_required'
      ? 'Añade el precio anterior a la publicación antes de copiarla'
      : motivo === 'already_copied' ? 'Ya estaba copiada en ese local'
        : 'No se ha podido copiar', true);
  }
  route();
}

/** «¿Para niños?» → `offers.for_kids`: null (como el local), true o false.
 * Con edad mínima nunca true. */
const forKids = (adultos, valor) => (valor === 'no' ? false : valor === 'si' && !adultos ? true : null);

/** Formulario de publicación (nueva o existente). */
async function offerForm(v, id, kindDefault, desde = null) {
  // Un empleado valida códigos, no publica (como en la app).
  if (!gestiona()) {
    // El mismo aviso que al entrar por la dirección en algo que no es suyo.
    pintaSoloGestion(v);
    return;
  }
  // R1 · A-157 · C85: al guardar lo que se editaba desde otra pantalla (Hoy,
  // Cifras, una ficha, la lista…), se vuelve allí. Sin saber de dónde venía
  // (recién abierta, recargada) o desde otro formulario, a Publicar, como antes.
  const vuelta = RUTA_PREVIA && !/^\/panel\/publicaciones\/./.test(RUTA_PREVIA) ? RUTA_PREVIA : null;
  let o = { kind: kindDefault || 'flash_offer', max_per_user: 1, code_ttl_minutes: 5, images: [], status: 'active',
    ...(desde?.rrpp ? { audience: 'promoters' } : {}),
    // Desde «Fidelizar» › «Crear una exclusiva» (?exclusiva=1): solo para
    // quien te tiene en favoritos (se cambia a clientes en «Más opciones»).
    ...(!desde && /[?&]exclusiva=1\b/.test(location.search) ? { audience: 'favorites' } : {}) };
  // La vista previa usa la portada del local si la publicación no trae fotos.
  await portadaNegocio();
  if (id) {
    // Un enlace viejo o de otro de tus negocios: a la lista, como el cartel
    // y los asistentes (antes salía «Editar» con el formulario en blanco).
    const mia = await miPublicacion(id);
    if (!mia) {
      // La borraste (o el aviso es viejo): se dice, y a la lista.
      toast(I18N.t('Esa publicación ya no está en {negocio}.').replace('{negocio}', BIZ.name));
      go('/panel/publicaciones', true);
      return;
    }
    o = mia;
  } else if (!desde?.from) {
    // Como la app: una oferta empieza ya y dura 3 h; un evento, mañana
    // a las 20:00. Se cambia en un momento; un formulario en blanco frena.
    // Desde el calendario (?dia=AAAA-MM-DD), ese día: la oferta a las 18:00
    // (o ya, si es hoy) y el evento a las 20:00, en la hora del local.
    const ahora = new Date(); ahora.setSeconds(0, 0);
    const pedido = (/[?&]dia=(\d{4}-\d{2}-\d{2})\b/.exec(location.search) || [])[1];
    const enDia = pedido && pedido > KZ.hoy(TZ) ? pedido.split('-').map(Number) : null;
    if (o.kind === 'flash_offer') {
      const ini = enDia ? KZ.instante(TZ, enDia[0], enDia[1], enDia[2], 18) : ahora;
      o.redeem_start_at = ini.toISOString();
      o.redeem_end_at = new Date(ini.getTime() + 3 * 36e5).toISOString();
    } else {
      o.event_at = (enDia ? KZ.instante(TZ, enDia[0], enDia[1], enDia[2], 20) : enDiasNegocio(pedido === KZ.hoy(TZ) ? 0 : 1, 20)).toISOString();
    }
  }
  if (!id && desde?.from) {
    // Nueva, rellena con otra: textos, fotos, precio, aforo y diseño. Las
    // fechas no (siempre cambian), salvo «Repetir mañana»: a la misma hora.
    const src = await miPublicacion(desde.from);
    if (src) {
      o = { ...src, id: undefined, status: 'active', publish_at: null };
      if (desde.repeat && src.kind === 'flash_offer' && src.redeem_start_at) {
        // Mañana (de hoy) a la misma hora del negocio y con la misma duración.
        const ini = new Date(src.redeem_start_at);
        const dura = src.redeem_end_at ? new Date(src.redeem_end_at) - ini : 3 * 36e5;
        const hora = partesNegocio(ini);
        const nuevo = enDiasNegocio(1, hora.h, hora.min);
        o.redeem_start_at = nuevo.toISOString();
        o.redeem_end_at = new Date(nuevo.getTime() + dura).toISOString();
      } else if (desde.repeat && src.event_at) {
        // Un evento: el mismo día de la semana, a la misma hora y con la misma
        // duración, en la primera semana que aún no ha pasado (desde mañana),
        // como la app.
        const ini = new Date(src.event_at);
        const hora = partesNegocio(ini);
        const diaSemana = (d) => new Date(d.toLocaleString('en-US', { timeZone: TZ })).getDay();
        let dias = 1;
        while (dias < 8 && diaSemana(enDiasNegocio(dias, 12)) !== diaSemana(ini)) dias++;
        const nuevo = enDiasNegocio(dias, hora.h, hora.min);
        o.event_at = nuevo.toISOString();
        o.event_end_at = src.event_end_at ? new Date(nuevo.getTime() + (new Date(src.event_end_at) - ini)).toISOString() : null;
        o.redeem_start_at = null; o.redeem_end_at = null;
      } else {
        // «Crear a partir de esta»: fechas nuevas, como la app (Iván, 16-11).
        // Una oferta, desde ahora y 3 horas; un evento, mañana a las
        // 20:00 en la hora del local, sin fin.
        const ya = new Date(); ya.setSeconds(0, 0);
        if (src.kind === 'flash_offer') {
          o.redeem_start_at = ya.toISOString();
          o.redeem_end_at = new Date(ya.getTime() + 3 * 36e5).toISOString();
          o.event_at = null; o.event_end_at = null;
        } else {
          o.event_at = enDiasNegocio(1, 20).toISOString();
          o.event_end_at = null; o.redeem_start_at = null; o.redeem_end_at = null;
        }
      }
      if (desde.rrpp) o.audience = 'promoters';
    }
  }
  // «Oferta para el partido» (Partidos que pones, `?partido=<id>`): la oferta
  // flash ya rellena con el partido, de 30 min antes al final de la emisión.
  // Al guardarla se une a él (`set_business_broadcast_offer`).
  const partidoId = !id && !desde?.from ? (/[?&]partido=([0-9a-f-]{36})(?:&|$)/i.exec(location.search) || [])[1] : null;
  const partido = partidoId ? await rpc('broadcast_basic', { p_broadcast: partidoId, p_lang: I18N.lang }).catch(() => null) : null;
  if (partido?.id) {
    const SPx = globalThis.KlendarEmisiones.t(I18N.lang);
    o.kind = 'flash_offer';
    o.title = SPx.offerTitle(partido.title).slice(0, 90);
    o.description = SPx.offerDesc;
    const ini = new Date(Math.max(Date.now(), new Date(partido.starts_at).getTime() - 30 * 6e4));
    ini.setSeconds(0, 0);
    o.redeem_start_at = ini.toISOString();
    o.redeem_end_at = partido.ends_at || new Date(new Date(partido.starts_at).getTime() + 2 * 36e5).toISOString();
  }
  // «¿Para niños?» y «¿Bajo techo o al aire libre?» no vienen en
  // `my_business_offers`: se leen de la publicación al editarla o al crear
  // otra a partir de ella (la copia los conserva).
  const origenLugar = id || desde?.from;
  if (origenLugar) {
    // Y lo de RRPP (para qué RRPP, plazas y hasta cuándo vale el código).
    const { data: lugarPlan } = await sb.from('offers')
      .select('for_kids, setting, promoter_scope, promoter_quota, promoter_code_until, promoter_code_hours, solo_friendly, charity, kid_ages, card_requirements, listen_url')
      .eq('id', origenLugar).maybeSingle();
    if (lugarPlan) Object.assign(o, lugarPlan);
    // «Entradas: Normales o Nominativas» (migración 20261241100001), aparte:
    // si no llega, el formulario sale igual (con «Normales»).
    const { data: nominativas } = await sb.from('offers').select('named_tickets').eq('id', origenLugar).maybeSingle()
      .then((r) => r, () => ({ data: null }));
    o.named_tickets = nominativas?.named_tickets === true;
  }
  // «Para ir» (migración 20261293100000 de la app; §4zzz-parair): lo de
  // siempre del local y, al editar o al crear otra a partir de una, lo de la
  // publicación. Aparte: sin la migración (prod hasta que la lance Iván) la
  // consulta falla y el formulario sale sin edad mínima y sin mandar nada de
  // esto.
  const [{ data: localPI, error: errPI }, { data: pubPI }] = await Promise.all([
    sb.from('businesses').select('dress_code, dress_banned, music_styles, min_age').eq('id', BIZ.id).maybeSingle()
      .then((r) => r, () => ({ data: null, error: true })),
    origenLugar ? sb.from('offers').select('dress_code, dress_theme, dress_banned, music_styles, min_age, entry_notes').eq('id', origenLugar).maybeSingle()
      .then((r) => r, () => ({ data: null })) : Promise.resolve({ data: null }),
  ]);
  const paraIrOk = !errPI && !!localPI;
  if (paraIrOk && pubPI) Object.assign(o, pubPI);
  // «Abrir reservas el…» (`app_config.reservation_opening`, migración
  // 20261284200000), aparte como en la app: al crear otra a partir de esta
  // no se copia. Si falla, como apagado (ni sale ni se manda).
  // Lo de abajo no depende de nada de lo anterior: se pide a la vez (antes,
  // uno detrás de otro, el formulario tardaba en abrir un viaje por cada uno).
  const [aperturaR, preguntasR, datosRrpp, artistasIni, dpaR] = await Promise.all([
    rpc('reservation_opening_info', { p_offer: id || null }).catch(() => null),
    rpc('booking_questions_for', { p_offer: origenLugar || null }).catch(() => null),
    rrppFormularioCarga(origenLugar, o),
    artistasDe(origenLugar),
    // EIPD PA-04: el contrato de encargo para las de salud. Sin la migración
    // (la web va contra prod) o apagado, nada.
    rpc('health_dpa_status', { p_business: BIZ.id }).catch(() => null),
  ]);
  const apertura = aperturaR || {};
  const aperturaOn = apertura.enabled === true;
  const aperturaAbierta = !!id && !!apertura.opens_at && apertura.open === true;
  const aperturaFmt = (iso) => KZ.fmt(iso, TZ, LOC(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  // «Preguntas al reservar» (`app_config.booking_questions`, migración
  // 20261284300000), aparte como en la app: al crear otra a partir de esta
  // se copian (sin respuestas); al editar, con respuestas ya dadas, las que
  // hay no se cambian. Si falla, como apagado (ni sale ni se manda).
  const preguntasInfo = preguntasR || {};
  const preguntasOn = preguntasInfo.enabled === true && typeof editorPreguntas === 'function';
  const preguntasFijas = id && preguntasInfo.locked ? (preguntasInfo.questions || []).length : 0;
  // Las palabras de salud (la lista de la base, 20261284350000): marcan la
  // pregunta como de salud al escribir. Sin ella, la base la marca al guardar.
  const saludTerminos = preguntasOn ? ((await rpc('booking_health_terms', {}).catch(() => null)) || []) : [];
  // «Solo con el enlace de un RRPP» (los RRPP del negocio y los elegidos) y
  // «Quién actúa» (panel/artistas.js, los que ya tiene o la que se copia):
  // pedidos arriba, con lo demás.
  const teniaArtistas = !!id && artistasIni.length > 0;
  // Organizador sin local fijo: todo lo suyo es «en otro sitio» (con el sitio
  // obligatorio), y «Dónde» va en lo esencial, sin poder quitarlo.
  const organizador = esOrganizador();
  const rrppHtml = rrppFormularioHtml(o, datosRrpp);
  // Crear a partir de una fecha de una serie: la nueva sigue en ella (se
  // puede quitar). Quien la sigue recibirá un aviso cuando se publique.
  const serieCopia = !id && desde?.from
    ? (await seriesDeNegocio()).find((s) => s.status === 'active' && (s.offer_ids || []).includes(desde.from)) || null
    : null;
  // Una entidad (ayuntamiento, asociación…): solo eventos gratis, sin
  // descuento, precio, «Quién la ve», primera visita ni edad (la base tampoco
  // lo deja: `entity_events_only`; §4zzz-propent). Lo nuevo que llega como
  // oferta (el calendario, una idea) se abre como evento; lo de antes de
  // ser entidad se edita tal cual.
  const entidadPub = typeof esEntidad === 'function' && esEntidad();
  if (entidadPub && !id) {
    o = { ...o, discount: null, price_cents: null, adults_only: false, audience: 'all' };
    if (o.kind !== 'future_event') o = { ...o, kind: 'future_event', event_at: o.event_at || o.redeem_start_at, event_end_at: null };
  }
  let kind = o.kind === 'future_event' ? 'future_event' : 'flash_offer';
  const isFlash = () => kind === 'flash_offer';
  // «Sin código: solo informa» (§4zzz-sincodigo): solo una oferta para todo
  // el mundo, sin primera visita y que no sea la del partido (esas se
  // comprueban con el código). La marca viaja en el aspecto (`style.no_code`).
  const sinCodigo0 = o.kind === 'flash_offer' && (o.no_code === true || o.style?.no_code === true);
  const puedeSinCodigo = () => isFlash() && !esEntidad() && !partido?.id
    && (val('audience') || 'all') === 'all' && !campo('first_visit')?.checked;
  const sinCodigo = () => puedeSinCodigo() && val('no_code') === 'si';
  // Al pasar a una audiencia que lleva código, vuelve a «Con código» y se dice.
  const vuelveConCodigo = () => {
    if (val('no_code') !== 'si' || puedeSinCodigo()) return;
    pon('no_code', 'no');
    toast(I18N.t('Para esa audiencia hace falta código: la oferta vuelve a «Con código».'));
  };
  const disc = o.discount || {};
  // «Ideas» (las de su gremio, generadas desde la app en ideas.js; solo en
  // una nueva en blanco) y «Tus plantillas» (lo que el negocio ha guardado).
  let ideas = [];
  const [{ data: yo }, { data: tpl }] = await Promise.all([
    !id && !desde ? sb.from('businesses').select('category_id').eq('id', BIZ.id).maybeSingle() : Promise.resolve({ data: null }),
    sb.from('offer_templates').select('id, name, data, updated_at').eq('business_id', BIZ.id).order('updated_at', { ascending: false }).limit(50),
  ]);
  if (!id && !desde) {
    const slug = CATS.find((c) => c.id === yo?.category_id)?.slug;
    const IDEAS = window.KLENDAR_IDEAS || { general: [], bySlug: {} };
    ideas = (IDEAS.bySlug[slug] || IDEAS.general).filter((t) => t.kind === kind);
  }
  // La del partido ya viene rellena: sin ideas encima.
  if (partido?.id) ideas = [];
  // Sin nada publicado aún: las ofertas que se repiten solas de su gremio,
  // de dos toques (alta rápida, 2026-11-05). «Prefiero escribir otra»
  // (`?idea=1`) ya ha elegido el formulario.
  let sugForm = [];
  if (!id && !desde && !partido?.id && kind === 'flash_offer' && !esOrganizador() && !esEntidad() && !/[?&](idea|primera|exclusiva|partido)=/.test(location.search)) {
    const c = await rpc('my_business_offer_counts', { p_business: BIZ.id }).catch(() => null);
    if (c && !Number(c.total)) sugForm = await sugerenciasDelNegocio();
  }
  let guardadas = tpl || [];
  const en = I18N.lang === 'en';
  document.body.classList.add('con-barra-pub');
  // En vivo: lo que estaba publicado se edita con «Guardar cambios».
  // Agotada también está publicada (se ve, con lista de espera), como en la app:
  // «Pasar a borrador» · «Guardar cambios».
  const enVivo = !!id && ['active', 'sold_out'].includes(o.status);
  // Una foto o un vídeo subiéndose: la barra no guarda hasta que acaba.
  let subiendo = false;
  let programada = id && o.status === 'draft' && o.publish_at ? o.publish_at : null;

  const tituloSolo = () => (kind === 'future_event'
    ? (id ? I18N.t('Editar evento') : desde?.rrpp ? bi('Nuevo evento para RRPP', 'New event for promoters') : I18N.t('Nuevo evento'))
    : (id ? I18N.t('Editar oferta') : desde?.rrpp ? bi('Nueva oferta para RRPP', 'New offer for promoters') : I18N.t('Nueva oferta')));
  // Con varios locales, en cuál (revisión 3-12, A76): «Nueva oferta · Bar Centro».
  const titulo = () => (BIZZES.length > 1 && BIZ?.name ? `${tituloSolo()} · ${BIZ.name}` : tituloSolo());
  // Una elección en píldoras (radio): la marcada en tinta, como en la app.
  const elige = (name, opciones, actual, etiqueta) => `<div class="elige" role="radiogroup" aria-label="${esc(etiqueta)}">${opciones.map(([val, txt]) =>
    `<label><input type="radio" name="${name}" value="${esc(val)}" ${String(actual ?? '') === String(val) ? 'checked' : ''}><span>${esc(txt)}</span></label>`).join('')}</div>`;
  const ayuda = (temas) => helpBox(I18N.t('¿Cómo funciona?'), temas.map(([h, t]) => `<p><b>${esc(h)}</b><br>${esc(t)}</p>`).join(''));
  const bloque = (bid, tit, cuerpo, abierto = false) => `<details class="bloque" id="${bid}"${abierto ? ' open' : ''}><summary><span class="b-tit">${esc(tit)}</span><span class="b-res" id="${bid}Res"></span></summary><div class="b-cuerpo">${cuerpo}</div></details>`;
  const kidsVal = o.for_kids === true ? 'si' : o.for_kids === false ? 'no' : '';
  // Marcas (tanda A): varias a la vez, en píldoras como `elige`.
  const KMp = window.KlendarMarcas;
  const MK = KMp.t(I18N.lang);
  const eligeVarios = (name, opciones, actuales, etiqueta) => `<div class="elige" role="group" aria-label="${esc(etiqueta)}">${opciones.map(([val, txt]) =>
    `<label><input type="checkbox" name="${name}" value="${esc(val)}" ${(actuales || []).includes(val) ? 'checked' : ''}><span>${esc(txt)}</span></label>`).join('')}</div>`;

  // «Para ir»: lo del local (sin «Temática»), si tiene algo; la edad del local
  // vale para todas (se sube, no se baja). Una publicación sin nada suyo
  // (null) es «Como el local»; sin interruptor, lo suyo empieza vacío.
  const localPara = paraIrOk ? { dress: localPI.dress_code || '', banned: localPI.dress_banned || [], music: localPI.music_styles || [] } : null;
  const localTiene = !!localPara && Boolean(localPara.dress || localPara.banned.length || localPara.music.length);
  const edadLocal = paraIrOk ? KMp.edadDe(false, localPI.min_age) : null;
  const comoLocal0 = o.dress_code == null && o.dress_banned == null && o.music_styles == null;
  const pi0 = {
    dress: o.dress_code ?? (localTiene ? localPara.dress : ''),
    banned: o.dress_banned ?? (localTiene ? localPara.banned : []),
    music: o.music_styles ?? (localTiene ? localPara.music : []),
  };
  const edad0 = entidadPub ? null : KMp.edadDe(false, o.min_age);
  const paraIrHtml = !paraIrOk ? '' : bloque('bParaIr', MK.paraIr, `
        <label class="opcion bl-fila" id="piComoRow" hidden><input type="checkbox" name="pi_como_local" ${comoLocal0 ? 'checked' : ''}><span><b>${esc(I18N.t('Como el local'))}</b><br><small class="muted" id="piComoTxt"></small></span></label>
        <div id="piPropio">
          <div class="bl-fila">
            <p class="etq">${esc(MK.dress)}</p>
            ${elige('pi_dress', KMp.VESTIMENTA.map((k) => [k, MK.dressOpt[k]]), pi0.dress, MK.dress)}
            <label class="f" id="piTemaRow" style="margin-top:10px" ${pi0.dress === 'themed' ? '' : 'hidden'}><span>${esc(MK.themeLabel)}</span><input name="dress_theme" maxlength="60" value="${esc(o.dress_theme || '')}" placeholder="${esc(MK.themeHint)}"></label>
          </div>
          <div class="bl-fila">
            <p class="etq">${esc(MK.banned)}</p>
            ${eligeVarios('dress_banned', KMp.PROHIBIDO.map((k) => [k, MK.bannedOpt[k]]), pi0.banned, MK.banned)}
          </div>
          <div class="bl-fila">
            <p class="etq">${esc(MK.music)}</p>
            ${eligeVarios('music_styles', KMp.MUSICA.map((k) => [k, MK.musicOpt[k]]), pi0.music, MK.music)}
          </div>
        </div>
        <div class="bl-fila solo-negocio" id="piEdadRow">
          <p class="etq">${esc(MK.minAge)}</p>
          <div class="elige" role="radiogroup" aria-label="${esc(MK.minAge)}">${[['', MK.ageAny, ''], ...KMp.EDADES.map((n) => [String(n), MK.ageBadge(n), MK.ageA11y(n)]), ['otra', I18N.t('Otra…'), '']].map(([val, txt, a11y]) =>
    `<label><input type="radio" name="min_age" value="${val}" ${(val === 'otra' ? edad0 != null && !KMp.EDADES.includes(edad0) : String(edad0 ?? '') === val) ? 'checked' : ''}${a11y ? ` aria-label="${esc(a11y)}"` : ''}><span>${esc(txt)}</span></label>`).join('')}</div>
          <label class="f" id="edadOtraRow" style="margin-top:10px" ${edad0 != null && !KMp.EDADES.includes(edad0) ? '' : 'hidden'}><span>${esc(I18N.t('Otra edad (de 18 a 99)'))}</span><input name="min_age_otra" type="number" inputmode="numeric" min="18" max="99" step="1" value="${edad0 != null && !KMp.EDADES.includes(edad0) ? edad0 : 30}"></label>
          <p class="hint" id="piEdadAyuda"></p>
          ${edadLocal ? `<p class="hint"><b>${esc(MK.ageVenueFloor(edadLocal))}</b></p>` : ''}
        </div>
        <label class="f bl-fila"><span>${esc(MK.notes)} <small>${esc(I18N.t('(opcional)'))}</small></span><input name="entry_notes" maxlength="120" value="${esc(o.entry_notes || '')}" placeholder="${esc(MK.notesHint)}"></label>
        ${ayuda([
          [MK.minAge, MK.ageHintDoor],
          ...(localTiene ? [[I18N.t('Como el local'), MK.venueHint]] : []),
        ])}`);

  // «Dónde»: en «Más opciones»; a un organizador, en lo esencial (tras
  // «Cuándo»), siempre «en otro sitio» y sin el interruptor.
  const conSitio = organizador || !!o.venue_address;
  const dondeHtml = `
        <fieldset class="f full lugar plano" id="lugarSet"><legend${organizador ? '' : ' class="sr"'}>Dónde</legend>
          <label class="opcion"${organizador ? ' hidden' : ''}><input type="checkbox" name="venue_on" ${conSitio ? 'checked' : ''}><span>Es en otro sitio</span></label>
          <p class="hint" id="lugarAyuda"></p>
          <div id="lugarCampos" class="form-grid" ${conSitio ? '' : 'hidden'}>
            <label class="f"><span>Nombre del sitio <small>(opcional)</small></span><input name="venue_name" maxlength="80" value="${esc(o.venue_name || '')}" placeholder="Ej.: Sala Clamores"></label>
            <label class="f"><span>Dirección del sitio</span><input name="venue_address" maxlength="160" value="${esc(o.venue_address || '')}" placeholder="Calle, número y ciudad"></label>
            <div class="full" id="lugarMapaCaja">
              <p style="margin:0 0 8px"><button class="btn sm" type="button" id="buscarLugar">${ms('location_on')}Buscar en el mapa</button>
                <span class="muted" id="lugarTxt"></span></p>
              <div class="mapa" id="mapaLugar"></div>
            </div>
          </div>
        </fieldset>`;
  // «Quién la ve» (y los RRPP) y «Solo para quien viene por primera vez»: su
  // fila; en una de RRPP, una exclusiva o una de primera visita (nueva o al
  // editarla), la primera y abierta: es lo que define ese tipo (Iván, 30-11 y
  // 2-12, como la app; §4zzz-pubfacil). Se decide al abrir y no se mueve.
  const primera0 = o.style?.first_visit === true || (!id && /[?&]primera=1\b/.test(location.search));
  const quienArriba = !entidadPub && ((o.audience || 'all') !== 'all' || primera0);
  const quienHtml = `
        <fieldset class="f full filtro-sellos solo-negocio plano" id="quienSet"><legend class="sr">Quién la ve</legend>
          ${AUDIENCIAS.map(([k, t]) => `<label class="opcion"><input type="radio" name="audience" value="${k}" ${(o.audience || 'all') === k ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}
          <p class="hint" id="audAyuda" ${['all', 'promoters'].includes(o.audience || 'all') ? 'hidden' : ''}>Los demás ven que es exclusiva, sin el beneficio.</p>
          ${rrppHtml.quien}
        </fieldset>
        <label class="opcion bl-fila solo-negocio" id="primeraRow"${(o.audience || 'all') === 'promoters' ? ' hidden' : ''}><input type="checkbox" name="first_visit" ${primera0 ? 'checked' : ''}><span><b>${esc(bi('Solo para quien viene por primera vez', 'First-time visitors only'))}</b><br><small class="muted">${esc(bi('Solo la podrá sacar quien no haya canjeado nunca nada en tu negocio. Tu equipo no cuenta.', "Only people who have never redeemed anything at your business can get it. Your team doesn't count."))}</small></span></label>`;
  // ── «Publicar fácil» (Iván, 2-12; RUNBOOK de la app §4zzz-pubfacil) ──────
  // «Entrada» de un evento: gratis, con precio o con enlace de entradas. Sin
  // elegir a mano, lo que dicen el precio y el enlace (al cargar, al aplicar
  // una plantilla o al rellenar desde una foto, un enlace o un texto).
  let entradaElegida = null;
  const enForm = (n, x) => (v.querySelector('#form') ? v.querySelector(`[name=${n}]`)?.value : x);
  const entradaDe = () => entradaElegida
    || (String(enForm('external_url', o.external_url) ?? '').trim() ? 'link'
      : !entidadPub && String(enForm('price', o.price_cents) ?? '').trim() ? 'price' : 'free');
  // «Como tu local (apto)» / «(bajo techo)»: lo que dice «Cómo es tu local».
  const amen = await sb.from('businesses').select('amenities').eq('id', BIZ.id).maybeSingle()
    .then((r) => r.data?.amenities || [], () => []);
  const comoTuLocal = (que) => {
    const valor = que === 'ninos'
      ? (amen.includes('kids') ? I18N.t('apto') : I18N.t('sin decir'))
      : amen.includes('indoor') && (amen.includes('outdoor') || amen.includes('terrace')) ? I18N.t('bajo techo y al aire libre')
        : amen.includes('indoor') ? I18N.t('bajo techo')
          : amen.includes('outdoor') || amen.includes('terrace') ? I18N.t('al aire libre') : I18N.t('sin decir');
    return I18N.t('Como tu local ({v})').replace('{v}', valor);
  };
  // La fila que define lo que se crea (una de RRPP, una exclusiva, una de
  // primera visita o la oferta del partido): la primera y abierta.
  const filaArriba = quienArriba ? 'bQuien' : partido?.id ? 'bDesc' : null;
  const filasArriba = () => {
    const filas = {
      bDesc: bloque('bDesc', I18N.t('Descripción'), `
        <label class="f"><span>Descripción <small>(opcional)</small></span><textarea name="description" rows="3" maxlength="600" placeholder="${esc(I18N.t('Qué incluye, cómo es…'))}">${esc(o.description || '')}</textarea></label>`, filaArriba === 'bDesc'),
      bDonde: organizador ? '' : bloque('bDonde', I18N.t('Dónde'), dondeHtml),
      bQuien: entidadPub ? '' : bloque('bQuien', I18N.t('Quién la ve'), quienHtml, filaArriba === 'bQuien'),
    };
    const orden = ['bDesc', 'bDonde', 'bQuien'];
    if (filaArriba) orden.sort((a2, b2) => (b2 === filaArriba) - (a2 === filaArriba));
    return orden.map((k) => filas[k]).join('\n      ');
  };
  v.innerHTML = `
    <div class="page-head form-cab"><a class="btn sm ghost" href="/panel/publicar">← Volver</a><h1 id="pubTitulo">${esc(titulo())}</h1><span class="spacer"></span>
      <details class="mas tpl-menu"><summary class="btn sm ghost">Plantillas</summary>
        <div class="mas-menu" role="menu">
          <button type="button" role="menuitem" id="usarTpl">Usar una plantilla…</button>
          <button type="button" role="menuitem" id="saveTpl">Guardar como plantilla…</button>
          <button type="button" role="menuitem" id="borraTpl">Borrar plantillas…</button>
        </div></details></div>
    <p class="tipo-linea"${entidadPub ? ' hidden' : ''}><span id="tipoPregunta"></span> <button type="button" class="linkbtn" id="cambiaTipo"></button></p>
    <div id="lineaCerrado"></div>
    <div id="mediasCaja"></div>
    <p class="hint solo-fecha" id="soloEsta" hidden></p>
    <div class="pub-editor">
    <form class="pub-form${entidadPub ? ' es-entidad' : ''}" id="form" novalidate>
      <input type="hidden" name="kind" value="${kind}">
      <div id="ideaIA"></div>
      <div id="fotoRellena"></div>
      ${sugForm.length ? `<div class="sug-caja"><h3 class="sug-titulo">Tu primera oferta, que se repite sola</h3>
        <p class="hint" style="margin:0">Elige una y ajusta el precio o los días: sale sola cada semana a su hora.</p>
        ${sugLista(sugForm)}</div>` : ''}
      ${ideas.length ? `<div class="ideas" id="ideas"><p class="etq">Ideas</p>
        <div class="ideas-fila">${ideas.map((t, i) => `<button type="button" class="btn sm" data-idea="${i}">${esc(textoIdea(t, 'es'))}</button>`).join('')}</div>
        <p class="hint">Toca una y cámbiala a tu gusto.</p></div>` : ''}
      <div class="bl-fila"><p class="etq">Fotos y vídeo</p>
        <div class="photos" id="photos"></div>
        <p class="hint">La primera (foto o vídeo) es la portada; muévelas con las flechas. Sin fotos, se usa la del local.</p></div>
      <label class="f"><span>Título</span><input name="title" value="${esc(o.title || '')}" required maxlength="90" placeholder="${kind === 'future_event' ? 'Concierto de jazz' : 'Café + tostada 2,50 €'}"></label>
      <div id="aiSugiere"></div>
      <fieldset class="f plano" id="cuando"><legend id="cuandoTit"></legend>
        <div class="dos">
          <label class="f"><span id="iniTxt"></span><input type="datetime-local" name="start" value="${toLocalInput(o.kind === 'future_event' ? o.event_at : o.redeem_start_at)}" required></label>
          <label class="f"><span id="finTxt"></span><input type="datetime-local" name="end" value="${toLocalInput(o.kind === 'future_event' ? o.event_end_at : o.redeem_end_at)}"></label>
        </div>
        <p class="hint" id="finAuto" hidden></p>
        <p class="hint">${TZ === KZ.CANARIAS ? 'Las fechas y horas son las de Canarias, donde está tu local.' : 'Las fechas y horas son las de la península (hora de Madrid), donde está tu local.'}</p>
      </fieldset>
      ${organizador ? dondeHtml : ''}
      <div id="sitioDescuento"><fieldset class="f plano solo-negocio" id="descuento"><legend>Descuento</legend>
        ${elige('discount_type', [['', I18N.t('Sin descuento')], ['percent', '%'], ['fixed', I18N.t('Precio fijo')], ['2x1', '2x1'], ['free', I18N.t('Gratis')], ['other', I18N.t('Otro')]], disc.type || '', I18N.t('Descuento'))}
        <div class="dos" id="descFila">
          <label class="f" id="valorRow"><span id="valorTxt">${esc(I18N.t('Descuento'))}</span><input name="discount_value" value="${esc(cifraDescuento(disc))}"></label>
          <label class="f" id="antesRow"><span>${esc(I18N.t('Precio anterior'))}</span><input name="prior_price" inputmode="decimal" value="${textoTicket(disc.compare_at_cents)}" placeholder="${esc(I18N.t('Precio anterior (€)'))}" aria-label="${esc(I18N.t('Precio anterior'))}"></label>
        </div>
        <p class="hint" id="antesAyuda">El más bajo de los últimos 30 días.</p>
        <div id="alcRow" class="bl-fila">
          <p class="etq">¿Incluye bebidas alcohólicas?</p>
          ${elige('alcohol', [['no', I18N.t('No lleva alcohol')], ['yes', I18N.t('Sí, lleva alcohol')]], disc.alcohol === true ? 'yes' : disc.alcohol === false ? 'no' : '', I18N.t('¿Incluye bebidas alcohólicas?'))}
          <p class="hint" id="alcAyuda">Comprueba que tu comunidad lo permite.</p>
        </div>
      </fieldset></div>
      <label class="f solo-negocio" id="precioRow"><span id="precioTxt">Precio <small>(opcional)</small></span><input name="price" inputmode="decimal" value="${textoTicket(o.price_cents)}" placeholder="12,00"></label>
      <fieldset class="f plano" id="entradaSet"><legend>Entrada</legend>
        ${elige('entrada', [['free', I18N.t('Gratis')], ...(entidadPub ? [] : [['price', I18N.t('Con precio')]]), ['link', I18N.t('Enlace de entradas')]], entradaDe(), I18N.t('Entrada'))}
        <div id="entradaCampos">
        <div class="bl-fila" id="entradasCaja">
          <label class="f" id="entradasRow"><span>Enlace de entradas <small>(opcional)</small></span><input name="external_url" value="${esc(o.external_url || '')}" placeholder="https://"></label>
          <p class="hint" id="entradasAyuda" hidden></p>
        </div>
        </div>
      </fieldset>
      <fieldset class="f plano" id="repiteSet"><legend>¿Se repite?</legend>
        ${elige('repite', [['no', I18N.t('No')], ['semana', I18N.t('Cada semana')], ['fechas', I18N.t('Otras fechas')]], 'no', I18N.t('¿Se repite?'))}
        <div id="repSemana" class="bl-fila" hidden>
          ${eligeVarios('rep_dias', [[1, 'lun'], [2, 'mar'], [3, 'mié'], [4, 'jue'], [5, 'vie'], [6, 'sáb'], [0, 'dom']].map(([d, n]) => [String(d), I18N.t(n)]), [], I18N.t('Días'))}
          <label class="f" style="margin-top:10px"><span>Hasta <small>(opcional)</small></span><input type="date" name="rep_hasta"></label>
          <p class="hint" id="repSemanaAyuda"></p>
        </div>
        <div id="repFechas" class="bl-fila" hidden>
          <p class="hint" id="repPendientes" hidden>${esc(I18N.t('Estas fechas no se pudieron crear la última vez. Guarda para crearlas.'))}</p>
          <p class="hint" id="repEnSerie" hidden></p>
          <ul class="rep-fechas" id="repLista"></ul>
          <div class="rep-anadir"><label class="f"><span>Otra fecha</span><input type="datetime-local" name="rep_nueva"></label>
            <button type="button" class="btn sm" id="repAnadir">+ Añadir fecha</button></div>
          <p class="hint">Se publican todas a la vez. Lo demás (fotos, precio…) es igual en todas; cada una se puede editar luego. La gente puede seguirlas y le avisamos de cada fecha.</p>
        </div>
      </fieldset>
      ${ayuda([
        ...(entidadPub ? [
          [I18N.t('Evento'), I18N.t('Con fecha y hora, gratis. Puede llevar un enlace para apuntarse.')],
        ] : [
          [I18N.t('Oferta'), I18N.t('De unas horas a varios días, o cada semana.')],
          [I18N.t('Evento'), I18N.t('Con fecha y hora. Puede tener precio y enlace para entradas.')],
          [I18N.t('Precio anterior'), I18N.t('Obligatorio al anunciar una rebaja: tiene que ser el precio más bajo que hayas tenido en los últimos 30 días.')],
          [I18N.t('¿Incluye bebidas alcohólicas?'), I18N.t('Hay que responder: varias comunidades prohíben el 2x1 en bebidas alcohólicas y la sanción es para el negocio. Si el 2x1 es de comida, refrescos o servicios, marca «No lleva alcohol».')],
        ]),
        [I18N.t('Programar publicación'), I18N.t('Un borrador no lo ve nadie hasta que lo publiques. «Programar» lo deja en borrador y lo publica solo a la hora que elijas (hasta 60 días).')],
      ])}

      ${filasArriba()}
      ${bloque('bPlazas', I18N.t('Códigos'), `
        <div id="sinCodigoRow" class="bl-fila">
          ${elige('no_code', [['si', I18N.t('Sin código: solo informa')], ['no', I18N.t('Con código')]], sinCodigo0 ? 'si' : 'no', I18N.t('Códigos'))}
          <p class="hint" id="sinCodigoAyuda"></p>
        </div>
        <div id="aforoRow">${Deslizador.html({
    name: 'max_redemptions', etiqueta: I18N.t('Aforo / unidades'), valor: o.max_redemptions ?? null,
    min: 1, max: 100000, crecientes: true, hasta: 1000,
    texto: (n) => (n === 1 ? bi('1 plaza', '1 place') : bi(`${n} plazas`, `${n} places`)),
    sin: { etiqueta: I18N.t('Sin tope de plazas'), pista: I18N.t('Se puede canjear o reservar sin un número máximo.'), valor: I18N.t('Sin tope'), defecto: 50 },
  })}</div>
        <div id="plazasRow" class="bl-fila">
          <p class="etq">Cómo se llenan las plazas</p>
          ${elige('holds_seats', [['si', I18N.t('El código guarda la plaza')], ['no', I18N.t('Por orden de llegada')]], o.holds_seats === false ? 'no' : 'si', I18N.t('Cómo se llenan las plazas'))}
          <p class="hint" id="plazasAyuda"></p>
        </div>
        <p class="hint" id="esperaNota">Si se llena, la gente puede apuntarse a la lista de espera.</p>
        <div id="reservaRow" class="bl-fila">
          <label class="opcion"><input type="checkbox" name="reservations_enabled" ${o.reservations_enabled ? 'checked' : ''}><span><b>Reserva de plaza (sin pago)</b><br><small class="muted">Reservan desde la app y enseñan el código en la puerta.</small></span></label>
          <p class="hint" id="sinReservaNota">${esc(I18N.t('Sin reserva: solo informa. La gente pulsa «Voy».'))}</p>
          <div id="seatsRow">${Deslizador.html({
    name: 'max_seats', etiqueta: I18N.t('Plazas por persona (con un mismo código)'), valor: Math.min(6, Math.max(1, Number(o.max_seats || 1))),
    min: 1, max: 6, texto: (n) => (n === 1 ? I18N.t('1 (solo quien reserva)') : bi(`${n} personas`, `${n} people`)),
  })}</div>
          <div id="nominativasRow" class="bl-fila">
            <p class="etq">Entradas</p>
            ${elige('named_tickets', [['no', I18N.t('Normales')], ['si', I18N.t('Nominativas')]], o.named_tickets === true ? 'si' : 'no', I18N.t('Entradas'))}
            <p class="hint" id="nominativasAyuda"></p>
          </div>
          ${aperturaOn ? `<div id="aperturaRow" class="bl-fila">
            ${aperturaAbierta
    ? `<p class="etq">Abrir reservas el…</p><p class="hint">${esc(`Las reservas abrieron el ${aperturaFmt(apertura.opens_at)}.`)}</p>`
    : `<label class="f"><span>Abrir reservas el… <small>(opcional)</small></span><input type="datetime-local" name="reservations_open_at" value="${id ? toLocalInput(apertura.opens_at) : ''}"></label>
            <p class="hint">Hasta esa hora nadie puede reservar: la ficha dice cuándo abren y quien quiera pulsa «Avísame». Al abrir le llega un aviso. Vacío, se reserva desde que se publica.</p>`}
            ${Number(apertura.alerts) > 0 ? `<p class="hint">${esc(Number(apertura.alerts) === 1 ? '1 persona ha pedido aviso' : `${Number(apertura.alerts)} personas han pedido aviso`)}</p>` : ''}
          </div>` : ''}
          ${preguntasOn ? '<div id="preguntasRow" class="bl-fila preguntas-reservar"></div>' : ''}
        </div>
        ${rrppHtml.codigo}
        <div id="ttlRow" class="bl-fila">
          <p class="etq">¿Cuánto dura el código?</p>
          ${elige('code_ttl_minutes', [[5, I18N.t('5 minutos')], [30, I18N.t('30 minutos')], [180, I18N.t('3 horas')], [1440, I18N.t('1 día')], ['', I18N.t('Hasta el final')]], o.code_ttl_minutes ?? '', I18N.t('¿Cuánto dura el código?'))}
          <p class="hint">Desde que la persona lo consigue; como mucho, hasta que acaba la oferta.</p>
        </div>
        <p class="hint" id="ttlReservaNota" hidden>La reserva vale hasta que acaba el evento.</p>
        <div id="porPersonaRow">${Deslizador.html({
    name: 'max_per_user', etiqueta: I18N.t('Canjes por persona'), valor: Math.min(20, Math.max(1, Number(o.max_per_user ?? 1))),
    min: 1, max: 20, texto: (n) => (n === 1 ? bi('1 canje por persona', '1 redemption per person') : bi(`Hasta ${n} canjes por persona`, `Up to ${n} redemptions per person`)),
  })}</div>
        ${ayuda([
          [I18N.t('Sin código: solo informa'), I18N.t('Para ofertas en las que basta con venir. No ves cuántos la usan: solo las vistas y los «Voy».')],
          [I18N.t('El código guarda la plaza'), I18N.t('Quien tiene código tiene sitio. Para talleres, cenas o mesas. Si alguien no va y no anula, su plaza se queda sin usar.')],
          [I18N.t('Por orden de llegada'), I18N.t('El código no guarda sitio: cuentan los que entran. Para conciertos o fiestas, donde siempre falla alguien. Cuando se llena, los que lleguen después ya no pasan.')],
          [I18N.t('Lista de espera'), I18N.t('Cuando se acaban las plazas, la gente puede apuntarse. Si se libera una, avisamos por orden y cada persona tiene un rato para cogerla (30 minutos en una oferta, 2 horas en un evento).')],
          [I18N.t('Reserva de plaza (sin pago)'), I18N.t('La gente reserva desde la app y enseña su código en la puerta. Si el evento se paga, se cobra allí como siempre. A un evento no se va solo: con un mismo código se reservan varias plazas.')],
          ...(preguntasOn ? [[I18N.t('Preguntas al reservar'), I18N.t('Quien reserva ve tus preguntas al reservar y puede cambiar sus respuestas mientras su reserva siga en pie. Las ves en Asistentes, con un resumen, y en el CSV. Se borran 7 días después del evento. Cuando ya hay respuestas, las preguntas que hay no se cambian: puedes añadir otras al final. Las preguntas de salud solo se responden con consentimiento y esas respuestas se borran al día siguiente del evento.')]] : []),
          [I18N.t('¿Cuánto dura el código?'), I18N.t('Desde que la persona lo consigue y, como mucho, hasta que acaba la oferta. Para una oferta de barra, pocos minutos; si no, «Hasta el final». En un evento con reserva no se elige: la reserva vale hasta que acaba el evento.')],
          [I18N.t('Canjes por persona'), I18N.t('Cada canje genera un código QR de un solo uso. Sube el número si quieres que la misma persona pueda repetir (por ejemplo, un café al día).')],
        ])}`)}

      ${bloque('bActua', I18N.t('Actúa'), `
        ${quienActuaHtml()}
        <label class="f bl-fila" id="escuchaRow"><span>${esc(MK.listenField)}</span><input name="listen_url" type="url" inputmode="url" maxlength="300" autocomplete="off" spellcheck="false" placeholder="https://open.spotify.com/…" value="${esc(o.listen_url || '')}">
          <small class="hint" id="escuchaAyuda">${esc(MK.listenHint)}</small></label>
        ${ayuda([[MK.listenTitle, MK.listenHint]])}`)}
      ${paraIrHtml}
      ${bloque('bAspecto', I18N.t('Aspecto del anuncio'), `
        <p class="hint" style="margin:0 0 10px">Así se verá en Descubre y en la ficha.
          <button type="button" class="linkbtn pv-estrecho" id="irPrevia">Ver la vista previa</button></p>
        <div class="estilo">
          <div class="estilo-opc">
            <p class="etq">Diseño</p>
            <div class="pills" id="plantillasEstilo" role="group" aria-label="${esc(I18N.t('Diseño'))}"></div>
            <p class="hint" id="plantillaAyuda" style="margin:8px 0 0"></p>
            <p class="etq" style="margin-top:14px">Color</p>
            <div class="colores" id="colores" role="group" aria-label="${esc(I18N.t('Color'))}"></div>
            <div class="marca" id="marcaPanel" hidden>
              <p class="hint" style="margin:0 0 6px"><b>Color de tu marca</b></p>
              <div class="marca-fila">
                <input type="color" id="marcaColor" aria-label="${esc(I18N.t('Color de tu marca'))}">
                <input id="marcaHex" maxlength="7" placeholder="#1E79D1" aria-label="${esc(I18N.t('Código del color'))}" spellcheck="false">
                ${BIZ.logo ? `<button class="btn sm" type="button" id="marcaLogo">${esc(I18N.t('Sacar del logo'))}</button>` : ''}
              </div>
              <div class="colores" id="marcaSugeridos" style="margin-top:8px"></div>
              <p class="hint" id="marcaNota" style="margin:6px 0 0"></p>
              <p class="hint" style="margin:6px 0 0">${esc(bi('Lo guardamos en tu negocio para las próximas publicaciones.', 'We’ll save it to your business for your next publications.'))}</p>
            </div>
          </div>
        </div>`)}

      ${bloque('bMas', I18N.t('Más opciones'), `
        <label class="opcion bl-fila" id="cierreRow"><input type="checkbox" name="before_closing" ${o.style?.badge === 'before_closing' ? 'checked' : ''}><span><b>Antes de cerrar</b><br><small class="muted">Lo que te sobra del día, con descuento y para recoger hasta el cierre. Sale con su sello y en el filtro «Antes de cerrar».</small></span></label>
        <div class="bl-fila">
          <p class="etq">Etiquetas</p>
          ${eligeVarios('card_requirements', KMp.CARDS.map((c) => [c, MK.card[c]]), o.card_requirements, MK.cardTitle)}
          <p class="hint">${esc(MK.cardHint)}</p>
        </div>
        <div id="ninosRow" class="bl-fila">
          <p class="etq">¿Para niños?</p>
          ${elige('for_kids', [['', comoTuLocal('ninos')], ['si', I18N.t('Apto para niños')], ['no', I18N.t('No apto para niños')]], kidsVal, I18N.t('¿Para niños?'))}
          <div id="edadRow" ${kidsVal === 'si' ? '' : 'hidden'}>
            <p class="etq" style="margin-top:12px">${esc(MK.kidAgesTitle)}</p>
            ${eligeVarios('kid_ages', KMp.KID_AGES.map(([id, r]) => [id, MK.kidAge(r)]), o.kid_ages, MK.kidAgesTitle)}
            <p class="hint">${esc(MK.kidAgesHint)}</p>
          </div>
        </div>
        <div class="bl-fila">
          <p class="etq">¿Bajo techo o al aire libre?</p>
          ${elige('setting', [['', comoTuLocal('techo')], ['indoor', I18N.t('Bajo techo')], ['outdoor', I18N.t('Al aire libre')], ['both', I18N.t('Las dos cosas')]], ['indoor', 'outdoor', 'both'].includes(o.setting) ? o.setting : '', I18N.t('¿Bajo techo o al aire libre?'))}
          <p class="hint">Solo si es distinto de tu local.</p>
        </div>
        <label class="opcion bl-fila"><input type="checkbox" name="solo_friendly" ${o.solo_friendly ? 'checked' : ''}><span><b>${esc(MK.solo)}</b><br><small class="muted">${esc(MK.soloHint)}</small></span></label>
        <label class="opcion bl-fila" id="solidarioRow"><input type="checkbox" name="charity" ${o.charity ? 'checked' : ''}><span><b>${esc(MK.charity)}</b><br><small class="muted">${esc(MK.charityHint)}</small></span></label>
        <div class="bl-fila"><p class="etq">Categoría</p><div data-cat-oferta></div></div>
        <div id="descEvento"></div>
        ${guiasHtml()}
        <label class="f bl-fila"><span>Condiciones <small>(letra pequeña)</small></span><textarea name="terms" rows="2" maxlength="300" placeholder="${esc(I18N.t('Ej. Solo en el local. No acumulable.'))}">${esc(o.terms || '')}</textarea></label>
        ${serieCopia ? `<label class="opcion bl-fila"><input type="checkbox" name="keep_series" checked><span>${esc(bi(`Forma parte de la serie «${serieCopia.name}»`, `Part of the “${serieCopia.name}” series`))}<br><small class="muted">${esc(bi('Quien la sigue recibirá un aviso cuando se publique.', 'Its followers will be notified when it goes live.'))}</small></span></label>` : ''}
        ${ayuda([
          [I18N.t('¿Para niños?'), I18N.t('Solo si este plan es distinto de tu local (p. ej. un taller infantil o un concierto en el patio).')],
          [MK.cardTitle, MK.cardHint],
          [MK.solo, MK.soloHint],
          [MK.charity, MK.charityHint],
        ])}`)}

      ${rrppHtml.resumen}
      <p class="pv-estrecho prev-ir"><button type="button" class="btn sm" id="irPrevia2">${ms('visibility')}Ver cómo la verá la gente</button></p>

      <div class="barra-pub" id="barraPub">
        <p class="programada" id="programadaTxt" hidden><span id="programadaCuando"></span> <button type="button" class="linkbtn" id="quitaProg">Quitar</button></p>
        <div class="falta-linea" role="status" aria-live="polite"><button type="button" class="falta-btn" id="faltaBtn" hidden></button></div>
        <div class="err" id="formErr" role="alert"></div>
        <div class="barra-botones">
          <button type="button" class="btn" id="btnBorrador"></button>
          <div class="pub-grupo">
            <button type="button" class="btn primary" id="btnPublicar"></button>
            <button type="button" class="btn primary pub-flecha" id="btnPubMas" aria-haspopup="menu" aria-expanded="false" aria-controls="menuPub" aria-label="${esc(I18N.t('Más formas de publicar'))}" title="${esc(I18N.t('Más formas de publicar'))}"><span aria-hidden="true">▾</span></button>
            <div class="menu-pub" id="menuPub" role="menu" hidden>
              <button type="button" role="menuitem" id="pubProgramar"></button>
              <button type="button" role="menuitem" id="pubPlantilla">Guardar como plantilla…</button>
            </div>
          </div>
        </div>
      </div>
    </form>
    <aside class="pub-prev" aria-labelledby="prevTitulo">
      <h2 id="prevTitulo" tabindex="-1">Vista previa</h2>
      <p class="hint">Así la verá la gente. Cambia al momento con lo que escribas.</p>
      <div class="pills prev-sw" role="group" aria-label="${esc(I18N.t('Dónde se ve'))}">
        <button type="button" class="on" aria-pressed="true" data-prev="grande">Descubre</button>
        <button type="button" aria-pressed="false" data-prev="fila">En la agenda</button>
      </div>
      <div class="tjv prev-tarjeta" id="vistaPrevia" translate="no" inert></div>
      <div id="prevEntradas" translate="no"></div>
      <p class="hint" id="prevNota"></p>
    </aside>
    </div>`;

  const campo = (n) => $(`[name=${n}]`, v);
  /** El valor de un campo o de un grupo de píldoras (radio). */
  const val = (n) => {
    const marcado = $(`[name=${n}]:checked`, v);
    if (marcado) return marcado.value;
    const el = campo(n);
    return el && el.type !== 'radio' ? el.value : '';
  };
  const pon = (n, x) => {
    const els = $$(`[name=${n}]`, v);
    if (!els.length) return;
    if (els[0].type === 'radio') els.forEach((r) => { r.checked = r.value === String(x ?? ''); });
    else if (els[0].classList.contains('dz-num')) Deslizador.pon(els[0], x);
    else els[0].value = x ?? '';
  };

  // ── Categoría (el selector de toda la web; vacía = la del negocio) ──────
  const pintaCatOferta = (elegidas) => KlendarCategorias.campo($('[data-cat-oferta]', v), {
    cats: CATS, multiple: false, lang: I18N.lang, nombre: 'category_id', titulo: I18N.t('Categoría'),
    vacio: I18N.t('La de tu negocio'), elegidas,
    alCambiar: () => { resumenes(); },
  });
  pintaCatOferta(o.category_id ? [o.category_id] : []);
  // Preguntas al reservar: el bloque (assets/cuenta/reservar_preguntas.js).
  const editorP = preguntasOn && $('#preguntasRow', v)
    ? editorPreguntas($('#preguntasRow', v), {
      inicial: preguntasInfo.questions || [], bloqueadas: preguntasFijas,
      n: Number(preguntasInfo.answers) || 0, salud: saludTerminos, tr: (x) => I18N.t(x),
      dpa: dpaR, saludAntes: id ? (preguntasInfo.questions || []).filter((q) => q.health).map((q) => q.id) : [],
      revisa: preguntasInfo.health_review === true,
    })
    : null;

  // ── El tipo: en el título, y aquí se corrige ────────────────────────────
  const pintaTipo = () => {
    $('#pubTitulo', v).textContent = titulo();
    $('#tipoPregunta', v).textContent = isFlash() ? I18N.t('¿Era un evento?') : I18N.t('¿Era una oferta?');
    $('#cambiaTipo', v).textContent = isFlash() ? I18N.t('Cambiar a evento') : I18N.t('Cambiar a oferta');
  };
  $('#cambiaTipo', v).onclick = () => {
    kind = isFlash() ? 'future_event' : 'flash_offer';
    campo('kind').value = kind;
    if (kind === 'future_event') {
      pon('end', '');
    } else if (!campo('end').value && campo('start').value) {
      const ini = fromLocalInput(campo('start').value);
      if (ini) pon('end', toLocalInput(new Date(new Date(ini).getTime() + 3 * 36e5).toISOString()));
    }
    pintaTipo(); syncKind(); pintaPrevia(); resumenes(); pintaFinAuto();
  };

  // Lo que solo tiene sentido en un tipo u otro se enseña y se esconde.
  const syncKind = () => {
    const flash = isFlash();
    const conReserva = !flash && campo('reservations_enabled').checked;
    const deRrpp = (val('audience') || 'all') === 'promoters';
    // «Sin código: solo informa» (§4zzz-sincodigo): arriba de «Códigos»; si
    // no se puede (otra audiencia, primera visita, la del partido), apagada
    // y con el porqué.
    const puede = puedeSinCodigo();
    const sinCod = sinCodigo();
    $('#sinCodigoRow', v).hidden = !flash || deRrpp || esEntidad();
    const siSin = $('[name=no_code][value=si]', v);
    siSin.disabled = !puede;
    siSin.closest('label').classList.toggle('apagada', !puede);
    $('#sinCodigoAyuda', v).textContent = puede
      ? I18N.t('Para ofertas en las que basta con venir. No ves cuántos la usan: solo las vistas y los «Voy».')
      : I18N.t('Solo en ofertas para todo el mundo. Las exclusivas, las de primera visita, las de RRPP y la del partido llevan código.');
    $('#aforoRow', v).hidden = sinCod;
    const conCodigo = (flash && !sinCod) || conReserva;
    const conAforo = !sinCod && !!String(campo('max_redemptions').value || '').trim();
    // La oferta: descuento y precio arriba. El evento: «Entrada» (y su
    // descuento, si lo hay, en «Más opciones»).
    const ent = entradaDe();
    pon('entrada', ent);
    $(flash ? '#sitioDescuento' : '#descEvento', v).append($('#descuento', v));
    if (flash) $('#sitioDescuento', v).after($('#precioRow', v));
    else $('#entradaCampos', v).append($('#precioRow', v));
    $('#entradaSet', v).hidden = flash;
    $('#entradasCaja', v).hidden = flash || ent !== 'link';
    $('#precioRow', v).hidden = !flash && ent === 'free';
    $('#precioTxt', v).innerHTML = !flash && ent === 'price' ? esc(I18N.t('Precio de la entrada'))
      : `${esc(I18N.t('Precio'))} <small>${esc(I18N.t('(opcional)'))}</small>`;
    $('#bPlazas .b-tit', v).textContent = flash ? I18N.t('Códigos') : I18N.t('Reservas');
    $('#bActua', v).hidden = flash;
    $('#solidarioRow', v).hidden = flash;
    if (flash) $('#entradasAyuda', v).hidden = true; else pintaEntradas();
    $('#reservaRow', v).hidden = flash;
    $('#sinReservaNota', v).hidden = conReserva;
    $('#seatsRow', v).hidden = !conReserva;
    if ($('#aperturaRow', v)) $('#aperturaRow', v).hidden = !conReserva;
    if ($('#preguntasRow', v)) $('#preguntasRow', v).hidden = !conReserva;
    // Nominativas: solo en un evento con reserva y no de RRPP (la base lo
    // deja en «Normales» en lo demás).
    $('#nominativasRow', v).hidden = !conReserva || deRrpp;
    $('#nominativasAyuda', v).textContent = val('named_tickets') === 'si'
      ? I18N.t('Solo para quien reserva. Su QR cambia cada 30 segundos (una captura no sirve) y en la puerta ves su nombre, su foto si la tiene y cuántas veces ha venido.')
      : I18N.t('Se pueden pasar a otra persona.');
    $('#ttlRow', v).hidden = !conCodigo || deRrpp || conReserva;
    $('#ttlReservaNota', v).hidden = !conCodigo || deRrpp || !conReserva;
    $('#porPersonaRow', v).hidden = !flash || sinCod;
    // «Antes de cerrar»: solo en una oferta para todo el mundo (y de un
    // local: «hasta el cierre» no va con un organizador sin local fijo).
    $('#cierreRow', v).hidden = !flash || deRrpp || organizador;
    $('#plazasRow', v).hidden = !conAforo || !conCodigo;
    $('#esperaNota', v).hidden = !conAforo || !conCodigo;
    $('#cuandoTit', v).textContent = flash ? I18N.t('Cuándo se puede canjear') : I18N.t('Cuándo');
    $('#iniTxt', v).textContent = flash ? I18N.t('Empieza') : I18N.t('Fecha y hora');
    $('#finTxt', v).textContent = flash ? I18N.t('Termina') : I18N.t('Termina (opcional)');
    $('#plazasAyuda', v).textContent = val('holds_seats') === 'no'
      ? I18N.t('Entran los primeros en llegar.') : I18N.t('Quien tiene código tiene sitio.');
  };
  campo('reservations_enabled').addEventListener('change', () => {
    // Una reserva de evento vale hasta que acaba el evento: no se elige
    // cuánto dura el código (P05, A-17; la base no lo mira). Lo mismo que la app.
    if (campo('reservations_enabled').checked) pon('code_ttl_minutes', '');
    syncKind();
  });
  $$('[name=entrada]', v).forEach((r) => r.addEventListener('change', () => { entradaElegida = val('entrada'); syncKind(); pintaPrevia(); resumenes(); }));

  // ── «¿Se repite?» (§4zzz-pubfacil de la app, parte 2) ───────────────────
  // No · Cada semana (la regla de siempre, con «Hasta» opcional) · Otras
  // fechas (una serie con todas, publicadas a la vez). En los dos casos la
  // gente puede seguirlo. Al editar, lo que ya tenía (su regla o su serie).
  let otrasFechas = [];
  let reglaActual0 = null;
  let serieActual0 = null;
  const DIAS_LARGOS = I18N.lang === 'en' ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
    : ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'].map((d) => I18N.t(d));
  const diaDe = (local) => (local ? new Date(`${local.slice(0, 10)}T12:00:00`).getDay() : null);
  const diasMarcados = () => $$('[name=rep_dias]:checked', v).map((c) => Number(c.value)).sort();
  // Lo que dura cada vez (A78: hasta 7 días; antes, 24 h como mucho).
  const minRepite = () => {
    const ini = campo('start').value; const finL = campo('end').value;
    return finL && ini ? Math.min(REPITE_MAX_MIN, Math.max(15, Math.round((new Date(fromLocalInput(finL)) - new Date(fromLocalInput(ini))) / 6e4))) : 120;
  };
  const fmtLocal = (local) => KZ.fmt(fromLocalInput(local), TZ, LOC(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const syncRepite = () => {
    const rep = val('repite') || 'no';
    $('#repSemana', v).hidden = rep !== 'semana';
    $('#repFechas', v).hidden = rep !== 'fechas';
    const ini = campo('start').value;
    if (rep === 'semana' && !diasMarcados().length && ini) {
      const d = diaDe(ini);
      $$('[name=rep_dias]', v).forEach((c) => { c.checked = Number(c.value) === d; });
    }
    const dias = diasMarcados();
    const hora = ini ? ini.slice(11, 16) : '';
    const nombres = [1, 2, 3, 4, 5, 6, 0].filter((d) => dias.includes(d)).map((d) => DIAS_LARGOS[d]);
    const lista = nombres.length < 2 ? nombres.join('') : `${nombres.slice(0, -1).join(', ')} ${bi('y', 'and')} ${nombres.slice(-1)}`;
    $('#repSemanaAyuda', v).textContent = !dias.length ? I18N.t('Elige al menos un día.')
      : isFlash() ? I18N.t('La primera sale con esta. Después, sola cada {dias} a las {hora}. La gente puede seguirla y le avisamos de cada una.').replace('{dias}', lista).replace('{hora}', hora)
        : I18N.t('Cada {dias} a las {hora}. Cada fecha sale sola una semana antes. La gente puede seguirlo y le avisamos de cada fecha.').replace('{dias}', lista).replace('{hora}', hora);
    // Más de un día (A78): de cuándo a cuándo va cada vez.
    const minR = minRepite();
    if (dias.length && ini && minR > 1440) {
      const f = (d) => KZ.fmt(d, TZ, LOC(), { weekday: 'long', hour: '2-digit', minute: '2-digit' });
      const desde = fromLocalInput(ini);
      $('#repSemanaAyuda', v).textContent += ` ${I18N.t('Cada vez, de {from} a {to}.').replace('{from}', f(desde)).replace('{to}', f(new Date(new Date(desde).getTime() + minR * 6e4).toISOString()))}`;
    }
    $('#repEnSerie', v).hidden = !serieActual0;
    if (serieActual0) $('#repEnSerie', v).textContent = I18N.t('Ya va con otras fechas («{nombre}»). Las que añadas se suman a ellas.').replace('{nombre}', serieActual0.name);
    const filas = [
      ...(serieActual0 || !ini ? [] : [`<li><span>${esc(fmtLocal(ini))}</span><small class="muted">${esc(I18N.t('esta'))}</small></li>`]),
      ...otrasFechas.map((f, i) => `<li><span>${esc(fmtLocal(f))}</span><button type="button" class="linkbtn" data-quita-fecha="${i}">${esc(I18N.t('Quitar'))}</button></li>`),
    ];
    $('#repLista', v).innerHTML = filas.join('');
    $$('[data-quita-fecha]', v).forEach((b) => { b.onclick = () => { otrasFechas.splice(+b.dataset.quitaFecha, 1); syncRepite(); pintaFalta(); }; });
  };
  $('#repAnadir', v).onclick = () => {
    const f = campo('rep_nueva').value;
    if (!f) { campo('rep_nueva').focus(); return; }
    // Una fecha que ya ha pasado no se publica (A79).
    if (new Date(fromLocalInput(f)) < new Date()) { toast(I18N.t('Esa fecha ya ha pasado.'), true); campo('rep_nueva').focus(); return; }
    if (f !== campo('start').value && !otrasFechas.includes(f)) otrasFechas.push(f);
    otrasFechas.sort();
    pon('rep_nueva', '');
    syncRepite();
    pintaFalta();
  };
  $$('[name=repite], [name=rep_dias]', v).forEach((x) => x.addEventListener('change', syncRepite));
  campo('start').addEventListener('change', syncRepite);
  // Ese día está cerrado: no se verá (revisión 3-12, A73 y A74). Una oferta sin
  // hora, hoy; un evento sin fecha, nada.
  const cierresForm = cierresDe();
  const pintaCerrado = async () => {
    const cierres = await cierresForm;
    const caja = $('#lineaCerrado', v);
    if (!caja) return;
    const ini = campo('start').value;
    const dia = ini ? KZ.dia(fromLocalInput(ini), TZ) : (kind === 'flash_offer' ? KZ.hoy(TZ) : null);
    caja.innerHTML = dia ? lineaCerrado(cerradoEl(dia, cierres)) : '';
  };
  campo('start').addEventListener('change', pintaCerrado);
  campo('start').addEventListener('input', pintaCerrado);
  $('#cambiaTipo', v)?.addEventListener('click', () => setTimeout(pintaCerrado, 0));
  pintaCerrado();
  // A70 (revisión del 3-12; como la app): al mover el inicio, el fin se mueve
  // con él (la misma duración); un fin antes del inicio el mismo día (un
  // 22:00–02:00) pasa al día siguiente, y se dice.
  let iniPrevio = campo('start').value;
  campo('start').addEventListener('change', () => {
    const antes = fromLocalInput(iniPrevio);
    const ahora = fromLocalInput(campo('start').value);
    const fin = fromLocalInput(campo('end').value);
    if (antes && ahora && fin && new Date(fin) > new Date(antes)) {
      pon('end', toLocalInput(new Date(new Date(ahora).getTime() + (new Date(fin) - new Date(antes))).toISOString()));
      campo('end').dispatchEvent(new Event('input', { bubbles: true }));
    }
    iniPrevio = campo('start').value;
  });
  campo('end').addEventListener('change', () => {
    const ini = fromLocalInput(campo('start').value);
    const finL = campo('end').value;
    const fin = fromLocalInput(finL);
    if (!ini || !fin || new Date(fin) > new Date(ini)) return;
    const d = new Date(`${finL.slice(0, 10)}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    const sig = `${d.toISOString().slice(0, 10)}${finL.slice(10)}`;
    const sigIso = fromLocalInput(sig);
    if (!sigIso || new Date(sigIso) <= new Date(ini)) return;
    pon('end', sig);
    campo('end').dispatchEvent(new Event('input', { bubbles: true }));
    const cuando = new Date(sigIso).toLocaleString(LOC(), { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: TZ });
    toast(I18N.t('El fin pasa al día siguiente: {when}.').replace('{when}', cuando));
  });
  syncRepite();
  // Fechas que no se pudieron crear la última vez (A79): puestas.
  const pendientes0 = id ? fechasPendientes(id) : [];
  if (pendientes0.length) {
    otrasFechas = pendientes0;
    pon('repite', 'fechas');
    $('#repPendientes', v).hidden = false;
    syncRepite();
  }
  if (id) {
    Promise.all([
      rpc('my_business_series', { p_business: BIZ.id }).catch(() => []),
      rpc('my_offer_rules', { p_business: BIZ.id }).catch(() => []),
      // C94: la que ha salido de «Cada semana» lo dice su `rule_id`.
      sb.from('offers').select('rule_id').eq('id', id).maybeSingle().then((r) => r.data || null, () => null),
    ]).then(([series, reglasN, filaRegla]) => {
      const serie = (series || []).find((x) => x.status === 'active' && (x.offer_ids || []).includes(id));
      // R1 · A-157 · C94: una fecha de «Cada semana» o de una serie con otras
      // fechas: lo que se cambia aquí es solo esta.
      if (v.isConnected && (filaRegla?.rule_id || (serie && (serie.offer_ids || []).length > 1))) {
        const nota = $('#soloEsta', v);
        nota.textContent = I18N.t('Solo cambias esta fecha. Las otras fechas ya publicadas no cambian.');
        nota.hidden = false;
      }
      if (!serie || !v.isConnected) return;
      const regla = (reglasN || []).find((x) => x.series_id === serie.id) || null;
      if (regla) {
        reglaActual0 = regla;
        pon('repite', 'semana');
        $$('[name=rep_dias]', v).forEach((c) => { c.checked = (regla.weekdays || []).includes(Number(c.value)); });
        pon('rep_hasta', regla.ends_on || '');
      } else {
        serieActual0 = serie;
        pon('repite', 'fechas');
      }
      if (pendientes0.length) pon('repite', 'fechas');
      syncRepite();
    });
  }
  // Lo que decía la foto (se repite cada semana), en «¿Se repite?».
  const repiteDeFoto = () => {
    const rf = window.KFotoRellena?.regla();
    if (!rf || val('repite') !== 'no') return;
    pon('repite', 'semana');
    $$('[name=rep_dias]', v).forEach((c) => { c.checked = (rf.weekdays || []).includes(Number(c.value)); });
    syncRepite();
  };
  /** Después de guardar: la regla o las otras fechas (la publicación ya está
   * hecha; si falla, se dice). */
  const guardaRepite = async (offerId, data, publicaYa, rrppIds = null) => {
    const rep = val('repite') || 'no';
    const ini = campo('start').value;
    try {
      if (rep === 'semana') {
        const dias = diasMarcados();
        if (!dias.length) return;
        const min = minRepite();
        const guarda = (m) => rpc('save_offer_rule', {
          p_business: BIZ.id, p_offer: offerId, p_weekdays: dias, p_start_time: ini.slice(11, 16), p_duration_min: m,
          ...(publicaYa ? {} : { p_wait_draft: true }),
          ...(reglaActual0 ? { p_id: reglaActual0.id } : {}),
          ...(campo('rep_hasta').value ? { p_until: campo('rep_hasta').value } : {}),
        });
        try {
          await guarda(min);
        } catch (e) {
          // Sin la migración 20261298300000 la base no deja más de 24 h: se
          // guarda de 24 h y se dice (A78).
          if (min <= 1440 || !/duration_min_check|23514/.test(String(e.clave || e.message))) throw e;
          await guarda(1440);
          toast(publicaYa ? I18N.t('Publicada. La repetición se ha guardado de 24 horas cada vez: más largas aún no se pueden.')
            : I18N.t('Guardada. La repetición se ha guardado de 24 horas cada vez: más largas aún no se pueden.'), true);
        }
      } else if (rep === 'no' && reglaActual0) {
        await rpc('delete_offer_rule', { p_id: reglaActual0.id });
      } else if (rep === 'fechas' && otrasFechas.length) {
        const sid = serieActual0?.id
          || (await rpcSerie('set_offer_series', { p_offer: offerId, p_series: null, p_name: String(data.title || '').trim() }))?.series_id;
        const ms = (a, b) => new Date(fromLocalInput(b)) - new Date(fromLocalInput(a));
        const largo = campo('end').value && ini ? ms(ini, campo('end').value) : null;
        // Las que faltan, en el navegador antes de empezar: si algo falla a
        // medias, al abrirla salen puestas (A79).
        fechasPendientes(offerId, otrasFechas);
        for (const f of [...otrasFechas]) {
          const desde = fromLocalInput(f);
          const hasta = largo != null ? new Date(new Date(desde).getTime() + largo).toISOString() : null;
          const copia = { ...data, series_id: sid };
          if (data.kind === 'future_event') Object.assign(copia, { event_at: desde, event_end_at: hasta });
          else Object.assign(copia, { redeem_start_at: desde, redeem_end_at: hasta || new Date(new Date(desde).getTime() + 3 * 36e5).toISOString() });
          const { data: fila, error } = await sb.from('offers').insert(copia).select('id').single();
          if (error) throw error;
          if (images.length) await sb.from('offer_images').insert(images.map((url, i) => ({ offer_id: fila.id, url, position: i })));
          await artistas.guarda(fila.id, data.kind === 'future_event', false);
          otrasFechas = otrasFechas.filter((x) => x !== f);
          fechasPendientes(offerId, otrasFechas);
          // «Solo algunos» RRPP: cada fecha con los suyos, como la app
          // (setOfferPromoters en cada copia; revisión general 3, P-5). La
          // fecha ya está guardada: si esto falla, no se vuelve a crear.
          if (copia.promoter_scope === 'some' && rrppIds) await rrppGuardaElegidos(fila.id, rrppIds);
        }
      }
    } catch {
      // R1 · A-157 · C91: en un borrador o una programada no se ha publicado
      // nada: «Guardada, pero…». Al publicar ya, como siempre.
      toast(rep === 'fechas' && otrasFechas.length
        ? (publicaYa ? I18N.t('Publicada, pero faltan estas fechas: {dates}. Ábrela: siguen puestas en «¿Se repite?» para guardarlas otra vez.')
          : I18N.t('Guardada, pero faltan estas fechas: {dates}. Ábrela: siguen puestas en «¿Se repite?» para guardarlas otra vez.')).replace('{dates}', otrasFechas.map(fmtLocal).join(', '))
        : rep === 'fechas'
        ? (publicaYa ? I18N.t('Publicada, pero no se han podido crear todas las otras fechas. Ábrela y añádelas otra vez en «¿Se repite?».')
          : I18N.t('Guardada, pero no se han podido crear todas las otras fechas. Ábrela y añádelas otra vez en «¿Se repite?».'))
        : publicaYa ? I18N.t('Publicada, pero la repetición no se ha podido crear. Ábrela y elígela otra vez en «¿Se repite?».')
          : I18N.t('Guardada, pero la repetición no se ha podido crear. Ábrela y elígela otra vez en «¿Se repite?».'), true);
    }
  };
  campo('max_redemptions').addEventListener('input', syncKind);
  campo('max_redemptions').addEventListener('change', syncKind);
  $$('[name=holds_seats], [name=audience], [name=named_tickets]', v).forEach((r) => r.addEventListener('change', syncKind));

  // Un evento sin hora de fin termina al cierre del local (o 6 horas después
  // si ese día no tiene horario): se dice, con la misma cuenta que la base.
  let finAutoClave = null;
  const pintaFinAuto = async () => {
    const caja = $('#finAuto', v);
    const ini = fromLocalInput(campo('start').value);
    const clave = !isFlash() && !campo('end').value && ini ? `${ini}|${lugar.activo()}` : null;
    if (clave === finAutoClave) return;
    finAutoClave = clave;
    if (!clave) { caja.hidden = true; return; }
    let r = null;
    try { r = await rpc('event_default_end', { p_business: BIZ.id, p_at: ini, p_elsewhere: lugar.activo() }); } catch { r = null; }
    if (clave !== finAutoClave) return;
    if (!r?.ends_at) { caja.hidden = true; return; }
    const h = KZ.fmt(r.ends_at, TZ, LOC(), { hour: 'numeric', minute: '2-digit' });
    caja.textContent = r.at_close
      ? bi(`Termina: al cierre del local (${h})`, `Ends: when your place closes (${h})`)
      : bi(`Termina: 6 horas después de empezar (${h})`, `Ends: 6 hours after it starts (${h})`);
    caja.hidden = false;
  };
  for (const n of ['start', 'end', 'venue_on']) campo(n).addEventListener('change', () => pintaFinAuto());

  // La edad mínima (con «Para ir»): +21, +25 u «Otra» de 18 a 99 (Edad 18,
  // 9-12: todas las cuentas son de mayores, así que 18 es lo mismo que
  // ninguna). La mira el local en la puerta. Sin +18 (`adults_only` siempre
  // false). Una entidad no tiene edad.
  const edadOtra = () => Math.min(99, Math.max(18, Math.round(Number(campo('min_age_otra')?.value) || 30)));
  const edadSel = () => {
    const e = entidadPub || !paraIrOk ? null : val('min_age') === 'otra' ? edadOtra() : Number(val('min_age')) || null;
    return e && e > 18 ? e : null;
  };
  // Con edad mínima no es para niños: la pregunta no se hace.
  const syncNinos = () => {
    $('#ninosRow', v).hidden = edadSel() != null;
    $('#edadRow', v).hidden = val('for_kids') !== 'si';
  };
  $$('[name=min_age], [name=for_kids]', v).forEach((r) => r.addEventListener('change', syncNinos));
  // «Para ir»: el interruptor «Como el local» (con lo del local y en el
  // local), la temática y la ayuda de la edad.
  const conInterruptor = () => paraIrOk && localTiene && !lugar.activo();
  const syncParaIr = () => {
    if (!paraIrOk) return;
    const inter = conInterruptor();
    $('#piComoRow', v).hidden = !inter;
    $('#piPropio', v).hidden = inter && campo('pi_como_local').checked;
    $('#piComoTxt', v).textContent = !localTiene ? '' : MK.atVenue([
      KMp.paraIrResumen({ dress: localPara.dress, music: localPara.music }, I18N.lang),
      ...(KMp.prohibidos(localPara.banned).length ? [MK.bannedLine(KMp.prohibidos(localPara.banned).map((k) => (I18N.lang === 'de' ? MK.bannedOpt[k] : MK.bannedOpt[k].charAt(0).toLowerCase() + MK.bannedOpt[k].slice(1))).join(', '))] : []),
    ].filter(Boolean).join(' · '));
    $('#piTemaRow', v).hidden = val('pi_dress') !== 'themed';
    const e = edadSel();
    const ay = $('#piEdadAyuda', v);
    ay.textContent = e ? I18N.t('Los {age} años los mira tu equipo en la puerta (el escáner se lo recuerda).').replace('{age}', e) : '';
    $('#edadOtraRow', v).hidden = val('min_age') !== 'otra';
    ay.hidden = !e;
  };
  if (paraIrOk) {
    // Vestimenta: tocar la elegida la quita (como la app).
    $$('[name=pi_dress]', v).forEach((r) => {
      (r.closest('label') || r).addEventListener('pointerdown', () => { r.dataset.estaba = r.checked ? '1' : ''; });
      r.addEventListener('click', () => {
        if (r.dataset.estaba === '1') { r.checked = false; r.dataset.estaba = ''; r.dispatchEvent(new Event('change', { bubbles: true })); }
      });
    });
    $('#form', v).addEventListener('change', syncParaIr);
  }
  /** Lo de «Para ir» que se guarda (con su interruptor: «Como el local», todo
   * a null; sin él, lo vacío a null). Sin la migración, nada. */
  const paraIrDe = () => {
    if (!paraIrOk) return {};
    const e = edadSel();
    const comoLocal = conInterruptor() && campo('pi_como_local').checked;
    const lista = (n) => $$(`[name=${n}]:checked`, v).map((c) => c.value).sort();
    const nul = (l) => (conInterruptor() || l.length ? l : null);
    const dress = comoLocal ? null : val('pi_dress') || null;
    return {
      dress_code: dress,
      dress_theme: dress === 'themed' ? String(campo('dress_theme').value || '').trim() || null : null,
      dress_banned: comoLocal ? null : nul(lista('dress_banned')),
      music_styles: comoLocal ? null : nul(lista('music_styles')),
      min_age: e || null,
      entry_notes: String(campo('entry_notes').value || '').trim() || null,
    };
  };
  // «Escúchalo antes»: qué dirá el botón, o por qué no vale.
  const pintaEscucha = () => {
    const raw = String(campo('listen_url').value || '').trim();
    const s = raw ? KMp.servicio(KMp.normaliza(raw)) : null;
    const ayuda = $('#escuchaAyuda', v);
    ayuda.textContent = !raw ? MK.listenHint : s ? MK.listenWillSay(MK.listenOn(s.nombre)) : MK.listenInvalid;
    ayuda.classList.toggle('err-txt', !!raw && !s);
  };
  campo('listen_url').addEventListener('input', pintaEscucha);
  pintaEscucha();

  // El descuento: el valor (si lo lleva), el precio anterior (rebajas) y la
  // pregunta del alcohol (2x1).
  const syncDiscount = () => {
    const t = val('discount_type');
    const conValor = ['percent', 'fixed', 'free', 'other'].includes(t);
    const rebaja = ['percent', 'fixed'].includes(t);
    $('#descFila', v).hidden = !conValor;
    $('#antesRow', v).hidden = !rebaja;
    $('#antesAyuda', v).hidden = !rebaja;
    $('#alcRow', v).hidden = t !== '2x1';
    $('#alcAyuda', v).hidden = val('alcohol') !== 'yes';
    const ph = {
      percent: I18N.t('Porcentaje, ej. 20'), fixed: I18N.t('Precio en euros, ej. 6'),
      free: I18N.t('¿Qué es gratis? ej. tapa, entrada'), other: I18N.t('Escríbelo tú: «2ª unidad −50 %», «Menú 9,90»…'),
    }[t] || '';
    campo('discount_value').placeholder = ph;
    // Con su nombre a la vista (como la app): rellenos, «2,50» y «4,00» uno
    // al lado del otro no decían cuál era el precio de la oferta y cuál el de
    // antes (revisión 10-11).
    $('#valorTxt', v).textContent = {
      fixed: I18N.t('Precio fijo'), free: I18N.t('Gratis'), other: I18N.t('Otro'),
    }[t] || I18N.t('Descuento');
    campo('discount_value').setAttribute('inputmode', ['percent', 'fixed'].includes(t) ? 'decimal' : 'text');
    campo('discount_value').maxLength = t === 'other' ? 24 : 40;
  };
  $$('[name=discount_type], [name=alcohol]', v).forEach((r) => r.addEventListener('change', syncDiscount));
  // La ayuda de «Quién la ve» solo hace falta si no es para todo el mundo.
  // Los bloques, plegados siempre (Iván, 30-11): una exclusiva recién pedida
  // desde «Fidelizar» tiene «Quién la ve» arriba (`quienArriba`).
  $$('[name=audience]', v).forEach((r) => {
    r.addEventListener('change', () => {
      $('#audAyuda', v).hidden = ['all', 'promoters'].includes(val('audience') || 'all');
      // «Primera visita» no vale en una de RRPP (no se guarda): fuera, como la app.
      $('#primeraRow', v).hidden = val('audience') === 'promoters';
      vuelveConCodigo();
      syncKind();
    });
  });
  campo('first_visit')?.addEventListener('change', () => { vuelveConCodigo(); syncKind(); });
  $$('[name=no_code]', v).forEach((r) => r.addEventListener('change', () => { syncKind(); resumenes(); pintaPrevia(); }));
  rrppFormularioEngancha(v);
  // «Quién actúa» (panel/artistas.js): chips, buscador y «Añadir … como nuevo».
  const artistas = quienActuaEngancha(v, artistasIni, () => resumenes());
  // «Añadir a «<Guía>»» (guías de temporada, panel/guias.js), como la app.
  const guias = guiasEngancha(v, id, () => ({ kind, audiencia: val('audience') || 'all' }));

  // Fotos
  let images = [...(o.images || [])];
  // La vista previa del diseño se define más abajo; las fotos la repintan.
  let pintaEstilo = () => {};
  const isVideo = (u) => /\.(mp4|mov|webm)(\?|$)/i.test(u);
  const renderPhotos = () => {
    // El orden manda: la primera es la portada. Se mueve con las flechas.
    $('#photos').innerHTML = images.map((u, i) => `
      <div class="ph-item">
        ${isVideo(u) ? `<div class="ph-video"><video src="${esc(u)}#t=0.1" muted playsinline preload="metadata"></video><span>▶</span></div>` : `<img src="${esc(KFotos.mini(u))}" data-original="${esc(u)}" alt="">`}
        ${i === 0 ? '<span class="ph-cover">Portada</span>' : ''}
        <button class="rm" type="button" data-i="${i}" title="Quitar">×</button>
        <div class="ph-move">
          <button type="button" data-mv="${i}:-1" ${i === 0 ? 'disabled' : ''} title="Mover antes">←</button>
          <button type="button" data-mv="${i}:1" ${i === images.length - 1 ? 'disabled' : ''} title="Mover después">→</button>
        </div>
      </div>`).join('')
      // Con el tope lleno no se ofrece añadir (como la app).
      + (images.length < TOPE.publicacion
        ? `<label class="add">+ Añadir foto o vídeo<input type="file" accept="image/*,video/mp4,video/quicktime" multiple></label>`
        : `<p class="hint">${esc(topeLleno(TOPE.publicacion))}</p>`);
    I18N.translate($('#photos'));
    $$('#photos .rm').forEach((b) => { b.onclick = () => { images.splice(+b.dataset.i, 1); renderPhotos(); }; });
    pintaEstilo();
    $$('#photos [data-mv]').forEach((b) => {
      b.onclick = () => {
        const [i, d] = b.dataset.mv.split(':').map(Number);
        const j = i + d;
        if (j < 0 || j >= images.length) return;
        [images[i], images[j]] = [images[j], images[i]];
        renderPhotos();
      };
    });
    const subir = $('#photos input[type=file]');
    if (subir) subir.onchange = async (e) => {
      // Mientras sube, la barra de abajo no guarda (como la app).
      subiendo = true;
      $$('#barraPub button', v).forEach((b) => { b.disabled = true; });
      try {
      for (const elegido of caben(e.target.files, images.length, TOPE.publicacion)) {
        const video = /^video\//.test(elegido.type);
        // Las fotos, reducidas como en la app; los vídeos, tal cual.
        const file = video ? elegido : await KFotos.reduce(elegido, KFotos.TAM.foto);
        // Vídeos: 25 MB desde la web, que no los comprime (la app sí: H.264 a
        // 1080 px, unos 8 MB por 30 s). Lo que más gasta en Supabase es servir
        // vídeos pesados (klendar/docs/SERVICIOS_Y_COSTES.md §12.6).
        const max = video ? 25 * 1024 * 1024 : 5 * 1024 * 1024;
        if (file.size > max) { toast(video ? 'Ese vídeo pesa más de 25 MB. Recórtalo o súbelo desde la app, que lo comprime al subirlo.' : 'Esa foto pesa más de 5 MB.', true); continue; }
        // Como en la app: vídeos de menos de 45 segundos.
        if (video && (await duracion(file)) > 45.5) { toast('Ese vídeo dura más de 45 segundos. Recórtalo y vuelve a subirlo.', true); continue; }
        const ext = video ? 'mp4' : (file.name.split('.').pop() || 'jpg').toLowerCase();
        const base = `${BIZ.id}/${crypto.randomUUID()}`;
        // El filtro de fotos y vídeos mira unos fotogramas: primero ellos, luego el vídeo.
        if (video && window.KFotogramas) {
          await KFotogramas.sube(sb, base, file, (ruta, blob) => sb.storage.from(BUCKET).upload(ruta, blob, { contentType: 'image/jpeg' }));
        }
        const path = `${base}.${ext}`;
        if (!video) await KFotos.subeMiniatura(path, file, (r, b) => sb.storage.from(BUCKET).upload(r, b, { contentType: 'image/jpeg' }));
        const { error } = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type });
        if (error) { toast(friendly(error.message), true); continue; }
        images.push(sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
      }
      } finally {
        subiendo = false;
        $$('#barraPub button', v).forEach((b) => { b.disabled = false; });
      }
      renderPhotos();
    };
  };

  // ── Lugar propio: «Es en otro sitio» (docs/DISENOS_PUBLICACION.md §5) ────
  const lugar = {
    punto: o.venue_address && o.venue_lat != null ? { lat: o.venue_lat, lng: o.venue_lng } : null,
    mapa: null,
    perfil: null,
    activo: () => campo('venue_on').checked,
  };
  const pintaLugar = async () => {
    const on = lugar.activo();
    $('#lugarCampos', v).hidden = !on;
    if (!lugar.perfil) {
      try {
        const fila = await rpc('business_profile', { p_id: BIZ.id });
        lugar.perfil = (Array.isArray(fila) ? fila[0] : fila) || {};
      } catch { lugar.perfil = {}; }
    }
    const casa = lugar.perfil;
    const dirCasa = [casa.address, casa.city].filter(Boolean).join(', ');
    $('#lugarAyuda', v).textContent = organizador ? SAp().venueAlways : on
      ? I18N.t('Una sala, un parque, otro local… La distancia, el mapa y «Cómo llegar» llevarán ahí.')
      : (dirCasa ? bi(`En tu local: ${dirCasa}`, `At your place: ${dirCasa}`) : '');
    const txt = $('#lugarTxt', v);
    if (lugar.punto && casa.lat != null) {
      const m = metrosEntre({ lat: casa.lat, lng: casa.lng }, lugar.punto);
      const d = m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace('.', I18N.lang === 'en' ? '.' : ',')} km`;
      txt.textContent = organizador
        ? bi(`A ${d} de tu zona. Si no es exacto, arrastra la chincheta.`, `${d} from your area. If it's not exact, drag the pin.`)
        : bi(`A ${d} de tu local. Si no es exacto, arrastra la chincheta.`, `${d} from your place. If it's not exact, drag the pin.`);
    } else {
      txt.textContent = I18N.t('Marca el sitio en el mapa.');
    }
    // El mapa solo con el bloque abierto: cerrado no tiene tamaño.
    if (on && !lugar.mapa && (organizador || $('#bDonde', v)?.open)) {
      lugar.mapa = await mapaPunto($('#mapaLugar', v), lugar.punto, async (p) => {
        lugar.punto = p;
        const el = campo('venue_address');
        // Lo que vino del mapa se vuelve a rellenar; lo escrito a mano, no.
        if (!el.value.trim() || el.dataset.auto === el.value) {
          const d = await direccionDe(p.lat, p.lng);
          const linea = d ? [d.address, d.city].filter(Boolean).join(', ') : '';
          if (linea) { el.value = linea; el.dataset.auto = linea; }
        }
        pintaLugar(); pintaEstilo(); resumenes();
      }) || { mueve() {} };
      if (!lugar.punto && casa.lat != null) lugar.mapa.mueve({ lat: casa.lat, lng: casa.lng }, 14);
    }
  };
  lugar.pon = (x) => {
    campo('venue_on').checked = !!x || organizador;
    pon('venue_name', x?.name || '');
    pon('venue_address', x?.address || '');
    lugar.punto = x && x.lat != null ? { lat: x.lat, lng: x.lng } : null;
    if (lugar.punto) lugar.mapa?.mueve(lugar.punto);
    pintaLugar();
  };
  campo('venue_on').onchange = () => { pintaLugar(); pintaEstilo(); };
  $('#bDonde', v)?.addEventListener('toggle', () => { if ($('#bDonde', v).open) pintaLugar(); });
  $('#buscarLugar', v).onclick = async () => {
    const q = String(campo('venue_address').value || '').trim() || String(campo('venue_name').value || '').trim();
    if (!q) { toast('Escribe primero la dirección del sitio.', true); return; }
    const d = await buscaDireccion(q);
    if (!d) { toast('No encontramos esa dirección. Prueba a escribirla de otra forma o marca el punto en el mapa.', true); return; }
    lugar.punto = { lat: d.lat, lng: d.lng };
    lugar.mapa?.mueve(lugar.punto);
    pintaLugar(); pintaEstilo();
  };

  // ── Botón de entradas: lo que dirá ──────────────────────────────────────
  function pintaEntradas() {
    const p = plataformaEntradas(campo('external_url').value);
    const ayudaE = $('#entradasAyuda', v);
    ayudaE.hidden = !p || isFlash();
    if (!p) return;
    const etiqueta = p.plataforma ? bi(`Entradas en ${p.plataforma}`, `Tickets on ${p.plataforma}`)
      : bi(`Conseguir entradas (${p.dominio})`, `Get tickets (${p.dominio})`);
    ayudaE.textContent = bi(`El botón dirá: ${etiqueta}`, `The button will say: ${etiqueta}`);
  }
  campo('external_url').addEventListener('input', pintaEntradas);

  // ── Diseño del anuncio (los mismos diseños y colores que la app) ─────────
  // El estilo viene de la base (lo escribe cualquiera del equipo que
  // gestione): solo diseños conocidos y un color #rrggbb, que va dentro de
  // un atributo `style`.
  const limpiaEstilo = (s2) => ({
    template: PLANTILLAS.some(([k]) => k === s2?.template) ? s2.template : 'glass',
    accent: colorSeguro(s2?.accent),
    // «Antes de cerrar»: el sello va en el aspecto (`style.badge`).
    before_closing: s2?.badge === 'before_closing',
    // Solo para la primera visita: la base lo refleja aquí desde
    // `offers.first_visit_only` (el sello de la tarjeta).
    first_visit: s2?.first_visit === true,
    // «Menú del día» (Herramientas): editarla no le quita el sello ni la
    // comida, como en la app (`OfferStyle.toJson`).
    daily_menu: s2?.badge === 'daily_menu',
    meal: typeof s2?.meal === 'string' ? s2.meal : null,
  });
  let estilo = limpiaEstilo(o.style);
  // Desde «Fidelizar» › «Crear oferta de primera visita» (?primera=1).
  if (!id && /[?&]primera=1\b/.test(location.search)) estilo.first_visit = true;
  /** Lo que se guarda en `offers.style`: el sello solo en una oferta. */
  const estiloJson = () => ({
    template: estilo.template,
    ...(estilo.accent ? { accent: estilo.accent } : {}),
    ...(estilo.before_closing && kind === 'flash_offer' ? { badge: 'before_closing' }
      : estilo.daily_menu && kind === 'flash_offer' ? { badge: 'daily_menu', ...(estilo.meal ? { meal: estilo.meal } : {}) } : {}),
    ...(estilo.first_visit && (val('audience') || 'all') !== 'promoters' ? { first_visit: true } : {}),
    ...(sinCodigo() ? { no_code: true } : {}),
  });
  const enPaleta = (c) => PALETA.some(([h]) => h === c);
  // El color de marca guardado en el negocio (`businesses.brand_color`):
  // «Color de tu marca» lo pone con un toque, como en la app. Al elegir otro
  // se guarda (propietario o encargado; si no se puede, la publicación lo
  // lleva igual).
  let marcaGuardada = null;
  sb.from('businesses').select('brand_color').eq('id', BIZ.id).maybeSingle()
    .then(({ data }) => { marcaGuardada = data?.brand_color || null; if (marcaGuardada && pintaEstilo) pintaEstilo(); })
    .catch(() => {});
  let guardaMarcaT = null;
  const guardaMarca = (hex) => {
    clearTimeout(guardaMarcaT);
    guardaMarcaT = setTimeout(() => {
      if (!hex || hex === marcaGuardada) return;
      rpc('set_business_brand_color', { p_business: BIZ.id, p_color: hex })
        .then((r) => { if (r?.ok) marcaGuardada = r.brand_color; })
        .catch(() => {});
    }, 800);
  };
  // ── Vista previa: la tarjeta de verdad (/assets/tarjeta.js), con lo que
  // hay escrito ahora mismo. A la derecha en el escritorio (fija al bajar) y
  // debajo en el móvil. Dos formas: la tarjeta grande de Descubre y la fila de
  // la agenda. Es una copia de lo que ya dice el formulario: `inert` (ni foco
  // ni lector de pantalla).
  let formaPrevia = 'grande';
  const datosPrevia = () => {
    const f = new FormData($('#form'));
    const evento = kind === 'future_event';
    const tituloP = String(f.get('title') || '').trim() || (I18N.lang === 'en'
      ? (evento ? 'Your event title' : 'Your offer title')
      : (evento ? 'El título de tu evento' : 'El título de tu oferta'));
    const dt = val('discount_type');
    const dv = String(f.get('discount_value') || '').trim();
    const num = (x) => { const n = parseFloat(String(x || '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
    const precio = evento && entradaDe() === 'free' ? null : num(f.get('price'));
    const antes = num(f.get('prior_price'));
    const ini = fromLocalInput(f.get('start'));
    const fin = fromLocalInput(f.get('end'));
    const aforo = Number(f.get('max_redemptions')) || null;
    // Plazas que quedan: las de verdad si ya existe; si es nueva, todas.
    const ocupadas = !id ? 0 : o.max_redemptions != null ? (plazasOcupadas(o) || 0)
      : (o.redemptions_count || 0) + (o.holds_seats === false ? 0 : (o.pending_count || 0));
    return {
      id: o.id || 'vista-previa',
      kind,
      title: tituloP,
      description: String(f.get('description') || '').trim(),
      discount: dt ? {
        type: dt,
        value: dt === 'other' ? dv : (dv ? (num(dv) ?? dv) : null),
        currency: 'EUR',
        ...(antes && ['percent', 'fixed'].includes(dt) ? { compare_at_cents: Math.round(antes * 100) } : {}),
      } : null,
      price_cents: precio == null ? null : Math.round(precio * 100),
      currency: 'EUR',
      redeem_start_at: evento ? null : ini,
      redeem_end_at: evento ? null : fin,
      event_at: evento ? ini : null,
      event_end_at: evento ? fin : null,
      images,
      style: estiloJson(),
      venue_name: lugar.activo() ? String(f.get('venue_name') || '').trim() || null : null,
      venue_address: lugar.activo() ? String(f.get('venue_address') || '').trim() || null : null,
      external_url: evento && entradaDe() === 'link' ? String(f.get('external_url') || '').trim() || null : null,
      seats_left: aforo ? Math.max(0, aforo - ocupadas) : null,
      status: 'active',
    };
  };
  function pintaPrevia() {
    const caja = $('#vistaPrevia', v);
    if (!caja) return;
    const d = datosPrevia();
    const html = formaPrevia === 'fila'
      ? `<div class="tj-filas">${tarjetaPanel(d, { forma: 'fila', h: 'h3', href: '#' })}</div>`
      : tarjetaPanel(d, { desc: true, h: 'h3', href: '#' });
    // La foto o el vídeo no se vuelven a cargar con cada letra: si no han
    // cambiado, se queda el mismo (el vídeo sigue por donde iba).
    const firma = JSON.stringify([formaPrevia, d.kind, images, BIZ._portada]);
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const viejo = $('.tj-media', caja);
    if (viejo && caja.dataset.firma === firma) $('.tj-media', tmp)?.replaceWith(viejo);
    caja.replaceChildren(...tmp.childNodes);
    if (caja.dataset.firma !== firma) { caja.dataset.firma = firma; activaVideos(caja, true); }
    // El botón de entradas de la ficha (DISENOS_PUBLICACION.md §6).
    const p = d.external_url ? plataformaEntradas(d.external_url) : null;
    $('#prevEntradas', v).innerHTML = p ? `<p class="hint" style="margin:12px 0 6px">${esc(I18N.t('En la ficha, el botón de entradas'))}:</p>
      <span class="prev-boton">${esc(p.plataforma ? bi(`Entradas en ${p.plataforma}`, `Tickets on ${p.plataforma}`) : bi('Conseguir entradas', 'Get tickets'))}${p.plataforma ? '' : `<small>${esc(p.dominio)}</small>`}</span>` : '';
    $('#prevNota', v).textContent = !images.length && !BIZ._portada
      ? I18N.t('Sin fotos se usa la portada de tu local. Añade una foto para que se vea mejor.')
      : !images.length ? I18N.t('Sin fotos se usa la portada de tu local.') : '';
  }
  $$('[data-prev]', v).forEach((b) => {
    b.onclick = () => {
      formaPrevia = b.dataset.prev;
      $$('[data-prev]', v).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      pintaPrevia();
    };
  });
  $('#irPrevia2', v).onclick = () => $('#irPrevia', v).click();
  $('#irPrevia', v).onclick = () => {
    const h = $('#prevTitulo', v);
    h.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    h.focus({ preventScroll: true });
  };
  pintaEstilo = () => {
    const acento = estilo.accent || '#FF4D6D';
    pintaPrevia();
    $('#plantillasEstilo', v).innerHTML = PLANTILLAS.map(([k2, n]) =>
      `<button type="button" class="${estilo.template === k2 ? 'on' : ''}" aria-pressed="${estilo.template === k2}" data-plantilla="${k2}">${esc(I18N.t(n))}</button>`).join('');
    $('#plantillaAyuda', v).textContent = I18N.t(PLANTILLA_AYUDA[estilo.template]);
    const marca = !!estilo.accent && !enPaleta(estilo.accent);
    $('#colores', v).innerHTML = PALETA.map(([c, n], i) =>
      `<button type="button" class="color ${!marca && acento === c ? 'on' : ''}" aria-pressed="${!marca && acento === c}" data-color="${i === 0 ? '' : c}" style="background:${c}" aria-label="${esc(I18N.t(n))}" title="${esc(I18N.t(n))}"></button>`).join('')
      + `<button type="button" class="color marca-btn ${marca ? 'on' : ''}" aria-pressed="${marca}" data-marca="1" ${marca || marcaGuardada ? `style="background:${marca ? acento : marcaGuardada}"` : ''} aria-label="${esc(I18N.t('Color de tu marca'))}" title="${esc(I18N.t('Color de tu marca'))}">${marca || marcaGuardada ? '' : ms('edit')}</button>`;
    // Al elegir, el botón se vuelve a pintar: el foco sigue en él.
    $$('[data-plantilla]', v).forEach((b) => { b.onclick = () => { estilo.template = b.dataset.plantilla; pintaEstilo(); $(`[data-plantilla="${estilo.template}"]`, v)?.focus(); }; });
    $$('[data-color]', v).forEach((b) => { b.onclick = () => { const c = b.dataset.color; estilo.accent = c || null; $('#marcaPanel', v).hidden = true; pintaEstilo(); $(`[data-color="${c}"]`, v)?.focus(); }; });
    $('[data-marca]', v).onclick = () => {
      // Con uno guardado y sin elegir aún: se pone directamente.
      if (marcaGuardada && !(estilo.accent && !enPaleta(estilo.accent))) {
        estilo.accent = marcaGuardada;
        pintaEstilo();
        $('[data-marca]', v)?.focus();
        return;
      }
      const panel = $('#marcaPanel', v);
      panel.hidden = !panel.hidden;
      if (!panel.hidden) pintaMarca(estilo.accent && !enPaleta(estilo.accent) ? estilo.accent : marcaGuardada || '#1E79D1', true, false);
    };
    resumenes();
  };
  // Color de la marca: el selector del navegador, el código o el logo. Se
  // corrige para que el texto encima se lea (y se dice).
  const pintaMarca = (hex, aplicar, guardar = aplicar) => {
    const seguro = colorSeguro(hex);
    if (!seguro) { $('#marcaNota', v).textContent = I18N.t('Escribe un color como #1E79D1'); return; }
    $('#marcaColor', v).value = seguro.toLowerCase();
    if (document.activeElement !== $('#marcaHex', v)) $('#marcaHex', v).value = seguro;
    $('#marcaNota', v).textContent = seguro !== hex.toUpperCase().replace(/^([^#])/, '#$1')
      ? I18N.t('Lo hemos ajustado un poco para que el texto encima se lea bien.') : '';
    if (aplicar) { estilo.accent = seguro; pintaEstilo(); }
    if (guardar) guardaMarca(seguro);
  };
  $('#marcaColor', v).addEventListener('input', (e) => pintaMarca(e.target.value, true));
  $('#marcaHex', v).addEventListener('input', (e) => {
    const t = e.target.value.trim();
    if (/^#?[0-9a-f]{6}$/i.test(t)) pintaMarca(t.startsWith('#') ? t : `#${t}`, true);
  });
  const botonLogo = $('#marcaLogo', v);
  if (botonLogo) {
    botonLogo.onclick = async () => {
      botonLogo.disabled = true;
      let colores = [];
      try { colores = await coloresDelLogo(BIZ.logo); } catch { colores = []; }
      botonLogo.disabled = false;
      const caja = $('#marcaSugeridos', v);
      if (!colores.length) {
        caja.innerHTML = '';
        $('#marcaNota', v).textContent = I18N.t('No hemos encontrado un color en tu logo. Elígelo a mano.');
        return;
      }
      caja.innerHTML = colores.map((c) => `<button type="button" class="color" data-sugerido="${c}" style="background:${c}" aria-label="${c}" title="${c}"></button>`).join('');
      $$('[data-sugerido]', caja).forEach((b) => { b.onclick = () => pintaMarca(b.dataset.sugerido, true); });
      pintaMarca(colores[0], true);
    };
  }

  // ── Lo que dice cada bloque cerrado (como la app) ───────────────────────
  function resumenes() {
    const t = (s) => esc(s);
    const nombreDiseno = I18N.t((PLANTILLAS.find(([k]) => k === estilo.template) || PLANTILLAS[0])[1]);
    const color = estilo.accent && !enPaleta(estilo.accent) ? I18N.t('Color de tu marca')
      : I18N.t((PALETA.find(([h]) => h === (estilo.accent || '#FF4D6D')) || PALETA[0])[1]);
    $('#bAspectoRes', v).innerHTML = t(`${nombreDiseno} · ${color}`);

    const flash = isFlash();
    const reserva = !flash && campo('reservations_enabled').checked;
    const rrpp = (val('audience') || 'all') === 'promoters';
    const cap = Number(campo('max_redemptions').value) || null;
    const ttl = val('code_ttl_minutes');
    const ttlTxt = { 5: bi('5 minutos', '5 minutes'), 30: bi('30 minutos', '30 minutes'), 180: bi('3 horas', '3 hours'), 1440: bi('1 día', '1 day') }[ttl] || `${ttl} min`;
    const porPersona = Number(campo('max_per_user').value) || 1;
    const asientos = Number(campo('max_seats').value) || 1;
    const cupo = rrpp ? Deslizador.valor(v, 'promoter_quota') : null;
    const validez = $('[name=rrpp_validez]:checked', v)?.value || 'siempre';
    const horas = Number($('[name=promoter_code_hours]', v)?.value) || 3;
    const hasta = String($('[name=promoter_code_until]', v)?.value || '01:00').replace(/^0(\d)/, '$1');
    $('#bPlazasRes', v).innerHTML = sinCodigo() ? t(I18N.t('Sin código')) : t([
      ...(!flash && String(campo('external_url').value || '').trim() ? [I18N.t('con enlace de entradas')] : []),
      cap ? bi(cap === 1 ? '1 plaza' : `${cap} plazas`, cap === 1 ? '1 place' : `${cap} places`) : bi('Sin límite', 'No limit'),
      ...(flash ? [] : [reserva ? bi('con reserva', 'with reservations') : bi('sin reserva', 'no reservations')]),
      ...(cupo ? [bi(cupo === 1 ? '1 persona por RRPP' : `${cupo} personas por RRPP`, cupo === 1 ? '1 person per promoter' : `${cupo} people per promoter`)] : []),
      ...(rrpp ? [validez === 'hasta' ? bi(`el código vale hasta las ${hasta}`, `the code lasts until ${hasta}`)
        : validez === 'horas' ? bi(horas === 1 ? 'el código vale 1 hora' : `el código vale ${horas} horas`, horas === 1 ? 'the code lasts 1 hour' : `the code lasts ${horas} hours`)
          : bi('el código vale hasta el final', 'the code lasts until the end')]
        : (flash || reserva) ? [ttl === '' || reserva ? bi('el código vale hasta el final', 'the code lasts until the end') : bi(`el código vale ${ttlTxt}`, `the code lasts ${ttlTxt}`)] : []),
      ...(flash ? [bi(porPersona === 1 ? '1 por persona' : `hasta ${porPersona} por persona`, porPersona === 1 ? '1 per person' : `up to ${porPersona} per person`)] : []),
      ...(reserva ? [bi(asientos === 1 ? '1 plaza por código' : `hasta ${asientos} plazas por código`, asientos === 1 ? '1 place per code' : `up to ${asientos} places per code`)] : []),
      ...(reserva && !rrpp && val('named_tickets') === 'si' ? [bi('entradas nominativas', 'named tickets')] : []),
    ].join(' · '));

    const aud = val('audience') || 'all';
    const sitio = String(campo('venue_name').value || '').trim();
    const edadR = edadSel();
    const ninos = val('for_kids');
    const set = val('setting');
    // «Quién actúa» (eventos): el primero y cuántos más, como la app.
    let arts = [];
    try { arts = flash ? [] : artistas.nombres(); } catch { /* aún no está */ }
    const mayus = (x) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : x);
    const desc = String(campo('description').value || '').trim().replace(/\s+/g, ' ');
    $('#bDescRes', v).innerHTML = t(desc ? (desc.length <= 48 ? desc : `${desc.slice(0, 47)}…`) : I18N.t('Añadir'));
    if ($('#bDondeRes', v)) $('#bDondeRes', v).innerHTML = t(mayus(!lugar.activo() ? bi('en tu local', 'at your place') : sitio || String(campo('venue_address').value || '').trim() || bi('en otro sitio', 'somewhere else')));
    if ($('#bQuienRes', v)) {
      $('#bQuienRes', v).innerHTML = t([{ all: bi('Para todo el mundo', 'For everyone'), favorites: bi('Solo favoritos', 'Favourites only'), customers: bi('Solo clientes', 'Customers only'), promoters: bi('Solo RRPP', 'Promoters only') }[aud],
        ...(campo('first_visit')?.checked && aud !== 'promoters' ? [bi('Primera visita', 'First visit')] : [])].join(' · '));
    }
    $('#bActuaRes', v).innerHTML = t([
      ...(arts.length ? [arts.length > 1 ? `${arts[0]} +${arts.length - 1}` : arts[0]] : []),
      ...(!flash && String(campo('listen_url').value || '').trim() ? [bi('para escuchar antes', 'listen first')] : []),
    ].join(' · ') || I18N.t('Añadir artistas'));
    const mas = [
      ...(isFlash() && estilo.before_closing ? [bi('Antes de cerrar', 'Before closing')] : []),
      // La edad va en el bloque de «Para ir».
      ...(edadR == null && ninos === 'si' ? [bi('apto para niños', 'child-friendly')] : []),
      ...(edadR == null && ninos === 'no' ? [bi('no apto para niños', 'not for children')] : []),
      ...({ indoor: [bi('bajo techo', 'indoor')], outdoor: [bi('al aire libre', 'outdoors')], both: [bi('bajo techo / al aire libre', 'indoor / outdoors')] }[set] || []),
      ...($$('[name=card_requirements]:checked', v).length ? [bi('con carné', 'with ID')] : []),
      ...(campo('solo_friendly').checked ? [bi('ideal para ir solo', 'good for going solo')] : []),
      ...(!flash && campo('charity').checked ? [bi('solidario', 'charity')] : []),
      ...(!flash && val('discount_type') ? [I18N.t('Descuento')] : []),
      ...(String(campo('terms').value || '').trim() ? [bi('con condiciones', 'with terms')] : []),
      ...(serieCopia && campo('keep_series')?.checked ? [bi(`en la serie «${serieCopia.name}»`, `in the “${serieCopia.name}” series`)] : []),
    ];
    $('#bMasRes', v).innerHTML = t(mas.length ? mayus(mas.join(' · ')) : I18N.t('Niños, etiquetas…'));

    // «Para ir»: «Como el local · +21», «Elegante · Pop +1 · +21» o, sin nada,
    // «Vestimenta, música y edad».
    if (paraIrOk) {
      const d = paraIrDe();
      const comoLocal = conInterruptor() && campo('pi_como_local').checked;
      const txt = comoLocal ? [I18N.t('Como el local'), edadR ? MK.ageBadge(edadR) : ''].filter(Boolean).join(' · ')
        : KMp.paraIrResumen({ dress: d.dress_code, theme: d.dress_theme, music: d.music_styles, age: edadR }, I18N.lang);
      $('#bParaIrRes', v).innerHTML = t(txt || MK.emptySummary);
    }
    pintaFalta();
  }

  // ── «Falta: título y fecha», junto a «Publicar» (Iván, 30-11, como la app) ─
  // Lo obligatorio que falta, en el orden del formulario: lo mismo que
  // «Publicar» no deja pasar, dicho antes. Se va cuando está todo; tocarlo
  // lleva al primero (abriendo su bloque). Un dato mal puesto (un fin antes
  // del inicio) lo dice al publicar.
  function faltan() {
    const out = [];
    const flash = isFlash();
    const txt = (n) => String(campo(n)?.value || '').trim();
    if (txt('title').length < 3) out.push([I18N.t('título'), campo('title')]);
    if (!txt('start') || (flash && !txt('end'))) out.push([I18N.t('fecha'), campo(!txt('start') ? 'start' : 'end')]);
    const sitio = () => {
      if (!lugar.activo()) return;
      if (txt('venue_address').length < 5) out.push([I18N.t('sitio'), campo('venue_address')]);
      else if (!lugar.punto) out.push([I18N.t('sitio'), $('#buscarLugar', v)]);
    };
    const rrppFalta = () => {
      if ((val('audience') || 'all') !== 'promoters' || $('#rrppElige', v)?.hidden !== false) return;
      if (val('promoter_scope') === 'some' && !$$('[name=rrpp_elegido]:checked', v).length) out.push([I18N.t('qué RRPP'), $('[name=promoter_scope][value=some]', v)]);
    };
    if (organizador) sitio();
    // R1 · A-157 · C90: lo mismo que mira «Publicar»: la entrada de un evento
    // («Con precio» pide el precio; «Enlace», el enlace)…
    if (!flash) {
      const entF = entradaDe();
      if (entF === 'price' && !txt('price')) out.push([I18N.t('precio de la entrada'), campo('price')]);
      if (entF === 'link' && !txt('external_url')) out.push([I18N.t('enlace de las entradas'), campo('external_url')]);
    }
    if (!entidadPub) {
      const t = val('discount_type');
      const n = parseFloat(txt('discount_value').replace(',', '.'));
      if ((t === 'percent' && !(n >= 1 && n <= 100)) || (t === 'fixed' && !(n > 0))) {
        out.push([t === 'fixed' ? I18N.t('precio') : I18N.t('descuento'), campo('discount_value')]);
      }
      const antes = parseFloat(txt('prior_price').replace(',', '.'));
      if (['percent', 'fixed'].includes(t) && !(antes > 0)) out.push([I18N.t('precio anterior'), campo('prior_price')]);
      if (t === '2x1' && !val('alcohol')) out.push([I18N.t('si lleva alcohol'), $('[name=alcohol]', v)]);
    }
    if (filaArriba === 'bQuien') rrppFalta();
    // C90: …y «¿Se repite?»: «Cada semana» pide algún día; «Otras fechas»,
    // alguna más (con una serie ya hecha, no).
    if (val('repite') === 'semana' && !diasMarcados().length) out.push([I18N.t('días de la semana'), $('[name=rep_dias]', v)]);
    if (val('repite') === 'fechas' && !otrasFechas.length && !serieActual0) out.push([I18N.t('otras fechas'), campo('rep_nueva')]);
    // Lo de «Más opciones», en su orden.
    if (filaArriba !== 'bQuien') rrppFalta();
    if (!organizador) sitio();
    return out;
  }
  const yLista = (xs) => {
    try { return new Intl.ListFormat(LOC(), { type: 'conjunction' }).format(xs); } catch { return xs.join(', '); }
  };
  function pintaFalta() {
    const b = $('#faltaBtn', v);
    if (!b) return;
    const f = faltan();
    const texto = f.length ? `${I18N.t('Falta:')} ${yLista(f.map(([x]) => x))}` : '';
    // Solo si cambia: la región viva lo anuncia una vez, no a cada tecla.
    if (b.textContent !== texto) b.textContent = texto;
    b.hidden = !f.length;
  }

  // Cualquier cambio del formulario se ve al momento en la tarjeta y en los
  // resúmenes.
  campo('before_closing').addEventListener('change', () => { estilo.before_closing = campo('before_closing').checked; });
  campo('first_visit')?.addEventListener('change', () => { estilo.first_visit = campo('first_visit').checked; });
  $('#form').addEventListener('input', () => { pintaPrevia(); resumenes(); });
  $('#form').addEventListener('change', () => { pintaPrevia(); resumenes(); });

  // ── Ideas y «Tus plantillas» ────────────────────────────────────────────
  const precioTxt = (x) => (x == null || x === '' ? '' : String(x).replace('.', I18N.lang === 'en' ? '.' : ','));
  const aplicarIdea = (t) => {
    pon('title', textoIdea(t, 'es'));
    const desc = textoIdea(t, 'descEs');
    if (desc) pon('description', desc);
    pon('discount_type', t.discount === 'none' ? '' : t.discount);
    pon('discount_value', precioTxt(t.value));
    const cond = textoIdea(t, 'termsEs');
    if (cond) pon('terms', cond);
    if (t.seats) pon('max_redemptions', t.seats);
    // «Antes de cerrar»: con su sello y hasta el cierre del local.
    estilo.before_closing = !!t.beforeClosing && t.kind === 'flash_offer';
    campo('before_closing').checked = estilo.before_closing;
    if (t.kind === 'flash_offer') {
      const ahora = new Date();
      pon('start', toLocalInput(ahora.toISOString()));
      pon('end', toLocalInput(new Date(ahora.getTime() + t.hours * 3600e3).toISOString()));
      if (t.beforeClosing) {
        rpc('event_default_end', { p_business: BIZ.id, p_at: ahora.toISOString(), p_elsewhere: false })
          .then((r) => { if (r?.at_close && r.ends_at && v.isConnected) { pon('end', toLocalInput(r.ends_at)); pintaPrevia(); resumenes(); } })
          .catch(() => {});
      }
    }
    syncKind(); syncDiscount(); pintaPrevia(); resumenes();
  };
  // Lo que guarda la app como plantilla (offer_templates.data): todo menos
  // fechas y estado. Mismo formato en los dos lados.
  const aplicarGuardada = (t) => {
    const d = t.data || {};
    entradaElegida = null;
    kind = d.kind === 'future_event' ? 'future_event' : 'flash_offer';
    pon('kind', kind);
    pon('title', d.title); pon('description', d.description); pon('terms', d.terms);
    pon('price', d.price); pon('external_url', d.external_url);
    pon('max_redemptions', d.max_redemptions); pon('max_per_user', d.max_per_user || 1);
    pon('holds_seats', d.holds_seats === false ? 'no' : 'si');
    pon('code_ttl_minutes', d.code_ttl_minutes ?? '');
    if (paraIrOk) {
      {
        const e = KMp.edadDe(false, d.min_age);
        pon('min_age', e != null && !KMp.EDADES.includes(e) ? 'otra' : String(e ?? ''));
        if (e != null && !KMp.EDADES.includes(e)) pon('min_age_otra', e);
      }
      // Lo de «Para ir» de la plantilla; sin nada suyo, como el local.
      const suyo = d.dress_code != null || d.dress_banned != null || d.music_styles != null;
      if (campo('pi_como_local')) campo('pi_como_local').checked = !suyo;
      pon('pi_dress', d.dress_code || '');
      pon('dress_theme', d.dress_theme || '');
      $$('[name=dress_banned]', v).forEach((c) => { c.checked = (d.dress_banned || []).includes(c.value); });
      $$('[name=music_styles]', v).forEach((c) => { c.checked = (d.music_styles || []).includes(c.value); });
      pon('entry_notes', d.entry_notes || '');
      syncParaIr();
    }
    campo('reservations_enabled').checked = !!d.reservations_enabled;
    pon('named_tickets', d.named_tickets === true ? 'si' : 'no');
    pon('for_kids', d.for_kids === true ? 'si' : d.for_kids === false ? 'no' : '');
    pon('setting', ['indoor', 'outdoor', 'both'].includes(d.setting) ? d.setting : '');
    campo('solo_friendly').checked = !!d.solo_friendly;
    campo('charity').checked = !!d.charity;
    $$('[name=card_requirements]', v).forEach((c) => { c.checked = (d.card_requirements || []).includes(c.value); });
    $$('[name=kid_ages]', v).forEach((c) => { c.checked = (d.kid_ages || []).includes(c.value); });
    pon('listen_url', d.listen_url || '');
    syncNinos(); pintaEscucha();
    const ds = d.discount || {};
    pon('discount_type', ds.type || '');
    pon('discount_value', ds.type === 'other' ? ds.value : precioTxt(ds.value));
    pon('prior_price', textoTicket(ds.compare_at_cents));
    pon('alcohol', ds.alcohol === true ? 'yes' : ds.alcohol === false ? 'no' : '');
    images = [...(d.images || [])];
    if (d.style) estilo = limpiaEstilo(d.style);
    campo('before_closing').checked = !!estilo.before_closing;
    if (campo('first_visit')) campo('first_visit').checked = !!estilo.first_visit;
    pon('no_code', d.style?.no_code === true ? 'si' : 'no');
    lugar.pon(d.venue_address ? { name: d.venue_name, address: d.venue_address, lat: d.venue_lat, lng: d.venue_lng } : null);
    renderPhotos(); pintaTipo(); syncKind(); syncDiscount(); pintaEstilo();
  };
  $$('[data-idea]', v).forEach((b) => { b.onclick = () => conDeshacer(() => aplicarIdea(ideas[+b.dataset.idea]), 'Idea aplicada: repasa precio y hora'); });
  sugActiva(v, sugForm, () => { GUARDA = null; go('/panel/publicar'); });
  // Ayudas de IA (panel/ayudas.js): la idea que ha tocado el dueño y la categoría y etiquetas propuestas.
  const ideaIA = !id && !desde && window.KAyudas ? KAyudas.tomaIdea() : null;
  if (ideaIA) {
    pon('title', ideaIA.title);
    pon('description', ideaIA.description);
    if (ideaIA.discount) {
      pon('discount_type', ideaIA.discount.type);
      pon('discount_value', ideaIA.discount.value);
    }
    if (ideaIA.day && ideaIA.start_time) {
      const ini = `${ideaIA.day}T${ideaIA.start_time}`;
      if (new Date(fromLocalInput(ini)) > new Date()) {
        pon('start', ini);
        if (ideaIA.end_time) {
          // Si acaba antes de empezar, es al día siguiente.
          const fin = `${ideaIA.day}T${ideaIA.end_time}`;
          pon('end', ideaIA.end_time > ideaIA.start_time ? fin : toLocalInput(new Date(new Date(fromLocalInput(fin)).getTime() + 864e5).toISOString()));
        }
      }
    }
    $('#ideaIA', v).innerHTML = `<div class="foto-caja" role="status"><p class="foto-tit">${esc(I18N.t('Idea propuesta con IA'))}</p>
      <p class="hint">${esc(I18N.t('Revísala, pon el precio y mira el día: no se publica nada sin ti.'))}</p></div>`;
  }
  if (!id && !desde && !/[?&]rrpp=1\b/.test(location.search) && window.KAyudas) {
    KAyudas.formulario($('#aiSugiere', v), {
      campo, pon, val,
      marcas: MK,
      tipo: () => kind,
      categoria: (cid) => pintaCatOferta(cid ? [cid] : []),
      nombreCategoria: (cid) => { const c = CATS.find((x) => x.id === cid); return c ? (c.names?.[I18N.lang] || c.names?.es || '') : ''; },
      cards: () => $$('[name=card_requirements]:checked', v).map((x) => x.value),
      ponCards: (lista) => $$('[name=card_requirements]', v).forEach((x) => { x.checked = lista.includes(x.value); }),
      // Una plantilla, una idea o una foto no es lo que escribe el dueño.
      ocupado: () => !!$('.foto-hecho', v) || (ideaIA && val('title') === ideaIA.title && val('description') === ideaIA.description) || ideas.some((t) => val('title') === textoIdea(t, 'es')),
      refresca: () => { syncNinos(); resumenes(); pintaPrevia(); },
      conEdad: () => edadSel() != null,
    });
  }
  // «Rellenar desde…» una foto (panel/foto.js), un enlace o un texto (panel/enlace.js): llena el formulario para
  // revisarlo. Nunca publica. Con el enlace y el texto apagados, solo la foto, como siempre.
  if (!id && !desde && !partido?.id && !ideaIA && window.KFotoRellena) {
    // «Hazle una foto a tu pizarra o cartel» (Publicar, `?foto=1`): con la
    // foto ya pedida (§4zzz-pubfacil).
    const conFoto = /[?&]foto=1/.test(location.search);
    (conFoto ? KFotoRellena : (window.KEnlaceRellena || KFotoRellena)).oferta($('#fotoRellena', v), {
      campo, pon, val,
      // El sitio (enlace o texto): se pone sin punto en el mapa. «Más opciones» sigue plegado (su línea
      // lo dice) y «Falta: sitio» lleva hasta el mapa.
      sitio: () => ({ on: campo('venue_on').checked, name: String(val('venue_name') || '').trim(), address: String(val('venue_address') || '').trim() }),
      ponSitio: (x) => { lugar.pon(x); resumenes(); },
      tipo: () => kind,
      ponTipo: (k) => { if (k !== kind) $('#cambiaTipo', v).click(); },
      categoria: (cid) => pintaCatOferta(cid ? [cid] : []),
      refresca: () => { syncKind(); syncDiscount(); pintaPrevia(); resumenes(); pintaFinAuto(); repiteDeFoto(); },
      hayHueco: () => images.length < TOPE.publicacion,
      usarImagen: async (file) => {
        const path = `${BIZ.id}/${crypto.randomUUID()}.jpg`;
        await KFotos.subeMiniatura(path, file, (r, b) => sb.storage.from(BUCKET).upload(r, b, { contentType: 'image/jpeg' }));
        const { error } = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type });
        if (error) { toast(friendly(error.message), true); return false; }
        images.push(sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
        renderPhotos();
        return true;
      },
    }, conFoto ? { abrir: true } : undefined);
  }
  const cierraMenuTpl = () => { const d = $('.tpl-menu', v); if (d) d.open = false; };
  $('#usarTpl', v).onclick = async () => {
    cierraMenuTpl();
    if (!guardadas.length) {
      await modal({ title: I18N.t('Tus plantillas'), intro: esc(I18N.t('Todavía no has guardado ninguna. Rellena una publicación y guárdala como plantilla: la próxima vez la lanzas en dos toques.')), submit: I18N.t('Entendido'), cancel: '' });
      return;
    }
    const r = await modal({ title: I18N.t('Usar una plantilla'), submit: I18N.t('Usar'),
      fields: [{ name: 't', label: I18N.t('Plantilla'), type: 'select', value: '0', options: guardadas.map((t, i) => [String(i), t.name]) }] });
    if (!r) return;
    conDeshacer(() => aplicarGuardada(guardadas[+r.t]), 'Plantilla aplicada: repasa precio y hora');
  };
  $('#borraTpl', v).onclick = async () => {
    cierraMenuTpl();
    if (!guardadas.length) { toast(I18N.t('Todavía no has guardado ninguna.')); return; }
    const r = await modal({
      title: 'Borrar plantillas',
      intro: esc(I18N.t('Marca las que ya no uses. Las publicaciones hechas con ellas no cambian.')),
      fields: guardadas.map((t, i) => ({ name: `t${i}`, type: 'checkbox', label: t.name, value: false })),
      submit: 'Borrar', danger: true,
    });
    if (!r) return;
    const ids = guardadas.filter((_, i) => r[`t${i}`]).map((t) => t.id);
    if (!ids.length) return;
    const { error } = await sb.from('offer_templates').delete().in('id', ids);
    if (error) { toast(friendly(error.message), true); return; }
    guardadas = guardadas.filter((t) => !ids.includes(t.id));
    toast(ids.length === 1 ? 'Plantilla borrada' : 'Plantillas borradas');
  };

  $('#saveTpl', v).onclick = async () => {
    cierraMenuTpl();
    const f = new FormData($('#form'));
    const title = String(f.get('title') || '').trim();
    if (!title) { toast('Pon al menos el título antes de guardarla.', true); return; }
    const r = await modal({ title: 'Guardar como plantilla', fields: [{ name: 'name', label: 'Nombre de la plantilla', value: title, required: true, maxlength: 60 }] });
    if (!r || !r.name) return;
    const dType = val('discount_type');
    const dVal = String(f.get('discount_value') || '').trim();
    const priorRaw = String(f.get('prior_price') || '').replace(',', '.');
    const data = {
      kind,
      title,
      description: String(f.get('description') || '').trim() || null,
      terms: String(f.get('terms') || '').trim() || null,
      discount: dType ? {
        type: dType,
        value: dType === 'other' || dType === 'free' ? (dVal || null) : (dVal ? Number(dVal.replace(',', '.')) : null),
        ...(dType === 'fixed' ? { currency: 'EUR' } : {}),
        ...(priorRaw && ['percent', 'fixed'].includes(dType) ? { compare_at_cents: Math.round(parseFloat(priorRaw) * 100) } : {}),
        ...(dType === '2x1' && val('alcohol') ? { alcohol: val('alcohol') === 'yes' } : {}),
      } : null,
      price: String(f.get('price') || '').trim(),
      external_url: String(f.get('external_url') || '').trim() || null,
      max_redemptions: String(f.get('max_redemptions') || '').trim() || null,
      holds_seats: val('holds_seats') !== 'no',
      max_per_user: Number(f.get('max_per_user') || 1),
      adults_only: false,
      for_kids: forKids(edadSel() != null, val('for_kids')),
      setting: val('setting') || null,
      ...marcasDe(),
      ...paraIrDe(),
      style: estiloJson(),
      code_ttl_minutes: val('code_ttl_minutes') && !(kind !== 'flash_offer' && campo('reservations_enabled').checked) ? Number(val('code_ttl_minutes')) : null,
      reservations_enabled: kind !== 'flash_offer' && campo('reservations_enabled').checked,
      named_tickets: kind !== 'flash_offer' && campo('reservations_enabled').checked && val('named_tickets') === 'si',
      images,
      ...(lugar.activo() ? {
        venue_name: String(f.get('venue_name') || '').trim() || null,
        venue_address: String(f.get('venue_address') || '').trim() || null,
        venue_lat: lugar.punto?.lat ?? null,
        venue_lng: lugar.punto?.lng ?? null,
      } : {}),
    };
    try {
      await rpc('save_offer_template', { p_business: BIZ.id, p_name: r.name, p_data: data });
      const { data: tpl2 } = await sb.from('offer_templates').select('id, name, data, updated_at').eq('business_id', BIZ.id).order('updated_at', { ascending: false }).limit(50);
      guardadas = tpl2 || guardadas;
      toast('Plantilla guardada');
    } catch (err) { toast(friendly(err.message), true); }
  };

  // Las marcas, como las guarda la app: la edad solo con «Apto para niños»;
  // «Solidario» y «Escúchalo antes», solo en eventos (la base lo exige).
  const marcasDe = () => {
    const evento = kind === 'future_event';
    const raw = String(campo('listen_url').value || '').trim();
    return {
      solo_friendly: campo('solo_friendly').checked,
      card_requirements: $$('[name=card_requirements]:checked', v).map((c) => c.value).sort(),
      kid_ages: edadSel() == null && val('for_kids') === 'si' ? $$('[name=kid_ages]:checked', v).map((c) => c.value).sort() : [],
      charity: evento && campo('charity').checked,
      listen_url: evento && raw ? KMp.normaliza(raw) : null,
    };
  };

  // ── Errores: el bloque se abre solo y lleva hasta el campo ───────────────
  const limpiaErrores = () => {
    $('#formErr', v).textContent = '';
    $$('.err-campo', v).forEach((x) => x.remove());
    $$('[aria-invalid]', v).forEach((x) => x.removeAttribute('aria-invalid'));
  };
  const fallo = (el, texto) => {
    $('#formErr', v).textContent = texto;
    if (!el) return;
    const bloqueEl = el.closest('details.bloque');
    if (bloqueEl && !bloqueEl.open) bloqueEl.open = true;
    const caja = el.closest('label.f, fieldset, .bl-fila') || el.parentElement;
    const p = document.createElement('p');
    p.className = 'err-campo';
    p.textContent = texto;
    caja.appendChild(p);
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) el.setAttribute('aria-invalid', 'true');
    // En cuanto se corrige (se escribe o se elige otra cosa), el error se va
    // sin esperar a volver a pulsar Publicar (revisión 10-11, como la app).
    const quita = () => {
      p.remove();
      el.removeAttribute('aria-invalid');
      if (!$('.err-campo', v)) $('#formErr', v).textContent = '';
    };
    for (const ev of ['input', 'change']) caja.addEventListener(ev, quita, { once: true });
    if (navigator.vibrate) navigator.vibrate(20);
    const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'center', behavior: suave ? 'smooth' : 'auto' });
    el.focus({ preventScroll: true });
  };

  // «Falta: …»: al primero que falta, abriendo su bloque, con el foco en él.
  $('#faltaBtn', v).onclick = () => {
    const el = faltan()[0]?.[1];
    if (!el) return;
    const bloqueEl = el.closest('details.bloque');
    if (bloqueEl && !bloqueEl.open) bloqueEl.open = true;
    const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'center', behavior: suave ? 'smooth' : 'auto' });
    el.focus({ preventScroll: true });
  };

  // ── R1 · A-157 · C85: «Publicada» ─────────────────────────────────────────
  // Algo nuevo publicado y a la vista de todos: «Ver cómo queda» (su página,
  // en otra pestaña), «Compartir» (lo del sistema o, sin él, copiar el
  // enlace) y «Listo».
  const dialogoPublicada = async (offerId, titulo) => {
    const url = `${location.origin.replace('://www.', '://')}${I18N.web('/o', '/en/o')}/${encodeURIComponent(offerId)}`;
    const abierto = modal({
      title: I18N.t('Publicada'),
      intro: esc(I18N.t('Ya está en Klendar. Mira cómo queda o compártela.')),
      html: `<p class="publicada-acc"><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">${ms('visibility')}${esc(I18N.t('Ver cómo queda'))}<span class="sr-only"> (${esc(bi('se abre en otra pestaña', 'opens in a new tab'))})</span></a>
        <button type="button" class="btn" data-publicada-comparte>${esc(I18N.t('Compartir'))}</button></p>
        <p class="muted small" role="status" data-publicada-estado></p>`,
      submit: I18N.t('Listo'),
      cancel: '',
    });
    const d = $('#modal');
    const estadoTxt = $('[data-publicada-estado]', d);
    $('[data-publicada-comparte]', d).onclick = async () => {
      if (navigator.share) {
        try { await navigator.share({ title: titulo || '', url }); return; } catch (e) { if (e?.name === 'AbortError') return; }
      }
      try {
        await navigator.clipboard.writeText(url);
        estadoTxt.textContent = bi('Enlace copiado', 'Link copied');
      } catch { estadoTxt.textContent = bi('No se ha podido copiar', "Couldn't copy it"); }
    };
    // El foco, en «Listo»: lo de siempre es cerrar.
    $('[type=submit]', d)?.focus();
    await abierto;
  };

  // ── R1 · A-157 · C84 y C92: lo escrito, guardado y vuelto a poner ─────────
  // Todo lo del formulario que se puede volver a poner tal cual (los
  // artistas, las preguntas al reservar y las guías, no: se guardan aparte).
  const capturaForm = () => ({
    kind,
    campos: [...new FormData($('#form')).entries()].filter(([, x]) => typeof x === 'string'),
    images: [...images],
    estilo: JSON.parse(JSON.stringify(estilo || {})),
    punto: lugar.punto ? { lat: lugar.punto.lat, lng: lugar.punto.lng } : null,
    otrasFechas: [...otrasFechas],
    entrada: entradaElegida,
  });
  const aplicaCaptura = (c) => {
    if (c.kind && c.kind !== kind) $('#cambiaTipo', v).click();
    const porNombre = new Map();
    for (const [n, x] of c.campos || []) {
      if (!porNombre.has(n)) porNombre.set(n, []);
      porNombre.get(n).push(x);
    }
    $$('#form input[type=checkbox][name]', v).forEach((x) => { x.checked = (porNombre.get(x.name) || []).includes(x.value); });
    // Las píldoras sin nada marcado no salen en lo guardado: se desmarcan.
    $$('#form input[type=radio][name]', v).forEach((x) => { if (!porNombre.has(x.name)) x.checked = false; });
    for (const [n, xs] of porNombre) {
      if (n === 'kind' || !/^[\w-]+$/.test(n)) continue;
      const els = $$(`[name=${n}]`, v);
      if (!els.length || ['checkbox', 'file'].includes(els[0].type)) continue;
      if (els[0].type === 'radio' || els.length === 1) pon(n, xs[0]);
      else els.forEach((el, i) => { el.value = xs[i] ?? ''; });
    }
    images = [...(c.images || [])];
    if (c.estilo) estilo = { ...c.estilo };
    lugar.punto = c.punto || null;
    if (lugar.punto) lugar.mapa?.mueve(lugar.punto);
    otrasFechas = [...(c.otrasFechas || [])];
    entradaElegida = c.entrada || null;
    const cat = porNombre.get('category_id')?.[0];
    pintaCatOferta(cat ? [cat] : []);
    renderPhotos(); pintaLugar(); pintaEntradas(); pintaTipo(); syncKind(); syncDiscount(); syncNinos(); syncParaIr();
    pintaEstilo(); syncRepite(); pintaPrevia(); resumenes();
  };
  // «Borrador a medias» (C84): lo que no se pudo guardar como borrador, en
  // este navegador, uno por cuenta y negocio. Solo de algo nuevo. Se borra al
  // guardarlo de verdad, con «Descartar» y al cerrar sesión
  // (assets/cabecera-yo.js, prefijo `klendar.medias.`).
  const MEDIAS = ME?.id ? `klendar.medias.${ME.id}.${BIZ.id}` : null;
  const mediasLee = () => {
    if (!MEDIAS) return null;
    try {
      const m = JSON.parse(localStorage.getItem(MEDIAS) || 'null');
      return m && m.v === 1 && Array.isArray(m.campos) ? m : null;
    } catch { return null; }
  };
  const mediasGuarda = () => {
    if (!MEDIAS) return false;
    try {
      localStorage.setItem(MEDIAS, JSON.stringify({ v: 1, at: new Date().toISOString(), title: String(val('title') || '').trim(), ...capturaForm() }));
      return true;
    } catch { return false; }
  };
  const mediasBorra = () => { try { if (MEDIAS) localStorage.removeItem(MEDIAS); } catch { /* sin almacenamiento */ } };
  // Con «Seguir con él»: al guardarla de verdad, el de a medias se va. Si no
  // se sigue con él, se queda (otra publicación nueva no lo pisa).
  let desdeMedias = false;
  // Una plantilla o una idea encima de lo escrito (C92): «Deshacer» lo deja
  // como estaba.
  const conDeshacer = (aplica, msg) => {
    const antes = capturaForm();
    const habia = String(val('title') || '').trim() || String(val('description') || '').trim() || images.length;
    aplica();
    if (habia) toastDeshacer(msg, () => { aplicaCaptura(antes); campo('title')?.focus(); });
    else toast(msg);
  };

  // ── Guardar: borrador, publicar ya o programada ─────────────────────────
  // La creada en un intento que falló a medias (ver abajo).
  let creada = null;
  // `sinIr` (C84, al salir con «Guardar borrador»): guarda y dice si ha ido
  // bien, sin cambiar de pantalla (ya se está saliendo).
  const guarda = async ({ publicar, alas = null, sinIr = false }) => {
    limpiaErrores();
    // Con una foto o un vídeo subiéndose, se espera (si no, se guardaba sin él).
    if (subiendo) { toast(bi('Espera a que acabe de subirse la foto o el vídeo.', 'Wait until the photo or video has finished uploading.'), true); return; }
    const f = new FormData($('#form'));
    const flash = kind === 'flash_offer';
    // Mismas reglas que la app (y que la base), en el orden del formulario.
    if (String(f.get('title') || '').trim().length < 3) {
      fallo(campo('title'), I18N.t('El título necesita al menos 3 caracteres.')); return;
    }
    // 8 · Fechas con sentido, como el selector de la app (de ayer a un año).
    {
      const ini0 = fromLocalInput(f.get('start'));
      const antes0 = id && toLocalInput(o.kind === 'future_event' ? o.event_at : o.redeem_start_at) === f.get('start');
      if (ini0 && !antes0 && (new Date(ini0) < Date.now() - 864e5 || new Date(ini0) > Date.now() + 365 * 864e5)) {
        fallo(campo('start'), I18N.t('La fecha tiene que estar entre ayer y dentro de un año.')); return;
      }
    }
    const iniF = fromLocalInput(f.get('start'));
    const finF = fromLocalInput(f.get('end'));
    if (!iniF || (flash && !finF)) {
      fallo(!iniF ? campo('start') : campo('end'), I18N.t('Falta cuándo: elige el inicio (y el final, si es una oferta).')); return;
    }
    if (finF && new Date(finF) <= new Date(iniF)) {
      fallo(campo('end'), I18N.t('El fin debe ser posterior al inicio.')); return;
    }
    // La apertura de las reservas: antes del evento y, si se ha cambiado, por venir.
    const abreF = aperturaOn && !aperturaAbierta && !flash && campo('reservations_enabled').checked
      ? fromLocalInput(f.get('reservations_open_at')) : null;
    if (abreF && new Date(abreF) >= new Date(iniF)) {
      fallo(campo('reservations_open_at'), I18N.t('Las reservas tienen que abrir antes del evento.')); return;
    }
    if (abreF && (!id || toLocalInput(apertura.opens_at) !== f.get('reservations_open_at'))
        && new Date(abreF).getTime() < Date.now() - 6e4) {
      fallo(campo('reservations_open_at'), I18N.t('Esa hora ya ha pasado: elige una que esté por venir.')); return;
    }
    // Las preguntas al reservar, como las mira la base.
    if (editorP && !flash && campo('reservations_enabled').checked && !editorP.valida()) {
      fallo($('#preguntasRow', v), I18N.t('Revisa las preguntas: cada una necesita un texto de 3 a 120 letras; las de elegir, de 2 a 12 opciones distintas, y las de número, un mínimo que no pase del máximo.')); return;
    }
    // EIPD PA-04: una de salud nueva pide el contrato de encargo aceptado
    // (solo con `app_config.health_dpa` encendido), como la app.
    const dpaP = editorP && !flash && campo('reservations_enabled').checked ? editorP.dpaPendiente() : null;
    if (dpaP) {
      if (!dpaP.puede || !editorP.dpaMarcada()) {
        fallo($('#preguntasRow', v), I18N.t(dpaP.puede
          ? 'Para preguntar por salud, acepta antes el Encargo de tratamiento.'
          : 'Para preguntar por salud, el propietario del negocio tiene que aceptar antes el Encargo de tratamiento.'));
        return;
      }
      try {
        await rpc('accept_health_dpa', { p_business: BIZ.id, p_version: dpaP.version });
      } catch (e) { fallo($('#preguntasRow', v), I18N.t(friendly(e.message || ''))); return; }
    }
    const dType = val('discount_type');
    if (dType === 'other' && String(f.get('discount_value') || '').trim().length > 24) {
      fallo(campo('discount_value'), I18N.t('El descuento «Otro» cabe en 24 caracteres («2ª unidad −50 %»).')); return;
    }
    // Las mismas cifras que admite la app (en la web faltaban: «− %» vacío o
    // 150 %, precios negativos, aforo 0, 0 canjes por persona).
    {
      const num = (k) => parseFloat(String(f.get(k) || '').trim().replace(',', '.'));
      const vacio = (k) => !String(f.get(k) || '').trim();
      const importe = bi('Pon un importe mayor que 0, por ejemplo 12,50.', 'Enter an amount greater than 0, for example 12.50.');
      if (dType === 'percent' && !(num('discount_value') >= 1 && num('discount_value') <= 100)) {
        fallo(campo('discount_value'), bi('Pon un porcentaje del 1 al 100.', 'Enter a percentage from 1 to 100.')); return;
      }
      if (dType === 'fixed' && !(num('discount_value') > 0)) { fallo(campo('discount_value'), importe); return; }
      const entF = flash ? null : entradaDe();
      if (entF === 'price' && vacio('price')) { fallo(campo('price'), I18N.t('Pon el precio de la entrada.')); return; }
      if (entF === 'link' && vacio('external_url')) { fallo(campo('external_url'), I18N.t('Pon el enlace de las entradas.')); return; }
      if (entF !== 'free' && !vacio('price') && !(num('price') > 0)) { fallo(campo('price'), importe); return; }
      if (['percent', 'fixed'].includes(dType) && !vacio('prior_price') && !(num('prior_price') > 0)) {
        fallo(campo('prior_price'), importe); return;
      }
      const aforo = String(f.get('max_redemptions') || '').trim();
      if (aforo && !(/^\d+$/.test(aforo) && Number(aforo) >= 1)) {
        fallo(campo('max_redemptions'), bi('Pon cuántas plazas hay, de 1 en adelante, o déjalo vacío.', 'Enter how many places there are, from 1 up, or leave it empty.')); return;
      }
      const porPersona = Number(f.get('max_per_user') || 1);
      if (flash && !(Number.isInteger(porPersona) && porPersona >= 1 && porPersona <= 20)) {
        fallo(campo('max_per_user'), bi('Pon de 1 a 20 canjes por persona.', 'Enter from 1 to 20 redemptions per person.')); return;
      }
    }
    const priorRaw = (f.get('prior_price') || '').toString().replace(',', '.');
    const prior = priorRaw ? Math.round(parseFloat(priorRaw) * 100) : null;
    if (['percent', 'fixed'].includes(dType) && !prior) {
      fallo(campo('prior_price'), I18N.t('Pon el precio anterior: la ley obliga a enseñarlo junto al descuento.')); return;
    }
    // El 2x1 obliga a declarar si hay alcohol: por el texto no se sabe
    // («2x1 en bebidas» no dice nada) y la multa se la lleva el negocio.
    const alcohol = val('alcohol');
    if (dType === '2x1' && !alcohol) {
      fallo($('[name=alcohol]', v), I18N.t('Di si el 2x1 incluye bebidas alcohólicas.')); return;
    }
    // De RRPP: para qué RRPP, plazas y hasta cuándo vale (panel/rrpp.js).
    const audiencia = val('audience') || 'all';
    const rrpp = audiencia === 'promoters' ? rrppFormularioLee(v) : null;
    if (rrpp?.error) { fallo(rrpp.el, rrpp.error); return; }
    if (lugar.activo()) {
      if (String(f.get('venue_address') || '').trim().length < 5) {
        fallo(campo('venue_address'), I18N.t('Escribe la dirección del sitio.')); return;
      }
      if (!lugar.punto) {
        fallo($('#buscarLugar', v), I18N.t('Marca el sitio en el mapa.')); return;
      }
    }
    // «¿Se repite?»: cada semana pide algún día; otras fechas, alguna más.
    if (val('repite') === 'semana' && !diasMarcados().length) {
      fallo($('[name=rep_dias]', v), I18N.t('Elige al menos un día.')); return;
    }
    if (val('repite') === 'semana' && repiteSePisa(diasMarcados(), minRepite())) {
      fallo($('[name=rep_dias]', v), I18N.t('Dura más de un día y los días marcados se pisan: marca solo el día en que empieza.')); return;
    }
    if (val('repite') === 'fechas' && !otrasFechas.length && !serieActual0) {
      fallo(campo('rep_nueva'), I18N.t('Añade al menos otra fecha.')); return;
    }
    if (kind === 'future_event' && String(campo('listen_url').value || '').trim()
      && !KMp.servicio(KMp.normaliza(campo('listen_url').value))) {
      fallo(campo('listen_url'), MK.listenInvalid); return;
    }
    if (alas && new Date(alas) <= new Date()) { toast(I18N.t('La hora de publicación tiene que ser futura.'), true); return; }
    if (alas && new Date(alas) > Date.now() + 60 * 864e5) { toast(I18N.t('Se puede dejar programada como mucho a 60 días.'), true); return; }
    // Programada para cuando ya habría terminado: saldría caducada (como la app).
    const acaba = finF || (flash ? null : iniF);
    if (alas && acaba && new Date(alas) >= new Date(acaba)) { toast(I18N.t('Se publicaría cuando ya ha terminado: cambia las fechas o la hora de publicar.'), true); return; }
    // Publicar ya (o «Guardar cambios») algo que ya ha terminado: saldría
    // «Publicada» y el cron la daría por terminada al momento (como la app).
    if (publicar && !alas && acaba && new Date(acaba) <= new Date()) {
      fallo(campo(finF ? 'end' : 'start'), bi('Ya ha terminado: cambia las fechas para publicarla.', 'It has already ended: change the dates to publish it.')); return;
    }
    const ent = flash ? null : entradaDe();
    const price = ent === 'free' ? '' : (f.get('price') || '').toString().replace(',', '.');
    const dValue = (f.get('discount_value') || '').toString().replace(',', '.');
    // Bajar el precio con códigos sin usar no es gratis: quien los tenga
    // pagará el nuevo. El negocio lo decide sabiéndolo.
    const newCents = price ? Math.round(parseFloat(price) * 100) : null;
    if (id && o.price_cents != null && newCents != null && newCents < o.price_cents) {
      let codes = 0;
      try { codes = await rpc('offer_pending_codes', { p_offer: id }); } catch (e2) { $('#formErr').textContent = I18N.t(friendly(e2.message)); return; }
      // El diálogo del panel (no el `confirm` del navegador, que no se
      // traduce ni se parece a nada de Klendar).
      const antes = fmtMoney(o.price_cents);
      const ahora = fmtMoney(newCents);
      if (codes > 0 && !await confirmDlg(bi('¿Bajar el precio?', 'Lower the price?'), esc(bi(
        `Hay ${codes} ${codes === 1 ? 'código' : 'códigos'} sin usar de ${antes}. Si lo dejas en ${ahora}, esas personas pagarán ${ahora} en el local. A quien ya canjeó no se le avisa.`,
        `There ${codes === 1 ? 'is 1 unused code' : `are ${codes} unused codes`} at ${antes}. If you change it to ${ahora}, those people will pay ${ahora} at the venue. People who have already redeemed won't be notified.`)),
      { submit: bi('Bajar el precio', 'Lower the price') })) {
        return;
      }
    }

    const reservas = !flash && campo('reservations_enabled').checked;
    const data = {
      business_id: BIZ.id,
      kind,
      title: f.get('title'),
      description: f.get('description') || null,
      terms: f.get('terms') || null,
      category_id: f.get('category_id') || null,
      external_url: flash || ent !== 'link' ? null : (f.get('external_url') || null),
      price_cents: newCents,
      currency: 'EUR',
      discount: dType ? {
        type: dType,
        // «Otro» es texto libre: «2ª unidad −50 %», «Menú 9,90».
        value: dType === 'other'
          ? ((f.get('discount_value') || '').toString().trim() || null)
          : (dValue ? Number(dValue) : null),
        currency: 'EUR',
        // El precio anterior, solo con % o precio fijo (como la app): al pasar a
        // 2x1 o «Gratis» el campo escondido seguía lleno y salía un «antes».
        ...(prior && ['percent', 'fixed'].includes(dType) ? { compare_at_cents: prior } : {}),
        ...(dType === '2x1' ? { alcohol: alcohol === 'yes' } : {}),
      } : null,
      redeem_start_at: flash ? iniF : null,
      redeem_end_at: flash ? finF : null,
      event_at: flash ? null : iniF,
      event_end_at: flash ? null : finF,
      // Sin código: sin aforo ni canjes por persona (la base lo exige).
      no_code: sinCodigo(),
      max_redemptions: !sinCodigo() && f.get('max_redemptions') ? Number(f.get('max_redemptions')) : null,
      holds_seats: val('holds_seats') !== 'no',
      max_per_user: sinCodigo() ? 1 : Number(f.get('max_per_user') || 1),
      code_ttl_minutes: val('code_ttl_minutes') && !reservas ? Number(val('code_ttl_minutes')) : null,
      reservations_enabled: reservas,
      max_seats: reservas ? Number(f.get('max_seats') || 1) : 1,
      // Entradas nominativas: solo con reserva y no de RRPP.
      named_tickets: reservas && audiencia !== 'promoters' && val('named_tickets') === 'si',
      // Solo con el interruptor y si aún no ha abierto (abierta no se cambia).
      ...(aperturaOn && !aperturaAbierta ? { reservations_open_at: reservas ? abreF : null } : {}),
      // Solo con el interruptor (sin reserva la base no las toca).
      ...(editorP ? { booking_questions: reservas ? editorP.preguntas() : [] } : {}),
      // Sin +18 (Edad 18, 9-12): la edad mínima va en `min_age` («Para ir»).
      adults_only: false,
      // null = como el local. Con edad mínima nunca se marca como apta para niños.
      for_kids: forKids(edadSel() != null, val('for_kids')),
      setting: val('setting') || null,
      ...marcasDe(),
      ...paraIrDe(),
      audience: audiencia,
      // Solo para la primera visita (la base pone el sello en `style`).
      first_visit_only: audiencia !== 'promoters' && !!estilo.first_visit,
      // Las columnas de RRPP: las suyas o, si deja de serlo, las de siempre.
      ...(rrpp ? rrpp.cols : o.audience === 'promoters' ? RRPP_COLUMNAS_FUERA : {}),
      // Sin publicar, borrador: también una terminada o cancelada (Iván,
      // 16-11, como la app). Una agotada está publicada: «Pasar a borrador»
      // la pausa.
      status: alas ? 'draft' : (publicar ? 'active' : 'draft'),
      publish_at: alas,
      style: estiloJson(),
      // Sin sitio propio, la base pone el punto del negocio.
      venue_name: lugar.activo() ? (String(f.get('venue_name') || '').trim() || null) : null,
      venue_address: lugar.activo() ? (String(f.get('venue_address') || '').trim() || null) : null,
      ...(lugar.activo() && lugar.punto ? { location: `SRID=4326;POINT(${lugar.punto.lng} ${lugar.punto.lat})` } : {}),
    };
    // Cambios que la base avisa a quien ya tiene reserva o código (la misma
    // regla que `offers_codes_follow`): cuándo es (alargar el final no
    // cuenta) o pausarla. Se dice antes de guardar.
    // Una entidad: gratis, para todo el mundo, sin primera visita ni edad.
    if (entidadPub) {
      Object.assign(data, { discount: null, price_cents: null, audience: 'all', first_visit_only: false, adults_only: false, ...(paraIrOk ? { min_age: null } : {}) });
    }
    let cancelaReservas = false;
    if (id && !['cancelled', 'archived'].includes(data.status)) {
      const min = (s) => (s ? Math.floor(new Date(s).getTime() / 6e4) : null);
      const evento = data.kind === 'future_event';
      const fechas = data.kind !== o.kind || (evento
        ? min(data.event_at) !== min(o.event_at)
          || min(data.event_end_at || data.event_at) < min(o.event_end_at || o.event_at)
        : min(data.redeem_start_at) !== min(o.redeem_start_at)
          || min(data.redeem_end_at) < min(o.redeem_end_at));
      // P05 (A-19): otro sitio (nombre o dirección, o volver al del local).
      const firma = (n, d) => [n, d].map((x) => String(x || '').trim().toLowerCase().replace(/\s+/g, ' ')).join('|');
      const sitio = 'venue_name' in data && firma(data.venue_name, data.venue_address) !== firma(o.venue_name, o.venue_address);
      // P05 (A-158): sube la edad mínima (marcar +18 ya lo avisa la base).
      const edad = paraIrOk && 'min_age' in data && !(data.adults_only && !o.adults_only)
        && Number(data.min_age || 0) > Number(o.min_age || 0);
      const motivos = [
        ...(fechas ? ['fechas'] : []),
        ...(sitio ? ['sitio'] : []),
        ...(edad ? ['edad'] : []),
        ...(data.status === 'draft' && ['active', 'sold_out'].includes(o.status) ? ['pausa'] : []),
      ];
      // P05 (A-68): quita las reservas de un evento que las tenía.
      const quitaReservas = evento && o.kind === 'future_event' && o.reservations_enabled && data.reservations_enabled === false;
      if (motivos.length || quitaReservas) {
        let vivos = 0;
        try { vivos = await rpc('offer_pending_codes', { p_offer: id }); } catch (e2) { $('#formErr').textContent = I18N.t(friendly(e2.message)); return; }
        if (vivos > 0 && motivos.length && !await confirmaAvisos(vivos, evento, motivos, bi('¿Guardar los cambios?', 'Save the changes?'), 'Guardar cambios')) return;
        if (vivos > 0 && quitaReservas) {
          const r = await modal({
            title: bi(vivos === 1 ? 'Hay 1 reserva' : `Hay ${vivos} reservas`, vivos === 1 ? 'There is 1 booking' : `There are ${vivos} bookings`),
            intro: esc(bi('¿Siguen en pie o las cancelas y avisamos a cada persona? Si siguen, valen en la puerta como hasta ahora.',
              'Do they still stand, or do you cancel them and we tell each person? If they stand, they work at the door as before.')),
            fields: [{ type: 'select', name: 'que', label: bi('Las reservas', 'The bookings'), value: 'keep',
              options: [['keep', bi('Siguen en pie', 'They still stand')], ['cancel', bi('Cancelarlas y avisar', 'Cancel them and notify')]] }],
            submit: 'Guardar cambios',
          });
          if (!r) return;
          cancelaReservas = r.que === 'cancel';
        }
      }
    }
    // A76 (revisión 3-12): al publicar algo nuevo con varios locales,
    // «¿También en tus otros locales?», una casilla por local.
    let tambien = [];
    if (!id && !creada && data.status === 'active' && !alas && !partido?.id) {
      const otros = otrosLocales();
      if (otros.length) {
        const r = await modal({
          title: I18N.t('¿También en tus otros locales?'),
          intro: esc(I18N.t('Se publica igual en los que marques, cada uno con su dirección.')),
          fields: otros.map((b) => ({ type: 'checkbox', name: `b_${b.id}`, label: b.name, value: false })),
          submit: I18N.t('Publicar'),
        });
        if (!r) return;
        tambien = otros.filter((b) => r[`b_${b.id}`]);
      }
    }
    try {
      // Creada en un intento anterior que falló después (fotos, RRPP, artistas):
      // se reintenta como edición, no se crea otra (como la app).
      let offerId = id || creada;
      let viejas = [];
      if (offerId) {
        const { error } = await sb.from('offers').update(data).eq('id', offerId);
        if (error) throw error;
        const { data: antes, error: eAntes } = await sb.from('offer_images').select('id').eq('offer_id', offerId);
        if (eAntes) throw eAntes;
        viejas = (antes || []).map((x) => x.id);
      } else {
        if (serieCopia && campo('keep_series')?.checked) data.series_id = serieCopia.id;
        const { data: row, error } = await sb.from('offers').insert(data).select('id').single();
        if (error) throw error;
        offerId = row.id;
        creada = offerId;
      }
      // Las fotos nuevas entran antes de quitar las de antes: si fallan, se
      // quedan las que había (antes se quedaba sin ninguna; como la app).
      if (images.length) {
        const { error: eFotos2 } = await sb.from('offer_images').insert(images.map((url, i) => ({ offer_id: offerId, url, position: i })));
        if (eFotos2) throw eFotos2;
      }
      if (viejas.length) {
        const { error: eFotos } = await sb.from('offer_images').delete().in('id', viejas);
        if (eFotos) throw eFotos;
      }
      if (rrpp?.cols.promoter_scope === 'some') await rrppGuardaElegidos(offerId, rrpp.ids);
      // «Quién actúa», con la publicación ya guardada. Si falla, ella queda
      // guardada y se dice qué nombre no se ha podido poner.
      await artistas.guarda(offerId, kind === 'future_event', teniaArtistas);
      // P05 (A-68): «Cancelarlas y avisar» (`cancel_offer_bookings`, migración
      // 20261299801040 de la app). Si falla, lo guardado se queda y se dice.
      if (cancelaReservas) {
        const rc = await rpc('cancel_offer_bookings', { p_offer: offerId }).catch(() => null);
        if (!rc?.ok) toast(bi('Guardado, pero no hemos podido cancelar las reservas: siguen en pie.', "Saved, but we couldn't cancel the bookings: they still stand."), true);
      }
      // «¿Se repite?» (también lo que decía la foto): la regla (en un borrador o
      // programada, en pausa hasta que se publique) o las otras fechas. Si
      // falla, la publicación está hecha.
      await guardaRepite(offerId, data, data.status === 'active' && !alas, rrpp?.ids);
      // La del partido: unida a él (y el partido, marcado «Lo ponemos»).
      if (partido?.id) {
        const unida = await rpc('set_business_broadcast_offer', { p_business: BIZ.id, p_broadcast: partido.id, p_offer: offerId }).catch((e3) => ({ ok: false, error: e3.message }));
        if (unida?.ok === false) toast(friendly(unida.error), true);
      }
      // A76: la misma en los otros locales marcados (sin la serie, la
      // repetición ni los RRPP elegidos, que son de este local).
      const enOtros = tambien.length ? await publicaEnOtros(tambien, data, images) : null;
      // A71 (revisión del 3-12; como la app): si se queda en revisión, se
      // dice, no «Publicada» sin más.
      const revision = !alas && data.status === 'active' ? await textoRevisionOferta(offerId) : null;
      // Publicada sin más que contar: la confirmación con la marca de
      // «hecho» (como la app); si no, el aviso de abajo.
      // C85: algo nuevo, publicado ya y para todos: el cuadro «Publicada» (más
      // abajo). En revisión, de RRPP, una exclusiva, la del partido o con más
      // eventos de un enlace por delante, lo de siempre.
      const siguiente = partido?.id || sinIr ? null : window.KEnlaceRellena?.siguiente() || null;
      const conDialogo = !id && !sinIr && !alas && data.status === 'active' && !revision && audiencia === 'all' && !partido?.id && !siguiente;
      if (revision) toast(revision);
      else if (conDialogo) { /* el cuadro, al final */ }
      else if (!alas && data.status === 'active' && !enVivo) hechoBreve('Publicada');
      else {
        toast(alas ? bi(`Programada: se publica el ${fmtProgramada(alas)}`, `Scheduled: goes live on ${fmtProgramada(alas)}`)
          : data.status === 'active' ? I18N.t('Cambios guardados')
            : I18N.t('Guardada en borrador'));
      }
      if (enOtros?.fallan.length) {
        toast(I18N.t('No se ha podido publicar en: {names}. Publícala allí desde su panel.').replace('{names}', enOtros.fallan.join(', ')), true);
      } else if (enOtros?.van.length) {
        toast(I18N.t('También publicada en: {names}').replace('{names}', enOtros.van.join(', ')));
      }
      // Guías de temporada: lo marcado y, si ya no es para todos, fuera.
      if (!await guias.guarda(offerId)) {
        toast(I18N.t('Guardada, pero no se ha podido cambiar la guía. Prueba otra vez al editarla.'), true);
      }
      // Guardado: ya no hay nada que perder al salir.
      GUARDA = null;
      // C84: guardada de verdad la que venía de «a medias»: fuera de aquí.
      if (!id && desdeMedias) mediasBorra();
      if (sinIr) return true;
      if (conDialogo) await dialogoPublicada(offerId, data.title);
      // Varios eventos de un enlace o un texto (panel/enlace.js): el siguiente,
      // ya relleno. Lo que se editaba desde otra pantalla, de vuelta allí (C85).
      go(partido?.id ? '/panel/partidos' : (siguiente || (id && vuelta) || '/panel/publicar'));
    } catch (err) {
      // El aforo no baja de lo ya reservado o usado: la base dice cuánto es.
      const msg = String(err.message || '');
      const ocupadas = /capacity_below_reserved:(\d+)/.exec(msg);
      if (ocupadas) {
        fallo(campo('max_redemptions'), bi(`No puedes bajar el aforo a menos de ${ocupadas[1]}: ya hay ${ocupadas[1]} plazas reservadas o usadas.`,
          `You can't lower the capacity below ${ocupadas[1]}: ${ocupadas[1]} places are already reserved or used.`));
      } else if (/venue_too_far/.test(msg)) {
        fallo(campo('venue_address'), organizador ? SAp().venueTooFar : I18N.t(friendly(msg)));
      } else if (/venue_required/.test(msg)) {
        fallo(campo('venue_address'), SAp().venueRequired);
      } else if (/opening_(in_past|after_event|has_reservations|already_open)/.test(msg) && campo('reservations_open_at')) {
        fallo(campo('reservations_open_at'), I18N.t(friendly(msg)));
      } else if (/questions_locked|bad_questions|health_dpa_required/.test(msg) && $('#preguntasRow', v)) {
        fallo($('#preguntasRow', v), I18N.t(friendly(msg)));
      } else {
        $('#formErr').textContent = I18N.t(friendly(msg));
      }
    }
  };
  // Intro en un campo no publica: se decide con la barra de abajo.
  $('#form').onsubmit = (e) => e.preventDefault();

  // ── La barra: «Guardar borrador», «Publicar» y ▾ (programar, plantilla) ──
  // R1 · A-157 · C86: «Publicar» publica sin más (antes abría el menú y hacía
  // falta «Publicar ahora»); la flecha de al lado, «Más formas de publicar»,
  // abre lo de siempre: programar y guardar como plantilla.
  const fmtProgramada = (iso) => KZ.fmt(iso, TZ, LOC(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  // Un guardado a la vez: los botones de la barra se apagan mientras tanto.
  let ocupado = false;
  const ocupa = async (trabajo, boton = $('#btnPublicar', v)) => {
    if (ocupado) return;
    ocupado = true;
    const botones = $$('#barraPub button', v);
    botones.forEach((b) => { b.disabled = true; });
    // El botón que trabaja se funde en la rueda, del mismo ancho.
    boton?.classList.add('mov-ocupado');
    boton?.setAttribute('aria-busy', 'true');
    try { await trabajo(); } finally {
      ocupado = false;
      botones.forEach((b) => { b.disabled = false; });
      boton?.classList.remove('mov-ocupado');
      boton?.removeAttribute('aria-busy');
    }
  };
  const menu = $('#menuPub', v);
  const botonPub = $('#btnPublicar', v);
  const botonMas = $('#btnPubMas', v);
  const abreMenuPub = (abrir) => {
    menu.hidden = !abrir;
    botonMas.setAttribute('aria-expanded', String(abrir));
    if (abrir) $('button', menu).focus();
  };
  const pintaBarra = () => {
    $('#btnBorrador', v).textContent = enVivo ? I18N.t('Pasar a borrador') : programada ? I18N.t('Guardar') : I18N.t('Guardar borrador');
    $('#programadaTxt', v).hidden = enVivo || !programada;
    if (programada) $('#programadaCuando', v).textContent = bi(`Se publica el ${fmtProgramada(programada)}`, `Goes live on ${fmtProgramada(programada)}`);
    // En vivo, «Guardar cambios» y sin flecha (ni programar ni plantilla
    // desde aquí, como antes). Programada, «Publicar ahora»: «Guardar» deja
    // la hora puesta.
    botonMas.hidden = enVivo;
    if (enVivo) {
      botonPub.textContent = I18N.t('Guardar cambios');
      if (!menu.hidden) abreMenuPub(false);
    } else {
      botonPub.textContent = programada ? I18N.t('Publicar ahora') : I18N.t('Publicar');
      $('#pubProgramar', v).textContent = programada ? I18N.t('Cambiar la hora…') : I18N.t('Programar…');
    }
    $('.pub-grupo', v).classList.toggle('con-flecha', !enVivo);
    requestAnimationFrame(() => apilaBarra());
  };
  // Si la palabra más larga de un botón no cabe entera en su mitad
  // («Veröffentlichen ▾» en alemán con la letra grande en un móvil), los dos
  // van uno encima del otro, a lo ancho: nunca una palabra partida (la misma
  // regla que la app, §4zzz-pubfacil).
  const apilaBarra = () => {
    const caja = $('.barra-botones', v);
    if (!caja) return;
    caja.classList.remove('apilados');
    const cabe = [$('#btnBorrador', v), botonPub].every((b) => {
      const txt = (b.textContent || '').trim();
      const larga = txt.split(/\s+/).reduce((a, w) => (w.length > a.length ? w : a), '');
      const m = document.createElement('span');
      m.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;hyphens:none';
      m.textContent = larga;
      b.appendChild(m);
      const ancho = m.getBoundingClientRect().width;
      m.remove();
      const cs = getComputedStyle(b);
      return ancho <= b.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + 0.5;
    });
    caja.classList.toggle('apilados', !cabe);
  };
  if (window.ResizeObserver) new ResizeObserver(() => apilaBarra()).observe($('#barraPub', v));
  $('#btnBorrador', v).onclick = (e) => ocupa(() => (programada && !enVivo
    ? guarda({ publicar: true, alas: programada })
    : guarda({ publicar: false })), e.currentTarget);
  botonPub.onclick = () => { abreMenuPub(false); ocupa(() => guarda({ publicar: true })); };
  botonMas.onclick = () => abreMenuPub(menu.hidden);
  $('#pubPlantilla', v).onclick = () => { abreMenuPub(false); $('#saveTpl', v).click(); };
  $('#pubProgramar', v).onclick = async () => {
    abreMenuPub(false);
    const r = await modal({
      title: I18N.t('Programar publicación'),
      intro: esc(I18N.t('Se guarda en borrador y se publica sola a esa hora.')),
      fields: [{ name: 'cuando', label: I18N.t('Día y hora'), type: 'datetime-local', required: true, value: toLocalInput(programada || new Date(Date.now() + 36e5).toISOString()) }],
      submit: I18N.t('Programar'),
    });
    if (!r?.cuando) return;
    const alas = fromLocalInput(r.cuando);
    if (!alas || new Date(alas) <= new Date()) { toast(I18N.t('La hora de publicación tiene que ser futura.'), true); return; }
    if (new Date(alas) > Date.now() + 60 * 864e5) { toast(I18N.t('Se puede dejar programada como mucho a 60 días.'), true); return; }
    programada = alas;
    pintaBarra();
    ocupa(() => guarda({ publicar: true, alas }));
  };
  $('#quitaProg', v).onclick = () => { programada = null; pintaBarra(); };
  // El menú se cierra con Escape o al tocar fuera.
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { abreMenuPub(false); botonMas.focus(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const items = $$('button', menu);
      const i = items.indexOf(document.activeElement);
      items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
    }
  });
  document.addEventListener('click', (e) => { if (!menu.hidden && !e.target.closest('.pub-grupo')) abreMenuPub(false); });

  renderPhotos();
  pintaLugar();
  pintaEntradas();
  pintaTipo();
  syncKind();
  syncDiscount();
  syncNinos();
  syncParaIr();
  pintaEstilo();
  pintaBarra();
  pintaFinAuto();
  // La del partido vuelve a «Partidos que pones».
  if (partido?.id) { const atras = $('.page-head a.btn', v); if (atras) atras.setAttribute('href', '/panel/partidos'); }
  // Desde «Primeros pasos»: ya rellena con la primera de su gremio.
  if (!id && /[?&]idea=1\b/.test(location.search) && ideas.length) aplicarIdea(ideas[0]);
  // Desde «Antes de cerrar» la primera vez: con esa idea (aunque su gremio
  // no la tenga).
  if (!id && /[?&]idea=before_closing\b/.test(location.search)) {
    const IDEAS = window.KLENDAR_IDEAS || { general: [], bySlug: {} };
    const idea = ideas.find((t) => t.beforeClosing)
      || Object.values(IDEAS.bySlug).flat().find((t) => t.beforeClosing);
    if (idea) aplicarIdea(idea);
  }

  // ── Cambios sin guardar: se pregunta al salir (y al cerrar la pestaña) ───
  const estado = () => JSON.stringify([[...new FormData($('#form')).entries()], images, estilo, lugar.punto, kind, programada, artistas.lista()]);
  const foto = estado();
  GUARDA = { sucia: () => v.isConnected && estado() !== foto };
  // C84: algo nuevo, al salir con cambios: «Guardar borrador» (en la base si
  // se puede; si no, a medias en este navegador), «Salir sin guardar» o
  // «Seguir editando». Lo que ya existe pregunta lo de siempre.
  if (!id) {
    GUARDA.preguntaSalir = async () => {
      let como = null;
      let sale = false;
      const abierto = modal({
        title: I18N.t('¿Salir sin guardar?'),
        intro: esc(I18N.t('Hay cambios que todavía no has guardado.')),
        submit: I18N.t('Guardar borrador'),
        cancel: I18N.t('Seguir editando'),
        // Mientras se guarda, el cuadro sigue abierto (con la aguja).
        enviar: async () => {
          if (await guarda({ publicar: false, sinIr: true })) { como = 'base'; return null; }
          if (mediasGuarda()) { como = 'medias'; return null; }
          return I18N.t('No se ha podido guardar en este navegador.');
        },
      });
      const d = $('#modal');
      const pie = $('.foot', d);
      const salir = document.createElement('button');
      salir.type = 'button';
      salir.className = 'btn bad';
      salir.textContent = I18N.t('Salir sin guardar');
      salir.onclick = () => { sale = true; $('[data-cancel]', d).click(); };
      pie.insertBefore(salir, $('[data-cancel]', d));
      pie.classList.add('tres');
      const r = await abierto;
      if (sale) return true;
      if (!r) return false;
      if (como === 'medias') toast(I18N.t('Guardado a medias en este navegador. Te lo ofrecemos la próxima vez que publiques algo.'));
      return true;
    };
  }
  // C84: «Tienes un borrador a medias» al abrir algo nuevo (no la del partido).
  const mediasAhora = !id && !partido?.id ? mediasLee() : null;
  if (mediasAhora) {
    const caja = $('#mediasCaja', v);
    const cuando = KZ.fmt(mediasAhora.at, TZ, LOC(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const linea = mediasAhora.title
      ? I18N.t('«{titulo}», guardado el {date}').replace('{titulo}', mediasAhora.title).replace('{date}', cuando)
      : I18N.t('Sin título, guardado el {date}').replace('{date}', cuando);
    caja.innerHTML = `<section class="card alta-borrador medias-caja" aria-labelledby="mediasT">
      <h2 id="mediasT">${esc(I18N.t('Tienes un borrador a medias'))}</h2>
      <p class="muted" translate="no">${esc(linea)}</p>
      <p class="acciones"><button type="button" class="btn primary" data-medias-seguir>${esc(I18N.t('Seguir con él'))}</button>
        <button type="button" class="btn ghost" data-medias-descartar>${esc(I18N.t('Descartar'))}</button></p></section>`;
    $('[data-medias-seguir]', caja).onclick = () => {
      aplicaCaptura(mediasAhora);
      desdeMedias = true;
      caja.innerHTML = '';
      campo('title')?.focus();
    };
    $('[data-medias-descartar]', caja).onclick = () => {
      mediasBorra();
      caja.innerHTML = '';
      campo('title')?.focus();
      toast(I18N.t('Borrador a medias descartado'));
    };
  }
}

/** Un texto de una idea por gremio (panel/ideas.js) en el idioma del panel:
 * `campo` es el español ('es', 'descEs', 'termsEs'); el inglés va al lado
 * (`en`, `descEn`, `termsEn`) y los otros seis en `tr` (tool/ideas_idiomas.json
 * de la app; los 8, como en la app). null si la idea no lo tiene. */
function textoIdea(t, campo) {
  if (!t[campo]) return null;
  if (I18N.lang === 'es') return t[campo];
  if (I18N.lang === 'en') return t[campo === 'es' ? 'en' : campo.replace(/Es$/, 'En')] || t[campo];
  return t.tr?.[I18N.lang]?.[campo] || I18N.t(t[campo]);
}

// ── Calendario ──────────────────────────────────────────────────────────────
// El mes con lo que tiene el negocio (puntos como en Explorar: eventos en
// coral, ofertas en ámbar) y, al lado (debajo en el móvil), lo del día
// elegido con la misma fila que la agenda de la web, su estado y «Crear este
// día». Todo en la hora del local. /panel/calendario/AAAA-MM-DD abre ese día.
// Cuenta todo lo que no está archivado: también borradores y programadas
// (el negocio planifica con ellas), cada una con su etiqueta.
const dosCifras = (n) => String(n).padStart(2, '0');
const sumaMes = (mes, n) => { const [y, m] = mes.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return `${d.getUTCFullYear()}-${dosCifras(d.getUTCMonth() + 1)}`; };
const inicioPub = (o) => (o.kind === 'flash_offer' ? o.redeem_start_at : o.event_at);
const finPub = (o) => (o.kind === 'flash_offer' ? o.redeem_end_at : o.event_end_at);
/** Un día ISO más [n] días. */
const sumaDia = (iso, n) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n)).toISOString().slice(0, 10);
/** Los días (en la hora del local) en que está una publicación: del de inicio
 * al de fin (sin contar un fin a las 00:00 justas), como mucho 62. Sin fin,
 * el de inicio (revisión 3-12, A83; antes, solo el de inicio). Como la app. */
function diasPub(o) {
  const ini = inicioPub(o);
  if (!ini) return [];
  const primero = KZ.dia(ini, TZ);
  const fin = finPub(o);
  if (!fin || new Date(fin) <= new Date(ini)) return [primero];
  const ultimo = KZ.dia(new Date(new Date(fin).getTime() - 1).toISOString(), TZ);
  const out = [];
  for (let d = primero; d <= ultimo && out.length < 63; d = sumaDia(d, 1)) out.push(d);
  return out;
}
/** Las próximas de «Cada semana» de un mes que aún no están creadas (A83):
 * las reglas encendidas, sus días, desde ahora y hasta su «Hasta», sin los
 * días en que ya hay una de su serie. [{ dia, hora, regla }]. Como la app. */
function previstasMes(mes, reglas, series, porDia) {
  const [y, m] = mes.split('-').map(Number);
  const diasMes = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const ahora = Date.now();
  const out = [];
  for (const r of reglas || []) {
    if (r.is_active === false) continue;
    const serie = (series || []).find((s) => s.id === r.series_id);
    const ids = new Set(serie?.offer_ids || []);
    const hora = String(r.start_time || '00:00').slice(0, 5);
    for (let d = 1; d <= diasMes; d++) {
      const iso = `${mes}-${dosCifras(d)}`;
      if (!(r.weekdays || []).includes(new Date(`${iso}T12:00:00Z`).getUTCDay())) continue;
      if (r.ends_on && iso > r.ends_on) continue;
      if (new Date(fromLocalInput(`${iso}T${hora}`)).getTime() <= ahora) continue;
      if ((porDia.get(iso) || []).some((o) => ids.has(o.id) && KZ.dia(inicioPub(o), TZ) === iso)) continue;
      out.push({ dia: iso, hora, regla: r });
    }
  }
  return out.sort((a, b) => `${a.dia}${a.hora}`.localeCompare(`${b.dia}${b.hora}`));
}

PAGES.calendario = async (v, param) => {
  const hoy = KZ.hoy(TZ);
  let dia = /^\d{4}-\d{2}-\d{2}$/.test(param || '') ? param : hoy;
  let mes = dia.slice(0, 7);
  // Mes a mes: lo que empieza en el mes que se ve (sin archivadas), y se
  // guarda por si se vuelve a él. Antes se pedían todas las publicaciones.
  const porDia = new Map();
  const meses = new Set();
  const cargaMes = async (m) => {
    if (meses.has(m)) return;
    const [y, mm] = m.split('-').map(Number);
    const ultimo = new Date(Date.UTC(y, mm, 0)).getUTCDate();
    // Desde 30 días antes: lo que empezó el mes anterior y sigue en este
    // también sale (A83; la base da hasta 62 días).
    const filas = (await rpc('my_business_offers_range', { p_business: BIZ.id, p_from: sumaDia(`${m}-01`, -30), p_to: `${m}-${dosCifras(ultimo)}` })) || [];
    meses.add(m);
    for (const o of filas) {
      for (const d of diasPub(o)) {
        if (!porDia.has(d)) porDia.set(d, []);
        if (!porDia.get(d).some((x) => x.id === o.id)) porDia.get(d).push(o);
      }
    }
    for (const l of porDia.values()) l.sort((a, b) => String(inicioPub(a)).localeCompare(String(inicioPub(b))));
  };
  // «Lo siguiente: …» cuando el día elegido no tiene nada.
  const siguientes = new Map();
  const siguienteDe = async (d) => {
    if (!siguientes.has(d)) siguientes.set(d, await rpc('my_business_offer_next_day', { p_business: BIZ.id, p_after: d }).catch(() => null));
    return siguientes.get(d);
  };
  // «Días cerrados» (revisión 3-12, A74): tachados en el mes y, en el día elegido, «no se verá».
  // Lo que se repite (A83): sus reglas y series, para las próximas en gris.
  const [, , cierres, reglasCal, seriesCal] = await Promise.all([cargaMes(mes), portadaNegocio(), cierresDe(),
    gestiona() ? rpc('my_offer_rules', { p_business: BIZ.id }).catch(() => []) : [],
    gestiona() ? rpc('my_business_series', { p_business: BIZ.id }).catch(() => []) : []]);
  const loc = LOC();
  const largo = (iso) => KZ.fmt(`${iso}T12:00:00Z`, 'UTC', loc, { weekday: 'long', day: 'numeric', month: 'long' });
  const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const rel = (iso) => (iso === hoy ? I18N.t('Hoy') : iso === KZ.hoy(TZ, 1) ? I18N.t('Mañana') : '');
  const semana = [...Array(7)].map((_, i) => KZ.fmt(`2026-10-${dosCifras(5 + i)}T12:00:00Z`, 'UTC', loc, { weekday: 'short' }).replace('.', ''));
  const cuantas = (n) => bi(n === 1 ? '1 publicación' : `${fmtNum(n)} publicaciones`, n === 1 ? '1 publication' : `${fmtNum(n)} publications`);

  // «Hoy» va en la cabecera del mes (uno solo, como Explorar y «Tu cuenta»).
  v.innerHTML = `
    <div class="page-head"><h1>Calendario</h1></div>
    <div class="calendario tjv" id="cal"></div>`;
  const hoyMes = hoy.slice(0, 7);

  const pinta = async (enfocar) => {
    await cargaMes(mes);
    const [y, m] = mes.split('-').map(Number);
    const diasMes = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const hueco = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // lunes = 0
    const titulo = mayus(KZ.fmt(`${mes}-15T12:00:00Z`, 'UTC', loc, { month: 'long', year: 'numeric' }));
    const celdas = [];
    const previstas = previstasMes(mes, reglasCal, seriesCal, porDia);
    const diasPrevistos = new Set(previstas.map((p) => p.dia));
    for (let i = 0; i < hueco; i++) celdas.push('<span class="cal-dia vacio-dia" aria-hidden="true"></span>');
    for (let d = 1; d <= diasMes; d++) {
      const iso = `${mes}-${dosCifras(d)}`;
      const lista = porDia.get(iso) || [];
      const ev = lista.some((o) => o.kind !== 'flash_offer');
      const fl = lista.some((o) => o.kind === 'flash_offer');
      const prev = diasPrevistos.has(iso);
      const puntos = lista.length || prev ? `<span class="cal-puntos" aria-hidden="true">${ev ? '<i class="pe"></i>' : ''}${fl ? '<i class="pf"></i>' : ''}${prev ? '<i class="pr"></i>' : ''}</span>` : '';
      const cerrado = cerradoEl(iso, cierres) === 'cierre';
      const cls = `cal-dia${iso === hoy ? ' hoy' : ''}${iso === dia ? ' sel' : ''}${iso < hoy ? ' pasado' : ''}${cerrado ? ' cerrado' : ''}`;
      const etiqueta = `${largo(iso)}${cerrado ? `, ${I18N.t('Cerrado').toLowerCase()}` : ''}: ${lista.length ? cuantas(lista.length) : bi('nada', 'nothing')}${prev ? `, ${I18N.t('se repite algo')}` : ''}`;
      celdas.push(`<a class="${cls}" href="/panel/calendario/${iso}" data-dia="${iso}" aria-label="${esc(etiqueta)}"${iso === dia ? ' aria-current="date"' : ''}>${d}${puntos}</a>`);
    }
    const delDia = porDia.get(dia) || [];
    const previstasDia = dia.slice(0, 7) === mes ? previstas.filter((p) => p.dia === dia) : [];
    const proximo = delDia.length || previstasDia.length ? null : await siguienteDe(dia);
    // «Publicar este día»: «¿Qué quieres publicar?» con ese día ya puesto
    // (Iván, 30-11; antes, solo «Oferta este día» y «Evento este día»). Las
    // mismas reglas de qué sale que en Publicar (`herrCrearHtml`).
    // Rechazado: no se publica (A77). Ese día cerrado: la línea, encima (A74).
    const crear = gestiona() && BIZ.verification_status !== 'rejected' ? `${lineaCerrado(cerradoEl(dia, cierres))}<div class="actions cal-crear">
        <button type="button" class="btn sm" id="calPublicar" aria-haspopup="dialog">${icono('mas')}${esc(I18N.t('Publicar este día'))}</button></div>` : '';
    // La cabecera del mes, la misma en toda la web (/assets/mes-selector.js):
    // ‹ el mes ▾ (Hoy) ›. El título abre «Cambiar de mes» (cualquier mes y
    // año) y «Hoy» sale si no se ve hoy.
    const cabecera = window.KL_MES.cabecera({
      id: 'calTitulo', pre: 'cal', mes, hoyMes, loc, titulo,
      ant: { boton: true }, sig: { boton: true },
      hoy: dia !== hoy || mes !== hoyMes ? { boton: true } : null,
      textos: { cambiar: I18N.t('Cambiar de mes'), anioAnt: I18N.t('Año anterior'), anioSig: I18N.t('Año siguiente'), cerrar: I18N.t('Cerrar'),
        ant: I18N.t('Mes anterior'), sig: I18N.t('Mes siguiente'), hoy: I18N.t('Hoy'), volverHoy: I18N.t('Volver a hoy') },
      iconos: { ant: svg('izq', 22), sig: svg('der', 22) },
    });
    $('#cal', v).innerHTML = `
      <section class="cal-mes" aria-labelledby="calTitulo" data-mes-zona>
        ${cabecera}
        <div class="cal-rejilla" data-mes-rejilla>
          ${semana.map((w) => `<span class="cal-sem" aria-hidden="true">${esc(w)}</span>`).join('')}
          ${celdas.join('')}
        </div>
        <p class="cal-leyenda"><span><i class="pe"></i>${esc(I18N.t('Eventos'))}</span><span><i class="pf"></i>${esc(I18N.t('Ofertas'))}</span>${previstas.length ? `<span><i class="pr"></i>${esc(I18N.t('Se repite'))}</span>` : ''}</p>
      </section>
      <section class="cal-lista" id="calDia" aria-labelledby="diaTitulo">
        <div class="cal-lista-cab">
          <h2 id="diaTitulo" tabindex="-1">${esc(rel(dia) ? `${rel(dia)} · ${largo(dia)}` : mayus(largo(dia)))}</h2>
          <span class="muted">${esc(cuantas(delDia.length))}</span>
        </div>
        ${delDia.length ? `<div class="tj-filas">${delDia.map((o) => `<div class="cal-item">${tarjetaPanel(o, { forma: 'fila', h: 'h3', href: hrefPub(o) })}<p class="cal-item-estado">${estadoPub(o) === 'activa' ? '' : etiquetaEstado(o)}</p></div>`).join('')}</div>` : ''}
        ${previstasDia.length ? `<div class="cal-previstas">${previstasDia.map((p) => `<a class="card cal-prevista" href="/panel/series">${ms('event_repeat')}<span><b>${esc(p.regla.title || '')}</b><small class="muted">${esc(I18N.t('Saldrá sola a las {time} · cada semana').replace('{time}', p.hora))}</small></span></a>`).join('')}</div>` : ''}
        ${delDia.length || previstasDia.length ? ''
          : `<p class="muted cal-nada">${esc(I18N.t(dia < hoy ? 'Ese día no tuviste nada publicado.' : 'Aún no tienes nada para ese día.'))}${proximo ? `<br><a href="/panel/calendario/${proximo}" data-dia="${proximo}">${esc(bi(`Lo siguiente: ${rel(proximo) || largo(proximo)}`, `Next up: ${rel(proximo) || largo(proximo)}`))} →</a>` : ''}</p>`}
        ${dia >= hoy ? crear : ''}
      </section>`;
    I18N.translate($('#cal', v));
    activaVideos($('#cal', v));
    $$('[data-dia]', v).forEach((a) => {
      a.onclick = (e) => {
        e.preventDefault();
        dia = a.dataset.dia;
        mes = dia.slice(0, 7);
        // Sin «hashchange»: no se vuelve a pedir nada, pero el enlace vale.
        history.replaceState(null, '', `/panel/calendario/${dia}${location.search}`);
        pinta('dia').catch((e) => toast(friendly(e.message), true));
      };
    });
    $$('[data-mes]', v).forEach((b) => {
      b.onclick = () => {
        b.disabled = true;
        mes = sumaMes(mes, Number(b.dataset.mes));
        pinta().catch((e) => { toast(friendly(e.message), true); b.disabled = false; });
      };
    });
    const vaHoy = $('[data-mes-hoy]', v);
    if (vaHoy) vaHoy.onclick = () => { dia = hoy; mes = hoyMes; history.replaceState(null, '', `/panel/calendario/${dia}${location.search}`); pinta('dia').catch((e) => toast(friendly(e.message), true)); };
    const publicar = $('#calPublicar', v);
    if (publicar) {
      publicar.onclick = () => herrPublicarDia(dia, rel(dia) ? `${rel(dia)} · ${largo(dia)}` : mayus(largo(dia)), publicar)
        .catch((e) => toast(friendly(e.message), true));
    }
    // El título (elegir un mes), deslizar y, tras cambiar de mes, el foco
    // (en la flecha o en el título) y el anuncio: los pone la cabecera.
    window.KL_MES.monta($('[data-mes-cab]', v), { ir: (m) => { mes = m; pinta().catch((e) => toast(friendly(e.message), true)); } });
    // Tras elegir un día, el foco va a su lista (en el móvil está debajo).
    if (enfocar === 'dia') {
      const h = $('#diaTitulo', v);
      h.focus({ preventScroll: true });
      if (window.matchMedia('(max-width: 900px)').matches) h.scrollIntoView({ block: 'start', behavior: scrollSuave() });
    }
  };
  await pinta();
};

// ── Antes de cerrar ─────────────────────────────────────────────────────────
// Lo que sobra del día, con descuento y pagando en el local (migración
// 20261121100000). La primera vez, el formulario con la idea «Antes de
// cerrar»; después, en dos toques con lo de la última vez ya puesto
// (cambiar las bolsas o la hora es opcional). Y el recordatorio diario,
// apagado de serie. Lo mismo que la hoja de «Mi negocio» en la app.
PAGES['antes-de-cerrar'] = async (v) => {
  let s = await rpc('before_closing_setup', { p_business: BIZ.id });
  ANTES = s;
  if (!s?.last) {
    go('/panel/publicaciones/nueva-flash?idea=before_closing', true);
    return;
  }
  const u = s.last;
  const hora = (iso) => new Date(iso).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit', timeZone: TZ });
  const hhmm = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ });
  const bolsasTxt = (n) => bi(n === 1 ? '1 bolsa' : `${n} bolsas`, n === 1 ? '1 bag' : `${n} bags`);
  const quedanTxt = (n) => (n === 0 ? bi('Agotado', 'Sold out') : bi(n === 1 ? 'Queda 1 bolsa' : `Quedan ${n} bolsas`, n === 1 ? '1 bag left' : `${n} bags left`));
  const trato = u.discount ? I18N.t(etiquetaDescuento(u.discount)) : (u.price_cents != null ? fmtMoney(u.price_cents, u.currency) : '');
  let bolsas = Math.max(1, Math.min(500, u.seats || 6));
  const ventana = () => (s.window.at_close
    ? bi(`De ${hora(s.window.from)} al cierre (${hora(s.window.until)})`, `From ${hora(s.window.from)} until closing (${hora(s.window.until)})`)
    : bi(`De ${hora(s.window.from)} a ${hora(s.window.until)}`, `From ${hora(s.window.from)} to ${hora(s.window.until)}`));
  v.innerHTML = `
    <div class="page-head"><h1>Antes de cerrar</h1></div>
    <p class="muted" style="margin:-6px 0 14px">${esc(bi('Lo que te ha sobrado hoy, con lo de la última vez ya puesto. Se paga en el local.',
      'What you have left today, with last time’s details already filled in. People pay at the venue.'))}</p>
    ${s.closed_today && s.can_publish ? `<div class="card" id="antesCerrado">
      <b>${esc(bi('Hoy tu local sale cerrado en Klendar. ¿Abres hoy?', 'Today your place shows as closed on Klendar. Are you open today?'))}</b>
      <p class="hint" style="margin:4px 0 10px">${esc(s.closed_today === 'closure'
    ? bi('Hoy está en «Días cerrados»: mientras siga así, no se ve nada de tu local.', 'Today is in “Closed days”: while it stays that way, nothing from your place is shown.')
    : bi('Tu horario no tiene horas hoy: se publica igual, pero la ficha dice «Cerrado».', 'Your opening hours have nothing for today: it’s posted anyway, but your page says “Closed”.'))}</p>
      <div class="acciones-fila" style="display:flex;gap:8px;flex-wrap:wrap">
        <a class="btn" href="${s.closed_today === 'closure' ? '/panel/cerrados' : '/panel/ficha/horario'}">${esc(bi('Sí, abro hoy', 'Yes, I’m open today'))}</a>
        <button class="btn" type="button" id="antesSigue">${esc(bi('Seguir igualmente', 'Continue anyway'))}</button>
      </div>
    </div>` : ''}
    ${s.live ? `<div class="scan-result warn">${icono('info')}${esc(bi(`Ya tienes una publicada: ${quedanTxt(s.live.seats_left ?? 0).toLowerCase()}, hasta las ${hora(s.live.until)}.`,
      `You already have one live: ${quedanTxt(s.live.seats_left ?? 0)}, until ${hora(s.live.until)}.`))}</div>` : ''}
    <div class="card antes">
      <div class="antes-ultima">
        ${u.image ? `<img src="${esc(KFotos.mini(u.image))}" data-original="${esc(u.image)}" alt="" loading="lazy">` : `<span class="antes-ic">${svg('bolsa', 26)}</span>`}
        <div><b>${esc(u.title)}</b>${trato ? `<span class="antes-trato">${esc(trato)}</span>` : ''}${u.terms ? `<small class="muted">${esc(u.terms)}</small>` : ''}</div>
      </div>
      <div class="contador-f antes-fila"><span class="dz-etq" id="bolsasEtq">${esc(bi('Bolsas', 'Bags'))}</span>
        <div class="contador" role="group" aria-labelledby="bolsasEtq">
          <button class="contador-b" type="button" data-bolsas="-1" aria-label="${esc(bi('Una bolsa menos', 'One bag fewer'))}" ${bolsas <= 1 ? 'disabled' : ''}>−</button>
          <output id="bolsas" class="contador-v" aria-live="polite">${esc(bolsasTxt(bolsas))}</output>
          <button class="contador-b" type="button" data-bolsas="1" aria-label="${esc(bi('Una bolsa más', 'One more bag'))}" ${bolsas >= 500 ? 'disabled' : ''}>+</button>
        </div>
      </div>
      <label class="f"><span>${esc(bi('Recogida desde', 'Pick-up from'))}</span><input type="time" id="desde" value="${esc(hhmm(s.window.from))}"></label>
      <p class="hint" id="ventana">${esc(ventana())}</p>
      <button class="btn primary grande" type="button" id="publicaAntes">${esc(I18N.t('Publicar'))}</button>
      <p style="margin:10px 0 0;text-align:center"><a class="link" href="/panel/publicaciones/nueva-flash?from=${esc(u.id)}">${esc(bi('Cambiar más cosas', 'Change more details'))}</a></p>
    </div>
    <div class="card"><h2>${esc(bi('Recordármelo cada día', 'Remind me every day'))}</h2>
      <label class="opcion"><input type="checkbox" id="recOn" ${s.reminder_at ? 'checked' : ''}><span id="recTxt"></span></label>
      <label class="f" style="max-width:200px"><span>${esc(bi('Hora', 'Time'))}</span><input type="time" id="recHora" min="06:00" max="23:00" value="${esc(s.reminder_at || u.from_time || '20:00')}"></label>
      <p class="hint">${esc(bi('Llega a quien puede publicar (propietario y encargados), si ese día no está cerrado y aún no has publicado la de hoy.',
        'It goes to whoever can post (owner and managers), unless you’re closed that day or have already posted today’s.'))}</p>
    </div>`;
  const pintaRec = () => {
    $('#recTxt', v).textContent = s.reminder_at
      ? bi(`A las ${s.reminder_at}: «¿Te ha sobrado algo hoy?»`, `At ${s.reminder_at}: “Anything left over today?”`)
      : bi('Apagado. Te avisamos a la hora que elijas.', 'Off. We’ll remind you at the time you choose.');
  };
  pintaRec();
  // «Seguir igualmente»: fuera el aviso de cerrado (revisión 3-12, A75; como el Menú del día).
  const sigue = $('#antesSigue', v);
  if (sigue) sigue.onclick = () => { $('#antesCerrado', v).hidden = true; };
  $$('[data-bolsas]', v).forEach((b) => {
    b.onclick = () => {
      bolsas = Math.max(1, Math.min(500, bolsas + Number(b.dataset.bolsas)));
      $('#bolsas', v).textContent = bolsasTxt(bolsas);
      const [menos, mas] = $$('[data-bolsas]', v);
      menos.disabled = bolsas <= 1;
      mas.disabled = bolsas >= 500;
      if (b.disabled) (b === menos ? mas : menos).focus();
    };
  });
  $('#desde', v).onchange = async () => {
    const [h, m] = String($('#desde', v).value || '').split(':').map(Number);
    if (!Number.isFinite(h)) return;
    const [y, mo, d] = KZ.hoy(TZ).split('-').map(Number);
    const desde = KZ.instante(TZ, y, mo, d, h, m || 0);
    try {
      s = await rpc('before_closing_setup', { p_business: BIZ.id, p_from: desde.toISOString() });
      $('#ventana', v).textContent = ventana();
    } catch (e) { toast(friendly(e.message), true); }
  };
  $('#publicaAntes', v).onclick = async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    try {
      const r = await rpc('publish_before_closing', { p_business: BIZ.id, p_seats: bolsas, p_from: s.window.from });
      if (!r?.ok) {
        toast(r?.error === 'invalid_window' ? bi('A esa hora ya no da tiempo: elige una hora antes del cierre.',
          'It’s too late for that time: choose a time before closing.') : friendly(r?.error), true);
        return;
      }
      toast(bi('Publicada: ya sale en Descubre con el sello «Antes de cerrar».', 'Posted: it’s on Discover now with the “Before closing” badge.'));
      go('/panel/publicar');
    } catch (err) {
      toast(friendly(err.message), true);
    } finally { b.disabled = false; }
  };
  const guardaRec = async () => {
    const on = $('#recOn', v).checked;
    try {
      const r = await rpc('set_before_closing_reminder', { p_business: BIZ.id, p_at: on ? $('#recHora', v).value : null });
      if (!r?.ok) { toast(r?.error === 'invalid_time' ? bi('Elige una hora entre las 6:00 y las 23:00.', 'Choose a time between 6:00 and 23:00.') : friendly(r?.error), true); $('#recOn', v).checked = !!s.reminder_at; return; }
      s.reminder_at = r.reminder_at || null;
      pintaRec();
    } catch (err) { toast(friendly(err.message), true); }
  };
  $('#recOn', v).onchange = guardaRec;
  $('#recHora', v).onchange = () => { if ($('#recOn', v).checked) guardaRec(); };
};

// ── Validar códigos ─────────────────────────────────────────────────────────
/** Por qué no se ha podido validar un código, dicho para la puerta. Lo usan
 * el escáner y «Dar entrada» en Asistentes. */
const ERR_VALIDAR = {
  invalid_code: 'Código no válido.',
  not_authorized: 'Este código es de otro negocio.',
  // Un código tuyo o de alguien del equipo (la base, revisión 2026-10-22).
  team_code: 'No puedes validar un código tuyo ni de tu equipo.',
  already_validated: 'Este código ya se usó.',
  code_expired: 'Código caducado: pide al cliente que genere otro.',
  // Anulada por quien reservó o al cancelar el evento: su plaza ya no es suya.
  code_cancelled: 'Reserva anulada: este código ya no vale.',
  sold_out: 'Aforo completo: ya han entrado todas las plazas.',
  rate_limited: 'Demasiados intentos. Espera un momento.',
  // Escaneado sin conexión y enviado tarde: la base acepta hasta 6 h
  // (`code_check_at`; decía 24 h, el límite de antes).
  scan_too_old: 'Se escaneó hace más de 6 horas: ya no se puede validar.',
  offer_cancelled: 'Esta publicación está cancelada: el código ya no vale.',
  offer_removed: 'Klendar ha retirado esta publicación: el código ya no vale.',
  business_inactive: 'Tu negocio está desactivado: no se pueden validar códigos. Escríbenos a info@klendar.app.',
  account_suspended: 'Tu cuenta está suspendida: no puedes validar códigos. Si crees que es un error, escribe a info@klendar.app.',
  // Validar desde «Buscar en las listas de esta noche» (door_validate).
  not_on_list: 'Ese código no está en las listas de esta noche.',
  // Fidelizar (20261211100000): primera visita y cupón de la próxima visita.
  first_visit_used: 'Es solo para la primera visita y ya ha canjeado aquí.',
  not_started: 'Es para la próxima visita: todavía no vale.',
  // Entradas nominativas (20261241100001): solo con el QR que cambia.
  named_needs_live_qr: 'Entrada nominativa: escanea el QR de su móvil, que cambia cada 30 segundos.',
  named_qr_old: 'Es un QR de otro momento (una captura). Pide que abra Klendar.',
  named_qr_invalid: 'Este QR no es de la persona que reservó.',
  // Oferta «Sin código: solo informa» (§4zzz-sincodigo): no hay nada que validar.
  no_code: 'Esta oferta ya no lleva código: no hace falta validarlo.',
  // Revisión 3-12 (§4zzz-arreglos1): es para otro día (no se ha gastado) y
  // demasiados códigos que no existen seguidos (no es un «no vale»).
  not_today: 'Es para otro día.',
  too_many_bad: 'Demasiados códigos que no existen seguidos. Espera unos minutos.',
};

// ── Lo validado sin conexión (como la app; revisión 3-12, A56–A58) ──────────
// Se guarda por negocio en este navegador y se manda solo en cuanto hay red,
// estés en la pantalla que estés (antes, solo con «Validar» abierta): al
// volver la conexión y, mientras quede algo, cada minuto (un wifi sin
// internet no avisa al volver). Lo que la base no ha llegado a mirar
// (`too_many_bad`, la sesión, un fallo suyo o de la red) se queda en la cola;
// lo que rechaza (ya usado, caducado, de otro día…) sale y se avisa.
const COLA_PREFIJO = 'klendar.cola.';
const leeCola = (biz) => { try { return JSON.parse(localStorage.getItem(COLA_PREFIJO + biz) || '[]'); } catch { return []; } };
const guardaCola = (biz, c) => {
  try { if (c.length) localStorage.setItem(COLA_PREFIJO + biz, JSON.stringify(c)); else localStorage.removeItem(COLA_PREFIJO + biz); } catch { /* sin espacio */ }
};
/** Los negocios con algo guardado en este navegador. */
function colasGuardadas() {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(COLA_PREFIJO)) out.push(k.slice(COLA_PREFIJO.length));
    }
  } catch { /* sin almacenamiento */ }
  return out;
}
const pendientesSinRed = () => colasGuardadas().reduce((n, b) => n + leeCola(b).length, 0);
const COLA_REINTENTA = new Set(['too_many_bad', 'rate_limited', 'not_authenticated']);
/** Manda lo guardado de todos tus locales, uno detrás de otro. */
async function enviaColas() {
  if (window.KL_COLA_ENVIANDO || !navigator.onLine || !pendientesSinRed()) return;
  window.KL_COLA_ENVIANDO = true;
  let ok = 0; let mal = 0; let espera = false;
  const rechazados = [];
  // Leídos sin red por quien ya no está en el equipo (P07, A-85): como la app,
  // `team_offline_rejected` avisa a quien gestiona si salió hace poco (la base
  // decide; sin P07 o con el tope, nada). Revisión general 3, P-8.
  const fuera = [];
  try {
    for (const biz of colasGuardadas()) {
      const c = leeCola(biz);
      const quedan = [];
      for (const item of c) {
        if (espera) { quedan.push(item); continue; }
        try {
          // Con la hora del escaneo: la base lo acepta si valía entonces (hasta
          // 6 h antes). Las entradas viejas, sin hora, van como siempre.
          // Con `p_any_day`: ya entró por la puerta; si era de otro día, se
          // gasta igual (si no, volvía a valer ese día; P05, A-86). Una base
          // sin él (antes de 20261297100000), sin él.
          const r = item.at
            ? await rpc('validate_redemption', { p_code: item.code, p_scanned_at: item.at, p_any_day: true }).catch((e) => {
              if (/could not find the function|p_any_day/i.test(e.message || '')) {
                return rpc('validate_redemption', { p_code: item.code, p_scanned_at: item.at });
              }
              throw e;
            })
            : await rpc('validate_redemption', { p_code: item.code });
          if (r?.ok) ok++;
          else if (COLA_REINTENTA.has(r?.error)) { quedan.push(item); espera = r.error !== 'not_authenticated'; } else {
            mal++;
            // Cuál y por qué (antes solo «1 rechazado»; P05, A-86).
            rechazados.push({ code: String(item.code).split('.')[0], error: r?.error, title: r?.offer_title || r?.title || '' });
            if (r?.error === 'not_authorized') fuera.push(String(item.code).split('.')[0]);
          }
        } catch {
          // Sin red, sin internet o la base que no contesta: se queda.
          quedan.push(item);
        }
      }
      // Los que se guardaron mientras tanto, también (antes se perdían).
      const nuevos = leeCola(biz).filter((x) => !c.some((y) => y.code === x.code && y.at === x.at));
      guardaCola(biz, [...quedan, ...nuevos]);
    }
  } finally {
    window.KL_COLA_ENVIANDO = false;
  }
  if (fuera.length) rpc('team_offline_rejected', { p_codes: fuera }).catch(() => null);
  document.dispatchEvent(new CustomEvent('kl-cola'));
  if (ok || mal) {
    toast(I18N.lang === 'en' ? `Pending codes sent: ${ok} valid, ${mal} rejected.`
      : I18N.t(`Pendientes enviados: ${ok} validados, ${mal} rechazados.`), mal > 0);
    document.dispatchEvent(new CustomEvent('kl-cola-enviada'));
    if (rechazados.length) colaRechazados(rechazados);
  }
}
/** Lo rechazado al mandar lo escaneado sin conexión: qué código, de qué y
 * por qué (P05, A-86). */
function colaRechazados(lista) {
  const cuatro = (c) => String(c || '').toUpperCase().replace(/(.{4})(?=.)/g, '$1 ');
  const html = `${lista.map((x) => `<p style="margin:0 0 10px"><b translate="no">${esc(cuatro(x.code))}</b>${x.title ? `<br><span translate="no">${esc(x.title)}</span>` : ''}<br><span class="muted">${esc(textoErrorValidar({ error: x.error }))}</span></p>`).join('')}
    <p class="muted" style="margin:0">${esc(bi('Si ya se había usado en otro móvil, avisamos al encargado y sale en «Últimos validados».',
    'If it had already been used on another phone, we tell the manager and it shows in “Recently validated”.'))}</p>`;
  modal({
    title: bi(lista.length === 1 ? '1 código rechazado' : `${lista.length} códigos rechazados`,
      lista.length === 1 ? '1 code rejected' : `${lista.length} codes rejected`),
    html, submit: 'Entendido', cancel: null,
  });
}
/** Una vez al entrar en el panel: al volver la red y cada minuto. */
/** Lo que esta cuenta dejó sin mandar al cerrar sesión (A59), otra vez en
 * su cola. Lo de hace más de un día ya no se puede validar: fuera. */
function restauraColas() {
  try {
    const clave = `klendar.colaguardada.${ME.id}`;
    const guardado = JSON.parse(localStorage.getItem(clave) || 'null');
    if (!guardado) return;
    localStorage.removeItem(clave);
    const limite = Date.now() - 86400e3;
    for (const [biz, lista] of Object.entries(guardado)) {
      const ya = leeCola(biz);
      const vuelven = (lista || []).filter((x) => x?.code && x.at && Date.parse(x.at) > limite
        && !ya.some((y) => y.code === x.code));
      if (vuelven.length) guardaCola(biz, [...ya, ...vuelven]);
    }
    if (pendientesSinRed()) localStorage.setItem('klendar.coladuena', ME.id);
  } catch { /* sin almacenamiento */ }
}
function vigilaColas() {
  if (window.KL_COLAS_VIGILADAS) return;
  window.KL_COLAS_VIGILADAS = true;
  restauraColas();
  window.addEventListener('online', () => enviaColas());
  setInterval(() => enviaColas(), 60000);
  enviaColas();
}
/** En Hoy: «3 códigos escaneados sin conexión, por comprobar» y «Comprobar
 * ahora» (como la app). Sin nada guardado, vacío. */
function pintaColaSinRed(caja) {
  if (!caja) return;
  const pinta = () => {
    if (!caja.isConnected) { document.removeEventListener('kl-cola', pinta); return; }
    const n = pendientesSinRed();
    caja.innerHTML = n ? `<div class="scan-result warn cola-hoy">${ms('cloud_off')}${esc(bi(
      n === 1 ? '1 código escaneado sin conexión, por comprobar' : `${n} códigos escaneados sin conexión, por comprobar`,
      n === 1 ? '1 code scanned offline, still to check' : `${n} codes scanned offline, still to check`))}<small>${esc(I18N.t(
      'Escaneados sin conexión. Se comprueban solos en cuanto vuelve la cobertura; si alguno no valía, se avisa al encargado.'))}</small>
      <button class="btn sm" type="button" data-cola-ya>${esc(I18N.t('Comprobar ahora'))}</button></div>` : '';
    const b = $('[data-cola-ya]', caja);
    if (b) b.onclick = () => { b.disabled = true; enviaColas(); };
  };
  document.addEventListener('kl-cola', pinta);
  pinta();
}

/** El QR de una entrada nominativa: `<código>.<ventana>.<firma>` (el código
 * de 24 cifras hex, la ventana de 30 s y la firma con la clave del QR de
 * cliente de quien reservó; migración 20261241100001). */
const NOMINATIVA_RE = /^([0-9a-f]{24})\.([0-9]{1,12})\.([0-9a-f]{12})$/;
/** Lo que se manda a la base de lo leído o tecleado: de un enlace
 * `…/r/<lo que sea>`, lo de después (con los puntos de una nominativa); y
 * fuera espacios y guiones (tecleado va en grupos: «0882 7EC7 …»). */
function codigoLeido(raw) {
  const t = String(raw || '').trim();
  const limpio = (t.includes('/r/') ? t.split('/r/').pop().split(/[?#]/)[0] : t).replace(/[\s-]/g, '');
  return NOMINATIVA_RE.test(limpio.toLowerCase()) ? limpio.toLowerCase() : limpio;
}
/** El código sin la ventana ni la firma (para lo que pide el código suelto,
 * como el importe del ticket). */
const codigoSuelto = (code) => (NOMINATIVA_RE.exec(String(code || '')) || [])[1] || code;
/** ¿Es un QR nominativo de otro momento según el reloj de aquí? (más de una
 * ventana de 30 s de diferencia: una captura). Sin conexión se rechaza ya. */
const nominativaDeOtroMomento = (code) => {
  const m = NOMINATIVA_RE.exec(String(code || ''));
  return !!m && Math.abs(Number(m[2]) - Math.floor(Date.now() / 30000)) > 1;
};

/** «Primera vez aquí» o «5.ª vez aquí» (`times_here`, contando esta). */
const ordinalEn = (n) => {
  const v = n % 100;
  return `${n}${['th', 'st', 'nd', 'rd'][(v - 20) % 10] || ['th', 'st', 'nd', 'rd'][v] || 'th'}`;
};
function vecesAqui(n) {
  const v = Number(n);
  if (!Number.isInteger(v) || v < 1) return '';
  return v === 1 ? bi('Primera vez aquí', 'First time here') : bi(`${v}.ª vez aquí`, `${ordinalEn(v)} time here`);
}
/** La foto redonda de la persona, solo si la tiene; si no, `sinFoto`. */
const fotoCliente = (url, sinFoto = '') => (/^https:\/\//.test(url || '')
  ? `<img class="cod-av" src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : sinFoto);

/** «Deshacer la validación» de un código de oferta hecha por error
 * (`undo_redemption`, migración 20261260100120): cualquiera del equipo,
 * durante 10 minutos y una vez por código. Lo mismo que en la app. */
const ERR_DESHACER = {
  undo_too_late: 'Ya no se puede deshacer: han pasado más de 10 minutos.',
  undo_once: 'Este código ya se deshizo una vez: no se puede deshacer otra.',
  already_undone: 'Ya estaba deshecha.',
  not_validated: 'Ese código no está validado.',
  undo_stamp_used: 'El sello de este canje ya está en un premio: no se puede deshacer.',
  undo_gift_used: 'El cupón que dio este canje ya se ha usado: no se puede deshacer.',
  not_found: 'No encontramos ese código en tu negocio.',
  rate_limited: 'Demasiados intentos seguidos. Espera un momento.',
};
/** ¿Se puede deshacer todavía? (`undo_until` de la base). */
const sePuedeDeshacer = (r) => !r.undone && !!r.undo_until && new Date(r.undo_until) > new Date();

/** El detalle de un validado de «Últimos validados» (como la app,
 * `RecentValidationDetail`): qué era y su título, el código, a quién, cuándo,
 * quién lo validó y el importe del ticket. Durante 24 h, «Añadir ticket» o
 * «Cambiar» (la misma caja de la lista); después, «Ya no se puede cambiar».
 * «Deshacer la validación» en sus 10 minutos y «Ver la publicación» si es de
 * una (`offer_id`, migración 20261294200000 de la app; una base de antes no
 * lo manda y no sale el botón). [recarga]: al cambiar algo, la lista. */
async function detalleValidado(r, recarga) {
  const hay = r.has_ticket === true || r.ticket_cents != null;
  const ticket = ['flash_offer', 'future_event'].includes(r.kind) && !r.undone;
  const editable = ticket && !!r.ticket_until && new Date(r.ticket_until) > new Date() && (gestiona() || !hay);
  const importe = r.ticket_cents != null ? fmtMoney(r.ticket_cents, r.currency)
    : r.estimate_cents != null ? `${bi('Estimado', 'Estimated')}: ${fmtMoney(r.estimate_cents, r.currency)}`
      : hay ? bi('Ticket apuntado', 'Receipt added') : bi('Sin apuntar', 'Not added');
  const codigo = String(r.code || '').toUpperCase().replace(/(.{4})(?=.)/g, '$1 ');
  const quien = [personaValidada(r), r.promoter_name ? bi(`Lista de ${r.promoter_name}`, `${r.promoter_name}'s list`) : ''].filter(Boolean).join(' · ');
  const linea = (k, v, nota = '') => `<div><dt>${esc(k)}</dt><dd>${esc(v)}${nota ? `<small>${esc(nota)}</small>` : ''}</dd></div>`;
  const html = `<p class="muted" style="margin:0">${esc(queValidado(r))}${etiquetaDeshecha(r)}</p>
    <dl class="det-validado">
      ${codigo ? linea(bi('Código', 'Code'), codigo) : ''}
      ${linea(bi('Persona', 'Person'), quien)}
      ${linea(bi('Cuándo', 'When'), [fmtDate(r.at), r.offline ? bi('sin conexión', 'offline') : '', r.by_hand ? bi('a mano', 'by hand') : ''].filter(Boolean).join(' · '))}
      ${Number(r.seats) > 1 && r.kind !== 'spot' ? linea(bi('Plazas', 'Places'), String(r.seats)) : ''}
      ${r.by ? linea(r.undone ? bi('Deshecha por', 'Undone by') : bi('Validado por', 'Validated by'), r.by) : ''}
      ${ticket ? linea(bi('Importe del ticket', 'Receipt total'), importe, editable ? '' : bi('Ya no se puede cambiar', 'Can no longer be changed')) : ''}
    </dl>
    ${editable ? `<div id="detTicket"><button class="btn sm" type="button" data-det-ticket>${esc(I18N.t(r.ticket_cents != null ? 'Cambiar' : 'Añadir ticket'))}</button></div>` : ''}
    ${sePuedeDeshacer(r) ? `<p class="det-boton"><button class="btn ghost" type="button" data-det-deshaz>${esc(I18N.t('Deshacer la validación'))}</button></p>` : ''}
    ${r.offer_id ? `<p class="det-boton"><a class="btn" href="/o/${encodeURIComponent(r.offer_id)}">${esc(bi('Ver la publicación', 'View publication'))}</a></p>` : ''}`;
  const abierto = modal({ title: r.title || queValidado(r), html, submit: I18N.t('Cerrar'), cancel: '' });
  const d = $('#modal');
  // El título lo escribió el negocio: no se traduce.
  $('h2', d)?.setAttribute('translate', 'no');
  const cierra = () => $('form', d)?.requestSubmit();
  const bt = $('[data-det-ticket]', d);
  if (bt) {
    bt.onclick = () => {
      const caja = $('#detTicket', d);
      cajaTicket(caja, r.code, r.ticket_cents ?? null);
      $('.ticket-in', caja)?.focus();
    };
  }
  const bd = $('[data-det-deshaz]', d);
  if (bd) {
    bd.onclick = async () => {
      cierra();
      if (await deshazValidacion(r.code)) recarga?.();
    };
  }
  await abierto;
  recarga?.();
}
/** ¿Tiene la base «Entran menos» (A35, migración 20261298600000 de la app)?
 * Se pregunta una vez con un código vacío, que no toca nada. */
let ENTRAR_MENOS = null;
function puedeEntrarMenos() {
  ENTRAR_MENOS ??= rpc('redemption_enter_part', { p_code: '', p_in: 1 })
    .then(() => true, (e) => !/Could not find the function|PGRST202/i.test(`${e?.clave || ''} ${e?.message || ''}`));
  return ENTRAR_MENOS;
}
/** «¿Cuántos entran ahora?»: de 1 a `max` (los que entran menos uno). */
async function cuantosEntran(max) {
  const texto = (n) => (n === 1 ? I18N.t('Entra 1') : I18N.t('Entran {n}').replace('{n}', n));
  const espera = modal({
    title: I18N.t('¿Cuántos entran ahora?'),
    intro: esc(I18N.t('Los demás entran después con este mismo código, sin volver a contar.')),
    fields: [{ type: 'contador', name: 'n', label: I18N.t('¿Cuántos entran ahora?'), value: max, min: 1, max }],
    submit: texto(max),
  });
  const d = $('#modal');
  const h = $('input[name=n]', d);
  const boton = $('button[type=submit]', d);
  if (h && boton) h.addEventListener('change', () => { boton.textContent = texto(Number(h.value)); });
  const r = await espera;
  const n = Number(r?.n);
  return n >= 1 && n <= max ? n : null;
}

/** Pregunta y deshace. Devuelve true si se ha deshecho. */
async function deshazValidacion(code) {
  const ok = await confirmDlg(I18N.t('¿Deshacer la validación?'),
    I18N.t('El código vuelve a valer y deja de contar en tus cifras (también el sello o el cupón que haya dado). Solo se puede una vez y durante 10 minutos.'),
    { submit: I18N.t('Deshacer') });
  if (!ok) return false;
  try {
    const r = await rpc('undo_redemption', { p_code: code });
    if (!r?.ok) { toast(ERR_DESHACER[r?.error] || friendly(r?.error), true); return false; }
    toast(r.status === 'expired'
      ? 'Validación deshecha. El código ya ha caducado: no se puede volver a usar.'
      : 'Validación deshecha: el código vuelve a valer.');
    return true;
  } catch (e) {
    toast(friendly(e.message), true);
    return false;
  }
}

/** Por qué no vale un código («Este código es de otro negocio.»). */
function textoErrorValidar(res) {
  // P07 (A-85): si es de este mismo negocio, es que ya no estás en su equipo.
  if (res.error === 'not_authorized' && BIZ && ((res.business_id && res.business_id === BIZ.id) || (res.business_name && res.business_name === BIZ.name))) {
    return I18N.t('Ya no estás en el equipo de este negocio: pide que te vuelvan a invitar.');
  }
  return I18N.t(ERR_VALIDAR[res.error] || friendly(res.error));
}

/** Debajo de «Este código es de otro negocio», en pequeño: «Es de Bar X»,
 * para poder decírselo al cliente. Es lo único que se dice de un código de un
 * local en el que no trabajas: ni la publicación, ni la persona, ni lo que hay
 * que dar (la base tampoco lo manda: migración 20261209100000). Como en la
 * app. */
const deOtroNegocio = (res) => (res.error === 'not_authorized' && res.business_name
  ? bi(`Es de ${res.business_name}`, `It's from ${res.business_name}`) : '');

/** Pasa el panel a otro de tus locales (como el selector de arriba, que
 * también lo recuerda para la próxima vez). */
function cambiaDeLocal(id) {
  const sel = $('#bizSelect');
  if (!sel || !BIZZES.some((b) => b.id === id) || BIZ?.id === id) return;
  sel.value = id;
  sel.dispatchEvent(new Event('change'));
}

/** Qué hay que dar (como `codeDealParts` en la app), en dos trozos: lo que
 * se aplica («−25 % · 3,00 €», «2x1», «Gratis», «12,00 €»; en un premio o un
 * regalo, el premio) y el precio de antes («en vez de 4,00 €»), que va
 * debajo. */
function partesDelCanje(r) {
  if (['stamp_reward', 'birthday_gift', 'visit_coupon', 'thanks_gift', 'points_prize'].includes(r.kind)) return [r.offer_title || r.reward || '', ''];
  const cur = r.currency || 'EUR';
  const pagar = r.pay_cents != null ? fmtMoney(r.pay_cents, cur) : '';
  const antes = r.compare_at_cents != null ? fmtMoney(r.compare_at_cents, cur) : '';
  const enVez = antes && antes !== pagar ? bi(`en vez de ${antes}`, `instead of ${antes}`) : '';
  const d = r.discount;
  if (!d) return [r.price_cents != null ? fmtMoney(r.price_cents, cur) : pagar, ''];
  const et = I18N.t(etiquetaDescuento(d));
  if (d.type === 'percent') return [pagar ? `${et} · ${pagar}` : et, pagar ? enVez : ''];
  if (d.type === 'fixed') return [et, enVez];
  return [et, ''];
}

/** «20:14» si es de hoy (en la hora del negocio); si no, con el día. */
function horaCodigo(iso) {
  if (!iso) return '';
  const f = new Date(iso);
  const dia = (x) => x.toLocaleDateString('en-CA', { timeZone: TZ });
  const hora = f.toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit', timeZone: TZ });
  return dia(f) === dia(new Date()) ? hora
    : `${f.toLocaleDateString(LOC(), { day: 'numeric', month: 'short', timeZone: TZ })}, ${hora}`;
}

/** Lo que hay que saber de un código en la puerta, de un vistazo aunque haya
 * varias ofertas a la vez: la publicación en grande (foto y tipo), qué hay
 * que dar (en coral, solo si vale), plazas, condiciones y quién. Igual que
 * `CodeDetailsView` en la app. `estado`: ok | ready | bad. */
function tarjetaCodigo(r, estado) {
  const ajeno = r.error === 'not_authorized';
  const regalo = r.kind === 'birthday_gift' ? bi('Regalo de cumpleaños', 'Birthday gift')
    : r.kind === 'visit_coupon' ? bi('Cupón próxima visita', 'Next-visit coupon')
      : r.kind === 'thanks_gift' ? bi('Regalo a habituales', "Regulars' gift")
        : r.kind === 'points_prize' ? bi('Premio de puntos', 'Points reward') : '';
  const tipo = r.kind === 'stamp_reward' ? I18N.t('Tarjeta de sellos')
    : regalo || (r.offer_kind === 'future_event' ? I18N.t('Evento') : r.offer_kind ? I18N.t('Oferta') : '');
  const titulo = r.kind === 'stamp_reward' && r.card_name ? bi(`Premio de «${r.card_name}»`, `Reward from “${r.card_name}”`)
    : regalo || (r.offer_title || '');
  const icono = r.kind === 'stamp_reward' ? 'loyalty' : r.kind === 'birthday_gift' ? 'cake'
    : r.kind === 'visit_coupon' ? 'redeem' : r.kind === 'thanks_gift' ? 'volunteer_activism'
      : r.kind === 'points_prize' ? 'stars' : r.offer_kind === 'future_event' ? 'event' : 'local_offer';
  const foto = r.offer_image ? `<img src="${esc(KFotos.mini(r.offer_image))}" data-original="${esc(r.offer_image)}" alt="" loading="lazy">` : `<span class="cod-ic">${ms(icono)}</span>`;
  const [dar, antes] = ajeno ? ['', ''] : partesDelCanje(r);
  const lineas = [];
  // Quién: la foto si la tiene, el nombre y cuántas veces ha venido; en una
  // entrada nominativa, además, «Nominativa» (solo vale con su QR).
  const quien = !ajeno && (r.user_name || r.named) ? `<div class="cod-quien">
      ${fotoCliente(r.customer_photo, `<span class="cod-av ph">${ms('person')}</span>`)}
      <span class="cod-quien-t"><b>${esc(r.user_name || I18N.t('Usuario de Klendar'))}</b>${[vecesAqui(r.times_here),
    r.obtained_at ? `${bi('lo consiguió', 'got it')}: ${horaCodigo(r.obtained_at)}` : ''].filter(Boolean).map((x) => `<small>${esc(x)}</small>`).join('')}</span>
      ${r.named ? `<span class="tag cod-nominativa">${esc(bi('Nominativa', 'Named'))}</span>` : ''}
    </div>` : '';
  // De otro de tus locales (validar no pide negocio: el código dice de cuál
  // es). Lo de un local ajeno ya va en el título.
  if (!ajeno && r.business_id && BIZ && r.business_id !== BIZ.id && BIZZES.some((b) => b.id === r.business_id)) {
    lineas.push(ms('storefront') + esc(bi(`Es de ${r.business_name || ''}, otro de tus locales: sale en sus «Últimos validados».`,
      `It's from ${r.business_name || ''}, another of your venues: it shows in its “Recently validated”.`))
      + ` <button class="btn sm ghost" type="button" data-otro-local="${esc(r.business_id)}">${esc(bi(`Ir a ${r.business_name || ''}`, `Go to ${r.business_name || ''}`))}</button>`);
  }
  if (r.validated_at && estado !== 'ready') {
    lineas.push(ms('check_circle') + esc(`${bi('Se validó', 'Validated')}: ${horaCodigo(r.validated_at)}${r.validated_by_name
      ? ` · ${bi('por', 'by')} ${r.validated_by_name}` : ''}`));
  }
  // Puntos (panel/puntos.js): lo que suma este canje y lo que tiene aquí.
  const puntos = !ajeno && typeof puntosPuerta === 'function' ? puntosPuerta(r) : '';
  if (puntos) lineas.push(ms('star') + esc(puntos));
  if (r.error === 'code_expired' && r.expires_at) {
    lineas.push(ms('timer_off') + esc(`${bi('Caducó', 'Expired')}: ${horaCodigo(r.expires_at)}`));
  }
  const plazas = (r.seats || 1) > 1 && !ajeno;
  // De la lista de un RRPP: bien a la vista, debajo del título.
  const nombreRrpp = r.promoter_name || I18N.t('Usuario de Klendar');
  const rrpp = !ajeno && (r.promoter_id || r.promoter_name)
    ? `<p class="cod-rrpp">${ms('person')}<span>${esc(bi(`Lista de ${nombreRrpp}`, `${nombreRrpp}'s list`))}${r.promoter_off_offer
      ? `<small>${esc(bi('fuera de su oferta', 'outside their offer'))}</small>` : ''}</span></p>` : '';
  const tipoRrpp = r.promoter_offer && !ajeno ? bi('Oferta de RRPP', 'Promoter offer') : '';
  // Con carné: «Pide el carné de estudiante», bien visible (lo comprueba el
  // local; la app no puede). Como `CardAskBanner` en la app.
  const KMc = window.KlendarMarcas;
  const docs = KMc && !ajeno && estado !== 'bad' ? KMc.documentos(r.card_requirements, I18N.lang) : '';
  const carne = docs ? `<p class="cod-carne" role="status">${icono('school')}<b>${esc(KMc.t(I18N.lang).cardAsk(docs))}</b></p>` : '';
  // «Para ir»: con +21, +25 u «Otra» (más de 18), «Comprueba la edad en la
  // puerta: +21», igual de visible (Edad 18, 9-12). Sin la migración,
  // `min_age` no llega.
  const edadPuerta = KMc && !ajeno && estado !== 'bad' && Number(r.min_age) > 18 && Number(r.min_age) <= 99 ? Number(r.min_age) : null;
  const edadP = edadPuerta ? `<p class="cod-carne" role="status">${icono('badge')}<b>${esc(KMc.t(I18N.lang).ageScan(edadPuerta))}</b></p>` : '';
  return `<div class="codigo-card ${estado}">
    <div class="cod-top">${foto}<div class="cod-cab">
      ${tipo || r.business_name ? `<span class="cod-tipo">${esc([tipo, tipoRrpp, r.business_name].filter(Boolean).join(' · '))}</span>` : ''}
      <h2 class="cod-titulo">${esc(titulo)}</h2></div></div>
    ${quien}
    ${rrpp}
    ${carne}
    ${edadP}
    ${r.first_visit && !ajeno ? `<p class="cod-linea">${ms('waving_hand')}${esc(bi('Primera visita', 'First visit'))}</p>` : ''}
    ${dar ? `<p class="cod-label">${esc(estado === 'bad' ? bi('Era para', 'It was for') : bi('Aplicar al cliente', 'Apply to the customer'))}</p>
      <p class="cod-dar">${esc(dar)}</p>
      ${antes ? `<p class="cod-antes">${esc(antes)}</p>` : ''}` : ''}
    ${r.price_kept && !ajeno ? `<p class="cod-linea">${ms('lock_clock')}${esc(bi('Se mantiene el precio de cuando lo consiguió: hoy está más caro.',
      'They keep the price from when they got it: it costs more today.'))}</p>` : ''}
    ${plazas ? `<p class="cod-plazas">${esc(r.rest != null
    // Un grupo por partes (A35): los que faltan, con el mismo código.
    ? I18N.t('Entran los que faltan: {n} de {total}').replace('{n}', r.rest).replace('{total}', r.seats)
    : bi(`Entran ${r.seats} personas`, `${r.seats} people come in`))}</p>` : ''}
    ${r.terms && !ajeno ? `<p class="cod-cond">${esc(bi('Condiciones', 'Conditions'))}: ${esc(r.terms)}</p>` : ''}
    ${lineas.map((l) => `<p class="cod-linea">${l}</p>`).join('')}
  </div>`;
}

/** De dónde sale un código validado: la publicación, una tarjeta de sellos o
 * el regalo de cumpleaños (`business_recent_validations`, `business_report`). */
const queValidado = (r) => (r.kind === 'stamp_reward'
  ? `${I18N.t('Tarjeta de sellos')}${r.detail ? ` «${r.detail}»` : ''}`
  : r.kind === 'birthday_gift' ? I18N.t('Regalo de cumpleaños')
    : r.kind === 'visit_coupon' ? bi('Cupón próxima visita', 'Next-visit coupon')
      : r.kind === 'thanks_gift' ? bi('Regalo a habituales', "Regulars' gift")
        : r.kind === 'points_prize' ? bi('Premio de puntos', 'Points reward')
        // P09 · A-89: un encargo recogido (con su «Deshacer»).
        : r.kind === 'preorder' ? bi('Encargo', 'Pre-order')
        : r.kind === 'spot' ? momentoDetalle(r)
          : I18N.t(r.kind === 'future_event' ? 'Evento' : 'Oferta'));
/** Lo dado con «Dar en el momento» (panel/momento.js): «Del momento · 2
 * sellos», «Del momento · Uso de bono» o «Del momento». */
const momentoDetalle = (r) => I18N.t(r.detail === 'stamps'
  ? (Number(r.seats) > 1 ? `Del momento · ${r.seats} sellos` : r.seats ? 'Del momento · 1 sello' : 'Del momento · Sellos')
  : r.detail === 'pass_use' ? 'Del momento · Uso de bono' : 'Del momento');
/** «sin conexión»: se escaneó sin red y se validó después, a la hora del
 * escaneo (`offline` en `business_recent_validations` y `business_report`). */
const etiquetaSinConexion = (r) => (r.offline ? ` <span class="tag dim">${esc(bi('sin conexión', 'offline'))}</span>` : '')
  // «Dar entrada» sin código (P05, A-159; `by_hand`, sin la migración no viene).
  + (r.by_hand ? ` <span class="tag dim">${esc(bi('a mano', 'by hand'))}</span>` : '');
/** Quién lo usó: su nombre, «Usuario de Klendar» sin nombre o «Cuenta
 * eliminada» si ya no tiene cuenta (el canje se queda, sin nadie detrás). */
/** «Entran 3 personas» (con más de una plaza; no en «Dar en el momento»). */
const entranTxt = (r) => (Number(r.seats) > 1 && r.kind !== 'spot'
  ? bi(`Entran ${r.seats} personas`, `Admit ${r.seats} people`) : '');
/** Quién del equipo lo validó. */
const validadoPorTxt = (quien) => bi(`Validado por ${quien}`, `Validated by ${quien}`);
/** Quién deshizo una validación (solo lo ve quien gestiona). */
const deshechaPorTxt = (quien) => bi(`Deshecha por ${quien}`, `Undone by ${quien}`);
/** «Validación deshecha», en la fila de lo deshecho. */
const etiquetaDeshecha = (r) => (r.undone ? ` <span class="tag dim">${esc(I18N.t('Validación deshecha'))}</span>` : '');
const personaValidada = (r) => (r.deleted_account ? I18N.t('Cuenta eliminada') : (r.person || I18N.t('Usuario de Klendar')));

// ── Importe del ticket y «Cuánto te ha traído Klendar» ───────────────────
// Lo que paga la persona al canjear (opcional): lo apunta cualquiera del
// equipo al validar o después en «Últimos validados», durante 24 h
// (`set_redemption_ticket`, migración 20261121100000). Igual que la app.
const ERR_TICKET = {
  invalid_amount: 'Escribe un importe, por ejemplo 12,50.',
  ticket_too_late: 'Han pasado más de 24 horas: ya no se puede cambiar.',
  not_validated: 'Ese código aún no está validado.',
  // P14 · A-160: el camarero corrige solo lo que validó él.
  not_your_validation: 'Solo puedes corregir el ticket de lo que validaste tú. Pídeselo al encargado.',
};
/** «12,50», «12.50», «12 €» → céntimos; null si no es un importe. */
const centimosTicket = (txt) => {
  const t = String(txt || '').replace(/[\s€]|EUR/gi, '').replace(',', '.');
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(t)) return null;
  const c = Math.round(parseFloat(t) * 100);
  return c > 0 && c <= 10000000 ? c : null;
};
const textoTicket = (c) => (c == null ? '' : (c / 100).toFixed(2).replace('.', I18N.lang === 'en' ? '.' : ','));
/** Euros para los totales: «1143 €». Hacia abajo, nunca hacia arriba (son
 * cifras «al menos»: 2,50 € salía «Al menos 3 €») y, por debajo de 10 €, con
 * sus céntimos si los tiene («2,50 €»). Como `wholeAmount` de la app
 * (revisión 10-11). */
const eurosEnteros = (c, cur = 'EUR') => {
  const v = c || 0;
  const conCentimos = v > 0 && v < 1000 && v % 100 !== 0;
  return (conCentimos ? v / 100 : Math.floor(v / 100)).toLocaleString(LOC(), {
    style: 'currency', currency: cur || 'EUR',
    minimumFractionDigits: conCentimos ? 2 : 0, maximumFractionDigits: conCentimos ? 2 : 0,
  });
};
/** La cifra del descuento para el campo, como la app: 20 → «20», 2.5 →
 * «2,50» (antes, «2.5» con punto al editar); «tapa» o «2ª unidad −50 %», tal
 * cual. */
const cifraDescuento = (d) => {
  const x = d?.value;
  if (x == null || x === '') return '';
  if (!['percent', 'fixed'].includes(d.type) || !/^\d+([.,]\d+)?$/.test(String(x))) return String(x);
  const n = Number(String(x).replace(',', '.'));
  if (Number.isInteger(n)) return String(n);
  const s = n.toFixed(2);
  return I18N.lang === 'en' ? s : s.replace('.', ',');
};
/** Guarda (o quita, vacío) el importe del ticket de [code]. Devuelve
 * {ok, ticket_cents} o {ok:false, error}. */
async function guardaTicket(code, texto) {
  const vacio = !String(texto || '').trim();
  const cents = vacio ? null : centimosTicket(texto);
  if (!vacio && cents == null) return { ok: false, error: 'invalid_amount' };
  try {
    return await rpc('set_redemption_ticket', { p_code: code, p_cents: cents });
  } catch (e) {
    return { ok: false, error: e.message };
  }
}
/** El campo pequeño «Importe del ticket (opcional)» bajo un código recién
 * validado. No es un paso más: se puede dejar en blanco. */
function cajaTicket(caja, code, inicial = null, frase = '') {
  caja.innerHTML = `<div class="ticket-caja">
    <label class="f"><span>${esc(I18N.t('Importe del ticket (opcional)'))}</span>
      <span class="ticket-fila"><input class="ticket-in" inputmode="decimal" autocomplete="off" placeholder="12,50" value="${esc(textoTicket(inicial))}"><span aria-hidden="true">€</span>
      <button class="btn sm" type="button">${esc(I18N.t('Guardar el importe'))}</button></span></label>
    <p class="hint ticket-msg" aria-live="polite">${esc(frase || I18N.t('Lo que ha pagado en total. Afina «Cuánto te ha traído Klendar».'))}</p></div>`;
  const input = $('.ticket-in', caja);
  const msg = $('.ticket-msg', caja);
  const guarda = async () => {
    const r = await guardaTicket(code, input.value);
    msg.classList.toggle('err', !r?.ok);
    msg.textContent = r?.ok
      ? [I18N.t(r.ticket_cents == null ? 'Importe quitado' : 'Importe guardado'),
        // Con puntos por gasto: lo que suma ahora y lo que tiene (panel/puntos.js).
        frase && typeof puntosPuerta === 'function' && r.points ? puntosPuerta(r.points) : ''].filter(Boolean).join(' · ')
      : I18N.t(ERR_TICKET[r?.error] || friendly(r?.error));
    if (r?.ok && $('#recent')) $('#recent').dispatchEvent(new Event('recargar'));
  };
  $('button', caja).onclick = guarda;
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); guarda(); } });
}

PAGES.validar = async (v) => {
  v.innerHTML = `
    <div class="page-head"><h1>Validar códigos</h1></div>
    ${bloqueado() ? `<div class="help">${esc(enPausaCierre()
    ? bi('Estás cerrado temporalmente: puedes validar los códigos y bonos que ya tiene la gente, pero no cargar bonos nuevos.', 'You’re temporarily closed: you can validate the codes and passes people already have, but not add new passes.')
    : bi('Tu negocio está bloqueado: puedes validar los códigos y bonos que ya tiene la gente, pero no cargar bonos nuevos.', 'Your business is blocked: you can validate the codes and passes people already have, but not add new passes.'))}</div>` : ''}
    ${helpBox('¿Cómo funciona?', `<p>Escanea el QR con la cámara (la del móvil o la del portátil) o escribe el código que la persona tiene debajo del QR. Cada código vale una vez: al validarlo queda marcado y el aforo baja.</p><p>Si es una reserva para varios, te decimos cuántas personas entran con ese código.</p><p>${bi('Con el <b>QR de cliente</b> de alguien ves sus bonos de tu negocio: puedes cargarle uno o descontar un uso.', 'With someone’s <b>customer QR code</b> you see their passes from your business: you can add one or use one.')}</p><p>${esc(I18N.t('Con «Dar en el momento» das sellos, un uso de un bono o algo del momento sin que el cliente enseñe nada: él escanea tu QR.'))}</p>`)}
    <!-- Escanear y «Dar en el momento»: dos botones iguales, uno al lado del
         otro (como en la app). «Pedidos de hoy», si lo usa, es una fila. -->
    <div class="scan-box">
      <div class="validar-dos">
        <button class="btn" id="camara" type="button">${ms('photo_camera')}Escanear con la cámara</button>
        <a class="btn" href="/panel/momento">${ms('volunteer_activism')}Dar en el momento</a>
      </div>
      <div id="listoEntrada"></div>
      <div class="camara" id="camara-caja" hidden><video id="video" muted playsinline></video><span class="mira" aria-hidden="true"></span></div>
      <input id="code" placeholder="Código o enlace del QR" autocomplete="off" autofocus>
      <button class="btn primary" id="go">Validar</button>
      <p class="validados-sesion muted" id="validadosSesion" hidden></p>
      <div id="result" aria-live="assertive"></div>
      <div id="cola"></div>
    </div>
    <div id="puertaRrpp"></div>
    <div class="card ultimos-validados" style="margin-top:18px"><h2 id="recientesT">Últimos validados</h2>
      <p class="muted" style="margin:0 0 10px">${esc(I18N.t('Durante 24 horas puedes apuntar o corregir el importe del ticket de cada canje.'))}</p>
      <div id="recent"></div></div>`;
  // «Pedidos de hoy» (Te aviso cuando esté listo), si está activado.
  if (typeof listoEntradaValidar === 'function') listoEntradaValidar($('#listoEntrada', v));

  // ── Sin conexión: los códigos se guardan y se validan al volver la red ──
  // (como en la app; la cola es de todo el panel: `enviaColas`).
  const pintaCola = () => {
    const c = leeCola(BIZ.id);
    const caja = $('#cola');
    if (!caja || !caja.isConnected) { document.removeEventListener('kl-cola', pintaCola); return; }
    caja.innerHTML = c.length ? `<div class="scan-result warn">${ms('cloud_off')}${esc(I18N.lang === 'en'
      ? `${c.length} code(s) waiting for a connection`
      : `${c.length} código(s) esperando conexión`)}<small>${esc(I18N.t('Se validará solo en cuanto vuelva la cobertura.'))}</small>
      <button class="btn sm" id="enviaCola" type="button">${esc(I18N.t('Enviar ahora'))}</button></div>` : '';
    const b = $('#enviaCola');
    if (b) b.onclick = () => enviaColas();
  };
  document.addEventListener('kl-cola', pintaCola);
  const alEnviar = () => {
    if (!$('#recent')?.isConnected) { document.removeEventListener('kl-cola-enviada', alEnviar); return; }
    loadRecent();
  };
  document.addEventListener('kl-cola-enviada', alEnviar);
  // `rpc` ya lo trae traducido («No hay conexión…»); se mira también el crudo.
  const sinRed = (msg) => !navigator.onLine || /fetch|network|NetworkError|Load failed|No hay conexión|timeout|Failed/i.test(String(msg || ''));

  // Todo lo que se valida aquí, de la publicación que sea (antes solo las 5
  // más recientes): también premios de sellos y regalos de cumpleaños. Lo
  // mismo que «Canjes validados» del informe, en la app y aquí.
  // Los 15 últimos y «Ver más» con los anteriores (`p_before`).
  let recientes = [];
  let recientesMas = false;
  const loadRecent = async (mas = false) => {
    let nuevos;
    try {
      nuevos = await rpc('business_recent_validations', {
        p_business: BIZ.id, p_limit: 15, ...(mas && recientes.length ? { p_before: recientes[recientes.length - 1].at } : {}),
      });
    } catch (e) {
      // Un fallo no es «Todavía no has validado ningún código»: lo dice y
      // deja reintentar (con «Ver más», el botón vuelve a estar a mano).
      const caja = $('#recent');
      if (!caja) return;
      if (mas) {
        toast(friendly(e.message), true);
        const b = $('[data-ver-mas="recientes"]', caja);
        if (b) b.disabled = false;
        return;
      }
      caja.innerHTML = `<p class="muted">${esc(friendly(e.message))}</p><p><button class="btn sm" type="button" data-recientes-otra>${esc(I18N.t('Reintentar'))}</button></p>`;
      $('[data-recientes-otra]', caja).onclick = () => loadRecent();
      return;
    }
    recientes = mas ? [...recientes, ...(nuevos || [])] : (nuevos || []);
    recientesMas = (nuevos || []).length >= 15;
    const rows = recientes;
    const caja = $('#recent');
    if (!caja) return; // ya estás en otra pantalla
    caja.innerHTML = table({
      cols: [
        { h: 'Cuándo', r: (r) => fmtDate(r.at) },
        // Como la app: «Entran 3 personas» y quién del equipo lo validó.
        { h: 'Qué', r: (r) => `<b class="title">${esc(r.title)}</b><span class="sub">${esc([queValidado(r), entranTxt(r)].filter(Boolean).join(' · '))}${etiquetaSinConexion(r)}${etiquetaDeshecha(r)}</span>` },
        { h: 'Persona', r: (r) => `${esc(personaValidada(r))}${r.promoter_name ? `<span class="sub">${rrppListaDe(r)}</span>` : ''}${r.by ? `<span class="sub">${esc(r.undone ? deshechaPorTxt(r.by) : validadoPorTxt(r.by))}</span>` : ''}` },
        // El ticket (24 h para apuntarlo o corregirlo) o, si no, lo estimado.
        { h: 'Ticket', r: (r) => {
          // Una validación deshecha no cuenta: sin importe (como la app).
          if (r.undone) return '';
          // El personal no ve importes (la base no se los da): «Ticket
          // apuntado», sin cuánto, y no se le ofrece apuntar otro encima.
          const hay = r.has_ticket === true || r.ticket_cents != null;
          const editable = r.ticket_until && new Date(r.ticket_until) > new Date() && (gestiona() || !hay);
          const valor = r.ticket_cents != null ? `<b>${esc(fmtMoney(r.ticket_cents, r.currency))}</b>`
            : r.estimate_cents != null ? `<span class="muted">${esc(bi('Estimado', 'Estimated'))}: ${esc(fmtMoney(r.estimate_cents, r.currency))}</span>`
            : hay ? `<span class="muted">${esc(bi('Ticket apuntado', 'Receipt added'))}</span>` : '';
          const boton = editable ? `<button class="btn sm ghost" type="button" data-ticket="${esc(r.code)}" data-cents="${r.ticket_cents ?? ''}">${esc(I18N.t(r.ticket_cents != null ? 'Cambiar' : 'Añadir ticket'))}</button>` : '';
          return `<span class="ticket-celda">${valor}${valor && boton ? ' ' : ''}${boton}</span>`;
        } },
        // Validado por error: «Deshacer» durante 10 minutos (como la app).
        { h: '', r: (r) => (sePuedeDeshacer(r)
          ? `<button class="btn sm ghost" type="button" data-deshaz="${esc(r.code)}">${esc(I18N.t('Deshacer'))}</button>` : '') },
        // La flecha de las filas que se tocan (como la app): abre el detalle
        // y es el botón para el teclado y el lector.
        { h: '', r: (r, i) => `<button class="btn sm ghost fila-flecha" type="button" data-detalle="${i}" aria-label="${esc(bi(`Ver el detalle: ${r.title}`, `View details: ${r.title}`))}">${ms('chevron_right')}</button>` },
      ],
      rows: rows || [],
      empty: 'Todavía no has validado ningún código.',
    }) + (recientesMas ? botonVerMas('recientes') : '');
    const verMas = $('[data-ver-mas="recientes"]', caja);
    if (verMas) verMas.onclick = () => { verMas.disabled = true; loadRecent(true); };
    // Cada fila se toca siempre (también pasadas las 24 h) y abre su detalle,
    // como la app (Iván, 30-11: pasado el día no respondían y parecía roto).
    // Los botones y el campo del ticket de la fila siguen a lo suyo.
    $$('tr[data-i]', caja).forEach((tr) => {
      tr.classList.add('fila-toca');
      tr.onclick = (e) => {
        if (e.target.closest('button:not([data-detalle]), a, input, label, .ticket-caja')) return;
        const r = rows[Number(tr.dataset.i)];
        if (r) detalleValidado(r, () => loadRecent());
      };
    });
    $$('[data-deshaz]', caja).forEach((b) => {
      b.onclick = async () => {
        b.disabled = true;
        await deshazValidacion(b.dataset.deshaz);
        loadRecent();
      };
    });
    // Apuntar o corregir el ticket ahí mismo.
    $$('[data-ticket]', caja).forEach((b) => {
      b.onclick = () => {
        const celda = b.closest('.ticket-celda');
        cajaTicket(celda, b.dataset.ticket, b.dataset.cents ? Number(b.dataset.cents) : null);
        $('.ticket-in', celda)?.focus();
      };
    });
  };

  // Uno detrás de otro (como el escáner de la app): «3 validados en esta
  // sesión» mientras sigas en esta pantalla; el campo se vacía y, sin la
  // cámara, se queda listo para escribir el siguiente.
  let validadosSesion = 0;
  const sumaValidado = () => {
    validadosSesion += 1;
    const caja = $('#validadosSesion');
    if (!caja) return;
    const n = validadosSesion;
    caja.textContent = I18N.t(n === 1
      ? (I18N.lang === 'en' ? '1 validated this session' : '1 validado en esta sesión')
      : (I18N.lang === 'en' ? `${n} validated this session` : `${n} validados en esta sesión`));
    caja.hidden = false;
  };
  const listoParaOtro = () => { if (!PARA_CAMARA) $('#code')?.focus(); };

  let validando = false;
  const validate = async () => {
    if (validando) return;
    const raw = $('#code').value.trim();
    // Vacío: el campo se marca y tiembla (antes no pasaba nada).
    if (!raw) { marcaCampo($('#code')); $('#code').focus(); return; }
    validando = true;
    $('#go').disabled = true;
    try { await validaUno(raw); } finally { validando = false; $('#go').disabled = false; }
  };
  const validaUno = async (raw) => {
    // Un QR (o un enlace pegado) que lleva a otra web no es un código de
    // Klendar: se dice adónde lleva y no se hace nada más (quishing).
    const ajena = webAjenaQr(raw);
    if (ajena) {
      $('#result').innerHTML = `<div class="scan-result bad">${icono('gpp_maybe')}${esc(I18N.t(`Este QR lleva a ${ajena}`))}<small>${esc(I18N.t('No es de Klendar: no lo abras ni lo valides.'))}</small></div>`;
      $('#code').value = '';
      if (navigator.vibrate) navigator.vibrate([60, 60, 60]);
      return;
    }
    // El QR de «Dar en el momento» es para el cliente (panel/momento.js).
    if (momentoEsQr(raw)) {
      $('#result').innerHTML = `<div class="scan-result warn">${ms('volunteer_activism')}${esc(I18N.t('Es el QR de «Dar en el momento»: lo escanea el cliente.'))}</div>`;
      $('#code').value = '';
      return;
    }
    // El enlace de un RRPP (`klendar.app/rp/…`) o el QR del cartel del
    // local (`klendar.app/v/…`) no son códigos: el aviso de la app.
    if (/\/rp\/[A-Za-z0-9]+/.test(raw)) {
      $('#result').innerHTML = `<div class="scan-result warn">${ms('person')}${esc(I18N.t('Es el enlace de un RRPP, no un código: pide al cliente su código.'))}</div>`;
      $('#code').value = '';
      if (navigator.vibrate) navigator.vibrate([60, 60, 60]);
      return;
    }
    if (/\/v\/[A-Za-z0-9_-]{16}(?![A-Za-z0-9_-])/.test(raw)) {
      $('#result').innerHTML = `<div class="scan-result warn">${ms('storefront')}${esc(I18N.t('Es el QR del cartel del local: lo escanea el cliente.'))}</div>`;
      $('#code').value = '';
      if (navigator.vibrate) navigator.vibrate([60, 60, 60]);
      return;
    }
    // El QR de cliente (bonos): sus bonos, para cargar uno o descontar un
    // uso (panel/bonos.js). Necesita red: no va a la cola.
    if (await bonoCliente($('#result'), raw)) { $('#code').value = ''; return; }
    // Tecleado se ve en grupos de cuatro («0882 7EC7 …»): fuera espacios y
    // guiones. De una entrada nominativa, el token entero (con la ventana y
    // la firma: la base mira que sea de ese momento y de esa persona).
    const code = codigoLeido(raw);
    // [titulo] y [pie]: por qué se guarda (sin conexión, o demasiados
    // códigos que no existen seguidos).
    const aLaCola = (titulo = I18N.t('Sin conexión: código guardado'),
      pie = I18N.t('Se validará solo en cuanto vuelva la cobertura.')) => {
      // Sin conexión, una captura de una entrada nominativa (su ventana no
      // es la de ahora) no se guarda: en rojo ya.
      if (nominativaDeOtroMomento(code)) {
        $('#result').innerHTML = `<div class="scan-result bad">${ms('cancel')}${esc(I18N.t(ERR_VALIDAR.named_qr_old))}</div>`;
        $('#code').value = '';
        if (navigator.vibrate) navigator.vibrate([60, 60, 60]);
        return;
      }
      const c = leeCola(BIZ.id);
      if (!c.some((x) => x.code === code)) c.push({ code, at: new Date().toISOString() });
      guardaCola(BIZ.id, c);
      // De quién es lo guardado (si cierra sesión sin mandarlo, se aparta a su nombre).
      try { localStorage.setItem('klendar.coladuena', ME.id); } catch { /* sin almacenamiento */ }
      $('#result').innerHTML = `<div class="scan-result warn">${ms('cloud_off')}${esc(titulo)}<small>${esc(pie)}</small></div>`;
      $('#code').value = '';
      pintaCola();
    };
    if (!navigator.onLine) { aLaCola(); return; }
    try {
      // Un wifi sin internet se queda esperando: a los 12 s, como sin
      // conexión (revisión 3-12, A58).
      const res = await Promise.race([
        rpc('validate_redemption', { p_code: code }),
        new Promise((_, no) => { setTimeout(() => no(new Error('timeout')), 12000); }),
      ]);
      // Demasiados códigos que no existen seguidos (o el tope de antes): no
      // es un «no vale». Se guarda y se comprueba solo (A54).
      if (res?.error === 'too_many_bad' || res?.error === 'rate_limited') {
        aLaCola(I18N.t(ERR_VALIDAR.too_many_bad),
          I18N.t('Este código queda guardado y se comprueba solo en cuanto se pueda. Si no vale, se avisa al encargado.'));
        return;
      }
      // Es para otro día (A55): no se ha gastado; cuándo es y «Validar igualmente».
      if (res?.error === 'not_today') { pintaResultado({ ...res, code_input: code }, 'otrodia'); return; }
      pintaResultado({ ...res, code_input: code }, res.ok ? 'ok' : 'bad');
      if (res.ok) {
        if (navigator.vibrate) navigator.vibrate(120);
        $('#code').value = '';
        sumaValidado();
        listoParaOtro();
        loadRecent();
      } else if (navigator.vibrate) {
        navigator.vibrate([60, 60, 60]);
      }
    } catch (e) {
      if (sinRed(e.message)) aLaCola(); else toast(friendly(e.message), true);
    }
  };
  /** Arriba, el estado (verde: aplicar; ámbar: sin validar todavía o de otro
   * día; rojo: no vale); debajo, qué código es. En la vista previa, el botón
   * «Validar»; en uno de otro día, «Validar igualmente». */
  const pintaResultado = (res, estado) => {
    const empieza = res.starts_at || res.event_at;
    const cab = estado === 'otrodia' ? `${ms('event')}${esc(I18N.t(ERR_VALIDAR.not_today))}<small>${esc([
      empieza ? bi(`Empieza el ${fmtDate(empieza)}.`, `Starts ${fmtDate(empieza)}.`) : '',
      I18N.t('No se ha gastado. Si quieres que entre hoy, valídalo igualmente.')].filter(Boolean).join(' '))}</small>`
      : estado === 'ok' ? `${ms('check_circle')}${esc(I18N.t('Validado'))}`
      : estado === 'ready' ? `${ms('qr_code_2')}${esc(bi('Código sin usar', 'Unused code'))}<small>${esc(bi(
        'Todavía no está validado. Compruébalo y pulsa «Validar».', 'It hasn’t been validated yet. Check it and tap “Validate”.'))}</small>`
        : `${ms('cancel')}${esc(textoErrorValidar(res))}${deOtroNegocio(res)
          ? `<small>${esc(deOtroNegocio(res))}</small>` : !res.offer_title && res.validated_at
            ? `<small>${esc(bi('Se validó el', 'Validated on'))} ${esc(fmtDate(res.validated_at))}</small>` : ''}`;
    // Un código de otro negocio no se enseña: ni foto, ni tipo, ni título,
    // ni precio, ni a nombre de quién.
    const ajeno = res.error === 'not_authorized';
    const suave = estado === 'ready' || estado === 'otrodia';
    $('#result').innerHTML = `<div class="scan-result ${suave ? 'warn' : estado}">${cab}</div>
      ${res.offer_title && !ajeno ? tarjetaCodigo(res, suave ? 'ready' : estado) : ''}
      ${estado === 'ready' ? `<button class="btn primary grande" id="validaYa" type="button">${ms('check')}${esc(I18N.t('Validar'))}</button>` : ''}
      ${estado === 'otrodia' ? `<button class="btn primary grande" id="validaIgual" type="button">${ms('check')}${esc(I18N.t('Validar igualmente'))}</button>` : ''}
      <div id="ticketVal"></div>
      ${estado === 'ok' && (res.kind || 'offer') === 'offer' && res.code_input && sePuedeDeshacer(res)
    ? `<button class="btn ghost" type="button" id="deshazVal">${esc(I18N.t('Deshacer la validación'))}</button>` : ''}
      ${estado === 'ok' && (res.kind || 'offer') === 'offer' && res.code_input && (res.rest ?? res.seats ?? 1) >= 2
    ? `<button class="btn ghost" type="button" id="entranMenos" hidden>${esc(I18N.t('Entran menos'))}</button>` : ''}`;
    // Un grupo que no ha llegado entero (A35): «Entran menos» y el resto
    // entra después con el mismo código. Solo si la base lo tiene.
    const menos = $('#entranMenos');
    if (menos) {
      puedeEntrarMenos().then((si) => { if (menos.isConnected) menos.hidden = !si; });
      menos.onclick = async () => {
        const n = await cuantosEntran((res.rest ?? res.seats) - 1);
        if (!n) return;
        menos.disabled = true;
        const dentro = (res.seats_in || 0) + n;
        try {
          const r = await rpc('redemption_enter_part', { p_code: codigoSuelto(res.code_input), p_in: dentro });
          if (!r?.ok) { toast(I18N.t('No se ha podido apuntar: el código ya no está recién validado.'), true); menos.disabled = false; return; }
          toast(I18N.t('Apuntado: han entrado {n} de {total}. El resto, con el mismo código.').replace('{n}', dentro).replace('{total}', res.seats));
          menos.remove();
          loadRecent();
        } catch (e) { toast(friendly(e.message), true); menos.disabled = false; }
      };
    }
    // Recién validado el código de una publicación: el importe del ticket.
    if (estado === 'ok' && (res.kind || 'offer') === 'offer' && res.code_input) cajaTicket($('#ticketVal'), codigoSuelto(res.code_input), null, typeof puntosTicketFrase === 'function' ? puntosTicketFrase(res) : '');
    // Validado por error: se deshace aquí mismo (10 minutos, una vez).
    const deshaz = $('#deshazVal');
    if (deshaz) {
      deshaz.onclick = async () => {
        deshaz.disabled = true;
        // Deshecha: el código otra vez sin validar, con «Validar» (como la app).
        if (await deshazValidacion(codigoSuelto(res.code_input))) await mira(codigoSuelto(res.code_input));
        else deshaz.disabled = false;
        loadRecent();
      };
    }
    const b = $('#validaYa');
    if (b) b.onclick = () => { $('#code').value = res.code_input || $('#code').value; validate(); };
    // De otro día: se valida sin volver a preguntar (`p_any_day`).
    const igual = $('#validaIgual');
    if (igual) {
      igual.onclick = async () => {
        igual.disabled = true;
        try {
          const r2 = await rpc('validate_redemption', { p_code: res.code_input, p_any_day: true });
          pintaResultado({ ...r2, code_input: res.code_input }, r2.ok ? 'ok' : 'bad');
          if (r2.ok) {
            if (navigator.vibrate) navigator.vibrate(120);
            $('#code').value = '';
            sumaValidado();
            listoParaOtro();
            loadRecent();
          }
        } catch (e) { toast(friendly(e.message), true); igual.disabled = false; }
      };
    }
    const otro = $('[data-otro-local]', $('#result'));
    if (otro) otro.onclick = () => cambiaDeLocal(otro.dataset.otroLocal);
  };
  // Desde el enlace del código: primero se mira, sin validar (un enlace
  // tocado sin querer, o abierto por el propio cliente, ya no lo gasta).
  const mira = async (code) => {
    try {
      const res = await rpc('redemption_preview', { p_code: code });
      pintaResultado({ ...res, code_input: code }, res.ok ? (res.not_today ? 'otrodia' : 'ready') : 'bad');
    } catch (e) {
      toast(friendly(e.message), true);
    }
  };
  $('#go').onclick = validate;
  $('#recent').addEventListener('recargar', () => loadRecent());
  // Las listas de los RRPP de esta noche (panel/rrpp.js): validar desde la
  // fila es lo mismo que el escáner.
  // Desde «Listas de esta noche» (Lo esencial de un empleado,
  // `/panel/validar?listas=1`): sin nadie apuntado, lo dice en vez de no enseñar
  // nada (como la app), y lleva hasta ahí.
  const conListas = new URLSearchParams(location.search).get('listas') === '1';
  const cajaListas = $('#puertaRrpp');
  rrppPuerta(cajaListas, (res) => {
    pintaResultado(res, res.ok ? 'ok' : 'bad');
    if (res.ok) { if (navigator.vibrate) navigator.vibrate(120); sumaValidado(); loadRecent(); }
    $('#result')?.scrollIntoView({ block: 'nearest', behavior: scrollSuave() });
  }).then(() => {
    if (!conListas || !cajaListas?.isConnected) return;
    if (!cajaListas.innerHTML.trim() && typeof RRPP_LISTAS_VACIA === 'function') cajaListas.innerHTML = `<div style="margin-top:18px">${RRPP_LISTAS_VACIA()}</div>`;
    cajaListas.scrollIntoView({ block: 'start' });
  });
  pintaCola();
  enviaColas();
  $('#code').addEventListener('keydown', (e) => { if (e.key === 'Enter') validate(); });
  // Desde klendar.app/r/<código> (el QR escaneado con la cámara del móvil,
  // sin la app): el código llega puesto y se enseña qué es; se valida con el
  // botón «Validar». La cámara de aquí sí valida directamente.
  const desdeQr = new URLSearchParams(location.search).get('codigo');
  // Desde klendar.app/c/<…> (el QR de cliente leído con la cámara del móvil):
  // sus bonos, al momento.
  const cliente = new URLSearchParams(location.search).get('cliente');
  if (cliente && bonoToken(cliente)) {
    cambiaDireccion('/panel/validar');
    bonoCliente($('#result'), cliente);
  }
  if (desdeQr && (/^[0-9a-f]{8,64}$/i.test(desdeQr) || NOMINATIVA_RE.test(desdeQr.toLowerCase()))) {
    $('#code').value = desdeQr;
    cambiaDireccion('/panel/validar');
    mira(desdeQr);
  }

  // Cámara: encender y apagar con el mismo botón.
  const boton = $('#camara');
  if (!navigator.mediaDevices?.getUserMedia) {
    boton.hidden = true;
  } else {
    boton.onclick = async () => {
      // También mientras pide el permiso (el botón ya dice «Parar la cámara»).
      if (PARA_CAMARA || CAMARA_ARRANCA) {
        paraCamara();
        $('#camara-caja').hidden = true;
        boton.innerHTML = ms('photo_camera') + esc(I18N.t('Escanear con la cámara'));
        return;
      }
      try {
        $('#camara-caja').hidden = false;
        boton.textContent = I18N.t('Parar la cámara');
        await escanerQR($('#video'), (texto) => {
          $('#code').value = texto;
          validate();
        });
      } catch (e) {
        paraCamara();
        $('#camara-caja').hidden = true;
        boton.innerHTML = ms('photo_camera') + esc(I18N.t('Escanear con la cámara'));
        toast(e && e.name === 'NotAllowedError'
          ? 'Sin permiso para la cámara. Actívalo en el candado de la barra de direcciones.'
          : e && e.name === 'NotFoundError' ? 'No encontramos ninguna cámara en este dispositivo.'
            : 'No se ha podido abrir la cámara. Escribe el código a mano.', true);
      }
    };
  }
  await loadRecent();
  // Desde «Lo último validado» de Hoy (`/panel/validar?recientes=1`): baja a
  // «Últimos validados» con el foco en su título.
  if (new URLSearchParams(location.search).get('recientes') === '1') {
    const t = $('#recientesT', v);
    if (t) {
      requestAnimationFrame(() => {
        t.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        t.tabIndex = -1; t.focus({ preventScroll: true });
      });
    }
  }
};

// ── Contacto de quien reserva (como la app: ContactButtons) ─────────────────
/** Llamar (si dejó teléfono) y escribir (el correo de la cuenta). En tinta:
 * el coral es del botón principal. Lo da la base a todo el equipo del
 * negocio, con `app_config.contact_details` (Asistentes, lista de espera y
 * la cola). */
function botonesContacto(c, nombre) {
  if (!c || (!c.phone && !c.email)) return '';
  const tel = c.phone ? String(c.phone).replace(/[^0-9+]/g, '') : '';
  const correo = c.email && /^[^@\s"<>]+@[^@\s"<>]+$/.test(c.email) ? c.email : '';
  return `<span class="contacto-btns">${tel ? `<a class="btn sm ghost icono" href="tel:${esc(tel)}" title="Llamar a ${esc(nombre)}" aria-label="Llamar a ${esc(nombre)}">${ms('call')}</a>` : ''}${correo
    ? `<a class="btn sm ghost icono" href="mailto:${esc(correo)}" title="Escribir a ${esc(nombre)}" aria-label="Escribir a ${esc(nombre)}">${ms('mail')}</a>` : ''}</span>`;
}

// ── Asistentes de un evento ─────────────────────────────────────────────────
PAGES.asistentes = async (v, offerId) => {
  // Sin evento (enlace cortado o escrito a mano): a Publicaciones, no a un error.
  if (!offerId) { go('/panel/publicar'); return; }
  // Por partes (50 y «Ver más») y con la búsqueda en la base; las cuentas,
  // con todos (`offer_attendees_summary`).
  const POR = 50;
  const parte = (q, desde, tam = POR) => rpc('offer_attendees', { p_offer: offerId, p_q: q || null, p_limit: tam, p_offset: desde }).then((x) => x || []);
  const [offer, primera, resumen, contactos, respuestasP] = await Promise.all([
    miPublicacion(offerId),
    parte('', 0),
    rpc('offer_attendees_summary', { p_offer: offerId }).catch(() => null),
    // Teléfono y correo de cada reserva: todo el equipo del negocio, con
    // `app_config.contact_details` y hasta 7 días después (null: no se ven).
    rpc('offer_attendee_contacts', { p_offer: offerId }).catch(() => null),
    // Preguntas al reservar: todo el equipo, como la lista (null: no se ven).
    rpc('offer_booking_answers', { p_offer: offerId }).catch(() => null),
  ]);
  const KP = typeof KlPreguntas !== 'undefined' ? KlPreguntas : null;
  const preguntas = KP && respuestasP && (respuestasP.questions || []).length ? respuestasP.questions : null;
  const trP = (x) => I18N.t(x);
  // EIPD PA-02: con el rol de empleado la base no da nada de las de salud
  // (ni la respuesta, ni su resumen: `health_hidden`). Sin la migración
  // 20261298800000, como antes.
  const SALUD_OCULTA = 'Respuesta de salud: consúltala con el rol de encargado.';
  const saludOculta = !!(preguntas && respuestasP.health_hidden && preguntas.some((q) => q.health));
  const resumenDe = (q) => {
    const s = (respuestasP.summary || []).find((x) => x.id === q.id);
    return s && s.hidden ? I18N.t(SALUD_OCULTA) : KP.resumen(q, s, respuestasP.reservations, trP);
  };
  // EIPD PA-03: quién ha abierto las de salud (solo le llega al propietario).
  const quienVio = (w) => {
    const rol = w.role === 'owner' ? 'Propietario' : w.role === 'manager' ? 'Encargado' : null;
    if (!rol) return I18N.t('Administración de Klendar (solo para moderar)');
    const nombre = w.me ? I18N.t('Tú') : w.deleted ? I18N.t('Cuenta borrada') : (w.name || '');
    return nombre ? `${nombre} (${I18N.t(rol)})` : I18N.t(rol);
  };
  const vistas = Array.isArray(respuestasP?.health_views) ? respuestasP.health_views.slice(0, 10) : [];
  const vistasHtml = !vistas.length ? '' : `<h3 class="vistas-salud">${esc(I18N.t('Han visto las respuestas de salud'))}</h3>
      <ul class="muted vistas-salud">${vistas.map((w) => `<li>${esc(quienVio(w))} · ${esc(fmtDate(w.at))}</li>`).join('')}</ul>`;
  const respuestasHtml = !preguntas ? '' : `
    <div class="card resumen-preguntas"><h2>${esc(I18N.t('Respuestas'))}</h2><dl>
      ${preguntas.map((q) => `<dt>${esc(KP.etiqueta(q, trP))}</dt><dd class="muted">${esc(resumenDe(q))}</dd>`).join('')}
    </dl>${vistasHtml}</div>`;
  const respuestasDe = (a) => {
    const r = preguntas && respuestasP.answers ? respuestasP.answers[a.id] : null;
    if (!r) return '';
    // Las de cada persona de más (A38): «Persona 2 · ¿Talla? L».
    const gente = (Array.isArray(r._p) ? r._p : []).flatMap((p, i) => preguntas.filter((q) => p && p[q.id])
      .map((q) => `<span class="sub respuestas-fila">${esc(trP('Persona {n}').replace('{n}', i + 2))} · ${esc(q.text)} <b>${esc(KP.textoRespuesta(q, p[q.id], trP))}</b></span>`));
    return preguntas.filter((q) => r[q.id]).map((q) => `<span class="sub respuestas-fila">${esc(KP.etiqueta(q, trP))} <b>${esc(KP.textoRespuesta(q, r[q.id], trP))}</b></span>`).join('') + gente.join('')
      + (saludOculta ? `<span class="sub respuestas-fila muted">${esc(I18N.t(SALUD_OCULTA))}</span>` : '');
  };
  const list = [...primera];
  let hayMas = primera.length >= POR;
  let busca = '';
  const plazas = (a) => Math.max(1, Number(a.seats) || 1);
  // En la puerta se cuentan personas, no códigos: un código vale por todas
  // las plazas que reservó. Con todos, no solo los cargados.
  const dentro = { length: Number(resumen?.codes_in ?? list.filter((a) => a.status === 'validated').length) || 0 };
  const nCodigos = Number(resumen?.codes ?? list.length) || 0;
  const personasDentro = Number(resumen?.people_in ?? 0) || 0;
  const personas = Number(resumen?.people ?? 0) || 0;
  // Los mismos nombres que la app: Dentro, Reservada, Caducada (y Anulada,
  // si quien reservó dijo «Ya no voy»). Con el evento ya pasado, lo caducado
  // es que no vino (`offer_attendees_summary.ended`).
  const terminado = resumen?.ended === true;
  const estado = (a) => (a.status === 'validated' ? '<span class="tag ok">Dentro</span>'
    : a.status === 'expired' ? `<span class="tag dim">${terminado ? 'No vino' : 'Caducada'}</span>`
      : a.status === 'cancelled' ? '<span class="tag dim">Anulada</span>'
        : '<span class="tag st-pending">Reservada</span>');
  const ESTADO_CSV = { validated: 'Dentro', expired: terminado ? 'No vino' : 'Caducada', cancelled: 'Anulada', pending: 'Reservada' };
  // La lista de espera: cuántos y, si la privacidad lo dice
  // (`app_config.waitlist_names`), quiénes: el nombre visible y, a quien ya
  // avisamos, hasta cuándo le guardamos la plaza. El correo y el teléfono,
  // solo con `app_config.contact_details` y a todo el equipo del negocio.
  const enEspera = Number(resumen?.waiting || 0) || 0;
  const nombresEspera = Array.isArray(resumen?.waitlist) ? resumen.waitlist : null;
  const conContacto = (contactos && Object.keys(contactos).length > 0)
    || (resumen?.contact === true && (nombresEspera || []).some((p) => p.phone || p.email));
  const esperaHtml = !enEspera ? '' : `
    <div class="card"><h2>${esc(bi(enEspera === 1 ? '1 persona en lista de espera' : `${fmtNum(enEspera)} personas en lista de espera`,
      enEspera === 1 ? '1 person on the waiting list' : `${fmtNum(enEspera)} people on the waiting list`))}</h2>
      ${nombresEspera ? `<ol class="lista-espera">${nombresEspera.map((p) => `<li><b>${esc(p.name || I18N.t('Invitada'))}</b>${p.notified_until
        ? ` <span class="muted">· ${esc(bi(`Plaza guardada hasta las ${fmtHora(p.notified_until)}`, `Place held until ${fmtHora(p.notified_until)}`))}</span>` : ''}${resumen?.contact ? botonesContacto(p, p.name || I18N.t('Invitada')) : ''}</li>`).join('')}</ol>` : ''}</div>`;
  v.innerHTML = `
    <div class="page-head"><a class="btn sm ghost" href="/panel/publicar">← Volver</a><h1>Asistentes</h1><span class="spacer"></span>
      ${gestiona() ? '<button class="btn sm ghost" id="csv">Exportar CSV</button>' : ''}</div>
    <div class="card"><h2>${esc(offer?.title || '')}</h2>
      <p class="muted" style="margin:0">${esc(bi(
        `${fmtNum(dentro.length)} de ${fmtNum(nCodigos)} han entrado · ${fmtNum(personasDentro)} de ${fmtNum(personas)} ${personas === 1 ? 'persona' : 'personas'}${offer?.max_redemptions ? ` · aforo ${fmtNum(offer.max_redemptions)}` : ''}`,
        `${fmtNum(dentro.length)} of ${fmtNum(nCodigos)} checked in · ${fmtNum(personasDentro)} of ${fmtNum(personas)} ${personas === 1 ? 'person' : 'people'}${offer?.max_redemptions ? ` · capacity ${fmtNum(offer.max_redemptions)}` : ''}`))}</p></div>
    ${esperaHtml}
    ${respuestasHtml}
    ${respuestasP?.health_reason_required ? `<p><button class="btn sm" id="saludAdmin" type="button">${esc(I18N.t('Ver las respuestas de salud (administración)…'))}</button></p>` : ''}
    <div class="toolbar"><input id="q" class="grow" placeholder="Buscar por nombre o código"></div>
    <div id="list"></div>
    ${conContacto ? `<p class="muted nota-contacto">${ms('lock')} <span>Úsalos solo para avisar de esta reserva. Se dejan de ver 7 días después del evento.</span> <span>Nunca para publicidad ni para copiarlos fuera de Klendar.</span></p>` : ''}
    ${preguntas ? `<p class="muted nota-contacto">${ms('lock')} Usa las respuestas solo para este evento. Se borran 7 días después. Las de salud, al día siguiente.</p>` : ''}`;
  // P12 · A-26: la administración de Klendar (sin ser propietaria ni
  // encargada) ve las de salud solo con un motivo, que queda en el registro
  // (`admin_health_access`) y vale 30 minutos.
  const saludAdmin = $('#saludAdmin', v);
  if (saludAdmin) saludAdmin.onclick = async () => {
    const r = await modal({ title: I18N.t('Ver las respuestas de salud'), intro: I18N.t('Como administración de Klendar, solo para moderar o atender una reclamación. El motivo queda en el registro y el propietario ve que Klendar las ha consultado.'),
      fields: [{ name: 'reason', label: I18N.t('Motivo (queda en el registro)'), type: 'textarea', required: true }], submit: I18N.t('Ver') });
    if (!r) return;
    if (String(r.reason || '').trim().length < 5) { toast(I18N.t('Escribe un motivo de 5 letras como mínimo.'), true); return; }
    try { await rpc('admin_health_access', { p_offer: offerId, p_reason: r.reason.trim() }); route(); } catch (e) { toast(e.message, true); }
  };
  const render = () => {
    const rows = list;
    $('#list', v).innerHTML = table({
      cols: [
        { h: 'Persona', r: (a) => `<b class="title">${esc(a.user_name || I18N.t('Invitada'))}</b><span class="sub mono">${esc(a.code.slice(0, 8).toUpperCase())}</span>${a.promoter_name ? `<span class="sub">${rrppListaDe(a)}</span>` : ''}${respuestasDe(a)}` },
        { h: 'Plazas', num: true, r: (a) => fmtNum(plazas(a)) },
        { h: 'Estado', r: estado },
        { h: 'Reservó', r: (a) => fmtDate(a.created_at) },
        { h: 'Entró', r: (a) => fmtDate(a.validated_at) },
        // Llamar o escribir (todo el equipo, con el interruptor).
        ...(contactos ? [{ h: '', r: (a) => (contactos[a.id] ? botonesContacto(contactos[a.id], a.user_name || I18N.t('Invitada')) : '') }] : []),
        // En tinta, como «Validar» en las listas de RRPP: el coral, solo
        // para el botón principal.
        { h: '', r: (a) => a.status === 'pending' ? `<button class="btn sm tinta" data-code="${esc(a.code)}">Dar entrada</button>` : '' },
      ],
      rows,
      empty: busca ? 'Nadie con ese nombre.' : 'Todavía no hay nadie apuntado.',
    }) + (hayMas ? botonVerMas('asistentes') : '');
    I18N.translate($('#list', v));
    const mas = $('[data-ver-mas="asistentes"]', v);
    if (mas) {
      mas.onclick = async () => {
        mas.disabled = true;
        try {
          const nuevos = await parte(busca, list.length);
          list.push(...nuevos);
          hayMas = nuevos.length >= POR;
          render();
        } catch (e) { toast(friendly(e.message), true); mas.disabled = false; }
      };
    }
    $$('#list [data-code]', v).forEach((b) => {
      b.onclick = async () => {
        if (b.disabled) return;
        b.disabled = true;
        const a = list.find((x) => x.code === b.dataset.code) || {};
        const nombre = a.user_name || I18N.t('Invitada');
        // Sin escanear su código: se pregunta y queda «a mano» en «Últimos
        // validados» (P05, A-159; `attendee_admit`).
        if (!await confirmDlg(bi(`¿Dar entrada a ${nombre}?`, `Let ${nombre} in?`),
          esc(bi('Sin escanear su código. Queda marcado «a mano» en «Últimos validados».',
            'Without scanning their code. It\'s marked “by hand” in “Recently validated”.')), { submit: 'Dar entrada' })) {
          b.disabled = false;
          return;
        }
        try {
          // Lo mismo que el escáner: las cifras cuadran igual. Sin la
          // función (prod sin la migración), con el código, como antes.
          const res = a.id ? await rpc('attendee_admit', { p_redemption: a.id }).catch((e) => {
            if (/could not find the function|attendee_admit/i.test(e.message || '')) return rpc('validate_redemption', { p_code: b.dataset.code });
            throw e;
          }) : await rpc('validate_redemption', { p_code: b.dataset.code });
          if (!res?.ok) { toast(textoErrorValidar(res || {}), true); b.disabled = false; return; }
          toast(bi(`${nombre} ha entrado`, `${nombre} is in`));
          route();
        } catch (e) { toast(friendly(e.message), true); b.disabled = false; }
      };
    });
  };
  // La búsqueda (nombre o código, con o sin espacios) la hace la base.
  let espera = null;
  $('#q', v).oninput = () => {
    clearTimeout(espera);
    espera = setTimeout(async () => {
      const q = $('#q', v).value.trim();
      if (q === busca) return;
      busca = q;
      const nuevos = await parte(q, 0).catch(() => null);
      if (!nuevos || busca !== q) return;
      list.splice(0, list.length, ...nuevos);
      hayMas = nuevos.length >= POR;
      render();
    }, 300);
  };
  // Todos (sin la búsqueda), parte a parte. Solo propietario y encargado, con
  // las columnas justas y un aviso antes (EIPD PA-40); el personal, en pantalla.
  if ($('#csv', v)) $('#csv', v).onclick = async () => {
    if (!(await confirmDlg(I18N.t('Descargar la lista de asistentes'),
      I18N.t('Este fichero tiene datos de tus clientes. Es responsabilidad tuya: no lo compartas y bórralo después del evento.'),
      { submit: I18N.t('Descargar') }))) return;
    const b = $('#csv', v);
    b.disabled = true;
    const todos = [];
    try {
      for (;;) {
        const p = await parte('', todos.length, 500);
        todos.push(...p);
        if (p.length < 500) break;
      }
    } catch (e) { toast(friendly(e.message), true); b.disabled = false; return; }
    b.disabled = false;
    // Las columnas justas (EIPD PA-40): nombre visible, plazas, estado y las
    // respuestas que no son de salud. Ni código, ni horas, ni RRPP; las de
    // salud, ni la columna (EIPD PA-01: nunca en un fichero).
    // «Por persona» (A38): lo de cada uno en la misma celda («M / L / S»).
    downloadCsv(`asistentes-${offer?.title || ''}`, todos, [
    ['user_name', I18N.t('Nombre')], [(a) => plazas(a), I18N.t('Plazas')],
    [(a) => (ESTADO_CSV[a.status] ? I18N.t(ESTADO_CSV[a.status]) : a.status), I18N.t('Estado')],
    ...(preguntas || []).filter((q) => !q.health).map((q) => [(a) => KP.juntas(preguntas, respuestasP.answers?.[a.id], trP)[q.id] || '',
      q.text]),
  ]);
  };
  render();
};

// ── Tarjetas de sellos ──────────────────────────────────────────────────────
// Hasta cinco por local, cada una con su nombre, su meta, su premio y lo que
// da sello. Lo mismo que «Tarjetas de sellos» en la app, con las mismas
// funciones de la base y las mismas palabras.
//   /panel/sellos            la lista
//   /panel/sellos/nueva      crear una
//   /panel/sellos/<id>       cómo va y quién la lleva (añadir, quitar, premio, a 0)
//   /panel/sellos/<id>/editar
const FILTROS_SELLO = [
  ['all', 'Todas las publicaciones'],
  ['flash_offer', 'Solo ofertas'],
  ['future_event', 'Solo eventos'],
  ['categories', 'Ciertas categorías'],
  ['offers', 'Ciertas publicaciones'],
];
const nombreCategoria = (k) => k?.names?.[I18N.lang] || k?.names?.[I18N.pub] || k?.names?.es || k?.slug || '';
const ERR_SELLOS = {
  bad_name: 'Ponle un nombre (de 2 a 40 letras).',
  name_taken: 'Ya tienes una tarjeta con ese nombre.',
  bad_reward: 'Escribe el premio (sé concreto: «un café con leche gratis»).',
  no_categories: 'Elige al menos una categoría.',
  no_offers: 'Elige al menos una publicación.',
  not_enough_stamps: 'Le faltan sellos para el premio.',
  no_stamps: 'No tiene sellos que quitar.',
  unknown_person: 'Solo se pueden poner sellos a quien ya ha canjeado algo en tu negocio.',
  bad_amount: 'De 1 a 20 sellos cada vez.',
  // P09 (A-81, A-88): los mismos de bonos.js, como la app (revisión general 3, P-7).
  sensitive_business: 'En este tipo de negocio no se pueden ofrecer tarjetas, bonos, puntos, cupones ni regalos nuevos.',
  team: 'Es del equipo del negocio: a sí mismo o a un compañero no se le dan sellos ni premios.',
};
const errSellos = (code) => I18N.t(ERR_SELLOS[code] || friendly(code));

/** Qué da sello, dicho como lo ve la gente en su tarjeta; y, si también
 * sella por visita con el QR del local, dicho. */
function filtroSellos(c, offers = []) {
  const base = filtroSellosBase(c, offers);
  return c.by_visit ? `${base} · ${I18N.t('También por visita con el QR del local')}` : base;
}
/** «De ellos: 60 por canje · 30 por visita · 6 a mano», como la app. */
const origenSellos = (c) => bi(
  `De ellos: ${fmtNum(c.stamps_redemption || 0)} por canje · ${fmtNum(c.stamps_visit || 0)} por visita · ${fmtNum(c.stamps_manual || 0)} a mano`,
  `Of those: ${fmtNum(c.stamps_redemption || 0)} from redemptions · ${fmtNum(c.stamps_visit || 0)} from visits · ${fmtNum(c.stamps_manual || 0)} by hand`)
  // Y los de «Dar en el momento» (panel/momento.js), si los hay.
  + (c.stamps_spot ? ` · ${bi(`${fmtNum(c.stamps_spot)} en el momento`, `${fmtNum(c.stamps_spot)} on the spot`)}` : '');
function filtroSellosBase(c, offers = []) {
  if (c.applies_to === 'flash_offer') return I18N.t('Solo cuentan las ofertas');
  if (c.applies_to === 'future_event') return I18N.t('Solo cuentan los eventos');
  if (c.applies_to === 'categories' || c.applies_to === 'offers') {
    const nombres = c.applies_to === 'categories'
      ? CATS.filter((k) => (c.category_ids || []).includes(k.id)).map(nombreCategoria)
      : offers.filter((o) => (c.offer_ids || []).includes(o.id)).map((o) => o.title);
    if (!nombres.length) {
      return I18N.t(c.applies_to === 'categories' ? 'Solo cuentan algunas categorías' : 'Solo cuentan algunas publicaciones');
    }
    const resto = nombres.length - 3;
    const lista = nombres.slice(0, 3).join(', ') + (resto > 0 ? bi(` y ${resto} más`, ` and ${resto} more`) : '');
    return bi(`Solo cuentan: ${lista}`, `Only these count: ${lista}`);
  }
  return I18N.t('Cuentan todas las publicaciones');
}
// Revisión 3-12, A46: la que se retira (ya no sella) dice cuándo se borra.
const diaRetira = (c) => new Date(c.retire_at).toLocaleDateString(LOC(), { day: 'numeric', month: 'long' });
const estadoTarjeta = (c) => (c.review ? tag('pending')
  : c.retire_at ? `<span class="tag dim">${esc(I18N.t('Se retira el {date}').replace('{date}', diaRetira(c)))}</span>`
  : `<span class="tag ${c.is_active ? 'ok' : 'dim'}">${esc(I18N.t(c.is_active ? 'Encendida' : 'Apagada'))}</span>`);
/** Los otros locales donde se puede publicar lo mismo (A76): los que
 * gestionas (propietario o encargado), activos, no rechazados ni parados. */
const otrosLocales = () => BIZZES.filter((b) => b.id !== BIZ?.id && ['owner', 'manager'].includes(b.role)
  && b.is_active !== false && b.verification_status !== 'rejected' && !b.hold);
/** La publicación `data` también en `locales`: `{van, fallan}` (nombres). */
async function publicaEnOtros(locales, data, images) {
  const van = []; const fallan = [];
  for (const b of locales) {
    const copia = { ...data, business_id: b.id };
    delete copia.series_id;
    if (copia.promoter_scope === 'some') copia.promoter_scope = 'all';
    try {
      const { data: fila, error } = await sb.from('offers').insert(copia).select('id').single();
      if (error) throw error;
      if (images.length) {
        const { error: eF } = await sb.from('offer_images').insert(images.map((url, i) => ({ offer_id: fila.id, url, position: i })));
        if (eF) throw eF;
      }
      van.push(b.name);
    } catch {
      fallan.push(b.name);
    }
  }
  return { van, fallan };
}
/** ¿Tiene la base «Retirar la tarjeta» (A46)? Sin la migración, PGRST202. */
let RETIRAR_SELLOS;
function puedeRetirarSellos() {
  RETIRAR_SELLOS ??= rpc('retire_stamp_card', { p_card: '00000000-0000-0000-0000-000000000000' })
    .then(() => true, (e) => !/Could not find the function|PGRST202/i.test(`${e?.clave || ''} ${e?.message || ''}`));
  return RETIRAR_SELLOS;
}
const metaPremio = (c) => bi(`${c.goal} sellos · ${c.reward}`, `${c.goal} stamps · ${c.reward}`);
const sellosDe = (n, meta) => bi(`${n} de ${meta} sellos`, `${n} of ${meta} stamps`);
const premiosTxt = (p) => [
  sellosDe(p.stamps, p.goal),
  p.rewards_pending ? bi(p.rewards_pending === 1 ? '1 premio por recoger' : `${p.rewards_pending} premios por recoger`,
    p.rewards_pending === 1 ? '1 reward to collect' : `${p.rewards_pending} rewards to collect`) : '',
  p.rewards_given ? bi(p.rewards_given === 1 ? '1 premio entregado' : `${p.rewards_given} premios entregados`,
    p.rewards_given === 1 ? '1 reward handed over' : `${p.rewards_given} rewards handed over`) : '',
].filter(Boolean).join(' · ');
/** «Laura añadió 2 sellos · 4 oct, 19:30». */
function cambioTxt(ch) {
  const quien = ch.by || bi('Alguien del equipo', 'Someone on the team');
  const n = ch.amount;
  const que = {
    add: bi(`${quien} añadió ${n === 1 ? '1 sello' : `${n} sellos`}`, `${quien} added ${n === 1 ? '1 stamp' : `${n} stamps`}`),
    remove: bi(`${quien} quitó ${n === 1 ? '1 sello' : `${n} sellos`}`, `${quien} removed ${n === 1 ? '1 stamp' : `${n} stamps`}`),
    reset: bi(`${quien} la puso a 0`, `${quien} reset it to 0`),
    reward: bi(`${quien} entregó el premio`, `${quien} handed over the reward`),
  }[ch.action] || '';
  return ch.at ? `${que} · ${fmtDate(ch.at)}` : que;
}
const huecos = (n, meta) => `<div class="huecos" role="img" aria-label="${esc(`${n} / ${meta}`)}">${Array.from({ length: meta }, (_, i) => `<span class="${i < n ? 'lleno' : ''}"></span>`).join('')}</div>`;

PAGES.sellos = async (v, param) => {
  const extra = currentRoute()[2];
  if (param === 'nueva') return tarjetaForm(v, null);
  if (param && extra === 'editar') return tarjetaForm(v, param);
  if (param) return tarjetaClientes(v, param);

  const d = await rpc('business_stamp_cards', { p_business: BIZ.id });
  if (d?.ok === false) throw new Error(friendly(d.error));
  const cards = d.cards || [];
  const lleno = cards.length >= (d.max || 5);
  // Crear tarjetas y el cartel, la gestión; el personal las ve (sin el dato,
  // una base de antes: solo la gestión llegaba aquí).
  const edita = d.can_edit ?? gestiona();
  const suma = (k) => cards.reduce((n, c) => n + (Number(c[k]) || 0), 0);
  // La forma de todo «Que vuelvan» (`qvPagina`).
  v.innerHTML = qvPagina({
    titulo: I18N.t('Tarjetas de sellos'),
    frase: bi('Para premiar a quien repite: cada canje (o cada visita con el QR del local) suma un sello y al llegar a la meta hay premio.', 'To reward people who come back: each redemption (or visit with the venue QR) adds a stamp, and reaching the goal earns a prize.'),
    ayuda: bi(`<p>Cada tarjeta tiene su meta, su premio y lo que da sello: todas las publicaciones, solo las ofertas, solo los eventos, ciertas categorías o ciertas publicaciones. Cuando validas un código, <b>cada tarjeta encendida que encaje da su sello</b>, como mucho uno al día por persona y tarjeta.</p>
      <p>Si marcas <b>«También por visita con el QR del local»</b>, quien escanee el cartel del local en tu negocio se lleva además un sello, con el mismo tope de uno al día.</p>
      <p>El premio es otro código que validas igual, o lo entregas tú desde la lista de clientes de la tarjeta, donde también puedes añadir o quitar sellos y ponerla a 0. Si apagas una tarjeta, <b>nadie pierde los sellos que tiene</b>.</p>`,
      `<p>Each card has its goal, its reward and what earns a stamp: all publications, offers only, events only, certain categories or certain publications. When you validate a code, <b>every card that is on and matches gives its stamp</b>, one a day per person and card at most.</p>
      <p>If you tick <b>“Also per visit with the venue QR code”</b>, whoever scans the venue poster at your place also gets a stamp, with the same limit of one a day.</p>
      <p>The reward is another code you validate the same way, or you hand it over yourself from the card's customer list, where you can also add or remove stamps and reset it to 0. If you turn a card off, <b>nobody loses the stamps they have</b>.</p>`),
    // Lo que ya da la lista: cuántas en marcha, gente con sellos y premios
    // entregados (sumados). Como la app.
    cifras: [
      [cards.filter((c) => c.is_active && !c.review).length, bi('En marcha', 'Active')],
      [suma('people'), bi('Con sellos', 'With stamps')],
      [suma('rewards_given'), bi('Premios entregados', 'Rewards handed over')],
    ],
    periodo: bi('En marcha y con sellos: ahora. Premios entregados: desde el principio.', 'Active and with stamps: now. Rewards handed over: since the start.'),
    filas: cards.map((c) => qvFila({
      titulo: c.name,
      estado: c.review ? 'review' : c.is_active ? 'live' : 'paused',
      lineas: [metaPremio(c), filtroSellos(c, d.offers), bi(
        `${c.people === 0 ? 'Nadie con sellos ahora' : c.people === 1 ? '1 persona con sellos' : `${fmtNum(c.people)} personas con sellos`} · ${c.rewards_given === 0 ? 'ningún premio entregado' : c.rewards_given === 1 ? '1 premio entregado' : `${fmtNum(c.rewards_given)} premios entregados`}`,
        `${c.people === 0 ? 'Nobody with stamps now' : c.people === 1 ? '1 person with stamps' : `${fmtNum(c.people)} people with stamps`} · ${c.rewards_given === 0 ? 'no rewards handed over' : c.rewards_given === 1 ? '1 reward handed over' : `${fmtNum(c.rewards_given)} rewards handed over`}`),
      c.stamps ? origenSellos(c) : '',
      c.people_old_goal > 0 ? bi(
        `${c.people_old_goal === 1 ? '1 persona sigue' : `${fmtNum(c.people_old_goal)} personas siguen`} con una meta anterior, más baja, hasta su premio.`,
        `${c.people_old_goal === 1 ? '1 person keeps' : `${fmtNum(c.people_old_goal)} people keep`} an earlier, lower goal until their reward.`) : ''],
      href: `/panel/sellos/${c.id}`,
    })),
    vacio: {
      titulo: I18N.t('Todavía no tienes ninguna tarjeta'),
      linea: edita
        ? bi(`Crea la primera: «al décimo café, uno gratis». Puedes tener hasta ${d.max || 5}, cada una con lo suyo.`, `Create the first one: “the tenth coffee is on us”. You can have up to ${d.max || 5}, each with its own rules.`)
        // El personal no crea tarjetas (como la app, «Ayuda guiada»).
        : bi('Cuando quien lleva el negocio cree una, la verás aquí.', 'When whoever runs the business creates one, you’ll see it here.'),
    },
    crear: edita ? {
      texto: I18N.t('Nueva tarjeta'), href: '/panel/sellos/nueva', desactivado: lleno,
      nota: lleno ? bi(`Ya tienes ${d.max}, el máximo. Borra o cambia alguna para crear otra.`, `You already have ${d.max}, the maximum. Delete or change one to create another.`) : '',
    } : null,
    // Los sellos caen al validar sus códigos (sin tarjetas, ninguno).
    escanear: cards.length > 0,
    // El sello por visita necesita el cartel del local (solo la gestión).
    mas: esOrganizador() || !edita ? '' : `<p class="qv-mas"><a class="btn ghost" href="/panel/cartel-local">${ms('qr_code_2')}<span>${esc(I18N.t('Imprimir el cartel del local'))}</span></a></p>`,
  });
};

/** Crear (id null) o cambiar una tarjeta. */
async function tarjetaForm(v, id) {
  const d = await rpc('business_stamp_cards', { p_business: BIZ.id });
  if (d?.ok === false) throw new Error(friendly(d.error));
  // Cambiar las reglas de una tarjeta, solo la gestión.
  if (!(d.can_edit ?? gestiona())) { go(id ? `/panel/sellos/${id}` : '/panel/sellos'); return; }
  const c = id ? (d.cards || []).find((x) => x.id === id) : null;
  if (id && !c) { go('/panel/sellos'); return; }
  // Nombre o premio que esperan revisión (lenguaje ofensivo): se enseña lo
  // último que se escribió y lo que sigue en uso mientras tanto.
  const rev = c?.review || null;
  const ofertas = d.offers || [];
  const filtro = c?.applies_to || 'all';
  const cats = new Set(c?.category_ids || []);
  const offs = new Set(c?.offer_ids || []);
  v.innerHTML = `
    <p class="crumbs"><a href="/panel/sellos">${esc(I18N.t('Tarjetas de sellos'))}</a>${c ? ` · <a href="/panel/sellos/${esc(c.id)}">${esc(c.name)}</a>` : ''}</p>
    <div class="page-head"><h1>${c ? 'Editar tarjeta' : 'Nueva tarjeta'}</h1></div>
    <form id="f" class="form" novalidate>
      ${rev?.paused ? `<div class="full scan-result warn">${esc(I18N.t('En revisión: la tarjeta empieza cuando la revisemos, porque puede contener lenguaje ofensivo. Normalmente en menos de 24 h.'))}</div>` : ''}
      <label class="f full"><span>Nombre</span>
        <input name="name" maxlength="40" required placeholder="Cafés" value="${esc(rev?.name || c?.name || '')}">
        <small class="muted">Lo ve la gente: «Cafés», «Menús», «Manicuras»…</small></label>
      ${rev?.name && !rev.paused ? `<div class="full">${revisionTexto(rev.name, c.name)}</div>` : ''}
      <div class="f">${Deslizador.html({
    name: 'goal', etiqueta: I18N.t('Sellos para el premio'), valor: Math.min(20, Math.max(2, Number(c?.goal || 10))), min: 2, max: 20,
    texto: (n) => bi(`${n} sellos`, `${n} stamps`),
  })}
        <small class="muted" id="metaAyuda" role="status" hidden></small></div>
      <label class="f full"><span>Premio</span>
        <input name="reward" maxlength="80" required placeholder="Un café con leche gratis" value="${esc(rev?.reward || c?.reward || '')}"></label>
      ${rev?.reward && !rev.paused ? `<div class="full">${revisionTexto(rev.reward, c.reward)}</div>` : ''}
      <fieldset class="f full filtro-sellos"><legend>¿Qué da sello?</legend>
        ${FILTROS_SELLO.map(([k, t]) => `<label class="opcion"><input type="radio" name="applies_to" value="${k}" ${filtro === k ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}
      </fieldset>
      <div class="f full" id="cats" ${filtro === 'categories' ? '' : 'hidden'}>
        <div class="pills">${CATS.map((k) => `<button type="button" data-cat="${esc(k.id)}" class="${cats.has(k.id) ? 'on' : ''}" aria-pressed="${cats.has(k.id)}">${esc(nombreCategoria(k))}</button>`).join('')}</div>
      </div>
      <div class="f full" id="offs" ${filtro === 'offers' ? '' : 'hidden'}>
        ${ofertas.length ? `<p class="hint">Si una se repite cada semana, cuentan también las de las semanas siguientes.</p>
          ${ofertas.map((o) => `<label class="opcion"><input type="checkbox" data-off="${esc(o.id)}" ${offs.has(o.id) ? 'checked' : ''}><span>${esc(o.title)} <small class="muted">${esc(I18N.t(o.kind === 'future_event' ? 'Evento' : 'Oferta'))}${o.repeats ? ` · ${esc(I18N.t('Se repite cada semana'))}` : ''}</small></span></label>`).join('')}`
        : `<p class="hint">Todavía no tienes publicaciones. Publica alguna y vuelve, o elige otra opción.</p>`}
      </div>
      <label class="f full" style="grid-template-columns:auto 1fr;align-items:center"${esOrganizador() && !c?.by_visit ? ' hidden' : ''}>
        <input type="checkbox" name="by_visit" ${c?.by_visit ? 'checked' : ''}>
        <span>También por visita con el QR del local <small class="muted">Quien escanee el cartel del local en tu negocio se lleva un sello, como mucho uno al día.</small></span></label>
      <label class="f full" style="grid-template-columns:auto 1fr;align-items:center">
        <input type="checkbox" name="is_active" ${!c || (rev?.paused ? rev.activate : c.is_active) ? 'checked' : ''}>
        <span>Encendida <small class="muted">Si la apagas, no se dan sellos nuevos, pero nadie pierde los suyos.</small></span></label>
      <div class="full"><button class="btn primary" type="submit">${c ? 'Guardar' : 'Crear la tarjeta'}</button> <span id="msg" class="muted" role="status"></span></div>
      ${c ? '<div class="full"><button class="btn bad ghost" type="button" id="borrar">Borrar la tarjeta</button></div>' : ''}
    </form>`;

  const f = $('#f', v);
  // Cambiar la meta con gente a medias: si sube, cada uno conserva la suya
  // hasta su premio; si baja, vale ya para todos y se les avisa. Se explica
  // debajo del campo antes de guardar.
  const metaAyuda = () => {
    const caja = $('#metaAyuda', v);
    const nueva = Number(f.elements.goal.value);
    const n = c?.people || 0;
    if (!c || !n || nueva === c.goal) { caja.hidden = true; return; }
    caja.hidden = false;
    caja.textContent = nueva > c.goal
      ? bi(`${n === 1 ? 'La persona que ya tiene sellos sigue' : `Las ${n} personas que ya tienen sellos siguen`} con su meta de ${c.goal} hasta conseguir el premio; la nueva vale para las que empiecen desde ahora.`,
        `${n === 1 ? 'The person who already has stamps keeps' : `The ${n} people who already have stamps keep`} their goal of ${c.goal} until they get the reward; the new one applies to anyone who starts from now on.`)
      : bi(`Se aplica ya a ${n === 1 ? 'la persona que tiene sellos, y le avisamos' : `las ${n} personas que tienen sellos, y les avisamos`}.`,
        `It applies straight away to ${n === 1 ? 'the person who has stamps, and we’ll let them know' : `the ${n} people who have stamps, and we’ll let them know`}.`);
  };
  f.elements.goal.addEventListener('change', metaAyuda);
  $$('[name=applies_to]', v).forEach((r) => {
    r.onchange = () => {
      $('#cats', v).hidden = r.value !== 'categories' || !r.checked;
      $('#offs', v).hidden = r.value !== 'offers' || !r.checked;
    };
  });
  $$('[data-cat]', v).forEach((b) => {
    b.onclick = () => {
      const on = !cats.has(b.dataset.cat);
      if (on) cats.add(b.dataset.cat); else cats.delete(b.dataset.cat);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    };
  });
  f.onsubmit = async (e) => {
    e.preventDefault();
    const msg = $('#msg', v);
    const nombre = f.elements.name.value.trim();
    const premio = f.elements.reward.value.trim();
    const aplica = (f.querySelector('[name=applies_to]:checked') || {}).value || 'all';
    const elegidas = $$('[data-off]', v).filter((x) => x.checked).map((x) => x.dataset.off);
    const fallo = nombre.length < 2 ? 'bad_name' : premio.length < 3 ? 'bad_reward'
      : aplica === 'categories' && !cats.size ? 'no_categories'
      : aplica === 'offers' && !elegidas.length ? 'no_offers' : null;
    if (fallo) {
      msg.textContent = errSellos(fallo);
      const campo = fallo === 'bad_name' ? f.elements.name : fallo === 'bad_reward' ? f.elements.reward : null;
      if (campo) { marcaCampo(campo); campo.focus(); }
      return;
    }
    const r = await rpc('save_stamp_card', {
      p_business: BIZ.id,
      p_card: c?.id || null,
      p_name: nombre,
      p_goal: Number(f.elements.goal.value),
      p_reward: premio,
      p_active: f.elements.is_active.checked,
      p_applies_to: aplica,
      p_category_ids: aplica === 'categories' ? [...cats] : [],
      p_offer_ids: aplica === 'offers' ? elegidas : [],
      p_by_visit: f.elements.by_visit.checked,
    }).catch((err) => ({ ok: false, error: err.message }));
    if (!r?.ok) { msg.textContent = r?.error === 'too_many_cards' ? I18N.t('Ya tienes 5, el máximo.') : errSellos(r?.error); return; }
    // Lo que ha pasado con la meta de quien ya tenía sellos.
    const meta = r.kept_goal > 0
      ? bi(` ${r.kept_goal === 1 ? '1 persona sigue' : `${r.kept_goal} personas siguen`} con su meta anterior hasta conseguir el premio.`,
        ` ${r.kept_goal === 1 ? '1 person keeps' : `${r.kept_goal} people keep`} their previous goal until they get the reward.`)
      : r.notified > 0
        ? bi(` Hemos avisado de la nueva meta a ${r.notified === 1 ? '1 persona' : `${r.notified} personas`}.`,
          ` We’ve told ${r.notified === 1 ? '1 person' : `${r.notified} people`} about the new goal.`)
        : '';
    toast(r.status === 'review' ? I18N.t(EN_REVISION_USO) + meta : meta ? bi('Guardado.', 'Saved.') + meta : 'Guardado');
    GUARDA = null;
    go(`/panel/sellos/${r.card.id}`);
  };
  guardaFormulario(f);
  const borrar = $('#borrar', v);
  if (borrar) {
    borrar.onclick = async () => {
      if (!await confirmDlg(bi(`¿Borrar «${c.name}»?`, `Delete “${c.name}”?`),
        esc(I18N.t('Deja de verse en la app y en la web. Los premios ya entregados se quedan en el historial.')),
        { danger: true, submit: 'Borrar' })) return;
      const r = await rpc('delete_stamp_card', { p_card: c.id }).catch((err) => ({ ok: false, error: err.message }));
      if (r?.ok) { GUARDA = null; toast('Tarjeta borrada'); go('/panel/sellos'); return; }
      if (r?.error === 'card_in_use') {
        const n = r.people || 1;
        // A46: en vez de ponerlas a 0 una a una, «Retirar la tarjeta».
        if (await puedeRetirarSellos()) {
          const si = await modal({
            title: I18N.t('Retirar la tarjeta'),
            intro: esc(`${bi(`${n === 1 ? '1 persona tiene' : `${n} personas tienen`} sellos o un premio sin recoger en esta tarjeta.`,
              `${n === 1 ? '1 person has' : `${n} people have`} stamps or an uncollected reward on this card.`)} ${
              I18N.t('Al retirarla deja de dar sellos, avisamos a quien la lleva y tiene 30 días para pedir y usar su premio. Luego se borra sola.')}`),
            submit: I18N.t('Retirar la tarjeta'),
          });
          if (!si) return;
          const x = await rpc('retire_stamp_card', { p_card: c.id }).catch((err) => ({ ok: false, error: err.message }));
          if (!x?.ok) { toast(errSellos(x?.error), true); return; }
          toast(x.deleted ? I18N.t('Tarjeta borrada')
            : I18N.t('Tarjeta retirada: se borra sola el {date}.').replace('{date}', diaRetira(x)));
          GUARDA = null;
          go('/panel/sellos');
          return;
        }
        await modal({
          title: 'Borrar la tarjeta',
          intro: esc(bi(`${n === 1 ? '1 persona tiene' : `${n} personas tienen`} sellos o un premio sin recoger en esta tarjeta. Apágala, o ponlas a 0 antes de borrarla.`,
            `${n === 1 ? '1 person has' : `${n} people have`} stamps or an uncollected reward on this card. Turn it off, or reset them to 0 before deleting it.`)),
          submit: 'Listo', cancel: null,
        });
        return;
      }
      toast(errSellos(r?.error), true);
    };
  }
}

/** Una tarjeta por dentro: cómo va, quién la lleva y lo que se hace a mano. */
// Quién lleva la tarjeta llega por partes (50 y «Ver más») y la búsqueda
// por nombre la hace la base (`stamp_card_customers`, con `total`).
const CLIENTES_POR_PARTE = 50;
const clientesTarjeta = (id, q = '', desde = 0, tam = CLIENTES_POR_PARTE) => rpc('stamp_card_customers', {
  p_card: id, p_q: q || null, p_limit: tam, p_offset: desde,
});
async function tarjetaClientes(v, id) {
  const [d, todas] = await Promise.all([
    clientesTarjeta(id),
    rpc('business_stamp_cards', { p_business: BIZ.id }).catch(() => null),
  ]);
  if (d?.ok === false) {
    if (d.error === 'not_authorized') { go('/panel/sellos'); return; }
    throw new Error(friendly(d.error));
  }
  const c = (todas?.cards || []).find((x) => x.id === id) || d.card;
  // Propietario o encargado: cambiar la tarjeta, entregar el premio sin
  // código, poner a 0 y ver los cambios a mano. El personal suma y quita.
  const edita = d.can_edit ?? gestiona();
  // Cada persona con su meta: quien empezó antes de subirla conserva la suya
  // (`stamp_card_customers` la trae; si no, la de la tarjeta).
  const conMeta = (p) => ({ ...p, goal: p.goal || c.goal });
  const gente = (d.customers || []).map(conMeta);
  // Cuántas hay (sin buscar) y cuántas coinciden con lo que se busca.
  const totalTodas = Number(d.total ?? gente.length) || 0;
  let total = totalTodas;
  let elegido = null;   // la persona abierta
  let q = '';

  v.innerHTML = `
    <p class="crumbs"><a href="/panel/sellos">${esc(I18N.t('Tarjetas de sellos'))}</a></p>
    <div class="page-head"><h1>${esc(c.name)}</h1>${estadoTarjeta(c)}<span class="spacer"></span>
      ${edita ? `<a class="btn sm ghost" href="/panel/sellos/${esc(c.id)}/editar">Editar</a>` : ''}</div>
    <p><b>${esc(metaPremio(c))}</b><br><span class="muted">${esc(filtroSellos(c, todas?.offers || []))}</span></p>
    <div id="cifras"></div>
    <div id="persona"></div>
    <div class="card"><div class="page-head" style="margin:0 0 10px"><h2 style="margin:0">Clientes</h2><span class="spacer"></span>
        <button class="btn sm primary" type="button" id="anadir">Añadir a alguien</button></div>
      <div id="buscaNuevos" hidden>
        <p class="hint">Gente que ya ha canjeado algo en tu negocio. Búscala por su nombre y ponle su primer sello.</p>
        <input type="search" id="qNuevos" placeholder="Buscar por nombre" aria-label="Buscar por nombre">
        <div id="nuevos"></div>
      </div>
      ${totalTodas > 6 ? '<input type="search" id="qGente" placeholder="Buscar por nombre" aria-label="Buscar por nombre" style="margin-bottom:10px">' : ''}
      <div id="gente"></div>
    </div>`;

  const pintaGente = () => {
    const lista = gente;
    $('#gente', v).innerHTML = !totalTodas
      ? `<p class="muted">${esc(I18N.t('Todavía nadie tiene sellos en esta tarjeta. Caen solos al validar códigos, o ponlos tú con «Añadir a alguien».'))}</p>`
      : !lista.length ? `<p class="muted">${esc(I18N.t('Nadie con ese nombre.'))}</p>`
      : table({
        cols: [
          { h: 'Persona', r: (p) => `<b class="title">${esc(p.name || I18N.t('Sin nombre'))}</b><span class="sub">${esc(p.changes?.[0] ? cambioTxt(p.changes[0]) : '')}</span>` },
          { h: 'Sellos', r: (p) => esc(premiosTxt(p)) },
          { h: '', r: (p) => `<button class="btn sm ghost" type="button" data-abre="${esc(p.user_id)}">${esc(I18N.t('Gestionar'))}</button>` },
        ],
        rows: lista,
      }) + (gente.length < total ? botonVerMas('gente') : '');
    $$('[data-abre]', v).forEach((b) => {
      b.onclick = () => { elegido = gente.find((p) => p.user_id === b.dataset.abre); pintaPersona(); };
    });
    const mas = $('[data-ver-mas="gente"]', v);
    if (mas) {
      mas.onclick = async () => {
        mas.disabled = true;
        const n = await clientesTarjeta(id, q, gente.length).catch((e) => { toast(friendly(e.message), true); return null; });
        if (!n?.ok) { mas.disabled = false; return; }
        gente.push(...(n.customers || []).map(conMeta));
        total = Number(n.total ?? total) || total;
        pintaGente();
      };
    }
  };

  // Las cifras de arriba también cambian al poner o quitar sellos a mano.
  const pintaCifras = () => {
    const caja = $('#cifras', v);
    if (!caja) return;
    caja.innerHTML = `<div class="kpis" style="margin-bottom:14px">
      <div class="kpi"><b>${fmtNum(c.people)}</b><span>Con sellos ahora</span></div>
      <div class="kpi"><b>${fmtNum(c.stamps)}</b><span>Sellos dados</span></div>
      <div class="kpi"><b>${fmtNum(c.rewards_given)}</b><span>Premios entregados</span></div>
      <div class="kpi"><b>${fmtNum(c.rewards_pending)}</b><span>Premios por recoger</span></div>
    </div>
    ${c.stamps ? `<p class="muted" style="margin-top:-6px">${esc(origenSellos(c))}</p>` : ''}`;
    I18N.translate(caja);
  };
  pintaCifras();

  const recarga = async () => {
    const [n, t] = await Promise.all([
      // Las que ya se veían (con la búsqueda), otra vez.
      clientesTarjeta(id, q, 0, Math.max(CLIENTES_POR_PARTE, gente.length)).catch(() => null),
      rpc('business_stamp_cards', { p_business: BIZ.id }).catch(() => null),
    ]);
    const nueva = (t?.cards || []).find((x) => x.id === id);
    if (nueva) { Object.assign(c, nueva); pintaCifras(); }
    if (!n?.ok) return;
    total = Number(n.total ?? total) || total;
    gente.splice(0, gente.length, ...(n.customers || []).map(conMeta));
    if (elegido) elegido = gente.find((p) => p.user_id === elegido.user_id) || elegido;
    pintaGente();
    pintaPersona();
  };

  const accion = async (fn, args, hecho) => {
    const r = await rpc(fn, args).catch((err) => ({ ok: false, error: err.message }));
    if (!r?.ok) { toast(errSellos(r?.error), true); return; }
    toast(hecho);
    if (elegido && typeof r.stamps === 'number') elegido = { ...elegido, stamps: r.stamps };
    await recarga();
  };

  function pintaPersona() {
    const caja = $('#persona', v);
    if (!elegido) { caja.innerHTML = ''; return; }
    const p = elegido;
    const nombre = p.name || I18N.t('Sin nombre');
    // Su meta (puede ser una anterior, más baja, si la tarjeta la subió).
    const meta = p.goal || c.goal;
    const puedeDar = p.stamps >= meta || p.rewards_pending > 0;
    caja.innerHTML = `<div class="card persona-sellos">
      <div class="page-head" style="margin:0"><h2 style="margin:0">${esc(nombre)}</h2><span class="spacer"></span>
        <button class="btn sm ghost" type="button" id="cierra">${esc(I18N.t('Cerrar'))}</button></div>
      ${huecos(p.stamps, meta)}
      <p><b>${esc(premiosTxt({ ...p, goal: meta }))}</b></p>
      <form id="fp" class="form persona-form">
        ${Contador.html({ name: 'n', etiqueta: I18N.t('¿Cuántos sellos?'), valor: 1, min: 1, max: 20,
    texto: (n) => (n === 1 ? bi('1 sello', '1 stamp') : bi(`${n} sellos`, `${n} stamps`)) })}
        <div class="f full dos-botones">
          <button class="btn" type="button" id="quita" ${p.stamps ? '' : 'disabled'}>Quitar</button>
          <button class="btn" type="button" id="pone">Añadir</button>
        </div>
        ${edita ? `<div class="f full"><button class="btn primary" type="button" id="da" ${puedeDar ? '' : 'disabled'}>Entregar el premio</button></div>
        <div class="f full"><button class="linkbtn peligro" type="button" id="cero" ${p.stamps ? '' : 'disabled'}>Poner a 0</button></div>` : ''}
      </form>
      ${edita ? `<h3>Cambios a mano</h3>
      ${p.changes?.length ? `<ul class="cambios">${p.changes.map((ch) => `<li>${esc(cambioTxt(ch))}</li>`).join('')}</ul>` : `<p class="muted">${esc(I18N.t('Nadie ha cambiado esta tarjeta a mano.'))}</p>`}`
    : `<p class="muted nota-personal">${esc(bi('Puedes sumar o quitar sellos para corregir un error; queda apuntado quién lo hace. Poner a 0, entregar el premio sin código y cambiar la tarjeta es cosa del propietario o de un encargado.',
      'You can add or remove stamps to fix a mistake; who does it is recorded. Resetting to 0, handing over the reward without a code and changing the card are for the owner or a manager.'))}</p>`}
    </div>`;
    I18N.translate(caja);
    const cuantos = () => Math.min(20, Math.max(1, Math.round(Number($('#fp [name=n]', v).value) || 1)));
    $('#cierra', v).onclick = () => { elegido = null; pintaPersona(); };
    // Enter en «¿Cuántos sellos?» suma (antes mandaba el formulario y
    // recargaba la página entera, sin sumar nada).
    $('#fp', v).onsubmit = (e) => { e.preventDefault(); $('#pone', v).click(); };
    // Cada botón, una vez cada vez: con doble clic se sumaban dos veces los
    // sellos o se entregaban dos premios (enBoton).
    $('#pone', v).onclick = (e) => enBoton(e.currentTarget, () => {
      const n = cuantos();
      return accion('adjust_stamps', { p_card: c.id, p_user: p.user_id, p_delta: n }, bi(n === 1 ? 'Sello añadido' : `${n} sellos añadidos`, n === 1 ? 'Stamp added' : `${n} stamps added`));
    });
    $('#quita', v).onclick = (e) => enBoton(e.currentTarget, async () => {
      const n = Math.min(cuantos(), p.stamps);
      if (!await confirmDlg(bi(`¿Quitar ${n === 1 ? '1 sello' : `${n} sellos`} a ${nombre}?`, `Remove ${n === 1 ? '1 stamp' : `${n} stamps`} from ${nombre}?`),
        esc(I18N.t('Queda apuntado quién lo ha hecho y cuándo.')), { danger: true, submit: 'Quitar' })) return;
      await accion('adjust_stamps', { p_card: c.id, p_user: p.user_id, p_delta: -n }, bi(n === 1 ? 'Sello quitado' : `${n} sellos quitados`, n === 1 ? 'Stamp removed' : `${n} stamps removed`));
    });
    if (edita) $('#da', v).onclick = (e) => enBoton(e.currentTarget, async () => {
      if (!await confirmDlg(bi(`¿Entregar el premio a ${nombre}?`, `Hand over the reward to ${nombre}?`),
        esc(p.rewards_pending
          ? bi(`«${c.reward}». Ya lo había pedido: su código queda canjeado.`, `“${c.reward}”. They had already claimed it: their code is marked as redeemed.`)
          : bi(`«${c.reward}». Se gastan ${meta} sellos y queda apuntado como entregado.`, `“${c.reward}”. ${meta} stamps are used and it is recorded as handed over.`)),
        { submit: 'Entregar' })) return;
      await accion('give_stamp_reward', { p_card: c.id, p_user: p.user_id }, 'Premio entregado');
    });
    if (edita) $('#cero', v).onclick = (e) => enBoton(e.currentTarget, async () => {
      if (!await confirmDlg(bi(`¿Poner a 0 la tarjeta de ${nombre}?`, `Reset ${nombre}’s card to 0?`),
        esc(bi(`${p.stamps === 1 ? 'Se le quita su sello.' : `Se le quitan sus ${p.stamps} sellos.`} Un premio ya pedido y sin recoger no se toca. Queda apuntado quién lo ha hecho y cuándo.`,
          `${p.stamps === 1 ? 'Their stamp is removed.' : `Their ${p.stamps} stamps are removed.`} A reward already claimed and not collected is kept. Who did it and when is recorded.`)),
        { danger: true, submit: 'Poner a 0' })) return;
      await accion('reset_stamps', { p_card: c.id, p_user: p.user_id }, 'Tarjeta a 0');
    });
    caja.scrollIntoView({ behavior: scrollSuave(), block: 'start' });
  }

  // Añadir a alguien: quien ya ha canjeado algo aquí y aún no está.
  let turno = 0;
  let espera = null;
  const buscaNuevos = async () => {
    const n = ++turno;
    const r = await rpc('stamp_card_candidates', { p_card: id, p_q: $('#qNuevos', v).value.trim() }).catch(() => null);
    if (n !== turno) return;
    const lista = r?.people || [];
    $('#nuevos', v).innerHTML = lista.length
      ? `<ul class="nuevos">${lista.map((p) => `<li><button class="linkbtn" type="button" data-nuevo="${esc(p.user_id)}">${esc(p.name || I18N.t('Sin nombre'))}</button>${p.last_visit ? ` <small class="muted">${esc(bi('Último canje: ', 'Last redemption: ') + fmtDate(p.last_visit))}</small>` : ''}</li>`).join('')}</ul>`
      : `<p class="muted">${esc(I18N.t($('#qNuevos', v).value.trim() ? 'Nadie con ese nombre ha canjeado nada aquí todavía.' : 'Todavía no hay nadie más que haya canjeado algo en tu negocio.'))}</p>`;
    $$('[data-nuevo]', v).forEach((b) => {
      b.onclick = () => {
        const p = lista.find((x) => x.user_id === b.dataset.nuevo);
        elegido = { user_id: p.user_id, name: p.name, stamps: 0, rewards_pending: 0, rewards_given: 0, changes: [] };
        $('#buscaNuevos', v).hidden = true;
        pintaPersona();
      };
    });
  };
  $('#anadir', v).onclick = () => {
    const caja = $('#buscaNuevos', v);
    caja.hidden = !caja.hidden;
    if (!caja.hidden) { $('#qNuevos', v).focus(); buscaNuevos(); }
  };
  $('#qNuevos', v).oninput = () => { clearTimeout(espera); espera = setTimeout(buscaNuevos, 300); };
  const qg = $('#qGente', v);
  // La búsqueda la hace la base (con todas, no solo las cargadas).
  let esperaGente = null;
  if (qg) {
    qg.oninput = () => {
      clearTimeout(esperaGente);
      esperaGente = setTimeout(async () => {
        const nq = qg.value.trim();
        if (nq === q) return;
        q = nq;
        const n = await clientesTarjeta(id, q).catch(() => null);
        if (!n?.ok || q !== nq) return;
        total = Number(n.total ?? 0) || 0;
        gente.splice(0, gente.length, ...(n.customers || []).map(conMeta));
        pintaGente();
      }, 300);
    };
  }
  pintaGente();
}

// Los catorce del Reglamento 1169/2011. Se declara lo que haya, no se
// adivina: equivocarse aquí puede mandar a alguien al hospital.
const ALERGENOS = [
  ['gluten', 'Gluten'], ['crustaceos', 'Crustáceos'], ['huevos', 'Huevos'],
  ['pescado', 'Pescado'], ['cacahuetes', 'Cacahuetes'], ['soja', 'Soja'],
  ['lacteos', 'Lácteos'], ['frutos_cascara', 'Frutos de cáscara'],
  ['apio', 'Apio'], ['mostaza', 'Mostaza'], ['sesamo', 'Sésamo'],
  ['sulfitos', 'Sulfitos'], ['altramuces', 'Altramuces'], ['moluscos', 'Moluscos'],
];
const nombreAlergeno = (k) => (ALERGENOS.find((a) => a[0] === k) || [k, k])[1];

/** Lo que va en la carta según el tipo de negocio (glosario): lo dice la
 * categoría (`features.menu_kind`, migración 20261275100000 de la app, que el
 * admin puede cambiar). Sin ello (una base sin la migración), lo de antes por
 * slug: comida y bebida → plato; tiendas, discotecas, música, librerías,
 * mercados, panaderías, heladerías, gastronomía y «Otros» → producto; el
 * resto → servicio. Lo mismo que `menuItemKind` en la app. */
const palabraCarta = (cat) => {
  const k = cat?.features?.menu_kind;
  if (['dish', 'product', 'service'].includes(k)) return k;
  const slug = cat?.slug;
  return ['restaurant', 'cafe', 'bar'].includes(slug) ? 'dish'
    : (!slug || ['shop', 'nightclub', 'music', 'books', 'market', 'bakery', 'icecream', 'gourmet', 'other'].includes(slug)) ? 'product' : 'service';
};
/** Cómo se llama la carta del negocio (Iván, 18-11; `MenuName` de la app):
 * 'menu' («Carta»), 'services' («Servicios y precios»), 'products'
 * («Productos y precios») o 'prices' («Precios y tarifas»), por su categoría
 * principal (`BIZ.category_id`, que trae `categoriaDelNegocio`). */
const tipoCarta = (catId = BIZ?.category_id) => KlendarCategorias.carta(CATS.find((c) => c.id === catId));
const TIPOS_CARTA = ['menu', 'services', 'products', 'prices'];
/** El texto de su tipo, de una lista ya traducida (con `bi` o `I18N.t`):
 * con dos, [carta, lo demás]; con cuatro, [carta, servicios, productos,
 * precios]. */
function segunCarta(textos, tipo = tipoCarta()) {
  const i = Math.max(0, TIPOS_CARTA.indexOf(tipo));
  return textos[textos.length === 2 ? Math.min(i, 1) : i];
}
/** «Carta», «Servicios y precios»… (en español; para `fila` y quien traduce). */
const CARTA_TITULO = ['Carta', 'Servicios y precios', 'Productos y precios', 'Precios y tarifas'];
const tituloCarta = (tipo = tipoCarta()) => segunCarta([bi('Carta', 'Menu'), bi('Servicios y precios', 'Services and prices'),
  bi('Productos y precios', 'Products and prices'), bi('Precios y tarifas', 'Prices and rates')], tipo);
/** ¿Lleva carta su tipo? (`features.menu` de su categoría principal; un
 * ayuntamiento o una asociación, no). Con algo ya puesto se ve igual. */
const cartaEncaja = (catId = BIZ?.category_id) => CATS.find((c) => c.id === catId)?.features?.menu !== false;
/** La categoría principal del negocio activo, una vez (`my_businesses` no la trae). */
async function categoriaDelNegocio() {
  if (BIZ.category_id === undefined) {
    const { data } = await sb.from('businesses').select('category_id').eq('id', BIZ.id).maybeSingle();
    BIZ.category_id = data?.category_id ?? null;
  }
  return BIZ.category_id;
}
const TEXTOS_CARTA = {
  dish: { add: 'Añadir plato', edit: 'Editar plato', col: 'Plato', ej: 'Tortilla de patata' },
  service: { add: 'Añadir servicio', edit: 'Editar servicio', col: 'Servicio', ej: '' },
  product: { add: 'Añadir producto', edit: 'Editar producto', col: 'Producto', ej: '' },
};

// ── Archivos de la carta (fotos y PDF) ──────────────────────────────────────
// Lo mismo que la app (migración 20261210100000): hasta 12, 10 MB cada uno y
// 40 MB entre todos (se avisa antes de subir). El tipo se mira en los
// primeros bytes, no en la extensión: JPEG, PNG, WebP, HEIC o PDF, nada más
// (ni ejecutables, ni HTML, ni SVG). Las fotos se vuelven a codificar en JPEG
// (2000 px de lado como mucho, calidad 0,85): eso quita el EXIF (el GPS). El
// HEIC, solo si el navegador sabe abrirlo (Safari). Los PDF van tal cual. Se
// suben a `<negocio>/carta/<uuid>.jpg|.pdf`.
const ACEPTA_CARTA = 'image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf';

/** Qué es un archivo por sus primeros bytes: 'image/jpeg', 'image/png',
 * 'image/webp', 'image/heic', 'application/pdf' o null (no se admite). */
async function tipoReal(file) {
  const h = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const en = (i, sig) => (typeof sig === 'string' ? [...sig].map((c) => c.charCodeAt(0)) : sig).every((x, k) => h[i + k] === x);
  if (en(0, [0xFF, 0xD8, 0xFF])) return 'image/jpeg';
  if (en(0, [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])) return 'image/png';
  if (en(0, 'RIFF') && en(8, 'WEBP')) return 'image/webp';
  if (en(4, 'ftyp') && ['heic', 'heix', 'hevc', 'heim', 'heis', 'mif1', 'msf1'].some((b) => en(8, b))) return 'image/heic';
  if (en(0, '%PDF-')) return 'application/pdf';
  return null;
}

/** Una foto, otra vez en JPEG (2000 px de lado como mucho, calidad 0,85) y
 * sin metadatos. null si el navegador no sabe abrirla (un HEIC en Chrome). */
async function fotoCartaJpeg(file) {
  let img = null;
  try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* sigue */ }
  if (!img) {
    const url = URL.createObjectURL(file);
    try {
      const el = new Image();
      el.src = url;
      await el.decode();
      img = el;
    } catch { img = null; } finally { URL.revokeObjectURL(url); }
  }
  if (!img) return null;
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return null;
  const k = Math.min(1, 2000 / Math.max(w, h));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.max(1, Math.round(w * k));
  lienzo.height = Math.max(1, Math.round(h * k));
  const ctx = lienzo.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
  if (typeof img.close === 'function') img.close();
  const blob = await new Promise((ok) => { try { lienzo.toBlob(ok, 'image/jpeg', 0.85); } catch { ok(null); } });
  return blob ? new File([blob], 'carta.jpg', { type: 'image/jpeg' }) : null;
}

/** Comprueba, prepara y sube los archivos elegidos. Devuelve los subidos
 * ({ kind, url, name, bytes }) en el orden elegido; lo que no vale lo dice. */
async function subeArchivosCarta(elegidos, hay, estado = () => {}) {
  const E = KlendarEnlaces;
  if (!elegidos.length) return [];
  const hueco = E.MAX_ARCHIVOS - hay.length;
  if (elegidos.length > hueco) {
    toast(hueco > 0 ? bi(`Caben ${hueco} más (como mucho 12 archivos). Los demás no se han subido.`, `Only ${hueco} more fit (12 files at most). The rest weren't uploaded.`)
      : friendly('menu_too_many_files'), true);
    elegidos = elegidos.slice(0, Math.max(0, hueco));
  }
  // Primero se prepara todo (tipo real, foto en JPEG) y se suman los pesos:
  // si no cabe, se avisa antes de subir nada.
  const listos = [];
  for (const f of elegidos) {
    const tipo = await tipoReal(f).catch(() => null);
    if (!tipo) { toast(`${f.name}: ${I18N.t(friendly('menu_file_type'))}`, true); continue; }
    if (tipo === 'application/pdf') {
      if (f.size > E.MAX_BYTES) { toast(`${f.name}: ${I18N.t(friendly('menu_file_too_big'))}`, true); continue; }
      const nombre = String(f.name || '').split(/[\\/]/).pop().slice(0, 120);
      // Con su tipo puesto: Storage guarda el de la subida y la base lo mira.
      listos.push({ kind: 'pdf', file: new File([f], nombre || 'carta.pdf', { type: 'application/pdf' }), name: nombre, ext: 'pdf', type: 'application/pdf' });
      continue;
    }
    estado(I18N.t('Preparando…'));
    const jpg = await fotoCartaJpeg(f);
    if (!jpg) { toast(I18N.t('No se puede leer esta foto en este navegador: conviértela a JPG.'), true); continue; }
    if (jpg.size > E.MAX_BYTES) { toast(`${f.name}: ${I18N.t(friendly('menu_file_too_big'))}`, true); continue; }
    listos.push({ kind: 'image', file: jpg, name: null, ext: 'jpg', type: 'image/jpeg' });
  }
  const yaPesan = hay.reduce((t, x) => t + (Number(x.bytes) || 0), 0);
  let total = yaPesan;
  const entran = [];
  for (const x of listos) {
    if (total + x.file.size > E.MAX_TOTAL) { toast(friendly('menu_files_too_big'), true); break; }
    total += x.file.size;
    entran.push(x);
  }
  const subidos = [];
  for (const [i, x] of entran.entries()) {
    estado(bi(`Subiendo ${i + 1} de ${entran.length}…`, `Uploading ${i + 1} of ${entran.length}…`));
    const path = `${BIZ.id}/carta/${crypto.randomUUID()}.${x.ext}`;
    // Su miniatura de 400 px antes, como las demás fotos (un PDF no lleva).
    if (x.kind !== 'pdf') await KFotos.subeMiniatura(path, x.file, (r, b) => sb.storage.from(BUCKET).upload(r, b, { contentType: 'image/jpeg' }));
    const { error } = await sb.storage.from(BUCKET).upload(path, x.file, { contentType: x.type });
    if (error) { toast(friendly(error.message), true); continue; }
    subidos.push({ kind: x.kind, url: sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl, ...(x.name ? { name: x.name } : {}), bytes: x.file.size });
  }
  estado('');
  return subidos;
}

/** La lista de archivos de la carta: miniatura (o el icono del PDF), nombre,
 * tamaño, «En revisión» si espera la moderación, y subir/bajar/quitar. */
function htmlArchivosCarta(archivos, canManage) {
  const E = KlendarEnlaces;
  if (!archivos.length) return `<p class="muted" style="margin:0">${esc(I18N.t('Todavía no has subido ningún archivo.'))}</p>`;
  return `<ul class="archivos-carta">${archivos.map((x, i) => {
    const pdf = x.kind === 'pdf';
    // Las fotos se numeran entre ellas («Foto 2»), sin contar los PDF.
    const nFoto = archivos.slice(0, i + 1).filter((y) => y.kind !== 'pdf').length;
    const nombre = pdf ? (x.name || 'PDF') : bi(`Foto ${nFoto}`, `Photo ${nFoto}`);
    return `<li>
      ${pdf ? `<a class="arch-mini pdf" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${E.iconoPdf(26)}</a>`
        : `<a class="arch-mini" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer"><img src="${esc(KFotos.mini(x.url))}" data-original="${esc(x.url)}" alt="" loading="lazy"></a>`}
      <span class="arch-txt"><b>${esc(nombre)}</b><small>${esc([pdf ? 'PDF' : '', E.tamano(x.bytes, I18N.lang)].filter(Boolean).join(' · '))}${x.pending ? ` <span class="tag st-pending">${esc(I18N.t('En revisión'))}</span>` : ''}</small></span>
      ${canManage ? `<span class="arch-acc"><button type="button" class="btn sm ghost" data-arch-sube="${i}" ${i === 0 ? 'disabled' : ''} aria-label="${esc(bi(`Subir «${nombre}»`, `Move “${nombre}” up`))}">↑</button>
        <button type="button" class="btn sm ghost" data-arch-baja="${i}" ${i === archivos.length - 1 ? 'disabled' : ''} aria-label="${esc(bi(`Bajar «${nombre}»`, `Move “${nombre}” down`))}">↓</button>
        <button type="button" class="btn sm ghost" data-arch-quitar="${i}" aria-label="${esc(bi(`Quitar «${nombre}»`, `Remove “${nombre}”`))}">${esc(I18N.t('Quitar'))}</button></span>` : ''}
    </li>`;
  }).join('')}</ul>`;
}

PAGES.carta = async (v) => {
  const canManage = ['owner', 'manager'].includes(BIZ.role);
  // La carta, a la vez y SIN «.catch»: si no llega, «Algo ha fallado» con
  // «Reintentar». Con una carta vacía en su lugar, guardar después de añadir
  // un plato mandaba solo ese plato y borraba la que había.
  const [ficha, enlacesNeg, cartaGuardada] = await Promise.all([
    sb.from('businesses').select('menu_url, menu_images, category_id').eq('id', BIZ.id).maybeSingle(),
    rpc('business_links', { p_id: BIZ.id }).catch(() => null),
    rpc('business_menu', { p_business: BIZ.id }),
  ]);
  if (ficha.data) BIZ.category_id = ficha.data.category_id ?? null;
  // «Carta», «Servicios y precios»… (Iván, 18-11): lo mismo por dentro.
  const tipo = tipoCarta();
  const carta2 = (textos) => segunCarta(textos, tipo);
  const tc = { ...TEXTOS_CARTA[palabraCarta(CATS.find((c) => c.id === ficha.data?.category_id))], tipo };
  const guardarTxt = carta2([bi('Guardar la carta', 'Save the menu'), bi('Guardar la lista', 'Save the price list')]);
  let carta = Array.isArray(cartaGuardada) ? cartaGuardada : [];
  // Los 14 alérgenos, solo en comida y bebida (Iván, 18-11). En otro tipo,
  // los que un plato ya tenga se siguen viendo y se pueden quitar.
  const conAlergenos = KlendarCategorias.alergenos(CATS.find((c) => c.id === BIZ.category_id));
  const verAlergenos = () => conAlergenos || carta.some((s) => (s.items || []).some((i) => (i.allergens || []).length));
  let enlace = ficha.data?.menu_url || '';
  // «Archivos de la carta»: fotos y PDF, en el orden en que se ven
  // (`business_menu_files`; el equipo ve también los que esperan la
  // moderación). Sin `business_links`, las fotos de antes.
  let archivos = Array.isArray(enlacesNeg?.menu_files)
    ? enlacesNeg.menu_files.map((x) => ({ ...x }))
    : (ficha.data?.menu_images || []).map((url) => ({ kind: 'image', url, bytes: 0 }));
  let sucia = false;

  // El enlace se guarda en la ficha (`update_business`, como el resto: ya no
  // se manda `menu_images`, que rellena la base con las fotos aprobadas); los
  // archivos, con `set_menu_files` (la lista entera, en orden); la carta
  // escrita, en su propia tabla. Todo con un solo botón.
  const guardaFicha = async () => {
    await rpc('update_business', { p_id: BIZ.id, p_patch: { menu_url: enlace.trim() } });
    const guardados = await rpc('set_menu_files', {
      p_business: BIZ.id, p_files: archivos.map((x) => ({ url: x.url, ...(x.name ? { name: x.name } : {}) })),
    });
    if (Array.isArray(guardados)) archivos = guardados;
  };

  // Un solo envío a la vez: el botón se bloquea mientras guarda (un segundo
  // clic mandaba la carta dos veces) y sigue bloqueado aunque se repinte.
  // Lo que se toque mientras tanto no se da por guardado.
  let guardando = false;
  /** Por qué no cabe la carta, con dónde está el problema (`save_business_menu` rechaza sin tocar lo guardado). */
  const porQueNo = (r) => {
    const n = r?.count;
    const max = r?.max;
    const seccion = r?.section || '';
    const plato = r?.item || '';
    switch (r?.error) {
      case 'too_many_dishes':
        return bi(`En «${seccion}» hay ${n} y caben ${max} por sección. Divídela en dos y vuelve a guardar: no se ha perdido nada.`,
          `“${seccion}” has ${n} and each section holds ${max}. Split it in two and save again: nothing has been lost.`);
      case 'too_many_sections':
        return max ? bi(`Hay ${n} secciones y caben ${max}. Junta alguna y vuelve a guardar: no se ha perdido nada.`,
          `There are ${n} sections and ${max} fit. Merge some and save again: nothing has been lost.`) : friendly(r.error);
      case 'menu_text_too_long': {
        const texto = r.field === 'section' ? seccion : plato;
        return r.field === 'description'
          ? bi(`La descripción de «${texto}» es demasiado larga: caben ${max} letras.`, `The description of “${texto}” is too long: ${max} characters fit.`)
          : bi(`«${texto}» es demasiado largo: caben ${max} letras.`, `“${texto}” is too long: ${max} characters fit.`);
      }
      case 'menu_name_missing':
        return seccion ? bi(`En «${seccion}» hay algo sin nombre. Pónselo o quítalo.`, `Something in “${seccion}” has no name. Add one or remove it.`)
          : bi('Hay una sección sin nombre. Pónselo o quítala.', 'A section has no name. Add one or remove it.');
      case 'menu_bad_price':
        return bi(`Revisa el precio de «${plato}».`, `Check the price of “${plato}”.`);
      default:
        return r?.error ? friendly(r.error) : 'No se ha podido guardar';
    }
  };
  const estadoCarta = () => JSON.stringify({ enlace: enlace.trim(), archivos: archivos.map((x) => [x.url, x.name || '']), carta });
  const guardar = async () => {
    if (guardando) return;
    guardando = true;
    const enviado = estadoCarta();
    const boton = $('#save', v);
    // La aguja en su sitio, sin cambiar de ancho (§4zzz-cargas; antes, el
    // texto pasaba a «Guardando…»).
    if (boton) { boton.disabled = true; boton.classList.add('mov-ocupado'); boton.setAttribute('aria-busy', 'true'); }
    let ok = false;
    try {
      await guardaFicha();
      const r = await rpc('save_business_menu', { p_business: BIZ.id, p_menu: JSON.parse(enviado).carta })
        .catch((e) => ({ ok: false, error: e.message }));
      ok = !!r?.ok;
      // Una base sin la migración 20261299805000 guarda 80 por sección y dice que sí: se cuenta lo que ha
      // guardado y, si falta algo, se dice y sigue aquí.
      const total = JSON.parse(enviado).carta.reduce((a, x) => a + (x.items || []).filter((i) => String(i.name || '').trim()).length, 0);
      const n = r?.items;
      if (ok && n != null && n < total) {
        ok = false;
        toast(bi(`Solo se han guardado ${n} de ${total}: hay una sección con demasiados. Divídela en dos y vuelve a guardar; lo que falta sigue aquí.`,
          `Only ${n} of ${total} were saved: one section has too many. Split it in two and save again; what is missing is still here.`), true);
      } else if (ok) { sucia = estadoCarta() !== enviado; toast(carta2([bi('Carta guardada', 'Menu saved'), bi('Lista guardada', 'Price list saved')])); }
      else toast(porQueNo(r), true);
    } catch (e) {
      toast(friendly(e.message), true);
    } finally {
      guardando = false;
      if (v.isConnected) {
        if (ok) pinta();
        else {
          // Sin repintar: lo escrito sigue ahí para volver a probar.
          const b = $('#save', v);
          if (b) { b.disabled = !sucia; b.classList.remove('mov-ocupado'); b.removeAttribute('aria-busy'); }
        }
      }
    }
  };

  // «Rellenar desde fotos» (panel/foto.js): lo revisado se añade sin guardar y sin quitar nada.
  const fotoCarta = canManage && window.KFotoRellena ? await KFotoRellena.estado() : null;
  const pinta = () => {
    v.innerHTML = `
      <div class="page-head"><h1>${esc(tituloCarta(tipo))}</h1><span class="spacer"></span>
        ${canManage ? `${fotoCarta?.available ? `<button class="btn sm" id="foto-carta">${esc(I18N.t('Rellenar desde fotos'))}</button>` : ''}<button class="btn sm" id="add-sec">Añadir sección</button>
        <button class="btn sm primary${guardando ? ' mov-ocupado' : ''}" id="save" ${sucia && !guardando ? '' : 'disabled'}${guardando ? ' aria-busy="true"' : ''}>${esc(guardarTxt)}</button>` : ''}</div>
      ${tipo !== 'menu' ? helpBox('Tú eliges cómo ponerla', bi('<p>Tres maneras, y puedes usar las que quieras a la vez: <b>escribir la lista</b> aquí, subir <b>fotos o un PDF</b> o poner un <b>enlace</b> a tu web. Escrita es lo que mejor se lee en el móvil.</p><p>Escrita, además, se puede buscar y la lee un lector de pantalla; si la escribes, es lo primero que se ve y los archivos y el enlace se quedan debajo. Si no te apetece, con una foto o un PDF vas servido.</p>',
        '<p>Three ways, and you can use as many as you like at once: <b>type the list</b> here, upload <b>photos or a PDF</b> or add a <b>link</b> to your website. Typed is what reads best on a phone.</p><p>Typed, it can also be searched and screen readers can read it; if you type it, it is shown first and the files and the link go below. If you would rather not, a photo or a PDF is enough.</p>'))
    : helpBox('Tú eliges cómo ponerla', bi('<p>Tres maneras, y puedes usar las que quieras a la vez: <b>escribirla</b> aquí, subir <b>fotos o un PDF</b> de tu carta o poner un <b>enlace</b> a tu web. Escrita es lo que mejor se lee en el móvil.</p><p>Escrita, además, se puede buscar y la lee un lector de pantalla; si la escribes, es lo primero que se ve y los archivos y el enlace se quedan debajo. Si no te apetece, con una foto o un PDF vas servido.</p><p>Los <b>alérgenos</b> son los catorce que obliga a declarar el Reglamento 1169/2011. Pon solo los que sepas seguro: aquí equivocarse no es una errata.</p>',
        '<p>Three ways, and you can use as many as you like at once: <b>type it</b> here, upload <b>photos or a PDF</b> of your menu or add a <b>link</b> to your website. Typed is what reads best on a phone.</p><p>Typed, it can also be searched and screen readers can read it; if you type it, it is shown first and the files and the link go below. If you would rather not, a photo or a PDF is enough.</p><p>The <b>allergens</b> are the fourteen that Regulation (EU) 1169/2011 requires you to declare. Only mark the ones you are sure about: a mistake here is not just a typo.</p>'))}

      <div class="card"><h2>${esc(carta2([bi('Archivos de la carta', 'Menu files'), bi('Archivos de la lista', 'Price list files')]))}</h2>
        <p class="muted" style="margin:0 0 8px">${esc(carta2([bi('Fotos de la carta de papel o un PDF. Hasta 12 archivos, 10 MB cada uno.', 'Photos of your paper menu or a PDF. Up to 12 files, 10 MB each.'), bi('Fotos de tu lista de precios en papel o un PDF. Hasta 12 archivos, 10 MB cada uno.', 'Photos of your paper price list or a PDF. Up to 12 files, 10 MB each.')]))}</p>
        ${htmlArchivosCarta(archivos, canManage)}
        ${canManage ? (archivos.length < KlendarEnlaces.MAX_ARCHIVOS
          ? `<p style="margin:10px 0 0"><label class="btn sm">${esc(I18N.t('Añadir archivos'))}<input type="file" id="menu-file" accept="${ACEPTA_CARTA}" multiple hidden></label>
            <span class="muted small" id="menu-subiendo" role="status"></span></p>`
          : `<p class="muted" style="margin:10px 0 0">${esc(I18N.t('Como mucho 12 archivos.'))}</p>`) : ''}</div>

      <div class="card"><h2>${esc(carta2([bi('Enlace a la carta', 'Link to your menu'), bi('Enlace a tus servicios', 'Link to your services'), bi('Enlace a tus productos', 'Link to your products'), bi('Enlace a tus precios', 'Link to your prices')]))}</h2>
        <p class="muted" style="margin:0 0 8px">${esc(carta2([bi('Si tu carta ya está en tu web, con pegar la dirección vale.', 'If your menu is already on your website, just paste the address.'), bi('Si tus precios ya están en tu web, con pegar la dirección vale.', 'If your prices are already on your website, just paste the address.')]))}</p>
        <label class="f"><span>Dirección</span>
          <input id="menu-url" type="url" value="${esc(enlace)}" placeholder="${tipo === 'menu' ? 'https://tubar.com/carta' : 'https://tuweb.com/precios'}" ${canManage ? '' : 'disabled'}></label></div>
      <h2 style="margin:24px 0 8px">Escrita</h2>
      ${carta.length ? carta.map((sec, si) => `
        <div class="card">
          <h2 style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${esc(sec.name)}
            ${canManage ? `<span class="spacer"></span>
              <button class="btn sm ghost" data-sec-up="${si}">↑</button>
              <button class="btn sm ghost" data-sec-down="${si}">↓</button>
              <button class="btn sm ghost" data-sec-edit="${si}">Renombrar</button>
              <button class="btn sm bad ghost" data-sec-del="${si}">Borrar</button>` : ''}</h2>
          ${table({
            cols: [
              { h: tc.col, r: (it) => `${it.image_url ? `<img class="thumb" src="${esc(KFotos.mini(it.image_url))}" data-original="${esc(it.image_url)}" alt="" loading="lazy">` : ''}<b class="title">${esc(it.name)}</b>${it.description ? `<span class="sub">${esc(it.description)}</span>` : ''}` },
              ...(verAlergenos() ? [{ h: 'Alérgenos', r: (it) => (it.allergens || []).length
                ? (it.allergens || []).map((a) => `<span class="tag">${esc(nombreAlergeno(a))}</span>`).join(' ')
                : '<span class="muted">—</span>' }] : []),
              { h: 'Precio', num: true, r: (it) => it.price_cents == null ? '—' : fmtMoney(it.price_cents) },
              { h: '', r: (it, ii) => canManage ? `<div class="actions">
                  <button class="btn sm ghost" data-item-photo="${si}:${ii}">${it.image_url ? 'Cambiar foto' : 'Poner foto'}</button>
                  ${it.image_url ? `<button class="btn sm ghost" data-item-nophoto="${si}:${ii}">Quitar foto</button>` : ''}
                  <button class="btn sm ghost" data-item-edit="${si}:${ii}">Editar</button>
                  <button class="btn sm bad ghost" data-item-del="${si}:${ii}">Borrar</button></div>` : '' },
            ],
            rows: sec.items || [],
            empty: 'Esta sección está vacía.',
          })}
          ${canManage ? `<p style="margin:10px 0 0"><button class="btn sm" data-item-add="${si}">${esc(I18N.t(tc.add))}</button></p>` : ''}
        </div>`).join('')
        : `<div class="card"><p class="muted" style="margin:0"><span>${esc(carta2([bi('Todavía no has escrito la carta.', "You haven't written the menu yet."), bi('Todavía no has escrito nada.', "You haven't written anything yet.")]))}</span> ${canManage ? `<span>${esc(carta2(
    ['Empieza por una sección: «Para picar», «Bocadillos», «Bebidas»…', 'Empieza por una sección: «Consultas», «Tratamientos», «Lo más pedido»…', 'Empieza por una sección: «Lo más vendido», «De temporada», «Para regalar»…', 'Empieza por una sección: «Entradas», «Cuotas», «Cursos»…'],
    ['Start with a section: “Starters”, “Sandwiches”, “Drinks”…', 'Start with a section: “Consultations”, “Treatments”, “Most popular”…', 'Start with a section: “Best sellers”, “Seasonal”, “Gifts”…', 'Start with a section: “Tickets”, “Memberships”, “Courses”…']))}</span>` : ''}</p></div>`}
      ${sucia ? '<p class="muted">Hay cambios sin guardar.</p>' : ''}`;

    if (!canManage) return;
    $('#save', v).onclick = guardar;
    const fotoBtn = $('#foto-carta', v);
    if (fotoBtn) {
      fotoBtn.onclick = () => KFotoRellena.carta(v, {
        st: fotoCarta, tc, alergenos: conAlergenos,
        alTerminar: (leida) => {
          if (leida?.length) {
            carta = KFotoRellena.mezcla(carta, leida);
            sucia = true;
            toast(carta2([bi('Añadido. Guarda la carta para que se vea.', 'Added. Save the menu so it shows.'), bi('Añadido. Guarda la lista para que se vea.', 'Added. Save the price list so it shows.')]));
          }
          pinta();
        },
      });
    }
    $('#menu-url', v).oninput = (e) => {
      enlace = e.target.value;
      if (!sucia) { sucia = true; $('#save', v).disabled = guardando; }
    };
    // Archivos de la carta: subir/bajar, quitar y añadir (se suben al
    // momento; la lista se guarda con «Guardar la carta»).
    const mueve = (i, j, foco) => {
      [archivos[i], archivos[j]] = [archivos[j], archivos[i]];
      sucia = true; pinta();
      const el = $(foco, v);
      (el && !el.disabled ? el : $('#menu-file', v)?.closest('label'))?.focus();
    };
    $$('[data-arch-sube]', v).forEach((b) => { b.onclick = () => { const i = +b.dataset.archSube; mueve(i, i - 1, `[data-arch-sube="${i - 1}"]`); }; });
    $$('[data-arch-baja]', v).forEach((b) => { b.onclick = () => { const i = +b.dataset.archBaja; mueve(i, i + 1, `[data-arch-baja="${i + 1}"]`); }; });
    $$('[data-arch-quitar]', v).forEach((b) => { b.onclick = () => {
      archivos.splice(+b.dataset.archQuitar, 1); sucia = true; pinta();
    }; });
    const file = $('#menu-file', v);
    if (file) file.onchange = async (e) => {
      const nuevos = await subeArchivosCarta([...e.target.files], archivos, (txt) => {
        const st = $('#menu-subiendo', v);
        if (st) st.textContent = txt;
      });
      if (!nuevos.length) { pinta(); return; }
      archivos = [...archivos, ...nuevos];
      sucia = true; pinta();
    };
    $('#add-sec', v).onclick = async () => {
      const r = await modal({ title: 'Nueva sección', fields: [{ name: 'name', label: 'Nombre', required: true, placeholder: 'Para picar', maxlength: 60 }] });
      if (!r?.name) return;
      carta = [...carta, { name: r.name, items: [] }];
      sucia = true; pinta();
    };
    $$('[data-sec-edit]', v).forEach((b) => { b.onclick = async () => {
      const i = +b.dataset.secEdit;
      const r = await modal({ title: 'Renombrar sección', fields: [{ name: 'name', label: 'Nombre', value: carta[i].name, required: true, maxlength: 60 }] });
      if (!r?.name) return;
      carta[i].name = r.name; sucia = true; pinta();
    }; });
    // Quitar una sección se deshace (no se guarda hasta «Guardar»): sin
    // preguntar, con «Deshacer» en el aviso. Como la app.
    $$('[data-sec-del]', v).forEach((b) => { b.onclick = () => {
      const i = +b.dataset.secDel;
      const [quitada] = carta.splice(i, 1);
      sucia = true; pinta();
      toastDeshacer(bi(`Sección «${quitada.name}» quitada`, `Section “${quitada.name}” removed`), () => {
        if (!v.isConnected) return;
        carta.splice(Math.min(i, carta.length), 0, quitada);
        sucia = true; pinta();
      });
    }; });
    $$('[data-sec-up]', v).forEach((b) => { b.onclick = () => {
      const i = +b.dataset.secUp;
      if (i === 0) return;
      [carta[i - 1], carta[i]] = [carta[i], carta[i - 1]]; sucia = true; pinta();
    }; });
    $$('[data-sec-down]', v).forEach((b) => { b.onclick = () => {
      const i = +b.dataset.secDown;
      if (i >= carta.length - 1) return;
      [carta[i + 1], carta[i]] = [carta[i], carta[i + 1]]; sucia = true; pinta();
    }; });

    const editaPlato = async (si, ii) => {
      const it = ii == null ? { allergens: [] } : carta[si].items[ii];
      const r = await modal({
        title: ii == null ? tc.add : tc.edit,
        fields: [
          { name: 'name', label: 'Nombre', value: it.name, required: true, placeholder: tc.ej, maxlength: 80 },
          { name: 'description', label: 'Descripción (opcional)', value: it.description || '', maxlength: 200 },
          { name: 'price', label: 'Precio (€)', value: textoTicket(it.price_cents) },
          ...ALERGENOS.filter((a) => conAlergenos || (it.allergens || []).includes(a[0])).map((a) => ({
            name: `a_${a[0]}`, type: 'checkbox', label: a[1],
            value: (it.allergens || []).includes(a[0]),
          })),
        ],
      });
      if (!r?.name) return;
      const precio = String(r.price || '').replace(',', '.').trim();
      const plato = {
        name: r.name,
        description: r.description || null,
        price_cents: precio === '' ? null : Math.round(parseFloat(precio) * 100),
        allergens: ALERGENOS.filter((a) => r[`a_${a[0]}`]).map((a) => a[0]),
        image_url: it.image_url || null,
        is_available: true,
      };
      if (Number.isNaN(plato.price_cents)) plato.price_cents = null;
      if (ii == null) carta[si].items = [...(carta[si].items || []), plato];
      else carta[si].items[ii] = { ...it, ...plato };
      sucia = true; pinta();
    };
    $$('[data-item-add]', v).forEach((b) => { b.onclick = () => editaPlato(+b.dataset.itemAdd, null); });
    $$('[data-item-edit]', v).forEach((b) => { b.onclick = () => {
      const [si, ii] = b.dataset.itemEdit.split(':').map(Number);
      editaPlato(si, ii);
    }; });
    // La foto se sube al momento; el resto de la carta se guarda al final.
    $$('[data-item-photo]', v).forEach((b) => { b.onclick = () => {
      const [si, ii] = b.dataset.itemPhoto.split(':').map(Number);
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = async () => {
        if (!input.files?.[0]) return;
        const f = await KFotos.reduce(input.files[0], KFotos.TAM.plato);
        if (f.size > 5 * 1024 * 1024) { toast('Esa foto pesa más de 5 MB.', true); return; }
        const ext = (f.name.split('.').pop() || 'jpg').toLowerCase();
        const path = `${BIZ.id}/plato-${crypto.randomUUID()}.${ext}`;
        await KFotos.subeMiniatura(path, f, (r, b) => sb.storage.from(BUCKET).upload(r, b, { contentType: 'image/jpeg' }));
        const { error } = await sb.storage.from(BUCKET).upload(path, f, { contentType: f.type });
        if (error) { toast(friendly(error.message), true); return; }
        carta[si].items[ii].image_url = sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
        sucia = true; pinta();
      };
      input.click();
    }; });
    $$('[data-item-nophoto]', v).forEach((b) => { b.onclick = () => {
      const [si, ii] = b.dataset.itemNophoto.split(':').map(Number);
      carta[si].items[ii].image_url = null; sucia = true; pinta();
    }; });
    $$('[data-item-del]', v).forEach((b) => { b.onclick = () => {
      const [si, ii] = b.dataset.itemDel.split(':').map(Number);
      carta[si].items.splice(ii, 1); sucia = true; pinta();
    }; });
  };

  pinta();
};

// `/panel/cartel/<id>` (direcciones viejas): el cartel de una publicación ya no
// se pinta dentro del panel, va a «Imprimir cartel» de la web, que es el
// mismo de la app (A4 o A3, ocho idiomas; §4zzz-cartel). Sin dejar la vieja
// en el historial.
PAGES.cartel = async (v, offerId) => {
  const o = await miPublicacion(offerId);
  // Una oferta de RRPP no tiene cartel: sin el enlace de un RRPP, su QR no
  // la abriría (cada RRPP tiene el suyo en «RRPP»).
  if (!o || o.audience === 'promoters') { go(o ? '/panel/rrpp' : '/panel/publicar'); return; }
  const motivo = cartelNoMotivo(o);
  if (motivo) { toast(motivo); go('/panel/publicar', true); return; }
  location.replace(cartelPubUrl(o.id));
};

// ── El cartel del local ─────────────────────────────────────────────────────
// Un folio con el QR del local (klendar.app/v/<código>): quien lo escanea ve
// tu ficha y, si alguna tarjeta de sellos lo tiene activado, se lleva un
// sello por visita. Se imprime en la web (`/cartel/local/<código>`), en A4 o
// cuatro por folio para las mesas. Lo mismo que «Cartel del local» en la app.
PAGES['cartel-local'] = async (v) => {
  const d = await rpc('business_visit_qr', { p_business: BIZ.id });
  if (d?.ok === false) throw new Error(friendly(d.error));
  const base = I18N.web('/cartel/local/', '/en/poster/venue/');
  const url = `https://klendar.app/v/${d.token}`;
  if (typeof esEntidad === 'function' && esEntidad()) { cartelAgenda(v, d, base, url); return; }
  const tarjetas = d.visit_cards || [];
  const nombres = tarjetas.map((c) => c.name).join(', ');
  const n = d.visit_stamps_30d || 0;
  v.innerHTML = `
    <p class="crumbs"><a href="/panel/ficha">${esc(I18N.t('Tu ficha'))}</a> · <a href="/panel/sellos">${esc(I18N.t('Tarjetas de sellos'))}</a></p>
    <div class="page-head"><h1>Cartel del local</h1></div>
    ${helpBox('¿Para qué sirve?', segunCarta([bi('<p>Para la barra, la puerta o las mesas. Quien lo escanea con la cámara del móvil ve tu ficha: carta, fotos, publicaciones y reseñas. Desde ahí puede añadirte a favoritos.</p><p>Si una tarjeta de sellos tiene activado <b>«También por visita con el QR del local»</b>, además se lleva un sello, como mucho uno al día. Para eso comprobamos que está en tu local con la ubicación de su móvil (no la guardamos).</p>', '<p>For the counter, the door or the tables. Whoever scans it with their phone camera sees your profile: menu, photos, publications and reviews. From there they can add you to their favourites.</p><p>If a stamp card has <b>“Also per visit with the venue QR code”</b> turned on, they also get a stamp, one a day at most. To do that we check they are at your place with their phone’s location (we don’t store it).</p>'), bi('<p>Para la barra, la puerta o las mesas. Quien lo escanea con la cámara del móvil ve tu ficha: precios, fotos, publicaciones y reseñas. Desde ahí puede añadirte a favoritos.</p><p>Si una tarjeta de sellos tiene activado <b>«También por visita con el QR del local»</b>, además se lleva un sello, como mucho uno al día. Para eso comprobamos que está en tu local con la ubicación de su móvil (no la guardamos).</p>', '<p>For the counter, the door or the tables. Whoever scans it with their phone camera sees your profile: prices, photos, publications and reviews. From there they can add you to their favourites.</p><p>If a stamp card has <b>“Also per visit with the venue QR code”</b> turned on, they also get a stamp, one a day at most. To do that we check they are at your place with their phone’s location (we don’t store it).</p>')]))}
    <div class="card cartel-local">
      <div id="qr" class="cl-qr" role="img" aria-label="QR ${esc(url)}"></div>
      <div class="cl-txt">
        <p><b>${esc(tarjetas.length ? bi(`Sellan por visita: ${nombres}`, `Stamp per visit: ${nombres}`)
          : I18N.t('Ninguna tarjeta de sellos da sello por visita, así que el cartel solo invita a ver tu ficha. Actívalo al crear o editar una tarjeta.'))}</b></p>
        ${tarjetas.length ? `<p class="muted">${esc(bi(
          n === 0 ? 'Ningún sello por visita en los últimos 30 días' : n === 1 ? '1 sello por visita en los últimos 30 días' : `${fmtNum(n)} sellos por visita en los últimos 30 días`,
          n === 0 ? 'No stamps from visits in the last 30 days' : n === 1 ? '1 stamp from visits in the last 30 days' : `${fmtNum(n)} stamps from visits in the last 30 days`))}</p>` : ''}
        <p class="acciones">
          <a class="btn primary" href="${base}${esc(d.token)}" target="_blank" rel="noopener">Imprimir en A4</a>
          <a class="btn" href="${base}${esc(d.token)}?mesa=1" target="_blank" rel="noopener">Imprimir tamaño mesa</a>
        </p>
        <p class="hint">Tamaño mesa: cuatro por folio, para recortar y poner en las mesas.</p>
        <p class="cartel-url">${esc(url)}</p>
      </div>
    </div>
    ${d.can_change ? `<div class="card">
      <h2 style="margin-top:0">Cambiar el QR</h2>
      <p class="muted">Si alguien lo usa sin venir (por ejemplo, con una foto del cartel), cámbialo: el cartel impreso deja de dar sellos al momento y tendrás que imprimir el nuevo.</p>
      <button class="btn bad ghost" type="button" id="cambiar">Cambiar el QR</button>
    </div>` : ''}`;

  // El QR se dibuja aquí mismo, sin mandar la dirección a ningún sitio.
  const qr = window.qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  $('#qr', v).innerHTML = qr.createSvgTag({ cellSize: 6, margin: 0, scalable: true });

  const cambiar = $('#cambiar', v);
  if (cambiar) {
    cambiar.onclick = async () => {
      if (!await confirmDlg(I18N.t('¿Cambiar el QR del local?'),
        esc(I18N.t('El cartel que tienes impreso dejará de valer al momento y tendrás que imprimir el nuevo. Hazlo si alguien lo usa sin venir (por ejemplo, con una foto del cartel).')),
        { danger: true, submit: 'Cambiar' })) return;
      const r = await rpc('rotate_visit_qr', { p_business: BIZ.id }).catch((err) => ({ ok: false, error: err.message }));
      if (!r?.ok) { toast(friendly(r?.error), true); return; }
      toast('QR cambiado. Imprime el cartel nuevo.');
      route();
    };
  }
};

/** El cartel de una entidad: «Sigue nuestra agenda», con el mismo QR (lleva
 * a su ficha con todo lo que publica), sin dirección ni sellos. Se imprime
 * en la web con `?agenda=1`. Como la app (Iván, 20-11; §4zzz-propent). */
function cartelAgenda(v, d, base, url) {
  const q = (mesa) => `${base}${esc(d.token)}?agenda=1${mesa ? '&mesa=1' : ''}`;
  v.innerHTML = `
    <p class="crumbs"><a href="/panel/negocio/en-el-local">${esc(bi('Pantallas y gente', 'Screens and people'))}</a></p>
    <div class="page-head"><h1>${esc(I18N.t('Cartel «Sigue nuestra agenda»'))}</h1></div>
    ${helpBox('¿Para qué sirve?', `<p>${esc(I18N.t('Para el tablón de anuncios, la entrada o tus actividades. Quien lo escanea con la cámara del móvil ve tu ficha con todo lo que publicas y puede seguirte para enterarse de lo próximo.'))}</p>`)}
    <div class="card cartel-local">
      <div id="qr" class="cl-qr" role="img" aria-label="QR ${esc(url)}"></div>
      <div class="cl-txt">
        <p><b>${esc(I18N.t('Sigue nuestra agenda'))}</b></p>
        <p class="muted">${esc(I18N.t('Escanea para ver todo lo que organizamos y seguirnos'))}</p>
        <p class="acciones">
          <a class="btn primary" href="${q(false)}" target="_blank" rel="noopener">Imprimir en A4</a>
          <a class="btn" href="${q(true)}" target="_blank" rel="noopener">Imprimir tamaño mesa</a>
        </p>
        <p class="hint">${esc(I18N.t('Tamaño mesa: cuatro por folio, para recortar.'))}</p>
        <p class="cartel-url">${esc(url)}</p>
      </div>
    </div>`;
  const qr = window.qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  $('#qr', v).innerHTML = qr.createSvgTag({ cellSize: 6, margin: 0, scalable: true });
}

// ── Poner en la tele ────────────────────────────────────────────────────────
// «Klendar en la tele del local»: klendar.app/tv abierto en la tele enseña un
// código de 6 cifras (y un QR a klendar.app/tv/enlazar/<código>, que trae
// aquí con `?codigo=`). Al escribirlo, esa tele queda enlazada a este local
// y enseña sus publicaciones activas. Desvincular la deja al momento sin
// nada. Lo mismo que «Poner en la tele» en «Mi negocio» de la app.
const ERR_TELE = {
  code_not_found: 'Ese código no existe o ha caducado. Mira el que sale ahora en la tele.',
  too_many_screens: 'Ya tienes 10 teles enlazadas. Desvincula alguna para enlazar otra.',
  rate_limited: 'Demasiados intentos. Espera unos minutos y vuelve a probar.',
  forbidden: 'Solo el propietario o un encargado pueden enlazar teles.',
  invalid_seconds: 'Elige 8, 12, 20 o 30 segundos.',
  name_too_long: 'El nombre puede tener 40 caracteres como mucho.',
};
const haceTele = (iso) => {
  if (!iso) return I18N.t('Aún no se ha conectado');
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 60) return bi(`Vista por última vez hace ${Math.max(1, min)} min`, `Last seen ${Math.max(1, min)} min ago`);
  const h = Math.round(min / 60);
  if (h < 48) return bi(`Vista por última vez hace ${h} h`, `Last seen ${h} h ago`);
  return bi(`Vista por última vez el ${fmtDate(iso)}`, `Last seen on ${fmtDate(iso)}`);
};
PAGES.tele = async (v) => {
  const codigo = (new URLSearchParams(location.search).get('codigo') || '').replace(/\D/g, '').slice(0, 6);
  const [lista, sitio] = await Promise.all([
    rpc('tv_screens_list', { p_business: BIZ.id }),
    rpc('business_crowd_status', { p_business: BIZ.id }).catch(() => null),
  ]);
  if (lista?.ok === false) throw new Error(I18N.t(ERR_TELE[lista.error] || 'No se ha podido cargar. Prueba otra vez.'));
  const teles = lista?.screens || [];
  v.innerHTML = `
    <div class="page-head"><h1>Poner en la tele</h1></div>
    ${helpBox('¿Cómo funciona?', bi(
    '<p>Abre <b>klendar.app/tv</b> en el navegador de la tele (o en un Chromecast o un Fire TV). Saldrá un código de 6 cifras: escríbelo aquí o escanea el QR con la cámara del móvil.</p><p>La tele enseña tus publicaciones activas a pantalla completa, con su diseño y la cuenta atrás de las ofertas, y un QR para que la gente las consiga o te añada a favoritos. Cambia sola y se actualiza sola cuando publicas algo o termina. Sin publicaciones, enseña tu logo. No enseña ofertas de RRPP, ni exclusivas, ni nada +18 si tu local no es +18.</p><p>La tele no entra con tu cuenta: solo puede enseñar lo público de tu local. Si la cambias de sitio o la vendes, desvincúlala aquí.</p>',
    '<p>Open <b>klendar.app/tv</b> in the TV’s browser (or on a Chromecast or Fire TV). A 6-digit code will appear: type it in here or scan the QR code with your phone camera.</p><p>The TV shows your active publications full screen, with their design and the offer countdown, plus a QR code so people can get them or add you to their favourites. It moves on by itself and updates itself when you publish something or it ends. With nothing published, it shows your logo. It never shows promoter offers, exclusives or anything 18+ unless your place is 18+.</p><p>The TV doesn’t log in with your account: it can only show what’s public about your place. If you move it or sell it, unlink it here.</p>'))}
    <div class="card">
      <h2 style="margin-top:0">Enlazar una tele</h2>
      <!-- Como la app: solo el código; el nombre («Tele 1») se cambia en Ajustes. -->
      <form id="enlazar" class="form" autocomplete="off">
        <label class="f"><span>Código de la tele</span><input name="code" inputmode="numeric" maxlength="7" placeholder="123 456" value="${esc(codigo)}" required aria-describedby="teleAyuda"></label>
        <p class="hint full" id="teleAyuda">${esc(I18N.t('El que sale en la tele al abrir klendar.app/tv. Cambia cada 10 minutos.'))}</p>
        <div class="full"><button class="btn primary" type="submit">Enlazar</button> <span id="msg" class="err" role="alert"></span></div>
      </form>
    </div>
    <div class="card">
      <h2 style="margin-top:0">Tus teles</h2>
      ${teles.length ? `<ul class="teles">${teles.map((t, i) => `<li class="tele">
        <span class="tele-ic">${svg('tele', 24)}</span>
        <div class="tele-txt"><b>${esc(t.name)}</b>
          <span class="muted small">${t.online ? `<span class="tele-on">${esc(I18N.t('Conectada ahora'))}</span>` : esc(haceTele(t.last_seen_at))} · ${esc(bi(`Cambia cada ${t.seconds} s`, `Changes every ${t.seconds} s`))}</span></div>
        <span class="actions"><button class="btn sm" type="button" data-ajustes="${i}">Ajustes</button><button class="btn sm" type="button" data-quitar="${i}">Desvincular</button></span>
      </li>`).join('')}</ul>` : `<p class="muted" style="margin:0">${esc(I18N.t('Todavía no has enlazado ninguna tele.'))}</p>`}
    </div>`;

  const f = $('#enlazar', v);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const msg = $('#msg', f);
    msg.textContent = '';
    const code = String(f.elements.code.value || '').replace(/\D/g, '');
    if (code.length !== 6) { msg.textContent = I18N.t('Escribe las 6 cifras que salen en la tele.'); f.elements.code.focus(); return; }
    const r = await rpc('tv_pair_claim', { p_code: code, p_business: BIZ.id, p_name: null })
      .catch((err) => ({ ok: false, error: err.message }));
    if (!r?.ok) { msg.textContent = I18N.t(ERR_TELE[r?.error] || friendly(r?.error)); return; }
    toast(I18N.t('¡Listo! La tele ya enseña tus publicaciones.'));
    // Sin `?codigo=` en la dirección: si se recarga, no vuelve a probarlo.
    if (new URLSearchParams(location.search).has('codigo')) cambiaDireccion('/panel/tele');
    route();
  };

  $$('[data-quitar]', v).forEach((b) => { b.onclick = async () => {
    const t = teles[+b.dataset.quitar];
    if (!(await confirmDlg(bi(`¿Desvincular «${t.name}»?`, `Unlink “${t.name}”?`),
      esc(I18N.t('La tele dejará de enseñar tus publicaciones al momento y volverá a enseñar un código.')),
      { submit: 'Desvincular', danger: true }))) return;
    const r = await rpc('tv_unlink', { p_screen: t.id }).catch(() => null);
    if (!r?.ok) { toast(I18N.t(ERR_TELE[r?.error] || 'No se ha podido guardar'), true); return; }
    toast(I18N.t('Tele desvinculada')); route();
  }; });

  $$('[data-ajustes]', v).forEach((b) => { b.onclick = async () => {
    const t = teles[+b.dataset.ajustes];
    const campos = [
      { name: 'name', label: 'Nombre', value: t.name, maxlength: 40, required: true },
      { name: 'seconds', label: 'Cambia cada', type: 'select', value: String(t.seconds), options: [8, 12, 20, 30].map((n) => [String(n), `${n} s`]) },
    ];
    // «¿Hay sitio ahora?» solo si el local lo usa (Tu ficha → Cómo es tu local).
    if (sitio?.enabled) campos.push({ name: 'crowd', label: I18N.t('Enseñar «¿Hay sitio ahora?»'), type: 'checkbox', value: t.show_crowd });
    const d = await modal({ title: I18N.t('Ajustes de la tele'), fields: campos });
    if (!d) return;
    const r = await rpc('tv_screen_update', {
      p_screen: t.id, p_name: d.name, p_seconds: Number(d.seconds), p_show_crowd: sitio?.enabled ? !!d.crowd : null,
    }).catch(() => null);
    if (!r?.ok) { toast(I18N.t(ERR_TELE[r?.error] || 'No se ha podido guardar'), true); return; }
    toast('Guardado'); route();
  }; });
};

PAGES.novedades = async (v) => {
  const canManage = ['owner', 'manager'].includes(BIZ.role);
  const { data: posts } = await sb.from('business_posts')
    .select('id, body, image_url, created_at, moderation_status')
    .eq('business_id', BIZ.id).order('created_at', { ascending: false }).limit(50);

  const escribe = async (post) => {
    const foto = `<label class="f"><span>${esc(I18N.t('Foto'))} <small>(${esc(I18N.t('opcional'))})</small></span><input type="file" name="foto" accept="image/*"></label>
      ${post?.image_url ? `<label class="f" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="quitaFoto"><span>${esc(I18N.t('Quitar la foto que tiene'))}</span></label>` : ''}`;
    const abierto = modal({
      title: post ? 'Editar novedad' : 'Nueva novedad',
      intro: 'Una nota corta que sale en tu ficha: «hoy hay pulpo», «cerramos el lunes por obras», «ya tenemos terraza».',
      fields: [{ name: 'body', label: 'Qué cuentas', type: 'textarea', value: post?.body || '', maxlength: 1000 }],
      html: foto,
      submit: post ? 'Guardar' : 'Publicar',
    });
    I18N.translate($('#modal'));
    const campoFoto = $('#modal [name=foto]');
    const campoQuita = $('#modal [name=quitaFoto]');
    const r = await abierto;
    if (!r) return;
    const elegida = campoFoto?.files?.[0];
    const texto = (r.body || '').trim();
    // Texto, foto o las dos cosas (como en la app); vacía del todo, no.
    if (!texto && !elegida && !(post?.image_url && !campoQuita?.checked)) {
      toast('Escribe algo o añade una foto.', true); return;
    }
    try {
      let image = post ? post.image_url : null;
      if (campoQuita?.checked) image = null;
      if (elegida) {
        const archivo = await KFotos.reduce(elegida, KFotos.TAM.foto);
        if (archivo.size > 5 * 1024 * 1024) { toast('Esa foto pesa más de 5 MB.', true); return; }
        const ext = (archivo.name.split('.').pop() || 'jpg').toLowerCase();
        const path = `${BIZ.id}/posts/${crypto.randomUUID()}.${ext}`;
        await KFotos.subeMiniatura(path, archivo, (r, b) => sb.storage.from(BUCKET).upload(r, b, { contentType: 'image/jpeg' }));
        const { error: up } = await sb.storage.from(BUCKET).upload(path, archivo, { contentType: archivo.type });
        if (up) throw new Error(up.message);
        image = sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      }
      const fila = { body: texto || null, image_url: image };
      const { data: guardada, error } = post
        ? await sb.from('business_posts').update(fila).eq('id', post.id).select('moderation_status, moderation_flags').single()
        : await sb.from('business_posts').insert({ business_id: BIZ.id, ...fila }).select('moderation_status, moderation_flags').single();
      if (error) throw new Error(error.message);
      // Lo marcado no se publica hasta revisarlo, con el motivo (como en la app).
      const marcas = guardada?.moderation_flags || [];
      toast(guardada?.moderation_status !== 'pending' ? 'Hecho'
        : marcas.includes('offensive')
          ? 'Lo revisamos antes de publicarlo porque puede contener lenguaje ofensivo. Normalmente en menos de 24 h.'
          // Sin marca (el moderador) o con otra: sin motivo (20261284500040, como la app).
          : marcas.includes('tobacco') || marcas.includes('gambling')
            ? 'Lo revisamos antes de publicarlo porque menciona tabaco o apuestas. Normalmente en menos de 24 h.'
            : 'Lo estamos revisando; te avisamos en cuanto esté.'); route();
    } catch (e) { toast(friendly(e.message), true); }
  };

  v.innerHTML = `
    <div class="page-head"><h1>Novedades</h1><span class="spacer"></span>
      ${canManage ? '<button class="btn sm primary" id="nueva">Nueva novedad</button>' : ''}</div>
    ${helpBox('¿Qué es una novedad?', bi('<p>Una nota corta en tu ficha, sin cuenta atrás ni código: «hoy hay pulpo», «cerramos el lunes», «ya tenemos terraza». Para algo que se canjea, usa una <b>publicación</b>.</p><p>Quien te tenga en favoritos recibe una notificación (como mucho una al día por negocio, para no cansar).</p>',
      '<p>A short note on your page, with no countdown or code: “octopus today”, “closed on Monday”, “the terrace is open”. For something people redeem, use a <b>publication</b>.</p><p>People who have you in their favourites get a notification (at most one a day per business, so it doesn\'t get tiring).</p>'))}
    ${table({
      cols: [
        { h: 'Novedad', r: (p) => `${p.image_url ? `<img class="thumb" src="${esc(KFotos.mini(p.image_url))}" data-original="${esc(p.image_url)}" alt="" loading="lazy">` : ''}<span class="title">${esc(p.body || '')}</span>${p.moderation_status === 'pending' ? ' <span class="tag st-pending">En revisión</span>' : ''}${p.moderation_status === 'removed' ? ' <span class="tag st-rejected">Retirada por Klendar</span>' : ''}` },
        { h: 'Cuándo', r: (p) => fmtDate(p.created_at) },
        { h: '', r: (p) => canManage ? `<div class="actions">
            <button class="btn sm ghost" data-edit="${esc(p.id)}">Editar</button>
            <button class="btn sm bad ghost" data-del="${esc(p.id)}">Borrar</button></div>` : '' },
      ],
      rows: posts || [],
      empty: 'Todavía no has contado nada.',
    })}`;

  if (!canManage) return;
  $('#nueva', v).onclick = () => escribe(null);
  // R1 · A-157 · C88: desde «Novedad» de Publicar (y «Publicar una novedad»
  // de Negocio), `?nueva=1`: el cuadro de escribirla, ya abierto. La
  // dirección se queda sin `?nueva=1` (recargar no lo vuelve a abrir).
  if (new URLSearchParams(location.search).get('nueva') === '1') {
    cambiaDireccion('/panel/novedades');
    RUTA_ANTES = aqui();
    escribe(null);
  }
  $$('[data-edit]', v).forEach((b) => { b.onclick = () => escribe((posts || []).find((p) => p.id === b.dataset.edit)); });
  $$('[data-del]', v).forEach((b) => { b.onclick = async () => {
    if (!await confirmDlg('Borrar novedad', 'Desaparece de tu ficha. No se puede deshacer.', { danger: true, submit: 'Borrar' })) return;
    const { error } = await sb.from('business_posts').delete().eq('id', b.dataset.del);
    if (error) { toast(friendly(error.message), true); return; }
    toast('Borrada'); route();
  }; });
};

/** El estado del plan en la tarjeta del resumen: la etiqueta y la línea de
 * la tarjeta de «Mi negocio» en la app (`_PlanCard`), con los mismos textos
 * y en el mismo orden de comprobación. Lo largo (por qué, qué hacer) va en
 * «Tu plan» (`planEstado`, panel/plan.js). Sin etiqueta: gratis y activo. */
function planEstadoCorto(sub, bill) {
  const hold = bill.hold || null;
  const dia = (iso) => (iso ? planDia(iso) : '');
  if (hold === 'paused') {
    const hasta = dia(bill.paused_until);
    return ['dim', bi('EN PAUSA', 'PAUSED'), bi(`Cerrado temporalmente hasta el ${hasta}: no se cobra nada y los días que ya tenías pagados se gastan al volver.`,
      `Temporarily closed until ${hasta}: nothing is charged and the days you’d already paid for are used when you’re back.`)];
  }
  if (bill.blocked === true || hold) {
    const desde = dia(bill.hold_since || bill.block_on);
    return ['bad', bi('BLOQUEADO', 'BLOCKED'), hold === 'unpaid'
      ? bi(`Bloqueado desde el ${desde} por un pago pendiente. No se ha borrado nada.`, `Blocked since ${desde} because of an outstanding payment. Nothing has been deleted.`)
      : bi(`Bloqueado desde el ${desde}: no hay ningún pago en vigor. No se ha borrado nada.`, `Blocked since ${desde}: there's no payment in force. Nothing has been deleted.`)];
  }
  if (bill.processing === true) {
    return ['dim', bi('EN PROCESO', 'PROCESSING'), bi('Pago por domiciliación en proceso: tarda unos días en confirmarse.', 'Direct debit payment in progress: it takes a few days to be confirmed.')];
  }
  if (sub.status === 'past_due') {
    const plazo = dia(bill.grace_until);
    return ['warn', bi('PAGO PENDIENTE', 'PAYMENT DUE'), bi(`No hemos podido cobrar. Si no se resuelve antes del ${plazo}, pausaremos tus publicaciones (no se borra nada).`,
      `We couldn't take the payment. If it isn't sorted by ${plazo}, we'll pause your publications (nothing is deleted).`)];
  }
  if (sub.status === 'paused') {
    const hasta = dia(bill.paused_until);
    return ['dim', bi('EN PAUSA', 'PAUSED'), bi(`En pausa hasta el ${hasta}: no se cobra y tus publicaciones no se ven.`, `Paused until ${hasta}: nothing is charged and your publications are hidden.`)];
  }
  if (bill.cancel_at_period_end === true && bill.ends_at) {
    const fin = dia(bill.ends_at);
    return ['warn', bi('CANCELADO', 'CANCELLED'), bi(`Cancelado: sigue con todo hasta el ${fin} y después no se renueva.`, `Cancelled: everything stays on until ${fin} and then it won't renew.`)];
  }
  if (sub.plan_slug === 'free' && sub.period_end) {
    const fin = dia(sub.period_end);
    return ['dim', '', bi(`Gratis de lanzamiento hasta el ${fin}`, `Free launch period until ${fin}`)];
  }
  if (sub.status === 'trial' && sub.period_end) {
    const fin = dia(sub.period_end);
    return ['st-trial', bi('PRUEBA', 'TRIAL'), bi(`En prueba hasta el ${fin}`, `On trial until ${fin}`)];
  }
  if (bill.provider === 'stripe' && bill.next_billing_at) {
    const fin = dia(bill.next_billing_at);
    return ['ok', '', bi(`Activo · se renueva el ${fin}`, `Active · renews on ${fin}`)];
  }
  return ['ok', '', bi('Activo', 'Active')];
}

/** «Tu plan» en el resumen: el estado, como la tarjeta de la app, y la
 * entrada a /panel/plan (panel/plan.js), donde se paga y se gestiona. */
function planCard(sub) {
  const en = I18N.lang === 'en';
  const name = planNombre(sub.plan_names, sub.plan_slug);
  const bill = sub.billing || {};
  const [tono, etiqueta, frase] = planEstadoCorto(sub, bill);
  const usadas = sub.active_offers ?? 0;
  const uso = sub.max_active_offers == null
    ? (en ? `${usadas} active publication${usadas === 1 ? '' : 's'} · unlimited`
      : `${usadas} ${usadas === 1 ? 'publicación activa' : 'publicaciones activas'} · sin límite`)
    : (en ? `${usadas} of ${sub.max_active_offers} active publications` : `${usadas} de ${sub.max_active_offers} publicaciones activas`);
  return `<div class="card"><h2>${ms('workspace_premium')} ${esc(en ? `${name} plan` : `Plan ${name}`)} ${etiqueta ? `<span class="tag plan-tag ${esc(tono)}">${esc(etiqueta)}</span>` : ''}</h2>
    <p class="muted" style="margin:0 0 6px">${esc(frase)}</p>
    <p style="margin:0 0 12px">${esc(uso)}</p>
    <a class="btn sm" href="/panel/plan">${esc(bi('Ver tu plan', 'See your plan'))}</a></div>`;
}

/** «¿Quién puede qué?» de Equipo: el mismo texto que la app
 * (`panelTeamIntro`), un párrafo por papel. */
function quienPuedeQue() {
  const papel = (rol, txt) => `<p><b>${esc(I18N.t(rol))}</b>: ${esc(I18N.t(txt))}</p>`;
  // P07 (A-162): lo mismo que dice el aviso al cambiar de papel.
  return helpBox(I18N.t('¿Quién puede qué?'), papel('Empleado', 'valida códigos y bonos, da sellos y usos de bono (también con «Dar en el momento»), lleva la cola, los encargos y la puerta, y ve las cifras (sin importes) y las reseñas.')
    + papel('Encargado', 'además publica, edita la ficha y las herramientas, da «algo del momento» e invita o quita empleados.')
    + papel('Propietario', 'todo, también el plan, los datos del negocio y los encargados.'));
}

/** Invita (o vuelve a invitar) y dice lo que ha pasado. False si no se pudo. */
async function invita(email, papel) {
  const res = await rpc('add_business_member', { p_business_id: BIZ.id, p_email: email, p_role: papel });
  if (!res.ok) { toast(friendly(res.error), true); return false; }
  // Siempre es una invitación que la persona acepta (antes, con cuenta,
  // entraba sin que se le preguntara). Con una viva, «Volver a invitar».
  const texto = res.too_soon ? I18N.t('Acabas de enviarla. Podrás volver a enviarla dentro de unos minutos.')
    : res.resend_limit ? I18N.t('Ya se la has enviado varias veces. Pídele que mire su correo (también el spam) o la app de Klendar.')
      : res.resent ? I18N.t('Invitación enviada otra vez a {email}.').replace('{email}', email)
        : res.invited ? I18N.t('Invitación enviada: entrará en el equipo cuando la acepte') : I18N.t('Añadido al equipo');
  toast(res.email_held ? `${texto} ${I18N.t('Le llega en la app. Hoy ya se han enviado muchas invitaciones por correo desde este negocio, así que esta no va por correo.')}` : texto, !!(res.too_soon || res.resend_limit));
  return !(res.too_soon || res.resend_limit);
}

// Equipo, como la app: primero quién está (lo de cada día), las
// invitaciones sin contestar y, debajo, añadir a alguien con «¿Quién puede
// qué?» junto al rol.
PAGES.equipo = async (v) => {
  const canManage = ['owner', 'manager'].includes(BIZ.role);
  const esPropietario = BIZ.role === 'owner';
  const [team, invites, abiertos] = await Promise.all([
    rpc('business_team', { p_id: BIZ.id }),
    rpc('business_invites_list', { p_business_id: BIZ.id }).catch(() => []),
    // «QR abiertos ahora» (P07, A-85); una base sin P07, nada.
    canManage ? rpc('business_open_spot_sessions', { p_business: BIZ.id }).catch(() => []) : [],
  ]);
  v.innerHTML = `
    <div class="page-head"><h1>Equipo</h1></div>
    <div id="list"></div>
    ${invites.length ? `<div class="card" style="margin-top:14px" id="invitaciones"><h2>Invitaciones pendientes</h2>
      <p class="muted">Aún no han contestado. Caducan a los 14 días y puedes cancelarlas.</p>
      ${table({ cols: [
        { h: 'Correo', r: (i) => esc(i.email) },
        { h: 'Rol', r: (i) => tag(i.role) },
        { h: 'Fecha de invitación', r: (i) => fmtDate(i.created_at) },
        { h: 'Caduca', r: (i) => (i.expires_at ? fmtDate(i.expires_at) : '—') },
        // «Volver a invitar» la reenvía de verdad (P07, A-84).
        { h: '', r: (i) => canManage ? `<div class="actions"><button class="btn sm ghost" type="button" data-reinvita="${esc(i.email)}" data-papel="${esc(i.role)}">Volver a invitar</button>
          <button class="btn sm ghost" type="button" data-cancel="${esc(i.id)}">Cancelar</button></div>` : '' },
      ], rows: invites })}</div>` : ''}
    ${(abiertos || []).length ? `<div class="card" style="margin-top:14px" id="qr-abiertos"><h2>QR abiertos ahora</h2>
      <p class="muted">Los de «Dar en el momento». Si alguien se ha ido y ha dejado uno abierto, ciérralo aquí.</p>
      ${table({ cols: [
        { h: 'Qué da', r: (q) => esc(q.label || '') },
        { h: 'Quién lo abrió', r: (q) => (q.opener_in_team === false
          ? `<span class="err">${esc(I18N.t('Lo abrió alguien que ya no está en el equipo (ya no da nada)'))}</span>`
          : esc(q.opened_by || '')) },
        { h: '', r: (q) => `<button class="btn sm ghost" type="button" data-cierra-qr="${esc(q.id)}">Cerrar</button>` },
      ], rows: abiertos })}</div>` : ''}
    ${canManage ? `<div class="card" style="margin-top:14px"><h2>Añadir a alguien al equipo</h2>
      <form class="form" id="anadir" novalidate>
      <label class="f"><span>Correo</span><input name="email" type="email" autocomplete="off" required></label>
      <label class="f"><span>Rol</span><select name="role"><option value="staff">Empleado</option>${esPropietario ? '<option value="manager">Encargado</option>' : ''}</select></label>
      ${esPropietario ? '' : '<p class="muted full" style="margin:0">Los encargados los invita el propietario.</p>'}
      ${quienPuedeQue()}
      <p class="muted full" style="margin:0">${esc(I18N.t('Le llega una invitación (en la app y por correo) que tiene que aceptar. Si aún no tiene cuenta, la verá al crearla con ese correo. Caduca a los 14 días.'))}</p>
      <div class="actions full"><button class="btn primary" type="submit">Añadir</button></div>
    </form></div>` : quienPuedeQue()}`;
  $('#list', v).innerHTML = table({
    cols: [
      { h: 'Persona', r: (m) => `<b class="title">${esc(m.display_name || m.email || '')}</b><span class="sub">${esc(m.email || '')}</span>` },
      { h: 'Rol', r: (m) => tag(m.role) },
      // A uno mismo no (como la app): para irse, «Salir del equipo».
      // A un encargado solo lo cambia o lo quita el propietario (la base dice que no igualmente; 20261284500020).
      // Hacer encargado, solo el propietario (P07, A-83).
      { h: '', r: (m) => canManage && m.role !== 'owner' && m.user_id !== ME?.id && (BIZ.role === 'owner' || m.role !== 'manager') ? `<div class="actions">
          ${esPropietario ? `<button class="btn sm ghost" data-role="${m.role === 'manager' ? 'staff' : 'manager'}" data-user="${esc(m.user_id)}" data-nombre="${esc(m.display_name || m.email || '')}">${m.role === 'manager' ? 'Hacer empleado' : 'Hacer encargado'}</button>` : ''}
          <button class="btn sm ghost" data-remove="${esc(m.user_id)}">Quitar</button></div>` : '' },
    ],
    rows: team,
  });
  if (canManage) {
    const form = $('#anadir', v);
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const email = form.elements.email.value.trim();
      // Un correo mal escrito no se manda (como la app).
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        toast(friendly('invalid_email'), true);
        form.elements.email.focus();
        return;
      }
      // Sin mirar aquí si el botón está desactivado: ya lo desactiva
      // `sinDobleEnvio` antes de llamar, y no se enviaba nada (26-12).
      try {
        if (!await invita(email, esPropietario ? form.elements.role.value : 'staff')) return;
        route();
      } catch (e) { toast(friendly(e.message), true); }
    };
    // «Volver a invitar» (P07, A-84): la base la reenvía (correo y aviso) si
    // hace más de 10 minutos, como mucho 3 veces.
    $$('[data-reinvita]', v).forEach((b) => {
      b.onclick = async () => {
        if (b.disabled) return;
        b.disabled = true;
        try { if (await invita(b.dataset.reinvita, b.dataset.papel)) route(); else b.disabled = false; } catch (e) { toast(friendly(e.message), true); b.disabled = false; }
      };
    });
    $$('[data-cierra-qr]', v).forEach((b) => {
      b.onclick = async () => {
        if (b.disabled) return;
        b.disabled = true;
        try { await rpc('spot_give_end', { p_session: b.dataset.cierraQr }); toast('QR cerrado'); route(); } catch (e) { toast(friendly(e.message), true); b.disabled = false; }
      };
    });
    $$('[data-role]', v).forEach((b) => {
      b.onclick = async () => {
        // Cambiar el papel cambia lo que puede hacer: se dice antes (C112).
        const aEncargado = b.dataset.role === 'manager';
        const n = b.dataset.nombre || '';
        if (!await confirmDlg(
          aEncargado ? I18N.t('¿Hacer encargado a {name}?').replace('{name}', n) : I18N.t('¿Hacer empleado a {name}?').replace('{name}', n),
          I18N.t(aEncargado
            ? 'Podrá publicar, editar la ficha y las herramientas, dar «algo del momento» e invitar o quitar empleados.'
            : 'Dejará de publicar, editar la ficha y las herramientas, dar «algo del momento» e invitar o quitar empleados. Si tiene abierto «algo del momento», se cierra.'),
          { submit: I18N.t(aEncargado ? 'Hacer encargado' : 'Hacer empleado') })) return;
        try {
          const res = await rpc('set_business_member_role', { p_business_id: BIZ.id, p_user_id: b.dataset.user, p_role: b.dataset.role });
          if (!res.ok) { toast(friendly(res.error), true); return; }
          toast('Rol cambiado'); route();
        } catch (e) { toast(friendly(e.message), true); }
      };
    });
    // Quitar a alguien del equipo sí se pregunta: deja de ver el panel al
    // momento y, para volver, tiene que aceptar otra invitación.
    $$('[data-remove]', v).forEach((b) => {
      b.onclick = async () => {
        if (!await confirmDlg('Quitar del equipo', `${I18N.t('Dejará de poder validar códigos y de ver el panel.')} ${I18N.t('Si tiene abierto «Dar en el momento», se cierra. Lo que ya validó o dio sigue en tus cifras.')}`, { danger: true, submit: 'Quitar' })) return;
        try {
          const res = await rpc('remove_business_member', { p_business_id: BIZ.id, p_user_id: b.dataset.remove });
          if (res && res.ok === false) { toast(friendly(res.error), true); return; }
          toast('Fuera del equipo'); route();
        } catch (e) { toast(friendly(e.message), true); }
      };
    });
    // Cancelar una invitación se deshace: sin preguntar, con «Deshacer». Se
    // cancela de verdad cuando se va el aviso (deshacer no manda otro correo).
    $$('[data-cancel]', v).forEach((b) => {
      b.onclick = () => {
        const fila = b.closest('tr') || b.parentElement;
        const id = b.dataset.cancel;
        quitaConDeshacer('Invitación cancelada', {
          ocultar: () => { fila.hidden = true; },
          mostrar: () => { fila.hidden = false; },
          hacer: async () => {
            const { error } = await sb.from('business_invites').delete().eq('id', id);
            if (error) { toast(friendly(error.message), true); fila.hidden = false; }
          },
        });
      };
    });
  }
};

// Cuánta gente viene de cerca y cuánta de lejos. Nunca un punto en un mapa
// —sería señalar dónde vive un cliente—, y a partir de cinco personas: con
// dos datos se adivina quién es quién.
function audienciaHtml(aud) {
  if (!aud) return '';
  const tramos = aud.buckets || [];
  if (!tramos.length) {
    return aud.people
      ? `<div class="card"><h2>De dónde viene tu gente</h2><p class="muted" style="margin:0">${bi(`Todavía son pocas personas (${fmtNum(aud.people)}) para enseñarlo sin señalar a nadie. A partir de cinco aparece aquí.`, `Still too few people (${fmtNum(aud.people)}) to show this without pointing anyone out. It shows up from five.`)}</p></div>`
      : '';
  }
  const total = tramos.reduce((a, b) => a + b.n, 0) || 1;
  return `<div class="card"><h2>De dónde viene tu gente</h2>
    <div class="bars">${tramos.map((t) => `
      <div class="bar"><span class="bl">${esc(t.bucket)}</span>
        <span class="bt"><i style="width:${Math.round((t.n / total) * 100)}%"></i></span>
        <span class="bn">${fmtNum(t.n)}</span></div>`).join('')}</div>
    <p class="muted small" style="margin:10px 0 0">${esc(bi(`Distancia entre tu local y el último sitio conocido de quien ha canjeado algo, de ${fmtNum(aud.people)} persona(s). Es aproximado y nunca se enseña dónde está nadie.`,
      `Distance between your place and the last known location of people who redeemed something (${fmtNum(aud.people)} ${aud.people === 1 ? 'person' : 'people'}). It's approximate and never shows where anyone is.`))}</p>
  </div>`;
}

// ── Avisar a mis clientes ───────────────────────────────────────────────────
// Un mensaje corto que llega como notificación a quien tiene el negocio en
// favoritos (y, si se quiere, a quien tiene sellos en sus tarjetas). Uno por
// semana y local. Lo mismo que la pantalla de la app, con las mismas
// funciones de la base: `business_message_info` y `send_business_message`.
// Solo propietario y encargado (la base contesta `not_authorized` al resto).
const ERR_MENSAJE = {
  not_authorized: 'Solo el propietario o un encargado pueden enviar mensajes.',
  not_verified: 'Tu negocio tiene que estar verificado para enviar mensajes.',
  title_length: 'El título tiene que tener entre 3 y 60 caracteres.',
  body_length: 'El mensaje tiene que tener entre 5 y 240 caracteres.',
  bad_offer: 'Esa publicación ya no está activa.',
  no_recipients: 'Ahora mismo no le llegaría a nadie.',
  rate_limited: 'Demasiados intentos seguidos. Espera un momento.',
};
/** «lunes 5 de octubre, 18:30» / “Monday 5 October, 18:30”, en la hora del
 * negocio (Intl pone «lunes, 5…» y “… at 18:30”: se arma a mano). */
const diaYHora = (iso, tz) => `${KZ.fmt(iso, tz, LOC(), { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')}, ${KZ.fmt(iso, tz, LOC(), { hour: '2-digit', minute: '2-digit' })}`;
const personasTxt = (n) => bi(n === 1 ? '1 persona' : `${fmtNum(n)} personas`, n === 1 ? '1 person' : `${fmtNum(n)} people`);

PAGES.mensajes = async (v) => {
  const info = await rpc('business_message_info', { p_business: BIZ.id });
  if (info?.ok === false) throw new Error(I18N.t(ERR_MENSAJE[info.error] || friendly(info.error)));
  const tz = KZ.valida(info.time_zone) ? info.time_zone : TZ;
  const offers = info.offers || [];
  const hist = info.history || [];
  const estado = !info.verified ? `<div class="scan-result warn">${esc(I18N.t('Tu negocio tiene que estar verificado para enviar mensajes.'))}</div>`
    : info.can_send ? `<div class="scan-result ok">${ms('check_circle')}${esc(I18N.t('Puedes enviar uno esta semana.'))}</div>`
      : `<div class="scan-result warn">${esc(bi(`El siguiente lo podrás enviar el ${diaYHora(info.next_at, tz)}.`, `You can send the next one on ${diaYHora(info.next_at, tz)}.`))}</div>`;
  // scheduled: enviado de noche, sale a las 10:00 del local (P14 · A-72).
  const ESTADOS = { sent: ['ok', 'Enviado'], review: ['warn', 'En revisión'], rejected: ['bad', 'No enviado'], scheduled: ['warn', 'Programado para las 10:00'] };

  v.innerHTML = `
    <div class="page-head"><h1>Avisar a mis clientes</h1></div>
    ${helpBox('¿Cómo funciona?', '<p>Un mensaje corto que llega como notificación a quien tiene tu negocio en favoritos (no a quien solo ha canjeado algo). Uno por semana.</p>')}
    <div style="max-width:820px;margin:0 0 18px">${estado}</div>
    <div id="msgHecho" style="max-width:820px" aria-live="polite"></div>
    <form id="f" class="form" novalidate>
      <label class="f full"><span>Título</span>
        <input name="titulo" maxlength="60" placeholder="Ej.: Hoy, croquetas caseras" autocomplete="off">
        <small class="hint" data-cuenta="titulo" aria-live="polite">0/60</small></label>
      <label class="f full"><span>Mensaje</span>
        <textarea name="mensaje" maxlength="240" rows="3" placeholder="Ej.: Acaban de salir del horno. Hasta las 16:00 o hasta que se acaben."></textarea>
        <small class="hint" data-cuenta="mensaje" aria-live="polite">0/240</small></label>
      <label class="f full"><span>Enlazar una publicación (opcional)</span><select name="oferta">
        <option value="">Ninguna</option>
        ${offers.map((o) => `<option value="${esc(o.id)}">${esc(o.title)} · ${esc(I18N.t(LABELS[o.kind] || ''))}${o.starts_at ? ` · ${esc(fmtDate(o.starts_at))}` : ''}</option>`).join('')}
      </select></label>
      <label class="f full" style="grid-template-columns:auto 1fr;align-items:center"${Number(info.with_customers) > Number(info.favorites) ? '' : ' hidden'}><input type="checkbox" name="clientes"><span>Enviarlo también a quien tiene sellos en tus tarjetas</span></label>
      <p class="full" style="margin:0"><b id="recuento"></b></p>
      <p class="hint full">Respetamos las horas de silencio de cada persona y a quien ha apagado estos mensajes.</p>
      <div class="full"><button class="btn primary" type="submit" ${info.can_send ? '' : 'disabled'}>Vista previa</button></div>
      <p class="err full" id="msgErr" role="alert"></p>
    </form>
    <div class="card"><h2>Enviados</h2>
      ${hist.length ? hist.map((m) => {
        const [cls, txt] = ESTADOS[m.status] || ['dim', m.status];
        return `<div class="mensaje-hist">
          <p><b>${esc(m.title)}</b> <span class="tag ${cls}">${esc(I18N.t(txt))}</span></p>
          <p>${esc(m.body)}</p>
          <p class="muted small">${esc(fmtDate(m.sent_at || m.created_at))}${m.status === 'sent' ? ` · ${esc(personasTxt(m.recipients || 0))}` : ''}${m.author_name ? ` · ${esc(m.author_name)}` : ''}</p>
          ${m.offer_title ? `<p class="muted small">${esc(bi(`Con enlace a «${m.offer_title}»`, `Linking to “${m.offer_title}”`))}</p>` : ''}
          ${m.status === 'rejected' && m.rejection_reason ? `<p class="muted small">${esc(bi(`Motivo: ${m.rejection_reason}`, `Reason: ${m.rejection_reason}`))}</p>` : ''}
        </div>`;
      }).join('') : '<p class="muted" style="margin:0">Aún no has enviado ninguno.</p>'}
    </div>`;

  const f = $('#f', v);
  // C73 (R1): «también a quien tiene sellos» solo sale si añade a alguien
  // (sin tarjetas de sellos, no). Y la ayuda dice que no llega a quien solo canjeó.
  // Cuántos lo recibirían: solo favoritos o también clientes (todas las
  // cuentas son de mayores: Edad 18, 9-12).
  const cuantos = () => Number(f.elements.clientes.checked ? info.with_customers : info.favorites) || 0;
  const pintaRecuento = () => {
    const n = cuantos();
    $('#recuento', v).textContent = n === 0 ? I18N.t('Ahora mismo no le llegaría a nadie.')
      : bi(n === 1 ? 'Lo recibirá 1 persona' : `Lo recibirán ${fmtNum(n)} personas`, n === 1 ? '1 person will get it' : `${fmtNum(n)} people will get it`);
  };
  const pintaCuentas = () => {
    for (const el of $$('[data-cuenta]', v)) {
      const campo = f.elements[el.dataset.cuenta];
      el.textContent = `${campo.value.length}/${campo.maxLength}`;
    }
  };
  f.elements.titulo.addEventListener('input', pintaCuentas);
  f.elements.mensaje.addEventListener('input', pintaCuentas);
  f.elements.oferta.onchange = pintaRecuento;
  f.elements.clientes.onchange = pintaRecuento;
  pintaRecuento();
  // Al enviarlo se repinta la pantalla (`route`), y con ella se quita.
  guardaFormulario(f);

  const error = (clave, datos) => {
    $('#msgErr', v).textContent = clave === 'too_soon' && datos?.next_at
      ? bi(`Ya has enviado uno esta semana. El siguiente, el ${diaYHora(datos.next_at, tz)}.`, `You've already sent one this week. The next one, on ${diaYHora(datos.next_at, tz)}.`)
      : I18N.t(ERR_MENSAJE[clave] || friendly(clave));
  };

  f.onsubmit = async (e) => {
    e.preventDefault();
    $('#msgErr', v).textContent = '';
    const titulo = f.elements.titulo.value.replace(/\s+/g, ' ').trim();
    const cuerpo = f.elements.mensaje.value.trim();
    // Las mismas reglas que la base (y la app), antes de enseñar nada.
    if (titulo.length < 3 || titulo.length > 60) { error('title_length'); return; }
    if (cuerpo.length < 5 || cuerpo.length > 240) { error('body_length'); return; }
    const n = cuantos();
    if (!n) { error('no_recipients'); return; }
    // La vista previa: la notificación tal cual llegará al móvil, y desde
    // aquí se envía (o se vuelve a editar).
    const enviar = await modal({
      title: 'Así llegará',
      html: `<div class="noti-prev">
          <img src="/assets/icon-192.png" alt="" width="36" height="36">
          <div><p class="noti-app">Klendar</p>
            <p class="noti-t">${esc(`${info.business_name || BIZ.name}: ${titulo}`)}</p>
            <p class="noti-b">${esc(cuerpo)}</p></div>
        </div>`,
      submit: bi(n === 1 ? 'Enviar a 1 persona' : `Enviar a ${fmtNum(n)} personas`, n === 1 ? 'Send to 1 person' : `Send to ${fmtNum(n)} people`),
      cancel: 'Seguir editando',
    });
    if (!enviar) return;
    let r;
    try {
      r = await rpc('send_business_message', {
        p_business: BIZ.id,
        p_title: titulo,
        p_body: cuerpo,
        p_offer: f.elements.oferta.value || null,
        p_include_customers: f.elements.clientes.checked,
      });
    } catch (err) { toast(friendly(err.message), true); return; }
    if (!r?.ok) { error(r?.error, r); return; }
    // Hecho: se vuelve a pintar (estado de la semana e historial al día) y
    // arriba se dice qué ha pasado.
    const hecho = r.status === 'review'
      ? `<div class="scan-result warn">${esc(I18N.t((r.flags || []).includes('offensive')
        ? 'Lo revisamos antes de enviarlo porque puede contener lenguaje ofensivo. Normalmente en menos de 24 h.'
        // Sin marca (el moderador) o con otra: sin motivo (20261284500040, como la app).
        : (r.flags || []).some((f) => f === 'tobacco' || f === 'gambling')
          ? 'Lo revisamos antes de enviarlo porque menciona tabaco o apuestas. Normalmente en menos de 24 h.'
          : 'Lo estamos revisando; te avisamos en cuanto esté.'))}</div>`
      // P14 · A-72: de noche no molestamos; sale a las 10:00 del local.
      : r.status === 'scheduled'
        ? `<div class="scan-result warn">${esc(bi(r.recipients === 1 ? 'Programado: de noche no molestamos. Sale a las 10:00 (hora del local) a 1 persona.' : `Programado: de noche no molestamos. Sale a las 10:00 (hora del local) a ${fmtNum(r.recipients || 0)} personas.`,
          r.recipients === 1 ? 'Scheduled: we don’t disturb anyone at night. It goes out at 10:00 (your venue’s time) to 1 person.' : `Scheduled: we don’t disturb anyone at night. It goes out at 10:00 (your venue’s time) to ${fmtNum(r.recipients || 0)} people.`))}</div>`
      : `<div class="scan-result ok">${ms('check_circle')}${esc(bi(r.recipients === 1 ? 'Mensaje enviado a 1 persona.' : `Mensaje enviado a ${fmtNum(r.recipients || 0)} personas.`,
        r.recipients === 1 ? 'Message sent to 1 person.' : `Message sent to ${fmtNum(r.recipients || 0)} people.`))}</div>`;
    await route();
    const caja = $('#msgHecho');
    if (caja) { caja.innerHTML = hecho; caja.style.marginBottom = '18px'; }
  };
};

// ── Regalo de cumpleaños ────────────────────────────────────────────────────
// El día de su cumpleaños, quien tiene el negocio en favoritos recibe una
// notificación y un código de regalo. Lo ve todo el equipo; lo cambian el
// propietario y el encargado (el resto, en solo lectura).
const ERR_REGALO = {
  not_authorized: 'Solo el propietario o un encargado pueden cambiarlo.',
  gift_length: 'Escribe el regalo (de 3 a 80 caracteres).',
  days_range: 'Elige cuántos días vale.',
  flagged: 'El regalo no puede ser tabaco ni apuestas.',
};
/** Lenguaje ofensivo en el regalo o en una tarjeta de sellos: el texto nuevo
 * espera revisión y mientras sigue el que había (como en la app). */
const EN_REVISION_USO = 'Lo revisamos antes de usarlo porque puede contener lenguaje ofensivo. Normalmente en menos de 24 h.';
const revisionTexto = (nuevo, actual) => `<div class="scan-result warn">${esc(actual
  ? bi(`En revisión: «${nuevo}». Mientras, sigue «${actual}».`, `In review: “${nuevo}”. Until then, “${actual}” stays.`)
  : bi(`En revisión: «${nuevo}». No se usa hasta que lo revisemos.`, `In review: “${nuevo}”. It won't be used until we've reviewed it.`))}</div>`;
const revisionRegalo = (pendiente, actual) => (pendiente ? revisionTexto(pendiente, actual) : '');

PAGES.cumpleanos = async (v) => {
  const d = await rpc('business_birthday_gift', { p_business: BIZ.id });
  if (d?.ok === false) throw new Error(I18N.t(ERR_REGALO[d.error] || friendly(d.error)));
  const edita = !!d.can_edit;
  const dias = [1, 3, 7, 14, 30];
  if (d.valid_days && !dias.includes(d.valid_days)) dias.push(d.valid_days);
  dias.sort((a, b) => a - b);
  const n = d.given_this_year || 0;
  const m = d.redeemed_this_year || 0;
  const alcance = d.reachable || 0;
  const ro = edita ? '' : 'disabled';
  // La forma de todo «Que vuelvan» (`qvPagina`): qué es, su estado y las
  // cifras arriba; el formulario, debajo. Encendido con el regalo aún por
  // revisar (y ninguno de antes): en revisión. Como la app.
  v.innerHTML = qvPagina({
    titulo: I18N.t('Regalo de cumpleaños'),
    frase: bi('Para tener un detalle en su cumpleaños: a quien te tiene en favoritos le llega un regalo para canjear.', 'A treat on their birthday: people who have you in favourites get a gift to redeem.'),
    estado: !d.enabled ? 'paused' : !d.gift && d.pending_gift ? 'review' : 'live',
    ayuda: `<p>${esc(I18N.t('El día de su cumpleaños, quien tiene tu negocio en favoritos recibe una notificación y un código de regalo que validas como cualquier otro.'))}</p>`,
    cifras: [[n, bi('Dados', 'Given')], [m, bi('Canjeados', 'Redeemed')], [alcance, bi('Pueden recibirlo', 'Can get it')]],
    periodo: bi('Dados y canjeados: este año. Pueden recibirlo: a lo largo del año.', 'Given and redeemed: this year. Can get it: over the year.'),
    cuerpo: `${edita ? '' : '<div class="help" style="max-width:820px">Solo el propietario o un encargado pueden cambiarlo.</div>'}
    <form id="f" class="form" novalidate>
      <label class="f full" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="activo" ${d.enabled ? 'checked' : ''} ${ro}><span>Dar un regalo de cumpleaños</span></label>
      <label class="f full"><span>Qué regalas</span>
        <input name="regalo" maxlength="80" placeholder="Ej.: Un postre gratis" value="${esc(d.pending_gift || d.gift || '')}" autocomplete="off" ${ro}></label>
      <div class="full" id="regaloRevision">${revisionRegalo(d.pending_gift, d.gift)}</div>
      <label class="f"><span>Cuántos días vale</span><select name="dias" ${ro}>
        ${dias.map((x) => `<option value="${x}" ${Number(d.valid_days) === x ? 'selected' : ''}>${esc(bi(x === 1 ? '1 día' : `${x} días`, x === 1 ? '1 day' : `${x} days`))}</option>`).join('')}</select></label>
      <p class="hint full">Uno al año por persona. Llega a partir de las 9:00 del día de su cumpleaños, en la hora de tu negocio.</p>
      ${edita ? '<div class="full"><button class="btn primary" type="submit">Guardar</button></div>' : ''}
      <p class="err full" id="regaloErr" role="alert"></p>
    </form>`,
  });
  if (!edita) return;
  const f = $('#f', v);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const err = $('#regaloErr', v);
    err.textContent = '';
    const activo = f.elements.activo.checked;
    const regalo = f.elements.regalo.value.replace(/\s+/g, ' ').trim();
    // Las mismas reglas que la base: encendido o con texto, de 3 a 80.
    if ((activo || regalo) && (regalo.length < 3 || regalo.length > 80)) { err.textContent = I18N.t(ERR_REGALO.gift_length); return; }
    const r = await rpc('save_birthday_gift', {
      p_business: BIZ.id, p_enabled: activo, p_gift: regalo || null, p_valid_days: Number(f.elements.dias.value),
    }).catch((x) => ({ ok: false, error: x.message }));
    if (!r?.ok) { err.textContent = I18N.t(ERR_REGALO[r?.error] || friendly(r?.error)); return; }
    // Con lenguaje ofensivo espera revisión y sigue el anterior.
    if (r.status === 'review') {
      $('#regaloRevision', v).innerHTML = revisionRegalo(regalo, d.gift);
      toast(EN_REVISION_USO);
    } else {
      d.gift = regalo || null;
      $('#regaloRevision', v).innerHTML = '';
      toast('Guardado');
    }
    // Su estado, al día (como la app al volver a pedirlo).
    const linea = $('.qv-estado-linea', v);
    if (linea) linea.innerHTML = qvEtiqueta(!activo ? 'paused' : !d.gift && r.status === 'review' ? 'review' : 'live');
  };
};

// ── Informe ─────────────────────────────────────────────────────────────────
// Todo junto y exportable: es lo que el negocio le pasa a su gestor y lo que
// mira cuando quiere saber si esto le sirve para algo. Un empleado solo ve
// las cifras: ni la lista de canjes (código y quién validó) ni los CSV; la
// base tampoco se los manda (`aggregate_only`, migración 20261113100000).
/** Fidelizar en el Informe (`business_report` → `loyalty`): clientes que
 * repiten, cupones y regalos canjeados. Como en la app. */
function informeFidelizarHtml(l) {
  if (!l || !(l.customers || l.coupons_given || l.thanks_given || l.birthday_redeemed)) return '';
  const nuevos = l.new_customers || 0;
  return `<div class="card"><h2>${esc(bi('Fidelizar', 'Loyalty'))}</h2>
    <div class="kpis">
      <div class="kpi"><b>${fmtNum(l.repeat_customers)}/${fmtNum(l.customers)}</b><span>${esc(bi('Clientes que repiten', 'Returning customers'))}</span></div>
      <div class="kpi"><b>${fmtNum(l.coupons_redeemed)}/${fmtNum(l.coupons_given)}</b><span>${esc(bi('Cupones canjeados', 'Coupons redeemed'))}</span></div>
      <div class="kpi"><b>${fmtNum((l.thanks_redeemed || 0) + (l.birthday_redeemed || 0))}</b><span>${esc(bi('Regalos canjeados', 'Gifts redeemed'))}</span></div>
    </div>
    <p class="muted" style="margin:10px 0 0">${esc(bi(`Repiten: ya habían canjeado aquí antes. ${nuevos === 0 ? 'Ningún cliente nuevo' : nuevos === 1 ? '1 cliente nuevo' : `${fmtNum(nuevos)} clientes nuevos`} en el periodo. Regalos: de cumpleaños y a los habituales.`,
    `Returning: they had redeemed here before. ${nuevos === 0 ? 'No new customers' : nuevos === 1 ? '1 new customer' : `${fmtNum(nuevos)} new customers`} in the period. Gifts: birthday and regulars' gifts.`))}</p></div>`;
}

/** Tarjetas de sellos en el Informe (`business_report` → `stamps`, migración
 * 20261283400000 de la app): sellos dados y premios canjeados en el periodo,
 * y de dónde han salido. Como en la app; sin nada (o una base de antes), no sale. */
function informeSellosHtml(s) {
  if (!s || !(s.given || s.rewards_redeemed)) return '';
  return `<div class="card"><h2>${esc(I18N.t('Tarjetas de sellos'))}</h2>
    <div class="kpis">
      <div class="kpi"><b>${fmtNum(s.given)}</b><span>${esc(bi('Sellos dados', 'Stamps given'))}</span></div>
      <div class="kpi"><b>${fmtNum(s.rewards_redeemed)}</b><span>${esc(bi('Premios canjeados', 'Rewards redeemed'))}</span></div>
    </div>
    <p class="muted" style="margin:10px 0 0">${esc(bi('Los sellos que han caído en el periodo en tus tarjetas (los quitados a mano no cuentan) y los premios de sellos canjeados.',
    'The stamps added to your cards in the period (those removed by hand don’t count) and the stamp rewards redeemed.'))}</p>
    ${s.given ? `<p class="muted" style="margin:4px 0 0">${esc(origenSellos({ stamps_redemption: s.redemption, stamps_visit: s.visit, stamps_manual: s.manual, stamps_spot: s.spot }))}</p>` : ''}</div>`;
}

/** «Toques en tus enlaces»: cuántas veces se han tocado «Reservar», «Pedir…»
 * y la carta (archivos y enlace) en el periodo, por tipo y servicio o
 * dominio: «Reservar · TheFork — 12». Sin personas: solo cifras. */
function toquesEnlacesHtml(filas) {
  if (!Array.isArray(filas)) return '';
  const E = KlendarEnlaces;
  const lineas = [];
  let carta = 0;
  for (const f of filas) {
    const n = Number(f.taps) || 0;
    if (!n) continue;
    if (f.kind === 'menu') { carta += n; continue; }
    const s = f.host ? E.servicio(`https://${f.host}`) : null;
    const quien = s ? s.nombre : String(f.host || '').replace(/^www\./, '');
    const tipo = f.kind === 'other' ? I18N.t('Otro') : E.nombreTipo(f.kind, I18N.lang);
    lineas.push([[tipo, quien].filter(Boolean).join(' · '), n]);
  }
  if (carta) lineas.push([tituloCarta(), carta]);
  lineas.sort((a, b) => b[1] - a[1]);
  return `<div class="card"><h2>Toques en tus enlaces</h2>
    ${lineas.length ? `<ul class="toques-enlaces">${lineas.map(([t, n]) => `<li><span>${esc(t)}</span> <span class="muted" aria-hidden="true">—</span> <b>${fmtNum(n)}</b></li>`).join('')}</ul>
      <p class="muted" style="margin:8px 0 0">${esc(I18N.t('Las veces que alguien ha abierto, desde tu ficha, tus enlaces de «Reservar y pedir» o tu carta (archivos y enlace). Lo que haga tu equipo no cuenta.'))}</p>`
    : `<p class="muted" style="margin:0">${esc(I18N.t('Todavía nadie ha tocado tus enlaces.'))}</p>`}</div>`;
}

/** Las tarjetas del detalle de «Cifras», plegables (`<details>`), con su
 * título y su resumen de una línea (`data-res`); `data-abierto`, abierta. */
function cifrasPlegar(caja) {
  if (!caja) return;
  for (const card of [...caja.children].filter((c) => c.classList.contains('card'))) {
    const h2 = card.querySelector(':scope > h2');
    if (!h2) continue;
    const d = document.createElement('details');
    d.className = 'card plegable';
    if (card.hasAttribute('data-abierto')) d.open = true;
    const sum = document.createElement('summary');
    const tit = document.createElement('span');
    tit.className = 'pl-tit';
    tit.append(...h2.childNodes);
    sum.append(tit);
    const res = card.getAttribute('data-res');
    if (res) { const r = document.createElement('small'); r.className = 'pl-res'; r.textContent = res; sum.append(r); }
    h2.remove();
    d.append(sum, ...card.childNodes);
    card.replaceWith(d);
  }
}

// «Canjes validados» por partes (`business_redemptions_page`): la base da los
// del periodo de 50 en 50; el total lo dice el informe (`redemptions_total`).
const CANJES_POR_PARTE = 50;
const tablaCanjes = (rows) => table({
  cols: [
    { h: 'Cuándo', r: (x) => fmtDate(x.at) },
    { h: 'Qué', r: (x) => `<b class="title">${esc(x.title)}</b><span class="sub">${esc(queValidado(x))}${etiquetaSinConexion(x)}</span>` },
    { h: 'Código', r: (x) => `<code>${esc(x.code)}</code>` },
    { h: 'Plazas', num: true, r: (x) => fmtNum(x.seats || 1) },
    // Lo que se pagó por plaza: el precio de cuando se consiguió el
    // código si luego subió.
    { h: 'Precio', num: true, r: (x) => (x.paid_cents == null ? '—' : fmtMoney(x.paid_cents, x.currency)) },
    // El importe del ticket, si alguien del equipo lo apuntó.
    { h: 'Ticket', num: true, r: (x) => (x.ticket_cents == null ? '—' : fmtMoney(x.ticket_cents, x.currency)) },
    { h: 'Validado por', r: (x) => esc(x.by) },
  ],
  rows,
  empty: 'Todavía no se ha validado ningún código en este periodo.',
});
// `hasta`: un año pasado acaba el 1 de enero siguiente (sin él, hasta ahora).
const canjesParte = (desde, ultima, tam = CANJES_POR_PARTE, hasta = null) => rpc('business_redemptions_page', {
  p_business: BIZ.id, p_from: desde, p_limit: tam, ...cursorDe(ultima, 'at'), ...(hasta ? { p_to: hasta } : {}),
}).then((x) => x || []);

// `/panel/informe/<días>` (7, 30, 90, 365) o `/panel/informe/<año>` (2025…):
// todos los años del negocio, del 1 de enero al 31 de diciembre (historial,
// 17-12). Los años los dice la base (`years`); sin la migración, no hay.
PAGES.informe = async (v, param) => {
  const pedido = Number(param) || 30;
  const year = pedido >= 2000 ? pedido : null;
  const days = year ? 365 : pedido;
  const conAno = year ? { p_year: year } : {};
  // RRPP y series no dependen del informe: se piden ya, a la vez que él
  // (antes iban uno detrás de otro, después).
  const rrppHoyR = gestiona() && typeof rrppNocheHoy === 'function' ? rrppNocheHoy() : null;
  const rrppFin = year && rrppHoyR && `${year}-12-31` < rrppHoyR ? `${year}-12-31` : rrppHoyR;
  const rrppRepP = rrppHoyR
    ? rpc('promoter_report', { p_business: BIZ.id, p_from: year ? `${year}-01-01` : rrppMenos(rrppHoyR, days), p_to: rrppFin }).catch(() => null)
    : Promise.resolve(null);
  const seriesHtmlP = informeSeriesHtml().catch(() => '');
  const [r, aud, toques] = await Promise.all([
    // Un año con la base de antes (sin `p_year`): el último año, sin romperse.
    rpc('business_report', { p_id: BIZ.id, p_days: days, ...conAno })
      .catch((e) => (year ? rpc('business_report', { p_id: BIZ.id, p_days: days }) : Promise.reject(e)))
      .then((x) => x || {}),
    rpc('business_audience', { p_id: BIZ.id, p_days: days, ...conAno }).catch(() => null),
    rpc('business_link_taps_report', { p_business: BIZ.id, p_days: days, ...conAno }).catch(() => null),
    // Para llamar a la carta por su nombre («Servicios y precios»…).
    categoriaDelNegocio().catch(() => null),
  ]);
  const t = r.totals || {};
  // Los primeros canjes, con su id (el cursor de los siguientes); sin la
  // función nueva, los del informe.
  const canjes = gestiona() && r.from
    ? await canjesParte(r.from, null, CANJES_POR_PARTE, r.until).catch(() => (r.redemptions || []).slice(0, CANJES_POR_PARTE))
    : (r.redemptions || []);
  let canjesHayMas = gestiona() && Number(r.redemptions_total ?? 0) > canjes.length && !!canjes[canjes.length - 1]?.id;
  const pct = (a, b) => (!b ? '—' : fmtPct((a * 100) / b, 0));
  const hours = r.by_hour || [];
  const best = hours.slice().sort((a, b) => b.redeemed - a.redeemed)[0];
  const maxDay = Math.max(1, ...(r.daily || []).map((d) => Math.max(d.views, d.codes)));

  // Una entidad no vende ni fideliza: sin euros ni clientes que repiten. Y
  // el personal no ve importes en ningún sitio (§4zzz-propnegC de la app; la
  // base tampoco se los da): ni «Cuánto te ha traído» ni «Ha traído».
  const entidadCifras = typeof esEntidad === 'function' && esEntidad();
  // «Cuánto te ha traído Klendar»: al menos tantos euros en tantas visitas.
  const visitas = (n) => bi(n === 1 ? '1 visita' : `${fmtNum(n)} visitas`, n === 1 ? '1 visit' : `${fmtNum(n)} visits`);
  const conTicket = t.brought_with_ticket > 0
    ? ` (${bi(`${fmtNum(t.brought_with_ticket)} con ticket real`, `${fmtNum(t.brought_with_ticket)} with a real receipt`)})` : '';
  const cifraTrajo = eurosEnteros(t.brought_cents, t.currency);
  // Bonos vendidos en el local: ya suman en `brought_cents`, una vez, con su
  // precio (los usos no suman).
  const pases = t.passes || {};
  const pasesTxt = pases.sold > 0 ? bi(pases.sold === 1 ? '1 bono vendido' : `${fmtNum(pases.sold)} bonos vendidos`, pases.sold === 1 ? '1 pass sold' : `${fmtNum(pases.sold)} passes sold`) : '';
  const pasesFrase = pases.sold > 0 ? bi(` Incluye ${pasesTxt} en tu local (${eurosEnteros(pases.sold_cents, t.currency)}).`, ` Includes ${pasesTxt} at your venue (${eurosEnteros(pases.sold_cents, t.currency)}).`) : '';
  const grande = (t.brought_visits > 0 && (t.brought_priced > 0 || (t.preorders?.cents || 0) > 0)) || pases.sold > 0;
  const fraseTrajo = !t.brought_visits ? (pases.sold > 0 ? bi(`Has vendido ${pasesTxt} por ${eurosEnteros(pases.sold_cents, t.currency)} en tu local.`, `You've sold ${pasesTxt} for ${eurosEnteros(pases.sold_cents, t.currency)} at your venue.`)
    : bi('Cuando valides códigos, aquí verás lo que te traen tus ofertas.', 'When you validate codes, you’ll see here what your offers bring in.'))
    : !t.brought_priced ? bi(`Tus ofertas trajeron ${visitas(t.brought_visits)}. Ninguna tenía precio, así que no sumamos euros.`, `Your offers brought in ${visitas(t.brought_visits)}. None had a price, so we don’t add up euros.`)
      : bi(`Tus ofertas trajeron al menos ${cifraTrajo}${conTicket} en ${visitas(t.brought_visits)}.`, `Your offers brought in at least ${cifraTrajo}${conTicket} from ${visitas(t.brought_visits)}.`);
  // Encargos recogidos (P14 · A-92): ya suman en euros y visitas; la base
  // de antes no los da.
  const enc = t.preorders || {};
  const encFrase = enc.picked_up > 0 ? bi(enc.picked_up === 1 ? ` Incluye 1 encargo recogido (${eurosEnteros(enc.cents || 0, t.currency)}).` : ` Incluye ${fmtNum(enc.picked_up)} encargos recogidos (${eurosEnteros(enc.cents || 0, t.currency)}).`,
    enc.picked_up === 1 ? ` Includes 1 picked-up pre-order (${eurosEnteros(enc.cents || 0, t.currency)}).` : ` Includes ${fmtNum(enc.picked_up)} picked-up pre-orders (${eurosEnteros(enc.cents || 0, t.currency)}).`) : '';
  const fraseTrajoTodo = t.brought_visits ? fraseTrajo + pasesFrase + encFrase : fraseTrajo;
  const comoTrajo = helpBox(I18N.t('¿Cómo se calcula?'), bi(
    '<p>Por cada código validado sumamos el precio de la oferta por persona (el que tenía cuando la persona consiguió el código) por las plazas.</p><p>Si alguien del equipo apunta el importe del ticket al validar, o después en «Últimos validados», usamos ese importe en lugar de la estimación.</p><p>Las ofertas sin precio (gratis o solo un descuento) cuentan como visitas, pero no suman euros. Cada código validado es una visita, aunque entren varias personas con él.</p><p>Por eso es un mínimo: lo que la gente gasta además, o en otras visitas, no lo vemos.</p><p>Los bonos que vendes en tu local suman una vez, al venderlos, con el precio que has puesto; cada uso no suma.</p><p>Los encargos recogidos suman su precio (el de cada producto por las unidades) y cuentan como visita.</p><p>Lo que das con «Dar en el momento» cuenta como visita (una por persona y día), pero no suma euros.</p>',
    '<p>For each validated code we add the offer’s price per person (the one it had when the person got the code) times the number of places.</p><p>If someone on the team enters the receipt total when validating, or later in “Recently validated”, we use that amount instead of the estimate.</p><p>Offers without a price (free or just a discount) count as visits but don’t add euros. Each validated code is one visit, even if several people come in with it.</p><p>That’s why it’s a minimum: we can’t see what people spend on top of that, or on other visits.</p><p>Passes you sell at your venue count once, when you sell them, at the price you set; uses don’t add anything.</p><p>Picked-up pre-orders add their price (each product times its units) and count as a visit.</p><p>Whatever you give with “Give on the spot” counts as a visit (one per person per day), but doesn’t add any euros.</p>'));

  const loy = r.loyalty || {};
  const toquesTotal = Array.isArray(toques) ? toques.reduce((a, f) => a + (Number(f.taps) || 0), 0) : 0;
  // Por publicación: al tocar una, sus cifras (comparación con las de tu
  // zona, día a día y asistencia), como la hoja de la app.
  const porPublicacion = `<div class="card"><h2>Por publicación</h2>${gestiona() ? '<div class="actions" style="margin-bottom:10px"><button class="btn sm" id="csvOffers">Descargar CSV</button></div>' : ''}
      <p class="muted" style="margin:0 0 10px">${esc(bi('Toca una para ver su detalle, de dónde llegan y cómo va frente a las de tu zona.', 'Tap one to see its details, where people come from and how it compares with others nearby.'))}</p>
      ${table({
        cols: [
          { h: 'Publicación', r: (o) => `${o.status === 'archived' ? `<b class="title">${esc(o.title)}</b>` : `<button type="button" class="linkbtn title" data-cifras-of="${esc(o.id)}">${esc(o.title)}</button>`}<span class="sub">${esc(LABELS[o.kind] || o.kind)} · ${fmtDate(o.starts_at)}${o.status === 'archived' ? ` ${tag('archived')}` : ''}</span>` },
          { h: 'Precio', num: true, r: (o) => fmtMoney(o.price_cents, o.currency) },
          { h: 'Vistas', num: true, r: (o) => fmtNum(o.views) },
          // Sin código (§4zzz-sincodigo): en vez de códigos, sus «Voy»; canjes, ninguno.
          { h: 'Códigos', num: true, r: (o) => (o.no_code ? `${fmtNum(o.going || 0)} ${esc(I18N.t('«Voy»'))}` : fmtNum(o.codes)) },
          { h: 'Canjes', num: true, r: (o) => (o.no_code ? esc(I18N.t('Sin código')) : fmtNum(o.redeemed)) },
          ...(entidadCifras || !gestiona() ? [] : [{ h: 'Ha traído', num: true, r: (o) => (o.brought_cents ? esc(eurosEnteros(o.brought_cents, o.currency)) : '—') }]),
          { h: 'Plazas libres', num: true, r: (o) => (o.max_redemptions == null ? '—' : `${o.seats_left}/${o.max_redemptions}`) },
        ],
        rows: r.offers || [],
        empty: 'No hay publicaciones en este periodo.',
      })}
    </div>
`;
  // Cada bloque del detalle lleva su resumen de una línea (`data-res`): se
  // ve con el bloque cerrado, como en la app.
  const conRes = (html, res) => (html ? html.replace('<div class="card"', `<div class="card" data-res="${esc(res)}"`) : '');
  // RRPP (propietario y encargado): apuntados y quién ha entrado.
  let rrppHtml = '';
  if (gestiona() && typeof rrppNocheHoy === 'function') {
    const rep = await rrppRepP;
    const filasR = rep?.promoters || [];
    if (filasR.length) {
      const fir = filasR.reduce((a, x) => a + (x.signed || 0), 0);
      const ent = filasR.reduce((a, x) => a + (x.entered || 0), 0);
      rrppHtml = conRes(`<div class="card"><h2>RRPP</h2>${table({
        cols: [
          { h: bi('RRPP', 'Promoter'), r: (x) => `<b class="title">${esc(rrppNombre(x))}</b>` },
          { h: bi('Apuntados', 'Signed up'), num: true, r: (x) => fmtNum(x.signed) },
          { h: bi('Han entrado', 'Got in'), num: true, r: (x) => fmtNum(x.entered) },
          { h: bi('Conversión', 'Conversion'), num: true, r: (x) => pct(x.entered || 0, x.signed || 0) },
          { h: bi('Fuera de su oferta', 'Outside their offer'), num: true, r: (x) => fmtNum(x.off_offer) },
        ],
        rows: filasR,
      })}<p style="margin:10px 0 0"><a class="btn" href="/panel/rrpp">${esc(bi('Abrir RRPP', 'Open Promoters'))}</a></p></div>`,
      bi(`Apuntados: ${fmtNum(fir)} · Han entrado: ${fmtNum(ent)}`, `Signed up: ${fmtNum(fir)} · Got in: ${fmtNum(ent)}`));
    }
  }
  v.innerHTML = `
    <div class="page-head"><h1>Cifras</h1><span class="spacer"></span>
      <span class="periodo" role="group" aria-label="${esc(bi('Periodo', 'Period'))}">${[7, 30, 90, 365].map((d) => `<a class="btn sm ${!r.year && d === days ? '' : 'ghost'}" href="/panel/informe/${d}"${!r.year && d === days ? ' aria-current="true"' : ''}>${d === 365 ? bi('1 año', '1 year') : bi(`${d} días`, `${d} days`)}</a>`).join(' ')}</span>
    </div>
    ${Array.isArray(r.years) && r.years.length ? `<p class="periodo periodo-anos" role="group" aria-label="${esc(bi('Por años', 'By year'))}"><span class="muted">${esc(bi('Por años', 'By year'))}:</span> ${r.years.map((y) => `<a class="btn sm ${r.year === y ? '' : 'ghost'}" href="/panel/informe/${y}"${r.year === y ? ' aria-current="true"' : ''}>${y}</a>`).join(' ')}</p>` : ''}
    ${entidadCifras || !gestiona() ? '' : `<div class="card trajo"><h2>Cuánto te ha traído Klendar</h2>
      ${grande ? `<p class="trajo-min">${esc(bi('Al menos', 'At least'))}</p><p class="trajo-cifra">${esc(cifraTrajo)}</p>` : ''}
      <p class="${grande ? 'muted' : ''}" style="margin:4px 0 10px">${esc(fraseTrajoTodo)}</p>
      ${comoTrajo}
    </div>`}

    <div class="kpis kpis-top">
      <div class="kpi"><b>${fmtNum(t.brought_visits)}</b><span>${esc(bi('Visitas', 'Visits'))}</span></div>
      ${entidadCifras ? '' : `<div class="kpi"><b>${fmtNum(loy.new_customers)}</b><span>${esc(bi('Clientes nuevos', 'New customers'))}</span></div>
      <div class="kpi"><b>${fmtNum(loy.repeat_customers)}</b><span>${esc(bi('Repiten', 'Come back'))}</span></div>`}
      <div class="kpi"><b>${t.ratings ? `${Number(t.rating).toLocaleString(LOC(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} (${t.ratings})` : '—'}</b><span>${esc(I18N.t('Valoración'))}</span></div>
    </div>

    <div id="cifrasDetalle">
    <div class="card" data-abierto data-res="${esc(bi(`${fmtNum(t.views)} vistas · ${fmtNum(t.redeemed)} canjes`, `${fmtNum(t.views)} views · ${fmtNum(t.redeemed)} redemptions`))}"><h2>${esc(bi('Vistas y canjes', 'Views and redemptions'))}</h2>
      <div class="kpis">
        <div class="kpi"><b>${fmtNum(t.views)}</b><span>Vistas</span></div>
        <div class="kpi"><b>${fmtNum(t.codes)}</b><span>Códigos generados</span></div>
        <div class="kpi"><b>${fmtNum(t.redeemed)}</b><span>Canjes validados</span></div>
        <div class="kpi"><b>${pct(t.redeemed, t.codes)}</b><span>De código a canje</span></div>
      </div>
      <p class="muted" style="margin:10px 0 0">${biTrozos(`<b>${fmtNum(t.unused)}</b> ${t.unused === 1 ? 'código se quedó' : 'códigos se quedaron'} sin usar.${best ? ` La hora a la que más se canjea es a las <b>${String(best.hour).padStart(2, '0')}:00</b>.` : ''}`, `<b>${fmtNum(t.unused)}</b> ${t.unused === 1 ? 'code was' : 'codes were'} never used.${best ? ` The busiest redemption hour is <b>${String(best.hour).padStart(2, '0')}:00</b>.` : ''}`)}</p>
      ${t.offline > 0 ? `<p class="muted" style="margin:4px 0 0">${esc(bi(`${fmtNum(t.offline)} ${t.offline === 1 ? 'validado' : 'validados'} sin conexión (a la hora en que se escanearon).`,
        `${fmtNum(t.offline)} validated offline (at the time they were scanned).`))}</p>` : ''}
      <p class="muted" style="margin:4px 0 0">${esc(I18N.t('Favoritos'))}: ${fmtNum(t.favorites)}</p>
      <h3 style="margin:14px 0 6px">Día a día</h3>
      <div class="spark">${(r.daily || []).map((d) => `<i title="${d.day}: ${d.views} ${bi('vistas', 'views')}, ${d.redeemed} ${bi('canjes', 'redemptions')}" style="height:${Math.round((d.views / maxDay) * 100)}%"><u style="height:${d.views ? Math.round((d.redeemed / Math.max(d.views, 1)) * 100) : 0}%"></u></i>`).join('')}</div>
      <p class="muted" style="margin:8px 0 0">Cada barra es un día: la altura son las vistas y la parte rellena, los canjes.</p>
    </div>

    ${conRes(porPublicacion, herrPl((r.offers || []).length, ['1 publicación', 'publicaciones'], ['1 publication', 'publications']))}

    ${conRes(audienciaHtml(aud), herrPl(aud?.people || 0, ['1 persona', 'personas'], ['1 person', 'people']))}

    ${conRes(informeSellosHtml(r.stamps), herrPl(r.stamps?.given || 0, ['1 sello', 'sellos'], ['1 stamp', 'stamps']))}

    ${conRes(informeFidelizarHtml(r.loyalty), bi(`Repiten: ${fmtNum(loy.repeat_customers)}/${fmtNum(loy.customers)}`, `Come back: ${fmtNum(loy.repeat_customers)}/${fmtNum(loy.customers)}`))}

    ${pases.sold || pases.uses || pases.active ? `<div class="card" data-res="${esc(bi(`Bonos vendidos: ${fmtNum(pases.sold)}`, `Passes sold: ${fmtNum(pases.sold)}`))}"><h2>Bonos</h2>
      <div class="kpis">
        <div class="kpi"><b>${fmtNum(pases.sold)}</b><span>Bonos vendidos</span></div>
        <div class="kpi"><b>${fmtNum(pases.uses)}</b><span>Usos</span></div>
        <div class="kpi"><b>${fmtNum(pases.active)}</b><span>Bonos activos</span></div>
      </div></div>` : ''}

    ${(t.spot || {}).given ? `<div class="card" data-res="${esc(I18N.t(t.spot.given === 1 ? '1 dado' : `${fmtNum(t.spot.given)} dados`))}"><h2>Del momento</h2>
      <div class="kpis">
        <div class="kpi"><b>${fmtNum(t.spot.gifts)}</b><span>Detalles</span></div>
        <div class="kpi"><b>${fmtNum(t.spot.stamps)}</b><span>Sellos</span></div>
        <div class="kpi"><b>${fmtNum(t.spot.pass_uses)}</b><span>Usos de bono</span></div>
      </div>
      <p class="muted" style="margin:10px 0 0">Lo que das con «Dar en el momento». Cada persona cuenta como visita una vez al día, sin sumar euros.</p></div>` : ''}

    ${conRes(toquesEnlacesHtml(toques), herrPl(toquesTotal, ['1 toque', 'toques'], ['1 tap', 'taps']))}
    <div id="informeMesa"></div>
    <div id="informeAforo"></div>
    <div id="informeListo"></div>

    ${rrppHtml}

    ${conRes(await seriesHtmlP, '')}


    ${!gestiona() ? `<div class="card" data-res="${esc(bi('Solo cifras', 'Figures only'))}"><h2>Canjes validados</h2><p class="muted" style="margin:0">${esc(bi(
      'Ves las cifras del negocio. La lista de canjes, con quién validó cada uno, y la descarga en CSV son solo para el propietario y los encargados.',
      'You can see the business’s figures. The list of redemptions, with who validated each one, and the CSV download are only for the owner and managers.'))}</p></div>` : `
    <div class="card" data-res="${esc(herrPl(Number(r.redemptions_total ?? (r.redemptions || []).length), ['1 canje', 'canjes'], ['1 redemption', 'redemptions']))}"><h2>Canjes validados</h2><div class="actions" style="margin-bottom:10px"><button class="btn sm" id="csvRed">Descargar CSV</button></div>
      <p class="muted" style="margin:0 0 10px">Cada línea es un código validado en el local, con quién lo validó. Sirve de justificante para el gestor.</p>
      <div id="canjesTabla">${tablaCanjes(canjes.slice(0, CANJES_POR_PARTE))}</div>${canjesHayMas ? botonVerMas('canjes') : ''}
    </div>`}
    </div>`;
  cifrasPlegar($('#cifrasDetalle', v));

  $$('[data-cifras-of]', v).forEach((b) => {
    b.onclick = async () => {
      cifrasDialogo(await miPublicacion(b.dataset.cifrasOf).catch(() => null));
    };
  });
  // «QR de mesa · 142 escaneos este mes» (panel/mesa.js), si lo tiene.
  if (typeof mesaCifras === 'function') mesaCifras($('#informeMesa', v));
  // «Aforo · A qué hora se llenó» (panel/aforo.js), si cuenta o ha contado.
  if (typeof aforoCifras === 'function') aforoCifras($('#informeAforo', v));
  if (typeof listoCifras === 'function') listoCifras($('#informeListo', v));
  if (!gestiona()) return;
  $('#csvOffers').onclick = () => downloadCsv(`cifras-${BIZ.name}`, r.offers || [], [
    ['title', 'Publicación'], [(o) => I18N.t(LABELS[o.kind] || o.kind), 'Tipo'], [(o) => csvFecha(o.starts_at), 'Fecha'],
    [(o) => (o.price_cents == null ? '' : (o.price_cents / 100).toFixed(2)), 'Precio'],
    ['views', 'Vistas'], ['codes', 'Códigos'], ['redeemed', 'Canjes'],
    [(o) => ((o.brought_cents || 0) / 100).toFixed(2), 'Ha traído al menos (€)'],
    ['max_redemptions', 'Aforo'], ['seats_left', 'Plazas libres'],
  ].map(([c, h]) => [c, I18N.t(h)]));
  const masCanjes = () => {
    const b = $('[data-ver-mas="canjes"]', v);
    if (!b) return;
    b.onclick = async () => {
      b.disabled = true;
      try {
        const parte = await canjesParte(r.from, canjes[canjes.length - 1], CANJES_POR_PARTE, r.until);
        canjes.push(...parte);
        canjesHayMas = parte.length >= CANJES_POR_PARTE;
        $('#canjesTabla', v).innerHTML = tablaCanjes(canjes);
        b.closest('.ver-mas').remove();
        if (canjesHayMas) { $('#canjesTabla', v).insertAdjacentHTML('afterend', botonVerMas('canjes')); masCanjes(); }
        I18N.translate($('#canjesTabla', v));
      } catch (e) { toast(friendly(e.message), true); b.disabled = false; }
    };
  };
  masCanjes();
  // Todos los del periodo, parte a parte: nunca solo los que se ven.
  $('#csvRed').onclick = async () => {
    const b = $('#csvRed');
    b.disabled = true;
    let todos;
    try { todos = r.from ? await todasLasPartes((ultima, tam) => canjesParte(r.from, ultima, tam, r.until), 200) : (r.redemptions || []); } catch (e) { toast(friendly(e.message), true); b.disabled = false; return; }
    b.disabled = false;
    downloadCsv(`canjes-${BIZ.name}`, todos, [
    [(x) => csvFecha(x.at), 'Fecha y hora'], [(x) => queValidado(x), 'Tipo'], ['title', 'Qué'], ['code', 'Código'], [(x) => x.seats ?? 1, 'Plazas'],
    [(x) => (x.paid_cents == null ? '' : (x.paid_cents / 100).toFixed(2)), 'Precio'],
    [(x) => (x.ticket_cents == null ? '' : (x.ticket_cents / 100).toFixed(2)), 'Ticket'], ['by', 'Validado por'],
    [(x) => (x.offline ? bi('sí', 'yes') : ''), 'Sin conexión'],
  ].map(([c, h]) => [c, I18N.t(h)]));
  };
};

// ── Reseñas ─────────────────────────────────────────────────────────────────
// Las reseñas del negocio, para contestarlas. Lo mismo que «Reseñas» en la
// app: la respuesta se ve debajo, para todo el mundo, y a quien escribió le
// llega una notificación la primera vez.
const estrellas = (n) => `<span class="stars" aria-label="${n}/5">${'★'.repeat(n)}<span>${'★'.repeat(5 - n)}</span></span>`;
// La media, cuántas y las «sin responder» las cuenta la base con todas
// (`business_review_summary`); la lista llega por partes («Ver más»).
const RESENAS_POR_PARTE = 20;
const resenasParte = (ultima) => rpc('business_reviews', { p_id: BIZ.id, p_limit: RESENAS_POR_PARTE, ...cursorDe(ultima) }).then((x) => x || []);
PAGES.resenas = async (v) => {
  const [primera, resumen] = await Promise.all([
    resenasParte(null),
    rpc('business_review_summary', { p_business: BIZ.id }).catch(() => null),
  ]);
  const lista = [...primera];
  let hayMas = primera.length >= RESENAS_POR_PARTE;
  const total = Number(resumen?.count ?? lista.length) || 0;
  const media = resumen?.avg != null ? Number(resumen.avg) : (lista.length ? lista.reduce((s, r) => s + r.rating, 0) / lista.length : 0);
  const sin = Number(resumen?.unanswered ?? lista.filter((r) => !r.reply).length) || 0;
  const media1 = media.toFixed(1).replace('.', I18N.lang === 'en' ? '.' : ',');
  // «Proponer respuesta» (panel/ayudas.js), si está encendido: sin esto, como siempre.
  const iaResp = window.KAyudas && gestiona() ? await KAyudas.respuestasActivas() : null;
  // Sitio sensible (P10, A-21): «Persona usuaria», también para el equipo. La
  // foto de Google no se pide desde aquí (A-53): la inicial.
  const nombreDe = (r) => (r.anonymous ? I18N.t('Persona usuaria') : (r.display_name || 'Usuario de Klendar'));
  const fotoDe = (r) => (!r.anonymous && r.avatar_url && !/^https:\/\/lh[3-6]\.googleusercontent\.com\//i.test(r.avatar_url) ? r.avatar_url : '');
  const fila = (r, i) => `<article class="card">
        <header><span class="av">${fotoDe(r) ? `<img src="${esc(fotoDe(r))}" alt="">` : esc(nombreDe(r).trim().charAt(0).toUpperCase())}</span>
          <span><b>${esc(nombreDe(r))}</b><small class="muted">${esc(fmtDate(r.created_at))}</small></span>${estrellas(r.rating)}</header>
        ${r.comment ? `<p>${esc(r.comment)}</p>` : ''}
        ${r.photo_url ? `<img class="foto" src="${esc(r.photo_url)}" alt="" loading="lazy">` : ''}
        ${r.reply ? `<div class="respuesta"><b>Respuesta de <span>${esc(BIZ.name)}</span></b>${r.reply_at ? `<small class="muted"> · ${esc(fmtDate(r.reply_at))}</small>` : ''}<p>${esc(r.reply).replace(/\n/g, '<br>')}</p>${r.edited_after_reply ? `<p class="muted"><small>${esc(I18N.t('Respondió a una versión anterior de la reseña.'))}</small></p>` : ''}</div>` : ''}
        ${r.reply_pending ? `<div class="respuesta"><b>Tu respuesta, en revisión</b> <span class="tag st-pending">En revisión</span><p>${esc(r.reply_pending).replace(/\n/g, '<br>')}</p></div>` : ''}
        ${gestiona() ? `<div class="pie">${iaResp?.available && !r.reply && !r.reply_pending && r.comment ? `<button class="btn sm ghost ia-proponer" data-prop="${i}">${KAyudas.CHISPA}<span>${esc(I18N.t('Proponer respuesta'))}</span></button>` : ''}<button class="btn sm" data-resp="${i}">${ms(r.reply ? 'edit' : 'reply')}${r.reply ? 'Editar respuesta' : 'Responder'}</button></div>` : ''}
      </article>`;
  v.innerHTML = `
    <div class="page-head"><h1>Reseñas</h1><span class="spacer"></span>
      <a class="btn sm ghost" href="${APP_URL}/b/${esc(BIZ.id)}#resenas" target="_blank" rel="noopener">Ver en tu ficha ↗</a></div>
    ${helpBox('¿Para qué contestar?', '<p>Una reseña mala contestada con educación pesa mucho menos que una sin contestar, y una buena con un «gracias» anima a volver. La respuesta se ve debajo de la reseña, en la app y en la web, y a quien la escribió le llega una notificación.</p><p>Puedes cambiarla cuando quieras. Si la dejas vacía, se borra.</p>')}
    ${total ? `<div class="card resumen-resenas">${estrellas(Math.round(media))}
      <b>${esc(I18N.lang === 'en' ? `${media1} average · ${total} review${total === 1 ? '' : 's'}` : `${media1} de media · ${total} reseña${total === 1 ? '' : 's'}`)}</b>
      <span class="spacer"></span>${sin ? `<span class="tag st-pending">${esc(I18N.lang === 'en' ? `${sin} unanswered` : `${sin} sin responder`)}</span>` : ''}</div>` : ''}
    ${lista.length ? `<div class="resenas-panel" id="resenasLista">${lista.map(fila).join('')}</div>${hayMas ? botonVerMas('resenas') : ''}`
    : '<div class="card"><p class="muted" style="margin:0">Todavía no tienes reseñas. Llegan cuando la gente canjea y vuelve a contarlo.</p></div>'}`;

  // Si falla al publicar, el cuadro sigue abierto con lo escrito y el error
  // (revisión 3-12, A84; antes se cerraba y se perdía). Borrar (vacía) va
  // aparte, con su «¿Seguro?».
  const errResp = (res) => (res?.error === 'invalid_reply' ? I18N.t('Escribe al menos 2 caracteres.')
    : res?.error === 'not_authorized' ? I18N.t(ERRORS.not_authorized) : I18N.t('No se ha podido guardar'));
  let guardado = null;
  const responder = async (r, borrador) => {
    guardado = null;
    const espera = modal({
      title: 'Responder a la reseña',
      // Un borrador de la IA dice que lo es, y que no se envía sin él.
      intro: esc(borrador ? KAyudas.avisoBorrador(borrador) : I18N.t('Se ve debajo de la reseña, para todo el mundo. A quien la escribió le llega una notificación.')),
      fields: [{ name: 'reply', label: 'Tu respuesta', type: 'textarea', value: borrador?.draft || r.reply || '', maxlength: 500, rows: 6,
        placeholder: 'Gracias por venir. Nos alegra que…' }],
      html: borrador ? '<p class="ia-aviso-borrador" style="margin:0;text-align:end"></p>' : '',
      submit: 'Publicar',
      enviar: async (o) => {
        const texto = o.reply.trim();
        if (!texto || texto === (r.reply || '')) return null;
        if (texto.length < 2) return I18N.t('Escribe al menos 2 caracteres.');
        const res = await rpc('reply_to_review', { p_review: r.id, p_reply: texto }).catch((e) => ({ ok: false, error: e.message }));
        if (!res?.ok) return errResp(res);
        guardado = res;
        return null;
      },
    });
    // «Avisar de esta respuesta» junto al borrador de la IA (política de IA de Play).
    if (borrador) avisoIA($('#modal .ia-aviso-borrador'), 'review_replies', borrador.draft);
    const out = await espera;
    if (!out) return;
    const texto = out.reply.trim();
    if (texto === (r.reply || '')) return;
    let res = guardado;
    if (!texto) {
      if (!(await confirmDlg('Borrar la respuesta', '', { submit: 'Borrar', danger: true }))) return;
      res = await rpc('reply_to_review', { p_review: r.id, p_reply: '' }).catch((e) => ({ ok: false, error: e.message }));
      if (!res?.ok) { toast(errResp(res), true); return; }
    }
    if (!res?.ok) return;
    toast(res.status === 'review' ? 'Lo revisamos antes de publicarlo porque puede contener lenguaje ofensivo. Normalmente en menos de 24 h.'
      : texto ? 'Respuesta publicada' : 'Respuesta borrada');
    route();
  };
  const conecta = () => {
    $$('[data-resp]', v).forEach((b) => { b.onclick = () => responder(lista[+b.dataset.resp]); });
    $$('[data-prop]', v).forEach((b) => {
      b.onclick = async () => {
        b.disabled = true;
        b.classList.add('mov-ocupado');
        b.setAttribute('aria-busy', 'true');
        const r = lista[+b.dataset.prop];
        const borrador = await KAyudas.proponer(r.id, iaResp);
        b.disabled = false;
        b.classList.remove('mov-ocupado');
        b.removeAttribute('aria-busy');
        if (borrador) responder(r, borrador);
      };
    });
  };
  conecta();
  const mas = () => {
    const b = $('[data-ver-mas="resenas"]', v);
    if (!b) return;
    b.onclick = async () => {
      b.disabled = true;
      try {
        const desde = lista.length;
        const parte = await resenasParte(lista[lista.length - 1]);
        lista.push(...parte);
        hayMas = parte.length >= RESENAS_POR_PARTE;
        $('#resenasLista', v).insertAdjacentHTML('beforeend', parte.map((r, k) => fila(r, desde + k)).join(''));
        b.closest('.ver-mas').remove();
        if (hayMas) { $('#resenasLista', v).insertAdjacentHTML('afterend', botonVerMas('resenas')); mas(); }
        I18N.translate($('#resenasLista', v));
        conecta();
        $$('#resenasLista > article', v)[desde]?.setAttribute('tabindex', '-1');
        $$('#resenasLista > article', v)[desde]?.focus();
      } catch (e) { toast(friendly(e.message), true); b.disabled = false; }
    };
  };
  mas();
};

// ── Días cerrados ───────────────────────────────────────────────────────────
// Vacaciones, festivos, obras. Mientras dura uno no se ve nada del negocio
// (como «Cerrado por hoy» en la app) y la ficha dice hasta cuándo.
const diaLargo = (iso) => new Intl.DateTimeFormat(LOC(), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
// «Del 12 al 13 de octubre» si es el mismo mes; si no, cada día con su mes.
const diaSolo = (iso) => String(Number(iso.slice(8, 10)));
const rangoDias = (a, b) => (a.slice(0, 7) === b.slice(0, 7) ? [diaSolo(a), diaLargo(b)] : [diaLargo(a), diaLargo(b)]);
const hoyNegocio = () => KZ.hoy(TZ);
const ERR_CIERRE = {
  // Para más tiempo, pausar el plan (C111; P06 · A-164).
  too_long: 'Como mucho tres meses seguidos. Para parar más tiempo, pausa tu plan.',
  too_many: 'Ya tienes 12 cierres por delante. Quita alguno antes.',
  in_the_past: 'Esas fechas ya han pasado.',
  invalid_range: 'El último día no puede ser antes que el primero.',
  not_authorized: ERRORS.not_authorized,
};
PAGES.cerrados = async (v) => {
  // Como la app (paridad 2026-10-22): los cierres por delante, los días con
  // otro horario (si hay) y un solo «Añadir…» que pregunta qué: «Cerrar unos
  // días» o «Abrir con otro horario». Cada uno, en su diálogo.
  const [lista, especiales] = await Promise.all([
    rpc('business_closures', { p_business: BIZ.id }),
    rpc('business_special_days', { p_business: BIZ.id }).catch(() => []),
  ]);
  const dias = Array.isArray(especiales) ? especiales : [];
  const hoy = hoyNegocio();
  // Como el selector de la app: hasta un año por delante.
  const maxDia = new Date(Date.parse(`${hoy}T00:00:00Z`) + 366 * 864e5).toISOString().slice(0, 10);
  const tramo = (c) => (c.starts_on === c.ends_on
    ? (I18N.lang === 'en' ? `On ${diaLargo(c.starts_on)}` : `El ${diaLargo(c.starts_on)}`)
    : (([a, b]) => (I18N.lang === 'en' ? `From ${a} to ${b}` : `Del ${a} al ${b}`))(rangoDias(c.starts_on, c.ends_on)));
  const largo = (iso) => new Intl.DateTimeFormat(LOC(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
  const vacio = !lista.length && !dias.length;
  v.innerHTML = `
    <div class="page-head"><h1>Días cerrados</h1></div>
    ${helpBox('¿Cómo funciona?', '<p>Vacaciones, festivos, obras. Esos días no sales como abierto ni salen tus ofertas y eventos de esos días (lo de otros días, sí), y tu ficha dice hasta cuándo cierras. Al acabar, todo vuelve a verse solo.</p><p>Como mucho tres meses seguidos y doce cierres por delante.</p>')}
    ${vacio ? vacioEditor({
    // Vacío: el estado vacío común con las dos opciones de «Añadir…» (§4zzz-vacios).
    icono: 'event_busy',
    titulo: I18N.t('No tienes días cerrados por delante.'),
    texto: bi('Marca vacaciones, festivos u obras, por ejemplo «del 1 al 15 de agosto», y tu ficha dirá hasta cuándo cierras.', 'Mark holidays, bank holidays or works, for example “1 to 15 August”, and your page will say until when you’re closed.'),
    principal: gestiona() ? { texto: I18N.t('Cerrar unos días'), attrs: 'data-cierre="cerrar"' } : null,
    atajos: gestiona() ? [{ texto: I18N.t('Abrir con otro horario'), attrs: 'data-cierre="otro"' }] : [],
  }) : ''}
    ${lista.length ? `<div class="card"><h2>Por delante</h2>${table({
      cols: [
        { h: 'Días', r: (c) => `<b class="title">${esc(tramo(c))}</b>${c.starts_on <= hoy && hoy <= c.ends_on ? ` ${tag('Ahora', 'st-pending')}` : ''}` },
        { h: 'Motivo', r: (c) => esc(c.reason || '—') },
        ...(gestiona() ? [{ h: '', r: (c, i) => `<span class="actions"><button class="btn sm ghost" data-del="${i}">${ms('delete')}Quitar</button></span>` }] : []),
      ],
      rows: lista,
    })}</div>` : ''}
    ${dias.length ? `<div class="card"><h2>${esc(I18N.t('Días con otro horario'))}</h2>${table({
      cols: [
        { h: 'Día', r: (d) => `<b class="title">${esc(largo(d.day))}</b>` },
        { h: 'Horario', r: (d) => esc([pedTramos(d.hours), d.holiday].filter(Boolean).join(' · ')) },
        ...(gestiona() ? [{ h: '', r: (d, i) => `<span class="actions"><button class="btn sm ghost" data-edit-dia="${i}">${ms('edit')}Editar</button><button class="btn sm ghost" data-del-dia="${i}">${ms('delete')}Quitar</button></span>` }] : []),
      ],
      rows: dias,
    })}</div>` : ''}
    ${gestiona() && !vacio ? `<p class="actions cierres-anadir"><button class="btn primary principal" type="button" id="anadirCierre">${esc(I18N.t('Añadir…'))}</button></p>` : ''}`;

  // Quitar unos días cerrados o un día con otro horario se deshace: sin
  // preguntar, fuera de la lista y con «Deshacer»; se quita de verdad cuando
  // se va el aviso (como la app).
  const quitaFila = (b, msg, fn, id, errores) => {
    const fila = b.closest('tr') || b.parentElement;
    const negocio = BIZ.id;
    quitaConDeshacer(msg, {
      ocultar: () => { fila.hidden = true; },
      mostrar: () => { fila.hidden = false; },
      hacer: async () => {
        const r = await rpc(fn, { p_id: id }).catch(() => null);
        if (!r?.ok) { toast(errores[r?.error] || 'No se ha podido guardar', true); fila.hidden = false; return; }
        if (v.isConnected && BIZ?.id === negocio) route();
      },
    });
  };
  $$('[data-del]', v).forEach((b) => { b.onclick = () => {
    quitaFila(b, 'Días cerrados quitados', 'delete_business_closure', lista[+b.dataset.del].id, ERR_CIERRE);
  }; });
  $$('[data-edit-dia]', v).forEach((b) => { b.onclick = () => cierresOtroHorario(hoy, maxDia, dias[+b.dataset.editDia]).catch((e) => toast(friendly(e.message), true)); });
  $$('[data-del-dia]', v).forEach((b) => { b.onclick = () => {
    quitaFila(b, 'Día con otro horario quitado', 'delete_business_day_hours', dias[+b.dataset.delDia].id, PED_ERR_DIA);
  }; });
  const hazlo = async (que) => {
    if (que === 'cerrar') await cierresCerrar(hoy, maxDia);
    if (que === 'otro') await cierresOtroHorario(hoy, maxDia);
  };
  $$('[data-cierre]', v).forEach((b) => { b.onclick = () => hazlo(b.dataset.cierre); });
  const anadir = $('#anadirCierre', v);
  if (!anadir) return;
  anadir.onclick = async () => hazlo(await cierresElige());
};

/** «Añadir…» de «Días cerrados»: las dos opciones de la hoja de la app. */
function cierresElige() {
  return new Promise((resolve) => {
    const d = $('#modal');
    const op = (k, icon, titulo, frase) => `<button type="button" class="crear-op" data-elige="${k}">${ms(icon)}
      <span><b>${esc(I18N.t(titulo))}</b><small>${esc(I18N.t(frase))}</small></span>${ms('chevron_right')}</button>`;
    d.innerHTML = `<form method="dialog"><h2>${esc(I18N.t('Días cerrados'))}</h2>
      <div class="crear-ops">
        ${op('cerrar', 'event_busy', 'Cerrar unos días', 'Vacaciones, obras, un festivo… Esos días no sales como abierto ni salen tus ofertas y eventos de esos días.')}
        ${op('otro', 'event', 'Abrir con otro horario', 'Un día concreto con otro horario: un festivo, Nochebuena…')}
      </div>
      <div class="foot"><button type="button" class="btn ghost" data-cancel>${esc(I18N.t('Cancelar'))}</button></div></form>`;
    const cerrar = (x) => { d.close(); resolve(x); };
    $('[data-cancel]', d).onclick = () => cerrar(null);
    d.oncancel = (e) => { e.preventDefault(); cerrar(null); };
    $$('[data-elige]', d).forEach((b) => { b.onclick = () => cerrar(b.dataset.elige); });
    d.showModal();
  });
}

/** «Cerrar unos días»: del primero al último, con un motivo opcional. */
async function cierresCerrar(hoy, maxDia) {
  const r = await modal({
    title: I18N.t('Cerrar unos días'),
    submit: 'Añadir días cerrados',
    fields: [
      { name: 'from', type: 'date', label: 'Primer día', required: true, min: hoy, max: maxDia },
      { name: 'to', type: 'date', label: 'Último día', required: true, min: hoy, max: maxDia },
      { name: 'reason', label: I18N.t('Motivo (opcional)'), maxlength: 60, placeholder: I18N.t('Vacaciones') },
    ],
  });
  if (!r) return;
  const to = r.to || r.from;
  const reason = String(r.reason || '').trim();
  if (reason.length === 1) { toast(I18N.t('Escribe al menos 2 caracteres.'), true); return; }
  const dias = (new Date(to) - new Date(r.from)) / 864e5;
  if (dias < 0) { toast(I18N.t(ERR_CIERRE.invalid_range), true); return; }
  if (dias > 92) { toast(I18N.t(ERR_CIERRE.too_long), true); return; }
  if (r.from < hoy || to > maxDia) { toast(I18N.t('Elige días entre hoy y dentro de un año.'), true); return; }
  const res = await rpc('save_business_closure', { p_business: BIZ.id, p_starts: r.from, p_ends: to, p_reason: reason }).catch(() => null);
  if (!res?.ok) { toast(I18N.t(ERR_CIERRE[res?.error] || 'No se ha podido guardar'), true); return; }
  toast('Días cerrados guardados');
  // Eventos con reservas o lista de espera esos días: ¿cancelar y avisar o dejarlos?
  await avisaEventosDelCierre({ p_starts: r.from, p_ends: to });
  // Un tramo de 30 días seguidos o más: pausar el plan sale más a cuenta (Iván,
  // 3-12, C108; como la app). Una vez, al guardar; no con el lanzamiento gratis
  // ni a una entidad (no pagan), ni con el plan ya en pausa.
  const sub = typeof SUB === 'object' && SUB ? SUB : null;
  const sinPago = !sub || sub.plan_slug === 'free' || sub.billing?.entity === true || esEntidad()
    || sub.status === 'paused' || sub.billing?.hold === 'paused';
  if (dias >= 29 && !sinPago && await confirmDlg(I18N.t('Días cerrados'),
    I18N.t('Cierras más de un mes. Si pausas tu plan, no pagas mientras, pero tu ficha deja de salir hasta que vuelvas.'),
    { submit: I18N.t('Pausar mi plan') })) { go('/panel/plan'); return; }
  route();
}

/** «Abrir con otro horario»: un día y sus tramos (hasta tres; revisión 3-12,
 * A82). Con [dia], «Editar» ese día (antes había que quitarlo y ponerlo). Si
 * algo no vale o falla al guardar, el cuadro sigue abierto y lo dice. */
async function cierresOtroHorario(hoy, maxDia, dia = null) {
  let hecho = false;
  const espera = modal({
    title: I18N.t('Abrir con otro horario'),
    submit: 'Guardar',
    fields: [{ name: 'day', type: 'date', label: 'Día', required: true, min: hoy, max: maxDia, value: dia?.day || '' }],
    html: pedTramosHtml(dia?.hours),
    enviar: async (o) => {
      if (!o.day || o.day < hoy || o.day > maxDia) return I18N.t('Elige días entre hoy y dentro de un año.');
      const tramos = pedTramosLee($('#modal'));
      if (pedTramosMal(tramos)) return I18N.t(PED_TRAMOS_MAL);
      const res = await rpc('save_business_day_hours', { p_business: BIZ.id, p_day: o.day, p_hours: tramos }).catch(() => null);
      if (!res?.ok) return I18N.t(PED_ERR_DIA[res?.error] || 'No se ha podido guardar');
      hecho = true;
      return null;
    },
  });
  pedTramosMonta($('#modal'));
  I18N.translate($('#modal'));
  if (!(await espera) || !hecho) return;
  toast('Día con otro horario guardado'); route();
}

// ── Ayuda ───────────────────────────────────────────────────────────────────
PAGES.ayuda = async (v) => {
  v.innerHTML = `
    <div class="page-head"><h1>Preguntas frecuentes</h1></div>
    <div data-asistente hidden></div>
    <div class="card" id="ayudaVista"></div>
    <div class="card"><h2>Qué puedes hacer aquí</h2>
      <p>Este panel hace lo mismo que la app, desde el ordenador o desde el navegador del móvil: dar de alta el negocio, publicar ofertas y eventos, ver cómo van, validar códigos en la puerta y llevar el equipo.</p>
      <p>Está ordenado igual que el modo negocio de la app: Hoy (lo del día), Validar, Publicar y Negocio (tu ficha y todas las herramientas, por grupos).</p>
      <p class="muted">Para validar, escanea el QR con la cámara (la del móvil o la del portátil) o escribe el código que la persona tiene debajo del QR.</p></div>
    <div class="grid2">
      <div class="card"><h3>Una oferta que funciona</h3><ul style="margin:0;padding-left:18px">
        <li>Título corto y concreto, con el precio dentro.</li>
        <li>Ventana realista: lo que de verdad puedes servir.</li>
        <li>Aforo si hay stock limitado; así nadie se lleva un chasco.</li>
        <li>Foto propia, luz natural, sin texto encima.</li></ul></div>
      <div class="card"><h3>Un evento que se llena</h3><ul style="margin:0;padding-left:18px">
        <li>Publícalo con días de antelación: la gente lo guarda en su agenda.</li>
        <li>Activa la reserva de plaza si quieres saber cuánta gente viene.</li>
        <li>Pon el código «sin caducidad» para que valga como entrada.</li>
        <li>El día del evento, usa «Asistentes» para dar entrada.</li></ul></div>
    </div>
    <div class="card"><h2>¿Algo no cuadra?</h2><p class="muted" style="margin:0">Escríbenos a <a class="link" href="mailto:info@klendar.app">info@klendar.app</a> y lo miramos.</p></div>`;
  // El asistente de ayuda (assets/asistente.js), arriba y solo si está
  // encendido y con tope (`assistant_status`): como «Pregúntale al
  // asistente» en la Ayuda de la app («Ayuda guiada», 18-11).
  window.KL_ASISTENTE?.monta();
  // Las preguntas, aquí mismo y en el idioma del panel (los 8, como la Ayuda
  // de la app; assets/ayuda-vista.js), abiertas en «Para negocios».
  await window.KL_AYUDA?.monta($('#ayudaVista', v), { lang: I18N.lang, pestana: 'negocios' });
};

// ── Dar de baja el negocio ──────────────────────────────────────────────────
// Solo el propietario, de menos a más: descargar los datos, cerrar hasta
// nuevo aviso, cancelar la suscripción, traspasarlo y eliminarlo. La base lo
// vuelve a comprobar todo (migración 20261025100000). Lo mismo que «Dar de
// baja el negocio» en la app.

/** Cerrado hasta nuevo aviso: la base guarda esa pausa sin fin como
 * `paused_until` = 9999-12-31 (así lo esconde todo lo que ya escondía
 * «Cerrado por hoy»). */
const cerradoIndef = () => !!BIZ?.paused_until && new Date(BIZ.paused_until).getUTCFullYear() >= 9000;
const esPropietario = () => BIZ?.role === 'owner';
const diaLargoFecha = (iso) => (iso ? new Intl.DateTimeFormat(LOC(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  .format(new Date(`${String(iso).slice(0, 10)}T00:00:00Z`)) : '');

const ERR_BAJA = {
  already_cancelled: 'Ya estaba cancelada.',
  not_member: 'Esa persona ya no está en tu equipo.',
  self: 'Elige a otra persona del equipo.',
  not_found: 'Ya no está: puede que haya caducado.',
  expired: 'Ya no está: puede que haya caducado.',
  owner: 'El propietario no sale del equipo: traspasa el negocio o dalo de baja.',
  not_owner: 'Solo el propietario puede dar de baja el negocio.',
  reauth_required: 'Por seguridad, vuelve a confirmar que eres tú.',
  adult_required: 'Para ser propietario de un negocio hace falta tener 18 años y la fecha de nacimiento en el perfil. Esa persona aún no lo cumple.',
};
const errBaja = (codigo) => I18N.t(ERR_BAJA[codigo] || friendly(codigo));
/** Llama y, si la base dice `{ ok: false, error }` (o lanza un código que
 * conocemos), lo convierte en un error con su frase. */
async function rpcOk(fn, args) {
  let r;
  try {
    r = await rpc(fn, args);
  } catch (e) {
    const clave = String(e?.clave || '');
    const k = Object.keys(ERR_BAJA).sort((x, y) => y.length - x.length).find((x) => clave.includes(x));
    throw k ? new Error(errBaja(k)) : e;
  }
  if (r && r.ok === false) throw new Error(errBaja(r.error));
  return r;
}

/** «Confirma que eres tú» (contraseña o código de 6 cifras al correo) antes
 * de traspasar o eliminar el negocio, como en la app y «Tu cuenta». La lógica
 * está en /assets/identidad.js. Devuelve true si queda confirmado. */
async function confirmaIdentidad() {
  let id = null;
  try { id = await window.KL_IDENTIDAD?.(sb); } catch { id = null; }
  if (!id) { toast('No se ha podido. Vuelve a probar.', true); return false; }
  let tieneClave = true;
  try {
    const m = await rpc('my_auth_methods');
    if (typeof m?.has_password === 'boolean') tieneClave = m.has_password;
  } catch { tieneClave = (ME?.identities || []).some((i) => i.provider === 'email'); }
  const lang = I18N.lang === 'en' ? 'en' : 'es';
  return new Promise((resolve) => {
    const d = $('#modal');
    let conCodigo = !tieneClave;
    let enviado = false;
    let terminado = false;
    const acaba = async (ok) => {
      if (terminado) return;
      terminado = true;
      d.close();
      window.KL_CAPTCHA?.quita?.();
      await id.cerrar();
      resolve(ok);
    };
    const correo = esc(id.email);
    const pinta = () => {
      d.innerHTML = `<form method="dialog" novalidate><h2>Confirma que eres tú</h2>
        ${!conCodigo ? `<p class="muted" style="margin:0">Por seguridad, escribe tu contraseña actual.</p>
          <label class="f"><span>Contraseña actual</span><input name="clave" type="password" autocomplete="current-password"></label>`
        : !enviado ? `<p class="muted" style="margin:0">${bi(`Te mandaremos un código de 6 cifras a <b>${correo}</b>.`, `We'll email a 6-digit code to <b>${correo}</b>.`)}</p>`
        : `<p class="muted" style="margin:0">${bi(`Escribe el código de 6 cifras que te hemos mandado a <b>${correo}</b>.`, `Enter the 6-digit code we've sent to <b>${correo}</b>.`)}</p>
          <label class="f"><span>Código</span><input name="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></label>`}
        <p class="err" role="alert" style="margin:0"></p>
        <div class="kl-captcha-sitio" style="position:absolute"></div>
        <p style="margin:0">${!conCodigo ? '<button type="button" class="btn sm ghost" data-modo="codigo">Prefiero un código por correo</button>' : ''}
          ${conCodigo && enviado ? '<button type="button" class="btn sm ghost" data-reenvio>Enviar otro código</button>' : ''}
          ${conCodigo && tieneClave ? '<button type="button" class="btn sm ghost" data-modo="clave">Usar mi contraseña</button>' : ''}</p>
        <div class="foot"><button type="button" class="btn ghost" data-cancel>Cancelar</button>
          <button type="submit" class="btn primary">${conCodigo && !enviado ? 'Enviarme el código' : 'Seguir'}</button></div></form>`;
      I18N.translate(d);
      const form = $('form', d);
      const err = $('.err', d);
      const falla = (e, clave) => {
        const mala = clave && (e?.code === 'invalid_credentials' || /invalid login credentials/i.test(e?.message || ''));
        err.textContent = mala ? I18N.t('La contraseña no es correcta.') : window.KL_AUTH_ERROR(e, lang);
      };
      $('[data-cancel]', d).onclick = () => acaba(false);
      $$('[data-modo]', d).forEach((b) => { b.onclick = () => { conCodigo = b.dataset.modo === 'codigo'; pinta(); }; });
      const reenvio = $('[data-reenvio]', d);
      if (reenvio) {
        reenvio.onclick = async () => {
          reenvio.disabled = true;
          try { await id.mandarCodigo(); toast('Te hemos mandado otro código.'); } catch (e) { falla(e); }
          setTimeout(() => { reenvio.disabled = false; }, 60000);
        };
      }
      form.onsubmit = async (e) => {
        e.preventDefault();
        err.textContent = '';
        const boton = $('button[type=submit]', form);
        boton.disabled = true;
        try {
          if (!conCodigo) {
            const clave = form.elements.clave.value;
            if (!clave) { err.textContent = I18N.t('Obligatorio'); return; }
            try { await id.conClave(clave); } catch (x) { falla(x, true); return; }
            await acaba(true);
          } else if (!enviado) {
            try { await id.mandarCodigo(); } catch (x) { falla(x); return; }
            enviado = true;
            pinta();
          } else {
            const codigo = form.elements.codigo.value.replace(/\D/g, '');
            if (!/^\d{6}$/.test(codigo)) { err.textContent = I18N.t('Son 6 cifras.'); return; }
            try { await id.conCodigo(codigo); } catch (x) { falla(x); return; }
            await acaba(true);
          }
        } finally { boton.disabled = false; }
      };
      ($('input', form) || $('button[type=submit]', form))?.focus();
      // Turnstile, por adelantado y en su hueco, mientras se escribe.
      if (d.open) window.KL_CAPTCHA?.pre?.($('.kl-captcha-sitio', d));
    };
    d.oncancel = (e) => { e.preventDefault(); acaba(false); };
    pinta();
    d.showModal();
    window.KL_CAPTCHA?.pre?.($('.kl-captcha-sitio', d));
  });
}

/** Descargar los datos del negocio: todo en JSON, o las publicaciones con
 * sus cifras en CSV (para una hoja de cálculo). Sin datos de los clientes. */
async function descargaDatos(formato) {
  const datos = await rpc('business_export', { p_business: BIZ.id });
  const nombre = (BIZ.name || 'klendar').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'klendar';
  if (formato === 'json') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' }));
    a.download = `klendar-${nombre}-${bi('datos', 'data')}-${KZ.hoy(TZ)}.json`;
    a.click();
    return;
  }
  const tipos = { flash_offer: I18N.t('Oferta'), future_event: I18N.t('Evento') };
  downloadCsv(`klendar-${nombre}-${bi('publicaciones', 'publications')}`, datos.publications || [], [
    ['title', I18N.t('Publicación')],
    [(p) => tipos[p.kind] || p.kind, I18N.t('Tipo')],
    [(p) => I18N.t(LABELS[p.status] || p.status), I18N.t('Estado')],
    [(p) => fmtDate(p.created_at), I18N.t('Creada')],
    [(p) => (p.starts_at ? fmtDate(p.starts_at) : ''), I18N.t('Inicio')],
    [(p) => (p.ends_at ? fmtDate(p.ends_at) : ''), I18N.t('Fin')],
    [(p) => (p.price_cents == null ? '' : (p.price_cents / 100).toFixed(2)), I18N.t('Precio (€)')],
    ['views', I18N.t('Vistas')],
    ['codes', I18N.t('Códigos')],
    ['redeemed', I18N.t('Canjes')],
    [(p) => p.max_redemptions ?? '', I18N.t('Aforo')],
    [(p) => ((p.brought_cents || 0) / 100).toFixed(2), I18N.t('Ha traído al menos (€)')],
    [(p) => p.tickets ?? '', I18N.t('Con ticket')],
    [(p) => (p.before_closing ? bi('sí', 'yes') : ''), I18N.t('Antes de cerrar')],
  ]);
}

/** La tarjeta de «Descargar los datos del negocio» (en la ficha, aquí y al
 * eliminar). Dos botones del mismo ancho. */
const tarjetaDescarga = () => `<div class="card"><h2>Descargar los datos del negocio</h2>
  <p class="muted" style="margin:0 0 10px">Tu ficha, las publicaciones con sus cifras, las cifras por meses, las tarjetas de sellos, los mensajes que has enviado, las reseñas y los pagos desde que eres el propietario. Incluye los nombres de clientes que ya ves en el panel, pero no sus correos ni teléfonos. En JSON va todo; en CSV, las publicaciones para abrirlas en una hoja de cálculo.</p>
  <div class="dos-botones"><button class="btn" type="button" data-descarga="json">JSON</button>
    <button class="btn" type="button" data-descarga="csv">CSV</button></div></div>`;
function activaDescarga(v) {
  $$('[data-descarga]', v).forEach((b) => {
    b.onclick = async () => {
      if (b.disabled) return;
      b.disabled = true;
      try { await descargaDatos(b.dataset.descarga); } catch (e) { toast(friendly(e.message), true); }
      b.disabled = false;
    };
  });
}

/** Al cambiar algo, `my_businesses` trae el estado nuevo (cerrado, rol…). */
async function recargaNegocios() {
  try {
    BIZZES = await rpc('my_businesses');
    BIZ = BIZZES.find((b) => b.id === BIZ.id) || BIZ;
  } catch { /* se queda como estaba */ }
}

/** La baja decidida por Klendar (TANDA 2; Reglamento P2B, arts. 4.1 y 4.2):
 *  el motivo, el día que se borra y, debajo, la descarga de los datos. */
function tarjetaBajaKlendar(t) {
  const dia = t.delete_at ? diaLargoFecha(t.delete_at) : '';
  return `<div class="card" role="region" aria-labelledby="baja-klendar-t" style="border-color:var(--bad, #b3261e)">
    <h2 id="baja-klendar-t">${esc(I18N.t('Klendar va a dar de baja este negocio'))}</h2>
    ${t.cause === 'grave' ? `<p style="margin:0 0 8px">${esc(I18N.t('Lo hemos suspendido por un incumplimiento grave de las condiciones.'))}</p>` : ''}
    ${t.reason ? `<p style="margin:0 0 8px">${esc(I18N.t('Motivo:'))} <span translate="no">${esc(t.reason)}</span></p>` : ''}
    ${dia ? `<p style="margin:0 0 8px"><b>${esc((t.cause === 'grave'
      ? I18N.t('Ya no se ve en Klendar. Se eliminará el {fecha}.')
      // Con preaviso sigue a la vista hasta ese día (P06 · A-15, Iván 11-12).
      : I18N.t('Sigue viéndose y funcionando hasta el {fecha}, cuando se eliminará.')).replace('{fecha}', dia))}</b></p>` : ''}
    <p style="margin:0 0 8px">${esc(t.cause === 'grave' ? I18N.t('Desde el día del aviso no te cobramos el plan.')
      : I18N.t('Desde el día del aviso no te cobramos el plan y, si tenías días pagados, te devolvemos la parte que no uses.'))}</p>
    <p style="margin:0 0 8px">${esc(I18N.t('Hasta entonces puedes descargar sus datos aquí abajo.'))}</p>
    <p class="muted" style="margin:0">${esc(I18N.t('¿Crees que es un error? Escríbenos a info@klendar.app.'))}</p></div>`;
}

PAGES.baja = async (v, param) => {
  if (!esPropietario()) {
    v.innerHTML = `<div class="page-head"><h1>Dar de baja el negocio</h1></div>
      <div class="card"><p style="margin:0">Solo el propietario puede dar de baja el negocio.</p></div>`;
    return;
  }
  if (param === 'eliminar') return eliminarNegocio(v);
  const s = await rpc('business_account_status', { p_business: BIZ.id });
  const sub = s.subscription || {};
  const can = s.cancellation;
  const tr = s.transfer;
  const estadoSub = can
    ? (can.effective_on ? bi(`Cancelada: todo sigue hasta el ${diaLargoFecha(can.effective_on)}.`, `Cancelled: everything carries on until ${diaLargoFecha(can.effective_on)}.`) : I18N.t('Cancelada: no se empezará a cobrar.'))
    : !sub.period_end ? I18N.t('Ahora no pagas nada.')
    : sub.status === 'trial' ? bi(`Prueba gratis hasta el ${diaLargoFecha(sub.period_end)}.`, `Free trial until ${diaLargoFecha(sub.period_end)}.`)
    : bi(`Pagada hasta el ${diaLargoFecha(sub.period_end)}.`, `Paid until ${diaLargoFecha(sub.period_end)}.`);
  v.innerHTML = `
    <div class="page-head"><h1>Dar de baja el negocio</h1><span class="spacer"></span><a class="btn sm ghost" href="/panel/ficha">← Tu ficha</a></div>
    <p class="muted" style="margin:0 0 14px">Lo que puedes hacer si dejas de usar Klendar, de menos a más. Solo lo ve el propietario.</p>
    ${s.termination ? tarjetaBajaKlendar(s.termination) : ''}
    ${tarjetaDescarga()}
    ${s.closed_since ? `<div class="card"><h2>Cerrar hasta nuevo aviso</h2>
      <!-- Iván, 3-12 (C108): esta forma de cerrar se quita (escondía todo y seguía cobrando). Quien ya estaba así
           solo la ve para abrir de nuevo; para no abrir: «Hoy no abro», «Días cerrados» o «Pausar mi plan». -->
      <p style="margin:0 0 10px"><b>${esc(I18N.t('Cerrado hasta nuevo aviso'))}</b> · ${esc(bi(`Desde el ${diaLargoFecha(s.closed_since)}. No se ve nada de tu negocio.`, `Since ${diaLargoFecha(s.closed_since)}. Nothing from your business is showing.`))}</p>
        <button class="btn primary" type="button" data-accion="abrir">Abrir de nuevo</button></div>` : ''}
    ${s.termination ? '' /* Con una baja de Klendar ya no se cobra (P06 · A-24): nada que cancelar. */ : `<div class="card"><h2>Suscripción</h2>
      <p class="muted" style="margin:0 0 10px">${esc(I18N.t('El negocio sigue igual hasta el final de lo pagado; después no se renueva y deja de verse (no se borra nada) hasta que vuelvas a pagar. Te mandamos un correo de confirmación.'))}</p>
      <p style="margin:0 0 10px"><b>${esc(estadoSub)}</b></p>
      ${can ? '<button class="btn" type="button" data-accion="deshacer">Deshacer la cancelación</button>'
        : '<button class="btn" type="button" data-accion="cancelar">Cancelar la suscripción</button>'}</div>`}
    <div class="card"><h2>Traspasar el negocio</h2>
      <p class="muted" style="margin:0 0 10px">Pasa a ser de otra persona de tu equipo, que tiene que aceptarlo. Tú puedes quedarte como encargado o salir.</p>
      ${tr ? `<p style="margin:0 0 10px"><b>${esc(bi(`Esperando a que ${tr.to_name} lo acepte (caduca el ${diaLargoFecha(tr.expires_at)}).`, `Waiting for ${tr.to_name} to accept (expires on ${diaLargoFecha(tr.expires_at)}).`))}</b></p>
        <button class="btn" type="button" data-accion="no-traspaso">Cancelar el traspaso</button>`
        : '<button class="btn" type="button" data-accion="traspaso">Elegir a quién</button>'}</div>
    <div class="card"><h2>Eliminar el negocio</h2>
      <p class="muted" style="margin:0 0 10px">Para siempre: la ficha, las publicaciones, las tarjetas de sellos y el equipo. Avisamos a quien tenga algo pendiente.</p>
      <a class="btn bad" href="/panel/baja/eliminar">Eliminar el negocio</a></div>`;
  activaDescarga(v);
  const hecho = async (msg) => { toast(msg); await recargaNegocios(); route(); };
  const acciones = {
    async abrir() {
      await rpcOk('set_business_closed', { p_business: BIZ.id, p_closed: false });
      await hecho('Abierto de nuevo');
    },
    async cancelar() {
      const fin = sub.period_end;
      // Y que después deja de verse hasta que vuelva a pagar (P06 · A-101; negocios.html, 4 bis).
      const intro = esc(!fin ? I18N.t('Ahora no pagas nada, así que de momento no cambia nada: no empezaremos a cobrarte cuando acabe el periodo gratis y, desde ese día, tu negocio dejará de verse (no se borra nada) hasta que contrates el plan. Puedes deshacerlo cuando quieras.')
        : (sub.status === 'trial'
          ? I18N.t('La prueba gratis sigue hasta el {fecha}; después no pasará a ser de pago y tu negocio dejará de verse (no se borra nada) hasta que contrates el plan. Puedes deshacerlo antes.')
          : I18N.t('Todo sigue igual hasta el {fecha}; desde ese día no se renueva, no se te cobra nada más y tu negocio dejará de verse (no se borra nada) hasta que vuelvas a pagar. Puedes deshacerlo antes.')).replace('{fecha}', diaLargoFecha(fin)));
      const r = await modal({
        title: I18N.t('¿Cancelar la suscripción?'), intro,
        fields: [{ name: 'reason', type: 'textarea', rows: 3, maxlength: 500, label: I18N.t('¿Nos cuentas por qué? (opcional)') }],
        submit: I18N.t('Cancelar la suscripción'), cancel: I18N.t('Mantenerla'),
      });
      if (r === null) return;
      await rpcOk('cancel_my_subscription', { p_business: BIZ.id, p_reason: r.reason || null });
      await hecho('Suscripción cancelada. Te hemos mandado un correo.');
    },
    async deshacer() {
      await rpcOk('undo_subscription_cancellation', { p_business: BIZ.id });
      await hecho('Cancelación deshecha');
    },
    async traspaso() {
      const team = (await rpc('business_team', { p_id: BIZ.id })).filter((m) => m.user_id !== ME.id);
      // Sin nadie en el equipo, el aviso lleva a Equipo (C115).
      if (!team.length) {
        if (await confirmDlg(I18N.t('¿A quién se lo traspasas?'), I18N.t('Primero invita a esa persona a tu equipo, en Equipo.'), { submit: I18N.t('Ir a Equipo') })) go('/panel/equipo');
        return;
      }
      const nombre = (m) => m.display_name || m.email || '';
      const r = await modal({
        title: I18N.t('¿A quién se lo traspasas?'),
        intro: esc(I18N.t('Si lo acepta, el negocio pasa a ser suyo: lo gestiona todo, también la suscripción y los datos de facturación. Tendrá 14 días para aceptarlo; hasta entonces, todo sigue igual.')),
        fields: [
          { name: 'to', type: 'select', label: I18N.t('Persona del equipo'), options: team.map((m) => [m.user_id, `${nombre(m)} · ${I18N.t(LABELS[m.role] || m.role)}`]) },
          { name: 'stay', type: 'checkbox', label: I18N.t('Seguir en el equipo como encargado'), value: true },
        ],
        submit: I18N.t('Enviar el traspaso'),
      });
      if (r === null) return;
      // Ceder el negocio es como eliminarlo: la base pide identidad reciente.
      if (!await confirmaIdentidad()) return;
      await rpcOk('offer_business_transfer', { p_business: BIZ.id, p_to: r.to, p_stay: !!r.stay });
      const quien = nombre(team.find((m) => m.user_id === r.to) || {});
      await hecho(bi(`Traspaso enviado a ${quien}`, `Handover sent to ${quien}`));
    },
    async 'no-traspaso'() {
      await rpcOk('cancel_business_transfer', { p_business: BIZ.id });
      await hecho('Traspaso cancelado');
    },
  };
  $$('[data-accion]', v).forEach((b) => {
    b.onclick = async () => {
      if (b.disabled) return;
      b.disabled = true;
      try { await acciones[b.dataset.accion](); } catch (e) { toast(e.message, true); }
      b.disabled = false;
    };
  });
};

/** «Eliminar el negocio»: lo que se pierde, guardar los datos antes y el
 * botón, que pide «Confirma que eres tú». */
async function eliminarNegocio(v) {
  const s = await rpc('business_deletion_summary', { p_business: BIZ.id });
  const filas = [
    ['event', 'Reservas para eventos que aún no han pasado', s.reservations],
    ['qr_code_2', 'Códigos sin usar', s.codes],
    ['cake', 'Regalos de cumpleaños sin usar', s.birthday_gifts],
    ['redeem', 'Cupones y regalos sin usar', s.loyalty_gifts],
    ['loyalty', 'Clientes con sellos o un premio sin canjear', s.stamp_customers],
    ['confirmation_number', 'Clientes con bonos sin gastar (tienes que cumplirlos)', s.pass_customers || 0],
    // Sin la migración de P06 no llegan: 0.
    ['stars', 'Clientes con puntos o un premio sin canjear', s.points_customers || 0],
    ['shopping_bag', 'Encargos pendientes', s.preorders || 0],
    ['hourglass_empty', 'Personas en lista de espera', s.waitlist || 0],
    // P17 (A-191): sorteos y «Grupos y empresas». Sin la migración no llegan: 0.
    ['celebration', 'Personas en sorteos abiertos', s.giveaway_people || 0],
    ['card_giftcard', 'Premios de sorteos sin entregar (los tienes que dar igual)', s.giveaway_prizes || 0],
    ['groups', 'Peticiones de grupo abiertas y planes de grupo aceptados', (s.open_group_requests || 0) + (s.group_plans || 0)],
    ['person', 'Personas que lo tienen en favoritos', s.favorites],
    ['reviews', 'Reseñas', s.reviews],
    ['bolt', 'Publicaciones', s.publications],
    ['group', 'Personas del equipo', s.team],
  ];
  v.innerHTML = `
    <div class="page-head"><h1>Eliminar el negocio</h1><span class="spacer"></span><a class="btn sm ghost" href="/panel/baja">← Dar de baja el negocio</a></div>
    <div class="card"><p style="margin:0 0 10px"><b>${esc(bi(`Esto es lo que se pierde al eliminar ${BIZ.name}. No se puede deshacer.`, `This is what's lost when you delete ${BIZ.name}. It can't be undone.`))}</b></p>
      ${table({ cols: [
        { h: 'Qué', r: (f) => `${ms(f[0])} ${esc(I18N.t(f[1]))}` },
        { h: 'Cuántos', num: true, r: (f) => fmtNum(f[2]) },
      ], rows: filas })}
      <p class="muted" style="margin:12px 0 0">Al eliminarlo anulamos las reservas y los códigos sin usar y avisamos a cada persona; también a quien tiene sellos, un premio o un regalo, y a tu equipo. Solo guardamos los datos de facturación el tiempo que obliga la ley.</p>
      ${s.paid_until ? `<p style="margin:10px 0 0"><b>${esc(I18N.t('Tienes pagado hasta el {fecha}. Al eliminar el negocio no se devuelve lo pagado. Si tienes dudas, escríbenos antes.').replace('{fecha}', diaLargoFecha(s.paid_until)))}</b></p>` : ''}
      <!-- «Cerrar hasta nuevo aviso» ya no existe (C108): pausar el plan (P06 · A-102). -->
      <p class="muted" style="margin:10px 0 0">${esc(I18N.t('¿Solo quieres parar un tiempo? Pausa tu plan: no pagas y vuelves cuando quieras.'))}
        <a class="link" href="/panel/plan">${esc(I18N.t('Ir a «Tu plan»'))}</a></p></div>
    ${tarjetaDescarga().replace('<h2>Descargar los datos del negocio</h2>', '<h2>Antes, guarda tus datos</h2>')}
    <div class="card"><label class="f" style="grid-template-columns:auto 1fr;align-items:center;margin:0 0 12px">
        <input type="checkbox" id="entiendo"><span>Entiendo que no se puede deshacer</span></label>
      <button class="btn bad" type="button" id="eliminar" disabled>Eliminar el negocio</button></div>`;
  activaDescarga(v);
  const boton = $('#eliminar', v);
  $('#entiendo', v).onchange = (e) => { boton.disabled = !e.target.checked; };
  boton.onclick = async () => {
    if (!await confirmDlg(bi(`¿Eliminar ${BIZ.name}?`, `Delete ${BIZ.name}?`),
      esc(I18N.t('Se borra para siempre y avisamos a las personas afectadas. Después te pediremos que confirmes que eres tú.')),
      { submit: I18N.t('Eliminar el negocio'), danger: true })) return;
    if (!await confirmaIdentidad()) return;
    boton.disabled = true;
    try {
      await rpcOk('delete_my_business', { p_business: BIZ.id });
    } catch (e) {
      toast(e.message, true);
      boton.disabled = false;
      return;
    }
    const nombre = BIZ.name;
    lsDel('klendar.biz');
    BIZZES = await rpc('my_businesses').catch(() => []);
    BIZ = BIZZES[0] || null;
    toast(bi(`${nombre} se ha eliminado`, `${nombre} has been deleted`));
    if (!BIZ) { noBusiness(); return; }
    await preparaNegocio();
    renderBizPicker();
    go('/panel/hoy');
  };
}

/** «Salir del equipo» para quien no es propietario. Avisa al propietario la
 * base. */
async function salirDelEquipo() {
  if (!await confirmDlg(bi(`¿Salir del equipo de ${BIZ.name}?`, `Leave the ${BIZ.name} team?`),
    esc(I18N.t('Dejarás de ver su panel y de validar sus códigos. Avisaremos al propietario. Para volver, tendrán que invitarte otra vez.')),
    { submit: I18N.t('Salir del equipo'), danger: true })) return;
  await rpcOk('leave_business', { p_business: BIZ.id });
  const nombre = BIZ.name;
  lsDel('klendar.biz');
  BIZZES = await rpc('my_businesses').catch(() => []);
  BIZ = BIZZES[0] || null;
  toast(bi(`Has salido del equipo de ${nombre}`, `You've left the ${nombre} team`));
  if (!BIZ) { noBusiness(); return; }
  await preparaNegocio();
  renderBizPicker();
  if (aqui() === '/panel/hoy') route(); else go('/panel/hoy');
}

// «Cargando más…» (§4zzz-cargas): mientras un «Ver más» pide la parte
// siguiente (lo desactiva quien lo pulsa), la aguja pequeña en su sitio
// (`.mov-ocupado`, sin cambiar de ancho) y `aria-busy` para el lector. Vale
// para todas las listas por partes, sin tocar cada una.
new MutationObserver((cambios) => {
  for (const { target: b } of cambios) {
    if (!b.matches?.('[data-ver-mas]')) continue;
    b.classList.toggle('mov-ocupado', b.disabled);
    if (b.disabled) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
  }
}).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['disabled'] });

// Un fallo al arrancar (el enlace, la sesión…) no deja el panel en blanco ni
// con el esqueleto para siempre: el error, con «Reintentar».
boot().catch((e) => {
  console.error(e);
  $('#app').hidden = false;
  $('#view').innerHTML = `<section class="vacio"><h2>${esc(I18N.t('Algo ha fallado'))}</h2><p>${esc(friendly(e?.message))}</p><div class="vacio-botones"><button class="btn primary" type="button" data-recargar>${esc(I18N.t('Reintentar'))}</button></div></section>`;
  $('[data-recargar]', $('#view')).onclick = () => location.reload();
});
// Para el vigía del arranque (assets/cuenta/arranque.js): panel.js ha cargado entero.
window.KL_ARRANQUE?.listo();
