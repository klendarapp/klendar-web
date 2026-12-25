// Revisión de casos del 3-12, prioridad Media, tanda 9 (RUNBOOK de la app,
// «Tanda 9»): A6 + A22, el día va de 6:00 a 6:00 (Iván, 8-12), igual que la
// app (`lib/core/utils/night_day.dart`) y la base (`night_day`,
// `when_window`; migración 20261298500000):
//
//   · `KlendarZona.diaNoche`, `diaNocheFin` y `hoyNoche` (assets/zona.js);
//   · el calendario de Explorar (`diasDe`, `diasDeCuando`) y la página de la
//     ciudad con ellos;
//   · «Van mis amigos» (`ventana`, assets/amigos.js) con las 6:00;
//   · el calendario de Planes de «Tu cuenta» (`diaNoche`, assets/cuenta/app.js).
//
// Sin navegador (unos 2 s): las funciones se sacan de su fichero y se prueban
// con la hora de Madrid.
//
//   node tools/arreglos1_media9_check.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

process.env.TZ = 'Europe/Madrid';
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLA:', m); } else console.log('ok:', m); };
const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const madrid = (s) => {
  // «2026-12-12T01:00» en Madrid (invierno: +01:00).
  return new Date(`${s}:00+01:00`);
};

// ── La regla, en assets/zona.js ─────────────────────────────────────────────
const ctx = { Intl, Date, Map, Number, String, Object, JSON, Math };
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(lee('assets/zona.js'), ctx);
const KZ = ctx.KlendarZona;
const M = 'Europe/Madrid';
ok(typeof KZ?.diaNoche === 'function' && typeof KZ.diaNocheFin === 'function' && typeof KZ.hoyNoche === 'function', 'zona.js: diaNoche, diaNocheFin y hoyNoche');
ok(KZ.INICIO_DIA === 6, 'zona.js: el día empieza a las 6:00');
ok(KZ.diaNoche(madrid('2026-12-12T01:00'), M) === '2026-12-11', 'diaNoche: la 1:00 del sábado es del viernes');
ok(KZ.diaNoche(madrid('2026-12-12T05:59'), M) === '2026-12-11', 'diaNoche: las 5:59, también');
ok(KZ.diaNoche(madrid('2026-12-12T06:00'), M) === '2026-12-12', 'diaNoche: las 6:00 ya son del sábado');
ok(KZ.diaNoche(madrid('2026-12-12T00:00'), M) === '2026-12-12', 'diaNoche: las 00:00 justas («todo el día»), de su día');
ok(KZ.diaNoche(madrid('2026-12-11T23:30'), M) === '2026-12-11', 'diaNoche: las 23:30, de su día');
ok(KZ.diaNoche(new Date('2026-12-12T01:00:00Z'), 'Atlantic/Canary') === '2026-12-11', 'diaNoche: en Canarias, con su hora');
ok(KZ.diaNocheFin(madrid('2026-12-12T06:00'), M) === '2026-12-11', 'diaNocheFin: acabar a las 6:00 no cuenta el sábado');
ok(KZ.diaNocheFin(madrid('2026-12-12T00:00'), M) === '2026-12-11', 'diaNocheFin: acabar a las 00:00, tampoco');
ok(KZ.diaNocheFin(madrid('2026-12-12T09:00'), M) === '2026-12-12', 'diaNocheFin: acabar a las 9:00, sí');
{
  // «Hoy» con el reloj puesto a una hora: a las 2:00 del sábado, aún viernes.
  const real = Date.now;
  try {
    Date.now = () => madrid('2026-12-12T02:00').getTime();
    ok(KZ.hoyNoche(M) === '2026-12-11' && KZ.hoyNoche(M, 1) === '2026-12-12', 'hoyNoche: a las 2:00 del sábado, «Hoy» es el viernes y «Mañana» el sábado');
    Date.now = () => madrid('2026-12-12T07:00').getTime();
    ok(KZ.hoyNoche(M) === '2026-12-12', 'hoyNoche: a las 7:00, el sábado');
  } finally { Date.now = real; }
}

