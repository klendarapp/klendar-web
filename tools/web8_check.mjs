// La web pública en los 8 idiomas (RUNBOOK §4zzz-web8): que el interruptor
// (`IDIOMAS_PUBLICOS`, functions/_lib/idioma.js) y lo generado cuadren, y
// que ninguna página pública quede sin traducir en un idioma encendido.
//
//   node tools/web8_check.mjs            el interruptor tal cual (en el pre-push)
//   node tools/web8_check.mjs --todos    como si estuviera encendido (los ocho):
//                                        cuánto falta por traducir, sin fallar
//   node tools/web8_check.mjs --todos --estricto   … y falla si falta algo
//   SOLO=fr,de node tools/web8_check.mjs --todos   solo esos idiomas
//
// 1. Lo generado (sin servidor, menos de 1 s): con un idioma apagado no hay
//    nada suyo (`fr.html`, `fr/…`, hreflang="fr" en el HTML ni en
//    sitemap.xml, `data-idiomas` en la cabecera); con uno encendido, su
//    portada, su 404 y sus páginas estáticas (las de /en/ menos los textos
//    legales, que no se traducen) existen. Lo que se genera con
//    KLENDAR_WEB8_PRUEBA=1 (la prueba en local) no puede subirse así.
// 2. Sin traducir (con los idiomas encendidos o `--todos`; la web local con
//    datos de mentira, tools/_web_con_datos.mjs, unos 20 s): cada página se
//    pinta en español, en inglés y en el idioma; los textos de la interfaz
//    son los que cambian entre español e inglés (los datos —nombres,
//    títulos— salen iguales en los dos), y ninguno de ellos puede salir tal
//    cual en otro idioma, salvo los que se escriben igual (tools/web8_iguales.json).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const TODOS_MODO = args.has('--todos');
const ESTRICTO = args.has('--estricto') || !TODOS_MODO;
if (TODOS_MODO) process.env.KLENDAR_WEB8_PRUEBA = '1';
const idioma = await import(pathToFileURL(join(RAIZ, 'functions/_lib/idioma.js')).href);
const { NUEVOS } = idioma;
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
for (const l of NUEVOS) {
  const encendido = INTERRUPTOR.includes(l);
  if (!encendido) {
    if (existsSync(join(RAIZ, `${l}.html`)) || existsSync(join(RAIZ, l))) falla(`${l} está apagado pero hay páginas suyas (${l}.html o ${l}/): ¿se generó con KLENDAR_WEB8_PRUEBA=1? Vuelve a generar sin ella.`);
    const conSuHreflang = html.filter((p) => readFileSync(p, 'utf8').includes(`hreflang="${l}"`));
    if (conSuHreflang.length) falla(`${l} está apagado pero ${conSuHreflang.length} páginas llevan hreflang="${l}" (p. ej. ${conSuHreflang[0].slice(RAIZ.length + 1)}): vuelve a generar sin KLENDAR_WEB8_PRUEBA.`);
    if (readFileSync(join(RAIZ, 'sitemap.xml'), 'utf8').includes(`hreflang="${l}"`)) falla(`${l} está apagado pero sale en sitemap.xml.`);
  } else {
    for (const f of [`${l}.html`, `${l}/404.html`, ...estaticasEn.filter((s) => s !== '404' && !LEGALES_EN.includes(s)).map((s) => `${l}/${s}.html`)]) {
      if (!existsSync(join(RAIZ, f))) falla(`${l} está encendido y falta ${f} (python build_site.py && python build_pages.py).`);
    }
    for (const s of LEGALES_EN) if (existsSync(join(RAIZ, l, `${s}.html`))) falla(`${l}/${s}.html no debe existir: los textos legales no se traducen.`);
  }
}
if (!ENCENDIDOS.length) {
  const conIdiomas = html.filter((p) => readFileSync(p, 'utf8').includes('data-idiomas="'));
  if (conIdiomas.length) falla(`Con los idiomas nuevos apagados, ${conIdiomas.length} páginas llevan data-idiomas (p. ej. ${conIdiomas[0].slice(RAIZ.length + 1)}): vuelve a generar sin KLENDAR_WEB8_PRUEBA.`);
}

