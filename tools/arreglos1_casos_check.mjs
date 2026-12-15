// Revisión de casos del 3-12, grupo 5 (primera mitad), como la app
// (RUNBOOK de la app, «Grupo 5, primera mitad»; tool/arreglos1_casos_smoke.py
// prueba la base):
//
//   A14  Desde Edad 18 (Iván, 9-12-2026) no hay +18: la ficha es la misma
//        para todos y, sin cuenta, assets/edad.js pregunta «¿Tienes 18 años
//        o más?» (con «No», «Klendar es para mayores de 18» tapa la página).
//   A21  Un evento pasa al acabar (`moment` de `my_saved_offers`), no al
//        empezar.
//   A34  Reservar y mandar respuestas y teléfono de una vez (`start_booking`;
//        sin ella, como antes); si las respuestas no llegan, «Faltan tus
//        respuestas» y «Mandar mis respuestas».
//   A43  Panel › QR de cliente: «+1 sello» y «Deshacer el sello»
//        (`scan_stamp`).
//   A90  Eliminar la cuenta: los bonos en uso en la lista y su aviso.
//
// Sin Supabase de verdad: las funciones sueltas de «Tu cuenta» y la ficha
// pintada por las Functions con la base simulada (_web_con_datos.mjs).
//
//   node tools/arreglos1_casos_check.mjs
//
// (tools/serve_dev.mjs pasa ahora `x-klendar-sesion` a las Functions, como
// Cloudflare, para probar la ficha con la sesión de una cuenta de menor.)
import { readFileSync } from 'node:fs';
import { webConDatos, PLANES } from './_web_con_datos.mjs';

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

const app = lee('assets/cuenta/app.js');
const contacto = lee('assets/cuenta/contacto.js');
const preguntas = lee('assets/cuenta/reservar_preguntas.js');
const correo = lee('assets/cuenta/correo.js');
const bonos = lee('panel/bonos.js');
const edadJs = lee('assets/edad.js');

// A21 — el momento de lo guardado.
{
  const src = (app.match(/const momentoPlan = \(o\) => \{[\s\S]*?\n\};/) || [''])[0];
  ok('A21. momentoPlan está', !!src);
  const momentoPlan = new Function(`${src}; return momentoPlan;`)();
  const ev = { kind: 'future_event', event_at: '2026-12-05T20:00:00Z', event_end_at: '2026-12-05T23:00:00Z' };
  ok('A21. lo que dice la base (`moment`) manda', momentoPlan({ ...ev, moment: '2026-12-06T02:00:00Z' }) === Date.parse('2026-12-06T02:00:00Z'));
  ok('A21. sin `moment`, un evento al acabar', momentoPlan(ev) === Date.parse(ev.event_end_at));
  ok('A21. sin fin, al empezar', momentoPlan({ kind: 'future_event', event_at: ev.event_at }) === Date.parse(ev.event_at));
  ok('A21. una oferta, al acabar el canje', momentoPlan({ kind: 'flash_offer', redeem_end_at: '2026-12-05T21:00:00Z' }) === Date.parse('2026-12-05T21:00:00Z'));
  ok('A21. sin fecha, null', momentoPlan({ kind: 'future_event' }) === null);
}

