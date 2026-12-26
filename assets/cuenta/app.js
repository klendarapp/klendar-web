/* «Tu cuenta» en la web: lo mismo que la app, desde cualquier navegador.
 *
 * Una sola página con rutas en el `#`: entrar, registrarse, planes
 * guardados, favoritos, códigos (con su QR para enseñar en la barra) y
 * recibos. Todo pasa por las mismas funciones de la base que usa la app,
 * así que una cuenta es la misma en los dos sitios y lo que guardas en uno
 * aparece en el otro.
 *
 * Está pensada para el móvil primero: quien la use muchas veces será alguien
 * que no quiere instalarse nada y abre el enlace desde el navegador.
 */
'use strict';

const I18N = makeI18N(APP_EN);
const t = I18N.t;
// El idioma de verdad (es, en, ca, gl, eu, fr, de, it). `EN` es solo el
// inglés: los textos se escriben `EN ? 'inglés' : 'español'` y, en los demás
// idiomas, se pintan en español y los traduce el motor (/assets/i18n.js) con
// su diccionario (/assets/cuenta/i18n/<lang>.js).
const LANG = I18N.lang;
const EN = LANG === 'en';
// Las páginas públicas solo están en español e inglés: `PUB_EN` dice si toca
// la inglesa (inglés, francés, alemán, italiano). `NUEVO`: uno de los idiomas
// sin versión propia de las páginas públicas ni de los textos legales.
const PUB_EN = I18N.pub === 'en';
const NUEVO = LANG !== 'es' && LANG !== 'en';
// El «Cargando…» del HTML, mientras llega la primera pantalla.
I18N.translate(document.getElementById('view'));
const LOC = I18N.locale;

// ── La dirección ──────────────────────────────────────────────────────────
// «Tu cuenta» es una sola página con direcciones normales: /cuenta,
// /cuenta/favoritos, /cuenta/entrar?siguiente=planes… (una Function sirve la
// misma página en cualquiera de ellas: functions/cuenta/[[ruta]].js). Una
// «ruta» es lo que va detrás de /cuenta, con sus parámetros: `codigo/<id>?rp=x`.
// Estos tres no son de la pantalla: siguen en la dirección al cambiar de una a
// otra (el idioma elegido y a dónde volver después de entrar).
const FIJOS = ['lang', 'destino', 'volver'];
const BASE_CUENTA = '/cuenta';
/** Quita `/cuenta` (o `/cuenta/`, la de antes del 11-11) de delante, si lo trae. */
const sinBase = (ruta) => String(ruta || '').replace(/^\/cuenta(\/|$)/, '');
/** La dirección de una ruta: los parámetros fijos de ahora, si la ruta no trae
 * los suyos. Una ruta rara (`..`, `\`, `//`) se queda en la portada: nunca sale
 * de /cuenta (`siguiente` puede venir en un enlace de fuera). */
function urlCuenta(ruta) {
  const [camino, qs] = sinBase(ruta).split(/\?(.*)/s);
  const limpio = /^[\w~%.-]+(\/[\w~%.-]+)*\/?$/.test(camino) && !/(^|\/)(\.|%2e){1,2}(\/|$)/i.test(camino) ? camino.replace(/\/+$/, '') : '';
  const q = new URLSearchParams(qs || '');
  const ahora = new URLSearchParams(location.search);
  const fijos = FIJOS.filter((k) => !q.has(k) && ahora.has(k)).map((k) => [k, ahora.get(k)]);
  const todos = new URLSearchParams([...fijos, ...q.entries()]).toString();
  return `${BASE_CUENTA}${limpio ? `/${limpio}` : ''}${todos ? `?${todos}` : ''}`;
}
const urlAhora = () => location.pathname + location.search;
/** Cambia la dirección sin pintar nada (la pantalla ya está pintada). */
const ponRuta = (ruta) => { history.replaceState(null, '', urlCuenta(ruta)); };
/** Ir a otra pantalla. Como un enlace: a la vuelta del bucle, no en mitad de
 * lo que esté haciendo quien llama. `reemplaza`: sin dejar rastro en «atrás».
 * A la misma dirección no hace nada, salvo con `repinta`. */
function irA(ruta, { reemplaza = false, repinta = false } = {}) {
  const url = urlCuenta(ruta);
  if (url === urlAhora() && !repinta) return;
  if (url !== urlAhora()) history[reemplaza ? 'replaceState' : 'pushState'](null, '', url);
  setTimeout(navegar, 0);
}
// PKCE y los enlaces de los correos: /assets/acceso.js. El enlace (si lo
// hay) se canjea al cargar, antes de mirar la sesión.
const sb = window.KL_SUPABASE();
const ENLACE = window.KL_ENLACE(sb);

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const view = $('#view');

// ── Movimiento (como la app; las reglas, en /assets/site.css «Movimiento») ──
// Solo transform y opacidad; con «Reducir movimiento», nada.
const QUIETO = matchMedia('(prefers-reduced-motion: reduce)');
/** Lo de dentro de `el` entra escalonado (una pantalla nueva). */
function movEntra(el) {
  el.classList.remove('mov-entra');
  if (QUIETO.matches) return;
  void el.offsetWidth; // vuelve a empezar la animación
  el.classList.add('mov-entra');
  clearTimeout(movEntra.t);
  // Después se quita: lo que se pinte luego dentro ya no entra animado.
  movEntra.t = setTimeout(() => el.classList.remove('mov-entra'), 600);
}
/** Esconde un aviso con un fundido corto. */
function movOcultaAviso(el) {
  clearTimeout(movOcultaAviso.t);
  if (QUIETO.matches || el.hidden) { el.hidden = true; return; }
  el.classList.add('mov-sale');
  movOcultaAviso.t = setTimeout(() => { el.hidden = true; el.classList.remove('mov-sale'); }, 150);
}
/** Quita una fila (o una píldora) sin salto: se funde y las de después se
 * van a su sitio nuevo (con transform, sin recolocar la página en cada
 * cuadro). */
function movPliega(el) {
  return new Promise((listo) => {
    const debajo = [];
    for (let n = el.nextElementSibling; n; n = n.nextElementSibling) debajo.push(n);
    if (QUIETO.matches || !el.animate) { el.remove(); listo(); return; }
    el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.98)' }],
      { duration: 150, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' }).finished.then(() => {
      const antes = debajo.map((n) => n.getBoundingClientRect());
      el.remove();
      debajo.forEach((n, i) => {
        const r = n.getBoundingClientRect();
        const dx = antes[i].left - r.left;
        const dy = antes[i].top - r.top;
        if (dx || dy) n.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.65, 0, .35, 1)' });
      });
      listo();
    }, () => { el.remove(); listo(); });
  });
}
/** La marca de «hecho» (✓) que se dibuja de un trazo. */
const MARCA_HECHO = '<svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true"><path pathLength="1" d="M5 12.5l4.6 4.5L19 7.4"/></svg>';

// ── Idioma: solo queda la cabecera y el pie que tocan ─────────────────────
// Se quitan del documento los del otro idioma (no basta con ocultarlos: el
// menú del móvil va por un id y habría dos iguales). En un idioma nuevo se
// queda la española, que traduce el motor, pero sus enlaces a páginas
// públicas van a la versión que le toca (`PUB_EN`: la inglesa).
(() => {
  const queda = LANG;
  const otra = EN ? 'es' : 'en';
  // Con su idioma encendido en la web pública (§4zzz-web8) hay barra y pie
  // propios (`data-only="fr"`): esos, y fuera los españoles.
  const propia = NUEVO && $$(`[data-only="${LANG}"]`).length > 0;
  // Las de los demás idiomas nuevos, fuera (llevan los mismos id que la buena).
  for (const el of $$('[data-only]')) if (/^(ca|gl|eu|fr|de|it)$/.test(el.dataset.only) && el.dataset.only !== LANG) el.remove();
  if (propia) for (const el of $$('[data-only="es"]')) el.remove();
  if (NUEVO && PUB_EN && !propia) {
    // Las dos cabeceras (y los dos pies) son iguales enlace por enlace.
    const es = $$('[data-only="es"]');
    const en = $$('[data-only="en"]');
    es.forEach((bloque, i) => {
      const a1 = $$('a[href]', bloque);
      const a2 = en[i] ? $$('a[href]', en[i]) : [];
      if (a1.length !== a2.length) return;
      a1.forEach((a, j) => {
        const h = a.getAttribute('href');
        // «Tu cuenta», los avisos y el enlace a «English» se quedan como están.
        if (!/^\/(?!app\/|en\/$)/.test(h)) return;
        a.setAttribute('href', a2[j].getAttribute('href'));
      });
    });
  }
  for (const el of $$(`[data-only="${otra}"]`)) el.remove();
  for (const el of $$(`[data-only="${queda}"]`)) {
    el.hidden = false;
    if (!NUEVO) continue;
    for (const b of $$('[data-cuenta-txt]', el)) b.dataset.cuentaTxt = t('Tu cuenta');
    for (const b of $$('[data-campana]', el)) b.dataset.n = t('Notificaciones, {n} sin leer');
    I18N.translate(el);
  }
  // El selector de idioma es el de la cabecera, el mismo en todas las
  // páginas (/assets/cabecera.js): aquí cambia «Tu cuenta» a cualquiera de
  // los ocho. Con el texto de «Tu cuenta» ya en este idioma, la cabecera se
  // vuelve a pintar (el botón con tu inicial se lee así).
  window.KL_CABECERA?.();
})();
document.documentElement.lang = LANG;
document.title = `${t('Tu cuenta')} · Klendar`;
/** La pestaña del navegador (y el historial) dice en qué pantalla se está:
 * «Tus códigos · Klendar». La portada, «Tu cuenta»; la cola y «Te aviso»
 * ponen el suyo (cola.js, listo.js: «¡Te toca! · …»). */
function ponTitulo() {
  const nombre = rutaActual().partes[0] || '';
  if (nombre === 'cola' || nombre === 'listo') return;
  const h = nombre ? document.querySelector('#view h1') : null;
  const txt = (h?.textContent || '').replace(/\s+/g, ' ').trim().replace(/[.:…]+$/, '');
  document.title = `${txt ? (txt.length > 60 ? `${txt.slice(0, 59).trim()}…` : txt) : t('Tu cuenta')} · Klendar`;
}

// ── Formatos ──────────────────────────────────────────────────────────────
// El código para leerlo o dictarlo, de cuatro en cuatro («0882 7EC7 …»),
// igual que en la app. Al validarlo se aceptan con o sin espacios.
const codigoLegible = (c) => String(c || '').toUpperCase().replace(/(.{4})(?=.)/g, '$1 ');
const money = (c, cur = 'EUR') => (c == null ? '' : (c / 100).toLocaleString(LOC, { style: 'currency', currency: cur || 'EUR' }));
// Las horas de un código o de un plan, en la del negocio (Canarias va una
// por detrás de la península; ver /assets/zona.js). `tz` es su zona; sin
// ella, Madrid.
const KZ = globalThis.KlendarZona;
const fecha = (iso, opts = { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, tz) => {
  if (!iso) return '';
  if (KZ) return KZ.fmt(iso, tz, LOC, opts);
  try { return new Intl.DateTimeFormat(LOC, { timeZone: 'Europe/Madrid', ...opts }).format(new Date(iso)); } catch { return ''; }
};
/** Cuándo es el evento de una reserva, encima del QR: «Vie 5 dic · 23:00»
 * (revisión 3-12, A30; antes solo «Vale hasta el…», y dos reservas no se
 * distinguían). '' sin fecha (una oferta). */
const cuandoReserva = (iso, tz) => {
  const s = iso ? fecha(iso, undefined, tz) : '';
  return s ? s.charAt(0).toLocaleUpperCase(LOC) + s.slice(1) : '';
};
/** Zona de cada negocio, por id. Las listas de «Tu cuenta» no traen
 * coordenadas, pero `businesses.time_zone` se puede leer: una consulta por
 * lista y lo que ya se sabe no se vuelve a pedir. Devuelve `fila → zona`. */
const ZONAS = new Map(); // id → zona (null: preguntado y sin zona válida)
const ZONAS_PIDIENDO = new Map(); // id → la consulta que lo trae
async function zonasDe(filas) {
  const ids = [...new Set((filas || []).map((f) => f?.business_id).filter(Boolean))];
  const faltan = ids.filter((id) => !ZONAS.has(id) && !ZONAS_PIDIENDO.has(id));
  if (faltan.length && KZ) {
    const consulta = (async () => {
      try {
        const { data, error } = await sb.from('businesses').select('id, time_zone').in('id', faltan);
        if (error) return;
        // Lo que no vuelve (o vuelve sin zona) tampoco se vuelve a pedir.
        for (const id of faltan) ZONAS.set(id, null);
        for (const f of data || []) if (KZ.valida(f.time_zone)) ZONAS.set(f.id, f.time_zone);
      } catch { /* sin red: Madrid, y se pregunta la próxima vez */ }
    })();
    for (const id of faltan) ZONAS_PIDIENDO.set(id, consulta);
    consulta.then(() => { for (const id of faltan) ZONAS_PIDIENDO.delete(id); });
  }
  // Lo que ya se está pidiendo (otra lista de la misma pantalla), se espera.
  await Promise.all([...new Set(ids.map((id) => ZONAS_PIDIENDO.get(id)).filter(Boolean))]);
  return (fila) => ZONAS.get(fila?.business_id) || (KZ ? KZ.de(fila) : undefined);
}
// «−20 %» / «−20%», como la app (`Formatters.discountPercent`).
const descuento = (v) => `−${(Number(v) / 100).toLocaleString(LOC, { style: 'percent', maximumFractionDigits: 2 }).replace(/\u202f/g, '\u00a0')}`;
function beneficio(d, precio, moneda) {
  if (d?.type === 'percent') return descuento(d.value);
  if (d?.type === 'fixed') return money(Math.round(Number(d.value) * 100), moneda);
  if (d?.type === '2x1') return '2x1';
  if (d?.type === 'free') return t('Gratis');
  // «Otro»: la app y el panel lo guardan en value.
  if (d?.type === 'other' && d.value) return String(d.value);
  if (d?.label) return d.label;
  if (precio === 0) return t('Gratis');
  return precio != null ? money(precio, moneda) : '';
}
const pre = I18N.web('', '/en');
// Los precios del plan y la prueba de 30 días: con el interruptor de la web
// (`PRECIOS` en functions/_lib/chrome.js), que deja `data-precios` en la
// cabecera de esta página al generarla (build_site.py).
const PRECIOS_WEB = Boolean(document.querySelector('header.top[data-precios]'));
/** Debajo de cada enlace a los textos legales, en ca, gl, eu, fr, de e it.
 * Con el idioma encendido en la web pública (`data-idiomas`), `I18N.web`
 * abre su traducción informativa y la línea lo dice (P15 · A-116, igual que
 * la app); si no, se abren en español o en inglés, como antes. */
const notaLegal = () => {
  if (!NUEVO) return '';
  const propia = (document.querySelector('header.top[data-idiomas]')?.dataset.idiomas || '').split(/\s+/).includes(LANG);
  const txt = propia
    ? 'Los textos legales en otros idiomas son una traducción informativa: si hay diferencias, vale la versión en español.'
    : (PUB_EN ? 'Los textos legales están en inglés.' : 'Los textos legales están en español.');
  return `<p class="muted nota-legal">${esc(t(txt))}</p>`;
};

// ── Avisos y errores, en cristiano ────────────────────────────────────────
/** El aviso de abajo. Los de error, como los de la app (P3 de §4zzz-revfinal,
 * `assets/aviso-error.js`): con los colores del aviso normal, el icono de su
 * tipo y 4 s, igual que los demás. */
function toast(msg, malo = false) {
  const el = $('#toast');
  if (malo && window.KL_AVISO) el.innerHTML = `${window.KL_AVISO.icono(msg)}<span>${esc(msg)}</span>`;
  else el.textContent = msg;
  el.className = `toast${malo ? ' bad' : ''}`;
  el.classList.remove('mov-sale');
  clearTimeout(movOcultaAviso.t);
  el.hidden = false;
  anunciaAviso(el);
  clearTimeout(toast.t);
  toast.t = setTimeout(() => movOcultaAviso(el), window.KL_AVISO?.DURA || 4000);
}

/** El lector lee el aviso por `#anuncio`, que está siempre (§4zzz-revfinal):
 * `#toast` salía quitando `hidden` a la vez que cambiaba su texto y algunos
 * lectores no lo leían. Después de un momento, ya traducido. */
function anunciaAviso(el) {
  const a = document.getElementById('anuncio');
  if (!a) return;
  a.textContent = '';
  setTimeout(() => {
    const txt = (el.querySelector('span') || el).textContent.replace(/\s+/g, ' ').trim();
    if (!el.hidden) a.textContent = txt;
  }, 60);
}

/** Un aviso con «Deshacer» (como el de la app al quitar un favorito). */
function toastDeshacer(msg, alDeshacer) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span> <button type="button" class="toast-accion">${esc(t('Deshacer'))}</button>`;
  el.className = 'toast';
  clearTimeout(movOcultaAviso.t);
  el.hidden = false;
  clearTimeout(toast.t);
  anunciaAviso(el);
  el.querySelector('button').onclick = () => { movOcultaAviso(el); alDeshacer(); };
  toast.t = setTimeout(() => movOcultaAviso(el), window.KL_AVISO?.DURA_BOTON || 6000);
}

/** Lo que devuelve la base, contado para quien usa la app, no para quien la
 * programa. Lo que no se conoce no se enseña crudo. */
const ERRORES = {
  'Invalid login credentials': 'El correo o la contraseña no coinciden.',
  'Email not confirmed': 'Todavía no has confirmado tu correo. Mira tu bandeja de entrada (y el spam).',
  'User already registered': 'Ya hay una cuenta con ese correo. Prueba a entrar.',
  'Password should be at least': 'La contraseña tiene que tener al menos 8 caracteres.',
  'rate limit': 'Demasiados intentos seguidos. Espera un minuto y vuelve a probar.',
  not_authenticated: 'Tienes que entrar en tu cuenta.',
  reauth_required: 'Por seguridad, vuelve a confirmar que eres tú.',
  owns_business: 'Eres propietario de un negocio: dalo de baja o traspásalo antes de eliminar la cuenta.',
  image_not_allowed: 'Esa foto no se puede usar. Súbela desde Klendar.',
  offensive_name: 'Ese nombre no está permitido: no puede tener insultos ni palabras malsonantes. Elige otro.',
  offer_not_found: 'Esta publicación ya no está.',
  // Un evento sin reserva o una oferta «Sin código» (§4zzz-sincodigo).
  not_redeemable: 'Esta publicación no lleva código.',
  // «No vienen los demás» (P05, A-149).
  not_partly_in: 'Ya no se pueden soltar: han entrado todos o ha pasado el plazo.',
  offer_not_active: 'Esta oferta ya no está activa.',
  not_started: 'Esta oferta todavía no ha empezado.',
  outside_window: 'Esta oferta ya ha terminado.',
  already_redeemed: 'Ya has canjeado esta oferta.',
  // Del equipo del negocio: sus códigos no se validan allí (revisión de códigos, 15-11).
  team_member: 'Eres del equipo de este negocio: tus códigos no se pueden validar aquí.',
  // Ni a la lista de espera de lo suyo (revisión de reservas, 16-11).
  waitlist_team: 'Eres del equipo de este negocio: no puedes apuntarte a su lista de espera.',
  // Dos avisos sin coger plaza, si la base lo dice al apuntarse (otra pestaña): como la app (revisión general 3).
  waitlist_exhausted: 'Te avisamos dos veces y no llegaste a coger plaza, así que ya no estás en la lista de espera.',
  // «Avísame» cuando abran las reservas (20261284200000).
  opening_team: 'Eres del equipo de este negocio: no puedes pedir aviso de lo suyo.',
  opening_not_pending: 'Las reservas ya han abierto.',
  opening_alerts_limit: 'Tienes muchos avisos pedidos. Quita alguno para pedir otro.',
  opening_off: 'Las reservas ya han abierto.',
  sold_out: 'Se ha agotado: no quedan plazas.',
  not_enough_seats: 'Ya no quedan tantas plazas. Prueba con menos.',
  rate_limited: 'Demasiados intentos. Espera un momento.',
  not_enough_stamps: 'Todavía te faltan sellos para el premio.',
  // «No vino» (EIPD PA-18, migración 20261298900050 de la app).
  no_show_blocked: 'No puedes reservar durante unos días: no fuiste a varias reservas sin anularlas.',
  already_asked: 'Ya lo has pedido.',
  // Sin fecha de nacimiento o con menos de 18 (Edad 18, Avisos7 M1): el texto de la app (errorAdultRequired).
  adult_required: 'Para esto hace falta tener 18 años y la fecha de nacimiento en tu perfil. Si los tienes, ponla en Editar perfil y vuelve a intentarlo.',
};
/** Un error de acceso (entrar, registrarse, códigos) dicho como en la app. */
const errAuth = (error) => apuntaAviso(error?.message || error, window.KL_AUTH_ERROR(error, LANG));
/** Apunta de qué tipo es el error (para el icono del aviso; P3 de §4zzz-revfinal). */
function apuntaAviso(crudo, texto) { return window.KL_AVISO ? window.KL_AVISO.apunta(String(crudo || ''), texto) : texto; }

/** La comprobación anti-robots antes de pedir nada a Supabase Auth
 * (`KL_CAPTCHA`, en assets/auth-errors.js). Sin clave en el entorno no hace
 * nada. Devuelve `{ token }` o `{ error }` para enseñarlo como los demás. */
async function sinRobots() {
  try { return { token: await window.KL_CAPTCHA?.() }; } catch (e) { return { error: e }; }
}
/** El hueco del recuadro de Turnstile, justo encima del botón principal: si
 * Cloudflare pide marcarlo, sale ahí y no fijo abajo de la página (Iván,
 * 18-11). Vacío no ocupa nada (`position:absolute`, ni el `gap` del
 * formulario); al cambiar de vista se quita solo. Igual que `KL_CAPTCHA.HUECO`. */
const HUECO_CAPTCHA = '<div class="kl-captcha-sitio" style="position:absolute"></div>';
/** Turnstile, por adelantado (después de pintar el formulario con su hueco):
 * al pulsar, el token suele estar ya listo. */
const preCaptcha = (raiz) => window.KL_CAPTCHA?.pre?.(raiz?.querySelector('.kl-captcha-sitio') || undefined);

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
function amable(msg) { return apuntaAviso(msg, amable0(msg)); }
function amable0(msg) {
  const m = String(msg || '');
  for (const [k, v] of Object.entries(ERRORES)) {
    if (m === k || m.includes(k)) return t(v);
  }
  const familia = familiaError(m);
  if (familia) return t(familia);
  return t('Algo no ha ido bien. Si vuelve a pasar, escríbenos a info@klendar.app.');
}

/** Llama a una función de la base y lanza con un mensaje entendible. */
async function llamar(fn, args = {}) {
  let res;
  try {
    res = await sb.rpc(fn, args);
  } catch (e) {
    throw new Error(amable(e.message));
  }
  // `datos`: lo demás que manda la base con el error (p. ej. de qué negocio
  // es una exclusiva), para las pantallas que lo cuentan con nombre.
  const falla = (clave, datos = null) => Object.assign(new Error(amable(clave)), { clave: String(clave || ''), datos });
  // Cortada por el tope de 25 s (`KL_FETCH_CON_TOPE`): supabase-js lo dice en
  // `details`, y el `message` puede llegar vacío según el navegador.
  if (res.error && /Request was aborted/.test(res.error.details || '')) throw falla('timed out');
  // Suspendida hasta una fecha, cerrada o «sin denuncias» hasta una fecha
  // (P03 · A-27): la base pone el fin en `details`. Sin P03, como antes.
  const conFecha = res.error && sancionConFecha(res.error.message, res.error.details);
  if (conFecha) throw Object.assign(new Error(apuntaAviso(res.error.message, conFecha)), { clave: String(res.error.message), datos: { until: res.error.details } });
  // Un 5xx sin texto útil (la base o la red de Supabase caídas).
  if (res.error) throw falla(res.error.message || (res.status >= 500 ? 'server_error' : ''));
  const d = res.data;
  if (d && typeof d === 'object' && !Array.isArray(d) && d.ok === false) throw falla(d.error, d);
  return d;
}

/** «Hasta el 21 de diciembre a las 20:30» (hora de Madrid). */
function sancionCuando(iso) {
  return {
    dia: fecha(iso, { day: 'numeric', month: 'long', year: 'numeric' }),
    hora: fecha(iso, { hour: '2-digit', minute: '2-digit' }),
  };
}
/** El error de una cuenta suspendida, cerrada o «sin denuncias», con su
 * fecha (P03); null si no lo es o no trae fecha (base sin P03). */
function sancionConFecha(msg, detalle) {
  const m = String(msg || '');
  const d = String(detalle || '');
  if (m.includes('account_suspended') && d === 'ban') {
    return t('Tu cuenta está cerrada: ya no puedes reservar, canjear, publicar, reseñar ni denunciar. Si crees que es un error, escribe a info@klendar.app.');
  }
  if (!/^\d{4}-\d{2}-\d{2}T/.test(d)) return null;
  const { dia, hora } = sancionCuando(d);
  if (m.includes('account_suspended')) {
    return t('Tu cuenta está suspendida hasta el {fecha} a las {hora}: hasta entonces no puedes reservar, canjear, publicar, reseñar ni denunciar. Lo que ya tenías reservado sigue en pie.')
      .replace('{fecha}', dia).replace('{hora}', hora);
  }
  if (m.includes('reports_blocked')) {
    return t('No tramitamos denuncias desde tu cuenta hasta el {fecha} a las {hora}. Lo ilegal y grave puedes denunciarlo sin cuenta desde klendar.app.')
      .replace('{fecha}', dia).replace('{hora}', hora);
  }
  return null;
}

/** El mismo patrón de correo que la app (AuthForm.email). */
const CORREO_OK = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;

// ── Sesión ────────────────────────────────────────────────────────────────
let YO = null;
/** Se llegó por el enlace de «¿Has olvidado la contraseña?»: la contraseña
 * nueva no pide la vieja (el enlace ya demuestra que eres tú). */
let RECUPERANDO = false;
async function sesion() {
  await ENLACE;
  const { data } = await sb.auth.getSession();
  YO = data.session?.user || null;
  return YO;
}
/** «Cerrar sesión» pulsado aquí (lo de después lo pinta él). */
let SALIENDO = false;
/** Sale en este navegador sin que se pinte «Tu cuenta» encima de lo que viene
 * después («Tu cuenta se ha eliminado», «Klendar es para mayores de 18»…). */
async function saleSinPintar() {
  SALIENDO = true;
  try { await sb.auth.signOut({ scope: 'local' }); } catch { /* sin red o la cuenta ya no existe */ } finally { SALIENDO = false; }
}
/** Borra la cookie `klendar_18` (la respuesta a «¿Tienes 18 años o más?»). */
function borraCookieEdad() {
  try {
    document.cookie = `klendar_18=; Max-Age=0; Path=/; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
  } catch { /* sin cookies */ }
}
sb.auth.onAuthStateChange((ev, s) => {
  const antes = YO?.id || null;
  YO = s?.user || null;
  // Entra otra cuenta sin haber salido (otro acceso en esta pestaña): nada
  // de la anterior se queda, ni en el navegador ni en lo pintado (Iván, 2-12).
  if (ev === 'SIGNED_IN' && antes && YO && antes !== YO.id) {
    window.KL_YO?.olvida?.();
    location.reload();
    return;
  }
  // «Sigue usándola»: la base lo apunta como mucho una vez por hora (así no
  // le llega «vuelve, tu barrio se mueve» a quien entra a diario).
  if (s && (ev === 'INITIAL_SESSION' || ev === 'SIGNED_IN')) sb.rpc('mark_seen').then(() => {}, () => {});
  // El idioma de tu cuenta manda (como en la app): si la app o «Ajustes»
  // lo cambiaron, «Tu cuenta» se pone en ese al entrar. «El del móvil o el
  // navegador» (sin idioma en la cuenta) no cambia nada.
  if (s && (ev === 'INITIAL_SESSION' || ev === 'SIGNED_IN')) {
    sb.from('profiles').select('locale').eq('id', s.user.id).maybeSingle().then(({ data }) => {
      const l = klIdioma(data?.locale);
      // A-39 (11-12): sin idioma en la cuenta (el primer acceso con Google o
      // Apple) o con «El del navegador», se guarda el que se ve, como la app
      // con «Sistema»: si no, las notificaciones y los correos llegaban en
      // español.
      let auto = false;
      try { auto = localStorage.getItem('klendar_lang_auto') === '1'; } catch { /* sin almacenamiento */ }
      if (data && (!l || (auto && l !== LANG))) {
        sb.from('profiles').update({ locale: LANG }).eq('id', s.user.id).then(() => {}, () => {});
        sb.auth.updateUser({ data: { locale: LANG } }).then(() => {}, () => {});
        return;
      }
      if (!l || auto) return;
      let antes = null;
      try { antes = localStorage.getItem('klendar_lang'); localStorage.setItem('klendar_lang', l); } catch { /* sin almacenamiento */ }
      if (l !== LANG && antes !== l) {
        const u = new URL(location.href);
        u.searchParams.delete('lang');
        if (u.href === location.href) location.reload(); else location.replace(u.href);
      }
    }, () => {});
  }
  // La cabecera (Entrar ↔ tu inicial), sin esperar a cambiar de página.
  if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT' || ev === 'USER_UPDATED') setTimeout(() => window.KL_CABECERA?.(), 0);
  // El enlace de «he olvidado la contraseña» abre sesión y trae aquí: pase lo
  // que pase con la dirección de vuelta, a poner la contraseña nueva.
  if (ev === 'PASSWORD_RECOVERY') { RECUPERANDO = true; irA('nueva-clave'); }
  // Los códigos que el panel guardó sin conexión eran de esta sesión.
  if (ev === 'SIGNED_OUT') {
    // Todo lo de la persona en este navegador (assets/cabecera-yo.js,
    // `olvida`): los códigos y colas sin conexión, el negocio del panel, tus
    // gustos, las búsquedas, lo que ibas a hacer… (Iván, 2-12). Lo validado
    // sin conexión que no se ha mandado, antes, aparte (revisión 3-12, A59).
    window.KL_YO?.aparcaColas?.();
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('klendar.cola.') || k.startsWith('klendar.codigos.'))) localStorage.removeItem(k);
      }
      localStorage.removeItem('klendar.biz');
      localStorage.removeItem('klendar.gustos');
      // El enlace de un RRPP recordado (assets/cuenta/rrpp.js) era de esta
      // persona, como en la app (`promoter_link`).
      localStorage.removeItem('klendar.rp');
    } catch { /* sin permisos */ }
    window.KL_YO?.olvida?.();
    // La cookie de la edad la pone la cuenta mientras hay sesión: al salir,
    // fuera, para que en este navegador no siga valiendo la de la cuenta
    // (política de cookies, RF22).
    borraCookieEdad();
    // Sin pulsar «Cerrar sesión» (caducó, o se salió en otra pestaña): lo
    // pintado era de la persona; se vuelve al principio, sin cuenta.
    if (!SALIENDO) vuelve('');
  }
});

function exigeSesion(ruta, { alta = false } = {}) {
  if (YO) return true;
  // Por si se entra por un camino que no lleva `?siguiente=` (el botón del
  // correo abre otra pestaña en /cuenta, el alta…): ver `tomaVuelta`.
  guardaVuelta(`cuenta:${ruta}`);
  // `alta`: quien llega por el QR o el enlace de un RRPP casi nunca tiene
  // cuenta: «Crea tu cuenta» (un paso, con «¿Ya tienes cuenta? Entra») y vuelve aquí
  // (flujo RRPP, 10-12; como la app).
  irA(`${alta ? 'registro' : 'entrar'}?siguiente=${encodeURIComponent(ruta)}`);
  return false;
}

// ── Volver al enlace después de entrar ─────────────────────────────────────
// Iván (11-11) entró desde un enlace de amigo, inició sesión en la web y no le
// salió nada. Adónde volver se guarda al pedir entrar (`exigeSesion`, y
// «Entrar» de la cabecera en una página de enlace: assets/cabecera-yo.js) y
// se usa al entrar, sea cual sea el camino. 20 minutos como mucho y una vez.
const VUELTA = 'klendar.vuelta';
const RUTA_VUELTA = /^[a-z0-9-]{1,30}(\/[A-Za-z0-9_-]{1,64}){0,2}(\?[A-Za-z0-9_=&%.-]{0,200})?$/;
const WEB_VUELTA = /^\/(?:(?:en|ca|gl|eu|fr|de|it)\/)?(o|rp|r|v|m|c|coleccion|collection|col-leccio|bilduma|sammlung|raccolta)\/[A-Za-z0-9_-]{1,80}$/;
function guardaVuelta(v) {
  try { localStorage.setItem(VUELTA, JSON.stringify({ r: v, t: Date.now() })); } catch { /* sin almacenamiento */ }
}
/** 'cuenta:<ruta>', 'web:<dirección>' o ''. La borra al leerla. */
function tomaVuelta() {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(VUELTA) || 'null'); localStorage.removeItem(VUELTA); } catch { return ''; }
  if (!v || typeof v.r !== 'string' || !(Date.now() - Number(v.t) < 20 * 60e3)) return '';
  if (v.r.startsWith('cuenta:') && RUTA_VUELTA.test(v.r.slice(7)) && !/^(entrar|registro|codigo-correo|movil|ultimo-paso)([/?]|$)/.test(v.r.slice(7))) return v.r;
  if (v.r.startsWith('web:') && WEB_VUELTA.test(v.r.slice(4))) return v.r;
  return '';
}

// ── Acciones que llegan por enlace ────────────────────────────────────────
// Las rutas que hacen algo (guardar, seguir, «Voy», lista de espera, sacar un
// código o reservar plazas) solo actúan solas si vienen de un botón de esta
// web: la ficha pública y la propia cuenta dejan una marca en sessionStorage
// al pulsarlo (assets/cabecera.js). Un enlace abierto desde fuera (un chat,
// otra web, `/cuenta/entrar?siguiente=…`) no la trae: primero se dice qué va a
// pasar y se pide confirmar, como en /r/.
const INTENCION = 'klendar.intencion';
function marcaIntencion(ruta) {
  try { sessionStorage.setItem(INTENCION, JSON.stringify({ r: ruta, t: Date.now() })); } catch { /* sin almacenamiento */ }
}
/** ¿Se pulsó en esta web el botón de esta ruta hace poco? Se gasta al mirarla. */
function hayIntencion(ruta) {
  try {
    const m = JSON.parse(sessionStorage.getItem(INTENCION) || 'null');
    if (!m || m.r !== ruta) return false;
    sessionStorage.removeItem(INTENCION);
    return Date.now() - m.t < 15 * 60 * 1000;
  } catch { return false; }
}
/** Con marca, sigue sin preguntar; sin ella, pinta qué va a pasar y espera
 * al botón. Cancelar vuelve a la ficha (y la promesa se queda sin cumplir). */
async function confirmaEnlace(ruta, { titulo, que, texto, boton, volver, siempre = false }) {
  // `siempre`: lo que se pierde (salir de la lista de espera) se pregunta
  // también con marca, como la app (P9, 26-11; revisión general 3, P-2).
  if (hayIntencion(ruta) && !siempre) return true;
  return new Promise((sigue) => {
    pinta(`
      <div class="ticket">
        <h1>${esc(titulo)}</h1>
        ${que ? `<p><b>${esc(que)}</b></p>` : ''}
        ${texto ? `<p class="muted">${esc(texto)}</p>` : ''}
        <p class="acciones">
          <button type="button" class="pill accent" id="confirmaEnlace">${esc(boton)}</button>
          <a class="pill" href="${esc(volver)}">${esc(t('Cancelar'))}</a>
        </p>
      </div>`);
    I18N.translate(view);
    $('#confirmaEnlace').addEventListener('click', () => sigue(true), { once: true });
  });
}
/** El título (y el local) de una publicación para la pantalla de confirmar.
 * `rp`: el código del enlace de un RRPP (una de RRPP solo se abre con él). */
async function queOferta(id, rp = '') {
  try {
    const fila = await llamar('offer_detail', { p_id: id, p_rp: rp || null });
    const o = Array.isArray(fila) ? fila[0] : fila;
    return o ? [o.title, o.business_name].filter(Boolean).join(' · ') : '';
  } catch { return ''; }
}

// ── Entrar con Google ─────────────────────────────────────────────────────
// Solo se ofrece si el proyecto de Supabase tiene Google activo (en dev no
// lo está): un botón que no funciona es peor que ninguno.
/** Qué formas de entrar tiene activas el proyecto (Google, Apple, SMS). Se
 * pregunta una vez. Así un botón solo aparece cuando de verdad funciona, y el
 * día que se active en Supabase sale solo, sin tocar la web. */
let PROVEEDORES = null;
async function proveedores() {
  if (PROVEEDORES === null) {
    try {
      const r = await fetch(`${window.KLENDAR_ENV.url}/auth/v1/settings`, { headers: { apikey: window.KLENDAR_ENV.key } });
      PROVEEDORES = r.ok ? ((await r.json()).external || {}) : {};
    } catch { PROVEEDORES = {}; }
  }
  return PROVEEDORES;
}
const LOGO_GOOGLE = '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
const LOGO_APPLE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M16.37 12.6c-.02-2.2 1.8-3.26 1.88-3.31-1.03-1.5-2.62-1.7-3.18-1.73-1.35-.14-2.64.8-3.33.8-.69 0-1.74-.78-2.87-.76-1.47.02-2.83.86-3.59 2.18-1.54 2.66-.39 6.6 1.1 8.76.73 1.06 1.6 2.24 2.74 2.2 1.1-.04 1.51-.71 2.84-.71 1.32 0 1.7.71 2.86.69 1.18-.02 1.93-1.08 2.65-2.14.84-1.22 1.18-2.41 1.2-2.47-.03-.01-2.3-.88-2.3-3.51zM14.2 6.13c.6-.73 1.01-1.75.9-2.76-.87.04-1.92.58-2.54 1.31-.56.64-1.05 1.67-.92 2.66.97.08 1.96-.49 2.56-1.21z"/></svg>';

/** «Continuar con Apple» en la web: apagado hasta que la web guarde el código
 * de Apple para revocar el acceso (como la app). Legal RF21, 2026-10-28. */
const APPLE_EN_LA_WEB = false;

/** Pinta en `#google` las otras formas de entrar que estén activas (Google,
 * Apple, teléfono). `siguiente` es la ruta a la que volver; `destino`, la
 * página de vuelta (el panel, por ejemplo). Las mismas que la app. */
