// Varios productos en un encargo (10-12-2026; migración 20261299500000 de la
// app): «Tu cuenta» › Hacer un encargo con «Añadir otra cosa», con la base
// simulada y Chromium, en español y en inglés, a 390×844 y 1366×1024.
//
//   1. Sin `multi` (la base de prod sin la migración): no sale «Añadir otra
//      cosa» y se encarga como antes, sin `p_more`.
//   2. Con `multi`: tras el día y la franja, «Añadir otra cosa» enseña solo lo
//      que encaja (preorder_slot_items); se añade con su opción, sale en
//      «También encargas» y en el resumen, con el total orientativo.
//   3. «Encargar» manda un solo place_preorder con `p_more`.
//   4. El encargo hecho: una línea por producto con sus opciones.
//   Sin errores ni desplazamiento de lado. Capturas en OUT= (si se da).
//
//   PW=<ruta a playwright> [OUT=<carpeta>] node tools/encargo_varios_check.mjs
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesionCuenta } from './_cuenta_simulado.mjs';

const { chromium } = playwright();
let fallos = 0;
const ok = (c, m, extra = '') => { console.log(`${c ? 'ok' : 'MAL'}: ${m}${c || !extra ? '' : `\n    ${extra}`}`); if (!c) fallos++; };

const NEG = '0b000000-0000-4000-8000-0000000e0e01';
const it = (n, name, extra = {}) => ({ id: `1e000000-0000-4000-8000-0000000e0e0${n}`, business_id: NEG, name, description: null, photo_url: null,
  price_from_cents: null, currency: 'EUR', options: [], lead_hours: 24, schedule: {}, daily_max: null, cancel_hours: 24,
  adults_only: false, status: 'active', position: n, allergens: [], allergens_none: true, ...extra });
const TARTA = it(1, 'Tarta de queso', { price_from_cents: 1800, options: [{ name: 'Tamaño', values: ['Pequeña', 'Grande'] }], daily_max: 3 });
const BANDEJA = it(2, 'Bandeja de pasteles', { price_from_cents: 1200 });
const RAMO = it(3, 'Ramo (otra franja)', { price_from_cents: 900 });
const dia = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
const ENCARGO = 'e0000000-0000-4000-8000-0000000e0e99';

const datos = (multi, enviado) => ({
  my_contact: { enabled: false },
  preorder_menu: { enabled: true, business_id: NEG, business_name: 'Obrador Sonda', time_zone: 'Europe/Madrid', contact: false,
    ...(multi ? { multi: true } : {}), items: [TARTA, BANDEJA, RAMO] },
  preorder_days: { ok: true, days: [{ day: dia, slots: [{ start: '09:00', end: '13:00' }], left: null }], time_zone: 'Europe/Madrid' },
  preorder_slot_items: { ok: true, items: [{ id: TARTA.id, left: 3 }, { id: BANDEJA.id, left: null }] },
  place_preorder: (a) => { enviado.push(a); return { ok: true, id: ENCARGO, code: 'abc', status: 'pending' }; },
  my_preorders: [{ id: ENCARGO, code: 'c0de', status: 'pending', item_id: TARTA.id, item_name: 'Tarta de queso, 2 × Bandeja de pasteles',
    quantity: 1, options: [], price_from_cents: 4200, currency: 'EUR', pickup_day: dia, slot_start: '09:00', slot_end: '13:00',
    cancel_until: new Date(Date.now() + 864e5).toISOString(), can_cancel: true, business_id: NEG, business_name: 'Obrador Sonda',
    lines: [{ item_id: TARTA.id, item_name: 'Tarta de queso', quantity: 1, options: [{ group: 'Tamaño', value: 'Grande' }], price_from_cents: 1800 },
      { item_id: BANDEJA.id, item_name: 'Bandeja de pasteles', quantity: 2, options: [], price_from_cents: 1200 }], units: 3 }],
});

