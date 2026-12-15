// R2 · «Novedades» por notificación con su propio permiso (prepara P-14; migración 20261299802850 de la app).
// Con la base simulada y Chromium, en español y en inglés:
//
//  1. El alta (/cuenta/registro): con `app_config.news_push` apagado o sin la clave (prod sin la migración), la
//     casilla de siempre («…por correo (opcional).») y sin `data-push`; encendido, la de P-14 («…por correo o con
//     una notificación en la app») y `data-push="1"` (lo que se manda va con lo que se ve).
//  2. Ajustes › Privacidad y datos: sin `marketing_push_consent` en `my_consents` (o a null), solo la fila de
//     siempre, «Comunicaciones comerciales»; con él, dos filas («Novedades por correo» y «Novedades con una
//     notificación») y el interruptor nuevo llama a `set_marketing_push_consent`.
//
//   PW=<ruta a playwright> node tools/r2_check.mjs
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesionCuenta, RESPUESTAS } from './_cuenta_simulado.mjs';

const { chromium } = playwright();
let fallos = 0;
const ok = (c, m, extra = '') => { if (!c) { fallos++; console.log('FALLO:', m, extra); } else console.log('ok:', m); };

const web = await webConDatos({ puerto: Number(process.env.PORT || 9081) });
const nav = await chromium.launch();

async function abre({ sesion = null, newsPush, lang = 'es' }) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  if (sesion) await conSesionCuenta(ctx, sesion);
  if (lang !== 'es') {
    await ctx.addInitScript((l) => { try { localStorage.setItem('klendar_lang', l); } catch { /* */ } }, lang);
    if (sesion) {
      await ctx.route('**/rest/v1/profiles*', (route) => route.fulfill({ status: 200, contentType: 'application/json',
        body: JSON.stringify({ id: 'x', display_name: 'Lucía', locale: lang, birth_date: null, avatar_url: null }) }));
    }
  }
  await ctx.route('**/rest/v1/app_config*', (route) => {
    if (!/news_push/.test(route.request().url())) return route.fallback();
    const filas = newsPush === undefined ? [] : [{ value: { enabled: newsPush } }];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(filas) });
  });
  const llamadas = [];
  await ctx.route('**/rest/v1/rpc/**', (route) => {
    try { llamadas.push([route.request().url().split('/rpc/')[1], route.request().postDataJSON() || {}]); } catch { /* */ }
    return route.fallback();
  });
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  return { ctx, p, errores, llamadas };
}

// 1. El alta.
const CASILLA = {
  es: ['Quiero recibir novedades de Klendar por correo (opcional).', 'Quiero recibir novedades de Klendar por correo o con una notificación en la app (opcional).'],
  en: ["I'd like to receive Klendar news by email (optional).", "I'd like to receive Klendar news by email or as a notification in the app (optional)."],
};
for (const lang of ['es', 'en']) {
  for (const [nombre, newsPush] of [['sin la clave', undefined], ['apagado', false], ['encendido', true]]) {
    const { ctx, p, errores } = await abre({ newsPush, lang });
    await p.goto(`${web.BASE}/cuenta/registro`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#f input[name=marketing]', { timeout: 15000 });
    await p.waitForTimeout(600);
    const caja = p.locator('#f input[name=marketing]');
    const texto = (await caja.locator('xpath=ancestor::label[1]').locator('span').innerText()).trim();
    const push = await caja.getAttribute('data-push');
    ok(texto === CASILLA[lang][newsPush ? 1 : 0], `${lang} alta ${nombre}: la casilla dice lo que toca`, texto);
    ok(newsPush ? push === '1' : push === null, `${lang} alta ${nombre}: data-push ${newsPush ? 'puesto' : 'sin poner'}`, String(push));
    ok(errores.length === 0, `${lang} alta ${nombre}: sin errores`, errores.join(' | '));
    await ctx.close();
  }
}

// 2. Ajustes.
const BASE = { ...RESPUESTAS.my_consents, marketing_consent: true, marketing_consent_at: '2026-10-01T10:00:00Z', analytics_consent: false };
const TITULOS = {
  es: { solo: 'Comunicaciones comerciales', correo: 'Novedades por correo', push: 'Novedades con una notificación' },
  en: { solo: 'Marketing communications', correo: 'News by email', push: 'News as a notification' },
};
for (const lang of ['es', 'en']) {
  for (const [nombre, cons, fila] of [
    ['sin la migración', BASE, false],
    ['apagado y sin dar (null)', { ...BASE, marketing_push_consent: null }, false],
    ['encendido, sin dar', { ...BASE, marketing_push_consent: false }, true],
  ]) {
    const { ctx, p, errores, llamadas } = await abre({ sesion: { my_consents: cons, set_marketing_push_consent: { ok: true } }, newsPush: fila, lang });
    await p.goto(`${web.BASE}/cuenta/ajustes`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#permisos-filas #marketing', { timeout: 15000 });
    const titulo = (await p.locator('label.fila-sw:has(#marketing) .fila-t b').innerText()).trim();
    ok(titulo === (fila ? TITULOS[lang].correo : TITULOS[lang].solo), `${lang} ajustes ${nombre}: la fila del correo se llama «${fila ? TITULOS[lang].correo : TITULOS[lang].solo}»`, titulo);
    ok(await p.locator('#novedades-push').count() === (fila ? 1 : 0), `${lang} ajustes ${nombre}: ${fila ? 'con' : 'sin'} la fila de las notificaciones`);
    if (fila) {
      ok((await p.locator('label.fila-sw:has(#novedades-push) .fila-t b').innerText()).trim() === TITULOS[lang].push, `${lang} ajustes: «${TITULOS[lang].push}»`);
      ok(!(await p.locator('#novedades-push').isChecked()), `${lang} ajustes: el «sí» del correo no la enciende`);
      await p.locator('label.fila-sw:has(#novedades-push) .fila-t b').click();
      await p.waitForTimeout(300);
      ok(await p.locator('#novedades-push').isChecked() && llamadas.some(([f, b]) => f === 'set_marketing_push_consent' && b.p_value === true),
        `${lang} ajustes: tocarla llama a set_marketing_push_consent`);
      ok(!llamadas.some(([f]) => f === 'set_marketing_consent'), `${lang} ajustes: no toca el permiso del correo`);
    }
    ok(errores.length === 0, `${lang} ajustes ${nombre}: sin errores`, errores.join(' | '));
    await ctx.close();
  }
}

await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