async function botonGoogle(siguiente, destino = '/cuenta') {
  const hueco = $('#google');
  if (!hueco) return;
  const ext = await proveedores();
  const botones = [];
  // Como la app: el teléfono antes que Google y Apple.
  if (ext.phone) botones.push(`<a class="pill google" href="/cuenta/movil${siguiente ? `?siguiente=${encodeURIComponent(siguiente)}` : ''}${destino !== '/cuenta' ? `${siguiente ? '&' : '?'}destino=${encodeURIComponent(destino)}` : ''}">${esc(t('Entrar con el teléfono'))}</a>`);
  if (ext.google) botones.push(`<button class="pill google" type="button" data-prov="google">${LOGO_GOOGLE} ${esc(t('Continuar con Google'))}</button>`);
  // Apple, solo en la app de iOS por ahora: la web aún no guarda el código
  // que hace falta para retirar el acceso de Klendar al eliminar la cuenta
  // (App Store 5.1.1(v); la app lo manda a la función `apple-token`). Quien
  // creó su cuenta con Apple en el iPhone entra aquí con su correo.
  if (ext.apple && APPLE_EN_LA_WEB) botones.push(`<button class="pill google" type="button" data-prov="apple">${LOGO_APPLE} ${esc(t('Continuar con Apple'))}</button>`);
  if (!botones.length) return;
  hueco.innerHTML = `<div class="acciones">${botones.join('')}</div>
    <p class="muted" style="font-size:13px">${esc(t('Si es tu primera vez, se crea tu cuenta y te pediremos tu fecha de nacimiento y que aceptes los términos.'))}</p>`;
  $$('[data-prov]', hueco).forEach((b) => {
    b.onclick = async () => {
      const vuelta = new URL(destino, location.origin);
      if (siguiente) vuelta.searchParams.set('siguiente', siguiente);
      const { error } = await sb.auth.signInWithOAuth({ provider: b.dataset.prov, options: { redirectTo: vuelta.toString() } });
      if (error) toast(errAuth(error), true);
    };
  });
}

// ── Un último paso: términos y edad ───────────────────────────────────────
// Quien entra con Google no pasa por el alta: sin esto no constaba que
// aceptase los términos ni sabíamos si tiene 18 años. Se pregunta una vez.
// Y si aceptó una versión anterior a la vigente, se le vuelve a pedir
// («Hemos actualizado los términos y la privacidad»).
// La versión vigente la decide la base (`app_config.terms`, `my_consents`
// → `terms_current` / `terms_outdated`), que además guarda siempre esa al
// registrarse o aceptar. Esta constante es solo el respaldo que se manda.
const TERMINOS_VERSION = '2026-09-29';
// `nombre`: falta el nombre y no ha dicho «Ahora no» (se pregunta «¿Cómo te
// llamas?», como en la app); `alta`: aún se está creando la cuenta (sin
// términos o sin fecha), y entonces el nombre es obligatorio.
const SIN_PASOS = { id: null, ok: true, fecha: true, nueva: false, vigente: null, nombre: false, alta: false };
let CONSENTIMIENTO = { ...SIN_PASOS };
// P04 · A-33: se vuelve a pedir al cambiar de pantalla si ha pasado más de
// un minuto y al volver a la pestaña. Antes solo al entrar: unos términos
// nuevos que entraban en vigor con la pestaña abierta no se pedían hasta
// recargar. (La base no bloquea reservar ni canjear por esto: decidido en P8a.)
const CONSENTIMIENTO_MS = 60e3;
async function faltaConsentimiento() {
  if (!YO) return false;
  const caducado = CONSENTIMIENTO.id === YO.id && Date.now() - (CONSENTIMIENTO.at || 0) > CONSENTIMIENTO_MS;
  if (CONSENTIMIENTO.id !== YO.id || caducado) {
    try {
      const c = await llamar('my_consents', {});
      if (!c) {
        // La cuenta ya no existe (borrada desde otro sitio): se sale sin más.
        await sb.auth.signOut({ scope: 'local' }).catch(() => {});
        YO = null;
        return false;
      }
      // «Qué cambia» en el idioma de la pantalla (P04 · A-34; sin la
      // migración, el del perfil).
      const todos = c.terms_changes_all && typeof c.terms_changes_all === 'object' ? c.terms_changes_all : {};
      const enSuIdioma = (typeof todos[LANG] === 'string' && todos[LANG].trim()) || '';
      CONSENTIMIENTO = {
        id: YO.id,
        at: Date.now(),
        // La próxima versión anunciada, antes de su fecha (aviso suave).
        proxima: c.terms_next && typeof c.terms_next === 'object' && c.terms_next.version ? c.terms_next : null,
        ok: Boolean(c.terms_accepted_at) && c.terms_outdated !== true,
        fecha: c.has_birth_date !== false,
        // Cuenta de antes del 11-12 sin fecha: el día en que se borrará si no
        // la pone (Avisos7 · M1, `birth_date_deadline`). Sin la migración, o
        // si ya la tiene o no le toca (tiene un negocio), no llega: null.
        plazo: c.has_birth_date === false && typeof c.birth_date_deadline === 'string' ? c.birth_date_deadline : null,
        // Ya los aceptó una vez: lo que falta es aceptar la versión nueva.
        nueva: Boolean(c.terms_accepted_at) && c.terms_outdated === true,
        vigente: c.terms_current || null,
        // Qué cambia en la versión vigente (TANDA 2; sin resumen, null).
        cambios: enSuIdioma || (typeof c.terms_changes === 'string' && c.terms_changes.trim()) || null,
        // Sin nombre (entró con un código, o Apple no lo dio): «¿Cómo te llamas?».
        nombre: c.has_display_name === false && !c.name_asked_at,
        alta: !c.terms_accepted_at || c.has_birth_date === false,
        // Una cuenta de más de un día (A-175: «¿Cómo te llamas?» con «Ahora
        // no»; «Eliminar» pasa por «Confirma que eres tú»). Sin la migración
        // de P02 no llega: como antes.
        antigua: Boolean(c.account_created_at) && Date.now() - new Date(c.account_created_at).getTime() > 864e5,
      };
    } catch {
      // Al volver a comprobarla (P04) sin red: lo que ya se sabía sigue, y se
      // prueba otra vez en un minuto.
      if (caducado) {
        CONSENTIMIENTO = { ...CONSENTIMIENTO, at: Date.now() };
        return !CONSENTIMIENTO.ok || !CONSENTIMIENTO.fecha || CONSENTIMIENTO.nombre;
      }
      // Sin red o un error (A-07): una cuenta que este navegador ya vio
      // completa sigue; otra, no pasa (podría ser un alta a medias sin fecha
      // de nacimiento): «No hemos podido comprobar tu cuenta». Sin `id`, se
      // vuelve a probar en la siguiente pantalla.
      let completa = false;
      try { completa = localStorage.getItem('klendar_cuenta_completa') === YO.id; } catch { /* sin almacenamiento */ }
      if (completa) CONSENTIMIENTO = { ...SIN_PASOS, id: YO.id };
      else return !!(CONSENTIMIENTO = { ...SIN_PASOS, ok: false, error: true });
    }
  }
  const falta = !CONSENTIMIENTO.ok || !CONSENTIMIENTO.fecha || CONSENTIMIENTO.nombre;
  if (!falta) {
    try { localStorage.setItem('klendar_cuenta_completa', YO.id); } catch { /* sin almacenamiento */ }
  }
  // Sin fecha de nacimiento tampoco: quien entra con un código por correo
  // acepta los términos al continuar, pero la edad mínima (18) hay que
  // comprobarla igual (como en la app).
  return falta;
}

// Al volver a la pestaña (P04 · A-33): si mientras tanto han entrado en vigor
// unos términos nuevos, «Hemos actualizado los términos…» sale ya.
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !YO || rutaActual().partes[0] === 'ultimo-paso') return;
  CONSENTIMIENTO = { ...CONSENTIMIENTO, at: 0 };
  try { if (await faltaConsentimiento()) navegar(); } catch { /* sin red: en la siguiente pantalla */ }
});

// ── Rutas ─────────────────────────────────────────────────────────────────
const RUTAS = {};
/** El esqueleto de cada pantalla mientras carga (§4zzz-cargas, P3; los tipos,
 * assets/esqueleto.js). Una pantalla nueva: aquí también (lo mira
 * tools/esqueletos_check.py en el pre-push). `''` es el inicio. */
const ESQUELETO_DE = {
  tarjetas: ['', 'codigos', 'favoritos', 'planes', 'tarjetas', 'sellos', 'sorteos', 'series', 'pedidos', 'listo', 'cola', 'rrpp', 'guardar',
    'seguir', 'sugerencias'],
  lista: ['ayuda', 'alertas', 'amigos', 'invitaciones', 'sigues', 'equipos', 'artistas', 'grupos', 'invitar', 'no-fui', 'resenas', 'denuncias'],
  filas: ['avisos', 'notificaciones'],
  formulario: ['ajustes', 'alerta', 'avisame', 'avisame-palabra', 'bloquear', 'denunciar', 'entrar', 'codigo-correo', 'idioma',
    'movil', 'nueva-clave', 'opinar', 'pedir-local', 'perfil', 'preguntar', 'reclamar', 'recuperar', 'registro', 'tus-datos',
    'ultimo-paso', 'gustos', 'respuestas'],
  ficha: ['amigo', 'bono', 'codigo', 'encargar', 'encargo', 'momento', 'qr-cliente', 'recibo', 'regalo', 'reservar', 'serie',
    'sorteo', 'visita', 'voy', 'espera', 'escanear', 'entrada', 'rrpp-qr', 'puntos'],
  resumen: ['ahorro'],
};
function rutaActual() {
  const partes = sinBase(location.pathname).split('/').filter(Boolean);
  // `crudo`: la ruta tal cual, sin los fijos. Es lo que se manda en
  // `?siguiente=` y lo que compara «¿se ha pulsado este botón aquí?».
  const qs = location.search.slice(1).split('&').filter((p) => p && !FIJOS.includes(p.split('=')[0])).join('&');
  const crudo = partes.join('/') + (qs ? `?${qs}` : '');
  return { partes, params: new URLSearchParams(location.search), crudo };
}

/** Lo que sigue vivo mientras se ve una pantalla (vigilar si validan el
 * código, cuentas atrás…). Se apaga al cambiar de pantalla. */
let AL_SALIR = [];
const alSalir = (fn) => { AL_SALIR.push(fn); };
function apagaPantalla() {
  const lista = AL_SALIR;
  AL_SALIR = [];
  for (const fn of lista) { try { fn(); } catch { /* ya estaba apagado */ } }
}

// Las pantallas de una cosa concreta (`/cuenta/codigo/<id>`…) sin su id o
// con uno que no lo es (un enlace cortado o mal copiado): «Ese enlace no está
// completo», como «bloquear» o «voy». Antes pedían entrar con
// `?siguiente=codigo/undefined`, preguntaban «¿Conseguir tu código?» de nada
// o salía «Algo ha fallado» con un «Reintentar» que no arreglaba nada.
const CON_ID = new Set(['guardar', 'seguir', 'regalo', 'codigo', 'reservar', 'espera', 'recibo', 'bono', 'opinar', 'encargo',
  'encargar', 'preguntar', 'respuestas', 'reclamar', 'entrada']);
const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idIncompleto = (nombre, id) => (CON_ID.has(nombre) && !ES_UUID.test(id || '')) || (nombre === 'momento' && !id);
async function enlaceIncompleto() {
  pinta(pantallaVacia({ icono: 'link', titulo: t('Ese enlace no está completo.'), h: 'h1', botones: botonTuCuenta() }));
}

// El esqueleto que sale si una pantalla nueva tarda (ver navegar).
let esqueletoT = null;
async function navegar() {
  urlPintada = urlAhora();
  apagaPantalla();
  // La pestaña de la cabecera (assets/cabecera.js) mira la dirección.
  dispatchEvent(new Event('kl:ruta'));
  let pantallaNueva = false;
  // Todo dentro: un fallo al mirar la sesión o lo que le falta a la cuenta
  // también acaba en «Algo ha fallado» con «Reintentar» (17-12: fuera del
  // `try`, un error dejaba el «Cargando…» del principio para siempre).
  try {
    await sesion();
    // Un enlace del correo que no ha servido (caducado, ya usado…), aquí o en
    // el panel antes de mandar a entrar: se dice una vez.
    const aviso = window.KL_ENLACE.aviso(LANG);
    if (aviso) toast(aviso, true);
    // Vuelta de Google (o de un enlace de correo): «?siguiente=» dice adónde.
    const q = new URLSearchParams(location.search);
    if (YO && q.has('siguiente') && !rutaActual().partes.length) {
      tomaVuelta();
      ponRuta(q.get('siguiente') || '');
      urlPintada = urlAhora();
    } else if (YO && !rutaActual().partes.length && !destinoTrasEntrar()) {
      // Recién entrado por el botón del correo, el alta o el móvil, que traen
      // a /cuenta a secas: al enlace del que se venía.
      const v = tomaVuelta();
      if (v.startsWith('web:')) { location.replace(v.slice(4)); return; }
      if (v.startsWith('cuenta:')) { ponRuta(v.slice(7)); urlPintada = urlAhora(); }
    }
    let { partes, params, crudo } = rutaActual();
    if (partes[0] !== 'ultimo-paso' && await faltaConsentimiento()) {
      ({ partes, params, crudo } = { partes: ['ultimo-paso'], params: new URLSearchParams({ siguiente: crudo }), crudo });
    }
    let nombre = partes[0] || '';
    // Una dirección de «Tu cuenta» que no existe (A-175): antes salía el
    // inicio sin decir nada; ahora lo dice y la dirección pasa a /cuenta.
    if (nombre && !RUTAS[nombre]) {
      toast(t('Esa página de «Tu cuenta» no existe. Te llevamos al inicio.'), true);
      ponRuta('');
      urlPintada = urlAhora();
      nombre = '';
      partes = [];
    }
    const pagina = idIncompleto(nombre, partes[1]) ? enlaceIncompleto : RUTAS[nombre] || RUTAS[''];
    // Cambiar de vista (Lista ↔ Calendario) también es una pantalla nueva.
    const ruta = `${partes.join('/')}?${params?.get('vista') || ''}`;
    movNueva = ruta !== movRuta;
    pantallaNueva = movNueva;
    movRuta = ruta;
    window.scrollTo(0, 0);
    // Otra pantalla que tarda (Favoritos son 4 llamadas, Tus códigos 7): a
    // los 200 ms, su esqueleto en vez de la pantalla vieja quieta y tocable
    // (como la app; revisión del 3-11-2026, 3.6). Si la pantalla ya ha pintado
    // algo, no se toca.
    clearTimeout(esqueletoT);
    if (movNueva) {
      const antes = view.innerHTML;
      esqueletoT = setTimeout(() => {
        if (view.innerHTML !== antes) return;
        view.classList.remove('mov-entra');
        // `role="status"` sin `aria-busy`: con él, algunos lectores se callan
        // el «Cargando…» (§4zzz-cargas).
        // Con la forma de esta pantalla (P3 de §4zzz-cargas).
        view.innerHTML = window.KL_ESQUELETO(Object.keys(ESQUELETO_DE).find((x) => ESQUELETO_DE[x].includes(nombre)) || 'tarjetas', t('Cargando…'), false, true);
      }, 200);
    }
    await pagina(partes.slice(1), params, crudo);
  } catch (e) {
    console.error(e);
    clearTimeout(esqueletoT);
    // Si ya lo canjeaste, lo útil es llevarte a tus códigos, no a un error.
    const yaEsTuyo = /already_redeemed|max_per_user/.test(e.clave || '');
    // Del equipo del negocio o una primera visita que ya no toca: reintentar
    // no cambia nada (como la app).
    const sinReintentar = /^(team_member|first_visit_team|first_visit_only)$/.test(e.clave || '');
    view.innerHTML = pantallaVacia({
      icono: yaEsTuyo ? 'qr_code_2' : sinReintentar ? 'storefront' : 'refresh',
      titulo: t(yaEsTuyo ? 'Ya lo tienes' : 'Algo ha fallado'),
      // Un error del código (un script viejo o caído: TypeError…) no se
      // enseña tal cual: el texto de siempre.
      texto: (!(e instanceof TypeError || e instanceof ReferenceError || e instanceof SyntaxError) && e?.message) || amable(''),
      h: 'h1',
      botones: yaEsTuyo
        ? `<a class="pill accent" href="/cuenta/codigos">${esc(t('Tus códigos'))}</a>
           <a class="pill" href="/cuenta">${esc(t('Volver'))}</a>`
        : sinReintentar
        ? `<a class="pill" href="/cuenta">${esc(t('Volver'))}</a>`
        : `<button type="button" class="pill accent" id="reintentar">${esc(t('Reintentar'))}</button>
           <a class="pill" href="/cuenta">${esc(t('Volver'))}</a>`,
    });
    $('#reintentar')?.addEventListener('click', () => navegar());
    // Como la app (ErrorState): al volver la red o al volver a la pestaña, se
    // reintenta solo (antes había que pulsar «Reintentar»).
    if ($('#reintentar')) {
      const solo = () => { if (!document.hidden && $('#reintentar')) navegar(); };
      addEventListener('online', solo);
      document.addEventListener('visibilitychange', solo);
      alSalir(() => { removeEventListener('online', solo); document.removeEventListener('visibilitychange', solo); });
    }
  }
  clearTimeout(esqueletoT);
  I18N.translate(view);
  ponTitulo();
  if (pantallaNueva) anunciaPantalla();
}
/** Al llegar a otra pantalla, el lector dice su título (no la pantalla
 * entera: `#view` ya no es una región viva; con ella se leía todo cada vez
 * que algo cambiaba, también cada segundo de una cuenta atrás). */
function anunciaPantalla() {
  const a = document.getElementById('anuncio');
  if (!a) return;
  const h = view.querySelector('h1');
  const txt = (h ? h.textContent : document.title).replace(/\s+/g, ' ').trim();
  a.textContent = '';
  setTimeout(() => { a.textContent = txt; }, 60);
}
// Atrás y adelante. Un `#algo` de la misma pantalla («Saltar al contenido»)
// también pasa por aquí y no es otra pantalla.
let urlPintada = null;
addEventListener('popstate', () => { if (urlAhora() !== urlPintada) navegar(); });
// Los enlaces a otra pantalla de «Tu cuenta», sin recargar la página. Con Ctrl,
// en otra pestaña o el selector de idioma (que recarga a propósito), lo normal.
// Un enlace a la pantalla en la que ya estás la vuelve a pintar.
document.addEventListener('click', (ev) => {
  if (ev.defaultPrevented || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
  const a = ev.target instanceof Element ? ev.target.closest('a[href]') : null;
  if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || a.closest('[data-idioma]')) return;
  let u;
  try { u = new URL(a.href); } catch { return; }
  if (u.origin !== location.origin || u.hash || !/^\/cuenta(\/|$)/.test(u.pathname)) return;
  ev.preventDefault();
  irA(u.pathname + u.search, { repinta: true });
});

/** Pinta la pantalla. La primera vez que se pinta una ruta nueva, lo de
 * dentro entra escalonado (como al abrir una pantalla en la app); al
 * repintar la misma (tras guardar algo), quieta. */
let movRuta = null;
let movNueva = false;
const pinta = (html) => {
  clearTimeout(esqueletoT);
  view.innerHTML = html;
  ponTitulo();
  if (movNueva) { movNueva = false; movEntra(view); } else view.classList.remove('mov-entra');
};
/** Ir a otra ruta. Si ya estás en ella, el navegador no avisa del cambio:
 * se vuelve a pintar a mano (si no, al entrar se quedaba el formulario). */
const vuelve = (siguiente) => { irA(siguiente || '', { repinta: true }); };

/** Hay una sola pantalla de entrar para todo (también para el panel de
 * negocios): quien llega desde el panel trae `?destino=/panel/…` y vuelve
 * allí al entrar. Solo rutas propias. */
const destinoTrasEntrar = () => rutaInterna(new URLSearchParams(location.search).get('destino'));

/** Una dirección de vuelta (`?destino=`, `?volver=`) de esta misma web y sin
 * datos: `/panel` o `/cuenta`, como mucho una ruta (`/panel/validar`,
 * `/panel/publicaciones/<id>`, `/cuenta/ajustes`), `?lang=`/`?alta=` y los
 * parámetros de `VUELTA_PARAMS`, cada uno con su forma: el código de un QR
 * escaneado sin sesión, `?biz=`, «Crear a partir de esta», ampliar, el día
 * del calendario… (los mismos que deja pasar `rutaDeVuelta()` del panel).
 * Otra web, `//…`, tokens o correos: fuera. El `#` ya no lleva a ninguna
 * pantalla (el panel va sin él desde el 24-11, §4zzz-panellimpio): se quita.
 * '' = no hay a dónde volver. */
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
function rutaInterna(v) {
  const s = String(v || '');
  // `/panel`, `/panel/validar`, `/cuenta/ajustes`… y también las de antes del
  // 11-11, con barra (`/panel/`, `/cuenta/`: enlaces ya enviados), que vuelven sin ella.
  if (!/^\/(panel|cuenta)([/?#]|$)/.test(s)) return '';
  let u;
  try { u = new URL(s, location.origin); } catch { return ''; }
  const camino = u.pathname.replace(/\/+$/, '');
  if (u.origin !== location.origin || !/^\/(panel|cuenta)(\/[a-z0-9-]{1,30}(\/[A-Za-z0-9-]{1,40}){0,2})?$/.test(camino)) return '';
  const q = new URLSearchParams();
  for (const [k, re] of Object.entries(VUELTA_PARAMS)) {
    const x = u.searchParams.get(k);
    if (x && re.test(x)) q.set(k, x);
  }
  for (const k of ['lang', 'alta']) {
    const x = u.searchParams.get(k);
    if (x != null && /^[a-z0-9]{1,5}$/i.test(x)) q.set(k, x);
  }
  return `${camino}${q.toString() ? `?${q}` : ''}`;
}
const vieneDelPanel = () => /^\/panel([/?]|$)/.test(destinoTrasEntrar());
const trasEntrar = (siguiente) => {
  const d = destinoTrasEntrar();
  const v = tomaVuelta();
  if (d) { location.href = d; return; }
  // Sin `?siguiente=` (se entró desde la cabecera), adónde se iba.
  if (!siguiente && v.startsWith('web:')) { location.href = v.slice(4); return; }
  vuelve(siguiente || (v.startsWith('cuenta:') ? v.slice(7) : ''));
};

// ── Inicio ────────────────────────────────────────────────────────────────
/** Un icono de Material Symbols: los mismos que la app. */
const ic = (nombre) => `<span class="ms" aria-hidden="true">${nombre}</span>`;

/** Pantalla vacía o de error que ocupa la página (docs/GLOSARIO.md de la
 * app, «Aspecto»): icono, título (encabezado), texto y botones, todo
 * centrado (`.vacio` en site.css). `botones`: HTML de `.pill` (el principal,
 * `accent`), uno debajo de otro y del ancho del más largo. Los textos llegan
 * ya traducidos. Dentro de una lista o una sección con más cosas, `.empty`. */
/** El botón de salida de una página que no se puede enseñar. */
const botonTuCuenta = () => `<a class="pill accent" href="/cuenta">${esc(t('Tu cuenta'))}</a>`;

const pantallaVacia = ({ icono = '', titulo, texto = '', botones = '', h = 'h2' }) => `
  <section class="vacio">
    ${icono ? `<span class="vacio-ic">${ic(icono)}</span>` : ''}
    <${h}>${esc(titulo)}</${h}>
    ${texto ? `<p>${esc(texto)}</p>` : ''}
    ${botones ? `<div class="vacio-botones">${botones}</div>` : ''}
  </section>`;

/** El menú ⋮ (como la app): lo que se usa poco, sin competir con lo demás.
 * `opciones`: [{ texto, attrs (data-… del botón), peligro }]. Es un
 * `<details>` (estilos en public.css); se cierra al tocar fuera, al elegir
 * una opción o con Escape. */
const SVG_MAS = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>';
const menuMas = (opciones, etiqueta = t('Más opciones')) => `<details class="mas-menu">
    <summary aria-label="${esc(etiqueta)}" title="${esc(etiqueta)}">${SVG_MAS}</summary>
    <div class="mas-lista">${opciones.map((o) => `<button type="button"${o.peligro ? ' class="mas-peligro"' : ''} ${o.attrs || ''}>${esc(o.texto)}</button>`).join('')}</div>
  </details>`;
document.addEventListener('click', (ev) => {
  for (const d of $$('details.mas-menu[open]')) {
    if (!d.contains(ev.target) || ev.target.closest('.mas-lista button, .mas-lista a')) d.open = false;
  }
});
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape') return;
  const d = $('details.mas-menu[open]');
  if (d) { d.open = false; d.querySelector('summary').focus(); }
});

/** Una fila de lista como las de la app: icono, título, detalle y flecha. */
const fila = ({ href, icono, titulo, detalle, fuera = false, id = '' }) => `
  <a class="fila" href="${esc(href)}"${fuera ? ' target="_blank" rel="noopener"' : ''}${id ? ` id="${id}"` : ''}>
    ${ic(icono)}
    <span class="fila-t"><b>${esc(titulo)}</b>${detalle ? `<small>${esc(detalle)}</small>` : ''}</span>
    ${ic(fuera ? 'open_in_new' : 'chevron_right')}
  </a>`;

/** «Ideas y sugerencias» (solo con sesión), como `_IdeasSection` de la app:
 * «Sugerencias y mejoras» y «Pedir un local» (Iván, 3-12; antes, en
 * Preferencias). En la lupa, «Pedir un local» sigue en «Más formas de buscar». */
const seccionIdeas = () => `
    <h2 class="seccion-t" id="ideas-t">${esc(t('Ideas y sugerencias'))}</h2>
    <div class="lista" id="ideas" aria-labelledby="ideas-t">
      ${fila({ href: '/cuenta/sugerencias', icono: 'lightbulb', titulo: t('Sugerencias y mejoras'), detalle: t('Cuéntanos qué cambiarías o qué falla') })}
      ${typeof filaPedidos === 'function' ? filaPedidos() : ''}
    </div>
`;
/** «Ayuda», como `_HelpSection` de la app: preguntas frecuentes, novedades,
 * contacto y «Legal» en una fila («Sugerencias y mejoras», en «Ideas y sugerencias»). */
const seccionAyuda = () => `
    <h2 class="seccion-t">${esc(t('Ayuda'))}</h2>
    <div class="lista">
      ${filaSvg({ href: '/cuenta/ayuda', icono: 'ayuda', titulo: t('Preguntas frecuentes'), detalle: t('Para ti y para negocios, con buscador') })}
      ${fila({ href: I18N.web('/novedades', '/en/whats-new'), icono: 'new_releases', titulo: t('Novedades'), detalle: t('Lo nuevo de cada versión de la app') })}
      ${fila({ href: 'mailto:info@klendar.app', icono: 'mail', titulo: t('Contacto y soporte'), detalle: 'info@klendar.app' })}
      <!-- Los textos legales, en una sola fila (como la app: términos, privacidad, normas, aviso legal y fuentes). -->
      <button type="button" class="fila fila-btn" id="legal">${ic('gavel')}
        <span class="fila-t"><b>${esc(t('Legal'))}</b><small>${esc(t('Términos, privacidad y normas'))}</small></span>${ic('chevron_right')}</button>
    </div>
`;
/** La hoja «Legal» (`showLegalSheet` de la app): los cinco textos, con sus iconos. */
function abreLegal() {
  const d = document.createElement('dialog');
  d.className = 'dialogo hoja-legal';
  d.setAttribute('aria-labelledby', 'legal-t');
  d.innerHTML = `<button type="button" class="cerrar-hoja" aria-label="${esc(t('Cerrar'))}">×</button>
    <h2 id="legal-t">${esc(t('Legal'))}</h2>
    <div class="lista">
      ${fila({ href: I18N.web('/terminos', '/en/terms'), icono: 'description', titulo: t('Términos de uso'), fuera: true })}
      ${fila({ href: I18N.web('/privacidad', '/en/privacy'), icono: 'privacy_tip', titulo: t('Política de privacidad'), fuera: true })}
      ${fila({ href: I18N.web('/normas', '/en/community-guidelines'), icono: 'rule', titulo: t('Normas de la comunidad'), fuera: true })}
      ${fila({ href: I18N.web('/aviso-legal', '/en/legal-notice'), icono: 'info', titulo: t('Aviso legal'), fuera: true })}
      ${fila({ href: I18N.web('/fuentes', '/en/sources'), icono: 'copyright', titulo: t('Fuentes y licencias'), fuera: true })}
    </div>${notaLegal()}`;
  document.body.appendChild(d);
  d.querySelector('.cerrar-hoja').onclick = () => d.close();
  d.querySelectorAll('a').forEach((a) => { a.addEventListener('click', () => d.close()); });
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => d.remove());
  d.showModal();
}

/** Sin sesión, como `_GuestProfile` de la app: «Aún no has entrado» con
 * «Entrar o crear cuenta» y, debajo, lo que no necesita cuenta (Ajustes, con
 * el idioma, y Ayuda, con los textos legales, que se leen antes de crearla). */
function cuentaSinSesion() {
  pinta(`
    <h1 class="titulo-pagina">${esc(t('Tu cuenta'))}</h1>
    <section class="invitado">
      <span class="invitado-ic">${ic('person')}</span>
      <h2>${esc(t('Aún no has entrado'))}</h2>
      <p>${esc(t('Con cuenta puedes canjear ofertas, guardar planes, tener favoritos y recibir notificaciones.'))}</p>
      <a class="pill accent ancho" href="${esc(urlCuenta('entrar'))}">${esc(t('Entrar o crear cuenta'))}</a>
    </section>

    <h2 class="seccion-t">${esc(t('Preferencias'))}</h2>
    <div class="lista">
      ${fila({ href: '/cuenta/idioma', icono: 'tune', titulo: t('Ajustes'), detalle: t('Idioma') })}
    </div>

    ${seccionAyuda()}`);
  $('#legal').onclick = abreLegal;
}

/** Ajustes sin sesión (`/cuenta/idioma`; `/cuenta/ajustes` sigue pidiendo
 * entrar, que es adonde llevan los enlaces de los correos): solo el idioma,
 * como la app. Con sesión, a Ajustes. Los enlaces son los del
 * selector de la cabecera (`[data-idioma] a[data-lang]`, assets/cabecera.js):
 * lo recuerda este navegador y se vuelve a pintar en el idioma elegido. */
