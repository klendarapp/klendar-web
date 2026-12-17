/* Programa de puntos en «Tu cuenta» (RUTAS §4zzz-puntos de la app;
 * migraciones 20261299600000…20261299600030). Como la app:
 *
 * - `/cuenta/puntos`: tus puntos en cada negocio y los premios por usar
 *   («Tus puntos» de «Tarjetas y bonos»).
 * - `/cuenta/puntos/<negocio>`: el saldo, cómo se ganan (por euro con el
 *   redondeo hacia abajo dicho, por visita una al día o por reserva a la que
 *   vas), la caducidad y lo próximo que caduca, el plazo si el negocio lo
 *   apaga, lo cambia o se va, lo pendiente por el tope del día, el bloqueo
 *   por «No vino» (conserva, no canjea), los premios con «Canjear» o cuántos
 *   faltan, los códigos por usar y todos los movimientos. Los avisos de la
 *   app (`/points/<negocio>`) llevan aquí.
 * - `/cuenta/puntos/<negocio>/<canje>`: el código del premio con su QR; pasa
 *   a «¡Canjeado!» al validarlo; «Ya no lo quiero» devuelve los puntos.
 * - Los movimientos, todos y por partes (`my_points_movements`; historial,
 *   17-12: antes, los 40 últimos de cada negocio): en `/cuenta/puntos` los
 *   de todos los negocios (con su nombre; uno que ya no está en Klendar, con
 *   el de entonces) y en la página de cada negocio los suyos. Sin la función
 *   (prod antes de la migración), los 40 de la ficha.
 * - En «Tarjetas y bonos» (`puntosCodigosHtml`; antes en «Tus códigos»,
 *   A-153, C49) y al eliminar la cuenta
 *   (`puntosBorrarLineas`), lo mismo que la app.
 *
 * Detrás de `app_config.loyalty_points`: apagado, nada. Sin las migraciones
 * (la web va contra prod antes de que Iván las suba), tampoco.
 *
 * Va después de app.js y usa lo suyo.
 */
'use strict';

/** ¿Programa de puntos encendido? Una vez por carga; sin respuesta, no. */
let PUNTOS_ON = null;
function puntosEncendidos() {
  if (!PUNTOS_ON) {
    PUNTOS_ON = sb.from('app_config').select('value').eq('key', 'loyalty_points').limit(1)
      .then(({ data }) => data?.[0]?.value?.enabled === true, () => false);
  }
  return PUNTOS_ON;
}
/** La base sin la función (prod antes de las migraciones): como apagado. */
const puntosSinBase = (e) => /Could not find the function|PGRST202|42883|does not exist/i.test(String(e?.clave || e?.message || ''));
async function puntosLlama(fn, args) {
  try { return await llamar(fn, args); } catch (e) { if (puntosSinBase(e)) return null; throw e; }
}

const puntosNum = (n) => Number(n || 0).toLocaleString(LOC);
const puntosN = (n) => (Number(n) === 1 ? t('1 punto') : t('{n} puntos').replace('{n}', puntosNum(n)));
const puntosDia = (iso) => (iso ? fecha(iso, { day: 'numeric', month: 'long' }) : '');
const PUNTOS_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Cómo se ganan, en una frase (como `pointsHowText` en la app). */
function puntosComo(p) {
  const n = Number(p.earn_points) || 0;
  if (p.earn_mode === 'euro') {
    return (n === 1 ? t('1 punto por cada euro que gastas') : t('{n} puntos por cada euro que gastas').replace('{n}', n))
      + ` ${t('(euros enteros, hacia abajo: 12,90 € cuentan como 12 €).')}`;
  }
  if (p.earn_mode === 'visit') {
    return n === 1 ? t('1 punto por visita (una al día).') : t('{n} puntos por visita (una al día).').replace('{n}', n);
  }
  if (p.earn_mode === 'attended') {
    return n === 1 ? t('1 punto por cada reserva a la que vas.') : t('{n} puntos por cada reserva a la que vas.').replace('{n}', n);
  }
  return '';
}

