// «Ya tengo entrada» en «Tu cuenta» (assets/cuenta/entrada.js; RUNBOOK
// §4zzz-entrada de la app), como la app (`external_ticket_screen.dart`):
// /cuenta/entrada/<id> con su QR en grande, «Añadir a Google Wallet» (si el
// servidor lo tiene), «Quitar» y añadir otra (subir un PDF); vacía con la
// función encendida, «no se pueden guardar» apagada o sin la migración; en
// Planes, «Tienes entrada» en la tarjeta. Con la base simulada y Chromium, en
// español y en inglés, a 390×844 y 1366×1024, sin errores ni desplazamiento
// de lado. También, en el código: el aviso de la app (`/tickets/<id>`) abre
// la pantalla, y la ficha pública lleva «Ya tengo entrada» oculto.
//
//   PW=<ruta a playwright> node tools/entrada_check.mjs
import { readFileSync } from 'node:fs';
import { playwright, SUPA } from './_supabase_simulado.mjs';
import { webConDatos, PLANES } from './_web_con_datos.mjs';
import { conSesionCuenta } from './_cuenta_simulado.mjs';

const { chromium } = playwright();
let fallos = 0;
const ok = (c, m, extra = '') => { console.log(`${c ? 'ok' : 'MAL'}: ${m}${c || !extra ? '' : `\n    ${extra}`}`); if (!c) fallos++; };
const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// En el código.
const cuenta = lee('assets/cuenta/cuenta.js');
const app = lee('assets/cuenta/app.js');
const views = lee('functions/_lib/views.js');
const amigos = lee('assets/amigos.js');
ok(/\\\/tickets\\\/\(\[0-9a-f-\]\{36\}\)/.test(cuenta) && /\/cuenta\/entrada\/\$\{m\[1\]\}/.test(cuenta), 'el aviso «Tu entrada se borra en 3 días» (/tickets/<id>) abre /cuenta/entrada/<id>');
ok(/'escanear', 'entrada'[,\]]/.test(app) && /'reclamar', 'entrada'\]\)/.test(app), 'la pantalla tiene esqueleto y pide un id entero');
ok(/id="ya-entrada" hidden/.test(views) && /entradas && !listaCerrada/.test(views), 'la ficha pública: «Ya tengo entrada» oculto, solo con entradas fuera');
ok(/function miEntrada\(sb\)/.test(amigos) && /my_external_tickets/.test(amigos) && /external_tickets/.test(amigos), 'amigos.js lo enseña con sesión (encendida o con una tuya)');
ok(/entrada\.js\?v=/.test(lee('cuenta.html')), 'cuenta.html carga entrada.js');

const eventos = PLANES.filter((o) => o.kind === 'future_event' && !o.imported);
const EV = eventos[0];
const ahora = Date.now();
const iso = (d) => new Date(ahora + d * 86400e3).toISOString();
const ticket = (id, extra = {}) => ({
  id, offer_id: EV.id, kind: 'qr', qr_text: 'TICKET-1234-ABCD', file_path: null, file_name: null, file_mime: null,
  created_at: iso(-1), purged_at: null, delete_at: iso(32), offer_title: EV.title, business_id: EV.business_id,
  business_name: EV.business_name, event_at: iso(2), ends_at: iso(2.2), external_url: 'https://example.com/entradas', ...extra,
});
const DETALLE = { ...EV, kind: 'future_event', external_url: 'https://example.com/entradas', event_at: iso(2), event_end_at: iso(2.2), reservations_enabled: false };
const CASOS = {
  con: { on: true, tickets: [ticket('e0000000-0000-4000-8000-000000000001')] },
  vacia: { on: true, tickets: [] },
  apagado: { on: false, tickets: [] },
  sinMigracion: { on: false, tickets: null },
};

