/* «Ya tengo entrada» en «Tu cuenta» (RUNBOOK §4zzz-entrada de la app;
 * migraciones 20261299300000_entrada_ya_tengo y 20261299300010_entrada_wallet).
 *
 * Una entrada comprada fuera de Klendar (en la ticketera del evento) se guarda
 * aquí para enseñarla en la puerta: su QR escaneado con la cámara, una foto o
 * captura (se lee el QR si lo tiene) o el PDF. Varias por evento. Solo la ve
 * quien la sube (Storage privado `external-tickets`, RLS). Klendar no la
 * valida ni sabe si se usó. Se borra sola 30 días después del evento (con
 * aviso 3 días antes, que trae aquí); el plan se queda («Tenías entrada»).
 * Como la app (`external_ticket_screen.dart`):
 *
 * - `/cuenta/entrada/<id>`: la entrada de esa publicación (QR en grande,
 *   foto, PDF), «Añadir a Google Wallet / Apple Wallet», «Descargar»,
 *   «Quitar» y, con el evento sin acabar, añadir otra.
 * - En las tarjetas (`a.ocard[data-o]`, como «Ver tu código»): «Tienes
 *   entrada», que la abre, o «Tenías entrada» en gris.
 *
 * Detrás de `app_config.external_tickets`: apagado, no se puede añadir (lo
 * que ya hubiera se ve). Sin las migraciones (la web va contra prod antes de
 * que Iván las suba), no sale nada: ni etiquetas ni pantalla.
 *
 * Va después de app.js y usa lo suyo.
 */
'use strict';

const ENTRADA_BUCKET = 'external-tickets';
const ENTRADA_MAX = 10 * 1024 * 1024;
const ENTRADA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** ¿Se pueden añadir entradas? Una vez por carga de página; sin respuesta, no. */
let ENTRADAS_ON = null;
function entradasEncendidas() {
  if (!ENTRADAS_ON) {
    ENTRADAS_ON = sb.from('app_config').select('value').eq('key', 'external_tickets').limit(1)
      .then(({ data }) => data?.[0]?.value?.enabled === true, () => false);
  }
  return ENTRADAS_ON;
}

/** Tus entradas (todas). Sin la función en la base o sin red, ninguna. */
let MIS_ENTRADAS = null;
function misEntradasWeb({ otraVez = false } = {}) {
  if (otraVez || !MIS_ENTRADAS) {
    MIS_ENTRADAS = YO ? llamar('my_external_tickets', {}).then((f) => f || [], () => []) : Promise.resolve([]);
  }
  return MIS_ENTRADAS;
}

/** ¿Ha acabado ya el evento? (su fin; sin él, 12 horas después de empezar). */
const entradaPasada = (fin, inicio) => {
  const f = fin ? Date.parse(fin) : inicio ? Date.parse(inicio) + 12 * 3600e3 : NaN;
  return Number.isFinite(f) && f <= Date.now();
};

// ── En las tarjetas ───────────────────────────────────────────────────────
let entradaEspera = null;
async function etiquetasEntrada() {
  entradaEspera = null;
  if (!YO) return;
  const tarjetas = [...view.querySelectorAll('a.ocard[data-o]:not([data-entrada])')];
  if (!tarjetas.length) return;
  tarjetas.forEach((a) => a.setAttribute('data-entrada', ''));
  const lista = await misEntradasWeb();
  if (!lista.length) return;
  const por = new Map();
  for (const x of lista) if (!por.has(x.offer_id)) por.set(x.offer_id, x);
  for (const a of tarjetas) {
    const x = por.get(a.getAttribute('data-o'));
    // Con tu código o tu plaza ya sale «Ver tu entrada» (lo de Klendar manda).
    if (!x || a.querySelector('.tag-mio')) continue;
    const tuvo = entradaPasada(x.ends_at, x.event_at);
    const meta = a.querySelector('.ocard-meta') || a.querySelector('.ocard-body') || a;
    const tag = document.createElement('span');
    tag.className = tuvo ? 'tag off tag-mio tag-entrada' : 'tag tag-mio tag-entrada';
    tag.textContent = tuvo ? t('Tenías entrada') : t('Tienes entrada');
    meta.prepend(tag);
    if (!tuvo) a.setAttribute('href', `/cuenta/entrada/${encodeURIComponent(x.offer_id)}`);
  }
}
new MutationObserver(() => {
  if (!entradaEspera && YO && view.querySelector('a.ocard[data-o]:not([data-entrada])')) entradaEspera = setTimeout(etiquetasEntrada, 120);
}).observe(view, { childList: true, subtree: true });