/** Un movimiento: «+12 · 2x1 cañas · 5 de diciembre · Pendiente» y, debajo,
 * el negocio ([conNegocio]) y el motivo que escribió el negocio al restarlos. */
function puntosMovimiento(h, conNegocio = false) {
  const suma = ['earn', 'pending', 'refund'].includes(h.kind);
  const resta = ['prize', 'expired', 'removed'].includes(h.kind);
  const signo = suma ? '+' : resta ? '−' : '';
  // Como la app (A-179): la visita por el QR del local o con «Dar en el
  // momento» es «Visita»; lo dado por gasto en el momento, «Te los dieron…».
  const que = h.what || (['visit', 'visit_qr', 'spot_visit'].includes(h.source) ? t('Visita')
    : ['spot', 'spot_euro'].includes(h.source) ? t('Te los dieron en el local')
    : h.source === 'attended' ? t('Fuiste a tu reserva') : '');
  const etiqueta = h.kind === 'pending' ? t('Pendiente de aprobar') : h.kind === 'rejected' ? t('No aprobados')
    : h.kind === 'refund' ? t('Devueltos') : h.kind === 'expired' ? t('Caducados')
      : h.kind === 'removed' ? t('Descontados') : h.kind === 'prize' && h.status === 'pending' ? t('Sin usar') : '';
  const negocio = conNegocio && h.business_name
    ? (h.business_id ? h.business_name : t('{nombre} (ya no está en Klendar)').replace('{nombre}', h.business_name)) : '';
  const debajo = [negocio, h.note ? t('Motivo: {motivo}').replace('{motivo}', h.note) : ''].filter(Boolean).join(' · ');
  return `<li class="puntos-mov"><b>${esc(`${signo}${puntosNum(h.points)}`)}</b>
    <span>${esc([que, puntosDiaAno(h.at)].filter(Boolean).join(' · '))}</span>
    ${etiqueta ? `<span class="tag off">${esc(etiqueta)}</span>` : ''}
    ${debajo ? `<span class="muted">${esc(debajo)}</span>` : ''}</li>`;
}

/** El día, con el año si no es este (los movimientos llegan a años atrás). */
const puntosDiaAno = (iso) => (!iso ? '' : new Date(iso).getFullYear() === new Date().getFullYear()
  ? puntosDia(iso) : fecha(iso, { day: 'numeric', month: 'long', year: 'numeric' }));

/** De cuántos en cuántos llegan los movimientos. */
const PUNTOS_MOVS_PARTE = 50;

/** La primera parte de mis movimientos (de [negocio] o de todos); null sin la
 * función en la base. */
const puntosMovs = (negocio, ultimo) => puntosLlama('my_points_movements', {
  ...(negocio ? { p_business: negocio } : {}),
  p_limit: PUNTOS_MOVS_PARTE,
  ...(ultimo ? { p_before: ultimo.at, p_before_id: ultimo.id } : {}),
});

/** La lista de movimientos con «Ver más» si puede haber más. */
const puntosMovsHtml = (lista, conNegocio, conMas) => `<ul class="puntos-movs" id="puntosMovs">${lista.map((h) => puntosMovimiento(h, conNegocio)).join('')}</ul>
  ${conMas && lista.length >= PUNTOS_MOVS_PARTE ? `<p class="ver-mas"><button type="button" class="pill" id="puntosMovsMas">${esc(t('Ver más'))}</button></p>` : ''}`;

/** «Ver más» de los movimientos: los siguientes, al final de la lista. */
function puntosConectaMas(negocio, lista, conNegocio) {
  const mas = $('#puntosMovsMas');
  if (!mas) return;
  let ultimo = lista[lista.length - 1];
  mas.onclick = async () => {
    mas.disabled = true;
    try {
      const parte = (await puntosMovs(negocio, ultimo)) || [];
      $('#puntosMovs')?.insertAdjacentHTML('beforeend', parte.map((h) => puntosMovimiento(h, conNegocio)).join(''));
      if (parte.length) ultimo = parte[parte.length - 1];
      if (parte.length < PUNTOS_MOVS_PARTE) mas.closest('.ver-mas').remove();
      else mas.disabled = false;
    } catch (e) { mas.disabled = false; toast(e.message || String(e), true); }
  };
}

