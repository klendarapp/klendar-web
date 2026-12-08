/* El mapa de Explorar: cómo se juntan los puntos (igual que la app,
 * `lib/features/map/domain/map_grouping.dart`, 2026-10-25) y el mapa de
 * Planes.
 *
 * Lo mismo para el servidor y las pruebas (`import KA from
 * '../../assets/mapa.js'`) y para el navegador (script clásico,
 * `window.KlendarAgrupa`):
 *
 * 1. **Sitios** (`sitios`): lo que está en el mismo punto (a menos de 15 m)
 *    es un solo sitio. Por mucho zoom que se haga no se separa (los planes
 *    de un local, o los de la agenda pública en una biblioteca, tienen las
 *    mismas coordenadas), así que no se agrupa: es un marcador con «N planes»
 *    que, al tocarlo, abre su lista por partes.
 * 2. **Grupos** (`agrupa`): sitios distintos que a este zoom se pisarían en
 *    pantalla (a menos de 60 px de lejos, por debajo del zoom 14, y de 48 de
 *    cerca: `radioPara`). Al tocar uno, el mapa se acerca justo hasta
 *    separarlos (`zoomQueSepara`). Desde el zoom 17 ya no se agrupa nada.
 * 3. **Nombres**: desde el zoom 15, en una línea (22 caracteres, con «…») y
 *    solo si no chocan con otro nombre o marcador (manda el sitio con más
 *    planes), como los símbolos de Mapbox en la app.
 *
 * El número dice siempre lo mismo: en Planes, planes; en Sitios, sitios.
 * Burbujas e insignias en tinta (en oscuro, al revés): el coral es de las
 * ofertas.
 */