RUTAS.idioma = async () => {
  if (YO) { irA('ajustes', { reemplaza: true }); return; }
  ajustesSinSesion();
};
function ajustesSinSesion() {
  const ahora = (typeof klIdiomaElegido === 'function' && klIdiomaElegido()) || I18N.lang;
  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
    <h1>${esc(t('Ajustes'))}</h1>
    <h2 class="seccion-t">${esc(t('Idioma'))}</h2>
    <div class="lista" data-idioma role="group" aria-label="${esc(t('Idioma'))}">
      ${KL_IDIOMAS.map((l) => `<a class="fila" href="/cuenta/idioma?lang=${l}" lang="${l}" data-lang="${l}" translate="no"${l === ahora ? ' aria-current="true"' : ''}>
        <span class="fila-t"><b>${KL_NOMBRE_IDIOMA[l]}</b></span>${l === ahora ? `<span class="estado">${esc(t('Elegido'))}</span>` : ''}</a>`).join('')}
    </div>
    <p class="nota-cal">${esc(t('Para lo demás (notificaciones, privacidad, tu cuenta…), entra en Klendar.'))}</p>`);
}

// La misma disposición que la pestaña Cuenta de la app: quién eres arriba,
// lo que más se usa a un toque y lo demás agrupado. Lo irreversible (eliminar
// la cuenta) vive en Ajustes.
// ── Tu código (o tu plan) arriba en «Tu cuenta» ─────────────────────────
// Lo mismo que la app pone fijo arriba en Descubre (`ActiveCodeBar`, docs de
// la app: GLOSARIO, «Tu código (o tu plan) arriba en Descubre»; Iván,
// 17-11). La portada de la web no sabe de tu sesión: aquí, en «Tu cuenta».
// Sin ×: se va sola al validarlo, al caducar o cuando acaba el plan. Las
// reglas de «Tus planes de hoy» (`PlansWidgetSync`): un código de oferta
// pendiente, siempre (el más urgente); una reserva de evento, desde 2 h
// antes; sin código, un plan guardado desde 2 h antes hasta que acaba (un
// evento guardado dura 3 h).
const ARRIBA_ANTES = 2 * 3600000;
const ARRIBA_EVENTO = 3 * 3600000;
function eligeArriba(canjes, guardados, ahoraMs) {
  const foco = (r) => {
    const e = r.event_at ? Date.parse(r.event_at) : NaN;
    return e > ahoraMs ? e : Date.parse(r.expires_at);
  };
  const vivos = (canjes || []).filter((r) => r && r.status === 'pending'
    && Date.parse(r.expires_at) > ahoraMs
    && (!r.event_at || Date.parse(r.event_at) - ARRIBA_ANTES <= ahoraMs))
    .sort((a, b) => foco(a) - foco(b));
  // Cuántos más hay vivos a la vez («+2»; revisión 3-12, A28).
  const otros = (canjes || []).filter((r) => r && r.status === 'pending' && Date.parse(r.expires_at) > ahoraMs).length - 1;
  if (vivos.length) return { codigo: vivos[0], mas: Math.max(0, otros) };
  const planes = [];
  for (const o of guardados || []) {
    if (!o) continue;
    const ev = o.kind === 'future_event';
    const ini = Date.parse(ev ? o.event_at : o.redeem_start_at);
    // Su final (una fiesta de 23:00 a 06:00 seguía a las 02:00; revisión
    // 3-12, A21): la base lo manda siempre (la hora de fin o el cierre del
    // local); 3 h, solo si no llega.
    const fin = ev ? (o.event_end_at ? Date.parse(o.event_end_at) : ini + ARRIBA_EVENTO) : Date.parse(o.redeem_end_at);
    if (!(ini > 0) || !(fin > ahoraMs) || ini - ARRIBA_ANTES > ahoraMs) continue;
    planes.push({ o, ini });
  }
  planes.sort((a, b) => a.ini - b.ini);
  return planes.length ? { plan: planes[0].o, ini: planes[0].ini } : null;
}

/** «04:12» o «1:04:12», como la app. */
function relojArriba(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor(s / 60) % 60).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

async function pintaArribaCuenta(caja) {
  if (!caja) return;
  const [canjes, guardados, listas] = await Promise.all([
    llamar('my_redemptions', {}).catch(() => []),
    llamar('my_saved_offers', { p_when: 'upcoming' }).catch(() => []),
    // Flujo RRPP (10-12): tus listas abiertas ahora. Sin la migración
    // 20261299400000 (prod hasta que se aplique), ninguna.
    llamar('my_promoter_lists_now', {}).catch(() => []),
  ]);
  const abiertas = (Array.isArray(listas) ? listas : []).filter((x) => x && x.open && x.code);
  // Con `LOC` (en-GB en inglés): 21:30 y no «09:30 PM», como la app (revisión general 3).
  const hm = new Intl.DateTimeFormat(LOC, { hour: '2-digit', minute: '2-digit' });
  const pinta1 = () => {
    if (!caja.isConnected) return false;
    const ahoraMs = Date.now();
    let a = eligeArriba(canjes, guardados, ahoraMs);
    // Tu código manda; si no, tu lista de RRPP abierta antes que un plan
    // guardado («Tu lista: Sala Clamores · Enseñar QR»; varias: «Tus listas:
    // 2 abiertas»), como la app.
    if (!a?.codigo && abiertas.length) a = { rrpp: abiertas };
    if (!a) { caja.innerHTML = ''; caja.hidden = true; return false; }
    let href; let icono; let etiqueta; let titulo; let derecha; let coral = false; let mas = 0;
    if (a.codigo) {
      const r = a.codigo;
      const ev = r.event_at ? Date.parse(r.event_at) : NaN;
      const falta = (ev > ahoraMs ? ev : Date.parse(r.expires_at)) - ahoraMs;
      href = `/cuenta/codigo/${esc(r.offer_id)}`;
      icono = 'qr_code_2';
      etiqueta = t('Tu código');
      titulo = r.offer_title;
      derecha = falta < 6 * 3600000 ? relojArriba(falta) : t('Ver');
      coral = true;
      mas = a.mas || 0;
    } else if (a.rrpp) {
      const una = a.rrpp.length === 1;
      href = una ? `/cuenta/rrpp-qr/${esc(a.rrpp[0].promoter_id)}` : '/cuenta/rrpp-qr';
      icono = 'qr_code_2';
      etiqueta = una ? t('Tu lista') : t('Tus listas');
      titulo = una ? a.rrpp[0].business_name : t('{n} abiertas').replace('{n}', a.rrpp.length);
      derecha = t('Enseñar QR');
    } else {
      const o = a.plan;
      href = `${pre}/o/${esc(o.id)}`;
      icono = o.kind === 'future_event' ? 'event' : 'local_offer';
      etiqueta = t('Tu plan');
      titulo = o.title;
      derecha = a.ini <= ahoraMs ? t('Ahora') : hm.format(new Date(a.ini));
    }
    caja.hidden = false;
    const masTxt = mas > 0 ? (mas === 1 ? t('y 1 código más') : t('y {n} códigos más').replace('{n}', mas)) : '';
    caja.innerHTML = `<a class="arriba-codigo" href="${href}" aria-label="${esc(`${etiqueta}: ${titulo || ''}. ${derecha}${masTxt ? `. ${masTxt}` : ''}`)}">
      ${ic(icono)}<span class="arriba-t"><b>${esc(etiqueta)}:</b> <span translate="no">${esc(titulo || '')}</span></span>
      ${mas > 0 ? `<span class="arriba-mas" aria-hidden="true">+${mas}</span>` : ''}<span class="arriba-d${coral ? ' coral' : ''}">${esc(derecha)}</span>${ic('chevron_right')}</a>`;
    return true;
  };
  if (!pinta1()) return;
  // Cada segundo: la cuenta atrás y que se vaya sola al caducar. Al salir de
  // «Tu cuenta» (la caja ya no está) se para.
  const reloj = setInterval(() => { if (!pinta1()) clearInterval(reloj); }, 1000);
}

RUTAS[''] = async () => {
  if (!YO) return cuentaSinSesion();
  const foto = YO.user_metadata?.avatar_url;
  const [negocios, invitaciones, delPerfil, rolesRrpp, preguntarGustos] = await Promise.all([
    llamar('my_businesses', {}).catch(() => []),
    // Un negocio te ha invitado a su equipo (o te ofrece ser su
    // propietario, o ser su RRPP): se contesta desde aquí.
    Promise.all([
      llamar('my_team_invites', {}).catch(() => []),
      llamar('my_business_transfers', {}).catch(() => []),
      llamar('my_promoter_invites', {}).catch(() => []),
    ]).then(([a, b, c]) => ({ equipo: [...(a || []), ...(b || [])], rrpp: c || [] })),
    // El de su perfil, que es lo que ven los demás (Google y Apple no lo
    // dejan en `display_name` de la cuenta).
    nombrePublico(),
    // Los locales en los que eres RRPP (la sección sale solo si hay alguno).
    llamar('my_promoter_roles', {}).catch(() => []),
    // Tus gustos: se copian a este navegador; si nunca se te preguntó, el
    // paso «¿Qué te gusta?» (una vez, con «Ahora no»), como en la app.
    gustosDeLaCuenta(),
  ]);
  if (preguntarGustos) { irA('gustos?primera=1'); return; }
  // Sin nombre, lo mismo que ven los demás (nunca el correo). Sin red, el
  // de la cuenta.
  const nombre = (delPerfil === undefined ? (YO.user_metadata?.display_name || '').trim() : delPerfil)
    || t('Usuario de Klendar');
  const tieneNegocio = Array.isArray(negocios) && negocios.length > 0;
  const nInv = invitaciones.equipo.length + invitaciones.rrpp.length;
  // Solo de equipo (o traspasos): como siempre; con alguna de RRPP, «Tienes
  // una invitación» a secas.
  const textoInv = !invitaciones.rrpp.length
    ? (nInv === 1 ? t('Tienes una invitación de equipo') : (EN ? `You have ${nInv} team invitations` : `Tienes ${nInv} invitaciones de equipo`))
    : (nInv === 1 ? t('Tienes una invitación') : (EN ? `You have ${nInv} invitations` : `Tienes ${nInv} invitaciones`));
  pinta(`
    <h1 class="titulo-pagina">${esc(t('Tu cuenta'))}</h1>
    <div id="arriba-codigo" hidden></div>
    <a class="perfil" href="/cuenta/perfil">
      <span class="avatar">${foto ? `<img src="${esc(foto)}" alt="">` : esc((nombre || '?').charAt(0).toUpperCase())}</span>
      <span class="perfil-t"><b>${esc(nombre)}</b><small>${esc(YO.email || '')}</small><em>${esc(t('Editar perfil'))}</em></span>
      ${ic('chevron_right')}
    </a>

    ${nInv ? `<a class="invitacion inv-equipo" href="/cuenta/invitaciones">
        <span class="inv-ic">${ic('group_add')}</span>
        <span class="fila-t"><b>${esc(textoInv)}</b>
          <small>${esc(t('Acéptala o recházala'))}</small></span>
        ${ic('chevron_right')}
      </a>` : ''}

    ${rrppPortadaHtml(rolesRrpp)}

    <div id="aviso-permiso-ia"></div>
    <div id="aviso-retenido"></div>
    <div id="aviso-sancion"></div>
    <div id="aviso-terminos"></div>
    <div id="aviso-correo"></div>

    <!-- Lo que más se usa, en filas como «Negocio» y «Preferencias» y en el
         mismo orden que la app (Iván, 11-11: la misma estructura en toda la
         pantalla; antes, baldosas de dos en dos con el texto en otro sitio). -->
    <div class="lista lista-arriba">
      ${fila({ href: '/cuenta/codigos', icono: 'qr_code_2', titulo: t('Tus códigos') })}
      ${fila({ href: '/cuenta/favoritos', icono: 'favorite', titulo: t('Favoritos') })}
      ${fila({ href: '/cuenta/tarjetas', icono: 'local_activity', titulo: t('Tarjetas y bonos') })}
      <a class="fila" href="/cuenta/notificaciones">
        <span class="fila-ic-globo">${ic('notifications')}<span class="badge-n" id="sin-leer" hidden></span></span>
        <span class="fila-t"><b>${esc(t('Notificaciones'))}</b></span>
        ${ic('chevron_right')}
      </a>
      ${fila({ href: '/cuenta/amigos', icono: 'group', titulo: t('Amigos'), detalle: t('Tu lista, tu enlace y tu QR') })}
      ${fila({ href: '/cuenta/resenas', icono: 'description', titulo: t('Tus reseñas'), detalle: t('Para cambiarlas o borrarlas') })}
      ${/* C130 (R1): tus peticiones de grupo, también desde aquí (como la app). */ ''}
      ${fila({ href: '/cuenta/grupos', icono: 'group_add', titulo: t('Grupos y empresas'), detalle: t('Tus peticiones') })}
    </div>

    <div class="lista" id="ahorro-fila" hidden></div>

    ${tieneNegocio ? `
      <h2 class="seccion-t">${esc(t('Negocio'))}</h2>
      <div class="lista">
        ${fila({ href: '/panel', icono: 'storefront', titulo: t('Mi negocio'), detalle: t('Publicaciones, cifras, equipo') })}
        ${fila({ href: '/panel/validar', icono: 'qr_code_scanner', titulo: t('Validar códigos'), detalle: t('Escanea los códigos de tus clientes') })}
      </div>` : `
      <a class="invitacion" href="/panel">
        <span class="inv-ic">${ic('storefront')}</span>
        <span class="fila-t"><b>${esc(t('¿Quieres registrar tu negocio?'))}</b>
          <small>${esc(PRECIOS_WEB
            ? t('Publica ofertas y eventos, valida canjes y sigue tus cifras. Prueba gratis de 30 días.')
            : t('Publica ofertas y eventos, valida canjes y sigue tus cifras.'))}</small></span>
        ${ic('chevron_right')}
      </a>`}

    <h2 class="seccion-t">${esc(t('Preferencias'))}</h2>
    <div class="lista">
      ${fila({ href: '/cuenta/alertas', icono: 'add_alert', titulo: t('Avísame si…'), detalle: t('Que te avisemos cuando salga algo que te interesa cerca') })}
      <!-- Series, equipos y artistas, en una fila (Iván, 30-11; antes, tres). «Tus datos», solo en Ajustes. -->
      <a class="fila" href="/cuenta/sigues">${ic('event_repeat')}
        <span class="fila-t"><b>${esc(t('Lo que sigues'))}</b><small><span>${esc(t('Series, equipos y artistas'))}</span><span id="sigues-n"></span></small></span>
        ${ic('chevron_right')}</a>
      ${fila({ href: '/cuenta/ajustes', icono: 'tune', titulo: t('Ajustes'), detalle: t('Idioma, notificaciones, privacidad y cuenta') })}
    </div>

    ${seccionIdeas()}

    ${seccionAyuda()}

    <button class="pill ancho" id="salir">${ic('logout')} ${esc(t('Cerrar sesión'))}</button>`);
  pintaSinLeer();
  pintaArribaCuenta($('#arriba-codigo'));
  // «Series, equipos y artistas · 7»: el total, cuando llega (si falla, sin número).
  cuantoSigues().then((n) => { const caja = $('#sigues-n'); if (caja && n != null) caja.textContent = ` · ${n}`; });
  if (typeof pintaAhorroFila === 'function') pintaAhorroFila();
  $('#legal').onclick = abreLegal;
  // Una sanción en vigor: hasta cuándo, el motivo y «Pedir revisión» (P03).
  sancionAvisoPortada($('#aviso-sancion'));
  // «Los términos cambian el…» (P04 · A-34), unos días antes; sin la
  // migración, nada.
  terminosProximosAviso($('#aviso-terminos'));
  // Su correo nos devuelve los mensajes: que lo revise o lo cambie.
  correoAvisoPortada($('#aviso-correo'));
  // Lo que has subido y el filtro ha retenido («Lo estamos revisando»).
  if (window.KRetenido) {
    KRetenido.permiso(sb, $('#aviso-permiso-ia'), { t, esc });
    KRetenido.pinta(sb, $('#aviso-retenido'), { t, esc });
  }
  $('#salir').onclick = async () => {
    SALIENDO = true;
    try {
      await sb.auth.signOut({ scope: 'local' }); // solo este navegador, como la app
    } finally {
      SALIENDO = false;
    }
    toast(t('Has cerrado sesión'));
    vuelve('');
  };
};

// ── Formularios de acceso: como la app ────────────────────────────────────
// El error de cada campo va debajo de él (y se quita al corregirlo), el
// botón se bloquea mientras se espera y los textos son los de la app
// (AuthForm): «Obligatorio», «Ese correo no parece válido»…
const VALIDA = {
  requerido: (v) => (String(v).trim() ? null : t('Obligatorio')),
  correo: (v) => (!String(v).trim() ? t('Obligatorio')
    : CORREO_OK.test(String(v).trim()) ? null : t('Ese correo no parece válido')),
  clave: (v) => (!v ? t('Obligatorio') : v.length < 8 ? t('Mínimo 8 caracteres') : null),
  // 18 años (Edad 18, Iván 9-12), como AuthForm.birthDate. La base también
  // lo mira (`too_young`). Como el selector de la app: de hace 110 años a hoy.
  // `texto` es lo escrito en campoNacimiento (15/03/1980).
  nacimiento: (texto) => {
    if (!String(texto).trim()) return t('Obligatorio');
    const v = isoDeFecha(texto);
    if (!v || v < `${new Date().getFullYear() - 110}-01-01` || v > hoyISO()) return t('Revisa la fecha');
    return edadDe(v) < 18 ? (EN ? 'You need to be at least 18 to use Klendar' : 'Necesitas tener al menos 18 años para usar Klendar') : null;
  },
  terminos: (v) => (v ? null : t('Tienes que aceptar los términos de uso.')),
  // El nombre (A-175, como AuthForm.displayName de la app): sin «@» (la base
  // lo quitaba sin decir nada) y con el tope de 40 contado igual que la app y
  // la base, por letras que se ven (un emoji es una), y 100 puntos de código
  // como mucho (el tope de `profiles`).
  nombre: (v) => {
    const s = String(v).trim();
    if (!s) return t('Obligatorio');
    if (s.includes('@')) return t('El nombre no puede llevar «@»: se ve en reseñas y amigos. Escribe tu nombre, no tu correo.');
    if (letrasDe(s).length > 40) return t('Como mucho 40 caracteres.');
    if ([...s].length > 100) return t('Ese nombre es demasiado largo: prueba con menos emojis o símbolos.');
    return null;
  },
};

/** Las letras que se ven (un emoji con su piel o su familia es una), para
 * contar y cortar nombres sin partir un emoji. */
function letrasDe(s) {
  const x = String(s || '');
  try { return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(x)].map((g) => g.segment); } catch { return [...x]; }
}
/** El nombre cortado a 40 letras sin partir un emoji. */
function nombre40(s) { return letrasDe(String(s || '').trim()).slice(0, 40).join('').trim(); }

/** Hoy (fecha local) como AAAA-MM-DD, y el tope de edad de los selectores. */
function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** Donde se abre el calendario de la fecha de nacimiento si aún no hay
 * ninguna: el 1 de enero de hace 30 años. */
const FECHA_SUGERIDA = () => `${new Date().getFullYear() - 30}-01-01`;
const LIMITES_NACIMIENTO = () => `min="${new Date().getFullYear() - 110}-01-01" max="${hoyISO()}"`;

/** Años cumplidos a día de hoy de una fecha AAAA-MM-DD. */
function edadDe(nac) {
  const d = new Date(`${nac}T12:00:00`);
  const hoy = new Date();
  let edad = hoy.getFullYear() - d.getFullYear();
  if (hoy.getMonth() < d.getMonth() || (hoy.getMonth() === d.getMonth() && hoy.getDate() < d.getDate())) edad -= 1;
  return edad;
}

// ── La fecha de nacimiento, como en la app (BirthDateField) ──────────────
// Se escribe (15/03/1980, las barras salen solas) o se elige con el calendario
// del navegador. El día va primero en todos los idiomas y la pista lo dice; en
// alemán, con puntos. Lo escrito es lo único que manda: se lee con isoDeFecha.
const SEP_FECHA = () => (LANG === 'de' ? '.' : '/');

/** AAAA-MM-DD de lo escrito, si es una fecha de verdad; si no, ''. */
function isoDeFecha(texto) {
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(String(texto).trim());
  if (!m) return '';
  const [dia, mes, ano] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(2000, mes - 1, dia));
  d.setUTCFullYear(ano, mes - 1, dia);
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return '';
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/** La máscara: la misma que BirthDateInputFormatter en la app. Pegar vale con
 * casi cualquier forma (15/03/1980, 15-3-1980, 15031980, 1980-03-15). */
function mascaraFecha({ antes, conSeleccion, texto, cursor, sep }) {
  const alFinal = cursor === texto.length;
  const crecio = texto.length > antes.length;
  const pon = (t2, pos) => ({ texto: t2, cursor: pos ?? t2.length });
  const une = (d, m, a) => `${d.padStart(2, '0')}${sep}${m.padStart(2, '0')}${sep}${a}`;
  // Pegado o autorrellenado, entero y con otra forma.
  if (alFinal && (texto.length - antes.length >= 2 || conSeleccion)) {
    const s = texto.trim();
    const df = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})$/.exec(s);
    if (df) return pon(une(df[1], df[2], df[3]));
    const af = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(s);
    if (af) return pon(une(af[3], af[2], af[1]));
  }
  const pinta = (cifras, final) => {
    let out = '';
    for (let i = 0; i < cifras.length; i += 1) {
      out += cifras[i];
      if ((i === 1 || i === 3) && (i < cifras.length - 1 || final)) out += sep;
    }
    return out;
  };
  const cifras = texto.replace(/\D/g, '').slice(0, 8);
  const cifrasAntes = antes.replace(/\D/g, '');
  // Una barra escrita a mano al final: «5/» es el día 05.
  if (alFinal && texto.length === antes.length + 1 && texto.startsWith(antes) && cifras === cifrasAntes) {
    if (cifrasAntes.length !== 1 && cifrasAntes.length !== 3) return pon(antes);
    const u = cifrasAntes.length - 1;
    return pon(pinta(`${cifrasAntes.slice(0, u)}0${cifrasAntes.slice(u)}`, true));
  }
  const nuevo = pinta(cifras, crecio && alFinal && (cifras.length === 2 || cifras.length === 4));
  if (alFinal) return pon(nuevo);
  // Corrigiendo por en medio: el cursor sigue detrás de la misma cifra.
  const delante = texto.slice(0, cursor).replace(/\D/g, '').length;
  let pos = 0;
  for (let vistas = 0; pos < nuevo.length && vistas < delante; pos += 1) {
    if (/\d/.test(nuevo[pos])) vistas += 1;
  }
  return pon(nuevo, pos);
}

const SVG_CALENDARIO = '<svg viewBox="0 -960 960 960" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M200-80q-33 0-56.5-23.5T120-160v-560q0-33 23.5-56.5T200-800h40v-80h80v80h320v-80h80v80h40q33 0 56.5 23.5T840-720v560q0 33-23.5 56.5T760-80H200Zm0-80h560v-400H200v400Zm0-480h560v-80H200v80Zm0 0v-80 80Z"/></svg>';

/** El campo, dentro de su <label>; después de pintarlo, activaNacimiento. */
const campoNacimiento = ({ obligatorio = true } = {}) => `<span class="campo-fecha">
    <input name="birth" inputmode="numeric" autocomplete="bday" placeholder="${esc(t('DD/MM/AAAA'))}"${obligatorio ? ' required' : ''}>
    <button type="button" class="campo-fecha-btn" aria-label="${esc(t('Elige la fecha'))}" title="${esc(t('Elige la fecha'))}">${SVG_CALENDARIO}</button>
    <input type="date" class="campo-fecha-nativo" ${LIMITES_NACIMIENTO()} tabindex="-1" aria-hidden="true">
  </span>`;

function activaNacimiento(el) {
  if (!el) return;
  const sep = SEP_FECHA();
  const caja = el.closest('.campo-fecha');
  const nativo = caja.querySelector('.campo-fecha-nativo');
  let antes = el.value;
  let conSeleccion = false;
  // Sale sin pulsar nada: con role=alert, el lector de pantalla lo dice.
  const avisa = () => {
    errorCampo(el, VALIDA.nacimiento(el.value));
    document.getElementById(`err-${el.name}`)?.setAttribute('role', 'alert');
  };
  el.addEventListener('beforeinput', () => { conSeleccion = el.selectionStart !== el.selectionEnd; });
  el.addEventListener('input', () => {
    const r = mascaraFecha({ antes, conSeleccion, texto: el.value, cursor: el.selectionStart ?? el.value.length, sep });
    conSeleccion = false;
    if (r.texto !== el.value) el.value = r.texto;
    el.setSelectionRange(r.cursor, r.cursor);
    antes = r.texto;
    // Después de que errorCampo quite el aviso anterior (también va con «input»).
    if (r.texto.replace(/\D/g, '').length === 8) setTimeout(avisa);
  });
  // Al salir del campo a medias, se avisa ya (y no al final del formulario).
  el.addEventListener('blur', () => { if (el.value.trim()) avisa(); });
  caja.querySelector('.campo-fecha-btn').addEventListener('click', () => {
    const v = isoDeFecha(el.value);
    // Vacío, el calendario se abría en hoy y llegar a 1985 eran cientos de
    // meses: se abre hace 30 años (como la app, §4zzz-altatres). Solo se
    // escribe en el campo al elegir (`change`); cancelar no pone nada.
    nativo.value = v >= nativo.min && v <= nativo.max ? v : FECHA_SUGERIDA();
    try {
      nativo.showPicker();
    } catch {
      nativo.focus();
      nativo.click();
    }
  });
  nativo.addEventListener('change', () => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nativo.value);
    if (!m) return;
    el.value = `${m[3]}${sep}${m[2]}${sep}${m[1]}`;
    antes = el.value;
    avisa();
  });
}

/** La casilla de términos, igual en el alta y en «un último paso». */
// Al crear la cuenta con correo, además, las estadísticas de uso de la app
// (como la app; sin marcar). Se guardan en la cuenta (`analytics_consent`) y
// la app las aplica al entrar; en la web no se recoge nada.
const casillaTerminos = ({ estadisticas = false } = {}) => `<label class="check"><input type="checkbox" name="terms" required>
  <span>${esc(t('He leído y acepto los'))} <a href="${I18N.web('/terminos', '/en/terms')}" target="_blank">${esc(t('Términos de uso'))}</a>
    ${esc(t('y he leído la'))} <a href="${I18N.web('/privacidad', '/en/privacy')}" target="_blank">${esc(t('Política de privacidad'))}</a></span></label>
  <label class="check"><input type="checkbox" name="marketing">
  <span>${esc(t('Quiero recibir novedades de Klendar por correo (opcional).'))}</span></label>${estadisticas ? `
  <label class="check"><input type="checkbox" name="estadisticas">
  <span data-estadisticas>${esc(t('¿Nos ayudas a mejorar Klendar? Estadísticas de uso e informes de errores (opcional; se quita en Ajustes → Privacidad y datos).'))}</span></label>` : ''}${notaLegal()}`;
// Desde A-14 (P02, 11-12) la casilla de las estadísticas es siempre también la
// de los informes de errores (sin el interruptor `app_config.crash_consent`).

/** R2 (P-14): ¿la casilla de novedades da también el permiso de las
 *  notificaciones? (`app_config.news_push`, migración 20261299802850 de la
 *  app). Una vez por carga; sin respuesta o sin la migración (prod hasta que
 *  se aplique), no: la casilla de siempre, «…por correo». */
let NOVEDADES_PUSH = null;
function novedadesPush() {
  if (!NOVEDADES_PUSH) {
    NOVEDADES_PUSH = sb.from('app_config').select('value').eq('key', 'news_push').limit(1)
      .then(({ data }) => data?.[0]?.value?.enabled === true, () => false);
  }
  return NOVEDADES_PUSH;
}
/** Con `news_push` encendido, la casilla dice lo de P-14 y lo marca en
 *  `data-push` (lo que se manda va con lo que se ve). */
function casillaNovedades(form) {
  novedadesPush().then((on) => {
    const caja = form?.elements?.marketing;
    if (!on || !caja) return;
    caja.dataset.push = '1';
    const texto = caja.closest('label')?.querySelector('span');
    if (texto) texto.textContent = t('Quiero recibir novedades de Klendar por correo o con una notificación en la app (opcional).');
  });
}
function errorCampo(el, msg) {
  const label = el.closest('label') || el.parentElement;
  const id = `err-${el.name}`;
  let s = document.getElementById(id);
  label.classList.toggle('con-error', Boolean(msg));
  if (!msg) {
    s?.remove();
    el.removeAttribute('aria-invalid');
    el.removeAttribute('aria-describedby');
    return;
  }
  if (!s) {
    s = document.createElement('small');
    s.className = 'err-campo';
    s.id = id;
    if (label.classList.contains('check')) label.insertAdjacentElement('afterend', s);
    else label.appendChild(s);
    el.addEventListener(el.type === 'checkbox' ? 'change' : 'input', () => errorCampo(el, null), { once: true });
  }
  s.textContent = msg;
  el.setAttribute('aria-invalid', 'true');
  el.setAttribute('aria-describedby', id);
  if (navigator.vibrate) navigator.vibrate(20);
}

/** La contraseña con el ojo para verla u ocultarla, como PasswordField de la
 * app (13-11: sin «Repite la contraseña»). El nombre va en el campo
 * (aria-label) para que el del botón no se le sume. */
function campoClave(nombre, etiqueta, autocomplete) {
  return `<span class="clave-ojo"><input name="${nombre}" type="password" autocomplete="${autocomplete}" aria-label="${esc(etiqueta)}"${autocomplete === 'new-password' ? ' minlength="8"' : ''} required autocapitalize="off" spellcheck="false">`
    + `<button type="button" class="ojo" aria-label="${esc(t('Ver la contraseña'))}" title="${esc(t('Ver la contraseña'))}">${ic('visibility')}</button></span>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('.clave-ojo .ojo');
  if (!b) return;
  const input = b.previousElementSibling;
  const ver = input.type === 'password';
  input.type = ver ? 'text' : 'password';
  const txt = t(ver ? 'Ocultar la contraseña' : 'Ver la contraseña');
  b.setAttribute('aria-label', txt);
  b.title = txt;
  b.querySelector('.ms').textContent = ver ? 'visibility_off' : 'visibility';
});

/** `reglas`: { nombreDelCampo: (valor, form) => mensaje | null }. */
function validaForm(form, reglas) {
  let primero = null;
  for (const [nombre, regla] of Object.entries(reglas)) {
    const el = form.elements[nombre];
    if (!el) continue;
    const msg = regla(el.type === 'checkbox' ? el.checked : el.value, form);
    errorCampo(el, msg);
    if (msg && !primero) primero = el;
  }
  primero?.focus();
  return !primero;
}

/** El diálogo de confirmar, como el de la app (confirmDialog): título,
 * explicación, «Cancelar» y la acción, en rojo si no tiene vuelta atrás.
 * Devuelve true solo si se confirma. */
function confirma({ titulo, texto = '', lista = [], pie = '', aceptar, peligro = false, cancelar = t('Cancelar') }) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'dialogo';
    d.setAttribute('aria-labelledby', 'dialogo-t');
    d.innerHTML = `<h2 id="dialogo-t">${esc(titulo)}</h2>
      ${texto ? `<p class="muted">${esc(texto)}</p>` : ''}
      ${lista.length ? `<ul class="dialogo-lista">${lista.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${pie ? `<p class="muted">${esc(pie)}</p>` : ''}
      <div class="dialogo-botones">
        <button type="button" class="pill" value="no">${esc(cancelar)}</button>
        <button type="button" class="pill ${peligro ? 'peligro-lleno' : 'accent'}" value="si">${esc(aceptar)}</button>
      </div>`;
    document.body.appendChild(d);
    let ok = false;
    d.querySelectorAll('button').forEach((b) => { b.onclick = () => { ok = b.value === 'si'; d.close(); }; });
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); // fuera del cuadro, cancela
    d.addEventListener('close', () => { d.remove(); resolve(ok); });
    d.showModal();
    d.querySelector('button[value=no]').focus();
  });
}

/** «¿Quieres recibir lo que manden tus favoritos?» (A-186, como la app): una
 * vez, al guardar el primer favorito. Los mensajes de los negocios y el regalo
 * de cumpleaños vienen apagados y solo se encienden con un «sí» marcado aquí o
 * en Ajustes › Notificaciones. «Ahora no» no cambia nada (solo no se vuelve a
 * preguntar). Sin la migración de P02 (`messages_ask`), no sale. */
let mensajesPreguntados = false;
async function preguntaMensajesFavoritos() {
  if (mensajesPreguntados || !YO) return;
  mensajesPreguntados = true;
  let c = null;
  try { c = await llamar('my_consents', {}); } catch { return; }
  if (c?.messages_ask !== true || document.querySelector('dialog[open]')) return;
  const d = document.createElement('dialog');
  d.className = 'dialogo';
  d.setAttribute('aria-labelledby', 'fav-msj-t');
  d.innerHTML = `<h2 id="fav-msj-t">${esc(t('¿Quieres recibir lo que manden tus favoritos?'))}</h2>
    <form class="formu" novalidate>
      <p class="muted">${esc(t('Los negocios que guardas pueden mandarte mensajes (novedades y ofertas para sus clientes) y algunos dan un regalo por tu cumpleaños. Vienen apagados: marca lo que quieras.'))}</p>
      <label class="check"><input type="checkbox" name="mensajes"><span>${esc(t('Mensajes de los negocios'))}</span></label>
      <label class="check"><input type="checkbox" name="cumple"><span>${esc(t('Regalo de cumpleaños'))}</span></label>
      <p class="muted">${esc(t('Lo cambias cuando quieras en Ajustes → Notificaciones.'))}</p>
      <div class="dialogo-botones">
        <button type="button" class="pill" value="no">${esc(t('Ahora no'))}</button>
        <button type="submit" class="pill accent">${esc(t('Guardar'))}</button>
      </div>
    </form>`;
  document.body.appendChild(d);
  const form = d.querySelector('form');
  let respondido = false;
  const responde = (m, b) => llamar('answer_favorite_messages', { p_messages: m, p_birthday: b });
  d.querySelector('button[value=no]').onclick = () => d.close();
  form.onsubmit = (e) => {
    e.preventDefault();
    ocupado(form.querySelector('button[type=submit]'), async () => {
      await responde(form.elements.mensajes.checked, form.elements.cumple.checked);
      respondido = true;
      toast(t('Guardado'));
      d.close();
    });
  };
  // Cerrar sin «Guardar» (×, Esc, «Ahora no»): no se vuelve a preguntar y no
  // se apunta ningún «sí».
  d.addEventListener('close', () => {
    d.remove();
    if (!respondido) responde(null, null).catch(() => {});
  });
  d.showModal();
  d.querySelector('input[name=mensajes]').focus();
}

/** Antes de cambiar el correo o la contraseña en una cuenta con 2FA (los
 * administradores, que lo activan en /admin): el código de 6 cifras para subir
 * [cliente] a `aal2`, sin el que Supabase responde `insufficient_aal`. `true` si
 * se puede seguir (sin 2FA ni pregunta) y `false` si se cancela. Si no se puede
 * saber, se sigue: Supabase comprueba y sale su mensaje. La app no lo pide
 * (RUNBOOK §2a): lleva aquí. */
async function cuentaSegundoPaso(cliente) {
  let factor = null;
  try { factor = await window.KL_IDENTIDAD?.factorPendiente?.(cliente); } catch { return true; }
  if (!factor) return true;
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'dialogo';
    d.setAttribute('aria-labelledby', 'dos-pasos-t');
    d.innerHTML = `<h2 id="dos-pasos-t">${esc(t('Verificación en dos pasos'))}</h2>
      <form class="formu" novalidate>
        <p class="muted">${esc(t('Escribe el código de 6 cifras de tu app de verificación (Google Authenticator, 1Password, Authy…).'))}</p>
        <label>${esc(t('Código'))}<input name="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></label>
        <p class="err" role="alert"></p>
        <div class="dialogo-botones">
          <button type="button" class="pill" value="no">${esc(t('Cancelar'))}</button>
          <button type="submit" class="pill accent">${esc(t('Seguir'))}</button>
        </div>
      </form>`;
    document.body.appendChild(d);
    let hecho = false;
    const form = d.querySelector('form');
    d.querySelector('button[value=no]').onclick = () => d.close();
    form.onsubmit = (e) => {
      e.preventDefault();
      const err = form.querySelector('.err');
      err.textContent = '';
      const codigo = form.elements.codigo.value.replace(/\D/g, '');
      if (codigo.length !== 6) { err.textContent = t('Escribe el código completo que te hemos enviado.'); return; }
      ocupado(form.querySelector('button[type=submit]'), async () => {
        try {
          await window.KL_IDENTIDAD.subirNivel(cliente, factor, codigo);
        } catch (x) {
          err.textContent = errAuth(x);
          form.elements.codigo.select();
          return;
        }
        hecho = true;
        d.close();
      });
    };
    d.addEventListener('close', () => { d.remove(); resolve(hecho); });
    d.showModal();
    form.elements.codigo.focus();
  });
}

/** «Confirma que eres tú» antes de cambiar la contraseña o eliminar la
 * cuenta, como la app (confirmIdentity): la contraseña actual o, si la cuenta
 * no tiene (entró con Google o Apple), un código de 6 cifras al correo. Quien
 * tiene contraseña puede pedir también el código: las cuentas creadas con un
 * código llevan por dentro una contraseña que la persona no conoce. La lógica
 * está en assets/identidad.js. Devuelve la comprobación hecha (hay que
 * llamar a `cerrar()` al acabar) o null si se cancela. */
async function confirmaIdentidad() {
  let id = null;
  try { id = await window.KL_IDENTIDAD?.(sb); } catch { id = null; }
  if (!id) { toast(amable(''), true); return null; }
  let tieneClave = true;
  try {
    const m = await llamar('my_auth_methods', {});
    if (typeof m?.has_password === 'boolean') tieneClave = m.has_password;
  } catch { tieneClave = (YO?.identities || []).some((i) => i.provider === 'email'); }

  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'dialogo identidad';
    d.setAttribute('aria-labelledby', 'identidad-t');
    let conCodigo = !tieneClave;
    let enviado = false;
    let hecho = false;
    const correo = esc(id.email);
    const pinta1 = () => {
      d.innerHTML = `<h2 id="identidad-t">${esc(t('Confirma que eres tú'))}</h2>
        <form class="formu" novalidate>
          ${!conCodigo ? `<p class="muted">${esc(t('Por seguridad, escribe tu contraseña actual.'))}</p>
            <label>${esc(t('Contraseña actual'))}<input name="clave" type="password" autocomplete="current-password"></label>`
          : !enviado ? `<p class="muted">${EN ? `We'll email a 6-digit code to <b>${correo}</b>.` : `Te mandaremos un código de 6 cifras a <b>${correo}</b>.`}</p>`
          : `<p class="muted">${EN ? `Enter the 6-digit code we've sent to <b>${correo}</b>.` : `Escribe el código de 6 cifras que te hemos mandado a <b>${correo}</b>.`}</p>
            <label>${esc(t('Código'))}<input name="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></label>`}
          <p class="err" role="alert"></p>
          ${HUECO_CAPTCHA}
          <div class="acciones">
            ${!conCodigo ? `<button type="button" class="pill" data-modo="codigo">${esc(t('Prefiero un código por correo'))}</button>` : ''}
            ${conCodigo && enviado ? `<button type="button" class="pill" data-reenvio>${esc(t('Enviar otro código'))}</button>` : ''}
            ${conCodigo && tieneClave ? `<button type="button" class="pill" data-modo="clave">${esc(t('Usar mi contraseña'))}</button>` : ''}
          </div>
          <div class="dialogo-botones">
            <button type="button" class="pill" value="no">${esc(t('Cancelar'))}</button>
            <button type="submit" class="pill accent">${esc(conCodigo && !enviado ? (EN ? 'Email me the code' : 'Enviarme el código') : t('Seguir'))}</button>
          </div>
        </form>`;
      const form = d.querySelector('form');
      const err = d.querySelector('.err');
      const falla = (e, clave) => {
        const invalida = clave && (e?.code === 'invalid_credentials' || /invalid login credentials/i.test(e?.message || ''));
        err.textContent = invalida ? t('La contraseña no es correcta.') : errAuth(e);
      };
      d.querySelector('button[value=no]').onclick = () => d.close();
      d.querySelectorAll('[data-modo]').forEach((b) => { b.onclick = () => { conCodigo = b.dataset.modo === 'codigo'; pinta1(); }; });
      const reenv = d.querySelector('[data-reenvio]');
      if (reenv) {
        // Recién mandado: la cuenta atrás de 60 s empieza ya.
        reenvio(reenv, async () => {
          try { await id.mandarCodigo(); return true; } catch (e) { falla(e); return false; }
        })();
      }
      form.onsubmit = (e) => {
        e.preventDefault();
        err.textContent = '';
        const boton = form.querySelector('button[type=submit]');
        if (!conCodigo) {
          if (!validaForm(form, { clave: VALIDA.requerido })) return;
          ocupado(boton, async () => {
            try { await id.conClave(form.elements.clave.value); } catch (x) { falla(x, true); return; }
            hecho = true;
            d.close();
          });
        } else if (!enviado) {
          ocupado(boton, async () => {
            try { await id.mandarCodigo(); } catch (x) { falla(x); return; }
            enviado = true;
            pinta1();
          });
        } else {
          const codigo = form.elements.codigo.value.replace(/\D/g, '');
          if (!/^\d{6}$/.test(codigo)) { errorCampo(form.elements.codigo, t('Son 6 cifras.')); return; }
          ocupado(boton, async () => {
            try { await id.conCodigo(codigo); } catch (x) { falla(x); return; }
            hecho = true;
            d.close();
          });
        }
      };
      (form.querySelector('input') || form.querySelector('button[type=submit]'))?.focus();
      if (d.open) preCaptcha(d);
    };
    document.body.appendChild(d);
    d.addEventListener('close', async () => {
      d.remove();
      if (!hecho) await id.cerrar();
      resolve(hecho ? id : null);
    });
    pinta1();
    d.showModal();
    preCaptcha(d);
    (d.querySelector('input') || d.querySelector('button[type=submit]'))?.focus();
  });
}

// «Cargando más…» (§4zzz-cargas): mientras un «Ver más» pide la parte
// siguiente (lo desactiva quien lo pulsa), la aguja pequeña en su sitio
// (`.mov-ocupado`, sin cambiar de ancho) y `aria-busy` para el lector.
new MutationObserver((cambios) => {
  for (const { target: b } of cambios) {
    if (!b.matches?.('[data-ver-mas]')) continue;
    b.classList.toggle('mov-ocupado', b.disabled);
    if (b.disabled) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
  }
}).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['disabled'] });

/** Un botón que se bloquea mientras trabaja, para no mandar dos veces. */
async function ocupado(boton, trabajo) {
  if (boton.disabled) return;
  // El texto se funde en una rueda y vuelve al acabar, sin que el botón
  // cambie de ancho (como la app); el lector oye «ocupado».
  boton.disabled = true;
  boton.classList.add('mov-ocupado');
  boton.setAttribute('aria-busy', 'true');
  try { await trabajo(); } catch (e) { toast(e.message || amable(''), true); } finally {
    if (boton.isConnected) {
      boton.disabled = false;
      boton.classList.remove('mov-ocupado');
      boton.removeAttribute('aria-busy');
    }
  }
}

/** «Enviar otro código» con su cuenta atrás de 60 s, como la app. */
function reenvio(boton, enviar) {
  let i = null;
  const arranca = () => {
    let falta = 60;
    boton.disabled = true;
    const pinta1 = () => {
      boton.textContent = falta > 0
        ? (EN ? `You can ask for another in ${falta} s` : `Puedes pedir otro en ${falta} s`)
        : t('Enviar otro código');
      boton.disabled = falta > 0;
    };
    pinta1();
    clearInterval(i);
    i = setInterval(() => { falta -= 1; pinta1(); if (falta <= 0) clearInterval(i); }, 1000);
  };
  boton.onclick = async () => { if (await enviar()) arranca(); };
  return arranca;
}

/** Lo que manda la app al crear la cuenta con un código (el texto legal de
 * debajo dice que al continuar se aceptan los términos). */
const DATOS_ALTA = () => ({ terms_accepted: true, terms_version: TERMINOS_VERSION, user_type: 'user', locale: LANG });
const conSiguiente = (ruta, siguiente) => `/cuenta/${ruta}${siguiente ? `?siguiente=${encodeURIComponent(siguiente)}` : ''}`;
const legalCodigo = () => `<p class="muted pie-form">${esc(t('Si es tu primera vez, se creará tu cuenta al entrar. Al continuar aceptas los términos y la política de privacidad.'))}
  <a href="${I18N.web('/terminos', '/en/terms')}" target="_blank">${esc(t('Términos de uso'))}</a> ·
  <a href="${I18N.web('/privacidad', '/en/privacy')}" target="_blank">${esc(t('Política de privacidad'))}</a></p>${notaLegal()}`;

// ── Entrar ────────────────────────────────────────────────────────────────
RUTAS.entrar = async (_p, params) => {
  const siguiente = params.get('siguiente') || '';
  if (YO) return trasEntrar(siguiente);
  const panel = vieneDelPanel();
  pinta(`
    <h1>${esc(t(panel ? 'Entra en tu panel' : 'Entra en Klendar'))}</h1>
    <p class="muted">${esc(t(panel
      ? 'Con la misma cuenta que usas en la app. Si tu negocio todavía no está dado de alta, entra y lo das de alta en un momento.'
      : 'Para guardar planes, tener favoritos y conseguir códigos.'))}</p>
    <form id="f" class="formu" novalidate>
      <label>${esc(t('Correo electrónico'))}<input name="email" type="email" autocomplete="username" required></label>
      <label>${esc(t('Contraseña'))}${campoClave('password', t('Contraseña'), 'current-password')}</label>
      <p class="derecha"><a href="/cuenta/recuperar">${esc(t('¿Has olvidado la contraseña?'))}</a></p>
      <p id="err" class="err" role="alert"></p>
      ${HUECO_CAPTCHA}
      <button class="pill accent" type="submit">${esc(t('Entrar'))}</button>
    </form>
    <div class="alternativas">
      <a class="pill" href="${conSiguiente('codigo-correo', siguiente)}">${esc(t('Entrar con un código por correo'))}</a>
    </div>
    <div id="google" class="google-hueco"></div>
    <p class="muted">${esc(t('¿No tienes cuenta?'))} <a href="${panel ? '/cuenta/registro?para=negocio' : conSiguiente('registro', siguiente)}">${esc(t('Crear cuenta'))}</a></p>
    ${panel ? '' : `<p class="muted pie-form">${esc(t('¿Llevas un negocio? Es la misma cuenta: entra y ve a tu panel desde «Mi negocio».'))}</p>`}`);
  botonGoogle(siguiente, destinoTrasEntrar() || '/cuenta');
  preCaptcha();

  $('#f').onsubmit = (e) => {
    e.preventDefault();
    const form = e.target;
    $('#err').textContent = '';
    if (!validaForm(form, { email: VALIDA.correo, password: (v) => (v ? null : t('Obligatorio')) })) return;
    ocupado(form.querySelector('button[type=submit]'), async () => {
      const robot = await sinRobots();
      if (robot.error) { $('#err').textContent = errAuth(robot.error); return; }
      const email = form.email.value.trim();
      const { error } = await sb.auth.signInWithPassword({ email, password: form.password.value, options: { captchaToken: robot.token } });
      // Sin confirmar el correo (cerró sin hacerlo y vuelve): el código y
      // «Enviar otro código», como tras crear la cuenta (C121).
      if (error && (error.code === 'email_not_confirmed' || /email not confirmed/i.test(error.message || ''))) {
        pantallaConfirma({
          email, destino: `${location.origin}/cuenta`, recienEnviado: false,
          titulo: t('Confirma tu correo'),
          texto: EN ? `You haven't confirmed ${email} yet. Ask for another code and type it here, or open the link in the email.` : `Aún no has confirmado ${email}. Pide otro código y escríbelo aquí, o abre el enlace del correo.`,
          alConfirmar: () => trasEntrar(siguiente),
        });
        return;
      }
      if (error) { $('#err').textContent = errAuth(error); return; }
      toast(t('Dentro'));
      trasEntrar(siguiente);
    });
  };
};