/** Las notas de la ficha de puntos (como `PointsCard` en la app). */
function puntosNotas(p) {
  const notas = [];
  if (p.team) notas.push(t('Eres del equipo de este negocio: aquí no sumas puntos.'));
  const hasta = puntosDia(p.cap?.until);
  if (hasta) {
    notas.push((p.cap.reason === 'program_off' ? t('Este negocio ha apagado sus puntos: puedes usar los tuyos hasta el {fecha}.')
      : p.cap.reason === 'mode_changed' ? t('Este negocio ha cambiado cómo se ganan los puntos: los que ya tienes valen hasta el {fecha}.')
        : t('Este negocio deja Klendar: puedes usar tus puntos hasta el {fecha}.')).replace('{fecha}', hasta));
  }
  if (p.next_expiry?.points) {
    notas.push(t('{n} caducan el {fecha}.').replace('{n}', puntosN(p.next_expiry.points)).replace('{fecha}', puntosDia(p.next_expiry.at)));
  }
  if (p.pending_points) {
    notas.push(t('{n} esperan a que el negocio los apruebe (pasan del tope del día).').replace('{n}', puntosN(p.pending_points)));
  }
  if (p.blocked_until) {
    notas.push(t('No puedes canjear premios hasta el {fecha} por no ir a una reserva sin anularla. Tus puntos siguen aquí.')
      .replace('{fecha}', puntosDia(p.blocked_until)));
  }
  return notas;
}

// ── /cuenta/puntos ────────────────────────────────────────────────────────
RUTAS.puntos = async ([negocio, canje]) => {
  if (!exigeSesion(['puntos', negocio, canje].filter(Boolean).join('/'))) return;
  if (!(await puntosEncendidos())) { pinta(pantallaVacia({ icono: 'redeem', titulo: t('Esto ya no está disponible.'), h: 'h1', botones: botonTuCuenta() })); return; }
  if (negocio && !PUNTOS_UUID.test(negocio)) { enlaceIncompleto(); return; }
  if (canje && !PUNTOS_UUID.test(canje)) { enlaceIncompleto(); return; }
  if (canje) return puntosCodigo(negocio, canje);
  if (negocio) return puntosNegocio(negocio);
  const [saldos, codigos, movs] = await Promise.all([
    puntosLlama('my_points', {}).then((x) => x || []),
    puntosLlama('my_points_claims', { p_limit: 50 }).then((x) => x || []),
    // Todos los movimientos, de todos los negocios (historial, 17-12).
    puntosMovs(null).then((x) => x || []).catch(() => []),
  ]);
  const vivos = codigos.filter((c) => c.status === 'pending' && c.code);
  pinta(`
    <p class="crumbs"><a href="/cuenta/tarjetas">${esc(t('Tarjetas y bonos'))}</a></p>
    <h1>${esc(t('Tus puntos'))}</h1>
    ${!saldos.length && !vivos.length && !movs.length ? pantallaVacia({
    icono: 'redeem',
    titulo: t('Todavía no tienes puntos'),
    texto: t('Algunos negocios dan puntos por lo que gastas, por cada visita o por ir a tus reservas. Los verás aquí.'),
    botones: `<a class="pill accent" href="${I18N.web('/descubre', '/en/discover')}">${esc(t('Ver ofertas'))}</a>`,
  }) : `${vivos.length ? `<h2 class="seccion-t">${esc(t('Premios por usar'))}</h2>
      <div class="olist">${vivos.map(puntosFilaCodigo).join('')}</div>` : ''}
    ${saldos.length ? `<h2 class="seccion-t">${esc(t('En cada negocio'))}</h2>
      <div class="olist">${saldos.map(puntosFilaSaldo).join('')}</div>` : ''}
    ${movs.length ? `<h2 class="seccion-t">${esc(t('Movimientos'))}</h2>${puntosMovsHtml(movs, true, true)}` : ''}`}`);
  puntosConectaMas(null, movs, true);
};