const web = await webConDatos({ puerto: Number(process.env.PORT || 9076) });
const nav = await chromium.launch();
for (const lang of ['es', 'en']) {
  for (const vp of [{ width: 390, height: 844 }, { width: 1366, height: 1024 }]) {
    for (const multi of [false, true]) {
      const tag = `${lang} ${vp.width}×${vp.height}${multi ? ' multi' : ' sin multi'}`;
      const L = (es, en) => (lang === 'es' ? es : en);
      const enviado = [];
      const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
      await web.conDatos(ctx);
      await conSesionCuenta(ctx, datos(multi, enviado));
      if (lang !== 'es') {
        await ctx.addInitScript((l) => { try { localStorage.setItem('klendar_lang', l); } catch { /* */ } }, lang);
        await ctx.route('**/rest/v1/profiles*', (route) => route.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ id: 'x', display_name: 'Lucía', locale: lang, birth_date: null, avatar_url: null }) }));
      }
      const p = await ctx.newPage();
      const errores = [];
      p.on('pageerror', (e) => errores.push(e.message));
      await p.goto(`${web.BASE}/cuenta/encargar/${NEG}`, { waitUntil: 'load' });
      await p.waitForSelector(`[data-item="${TARTA.id}"]`, { timeout: 20000 });
      await p.click(`[data-item="${TARTA.id}"]`);
      await p.click('[data-op="Tamaño"][data-val="Grande"]');
      await p.click(`[data-dia="${dia}"]`);
      await p.waitForSelector('#encargar');
      const otra = p.locator('#encargoOtra');
      if (!multi) {
        ok(await otra.count() === 0, `${tag}: sin multi, no sale «Añadir otra cosa»`);
      } else {
        await otra.waitFor({ timeout: 5000 });
        ok((await otra.innerText()).includes(L('Añadir otra cosa', 'Add something else')), `${tag}: «Añadir otra cosa»`);
        await otra.click();
        ok(await p.locator(`[data-otra="${RAMO.id}"]`).count() === 0 && await p.locator(`[data-otra="${BANDEJA.id}"]`).count() === 1,
          `${tag}: solo lo que encaja en la franja`);
        await p.click(`[data-otra="${BANDEJA.id}"]`);
        await p.click('[data-oqty="1"]');
        if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}/encargo-anadir-${lang}-${vp.width}.png`, fullPage: true });
        await p.click('#otraAnadir');
        const vista = await p.locator('#view').innerText();
        ok(vista.includes(L('También encargas', 'You’re also ordering')) && vista.includes('2 × Bandeja de pasteles'), `${tag}: «También encargas»`, vista);
        ok(vista.includes('Tarta de queso, 2 × Bandeja de pasteles'), `${tag}: el resumen con todo`, vista);
        ok(/42,00|42\.00/.test(vista), `${tag}: el total orientativo (18 + 2 × 12)`, vista);
        if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}/encargo-resumen-${lang}-${vp.width}.png`, fullPage: true });
      }
      await p.click('#encargar');
      await p.waitForFunction(() => location.pathname.includes('/cuenta/encargo/'), null, { timeout: 10000 });
      const a = enviado[0] || {};
      ok(enviado.length === 1 && a.p_item === TARTA.id && a.p_options?.['Tamaño'] === 'Grande', `${tag}: un solo place_preorder`, JSON.stringify(enviado));
      if (multi) {
        ok(JSON.stringify(a.p_more) === JSON.stringify([{ item: BANDEJA.id, quantity: 2, options: {} }]), `${tag}: con p_more`, JSON.stringify(a.p_more));
        await p.waitForSelector('.enc-lineas');
        const det = await p.locator('#view').innerText();
        ok(det.includes('Tamaño: Grande') && det.includes('2 × Bandeja de pasteles'), `${tag}: el encargo, una línea por producto`, det);
        if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}/encargo-hecho-${lang}-${vp.width}.png`, fullPage: true });
      } else {
        ok(!('p_more' in a), `${tag}: sin p_more (la base de antes no lo conoce)`, JSON.stringify(a));
      }
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), `${tag}: sin desplazamiento de lado`);
      ok(errores.length === 0, `${tag}: sin errores`, errores.join(' | '));
      await ctx.close();
    }
  }
}
await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
