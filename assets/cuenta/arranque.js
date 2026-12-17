/* El vigía del arranque de «Tu cuenta» y del panel del negocio.
 *
 * Iván (17-12) se quedó con «Cargando…» para siempre en /cuenta: su navegador
 * tenía guardado de antes un /assets/i18n.js viejo (se guarda un año) y
 * app.js se paraba en su primera línea con un error. Nadie llegaba a pintar
 * la primera pantalla ni un error: la aguja seguía girando.
 *
 * Esto se carga antes que todo lo demás y no depende de nada (ni de i18n.js
 * ni de Supabase). La página dice «he arrancado» con `KL_ARRANQUE.listo()`
 * (al final de app.js y de panel.js, donde se engancha el arranque). Si al
 * terminar de cargar la página no lo ha dicho (un script se ha caído antes
 * de llegar ahí), o si a los 45 s sigue la aguja del principio (algo se ha
 * quedado esperando), sale el error con «Reintentar», que recarga.
 *
 * Los textos son los de «Tu cuenta» (los mismos en los 8 idiomas).
 */
(function () {
  'use strict';
  var TEXTOS = {
    es: ['Algo ha fallado', 'Algo no ha ido bien. Si vuelve a pasar, escríbenos a info@klendar.app.', 'Reintentar'],
    en: ['Something went wrong', 'Something went wrong. If it happens again, email info@klendar.app.', 'Retry'],
    ca: ['Alguna cosa no ha anat bé', 'Alguna cosa no ha anat bé. Si torna a passar, escriu-nos a info@klendar.app.', 'Torna-ho a provar'],
    gl: ['Algo fallou', 'Algo non foi ben. Se pasa de novo, escríbenos a info@klendar.app.', 'Tentar de novo'],
    eu: ['Zerbaitek huts egin du', 'Zerbait gaizki atera da. Berriro gertatzen bada, idatzi iezaguzu info@klendar.app helbidera.', 'Saiatu berriro'],
    fr: ['Un problème est survenu', 'Un problème est survenu. Si ça se reproduit, écris-nous à info@klendar.app.', 'Réessayer'],
    de: ['Etwas ist schiefgelaufen', 'Etwas ist schiefgelaufen. Wenn es wieder passiert, schreib uns an info@klendar.app.', 'Erneut versuchen'],
    it: ['Qualcosa è andato storto', 'Qualcosa non è andato bene. Se succede di nuovo, scrivici a info@klendar.app.', 'Riprova'],
  };
  // Lo que tarda como mucho lo que va antes de la primera pantalla (la sesión
  // y «¿le falta algo a la cuenta?», cada una con el tope de 25 s de
  // acceso.js), con margen.
  var ESPERA_MS = 45000;
  var listo = false;
  var mostrado = false;

  function idioma() {
    var l = '';
    // El de la página (i18n.js lo elige), si ha llegado a cargar.
    try { if (typeof klIdiomaElegido === 'function') l = klIdiomaElegido(); } catch (e) { /* i18n.js caído */ }
    if (!TEXTOS[l]) {
      try { l = String(localStorage.getItem('klendar_lang') || '').slice(0, 2); } catch (e) { l = ''; }
    }
    if (!TEXTOS[l]) l = String(navigator.language || '').slice(0, 2).toLowerCase();
    return TEXTOS[l] ? l : 'es';
  }

  /** ¿Sigue lo del principio? «Tu cuenta»: la aguja de cuenta.html. El panel
   * (`#app`): aún escondido o sin nada dentro. */
  function sinArrancar() {
    var view = document.getElementById('view');
    if (!view) return false;
    var app = document.getElementById('app');
    if (app) return app.hidden || !view.firstElementChild;
    var primero = view.firstElementChild;
    return !primero || primero.classList.contains('cargando');
  }

  function muestra() {
    if (mostrado) return;
    var view = document.getElementById('view');
    if (!view) return;
    mostrado = true;
    var tx = TEXTOS[idioma()];
    var app = document.getElementById('app');
    if (app) app.hidden = false;
    // Con el aspecto de «Algo ha fallado» de cada sitio (pantallaVacia de
    // «Tu cuenta»; el `.vacio` del panel).
    view.innerHTML = '<section class="vacio arranque-fallo" role="alert">' +
      (app ? '' : '<span class="vacio-ic"><span class="ms" aria-hidden="true">refresh</span></span>') +
      '<h1></h1><p></p><div class="vacio-botones"><button type="button" class="' + (app ? 'btn primary' : 'pill accent') +
      '" data-arranque-reintentar></button></div></section>';
    view.querySelector('h1').textContent = tx[0];
    view.querySelector('p').textContent = tx[1];
    var b = view.querySelector('[data-arranque-reintentar]');
    b.textContent = tx[2];
    b.addEventListener('click', function () { location.reload(); });
    // Como «Algo ha fallado» de «Tu cuenta»: al volver la red, se reintenta solo.
    addEventListener('online', function () { location.reload(); }, { once: true });
  }

  window.KL_ARRANQUE = {
    /** La página ha llegado a enganchar su arranque. */
    listo: function () { listo = true; },
    /** Para las pruebas. */
    estado: function () { return { listo: listo, mostrado: mostrado }; },
  };

  // Los scripts van sin `defer`: al llegar DOMContentLoaded ya han corrido
  // todos. Si la página no ha dicho «listo», uno se cayó antes.
  document.addEventListener('DOMContentLoaded', function () {
    setTimeout(function () { if (!listo && sinArrancar()) muestra(); }, 0);
  });
  setTimeout(function () { if (sinArrancar()) muestra(); }, ESPERA_MS);
})();