function puntosFilaSaldo(s) {
  const meta = [
    s.pending_claims ? (s.pending_claims === 1 ? t('1 premio por usar') : t('{n} premios por usar').replace('{n}', s.pending_claims)) : '',
    s.next_expiry_points ? t('{n} caducan el {fecha}.').replace('{n}', puntosN(s.next_expiry_points)).replace('{fecha}', puntosDia(s.next_expiry_at)) : '',
  ].filter(Boolean).join(' · ');
  return `<a class="ocard" href="/cuenta/puntos/${esc(s.business_id)}">
      ${s.business_logo ? `<img src="${esc(s.business_logo)}" alt="" loading="lazy">` : `<span class="ph">${ic('redeem')}</span>`}
      <span class="ocard-body"><b>${esc(s.business_name || '')}</b>
        <span class="muted">${esc(puntosN(s.balance))}</span>
        ${meta ? `<span class="ocard-meta"><span class="tag">${esc(meta)}</span></span>` : ''}
      </span></a>`;
}

function puntosFilaCodigo(c) {
  return `<a class="ocard" href="/cuenta/puntos/${esc(c.business_id)}/${esc(c.id)}">
      ${c.business_logo ? `<img src="${esc(c.business_logo)}" alt="" loading="lazy">` : `<span class="ph">${ic('redeem')}</span>`}
      <span class="ocard-body"><b>${esc(c.prize || '')}</b>
        <span class="muted">${esc([c.business_name, puntosN(c.cost)].filter(Boolean).join(' · '))}</span>
        <span class="ocard-meta"><span class="tag">${esc(t('Código activo'))}</span></span>
      </span></a>`;
}

/** «Tus puntos» en «Tarjetas y bonos», junto a los sellos (antes en «Tus
 * códigos»; A-153, C49): los premios por usar y un enlace a todo. */
async function puntosCodigosHtml() {
  try {
    if (!(await puntosEncendidos())) return '';
    const [saldos, codigos] = await Promise.all([
      puntosLlama('my_points', {}).then((x) => x || []),
      puntosLlama('my_points_claims', { p_limit: 50 }).then((x) => x || []),
    ]);
    const vivos = codigos.filter((c) => c.status === 'pending' && c.code);
    if (!saldos.length && !vivos.length) return '';
    return `<h2 class="seccion-t">${esc(t('Tus puntos'))}</h2>
      <div class="olist">${vivos.map(puntosFilaCodigo).join('')}${saldos.map(puntosFilaSaldo).join('')}</div>`;
  } catch { return ''; }
}

/** Al eliminar la cuenta: lo que se pierde (como la app). */
async function puntosBorrarLineas() {
  try {
    if (!(await puntosEncendidos())) return [];
    const saldos = (await puntosLlama('my_points', {})) || [];
    return saldos.filter((s) => s.balance > 0 || s.pending_claims > 0)
      .map((s) => t('{n} en {negocio}: se pierden.').replace('{n}', puntosN(s.balance)).replace('{negocio}', s.business_name || ''));
  } catch { return []; }
}