// A34 — reservar con todo de una vez.
{
  const almacen = new Map();
  globalThis.sessionStorage = {
    getItem: (k) => (almacen.has(k) ? almacen.get(k) : null),
    setItem: (k, v) => almacen.set(k, String(v)),
    removeItem: (k) => almacen.delete(k),
  };
  const ctes = `const CONTACTO_PENDIENTE = ${JSON.stringify((contacto.match(/const CONTACTO_PENDIENTE = '([^']+)'/) || [])[1])};`
    + `const PREGUNTAS_PENDIENTES = ${JSON.stringify((preguntas.match(/const PREGUNTAS_PENDIENTES = '([^']+)'/) || [])[1])};`;
  const miraContacto = funcion(contacto, 'miraContacto', ctes);
  const miraRespuestas = funcion(preguntas, 'miraRespuestas', ctes);
  const faltas = (preguntas.match(/const PREGUNTAS_FALTAN = [^\n]+/) || [''])[0];
  const guardaFaltan = funcion(preguntas, 'guardaFaltan', faltas);
  const faltanDe = funcion(preguntas, 'faltanDe', faltas);
  const quitaFaltan = funcion(preguntas, 'quitaFaltan', faltas);
  ok('A34. guardar lo pendiente dura 3 h (como la app, `kBookingStashTtl`)', /3 \* 60 \* 60 \* 1000/.test(contacto) && /3 \* 60 \* 60 \* 1000/.test(preguntas));

  const ID = 'a9000000-0000-4000-8000-000000000010';
  sessionStorage.setItem(ctes.match(/PREGUNTAS_PENDIENTES = "([^"]+)"/)[1], JSON.stringify({ o: ID, t: Date.now(), a: { q1: 'sí' }, c: ['salud'] }));
  sessionStorage.setItem(ctes.match(/CONTACTO_PENDIENTE = "([^"]+)"/)[1], JSON.stringify({ o: ID, t: Date.now(), r: { shown: true, phone: '+34600000000' } }));
  ok('A34. mirar no quita (se puede repetir sin red)', miraRespuestas(ID)?.answers?.q1 === 'sí' && miraRespuestas(ID)?.answers?.q1 === 'sí' && miraContacto(ID)?.phone === '+34600000000');
  ok('A34. lo de otra publicación, no', miraRespuestas('otra') === null && miraContacto('otra') === null);

  const llamadas = [];
  const hazReserva = (comportamiento) => new Function('llamar', 'miraRespuestas', 'miraContacto',
    `${app.slice(app.indexOf('async function reservaJunta('), app.indexOf('\n}\n', app.indexOf('async function reservaJunta(')) + 2)}; return reservaJunta;`)(
    async (fn, args) => { llamadas.push({ fn, args }); return comportamiento(fn, args); }, miraRespuestas, miraContacto);

  const junta = await hazReserva(async (fn) => (fn === 'start_booking' ? { code: 'K1', answers: 'ok', phone: 'ok' } : null))(ID, 2, null);
  const a = llamadas[0]?.args || {};
  ok('A34. con `start_booking`: una sola llamada con todo', llamadas.length === 1 && llamadas[0].fn === 'start_booking' && junta.junta === true
    && a.p_seats === 2 && a.p_answers?.q1 === 'sí' && a.p_consents?.[0] === 'salud' && a.p_contact_shown === true && a.p_phone === '+34600000000', JSON.stringify(llamadas));
  llamadas.length = 0;
  const vieja = await hazReserva(async (fn) => {
    if (fn === 'start_booking') { const e = new Error('Could not find the function public.start_booking'); throw e; }
    return { code: 'K2' };
  })(ID, 1, 'RP1');
  ok('A34. con una base sin `start_booking`: como antes (`start_redemption`)', vieja.junta === false && vieja.code === 'K2'
    && llamadas.map((l) => l.fn).join() === 'start_booking,start_redemption' && llamadas[1].args.p_rp === 'RP1');
  let otroError = null;
  try { await hazReserva(async () => { throw new Error('sold_out'); })(ID, 1, null); } catch (e) { otroError = e.message; }
  ok('A34. otro error (agotado…) se dice, no se reintenta', otroError === 'sold_out');

  llamadas.length = 0;
  const OTRA = 'a9000000-0000-4000-8000-000000000011';
  const sola = await hazReserva(async (fn) => ({ code: fn }))(OTRA, 1, null);
  ok('A34. sin nada que mandar: la reserva de siempre (como la app)', sola.junta === false && llamadas.map((l) => l.fn).join() === 'start_redemption');

  guardaFaltan(ID, { answers: { q1: 'sí' }, consents: [] });
  ok('A34. «Faltan tus respuestas»: se guarda lo contestado', faltanDe(ID)?.answers?.q1 === 'sí' && faltanDe('otra') === null);
  quitaFaltan(ID);
  ok('A34. …y se quita al mandarlas', faltanDe(ID) === null);
  ok('A34. tras reservar, si no llegaron, «Faltan tus respuestas»', /tk\.answers !== 'ok'[^\n]*guardaFaltan\(id, pendR\)/.test(app));
  ok('A34. el código lo dice y lleva a «Mandar mis respuestas»', /t\(faltan \? 'Faltan tus respuestas' : 'Tus respuestas'\)/.test(preguntas) && /t\('Mandar mis respuestas'\)/.test(preguntas));
  ok('A34. si falla mandarlas aparte, también se guardan', /guardaFaltan\(offerId, pendientes\)/.test(preguntas));
}

