// La cabecera de un calendario de mes y su selector «Cambiar de mes»: UNA
// para toda la web, como `MonthCalendar` en la app (Iván, 30-11: «en las
// pantallas de calendario en general deberías poder ir a cualquier fecha»).
// La usan Explorar › Calendario (la pinta el servidor), «Tu cuenta» › Planes ›
// Calendario y el panel del negocio › Calendario.
//
//   [‹]  [Noviembre de 2026 ▾] (Hoy)  [›]
//
// - El título es un botón que abre un <dialog> con el año (‹ 2026 ›) y los 12
//   meses: solo se eligen los que caben en los límites de cada sitio; el que se
//   ve, relleno en tinta, y el de hoy, con aro. Hoja desde abajo en menos de
//   600 px; en el centro, si no.
// - «Hoy» (nombre accesible «Volver a hoy») solo si no se ve hoy.
// - Deslizar en táctil sobre la rejilla del mes = la flecha de ese lado.
// - La lista del día, debajo, con su cabecera `diaCab`: ‹ el día › (B8);
//   deslizar sobre ella cambia de día.
// - El mes nuevo entra deslizándose desde su lado; se anuncia a los lectores
//   de pantalla (o el foco vuelve al título, que ya lo dice).
//
// Sirve igual para el navegador (script clásico: deja `KL_MES` en `window`) y
// para las Pages Functions (`import KM from '../../assets/mes-selector.js'`,
// solo `cabecera`). Los estilos, en `assets/mes-selector.css`.
//
// En la página:
//   - Con enlaces (Explorar, «Tu cuenta»): `data-href` lleva la dirección de un
//     mes con `0000-00` en su sitio; elegir un mes es seguir ese enlace, como
//     las flechas. Explorar se monta solo al cargar.
//   - Con una función (el panel): `KL_MES.monta(cab, { ir: (mes) => … })`.
(function () {
  'use strict';

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const PLANTILLA = '0000-00';
  const CHEVRON = {
    ant: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z"/></svg>',
    sig: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8.59 16.59 10 18l6-6-6-6-1.41 1.41L13.17 12z"/></svg>',
  };
  // El ▾ del título (arrow_drop_down de Material Symbols, Apache 2.0).
  const DESPLIEGA = '<svg class="mes-despliega" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="currentColor" d="M7 10l5 5 5-5z"/></svg>';
  const CERRAR = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>';

  /** «2026-10» + n meses. */
  const sumaMes = (ym, n) => {
    const y = Number(ym.slice(0, 4));
    const m = Number(ym.slice(5, 7)) - 1 + n;
    const yy = y + Math.floor(m / 12);
    const mm = ((m % 12) + 12) % 12 + 1;
    return `${yy}-${String(mm).padStart(2, '0')}`;
  };

  /** Una flecha: enlace (`href`), botón (`boton`, con `data-mes` del panel) o
   * el hueco (sin mes a ese lado). */
  function flecha(lado, f, o) {
    const cls = `mes-nav${o.pre ? ` ${o.pre}-nav` : ''}`;
    const paso = lado === 'ant' ? -1 : 1;
    const ico = (o.iconos && o.iconos[lado]) || CHEVRON[lado];
    const nombre = esc(lado === 'ant' ? o.textos.ant : o.textos.sig);
    if (f && f.href) return `<a class="${cls}" href="${esc(f.href)}" aria-label="${nombre}" data-mes-paso="${paso}">${ico}</a>`;
    if (f && f.boton) return `<button type="button" class="${cls}" data-mes="${paso}" data-mes-paso="${paso}" aria-label="${nombre}">${ico}</button>`;
    return `<span class="${cls}" aria-hidden="true"></span>`;
  }

  /**
   * La cabecera del mes (HTML). Opciones:
   *   id        el id del h2 (lo usa `aria-labelledby` de la sección)
   *   pre       las clases de cada sitio (`cal` → cal-cab, cal-nav, cal-titulo, cal-hoy)
   *   mes       el mes que se ve (AAAA-MM); min, max: los límites (o nada)
   *   hoyMes    el mes de hoy; loc: el idioma de las fechas
   *   titulo    «Noviembre de 2026»
   *   ant, sig  { href } | { boton: true } | null
   *   hoy       { href } | { boton: true } | null (sin «Hoy»: ya se ve hoy)
   *   href      la dirección de un mes con `0000-00` (sin ella, `monta(…, { ir })`)
   *   textos    { cambiar, anioAnt, anioSig, cerrar, ant, sig, hoy, volverHoy }
   *   iconos    { ant, sig } (opcional: los chevrones de siempre)
   */
  function cabecera(o) {
    const t = o.textos;
    const pre = o.pre || '';
    const hoy = o.hoy
      ? (o.hoy.href
        ? `<a class="pill mes-hoy${pre ? ` ${pre}-hoy` : ''}" href="${esc(o.hoy.href)}" aria-label="${esc(t.volverHoy)}" data-mes-hoy>${esc(t.hoy)}</a>`
        : `<button type="button" class="pill mes-hoy${pre ? ` ${pre}-hoy` : ''}" aria-label="${esc(t.volverHoy)}" data-mes-hoy>${esc(t.hoy)}</button>`)
      : '';
    const textos = { cambiar: t.cambiar, anioAnt: t.anioAnt, anioSig: t.anioSig, cerrar: t.cerrar };
    const datos = [
      ['data-mes-ver', o.mes], ['data-mes-min', o.min || ''], ['data-mes-max', o.max || ''], ['data-mes-hoy-mes', o.hoyMes],
      ['data-mes-loc', o.loc], ['data-mes-href', o.href || ''], ['data-mes-textos', JSON.stringify(textos)],
    ].filter(([, v]) => v).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
    return `<div class="mes-cab${pre ? ` ${pre}-cab` : ''}" data-mes-cab${datos}>
        ${flecha('ant', o.ant, o)}
        <div class="mes-centro${pre ? ` ${pre}-titulo` : ''}">
          <h2 id="${esc(o.id)}" class="mes-h"><button type="button" class="mes-titulo" aria-haspopup="dialog" aria-expanded="false" aria-describedby="${esc(o.id)}-d" title="${esc(t.cambiar)}"><span class="mes-titulo-t">${esc(o.titulo)}</span>${DESPLIEGA}</button></h2>
          <span id="${esc(o.id)}-d" hidden>${esc(t.cambiar)}</span>
          ${hoy}
        </div>
        ${flecha('sig', o.sig, o)}
      </div>`;
  }

  /**
   * La cabecera de la lista del día (revisión del 3-12, B8; como la app,
   * `DayHeader`):
   *
   *   [‹]  Hoy · jueves, 1 de diciembre  [›]
   *
   * Las flechas son enlaces al día de antes y al de después (sin él, el
   * hueco, para que el título no se mueva) y, en táctil, deslizar sobre esta
   * cabecera, y solo sobre ella (la lista de debajo tiene galerías que se
   * deslizan), es la flecha de ese lado. Opciones:
   *   id        el id del h2; titulo: «Hoy · jueves, 1 de diciembre»
   *   ant, sig  { href } | null
   *   textos    { ant: 'Día anterior', sig: 'Día siguiente' }
   *   iconos    { ant, sig } (opcional: los chevrones de siempre)
   *   clase     una clase más para el h2 (opcional)
   */
  function diaCab(o) {
    const f = (lado) => {
      const x = o[lado];
      const ico = (o.iconos && o.iconos[lado]) || CHEVRON[lado];
      return x && x.href
        ? `<a class="mes-nav dia-nav" href="${esc(x.href)}" aria-label="${esc(o.textos[lado])}" data-dia-paso="${lado === 'ant' ? -1 : 1}">${ico}</a>`
        : '<span class="mes-nav dia-nav" aria-hidden="true"></span>';
    };
    return `<div class="dia-cab" data-dia-cab>${f('ant')}<h2 id="${esc(o.id)}" class="dia-h${o.clase ? ` ${o.clase}` : ''}">${esc(o.titulo)}</h2>${f('sig')}</div>`;
  }

  const KL_MES = { cabecera, diaCab, sumaMes, PLANTILLA };
  globalThis.KL_MES = KL_MES;
  if (typeof module === 'object' && module && module.exports) module.exports = KL_MES;
  if (typeof document === 'undefined') return;

  // ── En el navegador ─────────────────────────────────────────────────────
  const quieto = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const nombreMes = (ym, loc, conAnio) => mayus(new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 15)
    .toLocaleDateString(loc, conAnio ? { month: 'long', year: 'numeric' } : { month: 'long' }));

  // El cambio de mes que se acaba de pedir (para animar el que entra, poner
  // el foco y anunciarlo cuando la cabecera vuelva a pintarse). En memoria en
  // «Tu cuenta» y el panel (no recargan); Explorar recarga la página: también
  // en sessionStorage, unos segundos y solo para el mes que tocaba.
  const CLAVE = 'kl.mes.cambio';
  let pendiente = null;
  function apunta(cambio) {
    pendiente = Object.assign({ t: Date.now(), ruta: location.pathname }, cambio);
    try { sessionStorage.setItem(CLAVE, JSON.stringify(pendiente)); } catch (e) { /* sin almacenamiento: solo en memoria */ }
  }
  function recoge(mes) {
    let c = pendiente;
    let recargada = false;
    if (!c) {
      try { c = JSON.parse(sessionStorage.getItem(CLAVE) || 'null'); recargada = true; } catch (e) { c = null; }
    }
    pendiente = null;
    try { sessionStorage.removeItem(CLAVE); } catch (e) { /* */ }
    if (!c || c.mes !== mes || c.ruta !== location.pathname || Date.now() - c.t > 8000) return null;
    c.recargada = recargada;
    return c;
  }

  // El anuncio para los lectores de pantalla: una sola región en la página.
  let region = null;
  let anuncioT = null;
  function anuncia(txt, espera) {
    if (!region || !region.isConnected) {
      region = document.createElement('div');
      region.className = 'mes-anuncio';
      region.setAttribute('role', 'status');
      region.setAttribute('aria-live', 'polite');
      document.body.appendChild(region);
    }
    clearTimeout(anuncioT);
    region.textContent = '';
    // Un instante después (y algo más tras recargar), para que se oiga.
    anuncioT = setTimeout(() => { region.textContent = txt; }, espera || 150);
  }

  // ── El diálogo «Cambiar de mes» (uno por página) ────────────────────────
  let dlg = null;
  let abierto = null; // { cab, ir, anio }
  function dialogo() {
    if (dlg && dlg.isConnected) return dlg;
    dlg = document.createElement('dialog');
    dlg.className = 'mes-dlg';
    dlg.setAttribute('aria-labelledby', 'mesDlgT');
    // Los textos ya llegan en su idioma (y los meses, de Intl).
    dlg.setAttribute('translate', 'no');
    document.body.appendChild(dlg);
    // Fuera del cuadro (el velo), se cierra.
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => {
      const a = abierto;
      abierto = null;
      if (!a) return;
      const b = a.cab.querySelector('.mes-titulo');
      if (b) b.setAttribute('aria-expanded', 'false');
      if (a.elegido) return; // el foco lo pone la cabecera nueva
      if (b && b.isConnected) b.focus();
    });
    dlg.addEventListener('keydown', teclas);
    return dlg;
  }

  const limites = (cab) => ({ min: cab.dataset.mesMin || '', max: cab.dataset.mesMax || '' });
  const permitido = (ym, l) => (!l.min || ym >= l.min) && (!l.max || ym <= l.max);
  const hayEnAnio = (y, l) => (!l.min || `${y}-12` >= l.min) && (!l.max || `${y}-01` <= l.max);

  function pintaDialogo(foco) {
    const a = abierto;
    const cab = a.cab;
    const tx = JSON.parse(cab.dataset.mesTextos || '{}');
    const loc = cab.dataset.mesLoc || document.documentElement.lang || 'es';
    const ver = cab.dataset.mesVer;
    const hoyMes = cab.dataset.mesHoyMes;
    const l = limites(cab);
    const href = cab.dataset.mesHref || '';
    const y = a.anio;
    const celdas = [];
    for (let m = 1; m <= 12; m++) {
      const ym = `${y}-${String(m).padStart(2, '0')}`;
      const cls = `mes-dlg-mes${ym === hoyMes ? ' hoy' : ''}`;
      const nombre = esc(nombreMes(ym, loc, false));
      const largo = esc(nombreMes(ym, loc, true));
      if (ym === ver) celdas.push(`<button type="button" class="${cls}" data-ym="${ym}" aria-current="true" aria-label="${largo}">${nombre}</button>`);
      else if (!permitido(ym, l)) celdas.push(`<button type="button" class="${cls}" disabled aria-label="${largo}">${nombre}</button>`);
      else if (href) celdas.push(`<a class="${cls}" href="${esc(href.split(PLANTILLA).join(ym))}" data-ym="${ym}" aria-label="${largo}">${nombre}</a>`);
      else celdas.push(`<button type="button" class="${cls}" data-ym="${ym}" aria-label="${largo}">${nombre}</button>`);
    }
    const ant = hayEnAnio(y - 1, l);
    const sig = hayEnAnio(y + 1, l);
    dlg.innerHTML = `<div class="mes-dlg-caja">
        <div class="mes-dlg-cab"><h2 id="mesDlgT">${esc(tx.cambiar)}</h2>
          <button type="button" class="mes-dlg-x" data-cierra aria-label="${esc(tx.cerrar)}">${CERRAR}</button></div>
        <div class="mes-dlg-anio">
          <button type="button" class="mes-nav" data-anio="-1" aria-label="${esc(tx.anioAnt)}"${ant ? '' : ' disabled'}>${CHEVRON.ant}</button>
          <span id="mesDlgY" class="mes-dlg-y" aria-live="polite">${y}</span>
          <button type="button" class="mes-nav" data-anio="1" aria-label="${esc(tx.anioSig)}"${sig ? '' : ' disabled'}>${CHEVRON.sig}</button>
        </div>
        <div class="mes-dlg-meses" role="group" aria-labelledby="mesDlgY">${celdas.join('')}</div>
      </div>`;
    dlg.querySelector('[data-cierra]').addEventListener('click', () => dlg.close());
    dlg.querySelectorAll('[data-anio]').forEach((b) => b.addEventListener('click', () => {
      const paso = Number(b.dataset.anio);
      abierto.anio += paso;
      pintaDialogo(paso < 0 ? 'ant' : 'sig');
    }));
    dlg.querySelectorAll('.mes-dlg-mes[data-ym]').forEach((c) => c.addEventListener('click', (e) => {
      const ym = c.dataset.ym;
      if (ym === ver) { e.preventDefault(); dlg.close(); return; }
      abierto.elegido = true;
      apunta({ mes: ym, de: 'elegir', dir: ym > ver ? 1 : -1, teclado: e.detail === 0 });
      dlg.close();
      // Con enlace, lo sigue el navegador (o «Tu cuenta», sin recargar).
      if (!c.href && a.ir) { e.preventDefault(); a.ir(ym); }
    }));
    // El foco: tras cambiar de año, en su flecha (o en la otra si se apagó);
    // al abrir, en el mes que se ve (o el primero que se pueda elegir).
    let f = null;
    if (foco === 'ant' || foco === 'sig') {
      f = dlg.querySelector(`[data-anio="${foco === 'ant' ? -1 : 1}"]:not(:disabled)`) || dlg.querySelector('[data-anio]:not(:disabled)');
    }
    f = f || dlg.querySelector('.mes-dlg-mes[aria-current]') || dlg.querySelector('.mes-dlg-mes[data-ym]') || dlg.querySelector('[data-cierra]');
    if (f) f.focus();
  }

  // Flechas del teclado en la rejilla de meses (de lado, ±1; arriba y abajo, ±3).
  function teclas(e) {
    const c = e.target.closest && e.target.closest('.mes-dlg-mes');
    if (!c) return;
    const paso = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[e.key];
    if (!paso) return;
    const todas = [...dlg.querySelectorAll('.mes-dlg-mes')];
    let i = todas.indexOf(c) + paso;
    while (i >= 0 && i < todas.length && todas[i].disabled) i += paso;
    if (i >= 0 && i < todas.length) { e.preventDefault(); todas[i].focus(); }
  }

  function abre(cab, ir) {
    const d = dialogo();
    if (d.open) d.close();
    abierto = { cab, ir, anio: Number(cab.dataset.mesVer.slice(0, 4)), elegido: false };
    pintaDialogo();
    cab.querySelector('.mes-titulo').setAttribute('aria-expanded', 'true');
    d.showModal();
    // showModal pone el foco en lo primero: se vuelve a poner en el mes.
    const f = d.querySelector('.mes-dlg-mes[aria-current]') || d.querySelector('.mes-dlg-mes[data-ym]');
    if (f) f.focus();
  }

  // ── Deslizar en táctil sobre la rejilla del mes ─────────────────────────
  const UMBRAL = 50;
  function desliza(cab, rejilla) {
    let p = null; // { id, x, y, dx, dy, lado }
    let acabaDe = 0;
    const flechaDe = (paso) => cab.querySelector(`[data-mes-paso="${paso}"]:not(span)`);
    const suelta = (anima) => {
      rejilla.style.transition = anima && !quieto() ? 'transform var(--mov-base) var(--mov-entra), opacity var(--mov-base) var(--mov-entra)' : '';
      rejilla.style.transform = '';
      rejilla.style.opacity = '';
    };
    rejilla.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || !e.isPrimary) return;
      p = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, lado: false };
      rejilla.style.transition = '';
    });
    rejilla.addEventListener('pointermove', (e) => {
      if (!p || e.pointerId !== p.id) return;
      p.dx = e.clientX - p.x;
      p.dy = e.clientY - p.y;
      if (!p.lado && Math.abs(p.dx) > 10 && Math.abs(p.dx) > 1.5 * Math.abs(p.dy)) p.lado = true;
      // La rejilla sigue un poco al dedo (menos si a ese lado no hay mes).
      if (p.lado && !quieto()) {
        const hay = flechaDe(p.dx < 0 ? 1 : -1);
        const x = Math.max(-64, Math.min(64, p.dx * (hay ? 0.35 : 0.1)));
        rejilla.style.transform = `translateX(${x}px)`;
      }
    });
    const fin = (e) => {
      if (!p || e.pointerId !== p.id) return;
      const { dx, dy, lado } = p;
      p = null;
      if (e.type === 'pointerup' && lado && Math.abs(dx) >= UMBRAL && Math.abs(dx) > 1.5 * Math.abs(dy)) {
        acabaDe = Date.now();
        const paso = dx < 0 ? 1 : -1;
        const f = flechaDe(paso);
        if (f) {
          if (!quieto()) {
            rejilla.style.transition = 'transform var(--mov-rapido) var(--mov-sale), opacity var(--mov-rapido) var(--mov-sale)';
            rejilla.style.transform = `translateX(${paso < 0 ? 48 : -48}px)`;
            rejilla.style.opacity = '0';
          }
          apunta({ mes: sumaMes(cab.dataset.mesVer, paso), de: 'deslizar', dir: paso });
          f.dataset.mesApuntado = '1';
          f.click();
          return;
        }
      }
      suelta(true);
    };
    rejilla.addEventListener('pointerup', fin);
    rejilla.addEventListener('pointercancel', fin);
    // El toque que termina un deslizamiento no abre el día de debajo.
    rejilla.addEventListener('click', (e) => {
      if (Date.now() - acabaDe < 400) { e.preventDefault(); e.stopPropagation(); }
    }, true);
  }

  /**
   * Monta una cabecera ya pintada: el título abre el selector, las flechas y
   * el deslizar apuntan el cambio (para animarlo y anunciarlo al volver) y, si
   * se acaba de cambiar de mes, el mes nuevo entra desde su lado.
   *   ir(mes): sin `data-href`, lo que hace elegir un mes (el panel).
   */
  function monta(cab, opciones) {
    if (!cab) return;
    const ir = (opciones && opciones.ir) || null;
    if (cab.dataset.mesMontado) { cab._mesIr = ir || cab._mesIr; return; }
    cab.dataset.mesMontado = '1';
    cab._mesIr = ir;
    const titulo = cab.querySelector('.mes-titulo');
    if (titulo) titulo.addEventListener('click', () => abre(cab, cab._mesIr));
    // Las flechas: el cambio, apuntado (el deslizar ya lo apunta él).
    cab.querySelectorAll('[data-mes-paso]:not(span)').forEach((f) => f.addEventListener('click', (e) => {
      if (f.dataset.mesApuntado) { delete f.dataset.mesApuntado; return; }
      const paso = Number(f.dataset.mesPaso);
      // `detail` 0: con el teclado (Intro o espacio), no con el ratón o el dedo.
      apunta({ mes: sumaMes(cab.dataset.mesVer, paso), de: 'flecha', dir: paso, teclado: e.detail === 0 });
    }));
    const zona = cab.closest('[data-mes-zona]') || cab.parentElement;
    const rejilla = zona && zona.querySelector('[data-mes-rejilla]');
    if (rejilla) desliza(cab, rejilla);

    // ¿Se acaba de cambiar a este mes?
    const c = recoge(cab.dataset.mesVer);
    if (!c) return;
    if (rejilla && c.dir) {
      rejilla.classList.remove('mes-entra-sig', 'mes-entra-ant');
      void rejilla.offsetWidth;
      rejilla.classList.add(c.dir > 0 ? 'mes-entra-sig' : 'mes-entra-ant');
      rejilla.addEventListener('animationend', () => rejilla.classList.remove('mes-entra-sig', 'mes-entra-ant'), { once: true });
    }
    const nombre = titulo ? titulo.textContent.trim() : '';
    // Tras recargar (Explorar), el foco solo se pone si se eligió con el
    // teclado: con el dedo o el ratón saldría un aro que nadie ha pedido.
    const conFoco = !c.recargada || c.teclado;
    // Elegido en el selector: el foco vuelve al título (que ya dice el mes).
    if (c.de === 'elegir' && conFoco) { if (titulo) titulo.focus({ preventScroll: true }); return; }
    // Con una flecha: el foco se queda en ella y se anuncia el mes nuevo.
    if (c.de === 'flecha' && conFoco) {
      const f = cab.querySelector(`[data-mes-paso="${c.dir}"]:not(span)`) || titulo;
      if (f) f.focus({ preventScroll: true });
    }
    if (nombre) anuncia(nombre, c.recargada ? 700 : 150);
  }

  KL_MES.monta = monta;

  // ── La cabecera del día (B8): deslizar sobre ella y el foco ──────────────
  // Con delegación: vale para lo pintado en el servidor (Explorar) y para lo
  // que pinta «Tu cuenta» después. Con el teclado, la flecha pulsada vuelve a
  // tener el foco en el día nuevo (Explorar recarga la página).
  const DIA_FOCO = 'kl-dia-flecha';
  let pd = null; // { id, x, y, cab }
  let diaAcaba = 0;
  document.addEventListener('pointerdown', (e) => {
    const cab = e.target && e.target.closest && e.target.closest('[data-dia-cab]');
    pd = cab && e.pointerType === 'touch' && e.isPrimary ? { id: e.pointerId, x: e.clientX, y: e.clientY, cab } : null;
  });
  const diaFin = (e) => {
    if (!pd || e.pointerId !== pd.id) return;
    const dx = e.clientX - pd.x;
    const dy = e.clientY - pd.y;
    const cab = pd.cab;
    pd = null;
    if (e.type !== 'pointerup' || Math.abs(dx) < UMBRAL || Math.abs(dx) <= 1.5 * Math.abs(dy)) return;
    const f = cab.querySelector(`a[data-dia-paso="${dx < 0 ? 1 : -1}"]`);
    if (!f) return;
    diaAcaba = Date.now();
    f.click();
  };
  document.addEventListener('pointerup', diaFin);
  document.addEventListener('pointercancel', diaFin);
  document.addEventListener('click', (e) => {
    const f = e.target && e.target.closest && e.target.closest('a[data-dia-paso]');
    if (!f) return;
    // El toque que termina un deslizamiento sobre una flecha no la pulsa dos veces.
    if (e.isTrusted && e.detail > 0 && Date.now() - diaAcaba < 400) { e.preventDefault(); return; }
    try { if (e.detail === 0 && e.isTrusted) sessionStorage.setItem(DIA_FOCO, f.dataset.diaPaso); } catch (er) { /* sin sessionStorage */ }
  }, true);
  /** Tras cambiar de día con el teclado, el foco en la misma flecha (o en el
   * título si a ese lado ya no hay día). */
  function diaFoco() {
    let paso = null;
    try { paso = sessionStorage.getItem(DIA_FOCO); sessionStorage.removeItem(DIA_FOCO); } catch (e) { /* */ }
    if (!paso) return;
    const pon = () => {
      const cab = document.querySelector('[data-dia-cab]');
      if (!cab) return;
      const f = cab.querySelector(`a[data-dia-paso="${paso}"]`);
      if (f) f.focus({ preventScroll: true });
      else { const h = cab.querySelector('h2'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
    };
    // Explorar recarga con `#dia`: al ir al ancla tras cargar, el navegador
    // quita el foco; se pone después.
    if (document.readyState === 'complete') pon();
    else addEventListener('load', () => setTimeout(pon, 0), { once: true });
  }
  KL_MES.diaFoco = diaFoco;
  // Al volver con «Atrás» a una página guardada (bfcache), la rejilla que se
  // iba deslizando, en su sitio.
  addEventListener('pageshow', (e) => {
    if (e.persisted) document.querySelectorAll('[data-mes-rejilla]').forEach((r) => { r.style.transform = ''; r.style.opacity = ''; r.style.transition = ''; });
  });
  // Lo pintado en el servidor (Explorar) se monta solo.
  const todas = () => { document.querySelectorAll('[data-mes-cab][data-mes-href]:not([data-mes-montado])').forEach((c) => monta(c)); diaFoco(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', todas);
  else todas();
})();
