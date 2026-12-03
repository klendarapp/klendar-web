// Propuestas de la revisión general, parte 6 (§4zzz-revfinal del RUNBOOK de la
// app; aprobadas por Iván el 30-11), sin navegador (en el pre-push, < 1 s):
// - P1: al canjear, «Tu cuenta» dice el mismo error que la app, con las mismas
//   palabras (y «Ya has entrado con esta reserva.» en un evento).
// - P2: al validar, el panel dice lo mismo que la app (modo negocio); todos
//   esos mensajes, con punto final (en la app también).
// - P3: los avisos de error como los de la app: los colores del aviso normal
//   (nada de rojo), el icono de su tipo (`assets/aviso-error.js`, como
//   `errorIcon`) y 4 s (6 s con un botón), en «Tu cuenta» y el panel.
// Cada texto, en los 8 idiomas («Tu cuenta» y el panel).
//   node tools/revfinal2_check.mjs
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

let fallos = 0;
const ok = (nombre, bien) => {
  console.log(`${bien ? 'ok  ' : 'MAL '} ${nombre}`);
  if (!bien) fallos++;
};
const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const IDIOMAS = ['ca', 'gl', 'eu', 'fr', 'de', 'it'];

/** La tabla `const NOMBRE = { … };` de un fichero, evaluada. */
function tabla(src, nombre) {
  const a = src.indexOf(`const ${nombre} = {`);
  const b = src.indexOf('\n};', a);
  if (a < 0 || b < 0) return {};
  return runInNewContext(`(${src.slice(src.indexOf('{', a), b + 2)})`);
}
/** ¿Tiene traducción ese texto en el inglés (JS a mano) y en los seis diccionarios? */
function traducido(area, texto) {
  const en = area === 'panel' ? lee('panel/i18n.js') : lee('assets/cuenta/i18n.js');
  const faltan = [];
  if (!en.includes(`${JSON.stringify(texto)}:`) && !en.includes(`'${texto}':`)) faltan.push('en');
  for (const l of IDIOMAS) {
    const dic = {};
    runInNewContext(lee(area === 'panel' ? `panel/i18n/${l}.js` : `assets/cuenta/i18n/${l}.js`),
      { KL_DIC: (_, d) => Object.assign(dic, d) });
    if (!dic[texto]) faltan.push(l);
  }
  return faltan;
}

// P1. Canjear: los textos de la app (app_es.arb, con punto final).
const CANJEAR = {
  offer_not_found: 'Esta publicación ya no está.',
  // Un evento sin reserva o una oferta «Sin código» (§4zzz-sincodigo).
  not_redeemable: 'Esta publicación no lleva código.',
  offer_not_active: 'Esta oferta ya no está activa.',
  not_started: 'Esta oferta todavía no ha empezado.',
  outside_window: 'Esta oferta ya ha terminado.',
  adults_only: 'Esta oferta es solo para mayores de 18 años.',
  already_redeemed: 'Ya has canjeado esta oferta.',
  sold_out: 'Se ha agotado: no quedan plazas.',
  not_enough_seats: 'Ya no quedan tantas plazas. Prueba con menos.',
  rate_limited: 'Demasiados intentos. Espera un momento.',
  team_member: 'Eres del equipo de este negocio: tus códigos no se pueden validar aquí.',
};
const app = lee('assets/cuenta/app.js');
const errores = tabla(app, 'ERRORES');
for (const [clave, texto] of Object.entries(CANJEAR)) {
  ok(`P1 «Tu cuenta» ${clave}: «${texto}»`, errores[clave] === texto);
  const faltan = traducido('cuenta', texto);
  ok(`P1 ${clave} en los 8 idiomas${faltan.length ? ` (faltan ${faltan})` : ''}`, !faltan.length);
}
ok('P1 un evento ya usado: «Ya has entrado con esta reserva.»',
  /e\.clave === 'already_redeemed'[\s\S]{0,300}kind === 'future_event'\) e\.message = t\('Ya has entrado con esta reserva\.'\)/.test(app));
{
  const faltan = traducido('cuenta', 'Ya has entrado con esta reserva.');
  ok(`P1 «Ya has entrado con esta reserva.» en los 8 idiomas${faltan.length ? ` (faltan ${faltan})` : ''}`, !faltan.length);
}

