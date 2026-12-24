// La página del enlace de un RRPP (klendar.app/rp/<código>): «Lista de Marta»,
// el negocio, el aviso «Te apuntas a la lista de…», «Ofertas de su lista» y
// «Más de <negocio>». Cada publicación lleva a su ficha con `?rp=<código>`,
// que pasa el código a «Tu cuenta» al conseguirlo (`start_redemption`).
//
// Sirve igual para las Pages Functions (`functions/_lib/rrpp.js` la importa
// y pinta la página en el servidor, con `promoter_link_open` sin sesión) y
// para el navegador (script clásico, `KlendarRrpp` en `window`):
//
// - Con una sesión de «Tu cuenta» guardada, vuelve a abrir el enlace con
//   ella: así la persona queda apuntada con ese RRPP en esta sesión del
//   local (fuera del horario de la lista no apunta y la página dice cuándo
//   abre; como en la
//   app) y, si es el propio RRPP o alguien del equipo, se le dice.
// - Si el servidor no ha podido abrirlo (`rate_limited`: el tope por
//   conexión, y desde el servidor todas las visitas salen por la misma), lo
//   abre el navegador con su propia conexión y pinta la página aquí.
//
// Necesita `assets/zona.js` y `assets/tarjeta.js` cargados antes para pintar
// (en el servidor los importa `functions/_lib/rrpp.js`).
// En un idioma nuevo de la web pública (§4zzz-web8), con su diccionario: `KL_OBJ`
// (functions/_lib/traduce.js en el servidor, assets/web-idioma.js en el navegador).
(function () {
  'use strict';

  const KT = () => globalThis.KlendarTarjeta;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
  /** El código de un enlace: 8–16 letras y números, en minúsculas. */
  const codigoValido = (c) => {
    const x = String(c || '').trim().toLowerCase();
    return /^[a-z0-9]{8,16}$/.test(x) ? x : '';
  };

  const T = {
    es: {
      user: 'Usuario de Klendar',
      list: (n) => `Lista de ${n}`,
      notice: (n, b) => `Te apuntas a la lista de ${n} (${b}). ${n} verá tu nombre y si has entrado.`,
      theirs: 'Ofertas de su lista',
      theirsNone: 'Ahora mismo no hay ofertas en su lista. Lo que consigas de este local esta noche cuenta igual para su lista.',
      loginHint: 'Para conseguir el código hace falta entrar en tu cuenta (o crearla).',
      more: (b) => `Más de ${b}`,
      none: 'Ahora mismo no hay nada publicado. Suele cambiar: échale un ojo en la app.',
      promoterOffer: 'Oferta de RRPP',
      left: (n, nombre) => (n === 1 ? `Queda 1 plaza en la lista de ${nombre}` : `Quedan ${n} plazas en la lista de ${nombre}`),
      left0: (nombre) => `Ya no quedan plazas en la lista de ${nombre}`,
      // Con «1» al final, a la una («a la 1:00» y «a las 22:00»).
      until: (t) => `El código vale hasta las ${t}`,
      until1: (t) => `El código vale hasta la ${t}`,
      hours: (n) => (n === 1 ? 'El código vale 1 hora desde que lo consigues' : `El código vale ${n} horas desde que lo consigues`),
      self: 'Este es tu enlace: quien entre por él se apunta a tu lista.',
      team: (b) => `Eres del equipo de ${b}: lo que hagas con este enlace no cuenta.`,
      notFound: 'Este enlace no existe.',
      paused: 'Este enlace está en pausa.',
      expired: 'Este enlace ha caducado.',
      inactive: 'Este enlace ya no funciona.',
      closedNow: 'Esta lista está cerrada ahora.',
      opensToday: (t) => `Esta lista abre hoy a las ${t}`,
      opensToday1: (t) => `Esta lista abre hoy a la ${t}`,
      opensTomorrow: (t) => `Esta lista abre mañana a las ${t}`,
      opensTomorrow1: (t) => `Esta lista abre mañana a la ${t}`,
      opensOn: (d, t) => `Esta lista abre el ${d} a las ${t}`,
      opensOn1: (d, t) => `Esta lista abre el ${d} a la ${t}`,
      closedBody: 'Hasta entonces no se puede conseguir la oferta de la lista.',
      see: (b) => `Ver ${b}`,
      explore: 'Ir a Descubre',
      loading: 'Cargando…',
      oops: 'No hemos podido abrir el enlace. Vuelve a probar en un momento.',
      retry: 'Reintentar',
    },
    en: {
      user: 'Klendar user',
      list: (n) => `${n}'s list`,
      notice: (n, b) => `You're joining ${n}'s list (${b}). ${n} will see your name and whether you got in.`,
      theirs: 'Offers on their list',
      theirsNone: 'There are no offers on their list right now. Anything you get from this place tonight still counts for their list.',
      loginHint: "You'll need to log in (or sign up) to get the code.",
      more: (b) => `More from ${b}`,
      none: 'Nothing published right now. It changes often — take a look in the app.',
      promoterOffer: 'Promoter offer',
      left: (n, nombre) => (n === 1 ? `1 place left on ${nombre}'s list` : `${n} places left on ${nombre}'s list`),
      left0: (nombre) => `There are no places left on ${nombre}'s list`,
      until: (t) => `The code is valid until ${t}`,
      until1: (t) => `The code is valid until ${t}`,
      hours: (n) => (n === 1 ? 'The code is valid for 1 hour after you get it' : `The code is valid for ${n} hours after you get it`),
      self: 'This is your link: people who use it join your list.',
      team: (b) => `You're on the ${b} team: nothing you do through this link counts.`,
      notFound: "This link doesn't exist.",
      paused: 'This link is paused.',
      expired: 'This link has expired.',
      inactive: 'This link no longer works.',
      closedNow: 'This list is closed right now.',
      opensToday: (t) => `This list opens today at ${t}`,
      opensToday1: (t) => `This list opens today at ${t}`,
      opensTomorrow: (t) => `This list opens tomorrow at ${t}`,
      opensTomorrow1: (t) => `This list opens tomorrow at ${t}`,
      opensOn: (d, t) => `This list opens on ${d} at ${t}`,
      opensOn1: (d, t) => `This list opens on ${d} at ${t}`,
      closedBody: "Until then, the offers on this list aren't available.",
      see: (b) => `See ${b}`,
      explore: 'Go to Discover',
      loading: 'Loading…',
      oops: "We couldn't open the link. Please try again in a moment.",
      retry: 'Try again',
    },
  };
  /** El idioma de la página: en los nuevos, los scripts reciben 'en' en el
   * navegador y el suyo está en `KL_WEB`; en el servidor llega el suyo. */
  const idioma = (lang) => (globalThis.KL_WEB ? globalThis.KL_WEB.lang : lang || 'es');
  const POR_IDIOMA = new Map();
  /** Los textos en el idioma de la página. En uno nuevo, por su diccionario
   * (`KL_OBJ`: functions/_lib/traduce.js en el servidor, web-idioma.js en el
   * navegador); lo que falte, en inglés. */
  const S = (lang) => {
    const l = idioma(lang);
    if (l === 'es' || l === 'en') return T[l];
    if (!globalThis.KL_OBJ) return T.es;
    if (!POR_IDIOMA.has(l)) POR_IDIOMA.set(l, globalThis.KL_OBJ(T.es, T.en, l));
    return POR_IDIOMA.get(l);
  };
  /** Una dirección en el idioma de la página ('' y '/en' → '/eu'). */
  const ruta = (lang, es, ing) => {
    const l = idioma(lang);
    return l === 'es' ? es : l === 'en' || !globalThis.KL_RUTA ? ing : globalThis.KL_RUTA(es, ing, l);
  };

  /** «El código vale hasta las 2:30», «… hasta la 1:00» / «… until 01:00»:
   * [s], los textos; [k], cuál; [hhmm], la hora; [d], el día si lo lleva. */
  function conHora(s, k, hhmm, lang, d) {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ''));
    const h = m ? Number(m[1]) : NaN;
    const t = m ? `${idioma(lang) === 'en' ? String(h).padStart(2, '0') : h}:${m[2]}` : String(hhmm || '');
    return s[h === 1 ? `${k}1` : k](...(d === undefined ? [t] : [d, t]));
  }

  /** «Usuario de Klendar» si el RRPP no tiene nombre (nunca su correo). */
  /** La edad del local con la etiqueta común (`KlendarMarcas.etiquetaEdad`:
   * «+21», «+25»…; sin +18 desde Edad 18, 9-12); sin marcas.js, nada. */
  function edadNegocio(b, lang) {
    const K = globalThis.KlendarMarcas;
    return K && K.etiquetaEdad ? K.etiquetaEdad(false, b.min_age, lang) : '';
  }
  const nombreDe = (p, lang) => (p && String(p.name || '').trim()) || S(lang).user;

  /** Lo que dice una publicación de RRPP: plazas que quedan y hasta cuándo
   * vale el código. `o`: una fila de `promoter_link_open` (quota_left,
   * code_until, code_hours) o el `promoter` de `offer_detail`. */
  function lineas(o, nombre, lang) {
    const s = S(lang);
    const out = [];
    if (o && o.quota_left != null) out.push(Number(o.quota_left) > 0 ? s.left(Number(o.quota_left), nombre) : s.left0(nombre));
    if (o && o.code_until) out.push(conHora(s, 'until', o.code_until, lang));
    else if (o && o.code_hours) out.push(s.hours(Number(o.code_hours)));
    return out;
  }

  const ICONO_AVISO = '<svg class="ic" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M8 10H5V7H3v3H0v2h3v3h2v-3h3v-2zm10 1c1.66 0 2.99-1.34 2.99-3S19.66 5 18 5c-.32 0-.63.05-.91.14.57.81.9 1.79.9 2.86s-.34 2.04-.9 2.86c.28.09.59.14.91.14zm-5 0c1.66 0 2.99-1.34 2.99-3S14.66 5 13 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm6.62 2.16c.83.73 1.38 1.66 1.38 2.84v2h3v-2c0-1.54-2.37-2.49-4.38-2.84zM13 13c-2 0-6 1-6 3v2h12v-2c0-2-4-3-6-3z"/></svg>';

  /** El aviso de siempre al entrar por el enlace (también junto al botón de
   * la ficha de una publicación). */
  const aviso = (nombre, negocio, lang) => `<p class="exclusiva rp-aviso">${ICONO_AVISO}<span>${esc(S(lang).notice(nombre, negocio))}</span></p>`;

  /** La dirección de la ficha del negocio (por su dirección con nombre). */
  const fichaNegocio = (b, lang) => `${ruta(lang, '', '/en')}/b/${encodeURIComponent((b && (b.slug || b.id)) || '')}`;
  /** La ficha de una publicación con el código del enlace. */
  const fichaOferta = (id, code, lang) => `${ruta(lang, '', '/en')}/o/${encodeURIComponent(id)}?rp=${encodeURIComponent(code)}`;

  /**
   * El contenido de la página con el enlace válido: `d` es la respuesta de
   * `promoter_link_open` y `normales`, la de `business_offers` (lo demás del
   * local). `tz`: la zona del negocio (si no, Madrid).
   */
  function cuerpo(d, normales, lang, tz) {
    const s = S(lang);
    const b = d.business || {};
    const nombre = nombreDe(d.promoter, lang);
    const negocio = b.name || '';
    const foto = d.promoter && /^https:\/\//.test(d.promoter.avatar || '') ? d.promoter.avatar : '';
    const kt = KT();
    const tarjeta = (o, extra) => `<div class="rp-oferta">${kt.tarjeta({ ...o, business_name: o.business_name || negocio }, lang, {
      tz, sinNegocio: true, href: fichaOferta(o.id, d.code, lang),
    })}${extra || ''}</div>`;
    // Sin estilos nuevos en public.css (lo cargan todas las páginas estáticas
    // con su versión): lo poco que hace falta va aquí.
    const suyas = (d.offers || []).map((o) => tarjeta(o, `<p class="rp-linea" style="display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;margin:10px 4px 0;font-size:14px"><span class="badge">${esc(s.promoterOffer)}</span>${lineas(o, nombre, lang).map((l) => `<span>${esc(l)}</span>`).join('')}</p>`));
    // «Más de …» sin repetir las de su lista (flujo RRPP, 10-12).
    const deSuLista = new Set((d.offers || []).map((o) => o && o.id));
    const resto = (normales || []).filter((o) => o && o.id && o.audience !== 'promoters' && !deSuLista.has(o.id)).map((o) => tarjeta(o, ''));
    return `
  <div class="neg-id rp-cab">
    ${foto ? `<img class="neg-logo" src="${esc(foto)}" alt="" width="88" height="88" referrerpolicy="no-referrer">` : `<span class="neg-logo" aria-hidden="true">${esc(nombre.trim().charAt(0).toUpperCase() || '·')}</span>`}
    <div><h1>${esc(s.list(nombre))}</h1>
      <p class="muted"><a href="${esc(fichaNegocio(b, lang))}">${esc(negocio)}</a>${b.city ? ` · ${esc(b.city)}` : ''}${edadNegocio(b, lang) ? ` · ${esc(edadNegocio(b, lang))}` : ''}</p></div>
  </div>
  ${aviso(nombre, negocio, lang)}
  <p class="exclusiva rp-nota" id="rp-nota" hidden></p>
  <p class="muted rp-entrar" id="rp-entrar" hidden>${esc(s.loginHint)}</p>
  <h2>${esc(s.theirs)}</h2>
  ${suyas.length ? `<div class="tjs">${suyas.join('')}</div>` : `<p class="muted">${esc(s.theirsNone)}</p>`}
  <h2>${esc(s.more(negocio))}</h2>
  ${resto.length ? `<div class="tjs">${resto.join('')}</div>` : `<p class="muted">${esc(s.none)}</p>`}`;
  }

  /** «Esta lista abre hoy a las 22:00» / «el viernes a las 22:00» (en la
   * hora del negocio). Sin fecha: «Esta lista está cerrada ahora.». */
  function abre(iso, lang, tz) {
    const s = S(lang);
    const t = iso ? new Date(iso) : null;
    if (!t || Number.isNaN(t.getTime())) return s.closedNow;
    const zona = tz || 'Europe/Madrid';
    const l = idioma(lang);
    const loc = l === 'en' ? 'en-GB' : globalThis.KL_LOCALE ? globalThis.KL_LOCALE(l) : 'es-ES';
    const f = (o) => new Intl.DateTimeFormat(loc, { ...o, timeZone: zona }).format(t);
    const diaDe = (x) => new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' }).format(x);
    const hora = new Intl.DateTimeFormat('en-GB', { timeZone: zona, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t);
    const dia = diaDe(t);
    if (dia === diaDe(new Date())) return conHora(s, 'opensToday', hora, lang);
    if (dia === diaDe(new Date(Date.now() + 864e5))) return conHora(s, 'opensTomorrow', hora, lang);
    const lejos = t.getTime() - Date.now() > 6 * 864e5;
    return conHora(s, 'opensOn', hora, lang, f(lejos ? { weekday: 'long', day: 'numeric', month: 'short' } : { weekday: 'long' }));
  }

  /** Un enlace que no vale: el motivo y, si se sabe, «Ver <negocio>». Fuera
   * del horario de la lista (`link_closed`), cuándo abre y de quién es. */
  function noVale(error, b, lang, d, tz) {
    const s = S(lang);
    const cerrada = error === 'link_closed';
    const txt = cerrada ? abre(d && d.opens_at, lang, tz)
      : error === 'link_paused' ? s.paused : error === 'link_expired' ? s.expired
        : error === 'link_inactive' ? s.inactive : s.notFound;
    // «Ir a Descubre», como la app (`rrppGoDiscover`).
    const explorar = ruta(lang, '/descubre', '/en/discover');
    const quien = cerrada ? [s.list(nombreDe(d && d.promoter, lang)), b && b.name].filter(Boolean).join(' · ') : '';
    return `
  <section class="vacio">
    <h1>${esc(txt)}</h1>
    ${cerrada ? `<p>${esc(quien)}</p><p class="muted">${esc(s.closedBody)}</p>` : ''}
    <div class="vacio-botones">${b && b.name ? `<a class="pill accent" href="${esc(fichaNegocio(b, lang))}">${esc(s.see(b.name))}</a>
      <a class="pill" href="${explorar}">${esc(s.explore)}</a>` : `<a class="pill accent" href="${explorar}">${esc(s.explore)}</a>`}</div>
  </section>`;
  }

  const KlendarRrpp = { textos: S, codigoValido, nombreDe, lineas, aviso, cuerpo, noVale, abre, fichaOferta };
  globalThis.KlendarRrpp = KlendarRrpp;
  if (typeof module === 'object' && module && module.exports) module.exports = KlendarRrpp;

  // ── En el navegador ──────────────────────────────────────────────────────
  if (typeof document === 'undefined') return;
  const yo = document.currentScript;
  const caja = document.getElementById('rp-lista');
  if (!yo || !caja) return;
  const lang = yo.dataset.lang === 'en' ? 'en' : 'es';
  const code = codigoValido(caja.dataset.code);
  const pendiente = caja.dataset.estado === 'pendiente';
  const url = yo.dataset.url;
  const key = yo.dataset.key;
  if (!code || !url || !key) return;

  /** Se recuerda el enlace 12 horas en este navegador, o hasta el final de la
   * sesión del local si ya se sabe (`session_ends_at`), como la app: «Tu
   * cuenta» lo usa al conseguir un código sin el `?rp=` (revisión general 3,
   * W-9; assets/cuenta/rrpp.js). Si eres el RRPP o del equipo, no. */
  function recuerda(d) {
    try {
      if (d && (d.self || d.team)) { localStorage.removeItem('klendar.rp'); return; }
      const r = { code, at: new Date().toISOString() };
      // Lo que ya sabe la página (pintada en el servidor) o la respuesta.
      const negocio = (d && d.business && d.business.id) || caja.dataset.negocio;
      const hasta = (d && d.session_ends_at) || caja.dataset.hasta;
      if (negocio) r.business_id = negocio;
      if (hasta && !Number.isNaN(new Date(hasta).getTime())) r.until = hasta;
      localStorage.setItem('klendar.rp', JSON.stringify(r));
    } catch (e) { /* sin almacenamiento: solo con el ?rp= de cada ficha */ }
  }
  recuerda(null);

  function sesionGuardada(ref) {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const clave = localStorage.key(i);
        if (!/^sb-[a-z0-9]+-auth-token$/.test(clave)) continue;
        if (ref && clave !== `sb-${ref}-auth-token`) continue;
        const s = JSON.parse(localStorage.getItem(clave) || 'null');
        if (s && (s.refresh_token || s.access_token)) return true;
      }
    } catch (e) { /* sin almacenamiento: como sin sesión */ }
    return false;
  }
  function carga(src, integrity) {
    return new Promise((ok, ko) => {
      const s = document.createElement('script');
      if (integrity) { s.integrity = integrity; s.crossOrigin = 'anonymous'; }
      s.src = src; s.onload = ok; s.onerror = ko;
      document.head.appendChild(s);
    });
  }
  /** Una función de la base sin sesión (la clave pública). */
  const sinSesion = (fn, args) => fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  }).then((r) => (r.ok ? r.json() : null));

  /** La zona horaria del negocio, que `promoter_link_open` no trae: sin ella,
   * en Canarias salía la hora de Madrid. Si falla, Madrid, como antes. */
  const zonaDe = (d) => {
    const id = d && d.business && d.business.id;
    if (!id) return Promise.resolve(undefined);
    return fetch(`${url}/rest/v1/businesses?select=time_zone&id=eq.${encodeURIComponent(id)}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    }).then((r) => (r.ok ? r.json() : null)).then((x) => {
      const tz = Array.isArray(x) && x[0] ? x[0].time_zone : undefined;
      if (tz) new Intl.DateTimeFormat('en', { timeZone: tz });
      return tz || undefined;
    }).catch(() => undefined);
  };

  /** Lo que la base dice del enlace, pintado aquí (solo si el servidor no
   * pudo). */
  const pinta = (d, normales) => zonaDe(d).then((tz) => pintaCon(d, normales, tz));
  // La pestaña, como la del servidor (que solo sabía «Lista de RRPP»).
  const titulo = (t) => { document.title = `${t.replace(/\.$/, '')} · Klendar`; };
  function pintaCon(d, normales, tz) {
    if (d && d.ok === true) recuerda(d);
    if (!d || d.ok === false) {
      if (d && d.error === 'rate_limited') { error(); return; }
      caja.innerHTML = noVale(d && d.error, d && d.business, lang, d, tz);
      titulo(caja.querySelector('h1').textContent);
      return;
    }
    if (!KT()) { error(); return; }
    caja.innerHTML = cuerpo(d, normales || [], lang, tz);
    titulo([caja.querySelector('h1').textContent, d.business && d.business.name].filter(Boolean).join(' · '));
    caja.dataset.estado = 'ok';
    if (!sesionGuardada()) pistaEntrar();
  }
  function error() {
    const s = S(lang);
    caja.innerHTML = `<section class="vacio"><h1>${esc(s.oops)}</h1><div class="vacio-botones"><a class="pill accent" href="${esc(location.pathname + location.search)}">${esc(s.retry)}</a></div></section>`;
  }
  /** «Es tu enlace» / «Eres del equipo»: solo se sabe con sesión. */
  function nota(d) {
    const el = document.getElementById('rp-nota');
    if (!el || !d || d.ok !== true) return;
    const txt = d.self ? S(lang).self : d.team ? S(lang).team((d.business && d.business.name) || '') : '';
    if (!txt) return;
    el.innerHTML = `${ICONO_AVISO}<span>${esc(txt)}</span>`;
    el.hidden = false;
  }

  /** Sin sesión: «Para conseguir el código hace falta entrar…», como la app
   * (la página va en caché sin sesión: se enseña aquí). */
  function pistaEntrar() {
    const el = document.getElementById('rp-entrar');
    if (el) el.hidden = false;
  }
  function sinCuenta() {
    pistaEntrar();
    if (!pendiente) return;
    sinSesion('promoter_link_open', { p_code: code }).then((d) => {
      if (!d || d.ok !== true) return pinta(d);
      return sinSesion('business_offers', { p_id: d.business.id }).catch(() => [])
        .then((normales) => pinta(d, Array.isArray(normales) ? normales : []));
    }).catch(error);
  }

  const env = window.KLENDAR_ENV;
  const ref = (url.match(/^https:\/\/([a-z0-9]+)\./) || [])[1];
  if (!sesionGuardada(ref)) { sinCuenta(); return; }
  // Con sesión: el mismo cliente de Supabase que el resto de la web (solo
  // ahora, que hace falta).
  (env ? Promise.resolve() : carga('/config.js?v=4'))
    .then(() => (window.supabase ? null : carga('/assets/vendor/supabase-js-2.117.2.js',
      'sha384-Rj26LVGvoeRVR6+mwQmFfcR3QOBEwT+ZmuCWpuiqeTzJpCs0ER4ITAWGb4Hiy3Ok')))
    .then(() => {
      const e = window.KLENDAR_ENV || { url, key };
      const sb = window.klendarSb || (window.klendarSb = window.supabase.createClient(e.url, e.key,
        { auth: { flowType: 'pkce', detectSessionInUrl: false } }));
      return sb.auth.getSession().then((r) => {
        if (!r.data || !r.data.session) { sinCuenta(); return null; }
        return sb.rpc('promoter_link_open', { p_code: code }).then((res) => {
          const d = res && res.data;
          if (res.error || !d) { if (pendiente) error(); return null; }
          if (d.ok === true) recuerda(d);
          if (pendiente) {
            if (d.ok !== true) return pinta(d);
            return sb.rpc('business_offers', { p_id: d.business.id })
              .then((x) => pinta(d, (x && x.data) || [])).then(() => nota(d));
          }
          nota(d);
          return null;
        });
      });
    })
    .catch(() => { if (pendiente) error(); });
})();
