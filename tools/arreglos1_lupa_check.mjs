// Revisión de casos del 3-12, grupo 6 a, «la lupa» (RUNBOOK de la app,
// «Grupo 6 a»): una búsqueda en Explorar (la lupa de la web, «Buscar en
// Sitios») es de cualquier distancia, como la de la app (`search_all`):
//
//   - Planes con algo escrito: `public_explore` sin ciudad ni radio, con el
//     punto de la zona para ordenar por cercanía (sin orden elegido);
//   - los sitios de arriba: `search_all` con `p_only_places` y el punto (no
//     `public_businesses` con la ciudad);
//   - Sitios con algo escrito: `public_places` sin radio ni ciudad;
//   - encima de lo encontrado, «Resultados de cualquier distancia» (es, en);
//   - con la celda, el navegador ordena con tu punto pero no quita lo lejano
//     (`klCelda.todo`);
//   - sin nada escrito, el mapa y el calendario con algo escrito: su zona, como
//     siempre.
//
// Con la base de mentira (tools/_web_con_datos.mjs), sin navegador.
//
//   node tools/arreglos1_lupa_check.mjs
import { webConDatos } from './_web_con_datos.mjs';

let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};

// Como la base: sin radio (ni ciudad), en cualquier parte; con un punto, por
// cercanía. (La base de mentira de serie pone 25 km si no hay radio.)
const metros = (a, b, c, d) => {
  const r = Math.PI / 180;
  const x = Math.sin(((c - a) * r) / 2);
  const y = Math.sin(((d - b) * r) / 2);
  return 12742000 * Math.asin(Math.sqrt(x * x + Math.cos(a * r) * Math.cos(c * r) * y * y));
};
const plano = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
function comoLaBase(lista, a) {
  const radio = Number(a.p_filters?.radius_m || a.p_radius_m) || 0;
  let out = lista.filter((o) => !a.p_q || plano(`${o.title || ''} ${o.name || ''} ${o.business_name || ''}`).includes(plano(a.p_q)));
  if (a.p_lat != null && a.p_lng != null) {
    out = out.map((o) => ({ ...o, distance_m: Math.round(metros(Number(a.p_lat), Number(a.p_lng), o.lat, o.lng)) }))
      .filter((o) => !radio || o.distance_m <= radio).sort((x, y) => x.distance_m - y.distance_m);
  } else if (a.p_city) out = out.filter((o) => plano(o.city) === plano(a.p_city));
  return { items: out.slice(0, 24), total: out.length };
}
const web = await webConDatos({
  puerto: Number(process.env.PORT || 8994),
  rpc: {
    public_explore: (a, req, D) => comoLaBase(D.PLANES, a),
    public_places: (a, req, D) => comoLaBase(D.NEGOCIOS, a),
  },
});
const { BASE, llamadas } = web;
const LINEA_ES = 'Resultados de cualquier distancia';
const LINEA_EN = 'Results from any distance';

/** La página y lo que ha pedido a la base para pintarla. */
async function pide(ruta) {
  llamadas.length = 0;
  let html = '';
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`${BASE}${ruta}`, { headers: { accept: 'text/html' } });
    html = await r.text();
    if (r.ok) break;
  }
  const de = (fn) => llamadas.filter((l) => l.fn === fn).map((l) => l.args);
  return { html, de };
}