// ── Un negocio ────────────────────────────────────────────────────────────
async function puntosNegocio(id) {
  const [p, movsBase] = await Promise.all([
    puntosLlama('points_program_of', { p_business: id }),
    // Todos los movimientos de este negocio, por partes; sin la función, los
    // 40 de la ficha (historial, 17-12).
    puntosMovs(id).catch(() => null),
  ]);
  const movs = movsBase?.length ? movsBase : (p?.history || []);
  if (!p || (!p.live && !p.balance && !(p.claims || []).length && !movs.length)) {
    pinta(pantallaVacia({ icono: 'redeem', titulo: t('Este negocio ya no tiene puntos.'), h: 'h1', botones: `<a class="pill accent" href="/cuenta/puntos">${esc(t('Tus puntos'))}</a>` }));
    return;
  }
  // El nombre, de la ficha pública (points_program_of no lo trae).
  const nombre = await sb.from('businesses').select('name').eq('id', id).maybeSingle().then((r) => r.data?.name || '', () => '');
  const premios = p.prizes || [];
  // Como en la app (A-120): en el plazo final (programa apagado, sin
  // «live») lo ganado se sigue canjeando; solo el equipo y el bloqueo no.
  const puede = !p.team && !p.blocked_until;
  pinta(`
    <p class="crumbs"><a href="/cuenta/puntos">${esc(t('Tus puntos'))}</a></p>
    <div class="pl-titulo"><h1>${esc(nombre || t('Puntos'))}</h1>
      <a class="pill" href="${pre}/b/${esc(id)}">${ic('storefront')} ${esc(t('Ver el negocio'))}</a></div>
    <div class="card puntos-saldo">
      <p class="puntos-grande"><b>${esc(puntosNum(p.balance))}</b> <span>${esc(Number(p.balance) === 1 ? t('punto') : t('puntos'))}</span></p>
      ${p.live ? `<p class="muted">${esc(puntosComo(p))}</p>
      <p class="muted">${esc(p.expiry_months ? t('Cada tanda caduca a los {n} meses; te avisamos antes.').replace('{n}', p.expiry_months) : t('No caducan.'))}</p>` : ''}
      ${puntosNotas(p).map((x) => `<p class="hint">${esc(x)}</p>`).join('')}
    </div>
    ${(p.claims || []).length ? `<h2 class="seccion-t">${esc(t('Premios por usar'))}</h2>
      <div class="olist">${p.claims.map((c) => puntosFilaCodigo({ ...c, business_id: id, business_name: nombre })).join('')}</div>` : ''}
    ${premios.length ? `<h2 class="seccion-t">${esc(t('Premios'))}</h2>
      <ul class="puntos-premios">${premios.map((z) => {
    const falta = Number(z.cost) - Number(p.balance || 0);
    return `<li class="card"><b>${esc(z.name)}</b>${z.description ? `<span class="muted">${esc(z.description)}</span>` : ''}
        <span class="puntos-coste">${esc(puntosN(z.cost))}</span>
        ${falta > 0 ? `<span class="muted">${esc(t('Te faltan {n}').replace('{n}', puntosN(falta)))}</span>`
    : puede ? `<button type="button" class="pill accent" data-canjear="${esc(z.id)}">${esc(t('Canjear'))}</button>` : ''}</li>`;
  }).join('')}</ul>` : ''}
    <h2 class="seccion-t">${esc(t('Movimientos'))}</h2>
    ${movs.length ? puntosMovsHtml(movs, false, !!movsBase?.length)
    : `<p class="muted">${esc(t('Todavía no hay movimientos.'))}</p>`}`);
  if (movsBase?.length) puntosConectaMas(id, movs, false);
  $$('[data-canjear]').forEach((b) => {
    b.onclick = async () => {
      const z = premios.find((x) => x.id === b.dataset.canjear);
      if (!z) return;
      const ok = await confirma({
        titulo: t('¿Canjear «{premio}»?').replace('{premio}', z.name),
        texto: t('Se descuentan {n}. Tendrás un código para enseñarlo en el local durante 30 días; si no lo usas, te los devolvemos.').replace('{n}', puntosN(z.cost)),
        aceptar: t('Canjear'),
      });
      if (!ok) return;
      b.disabled = true;
      try {
        const r = await llamar('claim_points_prize', { p_prize: z.id });
        irA(`puntos/${id}/${r.id}`);
      } catch (e) {
        b.disabled = false;
        toast(puntosError(e), true);
      }
    };
  });
}

function puntosError(e) {
  const c = e?.clave || '';
  return c === 'not_enough_points' ? t('Todavía no tienes puntos suficientes.')
    : c === 'too_many_pending' ? t('Ya tienes 3 premios sin usar aquí. Usa uno antes de canjear otro.')
      : c === 'program_off' ? t('Este negocio ya no tiene puntos.')
        : c === 'adults_only' ? t('Este premio es solo para mayores de 18.')
          : c === 'no_show_blocked' ? t('Ahora no puedes canjear premios por no ir a una reserva sin anularla.')
            : e?.message || String(e);
}

