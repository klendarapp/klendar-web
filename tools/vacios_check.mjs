// Pantallas de editar vacías en el panel (Iván, 2-12; RUNBOOK §4zzz-vacios),
// con la sesión y el Supabase de mentira de panel_capturas: no toca dev ni
// prod.
//
//  1. «Tu ficha › Horario» sin horario: el estado vacío común (`.vacio`) con
//     «Añadir horario» y los dos atajos; nada de la cocina debajo; «Guardar»
//     en la barra fija (`.barra-guardar`), apagado y como poco a --abajo del
//     borde. Un atajo rellena la semana y enciende «Guardar», que manda
//     `update_business` con ese horario.
//  2. «Qué pedir aquí»: «Guardar» en la barra fija, apagado; al escribir, se
//     enciende.
//  3. «Días cerrados» y «Lo que se repite» vacíos: el estado vacío común con
//     su botón principal; sin «Añadir…» suelto debajo.
//
// A 390, 820, 1024×768 y 1366, en es (letra al 100 %) y de (al 150 %), sin
// nada que se salga a lo ancho. Capturas en OUT.
//
//   PW=<ruta a playwright> OUT=<carpeta> node tools/vacios_check.mjs
import { mkdirSync } from 'node:fs';
import { playwright, SUPA } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { rpcs, conSesion } from './_panel_simulado.mjs';

const { chromium } = playwright();
const OUT = process.env.OUT || 'tools/out/vacios';
mkdirSync(OUT, { recursive: true });
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO:', m); } };

const TAMANOS = [[390, 844], [820, 1180], [1024, 768], [1366, 1024]];
const web = await webConDatos({ puerto: Number(process.env.PORT || 9393) });
const nav = await chromium.launch();

/** La barra de «Guardar»: su botón, si está apagado y el aire hasta el borde. */
const barra = (p) => p.evaluate(() => {
  const b = document.querySelector('.barra-guardar button[type=submit]');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  const caja = document.querySelector('.barra-guardar').getBoundingClientRect();
  return { apagado: b.disabled, aire: innerHeight - r.bottom, pegada: innerHeight - caja.bottom };
});
const ancho = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

