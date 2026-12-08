// La ficha de una oferta o un evento (`/o/<id>`, functions/_lib/views.js).
// Antes, tres <script> en línea; la CSP de scripts no los deja (RUNBOOK §4zzz-csp).
// Lo que cambia de una ficha a otra va en la etiqueta: data-lang, data-over
// («Terminada»…), data-abre-en («Abre en »), data-abren (con la apertura de
// las reservas), data-url y data-key (Supabase público) y data-oferta (el id).
// Los idiomas nuevos de la web pública (§4zzz-web8): con assets/web-idioma.js, su diccionario; sin él, español o inglés, como siempre.
globalThis.KLW = globalThis.KLW || { t: (en, es, ing, v) => (globalThis.KL_WEB ? globalThis.KL_WEB.t(en, es, ing, v) : String(en ? ing : es).replace(/\{(\d+)\}/g, (m, k) => (v && v[k] !== undefined ? v[k] : m))), r: (en, es, ing) => (globalThis.KL_WEB ? globalThis.KL_WEB.r(en, es, ing) : en ? ing : es), o: (en, es, ing) => (globalThis.KL_WEB ? globalThis.KL_WEB.o(en, es, ing) : en ? ing : es) };
(function () {
  var s = document.currentScript, D = (s && s.dataset) || {};
  var en = D.lang === 'en';

  // La cuenta atrás, como en la app («Quedan 1 h 31 min»): siempre en coral y
  // la urgencia con la negrita (menos de 60 min, menos de 15). Se calcula en el
  // navegador: la página va en caché y una hora escrita en ella saldría vieja.
  (function () {
    var el = document.getElementById('cuenta'); if (!el) return;
    var ini = Date.parse(el.dataset.ini) || 0, fin = Date.parse(el.dataset.fin);
    function dur(ms) { var m = Math.floor(ms / 60000); if (m >= 1440) return Math.floor(m / 1440) + ' d'; if (m >= 60) return Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''); return Math.max(1, m) + ' min'; }
    function tic() {
      var n = Date.now();
      if (n >= fin) { el.textContent = D.over || ''; return; }
      el.textContent = n < ini ? KLW.t(en, 'Empieza en {0}', 'Starts in {0}', [dur(ini - n)]) : KLW.t(en, 'Quedan {0}', '{0} left', [dur(fin - n)]);
      el.style.fontWeight = n < ini ? 600 : fin - n < 900e3 ? 800 : fin - n < 3600e3 ? 700 : 600; el.hidden = false;
      // Cada 30 s, y justo al empezar o al acabar (antes, «Quedan 1 min» hasta 30 s después de acabar).
      setTimeout(tic, Math.max(1000, Math.min(30000, (n < ini ? ini : fin) - n + 50)));
    }
    tic();
  })();

  // A1: el botón cambia solo a la hora de empezar («Aún no disponible» →
  // «Conseguir el código») y de acabar («Terminada»), como la app. También si
  // la página venía de la caché con el estado de antes.
  (function () {
    var aun = document.getElementById('cta-aun'), cod = document.getElementById('cta-codigo');
    var el = aun || cod; if (!el || !el.dataset.fin) return;
    var ini = Date.parse(el.dataset.ini) || 0, fin = Date.parse(el.dataset.fin);
    function tic() {
      var n = Date.now();
      if (n < ini) { setTimeout(tic, Math.max(1000, Math.min(36e5, ini - n + 50))); return; }
      if (n < fin) {
        if (aun) { aun.remove(); aun = null; if (cod) { cod.hidden = false; cod.setAttribute('data-principal', 'codigo'); } }
        setTimeout(tic, Math.max(1000, Math.min(36e5, fin - n + 50))); return;
      }
      var off = document.createElement('span');
      off.className = 'pill accent big'; off.setAttribute('aria-disabled', 'true'); off.style.opacity = '.55';
      off.id = 'cta-terminada'; off.textContent = D.over || '';
      if (aun) aun.replaceWith(off); else if (cod) cod.replaceWith(off);
      if (aun && cod) cod.remove();
    }
    tic();
  })();

  // La apertura de las reservas: la cuenta atrás con menos de 24 h y, al
  // llegar la hora, «Reservar plaza» en lugar de «Avísame».
  if (D.abren === '1') (function () {
    var p = document.getElementById('abren'); if (!p) return;
    var t = Date.parse(p.dataset.abre), c = document.getElementById('abren-cuenta');
    function dur(ms) { var m = Math.ceil(ms / 60000); if (m >= 60) return Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''); return Math.max(1, m) + ' min'; }
    function tic() {
      var n = Date.now();
      if (n >= t) {
        var a = document.querySelector('[data-principal="avisame"]'), r = document.getElementById('abren-reservar'), x = document.getElementById('avisame-nota');
        if (a) a.remove(); if (x) x.hidden = true; p.hidden = true; if (r) { r.hidden = false; r.setAttribute('data-principal', 'codigo'); } return;
      }
      if (t - n < 864e5) { c.textContent = ' · ' + (D.abreEn || '') + dur(t - n); c.hidden = false; }
      setTimeout(tic, Math.max(1000, Math.min(30000, t - n)));
    }
    tic();
  })();

  // La vista cuenta para el negocio (panel e informe), como en la app. Solo
  // desde un navegador de verdad: los robots de Google o de WhatsApp no
  // ejecutan esto. Sin guardar nada en el navegador: la base no cuenta dos
  // veces a la misma persona en 30 minutos (`offer_views_dedupe`).
  try {
    if (!navigator.webdriver && D.url && D.key && D.oferta) {
      fetch(D.url + '/rest/v1/offer_views', { method: 'POST', keepalive: true, headers: { apikey: D.key, Authorization: 'Bearer ' + D.key, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ offer_id: D.oferta }) }).catch(function () { /* sin red: no cuenta */ });
    }
  } catch (e) { /* sin red */ }
})();
