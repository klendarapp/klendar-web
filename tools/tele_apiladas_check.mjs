// «Klendar en la tele» (/tv) con el mando pulsado y con la página tapada: nunca
// hay más de dos pantallas a la vez (la que se ve y la que entra o sale) y
// siempre hay una a la vista. La tele está encendida horas en un local: antes
// se apilaban cientos (una por pulsación, 131 MB) hasta que paraba el mando o
// volvía a verse la página. Supabase, simulado.
//
//   SUPABASE_BLOQUEADO=1 PORT=8788 node tools/serve_dev.mjs &
//   BASE=http://localhost:8788 PW=<ruta a playwright> node tools/tele_apiladas_check.mjs
import { playwright, servidorSeguro } from './_supabase_simulado.mjs';

const { chromium, webkit } = playwright();
const BASE = process.env.BASE || 'http://localhost:8788';
await servidorSeguro(BASE);
let bien = 0; let mal = 0;
const ok = (c, que) => { if (c) bien++; else { mal++; console.log('  FALLA ', que); } };
const enHoras = (h) => new Date(Date.now() + h * 3600e3).toISOString();

const foto = (i) => `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><rect width="1920" height="1080" fill="hsl(${i * 67 % 360} 60% 60%)"/></svg>`;
const PLANTILLAS = ['glass', 'photo', 'poster', 'bold', 'minimal'];
const FEED = () => ({
  ok: true, now: new Date().toISOString(), screen: { name: 'Barra', seconds: 60 },
  business: { id: 'b1', slug: 'cafe-marea', name: 'Café Marea', time_zone: 'Europe/Madrid', visible: true },
  offers: PLANTILLAS.map((template, i) => ({
    id: 'o' + i, title: 'Publicación ' + i, kind: 'flash_offer', status: 'active', redeem_start_at: enHoras(-1), redeem_end_at: enHoras(5), ends_at: enHoras(5),
    images: [`https://fotos.ejemplo.test/${i}.svg`], style: { template }, price_cents: 900, currency: 'EUR', time_zone: 'Europe/Madrid',
  })),
});

