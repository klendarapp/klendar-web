// Ninguna frase de la web sin traducir (Iván, 24-12): se lee el código, no lo
// que sale con unos datos de mentira, así que también cuenta lo que solo se ve
// a veces («Aplazado», «Se repite: …», «Queda {0} plaza»).
//
//   node --expose-internals tools/frases_idiomas_check.mjs             falla si falta alguna
//   … --faltan faltan.json    lo que falta, para python tools/web8_dic.py
//                             ({idioma: {español: inglés}})
//   … --raras                 además, las frases que no se han podido leer solas
//
// (Los guiones de instalación no traen un lector de JavaScript: se usa acorn,
// el que lleva dentro Node; de ahí `--expose-internals`. Sin él, la prueba se
// vuelve a lanzar sola con esa opción.)
//
// Lo que mira, en las páginas al vuelo (functions/) y en los scripts de la web
// pública (assets/):
//  1. `tx(en, es, ing)` y `KLW.t(en, es, ing)`: la frase española está en los
//     seis diccionarios (functions/_lib/i18n/), también cada variante de un
//     `n === 1 ? … : …`.
//  2. `trObj(en, ES, EN)`, `KLW.o(en, ES, EN)` y `KL_OBJ(ES, EN, lang)`: cada
//     texto y cada función con su plantilla («{0} planes») y su singular.
//  3. Las tablas de los módulos compartidos (`KL_TABLA(T.es, lang)`).
//  4. Que nadie elija entre español e inglés a mano: `en ? 'Inglés' :
//     'Español'` o `T[en ? 'en' : 'es']` dejan los otros seis en inglés (o en
//     español). Una palabra que no se traduce (una dirección, un parámetro…)
//     va en `NO_ES_TEXTO`, con su motivo.
//  5. La tele (tv/tv.js): las ocho tablas, con las mismas claves.
// «Tu cuenta» y el panel tienen su propia lista: tools/i18n_missing.py --lang all.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';

