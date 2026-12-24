// Los avisos que flotan (Iván, 24-12): «¿Tienes 18 años o más?» es lo primero
// que se contesta y nada la tapa; la franja del idioma («Read in English») y
// el aviso del sello de la visita salen después y nunca encima de las
// pestañas, del botón principal de la ficha ni uno encima de otro.
//
//   PW=<playwright> node tools/avisos_flotantes_check.mjs   (unos 60 s)
//
// Chromium y WebKit, móvil y escritorio, con un navegador nuevo en otro idioma
// que la página: como una persona (la pregunta tapa la página) y como un robot
// (la tarjeta de abajo), con ratón, teclado y lo que ve un lector de pantalla.
// Web local con datos de mentira.
import { webConDatos, DATOS } from './_web_con_datos.mjs';
import { playwright } from './_supabase_simulado.mjs';

const { chromium, webkit, devices } = await playwright();
const TOKEN = 'AbCdEfGh12345678';
const web = await webConDatos({ puerto: 8977, rpc: { visit_qr_info: () => ({ ok: true, visit_cards: [{ name: 'Cafés' }] }) } });
const plan = DATOS.PLANES.find((o) => o.kind !== 'future_event') || DATOS.PLANES[0];
const neg = DATOS.NEGOCIOS[0];
let bien = 0;
const fallos = [];
const ok = (v, m, extra = '') => { if (v) { bien++; if (process.env.VER) console.log(`ok   ${m}`); } else { fallos.push(`${m}${extra ? ` (${extra})` : ''}`); console.log(`MAL: ${m}${extra ? ` (${extra})` : ''}`); } };

const NAVS = { chromium, webkit };
const TAMANOS = {
  movil: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  escritorio: { viewport: { width: 1280, height: 800 } },
};
const UA = {
  chromium: { movil: devices['Pixel 7'].userAgent, escritorio: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' },
  webkit: { movil: devices['iPhone 14'].userAgent, escritorio: devices['Desktop Safari'].userAgent },
};
const visible = (p, s) => p.locator(s).first().isVisible();
// Lo que se toca de verdad en el centro y en las esquinas de cada botón de `sel` es ese botón.
const tapados = (p, sel) => p.evaluate((s) => {
  const mal = [];
  for (const b of document.querySelectorAll(s)) {
    const r = b.getBoundingClientRect();
    if (!r.width || getComputedStyle(b).visibility === 'hidden') continue;
    for (const [x, y] of [[0.5, 0.5], [0.1, 0.3], [0.9, 0.3], [0.1, 0.7], [0.9, 0.7]]) {
      const e = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
      if (!e || !(b === e || b.contains(e) || e.contains(b))) { mal.push(`${b.textContent.trim().slice(0, 30)} ← ${e ? e.className || e.tagName : 'fuera de la pantalla'}`); break; }
    }
  }
  return mal;
}, sel);
// Dos avisos o barras de abajo no se pisan.
const pisan = (p) => p.evaluate(() => {
  const cajas = [...document.querySelectorAll('.idioma-sugerencia, .visita, .barra-accion, .tabbar, .sin-red')]
    .map((e) => [e.className, e.getBoundingClientRect(), getComputedStyle(e)]).filter(([, r, s]) => r.height && s.display !== 'none' && s.visibility !== 'hidden');
  const mal = [];
  for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) {
    const [a, b] = [cajas[i][1], cajas[j][1]];
    if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) mal.push(`${cajas[i][0]} y ${cajas[j][0]}`);
  }
  for (const [c, r] of cajas) if (r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.top < 0) mal.push(`${c} se sale`);
  return mal;
});
const enPregunta = (p) => p.evaluate(() => !!document.activeElement?.closest('[data-edad]'));