(function () {
  'use strict';

  const METROS_SITIO = 15;
  /** Radio de agrupación: de lejos se agrupa antes; de cerca, lo justo para
   *  que dos marcadores (32 px) no se pisen. */
  const radioPara = (z) => (z < 14 ? 60 : 48);
  const ZOOM_MAX_GRUPOS = 17;
  const ZOOM_NOMBRES = 15;
  const MAX_NOMBRE = 22;
  /** Un nombre en una línea: recortado con «…» si es largo. */
  const corto = (t) => {
    const n = String(t || '').trim();
    return n.length <= MAX_NOMBRE ? n : `${n.slice(0, MAX_NOMBRE - 1).trimEnd()}…`;
  };

  /** Metros entre dos puntos (aproximado: sobra para unos metros). */
  function metros(lat1, lng1, lat2, lng2) {
    const rad = Math.PI / 180;
    const x = (lng2 - lng1) * rad * Math.cos(((lat1 + lat2) / 2) * rad);
    const y = (lat2 - lat1) * rad;
    return 6371000 * Math.sqrt(x * x + y * y);
  }

  /** Junta lo del mismo punto: [{ lat, lng, items }] (cada item con lat y
   *  lng; el primero manda en la posición). */
  function sitios(puntos, m = METROS_SITIO) {
    const out = [];
    for (const p of puntos || []) {
      const s = out.find((x) => metros(x.lat, x.lng, p.lat, p.lng) <= m);
      if (s) s.items.push(p);
      else out.push({ lat: p.lat, lng: p.lng, items: [p] });
    }
    return out;
  }

  /** Píxeles lógicos (Web Mercator, teselas de 512, como Mapbox). */
  function px(lat, lng, z) {
    const escala = 512 * Math.pow(2, z);
    const la = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
    return {
      x: ((lng + 180) / 360) * escala,
      y: ((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2) * escala,
    };
  }

  /** Agrupa los sitios que se pisarían a zoom [z]: [{ lat, lng, sitios }]. */
  function agrupa(lista, z, radio = radioPara(z), zMax = ZOOM_MAX_GRUPOS) {
    if (z >= zMax) return lista.map((s) => ({ lat: s.lat, lng: s.lng, sitios: [s] }));
    const grupos = [];
    const centros = [];
    for (const s of lista) {
      const p = px(s.lat, s.lng, z);
      const i = centros.findIndex((c) => Math.hypot(c.x - p.x, c.y - p.y) <= radio);
      if (i < 0) {
        grupos.push({ lat: s.lat, lng: s.lng, sitios: [s] });
        centros.push(p);
        continue;
      }
      const g = grupos[i];
      g.sitios.push(s);
      const n = g.sitios.length;
      centros[i] = { x: centros[i].x + (p.x - centros[i].x) / n, y: centros[i].y + (p.y - centros[i].y) / n };
      g.lat += (s.lat - g.lat) / n;
      g.lng += (s.lng - g.lng) / n;
    }
    // Segunda pasada: al moverse, el centro de un grupo puede acabar a menos
    // del radio de otro (y sus burbujas, una encima de otra). Se juntan hasta
    // que no queda ningún par a menos del radio: a ningún zoom se pisan.
    for (let junta = true; junta;) {
      junta = false;
      for (let i = 0; i < grupos.length && !junta; i++) {
        for (let j = i + 1; j < grupos.length && !junta; j++) {
          if (Math.hypot(centros[i].x - centros[j].x, centros[i].y - centros[j].y) > radio) continue;
          const a = grupos[i];
          const b = grupos[j];
          const na = a.sitios.length;
          const nb = b.sitios.length;
          const n = na + nb;
          centros[i] = { x: (centros[i].x * na + centros[j].x * nb) / n, y: (centros[i].y * na + centros[j].y * nb) / n };
          a.lat = (a.lat * na + b.lat * nb) / n;
          a.lng = (a.lng * na + b.lng * nb) / n;
          a.sitios.push(...b.sitios);
          grupos.splice(j, 1);
          centros.splice(j, 1);
          junta = true;
        }
      }
    }
    return grupos;
  }

  /** La miniatura de una foto de Storage: la de 400 px hecha al subirla
   *  (`<id>-thumb.jpg`, `assets/fotos.js`), sin pedírsela a la transformación
   *  de imágenes de Supabase, que se paga por foto. Si no la tiene (fotos de
   *  antes), el marcador carga la original (`data-original`). Lo que no es de
   *  Storage, los vídeos y las propias miniaturas, tal cual (como
   *  `mapThumbCandidates` en la app). */
  function miniatura(url) {
    const de = '/storage/v1/object/public/business-images/';
    if (typeof url !== 'string' || !url.includes(de)) return url;
    const limpia = url.replace(/[?#].*$/, '');
    if (/(-thumb|-poster|-frame\d+)\.[a-z0-9]+$|\.(mp4|mov|m4v|webm|pdf|gif|svg)$/i.test(limpia)) return url;
    const barra = limpia.lastIndexOf('/');
    const punto = limpia.lastIndexOf('.');
    return `${punto > barra ? limpia.slice(0, punto) : limpia}-thumb.jpg`;
  }

  /** El zoom al que [g] se separa en dos o más, desde [z] (como mucho 17,
   *  donde ya no se agrupa). null si es un solo sitio: no se separa nunca. */
  function zoomQueSepara(g, z) {
    if (g.sitios.length < 2) return null;
    for (let x = Math.floor(z / 0.25) * 0.25 + 0.25; x < ZOOM_MAX_GRUPOS; x += 0.25) {
      if (agrupa(g.sitios, x).length > 1) return x;
    }
    return ZOOM_MAX_GRUPOS;
  }

  /** Planes de un sitio (cada punto del mapa de Planes es un plan) o de un
   *  grupo. */
  const planesDe = (s) => s.items.length;
  const planesDeGrupo = (g) => g.sitios.reduce((n, s) => n + planesDe(s), 0);

  const KA = {
    METROS_SITIO, radioPara, ZOOM_MAX_GRUPOS, ZOOM_NOMBRES, corto, miniatura, metros, sitios, px, agrupa, zoomQueSepara, planesDe, planesDeGrupo,
  };
  globalThis.KlendarAgrupa = KA;
  if (typeof module === 'object' && module && module.exports) module.exports = KA;

  // ── En el navegador ──────────────────────────────────────────────────────
  if (typeof document === 'undefined') return;

  const POR_PARTE = 8;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
  const ICONO = {
    lugar: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z',
    local: 'M20 4H4v2h16V4zm1 10v-2l-1-5H4l-1 5v2h1v6h10v-6h4v6h2v-6h1zm-9 4H6v-4h6v4z',
  };
  const icono = (n, t = 22) => `<svg viewBox="0 0 24 24" width="${t}" height="${t}" aria-hidden="true"><path fill="currentColor" d="${ICONO[n]}"/></svg>`;

  /**
   * La hoja de un sitio dentro del mapa, abajo y a lo ancho (como la de la
   * app): con su propio scroll, nunca se sale del mapa ni queda debajo de la
   * barra de abajo. Se cierra con su ×, con Escape o tocando el mapa. El
   * mapa se mueve para que el sitio quede a la vista, encima de la hoja.
   */
  function abreHoja(m, nodo, lngLat) {
    const caja = m.getContainer();
    caja.querySelectorAll('.hoja-lugar').forEach((h) => h.remove());
    const hoja = document.createElement('div');
    hoja.className = 'hoja-lugar';
    hoja.setAttribute('role', 'dialog');
    hoja.append(nodo);
    caja.append(hoja);
    // Mapbox pide que su logo y la atribución se vean: suben por encima de
    // la hoja mientras está abierta (y la siguen si cambia de alto).
    const sube = () => {
      if (!hoja.isConnected) { if (mide) mide.disconnect(); return; }
      caja.style.setProperty('--hoja-alto', hoja.offsetHeight + 'px');
    };
    const mide = 'ResizeObserver' in window ? new ResizeObserver(sube) : null;
    caja.classList.add('mapa-con-hoja');
    sube();
    if (mide) mide.observe(hoja);
    const cierra = () => {
      hoja.remove();
      if (mide) mide.disconnect();
      if (!caja.querySelector('.hoja-lugar')) {
        caja.classList.remove('mapa-con-hoja');
        caja.style.removeProperty('--hoja-alto');
      }
      m.off('click', cierra);
      document.removeEventListener('keydown', tecla);
    };
    const tecla = (e) => { if (e.key === 'Escape') cierra(); };
    hoja.addEventListener('click', (e) => e.stopPropagation());
    nodo.querySelectorAll('.pl-cerrar').forEach((b) => b.addEventListener('click', cierra));
    document.addEventListener('keydown', tecla);
    setTimeout(() => m.on('click', cierra), 0);
    if (lngLat) {
      // En el móvil la hoja va abajo (el sitio, encima); en el escritorio, a
      // la izquierda (el sitio, a su derecha).
      const deLado = hoja.offsetWidth < caja.clientWidth / 2;
      m.easeTo({
        center: lngLat,
        offset: deLado ? [hoja.offsetWidth / 2, 0] : [0, -hoja.offsetHeight / 2],
        duration: 350,
      });
    }
    const foco = nodo.querySelector('.pl-cerrar');
    if (foco) foco.focus({ preventScroll: true });
    return cierra;
  }

  /**
   * El marcador del mapa, el mismo en Planes y en Sitios (GLOSARIO «El
   * mapa»; en la app, `_buildMarker`): un círculo de 30 px con borde blanco
   * y sombra suave; dentro, el logo o un icono sobre gris claro. El estado,
   * en un anillo con los colores de la identidad: coral solo si tiene una
   * oferta (`oferta`, una oferta), en tinta (en oscuro, blanco) si
   * tiene planes (`planes`) y sin anillo si hoy no tiene nada (`''`). Con [n] > 1,
   * la cifra en una insignia en la esquina. Debajo, su nombre (lo enseña
   * `nombres` si cabe).
   */
  /** Un icono de `assets/iconos-mapa.js`: [grupo] `tipo` (evento, flash,
   *  agenda) o `cat` (el slug de la categoría); sin él, la tienda. */
  function iconoMapa(grupo, clave) {
    const I = globalThis.KlendarIconosMapa || {};
    const d = (I[grupo] || {})[clave] || (I.cat || {}).shop;
    return d ? `<svg viewBox="0 -960 960 960" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>` : icono('local', 16);
  }

  /**
   * [foto]: la foto del marcador (en Planes, la portada del plan; en Sitios,
   * la del negocio o su logo), en miniatura; si no llega, la original y, si
   * tampoco, el icono. [tipo]: en Planes con foto, el icono del tipo de plan
   * en una mini insignia abajo.
   */
  /** [iniciales]: un sitio sin logo ni portada (Sitios, ficha a medias): sus
   * iniciales sobre el gris, en lugar del icono. */
  function marcaEl({ foto, icono: ic, tipo, anillo, n, etiqueta, nombre, prio, iniciales }) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `marca${anillo ? ` anillo-${anillo}` : ''}`;
    el.setAttribute('aria-label', etiqueta);
    el.dataset.prio = String(prio || 0);
    const icono = ic || iconoMapa('cat', 'shop');
    el.innerHTML = `${foto
      ? `<span class="mc-cara"><img src="${esc(miniatura(foto))}" alt="" decoding="async" data-original="${esc(foto)}"></span>`
      : iniciales ? `<span class="mc-cara sin-logo mc-iniciales" aria-hidden="true">${esc(iniciales)}</span>`
        : `<span class="mc-cara sin-logo">${icono}</span>`}${
      foto && tipo ? `<span class="mc-tipo" aria-hidden="true">${tipo}</span>` : ''}${
      n > 1 ? `<span class="mc-n" aria-hidden="true">${n > 99 ? '99+' : n}</span>` : ''}`;
    const img = el.querySelector('.mc-cara img');
    if (img) {
      // Con fundido al llegar; sin miniatura, la original; sin nada, el icono.
      img.addEventListener('load', () => img.classList.add('lista'), { once: true });
      img.addEventListener('error', () => {
        const o = img.dataset.original;
        if (o && img.src !== o) { img.src = o; return; }
        const cara = img.parentElement;
        cara.classList.add('sin-logo');
        cara.innerHTML = icono;
        el.querySelector('.mc-tipo')?.remove();
      });
    }
    if (nombre) {
      const t = document.createElement('span');
      t.className = 'marca-nombre';
      t.textContent = corto(nombre);
      t.hidden = true;
      el.append(t);
    }
    return el;
  }

  /**
   * Una capa de marcadores (Planes o Sitios, con el mismo sistema): junta lo
   * del mismo punto en un sitio y los sitios que se pisan en una burbuja,
   * vuelve a agrupar al cambiar el zoom y pone los nombres que caben.
   * [c]: `cara(s)` → { logo, local, nombre } del sitio; `anillo(s)`;
   * `uno(item)` → el marcador de un sitio con un solo punto (con su
   * tarjeta); `varios(s)` → al tocar un sitio con varios; `etiqueta(s, n)`;
   * `burbuja(n)` → lo que lee el lector en una burbuja.
   * Devuelve `poner(puntos)` para cambiar los puntos (Sitios, al moverse).
   */
  function capa(m, c) {
    const mb = window.mapboxgl;
    let lista = [];
    let marcas = [];
    // Los marcadores por lo que representan: al volver a agrupar, los que
    // siguen igual se quedan (su foto no se vuelve a cargar ni parpadea).
    let porClave = new Map();
    let zoomPintado = -1;
    const clave = (g) => `${g.sitios.length > 1 ? 'g' : 's'}:${g.sitios.map((s) => s.items.map((x) => x.id).join(',')).join('|')}`;

    function nombres() {
      const todos = marcas.map((x) => x.getElement());
      const etiquetas = todos.map((el) => el.querySelector('.marca-nombre')).filter(Boolean);
      etiquetas.forEach((n) => { n.hidden = true; });
      if (m.getZoom() < ZOOM_NOMBRES) return;
      const caras = todos.map((el) => (el.querySelector('.mc-cara') || el).getBoundingClientRect());
      const choca = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const puestos = [];
      etiquetas
        .map((n) => ({ n, prio: Number(n.parentElement.dataset.prio) || 0 }))
        .sort((a, b) => b.prio - a.prio)
        .forEach(({ n }) => {
          n.hidden = false;
          const r = n.getBoundingClientRect();
          const propia = (n.parentElement.querySelector('.mc-cara') || n.parentElement).getBoundingClientRect();
          const otra = (x) => !(x.left === propia.left && x.top === propia.top);
          if (puestos.some((x) => choca(r, x)) || caras.some((x) => otra(x) && choca(r, x))) n.hidden = true;
          else puestos.push(r);
        });
    }

    function burbuja(g) {
      const n = g.sitios.reduce((t, s) => t + s.items.length, 0);
      const el = document.createElement('button');
      el.type = 'button';
      // En tinta; coral solo si dentro hay alguna oferta.
      el.className = `grupo-marca${g.sitios.some((s) => c.anillo(s) === 'oferta') ? ' anillo-oferta' : ''}`;
      el.textContent = String(n > 999 ? '999+' : n);
      el.setAttribute('aria-label', c.burbuja(n));
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const z = zoomQueSepara(g, m.getZoom());
        if (z == null) c.varios(g.sitios[0]);
        else m.easeTo({ center: [g.lng, g.lat], zoom: z, duration: 450 });
      });
      return new mb.Marker({ element: el, anchor: 'center' }).setLngLat([g.lng, g.lat]);
    }

    function sitio(s) {
      if (s.items.length === 1) return c.uno(s.items[0], s);
      const k = c.cara(s);
      const el = marcaEl({
        ...k, anillo: c.anillo(s), n: s.items.length, etiqueta: c.etiqueta(s, s.items.length), prio: s.items.length,
      });
      el.addEventListener('click', (e) => { e.stopPropagation(); c.varios(s); });
      return new mb.Marker({ element: el, anchor: 'center' }).setLngLat([s.lng, s.lat]);
    }

    function pinta() {
      zoomPintado = m.getZoom();
      const nuevos = new Map();
      marcas = agrupa(lista, zoomPintado).map((g) => {
        const k = clave(g);
        const viejo = porClave.get(k);
        if (viejo) {
          porClave.delete(k);
          nuevos.set(k, viejo);
          return viejo.setLngLat([g.lng, g.lat]);
        }
        const nuevo = g.sitios.length > 1 ? burbuja(g) : sitio(g.sitios[0]);
        nuevos.set(k, nuevo);
        return nuevo.addTo(m);
      });
      porClave.forEach((x) => x.remove());
      porClave = nuevos;
      requestAnimationFrame(nombres);
    }
    m.on('zoomend', pinta);
    // Al pellizcar: en cuanto el zoom cambia lo bastante, se vuelve a agrupar
    // (sin esperar a soltar).
    let espera = 0;
    m.on('zoom', () => {
      if (Math.abs(m.getZoom() - zoomPintado) < 0.75 || espera) return;
      espera = setTimeout(() => { espera = 0; pinta(); }, 120);
    });
    return {
      poner(puntos) { lista = sitios(puntos); pinta(); },
      marcaEl,
    };
  }

  /** Cara del sitio: el local (si lo hay) o el primero. */
  const principal = (s) => s.items.find((p) => p.n) || s.items[0];

  /** La cabeza de un sitio (logo o icono). */
  function cara(p, clase) {
    return p.lg
      ? `<span class="${clase}"><img src="${esc(p.lg)}" alt="" loading="lazy" decoding="async"></span>`
      : `<span class="${clase} sin-logo">${icono(p.n ? 'local' : 'lugar')}</span>`;
  }

  /**
   * El mapa de Planes con sus puntos (`#mapaPuntos`): el marcador de cada
   * sitio (con su tarjeta si tiene un plan; con «N planes» en su hoja si
   * tiene varios) y los sitios cercanos en una burbuja con el total.
   * [T]: los textos (`data-textos` de la caja).
   */
  function planes(m, puntos, T) {
    const mb = window.mapboxgl;
    const SA = window.KlendarSitioAhora;
    const KM = window.KlendarMarcas;
    const locales = [...new Set(puntos.filter((p) => p.n).map((p) => p.n))];
    // Precio del local y «¿Hay sitio ahora?» (una vez para todos).
    const ahora = SA && KM && locales.length ? SA.pide(locales).catch(() => ({})) : Promise.resolve({});

    /** Oferta: una oferta o algo con descuento (no «Gratis»). */
    const oferta = (p) => p.k === 'f' || Boolean(p.d);
    /** El tipo de plan de un sitio: la agenda pública (todo importado), una
     *  oferta o un evento. */
    const tipoDe = (items) => (items.every((x) => x.im) ? 'agenda' : items.some((x) => x.k === 'f') ? 'flash' : 'evento');

    /** La foto de un sitio: la portada del plan más próximo que la tenga. */
    const fotoDe = (items) => ([...items].filter((x) => x.ft).sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')))[0] || {}).ft;

    /** Un sitio con un solo plan: su marcador y su tarjeta. */
    function uno(p) {
      const el = marcaEl({
        foto: p.ft, icono: iconoMapa('tipo', tipoDe([p])), tipo: iconoMapa('tipo', tipoDe([p])),
        anillo: oferta(p) ? 'oferta' : 'planes', n: 1, etiqueta: p.t, nombre: p.sn || p.b, prio: 1,
      });
      const a = document.createElement('a');
      a.className = 'pop';
      a.href = p.u;
      const bt = document.createElement('b');
      bt.textContent = p.t;
      const sp = document.createElement('span');
      sp.textContent = p.b || '';
      a.append(bt, sp);
      const w = document.createElement('div');
      w.className = 'pop-caja';
      w.append(a);
      if (p.n) {
        ahora.then((d) => {
          const x = d && d[p.n];
          if (!x) return;
          const pr = KM.simbolo(x.price_level);
          const t = SA.texto(x);
          if (pr || t) {
            const l = document.createElement('small');
            l.className = 'pop-ahora';
            l.textContent = [pr, t].filter(Boolean).join(' · ');
            a.append(l);
          }
          // «Avísame cuando haya sitio» debajo (sitio-ahora.js decide si sale).
          if (SA.avisame && x.crowd) {
            const c = document.createElement('div');
            c.hidden = true;
            w.append(c);
            SA.avisame(c, p.n, x);
          }
        });
      }
      const pop = new mb.Popup({ offset: 22, closeButton: false, focusAfterOpen: false }).setDOMContent(w);
      // El elegido (con su tarjeta abierta): más grande y con el anillo
      // marcado; al cerrarla, vuelve.
      pop.on('open', () => el.classList.add('elegida'));
      pop.on('close', () => el.classList.remove('elegida'));
      return new mb.Marker({ element: el, anchor: 'center' }).setLngLat([p.lng, p.lat]).setPopup(pop);
    }

    /** La hoja de un sitio: cabeza, Cómo llegar (y Ver el sitio si es un
     *  local) y sus planes por partes, cada uno con su fecha y hora. */
    function abreSitio(s) {
      const p = principal(s);
      const n = planesDe(s);
      const caja = document.createElement('div');
      caja.className = 'pop-lugar';
      caja.innerHTML = `<div class="pl-cab">${cara(p, 'pl-cara')}<div class="pl-tit"><b>${esc(p.sn || p.b)}</b><span>${esc(T.planes(n))}</span></div>
        <button type="button" class="pl-cerrar" aria-label="${esc(T.cerrar)}">×</button></div>
        <div class="pl-acciones"><a class="pl-btn" href="https://www.google.com/maps/dir/?api=1&amp;destination=${s.lat},${s.lng}" target="_blank" rel="noopener nofollow">${esc(T.comoLlegar)}</a>${
  p.n && p.bu ? `<a class="pl-btn" href="${esc(p.bu)}">${esc(T.verSitio)}</a>` : ''}</div>
        <ul class="pl-lista"></ul>`;
      const ul = caja.querySelector('.pl-lista');
      const items = [...s.items].sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
      let hechos = 0;
      let mas = null;
      const parte = () => {
        items.slice(hechos, hechos + POR_PARTE).forEach((x) => {
          const li = document.createElement('li');
          li.innerHTML = `<a href="${esc(x.u)}"><span class="pl-cuando${x.k === 'f' ? ' flash' : ''}">${esc(x.w || '')}</span><b>${esc(x.t)}</b>${
            x.n && x.b && x.b !== (p.sn || p.b) ? `<span class="pl-de">${esc(x.b)}</span>` : ''}</a>`;
          ul.append(li);
        });
        hechos = Math.min(items.length, hechos + POR_PARTE);
        if (hechos < items.length) {
          if (!mas) {
            mas = document.createElement('button');
            mas.type = 'button';
            mas.className = 'pl-mas';
            mas.addEventListener('click', parte);
            caja.append(mas);
          }
          mas.textContent = T.verMas(items.length - hechos);
        } else if (mas) mas.remove();
      };
      parte();
      abreHoja(m, caja, [s.lng, s.lat]);
    }

    const c = capa(m, {
      // En Planes, el icono del tipo de plan (nunca un logo): que se sepa de
      // un vistazo que son planes y no sitios.
      cara: (s) => {
        const p = principal(s);
        const t = iconoMapa('tipo', tipoDe(s.items));
        return { foto: fotoDe(s.items), icono: t, tipo: t, nombre: p.sn || p.b };
      },
      anillo: (s) => (s.items.some(oferta) ? 'oferta' : 'planes'),
      uno,
      varios: abreSitio,
      etiqueta: (s, n) => `${principal(s).sn || principal(s).b}, ${T.planes(n)}`,
      burbuja: (n) => `${T.planes(n)}. ${T.acercar}`,
    });
    c.poner(puntos);
    return c;
  }

  // ── La cámara, la misma en Planes y en Sitios ─────────────────────────
  // Pasar de «Planes» a «Sitios» (o al revés) con el mapa abierto es otra
  // página: sin esto, cada una ponía su centro y su zoom (Planes, los que
  // abarcan sus puntos; Sitios, los de la distancia). Se recuerda dónde
  // estaba el mapa (en esta pestaña, `sessionStorage`, 30 min) para la misma
  // zona (`data-zona`: la celda, la ciudad, «todas» o la aproximada); si se
  // cambia de zona en «¿Dónde?», el mapa va a la nueva.
  const CAMARA = 'klendar.mapa.camara';
  const camara = {
    /** { lng, lat, zoom } guardados para [zona], o null. */
    lee(zona) {
      if (!zona) return null;
      try {
        const c = JSON.parse(sessionStorage.getItem(CAMARA) || 'null');
        if (c && c.z === zona && Date.now() - c.t < 30 * 60e3 && Number.isFinite(c.lng) && Number.isFinite(c.lat) && Number.isFinite(c.zoom)) return c;
      } catch { /* sin almacenamiento */ }
      return null;
    },
    /** Lo guarda cada vez que el mapa se para (y al cargar). */
    sigue(m, zona) {
      if (!zona) return;
      const guarda = () => {
        try {
          const c = m.getCenter();
          sessionStorage.setItem(CAMARA, JSON.stringify({ z: zona, lng: c.lng, lat: c.lat, zoom: m.getZoom(), t: Date.now() }));
        } catch { /* sin almacenamiento */ }
      };
      m.on('moveend', guarda);
      m.once('load', guarda);
    },
  };
  KA.camara = camara;

  // ── Dónde abre el mapa sin cámara guardada ─────────────────────────────
  // La zona elegida (`data-vista` en Planes, `vista` en Sitios; `zonaMapa` en
  // functions/_lib/explore.js), también sin nada que enseñar (Iván, 24-11: en
  // Huelva sin planes, el mapa salía en Madrid, el centro de serie): `c`
  // [lng, lat], `r` la distancia de «Cerca de mí» en metros (a la vista
  // entera) y, con la celda, `celda` y `m` (su media diagonal). Tu punto, si
  // es de esa celda (`klendar.cerca`, de este navegador), con su radio justo;
  // si no, el centro de la celda con el radio más la media diagonal.
  function zonaVista(z) {
    if (!z || !Array.isArray(z.c) || !Number.isFinite(z.c[0]) || !Number.isFinite(z.c[1])) return null;
    let lng = z.c[0];
    let lat = z.c[1];
    let r = Number(z.r) || 0;
    if (z.celda && r) {
      let p = null;
      try { p = JSON.parse(localStorage.getItem('klendar.cerca') || 'null'); } catch { /* sin almacenamiento */ }
      const KC = globalThis.KlendarCelda;
      if (p && Date.now() - p.t < 6 * 3600e3 && Number.isFinite(p.lat) && Number.isFinite(p.lng) && KC && KC.de(p.lat, p.lng) === z.celda) {
        lat = p.lat; lng = p.lng;
      } else r += Number(z.m) || 0;
    }
    return { lng, lat, r };
  }
  /** Encuadra [m] en la zona [v] (de `zonaVista`): con radio, el círculo entero. */
  function encuadra(m, v) {
    if (!v) return;
    if (!v.r) { m.jumpTo({ center: [v.lng, v.lat] }); return; }
    const dLat = v.r / 111320;
    const dLng = v.r / (111320 * Math.max(0.1, Math.cos(v.lat * Math.PI / 180)));
    m.fitBounds([[v.lng - dLng, v.lat - dLat], [v.lng + dLng, v.lat + dLat]], { padding: 24, duration: 0 });
  }
  KA.zonaVista = zonaVista;
  KA.encuadra = encuadra;

  /** Arranca el mapa de Planes (`#mapa`, con `#mapaPuntos`). */
  async function mapaPlanes() {
    const caja = document.getElementById('mapa');
    const datos = document.getElementById('mapaPuntos');
    if (!caja || !datos) return;
    const falla = () => {
      caja.innerHTML = `<p class="empty">${esc(caja.dataset.no)}</p>`;
      caja.classList.add('sin-mapa');
      document.dispatchEvent(new CustomEvent('klendar-mapa-falla'));
    };
    let puntos = [];
    let t = {};
    try {
      puntos = JSON.parse(datos.textContent || '[]');
      t = JSON.parse(caja.getAttribute('data-textos') || '{}');
    } catch { /* sin puntos */ }
    const T = {
      planes: (n) => (n === 1 ? t.plan1 : String(t.planesN || '').replace('{n}', n)),
      verMas: (n) => String(t.verMas || '').replace('{n}', n),
      comoLlegar: t.comoLlegar, verSitio: t.verSitio, cerrar: t.cerrar, acercar: t.acercar,
    };
    try {
      // La librería (unos 450 kB) se pide a la vez que la clave, no después:
      // una espera menos hasta ver el mapa. Sin clave, se descarta.
      const lib = window.mapboxgl ? Promise.resolve() : new Promise((ok, ko) => {
        const c = document.createElement('link');
        c.rel = 'stylesheet';
        c.href = 'https://api.mapbox.com/mapbox-gl-js/v3.15.0/mapbox-gl.css';
        document.head.append(c);
        const s = document.createElement('script');
        s.src = 'https://api.mapbox.com/mapbox-gl-js/v3.15.0/mapbox-gl.js';
        s.onload = ok;
        s.onerror = ko;
        document.head.append(s);
      });
      lib.catch(() => {});
      const tk = (await (await fetch('/api/mapbox-token')).json()).token;
      if (!tk) { falla(); return; }
      await lib;
      const mb = window.mapboxgl;
      mb.accessToken = tk;
      const oscuro = matchMedia('(prefers-color-scheme: dark)').matches;
      const zona = caja.dataset.zona || '';
      const antes = camara.lee(zona);
      let vista = null;
      try { vista = zonaVista(JSON.parse(caja.dataset.vista || 'null')); } catch { /* sin zona */ }
      const m = new mb.Map({
        container: caja,
        style: oscuro ? 'mapbox://styles/mapbox/dark-v11' : 'mapbox://styles/mapbox/light-v11',
        // Sin zona ni nada que enseñar («Todas las ciudades»), España entera, como la app (`mapStartZoom`).
        center: antes ? [antes.lng, antes.lat] : puntos.length ? [puntos[0].lng, puntos[0].lat] : vista ? [vista.lng, vista.lat] : [-3.7, 40.2],
        zoom: antes ? antes.zoom : puntos.length || vista ? 12 : 5.2,
        performanceMetricsCollection: false,
        collectResourceTiming: false,
        cooperativeGestures: matchMedia('(pointer: coarse)').matches,
      });
      m.addControl(new mb.NavigationControl({ showCompass: false }));
      // «Esta noche se mueve» (ambiente.js) engancha aquí su capa.
      window.KlendarMapa = m;
      document.dispatchEvent(new CustomEvent('klendar-mapa'));
      if (puntos.length > 1 && !antes) {
        const b = new mb.LngLatBounds();
        puntos.forEach((p) => b.extend([p.lng, p.lat]));
        m.fitBounds(b, { padding: 48, maxZoom: 15, duration: 0 });
      } else if (!puntos.length && !antes) encuadra(m, vista);
      camara.sigue(m, zona);
      const pinta = planes(m, puntos, T);
      recargaAlMover(m, caja.dataset.recarga, pinta);
    } catch { falla(); }
  }

  /** A9: al mover el mapa (después de cargar, cuando se para), lo que hay
   * alrededor del centro nuevo (`?puntos=1`, los 60 más cerca a la media
   * diagonal de lo que se ve), como la app y el mapa de Sitios. Si falla, se
   * queda lo que había. */
  function recargaAlMover(m, recarga, c) {
    if (!recarga || !c) return;
    let espera = 0;
    let pedido = 0;
    const carga = async () => {
      const n = ++pedido;
      const centro = m.getCenter();
      const ne = m.getBounds().getNorthEast();
      const r = Math.round(metros(centro.lat, centro.lng, ne.lat, ne.lng));
      try {
        const res = await fetch(`${recarga}&mlat=${centro.lat.toFixed(4)}&mlng=${centro.lng.toFixed(4)}&mr=${r}`, { headers: { accept: 'application/json' } });
        if (n !== pedido || !res.ok) return;
        const d = await res.json();
        if (n !== pedido || !Array.isArray(d?.puntos)) return;
        c.poner(d.puntos);
        document.dispatchEvent(new CustomEvent('klendar-mapa-recargado', { detail: { n: d.puntos.length } }));
      } catch { /* sin red: lo de antes */ }
    };
    const empieza = () => m.on('moveend', () => { clearTimeout(espera); espera = setTimeout(carga, 400); });
    if (m.loaded()) empieza(); else m.once('load', empieza);
  }

  KA.planes = planes;
  KA.capa = capa;
  KA.marcaEl = marcaEl;
  KA.iconoMapa = iconoMapa;
  KA.abreHoja = abreHoja;
  KA.mapaPlanes = mapaPlanes;
  KA.recargaAlMover = recargaAlMover;
  if (document.getElementById('mapaPuntos')) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mapaPlanes);
    else mapaPlanes();
  }
})();
