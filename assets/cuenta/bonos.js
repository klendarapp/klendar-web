/* «Tu cuenta»: bonos pagados en el local (tanda B, migración 20261202100000).
 *
 * - «Tu QR de cliente» (/cuenta/qr-cliente): lo escanea el negocio para cargar un
 *   bono o descontar un uso. Cambia cada 30 segundos (una captura vieja no
 *   vale): la clave y el secreto se piden a `customer_qr_key` y la firma se
 *   calcula aquí con HMAC-SHA256, igual que la app y que la base
 *   (`customer_qr_check`). El secreto solo vive en la memoria de la página.
 * - En «Tarjetas y bonos» (/cuenta/tarjetas, app.js): arriba el QR de cliente y,
 *   debajo de las tarjetas de sellos, el apartado «Bonos».
 * - Cada bono (/cuenta/bono/<id>): usos que quedan, caducidad, qué incluye,
 *   condiciones e historial de usos.
 *
 * Va después de app.js y usa lo suyo (`RUTAS`, `llamar`, `pinta`, `t`, `esc`,
 * `ic`, `fecha`, `money`, `pantallaVacia`…). Comparten ámbito: los nombres de
 * aquí empiezan por `bono`.
 */
'use strict';

Object.assign(ERRORES, {
  qr_expired: 'Ese QR ya no vale.',
  qr_invalid: 'No es un QR de cliente de Klendar.',
});

// Tus bonos: los activos enteros y los gastados o caducados por partes, 20 y
// «Ver más» (`my_passes` con `p_part`, migración 20261280500000; igual que la
// app). Contra una base sin las partes, la llamada de antes (todos).
const BONOS_POR_PARTE = 20;
async function bonosMios() {
  try {
    const [activos, hechos] = await Promise.all([
      llamar('my_passes', { p_part: 'active' }),
      llamar('my_passes', { p_part: 'done', p_limit: BONOS_POR_PARTE }),
    ]);
    return { bonos: [...(activos || []), ...(hechos || [])], mas: (hechos || []).length >= BONOS_POR_PARTE };
  } catch {
    return { bonos: (await llamar('my_passes', {})) || [], mas: false };
  }
}
/** Los gastados o caducados siguientes a `ultimo`. */
const bonosMas = async (ultimo) => (await llamar('my_passes', {
  p_part: 'done', p_limit: BONOS_POR_PARTE, p_before: ultimo.sold_at, p_before_id: ultimo.id,
})) || [];
/** Uno tuyo, esté como esté (o null). */
async function bonoMio(id) {
  try {
    return ((await llamar('my_passes', { p_id: id })) || [])[0] || null;
  } catch {
    return ((await llamar('my_passes', {})) || []).find((x) => x.id === id) || null;
  }
}

/** «12 de noviembre de 2027». */
const bonoFecha = (iso) => fecha(iso, { day: 'numeric', month: 'long', year: 'numeric' });
/** «Te quedan 7 de 10». */
const bonoQuedan = (left, total) => (EN ? `${left} of ${total} left`
  : left === 1 ? `Te queda 1 de ${total}` : `Te quedan ${left} de ${total}`);

/** Lo que se dice del estado o de la caducidad. */
function bonoEstado(p) {
  switch (p.state) {
    case 'used_up': return t('Gastado: no quedan usos');
    case 'expired': return p.expires_at ? `${t('Caducó el')} ${bonoFecha(p.expires_at)}` : t('Caducado');
    case 'closed': return t('El negocio ya no está en Klendar. Lo que quede, reclámaselo al negocio.');
    default: return p.expires_at ? `${t('Caduca el')} ${bonoFecha(p.expires_at)}` : t('Sin caducidad');
  }
}

/** La barra de lo que queda (neutra: el texto lo dice todo). */
const bonoBarra = (p) => `<span class="bono-barra" aria-hidden="true"><span style="width:${p.uses_total ? Math.round((p.uses_left / p.uses_total) * 100) : 0}%"></span></span>`;

/** Un bono en «Tarjetas y bonos». */
function bonoFila(p) {
  return `<a class="ocard bono" href="/cuenta/bono/${esc(p.id)}">
      ${p.business_logo ? `<img src="${esc(p.business_logo)}" alt="" loading="lazy">` : `<span class="ph">${ic('local_activity')}</span>`}
      <span class="ocard-body"><b>${esc(p.name)}</b>
        <span class="muted">${esc(p.business_name || '')}</span>
        <span class="bono-quedan">${esc(bonoQuedan(p.uses_left, p.uses_total))}</span>
        ${bonoBarra(p)}
        <span class="${p.state === 'active' ? 'muted' : 'bono-estado'}">${esc(bonoEstado(p))}</span>
      </span>
    </a>`;
}

// ── Tu QR de cliente ──────────────────────────────────────────────────────
let BONO_RELOJ = null;
/** HMAC-SHA256(secreto, texto) en hexadecimal. */
async function bonoFirma(secreto, texto) {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(texto)));
  return [...s].map((b) => b.toString(16).padStart(2, '0')).join('');
}