// ── El código de un premio ────────────────────────────────────────────────
async function puntosCodigo(negocio, id) {
  // Se busca parte a parte (historial, 17-12: los canjeados ya no se quedan
  // en los 100 últimos). Sin la base nueva, la primera parte y basta.
  let c = null;
  let ultimo = null;
  for (let vuelta = 0; vuelta < 50 && !c; vuelta++) {
    const parte = (await puntosLlama('my_points_claims', ultimo
      ? { p_limit: 200, p_before: ultimo.validated_at || ultimo.created_at, p_before_id: ultimo.id }
      : { p_limit: 100 }).catch(() => null)) || [];
    c = parte.find((x) => x.id === id) || null;
    if (parte.length < (ultimo ? 200 : 100)) break;
    ultimo = parte[parte.length - 1];
  }
  if (!c) { pinta(pantallaVacia({ icono: 'redeem', titulo: t('Ese premio ya no está.'), h: 'h1', botones: `<a class="pill accent" href="/cuenta/puntos/${esc(negocio)}">${esc(t('Tus puntos'))}</a>` })); return; }
  const tz = c.time_zone || undefined;
  const volver = `/cuenta/puntos/${c.business_id || negocio}`;
  if (c.status === 'validated') { pintaCanjeado({ titulo: c.prize, negocio: c.business_name, at: c.validated_at, tz, volver }); return; }
  if (c.status !== 'pending' || !c.code) {
    pinta(`<p class="crumbs"><a href="${esc(volver)}">${esc(t('Tus puntos'))}</a></p>
      <div class="ticket"><p class="muted">${esc(c.business_name || '')}</p><h1>${esc(c.prize || '')}</h1>
        <p><span class="tag off">${esc(c.status === 'cancelled' ? t('Devueltos') : t('Caducado'))}</span></p></div>`);
    return;
  }
  const qr = window.qrcode(0, 'M');
  qr.addData(`https://klendar.app/r/${c.code}`);
  qr.make();
  pinta(`
    <p class="crumbs"><a href="${esc(volver)}">${esc(t('Tus puntos'))}</a></p>
    <div class="ticket">
      <p class="hecho-ic" aria-hidden="true">${ic('redeem')}</p>
      <h1>${esc(c.prize || '')}</h1>
      <p class="muted">${esc([c.business_name, puntosN(c.cost)].filter(Boolean).join(' · '))}</p>
      <div class="qr" role="img" aria-label="${esc(t('Código QR para que el negocio valide tu canje'))}">${qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true })}</div>
      <p><button type="button" class="codigo copiar" id="copiar" aria-label="${esc(t('Copiar el código'))}">${esc(codigoLegible(c.code))} ${ic('content_copy')}</button></p>
      <p class="muted">${esc(t('Enséñalo en el local hasta el {fecha}. Vale una vez.').replace('{fecha}', fecha(c.expires_at, { day: 'numeric', month: 'long' }, tz)))}</p>
      <p><button type="button" class="pill" id="noLoQuiero">${esc(t('Ya no lo quiero'))}</button></p>
    </div>`);
  $('#copiar')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(c.code); toast(t('Código copiado')); } catch { toast(t('No se ha podido copiar'), true); }
  });
  $('#noLoQuiero').onclick = async () => {
    const ok = await confirma({
      titulo: t('¿Ya no lo quieres?'),
      texto: t('El código deja de valer y te devolvemos {n}.').replace('{n}', puntosN(c.cost)),
      aceptar: t('Ya no lo quiero'),
    });
    if (!ok) return;
    try {
      await llamar('cancel_points_claim', { p_claim: c.id });
      toast(t('Te hemos devuelto {n}.').replace('{n}', puntosN(c.cost)));
      irA(volver.replace(/^\/cuenta\//, ''), { reemplaza: true, repinta: true });
    } catch (e) { toast(e.message || String(e), true); }
  };
  const sondeo = setInterval(async () => {
    try {
      const s = await llamar('points_claim_status', { p_code: c.code });
      if (s?.status !== 'validated') return;
      clearInterval(sondeo);
      pintaCanjeado({ titulo: c.prize, negocio: c.business_name, at: s.validated_at, tz, volver });
    } catch { /* sin red: se vuelve a mirar */ }
  }, 5000);
  alSalir(() => clearInterval(sondeo));
}
