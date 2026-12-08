// Revisión de casos del 3-12, grupo 5 (segunda mitad), como la app
// (RUNBOOK de la app, «Grupo 5, segunda mitad»):
//
//   A96  La imagen para historias con su fecha, nunca «Hoy»: «Jue 4 dic ·
//        14:15–16:15», una noche del día en que empieza y lo que dura días
//        «… · hasta el sáb 6 dic» (`cuando` de assets/historia.js).
//   B8   La cabecera de la lista del día con ‹ › (`KL_MES.diaCab`), en
//        Explorar y en Planes de «Tu cuenta».
//   C83  «Hazle una foto…» solo si se pueden leer fotos (Publicar del panel) y,
//        si se llega sin poder, «Ahora no se pueden leer fotos…» en vez del
//        formulario en blanco (panel/foto.js).
//
// Sin Supabase ni navegador: las funciones sueltas, con lo justo alrededor.
//
//   node tools/arreglos1_casos2_check.mjs
import { readFileSync } from 'node:fs';
import KZ from '../assets/zona.js';

const raiz = new URL('..', import.meta.url);
const lee = (p) => readFileSync(new URL(p, raiz), 'utf8');
let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};

/** `function nombre(…) { … }` (o `async function`) de un fichero, suelta. */
function funcion(src, nombre, previo = '', extra = '') {
  const ini = src.search(new RegExp(`(async )?function ${nombre}\\(`));
  if (ini < 0) throw new Error(`no está ${nombre}`);
  let i = src.indexOf('{', src.indexOf(')', ini));
  let nivel = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') nivel++;
    else if (src[i] === '}' && --nivel === 0) break;
  }
  return new Function(`${previo}${src.slice(ini, i + 1)}; ${extra} return ${nombre};`)();
}

// A96 — el cuándo de la imagen para historias.
{
  const src = lee('assets/historia.js');
  globalThis.KlendarZona = KZ;
  const conD = (start, end, lang = 'es') => {
    globalThis.__D = {
      start, end, tz: 'Europe/Madrid', lang: lang === 'es' ? 'es' : 'en', loc: lang === 'es' ? 'es-ES' : 'en-GB',
      t: { until: lang === 'es' ? '{0} · hasta el {1}' : '{0} · until {1}' },
    };
    return funcion(src, 'cuando', 'const D = globalThis.__D; const window = globalThis;')();
  };
  // Hoy mismo: la fecha, no «Hoy».
  const hoy = new Date();
  const enUnRato = new Date(hoy.getTime() + 3600e3).toISOString();
  const hoyTxt = conD(enUnRato, null);
  ok('A96. hoy, su fecha y no «Hoy»', !/^Hoy/.test(hoyTxt) && /\d/.test(hoyTxt.split('·')[0]), hoyTxt);
  ok('A96. una franja del mismo día', conD('2026-12-04T13:15:00Z', '2026-12-04T15:15:00Z') === 'Vie 4 dic · 14:15–16:15',
    conD('2026-12-04T13:15:00Z', '2026-12-04T15:15:00Z'));
  ok('A96. una noche, del día en que empieza', conD('2026-10-10T20:00:00Z', '2026-10-11T01:00:00Z') === 'Sáb 10 oct · 22:00–03:00',
    conD('2026-10-10T20:00:00Z', '2026-10-11T01:00:00Z'));
  ok('A96. lo que dura días: hasta cuándo', conD('2026-12-04T13:15:00Z', '2026-12-06T22:00:00Z') === 'Vie 4 dic · hasta el dom 6 dic',
    conD('2026-12-04T13:15:00Z', '2026-12-06T22:00:00Z'));
  ok('A96. en inglés', conD('2026-10-10T19:00:00Z', null, 'en') === 'Sat 10 Oct · 21:00', conD('2026-10-10T19:00:00Z', null, 'en'));
  const lib = lee('functions/_lib/historia.js');
  ok('A96. la página ya no manda «Hoy» ni «Mañana» y sí «hasta el»', !/today: 'Hoy'/.test(lib) && /until: '\{0\} · hasta el \{1\}'/.test(lib));
  ok('A96. un evento manda también su final', /end: flash \? o\.redeem_end_at : o\.event_end_at/.test(lib));
  ok('A96. el antetítulo de Cartel, hasta en dos líneas', /lineas\(kicker, w - 20, 2\)/.test(src));
}

// C83 — «Hazle una foto…» sin poder leer fotos.
{
  const panel = lee('panel/panel.js');
  ok('C83. Publicar pide `photo_fill_status` y solo pinta la fila si `available`',
    /rpc\('photo_fill_status', \{ p_business: BIZ\.id \}\)/.test(panel) && /!fotoSt\?\.available \? '' : fila\('\/panel\/publicaciones\/nueva-flash\?foto=1'/.test(panel));
  const foto = lee('panel/foto.js');
  const toasts = [];
  const hazFoto = (st) => new Function('window', 'I18N', 'rpc', 'esc', 'toast', `${foto}; return window.KFotoRellena;`)(
    {}, { t: (s) => s }, async () => st, (s) => String(s), (m) => toasts.push(m));
  const caja = () => ({ isConnected: true, innerHTML: '' });
  const sinFoto = hazFoto(null);
  const c1 = caja();
  await sinFoto.oferta(c1, {}, { abrir: true });
  ok('C83. llegando con la foto pedida y sin poder leer: lo dice', /Ahora no se pueden leer fotos/.test(c1.innerHTML) && toasts.length === 1, c1.innerHTML);
  const c2 = caja();
  await hazFoto({ available: false }).oferta(c2, {});
  ok('C83. sin pedir la foto (el formulario de siempre): nada', c2.innerHTML === '' && toasts.length === 1);
}

// B8 — la cabecera del día (assets/mes-selector.js, la usa también Explorar).
{
  await import('../assets/mes-selector.js');
  const KM = globalThis.KL_MES;
  const html = KM.diaCab({ id: 'diaTitulo', titulo: 'Hoy · jueves, 1 de diciembre', ant: null, sig: { href: '/explorar?dia=2026-12-02#dia' },
    textos: { ant: 'Día anterior', sig: 'Día siguiente' } });
  ok('B8. ‹ › alrededor del título: sin día de antes, el hueco', /data-dia-cab/.test(html) && /<h2 id="diaTitulo"/.test(html)
    && /<span class="mes-nav dia-nav" aria-hidden="true"><\/span>/.test(html)
    && /<a class="mes-nav dia-nav" href="\/explorar\?dia=2026-12-02#dia" aria-label="Día siguiente" data-dia-paso="1">/.test(html), html);
  const ex = lee('functions/_lib/explore.js');
  ok('B8. Explorar la usa, de hoy al último día del calendario', /KMES\.diaCab\(/.test(ex) && /masDia\(dia, -1\) >= hoy/.test(ex)
    && /prevDay: 'Día anterior'/.test(ex) && /prevDay: 'Previous day'/.test(ex));
  const ap = lee('assets/cuenta/app.js');
  ok('B8. Planes de «Tu cuenta» la usa y devuelve el foco', /window\.KL_MES\.diaCab\(/.test(ap) && /window\.KL_MES\.diaFoco\(\)/.test(ap));
}

console.log(fallos ? `\n${fallos} fallos` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
