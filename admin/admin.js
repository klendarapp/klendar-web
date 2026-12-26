/* Panel de administración de Klendar.
   Todo pasa por RPC `admin_*` de Supabase, que comprueban is_admin() en la base
   de datos: las claves de aquí son públicas (anon/publishable). */
'use strict';

// El proyecto al que apuntamos viene de `config.js` (un solo sitio para
// cambiar dev por producción). Si faltara, no se inventa nada: se avisa.
const ENV = globalThis.KLENDAR_ENV || {};
const SUPABASE_URL = ENV.url;
const SUPABASE_KEY = ENV.key;
if (!SUPABASE_URL || !SUPABASE_KEY) {
  document.body.innerHTML = I18N.lang === 'en'
    ? '<p style="padding:24px">The configuration is missing (<code>/config.js</code>). Tell support.</p>'
    : '<p style="padding:24px">Falta la configuración (<code>/config.js</code>). Avisa a soporte.</p>';
  throw new Error('sin configuración');
}
const APP_URL = 'https://klendar.app';
// El admin vive en su propio origen, admin.klendar.app (§4zzz-admindom del
// RUNBOOK; functions/_lib/admin.js): su sesión no la ve ninguna página
// pública. `WEB` es la web pública vista desde aquí (klendar.app; en local,
// admin.localhost:<puerto> → localhost:<puerto>), para lo que se hace allí:
// la contraseña nueva va por «Tu cuenta». Sin tocar config.js.
const WEB = location.origin.replace(/^(https?:\/\/)admin\./i, '$1');
const LOCAL = /^((admin\.)?localhost|127\.0\.0\.1)$/i.test(location.hostname);
// Sesión PROPIA del admin, guardada aparte de la de «Tu cuenta» y el panel
// (`sb-<ref>-admin-auth-token`): entrar aquí no abre sesión en el resto de la
// web, y cerrarla (a mano, por inactividad o a las 12 h) no saca a nadie de su
// cuenta ni del panel de su negocio. PKCE, como el resto de la web; el admin
// no recibe vueltas de Google ni enlaces de correo, así que no lee nada de la
// dirección (`detectSessionInUrl: false`).
const REF = (SUPABASE_URL.match(/^https:\/\/([a-z0-9]+)\./) || [])[1] || 'klendar';
// Con tope (§4zzz-cargas; el mismo que `KL_FETCH_CON_TOPE` de acceso.js y el
// `TimeoutClient` de la app): sin respuesta en 25 s (más la subida a 64 KB/s)
// se corta («AbortError: timeout»; con ese nombre supabase-js no lo reintenta tres veces más), y la lista pasa a su error con «Reintentar» en vez
// de quedarse con el esqueleto para siempre.
const bytesDe = (b) => {
  if (!b) return 0;
  if (typeof b === 'string') return b.length;
  if (b instanceof Blob) return b.size;
  if (b instanceof ArrayBuffer || ArrayBuffer.isView(b)) return b.byteLength;
  if (b instanceof FormData) { let n = 0; b.forEach((v) => { n += bytesDe(v); }); return n; }
  return 0;
};
// `espera`: otro tope (las Edge Functions que importan, «Importar ahora» y
// «Buscar festivos», pueden tardar hasta su límite de 150 s; antes iban sin
// ninguno y la aguja se podía quedar para siempre).
// Una Edge Function cortada por ese tope (y no por la red): la tarea puede
// seguir en marcha en el servidor, así que no se dice «Revisa tu conexión»
// (revisión general, parte 5, P3, aprobada por Iván el 27-11).
const esTope = (e) => navigator.onLine !== false && (e?.name === 'AbortError' || e?.name === 'TimeoutError');
const textoTope = () => (I18N.lang === 'en'
  ? "It's taking longer than usual. Check back in a while to see if it has finished."
  : 'Está tardando más de lo normal. Mira en un rato si ha terminado.');
function fetchConTope(entrada, init = {}, espera = 25000) {
  const ctrl = new AbortController();
  const propia = init.signal;
  if (propia) {
    if (propia.aborted) ctrl.abort(propia.reason);
    else propia.addEventListener('abort', () => ctrl.abort(propia.reason), { once: true });
  }
  const t = setTimeout(() => ctrl.abort(new DOMException('timeout', 'AbortError')),
    espera + Math.round(bytesDe(init.body) * 1000 / (64 * 1024)));
  return fetch(entrada, { ...init, signal: ctrl.signal }).finally(() => clearTimeout(t));
}
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: 'pkce', detectSessionInUrl: false, storageKey: `sb-${REF}-admin-auth-token` },
  global: { fetch: fetchConTope },
});

// ── Utilidades ──────────────────────────────────────────────────────────────
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
// Iconos de Material Symbols, los mismos que la app y el panel de negocios.
const ms = (name) => `<span class="ms" aria-hidden="true">${name}</span>`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Enlaces que escribe un negocio (web, redes, fotos, enlace de la oferta):
// solo http(s). `esc` no para un `javascript:` en un href.
const urlSegura = (u) => (/^https?:\/\//i.test(String(u ?? '').trim()) ? String(u).trim() : '');
const enlaceExterno = (u, texto = u) => (urlSegura(u)
  ? `<a class="link" target="_blank" rel="noopener noreferrer" href="${esc(urlSegura(u))}">${esc(texto)}</a>`
  : esc(texto || '—'));
const LOC = () => (I18N.lang === 'en' ? 'en-GB' : 'es-ES');
// Las horas: las de Madrid, abra quien abra el panel (y con el ordenador en
// la hora que sea); las de un negocio o una publicación concretos, en la zona
// de ese negocio (Canarias va una por detrás; ver /assets/zona.js). `tz` es
// opcional en `fmtDate` y `fmtDay`.
const KZ = globalThis.KlendarZona;
const TZ = KZ.MADRID;
// Horas siempre con dos cifras («07:12»): `timeStyle: 'short'` en español da «7:12».
const fmtDate = (s, tz = TZ) => s ? new Date(s).toLocaleString(LOC(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: KZ.zona(tz) }) : '—';
const fmtDay = (s, tz = TZ) => s ? new Date(s).toLocaleDateString(LOC(), { dateStyle: 'medium', timeZone: KZ.zona(tz) }) : '—';
/** AAAA-MM-DD de hoy (o dentro de `dias`) en Madrid, para <input type="date">. */
const diaMadridISO = (dias = 0) => KZ.hoy(TZ, dias);
/** Un instante → «AAAA-MM-DDTHH:MM» del reloj de Madrid (datetime-local). */
const aInputMadrid = (d) => KZ.aInput(d, TZ);
/** Lo escrito en un datetime-local, leído como hora de Madrid → ISO. */
const deInputMadrid = (v) => KZ.deInput(v, TZ);
/** «Europe/Madrid» → cómo se lee en la ficha del admin. */
const zonaTxt = (tz) => `<code>${esc(tz)}</code>${tz === KZ.CANARIAS ? ` <span class="muted small">${esc(I18N.t('una hora menos que en la península'))}</span>` : ''}`;
// En el idioma del panel, como las fechas: «19,90 €» / «€19.90».
const fmtMoney = (c, cur = 'EUR') => (c == null ? '—' : (c / 100).toLocaleString(LOC(), { style: 'currency', currency: cur || 'EUR' }));
const fmtNum = (n) => (n ?? 0).toLocaleString(LOC());
const ago = (s) => {
  if (!s) return '—';
  const d = (Date.now() - new Date(s)) / 1000;
  const en = I18N.lang === 'en';
  if (d < 60) return en ? 'just now' : 'hace un momento';
  if (d < 3600) return en ? `${Math.floor(d / 60)} min ago` : `hace ${Math.floor(d / 60)} min`;
  if (d < 86400) return en ? `${Math.floor(d / 3600)} h ago` : `hace ${Math.floor(d / 3600)} h`;
  if (d < 86400 * 30) return en ? `${Math.floor(d / 86400)} d ago` : `hace ${Math.floor(d / 86400)} d`;
  return fmtDay(s);
};
const tag = (v, cls) => v ? `<span class="tag ${cls || 'st-' + esc(v)}">${esc(LABELS[v] || v)}</span>` : '';
// Una publicación rechazada en moderación está «retirada» (como en los filtros).
const modTag = (v) => (v === 'rejected' ? '<span class="tag st-rejected">retirada</span>' : tag(v));
const LABELS = {
  pending: 'pendiente', verified: 'verificado', rejected: 'rechazado', approved: 'aprobada', active: 'activa', expired: 'caducada',
  cancelled: 'cancelada', archived: 'archivada', sold_out: 'agotada', draft: 'borrador', open: 'abierta', reviewing: 'en revisión', resolved: 'resuelta', dismissed: 'desestimada',
  trial: 'prueba', past_due: 'impagada', validated: 'validado', failed: 'fallido', sent: 'enviado', skipped: 'omitido',
  flash_offer: 'oferta', future_event: 'evento', user: 'usuario', business: 'negocio', offer: 'publicación', review: 'reseña', post: 'novedad', review_media: 'foto o vídeo de reseña', group_request: 'petición de grupo', question: 'pregunta de una ficha', question_answer: 'respuesta a una pregunta',
  owner: 'propietario', manager: 'encargado', staff: 'empleado', free: 'Gratis', basic: 'Básico', pro: 'Pro',
  standard: 'Klendar', founder: 'Fundador', inactive: 'inactivo', banned: 'suspendido', other: 'otra cosa',
  new: 'sin leer', planned: 'la haremos', done: 'hecho', declined: 'descartada',
  suggestion: 'sugerencia', bug: 'fallo',
};
// Quién recibió una notificación enviada desde aquí, como en el formulario.
const AUDIENCIAS = { all: 'Todos los usuarios', users: 'Solo usuarios (no negocios)', business_owners: 'Propietarios y encargados de negocios', city: 'Negocios de una ciudad', ids: 'Equipo de un negocio' };
// «Oferta», la etiqueta (no el rayo; Iván, 24-11, §4zzz-icono-oferta): el rayo queda para «Publicaciones».
const KIND_ICON = { flash_offer: ms('local_offer'), future_event: ms('event') };
const FLAGS = { alcohol: 'alcohol', tobacco: 'tabaco/vapeo', gambling: 'apuestas', offensive: 'lenguaje ofensivo' };
const flagTags = (o) => (o.moderation_flags || []).map((f) => `<span class="tag warn" title="Detectado automáticamente en el texto">${esc(FLAGS[f] || f)}</span>`).join(' ');
// Lenguaje ofensivo: qué ha encontrado (`text_offensive`) y en qué texto.
const CAT_OFENSIVA = { insult: 'insultos', profanity: 'palabras malsonantes', sexual: 'contenido sexual', hate: 'odio o discriminación', threat: 'amenazas' };
const TIPO_TEXTO = { post: 'Novedad', review: 'Reseña', reply: 'Respuesta a una reseña', business_name: 'Nombre del negocio', business_description: 'Descripción del negocio', menu: 'Carta', closure_reason: 'Motivo de días cerrados', highlight: 'Qué pedir aquí', birthday_gift: 'Regalo de cumpleaños', stamp_card_name: 'Nombre de una tarjeta de sellos', stamp_card_reward: 'Premio de una tarjeta de sellos', review_media: 'Foto o vídeo de una reseña' };
const ICONO_TEXTO = { post: 'article', review: 'chat_bubble', reply: 'reply', business_name: 'storefront', business_description: 'storefront', menu: 'restaurant_menu', closure_reason: 'event_busy', highlight: 'star', birthday_gift: 'cake', stamp_card_name: 'loyalty', stamp_card_reward: 'loyalty', review_media: 'photo_library' };
// Qué se enseña al lado del texto para situarlo.
const CONTEXTO_TEXTO = { reply: 'Reseña', stamp_card_name: 'Tarjeta', stamp_card_reward: 'Tarjeta', closure_reason: 'Días' };
// Fotos y vídeos de una reseña (migración 20261104100000; docs/RESENAS_MEDIOS.md
// en la app): miniaturas en su orden que abren el original en otra pestaña.
// `in_review`: esperando la moderación automática de imágenes.
const mediosResena = (media) => (media && media.length ? `<div class="medios">${media.map((m, i) => {
  const vid = m.kind === 'video';
  const que = `${I18N.t(vid ? 'Vídeo' : 'Foto')} ${i + 1}/${media.length}${vid && m.duration_ms ? ` · ${Math.round(m.duration_ms / 1000)} s` : ''}${m.in_review ? ` · ${I18N.t('en revisión')}` : ''}`;
  const img = vid && !m.poster_url
    ? `<video src="${esc(m.url)}#t=0.5" muted playsinline preload="metadata" aria-hidden="true"></video>`
    : `<img src="${esc(vid ? m.poster_url : m.url)}" alt="" loading="lazy">`;
  return `<a class="medio${m.in_review ? ' en-revision' : ''}" href="${esc(urlSegura(m.url))}" target="_blank" rel="noopener" title="${esc(que)}" aria-label="${esc(que)}">${img}${vid ? `<span class="medio-play">${ms('play_arrow')}</span>` : ''}</a>`;
}).join('')}</div>` : '');
const debounce = (fn, ms = 350) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const qs = (o) => Object.entries(o).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

// Cada pintada lleva su número (como `RUTA_N` en el panel). Una lectura que
// llega cuando ya se ha cambiado de pantalla no pinta nada: se corta con
// `Obsoleta` (sin mensaje, no se enseña). Lo que escribe sí termina siempre.
let RUTA_N = 0;
class Obsoleta extends Error {
  constructor() { super(''); this.obsoleta = true; }
}
// Las RPC que escriben: aunque se cambie de pantalla mientras van, terminan y
// dicen si ha ido bien (las que solo leen se cortan con `Obsoleta`).
const ESCRIBE = /^admin_(set|record|send|delete|upsert|resolve|review(?!s$)|add|remove|push_retry|save|hide|collection_(add|remove|move)|run|update|dismiss|merge|handle_cancellation|mark_business_closed|release_suspension_pause|change_user_email|transfer_ownership|health_access|broadcast_cancel|group_menu_decide|take_down|takedown_decide|reopen_report|sanction_user|(annul|lift)_sanction|(terminate|unblock)_business|cancel_business_termination|change_business_owner|approve_ready|archive_guide|artist_link_decide|(ai_help|assistant|link_fill|photo_fill)_set|ai_report_seen|billing_run|confirm_holidays|content_decide|decide_no_show|launch_business_terms_notice|media_(approve_bulk|decide)|piloto_(list_add|list_remove|mode|set|undo)|police_note|void_giveaway_entry|offensive_(add|remove))|^set_business_amenities$|^admin_((un)?link_venue|rename_venue|(de)?activate_city|notify_city)/;
/** Una lista que se vuelve a pedir (buscador, «Siguiente», filtros): nunca dos
 *  a la vez. Si se pide otra mientras va una, se hace una sola más al acabar
 *  (con lo último escrito o pulsado): la respuesta vieja ya no puede pintarse
 *  la última, y escribir deprisa no lanza una petición por letra (revisión
 *  general, parte 4). */
const enOrden = (fn) => {
  let enCurso = null;
  let otra = false;
  return () => {
    if (enCurso) { otra = true; return enCurso; }
    enCurso = (async () => {
      try { do { otra = false; await fn(); } while (otra); } finally { enCurso = null; }
    })();
    return enCurso;
  };
};
async function rpc(fn, args = {}) {
  const n = RUTA_N;
  const { data, error } = await sb.rpc(fn, args);
  if (n !== RUTA_N && !ESCRIBE.test(fn)) throw new Obsoleta();
  if (error) {
    // Cortada por `fetchConTope` (25 s): supabase-js lo dice en `details`.
    const msg = /Request was aborted/.test(error.details || '') ? 'timed out' : (error.message || '');
    // Suspendida y «no es administradora» llegan con el mismo código (42501):
    // se distinguen por el mensaje.
    // (`account_suspended_target`, P12: la cuenta que se quiere hacer admin, no la tuya.)
    if (/account_suspended(?!_target)/.test(msg)) throw new Error(RPC_ERRORS.account_suspended);
    // La base pide el código (se ha vuelto obligatorio con el panel abierto):
    // se enseña la pantalla del código.
    if (msg.includes('mfa_required')) { setTimeout(boot, 0); throw new Error('Escribe el código de tu app de verificación para seguir.'); }
    // Han pasado 12 h desde que se entró (o se escribió el código): la base ya
    // no deja administrar con esta sesión. Se cierra y se pide entrar (la
    // pantalla de entrar dice por qué; aquí no se enseña nada más).
    if (msg.includes('admin_session_expired')) { setTimeout(() => cierraSesion('caducada'), 0); throw new Obsoleta(); }
    if (msg.includes('not_admin')) throw new Error('Esta cuenta no es administradora.');
    // Las de colecciones, artistas, emisiones y traducción miran `is_admin()`
    // y dicen `not_authorized` o `forbidden` (antes, «Prueba otra vez»).
    if (/^(not_authorized|forbidden)$/.test(msg)) throw new Error('No tienes permiso para esto.');
    // Eliminar una cuenta pide haber confirmado la contraseña hace poco.
    if (msg.includes('reauth_required')) { IDENTIDAD_OK = 0; throw new Error('Por seguridad, vuelve a confirmar que eres tú.'); }
    // Dueña de un negocio: primero se traspasa o se elimina el negocio (con
    // avisos a cada persona afectada), desde su ficha.
    if (msg.includes('owns_business')) {
      throw new Error(I18N.lang === 'en'
        ? `This person owns a business (${error.details || ''}). Hand it over (“Change owner…” on its page) or delete it from its page first.`
        : `Es propietaria de un negocio (${error.details || ''}). Traspásalo («Cambiar propietario…» en su ficha) o elimínalo desde su ficha antes.`);
    }
    if (msg.includes('image_not_allowed')) throw new Error('Esa foto no se puede usar. Súbela desde Klendar.');
    if (/auth_required|JWT/.test(msg)) throw new Error(window.KL_AUTH_TEXT('sesion', I18N.lang));
    // También el corte de `fetchConTope` (sin respuesta en 25 s).
    if (/Failed to fetch|NetworkError|Load failed|AbortError: timeout|timed out/i.test(msg)) throw new Error(window.KL_AUTH_TEXT('sinRed', I18N.lang));
    if (error.code === '42501') throw new Error('No tienes permiso para esto.');
    if (error.code === '23505') throw new Error('Ya existe uno con ese identificador.');
    if (RPC_ERRORS[msg]) throw new Error(RPC_ERRORS[msg]);
    // Un código sin traducir o un mensaje técnico de Postgres se apunta en la
    // consola y se dice en cristiano; un texto escrito para personas, tal cual.
    console.error(fn, error);
    // El código de la base viaja en `codigo`: cada módulo traduce los suyos
    // (crecer.js, sorteos.js, piloto.js, la fusión…), aunque aquí se diga
    // en cristiano. Antes se perdía y salía siempre «Prueba otra vez».
    const malo = (texto) => Object.assign(new Error(texto), { codigo: msg });
    if (/^[a-z0-9_]+$/.test(msg) || /violates|constraint|syntax|relation|column|function|permission denied|null value|invalid input|duplicate key/i.test(msg)) {
      throw malo('No se ha podido completar. Prueba otra vez.');
    }
    throw malo(msg || 'No se ha podido completar. Prueba otra vez.');
  }
  return data;
}
const RPC_ERRORS = {
  cannot_ban_admin: 'No se puede suspender a un administrador.', cannot_delete_self: 'No puedes eliminar tu propia cuenta desde aquí.',
  cannot_delete_admin: 'Quita primero los permisos de administrador.', reason_required: 'Hace falta indicar un motivo.',
  // P06 · A-32: con una baja en marcha no se activa ni se verifica; primero se deshace la baja.
  termination_live: 'Este negocio tiene una baja en marcha: deshazla primero.',
  already_terminating: 'Este negocio ya tiene una baja en marcha: deshazla primero.',
  reason_too_long: 'El motivo es demasiado largo (2.000 caracteres como mucho).',
  entity_application_pending: 'Se dio de alta como entidad: decídelo en «Entidades por verificar», con el documento.', already_resolved: 'Ya está decidida.',
  owner_needs_transfer: 'Al propietario no se le cambia el rol: nombra antes a otra persona propietaria.',
  owner_change_separate: 'El propietario se cambia con «Cambiar propietario…» (motivo, «Confirma que eres tú» y aviso a los dos). Recarga la página.',
  already_owner: 'Esa persona ya es la propietaria.',
  adult_required: 'Para ser propietario hace falta tener 18 años y la fecha de nacimiento en el perfil.',
  // P07 · A-98: con propietario activo, 7 días para que conteste antes de aprobar.
  owner_notice_pending: 'Al propietario actual se le avisó de la reclamación y tiene 7 días para contestar: aún no se puede aprobar.',
  // P07 · A-100: cambiar «sitio sensible» de una categoría se confirma con lo que cambia.
  sensitive_confirm: 'Cambiar «sitio sensible» en esta categoría cambia negocios: confírmalo.',
  member_suspended: 'Esa cuenta está suspendida y no puede entrar en un equipo.',
  owner_suspended: 'El propietario sigue suspendido: levanta antes la suspensión.',
  paused_by_klendar: 'Klendar pausó este negocio al suspender a su propietario: quita la pausa desde su ficha.',
  invalid_plan: 'Plan no válido.', invalid_status: 'Estado no válido.', no_subscription: 'El negocio no tiene suscripción vigente; asigna primero un plan.',
  user_not_found: 'No existe ningún usuario con ese email.', cannot_remove_self: 'No puedes quitarte a ti mismo.', last_admin: 'Tiene que quedar al menos un administrador.',
  category_in_use: 'La categoría está en uso (negocios, publicaciones o subcategorías).', slug_required: 'El identificador (slug) es obligatorio.', invalid_features: 'Alguna herramienta de la categoría no es válida.', invalid_category_group: 'Ese grupo de categorías no existe.',
  title_body_required: 'Título y texto son obligatorios.', unknown_key: 'Clave de configuración desconocida.', invalid_amount: 'Importe no válido.', invalid_period: 'El fin del periodo es anterior al inicio.',
  free_end_too_soon: 'El «Gratis de lanzamiento» se avisa con un mes: pon un fin dentro de 30 días como pronto (alargar uno ya avisado sí se puede).',
  block_from_too_soon: 'El bloqueo tiene que empezar con margen para los avisos de 7 días y 1 día: elige un día más tarde.',
  stripe_managed: 'Este negocio paga con tarjeta (Stripe): cancela antes su suscripción en Stripe o desde su panel.', invalid_config: 'Algún ajuste del cobro no es válido (días o ids de Stripe).', invalid_tiers: 'El precio no es válido.', one_price_per_location: 'Un solo precio por local: sin escalera (los descuentos, con un código en Stripe).', invalid_price_id: 'Ese id de precio de Stripe no es válido (price_…).',
  // P03 · A-28: antes de suspender (o «sin denuncias»), un aviso de menos de 12 meses, salvo lo grave.
  warning_required: 'Antes hace falta un aviso de menos de 12 meses. Sin aviso previo solo se puede con «Contenido ilegal», «Fraude o trampas» o «Acoso o amenazas».',
  bad_reason_code: 'Elige un motivo de la lista.', bad_days: 'De 7 a 30 días.', bad_kind: 'Ese tipo de sanción no existe.',
  already_suspended: 'Ya tiene una suspensión o un cierre en vigor.', already_no_reports: 'Ya tiene «Sin denuncias» en vigor.',
  // P12 · A-170 y lo nuevo de P12 (administradores, ajustes, denuncias y notificaciones).
  owner_only: 'Solo la persona propietaria del panel puede hacerlo.', already_admin: 'Esa persona ya es administradora.',
  account_suspended_target: 'Esa cuenta está suspendida: no puede ser administradora.', mfa_missing: 'Esa persona aún no tiene activada la verificación en dos pasos.',
  claimant_suspended: 'Quien reclama el negocio está suspendido: no se puede aprobar.', system_account: 'Es una cuenta del sistema: no se cambia desde aquí.',
  same_email: 'Es el mismo correo que ya tiene.', invalid_email: 'Ese correo no es válido.', email_in_use: 'Ese correo ya lo usa otra cuenta.',
  invalid_value: 'Algún valor no es válido.', invalid_url: 'Esa dirección no es válida.', invalid_route: 'La ruta al pulsar no es válida: empieza por / y sin espacios.',
  config_changed: 'Otra persona ha cambiado este ajuste mientras lo editabas: recarga la página y vuelve a hacerlo.',
  min_above_latest: 'La versión mínima no puede ser mayor que la última publicada.', latest_below_min: 'La última versión no puede ser menor que la mínima.',
  already_decided: 'Otra persona ya lo ha decidido: recarga la página.', still_published: 'Sigue publicado: no se puede cerrar como «Ya no está».',
  category_cycle: 'Una categoría no puede colgar de sí misma ni de una de sus subcategorías.', invalid_city_id: 'El id de la ciudad: letras minúsculas y guiones, sin números.',
  too_long: 'El texto es demasiado largo.', city_required: 'Escribe la ciudad.', already_done: 'Ya se ha enviado entera: no se puede parar.',
  invalid_kind: 'Tipo de notificación no válido.', invalid_audience: 'Destinatarios no válidos.',
  news_push_off: 'Las «Novedades» están apagadas hasta publicar su texto de privacidad (P-14) y encender news_push: de momento, solo avisos de servicio.',
  not_found: 'No encontrado.', invalid_type: 'Tipo de cuenta no válido.', invalid_birth_date: 'Esa fecha de nacimiento no es válida.', account_suspended: 'Tu cuenta está suspendida. Si crees que es un error, escríbenos a info@klendar.app.',
};

function toast(msg, bad = false) {
  if (!msg) return; // una respuesta de una pantalla que ya no está
  const t = document.createElement('div');
  // Los lectores de pantalla lo anuncian (el contenedor es `aria-live`; un
  // error, en cuanto sale).
  if (bad) t.setAttribute('role', 'alert');
  t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = I18N.t(msg);
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), bad ? 6000 : 3500);
}

// Modal genérico: campos → valores (o null si se cancela). Un formulario
// largo va por secciones: `{ grupo: 'Título', campos: [...] }` (con
// `plegado: true|false` se puede plegar; `cols: 2`, en dos columnas; `nota`,
// una línea de ayuda). Un campo con `ancho: true` ocupa la fila entera.
function modal({ title, intro, warn, fields = [], submit = 'Guardar', danger = false, confirmWord = null, captcha = false }) {
  return new Promise((resolve) => {
    const d = $('#modal');
    const field = (f) => {
      const id = 'f_' + f.name;
      const help = f.help ? `<small>${esc(f.help)}</small>` : '';
      const ancho = f.ancho ? ' ancho' : '';
      if (f.type === 'select') return `<label class="f${ancho}"><span>${esc(f.label)} ${help}</span><select name="${f.name}" id="${id}">${f.options.map((o) => `<option value="${esc(o[0])}" ${o[0] == f.value ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
      if (f.type === 'textarea') return `<label class="f ancho"><span>${esc(f.label)} ${help}</span><textarea name="${f.name}" id="${id}" ${f.required ? 'required' : ''}>${esc(f.value ?? '')}</textarea></label>`;
      if (f.type === 'checkbox') return `<label class="f check${ancho}"><input type="checkbox" name="${f.name}" id="${id}" ${f.value ? 'checked' : ''}><span>${esc(f.label)} ${help}</span></label>`;
      return `<label class="f${ancho}"><span>${esc(f.label)} ${help}</span><input name="${f.name}" id="${id}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}" ${f.required ? 'required' : ''} ${f.step ? `step="${f.step}"` : ''} ${f.min ? `min="${esc(f.min)}"` : ''} ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''}></label>`;
    };
    const grupo = (g) => {
      const dentro = `${g.nota ? `<p class="muted small grupo-nota">${esc(g.nota)}</p>` : ''}<div class="grupo-campos${g.cols === 2 ? ' c2' : ''}">${g.campos.map(field).join('')}</div>`;
      return g.plegado == null
        ? `<fieldset class="grupo"><legend>${esc(g.grupo)}</legend>${dentro}</fieldset>`
        : `<details class="grupo"${g.plegado ? '' : ' open'}><summary>${esc(g.grupo)}</summary>${dentro}</details>`;
    };
    const conGrupos = fields.some((f) => f.campos);
    const planos = fields.flatMap((f) => f.campos || [f]);
    d.classList.toggle('ancho', conGrupos);
    d.setAttribute('aria-labelledby', 'modalTit');
    d.innerHTML = `<form method="dialog">
      <h2 id="modalTit">${esc(title)}</h2>
      ${intro ? `<p class="muted" style="margin:0">${intro}</p>` : ''}
      ${warn ? `<div class="warn">${warn}</div>` : ''}
      ${fields.map((f) => (f.campos ? grupo(f) : field(f))).join('')}
      ${confirmWord ? `<label class="f"><span>${I18N.lang === 'en' ? `Type <b>${esc(confirmWord)}</b> to confirm` : `Escribe <b>${esc(confirmWord)}</b> para confirmar`}</span><input name="__confirm" autocomplete="off" required></label>` : ''}
      ${captcha ? '<div class="kl-captcha-sitio" style="position:absolute"></div>' : ''}
      <div class="foot"><button type="button" class="btn ghost" data-cancel>Cancelar</button><button type="submit" class="btn ${danger ? 'bad' : 'primary'}">${esc(submit)}</button></div>
    </form>`;
    const form = $('form', d);
    abrePlegadosAlFallar(form);
    const close = (v) => { d.close(); resolve(v); };
    $('[data-cancel]', d).onclick = () => close(null);
    d.oncancel = (e) => { e.preventDefault(); close(null); };
    form.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(form); const out = {};
      if (confirmWord && (fd.get('__confirm') || '').trim() !== confirmWord) { toast('La palabra de confirmación no coincide.', true); return; }
      for (const f of planos) out[f.name] = f.type === 'checkbox' ? form.elements[f.name].checked : (fd.get(f.name) ?? '').toString().trim();
      close(out);
    };
    d.showModal();
    // Turnstile (`captcha`): se resuelve mientras se escribe, en su hueco.
    if (captcha) window.KL_CAPTCHA?.pre?.($('.kl-captcha-sitio', d));
    const first = $('input:not([type=checkbox]),select,textarea', d); if (first) first.focus();
  });
}
/** Un campo que falta dentro de una sección plegada: se despliega para que el
 * navegador pueda llevar el foco a él y decir qué falta. */
function abrePlegadosAlFallar(form) {
  form.addEventListener('invalid', (e) => { const p = e.target.closest?.('details'); if (p) p.open = true; }, true);
}
// «Confirma que eres tú» (assets/identidad.js): antes de eliminar una cuenta,
// la contraseña actual. Se comprueba con una sesión aparte y la de este
// navegador (la que pasó el segundo factor) queda confirmada 10 minutos.
// Devuelve true si se confirma.
// Dentro de esos 10 minutos no se vuelve a pedir (aprobar cinco
// reclamaciones seguidas eran cinco contraseñas): se recuerda en esta pestaña
// con un minuto de margen; la base sigue mandando (`reauth_required`).
let IDENTIDAD_OK = 0;
async function confirmaIdentidad() {
  if (Date.now() - IDENTIDAD_OK < 9 * 60e3) return true;
  let id = null;
  try { id = await window.KL_IDENTIDAD?.(sb); } catch { id = null; }
  if (!id) { toast('No se ha podido completar. Prueba otra vez.', true); return false; }
  try {
    for (;;) {
      const r = await modal({ title: 'Confirma que eres tú', intro: esc('Por seguridad, escribe tu contraseña actual.'),
        fields: [{ name: 'clave', label: 'Contraseña actual', type: 'password', required: true }], submit: 'Seguir', captcha: true });
      if (!r) return false;
      try {
        await id.conClave(r.clave);
        IDENTIDAD_OK = Date.now();
        return true;
      } catch (e) {
        toast(e?.code === 'invalid_credentials' ? 'La contraseña no es correcta.' : errAuth(e), true);
      }
    }
  } finally {
    window.KL_CAPTCHA?.quita?.();
    await id.cerrar();
  }
}
const confirmDlg = (title, text, opts = {}) => modal({ title, intro: text, submit: opts.submit || 'Confirmar', danger: opts.danger, confirmWord: opts.confirmWord, warn: opts.warn }).then((v) => v !== null);

// CSV del listado actual.
function downloadCsv(name, rows, cols) {
  const head = cols.map((c) => I18N.t(c[1]));
  const lines = [head, ...rows.map((r) => cols.map((c) => { const v = typeof c[0] === 'function' ? c[0](r) : r[c[0]]; if (v == null) return ''; const t = String(typeof v === 'object' ? JSON.stringify(v) : v); return /^[=+\-@\t\r]/.test(t) ? `'${t}` : t; }))];
  const csv = lines.map((l) => l.map((v) => `"${v.replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `${name}-${diaMadridISO()}.csv`; a.click();
}

/** «Exportar todo»: todas las filas con los filtros de ahora, página a
 * página (`p_limit`, `p_offset`), no solo las que se ven (docs/RUNBOOK.md
 * §3g). `args`: lo último que se pidió a `fn`. */
async function exportaTodo(boton, name, fn, args, cols) {
  if (!args) return;
  ocupa(boton, true);
  try {
    const filas = [];
    const tam = 200;
    for (;;) {
      const r = await rpc(fn, { ...args, p_limit: tam, p_offset: filas.length });
      const parte = r?.rows || [];
      filas.push(...parte);
      if (!parte.length || parte.length < tam || filas.length >= (Number(r?.total) || Infinity) || filas.length >= 50000) break;
    }
    downloadCsv(name, filas, cols);
  } catch (e) { toast(e.message, true); } finally { ocupa(boton, false); }
}

// Gráfica de barras simple.
function bars(series, key, labelFn) {
  const max = Math.max(1, ...series.map((s) => s[key] || 0));
  return `<div class="chart">${series.map((s) => `<div title="${esc(labelFn ? labelFn(s) : s.day)}: ${s[key] || 0}" style="height:${Math.round((s[key] || 0) / max * 100)}%"></div>`).join('')}</div>`;
}

// Tabla + paginación.
function table({ cols, rows, onRow, empty = 'Nada por aquí.' }) {
  if (!rows.length) return `<div class="tbl-wrap"><div class="empty">${esc(empty)}</div></div>`;
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr>${cols.map((c) => `<th ${c.num ? 'class="num"' : ''}>${esc(c.h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr class="${onRow ? 'row' : ''}" data-i="${i}"${onRow ? ' tabindex="0"' : ''}>${cols.map((c) => `<td ${c.num ? 'class="num"' : ''}>${c.r(r, i)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function pager(state, total, onChange) {
  const pages = Math.max(1, Math.ceil(total / state.limit));
  const page = Math.floor(state.offset / state.limit) + 1;
  const html = `<div class="pager"><span><b>${fmtNum(total)}</b> ${total === 1 ? 'resultado ·' : 'resultados ·'} <span>página</span> <b>${page}</b> <span>de</span> <b>${pages}</b></span><span class="spacer"></span>
    <button class="btn sm" data-pg="prev" ${page <= 1 ? 'disabled' : ''}>← Anterior</button><button class="btn sm" data-pg="next" ${page >= pages ? 'disabled' : ''}>Siguiente →</button>
    <select data-pg="limit" aria-label="Resultados por página">${[25, 50, 100, 200].map((n) => `<option ${n === state.limit ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`;
  return { html, bind(root) {
    $$('[data-pg]', root).forEach((el) => {
      if (el.dataset.pg === 'limit') el.onchange = () => { state.limit = +el.value; state.offset = 0; onChange(); };
      else el.onclick = () => { state.offset = Math.max(0, state.offset + (el.dataset.pg === 'next' ? state.limit : -state.limit)); onChange(); };
    });
  } };
}
// ── Listas por partes con «Ver más» (RUNBOOK §3g; propuestas del admin, 14) ─
// Las que antes se cortaban sin avisar (100, 200…): llegan de POR_PARTE en
// POR_PARTE y «Ver más» al pie trae la siguiente. Se pide una de más para
// saber si quedan. Una base sin los parámetros nuevos (prod hasta subir la
// migración 20261288700000 de la app) contesta «no existe esa función»:
// entonces se pide como antes, todo de una vez, y sin «Ver más».
const POR_PARTE = 50;
const SIN_PARTES = new Set();
const faltaFirma = (e) => /PGRST202|Could not find the function|schema cache/i.test(`${e?.codigo || ''} ${e?.message || ''}`);
// P12 · A-106 y A-168: se manda lo que se veía al abrir (`p_expected`); si
// otra persona lo ha cambiado o decidido entretanto, la base dice
// `config_changed` o `already_decided` y no pisa lo suyo. Una base sin la
// migración (prod hasta subir la 20261299801910 de la app) no conoce el
// parámetro: entonces se manda como antes.
const SIN_ESPERADO = new Set();
async function rpcEsperado(fn, args, esperado) {
  if (esperado == null || SIN_ESPERADO.has(fn)) return rpc(fn, args);
  try { return await rpc(fn, { ...args, p_expected: esperado }); } catch (e) {
    if (e?.obsoleta || !faltaFirma(e)) throw e;
    SIN_ESPERADO.add(fn);
    return rpc(fn, args);
  }
}
/** `fn` con los parámetros de la parte (`extra`); si la base no los conoce, `antes` (lo de siempre). */
async function rpcParte(fn, extra, antes) {
  if (!SIN_PARTES.has(fn)) {
    try { return await rpc(fn, extra); } catch (e) { if (e?.obsoleta || !faltaFirma(e)) throw e; SIN_PARTES.add(fn); }
  }
  return rpc(fn, antes);
}
/** El cursor de la parte siguiente: el instante y el id de la última. */
const cursorDe = (ultima, campo = 'created_at') => (ultima ? { p_before: ultima[campo], p_before_id: ultima.id } : {});
/** Una lista por partes. `pide(tam, filas)` da la parte siguiente a `filas`
 *  (las que ya hay); `fn`, la función de la base (para saber si va sin partes).
 *  `primera()` empieza de cero, `mas()` añade la siguiente (una a la vez; si
 *  mientras tanto se ha vuelto a empezar, no añade nada) y `todas()` las pide
 *  todas, parte a parte (para el CSV). */
function porPartes(fn, pide, tam = POR_PARTE) {
  const p = { filas: [], hayMas: false, n: 0 };
  const parte = async (filas, cuantas) => {
    const r = (await pide(cuantas + 1, filas)) || [];
    const sin = SIN_PARTES.has(fn);
    return { filas: sin ? r : r.slice(0, cuantas), mas: !sin && r.length > cuantas };
  };
  let enCurso = null;
  p.primera = async () => {
    const n = ++p.n;
    const r = await parte([], tam);
    if (n === p.n) { p.filas = r.filas; p.hayMas = r.mas; }
    return p.filas;
  };
  p.mas = () => {
    if (enCurso) return enCurso;
    const n = p.n;
    enCurso = (async () => {
      try {
        const r = await parte(p.filas, tam);
        if (n !== p.n) return [];
        p.filas = p.filas.concat(r.filas); p.hayMas = r.mas;
        return r.filas;
      } finally { enCurso = null; }
    })();
    return enCurso;
  };
  p.todas = async (max = 20000) => {
    let filas = [];
    for (;;) {
      const r = await parte(filas, 200);
      filas = filas.concat(r.filas);
      if (!r.mas || filas.length >= max) return filas;
    }
  };
  return p;
}
/** «Ver más» al pie de una lista por partes (`data-ver-mas`). */
const botonVerMas = (id) => `<p class="ver-mas"><button type="button" class="btn sm" data-ver-mas="${esc(id)}">${esc(I18N.lang === 'en' ? 'See more' : 'Ver más')}</button></p>`;
/** El botón «Ver más» de `caja`: trae la parte siguiente, vuelve a pintar
 *  (`pinta()`) y deja el foco en lo primero nuevo (con el teclado no se pierde). */
function enlazaVerMas(caja, partes, pinta) {
  const b = caja.querySelector('[data-ver-mas]');
  if (!b) return;
  b.onclick = () => esperando(b, async () => {
    const antes = partes.filas.length;
    const nuevas = await partes.mas();
    if (!nuevas.length && partes.filas.length === antes) return;
    pinta();
    const fila = caja.querySelectorAll('[data-parte-fila]')[antes];
    const foco = fila && (fila.matches('[tabindex], a[href], button') ? fila : fila.querySelector('a[href], button:not([disabled]), [tabindex="0"]'));
    (foco || caja.querySelector('[data-ver-mas]'))?.focus?.({ preventScroll: false });
  });
}

// ── Tras decidir, al siguiente (propuestas del admin, 11) ──────────────────
// En la ficha de un negocio pendiente, de una publicación por moderar o de un
// contenido denunciado, después de decidir se pasa solo al siguiente que
// espera (como en «Pendiente de ti»); al acabar la lista, se vuelve a ella con
// «Todo revisado». Solo si lo decidido estaba pendiente: verificar un negocio
// ya rechazado o retirar una publicación aprobada se queda donde está.
const COLAS = {
  negocios: {
    lista: '/negocios',
    nombre: ['Negocios por verificar', 'Businesses to verify'],
    siguiente: async (actual) => {
      const r = await rpc('admin_pending_now', { p_limit: 3 });
      const x = (r?.rows || []).find((b) => b.id !== actual);
      return x ? { href: `/negocios/${x.id}`, quedan: Math.max(1, Number(r.total) || 1) } : null;
    },
  },
  publicaciones: {
    lista: '/publicaciones',
    nombre: ['Publicaciones por moderar', 'Publications to moderate'],
    siguiente: async (actual) => {
      const r = await rpc('admin_offers_page', { p_moderation: 'pending', p_status: 'all', p_kind: 'all', p_query: null, p_business: null, p_limit: 20, p_offset: 0 });
      // Las caducadas ya no se revisan (revisarlas no sirve de nada).
      const vivas = (r?.rows || []).filter((o) => o.id !== actual && !(o.ends_at && new Date(o.ends_at) <= new Date()));
      return vivas.length ? { href: `/publicaciones/${vivas[0].id}`, quedan: vivas.length + Math.max(0, (Number(r.total) || 0) - (r.rows || []).length) } : null;
    },
  },
  denuncias: {
    lista: '/denuncias',
    nombre: ['Denuncias abiertas', 'Open reports'],
    siguiente: async (actual) => {
      const r = await rpc('admin_report_groups', { p_status: 'open', p_type: 'all', p_min_open: 1, p_limit: 3, p_offset: 0, p_query: null });
      const g = (r?.rows || []).find((x) => `${x.target_type}/${x.target_id}` !== actual && x.open_count > 0);
      return g ? { href: `/denuncias/${g.target_type}/${g.target_id}`, quedan: Math.max(1, Number(r.total) || 1) } : null;
    },
  },
};
let SIGUIENTE = null; // { cola, href, quedan }: lo que se ha abierto solo
let TODO_REVISADO = null; // la cola que se acaba de vaciar
/** Después de decidir sobre `actual` (pendiente) en la cola `cola`. */
async function alSiguiente(cola, actual) {
  let sig;
  try { sig = await COLAS[cola].siguiente(actual); } catch (e) { if (e?.obsoleta) return; sig = undefined; }
  // Si no se ha podido mirar, se queda donde estaba (ya decidido).
  if (sig === undefined) { route(); return; }
  if (sig) { SIGUIENTE = { cola, href: sig.href, quedan: sig.quedan }; go(sig.href); return; }
  SIGUIENTE = null; TODO_REVISADO = cola;
  if (location.pathname === COLAS[cola].lista) route(); else go(COLAS[cola].lista);
}
/** Arriba en la ficha que se ha abierto sola: cuántas quedan y volver a la lista. */
function avisoSiguiente(cola) {
  const s = SIGUIENTE;
  if (!s || s.cola !== cola || s.href !== location.pathname) { if (s && s.href !== location.pathname) SIGUIENTE = null; return ''; }
  const en = I18N.lang === 'en';
  const [es, ing] = COLAS[cola].nombre;
  return `<p class="siguiente-aviso" role="status">${ms('arrow_forward')} <span>${esc(en ? `Next one · ${s.quedan} left in “${ing}”` : `El siguiente · ${s.quedan === 1 ? 'queda 1' : `quedan ${s.quedan}`} en «${es}»`)}</span> <a class="link" href="${COLAS[cola].lista}">${en ? 'Back to the list' : 'Volver a la lista'}</a></p>`;
}
/** Arriba en la lista, al vaciarla: «Todo revisado» (una vez). */
function avisoTodoRevisado(cola) {
  if (TODO_REVISADO !== cola) return '';
  TODO_REVISADO = null;
  const en = I18N.lang === 'en';
  const [es, ing] = COLAS[cola].nombre;
  return `<div class="card todo-revisado" role="status" tabindex="-1" id="todoRevisado">${ms('task_alt')}<div><b>${en ? 'All reviewed' : 'Todo revisado'}</b><span>${esc(en ? `Nothing left in “${ing}”.` : `No queda nada en «${es}».`)}</span></div></div>`;
}
/** Tras pintar: el foco, en el aviso (con el teclado y los lectores de pantalla se sabe dónde se está). */
function enfocaAviso(v) {
  const t = v.querySelector('#todoRevisado') || (v.querySelector('.siguiente-aviso') && v.querySelector('h1'));
  if (!t) return;
  if (!t.hasAttribute('tabindex')) t.setAttribute('tabindex', '-1');
  requestAnimationFrame(() => t.focus({ preventScroll: true }));
}

const helpBox = (title, body) => `<details class="help"><summary>${esc(title)}</summary>${body}</details>`;
const img = (url, ph = ms('storefront')) => url ? `<img class="thumb" src="${esc(url)}" alt="" loading="lazy">` : `<span class="ph">${ph}</span>`;
/** «Ver en la app ↗» como enlace (en la cabecera de una ficha, junto a los botones). */
const appEnlace = (path) => `<a class="link ver-app" href="${APP_URL}${path}" target="_blank" rel="noopener">${I18N.lang === 'en' ? 'View in the app' : 'Ver en la app'} ↗</a>`;

// ── Menús «Más acciones» ────────────────────────────────────────────────────
// Lo que se usa poco va en un menú (botón con `aria-haspopup="menu"`): se abre
// con clic, Intro, Espacio o ↓; dentro, ↑ ↓ Inicio Fin; Escape lo cierra y
// devuelve el foco al botón; un clic fuera o Tab también lo cierran. Los
// elementos llevan los mismos `data-*` que los botones de antes, así que cada
// pantalla los engancha igual.
let MENU_N = 0;
/** `items`: HTML de `itemMenu`/`enlaceMenu`; los vacíos se saltan y un guion es una raya. */
function menuAcciones(items, { label = 'Más acciones', icono = false, sm = false } = {}) {
  const lista = [];
  for (const x of items) {
    if (!x) continue;
    if (x === '-' && (!lista.length || lista[lista.length - 1] === '-')) continue;
    lista.push(x);
  }
  while (lista[lista.length - 1] === '-') lista.pop();
  if (!lista.length) return '';
  const id = `menu-${++MENU_N}`;
  const boton = icono
    ? `<button class="btn ${sm ? 'sm ' : ''}ghost menu-kebab" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="${id}" aria-label="${esc(label)}" title="${esc(label)}">${ms('more_vert')}</button>`
    : `<button class="btn${sm ? ' sm' : ''}" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="${id}">${esc(label)} ${ms('expand_more')}</button>`;
  return `<div class="menu" data-menu>${boton}<div class="menu-lista" role="menu" id="${id}" hidden>${lista.map((x) => (x === '-' ? '<div class="menu-sep" role="separator"></div>' : x)).join('')}</div></div>`;
}
const itemMenu = (attrs, texto, { peligro = false } = {}) => `<button type="button" role="menuitem" tabindex="-1" class="menu-item${peligro ? ' peligro' : ''}" ${attrs}>${texto}</button>`;
const enlaceMenu = (href, texto, externo = false) => `<a role="menuitem" tabindex="-1" class="menu-item" href="${esc(href)}"${externo ? ' target="_blank" rel="noopener"' : ''}>${texto}</a>`;
const itemsDe = (menu) => $$('[role=menuitem]:not([disabled])', menu);
function cierraMenus({ excepto = null, foco = false } = {}) {
  $$('[data-menu] > [aria-expanded="true"]').forEach((b) => {
    if (b.parentElement === excepto) return;
    b.setAttribute('aria-expanded', 'false');
    b.nextElementSibling.hidden = true;
    if (foco) b.focus();
  });
}
function abreMenu(menu, foco = 'primero') {
  cierraMenus({ excepto: menu });
  const b = menu.firstElementChild;
  const lista = b.nextElementSibling;
  b.setAttribute('aria-expanded', 'true');
  lista.hidden = false;
  // Que quepa: hacia la izquierda si se sale por la derecha, hacia arriba si
  // no cabe abajo y arriba sí.
  lista.classList.remove('derecha', 'arriba');
  let r = lista.getBoundingClientRect();
  if (r.right > innerWidth - 8) lista.classList.add('derecha');
  r = lista.getBoundingClientRect();
  if (r.left < 8) lista.classList.remove('derecha');
  if (r.bottom > innerHeight - 8 && b.getBoundingClientRect().top - r.height > 8) lista.classList.add('arriba');
  const items = itemsDe(lista);
  (foco === 'ultimo' ? items[items.length - 1] : items[0])?.focus();
}
document.addEventListener('click', (e) => {
  const t = e.target instanceof Element ? e.target : null;
  const boton = t?.closest('[data-menu] > [aria-haspopup="menu"]');
  if (boton) {
    const menu = boton.parentElement;
    if (boton.getAttribute('aria-expanded') === 'true') cierraMenus();
    else abreMenu(menu);
    return;
  }
  // Un elemento del menú: se cierra antes de hacer lo suyo y el foco vuelve
  // al botón (el diálogo que abra lo devolverá ahí al cerrarse).
  if (t?.closest('[data-menu] [role=menuitem]')) { cierraMenus({ foco: true }); return; }
  if (!t?.closest('[data-menu]')) cierraMenus();
}, true);
document.addEventListener('keydown', (e) => {
  const t = e.target instanceof Element ? e.target : null;
  const boton = t?.closest('[data-menu] > [aria-haspopup="menu"]');
  if (boton && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault();
    abreMenu(boton.parentElement, e.key === 'ArrowUp' ? 'ultimo' : 'primero');
    return;
  }
  const lista = t?.closest('[data-menu] [role=menu]');
  if (!lista) {
    if (e.key === 'Escape' && $('[data-menu] > [aria-expanded="true"]')) { e.preventDefault(); cierraMenus({ foco: true }); }
    return;
  }
  const items = itemsDe(lista);
  const i = items.indexOf(t);
  const ir = (n) => { e.preventDefault(); items[(n + items.length) % items.length]?.focus(); };
  // Flechas: el de al lado (dando la vuelta); Inicio y Fin: el primero y el último.
  const DESTINO = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 };
  if (e.key in DESTINO) ir(DESTINO[e.key]);
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cierraMenus({ foco: true }); }
  else if (e.key === 'Tab') cierraMenus();
});

/** La tarjeta del final de una ficha con lo que no tiene vuelta atrás (o casi). */
const zonaDelicada = (botones, nota = '') => `<div class="card zona-delicada" role="region" aria-labelledby="zonaDelicadaTit">
  <h2 id="zonaDelicadaTit">${ms('warning')} ${I18N.lang === 'en' ? 'Sensitive actions' : 'Zona delicada'}</h2>
  <div class="actions">${botones}</div>${nota ? `<p class="muted small" style="margin:10px 0 0">${nota}</p>` : ''}</div>`;

// ── Filtros en la dirección ─────────────────────────────────────────────────
// Los desplegables y la pestaña de cada lista van en la dirección
// (`/negocios?status=pending`): un enlace, «Atrás» o recargar dejan la lista
// como estaba. Se reescribe sin recargar ni pintar otra vez (`replaceState`
// no dispara `popstate`). Lo escrito en un buscador no se pone: puede ser un correo.
/** Escribe `valores` (los vacíos o null no) en la dirección de `pagina`, si sigue en ella. */
function ponUrl(pagina, valores) {
  if (currentRoute().join('/') !== pagina) return;
  const q = qs(valores);
  const nuevo = `${rutaDe(pagina)}${q ? `?${q}` : ''}`;
  if (location.pathname + location.search !== nuevo) history.replaceState(null, '', nuevo);
}
/** Lee de la dirección los `claves` de `s` y devuelve cómo escribirlos (sin los
 * que valen lo de por defecto). */
function filtrosEnUrl(pagina, s, claves, def = {}) {
  const p = params();
  for (const k of claves) if (p[k] != null && p[k] !== '') s[k] = p[k];
  const escribe = () => ponUrl(pagina, Object.fromEntries(claves.map((k) => [k, s[k] === def[k] ? null : s[k]])));
  escribe();
  return escribe;
}

// ── Buscar en lo cargado ────────────────────────────────────────────────────
// Denuncias, reclamaciones y mensajes no tienen búsqueda en la base: con algo
// escrito se piden los 200 más recientes y se filtran aquí (sin tildes ni
// mayúsculas). Se dice en qué se ha buscado.
const BUSCA_MAX = 200;
const normaliza = (t) => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const coincide = (q, ...campos) => { const n = normaliza(q); return campos.some((c) => normaliza(c).includes(n)); };
const notaBusqueda = (n, de) => `<p class="muted small" style="margin:0 0 10px">${I18N.lang === 'en'
  ? `Searching the ${fmtNum(de)} most recent: ${fmtNum(n)} ${n === 1 ? 'match' : 'matches'}.`
  : `Buscando entre los ${fmtNum(de)} más recientes: ${n === 1 ? '1 coincide' : `${fmtNum(n)} coinciden`}.`}</p>`;

// ── Sesión ──────────────────────────────────────────────────────────────────
const insecure = location.protocol === 'http:' && !LOCAL;
// El logo de «Entrar» lleva a la web pública (en admin.klendar.app, `/` es el admin).
for (const a of document.querySelectorAll('#login a.brand[href="/"]')) a.href = WEB;
if (insecure) {
  document.body.innerHTML = I18N.lang === 'en'
    ? '<div class="login"><h2>Insecure connection</h2><p class="muted">This panel only works over HTTPS: <a href="https://admin.klendar.app">https://admin.klendar.app</a>.</p></div>'
    : '<div class="login"><h2>Conexión no segura</h2><p class="muted">Este panel solo funciona por HTTPS: <a href="https://admin.klendar.app">https://admin.klendar.app</a>.</p></div>';
  throw new Error('insecure');
}
let ME = null;
// Tras entrar con correo y contraseña (y el código, si toca), siempre al
// Resumen, traiga la dirección la sección que traiga (Iván, 18-11). Con la
// sesión ya abierta (recargar, un enlace), la sección de la dirección. En
// sessionStorage: aguanta recargar con la pantalla del código delante.
const LOGIN_NUEVO = 'kl_admin_login_nuevo';
async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return showLogin();
  ME = session.user;
  $('#who').textContent = ME.email;
  // Antes del panel, la verificación en dos pasos (más abajo).
  if (!await puertaMfa()) return;
  alPanel();
}
function showLogin() {
  paraVigilancia();
  $('#login').hidden = false; $('#app').hidden = true; $('#mfa').hidden = true; ME = null;
  // Un login a medias (2FA sin terminar y «Cerrar sesión»): la próxima vez, otro.
  try { sessionStorage.removeItem(LOGIN_NUEVO); } catch { /* sin almacenamiento */ }
  // Turnstile, por adelantado y en su hueco, encima de «Entrar»: listo al pulsar.
  window.KL_CAPTCHA?.pre?.($('#login .kl-captcha-sitio'));
  // Si se acaba de cerrar por inactividad o caducidad (aquí o en otra pestaña
  // del admin), se dice por qué.
  const motivo = motivoCierre();
  if (motivo) $('#loginErr').textContent = I18N.t(CIERRES[motivo]);
}
// Entrar: los mismos mensajes que la app, «Tu cuenta» y el panel
// (assets/auth-errors.js).
const errAuth = (error) => window.KL_AUTH_ERROR(error, I18N.lang);
/** Un botón ocupado (`true`) o libre: desactivado, la aguja de Klendar en su
 * sitio (`.mov-ocupado`, site.css) y `aria-busy`. */
function ocupa(boton, si) {
  if (!boton) return;
  boton.disabled = si;
  boton.classList.toggle('mov-ocupado', si);
  if (si) boton.setAttribute('aria-busy', 'true'); else boton.removeAttribute('aria-busy');
}
async function esperando(boton, trabajo) {
  if (boton.disabled) return;
  // La aguja en su sitio, sin cambiar de ancho, y el lector oye «ocupado»
  // (§4zzz-cargas, P1 aprobada por Iván el 26-11; como `ocupado()` de «Tu
  // cuenta» y `enBoton()` del panel).
  ocupa(boton, true);
  try { await trabajo(); } finally { ocupa(boton, false); }
}
// «Cargando más…» (§4zzz-cargas): mientras un «Ver más» pide la parte
// siguiente (desactivado), la aguja pequeña en su sitio (`.mov-ocupado`).
new MutationObserver((cambios) => {
  for (const { target: b } of cambios) {
    if (b.matches?.('[data-ver-mas]')) b.classList.toggle('mov-ocupado', b.disabled);
  }
}).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['disabled'] });
$('#doLogin').onclick = () => {
  $('#loginErr').textContent = '';
  if (!KL_VALIDA.correoYClave(I18N.lang, $('#email'), $('#password'))) return;
  esperando($('#doLogin'), async () => {
    let captchaToken;
    try { captchaToken = await window.KL_CAPTCHA?.(); } catch (e) { $('#loginErr').textContent = errAuth(e); return; }
    const { error } = await sb.auth.signInWithPassword({ email: $('#email').value.trim(), password: $('#password').value, options: { captchaToken } });
    if (error) { $('#loginErr').textContent = errAuth(error); return; }
    marcaActividad(true);
    try { localStorage.removeItem(CIERRE); } catch { /* sin almacenamiento */ }
    // Entrada nueva: al panel por el Resumen (alPanel), con o sin 2FA en medio.
    try { sessionStorage.setItem(LOGIN_NUEVO, '1'); } catch { /* sin almacenamiento */ }
    boot();
  });
};
$('#doReset').onclick = () => {
  $('#loginErr').textContent = '';
  KL_CAMPO($('#password'), null);
  if (!KL_VALIDA.correoYClave(I18N.lang, $('#email'))) return;
  esperando($('#doReset'), async () => {
    let captchaToken;
    try { captchaToken = await window.KL_CAPTCHA?.(); } catch (e) { $('#loginErr').textContent = errAuth(e); return; }
    const { error } = await sb.auth.resetPasswordForEmail($('#email').value.trim(),
      { redirectTo: `${WEB}/cuenta/nueva-clave?destino=%2Fadmin`, captchaToken });
    if (error) { $('#loginErr').textContent = errAuth(error); return; }
    toast(I18N.lang === 'en'
      ? `If ${$('#email').value.trim()} has an account, it'll get an email in a few seconds. Check spam too.`
      : `Si ${$('#email').value.trim()} tiene cuenta, recibirá un correo en unos segundos. Mira también en spam.`);
  });
};
$('#password').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#doLogin').click(); });
$('#logout').onclick = (e) => { e.preventDefault(); cierraSesion(null); };
sb.auth.onAuthStateChange((ev, s) => {
  // Los verificadores PKCE que deja pedir el enlace de la contraseña: con
  // sesión o al salir, sobran (assets/acceso.js hace lo mismo en «Tu cuenta»).
  if (s || ev === 'SIGNED_OUT') {
    setTimeout(() => {
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k?.startsWith(`sb-${REF}-admin-auth-token-`) && k.endsWith('code-verifier')) localStorage.removeItem(k);
        }
      } catch { /* sin almacenamiento */ }
    }, 0);
  }
  if (ev === 'SIGNED_OUT') showLogin();
  if (ev === 'PASSWORD_RECOVERY') location.href = `${WEB}/cuenta/nueva-clave?destino=%2Fadmin`;
});
// El menú lateral en el móvil: un cajón (assets/cajon.js) que se cierra con
// su X, tocando fuera, con Escape, al elegir una opción o deslizándolo a la
// izquierda, y devuelve el foco al botón «Menú» (Iván, 11-11: en el iPhone
// no había forma de cerrarlo).
const MENU = window.KL_CAJON({
  cajon: $('#side'), velo: $('#sideVelo'), cerrar: $('#menuCerrar'),
  botones: () => [$('#menuBtn')], detras: () => [$('#side').nextElementSibling.nextElementSibling],
});
function abreMenuLateral(abrir) {
  if (abrir) MENU.abre();
  else MENU.cierra(true);
}
$('#menuBtn').onclick = () => MENU.alterna();

// ── Verificación en dos pasos (TOTP) ────────────────────────────────────────
// Supabase Auth, un factor TOTP por persona (Google Authenticator, 1Password,
// Authy…). Con contraseña la sesión es «aal1»; con el código, «aal2». La base
// solo deja administrar con aal2 si `app_config.admin_require_mfa` es true
// (`admin_mfa_status` lo dice). Aunque no lo sea, a quien no lo tiene se le
// ofrece (recomendado) y a quien lo tiene se le pide el código. El aal2 dura
// lo que la sesión del admin: como mucho 12 h, y se cierra tras 30 min sin
// actividad (más abajo, «Caducidad de la sesión»).
const MFA_LUEGO = 'kl_admin_mfa_luego'; // «Ahora no», hasta cerrar la pestaña
let MFA = null;

async function mfaEstado() {
  const [{ data: st, error }, { data: f, error: e2 }, { data: aal }] = await Promise.all([
    sb.rpc('admin_mfa_status'), sb.auth.mfa.listFactors(), sb.auth.mfa.getAuthenticatorAssuranceLevel()]);
  if (error || e2 || !st) return null;
  return {
    ...st,
    factor: (f?.totp || []).find((x) => x.status === 'verified') || null,
    aMedias: (f?.all || []).filter((x) => x.factor_type === 'totp' && x.status !== 'verified'),
    nivel: aal?.currentLevel || st.aal || 'aal1',
  };
}

/** true: al panel; false: se está enseñando una pantalla de la verificación. */
async function puertaMfa() {
  try { MFA = await mfaEstado(); } catch { MFA = null; }
  // Sin red o sin ser administradora: el panel lo explica como siempre.
  if (!MFA || !MFA.admin) return true;
  if (MFA.factor && MFA.nivel !== 'aal2') { pantallaCodigo(MFA.factor); return false; }
  if (!MFA.factor) {
    let luego = false;
    try { luego = sessionStorage.getItem(MFA_LUEGO) === '1'; } catch { /* sin almacenamiento */ }
    if (MFA.required || !luego) { pantallaAlta({ obligatorio: MFA.required }); return false; }
  }
  return true;
}

function mfaError(e) {
  const c = e?.code || '';
  const m = e?.message || '';
  let t;
  if (c === 'mfa_verification_failed' || /invalid totp|invalid code/i.test(m)) t = 'Código incorrecto. Escribe el que enseña ahora la app.';
  else if (c === 'mfa_challenge_expired') t = 'El código ha caducado. Escribe el nuevo.';
  else if (/rate.?limit|too many/i.test(c + m) || c === 'mfa_verification_rejected') t = 'Demasiados intentos. Espera un minuto y vuelve a probar.';
  else if (/not_enabled/.test(c)) t = 'La verificación en dos pasos no está activada en Supabase. Avisa a soporte.';
  else if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return window.KL_AUTH_TEXT('sinRed', I18N.lang);
  else { console.error(e); t = 'No se ha podido completar. Prueba otra vez.'; }
  return I18N.t(t);
}

function pantallaMfa(html) {
  // Fuera del acceso: su Turnstile no pinta nada aquí (Iván, 18-11: se
  // quedaba abajo de la página en la del código de 6 cifras).
  window.KL_CAPTCHA?.quita?.();
  const box = $('#mfa');
  box.innerHTML = `<a class="brand" href="${WEB}"><svg class="simbolo" viewBox="0 0 64 64" width="30" height="30" aria-hidden="true"><path class="simbolo-anillo" pathLength="1" d="M32 6.8A25.2 25.2 0 1 1 8.03 24.21" fill="none" stroke="#FF4D6D" stroke-width="8.4" stroke-linecap="round"/><g class="simbolo-aguja"><path d="M32 32V19.4" stroke="currentColor" stroke-width="5.6" stroke-linecap="round"/></g><circle cx="32" cy="32" r="5.6" fill="currentColor"/></svg> Klendar <small class="muted">· admin</small></a>
    ${html}
    <button class="btn sm ghost" id="mfaSalir" type="button">Cerrar sesión</button>
    <span class="lang" id="langMfa" aria-label="Idioma / Language"></span>`;
  $('#login').hidden = true; $('#app').hidden = true; box.hidden = false;
  I18N.pickers(['#langMfa']);
  $('#mfaSalir').onclick = async () => { await sb.auth.signOut({ scope: 'local' }); showLogin(); };
  I18N.translate(box);
  return box;
}

/** El campo del código: solo cifras y, al llegar a 6, adelante. */
function campoCodigo(enviar) {
  const i = $('#mfaCode');
  i.oninput = () => { i.value = i.value.replace(/\D/g, '').slice(0, 6); if (i.value.length === 6) enviar(); };
  i.onkeydown = (e) => { if (e.key === 'Enter') enviar(); };
  i.focus();
}
const INPUT_CODIGO = '<label class="f"><span>Código de 6 cifras</span><input id="mfaCode" class="mfa-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456"></label><div id="mfaErr" class="err" role="alert"></div>';

function alPanel() {
  window.KL_CAPTCHA?.quita?.();
  $('#mfa').hidden = true; $('#login').hidden = true; $('#app').hidden = false;
  let nuevo = false;
  try { nuevo = sessionStorage.getItem(LOGIN_NUEVO) === '1'; sessionStorage.removeItem(LOGIN_NUEVO); } catch { /* sin almacenamiento */ }
  if (nuevo && currentRoute()[0] !== 'resumen') history.replaceState(null, '', '/');
  route();
  // Al recargar en otra pantalla (/negocios…), los numeritos del menú
  // también (antes solo los pedía el Resumen y el menú salía sin ellos).
  if (currentRoute()[0] !== 'resumen') refreshBadges();
  vigila();
}

// ── Caducidad de la sesión ──────────────────────────────────────────────────
// Dos límites (docs/RUNBOOK.md de la app, §2a):
// · 30 minutos sin tocar nada en ninguna pestaña del admin: un minuto antes,
//   «¿Sigues ahí?»; si nadie pulsa «Seguir», se cierra la sesión.
// · 12 horas desde que se entró (o se escribió el código de verificación):
//   lo manda la base (`admin_session_expired`); aquí se cierra a esa hora.
// Solo se cierra la sesión del admin (va aparte): «Tu cuenta» y el panel de
// negocio siguen como estaban.
const INACTIVIDAD = { total: 30 * 60e3, aviso: 60e3 };
// Solo en local y solo para acortarlo, para probarlo sin esperar media hora:
// /admin?inactividad=20 (segundos).
if (LOCAL) {
  const seg = Number(new URLSearchParams(location.search).get('inactividad'));
  if (seg >= 10 && seg * 1000 < INACTIVIDAD.total) {
    INACTIVIDAD.total = seg * 1000;
    INACTIVIDAD.aviso = Math.min(INACTIVIDAD.aviso, Math.floor(seg * 500));
  }
}
const ACTIVIDAD = 'klendar.admin.actividad'; // última actividad, común a las pestañas
const CIERRE = 'klendar.admin.cierre';       // por qué se cerró: { m, t }
const CIERRES = {
  inactividad: 'Hemos cerrado la sesión de administración tras 30 minutos sin actividad. Vuelve a entrar.',
  caducada: 'Por seguridad, la sesión de administración dura 12 horas. Vuelve a entrar.',
};
let VIGILA = null;     // el intervalo que lo comprueba cada segundo
let CADUCA_EN = null;  // cuándo caduca (ms), según admin_mfa_status
let ULTIMA = Date.now();
let MARCADA = 0;

/** Apunta que hay alguien (en el almacenamiento, como mucho cada 5 s). */
function marcaActividad(forzar = false) {
  ULTIMA = Date.now();
  if (!forzar && ULTIMA - MARCADA < 5000) return;
  MARCADA = ULTIMA;
  try { localStorage.setItem(ACTIVIDAD, String(ULTIMA)); } catch { /* sin almacenamiento */ }
}
/** La última actividad en cualquier pestaña del admin. */
function ultimaActividad() {
  let otra = 0;
  try { otra = Number(localStorage.getItem(ACTIVIDAD)) || 0; } catch { /* sin almacenamiento */ }
  return Math.max(ULTIMA, otra);
}
/** Por qué se cerró la sesión hace un momento (y se olvida), o null. */
function motivoCierre() {
  try {
    // Se queda un par de minutos: así lo ven también las otras pestañas.
    const c = JSON.parse(localStorage.getItem(CIERRE) || 'null');
    return c && CIERRES[c.m] && Date.now() - c.t < 2 * 60e3 ? c.m : null;
  } catch { return null; }
}

const avisoInactivo = () => $('#inactivo');
function quitaAviso() {
  const d = avisoInactivo();
  if (d?.open) d.close();
}
function pintaAviso(quedan) {
  const d = avisoInactivo();
  const seg = Math.max(0, Math.ceil(quedan / 1000));
  const texto = I18N.lang === 'en'
    ? `For your security, we'll log you out of the admin panel in ${seg} s.`
    : `Por seguridad, cerraremos la sesión de administración en ${seg} s.`;
  if (d.open) { $('#inactivoTxt', d).textContent = texto; return; }
  d.innerHTML = `<form method="dialog">
    <h2 id="inactivoTit">¿Sigues ahí?</h2>
    <p class="muted" style="margin:0" id="inactivoTxt"></p>
    <div class="foot"><button type="button" class="btn ghost" id="inactivoSalir">Cerrar sesión</button>
      <button type="submit" class="btn primary" id="inactivoSeguir">Seguir</button></div>
  </form>`;
  I18N.translate(d);
  $('#inactivoTxt', d).textContent = texto;
  const seguir = () => { marcaActividad(true); quitaAviso(); };
  $('form', d).onsubmit = (e) => { e.preventDefault(); seguir(); };
  // Escape también quiere decir que hay alguien.
  d.oncancel = (e) => { e.preventDefault(); seguir(); };
  $('#inactivoSalir', d).onclick = () => cierraSesion(null);
  d.showModal();
  $('#inactivoSeguir', d).focus();
}

function comprueba() {
  if (!ME || !VIGILA) return;
  const ahora = Date.now();
  if (CADUCA_EN && ahora >= CADUCA_EN) { cierraSesion('caducada'); return; }
  const quieto = ahora - ultimaActividad();
  if (quieto >= INACTIVIDAD.total) { cierraSesion('inactividad'); return; }
  if (quieto >= INACTIVIDAD.total - INACTIVIDAD.aviso) pintaAviso(INACTIVIDAD.total - quieto);
  else quitaAviso(); // han pulsado «Seguir» en otra pestaña
}

async function vigila() {
  marcaActividad(true);
  if (!VIGILA) VIGILA = setInterval(comprueba, 1000);
  // Cuándo caduca esta sesión (al escribir el código, la hora se renueva).
  try {
    const { data } = await sb.rpc('admin_mfa_status');
    if (data?.admin && data.session_expired) { cierraSesion('caducada'); return; }
    const fin = Date.parse(data?.session_expires_at || '');
    CADUCA_EN = data?.admin && Number.isFinite(fin) ? fin : null;
  } catch { /* sin red: ya lo dirá la base */ }
}
function paraVigilancia() {
  clearInterval(VIGILA);
  VIGILA = null;
  CADUCA_EN = null;
  quitaAviso();
}

let CERRANDO = false;
/** Cierra la sesión del admin en este navegador (y en sus otras pestañas) y
 * lo explica en la pantalla de entrar. */
async function cierraSesion(motivo) {
  IDENTIDAD_OK = 0;
  if (CERRANDO) return;
  CERRANDO = true;
  paraVigilancia();
  try {
    try {
      if (motivo) localStorage.setItem(CIERRE, JSON.stringify({ m: motivo, t: Date.now() }));
      else localStorage.removeItem(CIERRE);
    } catch { /* sin almacenamiento */ }
    $$('dialog[open]').forEach((d) => d.close());
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    showLogin();
  } finally {
    CERRANDO = false;
  }
}

// Lo que cuenta como actividad: teclado, ratón, toques y desplazamiento. Con
// el aviso delante, solo «Seguir».
for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'mousemove', 'scroll']) {
  addEventListener(ev, () => { if (ME && !avisoInactivo()?.open) marcaActividad(); }, { passive: true, capture: true });
}
// Al volver a la pestaña (o al despertar el portátil) se mira enseguida.
document.addEventListener('visibilitychange', () => { if (!document.hidden) comprueba(); });

function pantallaCodigo(factor) {
  pantallaMfa(`<h2 style="margin:0">Verificación en dos pasos</h2>
    <p class="muted" style="margin:0">Escribe el código de 6 cifras de tu app de verificación (Google Authenticator, 1Password, Authy…).</p>
    ${INPUT_CODIGO}
    <button class="btn primary" id="mfaOk" type="button">Verificar</button>
    <p class="muted small" style="margin:0">No te lo volveremos a pedir mientras sigas usando el panel en este navegador. La sesión se cierra tras 30 minutos sin actividad y, como mucho, a las 12 horas.</p>
    <details class="help"><summary>¿Has perdido el móvil?</summary><p>Quien tenga acceso al proyecto en Supabase (tú mismo si eres el único administrador) quita tu factor en Authentication → Users → tu cuenta → quitar el factor MFA. Al volver a entrar podrás configurarlo en el móvil nuevo. Guarda la clave de texto que sale al configurarlo en tu gestor de contraseñas: sirve para recuperarlo sin Supabase.</p></details>`);
  const enviar = () => esperando($('#mfaOk'), async () => {
    const code = $('#mfaCode').value.trim();
    $('#mfaErr').textContent = '';
    if (!/^\d{6}$/.test(code)) { $('#mfaErr').textContent = I18N.t('Son 6 cifras.'); return; }
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (error) { $('#mfaErr').textContent = mfaError(error); $('#mfaCode').select(); return; }
    MFA = { ...MFA, nivel: 'aal2' };
    alPanel();
  });
  $('#mfaOk').onclick = enviar;
  campoCodigo(enviar);
}

/** Alta del factor: QR, clave para escribirla a mano y el primer código. */
// `reemplaza`: el factor de antes (cambio de móvil), que se quita solo cuando
// el nuevo ya funciona; si se cancela, se queda el de antes.
async function pantallaAlta({ obligatorio = false, cancelar = false, reemplaza = null } = {}) {
  pantallaMfa(`<h2 style="margin:0">Protege la administración</h2><div class="loading" role="status">Cargando…</div>`);
  // Un alta a medias de otra vez (se cerró la pestaña con el QR delante):
  // fuera, o Supabase no deja crear otra con el mismo nombre.
  const { data: fs } = await sb.auth.mfa.listFactors();
  for (const f of (fs?.all || []).filter((x) => x.factor_type === 'totp' && x.status !== 'verified')) {
    await sb.auth.mfa.unenroll({ factorId: f.id });
  }
  // El nombre, distinto cada vez: con un cambio de móvil conviven un momento.
  const nombre = `Klendar admin · ${aInputMadrid(new Date()).replace('T', ' ')}`;
  const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', issuer: 'Klendar admin', friendlyName: nombre });
  if (error) {
    pantallaMfa(`<h2 style="margin:0">Protege la administración</h2><p class="err">${esc(mfaError(error))}</p>
      <button class="btn" id="mfaOtra" type="button">Reintentar</button>`);
    $('#mfaOtra').onclick = () => pantallaAlta({ obligatorio, cancelar, reemplaza });
    return;
  }
  const clave = data.totp.secret;
  pantallaMfa(`<h2 style="margin:0">${reemplaza ? 'Cambiar de móvil o de app' : 'Protege la administración'}</h2>
    <p class="muted" style="margin:0">${reemplaza ? 'Añade Klendar en la app nueva. El código de antes sigue valiendo hasta que escribas aquí el primero de la nueva.' : obligatorio ? 'Para administrar Klendar hace falta la verificación en dos pasos: además de la contraseña, un código que cambia cada 30 segundos en tu móvil.' : 'Recomendado: con la verificación en dos pasos, además de la contraseña hace falta un código que cambia cada 30 segundos en tu móvil. Así, una contraseña robada no basta para entrar en el panel.'}</p>
    <ol class="mfa-pasos">
      <li>Abre Google Authenticator, 1Password, Authy o la app de códigos que uses.</li>
      <li>Escanea este código QR (o añade la clave a mano).</li>
      <li>Escribe aquí el código de 6 cifras que te enseña.</li>
    </ol>
    <img class="mfa-qr" id="mfaQr" alt="Código QR para tu app de verificación" width="200" height="200">
    <div class="f"><span>Clave para añadirla a mano</span>
      <span class="mfa-clave"><code id="mfaSecret"></code><button class="btn sm" id="mfaCopy" type="button">Copiar</button></span>
      <a class="link small" id="mfaUri">Abrir en la app de códigos (desde el móvil)</a></div>
    ${INPUT_CODIGO}
    <button class="btn primary" id="mfaOk" type="button">Activar</button>
    ${obligatorio ? '' : `<button class="btn ghost" id="mfaLuego" type="button">${cancelar ? 'Cancelar' : 'Ahora no'}</button>`}`);
  // El SVG del QR como imagen (propiedad, no atributo: lleva comillas dentro).
  const svg = String(data.totp.qr_code || '').replace(/^data:image\/svg\+xml;[^,]*,/, '');
  $('#mfaQr').src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  $('#mfaSecret').textContent = clave.replace(/(.{4})(?=.)/g, '$1 ');
  $('#mfaUri').href = data.totp.uri;
  $('#mfaCopy').onclick = async () => {
    try { await navigator.clipboard.writeText(clave); toast('Clave copiada'); } catch { toast('No se ha podido copiar: selecciónala y cópiala a mano.', true); }
  };
  if ($('#mfaLuego')) {
    $('#mfaLuego').onclick = () => esperando($('#mfaLuego'), async () => {
      // El alta sin terminar no se deja colgada.
      await sb.auth.mfa.unenroll({ factorId: data.id });
      if (!reemplaza) { try { sessionStorage.setItem(MFA_LUEGO, '1'); } catch { /* sin almacenamiento */ } }
      alPanel();
    });
  }
  const enviar = () => esperando($('#mfaOk'), async () => {
    const code = $('#mfaCode').value.trim();
    $('#mfaErr').textContent = '';
    if (!/^\d{6}$/.test(code)) { $('#mfaErr').textContent = I18N.t('Son 6 cifras.'); return; }
    const { error: e } = await sb.auth.mfa.challengeAndVerify({ factorId: data.id, code });
    if (e) { $('#mfaErr').textContent = mfaError(e); $('#mfaCode').select(); return; }
    try { sessionStorage.removeItem(MFA_LUEGO); } catch { /* sin almacenamiento */ }
    if (reemplaza) await sb.auth.mfa.unenroll({ factorId: reemplaza });
    MFA = await mfaEstado().catch(() => null);
    toast(reemplaza ? 'Listo: ahora vale el código del móvil nuevo' : 'Verificación en dos pasos activada');
    alPanel();
  });
  $('#mfaOk').onclick = enviar;
  campoCodigo(enviar);
}

/** Quitar el propio factor, o cambiarlo (móvil nuevo): primero el código actual. */
async function cambiarFactor(quitar) {
  const f = MFA?.factor;
  if (!f) return;
  const r = await modal({
    title: quitar ? 'Quitar la verificación en dos pasos' : 'Cambiar de móvil o de app',
    intro: I18N.t('Escribe el código que enseña ahora tu app de verificación para confirmar que eres tú.'),
    warn: quitar && MFA.required ? I18N.t('Es obligatoria para administrar: justo después tendrás que configurarla otra vez.') : '',
    fields: [{ name: 'code', label: 'Código de 6 cifras', required: true, placeholder: '123456' }],
    submit: quitar ? 'Quitar' : 'Seguir', danger: quitar,
  });
  if (!r) return;
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: f.id, code: r.code.replace(/\D/g, '') });
  if (error) { toast(mfaError(error), true); return; }
  // Cambiar: el de antes sigue valiendo hasta que el nuevo funcione.
  if (!quitar) { pantallaAlta({ cancelar: true, reemplaza: f.id }); return; }
  const { error: e2 } = await sb.auth.mfa.unenroll({ factorId: f.id });
  if (e2) { toast(mfaError(e2), true); return; }
  await sb.auth.refreshSession().catch(() => {});
  MFA = await mfaEstado().catch(() => null);
  if (!MFA?.required) {
    try { sessionStorage.setItem(MFA_LUEGO, '1'); } catch { /* sin almacenamiento */ }
    toast('Verificación en dos pasos quitada');
    route();
    return;
  }
  pantallaAlta({ obligatorio: true });
}

// ── Idioma ──────────────────────────────────────────────────────────────────
I18N.pickers(['#lang', '#langLogin', '#langSide']);
I18N.translate(document.body);
if (I18N.lang === 'en') document.title = 'Administration · Klendar';
// Un enlace dentro de una fila que se abre al pulsarla: va a su sitio sin
// abrir la fila (sin `onclick` en el HTML, que una CSP estricta no deja).
document.addEventListener('click', (e) => { if (e.target instanceof Element && e.target.closest('[data-sin-fila]')) e.stopPropagation(); }, true);
// Una fila que abre su ficha (`tr.row`, enfocable): Intro o Espacio, como un clic.
document.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target?.matches?.('tr.row')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('keydown', (e) => { if (e.key === '/' && !/input|textarea|select/i.test(e.target.tagName)) { const s = $('#q'); if (s) { e.preventDefault(); s.focus(); } } });

// ── Navegación ──────────────────────────────────────────────────────────────
// Por temas: cada grupo con un nombre que no repite el de sus pantallas.
// «Sistema» (lo técnico, que se toca poco) se pliega; se abre solo si estás en
// una de sus pantallas, y lo pendiente que tenga dentro se suma en su título.
const NAV_GRUPOS = [
  { id: 'panorama', t: 'Panorama', items: [['resumen', 'dashboard', 'Resumen'], ['semanas', 'trending_up', 'Semana a semana'], ['cifras', 'insights', 'Cifras'], ['ciudades', 'map', 'Ciudades']] },
  { id: 'negocios', t: 'Negocios y pagos', items: [['negocios', 'storefront', 'Negocios'], ['reclamaciones', 'how_to_reg', 'Reclamaciones'], ['entidades', 'account_balance', 'Entidades por verificar'], ['duplicados', 'content_copy', 'Posibles duplicados'], ['planes', 'credit_card', 'Planes y pagos'], ['condiciones', 'gavel', 'Condiciones para negocios']] },
  // «Crecer» (crecer, admin/crecer.js): locales pedidos y dónde crecer.
  { id: 'crecer', t: 'Crecer', items: [['pedidos', 'add_business', 'Locales pedidos'], ['crecer', 'travel_explore', 'Dónde crecer']] },
  { id: 'contenido', t: 'Contenido', items: [['publicaciones', 'bolt', 'Publicaciones'], ['canjes', 'confirmation_number', 'Canjes'], ['colecciones', 'auto_awesome', 'Colecciones'], ['guias', 'menu_book', 'Guías'], ['emisiones', 'sports_soccer', 'Emisiones'], ['artistas', 'music_note', 'Artistas'], ['categorias', 'category', 'Categorías'], ['festivos', 'event', 'Festivos']] },
  { id: 'personas', t: 'Personas', items: [['usuarios', 'person', 'Usuarios'], ['inactivas', 'hourglass_empty', 'Cuentas inactivas'], ['avisos', 'notifications', 'Notificaciones y push'], ['sugerencias', 'lightbulb', 'Sugerencias']] },
  { id: 'moderacion', t: 'Moderación', items: [['denuncias', 'flag', 'Denuncias'], ['medios', 'imagesmode', 'Filtro automático'], ['sorteos', 'celebration', 'Sorteos'], ['resenas', 'chat_bubble', 'Reseñas y novedades'], ['mensajes', 'campaign', 'Mensajes a clientes']] },
  { id: 'sistema', t: 'Sistema', plegable: true, items: [['configuracion', 'settings', 'Configuración'], ['errores', 'bug_report', 'Errores de la web'], ['automatico', 'auto_awesome', 'Automático'], ['traduccion', 'translate', 'Traducción automática'], ['administradores', 'shield', 'Administradores'], ['actividad', 'history', 'Registro de actividad'], ['ayuda', 'help', 'Ayuda']] },
];
const NAV_SISTEMA = 'klendar.admin.nav.sistema';
let navSistemaAbierto = null; // null: lo que diga el almacenamiento
let BADGES = {};
let WEB_ERR = null;
let BAJAS = null;
// Negocios verificados que han cambiado de nombre, de ciudad o de sitio
// (20261028100001) y negocios pausados al suspender a su propietario cuya
// suspensión ya se ha levantado (20261028100000).
let CAMBIOS = null;
let PAUSAS = null;
// Lo que el Resumen pide aparte (`admin_attention`, migración 20261262700000
// de la app): tareas e importaciones que fallan, impagos, locales pedidos y
// cómo van los avisos por correo. Lo último que se pidió.
let ATT = null;
// Los textos parados por las listas de palabras (`admin_text_reviews`): van
// en «Filtro automático», con los del moderador (una sola cola de textos).
let TEXTOS_N = 0;
// El total de «Pendiente de ti»: en el menú (Resumen) y en el botón ☰ del móvil.
function totalPendiente(k) {
  const ap = ATT?.pending || {};
  const tk = ATT?.tasks || {};
  return (k?.businesses_pending || 0) + (BAJAS?.pending || 0) + (CAMBIOS?.open || 0) + (PAUSAS?.length || 0)
    + (BADGES.reclamaciones || 0) + (BADGES.entidades || 0) + (BADGES.duplicados || 0)
    + (k?.reports_open || 0) + (k?.offers_pending || 0) + (TEXTOS_N || 0) + (BADGES.mensajes || 0) + (ap.media_held || 0) + (ap.content_held || 0)
    + (BADGES.sugerencias || 0) + (ap.subs_past_due || 0) + ((tk.billing || {})['charge.dispute.created'] || 0)
    + (tk.crons || []).length + (tk.leagues || []).length
    // P12 · A-169: también las preguntas de salud y los «No vino» (los cuenta la base; sin la migración, 0).
    + (ap.health_questions || 0) + (ap.no_show_reviews || 0);
}
function renderNav(current) {
  // (al final se traduce; la lista se arma igual en los dos idiomas)
  if (navSistemaAbierto == null) {
    try { navSistemaAbierto = localStorage.getItem(NAV_SISTEMA) === '1'; } catch { navSistemaAbierto = false; }
  }
  const enlace = (n) => `<a class="nav ${current === n[0] ? 'on' : ''}" href="${rutaDe(n[0])}"${current === n[0] ? ' aria-current="page"' : ''}><span class="ic">${ms(n[1])}</span>${n[2]}${BADGES[n[0]] ? `<span class="badge">${BADGES[n[0]]}</span>` : ''}</a>`;
  $('#nav').innerHTML = NAV_GRUPOS.map((g) => {
    if (!g.plegable) return `<div class="group" id="nav-${g.id}">${g.t}</div>${g.items.map(enlace).join('')}`;
    const abierto = !!navSistemaAbierto;
    const pendientes = g.items.reduce((a, n) => a + (BADGES[n[0]] || 0), 0);
    return `<button class="group group-toggle" type="button" id="nav-${g.id}" aria-expanded="${abierto}" aria-controls="nav-${g.id}-lista">${g.t}${!abierto && pendientes ? `<span class="badge">${pendientes}</span>` : ''}${ms('expand_more')}</button>
      <div id="nav-${g.id}-lista" class="nav-plegable"${abierto ? '' : ' hidden'}>${g.items.map(enlace).join('')}</div>`;
  }).join('');
  const t = $('#nav .group-toggle');
  if (t) {
    t.onclick = () => {
      navSistemaAbierto = t.getAttribute('aria-expanded') !== 'true';
      try { localStorage.setItem(NAV_SISTEMA, navSistemaAbierto ? '1' : '0'); } catch { /* sin almacenamiento */ }
      renderNav(currentRoute()[0]);
      $('#nav .group-toggle')?.focus();
    };
  }
  I18N.translate($('#nav'));
  // En el móvil el menú va plegado: el total, en el botón.
  const mb = $('#menuBtn');
  if (mb) {
    let b = mb.querySelector('.badge');
    if (BADGES.resumen && !b) { b = document.createElement('span'); b.className = 'badge'; mb.append(' ', b); }
    if (b) { if (BADGES.resumen) b.textContent = BADGES.resumen; else b.remove(); }
  }
}
// Los números del menú: si ya se están pidiendo, no se piden otra vez a la
// vez; se piden una vez más al acabar (cada acción los pedía de nuevo, y
// varias seguidas lanzaban varias tandas a la vez).
let BADGES_JUNTOS = null;
let BADGES_EN_CURSO = null;
let BADGES_OTRA = false;
function refreshBadges(lanzar = false) {
  if (BADGES_EN_CURSO) { BADGES_OTRA = true; return BADGES_EN_CURSO; }
  BADGES_EN_CURSO = (async () => {
    try {
      let k;
      do { BADGES_OTRA = false; k = await pideBadges(lanzar); } while (BADGES_OTRA);
      return k;
    } finally { BADGES_EN_CURSO = null; }
  })();
  return BADGES_EN_CURSO;
}
async function pideBadges(lanzar = false) {
  try {
    // Todo a la vez (antes, una tras otra: 11 idas y vueltas antes de pintar).
    // Cada una, si falla, deja lo de siempre; solo admin_kpis es imprescindible.
    const o = (p, si = (x) => x, no = null) => p.then(si).catch(() => no);
    // Una sola llamada (admin_badges, migración 20261288500010); sin ella (prod
    // aún sin subir), las 11 de antes a la vez.
    const juntos = BADGES_JUNTOS === false ? null : await rpc('admin_badges').catch((e) => {
      if (e?.obsoleta) throw e;
      if (/admin_badges|PGRST202|schema cache|404/i.test(`${e?.message} ${e?.codigo || ''}`)) BADGES_JUNTOS = false;
      return null;
    });
    const [k, sug, msj, textos, webErr, bajas, cambios, pausas, reclam, ents, dups] = juntos
      ? [juntos.kpis, juntos.feedback_new ?? 0, juntos.messages_pending ?? 0, juntos.texts_total ?? 0, juntos.web_errors ?? null,
        juntos.cancellations ?? null, juntos.changes ?? null, (juntos.pauses || null)?.filter?.((x) => !x.owner_banned_at) ?? null,
        juntos.claims_pending ?? 0, juntos.entities_pending ?? 0, juntos.duplicates_pending ?? 0]
      : await Promise.all([
      rpc('admin_kpis'),
      o(rpc('admin_feedback', { p_status: 'new', p_limit: 1 }), (r) => r.counts?.new || 0, 0),
      // Mensajes a clientes parados por la moderación automática.
      o(rpc('admin_business_messages', { p_status: 'review', p_limit: 1, p_offset: 0 }), (r) => r.pending || 0, 0),
      // Textos parados por lenguaje ofensivo (novedades, reseñas, respuestas, ficha y carta).
      o(rpc('admin_text_reviews', { p_limit: 1, p_offset: 0 }), (r) => r.total || 0, 0),
      // Errores de la web: los nuevos de las últimas 24 h (y lo demás para el Resumen).
      o(rpc('admin_web_errors', { p_status: 'open', p_limit: 1, p_offset: 0 }), (r) => r.counts || null),
      // Negocios que han pedido cancelar la suscripción (hasta Stripe, a mano).
      o(rpc('admin_subscription_cancellations', { p_status: 'pending', p_business: null, p_limit: 20, p_offset: 0 })),
      o(rpc('admin_business_changes', { p_status: 'open', p_business: null, p_limit: 20, p_offset: 0 })),
      o(rpc('admin_suspension_pauses', { p_user: null }), (r) => r.filter((x) => !x.owner_banned_at)),
      // «¿Es tu negocio?» pendientes y posibles duplicados (20261029100001).
      o(rpc('admin_business_claims', { p_status: 'pending', p_limit: 1, p_offset: 0 }), (r) => r.counts?.pending || 0, 0),
      // Ayuntamientos, asociaciones y ONG por verificar (20261219100000).
      o(rpc('admin_entity_applications', { p_status: 'pending', p_limit: 1, p_offset: 0 }), (r) => r.counts?.pending || 0, 0),
      o(rpc('admin_duplicate_alerts', { p_limit: 200 }), (r) => (r || []).filter((x) => x.pending).length, 0),
    ]);
    WEB_ERR = webErr; BAJAS = bajas; CAMBIOS = cambios; PAUSAS = pausas; TEXTOS_N = Number(textos) || 0;
    BADGES = { reclamaciones: reclam, entidades: ents, duplicados: dups, negocios: (k.businesses_pending || 0) + (CAMBIOS?.open || 0) + (PAUSAS?.length || 0), publicaciones: k.offers_pending || 0, denuncias: k.reports_open || 0, mensajes: msj, medios: (ATT?.pending?.media_held || 0) + (ATT?.pending?.content_held || 0) + TEXTOS_N, sugerencias: sug, errores: (WEB_ERR?.new_24h || 0) + (ATT?.tasks?.crons || []).length };
    BADGES.resumen = totalPendiente(k);
    Object.keys(BADGES).forEach((x) => { if (!BADGES[x]) delete BADGES[x]; });
    renderNav(currentRoute()[0]);
    return k;
  } catch (e) {
    // Resumen necesita saber por qué ha fallado (sin red, sesión caducada…);
    // las demás pantallas solo pierden los numeritos del menú.
    if (lanzar) throw e;
    return null;
  }
}
// ── Direcciones ─────────────────────────────────────────────────────────────
// Sin `#` (Iván, 24-11; RUNBOOK §4zzz-adminlimpio): la raíz es el Resumen y
// cada apartado va en su ruta (`/semanas`, `/negocios/<id>`,
// `/negocios?status=pending`). El servidor sirve esta misma página en todas
// (functions/_lib/admin.js, `SECCIONES_ADMIN`). Los enlaces de dentro se
// abren sin recargar (`go`, con `history.pushState`) y «Atrás» y «Adelante»
// vuelven a pintar (`popstate`). Los enlaces viejos con almohadilla ya no llevan a
// ningún apartado: el `#` se quita de la barra sin moverse de donde se está.
const currentRoute = () => (location.pathname.replace(/^\/+|\/+$/g, '') || 'resumen').split('/');
/** La dirección de una pantalla (`resumen` → `/`, `negocios/x` → `/negocios/x`). */
const rutaDe = (pagina) => (!pagina || pagina === 'resumen' ? '/' : `/${pagina}`);
/** ¿Es `ruta` (sin `?`) una pantalla de este admin? (`/carta` no: es otra página). */
const esPantalla = (ruta) => ruta === '/' || Object.hasOwn(PAGES, ruta.split('/')[1] || '');
const sinAlmohadilla = () => {
  if (location.hash || location.href.endsWith('#')) history.replaceState(history.state, '', location.pathname + location.search);
};
sinAlmohadilla();
const PAGES = {};
// Una ficha con un id que no es un id (`/negocios/xyz`, un enlace cortado):
// «no encontrado» sin preguntar a la base (antes, la base decía «invalid input
// syntax for type uuid» y salía «No se ha podido completar. Prueba otra vez.»).
// Lo que no está no se reintenta solo (`noEsta`).
const ES_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const noEncontrado = (texto) => Object.assign(new Error(texto), { noEsta: true });

// ── Entidades (migración 20261130100000) ────────────────────────────────────
const ENTIDADES = {
  council: ['Ayuntamiento', 'Council'], district: ['Junta de distrito', 'District council'],
  merchants: ['Asociación de comerciantes', "Traders' association"], neighbours: ['Asociación vecinal', "Residents' association"],
  ngo: ['ONG', 'NGO'], other: ['Entidad', 'Organisation'], public_agenda: ['Agenda pública', 'Public listings'],
};
const nombreEntidad = (k) => (ENTIDADES[k] ? ENTIDADES[k][I18N.lang === 'en' ? 1 : 0] : '');

// La última pantalla pintada: si se vuelve a pintar la misma (tras guardar
// algo en Configuración, en la ficha de un negocio…), se queda donde estaba
// en vez de saltar arriba del todo.
let RUTA_PINTADA = null;
// «Algo ha fallado» se vuelve a intentar solo al volver la red o la pestaña
// (como `ErrorState` de la app y «Tu cuenta», §4zzz-revweb; revisión general,
// parte 5): antes, con el wifi de vuelta, se quedaba el error hasta pulsar
// «Reintentar». Un solo vigilante a la vez, quitado al cambiar de pantalla.
let REINTENTA_SOLO = null;
function quitaReintento() {
  if (!REINTENTA_SOLO) return;
  removeEventListener('online', REINTENTA_SOLO);
  document.removeEventListener('visibilitychange', REINTENTA_SOLO);
  REINTENTA_SOLO = null;
}
function reintentaSolo(v) {
  quitaReintento();
  const f = () => {
    if (document.hidden || !ME) return;
    quitaReintento();
    if (v.isConnected && v.querySelector('[data-reintentar]')) route();
  };
  REINTENTA_SOLO = f;
  addEventListener('online', f);
  document.addEventListener('visibilitychange', f);
}
async function route() {
  if (!ME || !$('#mfa').hidden) return;
  quitaReintento();
  const n = ++RUTA_N;
  const misma = RUTA_PINTADA === currentRoute().join("/");
  const y = misma ? window.scrollY : 0;
  RUTA_PINTADA = currentRoute().join("/");
  const [page, id] = currentRoute();
  // Con la sesión guardada, la primera pintada puede llegar antes de que
  // carguen las pantallas de sus propios ficheros (festivos.js, sorteos.js…,
  // detrás de este): se espera a que estén en vez de pintar «Resumen».
  if (!PAGES[page] && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => route(), { once: true });
    return;
  }
  // En una pantalla de «Sistema», el grupo se ve abierto.
  if (NAV_GRUPOS.some((g) => g.plegable && g.items.some((n) => n[0] === page))) navSistemaAbierto = true;
  renderNav(page);
  abreMenuLateral(false);
  // Cada pintada en su propia caja: si una vieja termina tarde, escribe en
  // una caja que ya no está en la página.
  const v = document.createElement('div');
  v.innerHTML = '<div class="loading" role="status">Cargando…</div>';
  // La misma pantalla: «Cargando…» sin perder el alto (si no, la página se
  // encoge y el sitio se pierde).
  if (misma) v.style.minHeight = `${$('#view').offsetHeight}px`;
  $('#view').replaceChildren(v);
  I18N.translate(v);
  window.scrollTo(0, y);
  try {
    const fn = PAGES[page] || PAGES.resumen;
    await fn(v, id);
    if (n === RUTA_N) {
      nombraControles(v); I18N.translate(v);
      if (misma) { v.style.minHeight = ''; window.scrollTo(0, y); }
    }
  } catch (e) {
    if (n !== RUTA_N || e?.obsoleta) return;
    console.error(e);
    const msg = e?.message || window.KL_AUTH_TEXT('sinRed', I18N.lang);
    // Una ficha que no está (`noEsta`: un id roto o uno que la base no
    // encuentra): «No está» y «Volver a» su lista, en vez de «Algo ha fallado»
    // y un «Reintentar» que no sirve de nada (revisión general, parte 5, P1,
    // aprobada por Iván el 27-11). No se reintenta sola.
    if (e?.noEsta) {
      const lista = NAV_GRUPOS.flatMap((g) => g.items).find((x) => x[0] === page);
      const volver = lista ? (I18N.lang === 'en' ? `Back to ${I18N.t(lista[2])}` : `Volver a ${lista[2]}`) : '';
      v.innerHTML = `<section class="vacio" data-no-esta><h2>No está</h2><p>${esc(I18N.t(msg))}</p>
        ${volver ? `<div class="vacio-botones"><a class="btn primary" href="/${esc(page)}" data-volver>${esc(volver)}</a></div>` : ''}</section>`;
      I18N.translate(v);
      return;
    }
    // Nunca la pantalla en blanco: el error y «Reintentar».
    v.innerHTML = `<section class="vacio"><h2>Algo ha fallado</h2><p>${esc(I18N.t(msg))}</p>${/administradora/.test(msg) ? (I18N.lang === 'en' ? '<p class="muted">Ask another administrator to add you in “Administrators”, or run this in Supabase: <code>insert into public.admin_users (user_id) select id from auth.users where email = \'your@email\'</code></p>' : '<p class="muted">Pide a otro administrador que te dé de alta en «Administradores», o ejecuta en Supabase: <code>insert into public.admin_users (user_id) select id from auth.users where email = \'tu@email\'</code></p>') : ''}
      <div class="vacio-botones"><button class="btn primary" type="button" data-reintentar>Reintentar</button></div></section>`;
    $('[data-reintentar]', v).onclick = () => route();
    // Sin ser administradora no hay nada que reintentar solo.
    if (!/administradora/.test(msg)) reintentaSolo(v);
    I18N.translate(v);
  }
}
window.addEventListener('popstate', () => { sinAlmohadilla(); route(); });
// Un `#…` escrito a mano en la barra no lleva a ningún sitio: se quita.
window.addEventListener('hashchange', sinAlmohadilla);
// Los enlaces a pantallas del admin, sin recargar la página (con Ctrl, Mayús,
// la rueda o «Abrir en otra pestaña», como cualquier enlace).
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest?.('a[href]');
  if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
  const u = new URL(a.href, location.href);
  if (u.origin !== location.origin || !esPantalla(u.pathname)) return;
  e.preventDefault();
  go(u.pathname + u.search);
});
// Los desplegables de los filtros no llevan etiqueta a la vista (la primera
// opción dice lo que son): para los lectores de pantalla, un nombre.
const NOMBRES_FILTRO = { status: 'Estado', plan: 'Plan', active: 'Activos o desactivados', sort: 'Orden', moderation: 'Moderación', kind: 'Tipo', type: 'Tipo', banned: 'Suspensión', rating: 'Puntuación', area: 'Área', action: 'Acción' };
// Una tabla que se sale de ancho (en el móvil, con el zoom) se desplaza de
// lado: con el teclado también (WCAG 2.1.1; axe «scrollable-region-focusable»).
// Se puede enfocar, dice qué es (el título de su sección) y su foco se ve
// (admin.css). Parte 2 de accesibilidad, 19-11-2026.
function tablasConScroll(root = document) {
  for (const w of root.querySelectorAll('.tbl-wrap')) {
    const sobra = w.scrollWidth > w.clientWidth + 1 && !w.querySelector('a[href], button, input, select, textarea, [tabindex]');
    if (sobra && !w.hasAttribute('tabindex')) {
      w.setAttribute('tabindex', '0');
      w.setAttribute('role', 'region');
      const t = w.closest('section, .card')?.querySelector('h2, h3');
      w.setAttribute('aria-label', (t?.textContent || (I18N.lang === 'en' ? 'Table' : 'Tabla')).trim());
    } else if (!sobra && w.getAttribute('tabindex') === '0' && w.getAttribute('role') === 'region') {
      w.removeAttribute('tabindex'); w.removeAttribute('role'); w.removeAttribute('aria-label');
    }
  }
}
{
  let espera = 0;
  const mira = () => { cancelAnimationFrame(espera); espera = requestAnimationFrame(() => tablasConScroll()); };
  new MutationObserver(mira).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('resize', mira);
}
function nombraControles(root) {
  for (const el of root.querySelectorAll('.toolbar select[id]')) {
    if (!el.hasAttribute('aria-label') && !el.closest('label') && NOMBRES_FILTRO[el.id]) el.setAttribute('aria-label', NOMBRES_FILTRO[el.id]);
  }
}
// Lo que se recarga dentro de una pantalla (filtros, buscador, páginas,
// pestañas) no pasa por `route`: si falla, se dice, en vez de dejar la lista
// a medias sin explicación. Lo de pantallas que ya no están, se calla.
window.addEventListener('unhandledrejection', (ev) => {
  const e = ev.reason;
  if (e?.obsoleta) { ev.preventDefault(); return; }
  if (e instanceof Error && ME) {
    toast(e instanceof TypeError ? 'Algo ha fallado. Prueba otra vez.' : (e.message || window.KL_AUTH_TEXT('sinRed', I18N.lang)), true);
    // La lista que se quedaba en «Cargando…»: el aviso, «Reintentar» (vuelve
    // a pintar la pantalla con lo que dice la dirección) y, como «Algo ha
    // fallado», otra vez solo al volver la red o la pestaña (revisión
    // general, parte 5; antes, solo el texto, sin botón ni reintento).
    const cargando = $$('#view .loading');
    for (const l of cargando) {
      l.className = 'carga-fallida';
      l.removeAttribute('role');
      l.innerHTML = `<p>${esc(I18N.t('No se ha podido cargar. Prueba otra vez.'))}</p><button class="btn sm" type="button" data-reintentar>${esc(I18N.t('Reintentar'))}</button>`;
      $('[data-reintentar]', l).onclick = () => route();
    }
    if (cargando.length && $('#view > div')) reintentaSolo($('#view > div'));
  }
});
/** A otra pantalla del admin (`/negocios/x`, `/negocios?status=pending`), sin
 * recargar. Con `reemplaza`, sin dejar la de ahora en «Atrás». A la misma en
 * la que se está, nada (como un `#` igual al de antes). */
const go = (h, reemplaza = false) => {
  const u = new URL(h, location.origin);
  const destino = u.pathname + u.search;
  if (destino === location.pathname + location.search && !location.hash) return;
  history[reemplaza ? 'replaceState' : 'pushState'](null, '', destino);
  route();
};

// ── Resumen ─────────────────────────────────────────────────────────────────
PAGES.semanas = async (v) => {
  const [k, dormidos] = await Promise.all([
    rpc('admin_weekly_kpis', { p_weeks: 10 }),
    rpc('admin_sleeping_businesses', { p_days: 30 }),
  ]);
  const semanas = (k?.semanas || []).slice().reverse();
  const dorm = dormidos?.negocios || [];
  // La flecha compara con la semana anterior: un número suelto no dice nada.
  const delta = (fila, anterior, campo) => {
    if (!anterior) return '';
    const a = Number(anterior[campo] || 0);
    const b = Number(fila[campo] || 0);
    if (a === b) return '<span class="muted"> =</span>';
    const sube = b > a;
    const pct = a === 0 ? '' : ` ${Math.round(Math.abs((b - a) / a) * 100)} %`;
    return `<span class="${sube ? 'up' : 'down'}"> ${sube ? '▲' : '▼'}${pct}</span>`;
  };

  v.innerHTML = `
    <div class="page-head"><h1>Semana a semana</h1></div>
    ${helpBox('¿Qué miro aquí?', I18N.lang === 'en'
      ? `<p><b>People</b> means everyone who did something that week (saved, redeemed or added a favourite), which is more honest than counting who opened the app. <b>Conversion</b> is, out of every hundred publications viewed, how many were redeemed: if it drops, either what gets published isn't interesting or it's hard to redeem.</p><p><b>Active businesses</b> are the ones that published something that week. It's the number that makes or breaks an app like this: without businesses publishing, nothing else matters.</p>`
      : `<p><b>Gente</b> es quien ha hecho algo esa semana (guardar, canjear o marcar favorito), que es más honesto que contar quién abrió la app. <b>Conversión</b> es de cada cien publicaciones vistas, cuántas se canjearon: si baja, o lo que se publica no interesa o cuesta canjearlo.</p><p><b>Negocios activos</b> son los que publicaron algo esa semana. Es el número que mata una app como esta: sin negocios publicando, el resto da igual.</p>`)}
    <div class="card"><h2>Últimas semanas</h2>${table({
      cols: [
        // Solo el día: una semana no empieza a las 2:00.
        { h: 'Semana', r: (x) => new Date(`${x.semana}T00:00:00`).toLocaleDateString(LOC(), { day: 'numeric', month: 'short' }) },
        { h: 'Gente', num: true, r: (x, i) => fmtNum(x.gente) + delta(x, semanas[i + 1], 'gente') },
        { h: 'Altas', num: true, r: (x) => fmtNum(x.altas) },
        { h: 'Publicaciones', num: true, r: (x, i) => fmtNum(x.publicaciones) + delta(x, semanas[i + 1], 'publicaciones') },
        { h: 'Vistas', num: true, r: (x) => fmtNum(x.vistas) },
        { h: 'Canjes', num: true, r: (x, i) => fmtNum(x.canjes) + delta(x, semanas[i + 1], 'canjes') },
        { h: 'Conversión', num: true, r: (x) => x.conversion == null ? '—' : `${String(x.conversion).replace('.', ',')} %` },
        { h: 'Negocios activos', num: true, r: (x, i) => fmtNum(x.negocios_activos) + delta(x, semanas[i + 1], 'negocios_activos') },
        { h: 'Negocios nuevos', num: true, r: (x) => fmtNum(x.negocios_nuevos) },
      ],
      rows: semanas,
      empty: 'Todavía no hay semanas que enseñar.',
    })}</div>
    <div class="card"><h2>Negocios dormidos</h2>
      <p class="muted">Publicaron alguna vez y llevan más de un mes sin hacerlo. Esto no es un número para mirar: es la lista a la que hay que llamar.</p>
      ${table({
        cols: [
          { h: 'Negocio', r: (x) => `<b class="title">${esc(x.name)}</b><span class="sub">${esc(x.city || '')}</span>` },
          { h: 'Última publicación', r: (x) => fmtDate(x.ultima) },
          { h: 'Publicaciones', num: true, r: (x) => fmtNum(x.total) },
          { h: '', r: (x) => `<a class="btn sm" href="/negocios/${esc(x.id)}">Abrir</a>` },
        ],
        rows: dorm,
        empty: 'Ninguno: todos han publicado este mes.',
      })}</div>`;
};

// ── Cifras ──────────────────────────────────────────────────────────────────
// Para decidir dónde empujar al lanzar: registros, activación, retención,
// sitios, negocios y de dónde llegan las visitas. Todo agregado (ninguna
// persona en pantalla; los negocios sí, con su nombre), con fechas y ciudad
// en la dirección (`/cifras?desde=&hasta=&ciudad=`) y CSV de cada bloque.
// Lo calcula la base: `admin_stats_*` (migración 20261129100000).
const ORIGENES = [['stories', 'Historias'], ['whatsapp', 'WhatsApp'], ['rrpp', 'RRPP'], ['local_qr', 'QR del local'], ['tv', 'Tele']];
const pct = (a, b) => (!b ? '—' : `${(Math.round((1000 * a) / b) / 10).toLocaleString(LOC())} %`);
const diaCorto = (d) => new Date(`${d}T00:00:00`).toLocaleDateString(LOC(), { day: 'numeric', month: 'short' });
const mesCorto = (d) => new Date(`${d}T00:00:00`).toLocaleDateString(LOC(), { month: 'short', year: '2-digit' });
const horasTxt = (h) => {
  if (h == null) return '—';
  if (h < 1) return I18N.lang === 'en' ? `${Math.max(1, Math.round(h * 60))} min` : `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${Math.round(h).toLocaleString(LOC())} h`;
  const d = Math.round(h / 24);
  return I18N.lang === 'en' ? `${d} days` : `${d} días`;
};
/** «CP 28004» o la celda de la rejilla («≈ 40,42 · −3,70», con el mapa). */
const zonaTxt2 = (z) => {
  if (!z) return `<span class="muted">${esc(I18N.t('Sin ubicación'))}</span>`;
  if (z.startsWith('cp:')) return `CP ${esc(z.slice(3))}`;
  const [lat, lng] = z.slice(2).split(',').map(Number);
  const t = `≈ ${lat.toLocaleString(LOC(), { minimumFractionDigits: 2 })} · ${lng.toLocaleString(LOC(), { minimumFractionDigits: 2 })}`;
  return `<a class="link" href="https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=15/${lat}/${lng}" target="_blank" rel="noopener" title="${esc(I18N.t('Ver la zona en el mapa'))}">${esc(t)} ↗</a>`;
};
/** Barras de una serie (o apiladas, con `partes`): tinta sobre la superficie,
 * cada barra con su número al pasar el ratón o el foco. */
function barrasCifras(filas, { valor, partes = null, etiqueta, ariaLabel, detalle = null }) {
  const total = (f) => (partes ? partes.reduce((a, p) => a + (f[p[0]] || 0), 0) : (f[valor] || 0));
  const max = Math.max(1, ...filas.map(total));
  const titulo = (f) => `${etiqueta(f)}: ${partes ? partes.map((p) => `${I18N.t(p[1])} ${fmtNum(f[p[0]] || 0)}`).join(' · ') : fmtNum(f[valor] || 0)}${detalle ? ` · ${detalle(f)}` : ''}`;
  return `<div class="cf-barras" role="img" aria-label="${esc(ariaLabel)}">${filas.map((f) => `<div class="cf-barra" tabindex="0" title="${esc(titulo(f))}" data-tip="${esc(titulo(f))}">${partes
    ? partes.map((p, i) => `<i class="cf-s${i}" style="height:${((f[p[0]] || 0) / max) * 100}%"></i>`).reverse().join('')
    : `<i class="cf-s0" style="height:${(total(f) / max) * 100}%"></i>`}</div>`).join('')}</div>
    <div class="chart-legend"><span>${esc(etiqueta(filas[0] || {}))}</span>${partes ? partes.map((p, i) => `<span class="cf-ley"><i class="cf-s${i}"></i>${esc(I18N.t(p[1]))}</span>`).join('') : ''}<span style="margin-left:auto">${esc(etiqueta(filas[filas.length - 1] || {}))}</span></div>`;
}
/** Una barra horizontal con su número y su porcentaje (activación, origen). */
const filaBarra = (txt, n, de, extra = '') => `<div class="cf-fila"><span class="cf-fila-t">${esc(txt)}</span>
  <span class="cf-fila-b"><i style="width:${de ? Math.min(100, (100 * n) / de) : 0}%"></i></span>
  <b>${fmtNum(n)}</b><span class="muted small">${pct(n, de)}</span>${extra}</div>`;
const csvBtn = (id, que = '') => `<button class="btn sm ghost" type="button" data-csv="${id}">${ms('download')} CSV${que ? ` <span>${esc(I18N.t(que))}</span>` : ''}</button>`;

// «Saber dónde se atascan» (migración 20261281700000 de la app): cuántos
// negocios de cada tipo de «atascado» hay ahora. Lo mismo filtra la lista de
// Negocios (`p_stuck` de `admin_businesses_page`).
const ATASCOS = [
  ['pending_48h', 'Pendientes de verificar hace más de 48 h'],
  ['no_publication', 'Verificados hace más de 7 días sin publicar nada'],
  ['draft_only', 'Con un borrador parado y nada publicado'],
  ['no_redemption', 'Publicaron hace más de 14 días y ningún canje'],
];
const PASOS_ALTA = [
  ['verified', 'Verificados'], ['started', 'Empiezan una publicación'], ['published', 'Publican la primera'],
  ['viewed', 'Primera vista'], ['code', 'Primer código'], ['validated', 'Primer canje validado'],
];
/** La tarjeta «Alta de negocios» de Cifras: el embudo de los que se dieron de
 * alta en el periodo (negocios o entidades) y «Atascados ahora». */
function seccionAlta(fu, f) {
  const en = I18N.lang === 'en';
  const cab = `<div class="page-head cf-cab"><h2 id="cfAlta">Alta de negocios</h2><span class="spacer"></span>
      ${fu ? `<div class="chart-tabs" id="cfAltaTipo" role="group" aria-label="${esc(I18N.t('Tipo'))}">${[['business', 'Negocios'], ['entity', 'Entidades']].map(([k, t]) => `<button type="button" data-k="${k}" class="${f.alta === k ? 'on' : ''}" aria-pressed="${f.alta === k}">${t}</button>`).join('')}</div>${csvBtn('alta')}` : ''}</div>`;
  if (!fu) return `${cab}<p class="err">${esc(en ? 'It could not be loaded. Reload the page to try again.' : 'No se ha podido cargar. Recarga la página para volver a intentarlo.')}</p>`;
  const k = fu[f.alta] || {};
  const st = k.steps || {};
  const total = k.total || 0;
  const ent = f.alta === 'entity';
  const de = en
    ? `Of the ${fmtNum(total)} ${ent ? 'organisations' : 'businesses'} that joined in the period (${fmtNum(k.pending)} still pending verification, ${fmtNum(k.rejected)} rejected):`
    : `De ${total === 1 ? (ent ? 'la entidad que se dio' : 'el negocio que se dio') : `${ent ? 'las' : 'los'} ${fmtNum(total)} ${ent ? 'entidades que se dieron' : 'negocios que se dieron'}`} de alta en el periodo (${fmtNum(k.pending)} sin verificar aún, ${fmtNum(k.rejected)} ${k.rejected === 1 ? 'rechazado' : 'rechazados'}):`;
  const at = fu.stuck || {};
  return `${cab}
      <p class="muted small" style="margin:0 0 10px">${esc(de)}</p>
      ${table({
    cols: [
      { h: 'Paso', r: (x) => `<b>${esc(I18N.t(x[1]))}</b>` },
      { h: ent ? 'Entidades' : 'Negocios', num: true, r: (x) => fmtNum((st[x[0]] || {}).n || 0) },
      { h: '%', num: true, r: (x) => `<span class="cf-pct"><i style="width:${total ? Math.min(100, (100 * ((st[x[0]] || {}).n || 0)) / total) : 0}%"></i></span>${pct((st[x[0]] || {}).n || 0, total)}` },
      { h: 'En 24 h', num: true, r: (x) => pct((st[x[0]] || {}).d1 || 0, total) },
      { h: 'En 7 días', num: true, r: (x) => pct((st[x[0]] || {}).d7 || 0, total) },
      { h: 'Tiempo (mediana)', num: true, r: (x) => horasTxt((st[x[0]] || {}).median_hours) },
    ],
    rows: PASOS_ALTA,
  })}
      <p class="muted small" style="margin:8px 0 0">${esc(en ? 'Times count from the sign-up. Review-only businesses are left out.' : 'Los tiempos se cuentan desde el alta. Sin los negocios de revisión.')}</p>
      ${(k.weeks || []).length > 1 ? `<details class="cf-mas"><summary>${esc(I18N.t('Por semana de alta'))}</summary>${table({
    cols: [
      { h: 'Semana', r: (x) => diaCorto(x.week) },
      { h: 'Altas', num: true, r: (x) => fmtNum(x.total) },
      { h: 'Verificados', num: true, r: (x) => pct(x.verified, x.total) },
      { h: 'Publican la primera', num: true, r: (x) => pct(x.published, x.total) },
      { h: 'Primer canje validado', num: true, r: (x) => pct(x.validated, x.total) },
    ],
    rows: k.weeks.slice().reverse(),
  })}</details>` : ''}
      <h3 class="cf-h3">Atascados ahora</h3>
      <p class="muted small" style="margin:0 0 8px">${esc(en ? 'Today, in every city and whatever the dates above: businesses and organisations that are active. Open one to see the list.' : 'Hoy, en todas las ciudades y sin mirar las fechas de arriba: negocios y entidades activos. Pulsa uno para ver la lista.')}</p>
      <div class="kpis">${ATASCOS.map(([key, t]) => `<a class="kpi" href="/negocios?stuck=${key}"><b>${fmtNum(at[key] || 0)}</b><span>${esc(I18N.t(t))}</span></a>`).join('')}</div>`;
}

PAGES.cifras = async (v) => {
  const en = I18N.lang === 'en';
  const hoy = diaMadridISO();
  const p = params();
  const f = {
    desde: /^\d{4}-\d{2}-\d{2}$/.test(p.desde || '') ? p.desde : diaMadridISO(-29),
    hasta: /^\d{4}-\d{2}-\d{2}$/.test(p.hasta || '') ? p.hasta : hoy,
    ciudad: p.ciudad || '',
    serie: ['day', 'week', 'month'].includes(p.serie) ? p.serie : 'week',
    ret: p.ret === 'month' ? 'month' : 'week',
    alta: p.alta === 'entity' ? 'entity' : 'business',
  };
  if (f.desde > f.hasta) f.desde = f.hasta;
  const escribe = () => ponUrl('cifras', {
    desde: f.desde === diaMadridISO(-29) ? null : f.desde,
    hasta: f.hasta === hoy ? null : f.hasta,
    ciudad: f.ciudad || null,
    serie: f.serie === 'week' ? null : f.serie,
    ret: f.ret === 'week' ? null : f.ret,
    alta: f.alta === 'business' ? null : f.alta,
  });
  escribe();
  const args = { p_from: f.desde, p_to: f.hasta, p_city: f.ciudad || null };
  const [ciudades, s, a, r, pl, b, o, fu] = await Promise.all([
    rpc('admin_stats_cities'),
    rpc('admin_stats_signups', args),
    rpc('admin_stats_activation', args),
    rpc('admin_stats_retention', { p_period: f.ret, p_from: null, p_to: f.hasta, p_city: f.ciudad || null }),
    rpc('admin_stats_places', args),
    rpc('admin_stats_businesses', args),
    rpc('admin_stats_sources', args),
    // Embudo del alta: si falla, el resto de Cifras sigue igual (y la
    // tarjeta lo dice).
    rpc('admin_stats_business_funnel', args).catch((e) => { if (e?.obsoleta) throw e; return null; }),
  ]);
  const rapidos = [[7, '7 días'], [30, '30 días'], [90, '90 días'], [365, '12 meses']];
  const rapidoOn = (n) => f.hasta === hoy && f.desde === diaMadridISO(-(n - 1));
  const etSerie = { day: (x) => diaCorto(x.d), week: (x) => (en ? `Week of ${diaCorto(x.d)}` : `Semana del ${diaCorto(x.d)}`), month: (x) => mesCorto(x.d) };
  const pasos = [...(fu ? [['confirmed', 'Confirman el correo'], ['viewed', 'Ven una publicación']] : []),
    ['code', 'Sacan su primer código'], ['validated', 'Validan su primer canje'], ['saved', 'Guardan o añaden a favoritos']];
  const st = a.steps || {};
  const colsRet = f.ret === 'month' ? [1, 2, 3, 6, 12] : [1, 2, 3, 4, 6, 8, 12];
  const cohortes = (r.cohorts || []).filter((c) => c.size > 0);
  const ahoraPeriodo = (c, k) => c.back[k + 1] === null || c.back[k + 1] === undefined;
  const origenTotal = ORIGENES.reduce((x, [k]) => x + ((o.totals || {})[k] || 0), 0);
  const zonas = (pl.zones || []).slice(0, 40);
  const traenTotal = (b.top || []).reduce((x, t) => x + (t.brought_cents || 0), 0);

  v.innerHTML = `
    <div class="page-head"><h1>Cifras</h1></div>
    <form class="card cf-filtros toolbar" id="cfFiltros" aria-label="${esc(I18N.t('Filtros'))}">
      <label class="f"><span>Desde</span><input type="date" name="desde" value="${esc(f.desde)}" max="${esc(hoy)}"></label>
      <label class="f"><span>Hasta</span><input type="date" name="hasta" value="${esc(f.hasta)}" max="${esc(hoy)}"></label>
      <label class="f"><span>Ciudad</span><select name="ciudad"><option value="">Todas</option>${(ciudades || []).map((c) => `<option value="${esc(c.city)}" ${c.city === f.ciudad ? 'selected' : ''}>${esc(c.city)} (${fmtNum(c.businesses)})</option>`).join('')}</select></label>
      <div class="chart-tabs cf-rapidos" role="group" aria-label="${esc(I18N.t('Periodo'))}">${rapidos.map(([n, t]) => `<button type="button" data-dias="${n}" class="${rapidoOn(n) ? 'on' : ''}" aria-pressed="${rapidoOn(n)}">${t}</button>`).join('')}</div>
      <button class="btn primary" type="submit">Aplicar</button>
    </form>
    ${helpBox('¿Qué miro aquí?', en
    ? '<p>Everything is aggregated: no person appears here. Dates are Madrid time. The <b>city</b> of a person is the one of the nearest business to their last location (if they allowed it) or of the first business they used; of a business, the one on its page.</p><p><b>Activation</b> follows the people who signed up in the period (not business accounts). <b>Retention</b>: of those who signed up in a week (or month), how many came back 1, 2, 4… weeks later (they opened the app or the website). Before 6 October 2026 coming back is counted from what they did (codes, saves, favourites, views). <b>Zone</b>: the postcode if the address has one; if not, a cell of about 1 km.</p><p>Visits from promoters, the venue QR code and the TV are counted from 6 October 2026.</p>'
    : '<p>Todo agregado: aquí no sale ninguna persona. Fechas en hora de Madrid. La <b>ciudad</b> de una persona es la del negocio más cercano a su última ubicación (si dio permiso) o la del primer negocio que usó; la de un negocio, la de su ficha.</p><p><b>Activación</b> sigue a las personas que se registraron en el periodo (sin cuentas de negocio). <b>Retención</b>: de los que se registraron una semana (o un mes), cuántos volvieron 1, 2, 4… semanas después (abrieron la app o la web). Antes del 6 de octubre de 2026 la vuelta se cuenta por lo que hicieron (códigos, guardadas, favoritos, vistas). <b>Zona</b>: el código postal si la dirección lo lleva; si no, una celda de alrededor de 1 km.</p><p>Las visitas desde RRPP, el QR del local y la tele se cuentan desde el 6 de octubre de 2026.</p>')}

    <section class="card" aria-labelledby="cfReg">
      <div class="page-head cf-cab"><h2 id="cfReg">Registros</h2><span class="spacer"></span>
        <div class="chart-tabs" id="cfSerie" role="group" aria-label="${esc(I18N.t('Agrupar por'))}">${[['day', 'Día'], ['week', 'Semana'], ['month', 'Mes']].map(([k, t]) => `<button type="button" data-k="${k}" class="${f.serie === k ? 'on' : ''}" aria-pressed="${f.serie === k}">${t}</button>`).join('')}</div>${csvBtn('registros')}</div>
      <div class="kpis">${[[s.total, 'registros'], [s.people, 'personas'], [s.businesses, 'cuentas de negocio']].map(([n, t]) => `<div class="kpi"><b>${fmtNum(n)}</b><span>${esc(I18N.t(t))}</span></div>`).join('')}</div>
      <div id="cfSerieChart">${barrasCifras(s[f.serie] || [], { partes: [['people', 'Personas'], ['businesses', 'Cuentas de negocio']], etiqueta: etSerie[f.serie], ariaLabel: I18N.t('Registros') })}</div>
      ${!f.ciudad && (s.by_city || []).length ? `<h3 class="cf-h3">Personas por ciudad</h3><div class="cf-filas">${s.by_city.slice(0, 12).map((c) => filaBarra(c.city || I18N.t('Sin ciudad'), c.n, s.people)).join('')}</div>` : ''}
    </section>

    <section class="card" aria-labelledby="cfAct">
      <div class="page-head cf-cab"><h2 id="cfAct">Activación</h2><span class="spacer"></span>${csvBtn('activacion')}</div>
      <p class="muted small" style="margin:0 0 10px">${esc(en ? `Of the ${fmtNum(a.people)} people who signed up in the period:` : `De las ${fmtNum(a.people)} personas que se registraron en el periodo:`)}</p>
      ${table({
    cols: [
      { h: 'Paso', r: (x) => `<b>${esc(I18N.t(x[1]))}</b>` },
      { h: 'Personas', num: true, r: (x) => fmtNum((st[x[0]] || {}).n || 0) },
      { h: '%', num: true, r: (x) => `<span class="cf-pct"><i style="width:${a.people ? Math.min(100, (100 * ((st[x[0]] || {}).n || 0)) / a.people) : 0}%"></i></span>${pct((st[x[0]] || {}).n || 0, a.people)}` },
      { h: 'En 24 h', num: true, r: (x) => pct((st[x[0]] || {}).d1 || 0, a.people) },
      { h: 'En 7 días', num: true, r: (x) => pct((st[x[0]] || {}).d7 || 0, a.people) },
      { h: 'Tiempo (mediana)', num: true, r: (x) => horasTxt((st[x[0]] || {}).median_hours) },
    ],
    rows: pasos,
  })}
      ${(a.weeks || []).length > 1 ? `<details class="cf-mas"><summary>${esc(I18N.t('Por semana de registro'))}</summary>${table({
    cols: [
      { h: 'Semana', r: (x) => diaCorto(x.week) },
      { h: 'Personas', num: true, r: (x) => fmtNum(x.people) },
      ...(fu ? [{ h: 'Confirman el correo', num: true, r: (x) => pct(x.confirmed, x.people) },
        { h: 'Ven una publicación', num: true, r: (x) => pct(x.viewed, x.people) }] : []),
      { h: 'Primer código', num: true, r: (x) => pct(x.code, x.people) },
      { h: 'Primer canje', num: true, r: (x) => pct(x.validated, x.people) },
      { h: 'Guardan o favoritos', num: true, r: (x) => pct(x.saved, x.people) },
    ],
    rows: a.weeks.slice().reverse(),
  })}</details>` : ''}
    </section>

    <section class="card" aria-labelledby="cfRet">
      <div class="page-head cf-cab"><h2 id="cfRet">Retención</h2><span class="spacer"></span>
        <div class="chart-tabs" id="cfRetTabs" role="group" aria-label="${esc(I18N.t('Cohortes'))}">${[['week', 'Semanas'], ['month', 'Meses']].map(([k, t]) => `<button type="button" data-k="${k}" class="${f.ret === k ? 'on' : ''}" aria-pressed="${f.ret === k}">${t}</button>`).join('')}</div>${csvBtn('retencion')}</div>
      <p class="muted small" style="margin:0 0 10px">${esc(f.ret === 'month'
    ? (en ? 'Of those who signed up each month, the share who came back 1, 2, 3… months later. Up to the end date.' : 'De los que se registraron cada mes, qué parte volvió 1, 2, 3… meses después. Hasta la fecha final.')
    : (en ? 'Of those who signed up each week, the share who came back 1, 2, 3… weeks later. The last 12 weeks up to the end date.' : 'De los que se registraron cada semana, qué parte volvió 1, 2, 3… semanas después. Las 12 últimas semanas hasta la fecha final.'))}</p>
      ${cohortes.length ? `<div class="tbl-wrap"><table class="tbl cf-cohortes"><thead><tr><th>${esc(I18N.t(f.ret === 'month' ? 'Mes' : 'Semana'))}</th><th class="num">${esc(I18N.t('Registros'))}</th>${colsRet.map((k) => `<th class="num">+${k}</th>`).join('')}</tr></thead><tbody>
        ${cohortes.map((c) => `<tr><td>${esc(f.ret === 'month' ? mesCorto(c.cohort) : diaCorto(c.cohort))}</td><td class="num">${fmtNum(c.size)}</td>${colsRet.map((k) => {
    const n = c.back[k];
    if (n === null || n === undefined) return '<td class="num cf-cel vacia" aria-label="—"></td>';
    const x = c.size ? Math.min(1, n / c.size) : 0;
    const curso = ahoraPeriodo(c, k);
    return `<td class="num cf-cel${x >= 0.5 ? ' fuerte' : ''}" style="--x:${x.toFixed(3)}" title="${esc(`${fmtNum(n)} / ${fmtNum(c.size)}${curso ? ` · ${I18N.t('en curso')}` : ''}`)}"><span>${pct(n, c.size)}</span>${curso ? '<sup>*</sup>' : ''}</td>`;
  }).join('')}</tr>`).join('')}
      </tbody></table></div><p class="muted small" style="margin:8px 0 0">${esc(I18N.t('* periodo en curso: aún puede subir.'))}</p>` : `<div class="tbl-wrap"><div class="empty">${esc(I18N.t('Nadie se registró en estas fechas.'))}</div></div>`}
    </section>

    <section class="card" aria-labelledby="cfDonde">
      <div class="page-head cf-cab"><h2 id="cfDonde">Dónde</h2><span class="spacer"></span>${csvBtn('ciudades', 'por ciudad')} ${csvBtn('zonas', 'por zona')}</div>
      ${table({
    cols: [
      { h: 'Ciudad', r: (c) => `<a class="link" href="/cifras?${qs({ desde: f.desde, hasta: f.hasta, ciudad: c.city })}"><b>${esc(c.city)}</b></a>` },
      { h: 'Negocios', num: true, r: (c) => `${fmtNum(c.businesses)} <span class="muted small">(${fmtNum(c.verified)})</span>` },
      { h: 'Vistas', num: true, r: (c) => fmtNum(c.vistas) },
      { h: 'Códigos', num: true, r: (c) => fmtNum(c.codigos) },
      { h: 'Canjes', num: true, r: (c) => fmtNum(c.canjes) },
      { h: 'Canjes por cada 100 vistas', num: true, r: (c) => (c.vistas ? (Math.round((1000 * c.canjes) / c.vistas) / 10).toLocaleString(LOC()) : '—') },
      { h: 'Visitas con origen', num: true, r: (c) => fmtNum(c.visitas) },
    ],
    rows: pl.cities || [],
    empty: 'Ninguna ciudad con negocios.',
  })}
      <h3 class="cf-h3">${esc(I18N.t(f.ciudad ? 'Por zona' : 'Por zona (todas las ciudades)'))}</h3>
      ${table({
    cols: [
      { h: 'Zona', r: (z) => zonaTxt2(z.zone) },
      ...(f.ciudad ? [] : [{ h: 'Ciudad', r: (z) => esc(z.city) }]),
      { h: 'Negocios', num: true, r: (z) => fmtNum(z.businesses) },
      { h: 'Vistas', num: true, r: (z) => fmtNum(z.vistas) },
      { h: 'Códigos', num: true, r: (z) => fmtNum(z.codigos) },
      { h: 'Canjes', num: true, r: (z) => fmtNum(z.canjes) },
      { h: 'Visitas con origen', num: true, r: (z) => fmtNum(z.visitas) },
    ],
    rows: zonas,
    empty: 'Sin zonas.',
  })}
      ${(pl.zones || []).length > zonas.length ? `<p class="muted small">${esc(en ? `The ${zonas.length} with the most redemptions; all of them in the CSV.` : `Las ${zonas.length} con más canjes; todas, en el CSV.`)}</p>` : ''}
    </section>

    <section class="card" aria-labelledby="cfAlta" id="cfAltaSec">${seccionAlta(fu, f)}</section>

    <section class="card" aria-labelledby="cfNeg">
      <div class="page-head cf-cab"><h2 id="cfNeg">Negocios</h2><span class="spacer"></span>${csvBtn('negocios', 'por semana')} ${csvBtn('traen', 'los que más traen')}</div>
      <div class="kpis">${[
    [b.new, 'altas en el periodo'], [b.verified, 'verificados en el periodo'], [b.verified_total, 'verificados en total'],
    [b.active_30d, en ? `active (published in the 30 days up to ${diaCorto(f.hasta)})` : `activos (publicaron en los 30 días hasta el ${diaCorto(f.hasta)})`],
  ].map(([n, t]) => `<div class="kpi"><b>${fmtNum(n)}</b><span>${esc(I18N.t(t))}</span></div>`).join('')}</div>
      <h3 class="cf-h3">Publicaciones por semana</h3>
      ${barrasCifras(b.weeks || [], { valor: 'publications', etiqueta: (x) => (x.week ? (en ? `Week of ${diaCorto(x.week)}` : `Semana del ${diaCorto(x.week)}`) : ''), ariaLabel: I18N.t('Publicaciones por semana'), detalle: (x) => (en ? `${fmtNum(x.publishing)} businesses published, ${fmtNum(x.new)} joined` : `publicaron ${fmtNum(x.publishing)} negocios, ${fmtNum(x.new)} altas`) })}
      <p class="muted small" style="margin:6px 0 0">${esc(en ? 'Hover over a bar to see how many businesses published that week.' : 'Pasa por encima de una barra para ver cuántos negocios publicaron esa semana.')}</p>
      <h3 class="cf-h3">Los que más traen</h3>
      <p class="muted small" style="margin:0 0 8px">${esc(en ? 'What Klendar brought them in the period: the receipt if it was entered, otherwise price × places. Always “at least”.' : 'Lo que les ha traído Klendar en el periodo: el ticket si se apuntó y, si no, precio × plazas. Siempre «al menos».')}</p>
      ${table({
    cols: [
      { h: 'Negocio', r: (t) => `<a class="link" href="/negocios/${esc(t.id)}"><b>${esc(t.name)}</b></a><span class="sub">${esc(t.city || '')}</span>` },
      { h: 'Al menos', num: true, r: (t) => `<b>${fmtMoney(t.brought_cents)}</b>` },
      { h: 'Canjes', num: true, r: (t) => fmtNum(t.redemptions) },
      { h: 'Con ticket', num: true, r: (t) => fmtNum(t.with_ticket) },
      { h: 'Del total', num: true, r: (t) => pct(t.brought_cents, traenTotal) },
    ],
    rows: b.top || [],
    empty: 'Ningún canje validado en estas fechas.',
  })}
    </section>

    <section class="card" aria-labelledby="cfOri">
      <div class="page-head cf-cab"><h2 id="cfOri">Origen de las visitas</h2><span class="spacer"></span>${csvBtn('origen')}</div>
      <div class="cf-filas">${ORIGENES.map(([k, t]) => filaBarra(I18N.t(t), (o.totals || {})[k] || 0, origenTotal)).join('')}</div>
      <p class="muted small" style="margin:10px 0 0">${esc(en
    ? `${fmtNum(origenTotal)} ${origenTotal === 1 ? 'visit' : 'visits'} with a known origin, out of ${fmtNum(o.views)} publication views in the period. Through promoters: ${fmtNum(o.rrpp_codes)} codes and ${fmtNum(o.rrpp_redemptions)} redemptions.`
    : `${fmtNum(origenTotal)} ${origenTotal === 1 ? 'visita' : 'visitas'} con origen conocido, de ${fmtNum(o.views)} vistas de publicaciones en el periodo. Por RRPP: ${fmtNum(o.rrpp_codes)} códigos y ${fmtNum(o.rrpp_redemptions)} canjes.`)}</p>
      ${(o.weeks || []).length > 1 ? `<details class="cf-mas"><summary>${esc(I18N.t('Por semana'))}</summary>${table({
    cols: [{ h: 'Semana', r: (x) => diaCorto(x.week) }, ...ORIGENES.map(([k, t]) => ({ h: t, num: true, r: (x) => fmtNum((x.refs || {})[k] || 0) }))],
    rows: o.weeks.slice().reverse(),
  })}</details>` : ''}
    </section>`;

  // Filtros: aplicar, atajos de periodo.
  const form = $('#cfFiltros', v);
  const recarga = () => { escribe(); route(); };
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    f.desde = d.desde || f.desde; f.hasta = d.hasta || f.hasta; f.ciudad = d.ciudad || '';
    if (f.desde > f.hasta) [f.desde, f.hasta] = [f.hasta, f.desde];
    recarga();
  };
  $$('[data-dias]', form).forEach((btn) => { btn.onclick = () => { f.hasta = hoy; f.desde = diaMadridISO(-(Number(btn.dataset.dias) - 1)); f.ciudad = form.elements.ciudad.value; recarga(); }; });
  $('#cfSerie', v).onclick = (e) => {
    const btn = e.target.closest('button'); if (!btn) return;
    f.serie = btn.dataset.k; escribe();
    $$('#cfSerie button', v).forEach((x) => { x.classList.toggle('on', x === btn); x.setAttribute('aria-pressed', String(x === btn)); });
    $('#cfSerieChart', v).innerHTML = barrasCifras(s[f.serie] || [], { partes: [['people', 'Personas'], ['businesses', 'Cuentas de negocio']], etiqueta: etSerie[f.serie], ariaLabel: I18N.t('Registros') });
    I18N.translate($('#cfSerieChart', v));
  };
  $('#cfRetTabs', v).onclick = (e) => { const btn = e.target.closest('button'); if (!btn || btn.dataset.k === f.ret) return; f.ret = btn.dataset.k; recarga(); };
  // Negocios o entidades en «Alta de negocios»: solo se repinta esa tarjeta.
  const activaAlta2 = () => {
    const tabs = $('#cfAltaTipo', v);
    if (!tabs) return;
    tabs.onclick = (e) => {
      const btn = e.target.closest('button'); if (!btn || btn.dataset.k === f.alta) return;
      f.alta = btn.dataset.k; escribe();
      $('#cfAltaSec', v).innerHTML = seccionAlta(fu, f);
      I18N.translate($('#cfAltaSec', v));
      activaAlta2();
      $('[data-csv="alta"]', v).onclick = () => CSV.alta();
    };
  };
  activaAlta2();

  // CSV de cada bloque, con el periodo y la ciudad en el nombre.
  const sufijo = `${f.desde}_${f.hasta}${f.ciudad ? `-${f.ciudad.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : ''}`;
  const CSV = {
    registros: () => downloadCsv(`cifras-registros-${f.serie}-${sufijo}`, s[f.serie] || [], [['d', 'Desde'], ['people', 'Personas'], ['businesses', 'Cuentas de negocio']]),
    activacion: () => downloadCsv(`cifras-activacion-${sufijo}`, (a.weeks || []), [['week', 'Semana'], ['people', 'Personas'], ...(fu ? [['confirmed', 'Confirman el correo'], ['viewed', 'Ven una publicación']] : []), ['code', 'Primer código'], ['validated', 'Primer canje'], ['saved', 'Guardan o favoritos']]),
    alta: () => downloadCsv(`cifras-alta-${f.alta === 'entity' ? 'entidades' : 'negocios'}-${sufijo}`, ((fu || {})[f.alta] || {}).weeks || [], [['week', 'Semana'], ['total', 'Altas'], ['verified', 'Verificados'], ['published', 'Publican la primera'], ['validated', 'Primer canje validado']]),
    retencion: () => downloadCsv(`cifras-retencion-${f.ret}-${sufijo}`, cohortes, [['cohort', f.ret === 'month' ? 'Mes' : 'Semana'], ['size', 'Registros'], ...Array.from({ length: 13 }, (_, k) => [(c) => c.back[k], `+${k}`])]),
    ciudades: () => downloadCsv(`cifras-ciudades-${sufijo}`, pl.cities || [], [['city', 'Ciudad'], ['businesses', 'Negocios'], ['verified', 'Verificados'], ['vistas', 'Vistas'], ['codigos', 'Códigos'], ['canjes', 'Canjes'], ['visitas', 'Visitas con origen']]),
    zonas: () => downloadCsv(`cifras-zonas-${sufijo}`, pl.zones || [], [['city', 'Ciudad'], [(z) => (z.zone || '').replace(/^cp:/, 'CP ').replace(/^g:/, '≈ '), 'Zona'], ['businesses', 'Negocios'], ['verified', 'Verificados'], ['vistas', 'Vistas'], ['codigos', 'Códigos'], ['canjes', 'Canjes'], ['visitas', 'Visitas con origen']]),
    negocios: () => downloadCsv(`cifras-negocios-semanas-${sufijo}`, b.weeks || [], [['week', 'Semana'], ['new', 'Altas'], ['publications', 'Publicaciones'], ['publishing', 'Negocios que publicaron']]),
    traen: () => downloadCsv(`cifras-los-que-mas-traen-${sufijo}`, b.top || [], [['name', 'Negocio'], ['city', 'Ciudad'], [(t) => (t.brought_cents / 100).toFixed(2), 'Al menos (€)'], ['redemptions', 'Canjes'], ['with_ticket', 'Con ticket']]),
    origen: () => downloadCsv(`cifras-origen-${sufijo}`, o.weeks || [], [['week', 'Semana'], ...ORIGENES.map(([k, t]) => [(x) => (x.refs || {})[k] || 0, t])]),
  };
  $$('[data-csv]', v).forEach((btn) => { btn.onclick = () => CSV[btn.dataset.csv](); });
};

// ── Avisos urgentes y avisos por correo (migración 20261262700000 de la app) ─
// Lo urgente que hay ahora (tareas que fallan, importaciones, denuncias
// graves, disputas de Stripe), con adónde ir; y la tarjeta para elegir
// cómo llegan los correos de administración (`app_config.admin_alerts`).
const MOTIVO_GRAVE = { child_abuse: ['abuso sexual infantil', 'child sexual abuse'], illegal: ['contenido ilegal', 'illegal content'] };
function urgenteTexto(x) {
  const en = I18N.lang === 'en';
  const i = en ? 1 : 0;
  switch (x.kind) {
    case 'cron': return [en ? `Scheduled task “${x.title}” is failing` : `La tarea programada «${x.title}» falla`, '/errores', 'schedule'];
    case 'http': return [en ? `An Edge Function answers ${x.title} to the database` : `Una Edge Function contesta ${x.title} a la base`, '/errores', 'sync_problem'];
    case 'league': return [en ? `Broadcasts: “${x.title}” isn’t importing` : `Emisiones: «${x.title}» no se importa`, '/emisiones', 'cloud_off'];
    case 'broadcasts': return [en ? `Broadcasts: the import (${x.title}) failed` : `Emisiones: la importación (${x.title}) ha fallado`, '/emisiones', 'cloud_off'];
    case 'report': {
      const motivos = String(x.detail || '').split(', ').map((m) => (MOTIVO_GRAVE[m] || [m, m])[i]).join(', ');
      const tipo = I18N.t(TIPO_DEN[x.target_type] || 'Contenido').toLowerCase();
      return [en ? `Serious report: ${tipo} for ${motivos}` : `Denuncia grave: ${tipo} por ${motivos}`,
        x.target_type && x.target_id ? `/denuncias/${x.target_type}/${x.target_id}` : '/denuncias', 'report'];
    }
    case 'free_tier': return [x.level === 'over'
      ? (en ? `Free limit reached: ${x.title}` : `Límite gratis alcanzado: ${x.title}`)
      : (en ? `${Math.round(x.pct)} % of the free limit: ${x.title}` : `Al ${Math.round(x.pct)} % del límite gratis: ${x.title}`), '/', 'speed'];
    case 'media': return [x.title === 'error'
      ? (en ? 'The photo filter can’t analyse: files held back' : 'El filtro de fotos no puede analizar: archivos retenidos')
      // P11 (A-25): lo grave ya no se rechaza solo: retenido y sin borrar hasta que decidas.
      : x.title === 'grave'
        ? (en ? 'Serious photo or video held back: you decide (it isn’t deleted)' : 'Foto o vídeo grave retenido: decides tú (no se borra)')
        : (en ? 'Photos or videos held back are waiting for you' : 'Fotos o vídeos retenidos esperan tu decisión'), '/medios', x.title === 'grave' ? 'report' : 'imagesmode'];
    case 'content': return [x.title === 'grave'
      ? (en ? 'Serious content hidden by the moderator: you decide' : 'Contenido grave oculto por el moderador: decides tú')
      // P11 (A-133): el moderador y su uso de IA, uno encendido y otro apagado.
      : x.title === 'switch'
        ? (en ? 'The moderator and its AI use aren’t both on or both off: check Settings' : 'El moderador y su uso de IA no están igual (uno encendido y otro apagado): míralo en Configuración')
      : x.title === 'lists'
        ? (en ? 'The moderator is using the word lists: the AI isn’t answering or its limit has run out' : 'El moderador está usando las listas: la IA no contesta o se ha acabado su tope')
        : (en ? 'Texts held back are waiting for you' : 'Textos retenidos esperan tu decisión'), '/medios', x.title === 'grave' ? 'report' : 'imagesmode'];
    case 'autohide': {
      const tipo = I18N.t(TIPO_DEN[x.target_type] || 'Contenido').toLowerCase();
      return [en ? `Hidden after several reports: ${tipo}` : `Oculto por denuncias: ${tipo}`,
        x.target_type && x.target_id ? `/denuncias/${x.target_type}/${x.target_id}` : '/denuncias', 'visibility_off'];
    }
    // Tope de traducciones del día de un negocio (migración 20261288900000 de la app, §4zzz-segF).
    case 'translation_cap': return [en ? `Translations: “${x.title}” has reached today’s limit` : `Traducciones: «${x.title}» ha llegado a su tope de hoy`,
      x.target_id ? `/negocios/${x.target_id}` : '/negocios', 'translate'];
    // EIPD PA-08 y PA-06 (migración 20261298900020 de la app): una tarea de
    // borrado que no va y las preguntas de salud por revisar (en la bandeja).
    case 'purge': {
      const job = String(x.key || '').replace(/^purge:/, '') || x.title;
      return [en ? `Deletion task “${job}” hasn’t run properly in 26 hours` : `La tarea de borrado «${job}» no se ha ejecutado bien en 26 horas`, '/errores', 'delete_forever'];
    }
    case 'no_show_review': {
      const n = parseInt(x.title, 10) || 1;
      return [en ? (n === 1 ? '1 no-show has been waiting for review for over 48 hours' : `${n} no-shows have been waiting for review for over 48 hours`)
        : (n === 1 ? '1 «No vino» espera revisión desde hace más de 48 horas' : `${n} «No vino» esperan revisión desde hace más de 48 horas`), '/', 'event_busy'];
    }
    case 'health_question': {
      const n = parseInt(x.title, 10) || 1;
      return [en ? (n === 1 ? '1 health question is waiting for your review' : `${n} health questions are waiting for your review`)
        : (n === 1 ? '1 pregunta de salud espera tu revisión' : `${n} preguntas de salud esperan tu revisión`), '/', 'health_and_safety'];
    }
    // P12 · A-109: contenidos denunciados sin decidir desde hace 48 h, o atrasados (72 h).
    case 'report_late': {
      const n = x.count || 1;
      const tarde = String(x.title) === '72';
      return [en
        ? `${n} reported ${n === 1 ? 'item has' : 'items have'} been waiting over ${tarde ? '72' : '48'} hours for a decision${tarde ? ' (late)' : ''}`
        : `${n} ${n === 1 ? 'contenido denunciado lleva' : 'contenidos denunciados llevan'} más de ${tarde ? '72' : '48'} horas sin decidir${tarde ? ' (atrasado)' : ''}`, '/denuncias', 'schedule'];
    }
    case 'dispute': return [en ? `Stripe: payment dispute or return${x.livemode === false ? ' (test)' : ''}` : `Stripe: disputa o devolución de un cobro${x.livemode === false ? ' (pruebas)' : ''}`, '/planes', 'gavel'];
    // P13 · A-113, A-111 y A-114 (migraciones 20261299802100 y …2120 de la app).
    case 'cron_paused': {
      const job = String(x.key || '').replace(/^cron_paused:/, '') || x.title;
      return [en ? `Scheduled task “${job}” is paused` : `La tarea «${job}» está pausada`, '/errores', 'pause_circle'];
    }
    case 'cron_error': return [en ? `Task “${x.title}” catches an error and carries on` : `La tarea «${x.title}» atrapa un error y sigue`, '/errores', 'bug_report'];
    case 'mail': return [en ? 'An email with a deadline hasn’t gone out in 3 days: write by hand if needed' : x.title, '/', 'mail'];
    case 'backup': return [en ? 'Weekly backup: none in 8 days, or the last one is untested' : x.title, '/', 'backup'];
    default: return [x.title, '/', 'warning'];
  }
}
function tarjetaUrgentes(urg) {
  if (!urg?.length) return '';
  const en = I18N.lang === 'en';
  const correoOn = ATT?.alerts?.config?.email !== false && ATT?.alerts?.config?.urgent !== false;
  const estado = (x) => (x.alerted_at && !x.due
    ? (en ? `emailed ${ago(x.alerted_at)}` : `avisado por correo ${ago(x.alerted_at)}`)
    : correoOn ? (en ? 'goes in the next email' : 'va en el próximo correo') : (en ? 'email alerts are off' : 'los avisos por correo están apagados'));
  const filas = urg.slice(0, 8).map((x) => {
    const [t, href, icono] = urgenteTexto(x);
    const veces = x.count > 1 ? (x.kind === 'report' ? (en ? `${fmtNum(x.count)} reports` : `${fmtNum(x.count)} denuncias`) : (en ? `${fmtNum(x.count)} times` : `${fmtNum(x.count)} veces`)) : '';
    const detalle = x.detail && x.kind !== 'report' ? `<div class="meta mono small" style="word-break:break-word">${esc(String(x.detail).slice(0, 200))}</div>` : '';
    return `<a class="item den-mini" href="${esc(href)}"><div class="ph">${ms(icono)}</div><div style="min-width:0">
        <h3>${esc(t)}</h3>
        <div class="meta">${[veces, x.at ? ago(x.at) : '', estado(x)].filter(Boolean).map(esc).join(' · ')}</div>${detalle}
      </div></a>`;
  }).join('');
  const mas = urg.length > 8 ? `<p class="muted small" style="margin:6px 0 0">${en ? `…and ${urg.length - 8} more.` : `…y ${urg.length - 8} más.`}</p>` : '';
  return `<div class="card den-resumen avisos-urgentes"><h2>${ms('warning')} ${en ? 'Needs a look now' : 'Para mirar ya'}</h2>
    <p class="muted" style="margin:0 0 10px">${en ? 'Something has failed or needs a quick decision. Each one is also emailed, at most once a day while it keeps happening.' : 'Algo ha fallado o necesita una decisión rápida. Cada cosa llega también por correo, como mucho una vez al día mientras siga pasando.'}</p>
    ${filas}${mas}</div>`;
}
// Las direcciones de los avisos: una lista desde la migración 20261262800000
// de la app (hasta 5); la base de antes guarda un texto con una.
const MAX_DIR_AVISOS = 5;
const dirsAvisos = (to) => [...new Set((Array.isArray(to) ? to : [to ?? ''])
  .flatMap((x) => (typeof x === 'string' ? x.split(/[\s,;]+/) : []))
  .map((x) => x.trim().toLowerCase()).filter(Boolean))];
function tarjetaAvisosCorreo(al) {
  const en = I18N.lang === 'en';
  const lis = [
    en ? '<b>Notification on the admin account</b> (the bell in the app and in Your account, and a push if that account has the app with notifications on): business or organisation to verify, “Is this your business?” claim, report, publication or text under review, customer message, subscription cancellation, bug reported from the app, possible duplicate, a verified business that changes.' : '<b>Notificación en la cuenta de administración</b> (la campana de la app y de «Tu cuenta», y push si esa cuenta tiene la app con avisos): negocio o entidad por verificar, reclamación «¿Es tu negocio?», denuncia, publicación o texto en revisión, mensaje a clientes, cancelación de suscripción, fallo enviado desde la app, posible duplicado, un negocio verificado que cambia.',
    en ? '<b>Website errors</b>: their own email (Website errors → Email alert).' : '<b>Errores de la web</b>: su propio correo (Errores de la web → Aviso por correo).',
    en ? '<b>Public holidays</b>: an email on 1 October and every week while something is missing (<code>app_config.holidays</code>).' : '<b>Festivos</b>: un correo el 1 de octubre y cada semana mientras falte algo (<code>app_config.holidays</code>).',
    en ? '<b>Website or database down</b> (<code>/salud</code>): UptimeRobot emails dev@klendar.app; a database that is down can’t send anything itself.' : '<b>La web o la base caídas</b> (<code>/salud</code>): UptimeRobot escribe a dev@klendar.app; una base caída no puede avisar de sí misma.',
    en ? '<b>Stripe and Cloudflare</b> also email their account address (disputes, webhook failures, CPU limit).' : '<b>Stripe y Cloudflare</b> avisan además a la dirección de su cuenta (disputas, fallos del webhook, límite de CPU).',
  ];
  const otros = `<ul class="small" style="margin:6px 0 0;padding-left:18px">${lis.map((l) => `<li>${l}</li>`).join('')}</ul>`;
  const masInfo = `<details style="margin-top:12px"><summary class="small" style="cursor:pointer">${en ? 'What else alerts you, and how' : 'Qué más avisa y por dónde'}</summary>${otros}</details>`;
  const titulo = `<h2>${ms('mail')} ${en ? 'Email alerts' : 'Avisos por correo'}</h2>`;
  if (!al) {
    return `<div class="card" id="avisosCorreo">${titulo}
      <p class="err small" style="margin:0">${en ? 'They could not be loaded (and neither could “Look at now”, above). Reload the page to try again.' : 'No se han podido cargar (ni «Para mirar ya», arriba). Recarga la página para volver a intentarlo.'}</p>${masInfo}</div>`;
  }
  const c = al.config || {};
  const fallo = al.last_failed && (!al.last_urgent || al.last_failed > al.last_urgent) && (!al.last_daily || al.last_failed > al.last_daily);
  const horas = Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${Number(c.daily_hour ?? 8) === h ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('');
  const nunca = en ? 'never' : 'nunca';
  const dirs = dirsAvisos(c.to);
  const para = dirs.map((d) => `<b>${esc(d)}</b>`).join(', ');
  const intro = en
    ? `To ${para}: what’s urgent as soon as it happens (a scheduled task or an import failing, a serious report, a Stripe dispute; at most one email every ${fmtNum(c.every_minutes ?? 30)} min and ${fmtNum(c.per_day ?? 6)} a day, and each thing once a day) and a <b>summary every morning</b> with what’s waiting, what’s new and what failed. If there’s nothing, no email.`
    : `A ${para}: lo urgente en cuanto pasa (una tarea o una importación que falla, una denuncia grave, una disputa de Stripe; como mucho un correo cada ${fmtNum(c.every_minutes ?? 30)} min y ${fmtNum(c.per_day ?? 6)} al día, y cada cosa una vez al día) y un <b>resumen cada mañana</b> con lo pendiente, lo nuevo y lo que ha fallado. Si no hay nada, no sale.`;
  const ultimos = en
    ? `Last urgent: <b>${al.last_urgent ? ago(al.last_urgent) : nunca}</b> · last summary: <b>${al.last_daily ? ago(al.last_daily) : nunca}</b> · sent in 7 days: <b>${fmtNum(al.sent_7d || 0)}</b>`
    : `Último urgente: <b>${al.last_urgent ? ago(al.last_urgent) : nunca}</b> · último resumen: <b>${al.last_daily ? ago(al.last_daily) : nunca}</b> · enviados en 7 días: <b>${fmtNum(al.sent_7d || 0)}</b>`;
  const aviso = fallo ? `<br><span class="tag bad">${en ? 'The last one failed' : 'El último falló'}</span> <span class="muted">${ago(al.last_failed)} · ${en ? 'it is retried every 10 minutes; check RESEND_API_KEY and the admin-alerts function.' : 'se reintenta cada 10 minutos; mira RESEND_API_KEY y la función admin-alerts.'}</span>` : '';
  return `<div class="card" id="avisosCorreo">${titulo}
    <p class="muted small" style="margin:0 0 10px">${intro}</p>
    <p class="small" style="margin:0 0 10px">${ultimos}${aviso}</p>
    <form id="aacf" style="display:grid;gap:10px">
      <label class="f" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="email" ${c.email !== false ? 'checked' : ''}><span>${en ? 'Send admin alerts by email' : 'Mandar los avisos de administración por correo'}</span></label>
      <label class="f"><span>${en ? 'Addresses' : 'Direcciones'}</span><textarea name="to" rows="${Math.min(Math.max(dirs.length, 2), MAX_DIR_AVISOS)}" required autocomplete="off" spellcheck="false" style="resize:vertical">${esc(dirs.join('\n'))}</textarea>
        <span class="muted small">${en ? `Up to ${MAX_DIR_AVISOS}, separated by commas or one per line. Each one gets its own email; the limits are per alert, not per address.` : `Hasta ${MAX_DIR_AVISOS}, separadas por comas o una por línea. Cada una recibe su correo; los topes son por aviso, no por dirección.`}</span></label>
      <div class="grid3" style="gap:10px">
        <label class="f" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="urgent" ${c.urgent !== false ? 'checked' : ''}><span>${en ? 'Urgent, as it happens' : 'Lo urgente, en cuanto pasa'}</span></label>
        <label class="f" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="daily" ${c.daily !== false ? 'checked' : ''}><span>${en ? 'A summary every morning' : 'Un resumen cada mañana'}</span></label>
        <label class="f"><span>${en ? 'Summary time (Madrid)' : 'Hora del resumen (Madrid)'}</span><select name="hour">${horas}</select></label>
      </div>
      <div><button class="btn sm">${en ? 'Save' : 'Guardar'}</button></div>
    </form>${masInfo}</div>`;
}
function activaAvisosCorreo(v, al) {
  const f = $('#aacf', v);
  if (!f || !al) return;
  const en = I18N.lang === 'en';
  f.onsubmit = (ev) => {
    ev.preventDefault();
    const x = f.elements;
    esperando(f.querySelector('button'), async () => {
      const c = al.config || {};
      const dirs = dirsAvisos(x.to.value);
      const mala = dirs.find((d) => !/^[^@\s,;]+@[^@\s,;]+\.[a-z]{2,}$/.test(d));
      if (mala) { toast(en ? `“${mala}” doesn’t look like an email address.` : `«${mala}» no parece una dirección de correo.`, true); return; }
      if (!dirs.length) { toast(en ? 'Write at least one email address.' : 'Escribe al menos una dirección de correo.', true); return; }
      if (dirs.length > MAX_DIR_AVISOS) { toast(en ? `At most ${MAX_DIR_AVISOS} addresses.` : `Como mucho ${MAX_DIR_AVISOS} direcciones.`, true); return; }
      const valor = {
        // Una sola, como texto: así vale también en una base sin la migración
        // de varias direcciones (20261262800000).
        email: x.email.checked, to: dirs.length === 1 ? dirs[0] : dirs, urgent: x.urgent.checked, daily: x.daily.checked,
        daily_hour: Number(x.hour.value), every_minutes: Number(c.every_minutes ?? 30), per_day: Number(c.per_day ?? 6),
        repeat_hours: Number(c.repeat_hours ?? 24), daily_when_empty: c.daily_when_empty === true,
      };
      const apagar = c.email !== false && !valor.email;
      if (apagar && !await confirmDlg(en ? 'Stop admin emails' : 'Dejar de mandar los avisos',
        en ? 'Nothing urgent or daily will be emailed: you will only see it here and in the admin account notifications.' : 'No llegará por correo ni lo urgente ni el resumen: solo lo verás aquí y en las notificaciones de la cuenta de administración.',
        { danger: true, submit: en ? 'Stop' : 'Dejar de mandar' })) return;
      try { await rpc('admin_set_config', { p_key: 'admin_alerts', p_value: valor }); toast(en ? 'Saved' : 'Guardado'); route(); } catch (e) { toast(e.message, true); }
    });
  };
}

// ── Alta rápida (2026-11-05): verificar en el momento, el pulso y el QR ─────
// Semana 0 en Málaga (docs/SEMANA_0_MALAGA.md de la app): Iván da de alta
// negocios con el dueño delante. Desde el Resumen, en el móvil:
//   · «Por verificar ahora»: los que esperan, el más nuevo arriba, con lo
//     que hace falta para decidir, y «Verificar» + confirmar (dos toques;
//     `admin_pending_now`, migración 20261263300001). La verificación es la
//     de siempre (`admin_set_verification`).
//   · «Pulso de Málaga»: las cifras de `docs/semana0/sql/1_pulso.sql` con el
//     semáforo de §5.2 (`admin_pulso`, migración 20261263300000).
//   · El QR de klendar.app/alta para enseñarlo en la visita.
const ALTA_URL = 'https://klendar.app/alta';
function semaforo(clave, p) {
  const n = Number(p[clave]) || 0;
  const en = I18N.lang === 'en';
  const hora = Number(String(p.hora_local || '12:00').slice(0, 2));
  const tramos = {
    negocios_malaga: [15, 20], vivas_5km: [30, 40], nuevas_24h_5km: [5, 8],
    eventos_7d_5km: [12, 20], reglas_que_se_repiten: [10, 15], flash_ahora_5km: [1, 2],
  };
  let nivel;
  if (tramos[clave]) {
    if (clave === 'flash_ahora_5km' && (hora < 10 || hora >= 23)) return { cls: 'dim', txt: en ? 'outside 10–23 h' : 'fuera de 10–23 h' };
    const [a, b] = tramos[clave];
    nivel = n < a ? 0 : n < b ? 1 : 2;
  } else if (clave === 'en_revision') {
    nivel = n > 3 || (n > 0 && (Number(p.en_revision_horas) || 0) > 24) ? 0 : n > 0 ? 1 : 2;
  } else if (clave === 'por_verificar') {
    nivel = n > 0 && (Number(p.por_verificar_horas) || 0) > 24 ? 0 : n > 0 ? 1 : 2;
  } else if (clave === 'dias_sin_eventos_14d') {
    nivel = n > 0 ? 0 : 2;
  }
  return [
    { cls: 'bad', txt: en ? 'Act now' : 'Hay que actuar' },
    { cls: 'warn', txt: en ? 'Just enough' : 'Justo' },
    { cls: 'ok', txt: en ? 'Good' : 'Bien' },
  ][nivel];
}
function tarjetaPulso(p) {
  if (!p) return '';
  const en = I18N.lang === 'en';
  const fila = (clave, texto, extra = '') => {
    const s = semaforo(clave, p);
    return `<tr><td>${esc(texto)}${extra}</td><td class="num"><b>${fmtNum(p[clave])}</b></td><td>${s ? `<span class="tag ${s.cls}">${esc(s.txt)}</span>` : ''}</td></tr>`;
  };
  const dato = (clave, texto) => `<tr><td>${esc(texto)}</td><td class="num">${fmtNum(p[clave])}</td><td></td></tr>`;
  const horas = (h) => (h == null ? '' : ` <span class="muted small">(${en ? 'oldest' : 'la más antigua'}: ${h} h)</span>`);
  return `<div class="card" id="pulso"><h2>${en ? 'Málaga pulse' : 'Pulso de Málaga'} <span class="muted small">${esc(p.hora_local || '')}</span></h2>
    <p class="muted small" style="margin:0 0 10px">${en
      ? 'The figures of <code>1_pulso.sql</code> with the traffic light of SEMANA_0 §5.2. Centre: Plaza de la Constitución (5 km); businesses: Málaga city.'
      : 'Las cifras de <code>1_pulso.sql</code> con el semáforo de SEMANA_0 §5.2. Centro: plaza de la Constitución (5 km); negocios: Málaga capital.'}</p>
    <div class="tbl-wrap"><table class="tbl pulso"><tbody>
      ${fila('negocios_malaga', en ? 'Verified places in Málaga' : 'Locales verificados en Málaga')}
      ${fila('vivas_5km', en ? 'Live publications within 5 km' : 'Publicaciones vivas a 5 km')}
      ${fila('nuevas_24h_5km', en ? 'New in 24 h within 5 km' : 'Nuevas en 24 h a 5 km')}
      ${fila('flash_ahora_5km', en ? 'Offers running now within 5 km' : 'Ofertas en marcha ahora a 5 km')}
      ${fila('eventos_7d_5km', en ? 'Events in the next 7 days within 5 km' : 'Eventos de los próximos 7 días a 5 km')}
      ${fila('dias_sin_eventos_14d', en ? 'Days without events in the next 14' : 'Días sin eventos en los próximos 14')}
      ${fila('reglas_que_se_repiten', en ? 'Repeating offers' : 'Ofertas que se repiten solas')}
      ${fila('en_revision', en ? 'Under review' : 'En revisión', horas(p.en_revision_horas))}
      ${fila('por_verificar', en ? 'To verify' : 'Por verificar', horas(p.por_verificar_horas))}
    </tbody></table></div>
    <details class="mas-cifras" style="margin-top:8px"><summary>${ms('expand_more')} <span>${en ? 'More figures' : 'Más cifras'}</span></summary><div class="tbl-wrap"><table class="tbl pulso"><tbody>
      ${dato('flash_ahora_1km', en ? 'Offers running within 1 km' : 'Ofertas en marcha a 1 km')}
      ${dato('vivas_25km', en ? 'Live within 25 km' : 'Vivas a 25 km')}
      ${dato('negocios_resto_provincia', en ? 'Places in the rest of the province' : 'Locales en el resto de la provincia')}
      ${dato('entidades_provincia', en ? 'Verified organisations (province)' : 'Entidades verificadas (provincia)')}
      ${dato('locales_con_sellos', en ? 'Places with a stamp card' : 'Locales con tarjeta de sellos')}
      ${dato('locales_con_bonos', en ? 'Places with passes' : 'Locales con bonos')}
      ${dato('bares_poner_siempre', en ? 'Bars with “Always show”' : 'Bares con «Poner siempre»')}
      ${dato('codigos_pedidos_24h', en ? 'Codes requested in 24 h' : 'Códigos pedidos en 24 h')}
      ${dato('codigos_validados_24h', en ? 'Codes validated in 24 h' : 'Códigos validados en 24 h')}
      ${dato('favoritos_24h', en ? 'New favourites in 24 h' : 'Favoritos nuevos en 24 h')}
      ${dato('cuentas_nuevas_24h', en ? 'New accounts in 24 h (all of Spain)' : 'Cuentas nuevas en 24 h (toda España)')}
    </tbody></table></div></details></div>`;
}
function tarjetaPorVerificar(pv) {
  const en = I18N.lang === 'en';
  const filas = pv?.rows || [];
  const qr = `<details class="qr-alta"><summary>${ms('qr_code_2')} <span>${en ? 'Show the sign-up QR' : 'Enseñar el QR para dar de alta'}</span></summary>
    <div class="qr-caja"><div id="qrAlta" role="img" aria-label="QR ${esc(ALTA_URL)}"></div>
    <p class="small" style="margin:6px 0 0"><a class="link" href="${esc(ALTA_URL)}" target="_blank" rel="noopener">klendar.app/alta</a> · ${en
      ? 'With the app, it opens “Register a business”; without it, the web.'
      : 'Con la app, abre «Dar de alta un negocio»; sin ella, la web.'}</p></div></details>`;
  const fila = (b) => {
    const cuando = ago(b.review_requested_at || b.created_at);
    const datos = [
      b.has_tax_id ? (en ? 'Tax ID ✓' : 'NIF ✓') : (en ? 'no tax ID' : 'sin NIF'),
      b.has_logo ? 'logo ✓' : (en ? 'no logo' : 'sin logo'),
      b.rules ? (en ? `${b.rules} repeating offer(s) ready` : `${b.rules} ${b.rules === 1 ? 'oferta que se repite' : 'ofertas que se repiten'} lista${b.rules === 1 ? '' : 's'}`)
        : b.offers ? (en ? `${b.offers} publication(s)` : `${b.offers} ${b.offers === 1 ? 'publicación' : 'publicaciones'}`)
          : (en ? 'nothing published yet' : 'nada publicado aún'),
    ];
    return `<div class="item vya" data-biz="${esc(b.id)}"><div style="min-width:0;flex:1">
      <h3><a class="link" href="/negocios/${esc(b.id)}">${esc(b.name)}</a></h3>
      <div class="meta">${esc((en ? b.category_en : b.category) || '')} · ${esc([b.address, b.city].filter(Boolean).join(', '))} · ${esc(cuando)}</div>
      <div class="meta">${esc(b.owner_email || '')} · ${esc(datos.join(' · '))}</div>${typeof motivosAuto === 'function' ? motivosAuto(b.auto_failed) : ''}</div>
      <button class="btn ok" type="button" data-verificar="${esc(b.id)}">✓ ${en ? 'Verify' : 'Verificar'}</button></div>`;
  };
  // Sin la migración (la web llega antes a producción): solo el QR.
  if (!pv) return `<div class="card" id="porVerificar"><h2>${en ? 'Register a business' : 'Dar de alta un negocio'}</h2>${qr}</div>`;
  return `<div class="card" id="porVerificar"><h2>${en ? 'To verify now' : 'Por verificar ahora'}${pv?.total ? ` <span class="badge">${fmtNum(pv.total)}</span>` : ''}</h2>
    ${filas.length ? filas.map(fila).join('') : `<p class="muted" style="margin:0 0 8px">${en ? 'No business waiting. When an owner sends their request it appears here, newest first.' : 'Ningún negocio esperando. Cuando un dueño envía su solicitud, sale aquí, el más nuevo arriba.'}</p>`}
    ${pv?.total > filas.length ? `<p style="margin:6px 0 0"><a class="link" href="/negocios?status=pending">${en ? `See all ${pv.total}` : `Ver los ${pv.total}`}</a></p>` : ''}
    ${qr}</div>`;
}
function activaAlta(v, pv) {
  const caja = $('#qrAlta', v);
  if (caja && window.qrcode) {
    const q = window.qrcode(0, 'M');
    q.addData(ALTA_URL);
    q.make();
    caja.innerHTML = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  }
  $$('[data-verificar]', v).forEach((btn) => {
    btn.onclick = async () => {
      const b = (pv?.rows || []).find((x) => x.id === btn.dataset.verificar);
      if (!b) return;
      const en = I18N.lang === 'en';
      if (!await confirmDlg('Verificar negocio', en
        ? `“${esc(b.name)}” will become verified and active: its publications (and its repeating offer) will appear in the app and the owner will get a notification.`
        : `«${esc(b.name)}» pasará a verificado y activo: sus publicaciones (y su oferta que se repite) aparecerán en la app y el propietario recibirá una notificación.`, { submit: 'Verificar' })) return;
      esperando(btn, async () => {
        try {
          await rpc('admin_set_verification', { p_id: b.id, p_status: 'verified' });
          toast('Negocio verificado');
          route();
        } catch (e) { toast(e.message, true); }
      });
    };
  });
}

PAGES.resumen = async (v) => {
  const kpi = (n, label, cls = '') => `<div class="kpi ${cls}"><b>${typeof n === 'number' ? fmtNum(n) : n}</b><span>${label}</span></div>`;
  const en = I18N.lang === 'en';
  // Festivos: desde noviembre (o con propuestas sin revisar), lo que le falta
  // al año que se vigila (festivos.js; migración 20261238100000).
  // Lo que no se veía aquí: tareas e importaciones que fallan, impagos y
  // disputas, locales pedidos, avisos urgentes y los avisos por correo
  // (`admin_attention`, migración 20261262700000 de la app). El pulso de
  // Málaga (20261263300001). Lo que se ha hecho solo (admin/piloto.js;
  // 20261269500000). Y la bandeja «Pendiente de ti» (admin/bandeja.js;
  // 20261279000000): todo lo pendiente, cada caso en su tarjeta.
  const nada = (e) => { if (e?.obsoleta) throw e; return null; };
  // Lo de abajo se pide a la vez que los números del menú, no después. Lo de
  // otros ficheros (cargaBandeja, en bandeja.js) puede no haber llegado aún:
  // se espera a que estén todos, como antes, pero con los números ya en marcha.
  const numeros = refreshBadges(true);
  numeros.catch(() => {}); // el error se trata abajo, al esperarlo
  if (document.readyState === 'loading') await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));
  const resto = Promise.all([
    rpc('admin_holiday_alert').catch(nada),
    rpc('admin_attention').catch(nada),
    rpc('admin_pulso').catch(nada),
    rpc('admin_piloto_overview', { p_limit: 6 }).catch(nada),
    typeof cargaBandeja === 'function' ? cargaBandeja() : null,
  ]);
  resto.catch(() => {}); // si fallan los números, el error es ese (sin un segundo aviso)
  const k = await numeros;
  const [festivos, att, PULSO, PILOTO, BJ] = await resto;
  const series = k.series || [];
  ATT = att;
  const urg = ATT?.urgent || [];
  // Lo que depende de ATT, con el ATT de ahora (los números del menú se
  // calcularon antes de que llegara: «Filtro automático» salía sin número).
  const conAtt = { medios: (ATT?.pending?.media_held || 0) + (ATT?.pending?.content_held || 0) + TEXTOS_N, errores: (WEB_ERR?.new_24h || 0) + (ATT?.tasks?.crons || []).length };
  for (const [x, n] of Object.entries(conAtt)) { if (n) BADGES[x] = n; else delete BADGES[x]; }
  BADGES.resumen = totalPendiente(k);
  renderNav('resumen');
  const ctxBandeja = { att: ATT, festivos, cambios: CAMBIOS?.rows || [], pausas: PAUSAS || [], bajas: BAJAS?.items || [], webErr: WEB_ERR, mas: [] };
  const BANDEJA = BJ ? tarjetasBandeja(BJ, k, ctxBandeja) : [];
  // Las cifras de siempre, pero solo las principales a la vista; el resto,
  // en «Ver más cifras» (se recuerda abierto o cerrado en este navegador).
  // Sin nada en 30 días (al lanzar), una frase en vez de una gráfica vacía.
  const grafica = (clave) => (series.some((s) => Number(s[clave]) > 0)
    ? bars(series, clave, (s) => fmtDay(s.day))
    : `<p class="muted" style="margin:18px 0">${en ? 'Nothing in the last 30 days yet.' : 'Aún nada en los últimos 30 días.'}</p>`);
  const MAS = 'klendar.admin.resumen.mas';
  let masAbierto = false;
  try { masAbierto = localStorage.getItem(MAS) === '1'; } catch { /* sin almacenamiento */ }
  v.innerHTML = `
    <div class="page-head"><h1>Resumen</h1><span class="spacer"></span><span class="muted">${new Date().toLocaleString(LOC(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TZ })}</span></div>
    ${tarjetaUrgentes(urg)}
    ${BJ ? tarjetaBandeja(BANDEJA, ctxBandeja) : ''}
    ${typeof tarjetaLimitesGratis === 'function' ? tarjetaLimitesGratis(ATT) : ''}
    ${typeof tarjetaHechoSolo === 'function' ? tarjetaHechoSolo(PILOTO) : ''}
    ${tarjetaPorVerificar(null)}
    ${tarjetaPulso(PULSO)}
    <div class="card"><h2>Cifras principales</h2><div class="kpis principales">
      ${kpi(k.users_total, 'usuarios en total')} ${kpi(k.wau, 'activos (7 d)')} ${kpi(k.businesses_verified, 'negocios verificados')}
      ${kpi(k.offers_active, 'publicaciones activas ahora')} ${kpi(k.redemptions_7d, 'canjes (7 d)')} ${kpi(fmtMoney(k.revenue_month_cents), 'cobrado este mes', 'accent')}
    </div>
    <details class="mas-cifras" id="masCifras"${masAbierto ? ' open' : ''}><summary>${ms('expand_more')} <span>Ver más cifras</span></summary>
    <div class="grid2" style="margin-top:12px">
      <div class="card"><h2>Usuarios</h2><div class="kpis">
        ${kpi(k.users_7d, 'nuevos (7 d)')} ${kpi(k.users_30d, 'nuevos (30 d)')}
        ${kpi(k.dau, 'activos hoy')} ${kpi(k.mau, 'activos (30 d)')}
        ${kpi(k.users_business, 'cuentas de negocio')} ${kpi(k.push_tokens, 'con push activado')} ${kpi(k.users_banned, 'suspendidos', k.users_banned ? 'accent' : '')}
      </div></div>
      <div class="card"><h2>Negocios</h2><div class="kpis">
        ${kpi(k.businesses_total, 'en total')} ${kpi(k.businesses_pending, 'pendientes', k.businesses_pending ? 'accent' : '')}
        ${kpi(k.businesses_rejected, 'rechazados')} ${kpi(k.businesses_inactive, 'desactivados')}
      </div></div>
      <div class="card"><h2>Publicaciones y canjes</h2><div class="kpis">
        ${kpi(k.offers_7d, 'publicadas (7 d)')} ${kpi(k.offers_pending, 'por moderar', k.offers_pending ? 'accent' : '')} ${kpi(k.offers_rejected, 'retiradas')}
        ${kpi(k.views_7d, 'vistas (7 d)')} ${kpi(k.views_30d, 'vistas (30 d)')} ${kpi(k.redemptions_30d, 'canjes (30 d)')} ${kpi(k.redemptions_pending, 'códigos en curso')}
      </div></div>
      <div class="card"><h2>Ingresos y suscripciones</h2><div class="kpis">
        ${kpi(fmtMoney(k.revenue_30d_cents), 'cobrado (30 d)')} ${kpi(fmtMoney(k.revenue_total_cents), 'cobrado en total')}
        ${kpi(k.subs_active, 'suscripciones de pago')} ${kpi(k.subs_trial, 'en prueba')} ${kpi(k.subs_past_due, 'impagadas', k.subs_past_due ? 'accent' : '')} ${kpi(k.subs_expiring_7d, 'vencen en 7 d')}
      </div></div>
      <div class="card"><h2>Moderación</h2><div class="kpis">
        ${kpi(k.reports_open, 'denuncias abiertas', k.reports_open ? 'accent' : '')} ${kpi(k.reviews_total, 'reseñas')} ${kpi(k.reviews_7d, 'reseñas (7 d)')}
      </div></div>
      <div class="card"><h2>Notificaciones push</h2><div class="kpis">
        ${kpi(k.push_queue, 'en cola')} ${kpi(k.push_sent_7d, 'enviadas (7 d)')} ${kpi(k.push_failed_7d, 'fallidas (7 d)', k.push_failed_7d ? 'accent' : '')}
      </div></div>
      ${WEB_ERR ? `<div class="card"><h2><a class="link" href="/errores">Errores de la web</a></h2><div class="kpis">
        ${kpi(WEB_ERR.new_24h || 0, 'errores nuevos (24 h)', WEB_ERR.new_24h ? 'accent' : '')} ${kpi(WEB_ERR.open || 0, 'sin resolver')} ${kpi(WEB_ERR.last_hour || 0, 'veces en la última hora')}
      </div></div>` : ''}
      <div class="card"><h2>Negocios por ciudad</h2>${(k.by_city || []).length ? `<dl class="kv" style="grid-template-columns:1fr auto">${k.by_city.map((c) => `<dt>${esc(c.city)}</dt><dd>${c.verified}/${c.businesses}</dd>`).join('')}</dl><p class="muted small" style="margin:8px 0 0">verificados / total</p>` : '<p class="muted">—</p>'}</div>
    </div></details></div>
    <div class="card"><div class="page-head" style="margin-bottom:4px"><h2 style="margin:0">Últimos 30 días</h2><span class="spacer"></span>
      <div class="chart-tabs" id="ctabs">${[['redemptions', 'Canjes'], ['views', 'Vistas'], ['offers', 'Publicaciones'], ['users', 'Altas']].map(([k2, l], i) => `<button type="button" class="${i === 0 ? 'on' : ''}" aria-pressed="${i === 0}" data-k="${k2}">${l}</button>`).join('')}</div></div>
      <div id="chart">${grafica('redemptions')}</div>
      ${series.length ? `<div class="chart-legend"><span>${fmtDay(series[0]?.day)}</span><span style="margin-left:auto">${fmtDay(series[series.length - 1]?.day)}</span></div>` : ''}
    </div>
    <div class="grid2">
      <div class="card"><h2>Top negocios (canjes 30 d)</h2>${(k.top_businesses || []).length ? `<ol style="margin:0;padding-left:18px">${k.top_businesses.map((b) => `<li><a class="link" href="/negocios/${b.id}">${esc(b.name)}</a> <span class="muted">${esc(b.city || '')} · ${b.redemptions}</span></li>`).join('')}</ol>` : '<p class="muted">Aún sin canjes.</p>'}</div>
      <div class="card"><h2>Top publicaciones (30 d)</h2>${(k.top_offers || []).length ? `<ol style="margin:0;padding-left:18px">${k.top_offers.map((o) => `<li><a class="link" href="/publicaciones/${o.id}">${esc(o.title)}</a> <span class="muted">${esc(o.business)} · ${en ? `${o.redemptions_count} ${o.redemptions_count === 1 ? 'redemption' : 'redemptions'} · ${o.views_count} ${o.views_count === 1 ? 'view' : 'views'}` : `${o.redemptions_count} ${o.redemptions_count === 1 ? 'canje' : 'canjes'} · ${o.views_count} ${o.views_count === 1 ? 'vista' : 'vistas'}`}</span></li>`).join('')}</ol>` : '<p class="muted">Nada todavía.</p>'}</div>
    </div>
    ${tarjetaAvisosCorreo(ATT?.alerts)}`;
  $('#ctabs').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $$('#ctabs button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); $('#chart').innerHTML = grafica(b.dataset.k); I18N.translate($('#chart')); };
  $('#masCifras').ontoggle = () => { try { localStorage.setItem(MAS, $('#masCifras').open ? '1' : '0'); } catch { /* sin almacenamiento */ } };
  activaAvisosCorreo(v, ATT?.alerts);
  activaAlta(v, null);
  if (typeof activaDeshacer === 'function') activaDeshacer($('#hechoSolo', v) || v);
  if (BJ) activaBandeja(v, BANDEJA);
};

// ── Negocios ────────────────────────────────────────────────────────────────
const params = () => Object.fromEntries(new URLSearchParams(location.search));
const st = { mensajes: { limit: 50, offset: 0 }, sugerencias: { limit: 50, offset: 0 }, negocios: { limit: 50, offset: 0 }, publicaciones: { limit: 50, offset: 0 }, canjes: { limit: 50, offset: 0 }, usuarios: { limit: 50, offset: 0 }, resenas: { limit: 50, offset: 0 }, posts: { limit: 50, offset: 0 }, denuncias: { limit: 50, offset: 0 }, actividad: { limit: 100, offset: 0 }, pagos: { limit: 100, offset: 0 }, subs: { limit: 100, offset: 0 }, errores: { limit: 50, offset: 0 } };

PAGES.negocios = async (v, id) => {
  if (id && !ES_ID.test(id)) throw noEncontrado('Negocio no encontrado.');
  if (id) return businessDetail(v, id);
  const s = st.negocios;
  const DEF = { status: 'all', plan: 'all', active: '', sort: 'created_desc', stuck: '' };
  for (const k in DEF) s[k] = s[k] ?? DEF[k];
  // Desde «Atascados ahora» (Cifras): solo ese filtro, sin los de antes.
  if (params().stuck) { Object.assign(s, DEF); s.q = ''; s.offset = 0; }
  if (s.stuck && !ATASCOS.some(([k]) => k === s.stuck)) s.stuck = '';
  const aUrl = filtrosEnUrl('negocios', s, Object.keys(DEF), DEF);
  const atasco = ATASCOS.find(([k]) => k === s.stuck);
  v.innerHTML = `
    <div class="page-head"><h1>Negocios</h1><span class="spacer"></span><button class="btn sm ghost" id="csv">Exportar todo</button></div>
    ${avisoTodoRevisado('negocios')}
    ${helpBox('¿Qué hago aquí?', I18N.lang === 'en' ? `<p>Here you see every registered business. <b>Pending</b> ones are new sign-ups you need to review: check that the business exists (website, phone, Google Maps) and press <b>Verify</b>; if it doesn't qualify, <b>Reject</b> it with a reason (the business gets it as a notification). Click a row to see the full business page, change the plan or record a payment.</p>` : '<p>Aquí ves todos los negocios dados de alta. Los <b>pendientes</b> son altas nuevas que tienes que revisar: comprueba que el negocio existe (web, teléfono, Google Maps) y pulsa <b>Verificar</b>; si no procede, <b>Rechazar</b> indicando el motivo (el negocio lo recibe como notificación). Pulsa en una fila para ver la ficha completa, cambiar el plan o registrar un pago.</p>')}
    <div class="toolbar">
      <input id="q" class="grow" type="search" aria-label="Buscar por nombre, ciudad, email del dueño, CIF o id" placeholder="Buscar por nombre, ciudad, email del dueño, CIF o id…" value="${esc(s.q || '')}">
      <select id="status">${[['all', 'Todos los estados'], ['pending', 'Pendientes'], ['verified', 'Verificados'], ['rejected', 'Rechazados']].map((o) => `<option value="${o[0]}" ${s.status === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
      <select id="plan">${[['all', 'Todos los planes'], ['free', 'Gratis de lanzamiento'], ['standard', 'Klendar']].map((o) => `<option value="${o[0]}" ${(s.plan || 'all') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
      <select id="active">${[['', 'Activos e inactivos'], ['true', 'Solo activos'], ['false', 'Solo desactivados']].map((o) => `<option value="${o[0]}" ${(s.active ?? '') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
      <select id="sort">${[['created_desc', 'Más recientes'], ['created_asc', 'Más antiguos'], ['name', 'Por nombre'], ['redemptions', 'Más canjes']].map((o) => `<option value="${o[0]}" ${(s.sort || 'created_desc') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
    </div>
    ${atasco ? `<div class="toolbar" id="atascoFiltro"><span class="tag warn">${ms('hourglass_empty')} ${esc(I18N.t(atasco[1]))}</span><button class="btn sm ghost" type="button" id="quitaAtasco">Quitar este filtro</button></div>` : ''}
    <div id="list"><div class="loading" role="status">Cargando…</div></div>`;
  let rows = [];
  let ultimos = null; // lo último que se pidió (para «Exportar todo»)
  const load = enOrden(() => cargaLista());
  const cargaLista = async () => {
    const r = await rpc('admin_businesses_page', ultimos = { p_status: s.status, p_query: s.q || null, p_plan: s.plan || 'all', p_active: s.active === '' || s.active == null ? null : s.active === 'true', p_sort: s.sort || 'created_desc', p_limit: s.limit, p_offset: s.offset, ...(s.stuck ? { p_stuck: s.stuck } : {}) });
    rows = r.rows;
    const pg = pager(s, r.total, load);
    $('#list').innerHTML = table({
      cols: [
        { h: 'Negocio', r: (b) => `${img(b.logo_url)}<span class="title">${esc(b.name)}<span class="sub">${esc([b.category, b.city].filter(Boolean).join(' · '))}</span></span>` },
        { h: 'Dueño', r: (b) => `${esc(b.owner_name || '—')}<span class="sub">${esc(b.owner_email || '')}</span>` },
        { h: 'Estado', r: (b) => `${tag(b.verification_status)} ${b.is_active ? '' : tag('inactive', 'st-inactive')} ${b.open_reports ? `<span class="tag bad">${ms('flag')} ${b.open_reports}</span>` : ''}` },
        { h: 'Plan', r: (b) => `${tag(b.plan_slug || 'free', 'dim')} ${b.sub_status ? tag(b.sub_status) : ''}${b.sub_period_end ? `<span class="sub">${I18N.lang === 'en' ? 'until' : 'hasta'} ${fmtDay(b.sub_period_end)}</span>` : ''}` },
        { h: 'Publicaciones', num: true, r: (b) => `${b.active_offers} <span class="muted">/ ${b.offers_count}</span>` },
        { h: 'Canjes', num: true, r: (b) => fmtNum(b.redemptions_count) },
        { h: 'Alta', r: (b) => `<span class="nowrap">${fmtDay(b.created_at)}</span>` },
      ], rows, onRow: true, empty: 'No hay negocios con esos filtros.',
    }) + pg.html;
    pg.bind($('#list'));
    $$('#list tr.row').forEach((tr) => { tr.onclick = () => go(`/negocios/${rows[tr.dataset.i].id}`); });
  };
  $('#q').oninput = debounce(() => { s.q = $('#q').value.trim(); s.offset = 0; load(); });
  ['status', 'plan', 'active', 'sort'].forEach((k) => { $('#' + k).onchange = () => { s[k] = $('#' + k).value; s.offset = 0; aUrl(); load(); }; });
  if (atasco) $('#quitaAtasco').onclick = () => { s.stuck = ''; s.offset = 0; aUrl(); $('#atascoFiltro')?.remove(); load(); };
  enfocaAviso(v);
  $('#csv').onclick = () => exportaTodo($('#csv'), 'negocios', 'admin_businesses_page', ultimos, [['id', 'id'], ['name', 'nombre'], ['category', 'categoría'], ['city', 'ciudad'], ['address', 'dirección'], ['owner_email', 'email dueño'], ['phone', 'teléfono'], ['website', 'web'], ['verification_status', 'verificación'], [(b) => b.is_active ? 'sí' : 'no', 'activo'], [(b) => b.plan_slug || 'free', 'plan'], ['sub_status', 'suscripción'], ['sub_period_end', 'fin periodo'], ['offers_count', 'publicaciones'], ['redemptions_count', 'canjes'], ['created_at', 'alta']]);
  await load();
};

/** «El sitio»: los 17 atributos del local (`place_attribute_slugs()`), en el
 * orden de la app, con su icono. El negocio los marca en «Tu ficha»; aquí se
 * ven y se pueden cambiar (`set_business_amenities` vale para el admin). Las
 * selecciones pueden pedirlos en su regla (`traits`). */
const SITIO_ADMIN = [
  ['terrace', 'Terraza', 'deck'], ['indoor', 'Bajo techo', 'roofing'], ['outdoor', 'Al aire libre', 'park'],
  ['kids', 'Apto para niños', 'child_friendly'], ['play_area', 'Zona infantil', 'toys'], ['dogs', 'Admite perros', 'pets'],
  ['wheelchair', 'Accesible en silla de ruedas', 'accessible'], ['wifi', 'Wifi', 'wifi'], ['card', 'Pago con tarjeta', 'credit_card'],
  ['air_conditioning', 'Aire acondicionado', 'ac_unit'], ['parking', 'Aparcamiento', 'local_parking'], ['veggie', 'Opciones vegetarianas', 'eco'],
  // Alérgenos y dietas (migración 20261210100000): lo declara el negocio.
  ['vegan', 'Opciones veganas', 'spa'], ['gluten_free', 'Opciones sin gluten', 'grain'], ['celiac', 'Apto para celíacos', 'verified_user'],
  ['lactose_free', 'Opciones sin lactosa', 'local_drink'], ['halal', 'Halal', 'restaurant'],
];
const nombreSitio = (k) => I18N.t((SITIO_ADMIN.find((x) => x[0] === k) || [k, k])[1]);

// Por qué está bloqueado (o se bloqueará) un negocio por el cobro
// (`admin_business_billing`: la causa del aviso que se le mandó o, sin aviso,
// la de ahora; como «Planes y pagos › Cobro»).
const CAUSA_COBRO = {
  trial: ['fin de la prueba', 'end of the trial'], free: ['fin del gratis de lanzamiento', 'end of the launch offer'], period: ['fin de lo pagado', 'end of what it paid for'],
  cancel: ['suscripción cancelada', 'subscription cancelled'], unpaid: ['impago', 'failed payment'], dispute: ['recibo devuelto', 'returned payment'],
  ended: ['sin plan', 'no plan'], none: ['sin plan', 'no plan'], entity: ['dejó de ser entidad', 'no longer an organisation'], start: ['ya había acabado: arranque del bloqueo', 'had already ended: start of blocking'],
};
const causaCobro = (k) => (CAUSA_COBRO[k] ? CAUSA_COBRO[k][I18N.lang === 'en' ? 1 : 0] : '');
/** Las etiquetas de arriba de la ficha: cobro y «de revisión». */
function etiquetasCobro(b, cobro) {
  const en = I18N.lang === 'en';
  const out = [];
  const hold = cobro ? cobro.hold : (b.billing_hold ? (b.billing_hold_detail || 'ended') : null);
  if (hold === 'paused') out.push(`<span class="tag dim">${esc(en ? 'Paused while closed (billing)' : 'En pausa por cierre (cobro)')}</span>`);
  else if (hold) out.push(`<span class="tag bad">${ms('block')} ${esc(en ? 'Blocked by billing' : 'Bloqueado por el cobro')}${cobro?.cause ? `: ${esc(causaCobro(cobro.cause))}` : ''}</span>`);
  else if (cobro?.on && cobro.kind && !['paused', 'processing', 'pending_add'].includes(cobro.kind)) {
    const dias = (Date.parse(`${cobro.on}T12:00:00Z`) - Date.parse(`${diaMadridISO()}T12:00:00Z`)) / 864e5;
    if (dias >= 0 && dias <= 14) out.push(`<span class="tag warn">${esc(en ? `Blocked on ${fmtDay(`${cobro.on}T12:00:00Z`)} if it doesn't pay` : `Se bloquea el ${fmtDay(`${cobro.on}T12:00:00Z`)} si no paga`)} (${esc(causaCobro(cobro.kind))})</span>`);
  }
  if (cobro?.unblocked_until && cobro.unblocked_until >= diaMadridISO()) out.push(`<span class="tag dim">${esc(en ? `Unblocked by hand until ${fmtDay(`${cobro.unblocked_until}T12:00:00Z`)}` : `Desbloqueado a mano hasta el ${fmtDay(`${cobro.unblocked_until}T12:00:00Z`)}`)}</span>`);
  if (b.review_only || cobro?.review_only) out.push(`<span class="tag warn">${ms('verified_user')} ${esc(en ? 'Store review business' : 'Negocio de revisión de las tiendas')}</span>`);
  return out.join(' ');
}
/** Bajo la cabecera: qué supone el bloqueo y dónde se quita; qué es «de revisión». */
function tarjetaCobro(b, cobro, tz) {
  const en = I18N.lang === 'en';
  const hold = cobro ? cobro.hold : (b.billing_hold ? (b.billing_hold_detail || 'ended') : null);
  const partes = [];
  if (hold && hold !== 'paused') {
    const hasta = cobro?.ends ? fmtDay(`${cobro.ends}T12:00:00Z`) : '';
    partes.push(`<p style="margin:0"><b>${esc(en ? 'Blocked by billing' : 'Bloqueado por el cobro')}</b>${cobro?.since ? ` ${esc(en ? 'since' : 'desde el')} ${fmtDay(cobro.since, tz)}` : ''}${cobro?.cause ? ` · ${esc(causaCobro(cobro.cause))}` : ''}${hasta ? ` · ${esc(en ? `covered until ${hasta}` : `tenía cubierto hasta el ${hasta}`)}` : ''}.</p>
      <p class="muted small" style="margin:6px 0 0">${esc(en
        ? 'Its publications are hidden and its page says “Not available right now”; the team can only pay, download its data, close the account and validate what people already have. Once it pays, everything comes back on its own.'
        : 'Sus publicaciones no se ven y su ficha dice «No disponible ahora mismo»; el equipo solo puede pagar, descargar sus datos, darse de baja y validar lo que ya tiene la gente. Al pagar, todo vuelve solo.')}
        <a class="link" href="/planes?tab=stripe">${esc(en ? 'Unblock it in Plans and payments' : 'Desbloquearlo en Planes y pagos')}</a></p>`);
  }
  if (b.review_only || cobro?.review_only) {
    partes.push(`<p class="muted small" style="margin:${partes.length ? '10px' : '0'} 0 0">${ms('verified_user')} ${esc(en
      ? 'Store review business: the page Apple and Google use to review the app. It stays out of search engines and lists; nobody else sees it.'
      : 'Negocio de revisión de las tiendas: la ficha con la que Apple y Google revisan la app. No sale en buscadores ni en listas; nadie más la ve.')}</p>`);
  }
  return partes.length ? `<div class="card cobro-ficha${hold && hold !== 'paused' ? ' warnbox' : ''}">${partes.join('')}</div>` : '';
}

/** EIPD PA-39: si el negocio se trata como sitio sensible y por qué. */
function textoSensible(b) {
  const en = I18N.lang === 'en';
  if (b.sensitive_manual) return en ? 'Yes, marked by hand' : 'Sí, marcado a mano';
  if (b.sensitive) return en ? 'Yes, by its category or organisation type' : 'Sí, por su categoría o su tipo de entidad';
  return en ? 'No' : 'No'; // las dos ramas: tools/i18n_missing.py pide la inglesa al lado
}

/** La marca a mano de sitio sensible: motivo, quién y cuándo. */
function tarjetaSensible(b, tz) {
  if (!b.sensitive_manual) return '';
  const en = I18N.lang === 'en';
  return `<div class="card"><b>${en ? 'Treated as a sensitive place (marked by hand)' : 'Tratado como sitio sensible (marcado a mano)'}</b>${b.sensitive_manual_at ? ` · ${fmtDate(b.sensitive_manual_at, tz)}` : ''}${b.sensitive_manual_by_email ? ` · ${esc(b.sensitive_manual_by_email)}` : ''}
    ${b.sensitive_manual_reason ? `<p style="margin:6px 0 0">«${esc(b.sensitive_manual_reason)}»</p>` : ''}
    <p class="muted small" style="margin:6px 0 0">${en
      ? 'Like healthcare centres and organisations: no list of regulars, friends don’t see plans there and it doesn’t count in “You went together”, and its notifications show no name on the lock screen.'
      : 'Como los centros sanitarios y las entidades: sin lista de habituales, sus planes no los ven los amigos ni cuentan en «Habéis ido juntos», y sus avisos salen sin nombre en la pantalla de bloqueo.'}</p>
    <p class="actions" style="margin:8px 0 0"><button class="btn sm" data-a="sensitive">${en ? 'Remove the mark…' : 'Quitar la marca…'}</button></p></div>`;
}

async function businessDetail(v, id) {
  const [d, bajas, traspaso, cambios, duplicados, cobro] = await Promise.all([
    rpc('admin_business_detail', { p_id: id }),
    rpc('admin_subscription_cancellations', { p_status: 'all', p_business: id, p_limit: 20, p_offset: 0 }).catch(() => null),
    rpc('admin_business_transfer', { p_id: id }).catch(() => null),
    rpc('admin_business_changes', { p_status: 'all', p_business: id, p_limit: 20, p_offset: 0 }).catch(() => null),
    rpc('admin_business_duplicates', { p_id: id }).catch(() => []),
    // El cobro (migración 20261288700000 de la app; sin ella, null y la
    // ficha dice solo lo que trae `admin_business_detail`).
    rpc('admin_business_billing', { p_id: id }).catch((e) => { if (e?.obsoleta) throw e; return null; }),
  ]);
  // La baja decidida por Klendar en marcha (TANDA 2, migración
  // 20261299700200 de la app; sin ella, null).
  const baja = await rpc('admin_business_termination', { p_id: id }).catch(() => null);
  // Lo que lo mantiene sin verse: la desactivación (con su motivo) y una
  // retirada por denuncia viva (P06 · A-16; sin la migración, null).
  const retenido = await rpc('admin_business_holds', { p_id: id }).catch(() => null);
  const b = d.business;
  if (!b) throw noEncontrado('Negocio no encontrado.');
  if (!Array.isArray(b.amenities)) {
    const { data: am } = await sb.from('businesses').select('amenities').eq('id', b.id).maybeSingle();
    b.amenities = Array.isArray(am?.amenities) ? am.amenities : [];
  }
  // Pausado por Klendar al suspender a su propietario: ¿sigue suspendido?
  const pausa = b.suspension_paused_at
    ? ((await rpc('admin_suspension_pauses', { p_user: b.owner_id }).catch(() => [])) || []).find((x) => x.id === b.id) || { ...b, owner_banned_at: null }
    : null;
  const porRevisar = (cambios?.rows || []).some((x) => !x.reviewed_at);
  // Lo que se ve arriba depende de cómo está: pendiente → verificar o
  // rechazar; verificado → editar; rechazado → verificar o editar. Lo demás,
  // en «Más acciones», y lo que no tiene vuelta atrás, en «Zona delicada».
  const pendiente = !['verified', 'rejected'].includes(b.verification_status);
  const rechazado = b.verification_status === 'rejected';
  const tz = KZ.de(b);
  const cur = d.subscriptions.find((s) => ['trial', 'active', 'past_due'].includes(s.status));
  const social = b.social_links && typeof b.social_links === 'object' ? Object.entries(b.social_links).filter(([, u]) => u) : [];
  const hours = b.opening_hours && typeof b.opening_hours === 'object' ? Object.entries(b.opening_hours) : [];
  v.innerHTML = `
    <div class="page-head"><a class="btn sm ghost" href="/negocios">← Negocios</a></div>
    ${pendiente ? avisoSiguiente('negocios') : ''}
    <div class="detail-head">
      ${b.logo_url ? `<img src="${esc(b.logo_url)}" alt="">` : `<div class="ph">${ms('storefront')}</div>`}
      <div><h1>${esc(b.name)}</h1><div class="tags">${b.closed_permanently_at ? `<span class="tag bad">${I18N.lang === 'en' ? 'closed for good' : 'cerrado de verdad'}</span> ` : ''}${tag(b.verification_status)} ${b.is_active ? tag('active') : tag('inactive', 'st-inactive')} ${tag(cur?.plan || 'free', 'dim')} ${cur ? tag(cur.status) : ''} ${b.entity_kind ? `<span class="tag">${esc(nombreEntidad(b.entity_kind))}</span>` : ''} ${b.sensitive_manual ? `<span class="tag warn">${esc(I18N.lang === 'en' ? 'Sensitive place (by hand)' : 'Sitio sensible (a mano)')}</span>` : ''} ${b.entity_requested ? `<span class="tag warn">${esc(I18N.lang === 'en' ? 'Asks to be an organisation' : 'Pide ser entidad')}</span>` : ''} ${b.closed_indefinitely_at ? `<span class="tag bad">${esc(I18N.lang === 'en' ? 'Closed until further notice' : 'Cerrado hasta nuevo aviso')}</span>` : ''} ${pausa ? `<span class="tag bad">${esc(I18N.lang === 'en' ? 'Paused by a suspension' : 'En pausa por una suspensión')}</span>` : ''} ${porRevisar ? `<span class="tag warn">${esc(I18N.lang === 'en' ? 'Review again' : 'Revisar de nuevo')}</span>` : ''} ${etiquetasCobro(b, cobro)}</div></div>
      <span class="spacer"></span>
      <div class="actions">
        ${pendiente || rechazado ? '<button class="btn ok" data-a="verify">✓ Verificar</button>' : ''}
        ${pendiente ? '<button class="btn bad" data-a="reject">Rechazar…</button>' : ''}
        ${pendiente ? '' : '<button class="btn" data-a="edit">Editar ficha…</button>'}
        ${menuAcciones([
          pendiente ? itemMenu('data-a="edit"', 'Editar ficha…') : '',
          itemMenu('data-a="plan"', 'Cambiar plan…'),
          itemMenu('data-a="pay"', 'Registrar pago…'),
          itemMenu('data-a="notify"', 'Enviar notificación al dueño…'),
          b.entity_kind === 'public_agenda' ? '' : itemMenu('data-a="entity"', I18N.lang === 'en' ? 'Organisation account…' : 'Cuenta de entidad…'),
          // Sitio sensible a mano (EIPD PA-39; migración 20261299200000 de la
          // app). Sin ella, `admin_business_detail` no trae la marca: no sale.
          'sensitive_manual' in b ? itemMenu('data-a="sensitive"', b.sensitive_manual
            ? (I18N.lang === 'en' ? 'Stop treating as a sensitive place…' : 'Quitar la marca de sitio sensible…')
            : (I18N.lang === 'en' ? 'Treat as a sensitive place…' : 'Tratar como sitio sensible…')) : '',
          '-',
          !pendiente && !rechazado ? itemMenu('data-a="reject"', 'Rechazar…', { peligro: true }) : '',
          // Con una baja en marcha no se activa: antes, «Deshacer la baja» (P06 · A-32).
          baja && !b.is_active ? '' : itemMenu('data-a="active"', b.is_active ? 'Desactivar…' : 'Activar', { peligro: b.is_active }),
        ])}
        ${appEnlace('/b/' + b.id)}
      </div>
    </div>
    ${baja ? tarjetaBajaKlendar(baja, tz) : ''}
    ${tarjetaCobro(b, cobro, tz)}
    ${retenido?.deactivation ? `<div class="card"><b>${I18N.lang === 'en' ? 'Deactivated on' : 'Desactivado el'}</b> ${fmtDate(retenido.deactivation.created_at, tz)}<p style="margin:6px 0 0">${I18N.lang === 'en' ? 'Reason (the owner and managers were told)' : 'Motivo (se dijo al propietario y a los encargados)'}: ${esc(retenido.deactivation.reason || '')}</p></div>` : ''}
    ${b.closed_permanently_at ? `<div class="card"><b>${I18N.lang === 'en' ? 'Marked as closed for good on' : 'Marcado como cerrado de verdad el'}</b> ${fmtDate(b.closed_permanently_at, tz)}${b.closed_permanently_note ? ` · ${esc(b.closed_permanently_note)}` : ''}<div class="muted small" style="margin-top:4px">${I18N.lang === 'en' ? 'It no longer appears on Klendar; its address says “This business has closed”. Use “Reopen” if it is a mistake.' : 'Ya no sale en Klendar; su dirección dice «Este negocio ha cerrado». «Reabrir» si es un error.'}</div></div>` : ''}
    ${b.entity_requested ? `<div class="card"><b>${I18N.lang === 'en' ? 'Asks for an organisation account' : 'Pide la cuenta de entidad'}:</b> ${esc(nombreEntidad(b.entity_requested))}${b.entity_requested_at ? ` · ${fmtDate(b.entity_requested_at, tz)}` : ''}${b.entity_request_note ? `<p style="margin:6px 0 0">«${esc(b.entity_request_note)}»</p>` : ''}
      <p class="muted small" style="margin:6px 0 0">${I18N.lang === 'en' ? 'Check who they are before marking it: an email from the official domain, a document signed by the secretary or the registry entry, or a call to the phone on their official website.' : 'Comprueba quién es antes de marcarla: un correo del dominio oficial, un documento firmado por la secretaría o la inscripción en el registro, o una llamada al teléfono de su web oficial.'}</p>
      <p class="actions" style="margin:8px 0 0"><a class="btn sm" href="/entidades">${I18N.lang === 'en' ? 'See the request and the document' : 'Ver la solicitud y el documento'}</a> <button class="btn sm" data-a="entity">${I18N.lang === 'en' ? 'Decide without a request…' : 'Decidir sin solicitud…'}</button></p></div>` : ''}
    ${tarjetaSensible(b, tz)}
    ${b.review_requested_at && b.verification_status === 'pending' ? `<div class="card"><b>${I18N.lang === 'en' ? 'Asked for another review on' : 'Pidió otra revisión el'}</b> ${fmtDate(b.review_requested_at, tz)}${b.review_request_note ? `<p style="margin:6px 0 0">«${esc(b.review_request_note)}»</p>` : ''}</div>` : ''}
    ${pausa ? tarjetaPausas([pausa], false) : ''}
    ${(cambios?.rows || []).length ? tarjetaCambios(cambios.rows, false) : ''}
    ${tarjetaDuplicados(b, duplicados)}
    <div id="crecerPedidos"></div>
    ${b.rejection_reason ? `<div class="card"><b>Motivo del rechazo:</b> ${esc(b.rejection_reason)}${b.rejection_reason_en ? `<div class="muted small" style="margin-top:4px"><b>${I18N.lang === 'en' ? 'In English' : 'En inglés'}:</b> ${esc(b.rejection_reason_en)}</div>` : ''}</div>` : ''}
    <div class="grid2">
      <div class="card"><h2>Ficha</h2><dl class="kv">
        <dt>Categoría</dt><dd>${esc(b.category || '—')}</dd>
        ${'sensitive' in b ? `<dt>${I18N.lang === 'en' ? 'Sensitive place' : 'Sitio sensible'}</dt><dd>${esc(textoSensible(b))}</dd>` : ''}
        <dt>Dirección</dt><dd>${esc([b.address, b.city].filter(Boolean).join(', ') || '—')} ${b.lat ? `· <a class="link" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${b.lat},${b.lng}">mapa ↗</a>` : ''}</dd>
        <dt>Teléfono</dt><dd>${b.phone ? `<a class="link" href="tel:${esc(b.phone)}">${esc(b.phone)}</a>` : '—'}</dd>
        <dt>Email de contacto</dt><dd>${b.contact_email ? `<a class="link" href="mailto:${esc(b.contact_email)}">${esc(b.contact_email)}</a>` : '—'}</dd>
        <dt>Web</dt><dd>${b.website ? enlaceExterno(b.website) : '—'}</dd>
        <dt>Redes</dt><dd>${social.length ? social.map(([k, u]) => (urlSegura(u) ? enlaceExterno(u, k) : `${esc(k)}: ${esc(u)}`)).join(' · ') : '—'}</dd>
        <dt>CIF / NIF</dt><dd>${esc(b.tax_id || '—')}</dd>
        <dt>Dueño</dt><dd>${esc(b.owner_name || '—')} · <a class="link" href="/usuarios/${b.owner_id}">${esc(b.owner_email || '')}</a></dd>
        <dt>Valoración</dt><dd>${b.rating_count ? `★ ${Number(b.rating_avg).toFixed(1)} (${b.rating_count})` : 'sin reseñas'}</dd>
        <dt>Alta</dt><dd>${fmtDate(b.created_at, tz)} ${b.verified_at ? `· ${I18N.lang === 'en' ? 'verified' : 'verificado'} ${fmtDate(b.verified_at, tz)}` : ''}</dd>
        <dt>Zona horaria</dt><dd>${zonaTxt(tz)}</dd>
        <dt>Horario</dt><dd>${hours.length ? hours.map(([k, val]) => `${esc(k)}: ${esc(Array.isArray(val) ? val.map((x) => Array.isArray(x) ? x.join('–') : JSON.stringify(x)).join(', ') : JSON.stringify(val))}`).join('<br>') : '—'}</dd>
        <dt>Descripción</dt><dd>${esc(b.description || '—')}</dd>
        <dt>El sitio</dt><dd>${b.amenities.length ? `<span class="sitio-admin">${SITIO_ADMIN.filter(([k]) => b.amenities.includes(k)).map(([k, n, ic]) => `<span class="tag dim" style="display:inline-flex;align-items:center;gap:4px;margin:0 4px 4px 0"><span class="ms" aria-hidden="true" style="font-size:16px">${ic}</span>${esc(n)}</span>`).join('')}</span>` : '—'}
          <button class="btn sm ghost" data-a="sitio">Cambiar…</button></dd>
        <dt>Id</dt><dd><code>${b.id}</code></dd>
      </dl>
      ${(b.gallery || []).length ? `<h3 style="margin-top:12px">Galería</h3><div class="gallery">${b.gallery.filter(urlSegura).map((u) => `<a href="${esc(urlSegura(u))}" target="_blank" rel="noopener noreferrer"><img src="${esc(urlSegura(u))}" alt=""></a>`).join('')}</div>` : ''}
      </div>
      <div>
        <div class="card"><h2>Actividad</h2><div class="kpis">
          <div class="kpi"><b>${fmtNum(d.stats.views_30d)}</b><span>vistas (30 d)</span></div>
          <div class="kpi"><b>${fmtNum(d.stats.redemptions_30d)}</b><span>canjes (30 d)</span></div>
          <div class="kpi"><b>${fmtNum(d.stats.favorites)}</b><span>favoritos</span></div>
          <div class="kpi"><b>${d.offers.length}</b><span>publicaciones</span></div>
        </div></div>
        <div class="card"><h2>Equipo</h2>
          ${table({ cols: [
            { h: 'Persona', r: (m) => `${esc(m.display_name || '—')}<span class="sub"><a class="link" href="/usuarios/${m.user_id}">${esc(m.email || m.user_id)}</a></span>` },
            // El propietario no se cambia con el desplegable (G4-G1, 11-12):
            // «Cambiar propietario…», con motivo, identidad y avisos.
            { h: 'Rol', r: (m) => m.role === 'owner' ? tag('owner', 'dim') : `<select data-role="${m.user_id}" aria-label="${esc(I18N.t('Rol'))}: ${esc(m.display_name || m.email || '')}">${['manager', 'staff'].map((r) => `<option value="${r}" ${m.role === r ? 'selected' : ''}>${LABELS[r]}</option>`).join('')}</select>` },
            { h: '', r: (m) => m.role === 'owner' ? '' : `<button class="btn sm ghost" data-rm="${m.user_id}">Quitar</button>` },
          ], rows: d.members, empty: 'Sin miembros.' })}
          <div class="actions" style="margin-top:10px"><button class="btn sm" data-a="addmember">Añadir persona…</button> <button class="btn sm ghost" data-a="owner">${I18N.lang === 'en' ? 'Change owner…' : 'Cambiar propietario…'}</button></div>
        </div>
        <div class="card"><h2>Suscripción</h2>
          ${cur ? `<dl class="kv"><dt>Plan</dt><dd>${tag(cur.plan, 'dim')} ${tag(cur.status)} · ${fmtMoney(cur.price_cents)}/${I18N.lang === 'en' ? 'month' : 'mes'}</dd><dt>Periodo</dt><dd>${fmtDay(cur.period_start)} → ${cur.period_end ? fmtDay(cur.period_end) : (I18N.lang === 'en' ? 'no end' : 'sin fin')}</dd><dt>Forma de pago</dt><dd>${esc(cur.payment_method || '—')}</dd></dl>` : '<p class="muted">Sin suscripción vigente: cuenta como «Gratis de lanzamiento».</p>'}
          ${d.subscriptions.length > 1 ? `<details style="margin-top:8px"><summary class="muted">${I18N.lang === 'en' ? 'History' : 'Histórico'} (${d.subscriptions.length})</summary>${table({ cols: [{ h: 'Plan', r: (s) => tag(s.plan, 'dim') }, { h: 'Estado', r: (s) => tag(s.status) }, { h: 'Periodo', r: (s) => `${fmtDay(s.period_start)} → ${s.period_end ? fmtDay(s.period_end) : '—'}` }, { h: 'Pago', r: (s) => esc(s.payment_method || '') }], rows: d.subscriptions })}</details>` : ''}
          ${b.closed_indefinitely_at ? `<p class="muted" style="margin:10px 0 0">${esc(I18N.lang === 'en' ? `Closed until further notice since ${fmtDay(b.closed_indefinitely_at)}. Billing while closed is decided case by case for now.` : `Cerrado hasta nuevo aviso desde el ${fmtDay(b.closed_indefinitely_at)}. Mientras no haya cobro automático, qué se cobra en pausa se decide a mano.`)}</p>` : ''}
          ${traspaso ? `<p style="margin:10px 0 0"><b>${esc(I18N.lang === 'en' ? 'Pending handover' : 'Traspaso pendiente')}</b>: ${esc(traspaso.from_email || '')} → ${esc(traspaso.to_email || '')} · ${esc(I18N.lang === 'en' ? 'expires' : 'caduca')} ${fmtDay(traspaso.expires_at)}</p>` : ''}
          ${(bajas?.items || []).length ? `<h3 style="margin-top:12px">${I18N.lang === 'en' ? 'Cancellation requests' : 'Peticiones de cancelación'}</h3>${tablaBajas(bajas.items, false)}` : ''}
          <h3 style="margin-top:12px">Pagos registrados</h3>
          ${table({ cols: [{ h: 'Fecha', r: (p) => fmtDay(p.paid_at) }, { h: 'Importe', num: true, r: (p) => fmtMoney(p.amount_cents, p.currency) }, { h: 'Método', r: (p) => esc(p.method) }, { h: 'Periodo', r: (p) => `${fmtDay(p.period_start)} → ${fmtDay(p.period_end)}` }, { h: 'Notas', r: (p) => `${esc(p.notes || '')}<span class="sub">${esc(p.recorded_by || '')}</span>` }], rows: d.payments, empty: 'Ningún pago registrado.' })}
        </div>
      </div>
    </div>
    <div class="card"><h2>${I18N.lang === 'en' ? 'Publications' : 'Publicaciones'} (${d.offers.length})</h2>
      ${table({ cols: [
        { h: 'Publicación', r: (o) => `${KIND_ICON[o.kind]} <span class="title">${esc(o.title)}</span>` },
        { h: 'Estado', r: (o) => `${tag(o.status)} ${modTag(o.moderation_status)} ${o.is_boosted ? '<span class="tag">boost</span>' : ''}` },
        { h: 'Cuándo', r: (o) => `<span class="nowrap">${fmtDate(o.kind === 'flash_offer' ? o.redeem_end_at : o.event_at, tz)}</span>` },
        { h: 'Vistas', num: true, r: (o) => fmtNum(o.views_count) }, { h: 'Canjes', num: true, r: (o) => `${o.redemptions_count}${o.max_redemptions ? ` / ${o.max_redemptions}` : ''}` },
        { h: 'Creada', r: (o) => fmtDay(o.created_at, tz) },
      ], rows: d.offers, onRow: true, empty: 'Este negocio no ha publicado nada.' })}
    </div>
    <div class="grid2">
      <div class="card"><h2>${I18N.lang === 'en' ? 'Reviews' : 'Reseñas'} (${d.reviews.length})</h2>${d.reviews.length ? d.reviews.map((r) => `<div class="item" style="grid-template-columns:1fr"><div><span class="stars">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span> <span class="muted small">${esc(r.user_email || '')} · ${ago(r.created_at)}</span><p>${esc(r.comment || '')}</p><div class="actions"><button class="btn sm bad" data-delreview="${r.id}">Borrar…</button></div></div></div>`).join('') : '<p class="muted">Sin reseñas.</p>'}</div>
      <div class="card"><h2>${I18N.lang === 'en' ? 'News' : 'Novedades'} (${d.posts.length})</h2>${d.posts.length ? d.posts.map((p) => `<div class="item">${p.image_url ? `<img src="${esc(p.image_url)}" alt="">` : `<div class="ph">${ms('article')}</div>`}<div><span class="muted small">${ago(p.created_at)}</span><p>${esc(p.body || '')}</p><div class="actions"><button class="btn sm bad" data-delpost="${p.id}">Borrar…</button></div></div></div>`).join('') : '<p class="muted">Sin novedades.</p>'}</div>
    </div>
    <div id="sorteosNegocio"></div>
    <div id="cerradoNegocio"></div>
    <div class="grid2">
      <div class="card"><h2>${I18N.lang === 'en' ? 'Related reports' : 'Denuncias relacionadas'} (${d.reports.length})</h2>${d.reports.length ? table({ cols: [{ h: 'Sobre', r: (r) => tag(r.target_type, 'dim') }, { h: 'Motivo', r: (r) => `${esc(r.reason)}<span class="sub">${esc(r.details || '')}</span>` }, { h: 'Estado', r: (r) => tag(r.status) }, { h: 'Fecha', r: (r) => fmtDay(r.created_at) }], rows: d.reports }) : '<p class="muted">Ninguna.</p>'}<p style="margin:10px 0 0"><a class="link" href="/denuncias">Ir a denuncias →</a></p></div>
      <div class="card"><h2>Registro de cambios</h2>${auditList(d.audit)}</div>
    </div>
    ${zonaDelicada(`${b.closed_permanently_at ? '<button class="btn" data-a="reopen">Reabrir…</button>' : '<button class="btn bad ghost" data-a="closed">Marcar como cerrado…</button>'}
      ${baja ? '' : '<button class="btn bad" data-a="delete">Dar de baja el negocio…</button>'}`, I18N.lang === 'en'
      ? '<b>Mark as closed</b>: only if it has closed for good (to take it down for breaking the rules, use “Deactivate” in More actions); asks how we know. <b>Remove</b>: with 30 days’ notice and the reason (P2B), or now only for an Art. 4(4) cause; you type DELETE and confirm your password.'
      : '<b>Marcar como cerrado</b>: solo si ha cerrado de verdad (para quitarlo por incumplir las normas, «Desactivar» en «Más acciones»); pide cómo lo sabemos. <b>Dar de baja</b>: con 30 días de preaviso y el motivo (P2B), o en el acto solo por una causa del art. 4.4; pide escribir ELIMINAR y tu contraseña.')}`;
  $$('#view tr.row').forEach((tr) => { tr.onclick = () => go(`/publicaciones/${d.offers[tr.dataset.i].id}`); });
  // Cada acción bloquea su botón (o su desplegable) mientras trabaja: un
  // doble clic no la manda dos veces.
  $$('[data-role]').forEach((sel) => { let antes = sel.value; sel.onchange = () => esperando(sel, async () => { try { await rpc('admin_set_member_role', { p_business: id, p_user: sel.dataset.role, p_role: sel.value }); antes = sel.value; toast('Rol actualizado'); } catch (e) { sel.value = antes; toast(e.message, true); } }); });
  enlazaDuplicados(v, b, duplicados);
  // Sus sorteos, con «Retirar…» (admin/sorteos.js).
  if (typeof sorteosDelNegocioAdmin === 'function') sorteosDelNegocioAdmin($('#sorteosNegocio', v), id);
  // «Estaba cerrado» (admin/cerrado.js).
  if (typeof cerradoEnFicha === 'function') cerradoEnFicha($('#cerradoNegocio', v), id).catch(() => {});
  $$('[data-rm]').forEach((btn) => { btn.onclick = () => esperando(btn, async () => { if (!await confirmDlg('Quitar del equipo', 'Esta persona dejará de poder gestionar el negocio ni validar códigos.', { danger: true, submit: 'Quitar' })) return; try { await rpc('admin_set_member_role', { p_business: id, p_user: btn.dataset.rm, p_role: null }); toast('Quitado'); route(); } catch (e) { toast(e.message, true); } }); });
  $$('[data-delreview]').forEach((btn) => { btn.onclick = () => esperando(btn, () => deleteReview(btn.dataset.delreview)); });
  $$('[data-delpost]').forEach((btn) => { btn.onclick = () => esperando(btn, () => deletePost(btn.dataset.delpost)); });
  $$('[data-a]').forEach((btn) => { btn.onclick = () => esperando(btn, () => businessAction(btn.dataset.a, b, d, { baja, retenido, tz })); });
  activaBajas(document.getElementById('view'));
  activaCambios(document.getElementById('view'));
  activaPausas(document.getElementById('view'));
  vaHasta(v);
  enfocaAviso(v);
  // «Locales pedidos que pueden ser este» (admin/crecer.js).
  if (typeof pedidosEnFicha === 'function') pedidosEnFicha(v, b).catch(() => {});
}

/** `?ver=duplicados` (o revisar, pausas, bajas): baja hasta esa tarjeta. */
function vaHasta(v) {
  const ver = params().ver;
  if (!['duplicados', 'revisar', 'pausas', 'bajas'].includes(ver)) return;
  const t = v.querySelector(`#${ver}`);
  if (!t) return;
  if (t.tagName === 'DETAILS') t.open = true;
  t.setAttribute('tabindex', '-1');
  requestAnimationFrame(() => { t.scrollIntoView({ block: 'start' }); t.focus({ preventScroll: true }); });
}

// ── Cancelaciones de suscripción ───────────────────────────────────────────
// Las pide el propietario desde «Dar de baja el negocio» (app o panel). Hasta
// que haya cobro automático, se gestionan a mano: dejar de renovar, avisar y
// marcarla aquí. Se puede deshacer antes de la fecha: entonces sale como
// «deshecha».
function tablaBajas(items, conNegocio = true) {
  const en = I18N.lang === 'en';
  const estado = (c) => (c.undone_at ? `<span class="tag dim">${en ? 'undone' : 'deshecha'}</span>`
    : c.handled_at ? `<span class="tag ok">${en ? 'handled' : 'gestionada'}</span>`
    : c.live ? `<span class="tag bad">${en ? 'pending' : 'por gestionar'}</span>` : `<span class="tag dim">${en ? 'in effect' : 'ya efectiva'}</span>`);
  return table({ cols: [
    ...(conNegocio ? [{ h: 'Negocio', r: (c) => `<a class="link" href="/negocios/${esc(c.business_id)}">${esc(c.business_name)}</a><span class="sub">${esc(c.owner_email || '')}</span>` }] : []),
    { h: en ? 'Requested' : 'Pedida', r: (c) => fmtDay(c.requested_at) },
    { h: en ? 'Effective' : 'Efectiva', r: (c) => (c.effective_on ? fmtDay(c.effective_on) : (en ? 'nothing to pay' : 'sin nada que pagar')) },
    { h: en ? 'Plan status' : 'Estado del plan', r: (c) => esc(c.sub_status || '') },
    { h: en ? 'Reason' : 'Motivo', r: (c) => `${esc(c.reason || '—')}${c.handled_note ? `<span class="sub">${esc(c.handled_note)}</span>` : ''}` },
    { h: '', r: (c) => `${estado(c)}${!c.handled_at && !c.undone_at ? ` <button class="btn sm" data-gestion="${esc(c.id)}">${en ? 'Mark as handled…' : 'Marcar gestionada…'}</button>` : ''}` },
  ], rows: items });
}
/** Una tarjeta con título; plegada (en el Resumen), se despliega al pulsarla. */
const cajaTarjeta = (id, titulo, cuerpo, plegada = false, n = 0) => (plegada
  ? `<details class="card plegable" id="${id}"><summary><h2>${titulo}${n ? ` <span class="tag">${fmtNum(n)}</span>` : ''}</h2>${ms('expand_more')}</summary>${cuerpo}</details>`
  : `<div class="card" id="${id}"><h2>${titulo}</h2>${cuerpo}</div>`);
/** «Marcar gestionada…» una cancelación. true si se hizo. */
async function gestionarBaja(id) {
  const r = await modal({ title: I18N.lang === 'en' ? 'Mark as handled' : 'Marcar como gestionada', fields: [{ name: 'note', label: I18N.lang === 'en' ? 'Note (optional, stays in the log)' : 'Nota (opcional, queda en el registro)', type: 'textarea' }], submit: I18N.lang === 'en' ? 'Mark' : 'Marcar' });
  if (!r) return false;
  try { await rpc('admin_handle_cancellation', { p_id: id, p_note: r.note || null }); toast(I18N.lang === 'en' ? 'Marked as handled' : 'Marcada como gestionada'); refreshBadges(); return true; } catch (e) { toast(e.message, true); return false; }
}
function activaBajas(caja) {
  $$('[data-gestion]', caja).forEach((btn) => { btn.onclick = () => esperando(btn, async () => { if (await gestionarBaja(btn.dataset.gestion)) route(); }); });
}

// ── «Revisar de nuevo» ─────────────────────────────────────────────────────
// Un negocio verificado que ha cambiado de nombre de forma notable, de ciudad
// o de sitio (más de 1 km). No se oculta ni pierde la verificación: se mira
// que siga siendo el mismo negocio y se marca «Revisado».
function tarjetaCambios(rows, conNegocio = true, plegada = false) {
  if (!rows.length) return '';
  const en = I18N.lang === 'en';
  const MOTIVO = { name: en ? 'new name' : 'nombre nuevo', city: en ? 'other city' : 'otra ciudad', location: en ? 'moved' : 'se ha mudado' };
  const mapa = (x) => (x?.lat != null ? ` · <a class="link" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${x.lat},${x.lng}">${en ? 'map ↗' : 'mapa ↗'}</a>` : '');
  const fila = (h, a, b2) => `<tr><th>${h}</th><td>${a}</td><td>${b2}</td></tr>`;
  const cambio = (c) => `<div class="item cambio-neg" style="grid-template-columns:1fr">
    <div>
      <h3>${conNegocio ? `<a class="link" href="/negocios/${esc(c.business_id)}">${esc(c.business_name)}</a> ` : ''}${(c.reasons || []).map((m) => `<span class="tag warn">${esc(MOTIVO[m] || m)}</span>`).join(' ')}
        ${c.reviewed_at ? `<span class="tag ok">${en ? 'reviewed' : 'revisado'}</span>` : ''}</h3>
      <div class="meta">${esc(c.changed_by_name || c.changed_by_email || '—')}${c.changed_by_role ? ` (${esc(LABELS[c.changed_by_role] ? I18N.t(LABELS[c.changed_by_role]) : c.changed_by_role)})` : ''} · ${fmtDate(c.updated_at)}${c.distance_m != null ? ` · ${(c.distance_m / 1000).toLocaleString(LOC(), { maximumFractionDigits: 1 })} km` : ''}${c.offers_moved ? ` · ${c.offers_moved} ${en ? (c.offers_moved === 1 ? 'live publication moved with it' : 'live publications moved with it') : (c.offers_moved === 1 ? 'publicación viva mudada' : 'publicaciones vivas mudadas')}` : ''}</div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th>${en ? 'Before' : 'Antes'}</th><th>${en ? 'After' : 'Después'}</th></tr></thead><tbody>
        ${fila(en ? 'Name' : 'Nombre', esc(c.before?.name || '—'), esc(c.after?.name || '—'))}
        ${fila(en ? 'Address' : 'Dirección', esc(c.before?.address || '—') + mapa(c.before), esc(c.after?.address || '—') + mapa(c.after))}
        ${fila(en ? 'City' : 'Ciudad', esc(c.before?.city || '—'), esc(c.after?.city || '—'))}
      </tbody></table></div>
      ${c.reviewed_at
        ? `<p class="muted small" style="margin:6px 0 0">${en ? 'Reviewed' : 'Revisado'} ${fmtDate(c.reviewed_at)}${c.reviewed_by_email ? ` · ${esc(c.reviewed_by_email)}` : ''}${c.review_note ? ` · ${esc(c.review_note)}` : ''}</p>`
        : `<div class="actions" style="margin-top:8px"><button class="btn sm ok" type="button" data-revisado="${esc(c.id)}">${en ? 'Reviewed…' : 'Revisado…'}</button></div>`}
    </div></div>`;
  return cajaTarjeta('revisar', `${ms('published_with_changes')} ${en ? 'Review again' : 'Revisar de nuevo'}`, `
    <p class="muted" style="margin:0 0 8px">${en
      ? 'Verified businesses that have changed their name, city or location (more than 1 km). They stay visible and verified: check it is still the same business (website, Google Maps, phone) and mark it as reviewed. If it isn’t, deactivate it or reject it from its page.'
      : 'Negocios verificados que han cambiado de nombre, de ciudad o de sitio (más de 1 km). Siguen a la vista y verificados: comprueba que sigue siendo el mismo negocio (web, Google Maps, teléfono) y márcalo como revisado. Si no lo es, desactívalo o recházalo desde su ficha.'}</p>
    ${rows.map(cambio).join('')}`, plegada, rows.filter((c) => !c.reviewed_at).length);
}
/** «Revisado…» un cambio de ficha. true si se hizo. */
async function marcarRevisado(id) {
  const en = I18N.lang === 'en';
  const r = await modal({ title: en ? 'Mark as reviewed' : 'Marcar como revisado', fields: [{ name: 'note', label: en ? 'Note (optional, stays in the log)' : 'Nota (opcional, queda en el registro)', type: 'textarea' }], submit: en ? 'Reviewed' : 'Revisado' });
  if (!r) return false;
  try { await rpc('admin_review_business_change', { p_id: id, p_note: r.note || null }); toast(en ? 'Marked as reviewed' : 'Marcado como revisado'); refreshBadges(); return true; } catch (e) { toast(e.message, true); return false; }
}
function activaCambios(caja) {
  $$('[data-revisado]', caja).forEach((btn) => { btn.onclick = () => esperando(btn, async () => { if (await marcarRevisado(btn.dataset.revisado)) route(); }); });
}

// ── En pausa por una suspensión ────────────────────────────────────────────
// Al suspender a un propietario, Klendar pausa sus negocios («cerrado hasta
// nuevo aviso»). Al levantar la suspensión, el admin decide: reabrir, o
// dejarlo cerrado y que lo abra el propietario cuando quiera.
function tarjetaPausas(rows, conTitulo = true, plegada = false) {
  if (!rows.length) return '';
  const en = I18N.lang === 'en';
  const fila = (x) => `<div class="item" style="grid-template-columns:1fr"><div>
    <h3><a class="link" href="/negocios/${esc(x.id)}">${esc(x.name)}</a>${x.city ? ` <span class="muted small">${esc(x.city)}</span>` : ''}</h3>
    <div class="meta">${en ? 'Paused since' : 'En pausa desde el'} ${fmtDate(x.suspension_paused_at)}${x.owner_email ? ` · ${en ? 'owner' : 'propietario'} <a class="link" href="/usuarios/${esc(x.owner_id)}">${esc(x.owner_email)}</a>` : ''}</div>
    ${x.owner_banned_at
      ? `<p class="muted small" style="margin:6px 0 0">${en ? 'The owner is still suspended: when you lift the suspension, you can reopen it here.' : 'El propietario sigue suspendido: cuando levantes la suspensión, podrás reabrirlo desde aquí.'}</p>`
      : `<div class="actions" style="margin-top:8px"><button class="btn sm ok" type="button" data-pausa="${esc(x.id)}" data-reabrir="1">${en ? 'Reopen' : 'Reabrir'}</button><button class="btn sm" type="button" data-pausa="${esc(x.id)}" data-reabrir="0">${en ? 'Let the owner decide' : 'Que lo decida el propietario'}</button></div>`}
  </div></div>`;
  return cajaTarjeta('pausas', `${ms('pause_circle')} ${en ? 'Paused by a suspension' : 'En pausa por una suspensión'}`, `
    ${conTitulo ? `<p class="muted" style="margin:0 0 8px">${en
      ? 'We paused these businesses when we suspended their owner, and the suspension has now been lifted. Reopen them, or leave them closed for the owner to reopen whenever they like. Their team gets a notification either way.'
      : 'Los pausamos al suspender a su propietario y la suspensión ya se ha levantado. Reábrelos, o déjalos cerrados para que los abra el propietario cuando quiera. Su equipo recibe una notificación en los dos casos.'}</p>` : ''}
    ${rows.map(fila).join('')}`, plegada, rows.length);
}
/** Reabrir un negocio en pausa por una suspensión ya levantada, o que lo decida el propietario. true si se hizo. */
async function soltarPausa(id, reabrir) {
  const en = I18N.lang === 'en';
  if (!await confirmDlg(reabrir ? (en ? 'Reopen business' : 'Reabrir negocio') : (en ? 'Let the owner decide' : 'Que lo decida el propietario'), reabrir
    ? (en ? 'It will show on Klendar again and its team will be told.' : 'Volverá a verse en Klendar y avisamos a su equipo.')
    : (en ? 'It stays “closed until further notice”, but the owner can reopen it from their dashboard whenever they like. We let them know.' : 'Sigue «cerrado hasta nuevo aviso», pero el propietario puede abrirlo desde su panel cuando quiera. Se lo decimos.'),
  { submit: reabrir ? (en ? 'Reopen' : 'Reabrir') : (en ? 'Confirm' : 'Confirmar') })) return false;
  try { await rpc('admin_release_suspension_pause', { p_business: id, p_reopen: reabrir }); toast(reabrir ? (en ? 'Business reopened' : 'Negocio reabierto') : (en ? 'Done: the owner decides' : 'Hecho: lo decide el propietario')); refreshBadges(); return true; } catch (e) { toast(e.message, true); return false; }
}
function activaPausas(caja) {
  $$('[data-pausa]', caja).forEach((btn) => { btn.onclick = () => esperando(btn, async () => { if (await soltarPausa(btn.dataset.pausa, btn.dataset.reabrir === '1')) route(); }); });
}

/** Verificar un negocio (`b`: id y nombre), con su confirmación. true si se hizo. Lo usan la
 * ficha y la bandeja del Resumen (admin/bandeja.js). */
async function verificarNegocio(b) {
  if (!await confirmDlg('Verificar negocio', I18N.lang === 'en' ? `“${esc(b.name)}” will become verified and active: its publications will appear in the app and the owner will get a notification.` : `«${esc(b.name)}» pasará a verificado y activo: sus publicaciones aparecerán en la app y el propietario recibirá una notificación.`, { submit: 'Verificar' })) return false;
  await rpcEsperado('admin_set_verification', { p_id: b.id, p_status: 'verified' }, b.verification_status ?? null); toast('Negocio verificado');
  refreshBadges();
  return true;
}
/** Rechazar un negocio con su motivo (lo recibe el propietario). true si se hizo. */
async function rechazarNegocio(b) {
  const r = await modal({ title: 'Rechazar negocio', intro: 'El propietario recibirá el motivo como notificación en la app. Sé concreto: «no encontramos el local en la dirección indicada», «faltan datos fiscales»…', fields: [
    { name: 'reason', label: 'Motivo', type: 'textarea', required: true },
    { name: 'reason_en', label: 'En inglés (opcional)', type: 'textarea', help: 'Lo recibe quien tiene la app en inglés. Si lo dejas vacío, le llega el español.' },
  ], submit: 'Rechazar', danger: true });
  if (!r) return false;
  await rpcEsperado('admin_set_verification', { p_id: b.id, p_status: 'rejected', p_reason: r.reason, p_reason_en: r.reason_en || null }, b.verification_status ?? null); toast('Negocio rechazado');
  refreshBadges();
  return true;
}

/** `baja`, `retenido` y `tz`: lo que ha leído la ficha (sin ellos, «Activar»,
 * «Reabrir…» y «Dar de baja…» fallaban siempre). */
async function businessAction(a, b, d, { baja, retenido, tz }) {
  try {
    if (a === 'closed') {
      // No es una retirada por incumplir las normas: el negocio ha cerrado.
      const r = await modal({ title: 'Marcar como cerrado', warn: I18N.lang === 'en'
        ? `Only for a business that has <b>closed for good</b> (not for breaking the rules: for that, “Deactivate”). It stops appearing on Klendar, its live publications are cancelled, bookings and unused codes are voided and each person is told; anyone with it in their favourites or with stamps gets “${esc(b.name)} has closed”, and the team is told how to let us know if it's a mistake.`
        : `Solo para un negocio que <b>ha cerrado de verdad</b> (no por incumplir las normas: para eso, «Desactivar»). Deja de salir en Klendar, se cancelan sus publicaciones vivas, se anulan las reservas y los códigos sin usar avisando a cada persona; a quien lo tiene en favoritos o tiene sellos le llega «${esc(b.name)} ha cerrado», y al equipo, cómo decirnos que es un error.`,
        fields: [{ name: 'note', label: 'Cómo lo sabemos (queda en el registro)', type: 'textarea', required: true }],
        submit: 'Marcar como cerrado', danger: true });
      if (!r) return;
      const res = await rpc('admin_mark_business_closed', { p_id: b.id, p_closed: true, p_note: r.note });
      toast(I18N.lang === 'en'
        ? `Marked as closed: ${res?.offers_cancelled ?? 0} publications cancelled, ${res?.people_notified ?? 0} people notified`
        : `Marcado como cerrado: ${res?.offers_cancelled ?? 0} publicaciones canceladas, ${res?.people_notified ?? 0} personas avisadas`);
    }
    if (a === 'reopen') {
      // Lo que lo sigue teniendo oculto, dicho antes (P06 · A-32, G4-L21).
      const sigue = retenido?.deactivation || retenido?.takedown;
      if (!await confirmDlg('Reabrir negocio', (I18N.lang === 'en' ? 'It will appear on Klendar again (if it is verified). Cancelled publications stay cancelled. The team gets a notification.' : 'Vuelve a salir en Klendar (si está verificado). Las publicaciones canceladas siguen canceladas. El equipo recibe una notificación.')
        + (sigue ? (I18N.lang === 'en' ? '<br><br><b>It stays hidden:</b> it is also deactivated or has a live report takedown. Lift that first if it should be shown.' : '<br><br><b>Seguirá sin verse:</b> además está desactivado o tiene una retirada por denuncia viva. Levántalo antes si debe verse.') : ''), { submit: 'Reabrir' })) return;
      await rpc('admin_mark_business_closed', { p_id: b.id, p_closed: false });
      toast('Negocio reabierto');
    }
    if (a === 'entity') {
      const r = await modal({ title: I18N.lang === 'en' ? 'Organisation account' : 'Cuenta de entidad',
        intro: I18N.lang === 'en'
          ? 'Councils, district councils, associations and NGOs carry their own badge on their page and publications, show up under the “Public listings” filter and, for now, pay no fee (their plan becomes the free one with no end date; a Stripe subscription stops renewing). If it stops being one, it follows the rules of any business: its province’s launch offer, or the trial it had if still running, or else it has to subscribe (otherwise it is blocked); the old Stripe subscription doesn’t come back. Only mark it once you have checked who they are.'
          : 'Ayuntamientos, juntas de distrito, asociaciones y ONG llevan su sello en la ficha y en sus publicaciones, salen en el filtro «Agenda pública» y, de momento, no pagan cuota (su plan pasa a gratis sin fecha de fin; si pagaba por Stripe, su suscripción deja de renovarse). Si deja de serlo, sigue las reglas de cualquier negocio: el «Gratis de lanzamiento» de su provincia o la prueba que tenía, si aún vale; si no, tiene que contratar (si no, se bloquea). La suscripción de Stripe de antes no vuelve. Márcala solo después de comprobar quién es.',
        fields: [{ name: 'kind', label: I18N.lang === 'en' ? 'Type' : 'Tipo', type: 'select', value: b.entity_kind || b.entity_requested || '',
          options: [['', I18N.lang === 'en' ? '— Not an organisation' : '— No es una entidad'], ...['council', 'district', 'merchants', 'neighbours', 'ngo', 'other'].map((k) => [k, nombreEntidad(k)])] }],
        submit: I18N.lang === 'en' ? 'Save' : 'Guardar' });
      if (!r) return;
      // Sin cambio, nada (antes «— No es una entidad» en un negocio que no lo
      // era decía «Ya no es una entidad», y el mismo tipo, «Marcada como entidad»).
      if ((r.kind || '') === (b.entity_kind || '')) { toast(I18N.lang === 'en' ? 'Nothing has changed.' : 'No has cambiado nada.'); return; }
      // Quitarla pide un motivo, que le llega al negocio (app y correo) con lo
      // que le queda y su fecha (migración 20261285400110). Queda en el
      // registro de actividad.
      let motivo = null;
      if (b.entity_kind && !r.kind) {
        const en = I18N.lang === 'en';
        motivo = await modal({ title: en ? 'Remove the organisation account' : 'Quitar la cuenta de entidad',
          warn: en
            ? `The owner and managers of <b>${esc(b.name)}</b> get a notification and the owner an email, in their language, with the reason and the plan it is left with and its date (its province’s launch offer, the trial it had, or “choose your plan”; with no plan it is blocked). They can reply to the email if they think it’s a mistake.`
            : `Al propietario y a los encargados de <b>${esc(b.name)}</b> les llega un aviso en la app y al propietario un correo, en su idioma, con el motivo y el plan que le queda y su fecha (el «Gratis de lanzamiento» de su provincia, la prueba que tenía o «elige tu plan»; sin plan, se bloquea). Pueden responder al correo si creen que es un error.`,
          fields: [
            { name: 'reason', label: en ? 'Reason (the business will see it)' : 'Motivo (lo verá el negocio)', type: 'textarea', required: true },
            { name: 'reason_en', label: en ? 'Reason in English (optional)' : 'Motivo en inglés (opcional)', type: 'textarea', help: en ? 'For whoever uses Klendar in English, French, German or Italian. If left empty, they get the Spanish one.' : 'Lo recibe quien tiene Klendar en inglés, francés, alemán o italiano. Si lo dejas vacío, le llega el español.' },
          ],
          submit: en ? 'Remove and notify' : 'Quitar y avisar', danger: true });
        if (!motivo) return;
      }
      // El motivo solo al quitarla (así, ponerla vale también con la base de antes).
      const res = await rpc('admin_set_entity', { p_business: b.id, p_kind: r.kind || null,
        ...(motivo ? { p_reason: motivo.reason, p_reason_en: motivo.reason_en || null } : {}) });
      if (r.kind) toast(I18N.lang === 'en' ? 'Marked as an organisation' : 'Marcada como entidad');
      else if (!motivo) toast(I18N.lang === 'en' ? 'No longer an organisation' : 'Ya no es una entidad');
      else {
        const en = I18N.lang === 'en';
        const hasta = res?.until ? fmtDay(res.until + 'T12:00:00') : '';
        const queda = {
          launch_free: en ? `launch offer until ${hasta}` : `«Gratis de lanzamiento» hasta el ${hasta}`,
          trial: en ? `trial until ${hasta}` : `prueba hasta el ${hasta}`,
          free: en ? `free until ${hasta}` : `gratis hasta el ${hasta}`,
          period: en ? `paid until ${hasta}` : `pagado hasta el ${hasta}`,
          none: en ? 'no plan: it has to choose one' : 'sin plan: tiene que elegir uno',
          blocked: en ? 'no plan: blocked until it chooses one' : 'sin plan: bloqueado hasta que elija uno',
          kept: en ? 'its plan stays as it was' : 'su plan sigue como estaba',
        }[res?.plan] || '';
        toast((en ? 'No longer an organisation; notified' : 'Ya no es una entidad; avisado') + (queda ? ` · ${queda}` : ''));
      }
    }
    if (a === 'sensitive') {
      // EIPD PA-39 a mano: motivo obligatorio al poner y al quitar; queda en
      // el registro de actividad (admin_set_sensitive, 20261299200000).
      const en = I18N.lang === 'en';
      const poner = !b.sensitive_manual;
      const r = await modal({
        title: poner ? (en ? 'Treat as a sensitive place' : 'Tratar como sitio sensible') : (en ? 'Remove the sensitive-place mark' : 'Quitar la marca de sitio sensible'),
        intro: poner
          ? (en
            ? 'For a business whose category doesn’t say so but where going there can reveal someone’s health, beliefs, ideas or sexual orientation (a religious bookshop, an LGBTI association registered as a bar…). It is treated like healthcare centres and organisations: no list of regulars, friends don’t see plans there and it doesn’t count in “You went together”, and its notifications show no name on the lock screen. The business gets no notification; in “Thank your regulars” it will see it has no list.'
            : 'Para un negocio cuya categoría no lo dice pero donde ir puede revelar la salud, las creencias, las ideas o la orientación sexual de alguien (una librería religiosa, una asociación LGTBI dada de alta como bar…). Se trata como los centros sanitarios y las entidades: sin lista de habituales, sus planes no los ven los amigos ni cuentan en «Habéis ido juntos», y sus avisos salen sin nombre en la pantalla de bloqueo. Al negocio no le llega ningún aviso; en «Agradecer a los habituales» verá que no tiene lista.')
          : (en
            ? 'It goes back to what its category says (a healthcare centre or an organisation is still sensitive on its own). Notifications already sent without a name stay as they were.'
            : 'Vuelve a lo que diga su categoría (un centro sanitario o una entidad siguen siendo sensibles por sí mismos). Los avisos que ya salieron sin nombre se quedan así.'),
        fields: [{ name: 'reason', label: en ? 'Reason (only admins see it; it stays in the log)' : 'Motivo (solo lo ve administración; queda en el registro)', type: 'textarea', required: true }],
        submit: poner ? (en ? 'Mark as sensitive' : 'Marcar como sensible') : (en ? 'Remove the mark' : 'Quitar la marca'), danger: !poner });
      if (!r) return;
      const res = await rpc('admin_set_sensitive', { p_business: b.id, p_on: poner, p_reason: r.reason });
      toast(poner
        ? (en ? 'Treated as a sensitive place' : 'Tratado como sitio sensible')
        : res?.sensitive
          ? (en ? 'Mark removed; still sensitive because of its category' : 'Marca quitada; sigue siendo sensible por su categoría')
          : (en ? 'Mark removed' : 'Marca quitada'));
    }
    if (a === 'verify' || a === 'reject') {
      // Uno pendiente: decidido, al siguiente (como en «Pendiente de ti»).
      const estaba = !['verified', 'rejected'].includes(b.verification_status);
      if (!await (a === 'verify' ? verificarNegocio(b) : rechazarNegocio(b))) return;
      if (estaba) { await alSiguiente('negocios', b.id); return; }
    }
    if (a === 'active') {
      const en = I18N.lang === 'en';
      if (b.is_active) {
        // Con motivo, que llega al propietario y a los encargados (aviso y
        // correo) con cómo pedir que lo revisemos (P06 · A-16; P2B art. 4 y
        // DSA art. 17).
        const r = await modal({ title: 'Desactivar negocio', warn: en
          ? 'The business and its publications will stop showing in the app until you activate it again. Unused bookings and codes, rewards (stamps and points), pre-orders, birthday gifts and the waiting lists are cancelled, and we let each person know with a generic reason (reports are never mentioned). The owner and managers get the reason below, by notification and email, and how to ask us to review it. Nothing is deleted.'
          : 'El negocio y sus publicaciones dejarán de verse en la app hasta que lo actives de nuevo. Las reservas y los códigos sin usar, los premios (de sellos y de puntos), los encargos, los regalos de cumpleaños y las listas de espera se anulan y avisamos a cada persona con un motivo genérico (nunca se habla de denuncias). Al propietario y a los encargados les llega el motivo de abajo, por aviso y correo, y cómo pedir que lo revisemos. No se borra nada.',
          fields: [{ name: 'reason', label: en ? 'Reason (the owner and managers receive it)' : 'Motivo (lo reciben el propietario y los encargados)', type: 'textarea', required: true }],
          submit: 'Desactivar', danger: true });
        if (!r) return;
        try {
          await rpc('admin_set_business_active', { p_id: b.id, p_active: false, p_reason: r.reason });
        } catch (e) {
          // Sin la migración de P06 (prod antes de que la lance Iván): como antes, sin motivo.
          if (!/admin_set_business_active|PGRST202|schema cache/i.test(String(e?.message || e?.code || ''))) throw e;
          await rpc('admin_set_business_active', { p_id: b.id, p_active: false });
        }
        toast('Negocio desactivado');
      } else {
        // Al activar, lo que lo mantenía oculto (G4-L21): una retirada por
        // denuncia viva no se levanta sola.
        const k = retenido?.takedown;
        if (k && !await confirmDlg('Activar', en
          ? `It also has a live report takedown (${esc(k.status)}) since ${fmtDate(k.created_at, tz)}: activating it doesn’t lift it. Resolve it in “Reports” if it should be shown.`
          : `Tiene además una retirada por denuncia viva (${esc(k.status)}) desde el ${fmtDate(k.created_at, tz)}: activarlo no la levanta. Resuélvela en «Denuncias» si debe verse.`, { submit: 'Activar' })) return;
        await rpc('admin_set_business_active', { p_id: b.id, p_active: true }); toast('Negocio activado');
      }
    }
    if (a === 'edit') {
      const cats = await rpc('admin_categories');
      const r = await modal({ title: 'Editar ficha', fields: [
        { grupo: 'Lo básico', cols: 2, campos: [
          { name: 'name', label: 'Nombre', value: b.name, required: true },
          { name: 'category_id', label: 'Categoría', type: 'select', value: b.category_id || '', options: [['', '—'], ...cats.map((c) => [c.id, (c.names?.[I18N.lang] || c.names?.es || c.slug)])] },
          // Hasta dos más (migración 20261275100010 de la app). Sin la
          // columna (una base vieja), no salen.
          ...(Array.isArray(b.extra_category_ids) ? [1, 2].map((n) => ({ name: `extra_${n}`, label: `${I18N.t('Otra categoría')} ${n}`, type: 'select',
            value: b.extra_category_ids[n - 1] || '', options: [['', '—'], ...cats.map((c) => [c.id, (c.names?.[I18N.lang] || c.names?.es || c.slug)])] })) : []),
          { name: 'description', label: 'Descripción', type: 'textarea', value: b.description },
        ] },
        { grupo: 'Dónde está', cols: 2, campos: [
          { name: 'address', label: 'Dirección', value: b.address }, { name: 'city', label: 'Ciudad', value: b.city },
        ] },
        { grupo: 'Contacto', cols: 2, campos: [
          { name: 'phone', label: 'Teléfono', value: b.phone }, { name: 'contact_email', label: 'Email de contacto', type: 'email', value: b.contact_email },
          { name: 'website', label: 'Web', type: 'url', value: b.website, ancho: true },
        ] },
        { grupo: 'Datos fiscales', cols: 2, plegado: false, campos: [
          { name: 'tax_id', label: 'CIF / NIF', value: b.tax_id },
        ] },
        { grupo: 'Posición en el mapa', cols: 2, plegado: true, nota: 'Solo si hay que corregir la posición en el mapa.', campos: [
          { name: 'lat', label: 'Latitud', value: b.lat ?? '' }, { name: 'lng', label: 'Longitud', value: b.lng ?? '' },
        ] },
      ] });
      if (!r) return;
      const patch = { ...r };
      if (!patch.lat || !patch.lng) { delete patch.lat; delete patch.lng; }
      delete patch.extra_1; delete patch.extra_2;
      if (Array.isArray(b.extra_category_ids)) patch.extra_category_ids = [r.extra_1, r.extra_2].filter((x) => x && x !== r.category_id);
      await rpc('admin_update_business', { p_id: b.id, p_patch: patch }); toast('Ficha actualizada');
    }
    if (a === 'sitio') {
      const r = await modal({ title: 'El sitio', intro: esc(I18N.t('Lo que marca el negocio en «Tu ficha»: sale en su ficha y en los filtros.')),
        fields: SITIO_ADMIN.map(([k, n]) => ({ name: `s_${k}`, label: n, type: 'checkbox', value: (b.amenities || []).includes(k) })) });
      if (!r) return;
      await rpc('set_business_amenities', { p_business: b.id, p_amenities: SITIO_ADMIN.map(([k]) => k).filter((k) => r[`s_${k}`]) });
      toast('Ficha actualizada');
    }
    if (a === 'plan') {
      const plans = await rpc('admin_plans');
      const cur = d.subscriptions.find((s) => ['trial', 'active', 'past_due'].includes(s.status));
      const r = await modal({ title: 'Cambiar plan', intro: 'Se cierra la suscripción vigente y se abre una nueva desde hoy (queda el histórico).', fields: [
        // Los planes retirados (`is_offered` = false, p. ej. «Fundador») solo salen a quien ya lo tiene.
        { name: 'plan', label: 'Plan', type: 'select', value: cur?.plan || 'standard', options: plans.filter((p) => p.is_offered !== false || p.slug === cur?.plan).map((p) => [p.slug, `${p.names?.es || p.slug} · ${fmtMoney(p.price_cents)}/${I18N.lang === 'en' ? 'month' : 'mes'}`]) },
        { name: 'status', label: 'Estado', type: 'select', value: 'active', options: [['active', 'Activa (pagada)'], ['trial', 'Prueba gratuita'], ['past_due', 'Impagada'], ['cancelled', 'Cancelada']] },
        { name: 'period_end', label: 'Fin del periodo', type: 'date', value: cur?.period_end || '', help: 'Vacío = sin fecha de fin. «Gratis de lanzamiento»: como pronto dentro de 30 días (se avisa al negocio al momento por push, correo y en «Mi negocio», y otra vez 7 días y 1 día antes).' },
        { name: 'method', label: 'Forma de pago', type: 'select', value: ['transfer', 'cash', 'card', 'none'].includes(cur?.payment_method) ? cur.payment_method : 'transfer', options: [['transfer', 'Transferencia'], ['cash', 'Efectivo'], ['card', 'Tarjeta'], ['none', 'Ninguna']] },
      ] });
      if (!r) return;
      await rpc('admin_set_subscription', { p_business: b.id, p_plan_slug: r.plan, p_status: r.status, p_period_end: r.period_end || null, p_payment_method: r.method }); toast('Plan actualizado');
    }
    if (a === 'pay') {
      // Hoy y dentro de un mes, en días de Madrid (no en UTC).
      const today = diaMadridISO(); const [ay, am, ad] = today.split('-').map(Number);
      const next = new Date(Date.UTC(ay, am, Math.min(ad, new Date(Date.UTC(ay, am + 1, 0)).getUTCDate())));
      const r = await modal({ title: 'Registrar pago', intro: 'Anota un cobro recibido (transferencia, efectivo…). La suscripción pasa a activa y su fin se amplía hasta el fin del periodo pagado.', fields: [
        { name: 'amount', label: 'Importe (€)', type: 'number', step: '0.01', required: true, placeholder: '19,90' },
        { name: 'method', label: 'Forma de pago', type: 'select', value: 'transfer', options: [['transfer', 'Transferencia'], ['cash', 'Efectivo'], ['card', 'Tarjeta']] },
        { name: 'start', label: 'Inicio del periodo pagado', type: 'date', value: today, required: true }, { name: 'end', label: 'Fin del periodo pagado', type: 'date', value: next.toISOString().slice(0, 10), required: true },
        { name: 'notes', label: 'Notas (nº de factura, referencia…)' },
      ] });
      if (!r) return;
      await rpc('admin_record_payment', { p_business: b.id, p_amount_cents: Math.round(parseFloat(r.amount.replace(',', '.')) * 100), p_method: r.method, p_period_start: r.start, p_period_end: r.end, p_notes: r.notes || null }); toast('Pago registrado');
    }
    if (a === 'delete') {
      // La baja la decide Klendar (TANDA 2; Reglamento P2B, arts. 4.1, 4.2 y
      // 4.4): con 30 días de preaviso (bloqueado desde hoy, el propietario
      // descarga los datos) o, solo por una causa del art. 4.4, en el acto.
      const en = I18N.lang === 'en';
      if (baja) throw new Error(en ? 'This business is already being removed: undo it first.' : 'Este negocio ya tiene una baja en marcha: deshazla primero.');
      const r = await modal({ title: en ? 'Remove the business' : 'Dar de baja el negocio',
        warn: en
          ? 'With notice: it stays visible and working for 30 days and is then deleted; only what is set for after that day is cancelled (each person is told). Grave: hidden from today. Either way: from today no new passes, no one joins the team, Klendar stops charging (with notice, the unused part of what was paid is refunded), the owner gets the reason and can download the data, and the team, promoters and people with passes, points or stamps are told. It can be undone until then. Without notice, only for an Art. 4(4) P2B cause: deleted now.'
          : 'Con preaviso: sigue a la vista y funcionando 30 días y después se borra; solo se anula lo que es para después de ese día (avisando a cada persona). Grave: oculto desde hoy. En los dos: desde hoy no se venden bonos ni entra nadie al equipo, Klendar deja de cobrar (con preaviso, se devuelve la parte no usada de lo pagado), al propietario le llega el motivo y puede descargar los datos, y se avisa al equipo, a los RRPP y a quien tiene bonos, puntos o sellos. Se puede deshacer hasta entonces. Sin preaviso, solo por una causa del art. 4.4 del P2B: se borra ya.',
        fields: [
          { name: 'cause', label: en ? 'How' : 'Cómo', type: 'select', value: 'notice', options: [
            ['notice', en ? 'With 30 days’ notice (stays visible)' : 'Con 30 días de preaviso (sigue a la vista)'],
            ['grave', en ? 'Serious breach: suspended now, deleted in 30 days (Art. 4(2))' : 'Incumplimiento grave: suspendido ya, borrado en 30 días (art. 4.2)'],
            ['legal', en ? 'Now: a legal obligation (Art. 4(4)(a))' : 'Ya: obligación legal (art. 4.4.a)'],
            ['imperative', en ? 'Now: an overriding reason under the law (Art. 4(4)(b))' : 'Ya: razón imperativa de la ley (art. 4.4.b)'],
            ['repeated', en ? 'Now: repeated breaches (Art. 4(4)(c))' : 'Ya: incumplimientos repetidos (art. 4.4.c)'],
          ] },
          { name: 'reason', label: en ? 'Reason (the owner receives it, by notification and email)' : 'Motivo (lo recibe el propietario, por aviso y correo)', type: 'textarea', required: true },
        ],
        submit: en ? 'Remove' : 'Dar de baja', danger: true, confirmWord: en ? 'DELETE' : 'ELIMINAR' });
      if (!r || !await confirmaIdentidad()) return;
      let res;
      try {
        res = await rpc('admin_terminate_business', { p_id: b.id, p_reason: r.reason, p_cause: r.cause });
      } catch (e) {
        // Sin la migración de la tanda 2 (prod antes de que la lance Iván):
        // no se borra en el acto, se dice qué falta.
        if (/admin_terminate_business|PGRST202|schema cache/i.test(String(e?.message || e?.code || ''))) {
          throw new Error(en ? 'Missing the app’s Tanda 2 migration (20261299700200) in this database: nothing has been deleted.' : 'Falta la migración de la tanda 2 de la app (20261299700200) en esta base: no se ha borrado nada.');
        }
        throw e;
      }
      if (res?.deleted) { toast(en ? 'Business deleted' : 'Negocio eliminado'); go('/negocios'); return; }
      toast(res?.visible === false || r.cause === 'grave'
        ? (en ? 'Removal under way: hidden now, deleted in 30 days' : 'Baja en marcha: oculto ya, se borra en 30 días')
        : (en ? 'Removal under way: visible until it is deleted in 30 days' : 'Baja en marcha: a la vista hasta que se borre en 30 días'));
    }
    if (a === 'undoterm') {
      const en = I18N.lang === 'en';
      if (!await confirmDlg(en ? 'Undo the removal' : 'Deshacer la baja', en ? 'It will be shown on Klendar again (if it was active and nothing else keeps it hidden) and the owner, the team, promoters and people with something live are told. Cancelled bookings and codes are not restored. If Klendar had already stopped charging, the subscription stays cancelled (and any refund stays refunded): it isn’t blocked until the day it would have been deleted, and the owner is asked to take out the plan again.' : 'Vuelve a verse en Klendar (si estaba activo y nada más lo tiene oculto) y se avisa al propietario, al equipo, a los RRPP y a quien tiene algo vivo. Las reservas y los códigos anulados no vuelven. Si Klendar ya había dejado de cobrar, la suscripción sigue cancelada (y lo devuelto, devuelto): no se bloquea hasta el día en que se iba a borrar y se le pide al propietario que vuelva a contratar el plan.', { submit: en ? 'Undo' : 'Deshacer' })) return;
      await rpc('admin_cancel_business_termination', { p_id: b.id });
      toast(en ? 'Removal undone' : 'Baja deshecha');
    }
    if (a === 'notify') {
      const r = await modal({ title: 'Notificación al equipo del negocio', intro: 'Lo reciben el propietario y los encargados como notificación (y push si la tienen activada).', fields: CAMPOS_AVISO, submit: 'Enviar' });
      if (!r) return;
      const ids = d.members.filter((m) => ['owner', 'manager'].includes(m.role)).map((m) => m.user_id);
      const n = await enviaAviso({ p_audience: 'ids', p_user_ids: ids, ...textosAviso(r), p_route: '/my-business/' + b.id }); toast(I18N.lang === 'en' ? `Notification sent to ${n} ${n === 1 ? 'person' : 'people'}` : `Notificación enviada a ${n} ${n === 1 ? 'persona' : 'personas'}`);
    }
    if (a === 'owner') { await cambiarPropietario(b, d); return; }
    if (a === 'addmember') {
      const r = await modal({ title: 'Añadir persona al equipo', intro: 'Escribe el email exacto con el que creó su cuenta.', fields: [{ name: 'email', label: 'Email del usuario', type: 'email', required: true }, { name: 'role', label: 'Rol', type: 'select', value: 'staff', options: [['staff', 'Empleado (valida códigos)'], ['manager', 'Encargado (gestiona publicaciones)']] }], submit: 'Añadir' });
      if (!r) return;
      const u = await rpc('admin_users', { p_query: r.email, p_limit: 50 });
      const found = u.rows.find((x) => (x.email || '').toLowerCase() === r.email.trim().toLowerCase());
      if (!found) throw new Error('No existe ningún usuario con ese email.');
      await rpc('admin_set_member_role', { p_business: b.id, p_user: found.id, p_role: r.role }); toast('Añadido al equipo');
    }
    route();
  } catch (e) { toast(e.message, true); }
}

/** «Cambiar propietario…» (G4-G1, migración 20261299800200 de la app): a
 * alguien del equipo o a otra cuenta por su correo, con motivo obligatorio,
 * una confirmación que dice qué pasa, «Confirma que eres tú» y aviso (app y
 * correo) al propietario anterior y al nuevo. Queda en el registro. */
async function cambiarPropietario(b, d) {
  const en = I18N.lang === 'en';
  const otros = d.members.filter((m) => m.role !== 'owner');
  const r = await modal({
    title: en ? 'Change the owner' : 'Cambiar el propietario',
    intro: esc(en
      ? `Whoever becomes the owner sees the tax ID and customer data of “${b.name}”, manages its team and can close it down. Only do it with proof (a sale, a deed, a written request from the current owner…).`
      : `Quien pase a ser propietario ve el NIF y los datos de clientes de «${b.name}», gestiona su equipo y puede darlo de baja. Hazlo solo con una prueba (una venta, una escritura, una petición por escrito de quien lo es ahora…).`),
    fields: [
      ...(otros.length ? [{ name: 'member', label: en ? 'Someone on the team' : 'Alguien del equipo', type: 'select', value: '',
        options: [['', en ? '— Another account (email below) —' : '— Otra cuenta (correo abajo) —'], ...otros.map((m) => [m.user_id, `${m.display_name || m.email || m.user_id} · ${LABELS[m.role] || m.role}`])] }] : []),
      { name: 'email', label: en ? 'Or the exact email of their account' : 'O el correo exacto de su cuenta', type: 'email' },
      { name: 'reason', label: en ? 'Reason (both people will see it)' : 'Motivo (lo verán las dos personas)', type: 'textarea', required: true },
      { name: 'keep', label: en ? 'Leave the current owner on the team as a manager' : 'Dejar a quien es propietario ahora en el equipo como encargado', type: 'checkbox', value: true },
    ],
    submit: en ? 'Continue' : 'Seguir',
  });
  if (!r) return;
  if ((r.reason || '').trim().length < 5) throw new Error(en ? 'Write a reason (at least 5 characters).' : 'Escribe un motivo (5 caracteres como mínimo).');
  let nuevo = otros.find((m) => m.user_id === r.member);
  if (!nuevo) {
    const email = (r.email || '').trim().toLowerCase();
    if (!email) throw new Error(en ? 'Choose someone on the team or write an email.' : 'Elige a alguien del equipo o escribe un correo.');
    const u = await rpc('admin_users', { p_query: email, p_limit: 50 });
    const f = (u.rows || []).find((x) => (x.email || '').toLowerCase() === email);
    if (!f) throw new Error(RPC_ERRORS.user_not_found);
    nuevo = { user_id: f.id, email: f.email, display_name: f.display_name };
  }
  const quien = nuevo.display_name || nuevo.email || nuevo.user_id;
  const antes = b.owner_email || b.owner_name || '—';
  if (!await confirmDlg(en ? 'Confirm the change of owner' : 'Confirma el cambio de propietario', esc(en
    ? `${quien} becomes the owner of “${b.name}” instead of ${antes}. ${r.keep ? `${antes} stays on the team as a manager.` : `${antes} leaves the team.`} Both are told by notification and email, with the reason. Pending handovers are cancelled.`
    : `${quien} pasa a ser propietario de «${b.name}» en lugar de ${antes}. ${r.keep ? `${antes} sigue en el equipo como encargado.` : `${antes} sale del equipo.`} Se avisa a los dos por notificación y correo, con el motivo. Los traspasos pendientes se anulan.`),
  { danger: true, submit: en ? 'Change owner' : 'Cambiar propietario' })) return;
  if (!await confirmaIdentidad()) return;
  try {
    await rpc('admin_change_business_owner', { p_business: b.id, p_user: nuevo.user_id, p_reason: r.reason.trim(), p_keep_previous: !!r.keep });
  } catch (e) {
    // Sin la migración (prod antes de que la lance Iván): no se cambia nada
    // y se dice qué falta; el desplegable de antes ya no lo hace.
    if (/admin_change_business_owner|PGRST202|schema cache/i.test(String(e?.codigo || e?.message || ''))) {
      throw new Error(en ? 'Missing the app’s migration 20261299800200 in this database: nothing has been changed.' : 'Falta la migración 20261299800200 de la app en esta base: no se ha cambiado nada.');
    }
    throw e;
  }
  toast(en ? 'Owner changed: both have been told' : 'Propietario cambiado: se ha avisado a los dos');
  route();
}

/** La baja decidida por Klendar en marcha: causa, motivo, fecha y «Deshacer». */
function tarjetaBajaKlendar(t, tz) {
  const en = I18N.lang === 'en';
  const causa = {
    notice: en ? 'with notice' : 'con preaviso',
    grave: en ? 'serious breach (suspended)' : 'incumplimiento grave (suspendido)',
  }[t.cause] || t.cause;
  return `<div class="card" style="border-color:var(--bad)"><h2>${en ? 'Removal under way' : 'Baja en marcha'}</h2>
    <p style="margin:0 0 6px"><b>${esc(causa)}</b> · ${en ? 'deleted on' : 'se borra el'} ${fmtDay(t.delete_at, tz)} · ${en ? 'since' : 'desde el'} ${fmtDay(t.created_at, tz)}</p>
    <p class="muted" style="margin:0 0 10px">${en ? 'Reason' : 'Motivo'}: ${esc(t.reason || '')}</p>
    ${t.refund_cents || t.manual_refund_cents ? `<p class="muted" style="margin:0 0 10px">${t.refund_cents ? `${en ? 'Refunded through Stripe' : 'Devuelto por Stripe'}: ${fmtMoney(t.refund_cents)}` : ''}${t.refund_cents && t.manual_refund_cents ? ' · ' : ''}${t.manual_refund_cents ? `${en ? 'To refund by hand' : 'A devolver a mano'}: ${fmtMoney(t.manual_refund_cents)}` : ''}</p>` : ''}
    <button class="btn" data-a="undoterm">${en ? 'Undo the removal…' : 'Deshacer la baja…'}</button></div>`;
}

function auditList(list) {
  if (!list || !list.length) return '<p class="muted">Sin cambios registrados.</p>';
  return `<ul style="margin:0;padding-left:18px;font-size:14px">${list.map((l) => { const det = detalleRegistro(l.details); return `<li><b>${esc(accionRegistro(l))}</b> <span class="muted">· ${esc(l.admin_email || '')} · ${fmtDate(l.created_at)}</span>${det ? `<div class="muted small">${esc(det)}</div>` : ''}</li>`; }).join('')}</ul>`;
}
const ACTIONS = {
  'business.verification': 'Verificación de negocio', 'business.activate': 'Negocio activado', 'business.deactivate': 'Negocio desactivado', 'business.update': 'Ficha editada', 'business.member': 'Equipo modificado',
  'business.subscription': 'Cambio de plan', 'business.payment': 'Pago registrado', 'offer.moderation': 'Moderación de publicación', 'offer.status': 'Estado de publicación', 'offer.boost': 'Boost de publicación',
  'report.resolve': 'Denuncia resuelta', 'report.group': 'Denuncias resueltas en bloque', 'review.delete': 'Reseña borrada', 'post.delete': 'Novedad borrada', 'user.ban': 'Usuario suspendido', 'user.unban': 'Usuario reactivado', 'user.premium': 'Premium cambiado',
  'user.type': 'Tipo de cuenta cambiado', 'user.email_change': 'Correo de la cuenta cambiado', 'business.closed': 'Negocio cerrado de verdad', 'business.reopen': 'Negocio reabierto (admin)', 'user.birth_date': 'Fecha de nacimiento corregida', 'user.delete': 'Cuenta eliminada', 'notification.send': 'Notificación enviada', 'push.retry': 'Push reintentado', 'config.set': 'Configuración cambiada', 'plan.upsert': 'Plan guardado',
  'category.upsert': 'Categoría guardada', 'category.delete': 'Categoría borrada', 'admin.add': 'Administrador añadido', 'admin.remove': 'Administrador quitado', 'maintenance.expire_offers': 'Caducidad forzada',
  'business_message_approve': 'Mensaje a clientes aprobado', 'business_message_reject': 'Mensaje a clientes rechazado', 'collection_save': 'Colección guardada', 'collection_delete': 'Colección borrada',
  'feedback.update': 'Sugerencia actualizada', 'feedback.delete': 'Sugerencia borrada',
  'web_error.resolve': 'Error de la web resuelto', 'giveaway.remove': 'Sorteo retirado',
  'business.delete': 'Negocio eliminado (admin)', 'business.self_delete': 'Negocio eliminado por su propietario', 'user.self_delete': 'Cuenta eliminada por su titular', 'subscription.cancel_handled': 'Cancelación de suscripción gestionada',
  // Las demás que escribe la base (revisión del admin, 20-11: el Registro ya no enseña códigos).
  'agenda.removed': 'Agenda importada retirada', agenda_source: 'Fuente de agenda cambiada', 'billing.run': 'Cobro comprobado a mano', 'billing.price': 'Precio del plan cambiado',
  'business_terms.launch': 'Aviso de condiciones enviado', 'business_terms.withdraw_part': 'Parte de las condiciones retirada',
  'business.terminate': 'Baja decidida por Klendar', 'business.terminate_cancel': 'Baja deshecha', 'user.warning': 'Aviso a la cuenta', 'user.no_reports': 'Sin denuncias unos días', 'user.no_reports_lift': 'Vuelve a poder denunciar', 'business.billing_unblock': 'Negocio desbloqueado (cobro)', 'business.suspension_pause': 'Negocio en pausa por una suspensión', 'business.suspension_release': 'Pausa por suspensión levantada',
  'business.change_reviewed': 'Cambio de ficha revisado', 'business.claim_approve': 'Reclamación aprobada', 'business.claim_reject': 'Reclamación rechazada',
  'business.merge': 'Fichas fusionadas', 'business.not_duplicate': 'Marcado como no duplicado', 'business.withdraw_live': 'Publicaciones vivas retiradas', 'business.payment': 'Pago registrado',
  'collection_item_remove': 'Quitado de una colección', 'content.approve': 'Texto aprobado', 'content.reject': 'Texto rechazado',
  'media.approve': 'Foto o vídeo aprobado', 'media.reject': 'Foto o vídeo rechazado', 'media.approve_bulk': 'Fotos aprobadas en bloque',
  'province.launch_free': 'Gratis de lanzamiento de una provincia', 'launch_free.all': 'Gratis de lanzamiento para todos', 'ai_help.review_notice': 'Aviso de una respuesta de la IA revisado', 'ai_help.set': 'Ayuda con IA cambiada', 'assistant.set': 'Asistente cambiado',
  'city.holiday_info': 'Festivos de una ciudad', city_activate: 'Ciudad activada', city_deactivate: 'Ciudad desactivada', city_waitlist_notify: 'Aviso a la lista de espera de una ciudad',
  'entity.approve': 'Entidad aprobada', 'entity.reject': 'Entidad rechazada', set_entity: 'Cuenta de entidad cambiada', set_sensitive: 'Sitio sensible cambiado', guide_save: 'Guía guardada',
  'holiday.city': 'Festivo local guardado', 'holiday.confirm': 'Festivo confirmado', 'holiday.delete': 'Festivo borrado', 'holiday.save': 'Festivo guardado',
  'link_fill.set': '«Rellenar desde enlace» cambiado', 'photo_fill.set': '«Rellenar desde una foto» cambiado',
  'piloto.approve_ready': 'Aprobados los que cuadran', 'piloto.claim': 'Reclamación decidida sola', 'piloto.list_add': 'Añadido a una lista de Automático', 'piloto.list_remove': 'Quitado de una lista de Automático',
  'piloto.mode': 'Modo de Automático cambiado', 'piloto.set': 'Automático cambiado', 'piloto.undo': 'Deshecho lo de Automático', 'piloto.verify_business': 'Negocio verificado solo', 'piloto.verify_entity': 'Entidad aprobada sola',
  'post.approve': 'Novedad aprobada', 'reply.approve': 'Respuesta aprobada', 'reply.remove': 'Respuesta retirada', 'review.approve': 'Reseña aprobada',
  'review_media.approve': 'Foto de reseña aprobada', 'review_media.remove': 'Foto de reseña retirada', 'text.approve': 'Texto aprobado', 'text.remove': 'Texto retirado',
  // P12
  'admin.owner': 'Propiedad del panel traspasada', 'config.outside': 'Configuración cambiada fuera del panel', 'notification.cancel': 'Notificación parada',
  'health_answers.view': 'Respuestas de salud consultadas', health_question_approve: 'Pregunta de salud aprobada', health_question_reject: 'Pregunta de salud no aprobada',
  'user.inactive_delete': 'Cuenta inactiva eliminada', venue_request_link: 'Local pedido enlazado', venue_request_merge: 'Locales pedidos unidos', venue_request_rename: 'Local pedido renombrado', venue_request_unlink: 'Enlace de local pedido quitado',
};
// Sobre qué es cada fila del Registro (`target_type`), en llano.
const OBJETO_REGISTRO = {
  business: ['Negocio', 'Business'], offer: ['Publicación', 'Publication'], user: ['Usuario', 'User'], report: ['Denuncia', 'Report'],
  config: ['Configuración', 'Settings'], category: ['Categoría', 'Category'], collection: ['Colección', 'Collection'], content: ['Texto', 'Text'],
  media: ['Foto o vídeo', 'Photo or video'], broadcast: ['Notificación', 'Notification'], business_terms: ['Condiciones para negocios', 'Business terms'],
  feedback: ['Sugerencia', 'Feedback'], province: ['Provincia', 'Province'], system: ['Sistema', 'System'], web_error: ['Error de la web', 'Website error'],
  giveaway: ['Sorteo', 'Giveaway'], review: ['Reseña', 'Review'], post: ['Novedad', 'News post'], plan: ['Plan', 'Plan'], admin: ['Administrador', 'Administrator'],
  city: ['Ciudad', 'City'], holiday: ['Festivo', 'Holiday'], guide: ['Guía', 'Guide'], venue_request: ['Local pedido', 'Requested place'], entity: ['Entidad', 'Organisation'],
  claim: ['Reclamación', 'Claim'], artist: ['Artista', 'Artist'], reply: ['Respuesta', 'Reply'], review_media: ['Foto de una reseña', 'Review photo'], subscription: ['Suscripción', 'Subscription'],
  piloto: ['Automático', 'Autopilot'], message: ['Mensaje a clientes', 'Customer message'], business_message: ['Mensaje a clientes', 'Customer message'],
};
const objetoRegistro = (t) => (t ? (OBJETO_REGISTRO[t] || OBJETO_REGISTRO[String(t).split(/[._]/)[0]] || [I18N.lang === 'en' ? 'Other' : 'Otro', 'Other'])[I18N.lang === 'en' ? 1 : 0] : '');
/** El nombre de una acción del Registro: el suyo o, si no lo tiene, «Cambio en …» (nunca el código). */
const accionRegistro = (l) => {
  const nombre = ACTIONS[l.action];
  if (nombre) return I18N.t(nombre);
  const obj = objetoRegistro(l.target_type || String(l.action || '').split(/[._]/)[0]);
  return I18N.lang === 'en' ? `Change: ${obj || 'other'}` : `Cambio en: ${(obj || 'otro').toLowerCase()}`;
};
// Los detalles, con nombres de persona (sin ids ni claves en crudo).
const CAMPO_REGISTRO = {
  reason: ['Motivo', 'Reason'], reason_en: ['Motivo en inglés', 'Reason in English'], status: ['Estado', 'Status'], plan: ['Plan', 'Plan'], method: ['Forma de pago', 'Payment method'],
  period_end: ['Fin del periodo', 'Period end'], period_start: ['Inicio del periodo', 'Period start'], until: ['Hasta', 'Until'], note: ['Nota', 'Note'], name: ['Nombre', 'Name'], title: ['Título', 'Title'],
  body: ['Texto', 'Text'], audience: ['A quién', 'To'], recipients: ['Personas', 'People'], city: ['Ciudad', 'City'], route: ['Al pulsar', 'On tap'], kind: ['Tipo', 'Type'],
  from: ['Antes', 'Before'], to: ['Después', 'After'], email: ['Correo', 'Email'], decision: ['Decisión', 'Decision'], reports: ['Denuncias', 'Reports'], taken_down: ['Retirado', 'Taken down'],
  expired: ['Caducadas', 'Expired'], changed: ['Han cambiado', 'Changed'], businesses: ['Negocios', 'Businesses'], businesses_deleted: ['Negocios borrados', 'Businesses deleted'], offers: ['Publicaciones', 'Publications'],
  replied: ['Respondida', 'Replied'], count: ['Veces', 'Times'], message: ['Mensaje', 'Message'], area: ['Área', 'Area'], applies_on: ['Se aplica desde', 'Applies from'],
  days_notice: ['Días de aviso', 'Days of notice'], converted: ['Pasados al plan', 'Moved to the plan'], moved: ['Movidos', 'Moved'], was: ['Antes', 'Before'], slug: ['Dirección', 'Address'],
  changes: ['Cambios', 'Changes'], tax_id_changed: ['NIF cambiado', 'Tax ID changed'], before: ['Antes', 'Before'], before_at: ['Guardado antes el', 'Previously saved on'],
  queued: ['En cola', 'Queued'], sent: ['Enviadas', 'Sent'], total: ['Total', 'Total'], impact: ['Afectados', 'Affected'], offer_title: ['Publicación', 'Publication'],
  patch: ['Cambios', 'Changes'], value: ['Valor', 'Value'], amount_cents: ['Importe', 'Amount'], withdrawn: ['Retirado', 'Withdrawn'], approved: ['Aprobados', 'Approved'], mode: ['Modo', 'Mode'],
};
// Lo que no se enseña: ids, claves y lo que no dice nada a una persona.
const SIN_REGISTRO = /(^|_)id$|^ids?$|_ids$|^by$|^key$|^secret|token|^icon$|^names$|^position$|^old_summary|^target_type$|^target_id$/;
function detalleRegistro(d) {
  if (!d || typeof d !== 'object') return '';
  const en = I18N.lang === 'en';
  const valor = (k, v) => {
    if (typeof v === 'boolean') return en ? (v ? 'yes' : 'no') : (v ? 'sí' : 'no');
    if (k === 'amount_cents') return fmtMoney(v);
    if (k === 'audience') return I18N.t(AUDIENCIAS[v] || v);
    if (Array.isArray(v)) return v.length && v.every((x) => typeof x !== 'object') ? v.join(', ') : fmtNum(v.length);
    if (typeof v === 'object') {
      // Una ficha editada: qué campos (con su nombre, si lo tiene); un ajuste: que ha cambiado.
      const claves = Object.keys(v).filter((x) => !SIN_REGISTRO.test(x));
      // P12 · A-103: la ficha editada trae `changes` {campo: {from, to}}: qué campos.
      if (k === 'patch' || k === 'changes') return claves.map((x) => (CAMPO_REGISTRO[x] ? CAMPO_REGISTRO[x][en ? 1 : 0].toLowerCase() : x.replace(/_/g, ' '))).join(', ');
      return en ? 'changed' : 'cambiado';
    }
    const t = String(v);
    if (/^\d{4}-\d{2}-\d{2}(T|$)/.test(t)) return t.length > 10 ? fmtDate(t) : fmtDay(`${t}T12:00:00Z`);
    if (LABELS[t]) return I18N.t(LABELS[t]);
    return t;
  };
  return Object.entries(d).filter(([k, v]) => v != null && v !== '' && !SIN_REGISTRO.test(k))
    .map(([k, v]) => `${CAMPO_REGISTRO[k] ? CAMPO_REGISTRO[k][en ? 1 : 0] : k.replace(/_/g, ' ')}: ${valor(k, v)}`)
    .join(' · ').slice(0, 300);
}
// El tipo de cada notificación (`notifications.kind`), en llano.
const TIPO_AVISO = {
  favorite_offer: ['De un favorito', 'From a favourite'], nearby_offer: ['Cerca', 'Nearby'], business_verified: ['Negocio verificado', 'Business verified'],
  business_rejected: ['Negocio rechazado', 'Business rejected'], new_review: ['Reseña nueva', 'New review'], trial_ending: ['La prueba acaba pronto', 'Trial ending soon'],
  trial_ended: ['Prueba terminada', 'Trial ended'], offer_ending: ['Publicación a punto de acabar', 'Publication ending soon'], weekly_digest: ['Resumen semanal', 'Weekly summary'],
  content_removed: ['Contenido retirado', 'Content taken down'], system: ['De Klendar', 'From Klendar'], business_message: ['Mensaje de un negocio', 'Message from a business'],
  birthday_gift: ['Regalo de cumpleaños', 'Birthday gift'], friend: ['Amistad', 'Friends'], friend_invite: ['Invitación de amistad', 'Friend invitation'], stamp: ['Sellos', 'Stamps'],
  friend_plan: ['Plan de una amistad', "A friend's plan"], series: ['Serie de eventos', 'Event series'], before_closing: ['Antes de cerrar', 'Before closing'], pass: ['Bono', 'Pass'],
  broadcast: ['Partido en la tele', 'Match on TV'], artist: ['Artista', 'Artist'], group_request: ['Petición de grupo', 'Group request'], giveaway: ['Sorteo', 'Giveaway'],
  queue: ['Cola virtual', 'Virtual queue'], table: ['Mesa', 'Table'], loyalty: ['Fidelidad', 'Loyalty'], venue_live: ['Un local pedido ya está', 'A requested place is live'],
  city_live: ['Ciudad nueva', 'New city'], daily_menu: ['Menú del día', 'Daily menu'], quetal: ['¿Qué tal fue?', 'How was it?'], closed_report: ['Aviso de cerrado', 'Closed report'],
  room_alert: ['Hay sitio', 'Space available'], word_alert: ['«Avísame si…»', '“Let me know if…”'], holiday_ask: ['Pregunta por un festivo', 'Holiday question'],
  order_ready: ['Pedido listo', 'Order ready'], question: ['Pregunta', 'Question'], question_answer: ['Respuesta a una pregunta', 'Reply to a question'],
  question_hidden: ['Pregunta retirada', 'Question taken down'], offline_rejected: ['Canje sin conexión rechazado', 'Offline redemption rejected'], preorder: ['Encargo', 'Pre-order'],
};
// Qué ha intentado demasiadas veces quien toca un límite (`rate_limits.action`), en llano.
const ACCION_LIMITE = {
  start_redemption: ['Pedir un código', 'Get a code'], validate_redemption: ['Validar códigos', 'Validate codes'], undo_redemption: ['Deshacer un canje', 'Undo a redemption'],
  redemption_preview: ['Ver un código antes de validarlo', 'Preview a code'], set_redemption_ticket: ['Poner la entrada de un canje', 'Set a ticket'], claim_code: ['Reclamar con un código', 'Claim with a code'],
  report_target: ['Denunciar', 'Report'], report_public_h: ['Denunciar sin cuenta (por hora)', 'Report without an account (per hour)'], report_public_d: ['Denunciar sin cuenta (por día)', 'Report without an account (per day)'],
  report_closed: ['Avisar de que está cerrado', 'Report as closed'], reply_review: ['Responder reseñas', 'Reply to reviews'], feedback: ['Mandar sugerencias', 'Send feedback'],
  search: ['Buscar', 'Search'], ask_question: ['Preguntar a un local', 'Ask a place'], answer_question: ['Responder preguntas', 'Answer questions'], question_helpful: ['Marcar preguntas útiles', 'Mark questions helpful'],
  register_business: ['Dar de alta un negocio', 'Register a business'], apply_entity: ['Pedir la cuenta de entidad', 'Apply as an organisation'], claim_business: ['Reclamar un negocio', 'Claim a business'],
  team_add: ['Añadir al equipo', 'Add to the team'], promoter_invite: ['Invitar a RRPP', 'Invite promoters'], promoter_link_open: ['Abrir enlaces de RRPP', 'Open promoter links'],
  business_message: ['Avisar a los clientes', 'Message customers'], send_thanks_gifts: ['Mandar regalos de agradecimiento', 'Send thank-you gifts'], stamps_manual: ['Poner sellos a mano', 'Add stamps by hand'],
  pass_scan: ['Escanear bonos', 'Scan passes'], use_pass: ['Usar bonos', 'Use passes'], sell_pass: ['Vender bonos', 'Sell passes'], visit_scan: ['Escanear visitas', 'Scan visits'], visit_qr_change: ['Cambiar el QR de visitas', 'Change the visit QR'],
  spot_start: ['Empezar «Dar en el momento»', 'Start “Give on the spot”'], spot_info: ['Ver «Dar en el momento»', 'View “Give on the spot”'], spot_accept: ['Aceptar «Dar en el momento»', 'Accept “Give on the spot”'],
  queue_join: ['Apuntarse a la cola', 'Join the queue'], queue_add_guest: ['Añadir a la cola', 'Add to the queue'], queue_call: ['Llamar en la cola', 'Call from the queue'], queue_return: ['Volver a la cola', 'Return to the queue'],
  order_join: ['Apuntarse a «Te aviso cuando esté listo»', 'Join “I’ll let you know”'], order_ready: ['Avisar de pedidos listos', 'Say orders are ready'], preorder: ['Hacer encargos', 'Pre-order'],
  table_booking: ['Reservar mesa', 'Book a table'], table_qr_change: ['Cambiar el QR de mesa', 'Change the table QR'], booking_answers: ['Contestar al reservar', 'Answer booking questions'], booking_phone: ['Dejar el teléfono al reservar', 'Leave a phone number when booking'],
  contact_phone: ['Dejar el teléfono', 'Leave a phone number'], going: ['Decir «Voy»', 'Say “I’m going”'], request_room_alert: ['Pedir aviso de sitio libre', 'Ask for a space alert'], toggle_opening_alert: ['Aviso de apertura', 'Opening alert'],
  set_business_crowd: ['Decir si hay sitio', 'Say how busy it is'], set_business_highlights: ['Cambiar «Qué pedir aquí»', 'Change “What to order here”'], capacity_bump: ['Contar aforo', 'Count capacity'], capacity_reset: ['Poner el aforo a cero', 'Reset capacity'],
  follow_artist: ['Seguir artistas', 'Follow artists'], follow_series: ['Seguir series', 'Follow series'], follow_team: ['Seguir equipos', 'Follow teams'], new_artist: ['Crear artistas', 'Create artists'],
  add_broadcast: ['Añadir partidos', 'Add matches'], broadcast_rule: ['Reglas de partidos', 'Match rules'], giveaway_enter: ['Participar en sorteos', 'Enter giveaways'],
  invite_friends: ['Invitar a amistades', 'Invite friends'], friend_accept: ['Aceptar amistades', 'Accept friends'], friend_link_change: ['Cambiar el enlace de amistad', 'Change the friend link'], friend_link_info: ['Ver enlaces de amistad', 'View friend links'],
  city_waitlist: ['Apuntarse a una ciudad', 'Join a city waitlist'], venue_request: ['Pedir un local', 'Ask for a place'], ref_visit: ['Visitas por enlace', 'Visits from a link'], link_tap: ['Toques en enlaces', 'Link taps'],
  block_user: ['Bloquear personas', 'Block people'], device_login: ['Entrar desde otro aparato', 'Log in from another device'], device_login_ip: ['Entrar desde otro aparato (por red)', 'Log in from another device (per network)'],
  live_activity_register: ['Actividad en directo del iPhone', 'iPhone Live Activity'], tv_feed: ['Pantalla de la tele', 'TV screen'], tv_pair_start: ['Enlazar una tele', 'Pair a TV'], tv_pair_poll: ['Esperar a la tele', 'Wait for the TV'], tv_pair_claim: ['Confirmar una tele', 'Confirm a TV'],
  ai_help: ['Ayuda con IA', 'AI help'], ai_assistant: ['Asistente de ayuda', 'Help assistant'], ai_assistant_todos: ['Asistente de ayuda (todas las cuentas)', 'Help assistant (all accounts)'], link_fill: ['Rellenar desde un enlace', 'Fill in from a link'], photo_fill: ['Rellenar desde una foto', 'Fill in from a photo'],
  calendar_test: ['Probar una agenda', 'Test a calendar'], web_error: ['Errores de la web', 'Website errors'], web_error_new_h: ['Errores nuevos de la web (por hora)', 'New website errors (per hour)'], web_error_new_d: ['Errores nuevos de la web (por día)', 'New website errors (per day)'],
};
const accionLimite = (k) => (ACCION_LIMITE[k] ? ACCION_LIMITE[k][I18N.lang === 'en' ? 1 : 0] : String(k || '').replace(/_/g, ' '));
const tipoAviso = (k) => (k ? (TIPO_AVISO[k] || [I18N.lang === 'en' ? 'Other' : 'Otra', 'Other'])[I18N.lang === 'en' ? 1 : 0] : '');

// ── Publicaciones ───────────────────────────────────────────────────────────
PAGES.publicaciones = async (v, id) => {
  if (id && !ES_ID.test(id)) throw noEncontrado('Publicación no encontrada.');
  if (id) return offerDetail(v, id);
  const s = st.publicaciones;
  const DEF = { moderation: 'all', status: 'all', kind: 'all' };
  for (const k in DEF) s[k] = s[k] ?? DEF[k];
  s.business = params().business || null;
  const aUrl = filtrosEnUrl('publicaciones', s, ['moderation', 'status', 'kind', 'business'], DEF);
  v.innerHTML = `
    <div class="page-head"><h1>Publicaciones</h1><span class="spacer"></span><button class="btn sm ghost" id="csv">Exportar todo</button></div>
    ${avisoTodoRevisado('publicaciones')}
    ${helpBox('¿Qué hago aquí?', I18N.lang === 'en' ? `<p>Offers and events from every business. The ones <b>pending moderation</b> come from businesses that haven't been verified yet or have been flagged for review: if they meet the <a class="link" href="${APP_URL}/en/community-guidelines" target="_blank">Community guidelines</a> (nothing misleading, their own photos, no alcohol aimed at minors…) press <b>Approve</b>; if not, <b>Take down</b> with a reason, which the business receives along with how to appeal (required by the DSA). The system automatically puts under review the ones that mention <b>tobacco/vaping</b> (advertising is banned: take it down), <b>gambling</b> or <b>offensive language</b> (insults, swear words, explicit sexual content, hate or threats), even if they also mention alcohol; you'll see a tag with the reason. The ones that only mention <b>alcohol</b> don't wait: they go live straight away, with their tag (Klendar is for over-18s only).</p>` : '<p>Ofertas y eventos de todos los negocios. Las <b>pendientes de moderar</b> son de negocios que aún no han sido verificados o que han sido marcadas para revisión: si cumplen las <a class="link" href="${APP_URL}/normas" target="_blank">Normas de la comunidad</a> (sin contenido engañoso, fotos propias, sin alcohol a menores…) pulsa <b>Aprobar</b>; si no, <b>Retirar</b> con un motivo, que el negocio recibe junto con la vía de recurso (obligatorio por el DSA). El sistema pone en revisión automáticamente las que mencionan <b>tabaco/vapeo</b> (publicidad prohibida: retirar), <b>apuestas</b> o <b>lenguaje ofensivo</b> (insultos, palabras malsonantes, contenido sexual explícito, odio o amenazas), también si además hablan de alcohol; verás la etiqueta del motivo. Las que solo mencionan <b>alcohol</b> no esperan: salen al momento, con su etiqueta (Klendar es solo para mayores de 18).</p>')}
    <div class="toolbar">
      <input id="q" class="grow" type="search" aria-label="Buscar por título, negocio o id" placeholder="Buscar por título, negocio o id…" value="${esc(s.q || '')}">
      <select id="moderation">${[['all', 'Toda moderación'], ['pending', 'Por moderar'], ['approved', 'Aprobadas'], ['rejected', 'Retiradas']].map((o) => `<option value="${o[0]}" ${s.moderation === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
      <select id="status">${[['all', 'Todos los estados'], ['active', 'Activas'], ['draft', 'Borradores'], ['expired', 'Caducadas'], ['sold_out', 'Agotadas'], ['cancelled', 'Canceladas'], ['archived', 'Archivadas']].map((o) => `<option value="${o[0]}" ${(s.status || 'all') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
      <select id="kind">${[['all', 'Ofertas y eventos'], ['flash_offer', 'Solo ofertas'], ['future_event', 'Solo eventos']].map((o) => `<option value="${o[0]}" ${(s.kind || 'all') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
      ${s.business ? `<button class="btn sm" id="clearbiz">✕ Solo un negocio</button>` : ''}
    </div>
    <div id="list"><div class="loading" role="status">Cargando…</div></div>`;
  let rows = [];
  let ultimos = null; // lo último que se pidió (para «Exportar todo»)
  const load = enOrden(() => cargaLista());
  const cargaLista = async () => {
    const r = await rpc('admin_offers_page', ultimos = { p_moderation: s.moderation, p_status: s.status || 'all', p_kind: s.kind || 'all', p_query: s.q || null, p_business: s.business || null, p_limit: s.limit, p_offset: s.offset });
    rows = r.rows;
    const pg = pager(s, r.total, load);
    $('#list').innerHTML = table({
      cols: [
        { h: 'Publicación', r: (o) => `${img(o.images?.[0], KIND_ICON[o.kind])}<span class="title">${esc(o.title)}<span class="sub">${esc(I18N.t(LABELS[o.kind]))} · <a class="link" href="/negocios/${o.business_id}" data-sin-fila>${esc(o.business_name)}</a> ${o.verification_status !== 'verified' ? tag(o.verification_status) : ''}</span></span>` },
        { h: 'Estado', r: (o) => `${tag(o.status)} ${modTag(o.moderation_status)} ${flagTags(o)} ${o.is_boosted ? '<span class="tag">boost</span>' : ''} ${o.open_reports ? `<span class="tag bad">${ms('flag')} ${o.open_reports}</span>` : ''}` },
        // Por moderar: cuándo caduca (la cola va por lo que caduca antes) o, si
        // ya pasó, «caducada» (revisarla ya no sirve de nada).
        { h: 'Cuándo', r: (o) => `<span class="nowrap">${o.kind === 'flash_offer' ? `${fmtDate(o.redeem_start_at, KZ.de(o))}<span class="sub">→ ${fmtDate(o.redeem_end_at, KZ.de(o))}</span>` : fmtDate(o.event_at, KZ.de(o))}</span>${o.moderation_status === 'pending' && o.ends_at
          ? (new Date(o.ends_at) <= new Date() ? ' <span class="tag bad">caducada</span>'
            : `<span class="sub">${esc(I18N.lang === 'en' ? 'Expires' : 'Caduca')}: ${fmtDate(o.ends_at, KZ.de(o))}</span>`) : ''}` },
        { h: 'Precio', r: (o) => `${o.discount ? `<span class="tag">${esc(discountLabel(o.discount))}</span> ` : ''}${o.price_cents != null ? fmtMoney(o.price_cents, o.currency) : ''}` },
        { h: 'Vistas', num: true, r: (o) => fmtNum(o.views_count) },
        { h: 'Canjes', num: true, r: (o) => `${o.redemptions_count}${o.max_redemptions ? `<span class="muted"> / ${o.max_redemptions}</span>` : ''}` },
        { h: '', r: (o) => `<span class="actions">${o.moderation_status !== 'approved' ? `<button class="btn sm ok" data-mod="${o.id}" data-val="approved">Aprobar</button>` : ''}${o.moderation_status !== 'rejected' ? `<button class="btn sm bad" data-mod="${o.id}" data-val="rejected">Retirar</button>` : ''}</span>` },
      ], rows, onRow: true, empty: 'No hay publicaciones con esos filtros.',
    }) + pg.html;
    pg.bind($('#list'));
    $$('#list tr.row').forEach((tr) => { tr.onclick = (e) => { if (e.target.closest('button,a')) return; go(`/publicaciones/${rows[tr.dataset.i].id}`); }; });
    $$('#list [data-mod]').forEach((btn) => { btn.onclick = () => esperando(btn, async () => { if (await moderateOffer(btn.dataset.mod, btn.dataset.val)) await load(); }); });
  };
  $('#q').oninput = debounce(() => { s.q = $('#q').value.trim(); s.offset = 0; load(); });
  ['moderation', 'status', 'kind'].forEach((k) => { $('#' + k).onchange = () => { s[k] = $('#' + k).value; s.offset = 0; aUrl(); load(); }; });
  if ($('#clearbiz')) $('#clearbiz').onclick = () => { s.business = null; go('/publicaciones'); };
  enfocaAviso(v);
  $('#csv').onclick = () => exportaTodo($('#csv'), 'publicaciones', 'admin_offers_page', ultimos, [['id', 'id'], ['kind', 'tipo'], ['title', 'título'], ['business_name', 'negocio'], ['status', 'estado'], ['moderation_status', 'moderación'], ['redeem_start_at', 'inicio canje'], ['redeem_end_at', 'fin canje'], ['event_at', 'evento'], ['price_cents', 'precio (cts)'], ['views_count', 'vistas'], ['redemptions_count', 'canjes'], ['max_redemptions', 'máx'], ['created_at', 'creada']]);
  await load();
};
const discountLabel = (d) => {
  if (!d) return '';
  if (d.type === 'percent') return `−${(Number(d.value) / 100).toLocaleString(LOC(), { style: 'percent', maximumFractionDigits: 2 })}`;
  if (d.type === 'fixed') return `${Number(d.value).toFixed(2).replace('.', ',')} €`;
  if (d.type === '2x1') return d.alcohol ? '2x1 (con alcohol)' : '2x1';
  if (d.type === 'free') return 'Gratis';
  if (d.type === 'other') return String(d.value || '');
  return d.label || '';
};

async function moderateOffer(id, val) {
  try {
    if (val === 'rejected') {
      const r = await modal({ title: 'Retirar publicación', intro: 'Deja de verse en la app. El negocio recibe el motivo y puede pedir que se revise en 6 meses (Reglamento de Servicios Digitales).', fields: [{ name: 'reason', label: 'Motivo', type: 'textarea', required: true, placeholder: 'Ej.: la foto no es del local; la oferta es engañosa; publicidad de alcohol dirigida a menores…' }], submit: 'Retirar', danger: true });
      if (!r) return false;
      await rpc('admin_set_offer_moderation', { p_id: id, p_status: 'rejected', p_reason: r.reason }); toast('Publicación retirada');
    } else {
      await rpc('admin_set_offer_moderation', { p_id: id, p_status: val }); toast(val === 'approved' ? 'Publicación aprobada' : 'Marcada como pendiente');
    }
    refreshBadges();
    return true;
  } catch (e) { toast(e.message, true); return false; }
}

async function offerDetail(v, id) {
  const d = await rpc('admin_offer_detail', { p_id: id });
  const o = d.offer;
  if (!o) throw noEncontrado('Publicación no encontrada.');
  // Sus horas, en la zona de su negocio (la posición es la del local).
  const tz = KZ.de(o);
  v.innerHTML = `
    <div class="page-head"><a class="btn sm ghost" href="/publicaciones">← Publicaciones</a></div>
    ${o.moderation_status === 'pending' ? avisoSiguiente('publicaciones') : ''}
    <div class="detail-head">
      ${o.images?.[0] ? `<img src="${esc(o.images[0])}" alt="">` : `<div class="ph">${KIND_ICON[o.kind]}</div>`}
      <div><h1>${esc(o.title)}</h1><div class="tags">${tag(o.kind, 'dim')} ${tag(o.status)} ${modTag(o.moderation_status)} ${flagTags(o)} ${o.is_boosted ? `<span class="tag">boost ${I18N.lang === 'en' ? 'until' : 'hasta'} ${fmtDate(o.boosted_until)}</span>` : ''}</div>
        <div class="muted small" style="margin-top:4px"><a class="link" href="/negocios/${o.business_id}">${esc(o.business_name)}</a> ${o.verification_status !== 'verified' ? tag(o.verification_status) : ''} · ${esc(o.city || '')}</div></div>
      <span class="spacer"></span>
      <div class="actions">
        ${o.moderation_status !== 'approved' ? '<button class="btn ok" data-a="approve">✓ Aprobar</button>' : ''}
        ${o.moderation_status !== 'rejected' ? '<button class="btn bad" data-a="reject">Retirar…</button>' : ''}
        <button class="btn" data-a="status">Cambiar estado…</button>
        ${o.is_boosted ? '<button class="btn" data-a="boost">Quitar boost</button>' : ''}
        ${appEnlace('/o/' + o.id)}
      </div>
    </div>
    <div class="grid2">
      <div class="card"><h2>Detalles</h2><dl class="kv">
        <dt>Descripción</dt><dd>${esc(o.description || '—')}</dd>
        <dt>Condiciones</dt><dd>${esc(o.terms || '—')}</dd>
        ${(o.booking_questions || []).length ? `<dt>Preguntas al reservar</dt><dd>${o.booking_questions.map((q) => `${esc(q.text)}${(q.options || []).length ? ` <span class="muted">(${esc(q.options.join(', '))})</span>` : ''}${q.health ? ' <span class="muted">· dato de salud</span>' : ''}`).join('<br>')}</dd>` : ''}
        ${o.kind === 'flash_offer' ? `<dt>Canje</dt><dd>${fmtDate(o.redeem_start_at, tz)} → ${fmtDate(o.redeem_end_at, tz)}</dd>` : `<dt>Evento</dt><dd>${fmtDate(o.event_at, tz)}${o.event_end_at ? ` → ${fmtDate(o.event_end_at, tz)}` : ''}</dd>`}
        <dt>Zona horaria</dt><dd>${zonaTxt(tz)}</dd>
        <dt>Descuento / precio</dt><dd>${o.discount ? esc(discountLabel(o.discount)) : '—'} ${o.price_cents != null ? `· ${fmtMoney(o.price_cents, o.currency)}` : ''}</dd>
        <dt>Aforo</dt><dd>${I18N.lang === 'en' ? `${o.max_redemptions ? `${o.redemptions_count} of ${o.max_redemptions}` : `${o.redemptions_count} (no limit)`} ${o.max_per_user ? `· max. ${o.max_per_user} per person` : ''}` : `${o.max_redemptions ? `${o.redemptions_count} de ${o.max_redemptions}` : `${o.redemptions_count} (sin límite)`} ${o.max_per_user ? `· máx. ${o.max_per_user} por persona` : ''}`}</dd>
        <dt>Enlace externo</dt><dd>${o.external_url ? enlaceExterno(o.external_url) : '—'}</dd>
        <dt>Diseño</dt><dd>${o.style && Object.keys(o.style).length ? esc(JSON.stringify(o.style)) : 'por defecto'}</dd>
        <dt>Guardada por</dt><dd>${fmtNum(d.saved)} ${I18N.lang === 'en' ? (d.saved === 1 ? 'person' : 'people') : (d.saved === 1 ? 'persona' : 'personas')}</dd>
        <dt>Posición</dt><dd>${o.lat ? `<a class="link" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${o.lat},${o.lng}">${o.lat.toFixed(5)}, ${o.lng.toFixed(5)} ↗</a>` : 'la del negocio'}</dd>
        <dt>Creada / editada</dt><dd>${fmtDate(o.created_at, tz)} · ${fmtDate(o.updated_at, tz)}</dd>
        <dt>Id</dt><dd><code>${o.id}</code></dd>
      </dl>
      ${(o.images || []).length ? `<h3 style="margin-top:12px">Fotos</h3><div class="gallery">${o.images.filter(urlSegura).map((u) => `<a href="${esc(urlSegura(u))}" target="_blank" rel="noopener noreferrer"><img src="${esc(urlSegura(u))}" alt=""></a>`).join('')}</div>` : ''}
      </div>
      <div>
        <div class="card"><h2>Últimos 14 días</h2><div class="kpis"><div class="kpi"><b>${fmtNum(o.views_count)}</b><span>vistas totales</span></div><div class="kpi"><b>${fmtNum(o.redemptions_count)}</b><span>canjes totales</span></div><div class="kpi"><b>${o.views_count ? Math.round(o.redemptions_count / o.views_count * 100) : 0} %</b><span>conversión</span></div></div>
          <p class="muted small" style="margin:10px 0 0">Vistas</p>${bars(d.series, 'views', (s) => fmtDay(s.day))}<p class="muted small" style="margin:10px 0 0">Canjes</p>${bars(d.series, 'redemptions', (s) => fmtDay(s.day))}</div>
        <div class="card"><h2>${I18N.lang === 'en' ? 'Reports' : 'Denuncias'} (${d.reports.length})</h2>${d.reports.length ? d.reports.map((r) => `<div class="item" style="grid-template-columns:1fr"><div><b>${esc(r.reason)}</b> ${tag(r.status)} <span class="muted small">${ago(r.created_at)}</span><p>${esc(r.details || '')}</p></div></div>`).join('') + '<a class="link" href="/denuncias">Gestionar en denuncias →</a>' : '<p class="muted">Ninguna.</p>'}</div>
        <div class="card"><h2>Registro de cambios</h2>${auditList(d.audit)}</div>
      </div>
    </div>
    <div class="card"><h2>${I18N.lang === 'en' ? `Last ${d.redemptions.length} redemptions` : `Canjes (${d.redemptions.length} últimos)`}</h2>
      ${table({ cols: [{ h: 'Usuario', r: (r) => esc(r.user_email || '—') }, { h: 'Código', r: (r) => `<code>${esc(r.code)}</code>` }, { h: 'Estado', r: (r) => tag(r.status) }, { h: 'Generado', r: (r) => fmtDate(r.created_at, tz) }, { h: 'Validado', r: (r) => `${fmtDate(r.validated_at, tz)}<span class="sub">${esc(r.validated_by_email || '')}</span>` }], rows: d.redemptions, empty: 'Nadie ha canjeado todavía.' })}
    </div>`;
  $$('[data-a]').forEach((btn) => { btn.onclick = () => esperando(btn, async () => {
    try {
      const a = btn.dataset.a;
      // Una por moderar: decidida, a la siguiente (como en «Pendiente de ti»).
      const alDecidir = () => (o.moderation_status === 'pending' ? alSiguiente('publicaciones', o.id) : route());
      if (a === 'approve') { if (await moderateOffer(o.id, 'approved')) await alDecidir(); return; }
      if (a === 'reject') { if (await moderateOffer(o.id, 'rejected')) await alDecidir(); return; }
      if (a === 'status') {
        const r = await modal({ title: 'Cambiar estado', intro: I18N.lang === 'en'
          ? 'Use with care: “cancelled” and “expired” take it off the feed; “active” publishes it again (if the business is verified and moderation is approved). “Cancelled” also cancels live bookings and codes and tells each person we’ve taken it down.'
          : 'Úsalo con cuidado: «cancelada» y «caducada» la quitan del feed; «activa» la vuelve a publicar (si el negocio está verificado y la moderación es aprobada). «Cancelada» además anula las reservas y los códigos vivos y avisa a cada persona de que la hemos retirado.', fields: [{ name: 'status', label: 'Estado', type: 'select', value: o.status, options: [['active', 'Activa'], ['draft', 'Borrador'], ['expired', 'Caducada'], ['sold_out', 'Agotada'], ['cancelled', 'Cancelada']] }] });
        if (!r) return; await rpc('admin_set_offer_status', { p_id: o.id, p_status: r.status }); toast('Estado actualizado');
      }
      if (a === 'boost') {
        if (o.is_boosted) { await rpc('admin_set_offer_boost', { p_id: o.id, p_until: null }); toast('Boost retirado'); }
        else {
          const r = await modal({ title: 'Destacar publicación', intro: 'Sale la primera en Descubre y en el mapa hasta la fecha indicada.', fields: [{ name: 'until', label: 'Hasta (hora de Madrid)', type: 'datetime-local', required: true, value: aInputMadrid(new Date(Date.now() + 7 * 86400e3)) }] });
          if (!r) return; await rpc('admin_set_offer_boost', { p_id: o.id, p_until: deInputMadrid(r.until) }); toast('Publicación destacada');
        }
      }
      route();
    } catch (e) { toast(e.message, true); }
  }); });
  enfocaAviso(v);
}

// ── Canjes ─────────────────────────────────────────────────────────────────
PAGES.canjes = async (v) => {
  const s = st.canjes;
  s.status = s.status || 'all';
  const aUrl = filtrosEnUrl('canjes', s, ['status', 'from', 'to'], { status: 'all' });
  v.innerHTML = `
    <div class="page-head"><h1>Canjes</h1><span class="spacer"></span><button class="btn sm ghost" id="csv">Exportar todo</button></div>
    ${helpBox('¿Qué hago aquí?', I18N.lang === 'en' ? `<p>Every time someone taps “Get the code”, a single-use code is created (<b>pending</b>) that expires when the business decides (5 minutes for a bar offer, the day of the event for a ticket); when the business scans it, it becomes <b>validated</b>; if not, it <b>expires</b>. Use it to handle complaints (“they charged me and didn't apply the discount”) and to spot abuse: search by email, business, title or code.</p>` : '<p>Cada vez que alguien pulsa «Conseguir el código» se genera un código de un solo uso (<b>pendiente</b>), que caduca cuando decide el negocio (5 minutos en una oferta de barra, hasta el día del evento en una entrada); cuando el negocio lo escanea pasa a <b>validado</b>; si no, <b>caduca</b>. Sirve para atender reclamaciones («me cobraron y no aplicaron el descuento») y detectar abusos: busca por email, negocio, título o código.</p>')}
    <div class="toolbar">
      <input id="q" class="grow" type="search" aria-label="Buscar por email, negocio, título o código" placeholder="Buscar por email, negocio, título o código…" value="${esc(s.q || '')}">
      <select id="status">${[['all', 'Todos'], ['validated', 'Validados'], ['pending', 'Pendientes'], ['expired', 'Caducados'], ['cancelled', 'Cancelados']].map((o) => `<option value="${o[0]}" ${(s.status || 'all') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
      <label class="f f-linea">Desde <input type="date" id="from" value="${esc(s.from || '')}"></label>
      <label class="f f-linea">Hasta <input type="date" id="to" value="${esc(s.to || '')}"></label>
    </div>
    <div id="list"><div class="loading" role="status">Cargando…</div></div>`;
  let rows = [];
  let ultimos = null; // lo último que se pidió (para «Exportar todo»)
  const load = enOrden(() => cargaLista());
  const cargaLista = async () => {
    const r = await rpc('admin_redemptions', ultimos = { p_status: s.status || 'all', p_query: s.q || null, p_from: s.from || null, p_to: s.to || null, p_limit: s.limit, p_offset: s.offset });
    rows = r.rows;
    const pg = pager(s, r.total, load);
    $('#list').innerHTML = table({ cols: [
      { h: 'Publicación', r: (x) => `<a class="link" href="/publicaciones/${x.offer_id}">${esc(x.title)}</a><span class="sub"><a class="link" href="/negocios/${x.business_id}">${esc(x.business)}</a></span>` },
      { h: 'Usuario', r: (x) => esc(x.user_email || '—') }, { h: 'Código', r: (x) => `<code>${esc(x.code)}</code>` }, { h: 'Estado', r: (x) => tag(x.status) },
      { h: 'Generado', r: (x) => `<span class="nowrap">${fmtDate(x.created_at)}</span>` }, { h: 'Validado', r: (x) => `<span class="nowrap">${fmtDate(x.validated_at)}</span><span class="sub">${esc(x.validated_by_email || '')}</span>` },
    ], rows, empty: 'Sin canjes con esos filtros.' }) + pg.html;
    pg.bind($('#list'));
  };
  $('#q').oninput = debounce(() => { s.q = $('#q').value.trim(); s.offset = 0; load(); });
  ['status', 'from', 'to'].forEach((k) => { $('#' + k).onchange = () => { s[k] = $('#' + k).value; s.offset = 0; aUrl(); load(); }; });
  $('#csv').onclick = () => exportaTodo($('#csv'), 'canjes', 'admin_redemptions', ultimos, [['id', 'id'], ['title', 'publicación'], ['business', 'negocio'], ['user_email', 'usuario'], ['code', 'código'], ['status', 'estado'], ['created_at', 'generado'], ['validated_at', 'validado'], ['validated_by_email', 'validado por']]);
  await load();
};

// ── Usuarios ────────────────────────────────────────────────────────────────
PAGES.usuarios = async (v, id) => {
  if (id && !ES_ID.test(id)) throw noEncontrado('Usuario no encontrado.');
  if (id) return userDetail(v, id);
  const s = st.usuarios;
  const DEF = { type: 'all', banned: '', sort: 'created_desc' };
  for (const k in DEF) s[k] = s[k] ?? DEF[k];
  const aUrl = filtrosEnUrl('usuarios', s, Object.keys(DEF), DEF);
  v.innerHTML = `
    <div class="page-head"><h1>Usuarios</h1><span class="spacer"></span><button class="btn sm ghost" id="csv">Exportar todo</button></div>
    ${helpBox('¿Qué hago aquí?', I18N.lang === 'en' ? `<p>Every account in the app. Click one to see its details: consents (GDPR), businesses, redemptions, reviews and reports; from there you can <b>suspend</b> anyone who breaks the rules, give <b>premium</b>, or <b>delete the account</b> if the user asks by email (right to erasure; they can also do it themselves from the app).</p>` : '<p>Todas las cuentas de la app. Pulsa en una para ver su ficha: consentimientos (RGPD), negocios, canjes, reseñas y denuncias; desde allí puedes <b>suspender</b> a quien incumpla las normas, dar <b>premium</b>, o <b>borrar la cuenta</b> si el usuario lo pide por email (derecho de supresión; también puede hacerlo él mismo desde la app).</p>')}
    <div class="toolbar">
      <input id="q" class="grow" type="search" aria-label="Buscar por email, nombre o id" placeholder="Buscar por email, nombre o id…" value="${esc(s.q || '')}">
      <select id="type">${[['all', 'Todos los tipos'], ['user', 'Usuarios'], ['business', 'Cuentas de negocio']].map((o) => `<option value="${o[0]}" ${(s.type || 'all') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
      <select id="banned">${[['', 'Todos'], ['true', 'Suspendidos'], ['false', 'No suspendidos']].map((o) => `<option value="${o[0]}" ${(s.banned ?? '') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
      <select id="sort">${[['created_desc', 'Más recientes'], ['created_asc', 'Más antiguos'], ['last_sign_in', 'Último acceso'], ['email', 'Por email']].map((o) => `<option value="${o[0]}" ${(s.sort || 'created_desc') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
    </div>
    <div id="list"><div class="loading" role="status">Cargando…</div></div>`;
  let rows = [];
  let ultimos = null; // lo último que se pidió (para «Exportar todo»)
  const load = enOrden(() => cargaLista());
  const cargaLista = async () => {
    const r = await rpc('admin_users', ultimos = { p_query: s.q || null, p_type: s.type || 'all', p_banned: s.banned === '' || s.banned == null ? null : s.banned === 'true', p_sort: s.sort || 'created_desc', p_limit: s.limit, p_offset: s.offset });
    rows = r.rows;
    const pg = pager(s, r.total, load);
    $('#list').innerHTML = table({ cols: [
      { h: 'Usuario', r: (u) => `${img(u.avatar_url, ms('person'))}<span class="title">${esc(u.display_name || '—')}<span class="sub">${esc(u.email)}</span></span>` },
      { h: 'Tipo', r: (u) => `${tag(u.user_type || 'user', 'dim')} ${u.is_admin ? '<span class="tag">admin</span>' : ''} ${u.is_premium ? '<span class="tag ok">premium</span>' : ''} ${u.banned_at ? tag('banned', 'st-banned') : ''} ${!u.email_confirmed_at ? '<span class="tag warn">email sin confirmar</span>' : ''}` },
      { h: 'Negocios', num: true, r: (u) => u.memberships || 0 }, { h: 'Canjes', num: true, r: (u) => u.redemptions || 0 },
      { h: 'Alta', r: (u) => `<span class="nowrap">${fmtDay(u.created_at)}</span>` }, { h: 'Último acceso', r: (u) => `<span class="nowrap">${ago(u.last_sign_in_at)}</span>` },
    ], rows, onRow: true, empty: 'Sin usuarios con esos filtros.' }) + pg.html;
    pg.bind($('#list'));
    $$('#list tr.row').forEach((tr) => { tr.onclick = () => go(`/usuarios/${rows[tr.dataset.i].id}`); });
  };
  $('#q').oninput = debounce(() => { s.q = $('#q').value.trim(); s.offset = 0; load(); });
  ['type', 'banned', 'sort'].forEach((k) => { $('#' + k).onchange = () => { s[k] = $('#' + k).value; s.offset = 0; aUrl(); load(); }; });
  $('#csv').onclick = () => exportaTodo($('#csv'), 'usuarios', 'admin_users', ultimos, [['id', 'id'], ['email', 'email'], ['display_name', 'nombre'], ['user_type', 'tipo'], ['locale', 'idioma'], [(u) => u.is_premium ? 'sí' : 'no', 'premium'], [(u) => u.banned_at ? 'sí' : 'no', 'suspendido'], [(u) => u.marketing_consent ? 'sí' : 'no', 'consentimiento marketing'], [(u) => u.marketing_push_consent ? 'sí' : 'no', 'novedades por notificación'], ['memberships', 'negocios'], ['redemptions', 'canjes'], ['created_at', 'alta'], ['last_sign_in_at', 'último acceso']]);
  await load();
};

async function userDetail(v, id) {
  const [d, correo, pausas, inactiva] = await Promise.all([
    rpc('admin_user_detail', { p_id: id }),
    rpc('admin_user_email_status', { p_id: id }).catch(() => null),
    rpc('admin_suspension_pauses', { p_user: id }).catch(() => []),
    rpc('admin_inactive_notice', { p_id: id }).catch(() => null),
  ]);
  // Sanciones con escala y fecha de fin (TANDA 2, migración 20261299800000
  // de la app; sin ella, null y queda el «Suspender…» de siempre).
  const sanciones = await rpc('admin_user_sanctions', { p_user: id }).catch(() => null);
  // P03 (migración 20261299801300 de la app): motivo de la lista, «Anular» y
  // la regla del aviso previo. Sin ella (prod antes de subirla), como antes.
  const p03 = !!(sanciones && 'has_live_warning' in sanciones);
  const u = d.user;
  if (!u) throw noEncontrado('Usuario no encontrado.');
  const prefs = d.notification_prefs;
  const en = I18N.lang === 'en';
  v.innerHTML = `
    <div class="page-head"><a class="btn sm ghost" href="/usuarios">← Usuarios</a></div>
    <div class="detail-head">
      ${u.avatar_url ? `<img src="${esc(u.avatar_url)}" alt="">` : `<div class="ph">${ms('person')}</div>`}
      <div><h1>${esc(u.display_name || u.email)}</h1><div class="tags">${tag(u.user_type || 'user', 'dim')} ${u.is_admin ? `<a class="tag" href="/administradores" title="${esc(I18N.t('Se gestiona en «Administradores»'))}">${esc(I18N.t('administrador'))}</a>` : ''} ${u.is_premium ? `<span class="tag ok">premium${u.premium_until ? ` ${en ? 'until' : 'hasta'} ${fmtDay(u.premium_until)}` : ''}</span>` : ''} ${u.banned_at ? `<span class="tag bad">${en ? 'suspended' : 'suspendido'} ${fmtDay(u.banned_at)}</span>` : ''} ${!u.email_confirmed_at ? '<span class="tag warn">email sin confirmar</span>' : ''} ${correo?.suppressed_at ? `<span class="tag bad" title="${esc(correo.suppression_detail || '')}">${correo.suppressed_reason === 'complaint' ? (en ? 'marked us as spam' : 'nos marcó como spam') : (en ? 'email bounces' : 'correo devuelto')} ${fmtDay(correo.suppressed_at)}</span>` : ''} ${correo?.new_email ? `<span class="tag warn">${en ? 'pending change to' : 'cambio pendiente a'} ${esc(correo.new_email)}</span>` : ''}</div><div class="muted small" style="margin-top:4px">${esc(u.email)}</div></div>
      <span class="spacer"></span>
      <div class="actions">
        <button class="btn" data-a="notify">Enviar notificación…</button>
        ${menuAcciones([
          itemMenu('data-a="premium"', 'Premium…'),
          itemMenu('data-a="type"', 'Tipo de cuenta…'),
          itemMenu('data-a="birth"', 'Corregir fecha de nacimiento…'),
          itemMenu('data-a="email"', 'Cambiar correo…'),
        ])}
      </div>
    </div>
    ${u.banned_reason ? `<div class="card"><b>Motivo de la suspensión:</b> ${esc(u.banned_reason)}</div>` : ''}
    ${sanciones ? tarjetaSanciones(sanciones, u, p03) : ''}
    ${(pausas || []).length ? tarjetaPausas(pausas.map((x) => ({ ...x, owner_banned_at: u.banned_at })), false) : ''}
    <div class="grid2">
      <div class="card"><h2>Cuenta</h2><dl class="kv">
        <dt>Id</dt><dd><code>${u.id}</code></dd>
        <dt>Alta</dt><dd>${fmtDate(u.created_at)}</dd>
        <dt>Último acceso</dt><dd>${fmtDate(u.last_sign_in_at)}</dd>
        ${inactiva?.last_activity_at ? `<dt>${en ? 'Last active' : 'Última actividad'}</dt><dd>${fmtDate(inactiva.last_activity_at)}</dd>` : ''}
        ${inactiva?.notice ? `<dt>${en ? 'Inactivity' : 'Inactividad'}</dt><dd>${inactiva.notice.held_at ? `<span class="tag warn">${en ? 'held: owns a business' : 'retenida: es dueña de un negocio'}</span>` : `${en ? 'warned on' : 'avisada el'} ${fmtDay(inactiva.notice.warned_at)} · ${en ? 'deleted on' : 'se borra el'} ${fmtDay(inactiva.notice.delete_after)}`} · <a class="link" href="/inactivas">${en ? 'see all' : 'ver todas'}</a></dd>` : ''}
        <dt>Email confirmado</dt><dd>${u.email_confirmed_at ? fmtDate(u.email_confirmed_at) : 'no'}</dd>
        <dt>Acceso con</dt><dd>${esc((u.providers || []).join(', ') || 'email')}</dd>
        <dt>Idioma</dt><dd>${esc(u.locale || 'sistema')}</dd>
        <dt>Fecha de nacimiento</dt><dd>${u.birth_date ? fmtDay(u.birth_date) : '—'}</dd>
        <dt>Push</dt><dd>${d.push_tokens.length ? d.push_tokens.map((t) => `${esc(t.platform)} (${ago(t.last_seen_at)})`).join(', ') : 'sin dispositivos'}</dd>
        <dt>Favoritos / guardados</dt><dd>${d.favorites} / ${d.saved}</dd>
      </dl></div>
      <div class="card"><h2>Consentimientos (RGPD)</h2><dl class="kv">
        <dt>Términos</dt><dd>${u.terms_accepted_at ? `${en ? 'accepted' : 'aceptados'} ${fmtDate(u.terms_accepted_at)} (v${esc(u.terms_version || '?')})` : '<span class="tag warn">sin registro</span>'}</dd>
        <dt>Comunicaciones comerciales</dt><dd>${u.marketing_consent ? `${en ? 'yes' : 'sí'}, ${fmtDate(u.marketing_consent_at)}` : 'no'}</dd>${'marketing_push_consent' in u ? `
        <dt>Novedades con una notificación</dt><dd>${u.marketing_push_consent ? `${en ? 'yes' : 'sí'}, ${fmtDate(u.marketing_push_consent_at)}` : 'no'}</dd>` : ''}
        <dt>Ubicación</dt><dd>${u.location_consent_at ? (en ? `given ${fmtDate(u.location_consent_at)} · last ${ago(u.last_location_at)}` : `consentida ${fmtDate(u.location_consent_at)} · última ${ago(u.last_location_at)}`) : (en ? 'not given' : 'no consentida')}</dd>
        <dt>Notificaciones</dt><dd>${prefs ? (en ? `favourites: ${prefs.notify_favorites ? 'yes' : 'no'} · nearby: ${prefs.notify_nearby ? `yes (${prefs.nearby_radius_m} m)` : 'no'}${prefs.quiet_hours_start ? ` · quiet hours ${esc(prefs.quiet_hours_start)}–${esc(prefs.quiet_hours_end)}` : ''}` : `favoritos: ${prefs.notify_favorites ? 'sí' : 'no'} · cerca: ${prefs.notify_nearby ? `sí (${prefs.nearby_radius_m} m)` : 'no'}${prefs.quiet_hours_start ? ` · silencio ${esc(prefs.quiet_hours_start)}–${esc(prefs.quiet_hours_end)}` : ''}`) : 'por defecto'}</dd>
      </dl><p class="muted small" style="margin:10px 0 0">Para atender un derecho de acceso, usa «Exportar» en cada listado o pide el volcado en Supabase; para supresión, «Eliminar cuenta».</p></div>
    </div>
    <div class="grid2">
      <div class="card"><h2>${I18N.lang === 'en' ? 'Businesses' : 'Negocios'} (${d.memberships.length})</h2>${d.memberships.length ? table({ cols: [{ h: 'Negocio', r: (m) => `<a class="link" href="/negocios/${m.business_id}">${esc(m.name)}</a><span class="sub">${esc(m.city || '')}</span>` }, { h: 'Rol', r: (m) => tag(m.role, 'dim') }, { h: 'Estado', r: (m) => tag(m.verification_status) }], rows: d.memberships }) : '<p class="muted">No pertenece a ningún negocio.</p>'}</div>
      <div class="card"><h2>${I18N.lang === 'en' ? `Last ${d.redemptions.length} redemptions` : `Canjes (${d.redemptions.length} últimos)`}</h2>${table({ cols: [{ h: 'Publicación', r: (r) => `${esc(r.title)}<span class="sub">${esc(r.business)}</span>` }, { h: 'Estado', r: (r) => tag(r.status) }, { h: 'Fecha', r: (r) => `<span class="nowrap">${fmtDate(r.validated_at || r.created_at)}</span>` }], rows: d.redemptions, empty: 'Ninguno.' })}</div>
    </div>
    <div class="grid2">
      <div class="card"><h2>${I18N.lang === 'en' ? 'Reviews' : 'Reseñas'} (${d.reviews.length})</h2>${d.reviews.length ? d.reviews.map((r) => `<div class="item" style="grid-template-columns:1fr"><div><span class="stars">${'★'.repeat(r.rating)}</span> <b>${esc(r.business)}</b> <span class="muted small">${ago(r.created_at)}</span><p>${esc(r.comment || '')}</p><div class="actions"><button class="btn sm bad" data-delreview="${r.id}">Borrar…</button></div></div></div>`).join('') : '<p class="muted">Ninguna.</p>'}</div>
      <div class="card"><h2>${I18N.lang === 'en' ? 'Reports made' : 'Denuncias que ha puesto'} (${d.reports_made.length})</h2>${d.reports_made.length ? table({ cols: [{ h: 'Sobre', r: (r) => tag(r.target_type, 'dim') }, { h: 'Motivo', r: (r) => esc(r.reason) }, { h: 'Estado', r: (r) => tag(r.status) }, { h: 'Fecha', r: (r) => fmtDay(r.created_at) }], rows: d.reports_made }) : '<p class="muted">Ninguna.</p>'}</div>
    </div>
    <div class="grid2">
      <div class="card"><h2>Últimas notificaciones</h2>${d.notifications.length ? `<ul style="margin:0;padding-left:18px;font-size:14px">${d.notifications.map((n) => `<li>${esc(n.title)} <span class="muted small">· ${esc(tipoAviso(n.kind))} · ${ago(n.created_at)}${n.read_at ? (en ? ' · read' : ' · leída') : ''}</span></li>`).join('')}</ul>` : '<p class="muted">Ninguna.</p>'}</div>
      <div class="card"><h2>Registro de cambios</h2>${auditList(d.audit)}</div>
    </div>
    ${zonaDelicada(`${u.banned_at ? `<button class="btn ok" data-a="ban">${en ? 'Reactivate account…' : 'Reactivar cuenta…'}</button>` : (sanciones ? '' : '<button class="btn bad ghost" data-a="ban">Suspender…</button>')}
      <button class="btn bad" data-a="delete">Eliminar cuenta…</button>`, sanciones
      ? (en
        ? 'Warnings, suspensions and closures are in <b>Sanctions</b> (“Sanction…”), with a reason from the list. <b>Delete</b> can’t be undone: you type DELETE and confirm your password.'
        : 'Avisos, suspensiones y cierres, en <b>Sanciones</b> («Sancionar…»), con un motivo de la lista. <b>Eliminar</b> no se puede deshacer: pide escribir ELIMINAR y tu contraseña.')
      : (en
        ? '<b>Suspend</b> asks for a reason, which they receive with how to appeal; it can be lifted at any time. <b>Delete</b> can’t be undone: you type DELETE and confirm your password.'
        : '<b>Suspender</b> pide un motivo, que le llega con la vía de recurso; se puede levantar cuando quieras. <b>Eliminar</b> no se puede deshacer: pide escribir ELIMINAR y tu contraseña.'))}`;
  $$('[data-delreview]').forEach((btn) => { btn.onclick = () => esperando(btn, () => deleteReview(btn.dataset.delreview)); });
  $$('[data-a]').forEach((btn) => { btn.onclick = () => esperando(btn, async () => {
    try {
      let a = btn.dataset.a;
      if (a === 'ban') {
        if (u.banned_at) {
          if (!await confirmDlg(en ? 'Reactivate account' : 'Reactivar cuenta', en ? 'They will be able to use Klendar normally again (redeem, review, report, join a team…).' : 'Podrá volver a usar Klendar con normalidad (canjear, reseñar, denunciar, entrar en un equipo…).', { submit: en ? 'Reactivate' : 'Reactivar' })) return;
          // Con P03 avisa «Hemos revisado tu caso y quitado la sanción».
          await rpc('admin_set_user_ban', { p_id: u.id, p_banned: false });
          toast((pausas || []).length
            ? (en ? 'Account reactivated. Their businesses are still paused: decide below whether to reopen them.' : 'Cuenta reactivada. Sus negocios siguen en pausa: decide abajo si los reabres.')
            : 'Cuenta reactivada');
        } else {
          const r = await modal({ title: 'Suspender cuenta', intro: en
            ? 'They won’t be able to redeem, publish, review, report, validate codes, invite or join a team. If they own a business, we pause it (“closed until further notice”) and let their team know; when you lift the suspension, you decide whether to reopen it. They get a notification with the reason and how to appeal.'
            : 'No podrá canjear, publicar, reseñar, denunciar, validar códigos, invitar ni entrar en un equipo. Si es propietario de un negocio, lo pausamos («cerrado hasta nuevo aviso») y avisamos a su equipo; al levantar la suspensión decides si se reabre. Recibe una notificación con el motivo y la vía de recurso.', fields: [{ name: 'reason', label: 'Motivo', type: 'textarea', required: true }], submit: 'Suspender', danger: true });
          if (!r) return; await rpc('admin_set_user_ban', { p_id: u.id, p_banned: true, p_reason: r.reason }); toast('Cuenta suspendida');
        }
      }
      if (a === 'sancion') {
        const next = sanciones?.next || 'warning';
        const r = await modal({ title: en ? 'Sanction' : 'Sancionar', intro: (en
          ? 'Step by step: warning → temporary suspension (7 to 30 days) → closure. They get the reason and how to ask for a review. A temporary suspension blocks like the usual one and pauses their businesses; it is lifted on its own on the date and the businesses are shown again. “No reports” is for repeated unfounded reports, after a warning.'
          : 'De menos a más: aviso → suspensión temporal (de 7 a 30 días) → cierre. Le llega el motivo y cómo pedir que se revise. La suspensión temporal bloquea como la de siempre y pausa sus negocios; se levanta sola en su fecha y los negocios vuelven a verse. «Sin denuncias», para denuncias sin fundamento repetidas, tras un aviso.')
          + (p03 ? (en
            ? ' Suspension and “no reports” need a warning in the last 12 months, except for illegal content, fraud or harassment. What they had already booked stays valid during a suspension; a <b>closure</b> cancels their unused bookings and codes, and annulling it later doesn’t bring them back.'
            : ' La suspensión y «Sin denuncias» piden un aviso de menos de 12 meses, salvo contenido ilegal, fraude o acoso. Durante una suspensión lo que ya tenía reservado sigue valiendo; el <b>cierre</b> anula sus reservas y códigos sin usar, y anularlo después no los devuelve.') : ''),
        fields: [
          { name: 'kind', label: en ? 'What' : 'Qué', type: 'select', value: next, options: [
            ['warning', en ? 'Warning' : 'Aviso'],
            ['suspension', en ? 'Temporary suspension' : 'Suspensión temporal'],
            ['ban', en ? 'Closure (no end date)' : 'Cierre (sin fecha)'],
            ['no_reports', en ? 'No reports for some days' : 'Sin denuncias unos días'],
          ] },
          { name: 'days', label: en ? 'Days (7 to 30; suspension and no reports)' : 'Días (de 7 a 30; suspensión y sin denuncias)', type: 'number', value: 7 },
          ...(p03 ? [
            { name: 'code', label: en ? 'Reason (they receive it translated)' : 'Motivo (lo recibe en su idioma)', type: 'select', value: 'offensive', options: MOTIVOS_SANCION.map(([k, es_, en_]) => [k, en ? en_ : es_]) },
            { name: 'reason', label: en ? 'Note (optional; required with “Another reason”; they receive it as written)' : 'Nota (opcional; obligatoria con «Otro motivo»; la recibe tal cual)', type: 'textarea' },
          ] : [
            { name: 'reason', label: en ? 'Reason (they receive it)' : 'Motivo (lo recibe)', type: 'textarea', required: true },
          ]),
        ], submit: en ? 'Sanction' : 'Sancionar', danger: true });
        if (!r) return;
        const dias = ['suspension', 'no_reports'].includes(r.kind) ? Number(r.days) : null;
        if (dias !== null && !(dias >= 7 && dias <= 30)) throw new Error(en ? 'From 7 to 30 days.' : 'De 7 a 30 días.');
        await rpc('admin_sanction_user', p03
          ? { p_user: u.id, p_kind: r.kind, p_reason: (r.reason || '').trim() || null, p_days: dias, p_reason_code: r.code }
          : { p_user: u.id, p_kind: r.kind, p_reason: r.reason, p_days: dias });
        toast(en ? 'Done: they have been told' : 'Hecho: se le ha avisado');
      }
      if (a === 'liftsancion') {
        const k = btn.dataset.kind;
        const texto = k === 'no_reports'
          ? (en ? 'They will be able to send reports again. They get “We have reviewed your case and lifted the sanction”.' : 'Podrá volver a enviar denuncias. Le llega «Hemos revisado tu caso y quitado la sanción».')
          : (en ? 'Their account works again and they get “We have reviewed your case and lifted the sanction”. Their businesses stay paused: decide below whether to reopen them.' : 'La cuenta vuelve a funcionar y le llega «Hemos revisado tu caso y quitado la sanción». Sus negocios siguen en pausa: decide abajo si los reabres.');
        if (!await confirmDlg(en ? 'Lift' : 'Quitar', texto, { submit: en ? 'Lift' : 'Quitar' })) return;
        await rpc('admin_lift_sanction', { p_id: btn.dataset.id });
        toast(en ? 'Lifted' : 'Quitada');
      }
      // P03 · A-29: «Anular (fue un error)»: no cuenta para la escala y se le dice.
      if (a === 'anularsancion') {
        const r = await modal({ title: en ? 'Annul (it was a mistake)' : 'Anular (fue un error)', intro: en
          ? 'It no longer counts for the next step and they get “We have withdrawn a sanction: it was a mistake”. If it was a suspension or closure in force, the account works again and their businesses are shown again. Bookings and codes cancelled by a closure don’t come back. It stays in the log.'
          : 'Deja de contar para el paso siguiente y le llega «Hemos retirado una sanción: fue un error». Si era una suspensión o un cierre en vigor, la cuenta vuelve a funcionar y sus negocios vuelven a verse. Las reservas y códigos que anuló un cierre no vuelven. Queda en el registro.',
        fields: [{ name: 'note', label: en ? 'Note for the log (optional; they don’t see it)' : 'Nota para el registro (opcional; no la ve)', type: 'textarea' }], submit: en ? 'Annul' : 'Anular' });
        if (!r) return;
        await rpc('admin_annul_sanction', { p_id: btn.dataset.id, p_note: (r.note || '').trim() || null });
        toast(en ? 'Annulled: they have been told' : 'Anulada: se le ha avisado');
      }
      if (a === 'premium') {
        const r = await modal({ title: 'Premium', intro: 'Sin fecha = quitar premium.', fields: [{ name: 'until', label: 'Premium hasta', type: 'date', value: u.premium_until ? new Date(u.premium_until).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }) : '' }] });
        if (!r) return; await rpc('admin_set_premium', { p_id: u.id, p_until: r.until || null }); toast('Premium actualizado');
      }
      if (a === 'type') {
        // P12 · A-170: con motivo (queda en el registro). Sin la migración, como antes.
        const r = await modal({ title: 'Tipo de cuenta', fields: [{ name: 'type', label: 'Tipo', type: 'select', value: u.user_type, options: [['user', 'Usuario'], ['business', 'Cuenta de negocio']] },
          { name: 'reason', label: 'Motivo (queda en el registro)', type: 'textarea', required: true }] });
        if (!r) return;
        if (r.type === u.user_type) { toast(I18N.lang === 'en' ? 'Nothing has changed.' : 'No has cambiado nada.'); return; }
        try { await rpc('admin_set_user_type', { p_id: u.id, p_type: r.type, p_reason: r.reason }); } catch (e) {
          if (e?.obsoleta || !faltaFirma(e)) throw e;
          await rpc('admin_set_user_type', { p_id: u.id, p_type: r.type });
        }
        toast('Tipo actualizado');
      }
      if (a === 'birth') {
        // La persona no puede cambiarla (así no adelanta el regalo de
        // cumpleaños ni se hace mayor de edad): solo aquí, con motivo.
        const r = await modal({ title: 'Corregir fecha de nacimiento', intro: 'La persona no puede cambiarla desde la app ni desde la web. Corrígela solo si lo pide y lo acredita (por ejemplo, con el DNI). Queda en el registro con la fecha anterior y el motivo.', fields: [
          { name: 'birth', label: 'Fecha de nacimiento', type: 'date', required: true, value: u.birth_date || '' },
          { name: 'reason', label: 'Motivo (queda en el registro)', type: 'textarea', required: true },
        ], submit: 'Corregir' });
        if (!r) return;
        // Una fecha de menos de 18 años no se guarda (A-07; la base dice
        // `minor_birth_date`): Klendar es solo para mayores de 18, así que se
        // ofrece eliminar la cuenta (con su motivo, su ELIMINAR y tu contraseña).
        const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
        const menor = r.birth > `${Number(hoy.slice(0, 4)) - 18}${hoy.slice(4)}`;
        let esMenor = menor;
        if (!menor) {
          try {
            await rpc('admin_set_birth_date', { p_id: u.id, p_birth_date: r.birth, p_reason: r.reason }); toast('Fecha de nacimiento corregida');
          } catch (e) {
            if (!/minor_birth_date/.test(e.codigo || e.message || '')) throw e;
            esMenor = true;
          }
        }
        if (esMenor) {
          if (!await confirmDlg(en ? 'Under 18' : 'Menor de 18 años', en
            ? 'With that date they would be under 18 and Klendar is only for people aged 18 or over, so the date is not saved. If it is correct, delete the account.'
            : 'Con esa fecha tendría menos de 18 años y Klendar es solo para mayores de 18, así que no se guarda. Si es correcta, elimina la cuenta.', { submit: en ? 'Delete the account…' : 'Eliminar la cuenta…', danger: true })) return;
          a = 'delete';
        }
      }
      if (a === 'email') {
        // Solo para quien ha perdido el acceso a su correo y no puede
        // cambiarlo desde Ajustes: procedimiento en docs/RUNBOOK.md §2g.
        const r = await modal({ title: 'Cambiar el correo de acceso', warn: en
          ? `Only for someone who has lost access to their email and can't change it in Settings. First <b>verify it's them</b> (RUNBOOK §2g): they write from the new address and prove things only the account holder knows. No confirmation email is sent: the new address is marked as confirmed and they get a notification in the app.`
          : `Solo para quien ha perdido el acceso a su correo y no puede cambiarlo desde Ajustes. Antes <b>verifica que es la persona</b> (RUNBOOK §2g): escribe desde el correo nuevo y demuestra cosas que solo sabe quien tiene la cuenta. No sale correo de confirmación: el nuevo queda confirmado y le llega una notificación en la app.`,
          fields: [
            { name: 'email', label: 'Correo nuevo', type: 'email', required: true },
            { name: 'reason', label: 'Cómo lo hemos verificado (queda en el registro)', type: 'textarea', required: true },
          ], submit: 'Cambiar el correo' });
        if (!r || !await confirmaIdentidad()) return;
        await rpc('admin_change_user_email', { p_id: u.id, p_email: r.email, p_reason: r.reason }); toast('Correo cambiado');
      }
      if (a === 'notify') {
        const r = await modal({ title: 'Notificación al usuario', fields: CAMPOS_AVISO, submit: 'Enviar' });
        if (!r) return; await enviaAviso({ p_audience: 'ids', p_user_ids: [u.id], ...textosAviso(r) }); toast('Notificación enviada');
      }
      if (a === 'delete') {
        const r = await modal({ title: 'Eliminar la cuenta definitivamente', warn: en ? `Everything is deleted: profile, redemptions, reviews and favourites. If they own a business, hand it over or delete it first (from its page). This can't be undone. Only do it at the user's request (right to erasure) or for a serious breach.` : 'Se borra todo: perfil, canjes, reseñas y favoritos. Si es propietaria de un negocio, primero hay que traspasarlo o eliminarlo (desde su ficha). No se puede deshacer. Hazlo solo a petición del usuario (derecho de supresión) o por incumplimiento grave.', fields: [{ name: 'reason', label: 'Motivo (queda en el registro)', type: 'textarea', required: true }], submit: 'Eliminar para siempre', danger: true, confirmWord: en ? 'DELETE' : 'ELIMINAR' });
        if (!r || !await confirmaIdentidad()) return;
        await rpc('admin_delete_user', { p_id: u.id, p_reason: r.reason }); toast('Cuenta eliminada'); go('/usuarios'); return;
      }
      route();
    } catch (e) { toast(e.message, true); }
  }); });
}

/** Los motivos de la lista (P03 · A-11): código, español, inglés. Los
 *  mismos que la app y los correos traducen a los 8 idiomas. */
const MOTIVOS_SANCION = [
  ['offensive', 'Insultos o contenido ofensivo', 'Insults or offensive content'],
  ['harassment', 'Acoso o amenazas (grave)', 'Harassment or threats (serious)'],
  ['illegal_content', 'Contenido ilegal (grave)', 'Illegal content (serious)'],
  ['fraud', 'Fraude o trampas (grave)', 'Fraud or cheating (serious)'],
  ['fake_reviews', 'Reseñas o valoraciones falsas', 'Fake reviews or ratings'],
  ['false_closed', 'Avisos falsos de «Estaba cerrado»', 'False “It was closed” reports'],
  ['spam', 'Spam o mensajes para molestar', 'Spam or messages meant to annoy'],
  ['impersonation', 'Hacerse pasar por otra persona o negocio', 'Pretending to be another person or business'],
  ['unfounded_reports', 'Denuncias sin fundamento repetidas', 'Repeated unfounded reports'],
  ['other', 'Otro motivo (con nota)', 'Another reason (with a note)'],
];

/** Sanciones de la cuenta: historial (con lo anulado), denuncias sin
 *  fundamento y el paso siguiente de la escala (aviso → suspensión temporal →
 *  cierre). Con P03: el motivo de la lista, «Quitar…» en lo que está en
 *  vigor y «Anular (fue un error)…» en todo lo no anulado. */
function tarjetaSanciones(x, u, p03 = false) {
  const en = I18N.lang === 'en';
  const nombre = { warning: en ? 'Warning' : 'Aviso', suspension: en ? 'Temporary suspension' : 'Suspensión temporal', ban: en ? 'Closure' : 'Cierre', no_reports: en ? 'No reports' : 'Sin denuncias' };
  const motivo = (s) => {
    const m = MOTIVOS_SANCION.find(([k]) => k === s.reason_code);
    const etiqueta = m ? (en ? m[2] : m[1]).replace(/ \((grave|serious|con nota|with a note)\)$/, '') : (s.reason_code === 'carried' ? (en ? 'From an earlier account with this email' : 'De una cuenta anterior con este correo') : '');
    const nota = (s.reason || '').trim();
    return [etiqueta, nota && nota !== s.reason_label ? nota : ''].filter(Boolean).join(' · ');
  };
  const fin = (s) => s.annulled_at
    ? ` · <span class="tag dim">${en ? 'annulled' : 'anulada'} ${fmtDate(s.annulled_at)}</span>${s.annul_note ? ` <span class="muted">(${esc(s.annul_note)})</span>` : ''}`
    : s.lifted_at ? ` · ${s.end_kind === 'replaced' ? (en ? 'replaced by a closure' : 'sustituida por un cierre') : (en ? 'lifted' : 'levantada')} ${fmtDate(s.lifted_at)}` : '';
  const filas = (x.rows || []).map((s) => `<li${s.annulled_at ? ' style="opacity:.7"' : ''}><b>${esc(nombre[s.kind] || s.kind)}</b> <span class="muted small">· ${fmtDate(s.created_at)}${s.ends_at ? ` → ${fmtDate(s.ends_at)}` : ''}${fin(s)}${s.live ? ` · <span class="tag warn">${en ? 'in force' : 'en vigor'}</span>` : ''}</span><div class="muted small">${esc(motivo(s))}</div>${
    (s.live && (p03 || s.kind === 'no_reports') && s.kind !== 'ban') ? `<button class="btn sm" data-a="liftsancion" data-kind="${esc(s.kind)}" data-id="${esc(s.id)}">${en ? 'Lift…' : 'Quitar…'}</button> ` : ''}${
    (p03 && !s.annulled_at && s.end_kind !== 'replaced') ? `<button class="btn sm ghost" data-a="anularsancion" data-id="${esc(s.id)}">${en ? 'Annul (it was a mistake)…' : 'Anular (fue un error)…'}</button>` : ''}</li>`).join('');
  const n = x.unfounded_reports_90d || 0;
  const aviso = p03 && !x.has_live_warning
    ? ` · <span class="tag dim">${en ? 'no warning in 12 months: only a warning, or a serious reason' : 'sin aviso en 12 meses: solo aviso, o un motivo grave'}</span>` : '';
  return `<div class="card"><h2>${en ? 'Sanctions' : 'Sanciones'}</h2>
    ${filas ? `<ul style="margin:0 0 10px;padding-left:18px;font-size:14px">${filas}</ul>` : `<p class="muted" style="margin:0 0 10px">${en ? 'None so far.' : 'Ninguna hasta ahora.'}</p>`}
    <p class="muted small" style="margin:0 0 10px">${en ? `Unfounded reports in 90 days: ${n}` : `Denuncias sin fundamento en 90 días: ${n}`} · ${en ? 'next step' : 'paso siguiente'}: <b>${esc(nombre[x.next] || x.next)}</b>${aviso}</p>
    ${u.is_admin ? '' : `<button class="btn bad ghost" data-a="sancion">${en ? 'Sanction…' : 'Sancionar…'}</button>`}</div>`;
}

// ── Reseñas y novedades ─────────────────────────────────────────────────────────
async function deleteReview(id) {
  const r = await modal({ title: 'Borrar reseña', intro: 'Se oculta 6 meses (el plazo para pedir que se revise; «Retirado» en Denuncias) y luego se borra. El autor recibe una notificación con el motivo.', fields: [{ name: 'reason', label: 'Motivo', type: 'textarea', required: true }], submit: 'Borrar', danger: true });
  if (!r) return;
  try { await rpc('admin_delete_review', { p_id: id, p_reason: r.reason }); toast('Reseña borrada'); route(); } catch (e) { toast(e.message, true); }
}
async function deletePost(id) {
  const r = await modal({ title: 'Borrar novedad', intro: 'Se oculta 6 meses (el plazo para pedir que se revise; «Retirado» en Denuncias) y luego se borra. El negocio recibe una notificación con el motivo.', fields: [{ name: 'reason', label: 'Motivo', type: 'textarea', required: true }], submit: 'Borrar', danger: true });
  if (!r) return;
  try { await rpc('admin_delete_post', { p_id: id, p_reason: r.reason }); toast('Novedad borrada'); route(); } catch (e) { toast(e.message, true); }
}
/** Aprobar o retirar un texto de la cola «En revisión». true si se hizo. */
async function decideTexto(x, aprobar) {
  const en = I18N.lang === 'en';
  let reason = null;
  if (!aprobar) {
    const intro = {
      post: en ? 'The news post is deleted.' : 'La novedad se borra.',
      review: en ? 'The review is deleted.' : 'La reseña se borra.',
      review_media: en ? 'Only this photo or video is deleted; the review stays.' : 'Solo se borra esa foto o ese vídeo; la reseña se queda.',
      reply: en ? "The reply isn't published (if there was an earlier one, it stays)." : 'La respuesta no se publica (si había otra antes, se queda).',
      business_name: en ? 'The name goes back to the previous one.' : 'El nombre vuelve al anterior.',
      business_description: en ? 'The description goes back to the previous one (or is left empty).' : 'La descripción vuelve a la anterior (o se queda vacía).',
      menu: en ? 'Dishes with that name are deleted; if it is a description, it is removed; if it is a section, it is renamed “Carta”.' : 'Los platos con ese nombre se borran; si es una descripción, se quita; si es un apartado, pasa a llamarse «Carta».',
      closure_reason: en ? 'The closed days stay, without a reason.' : 'Los días cerrados se quedan, sin motivo.',
      highlight: en ? 'It is removed from “What to order here” on their page.' : 'Se quita de «Qué pedir aquí» en su ficha.',
      birthday_gift: en ? 'It is not used: the previous gift stays (if there was none, no gift is given).' : 'No se usa: sigue el regalo anterior (si no había, no se regala nada).',
      stamp_card_name: en ? 'It is not used: the previous name stays. If the card is new, it is deleted.' : 'No se usa: sigue el nombre anterior. Si la tarjeta es nueva, se borra.',
      stamp_card_reward: en ? 'It is not used: the previous reward stays. If the card is new, it is deleted.' : 'No se usa: sigue el premio anterior. Si la tarjeta es nueva, se borra.',
    }[x.kind] || '';
    const r = await modal({
      title: 'Retirar texto',
      intro: `${esc(intro)} ${en ? 'Whoever wrote it gets the reason below and can ask for a review within 6 months.' : 'Quien lo escribió recibe el motivo de abajo y puede pedir que se revise en 6 meses.'}`,
      fields: [{ name: 'reason', label: 'Motivo que verá quien lo publicó (obligatorio por el DSA)', type: 'textarea', required: true }],
      submit: 'Retirar', danger: true,
    });
    if (!r) return false;
    reason = r.reason;
  }
  try {
    const res = await rpc('admin_review_text', { p_kind: x.kind, p_id: x.id, p_approve: aprobar, p_reason: reason });
    if (!res?.ok) {
      toast(res?.error === 'no_previous'
        ? (en ? 'There is no earlier name to go back to: change it from the business page or reject the verification.' : 'No hay un nombre anterior al que volver: cámbialo desde la ficha del negocio o rechaza la verificación.')
        : res?.error === 'outdated' ? (en ? 'The business has already changed it: reload the list.' : 'El negocio ya lo ha cambiado: vuelve a cargar la lista.')
          : res?.error === 'name_taken' ? (en ? 'Another card of that business already has that name.' : 'Otra tarjeta de ese negocio ya tiene ese nombre.')
            : (res?.error || 'Error'), true);
      return false;
    }
    toast(aprobar ? 'Texto aprobado' : 'Texto retirado');
    refreshBadges();
    return true;
  } catch (e) { toast(e.message, true); return false; }
}

PAGES.resenas = async (v) => {
  const p = params();
  // Los textos retenidos tienen una sola cola: «Filtro automático» (antes
  // también aquí, en «En revisión»; propuestas del admin, 12). Un enlace
  // viejo a `?tab=cola` lleva allí.
  if (p.tab === 'cola') { go('/medios', true); return; }
  let tab = ['reviews', 'posts'].includes(p.tab) ? p.tab : 'reviews';
  const sR = st.resenas, sP = st.posts;
  if (p.rating) sR.rating = p.rating;
  const aUrl = () => ponUrl('resenas', { tab: tab === 'reviews' ? null : tab, rating: tab === 'reviews' ? sR.rating : null });
  aUrl();
  v.innerHTML = `
    <div class="page-head"><h1>Reseñas y novedades</h1></div>
    ${helpBox('¿Qué hago aquí?', I18N.lang === 'en' ? `<p><b>Reviews</b> are written by users about businesses; <b>news posts</b> are published by businesses on their page. Only delete them if they break the rules (insults, personal data, spam, content that isn't about the venue). The author gets the reason.</p>` : '<p>Las <b>reseñas</b> las escriben usuarios sobre negocios; las <b>novedades</b> las publican los negocios en su perfil. Bórralos solo si incumplen las normas (insultos, datos personales, spam, contenido que no es del local). El autor recibe el motivo.</p>')}
    ${TEXTOS_N ? `<p class="muted small" style="margin:0 0 12px">${I18N.lang === 'en' ? `${fmtNum(TEXTOS_N)} ${TEXTOS_N === 1 ? 'text is' : 'texts are'} waiting for a decision in <a class="link" href="/medios">Automatic filter</a>.` : `${fmtNum(TEXTOS_N)} ${TEXTOS_N === 1 ? 'texto espera' : 'textos esperan'} una decisión en <a class="link" href="/medios">Filtro automático</a>.`}</p>` : ''}
    <div class="tabs"><button type="button" data-t="reviews" aria-pressed="${tab === 'reviews'}" class="${tab === 'reviews' ? 'on' : ''}">Reseñas</button><button type="button" data-t="posts" aria-pressed="${tab === 'posts'}" class="${tab === 'posts' ? 'on' : ''}">Novedades</button></div>
    <div class="toolbar"><input id="q" class="grow" type="search" aria-label="Buscar por texto, negocio o email" placeholder="Buscar por texto, negocio o email…" value="${esc((tab === 'posts' ? sP.q : sR.q) || '')}"><select id="rating" ${tab === 'posts' ? 'hidden' : ''}>${[['', 'Cualquier puntuación'], ['1', 'Solo 1 ★'], ['2', '≤ 2 ★'], ['3', '≤ 3 ★']].map((o) => `<option value="${o[0]}" ${String(sR.rating || '') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div>
    <div id="list"><div class="loading" role="status">Cargando…</div></div>`;
  const load = enOrden(() => cargaLista());
  const cargaLista = async () => {
    if (tab === 'reviews') {
      const r = await rpc('admin_reviews', { p_query: sR.q || null, p_max_rating: sR.rating ? +sR.rating : null, p_limit: sR.limit, p_offset: sR.offset });
      const pg = pager(sR, r.total, load);
      $('#list').innerHTML = (r.rows.length ? r.rows.map((x) => `<div class="item"><div class="ph">${ms('chat_bubble')}</div><div><h3><span class="stars">${'★'.repeat(x.rating)}${'☆'.repeat(5 - x.rating)}</span> ${I18N.lang === 'en' ? 'at' : 'en'} <a class="link" href="/negocios/${x.business_id}">${esc(x.business)}</a> ${x.moderation_status === 'pending' ? '<span class="tag warn">en revisión</span>' : ''} ${flagTags(x)} ${x.reply_pending ? '<span class="tag warn">respuesta en revisión</span>' : ''} ${x.open_reports ? `<span class="tag bad">${ms('flag')} ${x.open_reports}</span>` : ''}</h3><div class="meta">${esc(x.user_email || (I18N.lang === 'en' ? 'anonymous' : 'anónimo'))} · ${fmtDate(x.created_at)}</div><p>${esc(x.comment || '(sin texto)')}</p>${mediosResena(x.media)}<div class="actions"><button class="btn sm bad" data-del="${x.id}">Borrar…</button></div></div></div>`).join('') : '<div class="tbl-wrap"><div class="empty">Sin reseñas.</div></div>') + pg.html;
      pg.bind($('#list'));
      $$('#list [data-del]').forEach((b) => { b.onclick = () => esperando(b, () => deleteReview(b.dataset.del)); });
    } else {
      const r = await rpc('admin_posts', { p_query: sP.q || null, p_limit: sP.limit, p_offset: sP.offset });
      const pg = pager(sP, r.total, load);
      $('#list').innerHTML = (r.rows.length ? r.rows.map((x) => `<div class="item">${x.image_url ? `<img src="${esc(x.image_url)}" alt="">` : `<div class="ph">${ms('article')}</div>`}<div><h3><a class="link" href="/negocios/${x.business_id}">${esc(x.business)}</a> ${x.moderation_status === 'pending' ? '<span class="tag warn">en revisión</span>' : ''} ${flagTags(x)} ${x.open_reports ? `<span class="tag bad">${ms('flag')} ${x.open_reports}</span>` : ''}</h3><div class="meta">${fmtDate(x.created_at)}</div><p>${esc(x.body || '')}</p><div class="actions"><button class="btn sm bad" data-del="${x.id}">Borrar…</button></div></div></div>`).join('') : '<div class="tbl-wrap"><div class="empty">Sin novedades.</div></div>') + pg.html;
      pg.bind($('#list'));
      $$('#list [data-del]').forEach((b) => { b.onclick = () => esperando(b, () => deletePost(b.dataset.del)); });
    }
  };
  $$('.tabs button').forEach((b) => { b.onclick = () => { tab = b.dataset.t; aUrl(); $$('.tabs button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); $('#rating').hidden = tab === 'posts'; load(); }; });
  $('#q').oninput = debounce(() => { const q = $('#q').value.trim(); sR.q = q; sP.q = q; sR.offset = sP.offset = 0; load(); });
  $('#rating').onchange = () => { sR.rating = $('#rating').value; sR.offset = 0; aUrl(); load(); };
  await load();
};

// ── Denuncias ───────────────────────────────────────────────────────────────
// Una tarjeta por contenido denunciado (publicación, negocio, reseña o
// novedad), con cuántas denuncias tiene, de cuántas personas (con y sin
// cuenta), los motivos y cómo está el contenido. Dentro (/denuncias/<tipo>/<id>),
// cada denuncia con su explicación y quién la puso. Las decisiones se toman
// para todas las abiertas de ese contenido a la vez
// (`admin_resolve_report_group`); a quien denunció le llega la decisión
// (en la app, o por correo si fue sin cuenta).
const MOTIVOS_DENUNCIA = {
  spam: 'Spam o publicidad engañosa', inappropriate: 'Contenido inapropiado u ofensivo', misleading: 'La oferta no es como se anuncia',
  closed: 'El negocio ya no existe o está cerrado', illegal: 'Contenido ilegal', child_abuse: 'Abuso sexual infantil', other: 'Otro motivo',
};
const motivoDen = (r) => I18N.t(MOTIVOS_DENUNCIA[r] || r);
// Cómo está lo denunciado (report_target_state).
const ESTADO_DEN = { published: ['publicado', 'ok'], review: ['en revisión', 'warn'], removed: ['retirado', 'bad'], hidden: ['no visible', 'dim'], deleted: ['borrado', 'dim'] };
const estadoDen = (s) => { const e = ESTADO_DEN[s]; return e ? `<span class="tag ${e[1]}">${esc(I18N.t(e[0]))}</span>` : ''; };
const RESOLUCION_DEN = { removed: 'contenido retirado', no_action: 'cerrada sin retirar', dismissed: 'desestimada', gone: 'ya no estaba', withdrawn: 'retirada por quien denunció' };
// P12 · A-109: lo que lleva días sin decidir (48 h, o 24 h si es grave → «atrasada» a las 72 h).
const plazoDen = (g) => (g?.overdue === 'late' ? `<span class="tag bad">${esc(I18N.t('atrasada'))}</span>` : g?.overdue === 'due' ? `<span class="tag warn">${esc(I18N.t('más de 48 h'))}</span>` : '');
// P12 · A-108: «Ya no está» si ya no se ve (lo borró quien lo publicó, se ocultó o el negocio cerró de verdad).
const yaNoEstaDen = (g) => !!g?.nuevo && (['deleted', 'removed', 'hidden'].includes(g.state) || !!g.closed_permanently);
const TIPO_DEN = { offer: 'Publicación', business: 'Negocio', review: 'Reseña', post: 'Novedad', review_media: 'Foto o vídeo de una reseña', group_request: 'Petición de grupo', question: 'Pregunta de una ficha', question_answer: 'Respuesta a una pregunta', profile: 'Perfil' };
// Una petición de grupo («Grupos y empresas»): la denuncia un negocio que la
// ha recibido; no se ve en la web pública (solo quien pide y los negocios).
const TIPO_GRUPO_DEN = { company_dinner: ['Cena de empresa', 'Company dinner'], afterwork: ['Afterwork', 'Afterwork'], team_activity: ['Actividad de equipo', 'Team activity'], celebration: ['Celebración', 'Celebration'] };
const lineaGrupoDen = (t) => {
  const en = I18N.lang === 'en';
  const k = (TIPO_GRUPO_DEN[t?.kind] || [t?.kind || '', t?.kind || ''])[en ? 1 : 0];
  const dia = t?.event_date ? new Date(`${t.event_date}T12:00:00`).toLocaleDateString(LOC(), { day: 'numeric', month: 'long' }) : '';
  return [k, t?.people ? (en ? `${t.people} people` : `${t.people} personas`) : '', dia].filter(Boolean).join(' · ');
};
/** Dónde se ve en la web pública (reseñas y novedades, con su ancla en la ficha). */
const urlDenunciado = (tipo, id, t) => {
  const b = (t && (t.slug || t.business_id)) || null;
  if (tipo === 'offer') return `/o/${id}`;
  if (tipo === 'group_request' || tipo === 'profile') return '';
  if (tipo === 'business') return `/b/${(t && t.slug) || id}`;
  if (!b) return '';
  // Una foto o un vídeo: la reseña que lo lleva.
  if (tipo === 'review_media') return t.review_id ? `/b/${b}#resena-${t.review_id}` : `/b/${b}`;
  // «Pregúntale al local»: la pregunta en la lista entera de la ficha.
  if (tipo === 'question' || tipo === 'question_answer') return `/b/${b}?ver=preguntas#pregunta-${id}`;
  return `/b/${b}#${tipo === 'review' ? 'resena' : 'novedad'}-${id}`;
};
/** Su ficha dentro del admin. */
const adminDenunciado = (tipo, id, t) => (tipo === 'group_request' ? '' : tipo === 'profile' ? `/usuarios/${id}` : tipo === 'offer' ? `/publicaciones/${id}` : tipo === 'business' ? `/negocios/${id}` : t?.business_id ? `/negocios/${t.business_id}` : '');
/** El título que se enseña: el de la publicación, el nombre del negocio o el texto de la reseña o la novedad. */
const tituloDen = (tipo, t) => {
  const en = I18N.lang === 'en';
  if (!t) return en ? '(content no longer available)' : '(contenido ya no disponible)';
  if (tipo === 'review') return `${'★'.repeat(Math.max(0, Math.min(5, t.rating | 0)))} ${t.title ? `«${t.title}»` : (en ? '(no text)' : '(sin texto)')}`;
  if (tipo === 'post') return t.title ? `«${t.title}»` : (en ? '(photo only)' : '(solo foto)');
  if (tipo === 'review_media') return `${t.media_kind === 'video' ? (en ? 'Video' : 'Vídeo') : (en ? 'Photo' : 'Foto')} ${en ? 'in a review' : 'de una reseña'}${t.title ? ` · «${t.title}»` : ''}`;
  if (tipo === 'group_request') return `${lineaGrupoDen(t)}${t.title ? ` · «${t.title}»` : (en ? ' · (no note)' : ' · (sin nota)')}`;
  // La respuesta, con la pregunta a la que contesta.
  if (tipo === 'question_answer') return `${t.title ? `«${t.title}»` : (en ? '(reply taken down)' : '(respuesta retirada)')}${t.question ? ` · ${en ? 'to' : 'a'} «${t.question}»` : ''}`;
  if (tipo === 'question') return t.title ? `«${t.title}»` : '—';
  return t.title || '—';
};
const miniDen = (tipo, t) => (tipo === 'review_media' && !t?.image && t?.media_url ? `<video src="${esc(t.media_url)}#t=0.5" muted playsinline preload="metadata" aria-hidden="true"></video>` : t?.image && /\.(mp4|webm|mov)(\?|$)/i.test(t.image) ? `<video src="${esc(t.image)}#t=0.5" muted playsinline preload="metadata" aria-hidden="true"></video>` : t?.image ? `<img src="${esc(t.image)}" alt="" loading="lazy">` : `<div class="ph">${ms({ offer: 'bolt', business: 'storefront', review: 'chat_bubble', post: 'article', review_media: 'photo_library', group_request: 'groups', question: 'help', question_answer: 'help' }[tipo] || 'flag')}</div>`);
/** «de Negocio» o, en una petición de grupo, «para Negocio, Otro». */
const deQuienDen = (tipo, t) => {
  const en = I18N.lang === 'en';
  if (tipo === 'business' || !t?.business) return '';
  const nombre = tipo !== 'group_request' && t.business_id ? `<a class="link" href="/negocios/${esc(t.business_id)}">${esc(t.business)}</a>` : esc(t.business);
  return `${tipo === 'group_request' ? (en ? 'to' : 'para') : (en ? 'by' : 'de')} ${nombre}`;
};

/** Retirar y cerrar / cerrar sin retirar / desestimar / en revisión, para
 * todas las abiertas de un contenido. true si se hizo. */
async function decideDenuncias(tipo, id, decision, abiertas) {
  const en = I18N.lang === 'en';
  let reason = null;
  if (decision === 'remove') {
    const intro = {
      offer: en ? 'The publication is taken down (it stops being visible).' : 'La publicación se retira (deja de verse).',
      business: en ? 'The business is deactivated: its page and publications stop being visible.' : 'El negocio se desactiva: su ficha y sus publicaciones dejan de verse.',
      review: en ? 'The review is hidden (no one sees it and it no longer counts in the rating).' : 'La reseña se oculta (nadie la ve y deja de contar en la nota).',
      post: en ? 'The news post is hidden.' : 'La novedad se oculta.',
      review_media: en ? 'Only this photo or video is hidden; the review stays.' : 'Solo se oculta esa foto o ese vídeo; la reseña se queda.',
      profile: en ? 'The name and photo are taken off (a copy is kept to put them back). The person is told why and can set another one; the account is not suspended.' : 'Se quitan el nombre y la foto (se guarda una copia para devolverlos). A esa persona se le dice por qué y puede poner otros; la cuenta no se suspende.',
      group_request: en ? 'The request is closed for every business it went to and its note is taken off (a copy is kept to put it back).' : 'La petición se cierra para todos los negocios a los que se mandó y se quita su nota (se guarda una copia para devolverla).',
      question: en ? 'The question is hidden, with its reply. The person who asked is told why.' : 'La pregunta se oculta, con su respuesta. A quien preguntó se le dice por qué.',
      question_answer: en ? "Only the business's reply is taken off (a copy is kept to put it back): the question goes back to “to answer” and stops being public. The owner and managers are told why." : 'Solo se quita la respuesta del negocio (se guarda una copia para devolverla): la pregunta vuelve a «sin contestar» y deja de verse. Al propietario y a los encargados se les dice por qué.',
    }[tipo] + (en ? ' Editing it does not bring it back. It stays like this for 6 months, the time they have to ask for a review (“Taken down” in Reports), and then it is deleted.' : ' Editarlo no lo vuelve a publicar. Queda así 6 meses, el plazo para pedir que se revise («Retirado» en Denuncias), y luego se borra.');
    const r = await modal({
      title: en ? 'Take down and close all' : 'Retirar y cerrar todas',
      intro: `${esc(intro)} ${en ? `The ${abiertas} open reports are closed and each reporter is told the content was taken down. Whoever posted it gets the reason below and can ask for a review within 6 months.` : `Se cierran las ${abiertas} denuncias abiertas y a cada denunciante se le dice que se ha retirado. Quien lo publicó recibe el motivo de abajo y puede pedir que se revise en 6 meses.`}`,
      fields: [{ name: 'reason', label: 'Motivo que verá quien lo publicó (obligatorio por el DSA)', type: 'textarea', required: true }],
      submit: 'Retirar y cerrar', danger: true,
    });
    if (!r) return false;
    reason = r.reason;
    if (!reason) { toast('Hace falta indicar un motivo.', true); return false; }
  } else if (decision === 'gone') {
    if (!await confirmDlg(en ? 'It’s no longer there' : 'Ya no está', en
      ? `The ${abiertas} open reports are closed and each reporter is told it is no longer on Klendar (whoever posted it deleted it, or it no longer exists). It does not count against anyone.`
      : `Se cierran las ${abiertas} denuncias abiertas y a cada denunciante se le dice que ya no está en Klendar (lo borró quien lo publicó o ya no existe). No cuenta en contra de nadie.`, { submit: en ? 'Close' : 'Cerrar' })) return false;
  } else if (decision !== 'reviewing') {
    // «Cerrar sin retirar» y «Desestimar» acaban igual para quien denunció
    // (el mismo aviso y el mismo correo: lo hemos revisado, no incumple las
    // normas y sigue publicado). Solo cambia cómo queda anotado: van juntos
    // y se elige el motivo dentro.
    const r = await modal({
      title: en ? 'Close without taking down' : 'Cerrar sin retirar',
      intro: esc(en
        ? `The ${abiertas} open reports are closed and the content stays up. Each reporter gets the same message either way: we have reviewed it, it doesn't break the Community guidelines and it stays up (in the app, or by email if they reported without an account).`
        : `Se cierran las ${abiertas} denuncias abiertas y el contenido sigue publicado. A cada denunciante le llega lo mismo en los dos casos: que lo hemos revisado, que no incumple las Normas de la comunidad y que sigue publicado (en la app, o por correo si denunció sin cuenta).`),
      fields: [{ name: 'motivo', label: en ? 'Why it stays up' : 'Por qué sigue publicado', type: 'select', value: decision === 'dismiss' ? 'dismiss' : 'keep',
        help: en ? 'Only “manifestly unfounded” counts against the reporter (several of those and they may lose the ability to report for a while). Use it only for reports that clearly make no sense or are abusive.' : 'Solo «Manifiestamente infundadas» cuenta en contra de quien denunció (si acumula varias, puede quedarse un tiempo sin poder denunciar). Úsalo solo para denuncias que no tienen ningún sentido o son abusivas.',
        options: [['keep', en ? 'It complies with the rules (does not count against the reporter)' : 'Cumple las normas (no cuenta en contra de quien denunció)'], ['dismiss', en ? 'Manifestly unfounded (counts against the reporter)' : 'Manifiestamente infundadas (cuenta en contra de quien denunció)']] }],
      submit: en ? 'Close without taking down' : 'Cerrar sin retirar',
    });
    if (!r) return false;
    decision = r.motivo === 'dismiss' ? 'dismiss' : 'keep';
  }
  try {
    const res = await rpc('admin_resolve_report_group', { p_type: tipo, p_id: id, p_decision: decision, p_reason: reason });
    toast(en ? `${res?.reports ?? 0} ${res?.reports === 1 ? 'report updated' : 'reports updated'}` : `${res?.reports ?? 0} ${res?.reports === 1 ? 'denuncia actualizada' : 'denuncias actualizadas'}`);
    refreshBadges();
    return true;
  } catch (e) { toast(e.message, true); return false; }
}

/** Las dos decisiones a la vista, la que retira la última (regla de los
 * botones de un grupo, GLOSARIO › Aspecto), y lo demás (en revisión, abrir…)
 * en ⋮. */
const botonesDen = (g, extra = []) => `${g.open_count > 0 ? `
  <button class="btn sm ok" data-dec="keep">Cerrar sin retirar…</button>
  <button class="btn sm bad" data-dec="remove" ${g.state === 'deleted' ? 'disabled' : ''}>${g.state === 'removed' ? 'Cerrar (ya retirado)…' : 'Retirar y cerrar todas…'}</button>` : ''}
  ${menuAcciones([g.open_count > 0 && !g.reviewing ? itemMenu('data-dec="reviewing"', 'Marcar en revisión') : '', g.open_count > 0 && yaNoEstaDen(g) ? itemMenu('data-dec="gone"', 'Ya no está…') : '', ...extra], { icono: true, sm: true })}`;

/** Las cifras de un grupo: denuncias, personas, con y sin cuenta, fechas. */
function cifrasDen(g, abiertas = true) {
  const en = I18N.lang === 'en';
  const n = g.n;
  const cuenta = en
    ? `<b>${n}</b> ${abiertas ? (n === 1 ? 'open report' : 'open reports') : (n === 1 ? 'report' : 'reports')} · <b>${g.people}</b> ${g.people === 1 ? 'person' : 'different people'} · ${g.with_account} with an account · ${g.without_account} without`
    : `<b>${n}</b> ${abiertas ? (n === 1 ? 'denuncia abierta' : 'denuncias abiertas') : (n === 1 ? 'denuncia' : 'denuncias')} · <b>${g.people}</b> ${g.people === 1 ? 'persona' : 'personas distintas'} · ${g.with_account} con cuenta · ${g.without_account} sin cuenta`;
  const fechas = g.first_at === g.last_at || n === 1
    ? `${en ? 'On' : 'El'} ${fmtDate(g.last_at)}`
    : `${en ? 'First' : 'Primera'} ${fmtDate(g.first_at)} · ${en ? 'latest' : 'última'} ${fmtDate(g.last_at)}`;
  const otras = abiertas && g.total_count > g.open_count ? ` · ${en ? `${g.total_count - g.open_count} already closed` : `${g.total_count - g.open_count} ya cerradas`}` : '';
  return `<div class="meta">${cuenta}${otras}</div><div class="meta">${fechas}</div>`;
}

// ── Lo retirado, oculto 6 meses (G4-G2, migración 20261299800210 de la app) ──
// «Retirar» ya no borra: oculta hasta que vence el plazo para pedir que se
// revise. Aquí se apunta que lo ha pedido (y así no se borra), se vuelve a
// publicar o se mantiene retirado; a quien lo publicó (y, al devolverlo, a
// quien denunció con cuenta) se le avisa.
const ESTADO_RETIRADA = {
  hidden: ['warn', 'Oculto', 'Hidden'], reviewing: ['warn', 'Revisión pedida', 'Review requested'],
  upheld: ['bad', 'Sigue retirado', 'Kept removed'], restored: ['ok', 'Vuelto a publicar', 'Put back'], purged: ['dim', 'Borrado', 'Deleted'],
};
function tarjetaRetirada(t) {
  const en = I18N.lang === 'en';
  const [cls, es_, en_] = ESTADO_RETIRADA[t.status] || ['dim', t.status, t.status];
  const vivo = ['hidden', 'reviewing', 'upheld'].includes(t.status);
  const lineas = [
    `${en ? 'Taken down' : 'Retirado'} ${fmtDate(t.created_at)}${t.created_by ? ` · ${esc(t.created_by)}` : ''}${t.reason ? ` · ${en ? 'reason' : 'motivo'}: ${esc(t.reason)}` : ''}`,
    t.review_requested_at ? `${en ? 'Review requested' : 'Revisión pedida'} ${fmtDate(t.review_requested_at)}: ${esc(t.review_note || '')}` : '',
    t.decided_at ? `${en ? 'Decided' : 'Decidido'} ${fmtDate(t.decided_at)}${t.decision_note ? `: ${esc(t.decision_note)}` : ''}` : '',
    vivo ? (t.status === 'reviewing'
      ? (en ? 'It is not deleted while the review is pending.' : 'No se borra mientras la revisión esté pendiente.')
      : `${en ? 'Deleted on' : 'Se borra el'} ${fmtDay(t.purge_after)}${en ? ' unless they ask for a review first.' : ' si antes no pide que se revise.'}`) : '',
    t.purged_at ? `${en ? 'Deleted' : 'Borrado'} ${fmtDate(t.purged_at)}` : '',
  ].filter(Boolean);
  return `<h2>${en ? 'Taken down' : 'Retirado'} <span class="tag ${cls}">${esc(en ? en_ : es_)}</span></h2>
    ${lineas.map((l) => `<p class="meta">${l}</p>`).join('')}
    ${vivo ? `<div class="actions">
      ${t.status !== 'reviewing' ? `<button class="btn sm" data-td="review">${en ? 'Review requested…' : 'Ha pedido revisión…'}</button>` : ''}
      <button class="btn sm ok" data-td="restore">${en ? 'Put it back…' : 'Volver a publicar…'}</button>
      ${t.status !== 'upheld' ? `<button class="btn sm bad ghost" data-td="uphold">${en ? 'Keep it removed…' : 'Mantener retirado…'}</button>` : ''}
    </div>` : ''}`;
}
/** Los botones de una retirada (`t`) dentro de `caja`; `hecho()` al decidir. */
function enlazaRetirada(caja, t, hecho) {
  if (!caja) return;
  $$('[data-td]', caja).forEach((b) => { b.onclick = () => esperando(b, async () => {
    if (await decideRetirada(t, b.dataset.td)) await hecho();
  }); });
}
async function decideRetirada(t, accion) {
  const en = I18N.lang === 'en';
  const txt = {
    review: [en ? 'Review requested' : 'Ha pedido revisión', en ? 'Note how and when they asked (for example “email to info@ of 12-12”). While it is pending it is not deleted.' : 'Apunta cómo y cuándo lo ha pedido (por ejemplo «correo a info@ del 12-12»). Mientras esté pendiente no se borra.', en ? 'How and when' : 'Cómo y cuándo', en ? 'Save' : 'Guardar'],
    restore: [en ? 'Put it back' : 'Volver a publicar', en ? 'It becomes visible again as it was. Whoever posted it is told, and so is everyone who reported it with an account (those who reported without one are not: write to them if needed; their email is on each report).' : 'Vuelve a verse como estaba. Se avisa a quien lo publicó y a quien lo denunció con cuenta (a quien denunció sin cuenta no le llega nada: escríbele si hace falta; su correo está en cada denuncia).', en ? 'Why (for the record)' : 'Por qué (para el registro)', en ? 'Put it back' : 'Volver a publicar'],
    uphold: [en ? 'Keep it removed' : 'Mantener retirado', en ? 'Whoever posted it is told it stays removed and that they can go to court. It is deleted when the 6 months are up.' : 'A quien lo publicó se le dice que sigue retirado y que puede acudir a los tribunales. Se borra al cumplirse los 6 meses.', en ? 'Why (for the record)' : 'Por qué (para el registro)', en ? 'Keep it removed' : 'Mantener retirado'],
  }[accion];
  if (!txt) return false;
  const r = await modal({ title: txt[0], intro: esc(txt[1]), fields: [{ name: 'note', label: txt[2], type: 'textarea', required: true }], submit: txt[3], danger: accion === 'uphold' });
  if (!r) return false;
  if (!(r.note || '').trim()) { toast(RPC_ERRORS.reason_required, true); return false; }
  try {
    await rpc('admin_takedown_decide', { p_id: t.id, p_action: accion, p_note: r.note.trim() });
  } catch (e) {
    if (/admin_takedown_decide|PGRST202|schema cache/i.test(String(e?.codigo || e?.message || ''))) {
      toast(en ? 'Missing the app’s migration 20261299800210 in this database: nothing has been changed.' : 'Falta la migración 20261299800210 de la app en esta base: no se ha cambiado nada.', true);
      return false;
    }
    toast(e.message, true);
    return false;
  }
  toast({ review: en ? 'Noted: it won’t be deleted until you decide' : 'Apuntado: no se borra hasta que decidas', restore: en ? 'Put back: they have been told' : 'Vuelto a publicar: se les ha avisado', uphold: en ? 'Kept removed: they have been told' : 'Sigue retirado: se le ha avisado' }[accion]);
  return true;
}
/** «Retirado · en plazo de revisión»: lo que está oculto, primero lo que
 * tiene la revisión pedida. Sin la migración (prod antes de Iván), lo dice. */
async function listaRetirados(caja, s, load) {
  const en = I18N.lang === 'en';
  let r;
  try {
    r = await rpc('admin_report_takedowns', { p_status: 'live', p_limit: s.limit, p_offset: s.offset });
  } catch (e) {
    if (/admin_report_takedowns|PGRST202|schema cache/i.test(String(e?.codigo || e?.message || ''))) {
      caja.innerHTML = `<div class="tbl-wrap"><div class="empty">${en ? 'Missing the app’s migration 20261299800210 in this database: until then, “Take down” deletes as before.' : 'Falta la migración 20261299800210 de la app en esta base: hasta entonces, «Retirar» borra como antes.'}</div></div>`;
      return;
    }
    throw e;
  }
  const pg = pager(s, r.total, load);
  caja.innerHTML = ((r.rows || []).length ? r.rows.map((t) => {
    const det = t.has_reports ? `/denuncias/${t.target_type}/${t.target_id}` : '';
    return `<div class="item den-grupo" data-tdid="${esc(t.id)}">${miniDen(t.target_type, t.target || {})}<div style="min-width:0">
      <h3>${det ? `<a class="link" href="${det}">${esc(tituloDen(t.target_type, t.target))}</a>` : esc(tituloDen(t.target_type, t.target))}</h3>
      <div class="meta">${tag(t.target_type, 'dim')} ${deQuienDen(t.target_type, t.target || {})}</div>
      ${tarjetaRetirada(t).replace(/^<h2>[^]*?<\/h2>/, `<div class="meta"><span class="tag ${(ESTADO_RETIRADA[t.status] || ['dim'])[0]}">${esc((ESTADO_RETIRADA[t.status] || [0, t.status, t.status])[en ? 2 : 1])}</span></div>`)}
    </div></div>`;
  }).join('') : `<div class="tbl-wrap"><div class="empty">${en ? 'Nothing taken down within the review period.' : 'Nada retirado en plazo de revisión.'}</div></div>`) + pg.html;
  pg.bind(caja);
  (r.rows || []).forEach((t) => enlazaRetirada($(`[data-tdid="${t.id}"]`, caja), t, load));
  I18N.translate(caja);
}

PAGES.denuncias = async (v, tipoRuta) => {
  const [, tipoD, idD] = currentRoute();
  if (tipoRuta && TIPO_DEN[tipoD] && /^[0-9a-f-]{36}$/i.test(idD || '')) return denunciasDe(v, tipoD, idD);
  const s = st.denuncias;
  const en = I18N.lang === 'en';
  const DEF = { status: 'open', type: 'all' };
  for (const k in DEF) s[k] = s[k] ?? DEF[k];
  const aUrl = filtrosEnUrl('denuncias', s, Object.keys(DEF), DEF);
  v.innerHTML = `
    <div class="page-head"><h1>Denuncias</h1></div>
    ${avisoTodoRevisado('denuncias')}
    ${helpBox('¿Qué hago aquí?', en
      ? `<p>One card per reported item (publication, business, review, news post or group request), with how many reports it has, from how many different people (with and without an account), the reasons and whether it's still up. Open it (“See the reports”) to read each report and who made it. Decide for all its open reports at once: <b>Take down and close all</b> (the publication is taken down, the business deactivated, the review or news post hidden, the group request closed; whoever posted it gets the reason and can ask for a review within 6 months: until then it stays hidden in <b>Taken down</b>, where you can note the request, put it back or keep it removed; after 6 months it is deleted) or <b>Close without taking down</b> (it stays up; inside you choose whether it complies or the reports are unfounded: the reporter gets the same message either way). In <b>⋮</b>, “Mark as under review” and open it on the website. Every reporter is told the decision: in the app if they have an account, by email if they reported without one. By law (DSA, art. 16) reports must be handled diligently and the decision explained.</p><p>People without an account report from klendar.app (“Report illegal content” in the footer, or “Report” on any page without being logged in). Their name and email are only visible here.</p>`
      : `<p>Una tarjeta por cada contenido denunciado (publicación, negocio, reseña, novedad o petición de grupo), con cuántas denuncias tiene, de cuántas personas distintas (con y sin cuenta), los motivos y si sigue publicado. Ábrelo («Ver las denuncias») para leer cada denuncia y quién la puso. Decide para todas sus denuncias abiertas a la vez: <b>Retirar y cerrar todas</b> (la publicación se retira, el negocio se desactiva, la reseña o la novedad se ocultan, la petición de grupo se cierra; quien lo publicó recibe el motivo y puede pedir que se revise en 6 meses: hasta entonces queda oculto en <b>Retirado</b>, donde apuntas la petición, lo vuelves a publicar o lo mantienes retirado; a los 6 meses se borra) o <b>Cerrar sin retirar</b> (sigue publicado; dentro eliges si cumple las normas o si las denuncias no tienen fundamento: a quien denunció le llega lo mismo). En <b>⋮</b>, «Marcar en revisión» y abrirlo en la web. A cada denunciante le llega la decisión: en la app si tiene cuenta, por correo si denunció sin ella. Por ley (DSA, art. 16) hay que resolverlas con diligencia y explicar la decisión.</p><p>Quien no tiene cuenta denuncia desde klendar.app («Denunciar contenido ilegal» en el pie, o «Denunciar» en cualquier ficha sin haber entrado). Su nombre y su correo solo se ven aquí.</p>`)}
    <div class="toolbar">
      <input id="q" class="grow" type="search" placeholder="Buscar por título, negocio, ciudad o motivo…" aria-label="Buscar en denuncias" value="${esc(s.q || '')}">
      <select id="status">${[['open', 'Con denuncias abiertas'], ['closed', 'Ya cerradas'], ['retirado', 'Retirado · en plazo de revisión'], ['all', 'Todo']].map((o) => `<option value="${o[0]}" ${(s.status || 'open') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
      <select id="type">${[['all', 'Todo tipo'], ['offer', 'Publicaciones'], ['business', 'Negocios'], ['review', 'Reseñas'], ['review_media', 'Fotos y vídeos de reseñas'], ['post', 'Novedades'], ['group_request', 'Peticiones de grupo'], ['profile', 'Perfiles'], ['question', 'Preguntas'], ['question_answer', 'Respuestas a preguntas']].map((o) => `<option value="${o[0]}" ${(s.type || 'all') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
    </div>
    <div id="list"><div class="loading" role="status">Cargando…</div></div>`;
  const load = enOrden(() => cargaLista());
  const cargaLista = async () => {
    if (s.status === 'retirado') return listaRetirados($('#list'), s, load);
    const abiertas = (s.status || 'open') === 'open';
    const q = (s.q || '').trim();
    // La búsqueda la hace la base, con todas (título, negocio, ciudad,
    // motivo o id de lo denunciado), y va por páginas como sin buscar.
    const r = await rpc('admin_report_groups', { p_status: s.status || 'open', p_type: s.type || 'all', p_min_open: 0, p_limit: s.limit, p_offset: s.offset, p_query: q || null });
    const filas = r.rows;
    const pg = pager(s, r.total, load);
    $('#list').innerHTML = (filas.length ? filas.map((g) => {
      const t = g.target || {};
      const url = urlDenunciado(g.target_type, g.target_id, t);
      const det = `/denuncias/${g.target_type}/${g.target_id}`;
      g.nuevo = 'gravity' in g;
      return `
      <div class="item den-grupo${g.open_count >= 3 ? ' den-caliente' : ''}" data-tipo="${esc(g.target_type)}" data-id="${esc(g.target_id)}" data-abiertas="${g.open_count}">${miniDen(g.target_type, t)}<div style="min-width:0">
        <h3><a class="link" href="${det}">${esc(tituloDen(g.target_type, g.target))}</a></h3>
        <div class="meta">${tag(g.target_type, 'dim')} ${estadoDen(g.state)} ${g.reviewing ? tag('reviewing') : ''} ${abiertas ? plazoDen(g) : ''} ${g.changed ? `<span class="tag warn">${esc(I18N.t('editado después'))}</span>` : ''} ${deQuienDen(g.target_type, t)}${t.city ? ` · ${esc(t.city)}` : ''}</div>
        ${cifrasDen(g, abiertas)}
        ${typeof lineaDenunciaIA === 'function' ? lineaDenunciaIA(g.ai) : ''}
        <div class="den-motivos">${(g.reasons || []).map((m) => `<span class="tag ${m.reason === 'child_abuse' || m.reason === 'illegal' ? 'bad' : 'dim'}">${esc(motivoDen(m.reason))} · ${m.n}</span>`).join(' ')}</div>
        <div class="actions">
          <a class="btn sm" href="${det}">${en ? `See the reports (${g.total_count})` : `Ver las denuncias (${g.total_count})`}</a>
          ${botonesDen(g, [url ? enlaceMenu(`${APP_URL}${url}`, `${en ? 'Open on the website' : 'Abrir en la web'} ↗`, true) : ''])}
        </div>
      </div></div>`;
    }).join('') : `<div class="tbl-wrap"><div class="empty">${abiertas ? 'No hay denuncias abiertas.' : 'Sin denuncias con esos filtros.'}</div></div>`) + pg.html;
    pg.bind($('#list'));
    $$('#list [data-dec]').forEach((b) => { b.onclick = () => esperando(b, async () => {
      const card = b.closest('[data-tipo]');
      if (await decideDenuncias(card.dataset.tipo, card.dataset.id, b.dataset.dec, +card.dataset.abiertas)) await load();
    }); });
    I18N.translate($('#list'));
  };
  ['status', 'type'].forEach((k) => { $('#' + k).onchange = () => { s[k] = $('#' + k).value; s.offset = 0; aUrl(); load(); }; });
  $('#q').oninput = debounce(() => { s.q = $('#q').value.trim(); s.offset = 0; load(); });
  enfocaAviso(v);
  await load();
};

/** Un contenido denunciado: qué es, cómo está y cada denuncia. */
async function denunciasDe(v, tipo, id) {
  const en = I18N.lang === 'en';
  const d = await rpc('admin_report_group', { p_type: tipo, p_id: id });
  const t = d.target || {};
  const reps = d.reports || [];
  const abiertas = reps.filter((r) => ['open', 'reviewing'].includes(r.status));
  const personas = new Set(reps.filter((r) => ['open', 'reviewing'].includes(r.status)).map((r) => r.reporter?.kind === 'account' ? r.reporter.id : r.reporter?.email ? `m:${r.reporter.email.toLowerCase()}` : r.id)).size;
  const motivos = {};
  for (const r of (abiertas.length ? abiertas : reps)) motivos[r.reason] = (motivos[r.reason] || 0) + 1;
  const url = urlDenunciado(tipo, id, t);
  const ficha = adminDenunciado(tipo, id, t);
  const g = {
    n: abiertas.length || reps.length, open_count: abiertas.length, total_count: reps.length, people: personas || new Set(reps.map((r) => r.reporter?.id || r.reporter?.email || r.id)).size,
    with_account: (abiertas.length ? abiertas : reps).filter((r) => r.channel === 'account').length,
    without_account: (abiertas.length ? abiertas : reps).filter((r) => r.channel === 'public').length,
    first_at: (abiertas.length ? abiertas : reps).reduce((m, r) => (!m || r.created_at < m ? r.created_at : m), null),
    last_at: (abiertas.length ? abiertas : reps).reduce((m, r) => (!m || r.created_at > m ? r.created_at : m), null),
    state: d.state, reviewing: abiertas.some((r) => r.status === 'reviewing'),
    nuevo: 'snapshot' in d, closed_permanently: !!d.closed_permanently,
  };
  // P12 · A-108: un negocio denunciado por «ya no existe»: atajo a su ficha para marcarlo cerrado.
  const porCerrado = tipo === 'business' && !d.closed_permanently && abiertas.some((r) => r.reason === 'closed');
  const quien = (r) => {
    const p = r.reporter || {};
    if (p.kind === 'account') return `${en ? 'Account' : 'Cuenta'}: <a class="link" href="/usuarios/${esc(p.id)}">${esc(p.email || p.name || (en ? 'user' : 'usuario'))}</a>${p.name && p.email ? ` <span class="muted">(${esc(p.name)})</span>` : ''}`;
    if (p.kind === 'public') {
      const datos = [p.name ? esc(p.name) : '', p.email ? `<a class="link" href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : ''].filter(Boolean).join(' · ');
      const correos = [p.ack_sent_at ? `${en ? 'receipt sent' : 'acuse enviado'} ${fmtDate(p.ack_sent_at)}` : '', p.decision_sent_at ? `${en ? 'decision sent' : 'decisión enviada'} ${fmtDate(p.decision_sent_at)}` : ''].filter(Boolean).join(' · ');
      return `<span class="tag warn">${en ? 'no account' : 'sin cuenta'}</span> ${datos || `<span class="muted">${en ? 'anonymous (no name or email)' : 'anónima (sin nombre ni correo)'}</span>`}${p.good_faith ? ` · <span class="muted">${en ? 'good-faith statement ✓' : 'declaración de buena fe ✓'}</span>` : ''}${correos ? `<div class="meta">${correos}</div>` : ''}`;
    }
    return `<span class="muted">${en ? 'deleted account' : 'cuenta borrada'}</span>`;
  };
  v.innerHTML = `
    <div class="page-head"><a class="btn sm ghost" href="/denuncias">← ${en ? 'Reports' : 'Denuncias'}</a></div>
    ${abiertas.length ? avisoSiguiente('denuncias') : ''}
    <div class="card den-ficha">
      <div class="item" style="border:0;padding:0">${miniDen(tipo, d.target)}<div style="min-width:0">
        <h1 style="margin:0 0 4px;font-size:22px">${esc(tituloDen(tipo, d.target))}</h1>
        <div class="meta">${tag(tipo, 'dim')} ${estadoDen(d.state)} ${g.reviewing ? tag('reviewing') : ''} ${deQuienDen(tipo, t)}${t.city ? ` · ${esc(t.city)}` : ''}</div>
        ${tipo === 'review_media' && t.media_url ? `<p class="meta"><a class="link" href="${esc(urlSegura(t.media_url))}" target="_blank" rel="noopener">${t.media_kind === 'video' ? (en ? 'Watch the video' : 'Ver el vídeo') : (en ? 'See the photo' : 'Ver la foto')} ↗</a></p>` : ''}
        ${d.live ? '' : `<p class="meta">${en ? 'It no longer exists: this is how it was when it was reported.' : 'Ya no existe: así estaba cuando lo denunciaron.'}</p>`}
        ${cifrasDen(g, abiertas.length > 0)}
        <div class="den-motivos">${Object.entries(motivos).sort((a, b) => b[1] - a[1]).map(([m, n]) => `<span class="tag ${m === 'child_abuse' || m === 'illegal' ? 'bad' : 'dim'}">${esc(motivoDen(m))} · ${n}</span>`).join(' ')}</div>
        <div class="actions">
          ${botonesDen(g, [
            url && d.live ? enlaceMenu(`${APP_URL}${url}`, `${en ? 'Open on the website' : 'Abrir en la web'} ↗`, true) : '',
            ficha ? enlaceMenu(ficha, tipo === 'offer' ? (en ? 'Publication in the admin' : 'Publicación en el admin') : (en ? 'Business in the admin' : 'Negocio en el admin')) : '',
            porCerrado ? enlaceMenu(`/negocios/${id}`, en ? 'Mark the business as closed (on its page)…' : 'Marcar el negocio como cerrado (en su ficha)…') : '',
          ])}
        </div>
      </div></div>
    </div>
    ${d.changed && d.snapshot ? `<div class="card"><h2>${en ? 'How it was when it was reported' : 'Así estaba al denunciarlo'}</h2>
      <p class="meta">${en ? 'It has been edited since the first report: decide on what was reported and on what it shows now.' : 'Se ha editado después de la primera denuncia: decide sobre lo que se denunció y sobre lo que se ve ahora.'}</p>
      <div class="item" style="border:0;padding:0">${miniDen(tipo, d.snapshot)}<div style="min-width:0"><h3>${esc(tituloDen(tipo, d.snapshot))}</h3>${d.snapshot.body ? `<p class="den-texto">${esc(String(d.snapshot.body).slice(0, 600))}</p>` : ''}</div></div></div>` : ''}
    ${d.takedown ? `<div class="card" id="retirada">${tarjetaRetirada(d.takedown)}</div>` : ''}
    ${reps.some((r) => r.reason === 'child_abuse' && ['open', 'reviewing'].includes(r.status)) ? `<div class="card den-aviso">${en ? '<b>Child sexual abuse.</b> If the report looks credible, take the content down straight away and report it to the Police (Policía Nacional, <a class="link" href="https://www.policia.es/_es/colabora.php" target="_blank" rel="noopener">policia.es</a>) or the Guardia Civil: the DSA (art. 18) requires informing the authorities of any suspected offence that threatens someone’s life or safety. Do not download or forward the material.' : '<b>Abuso sexual infantil.</b> Si la denuncia parece creíble, retira el contenido en el acto y avisa a la Policía Nacional (<a class="link" href="https://www.policia.es/_es/colabora.php" target="_blank" rel="noopener">policia.es</a>) o a la Guardia Civil: el DSA (art. 18) obliga a informar a las autoridades de cualquier sospecha de delito que amenace la vida o la seguridad de alguien. No descargues ni reenvíes el material.'}</div>` : ''}
    <div class="card"><h2>${en ? `Reports (${reps.length})` : `Denuncias (${reps.length})`}</h2>
      ${reps.map((r) => `<div class="item den-fila" style="grid-template-columns:1fr" data-rep="${esc(r.id)}"><div>
        <h3>${esc(motivoDen(r.reason))} ${tag(r.status)} ${r.resolution && r.resolution !== 'dismissed' ? `<span class="tag dim">${esc(I18N.t(RESOLUCION_DEN[r.resolution] || r.resolution))}</span>` : ''} <span class="muted small">${en ? 'ref.' : 'ref.'} ${esc(r.ref)}</span></h3>
        <div class="meta">${fmtDate(r.created_at)}${r.resolved_at ? ` · ${en ? 'closed' : 'cerrada'} ${fmtDate(r.resolved_at)}` : ''}${r.withdrawn_at ? ` · ${en ? 'withdrawn by the reporter' : 'retirada por quien denunció'}` : ''}${r.good_faith && r.channel === 'account' ? ` · ${en ? 'good-faith statement ✓' : 'declaración de buena fe ✓'}` : ''}</div>
        <div class="meta">${quien(r)}</div>
        ${r.details ? `<p class="den-texto">${esc(r.details)}</p>` : `<p class="meta">${en ? 'No explanation.' : 'Sin explicación.'}</p>`}
        ${['open', 'reviewing'].includes(r.status) ? `<div class="actions"><button class="btn sm ghost" data-una="dismissed">${en ? 'Dismiss this one' : 'Desestimar esta'}</button></div>` : ''}
      </div></div>`).join('')}
    </div>`;
  // Cerradas todas las abiertas: al siguiente contenido con denuncias.
  const alDecidir = (cierra) => (cierra && abiertas.length ? alSiguiente('denuncias', `${tipo}/${id}`) : route());
  $$('[data-dec]', v).forEach((b) => { b.onclick = () => esperando(b, async () => {
    if (await decideDenuncias(tipo, id, b.dataset.dec, abiertas.length)) await alDecidir(b.dataset.dec !== 'reviewing');
  }); });
  if (d.takedown) enlazaRetirada($('#retirada', v), d.takedown, () => route());
  $$('[data-una]', v).forEach((b) => { b.onclick = () => esperando(b, async () => {
    if (!await confirmDlg(en ? 'Dismiss this report' : 'Desestimar esta denuncia', en ? 'Only this report is dismissed (unfounded). The reporter is told the content stays up.' : 'Solo se desestima esta denuncia (sin fundamento). A quien la puso se le dice que el contenido sigue publicado.', { submit: 'Desestimar' })) return;
    try { await rpc('admin_resolve_report', { p_id: b.closest('[data-rep]').dataset.rep, p_status: 'dismissed', p_action: 'none', p_reason: null }); toast('Denuncia actualizada'); refreshBadges(); await alDecidir(abiertas.length === 1); } catch (e) { toast(e.message, true); }
  }); });
  enfocaAviso(v);
}

// ── Mensajes a clientes ─────────────────────────────────────────────────────
// Los mensajes de «Avisar a mis clientes» que la moderación automática ha
// parado (mencionan tabaco o apuestas) esperan aquí: se envían tal
// cual o se rechazan con un motivo opcional, que el negocio recibe. El resto
// ya salió solo; se listan para poder mirar qué se manda.
const ESTADO_MENSAJE = { review: ['warn', 'En revisión'], sent: ['ok', 'Enviado'], rejected: ['bad', 'No enviado'] };
// ── «¿Es tu negocio?», posibles duplicados y cuentas inactivas (2026-10-29) ─
// Migraciones 20261029100000/01/10. Los textos van en los dos idiomas aquí
// mismo (`en ? … : …`): llevan nombres y números intercalados.

st.reclamaciones = { status: 'pending', limit: 50, offset: 0 };

/** Por qué dos fichas parecen la misma. */
const motivoDuplicado = (c, en) => (c.reason === 'same_name_city'
  ? (en ? 'Same name in the same city' : 'Mismo nombre en la misma ciudad')
  : (en ? `${fmtNum(c.distance_m || 0)} m away with a similar name` : `A ${fmtNum(c.distance_m || 0)} m con un nombre parecido`));

/** Lo que tiene una ficha, en corto (para decidir cuál se queda). */
const cuentaFicha = (k, en) => (k ? [
  `${fmtNum(k.publications || 0)} ${en ? 'publications' : 'publicaciones'}`,
  `${fmtNum(k.reviews || 0)} ${en ? 'reviews' : 'reseñas'}`,
  `${fmtNum(k.favorites || 0)} ${en ? 'favourites' : 'favoritos'}`,
  `${fmtNum(k.team || 0)} ${en ? 'in the team' : 'en el equipo'}`,
].join(' · ') : '');

/** «No es duplicado»: la pareja deja de avisarse. */
async function noEsDuplicado(a, b) {
  const en = I18N.lang === 'en';
  if (!await confirmDlg(en ? 'Not a duplicate' : 'No es duplicado',
    esc(en ? 'We will stop flagging these two as possible duplicates. You can still merge them by hand.' : 'Dejaremos de avisar de que estas dos pueden ser la misma. Se pueden seguir uniendo a mano.'),
    { submit: en ? 'Not a duplicate' : 'No es duplicado' })) return false;
  await rpc('admin_dismiss_duplicate', { p_a: a, p_b: b });
  toast(en ? 'Marked as not a duplicate' : 'Marcado como no duplicado');
  return true;
}

/** «Fusionar»: una ficha desaparece dentro de la otra. Solo sola si la que
 * sobra está vacía; si no, el procedimiento manual (RUNBOOK §4b). */
async function fusionar(actual, otra, { ir = true } = {}) {
  const en = I18N.lang === 'en';
  const r = await modal({
    title: en ? 'Merge the two pages' : 'Fusionar las dos fichas',
    intro: esc(en
      ? 'One page stays and the other disappears: its favourites and its named addresses (old links) move to the one that stays, it is deleted like “Delete business” and its owner is told they can claim the other one. It is only done automatically if the page that goes is empty (no publications, reviews, news, stamp cards, menu, gifts, payments or other team members); otherwise follow the manual procedure (RUNBOOK §4b).'
      : 'Una ficha se queda y la otra desaparece: sus favoritos y sus direcciones con nombre (los enlaces viejos) pasan a la que se queda, se elimina como con «Eliminar negocio» y a su dueño se le dice que puede reclamar la otra. Solo se hace sola si la que sobra está vacía (sin publicaciones, reseñas, novedades, tarjetas, carta, regalos, pagos ni más equipo); si no, el procedimiento manual (RUNBOOK §4b).'),
    fields: [
      { name: 'keep', label: en ? 'Which one stays' : 'Cuál se queda', type: 'select', value: otra.id,
        options: [[otra.id, `${otra.name}${otra.city ? ` (${otra.city})` : ''}`], [actual.id, `${actual.name}${actual.city ? ` (${actual.city})` : ''}`]] },
      { name: 'reason', label: en ? 'Note for the record (optional)' : 'Nota para el registro (opcional)', type: 'textarea' },
    ],
    submit: en ? 'Merge' : 'Fusionar', danger: true,
  });
  if (!r || !await confirmaIdentidad()) return false;
  const keep = r.keep;
  const drop = keep === actual.id ? otra.id : actual.id;
  try {
    await rpc('admin_merge_businesses', { p_keep: keep, p_drop: drop, p_reason: r.reason || null });
  } catch (e) {
    if (String(e.codigo || e.message).includes('merge_manual')) {
      toast(en ? 'The page that goes has content: follow the manual procedure (RUNBOOK §4b).' : 'La ficha que sobra tiene contenido: sigue el procedimiento manual (RUNBOOK §4b).', true);
      return false;
    }
    throw e;
  }
  toast(en ? 'Merged' : 'Fusionadas');
  if (ir) go(`/negocios/${keep}`);
  else refreshBadges();
  return true;
}

/** En la ficha de un negocio: las que se le parecen. */
function tarjetaDuplicados(b, lista) {
  const en = I18N.lang === 'en';
  if (!lista?.length) return '';
  return `<div class="card warnbox" id="duplicados"><h2>${ms('content_copy')} ${en ? 'Possible duplicates' : 'Posibles duplicados'}</h2>
    <p class="muted" style="margin:0 0 8px">${esc(en ? 'Pages that look like this one. Open both and decide: if they are the same, merge them; if not, mark them so we stop flagging them.' : 'Fichas que se parecen a esta. Abre las dos y decide: si son la misma, fusiónalas; si no, márcalo y dejaremos de avisar.')}</p>
    ${lista.map((c) => `<div class="item" style="grid-template-columns:1fr"><div>
      <h3><a class="link" href="/negocios/${esc(c.id)}">${esc(c.name)}</a> ${tag(c.verification_status)} <span class="muted small">${esc(c.city || '')}</span></h3>
      <div class="meta">${esc(motivoDuplicado(c, en))}${c.owner_email ? ` · ${esc(c.owner_email)}` : ''} · ${en ? 'joined' : 'alta'} ${fmtDay(c.created_at)}</div>
      <div class="meta">${esc(cuentaFicha(c.counts, en))}</div>
      <div class="actions"><a class="btn sm" href="/negocios/${esc(c.id)}">${en ? 'Open' : 'Abrir'}</a>
        <button class="btn sm" data-nodup="${esc(c.id)}">${en ? 'Not a duplicate' : 'No es duplicado'}</button>
        <button class="btn sm bad" data-fusion="${esc(c.id)}">${en ? 'Merge…' : 'Fusionar…'}</button></div>
    </div></div>`).join('')}
  </div>`;
}
function enlazaDuplicados(v, b, lista) {
  $$('[data-nodup]', v).forEach((btn) => { btn.onclick = () => esperando(btn, async () => { if (await noEsDuplicado(b.id, btn.dataset.nodup)) route(); }); });
  $$('[data-fusion]', v).forEach((btn) => { btn.onclick = () => esperando(btn, async () => {
    const otra = lista.find((x) => x.id === btn.dataset.fusion);
    if (otra) await fusionar({ id: b.id, name: b.name, city: b.city }, otra);
  }); });
}

PAGES.duplicados = async (v) => {
  const en = I18N.lang === 'en';
  // Por partes, con «Ver más» (antes se cortaba en 100 sin avisar).
  const partes = porPartes('admin_duplicate_alerts', (n, filas) => rpcParte('admin_duplicate_alerts', { p_limit: n, p_offset: filas.length }, { p_limit: 100 }));
  await partes.primera();
  v.innerHTML = `
    <div class="page-head"><h1>${en ? 'Possible duplicates' : 'Posibles duplicados'}</h1></div>
    ${helpBox(en ? 'What do I do here?' : '¿Qué hago aquí?', en
      ? '<p>When a business signs up (or changes its name or place while pending), we look for pages with the <b>same name in the same city</b> (ignoring accents, capitals, punctuation and “S.L.”) or <b>less than 50 m away with a similar name</b>. Here are the pending ones and those that joined in the last 90 days. Open both: if they are the same business, <b>merge</b> them from the business page (automatic only if the one that goes is empty; otherwise RUNBOOK §4b); if not, <b>Not a duplicate</b>. If someone created a page for a business that is not theirs, the real owner can claim it (“Is this your business?”).</p>'
      : '<p>Al dar de alta un negocio (o cambiarle el nombre o el sitio mientras está pendiente) buscamos fichas con el <b>mismo nombre en la misma ciudad</b> (sin tildes, mayúsculas, signos ni «S.L.») o <b>a menos de 50 m con un nombre parecido</b>. Aquí están los pendientes y las altas de los últimos 90 días. Abre las dos: si son el mismo negocio, <b>fusiónalas</b> desde la ficha del negocio (sola solo si la que sobra está vacía; si no, RUNBOOK §4b); si no, <b>No es duplicado</b>. Si alguien creó la ficha de un negocio que no es suyo, el dueño de verdad puede reclamarla («¿Es tu negocio?»).</p>')}
    <div id="list"></div>`;
  const pinta = () => {
  const lista = partes.filas;
  $('#list', v).innerHTML = (lista.length ? lista.map((x) => `<div class="item" data-parte-fila><div class="ph">${ms('content_copy')}</div><div>
      <h3><a class="link" href="/negocios/${esc(x.id)}">${esc(x.name)}</a> ${tag(x.verification_status)} <span class="muted small">${esc(x.city || '')} · ${en ? 'joined' : 'alta'} ${fmtDay(x.created_at)}</span></h3>
      ${(x.candidates || []).map((c) => `<div class="meta">↔ <a class="link" href="/negocios/${esc(c.id)}">${esc(c.name)}</a> ${tag(c.verification_status)} · ${esc(motivoDuplicado(c, en))}${c.safe ? ` <span class="tag ok">${en ? 'Safe match: name, address and phone or website' : 'Coinciden con seguridad: nombre, dirección y teléfono o web'}</span>` : ''}
        <button class="btn sm" data-nodup="${esc(x.id)}" data-otra="${esc(c.id)}">${en ? 'Not a duplicate' : 'No es duplicado'}</button></div>`).join('')}
      <div class="actions"><a class="btn sm" href="/negocios/${esc(x.id)}?ver=duplicados">${en ? 'Open and decide' : 'Abrir y decidir'}</a></div>
    </div></div>`).join('') : `<div class="tbl-wrap"><div class="empty">${en ? 'No possible duplicates right now.' : 'Ahora no hay posibles duplicados.'}</div></div>`) + (partes.hayMas ? botonVerMas('duplicados') : '');
  $$('[data-nodup]', v).forEach((b) => { b.onclick = () => esperando(b, async () => { if (await noEsDuplicado(b.dataset.nodup, b.dataset.otra)) { refreshBadges(); route(); } }); });
  enlazaVerMas($('#list', v), partes, pinta);
  I18N.translate($('#list', v));
  };
  pinta();
};

/** Abre la prueba (Storage privado) con un enlace que caduca en 5 minutos. */
async function verPrueba(ruta) {
  const { data, error } = await sb.storage.from('business-claims').createSignedUrl(ruta, 300);
  if (error || !data?.signedUrl) { toast(I18N.lang === 'en' ? 'The evidence could not be opened.' : 'No se ha podido abrir la prueba.', true); return; }
  window.open(data.signedUrl, '_blank', 'noopener');
}

PAGES.reclamaciones = async (v) => {
  const en = I18N.lang === 'en';
  const s = st.reclamaciones;
  const aUrl = filtrosEnUrl('reclamaciones', s, ['status'], { status: 'pending' });
  v.innerHTML = `
    <div class="page-head"><h1>${en ? 'Business claims' : 'Reclamaciones de negocios'}</h1></div>
    ${helpBox(en ? 'What do I do here?' : '¿Qué hago aquí?', en
      ? '<p>“Is this your business?”: someone with an account (18 or over) says they own or run a business whose page someone else created. Compare what they send with the page (phone, email, website): call the business number if in doubt. <b>Approve</b> makes them the owner (like a handover: the previous owner is told by notification and email, and you can leave them as a manager) and the other open claims for that business are rejected. <b>Reject</b> needs a reason, which they see; they can try again after 30 days. The evidence is deleted 6 months after deciding and the claim after 2 years. Everything stays in the activity log.</p>'
      : '<p>«¿Es tu negocio?»: alguien con cuenta (18 años o más) dice que es dueño o que lleva un negocio cuya ficha creó otra persona. Compara lo que manda con la ficha (teléfono, correo, web): si hay dudas, llama al número del negocio. <b>Aprobar</b> le hace propietario (como un traspaso: a quien lo era se le avisa por notificación y correo, y puedes dejarle de encargado) y las demás reclamaciones abiertas de ese negocio quedan rechazadas. <b>Rechazar</b> pide un motivo, que verá; podrá volver a intentarlo a los 30 días. La prueba se borra a los 6 meses de decidir y la reclamación a los 2 años. Todo queda en el registro de actividad.</p>')}
    <div class="toolbar"><input id="q" class="grow" type="search" placeholder="${en ? 'Search by business, city, person or email…' : 'Buscar por negocio, ciudad, persona o correo…'}" aria-label="${en ? 'Search claims' : 'Buscar en reclamaciones'}" value="${esc(s.q || '')}"><select id="status">${[['pending', en ? 'Pending' : 'Pendientes'], ['approved', en ? 'Approved' : 'Aprobadas'], ['rejected', en ? 'Rejected' : 'Rechazadas'], ['withdrawn', en ? 'Withdrawn' : 'Retiradas'], ['all', en ? 'All' : 'Todas']].map((o) => `<option value="${o[0]}" ${s.status === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div>
    <div id="list"><div class="loading" role="status">${en ? 'Loading…' : 'Cargando…'}</div></div>`;
  const ESTADO = { pending: ['warn', en ? 'pending' : 'pendiente'], approved: ['ok', en ? 'approved' : 'aprobada'], rejected: ['bad', en ? 'rejected' : 'rechazada'], withdrawn: ['dim', en ? 'withdrawn' : 'retirada'] };
  const load = enOrden(() => cargaLista());
  const cargaLista = async () => {
    const q = (s.q || '').trim();
    const r = await rpc('admin_business_claims', { p_status: s.status, p_limit: q ? BUSCA_MAX : s.limit, p_offset: q ? 0 : s.offset });
    const total = s.status === 'all' ? Object.values(r.counts || {}).reduce((a, n) => a + n, 0) : (r.counts || {})[s.status] || 0;
    const pg = q ? { html: '', bind() {} } : pager(s, total, load);
    const todas = r.items || [];
    const items = q ? todas.filter((x) => coincide(q, x.business_name, x.business_city, x.user_name, x.user_email, x.contact_email, x.contact_phone, x.owner_email)) : todas;
    $('#list').innerHTML = (q ? notaBusqueda(items.length, todas.length) : '') + (items.length ? items.map((x, i) => {
      const [cls, txt] = ESTADO[x.status] || ['dim', x.status];
      const coincide = (a, b2) => a && b2 && String(a).replace(/\D/g, '').slice(-9) === String(b2).replace(/\D/g, '').slice(-9);
      return `<div class="item"><div class="ph">${ms('how_to_reg')}</div><div>
        <h3><a class="link" href="/negocios/${esc(x.business_id)}">${esc(x.business_name || '—')}</a> <span class="tag ${cls}">${esc(txt)}</span> <span class="muted small">${esc(x.business_city || '')}</span></h3>
        <div class="meta">${en ? 'Claimed by' : 'Reclama'} <a class="link" href="/usuarios/${esc(x.user_id)}">${esc(x.user_name || x.user_email || '—')}</a>${x.user_name ? ` (${esc(x.user_email || '')})` : ''} · ${en ? 'account since' : 'cuenta desde'} ${fmtDay(x.user_since)} · ${fmtDate(x.created_at)}${x.user_claims > 1 ? ` · ${fmtNum(x.user_claims)} ${en ? 'claims in total' : 'reclamaciones en total'}` : ''}${x.other_pending ? ` · <b>${fmtNum(x.other_pending)} ${en ? 'other open claims for this business' : 'reclamaciones más abiertas de este negocio'}</b>` : ''}</div>
        <dl class="kv">
          <dt>${en ? 'Role' : 'Cargo'}</dt><dd>${esc(x.role_title)}</dd>
          <dt>${en ? 'Phone given' : 'Teléfono que da'}</dt><dd>${x.contact_phone ? `<a class="link" href="tel:${esc(x.contact_phone)}">${esc(x.contact_phone)}</a> ${coincide(x.contact_phone, x.business_phone) ? `<span class="tag ok">${en ? 'matches the page' : 'coincide con la ficha'}</span>` : ''}` : '—'}</dd>
          <dt>${en ? 'Email given' : 'Correo que da'}</dt><dd>${x.contact_email ? `<a class="link" href="mailto:${esc(x.contact_email)}">${esc(x.contact_email)}</a> ${x.business_email && x.contact_email.toLowerCase() === String(x.business_email).toLowerCase() ? `<span class="tag ok">${en ? 'matches the page' : 'coincide con la ficha'}</span>` : ''}` : '—'}</dd>
          <dt>${en ? 'On the page' : 'En la ficha'}</dt><dd>${esc([x.business_phone, x.business_email, x.business_website, x.business_address].filter(Boolean).join(' · ') || '—')}</dd>
          <dt>${en ? 'Evidence' : 'Prueba'}</dt><dd>${x.proof_text ? `<span style="white-space:pre-wrap">${esc(x.proof_text)}</span>` : ''}${x.proof_path ? ` <button class="btn sm" data-prueba="${i}">${ms('attach_file')} ${en ? 'View the file' : 'Ver el archivo'}</button>` : ''}${x.proof_deleted_at ? ` <span class="muted small">${en ? 'file deleted' : 'archivo borrado'} ${fmtDay(x.proof_deleted_at)}</span>` : ''}${!x.proof_text && !x.proof_path && !x.proof_deleted_at ? '—' : ''}</dd>
          <dt>${en ? 'Current owner' : 'Propietario ahora'}</dt><dd>${x.owner_id ? `<a class="link" href="/usuarios/${esc(x.owner_id)}">${esc(x.owner_email || x.owner_name || '—')}</a>${x.owner_last_activity ? ` · ${en ? 'last active' : 'última actividad'} ${fmtDay(x.owner_last_activity)}` : ''}` : '—'}</dd>
          ${x.status !== 'pending' ? `<dt>${en ? 'Decision' : 'Decisión'}</dt><dd>${fmtDate(x.resolved_at)}${x.resolved_by_email ? ` · ${esc(x.resolved_by_email)}` : ''}${x.reason ? ` · ${esc(x.reason)}` : ''}${x.status === 'approved' ? ` · ${x.previous_owner_kept ? (en ? 'previous owner kept as manager' : 'quien era dueño sigue de encargado') : (en ? 'previous owner removed from the team' : 'quien era dueño sale del equipo')}` : ''}</dd>` : ''}
        </dl>
        ${x.proved_at ? `<div class="meta"><span class="tag ok">${en ? 'Code checked' : 'Código comprobado'}</span> ${fmtDay(x.proved_at)}</div>` : ''}${x.status === 'pending' && x.hold_until && new Date(x.hold_until) > new Date() ? `<div class="meta"><span class="tag dim">${en ? 'Waiting for the code' : 'Esperando el código'}</span></div>` : ''}${typeof lineaDocumento === 'function' ? lineaDocumento(x.doc_check) + motivosAuto(x.auto_failed) : ''}
        ${x.status === 'pending' ? `<div class="actions">
          <button class="btn sm ok" data-aprobar="${i}">${en ? 'Approve…' : 'Aprobar…'}</button>
          <button class="btn sm bad" data-rechazar="${i}">${en ? 'Reject…' : 'Rechazar…'}</button>
        </div>` : ''}
      </div></div>`;
    }).join('') : `<div class="tbl-wrap"><div class="empty">${en ? 'No claims with that filter.' : 'Ninguna reclamación con ese filtro.'}</div></div>`) + pg.html;
    pg.bind($('#list'));
    $$('#list [data-prueba]').forEach((b) => { b.onclick = () => esperando(b, () => verPrueba(items[b.dataset.prueba].proof_path)); });
    $$('#list [data-aprobar]').forEach((b) => { b.onclick = () => esperando(b, async () => { if (await aprobarReclamacion(items[b.dataset.aprobar])) load(); }); });
    $$('#list [data-rechazar]').forEach((b) => { b.onclick = () => esperando(b, async () => { if (await rechazarReclamacion(items[b.dataset.rechazar])) load(); }); });
  };
  $('#status', v).onchange = () => { s.status = $('#status', v).value; s.offset = 0; aUrl(); load(); };
  $('#q', v).oninput = debounce(() => { s.q = $('#q', v).value.trim(); s.offset = 0; load(); });
  await load();
};

/** Aprobar una reclamación (`x`: una fila de `admin_business_claims`), con «Confirma que eres tú».
 * true si se hizo. Lo usan «Reclamaciones» y la bandeja. */
async function aprobarReclamacion(x) {
  const en = I18N.lang === 'en';
  const r2 = await modal({
    title: en ? 'Approve the claim' : 'Aprobar la reclamación',
    intro: esc(en
      ? `${x.user_email} becomes the owner of “${x.business_name}”. The current owner (${x.owner_email || '—'}) is told by notification and email, and the other open claims for this business are rejected.`
      : `${x.user_email} pasa a ser propietario de «${x.business_name}». A quien lo es ahora (${x.owner_email || '—'}) se le avisa por notificación y correo, y las demás reclamaciones abiertas de este negocio quedan rechazadas.`),
    fields: [
      { name: 'keep', label: en ? 'Leave the current owner on the team as a manager' : 'Dejar a quien es dueño ahora en el equipo como encargado', type: 'checkbox', value: false },
      { name: 'note', label: en ? 'How you checked it (for the record)' : 'Cómo lo has comprobado (para el registro)', type: 'textarea' },
    ],
    submit: en ? 'Approve' : 'Aprobar',
  });
  if (!r2 || !await confirmaIdentidad()) return false;
  await rpc('admin_resolve_business_claim', { p_id: x.id, p_approve: true, p_reason: r2.note || null, p_reason_en: null, p_keep_previous: !!r2.keep });
  toast(en ? 'Claim approved: ownership handed over' : 'Reclamación aprobada: propiedad traspasada');
  refreshBadges();
  return true;
}
/** Rechazar una reclamación con su motivo. true si se hizo. */
async function rechazarReclamacion(x) {
  const en = I18N.lang === 'en';
  const r2 = await modal({
    title: en ? 'Reject the claim' : 'Rechazar la reclamación',
    intro: esc(en ? 'They will see the reason and can try again in 30 days with more evidence.' : 'Verá el motivo y podrá volver a intentarlo dentro de 30 días con más pruebas.'),
    fields: [
      { name: 'reason', label: en ? 'Reason (Spanish)' : 'Motivo (español)', type: 'textarea', required: true },
      { name: 'reason_en', label: en ? 'Reason in English (optional)' : 'Motivo en inglés (opcional)', type: 'textarea' },
    ],
    submit: en ? 'Reject' : 'Rechazar', danger: true,
  });
  if (!r2) return false;
  await rpc('admin_resolve_business_claim', { p_id: x.id, p_approve: false, p_reason: r2.reason, p_reason_en: r2.reason_en || null, p_keep_previous: false });
  toast(en ? 'Claim rejected' : 'Reclamación rechazada');
  refreshBadges();
  return true;
}

// ── Entidades por verificar (20261219100000) ───────────────────────────────
// Ayuntamientos, juntas, asociaciones y ONG: las que se dan de alta como
// entidad (la ficha no se ve hasta aprobarla) y los negocios que lo piden
// desde su ficha. Procedimiento: RUNBOOK §4e (TB5).
st.entidades = { status: 'pending', limit: 50, offset: 0 };

PAGES.entidades = async (v) => {
  const en = I18N.lang === 'en';
  const s = st.entidades;
  const aUrl = filtrosEnUrl('entidades', s, ['status'], { status: 'pending' });
  v.innerHTML = `
    <div class="page-head"><h1>${en ? 'Organisations to verify' : 'Entidades por verificar'}</h1></div>
    ${helpBox(en ? 'What do I do here?' : '¿Qué hago aquí?', en
      ? '<p>Councils, district councils, associations and NGOs: those that <b>signed up as an organisation</b> (their page is not public and they cannot publish until you approve) and businesses that <b>ask from their page</b>. Open the document and follow RUNBOOK §4e: the <b>official website</b> and the <b>phone or email on the official e-office</b> (never one given by the applicant), the register of associations, or the NIF G of the foundation or association. The CIF must match the organisation. <b>Approve</b> marks the type (you can correct it), verifies the page and moves it to the free plan with no end date. <b>Reject</b> needs a reason they will see; if it was a sign-up, the page stays rejected with that reason and they can ask again with another document. The document is deleted 6 months after deciding. Everything stays in the activity log.</p>'
      : '<p>Ayuntamientos, juntas de distrito, asociaciones y ONG: las que <b>se dan de alta como entidad</b> (su ficha no se ve y no pueden publicar hasta que apruebes) y los negocios que <b>lo piden desde su ficha</b>. Abre el documento y sigue el RUNBOOK §4e: la <b>web oficial</b> y el <b>teléfono o correo de la sede electrónica oficial</b> (nunca uno que dé quien lo pide), el registro de asociaciones, o el NIF G de la fundación o asociación. El CIF tiene que ser el de la entidad. <b>Aprobar</b> marca el tipo (lo puedes corregir), verifica la ficha y la pasa al plan gratis sin fin. <b>Rechazar</b> pide un motivo, que verá; si era un alta, la ficha queda rechazada con ese motivo y puede volver a pedirlo con otro documento. El documento se borra a los 6 meses de decidir. Todo queda en el registro de actividad.</p>')}
    <div class="toolbar"><input id="q" class="grow" type="search" placeholder="${en ? 'Search by name, CIF, city, person or email…' : 'Buscar por nombre, CIF, ciudad, persona o correo…'}" aria-label="${en ? 'Search organisations' : 'Buscar en entidades'}" value="${esc(s.q || '')}"><select id="status">${[['pending', en ? 'Pending' : 'Pendientes'], ['approved', en ? 'Approved' : 'Aprobadas'], ['rejected', en ? 'Rejected' : 'Rechazadas'], ['withdrawn', en ? 'Withdrawn' : 'Retiradas'], ['all', en ? 'All' : 'Todas']].map((o) => `<option value="${o[0]}" ${s.status === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div>
    <div id="list"><div class="loading" role="status">${en ? 'Loading…' : 'Cargando…'}</div></div>`;
  const ESTADO = { pending: ['warn', en ? 'pending' : 'pendiente'], approved: ['ok', en ? 'approved' : 'aprobada'], rejected: ['bad', en ? 'rejected' : 'rechazada'], withdrawn: ['dim', en ? 'withdrawn' : 'retirada'] };
  const load = enOrden(() => cargaLista());
  const cargaLista = async () => {
    const q = (s.q || '').trim();
    const r = await rpc('admin_entity_applications', { p_status: s.status, p_limit: q ? BUSCA_MAX : s.limit, p_offset: q ? 0 : s.offset });
    const total = s.status === 'all' ? Object.values(r.counts || {}).reduce((a, n) => a + n, 0) : (r.counts || {})[s.status] || 0;
    const pg = q ? { html: '', bind() {} } : pager(s, total, load);
    const todas = r.items || [];
    const items = q ? todas.filter((x) => coincide(q, x.official_name, x.tax_id, x.business_name, x.business_city, x.area, x.contact_name, x.user_name, x.user_email)) : todas;
    $('#list').innerHTML = (q ? notaBusqueda(items.length, todas.length) : '') + (items.length ? items.map((x, i) => {
      const [cls, txt] = ESTADO[x.status] || ['dim', x.status];
      return `<div class="item"><div class="ph">${ms('account_balance')}</div><div>
        <h3>${esc(x.official_name)} <span class="tag ${cls}">${esc(txt)}</span> <span class="tag">${esc(nombreEntidad(x.kind))}</span> <span class="muted small">${esc(x.origin === 'signup' ? (en ? 'sign-up as an organisation' : 'alta como entidad') : (en ? 'asked from the page' : 'pedida desde la ficha'))}</span></h3>
        <div class="meta"><a class="link" href="/negocios/${esc(x.business_id)}">${esc(x.business_name || '—')}</a> ${tag(x.business_status)} · ${esc(x.business_city || '')} · ${fmtDate(x.created_at)}${x.business_applications > 1 ? ` · ${fmtNum(x.business_applications)} ${en ? 'requests from this page' : 'solicitudes de esta ficha'}` : ''}</div>
        <dl class="kv">
          <dt>CIF</dt><dd translate="no">${esc(x.tax_id)}</dd>
          <dt>${en ? 'Official website' : 'Web oficial'}</dt><dd>${x.website ? enlaceExterno(x.website) : "—"}</dd>
          <dt>${en ? 'Area' : 'Zona'}</dt><dd>${esc(x.area || '—')}</dd>
          <dt>${en ? 'Registered by' : 'Quién la da de alta'}</dt><dd>${esc(x.contact_name)} · ${esc(x.contact_role)} · <a class="link" href="/usuarios/${esc(x.user_id)}">${esc(x.user_email || '—')}</a> · ${en ? 'account since' : 'cuenta desde'} ${fmtDay(x.user_since)}</dd>
          <dt>${en ? 'Declaration' : 'Declaración'}</dt><dd>${x.declared_at ? `${en ? '“I declare that this information is true and that I can represent this organisation” ✓' : '«Declaro que los datos son ciertos y que puedo representar a esta entidad» ✓'} <span class="muted small">${fmtDate(x.declared_at)}</span>` : `<span class="muted small">${en ? 'not recorded (request from before 14-10-2026)' : 'sin guardar (solicitud de antes del 14-10-2026)'}</span>`}</dd>
          <dt>${en ? 'Document' : 'Documento'}</dt><dd>${x.proof_path ? `<button class="btn sm" data-doc="${i}">${ms('attach_file')} ${en ? 'View the document' : 'Ver el documento'}</button>` : ''}${x.proof_deleted_at ? `<span class="muted small">${en ? 'deleted' : 'borrado'} ${fmtDay(x.proof_deleted_at)}</span>` : ''}${!x.proof_path && !x.proof_deleted_at ? '—' : ''}</dd>
          ${x.status !== 'pending' ? `<dt>${en ? 'Decision' : 'Decisión'}</dt><dd>${fmtDate(x.resolved_at)}${x.resolved_by_email ? ` · ${esc(x.resolved_by_email)}` : ''}${x.reason ? ` · ${esc(x.reason)}` : ''}</dd>` : ''}
        </dl>
        ${typeof lineaDocumento === 'function' ? lineaDocumento(x.doc_check) + motivosAuto(x.auto_failed) : ''}
        ${x.status === 'pending' ? `<div class="actions">
          <button class="btn sm ok" data-aprobar="${i}">${en ? 'Approve…' : 'Aprobar…'}</button>
          <button class="btn sm bad" data-rechazar="${i}">${en ? 'Reject…' : 'Rechazar…'}</button>
        </div>` : ''}
      </div></div>`;
    }).join('') : `<div class="tbl-wrap"><div class="empty">${en ? 'No organisations with that filter.' : 'Ninguna entidad con ese filtro.'}</div></div>`) + pg.html;
    pg.bind($('#list'));
    $$('#list [data-doc]').forEach((b) => { b.onclick = () => esperando(b, () => verPrueba(items[b.dataset.doc].proof_path)); });
    $$('#list [data-aprobar]').forEach((b) => { b.onclick = () => esperando(b, async () => { if (await aprobarEntidad(items[b.dataset.aprobar])) load(); }); });
    $$('#list [data-rechazar]').forEach((b) => { b.onclick = () => esperando(b, async () => { if (await rechazarEntidad(items[b.dataset.rechazar])) load(); }); });
  };
  $('#status', v).onchange = () => { s.status = $('#status', v).value; s.offset = 0; aUrl(); load(); };
  $('#q', v).oninput = debounce(() => { s.q = $('#q', v).value.trim(); s.offset = 0; load(); });
  await load();
};

const TIPOS_ENTIDAD = ['council', 'district', 'merchants', 'neighbours', 'ngo', 'other'];
/** Aprobar una entidad (`x`: una fila de `admin_entity_applications`), con el tipo y cómo se ha
 * comprobado. true si se hizo. Lo usan «Entidades por verificar» y la bandeja. */
async function aprobarEntidad(x) {
  const en = I18N.lang === 'en';
  const r2 = await modal({
    title: en ? 'Approve the organisation' : 'Aprobar la entidad',
    intro: esc(en
      ? `“${x.official_name}” gets the organisation badge${x.origin === 'signup' ? ', its page is verified (it can publish)' : ''} and moves to the free plan with no end date. Only approve after checking the document as in RUNBOOK §4e.`
      : `«${x.official_name}» lleva el sello de entidad${x.origin === 'signup' ? ', su ficha queda verificada (ya puede publicar)' : ''} y pasa al plan gratis sin fin. Aprueba solo después de comprobar el documento como dice el RUNBOOK §4e.`),
    fields: [
      { name: 'kind', label: en ? 'Type' : 'Tipo', type: 'select', value: x.kind, options: TIPOS_ENTIDAD.map((k) => [k, nombreEntidad(k)]) },
      { name: 'note', label: en ? 'How you checked it (for the record)' : 'Cómo lo has comprobado (para el registro)', type: 'textarea', required: true },
    ],
    submit: en ? 'Approve' : 'Aprobar',
  });
  if (!r2) return false;
  await rpc('admin_resolve_entity_application', { p_id: x.id, p_approve: true, p_reason: r2.note, p_reason_en: null, p_kind: r2.kind });
  toast(en ? 'Organisation approved' : 'Entidad aprobada');
  refreshBadges();
  return true;
}
/** Rechazar una entidad con su motivo. true si se hizo. */
async function rechazarEntidad(x) {
  const en = I18N.lang === 'en';
  const r2 = await modal({
    title: en ? 'Reject the organisation' : 'Rechazar la entidad',
    intro: esc(en
      ? (x.origin === 'signup' ? 'They will see the reason; the page stays rejected and they can ask again with another document.' : 'They will see the reason; the business stays as it was and can ask again from its page.')
      : (x.origin === 'signup' ? 'Verá el motivo; la ficha queda rechazada y puede volver a pedirlo con otro documento.' : 'Verá el motivo; el negocio sigue como estaba y puede volver a pedirlo desde su ficha.')),
    fields: [
      { name: 'reason', label: en ? 'Reason (Spanish)' : 'Motivo (español)', type: 'textarea', required: true },
      { name: 'reason_en', label: en ? 'Reason in English (optional)' : 'Motivo en inglés (opcional)', type: 'textarea' },
    ],
    submit: en ? 'Reject' : 'Rechazar', danger: true,
  });
  if (!r2) return false;
  await rpc('admin_resolve_entity_application', { p_id: x.id, p_approve: false, p_reason: r2.reason, p_reason_en: r2.reason_en || null, p_kind: null });
  toast(en ? 'Organisation rejected' : 'Entidad rechazada');
  refreshBadges();
  return true;
}

PAGES.inactivas = async (v) => {
  const en = I18N.lang === 'en';
  // Por partes, con «Ver más» (antes se cortaba en 100 sin avisar). La primera
  // trae además los plazos y los recuentos.
  let d = null;
  const partes = porPartes('admin_inactive_accounts', async (n, filas) => {
    const r = await rpcParte('admin_inactive_accounts', { p_limit: n, p_offset: filas.length }, { p_limit: 100 });
    if (!filas.length) d = r;
    return r?.items || [];
  });
  await partes.primera();
  const c = d.config || {};
  const k = d.counts || {};
  v.innerHTML = `
    <div class="page-head"><h1>${en ? 'Inactive accounts' : 'Cuentas inactivas'}</h1></div>
    ${helpBox(en ? 'What do I do here?' : '¿Qué hago aquí?', en
      ? `<p>Every day (05:20 UTC) we look for accounts nobody has used for <b>${c.warn_months} months</b> (opening the app or the website, logging in or refreshing the session): they get an email saying the account will be deleted on the date of the <b>${c.delete_months} months</b> (never less than ${c.min_notice_days} days after the warning) and a reminder <b>${c.reminder_days} days</b> before. Logging in once cancels it. On the date the account is deleted the same way as “Delete my account”. <b>Business owners are never deleted automatically</b>: they appear here as “held” and you decide (hand over or delete the business from its page); once they own nothing, the next run deletes them. Administrators are left out.</p>`
      : `<p>Cada día (05:20 UTC) buscamos las cuentas que nadie usa desde hace <b>${c.warn_months} meses</b> (abrir la app o la web, entrar o refrescar la sesión): les llega un correo diciendo que la cuenta se borrará en la fecha de los <b>${c.delete_months} meses</b> (nunca menos de ${c.min_notice_days} días después del aviso) y un recordatorio <b>${c.reminder_days} días</b> antes. Con entrar una vez se anula. El día, la cuenta se elimina igual que con «Eliminar mi cuenta». <b>A quien es dueño de un negocio nunca se le borra sola</b>: sale aquí como «retenida» y decides tú (traspasar o eliminar el negocio desde su ficha); cuando ya no es dueña de nada, la siguiente pasada la elimina. Los administradores quedan fuera.</p>`)}
    <div class="card"><div class="kpis">
      <div class="kpi"><b>${fmtNum(k.warned || 0)}</b><span>${en ? 'warned' : 'avisadas'}</span></div>
      <div class="kpi"><b>${fmtNum(k.due_30d || 0)}</b><span>${en ? 'to delete in 30 days' : 'se borran en 30 días'}</span></div>
      <div class="kpi"><b>${fmtNum(k.held || 0)}</b><span>${en ? 'held (own a business)' : 'retenidas (tienen negocio)'}</span></div>
      <div class="kpi"><b>${fmtNum(k.deleted_365d || 0)}</b><span>${en ? 'deleted (12 months)' : 'eliminadas (12 meses)'}</span></div>
    </div></div>
    <div class="card"><h2>${en ? 'Accounts' : 'Cuentas'}</h2><div id="inactivasLista"></div></div>`;
  const tabla = () => table({ cols: [
      { h: en ? 'Account' : 'Cuenta', r: (x) => `<a class="link" href="/usuarios/${esc(x.user_id)}">${esc(x.email || x.user_id)}</a>${x.display_name ? `<span class="sub">${esc(x.display_name)}</span>` : ''}` },
      { h: en ? 'Last active' : 'Última actividad', r: (x) => `<span class="nowrap">${fmtDay(x.last_activity_at)}</span>` },
      { h: en ? 'Warned' : 'Aviso', r: (x) => `<span class="nowrap">${fmtDay(x.warned_at)}</span>${x.warn_emailed ? '' : `<span class="sub">${en ? 'no email sent' : 'sin correo'}</span>`}` },
      { h: en ? 'Reminder' : 'Recordatorio', r: (x) => (x.reminded_at ? `<span class="nowrap">${fmtDay(x.reminded_at)}</span>` : '—') },
      { h: en ? 'Deleted on' : 'Se borra', r: (x) => (x.held ? `<span class="tag warn">${en ? 'held' : 'retenida'}</span>` : `<span class="nowrap">${fmtDay(x.delete_after)}</span>`) },
      { h: en ? 'Businesses' : 'Negocios', r: (x) => (x.businesses || []).map((b) => `<a class="link" href="/negocios/${esc(b.id)}">${esc(b.name)}</a>`).join(', ') || '—' },
    ], rows: partes.filas, empty: en ? 'No account has been warned.' : 'Ninguna cuenta avisada.' }) + (partes.hayMas ? botonVerMas('inactivas') : '');
  const pinta = () => {
    const caja = $('#inactivasLista', v);
    caja.innerHTML = tabla();
    $$('tbody tr', caja).forEach((tr) => tr.setAttribute('data-parte-fila', ''));
    enlazaVerMas(caja, partes, pinta);
    I18N.translate(caja);
  };
  v.insertAdjacentHTML('beforeend', `
    <div class="card"><h2>${en ? 'Periods' : 'Plazos'}</h2>
      <form id="plazos" class="grid2" style="align-items:end">
        <label class="f"><span>${en ? 'Warn after (months)' : 'Avisar a los (meses)'}</span><input name="warn_months" type="number" min="6" max="60" value="${esc(c.warn_months)}" required></label>
        <label class="f"><span>${en ? 'Delete after (months)' : 'Borrar a los (meses)'}</span><input name="delete_months" type="number" min="8" max="120" value="${esc(c.delete_months)}" required></label>
        <label class="f"><span>${en ? 'Reminder (days before)' : 'Recordatorio (días antes)'}</span><input name="reminder_days" type="number" min="7" max="90" value="${esc(c.reminder_days)}" required></label>
        <label class="f"><span>${en ? 'Minimum notice (days)' : 'Aviso mínimo (días)'}</span><input name="min_notice_days" type="number" min="21" max="365" value="${esc(c.min_notice_days)}" required></label>
        <label class="f" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="enabled" ${c.enabled ? 'checked' : ''}><span>${en ? 'Turned on' : 'Encendido'}</span></label>
        <div><button class="btn primary" type="submit">${en ? 'Save' : 'Guardar'}</button></div>
      </form>
      <p class="muted small" style="margin:8px 0 0">${en ? 'If you change them, update the privacy policy too (klendar-web/build_legal.py), which states 24 and 36 months.' : 'Si los cambias, cambia también la política de privacidad (klendar-web/build_legal.py), que dice 24 y 36 meses.'}</p>
    </div>`);
  pinta();
  const f = $('#plazos', v);
  f.onsubmit = (e) => { e.preventDefault(); esperando($('button[type=submit]', f), async () => {
    await rpc('admin_set_inactive_accounts', { p_value: {
      enabled: f.elements.enabled.checked, warn_months: +f.elements.warn_months.value, delete_months: +f.elements.delete_months.value,
      reminder_days: +f.elements.reminder_days.value, min_notice_days: +f.elements.min_notice_days.value,
    } });
    toast(en ? 'Saved' : 'Guardado'); route();
  }); };
};

PAGES.mensajes = async (v) => {
  const s = st.mensajes;
  const en = I18N.lang === 'en';
  s.status = s.status || 'review';
  const aUrl = filtrosEnUrl('mensajes', s, ['status'], { status: 'review' });
  v.innerHTML = `
    <div class="page-head"><h1>Mensajes a clientes</h1></div>
    ${helpBox('¿Qué hago aquí?', en
      ? '<p>A business can send one short message a week to people who have it in their favourites (“Message my customers”). If the text mentions <b>tobacco</b> or <b>gambling</b>, or has <b>offensive language</b>, it stops here, even if it also mentions alcohol. If it only mentions <b>alcohol</b>, it does not stop: it goes straight away. <b>Send</b> delivers it as it is; <b>Reject</b> discards it and the business is told, with the reason if you give one. A rejected message does not use up their week.</p>'
      : '<p>Un negocio puede mandar un mensaje corto a la semana a quien lo tiene en favoritos («Avisar a mis clientes»). Si el texto menciona <b>tabaco</b> o <b>apuestas</b>, o tiene <b>lenguaje ofensivo</b>, se para aquí, también si además habla de alcohol. Si solo menciona <b>alcohol</b> no se para: sale al momento. <b>Enviar</b> lo manda tal cual; <b>Rechazar</b> lo descarta y se le dice al negocio, con el motivo si lo pones. Uno rechazado no le gasta la semana.</p>')}
    <div class="toolbar">
      <input id="q" class="grow" type="search" placeholder="Buscar en el texto, el negocio o el correo…" aria-label="Buscar en mensajes a clientes" value="${esc(s.q || '')}">
      <select id="status">${[['all', 'Todos'], ['review', 'En revisión'], ['sent', 'Enviados'], ['rejected', 'No enviados']].map((o) => `<option value="${o[0]}" ${(s.status || 'review') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
    </div>
    <div id="list"><div class="loading" role="status">Cargando…</div></div>`;
  const load = enOrden(() => cargaLista());
  const cargaLista = async () => {
    const estado = s.status || 'review';
    const q = (s.q || '').trim();
    const r = await rpc('admin_business_messages', { p_status: estado === 'all' ? null : estado, p_limit: q ? BUSCA_MAX : s.limit, p_offset: q ? 0 : s.offset });
    const pg = q ? { html: '', bind() {} } : pager(s, r.total || 0, load);
    const todos = r.items || [];
    const items = q ? todos.filter((x) => coincide(q, x.title, x.body, x.business_name, x.city, x.author_email, x.offer_title)) : todos;
    $('#list').innerHTML = (q ? notaBusqueda(items.length, todos.length) : '') + (items.length ? items.map((x) => {
      const [cls, txt] = ESTADO_MENSAJE[x.status] || ['dim', x.status];
      const personas = x.recipients === 1 ? (en ? '1 person' : '1 persona') : `${fmtNum(x.recipients || 0)} ${en ? 'people' : 'personas'}`;
      return `
      <div class="item"><div class="ph">${ms('campaign')}</div><div>
        <h3>${esc(x.title)} <span class="tag ${cls}">${esc(I18N.t(txt))}</span> ${flagTags(x)}</h3>
        <div class="meta"><a class="link" href="/negocios/${esc(x.business_id)}">${esc(x.business_name)}</a>${x.city ? ` · ${esc(x.city)}` : ''} · ${fmtDate(x.created_at)}${x.author_email ? ` · ${esc(x.author_email)}` : ''}</div>
        <p>${esc(x.body)}</p>
        <div class="meta">${esc(en ? (x.include_customers ? 'Favourites and customers with stamps' : 'Favourites') : (x.include_customers ? 'Favoritos y clientes con sellos' : 'Favoritos'))}${x.status === 'sent' ? ` · ${esc(personas)}${x.sent_at ? ` · ${fmtDate(x.sent_at)}` : ''}` : ''}${x.offer_title ? ` · ${esc(en ? `Linking to “${x.offer_title}”` : `Con enlace a «${x.offer_title}»`)}` : ''}</div>
        ${x.status === 'rejected' && x.rejection_reason ? `<div class="meta">${esc(en ? `Reason: ${x.rejection_reason}` : `Motivo: ${x.rejection_reason}`)}</div>` : ''}
        ${x.status === 'review' ? `<div class="actions">
          <button class="btn sm ok" data-msg="${esc(x.id)}" data-ok="1">Enviar</button>
          <button class="btn sm bad" data-msg="${esc(x.id)}" data-ok="0">Rechazar…</button>
        </div>` : ''}
      </div></div>`;
    }).join('') : '<div class="tbl-wrap"><div class="empty">Ningún mensaje con ese filtro.</div></div>') + pg.html;
    pg.bind($('#list'));
    $$('#list [data-msg]').forEach((b) => { b.onclick = () => esperando(b, async () => {
      if (await decideMensaje(b.dataset.msg, b.dataset.ok === '1') !== null) await load();
    }); });
  };
  $('#status').onchange = () => { s.status = $('#status').value; s.offset = 0; aUrl(); load(); };
  $('#q').oninput = debounce(() => { s.q = $('#q').value.trim(); s.offset = 0; load(); });
  await load();
};

/** Enviar o rechazar un mensaje a clientes en revisión, con su confirmación. true si se hizo,
 * false si ya no estaba en revisión (hay que recargar) y null si se canceló o falló. Lo usan
 * «Mensajes a clientes» y la bandeja. */
async function decideMensaje(id, aprobar) {
  const en = I18N.lang === 'en';
  let motivo = null;
  if (aprobar) {
    if (!await confirmDlg('Enviar el mensaje', esc(I18N.t('Llega ahora como notificación a quien tiene el negocio en favoritos (y a sus clientes, si lo pidió). No se puede deshacer.')), { submit: 'Enviar' })) return null;
  } else {
    const m = await modal({ title: 'Rechazar el mensaje', intro: esc(I18N.t('No se envía y se le dice al negocio. Puede escribir otro cuando quiera.')), fields: [{ name: 'reason', label: 'Motivo que verá el negocio (opcional)', type: 'textarea' }], submit: 'Rechazar', danger: true });
    if (!m) return null;
    motivo = m.reason || null;
  }
  try {
    const res = await rpc('admin_review_business_message', { p_id: id, p_approve: aprobar, p_reason: motivo });
    if (res?.ok === false) { toast(res.error === 'not_in_review' ? 'Ese mensaje ya no está en revisión.' : 'No encontrado.', true); return false; }
    toast(aprobar
      ? (res.recipients === 1 ? (en ? 'Sent to 1 person' : 'Enviado a 1 persona') : (en ? `Sent to ${fmtNum(res.recipients || 0)} people` : `Enviado a ${fmtNum(res.recipients || 0)} personas`))
      : 'Mensaje rechazado');
    refreshBadges();
    return true;
  } catch (e) { toast(e.message, true); return null; }
}

// ── Sugerencias y fallos ────────────────────────────────────────────────────
const ESTADOS_SUG = [['new', 'Sin leer'], ['reviewing', 'La estamos viendo'], ['planned', 'La haremos'], ['done', 'Hecho'], ['declined', 'De momento no']];
PAGES.sugerencias = async (v) => {
  const s = st.sugerencias;
  const DEF = { status: 'open', kind: 'all' };
  for (const k in DEF) s[k] = s[k] ?? DEF[k];
  const aUrl = filtrosEnUrl('sugerencias', s, Object.keys(DEF), DEF);
  v.innerHTML = `
    <div class="page-head"><h1>Sugerencias</h1><span class="spacer"></span><button class="btn sm ghost" id="csv">Exportar todo</button></div>
    ${helpBox('¿Qué hago aquí?', I18N.lang === 'en' ? `<p>What people write from the app (Account → “Ideas and feedback”) or the website: ideas, bugs and messages from businesses. <b>Bugs</b> also reach your phone as a notification. Mark each one with what you're going to do —<b>we're looking into it</b>, <b>we'll do it</b>, <b>done</b> or <b>not for now</b>— and, if you like, <b>reply</b>: the person gets your reply as a notification. Nobody outside sees the internal notes.</p>` : '<p>Lo que la gente escribe desde la app (Cuenta → «Sugerencias y mejoras») o la web: ideas, fallos y mensajes de negocios. Los <b>fallos</b> te llegan además como notificación al móvil. Marca cada una con lo que vas a hacer —<b>la estamos viendo</b>, <b>la haremos</b>, <b>hecho</b> o <b>de momento no</b>— y, si quieres, <b>responde</b>: la persona recibe tu respuesta como notificación. Las notas internas no las ve nadie de fuera.</p>')}
    <div id="counts"></div>
    <div class="toolbar">
      <input id="q" class="grow" type="search" aria-label="Buscar en el texto o por email" placeholder="Buscar en el texto o por email…" value="${esc(s.q || '')}">
      <select id="status">${[['open', 'Sin resolver'], ['new', 'Sin leer'], ['reviewing', 'En revisión'], ['planned', 'Las haremos'], ['done', 'Hechas'], ['declined', 'Descartadas'], ['all', 'Todas']].map((o) => `<option value="${o[0]}" ${s.status === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
      <select id="kind">${[['all', 'De todo'], ['suggestion', 'Sugerencias'], ['bug', 'Fallos'], ['business', 'De negocios'], ['other', 'Otros']].map((o) => `<option value="${o[0]}" ${(s.kind || 'all') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
    </div>
    <div id="list"><div class="loading" role="status">Cargando…</div></div>`;
  let rows = [];
  let ultimos = null; // lo último que se pidió (para «Exportar todo»)
  const kindIcon = { suggestion: ms('lightbulb'), bug: ms('bug_report'), business: ms('storefront'), other: ms('chat_bubble') };
  const load = enOrden(() => cargaLista());
  const cargaLista = async () => {
    const r = await rpc('admin_feedback', ultimos = { p_status: s.status, p_kind: s.kind || 'all', p_query: s.q || null, p_limit: s.limit, p_offset: s.offset });
    rows = r.rows;
    const c = r.counts || {};
    $('#counts').innerHTML = `<div class="kpis" style="margin-bottom:14px">
      <div class="kpi ${c.new ? 'accent' : ''}"><b>${fmtNum(c.new)}</b><span>sin leer</span></div>
      <div class="kpi ${c.bugs ? 'accent' : ''}"><b>${fmtNum(c.bugs)}</b><span>fallos abiertos</span></div>
      <div class="kpi"><b>${fmtNum(c.planned)}</b><span>las haremos</span></div>
      <div class="kpi"><b>${fmtNum(c.done)}</b><span>hechas</span></div></div>`;
    const pg = pager(s, r.total, load);
    $('#list').innerHTML = (rows.length ? rows.map((f) => `
      <div class="item"><div class="ph">${kindIcon[f.kind] || ms('chat_bubble')}</div><div>
        <h3>${tag(f.kind, 'dim')} ${f.replied_at ? '<span class="tag ok">respondida</span>' : ''} ${(f.offensive || []).length ? `<span class="tag warn" title="${esc(I18N.t('Detectado automáticamente en el texto'))}">${esc(I18N.t('lenguaje ofensivo'))}: ${esc(f.offensive.map((c) => I18N.t(CAT_OFENSIVA[c] || c)).join(', '))}</span>` : ''}</h3>
        <div class="meta">${fmtDate(f.created_at)} · ${f.user_id ? `<a class="link" href="/usuarios/${f.user_id}">${esc(f.user_email || f.user_name || 'usuario')}</a>` : (I18N.lang === 'en' ? 'no account' : 'sin cuenta')}${f.from_same_user > 1 ? ` · ${f.from_same_user} ${I18N.lang === 'en' ? 'messages from them' : 'mensajes suyos'}` : ''} · ${esc(f.app_version || '?')} · ${esc(f.platform || '?')}${f.locale ? ' · ' + esc(f.locale) : ''}</div>
        <p style="white-space:pre-wrap">${esc(f.message)}</p>
        ${(f.media || []).length ? `<div class="sug-capturas" data-capturas="${f.id}" aria-label="${esc(I18N.t('Capturas'))}"></div>` : ''}
        ${f.admin_note ? `<div class="meta"><b>Nota interna:</b> ${esc(f.admin_note)}</div>` : ''}
        <div class="actions sug-acciones">
          <label class="estado-sel"><span>Estado</span><select data-estado="${f.id}">${ESTADOS_SUG.map(([k, t]) => `<option value="${k}" ${f.status === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <button class="btn sm" data-reply="${f.id}">Responder…</button>
          ${menuAcciones([itemMenu(`data-note="${f.id}"`, 'Nota interna…'), '-', itemMenu(`data-del="${f.id}"`, 'Borrar…', { peligro: true })], { icono: true, sm: true })}
        </div>
      </div></div>`).join('') : '<div class="tbl-wrap"><div class="empty">Nada por aquí.</div></div>') + pg.html;
    pg.bind($('#list'));
    // Las capturas (Storage privado `feedback-media`): enlaces firmados de 10
    // minutos, que solo puede pedir administración (revisión 10-11).
    $$('#list [data-capturas]').forEach(async (caja) => {
      const f = rows.find((x) => x.id === caja.dataset.capturas);
      const { data, error } = await sb.storage.from('feedback-media').createSignedUrls(f?.media || [], 600);
      if (error || !data) { caja.textContent = I18N.t('No se han podido cargar las capturas.'); return; }
      caja.innerHTML = data.filter((d) => d.signedUrl).map((d, i) => `<a href="${esc(d.signedUrl)}" target="_blank" rel="noopener">
          <img src="${esc(d.signedUrl)}" alt="${esc(I18N.t('Captura'))} ${i + 1}" loading="lazy"></a>`).join('');
    });
    // El estado se cambia en el desplegable: se guarda al elegir y, si falla,
    // vuelve al de antes.
    $$('#list [data-estado]').forEach((sel) => { let antes = sel.value; sel.onchange = () => esperando(sel, async () => {
      try { await rpc('admin_set_feedback', { p_id: sel.dataset.estado, p_status: sel.value }); antes = sel.value; toast('Actualizada'); refreshBadges(); await load(); } catch (e) { sel.value = antes; toast(e.message, true); }
    }); });
    $$('#list [data-reply]').forEach((b) => { b.onclick = () => esperando(b, async () => {
      const r2 = await modal({ title: 'Responder', intro: 'Le llega como notificación en la app (y push si lo tiene activado). Sé concreto y breve.', fields: [
        { name: 'reply', label: 'Tu respuesta', type: 'textarea', required: true },
        { name: 'reply_en', label: 'En inglés (opcional)', type: 'textarea', help: 'Lo recibe quien tiene la app en inglés. Si lo dejas vacío, le llega el español.' },
        { name: 'status', label: 'Y marcarla como', type: 'select', value: 'reviewing', options: [['reviewing', 'La estamos viendo'], ['planned', 'La haremos'], ['done', 'Hecho'], ['declined', 'De momento no'], ['new', 'Dejar sin leer']] },
      ], submit: 'Responder' });
      if (!r2) return;
      try { await rpc('admin_set_feedback', { p_id: b.dataset.reply, p_status: r2.status, p_reply: r2.reply, p_reply_en: r2.reply_en || null }); toast('Respuesta enviada'); refreshBadges(); await load(); } catch (e) { toast(e.message, true); }
    }); });
    $$('#list [data-note]').forEach((b) => { b.onclick = () => esperando(b, async () => {
      const f = rows.find((x) => x.id === b.dataset.note);
      const r2 = await modal({ title: 'Nota interna', intro: 'Solo la veis los administradores.', fields: [{ name: 'note', label: 'Nota', type: 'textarea', value: f?.admin_note || '' }] });
      if (!r2) return;
      try { await rpc('admin_set_feedback', { p_id: b.dataset.note, p_note: r2.note }); toast('Guardada'); await load(); } catch (e) { toast(e.message, true); }
    }); });
    $$('#list [data-del]').forEach((b) => { b.onclick = () => esperando(b, async () => {
      if (!await confirmDlg('Borrar mensaje', 'Se borra para siempre, con sus capturas si las tiene. Úsalo solo con spam o duplicados.', { danger: true, submit: 'Borrar' })) return;
      try { await rpc('admin_delete_feedback', { p_id: b.dataset.del }); toast('Borrado'); refreshBadges(); await load(); } catch (e) { toast(e.message, true); }
    }); });
  };
  $('#q').oninput = debounce(() => { s.q = $('#q').value.trim(); s.offset = 0; load(); });
  ['status', 'kind'].forEach((k) => { $('#' + k).onchange = () => { s[k] = $('#' + k).value; s.offset = 0; aUrl(); load(); }; });
  $('#csv').onclick = () => exportaTodo($('#csv'), 'sugerencias', 'admin_feedback', ultimos, [['created_at', 'fecha'], ['kind', 'tipo'], ['status', 'estado'], ['message', 'mensaje'], ['user_email', 'usuario'], ['app_version', 'versión'], ['platform', 'plataforma'], ['locale', 'idioma'], ['admin_note', 'nota interna'], ['replied_at', 'respondida']]);
  await load();
};

// ── Planes y pagos ──────────────────────────────────────────────────────────
PAGES.planes = async (v) => {
  const p = params(); let tab = ['subs', 'payments', 'plans', 'stripe'].includes(p.tab) ? p.tab : 'subs';
  if (p.status) st.subs.status = p.status;
  if (p.from) st.pagos.from = p.from;
  if (p.to) st.pagos.to = p.to;
  // La pestaña y sus filtros, en la dirección.
  const aUrl = () => ponUrl('planes', {
    tab: tab === 'subs' ? null : tab,
    status: tab === 'subs' && (st.subs.status || 'current') !== 'current' ? st.subs.status : null,
    from: tab === 'payments' ? st.pagos.from : null, to: tab === 'payments' ? st.pagos.to : null,
  });
  aUrl();
  v.innerHTML = `
    <div class="page-head"><h1>Planes y pagos</h1><span class="spacer"></span><button class="btn sm ghost" id="csv">Exportar todo</button></div>
    ${helpBox('¿Qué hago aquí?', I18N.lang === 'en' ? `<p><b>Subscriptions</b>: which plan each business has and when it expires. Until card payments are available, payments are made by bank transfer and recorded by hand on the business page (“Record payment”). <b>Payments</b>: history of payments with monthly totals (for the accounts). <b>Plans</b>: there is a single plan with everything included, no limits and no commission per redemption: <b>Klendar</b> (<code>standard</code>, €19.90 + VAT a month or €199 + VAT a year per venue, after the 30-day free trial; prices here are before VAT) and <b>Launch, free</b> (<code>free</code>, while its province is starting up: Where to grow → “Free launch by province”). <b>Founder</b> (<code>founder</code>, €9.90) was withdrawn: it stays hidden and is not offered to anyone new. Each venue pays its own subscription at the full price, with no sliding scale (since 18-11-2026); for chains, a discount code created by hand in Stripe. Changing a plan affects the businesses that have it.</p>` : '<p><b>Suscripciones</b>: qué plan tiene cada negocio y cuándo vence. Mientras no haya pago con tarjeta, los cobros se hacen por transferencia y se anotan a mano en la ficha del negocio («Registrar pago»). <b>Pagos</b>: histórico de cobros con totales por mes (para la contabilidad). <b>Planes</b>: hay un solo plan, con todo incluido, sin límites y sin comisión por canje: <b>Klendar</b> (<code>standard</code>, 19,90 € + IVA al mes o 199 € + IVA al año por local, después de la prueba gratis de 30 días; aquí los precios van sin IVA) y <b>Gratis de lanzamiento</b> (<code>free</code>, mientras su provincia está arrancando: Dónde crecer → «Gratis de lanzamiento por provincia»). <b>Fundador</b> (<code>founder</code>, 9,90 €) se retiró: queda oculto y no se ofrece a nadie nuevo. Cada local paga su suscripción a precio entero, sin escalera (desde el 18-11-2026); a las cadenas, un código de descuento creado a mano en Stripe. Cambiar un plan afecta a los negocios que lo tengan.</p>')}
    <div class="tabs">${[['subs', 'Suscripciones'], ['payments', 'Pagos'], ['plans', 'Planes'], ['stripe', 'Cobro con tarjeta']].map((t) => `<button type="button" data-t="${t[0]}" class="${tab === t[0] ? 'on' : ''}" aria-pressed="${tab === t[0]}">${t[1]}</button>`).join('')}</div>
    <div id="tabview"></div>`;
  let csvFn = null; let ultimos = null;
  let rows = [], csvCols = [], csvName = 'suscripciones';
  const load = enOrden(() => cargaLista());
  const cargaLista = async () => {
    const tv = $('#tabview'); tv.innerHTML = '<div class="loading" role="status">Cargando…</div>';
    if (tab === 'subs') {
      const s = st.subs;
      tv.innerHTML = `<div class="toolbar"><select id="sstatus" aria-label="${esc(I18N.t('Estado'))}">${[['current', 'Vigentes'], ['trial', 'En prueba'], ['active', 'Activas'], ['past_due', 'Impagadas'], ['paused', 'En pausa'], ['cancelled', 'Canceladas'], ['all', 'Todas']].map((o) => `<option value="${o[0]}" ${(s.status || 'current') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div><div id="list"></div>`;
      const r = await rpc('admin_subscriptions', ultimos = { p_status: s.status || 'current', p_limit: s.limit, p_offset: s.offset });
      rows = r.rows; csvName = 'suscripciones'; csvFn = 'admin_subscriptions';
      csvCols = [['business', 'negocio'], ['owner_email', 'email'], ['plan', 'plan'], ['status', 'estado'], ['period_start', 'inicio'], ['period_end', 'fin'], ['days_left', 'días restantes'], ['payment_method', 'pago'], [(x) => (x.paid_cents / 100).toFixed(2), 'cobrado (€)']];
      const pg = pager(s, r.total, load);
      $('#list').innerHTML = table({ cols: [
        { h: 'Negocio', r: (x) => `<a class="link" href="/negocios/${x.business_id}">${esc(x.business)}</a><span class="sub">${esc(x.city || '')} · ${esc(x.owner_email || '')}</span>` },
        { h: 'Plan', r: (x) => `${tag(x.plan, 'dim')} ${fmtMoney(x.price_cents)}/${I18N.lang === 'en' ? 'month' : 'mes'}` }, { h: 'Estado', r: (x) => tag(x.status) },
        { h: 'Periodo', r: (x) => `${fmtDay(x.period_start)} → ${x.period_end ? fmtDay(x.period_end) : '∞'}` },
        { h: 'Vence', r: (x) => x.days_left == null ? '—' : I18N.lang === 'en' ? (x.days_left < 0 ? `<span class="tag bad">${-x.days_left} d ago</span>` : x.days_left <= 7 ? `<span class="tag warn">in ${x.days_left} d</span>` : `in ${x.days_left} d`) : x.days_left < 0 ? `<span class="tag bad">hace ${-x.days_left} d</span>` : x.days_left <= 7 ? `<span class="tag warn">en ${x.days_left} d</span>` : `en ${x.days_left} d` },
        { h: 'Cobrado', num: true, r: (x) => fmtMoney(x.paid_cents) }, { h: 'Pago', r: (x) => esc(x.payment_method || '') },
      ], rows, empty: 'Sin suscripciones.' }) + pg.html;
      pg.bind($('#list'));
      $('#sstatus').onchange = () => { s.status = $('#sstatus').value; s.offset = 0; aUrl(); load(); };
    }
    if (tab === 'payments') {
      const s = st.pagos;
      tv.innerHTML = `<div class="toolbar"><label class="f f-linea">Desde <input type="date" id="from" value="${esc(s.from || '')}"></label><label class="f f-linea">Hasta <input type="date" id="to" value="${esc(s.to || '')}"></label></div><div id="sum"></div><div id="list"></div>`;
      const r = await rpc('admin_payments', ultimos = { p_from: s.from || null, p_to: s.to || null, p_limit: s.limit, p_offset: s.offset });
      rows = r.rows; csvName = 'pagos'; csvFn = 'admin_payments';
      csvCols = [['paid_at', 'fecha'], ['business', 'negocio'], ['plan', 'plan'], [(x) => (x.amount_cents / 100).toFixed(2), 'importe (€)'], ['currency', 'moneda'], ['method', 'método'], ['period_start', 'periodo inicio'], ['period_end', 'periodo fin'], ['notes', 'notas'], ['recorded_by', 'registrado por']];
      const months = r.by_month || [];
      $('#sum').innerHTML = `<div class="card"><div class="kpis"><div class="kpi accent"><b>${fmtMoney(r.sum_cents)}</b><span>${I18N.lang === 'en' ? `total for the period (${fmtNum(r.total)} ${r.total === 1 ? 'payment' : 'payments'})` : `total en el periodo (${fmtNum(r.total)} ${r.total === 1 ? 'pago' : 'pagos'})`}</span></div></div>${months.length ? `<p class="muted small" style="margin:10px 0 0">Por mes (12 meses)</p>${bars(months.map((m) => ({ ...m, cents: m.cents })), 'cents', (m) => `${m.month} · ${fmtMoney(m.cents)} (${m.n})`)}<div class="chart-legend">${months.map((m) => `<span>${m.month.slice(5)}: ${fmtMoney(m.cents)}</span>`).join('')}</div>` : ''}</div>`;
      const pg = pager(s, r.total, load);
      $('#list').innerHTML = table({ cols: [
        { h: 'Fecha', r: (x) => `<span class="nowrap">${fmtDate(x.paid_at)}</span>` }, { h: 'Negocio', r: (x) => `<a class="link" href="/negocios/${x.business_id}">${esc(x.business)}</a> ${tag(x.plan, 'dim')}` },
        { h: 'Importe', num: true, r: (x) => fmtMoney(x.amount_cents, x.currency) }, { h: 'Método', r: (x) => esc(x.method) }, { h: 'Periodo', r: (x) => `${fmtDay(x.period_start)} → ${fmtDay(x.period_end)}` },
        { h: 'Notas', r: (x) => `${esc(x.notes || '')}<span class="sub">${esc(x.recorded_by || '')}</span>` },
      ], rows, empty: 'Sin pagos registrados.' }) + pg.html;
      pg.bind($('#list'));
      ['from', 'to'].forEach((k) => { $('#' + k).onchange = () => { s[k] = $('#' + k).value; s.offset = 0; aUrl(); load(); }; });
    }
    if (tab === 'plans') {
      const plans = await rpc('admin_plans');
      rows = plans; csvName = 'planes';
      csvCols = [['slug', 'slug'], [(x) => x.names?.es, 'nombre'], [(x) => (x.price_cents / 100).toFixed(2), 'precio (€)'], ['max_active_offers', 'máx. publicaciones activas'], ['boosts_included', 'boosts'], [(x) => x.has_analytics ? 'sí' : 'no', 'estadísticas'], [(x) => x.is_offered === false ? 'no' : 'sí', 'se ofrece'], ['current_subs', 'suscripciones']];
      tv.innerHTML = `<div class="toolbar"><span class="spacer"></span><button class="btn primary sm" id="newplan">Nuevo plan…</button></div>` + table({ cols: [
        { h: 'Plan', r: (x) => `<span class="title">${esc(x.names?.es || x.slug)}<span class="sub">${esc(x.slug)} · ${esc(x.names?.en || '')}</span></span>` },
        { h: 'Precio', num: true, r: (x) => `${fmtMoney(x.price_cents, x.currency)}/${I18N.lang === 'en' ? 'month' : 'mes'}` }, { h: 'Publicaciones activas', num: true, r: (x) => x.max_active_offers ?? 'sin límite' },
        { h: 'Boosts', num: true, r: (x) => x.boosts_included }, { h: 'Estadísticas', r: (x) => x.has_analytics ? 'sí' : 'no' }, { h: 'Se ofrece', r: (x) => x.is_offered === false ? 'no' : 'sí' }, { h: 'Suscripciones', num: true, r: (x) => x.current_subs },
        { h: '', r: (x) => `<button class="btn sm" data-edit="${x.id}">Editar…</button>` },
      ], rows: plans });
      const edit = async (pl) => {
        const r = await modal({ title: pl ? 'Editar plan' : 'Nuevo plan', fields: [
          { grupo: 'Nombre', cols: 2, campos: [
            { name: 'slug', label: 'Identificador (slug)', value: pl?.slug, required: true, help: 'Sin espacios: free, standard…', ancho: true },
            { name: 'name_es', label: 'Nombre (ES)', value: pl?.names?.es, required: true }, { name: 'name_en', label: 'Nombre (EN)', value: pl?.names?.en },
          ] },
          { grupo: 'Precio y lo que incluye', cols: 2, campos: [
            { name: 'price', label: 'Precio al mes (€)', type: 'number', step: '0.01', value: pl ? (pl.price_cents / 100).toFixed(2) : '0' },
            { name: 'max', label: 'Máx. publicaciones activas', type: 'number', value: pl?.max_active_offers ?? '', help: 'Vacío = sin límite.' },
            { name: 'boosts', label: 'Boosts incluidos', type: 'number', value: pl?.boosts_included ?? 0 },
            { name: 'analytics', label: 'Incluye estadísticas', type: 'checkbox', value: pl?.has_analytics },
          ] },
          { grupo: 'Cómo se ofrece', plegado: !!pl && pl.is_offered !== false, campos: [
            { name: 'offered', label: 'Se ofrece al cambiar de plan', type: 'checkbox', value: pl ? pl.is_offered !== false : true, help: 'Apagado, quien ya lo tiene lo conserva, pero no se asigna a nadie más.' },
            { name: 'position', label: 'Orden', type: 'number', value: pl?.position ?? 99 },
          ] },
        ] });
        if (!r) return;
        try {
          await rpc('admin_upsert_plan', { p: { id: pl?.id, slug: r.slug, names: { es: r.name_es, en: r.name_en || r.name_es }, price_cents: Math.round(parseFloat(r.price.replace(',', '.') || '0') * 100), currency: 'EUR', max_active_offers: r.max === '' ? null : +r.max, boosts_included: +r.boosts || 0, has_analytics: r.analytics, position: +r.position || 99, is_offered: r.offered } });
          toast('Plan guardado'); load();
        } catch (e) { toast(e.message, true); }
      };
      $('#newplan').onclick = () => edit(null);
      $$('[data-edit]').forEach((b) => { b.onclick = () => esperando(b, () => edit(plans.find((x) => x.id === b.dataset.edit))); });
    }
    if (tab === 'stripe') {
      // Cobro con Stripe (migración 20261216100000): ajustes, precios sin IVA
      // (un importe por local: cada local, su suscripción, desde 20261285700000)
      // y los avisos que llegan de Stripe.
      const bd = await rpc('admin_billing');
      const cfg = bd.config || {};
      const tax = cfg.tax || {};
      const EN = I18N.lang === 'en';
      rows = bd.events; csvName = 'stripe-avisos';
      csvCols = [['received_at', 'recibido'], ['type', 'tipo'], ['result', 'resultado'], ['id', 'id']];
      // Un importe por local; un precio viejo con tramos se enseña con ellos.
      const escalera = (t) => ((t || []).length === 1 ? fmtMoney(t[0].unit_cents)
        : (t || []).map((x) => `${x.up_to ? (EN ? `up to ${x.up_to}` : `hasta ${x.up_to}`) : (EN ? 'more' : 'más')}: ${fmtMoney(x.unit_cents)}`).join(' · '));
      const listos = bd.prices.filter((x) => x.stripe_price_id).length;
      // Por qué se bloquea (o se ha bloqueado) un negocio (`billing_block_status.kind`).
      const MOTIVO = {
        trial: 'fin de la prueba', free: 'fin del gratis de lanzamiento', period: 'fin de lo pagado',
        cancel: 'suscripción cancelada', unpaid: 'impago', dispute: 'recibo devuelto', ended: 'sin plan',
        paused: 'pausa por cierre', processing: 'domiciliación en proceso',
        start: 'ya había acabado: arranque del bloqueo',
      };
      const motivo = (k) => (k ? `<span class="sub">${esc(I18N.t(MOTIVO[k] || k))}</span>` : '');
      const metodos = Array.isArray(cfg.payment_methods) ? cfg.payment_methods : ['card'];
      const pausaOn = cfg.pause_enabled === true;
      // Desde qué día se bloquea (`block_from`, hora de Madrid); vacío = apagado.
      const bloqueoDesde = typeof cfg.block_from === 'string' ? cfg.block_from : '';
      const desdeMin = diaMadridISO(Number(cfg.warn_days ?? 7) + 1);
      const holds = bd.holds || [];
      // Con la pausa apagada, sus filas solo salen si hay alguna abierta.
      const bloqueados = holds.filter((x) => x.hold !== 'paused');
      const enPausa = holds.filter((x) => x.hold === 'paused');
      tv.innerHTML = `
        ${helpBox('¿Cómo se enciende?', EN
          ? '<p>1) Create the Stripe account and run <code>tool/stripe_setup.py</code> with the test key: it creates the products, the prices from this table, VAT, the customer portal and the webhook, and saves the ids here. 2) Put <code>STRIPE_SECRET_KEY</code> and <code>STRIPE_WEBHOOK_SECRET</code> in the Edge Functions. 3) Try it with test cards. 4) Switch on “Card payment”. Step by step: RUNBOOK §2j. Paying by transfer (“Record payment”) still works.</p>'
          : '<p>1) Crea la cuenta de Stripe y lanza <code>tool/stripe_setup.py</code> con la clave de pruebas: crea los productos, los precios de esta tabla, el IVA, el portal de cliente y el webhook, y guarda aquí sus ids. 2) Pon <code>STRIPE_SECRET_KEY</code> y <code>STRIPE_WEBHOOK_SECRET</code> en las Edge Functions. 3) Pruébalo con tarjetas de prueba. 4) Enciende «Pago con tarjeta». Paso a paso: RUNBOOK §2j. El pago por transferencia («Registrar pago») sigue valiendo.</p>')}
        ${helpBox('¿Cómo funciona el bloqueo?', EN
          ? `<p>From the block date (“Block businesses that don’t pay from”), when a business runs out of what it paid for, its trial or its dated free launch period without paying (or the grace days of a failed payment pass), it is <b>blocked</b>: its publications are hidden, its page says “Not available right now” and nobody on the team can publish or change anything. It can only pay, download its data, close its account and validate the codes and passes people already have. Nothing is deleted; once it pays, everything comes back on its own. Notices: ${esc(cfg.warn_days ?? 7)} days and 1 day before (push and email) and in its dashboard. “Unblock until…” gives it extra days (for example, if it paid by transfer and it isn’t recorded yet). “Check now” runs the daily pass straight away.</p>${pausaOn ? '<p><b>Pause while closed</b>: the owner asks for it in “Your plan” with a return date or with no date (at most the days below). While it lasts, the business is on hold just like a blocked one; the paid days are frozen and used when it comes back. Only the business can end it (“Reopen”).</p>' : ''}`
          : `<p>Desde el día del bloqueo («Bloquear los negocios que no pagan desde el día»), cuando a un negocio se le acaba lo pagado, la prueba o el gratis de lanzamiento con fecha sin pagar (o pasan los días de gracia de un impago), queda <b>bloqueado</b>: sus publicaciones no se ven, su ficha dice «No disponible ahora mismo» y nadie del equipo puede publicar ni cambiar nada. Solo puede pagar, descargar sus datos, darse de baja y validar los códigos y bonos que ya tiene la gente. No se borra nada; al pagar, todo vuelve solo. Avisos: ${esc(cfg.warn_days ?? 7)} días y 1 día antes (push y correo) y en su panel. «Desbloquear hasta…» le da unos días más (por ejemplo, si pagó por transferencia y aún no está registrado). «Comprobar ahora» hace la pasada diaria al momento.</p>${pausaOn ? '<p><b>Pausa por cierre</b>: la pide el propietario en «Tu plan» con fecha de vuelta o sin fecha (como mucho los días de abajo). Mientras dura, el negocio está parado igual que uno bloqueado; los días pagados se congelan y se gastan al volver. Solo la quita el negocio («Volver a abrir»).</p>' : ''}`)}
        <div class="toolbar"><span class="spacer"></span><button class="btn sm" type="button" id="cobro-run">Comprobar ahora</button></div>
        <div class="card"><h2>${pausaOn || enPausa.length ? 'Bloqueados y en pausa' : 'Bloqueados'}</h2>
          ${bloqueoDesde ? (bloqueoDesde > diaMadridISO() ? `<p class="muted small" style="margin:0 0 8px">${esc(EN
            ? `The block starts on ${fmtDay(`${bloqueoDesde}T12:00:00Z`)}: nobody is blocked before then; the notices go out ${cfg.warn_days ?? 7} days and 1 day before.`
            : `El bloqueo empieza el ${fmtDay(`${bloqueoDesde}T12:00:00Z`)}: antes no se bloquea a nadie; los avisos salen ${cfg.warn_days ?? 7} días y 1 día antes.`)}</p>` : '')
            : cfg.block_enabled ? '' : `<p class="muted small" style="margin:0 0 8px">${esc(I18N.t('El bloqueo está apagado: nadie se bloquea por no pagar.'))}</p>`}
          ${table({ cols: [
            { h: 'Negocio', r: (x) => `<a class="link" href="/negocios/${x.id}">${esc(x.name)}</a><span class="sub">${esc(x.city || '')}</span>` },
            { h: 'Estado', r: (x) => `${x.hold === 'paused' ? tag(EN ? 'paused' : 'en pausa', 'dim') : tag(EN ? 'blocked' : 'bloqueado', 'bad')}${motivo(x.kind || (x.hold === 'paused' ? 'paused' : x.hold === 'unpaid' ? 'unpaid' : 'ended'))}` },
            { h: 'Desde', r: (x) => `<span class="nowrap">${fmtDay(x.since)}</span>` },
            { h: 'Hasta', r: (x) => (x.hold === 'paused' && x.until ? `<span class="nowrap">${fmtDay(x.until)}</span>` : '—') },
            { h: '', r: (x) => (x.hold === 'paused' ? '' : `<button class="btn sm" type="button" data-desbloquear="${x.id}">Desbloquear hasta…</button>`) },
          ], rows: [...bloqueados, ...enPausa], empty: pausaOn ? 'Ningún negocio bloqueado ni en pausa.' : 'Ningún negocio bloqueado.' })}</div>
        <div class="card"><h2>Se bloquean pronto</h2>
          <p class="muted small" style="margin:0 0 8px">${esc(I18N.t('Los que se bloquean en los próximos 14 días si no pagan.'))}</p>
          ${table({ cols: [
            { h: 'Negocio', r: (x) => `<a class="link" href="/negocios/${x.id}">${esc(x.name)}</a><span class="sub">${esc(x.city || '')}</span>` },
            { h: 'Motivo', r: (x) => esc(I18N.t(MOTIVO[x.kind] || x.kind || '')) },
            { h: 'Se bloquea el', r: (x) => `<span class="nowrap">${fmtDay(`${x.on_date}T12:00:00Z`)}</span>` },
            { h: '', r: (x) => `<button class="btn sm" type="button" data-desbloquear="${x.id}" data-desde="${esc(x.on_date || '')}">Aplazar hasta…</button>` },
          ], rows: bd.upcoming || [], empty: 'Ninguno en los próximos 14 días.' })}
          ${(bd.unblocked || []).length ? `<h3 class="small" style="margin:14px 0 6px">${esc(I18N.t('Desbloqueados a mano'))}</h3>${table({ cols: [
            { h: 'Negocio', r: (x) => `<a class="link" href="/negocios/${x.id}">${esc(x.name)}</a>` },
            { h: 'Hasta', r: (x) => `<span class="nowrap">${fmtDay(`${x.until}T12:00:00Z`)}</span>` },
          ], rows: bd.unblocked })}` : ''}</div>
        <div class="card"><h2>Pagos pendientes</h2>
          ${table({ cols: [
            { h: 'Negocio', r: (x) => `<a class="link" href="/negocios/${x.id}">${esc(x.name)}</a>` },
            { h: 'Pago pendiente desde', r: (x) => fmtDate(x.since) }, { h: 'Pago', r: (x) => esc(x.method || '') },
          ], rows: bd.past_due || [], empty: 'Ningún pago pendiente.' })}</div>
        <div class="card"><h2>Ajustes</h2>
          <p class="muted small" style="margin:0 0 10px">${esc(EN ? `${listos} of ${bd.prices.length} prices have their Stripe id.` : `${listos} de ${bd.prices.length} precios tienen su id de Stripe.`)}</p>
          <form id="sbf" style="display:grid;gap:10px">
            <label class="f" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="enabled" ${cfg.enabled ? 'checked' : ''}><span>Pago con tarjeta o domiciliación (los propietarios ven «Pagar el plan» en el panel)</span></label>
            <label class="f"><span>Bloquear los negocios que no pagan desde el día</span><input name="block_from" type="date" value="${esc(bloqueoDesde)}" min="${esc(bloqueoDesde && bloqueoDesde < desdeMin ? bloqueoDesde : desdeMin)}"><small class="muted">${esc(EN
              ? 'Madrid time. Before that day nobody is blocked; those whose trial or paid period has already ended get the notices before it. Empty = switched off. At least the notice days + 1 from today.'
              : 'Hora de Madrid. Antes de ese día no se bloquea a nadie; a quien ya se le acabó la prueba o lo pagado le llegan los avisos antes. Vacío = apagado. Como pronto, los días de aviso + 1 desde hoy.')}${cfg.block_enabled ? esc(EN ? ' Now switched on with no date (block_enabled, for tests).' : ' Ahora encendido sin fecha (block_enabled, para pruebas).') : ''}</small></label>
            <label class="f" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="pause" ${pausaOn ? 'checked' : ''}><span>Pausa por cierre (los propietarios pueden pausar desde «Tu plan»)</span></label>
            <fieldset class="f" style="border:0;margin:0;padding:0;display:grid;gap:6px"><legend style="padding:0;margin-bottom:4px;font-weight:600">Formas de pago</legend>
              <label class="f" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="pm_card" checked disabled><span>Tarjeta (siempre)</span></label>
              <label class="f" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="pm_sepa" ${metodos.includes('sepa_debit') ? 'checked' : ''}><span>Domiciliación bancaria (SEPA)</span></label></fieldset>
            <label class="f"><span>Días de gracia tras un cobro fallido</span><input name="grace" type="number" min="1" max="60" value="${esc(cfg.grace_days ?? 7)}"><small class="muted">Después, el negocio queda bloqueado hasta que pague (no se borra nada).</small></label>
            <label class="f"><span>Avisar antes del bloqueo (días)</span><input name="warn" type="number" min="1" max="30" value="${esc(cfg.warn_days ?? 7)}"><small class="muted">Y otra vez el día antes.</small></label>
            <div class="pausa-campos" style="display:grid;gap:10px" ${pausaOn ? '' : 'hidden'}>
              <label class="f"><span>Días como mucho por pausa (sin fecha = estos)</span><input name="pmax" type="number" min="7" max="366" value="${esc(cfg.pause_max_days ?? 183)}"></label>
              <label class="f"><span>Pausa mínima (días)</span><input name="pmin" type="number" min="1" max="30" value="${esc(cfg.pause_min_days ?? 1)}"></label>
            </div>
            <label class="f"><span>IVA</span><select name="tax"><option value="rate" ${tax.mode !== 'automatic' && tax.mode !== 'none' ? 'selected' : ''}>Tipo fijo (21 %, sin incluir en el precio)</option><option value="automatic" ${tax.mode === 'automatic' ? 'selected' : ''}>Stripe Tax (automático, +0,5 % por cobro)</option><option value="none" ${tax.mode === 'none' ? 'selected' : ''}>Sin impuesto</option></select></label>
            <label class="f"><span>Id del impuesto (txr_…)</span><input name="rate" value="${esc(tax.rate_id || '')}" autocomplete="off"></label>
            <label class="f"><span>Id del impuesto no sujeto: Canarias, Ceuta y Melilla (txr_…)</span><input name="ratec" value="${esc(tax.rate_id_exempt || tax.rate_id_canarias || '')}" autocomplete="off"><small class="muted">Un tipo del 0 % que pone en la factura «Operación no sujeta al IVA». Vacío = sin impuesto.</small></label>
            <label class="f"><span>Configuración del portal (bpc_…)</span><input name="portal" value="${esc(cfg.portal_configuration || '')}" autocomplete="off"></label>
            <p class="muted small" style="margin:0">Códigos promocionales: el pago los admite siempre. Los creas en Stripe cuando alguien lo pide (una cadena, por ejemplo): RUNBOOK de la app, §4zzd.</p>
            <div><button class="btn sm">Guardar</button></div>
          </form></div>
        <div class="card"><h2>Precios (sin IVA)</h2>${table({ cols: [
          { h: 'Plan', r: (x) => `${esc(x.plan_names?.es || x.plan)} ${x.is_offered ? '' : tag(EN ? 'not offered' : 'no se ofrece', 'dim')}` },
          { h: 'Periodo', r: (x) => esc(x.interval === 'year' ? (EN ? 'year' : 'año') : (EN ? 'month' : 'mes')) },
          { h: 'Precio por local', r: (x) => esc(escalera(x.tiers)) },
          { h: 'Stripe', r: (x) => (x.stripe_price_id ? `<code class="small">${esc(x.stripe_price_id)}</code>` : tag(EN ? 'no id' : 'sin id', 'warn')) },
          { h: '', r: (x) => `<button class="btn sm" data-price="${x.id}">Editar…</button>` },
        ], rows: bd.prices })}</div>
        <div class="card"><h2>Avisos de Stripe</h2><p class="muted small" style="margin:0 0 8px">${esc(EN ? `Subscriptions in Stripe: ${bd.subscriptions.total}` : `Suscripciones en Stripe: ${bd.subscriptions.total}`)} ${Object.entries(bd.subscriptions.by_status || {}).map(([k, n]) => `${tag(k)} ${n}`).join(' ')}</p>
          ${table({ cols: [
            { h: 'Recibido', r: (x) => `<span class="nowrap">${fmtDate(x.received_at)}</span>` },
            { h: 'Tipo', r: (x) => `<code class="small">${esc(x.type)}</code>${x.livemode === false ? ` ${tag(EN ? 'test' : 'prueba', 'dim')}` : ''}` },
            { h: 'Resultado', r: (x) => esc(x.result || '') },
          ], rows: bd.events, empty: 'Todavía no ha llegado ningún aviso de Stripe.' })}</div>`;
      const sbf = $('#sbf');
      // La pausa apagada esconde sus ajustes.
      sbf.elements.pause.onchange = () => { $('.pausa-campos', sbf).hidden = !sbf.elements.pause.checked; };
      sbf.onsubmit = (e) => {
        e.preventDefault();
        const f = e.currentTarget;
        const c = f.elements;
        esperando($('button', f), async () => {
          if (c.enabled.checked && !cfg.enabled && !await confirmDlg('Encender el pago con tarjeta', EN ? 'Owners will be able to pay for the plan with Stripe. Have you tried it with test cards?' : 'Los propietarios podrán pagar el plan con Stripe. ¿Lo has probado con las tarjetas de prueba?', { submit: 'Encender' })) return;
          if (c.block_from.value && c.block_from.value !== bloqueoDesde && !await confirmDlg('Fecha del bloqueo', EN
            ? 'From that day, businesses that have run out of their trial, free launch period or what they paid for without paying will be blocked (after the notices). It can’t be earlier than the date the new business terms apply.'
            : 'Desde ese día, los negocios a los que se les haya acabado la prueba, el gratis de lanzamiento o lo pagado sin pagar quedarán bloqueados (después de los avisos). No puede ser antes del día en que se aplican las condiciones nuevas.', { submit: 'Guardar' })) return;
          try {
            await rpc('admin_set_billing_config', { p: {
              enabled: c.enabled.checked, block_from: c.block_from.value, pause_enabled: c.pause.checked,
              grace_days: Number(c.grace.value), warn_days: Number(c.warn.value),
              pause_max_days: Number(c.pmax.value), pause_min_days: Number(c.pmin.value),
              payment_methods: c.pm_sepa.checked ? ['card', 'sepa_debit'] : ['card'],
              allow_promotion_codes: true, portal_configuration: c.portal.value.trim(),
              tax: { mode: c.tax.value, rate_id: c.rate.value.trim(), rate_id_exempt: c.ratec.value.trim() },
            } });
            toast('Guardado'); load();
          } catch (err) { toast(err.message, true); }
        });
      };
      $$('[data-price]').forEach((b) => { b.onclick = () => esperando(b, async () => {
        const pr = bd.prices.find((x) => x.id === b.dataset.price);
        const r = await modal({ title: `${pr.plan_names?.es || pr.plan} · ${pr.interval === 'year' ? 'año' : 'mes'}`, intro: esc(EN
          ? 'Price without VAT, per venue (each venue pays its own subscription; no sliding scale). Stripe prices can’t be edited: to change the amount, clear the id, save and run tool/stripe_setup.py again.'
          : 'Precio sin IVA, por local (cada local paga su suscripción; sin escalera). Los precios de Stripe no se editan: para cambiar el importe, vacía el id, guarda y vuelve a lanzar tool/stripe_setup.py.'), fields: [
          { name: 'euros', label: 'Precio por local (€, sin IVA)', value: String((pr.tiers?.[0]?.unit_cents ?? 0) / 100).replace('.', ','), required: true },
          { name: 'pid', label: 'Id del precio en Stripe (price_…)', value: pr.stripe_price_id || '' },
          { name: 'active', label: 'Activo', type: 'checkbox', value: pr.active },
        ] });
        if (!r) return;
        const tiers = [{ up_to: null, unit_cents: Math.round(parseFloat(String(r.euros).replace(',', '.')) * 100) }];
        try { await rpc('admin_upsert_billing_price', { p: { id: pr.id, tiers, stripe_price_id: r.pid.trim(), active: r.active } }); toast('Guardado'); load(); } catch (err) { toast(err.message, true); }
      }); });
      // «Desbloquear hasta…» (bloqueado) y «Aplazar hasta…» (se bloquea pronto):
      // `admin_unblock_business` con un día (por defecto, hoy + 7) y una nota.
      $$('[data-desbloquear]').forEach((b) => { b.onclick = () => esperando(b, async () => {
        const hoy = KZ.hoy(TZ);
        const base = b.dataset.desde && b.dataset.desde > hoy ? b.dataset.desde : hoy;
        const sugerido = new Date(Date.parse(`${base}T00:00:00Z`) + 7 * 864e5).toISOString().slice(0, 10);
        const r = await modal({ title: b.dataset.desde ? 'Aplazar el bloqueo' : 'Desbloquear', intro: esc(EN
          ? 'Until that day (included) it works as normal even if it hasn’t paid. If it still hasn’t paid by then, it’s blocked again. Use it when it has paid another way or a returned direct debit is already sorted.'
          : 'Hasta ese día (incluido) funciona con normalidad aunque no haya pagado. Si para entonces sigue sin pagar, se vuelve a bloquear. Úsalo cuando haya pagado de otra forma o un recibo devuelto ya esté resuelto.'), fields: [
          { name: 'until', label: 'Hasta el día', type: 'date', value: sugerido, required: true },
          { name: 'note', label: 'Nota (para el registro)', type: 'textarea' },
        ], submit: b.dataset.desde ? 'Aplazar' : 'Desbloquear' });
        if (!r) return;
        try {
          await rpc('admin_unblock_business', { p_business: b.dataset.desbloquear, p_until: r.until, p_note: r.note || null });
          toast('Hecho'); load();
        } catch (err) { toast(err.message, true); }
      }); });
      const run = $('#cobro-run');
      run.onclick = () => esperando(run, async () => {
        try {
          const r = await rpc('admin_billing_run');
          const n = Number(r?.changed) || 0;
          toast(EN ? (n === 1 ? 'Done: 1 business changed' : `Done: ${n} businesses changed`) : (n === 1 ? 'Hecho: 1 negocio ha cambiado' : `Hecho: ${n} negocios han cambiado`));
          load();
        } catch (err) { toast(err.message, true); }
      });
    }
  };
  $$('.tabs button').forEach((b) => { b.onclick = () => { tab = b.dataset.t; aUrl(); $$('.tabs button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); load(); }; });
  $('#csv').onclick = () => (['suscripciones', 'pagos'].includes(csvName) && csvFn ? exportaTodo($('#csv'), csvName, csvFn, ultimos, csvCols) : downloadCsv(csvName, rows, csvCols));
  await load();
};

/** Los campos de una notificación a mano: español obligatorio, inglés si se
 * quiere (lo recibe quien tiene la app en inglés). */
const CAMPOS_AVISO = [
  { name: 'title', label: 'Título', required: true },
  { name: 'body', label: 'Texto', type: 'textarea', required: true },
  { grupo: 'En inglés (opcional)', plegado: true, nota: 'Lo recibe quien tiene la app en inglés. Si lo dejas vacío, le llega el español.', campos: [
    { name: 'title_en', label: 'Título en inglés' },
    { name: 'body_en', label: 'Texto en inglés', type: 'textarea' },
  ] },
];
/** Lo escrito → parámetros de `admin_send_notification` (vacío = sin inglés). */
const textosAviso = (r) => ({
  p_title: String(r.title || '').trim(), p_body: String(r.body || '').trim(),
  p_title_en: String(r.title_en || '').trim() || null, p_body_en: String(r.body_en || '').trim() || null,
});
/** `admin_send_notification` con su tipo (P12 · A-105: «service» a todos,
 *  «news» solo con consentimiento). Una base sin la migración 20261299801930
 *  no conoce `p_kind`: un aviso de servicio sale como antes y una novedad no
 *  sale (no se puede filtrar por consentimiento). */
async function enviaAviso(args, kind = 'service') {
  try { return await rpc('admin_send_notification', { ...args, p_kind: kind }); } catch (e) {
    if (e?.obsoleta || !faltaFirma(e)) throw e;
    if (kind !== 'service') throw new Error(I18N.lang === 'en' ? 'This database does not have the app’s migration 20261299801930 yet: only service notices can be sent.' : 'Falta la migración 20261299801930 de la app en esta base: de momento solo se pueden enviar avisos de servicio.');
    return rpc('admin_send_notification', args);
  }
}
/** «Enviada a N» o, si son más de 50, «sale por tandas». */
const avisoEnviado = (n) => (I18N.lang === 'en'
  ? (n > 50 ? `Sending to ${n} people over the next few minutes` : `Notification sent to ${n} ${n === 1 ? 'person' : 'people'}`)
  : (n > 50 ? `Se está enviando a ${n} personas en los próximos minutos` : `Notificación enviada a ${n} ${n === 1 ? 'persona' : 'personas'}`));

// ── Notificaciones y push ───────────────────────────────────────────────────────────
PAGES.avisos = async (v) => {
  const p = params(); let tab = ['send', 'history', 'push'].includes(p.tab) ? p.tab : 'send';
  st.push = st.push || { status: 'all' };
  if (p.status) st.push.status = p.status;
  const aUrl = () => ponUrl('avisos', { tab: tab === 'send' ? null : tab, status: tab === 'push' && st.push.status !== 'all' ? st.push.status : null });
  aUrl();
  v.innerHTML = `
    <div class="page-head"><h1>Notificaciones y push</h1></div>
    ${helpBox('¿Qué hago aquí?', I18N.lang === 'en' ? `<p><b>Send notification</b>: sends a notification (in the app and by push) to every user, users only, businesses only, or the businesses in one city. Use it sparingly (important news, incidents); everything is logged. <b>Push queue</b>: what the system is sending; if something fails (expired token, Firebase error) you'll see why and can retry.</p>` : '<p><b>Enviar notificación</b>: manda una notificación (en la app y por push) a todos los usuarios, solo a usuarios, solo a los negocios, o a los negocios de una ciudad. Úsalo con moderación (novedades importantes, incidencias); todo queda en el registro. <b>Cola de push</b>: lo que el sistema está enviando; si algo falla (token caducado, error de Firebase) verás el motivo y podrás reintentar.</p>')}
    <div class="tabs">${[['send', 'Enviar notificación'], ['history', 'Enviados'], ['push', 'Cola de push']].map((t) => `<button type="button" data-t="${t[0]}" class="${tab === t[0] ? 'on' : ''}" aria-pressed="${tab === t[0]}">${t[1]}</button>`).join('')}</div>
    <div id="tabview"></div>`;
  const load = enOrden(() => cargaLista());
  const cargaLista = async () => {
    const tv = $('#tabview'); tv.innerHTML = '<div class="loading" role="status">Cargando…</div>';
    if (tab === 'send') {
      tv.innerHTML = `<div class="card"><form id="sendf" style="display:grid;gap:12px">
        <fieldset class="grupo"><legend>Destinatarios</legend><div class="grupo-campos c2">
          <label class="f"><span>Tipo</span><select name="kind"><option value="service">Aviso de servicio (a todos)</option><option value="news">Novedad (solo a quien acepta recibirlas por notificación)</option></select></label>
          <label class="f"><span>A quién</span><select name="audience"><option value="all">Todos los usuarios</option><option value="users">Solo usuarios (no negocios)</option><option value="business_owners">Propietarios y encargados de negocios</option><option value="city">Negocios de una ciudad…</option></select></label>
          <label class="f" id="cityf" hidden><span>Ciudad</span><input name="city" placeholder="Madrid"></label>
        </div></fieldset>
        <fieldset class="grupo"><legend>Mensaje</legend><div class="grupo-campos">
          <label class="f"><span>Título</span><input name="title" required maxlength="80"></label>
          <label class="f"><span>Texto</span><textarea name="body" required maxlength="300"></textarea></label>
        </div></fieldset>
        <p class="muted small" style="margin:0">${I18N.lang === 'en' ? '<b>Service notice</b>: something about how Klendar works (an incident, a change to the terms…); it reaches everyone. <b>News</b>: anything promotional; it only reaches people who accepted receiving news as a notification in the app (by law, LSSI art. 21; saying yes to news by email doesn’t count), and only once the privacy text P-14 is published and news_push is on. Suspended accounts get neither. Up to 50 people it goes out at once; more than that, in batches over the next minutes (you can stop it in “Sent”).' : '<b>Aviso de servicio</b>: algo sobre cómo funciona Klendar (una incidencia, un cambio en las condiciones…); llega a todos. <b>Novedad</b>: cualquier cosa promocional; solo llega a quien aceptó recibir novedades con una notificación en la app (lo pide la ley, LSSI art. 21; el «sí» a las novedades por correo no cuenta), y solo cuando esté publicado el texto de privacidad P-14 y encendido news_push. A las cuentas suspendidas no les llega ninguna. Hasta 50 personas sale al momento; si son más, por tandas en los minutos siguientes (se puede parar en «Enviados»).'}</p>
        <details class="grupo"><summary>En inglés (opcional)</summary>
          <p class="muted small grupo-nota">Lo recibe quien tiene la app en inglés, francés, alemán o italiano; quien la tiene en español, catalán, gallego o euskera recibe el español. Si lo dejas vacío, a todos les llega el español.</p>
          <div class="grupo-campos">
            <label class="f"><span>Título en inglés</span><input name="title_en" maxlength="80" lang="en"></label>
            <label class="f"><span>Texto en inglés</span><textarea name="body_en" maxlength="300" lang="en"></textarea></label>
          </div></details>
        <details class="grupo"><summary>Al pulsarla (opcional)</summary>
          <div class="grupo-campos"><label class="f"><span>Ruta al pulsar <small>(opcional, p. ej. /explore)</small></span><input name="route" placeholder="/explore" maxlength="200"></label></div></details>
        <div><button class="btn primary" type="submit">Enviar notificación…</button></div></form></div>`;
      const f = $('#sendf');
      abrePlegadosAlFallar(f);
      // Los campos, por `elements`: `f.title` o `f.name` chocan con propiedades
      // del propio formulario y se leen distinto según el navegador.
      const c = f.elements;
      c.audience.onchange = () => { $('#cityf').hidden = c.audience.value !== 'city'; };
      f.onsubmit = async (e) => {
        e.preventDefault();
        const aud = c.audience.value;
        if (aud === 'city' && !c.city.value.trim()) { toast('Escribe la ciudad.', true); c.city.focus(); return; }
        // La misma regla que la base (P12 · A-105): una ruta de la app, sin espacios ni «//».
        const ruta = c.route.value.trim();
        if (ruta && (!/^\/[A-Za-z0-9/_?=&.%:+,-]*$/.test(ruta) || ruta.includes('//'))) { toast(RPC_ERRORS.invalid_route, true); c.route.focus(); return; }
        const boton = f.querySelector('[type=submit]');
        if (boton.disabled) return;
        if (!await confirmDlg('Enviar notificación', I18N.lang === 'en' ? `“${esc(c.title.value)}” will be sent to: <b>${esc($('option:checked', c.audience).textContent)}${aud === 'city' ? ' ' + esc(c.city.value) : ''}</b>. This can't be undone.` : `Se enviará «${esc(c.title.value)}» a: <b>${esc($('option:checked', c.audience).textContent)}${aud === 'city' ? ' ' + esc(c.city.value) : ''}</b>. No se puede deshacer.`, { submit: 'Enviar' })) return;
        // Bloqueado mientras va: un segundo clic lo mandaría dos veces a todos.
        await esperando(boton, async () => {
          try {
          const n = await enviaAviso({ p_audience: aud, ...textosAviso({ title: c.title.value, body: c.body.value, title_en: c.title_en.value, body_en: c.body_en.value }), p_route: c.route.value.trim() || null, p_city: aud === 'city' ? c.city.value.trim() : null }, c.kind.value);
          toast(avisoEnviado(n)); f.reset(); $('#cityf').hidden = true;
        } catch (err) { toast(err.message, true); }
        });
      };
    }
    if (tab === 'history') {
      // Por partes, con «Ver más» (antes, las 100 últimas sin avisar).
      const partes = porPartes('admin_audit', async (n, filas) => (await rpc('admin_audit', { p_action: 'notification.send', p_query: null, p_limit: n, p_offset: filas.length }))?.rows || []);
      const pinta = () => {
        tv.innerHTML = table({ cols: [{ h: 'Fecha', r: (x) => `<span class="nowrap">${fmtDate(x.created_at)}</span>` }, { h: 'Notificación', r: (x) => `<span class="title">${esc(x.details?.title)}<span class="sub">${esc(x.details?.body)}</span></span>` }, { h: 'Destinatarios', r: (x) => `${esc(I18N.t(AUDIENCIAS[x.details?.audience] || x.details?.audience || ''))}${x.details?.city ? ' ' + esc(x.details.city) : ''} · ${x.details?.recipients ?? '?'}` }, { h: 'Por', r: (x) => esc(x.admin_email || '') }], rows: partes.filas, empty: 'Todavía no se ha enviado ninguna notificación.' }) + (partes.hayMas ? botonVerMas('enviados') : '');
        $$('tbody tr', tv).forEach((tr) => tr.setAttribute('data-parte-fila', ''));
        enlazaVerMas(tv, partes, pinta);
        I18N.translate(tv);
      };
      await partes.primera();
      pinta();
      // P12 · A-105: los envíos por tandas, con «Parar» mientras queden.
      let envios = null;
      try { envios = await rpc('admin_broadcasts_list', { p_limit: 20 }); } catch (e) { if (e?.obsoleta) throw e; envios = null; }
      if (Array.isArray(envios) && envios.length) {
        const en = I18N.lang === 'en';
        const caja = document.createElement('div');
        caja.className = 'card';
        caja.innerHTML = `<h2>${en ? 'Sent in batches' : 'Envíos por tandas'}</h2>${table({ cols: [
          { h: 'Fecha', r: (x) => `<span class="nowrap">${fmtDate(x.created_at)}</span>` },
          { h: 'Notificación', r: (x) => `<span class="title">${esc(x.title)}<span class="sub">${esc(x.kind === 'news' ? (en ? 'News' : 'Novedad') : (en ? 'Service notice' : 'Aviso de servicio'))}</span></span>` },
          { h: 'Enviadas', r: (x) => `${fmtNum(x.sent || 0)} / ${fmtNum(x.total || 0)}${x.skipped ? ` <span class="muted small">(${fmtNum(x.skipped)} ${en ? 'skipped' : 'omitidas'})</span>` : ''}` },
          { h: 'Estado', r: (x) => x.cancelled_at ? `<span class="tag dim">${en ? 'stopped' : 'parada'}</span>` : x.done_at ? `<span class="tag ok">${en ? 'done' : 'terminada'}</span>` : `<span class="tag warn">${en ? 'sending' : 'enviándose'}</span>` },
          { h: '', r: (x) => (!x.cancelled_at && !x.done_at ? `<button class="btn sm bad ghost" data-parar="${esc(x.id)}">${en ? 'Stop' : 'Parar'}</button>` : '') },
        ], rows: envios })}`;
        tv.prepend(caja);
        $$('[data-parar]', caja).forEach((b) => { b.onclick = () => esperando(b, async () => {
          if (!await confirmDlg(en ? 'Stop sending' : 'Parar el envío', en ? 'Whoever has already received it keeps it; nobody else will get it.' : 'A quien ya le ha llegado, se le queda; a nadie más le llegará.', { danger: true, submit: en ? 'Stop' : 'Parar' })) return;
          try { await rpc('admin_broadcast_cancel', { p_id: b.dataset.parar }); toast(en ? 'Stopped' : 'Parado'); load(); } catch (e) { toast(e.message, true); }
        }); });
        I18N.translate(caja);
      }
    }
    if (tab === 'push') {
      tv.innerHTML = `<div class="toolbar"><select id="pstatus" aria-label="${esc(I18N.t('Estado'))}">${[['all', 'Todos'], ['pending', 'Pendientes'], ['sent', 'Enviados'], ['failed', 'Fallidos'], ['skipped', 'Omitidos']].map((o) => `<option value="${o[0]}" ${st.push.status === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div><div id="list"></div>`;
      // Por partes (cursor: la fecha y el id de la última), con «Ver más»;
      // sin la migración nueva, las 200 de antes.
      const partes = porPartes('admin_push_queue', (n, filas) => rpcParte('admin_push_queue',
        { p_status: st.push.status, p_limit: n, ...cursorDe(filas[filas.length - 1]) },
        { p_status: st.push.status, p_limit: 200 }));
      const pintaQ = () => {
        const caja = $('#list');
        caja.innerHTML = table({ cols: [{ h: 'Creado', r: (x) => `<span class="nowrap">${fmtDate(x.created_at)}</span>` }, { h: 'Usuario', r: (x) => esc(x.user_email || '—') }, { h: 'Notificación', r: (x) => `<span class="title">${esc(x.title)}<span class="sub">${esc(x.body || '')}${x.kind ? ` · ${esc(tipoAviso(x.kind))}` : ''}</span></span>` }, { h: 'Estado', r: (x) => `${tag(x.status)} ${x.attempts ? `<span class="muted small">${x.attempts} ${I18N.lang === 'en' ? (x.attempts === 1 ? 'attempt' : 'attempts') : (x.attempts === 1 ? 'intento' : 'intentos')}</span>` : ''}${x.error ? `<span class="sub">${esc(x.error)}</span>` : ''}` }, { h: 'Enviado', r: (x) => fmtDate(x.sent_at) }, { h: '', r: (x) => ['failed', 'skipped'].includes(x.status) ? `<button class="btn sm" data-retry="${x.id}">Reintentar</button>` : '' }], rows: partes.filas, empty: 'Cola vacía.' }) + (partes.hayMas ? botonVerMas('push') : '');
        $$('tbody tr', caja).forEach((tr) => tr.setAttribute('data-parte-fila', ''));
        // Reintentar: la fila pasa a «pendiente» aquí mismo (sin volver al principio de la lista).
        $$('[data-retry]', caja).forEach((b) => { b.onclick = () => esperando(b, async () => {
          try {
            await rpc('admin_push_retry', { p_id: +b.dataset.retry }); toast('Reencolado');
            const x = partes.filas.find((f) => String(f.id) === b.dataset.retry);
            if (x) { x.status = 'pending'; x.error = null; }
            pintaQ();
          } catch (e) { toast(e.message, true); }
        }); });
        enlazaVerMas(caja, partes, pintaQ);
        I18N.translate(caja);
      };
      const loadQ = enOrden(async () => { await partes.primera(); pintaQ(); });
      $('#pstatus').onchange = () => { st.push.status = $('#pstatus').value; aUrl(); loadQ(); };
      await loadQ();
    }
  };
  $$('.tabs button').forEach((b) => { b.onclick = () => { tab = b.dataset.t; aUrl(); $$('.tabs button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); load(); }; });
  await load();
};

// ── Categorías ──────────────────────────────────────────────────────────────
// Los tipos de negocio (migración 20261275100000 de la app; GLOSARIO
// «Categorías» y «Qué ve cada tipo de negocio»): nombre en los 8 idiomas,
// grupo, icono, orden, «suele ser bajo techo» y qué herramientas lleva. Las
// herramientas de serie salen de su grupo; «Como su grupo» las devuelve ahí.
// Las de partida están en `tool/categorias.json` de la app.
const CAT_IDIOMAS = [['es', 'Español'], ['en', 'Inglés'], ['ca', 'Catalán'], ['gl', 'Gallego'], ['eu', 'Euskera'], ['fr', 'Francés'], ['de', 'Alemán'], ['it', 'Italiano']];
const CAT_HERRAMIENTAS = [
  ['kitchen', 'Sirve comida', 'Horario de cocina y «Se puede comer ahora»'],
  ['daily_menu', 'Menú del día', 'Publicarlo cada día y salir en el filtro «Menú del día»'],
  ['before_closing', 'Antes de cerrar', 'Lo que sobra del día, con su sello'],
  ['broadcasts', 'Partidos en la tele', '«Dónde ver el partido»'],
  ['capacity', 'Aforo en directo', 'Contar en la puerta con +1 y −1'],
  ['crowd', '¿Hay sitio ahora?', 'Decir si hay sitio o está lleno'],
  ['queue', 'Cola virtual', 'Turnos desde el móvil'],
  ['orders', 'Te aviso cuando esté listo', 'Avisar al cliente de que su pedido está listo'],
  ['groups', 'Grupos y empresas', 'Peticiones de grupos, cenas de empresa y celebraciones'],
  ['menu', 'Carta o lista de precios', 'Platos, productos o servicios con su precio'],
  ['table_qr', 'Wifi y QR de mesa', 'El wifi para clientes con un QR en la mesa o el mostrador'],
  ['diets', 'Alérgenos y dietas', 'Vegano, sin gluten, halal… en «Cómo es tu local»'],
  ['kids', 'Apto para niños de serie', 'Sus planes salen en «Con niños» sin marcarlo'],
];
const CAT_CARTA = [['dish', 'Platos'], ['product', 'Productos'], ['service', 'Servicios']];

PAGES.categorias = async (v) => {
  const cats = await rpc('admin_categories');
  const byId = Object.fromEntries(cats.map((c) => [c.id, c]));
  // Sin la migración (prod hasta que se suba), no hay herramientas por tipo.
  const conHerr = cats.some((c) => c.features_effective);
  // Sin la migración P07 las categorías no traen `sensitive`: ni se enseña.
  const conSensible = cats.some((c) => 'sensitive' in c);
  const herrDe = (c) => {
    const ef = c.features_effective || {};
    const n = CAT_HERRAMIENTAS.filter(([k]) => ef[k]).length;
    const carta = CAT_CARTA.find(([k]) => k === ef.menu_kind)?.[1];
    if (!conHerr) return '—';
    const cuantas = n === 1 ? I18N.t('1 herramienta') : I18N.t('{n} herramientas').replace('{n}', fmtNum(n));
    return carta ? `${cuantas} · ${I18N.t('Carta')}: ${I18N.t(carta)}` : cuantas;
  };
  v.innerHTML = `
    <div class="page-head"><h1>Categorías</h1><span class="spacer"></span><button class="btn primary sm" id="new">Nueva categoría…</button></div>
    ${helpBox('¿Qué hago aquí?', I18N.lang === 'en' ? `<p>The types of business used to classify businesses and publications (the app's filters). The <b>slug</b> is the internal identifier (don't change it if it's already in use); the icon is a Material Icons name, as in the app (local_bar, restaurant…). Each type says which tools a business of that type sees in “My business” (daily menu, before closing, queue…): by default those of its group; change them in “Edit…”. A tool already in use is still shown. Only an empty category can be deleted.</p>` : '<p>Los tipos de negocio con los que se clasifican negocios y publicaciones (filtros de la app). El <b>slug</b> es el identificador interno (no lo cambies si ya está en uso); el icono es el nombre de un icono de Material Icons, como en la app (local_bar, restaurant…). Cada tipo dice qué herramientas ve un negocio de ese tipo en «Mi negocio» (menú del día, antes de cerrar, cola…): de serie, las de su grupo; se cambian en «Editar…». Una herramienta que ya se usa se sigue viendo. Solo se puede borrar una categoría vacía.</p>')}
    ${table({ cols: [
      { h: 'Categoría', r: (c) => `<span class="ph" style="font-size:20px">${c.icon ? ms(esc(c.icon)) : '·'}</span><span class="title">${esc(c.names?.[I18N.lang] || c.names?.es || c.slug)}<span class="sub">${esc(KlendarCategorias.nombreGrupo(KlendarCategorias.grupoDe(c), I18N.lang))} · ${esc(c.slug)} · EN: ${esc(c.names?.en || '—')}${c.parent_id ? ` · ${I18N.lang === 'en' ? 'under' : 'dentro de'} ${esc(byId[c.parent_id]?.names?.es || '')}` : ''}</span></span>` },
      { h: 'Herramientas', r: (c) => `<span class="muted small">${esc(herrDe(c))}</span>` },
      { h: 'Orden', num: true, r: (c) => c.position }, { h: 'Negocios', num: true, r: (c) => c.businesses },
      ...(cats.some((c) => c.businesses_extra != null) ? [{ h: 'Negocios (otras)', num: true, r: (c) => c.businesses_extra }] : []), { h: 'Publicaciones', num: true, r: (c) => c.offers },
      { h: '', r: (c) => `<span class="actions"><button class="btn sm" data-edit="${c.id}">Editar…</button>${(c.businesses || c.businesses_extra || c.offers) ? '' : `<button class="btn sm bad ghost" data-del="${c.id}">Borrar</button>`}</span>` },
    ], rows: cats, empty: 'Sin categorías.' })}`;
  const edit = async (c) => {
    const nueva = !c || c._nueva;
    const ef = c?.features_effective || c?.features || {};
    const r = await modal({ title: nueva ? 'Nueva categoría' : 'Editar categoría', fields: [
      { grupo: 'La categoría', cols: 2, campos: [
        { name: 'slug', label: 'Slug', value: c?.slug, required: true },
        { name: 'icon', label: 'Icono (nombre de Material Symbols, como en la app: local_bar, restaurant…)', value: c?.icon },
        // El grupo del selector de categorías (app y web): sin él, una nueva
        // caía en «Servicios».
        { name: 'category_group', label: 'Grupo (en el selector de categorías)', type: 'select', value: nueva ? '' : KlendarCategorias.grupoDe(c),
          options: [...(nueva ? [['', '— elige uno']] : []), ...KlendarCategorias.GRUPOS.map((g) => [g.id, I18N.lang === 'en' ? g.en : g.es])] },
        { name: 'parent_id', label: 'Categoría superior', type: 'select', value: c?.parent_id || '', options: [['', '— (principal)'], ...cats.filter((x) => x.id !== c?.id).map((x) => [x.id, x.names?.[I18N.lang] || x.names?.es || x.slug])] },
        { name: 'position', label: 'Orden', type: 'number', value: c?.position ?? 99 },
        { name: 'usually_indoor', label: 'Suele ser bajo techo', type: 'checkbox', value: !!c?.usually_indoor, help: 'Sus planes cuentan como «bajo techo» si el negocio no dice nada (filtro y el tiempo).' },
        // P07 · A-100: la marca vive en la categoría (antes, por el slug y el grupo).
        ...(conSensible ? [{ name: 'sensitive', label: 'Sitio sensible', type: 'checkbox', value: nueva ? false : !!c?.sensitive,
          help: 'Sin lista de habituales ni quién viene (centros sanitarios y parecidos). Al cambiarlo se dice cuántos negocios cambian.' }] : []),
      ] },
      { grupo: 'Nombre en cada idioma', cols: 2, nota: 'El español es obligatorio. Si falta uno, se ve el inglés (francés, alemán, italiano) o el español (catalán, gallego, euskera).',
        campos: CAT_IDIOMAS.map(([l, nombre]) => ({ name: `n_${l}`, label: `${I18N.t(nombre)} (${l.toUpperCase()})`, value: c?.names?.[l], required: l === 'es' })) },
      ...(conHerr || nueva ? [{ grupo: 'Qué ve un negocio de este tipo', cols: 2, plegado: !nueva,
        nota: 'Las herramientas de «Mi negocio» y lo de su ficha. Con «Como su grupo», las de serie de su grupo (y lo que se añada en el futuro).',
        campos: [
          { name: 'como_grupo', label: 'Como su grupo', type: 'checkbox', value: !nueva && c?.features && !Object.keys(c.features).length, help: 'Ignora lo de abajo y usa lo de serie de su grupo.' },
          ...CAT_HERRAMIENTAS.map(([k, nombre, ayuda]) => ({ name: `h_${k}`, label: nombre, type: 'checkbox', value: !!ef[k], help: ayuda })),
          { name: 'menu_kind', label: 'Qué lleva la carta', type: 'select', value: ef.menu_kind || 'service', options: CAT_CARTA.map(([k, n]) => [k, I18N.t(n)]) },
        ] }] : []),
    ] });
    if (!r) return;
    const names = Object.fromEntries(CAT_IDIOMAS.map(([l]) => [l, r[`n_${l}`]]).filter(([, x]) => x));
    if (!r.category_group) { toast(I18N.t('Elige el grupo de la categoría.'), true); return edit({ ...(c || {}), ...r, names, _nueva: nueva }); }
    const features = r.como_grupo ? {}
      : Object.fromEntries([...CAT_HERRAMIENTAS.map(([k]) => [k, !!r[`h_${k}`]]), ['menu_kind', r.menu_kind || 'service']]);
    const p = { id: c?._nueva ? undefined : c?.id, slug: r.slug, icon: r.icon || null, names, parent_id: r.parent_id || null,
      position: +r.position || 99, category_group: r.category_group, usually_indoor: !!r.usually_indoor };
    // Sin la migración la base no conoce `features`: no se manda.
    if (conHerr) p.features = features;
    // P07 · A-100: cambiar «sitio sensible» dice antes cuántos negocios cambian.
    if (conSensible && (nueva || !!r.sensitive !== !!c?.sensitive)) {
      p.sensitive = !!r.sensitive;
      if (!nueva) {
        const imp = await rpc('admin_category_sensitive_impact', { p_category: c.id, p_sensitive: p.sensitive }).catch(() => null);
        const n = imp ? (p.sensitive ? imp.to_sensitive : imp.to_not_sensitive) || 0 : null;
        if (n !== null && n > 0 && !await confirmDlg(p.sensitive ? 'Pasar a sitio sensible' : 'Dejar de ser sitio sensible',
          I18N.lang === 'en'
            ? (p.sensitive
              ? `${n} business(es) become a sensitive place: they lose the regulars list and are notified.`
              : `${n} business(es) stop being a sensitive place: they get the regulars list back. Check none of them handles health data.`)
            : (p.sensitive
              ? `${n} negocio(s) pasan a ser sitio sensible: dejan de tener lista de habituales y se les avisa.`
              : `${n} negocio(s) dejan de ser sitio sensible: vuelven a tener lista de habituales. Revisa que ninguno trate datos de salud.`),
          { submit: 'Confirmar', danger: !p.sensitive })) return;
        p.confirm_sensitive = true;
      }
    }
    try { await rpc('admin_upsert_category', { p }); toast('Categoría guardada'); route(); } catch (e) { toast(e.message, true); }
  };
  $('#new').onclick = () => edit(null);
  $$('[data-edit]').forEach((b) => { b.onclick = () => esperando(b, () => edit(byId[b.dataset.edit])); });
  $$('[data-del]').forEach((b) => { b.onclick = () => esperando(b, async () => { if (!await confirmDlg('Borrar categoría', 'Solo se puede si no la usa ningún negocio ni publicación.', { danger: true, submit: 'Borrar' })) return; try { await rpc('admin_delete_category', { p_id: b.dataset.del }); toast('Borrada'); route(); } catch (e) { toast(e.message, true); } }); });
};

// ── Ciudades ────────────────────────────────────────────────────────────────
// Los números globales no dicen dónde hay que arrimar el hombro. Esto sí:
// ciudad por ciudad, y dentro de una ciudad, negocio por negocio.
PAGES.ciudades = async (v, param) => {
  const days = 30;
  if (param) return cityDetail(v, decodeURIComponent(param), days);
  const rows = await rpc('admin_cities', { p_days: days });
  const ratio = (a, b) => (!b ? '—' : (a / b).toFixed(1).replace('.', ','));
  v.innerHTML = `
    <div class="page-head"><h1>Ciudades</h1><span class="muted small">${I18N.lang === 'en' ? `last ${days} days` : `últimos ${days} días`}</span></div>
    <div class="card">${table({
      cols: [
        { h: 'Ciudad', r: (c) => `<a class="link" href="/ciudades/${encodeURIComponent(c.city)}"><b>${esc(c.city)}</b></a>` },
        { h: 'Negocios', num: true, r: (c) => `${fmtNum(c.negocios)} <span class="muted small">(${fmtNum(c.verificados)} ${I18N.lang === 'en' ? 'verified' : 'verif.'})</span>` },
        { h: 'Publicaciones', num: true, r: (c) => fmtNum(c.publicaciones) },
        { h: 'Activas ahora', num: true, r: (c) => fmtNum(c.activas) },
        { h: 'Vistas', num: true, r: (c) => fmtNum(c.vistas) },
        { h: 'Canjes', num: true, r: (c) => fmtNum(c.canjes) },
        { h: 'Publicaciones por negocio', num: true, r: (c) => ratio(c.publicaciones, c.negocios) },
      ],
      rows,
      empty: 'Todavía no hay ningún negocio con ciudad.',
    })}</div>
    <p class="muted small">«Publicaciones por negocio» es la cifra que más dice: por debajo de 1 al mes, esa ciudad está dada de alta pero no viva.</p>`;
};

async function cityDetail(v, city, days) {
  const d = await rpc('admin_city_detail', { p_city: city, p_days: days }) || {};
  const biz = d.businesses || [];
  const weeks = d.weekly || [];
  const max = Math.max(1, ...weeks.map((w) => w.published));
  const dormidos = biz.filter((b) => b.published === 0).length;
  v.innerHTML = `
    <div class="page-head"><a class="btn sm ghost" href="/ciudades">← Ciudades</a><h1>${esc(city)}</h1>
      <span class="muted small">${I18N.lang === 'en' ? `last ${days} days` : `últimos ${days} días`}</span></div>
    <div class="card"><h2>Publicaciones por semana</h2>
      <div class="spark">${weeks.map((w) => `<i title="${I18N.lang === 'en' ? 'Week of' : 'Semana del'} ${w.week}: ${w.published}" style="height:${Math.round((w.published / max) * 100)}%"></i>`).join('')}</div>
      <p class="muted small" style="margin:8px 0 0">Doce semanas. Si baja y no sube, es que los negocios se han enfriado.</p>
    </div>
    <div class="card"><h2>Negocios</h2>
      ${dormidos ? `<p class="muted" style="margin:0 0 10px"><b>${dormidos}</b> ${I18N.lang === 'en' ? (dormidos === 1 ? "hasn't published anything in this period: that's the one to call." : "haven't published anything in this period: these are the ones to call.") : (dormidos === 1 ? 'no ha publicado nada en este periodo: es al que hay que llamar.' : 'no han publicado nada en este periodo: son los que hay que llamar.')}</p>` : ''}
      ${table({
        cols: [
          { h: 'Negocio', r: (b) => `<a class="link" href="/negocios/${esc(b.id)}"><b>${esc(b.name)}</b></a><span class="sub">${I18N.lang === 'en' ? 'joined' : 'alta'} ${fmtDate(b.created_at)}</span>` },
          { h: 'Estado', r: (b) => tag(b.status) },
          { h: 'Activas', num: true, r: (b) => fmtNum(b.active) },
          { h: 'Publicadas', num: true, r: (b) => (b.published ? fmtNum(b.published) : '<span class="muted">0</span>') },
          { h: 'Canjes', num: true, r: (b) => fmtNum(b.redeemed) },
        ],
        rows: biz,
        empty: 'Ningún negocio en esta ciudad.',
      })}
    </div>`;
}

// ── Colecciones ─────────────────────────────────────────────────────────────
PAGES.colecciones = async (v, param) => {
  // Las categorías, a la vez que las colecciones (antes, una detrás de otra).
  const catsP = param ? null : rpc('admin_categories').catch(() => []);
  const cols = await rpc('admin_collections');
  if (param) return pintaADedo(v, cols.find((c) => c.id === param));
  const cats = await catsP;
  const byId = Object.fromEntries(cols.map((c) => [c.id, c]));
  const en = I18N.lang === 'en';
  const ruleText = (r = {}) => [
    r.kind === 'flash_offer' ? (en ? 'offers' : 'ofertas') : r.kind === 'future_event' ? (en ? 'events' : 'eventos') : null,
    r.when === 'today' ? (en ? 'today' : 'hoy') : r.when === 'weekend' ? (en ? 'weekend' : 'fin de semana') : r.when === 'next7' ? (en ? 'next 7 days' : 'próximos 7 días') : null,
    r.max_price_cents != null ? (en ? `up to ${fmtMoney(r.max_price_cents)}` : `hasta ${fmtMoney(r.max_price_cents)}`) : null,
    r.discount_only ? (en ? 'discounted only' : 'solo con descuento') : null,
    r.new_days ? (en ? `published in the last ${r.new_days} days` : `publicado en ${r.new_days} días`) : null,
    r.categories?.length ? (en ? `${r.categories.length} ${r.categories.length === 1 ? 'category' : 'categories'}` : `${r.categories.length} ${r.categories.length === 1 ? 'categoría' : 'categorías'}`) : null,
    Array.isArray(r.traits) && r.traits.length ? r.traits.map(nombreSitio).join(' + ') : null,
  ].filter(Boolean).join(' · ') || (en ? 'everything nearby' : 'todo lo que haya cerca');
  v.innerHTML = `
    <div class="page-head"><h1>Colecciones</h1><span class="spacer"></span><button class="btn primary sm" id="new">Nueva colección…</button></div>
    ${helpBox('¿Qué es esto?', en ? `<p>Named selections that appear in Discover (“Plans for the weekend”, “Cheap and good”). There are two ways to fill them:</p><p><b>By rule</b>: you define what fits (type, when, price, category) and the app shows whatever is near each person. <b>By hand</b>: you pick the publications one by one, in the order you want. A collection with hand-picked items shows <b>only those</b> and its rule is ignored.</p><p>Hand-picked items still go through the usual filter: if a publication expires or the business takes it down, it drops out of the collection by itself. You can limit collections to a <b>city</b> and give them <b>dates</b>: a collection for a local fair appears and disappears by itself.</p>` : '<p>Selecciones con nombre que aparecen en Descubre («Planes para el finde», «Barato y bueno»). Hay dos maneras de llenarlas:</p><p><b>Por regla</b>: defines qué encaja (tipo, cuándo, precio, categoría) y la app enseña lo que haya cerca de cada persona. <b>A dedo</b>: eliges las publicaciones una a una y en el orden que quieras. Una colección con piezas a dedo enseña <b>solo esas</b> y su regla se ignora.</p><p>Lo elegido a dedo sigue pasando por el filtro de siempre: si una publicación caduca o el negocio la retira, se cae sola de la colección. Puedes limitarlas a una <b>ciudad</b> y ponerles <b>fechas</b>: una colección de feria aparece y desaparece sola.</p>')}
    ${table({ cols: [
      { h: 'Colección', r: (c) => `<span class="title">${esc(c.title?.es || c.slug)}<span class="sub">${esc(c.slug)}${c.city ? ' · ' + esc(c.city) : ''} · ${esc(ruleText(c.rules))}</span></span>` },
      { h: 'Estado', r: (c) => c.is_active ? tag('active') : tag('draft') },
      { h: 'Vigencia', r: (c) => (c.active_from || c.active_until) ? `<span class="small nowrap">${c.active_from ? fmtDay(c.active_from) : '—'} → ${c.active_until ? fmtDay(c.active_until) : '—'}</span>` : 'siempre' },
      { h: 'Orden', num: true, r: (c) => c.position },
      { h: '', r: (c) => `<span class="actions"><a class="btn sm" href="/colecciones/${c.id}">Elegir a dedo…</a><button class="btn sm" data-edit="${c.id}">Editar…</button><button class="btn sm bad ghost" data-del="${c.id}">Borrar</button></span>` },
    ], rows: cols, empty: 'Todavía no hay colecciones.' })}`;
  const edit = async (c) => {
    const fechas = !!(c?.city || c?.active_from || c?.active_until);
    const r = await modal({ title: c ? 'Editar colección' : 'Nueva colección', fields: [
      { grupo: 'Nombre y estado', cols: 2, campos: [
      { name: 'slug', label: 'Slug (identificador)', value: c?.slug, required: true, placeholder: 'planes-finde', ancho: true },
      { name: 'es', label: 'Título (ES)', value: c?.title?.es, required: true },
      { name: 'en', label: 'Título (EN)', value: c?.title?.en },
      { name: 'sub_es', label: 'Subtítulo (ES)', value: c?.subtitle?.es },
      { name: 'sub_en', label: 'Subtítulo (EN)', value: c?.subtitle?.en },
      { name: 'is_active', label: 'Activa', type: 'checkbox', value: c ? c.is_active : true, ancho: true },
      ] },
      { grupo: 'Qué entra (la regla)', cols: 2, plegado: false, nota: 'Si eliges publicaciones a dedo, la regla no se usa.', campos: [
      { name: 'kind', label: 'Qué incluye', type: 'select', value: c?.rules?.kind || '', options: [['', 'Ofertas y eventos'], ['flash_offer', 'Solo ofertas'], ['future_event', 'Solo eventos']] },
      { name: 'when', label: 'Cuándo', type: 'select', value: c?.rules?.when || '', options: [['', 'Cualquier momento'], ['today', 'Hoy'], ['weekend', 'Fin de semana'], ['next7', 'Próximos 7 días']] },
      { name: 'max_price', label: 'Precio máximo (€, opcional)', value: c?.rules?.max_price_cents != null ? (c.rules.max_price_cents / 100).toFixed(2) : '' },
      { name: 'new_days', label: 'Publicado en los últimos N días (opcional)', type: 'number', value: c?.rules?.new_days ?? '' },
      { name: 'category_id', label: 'Categoría (opcional)', type: 'select', value: c?.rules?.categories?.[0] || '', options: [['', '— todas'], ...cats.map((x) => [x.id, x.names?.[I18N.lang] || x.names?.es || x.slug])] },
      // «El sitio»: uno de los atributos (p. ej. «Apto para niños» = «Planes
      // con niños»). Si la regla ya pedía varios, se conservan como opción.
      { name: 'traits', label: 'El sitio (opcional)', type: 'select', value: (c?.rules?.traits || []).join(','), options: [
        ['', '— cualquiera'],
        ...SITIO_ADMIN.map(([k, n]) => [k, n]),
        ...((c?.rules?.traits || []).length > 1 ? [[c.rules.traits.join(','), c.rules.traits.map(nombreSitio).join(' + ')]] : []),
      ] },
      { name: 'discount_only', label: 'Solo con descuento', type: 'checkbox', value: !!c?.rules?.discount_only, ancho: true },
      ] },
      { grupo: 'Dónde, cuándo y en qué orden', cols: 2, plegado: !fechas, nota: 'Una colección con fechas aparece y desaparece sola.', campos: [
      { name: 'city', label: 'Ciudad (opcional)', value: c?.city || '' },
      { name: 'position', label: 'Orden', type: 'number', value: c?.position ?? 50 },
      { name: 'active_from', label: 'Desde (opcional)', type: 'date', value: c?.active_from ? c.active_from.slice(0, 10) : '' },
      { name: 'active_until', label: 'Hasta (opcional)', type: 'date', value: c?.active_until ? c.active_until.slice(0, 10) : '' },
      ] },
    ] });
    if (!r) return;
    const rules = {};
    if (r.kind) rules.kind = r.kind;
    if (r.when) rules.when = r.when;
    if (r.max_price) rules.max_price_cents = Math.round(parseFloat(r.max_price.replace(',', '.')) * 100);
    if (r.discount_only) rules.discount_only = true;
    if (r.new_days) rules.new_days = +r.new_days;
    if (r.category_id) rules.categories = [r.category_id];
    if (r.traits) rules.traits = r.traits.split(',').filter(Boolean);
    try {
      await rpc('admin_save_collection', {
        p_id: c?.id || null, p_slug: r.slug,
        p_title: { es: r.es, en: r.en || r.es },
        p_subtitle: (r.sub_es || r.sub_en) ? { es: r.sub_es || '', en: r.sub_en || r.sub_es || '' } : null,
        p_rules: rules, p_city: r.city || null, p_position: +r.position || 50,
        p_is_active: r.is_active,
        p_active_from: r.active_from || null, p_active_until: r.active_until || null,
      });
      toast('Colección guardada'); route();
    } catch (e) { toast(e.message, true); }
  };
  $('#new').onclick = () => edit(null);
  $$('[data-edit]').forEach((b) => { b.onclick = () => esperando(b, () => edit(byId[b.dataset.edit])); });
  $$('[data-del]').forEach((b) => { b.onclick = () => esperando(b, async () => {
    if (!await confirmDlg('Borrar colección', 'Deja de aparecer en Descubre. Las publicaciones no se tocan.', { danger: true, submit: 'Borrar' })) return;
    try { await rpc('admin_delete_collection', { p_id: b.dataset.del }); toast('Borrada'); route(); } catch (e) { toast(e.message, true); }
  }); });
};

/** Las publicaciones de una colección, elegidas a mano y en orden. */
async function pintaADedo(v, c) {
  if (!c) { go('/colecciones'); return; }
  let busqueda = '';

  const dibuja = async () => {
    const [dentro, fuera] = await Promise.all([
      rpc('admin_collection_items', { p_collection: c.id }),
      busqueda.trim().length >= 2
        ? rpc('admin_offers_page', {
          p_moderation: 'all', p_status: 'all', p_kind: 'all',
          p_query: busqueda.trim(), p_business: null, p_limit: 15, p_offset: 0,
        }).catch((e) => { if (!e?.obsoleta) toast(e.message, true); return { rows: [] }; })
        : Promise.resolve({ rows: [] }),
    ]);
    const items = dentro?.items || [];
    const dentroYa = new Set(items.map((x) => x.offer_id));
    const candidatas = (fuera?.rows || []).filter((o) => !dentroYa.has(o.id));
    // Se repinta todo, buscador incluido: lo escrito mientras tanto, el foco
    // y el cursor se quedan como estaban para poder seguir escribiendo.
    const qAntes = $('#q', v);
    const escribiendo = qAntes && document.activeElement === qAntes;
    const cursor = escribiendo ? qAntes.selectionStart : null;
    if (qAntes) busqueda = qAntes.value;

    v.innerHTML = `
      <div class="page-head"><a class="btn sm ghost" href="/colecciones">← Colecciones</a>
        <h1>${esc(c.title?.es || c.slug)}</h1></div>
      ${helpBox('¿Cómo va esto?', I18N.lang === 'en' ? `<p>Whatever you put here is shown <b>in this order</b> and instead of the collection's rule. If the list ends up empty, the rule takes over again.</p><p>An expired or taken-down publication stops showing by itself: you don't need to remove it.</p>` : '<p>Lo que pongas aquí se enseña <b>en este orden</b> y en lugar de la regla de la colección. Si la lista se queda vacía, vuelve a mandar la regla.</p><p>Una publicación caducada o retirada deja de verse sola: no hace falta que la quites.</p>')}
      <div class="card"><h2>En la colección</h2>${table({
        cols: [
          { h: '#', num: true, r: (x, i) => i + 1 },
          { h: 'Publicación', r: (x) => `<span class="title">${esc(x.title)}<span class="sub">${esc(x.business_name || '')}${x.city ? ' · ' + esc(x.city) : ''}</span></span>` },
          { h: 'Se ve', r: (x) => x.visible ? tag('active') : '<span class="muted">ahora no</span>' },
          { h: '', r: (x, i) => `<span class="actions">
              <button class="btn sm" data-move="${esc(x.offer_id)}" data-delta="-1" aria-label="${esc(`${I18N.lang === 'en' ? 'Move up' : 'Subir'}: ${x.title || ''}`)}"${i === 0 ? ' disabled' : ''}>↑</button>
              <button class="btn sm" data-move="${esc(x.offer_id)}" data-delta="1" aria-label="${esc(`${I18N.lang === 'en' ? 'Move down' : 'Bajar'}: ${x.title || ''}`)}"${i === items.length - 1 ? ' disabled' : ''}>↓</button>
              <button class="btn sm bad ghost" data-out="${esc(x.offer_id)}">Quitar</button></span>` },
        ],
        rows: items,
        empty: 'Todavía no has elegido ninguna: manda la regla de la colección.',
      })}</div>
      <div class="card"><h2>Añadir</h2>
        <label class="f"><span>Buscar publicación</span><input id="q" value="${esc(busqueda)}" placeholder="Título o negocio…"></label>
        ${candidatas.length ? table({
          cols: [
            { h: 'Publicación', r: (o) => `<span class="title">${esc(o.title)}<span class="sub">${esc(o.business_name || '')} · ${esc(I18N.t(LABELS[o.kind]))}</span></span>` },
            { h: 'Estado', r: (o) => `${tag(o.status)} ${modTag(o.moderation_status)}` },
            { h: '', r: (o) => `<button class="btn sm" data-in="${esc(o.id)}">Añadir</button>` },
          ],
          rows: candidatas,
        }) : `<p class="muted">${busqueda.trim().length >= 2 ? 'Nada con ese nombre.' : 'Escribe al menos dos letras.'}</p>`}
      </div>`;

    const q = $('#q', v);
    if (escribiendo) { q.focus(); q.setSelectionRange(cursor, cursor); }
    q.oninput = debounce(() => { busqueda = q.value; dibuja(); });
    // Cada botón, bloqueado mientras va (un doble clic subía dos puestos) y
    // con el error dicho si falla.
    const accion = (b, trabajo, despues = null) => esperando(b, async () => {
      try { await trabajo(); await dibuja(); despues?.(); } catch (e) { toast(e.message, true); }
    });
    $$('[data-in]', v).forEach((b) => { b.onclick = () => accion(b, async () => {
      await rpc('admin_collection_add', { p_collection: c.id, p_offer: b.dataset.in });
      toast('Añadida');
    }); });
    $$('[data-out]', v).forEach((b) => { b.onclick = () => accion(b, () => rpc('admin_collection_remove', { p_collection: c.id, p_offer: b.dataset.out })); });
    // Tras mover, el foco sigue en la misma flecha de la misma publicación
    // (o en la otra si ha llegado arriba o abajo del todo).
    $$('[data-move]', v).forEach((b) => { b.onclick = () => accion(b, () => rpc('admin_collection_move', { p_collection: c.id, p_offer: b.dataset.move, p_delta: +b.dataset.delta }), () => {
      const mismas = $$(`[data-move="${CSS.escape(b.dataset.move)}"]`, v);
      (mismas.find((x) => x.dataset.delta === b.dataset.delta && !x.disabled) || mismas.find((x) => !x.disabled))?.focus();
    }); });
  };

  await dibuja();
}

// ── Configuración ───────────────────────────────────────────────────────────
// Modo mantenimiento (propuestas del admin, 16): al encenderlo se pide el
// mensaje para la gente, con el de siempre ya puesto en los 8 idiomas de la
// app (`gateMaintenanceBody` de lib/l10n). Se guarda `messages` (uno por
// idioma) y `message` (el español, para las versiones de la app que solo
// leen ese; si es el de siempre, null: esas versiones enseñan el suyo, en su
// idioma).
const MANT_IDIOMAS = [['es', 'Español', 'Spanish'], ['en', 'Inglés', 'English'], ['ca', 'Catalán', 'Catalan'], ['gl', 'Gallego', 'Galician'], ['eu', 'Euskera', 'Basque'], ['fr', 'Francés', 'French'], ['de', 'Alemán', 'German'], ['it', 'Italiano', 'Italian']];
const MANT_DEF = {
  es: 'Volvemos en unos minutos. Gracias por la paciencia.',
  en: "We'll be back in a few minutes. Thanks for your patience.",
  ca: "Tornem d'aquí a uns minuts. Gràcies per la paciència.",
  gl: 'Volvemos nuns minutos. Grazas pola paciencia.',
  eu: 'Minutu batzuk barru itzuliko gara. Eskerrik asko pazientziagatik.',
  fr: 'On revient dans quelques minutes. Merci de ta patience.',
  de: 'Wir sind in ein paar Minuten zurück. Danke für deine Geduld.',
  it: 'Torniamo tra qualche minuto. Grazie per la pazienza.',
};
/** El mensaje que ve la gente: el de cada idioma, o el de siempre. */
const mensajesMant = (mt) => Object.fromEntries(MANT_IDIOMAS.map(([l]) => [l, String(mt?.messages?.[l] || (l === 'es' ? mt?.message : '') || MANT_DEF[l])]));
/** Pide el mensaje (y enciende o lo cambia). null si se cancela. */
async function pideMensajeMant(mt, encender) {
  const en = I18N.lang === 'en';
  const m = mensajesMant(mt);
  const campo = ([l, es, ing]) => ({ name: `m_${l}`, label: en ? ing : es, type: 'textarea', required: true, value: m[l] });
  const r = await modal({
    title: encender ? (en ? 'Turn on maintenance mode' : 'Encender el modo mantenimiento') : (en ? 'Change the maintenance message' : 'Cambiar el mensaje de mantenimiento'),
    warn: encender ? (en ? 'Everyone will see this message and <b>won’t be able to use the app</b> until you turn it off (they can still see their saved codes). The app notices when it is opened or brought back (old versions, only when opened).' : 'Todo el mundo verá este mensaje y <b>no podrá usar la app</b> hasta que lo apagues (sí podrá ver sus códigos guardados). La app se entera al abrirla o al volver a ella (las versiones de antes, solo al abrirla).') : '',
    intro: esc(en ? 'The message for people, in each language of the app. It comes with the usual one: change it if you want to say more (for example, until what time).' : 'El mensaje para la gente, en cada idioma de la app. Viene con el de siempre: cámbialo si quieres decir algo más (por ejemplo, hasta qué hora).'),
    fields: [
      ...MANT_IDIOMAS.slice(0, 2).map(campo),
      { grupo: en ? 'Other languages' : 'Otros idiomas', plegado: true, nota: en ? 'If you change the message, change it here too: whoever has the app in another language sees theirs.' : 'Si cambias el mensaje, cámbialo también aquí: quien tiene la app en otro idioma ve el suyo.', campos: MANT_IDIOMAS.slice(2).map(campo) },
    ],
    submit: encender ? (en ? 'Turn on' : 'Encender') : (en ? 'Save' : 'Guardar'), danger: encender,
  });
  if (!r) return null;
  const messages = Object.fromEntries(MANT_IDIOMAS.map(([l]) => [l, String(r[`m_${l}`] || '').trim() || MANT_DEF[l]]));
  return { enabled: true, message: messages.es === MANT_DEF.es ? null : messages.es, messages };
}

PAGES.configuracion = async (v) => {
  // Las tres a la vez (antes, una detrás de otra).
  // Los límites, por partes (antes se cortaban en 50 sin avisar).
  const limites = porPartes('admin_rate_limits', (n, filas) => rpcParte('admin_rate_limits', { p_limit: n, p_offset: filas.length }, { p_limit: 50 }));
  const [cfg, , fotos] = await Promise.all([
    rpc('admin_config'),
    null,
    // Fotos y vídeos sin usar (`storage_cleanup_count`): lo que se borraría.
    // Si falla, la tarjeta lo dice (no «nada que borrar»).
    rpc('storage_cleanup_count', { p_examples: 3 }).catch((e) => { if (e?.obsoleta) throw e; return null; }),
    limites.primera(),
  ]);
  const mv = cfg.min_version?.value || {}, lv = cfg.latest_version?.value || {}, mt = cfg.maintenance?.value || {}, sp = cfg.send_push?.value || {};
  const rl = cfg.rules?.value || {};
  // Sorteos (migración 20261243100000 de la app): apagados al lanzar.
  const gw = cfg.giveaways?.value || { enabled: false, platforms: ['web', 'android'] };
  const gwEn = (p) => (Array.isArray(gw.platforms) ? gw.platforms.includes(p) : true);
  const fr = cfg.storage_rules?.value || { modo: 'contar', grace_days: 7, media_months: 12 };
  const MOTIVOS_FOTO = I18N.lang === 'en'
    ? { sin_uso: 'not used anywhere', caducada: 'from old publications', cuenta_borrada: 'deleted accounts', avatar_cambiado: 'old profile photos', resena_borrada: 'deleted reviews', negocio_borrado: 'deleted businesses' }
    : { sin_uso: 'sin usar en ningún sitio', caducada: 'de publicaciones viejas', cuenta_borrada: 'cuentas eliminadas', avatar_cambiado: 'fotos de perfil cambiadas', resena_borrada: 'reseñas borradas', negocio_borrado: 'negocios eliminados' };
  const mb = (n) => `${(Number(n || 0) / 1048576).toLocaleString(I18N.lang === 'en' ? 'en-GB' : 'es-ES', { maximumFractionDigits: 1 })} MB`;
  v.innerHTML = `
    <div class="page-head"><h1>Configuración</h1></div>
    ${helpBox('¿Qué hago aquí?', I18N.lang === 'en' ? `<p><b>Minimum version</b>: if a user opens an older version of the app, they're asked to update (useful after breaking changes). <b>Maintenance</b>: blocks the app with a message while you make a delicate change. <b>Push delivery</b>: address of the function that sends the notifications (don't touch it unless the project changes). Below, maintenance tools and usage of the anti-abuse limits.</p>` : '<p><b>Versión mínima</b>: si un usuario abre una versión más antigua de la app, se le pide actualizar (útil tras cambios incompatibles). <b>Mantenimiento</b>: bloquea la app con un mensaje mientras haces un cambio delicado. <b>Envío de push</b>: dirección de la función que manda las notificaciones (no la toques salvo que cambie el proyecto). Abajo, herramientas de mantenimiento y el uso de los límites anti-abuso.</p>')}
    <div class="grid2">
      <div class="card"><h2>Versión mínima de la app</h2><form id="mvf" style="display:grid;gap:10px"><label class="f"><span>Android</span><input name="android" value="${esc(mv.android || '')}" placeholder="0.1.0"></label><label class="f"><span>iOS</span><input name="ios" value="${esc(mv.ios || '')}" placeholder="0.1.0"></label><div><button class="btn sm">Guardar</button> <span class="muted small">${I18N.lang === 'en' ? 'updated' : 'actualizado'} ${fmtDate(cfg.min_version?.updated_at)}</span></div></form></div>
      <div class="card"><h2>${I18N.lang === 'en' ? 'Latest version in the stores' : 'Última versión en las tiendas'}</h2><form id="lvf" style="display:grid;gap:10px"><label class="f"><span>Android</span><input name="android" value="${esc(lv.android || '')}" placeholder="0.1.9" inputmode="decimal"></label><label class="f"><span>iOS</span><input name="ios" value="${esc(lv.ios || '')}" placeholder="0.1.9" inputmode="decimal"></label>
        <p class="muted small" style="margin:0">${I18N.lang === 'en'
          ? `Doesn't block anything. Whoever has an older version sees once, at the bottom of the app, <b>“There's a new version of Klendar”</b> with <b>Update</b> and <b>Not now</b> (if they tap “Not now”, it doesn't come back until the next version). <b>iOS</b>: this is the only thing that tells iPhones; put the version as soon as Apple has approved it. <b>Android</b>: Google Play tells the app by itself; this is only the fallback if Play doesn't answer. Empty: nothing is shown. To force an update, use the minimum version.`
          : `No bloquea nada. Quien tenga una versión anterior ve una vez, abajo en la app, <b>«Hay una versión nueva de Klendar»</b> con <b>Actualizar</b> y <b>Ahora no</b> (si pulsa «Ahora no», no vuelve hasta la siguiente versión). <b>iOS</b>: es lo único que avisa a los iPhone; pon la versión en cuanto Apple la haya aprobado. <b>Android</b>: Google Play se lo dice a la app solo; esto es el respaldo por si Play no contesta. Vacío: no sale nada. Para obligar a actualizar, la versión mínima.`}</p>
        <div><button class="btn sm">Guardar</button> <span class="muted small">${I18N.lang === 'en' ? 'updated' : 'actualizado'} ${cfg.latest_version ? fmtDate(cfg.latest_version.updated_at) : '—'}</span></div></form></div>
      <div class="card mant${mt.enabled ? ' encendido' : ''}" id="mant"><h2>Modo mantenimiento</h2>
        <p style="margin:0 0 8px">${mt.enabled ? `<span class="tag bad">${esc(I18N.lang === 'en' ? 'On: the app is blocked' : 'Encendido: la app está bloqueada')}</span>` : `<span class="tag ok">${esc(I18N.lang === 'en' ? 'Off' : 'Apagado')}</span>`} <span class="muted small">${I18N.lang === 'en' ? 'updated' : 'actualizado'} ${fmtDate(cfg.maintenance?.updated_at)}</span></p>
        ${mt.enabled ? `<p class="med-cita" lang="${I18N.lang === 'en' ? 'en' : 'es'}" style="margin:0 0 10px">${esc(mensajesMant(mt)[I18N.lang === 'en' ? 'en' : 'es'])}</p>` : `<p class="muted small" style="margin:0 0 10px">${esc(I18N.lang === 'en' ? 'Blocks the app for everyone with a message while you make a delicate change. You write the message when you turn it on.' : 'Bloquea la app a todo el mundo con un mensaje mientras haces un cambio delicado. El mensaje se escribe al encenderlo.')}</p>`}
        <div class="actions">${mt.enabled
          ? `<button class="btn ok sm" type="button" id="mantApaga">${esc(I18N.lang === 'en' ? 'Turn off' : 'Apagar')}</button><button class="btn sm" type="button" id="mantMensaje">${esc(I18N.lang === 'en' ? 'Change the message…' : 'Cambiar el mensaje…')}</button>`
          : `<button class="btn bad sm" type="button" id="mantEnciende">${esc(I18N.lang === 'en' ? 'Turn on…' : 'Encender…')}</button>`}</div></div>
      <div class="card"><h2>Reglas de publicación</h2><form id="rlf" style="display:grid;gap:10px">
        <label class="f" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="block2x1" ${rl.block_2x1_alcohol === true ? 'checked' : ''}><span>Bloquear promociones <b>2x1 en bebidas alcohólicas</b></span></label>
        <p class="muted small" style="margin:0">${I18N.lang === 'en' ? `Off, which is how it is now: the business declares whether its two-for-one includes alcohol and it is published as usual (Klendar is for over-18s only). On, it simply won't let them publish it. Context for deciding: Law 34/1988 and several regional laws ban promotions that encourage drinking more for the same money (“2x1”, “open bar”), even if the venue is adults-only, and the fine falls on the advertising business.` : `Apagado, que es como está ahora: el negocio declara si su 2x1 lleva alcohol y se publica igual (Klendar es solo para mayores de 18). Encendido, directamente no deja publicarla. Contexto para decidir: la Ley 34/1988 y varias leyes autonómicas prohíben las promociones que incentivan beber más por el mismo dinero («2x1», «barra libre»), aunque el local sea solo para mayores, y la sanción recae en el negocio anunciante.`}</p>
        <div><button class="btn sm">Guardar</button> <span class="muted small">${I18N.lang === 'en' ? 'updated' : 'actualizado'} ${fmtDate(cfg.rules?.updated_at)}</span></div></form></div>
      <div class="card"><h2>${I18N.lang === 'en' ? 'Giveaways' : 'Sorteos'}</h2><form id="gwf" style="display:grid;gap:10px">
        <label class="f" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="enabled" ${gw.enabled === true ? 'checked' : ''}><span>${I18N.lang === 'en' ? 'Giveaways <b>on</b>' : 'Sorteos <b>encendidos</b>'}</span></label>
        <fieldset class="f" style="border:0;padding:0;margin:0"><legend class="small">${I18N.lang === 'en' ? 'Where they show when on' : 'Dónde salen cuando están encendidos'}</legend>
          <label style="margin-right:14px"><input type="checkbox" name="web" ${gwEn('web') ? 'checked' : ''}> ${I18N.lang === 'en' ? 'Website' : 'Web'}</label>
          <label style="margin-right:14px"><input type="checkbox" name="android" ${gwEn('android') ? 'checked' : ''}> Android</label>
          <label><input type="checkbox" name="ios" ${gwEn('ios') ? 'checked' : ''}> iOS</label></fieldset>
        <p class="muted small" style="margin:0">${I18N.lang === 'en'
          ? `<b>Off since launch.</b> Apple's guideline 5.3 requires giveaways inside an app to be sponsored by the app's owner, and on Klendar businesses run them. Off, they don't show anywhere (apps, website, Your account and the dashboard), businesses can't create them, nobody can enter (not even from an old app version) and the draw job does nothing; open ones stay as they are. You keep seeing them in <b>Giveaways</b> to moderate them. On, they show only where it's ticked: website and Android can go first; iOS only once it's cleared with Apple. Apps pick up the change the next time they're opened; the website within a minute.`
          : `<b>Apagados desde el lanzamiento.</b> La norma 5.3 de Apple exige que los sorteos dentro de una app los patrocine el dueño de la app, y en Klendar los organizan los negocios. Apagados, no salen en ningún sitio (apps, web, «Tu cuenta» y panel), los negocios no pueden crearlos, nadie puede participar (tampoco desde una versión vieja de la app) y el sorteo automático no hace nada; los abiertos se quedan como estén. Tú los sigues viendo en <b>Sorteos</b> para moderarlos. Encendidos, salen solo donde esté marcado: web y Android pueden ir primero; iOS, solo cuando esté claro con Apple. Las apps lo notan la próxima vez que se abren; la web, en un minuto.`}</p>
        <div><button class="btn sm">Guardar</button> <span class="muted small">${I18N.lang === 'en' ? 'updated' : 'actualizado'} ${fmtDate(cfg.giveaways?.updated_at)}</span></div></form></div>
      <div class="card"><h2>Fotos y vídeos sin usar</h2>
        <p class="muted small" style="margin:0 0 10px">${I18N.lang === 'en'
          ? `Every night, files that nothing uses any more are deleted: from deleted accounts and businesses, old profile photos, deleted reviews and, if the mode is <b>delete</b>, what a business uploaded and no longer uses and the media of publications that ended more than N months ago. In <b>count only</b> mode the new rules just count: check the list below before switching. Nothing uploaded in the last days is touched (an upload in progress isn't saved anywhere yet).`
          : `Cada noche se borran los archivos que ya no usa nada: de cuentas y negocios eliminados, fotos de perfil cambiadas, reseñas borradas y, si el modo es <b>borrar</b>, lo que un negocio subió y ya no usa y los medios de publicaciones que terminaron hace más de N meses. En modo <b>solo contar</b> lo nuevo solo se cuenta: revisa la lista de abajo antes de cambiarlo. Nada subido en los últimos días se toca (una subida a medias aún no está guardada en ningún sitio).`}</p>
        ${fotos ? `<p class="small" style="margin:0 0 8px"><b>${fmtNum(fotos.total)}</b> ${I18N.lang === 'en' ? 'files' : 'archivos'} · ${mb(fotos.bytes)}</p>
          ${Object.keys(fotos.por_motivo || {}).length ? `<ul class="small" style="margin:0 0 10px;padding-left:18px">${Object.entries(fotos.por_motivo).map(([k, x]) => `<li>${esc(MOTIVOS_FOTO[k] || k)}: <b>${fmtNum(x.n)}</b> (${mb(x.bytes)})${(x.ejemplos || []).length ? `<br><code class="small">${x.ejemplos.map(esc).join('<br>')}</code>` : ''}</li>`).join('')}</ul>` : `<p class="muted small">${I18N.lang === 'en' ? 'Nothing to delete right now.' : 'Ahora mismo no hay nada que borrar.'}</p>`}` : `<p class="err small" style="margin:0 0 8px">${I18N.lang === 'en' ? 'The list of what would be deleted could not be loaded: reload before changing the mode.' : 'No se ha podido cargar la lista de lo que se borraría: recarga antes de cambiar el modo.'}</p>`}
        <form id="frf" style="display:grid;gap:10px">
          <label class="f"><span>Modo</span><select name="modo"><option value="contar" ${fr.modo !== 'borrar' ? 'selected' : ''}>Solo contar</option><option value="borrar" ${fr.modo === 'borrar' ? 'selected' : ''}>Borrar</option></select></label>
          <label class="f"><span>Días de margen desde la subida</span><input name="grace" type="number" min="3" max="60" value="${esc(fr.grace_days ?? 7)}"></label>
          <label class="f"><span>Meses tras terminar una publicación</span><input name="months" type="number" min="3" max="60" value="${esc(fr.media_months ?? 12)}"></label>
          <div><button class="btn sm">Guardar</button> <span class="muted small">${I18N.lang === 'en' ? 'updated' : 'actualizado'} ${fmtDate(cfg.storage_rules?.updated_at)}</span></div></form></div>
      <div class="card"><h2>Envío de push</h2><form id="spf" style="display:grid;gap:10px"><label class="f"><span>URL de la función</span><input name="url" value="${esc(sp.url || '')}"></label><label class="f"><span>Clave</span><input name="key" type="password" autocomplete="new-password" value="" placeholder="${(sp.key_set || sp.key) ? 'Guardada. Escribe otra solo para cambiarla' : 'Sin clave'}"></label><div><button class="btn sm">Guardar</button></div></form></div>
      <div class="card"><h2>Mantenimiento</h2><p class="muted small">Las publicaciones caducan solas cada 5 minutos (cron). Si ves alguna caducada que sigue apareciendo, fuerza la comprobación.</p><div class="actions"><button class="btn sm" id="expire">Caducar publicaciones vencidas ahora</button></div>
        <h3 style="margin-top:16px">Límites anti-abuso (últimas 24 h)</h3><div id="limites"></div></div>
    </div>`;
  const pintaLimites = () => {
    const caja = $('#limites', v);
    caja.innerHTML = table({ cols: [{ h: 'Usuario', r: (x) => esc(x.user_email || '—') }, { h: 'Acción', r: (x) => esc(accionLimite(x.action)) }, { h: 'Ventana', r: (x) => fmtDate(x.window_start) }, { h: 'Intentos', num: true, r: (x) => x.hits }], rows: limites.filas, empty: 'Nadie ha tocado un límite.' }) + (limites.hayMas ? botonVerMas('limites') : '');
    $$('tbody tr', caja).forEach((tr) => tr.setAttribute('data-parte-fila', ''));
    enlazaVerMas(caja, limites, pintaLimites);
    I18N.translate(caja);
  };
  pintaLimites();
  const save = (key, value) => rpcEsperado('admin_set_config', { p_key: key, p_value: value }, cfg[key]?.updated_at ?? null).then(() => { toast('Guardado'); route(); }).catch((e) => toast(e.message, true));
  // Cada formulario bloquea su botón mientras pregunta y guarda. Los campos,
  // por `elements` (un campo llamado como una propiedad del formulario, tipo
  // `name` o `title`, choca con ella).
  const alGuardar = (form, trabajo) => {
    form.onsubmit = (e) => {
      e.preventDefault();
      const boton = form.querySelector('button:not([type]), button[type=submit]');
      esperando(boton, () => trabajo(form.elements));
    };
  };
  // La versión mínima obliga a actualizar: el mismo formato que la última
  // (tres números) y sin preguntar si no ha cambiado nada (una errata como
  // «0.19» obligaba a todos, o a nadie).
  alGuardar($('#mvf'), async (c) => {
    const en = I18N.lang === 'en';
    const v = { android: c.android.value.trim(), ios: c.ios.value.trim() };
    const mal = Object.values(v).find((x) => x && !/^\d+\.\d+\.\d+$/.test(x));
    if (mal) { toast(en ? `“${mal}” is not a version: use three numbers, like 0.1.9.` : `«${mal}» no es una versión: pon tres números, como 0.1.9.`, true); return; }
    if (v.android === (mv.android || '') && v.ios === (mv.ios || '')) { toast(en ? 'Nothing has changed.' : 'No has cambiado nada.'); return; }
    if (!await confirmDlg('Cambiar la versión mínima', 'Quien tenga una versión anterior tendrá que actualizar para seguir usando la app.', { danger: true, submit: 'Guardar' })) return;
    await save('min_version', v);
  });
  // «Hay una versión nueva» (aviso suave, no bloquea): migración 20261277600000
  // de la app. Sin ella aplicada, la base dice `unknown_key` y se explica.
  alGuardar($('#lvf'), async (c) => {
    const en = I18N.lang === 'en';
    const v = { android: c.android.value.trim(), ios: c.ios.value.trim() };
    const mal = Object.values(v).find((x) => x && !/^\d+\.\d+\.\d+$/.test(x));
    if (mal) { toast(en ? `“${mal}” is not a version: use three numbers, like 0.1.9.` : `«${mal}» no es una versión: pon tres números, como 0.1.9.`, true); return; }
    const num = (x) => x.split('.').map(Number);
    const menor = (a, b) => { const [x, y] = [num(a), num(b)]; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i]; return false; };
    const bajo = ['android', 'ios'].find((p) => v[p] && mv[p] && menor(v[p], mv[p]));
    if (bajo) { toast(en ? `The latest version for ${bajo === 'ios' ? 'iOS' : 'Android'} can't be lower than the minimum (${mv[bajo]}).` : `La última versión de ${bajo === 'ios' ? 'iOS' : 'Android'} no puede ser menor que la mínima (${mv[bajo]}).`, true); return; }
    try {
      await rpcEsperado('admin_set_config', { p_key: 'latest_version', p_value: { android: v.android || null, ios: v.ios || null } }, cfg.latest_version?.updated_at ?? null);
      toast(en ? 'Saved' : 'Guardado'); route();
    } catch (e) {
      toast(/unknown_key|desconocida/i.test(e.message || '')
        ? (en ? 'The database does not know this setting yet: migration 20261277600000 (latest_version) has to be applied.' : 'La base aún no conoce este ajuste: falta aplicar la migración 20261277600000 (latest_version).')
        : e.message, true);
    }
  });
  // Encender o cambiar el mensaje: siempre con el mensaje (en los 8 idiomas).
  // Apagar deja guardado el último, para la próxima vez.
  const mantBoton = (id, trabajo) => { const b = $(`#${id}`, v); if (b) b.onclick = () => esperando(b, trabajo); };
  mantBoton('mantEnciende', async () => { const val = await pideMensajeMant(mt, true); if (val) await save('maintenance', val); });
  mantBoton('mantMensaje', async () => { const val = await pideMensajeMant(mt, false); if (val) await save('maintenance', val); });
  mantBoton('mantApaga', async () => {
    if (!await confirmDlg(I18N.lang === 'en' ? 'Turn off maintenance mode' : 'Apagar el modo mantenimiento', esc(I18N.lang === 'en' ? 'People will be able to use the app again: the app checks again when it is opened or brought back, and every minute on the maintenance screen (old versions, when the app is reopened).' : 'La gente podrá volver a usar la app: la app lo vuelve a mirar al abrirla o volver a ella, y cada minuto en la pantalla de mantenimiento (las versiones de antes, al volver a abrir la app).'), { submit: I18N.lang === 'en' ? 'Turn off' : 'Apagar' })) return;
    await save('maintenance', { ...mt, enabled: false });
  });
  alGuardar($('#spf'), async (c) => { if (!await confirmDlg('Cambiar el envío de push', 'Si la dirección o la clave están mal, dejarán de llegar todas las notificaciones push.', { danger: true, submit: 'Guardar' })) return; // La base ya no da la clave (key_set) y, sin clave, guarda la que había. Mientras prod no tenga esa migración, la de antes (sp.key) se vuelve a mandar tal cual para no borrarla.
    const key = c.key.value.trim() || sp.key || ''; await save('send_push', key ? { url: c.url.value.trim(), key } : { url: c.url.value.trim() }); });
  alGuardar($('#rlf'), (c) => save('rules', { block_2x1_alcohol: c.block2x1.checked }));
  alGuardar($('#gwf'), async (c) => {
    const platforms = ['web', 'android', 'ios'].filter((p) => c[p].checked);
    const en = I18N.lang === 'en';
    if (c.enabled.checked && gw.enabled !== true && !await confirmDlg(en ? 'Turn giveaways on' : 'Encender los sorteos',
      (platforms.includes('ios')
        ? (en ? 'iOS is ticked: check first that Apple accepts it (guideline 5.3). ' : 'Está marcado iOS: comprueba antes que Apple lo acepta (norma 5.3). ')
        : '') + (en ? 'Businesses will be able to create giveaways and people to enter them.' : 'Los negocios podrán crear sorteos y la gente participar.'),
      { danger: platforms.includes('ios'), submit: en ? 'Turn on' : 'Encender' })) return;
    await save('giveaways', { enabled: c.enabled.checked, platforms });
  });
  alGuardar($('#frf'), async (c) => {
    if (c.modo.value === 'borrar' && fr.modo !== 'borrar' && !await confirmDlg('Borrar fotos y vídeos sin usar', I18N.lang === 'en' ? 'From tonight, the files in the list will be deleted for good. Check it first.' : 'Desde esta noche se borrarán para siempre los archivos de la lista. Revísala antes.', { danger: true, submit: 'Borrar' })) return;
    try {
      await rpc('admin_set_storage_rules', { p_modo: c.modo.value, p_grace_days: Number(c.grace.value), p_media_months: Number(c.months.value) });
      toast('Guardado'); route();
    } catch (e) { toast(e.message, true); }
  });
  $('#expire').onclick = (ev) => esperando(ev.currentTarget, async () => { try { const n = await rpc('admin_run_expire_offers'); toast(I18N.lang === 'en' ? `${n} ${n === 1 ? 'publication' : 'publications'} expired` : `${n} ${n === 1 ? 'publicación caducada' : 'publicaciones caducadas'}`); } catch (e) { toast(e.message, true); } });
};

// ── Errores de la web ───────────────────────────────────────────────────────
// Lo que falla en el navegador de la gente (assets/errores.js → log_web_error),
// agrupado: el mismo error suma veces en vez de repetirse.
const AREAS_ERR = { publica: 'Web pública', cuenta: 'Tu cuenta', panel: 'Panel de negocios', admin: 'Administración' };
const AREA_ICON = { publica: 'public', cuenta: 'person', panel: 'storefront', admin: 'shield' };
PAGES.errores = async (v) => {
  const s = st.errores;
  const DEF = { area: 'all', status: 'open' };
  for (const k in DEF) s[k] = s[k] ?? DEF[k];
  const aUrl = filtrosEnUrl('errores', s, Object.keys(DEF), DEF);
  const en = I18N.lang === 'en';
  v.innerHTML = `
    <div class="page-head"><h1>Errores de la web</h1><span class="spacer"></span><button class="btn sm ghost" id="csv">Exportar todo</button></div>
    ${helpBox('¿Qué hago aquí?', en
      ? `<p>What breaks in people's browsers on klendar.app: the public pages, Your account, the business dashboard and this panel. The same error is <b>grouped</b> (same place and message) and adds up <b>times</b> instead of repeating. No personal data is kept: only the page (without the address details), the browser, the language and the error, with emails, keys and long numbers removed.</p><p>What to do: start with the <b>new</b> ones and the ones repeated most, open the <b>stack</b> to see where it breaks, fix it and, once it's published, press <b>Mark as resolved</b>. If it happens again, it reopens by itself and is marked <b>back again</b>. A few odd ones (old browsers, bots) can be marked as resolved without doing anything. Browser extensions, network drops and similar noise are never recorded. Everything is deleted after 30 days without happening.</p><p><b>Email alert</b> (at the bottom): if an error repeats a lot in one hour, or many new ones appear in a day, an email goes to the address you set, at most once every few hours.</p>`
      : `<p>Lo que falla en el navegador de la gente en klendar.app: las páginas públicas, «Tu cuenta», el panel de negocios y este panel. El mismo error se <b>agrupa</b> (mismo sitio y mismo mensaje) y suma <b>veces</b> en vez de repetirse. No se guarda nada personal: solo la página (sin los datos de la dirección), el navegador, el idioma y el error, con correos, claves y números largos quitados.</p><p>Qué hacer: empieza por los <b>nuevos</b> y los que más se repiten, abre la <b>pila</b> para ver dónde se rompe, arréglalo y, cuando esté publicado, pulsa <b>Marcar como resuelto</b>. Si vuelve a pasar, se reabre solo y sale marcado como <b>ha vuelto</b>. Alguno raro (navegadores muy viejos, robots) se puede marcar como resuelto sin hacer nada. Las extensiones del navegador, los cortes de red y ruido parecido no se apuntan nunca. Todo se borra a los 30 días sin volver a pasar.</p><p><b>Aviso por correo</b> (abajo): si un error se repite mucho en una hora, o salen muchos nuevos en un día, llega un correo a la dirección que pongas, como mucho uno cada pocas horas.</p>`)}
    <div id="counts"></div>
    <div class="toolbar">
      <select id="area">${[['all', 'Todas las áreas'], ['publica', 'Web pública'], ['cuenta', 'Tu cuenta'], ['panel', 'Panel de negocios'], ['admin', 'Administración']].map((o) => `<option value="${o[0]}" ${s.area === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
      <select id="status">${[['open', 'Sin resolver'], ['resolved', 'Resueltos'], ['all', 'Todos']].map((o) => `<option value="${o[0]}" ${s.status === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
    </div>
    <div id="list"><div class="loading" role="status">Cargando…</div></div>
    <div id="aviso"></div>
    <div id="tareas"></div>`;
  let rows = [];
  let ultimos = null; // lo último que se pidió (para «Exportar todo»)
  let avisoPintado = false;
  const donde = (e) => e.source ? `<code>${esc(e.source)}${e.line != null ? ':' + e.line : ''}${e.col != null ? ':' + e.col : ''}</code>${e.version ? ` <span class="muted">v${esc(e.version)}</span>` : ''}` : '';
  const veces = (e) => en
    ? `<b>${fmtNum(e.count)}</b> ${e.count === 1 ? 'time' : 'times'}${e.last_hour ? ` · ${fmtNum(e.last_hour)} in the last hour` : ''}`
    : `<b>${fmtNum(e.count)}</b> ${e.count === 1 ? 'vez' : 'veces'}${e.last_hour ? ` · ${fmtNum(e.last_hour)} en la última hora` : ''}`;
  const pintaAviso = (cfg, ultimo) => {
    if (avisoPintado || !cfg) return;
    avisoPintado = true;
    $('#aviso').innerHTML = `<div class="card"><h2>Aviso por correo</h2>
      <p class="muted small" style="margin:0 0 10px">${en
        ? `An email when an error that hasn't been reported yet repeats in one hour, or when more new errors than the limit appear since the last alert (within 24 h). Last alert: <b>${ultimo ? fmtDate(ultimo) : 'never'}</b>.`
        : `Un correo cuando un error del que aún no se ha avisado se repite en una hora, o cuando salen más errores nuevos que el límite desde el último aviso (dentro de 24 h). Último aviso: <b>${ultimo ? fmtDate(ultimo) : 'nunca'}</b>.`}</p>
      <form id="avf" style="display:grid;gap:10px">
        <label class="f" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="email" ${cfg.email !== false ? 'checked' : ''}><span>Mandar el aviso por correo</span></label>
        <label class="f"><span>Dirección</span><input name="to" type="email" required value="${esc(cfg.to || 'dev@klendar.app')}"></label>
        <div class="grid3" style="gap:10px">
          <label class="f"><span>Veces en una hora</span><input name="hits" type="number" min="1" max="100000" step="1" required value="${esc(cfg.hits_per_hour ?? 20)}"></label>
          <label class="f"><span>Errores nuevos al día</span><input name="nuevos" type="number" min="0" max="500" step="1" required value="${esc(cfg.new_per_day ?? 10)}"></label>
          <label class="f"><span>Como mucho uno cada (horas)</span><input name="cada" type="number" min="1" max="168" step="1" required value="${esc(cfg.every_hours ?? 6)}"></label>
        </div>
        <label class="f" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" name="log" ${cfg.log !== false ? 'checked' : ''}><span>Apuntar los errores de la web (si lo apagas, no se guarda ninguno nuevo)</span></label>
        <div><button class="btn sm">Guardar</button></div>
      </form></div>`;
    const f = $('#avf');
    f.onsubmit = (ev) => {
      ev.preventDefault();
      const c = f.elements;
      esperando(f.querySelector('button'), async () => {
        const entero = (x, min, max, def) => { const n = Math.round(Number(x)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };
        const valor = {
          log: c.log.checked,
          email: c.email.checked,
          to: c.to.value.trim() || 'dev@klendar.app',
          hits_per_hour: entero(c.hits.value, 1, 100000, 20),
          new_per_day: entero(c.nuevos.value, 0, 500, 10),
          every_hours: entero(c.cada.value, 1, 168, 6),
        };
        if (!valor.log && !await confirmDlg('Dejar de apuntar errores', 'No se guardará ningún error nuevo de la web hasta que lo vuelvas a encender.', { danger: true, submit: 'Apagar' })) return;
        try { await rpc('admin_set_config', { p_key: 'web_errors', p_value: valor }); toast('Guardado'); } catch (e) { toast(e.message, true); }
      });
    };
  };
  const load = enOrden(() => cargaLista());
  const cargaLista = async () => {
    const r = await rpc('admin_web_errors', ultimos = { p_area: s.area === 'all' ? null : s.area, p_limit: s.limit, p_offset: s.offset, p_status: s.status });
    rows = r.rows || [];
    const c = r.counts || {};
    $('#counts').innerHTML = `<div class="kpis" style="margin-bottom:14px">
      <div class="kpi ${c.new_24h ? 'accent' : ''}"><b>${fmtNum(c.new_24h)}</b><span>nuevos (24 h)</span></div>
      <div class="kpi"><b>${fmtNum(c.open)}</b><span>sin resolver</span></div>
      <div class="kpi"><b>${fmtNum(c.last_hour)}</b><span>veces en la última hora</span></div>
      <div class="kpi"><b>${fmtNum(c.resolved)}</b><span>resueltos</span></div></div>`;
    const pg = pager(s, r.total, load);
    $('#list').innerHTML = (rows.length ? rows.map((e) => `
      <div class="item"><div class="ph">${ms(AREA_ICON[e.area] || 'bug_report')}</div><div style="min-width:0">
        <h3><span class="tag dim">${esc(AREAS_ERR[e.area] || e.area)}</span> ${e.is_new ? `<span class="tag ${e.reopened_at ? 'warn' : 'bad'}">${e.reopened_at ? 'ha vuelto' : 'nuevo'}</span>` : ''} ${e.resolved_at ? '<span class="tag ok">resuelto</span>' : ''} ${e.kind === 'rejection' ? '<span class="tag dim" title="Una promesa rechazada que nadie ha atendido (unhandledrejection)">promesa</span>' : ''}</h3>
        <p class="mono" style="font-size:13px;white-space:pre-wrap;word-break:break-word;margin:6px 0"><b>${esc(e.message)}</b></p>
        <div class="meta">${e.page ? `<code>${esc(e.page)}</code>` : '—'}${donde(e) ? ' · ' + donde(e) : ''}</div>
        <div class="meta">${veces(e)} · ${en ? 'first' : 'primera'} ${fmtDate(e.first_seen)} · ${en ? 'last' : 'última'} ${ago(e.last_seen)}${e.browser ? ' · ' + esc(e.browser) : ''}${e.lang ? ' · ' + esc(e.lang) : ''}</div>
        ${e.stack ? `<details style="margin-top:6px"><summary class="small" style="cursor:pointer">Pila</summary><pre class="mono">${esc(e.stack)}</pre></details>` : ''}
        <div class="actions">${e.resolved_at
          ? `<span class="muted small">${en ? 'Resolved' : 'Resuelto'} ${ago(e.resolved_at)}</span>`
          : `<button class="btn sm" data-res="${e.id}">Marcar como resuelto</button>`}</div>
      </div></div>`).join('') : `<div class="tbl-wrap"><div class="empty">${s.status === 'open' ? 'Ningún error sin resolver. Todo en orden.' : 'Nada por aquí.'}</div></div>`) + pg.html;
    pg.bind($('#list'));
    $$('#list [data-res]').forEach((b) => { b.onclick = () => esperando(b, async () => {
      try { await rpc('admin_resolve_web_error', { p_id: +b.dataset.res }); toast('Marcado como resuelto'); refreshBadges(); await load(); } catch (e) { toast(e.message, true); }
    }); });
    pintaAviso(r.config, r.last_alert);
  };
  // Tareas programadas (pg_cron) y llamadas de la base a las Edge Functions
  // (pg_net) que han fallado en 7 días: `admin_task_health`. Lo que se ve en
  // Supabase, aquí, para no tener que entrar allí a mirarlo.
  const tareas = async () => {
    let h;
    try { h = await rpc('admin_task_health'); } catch (e) { $('#tareas').innerHTML = `<div class="card"><h2>Tareas programadas</h2><p class="err">${esc(e.message)}</p></div>`; return; }
    const crons = h.crons || [];
    const malas = crons.filter((c) => c.failed_7d > 0 || (c.last_status && c.last_status !== 'succeeded'));
    const http = h.http || [];
    $('#tareas').innerHTML = `<div class="card"><h2>Tareas programadas</h2>
      <p class="muted small" style="margin:0 0 10px">${en
        ? `What the database runs by itself (expire offers, send push, reminders, emails…) and its calls to the Edge Functions, over the last 7 days. <b>${fmtNum(crons.length)}</b> tasks · <b>${fmtNum(malas.length)}</b> with failures · <b>${fmtNum(h.http_24h)}</b> failed calls in 24 h. An Edge Function that fails when the app or the website calls it is only in Supabase (Edge Functions → Logs).`
        : `Lo que la base hace sola (caducar ofertas, mandar push, recordatorios, correos…) y sus llamadas a las Edge Functions, en los últimos 7 días. <b>${fmtNum(crons.length)}</b> tareas · <b>${fmtNum(malas.length)}</b> con fallos · <b>${fmtNum(h.http_24h)}</b> llamadas fallidas en 24 h. Si una Edge Function falla cuando la llama la app o la web, eso solo está en Supabase (Edge Functions → Logs).`}</p>
      ${malas.length ? table({ cols: [
        { h: 'Tarea', r: (c) => `<b class="mono">${esc(c.jobname)}</b><span class="sub mono">${esc(c.schedule)}</span>` },
        { h: 'Fallos (7 días)', num: true, r: (c) => `<span class="tag bad">${fmtNum(c.failed_7d)}</span> <span class="muted small">/ ${fmtNum(c.runs_7d)}</span>` },
        { h: 'Último fallo', r: (c) => c.last_failed_at ? ago(c.last_failed_at) : '—' },
        { h: 'Error', r: (c) => `<span class="mono small">${esc(c.last_error || '')}</span>` },
      ], rows: malas }) : `<p style="margin:0"><span class="tag ok">Todo en orden</span> <span class="muted small">${en ? 'No task has failed in 7 days.' : 'Ninguna tarea ha fallado en 7 días.'}</span></p>`}
      ${http.length ? `<h3 style="margin:14px 0 6px">Llamadas a Edge Functions que han fallado</h3>${table({ cols: [
        { h: 'Respuesta', r: (x) => `<span class="tag bad">${x.status_code ?? '—'}</span> ${esc(x.error || '')}` },
        { h: 'Veces', num: true, r: (x) => fmtNum(x.count) },
        { h: 'Última', r: (x) => ago(x.last) },
        { h: 'Cuerpo', r: (x) => `<span class="mono small">${esc(x.body || '')}</span>` },
      ], rows: http })}` : ''}</div>`;
  };
  $('#area').onchange = () => { s.area = $('#area').value; s.offset = 0; aUrl(); load(); };
  $('#status').onchange = () => { s.status = $('#status').value; s.offset = 0; aUrl(); load(); };
  $('#csv').onclick = () => exportaTodo($('#csv'), 'errores-web', 'admin_web_errors', ultimos, [['area', 'área'], ['page', 'página'], ['message', 'mensaje'], ['source', 'archivo'], ['line', 'línea'], ['version', 'versión'], ['count', 'veces'], ['first_seen', 'primera vez'], ['last_seen', 'última vez'], ['browser', 'navegador'], ['lang', 'idioma'], ['resolved_at', 'resuelto']]);
  await load();
  await tareas();
};

// ── Administradores ─────────────────────────────────────────────────────────
PAGES.administradores = async (v) => {
  const [list, m] = await Promise.all([rpc('admin_admins'), mfaEstado().catch(() => null)]);
  if (m) MFA = m;
  const f = MFA?.factor;
  const en = I18N.lang === 'en';
  // P12 · A-26: una persona propietaria del panel (`is_owner`) es la única que
  // añade y quita administradores, con «Confirma que eres tú», y avisa a todos.
  // Una base sin la migración 20261299801900 de la app no trae `is_owner`:
  // entonces todo sigue como antes.
  const conDueno = list.some((a) => 'is_owner' in a);
  const dueno = list.find((a) => a.is_owner);
  const soyDueno = !conDueno || !!dueno && dueno.user_id === ME.id;
  const ayuda = conDueno
    ? (en
      ? `<p>Who can get into this panel. An administrator can do everything, so only give access to people you trust. Only the panel's <b>owner</b> (${esc(dueno?.email || '—')}) adds and removes administrators, after confirming their password; every administrator gets a notification. A new administrator has to set up two-step verification the first time they sign in. The person must already have an account in the app with that email. Everything they do is in the Activity log.</p>`
      : `<p>Quién puede entrar en este panel. Un administrador puede hacerlo todo, así que da acceso solo a personas de confianza. Solo la persona <b>propietaria</b> del panel (${esc(dueno?.email || '—')}) añade y quita administradores, después de confirmar su contraseña; a todos los administradores les llega un aviso. Un administrador nuevo tiene que activar la verificación en dos pasos la primera vez que entra. La persona tiene que haber creado antes su cuenta en la app con ese email. Todo lo que hace queda en el registro de actividad.</p>`)
    : '<p>Quién puede entrar en este panel. Un administrador puede hacerlo todo, así que da acceso solo a personas de confianza, con contraseña fuerte y la verificación en dos pasos activada (columna «2FA»). La persona tiene que haber creado antes su cuenta en la app con ese email. Todas sus acciones quedan en el registro de actividad.</p>';
  const acciones = (a) => {
    if (a.user_id === ME.id) return `<span class="muted small">${en ? 'you' : 'tú'}</span>`;
    if (!soyDueno) return '';
    return `${conDueno ? `<button class="btn sm ghost" data-own="${a.user_id}" data-mfa="${a.mfa ? '1' : ''}">${en ? 'Make owner…' : 'Pasar la propiedad…'}</button> ` : ''}<button class="btn sm bad ghost" data-rm="${a.user_id}">${en ? 'Remove' : 'Quitar'}</button>`;
  };
  v.innerHTML = `
    <div class="page-head"><h1>Administradores</h1><span class="spacer"></span>${soyDueno ? '<button class="btn primary sm" id="add">Añadir administrador…</button>' : ''}</div>
    ${helpBox('¿Qué hago aquí?', ayuda)}
    <div class="card"><h2>Tu verificación en dos pasos</h2>
      <p style="margin:0 0 10px">${f ? `<span class="tag ok">Activada</span> <span class="muted small">${en ? 'since' : 'desde'} ${esc(fmtDay(f.created_at))}</span>` : '<span class="tag warn">Sin activar</span>'}</p>
      <p class="muted small" style="margin:0 0 10px">${MFA?.required ? 'Obligatoria para administrar.' : 'Recomendada (todavía no es obligatoria).'}</p>
      <p style="margin:0">${f ? '<button class="btn sm" id="mfaCambiar" type="button">Cambiar de móvil o de app…</button><button class="btn sm bad ghost" id="mfaQuitar" type="button">Quitar…</button>' : '<button class="btn sm primary" id="mfaActivar" type="button">Activar ahora</button>'}</p></div>
    ${conDueno && !soyDueno ? `<p class="muted small">${en ? `Only the owner (${esc(dueno?.email || '—')}) can add or remove administrators.` : `Solo la persona propietaria (${esc(dueno?.email || '—')}) puede añadir o quitar administradores.`}</p>` : ''}
    ${table({ cols: [{ h: 'Administrador', r: (a) => `<span class="title">${esc(a.display_name || '—')}${a.is_owner ? ` <span class="tag ok">${en ? 'owner' : 'propietaria'}</span>` : ''}<span class="sub"><a class="link" href="/usuarios/${a.user_id}">${esc(a.email)}</a></span></span>` }, { h: '2FA', r: (a) => a.mfa ? '<span class="tag ok">activada</span>' : `<span class="tag warn">sin activar</span>${a.mfa_from_start ? ` <span class="muted small">${en ? '(asked on first sign-in)' : '(se le pide al entrar)'}</span>` : ''}` }, { h: 'Desde', r: (a) => fmtDay(a.created_at) }, { h: 'Último acceso', r: (a) => ago(a.last_sign_in_at) }, { h: 'Acciones', num: true, r: (a) => fmtNum(a.actions) }, { h: '', r: acciones }], rows: list })}`;
  if ($('#mfaActivar')) $('#mfaActivar').onclick = () => pantallaAlta({ cancelar: true });
  if ($('#mfaCambiar')) $('#mfaCambiar').onclick = () => cambiarFactor(false);
  if ($('#mfaQuitar')) $('#mfaQuitar').onclick = () => cambiarFactor(true);
  // Con la migración, la base pide haber confirmado la contraseña hace poco.
  const identidad = () => (conDueno ? confirmaIdentidad() : Promise.resolve(true));
  if ($('#add')) $('#add').onclick = () => esperando($('#add'), async () => {
    const r = await modal({ title: 'Añadir administrador', intro: conDueno ? esc(en ? 'Every administrator will be notified. The new administrator will have to set up two-step verification when they first sign in.' : 'Se avisará a todos los administradores. El nuevo tendrá que activar la verificación en dos pasos al entrar por primera vez.') : '', fields: [{ name: 'email', label: 'Email (tiene que existir como usuario)', type: 'email', required: true }] });
    if (!r || !await identidad()) return;
    try { await rpc('admin_add_admin', { p_email: r.email }); toast('Administrador añadido'); route(); } catch (e) { toast(e.message, true); }
  });
  $$('[data-rm]').forEach((b) => { b.onclick = () => esperando(b, async () => {
    if (!await confirmDlg('Quitar administrador', conDueno ? (en ? 'They will no longer be able to get into the panel. Every administrator will be notified.' : 'Dejará de poder entrar en el panel. Se avisará a todos los administradores.') : 'Dejará de poder entrar en el panel.', { danger: true, submit: 'Quitar' })) return;
    if (!await identidad()) return;
    try { await rpc('admin_remove_admin', { p_user_id: b.dataset.rm }); toast('Quitado'); route(); } catch (e) { toast(e.message, true); }
  }); });
  $$('[data-own]').forEach((b) => { b.onclick = () => esperando(b, async () => {
    if (!b.dataset.mfa) { toast(RPC_ERRORS.mfa_missing, true); return; }
    if (!await confirmDlg(en ? 'Make owner' : 'Pasar la propiedad', en ? 'This person will become the panel’s owner: only they will be able to add and remove administrators (you stay an administrator). Every administrator will be notified.' : 'Esa persona pasará a ser la propietaria del panel: solo ella podrá añadir y quitar administradores (tú sigues siendo administrador). Se avisará a todos los administradores.', { danger: true, submit: en ? 'Make owner' : 'Pasar la propiedad' })) return;
    if (!await confirmaIdentidad()) return;
    try { await rpc('admin_transfer_ownership', { p_user_id: b.dataset.own }); toast(en ? 'Ownership transferred' : 'Propiedad traspasada'); route(); } catch (e) { toast(e.message, true); }
  }); });
};

// ── Registro de actividad ───────────────────────────────────────────────────
PAGES.actividad = async (v) => {
  const s = st.actividad;
  s.action = s.action || 'all';
  const aUrl = filtrosEnUrl('actividad', s, ['action'], { action: 'all' });
  v.innerHTML = `
    <div class="page-head"><h1>Registro de actividad</h1><span class="spacer"></span><button class="btn sm ghost" id="csv">Exportar todo</button></div>
    ${helpBox('¿Qué hago aquí?', '<p>Todo lo que hacen los administradores queda aquí con fecha, quién y sobre qué: verificaciones, moderación, pagos, cambios de configuración… Sirve para auditoría y para responder ante una reclamación («¿por qué se retiró mi oferta y cuándo?»).</p>')}
    <div class="toolbar"><input id="q" class="grow" type="search" aria-label="Buscar por email del admin o por texto" placeholder="Buscar por email del admin o por texto…" value="${esc(s.q || '')}"><select id="action">${[['all', 'Todas las acciones'], ['business', 'Negocios'], ['offer', 'Publicaciones'], ['report', 'Denuncias'], ['giveaway', 'Sorteos'], ['user', 'Usuarios'], ['review', 'Reseñas'], ['post', 'Novedades'], ['notification', 'Notificaciones'], ['config', 'Configuración'], ['plan', 'Planes'], ['category', 'Categorías'], ['admin', 'Administradores'], ['health', 'Datos de salud'], ['city', 'Ciudades y festivos'], ['sanction', 'Sanciones'], ['sanction.suspension', 'Sanciones: suspensiones'], ['sanction.closure', 'Sanciones: cierres']].map((o) => `<option value="${o[0]}" ${(s.action || 'all') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div>
    <div id="list"></div>`;
  let rows = [];
  let ultimos = null; // lo último que se pidió (para «Exportar todo»)
  const linkFor = (l) => l.target_type === 'giveaway' && l.details?.business_id ? `/negocios/${l.details.business_id}` : l.target_type === 'business' ? `/negocios/${l.target_id}` : l.target_type === 'offer' ? `/publicaciones/${l.target_id}` : l.target_type === 'user' ? `/usuarios/${l.target_id}` : null;
  const load = enOrden(() => cargaLista());
  const cargaLista = async () => {
    const r = await rpc('admin_audit', ultimos = { p_query: s.q || null, p_action: s.action || 'all', p_limit: s.limit, p_offset: s.offset });
    rows = r.rows;
    const pg = pager(s, r.total, load);
    $('#list').innerHTML = table({ cols: [
      { h: 'Fecha', r: (l) => `<span class="nowrap">${fmtDate(l.created_at)}</span>` }, { h: 'Administrador', r: (l) => esc(l.admin_email || (l.action === 'user.self_delete' ? 'La propia persona' : '—')) },
      { h: 'Acción', r: (l) => `<b>${esc(accionRegistro(l))}</b>` },
      { h: 'Sobre', r: (l) => { const obj = objetoRegistro(l.target_type); const nombre = l.details?.name || l.details?.title || ''; const txt = `${obj}${nombre ? ` «${nombre}»` : ''}`; return linkFor(l) ? `<a class="link" href="${linkFor(l)}">${esc(txt || (I18N.lang === 'en' ? 'Open' : 'Abrir'))}</a>` : esc(txt || '—'); } },
      { h: 'Detalles', r: (l) => `<span class="small">${esc(detalleRegistro(l.details))}</span>` },
    ], rows, empty: 'Sin actividad.' }) + pg.html;
    pg.bind($('#list'));
  };
  $('#q').oninput = debounce(() => { s.q = $('#q').value.trim(); s.offset = 0; load(); });
  $('#action').onchange = () => { s.action = $('#action').value; s.offset = 0; aUrl(); load(); };
  $('#csv').onclick = () => exportaTodo($('#csv'), 'actividad', 'admin_audit', ultimos, [['created_at', 'fecha'], ['admin_email', 'admin'], ['action', 'acción'], ['target_type', 'tipo'], ['target_id', 'id'], ['details', 'detalles']]);
  await load();
};

// ── Ayuda ───────────────────────────────────────────────────────────────────
PAGES.ayuda = async (v) => {
  v.innerHTML = `
    <div class="page-head"><h1>Ayuda</h1></div>
    <div class="card"><h2>Cómo funciona Klendar (en 1 minuto)</h2>${I18N.lang === 'en' ? `<p><b>Businesses</b> sign up from the app and stay <b>pending</b> until an administrator verifies them. Once verified, they publish <b>offers</b> (with a countdown and limited places) and <b>events</b>. <b>Users</b> see them in Discover and on the map, save them in Your plans and redeem them by showing a <b>single-use QR code</b> that the business scans. Businesses have <b>a single plan</b>, with no limits and <b>never a commission per redemption</b>: a <b>30-day free trial</b>, <b>a launch free period while Klendar is starting up in each province</b> (until the date set in Where to grow) and then <b>€19.90 + VAT a month</b> (or €199 + VAT a year) per venue, everything included, with no lock-in. Sign-up comes with a 30-day trial without a card; for now payments are made by bank transfer and recorded here.</p>` : `<p>Los <b>negocios</b> se dan de alta desde la app y quedan <b>pendientes</b> hasta que un administrador los verifica. Una vez verificados publican <b>ofertas</b> (con cuenta atrás y aforo) y <b>eventos</b>. Los <b>usuarios</b> las ven en Descubre y el mapa, las guardan en Tus planes y las canjean enseñando un <b>código QR de un solo uso</b> que el negocio escanea. Los negocios tienen <b>un solo plan</b>, sin límites y <b>nunca con comisión por canje</b>: <b>prueba gratis de 30 días</b>, <b>gratis de lanzamiento mientras Klendar arranca en cada provincia</b> (hasta la fecha que se ponga en Dónde crecer) y después <b>19,90 € + IVA al mes</b> (o 199 € + IVA al año) por local, con todo incluido y sin permanencia. El alta trae una prueba de 30 días sin tarjeta; por ahora los cobros se hacen por transferencia y se anotan aquí.</p>`}</div>
    <div class="grid2">
      <div class="card">${I18N.lang === 'en' ? `<h2>Daily routine (5 minutes)</h2><ol style="margin:0;padding-left:18px"><li><b>Overview</b>: check “Waiting for you”.</li><li><b>Pending businesses</b>: check that they exist (website, phone, Google Maps) and verify or reject them with a reason.</li><li><b>Publications to moderate</b>: approve or take down with a reason.</li><li><b>Open reports</b>: review and resolve them (always with a reason if you take something down).</li><li><b>Failed push</b>: if there are many, something is wrong with Firebase.</li></ol>` : `<h2>Rutina diaria (5 minutos)</h2><ol style="margin:0;padding-left:18px"><li><b>Resumen</b>: mira «Pendiente de ti».</li><li><b>Negocios pendientes</b>: comprueba que existen (web, teléfono, Google Maps) y verifica o rechaza con motivo.</li><li><b>Publicaciones por moderar</b>: aprueba o retira con motivo.</li><li><b>Denuncias abiertas</b>: revisa y resuelve (siempre con motivo si retiras algo).</li><li><b>Push fallidos</b>: si hay muchos, algo pasa con Firebase.</li></ol>`}</div>
      <div class="card">${I18N.lang === 'en' ? `<h2>Weekly routine</h2><ul style="margin:0;padding-left:18px"><li><b>Plans and payments</b>: subscriptions expiring in 7 days → contact the business; record the bank transfers received.</li><li><b>Users</b>: handle access or erasure requests received by email (info@klendar.app).</li><li><b>Feedback</b>: read what has come in, set the status and reply to whatever deserves a reply.</li><li><b>Activity log</b>: check that everything that was done makes sense.</li></ul>` : `<h2>Rutina semanal</h2><ul style="margin:0;padding-left:18px"><li><b>Planes y pagos</b>: suscripciones que vencen en 7 días → contacta con el negocio; registra las transferencias recibidas.</li><li><b>Usuarios</b>: atiende peticiones de acceso o supresión recibidas por email (info@klendar.app).</li><li><b>Sugerencias</b>: lee lo que ha entrado, marca estado y responde lo que merezca respuesta.</li><li><b>Registro de actividad</b>: repasa que todo lo hecho tenga sentido.</li></ul>`}</div>
      <div class="card">${I18N.lang === 'en' ? `<h2>Moderation criteria</h2><ul style="margin:0;padding-left:18px"><li>The venue's or product's own photos; no third-party images without permission.</li><li>A clear offer that can be honoured: price, conditions, places, opening hours. Nothing misleading.</li><li>Alcohol: it doesn't wait (Klendar is for over-18s only), without encouraging drinking (Law 34/1988).</li><li>No third parties' personal data, insults, discrimination or sexual content.</li><li>If in doubt, mark it “under review” and ask the business for more information with “Send notification”.</li></ul><p class="muted small" style="margin:8px 0 0">Reference: <a class="link" href="${APP_URL}/en/community-guidelines" target="_blank">Community guidelines</a> · <a class="link" href="${APP_URL}/en/business-terms" target="_blank">Business terms</a>.</p>` : `<h2>Criterios de moderación</h2><ul style="margin:0;padding-left:18px"><li>Fotos propias del local o del producto; nada de imágenes de terceros sin permiso.</li><li>Oferta clara y cumplible: precio, condiciones, aforo, horario. Nada engañoso.</li><li>Alcohol: sale sin esperar (Klendar es solo para mayores de 18), sin incitar al consumo (Ley 34/1988).</li><li>Sin datos personales de terceros, insultos, discriminación ni contenido sexual.</li><li>Ante la duda, marca «en revisión» y pide más información al negocio con «Enviar notificación».</li></ul><p class="muted small" style="margin:8px 0 0">Referencia: <a class="link" href="${APP_URL}/normas" target="_blank">Normas de la comunidad</a> · <a class="link" href="${APP_URL}/negocios" target="_blank">Condiciones para negocios</a>.</p>`}</div>
      <div class="card">${I18N.lang === 'en' ? `<h2>Legal duties this panel covers</h2><ul style="margin:0;padding-left:18px"><li><b>DSA</b> (Digital Services Act): every content takedown comes with a reason and a way to appeal (6 months, info@klendar.app); reports are handled diligently.</li><li><b>GDPR</b>: consents visible on the user's page; erasure with “Delete account…”; access with “Export all”.</li><li><b>Log</b>: every administrative action is logged with its author and date.</li></ul>` : `<h2>Obligaciones legales que cubre el panel</h2><ul style="margin:0;padding-left:18px"><li><b>DSA</b> (Reglamento de Servicios Digitales): toda retirada de contenido lleva motivo y vía de recurso (6 meses, info@klendar.app); las denuncias se gestionan con diligencia.</li><li><b>RGPD</b>: consentimientos visibles en la ficha del usuario; supresión con «Eliminar cuenta…»; acceso con «Exportar todo».</li><li><b>Registro</b>: cada acción administrativa queda registrada con autor y fecha.</li></ul>`}</div>
    </div>
    <div class="card"><h2>Atajos</h2><p class="muted" style="margin:0">${I18N.lang === 'en' ? `<code>/</code> jumps to the page's search box · Click a row (or Tab to it and press Enter) to open its details · “Export all” downloads every row with the filters applied, not just this page.` : `<code>/</code> salta al buscador de la página · Pulsa en una fila (o llega con Tab y pulsa Intro) para abrir su ficha · «Exportar todo» descarga todas las filas con los filtros aplicados, no solo esta página.`}</p></div>
    <div class="card"><h2>Si algo falla</h2><p class="muted" style="margin:0">${I18N.lang === 'en' ? `If you see “This account is not an administrator”, ask another administrator to add you. If the panel doesn't load any data, check Supabase's status (<a class="link" href="https://status.supabase.com" target="_blank" rel="noopener">status.supabase.com</a>). Technical support: dev@klendar.app.` : `Si ves «Esta cuenta no es administradora» pide a otro administrador que te añada. Si el panel no carga datos, comprueba el estado de Supabase (<a class="link" href="https://status.supabase.com" target="_blank" rel="noopener">status.supabase.com</a>). Soporte técnico: dev@klendar.app.`}</p></div>`;
};

boot();
