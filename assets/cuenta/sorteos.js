/* «Tu cuenta» → sorteos (tanda C; migración 20261208100001_sorteos de la
 * app). La página de cada sorteo es la pública (/sorteo/<id>, /en/giveaway/
 * <id>): allí, con la sesión de este navegador, /assets/sorteo.js pinta lo
 * tuyo y participa, lo deja, acepta o renuncia. Aquí solo:
 *
 * - `/cuenta/sorteo/<id>`: lo que manda «Participar» sin sesión (y una
 *   notificación de un sorteo). Pide entrar; si aún puedes participar,
 *   participa (con la marca de que se pulsó en la web; si no, primero
 *   pregunta, `confirmaEnlace`) y vuelve a la página del sorteo.
 * - `/cuenta/sorteos`: a «En los que participas» de la lista pública.
 *
 * Con los sorteos apagados (`app_config.giveaways`, migración 20261243100000
 * de la app; al lanzar, apagados por la norma 5.3 de Apple) no se participa,
 * pero lo que ya había se sigue viendo (P17, A-192): las dos llevan a la
 * página pública, que enseña lo tuyo a quien participa o ganó, y la bandeja
 * enseña los avisos de sorteos. Los ajustes de notificaciones no enseñan el
 * de sorteos (`sorteosEnCuenta`, que también usa cuenta.js).
 *
 * Va después de app.js y usa lo suyo. Los textos, de
 * /assets/textos-sorteos.js (los mismos que la web pública).
 */
'use strict';

const KSo = globalThis.KlendarSorteos;
const sorteoLang = () => LANG;
const SORTEO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sorteoPagina = (id) => `${I18N.web('/sorteo', '/en/giveaway')}/${encodeURIComponent(id)}`;

/** ¿Salen los sorteos en la web? Se pregunta una vez por carga de página; sin
 * respuesta, apagados. */
let SORTEOS_EN_CUENTA = null;
function sorteosEnCuenta() {
  if (!SORTEOS_EN_CUENTA) {
    SORTEOS_EN_CUENTA = sb.from('app_config').select('value').eq('key', 'giveaways').limit(1)
      .then(({ data }) => KSo.encendidos(data?.[0]?.value, 'web'), () => false);
  }
  return SORTEOS_EN_CUENTA;
}

/** «Los sorteos no están disponibles», con salida a Descubre. */
function sorteosApagadosCuenta() {
  const S = KSo.t(sorteoLang());
  pinta(pantallaVacia({ icono: 'local_activity', titulo: S.offTitle, h: 'h1', texto: S.offText,
    botones: `<a class="pill accent" href="${I18N.web('/descubre', '/en/discover')}">${esc(S.offGo)}</a>` }));
}

RUTAS.sorteos = async () => {
  location.replace(I18N.web('/sorteos?mios=1', '/en/giveaways?mine=1'));
};

RUTAS.sorteo = async ([id]) => {
  if (!(await sorteosEnCuenta())) {
    // Apagados: a la página del sorteo, que enseña lo tuyo si participas o
    // has ganado (P17, A-192); sin participar.
    if (SORTEO_UUID.test(id || '')) location.replace(sorteoPagina(String(id).toLowerCase()));
    else sorteosApagadosCuenta();
    return;
  }
  const S = KSo.t(sorteoLang());
  const lista = I18N.web('/sorteos', '/en/giveaways');
  if (!SORTEO_UUID.test(id || '')) {
    pinta(pantallaVacia({ icono: 'link', titulo: S.notHere, h: 'h1', texto: S.notHereText,
      botones: `<a class="pill accent" href="${lista}">${esc(S.title)}</a>` }));
    return;
  }
  const sid = id.toLowerCase();
  if (!exigeSesion(`sorteo/${sid}`)) return;
  const g = await llamar('giveaway_detail', { p_id: sid });
  if (!g || !g.id) {
    pinta(pantallaVacia({ icono: 'link', titulo: S.notHere, h: 'h1', texto: S.notHereText,
      botones: `<a class="pill accent" href="${lista}">${esc(S.title)}</a>` }));
    return;
  }
  const me = g.me || {};
  const puede = g.status === 'active' && !KSo.terminado(g) && !me.entered && !me.team && me.adult;
  if (puede) {
    const boton = g.requires_favorite && !me.favorite ? S.enterFav : S.enter;
    const sigue = await confirmaEnlace(`sorteo/${sid}`, {
      titulo: boton,
      que: `${S.word}: ${g.prize} · ${g.business?.name || ''}`,
      texto: S.free,
      boton,
      volver: sorteoPagina(sid),
    });
    if (!sigue) return;
    try {
      await llamar('giveaway_enter', { p_id: sid });
    } catch (e) {
      pinta(pantallaVacia({ icono: 'refresh', titulo: KSo.error(e.clave, sorteoLang()) || e.message || S.oops, h: 'h1',
        botones: `<a class="pill accent" href="${esc(sorteoPagina(sid))}">${esc(S.back)}</a>` }));
      return;
    }
  }
  // La página del sorteo, que ya enseña lo tuyo («Participas · tu número es el 37»).
  location.replace(sorteoPagina(sid));
};
