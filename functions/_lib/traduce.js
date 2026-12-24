// Los textos de las páginas al vuelo en los idiomas nuevos (§4zzz-web8).
//
// Las páginas se escribieron en español e inglés con `const en = lang ===
// 'en'` y `en ? 'Inglés' : 'Español'`. Ahora `en` es `enDe(lang)`: '' en
// español, 'en' en inglés y el código del idioma ('fr'…) en uno nuevo
// encendido. Sigue siendo «verdadero» fuera del español, así que en los
// idiomas nuevos las direcciones y los parámetros son los de /en/ (con su
// prefijo), y los textos pasan por aquí:
//
//   tx(en, 'Hoy en {0}', 'Today in {0}', [city])   el texto en su idioma
//   rx(en, '/agenda', '/en/whats-on')               la dirección en su idioma
//   trObj(en, { …español }, { …inglés })            un diccionario entero
//
// Los diccionarios (`functions/_lib/i18n/<idioma>.js`) van del español al
// idioma, como los de «Tu cuenta» y el panel; lo que falte sale en inglés y
// tools/web8_check.mjs lo cuenta como sin traducir. Con el interruptor
// apagado, `en` es '' o 'en' y todo es exactamente lo de antes.

import { NUEVOS_PUBLICOS, deIngles } from './idioma.js';
// Las fechas, los números y el dinero en gallego y euskera, iguales aquí y en
// el navegador.
import '../../assets/fechas.js';
import { WEB_I18N_V } from './i18n/version.js';
import ca from './i18n/ca.js';
import gl from './i18n/gl.js';
import eu from './i18n/eu.js';
import fr from './i18n/fr.js';
import de from './i18n/de.js';
import it from './i18n/it.js';

const DIC = { ca, gl, eu, fr, de, it };

// Lo que falta en los diccionarios, para tools/web8_check.mjs: con
// KLENDAR_WEB8_FALTAN=1 (solo en local; en Cloudflare no hay `process.env`)
// se apunta cada texto sin traducir (español → inglés) y tools/serve_dev.mjs
// lo da en /__web8_faltan.
const FALTAN = typeof process !== 'undefined' && process?.env?.KLENDAR_WEB8_FALTAN === '1' ? new Map() : null;
const falta = (l, es, ing) => {
  if (!FALTAN || typeof es !== 'string' || es === ing) return;
  if (!FALTAN.has(l)) FALTAN.set(l, new Map());
  FALTAN.get(l).set(es, ing);
};
/** Para tools/serve_dev.mjs: { idioma: { español: inglés } } de lo que ha faltado. */
export const faltan = () => (FALTAN ? Object.fromEntries([...FALTAN].map(([l, m]) => [l, Object.fromEntries(m)])) : {});

// Las claves con huecos con nombre ('Quedan {n} plazas'), como en «Tu
// cuenta»: la frase con datos dentro («Quedan 4 plazas»). Se preparan una vez
// por idioma.
const PLANTILLAS = new Map();
function conPlantilla(lang, k) {
  if (!PLANTILLAS.has(lang)) {
    const lista = [];
    for (const [clave, t] of Object.entries(DIC[lang] || {})) {
      if (!/\{[a-zA-Z]\w*\}/.test(clave)) continue;
      const nombres = [];
      let re = '';
      clave.split(/\{([a-zA-Z]\w*)\}/).forEach((x, i) => {
        if (i % 2) { nombres.push(x); re += '(.+?)'; } else re += x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      });
      lista.push({ re: new RegExp(`^${re}$`), nombres, t });
    }
    PLANTILLAS.set(lang, lista);
  }
  for (const p of PLANTILLAS.get(lang)) {
    const m = p.re.exec(k);
    if (m) return p.t.replace(/\{([a-zA-Z]\w*)\}/g, (x, n) => (p.nombres.includes(n) ? m[p.nombres.indexOf(n) + 1] : x));
  }
  return undefined;
}

