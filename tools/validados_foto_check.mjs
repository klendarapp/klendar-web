// Dos cambios que pidió Iván el 30-11 (probando la 0.1.14 en su iPhone),
// iguales en la app y en la web:
//
//   A. «Tu cuenta»: tocar la foto de un amigo (su ficha) la abre en grande,
//      en el visor de las fichas (negro, la foto entera, «Cerrar»; Escape lo
//      cierra y el foco vuelve a la foto). Sin foto (la inicial), no es un
//      botón. El lector: «Ver la foto de Lucía Romero».
//   B. Panel › Validar códigos › «Últimos validados»: cada fila se toca
//      siempre (con su flecha) y abre el detalle: qué era, el código, a
//      quién, cuándo, quién lo validó, el ticket («Ya no se puede cambiar»
//      pasadas las 24 h) y «Ver la publicación» (`offer_id`).
//
// En el móvil, la tablet en vertical y la tablet apaisada. Con datos de
// mentira (_cuenta_simulado, _panel_simulado): no toca dev ni prod.
//
//   node tools/validados_foto_check.mjs
import { webConDatos } from './_web_con_datos.mjs';
import { playwright } from './_supabase_simulado.mjs';
import { conSesionCuenta } from './_cuenta_simulado.mjs';
import { conSesion, rpcs } from './_panel_simulado.mjs';

