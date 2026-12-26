// Lo que el navegador decide mirando la dirección, igual en los ocho idiomas
// (revisión de uso, 26-12): en /ca/, /gl/, /eu/, /fr/, /de/ e /it/ no se
// recordaban los filtros ni la ciudad, «Cerca de mí» no salía sola y mandaba
// el punto en la dirección (no la celda), la ficha perdía la pestaña de la que
// venías y «Entrar» no volvía a la ficha. Con las Functions de verdad y datos
// de mentira.
//
//   PW=<ruta a playwright> [PORT=…] node tools/ocho_idiomas_uso_check.mjs
import { playwright } from './_supabase_simulado.mjs';
import { PLANES, webConDatos } from './_web_con_datos.mjs';
import { SLUGS, TODOS } from '../functions/_lib/idioma.js';

let bien = 0; let mal = 0;
const ok = (c, m, extra = '') => { if (c) bien += 1; else { mal += 1; console.log('FALLO:', m, extra); } };
const web = await webConDatos({ puerto: Number(process.env.PORT || 9483), rpc: {} });
const nav = await playwright().chromium.launch();
const O = PLANES[0].id;
const AQUI = { latitude: 36.7213, longitude: -4.4214 };
const donde = (p) => { const u = new URL(p.url()); return decodeURIComponent(u.pathname + u.search); };
/** Espera a que la dirección sea esa (los saltos son de la propia página). */
const llega = async (p, fin) => { for (let i = 0; i < 40 && donde(p) !== fin; i += 1) await p.waitForTimeout(100); return donde(p); };

for (const l of TODOS) {
  const ES = l === 'es';
  const pre = ES ? '' : `/${l}`;
  const [descubre, explorar] = ES ? ['/descubre', '/explorar'] : ['discover', 'explore'].map((k) => `${pre}/${SLUGS[l]?.[k] || k}`);
  const cuando = ES ? 'cuando=finde' : 'when=weekend';
  const abre = async (mas = {}) => {
    const c = await nav.newContext({ viewport: { width: 390, height: 800 }, ...mas });
    await c.addInitScript((x) => { try { localStorage.setItem('klendar_lang', x); } catch { /* nada */ } }, l);
    const p = await c.newPage();
    const conPunto = [];
    p.on('request', (r) => { const u = new URL(r.url()); if (u.origin === web.BASE && u.searchParams.has('lat')) conPunto.push(u.pathname + u.search); });
    return { c, p, conPunto };
  };

  // 1. Los filtros se recuerdan entre Explorar y Descubre.
  {
    const { c, p } = await abre();
    await p.goto(`${web.BASE}${explorar}?${cuando}`);
    for (const r of [explorar, descubre]) {
      await p.goto(web.BASE + r);
      ok(await llega(p, `${r}?${cuando}`) === `${r}?${cuando}`, `${l}: ${r} con lo último elegido`, donde(p));
    }
    // 2. Una ficha, con la pestaña de la que vienes, y «Entrar» vuelve a ella.
    await p.goto(web.BASE + explorar); await p.waitForTimeout(300);
    const ficha = `${pre}/o/${O}`;
    await p.goto(web.BASE + ficha); await p.waitForTimeout(300);
    const d = await p.evaluate(() => ({
      tab: document.querySelector('[data-tab][aria-current="page"]')?.dataset.tab || '',
      vuelta: window.KL_YO?.vueltaDe(location.pathname),
    }));
    ok(d.tab === 'explorar', `${l}: la ficha, con la pestaña de la que vienes`, d.tab);
    ok(d.vuelta === `web:${ficha}`, `${l}: «Entrar» recuerda la ficha`, d.vuelta);
    const amigo = `${pre}/${ES ? 'amigo' : 'friend'}/ABC123`;
    ok(await p.evaluate((r) => window.KL_YO?.vueltaDe(r), amigo) === 'cuenta:amigo/ABC123', `${l}: «Entrar» desde el enlace de un amigo`);
    await c.close();
  }
  // 3. «Cerca de mí»: la celda, nunca el punto; y sola con el permiso dado.
  {
    const { c, p, conPunto } = await abre({ geolocation: AQUI, permissions: ['geolocation'] });
    const celda = `${ES ? 'celda' : 'cell'}=eysbg`;
    await p.goto(web.BASE + explorar);
    ok(await llega(p, `${explorar}?${celda}`) === `${explorar}?${celda}`, `${l}: «Cerca de mí» sola`, donde(p));
    await p.goto(`${web.BASE}${explorar}?${ES ? 'ciudad' : 'city'}=Sevilla`); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('[data-cerca]').click());
    ok(await llega(p, `${explorar}?${celda}`) === `${explorar}?${celda}`, `${l}: «Cerca de mí» al pulsar`, donde(p));
    ok(!conPunto.length, `${l}: el punto no sale del navegador`, conPunto.join(' '));
    await c.close();
  }
}
await nav.close();
await web.cierra?.();
console.log(mal ? `ocho idiomas: ${bien} bien, ${mal} FALLOS` : `ocho idiomas: ${bien} bien`);
process.exit(mal ? 1 : 0);