// Los módulos que comparten la web, «Tu cuenta» y el panel (assets/tarjeta.js,
// momentos.js, categorias.js…) traducen con `globalThis.KL_TABLA(español,
// idioma)` y ponen fechas con `globalThis.KL_LOCALE(idioma)` si existen (en
// el navegador los pone assets/i18n.js). En las Functions, aquí: solo cambian
// algo en un idioma nuevo encendido; en español, inglés o un idioma apagado
// todo queda como antes.
const LOCALES = { es: 'es-ES', en: 'en-GB', ca: 'ca-ES', gl: 'gl-ES', eu: 'eu-ES', fr: 'fr-FR', de: 'de-DE', it: 'it-IT' };
if (typeof globalThis.document === 'undefined') {
  // La tabla española (un texto, una lista, un objeto o funciones que dan
  // texto) pasada por el diccionario del idioma, como KL_TABLA de
  // assets/i18n.js (aquí, frase exacta; lo que no está se queda en español).
  if (!globalThis.KL_TABLA) {
    const CACHE = new Map();
    globalThis.KL_TABLA = (tabla, lang) => {
      if (!NUEVOS_PUBLICOS.includes(lang) || !tabla || !DIC[lang]) return tabla;
      const una = (x) => {
        const k = String(x).trim();
        if (!k || !/\p{L}/u.test(k)) return x;
        const t = DIC[lang][k] ?? conPlantilla(lang, k);
        if (t === undefined) { falta(lang, k, ''); return x; }
        return String(x).replace(k, () => t);
      };
      const pasa = (v) => {
        if (typeof v === 'string') return una(v);
        if (typeof v === 'function') return (...a) => { const r = v(...a); return typeof r === 'string' ? una(r) : r; };
        if (Array.isArray(v)) return v.map(pasa);
        if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
          const o = {};
          for (const [k, x] of Object.entries(v)) o[k] = pasa(x);
          return o;
        }
        return v;
      };
      if (typeof tabla !== 'object') return pasa(tabla);
      if (!CACHE.has(lang)) CACHE.set(lang, new WeakMap());
      const c = CACHE.get(lang);
      if (!c.has(tabla)) c.set(tabla, pasa(tabla));
      return c.get(tabla);
    };
  }
  if (!globalThis.KL_LOCALE) globalThis.KL_LOCALE = (lang) => (lang === 'en' ? 'en-GB' : NUEVOS_PUBLICOS.includes(lang) ? LOCALES[lang] : 'es-ES');
}

/** El nombre de una fila de la base en su idioma ({ es, en, fr… }): el de
 * `en` si lo tiene; si no, el inglés (fuera del español) o el español. */
export const nombreEn = (en, obj) => (obj ? (en ? obj[idi(en)] || obj.en : obj.es) : undefined);

/** '' (español), 'en' o el idioma nuevo encendido ('fr'…). */
export const enDe = (lang) => (lang === 'en' ? 'en' : NUEVOS_PUBLICOS.includes(lang) ? lang : '');

/** A-211: el manifiesto web de cada idioma (nombre, descripción y portada en
 * el suyo). `lang`: 'es', 'en' o uno de los nuevos. */
export const manifiestoHref = (lang) => (lang && lang !== 'es' && (lang === 'en' || NUEVOS_PUBLICOS.includes(lang))
  ? `/assets/manifest/${lang}.webmanifest` : '/site.webmanifest');

/** El idioma de un `en` (también los `true`/`false` de antes). */
const idi = (en) => (en === true ? 'en' : !en ? 'es' : en);

const rellena = (s, vars) => (vars ? String(s).replace(/\{(\d+)\}/g, (m, k) => (vars[k] ?? m)) : s);

/** El texto en el idioma de `en`; la clave del diccionario es el español. */
export function tx(en, es, ing, vars) {
  const l = idi(en);
  if (l === 'es') return rellena(es, vars);
  if (l === 'en') return rellena(ing, vars);
  const t = DIC[l]?.[es];
  if (t === undefined) falta(l, es, ing);
  return rellena(t ?? ing, vars);
}

// Las bases de un sorteo, desde el 15-12-2026, también en los idiomas nuevos
// (`/fr/tirage/<id>/rules`…: las escribe la base en los 8, migración
// 20261299802750 de la app), como lo demás.

/** La dirección en el idioma de `en` (`/en/x` → `/fr/x`). */
export function rx(en, es, ing) {
  const l = idi(en);
  if (l === 'es') return es;
  if (l === 'en') return ing;
  return deIngles(ing, l);
}

// `fijos`: datos que van dentro de los textos del diccionario de una página
// (el nombre de la ciudad: «Qué hacer en Madrid esta semana»). En la clave
// van como {v0}, {v1}… («Qué hacer en {v0} esta semana»).
const conHuecos = (s, fijos) => {
  let k = s;
  fijos.forEach((f, i) => { if (typeof f === 'string' && f.length > 1) k = k.split(f).join(`{v${i}}`); });
  return k;
};
const sinHuecos = (s, fijos) => String(s).replace(/\{v(\d+)\}/g, (m, i) => (fijos[i] ?? m));

// La frase con sus datos (números y textos cortos) por {0}, {1}…
const conDatos = (s, args) => {
  let k = String(s);
  args.forEach((a, i) => {
    if ((typeof a === 'number' && Number.isFinite(a)) || (typeof a === 'string' && a.length > 0 && a.length < 40)) {
      const v = String(a).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      k = k.replace(new RegExp(`(^|[^\\p{L}\\p{N}])${v}(?=$|[^\\p{L}\\p{N}])`, 'gu'), `$1{${i}}`);
    }
  });
  return k;
};