// P2. Validar: los textos de la app (modo negocio), todos con punto final.
const VALIDAR = {
  invalid_code: 'Código no válido.',
  not_authorized: 'Este código es de otro negocio.',
  team_code: 'No puedes validar un código tuyo ni de tu equipo.',
  already_validated: 'Este código ya se usó.',
  code_expired: 'Código caducado: pide al cliente que genere otro.',
  code_cancelled: 'Reserva anulada: este código ya no vale.',
  sold_out: 'Aforo completo: ya han entrado todas las plazas.',
  rate_limited: 'Demasiados intentos. Espera un momento.',
  no_code: 'Esta oferta ya no lleva código: no hace falta validarlo.',
};
const panel = lee('panel/panel.js');
const validar = tabla(panel, 'ERR_VALIDAR');
const generico = tabla(panel, 'ERRORS');
for (const [clave, texto] of Object.entries(VALIDAR)) {
  ok(`P2 panel ${clave}: «${texto}»`, validar[clave] === texto);
  // En ERRORS, not_authorized y rate_limited son los genéricos (permisos, prisa).
  if (clave in generico && !['rate_limited', 'not_authorized'].includes(clave)) ok(`P2 panel (ERRORS) ${clave}, el mismo`, generico[clave] === texto);
}
for (const [clave, texto] of Object.entries(validar)) {
  ok(`P2 ${clave} con punto final`, /\.$/.test(texto));
  const faltan = traducido('panel', texto);
  ok(`P2 ${clave} en los 8 idiomas${faltan.length ? ` (faltan ${faltan})` : ''}`, !faltan.length);
}

// P3. Avisos de error como los de la app.
{
  const ctx = { window: {}, navigator: { onLine: true } };
  runInNewContext(lee('assets/aviso-error.js'), ctx);
  const A = ctx.window.KL_AVISO;
  ok('P3 KL_AVISO: 4 s y 6 s con botón', A && A.DURA === 4000 && A.DURA_BOTON === 6000);
  const tipos = { 'Failed to fetch': 'offline', 'timed out': 'timeout', server_error: 'server', 'JWT expired': 'sessionExpired',
    offer_not_found: 'notFound', rate_limited: 'rateLimited', account_suspended: 'suspended', algo_raro: 'unknown' };
  ok('P3 el tipo de cada error, como classifyError', Object.entries(tipos).every(([m, t]) => A.tipo(m) === t));
  A.apunta('Failed to fetch', 'Sin red.');
  A.apunta('algo_raro', 'Otra cosa.');
  const sinRed = A.icono('Sin red.');
  ok('P3 el icono: SVG oculto al lector, del color del texto', /^<svg class="aviso-icono"[^>]*aria-hidden="true"/.test(sinRed) && /fill="currentColor"/.test(sinRed));
  ok('P3 cada tipo con su icono', sinRed !== A.icono('Otra cosa.') && A.icono('Otra cosa.') === A.icono('nunca visto'));
  for (const [html, js, css] of [['cuenta.html', 'assets/cuenta/app.js', 'assets/cuenta/app.css'], ['panel.html', 'panel/panel.js', 'panel/panel.css']]) {
    const h = lee(html);
    const c = lee(js);
    const estilo = lee(css);
    ok(`P3 ${html} carga aviso-error.js antes que ${js}`, h.indexOf('/assets/aviso-error.js?v=') > 0
      && h.indexOf('/assets/aviso-error.js?v=') < h.indexOf(`/${js}?v=`));
    ok(`P3 ${js}: el error con su icono`, /KL_AVISO\.icono\(msg\)/.test(c));
    ok(`P3 ${js}: 4 s, también los de error`, /KL_AVISO\?\.DURA \|\| 4000/.test(c) && !/bad \? 6000|malo \? 6000/.test(c));
    ok(`P3 ${js}: se apunta el tipo al traducir el error`, /KL_AVISO\.apunta\(|apuntaAviso\(/.test(c));
    ok(`P3 ${css}: el de error sin rojo`, !/\.toast\.bad\s*\{[^}]*(#C62828|#b3261e|red)/i.test(estilo));
  }
  ok('P3 panel: tinta sobre el rojo de admin.css', /\.toasts \.toast\.bad \{ background: var\(--ink\); color: var\(--surface\);/.test(lee('panel/panel.css')));
}

if (fallos) {
  console.error(`revfinal2_check: ${fallos} fallo(s)`);
  process.exit(1);
}
console.log('revfinal2_check: todo bien');