try {
  for (const [w, h] of TAMANOS) {
    for (const [lang, letra] of [['es', 100], ['de', 150]]) {
      const tag = `${w}×${h} · ${lang} ${letra} %`;
      const ctx = await nav.newContext({ viewport: { width: w, height: h }, locale: lang === 'de' ? 'de-DE' : 'es-ES',
        timezoneId: 'Europe/Madrid', isMobile: w < 800, hasTouch: w < 1000 });
      await web.conDatos(ctx);
      const R = { ...rpcs('owner'), business_ficha_info: { highlights: [] }, business_closures: [], business_special_days: [],
        my_business_series: [], my_offer_rules: [], business_menu: [], business_links: { links: [] }, business_private: { tax_id: '' } };
      const llamadas = [];
      await conSesion(ctx, R);
      // Después de la sesión (manda la última): el negocio sin horario y lo que se guarda.
      await ctx.route(`${SUPA}/**`, async (route) => {
        const u = new URL(route.request().url());
        if (u.pathname === '/rest/v1/businesses' && route.request().method() === 'GET') {
          const r = await route.fetch().catch(() => null);
          let body = r ? await r.json().catch(() => null) : null;
          const sin = (x) => (x && typeof x === 'object' ? { ...x, opening_hours: null, kitchen_hours: null } : x);
          body = Array.isArray(body) ? body.map(sin) : sin(body);
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
        }
        if (u.pathname.startsWith('/rest/v1/rpc/')) {
          const fn = u.pathname.slice('/rest/v1/rpc/'.length);
          if (['update_business', 'set_kitchen_hours', 'set_business_highlights'].includes(fn)) {
            llamadas.push([fn, route.request().postDataJSON()]);
            return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
          }
        }
        return route.fallback();
      });
      await ctx.addInitScript((l) => { try { localStorage.setItem('klendar_lang', l); } catch { /* */ } }, lang);
      const p = await ctx.newPage();
      const cdp = await ctx.newCDPSession(p);
      await cdp.send('Page.setFontSizes', { fontSizes: { standard: Math.round(16 * letra / 100) } });
      const errores = [];
      p.on('pageerror', (e) => { if (!/Transition was aborted/.test(e.message)) errores.push(e.message); });
      const ve = async (ruta) => {
        await p.goto(`${web.BASE}${ruta}`, { waitUntil: 'networkidle' }).catch(() => {});
        await p.waitForSelector('#view h1', { timeout: 12000 }).catch(() => {});
        await p.waitForTimeout(600);
      };
      const foto = (n) => p.screenshot({ path: `${OUT}/${n}_${w}x${h}_${lang}.png` });

      // 1. Horario.
      await ve('/panel/ficha/horario');
      ok(await p.locator('[data-horario] .vacio').count() === 1, `${tag}: horario sin el estado vacío`);
      ok(await p.locator('[data-h-anadir].btn.primary').count() === 1, `${tag}: horario sin «Añadir horario» principal`);
      ok(await p.locator('[data-h-atajo]').count() === 2, `${tag}: horario sin los dos atajos`);
      ok(await p.locator('[data-cocina-caja]').isHidden(), `${tag}: la cocina se ve sin horario`);
      let g = await barra(p);
      ok(g && g.apagado, `${tag}: horario, «Guardar» no está apagado o no está`);
      ok(g && g.aire >= 15.5, `${tag}: horario, «Guardar» a ${g?.aire} del borde`);
      // Abajo del todo aunque haya poco (no en medio): la barra, a --abajo como mucho.
      ok(g && g.pegada <= 16.5, `${tag}: horario, la barra a ${g?.pegada} del borde (en medio)`);
      ok(await ancho(p) <= 0, `${tag}: horario se sale a lo ancho`);
      await foto('horario-vacio');
      await p.locator('[data-h-atajo="todos"]').click();
      await p.waitForTimeout(200);
      ok(await p.locator('.hdia').count() === 7, `${tag}: el atajo no pinta la semana`);
      g = await barra(p);
      ok(g && !g.apagado, `${tag}: con horario, «Guardar» sigue apagado`);
      await foto('horario-lleno');
      await p.locator('.barra-guardar button').click();
      await p.waitForTimeout(800);
      const upd = llamadas.find(([fn]) => fn === 'update_business');
      ok(upd && JSON.stringify(upd[1].p_patch.opening_hours?.['3']) === '[["12:00","00:00"]]', `${tag}: no se guarda el horario del atajo (${JSON.stringify(upd)})`);

      // 2. Qué pedir aquí.
      await ve('/panel/ficha/que-pedir');
      g = await barra(p);
      ok(g && g.apagado, `${tag}: qué pedir, «Guardar» no está apagado o no está`);
      ok(g && g.aire >= 15.5 && g.pegada <= 16.5, `${tag}: qué pedir, la barra no está abajo (${JSON.stringify(g)})`);
      await p.locator('#qp [name=title]').first().fill('Croquetas');
      await p.waitForTimeout(100);
      g = await barra(p);
      ok(g && !g.apagado, `${tag}: qué pedir, al escribir no se enciende`);
      await foto('que-pedir');

      // 3. Días cerrados y Lo que se repite.
      await ve('/panel/cerrados');
      ok(await p.locator('.vacio [data-cierre="cerrar"].primary').count() === 1, `${tag}: días cerrados sin el estado vacío`);
      ok(await p.locator('#anadirCierre').count() === 0, `${tag}: días cerrados con «Añadir…» suelto`);
      ok(await ancho(p) <= 0, `${tag}: días cerrados se sale a lo ancho`);
      await foto('cerrados-vacio');
      await ve('/panel/series');
      ok(await p.locator('.vacio [data-ir-publicar].primary').count() === 1, `${tag}: lo que se repite sin el estado vacío`);
      await foto('series-vacio');

      ok(!errores.length, `${tag}: errores: ${errores.join(' | ')}`);
      await ctx.close();
      console.log('hecho:', tag);
    }
  }
} finally {
  await nav.close();
  await web.cierra();
}
console.log(fallos ? `${fallos} fallo(s)` : 'Todo bien.');
process.exit(fallos ? 1 : 0);
