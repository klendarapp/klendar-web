// Los idiomas nuevos de la web pública (§4zzz-web8): con assets/web-idioma.js, su diccionario; sin él, español o inglés, como siempre.
globalThis.KLW = globalThis.KLW || { t: (en, es, ing, v) => (globalThis.KL_WEB ? globalThis.KL_WEB.t(en, es, ing, v) : String(en ? ing : es).replace(/\{(\d+)\}/g, (m, k) => (v && v[k] !== undefined ? v[k] : m))), r: (en, es, ing) => (globalThis.KL_WEB ? globalThis.KL_WEB.r(en, es, ing) : en ? ing : es), o: (en, es, ing) => (globalThis.KL_WEB ? globalThis.KL_WEB.o(en, es, ing) : en ? ing : es) };
/* Las tarjetas de publicación de la web pública (functions/_lib/tarjeta.js),
 * el feed de Descubre y los filtros de Explorar y Descubre.
 *
 * - Galería: todas las fotos y vídeos de cada publicación, como en la app. Se
 *   deslizan de lado; los puntos dicen cuál es y, en el escritorio, hay
 *   flechas.
 * - Vídeo: se reproduce en silencio mientras se ve (solo el que está a la
 *   vista en su galería), como en Descubre de la app. Nunca con «reducir
 *   movimiento» ni con ahorro de datos (o una conexión lenta): ahí se queda la
 *   foto de portada con el botón de reproducir. El altavoz le pone el sonido y
 *   se recuerda mientras navegas (esta pestaña, `sessionStorage`), pero al
 *   entrar en una página nada suena hasta que la tocas: el navegador tampoco
 *   lo dejaría. Con sonido, solo suena uno a la vez.
 * - Cuenta atrás: «Quedan 1 h 20 min» en las ofertas en marcha y «Empieza en 3 h» antes (la
 *   página va en caché y una hora escrita en el servidor saldría vieja).
 * - Distancia: si has usado «Cerca de mí» hace poco, cada tarjeta dice a
 *   cuánto está. La posición se queda en este navegador (no se manda a nada).
 * - Descubre: una por pantalla; ↑/↓ (y AvPág/RePág, J/K), los botones de los
 *   lados y la rueda pasan de una a otra; ←/→ mueven la galería. La cabecera
 *   sigue a lo que hay detrás (foto: blanco con velo; el final: el tema). Al
 *   llegar al final de la página se trae la siguiente. El scroll es del
 *   <body> (ver public.css): aquí se fija el alto de una pantalla una vez (y
 *   solo cambia si cambia la ventana de verdad) y se piden ya las fotos de
 *   la tarjeta siguiente para que no lleguen en blanco.
 * - «Ver solo la foto» (Descubre): el botón de cristal de cada tarjeta
 *   esconde el panel, los sellos y (en el móvil) la cabecera y los filtros;
 *   el mismo botón, tocar la foto o Escape los devuelven. Sigue al pasar de
 *   publicación y se quita al salir de la página (también del bfcache).
 * - Ficha: la misma galería en grande; tocar una pieza (o «Ver a pantalla
 *   completa») abre el visor, como en la app. Las miniaturas de la carta, las
 *   novedades y las reseñas también lo abren.
 * - Filtros: los desplegables y la hoja se cierran al pulsar fuera o con
 *   Escape, y solo hay uno abierto a la vez; «Cerca de mí» y «Estoy aquí»
 *   piden la ubicación (solo al pulsarlos; con el permiso ya dado, Explorar y
 *   Descubre sin zona la usan solos, sin pedirla); los enlaces de la propia página
 *   no se pisan con los filtros guardados (ver `guardaFiltros` en
 *   functions/_lib/explore.js).
 */
