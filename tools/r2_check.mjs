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
//  3. A-116 (migración 20261299802860): el aviso de las condiciones del panel con el resumen en su idioma si lo hay
//     (catalán) y, si no, el de siempre (francés → inglés; prod sin la migración igual que antes). El admin: los 6
//     campos opcionales solo si la base los trae, y solo entonces se mandan.
//
//   PW=<ruta a playwright> node tools/r2_check.mjs
import { playwright } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { conSesionCuenta, RESPUESTAS } from './_cuenta_simulado.mjs';
import { conSesion, rpcs } from './_panel_simulado.mjs';
import { conSesionAdmin } from './_admin_simulado.mjs';
import { adminDe } from './_supabase_simulado.mjs';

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

// 3. A-116: el resumen de las condiciones para negocios en su idioma.
const AVISO = {
  version: '2027-01-10', published_on: '2027-01-10', applies_on: '2027-01-25', applied: false, more: 0,
  summary_es: 'Cambia el apartado 3 (resumen en español).', summary_en: 'Section 3 changes (summary in English).',
};
for (const [lang, aviso, espera, nombre] of [
  ['ca', { ...AVISO, summary_ca: "Canvia l'apartat 3 (resum en català).", summary_fr: null }, "Canvia l'apartat 3 (resum en català).", 'con el suyo'],
  ['fr', { ...AVISO, summary_ca: "Canvia l'apartat 3 (resum en català).", summary_fr: null }, AVISO.summary_en, 'sin el suyo, en inglés'],
  ['ca', AVISO, AVISO.summary_es, 'prod sin la migración, en español'],
  ['es', { ...AVISO, summary_ca: "Canvia l'apartat 3 (resum en català)." }, AVISO.summary_es, 'en español, el de siempre'],
]) {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 800 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await web.conDatos(ctx);
  await conSesion(ctx, { ...rpcs('owner'), business_terms_notice: aviso });
  await ctx.addInitScript((l) => { try { localStorage.setItem('klendar_lang', l); } catch { /* */ } }, lang);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${web.BASE}/panel/hoy`, { waitUntil: 'networkidle' });
  await p.waitForSelector('.aviso-condiciones', { timeout: 15000 }).catch(() => {});
  const texto = await p.locator('.aviso-condiciones').innerText().catch(() => '');
  ok(texto.includes(espera), `panel ${lang} ${nombre}: «${espera}»`, texto.slice(0, 200));
  ok(errores.length === 0, `panel ${lang} ${nombre}: sin errores`, errores.join(' | '));
  await ctx.close();
}

const ADMIN = adminDe(web.BASE);
const VERSION = { version: '2099-01-10', published_on: '2099-01-10', applies_on: '2099-01-25', summary_es: 'Cambia el apartado 3 en español.', summary_en: 'Section 3 changes, in English.' };
for (const [nombre, conIdiomas] of [['prod sin la migración', false], ['con la migración', true]]) {
  const v = conIdiomas ? { ...VERSION, summary_ca: "Canvia l'apartat 3.", summary_gl: null, summary_eu: null, summary_fr: null, summary_de: null, summary_it: null } : VERSION;
  const guardado = [];
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await conSesionAdmin(ctx, { extra: {
    admin_business_terms: { today: '2026-12-15', current: '2026-12-15', audience: 3, versions: [v] },
    admin_save_business_terms_version: (args) => { guardado.push(args); return { ok: true }; },
  } });
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${ADMIN}/condiciones`, { waitUntil: 'networkidle' });
  await p.locator('[data-editar]').first().click();
  await p.waitForSelector('dialog[open] form', { timeout: 10000 });
  const campos = await p.locator('dialog[open] textarea').evaluateAll((xs) => xs.map((x) => x.name));
  ok(campos.length === (conIdiomas ? 8 : 2), `admin ${nombre}: ${conIdiomas ? '8 resúmenes (6 opcionales)' : 'solo español e inglés'}`, campos.join(','));
  if (conIdiomas) {
    ok(await p.locator('dialog[open] textarea[name=summary_ca]').inputValue() === "Canvia l'apartat 3.", `admin ${nombre}: trae el catalán guardado`);
    await p.locator('dialog[open] textarea[name=summary_de]').fill('Abschnitt 3 ändert sich.');
  }
  await p.locator('dialog[open] button[type=submit]').click();
  await p.waitForTimeout(500);
  const a = guardado[0] || {};
  ok(conIdiomas ? a.p_summary_ca === "Canvia l'apartat 3." && a.p_summary_de === 'Abschnitt 3 ändert sich.' && a.p_summary_fr === null
    : !Object.keys(a).some((k) => /^p_summary_(ca|gl|eu|fr|de|it)$/.test(k)) && a.p_summary_es === VERSION.summary_es,
  `admin ${nombre}: ${conIdiomas ? 'manda los 6 (los vacíos, null)' : 'manda lo de siempre, nada más'}`, JSON.stringify(a));
  ok(errores.length === 0, `admin ${nombre}: sin errores`, errores.join(' | '));
  await ctx.close();
}

await nav.close();
await web.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
