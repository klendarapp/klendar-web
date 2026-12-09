// Edad 18 en todo (Iván, 9-12-2026; RUNBOOK de la app §4zzz-edad18): Klendar
// es solo para mayores de 18. Antes esta prueba miraba el contenido +18 sin
// cuenta (la línea «Hay N resultados solo para mayores de 18», «Soy menor»,
// la ficha +18); eso ya no existe. Ahora, en la web local y solo leyendo:
//  1. Sin contestar, «¿Tienes 18 años o más?» una vez (`[data-edad]`), y
//     todo se ve: lo que era +18 (Sala Eco y sus planes) también, porque la
//     web pide siempre como mayor (`x-klendar-18: 1`).
//  2. «Tengo 18 años o más»: cookie `klendar_18=1`, la línea se va y no
//     vuelve (tampoco en Sitios ni en la ficha).
//  3. «No»: «Klendar es para mayores de 18» tapa la página, con la ayuda y
//     los textos legales; sigue al recargar; «¿Te has equivocado?» pide la
//     fecha entera: con 17 años lo dice y no entra; con 18 o más, entra.
//  4. La ficha de lo que era +18, entera (sin «Solo para mayores de 18»).
//  5. «Una ciudad» con «Más cerca»: ordena desde su centro, sin pedir nada;
//     «Más cerca» sin posición ni ciudad: lo dice y ofrece la ubicación.
//  6. Sin errores en la consola.
//
// Con sus propios datos (tools/_web_con_datos.mjs): en Madrid hay un sitio
// que era +18 (Sala Eco) con dos planes que lo eran. Como en la base de
// antes, aquí `public_explore`, `public_places` y `offer_detail` solo los
// dan con la cabecera `x-klendar-18: 1`: si la web dejara de mandarla
// (prod aún sin la migración 20261298700000_edad18_base), se notaría.
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/mayores_check.mjs
import { playwright } from './_supabase_simulado.mjs';
import { DATOS, webConDatos } from './_web_con_datos.mjs';

const { chromium, webkit } = playwright();
const metros = (a, b, c, d) => {
  const r = Math.PI / 180;
  const x = Math.sin(((c - a) * r) / 2);
  const y = Math.sin(((d - b) * r) / 2);
  return 12742000 * Math.asin(Math.sqrt(x * x + Math.cos(a * r) * Math.cos(c * r) * y * y));
};
const plano = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Lo que era +18 solo sale con la cabecera de «18 o más». */
const ve18 = (req) => req?.headers?.['x-klendar-18'] === '1';
/** En la zona pedida: un punto y su radio, una ciudad o, sin nada, todo. */
const enZona = (x, a) => (a.p_lat != null && a.p_lng != null
  ? metros(Number(a.p_lat), Number(a.p_lng), x.lat, x.lng) <= (Number(a.p_filters?.radius_m || a.p_radius_m) || 25000)
  : a.p_city ? plano(x.city) === plano(a.p_city) || plano(x.city_id) === plano(a.p_city) : true);
const pagina = (l, a) => {
  const d = Number(a.p_offset) || 0;
  return { items: l.slice(d, d + (Number(a.p_limit) || 24)), total: l.length };
};
const web = await webConDatos({
  puerto: Number(process.env.PORT || 9010),
  rpc: {
    public_explore: (a, req) => pagina(DATOS.PLANES.filter((o) => o.status !== 'deleted' && enZona(o, a)
      && (!a.p_kind || o.kind === a.p_kind) && (ve18(req) || !o.adults_only)), a),
    public_places: (a, req) => pagina(DATOS.NEGOCIOS.filter((b) => enZona(b, a) && (ve18(req) || !b.adults_only))
      .map((b) => ({ ...b, distance_m: a.p_lat != null ? Math.round(metros(Number(a.p_lat), Number(a.p_lng), b.lat, b.lng)) : null })), a),
    offer_detail: (a, req) => {
      const o = DATOS.PLANES.find((x) => x.id === a.p_id);
      return o && (ve18(req) || !o.adults_only) ? [{ ...o }] : [];
    },
  },
});
const BASE = web.BASE;
// Lo que era +18 (el concierto de esta noche en Sala Eco).
const OFERTA18 = DATOS.PLANES.find((o) => o.adults_only && o.status === 'active');
// Las capturas, en tools/out/ (git las ignora).
const OUT = process.env.OUT || 'tools/out';
(await import('node:fs')).mkdirSync(OUT, { recursive: true });
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLA:', m); } else console.log('ok:', m); };
const totalDe = (page) => page.evaluate(async () => {
  const u = new URL(location.href); u.searchParams.set('contar', '1');
  return Number((await (await fetch(u)).json()).total) || 0;
}).catch(() => 0);
const galleta = async (ctx) => (await ctx.cookies()).find((c) => c.name === 'klendar_18')?.value;
const hace = (anios, dias = 0) => {
  const d = new Date(); d.setFullYear(d.getFullYear() - anios); d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
};

