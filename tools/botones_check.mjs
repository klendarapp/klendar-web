// Los botones de un mismo grupo, todos con la misma regla (Iván, 17-12): en
// una pantalla de un paso de «Tu cuenta» (términos nuevos, «Un último paso»,
// «No hemos podido comprobar tu cuenta»), todos a lo ancho de la columna,
// uno debajo de otro, del mismo alto y con el mismo radio; el principal
// primero y «Eliminar mi cuenta» el último; el tabulador los recorre en el
// orden en que se ven. Con los datos de mentira de _cuenta_simulado (no toca
// dev ni prod), a 320 y 1.280, claro y oscuro, en español y en alemán (los
// textos más largos). Y fuera de «Tu cuenta»: los dos botones de /precios,
// iguales, y en el admin del móvil, los de la cabecera de Emisiones en un
// renglón y del mismo ancho.
//
//   PW=<ruta a playwright> node tools/botones_check.mjs
import { playwright, adminDe, SUPA } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesionCuenta } from './_cuenta_simulado.mjs';
import { conSesionAdmin } from './_admin_simulado.mjs';

const pw = playwright();
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO:', m); } else console.log('ok:', m); };
const C = (x) => ({ my_consents: { terms_accepted_at: '2026-01-01T00:00:00Z', has_display_name: true, ...x } });
const PANTALLAS = [
  ['términos nuevos', C({ terms_outdated: true, has_birth_date: true, terms_changes: 'Cambia el apartado 4.' }), ['seguir', 'salir', 'descargar', 'borrar']],
  ['último paso con fecha', C({ terms_accepted_at: null, has_birth_date: false }), ['seguir', 'salir', 'borrar']],
  ['último paso sin fecha', C({ terms_accepted_at: null, has_birth_date: true }), ['seguir', 'salir', 'borrar']],
];

