/* «Planes con amigos» en las páginas públicas.
 *
 * Las fichas y los listados van en caché y no saben quién los mira. Si en
 * este navegador hay una sesión de «Tu cuenta», aquí se pinta lo personal:
 *
 * - En cada tarjeta (`[data-o]`): qué amigos van, con sus avatares («Ana y
 *   2 amigos más van»). Solo amigos: nunca recuentos de desconocidos.
 * - En una ficha (`#amigos-ficha`): quién va, el botón «Voy» en activo
 *   («Vas», que lleva a quitarlo) y, si un amigo te ha invitado, la tarjeta
 *   «Ana te invita a este plan» con «Voy» / «No puedo». Con código o
 *   reserva (`data-codigo`) no hay «Voy»: conseguirlo ya cuenta, y «Voy» en
 *   la invitación lleva a conseguirlo.
 * - En la ficha de una publicación, tu estado (como la app): con el código
 *   vivo, el botón principal pasa a «Ver mi código»; en la lista de espera,
 *   a «Salir de la lista de espera» con su línea debajo; con varios canjes
 *   por persona, «Te quedan 2 de 3».
 * - En la ficha de un negocio: «Editar mi reseña» si ya tienes una y, en
 *   cada tarjeta de sellos, los tuyos («3 de 10 sellos · Te faltan 7»).
 * - En cada tarjeta de una publicación (`[data-o]`), lo tuyo, como la app
 *   (Iván, 25-11; `my_offer_states`): con el código o la plaza vivos, «Ver
 *   tu código» / «Ver tu entrada», que lo abre; con todos los usos gastados,
 *   «Ya la canjeaste» en gris y, en Descubre (`#feed`), fuera.
 *
 * Sin sesión guardada no carga nada más: ni la configuración ni Supabase
 * (quien no ha entrado no paga por esto).
 */
