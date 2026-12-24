// La página pública de «Te aviso cuando esté listo»: klendar.app/listo/<código>
// (y /en/ready/<código>), la dirección del QR que enseña el equipo al crear un
// pedido (migración 20261295100000 de la app). Enseña el local, el número del
// pedido y si se puede pedir el aviso (`orders_info`, sin sesión), o que el
// local no lo usa, que está en pausa, que ha terminado por hoy, que el código
// ya lo usó otra persona, que el pedido ya se cerró, que el código ya no
// vale o, con el código del cartel viejo del mostrador, «Pide en el mostrador
// y escanea el código de tu pedido».
//
// El pedido en vivo («Avísame cuando esté listo», tu número, «Preparando…» y
// «¡Listo! Pasa a recogerlo» con sonido y vibración) vive en «Tu cuenta»
// (`/cuenta/listo/<código>`, assets/cuenta/listo.js), que necesita la sesión: con una sesión
// guardada en este navegador la página lleva allí antes de pintar; sin ella,
// «Entrar para que te avisemos» entra y vuelve.
//
// Lo usan las Pages Functions (`functions/_lib/listo.js`) y, si hiciera falta,
// el navegador (`KlendarListo` en `window`).
// Los idiomas nuevos de la web pública (§4zzz-web8): con assets/web-idioma.js, su diccionario; sin él, español o inglés, como siempre.
globalThis.KLW = globalThis.KLW || { t: (en, es, ing, v) => (globalThis.KL_WEB ? globalThis.KL_WEB.t(en, es, ing, v) : String(en ? ing : es).replace(/\{(\d+)\}/g, (m, k) => (v && v[k] !== undefined ? v[k] : m))), r: (en, es, ing) => (globalThis.KL_WEB ? globalThis.KL_WEB.r(en, es, ing) : en ? ing : es), o: (en, es, ing) => (globalThis.KL_WEB ? globalThis.KL_WEB.o(en, es, ing) : en ? ing : es) };
(function () {
  'use strict';

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
  /** El código de un pedido (o del cartel viejo): 16 letras, números,
   * guiones o guiones bajos. */
  const codigoValido = (c) => (/^[A-Za-z0-9_-]{16}$/.test(String(c || '')) ? String(c) : '');

  const T = {
    es: {
      kicker: 'Te aviso cuando esté listo',
      intro: 'Te avisamos en el móvil cuando esté listo.',
      login: 'Entrar para que te avisemos',
      hint: 'Es el número que te dicen en el mostrador.',
      number: 'Tu número',
      off: 'Este local no avisa de pedidos ahora',
      offBody: 'Pregunta en el mostrador.',
      paused: 'Ahora no se pueden pedir avisos aquí',
      pausedBody: (b) => `${b} no está atendiendo en Klendar en este momento. Pregunta en el mostrador.`,
      ended: 'Los avisos han terminado por hoy',
      endedBody: (b) => `${b} ya no avisa de más pedidos hoy. Pregunta en el mostrador.`,
      bad: 'Este código ya no vale',
      badBody: 'Los pedidos se borran cada día a las 6:00. Si acabas de pedir, pregunta en el mostrador.',
      counter: 'Pide en el mostrador y escanea el código de tu pedido',
      counterBody: 'Al pedir, te enseñan un código solo para tu pedido. Escanéalo y te avisamos en el móvil cuando esté listo.',
      taken: 'Este pedido ya tiene a alguien apuntado',
      takenBody: 'Cada código vale para una sola persona. Si el pedido es tuyo, dilo en el mostrador.',
      usedBody: 'Ese pedido ya se recogió o se cerró. Si es tuyo, pregunta en el mostrador.',
      venue: 'Ver el local',
      explore: 'Ver qué hay cerca',
    },
    en: {
      kicker: 'Ready alert',
      intro: 'We’ll let you know on your phone when it’s ready.',
      login: 'Log in so we can tell you',
      hint: 'It’s the number they’ll call at the counter.',
      number: 'Your number',
      off: 'This venue isn’t sending order alerts right now',
      offBody: 'Ask at the counter.',
      paused: 'You can’t ask for alerts here right now',
      pausedBody: (b) => `${b} isn’t serving on Klendar right now. Ask at the counter.`,
      ended: 'Alerts have finished for today',
      endedBody: (b) => `${b} isn’t sending any more order alerts today. Ask at the counter.`,
      bad: 'This code no longer works',
      badBody: 'Orders are cleared every day at 6:00. If you’ve just ordered, ask at the counter.',
      counter: 'Order at the counter and scan your order’s code',
      counterBody: 'When you order, they’ll show you a code just for your order. Scan it and we’ll let you know on your phone when it’s ready.',
      taken: 'Someone has already signed up for this order',
      takenBody: 'Each code works for one person only. If the order is yours, say so at the counter.',
      usedBody: 'That order has already been picked up or closed. If it’s yours, ask at the counter.',
      venue: 'See the venue',
      explore: "See what's nearby",
    },
  };

  // En los ocho idiomas: en la Function llega el de verdad; en el navegador,
  // el diccionario de la página (assets/web-idioma.js). El español de siempre
  // si no es ninguno de los dos.
  const textos = (lang) => (lang === 'es' ? T.es : globalThis.KL_OBJ ? globalThis.KL_OBJ(T.es, T.en, lang) : lang === 'en' ? T.en : T.es);
  const ruta = (lang, es, ing) => (lang === 'es' ? es : globalThis.KL_RUTA ? globalThis.KL_RUTA(es, ing, lang) : lang === 'en' ? ing : es);
  /** «Tu cuenta» en el idioma de la página. */
  const cuenta = (lang, donde = '') => { const l = (globalThis.KL_WEB && globalThis.KL_WEB.lang) || lang; const r = l === 'es' ? donde : donde.replace(/\?|$/, (m) => (m ? `?lang=${l}&` : `?lang=${l}`)); return `/cuenta${r && r[0] !== '?' ? '/' : ''}${r}`; };
  /** Entrar y volver al pedido en «Tu cuenta». */
  const entrar = (lang, code) => `${cuenta(lang, `entrar?siguiente=${encodeURIComponent(`listo/${code}`)}`)}`;
  const ficha = (lang, b) => `${ruta(lang, '', '/en')}/b/${encodeURIComponent(b?.slug || b?.id || '')}`;

  function direccionCorta(address, city) {
    const calle = String(address || '').split(',')[0].trim();
    const c = String(city || '').trim();
    if (!calle) return c;
    if (!c || calle.toLowerCase().includes(c.toLowerCase())) return calle;
    return `${calle}, ${c}`;
  }

  const vacio = (S, titulo, texto, botones) => `<section class="vacio cola-vacio">
      <p class="cola-kicker">${esc(S.kicker)}</p>
      <h1>${esc(titulo)}</h1>
      ${texto ? `<p>${esc(texto)}</p>` : ''}
      <div class="vacio-botones">${botones}</div>
    </section>`;

  /** Por qué no deja apuntarse (`reason` de la base), con el local. */
  const aviso = (info) => (info && info.ok === false && info.business
    && ['counter', 'taken', 'used'].includes(info.reason) ? info.reason : '');

  /** Lo que se ve, según `orders_info` (`null` o `{ok:false}` sin local = no
   * vale). */
  function cuerpo(info, lang, code) {
    const S = textos(lang);
    const porQue = aviso(info);
    if (porQue) {
      const b = info.business;
      const [tit, txt] = { counter: [S.counter, S.counterBody], taken: [S.taken, S.takenBody], used: [S.bad, S.usedBody] }[porQue];
      return vacio(S, tit, txt, `<a class="pill accent" href="${esc(ficha(lang, b))}">${esc(S.venue)}</a>`)
        .replace(`<h1>`, `<p class="muted">${esc(b.name || '')}</p>
      <h1>`);
    }
    if (!info || info.ok !== true || !info.business) {
      return vacio(S, S.bad, S.badBody,
        `<a class="pill accent" href="${ruta(lang, '/descubre', '/en/discover')}">${esc(S.explore)}</a>`);
    }
    const b = info.business;
    const verLocal = (cls) => `<a class="pill${cls ? ` ${cls}` : ''}" href="${esc(ficha(lang, b))}">${esc(S.venue)}</a>`;
    if (info.state === 'off') return vacio(S, S.off, S.offBody, verLocal('accent'));
    if (info.state === 'paused') return vacio(S, S.paused, S.pausedBody(b.name || ''), verLocal('accent'));
    if (info.state === 'ended') return vacio(S, S.ended, S.endedBody(b.name || ''), verLocal('accent'));
    const dir = direccionCorta(b.address, b.city);
    return `<header class="cola-cab">
        ${b.logo_url && /^https:\/\//.test(b.logo_url) ? `<img class="cola-logo" src="${esc(b.logo_url)}" alt="" width="56" height="56">` : ''}
        <div><p class="cola-kicker">${esc(S.kicker)}</p>
          <h1>${esc(b.name || '')}</h1>
          ${dir ? `<p class="muted">${esc(dir)}</p>` : ''}</div>
      </header>
      <section class="cola-estado">
        ${info.order?.number ? `<p class="cola-kicker">${esc(S.number)}</p>
        <p class="listo-num-pub">${esc(String(info.order.number))}</p>` : ''}
        <p class="cola-cuantos listo-intro">${esc(S.intro)}</p>
        <div class="vacio-botones">
          <a class="pill accent" href="${esc(entrar(lang, code))}" rel="nofollow">${esc(S.login)}</a>
          ${verLocal('')}
        </div>
        <p class="muted cola-ayuda">${esc(S.hint)}</p>
      </section>`;
  }

  function titulo(info, lang) {
    const S = textos(lang);
    if (aviso(info)) return `${S.kicker} · ${info.business.name || ''}`;
    if (!info || info.ok !== true || !info.business) return S.bad;
    return `${S.kicker} · ${info.business.name || ''}`;
  }

  /** La etiqueta del <head> que lleva a «Tu cuenta» si hay sesión guardada. */
  function saltoConSesion(lang, code, ref) {
    const destino = cuenta(lang, `listo/${code}`);
    // Solo la sesión de este proyecto (`ref`, el de la Function): la de otro
    // Supabase (dev, tras pasar la web a prod) llevaría a «Tu cuenta» sin sesión.
    const k = ref ? `sb-${String(ref).replace(/[^a-z0-9-]/g, '')}-auth-token` : '';
    // En un fichero (assets/salto-sesion.js): la CSP de scripts no deja nada en línea (RUNBOOK §4zzz-csp).
    return `<script src="/assets/salto-sesion.js?v=1" data-clave="${esc(k)}" data-destino="${esc(destino)}"></script>`;
  }

  const KlendarListo = { T, esc, codigoValido, cuerpo, titulo, saltoConSesion, aviso };
  globalThis.KlendarListo = KlendarListo;
  if (typeof module === 'object' && module && module.exports) module.exports = KlendarListo;
})();
