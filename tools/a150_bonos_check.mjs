// A-150 (B14, 15-12): en un bono de «Tu cuenta», con dos o más en uso,
// «‹ Bono 2 de 3 ›» con los puntos, flechas con su nombre (anterior y
// siguiente) y deslizar de lado sobre el bono para pasar al otro, como «Tu
// código» y como la app (`PassSwitcher`). Con uno solo, o en uno gastado, sin
// nada. Base simulada y Chromium, en español y en inglés, a 390×844, sin
// errores ni desplazamiento de lado.
//
//   PW=<ruta a playwright> node tools/a150_bonos_check.mjs
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesionCuenta } from './_cuenta_simulado.mjs';

const { chromium } = playwright();
let fallos = 0;
const ok = (c, m, extra = '') => { console.log(`${c ? 'ok' : 'MAL'}: ${m}${c || !extra ? '' : `\n    ${extra}`}`); if (!c) fallos++; };

const ahora = Date.now();
const iso = (h) => new Date(ahora + h * 3600e3).toISOString();
const bono = (n, extra = {}) => ({
  id: `b0000000-0000-4000-8000-0000000000b${n}`, name: `${n * 5} cafés`, business_id: '0b000000-0000-4000-8000-0000000c0e01',
  business_name: 'Bar Sonda', business_logo: null, business_slug: null, uses_left: 3, uses_total: 10, state: 'active',
  sold_at: iso(-300), expires_at: iso(2000), price_cents: 1200, currency: 'EUR', includes: null, terms: null, uses: [], ...extra,
});
const ACTIVOS = [bono(1), bono(2), bono(3)];
const GASTADO = bono(4, { state: 'used_up', uses_left: 0 });

const web = await webConDatos({ puerto: Number(process.env.PORT || 9075) });
const nav = await chromium.launch();
const abre = async (lang, lista, id) => {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  await conSesionCuenta(ctx, { my_passes: (a) => (a.p_id ? lista.filter((b) => b.id === a.p_id)
    : a.p_part === 'active' ? lista.filter((b) => b.state === 'active') : lista) });
  if (lang !== 'es') {
    await ctx.addInitScript((l) => { try { localStorage.setItem('klendar_lang', l); } catch { /* */ } }, lang);
    await ctx.route('**/rest/v1/profiles*', (route) => route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify({ id: 'x', display_name: 'Lucía', locale: lang, birth_date: null, avatar_url: null }) }));
  }
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${web.BASE}/cuenta/bono/${id}`, { waitUntil: 'load' });
  await p.waitForSelector('#bono-justificante', { timeout: 20000 });
  return { ctx, p, errores };
};

for (const lang of ['es', 'en']) {
  const E = (es, en) => (lang === 'es' ? es : en);
  {
    const { ctx, p, errores } = await abre(lang, [...ACTIVOS, GASTADO], ACTIVOS[1].id);
    await p.waitForSelector('.codigo-nav', { timeout: 10000 }).catch(() => {});
    const txt = await p.locator('.codigo-nav').innerText().catch(() => '');
    ok(txt.includes(E('Bono 2 de 3', 'Pass 2 of 3')), `${lang}: «${E('Bono 2 de 3', 'Pass 2 of 3')}» (sin el gastado)`, txt);
    ok(await p.locator('.codigo-nav .puntos i').count() === 3 && await p.locator('.codigo-nav .puntos i.si').count() === 1, `${lang}: tres puntos, uno marcado`);
    ok(await p.locator(`.codigo-nav [aria-label="${E('Bono anterior', 'Previous pass')}"]`).count() === 1
      && await p.locator(`.codigo-nav [aria-label="${E('Bono siguiente', 'Next pass')}"]`).count() === 1, `${lang}: flechas con nombre`);
    await p.click(`.codigo-nav [aria-label="${E('Bono siguiente', 'Next pass')}"]`);
    await p.waitForFunction((id) => location.pathname.includes(id), ACTIVOS[2].id, { timeout: 10000 }).catch(() => {});
    ok(p.url().includes(ACTIVOS[2].id), `${lang}: «siguiente» lleva al tercero`, p.url());
    await p.waitForFunction(() => /3/.test(document.querySelector('.codigo-nav b')?.textContent || '')
      && /3 (de|of) 3/.test(document.querySelector('.codigo-nav b')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
    ok(await p.locator('.codigo-nav [aria-disabled="true"]').count() === 1, `${lang}: en el último, «siguiente» apagado`);
    // Deslizar hacia la derecha: al anterior.
    const caja = await p.locator('.bono-caja').boundingBox();
    const y = caja.y + Math.min(40, caja.height / 2);
    await p.mouse.move(caja.x + 20, y);
    await p.mouse.down();
    await p.mouse.move(caja.x + caja.width - 20, y, { steps: 8 });
    await p.mouse.up();
    await p.waitForFunction((id) => location.pathname.includes(id), ACTIVOS[1].id, { timeout: 10000 }).catch(() => {});
    ok(p.url().includes(ACTIVOS[1].id), `${lang}: deslizar lleva al anterior`, p.url());
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), `${lang}: sin desplazamiento de lado`);
    ok(errores.length === 0, `${lang}: sin errores`, errores.join(' | '));
    await ctx.close();
  }
  for (const [nombre, lista, id] of [['con uno solo', [ACTIVOS[0]], ACTIVOS[0].id], ['en uno gastado', [...ACTIVOS, GASTADO], GASTADO.id]]) {
    const { ctx, p, errores } = await abre(lang, lista, id);
    await p.waitForTimeout(800);
    ok(await p.locator('.codigo-nav').count() === 0, `${lang}: ${nombre}, sin «Bono n de m»`);
    ok(errores.length === 0, `${lang}: ${nombre}, sin errores`, errores.join(' | '));
    await ctx.close();
  }
}
await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