// ── Entrar con un código por correo ───────────────────────────────────────
RUTAS['codigo-correo'] = async (_p, params) => {
  const siguiente = params.get('siguiente') || '';
  pinta(`
    <h1>${esc(t('Entrar sin contraseña'))}</h1>
    <p class="muted" id="sub">${esc(t('Te mandamos un código al correo. Sin contraseñas que recordar.'))}</p>
    <form id="f1" class="formu" novalidate>
      <label>${esc(t('Correo electrónico'))}<input name="email" type="email" autocomplete="username" required></label>
      <p id="err" class="err" role="alert"></p>
      ${HUECO_CAPTCHA}
      <button class="pill accent" type="submit">${esc(EN ? 'Email me the code' : 'Enviarme el código')}</button>
      ${legalCodigo()}
    </form>
    <form id="f2" class="formu" novalidate hidden>
      <label>${esc(t('Código'))}<input name="token" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label>
      <p class="muted">${esc(t('En ese correo también hay un botón: si lo abres en este dispositivo, entras directamente.'))}</p>
      <p class="muted">${esc(t('¿No te llega? Mira en spam o en «Promociones».'))}</p>
      <p id="err2" class="err" role="alert"></p>
      ${HUECO_CAPTCHA}
      <button class="pill accent" type="submit">${esc(t('Entrar'))}</button>
      <div class="acciones">
        <button type="button" class="pill" id="otro">${esc(t('Enviar otro código'))}</button>
        <button type="button" class="pill" id="cambia">${esc(t('Cambiar de correo'))}</button>
      </div>
    </form>`);
  let correo = '';
  const manda = async () => {
    const robot = await sinRobots();
    if (robot.error) { ($('#f2').hidden ? $('#err') : $('#err2')).textContent = errAuth(robot.error); return false; }
    const { error } = await sb.auth.signInWithOtp({
      email: correo,
      options: { shouldCreateUser: true, emailRedirectTo: `${location.origin}/cuenta`, data: DATOS_ALTA(), captchaToken: robot.token },
    });
    if (error) { ($('#f2').hidden ? $('#err') : $('#err2')).textContent = errAuth(error); return false; }
    return true;
  };
  const cuentaAtras = reenvio($('#otro'), manda);
  preCaptcha($('#f1'));
  $('#f1').onsubmit = (e) => {
    e.preventDefault();
    const form = e.target;
    $('#err').textContent = '';
    if (!validaForm(form, { email: VALIDA.correo })) return;
    correo = form.email.value.trim();
    ocupado(form.querySelector('button[type=submit]'), async () => {
      if (!(await manda())) return;
      $('#f1').hidden = true;
      $('#f2').hidden = false;
      preCaptcha($('#f2'));  // para «Enviar otro código»
      $('#sub').textContent = EN ? `We wrote to ${correo}` : `Te hemos escrito a ${correo}`;
      $('#f2').token.focus();
      cuentaAtras();
    });
  };
  $('#cambia').onclick = () => {
    $('#f2').hidden = true; $('#f1').hidden = false;
    preCaptcha($('#f1'));
    $('#sub').textContent = t('Te mandamos un código al correo. Sin contraseñas que recordar.');
  };
  $('#f2').onsubmit = (e) => {
    e.preventDefault();
    const form = e.target;
    $('#err2').textContent = '';
    const token = form.token.value.replace(/\D/g, '');
    if (!/^\d{6}$/.test(token)) { errorCampo(form.token, t('Son 6 cifras.')); return; }
    ocupado(form.querySelector('button[type=submit]'), async () => {
      const { error } = await sb.auth.verifyOtp({ email: correo, token, type: 'email' });
      if (error) { $('#err2').textContent = errAuth(error); return; }
      toast(t('Dentro'));
      trasEntrar(siguiente);
    });
  };
};

// ── Entrar con el teléfono (SMS) ──────────────────────────────────────────
// Lo mismo que la app: prefijo, número, código de seis cifras. Si es la
// primera vez, se crea la cuenta y luego se piden edad y términos.
RUTAS.movil = async (_p, params) => {
  const siguiente = params.get('siguiente') || '';
  // `destino` en la ruta: enlaces antiguos del panel (/cuenta/movil?destino=…).
  const pedido = params.get('destino') || '';
  const destino = rutaInterna(pedido) || destinoTrasEntrar();
  // Con el SMS apagado en Supabase, un enlace antiguo a /cuenta/movil llevaría a un
  // formulario que siempre falla: mejor la pantalla de entrar.
  if (!(await proveedores()).phone) return RUTAS.entrar(_p, params);
  const PREFIJOS = ['+34', '+351', '+33', '+44', '+39', '+49'];
  pinta(`
    <h1>${esc(t('Entrar con el teléfono'))}</h1>
    <p class="muted" id="sub">${esc(t('Te mandamos un código por SMS. Sin contraseñas.'))}</p>
    <form id="f1" class="formu" novalidate>
      <div class="fila-tel">
        <label>${esc(t('País'))}<select name="prefijo">${PREFIJOS.map((x) => `<option>${x}</option>`).join('')}</select></label>
        <label>${esc(t('Número de teléfono'))}<input name="numero" type="tel" inputmode="tel" autocomplete="tel-national" required></label>
      </div>
      <p id="err" class="err" role="alert"></p>
      ${HUECO_CAPTCHA}
      <button class="pill accent" type="submit">${esc(t('Enviarme el código'))}</button>
      ${legalCodigo()}
    </form>
    <form id="f2" class="formu" novalidate hidden>
      <label>${esc(t('Código'))}<input name="token" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label>
      <p id="err2" class="err" role="alert"></p>
      ${HUECO_CAPTCHA}
      <button class="pill accent" type="submit">${esc(t('Entrar'))}</button>
      <div class="acciones">
        <button type="button" class="pill" id="otro">${esc(t('Enviar otro código'))}</button>
        <button type="button" class="pill" id="cambia">${esc(t('Cambiar de número'))}</button>
      </div>
    </form>`);
  let telefono = '';
  const manda = async () => {
    const robot = await sinRobots();
    if (robot.error) { ($('#f2').hidden ? $('#err') : $('#err2')).textContent = errAuth(robot.error); return false; }
    const { error } = await sb.auth.signInWithOtp({ phone: telefono, options: { data: DATOS_ALTA(), captchaToken: robot.token } });
    if (error) { ($('#f2').hidden ? $('#err') : $('#err2')).textContent = errAuth(error); return false; }
    return true;
  };
  const cuentaAtras = reenvio($('#otro'), manda);
  preCaptcha($('#f1'));
  $('#f1').onsubmit = (e) => {
    e.preventDefault();
    const form = e.target;
    $('#err').textContent = '';
    const numero = form.numero.value.replace(/[\s.-]/g, '');
    if (!validaForm(form, { numero: () => (/^\d{6,12}$/.test(numero) ? null : t('Escribe un número válido')) })) return;
    telefono = `${form.prefijo.value}${numero}`;
    ocupado(form.querySelector('button[type=submit]'), async () => {
      if (!(await manda())) return;
      $('#f1').hidden = true; $('#f2').hidden = false;
      preCaptcha($('#f2'));  // para «Enviar otro código»
      $('#sub').textContent = EN ? `We sent a text to ${telefono}` : `Te hemos enviado un SMS a ${telefono}`;
      $('#f2').token.focus();
      cuentaAtras();
    });
  };
  $('#cambia').onclick = () => {
    $('#f2').hidden = true; $('#f1').hidden = false;
    preCaptcha($('#f1'));
    $('#sub').textContent = t('Te mandamos un código por SMS. Sin contraseñas.');
  };
  $('#f2').onsubmit = (e) => {
    e.preventDefault();
    const form = e.target;
    $('#err2').textContent = '';
    const token = form.token.value.replace(/\D/g, '');
    if (!/^\d{6}$/.test(token)) { errorCampo(form.token, t('Son 6 cifras.')); return; }
    ocupado(form.querySelector('button[type=submit]'), async () => {
      const { error } = await sb.auth.verifyOtp({ phone: telefono, token, type: 'sms' });
      if (error) { $('#err2').textContent = errAuth(error); return; }
      toast(t('Dentro'));
      if (destino) { location.href = destino; return; }
      vuelve(siguiente);
    });
  };
};

/** «Revisa tu correo»: el código de 6 cifras del correo de confirmación y
 * «Enviar otro código» (el mismo correo, con enlace y código; 60 s entre uno
 * y otro). Al crear la cuenta (el primero acaba de salir: la cuenta atrás
 * empieza ya) y al entrar con un correo sin confirmar (C121, revisión del
 * 3-12: antes solo decía «Confirma tu correo» y nada más; se puede pedir ya).
 * Como la app. */
function pantallaConfirma({ email, destino, recienEnviado, titulo, texto, alConfirmar }) {
  pinta(`<h1>${esc(titulo)}</h1>
    <p class="muted">${esc(texto)}</p>
    <form id="fc" class="formu" novalidate>
      <label>${esc(t('Código de 6 cifras'))}
        <input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}"></label>
      <p id="errc" class="err" role="alert"></p>
      ${HUECO_CAPTCHA}
      <button class="pill accent" type="submit">${esc(t('Confirmar'))}</button>
      <div class="acciones"><button type="button" class="pill" id="otro">${esc(t('Enviar otro código'))}</button></div>
    </form>
    <p class="muted">${esc(t('¿No te llega? Mira en spam o en «Promociones».'))} <a href="/cuenta/entrar">${esc(t('Ir a entrar'))}</a></p>`);
  I18N.translate(view);
  preCaptcha();  // para «Enviar otro código»
  const arranca = reenvio($('#otro'), async () => {
    $('#errc').textContent = '';
    const otroRobot = await sinRobots();
    if (otroRobot.error) { $('#errc').textContent = errAuth(otroRobot.error); return false; }
    const r = await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: destino, captchaToken: otroRobot.token } });
    if (r.error) { $('#errc').textContent = errAuth(r.error); return false; }
    toast(t('Te hemos mandado el código'));
    return true;
  });
  if (recienEnviado) arranca();
  $('#fc').onsubmit = (ev) => {
    ev.preventDefault();
    const fc = ev.target;
    $('#errc').textContent = '';
    const code = fc.code.value.replace(/\D/g, '');
    if (!/^\d{6}$/.test(code)) { errorCampo(fc.code, t('Son 6 cifras.')); return; }
    ocupado(fc.querySelector('button[type=submit]'), async () => {
      const r = await sb.auth.verifyOtp({ email, token: code, type: 'signup' });
      if (r.error) { $('#errc').textContent = errAuth(r.error); return; }
      toast(t('Cuenta confirmada'));
      alConfirmar();
    });
  };
}

// ── Registrarse ───────────────────────────────────────────────────────────
// Lo mismo que pide la app: nombre, fecha de nacimiento (18 años o más),
// términos y, aparte, si quiere novedades.
RUTAS.registro = async (_p, params) => {
  const siguiente = params.get('siguiente') || '';
  // Desde «Acceso para negocios»: al terminar, al alta del negocio.
  const negocio = params.get('para') === 'negocio';
  // klendar.app/alta con la sesión ya abierta: al panel, sin pedir otra cuenta.
  if (YO && negocio) return trasEntrar(siguiente);
  const destino = negocio ? `${location.origin}/panel?alta=1` : `${location.origin}/cuenta`;
  pinta(`
    <h1>${esc(t(negocio ? 'Crea tu cuenta de negocio' : 'Crea tu cuenta'))}</h1>
    <p class="muted">${esc(t(negocio
      ? 'Primero tu cuenta personal (la misma para la web y la app). Justo después das de alta tu negocio.'
      : 'Un minuto y estás dentro. Es la misma cuenta para la web y para la app.'))}</p>
    <form id="f" class="formu" novalidate>
      <label>${esc(t('Nombre'))}<input name="name" autocomplete="name" maxlength="100" required></label>
      <label>${esc(t('Correo electrónico'))}<input name="email" type="email" autocomplete="email" required></label>
      <label>${esc(t('Contraseña'))}${campoClave('password', t('Contraseña'), 'new-password')}
        <small>${esc(t('Mínimo 8 caracteres'))}</small></label>
      <label>${esc(t('Fecha de nacimiento'))}${campoNacimiento()}
        <small>${esc(t('Para comprobar que tienes 18 años o más. Si quieres, más adelante te preguntamos si te avisamos del regalo de cumpleaños de tus favoritos.'))}</small></label>
      ${casillaTerminos({ estadisticas: true })}
      <p id="err" class="err" role="alert"></p>
      ${HUECO_CAPTCHA}
      <button class="pill accent" type="submit">${esc(t('Crear cuenta'))}</button>
    </form>
    <div id="google" class="google-hueco"></div>
    <p class="muted">${esc(t('¿Ya tienes cuenta?'))} <a href="${conSiguiente('entrar', siguiente)}">${esc(t('Entra'))}</a></p>`);
  botonGoogle(negocio ? '' : siguiente, negocio ? '/panel?alta=1' : '/cuenta');
  activaNacimiento($('#f').elements.birth);
  casillaNovedades($('#f'));
  preCaptcha();

  $('#f').onsubmit = (e) => {
    e.preventDefault();
    const form = e.target;
    const err = $('#err');
    err.textContent = '';
    // Las mismas comprobaciones que la app (AuthForm).
    const ok = validaForm(form, {
      name: VALIDA.nombre,
      email: VALIDA.correo,
      password: VALIDA.clave,
      birth: VALIDA.nacimiento,
      terms: VALIDA.terminos,
    });
    if (!ok) return;
    const email = form.email.value.trim();
    const nac = isoDeFecha(form.birth.value);
    ocupado(form.querySelector('button[type=submit]'), async () => {
      // El nombre se ve en reseñas y amigos: sin insultos ni palabrotas (la
      // base lo dejaría vacío). Sin conexión se da por bueno.
      let nombreOk = true;
      try {
        const { data: sirve } = await sb.rpc('display_name_allowed', { p_name: form.elements.name.value.trim() });
        nombreOk = sirve !== false;
      } catch { /* sin conexión: lo mira la base al crear la cuenta */ }
      if (!nombreOk) { err.textContent = t('Ese nombre no está permitido: no puede tener insultos ni palabras malsonantes. Elige otro.'); return; }
      const robot = await sinRobots();
      if (robot.error) { $('#err').textContent = errAuth(robot.error); return; }
      const { data, error } = await sb.auth.signUp({
        email,
        password: form.password.value,
        options: {
          captchaToken: robot.token,
          emailRedirectTo: destino,
          data: {
            display_name: form.elements.name.value.trim(),
            birth_date: nac,
            terms_accepted: true,
            terms_version: TERMINOS_VERSION,
            marketing_consent: form.marketing.checked,
            // R2 (P-14): solo si la casilla lo decía (news_push encendido).
            ...(form.marketing.checked && form.marketing.dataset.push === '1' ? { marketing_push_consent: true } : {}),
            analytics_consent: form.estadisticas.checked,
            user_type: 'user',
            locale: LANG,
          },
        },
      });
      if (error) { err.textContent = errAuth(error); return; }
      // Con un correo que ya tenía cuenta, Supabase contesta como si nada (un
      // usuario sin `identities` ni sesión) y no manda ningún correo: se dice
      // aquí, en vez de esperar uno que no llega (revisión 9-11, D3).
      if (!data.session && Array.isArray(data.user?.identities) && !data.user.identities.length) {
        err.innerHTML = `${esc(t('Ya existe una cuenta con ese correo'))} · <a href="${esc(conSiguiente('entrar', siguiente))}">${esc(t('Ir a entrar'))}</a>`;
        return;
      }
      if (!data.session) {
        // El correo lleva enlace y código: el código sirve si lo abres en otro
        // dispositivo (el ordenador aquí, el correo en el móvil).
        pantallaConfirma({
          email, destino, recienEnviado: true,
          titulo: t('Revisa tu correo'),
          texto: EN ? `We've sent an email to ${email} with a link and a 6-digit code. Open the link or type the code here.` : `Te hemos enviado un correo a ${email} con un enlace y un código de 6 cifras. Abre el enlace o escribe aquí el código.`,
          alConfirmar: () => { if (negocio) location.href = '/panel?alta=1'; else vuelve(siguiente); },
        });
        return;
      }
      toast(t('Cuenta creada'));
      if (negocio) { location.href = '/panel?alta=1'; return; }
      vuelve(siguiente);
    });
  };
};

// ── Recuperar la contraseña ───────────────────────────────────────────────
RUTAS.recuperar = async () => {
  pinta(`
    <h1>${esc(t('Recuperar contraseña'))}</h1>
    <p class="muted">${esc(t('Te enviamos un enlace para crear una nueva.'))}</p>
    <form id="f" class="formu" novalidate>
      <label>${esc(t('Correo electrónico'))}<input name="email" type="email" autocomplete="username" required></label>
      <p id="err" class="err" role="alert"></p>
      ${HUECO_CAPTCHA}
      <button class="pill accent" type="submit">${esc(t('Enviar enlace'))}</button>
    </form>`);
  preCaptcha();
  $('#f').onsubmit = (e) => {
    e.preventDefault();
    const form = e.target;
    $('#err').textContent = '';
    if (!validaForm(form, { email: VALIDA.correo })) return;
    const email = form.email.value.trim();
    ocupado(form.querySelector('button[type=submit]'), async () => {
      const robot = await sinRobots();
      if (robot.error) { $('#err').textContent = errAuth(robot.error); return; }
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/cuenta/nueva-clave`, captchaToken: robot.token });
      // Se dice lo mismo exista o no la cuenta (Supabase no da pistas de quién
      // está); sí se avisa si no hay red o si se ha pedido demasiadas veces.
      if (error) { $('#err').textContent = errAuth(error); return; }
      pinta(`<h1>${esc(t('Enlace enviado'))}</h1>
        <p class="muted">${esc(EN ? `If ${email} has an account, it'll get an email in a few seconds. Check spam too.`
          : `Si ${email} tiene cuenta, recibirá un correo en unos segundos. Mira también en spam.`)}</p>
        <p><a class="pill" href="/cuenta/entrar">${esc(t('Ir a entrar'))}</a></p>`);
      I18N.translate(view);
    });
  };
};

RUTAS['nueva-clave'] = async (_p, params) => {
  if (!YO) return RUTAS.recuperar();
  // Desde Ajustes («Formas de entrar») se vuelve allí al guardar.
  const siguiente = /^[a-z-]+$/.test(params?.get('siguiente') || '') ? params.get('siguiente') : '';
  // Por el enlace de recuperación (aquí, o desde el panel o el admin, que
  // traen la sesión recién abierta) no se pide la contraseña vieja. Desde
  // Ajustes, o sin venir de ese enlace, primero «Confirma que eres tú».
  const recuperando = siguiente !== 'ajustes'
    && (RECUPERANDO || await window.KL_IDENTIDAD?.reciente(sb, ['recovery', 'otp', 'magiclink'], 600));
  pinta(`
    <h1>${esc(t('Nueva contraseña'))}</h1>
    <p class="muted">${esc(t('Elige una que no uses en otros sitios.'))}</p>
    <form id="f" class="formu" novalidate>
      <label>${esc(t('Nueva contraseña'))}${campoClave('p1', t('Nueva contraseña'), 'new-password')}
        <small>${esc(t('Mínimo 8 caracteres'))}</small></label>
      <p id="err" class="err" role="alert"></p>
      <button class="pill accent" type="submit">${esc(t('Guardar contraseña'))}</button>
    </form>`);
  $('#f').onsubmit = (e) => {
    e.preventDefault();
    const form = e.target;
    $('#err').textContent = '';
    const ok = validaForm(form, {
      p1: VALIDA.clave,
    });
    if (!ok) return;
    ocupado(form.querySelector('button[type=submit]'), async () => {
      if (recuperando) {
        // El enlace da una sesión `aal1`: con 2FA, primero el código.
        if (!await cuentaSegundoPaso(sb)) return;
        const { error } = await sb.auth.updateUser({ password: form.p1.value });
        if (error) { $('#err').textContent = errAuth(error); return; }
      } else {
        const id = await confirmaIdentidad();
        if (!id) return;
        try {
          if (!await cuentaSegundoPaso(id.cliente)) return;
          await id.cambiarClave(form.p1.value);
        } catch (x) {
          $('#err').textContent = errAuth(x);
          return;
        } finally {
          await id.cerrar();
        }
      }
      RECUPERANDO = false;
      toast(t(siguiente ? 'Contraseña guardada' : 'Contraseña actualizada'));
      // Desde el panel de negocios se vuelve al panel; desde el admin, a su
      // pantalla de entrar (tiene su propia sesión: ver admin.js).
      const pedido = new URLSearchParams(location.search).get('destino');
      // El admin vive en la raíz de admin.klendar.app (§4zzz-admindom; en
      // local, admin.localhost con el mismo puerto): `destino=/admin` va allí,
      // sin barra final (§4zzz-adminlimpio).
      const alAdmin = () => (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)
        ? `${location.protocol}//admin.localhost${location.port ? `:${location.port}` : ''}` : 'https://admin.klendar.app');
      const destino = rutaInterna(pedido) || (/^\/admin\/?$/.test(pedido || '') ? alAdmin() : '');
      if (destino) { location.href = destino; return; }
      vuelve(siguiente);
    });
  };
};

// ── Tarjeta de publicación, como en la agenda ─────────────────────────────
/** «Para favoritos» / «Para clientes»: una publicación que solo ve quien
 * tiene el negocio en favoritos o sellos en sus tarjetas. */
const etiquetaExclusiva = (aud) => (aud === 'favorites' ? t('Para favoritos') : aud === 'customers' ? t('Para clientes') : '');

/** Una exclusiva que no es para ti (al pedir el código o reservar): de
 * quién es, qué hace falta y el botón para conseguirlo, como en la app. */
