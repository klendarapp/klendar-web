// La pantalla de la cola virtual (`/cola/<código>/pantalla`, functions/_lib/cola.js
// `queueScreenPage`): el QR para apuntarse y los números, cada 5 s. Los datos
// van en `<script type="application/json" id="cola-pantalla-datos">` (textos,
// idioma, lo de la primera vez, Supabase público y el código). Antes en
// línea; la CSP de scripts no lo deja (RUNBOOK §4zzz-csp).
//
// P17 (A-205): los textos llegan ya en su idioma (los ocho); sin conexión más
// de un minuto, una franja abajo avisa de que los números pueden no estar al
// día (como la tele, tv/tv.js), y se quita en cuanto vuelve.
(function () {
  var el = document.getElementById('cola-pantalla-datos');
  var D; try { D = JSON.parse(el ? el.textContent : 'null'); } catch (e) { D = null; }
  if (!D) return;
  var S = D.S || {};
  // Con una página de antes (sin `waitMany` ni `no`), como antes: español o inglés.
  var esperaTxt = function (m) {
    if (m <= 1) return S.waitOne || (D.en ? 'Approximate wait: 1 min' : 'Espera aproximada: 1 min');
    return (S.waitMany || (D.en ? 'Approximate wait: about {0} min' : 'Espera aproximada: unos {0} min')).replace('{0}', m);
  };
  var caja = document.querySelector('.lado .qr');
  if (caja && typeof qrcode === 'function') { var qr = qrcode(0, 'M'); qr.addData(D.joinUrl); qr.make(); caja.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 0, scalable: true }); }
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };
  var pre = (S.no || (D.en ? 'No.' : 'Nº')) + ' ';
  function pinta(d) {
    var b = (d && d.business) || {}; var q = d && d.queue;
    var h = '<h1>' + esc(b.name) + '</h1>';
    if (!q) h += '<p class="vacia">' + esc(S.noQueue) + '</p>';
    else {
      var llam = q.called || [];
      h += '<p class="et">' + esc(S.now) + '</p>';
      h += llam.length ? '<p class="ahora">' + esc(pre + llam[0]) + (llam.length > 1 ? '<small>' + esc(llam.slice(1, 4).map(function (n) { return pre + n; }).join(' · ')) + '</small>' : '') + '</p>' : '<p class="ahora">—</p>';
      h += '<p class="et">' + esc(S.next) + '</p>';
      h += (q.next || []).length ? '<p class="sig">' + esc(q.next.map(function (n) { return pre + n; }).join(' · ')) + '</p>' : '<p class="vacia">' + esc(S.none) + '</p>';
      if (q.status !== 'open') h += '<p class="espera">' + esc(S.closed) + '</p>';
      else if (q.wait_minutes != null && (q.next || []).length) h += '<p class="espera">' + esc(esperaTxt(q.wait_minutes < 15 ? q.wait_minutes : Math.floor((q.wait_minutes + 2) / 5) * 5)) + '</p>';
    }
    document.getElementById('numeros').innerHTML = h;
  }
  pinta(D.info);
  var ultimaBuena = Date.now();
  var viejo = document.getElementById('viejo');
  function revisaViejo() {
    if (!viejo) return;
    var sinDatos = Date.now() - ultimaBuena > 60 * 1000;
    if (sinDatos && S.stale) viejo.textContent = S.stale;
    viejo.hidden = !sinDatos || !S.stale;
  }
  setInterval(function () {
    fetch(D.url + '/rest/v1/rpc/queue_screen', {
      method: 'POST',
      headers: { apikey: D.key, Authorization: 'Bearer ' + D.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_code: D.code }),
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (d && d.ok) { ultimaBuena = Date.now(); pinta(d); }
      revisaViejo();
    }).catch(revisaViejo);
  }, 5000);
})();
