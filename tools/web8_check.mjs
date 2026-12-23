// La web pública en los 8 idiomas (RUNBOOK §4zzz-web8): que el interruptor
// (`IDIOMAS_PUBLICOS`, functions/_lib/idioma.js) y lo generado cuadren, y
// que ninguna página pública quede sin traducir en un idioma encendido.
//
//   node tools/web8_check.mjs            el interruptor tal cual (en el pre-push)
//   node tools/web8_check.mjs --todos    como si estuviera encendido (los ocho):
//                                        cuánto falta por traducir, sin fallar
//   node tools/web8_check.mjs --todos --estricto   … y falla si falta algo
//   SOLO=fr,de node tools/web8_check.mjs --todos   solo esos idiomas
//   node tools/web8_check.mjs --todos --faltan faltan.json
//       además, lo que falta en los diccionarios de las páginas al vuelo
//       ({idioma: {español: inglés}}, para python tools/web8_dic.py)
//
// 1. Lo generado (sin servidor, menos de 1 s): con un idioma apagado no hay
//    nada suyo (`fr.html`, `fr/…`, hreflang="fr" en el HTML ni en
//    sitemap.xml, `data-idiomas` en la cabecera); con uno encendido, su
//    portada, su 404 y sus páginas estáticas (las de /en/ menos los textos
//    legales, en su traducción informativa entera) existen. Lo que se genera con
//    KLENDAR_WEB8_PRUEBA=1 (la prueba en local) no puede subirse así.
//    Las palabras de las direcciones (`SLUGS` de _lib/idioma.js; Iván, 2-12):
//    cada página de /en/ tiene la suya en cada idioma (salvo las de un solo
//    uso: `SIN_PALABRA`), sin repetidas ni que choquen con otra inglesa; las
//    mismas en assets/i18n.js y en assets/web-i18n/<idioma>.js; y lo generado
//    de un idioma encendido no enlaza `/fr/discover` (la inglesa) sino
//    `/fr/decouvrir`.
// 2. Sin traducir (con los idiomas encendidos o `--todos`; la web local con
//    datos de mentira, tools/_web_con_datos.mjs, unos 20 s): cada página se
//    pinta en español, en inglés y en el idioma; los textos de la interfaz
//    son los que cambian entre español e inglés (los datos —nombres,
//    títulos— salen iguales en los dos), y ninguno de ellos puede salir tal
//    cual en otro idioma, salvo los que se escriben igual (tools/web8_iguales.json).
//    También (A-141, 11-12) lo que antes salía en inglés porque el código
//    preguntaba «¿es inglés?»: el canonical va a la dirección del idioma (no a
//    /en/…) y el `inLanguage` del JSON-LD es el idioma; y unas páginas que no
//    salen con los datos de siempre: un negocio cerrado de verdad, un evento
//    con entrada nominativa y el enlace de amigo.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const TODOS_MODO = args.has('--todos');
const ESTRICTO = args.has('--estricto') || !TODOS_MODO;
if (TODOS_MODO) process.env.KLENDAR_WEB8_PRUEBA = '1';
const idioma = await import(pathToFileURL(join(RAIZ, 'functions/_lib/idioma.js')).href);
const { NUEVOS, SLUGS, deIngles } = idioma;
// El interruptor de verdad (sin la prueba): lo que hay en el fichero.
const fuente = readFileSync(join(RAIZ, 'functions/_lib/idioma.js'), 'utf8');
const INTERRUPTOR = JSON.parse((/const INTERRUPTOR = (\[[^\]]*\]);/.exec(fuente)?.[1] || "['es','en']").replace(/'/g, '"'));
const ENCENDIDOS = NUEVOS.filter((l) => INTERRUPTOR.includes(l));
const SOLO = (process.env.SOLO || '').split(',').filter(Boolean);
const A_MIRAR = (TODOS_MODO ? NUEVOS : ENCENDIDOS).filter((l) => !SOLO.length || SOLO.includes(l));

const fallos = [];
const falla = (m) => fallos.push(m);

// ── 1. Lo generado ────────────────────────────────────────────────────────
const LEGALES_EN = ['legal-notice', 'privacy', 'terms', 'business-terms', 'cookies', 'community-guidelines', 'delete-account'];
const estaticasEn = readdirSync(join(RAIZ, 'en')).filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5));
const html = [];
const recorre = (d) => {
  for (const f of readdirSync(d)) {
    if (/^(node_modules|tools|\.git|assets|functions|admin|panel|docs)$/.test(f) || f.startsWith('.')) continue;
    const p = join(d, f);
    if (statSync(p).isDirectory()) recorre(p);
    else if (f.endsWith('.html')) html.push(p);
  }
};
recorre(RAIZ);
// Las palabras de las direcciones.
const SIN_PALABRA = ['o', 'b', 'a', 'm', 'rp', 'friend', 'queue', 'ready', 'story', 'poster'];
const { RUTAS_IDIOMA } = await import(pathToFileURL(join(RAIZ, 'functions/_lib/rutas_idioma.js')).href).catch(() => ({ RUTAS_IDIOMA: [] }));
const primeras = new Set([...estaticasEn.filter((s) => s !== '404'), ...RUTAS_IDIOMA.map((r) => r.split('/')[1])]);
const INGLESAS = Object.keys(SLUGS.fr);
for (const w of primeras) if (!SIN_PALABRA.includes(w) && !INGLESAS.includes(w)) falla(`/en/${w} no tiene su palabra en los idiomas nuevos: añádela a SLUGS (functions/_lib/idioma.js) o a SIN_PALABRA (aquí).`);
const KL_SLUGS_WEB = JSON.parse(/const KL_SLUGS_WEB = (.*);/.exec(readFileSync(join(RAIZ, 'assets/i18n.js'), 'utf8'))?.[1] || '{}');
for (const l of NUEVOS) {
  const m = SLUGS[l] || {};
  if (JSON.stringify(Object.keys(m)) !== JSON.stringify(INGLESAS)) falla(`SLUGS.${l} no tiene las mismas palabras que SLUGS.fr.`);
  const vistos = new Map();
  for (const [k, v] of Object.entries(m)) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v)) falla(`SLUGS.${l}.${k} = «${v}»: solo minúsculas sin tildes, números y guiones.`);
    if (vistos.has(v)) falla(`SLUGS.${l}: «${v}» está dos veces (${vistos.get(v)} y ${k}).`);
    vistos.set(v, k);
    if (v !== k && (INGLESAS.includes(v) || SIN_PALABRA.includes(v))) falla(`SLUGS.${l}.${k} = «${v}» choca con la inglesa /en/${v}.`);
  }
  if (JSON.stringify(KL_SLUGS_WEB[l]) !== JSON.stringify(m)) falla(`assets/i18n.js (KL_SLUGS_WEB.${l}) no cuadra con SLUGS: python tools/web8_dic.py --web.`);
  const web = join(RAIZ, `assets/web-i18n/${l}.js`);
  const enWeb = existsSync(web) ? /globalThis\.KL_WEB_SLUGS = (.*);/.exec(readFileSync(web, 'utf8'))?.[1] : null;
  if (enWeb !== JSON.stringify(m)) falla(`assets/web-i18n/${l}.js (KL_WEB_SLUGS) no cuadra con SLUGS: python tools/web8_dic.py --web.`);
}
// Las palabras que lleva dentro el asistente (assets/asistente.js, PALABRAS).
{
  const src = readFileSync(join(RAIZ, 'assets/asistente.js'), 'utf8');
  for (const k of ['faq', 'privacy', 'delete-account']) {
    const m = new RegExp(`'?${k}'?: \\{([^}]*)\\}`).exec(src);
    if (!m) { falla(`assets/asistente.js: falta PALABRAS.${k}.`); continue; }
    for (const l of NUEVOS) {
      const v = new RegExp(`\\b${l}: '([^']*)'`).exec(m[1])?.[1];
      if (v !== SLUGS[l][k]) falla(`assets/asistente.js (PALABRAS.${k}.${l} = «${v}») no cuadra con SLUGS (${SLUGS[l][k]}).`);
    }
  }
}
// Un enlace de `l` con la palabra inglesa donde tiene la suya (`/fr/discover`).
const palabraInglesa = (h, l) => {
  const malas = Object.entries(SLUGS[l]).filter(([k, v]) => k !== v).map(([k]) => k);
  const re = new RegExp(`(?:href|content|action)="(?:https://klendar\\.app)?/${l}/(${malas.join('|')})(?=[/?#"])`, 'g');
  return [...h.matchAll(re)].map((x) => `/${l}/${x[1]}`);
};
for (const l of NUEVOS) {
  // Con --todos, como si estuvieran encendidos (lo generado con KLENDAR_WEB8_PRUEBA=1).
  const encendido = INTERRUPTOR.includes(l) || TODOS_MODO;
  if (!encendido) {
    if (existsSync(join(RAIZ, `${l}.html`)) || existsSync(join(RAIZ, l))) falla(`${l} está apagado pero hay páginas suyas (${l}.html o ${l}/): ¿se generó con KLENDAR_WEB8_PRUEBA=1? Vuelve a generar sin ella.`);
    const conSuHreflang = html.filter((p) => readFileSync(p, 'utf8').includes(`hreflang="${l}"`));
    if (conSuHreflang.length) falla(`${l} está apagado pero ${conSuHreflang.length} páginas llevan hreflang="${l}" (p. ej. ${conSuHreflang[0].slice(RAIZ.length + 1)}): vuelve a generar sin KLENDAR_WEB8_PRUEBA.`);
    if (readFileSync(join(RAIZ, 'sitemap.xml'), 'utf8').includes(`hreflang="${l}"`)) falla(`${l} está apagado pero sale en sitemap.xml.`);
  } else {
    for (const f of [`${l}.html`, `${l}/404.html`, ...estaticasEn.filter((s) => s !== '404').map((s) => `${deIngles(`/en/${s}`, l).slice(1)}.html`)]) {
      if (!existsSync(join(RAIZ, f))) falla(`${l} está encendido y falta ${f} (python build_site.py && python build_pages.py).`);
    }
    for (const p of html.filter((x) => x.slice(RAIZ.length + 1).replace(/\\/g, '/').startsWith(`${l}/`) || x.endsWith(`${l}.html`))) {
      const malas = palabraInglesa(readFileSync(p, 'utf8'), l);
      if (malas.length) falla(`${p.slice(RAIZ.length + 1)} enlaza ${malas[0]} (la palabra inglesa): en ${l} va la suya (deIngles / de_ingles).`);
    }
    // Los textos legales: su traducción informativa entera (lo que no tiene
    // traducción sale con lang="es": legal_idiomas.py --faltan) y la línea
    // «Traducción informativa…» con el enlace a la española.
    for (const s of LEGALES_EN) {
      const f = join(RAIZ, `${deIngles(`/en/${s}`, l).slice(1)}.html`);
      if (!existsSync(f)) continue;
      const h = readFileSync(f, 'utf8');
      const sin = (h.match(/<span lang="es">/g) || []).length;
      if (sin) falla(`${f.slice(RAIZ.length + 1)}: ${sin} trozos del texto legal sin traducir (python legal_idiomas.py --faltan ${l}, tradúcelos y --pon).`);
      if (!/<p class="notice">[^<]*<a href="\/[a-z-]+">/.test(h)) falla(`${f.slice(RAIZ.length + 1)}: falta la línea «Traducción informativa…» con el enlace a la española.`);
    }
  }
}
if (!ENCENDIDOS.length && !TODOS_MODO) {
  const conIdiomas = html.filter((p) => readFileSync(p, 'utf8').includes('data-idiomas="'));
  if (conIdiomas.length) falla(`Con los idiomas nuevos apagados, ${conIdiomas.length} páginas llevan data-idiomas (p. ej. ${conIdiomas[0].slice(RAIZ.length + 1)}): vuelve a generar sin KLENDAR_WEB8_PRUEBA.`);
}