function pintaExclusiva(aud, negocioId, negocio) {
  const fav = aud !== 'customers';
  const n = negocio || '';
  pinta(`
    <div class="ticket">
      <p class="hecho-ic" aria-hidden="true">${ic('lock')}</p>
      <h1>${esc(fav
        ? (EN ? `Exclusive for people who have ${n} in their favourites` : `Exclusiva para quien tiene ${n} en favoritos`)
        : (EN ? `Exclusive for ${n}'s customers` : `Exclusiva para clientes de ${n}`))}</h1>
      <p class="muted">${esc(fav
        ? (EN ? `This offer is only for people who have ${n} in their favourites.` : `Esta oferta es solo para quien tiene ${n} en favoritos.`)
        : (EN ? `This offer is only for customers with stamps from ${n}.` : `Esta oferta es solo para clientes con sellos de ${n}.`))}</p>
      ${fav ? '' : `<p class="muted">${esc(t('Es para quien tiene sellos en alguna de sus tarjetas. Consigue el primero canjeando una de sus ofertas o con el QR del local.'))}</p>`}
      <p class="acciones">
        ${negocioId ? (fav
          ? `<a class="pill accent" href="/cuenta/seguir/${esc(negocioId)}">${ic('favorite')} ${esc(t('Añadir a favoritos'))}</a>`
          : `<a class="pill accent" href="${pre}/b/${esc(negocioId)}">${ic('storefront')} ${esc(t('Ver el negocio'))}</a>`) : ''}
        <a class="pill" href="/cuenta">${esc(t('Volver'))}</a>
      </p>
    </div>`);
}

/** Las categorías (`id` y `slug`) para el hueco sin foto (§4zzz-sinfoto):
 * una vez por visita; si fallan, el hueco sale con la tienda. */
let catsSinFotoP = null;
const catsSinFoto = () => (catsSinFotoP ||= sb.from('categories').select('id, slug')
  .then((r) => globalThis.KlendarSinFoto?.categorias(r.data || []), () => {}));

/** Sin foto ni logo, el hueco de siempre (como `NoPhoto` en la app): el icono
 * de la categoría [categoria] (de la publicación o del negocio; sin ella, la
 * tienda) y las iniciales de [nombre]. */
const sinFoto = (categoria, nombre) => (globalThis.KlendarSinFoto
  ? globalThis.KlendarSinFoto.html({ categoria, nombre, clase: 'ph' })
  : `<span class="ph">${ic('storefront')}</span>`);

function tarjeta(o, tz) {
  // (La genérica de la agenda pública no es una foto: assets/tarjeta.js, `arteDe`.)
  const img = (o.images || []).find((u) => !/\.(mp4|mov|webm)(\?|$)/i.test(u) && !/\/business-images\/agenda\//.test(u));
  // Si acaba otro día, el final lleva también el día (como en la app).
  const diaMes = { day: 'numeric', month: 'numeric' };
  const mismoDia = fecha(o.redeem_start_at, diaMes, tz) === fecha(o.redeem_end_at, diaMes, tz);
  const cuando = o.kind === 'future_event' ? fecha(o.event_at, undefined, tz)
    : `${fecha(o.redeem_start_at, undefined, tz)} – ${mismoDia ? fecha(o.redeem_end_at, { hour: '2-digit', minute: '2-digit' }, tz) : fecha(o.redeem_end_at, undefined, tz)}`;
  const tag = beneficio(o.discount, o.price_cents, o.currency);
  const exclusiva = etiquetaExclusiva(o.audience);
  return `<a class="ocard" href="${pre}/o/${esc(o.id)}" data-o="${esc(o.id)}">
    ${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : sinFoto(o.category_id, o.business_name)}
    <span class="ocard-body"><b>${esc(o.title)}</b>
      <span class="muted">${esc(o.business_name || '')}</span>
      <span class="ocard-meta">${tag ? `<span class="tag">${esc(tag)}</span>` : ''}${exclusiva ? `<span class="tag off">${esc(exclusiva)}</span>` : ''}<span class="muted">${esc(cuando)}</span></span>
    </span></a>`;
}

// ── Lo tuyo en cada tarjeta ───────────────────────────────────────────────
// Como la app y la web pública (Iván, 25-11; `my_offer_states`): con tu
// código o tu plaza vivos, «Ver tu código» / «Ver tu entrada» y la tarjeta
// lleva al código; con todos los usos gastados, «Ya la canjeaste» / «Ya has
// entrado» en gris. Mira las tarjetas que se pintan (también las que llegan
// con «Ver más»), de una vez por tanda.
const MIO_MAX = 300;
let mioEspera = null;
function misEstados() {
  mioEspera = null;
  const tarjetas = [...view.querySelectorAll('a.ocard[data-o]:not([data-mio])')];
  const ids = [...new Set(tarjetas.map((a) => a.getAttribute('data-o')))].slice(0, MIO_MAX);
  if (!ids.length || !sb) return;
  tarjetas.forEach((a) => a.setAttribute('data-mio', ''));
  llamar('my_offer_states', { p_offers: ids }).then((filas) => {
    (filas || []).forEach((f) => {
      const vivo = f.state === 'code' && Date.parse(f.expires_at) > Date.now();
      if (!vivo && f.state !== 'used_up') return;
      const evento = f.kind === 'future_event';
      view.querySelectorAll(`a.ocard[data-o="${f.offer_id}"]`).forEach((a) => {
        if (a.querySelector('.tag-mio')) return;
        const meta = a.querySelector('.ocard-meta') || a.querySelector('.ocard-body') || a;
        const tag = document.createElement('span');
        tag.className = vivo ? 'tag tag-mio' : 'tag off tag-mio';
        tag.textContent = vivo ? t(evento ? 'Ver tu entrada' : 'Ver tu código') : t(evento ? 'Ya has entrado' : 'Ya la canjeaste');
        meta.prepend(tag);
        a.setAttribute('data-mio', vivo ? 'code' : 'used_up');
        if (vivo) a.setAttribute('href', `/cuenta/codigo/${encodeURIComponent(f.offer_id)}`);
      });
    });
  }).catch(() => { /* sin la función (o sin red): las tarjetas tal cual */ });
}
new MutationObserver(() => {
  if (!mioEspera && view.querySelector('a.ocard[data-o]:not([data-mio])')) mioEspera = setTimeout(misEstados, 80);
}).observe(view, { childList: true, subtree: true });

// ── Tus planes ────────────────────────────────────────────────────────────
// Como «Planes» en la app (my_plans_screen): lo guardado y lo canjeado en
// tres bloques. «En curso»: los códigos vivos (pedidos y sin caducar).
// «Próximos»: lo guardado que aún no ha pasado. «Pasados»: los canjes hechos
// y lo guardado que ya pasó, de lo más reciente a lo más antiguo.
/** La reserva con las respuestas y el teléfono de las pantallas de antes en la
 * misma llamada (`start_booking`, revisión 3-12 A34): sin red no se guarda
 * nada y se vuelve a intentar con lo mismo (no se gastan hasta que sale). Con
 * una base sin la función, `start_redemption` y `junta: false`. */
async function reservaJunta(id, plazas, rp) {
  const pendR = typeof miraRespuestas === 'function' ? miraRespuestas(id) : null;
  const pendC = typeof miraContacto === 'function' ? miraContacto(id) : null;
  // Sin respuestas ni teléfono que mandar, la reserva de siempre (como la app).
  // Las de cada persona de más (A38) van en `_p`.
  const conGente = pendR?.answers ? { ...pendR.answers, ...(pendR.people?.length ? { _p: pendR.people } : {}) } : null;
  const hay = (conGente && Object.keys(conGente).length) || pendC?.shown;
  if (!hay) return { ...(await llamar('start_redemption', { p_offer_id: id, p_seats: plazas, p_rp: rp || null })), junta: false };
  try {
    const r = await llamar('start_booking', {
      p_offer_id: id, p_seats: plazas, p_rp: rp || null,
      p_answers: conGente && Object.keys(conGente).length ? conGente : null,
      p_consents: pendR?.consents || [],
      p_contact_shown: !!pendC?.shown, p_phone: pendC?.shown ? pendC.phone || null : null,
    });
    return { ...r, junta: true };
  } catch (e) {
    if (!/could not find the function|start_booking/i.test(`${e.clave || ''} ${e.message || ''}`)) throw e;
    return { ...(await llamar('start_redemption', { p_offer_id: id, p_seats: plazas, p_rp: rp || null })), junta: false };
  }
}

/** Cuándo «pasa» algo guardado: lo que dice la base (`moment`): un evento, al
 * terminar (su hora de fin o el cierre del local, `offer_ends_at`, revisión
 * 3-12 A21; antes, al empezar); una oferta, al acabar el canje. Sin fecha, se
 * da por próximo (como la app). */
const momentoPlan = (o) => {
  const iso = o.moment || (o.kind === 'future_event' ? o.event_end_at || o.event_at : o.redeem_end_at);
  return iso ? new Date(iso).getTime() : null;
};
// Lo guardado que ya pasó llega por partes: 20 y «Ver más» (cursor `moment`,
// `id` de `my_saved_offers`); lo próximo, entero.
const PASADOS_POR_PARTE = 20;
const pasadosParte = (ultimo) => llamar('my_saved_offers', {
  p_when: 'past', p_limit: PASADOS_POR_PARTE, ...(ultimo ? { p_before: ultimo.moment, p_before_id: ultimo.id } : {}),
});
/** «Lista · Calendario» arriba de Planes, como la app. */
const vistasPlanes = (cal) => `<nav class="vistas pl-vistas" aria-label="${esc(t('Tus planes'))}">
  <a class="vista${cal ? '' : ' on'}" href="/cuenta/planes"${cal ? '' : ' aria-current="page"'}><span>${esc(t('Lista'))}</span></a>
  <a class="vista${cal ? ' on' : ''}" href="/cuenta/planes?vista=calendario"${cal ? ' aria-current="page"' : ''}><span>${esc(t('Calendario'))}</span></a></nav>`;
const dosCifras = (n) => String(n).padStart(2, '0');
/** El día (AAAA-MM-DD) de una fecha, en la hora de este navegador (como la app). */
const diaLocal = (d) => `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`;
// El día va de 6:00 a 6:00 (revisión del 3-12, A6+A22; como la app y la
// base): la fiesta de la 1:00 del sábado es del viernes; lo de las 00:00
// justas («todo el día»), de su día. `diaNocheFin`: el fin justo a las 6:00
// no cuenta el día siguiente.
const diaNoche = (d) => {
  const x = new Date(d);
  if (!x.getHours() && !x.getMinutes() && !x.getSeconds() && !x.getMilliseconds()) return diaLocal(x);
  return diaLocal(new Date(x.getFullYear(), x.getMonth(), x.getDate(), x.getHours() - 6, x.getMinutes()));
};
const diaNocheFin = (d) => diaNoche(new Date(new Date(d).getTime() - 1));
const mesMas = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}`; };

/** Planes en calendario (como la app): puntos en los días con eventos
 * guardados (tinta) y con ofertas, códigos activos o canjes (coral); debajo,
 * lo de ese día. Del mes de hace un año al de dentro de un año. */
// ── Encargos, listas de espera y grupos en Planes (revisión del 3-12, A23) ──
// Como la app (`PlansExtras`): los encargos vivos, las listas de espera en las
// que estás (con la plaza que se te guarda; `my_waitlists`, sin la migración
// 20261298400000 no sale ninguna) y los grupos aceptados de hoy en adelante.
function planesExtras(encargos, esperas, grupos) {
  // De madrugada, lo de esta noche aún es de hoy (hasta las 6:00).
  const hoy = diaNoche(new Date(Date.now() - 1));
  return {
    encargos: (Array.isArray(encargos) ? encargos : []).filter((x) => encargoVivo(x))
      .sort((a, b) => String(a.pickup_day).localeCompare(String(b.pickup_day))),
    esperas: Array.isArray(esperas) ? esperas : [],
    grupos: (Array.isArray(grupos) ? grupos : []).filter((g) => g.status === 'accepted' && String(g.event_date || '').slice(0, 10) >= hoy)
      .sort((a, b) => String(a.event_date).localeCompare(String(b.event_date))),
  };
}
const esperaCuando = (w) => (w.kind === 'future_event' ? w.event_at : (w.redeem_start_at || w.redeem_end_at));
const filaEncargoPlan = (p) => `<a class="ocard" href="${pre}/cuenta/encargo/${esc(p.id)}" data-plan-encargo="${esc(p.id)}">
    <span class="ocard-body"><b>${esc(encargoQue(p))}</b>
      <span class="muted">${esc(p.business_name)} · ${esc(encargoDia(p.pickup_day))} · ${esc(p.slot_start)}–${esc(p.slot_end)}</span>
      <span class="ocard-meta"><span class="tag">${esc(encargoEstado(p.status))}</span></span></span>${ic('qr_code_2')}</a>`;
function filaEsperaPlan(w, tz) {
  const hora = w.state === 'notified' && w.notified_until
    ? fecha(w.notified_until, { hour: '2-digit', minute: '2-digit' }, tz) : '';
  const estado = hora
    ? t('Te hemos avisado de una plaza libre y te la guardamos hasta las {time}. Si no la coges, vuelves a la lista.').replace('{time}', hora)
    : (Number(w.party) > 1 ? t('Estás en la lista de espera para {n} personas').replace('{n}', w.party) : t('Estás en la lista de espera'));
  return `<a class="ocard" href="${pre}/o/${esc(w.offer_id)}" data-plan-espera="${esc(w.offer_id)}">
    <span class="ocard-body"><b>${esc(w.title)}</b>
      <span class="muted">${esc(w.business_name || '')}${esperaCuando(w) ? ` · ${esc(fecha(esperaCuando(w), undefined, tz))}` : ''}</span>
      <span class="ocard-meta"><span class="tag${hora ? '' : ' off'}">${esc(estado)}</span></span></span>${ic(hora ? 'event_available' : 'hourglass_empty')}</a>`;
}
const filaGrupoPlan = (g) => `<a class="ocard grupo-pet" href="/cuenta/grupos/${esc(g.id)}" data-plan-grupo="${esc(g.id)}">
    <span class="ph">${grupoIc(24)}</span>
    <span class="ocard-body"><b>${esc(KGr.linea(g, grupoLang()))}</b>
      <span class="muted">${esc((g.targets || []).filter((x) => x.status === 'accepted').map((x) => x.business?.name).filter(Boolean).join(', '))}</span>
      <span class="ocard-meta"><span class="tag">${esc(GS().status.accepted || 'accepted')}</span></span>
    </span>${ic('chevron_right')}</a>`;

function planesCalendario({ saved, reds, zona, params, extras = planesExtras() }) {
  // De madrugada, «Hoy» aún es ayer (A6+A22).
  const hoy = diaNoche(new Date(Date.now() - 1));
  const hoyMes = hoy.slice(0, 7);
  const min = mesMas(hoyMes, -12);
  const max = mesMas(hoyMes, 12);
  const pedidoDia = /^\d{4}-\d{2}-\d{2}$/.test(params.get('dia') || '') ? params.get('dia') : '';
  const pedidoMes = /^\d{4}-\d{2}$/.test(params.get('mes') || '') ? params.get('mes') : '';
  const mes = [pedidoMes || pedidoDia.slice(0, 7) || hoyMes].map((m) => (m < min ? min : m > max ? max : m))[0];
  const dia = pedidoDia && pedidoDia.startsWith(mes) ? pedidoDia : hoy.startsWith(mes) ? hoy : `${mes}-01`;
  const porDia = new Map();
  const pon = (d, tipo, html, codigoDe) => {
    if (!porDia.has(d)) porDia.set(d, { ev: 0, fl: 0, filas: [], codigos: new Set() });
    const x = porDia.get(d);
    x[tipo] += 1;
    if (html) x.filas.push(html);
    if (codigoDe) x.codigos.add(codigoDe);
  };
  // Lo guardado que ese día ya sale con su código, vivo o usado: una sola vez
  // (como la app). Si es un evento, con el punto de «Eventos».
  const ponGuardado = (d, tipo, o) => {
    const x = porDia.get(d);
    if (!x?.codigos.has(o.id)) { pon(d, tipo, tarjeta(o, zona(o))); return; }
    if (tipo === 'ev') { x.codigos.delete(o.id); x.ev += 1; x.fl -= 1; }
  };
  for (const r of reds.filter((x) => x.status === 'validated')) {
    pon(diaNoche(r.validated_at || r.created_at), 'fl', filaCanje(r, zona(r)), r.offer_id);
  }
  // Un código activo cuenta el día de su oferta: el del evento, o hoy si es
  // de una oferta (se pide mientras dura). Antes ese día no se marcaba.
  const ya = Date.now();
  for (const r of reds.filter((x) => x.status === 'pending' && new Date(x.expires_at).getTime() > ya)) {
    pon(diaNoche(r.event_at || r.created_at), 'fl', filaCanje(r, zona(r)), r.offer_id);
  }
  for (const o of saved) {
    if (o.kind === 'future_event' && o.event_at) { ponGuardado(diaNoche(o.event_at), 'ev', o); continue; }
    if (!o.redeem_start_at || !o.redeem_end_at) continue;
    const [y0, m0, d0] = diaNoche(o.redeem_start_at).split('-').map(Number);
    const d = new Date(y0, m0 - 1, d0, 12);
    const fin = diaNocheFin(o.redeem_end_at);
    for (let i = 0; i < 31 && diaLocal(d) <= fin; i++) {
      ponGuardado(diaLocal(d), 'fl', o);
      d.setDate(d.getDate() + 1);
    }
  }
  // Encargos, listas de espera y grupos (A23): un punto el día que toca.
  for (const p of extras.encargos) pon(String(p.pickup_day).slice(0, 10), 'ev', filaEncargoPlan(p));
  for (const w of extras.esperas) {
    if (esperaCuando(w)) pon(diaNoche(esperaCuando(w)), 'ev', filaEsperaPlan(w, zona(w)));
  }
  for (const g of extras.grupos) pon(String(g.event_date).slice(0, 10), 'ev', filaGrupoPlan(g));
  const [y, m] = mes.split('-').map(Number);
  const diasMes = new Date(y, m, 0).getDate();
  const hueco = (new Date(y, m - 1, 1).getDay() + 6) % 7; // lunes = 0
  const enlace = (q) => `/cuenta/planes?vista=calendario&${new URLSearchParams(q)}`;
  const largo = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(LOC, { weekday: 'long', day: 'numeric', month: 'long' });
  const mesTitulo = new Date(y, m - 1, 15).toLocaleDateString(LOC, { month: 'long', year: 'numeric' });
  const semana = [...Array(7)].map((_, i) => new Date(2026, 9, 5 + i).toLocaleDateString(LOC, { weekday: 'short' }).replace('.', ''));
  const celdas = [];
  for (let i = 0; i < hueco; i++) celdas.push('<span class="pl-dia" aria-hidden="true"></span>');
  for (let d = 1; d <= diasMes; d++) {
    const iso = `${mes}-${dosCifras(d)}`;
    const x = porDia.get(iso);
    const puntos = x ? `<span class="pl-puntos" aria-hidden="true">${x.ev ? '<i class="pe"></i>' : ''}${x.fl ? '<i class="pf"></i>' : ''}</span>` : '';
    const n = x ? x.filas.length : 0;
    celdas.push(`<a class="pl-dia${iso === hoy ? ' hoy' : ''}${iso === dia ? ' sel' : ''}" href="${esc(enlace({ mes, dia: iso }))}"
      aria-label="${esc(`${largo(iso)}: ${n}`)}"${iso === dia ? ' aria-current="date"' : ''}>${d}${puntos}</a>`);
  }
  const delDia = porDia.get(dia)?.filas || [];
  const titulo = dia === hoy ? `${t('Hoy')} · ${largo(dia)}` : largo(dia).charAt(0).toUpperCase() + largo(dia).slice(1);
  // El día de antes y el de después (B8, como la app): en los límites del
  // calendario (del 1 del mes de hace un año al último del de dentro de uno).
  const masDia = (iso, n) => { const [a, b, c] = iso.split('-').map(Number); return diaLocal(new Date(a, b - 1, c + n)); };
  const [maxY, maxM] = max.split('-').map(Number);
  const diaAnt = masDia(dia, -1) >= `${min}-01` ? masDia(dia, -1) : null;
  const diaSig = masDia(dia, 1) <= diaLocal(new Date(maxY, maxM, 0)) ? masDia(dia, 1) : null;
  // La cabecera del mes, la misma en toda la web (/assets/mes-selector.js):
  // ‹ el mes ▾ (Hoy) ›. El título abre «Cambiar de mes» (de hace 12 meses a
  // dentro de 12, como las flechas); «Hoy», si no se ve hoy.
  const cabecera = window.KL_MES.cabecera({
    id: 'plTitulo', pre: 'pl', mes, min, max, hoyMes, loc: LOC,
    titulo: mesTitulo.charAt(0).toUpperCase() + mesTitulo.slice(1),
    ant: mes > min ? { href: enlace({ mes: mesMas(mes, -1) }) } : null,
    sig: mes < max ? { href: enlace({ mes: mesMas(mes, 1) }) } : null,
    hoy: dia !== hoy || mes !== hoyMes ? { href: enlace({ mes: hoyMes, dia: hoy }) } : null,
    href: enlace({ mes: window.KL_MES.PLANTILLA }),
    textos: { cambiar: t('Cambiar de mes'), anioAnt: t('Año anterior'), anioSig: t('Año siguiente'), cerrar: t('Cerrar'),
      ant: t('Mes anterior'), sig: t('Mes siguiente'), hoy: t('Hoy'), volverHoy: t('Volver a hoy') },
  });
  return `<div class="pl-cal">
    <section class="pl-mes" aria-labelledby="plTitulo" data-mes-zona>
      ${cabecera}
      <div class="pl-rejilla" data-mes-rejilla>${semana.map((w) => `<span class="pl-sem" aria-hidden="true">${esc(w)}</span>`).join('')}${celdas.join('')}</div>
      <p class="pl-leyenda"><span><i class="pe"></i>${esc(t('Eventos'))}</span><span><i class="pf"></i>${esc(t('Ofertas'))}</span></p>
    </section>
    <section class="pl-lista">
      ${window.KL_MES.diaCab({
    id: 'plDia', titulo, clase: 'seccion-t',
    ant: diaAnt ? { href: enlace({ mes: diaAnt.slice(0, 7), dia: diaAnt }) } : null,
    sig: diaSig ? { href: enlace({ mes: diaSig.slice(0, 7), dia: diaSig }) } : null,
    textos: { ant: t('Día anterior'), sig: t('Día siguiente') },
  })}
      ${delDia.length ? `<div class="olist">${delDia.join('')}</div>` : `<p class="muted">${esc(t('Nada guardado para este día.'))}</p>`}
    </section>
  </div>`;
}

RUTAS.planes = async (_partes, params = new URLSearchParams()) => {
  if (!exigeSesion('planes')) return;
  const enCalendario = params.get('vista') === 'calendario';
  // Las mismas dos funciones que la app. Si fallan los canjes, se enseña lo
  // guardado igualmente (la app hace lo mismo).
  const [guardados, guardadosPasados, canjes, series, turnos, pedidosListo, , encargos, esperas, grupos] = await Promise.all([
    llamar('my_saved_offers', { p_when: 'upcoming' }),
    pasadosParte(null).catch(() => []),
    llamar('my_redemptions', {}).catch(() => []),
    llamar('my_followed_series', {}).catch(() => []),
    // Tu turno en una cola virtual, arriba (assets/cuenta/cola.js).
    llamar('my_queue_turns', {}).catch(() => []),
    // El pedido que se prepara (Te aviso cuando esté listo, assets/cuenta/listo.js).
    llamar('my_orders', {}).catch(() => []),
    catsSinFoto(),
    // Encargos, listas de espera y grupos (A23), como la app.
    llamar('my_preorders', { p_limit: 100, p_offset: 0 }).catch(() => []),
    llamar('my_waitlists', {}).catch(() => []),
    llamar('my_group_requests', {}).catch(() => []),
  ]);
  const extras = planesExtras(encargos, esperas, grupos);
  // Tu turno en una cola y tu pedido, cada uno con su título (como la app),
  // debajo de «Sigues N series».
  // La zona de todos los negocios de la pantalla, en una sola consulta
  // (antes, una para los turnos y otra para lo demás, una detrás de otra).
  const zonaP = zonasDe([...(guardados || []), ...(guardadosPasados || []), ...(canjes || []),
    ...(Array.isArray(turnos) ? turnos : []).map((x) => ({ business_id: x?.business?.id })), ...extras.esperas]);
  const colaHtml = await colaTarjetasHtml(turnos);
  const listoHtml = listoTarjetasHtml(pedidosListo);
  const turnoHtml = (colaHtml ? `<h2 class="seccion-t">${esc(t('Cola virtual'))}</h2>${colaHtml}` : '')
    + (listoHtml ? `<h2 class="seccion-t">${esc(t('Tu pedido'))}</h2>${listoHtml}` : '');
  // «Sigues 2 series», arriba (sin series, nada), como la app.
  const nSeries = (series || []).length;
  const filaSeries = nSeries ? `<div class="lista">${fila({ href: '/cuenta/sigues?apartado=series', icono: 'event_repeat',
    titulo: EN ? (nSeries === 1 ? 'You follow 1 series' : `You follow ${nSeries} series`) : (nSeries === 1 ? 'Sigues 1 serie' : `Sigues ${nSeries} series`) })}</div>` : '';
  const saved = guardados || [];
  const savedPast = guardadosPasados || [];
  const reds = canjes || [];
  const zona = await zonaP;
  const ahora = Date.now();
  const pasado = (o) => { const m = momentoPlan(o); return m != null && m < ahora; };
  const vivos = reds.filter((r) => r.status === 'pending' && new Date(r.expires_at).getTime() > ahora);
  // «Para usar ahora», solo lo de hoy (el día va hasta las 6:00); una reserva
  // para otro día va en «Próximos», por fecha, y lo guardado con un código
  // vivo sale una vez, con su código (A-153, C46; como la app).
  const hoyN = diaNoche(new Date(ahora - 1));
  const otroDia = (r) => !!r.event_at && diaNoche(r.event_at) > hoyN;
  const enCurso = vivos.filter((r) => !otroDia(r));
  const conCodigo = new Set(vivos.map((r) => r.offer_id));
  const inicioPlan = (o) => {
    const ms = Date.parse(o.kind === 'future_event' ? o.event_at : o.redeem_start_at);
    return Number.isFinite(ms) ? ms : (momentoPlan(o) ?? ahora);
  };
  const proximos = [
    ...saved.filter((o) => !pasado(o) && !conCodigo.has(o.id)).map((o) => ({ cuando: inicioPlan(o), html: tarjeta(o, zona(o)) })),
    ...vivos.filter(otroDia).map((r) => ({ cuando: Date.parse(r.event_at), html: filaCanje(r, zona(r)) })),
  ].map((x, i) => ({ ...x, i })).sort((x, y) => x.cuando - y.cuando || x.i - y.i);
  // Acabado, pero con el código aún vivo: ya sale arriba, una sola vez. Y si
  // se usó, sale en «Pasados» su canje.
  const conCanje = new Set([...conCodigo, ...reds.filter((r) => r.status === 'validated').map((r) => r.offer_id)]);
  const pasados = [
    ...reds.filter((r) => r.status === 'validated')
      .map((r) => ({ cuando: new Date(r.validated_at || r.created_at).getTime(), html: filaCanje(r, zona(r)) })),
    ...saved.filter((o) => pasado(o) && !conCanje.has(o.id)).map((o) => ({ cuando: momentoPlan(o), html: tarjeta(o, zona(o)) })),
    ...savedPast.filter((o) => !conCanje.has(o.id)).map((o) => ({ cuando: momentoPlan(o), html: tarjeta(o, zona(o)) })),
  ].sort((a, b) => b.cuando - a.cuando);

  // Sin «Tu cuenta» encima: Planes es una pestaña propia, no cuelga de ella.
  const cabecera = `
    <div class="pl-titulo"><h1>${esc(t('Tus planes'))}</h1>${vistasPlanes(enCalendario)}</div>`;
  if (enCalendario) {
    // C47 (R1): «Añadir a mi calendario» (la suscripción, /cuenta/ajustes/
    // calendario) también desde aquí; antes solo en Ajustes. Como la app.
    pinta(`${cabecera}${planesCalendario({ saved: [...saved, ...savedPast], reds, zona, params, extras })}
      <p class="acciones"><a class="pill" href="/cuenta/ajustes/calendario">${esc(t('Añadir a mi calendario'))}</a></p>`);
    window.KL_MES.monta(view.querySelector('[data-mes-cab]'));
    // Tras ‹ › con el teclado, el foco en la misma flecha (B8).
    window.KL_MES.diaFoco();
    return;
  }
  // Vacío de verdad: sin un turno ni un pedido a la vista (como la app).
  if (!enCurso.length && !proximos.length && !pasados.length && !turnoHtml
    && !extras.encargos.length && !extras.esperas.length && !extras.grupos.length) {
    pinta(`
      ${cabecera}
      ${pantallaVacia({
        icono: 'bookmark',
        titulo: t('Aún no tienes planes'),
        texto: t('Aquí tendrás lo que guardas, tus reservas y tus códigos, por fechas. Cuando algo te guste, dale a «Guardar».'),
        botones: `<a class="pill accent" href="${I18N.web('/descubre', '/en/discover')}">${esc(t('Descubre'))}</a>`,
      })}`);
    return;
  }
  const bloque = (titulo, filas, clase = '', extra = '') => (filas.length
    ? `<h2 class="seccion-t${extra ? ' con-enlace' : ''}"><span>${esc(titulo)}</span>${extra}</h2><div class="olist${clase}">${filas.join('')}</div>` : '');
  pinta(`
    ${cabecera}
    ${filaSeries}
    ${turnoHtml}
    ${bloque(EN ? 'Your pre-orders' : t('Tus encargos'), extras.encargos.map(filaEncargoPlan))}
    ${bloque(t('Listas de espera'), extras.esperas.map((w) => filaEsperaPlan(w, zona(w))))}
    ${bloque(t('Tus grupos'), extras.grupos.map(filaGrupoPlan))}
    ${bloque(t('Para usar ahora'), enCurso.map((r) => filaCanje(r, zona(r))), '', `<a href="/cuenta/codigos">${esc(t('Ver todos'))}</a>`)}
    ${bloque(t('Próximos'), proximos.map((x) => x.html))}
    ${bloque(t('Pasados'), pasados.map((p) => p.html), ' pasado')}
    ${savedPast.length >= PASADOS_POR_PARTE ? `<p class="ver-mas"><button type="button" class="pill" data-ver-mas="pasados">${esc(t('Ver más'))}</button></p>` : ''}`);
  // «Ver más»: lo guardado más antiguo, al final de «Pasados».
  const cargados = [...savedPast];
  const mas = $('[data-ver-mas="pasados"]');
  if (mas) {
    mas.onclick = async () => {
      mas.disabled = true;
      try {
        const parte = (await pasadosParte(cargados[cargados.length - 1])) || [];
        cargados.push(...parte);
        const z = await zonasDe(parte);
        const caja = $('.olist.pasado');
        const antes = caja ? caja.children.length : 0;
        caja?.insertAdjacentHTML('beforeend', parte.filter((o) => !conCanje.has(o.id)).map((o) => tarjeta(o, z(o))).join(''));
        caja?.children[antes]?.querySelector('a')?.focus();
        if (parte.length < PASADOS_POR_PARTE) mas.closest('.ver-mas').remove();
        else mas.disabled = false;
      } catch (e) { mas.disabled = false; toast(e.message || String(e), true); }
    };
  }
};

/** Guardar, seguir y la lista de espera cambian algo y te lo confirman aquí
 * mismo (si volviéramos a la ficha al momento, el aviso se perdería). La
 * dirección pasa a la lista, para que recargar no deshaga lo hecho. */
function hecho({ titulo, texto, volver, volverTxt, lista, listaTxt, deshacer }) {
  pinta(`
    <div class="ticket">
      <p class="hecho-ic" aria-hidden="true">${MARCA_HECHO}</p>
      <h1>${esc(titulo)}</h1>
      ${texto ? `<p class="muted">${esc(texto)}</p>` : ''}
      <p class="acciones">
        <a class="pill accent" href="${esc(volver)}">${esc(volverTxt)}</a>
        <a class="pill" href="${esc(lista)}">${esc(listaTxt)}</a>
      </p>
      ${deshacer ? `<p><a href="/cuenta/${esc(deshacer)}" data-deshacer>${esc(t('Deshacer'))}</a></p>` : ''}
    </div>`);
  ponRuta(lista);
  I18N.translate(view);
  if (!deshacer) return;
  // «Deshacer» vuelve a llamar a la misma ruta aunque la dirección ya sea otra.
  $('[data-deshacer]').addEventListener('click', (ev) => {
    ev.preventDefault();
    marcaIntencion(deshacer);
    ponRuta(deshacer);
    navegar();
  });
}

/** «Añadir» o «quitar» con funciones que alternan: primero se mira cómo
 * está, y solo se cambia si hace falta. La ficha pública no sabe quién la
 * mira y siempre ofrece «Guardar»; antes, si ya lo tenías, lo quitaba. */
async function ponOQuita(tablaNombre, campo, id, quitar, alternar) {
  const { data, error } = await sb.from(tablaNombre).select(campo).eq(campo, id).eq('user_id', YO.id).limit(1);
  if (error) throw Object.assign(new Error(amable(error.message)), { clave: error.message });
  const ya = Array.isArray(data) && data.length > 0;
  if (ya === !quitar) return { puesto: ya, yaEstaba: true };
  return { puesto: await alternar(), yaEstaba: false };
}

RUTAS.guardar = async ([id], params, crudo) => {
  if (!exigeSesion(`guardar/${id}`)) return;
  const quitar = params?.get('quitar') === '1';
  if (!(await confirmaEnlace(crudo, {
    titulo: t(quitar ? '¿Quitar de tus planes?' : '¿Guardar en tus planes?'), que: await queOferta(id),
    boton: t(quitar ? 'Quitar' : 'Guardar'), volver: `${pre}/o/${encodeURIComponent(id)}`,
  }))) return;
  const { puesto: guardado, yaEstaba } = await ponOQuita('saved_offers', 'offer_id', id, quitar,
    () => llamar('toggle_saved_offer', { p_offer: id }));
  hecho({
    titulo: guardado ? t(yaEstaba ? 'Ya estaba en tus planes' : 'Guardado en tus planes') : t('Quitado de tus planes'),
    texto: guardado ? t('Te avisamos si baja de precio y, si es un evento, antes de que empiece.') : '',
    volver: `${pre}/o/${encodeURIComponent(id)}`, volverTxt: t('Volver a la publicación'),
    lista: '/cuenta/planes', listaTxt: t('Ver tus planes'),
    deshacer: `guardar/${id}${guardado ? '?quitar=1' : ''}`,
  });
};

// ── Tus sitios (favoritos) ────────────────────────────────────────────────
// «1 oferta activa» / «3 ofertas activas», como en la app.
const cuantas = (n, es, en) => { const [uno, varios] = EN ? en : es; return n === 1 ? uno : `${n} ${varios}`; };

/** El centro [lat, lng] de una celda de «Cerca de mí» (como assets/celda.js), o null. */
const centroDeCelda = function(c){var B='0123456789bcdefghjkmnpqrstuvwxyz',la=[-90,90],lo=[-180,180],p=1;if(!/^[0-9b-hjkmnp-z]{5}$/.test(c||''))return null;for(var i=0;i<c.length;i++){var n=B.indexOf(c.charAt(i));for(var b=4;b>=0;b--){var r=p?lo:la,m=(r[0]+r[1])/2;if(n>>b&1)r[0]=m;else r[1]=m;p=!p;}}return[Math.round((la[0]+la[1])*5e4)/1e5,Math.round((lo[0]+lo[1])*5e4)/1e5];};
/** Dónde se miró por última vez en Descubre o Explorar («Cerca de ti»), si
 * se usó: para la distancia de cada favorito (como la app). Sin eso, nada:
 * aquí no se pide la ubicación. */
function ultimaPosicion() {
  try {
    const g = JSON.parse(localStorage.getItem('klendar.filtros') || 'null');
    const q = new URLSearchParams((g && (g.es || g.en)) || '');
    // «Cerca de mí» se guarda como su celda (assets/celda.js): su centro.
    const c = centroDeCelda(q.get('celda') || q.get('cell'));
    const lat = c ? c[0] : Number.parseFloat(q.get('lat'));
    const lng = c ? c[1] : Number.parseFloat(q.get('lng'));
    return Number.isFinite(lat) && Number.isFinite(lng) ? { p_lat: lat, p_lng: lng } : {};
  } catch { return {}; }
}
const distanciaTxt = (m) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m`
  : `${(m / 1000).toLocaleString(LOC, { maximumFractionDigits: m < 10000 ? 1 : 0 })} km`);

// Favoritos, como la app: «Lo nuevo de tus favoritos» (hasta 5), «N negocios
// en favoritos» con la categoría y la distancia (u «Organiza en distintos
// sitios») y ♥ para quitar, con «Deshacer».
/** El favorito que acaba de volver con «Deshacer»: entra animado. */
let favVuelve = null;
RUTAS.favoritos = async () => {
  if (!exigeSesion('favoritos')) return;
  const pos = ultimaPosicion();
  const [lista, nuevo, cats, orgs] = await Promise.all([
    llamar('my_favorites', pos),
    llamar('favorites_feed', { ...pos, p_limit: 30 }).catch(() => []),
    sb.from('categories').select('id, names').then((r) => r.data || [], () => []),
    llamar('public_organizers', {}).catch(() => []),
    catsSinFoto(),
  ]);
  const organiza = new Set((orgs || []).map((x) => (typeof x === 'string' ? x : x?.id || x?.business_id)).filter(Boolean));
  const catDe = new Map((cats || []).map((c) => [c.id, (c.names && (c.names[LANG] || c.names[PUB_EN ? 'en' : 'es'] || c.names.es)) || '']));
  if (!(lista || []).length) {
    pinta(`
      <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
      <h1>${esc(t('Favoritos'))}</h1>
      ${pantallaVacia({
        icono: 'favorite',
        titulo: t('Aún no tienes favoritos'),
        texto: t('En la ficha de un negocio, dale a «Añadir a favoritos» y te avisaremos cuando publique.'),
        botones: `<a class="pill accent" href="${I18N.web('/descubre', '/en/discover')}">${esc(t('Descubrir negocios'))}</a>`,
      })}`);
    return;
  }
  const nuevas = (nuevo || []).slice(0, 5);
  const n = lista.length;
  const zona = await zonasDe(nuevas);
  const llega = favVuelve;
  favVuelve = null;
  const filaNegocio = (b) => {
    const org = organiza.has(b.id);
    const meta = [catDe.get(b.category_id), org ? t('Organiza en distintos sitios') : '',
      !org && Number.isFinite(b.distance_m) && b.distance_m != null ? distanciaTxt(b.distance_m) : ''].filter(Boolean).join(' · ');
    // Las ofertas, en coral (son oferta); los eventos, en tinta (como la app).
    const cuentas = [
      b.active_flash ? `<span class="fav-ofertas">${esc(cuantas(b.active_flash, ['1 oferta activa', 'ofertas activas'], ['1 active offer', 'active offers']))}</span>` : '',
      b.upcoming_events ? esc(cuantas(b.upcoming_events, ['1 evento próximo', 'eventos próximos'], ['1 upcoming event', 'upcoming events'])) : '',
    ].filter(Boolean).join(' · ');
    return `<div class="fav-fila${b.id === llega ? ' mov-llega' : ''}" data-fav-fila="${esc(b.id)}">
      <a class="ocard" href="${pre}/b/${esc(b.id)}">
        ${b.logo ? `<img src="${esc(b.logo)}" alt="" loading="lazy">` : sinFoto(b.category_id, b.name)}
        <span class="ocard-body"><b>${esc(b.name)}</b>
          ${meta ? `<span class="muted">${esc(meta)}</span>` : ''}
          <span class="ocard-meta">${cuentas ? `<span class="fav-cuentas">${cuentas}</span>` : `<span class="muted">${esc(EN ? 'Nothing new right now' : 'Sin novedades ahora mismo')}</span>`}</span>
        </span></a>
      <button type="button" class="fav-quitar" data-quitar-fav="${esc(b.id)}" data-nombre="${esc(b.name)}" aria-label="${esc(t('Quitar de favoritos'))}" title="${esc(t('Quitar de favoritos'))}">${ic('favorite')}</button>
    </div>`;
  };
  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
    <h1>${esc(t('Favoritos'))}</h1>
    ${nuevas.length ? `<h2 class="seccion-t">${esc(t('Lo nuevo de tus favoritos'))}</h2>
      <div class="olist">${nuevas.map((o) => tarjeta(o, zona(o))).join('')}</div>` : ''}
    <h2 class="seccion-t">${esc(EN ? (n === 1 ? '1 business in favourites' : `${n} businesses in favourites`)
      : (n === 1 ? '1 negocio en favoritos' : `${n} negocios en favoritos`))}</h2>
    <div class="olist fav-lista">${lista.map(filaNegocio).join('')}</div>`);
  // Con favoritos y sin haber contestado (los de antes del 11-12, A-186).
  if (lista.length) preguntaMensajesFavoritos();
  view.querySelectorAll('[data-quitar-fav]').forEach((boton) => {
    boton.addEventListener('click', async () => {
      const id = boton.getAttribute('data-quitar-fav');
      const nombre = boton.getAttribute('data-nombre');
      boton.disabled = true;
      // Optimista (como la app): la fila se pliega al momento (las de
      // debajo suben) mientras contesta la base; si falla, vuelve con su
      // aviso.
      const fila = boton.closest('.fav-fila');
      const plegada = fila ? movPliega(fila) : Promise.resolve();
      try {
        await llamar('toggle_favorite', { p_business_id: id });
        toastDeshacer(EN ? `${nombre} removed from favourites` : `${nombre} quitado de favoritos`, async () => {
          try { await llamar('toggle_favorite', { p_business_id: id }); } catch (e) { toast(e.message || String(e), true); }
          // Al deshacer, vuelve a su sitio entrando.
          favVuelve = id;
          if (rutaActual().partes[0] === 'favoritos') navegar();
        });
        await plegada;
        navegar();
      } catch (e) {
        await plegada;
        toast(e.message || String(e), true);
        navegar();
      }
    });
  });
};

RUTAS.seguir = async ([id], params, crudo) => {
  if (!exigeSesion(`seguir/${id}`)) return;
  const quitar = params?.get('quitar') === '1';
  if (!(await confirmaEnlace(crudo, {
    titulo: t(quitar ? '¿Quitar de favoritos?' : '¿Añadir a favoritos?'),
    que: await sb.from('businesses').select('name').eq('id', id).maybeSingle().then((r) => r.data?.name || '', () => ''),
    boton: t(quitar ? 'Quitar' : 'Añadir'), volver: `${pre}/b/${encodeURIComponent(id)}`,
  }))) return;
  const { puesto: sigue, yaEstaba } = await ponOQuita('favorites', 'business_id', id, quitar,
    () => llamar('toggle_favorite', { p_business_id: id }));
  if (sigue && !yaEstaba) preguntaMensajesFavoritos();
  hecho({
    titulo: sigue ? t(yaEstaba ? 'Ya estaba en tus favoritos' : 'Añadido a favoritos') : t('Quitado de favoritos'),
    texto: sigue ? t('Te avisamos cuando publique algo nuevo.') : '',
    volver: `${pre}/b/${encodeURIComponent(id)}`, volverTxt: t('Volver al sitio'),
    lista: '/cuenta/favoritos', listaTxt: t('Ver tus favoritos'),
    deshacer: `seguir/${id}${sigue ? '?quitar=1' : ''}`,
  });
};

// ── Tus códigos ───────────────────────────────────────────────────────────
/** Un código o un canje en una lista (Tus códigos y Tus planes), como el
 * RedemptionTile de la app: uno vivo vuelve a su QR, uno usado enseña el
 * recibo y el resto, la publicación. `tz`: la zona del negocio. */
/** «1 plaza», «3 plazas»: las de la reserva, en la fila de «Tus códigos» (como la app). */
const plazasTxt = (n) => (n === 1 ? t('1 plaza') : `${n} ${t('plazas')}`);

/** A35: validado, pero aún falta gente del grupo por entrar con el mismo
 * código (`seats_in`, lo añade `conDentro`; hasta 12 h después de la primera vez). */
const ENTRA_RESTO_MS = 12 * 3600 * 1000;
const aMedias = (r, ahora = Date.now()) => r.status === 'validated' && r.seats_in != null
  && r.seats_in < (r.seats || 1) && !!r.validated_at && new Date(r.validated_at).getTime() + ENTRA_RESTO_MS > ahora;
/** A los de varias plazas validados hace poco, cuántos han entrado
 * (`redemptions.seats_in`, migración 20261298600000 de la app). Sin la
 * columna en la base, la lista tal cual. */
async function conDentro(lista) {
  const desde = Date.now() - ENTRA_RESTO_MS;
  const codigos = (lista || []).filter((r) => r.status === 'validated' && (r.seats || 1) > 1
    && r.validated_at && new Date(r.validated_at).getTime() > desde).map((r) => r.code);
  if (!codigos.length) return lista;
  try {
    const { data, error } = await sb.from('redemptions').select('code, seats_in').in('code', codigos).not('seats_in', 'is', null);
    if (error || !data?.length) return lista;
    const dentro = new Map(data.map((x) => [x.code, x.seats_in]));
    return lista.map((r) => (dentro.has(r.code) ? { ...r, seats_in: dentro.get(r.code) } : r));
  } catch { return lista; }
}

// Quién lo anuló (P05, A-76: `my_redemptions.cancelled_by`); sin saberlo
// (prod sin la migración), «Anulado» como antes.
const anuladoPor = (quien) => ({
  customer: t('Lo anulaste tú'), business: t('Lo anuló el negocio'),
  klendar: t('Retirado por Klendar'), left: t('El negocio dejó Klendar'),
})[quien] || t('Anulado');
/** El nombre del negocio; si ya no está en Klendar (historial, 17-12), el de
 * entonces con «(ya no está en Klendar)». Sin la base nueva no llega
 * `business_gone`: el nombre de siempre. */
const nombreNegocio = (x) => (x?.business_gone
  ? t('{nombre} (ya no está en Klendar)').replace('{nombre}', x.business_name || '')
  : (x?.business_name || ''));

function filaCanje(r, tz, resaltado = false) {
  const parte = aMedias(r);
  const vivo = (r.status === 'pending' && new Date(r.expires_at).getTime() > Date.now()) || parte;
  const estado = parte ? t('Faltan por entrar: {n}').replace('{n}', (r.seats || 1) - r.seats_in)
    : r.status === 'validated' ? t('Canjeado')
    : vivo ? t('Código activo') : r.status === 'cancelled' ? anuladoPor(r.cancelled_by) : t('Caducado');
  // Una publicación que ya no está (historial, 17-12): sin enlace, salvo al recibo.
  const destino = r.status === 'validated' ? `/cuenta/recibo/${esc(r.id)}`
    : r.offer_gone || r.business_gone ? null
      : vivo ? `/cuenta/codigo/${esc(r.offer_id)}` : `${pre}/o/${esc(r.offer_id)}`;
  const etiqueta = destino ? 'a' : 'div';
  return `
    <${etiqueta} class="ocard${resaltado ? ' resaltado' : ''}"${destino ? ` href="${destino}"` : ''}${resaltado ? ' id="codigo-pedido"' : ''}>
      ${r.business_logo ? `<img src="${esc(r.business_logo)}" alt="" loading="lazy">` : sinFoto(r.category_id, r.business_name)}
      <span class="ocard-body"><b>${esc(r.offer_title)}</b>
        <span class="muted">${esc(nombreNegocio(r))} · ${esc(fecha(r.validated_at || (r.status === 'pending' && r.event_at) || r.created_at, undefined, tz))}</span>
        <span class="ocard-meta"><span class="tag${vivo ? '' : ' off'}">${esc(estado)}</span>
          ${r.event_at || (r.seats || 1) > 1 ? `<span class="muted">${esc(plazasTxt(r.seats || 1))}</span>` : ''}
          ${r.status === 'validated' && !parte ? `<span class="muted">${esc(t('Ver recibo'))} →</span>` : ''}</span>
      </span></${etiqueta}>`;
}

// ── Códigos guardados para cuando no hay cobertura ────────────────────────
// En la puerta de un local o en un sótano no siempre hay red, y «Tu código»
// siempre lo pedía a la base. Los vivos que se ven (al sacarlo y en «Tus
// códigos») se guardan en este navegador, por persona, y si no hay red se
// enseña el guardado: el QR vale igual en el local. Al cerrar sesión se
// borran (onAuthStateChange, arriba).
const claveCodigos = () => (YO ? `klendar.codigos.${YO.id}` : null);
function codigosGuardados() {
  try {
    const m = JSON.parse(localStorage.getItem(claveCodigos()) || '{}');
    return m && typeof m === 'object' && !Array.isArray(m) ? m : {};
  } catch { return {}; }
}
/** Guarda los códigos vivos de `filas` (start_redemption o my_redemptions),
 * uno por publicación. `todos`: la lista entera de la base, que sustituye a
 * lo guardado (lo usado o anulado desaparece). */
function recuerdaCodigos(filas, todos = false) {
  const clave = claveCodigos();
  if (!clave) return;
  const ahora = Date.now();
  const antes = codigosGuardados();
  const m = todos ? {} : antes;
  for (const r of filas) {
    if (!r?.offer_id || !r.code || !(new Date(r.expires_at).getTime() > ahora)) continue;
    m[r.offer_id] = {
      offer_id: r.offer_id, code: r.code, offer_title: r.offer_title || '', business_name: r.business_name || '',
      expires_at: r.expires_at, seats: r.seats || 1, discount: r.discount || null,
      price_cents: r.price_cents ?? null, currency: r.currency || 'EUR', tz: r.tz || null,
      event_at: r.event_at || antes[r.offer_id]?.event_at || null,
      // Nominativa (su QR cambia cada 30 s): sin red no se enseña un QR fijo
      // que no vale en la puerta. `my_redemptions` no lo trae: se queda lo que
      // dijo la pantalla del código (revisión general 3).
      named: r.named ?? antes[r.offer_id]?.named ?? false,
    };
  }
  // Lo caducado no se guarda.
  for (const [k, v] of Object.entries(m)) if (!(new Date(v.expires_at).getTime() > ahora)) delete m[k];
  try { localStorage.setItem(clave, JSON.stringify(m)); } catch { /* sin espacio o sin permisos */ }
}
function olvidaCodigo(offerId) {
  const m = codigosGuardados();
  if (!m[offerId]) return;
  delete m[offerId];
  try { localStorage.setItem(claveCodigos(), JSON.stringify(m)); } catch { /* sin permisos */ }
}
/** El guardado de esa publicación, si sigue vivo. */
function codigoGuardado(offerId) {
  const g = codigosGuardados()[offerId];
  return g && new Date(g.expires_at).getTime() > Date.now() ? g : null;
}
/** ¿El fallo es por no tener red? `llamar` trae la clave cruda de Supabase
 * («Failed to fetch») o, si lanzó, el texto ya traducido. */
const sinRedCuenta = (e) => navigator.onLine === false
  || /Failed to fetch|NetworkError|network|Load failed/i.test(`${e?.clave || ''} ${e?.message || ''}`)
  || e?.message === t('No hay conexión. Revisa tu internet y vuelve a probar.');
/** Lo que toca antes: un evento por su hora de empiezo (si no ha empezado) y
 * lo demás por cuándo caduca (como la app, `PlansWidgetSync.pickCodes`). */
const focoCodigo = (r, ahoraMs) => {
  const e = r.event_at ? Date.parse(r.event_at) : NaN;
  return e > ahoraMs ? e : Date.parse(r.expires_at);
};
/** Con dos o más códigos vivos: «‹ Código 2 de 3 ›» con los puntos encima del
 * ticket, flechas con su nombre para el lector y deslizar de lado sobre el
 * ticket (revisión 3-12, B10; como la app). Los vivos, los guardados en este
 * navegador (los de «Tus códigos» y los que se han visto). */
function navCodigos(id) {
  const ahora = Date.now();
  const vivos = Object.values(codigosGuardados())
    .filter((g) => new Date(g.expires_at).getTime() > ahora)
    .sort((a, b) => focoCodigo(a, ahora) - focoCodigo(b, ahora));
  const i = vivos.findIndex((g) => g.offer_id === id);
  const ticket = $('.ticket');
  if (vivos.length < 2 || i < 0 || !ticket) return;
  const ir = (j) => (j >= 0 && j < vivos.length ? `/cuenta/codigo/${encodeURIComponent(vivos[j].offer_id)}` : null);
  const ant = ir(i - 1);
  const sig = ir(i + 1);
  const flecha = (href, icono, nombre) => (href
    ? `<a class="pill icono" href="${href}" aria-label="${esc(nombre)}" title="${esc(nombre)}">${ic(icono)}</a>`
    : `<span class="pill icono" aria-disabled="true" aria-label="${esc(nombre)}">${ic(icono)}</span>`);
  const nav = document.createElement('nav');
  nav.className = 'codigo-nav';
  nav.setAttribute('aria-label', t('Tus códigos'));
  nav.innerHTML = `${flecha(ant, 'chevron_left', t('Código anterior'))}
    <span class="codigo-nav-t"><b aria-live="polite">${esc(t('Código {n} de {m}').replace('{n}', i + 1).replace('{m}', vivos.length))}</b>
      <span class="puntos" aria-hidden="true">${vivos.slice(0, 8).map((_, k) => `<i${k === i ? ' class="si"' : ''}></i>`).join('')}</span></span>
    ${flecha(sig, 'chevron_right', t('Código siguiente'))}`;
  ticket.before(nav);
  // Lo ha pedido la persona aquí: sin «¿Conseguir tu código?» (como al
  // tocarlo en «Tus códigos»).
  const marca = (href) => marcaIntencion(href.replace(/^\/cuenta\//, ''));
  $$('a.pill', nav).forEach((a) => a.addEventListener('click', () => marca(a.getAttribute('href'))));
  // Deslizar de lado sobre el ticket: al siguiente (hacia la izquierda) o al anterior.
  let x0 = null;
  let y0 = null;
  ticket.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; });
  ticket.addEventListener('pointerup', (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0;
    const dy = e.clientY - y0;
    x0 = null;
    if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx)) return;
    const destino = dx < 0 ? sig : ant;
    if (destino) { marca(destino); irA(destino.replace(/^\/cuenta\//, '')); }
  });
}
/** El ticket del código guardado, sin red: el mismo QR, sin «anular» (que
 * necesita la base). */
function pintaCodigoGuardado(g) {
  // Entrada nominativa: su QR cambia cada 30 s y aquí, sin conexión, no se
  // puede calcular (la app sí): un QR fijo no valdría en la puerta.
  if (g.named) {
    pinta(pantallaVacia({ icono: 'wifi_off', titulo: g.offer_title || t('Tus códigos'), h: 'h1',
      texto: t('Conéctate un momento para enseñar tu entrada: después funciona sin conexión.'),
      botones: `<a class="pill accent" href="/cuenta/codigos">${esc(t('Tus códigos'))}</a>` }));
    return;
  }
  const benef = beneficio(g.discount, g.price_cents, g.currency);
  pinta(`
    <p class="crumbs"><a href="/cuenta/codigos">${esc(t('Tus códigos'))}</a></p>
    <div class="ticket codigo-qr">
      <div class="tk-cabeza">
      <p class="aviso-inv">${esc(t('Sin conexión: este es tu código guardado. Vale igual en el local.'))}</p>
      <p class="muted">${esc(g.business_name || '')}</p>
      <h1>${esc(g.offer_title || '')}</h1>
      ${cuandoReserva(g.event_at, g.tz || undefined) ? `<p class="tk-cuando"><b>${esc(cuandoReserva(g.event_at, g.tz || undefined))}</b></p>` : ''}
      ${(g.seats || 1) > 1 ? `<p class="muted"><b>${g.seats} ${esc(t('plazas'))}</b></p>` : ''}
      ${benef ? `<p><span class="tag grande">${esc(benef)}</span></p>` : ''}
      </div>
      <div class="tk-qr">
      <div class="qr" id="qr" role="img" aria-label="${esc(t('Código QR para que el negocio valide tu canje'))}"></div>
      <p><button type="button" class="codigo copiar" id="copiar" aria-label="${esc(t('Copiar el código'))}">${esc(codigoLegible(g.code))} ${ic('content_copy')}</button></p>
      </div>
      <div class="tk-resto">
      <p class="muted">${esc(t('Vale hasta el'))} ${esc(fecha(g.expires_at, undefined, g.tz || undefined))}</p>
      <p class="muted">${esc(t('Enseña este código en el local para que lo escaneen. Si no pueden escanearlo, que escriban el código de debajo. Solo vale una vez.'))}</p>
      </div>
    </div>`);
  $('#copiar')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(g.code); toast(t('Código copiado')); } catch { toast(t('No se ha podido copiar'), true); }
  });
  const qr = window.qrcode(0, 'M');
  qr.addData(`https://klendar.app/r/${g.code}`);
  qr.make();
  $('#qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  navCodigos(g.offer_id);
  // En cuanto vuelva la red: si el local ya lo validó mientras tanto,
  // «¡Canjeado!» (antes la copia se quedaba como si nada); si sigue sin usar,
  // la pantalla de siempre (con «anular»), sin volver a preguntar.
  const ruta = rutaActual().crudo;
  alSalir(vigilaCanje(g.code, (at) => pintaCanjeado({
    titulo: g.offer_title, negocio: g.business_name, benef, at, tz: g.tz || undefined, code: g.code,
  })));
  const vuelve = async () => {
    try {
      const { data } = await sb.from('redemptions').select('status').eq('code', g.code).maybeSingle();
      if (data?.status === 'pending' && $('#qr') && rutaActual().crudo === ruta) { marcaIntencion(ruta); navegar(); }
    } catch { /* aún sin red: sigue la copia */ }
  };
  addEventListener('online', vuelve);
  alSalir(() => removeEventListener('online', vuelve));
}