RUTAS['qr-cliente'] = async () => {
  if (!exigeSesion('qr-cliente')) return;
  if (!window.crypto?.subtle) {
    pinta(pantallaVacia({ icono: 'qr_code_2', titulo: t('Tu QR de cliente'), h: 'h1',
      texto: t('Este navegador no puede enseñar el QR. Ábrelo en la app de Klendar o en otro navegador.') }));
    return;
  }
  const clave = await llamar('customer_qr_key', {});
  const desfase = Number(clave.now || 0) - Math.floor(Date.now() / 1000);
  const paso = Number(clave.step || 30);
  pinta(`
    <p class="crumbs"><a href="/cuenta/tarjetas">${esc(t('Tarjetas y bonos'))}</a></p>
    <div class="ticket">
      <h1>${esc(t('Tu QR de cliente'))}</h1>
      <p>${esc(t('Enséñaselo al negocio para cargar un bono o descontar un uso.'))}</p>
      <div class="qr" id="qr-cliente" role="img" aria-label="${esc(t('Tu QR de cliente'))}"></div>
      <p class="muted" id="qr-cambia" aria-hidden="true"></p>
      <p class="muted">${esc(t('Solo un negocio de Klendar puede leerlo, y ve tu nombre visible y tus bonos de ese negocio.'))}</p>
    </div>`);
  let ventanaPintada = -1;
  const tick = async () => {
    const caja = $('#qr-cliente');
    if (!caja) { clearInterval(BONO_RELOJ); BONO_RELOJ = null; return; }
    const ahora = Math.floor(Date.now() / 1000) + desfase;
    const w = Math.floor(ahora / paso);
    $('#qr-cambia').textContent = EN ? `Changes in ${paso - (ahora % paso)}s: a screenshot won't work`
      : `Cambia en ${paso - (ahora % paso)} s: una captura no sirve`;
    if (w !== ventanaPintada) {
      ventanaPintada = w;
      const firma = (await bonoFirma(clave.secret, `${clave.key}.${w}`)).slice(0, 12);
      const qr = window.qrcode(0, 'M');
      qr.addData(`https://klendar.app/c/${clave.key}.${w}.${firma}`);
      qr.make();
      caja.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    }
    // El anillo se vacía en los 30 s (como la app).
    anilloQr(caja, paso - (ahora % paso), paso);
  };
  if (BONO_RELOJ) clearInterval(BONO_RELOJ);
  BONO_RELOJ = setInterval(tick, 1000);
  await tick();
};