// ── 2. Sin traducir ───────────────────────────────────────────────────────
const IGUALES = JSON.parse(readFileSync(join(RAIZ, 'tools/web8_iguales.json'), 'utf8'));
const informe = {};
// La española de cada página estática (lo que se escribe igual en las dos —nombres,
// licencias, dominios— no es texto de la interfaz).
const ES_DE = {
  about: '/sobre', accessibility: '/accesibilidad', faq: '/preguntas', 'for-business': '/para-negocios', 'for-organisations': '/para-entidades',
  'how-it-works': '/como-funciona', press: '/prensa', pricing: '/precios', sources: '/fuentes', status: '/estado', support: '/soporte', 'whats-new': '/novedades',
};
// Lo que es una traducción de verdad aunque se escriba igual que en español
// o en inglés (en gallego, «Descubre»): los valores de los diccionarios del
// idioma (la web pública, «Tu cuenta» y el panel).
const TRADUCIDOS = new Map();
// Y las traducciones con huecos («{0} tipos», «Quedan {n} bolsas»), con los datos dentro.
const PLANT = new Map();
function plantillasDe(l) {
  if (!PLANT.has(l)) {
    PLANT.set(l, [...traducidos(l)].filter((v) => /\{\w+\}/.test(v)).map((v) => {
      let re = '';
      v.split(/\{\w+\}/).forEach((x, i) => { re += (i ? '(.+?)' : '') + x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
      return new RegExp(`^${re}$`);
    }));
  }
  return PLANT.get(l);
}
function traducidos(l) {
  if (!TRADUCIDOS.has(l)) {
    const v = new Set();
    for (const f of [`functions/_lib/i18n/${l}.js`, `assets/cuenta/i18n/${l}.js`, `panel/i18n/${l}.js`]) {
      if (!existsSync(join(RAIZ, f))) continue;
      for (const m of readFileSync(join(RAIZ, f), 'utf8').matchAll(/^\s*"(?:[^"\\]|\\.)*"\s*:\s*("(?:[^"\\]|\\.)*"),?\s*$/gm)) {
        try { v.add(JSON.parse(m[1])); } catch { /* nada */ }
      }
    }
    TRADUCIDOS.set(l, v);
  }
  return TRADUCIDOS.get(l);
}
if (A_MIRAR.length) {
  const { webConDatos, DATOS } = await import('./_web_con_datos.mjs');
  // Los nombres de las categorías, en los ocho (en la base lo están; en los
  // datos de mentira, solo en español e inglés).
  const datos = { ...DATOS, CATEGORIAS: DATOS.CATEGORIAS.map((c) => ({ ...c, names: { ...Object.fromEntries(NUEVOS.map((l) => [l, `${c.names.es} (${l})`])), ...c.names } })) };
  // Un evento con reserva y entrada nominativa (A-141: «Named ticket» salía en inglés).
  const nominativo = datos.PLANES.find((o) => o.kind === 'future_event' && o.seats_left && o.max_seats);
  datos.PLANES = datos.PLANES.map((o) => (o === nominativo ? { ...o, reservations_enabled: true, named_tickets: true } : o));
  // Un negocio cerrado de verdad (`business_closure_state`): «Este negocio ha cerrado».
  const CERRADO = 'cerrado-de-prueba-madrid';
  const rpc = { business_closure_state: (a) => (a.p_ref === CERRADO ? { name: 'Bar Cerrado de Prueba' } : null) };
  const AMIGO = 'AbCdEfGhIjKlMnOp';
  const web = await webConDatos({ puerto: 8971, datos, rpc, entorno: { KLENDAR_WEB8_FALTAN: '1', ...(TODOS_MODO ? { KLENDAR_WEB8_PRUEBA: '1' } : {}) } });
  const neg = DATOS.NEGOCIOS[0];
  const plan = DATOS.PLANES[0];
  // [española, inglesa]: la del idioma nuevo es la inglesa con su prefijo y su palabra (`deIngles`).
  const PAGINAS = [
    ['/', '/en'], ['/descubre', '/en/discover'], ['/explorar', '/en/explore'], ['/explorar?vista=mapa', '/en/explore?view=map'],
    ['/agenda', '/en/whats-on'], ['/agenda/madrid', '/en/whats-on/madrid'], ['/hoy/madrid', '/en/today/madrid'],
    ['/coleccion/con-ninos', '/en/collection/con-ninos'], ['/ofertas/madrid', '/en/deals/madrid'], ['/provincia/madrid', '/en/province/madrid'],
    [`/o/${plan.id}`, `/en/o/${plan.id}`], [`/b/${neg.slug}`, `/en/b/${neg.slug}`],
    ['/partidos', '/en/matches'], ['/grupos', '/en/groups'], ['/guia/navidad', '/en/guide/navidad'], ['/sorteos', '/en/giveaways'],
    ['/coleccion/con-ninos/madrid', '/en/collection/con-ninos/madrid'], ['/agenda/madrid/bares', '/en/whats-on/madrid/bares'], [`/historia/o/${plan.id}`, `/en/story/o/${plan.id}`],
    ...estaticasEn.filter((s) => !LEGALES_EN.includes(s) && s !== '404').map((s) => [ES_DE[s] || null, `/en/${s}`]),
    ['/no-existe-esto', '/en/no-existe-esto'],
    [`/o/${nominativo.id}`, `/en/o/${nominativo.id}`], [`/b/${CERRADO}`, `/en/b/${CERRADO}`], [`/amigo/${AMIGO}`, `/en/friend/${AMIGO}`],
  ];
  const pide = async (ruta) => {
    const r = await fetch(web.BASE + ruta, { redirect: 'follow' });
    return { status: r.status, html: await r.text() };
  };
  const limpia = (s) => s.replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
  const textos = (h) => {
    const cuerpo = h.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
    const out = new Set();
    for (const t of cuerpo.split(/<[^>]+>/)) { const x = limpia(t); if (x && /\p{L}{2}/u.test(x)) out.add(x); }
    for (const m of cuerpo.matchAll(/\s(?:aria-label|title|placeholder|alt|data-si|data-no|data-copiado)="([^"]*)"/g)) { const x = limpia(m[1]); if (x && /\p{L}{2}/u.test(x)) out.add(x); }
    for (const m of h.matchAll(/<(?:title)>([^<]*)<\/title>|<meta (?:name="description"|property="og:title") content="([^"]*)"/g)) { const x = limpia(m[1] || m[2] || ''); if (x) out.add(x); }
    return out;
  };
  for (const [es, en] of PAGINAS) {
    const ten = await pide(en);
    const tes = es ? await pide(es) : { status: 200, html: '' };
    const sEn = textos(ten.html);
    const sEs = textos(tes.html);
    // Lo de la interfaz: lo que cambia entre español e inglés. En las páginas
    // estáticas sin pareja aquí, todo lo de la inglesa.
    const ui = new Set([...sEn].filter((x) => !sEs.has(x)).concat(es ? [...sEs].filter((x) => !sEn.has(x)) : []));
    for (const l of A_MIRAR) {
      const ruta = deIngles(en, l);
      const r = await pide(ruta);
      const lista = informe[l] ||= [];
      for (const x of palabraInglesa(r.html, l)) lista.push(`${ruta}: enlaza ${x} (la palabra inglesa)`);
      if (r.status >= 400 && ten.status < 400) { lista.push(`${ruta}: ${r.status} (en inglés, ${ten.status})`); continue; }
      if (!new RegExp(`<html lang="${l}"`).test(r.html)) { lista.push(`${ruta}: <html lang> no es "${l}"`); }
      // El canonical, a la dirección de este idioma; el JSON-LD, en este idioma.
      const canon = /<link rel="canonical" href="https:\/\/klendar\.app([^"?#]*)/.exec(r.html)?.[1];
      if (canon !== undefined && canon !== `/${l}` && !canon.startsWith(`/${l}/`)) lista.push(`${ruta}: canonical ${canon}`);
      for (const x of new Set([...r.html.matchAll(/"inLanguage"\s*:\s*"([^"]*)"/g)].map((mm) => mm[1]))) {
        if (x !== l) lista.push(`${ruta}: inLanguage "${x}"`);
      }
      const iguales = new Set([...(IGUALES['*'] || []), ...(IGUALES[l] || []), ...traducidos(l)]);
      const plantillas = plantillasDe(l);
      const reIg = [...iguales].filter((x) => String(x).startsWith('re:')).map((x) => new RegExp(x.slice(3)));
      const sin = [...textos(r.html)].filter((x) => ui.has(x) && !iguales.has(x) && !plantillas.some((re) => re.test(x)) && !reIg.some((re) => re.test(x)));
      for (const x of sin) lista.push(`${ruta}: «${x.length > 90 ? `${x.slice(0, 90)}…` : x}»`);
    }
  }
  const iFaltan = process.argv.indexOf('--faltan');
  if (iFaltan > 0) {
    const { writeFileSync } = await import('node:fs');
    const f = await (await fetch(`${web.BASE}/__web8_faltan`)).json();
    writeFileSync(process.argv[iFaltan + 1], JSON.stringify(f, null, 1));
    console.log(`faltan en los diccionarios: ${Object.entries(f).map(([l, d]) => `${l} ${Object.keys(d).length}`).join(', ') || 'nada'}`);
  }
  await web.cierra();
  for (const l of A_MIRAR) {
    const lista = [...new Set(informe[l] || [])];
    if (!lista.length) { console.log(`${l}: todo traducido.`); continue; }
    console.log(`${l}: ${lista.length} sin traducir${TODOS_MODO ? '' : ' (encendido)'}`);
    for (const x of lista.slice(0, Number(process.env.MAX || 25))) console.log(`   ${x}`);
    if (ESTRICTO) falla(`${l}: ${lista.length} textos sin traducir (node tools/web8_check.mjs --todos para la lista).`);
  }
}

if (fallos.length) {
  console.log(fallos.map((f) => `MAL: ${f}`).join('\n'));
  process.exit(1);
}
console.log(`web8_check: bien (encendidos: ${['es', 'en', ...ENCENDIDOS].join(', ')}${TODOS_MODO ? '; comprobado como si estuvieran los ocho' : ''}).`);