const web = await webConDatos({ puerto: 8981 });
const { chromium } = playwright();
const nav = await chromium.launch();
let fallos = 0;
const ok = (nombre, cond, extra = '') => { console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${cond || !extra ? '' : ` (${extra})`}`); if (!cond) fallos++; };
const ANCHOS = [['móvil', 390, 844], ['tablet', 820, 1180], ['tablet apaisada', 1180, 820]];
const AMIGO = 'a1a1a1a1-0000-4000-8000-00000000a111';
const FOTO = 'https://example.com/lucia.jpg';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const ahora = Date.now();
const iso = (h) => new Date(ahora + h * 3600e3).toISOString();
const OFERTA = '0ff00000-0000-4000-8000-00000000c0e2';

const amiga = (avatar) => ({ friend_plans: { friend: { id: AMIGO, name: 'Lucía Romero', avatar, since: '2026-09-20T10:00:00Z' }, plans: [], together: 0 } });

for (const [ancho, w, h] of ANCHOS) {
  // A. La ficha de un amigo con foto.
  {
    const ctx = await nav.newContext({ viewport: { width: w, height: h } });
    await conSesionCuenta(ctx, amiga(FOTO));
    await ctx.route('https://example.com/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
    const p = await ctx.newPage();
    await p.goto(`${web.BASE}/cuenta/amigos/${AMIGO}`);
    await p.waitForSelector('.ficha-amigo');
    const boton = p.locator('.ficha-amigo button.foto-persona');
    ok(`A ${ancho}: la foto es un botón «Ver la foto de Lucía Romero»`, (await boton.count()) === 1
      && (await boton.getAttribute('aria-label')) === 'Ver la foto de Lucía Romero');
    await boton.click();
    const visor = p.locator('dialog.visor[open]');
    await visor.waitFor({ timeout: 3000 }).catch(() => {});
    ok(`A ${ancho}: abre el visor con la foto`, (await visor.count()) === 1
      && (await visor.locator('img.visor-foto').getAttribute('src')) === FOTO);
    const caja = await visor.locator('img.visor-foto').boundingBox();
    // (Menos la barra de desplazamiento del ordenador, como el visor de las
    // fichas; en el móvil no ocupa sitio.)
    ok(`A ${ancho}: a pantalla completa`, !!caja && caja.width >= w - 20 && Math.round(caja.height) === h, JSON.stringify(caja));
    ok(`A ${ancho}: el foco en «Cerrar»`, await p.evaluate(() => document.activeElement?.classList.contains('visor-cerrar')));
    await p.keyboard.press('Escape');
    await p.waitForTimeout(150);
    ok(`A ${ancho}: Escape lo cierra y el foco vuelve a la foto`, (await p.locator('dialog.visor').count()) === 0
      && await p.evaluate(() => document.activeElement?.classList.contains('foto-persona')));
    await boton.click();
    await p.locator('dialog.visor .visor-cerrar').click();
    ok(`A ${ancho}: «Cerrar» lo cierra`, (await p.locator('dialog.visor').count()) === 0);
    await ctx.close();
  }
  // B. «Últimos validados»: cada fila abre su detalle.
  {
    const ctx = await nav.newContext({ viewport: { width: w, height: h } });
    await conSesion(ctx, {
      ...rpcs('owner'),
      business_recent_validations: [
        { at: iso(-0.5), title: 'Café + tostada', kind: 'flash_offer', code: 'abc123def456', seats: 1, person: 'Pablo R.', by: 'Iván', ticket_until: iso(23.5), currency: 'EUR', offer_id: OFERTA },
        { at: iso(-72), title: 'Cata de vermús', kind: 'future_event', code: 'zz98yy76xx11', seats: 3, person: 'Lucía M.', by: 'Laura', ticket_cents: 1250, has_ticket: true, currency: 'EUR', offer_id: OFERTA },
        { at: iso(-96), title: 'Un café gratis', kind: 'stamp_reward', detail: 'Cafés', code: 'f6e5d4c3b2a1', seats: 1, person: 'Marta G.' },
      ],
    });
    const p = await ctx.newPage();
    await p.goto(`${web.BASE}/panel/validar`);
    await p.waitForSelector('#recent tr[data-i]');
    ok(`B ${ancho}: cada fila con su flecha`, (await p.locator('#recent tr.fila-toca [data-detalle]').count()) === 3);
    // La de hace tres días (antes no respondía): un toque en la fila.
    await p.locator('#recent tr[data-i="1"] td').first().click();
    const modal = p.locator('#modal[open]');
    await modal.waitFor({ timeout: 3000 }).catch(() => {});
    const texto = (await modal.count()) ? await modal.innerText() : '';
    ok(`B ${ancho}: abre el detalle`, /Cata de vermús/.test(texto) && /ZZ98 YY76 XX11/.test(texto) && /Lucía M\./.test(texto), texto.slice(0, 200));
    ok(`B ${ancho}: quién lo validó y el ticket`, /Validado por/.test(texto) && /Laura/.test(texto) && /12,50/.test(texto));
    ok(`B ${ancho}: pasadas las 24 h, «Ya no se puede cambiar»`, /Ya no se puede cambiar/.test(texto) && !/Añadir ticket/.test(texto));
    ok(`B ${ancho}: «Ver la publicación»`, (await modal.locator(`a[href="/o/${OFERTA}"]`).count()) === 1);
    await modal.locator('button[type=submit]').click();
    await p.waitForTimeout(100);
    // La de hace un rato: el ticket se apunta desde el detalle (con la flecha,
    // como con el teclado).
    await p.locator('#recent tr[data-i="0"] [data-detalle]').click();
    await modal.waitFor({ timeout: 3000 }).catch(() => {});
    ok(`B ${ancho}: con 24 h, «Sin apuntar» y «Añadir ticket»`, /Sin apuntar/.test(await modal.innerText()) && (await modal.locator('[data-det-ticket]').count()) === 1);
    await modal.locator('[data-det-ticket]').click();
    ok(`B ${ancho}: la caja del ticket, ahí mismo`, (await modal.locator('.ticket-in').count()) === 1);
    await modal.locator('button[type=submit]').click();
    await p.waitForTimeout(100);
    // Un premio de sellos: ni ticket ni publicación.
    await p.locator('#recent tr[data-i="2"] td').first().click();
    await modal.waitFor({ timeout: 3000 }).catch(() => {});
    const sellos = await modal.innerText();
    ok(`B ${ancho}: un premio de sellos, sin ticket ni «Ver la publicación»`, /Tarjeta de sellos/.test(sellos) && !/Importe del ticket/.test(sellos) && !/Ver la publicación/.test(sellos));
    await ctx.close();
  }
}

// A. Sin foto: la inicial, sin botón.
{
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 } });
  await conSesionCuenta(ctx, amiga(null));
  const p = await ctx.newPage();
  await p.goto(`${web.BASE}/cuenta/amigos/${AMIGO}`);
  await p.waitForSelector('.ficha-amigo');
  ok('A sin foto: la inicial, sin botón', (await p.locator('.ficha-amigo .foto-persona').count()) === 0
    && (await p.locator('.ficha-amigo .av-amigo').innerText()).trim() === 'L');
  await ctx.close();
}

await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s).` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
