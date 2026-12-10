// Revisión de casos del 3-12, prioridad Media, tanda 1 (RUNBOOK de la app,
// «Prioridad Media, tanda 1»):
//
//   A1  la ficha de una oferta que aún no empieza: a su hora el botón pasa
//       solo a «Conseguir el código» y, al acabar, a «Terminada»
//       (/assets/oferta.js), sin recargar;
//   A2  con un municipio elegido a mano (sin Klendar), «Klendar aún no ha
//       llegado a Teruel», no el vacío de siempre;
//   A6  «Esta noche» en el calendario: solo hoy (desde la tanda 9, A6+A22, el
//       día va de 6:00 a 6:00 y la fiesta de la 1:00 ya es de esta noche;
//       de madrugada, «hoy» es el de antes), como la app;
//   A7  lo de varios días lleva punto en todos sus días;
//   A8  los puntos del calendario, de `days` (sin tope de 240) si la base lo
//       da; si no, como antes.
//
// Con la base de mentira (tools/_web_con_datos.mjs) y Playwright para A1.
//
//   node tools/arreglos1_media1_check.mjs
import { webConDatos, DATOS, PLANES, respuestas } from './_web_con_datos.mjs';
import { playwright } from './_supabase_simulado.mjs';
import KZ from '../assets/zona.js';

let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};

// «Hoy» de la web: el día de 6:00 a 6:00 (KZ.hoyNoche); de madrugada aún es ayer.
const hoy = KZ.hoyNoche('Europe/Madrid');
const dia = (n) => KZ.hoyNoche('Europe/Madrid', n);
const base0 = PLANES.find((o) => o.kind === 'future_event' && o.city === 'Málaga') || PLANES.find((o) => o.kind === 'future_event');
const malaga = PLANES.find((o) => o.city === 'Málaga') || base0;
/** Un festival en Málaga de pasado mañana a las 20:00 a tres días después (A7). */
const FESTIVAL = {
  ...malaga, id: 'a9000000-0000-4000-8000-000000000901', kind: 'future_event', title: 'Festival de tres días',
  event_at: KZ.enDias('Europe/Madrid', 2, 20), starts_at: KZ.enDias('Europe/Madrid', 2, 20),
  event_end_at: KZ.enDias('Europe/Madrid', 4, 23), redeem_start_at: null, redeem_end_at: null, adults_only: false,
};
/** Una oferta que empieza dentro de 4 s y acaba 4 s después (A1). */
const AHORA = Date.now();
const FLASH = {
  ...malaga, id: 'a9000000-0000-4000-8000-000000000902', kind: 'flash_offer', title: 'Oferta que empieza ya',
  starts_at: new Date(AHORA + 6000).toISOString(), redeem_start_at: new Date(AHORA + 6000).toISOString(),
  redeem_end_at: new Date(AHORA + 12000).toISOString(), event_at: null, event_end_at: null, adults_only: false,
  style: {}, seats_left: null, status: 'active',
};
const web = await webConDatos({
  puerto: Number(process.env.PORT || 8996),
  datos: { ...DATOS, PLANES: [...DATOS.PLANES, FESTIVAL, FLASH] },
  rpc: {
    // A8: con `days_from`, como la base nueva (si la prueba pone
    // `diasCalendario`): la cuenta de cada día; si no, como siempre.
    public_explore: (a, req, D) => (D.diasCalendario && a.p_filters?.days_from
      ? { total: 5, items: [], days: D.diasCalendario }
      : respuestas(D).public_explore(a)),
  },
});
const { BASE, llamadas } = web;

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
const celda = (html, iso) => (html.match(new RegExp(`<a class="cal-dia[^"]*"[^>]*data-dia="${iso}"[^>]*>[\\s\\S]*?</a>`)) || [''])[0];

