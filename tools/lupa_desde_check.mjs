// La lupa y ✨ de la cabecera, desde cualquier página: su hoja queda abierta
// también con una ciudad guardada o con la ubicación ya permitida (al llegar,
// Explorar y Descubre se vuelven a pedir con ellas y la hoja se perdía, 21-12).
//
//   PW=<ruta a playwright> node tools/lupa_desde_check.mjs
let fallos = 0;
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
const { chromium } = playwright();
const web = await webConDatos({ puerto: 8997 });
const B = web.BASE;
const nav = await chromium.launch();
async function caso(nombre, { guarda, geo, desde, movil, boton = 'buscar' }) {
  const ctx = await nav.newContext({ locale: 'es-ES', viewport: movil ? { width: 390, height: 844 } : { width: 1280, height: 800 }, ...(geo ? { geolocation: { latitude: 36.72, longitude: -4.42 }, permissions: ['geolocation'] } : {}) });
  await ctx.addInitScript(() => { try { localStorage.setItem('klendar.edad', 'x'); } catch (e) {} });
  const p = await ctx.newPage();
  if (guarda) { await p.goto(B + guarda, { waitUntil: 'load' }); await p.waitForTimeout(500); }
  await p.goto(B + desde, { waitUntil: 'load' }); await p.waitForTimeout(geo ? 2500 : 700);
  const antes = p.url().replace(B, '');
  await p.locator(`header.top [data-abre-hoja="${boton}"]`).click({ force: true });
  const mira = () => p.evaluate((b) => { const h = document.querySelector('details#' + b); return h ? h.open : 'sin hoja'; }, boton).catch(() => 'navegando');
  await p.waitForTimeout(1200); const a = await mira(); 
  await p.waitForTimeout(3000); const b = await mira();
  console.log(`${nombre} | ${antes} -> ${p.url().replace(B, '')} | abierta 1,2 s: ${a} | 4 s: ${b}`);
  if (a !== true || b !== true) { fallos++; console.log('  FALLA'); }
  await ctx.close();
}
const c = [];
const G = { guarda: '/explorar?ciudad=malaga' };
for (const desde of ['/descubre', '/explorar', '/como-funciona', '/partidos', '/']) c.push(['limpio', { desde }], ['ciudad guardada', { ...G, desde }]);
for (const desde of ['/descubre', '/explorar', '/como-funciona']) c.push(['ubicacion permitida', { geo: true, desde }]);
c.push(['movil, ciudad guardada', { ...G, desde: '/como-funciona', movil: true }]);
c.push(['ingles, ciudad guardada', { guarda: '/en/explore?city=malaga', desde: '/en/how-it-works' }]);
c.push(['catalan, ciudad guardada', { guarda: '/ca/explora?city=malaga', desde: '/ca/com-funciona' }]);
c.push(['selecciones, ubicacion permitida', { geo: true, desde: '/como-funciona', boton: 'selecciones' }]);
for (let k = 0; k < c.length; k += 4) await Promise.all(c.slice(k, k + 4).map((x) => caso(...x)));
await nav.close(); await (web.cierra || web.close || web.para || (() => {}))(); console.log(fallos ? `${fallos} fallos.` : 'Todo bien.');
process.exit(fallos ? 1 : 0);