(function () {
  'use strict';
  var EN = (document.documentElement.lang === 'en' || Boolean(globalThis.KL_WEB));
  var LOC = globalThis.KL_WEB ? globalThis.KL_WEB.locale : EN ? 'en-GB' : 'es-ES';
  var feed = document.getElementById('feed');
  // El ancho de la barra de desplazamiento que ocupa sitio (Windows, Linux):
  // `--sb`, en <html>. Lo fijo (la cabecera del móvil, la fila de filtros y
  // las flechas de Descubre) se mide en la ventana y lo demás en el sitio que
  // deja la barra (`scrollbar-gutter: stable`): sin restarla, la tarjeta
  // quedaba 7,5 px a la izquierda de la fila y, en una ventana estrecha, la
  // cabecera de Descubre medía 15 px más que en Explorar y ☰ saltaba al
  // cambiar de pestaña (16ea4bb; revisión del 9-11). En Descubre hace scroll
  // el <body> (su barra es la suya); en las demás, el documento. Con barras
  // que flotan (móvil, macOS), 0.
  function anchoBarra() {
    var b = document.body;
    var sb = document.body && b.classList.contains('pagina-feed') ? b.offsetWidth - b.clientWidth
      // (Con `scrollbar-gutter`, Chromium da a <html> un `clientWidth` con la barra: se mide su caja.)
      : window.innerWidth - Math.min(document.documentElement.clientWidth, document.documentElement.getBoundingClientRect().width);
    sb = Math.max(0, Math.min(40, Math.round(sb)));
    if (document.documentElement.style.getPropertyValue('--sb') === sb + 'px') return;
    document.documentElement.style.setProperty('--sb', sb + 'px');
    // La cabecera fija de Descubre ha encogido: ¿le sigue cabiendo el logo
    // entero? (assets/cabecera-yo.js lo mira al cargar, con la de antes.) En
    // el fotograma siguiente: con «Reducir movimiento» todo cambia con una
    // transición de 0,01 ms (site.css) y, medida ya, la cabecera aún es la de antes.
    var raf = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
    raf(function () { raf(function () { if (window.KL_YO && window.KL_YO.justa) window.KL_YO.justa(); }); });
  }
  anchoBarra();
  window.addEventListener('resize', anchoBarra);
  // Descubre: volver a la primera o, ya en ella, traer la lista otra vez
  // (lo pone el feed, abajo).
  var subeORecarga = null;

  // ── Movimiento, datos y sonido ─────────────────────────────────────────
  var quieto = window.matchMedia('(prefers-reduced-motion: reduce)');
  // La aguja del logo gira mientras se trae la lista otra vez (con
  // «Reducir movimiento», quieta).
  var giraAguja = function () {
    var ag = document.querySelector('header.top .brand .simbolo-aguja');
    if (!ag || quieto.matches || !ag.animate) return function () {};
    ag.style.transformOrigin = '32px 32px';
    var giro = ag.animate([{ transform: 'rotate(0turn)' }, { transform: 'rotate(1turn)' }], { duration: 1000, iterations: Infinity });
    // Al acabar, termina la vuelta que lleva (frena en las 12).
    return function () {
      giro.effect.updateTiming({ iterations: Math.max(1, Math.ceil((giro.currentTime || 0) / 1000)) });
      giro.finished.then(function () { giro.cancel(); }, function () {});
    };
  };
  function ahorro() {
    var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    return Boolean(c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || '')));
  }
  function puedeMoverse() { return !quieto.matches && !ahorro(); }
  function suave() { return quieto.matches ? 'auto' : 'smooth'; }

  var tocado = false; // ¿ha tocado algo la persona en esta página?
  function activada() {
    return tocado || Boolean(navigator.userActivation && navigator.userActivation.hasBeenActive);
  }
  ['pointerdown', 'keydown'].forEach(function (t) {
    document.addEventListener(t, function () { tocado = true; }, { capture: true, passive: true });
  });
  function sonidoGuardado() {
    try { return sessionStorage.getItem('klendar.sonido') === '1'; } catch (e) { return false; }
  }
  function guardaSonido(on) {
    try { if (on) sessionStorage.setItem('klendar.sonido', '1'); else sessionStorage.removeItem('klendar.sonido'); } catch (e) { /* nada */ }
  }

  // ── Vídeos ─────────────────────────────────────────────────────────────
  var videos = [];
  var aLaVista = new Set();
  var visor = null; // el visor a pantalla completa, si está abierto
  function carga(v) {
    if (!v.getAttribute('src')) v.setAttribute('src', v.getAttribute('data-src'));
  }
  function galeriaDe(el) { return el.closest ? el.closest('.tj-galeria') : null; }
  function indice(g) {
    var pista = g.querySelector('.tj-pista');
    return Math.max(0, Math.min(pista.children.length - 1, Math.round(pista.scrollLeft / Math.max(1, pista.clientWidth))));
  }
  function esLaActual(v) {
    var g = galeriaDe(v);
    if (!g) return true;
    return g.querySelector('.tj-pista').children[indice(g)] === v.closest('.tj-pieza');
  }
  function callaLosDemas(v) {
    videos.forEach(function (o) { if (o !== v && !o.muted) o.muted = true; });
  }
  function reproduce(v, aMano) {
    carga(v);
    var conSonido = sonidoGuardado() && (aMano || activada());
    v.muted = !conSonido;
    if (conSonido) callaLosDemas(v);
    var p = v.play();
    if (p && p.catch) {
      p.catch(function () {
        // El navegador no deja con sonido: en silencio; si tampoco, la portada.
        if (!v.muted) { v.muted = true; v.play().catch(function () { /* la portada */ }); }
      });
    }
  }
  function decide(v) {
    // Con el visor abierto, solo se mueve lo que hay dentro de él.
    var tapado = visor && !visor.contains(v);
    if (!tapado && aLaVista.has(v) && esLaActual(v) && puedeMoverse()) reproduce(v, false);
    else if (!v.paused) v.pause();
  }
  var mira = 'IntersectionObserver' in window ? new IntersectionObserver(function (entradas) {
    entradas.forEach(function (e) {
      if (e.isIntersecting && e.intersectionRatio >= 0.6) aLaVista.add(e.target); else aLaVista.delete(e.target);
      decide(e.target);
    });
  }, { threshold: [0, 0.6] }) : null;
  if (quieto.addEventListener) quieto.addEventListener('change', function () { videos.forEach(decide); });

  // ── Galería ────────────────────────────────────────────────────────────
  function pintaGaleria(g) {
    var pista = g.querySelector('.tj-pista');
    var n = pista.children.length;
    var i = indice(g);
    g.querySelectorAll('.tj-puntos i').forEach(function (p, k) { p.classList.toggle('on', k === i); });
    var ant = g.querySelector('.tj-ant');
    var sig = g.querySelector('.tj-sig');
    if (ant) ant.classList.toggle('fuera', i <= 0);
    if (sig) sig.classList.toggle('fuera', i >= n - 1);
    var pieza = pista.children[i];
    var v = pieza && pieza.querySelector('video');
    var son = g.querySelector('.tj-sonido');
    var play = g.querySelector('.tj-play');
    if (son) son.hidden = !v;
    if (play) play.hidden = !v || !v.paused || puedeMoverse();
    g.querySelectorAll('video').forEach(decide);
    // «Foto 2 de 3» para el lector de pantalla (solo al cambiar) y, en el
    // visor, «2 / 3» en la barra.
    if (g.dataset.i !== String(i)) {
      var primeraVez = g.dataset.i == null;
      g.dataset.i = String(i);
      var txt = nombrePieza(Boolean(v), i + 1, n);
      var estado = g.querySelector('.tj-estado');
      if (estado && !primeraVez) estado.textContent = txt;
      // «Denunciar» de la pieza que se ve (los medios de una reseña).
      var den = g.closest('.visor') && g.closest('.visor').querySelector('.visor-denuncia');
      if (den) {
        var dd = pieza && pieza.getAttribute('data-denuncia');
        den.hidden = !dd;
        if (dd) den.setAttribute('href', dd);
      }
      var barra = g.closest('.visor') && g.closest('.visor').querySelector('.visor-n');
      if (barra) {
        barra.firstElementChild.textContent = (i + 1) + ' / ' + n;
        if (!primeraVez) barra.lastElementChild.textContent = txt;
      }
    }
  }
  // Los textos, de assets/tarjeta.js (cargado donde hay ficha o visor).
  function nombrePieza(video, i, n) {
    var KT = window.KlendarTarjeta;
    return KT ? KT.nombrePieza(video, i, n, EN ? 'en' : 'es') : '';
  }
  function mueve(g, d) {
    var pista = g.querySelector('.tj-pista');
    pista.scrollTo({ left: (indice(g) + d) * pista.clientWidth, behavior: suave() });
  }
  function pintaSonido() {
    var on = sonidoGuardado();
    // El altavoz dice lo que hace al pulsarlo (GLOSARIO, como la app):
    // «Activar sonido» en silencio y «Silenciar» con sonido.
    document.querySelectorAll('.tj-sonido').forEach(function (b) {
      var txt = b.getAttribute(on ? 'data-on' : 'data-off');
      if (txt) { b.setAttribute('aria-label', txt); b.setAttribute('title', txt); }
      b.classList.toggle('on', on);
    });
  }

  // ── Arranque de un trozo de página (al cargar y con cada página nueva del feed) ──
  function iniciar(raiz) {
    raiz.querySelectorAll('video[data-src]').forEach(function (v) {
      if (videos.indexOf(v) >= 0) return;
      videos.push(v);
      // Sin portada: el primer fotograma, para que no quede un rectángulo
      // negro (salvo con ahorro de datos: ahí, la inicial del negocio).
      if (v.controls) carga(v);
      if (!v.getAttribute('poster') && !ahorro()) { v.preload = 'metadata'; carga(v); }
      else if (!v.getAttribute('poster')) {
        var ph = document.createElement('span');
        ph.className = 'tj-ph'; ph.setAttribute('aria-hidden', 'true'); ph.textContent = '▶';
        v.after(ph);
      }
      var g = galeriaDe(v);
      if (g) {
        v.addEventListener('play', function () { pintaGaleria(g); });
        v.addEventListener('pause', function () { pintaGaleria(g); });
      }
      if (mira) mira.observe(v);
    });
    raiz.querySelectorAll('.tj-galeria').forEach(function (g) {
      if (g.dataset.lista) return;
      g.dataset.lista = '1';
      g.querySelectorAll('.tj-flecha, .tj-ampliar').forEach(function (b) { b.hidden = false; });
      var pista = g.querySelector('.tj-pista');
      var t = null;
      pista.addEventListener('scroll', function () {
        clearTimeout(t);
        t = setTimeout(function () { pintaGaleria(g); }, 60);
      }, { passive: true });
      pintaGaleria(g);
    });
    // Miniaturas de vídeo (reseñas, novedades): el primer fotograma, solo al
    // acercarse y nunca con ahorro de datos (ahí, el triángulo sobre gris).
    raiz.querySelectorAll('video[data-mini]').forEach(function (v) {
      if (ahorro()) return;
      if (cercaMini) cercaMini.observe(v); else v.src = v.getAttribute('data-mini');
    });
    pintaSonido();
    relojes = Array.prototype.slice.call(document.querySelectorAll('.tj-cuando[data-fin]'));
    tic();
    distancias(raiz);
  }

  document.addEventListener('click', function (e) {
    var t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    var flecha = t.closest('[data-galeria]');
    if (flecha) { e.preventDefault(); mueve(flecha.closest('.tj-galeria'), Number(flecha.getAttribute('data-galeria'))); return; }
    var son = t.closest('.tj-sonido');
    if (son) {
      e.preventDefault();
      var on = !sonidoGuardado();
      guardaSonido(on);
      pintaSonido();
      var g = son.closest('.tj-galeria');
      var v = g && g.querySelector('.tj-pista').children[indice(g)].querySelector('video');
      if (v) {
        v.muted = !on;
        if (on) { callaLosDemas(v); if (v.paused) reproduce(v, true); }
      }
      return;
    }
    var play = t.closest('.tj-play');
    if (play) {
      e.preventDefault();
      var gp = play.closest('.tj-galeria');
      var vp = gp.querySelector('.tj-pista').children[indice(gp)].querySelector('video');
      if (vp) reproduce(vp, true);
      return;
    }
    if (t.closest('[data-visor-cierra]')) { e.preventDefault(); cierraVisor(); return; }
    // En el visor, tocar el vídeo lo para o lo sigue.
    var vv = visor && t.closest('.visor video');
    if (vv) { e.preventDefault(); if (vv.paused) reproduce(vv, true); else vv.pause(); return; }
    var abre = t.closest('[data-visor-abre]');
    if (abre) {
      var ga = abre.closest('.tj-galeria');
      var actualA = ga && ga.querySelector('.tj-pista').children[indice(ga)];
      if (actualA && abreVisor(actualA.getAttribute('data-visor'), Number(actualA.getAttribute('data-visor-i')) || 0, abre)) e.preventDefault();
      return;
    }
    var pieza = t.closest('a[data-visor]');
    if (pieza && !e.shiftKey && !e.metaKey && !e.ctrlKey && e.button === 0
      && abreVisor(pieza.getAttribute('data-visor'), Number(pieza.getAttribute('data-visor-i')) || 0, pieza)) e.preventDefault();
  });

  // ── El buscador: el ejemplo va cambiando («Prueba: «Terraza»»…) ─────────
  // Con las categorías de la propia página (las de ¿Qué?), cada 3 s y con un
  // fundido; se para al escribir. Con «Reducir movimiento», el de siempre.
  (function () {
    var q = document.querySelector('input[type=search][name=q], input[name=q]');
    var nombres = Array.prototype.map.call(document.querySelectorAll('input[name=categoria] + span'), function (s) { return s.textContent.trim(); })
      .filter(Boolean);
    if (!q || !nombres.length || quieto.matches) return;
    var base = q.getAttribute('placeholder') || '';
    var i = 0;
    setInterval(function () {
      if (q.value || document.activeElement === q && q.value) return;
      q.classList.add('mov-ph-sale');
      setTimeout(function () {
        q.setAttribute('placeholder', i++ % (nombres.length + 1) === nombres.length ? base
          : KLW.t(EN, 'Prueba: «{0}»', 'Try: “{0}”', [nombres[(i - 1) % nombres.length]]));
        q.classList.remove('mov-ph-sale');
      }, 150);
    }, 3000);
  })();

  // ── Cuenta atrás de las ofertas ──────────────────────────────────
  var relojes = [];
  var reloj = null;
  function dur(ms) {
    var m = Math.floor(ms / 60000);
    if (m >= 1440) return Math.floor(m / 1440) + ' d';
    if (m >= 60) return Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
    return Math.max(1, m) + ' min';
  }
  // Las cifras que cambian giran como un rodillo (como la app); la primera
  // vez y con «Reducir movimiento», el texto tal cual.
  function rodillo(el, nuevo, primera) {
    var viejo = el.textContent;
    if (viejo === nuevo) return;
    if (primera || quieto.matches || viejo.length !== nuevo.length) { el.textContent = nuevo; return; }
    var html = '';
    for (var i = 0; i < nuevo.length; i++) {
      var c = nuevo.charAt(i);
      var e = c === '&' ? '&amp;' : c === '<' ? '&lt;' : c;
      html += /[0-9]/.test(c) && c !== viejo.charAt(i) ? '<span class="rod">' + e + '</span>' : e;
    }
    el.innerHTML = html;
  }
  function tic() {
    clearTimeout(reloj);
    var n = Date.now();
    // La próxima vez: cada 30 s y justo cuando algo empieza o acaba (antes,
    // «Quedan 1 min» y «Conseguir el código» hasta 30 s después de acabar).
    var prox = 30000;
    var cerca = function (t) { if (t > n && t - n + 50 < prox) prox = t - n + 50; };
    relojes.forEach(function (el) {
      var ini = Date.parse(el.getAttribute('data-ini')) || 0;
      var fin = Date.parse(el.getAttribute('data-fin'));
      cerca(ini); cerca(fin);
      var txt = el.querySelector('span');
      if (!txt || !fin) return;
      var primera = !el.hasAttribute('data-original');
      if (primera) el.setAttribute('data-original', txt.textContent);
      if (n >= fin) { txt.textContent = KLW.t(EN, 'Terminada', 'Ended'); el.classList.remove('ahora'); el.classList.add('fin'); }
      else if (n >= ini) {
        rodillo(txt, KLW.t(EN, 'Quedan {0}', '{0} left', [dur(fin - n)]), primera); el.classList.add('ahora');
        // La urgencia, con la negrita (como la app): menos de 60 min, menos de 15.
        el.classList.toggle('pronto', fin - n < 3600e3);
        el.classList.toggle('urgente', fin - n < 900e3);
      }
      // Antes de empezar, «Empieza en 3 h» (como la app).
      else if (ini) { rodillo(txt, KLW.t(EN, 'Empieza en {0}', 'Starts in {0}', [dur(ini - n)]), primera); }
    });
    // El botón de la tarjeta: «Conseguir el código» mientras se puede.
    document.querySelectorAll('.tj-cta[data-cta-fin]').forEach(function (b) {
      var i = Date.parse(b.getAttribute('data-cta-ini')) || 0;
      var f = Date.parse(b.getAttribute('data-cta-fin'));
      cerca(i); cerca(f);
      var t = b.querySelector('span');
      if (t) t.textContent = n >= i && n < f ? b.getAttribute('data-si') : b.getAttribute('data-no');
    });
    if (relojes.length) reloj = setTimeout(tic, Math.max(1000, prox));
  }

  // ── Distancia, si sabemos dónde estás ──────────────────────────────────
  var aqui = null;
  try {
    var gg = JSON.parse(localStorage.getItem('klendar.cerca') || 'null');
    if (gg && Date.now() - gg.t < 6 * 3600e3 && isFinite(gg.lat) && isFinite(gg.lng)) aqui = gg;
    // Pasadas las 6 horas ya no sirve: se borra (es tu posición; nada de
    // guardarla más de lo necesario).
    else if (gg) localStorage.removeItem('klendar.cerca');
  } catch (e) { /* sin almacenamiento */ }
  function metros(a, b, c, d) {
    var r = Math.PI / 180, x = Math.sin((c - a) * r / 2), y = Math.sin((d - b) * r / 2);
    var h = x * x + Math.cos(a * r) * Math.cos(c * r) * y * y;
    return 12742000 * Math.asin(Math.sqrt(h));
  }
  function fmtDist(m) {
    if (m < 1000) return Math.max(10, Math.round(m / 10) * 10) + ' m';
    var km = m < 10000 ? Math.round(m / 100) / 10 : Math.round(m / 1000);
    return km.toLocaleString(LOC) + ' km';
  }
  function distancias(raiz) {
    if (!aqui) return;
    // El trozo mismo también (una tarjeta nueva del feed es su propia raíz).
    var l = Array.prototype.slice.call(raiz.querySelectorAll('[data-lat][data-lng]'));
    if (raiz.matches && raiz.matches('[data-lat][data-lng]')) l.unshift(raiz);
    l.forEach(function (el) {
      var m = metros(aqui.lat, aqui.lng, +el.getAttribute('data-lat'), +el.getAttribute('data-lng'));
      if (lejos(el, m)) { el.remove(); return; }
      if (isFinite(m)) el.setAttribute('data-m', String(Math.round(m)));
      var hueco = el.querySelector('.tj-dist') || (el.classList.contains('dist') ? el : null);
      if (!hueco || hueco.textContent.trim()) return;
      if (!isFinite(m) || m > 300000) return;
      hueco.textContent = (el.matches('.tj-fila, .sitio-fila') || hueco.hasAttribute('data-sep') ? ' · ' : '') + fmtDist(m);
      hueco.hidden = false;
    });
  }

  // ── «Cerca de mí» en su celda: el radio y el orden, exactos ─────────────
  // La dirección lleva la celda en la que estás (assets/celda.js, unos 5 km)
  // y la página viene de la caché del borde pintada desde su centro, con el
  // radio más media diagonal de celda (`klCelda`, functions/_lib/explore.js).
  // Aquí, con tu punto (que no sale de este navegador): fuera lo que queda
  // más lejos de lo elegido, «Más cerca» por tu distancia, la lista otra vez
  // llena con lo de las páginas siguientes y los números del calendario y de
  // «Ver N resultados». Sin tu punto, o si es de otra celda (un enlace que
  // te han pasado), la página tal cual.
  var CELDA = null;
  try { var ce = document.getElementById('klCelda'); if (ce) CELDA = JSON.parse(ce.textContent || 'null'); } catch (e) { CELDA = null; }
  var KCe = window.KlendarCelda;
  var exacta = Boolean(CELDA && aqui && KCe && KCe.de(aqui.lat, aqui.lng) === CELDA.c);
  // Una búsqueda (`todo`) es de cualquier distancia: se ordena con tu punto,
  // pero no se quita nada (grupo 6 a, Iván, 3-12).
  var RADIO = exacta && !CELDA.todo ? Number(CELDA.km) * 1000 : Infinity;
  var RESULTADO = '.tj, .sitio-fila';
  /** ¿Es un resultado de la lista y queda más lejos de lo elegido? (En el
   * mapa manda lo que se ve; «Quizá te interese» es de más lejos a propósito.) */
  function lejos(el, m) {
    if (!exacta || CELDA.vista === 'map' || !isFinite(m) || m <= RADIO) return false;
    return el.matches(RESULTADO) && !el.closest('.fin, .vacio, .feed-fin, .seccion-negocios, [data-celda-vacio]');
  }
  window.KlendarCeldaExacta = exacta ? {
    /** Cuántos de [pts] ([[lat, lng], …]) quedan a [km] de tu punto. */
    cuenta: function (pts, km) { return KCe.cuenta(pts, aqui, km || CELDA.km); },
    /** Lo de [lista] que queda dentro (lo de fuera se quita). */
    filtra: function (lista) {
      return lista.filter(function (el) {
        if (!el.matches || !el.matches(RESULTADO) || !el.hasAttribute('data-lat')) return true;
        return !lejos(el, metros(aqui.lat, aqui.lng, +el.getAttribute('data-lat'), +el.getAttribute('data-lng')));
      });
    },
  } : null;
  // Antes de nada (el feed de Descubre cuenta sus tarjetas al empezar).
  if (exacta && CELDA.vista !== 'map') distancias(document);

  /** La lista de resultados de la página (no la de «Quizá te interese»). */
  function cajaResultados(doc) {
    var l = doc.querySelectorAll('#dia .tj-filas, .sitios-lista, .tjs');
    for (var i = 0; i < l.length; i++) if (!l[i].closest('.fin, .vacio, [data-celda-vacio]')) return l[i];
    return null;
  }
  function ordena(caja) {
    if (!caja || CELDA.orden !== 'nearest') return;
    var l = Array.prototype.slice.call(caja.children).filter(function (el) { return el.matches(RESULTADO); });
    l.map(function (el, i) { return { el: el, i: i, m: Number(el.getAttribute('data-m')) }; })
      .sort(function (a, b) { return (isFinite(a.m) ? a.m : 1e12) - (isFinite(b.m) ? b.m : 1e12) || a.i - b.i; })
      .forEach(function (x) { caja.appendChild(x.el); });
  }
  /** Sin nada dentro: la pantalla vacía de siempre (viene oculta). */
  function vacia(caja) {
    var v = document.querySelector('[data-celda-vacio]');
    if (!v) return;
    v.hidden = false;
    if (caja) caja.hidden = true;
    document.querySelectorAll('nav.pager, section.fin, .sitios-fin, .resumen, .resumen-orden, .fin-h').forEach(function (x) {
      if (!x.closest('[data-celda-vacio]')) x.hidden = true;
    });
    document.querySelectorAll('.cal-lista-cab .cal-n').forEach(function (x) { x.hidden = true; });
  }
  /** Lo de las páginas siguientes hasta tener una página llena (24), como
   * si la lista fuera la de tu punto. */
  function rellena(caja, vueltas) {
    var pager = document.querySelector('nav.pager');
    var sig = pager && pager.querySelector('a[rel="next"]');
    var hay = caja.querySelectorAll(RESULTADO).length;
    if (!sig || hay >= 24 || vueltas > 6 || document.querySelector('[data-vistos]')) {
      ordena(caja);
      if (!hay && !sig) vacia(caja);
      return;
    }
    caja.setAttribute('aria-busy', 'true');
    fetch(sig.href, { credentials: 'same-origin' }).then(function (r) { return r.text(); }).then(function (txt) {
      var doc = new DOMParser().parseFromString(txt, 'text/html');
      var otra = cajaResultados(doc);
      var nuevos = otra ? Array.prototype.slice.call(otra.children).filter(function (el) { return el.matches(RESULTADO); }) : [];
      nuevos.forEach(function (el) {
        var n = document.importNode(el, true);
        caja.appendChild(n);
        iniciar(n);
      });
      var sigOtra = doc.querySelector('nav.pager a[rel="next"]');
      if (sigOtra) sig.setAttribute('href', sigOtra.getAttribute('href'));
      else {
        sig.remove();
        // El final de la lista («Has visto todo…»), el de la última página.
        var fin = doc.querySelector('section.fin, section.sitios-fin');
        var ya = Array.prototype.some.call(document.querySelectorAll('section.fin, section.sitios-fin'), function (x) { return !x.closest('[data-celda-vacio]'); });
        if (fin && !ya) pager.insertAdjacentElement('afterend', document.importNode(fin, true));
      }
      caja.removeAttribute('aria-busy');
      rellena(caja, vueltas + 1);
    }).catch(function () { caja.removeAttribute('aria-busy'); ordena(caja); });
  }
  /** El calendario: los puntos y los números de cada día, con tu distancia. */
  function calendario() {
    if (!Array.isArray(CELDA.pts)) return;
    var t = CELDA.t || {};
    var por = {};
    CELDA.pts.forEach(function (p) {
      if (metros(aqui.lat, aqui.lng, p[0], p[1]) > RADIO) return;
      var d = por[p[2]] || (por[p[2]] = { n: 0, ev: false, fl: false });
      d.n += 1;
      if (p[3]) d.fl = true; else d.ev = true;
    });
    var plantilla = function (n, cero, uno, varios) { return n === 0 ? cero : n === 1 ? uno : String(varios || '').replace('{n}', n); };
    document.querySelectorAll('a.cal-dia[data-dia]').forEach(function (a) {
      if (a.classList.contains('fuera')) return;
      var d = por[a.getAttribute('data-dia')] || { n: 0 };
      var puntos = a.querySelector('.cal-puntos');
      if (puntos) puntos.remove();
      if (d.n) a.insertAdjacentHTML('beforeend', '<span class="cal-puntos" aria-hidden="true">' + (d.ev ? '<i class="pe"></i>' : '') + (d.fl ? '<i class="pf"></i>' : '') + '</span>');
      a.setAttribute('aria-label', String(plantilla(d.n, t.lab0, t.lab1, t.labN) || '').replace('{d}', a.getAttribute('data-largo') || ''));
    });
    var sel = document.querySelector('a.cal-dia.sel[data-dia]');
    var cab = document.querySelector('.cal-lista-cab .cal-n');
    if (sel && cab) {
      var n = (por[sel.getAttribute('data-dia')] || { n: 0 }).n;
      cab.textContent = plantilla(n, t.dia0, t.dia1, t.diaN);
      cab.hidden = !n;
    }
  }
  function afinaCelda() {
    if (!exacta || CELDA.vista === 'map' || CELDA.vista === 'feed') return;
    if (CELDA.vista === 'calendar') calendario();
    var caja = cajaResultados(document);
    if (caja) rellena(caja, 0);
  }
  // Lo que pone «Cerca de mí» lo recuerda aquí (Explorar y Descubre).
  window.KL_CERCA = function (lat, lng) {
    try { localStorage.setItem('klendar.cerca', JSON.stringify({ lat: lat, lng: lng, t: Date.now() })); } catch (e) { /* nada */ }
  };

  // En la dirección, la posición de «Cerca de mí» va con 3 decimales (unos
  // 100 m), nunca más precisa: la distancia de cada tarjeta se calcula aquí
  // con la de `klendar.cerca`. Un enlace de antes con más decimales se
  // redondea también en la barra de direcciones (el servidor ya lo redondea
  // al leerlo).
  function posUrl(x) { return (Math.round(x * 1000) / 1000).toFixed(3); }
  (function () {
    try {
      var u = new URL(location.href), cambia = false;
      ['lat', 'lng'].forEach(function (k) {
        var v = u.searchParams.get(k), n = parseFloat(v);
        if (v && isFinite(n) && /\.\d{4,}/.test(v)) { u.searchParams.set(k, posUrl(n)); cambia = true; }
      });
      if (cambia) history.replaceState(history.state, '', u.toString());
    } catch (e) { /* nada */ }
  })();

  // ── Visor a pantalla completa (como `showPhotoViewer` en la app) ───────
  // Lo abren las piezas de la galería de una ficha, su botón «Ver a pantalla
  // completa» y las miniaturas (`[data-visor]`: carta, novedades, reseñas).
  // Es un <dialog> modal: el foco entra en «Cerrar», lo de detrás queda
  // inerte, Escape lo cierra y el foco vuelve a donde estaba. ←/→ pasan de
  // pieza, y en el móvil se desliza (de lado) o se cierra arrastrando hacia
  // abajo. Lo pinta `assets/tarjeta.js` (la misma galería, entera y en negro).
  function piezasDe(grupo) {
    var urls = [];
    document.querySelectorAll('[data-visor]').forEach(function (a) {
      if (a.getAttribute('data-visor') !== grupo || (visor && visor.contains(a))) return;
      var i = Number(a.getAttribute('data-visor-i')) || 0;
      // El tipo y la portada, si la miniatura los sabe (los medios de una
      // reseña); si no, el tipo sale de la extensión.
      if (!urls[i]) {
        urls[i] = {
          url: a.getAttribute('href'),
          video: a.hasAttribute('data-visor-video') ? true : null,
          poster: a.getAttribute('data-visor-poster') || null,
          denuncia: a.getAttribute('data-visor-denuncia') || null,
        };
      }
    });
    return urls.filter(Boolean);
  }
  var deDonde = null; // { foco, galeria }
  function abreVisor(grupo, i, desde) {
    var KT = window.KlendarTarjeta;
    var urls = piezasDe(grupo);
    if (!KT || !urls.length || visor) return false;
    var tmp = document.createElement('div');
    tmp.innerHTML = KT.visor(urls, { lang: EN ? 'en' : 'es', i: i });
    visor = tmp.firstElementChild;
    if (typeof visor.showModal !== 'function') { visor = null; return false; }
    var g = desde && desde.closest('.tj-galeria');
    deDonde = { foco: g ? g.querySelector('.tj-ampliar') : desde, galeria: g };
    document.body.appendChild(visor);
    document.documentElement.classList.add('con-visor');
    visor.addEventListener('cancel', function (e) { e.preventDefault(); cierraVisor(); });
    visor.showModal();
    var pista = visor.querySelector('.tj-pista');
    pista.scrollLeft = i * pista.clientWidth;
    videos.forEach(decide); // lo de detrás se para
    iniciar(visor);
    arrastre(visor);
    return true;
  }
  function cierraVisor() {
    if (!visor) return;
    var g = visor.querySelector('.tj-galeria');
    var i = g ? indice(g) : 0;
    visor.querySelectorAll('video').forEach(function (v) {
      v.pause(); v.removeAttribute('src'); v.load();
      if (mira) mira.unobserve(v);
      aLaVista.delete(v);
    });
    videos = videos.filter(function (v) { return !visor.contains(v); });
    visor.close();
    visor.remove();
    visor = null;
    document.documentElement.classList.remove('con-visor');
    var d = deDonde || {};
    deDonde = null;
    // La galería de la ficha se queda en la pieza que se estaba viendo.
    if (d.galeria) {
      var p = d.galeria.querySelector('.tj-pista');
      p.scrollLeft = i * p.clientWidth;
      pintaGaleria(d.galeria);
    }
    videos.forEach(decide);
    if (d.foco && d.foco.isConnected) d.foco.focus({ preventScroll: true });
  }
  // Arrastrar hacia abajo cierra (con el dedo; de lado, la galería).
  function arrastre(el) {
    var x0 = 0, y0 = 0, dy = 0, eje = '';
    var g = el.querySelector('.tj-galeria');
    el.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) { eje = 'no'; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dy = 0; eje = '';
    }, { passive: true });
    el.addEventListener('touchmove', function (e) {
      if (eje === 'no' || e.touches.length !== 1) return;
      var mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
      if (!eje && Math.abs(mx) + Math.abs(my) > 10) eje = Math.abs(my) > Math.abs(mx) ? 'y' : 'x';
      if (eje !== 'y') return;
      dy = Math.max(0, my);
      g.style.transform = 'translateY(' + dy + 'px)';
      el.style.backgroundColor = 'rgba(0,0,0,' + Math.max(0.3, 1 - dy / 400) + ')';
    }, { passive: true });
    el.addEventListener('touchend', function () {
      if (eje === 'y' && dy > 120) { cierraVisor(); return; }
      g.style.transform = ''; el.style.backgroundColor = '';
      eje = '';
    }, { passive: true });
  }
  // ←/→: en el visor, y en la galería de una ficha si tiene el foco.
  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    var t = e.target instanceof Element ? e.target : null;
    if (t && t.closest('input, textarea, select, [contenteditable]')) return;
    var g = visor ? visor.querySelector('.tj-galeria') : t && t.closest('.tj-galeria--ficha');
    if (!g || !g.querySelector('.tj-flecha')) return;
    e.preventDefault();
    mueve(g, e.key === 'ArrowRight' ? 1 : -1);
  });
  var cercaMini = 'IntersectionObserver' in window ? new IntersectionObserver(function (entradas) {
    entradas.forEach(function (e) {
      if (!e.isIntersecting) return;
      cercaMini.unobserve(e.target);
      e.target.preload = 'metadata';
      e.target.src = e.target.getAttribute('data-mini');
    });
  }, { rootMargin: '300px' }) : null;

  // ── Filtros: lo de la propia página no se pisa con lo guardado ─────────
  function marcaPropia() { try { sessionStorage.setItem('klendar.filtros.sin', '1'); } catch (e) { /* nada */ } }
  document.addEventListener('click', function (e) {
    var a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    // «Volver a cerca de mí» (la visita de «Más planes en …») sí recupera lo
    // guardado: es la zona de siempre.
    if (!a || a.hasAttribute('data-visita-volver')) return;
    try {
      var u = new URL(a.getAttribute('href'), location.href);
      if (u.origin === location.origin && u.pathname === location.pathname && u.search !== location.search) marcaPropia();
    } catch (x) { /* un enlace raro */ }
  }, true);
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (f && f.method && f.method.toLowerCase() === 'get') {
      try { if (new URL(f.action, location.href).pathname === location.pathname) marcaPropia(); } catch (x) { /* nada */ }
    }
  }, true);

  // «Cerca de mí», «Estoy aquí» y «Cercanía»: piden la ubicación y vuelven
  // con ella (y con lo de `data-mas`), sin ciudad ni página.
  var errCerca = document.getElementById('cercaErr');
  // Salen ya en el HTML (sin saltos al cargar); sin ubicación en el
  // navegador, se quitan.
  document.querySelectorAll('[data-cerca]').forEach(function (b) {
    if (!navigator.geolocation) { b.hidden = true; return; }
    b.hidden = false; // los de otras páginas (Partidos) aún vienen ocultos
    b.addEventListener('click', function () {
      navigator.geolocation.getCurrentPosition(function (p) {
        var lat = p.coords.latitude, lng = p.coords.longitude;
        window.KL_CERCA(lat, lng);
        // `data-cerca-a`: los atajos de la lupa van a Descubre (no a esta página).
        var u = new URL(b.getAttribute('data-cerca-a') || location.href, location.href);
        // La celda (unos 5 km; assets/celda.js): tu punto se queda aquí. En
        // Explorar y Descubre y también en Partidos, Grupos y Sorteos (Iván,
        // 25-11; RUNBOOK §4zzz-ubicacion-web2; antes, el punto redondeado).
        var conCelda = KCe && /^\/(en\/)?(explorar|explore|descubre|discover|partidos|matches|grupos|groups|sorteos|giveaways)(\/|$)/.test(u.pathname);
        ['lat', 'lng', 'celda', 'cell'].forEach(function (k) { u.searchParams.delete(k); });
        if (conCelda) u.searchParams.set(/^\/en\//.test(u.pathname) ? 'cell' : 'celda', KCe.de(lat, lng));
        else { u.searchParams.set('lat', posUrl(lat)); u.searchParams.set('lng', posUrl(lng)); }
        ['p', 'ciudad', 'city'].forEach(function (k) { u.searchParams.delete(k); });
        new URLSearchParams(b.getAttribute('data-mas') || '').forEach(function (v, k) { u.searchParams.set(k, v); });
        marcaPropia();
        location.href = u.toString();
      }, function () {
        if (errCerca) { errCerca.textContent = b.getAttribute('data-err'); errCerca.hidden = false; }
      }, { maximumAge: 300000, timeout: 10000 });
    });
  });
  // «Cerca de mí» sola (Iván, 24-11; RUNBOOK §4zzz-ubicacion-web): en Explorar
  // y Descubre sin zona, si el navegador ya dejaba usar la ubicación, la
  // posición la busca desde el principio /assets/filtros-guarda.js (nunca la
  // pide; ahí, cuándo sí y cuándo no) y aquí se vuelve a pedir la página con
  // su celda, como al pulsar «Cerca de mí», sin entrada nueva en el historial.
  // Si mientras tanto se ha tocado algo (¿Dónde?, la edad, pasar), nada.
  var sola = window.KLENDAR_CERCA_SOLA;
  if (sola && KCe) {
    sola.pos.then(function (p) {
      if (!p || sola.tocado() || !isFinite(p.lat) || !isFinite(p.lng)) return;
      window.KL_CERCA(p.lat, p.lng);
      var u = new URL(location.href);
      ['lat', 'lng', 'celda', 'cell', 'p', 'ciudad', 'city'].forEach(function (k) { u.searchParams.delete(k); });
      u.searchParams.set(/^\/en\//.test(u.pathname) ? 'cell' : 'celda', KCe.de(p.lat, p.lng));
      // Con «Buscar» o «Selecciones» abierta (la lupa y ✨ desde otra página), sigue abierta.
      var abierta = document.querySelector('details.hoja-lupa[open], details.hoja-lupa[data-abriendo]');
      if (abierta) u.hash = abierta.id;
      // La página siguiente no recupera lo guardado (y, si saliera sin zona, no vuelve a probar).
      marcaPropia();
      location.replace(u.toString());
    });
  }
  var aviso = document.querySelector('[data-cerca-aviso]');
  // Con la pregunta de la edad a la vista, espera a que se conteste (un solo
  // aviso a la vez; lo enseña el script de la edad).
  if (aviso && !navigator.geolocation) aviso.hidden = true;

  // ¿Dónde?: «Cerca de mí» | «Una ciudad» (sin JavaScript se ven las dos
  // partes, una debajo de otra).
  document.querySelectorAll('.donde-modos').forEach(function (g) {
    var menu = g.parentNode;
    var botones = g.querySelectorAll('[data-donde-modo]');
    function pon(modo) {
      Array.prototype.forEach.call(botones, function (b) {
        var on = b.getAttribute('data-donde-modo') === modo;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      Array.prototype.forEach.call(menu.querySelectorAll('[data-donde-sec]'), function (s) { s.hidden = s.getAttribute('data-donde-sec') !== modo; });
    }
    Array.prototype.forEach.call(botones, function (b) {
      b.hidden = false;
      b.addEventListener('click', function () { pon(b.getAttribute('data-donde-modo')); });
    });
    var actual = g.querySelector('[data-donde-modo].on');
    pon(actual ? actual.getAttribute('data-donde-modo') : 'cerca');
  });

  // ── Desplegables y hoja de filtros ─────────────────────────────────────
  // La lupa y ✨ de la cabecera de Descubre abren su hoja («Buscar»,
  // «Selecciones»); al cerrarla, el foco vuelve al botón. Sin JavaScript
  // son enlaces a Explorar.
  var abridor = null;
  document.addEventListener('click', function (e) {
    var a = e.target instanceof Element ? e.target.closest('[data-abre-hoja]') : null;
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0) return;
    var hoja = document.getElementById(a.getAttribute('data-abre-hoja'));
    if (!(hoja instanceof HTMLDetailsElement)) return;
    e.preventDefault();
    abridor = a;
    hoja.open = true;
  });
  // Desde otra página, ✨ y la lupa traen aquí con `#selecciones` o
  // `#buscar`: se abre esa hoja (y el # se quita, para que al recargar no
  // vuelva a salir).
  (function () {
    var h = location.hash.slice(1);
    var hoja = /^(buscar|selecciones)$/.test(h) && document.getElementById(h);
    if (!(hoja instanceof HTMLDetailsElement)) return;
    try { history.replaceState(history.state, '', location.pathname + location.search); } catch (x) { /* se queda */ }
    abridor = document.querySelector('header.top [data-abre-hoja="' + h + '"]');
    hoja.setAttribute('data-abriendo', '');
    setTimeout(function () { hoja.open = true; hoja.removeAttribute('data-abriendo'); }, 0);
  })();
  // La lupa sin JavaScript lleva a Explorar con la hoja «Buscar» ya abierta
  // (`?buscar=1`, `?search=1`): con él, se quita de la dirección (al recargar
  // no vuelve a salir) y, al cerrarla, el foco va a la lupa de la página.
  (function () {
    var hoja = document.querySelector('details.hoja-lupa[data-abierta]');
    if (!(hoja instanceof HTMLDetailsElement)) return;
    hoja.removeAttribute('data-abierta');
    try {
      var u = new URL(location.href);
      u.searchParams.delete('buscar'); u.searchParams.delete('search');
      history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    } catch (x) { /* se queda */ }
    abridor = document.querySelector('.exp-acciones [data-abre-hoja="' + hoja.id + '"]')
      || document.querySelector('header.top [data-abre-hoja="' + hoja.id + '"]');
  })();
  document.addEventListener('toggle', function (e) {
    var d = e.target;
    if (!(d instanceof HTMLDetailsElement) || !d.classList.contains('hoja-lupa')) return;
    if (abridor) abridor.setAttribute('aria-expanded', String(d.open));
    if (!d.open && abridor) { var a = abridor; abridor = null; setTimeout(function () { a.focus(); }, 0); }
  }, true);
  // «Cambiar filtros» (al final de la lista) abre la hoja.
  document.addEventListener('click', function (e) {
    var a = e.target instanceof Element ? e.target.closest('[data-abre-filtros]') : null;
    var hoja = document.getElementById('filtros');
    if (!a || !hoja) return;
    e.preventDefault();
    hoja.open = true;
  });
  // «Restablecer»: la hoja vuelve a lo de serie sin salir de ella (como la
  // app); sin JavaScript es un enlace.
  document.addEventListener('click', function (e) {
    var a = e.target instanceof Element ? e.target.closest('[data-restablecer]') : null;
    if (!a) return;
    var f = a.closest('form');
    if (!f) return;
    e.preventDefault();
    Array.prototype.forEach.call(f.querySelectorAll('input[type=radio]'), function (r) { r.checked = r.value === ''; });
    // «Según el tiempo» no está en la hoja (va en el menú de orden): el
    // oculto que lo conserva no se toca.
    // «Según el tiempo» y «Tener en cuenta tus gustos» (en ☰ › Ordenar por)
    // son preferencias: se quedan como estén.
    Array.prototype.forEach.call(f.querySelectorAll('input[type=checkbox]'), function (c) { if (!c.hasAttribute('data-no-restablecer')) c.checked = false; });
    f.dispatchEvent(new Event('change'));
  });
  // La hoja manda solo lo que tiene valor (sin `precio=&orden=` en la URL).
  document.querySelectorAll('form.hoja-cuerpo').forEach(function (f) {
    f.addEventListener('submit', function () {
      Array.prototype.forEach.call(f.elements, function (el) {
        if (el.name && !el.value && (el.type !== 'radio' || el.checked)) el.disabled = true;
      });
      // «Según el tiempo» y «Tener en cuenta tus gustos» encendidos son lo de
      // serie: ni la casilla ni su oculto de «apagado» van en la dirección.
      Array.prototype.forEach.call(f.querySelectorAll('input[type=checkbox][data-no-restablecer]'), function (c) {
        if (!c.checked) return;
        Array.prototype.forEach.call(f.querySelectorAll('input[name="' + c.name + '"]'), function (x) { x.disabled = true; });
      });
    });
    // Un número que cambia entra con un fundido corto (Movimiento, site.css).
    function relumbra(el) {
      el.classList.remove('mov-cambia');
      void el.offsetWidth;
      el.classList.add('mov-cambia');
    }
    // «Para quién · 1» en cada bloque y «Ver 24 resultados» al cambiar algo:
    // el número lo da la misma página (`?contar=1`), con lo que lleva marcado.
    var ver = f.querySelector('[data-ver-n]');
    var espera = null;
    var pedido = 0;
    // Al mandar la hoja, la cuenta pendiente ya no hace falta (y no se queda
    // a medias al cambiar de página).
    f.addEventListener('submit', function () { clearTimeout(espera); pedido++; });
    f.addEventListener('change', function () {
      // «Edad de los niños» solo con «Con niños» marcado (y sin él se
      // desmarca: la base no la usaría).
      var edades = f.querySelector('[data-con-ninos]');
      if (edades) {
        var ninos = f.querySelector('[data-ninos]');
        var con = Boolean(ninos && ninos.checked);
        edades.hidden = !con;
        if (!con) Array.prototype.forEach.call(edades.querySelectorAll('input'), function (c) { c.checked = false; });
      }
      // Cada bloque plegado: casillas marcadas y opciones elegidas que no
      // son «Cualquiera» (la edad va con «Con niños», no cuenta aparte).
      Array.prototype.forEach.call(f.querySelectorAll('details.hoja-bloque'), function (b) {
        // Los precios del local cuentan uno aunque se marquen varios (como
        // la app): `data-cuenta-uno`, uno por nombre.
        var uno = {};
        // La casilla de una barra («Precio máximo») cuenta si lleva algo.
        var n = Array.prototype.filter.call(b.querySelectorAll('input:checked, input[data-cuenta-valor]'), function (i) {
          if (i.hasAttribute('data-cuenta-valor')) return i.value !== '';
          if (i.hasAttribute('data-cuenta-uno')) {
            if (uno[i.name]) return false;
            uno[i.name] = true;
          }
          return !i.hasAttribute('data-no-cuenta') && (i.type === 'checkbox' || i.value !== '');
        }).length;
        var el = b.querySelector('[data-bloque-n]');
        if (!el) return;
        var antes = el.hidden ? '' : el.textContent;
        el.hidden = n === 0;
        el.textContent = ' · ' + n;
        if (n && antes !== el.textContent) relumbra(el);
      });
      if (!ver) return;
      clearTimeout(espera);
      espera = setTimeout(function () {
        var qs = new URLSearchParams();
        Array.prototype.forEach.call(f.elements, function (el) {
          if (!el.name || !el.value || el.disabled) return;
          if ((el.type === 'radio' || el.type === 'checkbox') && !el.checked) return;
          qs.append(el.name, el.value);
        });
        qs.set('contar', '1');
        var este = ++pedido;
        fetch((f.getAttribute('action') || location.pathname) + '?' + qs.toString(), { headers: { Accept: 'application/json' } })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (d) {
            if (este !== pedido) return;
            var n = d && typeof d.total === 'number' ? d.total : null;
            // Con la celda, lo que queda a esa distancia de tu punto (lo cuenta este navegador).
            if (n != null && d.pts && window.KlendarCeldaExacta) n = window.KlendarCeldaExacta.cuenta(d.pts, Number(qs.get('km')) || 0);
            var antes = ver.textContent;
            ver.textContent = n == null ? ver.getAttribute('data-sin')
              : n > 100 ? ver.getAttribute('data-muchos')
                : n === 1 ? ver.getAttribute('data-uno') : ver.getAttribute('data-varios').replace('{n}', n);
            if (antes !== ver.textContent) relumbra(ver);
          })
          .catch(function () { if (este === pedido) ver.textContent = ver.getAttribute('data-sin'); });
      }, 350);
    });
  });
  var abiertos = function () { return document.querySelectorAll('details.desplegable[open], details.hoja[open]'); };
  function cierra(excepto) {
    Array.prototype.forEach.call(abiertos(), function (d) { if (d !== excepto) d.open = false; });
  }
  document.addEventListener('toggle', function (e) {
    var d = e.target;
    if (!(d instanceof HTMLDetailsElement) || !d.matches('.desplegable, .hoja')) return;
    if (d.open) {
      cierra(d);
      if (d.classList.contains('hoja')) {
        document.body.classList.add('con-hoja');
        var primero = d.querySelector('.hoja-cuerpo input:checked') || d.querySelector('.hoja-cuerpo input:not([type=hidden])');
        // Si ya se ha tocado algo de la hoja, el foco se queda ahí: quitarlo cortaba lo que se escribía.
        if (primero) setTimeout(function () {
          if (!d.querySelector('.hoja-cuerpo')?.contains(document.activeElement)) primero.focus({ preventScroll: true });
        }, 30);
      }
    } else if (d.classList.contains('hoja')) {
      document.body.classList.remove('con-hoja');
    }
  }, true);
  document.addEventListener('click', function (e) {
    var t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    if (t.closest('[data-cerrar-hoja]')) {
      var h = t.closest('details.hoja');
      if (h) { e.preventDefault(); h.open = false; h.querySelector('summary').focus(); }
      return;
    }
    // Lo que pasa en un diálogo abierto desde la hoja (el selector de
    // categorías va en un <dialog> fuera de ella) no la cierra: al elegir
    // una categoría se vuelve a la hoja, como en la app.
    if (!t.closest('details.desplegable, details.hoja, dialog, [data-abre-hoja]')) cierra(null);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    // Escape en el selector cierra solo el selector.
    if (e.target instanceof Element && e.target.closest('dialog')) return;
    var lista = abiertos();
    if (!lista.length) return;
    var ultimo = lista[lista.length - 1];
    ultimo.open = false;
    var s = ultimo.querySelector('summary');
    if (s) s.focus();
  });

  // ── Descubre: una por pantalla ─────────────────────────────────────────
  if (feed) {
    var fondo = document.querySelector('.feed-fondo');
    var actual = null;
    // También la separación de lo ya visto (`.feed-sep`, /assets/vistos.js).
    var pantallas = function () { return Array.prototype.slice.call(feed.querySelectorAll(':scope > .tj, :scope > .feed-sep, :scope > .feed-fin')); };
    // Lo que hace scroll: el <body> (public.css); sin `:has()`, el documento.
    var rueda = function () {
      var b = document.body;
      return b.classList.contains('pagina-feed') && /(auto|scroll)/.test(getComputedStyle(b).overflowY) ? b : null;
    };
    var caja0 = rueda();
    // El alto de una pantalla: el del <body>, fijado aquí una vez. Solo se
    // vuelve a poner si la ventana cambia de verdad (girar el móvil, otra
    // ventana): el documento no se mueve, así que la barra del navegador no
    // lo cambia a mitad de gesto.
    if (caja0) {
      var altoPuesto = 0;
      var fijaAlto = function () {
        var h = caja0.clientHeight;
        if (!h || Math.abs(h - altoPuesto) < 1) return;
        altoPuesto = h;
        caja0.style.setProperty('--feed-vp', h + 'px');
      };
      fijaAlto();
      if ('ResizeObserver' in window) new ResizeObserver(fijaAlto).observe(caja0);
      else window.addEventListener('resize', fijaAlto, { passive: true });
      caja0.classList.add('feed-listo');
    }
    // Pasado el feed («Más formas de explorar» y el pie), la cabecera vuelve a
    // ser la de siempre y lo de encima de la foto se va.
    var fuera = false;
    var cromoPuesto = '';
    var cromo = function () {
      var conFoto = actual && actual.classList.contains('tj') && Boolean(actual.querySelector('img.tj-img, video.tj-img'));
      var c = fuera ? 'fuera' : conFoto ? 'media' : 'tema';
      // Cambiarlo recalcula los estilos de toda la página: solo si cambia.
      if (c !== cromoPuesto) { cromoPuesto = c; document.body.setAttribute('data-cromo', c); }
    };
    // Las fotos de la siguiente (y de la anterior) se piden ya, y el vídeo
    // de la siguiente prepara su principio: al deslizar ya están (con
    // `loading="lazy"` dentro de una caja con scroll, Safari no las pide
    // hasta que asoman). De la actual, también la segunda pieza de su
    // galería. Con ahorro de datos, solo la foto de la siguiente.
    var prepara = function (el, todo) {
      if (!el || !el.classList.contains('tj')) return;
      var piezas = el.querySelectorAll('.tj-pista > .tj-pieza');
      Array.prototype.forEach.call(piezas, function (p, k) {
        if (k > (todo ? 1 : 0)) return;
        var im = p.querySelector('img[loading="lazy"]');
        if (im) im.loading = 'eager';
        var v = k === 0 && !todo && p.querySelector('video[data-src]');
        if (v && !ahorro() && !v.getAttribute('src')) { v.preload = 'metadata'; carga(v); }
      });
    };
    var marca = function (el) {
      if (!el || el === actual) return;
      actual = el;
      cromo();
      var lista = pantallas();
      var i = lista.indexOf(el);
      prepara(el, true);
      prepara(lista[i + 1], false);
      if (!ahorro()) { prepara(lista[i + 2], false); prepara(lista[i - 1], false); }
      if (fondo && fondo.offsetParent !== null) {
        var img = el.querySelector('.tj-pista > :first-child img, img.tj-img');
        var src = img ? (img.currentSrc || img.src) : (el.querySelector('video[poster]') || {}).poster;
        fondo.style.setProperty('--foto', src ? 'url("' + String(src).replace(/["\\]/g, '') + '")' : 'none');
      }
    };
    var ojo = 'IntersectionObserver' in window ? new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) { if (e.isIntersecting) marca(e.target); });
    }, { threshold: 0.55 }) : null;
    // «Fuera» cuando «Más formas» ha subido por encima del 60 % de la
    // pantalla. Se vigilan «Más formas» y el feed: si se salta de golpe al
    // pie, «Más formas» pasa de no verse a no verse (sin aviso) pero el feed
    // sí avisa al irse. Al avisar, se mira dónde está de verdad.
    var masFormas = document.querySelector('.mas-formas');
    if (masFormas && 'IntersectionObserver' in window) {
      var limite = new IntersectionObserver(function () {
        // (+4: el navegador redondea el margen a píxeles enteros.)
        fuera = masFormas.getBoundingClientRect().top < window.innerHeight * 0.6 + 4;
        cromo();
      }, { rootMargin: '0px 0px -40% 0px' });
      limite.observe(masFormas);
      limite.observe(feed);
    }
    var vigila = function (raiz) { if (ojo) raiz.querySelectorAll(':scope > .tj, :scope > .feed-sep, :scope > .feed-fin').forEach(function (el) { ojo.observe(el); }); };
    vigila(feed);
    // Las que llegan después (la oferta fijada de un RRPP, /assets/fijada.js,
    // va la primera): también se vigilan.
    if (ojo && 'MutationObserver' in window) {
      new MutationObserver(function (cambios) {
        cambios.forEach(function (c) {
          Array.prototype.forEach.call(c.addedNodes, function (n) {
            if (n.nodeType === 1 && n.matches('.tj, .feed-sep, .feed-fin')) { ojo.observe(n); if (preparaSolo) preparaSolo(n); }
          });
        });
      }).observe(feed, { childList: true });
    }
    marca(pantallas()[0]);

    // «Ver solo la foto»: el modo es de la página (`solo-foto` en el
    // <body>, ver public.css), no de la tarjeta: sigue al pasar de una a
    // otra. Esconde solo el panel; la cabecera se queda. El lector de pantalla oye el estado («Información oculta»).
    var soloFoto = false;
    var avisoSolo = document.createElement('span');
    avisoSolo.className = 'sr';
    avisoSolo.setAttribute('aria-live', 'polite');
    document.body.appendChild(avisoSolo);
    var pintaBotonSolo = function (b) {
      var t = b.getAttribute(soloFoto ? 'data-mostrar' : 'data-ocultar');
      b.setAttribute('aria-label', t);
      b.title = t;
      b.classList.toggle('on', soloFoto);
    };
    var preparaSolo = function (raiz) {
      Array.prototype.forEach.call(raiz.querySelectorAll('.tj--pantalla .tj-solo[hidden]'), function (b) {
        b.hidden = false;
        b.closest('.tj').classList.add('con-solo');
        pintaBotonSolo(b);
      });
    };
    var ponSolo = function (on, anuncia) {
      if (on === soloFoto) return;
      soloFoto = on;
      document.body.classList.toggle('solo-foto', on);
      document.querySelectorAll('.tj-solo').forEach(pintaBotonSolo);
      var b = document.querySelector('.tj-solo');
      if (anuncia && b) avisoSolo.textContent = b.getAttribute(on ? 'data-oculta' : 'data-vista');
    };
    preparaSolo(feed);
    feed.addEventListener('click', function (e) {
      var t = e.target instanceof Element ? e.target : null;
      if (!t) return;
      if (t.closest('.tj-solo')) { e.preventDefault(); ponSolo(!soloFoto, true); return; }
      // Escondida la información, tocar la foto la devuelve (no abre la
      // ficha: sin el panel no se sabe qué se abriría). Deslizar la galería
      // o pasar de publicación no es un clic: siguen igual.
      if (soloFoto && t.closest('.tj.con-solo .tj-media') && !t.closest('button')) {
        e.preventDefault();
        ponSolo(false, true);
      }
    });
    document.addEventListener('keydown', function (e) {
      if (soloFoto && e.key === 'Escape' && !e.defaultPrevented && !abiertos().length && !visor) ponSolo(false, true);
    });
    // Se mantiene hasta volver a tocarlo o recargar la página (como la app,
    // que lo mantiene al cambiar de pestaña): no se quita al salir.

    var ir = function (d) {
      var lista = pantallas();
      var i = Math.max(0, lista.indexOf(actual));
      var destino = lista[Math.max(0, Math.min(lista.length - 1, i + d))];
      if (destino && destino !== actual) destino.scrollIntoView({ block: 'start', behavior: suave() });
    };
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      var t = e.target;
      if (t instanceof Element && t.closest('input, textarea, select, [contenteditable], details[open], dialog')) return;
      if (abiertos().length) return;
      var k = e.key;
      if (k === 'ArrowDown' || k === 'PageDown' || k === 'j' || k === 'J') { e.preventDefault(); ir(1); }
      else if (k === 'ArrowUp' || k === 'PageUp' || k === 'k' || k === 'K') { e.preventDefault(); ir(-1); }
      else if ((k === 'ArrowLeft' || k === 'ArrowRight') && actual) {
        var g = actual.querySelector('.tj-galeria');
        if (g) { e.preventDefault(); mueve(g, k === 'ArrowRight' ? 1 : -1); }
      }
    });
    // La rueda (y el trackpad): una pantalla por gesto, como el dedo en el
    // móvil. Se espera a que el gesto acabe (la inercia del trackpad manda
    // muchos eventos seguidos) antes de aceptar otro. En la pantalla final,
    // hacia abajo, la página sigue normal hasta el pie.
    var acumulado = 0;
    var quieta = 0;
    var tRueda = null;
    // Lo fijo de encima (filtros, flechas, el fondo de los lados, las
    // pestañas) no está dentro de lo que hace scroll: el navegador manda su
    // gesto al documento, que no se mueve. Ahí lo hacemos a mano.
    var FIJOS = '.feed-cab, .feed-nav, .feed-fondo, .feed-lado, .tabbar';
    window.addEventListener('wheel', function (e) {
      if (e.ctrlKey || abiertos().length || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      var t = e.target instanceof Element ? e.target : null;
      if (t && t.closest('.hoja-cuerpo, .menu-d, header.top')) return;
      if (fuera || (actual && actual.classList.contains('feed-fin') && e.deltaY > 0)) {
        // Pasado el feed, la página sigue normal hasta el pie.
        if (caja0 && t && t.closest(FIJOS)) { e.preventDefault(); caja0.scrollBy({ top: e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY }); }
        return;
      }
      e.preventDefault();
      clearTimeout(tRueda);
      tRueda = setTimeout(function () { acumulado = 0; quieta = 0; }, 180);
      if (Date.now() < quieta) return;
      acumulado += e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
      if (Math.abs(acumulado) < 30) return;
      ir(acumulado > 0 ? 1 : -1);
      acumulado = 0;
      quieta = Date.now() + 100000; // hasta que pare el gesto (el temporizador de arriba)
    }, { passive: false });
    // Con el dedo pasa lo mismo: deslizar en vertical sobre la cabecera, los
    // filtros o las pestañas pasa de tarjeta (pasado el feed, mueve la
    // página). Pasivo: no frena el scroll de lado de los filtros ni los toques.
    if (caja0) {
      var dedo = null;
      document.addEventListener('touchstart', function (e) {
        dedo = null;
        var t = e.target instanceof Element ? e.target : null;
        if (e.touches.length !== 1 || !t || !t.closest('header.top, ' + FIJOS) || t.closest('.menu-d, details[open], nav.main')) return;
        var menu = document.getElementById('menu');
        if (abiertos().length || (menu && menu.checked)) return;
        dedo = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }, { passive: true });
      document.addEventListener('touchend', function (e) {
        if (!dedo || !e.changedTouches.length) return;
        var dx = e.changedTouches[0].clientX - dedo.x, dy = e.changedTouches[0].clientY - dedo.y;
        dedo = null;
        if (Math.abs(dy) < 40 || Math.abs(dy) < Math.abs(dx) * 1.5) return;
        if (fuera || (actual && actual.classList.contains('feed-fin') && dy < 0)) caja0.scrollBy({ top: -dy * 2, behavior: suave() });
        else ir(dy < 0 ? 1 : -1);
      }, { passive: true });
      document.addEventListener('touchcancel', function () { dedo = null; }, { passive: true });
    }
    document.querySelectorAll('[data-feed-ir]').forEach(function (b) {
      b.addEventListener('click', function () { ir(Number(b.getAttribute('data-feed-ir'))); });
    });
    // «Volver al principio»: a la primera.
    document.addEventListener('click', function (e) {
      var a = e.target instanceof Element ? e.target.closest('a[href="#arriba"]') : null;
      if (!a) return;
      e.preventDefault();
      (rueda() || window).scrollTo({ top: 0, behavior: suave() });
    });

    // La página siguiente, al acercarse al final (sin JavaScript, «Ver más»).
    var trae = function (enlace) {
      if (enlace.dataset.cargando) return;
      enlace.dataset.cargando = '1';
      fetch(enlace.href, { credentials: 'same-origin' }).then(function (r) {
        // Un 4xx no se arregla reintentando (un 503, «no podemos cargar», sí).
        if (r.status >= 400 && r.status < 500) enlace.dataset.fin = '1';
        return r.text();
      }).then(function (txt) {
        var doc = new DOMParser().parseFromString(txt, 'text/html');
        var nuevo = doc.getElementById('feed');
        var caja = enlace.closest('.feed-mas');
        if (!nuevo || !caja) throw new Error('sin feed');
        var trozo = document.createDocumentFragment();
        Array.prototype.forEach.call(nuevo.children, function (el, i) {
          if (i === 0 && el.classList.contains('feed-mas')) return; // «Anterior»
          trozo.appendChild(document.importNode(el, true));
        });
        var tmp = document.createElement('div');
        tmp.appendChild(trozo);
        var hijos = Array.prototype.slice.call(tmp.children);
        // Con la celda, fuera lo que desde tu punto queda más lejos.
        if (window.KlendarCeldaExacta) hijos = window.KlendarCeldaExacta.filtra(hijos);
        caja.replaceWith.apply(caja, hijos);
        hijos.forEach(function (h) { iniciar(h); if (ojo && (h.classList.contains('tj') || h.classList.contains('feed-fin'))) ojo.observe(h); });
        hijos.forEach(function (h) { var m = h.querySelector && h.querySelector('[data-feed-mas]'); if (m) observaMas(m); if (h.matches && h.matches('.feed-mas')) { var mm = h.querySelector('[data-feed-mas]'); if (mm) observaMas(mm); } });
      }).catch(function () {
        // Sin red o la página no ha llegado: se vuelve a intentar al volver
        // la red o, si no, cada vez más tarde (4, 8, 16… hasta 60 s). Antes
        // se dejaba de vigilar y el scroll se paraba para siempre (quedaba
        // «Ver más», que recarga la página).
        delete enlace.dataset.cargando;
        if (enlace.dataset.fin) return;
        var n = Number(enlace.dataset.fallos || 0) + 1;
        enlace.dataset.fallos = String(n);
        var otraVez = function () {
          clearTimeout(t);
          removeEventListener('online', otraVez);
          if (enlace.isConnected) observaMas(enlace);
        };
        var t = setTimeout(otraVez, Math.min(60000, 2000 * Math.pow(2, n)));
        addEventListener('online', otraVez);
      });
    };
    // Con el <body> haciendo scroll, el margen ha de ser el suyo (con la
    // ventana de raíz, lo de debajo está recortado por el <body> y nunca se
    // «acerca»): se trae dos pantallas antes de llegar.
    var cerca = 'IntersectionObserver' in window ? new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) { if (e.isIntersecting) { cerca.unobserve(e.target); trae(e.target); } });
    }, { root: caja0, rootMargin: '200% 0px' }) : null;
    var observaMas = function (a) { if (cerca) cerca.observe(a); };
    feed.querySelectorAll('[data-feed-mas]').forEach(observaMas);

    // La lista otra vez, sin recargar la página (tocar «Descubre» o el logo
    // ya en la primera, como «tirar para recargar» en la app): la misma
    // dirección, con sus filtros, y sus tarjetas en lugar de las de ahora;
    // la oferta fijada de un RRPP se queda la primera. Mientras llega, la
    // aguja del logo gira (con «Reducir movimiento», quieta). Si no llega
    // (sin red), se queda lo que había.
    var recargando = false;
    var recargaFeed = function () {
      if (recargando) return;
      recargando = true;
      feed.setAttribute('aria-busy', 'true');
      var para = giraAguja();
      fetch(location.href, { credentials: 'same-origin', cache: 'no-cache' }).then(function (r) {
        if (!r.ok) throw new Error(String(r.status));
        return r.text();
      }).then(function (txt) {
        var nuevo = new DOMParser().parseFromString(txt, 'text/html').getElementById('feed');
        // Ahora no hay nada (o es otra cosa): la página entera.
        if (!nuevo) { location.reload(); return; }
        var fijadas = Array.prototype.slice.call(feed.querySelectorAll(':scope > .tj--fijada'));
        var yaFijada = function (el) {
          var o = el.getAttribute('data-o');
          return Boolean(o) && fijadas.some(function (f) { return f.getAttribute('data-o') === o; });
        };
        pantallas().forEach(function (el) { if (ojo) ojo.unobserve(el); });
        feed.querySelectorAll('[data-feed-mas]').forEach(function (m) { if (cerca) cerca.unobserve(m); });
        var trozo = document.createDocumentFragment();
        fijadas.forEach(function (f) { trozo.appendChild(f); });
        var hijos = [];
        Array.prototype.forEach.call(nuevo.children, function (el) {
          if (yaFijada(el)) return;
          var n = document.importNode(el, true);
          hijos.push(n);
          trozo.appendChild(n);
        });
        actual = null;
        feed.textContent = '';
        feed.appendChild(trozo);
        feed.setAttribute('data-pagina', nuevo.getAttribute('data-pagina') || '1');
        hijos.forEach(function (h) { iniciar(h); });
        feed.querySelectorAll('[data-feed-mas]').forEach(observaMas);
        (rueda() || window).scrollTo({ top: 0 });
        marca(pantallas()[0]);
      }).catch(function () { /* sin red: lo que había */ }).then(function () {
        recargando = false;
        feed.removeAttribute('aria-busy');
        para();
      });
    };
    subeORecarga = function () {
      var caja = rueda() || document.scrollingElement || document.documentElement;
      if (caja.scrollTop > 2) caja.scrollTo({ top: 0, behavior: suave() });
      else recargaFeed();
    };
  }

  // ── Tocar otra vez la pestaña «Descubre», ya en Descubre ──────────────
  // (Iván, 2026-10-28), como en la app, en iOS o en Instagram: si no está en
  // la primera, vuelve a ella (con «Reducir movimiento», de un salto); si ya
  // está, trae la lista otra vez. Sin publicaciones, arriba o la página otra
  // vez. Con Ctrl, Cmd o Mayús (o la rueda), el enlace de siempre. El logo no
  // entra aquí: en la web lleva siempre a la portada (Iván, 2026-11-05).
  if (document.body.classList.contains('pagina-descubre')) {
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      var a = e.target instanceof Element ? e.target.closest('a[data-tab="descubre"]') : null;
      if (!a) return;
      e.preventDefault();
      if (subeORecarga) return subeORecarga();
      var caja = document.scrollingElement || document.documentElement;
      if (caja.scrollTop > 2) { caja.scrollTo({ top: 0, behavior: suave() }); return; }
      // Ya arriba y sin publicaciones: se vuelve a preguntar sin recargar la
      // página. Solo si ahora hay algo, la página otra vez para enseñarlo.
      if (preguntando) return;
      preguntando = true;
      var para = giraAguja();
      fetch(location.href, { credentials: 'same-origin', cache: 'no-cache' }).then(function (r) {
        return r.ok ? r.text() : '';
      }).then(function (txt) {
        if (txt && new DOMParser().parseFromString(txt, 'text/html').getElementById('feed')) location.reload();
      }).catch(function () { /* sin red: lo que había */ }).then(function () { preguntando = false; para(); });
    });
    var preguntando = false;
  }

  iniciar(document);
  afinaCelda();
  window.KlendarTarjetas = { iniciar: iniciar };
})();
