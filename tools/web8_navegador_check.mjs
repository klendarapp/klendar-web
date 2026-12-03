// La web pública en los idiomas nuevos, en el navegador (RUNBOOK §4zzz-web8):
// lo que pintan los scripts (tarjetas, amigos, «Ahora mismo», filtros…) tampoco
// puede quedar en español ni en inglés. Complementa a tools/web8_check.mjs, que
// mira el HTML que sale del servidor.
//
//   PW=<playwright> node tools/web8_navegador_check.mjs            los ocho, como si estuviera encendido
//   SOLO=fr,de … --faltan f.json    además, lo que ha faltado en los diccionarios
//                                   ({idioma: {español: inglés}}, para tools/web8_dic.py)
//
// Hace falta lo generado con KLENDAR_WEB8_PRUEBA=1 (python build_site.py &&
// python build_pages.py) para las páginas estáticas. Cada página se abre en
// español, en inglés y en el idioma (Chromium, 390 × 844, sin sesión, datos de
// mentira); los textos de la interfaz son los que cambian entre español e
// inglés, y no puede salir ninguno tal cual en otro idioma, salvo los que se
// escriben igual (tools/web8_iguales.json) o son la traducción de verdad.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
process.env.KLENDAR_WEB8_PRUEBA = '1';
const PW = process.env.PW || readdirSync(join(process.env.LOCALAPPDATA || '', 'npm-cache', '_npx'), { withFileTypes: true })
  .map((d) => join(process.env.LOCALAPPDATA, 'npm-cache', '_npx', d.name, 'node_modules', 'playwright')).find((p) => existsSync(p));
const { chromium } = await import(pathToFileURL(join(PW, 'index.mjs')).href);
const { webConDatos, DATOS } = await import('./_web_con_datos.mjs');
const { deIngles } = await import(pathToFileURL(join(RAIZ, 'functions/_lib/idioma.js')).href);
const NUEVOS = ['ca', 'gl', 'eu', 'fr', 'de', 'it'];
const SOLO = (process.env.SOLO || '').split(',').filter(Boolean);
const LANGS = NUEVOS.filter((l) => !SOLO.length || SOLO.includes(l));
const IGUALES = JSON.parse(readFileSync(join(RAIZ, 'tools/web8_iguales.json'), 'utf8'));