// A90 — eliminar la cuenta con bonos en uso.
{
  // Desde P04 las líneas van por `t()` (8 idiomas): en inglés, con el
  // diccionario de «Tu cuenta» (APP_EN).
  const enDe = (k) => {
    const m = lee('assets/cuenta/i18n.js').match(new RegExp(`^\\s*${JSON.stringify(k).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}: ("(?:[^"\\\\]|\\\\.)*")`, 'm'));
    return m ? JSON.parse(m[1]) : k;
  };
  const correr = (EN, v) => new Function('llamar', 'fecha', 't', 'EN',
    `${correo.slice(correo.indexOf('async function cuentaVivaLineas('), correo.indexOf('\n}\n', correo.indexOf('async function cuentaVivaLineas(')) + 2)}; return cuentaVivaLineas;`)(
    async () => v, () => 'vie 5 dic', EN ? enDe : (s) => s, EN)();
  const v = { passes: [{ name: 'Bono 10 cafés', business: 'Café Sol', uses_left: 3, expires_at: null }, { name: 'Bono yoga', business: 'Estudio', uses_left: 1 }] };
  const es = await correr(false, v);
  const en = await correr(true, v);
  ok('A90. los bonos en la lista, con sus usos', es.includes('Bono «Bono 10 cafés» en Café Sol: te quedan 3 usos') && es.includes('Bono «Bono yoga» en Estudio: te queda 1 uso') && es.bonos === true, JSON.stringify(es));
  ok('A90. …también en inglés', en.includes('Pass “Bono 10 cafés” at Café Sol: 3 uses left') && en.includes('Pass “Bono yoga” at Estudio: 1 use left'), JSON.stringify(en));
  ok('A90. sin bonos, sin aviso de bonos', (await correr(false, { reservations: [] })).bonos === false);
  const pie = new Function('t', `${(correo.match(/const PIE_VIVO = [^\n]+/) || [''])[0]}\n${(correo.match(/const PIE_BONOS = [^\n]+/) || [''])[0]}\n${(correo.match(/const PIE_BONOS_JUSTIFICANTE = [^\n]+/) || [''])[0]}\n${(correo.match(/const pieVivo = [^\n]+/) || [''])[0]}; return pieVivo;`)((s) => s);
  ok('A90. el pie dice que los usos se pierden (solo con bonos)', /bonos también se pierden/.test(pie({ bonos: true })) && !/bonos/.test(pie({ bonos: false })));
  // EIPD parte 2, D (T25): con bonos, también que descargue antes el justificante.
  ok('A90. con bonos, «descarga el justificante» antes', /Descargar justificante/.test(pie({ bonos: true })) && !/justificante/.test(pie({ bonos: false })));
  // Desde P04 Ajustes y «Hemos actualizado los términos» usan el mismo
  // `eliminarMiCuenta` (un solo pie, con pieVivo); desde «Un último paso»,
  // con `puerta` (con varios negocios, a la baja del primero, como la app).
  ok('A90. los dos pies de «Eliminar la cuenta» usan pieVivo', (lee('assets/cuenta/cuenta.js').match(/pieVivo\(vivo\)/g) || []).length >= 1
    && /const borrarEntera = \(boton\) => eliminarMiCuenta\(boton, \{ puerta: true \}\);/.test(lee('assets/cuenta/cuenta.js')) && /eliminarMiCuenta\(ev\.currentTarget\)/.test(lee('assets/cuenta/cuenta.js'))
    && !/pie: t\(PIE_VIVO\)/.test(lee('assets/cuenta/cuenta.js')));
}

// A43 — sellar desde el QR de cliente (panel).
{
  ok('A43. las tarjetas del QR con «{n} de {meta} sellos»', /s\.stamp_cards/.test(bonos) && /\{n\} de \{meta\} sellos/.test(bonos));
  ok('A43. «+1 sello» llama a `scan_stamp` con +1', /bonoRpc\('scan_stamp', \{ p_scan: s\.scan_id, p_card: b\.dataset\.sello, p_delta: 1 \}\)/.test(bonos));
  ok('A43. «Deshacer el sello» solo del último, con −1', /ultimoSello === c\.id/.test(bonos) && /p_card: b\.dataset\.deshazSello, p_delta: -1/.test(bonos));
  const panelEn = lee('panel/i18n.js');
  const textos = ['+1 sello', '{n} de {meta} sellos', 'Sello puesto en {tarjeta}: {n} de {meta}', 'Deshacer el sello', 'Sello quitado'];
  ok('A43. los textos del panel en inglés', textos.every((s) => panelEn.includes(JSON.stringify(s))));
  for (const l of ['ca', 'gl', 'eu', 'fr', 'de', 'it']) {
    const d = lee(`panel/i18n/${l}.js`);
    ok(`A43. …y en ${l}`, textos.every((s) => d.includes(JSON.stringify(s))));
  }
}