// ── 2. Sin traducir ───────────────────────────────────────────────────────
const IGUALES = JSON.parse(readFileSync(join(RAIZ, 'tools/web8_iguales.json'), 'utf8'));
const informe = {};
if (A_MIRAR.length) {
  const { webConDatos, DATOS } = await import('./_web_con_datos.mjs');
  // Los nombres de las categorías, en los ocho (en la base lo están; en los
  // datos de mentira, solo en español e inglés).
  const datos = { ...DATOS, CATEGORIAS: DATOS.CATEGORIAS.map((c) => ({ ...c, names: { ...Object.fromEntries(NUEVOS.map((l) => [l, `${c.names.es} (${l})`])), ...c.names } })) };
  const web = await webConDatos({ puerto: 8971, datos, entorno: TODOS_MODO ? { KLENDAR_WEB8_PRUEBA: '1' } : {} });
  const neg = DATOS.NEGOCIOS[0];
  const plan = DATOS.PLANES[0];
  // [española, inglesa]: la del idioma nuevo es la inglesa con su prefijo.
  const PAGINAS = [
    ['/', '/en'], ['/descubre', '/en/discover'], ['/explorar', '/en/explore'], ['/explorar?vista=mapa', '/en/explore?view=map'],
    ['/agenda', '/en/whats-on'], ['/agenda/madrid', '/en/whats-on/madrid'], ['/hoy/madrid', '/en/today/madrid'],
    ['/coleccion/con-ninos', '/en/collection/con-ninos'], ['/ofertas/madrid', '/en/deals/madrid'], ['/provincia/madrid', '/en/province/madrid'],
    [`/o/${plan.id}`, `/en/o/${plan.id}`], [`/b/${neg.slug}`, `/en/b/${neg.slug}`],
    ['/partidos', '/en/matches'], ['/grupos', '/en/groups'], ['/guia/navidad', '/en/guide/navidad'],
    ...estaticasEn.filter((s) => !LEGALES_EN.includes(s) && s !== '404').map((s) => [null, `/en/${s}`]),
    ['/no-existe-esto', '/en/no-existe-esto'],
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
  const enPrefijo = (en, l) => en.replace(/^\/en(?=[/?#]|$)/, `/${l}`);
  for (const [es, en] of PAGINAS) {
    const ten = await pide(en);
    const tes = es ? await pide(es) : { status: 200, html: '' };
    const sEn = textos(ten.html);
    const sEs = textos(tes.html);
    // Lo de la interfaz: lo que cambia entre español e inglés. En las páginas
    // estáticas sin pareja aquí, todo lo de la inglesa.
    const ui = new Set([...sEn].filter((x) => !sEs.has(x)).concat(es ? [...sEs].filter((x) => !sEn.has(x)) : []));
    for (const l of A_MIRAR) {
      const ruta = enPrefijo(en, l);
      const r = await pide(ruta);
      const lista = informe[l] ||= [];
      if (r.status >= 400 && ten.status < 400) { lista.push(`${ruta}: ${r.status} (en inglés, ${ten.status})`); continue; }
      if (!new RegExp(`<html lang="${l}"`).test(r.html)) { lista.push(`${ruta}: <html lang> no es "${l}"`); }
      const iguales = new Set([...(IGUALES['*'] || []), ...(IGUALES[l] || [])]);
      const sin = [...textos(r.html)].filter((x) => ui.has(x) && !iguales.has(x));
      for (const x of sin) lista.push(`${ruta}: «${x.length > 90 ? `${x.slice(0, 90)}…` : x}»`);
    }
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