const web = await webConDatos({ puerto: Number(process.env.PORT || 9501) });
const nav = await pw.chromium.launch();
try {
  for (const [w, h] of [[320, 700], [1280, 900]]) {
    for (const tema of ['light', 'dark']) {
      for (const lang of ['es', 'de']) {
        for (const [nombre, extra, orden] of PANTALLAS) {
          const t = `${w} ${tema} ${lang} ${nombre}`;
          const ctx = await nav.newContext({ viewport: { width: w, height: h }, colorScheme: tema, locale: 'es-ES', timezoneId: 'Europe/Madrid', isMobile: w < 800, hasTouch: w < 1000 });
          await web.conDatos(ctx);
          await conSesionCuenta(ctx, extra);
          await ctx.addInitScript((l) => { try { localStorage.setItem('klendar_lang', l); } catch { /* */ } }, lang);
          // El idioma de la cuenta manda: el de la prueba.
          await ctx.route(`${SUPA}/rest/v1/profiles*`, (rt) => {
            const fila = { id: 'p', display_name: 'Lucía', locale: lang, birth_date: null, avatar_url: null };
            const uno = /vnd\.pgrst\.object/.test(rt.request().headers().accept || '');
            return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(uno ? fila : [fila]) });
          });
          const p = await ctx.newPage();
          const errores = [];
          p.on('pageerror', (e) => errores.push(e.message));
          await p.goto(`${web.BASE}/cuenta/ultimo-paso`, { waitUntil: 'networkidle' }).catch(() => {});
          await p.waitForSelector('#view .ticket #seguir', { timeout: 15000 }).catch(() => {});
          const r = await p.evaluate(() => {
            const tk = document.querySelector('#view .ticket');
            if (!tk) return null;
            const cs = getComputedStyle(tk);
            const izq = tk.getBoundingClientRect().left + parseFloat(cs.paddingLeft);
            const der = tk.getBoundingClientRect().right - parseFloat(cs.paddingRight);
            const bs = [...tk.querySelectorAll('button.pill')].filter((b) => b.getClientRects().length);
            const q = bs.map((b) => b.getBoundingClientRect());
            const texto = [...tk.querySelectorAll('p.muted')].filter((e) => e.getClientRects().length).map((e) => getComputedStyle(e).textAlign);
            return {
              ids: bs.map((b) => b.id), izq, der, seguir: (document.querySelector('#seguir')?.textContent || '').trim(),
              lados: q.map((x) => [Math.round(x.left - izq), Math.round(der - x.right)]),
              altos: q.map((x) => Math.round(x.height)), radios: bs.map((b) => getComputedStyle(b).borderTopLeftRadius),
              arriba: q.map((x) => x.top), texto, ancho: Math.round(der - izq),
              sobra: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            };
          });
          ok(r, `${t}: la pantalla sale`);
          if (r) {
            if (nombre === 'términos nuevos') ok(r.seguir === (lang === 'de' ? 'Akzeptieren und weiter' : 'Aceptar y seguir'), `${t}: en su idioma (${r.seguir})`);
            ok(JSON.stringify(r.ids) === JSON.stringify(orden), `${t}: los botones, en su orden (${r.ids.join(', ')})`);
            ok(r.lados.every(([a, b]) => Math.abs(a) <= 1 && Math.abs(b) <= 1), `${t}: todos a lo ancho de la columna (${r.ancho} px; ${r.lados.map((x) => x.join('/')).join(' ')})`);
            ok(new Set(r.altos).size === 1, `${t}: del mismo alto (${r.altos.join(', ')})`);
            ok(new Set(r.radios).size === 1, `${t}: con el mismo radio (${r.radios.join(', ')})`);
            ok(r.arriba.every((y, i) => !i || y > r.arriba[i - 1]), `${t}: uno debajo de otro`);
            ok(r.texto.every((a) => a === 'left' || a === 'start'), `${t}: los textos de ayuda, a la izquierda (${r.texto.join(', ')})`);
            ok(r.sobra <= 1, `${t}: sin desplazamiento de lado (${r.sobra} px)`);
            // El tabulador, en el orden en que se ven (sin la casilla ni el campo).
            if (w === 1280 && tema === 'light') {
              await p.focus('#seguir');
              const vistos = ['seguir'];
              for (let i = 0; i < 12 && vistos.length < orden.length; i++) {
                await p.keyboard.press('Tab');
                const id = await p.evaluate(() => document.activeElement?.id || '');
                if (orden.includes(id) && !vistos.includes(id)) vistos.push(id);
              }
              ok(JSON.stringify(vistos) === JSON.stringify(orden), `${t}: el tabulador, en el orden en que se ven (${vistos.join(', ')})`);
            }
          }
          ok(!errores.length, `${t}: sin errores (${errores.join(' | ')})`);
          await ctx.close();
        }
      }
    }
  }
  // /precios y /de/preise: «Escríbenos» y «Cómo funciona», del mismo ancho.
  for (const [w, h] of [[320, 700], [1280, 900]]) {
    const ctx = await nav.newContext({ viewport: { width: w, height: h }, isMobile: w < 800, hasTouch: w < 1000 });
    await web.conDatos(ctx);
    const p = await ctx.newPage();
    for (const ruta of ['/precios', '/de/preise']) {
      await p.goto(web.BASE + ruta, { waitUntil: 'networkidle' }).catch(() => {});
      const a = await p.$$eval('main p.acciones > .pill', (es) => es.map((e) => [Math.round(e.getBoundingClientRect().width), Math.round(e.getBoundingClientRect().left)]));
      ok(a.length === 2 && a[0][0] === a[1][0] && a[0][1] === a[1][1], `${w} ${ruta}: los dos botones, iguales y alineados (${a.map((x) => x.join('@')).join(' · ')})`);
    }
    await ctx.close();
  }
  // El admin en el móvil: la cabecera de Emisiones, en un renglón y del mismo ancho.
  {
    const ctx = await nav.newContext({ viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true });
    await web.conDatos(ctx);
    await conSesionAdmin(ctx);
    const p = await ctx.newPage();
    await p.goto(`${adminDe(web.BASE)}/emisiones`, { waitUntil: 'networkidle' }).catch(() => {});
    await p.waitForSelector('#emSondear', { timeout: 15000 }).catch(() => {});
    const q = await p.$$eval('#view .page-head > .btn', (es) => es.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.top)]; }));
    ok(q.length === 3 && new Set(q.map((x) => x[0])).size === 1 && new Set(q.map((x) => x[1])).size === 1, `320 admin emisiones: la cabecera, en un renglón y del mismo ancho (${q.map((x) => x.join('@')).join(' · ')})`);
    await ctx.close();
  }
} finally {
  await nav.close();
  await web.cierra();
}
console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