// ── El justificante (decisión de Iván n.º 6, 9-12; T25) ───────────────────
// Qué negocio lo vende y lo cumple, cuándo se compró y por cuánto, los usos
// que quedan, la caducidad, lo que incluye, las condiciones y cada uso, en un
// .txt (como la app: `pass_receipt.dart`). Para reclamárselo al negocio,
// también después de eliminar la cuenta.
function bonoJustificante(p) {
  const usos = p.uses || [];
  const lv = (k, v) => `${k}: ${v}`;
  const texto = [
    t('Justificante de bono · Klendar'),
    '',
    lv(t('Bono'), p.name),
    p.business_name ? t('Lo vende y lo cumple {negocio}').replace('{negocio}', p.business_name) : '',
    p.sold_at ? lv(t('Lo compraste'), [bonoFecha(p.sold_at), money(p.price_cents, p.currency)].filter(Boolean).join(' · ')) : '',
    t('Usos sin gastar: {left} de {total}').replace('{left}', p.uses_left).replace('{total}', p.uses_total),
    bonoEstado(p),
    p.includes ? lv(t('Incluye'), p.includes) : '',
    p.terms ? lv(t('Condiciones'), p.terms) : '',
    '',
    t('Historial'),
    ...(usos.length ? usos.map((u, i) => `${EN ? 'Use' : 'Uso'} ${usos.length - i} · ${fecha(u.at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`)
      : [t('Aún no lo has usado.')]),
    '',
    lv(t('Referencia'), p.id),
    t('Justificante hecho el {date}').replace('{date}', bonoFecha(new Date().toISOString())),
    '',
    t('El bono lo vende y lo cumple el negocio, y lo pagaste allí. Klendar solo lleva la cuenta de los usos. Si tienes algún problema con él, habla con el negocio.'),
  ].filter((x, i, a) => x !== '' || (a[i - 1] !== '' && i > 0)).join('\n');
  const blob = new Blob([`\uFEFF${texto}\n`], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `klendar-bono-${String(p.id).slice(0, 8)}.txt`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ── Un bono ───────────────────────────────────────────────────────────────
RUTAS.bono = async ([id]) => {
  if (!exigeSesion(`bono/${id}`)) return;
  const p = await bonoMio(id);
  if (!p) {
    pinta(pantallaVacia({ icono: 'local_activity', titulo: t('Ese bono no está'), h: 'h1',
      texto: t('Puede que el negocio deshiciera la venta. Tus bonos están en «Tarjetas y bonos».'),
      botones: `<a class="pill accent" href="/cuenta/tarjetas">${esc(t('Tarjetas y bonos'))}</a>` }));
    return;
  }
  const usos = p.uses || [];
  const dato = (k, v) => (v ? `<div class="fila fila-dato"><span class="fila-t"><small>${esc(k)}</small><b>${esc(v)}</b></span></div>` : '');
  pinta(`
    <p class="crumbs"><a href="/cuenta/tarjetas">${esc(t('Tarjetas y bonos'))}</a></p>
    <h1>${esc(p.name)}</h1>
    ${p.business_name ? `<p class="muted">${p.business_slug
    ? `<a href="${I18N.web('', '/en')}/b/${esc(p.business_slug)}">${esc(t('Lo vende y lo cumple {negocio}').replace('{negocio}', p.business_name))}</a>`
    : esc(t('Lo vende y lo cumple {negocio}').replace('{negocio}', p.business_name))}</p>` : ''}
    <div class="bono-caja">
      <p class="bono-quedan grande">${esc(bonoQuedan(p.uses_left, p.uses_total))}</p>
      ${bonoBarra(p)}
      <p>${esc(bonoEstado(p))}</p>
      ${p.state === 'active' ? `<p><a class="pill accent" href="/cuenta/qr-cliente">${ic('qr_code_2')} ${esc(t('Enseñar mi QR'))}</a></p>
        <p class="muted">${esc(t('El negocio lo escanea y descuenta un uso.'))}</p>` : ''}
    </div>
    <div class="lista">
      ${dato(t('Incluye'), p.includes)}
      ${dato(t('Condiciones'), p.terms)}
      ${dato(t('Lo compraste'), [bonoFecha(p.sold_at), money(p.price_cents, p.currency)].filter(Boolean).join(' · '))}
    </div>
    <h2 class="seccion-t">${esc(t('Historial'))}</h2>
    ${usos.length ? `<ul class="bono-usos">${usos.map((u, i) => `<li>${esc(`${EN ? 'Use' : 'Uso'} ${usos.length - i} · ${fecha(u.at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`)}</li>`).join('')}</ul>`
    : `<p class="muted">${esc(t('Aún no lo has usado.'))}</p>`}
    <p><button type="button" class="pill" id="bono-justificante">${ic('download')} ${esc(t('Descargar justificante'))}</button></p>
    <p class="muted nota">${esc(t('El bono lo vende y lo cumple el negocio, y lo pagaste allí. Klendar solo lleva la cuenta de los usos. Si tienes algún problema con él, habla con el negocio.'))}</p>`);
  $('#bono-justificante').addEventListener('click', () => bonoJustificante(p));
  if (p.state === 'active') bonoNav(p.id);
};

/** Con dos o más bonos en uso: «‹ Bono 2 de 3 ›» con los puntos encima del
 * bono, flechas con su nombre para el lector y deslizar de lado sobre él
 * (A-150, B14; como `navCodigos` de «Tu código» y `PassSwitcher` de la app).
 * Los en uso, en el orden de «Tarjetas y bonos». Sin red o con uno, nada. */
async function bonoNav(id) {
  let activos = [];
  try {
    activos = ((await llamar('my_passes', { p_part: 'active' })) || []).filter((x) => x.state === 'active');
  } catch {
    try { activos = ((await llamar('my_passes', {})) || []).filter((x) => x.state === 'active'); } catch { return; }
  }
  const i = activos.findIndex((x) => x.id === id);
  const caja = $('.bono-caja');
  // Ya se ha ido a otra pantalla mientras contestaba: nada.
  if (activos.length < 2 || i < 0 || !caja || $('.codigo-nav')) return;
  const ir = (j) => (j >= 0 && j < activos.length ? `bono/${encodeURIComponent(activos[j].id)}` : null);
  const ant = ir(i - 1);
  const sig = ir(i + 1);
  const flecha = (ruta, icono, nombre) => (ruta
    ? `<a class="pill icono" href="/cuenta/${ruta}" aria-label="${esc(nombre)}" title="${esc(nombre)}">${ic(icono)}</a>`
    : `<span class="pill icono" aria-disabled="true" aria-label="${esc(nombre)}">${ic(icono)}</span>`);
  const nav = document.createElement('nav');
  nav.className = 'codigo-nav';
  nav.setAttribute('aria-label', t('Bonos'));
  nav.innerHTML = `${flecha(ant, 'chevron_left', t('Bono anterior'))}
    <span class="codigo-nav-t"><b aria-live="polite">${esc(t('Bono {n} de {m}').replace('{n}', i + 1).replace('{m}', activos.length))}</b>
      <span class="puntos" aria-hidden="true">${activos.slice(0, 8).map((_, k) => `<i${k === i ? ' class="si"' : ''}></i>`).join('')}</span></span>
    ${flecha(sig, 'chevron_right', t('Bono siguiente'))}`;
  $('h1', view)?.before(nav);
  // Deslizar de lado sobre el bono: al siguiente (hacia la izquierda) o al anterior.
  let x0 = null;
  let y0 = null;
  caja.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; });
  caja.addEventListener('pointerup', (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0;
    const dy = e.clientY - y0;
    x0 = null;
    if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx)) return;
    const destino = dx < 0 ? sig : ant;
    if (destino) irA(destino);
  });
}
