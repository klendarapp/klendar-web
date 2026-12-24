// «Ahora mismo» en la portada: las próximas publicaciones de verdad.
//
// La portada contaba lo que es Klendar pero no enseñaba ni una sola cosa
// real. Esto trae las que vienen en la ciudad con más movimiento y las pinta
// debajo del titular. Si no hay nada o falla la conexión, **la sección no
// aparece**: mejor sin sección que con un hueco vacío.
//
// Solo lee datos públicos (los mismos que la agenda) con la clave publicable
// de `/config.js`. No pide ubicación ni pone cookies.
// Los idiomas nuevos de la web pública (§4zzz-web8): con assets/web-idioma.js, su diccionario; sin él, español o inglés, como siempre.
globalThis.KLW = globalThis.KLW || { t: (en, es, ing, v) => (globalThis.KL_WEB ? globalThis.KL_WEB.t(en, es, ing, v) : String(en ? ing : es).replace(/\{(\d+)\}/g, (m, k) => (v && v[k] !== undefined ? v[k] : m))), r: (en, es, ing) => (globalThis.KL_WEB ? globalThis.KL_WEB.r(en, es, ing) : en ? ing : es), o: (en, es, ing) => (globalThis.KL_WEB ? globalThis.KL_WEB.o(en, es, ing) : en ? ing : es) };
(() => {
  'use strict';

  const env = window.KLENDAR_ENV || {};
  const seccion = document.getElementById('ahora');
  const lista = document.getElementById('liveList');
  if (!env.url || !env.key || !seccion || !lista) return;

  const en = (document.documentElement.lang === 'en' || Boolean(globalThis.KL_WEB));
  const LOC = KLW.t(en, 'es-ES', 'en-GB');
  const MAX = 4;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (c, cur = 'EUR') => (c == null ? '' : (c / 100)
    .toLocaleString(KLW.t(en, 'es-ES', 'en-IE'), { style: 'currency', currency: cur }));
  // «−20 %» / «−20%», como `descuento` de assets/tarjeta.js (y la app).
  const descuento = (v) => `−${(Number(v) / 100).toLocaleString(LOC, { style: 'percent', maximumFractionDigits: 2 }).replace(/\u202f/g, '\u00a0')}`;
  // Cada hora, la de su negocio (Canarias va una por detrás): ver
  // `/assets/zona.js`. Si no ha cargado, Madrid.
  const KZ = window.KlendarZona;
  const fecha = (iso, tz, conHora) => {
    const op = { weekday: 'short', day: 'numeric', month: 'short', ...(conHora ? { hour: '2-digit', minute: '2-digit' } : {}) };
    if (KZ) return KZ.fmt(iso, tz, LOC, op);
    try {
      return new Intl.DateTimeFormat(LOC, { timeZone: 'Europe/Madrid', ...op }).format(new Date(iso));
    } catch { return ''; }
  };
  const hora = (iso, tz) => fecha(iso, tz, true).slice(-5);
  // Sin hora, el día entero (de 00:00 a 23:59, como llega la agenda pública):
  // solo el día, como las fichas y listas de la web (`_lib/views.js`) y la app.
  const cuando = (o, tz) => {
    const diaEntero = o.event_end_at && /^0?0[:.]00$/.test(hora(o.starts_at, tz))
      && /^23[:.]59$/.test(hora(o.event_end_at, tz));
    return fecha(o.starts_at, tz, !diaEntero);
  };
  const etiqueta = (d, price, cur) => {
    if (d) {
      if (d.type === 'percent') return descuento(d.value);
      if (d.type === 'fixed') return money(Math.round(Number(d.value) * 100), d.currency || cur);
      if (d.type === '2x1') return '2x1';
      if (d.type === 'free') return KLW.t(en, 'Gratis', 'Free');
      if (d.type === 'other' && d.value) return String(d.value);
    }
    return money(price, cur);
  };
  // (La genérica de la agenda pública no es una foto: assets/tarjeta.js, `arteDe`.)
  const foto = (imgs) => (imgs || []).find((u) => !/\.(mp4|mov|webm)(\?|$)/i.test(u) && !/\/business-images\/agenda\//.test(u));

  const rpc = async (fn, body) => {
    const r = await fetch(`${env.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: env.key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
    });
    return r.ok ? r.json() : null;
  };

  const base = KLW.r(en, '', '/en');

  // La agenda pública sin foto lleva el mismo diseño que en Descubre y en la
  // app (el color de su categoría y su icono: `arteDe`/`arteHtml` de
  // /assets/tarjeta.js), no un hueco en blanco. Se pide solo si hace falta
  // (la sección va debajo del titular; la portada no lo carga de entrada).
  const cargar = (tag, attrs) => new Promise((listo) => {
    const el = Object.assign(document.createElement(tag), attrs);
    el.onload = listo; el.onerror = listo;
    document.head.appendChild(el);
  });
  let tarjetaJs = null;
  const conArte = () => tarjetaJs || (tarjetaJs = Promise.all([
    cargar('link', { rel: 'stylesheet', href: '/assets/tarjeta.css?v=20261126p1p2' }),
    globalThis.KlendarTarjeta ? null : cargar('script', { src: '/assets/tarjeta.js?v=20261224d' }),
    // Sin foto, el hueco de siempre (§4zzz-sinfoto).
    globalThis.KlendarSinFoto ? null : cargar('script', { src: '/assets/sin-foto.js?v=1' }),
  ]).then(() => globalThis.KlendarTarjeta || null));

  /** La zona de cada negocio (la agenda no trae coordenadas). */
  const zonas = async (ids) => {
    const unicos = [...new Set(ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id || '')))];
    if (!unicos.length || !KZ) return new Map();
    try {
      const r = await fetch(`${env.url}/rest/v1/businesses?select=id,time_zone&id=in.(${unicos.join(',')})`, {
        headers: { apikey: env.key },
      });
      const filas = r.ok ? await r.json() : [];
      return new Map((Array.isArray(filas) ? filas : []).map((f) => [f.id, f.time_zone]));
    } catch { return new Map(); }
  };

  const enlaceAgenda = (ciudad) => `${base}${en ? '/whats-on/' : '/agenda/'}${encodeURIComponent(ciudad.toLowerCase())}`;

  // `vigente`: si entretanto se ha elegido otra ciudad, esta ya no pinta
  // (si no, la respuesta que llegaba tarde dejaba la lista de otra ciudad).
  // `nombre`: la ciudad elegida en el selector. Si no tiene nada, se dice
  // (P2, §4zzz-revweb, Iván 26-11; antes el selector volvía solo a la de
  // antes). Sin él (al cargar), sin nada no hay sección.
  async function pintar(ciudad, vigente = () => true, nombre = null) {
    const items = await rpc('public_city_agenda', { p_city: ciudad, p_limit: MAX });
    if (!Array.isArray(items) || !vigente()) return false;
    if (!items.length) {
      if (!nombre) return false;
      lista.innerHTML = `<p class="live-vacio" style="grid-column:1/-1;margin:0">${KLW.t(en, 'Nada publicado en {0} en los próximos días.', 'Nothing posted in {0} in the next few days.', [esc(nombre)])} <a href="${enlaceAgenda(ciudad)}">${KLW.t(en, 'Ver la agenda', 'See what&#39;s on')}</a></p>`;
      const todas = document.getElementById('liveAll');
      if (todas) todas.href = enlaceAgenda(ciudad);
      return true;
    }
    // A la vez: las zonas horarias y el arte de las que no tienen foto no
    // dependen la una del otro (§4zzz-cargas).
    const [tz, KT] = await Promise.all([
      zonas(items.slice(0, MAX).map((o) => o.business_id)),
      items.slice(0, MAX).some((o) => !foto(o.images)) ? conArte() : null,
    ]);
    if (!vigente()) return false;
    const sinFoto = (o) => {
      const cat = KT && KT.arteDe(o);
      return cat ? `<span class="ph" style="position:relative">${KT.arteHtml(cat)}</span>` : '<span class="ph">✦</span>';
    };

    lista.innerHTML = items.slice(0, MAX).map((o) => {
      const img = foto(o.images);
      const tag = etiqueta(o.discount, o.price_cents, o.currency);
      return `<a class="tarjeta" href="${base}/o/${esc(o.id)}">
        ${img ? `<img src="${esc(img)}" alt="" loading="lazy" decoding="async">` : sinFoto(o)}
        <span class="tarjeta-cuerpo">
          <b>${esc(o.title)}</b>
          <span class="muted">${esc(o.business_name || '')}</span>
          <span class="tarjeta-meta">
            ${tag ? `<span class="tag">${esc(tag)}</span>` : ''}
            <span>${esc(cuando(o, tz.get(o.business_id)))}</span>
          </span>
        </span>
      </a>`;
    }).join('');

    const todas = document.getElementById('liveAll');
    if (todas) todas.href = enlaceAgenda(ciudad);
    return true;
  }

  (async () => {
    const ciudades = (await rpc('public_cities')) || [];
    if (!Array.isArray(ciudades) || !ciudades.length) return;

    // La primera es la que más se mueve, no la más cercana: aquí no se pide
    // la ubicación de nadie. Si hay varias, que se pueda cambiar.
    // Por su slug (`public_cities`), con el nombre a la vista.
    const inicial = ciudades[0].slug || ciudades[0].city;

    // «Qué hacer hoy en Madrid · Valencia…» del titular: el «hoy» de cada una
    // (/hoy/madrid/), que enlaza a su vez con la semana y las categorías.
    const enlaces = document.getElementById('liveCiudades');
    if (enlaces) {
      enlaces.innerHTML = ciudades.filter((c) => c.city).slice(0, 5).map((c) => `<a href="${base}${en ? '/today/' : '/hoy/'}${encodeURIComponent(String(c.slug || c.city).toLowerCase())}">${esc(c.city)}</a>`).join('');
    }

    if (!await pintar(inicial)) return;

    const donde = document.getElementById('liveCity');
    if (donde) {
      if (ciudades.length > 1) {
        // Como una píldora (el selector del sistema medía 20 px de alto y
        // salía en claro también en oscuro); 44 px para el dedo.
        donde.innerHTML = `<select id="liveSelect" aria-label="${KLW.t(en, 'Ciudad', 'City')}" style="font:700 15px/1.2 var(--display);color:var(--ink);background-color:var(--elevated);border:1px solid var(--field-border);border-radius:999px;padding:0 12px;min-height:44px;margin-left:6px;vertical-align:middle;cursor:pointer;color-scheme:light dark;letter-spacing:0">`
          + ciudades.map((c) => `<option value="${esc(c.slug || c.city)}">${esc(c.city)}</option>`).join('')
          + '</select>';
        // Otra ciudad: si no llega (sin red), el selector vuelve a la que se
        // ve (antes decía una y enseñaba la otra); si no tiene nada, se dice.
        const nombreDe = (slug) => (ciudades.find((c) => (c.slug || c.city) === slug) || {}).city || slug;
        const sel = document.getElementById('liveSelect');
        let pintada = inicial;
        let turno = 0;
        sel.onchange = async () => {
          const yo = ++turno;
          const ciudad = sel.value;
          let bien = false;
          try { bien = await pintar(ciudad, () => yo === turno, nombreDe(ciudad)); } catch { /* sin red */ }
          if (yo !== turno) return;
          if (bien) pintada = ciudad;
          else sel.value = pintada;
        };
      } else {
        donde.textContent = KLW.t(en, 'en {0}', 'in {0}', [ciudades[0].city]);
      }
    }
    seccion.hidden = false;
  })().catch(() => { /* sin conexión: la sección se queda escondida */ });
})();
