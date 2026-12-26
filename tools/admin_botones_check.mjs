// Pulsa todos los botones de todas las pantallas del admin (revisión de uso 2,
// 26-12). «Activar», «Reabrir…» y «Dar de baja el negocio…» fallaban siempre
// («retenido is not defined») y ninguna prueba los pulsaba. De cada botón:
// que no salte un error del propio código (ni aviso con él ni excepción). Con
// un negocio activo, desactivado, cerrado, pendiente y con una baja en
// marcha. Supabase de mentira: no toca dev ni prod.
//
//   PW=<ruta a playwright> [SOLO=negocio,planes] [INFORME=<fichero.txt>] node tools/admin_botones_check.mjs
//
// `INFORME`: qué hace cada botón (el cuadro que abre con su texto, o lo que
// manda a la base sin preguntar), para leerlo de una vez.
import { writeFileSync } from 'node:fs';
import { adminDe, playwright, SUPA } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { NEGOCIOS_ADMIN, PANTALLAS_ADMIN, RPC_ADMIN, conSesionAdmin } from './_admin_simulado.mjs';

const web = await webConDatos({ puerto: Number(process.env.PORT || 9484) });
const ADMIN = adminDe(web.BASE);
const nav = await playwright().chromium.launch();
let bien = 0; let mal = 0;
const ok = (c, m, extra = '') => { if (c) bien += 1; else { mal += 1; console.log('FALLO:', m, extra); } };
// Solo lo que es del código y no de los datos de mentira (lo que el falso no conoce llega vacío).
const ROTO = /is not defined/;
const SOLO = (process.env.SOLO || '').split(',').filter(Boolean);
const informe = [];

const hace = (d) => new Date(Date.now() - d * 864e5).toISOString();
const detalle = RPC_ADMIN.admin_business_detail;
const conNegocio = (mas, extra = {}) => ({ admin_business_detail: (a) => { const d = detalle(a); return { ...d, business: { ...d.business, ...mas } }; }, ...extra });
const B = NEGOCIOS_ADMIN[0].id;
const CASOS = [
  ...PANTALLAS_ADMIN.map(([n, r]) => [n, r, {}]),
  ['negocio-desactivado', `/negocios/${B}`, conNegocio({ is_active: false }, { admin_business_holds: { deactivation: { created_at: hace(3), reason: 'Ficha con datos de otro local.' }, takedown: { created_at: hace(4), status: 'hidden' } } })],
  ['negocio-cerrado', `/negocios/${B}`, conNegocio({ closed_permanently_at: hace(5) }, { admin_business_holds: { deactivation: null, takedown: null } })],
  ['negocio-pendiente', `/negocios/${B}`, conNegocio({ verification_status: 'pending', is_active: false })],
  ['negocio-con-baja', `/negocios/${B}`, conNegocio({}, { admin_business_termination: { cause: 'notice', reason: 'Incumple las condiciones.', delete_at: hace(-20), created_at: hace(10) } })],
];
const ESCRIBE = /_(set|add|del|delete|remove|resolve|send|approve|reject|save|merge|purge|retry|run|mark|upsert|cancel|create|update|hide|toggle|undo|handle|review|release|terminate|reopen|take_down|restore|record|change|transfer|import|refresh|expire|dismiss|decide|lift|sanction|warn)/;

for (const [nombre, ruta, extra] of CASOS) {
  if (SOLO.length && !SOLO.includes(nombre)) continue;
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  await conSesionAdmin(ctx, { extra });
  const p = await ctx.newPage();
  let errores = []; let rpcs = [];
  p.on('pageerror', (e) => errores.push(e.message));
  p.on('request', (r) => { const m = /\/rest\/v1\/rpc\/(\w+)/.exec(r.url()); if (m && r.url().startsWith(SUPA)) rpcs.push(m[1]); });
  const abre = async () => {
    await p.goto('about:blank');
    await p.goto(ADMIN + ruta, { waitUntil: 'load', timeout: 20000 });
    await p.waitForSelector('#view h1, #view h2', { timeout: 10000 }).catch(() => {});
    await p.waitForFunction(() => !document.querySelector('#view .loading'), null, { timeout: 5000 }).catch(() => {});
    await p.waitForTimeout(180);
  };
  const lista = () => p.evaluate(() => {
    const xs = [...document.querySelectorAll('#view button, #view summary')].filter((x) => !x.disabled);
    xs.forEach((x, i) => { x.dataset.n = i; });
    return xs.map((x, i) => ({ i, t: (x.getAttribute('aria-label') || x.textContent).replace(/\s+/g, ' ').trim().slice(0, 60), tag: x.tagName }));
  });
  await abre();
  ok(!errores.some((e) => ROTO.test(e)), `${nombre}: abre sin errores`, errores.join(' | '));
  const texto = await p.evaluate(() => document.querySelector('#view')?.innerText || '');
  ok(!ROTO.test(texto), `${nombre}: nada roto en el texto`, (ROTO.exec(texto) || [])[0]);
  const vistos = new Map();
  for (const b of await lista()) {
    // De las filas repetidas, dos como mucho.
    const k = b.t.replace(/\d+/g, '#'); vistos.set(k, (vistos.get(k) || 0) + 1);
    if (vistos.get(k) > 1 || b.tag === 'SUMMARY') continue;
    await abre(); await lista();
    errores = []; rpcs = [];
    await p.evaluate((i) => document.querySelector(`#view [data-n="${i}"]`)?.click(), b.i);
    await p.waitForTimeout(220);
    const d = await p.evaluate(() => ({
      modal: document.querySelector('dialog[open]')?.innerText.replace(/\s+/g, ' ').slice(0, 900) || '',
      toast: [...document.querySelectorAll('.toast')].map((x) => x.textContent).join(' | '),
      ruta: location.pathname + location.search,
    }));
    ok(!errores.some((e) => ROTO.test(e)) && !ROTO.test(d.toast) && !ROTO.test(d.modal), `${nombre}: «${b.t}»`, [...errores, d.toast, (ROTO.exec(d.modal) || [])[0]].filter(Boolean).join(' | '));
    const manda = rpcs.filter((x) => ESCRIBE.test(x));
    informe.push(`${nombre} · «${b.t}» → ${d.modal ? `CUADRO: ${d.modal}` : manda.length ? `SIN PREGUNTAR: ${[...new Set(manda)].join(', ')}` : d.ruta !== ruta ? `va a ${d.ruta}` : '—'}${d.toast ? ` · AVISO: ${d.toast}` : ''}`);
  }
  await ctx.close();
}
await nav.close();
await web.cierra();
if (process.env.INFORME) writeFileSync(process.env.INFORME, informe.join('\n'));
console.log(mal ? `botones del admin: ${bien} bien, ${mal} FALLOS` : `botones del admin: ${bien} bien`);
process.exit(mal ? 1 : 0);