if (!process.execArgv.includes('--expose-internals')) {
  const r = spawnSync(process.execPath, ['--expose-internals', fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}
const require = createRequire(import.meta.url);
const acorn = require('internal/deps/acorn/acorn/dist/acorn');
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const { DICCIONARIOS: DIC } = await import(pathToFileURL(join(RAIZ, 'functions/_lib/traduce.js')).href);
const NUEVOS = ['ca', 'gl', 'eu', 'fr', 'de', 'it'];

// Lo que cambia entre español e inglés y no es un texto que se lea.
const NO_ES_TEXTO = [
  [/^[/#?&]/, 'una dirección o un parámetro'],
  [/^(https?:|\.\/)/, 'una dirección'],
  [/^[a-z-]*=[^ ]*$/, 'un parámetro («cuando=hoy»)'],
  [/^[a-z]{2}[_-][A-Z]{2}$/, 'un código de idioma («es-ES»)'],
  [/^(es|en)$/, 'un código de idioma'],
  [/^[\w.-]+\.(png|svg|webmanifest|js|css|jpg|webp)$/, 'un fichero'],
];
// Las palabras de la dirección que cambian entre español e inglés (las demás
// lenguas usan las inglesas): `en ? 'city' : 'ciudad'`.
const PARAMETROS = new Set(['cell/celda', 'search/buscar', 'city/ciudad', 'places/sitios', 'visit/visita', 'when/cuando', 'type/tipo', 'now/ahora']);
// Las tablas de nombres y valores de los parámetros, y las que ya no llegan a
// ninguna otra lengua.
const NO_TABLA = /^(CLAVES|CUANDO|TIPO|CARNE_URL|compartido|datos|cats|SITIO_ES)$/;
const texto = (s) => typeof s === 'string' && /\p{L}/u.test(s.replace(/\{\w+\}/g, '')) && !NO_ES_TEXTO.some(([re]) => re.test(s.trim()));

const faltan = Object.fromEntries(NUEVOS.map((l) => [l, new Map()]));
const donde = new Map();
const aMano = [];
const raras = [];
const sinHueco = [];
let miradas = 0;
const plantillas = {};
const conPlantilla = (l, k) => {
  plantillas[l] ||= Object.keys(DIC[l]).filter((c) => /\{[a-zA-Z]\w*\}/.test(c))
    .map((c) => new RegExp(`^${c.split(/\{[a-zA-Z]\w*\}/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)')}$`));
  return plantillas[l].some((re) => re.test(k));
};
const apunta = (es, ing, sitio, { recorta = false, plantilla = false } = {}) => {
  if (!texto(es) || (es === ing && !plantilla)) return;
  miradas++;
  for (const l of NUEVOS) {
    if (DIC[l][es] !== undefined || (recorta && DIC[l][es.trim()] !== undefined) || (plantilla && conPlantilla(l, es.trim().replace(/\{\w+\}/g, 'Aaa')))) continue;
    faltan[l].set(es, ing ?? '');
    donde.set(es, sitio);
  }
};

// ── Leer una expresión sin ejecutarla ─────────────────────────────────────
// Los textos que puede dar: una cadena, un `a ? b : c` (los dos), una suma…
// `null` si lleva algo que no se sabe.
function valores(n, consts, fijos = {}) {
  if (!n) return null;
  if (n.type === 'Literal') return typeof n.value === 'string' || typeof n.value === 'number' ? [String(n.value)] : n.value === null ? [''] : null;
  if (n.type === 'TemplateLiteral') {
    let r = [''];
    for (let i = 0; i < n.quasis.length; i++) {
      r = r.map((x) => x + n.quasis[i].value.cooked);
      if (i < n.expressions.length) {
        const v = valores(n.expressions[i], consts, fijos);
        if (!v) return null;
        r = r.flatMap((x) => v.map((y) => x + y));
      }
    }
    return r;
  }
  if (n.type === 'ConditionalExpression') { const a = valores(n.consequent, consts, fijos); const b = valores(n.alternate, consts, fijos); return a && b ? [...a, ...b] : null; }
  if (n.type === 'LogicalExpression') { const a = valores(n.left, consts, fijos); const b = valores(n.right, consts, fijos); return a && b ? [...a, ...b] : null; }
  if (n.type === 'BinaryExpression' && n.operator === '+') { const a = valores(n.left, consts, fijos); const b = valores(n.right, consts, fijos); return a && b ? a.flatMap((x) => b.map((y) => x + y)) : null; }
  if (n.type === 'Identifier' && n.name in fijos) return [fijos[n.name]];
  if (n.type === 'Identifier' && consts.has(n.name)) { const c = consts.get(n.name); return c === n ? null : valores(c, new Map([...consts].filter(([k]) => k !== n.name)), fijos); }
  return null;
}
// Un objeto o una función del código, de verdad (con lo de fuera, de mentira).
function evalua(src, consts, fuente, prof = 0, fijos = {}) {
  const nada = () => new Proxy(function () {}, {
    get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? undefined : typeof k === 'symbol' ? undefined : k === 'length' ? 0 : nada()),
    apply: () => nada(), construct: () => nada(),
  });
  const ambito = new Proxy({}, {
    has: (t, k) => typeof k === 'string' && !(k in globalThis),
    get: (t, k) => {
      if (typeof k !== 'string') return undefined;
      if (k in fijos) return fijos[k];
      const c = consts.get(k);
      if (c && prof < 4 && c.type !== 'Identifier') { try { return evalua(fuente.slice(c.start, c.end), consts, fuente, prof + 1, fijos); } catch { /* de mentira */ } }
      return nada();
    },
  });
  return vm.runInThisContext(`(function (A) { with (A) { return (${src}); } })`)(ambito);
}
const nParams = (f) => Math.max(f.length, (/^[^(]*\(([^)]*)\)/.exec(String(f))?.[1] || '').split(',').filter((x) => x.trim()).length, /^\s*\w+\s*=>/.test(String(f)) ? 1 : 0);
function comparaValor(ves, ven, sitio, modo) {
  if (typeof ves === 'string') { if (ven === undefined || typeof ven === 'string') apunta(ves, ven, sitio, modo); return; }
  if (typeof ves === 'function') {
    const n = nParams(ves);
    const prueba = (f, args) => { try { const r = f(...args); return typeof r === 'string' ? r : null; } catch { return null; } };
    // Con cada dato por su hueco, con números de verdad (el plural de un
    // `n > 1`) y con un 1 en cada sitio (el singular).
    const NUM = [40, 70, 90, 60, 80];
    const claves = (f, h) => {
      const aHuecos = (k, vs) => (k === null ? null : vs.reduce((x, v, i) => x.replace(new RegExp(`(^|[^\\p{L}\\p{N}{])${v}(?=$|[^\\p{L}\\p{N}}])`, 'gu'), `$1${h[i]}`), k));
      const nums = h.map((_, i) => NUM[i]);
      // Si la plantilla con ese 1 puesto ya da la frase («{0}/{1}»), no hace
      // falta otra: el singular solo se pide cuando cambia algo más.
      const conUno = (i) => { const r = prueba(f, h.map((x, j) => (j === i ? 1 : x))); return r !== null && r === prueba(f, h)?.replaceAll(h[i], '1') ? null : r; };
      const out = [prueba(f, h), aHuecos(prueba(f, nums), nums), ...h.map((_, i) => conUno(i)), prueba(f, h.map(() => 1))];
      return modo.tabla ? out : out.slice(0, -1).map((k, i) => (i < 2 || k === null ? k : k.replace(/(^|[^\p{L}\p{N}{])1(?=$|[^\p{L}\p{N}}])/gu, `$1${h[i - 2] ?? h[0]}`)));
    };
    if (modo.tabla) {
      const nombres = (/^\s*(?:function\s*\w*\s*)?\(?([^)=]*)\)?\s*(?:=>|\{)/.exec(String(ves))?.[1] || '').split(',').map((x) => x.trim()).filter((x) => /^\w+$/.test(x));
      const h = (nombres.length === n ? nombres : Array.from({ length: n }, (_, i) => 'abcdef'[i])).map((x) => `{${x}}`);
      const [ks, ki] = [claves(ves, h), typeof ven === 'function' ? claves(ven, h) : []];
      if (ks.every((k) => k === null)) { raras.push(`${sitio}: ${String(ves).slice(0, 110)}`); return; }
      ks.forEach((k, i) => { if (k !== null) apunta(k, ki[i], sitio, { plantilla: true, recorta: true }); });
      return;
    }
    const huecos = Array.from({ length: n }, (_, i) => `{${i}}`);
    const [ks, ki] = [claves(ves, huecos), typeof ven === 'function' ? claves(ven, huecos) : []];
    if (ks.every((k) => k === null)) { raras.push(`${sitio}: ${String(ves).slice(0, 110)}`); return; }
    ks.forEach((k, i) => { if (k !== null && !/undefined|NaN/.test(k)) apunta(k, ki[i], sitio, modo); });
    return;
  }
  if (Array.isArray(ves)) { ves.forEach((v, i) => comparaValor(v, ven?.[i], sitio, modo)); return; }
  if (ves && typeof ves === 'object') for (const k of Object.keys(ves)) comparaValor(ves[k], ven?.[k], sitio, modo);
}

// Si la clave de una tabla compartida se usa en la web pública (`S.title`,
// `S['title']`). En una tabla de nombres (`NOMBRES[deporte]`), todas.
const publico = () => (publico.txt ||= ficheros.map((f) => readFileSync(f, 'utf8')).join('\n'));
const seLee = (k, de) => de !== 'T' || new RegExp(`\\.${k.replace(/\$/g, '\\$')}\\b|\\['${k}'\\]`).test(publico());

// ── Recorrer un fichero ───────────────────────────────────────────────────
const nombre = (n) => (n.type === 'Identifier' ? n.name : n.type === 'MemberExpression' && !n.computed ? `${nombre(n.object)}.${n.property.name}` : n.type === 'MemberExpression' ? `${nombre(n.object)}[]` : '');
const esEn = (t) => {
  if (t.type === 'Identifier') return /^(en|EN|ingles|isEn|esIngles)$/.test(t.name);
  if (t.type === 'UnaryExpression' && t.operator === '!') return esEn(t.argument) || (t.argument.type === 'Identifier' && /^(es|ES)$/.test(t.argument.name));
  if (t.type === 'BinaryExpression' && /^[!=]==?$/.test(t.operator)) return [t.left, t.right].some((x) => x.type === 'Literal' && /^(en|es)$/.test(x.value)) && [t.left, t.right].some((x) => /(^|\.)(lang|LANG|l|idioma|en|pedido)$/.test(nombre(x)));
  if (t.type === 'MemberExpression') return /\.(en|EN)$/.test(nombre(t));
  return false;
};
function mira(ruta) {
  const fuente = readFileSync(ruta, 'utf8');
  const corto = relative(RAIZ, ruta).replace(/\\/g, '/');
  const ast = acorn.parse(fuente, { ecmaVersion: 'latest', sourceType: /\b(import|export)\b[^\n]*(from|\{|const|function|async|default)/.test(fuente) && corto.startsWith('functions') ? 'module' : 'script', locations: true, allowReturnOutsideFunction: true });
  const consts = new Map();
  const nodos = [];
  (function baja(n, padres) {
    if (!n || typeof n.type !== 'string') return;
    nodos.push([n, padres]);
    if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && n.init) consts.set(n.id.name, n.init);
    const hijos = [...padres, n];
    for (const k of Object.keys(n)) {
      if (k === 'type' || k === 'loc') continue;
      const v = n[k];
      if (Array.isArray(v)) v.forEach((x) => x && baja(x, hijos)); else if (v && typeof v === 'object' && typeof v.type === 'string') baja(v, hijos);
    }
  })(ast, []);
  const sitioDe = (n) => `${corto}:${n.loc.start.line}`;
  // El objeto que hay detrás de un nombre: `T`, `T.es`… (null si no se sabe).
  const nodoDe = (n) => {
    if (n?.type === 'Identifier') return consts.has(n.name) ? nodoDe(consts.get(n.name)) : null;
    if (n?.type === 'MemberExpression') {
      const de = nodoDe(n.object);
      const k = n.computed ? null : n.property.name;
      return de?.type === 'ObjectExpression' && k ? nodoDe(de.properties.find((x) => (x.key?.name ?? x.key?.value) === k)?.value) : null;
    }
    return n || null;
  };
  // Lo mismo que `comparaValor`, pero leyendo el código: en un `fav ? 'A' :
  // 'B'` cuentan las dos, y un dato metido en la frase sin su hueco se ve.
  function comparaNodo(es, ing, donde, modo, fijos) {
    if (!es) return;
    if (es.type === 'ObjectExpression') {
      const de = (o, k) => (o?.type === 'ObjectExpression' ? o.properties.find((x) => (x.key?.name ?? x.key?.value) === k)?.value : null);
      for (const p of es.properties) {
        if (p.type === 'SpreadElement') comparaNodo(nodoDe(p.argument), null, donde, modo, fijos);
        else comparaNodo(p.value, de(ing, p.key.name ?? p.key.value), donde, modo, fijos);
      }
      return;
    }
    if (es.type === 'ArrayExpression') { es.elements.forEach((x, i) => comparaNodo(x, ing?.elements?.[i], donde, modo, fijos)); return; }
    if (/Function/.test(es.type)) { comparaValor(valorDe(es, fijos), ing && /Function/.test(ing.type) ? valorDe(ing, fijos) : undefined, donde(es), modo); return; }
    const vs = valores(es, consts, fijos);
    if (!vs) {
      if (es.type === 'TemplateLiteral' || es.type === 'ConditionalExpression' || es.type === 'BinaryExpression') sinHueco.push(`${donde(es)}: ${fuente.slice(es.start, es.end).replace(/\s+/g, ' ').slice(0, 150)}`);
      return;
    }
    const vi = (ing && valores(ing, consts, fijos)) || [];
    vs.forEach((x, i) => apunta(x, vi.length === vs.length ? vi[i] : vi[0], donde(es), modo));
  }
  const valorDe = (n, fijos) => evalua(fuente.slice(n.start, n.end), consts, fuente, 0, fijos);
  for (const [n] of nodos) {
    if (n.type !== 'CallExpression') continue;
    const f = nombre(n.callee);
    const s = sitioDe(n);
    if (/^(tx|t8|KLW\.t|globalThis\.KLW\.t|window\.KLW\.t|KL_WEB\.t|globalThis\.KL_WEB\.t)$/.test(f) && n.arguments.length >= 3) {
      const es = valores(n.arguments[1], consts);
      const ing = valores(n.arguments[2], consts);
      if (!es) { if (!/^(es|sp)$/.test(nombre(n.arguments[1]))) raras.push(`${s}: ${fuente.slice(n.start, n.end).replace(/\s+/g, ' ').slice(0, 150)}`); continue; }
      es.forEach((x, i) => apunta(x, ing && ing.length === es.length ? ing[i] : ing?.[0], s, { recorta: f !== 'tx' }));
    }
    const o = /^(trObj|KLW\.o|globalThis\.KLW\.o|window\.KLW\.o|KL_WEB\.o)$/.test(f) ? [1, 2] : /(^|\.)KL_OBJ$/.test(f) ? [0, 1] : null;
    if (o && n.arguments.length > o[1]) {
      try {
        // Los datos que lleva dentro (el nombre de la ciudad): {v0}, {v1}…
        const fijos = Object.fromEntries((n.arguments[3]?.elements || []).map((x, k) => [nombre(x), `{v${k}}`]));
        const [es, ing] = o.map((k) => nodoDe(n.arguments[k]));
        // `TEXTOS[que].es`: la tabla se mira entera más abajo.
        if (es) comparaNodo(es, ing, sitioDe, { recorta: f !== 'trObj' }, fijos);
      } catch (e) { raras.push(`${s}: ${f}(…): ${e.message}`); }
    }
    if (/(^|\.)KL_TABLA$/.test(f) && n.arguments.length) {
      try { const es = valorDe(n.arguments[0]); if (typeof es === 'object' || typeof es === 'string') comparaValor(es, undefined, s, { tabla: true, recorta: true, plantilla: true }); } catch (e) { raras.push(`${s}: KL_TABLA: ${e.message}`); }
    }
  }
  // Cualquier tabla `{ es: …, en: … }`, la elija quien la elija.
  for (const [n, padres] of nodos) {
    if (n.type !== 'ObjectExpression') continue;
    const claves = new Map(n.properties.filter((x) => x.key).map((x) => [x.key.name ?? x.key.value, x.value]));
    if (!claves.has('es') || !claves.has('en') || claves.has('fr')) continue;
    const de = padres.findLast((p) => p.type === 'VariableDeclarator')?.id.name || '';
    if (NO_TABLA.test(de) || padres.some((p) => p.type === 'ObjectExpression' && p.properties.some((x) => /^(es|en)$/.test(x.key?.name)))) continue;
    // Con `klBi` (assets/i18n.js y los módulos compartidos con «Tu cuenta» y
    // el panel) se busca la frase ya escrita; con los demás, la plantilla. De
    // esos módulos, solo lo que se lee en la web pública (`S.clave`): lo del
    // panel y «Tu cuenta» está en sus diccionarios (tools/i18n_missing.py).
    const tabla = /\bklBi = /.test(fuente);
    try {
      const [es, ing] = [valorDe(claves.get('es')), valorDe(claves.get('en'))];
      if (tabla && es && typeof es === 'object' && !Array.isArray(es)) { for (const k of Object.keys(es)) if (seLee(k, de)) comparaValor(es[k], ing?.[k], sitioDe(n), { tabla, recorta: true }); } else comparaValor(es, ing, sitioDe(n), { tabla, recorta: true });
    } catch (e) { raras.push(`${sitioDe(n)}: { es, en }: ${e.message}`); }
  }
  // Elegir a mano entre español e inglés.
  for (const [n, padres] of nodos) {
    if (n.type !== 'MemberExpression' || !n.computed || n.object.type !== 'Identifier' || !/^(lang|LANG|l|idioma)$/.test(nombre(n.property)) || NO_TABLA.test(n.object.name)) continue;
    const c = consts.get(n.object.name);
    if (c?.type !== 'ObjectExpression') continue;
    const claves = c.properties.map((x) => x.key?.name ?? x.key?.value);
    if (corto !== 'assets/rrpp-enlace.js' && claves.includes('es') && claves.includes('en') && !claves.includes('fr') && !padres.some((p) => p.type === 'ArrowFunctionExpression' && p.params.length > 4)) aMano.push([sitioDe(n), `${fuente.slice(n.start, n.end)} (la tabla solo tiene es y en)`]);
  }
  for (const [n, padres] of nodos) {
    const dentroDeTx = padres.some((p) => p.type === 'CallExpression' && /^(tx|trObj|rx|KLW\.[tor]|Object\.freeze)$/.test(nombre(p.callee)));
    if (n.type === 'ConditionalExpression' && esEn(n.test) && !dentroDeTx) {
      const vs = [n.consequent, n.alternate].map((x) => valores(x, new Map()));
      const plano = (x) => (x.type === 'TemplateLiteral' ? [x.quasis.map((q) => q.value.cooked).join('{}')] : null);
      const [a, b] = [vs[0] || plano(n.consequent), vs[1] || plano(n.alternate)];
      if (a && b && [...a, ...b].some(texto) && a.join() !== b.join() && !PARAMETROS.has(`${a}/${b}`) && !PARAMETROS.has(`${b}/${a}`)) aMano.push([sitioDe(n), fuente.slice(n.start, n.end).replace(/\s+/g, ' ').slice(0, 170)]);
      if (a && b && a.join() === 'en' && b.join() === 'es' && padres.at(-1)?.type === 'MemberExpression' && !NO_TABLA.test(nombre(padres.at(-1).object)) && !/recupera-zona/.test(corto)) aMano.push([sitioDe(n), fuente.slice(padres.at(-1).start, padres.at(-1).end)]);
    }
  }
}
const ficheros = [];
const lista = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (!/^(i18n|web-i18n|vendor|cuenta|manifest|node_modules)$/.test(f)) lista(p); } else if (f.endsWith('.js') && !/\.min\.js$/.test(f)) ficheros.push(p); } };
lista(join(RAIZ, 'functions'));
lista(join(RAIZ, 'assets'));
const errores = [];
// La tele: cada idioma con las mismas claves que el español, ninguna en
// inglés ni en español, y ningún texto suelto fuera de las tablas.
// Las palabras que se escriben igual en dos idiomas.
const TELE_IGUAL = new Set(['ca:flash', 'ca:gratis', 'gl:flash', 'gl:evento', 'gl:quedan', 'gl:bolsas', 'gl:organiza', 'de:evento', 'de:gratis', 'it:evento', 'it:gratis']);
{
  const fuente = readFileSync(join(RAIZ, 'tv/tv.js'), 'utf8');
  const ast = acorn.parse(fuente, { ecmaVersion: 'latest', sourceType: 'script', locations: true });
  const tablas = {};
  const sueltos = [];
  (function baja(n) {
    if (!n || typeof n.type !== 'string') return;
    if (n.type === 'VariableDeclarator' && /^T_[A-Z]{2}$/.test(n.id.name || '')) { tablas[n.id.name.slice(2).toLowerCase()] = evalua(fuente.slice(n.init.start, n.init.end), new Map(), fuente); return; }
    if (n.type === 'Literal' && typeof n.value === 'string') sueltos.push([n.value.replace(/<[^>]*>/g, ' ').trim(), n.loc.start.line]);
    for (const k of Object.keys(n)) { const v = n[k]; if (Array.isArray(v)) v.forEach(baja); else if (v && typeof v === 'object' && k !== 'loc') baja(v); }
  })(ast);
  const da = (v, x) => (typeof v === 'function' ? v(...Array.from({ length: v.length }, (_, i) => (v.length === 1 && typeof x === 'number' ? x : `{${i}}`))) : v);
  for (const l of ['es', 'en', ...NUEVOS]) {
    if (!tablas[l]) { errores.push(`tv/tv.js: falta la tabla de «${l}»`); continue; }
    for (const k of new Set([...Object.keys(tablas.es), ...Object.keys(tablas[l])])) {
      miradas++;
      if (tablas[l][k] === undefined || tablas.es[k] === undefined) { errores.push(`tv/tv.js: «${k}» no está en ${tablas.es[k] === undefined ? 'es' : l}`); continue; }
      for (const x of [1, 4]) {
        const [es, en, t] = [tablas.es, tablas.en, tablas[l]].map((T) => da(T[k], x));
        if (texto(t) && l !== 'es' && l !== 'en' && (t === es || t === en) && !TELE_IGUAL.has(`${l}:${k}`)) { errores.push(`tv/tv.js: «${k}» en ${l} está en ${t === es ? 'español' : 'inglés'}: «${t}»`); break; }
      }
    }
  }
  for (const [s, linea] of sueltos) if (/^\p{Lu}\p{Ll}+ \p{L}+/u.test(s) || /[áéíóúñ¿¡]/.test(s)) errores.push(`tv/tv.js:${linea}: un texto suelto fuera de las tablas: «${s}»`);
}
for (const f of ficheros) { try { mira(f); } catch (e) { errores.push(`${relative(RAIZ, f)}: no se ha podido leer (${e.message})`); } }

const i = process.argv.indexOf('--faltan');
if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify(Object.fromEntries(NUEVOS.map((l) => [l, Object.fromEntries(faltan[l])])), null, 1));
const todas = new Map();
for (const l of NUEVOS) for (const [k, ing] of faltan[l]) { if (!todas.has(k)) todas.set(k, { ing, ls: [] }); todas.get(k).ls.push(l); }
for (const [k, { ing, ls }] of todas) console.log(`SIN TRADUCIR (${ls.length === 6 ? 'los seis' : ls.join(', ')}) ${donde.get(k)}: «${k}» · ${ing}`);
for (const [s, c] of aMano) console.log(`A MANO ${s}: ${c}`);
for (const e of sinHueco) console.log(`DATO SIN HUECO ${e} (va en el cuarto argumento de trObj)`);
for (const e of errores) console.log(`MAL: ${e}`);
if (process.argv.includes('--raras')) for (const r of raras) console.log(`RARA ${r}`);
console.log(`${ficheros.length} ficheros, ${miradas} frases; sin traducir ${todas.size}, a mano ${aMano.length}, con un dato sin hueco ${sinHueco.length}, no leídas ${raras.length}`);
process.exit(todas.size || aMano.length || sinHueco.length || errores.length ? 1 : 0);