// ── Explorar (calendario) y la página de la ciudad ──────────────────────────
{
  const src = lee('functions/_lib/explore.js');
  const saca = (nombre) => {
    const ini = src.indexOf(`function ${nombre}(`);
    const fin = src.indexOf('\n}\n', ini) + 2;
    return src.slice(ini, fin);
  };
  const diaMas = src.slice(src.indexOf('const diaMas'), src.indexOf('\n', src.indexOf('const diaMas')) + 1);
  ok(diaMas.startsWith('const diaMas'), 'explore.js: diaMas a mano');
  const f = new Function('KZ', `${diaMas}\n${saca('diasDe')}\n${saca('diasDeCuando')}\nreturn { diasDe, diasDeCuando };`)(KZ);
  const fiesta = { kind: 'future_event', time_zone: M, starts_at: madrid('2026-12-12T01:00').toISOString(), event_end_at: madrid('2026-12-12T05:00').toISOString() };
  ok(JSON.stringify(f.diasDe(fiesta, '2026-12-09')) === '["2026-12-11"]', 'Explorar: la fiesta de 1:00 a 5:00 del sábado, en el viernes');
  const larga = { kind: 'future_event', time_zone: M, starts_at: madrid('2026-12-11T22:00').toISOString(), event_end_at: madrid('2026-12-12T03:00').toISOString() };
  ok(JSON.stringify(f.diasDe(larga, '2026-12-09')) === '["2026-12-11"]', 'Explorar: la de 22:00 a 3:00, solo su noche');
  const dia = { kind: 'flash_offer', time_zone: M, starts_at: madrid('2026-12-12T00:00').toISOString(), redeem_start_at: madrid('2026-12-12T00:00').toISOString(), redeem_end_at: madrid('2026-12-13T00:00').toISOString() };
  ok(JSON.stringify(f.diasDe(dia, '2026-12-09')) === '["2026-12-12"]', 'Explorar: la oferta de todo el sábado, solo el sábado');
  const real = Date.now;
  try {
    Date.now = () => madrid('2026-12-12T02:00').getTime();
    ok(JSON.stringify(f.diasDeCuando('tonight', '2026-12-11')) === '["2026-12-11"]', 'Explorar: «Esta noche» a las 2:00, el viernes');
    ok(JSON.stringify(f.diasDeCuando('tomorrow', '2026-12-11')) === '["2026-12-12"]', 'Explorar: «Mañana» a las 2:00 del sábado, el sábado');
    Date.now = () => madrid('2026-12-11T22:30').getTime();
    ok(JSON.stringify(f.diasDeCuando('now', '2026-12-11')) === '["2026-12-11"]', 'Explorar: «Ahora» a las 22:30, solo hoy (hasta las 00:30)');
  } finally { Date.now = real; }
  ok(/const hoy = KZ\.hoyNoche\('Europe\/Madrid'\);/.test(src), 'Explorar: «Hoy» del calendario con hoyNoche');
  const views = lee('functions/_lib/views.js');
  ok(/const hoy = KZ\.hoyNoche\(tzCiudad\);/.test(views) && /KZ\.diaNoche\(o\.starts_at, tzCiudad\)/.test(views), 'La ciudad: los días con diaNoche');
}

// ── «Van mis amigos» ───────────────────────────────────────────────────────
{
  const src = lee('assets/amigos.js');
  const ini = src.indexOf('  function ventana(cuando) {');
  const fin = src.indexOf('\n  }\n', ini) + 4;
  ok(ini > 0, 'amigos.js: ventana');
  const RealDate = Date;
  const fijo = madrid('2026-12-12T02:00').getTime();
  class D extends RealDate { constructor(...a) { if (a.length) super(...a); else super(fijo); } static now() { return fijo; } }
  const ventana = new Function('Date', `${src.slice(ini, fin)}; return ventana;`)(D);
  const iso = (x) => (x ? new RealDate(x).toISOString() : null);
  const [h0, h1] = ventana('today');
  ok(h0 === null && iso(h1) === madrid('2026-12-12T06:00').toISOString(), 'amigos: «Hoy» a las 2:00 acaba a las 6:00');
  const [m0, m1] = ventana('tomorrow');
  ok(iso(m0) === madrid('2026-12-12T06:00').toISOString() && iso(m1) === madrid('2026-12-13T06:00').toISOString(), 'amigos: «Mañana», el sábado de 6:00 a 6:00');
  const [n0, n1] = ventana('tonight');
  ok(iso(n0) === madrid('2026-12-11T20:00').toISOString() && iso(n1) === madrid('2026-12-12T06:00').toISOString(), 'amigos: «Esta noche», la del viernes');
  const [f0, f1] = ventana('weekend');
  ok(iso(f0) === madrid('2026-12-11T06:00').toISOString() && iso(f1) === madrid('2026-12-14T06:00').toISOString(), 'amigos: «Este finde», de viernes 6:00 a lunes 6:00');
}

// ── Planes de «Tu cuenta» ──────────────────────────────────────────────────
{
  const src = lee('assets/cuenta/app.js');
  const linea = (nombre) => {
    const ini = src.indexOf(`const ${nombre} = `);
    const fin = src.indexOf('};\n', ini) > 0 && src.indexOf('\n', ini) > src.indexOf('};\n', ini) ? src.indexOf('};\n', ini) + 3 : src.indexOf('\n', ini) + 1;
    return src.slice(ini, fin);
  };
  const cuerpo = src.slice(src.indexOf('const diaNoche = '), src.indexOf('\n', src.indexOf('const diaNocheFin = ')) + 1);
  const f = new Function(`const dosCifras = (n) => String(n).padStart(2, '0');\n${linea('diaLocal')}\n${cuerpo}\nreturn { diaNoche, diaNocheFin };`)();
  ok(f.diaNoche(madrid('2026-12-12T01:00')) === '2026-12-11', 'Planes: la 1:00 del sábado, el viernes');
  ok(f.diaNoche(madrid('2026-12-12T00:00')) === '2026-12-12', 'Planes: las 00:00 justas, su día');
  ok(f.diaNocheFin(madrid('2026-12-13T00:00')) === '2026-12-12', 'Planes: hasta las 00:00, no cuenta el día siguiente');
  ok(/const hoy = (diaNoche|hoyNoche)\(/.test(src) && /pon(Guardado)?\(diaNoche\(o\.event_at(, tz)?\), 'ev'/.test(src), 'Planes: «Hoy» y los eventos con diaNoche');
}

console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
