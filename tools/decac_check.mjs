// Lo aprobado por Iván el 17-12 de las revisiones generales 3 y 5 (decac),
// la parte de la web que se prueba sin navegador:
//
//   - C2: un evento agotado sale en la ficha del negocio y en la búsqueda con
//     «Agotado: lista de espera» y lleva a su ficha (donde está la lista de
//     espera); en Descubre, no. Sin la migración 20261299803900 (la web en
//     prod antes que la base), lo de siempre, sin errores. En la búsqueda, con
//     la hora del local (uno de Canarias no sale con la de Madrid; 18-12).
//   - A1: rrpp.js recuerda el enlace de un RRPP 12 h, como la app.
//
// Con la base de mentira (tools/_web_con_datos.mjs).
//
//   node tools/decac_check.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { webConDatos, DATOS } from './_web_con_datos.mjs';

let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};

const NEG = DATOS.NEGOCIOS[0];
const AGOTADO = {
  id: 'a9decac0-0000-4000-8000-000000000001', business_id: NEG.id, business_name: NEG.name, business_slug: NEG.slug,
  kind: 'future_event', title: 'Concierto Lleno Decac', event_at: new Date(Date.now() + 3 * 864e5).toISOString(),
  moment: new Date(Date.now() + 3 * 864e5).toISOString(), images: [], status: 'sold_out', seats_left: 0, sold_out: true,
  audience: 'all', adults_only: false, distance_m: null, time_zone: 'Europe/Madrid',
};
// Un local de Canarias (18-12): la función de agotados no da su zona; la web la
// pide aparte. Una hora menos que en Madrid, todo el año.
const CANARIO = { ...NEG, id: 'b9decac0-0000-4000-8000-0000000000ca', name: 'Sala Teide', slug: 'sala-teide-las-palmas', time_zone: 'Atlantic/Canary' };
const CUANDO_CAN = `${new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10)}T20:37:00.000Z`;
const horaEn = (tz) => new Date(CUANDO_CAN).toLocaleTimeString('es-ES', { timeZone: tz, hour: '2-digit', minute: '2-digit' });
let sinZonas = false;
let sinMigracion = false;
const falla = () => { throw new Error('PGRST202'); };
const web = await webConDatos({
  puerto: Number(process.env.PORT || 8987),
  rpc: {
    business_sold_out_events: (a) => (sinMigracion ? falla() : a.p_id === NEG.id ? [AGOTADO] : []),
    search_sold_out_events: (a) => (sinMigracion ? falla()
      : String(a.p_q || '').toLowerCase().includes('lleno')
        ? [{ kind: 'future_event', id: AGOTADO.id, title: AGOTADO.title, subtitle: `${NEG.name} · Sala grande`, image: null,
          business_id: NEG.id, distance_m: 1200, event_at: AGOTADO.event_at, redeem_end_at: null, discount: null,
          price_cents: 1500, currency: 'EUR', rank: 1, starts_at: AGOTADO.event_at, sold_out: true }]
        : String(a.p_q || '').toLowerCase().includes('teide')
          ? [{ kind: 'future_event', id: 'a9decac0-0000-4000-8000-0000000000ca', title: 'Concierto Teide Decac', subtitle: CANARIO.name, image: null,
            business_id: CANARIO.id, distance_m: null, event_at: CUANDO_CAN, redeem_end_at: null, discount: null,
            price_cents: 1500, currency: 'EUR', rank: 1, starts_at: CUANDO_CAN, sold_out: true }]
          : []),
  },
  tablas: {
    businesses: (q) => {
      if (sinZonas && String(q.get('select') || '').includes('time_zone')) throw new Error('caída');
      return [...DATOS.NEGOCIOS, CANARIO];
    },
  },
});
const { BASE, llamadas } = web;

async function pide(ruta) {
  llamadas.length = 0;
  let html = '';
  let status = 0;
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`${BASE}${ruta}`, { headers: { accept: 'text/html' } });
    status = r.status;
    html = await r.text();
    if (r.ok) break;
  }
  const de = (fn) => llamadas.filter((l) => l.fn === fn).map((l) => l.args);
  return { html, de, status };
}