async function abre(nav, { quieto = false, fotoMs = 0 } = {}) {
  const ctx = await nav.newContext({ viewport: { width: 960, height: 540 }, reducedMotion: quieto ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(() => {
    localStorage.setItem('klendar.tv.llave', 'llave-de-prueba');
    // Página tapada: sin fotogramas.
    const raf = window.requestAnimationFrame.bind(window);
    window.__tapada = false;
    window.requestAnimationFrame = (f) => (window.__tapada ? 0 : raf(f));
    Object.defineProperty(document, 'hidden', { get: () => window.__tapada });
    Object.defineProperty(document, 'visibilityState', { get: () => (window.__tapada ? 'hidden' : 'visible') });
    // El máximo se mira en cada cambio, no cada tanto: así no se escapa ninguno.
    window.__max = 0; window.__sinVista = 0;
    const mira = () => {
      const n = document.querySelectorAll('#escena .pase').length;
      window.__max = Math.max(window.__max, n);
      if (window.__empezada && !document.querySelector('#escena .pase.visible')) window.__sinVista++;
    };
    document.addEventListener('DOMContentLoaded', () => new MutationObserver(mira).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] }));
  });
  await ctx.route('**/rest/v1/rpc/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(FEED()) }));
  await ctx.route('https://fotos.ejemplo.test/**', async (r) => {
    if (fotoMs) await new Promise((x) => setTimeout(x, fotoMs));
    await r.fulfill({ status: 200, contentType: 'image/svg+xml', body: foto(parseInt(new URL(r.request().url()).pathname.slice(1), 10)) }).catch(() => {});
  });
  const p = await ctx.newPage();
  p.errores = [];
  p.on('pageerror', (e) => p.errores.push(String(e)));
  p.on('crash', () => p.errores.push('se ha caído la página'));
  await p.goto(`${BASE}/tv`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#escena .pase.visible');
  await p.waitForTimeout(fotoMs + 600);
  await p.evaluate(() => { window.__empezada = true; window.__max = 0; });
  return p;
}
/** El mando: teclas seguidas cada [ms]. */
const pulsa = (p, veces, ms, tecla = 'ArrowRight') => p.evaluate(async ([n, espera, k]) => {
  for (let i = 0; i < n; i++) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    if (espera) await new Promise((r) => setTimeout(r, espera));
  }
}, [veces, ms, tecla]);
const mira = (p) => p.evaluate(() => {
  const v = document.querySelector('#escena .pase.visible');
  return {
    max: window.__max, sinVista: window.__sinVista, ahora: document.querySelectorAll('#escena .pase').length,
    titulo: v?.querySelector('.titulo')?.textContent, opacidad: v ? Number(getComputedStyle(v).opacity) : 0,
    actual: window.KlendarTele.estado().actual,
  };
});
async function cuenta(p, que) {
  let e = await mira(p);
  ok(e.max <= 2, `${que}: como mucho dos pantallas a la vez (${e.max})`);
  await p.waitForTimeout(2400);
  e = await mira(p);
  ok(e.ahora === 1, `${que}: al parar queda una (${e.ahora})`);
  ok(e.titulo === 'Publicación ' + e.actual.replace(/\D/g, '') && e.opacidad === 1, `${que}: se ve la última pedida (${e.actual}, «${e.titulo}», ${e.opacidad})`);
  ok(e.sinVista === 0, `${que}: siempre hay una a la vista (${e.sinVista} veces sin ninguna)`);
  await p.evaluate(() => { window.__max = 0; window.__sinVista = 0; });
  ok(p.errores.length === 0, `${que}: sin errores (${p.errores[0]})`);
}
/** Lo más oscuro que se ve en medio de la pantalla durante [ms]. */
async function masOscuro(p, haz) {
  const min = await p.evaluate(() => {
    const v = [...document.querySelectorAll('#escena .pase')];
    return v.length;
  });
  let negro = 255;
  const t = haz();
  for (let i = 0; i < 14; i++) {
    const png = await p.screenshot({ clip: { x: 900, y: 40, width: 8, height: 8 } });
    const luz = await p.evaluate(async (b64) => {
      const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
      const c = document.createElement('canvas'); c.width = c.height = 8;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      const d = x.getImageData(4, 4, 1, 1).data; return Math.max(d[0], d[1], d[2]);
    }, png.toString('base64'));
    negro = Math.min(negro, luz);
  }
  await t;
  return min ? negro : 0;
}

for (const [motor, tipo] of [['Chromium', chromium], ['WebKit', webkit]]) {
  if (!tipo) continue;
  let nav;
  try { nav = await tipo.launch(); } catch { console.log(`  (${motor} no está instalado)`); continue; }
  for (const op of [{}, { quieto: true }, { fotoMs: 300 }]) {
    const que = `${motor}${op.quieto ? ', reducir movimiento' : ''}${op.fotoMs ? ', fotos lentas' : ''}`;
    const p = await abre(nav, op);
    await pulsa(p, 60, 0);
    await cuenta(p, `${que}, 60 pulsaciones de golpe`);
    await pulsa(p, 40, 33);
    await cuenta(p, `${que}, mando pulsado`);
    await pulsa(p, 8, 500, 'ArrowLeft');
    await cuenta(p, `${que}, a medio fundir`);
    // Tapada: otra ventana o la entrada de vídeo cambiada.
    await p.evaluate(() => { window.__tapada = true; document.dispatchEvent(new Event('visibilitychange')); });
    await pulsa(p, 40, 60);
    await cuenta(p, `${que}, página tapada`);
    await p.evaluate(() => { window.__tapada = false; document.dispatchEvent(new Event('visibilitychange')); });
    await pulsa(p, 1, 0);
    await cuenta(p, `${que}, al volver`);
    await p.context().close();
  }
  // Sin negro entre pantallas, también a medio fundir.
  const p = await abre(nav);
  const quieta = await masOscuro(p, async () => {});
  const luz = await masOscuro(p, () => pulsa(p, 6, 350));
  ok(luz > quieta * 0.45, `${motor}: sin negro al pasar deprisa (${luz} de ${quieta})`);
  await p.context().close();
  await nav.close();
}
console.log(`tele_apiladas_check: ${bien} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
