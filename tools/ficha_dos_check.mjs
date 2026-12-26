// «Tu ficha» con el mismo apartado abierto en dos sitios (revisión de uso 2,
// 26-12): al guardar se manda solo lo tocado y el segundo no borra lo que
// guardó el primero. En la web local, con Supabase contestado aquí.
//
//   PW=<ruta a playwright> [PORT=…] node tools/ficha_dos_check.mjs
import { claveSesion, playwright, SUPA } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';

const web = await webConDatos({ puerto: Number(process.env.PORT || 9487) });
const nav = await playwright().chromium.launch();
let bien = 0; let mal = 0;
const ok = (c, m, x = '') => { if (c) bien += 1; else { mal += 1; console.log('FALLO:', m, x); } };
const U = '0e7717e0-0000-4000-8000-00000000f071';
const BIZ = 'b1000000-0000-4000-8000-00000000f071';
const CAT = 'c0000000-0000-4000-8000-000000000002';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const USER = { id: U, aud: 'authenticated', role: 'authenticated', email: 'ficha@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const SESION = JSON.stringify({
  access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: U, role: 'authenticated', aud: 'authenticated', exp: 4102444800, aal: 'aal2' })}.firma`,
  refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: USER,
});
// Lo que hay en la base: lo cambian los dos encargados.
const fila = { id: BIZ, name: 'Café Sonda', description: 'Café y tostadas.', time_zone: 'Europe/Madrid', category_id: CAT, address: 'Calle Mayor 1', city: 'Málaga',
  phone: '600000000', website: 'https://sonda.example', contact_email: 'hola@sonda.example', social_links: { instagram: 'sonda' }, amenities: ['wifi'], moments: [],
  price_level: 2, crowd_enabled: true, logo_url: null, cover_image_url: null, gallery: [], opening_hours: null, menu_url: null, menu_images: [], created_at: '2026-01-01T00:00:00Z' };
const mandado = [];
const falso = async (route) => {
  const req = route.request(); const p = new URL(req.url()).pathname;
  const json = (x) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) });
  let a = {}; try { a = req.postDataJSON() || {}; } catch { /* sin cuerpo */ }
  if (p.startsWith('/auth/v1/user')) return json(USER);
  if (p.startsWith('/rest/v1/rpc/')) {
    const fn = p.split('/').pop();
    if (/^(update_business|set_business_)/.test(fn)) mandado.push([fn, a]);
    if (fn === 'update_business') { Object.assign(fila, a.p_patch); return json({ ok: true }); }
    if (fn === 'my_consents') return json({ terms_accepted_at: '2026-01-01T00:00:00Z', terms_outdated: false, has_display_name: true });
    if (fn === 'my_businesses') return json([{ id: BIZ, name: fila.name, role: 'owner', verification_status: 'verified', is_active: true, time_zone: 'Europe/Madrid', city: 'Málaga' }]);
    if (fn === 'business_is_organizer') return json(false);
    return json(/^set_/.test(fn) ? { ok: true } : null);
  }
  if (p.startsWith('/rest/v1/categories')) return json([{ id: CAT, slug: 'bar', names: { es: 'Bares', en: 'Bars' }, position: 1 }]);
  if (p.startsWith('/rest/v1/businesses')) return json(/object/.test(req.headers().accept || '') ? fila : [fila]);
  return json(p.startsWith('/rest/v1/') ? [] : {});
};
const encargado = async (parte) => {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); localStorage.setItem('klendar_lang', 'es'); } catch { /* */ } }, [claveSesion(), SESION]);
  await ctx.route(`${SUPA}/**`, falso);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => ok(false, `${parte}: error`, e.message));
  await p.goto(`${web.BASE}/panel/ficha/${parte}`, { waitUntil: 'load' });
  await p.waitForSelector('#parte', { timeout: 15000 });
  await p.waitForTimeout(400);
  return p;
};
const guarda = async (p) => {
  const n = mandado.length;
  await p.locator('button[form="parte"], #parte button[type=submit]').first().click();
  for (let i = 0; i < 40 && mandado.length === n; i += 1) await p.waitForTimeout(100);
  await p.waitForTimeout(500);
  return mandado.slice(n);
};
const claves = (l) => l.map(([fn, a]) => `${fn}:${Object.keys(a.p_patch || a).filter((k) => k !== 'p_business').join('+')}`).join(' ');

// Contacto: uno cambia el correo y el otro, que ya lo tenía abierto, la web.
{
  const a = await encargado('contacto'); const b = await encargado('contacto');
  await a.fill('[name=contact_email]', 'nuevo@sonda.example');
  let m = await guarda(a);
  ok(claves(m) === 'update_business:contact_email', 'contacto: el primero manda solo el correo', claves(m));
  await b.fill('[name=website]', 'https://nueva.example');
  m = await guarda(b);
  ok(claves(m) === 'update_business:website', 'contacto: el segundo manda solo la web', claves(m));
  ok(fila.contact_email === 'nuevo@sonda.example' && fila.website === 'https://nueva.example', 'contacto: quedan los dos cambios', JSON.stringify([fila.contact_email, fila.website]));
  ok(fila.phone === '600000000' && fila.social_links.instagram === 'sonda', 'contacto: lo demás, igual');
  // Vaciar un dato también es tocarlo.
  const c = await encargado('contacto');
  await c.fill('[name=website]', '');
  m = await guarda(c);
  ok(claves(m) === 'update_business:website' && fila.website === '', 'contacto: vaciar la web la quita', claves(m));
}
// Lo básico: la descripción, sin el nombre ni la categoría.
{
  const p = await encargado('basico');
  await p.fill('[name=description]', 'Café, tostadas y zumos.');
  const m = await guarda(p);
  ok(claves(m) === 'update_business:description', 'básico: solo la descripción', claves(m));
}
// Cómo es tu local: un servicio no vuelve a mandar el precio ni los momentos.
{
  const p = await encargado('local');
  await p.evaluate(() => { const x = [...document.querySelectorAll('[name=sitio]')].find((i) => !i.checked); x.click(); });
  const m = await guarda(p);
  ok(m.length === 1 && m[0][0] === 'set_business_amenities', 'local: solo los servicios', claves(m));
}
await nav.close();
await web.cierra();
console.log(mal ? `ficha a dos manos: ${bien} bien, ${mal} FALLOS` : `ficha a dos manos: ${bien} bien`);
process.exit(mal ? 1 : 0);
