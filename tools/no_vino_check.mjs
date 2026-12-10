// EIPD parte 2, E (PA-18; decisión de Iván n.º 7, 9-12): «Reservas a las que
// no fuiste» en «Tu cuenta» (/cuenta/no-fui), como la app
// (`no_shows_screen.dart`): cuántas lleva, la regla, «No puedes reservar hasta
// el …» y «Sí fui: pedir que lo revisen». Apagado (`no_show_rule`) o sin la
// migración, la pantalla vacía. Con la base simulada y Chromium, en español y
// en inglés, a 390×844 y 1366×1024, sin errores ni desplazamiento de lado.
// También, en el código: el error al reservar, el de la lista de espera, la
// dirección de los avisos y la bandeja del admin.
//
//   PW=<ruta a playwright> node tools/no_vino_check.mjs
import { readFileSync } from 'node:fs';
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesionCuenta } from './_cuenta_simulado.mjs';

const { chromium } = playwright();
let fallos = 0;
const ok = (c, m, extra = '') => { console.log(`${c ? 'ok' : 'MAL'}: ${m}${c || !extra ? '' : `\n    ${extra}`}`); if (!c) fallos++; };
const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// En el código.
const app = lee('assets/cuenta/app.js');
const cuenta = lee('assets/cuenta/cuenta.js');
ok(/no_show_blocked: '/.test(app), 'el error de la base tiene su frase (también para la lista de espera)');
ok(/e\.clave === 'no_show_blocked' && e\.datos\?\.until/.test(app) && /href="\/cuenta\/no-fui"/.test(app), 'al reservar bloqueado: la fecha y «Ver cuáles»');
ok(/\^\\\/my-redemptions\\\/no-shows/.test(cuenta) && cuenta.indexOf('my-redemptions\\/no-shows') < cuenta.indexOf("my-redemptions\\?offer="), 'los avisos de la app (/my-redemptions/no-shows) abren /cuenta/no-fui');
ok(/rpc\('admin_no_show_reviews'/.test(lee('admin/bandeja.js')) && /admin_decide_no_show/.test(lee('admin/bandeja.js')), 'la bandeja del admin: listar, quitar y mantener');
ok(/case 'no_show_review'/.test(lee('admin/admin.js')), 'lo urgente del admin: «No vino» de más de 48 h');

const ahora = Date.now();
const iso = (d) => new Date(ahora + d * 86400e3).toISOString();
const item = (id, review, note = null) => ({ id, at: iso(-10), offer_id: 'o', offer_title: `Concierto ${id}`, business_name: 'Sala Sonda', review, decision_note: note, counts: !review || review === 'kept' });
const CASOS = {
  tres: { enabled: true, count: 3, limit: 4, days: 60, block_days: 30, until: null, items: [item('a0000000-0000-4000-8000-000000000001', null), item('a0000000-0000-4000-8000-000000000002', 'pending'), item('a0000000-0000-4000-8000-000000000003', 'kept', 'El negocio confirma.')] },
  bloqueo: { enabled: true, count: 0, limit: 4, days: 60, block_days: 30, until: '2027-01-09T12:00:00Z', items: [item('a0000000-0000-4000-8000-000000000001', null)] },
  apagado: { enabled: false },
};

const web = await webConDatos({ puerto: Number(process.env.PORT || 9075) });
const nav = await chromium.launch();
for (const lang of ['es', 'en']) {
  for (const vp of [{ width: 390, height: 844 }, { width: 1366, height: 1024 }]) {
    for (const [caso, datos] of Object.entries(CASOS)) {
      const tag = `${lang} ${vp.width}×${vp.height} ${caso}`;
      const pedidos = [];
      const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
      await web.conDatos(ctx);
      await conSesionCuenta(ctx, {
        my_no_shows: () => datos,
        ask_no_show_review: (a) => { pedidos.push(a); return { ok: true }; },
      });
      if (lang !== 'es') {
        await ctx.addInitScript((l) => { try { localStorage.setItem('klendar_lang', l); } catch { /* */ } }, lang);
        await ctx.route('**/rest/v1/profiles*', (route) => route.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ id: 'x', display_name: 'Lucía', locale: lang, birth_date: null, avatar_url: null }) }));
      }
      const p = await ctx.newPage();
      const errores = [];
      p.on('pageerror', (e) => errores.push(e.message));
      await p.goto(`${web.BASE}/cuenta/no-fui`, { waitUntil: 'load' });
      const titulo = lang === 'es' ? 'Reservas a las que no fuiste' : 'Bookings you missed';
      await p.waitForFunction((t) => document.querySelector('#view h1')?.textContent.includes(t), titulo, { timeout: 20000 });
      const texto = await p.locator('#view').innerText();
      const pide = lang === 'es' ? 'Sí fui: pedir que lo revisen' : 'I did go: ask for a review';
      if (caso === 'apagado') {
        ok(texto.includes(lang === 'es' ? 'No hay ninguna.' : 'There aren’t any.'), `${tag}: vacía`, texto);
        ok(!texto.includes(pide), `${tag}: sin «Sí fui»`);
      } else if (caso === 'tres') {
        ok(texto.includes(lang === 'es' ? 'Llevas 3 de 4 en los últimos 60 días.' : '3 of 4 in the last 60 days.'), `${tag}: cuántas lleva`, texto);
        ok(texto.includes(lang === 'es' ? 'Con 4 «No vino» en 60 días, no puedes reservar durante 30 días.' : 'With 4 no-shows in 60 days, you can’t book for 30 days.'), `${tag}: la regla`, texto);
        ok(texto.includes(lang === 'es' ? 'En revisión: no cuenta mientras tanto.' : 'Under review: it doesn’t count meanwhile.'), `${tag}: la pedida, en revisión`);
        ok(texto.includes(lang === 'es' ? 'Revisado: sigue contando. El negocio confirma.' : 'Reviewed: it still counts. El negocio confirma.'), `${tag}: la mantenida, con la nota`);
        ok((await p.locator('.no-fui-pide').count()) === 1, `${tag}: «Sí fui» solo en la que no se ha pedido`);
        await p.locator('.no-fui-pide summary').click();
        await p.locator('.no-fui-pide textarea').fill('Fui con mi hermana');
        await p.locator('.no-fui-pide button[type=submit]').click();
        await p.waitForFunction(() => document.querySelector('.toast, #toast')?.textContent?.length > 0, null, { timeout: 5000 }).catch(() => {});
        ok(pedidos.length === 1 && pedidos[0].p_redemption === 'a0000000-0000-4000-8000-000000000001' && pedidos[0].p_note === 'Fui con mi hermana', `${tag}: pide la revisión con la nota`, JSON.stringify(pedidos));
      } else {
        ok(texto.includes(lang === 'es' ? 'No puedes reservar hasta el 9 de enero.' : 'You can’t book until 9 January.'), `${tag}: hasta cuándo`, texto);
        ok(!texto.includes(lang === 'es' ? 'Llevas' : ' of 4 in the last'), `${tag}: bloqueada, sin la cuenta`);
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