// ── «Quitar de tu lista» (migración 20261281000000 de la app) ────────────
// Los códigos usados, caducados o anulados, los bonos gastados o caducados y
// los premios de sellos canjeados o caducados (20261283400000; los sorteos
// terminados, en /sorteos: /assets/sorteo.js): uno, con el
// botón del ojo tachado, o «Quitar todos» tras confirmar, con «Deshacer».
// Solo se esconden para ti: siguen guardados, salen en «Descargar mis datos»
// y el negocio ve sus cifras igual. Lo vivo no se quita. Si la base aún no
// tiene la función (prod antes de la migración), no sale ningún botón.
let QUITAR_EN_BASE = null;
const quitarEnBase = () => (QUITAR_EN_BASE ||= llamar('hide_my_history', { p_kind: 'codes', p_ids: [] })
  .then(() => true, () => false));
// Los premios de sellos, desde 20261283400000 (antes, la base no los conoce).
let QUITAR_PREMIOS_EN_BASE = null;
const quitarPremiosEnBase = () => (QUITAR_PREMIOS_EN_BASE ||= llamar('hide_my_history', { p_kind: 'rewards', p_ids: [] })
  .then(() => true, () => false));
/** `html` (una fila) con su botón «Quitar de la lista» si `si`. */
const quitable = (html, id, si) => (si ? `<div class="quitable">${html}<button type="button" class="aviso-borrar" data-quitar="${esc(id)}"
  aria-label="${esc(t('Quitar de la lista'))}" title="${esc(t('Quitar de la lista'))}">${ic('visibility_off')}</button></div>` : html);
/** Un título de sección con «Quitar todos» a la derecha (si `tipo`). */
const seccionQuitable = (titulo, tipo) => (tipo
  ? `<div class="seccion-quitar"><h2 class="seccion-t">${esc(titulo)}</h2>
      <button type="button" class="pill ghost" data-quitar-todos="${tipo}">${esc(t('Quitar todos'))}</button></div>`
  : `<h2 class="seccion-t">${esc(titulo)}</h2>`);
/** Un apartado plegado de «Tus códigos» (A-153, C49; como `ListFold` de la
 * app): el título con cuántos hay y, abierto, «Quitar todos» si `tipo`. Es
 * un <details> (teclado y lector de pantalla, sin JavaScript). */
const plegadoHtml = ({ id, titulo, n, cuerpo, abierto = false, tipo = '' }) => (n
  ? `<details class="plegado-bonos plegado-codigos" id="${esc(id)}"${abierto ? ' open' : ''}>
      <summary><span class="plegado-t">${esc(titulo)}</span><span class="plegado-n">${n}</span>${ic('chevron_right')}</summary>
      ${tipo ? `<p class="plegado-acc"><button type="button" class="pill ghost" data-quitar-todos="${tipo}">${esc(t('Quitar todos'))}</button></p>` : ''}
      ${cuerpo}
    </details>` : '');
const deshacerQuitar = (tipo, at, msg) => toastDeshacer(msg, async () => {
  try { await llamar('unhide_my_history', { p_kind: tipo, p_at: at }); } catch (e) { toast(e.message || String(e), true); return; }
  navegar();
});
/** Conecta los botones de quitar que haya en `raiz` (`tipo`: 'codes', 'passes' o 'rewards'). */
function conectaQuitar(raiz, tipo) {
  raiz?.querySelectorAll('[data-quitar]').forEach((b) => {
    if (b.dataset.conectado) return;
    b.dataset.conectado = '1';
    b.onclick = () => ocupado(b, async () => {
      const r = await llamar('hide_my_history', { p_kind: tipo, p_ids: [b.dataset.quitar] });
      const caja = b.closest('.quitable');
      const otra = caja?.nextElementSibling || caja?.previousElementSibling;
      caja?.remove();
      (otra?.matches?.('a') ? otra : otra?.querySelector?.('a'))?.focus?.();
      if (r?.at) deshacerQuitar(tipo, r.at, t('Quitado de tu lista'));
    });
  });
  $$(`[data-quitar-todos="${tipo}"]`).forEach((b) => {
    if (b.dataset.conectado) return;
    b.dataset.conectado = '1';
    b.onclick = async () => {
      const ok = await confirma({
        titulo: t('¿Quitar todos de tu lista?'),
        texto: t('Solo dejan de salirte a ti. No se borran: siguen en «Descargar mis datos» y el negocio sigue viendo sus cifras.'),
        aceptar: t('Quitar'),
      });
      if (!ok) return;
      await ocupado(b, async () => {
        const r = await llamar('hide_my_history', { p_kind: tipo, p_all: true });
        navegar();
        if (r?.at) deshacerQuitar(tipo, r.at, t('Quitados de tu lista'));
      });
    };
  });
}

// «Tus códigos» llega por partes: los 50 más recientes y, al final de
/** Cuándo caduca (ms) el primero de `lista` que aún vale a las `ahora`; null
 * si ninguno. */
function proximaCaducidad(lista, ahora) {
  let prox = null;
  for (const r of lista) {
    const at = Date.parse(r.expires_at);
    if (r.status !== 'pending' || !(at > ahora)) continue;
    if (prox == null || at < prox) prox = at;
  }
  return prox;
}

// «Pasados», «Ver más» con los siguientes (`my_redemptions`, `p_offset`).
const CODIGOS_POR_PARTE = 50;
/** «Tus códigos» sin red (revisión general 3, S-4): los vivos guardados en
 * este navegador, lo primero lo que toca antes, con el aviso de que valen
 * igual en el local; cada uno abre su código guardado. Al volver la red, la
 * lista de siempre. Sin ninguno guardado, `false` (sale lo de siempre). */
function pintaCodigosSinRed() {
  const ahoraMs = Date.now();
  const g = Object.values(codigosGuardados())
    .filter((x) => x?.offer_id && new Date(x.expires_at).getTime() > ahoraMs)
    .sort((a, b) => focoCodigo(a, ahoraMs) - focoCodigo(b, ahoraMs));
  if (!g.length) return false;
  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
    <div class="pl-titulo"><h1>${esc(t('Tus códigos'))}</h1></div>
    <p class="aviso-inv" role="status">${esc(t('Sin conexión: estos son tus códigos guardados. Valen igual en el local.'))}</p>
    <div class="olist">${g.map((x) => filaCanje({ ...x, status: 'pending', created_at: x.event_at || x.expires_at }, x.tz || undefined)).join('')}</div>`);
  const vuelve = () => navegar();
  window.addEventListener('online', vuelve, { once: true });
  alSalir(() => window.removeEventListener('online', vuelve));
  return true;
}

RUTAS.codigos = async (_partes, params) => {
  if (!exigeSesion('codigos')) return;
  // Sin red, lo guardado en este navegador (no se espera a que falle).
  if (navigator.onLine === false && pintaCodigosSinRed()) return;
  // Los regalos de cumpleaños van aparte y arriba; si fallan, los códigos
  // salen igual.
  // Los bonos y «Tu QR de cliente» ya no están aquí: en «Tarjetas y bonos»
  // (`/cuenta/tarjetas`; Iván, 30-11).
  let todo;
  try {
    todo = await Promise.all([
    llamar('my_redemptions', { p_limit: CODIGOS_POR_PARTE }),
    misRegalos().catch(() => []),
    // Los premios de las tarjetas de sellos, también aparte.
    llamar('my_stamp_rewards', {}).catch(() => []),
    // Tu turno en una cola virtual (assets/cuenta/cola.js), encima de todo.
    llamar('my_queue_turns', {}).catch(() => []),
    // Lo que te dieron con «Dar en el momento» (assets/cuenta/momento.js), ya canjeado.
    llamar('my_spot_gifts', {}).catch(() => []),
    // El pedido que se prepara (Te aviso cuando esté listo, assets/cuenta/listo.js).
    llamar('my_orders', {}).catch(() => []),
    // Los encargos (assets/cuenta/encargos.js).
    llamar('my_preorders', { p_limit: 100, p_offset: 0 }).catch(() => []),
    // Los puntos ya no están aquí: en «Tarjetas y bonos», junto a los sellos
    // (A-153, C49; como la app).
    // ¿Se puede quitar de la lista? (la base de antes, no: sin botones).
    quitarEnBase(),
    quitarPremiosEnBase(),
    ]);
  } catch (e) {
    // Se cortó la red a medias: lo guardado, si hay algo.
    if (sinRedCuenta(e) && pintaCodigosSinRed()) return;
    throw e;
  }
  const [listaBase, regalos, premios, turnos, dados, pedidosListo, encargos] = todo;
  const quitar = await quitarEnBase();
  const quitarPremios = await quitarPremiosEnBase();
  // A35: un grupo que ha entrado a medias sigue en «Para usar».
  const lista = await conDentro(listaBase);
  // Un premio que aún se puede usar no se quita.
  const premioVivo = (p) => p.status === 'pending' && !!p.code;
  // Con los negocios de los turnos: una sola consulta de zonas.
  const zona = await zonasDe([...(lista || []), ...(Array.isArray(turnos) ? turnos : []).map((x) => ({ business_id: x?.business?.id }))]);
  const turnoHtml = (await colaTarjetasHtml(turnos)) + listoTarjetasHtml(pedidosListo);
  // Los vivos, guardados para enseñarlos sin cobertura (y fuera los demás).
  recuerdaCodigos((lista || []).filter((r) => r.status === 'pending')
    .map((r) => ({ ...r, tz: zona(r) })), true);
  const conRegalos = Array.isArray(regalos) && regalos.length > 0;
  const conPremios = Array.isArray(premios) && premios.length > 0;
  const conDados = Array.isArray(dados) && dados.length > 0;
  // Con un turno o un pedido a la vista no está vacío (como la app).
  const encargosCaja = typeof encargosHtml === 'function' ? encargosHtml(encargos, quitar) : '';
  const nada = !(lista || []).length && !conRegalos && !conPremios && !conDados && !turnoHtml && !encargosCaja;
  // Desde una notificación (`/cuenta/codigos?offer=<id>`: cambio de fecha,
  // cancelación…): el código de esa publicación, a la vista y resaltado. El
  // vivo si hay varios; si no, el más reciente (la lista llega ordenada).
  const vivo = (r) => (r.status === 'pending' && new Date(r.expires_at).getTime() > Date.now()) || aMedias(r);
  const pedido = params?.get('offer') || '';
  const deLaOferta = (lista || []).filter((r) => r.offer_id === pedido);
  const resaltado = deLaOferta.find((r) => r.status === 'pending' && new Date(r.expires_at).getTime() > Date.now())
    || deLaOferta[0] || null;
  // Lo que toca antes, primero (la base ya lo manda así; aquí, también con
  // una lista de antes).
  const ahoraMs = Date.now();
  const vivos = (lista || []).filter(vivo).sort((a, b) => focoCodigo(a, ahoraMs) - focoCodigo(b, ahoraMs));
  // Arriba, solo lo de hoy (el día va hasta las 6:00); lo demás, plegado y
  // con cuántos hay; lo terminado, al final (A-153, C49; como la app). Una
  // reserva para otro día, en «Próximos» (abierto si no hay nada para hoy o
  // si se viene a ver una de ellas).
  const hoyN = diaNoche(new Date(ahoraMs - 1));
  const otroDia = (r) => !!r.event_at && diaNoche(r.event_at) > hoyN;
  const paraUsar = vivos.filter((r) => !otroDia(r));
  const lejos = vivos.filter(otroDia);
  const premiosQuitar = quitarPremios && conPremios && premios.some((p) => !premioVivo(p)) ? 'rewards' : '';
  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
    <div class="pl-titulo"><h1>${esc(t('Tus códigos'))}</h1>
      ${navigator.mediaDevices?.getUserMedia ? `<a class="pill" href="/cuenta/escanear">${ic('qr_code_scanner')} ${esc(t('Escanear un QR'))}</a>` : ''}</div>
    ${turnoHtml}
    ${paraUsar.length ? `${seccionQuitable(t('Para usar'), '')}
      <div class="olist">${paraUsar.map((r) => filaCanje(r, zona(r), r === resaltado)).join('')}</div>` : ''}
    ${plegadoHtml({ id: 'plegado-proximos', titulo: t('Próximos'), n: lejos.length,
    abierto: !paraUsar.length || lejos.includes(resaltado),
    cuerpo: `<div class="olist">${lejos.map((r) => filaCanje(r, zona(r), r === resaltado)).join('')}</div>` })}
    ${encargosCaja}
    ${plegadoHtml({ id: 'plegado-regalos', titulo: t('Regalos y premios'), n: (conRegalos ? regalos.length : 0) + (conPremios ? premios.length : 0),
    tipo: premiosQuitar,
    cuerpo: `${conRegalos ? `<div class="olist">${regalos.map(filaRegalo).join('')}</div>` : ''}
      ${conPremios ? `<div class="olist" id="codigosPremios">${premios.map((p) => quitable(filaPremio(p), p.id, quitarPremios && !premioVivo(p))).join('')}</div>` : ''}
      ${conPremios && premios.length >= PREMIOS_POR_PARTE ? `<p class="ver-mas"><button type="button" class="pill" data-ver-mas="premios">${esc(t('Ver más'))}</button></p>` : ''}` })}
    ${plegadoHtml({ id: 'plegado-dados', titulo: t('Te dieron'), n: conDados ? dados.length : 0,
    cuerpo: conDados ? `<div class="olist">${dados.map(momentoFila).join('')}</div>` : '' })}
    ${(lista || []).length ? [
    // Los que aún se pueden usar van arriba (justo después de la cola y los
    // encargos; revisión 3-12, A28); aquí, los pasados (usados, caducados o
    // anulados), como la app. `i === 1`: la parte de los pasados.
    [null, []],
    [t('Pasados'), lista.filter((r) => !vivo(r))],
  ].map(([titulo, parte], i) => (parte.length ? `${seccionQuitable(titulo, i === 1 && quitar ? 'codes' : '')}
      <div class="olist"${i === 1 ? ' id="codigosPasados"' : ''}>${parte.map((r) => quitable(filaCanje(r, zona(r), r === resaltado), r.id, i === 1 && quitar)).join('')}</div>` : '')).join('')
    + ((lista || []).length >= CODIGOS_POR_PARTE ? `<p class="ver-mas"><button type="button" class="pill" data-ver-mas="codigos">${esc(t('Ver más'))}</button></p>` : '')
    : !nada ? ''
      : pantallaVacia({
        icono: 'qr_code_2',
        titulo: t('Todavía no tienes códigos'),
        texto: t('Cuando consigas el código de una oferta o reserves plaza en un evento, lo tendrás aquí para enseñarlo en el local.'),
        // Para empezar, las ofertas (como la app, «Ayuda guiada»). El QR de
        // cliente está en «Tarjetas y bonos».
        botones: `<a class="pill accent" href="${I18N.web('/descubre', '/en/discover')}">${esc(t('Ver ofertas'))}</a>`,
      })}`);
  $('#codigo-pedido')?.scrollIntoView({ block: 'center' });
  // Cuando caduca el primero de «Para usar», se vuelve a pintar: si no,
  // seguía ahí con la página abierta (revisión de códigos, 15-11; como la app).
  const proxima = proximaCaducidad(lista || [], Date.now());
  if (proxima != null) {
    const despierta = setTimeout(() => navegar(), Math.min(proxima - Date.now() + 1000, 2147483000));
    alSalir(() => clearTimeout(despierta));
  }
  if (quitar) { conectaQuitar($('#codigosPasados'), 'codes'); conectaQuitar($('#codigosEncargos'), 'preorders'); }
  if (quitarPremios) conectaQuitar($('#codigosPremios'), 'rewards');
  // Los premios de sellos más antiguos, por partes (historial, 17-12; antes,
  // solo los 50 últimos). Sin la base nueva, el botón se va sin más.
  const masPremios = $('[data-ver-mas="premios"]');
  if (masPremios) {
    let ultimoPremio = premios[premios.length - 1];
    masPremios.onclick = async () => {
      masPremios.disabled = true;
      try {
        const parte = (await llamar('my_stamp_rewards', {
          p_limit: PREMIOS_POR_PARTE,
          p_before: ultimoPremio.validated_at || ultimoPremio.created_at,
          p_before_id: ultimoPremio.id,
        })) || [];
        const caja = $('#codigosPremios');
        const antes = caja ? caja.children.length : 0;
        caja?.insertAdjacentHTML('beforeend', parte.map((p) => quitable(filaPremio(p), p.id, quitarPremios && !premioVivo(p))).join(''));
        if (quitarPremios) conectaQuitar(caja, 'rewards');
        const nueva = caja?.children[antes];
        (nueva?.matches?.('a') ? nueva : nueva?.querySelector?.('a'))?.focus?.();
        if (parte.length) ultimoPremio = parte[parte.length - 1];
        if (parte.length < PREMIOS_POR_PARTE) masPremios.closest('.ver-mas').remove();
        else masPremios.disabled = false;
      } catch { masPremios.closest('.ver-mas').remove(); }
    };
  }
  // Los siguientes (más antiguos): se añaden a «Pasados».
  let cargados = (lista || []).length;
  const mas = $('[data-ver-mas="codigos"]');
  if (mas) {
    mas.onclick = async () => {
      mas.disabled = true;
      try {
        const parte = (await llamar('my_redemptions', { p_limit: CODIGOS_POR_PARTE, p_offset: cargados })) || [];
        cargados += parte.length;
        const z = await zonasDe(parte);
        const pasados = parte.filter((r) => !vivo(r));
        let caja = $('#codigosPasados');
        if (!caja && pasados.length) {
          mas.closest('.ver-mas').insertAdjacentHTML('beforebegin', `${seccionQuitable(t('Pasados'), quitar ? 'codes' : '')}<div class="olist" id="codigosPasados"></div>`);
          caja = $('#codigosPasados');
        }
        const antes = caja ? caja.children.length : 0;
        caja?.insertAdjacentHTML('beforeend', pasados.map((r) => quitable(filaCanje(r, z(r), false), r.id, quitar)).join(''));
        if (quitar) conectaQuitar(caja, 'codes');
        const nueva = caja?.children[antes];
        (nueva?.matches?.('a') ? nueva : nueva?.querySelector?.('a'))?.focus?.();
        if (parte.length < CODIGOS_POR_PARTE) mas.closest('.ver-mas').remove();
        else mas.disabled = false;
      } catch (e) { mas.disabled = false; toast(e.message || String(e), true); }
    };
  }
};

/** De cuántos en cuántos llegan los premios de sellos (`my_stamp_rewards`). */
const PREMIOS_POR_PARTE = 50;

/** Un premio de tarjeta de sellos en «Tus códigos»: pendiente abre su QR
 * (como la app); usado o caducado, «Tarjetas y bonos». */
function filaPremio(p) {
  const vivo = p.status === 'pending' && !!p.code;
  const estado = p.status === 'validated'
    ? (p.source === 'manual' ? t('Entregado en el local') : t('Canjeado'))
    : vivo ? t('Código activo') : t('Caducado');
  const cuando = fecha(p.validated_at || p.created_at, undefined, p.time_zone || undefined);
  const dentro = `
      ${p.business_logo ? `<img src="${esc(p.business_logo)}" alt="" loading="lazy">` : `<span class="ph">${ic('local_activity')}</span>`}
      <span class="ocard-body"><b>${esc(p.reward)}</b>
        <span class="muted">${esc(`${p.card_name} · ${nombreNegocio(p)} · ${cuando}`)}</span>
        <span class="ocard-meta"><span class="tag${vivo ? '' : ' off'}">${esc(estado)}</span></span>
      </span>`;
  return `<a class="ocard" href="/cuenta/tarjetas${vivo && p.card_id ? `?premio=${esc(p.card_id)}` : ''}">${dentro}</a>`;
}

// ── Regalos de cumpleaños, cupones y regalos a los habituales ────────────
/** Los regalos de la persona: los de cumpleaños (`my_birthday_gifts`), los
 * cupones para la próxima visita y los regalos a los habituales
 * (`my_loyalty_gifts`, Fidelizar). Primero los que se pueden usar; luego, los
 * más nuevos. Como la app. */
async function misRegalos() {
  const [a, b] = await Promise.all([
    llamar('my_birthday_gifts', {}),
    llamar('my_loyalty_gifts', {}).catch(() => []),
  ]);
  const vivo = (g) => (g.status === 'pending' && g.code ? 1 : 0);
  return [...(a || []), ...(b || [])]
    .sort((x, y) => vivo(y) - vivo(x) || new Date(y.created_at) - new Date(x.created_at));
}
/** El icono y el título de cada tipo de regalo. */
const iconoRegalo = (g) => (g.kind === 'visit_coupon' ? 'redeem' : g.kind === 'thanks_gift' ? 'volunteer_activism' : 'cake');
const tituloRegalo = (g) => (g.kind === 'visit_coupon' ? t('Cupón para tu próxima visita')
  : g.kind === 'thanks_gift' ? t('¡Gracias por venir!') : t('¡Feliz cumpleaños!'));
/** Aún no vale: el cupón es para la próxima visita (desde mañana). */
const aunNoVale = (g) => !!g.starts_at && new Date(g.starts_at).getTime() > Date.now();
/** El último día que vale un regalo: `expires_at` es el final de ese día
 * (medianoche del siguiente), así que se escribe un segundo antes. En la
 * zona del negocio: «5 de octubre». */
const ultimoDiaRegalo = (g) => (g?.expires_at
  ? fecha(new Date(new Date(g.expires_at).getTime() - 1000).toISOString(), { day: 'numeric', month: 'long' }, g.time_zone || undefined)
  : '');
/** Un regalo en «Tus códigos»: vivo abre su QR; usado o caducado, su
 * pantalla con el estado (como la app). */
function filaRegalo(g) {
  const vivo = g.status === 'pending' && !!g.code;
  const estado = g.status === 'validated' ? t('Canjeado') : vivo ? t('Código activo') : t('Caducado');
  const dentro = `
      ${g.business_logo ? `<img src="${esc(g.business_logo)}" alt="" loading="lazy">` : `<span class="ph">${ic(iconoRegalo(g))}</span>`}
      <span class="ocard-body"><b>${esc(g.gift)}</b>
        <span class="muted">${esc(EN ? `From ${nombreNegocio(g)} · valid until ${ultimoDiaRegalo(g)}` : `De ${nombreNegocio(g)} · vale hasta el ${ultimoDiaRegalo(g)}`)}</span>
        <span class="ocard-meta"><span class="tag${vivo ? '' : ' off'}">${esc(estado)}</span></span>
      </span>`;
  return `<a class="ocard" href="/cuenta/regalo/${esc(g.id)}">${dentro}</a>`;
}

/** El regalo, para enseñarlo en el sitio: como el premio de la tarjeta de
 * sellos. La tabla de regalos no se puede leer desde aquí (ni Realtime), así
 * que para enterarse de que lo han validado se vuelve a preguntar a
 * `my_birthday_gifts` cada pocos segundos. */
RUTAS.regalo = async ([id]) => {
  if (!exigeSesion(`regalo/${id}`)) return;
  const lista = await misRegalos();
  const g = (lista || []).find((x) => x.id === id);
  if (!g) { pinta(pantallaVacia({ icono: 'cake', titulo: t('Ese regalo ya no está.'), h: 'h1', botones: `<a class="pill accent" href="/cuenta/codigos">${esc(t('Tus códigos'))}</a>` })); return; }
  const tz = g.time_zone || undefined;
  if (g.status === 'validated') {
    pintaCanjeado({ titulo: g.gift, negocio: nombreNegocio(g), at: g.validated_at, tz });
    return;
  }
  if (!g.code) {
    pinta(`
      <p class="crumbs"><a href="/cuenta/codigos">${esc(t('Tus códigos'))}</a></p>
      <div class="ticket">
        <p class="muted">${esc(EN ? `A gift from ${nombreNegocio(g)}` : `Un regalo de ${nombreNegocio(g)}`)}</p>
        <h1>${esc(g.gift)}</h1>
        <p><span class="tag off">${esc(t('Caducado'))}</span></p>
      </div>`);
    return;
  }
  const qr = window.qrcode(0, 'M');
  qr.addData(`https://klendar.app/r/${g.code}`);
  qr.make();
  pinta(`
    <p class="crumbs"><a href="/cuenta/codigos">${esc(t('Tus códigos'))}</a></p>
    <div class="ticket">
      <p class="hecho-ic" aria-hidden="true">${ic(iconoRegalo(g))}</p>
      <h1>${esc(tituloRegalo(g))}</h1>
      <p class="muted">${esc(EN ? `A gift from ${g.business_name}` : `Un regalo de ${g.business_name}`)}</p>
      ${g.message ? `<p><i>«${esc(g.message)}»</i></p>` : ''}
      <p><span class="tag grande">${esc(g.gift)}</span></p>
      ${g.terms ? `<p class="muted">${esc(g.terms)}</p>` : ''}
      <div class="qr" role="img" aria-label="${esc(t('Código QR para que el negocio valide tu canje'))}">${qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true })}</div>
      <p><button type="button" class="codigo copiar" id="copiar" aria-label="${esc(t('Copiar el código'))}">${esc(codigoLegible(g.code))} ${ic('content_copy')}</button></p>
      <p class="muted">${esc(aunNoVale(g)
    ? (EN ? `Valid from ${fecha(g.starts_at, { day: 'numeric', month: 'long' }, tz)} until ${ultimoDiaRegalo(g)}. Show it at the venue; it can be used once.`
      : `Vale desde el ${fecha(g.starts_at, { day: 'numeric', month: 'long' }, tz)} hasta el ${ultimoDiaRegalo(g)}. Enséñalo en el sitio; vale una vez.`)
    : (EN ? `Show it at the venue by ${ultimoDiaRegalo(g)}. It only works once.` : `Enséñalo en el sitio hasta el ${ultimoDiaRegalo(g)}. Vale una vez.`))}</p>
    </div>`);
  $('#copiar')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(g.code); toast(t('Código copiado')); } catch { toast(t('No se ha podido copiar'), true); }
  });
  const sondeo = setInterval(async () => {
    try {
      const ahora = ((await misRegalos()) || []).find((x) => x.id === id);
      if (ahora?.status !== 'validated') return;
      clearInterval(sondeo);
      pintaCanjeado({ titulo: g.gift, negocio: g.business_name, at: ahora.validated_at, tz });
    } catch { /* sin red: se vuelve a mirar */ }
  }, 6000);
  alSalir(() => clearInterval(sondeo));
};

// ── El código, para enseñar en la barra ───────────────────────────────────
/** Avisa en cuanto el negocio valida `code`: Supabase Realtime (la fila es
 * tuya, así que la política deja verla) y, por si el canal no llega, un
 * vistazo cada 5 s. Lo mismo que hace la app (watchValidation). Devuelve la
 * función que lo apaga. */
function vigilaCanje(code, alValidar, tabla = 'redemptions', resto = false) {
  let hecho = false;
  let sondeo = null;
  let canal = null;
  const apaga = () => {
    clearInterval(sondeo);
    if (canal) sb.removeChannel(canal).catch(() => {});
  };
  // `resto` (A35): ya estaba validado y faltaba gente: cuando entran los
  // demás (`seats_in` vuelve a null), con la hora de ahora.
  const avisa = (fila) => {
    if (hecho || fila?.status !== 'validated' || (resto && fila.seats_in != null)) return;
    hecho = true;
    apaga();
    alValidar(resto ? new Date().toISOString() : fila.validated_at || new Date().toISOString());
  };
  canal = sb.channel(`redemption:${code}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: tabla, filter: `code=eq.${code}` },
      (payload) => avisa(payload.new))
    .subscribe();
  const mira = async () => {
    try {
      const { data } = await sb.from(tabla).select(resto ? 'status, validated_at, seats_in' : 'status, validated_at').eq('code', code).maybeSingle();
      avisa(data);
    } catch { /* sin red: se vuelve a mirar en 5 s */ }
  };
  sondeo = setInterval(mira, 5000);
  mira();
  return apaga;
}

/** Recién validado un código de varias plazas: si la puerta apunta que han
 * entrado menos («Entran menos», A35), avisa. Realtime y, por si el canal no
 * llega, un vistazo cada 10 s, durante 11 minutos (como la app,
 * `watchPartEntry`). Sin la columna en la base, nada. Devuelve la función
 * que lo apaga. */
function vigilaParte(code, alEntrarMenos) {
  let hecho = false;
  let sondeo = null;
  let fin = null;
  let canal = null;
  const apaga = () => {
    clearInterval(sondeo);
    clearTimeout(fin);
    if (canal) sb.removeChannel(canal).catch(() => {});
  };
  const avisa = (fila) => {
    if (hecho || fila?.status !== 'validated' || fila.seats_in == null || fila.seats_in >= (fila.seats || 1)) return;
    hecho = true;
    apaga();
    alEntrarMenos(fila.seats_in);
  };
  canal = sb.channel(`redemption-part:${code}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'redemptions', filter: `code=eq.${code}` },
      (payload) => avisa(payload.new))
    .subscribe();
  sondeo = setInterval(async () => {
    try {
      const { data, error } = await sb.from('redemptions').select('status, seats, seats_in').eq('code', code).maybeSingle();
      if (error) { apaga(); return; } // una base sin `seats_in`
      avisa(data);
    } catch { /* sin red: se vuelve a mirar en 10 s */ }
  }, 10000);
  fin = setTimeout(apaga, 11 * 60 * 1000);
  return apaga;
}

/** Validado por error: si el negocio lo deshace (solo se puede durante 10
 * minutos), avisa. Realtime y, por si el canal no llega, un vistazo cada 15
 * s, ese rato. Lo mismo que la app (watchUndo). Devuelve la función que lo
 * apaga. */