// Los textos nuevos de «Tu cuenta» en los 8 idiomas.
{
  const textos = ['Faltan tus respuestas', 'Tu reserva está hecha, pero tus respuestas no han llegado al negocio. Revísalas y mándalas.',
    'Mandar mis respuestas', 'Los usos que te quedan de tus bonos también se pierden.'];
  const en = lee('assets/cuenta/i18n.js');
  ok('A34/A90. los textos de «Tu cuenta» en inglés', textos.every((s) => en.includes(JSON.stringify(s))));
  for (const l of ['ca', 'gl', 'eu', 'fr', 'de', 'it']) {
    const d = lee(`assets/cuenta/i18n/${l}.js`);
    ok(`A34/A90. …y en ${l}`, textos.every((s) => d.includes(JSON.stringify(s))));
  }
}

// A14 — Edad 18: la ficha de lo que era +18, la misma para todos.
{
  const mas18 = PLANES.find((p) => p.adults_only);
  ok('A14. hay una publicación que era +18 en los datos de mentira', !!mas18);
  const NO_EXISTE = 'a9000000-0000-4000-8000-000000009999';
  ok('A14. assets/edad.js tapa la página con «No» y deja corregirlo con la fecha', /\[data-edad-fuera\]/.test(edadJs) && /data-edad-fecha/.test(edadJs) && /< 18/.test(edadJs));
  let web = null;
  try {
    web = await webConDatos({
      puerto: 8931,
      rpc: {
        // Como la base de antes: lo +18 solo con «18 o más» (`x-klendar-18`).
        offer_detail: (a, req) => {
          const o = PLANES.find((x) => x.id === a.p_id);
          const mayor = req?.headers?.['x-klendar-18'] === '1';
          return o && (!o.adults_only || mayor) ? [{ ...o }] : [];
        },
        offer_adults_gate: (a) => a.p_id === mas18.id,
      },
    });
    const pide = async (ruta, cab = {}) => {
      const r = await fetch(`${web.BASE}${ruta}`, { headers: cab, redirect: 'manual' });
      return { status: r.status, txt: await r.text(), cc: r.headers.get('cache-control') || '' };
    };
    for (const [nombre, cab] of [['sin contestar', {}], ['con «No»', { cookie: 'klendar_18=0' }], ['con «18 o más»', { cookie: 'klendar_18=1' }], ['con sesión', { 'x-klendar-sesion': 'a.b.c' }]]) {
      const r = await pide(`/o/${mas18.id}`, cab);
      ok(`A14. ${nombre}: la ficha (la base recibe siempre «18 o más»)`, r.status === 200 && r.txt.includes(mas18.title) && !/data-solo-mayores/.test(r.txt), `${r.status}`);
    }
    const sin = await pide(`/o/${mas18.id}`);
    ok('A14. la pregunta y la pantalla de «No», ocultas hasta que decida assets/edad.js', /data-edad hidden/.test(sin.txt) && /data-edad-fuera hidden/.test(sin.txt) && /\/assets\/edad\.js/.test(sin.txt));
    ok('A14. nadie pregunta ya a `offer_adults_gate`', !web.llamadas.some((l) => l.fn === 'offer_adults_gate'));
    const nada = await pide(`/o/${NO_EXISTE}`, { 'x-klendar-sesion': 'a.b.c' });
    ok('A14. lo que de verdad ya no está, sigue en «ya no está»', nada.status === 404 && !/Solo para mayores/.test(nada.txt), `${nada.status}`);
  } catch (e) {
    ok(`A14. la web local con datos de mentira (${e.message})`, false);
  } finally {
    await web?.cierra();
  }
}

console.log(fallos ? `\n${fallos} fallo(s).` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