// ── Wallet ────────────────────────────────────────────────────────────────
/** El monedero de este navegador: Apple en iPhone, iPad y Mac; Google en lo demás. */
const monederoAqui = () => (/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) ? 'apple' : 'google');
let MONEDERO = null;
/** ¿Está configurado en el servidor el monedero de aquí? Sin secretos, no sale el botón. */
function monederoListo() {
  if (!MONEDERO) {
    MONEDERO = sb.functions.invoke('wallet-pass', { body: { probe: true } })
      .then(({ data, error }) => !error && data?.[monederoAqui()] === true, () => false);
  }
  return MONEDERO;
}
const textoMonedero = () => (monederoAqui() === 'apple' ? t('Añadir a Apple Wallet') : t('Añadir a Google Wallet'));
async function aMonedero(ticketId) {
  const que = monederoAqui();
  // La ventana se abre ya (si no, el navegador la bloquea tras la espera).
  const ventana = que === 'google' ? window.open('', '_blank') : null;
  try {
    const { data, error } = await sb.functions.invoke('wallet-pass', { body: { ticket: ticketId, only: que } });
    const url = !error && data?.[que];
    if (!url) throw new Error('wallet');
    if (ventana) { ventana.opener = null; ventana.location.href = url; } else location.assign(url);
  } catch {
    ventana?.close();
    toast(t('No hemos podido añadirlo a tu monedero. Revisa tu conexión e inténtalo de nuevo.'), true);
  }
}

// ── QR ────────────────────────────────────────────────────────────────────
/** El QR de [texto] (M; si no cabe, L). null si no se puede dibujar. */
function qrDe(texto) {
  for (const nivel of ['M', 'L']) {
    try {
      const qr = window.qrcode(0, nivel);
      qr.addData(texto);
      qr.make();
      return qr;
    } catch { /* demasiado largo para este nivel */ }
  }
  return null;
}
/** El QR en PNG (para «Descargar»). */
function qrPng(texto) {
  const qr = qrDe(texto);
  if (!qr) return null;
  const n = qr.getModuleCount();
  const lado = 1024;
  const celda = Math.floor(lado / (n + 8));
  const borde = Math.floor((lado - celda * n) / 2);
  const lienzo = document.createElement('canvas');
  lienzo.width = lado; lienzo.height = lado;
  const ctx = lienzo.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, lado, lado);
  ctx.fillStyle = '#000';
  for (let f = 0; f < n; f++) for (let c = 0; c < n; c++) if (qr.isDark(f, c)) ctx.fillRect(borde + c * celda, borde + f * celda, celda, celda);
  return new Promise((ok) => lienzo.toBlob(ok, 'image/png'));
}
const bajaBlob = (blob, nombre) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
};
/** El QR de una imagen (BarcodeDetector o jsQR). null si no hay o no se lee. */
async function leeQrImagen(fuente, ancho, alto) {
  try {
    if ('BarcodeDetector' in window) {
      const formatos = await window.BarcodeDetector.getSupportedFormats();
      if (formatos.includes('qr_code')) {
        const r = (await new window.BarcodeDetector({ formats: ['qr_code'] }).detect(fuente))[0]?.rawValue;
        if (r) return r;
      }
    }
  } catch { /* sigue con jsQR */ }
  try {
    const jsqr = await cargaJsQR();
    const lienzo = document.createElement('canvas');
    lienzo.width = ancho; lienzo.height = alto;
    const ctx = lienzo.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(fuente, 0, 0, ancho, alto);
    return jsqr(ctx.getImageData(0, 0, ancho, alto).data, ancho, alto)?.data || null;
  } catch { return null; }
}
const qrLimpio = (s) => { const v = String(s || '').trim(); return v && v.length <= 4096 ? v : null; };

