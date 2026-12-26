#!/usr/bin/env node
// «Planes con amigos» (`?amigos=1`) sin ningún plan de amigos: el vacío con
// «Añadir amigos» y «Quitar» (antes fallaba al pintarlo: «algo ha fallado» y
// lo de siempre debajo, con el filtro puesto). Revisión de uso 2, 26-12.
//
//   PW=…/playwright node tools/amigos_filtro_check.mjs   (PORT, 8897)
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesionCuenta } from './_cuenta_simulado.mjs';

const web = await webConDatos({ puerto: Number(process.env.PORT || 8897), rpc: { friends_feed: [], my_friends: { friends: [] } } });
const nav = await playwright().chromium.launch();
let fallos = 0; let bien = 0;
const ok = (cond, que, extra = '') => { if (cond) { bien += 1; } else { fallos += 1; console.error(`FALLO: ${que} ${extra}`); } };
for (const ruta of ['/descubre?amigos=1', '/explorar?amigos=1&categoria=bar']) {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 }, locale: 'es-ES' });
  await web.conDatos(ctx);
  await conSesionCuenta(ctx);
  const p = await ctx.newPage();
  await p.goto(web.BASE + ruta, { waitUntil: 'load' });
  await p.waitForTimeout(3000);
  const d = await p.evaluate(() => {
    const v = document.querySelector('section.vacio');
    return { texto: v?.innerText || document.querySelector('main').innerText.slice(0, 120), enlaces: [...(v?.querySelectorAll('a') || [])].map((a) => a.getAttribute('href')) };
  });
  ok(d.enlaces.length === 2, `${ruta}: sale el vacío`, d.texto.replace(/\s+/g, ' '));
  ok(d.enlaces.length === 2 && !/amigos=/.test(d.enlaces[1]) && d.enlaces[1].startsWith(ruta.split('?')[0]), `${ruta}: «Quitar» quita solo el filtro`, d.enlaces.join(' '));
  if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}/amigos${ruta.replace(/\W+/g, '_')}.png` });
  await ctx.close();
}
await nav.close();
await web.cierra();
console.log(`filtro de amigos vacío: ${bien} bien${fallos ? `, ${fallos} FALLOS` : ''}`);
process.exit(fallos ? 1 : 0);