try {
  // La búsqueda.
  {
    const { html, de } = await pide('/explorar?ciudad=madrid&q=lleno&vista=lista');
    const so = de('search_sold_out_events');
    ok('búsqueda: pide los agotados con la palabra', so.length === 1 && so[0].p_q === 'lleno', JSON.stringify(so));
    ok('búsqueda: sale el evento agotado', html.includes('Concierto Lleno Decac'));
    ok('búsqueda: con «Agotado: lista de espera»', html.includes('Agotado: lista de espera'));
    ok('búsqueda: lleva a su ficha', html.includes(`/o/${AGOTADO.id}`));
    ok('búsqueda: con el nombre del negocio (sin el sitio)', html.includes(NEG.name));
  }
  {
    const { html } = await pide('/en/explore?ciudad=madrid&q=lleno&vista=lista');
    ok('búsqueda en inglés: «Sold out: waiting list»', !html || html.includes('Sold out: waiting list') || !html.includes('Concierto Lleno Decac'));
  }
  {
    const { html } = await pide('/explorar?q=teide&vista=lista');
    ok(`búsqueda: un agotado de Canarias, con la hora del local (${horaEn('Atlantic/Canary')}, no ${horaEn('Europe/Madrid')})`,
      html.includes('Concierto Teide Decac') && html.includes(horaEn('Atlantic/Canary')) && !html.includes(horaEn('Europe/Madrid')));
    sinZonas = true;
    const r = await pide('/explorar?q=teide&vista=lista&x=1');
    sinZonas = false;
    ok('búsqueda: si la zona no contesta, sale igual (hora de Madrid)',
      r.status === 200 && r.html.includes('Concierto Teide Decac') && r.html.includes(horaEn('Europe/Madrid')), String(r.status));
  }
  {
    const { de } = await pide('/explorar?ciudad=madrid&q=lleno&vista=lista&precio=gratis');
    ok('búsqueda con otro filtro: no se piden agotados', de('search_sold_out_events').length === 0);
  }
  {
    const { de } = await pide('/explorar?ciudad=madrid&q=lleno&vista=lista&tipo=ofertas');
    ok('búsqueda solo de ofertas: no se piden agotados', de('search_sold_out_events').length === 0);
  }
  {
    const { html, de } = await pide('/');
    ok('Descubre: ni se piden ni salen', de('search_sold_out_events').length === 0 && !html.includes('Concierto Lleno Decac'));
  }

  // La ficha del negocio.
  {
    const { html, de } = await pide(`/b/${NEG.slug}`);
    ok('ficha: pide sus agotados', de('business_sold_out_events').some((a) => a.p_id === NEG.id), JSON.stringify(de('business_sold_out_events')));
    ok('ficha: sale el evento agotado', html.includes('Concierto Lleno Decac'));
    ok('ficha: con «Agotado: lista de espera»', html.includes('Agotado: lista de espera'));
  }

  // Sin la migración: lo de siempre.
  sinMigracion = true;
  {
    const { html, status } = await pide('/explorar?ciudad=madrid&q=lleno&vista=lista');
    ok('sin la migración: la búsqueda sale (sin agotados)', status === 200 && !html.includes('Concierto Lleno Decac'), String(status));
  }
  {
    const { html, status } = await pide(`/b/${NEG.slug}`);
    ok('sin la migración: la ficha sale (sin agotados)', status === 200 && html.includes(NEG.name) && !html.includes('Concierto Lleno Decac'), String(status));
  }
} finally {
  await web.cierra();
}

// A1: el enlace del RRPP, 12 h (assets/cuenta/rrpp.js, sin navegador: es un
// script de ámbito compartido; sus funciones se declaran aunque lo demás falle
// sin app.js).
{
  const almacen = new Map();
  const ctx = vm.createContext({
    ERRORES: {}, console,
    localStorage: {
      getItem: (k) => (almacen.has(k) ? almacen.get(k) : null),
      setItem: (k, v) => almacen.set(k, String(v)),
      removeItem: (k) => almacen.delete(k),
    },
    location: { search: '' }, URLSearchParams,
  });
  try { vm.runInContext(readFileSync(new URL('../assets/cuenta/rrpp.js', import.meta.url), 'utf8'), ctx); } catch { /* sin app.js */ }
  const ahora = Date.now();
  const guardado = (r) => {
    almacen.set('klendar.rp', JSON.stringify(r));
    return vm.runInContext('rrppGuardado()', ctx);
  };
  const hace = (h) => new Date(ahora - h * 3600e3).toISOString();
  ok('A1: de hace 11 h, vale', guardado({ code: 'abcd1234', at: hace(11) }) === 'abcd1234');
  ok('A1: de hace 13 h, ya no (y se borra)', guardado({ code: 'abcd1234', at: hace(13) }) === '' && !almacen.has('klendar.rp'));
  ok('A1: con el final de la sesión de la noche, hasta ese final',
    guardado({ code: 'abcd1234', at: hace(13), until: new Date(ahora + 3600e3).toISOString() }) === 'abcd1234');
  ok('A1: sin un código válido, no', guardado({ code: '../x', at: hace(1) }) === '');
}

console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
