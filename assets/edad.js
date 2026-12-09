// Edad 18 en todo (Iván, 9-12-2026; RUNBOOK §4zzz-edad18): Klendar es solo
// para mayores de 18. Lo pinta functions/_lib/public.js (`puertaEdadHtml`),
// oculto; aquí se decide qué sale:
//  - con sesión (Supabase en este navegador) o con «18 o más» (cookie
//    `klendar_18=1`), nada;
//  - sin contestar, la línea «¿Tienes 18 años o más?» (`[data-edad]`);
//  - con «No» (`klendar_18=0`), «Klendar es para mayores de 18» tapa la
//    página (`[data-edad-fuera]`), con la ayuda, los textos legales y «¿Te
//    has equivocado?»: la fecha de nacimiento entera y, con 18 o más, entra.
//    La fecha no se guarda ni se envía: solo cambia la cookie.
// Antes en línea; la CSP de scripts no lo deja (RUNBOOK §4zzz-csp).
(function () {
  var pregunta = document.querySelector('[data-edad]');
  var fuera = document.querySelector('[data-edad-fuera]');
  if (!pregunta && !fuera) return;
  function cookie() { return (document.cookie.match(/(?:^|;\s*)klendar_18=([01])/) || [])[1] || null; }
  function guarda(v) {
    document.cookie = 'klendar_18=' + v + '; Max-Age=31536000; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
  }
  function conSesion() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i) || '';
        if (/^sb-.+-auth-token$/.test(k) && localStorage.getItem(k)) return true;
      }
    } catch (e) { /* sin almacenamiento: como sin sesión */ }
    return false;
  }
  function tapa() {
    if (pregunta) pregunta.hidden = true;
    if (!fuera) return;
    // Encima de todo y a toda la pantalla (sin tocar public.css ni su ?v=).
    fuera.style.cssText = 'position:fixed;inset:0;z-index:1000;overflow:auto;background:var(--surface,#fff);color:var(--ink,#111);display:flex;align-items:center;justify-content:center;padding:24px';
    var caja = fuera.querySelector('.edad-fuera-caja');
    if (caja) caja.style.cssText = 'max-width:440px;width:100%;display:flex;flex-direction:column;gap:14px';
    fuera.hidden = false;
    document.documentElement.classList.add('edad-tapada');
    document.documentElement.style.overflow = 'hidden';
    var t = fuera.querySelector('h2');
    if (t) { t.setAttribute('tabindex', '-1'); t.focus(); }
  }
  function entra() {
    guarda('1');
    if (pregunta) { pregunta.hidden = true; pregunta.style.cssText = ''; }
    if (fuera) { fuera.hidden = true; fuera.style.cssText = ''; }
    document.documentElement.classList.remove('edad-tapada');
    document.documentElement.style.overflow = '';
  }
  // Años cumplidos el día de hoy con esa fecha (AAAA-MM-DD).
  function edad(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return null;
    var hoy = new Date();
    var a = hoy.getFullYear() - Number(m[1]);
    var mes = hoy.getMonth() + 1 - Number(m[2]);
    if (mes < 0 || (mes === 0 && hoy.getDate() < Number(m[3]))) a--;
    return a;
  }

  var v = cookie();
  if (v === '1') return;
  if (conSesion()) { guarda('1'); return; }
  if (v === '0') tapa();
  else if (pregunta) {
    // Flota abajo, encima de lo que esté fijo abajo (las pestañas, el botón
    // principal de la ficha, la franja «Sin conexión a internet»…): sale
    // cuando la página ya está pintada y, en la página, la movería entera
    // (CLS); en Descubre, además, la tapaba la cabecera fija.
    pregunta.style.cssText = 'position:fixed;z-index:40;left:12px;right:12px;max-width:560px;margin:0 auto;'
      + 'background:var(--elevated,#fff);color:var(--ink,#111);box-shadow:0 6px 24px rgba(0,0,0,.25)';
    // Cuánto sube: lo fijo pegado abajo (pestañas, el botón de la ficha) y,
    // encima, la franja «Sin conexión a internet». Se calcula antes de
    // enseñarla: si se mide ya a la vista, el navegador la cuenta como un
    // salto (de su sitio en la página a abajo).
    var sube = function () {
      var alto = window.innerHeight;
      var abajo = 0;
      document.querySelectorAll('.tabbar, .barra-accion, .sin-red').forEach(function (b) {
        if (b.hidden || getComputedStyle(b).display === 'none') return;
        var r = b.getBoundingClientRect();
        if (!r.height) return;
        if (b.classList.contains('sin-red') || r.bottom >= alto - 2) abajo = Math.max(abajo, alto - r.top);
      });
      return Math.round(abajo + 12) + 'px';
    };
    var coloca = function () {
      if (pregunta.hidden) return;
      var y = sube();
      if (pregunta.style.bottom !== y) pregunta.style.bottom = y;
    };
    pregunta.style.bottom = sube();
    pregunta.hidden = false;
    // Después de barra.js, que saca o quita su botón con el mismo scroll.
    var luego = function () { requestAnimationFrame(coloca); };
    window.addEventListener('scroll', luego, { passive: true });
    window.addEventListener('resize', luego);
    // La franja de sin red sale o se va con la red (después de colocarse).
    window.addEventListener('offline', function () { setTimeout(coloca, 120); });
    window.addEventListener('online', function () { setTimeout(coloca, 120); });
  }

  var si = pregunta && pregunta.querySelector('[data-edad-si]');
  var no = pregunta && pregunta.querySelector('[data-edad-no]');
  if (si) si.addEventListener('click', entra);
  if (no) no.addEventListener('click', function () { guarda('0'); tapa(); });
  if (!fuera) return;
  var error = fuera.querySelector('[data-edad-error]');
  var form = fuera.querySelector('[data-edad-fecha]');
  if (error && form) {
    error.addEventListener('click', function () {
      error.hidden = true;
      form.hidden = false;
      var i = form.querySelector('input');
      if (i) i.focus();
    });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var a = edad((form.querySelector('input') || {}).value);
      var joven = form.querySelector('[data-edad-joven]');
      var falta = form.querySelector('[data-edad-falta]');
      if (joven) joven.hidden = !(a !== null && a < 18 && a >= 0);
      if (falta) falta.hidden = a !== null && a >= 0;
      if (a !== null && a >= 18 && a < 130) entra();
    });
  }
})();
