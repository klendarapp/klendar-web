// Los deslizadores del panel (Iván, 30-11-2026; panel/deslizador.js), con un
// Supabase de mentira (no toca dev ni prod):
//
//  1. Cola › abrir: «Tope de personas» y «Minutos para presentarse» son
//     deslizadores con el número grande arriba; la barra va de paso en paso
//     (con el teclado, de 5 en 5 el tope) y dice «45 personas» al lector;
//     tocar el número y escribir 37 + Intro lo deja; 400 dice «Escribe un
//     número de 5 a 300.» y vuelve al de antes; «Sin tope de personas» y
//     «Sin límite de tiempo» quitan la barra y `open_queue` va con null.
//     Con una base sin la migración (sin `unlimited_people`), no se ofrecen.
//  2. «Apuntar a alguien»: el contador − / + (de 1 a 20) y `queue_add_guest`.
//  3. Otras pantallas con deslizador (aforo, bono, tarjeta de sellos,
//     publicar una oferta, momento personal): se pintan, sin errores, y la
//     de la oferta manda «Sin tope de plazas» como antes (vacío = null).
//  4. Todo a 390×844, 768×1024, 1024×768 y 1366×1024, sin desplazamiento de
//     lado; en inglés, los textos traducidos.
//
//   PW=<ruta a playwright> node tools/deslizadores_check.mjs
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { rpcs, conSesion } from './_panel_simulado.mjs';

const pw = playwright();
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO:', m); } else console.log('ok:', m); };

const CODE = 'Ab3_-Ab3_-Ab3_-A';
const llamadas = [];
const cola = (extra = {}) => ({ ok: true, can_manage: true, code: CODE, max_people: 40, call_minutes: 5, join_from_profile: false, contact: false, now: new Date().toISOString(), queue: null, ...extra });
const web = await webConDatos({ puerto: Number(process.env.PORT || 9461) });
const TAMANOS = [[390, 844], [768, 1024], [1024, 768], [1366, 1024]];

async function pagina(nav, [w, h], { base = {}, lang = 'es' } = {}) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, locale: lang === 'en' ? 'en-GB' : 'es-ES', timezoneId: 'Europe/Madrid', hasTouch: w < 1000 });
  await web.conDatos(ctx);
  const R = {
    ...rpcs('owner'),
    business_queue: cola(base),
    capacity_status: { enabled: true, max: 120, almost_pct: 70, full_pct: 95, show_public: true, can_edit: true },
    business_pass_types: { ok: true, types: [], totals: {} },
    business_stamp_cards: { ok: true, cards: [] },
    spot_give_options: { ok: true, cards: [{ id: 'c1', name: 'Cafés', reward: 'Un café' }], passes: [] },
    ...base.__rpc,
  };
  await conSesion(ctx, R);
  // Lo que se escribe: se apunta y se contesta.
  await ctx.route('**/rest/v1/rpc/open_queue', async (route) => {
    const a = route.request().postDataJSON();
    llamadas.push({ fn: 'open_queue', a });
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(cola({ ...base, unlimited_people: a.p_max_people == null, unlimited_minutes: a.p_call_minutes == null })) });
  });
  await ctx.route('**/rest/v1/rpc/queue_add_guest', async (route) => {
    llamadas.push({ fn: 'queue_add_guest', a: route.request().postDataJSON() });
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(cola(base)) });
  });
  if (lang !== 'es') await ctx.addInitScript((l) => { try { localStorage.setItem('klendar_lang', l); } catch { /* */ } }, lang);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  return { ctx, p, errores };
}

const sinLado = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const valor = (p, name) => p.$eval(`.dz-num[name=${name}]`, (e) => e.value);