// Los idiomas nuevos de la web pública (§4zzz-web8): con assets/web-idioma.js, su diccionario; sin él, español o inglés, como siempre.
globalThis.KLW = globalThis.KLW || { t: (en, es, ing, v) => (globalThis.KL_WEB ? globalThis.KL_WEB.t(en, es, ing, v) : String(en ? ing : es).replace(/\{(\d+)\}/g, (m, k) => (v && v[k] !== undefined ? v[k] : m))), r: (en, es, ing) => (globalThis.KL_WEB ? globalThis.KL_WEB.r(en, es, ing) : en ? ing : es), o: (en, es, ing) => (globalThis.KL_WEB ? globalThis.KL_WEB.o(en, es, ing) : en ? ing : es) };
(function () {
  'use strict';
  var yo = document.currentScript;
  var en = !!(yo && yo.dataset.lang === 'en');
  var ficha = document.getElementById('amigos-ficha');
  var tarjetas = document.querySelectorAll('[data-o]');
  // «Añadir a favoritos» (ficha del negocio) y «Guardar en Planes» (ficha de
  // una publicación): si ya lo tienes, en activo y para quitarlo, como la app.
  var botonFav = document.querySelector('[data-fav]');
  var botonPlan = document.querySelector('[data-plan]');
  // Reseñas de la ficha de un negocio: las de quien has bloqueado no se ven.
  // Desde P10 (A-21) la página no lleva quién escribe cada una (`data-resena`,
  // con su id); las de antes en caché aún llevan `data-autor`.
  var resenas = document.querySelectorAll('[data-resena], [data-autor]');
  // Explorar y Descubre: la barra de filtros, donde va «Van mis amigos».
  var barra = document.querySelector('[data-amigos-filtro]') || document.getElementById('barra');
  // Ficha de una publicación o de un negocio: si quien mira es de su equipo.
  var equipoEl = document.querySelector('[data-equipo-biz]');
  // Tu estado en la ficha: el botón principal (código, reserva o lista de
  // espera), «Hasta N por persona», «Escribir una reseña» y las tarjetas de sellos.
  var principal = document.querySelector('[data-principal]');
  var porPersona = document.getElementById('por-persona');
  var opinar = document.querySelectorAll('[data-opinar]');
  var tarjetasSellos = document.querySelectorAll('[data-tarjeta]');
  // «Ya tengo entrada» en la ficha de un evento con entradas fuera.
  var yaEntrada = document.getElementById('ya-entrada');
  // Tus puntos en la ficha de un negocio (§4zzz-puntos de la app).
  var puntosEl = document.getElementById('puntos-ficha');
  if (!ficha && !tarjetas.length && !botonFav && !botonPlan && !resenas.length && !barra && !equipoEl) return;
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var cuenta = function (ruta) { ruta = ruta || ''; ruta = String(ruta).replace(/^\/+/, ''); var r = en ? ruta.replace(/\?|$/, function (m) { return m ? '?lang=en&' : '?lang=en'; }) : ruta; return '/cuenta' + (r && r.charAt(0) !== '?' ? '/' : '') + r; };

  var T = KLW.o(en, {
    someone: 'Usuario de Klendar',
    one: function (a) { return a + ' va'; },
    two: function (a, b) { return a + ' y ' + b + ' van'; },
    many: function (a, n) { return a + ' y ' + n + ' amigos más van'; },
    going: 'Voy', youGo: 'Vas', remove: 'Quitar «Voy»',
    auto: { reservation: 'Vas: tienes plaza reservada', code: 'Vas: tienes el código' },
    inv1: function (a) { return a + ' te invita a este plan'; },
    invN: function (a, n) { return a + ' y ' + n + (n === 1 ? ' amigo más' : ' amigos más') + ' te invitan a este plan'; },
    yes: 'Voy', no: 'No puedo', change: 'Cambiar',
    placeForYou: 'Tiene plaza para ti: entras con su código.',
    goingPlace: 'Vas con su plaza: entráis con su código.',
    placeGone: 'Esa plaza ya no está libre: reserva la tuya.',
    saidYes: 'Has dicho que vas', saidNo: 'Has dicho que no puedes',
    doneShare: '¡Hecho! Tus amigos verán que vas. También está en tus planes.',
    doneNoShare: 'Hecho. Está en tus planes.',
    declined: 'Hecho. No le avisamos.',
    gone: 'Esta publicación ya no está disponible.',
    oops: 'Algo no ha ido bien. Si vuelve a pasar, escríbenos a info@klendar.app.',
    favOn: 'Quitar de favoritos', planOn: 'Quitar de Planes',
    block: function (a) { return 'Bloquear a ' + a; },
    blockShort: 'Bloquear',
    filtro: 'Van mis amigos', cargando: 'Mirando los planes de tus amigos…',
    total: function (n) { return n === 1 ? '1 plan al que van tus amigos' : n + ' planes a los que van tus amigos'; },
    vacioT: 'Tus amigos aún no van a nada por aquí',
    vacioB: 'Cuando un amigo marque «Voy», consiga un código o reserve plaza, saldrá aquí. En la ficha de cada amigo ves todos sus próximos planes.',
    sinT: 'Aún no tienes amigos en Klendar',
    sinB: 'Con «Van mis amigos» ves a qué planes van tus amigos. Añádelos con tu enlace de amigo o tu QR: solo te encuentra quien lo tiene.',
    verAmigos: 'Ver tus amigos', anadir: 'Añadir amigos', quitar: 'Quitar «Van mis amigos»', free: 'Gratis',
    myCode: 'Ver tu código', myTicket: 'Ver tu entrada', waitLeave: 'Salir de la lista de espera',
    mineUsed: 'Ya la canjeaste', mineUsedEvent: 'Ya has entrado',
    notifyOn: 'Ya te aviso', notifyOnHint: 'Te avisaremos cuando abran. Toca para quitar el aviso.',
    usedUp: 'Ya has canjeado esta oferta', usedUpEvent: 'Ya has entrado con esta reserva',
    waitIn: function (n) { return n > 1 ? 'Estás en la lista de espera, con ' + n + ' personas en total' : 'Estás en la lista de espera'; },
    waitPlace: function (n) { return n === 1 ? 'Estás en la lista de espera: eres el siguiente' : 'Estás en la lista de espera: eres el ' + n + '.º'; },
    takeSeat: function (h) { return 'Coger mi plaza (hasta las ' + h + ')'; },
    waitCount: function (n) { return n === 1 ? '1 persona esperando' : n + ' personas esperando'; },
    waitHint: 'Sin compromiso: solo te avisamos si se libera una plaza.',
    notified: function (h) { return 'Te hemos avisado de una plaza libre y te la guardamos hasta las ' + h + '. Si no la coges, vuelves a la lista.'; },
    notifiedLast: function (h) { return 'Último aviso: hay una plaza libre y te la guardamos hasta las ' + h + '.'; },
    secondChance: 'Sigues en la lista de espera. Ya te avisamos una vez; te queda un aviso más.',
    exhausted: 'Te avisamos dos veces y no llegaste a coger plaza, así que ya no estás en la lista de espera.',
    left: function (l, m) { return 'Te quedan ' + l + ' de ' + m; },
    editReview: 'Editar mi reseña',
    stamps: function (n, g) { return n + ' de ' + g + ' sellos'; },
    missing: function (n) { return n === 1 ? 'Te falta 1 sello' : 'Te faltan ' + n + ' sellos'; },
    ready: '¡Te toca premio!', claim: 'Pedir el premio', showCode: 'Ver el código',
    points: 'Puntos',
    pointsHave: 'Tus puntos aquí',
    pointsSee: 'Ver premios y movimientos',
  }, {
    someone: 'Klendar user',
    one: function (a) { return a + ' is going'; },
    two: function (a, b) { return a + ' and ' + b + ' are going'; },
    many: function (a, n) { return a + ' and ' + n + ' more friends are going'; },
    going: "I'm going", youGo: "You're going", remove: 'Remove “I\'m going”',
    auto: { reservation: "You're going: you've reserved a place", code: "You're going: you have the code" },
    inv1: function (a) { return a + ' has invited you to this plan'; },
    invN: function (a, n) { return a + ' and ' + n + (n === 1 ? ' more friend' : ' more friends') + ' have invited you to this plan'; },
    yes: "I'm going", no: "Can't make it", change: 'Change',
    placeForYou: "They've got a place for you: you go in with their code.",
    goingPlace: "You're going with their place: you go in with their code.",
    placeGone: "That place isn't free any more: book your own.",
    saidYes: "You've said you're going", saidNo: "You've said you can't make it",
    doneShare: "Done! Your friends will see you're going. It's in your plans too.",
    doneNoShare: "Done. It's in your plans.",
    declined: "Done. We won't tell them.",
    gone: 'This publication is no longer available.',
    oops: 'Something went wrong. If it happens again, email info@klendar.app.',
    favOn: 'Remove from favourites', planOn: 'Remove from Plans',
    block: function (a) { return 'Block ' + a; },
    blockShort: 'Block',
    filtro: 'Friends going', cargando: 'Looking at your friends’ plans…',
    total: function (n) { return n === 1 ? '1 plan your friends are going to' : n + ' plans your friends are going to'; },
    vacioT: "Your friends aren't going to anything here yet",
    vacioB: "When a friend taps “I'm going”, gets a code or reserves a place, it'll show up here. Each friend's page shows all their upcoming plans.",
    sinT: "You don't have any friends on Klendar yet",
    sinB: 'With “Friends going” you see which plans your friends are going to. Add them with your friend link or QR code: only people who have it can find you.',
    verAmigos: 'See your friends', anadir: 'Add friends', quitar: 'Turn off “Friends going”', free: 'Free',
    myCode: 'See your code', myTicket: 'See your ticket', waitLeave: 'Leave the waiting list',
    mineUsed: 'Already redeemed', mineUsedEvent: 'Already checked in',
    notifyOn: 'You’ll be notified', notifyOnHint: 'We’ll notify you when reservations open. Tap to cancel.',
    usedUp: "You've already redeemed this offer", usedUpEvent: "You've already got in with this reservation",
    waitIn: function (n) { return n > 1 ? 'You\'re on the waiting list (' + n + ' people in total)' : 'You\'re on the waiting list'; },
    waitPlace: function (n) { return n === 1 ? 'You\'re on the waiting list: you\'re next' : 'You\'re on the waiting list: you\'re number ' + n; },
    takeSeat: function (h) { return 'Take my place (until ' + h + ')'; },
    waitCount: function (n) { return n === 1 ? '1 person waiting' : n + ' people waiting'; },
    waitHint: 'No commitment: we\'ll only notify you if a place opens up.',
    notified: function (h) { return 'We’ve told you a place is free and we’re holding it for you until ' + h + '. If you don’t take it, you go back on the list.'; },
    notifiedLast: function (h) { return 'Last notice: a place is free and we’re holding it for you until ' + h + '.'; },
    secondChance: 'You’re still on the waiting list. We’ve told you once; you have one more notice left.',
    exhausted: 'We told you twice and you didn’t take a place, so you’re no longer on the waiting list.',
    left: function (l, m) { return l + ' of ' + m + ' left for you'; },
    editReview: 'Edit my review',
    stamps: function (n, g) { return n + ' of ' + g + ' stamps'; },
    missing: function (n) { return n === 1 ? '1 stamp to go' : n + ' stamps to go'; },
    ready: 'Your reward is ready!', claim: 'Claim the reward', showCode: 'Show the code',
    points: 'Points',
    pointsHave: 'Your points here',
    pointsSee: 'See rewards and activity',
  });

  // ── ¿Hay sesión? Sin llamar a nada: lo que guarda Supabase en el navegador.
  function sesionGuardada(ref) {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var clave = localStorage.key(i);
        if (!/^sb-[a-z0-9]+-auth-token$/.test(clave)) continue;
        if (ref && clave !== 'sb-' + ref + '-auth-token') continue;
        var s = JSON.parse(localStorage.getItem(clave) || 'null');
        if (s && (s.refresh_token || s.access_token)) return true;
      }
    } catch (e) { /* sin almacenamiento: como sin sesión */ }
    return false;
  }
  if (!sesionGuardada()) return;

  // Con `integrity`, el navegador comprueba que el archivo es exactamente
  // el esperado (supabase-js 2.117.2, servido desde klendar.app).
  function carga(src, integrity) {
    return new Promise(function (ok, ko) {
      var s = document.createElement('script');
      if (integrity) { s.integrity = integrity; s.crossOrigin = 'anonymous'; }
      s.src = src; s.onload = ok; s.onerror = ko;
      document.head.appendChild(s);
    });
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function nombre(p) { return (p && p.name) || T.someone; }
  function avatar(p) {
    var foto = p && /^https:\/\//.test(p.avatar || '') ? p.avatar : '';
    return '<span class="av-amigo" aria-hidden="true">' + (foto
      ? '<img src="' + esc(foto) + '" alt="" loading="lazy" referrerpolicy="no-referrer">'
      : esc(nombre(p).trim().charAt(0).toUpperCase() || '·')) + '</span>';
  }
  function pila(lista) { return '<span class="av-pila">' + (lista || []).slice(0, 3).map(avatar).join('') + '</span>'; }
  /** «Ana va» · «Ana y Bea van» · «Ana y 3 amigos más van». */
  function frase(lista, total) {
    var n = Math.max(total || 0, (lista || []).length);
    if (!n || !(lista || []).length) return '';
    if (n === 1) return T.one(nombre(lista[0]));
    if (n === 2 && lista[1]) return T.two(nombre(lista[0]), nombre(lista[1]));
    return T.many(nombre(lista[0]), n - 1);
  }
  function quienVa(lista, total) {
    return pila(lista) + '<span>' + esc(frase(lista, total)) + '</span>';
  }

  var aviso = null;
  function toast(msg, malo) {
    if (!aviso) {
      aviso = document.createElement('div');
      aviso.className = 'am-toast';
      aviso.setAttribute('role', 'status');
      document.body.appendChild(aviso);
    }
    aviso.textContent = msg;
    aviso.classList.toggle('bad', !!malo);
    aviso.classList.remove('mov-sale');
    aviso.hidden = false;
    clearTimeout(toast.t);
    // Se va con un fundido corto (Movimiento, /assets/site.css).
    toast.t = setTimeout(function () {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { aviso.hidden = true; return; }
      aviso.classList.add('mov-sale');
      toast.t = setTimeout(function () { aviso.hidden = true; aviso.classList.remove('mov-sale'); }, 150);
    }, malo ? 6000 : 3500);
  }

  // ── Arranque: la configuración y Supabase, solo ahora que hay sesión ────
  (window.KLENDAR_ENV ? Promise.resolve() : carga('/config.js?v=4'))
    .then(function () {
      var env = window.KLENDAR_ENV;
      var ref = env && (env.url.match(/^https:\/\/([a-z0-9]+)\./) || [])[1];
      if (!env || !sesionGuardada(ref)) return null;
      return (window.supabase ? Promise.resolve() : carga('/assets/vendor/supabase-js-2.117.2.js',
          'sha384-Rj26LVGvoeRVR6+mwQmFfcR3QOBEwT+ZmuCWpuiqeTzJpCs0ER4ITAWGb4Hiy3Ok'))
        .then(function () {
          // El mismo cliente que visita.js si ya lo ha creado (uno por página,
          // con las mismas opciones): sin leer nada de la dirección.
          var sb = window.klendarSb || (window.klendarSb = window.supabase.createClient(env.url, env.key,
            { auth: { flowType: 'pkce', detectSessionInUrl: false } }));
          // Si la sesión se cierra (en otra pestaña, o caduca), la cookie de
          // la edad se va con ella (política de cookies, RF22).
          sb.auth.onAuthStateChange(function (ev) {
            if (ev === 'SIGNED_OUT') {
              document.cookie = 'klendar_18=; Max-Age=0; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
              // Y lo demás de la persona en este navegador (Iván, 2-12).
              if (window.KL_YO && window.KL_YO.olvida) window.KL_YO.olvida();
            }
          });
          return sb.auth.getSession().then(function (r) {
            if (!r.data || !r.data.session) return;
            if (ficha) social(sb);
            if (tarjetas.length) enTarjetas(sb);
            if (tarjetas.length || document.getElementById('feed')) misEstados(sb);
            var uid = r.data.session.user && r.data.session.user.id;
            if (botonFav) yaLoTienes(sb, uid, botonFav, 'favorites', 'business_id', botonFav.getAttribute('data-fav'), 'seguir/', T.favOn);
            if (botonPlan) yaLoTienes(sb, uid, botonPlan, 'saved_offers', 'offer_id', botonPlan.getAttribute('data-plan'), 'guardar/', T.planOn);
            if (resenas.length) sinBloqueadas(sb, uid);
            if (barra) filtroAmigos(sb);
            if (equipoEl) comoEquipo(sb);
            if (ficha && (principal || porPersona)) miPublicacion(sb, uid);
            if (opinar.length) miResena(sb, uid);
            if (tarjetasSellos.length) misSellos(sb);
            if (yaEntrada) miEntrada(sb);
            if (puntosEl) misPuntos(sb);
          });
        });
    })
    .catch(function () { /* sin red: la página, sin lo de amigos */ });

  // ── «Ya tengo entrada» ──────────────────────────────────────────────────
  // Con una entrada tuya guardada, «Ver tu entrada»; sin ella, «Ya tengo
  // entrada» solo con la función encendida (`app_config.external_tickets`).
  // Sin la función en la base (antes de la migración), nada.
  function miEntrada(sb) {
    var id = yaEntrada.getAttribute('data-offer');
    Promise.all([
      sb.rpc('my_external_tickets', { p_offer: id }).then(function (r) { return (r && !r.error && r.data) || []; }, function () { return []; }),
      sb.from('app_config').select('value').eq('key', 'external_tickets').limit(1)
        .then(function (r) { var v = r && r.data && r.data[0] && r.data[0].value; return !!(v && v.enabled === true); }, function () { return false; }),
    ]).then(function (x) {
      var vivas = x[0].filter(function (e) { return !e.purged_at; });
      if (vivas.length) { yaEntrada.textContent = T.myTicket; yaEntrada.hidden = false; return; }
      if (x[1]) yaEntrada.hidden = false;
    });
  }

  // ── El equipo del negocio, en su propia ficha ───────────────────────────
  // Como la app: no guarda, no añade a favoritos ni denuncia lo suyo; lo
  // edita en el panel. Lo dice la base (`my_businesses`), no la página, que
  // va en caché: `[data-solo-publico]` se esconde y `[data-solo-equipo]` sale.
  function comoEquipo(sb) {
    var biz = equipoEl.getAttribute('data-equipo-biz');
    if (!UUID.test(biz || '')) return;
    sb.rpc('my_businesses', {}).then(function (res) {
      var mios = (res && res.data) || [];
      var yo = mios.filter(function (b) { return b && b.id === biz; })[0];
      if (!yo) return;
      // `data-solo-equipo="gestion"`: propietario o encargado (editan la
      // ficha); `="empleado"`: el resto del equipo; vacío: todos.
      var grupo = yo.role === 'owner' || yo.role === 'manager' ? 'gestion' : 'empleado';
      document.querySelectorAll('[data-solo-publico]').forEach(function (e) { e.hidden = true; });
      // «¿Es tu negocio?» (P15, Iván 15-12): el equipo también puede
      // reclamarlo si el propietario ya no está; solo el propietario no lo ve.
      if (yo.role === 'owner') document.querySelectorAll('[data-salvo-propietario]').forEach(function (e) { e.hidden = true; });
      document.querySelectorAll('[data-solo-equipo]').forEach(function (e) {
        var para = e.getAttribute('data-solo-equipo');
        if (!para || para === grupo) e.hidden = false;
      });
      document.body.classList.add('es-equipo');
    }, function () { /* sin red: la ficha de siempre */ });
  }

  // ── Tu estado en la ficha de una publicación ────────────────────────────
  // La página va en caché: lo tuyo lo dice la base (`offer_detail` con tu
  // sesión, tu código vivo en `redemptions` y, en la lista de espera,
  // `my_waitlist_status`), como el botón grande de la app.
  function miPublicacion(sb, uid) {
    var id = ficha.getAttribute('data-offer');
    if (!uid || !UUID.test(id || '')) return;
    var tipo = principal ? principal.getAttribute('data-principal') : '';
    var nota = document.getElementById('espera-nota');
    Promise.all([
      sb.rpc('offer_detail', { p_id: id }).then(function (r) { var d = r && r.data; return Array.isArray(d) ? d[0] : d; }, function () { return null; }),
      principal ? sb.from('redemptions').select('id').eq('offer_id', id).eq('user_id', uid).eq('status', 'pending')
        .gt('expires_at', new Date().toISOString()).limit(1)
        .then(function (r) { return !!(r && r.data && r.data.length); }, function () { return false; }) : false,
      tipo === 'espera' ? sb.rpc('my_waitlist_status', { p_offer: id }).then(function (r) { return r && r.data; }, function () { return null; }) : null,
      // «Avísame» cuando abran las reservas: si ya lo has pedido.
      tipo === 'avisame' ? sb.rpc('reservation_opening_info', { p_offer: id }).then(function (r) { return r && r.data; }, function () { return null; }) : null,
    ]).then(function (r) {
      var o = r[0] || {};
      var mio = r[1];
      var espera = r[2];
      var apertura = r[3];
      if (porPersona && Number(o.my_redemptions) > 0) {
        var max = Number(porPersona.getAttribute('data-max')) || Number(o.max_per_user) || 1;
        porPersona.textContent = T.left(Math.max(0, max - Number(o.my_redemptions)), max);
      }
      if (!principal) return;
      if (mio) {
        // Ya tienes el código (o la plaza): el botón lo enseña («Ver tu
        // código» o, en un evento, «Ver tu entrada», como las tarjetas).
        principal.textContent = o.kind === 'future_event' ? T.myTicket : T.myCode;
        principal.setAttribute('href', cuenta('codigo/' + id));
        if (nota) nota.hidden = true;
        return;
      }
      // Ya ha usado todos los que le tocan (`max_per_user`): el botón se
      // apaga y dice por qué, como la app (revisión de códigos, 15-11).
      var maxUsos = Number(o.max_per_user) || 1;
      if (tipo === 'codigo' && Number(o.my_redemptions) > 0 && Number(o.my_redemptions) >= maxUsos) {
        var hecho = document.createElement('span');
        hecho.className = principal.className.replace(/\baccent\b/, '').trim();
        hecho.setAttribute('aria-disabled', 'true');
        hecho.textContent = o.kind === 'future_event' ? T.usedUpEvent : T.usedUp;
        principal.replaceWith(hecho);
        return;
      }
      if (tipo === 'avisame') {
        // Ya lo has pedido: «Ya te aviso» (en tinta, como lo elegido); tocarlo lo quita.
        if (apertura && apertura.alert && document.contains(principal)) {
          principal.textContent = T.notifyOn;
          principal.classList.remove('accent');
          principal.classList.add('on');
          principal.setAttribute('href', cuenta('avisame/' + id + '?quitar=1'));
          var an = document.getElementById('avisame-nota');
          if (an) an.textContent = T.notifyOnHint;
        }
        return;
      }
      if (tipo !== 'espera') return;
      var n = Number(o.waitlist_count) || 0;
      if (espera && espera.state === 'exhausted') {
        var p = document.createElement('p');
        p.className = 'note';
        p.textContent = T.exhausted;
        principal.replaceWith(p);
        if (nota) nota.hidden = true;
        return;
      }
      var hora = espera && espera.notified_until
        ? new Date(espera.notified_until).toLocaleTimeString(KLW.t(en, 'es-ES', 'en-GB'), { hour: '2-digit', minute: '2-digit' }) : '';
      if (espera && espera.state === 'notified' && hora) {
        // Avisada: la plaza está guardada para ella. El botón la coge (lleva
        // a reservar, como «Reservar plaza») y «Salir de la lista» va debajo;
        // antes solo había «Salir…» y la plaza caducaba sin poder cogerla
        // (P05, A-18).
        principal.textContent = T.takeSeat(hora);
        principal.setAttribute('href', cuenta(((Number(o.max_seats) || 1) > 1 || o.kind === 'future_event' ? 'reservar' : 'codigo') + '/' + id));
        var salir = document.createElement('a');
        salir.className = 'pill';
        salir.id = 'espera-salir';
        salir.setAttribute('href', cuenta('espera/' + id + '?quitar=1'));
        salir.textContent = T.waitLeave;
        (nota || principal).after(salir);
      } else if (o.in_waitlist) {
        principal.textContent = T.waitLeave;
        principal.classList.remove('accent');
        principal.classList.add('on');
        principal.setAttribute('href', cuenta('espera/' + id + '?quitar=1'));
      }
      if (!nota) return;
      // Tu puesto, no el total de la lista (P05, A-149, C53).
      nota.textContent = espera && espera.state === 'notified' && hora
        ? (espera.notices >= 2 ? T.notifiedLast(hora) : T.notified(hora))
        : espera && espera.state === 'waiting' && espera.notices > 0 ? T.secondChance
          : o.in_waitlist && espera && Number(espera.position) > 0 ? T.waitPlace(Number(espera.position))
            : o.in_waitlist ? T.waitIn(1) : n > 0 ? T.waitCount(n) : T.waitHint;
    });
  }

  // ── «Editar mi reseña» si ya tienes una aquí ────────────────────────────
  function miResena(sb, uid) {
    var biz = opinar[0].getAttribute('data-opinar');
    if (!uid || !UUID.test(biz || '')) return;
    sb.from('reviews').select('id').eq('business_id', biz).eq('user_id', uid).limit(1).then(function (r) {
      if (!r || r.error || !(r.data || []).length) return;
      opinar.forEach(function (a) { var x = a.querySelector('span'); if (x) x.textContent = T.editReview; });
    }, function () { /* sin red: «Escribir una reseña» */ });
  }

  // ── Tus sellos en cada tarjeta del negocio ──────────────────────────────
  function misSellos(sb) {
    // Con sesión, «Entra para ir sumando sellos» sobra (A-150, C45).
    Array.prototype.forEach.call(document.querySelectorAll('.sellos-entra'), function (p) { p.remove(); });
    var biz = equipoEl && equipoEl.getAttribute('data-equipo-biz');
    if (!UUID.test(biz || '')) return;
    sb.rpc('stamp_cards_of', { p_business: biz }).then(function (r) {
      var lista = (r && r.data) || [];
      lista.forEach(function (c) {
        var el = document.querySelector('[data-tarjeta="' + c.id + '"]');
        if (!el || el.querySelector('.sellos-mios')) return;
        var n = Number(c.stamps) || 0;
        var g = Number(c.goal) || 0;
        var listo = c.pending_code || (g > 0 && n >= g);
        var linea = document.createElement('span');
        linea.className = 'sellos-mios';
        linea.innerHTML = '<b>' + esc(T.stamps(n, g)) + '</b> · ' + (listo
          ? esc(T.ready) + ' <a href="' + esc(cuenta('tarjetas')) + '">' + esc(c.pending_code ? T.showCode : T.claim) + '</a>'
          : esc(T.missing(Math.max(0, g - n))));
        el.appendChild(document.createElement('br'));
        el.appendChild(linea);
        // Una de las plegadas con el premio listo: a la vista (B13).
        var mas = listo && el.closest && el.closest('details.sellos-mas');
        if (mas) mas.open = true;
      });
    }, function () { /* sin red: la tarjeta tal cual */ });
  }

  // ── Tus puntos en este negocio (con el programa encendido) ──────────────
  function misPuntos(sb) {
    var biz = puntosEl.getAttribute('data-puntos-biz');
    if (!UUID.test(biz || '')) return;
    sb.rpc('points_program_of', { p_business: biz }).then(function (r) {
      var p = r && !r.error && r.data;
      if (!p || p.ok === false || (!p.live && !(Number(p.balance) > 0))) return;
      var n = Number(p.balance) || 0;
      puntosEl.innerHTML = '<h2>' + esc(T.points) + '</h2><p class="callout"><b>' + esc(T.pointsHave) + ': ' + esc(n.toLocaleString(document.documentElement.lang || 'es')) + '</b> · '
        + '<a href="' + esc(cuenta('puntos/' + biz)) + '">' + esc(T.pointsSee) + '</a></p>';
      puntosEl.hidden = false;
    }, function () { /* sin la función (prod antes de la migración) o sin red: nada */ });
  }

  // ── «Añadir a favoritos» / «Guardar en Planes» ya puestos ──────────────
  // Solo mira si ya lo tienes; el cambio lo hace «Tu cuenta» (con ?quitar=1
  // lo quita), igual que el botón «Voy».
  function yaLoTienes(sb, uid, boton, tabla, campo, id, ruta, textoOn) {
    if (!uid || !UUID.test(id || '')) return;
    sb.from(tabla).select(campo).eq(campo, id).eq('user_id', uid).limit(1).then(function (res) {
      if (!res || res.error || !(res.data || []).length) return;
      var texto = boton.querySelector('span');
      if (texto) texto.textContent = textoOn;
      boton.classList.remove('accent');
      boton.classList.add('on');
      boton.setAttribute('href', cuenta(ruta + id + '?quitar=1'));
    }, function () { /* sin red: el botón tal cual */ });
  }

  // ── Reseñas: las de quien has bloqueado, fuera; «Bloquear» en las demás ─
  // La página va en caché y no sabe quién mira ni lleva quién escribe cada
  // reseña (P10, A-21): `review_viewer_marks` dice, con la sesión, cuál es la
  // tuya, cuál es de alguien que has bloqueado y a quién se puede bloquear
  // (en un sitio sensible o si eres del equipo, a nadie). Con una base de
  // antes (sin la función), `business_reviews` con la sesión y `my_blocks`,
  // como siempre.
  function sinBloqueadas(sb, uid) {
    var porId = {};
    var ids = [];
    resenas.forEach(function (r) {
      var id = r.getAttribute('data-resena') || (r.id || '').replace(/^resena-/, '');
      if (UUID.test(id)) { porId[id] = r; ids.push(id); }
      // Una página de antes en caché: tu propia reseña no ofrece bloquearte.
      if (r.getAttribute('data-autor') === uid) quitaBloquear(r);
    });
    if (!ids.length) return;
    var aplica = function (marcas) {
      marcas.forEach(function (m) {
        var r = porId[m.id];
        if (!r) return;
        if (m.blocked) { r.hidden = true; return; }
        if (m.mine) { quitaBloquear(r); return; }
        if (m.author && UUID.test(m.author) && !r.querySelector('a[href*="/cuenta/bloquear/"]')) {
          var den = r.querySelector('a.denuncia');
          if (!den) return;
          var a = document.createElement('a');
          a.className = 'denuncia';
          a.rel = 'nofollow';
          a.href = cuenta('bloquear/' + m.author);
          a.textContent = T.blockShort;
          den.parentNode.insertBefore(document.createTextNode(' · '), den.nextSibling);
          den.parentNode.insertBefore(a, den.nextSibling.nextSibling);
        }
      });
      var caja = document.querySelector('.resenas');
      if (caja && !caja.querySelector('article:not([hidden])')) caja.hidden = true;
    };
    sb.rpc('review_viewer_marks', { p_ids: ids.slice(0, 60) }).then(function (res) {
      if (res && !res.error && Array.isArray(res.data)) { aplica(res.data); return; }
      deAntes();
    }, deAntes);
    function deAntes() {
      var biz = equipoEl && equipoEl.getAttribute('data-equipo-biz');
      if (!UUID.test(biz || '')) return;
      Promise.all([
        sb.rpc('business_reviews', { p_id: biz, p_limit: 50, p_offset: 0 }),
        sb.rpc('my_blocks'),
      ]).then(function (rs) {
        var filas = (rs[0] && rs[0].data) || [];
        var bloqueados = ((rs[1] && rs[1].data && rs[1].data.blocks) || []).map(function (p) { return p.id; });
        aplica(filas.filter(function (f) { return porId[f.id]; }).map(function (f) {
          var autor = UUID.test(f.user_id || '') && f.user_id !== '00000000-0000-0000-0000-000000000000' ? f.user_id : null;
          return { id: f.id, mine: !!f.is_mine, blocked: !!autor && bloqueados.indexOf(autor) >= 0, author: f.is_mine ? null : autor };
        }));
      }, function () { /* sin red: las reseñas tal cual */ });
    }
  }

  function quitaBloquear(r) {
    var b = r.querySelector('a[href*="/cuenta/bloquear/"]');
    if (b) { var sep = b.previousSibling; if (sep && sep.nodeType === 3) sep.textContent = ''; b.remove(); }
  }

  // ── Explorar y Descubre: «Van mis amigos» ───────────────────────────────
  // Una casilla en Filtros › Para quién. Encendido (`?amigos=1`), lo que pintó
  // el servidor se esconde y aquí se pinta lo que devuelve
  // `friends_plans_feed`: solo publicaciones vivas a las que va algún amigo,
  // con la privacidad de cada uno decidida en la base. Mismos filtros de la
  // dirección (tipo, cuándo, precio, descuento, abierto, orden, cerca de mí;
  // ciudad y búsqueda, aquí).
  // En el mapa, el calendario y «Negocios» no sale.
  var GRUPO = '<svg class="ic" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>';

  function ventana(cuando) {
    var ahora = new Date();
    // El día va de 6:00 a 6:00 (A6+A22; como `when_window` en la base): de
    // madrugada sigue siendo ayer, y cada día acaba a las 6:00 del siguiente.
    var base = ahora.getHours() < 6 ? -1 : 0;
    var dia = function (mas) { return new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + base + mas, 6); };
    switch (cuando) {
      case 'ahora': case 'now': return [ahora, new Date(ahora.getTime() + 2 * 3600e3)];
      // «Hoy», «Esta noche», «Este finde» y «Próximos 10 días» cuentan lo
      // que ya ha empezado y sigue (lo acabado no llega: la base solo da lo
      // vivo). Como `when_window` y `public_explore` en la base y la app
      // (revisión de filtros, 2026-10-27).
      case 'hoy': case 'today': return [null, dia(1)];
      case 'manana': case 'tomorrow': return [dia(1), dia(2)];
      case '10dias': case 'next10': return [null, dia(11)];
      // «Esta noche»: de las 20:00 a las 6:00; de madrugada, la noche de
      // antes. «Este finde»: de viernes a domingo.
      case 'esta-noche': case 'tonight': {
        return [new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + base, 20), dia(1)];
      }
      case 'finde': case 'weekend': {
        var dow = (dia(0).getDay() + 6) % 7 + 1;
        return [dia(5 - dow), dia(8 - dow)];
      }
      default: return [null, null];
    }
  }

  function beneficio(o) {
    var d = o.discount || null;
    var loc = KLW.t(en, 'es-ES', 'en-GB');
    if (d && d.type === 'percent') return '−' + (Number(d.value) / 100).toLocaleString(loc, { style: 'percent', maximumFractionDigits: 2 }).replace(/\u202f/g, '\u00a0');
    if (d && d.type === '2x1') return '2x1';
    if (d && d.type === 'free') return T.free;
    if (d && d.type === 'fixed' && typeof d.value === 'number') {
      return d.value.toLocaleString(loc, { style: 'currency', currency: d.currency || o.currency || 'EUR' });
    }
    if (o.price_cents === 0) return T.free;
    if (o.price_cents > 0) return (o.price_cents / 100).toLocaleString(loc, { style: 'currency', currency: o.currency || 'EUR' });
    return '';
  }

  function cuandoEs(o) {
    var loc = KLW.t(en, 'es-ES', 'en-GB');
    var largo = { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' };
    if (o.kind === 'future_event') return o.event_at ? new Date(o.event_at).toLocaleString(loc, largo) : '';
    if (!o.redeem_start_at) return '';
    var ini = new Date(o.redeem_start_at);
    var fin = o.redeem_end_at ? new Date(o.redeem_end_at) : null;
    var mismo = fin && fin.toDateString() === ini.toDateString();
    return ini.toLocaleString(loc, largo) + (fin ? ' – ' + fin.toLocaleString(loc, mismo
      ? { hour: '2-digit', minute: '2-digit' } : largo) : '');
  }

  function tarjetaDeAmigos(o) {
    var id = encodeURIComponent(o.id);
    // (La genérica de la agenda pública no es una foto: assets/tarjeta.js, `arteDe`.)
    var foto = (o.images || []).filter(function (u) { return /^https:\/\//.test(u) && !/\.(mp4|mov|webm)(\?|$)/i.test(u) && !/\/business-images\/agenda\//.test(u); })[0];
    var tag = beneficio(o);
    var lugar = o.venue_name ? (KLW.t(en, 'en ', 'at ')) + o.venue_name : '';
    return '<a class="ocard" href="' + (KLW.r(en, '', '/en')) + '/o/' + id + '" data-o="' + esc(o.id) + '">' +
      (foto ? '<img src="' + esc(foto) + '" alt="" loading="lazy" decoding="async">' : '<span class="ph">✦</span>') +
      '<span class="ocard-body"><b>' + esc(o.title) + '</b>' +
      '<span class="muted">' + esc(o.business_name || '') + (lugar ? ' · ' + esc(lugar) : '') + '</span>' +
      '<span class="ocard-meta">' + (tag ? '<span class="tag">' + esc(tag) + '</span>' : '') +
      '<span class="muted">' + esc(cuandoEs(o)) + '</span></span>' +
      '<span class="quien-va mini">' + quienVa(o.friends, o.friends_total) + '</span>' +
      '</span></a>';
  }

  function filtroAmigos(sb) {
    var q = new URLSearchParams(location.search);
    var de = function () { for (var i = 0; i < arguments.length; i++) { var v = q.get(arguments[i]); if (v) return v; } return ''; };
    // El tipo, de varios a la vez (§4zzz-chips): uno solo, ese; los dos o
    // ninguno, todo.
    var tipos = q.getAll('tipo').concat(q.getAll('type')).join(',').split(',');
    var conOf = tipos.some(function (x) { return /^(ofertas|offers)$/.test(x); });
    var conEv = tipos.some(function (x) { return /^(eventos|events)$/.test(x); });
    var tipo = tipos.some(function (x) { return /^(negocios|places)$/.test(x); }) ? 'negocios' : conOf !== conEv ? (conOf ? 'ofertas' : 'eventos') : '';
    if (/^(mapa|map|calendario|calendar)$/.test(de('vista', 'view')) || /^(negocios|places)$/.test(tipo) ||
        /^(negocios|places)$/.test(de('ver', 'show'))) return;
    var on = q.get('amigos') === '1';

    // En la hoja, en «Para quién»: su casilla (en lugar del oculto que lo
    // conservaba). Cuenta en su bloque y en Filtros (N), como en la app.
    var hojaHueco = document.querySelector('[data-amigos-hoja]');
    if (hojaHueco) {
      // El oculto de esta hoja (las otras hojas lo conservan).
      var formHoja = hojaHueco.closest('form');
      var oculto = formHoja ? formHoja.querySelector('input[data-amigos-oculto]') : null;
      if (oculto) oculto.remove();
      var casilla = document.createElement('label');
      casilla.className = 'op-r op-sitio';
      casilla.innerHTML = '<input type="checkbox" name="amigos" value="1"' + (on ? ' checked' : '') + '><span>' + GRUPO + esc(T.filtro) + '</span>';
      hojaHueco.parentNode.insertBefore(casilla, hojaHueco);
      var bloque = hojaHueco.closest('details.hoja-bloque');
      if (on && bloque) bloque.open = true;
    }
    // Encendido, cuenta en ☰ (lo pinta el servidor) y se quita en Filtros ›
    // Para quién: ya no va como chip suelto en la fila (opción A, 2026-10-26).
    if (!on) return;
    var chip = null;

    // Que cambiar otro filtro no lo apague.
    barra.querySelectorAll('a[href]').forEach(function (a) {
      var h = a.getAttribute('href') || '';
      if (a === chip || h.charAt(0) === '#') return;
      try {
        var x = new URL(h, location.href);
        if (x.origin !== location.origin) return;
        x.searchParams.set('amigos', '1');
        a.setAttribute('href', x.pathname + x.search + x.hash);
      } catch (e) { /* un enlace raro: tal cual */ }
    });
    document.querySelectorAll('form[method="get"], form[method="GET"]').forEach(function (f) {
      if (f.querySelector('input[name="amigos"]')) return;
      var i = document.createElement('input');
      i.type = 'hidden'; i.name = 'amigos'; i.value = '1';
      f.appendChild(i);
    });

    // Lo que pintó el servidor (resumen, tarjetas, páginas, final) se
    // esconde; «Más formas de explorar» se queda. En Descubre (el feed, con la
    // barra encima de la foto) se esconde el feed entero y la lista va en su
    // sitio, con la página en su aspecto normal.
    var ocultos = [];
    var el = barra.nextElementSibling;
    var destino = barra.getAttribute('data-amigos-resultados');
    var feedDestino = destino ? document.querySelector(destino) : null;
    var caja = document.createElement('section');
    caja.className = 'amigos-resultados';
    caja.setAttribute('aria-live', 'polite');
    caja.innerHTML = '<p class="esq tarjetas" role="status">' + esc(T.cargando) + '</p>';
    if (feedDestino) {
      ocultos.push(feedDestino);
      document.querySelectorAll('.feed-nav, .feed-fondo').forEach(function (x) { ocultos.push(x); });
      document.body.classList.remove('pagina-feed');
      document.body.classList.add('feed-amigos');
      feedDestino.parentNode.insertBefore(caja, feedDestino);
    } else {
      while (el && !el.matches('.mas-formas, script, footer')) {
        if (!el.matches('#cercaErr, .aviso-error, [data-cerca-aviso]')) ocultos.push(el);
        el = el.nextElementSibling;
      }
      barra.parentNode.insertBefore(caja, ocultos[0] || el || null);
    }
    ocultos.forEach(function (x) { x.hidden = true; });

    var precio = de('precio', 'price');
    var orden = de('orden', 'sort');
    // «Cerca de mí» va como su celda (assets/celda.js): el centro, con el
    // radio más media diagonal; lo de más lejos de tu punto (si este
    // navegador lo sabe) se quita aquí, sin mandarlo.
    var KCe = window.KlendarCelda;
    var cel = String(q.get('celda') || q.get('cell') || '');
    var pc = KCe && KCe.valida(cel) ? KCe.centro(cel) : null;
    var lat = pc ? pc.lat : NaN;
    var lng = pc ? pc.lng : NaN;
    var cerca = isFinite(lat) && isFinite(lng);
    var km = parseInt(q.get('km'), 10);
    var aqui = null;
    try {
      var gg = JSON.parse(localStorage.getItem('klendar.cerca') || 'null');
      if (pc && gg && Date.now() - gg.t < 6 * 3600e3 && KCe.de(gg.lat, gg.lng) === cel) aqui = gg;
    } catch (x) { aqui = null; }
    var v = ventana(de('cuando', 'when'));
    var params = {
      p_kind: /^(ofertas|offers)$/.test(tipo) ? 'flash_offer' : /^(eventos|events)$/.test(tipo) ? 'future_event' : null,
      p_max_price_cents: /^(gratis|free)$/.test(precio) ? 0 : /^\d{1,3}$/.test(precio) ? Number(precio) * 100 : null,
      p_discount_only: de('descuento', 'discount') === '1',
      p_open_now: de('abierto', 'open') === '1',
      // «Recomendado» (de serie, sin escribir) es lo más nuevo por debajo.
      p_sort: /^(cerca|nearest)$/.test(orden) ? 'nearest' : /^(pronto|soonest)$/.test(orden) ? 'soonest' : 'newest',
      p_from: v[0] ? v[0].toISOString() : null,
      p_until: v[1] ? v[1].toISOString() : null,
    };
    if (cerca) {
      params.p_lat = lat; params.p_lng = lng;
      // Sin `km` en la dirección es la de serie, 5 km (como la página); con
      // la barra, de 1 a 100 km.
      params.p_radius_m = (isFinite(km) ? Math.min(Math.max(km, 1), 100) : 5) * 1000 + KCe.margenM(cel);
    }
    var radio = (isFinite(km) ? Math.min(Math.max(km, 1), 100) : 5) * 1000;
    // Las categorías y lo de «El sitio», «Para quién», «Más», ¿Qué? y el
    // momento, tal cual los pide la página (`data-amigos-params`).
    var mf = {};
    try { mf = JSON.parse(barra.getAttribute('data-amigos-params') || '{}') || {}; } catch (x) { mf = {}; }
    if (Array.isArray(mf.traits) && mf.traits.length) params.p_traits = mf.traits;
    if (Array.isArray(mf.cats) && mf.cats.length) params.p_categories = mf.cats;
    var ciudad = de('ciudad', 'city').toLowerCase();
    var busca = de('q').toLowerCase();
    var sinTildes = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); };

    Promise.all([
      sb.rpc('friends_plans_feed', params),
      sb.rpc('my_friends').then(function (r) { return r.data; }, function () { return null; }),
    ]).then(function (r) {
      if (r[0].error) throw r[0].error;
      var filas = (r[0].data || []).filter(function (o) {
        if (ciudad && String(o.city || '').toLowerCase() !== ciudad) return false;
        if (busca && sinTildes(o.title + ' ' + (o.business_name || '')).indexOf(sinTildes(busca)) < 0) return false;
        if (aqui && o.lat != null && o.lng != null && isFinite(o.lat) && isFinite(o.lng) && KCe.metros(aqui.lat, aqui.lng, Number(o.lat), Number(o.lng)) > radio) return false;
        return true;
      });
      var amigos = r[1] && r[1].friends ? r[1].friends.length : -1;
      if (filas.length) {
        caja.innerHTML = '<div class="resumen"><h2 class="resumen-n">' + esc(T.total(filas.length)) + '</h2></div>' +
          '<div class="olist">' + filas.map(tarjetaDeAmigos).join('') + '</div>';
        return;
      }
      var sinAmigos = amigos === 0;
      // «Quitar»: esta misma página sin el filtro.
      var otra = new URL(location.href);
      otra.searchParams.delete('amigos');
      caja.innerHTML = '<section class="vacio"><h2>' + esc(sinAmigos ? T.sinT : T.vacioT) + '</h2>' +
        '<p>' + esc(sinAmigos ? T.sinB : T.vacioB) + '</p><div class="vacio-botones">' +
        '<a class="pill accent" href="' + esc(cuenta(sinAmigos ? 'amigos/anadir' : 'amigos')) + '">' + esc(sinAmigos ? T.anadir : T.verAmigos) + '</a>' +
        '<a class="pill" href="' + esc(otra.pathname + otra.search) + '">' + esc(T.quitar) + '</a></div></section>';
    }).catch(function () {
      // Sin red o algo raro: se vuelve a enseñar lo de siempre.
      caja.remove();
      ocultos.forEach(function (x) { x.hidden = false; });
      if (feedDestino) { document.body.classList.add('pagina-feed'); document.body.classList.remove('feed-amigos'); }
      toast(T.oops, true);
    });
  }

  // ── Tarjetas: qué amigos van a cada una ─────────────────────────────────
  function enTarjetas(sb) {
    var ids = [];
    for (var i = 0; i < tarjetas.length; i++) {
      var id = tarjetas[i].getAttribute('data-o');
      if (UUID.test(id || '') && ids.indexOf(id) < 0) ids.push(id);
    }
    // friends_going mira hasta 60 de una vez.
    for (var j = 0; j < ids.length; j += 60) {
      sb.rpc('friends_going', { p_offers: ids.slice(j, j + 60) }).then(function (res) {
        (res.data || []).forEach(function (fila) {
          if (!fila || !(fila.friends || []).length) return;
          document.querySelectorAll('[data-o="' + fila.offer_id + '"]').forEach(function (card) {
            if (card.querySelector('.quien-va')) return;
            // Las tarjetas de publicación (functions/_lib/tarjeta.js) traen su hueco.
            var cuerpo = card.querySelector('.tj-amigos') || card.querySelector('.ocard-body') || card;
            var linea = document.createElement('span');
            linea.className = 'quien-va mini';
            linea.innerHTML = quienVa(fila.friends, fila.total);
            cuerpo.appendChild(linea);
          });
        });
      }, function () { /* sin red: sin la línea */ });
    }
  }

  // ── Lo tuyo en cada tarjeta: «Ver tu código», «Ya la canjeaste» ─────────
  // La página va en caché y no sabe quién mira: aquí, con tu sesión, lo
  // dice la base (`my_offer_states`, migración 20261289800000 de la app),
  // con los ids de las tarjetas que hay (hasta 300 por llamada). Lo que
  // llega después (la página siguiente de Descubre, «Van mis amigos») se
  // mira al llegar; al volver a la pestaña (o con «Atrás» desde tu código)
  // se pregunta otra vez, por si lo has canjeado mientras.
  var QR = 'M3 11h8V3H3v8zm2-6h4v4H5V5zM3 21h8v-8H3v8zm2-6h4v4H5v-4zM13 3v8h8V3h-8zm6 6h-4V5h4v4zM19 19h2v2h-2zM13 13h2v2h-2zM15 15h2v2h-2zM13 17h2v2h-2zM15 19h2v2h-2zM17 17h2v2h-2zM17 13h2v2h-2zM19 15h2v2h-2z';
  var ENTRADA = 'M22 10V6c0-1.11-.9-2-2-2H4c-1.1 0-1.99.89-1.99 2v4c1.1 0 1.99.9 1.99 2s-.89 2-2 2v4c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2v-4c-1.1 0-2-.9-2-2s.9-2 2-2zm-2-1.46c-1.19.69-2 1.99-2 3.46s.81 2.77 2 3.46V18H4v-2.54c1.19-.69 2-1.99 2-3.46 0-1.48-.8-2.77-1.99-3.46L4 6h16v2.54zM11 15h2v2h-2zm0-4h2v2h-2zm0-4h2v2h-2z';
  var HECHA = 'M16.59 7.58 10 14.17l-3.59-3.58L5 12l5 5 8-8zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8z';
  function icono(d, s) {
    return '<svg class="ic" viewBox="0 0 24 24" width="' + s + '" height="' + s + '" aria-hidden="true"><path fill="currentColor" d="' + d + '"/></svg>';
  }

  function misEstados(sb) {
    var feedEl = document.getElementById('feed');
    var relojes = {};
    function pide(cards) {
      var ids = [];
      cards.forEach(function (c) {
        var id = c.getAttribute('data-o');
        if (UUID.test(id || '') && ids.indexOf(id) < 0) ids.push(id);
      });
      for (var j = 0; j < ids.length; j += 300) {
        (function (lote) {
          sb.rpc('my_offer_states', { p_offers: lote }).then(function (res) {
            if (!res || res.error) return;
            var por = {};
            (res.data || []).forEach(function (f) { if (f && f.offer_id) por[f.offer_id] = f; });
            lote.forEach(function (id) {
              document.querySelectorAll('[data-o="' + id + '"]').forEach(function (card) { pinta(card, por[id] || null); });
            });
          }, function () { /* sin red: las tarjetas tal cual */ });
        })(ids.slice(j, j + 300));
      }
    }
    function pinta(card, f) {
      var id = card.getAttribute('data-o');
      var vivo = !!f && f.state === 'code' && Date.parse(f.expires_at) > Date.now();
      var estado = vivo ? 'code' : f && f.state === 'used_up' ? 'used_up' : '';
      card.setAttribute('data-mio', estado);
      // Descubre: lo que ya no puedes volver a sacar, fuera (como la app).
      if (estado === 'used_up' && feedEl && feedEl.contains(card)) { card.remove(); return; }
      var cta = card.querySelector('.tj-cta:not(.tj-mio)');
      var viejo = card.querySelector('.tj-mio');
      if (viejo) viejo.remove();
      var fila = card.querySelector('.tj-mio-fila');
      if (fila) fila.remove();
      if (cta) cta.hidden = false;
      clearTimeout(relojes[id]);
      if (!estado) return;
      var evento = f.kind === 'future_event';
      var texto = estado === 'code' ? (evento ? T.myTicket : T.myCode) : (evento ? T.mineUsedEvent : T.mineUsed);
      var dib = estado === 'code' ? (evento ? ENTRADA : QR) : HECHA;
      var el;
      if (estado === 'code') {
        // Por encima del enlace de la tarjeta (que lleva a la ficha): este
        // lleva a tu código, en grande.
        el = document.createElement('a');
        el.href = cuenta('codigo/' + id);
      } else {
        el = document.createElement('span');
      }
      if (cta) {
        // En lugar del botón, con su misma forma (y su plantilla).
        el.className = cta.className + ' tj-mio ' + (estado === 'code' ? 'tj-mio--codigo' : 'tj-mio--hecha');
        el.innerHTML = icono(dib, 18) + '<span>' + esc(texto) + '</span>';
        cta.hidden = true;
        cta.parentNode.insertBefore(el, cta.nextSibling);
      } else {
        // La fila de un día (la agenda) no lleva botón: una línea debajo.
        el.className = 'tj-mio tj-mio-chip ' + (estado === 'code' ? 'tj-mio--codigo' : 'tj-mio--hecha');
        el.innerHTML = icono(dib, 16) + '<span>' + esc(texto) + '</span>';
        var linea = document.createElement('p');
        linea.className = 'tj-mio-fila';
        linea.appendChild(el);
        var donde = card.querySelector('.tj-cuerpo') || card.querySelector('.tj-panel') || card;
        donde.appendChild(linea);
      }
      // Cuando caduca el código, otra vez (vuelve a «Conseguir el código» o
      // pasa a «Ya la canjeaste»).
      if (estado === 'code') {
        var falta = Date.parse(f.expires_at) - Date.now();
        if (falta < 6 * 3600e3) relojes[id] = setTimeout(function () { pide([card]); }, falta + 1000);
      }
    }
    pide(Array.prototype.slice.call(document.querySelectorAll('[data-o]')));
    // Lo que llega después: la página siguiente de Descubre, «Van mis amigos».
    if ('MutationObserver' in window) {
      var nuevas = [];
      var espera = null;
      new MutationObserver(function (cambios) {
        cambios.forEach(function (c) {
          Array.prototype.forEach.call(c.addedNodes, function (n) {
            if (n.nodeType !== 1) return;
            if (n.hasAttribute('data-o') && !n.hasAttribute('data-mio')) nuevas.push(n);
            Array.prototype.forEach.call(n.querySelectorAll('[data-o]:not([data-mio])'), function (x) { nuevas.push(x); });
          });
        });
        if (!nuevas.length || espera) return;
        espera = setTimeout(function () { var l = nuevas; nuevas = []; espera = null; pide(l); }, 120);
      }).observe(document.body, { childList: true, subtree: true });
    }
    // Al volver (otra pestaña, o «Atrás» desde tu código): otra vez.
    var ultima = Date.now();
    function otraVez() {
      if (Date.now() - ultima < 10000) return;
      ultima = Date.now();
      pide(Array.prototype.slice.call(document.querySelectorAll('[data-o]')));
    }
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') otraVez(); });
    window.addEventListener('pageshow', function (e) { if (e.persisted) { ultima = 0; otraVez(); } });
  }

  // ── Ficha: quién va, «Vas» y las invitaciones ───────────────────────────
  function social(sb) {
    var id = ficha.getAttribute('data-offer');
    if (!UUID.test(id || '')) return;
    // 'codigo' | 'reservar' en lo que tiene código o reserva.
    var conCodigo = ficha.getAttribute('data-codigo');
    var voy = document.getElementById('voy');
    var nota = document.getElementById('voy-auto');
    var pista = document.getElementById('voy-pista');
    var linea = document.getElementById('quien-va');
    var caja = document.getElementById('invita');
    var cambiando = false;

    function pinta(d) {
      if (!d || d.ok === false || !d.visible) return;
      if (linea) {
        var hay = (d.friends || []).length > 0;
        linea.innerHTML = hay ? quienVa(d.friends, d.total) : '';
        linea.hidden = !hay;
      }
      if (voy) {
        var texto = voy.querySelector('span');
        // Como botón principal, «Vas» va en tinta (lo seleccionado), no en
        // el color del botón principal.
        if (voy.classList.contains('big')) voy.classList.toggle('accent', !d.going);
        voy.classList.toggle('on', !!d.going);
        if (texto) texto.textContent = d.going ? T.youGo : T.going;
        voy.setAttribute('href', cuenta('voy/' + id + (d.going ? '?quitar=1' : '')));
        if (d.going) { voy.title = T.remove; voy.setAttribute('aria-label', T.remove); } else {
          voy.removeAttribute('title'); voy.removeAttribute('aria-label');
        }
      }
      if (nota) {
        nota.textContent = d.auto ? (T.auto[d.auto] || '') : '';
        nota.hidden = !d.auto;
      }
      if (pista) pista.hidden = !!d.going;
      pintaInvitacion(d);
    }

    function pintaInvitacion(d) {
      if (!caja) return;
      var invs = d.invites || [];
      if (!invs.length) { caja.hidden = true; caja.innerHTML = ''; return; }
      var quienes = [];
      invs.forEach(function (i) { if (i.from && !quienes.some(function (q) { return q.id === i.from.id; })) quienes.push(i.from); });
      var titulo = invs.length > 1 ? T.invN(nombre(invs[0].from), invs.length - 1) : T.inv1(nombre(invs[0].from));
      var pendientes = invs.filter(function (i) { return !i.response; });
      var todasNo = invs.every(function (i) { return i.response === 'declined'; });
      // Dijo «Voy» pero ya no va (anuló el código, quitó «Voy»): se vuelve a
      // preguntar.
      var yaNoVa = !d.going && invs.some(function (i) { return i.response === 'going'; });
      var botones = pendientes.length || cambiando || yaNoVa
        ? '<button type="button" class="pill accent" data-r="1">' + esc(T.yes) + '</button>' +
          '<button type="button" class="pill" data-r="0">' + esc(T.no) + '</button>'
        : '<span class="invita-estado">' + esc(todasNo ? T.saidNo : T.saidYes) + '</span>' +
          '<button type="button" class="linkbtn" data-cambiar>' + esc(T.change) + '</button>';
      // Bloquear a quien invita (el primero): «Tu cuenta» pregunta antes.
      var de = invs[0].from && UUID.test(invs[0].from.id || '') ? invs[0].from.id : '';
      var bloquear = de
        ? '<a class="denuncia" rel="nofollow" href="' + esc(cuenta('bloquear/' + de)) + '">' + esc(T.block(nombre(invs[0].from))) + '</a>'
        : '';
      // «Ya tengo plaza para ti» (revisión 3-12, A25): su «Voy» ocupa la plaza.
      var conPlaza = invs.some(function (i) { return i.place === true; });
      caja.innerHTML = '<p class="invita-cab">' + pila(quienes) + '<b>' + esc(titulo) + '</b></p>' +
        (conPlaza ? '<p class="muted invita-plaza">' + esc(T.placeForYou) + '</p>' : '') +
        '<div class="invita-acc">' + botones + '</div>' + bloquear;
      caja.hidden = false;
      var cambiar = caja.querySelector('[data-cambiar]');
      if (cambiar) cambiar.onclick = function () { cambiando = true; pintaInvitacion(d); };
      Array.prototype.forEach.call(caja.querySelectorAll('[data-r]'), function (b) {
        b.onclick = function () { contesta(d, b.getAttribute('data-r') === '1'); };
      });
    }

    function contesta(d, va) {
      var invs = d.invites || [];
      // Con plaza de quien invitó (A25), «Voy» la ocupa: no hay que reservar.
      var conPlaza = invs.filter(function (i) { return i.place === true && i.response !== 'declined'; })[0];
      // Con código o reserva, «Voy» es conseguirlo: al tenerlo, la base
      // contesta la invitación y avisa a quien invitó.
      if (va && conCodigo && !conPlaza) {
        location.href = cuenta(conCodigo + '/' + id);
        return;
      }
      var todos = caja.querySelectorAll('button');
      Array.prototype.forEach.call(todos, function (b) { b.disabled = true; });
      var trabajo;
      if (va) {
        // Uno basta: «Voy» contesta a todas las invitaciones de esta publicación.
        var primera = conPlaza || invs.filter(function (i) { return i.response !== 'going'; })[0] || invs[0];
        trabajo = sb.rpc('answer_invite', { p_invite: primera.id, p_going: true }).then(comprueba)
          .then(function (r) {
            if (r && r.place) { toast(T.goingPlace); return null; }
            return sb.rpc('my_consents')
              // «Tus amigos verán que vas» solo con el permiso encendido y
              // fuera de un sitio sensible (P08, A-50).
              .then(function (c) { toast(c && c.data && c.data.share_plans === true && !d.sensitive ? T.doneShare : T.doneNoShare); });
          }, function (e) {
            // La plaza ya no está: a reservar la suya.
            if (conPlaza && conCodigo && e && e.clave === 'needs_code') {
              toast(T.placeGone);
              location.href = cuenta(conCodigo + '/' + id);
              return new Promise(function () {});
            }
            throw e;
          });
      } else {
        var cuales = invs.filter(function (i) { return i.response !== 'declined'; });
        trabajo = Promise.all(cuales.map(function (i) {
          return sb.rpc('answer_invite', { p_invite: i.id, p_going: false }).then(comprueba);
        })).then(function () { toast(T.declined); });
      }
      trabajo.then(function () {
        cambiando = false;
        return recarga();
      }, function (e) {
        toast(e && e.clave === 'not_available' ? T.gone : T.oops, true);
        Array.prototype.forEach.call(todos, function (b) { if (b.isConnected) b.disabled = false; });
      });
    }

    function comprueba(res) {
      var d = res && res.data;
      if (res && res.error) throw { clave: res.error.message };
      if (d && d.ok === false) throw { clave: d.error };
      return d;
    }

    function recarga() {
      return sb.rpc('offer_friends', { p_offer: id }).then(function (res) { pinta(res.data); }, function () {});
    }
    recarga();
  }
})();