function vigilaDeshecho(code, alDeshacer) {
  let hecho = false;
  let sondeo = null;
  let fin = null;
  let canal = null;
  const apaga = () => {
    clearInterval(sondeo);
    clearTimeout(fin);
    if (canal) sb.removeChannel(canal).catch(() => {});
  };
  const avisa = (fila) => {
    if (hecho || !fila?.status || fila.status === 'validated') return;
    hecho = true;
    apaga();
    alDeshacer();
  };
  canal = sb.channel(`redemption-undo:${code}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'redemptions', filter: `code=eq.${code}` },
      (payload) => avisa(payload.new))
    .subscribe();
  sondeo = setInterval(async () => {
    try {
      const { data } = await sb.from('redemptions').select('status').eq('code', code).maybeSingle();
      avisa(data);
    } catch { /* sin red: se vuelve a mirar en 15 s */ }
  }, 15000);
  fin = setTimeout(apaga, 11 * 60 * 1000);
  return apaga;
}

/** El negocio ya lo ha validado: la confirmación grande, como en la app. */
function pintaCanjeado({ titulo, negocio, benef, at, volver = '/cuenta/codigos', tz, code = '' }) {
  const hora = fecha(at, { hour: '2-digit', minute: '2-digit' }, tz);
  pinta(`
    <div class="ticket canjeado" role="status">
      <p class="hecho-ic" aria-hidden="true">${MARCA_HECHO}</p>
      <h1>${esc(t('¡Canjeado!'))}</h1>
      <p><b>${esc(titulo || '')}</b></p>
      ${negocio ? `<p class="muted">${esc(negocio)}</p>` : ''}
      ${benef ? `<p><span class="tag grande">${esc(benef)}</span></p>` : ''}
      <p class="muted">${esc(EN ? `Validated at ${hora}` : `Validado a las ${hora}`)}</p>
      <p class="muted">${esc(t('El negocio ya lo ha registrado. Disfrútalo y, si quieres, deja una reseña luego.'))}</p>
      <div id="sellosCanje"></div>
      <p><a class="pill accent" href="${esc(volver)}">${esc(t('Listo'))}</a></p>
    </div>`);
  I18N.translate(view);
  if (navigator.vibrate) navigator.vibrate(120);
  if (code) sellosDelCanje(code);
}

/** Si el canje ha dejado sello: en qué tarjeta, cuántos llevas y si ya toca
 * premio (como la app). Tocarlo abre «Tarjetas de sellos». */
async function sellosDelCanje(code) {
  try {
    const { data } = await sb.from('stamps').select('card_id, redemptions!inner(code)').eq('redemptions.code', code);
    const ids = new Set((data || []).map((r) => r.card_id));
    if (!ids.size) return;
    const tarjetas = ((await llamar('my_stamp_cards', {})) || []).filter((c) => ids.has(c.id));
    const caja = $('#sellosCanje');
    if (!caja || !tarjetas.length) return;
    caja.innerHTML = tarjetas.map((c) => {
      const listo = c.pending_code || c.stamps >= c.goal;
      const falta = c.goal - c.stamps;
      const card = c.name || t('Tarjeta de sellos');
      const count = c.stamps;
      const goal = c.goal;
      return `<a class="ocard sello-canje" href="/cuenta/tarjetas">
        <span class="ph">${ic('local_activity')}</span>
        <span class="ocard-body"><b>${esc(EN ? `One more stamp on ${card}: ${count} of ${goal}` : `Un sello más en ${card}: llevas ${count} de ${goal}`)}</b>
          <span class="muted">${esc(listo ? t('¡Te toca premio!') : falta === 1 ? t('Te falta 1 sello') : (EN ? `${falta} stamps to go` : `Te faltan ${falta} sellos`))}</span>
          ${goal <= 20 ? `<span class="huecos${count >= goal ? ' completa' : ''}" aria-hidden="true">${Array.from({ length: goal }, (_, i) =>
            `<span class="${i < count ? 'lleno' : ''}${i === count - 1 ? ' cae' : ''}"></span>`).join('')}</span>` : ''}</span></a>`;
    }).join('');
    // Tarjeta completa: con el destello, una vibración algo más marcada.
    if (tarjetas.some((c) => c.stamps >= c.goal) && navigator.vibrate && !QUIETO.matches) setTimeout(() => navigator.vibrate(40), 800);
  } catch { /* sin red: el canje, sin la línea del sello */ }
}

/** Lo que va el reloj del servidor por delante del ordenador (ms) según su
 * `now`; 0 si no viene (una base de antes). */
function horaServidor(now) {
  const at = now ? Date.parse(now) : NaN;
  return Number.isFinite(at) ? at - Date.now() : 0;
}

/** «Tu primer código» (como la app, «Ayuda guiada», 18-11): la primera vez
 * que alguien ve un código suyo, una frase debajo; una sola vez por persona
 * en este navegador (se apunta al enseñarla; no se borra al cerrar sesión).
 * En la web no hay pantalla de bloqueo: la frase no la nombra. */
function primerCodigo() {
  if (!YO) return false;
  const k = `klendar.primer_codigo.${YO.id}`;
  try {
    if (localStorage.getItem(k)) return false;
    localStorage.setItem(k, '1');
    return true;
  } catch { return false; }
}

/** Los años cumplidos el día `dia` (AAAA-MM-DD) de quien nació el `nac`. */
function edadEn(nac, dia) {
  const [a, m, d] = String(nac).slice(0, 10).split('-').map(Number);
  const [A, M, D] = String(dia).slice(0, 10).split('-').map(Number);
  return A - a - (M < m || (M === m && D < d) ? 1 : 0);
}
/** La edad de «Para ir» (+16, +21, +25…) y la tuya el día del plan (revisión
 * 3-12, A15; como `ageBeforeCode` de la app): si no llega, un aviso suave con
 * «Seguir igualmente». No se para a nadie (el local mira el DNI) y al negocio
 * no se le dice nada. Sin la edad del plan o sin la tuya, o si falla algo,
 * sigue. false si se vuelve. */
async function avisoEdad(id, rp, volver) {
  let need = null;
  let nac = null;
  let dia = null;
  try {
    const [m, fila, p] = await Promise.all([
      llamar('offer_marks', { p_offer: id }).catch(() => null),
      llamar('offer_detail', { p_id: id, p_rp: rp || null }).catch(() => null),
      YO?.id ? sb.from('profiles').select('birth_date').eq('id', YO.id).maybeSingle().then((r) => r.data, () => null) : null,
    ]);
    const o = Array.isArray(fila) ? fila[0] : fila;
    need = window.KlendarMarcas?.edadDe(false, m?.min_age) ?? null;
    nac = p?.birth_date || null;
    // El día del evento en Madrid (como la app, en la hora del móvil); una
    // oferta, hoy.
    const cuando = (o?.kind === 'future_event' && o?.event_at) ? new Date(o.event_at) : new Date();
    dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(cuando);
  } catch { return true; }
  if (!need || !nac || !dia || edadEn(nac, dia) >= need) return true;
  return new Promise((sigue) => {
    pinta(`
      <div class="ticket" id="avisoEdad">
        <h1>${esc(t('Es para mayores de {n}').replace('{n}', need))}</h1>
        <p class="muted">${esc(t('Según tu fecha de nacimiento, ese día aún no tendrás {n} años: en la puerta pueden pedirte el DNI y no dejarte entrar.').replace('{n}', need))}</p>
        <p class="acciones">
          <button type="button" class="pill accent" id="edadSigue">${esc(t('Seguir igualmente'))}</button>
          <a class="pill" href="${esc(volver)}">${esc(t('Cancelar'))}</a>
        </p>
      </div>`);
    I18N.translate(view);
    $('#edadSigue').addEventListener('click', () => sigue(true), { once: true });
  });
}

/** ¿Tienes ya un código sin usar de esta publicación? Lo dice la base (uno
 * guardado aquí pudo anularse desde otro sitio, y entonces abrir el enlace
 * sacaría otro). Con [plazas], solo si son las mismas: pedir más desde un
 * enlace se pregunta. Si la base no contesta, la copia de este navegador
 * (`'copia'`: ya pintada) o, sin copia, `false`: se pregunta, como siempre. */
async function yaTengoCodigo(id, plazas, guardado) {
  const ruta = rutaActual().crudo;
  const copia = guardado && !guardado.named ? guardado : null;
  const espera = copia ? setTimeout(() => { if (rutaActual().crudo === ruta) pintaCodigoGuardado(copia); }, 2500) : null;
  try {
    const { data, error } = await sb.from('redemptions').select('seats').eq('offer_id', id).eq('user_id', YO.id)
      .eq('status', 'pending').gt('expires_at', new Date().toISOString()).limit(1);
    if (error) throw error;
    return !!data?.length && (plazas == null || (data[0].seats || 1) === plazas);
  } catch (e) {
    if (!copia || !sinRedCuenta(e)) return false;
    if (rutaActual().crudo === ruta) pintaCodigoGuardado(copia);
    return 'copia';
  } finally { clearTimeout(espera); }
}
RUTAS.codigo = async ([id], params, crudo) => {
  // `?rp=` se queda en la ruta si antes hay que entrar o crear la cuenta.
  if (!exigeSesion(`codigo/${id}${params.toString() ? `?${params}` : ''}`, { alta: !!rrppDeParams(params) })) return;
  const plazas = Math.max(1, Math.min(10, parseInt(params.get('plazas') || '1', 10) || 1));
  // Llegada desde el enlace de un RRPP (assets/cuenta/rrpp.js): cuenta para su lista.
  const rp = rrppDeParams(params);
  const conRp = rp ? `?rp=${rp}` : '';
  // Sin red y con el código guardado: se enseña ya (no se pide nada a la base,
  // así que no hace falta confirmar nada).
  const guardado = codigoGuardado(id);
  if (navigator.onLine === false && guardado) { pintaCodigoGuardado(guardado); return; }
  // Recargar la página o volver a su enlace con el código ya sacado (en la
  // puerta, el navegador del móvil la descarga y la recarga): se enseña.
  const pulsado = hayIntencion(crudo);
  const vivo = pulsado ? false : await yaTengoCodigo(id, params.has('plazas') ? plazas : null, guardado);
  if (vivo === 'copia') return; // sin red a medias: ya está pintada la guardada
  // Abierto desde fuera y sin tenerlo, no se saca el código (ni se reservan
  // plazas) sin pulsar.
  if (!pulsado && !vivo && !(await confirmaEnlace(crudo, {
    // Como la app: el mismo título y botón con una plaza o con varias, y por
    // qué se pregunta.
    titulo: t('¿Conseguir tu código?'), que: await queOferta(id, rp),
    texto: `${plazas > 1 ? `${EN ? `For ${plazas} people. The code is valid for all the places.` : `Para ${plazas} personas. El código vale por todas las plazas.`} ` : ''}${t('Has llegado desde un enlace. Consíguelo solo si vas a usarlo: si hay plazas, quedan reservadas a tu nombre.')}`,
    boton: t('Conseguir el código'), volver: `${pre}/o/${encodeURIComponent(id)}${conRp}`,
  }))) return;
  // «Para ir» +16/+21/+25 y tu edad no llega ese día: un aviso antes (A15).
  if (!guardado && !vivo && !(await avisoEdad(id, rp, `${pre}/o/${encodeURIComponent(id)}${conRp}`))) return;
  // La zona del negocio, para «vale hasta el…» y la hora del canje.
  let tk;
  let tz;
  // Con mala cobertura la base puede tardar mucho: si hay una copia que aún
  // vale, a los 2,5 s se enseña la copia y, cuando conteste, lo de la base
  // (revisión 3-12, A29; como la app).
  const aqui = location.pathname;
  const copia = guardado && !guardado.named
    ? setTimeout(() => { if (location.pathname === aqui) pintaCodigoGuardado(guardado); }, 2500) : null;
  try {
    [tk, tz] = await Promise.all([
      reservaJunta(id, plazas, rp),
      llamar('offer_tz', { p_offer: id }).catch(() => null),
    ]);
    clearTimeout(copia);
    // Se ha ido a otra pantalla mientras tanto: no se pinta encima.
    if (location.pathname !== aqui) return;
  } catch (e) {
    clearTimeout(copia);
    // Exclusiva para favoritos o clientes y no es tu caso: se dice de quién
    // es y cómo conseguirla, no un error suelto.
    if (e.clave === 'audience_only') {
      pintaExclusiva(e.datos?.audience, e.datos?.business_id, e.datos?.business_name);
      return;
    }
    // 4 «No vino» en 60 días (EIPD PA-18): hasta cuándo y cuáles, con «Sí
    // fui» en /cuenta/no-fui (como la app).
    if (e.clave === 'no_show_blocked' && e.datos?.until) {
      pinta(`
        <div class="ticket">
          <h1>${esc(t('No puedes reservar hasta el {fecha}.').replace('{fecha}', fecha(e.datos.until, { day: 'numeric', month: 'long' })))}</h1>
          <p><b>${esc(await queOferta(id, rp))}</b></p>
          <p class="muted">${esc(t('No fuiste a varias reservas sin anularlas. Si alguna no es así, pide que lo revisemos.'))}</p>
          <p class="acciones">
            <a class="pill accent" href="/cuenta/no-fui">${esc(t('Ver cuáles'))}</a>
            <a class="pill" href="${pre}/o/${esc(id)}${conRp}">${esc(t('Volver a la publicación'))}</a>
          </p>
        </div>`);
      return;
    }
    // Las reservas aún no han abierto (`reservation_opening`): cuándo abren y
    // «Avísame», como la ficha.
    if (e.clave === 'not_started' && e.datos?.reason === 'reservations_not_open' && e.datos?.opens_at) {
      pinta(`
        <div class="ticket">
          <h1>${esc(t('Las reservas todavía no han abierto'))}</h1>
          <p><b>${esc(await queOferta(id, rp))}</b></p>
          <p class="muted">${esc(abrenTexto(e.datos.opens_at))}.</p>
          <p class="acciones">
            <a class="pill accent" href="/cuenta/avisame/${esc(id)}">${esc(t('Avísame'))}</a>
            <a class="pill" href="${pre}/o/${esc(id)}${conRp}">${esc(t('Volver a la publicación'))}</a>
          </p>
        </div>`);
      return;
    }
    // Solo para la primera visita (como la app, `redeemErrorFirstVisit`): por
    // qué no, con el nombre del negocio; antes salía «Algo no ha ido bien».
    if (e.clave === 'first_visit_only' || e.clave === 'first_visit_team') {
      e.message = e.clave === 'first_visit_team'
        ? t('Es para clientes nuevos y eres del equipo del negocio.')
        : t('Esta oferta es solo para la primera visita a {negocio}, y ya has canjeado allí antes.')
          .replace('{negocio}', e.datos?.business_name || t('este negocio'));
      throw e;
    }
    // En un evento no se «canjea»: se entra con la reserva (como la app,
    // `redeemErrorAlreadyUsedReservation`; P1 de §4zzz-revfinal).
    if (e.clave === 'already_redeemed') {
      try {
        const fila = await llamar('offer_detail', { p_id: id, p_rp: rp || null });
        if ((Array.isArray(fila) ? fila[0] : fila)?.kind === 'future_event') e.message = t('Ya has entrado con esta reserva.');
      } catch { /* sin la ficha, el texto de una oferta */ }
    }
    // De RRPP (solo con su enlace, sin plazas en su lista, ya es tarde, es
    // tu propio enlace o eres del equipo): se cuenta en su pantalla.
    if (await rrppErrorCodigo(e, id, rp)) return;
    // Sin red: el guardado, si lo hay y no ha caducado; si no, el error.
    const g = sinRedCuenta(e) ? codigoGuardado(id) : null;
    if (g) { pintaCodigoGuardado(g); return; }
    throw e;
  }
  recuerdaCodigos([{ ...tk, offer_id: id, tz }]);
  let respuestasP = null;
  if (tk.junta) {
    // Fueron con la reserva (A34): se quitan las de antes y, si las respuestas
    // no llegaron, «Faltan tus respuestas» en el código.
    const pendC = tomaContacto(id);
    const pendR = typeof tomaRespuestas === 'function' ? tomaRespuestas(id) : null;
    if (pendC?.saveToProfile) llamar('set_my_contact_phone', { p_phone: pendC.saveToProfile }).catch(() => null);
    if (pendR && tk.answers && tk.answers !== 'ok' && typeof guardaFaltan === 'function') guardaFaltan(id, pendR);
    // El teléfono no se ha podido guardar (A34): la reserva está, y se dice
    // (antes, nada; P05, A-149).
    if (tk.phone === 'failed') toast(t('Tu reserva está hecha, pero no hemos podido guardar tu teléfono. Puedes ponerlo en tu perfil.'), true);
  } else {
    // Una base sin `start_booking`: aparte, como antes.
    // El teléfono que dio antes de reservar (una copia, con esta reserva).
    aplicaContacto('reservation', id, tomaContacto(id));
    // Las respuestas a las preguntas del negocio (si las había).
    respuestasP = typeof aplicaRespuestas === 'function' ? aplicaRespuestas(id, tomaRespuestas(id)) : null;
  }
  // Con carné: «Lleva el carné de estudiante: te lo pedirán en el local.»
  // (lo comprueba el local, como en la app). Aparte: un fallo no estorba.
  // «Para ir»: con 16, 21 o 25, «Lleva el DNI: +21» (lo mira el local; el
  // escáner le dice «Mira el DNI: +21»). Sin la migración, sin `min_age`.
  llamar('offer_marks', { p_offer: id }).then((m) => {
    const KMt = window.KlendarMarcas;
    if (!KMt || !m) return;
    const caja = $('#notaCarne');
    const docs = KMt.documentos(m.card_requirements, LANG);
    if (caja && docs) {
      caja.textContent = KMt.t(LANG).cardBring(docs);
      caja.hidden = false;
    }
    const edad = Number(m.min_age);
    const cajaEdad = $('#notaEdad');
    if (cajaEdad && [16, 21, 25].includes(edad)) {
      cajaEdad.textContent = KMt.t(LANG).ageBring(edad);
      cajaEdad.hidden = false;
    }
  }).catch(() => null);
  const url = `https://klendar.app/r/${tk.code}`;
  const caduca = new Date(tk.expires_at);
  // La hora del servidor (`now`), no la del ordenador: la cuenta atrás no se
  // falsea si va mal (revisión de códigos, 15-11).
  const desfase = horaServidor(tk.now);
  const ahora = () => Date.now() + desfase;
  // «Ya no voy» y «Una plaza menos» también en la última hora, como la app
  // (P1 de Iván, 26-11; revisión general 3, P-1).
  const benef = beneficio(tk.discount, tk.price_cents, tk.currency);
  pinta(`
    <p class="crumbs"><a href="/cuenta/codigos">${esc(t('Tus códigos'))}</a></p>
    <div class="ticket codigo-qr">
      <div class="tk-cabeza">
      <p class="muted">${esc(tk.business_name || '')}</p>
      <h1>${esc(tk.offer_title || '')}</h1>
      ${tk.offer_kind !== 'flash_offer' && cuandoReserva(tk.event_at, tz) ? `<p class="tk-cuando"><b>${esc(cuandoReserva(tk.event_at, tz))}</b></p>` : ''}
      ${tk.promoter_name ? `<p class="muted">${esc(EN ? `${tk.promoter_name}'s list` : `Lista de ${tk.promoter_name}`)}</p>` : ''}
      ${tk.seats_in != null
    // A35: ya ha entrado una parte del grupo; el resto, con este mismo código.
    ? `<p class="tk-parte" id="parteDentro"><b>${esc(t('Han entrado {n} de {total}. El resto entra con este mismo código.')
      .replace('{n}', tk.seats_in).replace('{total}', tk.seats || 1))}</b></p>`
    : (tk.seats || 1) > 1 ? `<p class="muted"><b>${tk.seats} ${esc(t('plazas'))}</b></p>` : ''}
      ${benef ? `<p><span class="tag grande">${esc(benef)}</span></p>` : ''}
      ${tk.price_kept ? `<p class="muted">${esc(t('Mantienes el precio de cuando lo conseguiste.'))}</p>` : ''}
      <p class="nota-carne" id="notaCarne" hidden></p>
      <p class="nota-carne" id="notaEdad" hidden></p>
      ${(tk.seats || 1) > 1 && !tk.discount && tk.price_cents != null
        ? `<p class="muted">${esc(EN
          ? `${money(tk.price_cents, tk.currency)} each · ${money(tk.price_cents * tk.seats, tk.currency)} in total`
          : `${money(tk.price_cents, tk.currency)} por persona · ${money(tk.price_cents * tk.seats, tk.currency)} en total`)}</p>` : ''}
      </div>
      <div class="tk-qr">
      <div class="qr" id="qr" role="img" aria-label="${esc(t('Código QR para que el negocio valide tu canje'))}"></div>
      ${tk.named
        // Nominativa: sin el código suelto (ni copiarlo): solo vale el QR.
        ? `<p class="muted">${esc(t('Entrada nominativa: el QR cambia cada 30 segundos. Una captura no sirve.'))}</p>
      <p class="muted" id="qr-cambia" aria-hidden="true"></p>`
        : `<p><button type="button" class="codigo copiar" id="copiar" aria-label="${esc(t('Copiar el código'))}">${esc(codigoLegible(tk.code))} ${ic('content_copy')}</button></p>`}
      </div>
      <div class="tk-resto">
      <p class="muted" id="cuenta" aria-live="polite"></p>
      <div id="caducado" hidden>
        <p><b>${esc(t('El código ha caducado'))}</b></p>
        <p><button class="pill accent" id="otro-codigo" type="button">${ic('refresh')} ${esc(t('Generar otro código'))}</button></p>
      </div>
      <p class="muted" id="instrucciones">${esc(tk.named
        ? t('Enseña este código en el local para que lo escaneen. Solo vale una vez.')
        // Con el código escrito debajo del QR, qué hacer si no lo pueden escanear (como la app).
        : t('Enseña este código en el local para que lo escaneen. Si no pueden escanearlo, que escriban el código de debajo. Solo vale una vez.'))}</p>
      ${primerCodigo() ? `<p class="primer-codigo">${ic('storefront')} ${esc(t('Enséñalo en el local para que te lo validen. Lo tienes en Tus códigos.'))}</p>` : ''}
      <div class="tus-respuestas" id="tusRespuestas" hidden></div>
      ${tk.seats_in == null && (tk.offer_kind ?? 'future_event') === 'future_event' && (tk.seats || 1) > 1 ? `<p id="unaMenosCaja" hidden><button class="pill" id="una-menos" type="button">${esc(t('Una plaza menos'))}</button></p>` : ''}
      ${tk.seats_in == null && (tk.offer_kind ?? 'future_event') === 'future_event' ? `<p><button class="pill" id="anular" type="button">${esc(t('Ya no voy: anular la reserva'))}</button></p>` : ''}
      ${tk.seats_in == null && (tk.offer_kind ?? 'future_event') !== 'future_event' ? `<p><button class="pill" id="ya-no" type="button">${esc(t('Ya no lo quiero'))}</button></p>` : ''}
      ${tk.seats_in != null && tk.seats_in < (tk.seats || 1) ? `<p><button class="pill" id="no-vienen" type="button">${esc(t('No vienen los demás'))}</button></p>` : ''}
      </div>
    </div>`);
  // «Tus respuestas» (preguntas al reservar), en un evento con reserva.
  if ((tk.offer_kind ?? 'future_event') === 'future_event' && typeof pintaTusRespuestas === 'function') {
    pintaTusRespuestas(id, respuestasP).catch(() => null);
  }
  // El código de debajo del QR se copia de un toque (como en la app).
  $('#copiar')?.addEventListener('click', async () => {
    // Como se ve (mayúsculas y de cuatro en cuatro), como la app: «Validar»
    // del panel lo acepta así.
    try { await navigator.clipboard.writeText(codigoLegible(tk.code)); toast(t('Código copiado')); } catch { toast(t('No se ha podido copiar'), true); }
  });
  // «Una plaza menos» (revisión 3-12, A36): de 4 falla uno y no hay que
  // anular y volver a reservar; la plaza pasa a la lista de espera. Solo con
  // la base que lo tiene (migración 20261298000000 de la app).
  if ($('#unaMenosCaja')) {
    puedeQuitarPlaza().then((si) => { const c = $('#unaMenosCaja'); if (c) c.hidden = !si; });
  }
  // Tras «Entran 2 de 4» (A35), los que faltan no vienen: sus plazas pasan a
  // quien espera (P05, A-149; migración 20261299801040 de la app).
  $('#no-vienen')?.addEventListener('click', async (ev) => {
    const boton = ev.currentTarget;
    const faltan = (tk.seats || 1) - tk.seats_in;
    if (!(await confirma({
      titulo: faltan === 1 ? t('¿Soltar la plaza que falta?') : t('¿Soltar las {n} plazas que faltan?').replace('{n}', faltan),
      texto: t('Pasan a quien espera y ya no se puede entrar con ellas. No se puede deshacer.'),
      aceptar: t('Soltarlas'),
      cancelar: t('Mantenerla'),
    }))) return;
    boton.disabled = true;
    try {
      await llamar('redemption_rest_not_coming', { p_code: tk.code });
      toast(t('Hecho: la reserva se queda con los que habéis entrado.'));
      navegar();
    } catch (e) {
      toast(e.message, true);
      if (boton.isConnected) boton.disabled = false;
    }
  });
  $('#una-menos')?.addEventListener('click', async (ev) => {
    const boton = ev.currentTarget;
    if (boton.disabled) return;
    const quedan = (tk.seats || 1) - 1;
    if (!(await confirma({
      titulo: t('¿Una plaza menos?'),
      texto: quedan === 1 ? t('La reserva se queda en 1 plaza y la que sueltas pasa a quien espera. No se puede deshacer.')
        : t('La reserva se queda en {n} plazas y la que sueltas pasa a quien espera. No se puede deshacer.').replace('{n}', quedan),
      aceptar: t('Quitar una plaza'),
      cancelar: t('Mantenerla'),
    }))) return;
    boton.disabled = true;
    try {
      const r = await llamar('drop_redemption_seat', { p_code: tk.code });
      toast(r.seats === 1 ? t('Hecho: ahora es para 1') : t('Hecho: ahora sois {n}').replace('{n}', r.seats));
      // El mismo código, con las plazas de ahora.
      navegar();
    } catch (e) {
      const van = Number(e.datos?.going) || 1;
      toast(e.clave === 'last_seat' ? t('Es la última plaza: para anularla, «Ya no voy».')
        // A-67: los amigos que van con sus plazas, primero.
        : e.clave === 'friends_going' ? (van === 1
          ? t('Un amigo va con una de tus plazas: tiene que soltarla él antes de quitarla.')
          : t('{n} amigos van con tus plazas: tienen que soltarlas ellos antes de quitarlas.').replace('{n}', van))
        : e.clave === 'not_pending' ? t('Esta reserva ya no se podía anular (se usó o ha caducado).') : e.message, true);
      if (boton.isConnected) boton.disabled = false;
    }
  });
  // «Ya no voy»: las plazas quedan libres y la lista de espera se entera.
  $('#anular')?.addEventListener('click', async (ev) => {
    const boton = ev.currentTarget;
    if (boton.disabled) return;
    if (!(await confirma({
      titulo: t('¿Anular la reserva?'),
      texto: t('Tus plazas quedan libres para otra persona y este código deja de valer. Si cambias de idea, puedes volver a reservar mientras quede sitio.'),
      aceptar: t('Anular'),
      cancelar: t('Mantenerla'),
      peligro: true,
    }))) return;
    boton.disabled = true;
    try {
      await llamar('cancel_redemption', { p_code: tk.code });
      olvidaCodigo(id);
      toast(t('Reserva anulada. Gracias por dejar el sitio libre.'));
      vuelve('codigos');
    } catch (e) {
      // `llamar` ya trae el texto traducido; «not_pending» tiene el suyo.
      toast(e.clave === 'not_pending' ? t('Esta reserva ya no se podía anular (se usó o ha caducado).') : e.message, true);
      if (boton.isConnected) boton.disabled = false;
    }
  });
  // «Ya no lo quiero» (el código de una oferta): deja de valer y no gasta el
  // uso; la misma `cancel_redemption` que «Ya no voy». Sale en «Pasados»
  // como anulado (migración 20261291100000, como la app).
  $('#ya-no')?.addEventListener('click', async (ev) => {
    const boton = ev.currentTarget;
    if (boton.disabled) return;
    if (!(await confirma({
      titulo: t('¿Anular este código?'),
      texto: t('El código deja de valer y no gasta tu uso. Puedes volver a pedirlo mientras la oferta siga y te queden usos.'),
      aceptar: t('Anular'),
      cancelar: t('Mantenerlo'),
      peligro: true,
    }))) return;
    boton.disabled = true;
    try {
      await llamar('cancel_redemption', { p_code: tk.code });
      olvidaCodigo(id);
      toast(t('Código anulado.'));
      vuelve('codigos');
    } catch (e) {
      toast(e.clave === 'not_pending' ? t('Este código ya no se podía anular (se usó o ha caducado).') : e.message, true);
      if (boton.isConnected) boton.disabled = false;
    }
  });
  // Caducado: se pide otro a la base (start_redemption da uno nuevo) sin
  // salir de aquí, como el botón de la app.
  $('#otro-codigo').addEventListener('click', () => navegar());
  if (tk.named) {
    // Entrada nominativa (migración 20261241100001): el QR cambia cada 30 s,
    // firmado con la clave del QR de cliente (`bonoFirma`, assets/cuenta/bonos.js):
    // `…/r/<código>.<ventana>.<firma>`. Una captura no sirve.
    await qrNominativo(tk.code);
  } else {
    const qr = window.qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    $('#qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  }
  // Con varios códigos a la vez: pasar de uno a otro (B10).
  navCodigos(id);

  // En cuanto el negocio lo valida, esta pantalla se entera sola.
  // Con una parte del grupo dentro (A35), cuando entra el resto.
  alSalir(vigilaCanje(tk.code, (at) => {
    olvidaCodigo(id); // ya está usado: no se enseña sin red
    pintaCanjeado({ titulo: tk.offer_title, negocio: tk.business_name, benef, at, tz, code: tk.code });
    // Si la puerta apunta que han entrado menos (A35), el código vuelve para
    // los que faltan.
    if ((tk.seats || 1) > 1) {
      alSalir(vigilaParte(tk.code, () => {
        marcaIntencion(crudo);
        navegar();
      }));
    }
    // Validado por error y deshecho por el negocio: el código vuelve.
    alSalir(vigilaDeshecho(tk.code, () => {
      toast(t('El negocio ha deshecho la validación: tu código vuelve a valer.'));
      marcaIntencion(crudo);
      navegar();
    }));
  }, 'redemptions', tk.seats_in != null));

  // La cuenta atrás, o hasta cuándo vale si queda más de una hora. Un código
  // largo (una entrada para el sábado) se mira cada 30 s, como en la app, y
  // al bajar de la hora, cada segundo (antes seguía de 30 en 30 s:
  // «Válido durante 59:30», «59:00»…; la app, `ticketTickDelay`).
  let reloj = null;
  const pintaCuenta = () => {
    const el = $('#cuenta');
    if (!el) return;
    const falta = caduca.getTime() - ahora();
    if (falta <= 0) {
      el.textContent = '';
      $('#qr')?.classList.add('caducado');
      $('#caducado').hidden = false;
      $('#instrucciones').hidden = true;
      $('#anular')?.remove();
      return;
    }
    if (falta >= 3600 * 1000) {
      el.textContent = `${t('Vale hasta el')} ${fecha(tk.expires_at, undefined, tz)}`;
      reloj = setTimeout(pintaCuenta, Math.max(1000, Math.min(30000, falta - 3600 * 1000 + 50)));
      return;
    }
    const m = Math.floor(falta / 60000);
    const s = Math.floor((falta % 60000) / 1000);
    el.textContent = `${t('Válido durante')} ${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    reloj = setTimeout(pintaCuenta, 1000);
  };
  alSalir(() => clearTimeout(reloj));
  pintaCuenta();
};

/** El anillo de un QR que cambia solo cada `paso` segundos (como la app): se
 * vacía en esos segundos; así se ve que es en vivo, no una captura. */
function anilloQr(el, queda, paso) {
  let r = el.querySelector('.qr-anillo rect');
  if (!r) {
    el.insertAdjacentHTML('beforeend', '<svg class="qr-anillo" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'
      + '<rect x="1" y="1" width="98" height="98" rx="9" pathLength="1"/></svg>');
    r = el.querySelector('.qr-anillo rect');
  }
  r.style.strokeDashoffset = String(1 - Math.max(0, Math.min(1, queda / paso)));
}

/** El QR de una entrada nominativa en `#qr`, que cambia cada 30 s (como el
 * QR de cliente: la clave y el secreto de `customer_qr_key`, la hora del
 * servidor y HMAC-SHA256). Se para solo al salir de la pantalla. */
async function qrNominativo(code) {
  const caja = $('#qr');
  if (!window.crypto?.subtle) {
    caja.outerHTML = `<p><b>${esc(t('Este navegador no puede enseñar el QR. Ábrelo en la app de Klendar o en otro navegador.'))}</b></p>`;
    return;
  }
  const clave = await llamar('customer_qr_key', {});
  const desfase = Number(clave.now || 0) - Math.floor(Date.now() / 1000);
  const paso = Number(clave.step || 30);
  let pintada = -1;
  let reloj = null;
  const tick = async () => {
    const el = $('#qr');
    if (!el) { clearInterval(reloj); return; }
    const ahora = Math.floor(Date.now() / 1000) + desfase;
    const w = Math.floor(ahora / paso);
    const cambia = $('#qr-cambia');
    if (cambia) {
      cambia.textContent = EN ? `Changes in ${paso - (ahora % paso)}s: a screenshot won't work`
        : `Cambia en ${paso - (ahora % paso)} s: una captura no sirve`;
    }
    if (w !== pintada) {
      pintada = w;
      const firma = (await bonoFirma(clave.secret, `${code}.${w}`)).slice(0, 12);
      const qr = window.qrcode(0, 'M');
      qr.addData(`https://klendar.app/r/${code}.${w}.${firma}`);
      qr.make();
      el.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    }
    anilloQr(el, paso - (ahora % paso), paso);
  };
  reloj = setInterval(tick, 1000);
  alSalir(() => clearInterval(reloj));
  await tick();
}

// ── Reservar plaza: primero «¿para cuántos?» si el evento deja varias ─────
RUTAS.reservar = async ([id], params) => {
  const rp = rrppDeParams(params);
  const conRp = rp ? `?rp=${rp}` : '';
  if (!exigeSesion(`reservar/${id}${conRp}`, { alta: !!rp })) return;
  const fila = await llamar('offer_detail', { p_id: id, p_rp: rp || null });
  const o = Array.isArray(fila) ? fila[0] : fila;
  if (!o) { pinta(pantallaVacia({ icono: 'explore', titulo: t('Esa publicación ya no existe.'), h: 'h1', botones: `<a class="pill accent" href="${I18N.web('/explorar', '/en/explore')}">${esc(t('Buscar planes'))}</a>` })); return; }
  if (o.locked) { pintaExclusiva(o.audience, o.business_id, o.business_name); return; }
  // Con el enlace de un RRPP, tampoco más de las que quedan en su lista
  // (como la app: si no, «3 personas» acababa en «no quedan plazas»).
  const pr = o.promoter;
  const lista = pr && pr.in_offer && !pr.self && !pr.team && pr.quota_left != null ? Number(pr.quota_left) : null;
  const tope = Math.max(1, Math.min(o.max_seats || 1, o.seats_left == null ? 10 : o.seats_left, lista > 0 ? lista : 10));
  // Con el código ya cogido no se vuelve a preguntar «¿Para cuántos?»: va a
  // tu código, con las plazas que ya tiene (como la app).
  const { data: vivo } = await sb.from('redemptions').select('id').eq('offer_id', id).eq('user_id', YO.id)
    .eq('status', 'pending').gt('expires_at', new Date().toISOString()).limit(1)
    .then((r) => r, () => ({ data: [] }));
  // Con `app_config.contact_details`, en un evento con reserva: el teléfono
  // por si hay cambios (y, si deja varias, «¿Para cuántos?» en la misma
  // pantalla). Se aplica en cuanto la reserva existe (RUTAS.codigo).
  const yaTiene = (vivo || []).length > 0;
  // «Preguntas al reservar» (`app_config.booking_questions`), en un evento
  // con reserva: antes de reservar, las del negocio (y «¿Para cuántos?» en
  // la misma pantalla). Se mandan en cuanto la reserva existe (RUTAS.codigo).
  const bq = !yaTiene && o.kind === 'future_event' && o.reservations_enabled && typeof preguntasDe === 'function'
    ? await preguntasDe(id) : { questions: [] };
  let plazasElegidas = null;
  if (typeof guardaRespuestas === 'function') guardaRespuestas(id, null);
  if ((bq.questions || []).length) {
    hayIntencion(`reservar/${id}${conRp}`); // se gasta: reservar es el botón de aquí
    const plazasP = tope > 1 ? `<fieldset class="plazas"><legend>${esc(t('¿Para cuántos?'))}</legend>
        ${Array.from({ length: tope }, (_, i) => i + 1).map((n) => `<label class="check"><input type="radio" name="plazas" value="${n}"${n === 1 ? ' checked' : ''}>
          <span>${n === 1 ? esc(t('Solo yo')) : `${n} ${esc(t('personas'))}`}</span></label>`).join('')}
        <small class="muted">${esc(t('El código vale por todas las plazas: lo enseñas una vez en la puerta.'))}</small></fieldset>` : '';
    const { answers, consents, people, form } = await pantallaPreguntas({
      titulo: t('Unas preguntas de {negocio}').replace('{negocio}', o.business_name || ''), encima: plazasP, qs: bq.questions,
      personas: tope,
      negocio: o.business_name, boton: t('Reservar plaza'), volver: `${pre}/o/${encodeURIComponent(id)}${conRp}`,
      crumbs: `<p class="crumbs"><a href="${pre}/o/${esc(id)}${conRp}">${esc(o.title)}</a></p>`,
    });
    guardaRespuestas(id, answers, consents, people);
    plazasElegidas = Math.max(1, Number(new FormData(form).get('plazas')) || 1);
  }
  const me = !yaTiene && o.kind === 'future_event' && o.reservations_enabled ? await miContacto() : { enabled: false };
  if (me.enabled) {
    hayIntencion(`reservar/${id}${conRp}`); // se gasta: reservar es el botón de aquí
    const plazasHtml = tope > 1 && plazasElegidas == null ? `<fieldset class="plazas"><legend>${esc(t('¿Para cuántos?'))}</legend>
        ${Array.from({ length: tope }, (_, i) => i + 1).map((n) => `<label class="check"><input type="radio" name="plazas" value="${n}"${n === 1 ? ' checked' : ''}>
          <span>${n === 1 ? esc(t('Solo yo')) : `${n} ${esc(t('personas'))}`}</span></label>`).join('')}
        <small class="muted">${esc(t('El código vale por todas las plazas: lo enseñas una vez en la puerta.'))}</small></fieldset>` : '';
    const { r, form } = await pantallaContacto({
      titulo: t('Por si hay algún cambio'), encima: plazasHtml, perfil: me.phone, kind: 'reservation',
      negocio: o.business_name, boton: t('Reservar plaza'), volver: `${pre}/o/${encodeURIComponent(id)}${conRp}`,
      crumbs: `<p class="crumbs"><a href="${pre}/o/${esc(id)}${conRp}">${esc(o.title)}</a></p>`,
    });
    const n = plazasElegidas ?? Math.max(1, Number(new FormData(form).get('plazas')) || 1);
    guardaContacto(id, r);
    const ruta = `codigo/${encodeURIComponent(id)}?plazas=${n}${rp ? `&rp=${rp}` : ''}`;
    // Se ha pulsado «Reservar plaza» aquí: el código no vuelve a preguntar.
    marcaIntencion(ruta);
    irA(ruta, { reemplaza: true });
    return;
  }
  // Ya ha contestado (y elegido cuántos) y no hay teléfono que pedir.
  if (plazasElegidas != null) {
    const ruta = `codigo/${encodeURIComponent(id)}?plazas=${plazasElegidas}${rp ? `&rp=${rp}` : ''}`;
    marcaIntencion(ruta);
    irA(ruta, { reemplaza: true });
    return;
  }
  if (tope <= 1 || yaTiene) {
    // Venía del botón «Reservar» de la ficha: el código no vuelve a preguntar.
    if (hayIntencion(`reservar/${id}${conRp}`)) marcaIntencion(`codigo/${encodeURIComponent(id)}${conRp}`);
    irA(`codigo/${encodeURIComponent(id)}${conRp}`, { reemplaza: true });
    return;
  }
  pinta(`
    <p class="crumbs"><a href="${pre}/o/${esc(id)}${conRp}">${esc(o.title)}</a></p>
    <h1>${esc(t('¿Para cuántos?'))}</h1>
    <p class="muted">${esc(t('El código vale por todas las plazas: lo enseñas una vez en la puerta.'))}</p>
    <div class="hub">${Array.from({ length: tope }, (_, i) => i + 1).map((n) => `
      <a class="hub-i" href="/cuenta/codigo/${esc(id)}?plazas=${n}${rp ? `&rp=${rp}` : ''}"><b>${n === 1 ? esc(t('Solo yo')) : `${n} ${esc(t('personas'))}`}</b></a>`).join('')}
    </div>`);
};

// ── «Avísame» cuando abran las reservas de un evento ──────────────────────
/** «Las reservas abren el viernes 21 de noviembre a las 10:00» (hoy, mañana),
 * en la hora de este ordenador, como la app. */
function abrenTexto(iso) {
  const d = new Date(iso);
  const hora = d.toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' });
  const dia = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dif = Math.round((dia(d) - dia(new Date())) / 864e5);
  if (dif === 0) return t('Las reservas abren hoy a las {hora}').replace('{hora}', hora);
  if (dif === 1) return t('Las reservas abren mañana a las {hora}').replace('{hora}', hora);
  return t('Las reservas abren el {dia} a las {hora}')
    .replace('{dia}', d.toLocaleDateString(LOC, { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^(\p{L}+),\s/u, '$1 '))
    .replace('{hora}', hora);
}

RUTAS.avisame = async ([id], params, crudo) => {
  if (!exigeSesion(`avisame/${id}`)) return;
  const quitar = params?.get('quitar') === '1';
  const volver = `${pre}/o/${encodeURIComponent(id)}`;
  if (!(await confirmaEnlace(crudo, {
    titulo: t(quitar ? '¿Quitar el aviso?' : '¿Te avisamos cuando abran las reservas?'), que: await queOferta(id),
    boton: t(quitar ? 'Quitar' : 'Avísame'), volver,
  }))) return;
  const antes = await llamar('reservation_opening_info', { p_offer: id }).catch(() => null);
  // Ya han abierto (o no hay apertura): a reservar, como el botón de la app.
  if (!quitar && !antes?.alert && !(antes?.enabled && antes.opens_at && !antes.open)) {
    irA(`reservar/${encodeURIComponent(id)}`, { reemplaza: true });
    return;
  }
  let dentro = !!antes?.alert;
  if (dentro === quitar) dentro = await llamar('toggle_opening_alert', { p_offer: id });
  hecho({
    titulo: dentro ? t('Ya te aviso') : t('Ya no te avisaremos.'),
    texto: dentro && antes?.opens_at ? `${abrenTexto(antes.opens_at)}. ${t('Te avisamos una vez, cuando abran.')}` : '',
    volver, volverTxt: t('Volver a la publicación'),
    lista: '/cuenta', listaTxt: t('Tu cuenta'),
    deshacer: `avisame/${id}${dentro ? '?quitar=1' : ''}`,
  });
};

/** ¿Tiene la base «Una plaza menos»? (A36). Se pregunta una vez con un código
 * vacío, que no toca nada (`not_found`); sin la función, no sale el botón. */
let quitarPlazaP = null;
function puedeQuitarPlaza() {
  quitarPlazaP ??= llamar('drop_redemption_seat', { p_code: '' })
    .then(() => true, (e) => !/Could not find the function|PGRST202/i.test(`${e.clave || ''} ${e.message || ''}`));
  return quitarPlazaP;
}

/** Apuntarse a la lista de espera diciendo cuántos son (A37: solo se avisa
 * cuando caben todos). Con una base sin `join_waitlist`, como antes. */
async function apuntaEspera(id, grupo) {
  try {
    return await llamar('join_waitlist', { p_offer: id, p_party: grupo });
  } catch (e) {
    if (!/Could not find the function|PGRST202/i.test(`${e.clave || ''} ${e.message || ''}`)) throw e;
    return llamar('toggle_waitlist', { p_offer: id });
  }
}

/** «¿Cuántos sois?» antes de apuntarse a la lista de espera (A37), de 1 a las
 * plazas por código. null si cancela (el enlace vuelve a la publicación). */
function cuantosSois(id, o) {
  const tope = Math.max(1, Math.min(Number(o?.max_seats) || 1, 20));
  if (tope <= 1) return Promise.resolve(1);
  return new Promise((sigue) => {
    pinta(`
      ${o ? `<p class="crumbs"><a href="${pre}/o/${esc(id)}">${esc(o.title)}</a></p>` : ''}
      <h1>${esc(t('¿Cuántos sois?'))}</h1>
      <p class="muted">${esc(t('Te avisamos solo cuando haya sitio para todos.'))}</p>
      <form class="formu" id="f-cuantos" novalidate>
        <fieldset class="plazas"><legend>${esc(t('¿Cuántos sois?'))}</legend>
        ${Array.from({ length: tope }, (_, i) => i + 1).map((n) => `<label class="check"><input type="radio" name="grupo" value="${n}"${n === 1 ? ' checked' : ''}>
          <span>${n === 1 ? esc(t('Solo yo')) : `${n} ${esc(t('personas'))}`}</span></label>`).join('')}
        </fieldset>
        <p class="acciones">
          <button class="pill accent" id="g-cuantos">${esc(t('Apuntarme a la lista de espera'))}</button>
          <a class="pill" href="${pre}/o/${esc(id)}">${esc(t('Cancelar'))}</a>
        </p>
      </form>`);
    $('#f-cuantos').addEventListener('submit', (ev) => {
      ev.preventDefault();
      // Una vez: lo de después (apuntarse) va con su propio botón ocupado.
      $('#g-cuantos').disabled = true;
      sigue(Math.max(1, Number(new FormData(ev.currentTarget).get('grupo')) || 1));
    });
  });
}

// ── Lista de espera de algo agotado ───────────────────────────────────────
RUTAS.espera = async ([id], params, crudo) => {
  if (!exigeSesion(`espera/${id}`)) return;
  const quitar = params?.get('quitar') === '1';
  if (!(await confirmaEnlace(crudo, {
    titulo: t(quitar ? '¿Salir de la lista de espera?' : '¿Apuntarte a la lista de espera?'), que: await queOferta(id),
    boton: t(quitar ? 'Salir' : 'Apuntarme'), volver: `${pre}/o/${encodeURIComponent(id)}`, siempre: quitar,
  }))) return;
  // La ficha pública va en caché y no sabe quién mira: a quien ya tiene
  // plaza (su código vivo) le ofrece la lista de espera de algo agotado. No
  // hace cola: va a su entrada, como «Mi entrada» en la app.
  if (!quitar) {
    const mios = await llamar('my_redemptions', {}).catch(() => []);
    if ((mios || []).some((r) => r.offer_id === id && r.status === 'pending'
        && new Date(r.expires_at).getTime() > Date.now())) {
      marcaIntencion(`codigo/${encodeURIComponent(id)}`);
      irA(`codigo/${encodeURIComponent(id)}`, { reemplaza: true });
      return;
    }
  }
  // Dónde estás de verdad: con dos avisos gastados ya no se vuelve a entrar;
  // si ya te avisamos, hasta cuándo tienes.
  const antes = await llamar('my_waitlist_status', { p_offer: id }).catch(() => null);
  if (!quitar && antes?.state === 'exhausted') {
    hecho({
      titulo: t('Ya no estás en la lista de espera'),
      texto: t('Te avisamos dos veces y no llegaste a coger plaza, así que ya no estás en la lista de espera.'),
      volver: `${pre}/o/${encodeURIComponent(id)}`, volverTxt: t('Volver a la publicación'),
      lista: '/cuenta', listaTxt: t('Tu cuenta'),
    });
    return;
  }
  // Al apuntarse, con `app_config.contact_details`: el teléfono por si hay
  // cambios (como la app). Cancelar vuelve a la publicación sin apuntarse.
  let contacto = null;
  let grupo = 1;
  if (!quitar && !['waiting', 'notified'].includes(antes?.state)) {
    const fila = await llamar('offer_detail', { p_id: id, p_rp: null }).catch(() => null);
    const o = Array.isArray(fila) ? fila[0] : fila;
    // «¿Cuántos sois?» (A37): un grupo de 4 no recibe el aviso de 1 plaza.
    grupo = await cuantosSois(id, o);
    const me = await miContacto();
    if (me.enabled) {
      ({ r: contacto } = await pantallaContacto({
        titulo: t('Por si hay algún cambio'), perfil: me.phone, kind: 'waitlist', negocio: o?.business_name || '',
        boton: t('Apuntarme a la lista de espera'), volver: `${pre}/o/${encodeURIComponent(id)}`,
        crumbs: o ? `<p class="crumbs"><a href="${pre}/o/${esc(id)}">${esc(o.title)}</a></p>` : '',
      }));
    }
  }
  const { puesto: dentro, yaEstaba } = await ponOQuita('offer_waitlist', 'offer_id', id, quitar,
    () => (quitar ? llamar('toggle_waitlist', { p_offer: id }) : apuntaEspera(id, grupo)));
  if (dentro && !yaEstaba) await aplicaContacto('waitlist', id, contacto);
  const hora = antes?.notified_until
    ? new Date(antes.notified_until).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' }) : '';
  const estado = !dentro ? ''
    : antes?.state === 'notified' && hora
      ? (antes.notices >= 2
        ? (EN ? `Last notice: a place is free and we’re holding it for you until ${hora}.` : `Último aviso: hay una plaza libre y te la guardamos hasta las ${hora}.`)
        : (EN ? `We’ve told you a place is free and we’re holding it for you until ${hora}. If you don’t take it, you go back on the list.`
          : `Te hemos avisado de una plaza libre y te la guardamos hasta las ${hora}. Si no la coges, vuelves a la lista.`))
      : antes?.state === 'waiting' && antes.notices > 0
        ? t('Sigues en la lista de espera. Ya te avisamos una vez; te queda un aviso más.')
        : t('Te avisamos si se libera una plaza');
  hecho({
    titulo: dentro ? t('Estás en la lista de espera') : t('Ya no estás en la lista de espera'),
    texto: estado,
    volver: `${pre}/o/${encodeURIComponent(id)}`, volverTxt: t('Volver a la publicación'),
    lista: '/cuenta', listaTxt: t('Tu cuenta'),
    deshacer: `espera/${id}${dentro ? '?quitar=1' : ''}`,
  });
};

// ── El recibo de un canje ─────────────────────────────────────────────────
RUTAS.recibo = async ([id]) => {
  if (!exigeSesion(`recibo/${id}`)) return;
  // Por partes hasta dar con él: uno de hace más de 50 canjes (cargado con
  // «Ver más» en «Tus códigos») también se encuentra. Con tope de vueltas.
  let r = null;
  for (let desde = 0, vueltas = 0; !r && vueltas < 40; vueltas++) {
    const parte = (await llamar('my_redemptions', { p_limit: 50, p_offset: desde })) || [];
    r = parte.find((x) => x.id === id) || null;
    if (!parte.length) break;
    desde += parte.length;
  }
  if (!r) { pinta(pantallaVacia({ icono: 'description', titulo: t('Ese recibo no está.'), h: 'h1', botones: `<a class="pill accent" href="/cuenta/codigos">${esc(t('Tus códigos'))}</a>` })); return; }
  const tz = (await zonasDe([r]))(r);
  const lugar = [r.business_address, r.business_city].filter(Boolean).join(' · ');
  const benef = beneficio(r.discount, r.price_cents, r.currency);
  pinta(`
    <p class="crumbs"><a href="/cuenta/codigos">${esc(t('Tus códigos'))}</a></p>
    <h1>${esc(t('Recibo'))}</h1>
    <div class="recibo">
      <h2>${esc(nombreNegocio(r))}</h2>
      ${lugar ? `<p class="muted">${esc(lugar)}</p>` : ''}
      <dl>
        <dt>${esc(t('Qué'))}</dt><dd>${esc(r.offer_title)}</dd>
        ${benef ? `<dt>${esc(t('Beneficio'))}</dt><dd>${esc(benef)}</dd>` : ''}
        ${(r.seats || 1) > 1 ? `<dt>${esc(t('Plazas'))}</dt><dd>${r.seats}</dd>` : ''}
        <dt>${esc(t('Cuándo'))}</dt><dd>${esc(fecha(r.validated_at, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }, tz))}</dd>
        <dt>${esc(t('Código'))}</dt><dd><code>${esc(codigoLegible(r.code))}</code></dd>
      </dl>
      <p class="muted">${esc(t('Esto no es una factura: el cobro lo hace el negocio. Es el resguardo de que usaste este código.'))}</p>
    </div>
    <p><button class="pill" id="imprimir">${esc(t('Imprimir o guardar en PDF'))}</button></p>`);
  $('#imprimir').onclick = () => window.print();
};

// ── Tarjetas de sellos ────────────────────────────────────────────────────
/** Qué da sello en una tarjeta, con las mismas palabras que la app y las de
 * quien lo lee (A-150, C66: antes «Cuentan todas las publicaciones», que es
 * como lo dice el negocio); y, si también sella por visita con el QR del
 * local, dicho. */
function queSella(c) {
  const base = queSellaBase(c);
  return c.by_visit ? `${base} · ${t('También por visita con el QR del local')}` : base;
}
function queSellaBase(c) {
  if (c.applies_to === 'flash_offer') return t('Solo con las ofertas');
  if (c.applies_to === 'future_event') return t('Solo con los eventos');
  if (c.applies_to === 'categories' || c.applies_to === 'offers') {
    const nombres = c.applies_to === 'categories'
      ? (c.category_names || []).map((n) => n[LANG] || n[I18N.pub] || n.es || '').filter(Boolean)
      : (c.offer_titles || []);
    if (!nombres.length) return t(c.applies_to === 'categories' ? 'Solo con algunas categorías' : 'Solo con algunas ofertas y eventos');
    const resto = nombres.length - 3;
    const lista = nombres.slice(0, 3).join(', ') + (resto > 0 ? (EN ? ` and ${resto} more` : ` y ${resto} más`) : '');
    return EN ? `Only with: ${lista}` : `Solo con: ${lista}`;
  }
  return t('Un sello con cada código que canjees aquí');
}

/** Las direcciones de antes (`/cuenta/sellos`, `?premio=` incluido): a
 * «Tarjetas y bonos», sin dejar la vieja en «atrás». */
RUTAS.sellos = async (_partes, params = new URLSearchParams()) => {
  irA(`tarjetas${params.get('premio') ? `?premio=${encodeURIComponent(params.get('premio'))}` : ''}`, { reemplaza: true });
};

/** Una tarjeta de sellos (en «Tarjetas y bonos»). */
function selloHtml(c) {
  const count = c.stamps; const goal = c.goal; const cardGoal = c.card_goal;
  return `
      <div class="sello">
        <p class="sello-negocio"><a href="${pre}/b/${esc(c.business_id)}">${esc(c.business_name)}</a></p>
        <h3>${esc(c.name || t('Tarjeta de sellos'))}</h3>
        <p class="muted sello-filtro">${esc(queSella(c))}</p>
        <div class="huecos" role="img" aria-label="${esc(EN ? `${count} of ${goal} stamps` : `${count} de ${goal} sellos`)}">${Array.from({ length: c.goal }, (_, i) => `<span class="${i < c.stamps ? 'lleno' : ''}"></span>`).join('')}</div>
        <p>${esc(t('Premio'))}: <b>${esc(c.reward)}</b></p>
        <p class="muted">${c.pending_code || c.stamps >= c.goal ? esc(t('¡Te toca premio!')) : esc(c.goal - c.stamps === 1 ? t('Te falta 1 sello') : (EN ? `${c.goal - c.stamps} stamps to go` : `Te faltan ${c.goal - c.stamps} sellos`))}</p>
        ${c.card_goal != null && c.card_goal > c.goal ? `<p class="muted">${esc(EN
          ? `Your goal is ${goal}: the card now asks for ${cardGoal}, but yours stays as it was until you get the reward.`
          : `Tu meta es ${goal}: la tarjeta ha subido a ${cardGoal}, pero a ti te vale la de antes hasta conseguir el premio.`)}</p>` : ''}
        ${c.retire_at ? `<p class="muted sello-retira">${esc(t('El negocio retira esta tarjeta: ya no da sellos. Pide y usa tu premio antes del {date}.')
    .replace('{date}', new Date(c.retire_at).toLocaleDateString(LOC, { day: 'numeric', month: 'long' })))}</p>`
    : !c.is_active ? `<p class="muted">${esc(t('En pausa: ahora mismo no se dan sellos nuevos. Los tuyos siguen aquí.'))}</p>` : ''}
        ${c.pending_code || c.stamps >= c.goal ? `<button class="pill accent" data-premio="${esc(c.id)}" data-reward="${esc(c.reward)}" data-negocio="${esc(c.business_name)}" data-biz="${esc(c.business_id)}">${esc(c.pending_code ? t('Ver el código') : t('Pedir el premio'))}</button>` : ''}
      </div>`;
}

// ── Tarjetas y bonos ──────────────────────────────────────────────────────
// Las tarjetas de sellos y los bonos juntos (Iván, 30-11; como la app): arriba
// «Tu QR de cliente» (con él se compran y se usan los bonos); luego las
// tarjetas y luego los bonos, los que están en uso arriba y los gastados o
// caducados plegados abajo, con «Quitar» y «Quitar todos». `?premio=<tarjeta>`
// (desde «Tus códigos») abre directamente el QR de su premio.
RUTAS.tarjetas = async (_partes, params = new URLSearchParams()) => {
  if (!exigeSesion('tarjetas')) return;
  const premio = params.get('premio') || '';
  const [lista, misBonos, quitar, puntosCaja] = await Promise.all([
    llamar('my_stamp_cards', {}),
    bonosMios(),
    quitarEnBase(),
    // Tus puntos, junto a los sellos (antes en «Tus códigos»; A-153, C49;
    // como la app). Apagados (assets/cuenta/puntos.js), ''.
    typeof puntosCodigosHtml === 'function' ? puntosCodigosHtml() : '',
  ]);
  await zonasDe(lista); // la hora del canje, en la del negocio
  const bonos = misBonos.bonos;
  const enUso = bonos.filter((b) => b.state === 'active');
  const hechos = bonos.filter((b) => b.state !== 'active');
  const camara = Boolean(navigator.mediaDevices?.getUserMedia);
  const filaHecho = (b) => quitable(bonoFila(b), b.id, quitar);
  // C62 (R1): arriba, qué QR toca (como la app, cardsPassesGuide).
  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
    <h1>${esc(t('Tarjetas y bonos'))}</h1>
    <p class="muted">${esc(t('Para un bono, enseña tu QR de cliente. Para un sello, escanea el QR del local (al canjear, se suma solo).'))}</p>
    <div class="lista">
      ${fila({ href: '/cuenta/qr-cliente', icono: 'qr_code_2', titulo: t('Tu QR de cliente'), detalle: t('Para comprar o usar bonos en el local'), id: 'fila-qr-cliente' })}
    </div>

    <section class="apartado" id="ap-sellos" aria-labelledby="ap-sellos-t">
      <h2 class="seccion-t" id="ap-sellos-t">${esc(t('Tarjetas de sellos'))}</h2>
      ${(lista || []).length ? lista.map(selloHtml).join('') : `
        <p class="muted apartado-vacio">${esc(t('Funcionan como las de cartón: cada canje en un sitio con tarjeta suma un sello y, al completarla, tienes tu premio. Se abren solas con el primero, o escaneando el QR del local.'))}</p>
        ${camara ? `<p class="acciones"><a class="pill" href="/cuenta/escanear">${ic('qr_code_scanner')} ${esc(t('Escanear un QR'))}</a></p>` : ''}`}
    </section>
    ${puntosCaja ? `<section class="apartado" id="ap-puntos">${puntosCaja}</section>` : ''}

    <section class="apartado" id="ap-bonos" aria-labelledby="ap-bonos-t">
      <h2 class="seccion-t" id="ap-bonos-t">${esc(t('Bonos'))}</h2>
      ${enUso.length ? `<div class="olist" id="bonosEnUso">${enUso.map(bonoFila).join('')}</div>` : ''}
      ${hechos.length ? `<details class="plegado-bonos" id="bonosHechos">
        <summary><span class="plegado-t">${esc(t('Gastados y caducados'))}</span><span class="plegado-n" id="bonosHechos-n">${hechos.length}${misBonos.mas ? '+' : ''}</span>${ic('chevron_right')}</summary>
        ${quitar ? `<p class="plegado-acc"><button type="button" class="pill ghost" data-quitar-todos="passes">${esc(t('Quitar todos'))}</button></p>` : ''}
        <div class="olist" id="codigosBonos">${hechos.map(filaHecho).join('')}</div>
        ${misBonos.mas ? `<p class="ver-mas"><button type="button" class="pill" data-ver-mas="bonos">${esc(t('Ver más'))}</button></p>` : ''}
      </details>` : ''}
      ${bonos.length ? '' : `<p class="muted apartado-vacio">${esc(t('Aún no tienes bonos. Se compran en el local enseñando tu QR de cliente.'))}</p>`}
    </section>`);

  if (quitar) conectaQuitar($('#codigosBonos'), 'passes');
  // Los gastados o caducados siguientes, al final de los plegados.
  const masBonos = $('[data-ver-mas="bonos"]');
  if (masBonos) {
    masBonos.onclick = async () => {
      masBonos.disabled = true;
      try {
        const parte = await bonosMas(bonos[bonos.length - 1]);
        bonos.push(...parte);
        const caja = $('#codigosBonos');
        const antes = caja.children.length;
        caja.insertAdjacentHTML('beforeend', parte.map(filaHecho).join(''));
        if (quitar) conectaQuitar(caja, 'passes');
        const nuevo = caja.children[antes];
        (nuevo?.matches?.('a') ? nuevo : nuevo?.querySelector?.('a'))?.focus?.();
        if (parte.length < BONOS_POR_PARTE) {
          masBonos.closest('.ver-mas').remove();
          $('#bonosHechos-n').textContent = String(caja.children.length);
        } else masBonos.disabled = false;
      } catch (e) { masBonos.disabled = false; toast(e.message || String(e), true); }
    };
  }

  $$('[data-premio]').forEach((b) => { b.onclick = () => ocupado(b, async () => {
    const r = await llamar('claim_stamp_reward', { p_card: b.dataset.premio });
    const qr = window.qrcode(0, 'M');
    qr.addData(`https://klendar.app/r/${r.code}`);
    qr.make();
    pinta(`
      <p class="crumbs"><a href="/cuenta/tarjetas">${esc(t('Tarjetas y bonos'))}</a></p>
      <div class="ticket">
        <p class="muted">${esc(t('Tu premio'))}</p>
        <h1>${esc(r.reward || b.dataset.reward)}</h1>
        <div class="qr">${qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true })}</div>
        <p class="codigo">${esc(codigoLegible(r.code))}</p>
        <p class="muted">${esc(t('Enséñalo en el sitio. Vale una vez.'))}</p>
      </div>`);
    I18N.translate(view);
    // Igual que un código de oferta: al validarlo en el local, se ve aquí.
    alSalir(vigilaCanje(r.code, (at) => pintaCanjeado({
      titulo: r.reward || b.dataset.reward, negocio: b.dataset.negocio, at, volver: '/cuenta/tarjetas', tz: ZONAS.get(b.dataset.biz),
    }), 'stamp_rewards'));
  }); });
  if (premio) $$('[data-premio]').find((b) => b.dataset.premio === premio)?.click();
};

// ── «Escanear un QR» (desde «Tus códigos») ───────────────────────────────
/** Lo que enseña un local, con la cámara del navegador (como la app,
 * `qr_scan_screen.dart`): el QR de «Dar en el momento» (`/m/`), el cartel del
 * local (`/v/`), «Te aviso cuando esté listo» (`/listo/`) y la cola virtual
 * (`/cola/`) abren lo mismo que con la cámara del móvil. Lo demás: «Este QR
 * no es de un local de Klendar». Chrome y Android traen `BarcodeDetector`;
 * Safari y Firefox no, y para ellos se carga jsQR (solo entonces). */
const RUTA_QR = /^(?:\/(?:en|ca|gl|eu|fr|de|it))?\/(m|v|listo|ready|cola|queue)\/([A-Za-z0-9_.-]{6,80})\/?$/;
function destinoQr(texto) {
  let u;
  try { u = new URL(String(texto || '').trim()); } catch { return null; }
  if (!/^(www\.)?klendar\.app$/.test(u.hostname) && u.host !== location.host) return null;
  return RUTA_QR.test(u.pathname) ? `${u.pathname}${u.search}` : null;
}
/** La web de fuera a la que lleva un QR («otra-web.com»), o null si no es
 * una dirección o es de Klendar: un QR pegado encima del de verdad (como la
 * app y el panel, «Este QR lleva a …»). */
function webAjenaQr(texto) {
  let u;
  try { u = new URL(String(texto || '').trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  return /^(www\.)?klendar\.app$/.test(u.hostname) || u.host === location.host ? null : u.hostname;
}
let JSQR = null;
function cargaJsQR() {
  if (!JSQR) {
    JSQR = new Promise((ok, ko) => {
      const js = document.createElement('script');
      // jsQR 1.4.0, servido desde klendar.app (el mismo que usa el panel).
      js.src = '/assets/vendor/jsqr-1.4.0.js';
      js.integrity = 'sha384-b5Ya4Bq3qCyz39m2ISh+4DxjAIljdeFwK/BsXLuj9gugaNwAcj/ia15fxNZL9Nlx';
      js.onload = () => ok(window.jsQR);
      js.onerror = () => { JSQR = null; ko(new Error('jsqr')); };
      document.head.append(js);
    });
  }
  return JSQR;
}
RUTAS.escanear = async () => {
  if (!exigeSesion('escanear')) return;
  pinta(`
    <p class="crumbs"><a href="/cuenta/codigos">${esc(t('Tus códigos'))}</a></p>
    <h1>${esc(t('Escanear un QR'))}</h1>
    <p class="muted">${esc(t('Apunta al QR que te enseña el local'))}</p>
    <div class="escaner"><video id="escanerVideo" muted playsinline></video><span class="escaner-marco" aria-hidden="true"></span></div>
    <p class="muted" id="escanerError" role="alert" hidden></p>`);
  const video = $('#escanerVideo');
  const error = (txt) => { const el = $('#escanerError'); if (el) { el.textContent = txt; el.hidden = false; } };
  let flujo = null;
  let vivo = true;
  alSalir(() => { vivo = false; flujo?.getTracks().forEach((x) => x.stop()); });
  try {
    flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  } catch (e) {
    error(e && e.name === 'NotAllowedError'
      ? t('Sin permiso para la cámara. Actívalo en el candado de la barra de direcciones.')
      : t('No se ha podido abrir la cámara. También puedes usar la cámara del móvil.'));
    return;
  }
  if (!vivo) { flujo.getTracks().forEach((x) => x.stop()); return; }
  video.srcObject = flujo;
  await video.play().catch(() => {});
  let detector = null;
  if ('BarcodeDetector' in window) {
    try {
      const formatos = await window.BarcodeDetector.getSupportedFormats();
      if (formatos.includes('qr_code')) detector = new window.BarcodeDetector({ formats: ['qr_code'] });
    } catch { detector = null; }
  }
  const jsqr = detector ? null : await cargaJsQR().catch(() => null);
  if (!detector && !jsqr) { error(t('No se ha podido abrir la cámara. También puedes usar la cámara del móvil.')); return; }
  const lienzo = document.createElement('canvas');
  const ctx = lienzo.getContext('2d', { willReadFrequently: true });
  let ultimo = '';
  let cuando = 0;
  const vuelta = async () => {
    if (!vivo) return;
    let texto = null;
    if (video.readyState >= 2) {
      try {
        if (detector) texto = (await detector.detect(video))[0]?.rawValue || null;
        else if (video.videoWidth && video.videoHeight) {
          lienzo.width = video.videoWidth; lienzo.height = video.videoHeight;
          ctx.drawImage(video, 0, 0, lienzo.width, lienzo.height);
          texto = jsqr(ctx.getImageData(0, 0, lienzo.width, lienzo.height).data, lienzo.width, lienzo.height)?.data || null;
        }
      } catch { texto = null; }
    }
    if (texto) {
      const destino = destinoQr(texto);
      if (destino) {
        vivo = false;
        flujo.getTracks().forEach((x) => x.stop());
        if (navigator.vibrate) navigator.vibrate(40);
        location.assign(destino);
        return;
      }
      // Otro QR: se dice una vez mientras siga delante de la cámara.
      if (texto !== ultimo || Date.now() - cuando > 6000) {
        ultimo = texto; cuando = Date.now();
        const ajena = webAjenaQr(texto);
        toast(ajena ? t(`Este QR lleva a ${ajena}: no es de Klendar`) : t('Este QR no es de un local de Klendar'), true);
      }
    }
    setTimeout(vuelta, 200);
  };
  vuelta();
};

// ── El QR del local ───────────────────────────────────────────────────────
/** Vuelta de «Entra para llevarte el sello de hoy» (la ficha abierta desde
 * el QR del local): ya con sesión, otra vez a la ficha, que da el sello
 * (ver /assets/visita.js). */
RUTAS.visita = async ([token]) => {
  if (!/^[A-Za-z0-9_-]{16}$/.test(token || '')) { vuelve(''); return; }
  if (!exigeSesion(`visita/${token}`)) return;
  location.replace(`/v/${encodeURIComponent(token)}`);
};

// ── Series («Micro abierto de los jueves») ────────────────────────────────
// Lo mismo que la app (migración 20261107100000_series): desde la ficha
// (`/o/<id>` → `/cuenta/serie/<id>`) se sigue la serie; quien la sigue recibe un
// aviso con cada fecha nueva y, si quiere, cada fecha va a sus planes.
// En «Lo que sigues» (`/cuenta/sigues?apartado=series`), con dejar de seguir.

/** «los jueves», «lunes, miércoles»…: los días de una regla (0 = domingo),
 * lunes primero, como la app. */
function diasSerie(dias) {
  const s = new Set(dias || []);
  if (s.size === 7) return EN ? 'every day' : 'todos los días';
  if (s.size === 5 && [1, 2, 3, 4, 5].every((d) => s.has(d))) return EN ? 'Monday to Friday' : 'de lunes a viernes';
  if (s.size === 2 && s.has(0) && s.has(6)) return EN ? 'weekends' : 'los fines de semana';
  // 7 de enero de 2024 fue domingo: sumando días salen todos en orden.
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => s.has(d))
    .map((d) => new Date(2024, 0, 7 + d).toLocaleDateString(LOC, { weekday: 'long' })).join(', ');
}
/** «Se repite: jueves a las 21:00» (si sale de una regla). */
const repiteSerie = (x) => (x?.weekdays?.length && x.start_time
  ? (EN ? `Repeats: ${diasSerie(x.weekdays)} at ${x.start_time}` : t(`Se repite: ${diasSerie(x.weekdays)} a las ${x.start_time}`)) : '');
const masFechas = (n) => (EN
  ? (n === 0 ? 'No more dates posted yet' : n === 1 ? '1 more date posted' : `${n} more dates posted`)
  : t(n === 0 ? 'Por ahora no hay más fechas publicadas' : n === 1 ? '1 fecha más publicada' : `${n} fechas más publicadas`));
const textoGuardadas = (n) => (EN
  ? (n === 0 ? 'Each new date will go to your plans.' : n === 1 ? "We've saved 1 date to your plans; new ones will go there too." : `We've saved ${n} dates to your plans; new ones will go there too.`)
  : (n === 0 ? 'Cada fecha nueva irá a tus planes.' : n === 1 ? 'Hemos guardado 1 fecha en tus planes; las nuevas también irán.' : `Hemos guardado ${n} fechas en tus planes; las nuevas también irán.`));
const errorSerie = (e) => (e?.clave === 'too_many'
  ? (EN ? "You're following too many series. Unfollow one to follow this one." : 'Sigues demasiadas series. Deja alguna para seguir esta.')
  : e?.message || amable(''));

/** «Seguir la serie» desde la ficha de una de sus fechas. No hace nada solo:
 * enseña la serie y el botón (con la casilla «Añadir cada fecha a mis
 * planes»), así que no hace falta la marca de los enlaces. */
RUTAS.serie = async ([id]) => {
  if (!/^[0-9a-f-]{36}$/i.test(id || '')) { vuelve(''); return; }
  if (!exigeSesion(`serie/${id}`)) return;
  const s = await llamar('offer_series_info', { p_offer: id });
  const ficha = `${pre}/o/${encodeURIComponent(id)}`;
  if (!s) {
    pinta(pantallaVacia({
      icono: 'refresh',
      titulo: EN ? 'This series is no longer available' : 'Esta serie ya no está disponible',
      texto: EN ? 'It may have ended, or this publication is no longer visible.' : 'Puede que haya terminado o que esta publicación ya no se vea.',
      h: 'h1',
      botones: `<a class="pill accent" href="/cuenta/sigues?apartado=series">${esc(t('Lo que sigues'))}</a>
        <a class="pill" href="${esc(ficha)}">${esc(EN ? 'Back to the publication' : 'Volver a la publicación')}</a>`,
    }));
    return;
  }
  const datos = [s.business_name, repiteSerie(s), masFechas(s.upcoming || 0)].filter(Boolean).join(' · ');
  const cabeza = `
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a> · <a href="/cuenta/sigues?apartado=series">${esc(t('Lo que sigues'))}</a></p>
    <div class="ticket">
      <p class="muted">${esc(EN ? 'Part of a series' : 'Forma parte de una serie')}</p>
      <h1>${esc(s.name)}</h1>
      <p class="muted">${esc(datos)}</p>`;
  const auto = (marcado) => `<form class="formu" id="f-serie" novalidate>
      <label class="check"><input type="checkbox" name="auto"${marcado ? ' checked' : ''}>
        <span><b>${esc(EN ? 'Add each date to my plans' : 'Añadir cada fecha a mis planes')}</b><br><small>${esc(EN ? "They're saved to Plans automatically, including the ones already posted." : 'Se guardan solas en Planes, también las que ya están publicadas.')}</small></span></label>
    </form>`;
  if (s.is_member) {
    pinta(`${cabeza}
      <p>${esc(EN ? "You're on this business's team: series notifications don't go to the team." : 'Eres del equipo de este negocio: los avisos de la serie no van al equipo.')}</p>
      <p class="acciones"><a class="pill accent" href="${esc(ficha)}">${esc(EN ? 'Back to the publication' : 'Volver a la publicación')}</a></p></div>`);
    return;
  }
  if (!s.following) {
    pinta(`${cabeza}
      <p>${esc(EN ? "We'll let you know when the next date is posted." : 'Te avisamos cuando se publique la siguiente fecha.')}</p>
      ${auto(false)}
      <p class="acciones">
        <button type="button" class="pill accent" id="seguir-serie">${ic('notifications')} ${esc(EN ? 'Follow the series' : 'Seguir la serie')}</button>
        <a class="pill" href="${esc(ficha)}">${esc(t('Cancelar'))}</a>
      </p></div>`);
    $('#seguir-serie').addEventListener('click', (ev) => ocupado(ev.currentTarget, async () => {
      const conPlanes = $('#f-serie').elements.auto.checked;
      try {
        const r = await llamar('follow_series', { p_offer: id, p_auto_plan: conPlanes });
        hecho({
          titulo: EN ? "You're following the series" : 'Sigues la serie',
          texto: conPlanes ? textoGuardadas(r?.saved || 0)
            : (EN ? "We'll let you know about each new date." : 'Te avisaremos de cada fecha nueva.'),
          volver: ficha, volverTxt: EN ? 'Back to the publication' : 'Volver a la publicación',
          lista: '/cuenta/sigues?apartado=series', listaTxt: t('Lo que sigues'),
        });
      } catch (e) { toast(errorSerie(e), true); }
    }));
    return;
  }
  // Ya la sigue: el interruptor y «Dejar de seguir». Con los avisos de series
  // apagados en Ajustes, se dice (como la app, `seriesNoticesOff`).
  const prefs = await llamar('my_notification_preferences', {}).catch(() => null);
  pinta(`${cabeza}
    <p><b>${ic('notifications')} ${esc(EN ? "You're following the series" : 'Sigues la serie')}</b></p>
    ${auto(s.auto_plan)}
    ${prefs?.notify_series === false ? `<p class="muted"><a href="/cuenta/ajustes/notificaciones">${esc(t('Tienes apagados los avisos de series: los enciendes en Ajustes → Notificaciones.'))}</a></p>` : ''}
    <p class="acciones">
      <a class="pill accent" href="${esc(ficha)}">${esc(EN ? 'Back to the publication' : 'Volver a la publicación')}</a>
      <button type="button" class="pill" id="dejar-serie">${esc(EN ? 'Unfollow' : 'Dejar de seguir')}</button>
    </p></div>`);
  enganchaSerie(s.series_id, s.name, $('#f-serie').elements.auto, $('#dejar-serie'), () => vuelve(`serie/${id}`));
};

/** El interruptor «Añadir cada fecha a mis planes» y «Dejar de seguir» de
 * una serie (en su página y en la lista). */
function enganchaSerie(serie, nombre, caja, boton, trasDejar) {
  caja.addEventListener('change', async () => {
    caja.disabled = true;
    try {
      const r = await llamar('set_series_auto_plan', { p_series: serie, p_on: caja.checked });
      toast(caja.checked ? textoGuardadas(r?.saved || 0)
        : (EN ? "New dates won't go to your plans automatically any more." : 'Las fechas nuevas ya no irán solas a tus planes.'));
    } catch (e) { caja.checked = !caja.checked; toast(errorSerie(e), true); }
    caja.disabled = false;
  });
  boton.addEventListener('click', async () => {
    const ok = await confirma({
      titulo: EN ? `Unfollow “${nombre}”?` : `¿Dejar de seguir «${nombre}»?`,
      texto: EN ? "We won't tell you about new dates. Anything already in your plans stays there."
        : 'No te avisaremos de las fechas nuevas. Lo que ya está en tus planes se queda.',
      aceptar: EN ? 'Unfollow' : 'Dejar de seguir', peligro: true,
    });
    if (!ok) return;
    try {
      await llamar('unfollow_series', { p_series: serie });
      toast(EN ? "You're no longer following the series." : 'Ya no sigues la serie.');
      trasDejar();
    } catch (e) { toast(errorSerie(e), true); }
  });
}

/** `/cuenta/series` (enlaces de antes): a «Lo que sigues», en su apartado. */
RUTAS.series = async () => { irA('sigues?apartado=series', { reemplaza: true }); };

/** «Series» en «Lo que sigues»: las series que sigues, cada una con su
 * próxima fecha, «Añadir cada fecha a mis planes» y «Dejar de seguir». Sin
 * ninguna, cómo se sigue una. `alCambiar`: repinta la pantalla. */
async function apartadoSeries(lista, alCambiar) {
  if (!lista.length) {
    return {
      html: `<p class="muted apartado-vacio">${esc(EN ? "On the page of something that repeats (“Thursday open mic”), tap “Follow the series” and we'll let you know about each new date."
        : 'En la ficha de algo que se repite («Micro abierto de los jueves»), toca «Seguir la serie» y te avisamos de cada fecha nueva.')}</p>`,
      engancha: () => {},
    };
  }
  const zona = await zonasDe(lista.map((x) => ({ business_id: x.business_id })));
  return {
    html: `<div class="equipos-lista series-lista">${lista.map((x, i) => {
      const n = x.next;
      const cuando = n?.starts_at ? fecha(n.starts_at, undefined, zona({ business_id: x.business_id })) : '';
      const proxima = n
        ? `<div class="lista">${fila({ href: `${pre}/o/${n.offer_id}`, icono: 'explore', titulo: EN ? `Next: ${cuando || n.title}` : `Próxima: ${cuando || n.title}`, detalle: cuando ? n.title : '' })}</div>`
        : `<p class="muted">${esc(EN ? 'No dates posted yet' : 'Por ahora no hay fechas publicadas')}</p>`;
      return `<section class="bloque serie" data-i="${i}">
        <h3>${esc(x.name)}</h3>
        <p class="muted">${esc([x.business_name, repiteSerie(x)].filter(Boolean).join(' · '))}</p>
        ${proxima}
        <form class="formu" novalidate><label class="check"><input type="checkbox" name="auto"${x.auto_plan ? ' checked' : ''}>
          <span><b>${esc(EN ? 'Add each date to my plans' : 'Añadir cada fecha a mis planes')}</b></span></label></form>
        <p><button type="button" class="pill" data-dejar-serie>${esc(EN ? 'Unfollow' : 'Dejar de seguir')}</button></p>
      </section>`;
    }).join('')}</div>`,
    engancha: () => {
      $$('.serie').forEach((sec) => {
        const x = lista[Number(sec.dataset.i)];
        enganchaSerie(x.series_id, x.name, $('input[name=auto]', sec), $('[data-dejar-serie]', sec), alCambiar);
      });
    },
  };
}

// ── Lo que sigues ─────────────────────────────────────────────────────────
// Series, equipos y deportistas, y artistas, en una pantalla (Iván, 30-11;
// como la app): tres apartados, cada uno con su número junto al título y su
// lista de siempre. `?apartado=series|equipos|artistas` lo pone a la vista
// (adonde llevan las direcciones de antes: `/cuenta/series`, `/cuenta/equipos`
// y `/cuenta/artistas`). Con `?seguir=<id>` (equipos o artistas: «Seguir»
// desde la web pública sin sesión), primero se sigue, como antes.
const APARTADOS_SIGUES = ['series', 'equipos', 'artistas'];
/** Cuántas cosas sigues en total (series, equipos y artistas), o null si no se sabe. */
async function cuantoSigues() {
  try {
    const [a, b, c] = await Promise.all([
      llamar('my_followed_series', {}),
      llamar('my_followed_teams', { p_lang: LANG }),
      llamar('my_followed_artists', {}),
    ]);
    return (a || []).length + (b || []).length + (c || []).length;
  } catch { return null; }
}
RUTAS.sigues = async (_partes, params = new URLSearchParams()) => {
  const apartado = APARTADOS_SIGUES.includes(params.get('apartado')) ? params.get('apartado') : '';
  // Para volver aquí tras entrar, con lo que traiga (`seguir`, `nombre`…).
  const q = new URLSearchParams([...params].filter(([k]) => !FIJOS.includes(k)));
  if (!exigeSesion(`sigues${q.toString() ? `?${q}` : ''}`)) return;
  if (params.get('seguir')) {
    const hecho = apartado === 'equipos' ? await seguirEquipoDeEnlace(params)
      : apartado === 'artistas' ? await seguirArtistaDeEnlace(params) : true;
    if (!hecho) return;
  }
  const [series, equipos, artistas] = await Promise.all([
    llamar('my_followed_series', {}).then((x) => x || []),
    llamar('my_followed_teams', { p_lang: LANG }).then((x) => x || []),
    llamar('my_followed_artists', {}).then((x) => x || []),
  ]);
  // Tras seguir o dejar de seguir algo, se repinta con ese apartado a la vista.
  const repinta = (ap) => () => RUTAS.sigues([], new URLSearchParams({ apartado: ap }));
  const [aSeries, aEquipos, aArtistas] = await Promise.all([
    apartadoSeries(series, repinta('series')),
    apartadoEquipos(equipos, repinta('equipos')),
    apartadoArtistas(artistas, repinta('artistas')),
  ]);
  const seccion = (id, titulo, n, html) => `
    <section class="apartado" id="ap-${id}" aria-labelledby="ap-${id}-t">
      <h2 class="seccion-t" id="ap-${id}-t"><span>${esc(titulo)}</span><span class="apartado-n"> · ${n}</span></h2>
      ${html}
    </section>`;
  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
    <h1>${esc(t('Lo que sigues'))}</h1>
    ${seccion('series', t('Series'), series.length, aSeries.html)}
    ${seccion('equipos', t('Equipos y deportistas'), equipos.length, aEquipos.html)}
    ${seccion('artistas', t('Artistas'), artistas.length, aArtistas.html)}`);
  aSeries.engancha();
  aEquipos.engancha();
  aArtistas.engancha();
  if (apartado) $(`#ap-${apartado}`)?.scrollIntoView({ block: 'start' });
};

// ── Arranque ──────────────────────────────────────────────────────────────
// Espera a que carguen también las rutas de cuenta.js.
addEventListener('DOMContentLoaded', navegar);
// Para el vigía del arranque (assets/cuenta/arranque.js): app.js ha cargado
// entero y la primera pantalla está enganchada.
window.KL_ARRANQUE?.listo();
// Se ha entrado o confirmado la cuenta con el enlace del correo.
ENLACE.then((r) => {
  if (r.tipo === 'signup') toast(t('Cuenta confirmada'));
  else if (r.tipo === 'magiclink' || r.tipo === 'email') toast(t('Dentro'));
  // Cambio de correo: el primer enlace confirma uno de los dos correos; el
  // segundo lo termina (y abre la sesión con el correo nuevo).
  else if (r.tipo === 'email_change') {
    toast(r.sesion ? t('Listo: tu correo ya está cambiado') : t('Confirmado desde este correo. Falta confirmarlo también desde el otro.'));
  }
});

// ── La foto de una persona, en grande ─────────────────────────────────────
// Como la app (`PersonPhotoButton`, Iván 30-11): tocar la foto de un amigo o
// la tuya la abre a pantalla completa en el visor de las fichas (el `.visor`
// de /assets/tarjeta.css: negro, la foto entera, «Cerrar» arriba a la
// izquierda; Escape, tocar fuera de la foto o arrastrarla hacia abajo cierran
// y el foco vuelve a la foto). Sin foto (la inicial) no es un botón.
/** `html` (el avatar tal cual se ve) dentro de un botón que abre `url`. */
const fotoTocable = (url, nombre, html) => (/^https:\/\//.test(url || '')
  ? `<button type="button" class="foto-persona" data-foto-grande="${esc(url)}" aria-label="${esc(EN ? `View ${nombre}'s photo` : `Ver la foto de ${nombre}`)}">${html}</button>`
  : html);
function abreFotoGrande(url, desde) {
  if (document.querySelector('dialog.visor[open]')) return;
  const d = document.createElement('dialog');
  d.className = 'visor visor-persona';
  d.setAttribute('aria-label', EN ? 'Photo' : 'Foto');
  d.innerHTML = `<div class="visor-barra"><button type="button" class="visor-cerrar" data-visor-cierra aria-label="${esc(EN ? 'Close' : 'Cerrar')}" title="${esc(EN ? 'Close' : 'Cerrar')}" autofocus><span class="ms" aria-hidden="true">close</span></button></div>
    <img class="visor-foto" src="${esc(url)}" alt="" referrerpolicy="no-referrer">`;
  const cierra = () => {
    if (!d.isConnected) return;
    d.close();
    d.remove();
    document.documentElement.classList.remove('con-visor');
    if (desde && desde.isConnected) desde.focus({ preventScroll: true });
  };
  d.addEventListener('cancel', (e) => { e.preventDefault(); cierra(); });
  d.addEventListener('click', (e) => { if (e.target.closest('[data-visor-cierra]') || e.target === d) cierra(); });
  // Arrastrar hacia abajo cierra (con el dedo), como en las fichas y la app.
  const foto = d.querySelector('.visor-foto');
  let y0 = 0; let dy = 0; let uno = false;
  d.addEventListener('touchstart', (e) => { uno = e.touches.length === 1; y0 = uno ? e.touches[0].clientY : 0; dy = 0; }, { passive: true });
  d.addEventListener('touchmove', (e) => {
    if (!uno || e.touches.length !== 1) { uno = false; return; }
    dy = Math.max(0, e.touches[0].clientY - y0);
    foto.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  d.addEventListener('touchend', () => { if (uno && dy > 120) { cierra(); return; } foto.style.transform = ''; }, { passive: true });
  document.body.appendChild(d);
  document.documentElement.classList.add('con-visor');
  d.showModal();
}
document.addEventListener('click', (e) => {
  const b = e.target instanceof Element ? e.target.closest('[data-foto-grande]') : null;
  if (!b) return;
  e.preventDefault();
  abreFotoGrande(b.dataset.fotoGrande, b);
});