/** ¿Qué es por dentro? (no por la extensión): 'pdf', 'imagen' o null. */
async function tipoFichero(file) {
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const hay = (...xs) => xs.every((x, i) => b[i] === x);
  if (hay(0x25, 0x50, 0x44, 0x46)) return 'pdf';
  if (hay(0xff, 0xd8, 0xff) || hay(0x89, 0x50, 0x4e, 0x47) || (hay(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45)) return 'imagen';
  // HEIC (iPhone): el navegador que lo abra, lo pasa a JPEG.
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return 'imagen';
  return null;
}
/** La foto en JPEG (sin metadatos: el lienzo no los copia), como mucho 2000 px, y su QR. */
async function fotoAJpeg(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const qr = qrLimpio(await leeQrImagen(img, img.naturalWidth, img.naturalHeight));
    const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(img.naturalWidth * k); lienzo.height = Math.round(img.naturalHeight * k);
    lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const blob = await new Promise((ok) => lienzo.toBlob(ok, 'image/jpeg', 0.85));
    if (!blob) throw Object.assign(new Error('type'), { clave: 'type' });
    return { blob, qr };
  } catch (e) {
    throw Object.assign(new Error('type'), { clave: e?.clave || 'type' });
  } finally { URL.revokeObjectURL(url); }
}

/**
 * El PDF sin sus metadatos (revisión del 10-12, punto 20): un PDF de entrada
 * puede llevar el nombre de quien la compró en «Autor», «Título»… y en el
 * paquete XMP. Se dejan en blanco con espacios, byte a byte y con la MISMA
 * longitud, así la tabla de posiciones del PDF sigue valiendo y se abre igual.
 * Sin librerías: lo que esté dentro de un flujo comprimido (PDF 1.5 con
 * «object streams») no se ve y se queda como está. Igual que
 * `scrubPdfMetadata` de la app (`pdf_metadata.dart`).
 */
const PDF_CLAVES = ['/Title', '/Author', '/Subject', '/Keywords', '/Creator', '/Producer', '/CreationDate', '/ModDate'];
function limpiaPdf(datos) {
  const b = new Uint8Array(datos);
  const blanco = (i) => b[i] === 0x00 || b[i] === 0x09 || b[i] === 0x0a || b[i] === 0x0c || b[i] === 0x0d || b[i] === 0x20;
  const delimita = (c) => c === undefined || [0x00, 0x09, 0x0a, 0x0c, 0x0d, 0x20, 0x28, 0x29, 0x3c, 0x3e, 0x5b, 0x5d, 0x7b, 0x7d, 0x2f, 0x25].includes(c);
  const busca = (txt, desde) => {
    const t = [...txt].map((c) => c.charCodeAt(0));
    outer: for (let i = desde; i <= b.length - t.length; i++) {
      for (let j = 0; j < t.length; j++) if (b[i + j] !== t[j]) continue outer;
      return i;
    }
    return -1;
  };
  for (const clave of PDF_CLAVES) {
    for (let i = busca(clave, 0); i >= 0; i = busca(clave, i + 1)) {
      let k = i + clave.length;
      if (!delimita(b[k])) continue;
      while (k < b.length && blanco(k)) k++;
      if (b[k] === 0x28) { // (cadena literal), con paréntesis anidados y escapes
        let nivel = 1;
        let m = k + 1;
        for (; m < b.length && nivel > 0; m++) {
          if (b[m] === 0x5c) { m++; continue; }
          if (b[m] === 0x28) nivel++;
          else if (b[m] === 0x29) nivel--;
        }
        // Sin cerrar (PDF roto): mejor no tocar nada.
        if (nivel === 0) for (let x = k + 1; x < m - 1; x++) b[x] = 0x20;
      } else if (b[k] === 0x3c && b[k + 1] !== 0x3c) { // <cadena hexadecimal>
        let f = k + 1;
        while (f < b.length && b[f] !== 0x3e) f++;
        for (let x = k + 1, n = 0; f < b.length && x < f; x++) b[x] = n++ % 2 ? 0x30 : 0x32;
      }
    }
  }
  for (const [ini, fin] of [['<x:xmpmeta', '</x:xmpmeta>'], ['<x:xapmeta', '</x:xapmeta>']]) {
    for (let i = busca(ini, 0); i >= 0; i = busca(ini, i + 1)) {
      const f = busca(fin, i);
      if (f < 0) break;
      b.fill(0x20, i, f + fin.length);
    }
  }
  return b;
}

