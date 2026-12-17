/* «Tu cuenta»: lo que has ahorrado con Klendar (Fidelizar, tanda C,
 * migración 20261211100000 de la app). Lo mismo que en Cuenta de la app.
 *
 * - En «Tu cuenta», debajo de los accesos: «Este mes has ahorrado 23 € con
 *   Klendar» y el total (solo si hay algo ahorrado).
 * - /cuenta/ahorro: este mes, el total, «¿Cómo se calcula?» y canje a canje
 *   (`my_savings`: precio de antes − lo pagado, por las plazas; lo que no
 *   tiene precio de antes no suma). Los 200 primeros y, con «Ver más», el
 *   resto por partes (`my_savings_items`; historial, 17-12). Sin la función
 *   (prod antes de la migración), los 200 de siempre.
 *
 * Va después de app.js y usa lo suyo (`RUTAS`, `llamar`, `pinta`, `t`, `esc`,
 * `ic`, `fecha`, `money`, `pantallaVacia`, `exigeSesion`, `EN`, `LOC`).
 * Comparten ámbito: los nombres de aquí empiezan por `ahorro`.
 */
'use strict';

/** «23 €»: en euros enteros hacia abajo y, por debajo de 10 €, con sus
 * céntimos si los tiene («0,40 €»; antes, «Este mes has ahorrado 0 €»). Como
 * `wholeAmount` de la app (revisión 10-11). */
const ahorroEuros = (c) => {
  const v = c || 0;
  const conCentimos = v > 0 && v < 1000 && v % 100 !== 0;
  return (conCentimos ? v / 100 : Math.floor(v / 100)).toLocaleString(LOC, {
    style: 'currency', currency: 'EUR',
    minimumFractionDigits: conCentimos ? 2 : 0, maximumFractionDigits: conCentimos ? 2 : 0,
  });
};

/** La fila de «Tu cuenta» (se rellena sola; si no hay nada, no sale). */
async function pintaAhorroFila() {
  const caja = $('#ahorro-fila');
  if (!caja) return;
  const s = await llamar('my_savings', {}).catch(() => null);
  if (!s || !s.total_cents || !caja.isConnected) return;
  const titulo = s.month_cents > 0
    ? (EN ? `This month you've saved ${ahorroEuros(s.month_cents)} with Klendar` : `Este mes has ahorrado ${ahorroEuros(s.month_cents)} con Klendar`)
    : (EN ? `You've saved ${ahorroEuros(s.total_cents)} with Klendar` : `Has ahorrado ${ahorroEuros(s.total_cents)} con Klendar`);
  const detalle = s.month_cents > 0
    ? (EN ? `In total, ${ahorroEuros(s.total_cents)}` : `En total, ${ahorroEuros(s.total_cents)}`)
    : (EN ? 'Tap to see the breakdown' : 'Toca para ver el desglose');
  caja.innerHTML = fila({ href: '/cuenta/ahorro', icono: 'savings', titulo, detalle });
  caja.hidden = false;
}

