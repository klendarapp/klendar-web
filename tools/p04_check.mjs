// P04 · Términos nuevos, eliminar la cuenta y descargar (A-33…A-38), sin
// navegador y con datos de mentira:
//   - «Tu cuenta» vuelve a pedir `my_consents` pasado un minuto (unos
//     términos que entran en vigor con la pestaña abierta salen sin
//     recargar) y, si entonces falla la red, sigue lo que ya se sabía;
//   - «Qué cambia» en el idioma de la pantalla y, sin la migración, el de
//     siempre;
//   - lo vivo al eliminar trae las líneas nuevas (encargos, entradas, cola,
//     listas de espera, grupos y sorteos) por `t()` y sus pies; contra prod
//     sin la migración, como antes;
//   - el panel deja entrar solo a «Dar de baja el negocio» (SOLO_BAJA);
//   - «RRPP eliminado».
//
//   node tools/p04_check.mjs

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const lee = (f) => readFileSync(join(RAIZ, f), 'utf8');
let fallos = 0;
const ok = (nombre, cond, detalle = '') => {
  if (!cond) fallos++;
  console.log(`${cond ? '  ok ' : '  FALLA'}  ${nombre}${!cond && detalle ? ` — ${detalle}` : ''}`);
};

/** El texto de `async function nombre(…) { … }` (llaves equilibradas). */
function funcionTexto(src, nombre) {
  const desde = src.search(new RegExp(`(async )?function ${nombre}\\(`));
  if (desde < 0) throw new Error(`no está ${nombre}`);
  let i = src.indexOf('{', src.indexOf(')', desde));
  let n = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') n++;
    else if (src[i] === '}' && --n === 0) break;
  }
  return src.slice(desde, i + 1);
}

const app = lee('assets/cuenta/app.js');
const correo = lee('assets/cuenta/correo.js');

// ── faltaConsentimiento: se vuelve a pedir pasado un minuto ────────────────
{
  const sinPasos = app.match(/const SIN_PASOS = (\{[^}]*\});/)[1];
  const crea = new Function('env', `
    const SIN_PASOS = ${sinPasos};
    const CONSENTIMIENTO_MS = 60e3;
    const LANG = env.lang;
    let CONSENTIMIENTO = { ...SIN_PASOS };
    const YO = env.yo;
    const llamar = env.llamar;
    const localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    const Date = env.Date;
    ${funcionTexto(app, 'faltaConsentimiento')}
    return { falta: faltaConsentimiento, estado: () => CONSENTIMIENTO };`);
  let ahora = 1_000_000;
  const FalsoDate = class extends Date { static now() { return ahora; } };
  let respuesta = { terms_accepted_at: '2026-10-01', terms_outdated: false, has_birth_date: true, has_display_name: true };
  let llamadas = 0;
  const env = {
    yo: { id: 'u1' },
    lang: 'ca',
    Date: FalsoDate,
    llamar: async () => {
      llamadas++;
      if (respuesta === 'sin-red') throw new Error('Failed to fetch');
      return respuesta;
    },
  };
  const g = crea(env);
  ok('al entrar, todo en orden: no falta nada', (await g.falta()) === false);
  ahora += 30e3;
  await g.falta();
  ok('antes de un minuto no se vuelve a pedir', llamadas === 1, llamadas);
  respuesta = {
    terms_accepted_at: '2026-10-01', terms_outdated: true, has_birth_date: true, has_display_name: true,
    terms_changes: 'Cambia (es).', terms_changes_all: { es: 'Cambia (es).', ca: 'Canvia (ca).' },
  };
  ahora += 31e3;
  ok('pasado un minuto, los términos nuevos salen sin recargar', (await g.falta()) === true);
  ok('«Qué cambia» en el idioma de la pantalla', g.estado().cambios === 'Canvia (ca).', g.estado().cambios);
  ok('es «Hemos actualizado…» (nueva)', g.estado().nueva === true);
  respuesta = 'sin-red';
  ahora += 61e3;
  ok('sin red al volver a mirar: sigue lo que ya se sabía', (await g.falta()) === true);

  // Sin la migración (prod): el resumen de siempre.
  const g2 = crea({ ...env, llamar: async () => ({ terms_accepted_at: 'x', terms_outdated: true, has_birth_date: true, terms_changes: 'De siempre.' }) });
  await g2.falta();
  ok('sin `terms_changes_all` (prod sin P04): el resumen de siempre', g2.estado().cambios === 'De siempre.', g2.estado().cambios);
  ok('sin `terms_next`: no hay próxima', g2.estado().proxima === null);
}