/** Lo que se dice si no se ha podido guardar (como `extTicketError` de la app). */
function errorEntrada(e) {
  const c = `${e?.clave || ''} ${e?.message || ''}`;
  if (/disabled/.test(c)) return t('Ahora mismo no se pueden guardar entradas.');
  if (/too_many/.test(c)) return t('Ya tienes 10 entradas en este evento.');
  if (/event_over|cancelled/.test(c)) return t('El evento ya ha terminado o se ha cancelado.');
  if (/too_big/.test(c)) return t('El archivo pasa de 10 MB.');
  if (/\btype\b|bad_file/.test(c)) return t('Solo fotos (JPG, PNG, WebP, HEIC) o PDF.');
  if (/rate_limited/.test(c)) return t('Has añadido muchas entradas seguidas. Prueba dentro de un rato.');
  if (/qr_too_long|missing_qr/.test(c)) return t('Ese QR no se puede guardar.');
  // Sin fecha o sin 18, y la cuenta suspendida (con su fecha): ya vienen dichos
  // por `llamar`, como `describeError` en la app (revisión general 3).
  if (/adult_required|account_suspended/.test(e?.clave || '') && e?.message) return e.message;
  return t('No hemos podido guardar la entrada. Inténtalo de nuevo.');
}

async function guardaEntrada(oferta, { qr = null, file = null }) {
  let params;
  if (file) {
    if (file.size > ENTRADA_MAX) throw Object.assign(new Error('too_big'), { clave: 'too_big' });
    const tipo = await tipoFichero(file);
    if (!tipo) throw Object.assign(new Error('type'), { clave: 'type' });
    let blob = file;
    if (tipo === 'imagen') ({ blob, qr } = await fotoAJpeg(file));
    // El PDF, sin sus metadatos (nombre de quien compró…).
    if (tipo === 'pdf') blob = new Blob([limpiaPdf(await file.arrayBuffer())], { type: 'application/pdf' });
    if (blob.size > ENTRADA_MAX) throw Object.assign(new Error('too_big'), { clave: 'too_big' });
    const pdf = tipo === 'pdf';
    const ruta = `${YO.id}/${crypto.randomUUID()}.${pdf ? 'pdf' : 'jpg'}`;
    const { error } = await sb.storage.from(ENTRADA_BUCKET).upload(ruta, blob, { contentType: pdf ? 'application/pdf' : 'image/jpeg' });
    if (error) throw error;
    const nombre = String(file.name || '').split(/[\\/]/).pop().replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, 120) || null;
    params = { p_offer: oferta, p_kind: pdf ? 'pdf' : 'image', p_path: ruta, p_name: nombre, p_qr: qr };
    try {
      const r = await llamar('add_external_ticket', params);
      return { id: r?.id, qr };
    } catch (e) {
      // No se ha guardado: la subida, fuera (si no, la quita la limpieza).
      sb.storage.from(ENTRADA_BUCKET).remove([ruta]).catch(() => {});
      throw e;
    }
  }
  const r = await llamar('add_external_ticket', { p_offer: oferta, p_kind: 'qr', p_qr: qr });
  return { id: r?.id, qr };
}

/** Escanear el QR de la entrada con la cámara: devuelve su texto (null si se cierra). */
function escaneaEntrada() {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'dialogo';
    d.setAttribute('aria-labelledby', 'esc-t');
    d.innerHTML = `<h2 id="esc-t">${esc(t('Escanear el QR de la entrada'))}</h2>
      <p class="muted">${esc(t('Apunta al QR de tu entrada'))}</p>
      <div class="escaner"><video muted playsinline></video><span class="escaner-marco" aria-hidden="true"></span></div>
      <p class="muted" role="alert" hidden></p>
      <div class="dialogo-botones"><button type="button" class="pill">${esc(t('Cancelar'))}</button></div>`;
    document.body.appendChild(d);
    const video = d.querySelector('video');
    const aviso = d.querySelector('[role=alert]');
    let flujo = null;
    let vivo = true;
    let leido = null;
    const fin = () => { vivo = false; flujo?.getTracks().forEach((x) => x.stop()); };
    d.querySelector('button').onclick = () => d.close();
    d.addEventListener('close', () => { fin(); d.remove(); resolve(leido); });
    d.showModal();
    (async () => {
      try {
        flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      } catch (e) {
        aviso.textContent = e && e.name === 'NotAllowedError'
          ? t('Sin permiso para la cámara. Actívalo en el candado de la barra de direcciones.')
          : t('No se ha podido abrir la cámara. Sube una foto o captura de la entrada.');
        aviso.hidden = false;
        return;
      }
      if (!vivo) { fin(); return; }
      video.srcObject = flujo;
      await video.play().catch(() => {});
      const vuelta = async () => {
        if (!vivo) return;
        if (video.readyState >= 2 && video.videoWidth) {
          const txt = qrLimpio(await leeQrImagen(video, video.videoWidth, video.videoHeight));
          if (txt) {
            leido = txt;
            if (navigator.vibrate) navigator.vibrate(40);
            d.close();
            return;
          }
        }
        setTimeout(vuelta, 250);
      };
      vuelta();
    })();
  });
}