try {
  // Planes, con una ciudad y algo escrito.
  {
    const { html, de } = await pide('/explorar?ciudad=malaga&q=bar&vista=lista');
    const ex = de('public_explore');
    ok('búsqueda: public_explore sin ciudad', ex.length > 0 && ex.every((a) => a.p_city == null), JSON.stringify(ex[0]));
    ok('búsqueda: public_explore sin radio', ex.every((a) => !('radius_m' in (a.p_filters || {}))), JSON.stringify(ex[0]?.p_filters));
    ok('búsqueda: con el centro de Málaga para ordenar, lo más cerca primero',
      ex.some((a) => Math.abs(Number(a.p_lat) - 36.72) < 0.1 && a.p_filters?.sort === 'nearest'), JSON.stringify(ex[0]));
    const sa = de('search_all');
    ok('búsqueda: los sitios de arriba con search_all (solo sitios, con el punto)',
      sa.length === 1 && sa[0].p_only_places === true && sa[0].p_q === 'bar' && Math.abs(Number(sa[0].p_lat) - 36.72) < 0.1, JSON.stringify(sa));
    ok('búsqueda: ya no public_businesses', de('public_businesses').length === 0);
    ok('búsqueda: «Resultados de cualquier distancia»', html.includes(LINEA_ES));
    ok('búsqueda: el bar de Madrid sale arriba aunque se mire en Málaga', /seccion-negocios[\s\S]*Bar Sonda/.test(html));
  }
  // Con un orden elegido, ese orden.
  {
    const { de } = await pide('/explorar?ciudad=malaga&q=bar&vista=lista&orden=pronto');
    const ex = de('public_explore');
    ok('búsqueda con orden elegido: se respeta', ex.length > 0 && ex.every((a) => a.p_filters?.sort !== 'nearest'), JSON.stringify(ex[0]?.p_filters));
  }
  // En inglés.
  {
    const { html } = await pide('/en/explore?city=malaga&q=bar&view=list');
    ok('en: «Results from any distance»', html.includes(LINEA_EN));
  }
  // Sitios, con algo escrito.
  {
    const { html, de } = await pide('/explorar?ciudad=malaga&q=bar&que=sitios');
    const pp = de('public_places').filter((a) => a.p_q);
    ok('Sitios con búsqueda: public_places sin radio ni ciudad',
      pp.length > 0 && pp.every((a) => a.p_radius_m == null && a.p_city == null), JSON.stringify(pp[0]));
    ok('Sitios con búsqueda: la línea', html.includes(LINEA_ES));
  }
  // «Cerca de mí» con la celda: el navegador ordena, no quita.
  {
    const { html, de } = await pide('/explorar?celda=ezjmg&km=5&q=bar&vista=lista');
    const ex = de('public_explore');
    ok('celda + búsqueda: sin radio', ex.length > 0 && ex.every((a) => !('radius_m' in (a.p_filters || {}))), JSON.stringify(ex[0]?.p_filters));
    const celda = /<script type="application\/json" id="klCelda">([\s\S]*?)<\/script>/.exec(html);
    const j = celda ? JSON.parse(celda[1]) : null;
    ok('celda + búsqueda: klCelda con todo (sin quitar lo lejano) y por cercanía', j?.todo === true && j?.orden === 'nearest', celda?.[1]);
  }
  // Sin nada escrito, como siempre.
  {
    const { html, de } = await pide('/explorar?ciudad=malaga&vista=lista');
    const ex = de('public_explore');
    ok('sin búsqueda: con su zona (radio de la ciudad)', ex.some((a) => Number(a.p_filters?.radius_m) > 0) && ex.every((a) => !a.p_q),
      JSON.stringify(ex.map((a) => a.p_filters)));
    ok('sin búsqueda: sin la línea', !html.includes(LINEA_ES));
    ok('sin búsqueda: sin search_all', de('search_all').length === 0);
    const { html: h2 } = await pide('/explorar?celda=ezjmg&km=5&vista=lista');
    const celda = /<script type="application\/json" id="klCelda">([\s\S]*?)<\/script>/.exec(h2);
    ok('sin búsqueda: klCelda sin todo', celda && !JSON.parse(celda[1]).todo, celda?.[1]);
  }
  // El mapa con algo escrito sigue en su zona.
  {
    const { html, de } = await pide('/explorar?ciudad=malaga&q=bar&vista=mapa');
    const ex = de('public_explore');
    ok('mapa con búsqueda: en su zona', ex.some((a) => a.p_q === 'bar' && Number(a.p_filters?.radius_m) > 0)
      && !ex.some((a) => a.p_q === 'bar' && !a.p_filters?.radius_m), JSON.stringify(ex.map((a) => [a.p_q, a.p_filters])));
    ok('mapa con búsqueda: sin la línea', !html.includes(LINEA_ES));
  }
  // «Ver N resultados» de la hoja en una búsqueda: el número de la base (sin puntos).
  {
    llamadas.length = 0;
    const r = await fetch(`${BASE}/explorar?celda=ezjmg&km=5&q=bar&vista=lista&contar=1`);
    const d = await r.json();
    ok('contar en una búsqueda con la celda: sin puntos', typeof d.total === 'number' && !d.pts, JSON.stringify(d));
  }
} finally {
  await web.cierra();
}
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