try {
  const nav = await pw.chromium.launch();
  for (const tam of TAMANOS) {
    const t = `${tam[0]}×${tam[1]}`;
    // ── 1. La cola ────────────────────────────────────────────────────────
    {
      const { ctx, p, errores } = await pagina(nav, tam, { base: { unlimited_people: false, unlimited_minutes: false } });
      await p.goto(`${web.BASE}/panel/cola`);
      await p.waitForSelector('#f-cola .dz', { timeout: 15000 });
      ok(await p.$$eval('#f-cola .dz', (e) => e.length) === 2, `${t} cola: dos deslizadores`);
      ok(await valor(p, 'max') === '40' && await valor(p, 'min') === '5', `${t} cola: 40 y 5 arriba, en grande`);
      const grande = await p.$eval('.dz-num[name=max]', (e) => parseFloat(getComputedStyle(e).fontSize));
      ok(grande >= 26, `${t} cola: el número es grande (${grande} px)`);
      const barra = p.locator('.dz[data-dz] .dz-barra').first();
      await barra.focus();
      await p.keyboard.press('ArrowRight');
      ok(await valor(p, 'max') === '45', `${t} cola: con la flecha, de 40 a 45`);
      ok(await barra.getAttribute('aria-valuetext') === '45 personas', `${t} cola: el lector dice «45 personas»`);
      // Arrastrar: más a la derecha, más personas.
      const caja = await barra.boundingBox();
      await p.mouse.click(caja.x + caja.width * 0.75, caja.y + caja.height / 2);
      ok(Number(await valor(p, 'max')) > 150, `${t} cola: tocar la barra a 3/4 sube el tope (${await valor(p, 'max')})`);
      // Tocar el número y escribir.
      const num = p.locator('.dz-num[name=max]');
      await num.click();
      await num.fill('37');
      await num.press('Enter');
      ok(await valor(p, 'max') === '37', `${t} cola: escrito 37 + Intro`);
      ok(await p.$eval('.dz-num[name=max]', (e) => e.closest('.dz').querySelector('.dz-err').hidden), `${t} cola: sin error`);
      const pos = await barra.inputValue();
      ok(Number(pos) >= 6 && Number(pos) <= 7, `${t} cola: la barra se coloca en 35–40 (${pos})`);
      await num.click();
      await num.fill('400');
      await p.locator('h1').first().click();
      const err = await p.$eval('.dz-num[name=max]', (e) => e.closest('.dz').querySelector('.dz-err').textContent);
      ok(err === 'Escribe un número de 5 a 300.', `${t} cola: fuera de rango lo dice («${err}»)`);
      ok(await valor(p, 'max') === '37', `${t} cola: y vuelve al de antes`);
      // «Sin tope» y «Sin límite».
      const sines = p.locator('#f-cola .dz-sin input');
      ok(await sines.count() === 2, `${t} cola: «Sin tope de personas» y «Sin límite de tiempo»`);
      await sines.nth(0).check();
      await sines.nth(1).check();
      ok(await p.locator('#f-cola .dz-sin-valor').first().textContent() === 'Sin tope', `${t} cola: dice «Sin tope» en grande`);
      ok(!(await p.locator('#f-cola .dz-barra').first().isVisible()), `${t} cola: sin barra con «Sin tope»`);
      ok(await p.getByText('Sin límite: espera hasta que lo quites tú.').isVisible(), `${t} cola: «Sin límite: espera hasta que lo quites tú.»`);
      ok(await sinLado(p) <= 1, `${t} cola: sin desplazamiento de lado`);
      llamadas.length = 0;
      await p.locator('#f-cola button[type=submit]').click();
      await p.waitForTimeout(600);
      const ab = llamadas.find((x) => x.fn === 'open_queue');
      ok(ab && ab.a.p_max_people === null && ab.a.p_call_minutes === null, `${t} cola: open_queue con null y null (${JSON.stringify(ab?.a)})`);
      ok(!errores.length, `${t} cola: sin errores (${errores.join(' | ')})`);
      await ctx.close();
    }
    // Con números: open_queue con los números; base sin la migración: sin «Sin tope».
    {
      const { ctx, p } = await pagina(nav, tam);
      await p.goto(`${web.BASE}/panel/cola`);
      await p.waitForSelector('#f-cola .dz', { timeout: 15000 });
      ok(await p.locator('#f-cola .dz-sin').count() === 0, `${t} cola: sin la migración no se ofrece «Sin tope»`);
      llamadas.length = 0;
      await p.locator('#f-cola button[type=submit]').click();
      await p.waitForTimeout(600);
      const ab = llamadas.find((x) => x.fn === 'open_queue');
      ok(ab && ab.a.p_max_people === 40 && ab.a.p_call_minutes === 5, `${t} cola: open_queue con 40 y 5`);
      await ctx.close();
    }
    // ── 2. «Apuntar a alguien»: el contador ───────────────────────────────
    {
      const abierta = { unlimited_people: true, unlimited_minutes: true,
        queue: { id: 'q1', status: 'open', max_people: 40, call_minutes: 5, unlimited_people: true, unlimited_minutes: true, waiting: 0, served: 0, entries: [
          { id: 'e1', number: 3, status: 'called', party_size: 2, name: 'Lucía', guest: false, joined_at: new Date().toISOString(), call_deadline: null }] } };
      const { ctx, p, errores } = await pagina(nav, tam, { base: abierta });
      await p.goto(`${web.BASE}/panel/cola`);
      await p.waitForSelector('[data-cola="apuntar"]', { timeout: 15000 });
      ok(await p.getByText('Sin límite de tiempo').first().isVisible(), `${t} cola abierta: el avisado sin plazo dice «Sin límite de tiempo»`);
      await p.locator('[data-cola="apuntar"]').click();
      await p.waitForSelector('#modal .contador');
      await p.fill('#modal [name=name]', 'Grupo');
      const mas = p.locator('#modal .contador-b').nth(1);
      ok(await p.locator('#modal .contador-b').nth(0).isDisabled(), `${t} apuntar: en 1, «−» apagado`);
      await mas.click(); await mas.click();
      ok(await p.locator('#modal .contador-v').textContent() === '3 personas', `${t} apuntar: «3 personas»`);
      ok(await mas.getAttribute('aria-label') === 'Uno más', `${t} apuntar: «Uno más» para el lector`);
      ok(await sinLado(p) <= 1, `${t} apuntar: sin desplazamiento de lado`);
      llamadas.length = 0;
      await p.locator('#modal button[type=submit]').click();
      await p.waitForTimeout(600);
      const g = llamadas.find((x) => x.fn === 'queue_add_guest');
      ok(g && g.a.p_party === 3, `${t} apuntar: queue_add_guest con 3 (${JSON.stringify(g?.a)})`);
      ok(!errores.length, `${t} apuntar: sin errores (${errores.join(' | ')})`);
      await ctx.close();
    }
    // ── 3. Otras pantallas ───────────────────────────────────────────────
    for (const [ruta, cuantos] of [['aforo/ajustes', 3], ['bonos/nuevo', 1], ['sellos/nueva', 1], ['publicaciones/nueva-flash', 2], ['momento', 1]]) {
      const { ctx, p, errores } = await pagina(nav, tam);
      await p.goto(`${web.BASE}/panel/${ruta}`);
      const hay = await p.waitForSelector('.dz', { timeout: 15000, state: 'attached' }).then(() => true).catch(() => false);
      // En la oferta, «Plazas y código» va plegado: se abre.
      if (hay && ruta === 'publicaciones/nueva-flash') await p.locator('#bPlazas > summary').click();
      ok(hay, `${t} ${ruta}: se pinta con deslizador`);
      if (hay) {
        await p.waitForTimeout(400);
        const n = await p.$$eval('.dz', (e) => e.length);
        ok(n >= cuantos, `${t} ${ruta}: ${n} deslizador(es)`);
        ok(await sinLado(p) <= 1, `${t} ${ruta}: sin desplazamiento de lado`);
        if (ruta === 'publicaciones/nueva-flash') {
          const sin = p.locator('.dz:has([name=max_redemptions]) .dz-sin input');
          ok(await sin.isChecked(), `${t} oferta: de serie, «Sin tope de plazas»`);
          await sin.uncheck({ force: true });
          ok(await valor(p, 'max_redemptions') === '50', `${t} oferta: al quitarlo, 50 plazas`);
          ok(await sinLado(p) <= 1, `${t} oferta: abierto, sin desplazamiento de lado`);
        }
        if (ruta === 'momento') {
          // Desde la revisión 3-12 (A50), de serie 1 persona, no «Sin tope».
          ok(!(await p.locator('.dz:has([name=max_people]) .dz-sin input').isChecked()), `${t} momento: de serie no es «Sin tope»`);
          ok(await valor(p, 'max_people') === '1', `${t} momento: de serie, 1 persona`);
        }
      }
      ok(!errores.length, `${t} ${ruta}: sin errores (${errores.join(' | ')})`);
      await ctx.close();
    }
  }
  // ── 4. En inglés ─────────────────────────────────────────────────────────
  {
    const { ctx, p } = await pagina(nav, [390, 844], { base: { unlimited_people: false, unlimited_minutes: false }, lang: 'en' });
    await p.goto(`${web.BASE}/panel/cola`);
    await p.waitForSelector('#f-cola .dz', { timeout: 15000 });
    ok(await p.getByText('No limit on people').isVisible(), 'en: «No limit on people»');
    ok(await p.locator('.dz-ayuda').first().textContent() === 'From 5 to 300', 'en: «From 5 to 300»');
    await ctx.close();
  }
  await nav.close();
} finally {
  await web.cierra();
}
console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