function traduceValor(l, ves, ven, fijos) {
  if (typeof ven === 'string') {
    // Lo que tenga entrada en el diccionario se traduce; si no, las
    // direcciones van a su idioma y lo demás (parámetros, claves, lo que aún
    // no está traducido) se queda como en inglés.
    const clave = typeof ves === 'string' ? conHuecos(ves, fijos) : undefined;
    const t = clave !== undefined ? DIC[l]?.[clave] : undefined;
    if (t !== undefined) return sinHuecos(t, fijos);
    if (typeof ves === 'string' && ves !== ven && !ven.startsWith('/') && /\p{L}/u.test(ves) && !/^[a-z0-9_.:=-]+$/.test(ves)) falta(l, clave, conHuecos(ven, fijos));
    if (ven.startsWith('/en')) return rx(l, typeof ves === 'string' ? ves : ven, ven);
    return ven;
  }
  if (typeof ven === 'function' && typeof ves === 'function') {
    // Con huecos: la plantilla del español con {0}, {1}… es la clave. Antes,
    // la frase de verdad con sus datos por {0}, {1}… («1 plan publicado» →
    // «{0} plan publicado»): así el singular tiene su propia clave (con «{0}»
    // solo, el español siempre da el plural).
    return (...args) => {
      let clave;
      try { clave = conHuecos(ves(...args.map((_, i) => `{${i}}`)), fijos); } catch { clave = null; }
      let deVerdad = null;
      try { deVerdad = conHuecos(conDatos(ves(...args), args), fijos); } catch { deVerdad = null; }
      const t = (typeof deVerdad === 'string' && deVerdad !== clave ? DIC[l]?.[deVerdad] : undefined)
        ?? (typeof clave === 'string' ? DIC[l]?.[clave] : undefined);
      if (FALTAN && typeof clave === 'string') {
        let ci; try { ci = conHuecos(ven(...args.map((_, i) => `{${i}}`)), fijos); } catch { ci = null; }
        if (DIC[l]?.[clave] === undefined) falta(l, clave, ci);
        // El singular de cada número, para tenerlo en el diccionario.
        args.forEach((a, k) => {
          if (typeof a !== 'number') return;
          const uno = args.map((x, i) => (i === k ? 1 : x));
          try {
            const ks = conHuecos(conDatos(ves(...uno), uno), fijos);
            if (ks !== clave && DIC[l]?.[ks] === undefined) falta(l, ks, conHuecos(conDatos(ven(...uno), uno), fijos));
          } catch { /* nada */ }
        });
      }
      return t === undefined ? ven(...args) : sinHuecos(rellena(t, args), fijos);
    };
  }
  if (Array.isArray(ven) && Array.isArray(ves)) return ven.map((v, i) => traduceValor(l, ves[i], v, fijos));
  if (ven && typeof ven === 'object' && ves && typeof ves === 'object') return traduceObj(l, ves, ven, fijos);
  return ven;
}

function traduceObj(l, es, ing, fijos) {
  const out = {};
  for (const k of Object.keys(ing)) out[k] = traduceValor(l, es[k], ing[k], fijos);
  for (const k of Object.keys(es)) if (!(k in out)) out[k] = es[k];
  return out;
}

/** Un diccionario de la página ({ clave: texto }) en el idioma de `en`;
 * `fijos`, los datos que lleva dentro (ver `conHuecos`). */
export function trObj(en, es, ing, fijos = []) {
  const l = idi(en);
  if (l === 'es') return es;
  if (l === 'en') return ing;
  return traduceObj(l, es, ing, fijos);
}

// Los módulos compartidos con frases con datos y direcciones dentro
// (assets/rrpp-enlace.js): lo mismo que `KL_WEB.o` y `KL_WEB.r` en el
// navegador, con el idioma que se le pide.
if (typeof globalThis.document === 'undefined') {
  globalThis.KL_OBJ ||= (es, ing, lang) => trObj(enDe(lang), es, ing);
  globalThis.KL_RUTA ||= (es, ing, lang) => rx(enDe(lang), es, ing);
}

// Los formateadores, uno por idioma y número de decimales (crear uno por
// número es lo caro; RUNBOOK §4zzz-cpu-web).
const DECIMALES = new Map();
/** Un número con sus decimales en el idioma de la página: «4,5», «1.2». */
export function decimal(n, lang, dec = 1) {
  const k = `${lang}|${dec}`;
  if (!DECIMALES.has(k)) DECIMALES.set(k, new Intl.NumberFormat(globalThis.KL_LOCALE(lang), { minimumFractionDigits: dec, maximumFractionDigits: dec }));
  return DECIMALES.get(k).format(Number(n));
}
/** Unos kilómetros: «1,2 km» («1.2 km» en inglés), con espacio que no se parte. */
export const kilometros = (km, lang, dec = 1) => `${decimal(Number(km.toFixed(dec)), lang, dec)}\u00a0km`;

/** En el <head> de una página en un idioma nuevo encendido: el diccionario
 * del navegador y assets/web-idioma.js (antes que los demás scripts). En
 * español e inglés, nada. */
export const scriptsIdioma = (lang) => (NUEVOS_PUBLICOS.includes(lang)
  ? `${String.fromCharCode(10)}<script src="/assets/web-i18n/${lang}.js?v=${WEB_I18N_V}"></script><script src="/assets/web-idioma.js?v=${WEB_I18N_V}"></script>`
  : '');

/** Para las comprobaciones: los diccionarios. */
export const DICCIONARIOS = DIC;
