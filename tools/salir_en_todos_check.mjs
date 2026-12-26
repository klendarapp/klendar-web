#!/usr/bin/env node
// Cerrar la sesión y eliminar la cuenta en «Tu cuenta», con la red cortada a
// mitad (revisión de uso 2, 26-12):
//   · «Cerrar sesión en todos los dispositivos» sin que conteste el servidor:
//     lo dice y todo sigue abierto (antes salía «Has cerrado sesión en todos
//     los dispositivos» con los demás abiertos).
//   · con red: primero los demás y luego este, y el aviso.
//   · «Cerrar sesión» sin red: se sale igual en este navegador.
//   · «Eliminar mi cuenta»: al acabar se lee «Tu cuenta se ha eliminado» (la
//     salida de la sesión volvía a pintar «Tu cuenta» encima).
//   · «Eliminar mi cuenta» con la respuesta perdida y la cuenta ya borrada:
//     «Tu cuenta se ha eliminado»; si sigue existiendo, el error y la sesión.
//
//   PW=…/playwright node tools/salir_en_todos_check.mjs   (PORT, 8896)
import { playwright, SUPA } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesionCuenta } from './_cuenta_simulado.mjs';

const web = await webConDatos({ puerto: Number(process.env.PORT || 8896), rpc: {
  my_account_live_items: { reservations: [{ title: 'Noche de jazz', business: 'Sala Eco', at: '2027-01-03T21:00:00Z', time_zone: 'Europe/Madrid' }] },
  delete_my_account: null, revoke_other_device_logins: { ok: true }, my_device_logins: [],
} });
const nav = await playwright().chromium.launch();
let fallos = 0; let bien = 0;
const ok = (cond, que, extra = '') => { if (cond) { bien += 1; } else { fallos += 1; console.error(`FALLO: ${que} ${extra}`); } };

async function prueba(nombre, { salida, usuario, borra }, pasos) {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-ES' });
  await web.conDatos(ctx);
  await conSesionCuenta(ctx);
  const salidas = [];
  await ctx.route(`${SUPA}/auth/v1/logout**`, (r) => {
    const scope = new URL(r.request().url()).searchParams.get('scope');
    salidas.push(scope);
    return salida === 'corte' ? r.abort('internetdisconnected') : r.fulfill({ status: 204, body: '' });
  });
  if (usuario) await ctx.route(`${SUPA}/auth/v1/user**`, (r) => r.fulfill(usuario));
  if (borra) await ctx.route(`${SUPA}/rest/v1/rpc/delete_my_account**`, (r) => r.abort('internetdisconnected'));
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await pasos(p, salidas);
  ok(!errores.length, `${nombre}: sin errores`, errores.join(' | '));
  await ctx.close();
}
const sesion = (p) => p.evaluate(() => Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k)));
const aviso = (p) => p.evaluate(() => [...document.querySelectorAll('#toast, .toast, [role=status], [role=alert]')].map((x) => x.textContent.trim()).filter(Boolean).join(' | '));

for (const [nombre, salida] of [['sin red', 'corte'], ['con red', 'bien']]) {
  await prueba(`en todos, ${nombre}`, { salida }, async (p, salidas) => {
    await p.goto(`${web.BASE}/cuenta/ajustes`, { waitUntil: 'load' });
    await p.waitForSelector('#salir-todo', { state: 'attached', timeout: 20000 });
    await p.evaluate(() => { document.querySelectorAll('main details').forEach((d) => { d.open = true; }); document.querySelector('#salir-todo').click(); });
    await p.click('dialog[open] button:has-text("Cerrar todas")');
    await p.waitForTimeout(3500);
    const a = await aviso(p);
    if (salida === 'corte') {
      ok(!/Has cerrado sesión en todos/.test(a), 'sin red no dice que se han cerrado', a);
      ok(await sesion(p), 'sin red, la sesión sigue abierta para poder repetirlo');
      ok(a.length > 0, 'sin red dice que no ha podido', a);
      if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}/salir_todos_${nombre.replace(' ', '_')}.png` });
    } else {
      ok(/Has cerrado sesión en todos/.test(a), 'con red, el aviso', a);
      ok(!(await sesion(p)), 'con red, este navegador también se cierra');
      ok(salidas[0] === 'others' && salidas.length === 2, 'primero los demás y luego este', salidas.join(','));
    }
  });
}

await prueba('cerrar sesión sin red', { salida: 'corte' }, async (p) => {
  await p.goto(`${web.BASE}/cuenta`, { waitUntil: 'load' });
  await p.waitForSelector('#salir', { state: 'attached', timeout: 20000 });
  await p.evaluate(() => document.querySelector('#salir').click());
  await p.waitForTimeout(2500);
  ok(!(await sesion(p)), 'cerrar sesión sin red: se sale en este navegador');
  ok(/Has cerrado sesión/.test(await aviso(p)), 'cerrar sesión sin red: el aviso', await aviso(p));
});

for (const [nombre, usuario, queda, borra = true] of [
  ['con red', null, false, false],
  ['ya borrada', { status: 403, contentType: 'application/json', body: JSON.stringify({ code: 'user_not_found', message: 'User from sub claim in JWT does not exist' }) }, false],
  ['sin borrar', null, true],
]) {
  await prueba(`eliminar, ${nombre}`, { salida: 'bien', usuario, borra }, async (p) => {
    await p.goto(`${web.BASE}/cuenta/ajustes`, { waitUntil: 'load' });
    await p.waitForSelector('#borrar', { state: 'attached', timeout: 20000 });
    // «Confirma que eres tú», ya confirmado (tiene su propia prueba).
    await p.evaluate(() => {
      window.confirmaIdentidad = async () => ({ cerrar: async () => {} });
      document.querySelectorAll('main details').forEach((d) => { d.open = true; });
      document.querySelector('#borrar').click();
    });
    await p.waitForSelector('dialog[open]');
    const texto = await p.evaluate(() => document.querySelector('dialog[open]').innerText);
    ok(/Ahora mismo tienes/.test(texto), `eliminar (${nombre}): dice lo que sigue vivo`, texto.slice(0, 300));
    await p.click('dialog[open] button:has-text("Eliminar")');
    await p.waitForTimeout(4000);
    if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}/eliminar_${nombre.replace(' ', '_')}.png` });
    const hecha = await p.evaluate(() => /Tu cuenta se ha eliminado/.test(document.body.innerText));
    ok(hecha === !queda, `eliminar (${nombre}): ${queda ? 'no dice que se ha eliminado' : 'lo dice'}`);
    ok((await sesion(p)) === queda, `eliminar (${nombre}): la sesión ${queda ? 'sigue' : 'se quita'}`);
    if (queda) ok((await aviso(p)).length > 0, `eliminar (${nombre}): sale el error`);
  });
}

await nav.close();
await web.cierra();
console.log(`salir en todos y eliminar: ${bien} bien${fallos ? `, ${fallos} FALLOS` : ''}`);
process.exit(fallos ? 1 : 0);