// ── La pantalla ───────────────────────────────────────────────────────────
RUTAS.entrada = async ([id]) => {
  if (!ENTRADA_UUID.test(id || '')) { enlaceIncompleto(); return; }
  const oid = id.toLowerCase();
  if (!exigeSesion(`entrada/${oid}`)) return;
  const [todas, encendido, fila] = await Promise.all([
    misEntradasWeb({ otraVez: true }),
    entradasEncendidas(),
    llamar('offer_detail', { p_id: oid, p_rp: null }).catch(() => null),
  ]);
  const of = Array.isArray(fila) ? fila[0] : fila;
  const mias = todas.filter((x) => x.offer_id === oid);
  const vivas = mias.filter((x) => !x.purged_at);
  const x0 = mias[0];
  const titulo = x0?.offer_title || of?.title || '';
  const negocio = x0?.business_name || of?.business_name || '';
  const empieza = x0?.event_at || of?.event_at || null;
  const pasada = x0 ? entradaPasada(x0.ends_at, x0.event_at) : entradaPasada(of?.event_end_at, of?.event_at);
  const conEnlace = !!(x0?.external_url || of?.external_url);
  // El negocio borró el evento (TANDA 2, 11-12): la entrada se queda hasta
  // 30 días después, pero no se añaden más. Sin la migración no viene.
  const borrado = mias.some((x) => x.offer_gone === true);
  // El negocio lo ha cancelado (P05, A-149; migración 20261299801030 de la
  // app): se dice y no se añaden más. Sin la migración no viene.
  const cancelada = !borrado && mias.some((x) => x.offer_cancelled === true);
  const puede = encendido && !pasada && !cancelada && !borrado && vivas.length < 10 && (mias.length > 0 || (conEnlace && of?.kind === 'future_event'));
  if (!mias.length && !of) {
    pinta(pantallaVacia({ icono: 'link', titulo: t('Esta publicación ya no está disponible.'), h: 'h1', botones: botonTuCuenta() }));
    return;
  }
  if (!mias.length && !puede) {
    pinta(pantallaVacia({ icono: 'local_activity', titulo: t('Tu entrada'), h: 'h1',
      texto: encendido ? t('El evento ya ha terminado o se ha cancelado.') : t('Ahora mismo no se pueden guardar entradas.'),
      botones: `<a class="pill accent" href="${pre}/o/${encodeURIComponent(oid)}">${esc(titulo || t('Ver la publicación'))}</a>` }));
    return;
  }
  const borra = x0?.delete_at;
  const dia = (iso) => fecha(iso, { day: 'numeric', month: 'long', year: 'numeric' });
  const pronto = borra && vivas.length && Date.parse(borra) > Date.now() && Date.parse(borra) - Date.now() <= 3 * 864e5;
  const monedero = vivas.some((x) => x.qr_text) && (await monederoListo());
  const item = (x, i) => {
    const qr = x.qr_text ? qrDe(x.qr_text) : null;
    return `<div class="entrada-item" data-id="${esc(x.id)}">
      ${vivas.length > 1 ? `<h2 class="h3">${esc(t('Entrada {n}').replace('{n}', i + 1))}</h2>` : ''}
      ${qr ? `<div class="qr entrada-qr" role="img" aria-label="${esc(t('QR de tu entrada'))}">${qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true })}</div>` : ''}
      ${x.kind === 'image' ? `<p><img class="entrada-foto" data-ruta="${esc(x.file_path)}" alt="${esc(t('Foto de tu entrada'))}"></p>` : ''}
      ${x.kind === 'pdf' ? `<p><button type="button" class="pill" data-pdf="${esc(x.file_path)}">${ic('picture_as_pdf')} ${esc(x.file_name || t('Entrada en PDF'))}</button></p>` : ''}
      ${qr && monedero ? `<p><button type="button" class="pill monedero" data-monedero="${esc(x.id)}">${ic('account_balance_wallet')} ${esc(textoMonedero())}</button></p>` : ''}
      <div class="acciones">
        <button type="button" class="pill" data-baja="${esc(x.id)}">${ic('download')} ${esc(t('Descargar'))}</button>
        <button type="button" class="pill" data-quita="${esc(x.id)}">${ic('delete')} ${esc(t('Quitar'))}</button>
      </div></div>`;
  };
  pinta(`
    <p class="crumbs"><a href="/cuenta/planes">${esc(t('Tus planes'))}</a></p>
    <h1>${esc(titulo)}</h1>
    <p class="muted">${esc([negocio, empieza ? fecha(empieza) : ''].filter(Boolean).join(' · '))}</p>
    ${cancelada && vivas.length ? `<div class="aviso-caja" role="status"><p>${esc(t('Evento cancelado. Consulta con quien te vendió la entrada (devolución o fecha nueva).'))}</p></div>` : ''}
    ${mias.length && !cancelada ? `<p><span class="tag${pasada ? ' off' : ''}">${esc(pasada ? t('Tenías entrada') : t('Tienes entrada'))}</span></p>` : ''}
    ${borrado && vivas.length ? `<div class="aviso-caja" role="status"><p>${esc(t('El negocio ha borrado este evento. Tu entrada se queda aquí hasta el {date}.').replace('{date}', dia(borra)))}</p></div>` : ''}
    ${pronto ? `<div class="aviso-caja" role="status"><p><b>${esc((vivas.some((x) => x.qr_text)
    ? t('Tu entrada se borra de Klendar el {date}. Descárgala o añádela a tu monedero si la quieres guardar.')
    // P15 · A-180: sin QR no hay pase de monedero.
    : t('Tu entrada se borra de Klendar el {date}. Descárgala si la quieres guardar.')).replace('{date}', dia(borra)))}</b></p></div>` : ''}
    ${!mias.length ? `<p>${esc(t('¿Compraste la entrada fuera de Klendar? Guárdala aquí para enseñarla en la puerta, también sin conexión. Solo la ves tú.'))}</p>`
    : !vivas.length ? `<p>${esc(borrado ? t('La entrada ya se ha borrado de Klendar (30 días después del evento).') : t('La entrada ya se ha borrado de Klendar (30 días después del evento). El plan se queda.'))}</p>
      <p><button type="button" class="pill" id="entrada-quita-todo">${ic('delete')} ${esc(t('Quitar de Klendar'))}</button></p>`
      : vivas.map(item).join('')}
    ${puede ? `${mias.length ? `<h2 class="h3">${esc(t('Añadir otra entrada'))}</h2>` : ''}
      <div class="acciones">
        <button type="button" class="pill" id="entrada-escanea">${ic('qr_code_scanner')} ${esc(t('Escanear el QR de la entrada'))}</button>
        <label class="pill" id="entrada-sube-l">${ic('upload_file')} ${esc(t('Subir una foto, captura o PDF'))}
          <input type="file" id="entrada-sube" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf" hidden></label>
      </div>
      <p class="muted">${esc(t('Si el QR de tu entrada cambia cada poco (en la app de la ticketera), enséñalo desde esa app: aquí se guarda tal cual.'))}</p>` : ''}
    <p class="muted">${esc(t('Klendar no comprueba la entrada ni sabe si se ha usado: vale lo que diga quien la vendió.'))}</p>
    ${borra && vivas.length ? `<p class="muted">${esc(t('Se borra de Klendar el {date}, 30 días después del evento.').replace('{date}', dia(borra)))}</p>`
    : !mias.length ? `<p class="muted">${esc(t('Se borra sola 30 días después del evento.'))}</p>` : ''}`);

  // Las fotos, con un enlace de unos minutos (el Storage es privado).
  for (const img of view.querySelectorAll('img.entrada-foto')) {
    sb.storage.from(ENTRADA_BUCKET).createSignedUrl(img.dataset.ruta, 600)
      .then(({ data }) => { if (data?.signedUrl) img.src = data.signedUrl; }, () => {});
  }
  for (const b of view.querySelectorAll('[data-pdf]')) {
    b.addEventListener('click', async () => {
      const ventana = window.open('', '_blank');
      const { data } = await sb.storage.from(ENTRADA_BUCKET).createSignedUrl(b.dataset.pdf, 300).catch(() => ({}));
      if (data?.signedUrl && ventana) { ventana.opener = null; ventana.location.href = data.signedUrl; } else { ventana?.close(); toast(amable(''), true); }
    });
  }
  for (const b of view.querySelectorAll('[data-monedero]')) b.addEventListener('click', () => aMonedero(b.dataset.monedero));
  for (const b of view.querySelectorAll('[data-baja]')) {
    b.addEventListener('click', async () => {
      const x = vivas.find((y) => y.id === b.dataset.baja);
      if (!x) return;
      b.disabled = true;
      try {
        if (x.file_path) {
          const { data, error } = await sb.storage.from(ENTRADA_BUCKET).download(x.file_path);
          if (error) throw error;
          bajaBlob(data, x.file_path.split('/').pop());
        } else {
          const png = await qrPng(x.qr_text);
          if (png) bajaBlob(png, `entrada-${x.id.slice(0, 8)}.png`);
        }
      } catch { toast(amable(''), true); }
      b.disabled = false;
    });
  }
  for (const b of view.querySelectorAll('[data-quita]')) {
    b.addEventListener('click', async () => {
      if (!(await confirma({ titulo: t('¿Quitar esta entrada?'), texto: t('Se borra de Klendar. La entrada sigue valiendo: la tienes donde la compraste.'),
        aceptar: t('Quitar'), peligro: true }))) return;
      try {
        await llamar('remove_external_ticket', { p_id: b.dataset.quita });
        toast(t('Entrada quitada.'));
        await RUTAS.entrada([oid]);
      } catch (e) { toast(e.message || amable(''), true); }
    });
  }
  // Lo que queda tras los 30 días («Tenías entrada», sin nada dentro): fuera
  // también (revisión del 10-12, punto 3a). Sin la migración, la base no lo
  // quita y se dice que no se ha podido.
  $('#entrada-quita-todo')?.addEventListener('click', async () => {
    if (!(await confirma({ titulo: t('¿Quitar de Klendar?'), texto: t('Se quita de Klendar lo que queda de esta entrada. El plan no se toca.'),
      aceptar: t('Quitar'), peligro: true }))) return;
    try {
      const hechos = await Promise.all(mias.map((x) => llamar('remove_external_ticket', { p_id: x.id })));
      if (!hechos.some((h) => h === true)) throw new Error(amable(''));
      toast(t('Entrada quitada.'));
      await RUTAS.entrada([oid]);
    } catch (e) { toast(e.message || amable(''), true); }
  });
  const tras = async (r, aviso = t('Entrada guardada. Ya sale en Planes.')) => {
    toast(aviso);
    await RUTAS.entrada([oid]);
    if (r?.id && r.qr && (await monederoListo())
      && await confirma({ titulo: t('¿La añades también a tu monedero?'), texto: t('Así la tienes a mano en la puerta sin abrir Klendar.'),
        aceptar: textoMonedero(), cancelar: t('Ahora no') })) aMonedero(r.id);
  };
  $('#entrada-escanea')?.addEventListener('click', async () => {
    const qr = await escaneaEntrada();
    if (!qr) return;
    try { await tras(await guardaEntrada(oid, { qr })); } catch (e) { toast(errorEntrada(e), true); }
  });
  $('#entrada-sube')?.addEventListener('change', async (ev) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    const l = $('#entrada-sube-l');
    l?.setAttribute('aria-busy', 'true');
    try {
      const foto = (await tipoFichero(file)) === 'imagen';
      const r = await guardaEntrada(oid, { file });
      await tras(r, foto && !r.qr ? t('No hemos encontrado un QR en la foto: la guardamos como foto.') : undefined);
    } catch (e) { toast(errorEntrada(e), true); } finally { l?.removeAttribute('aria-busy'); }
  });
};