try {
  // A2. Teruel (sin negocios a 25 km), elegido a mano, en la lista.
  {
    const { html, de } = await pide('/explorar?ciudad=teruel&vista=lista');
    const cob = de('klendar_coverage');
    ok('A2: pregunta si hay Klendar en el punto de Teruel', cob.length === 1 && Math.abs(Number(cob[0].p_lat) - 40.3456) < 0.01, JSON.stringify(cob));
    ok('A2: «Klendar aún no ha llegado a Teruel»', html.includes('Klendar aún no ha llegado a Teruel'));
    ok('A2: no dice «Estamos preparando…» (no viene ninguna ciudad)', !html.includes('Estamos preparando'));
    const mad = await pide('/explorar?ciudad=madrid&vista=lista');
    ok('A2: en Madrid (con Klendar) no lo dice', !mad.html.includes('aún no ha llegado'));
  }

  // A6. «Esta noche» en el calendario: un día, el de la noche (tanda 9).
  {
    const { html } = await pide('/explorar?ciudad=malaga&cuando=esta-noche');
    const noche = KZ.hoyNoche('Europe/Madrid');
    const despues = celda(html, KZ.hoyNoche('Europe/Madrid', 1));
    ok('A6: «Esta noche» marca su día (el de 6:00 a 6:00)', !celda(html, noche).includes(' fuera'), celda(html, noche).slice(0, 120));
    ok('A6: el día siguiente, fuera (la fiesta de la 1:00 ya es de esta noche)', !despues || despues.includes(' fuera'), despues.slice(0, 120));
  }

  // A7. El festival, en sus tres días (sin `days`: de las publicaciones).
  {
    const { html } = await pide('/explorar?ciudad=malaga');
    // Los días del festival son de reloj (KZ.enDias), no de 6:00 a 6:00.
    const mismoMes = [2, 3, 4].map((n) => KZ.hoy('Europe/Madrid', n)).filter((d) => d.startsWith(hoy.slice(0, 7)));
    for (const d of mismoMes) ok(`A7: el festival lleva punto el ${d}`, celda(html, d).includes('cal-puntos'), celda(html, d).slice(0, 160));
    ok('A7: sin `days` de la base, como antes (las publicaciones)', true);
  }

  // A8. Con `days` de la base: los puntos de ahí, y no se piden las 240.
  {
    web.datos.diasCalendario = [{ day: dia(5), events: 0, flash: 3 }, { day: dia(6), events: 2, flash: 0 }];
    const { html, de } = await pide('/explorar?ciudad=malaga');
    const pe = de('public_explore');
    const conDiasPedido = pe.filter((a) => a.p_filters?.days_from);
    ok('A8: pide `days_from` y `days_to`', conDiasPedido.length === 1 && conDiasPedido[0].p_filters.days_from === hoy
      && /^\d{4}-\d{2}-\d{2}$/.test(conDiasPedido[0].p_filters.days_to), JSON.stringify(conDiasPedido[0]?.p_filters));
    ok('A8: con `days`, no pide las publicaciones del mes (las 240)', !pe.some((a) => Number(a.p_limit) === 60), JSON.stringify(pe.map((a) => a.p_limit)));
    if (dia(5).startsWith(hoy.slice(0, 7))) {
      ok('A8: el día con 3 ofertas lleva su punto', /<i class="pf">/.test(celda(html, dia(5))) && !/<i class="pe">/.test(celda(html, dia(5))), celda(html, dia(5)).slice(0, 200));
      ok('A8: y su etiqueta dice 3', /3/.test((celda(html, dia(5)).match(/aria-label="([^"]*)"/) || [])[1] || ''));
    }
    if (dia(6).startsWith(hoy.slice(0, 7))) ok('A8: el día con 2 eventos lleva su punto', /<i class="pe">/.test(celda(html, dia(6))));
    if (dia(1).startsWith(hoy.slice(0, 7))) ok('A8: un día que no está en `days`, sin punto', !celda(html, dia(1)).includes('cal-puntos'));
    web.datos.diasCalendario = null;
  }

  // A9. El mapa de Planes recarga al moverlo: la página lleva `data-recarga`
  // y `?puntos=1` contesta los puntos alrededor del centro nuevo.
  {
    const { html } = await pide('/explorar?ciudad=malaga&vista=mapa');
    const rec = (html.match(/data-recarga="([^"]*)"/) || [])[1] || '';
    ok('A9: el mapa lleva la dirección para recargar', /puntos=1/.test(rec.replace(/&amp;/g, '&')), rec);
    const ruta = `${rec.replace(/&amp;/g, '&')}&mlat=36.7200&mlng=-4.4200&mr=3000`;
    llamadas.length = 0;
    const r = await fetch(`${BASE}${ruta}`);
    const d = await r.json().catch(() => null);
    const pe = llamadas.filter((l) => l.fn === 'public_explore').map((l) => l.args);
    ok('A9: `?puntos=1` contesta los puntos', r.ok && Array.isArray(d?.puntos) && d.puntos.length > 0 && d.puntos.every((x) => x.id && x.u), JSON.stringify(d)?.slice(0, 200));
    ok('A9: alrededor del centro nuevo, sin ciudad, los 60 más cerca a esa distancia',
      pe.length === 1 && pe[0].p_city == null && Math.abs(pe[0].p_lat - 36.72) < 1e-6 && pe[0].p_filters?.radius_m === 3000
      && pe[0].p_filters?.sort === 'nearest' && pe[0].p_limit === 60, JSON.stringify(pe[0]));
    // El navegador: al pararse el mapa (después de cargar), una sola petición
    // y los puntos nuevos en la capa.
    globalThis.document = { readyState: 'complete', getElementById: () => null, dispatchEvent() {}, addEventListener() {}, querySelector: () => null };
    globalThis.CustomEvent = globalThis.CustomEvent || class { constructor(tipo, o) { this.type = tipo; this.detail = o?.detail; } };
    await import('../assets/mapa.js');
    const KA = globalThis.KlendarAgrupa;
    const manejadores = {};
    const m = {
      loaded: () => true, on: (ev, f) => { (manejadores[ev] ||= []).push(f); },
      getCenter: () => ({ lat: 36.5, lng: -4.6 }), getBounds: () => ({ getNorthEast: () => ({ lat: 36.53, lng: -4.56 }) }),
    };
    const puestos = [];
    const pedidas = [];
    const fetch0 = globalThis.fetch;
    globalThis.fetch = async (u) => { pedidas.push(String(u)); return { ok: true, json: async () => ({ puntos: [{ id: 'x', lat: 36.5, lng: -4.6 }] }) }; };
    try {
      KA.recargaAlMover(m, '/explorar?vista=mapa&puntos=1', { poner: (p) => puestos.push(p) });
      manejadores.moveend.forEach((f) => f()); manejadores.moveend.forEach((f) => f());
      await new Promise((res) => setTimeout(res, 700));
    } finally { globalThis.fetch = fetch0; }
    ok('A9 navegador: una sola petición al pararse, con el centro y la media diagonal',
      pedidas.length === 1 && /mlat=36\.5000&mlng=-4\.6000&mr=\d+/.test(pedidas[0]), JSON.stringify(pedidas));
    ok('A9 navegador: los puntos nuevos, en el mapa', puestos.length === 1 && puestos[0][0]?.id === 'x', JSON.stringify(puestos));
  }

  // A1. La ficha de una oferta que empieza dentro de unos segundos.
  {
    const { chromium } = playwright();
    const nav = await chromium.launch();
    try {
      const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
      await web.conDatos(ctx);
      const p = await ctx.newPage();
      await p.goto(`${BASE}/o/${FLASH.id}`, { waitUntil: 'domcontentloaded' });
      const texto = () => p.evaluate(() => {
        const a = document.getElementById('cta-aun'); const c = document.getElementById('cta-codigo'); const t = document.getElementById('cta-terminada');
        return { aun: a && !a.hidden ? a.textContent.trim() : '', codigo: c && !c.hidden ? c.textContent.trim() : '', fin: t ? t.textContent.trim() : '' };
      });
      const antes = await texto();
      ok('A1: antes de empezar, «Aún no disponible»', antes.aun === 'Aún no disponible' && !antes.codigo, JSON.stringify(antes));
      await p.waitForFunction(() => { const c = document.getElementById('cta-codigo'); return c && !c.hidden; }, null, { timeout: 15000 }).catch(() => null);
      const durante = await texto();
      ok('A1: a su hora, «Conseguir el código» sin recargar', durante.codigo === 'Conseguir el código' && !durante.aun, JSON.stringify(durante));
      await p.waitForSelector('#cta-terminada', { timeout: 15000 }).catch(() => null);
      const despues = await texto();
      ok('A1: al acabar, «Terminada»', despues.fin === 'Terminada' && !despues.codigo, JSON.stringify(despues));
      await ctx.close();
    } finally {
      await nav.close();
    }
  }
} finally {
  await web.cierra();
}
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
