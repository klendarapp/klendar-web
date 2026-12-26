// Lo que el navegador decide mirando la dirección, igual en los ocho idiomas
// (revisión de uso, 26-12): en /ca/, /gl/, /eu/, /fr/, /de/ e /it/ no se
// recordaban los filtros ni la ciudad, «Cerca de mí» no salía sola y mandaba
// el punto en la dirección (no la celda), la ficha perdía la pestaña de la que
// venías y «Entrar» no volvía a la ficha. Y (revisión de uso 2, 26-12) en el
// buscador solo salía «Pedir un local», las visitas desde el cartel o una
// historia no se contaban al negocio, y «Escanear un QR» y el formulario de
// denuncia no reconocían sus direcciones. Con las Functions de verdad y datos
// de mentira.
//
//   PW=<ruta a playwright> [PORT=…] node tools/ocho_idiomas_uso_check.mjs
import { readFileSync } from 'node:fs';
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
// 4. Los atajos del buscador, la visita con `?ref=`, el QR y la denuncia.
{
  const cuenta = readFileSync(new URL('../assets/cuenta/cuenta.js', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../assets/cuenta/app.js', import.meta.url), 'utf8');
  const RUTA_QR = new RegExp(/const RUTA_QR = \/(.+)\/;/.exec(app)[1]);
  const deDenuncia = new Function('location', 'QUE', `${/const UUID_DENUNCIA = .+/.exec(cuenta)[0]}
    ${/async function contenidoDeUrl[\s\S]+?\n}\n/.exec(cuenta)[0].replace(/await llamar\([^)]*\)/, "{ id: 'x' }")} return contenidoDeUrl(QUE);`);
  for (const l of TODOS) {
    const ES = l === 'es';
    const pre = ES ? '' : `/${l}`;
    const t = (es, en) => (ES ? `/${es}` : `${pre}/${SLUGS[l]?.[en] || en}`);
    const c = await nav.newContext({ viewport: { width: 390, height: 800 } });
    await c.addInitScript((x) => { try { localStorage.setItem('klendar_lang', x); } catch { /* nada */ } Object.defineProperty(navigator, 'webdriver', { get: () => false }); }, l);
    const p = await c.newPage();
    await p.goto(web.BASE + t('explorar', 'explore'));
    await p.waitForFunction(() => window.KlendarGustos).catch(() => {});
    await p.evaluate(() => { const d = document.querySelector('details.hoja-lupa'); if (d) d.open = true; });
    await p.waitForSelector('.busq-atajo', { state: 'attached', timeout: 5000 }).catch(() => {});
    const atajos = await p.evaluate(() => [...document.querySelectorAll('.busq-atajo')].map((a) => a.getAttribute('href').split('?')[0]));
    ok(atajos.includes(t('partidos', 'matches')) && atajos.includes(t('grupos', 'groups')), `${l}: «Más formas de buscar» con Partidos y Grupos`, atajos.join(' '));
    for (const [ruta, tipo] of [[`${pre}/o/${O}`, 'offer'], [`${pre}/b/${PLANES[0].business_slug}`, 'business'], [`${t('coleccion', 'collection')}/con-ninos`, 'collection']]) {
      web.llamadas.length = 0;
      await p.goto(`${web.BASE}${ruta}?ref=stories`); await p.waitForTimeout(250);
      ok(web.llamadas.some((x) => x.fn === 'log_ref_visit' && x.args.p_kind === tipo), `${l}: la visita desde una historia cuenta (${tipo})`);
      ok(!/ref=/.test(p.url()), `${l}: y se quita de la dirección (${tipo})`, p.url());
    }
    await c.close();
    for (const r of [`${pre}/m/Ab3-_9Zx01Qw7Rt4`, `${t('cola', 'queue')}/Ab3-_9Zx01Qw7Rt4`, `${t('listo', 'ready')}/Ab3-_9Zx01Qw7Rt4`]) ok(RUTA_QR.test(r), `${l}: «Escanear un QR» conoce ${r}`);
    const loc = { host: 'klendar.app' };
    ok((await deDenuncia(loc, `https://klendar.app${pre}/o/${O}`))?.tipo === 'offer', `${l}: denunciar una publicación pegando su enlace`);
    ok((await deDenuncia(loc, `https://klendar.app${pre}/b/bar-sonda-madrid`))?.tipo === 'business', `${l}: denunciar un negocio pegando su enlace`);
  }
}
// La portada, en el idioma elegido en el selector y en el del correo del que
// se llega (`/?lang=fr`: «Tu cuenta se ha eliminado» y «Has cambiado tu
// correo»), que no se miraba: salía en español.
for (const l of TODOS) {
  const buena = l === 'es' ? '/' : `/${l}`;
  for (const [como, elegido, url] of [['elegido', l, '/'], ['de un correo', null, l === 'es' ? '/' : `/?lang=${l}`]]) {
    const c = await nav.newContext({ locale: 'es-ES' });
    await c.addInitScript((x) => { try { if (x) localStorage.setItem('klendar_lang', x); } catch { /* nada */ } }, elegido);
    const p = await c.newPage();
    await p.goto(web.BASE + url).catch(() => {});
    ok((await llega(p, buena)) === buena, `${l}: la portada, con el idioma ${como}`, donde(p));
    await c.close();
  }
}
await nav.close();
await web.cierra?.();
console.log(mal ? `ocho idiomas: ${bien} bien, ${mal} FALLOS` : `ocho idiomas: ${bien} bien`);
process.exit(mal ? 1 : 0);