// ── cuentaVivaLineas: las líneas nuevas, por t() ──────────────────────────
{
  const crea = new Function('env', `
    const EN = false;
    const LANG = 'fr';
    const t = env.t;
    const llamar = env.llamar;
    const fecha = () => 'ven. 20 déc.';
    ${funcionTexto(correo, 'cuentaVivaLineas')}
    return cuentaVivaLineas;`);
  const dic = {
    'Un encargo: {item} en {business}, {when}': 'Une commande à l’avance : {item} chez {business}, {when}',
    'Una petición de grupo para {n} personas, {date}': 'Une demande de groupe pour {n} personnes, {date}',
  };
  const t = (k) => dic[k] || k;
  const vivo = {
    reservations: [{ title: 'Cata', business: 'Bodega', at: '2026-12-20T19:00:00Z' }],
    preorders: [{ item: 'Tarte', business: 'Four', at: '2026-12-20T17:00:00Z' }],
    tickets: [{ title: 'Concert', business: 'Salle' }],
    queue: [{ business: 'Churros' }],
    waitlist: [{ title: 'Dîner', business: 'Bistrot' }],
    group_requests: [{ people: 12, date: '2026-12-22' }],
    giveaway_prizes: [{ prize: 'Dîner pour deux', business: 'Bistrot' }],
  };
  const lineas = await crea({ t, llamar: async () => vivo })();
  ok('el encargo, traducido y relleno', lineas.includes('Une commande à l’avance : Tarte chez Four, ven. 20 déc.'), lineas.join(' | '));
  ok('la petición de grupo, traducida', lineas.some((l) => l.startsWith('Une demande de groupe pour 12 personnes')), lineas.join(' | '));
  ok('entradas, cola, lista de espera y sorteos', ['Una entrada guardada de «Concert» (Salle)', 'Un turno en la cola de Churros',
    'La lista de espera de «Dîner» (Bistrot)', 'Un premio de sorteo por recoger: Dîner pour deux (Bistrot)'].every((l) => lineas.includes(l)), lineas.join(' | '));
  ok('marca los pies de encargos y entradas', lineas.encargos === true && lineas.entradas === true);
  const viejas = await crea({ t, llamar: async () => ({ codes: [{ title: 'Caña', business: 'Bar' }] }) })();
  ok('contra prod sin P04: como antes', viejas.length === 1 && !viejas.encargos && !viejas.entradas, viejas.join(' | '));
}

// ── El panel: solo «Dar de baja» con los términos nuevos sin aceptar ──────
{
  const panel = lee('panel/panel.js');
  ok('el panel tiene SOLO_BAJA en boot y en route', /SOLO_BAJA = true/.test(panel) && /if \(SOLO_BAJA && page !== 'baja'\)/.test(panel));
  const rrpp = lee('panel/rrpp.js');
  const nombre = new Function('I18N', `${rrpp.match(/const rrppNombre = [^\n]+/)[0]}; return rrppNombre;`)({ t: (k) => k });
  ok('«RRPP eliminado» si eliminó su cuenta', nombre({ gone: true, name: 'Ana' }) === 'RRPP eliminado');
  ok('si no, su nombre', nombre({ name: 'Ana' }) === 'Ana');
}

console.log(fallos ? `\n${fallos} comprobación(es) fallan.` : '\nP04: todo bien.');
process.exit(fallos ? 1 : 0);