const web = await webConDatos({ puerto: Number(process.env.PORT || 9077) });
const nav = await chromium.launch();
for (const lang of ['es', 'en']) {
  for (const vp of [{ width: 390, height: 844 }, { width: 1366, height: 1024 }]) {
    for (const [caso, datos] of Object.entries(CASOS)) {
      const tag = `${lang} ${vp.width}×${vp.height} ${caso}`;
      const quitadas = [];
      const altas = [];
      const subidas = [];
      const ctx = await nav.newContext({ viewport: vp, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
      await web.conDatos(ctx);
      await conSesionCuenta(ctx, {
        // Sin código de Klendar para ese evento: guardado y con un código
        // vivo, Planes lo enseña una vez, con el código (A-153, C46).
        my_redemptions: () => [],
        offer_detail: () => [DETALLE],
        ...(datos.tickets ? { my_external_tickets: () => datos.tickets } : {}),
        remove_external_ticket: (a) => { quitadas.push(a.p_id); return true; },
        add_external_ticket: (a) => { altas.push(a); return { id: 'e0000000-0000-4000-8000-000000000009', saved: true }; },
      });
      // Lo que no es una función: la configuración, el Storage y wallet-pass.
      await ctx.route(`${SUPA}/**`, async (route) => {
        const p = new URL(route.request().url()).pathname;
        const json = (b, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });
        if (p === '/rest/v1/rpc/my_external_tickets' && !datos.tickets) {
          return json({ code: 'PGRST202', message: 'Could not find the function public.my_external_tickets' }, 404);
        }
        if (p === '/rest/v1/app_config') return json(datos.on ? [{ value: { enabled: true } }] : []);
        if (p === '/functions/v1/wallet-pass') return json({ ok: true, configured: true, google: true, apple: false });
        if (p.startsWith('/storage/v1/object/external-tickets/')) {
          subidas.push(p);
          return json({ Key: p.replace('/storage/v1/object/', ''), Id: 'x' });
        }
        return route.fallback();
      });
      if (lang !== 'es') {
        await ctx.addInitScript((l) => { try { localStorage.setItem('klendar_lang', l); } catch { /* */ } }, lang);
        await ctx.route('**/rest/v1/profiles*', (route) => route.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ id: 'x', display_name: 'Lucía', locale: lang, birth_date: null, avatar_url: null }) }));
      }
      const p = await ctx.newPage();
      const errores = [];
      p.on('pageerror', (e) => errores.push(e.message));
      await p.goto(`${web.BASE}/cuenta/entrada/${EV.id}`, { waitUntil: 'load' });
      await p.waitForFunction(() => document.querySelector('#view h1')?.textContent.trim().length > 0, null, { timeout: 20000 });
      // La comprobación del monedero llega un instante después.
      await p.waitForTimeout(300);
      const texto = await p.locator('#view').innerText();
      const E = (es, en) => (lang === 'es' ? es : en);
      if (caso === 'con') {
        ok(texto.includes(EV.title), `${tag}: el título del evento`, texto);
        ok(texto.includes(E('Tienes entrada', 'You have a ticket')), `${tag}: «Tienes entrada»`, texto);
        ok((await p.locator('.entrada-qr svg').count()) === 1, `${tag}: el QR en grande`);
        ok(texto.includes(E('Añadir a Google Wallet', 'Add to Google Wallet')), `${tag}: «Añadir a Google Wallet»`, texto);
        ok(texto.includes(E('Añadir otra entrada', 'Add another ticket')), `${tag}: añadir otra`);
        ok(texto.includes(E('Klendar no comprueba la entrada', 'Klendar doesn’t check the ticket')), `${tag}: Klendar no la valida`);
        // Quitar, con su confirmación.
        await p.locator('[data-quita]').click();
        await p.locator('dialog.dialogo button[value=si]').click();
        await p.waitForFunction(() => document.querySelector('.toast, #toast')?.textContent?.length > 0, null, { timeout: 5000 }).catch(() => {});
        ok(quitadas.length === 1 && quitadas[0] === 'e0000000-0000-4000-8000-000000000001', `${tag}: quita la que se pide`, JSON.stringify(quitadas));
      } else if (caso === 'vacia') {
        ok(texto.includes(E('¿Compraste la entrada fuera de Klendar?', 'Bought your ticket outside Klendar?')), `${tag}: qué es`, texto);
        ok((await p.locator('#entrada-escanea').count()) === 1 && (await p.locator('#entrada-sube').count()) === 1, `${tag}: escanear y subir`);
        // Un PDF: se sube al Storage y se guarda como `pdf`.
        await p.locator('#entrada-sube').setInputFiles({ name: 'entrada.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%prueba\n') });
        await p.waitForFunction(() => document.querySelector('.toast, #toast')?.textContent?.length > 0, null, { timeout: 8000 }).catch(() => {});
        ok(subidas.length === 1 && /external-tickets\/0e7717e0-0000-4000-8000-0000000c0e22\/[0-9a-f-]{36}\.pdf$/.test(subidas[0]), `${tag}: sube el PDF a su carpeta`, JSON.stringify(subidas));
        ok(altas.length === 1 && altas[0].p_kind === 'pdf' && altas[0].p_offer === EV.id && altas[0].p_name === 'entrada.pdf', `${tag}: lo guarda como PDF`, JSON.stringify(altas));
      } else {
        ok(texto.includes(E('Ahora mismo no se pueden guardar entradas.', 'Tickets can’t be saved right now.')), `${tag}: no se pueden guardar`, texto);
        ok((await p.locator('#entrada-escanea, #entrada-sube').count()) === 0, `${tag}: sin escanear ni subir`);
      }
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), `${tag}: sin desplazamiento de lado`);
      ok(errores.length === 0, `${tag}: sin errores`, errores.join(' | '));
      // En Planes: la tarjeta del evento dice «Tienes entrada».
      if (caso === 'con' && vp.width === 390) {
        await p.goto(`${web.BASE}/cuenta/planes`, { waitUntil: 'load' });
        await p.waitForFunction(() => document.querySelector('a.ocard[data-o]'), null, { timeout: 20000 }).catch(() => {});
        await p.waitForFunction((id) => document.querySelector(`a.ocard[data-o="${id}"] .tag-entrada`), EV.id, { timeout: 8000 }).catch(() => {});
        const etiqueta = await p.locator(`a.ocard[data-o="${EV.id}"] .tag-entrada`).first().textContent().catch(() => '');
        ok(etiqueta === E('Tienes entrada', 'You have a ticket'), `${tag}: en Planes, «Tienes entrada»`, etiqueta);
        const href = await p.locator(`a.ocard[data-o="${EV.id}"]`).first().getAttribute('href').catch(() => '');
        ok(href === `/cuenta/entrada/${EV.id}`, `${tag}: la tarjeta abre la entrada`, href);
      }
      await ctx.close();
    }
  }
}
await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
