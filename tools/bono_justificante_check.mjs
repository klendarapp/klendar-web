// EIPD parte 2, D (decisión de Iván n.º 6, 9-12; texto T25): el bono en «Tu
// cuenta» dice «Lo vende y lo cumple {negocio}» y tiene «Descargar
// justificante», un .txt con el negocio, la compra, los usos que quedan, la
// caducidad, lo que incluye, las condiciones, cada uso y la referencia (como la
// app, `pass_receipt.dart`). Con la base simulada y Chromium, en español y en
// inglés, a 390×844 y 1366×1024, sin errores ni desplazamiento de lado.
//
//   PW=<ruta a playwright> node tools/bono_justificante_check.mjs
import { readFileSync } from 'node:fs';
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesionCuenta } from './_cuenta_simulado.mjs';

const { chromium } = playwright();
let fallos = 0;
const ok = (c, m, extra = '') => { console.log(`${c ? 'ok' : 'MAL'}: ${m}${c || !extra ? '' : `\n    ${extra}`}`); if (!c) fallos++; };

const ahora = Date.now();
const iso = (h) => new Date(ahora + h * 3600e3).toISOString();
const BONO = {
  id: 'b0000000-0000-4000-8000-0000000000b1', name: '10 cafés', business_id: '0b000000-0000-4000-8000-0000000c0e01',
  business_name: 'Bar Sonda', business_logo: null, business_slug: null, uses_left: 7, uses_total: 10, state: 'active',
  sold_at: iso(-300), expires_at: iso(2000), price_cents: 1200, currency: 'EUR', includes: 'Café solo o con leche',
  terms: 'Uno por visita', uses: [{ at: iso(-5) }, { at: iso(-50) }, { at: iso(-100) }],
};
const DATOS = { my_passes: (a) => (a.p_id ? [BONO].filter((b) => b.id === a.p_id) : [BONO]) };

const web = await webConDatos({ puerto: Number(process.env.PORT || 9074) });
const nav = await chromium.launch();
for (const lang of ['es', 'en']) {
  for (const vp of [{ width: 390, height: 844 }, { width: 1366, height: 1024 }]) {
    const tag = `${lang} ${vp.width}×${vp.height}`;
    const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid', acceptDownloads: true });
    await web.conDatos(ctx);
    await conSesionCuenta(ctx, DATOS);
    if (lang !== 'es') {
      await ctx.addInitScript((l) => { try { localStorage.setItem('klendar_lang', l); } catch { /* */ } }, lang);
      await ctx.route('**/rest/v1/profiles*', (route) => route.fulfill({ status: 200, contentType: 'application/json',
        body: JSON.stringify({ id: 'x', display_name: 'Lucía', locale: lang, birth_date: null, avatar_url: null }) }));
    }
    const p = await ctx.newPage();
    const errores = [];
    p.on('pageerror', (e) => errores.push(e.message));
    await p.goto(`${web.BASE}/cuenta/bono/${BONO.id}`, { waitUntil: 'load' });
    await p.waitForSelector('#bono-justificante', { timeout: 20000 });
    const quien = lang === 'es' ? 'Lo vende y lo cumple Bar Sonda' : 'Sold and honoured by Bar Sonda';
    ok((await p.locator('#view').innerText()).includes(quien), `${tag}: «${quien}» a la vista`);
    const boton = p.locator('#bono-justificante');
    ok((await boton.innerText()).includes(lang === 'es' ? 'Descargar justificante' : 'Download receipt'), `${tag}: el botón`);
    const [descarga] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }), boton.click()]);
    ok(/^klendar-bono-b0000000\.txt$/.test(descarga.suggestedFilename()), `${tag}: el nombre del fichero`, descarga.suggestedFilename());
    const txt = readFileSync(await descarga.path(), 'utf8');
    const esperado = lang === 'es'
      ? ['Justificante de bono · Klendar', 'Bono: 10 cafés', quien, 'Lo compraste:', '12,00', 'Usos sin gastar: 7 de 10',
        'Incluye: Café solo o con leche', 'Condiciones: Uno por visita', 'Uso 3 ·', 'Uso 1 ·', `Referencia: ${BONO.id}`, 'Justificante hecho el', 'Klendar solo lleva la cuenta de los usos']
      : ['Pass receipt · Klendar', 'Pass: 10 cafés', quien, 'Uses left: 7 of 10', 'Use 3 ·', `Reference: ${BONO.id}`, 'Receipt made on'];
    for (const e of esperado) ok(txt.includes(e), `${tag}: el justificante dice «${e}»`, txt);
    ok(!/\n\n\n/.test(txt), `${tag}: sin huecos dobles`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), `${tag}: sin desplazamiento de lado`);
    ok(errores.length === 0, `${tag}: sin errores`, errores.join(' | '));
    await ctx.close();
  }
}
await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