const PAR = /^\s*"(?:[^"\\]|\\.)*"\s*:\s*("(?:[^"\\]|\\.)*"),?\s*$/gm;
function traducidos(l) {
  const v = new Set();
  for (const f of [`functions/_lib/i18n/${l}.js`, `assets/cuenta/i18n/${l}.js`, `panel/i18n/${l}.js`]) {
    if (!existsSync(join(RAIZ, f))) continue;
    for (const m of readFileSync(join(RAIZ, f), 'utf8').matchAll(PAR)) { try { v.add(JSON.parse(m[1])); } catch { /* nada */ } }
  }
  const plant = [...v].filter((x) => /\{\w+\}/.test(x)).map((x) => {
    let re = '';
    x.split(/\{\w+\}/).forEach((t, i) => { re += (i ? '(.+?)' : '') + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
    return new RegExp(`^${re}$`);
  });
  return { v, plant };
}

const datos = { ...DATOS, CATEGORIAS: DATOS.CATEGORIAS.map((c) => ({ ...c, names: { ...Object.fromEntries(NUEVOS.map((l) => [l, `${c.names.es} (${l})`])), ...c.names } })) };
const web = await webConDatos({ puerto: 8991, datos, entorno: { KLENDAR_WEB8_PRUEBA: '1', KLENDAR_WEB8_FALTAN: '1' } });
const plan = DATOS.PLANES[0];
const neg = DATOS.NEGOCIOS[0];
const PAGINAS = [
  ['/', '/en'], ['/descubre', '/en/discover'], ['/explorar', '/en/explore'], ['/explorar?vista=mapa', '/en/explore?view=map'],
  ['/explorar?vista=calendario', '/en/explore?view=calendar'], ['/agenda/madrid', '/en/whats-on/madrid'], ['/hoy/madrid', '/en/today/madrid'],
  [`/o/${plan.id}`, `/en/o/${plan.id}`], [`/b/${neg.slug}`, `/en/b/${neg.slug}`], ['/partidos', '/en/matches'], ['/grupos', '/en/groups'],
  ['/guia/navidad', '/en/guide/navidad'], ['/como-funciona', '/en/how-it-works'], ['/para-negocios', '/en/for-business'], ['/precios', '/en/pricing'],
  ['/preguntas', '/en/faq'], ['/soporte', '/en/support'], ['/sorteos', '/en/giveaways'], [`/historia/o/${plan.id}`, `/en/story/o/${plan.id}`],
  ['/coleccion/con-ninos/madrid', '/en/collection/con-ninos/madrid'], ['/novedades', '/en/whats-new'], ['/sobre', '/en/about'], ['/prensa', '/en/press'],
];
const nav = await chromium.launch();
const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES' });
await web.conDatos(ctx);
// Sin la franja «¿Prefieres leerla en…?» (es del navegador de la prueba).
await ctx.addInitScript(() => { try { localStorage.setItem('klendar_lang_sug', '1'); } catch { /* nada */ } });
const p = await ctx.newPage();
const textos = async (ruta) => {
  const r = await p.goto(web.BASE + ruta, { waitUntil: 'networkidle' }).catch(() => null);
  await p.waitForTimeout(400);
  const t = await p.evaluate(() => {
    const out = new Set();
    const visible = (e) => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && !e.closest('[hidden]'); };
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const x = n.textContent.replace(/\s+/g, ' ').trim();
      if (x && /\p{L}{2}/u.test(x) && n.parentElement && !/^(SCRIPT|STYLE|NOSCRIPT)$/.test(n.parentElement.tagName) && visible(n.parentElement)) out.add(x);
    }
    for (const e of document.querySelectorAll('[aria-label],[title],[placeholder],img[alt]')) {
      for (const a of ['aria-label', 'title', 'placeholder', 'alt']) { const x = (e.getAttribute(a) || '').replace(/\s+/g, ' ').trim(); if (x && /\p{L}{2}/u.test(x)) out.add(x); }
    }
    return { textos: [...out], faltan: globalThis.KL_WEB ? globalThis.KL_WEB.faltan : {} };
  });
  return { status: r ? r.status() : 0, ...t };
};
const informe = {};
const faltan = {};
for (const [es, en] of PAGINAS) {
  const tEn = await textos(en);
  const tEs = await textos(es);
  const sEn = new Set(tEn.textos);
  const sEs = new Set(tEs.textos);
  const ui = new Set([...sEn].filter((x) => !sEs.has(x)).concat([...sEs].filter((x) => !sEn.has(x))));
  for (const l of LANGS) {
    const ruta = deIngles(en, l);
    const t = await textos(ruta);
    const { v, plant } = traducidos(l);
    const iguales = new Set([...(IGUALES['*'] || []), ...(IGUALES[l] || []), ...v]);
    const lista = informe[l] ||= [];
    if (t.status >= 400) { if (tEn.status < 400) lista.push(`${ruta}: ${t.status} (en inglés, ${tEn.status})`); continue; }
    const reIg = [...iguales].filter((x) => String(x).startsWith('re:')).map((x) => new RegExp(x.slice(3)));
    for (const x of t.textos) if (ui.has(x) && !iguales.has(x) && !plant.some((re) => re.test(x)) && !reIg.some((re) => re.test(x))) lista.push(`${ruta}: «${x.slice(0, 90)}»`);
    Object.assign(faltan[l] ||= {}, t.faltan);
  }
}
const srv = await (await fetch(`${web.BASE}/__web8_faltan`)).json().catch(() => ({}));
for (const [l, d] of Object.entries(srv)) Object.assign(faltan[l] ||= {}, d);
await nav.close();
await web.cierra();
const i = process.argv.indexOf('--faltan');
if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify(faltan, null, 1));
let total = 0;
for (const l of LANGS) {
  const lista = [...new Set(informe[l] || [])];
  total += lista.length;
  console.log(`${l}: ${lista.length ? `${lista.length} sin traducir` : 'todo traducido'}`);
  for (const x of lista.slice(0, Number(process.env.MAX || 25))) console.log(`   ${x}`);
}
process.exit(total ? 1 : 0);