RUTAS.ahorro = async () => {
  if (!exigeSesion('ahorro')) return;
  const s = await llamar('my_savings', {});
  const migas = `<p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>`;
  const tituloPagina = EN ? "What you've saved" : 'Lo que has ahorrado';
  if (!s?.total_cents) {
    pinta(migas + pantallaVacia({
      icono: 'savings',
      h: 'h1',
      titulo: EN ? "You haven't saved with Klendar yet" : 'Aún no has ahorrado con Klendar',
      texto: EN ? "When you redeem an offer with a previous price, you'll see what you saved here."
        : 'Cuando canjees una oferta con precio de antes, aquí verás lo que te has ahorrado.',
      // Como la app: «Ver ofertas» lleva a Descubre.
      botones: `<a class="pill accent" href="${I18N.web('/descubre', '/en/discover')}">${esc(EN ? 'See offers' : 'Ver ofertas')}</a>`,
    }));
    return;
  }
  const items = s.items || [];
  const sinPrecio = s.unpriced || 0;
  const como = EN
    ? "It's approximate. For each validated redemption, we take what you paid away from the previous price the business gave, times the places. Anything without a previous price (2-for-1, free with no price or other offers) doesn't count. A previous price that's out of the ordinary doesn't count either: over €500, or over 10 times what you paid if it's above €100. We don't know what else you spent at the venue. The month is the venue's local month."
    : 'Es aproximado. Por cada canje validado, restamos lo que pagaste del precio de antes que indicó el negocio, por las plazas. Lo que no tiene precio de antes (2x1, gratis sin precio u otras ofertas) no suma. Tampoco suma un precio de antes fuera de lo normal: más de 500 €, o más de 10 veces lo pagado si pasa de 100 €. Lo que gastaste aparte en el local no lo sabemos. El mes es el de la hora del local.';
  pinta(`${migas}
    <h1>${esc(tituloPagina)}</h1>
    <div class="ticket ahorro-cifra" style="text-align:left">
      <p class="muted" style="margin:0">${esc(EN ? 'This month' : 'Este mes')}</p>
      <p style="font-size:2.4rem;font-weight:800;margin:2px 0 6px">${esc(ahorroEuros(s.month_cents))}</p>
      <p style="margin:0"><b>${esc(EN ? `In total, ${ahorroEuros(s.total_cents)}` : `En total, ${ahorroEuros(s.total_cents)}`)}</b></p>
    </div>
    <details class="ayuda-plegable"><summary>${esc(EN ? 'How is it worked out?' : '¿Cómo se calcula?')}</summary><p>${esc(como)}</p></details>
    <h2 class="seccion-t">${esc(EN ? 'Redemption by redemption' : 'Canje a canje')}</h2>
    <div class="olist" id="ahorroLista">${items.map(ahorroFila).join('')}</div>
    ${items.length >= AHORRO_PRIMEROS && items[items.length - 1]?.redemption_id
    ? `<p class="ver-mas"><button type="button" class="pill" id="ahorroMas">${esc(t('Ver más'))}</button></p>` : ''}
    ${sinPrecio ? `<p class="muted nota">${esc(EN
    ? (sinPrecio === 1 ? "1 redemption with no previous price doesn't count." : `${sinPrecio} redemptions with no previous price don't count.`)
    : (sinPrecio === 1 ? '1 canje sin precio de antes no suma.' : `${sinPrecio} canjes sin precio de antes no suman.`))}</p>` : ''}`);
  // Lo que sigue a los 200 primeros, por partes (historial, 17-12).
  let ultimo = items[items.length - 1];
  const mas = $('#ahorroMas');
  if (mas) {
    mas.onclick = async () => {
      mas.disabled = true;
      try {
        const parte = (await llamar('my_savings_items', {
          p_limit: AHORRO_POR_PARTE, p_before: ultimo.validated_at, p_before_id: ultimo.redemption_id,
        })) || [];
        $('#ahorroLista')?.insertAdjacentHTML('beforeend', parte.map(ahorroFila).join(''));
        if (parte.length) ultimo = parte[parte.length - 1];
        if (parte.length < AHORRO_POR_PARTE) mas.closest('.ver-mas').remove();
        else mas.disabled = false;
      } catch {
        // Sin la función (prod antes de la migración): lo de siempre, sin botón.
        mas.closest('.ver-mas').remove();
      }
    };
  }
};

/** Cuántos trae `my_savings` y de cuántos en cuántos el resto. */
const AHORRO_PRIMEROS = 200;
const AHORRO_POR_PARTE = 50;

/** Un canje con lo que se ahorró (el año, si no es este: llega a años atrás). */
function ahorroFila(i) {
  const otroAno = new Date(i.validated_at).getFullYear() !== new Date().getFullYear();
  const partes = [nombreNegocio(i), fecha(i.validated_at, { day: 'numeric', month: 'short', ...(otroAno ? { year: 'numeric' } : {}) }, i.time_zone || undefined)];
  if (i.before_cents != null && i.paid_cents != null) partes.push(`${money(i.before_cents)} → ${money(i.paid_cents)}`);
  if ((i.seats || 1) > 1) partes.push(EN ? `${i.seats} places` : t(`${i.seats} plazas`));
  const dentro = `<span class="ocard-body"><b>${esc(i.offer_title)}</b>
        <span class="muted">${esc(partes.join(' · '))}</span>
        <span class="ocard-meta"><span class="tag">−${esc(money(i.saved_cents))}</span></span></span>`;
  // Lo que ya no está en Klendar (historial, 17-12), sin enlace.
  return i.offer_id && !i.offer_gone && !i.business_gone ? `<a class="ocard" href="${I18N.web('/o', '/en/o')}/${esc(i.offer_id)}">${dentro}</a>` : `<div class="ocard">${dentro}</div>`;
}
