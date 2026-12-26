// Lo de la cabecera que depende de si has entrado, ANTES del primer pintado
// (Iván, 2026-11-04: «a veces mete un pequeño saltito» al pasar entre
// Descubre, Explorar, Planes y Cuenta).
//
// Va justo detrás de </header>, sin `defer` (es pequeño y se guarda en
// caché): «Entrar» pasa a ser tu inicial (o tu foto), la campana sale si hay
// sesión y, si no cabe todo, el logo se queda en el símbolo. Antes lo hacía
// cabecera.js con `defer`, y en «Tu cuenta» (con sus scripts al final) la
// cabecera se pintaba primero con «Entrar» y luego se movía: «Para
// negocios» y el idioma saltaban 42 px a la derecha.
//
// No llama a nada: mira si el navegador guarda una sesión de Supabase (la
// misma que usan «Tu cuenta» y el panel). cabecera.js lo vuelve a usar al
// entrar o salir y al cambiar el ancho (`window.KL_YO`).
//
// Solo vale la sesión del Supabase al que apunta la web (Iván, 2026-11-04: al
// pasar la web de dev a prod, «Tu cuenta» pedía entrar y la cabecera seguía
// con su foto, la de la sesión de dev que quedaba en el navegador). El
// proyecto se sabe por `window.KLENDAR_ENV` (config.js), por la etiqueta de
// errores.js (las páginas de las Functions lo llevan en el <head>) o, en las
// estáticas, que cargan config.js después, por lo último que se vio
// (`klendar.sb`); sin saberlo, como sin sesión (cabecera.js lo pide y vuelve
// a pintar). Cuando se sabe, las sesiones de otro proyecto se borran y, si el
// proyecto ha cambiado, lo guardado de la cuenta de antes (`olvida`).
(function () {
  'use strict';

  var MARCA = 'klendar.sb';

  function refDe(url) {
    try { return new URL(url).hostname.split('.')[0].toLowerCase(); } catch (e) { return ''; }
  }

  /** Lo que es de la persona, guardado en este navegador (Iván, 2-12: al
   * salir, entrar o cambiar de cuenta no queda nada de la anterior): los
   * gustos y «Tu ciudad», el negocio del panel y lo último de sus
   * herramientas, los códigos y colas sin conexión, las búsquedas recientes,
   * adónde volver al entrar, lo que se iba a hacer (seguir, avisar, reservar
   * con sus respuestas y su contacto), los locales elegidos para un grupo y
   * la cookie de la edad que puso la cuenta. Lo del navegador (idioma, tema,
   * zona y filtros, lo ya visto de Novedades y consejos) se queda. Lo usan
   * al salir «Tu cuenta», el panel y las páginas públicas.
   * [deProyecto]: además, lo que solo vale para ese Supabase (las ciudades y
   * los sorteos), al cambiar de proyecto. */
  // `klendar.puerta.`: la copia de la lista de la puerta de cada local (A-44).
  // `klendar.medias.`: el borrador a medias de «Publicar algo» (panel, R1 · A-157 · C84).
  // `klendar.fechasPendientes.`: las «Otras fechas» que faltan por crear de una
  // publicación (panel, A79). Limpieza RG (16-12, revisión legal M-4): cookies
  // dice que lo del panel se borra al salir, y esta, `klendar.aforo.pendiente`
  // (los toques de la puerta sin enviar, A51) y `klendar_cuenta_completa` (el
  // id de la cuenta que este navegador ya vio completa, A-07) se quedaban.
  // `klendar.panel.vista` (tarjetas o lista) se queda: en cookies es una
  // preferencia «hasta que lo cambies». `klendar.primer_codigo.<id>` también:
  // la frase de «Tu primer código» sale una vez por persona en este navegador
  // y no está entre lo que cookies dice que se borra al salir.
  var PREFIJOS = ['klendar.cola.', 'klendar.codigos.', 'klendar.herr.', 'klendar.puerta.', 'klendar.medias.',
    'klendar.fechasPendientes.'];
  var LOCALES = ['klendar.biz', 'klendar.gustos', 'klendar.busquedas', 'klendar.vuelta', 'klendar.aforo.pendiente',
    'klendar_cuenta_completa'];
  var DE_SESION = ['klendar.intencion', 'klendar.contacto', 'klendar.preguntas', 'klendar.grupos.elegidos'];
  /** Lo validado sin conexión que aún no se ha mandado no se tira al salir
   * (revisión 3-12, A59): se guarda aparte a nombre de quien lo escaneó
   * (`klendar.coladuena`) y vuelve a su cola cuando esa cuenta entra otra
   * vez en este navegador (el panel, `restauraColas`). Otra cuenta no lo ve. */
  function aparcaColas() {
    try {
      var duena = localStorage.getItem('klendar.coladuena');
      if (!duena) return;
      var clave = 'klendar.colaguardada.' + duena;
      var guardado = {};
      try { guardado = JSON.parse(localStorage.getItem(clave) || '{}') || {}; } catch (e) { guardado = {}; }
      var hay = false;
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf('klendar.cola.') !== 0) continue;
        var lista = [];
        try { lista = JSON.parse(localStorage.getItem(k) || '[]') || []; } catch (e) { lista = []; }
        if (!lista.length) continue;
        var biz = k.slice('klendar.cola.'.length);
        guardado[biz] = (guardado[biz] || []).concat(lista);
        hay = true;
      }
      if (hay) localStorage.setItem(clave, JSON.stringify(guardado));
      localStorage.removeItem('klendar.coladuena');
    } catch (e) { /* sin almacenamiento */ }
  }
  function olvida(deProyecto) {
    aparcaColas();
    try {
      // Primero la lista y luego se borra: al quitar una clave, Chromium puede
      // reordenar las demás y recorrerlas mientras se borra se saltaba alguna
      // (limpieza RG, 16-12: se quedaba `klendar.fechasPendientes.…`).
      var quitar = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && PREFIJOS.some(function (p) { return k.indexOf(p) === 0; })) quitar.push(k);
      }
      quitar.concat(LOCALES).forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) { /* sin almacenamiento */ }
    try {
      DE_SESION.concat(deProyecto ? ['klendar.sorteosWeb', 'klendar.ciudades'] : [])
        .forEach(function (k) { sessionStorage.removeItem(k); });
    } catch (e) { /* sin almacenamiento */ }
    try {
      document.cookie = 'klendar_18=; Max-Age=0; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
    } catch (e) { /* sin cookies */ }
  }

  /** El proyecto de verdad (config.js o la etiqueta de errores.js): borra las
   * sesiones de otros proyectos y, si ha cambiado, lo de la cuenta de antes. */
  function asegura(ref) {
    try {
      var otro = false;
      for (var i = localStorage.length - 1; i >= 0; i--) {
        var k = localStorage.key(i);
        var m = /^sb-([a-z0-9-]+?)-(?:admin-)?auth-token/.exec(k || '');
        if (m && m[1] !== ref) { localStorage.removeItem(k); otro = true; }
      }
      var antes = localStorage.getItem(MARCA);
      if (antes !== ref) {
        if (otro || antes) olvida(true);
        localStorage.setItem(MARCA, ref);
      }
    } catch (e) { /* sin almacenamiento */ }
  }

  /** `sb-<ref>`: el proyecto al que apunta la web, o '' si aún no se sabe. */
  function proyecto() {
    var url = (window.KLENDAR_ENV && window.KLENDAR_ENV.url) || '';
    if (!url) {
      var e = document.querySelector('script[src*="/assets/errores.js"][data-url]');
      url = (e && e.getAttribute('data-url')) || '';
    }
    var ref = url ? refDe(url) : '';
    if (ref) { asegura(ref); return ref; }
    try { return localStorage.getItem(MARCA) || ''; } catch (x) { return ''; }
  }

  /** La clave de la sesión de supabase-js en este proyecto. */
  function clave() {
    var ref = proyecto();
    return ref ? 'sb-' + ref + '-auth-token' : null;
  }

  function sesion() {
    try {
      var k = clave();
      if (!k) return null;
      var s = JSON.parse(localStorage.getItem(k) || 'null');
      var u = s && (s.user || (s.currentSession && s.currentSession.user));
      if (u && (!s.expires_at || s.refresh_token)) return u;
    } catch (e) { /* sin almacenamiento: como sin sesión */ }
    return null;
  }

  function pinta() {
    // «Tu cuenta» lleva las cabeceras de los dos idiomas: puede haber dos.
    var botones = document.querySelectorAll('.top-entrar');
    var usuario = sesion();
    // Lo que solo tiene sentido sin cuenta («Crear cuenta gratis»).
    document.querySelectorAll('[data-sin-sesion]').forEach(function (el) { el.hidden = Boolean(usuario); });
    // La campana, solo con sesión (la cifra la pone cabecera.js).
    document.querySelectorAll('[data-campana]').forEach(function (b) { b.hidden = !usuario; });
    // «Para negocios», con sesión solo en «Más» (Iván, 17-12; site.css).
    document.querySelectorAll('header.top').forEach(function (h) { h.classList.toggle('top-con-sesion', Boolean(usuario)); });
    var meta = (usuario && usuario.user_metadata) || {};
    var nombre = meta.display_name || meta.full_name || (usuario && usuario.email) || '';
    var inicial = (nombre.trim().charAt(0) || '·').toUpperCase();
    var foto = meta.avatar_url || meta.picture;
    Array.prototype.forEach.call(botones, function (boton) {
      if (!boton.dataset.entrar) boton.dataset.entrar = JSON.stringify([boton.textContent, boton.getAttribute('href')]);
      if (!usuario) {
        var antes = JSON.parse(boton.dataset.entrar);
        boton.classList.remove('top-yo');
        boton.textContent = antes[0];
        boton.setAttribute('href', antes[1]);
        boton.removeAttribute('aria-label');
        boton.removeAttribute('title');
        return;
      }
      boton.classList.add('top-yo');
      boton.href = boton.dataset.cuenta || '/cuenta';
      boton.setAttribute('aria-label', boton.dataset.cuentaTxt || 'Tu cuenta');
      boton.title = nombre;
      var ya = boton.querySelector('img');
      if (foto && /^https:\/\//.test(foto)) {
        if (ya && ya.getAttribute('src') === foto) return;
        boton.textContent = '';
        var img = document.createElement('img');
        img.src = foto; img.alt = ''; img.referrerPolicy = 'no-referrer';
        img.onerror = function () { img.remove(); boton.textContent = inicial; };
        boton.appendChild(img);
      } else {
        boton.textContent = inicial;
      }
    });
  }

  // Si en la cabecera no cabe todo (Descubre en un móvil estrecho, con ✨, la
  // lupa y la campana), el logo se queda en el símbolo, como el nombre que
  // se encoge en la app. El nombre sigue para el lector.
  function justa() {
    document.querySelectorAll('header.top').forEach(function (cab) {
      var fila = cab.querySelector('.wrap');
      if (!fila || !cab.querySelector('.top-iconos')) return;
      var a = cab.querySelector('.top-acciones');
      var b = cab.querySelector('.brand');
      // Con «Reducir movimiento», site.css deja a todo una transición de 0,01 ms:
      // al quitar la clase, el logo aún medía 0 y la cabecera se salía de la
      // pantalla a 320 px (24-12). El logo, sin transición: se mide lo que es.
      if (b) [b].concat([].slice.call(b.querySelectorAll('*'))).forEach(function (e) { e.style.transitionProperty = 'none'; });
      cab.classList.remove('top-justa');
      // La cabecera escondida (la del otro idioma en «Tu cuenta») no mide.
      if (!a || !b || !fila.offsetParent) return;
      // También si lo de la derecha pasa del borde de la pantalla: en el móvil,
      // lo que no cabe ensancha la página entera y la fila «cabe» en ella
      // (con la letra grande del navegador; §4zzz-solapes-web).
      if (b.getBoundingClientRect().right + 8 > a.getBoundingClientRect().left || fila.scrollWidth > fila.clientWidth + 1
        || a.getBoundingClientRect().right > document.documentElement.clientWidth + 1) cab.classList.add('top-justa');
    });
  }

  // Volver al enlace después de entrar (Iván, 11-11: entró desde un enlace de
  // amigo, inició sesión en la web y no le salió nada). En una página de
  // enlace (amigo, oferta, sorteo, cola, RRPP…), «Entrar» de la cabecera
  // apunta adónde volver; «Tu cuenta» lo usa al entrar, sea con contraseña,
  // código, el botón del correo (otra pestaña), Google o el móvil, o al crear
  // la cuenta (assets/cuenta/app.js, `tomaVuelta`). Caduca a los 20 min.
  var DE_CUENTA = { amigo: 'amigo', friend: 'amigo', cola: 'cola', queue: 'cola', sorteo: 'sorteo', giveaway: 'sorteo', listo: 'listo', ready: 'listo' };
  function vueltaDe(path) {
    // En los idiomas nuevos, con sus palabras (`KL_WEB_SLUGS`): las de la inglesa.
    var S = window.KL_WEB_SLUGS || {};
    var x = path.replace(/^\/(?:ca|gl|eu|fr|de|it)\/([^/]+)/, function (_, w) {
      return '/en/' + (Object.keys(S).filter(function (k) { return S[k] === w; })[0] || w);
    });
    var m = /^\/(?:en\/)?(amigo|friend|cola|queue|sorteo|giveaway|listo|ready)\/([A-Za-z0-9_-]{1,64})$/.exec(x);
    if (m) return 'cuenta:' + DE_CUENTA[m[1]] + '/' + m[2];
    if (/^\/(?:en\/)?(o|rp|r|v|m|c|coleccion|collection)\/[A-Za-z0-9_-]{1,80}$/.test(x)) return 'web:' + path;
    return '';
  }
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest && ev.target.closest('.top-entrar');
    if (!a || sesion()) return;
    var v = vueltaDe(location.pathname.replace(/\/+$/, ''));
    if (!v) return;
    try { localStorage.setItem('klendar.vuelta', JSON.stringify({ r: v, t: Date.now() })); } catch (e) { /* sin almacenamiento */ }
  }, true);

  window.KL_YO = { sesion: sesion, clave: clave, proyecto: proyecto, refDe: refDe, pinta: pinta, justa: justa, vueltaDe: vueltaDe, olvida: olvida, aparcaColas: aparcaColas };
  pinta();
  justa();

  // Otra pestaña entra, sale o cambia de cuenta (o la sesión caduca allí): lo
  // que esta enseña era de la otra persona. Se olvida lo suyo y se vuelve a
  // pintar la página entera con la cuenta de ahora (o sin ninguna). Renovar
  // el token (la misma cuenta) no cuenta. Iván, 2-12.
  function idDe(valor) {
    try {
      var s = JSON.parse(valor || 'null');
      var u = s && (s.user || (s.currentSession && s.currentSession.user));
      return (u && u.id) || '';
    } catch (e) { return ''; }
  }
  var yoAlCargar = (sesion() || {}).id || '';
  window.addEventListener('storage', function (ev) {
    var k = clave();
    if (!k || ev.key !== k || idDe(ev.oldValue) === idDe(ev.newValue)) return;
    if (idDe(ev.oldValue)) olvida();
    location.reload();
  });
  // «Atrás» trae la página guardada de antes de salir o de cambiar de cuenta:
  // se vuelve a pedir.
  window.addEventListener('pageshow', function (ev) {
    if (ev.persisted && ((sesion() || {}).id || '') !== yoAlCargar) location.reload();
  });
  // Y cada vez que cambia lo de la derecha (la campana o tu inicial que llegan
  // después) o el logo (al llegar su fuente): con la letra grande del
  // navegador, la cabecera se salía de la pantalla hasta recargar
  // (§4zzz-solapes-web).
  if (window.ResizeObserver) {
    var ro = new ResizeObserver(function () { justa(); });
    document.querySelectorAll('header.top .top-acciones, header.top .brand').forEach(function (e) { ro.observe(e); });
  }
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', justa);

  // «Abrir en la app» en el móvil (Iván, 11-11): una barra discreta debajo de
  // la cabecera, que se pone antes del primer pintado (este script va justo
  // detrás de </header>) para que nada salte. Con la app instalada, Android la
  // abre en la misma página (intent:// a las direcciones que la app reconoce,
  // las del manifiesto; en las demás, la app a secas); si no está instalada,
  // vuelve aquí con #sin-app. Mientras la app no esté publicada para todos
  // (`APP_PUBLICA` en functions/_lib/chrome.js, que deja `data-app-publica`
  // en la cabecera), «Muy pronto en Android e iPhone» en vez de mandar a la
  // tienda; publicada, a Google Play o a la App Store. En iPhone un enlace
  // universal no abre la app desde la misma web: ahí solo la tienda (o «muy
  // pronto»). Se cierra con la X y no vuelve en 7 días (1 en las páginas de
  // enlaces, donde va más a la vista). Ni en «Tu cuenta», el panel, el admin,
  // la tele, la comprobación anti-robots ni Descubre (cabecera fija).
  //
  // DE_LA_APP: las direcciones que abre la app, exactamente las del
  // manifiesto de Android y las de /.well-known/apple-app-site-association
  // (la lista, en lib/core/router/web_links.dart de la app; las tres las
  // compara tools/enlaces_app_check.mjs en el pre-push; A-115 y A-124). En
  // los idiomas nuevos (ca, gl, eu, fr, de, it) son las de /en/… con su
  // prefijo, y sorteo, guía y partidos con su palabra (SLUGS de
  // functions/_lib/idioma.js). Se prueba con `ruta + '/'`.
  var DE_LA_APP = new RegExp('^/(?:alta/$|(?:r|o|b|v|rp|amigo|tv/enlazar|partidos|a|c|m|sorteo|cola|listo|guia'
    + '|en/(?:o|b|friend|rp|giveaway|queue|ready|a|m|guide|matches)'
    + '|(?:ca|gl|eu|fr|de|it)/(?:o|b|friend|rp|queue|ready|a|m)'
    + '|ca/(?:sorteig|guia|partits)|gl/(?:sorteo|guia|partidos)|eu/(?:zozketa|gida|partidak)'
    + '|fr/(?:tirage|guide|matchs)|de/(?:gewinnspiel|guide|spiele)|it/(?:concorso|guida|partite))/[^/])');
  // ENLACE: una página de un enlace o un QR (una oferta, un negocio, un
  // código…), en cualquier idioma: la barra dice «Ábrelo en la app» y, cerrada,
  // vuelve al día siguiente.
  var ENLACE = /^\/(?:(?:en|ca|gl|eu|fr|de|it)\/)?(o|b|r|rp|v|m|c|a|amigo|friend|sorteo|sorteig|zozketa|tirage|gewinnspiel|concorso|giveaway|cola|queue|listo|ready|partidos|partits|partidak|matchs|spiele|partite|matches)\/[^/]+/;
  // Los textos de la barra en los 8 idiomas (A-141; la terminología, la de
  // functions/_lib/i18n/: «Obre a l’app», «Ouvrir dans l’app»…).
  var TEXTOS = {
    es: { t: 'Klendar va mejor en la app', te: 'Ábrelo en la app', ab: 'Abrir', abe: 'Abrir en la app', des: 'Descargar', pronto: 'La app, muy pronto en Android e iPhone', x: 'Cerrar' },
    en: { t: 'Klendar is better in the app', te: 'Open it in the app', ab: 'Open', abe: 'Open in the app', des: 'Download', pronto: 'The app: coming soon to Android and iPhone', x: 'Close' },
    ca: { t: 'Klendar va millor a l’app', te: 'Obre-ho a l’app', ab: 'Obre', abe: 'Obre a l’app', des: 'Descarregar', pronto: 'L’app, molt aviat a Android i iPhone', x: 'Tanca' },
    gl: { t: 'Klendar vai mellor na app', te: 'Ábreo na app', ab: 'Abrir', abe: 'Abrir na app', des: 'Descargar', pronto: 'A app, moi pronto en Android e iPhone', x: 'Pechar' },
    eu: { t: 'Klendar hobeto dabil aplikazioan', te: 'Ireki hau aplikazioan', ab: 'Ireki', abe: 'Ireki aplikazioan', des: 'Deskargatu', pronto: 'Aplikazioa, laster Android eta iPhonen', x: 'Itxi' },
    fr: { t: 'Klendar, c’est mieux dans l’app', te: 'Ouvre-le dans l’app', ab: 'Ouvrir', abe: 'Ouvrir dans l’app', des: 'Télécharger', pronto: 'L’app, très bientôt sur Android et iPhone', x: 'Fermer' },
    de: { t: 'Klendar ist in der App besser', te: 'Öffne es in der App', ab: 'Öffnen', abe: 'In der App öffnen', des: 'Herunterladen', pronto: 'Die App: bald für Android und iPhone', x: 'Schließen' },
    it: { t: 'Klendar va meglio nell’app', te: 'Aprilo nell’app', ab: 'Apri', abe: 'Apri nell’app', des: 'Scarica', pronto: 'L’app, molto presto su Android e iPhone', x: 'Chiudi' },
  };
  function barraApp() {
    var yo = document.currentScript;
    var cab = yo && yo.previousElementSibling;
    var ua = navigator.userAgent || '';
    var android = /Android/i.test(ua);
    var ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    var ruta = location.pathname.replace(/\/+$/, '') || '/';
    if (!cab || !cab.matches || !cab.matches('header.top') || (!android && !ios) || window.KL_BARRA_APP) return;
    if (/^\/(cuenta|panel|admin|tv|captcha|widget)(\/|$)/.test(ruta)) return;
    // «Para negocios» (la página de los QR del kit): es para dueños, no para quien busca planes.
    if (/^\/(?:(?:en|ca|gl|eu|fr|de|it)\/)?(para-negocios|for-business|per-a-negocis|negozioentzat|commerces|fuer-geschaefte|per-attivita)$/.test(ruta)) return;
    if (/pagina-(feed|descubre)/.test(document.body.className) || window.matchMedia('(display-mode: standalone)').matches) return;
    var enlace = ENLACE.test(ruta);
    // La oferta, el negocio y el enlace de amigo ya llevan su «Abrir en la
    // app» en Android (functions/_lib/public.js, openInApp): no dos.
    if (android && /^\/(?:(?:en|ca|gl|eu|fr|de|it)\/)?(o|b|amigo|friend)\//.test(ruta)) return;
    var cerrada = 0;
    try { cerrada = Number(localStorage.getItem('klendar.barraApp')) || 0; } catch (e) { /* sin almacenamiento */ }
    if (Date.now() - cerrada < (enlace ? 1 : 7) * 864e5) return;
    window.KL_BARRA_APP = true;
    var lang = (document.documentElement.lang || 'es').slice(0, 2).toLowerCase();
    var publica = cab.hasAttribute('data-app-publica');
    // Un idioma sin textos (no debería pasar): el que mejor se entiende, como
    // la web (francés, alemán o italiano, inglés; lo demás, español).
    var L = TEXTOS[lang] || TEXTOS[/^(fr|de|it)$/.test(lang) ? 'en' : 'es'];
    var T = { t: enlace ? L.te : L.t, ab: enlace ? L.abe : L.ab, des: L.des, pronto: L.pronto, x: L.x };
    var aqui = location.href.split('#')[0];
    var deLaApp = DE_LA_APP.test(ruta + '/');
    var accion = '';
    if (android) {
      var vuelta = publica ? 'https://play.google.com/store/apps/details?id=app.klendar' : aqui + '#sin-app';
      accion = (deLaApp ? 'intent://klendar.app' + ruta + '#Intent;scheme=https' : 'intent://auth-callback/#Intent;scheme=app.klendar')
        + ';package=app.klendar;S.browser_fallback_url=' + encodeURIComponent(vuelta) + ';end';
    } else if (publica) accion = 'https://apps.apple.com/app/klendar/id6825686729';
    var est = document.createElement('style');
    est.textContent = '.barra-app{display:flex;align-items:center;gap:10px;margin:0 auto;padding:6px 12px 6px 16px;max-width:1100px;font-size:14px;font-weight:600;color:var(--ink,#0a0a0a);border-bottom:1px solid var(--glass-border,rgba(0,0,0,.08))}'
      + '.barra-app.es-enlace{margin:8px 16px 0;border:1px solid var(--glass-border,rgba(0,0,0,.08));border-radius:16px;background:var(--glass,rgba(255,255,255,.6))}'
      + '.barra-app .ba-t{flex:1;min-width:0}'
      + '.barra-app .ba-b{flex:none;display:inline-flex;align-items:center;min-height:36px;padding:6px 14px;border-radius:999px;background:var(--ink,#0a0a0a);color:var(--surface,#fff);text-decoration:none;font-weight:700}'
      + '.barra-app .ba-x{flex:none;display:inline-grid;place-items:center;width:44px;height:44px;margin:-4px -8px -4px 0;border:0;background:none;color:inherit;font-size:22px;line-height:1;cursor:pointer}'
      + '.barra-app [hidden]{display:none!important}';
    document.head.appendChild(est);
    var b = document.createElement('div');
    b.className = 'barra-app' + (enlace ? ' es-enlace' : '');
    b.setAttribute('role', 'region');
    b.setAttribute('aria-label', 'Klendar app');
    b.innerHTML = '<span class="ba-t"></span><a class="ba-b" hidden></a><button type="button" class="ba-x"><span aria-hidden="true">×</span></button>';
    var tx = b.querySelector('.ba-t');
    var bt = b.querySelector('.ba-b');
    b.querySelector('.ba-x').setAttribute('aria-label', T.x);
    function pon() {
      var sinApp = !accion || (location.hash === '#sin-app' && !publica);
      tx.textContent = sinApp ? T.pronto : T.t;
      bt.hidden = sinApp;
      if (!sinApp) { bt.textContent = android ? T.ab : T.des; bt.href = accion; }
    }
    pon();
    addEventListener('hashchange', pon);
    b.querySelector('.ba-x').onclick = function () {
      b.remove();
      try { localStorage.setItem('klendar.barraApp', String(Date.now())); } catch (e) { /* sin almacenamiento */ }
    };
    yo.parentNode.insertBefore(b, yo.nextSibling);
  }
  try { barraApp(); } catch (e) { /* nunca rompe la cabecera */ }
})();