for (const [nombre, tipo] of [['chromium', chromium], ['webkit', webkit]]) {
  const nav = await tipo.launch();
  for (const [forma, vp] of [['movil', { width: 375, height: 812 }], ['escritorio', { width: 1280, height: 900 }]]) {
    const t = `[${nombre} ${forma}]`;
    const nuevo = async () => {
      const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES' });
      const page = await ctx.newPage();
      const errores = [];
      const deFuera = (x) => /mapbox|webgl|tile|Failed to load resource|^Error$|Load failed/i.test(x);
      page.on('console', (m) => { if (m.type() === 'error' && !deFuera(m.text())) errores.push(m.text()); });
      return { ctx, page, errores };
    };

    // 1–2. Sin contestar y «Tengo 18 años o más».
    {
      const { ctx, page, errores } = await nuevo();
      await page.goto(`${BASE}/explorar?ciudad=Madrid&vista=lista`);
      const aviso = page.locator('[data-edad]');
      await aviso.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
      ok(await aviso.isVisible() && /¿Tienes 18 años o más\?/.test(await aviso.innerText()) && !/solo para mayores/.test(await aviso.innerText()),
        `${t} sin contestar: «¿Tienes 18 años o más?»`);
      const todos = DATOS.PLANES.filter((o) => o.status !== 'deleted' && enZona(o, { p_city: 'Madrid' })).length;
      const antes = await totalDe(page);
      ok(antes === todos, `${t} sin contestar ya se ve todo, también lo que era +18 (${antes} de ${todos})`);
      await page.screenshot({ path: `${OUT}/mayores-pregunta-${nombre}-${forma}.png` });
      await page.locator('[data-edad-si]').click();
      ok(!(await aviso.isVisible()) && await galleta(ctx) === '1', `${t} «18 o más»: la línea se va y se guarda`);
      await page.reload();
      ok(!(await page.locator('[data-edad]').isVisible()) && (await totalDe(page)) === antes, `${t} «18 o más»: no vuelve y sale lo mismo`);
      await page.goto(`${BASE}/explorar?que=sitios&ciudad=Madrid`);
      ok(!(await page.locator('[data-edad]').isVisible()), `${t} «18 o más»: tampoco en Sitios`);
      if (OFERTA18) {
        await page.goto(`${BASE}/o/${OFERTA18.id}`);
        ok(!(await page.locator('[data-edad]').isVisible()) && (await page.locator('h1').first().innerText()).includes(OFERTA18.title.slice(0, 10)),
          `${t} «18 o más»: la ficha de lo que era +18, entera`);
      }
      ok(errores.length === 0, `${t} sin errores en la consola (${errores.slice(0, 3).join(' | ')})`);
      await ctx.close();
    }

    // 3. «No»: «Klendar es para mayores de 18».
    {
      const { ctx, page, errores } = await nuevo();
      await page.goto(`${BASE}/explorar?ciudad=Madrid&vista=lista`);
      await page.locator('[data-edad]').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
      await page.locator('[data-edad-no]').click();
      const fuera = page.locator('[data-edad-fuera]');
      const enlaces = await fuera.locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
      ok(await fuera.isVisible() && /Klendar es para mayores de 18/.test(await fuera.innerText()) && /Cuando los cumplas, aquí te esperamos/.test(await fuera.innerText()),
        `${t} «No»: «Klendar es para mayores de 18»`);
      ok(['/preguntas', '/terminos', '/privacidad', '/aviso-legal'].every((h) => enlaces.includes(h)), `${t} «No»: la ayuda y los textos legales (${enlaces.join(' ')})`);
      ok(await galleta(ctx) === '0' && !(await page.locator('[data-edad]').isVisible()), `${t} «No»: se guarda y la pregunta se va`);
      await page.screenshot({ path: `${OUT}/mayores-fuera-${nombre}-${forma}.png` });
      await page.reload();
      ok(await page.locator('[data-edad-fuera]').isVisible(), `${t} «No»: sigue al recargar`);
      if (OFERTA18) {
        await page.goto(`${BASE}/o/${OFERTA18.id}`);
        ok(await page.locator('[data-edad-fuera]').isVisible(), `${t} «No»: también en una ficha`);
      }
      // Los textos legales se leen (son estáticos: no preguntan).
      await page.goto(`${BASE}/terminos`);
      ok(!(await page.locator('[data-edad-fuera]').isVisible()), `${t} «No»: los términos se leen`);
      // Vuelta con goto y no goBack: WebKit en Windows se cae al restaurar del historial.
      await page.goto(`${BASE}/explorar?ciudad=Madrid&vista=lista`);
      await page.locator('[data-edad-error]').click();
      const fecha = page.locator('[data-edad-fecha] input[type=date]');
      ok(await fecha.isVisible(), `${t} «¿Te has equivocado?»: pide la fecha de nacimiento`);
      await fecha.fill(hace(18, 1));
      await page.locator('[data-edad-fecha] [type=submit]').click();
      ok(await page.locator('[data-edad-joven]').isVisible() && await page.locator('[data-edad-fuera]').isVisible() && await galleta(ctx) === '0',
        `${t} con 17 años (cumple mañana): no entra y lo dice`);
      await fecha.fill(hace(18));
      await page.locator('[data-edad-fecha] [type=submit]').click();
      ok(!(await page.locator('[data-edad-fuera]').isVisible()) && await galleta(ctx) === '1', `${t} con 18 años justos: entra`);
      ok(errores.length === 0, `${t} «No»: sin errores en la consola (${errores.slice(0, 3).join(' | ')})`);
      await ctx.close();
    }

    // 4. La ficha de lo que era +18, sin contestar: entera.
    if (OFERTA18) {
      const { ctx, page } = await nuevo();
      await page.goto(`${BASE}/o/${OFERTA18.id}`);
      ok(!(await page.locator('[data-solo-mayores]').count()) && !/Solo para mayores de 18/.test(await page.locator('main').innerText()),
        `${t} la ficha de lo que era +18, sin «Solo para mayores de 18»`);
      await ctx.close();
    }

    // 5. «Más cerca» (en la lista: el orden de ☰ es de la lista).
    {
      const { ctx, page } = await nuevo();
      await ctx.addCookies([{ name: 'klendar_18', value: '1', url: BASE }]);
      await page.goto(`${BASE}/explorar?ciudad=Madrid&orden=cerca&vista=lista`);
      ok(!(await page.locator('[data-cerca-falta]').count()) && await page.locator('#filtros input[name=orden][value=cerca]').isChecked(), `${t} «Más cerca» con una ciudad: desde su centro, sin pedir nada`);
      await page.goto(`${BASE}/explorar?orden=cerca&vista=lista`);
      ok(await page.locator('[data-cerca-falta]').isVisible(), `${t} «Más cerca» sin dónde: lo dice y ofrece la ubicación`);
      await page.screenshot({ path: `${OUT}/mayores-cerca-${nombre}-${forma}.png` });
      await ctx.close();
    }
  }
  await nav.close();
}
await web.cierra();
console.log(fallos ? `${fallos} FALLAN` : 'todo bien');
process.exit(fallos ? 1 : 0);