for (const [nav, tipo] of Object.entries(NAVS)) {
  const b = await tipo.launch();
  for (const [tam, opciones] of Object.entries(TAMANOS)) {
    const abre = async ({ persona = true, idioma = 'en-US', galleta = false } = {}) => {
      const ctx = await b.newContext({ ...opciones, locale: idioma, userAgent: UA[nav][tam] });
      await web.conDatos(ctx);
      if (persona) await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); });
      if (galleta) await ctx.addCookies([{ name: 'klendar_18', value: '1', url: web.BASE }]);
      const p = await ctx.newPage();
      return { ctx, p };
    };
    const va = async (p, ruta) => { await p.goto(web.BASE + ruta, { waitUntil: 'load' }); await p.waitForFunction(() => window.KL_AVISOS); await p.waitForTimeout(600); };
    const t = `${nav}/${tam}`;

    // 1. Una persona, en la ficha, con el navegador en otro idioma y desde el QR del local.
    {
      const { ctx, p } = await abre();
      await va(p, `/b/${neg.slug}?visita=${TOKEN}`);
      ok(await visible(p, '[data-edad]'), `${t} ficha: sale la pregunta de edad`);
      ok(!(await p.locator('.idioma-sugerencia').count()) && !(await visible(p, '.visita').catch(() => false)), `${t} ficha: con la pregunta, ni el idioma ni el sello`);
      const puntos = await p.evaluate(() => {
        const q = document.querySelector('[data-edad]');
        const mal = [];
        for (let x = 0.05; x < 1; x += 0.15) for (let y = 0.02; y < 1; y += 0.07) { const e = document.elementFromPoint(innerWidth * x, innerHeight * y); if (!e || !q.contains(e)) mal.push(e ? e.className || e.tagName : '-'); }
        return [...new Set(mal)];
      });
      ok(!puntos.length, `${t} ficha: nada asoma por encima de la pregunta`, puntos.join(', '));
      const a11y = await p.evaluate(() => {
        const q = document.querySelector('[data-edad]');
        // Un aviso que llega tarde tampoco se alcanza por detrás.
        const tarde = document.createElement('div'); tarde.innerHTML = '<button>tarde</button>'; tarde.id = 'tarde'; document.body.append(tarde);
        return new Promise((r) => setTimeout(() => r({
          rol: q.getAttribute('role'), modal: q.getAttribute('aria-modal'),
          nombre: document.getElementById(q.getAttribute('aria-labelledby'))?.textContent, desc: document.getElementById(q.getAttribute('aria-describedby'))?.textContent,
          sueltos: [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex="0"]')].filter((e) => !q.contains(e) && !e.closest('[inert], [hidden]') && e.getClientRects().length).map((e) => e.outerHTML.slice(0, 60)),
        }), 50));
      });
      ok(a11y.rol === 'dialog' && a11y.modal === 'true' && a11y.nombre && a11y.desc, `${t} ficha: diálogo con su nombre y su explicación`, JSON.stringify(a11y).slice(0, 160));
      ok(!a11y.sueltos.length, `${t} ficha: detrás no se alcanza nada (tabulador y lector)`, a11y.sueltos.slice(0, 3).join(' · '));
      let dentro = await enPregunta(p);
      ok(dentro, `${t} ficha: el foco empieza en la pregunta`);
      const vistos = new Set();
      for (let i = 0; i < 5; i++) { await p.keyboard.press('Tab'); vistos.add(await p.evaluate(() => { const e = document.activeElement; return e.closest('[data-edad]') ? 'dentro' : e === document.body || e === document.documentElement ? 'navegador' : e.outerHTML.slice(0, 60); })); }
      ok([...vistos].every((x) => x === 'dentro' || x === 'navegador'), `${t} ficha: con el tabulador no se sale de la pregunta`, [...vistos].join(' · '));
      await p.evaluate(() => document.getElementById('tarde').remove());

      // Se contesta con el teclado: entonces salen los avisos, uno encima de otro sin pisarse.
      await p.focus('[data-edad-si]');
      await p.keyboard.press('Enter');
      await p.waitForSelector('.idioma-sugerencia', { timeout: 5000 }).catch(() => {});
      await p.waitForSelector('.visita', { timeout: 5000 }).catch(() => {});
      await p.waitForTimeout(200);
      ok(!(await visible(p, '[data-edad]')) && await visible(p, '.idioma-sugerencia') && await visible(p, '.visita'), `${t} ficha: contestada, salen el idioma y el sello`);
      ok(await p.evaluate(() => !document.querySelector('[inert]') && document.activeElement?.id === 'contenido'), `${t} ficha: la página vuelve entera y el foco va a su principio`);
      let m = await pisan(p);
      ok(!m.length, `${t} ficha: los avisos no se pisan`, m.join(', '));
      await p.evaluate(() => scrollTo(0, 1400));
      await p.waitForTimeout(350);
      m = await pisan(p);
      ok(!m.length, `${t} ficha: tampoco con el botón principal abajo`, m.join(', '));
      m = await tapados(p, '.barra-accion:not([hidden]) .pill, .tabbar a, .idioma-sugerencia a, .idioma-sugerencia button, .visita a, .visita button');
      ok(!m.length, `${t} ficha: todos los botones de abajo se pueden tocar`, m.join(', '));
      await ctx.setOffline(true);
      await p.evaluate(() => { if (navigator.onLine) { Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true }); } dispatchEvent(new Event('offline')); });
      await p.waitForTimeout(400);
      m = await pisan(p);
      ok(await visible(p, '.sin-red') && !m.length, `${t} ficha: ni con la franja sin red`, m.join(', '));
      await ctx.setOffline(false);
      await p.evaluate(() => { Object.defineProperty(navigator, 'onLine', { get: () => true, configurable: true }); dispatchEvent(new Event('online')); });
      // Al final de la página, el pie se ve entero por encima de los avisos.
      await p.locator('.visita .v-x').click();
      await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await p.waitForTimeout(350);
      ok(await p.evaluate(() => { const l = [...document.querySelectorAll('footer a')].filter((a) => a.getClientRects().length).pop(); return !l || l.getBoundingClientRect().bottom <= document.querySelector('.idioma-sugerencia').getBoundingClientRect().top; }), `${t} ficha: el último enlace del pie, por encima del aviso`);
      await p.locator('.idioma-sugerencia button').click();
      ok(!(await p.locator('.idioma-sugerencia').count()), `${t} ficha: el aviso del idioma se cierra`);
      await va(p, `/o/${plan.id}`);
      ok(!(await visible(p, '[data-edad]')) && !(await p.locator('.idioma-sugerencia').count()), `${t}: ni la pregunta ni el idioma vuelven en la siguiente página`);
      await ctx.close();
    }
    // 2. «Soy menor»: ningún aviso; con la fecha corregida, entra y sale el del idioma.
    {
      const { ctx, p } = await abre({ idioma: 'fr-FR' });
      await va(p, `/eu/o/${plan.id}`);
      await p.locator('[data-edad-no]').click();
      await p.waitForTimeout(200);
      ok(await visible(p, '[data-edad-fuera]') && !(await p.locator('.idioma-sugerencia').count()), `${t} /eu/o «No»: solo «Klendar es para mayores de 18»`);
      await p.locator('[data-edad-error]').click();
      await p.locator('[data-edad-fecha] input').fill('1990-05-20');
      await p.locator('[data-edad-fecha] [type=submit]').click();
      await p.waitForTimeout(200);
      ok(!(await visible(p, '[data-edad-fuera]')) && /français/.test(await p.locator('.idioma-sugerencia').innerText().catch(() => '')), `${t} /eu/o: con su fecha entra, y entonces el idioma`);
      await ctx.close();
    }
    // 3. Un robot (o una vista previa): la tarjeta de abajo, encima de todo.
    for (const ruta of [`/o/${plan.id}`, '/explorar', '/descubre']) {
      const { ctx, p } = await abre({ persona: false });
      await va(p, ruta);
      ok(await visible(p, '[data-edad]') && !(await p.locator('.idioma-sugerencia').count()), `${t} ${ruta} (robot): la pregunta, sin el idioma`);
      let m = await tapados(p, '[data-edad] button');
      ok(!m.length, `${t} ${ruta} (robot): los dos botones se pueden tocar`, m.join(', '));
      await p.locator('[data-edad-si]').click();
      await p.waitForTimeout(300);
      ok(await visible(p, '.idioma-sugerencia'), `${t} ${ruta} (robot): después, el idioma`);
      m = await pisan(p);
      ok(!m.length, `${t} ${ruta}: el idioma no pisa nada`, m.join(', '));
      if (ruta === '/descubre') {
        m = await p.evaluate(() => { const s = document.querySelector('.idioma-sugerencia').getBoundingClientRect(); const c = [...document.querySelectorAll('.tj-panel a, .tj-panel button')].filter((e) => { const r = e.getBoundingClientRect(); return r.height && r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0; }); return c.filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > s.top + 1 && r.top < s.bottom - 1 && r.left < s.right && r.right > s.left; }).map((e) => e.textContent.trim().slice(0, 30)); });
        ok(!m.length, `${t} /descubre: los botones de la tarjeta, por encima del aviso`, m.join(', '));
      }
      if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/${nav}-${tam}-${ruta.split('/')[1]}.png` });
      await ctx.close();
    }
    // 3 bis. La franja del idioma con la letra al 200 %, en los 8 idiomas: nada
    // queda fuera de la pantalla (el «×» se salía a 390 px; 24-12) y se cierra.
    for (const idioma of ['es-ES', 'en-US', 'ca-ES', 'gl-ES', 'eu-ES', 'fr-FR', 'de-DE', 'it-IT']) {
      const { ctx, p } = await abre({ idioma, galleta: true });
      await va(p, idioma === 'es-ES' ? '/en' : '/como-funciona');
      for (const veces of [1, 2]) {
        const m = await p.evaluate((v) => {
          const f = document.querySelector('.idioma-sugerencia');
          if (!f) return ['no sale'];
          if (v > 1) for (const [e, px] of [f, ...f.querySelectorAll('*')].map((x) => [x, parseFloat(getComputedStyle(x).fontSize)])) e.style.fontSize = `${px * v}px`;
          return [f, ...f.querySelectorAll('span, a, button')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth + 0.5; }).map((e) => e.className || e.tagName);
        }, veces);
        ok(!m.length, `${t} ${idioma}: la franja del idioma cabe con la letra al ${veces * 100} %`, m.join(', '));
        if (process.env.FOTOS) await p.locator('.idioma-sugerencia').screenshot({ path: `${process.env.FOTOS}/franja-${nav}-${tam}-${idioma.slice(0, 2)}-${veces}.png` }).catch(() => {});
      }
      await p.locator('.idioma-sugerencia button').click();
      ok(!(await p.locator('.idioma-sugerencia').count()), `${t} ${idioma}: la franja se cierra`);
      await ctx.close();
    }
    // 4. Donde no se pregunta (una página fija) o ya contestada: al momento.
    {
      const { ctx, p } = await abre();
      await va(p, '/precios');
      ok(await visible(p, '.idioma-sugerencia'), `${t} /precios: sin pregunta, el idioma al momento`);
      await ctx.close();
      const dos = await abre({ galleta: true });
      await va(dos.p, `/o/${plan.id}`);
      ok(await visible(dos.p, '.idioma-sugerencia') && !(await visible(dos.p, '[data-edad]')), `${t} ya contestada: el idioma al momento`);
      if (tam === 'movil') {
        await dos.p.evaluate(() => scrollTo(0, document.querySelector('.detail .side .pill.big').getBoundingClientRect().bottom + scrollY + 40));
        await dos.p.locator('.barra-accion').waitFor({ state: 'visible', timeout: 4000 }).catch(() => {});
        await dos.p.waitForTimeout(300);
        let m = await pisan(dos.p);
        ok(await visible(dos.p, '.barra-accion') && !m.length, `${t} ficha: con el botón principal abajo, el idioma va encima`, m.join(', '));
        m = await tapados(dos.p, '.barra-accion .pill, .idioma-sugerencia a, .idioma-sugerencia button');
        ok(!m.length, `${t} ficha: los dos se pueden tocar`, m.join(', '));
        if (process.env.FOTOS) await dos.p.screenshot({ path: `${process.env.FOTOS}/${nav}-barra.png` });
      }
      await dos.ctx.close();
    }
  }
  await b.close();
}
await web.cierra();
console.log(fallos.length ? `avisos_flotantes_check: ${fallos.length} fallos, ${bien} ok` : `avisos_flotantes_check: todo bien (${bien})`);
process.exit(fallos.length ? 1 : 0);
