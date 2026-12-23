// Motor de traducción de «Tu cuenta», del panel y de administración.
//
// Las tres herramientas se escribieron en español y con las frases dentro del
// HTML. En vez de reescribirlas enteras (y arriesgarse a romper lo que
// funciona), se traduce **lo que se ve**: después de pintar cada pantalla se
// recorren los textos y se cambian por su equivalente. Lo que no esté en el
// diccionario se queda en español: feo, pero nunca un hueco en blanco.
//
// Idiomas: español (la fuente), inglés (diccionario dentro de cada
// herramienta: `makeI18N(EN)`) y catalán, gallego, euskera, francés, alemán e
// italiano, cada uno en su propio fichero (`/assets/cuenta/i18n/<lang>.js`,
// `/panel/i18n/<lang>.js`) que solo se descarga si es el que toca. Ese fichero
// lo escribe aquí abajo `document.write` mientras se lee la página, así que
// está cargado antes de que arranque nada (y no hace falta nada en línea: la
// CSP no lo deja). Quien lo pide es la etiqueta de este script:
//   <script src="(este script, con su ?v=)" data-dic="/assets/cuenta/i18n/" data-dic-v="3">
// (`data-dic-v` lo sube tools/i18n_merge.py al meter traducciones).
//
// Las claves pueden llevar huecos: `'Quedan {n} plazas': 'Queden {n} places'`
// traduce «Quedan 3 plazas» a «Queden 3 places». Primero se busca la frase
// exacta; si no está, la plantilla más concreta que encaje.
//
// Las páginas públicas (landing, legales, fichas…) solo existen en español e
// inglés: `esOEn(lang)` dice a cuál mandar a cada idioma.
'use strict';

/** Los idiomas de «Tu cuenta» y del panel, con su nombre en su idioma. */
const KL_IDIOMAS = ['es', 'en', 'ca', 'gl', 'eu', 'fr', 'de', 'it'];
const KL_NOMBRE_IDIOMA = {
  es: 'Español', en: 'English', ca: 'Català', gl: 'Galego',
  eu: 'Euskara', fr: 'Français', de: 'Deutsch', it: 'Italiano',
};
/** El `locale` de `Intl` (fechas, números, monedas) de cada idioma. */
const KL_LOCALES = {
  es: 'es-ES', en: 'en-GB', ca: 'ca-ES', gl: 'gl-ES',
  eu: 'eu-ES', fr: 'fr-FR', de: 'de-DE', it: 'it-IT',
};
const KL_LOCALE = (lang) => KL_LOCALES[lang] || 'es-ES';

/** La versión de las páginas públicas para un idioma: quien lee francés,
 * alemán o italiano entiende mejor el inglés; catalán, gallego y euskera, el
 * español. */
function esOEn(lang) {
  return /^(en|fr|de|it)$/.test(String(lang || '').toLowerCase()) ? 'en' : 'es';
}

// Las palabras de las direcciones de la web pública en cada idioma nuevo
// (`/en/discover` → `/fr/decouvrir`), para `I18N.web`.
// <slugs web8> Lo escribe python tools/web8_dic.py --web (`SLUGS` de functions/_lib/idioma.js): no se edita a mano.
const KL_SLUGS_WEB = {"ca":{"discover":"descobreix","explore":"explora","whats-on":"agenda","today":"avui","kids":"nens","deals":"ofertes","province":"provincia","collection":"col-leccio","guide":"guia","matches":"partits","groups":"grups","giveaways":"sortejos","giveaway":"sorteig","how-it-works":"com-funciona","for-business":"per-a-negocis","for-organisations":"per-a-entitats","pricing":"preus","faq":"preguntes","whats-new":"novetats","press":"premsa","about":"sobre","accessibility":"accessibilitat","status":"estat","sources":"fonts","support":"suport","privacy":"privadesa","terms":"termes","business-terms":"condicions-negocis","cookies":"galetes","community-guidelines":"normes","legal-notice":"avis-legal","delete-account":"eliminar-compte"},"gl":{"discover":"descubre","explore":"explorar","whats-on":"axenda","today":"hoxe","kids":"nenos","deals":"ofertas","province":"provincia","collection":"coleccion","guide":"guia","matches":"partidos","groups":"grupos","giveaways":"sorteos","giveaway":"sorteo","how-it-works":"como-funciona","for-business":"para-negocios","for-organisations":"para-entidades","pricing":"prezos","faq":"preguntas","whats-new":"novidades","press":"prensa","about":"sobre","accessibility":"accesibilidade","status":"estado","sources":"fontes","support":"soporte","privacy":"privacidade","terms":"termos","business-terms":"condicions-negocios","cookies":"cookies","community-guidelines":"normas","legal-notice":"aviso-legal","delete-account":"eliminar-conta"},"eu":{"discover":"aurkitu","explore":"arakatu","whats-on":"agenda","today":"gaur","kids":"haurrak","deals":"eskaintzak","province":"probintzia","collection":"bilduma","guide":"gida","matches":"partidak","groups":"taldeak","giveaways":"zozketak","giveaway":"zozketa","how-it-works":"nola-dabilen","for-business":"negozioentzat","for-organisations":"erakundeentzat","pricing":"prezioak","faq":"galderak","whats-new":"berritasunak","press":"prentsa","about":"guri-buruz","accessibility":"irisgarritasuna","status":"egoera","sources":"iturriak","support":"laguntza","privacy":"pribatutasuna","terms":"baldintzak","business-terms":"negozio-baldintzak","cookies":"cookieak","community-guidelines":"arauak","legal-notice":"lege-oharra","delete-account":"kontua-ezabatu"},"fr":{"discover":"decouvrir","explore":"explorer","whats-on":"agenda","today":"aujourdhui","kids":"enfants","deals":"offres","province":"province","collection":"collection","guide":"guide","matches":"matchs","groups":"groupes","giveaways":"tirages","giveaway":"tirage","how-it-works":"comment-ca-marche","for-business":"commerces","for-organisations":"organisations","pricing":"tarifs","faq":"faq","whats-new":"nouveautes","press":"presse","about":"a-propos","accessibility":"accessibilite","status":"etat","sources":"sources","support":"assistance","privacy":"confidentialite","terms":"conditions","business-terms":"conditions-commerces","cookies":"cookies","community-guidelines":"regles","legal-notice":"mentions-legales","delete-account":"supprimer-compte"},"de":{"discover":"entdecken","explore":"erkunden","whats-on":"kalender","today":"heute","kids":"kinder","deals":"angebote","province":"provinz","collection":"sammlung","guide":"guide","matches":"spiele","groups":"gruppen","giveaways":"gewinnspiele","giveaway":"gewinnspiel","how-it-works":"so-gehts","for-business":"fuer-geschaefte","for-organisations":"fuer-organisationen","pricing":"preise","faq":"faq","whats-new":"neuigkeiten","press":"presse","about":"ueber-uns","accessibility":"barrierefreiheit","status":"status","sources":"quellen","support":"support","privacy":"datenschutz","terms":"nutzungsbedingungen","business-terms":"geschaeftsbedingungen","cookies":"cookies","community-guidelines":"regeln","legal-notice":"impressum","delete-account":"konto-loeschen"},"it":{"discover":"scopri","explore":"esplora","whats-on":"agenda","today":"oggi","kids":"bambini","deals":"offerte","province":"provincia","collection":"raccolta","guide":"guida","matches":"partite","groups":"gruppi","giveaways":"concorsi","giveaway":"concorso","how-it-works":"come-funziona","for-business":"per-attivita","for-organisations":"per-enti","pricing":"prezzi","faq":"domande","whats-new":"novita","press":"stampa","about":"chi-siamo","accessibility":"accessibilita","status":"stato","sources":"fonti","support":"assistenza","privacy":"privacy","terms":"termini","business-terms":"condizioni-attivita","cookies":"cookie","community-guidelines":"regole","legal-notice":"note-legali","delete-account":"elimina-account"}};
// </slugs web8>

/** «ca-ES-valencia» → «ca», «en_GB» → «en»… y null si no es de los nuestros. */
function klIdioma(s) {
  const l = String(s || '').toLowerCase().split(/[-_]/)[0];
  return KL_IDIOMAS.includes(l) ? l : null;
}

/** El idioma elegido: el guardado, el de `?lang=` o el del navegador. Un
 * `?lang=en|es` que llega de una página pública solo dice en qué versión
 * estaba (solo hay dos): si el navegador está en un idioma de ese mismo lado
 * (francés → inglés, catalán → español), gana el del navegador. */
function klIdiomaElegido(admitidos = KL_IDIOMAS) {
  let guardado = null;
  let pedido = null;
  let navegador = null;
  try { guardado = klIdioma(localStorage.getItem('klendar_lang')); } catch { /* sin permisos */ }
  try { pedido = klIdioma(new URLSearchParams(location.search).get('lang')); } catch { /* sin URL */ }
  try {
    for (const l of [...(navigator.languages || []), navigator.language]) {
      navegador = klIdioma(l);
      if (navegador) break;
    }
  } catch { /* sin navegador */ }
  let lang = guardado || pedido || navegador || 'es';
  if (!guardado && pedido && navegador && (pedido === 'es' || pedido === 'en')
    && esOEn(navegador) === pedido) lang = navegador;
  if (admitidos.includes(lang)) return lang;
  return admitidos.includes(esOEn(lang)) ? esOEn(lang) : 'es';
}

// ── Diccionarios de los idiomas nuevos ─────────────────────────────────────
/** Lo que ha cargado `/…/i18n/<lang>.js` (`KL_DIC('ca', {…})`). */
const KL_DICCIONARIOS = {};
function KL_DIC(lang, dic) {
  KL_DICCIONARIOS[lang] = Object.assign(KL_DICCIONARIOS[lang] || {}, dic);
}

// Si la página pide diccionario y el idioma es uno de los nuevos, se escribe
// su <script> justo después de este: el navegador lo carga y lo ejecuta antes
// de seguir con los demás.
(() => {
  const yo = document.currentScript;
  const ruta = yo?.dataset?.dic;
  if (!ruta) return;
  const lang = klIdiomaElegido();
  if (lang === 'es' || lang === 'en') return;
  const v = encodeURIComponent(yo.dataset.dicV || '1');
  document.write(`<script src="${ruta}${lang}.js?v=${v}"><\/script>`);
})();

/** Prepara un diccionario {español: traducción}: las frases exactas y las
 * plantillas con huecos (`{n}`). Devuelve `trad(texto)` → traducción o null. */
function klTraductor(dic) {
  const exactas = new Map();
  const plantillas = [];
  for (const [k, v] of Object.entries(dic || {})) {
    if (typeof v !== 'string' || !v) continue;
    if (!/\{\w+\}/.test(k)) { exactas.set(k, v); continue; }
    const nombres = [];
    const trozos = k.split(/\{(\w+)\}/);
    let re = '^';
    let fijo = '';
    trozos.forEach((x, i) => {
      if (i % 2) { nombres.push(x); re += '([\\s\\S]+?)'; } else {
        re += x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (x.trim().length > fijo.length) fijo = x.trim();
      }
    });
    // Sin nada fijo con letras no es una frase: no se usa.
    if (!/\p{L}/u.test(trozos.filter((_, i) => !(i % 2)).join(''))) continue;
    const largo = trozos.filter((_, i) => !(i % 2)).join('').length;
    plantillas.push({ re: new RegExp(`${re}$`), nombres, fijo, largo, v });
  }
  // La más concreta primero: «Quedan {n} plazas» antes que «{n} plazas».
  plantillas.sort((a, b) => b.largo - a.largo);
  // Lo que va en un hueco también puede estar en el diccionario («Abre el
  // {dia}» con «lunes»): se prueba la frase exacta.
  const hueco = (x) => {
    const k = x.trim();
    const e = exactas.get(k);
    return e ? x.replace(k, () => e) : x;
  };
  return (k) => {
    if (!k) return null;
    const e = exactas.get(k);
    if (e) return e;
    for (const p of plantillas) {
      if (p.fijo && !k.includes(p.fijo)) continue;
      const m = p.re.exec(k);
      if (!m) continue;
      const val = {};
      p.nombres.forEach((n, i) => { val[n] = m[i + 1]; });
      return p.v.replace(/\{(\w+)\}/g, (todo, n) => (n in val ? hueco(val[n]) : todo));
    }
    return null;
  };
}

/** Para los módulos de /assets que pintan con su propia tabla {es, en}
 * (tarjeta, emisiones…): en un idioma nuevo, la tabla española pasada por el
 * diccionario cargado. Las funciones de la tabla devuelven su texto
 * traducido. Sin diccionario, la española tal cual. */
let KL_TRAD_GLOBAL = null;
function KL_TABLA(tabla, lang) {
  const dic = KL_DICCIONARIOS[lang];
  if (!dic || !tabla) return tabla;
  if (!KL_TRAD_GLOBAL || KL_TRAD_GLOBAL.dic !== dic) KL_TRAD_GLOBAL = { dic, trad: klTraductor(dic), cache: new WeakMap() };
  const g = KL_TRAD_GLOBAL;
  if (g.cache.has(tabla)) return g.cache.get(tabla);
  const una = (s) => {
    const k = String(s).trim();
    const r = g.trad(k);
    return r ? String(s).replace(k, () => r) : s;
  };
  // Recorre la tabla entera: textos, funciones que devuelven texto y listas o
  // tablas de dentro (los niveles de precio, los nombres de los deportes…).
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
  const fuera = pasa(tabla);
  g.cache.set(tabla, fuera);
  return fuera;
}
globalThis.KL_TABLA = KL_TABLA;
/** Un texto suelto en español, por el diccionario cargado de `lang`. */
const KL_TEXTO = (s, lang) => KL_TABLA({ s }, lang).s;
globalThis.KL_TEXTO = KL_TEXTO;
globalThis.KL_LOCALE = KL_LOCALE;
globalThis.esOEn = esOEn;

/**
 * El traductor de una herramienta.
 * @param EN diccionario español → inglés de la herramienta.
 * @param opts.idiomas los que admite (el administrador, solo `['es','en']`).
 */
function makeI18N(EN, opts = {}) {
  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  const idiomas = opts.idiomas || KL_IDIOMAS;
  const lang = klIdiomaElegido(idiomas);
  const dic = lang === 'en' ? EN : lang === 'es' ? null : (KL_DICCIONARIOS[lang] || {});
  const trad = dic ? klTraductor(dic) : () => null;

  // Se compara sin los espacios de los lados, pero se devuelven: si no, se
  // pegan las palabras de al lado.
  const one = (s) => {
    const k = (s || '').trim();
    const r = k && trad(k);
    return r ? s.replace(k, () => r) : null;
  };

  // Lo marcado con `translate="no"` ya viene en su idioma o lo ha escrito
  // alguien (la tarjeta de una publicación, pintada por /assets/tarjeta.js,
  // con el título que puso el negocio): no se toca.
  const fuera = (el) => !!el?.closest?.('[translate="no"]');

  /** Traduce lo que ya está pintado dentro de `root`. */
  function translate(root = document.body) {
    if (lang === 'es' || !root || fuera(root)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const pending = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = one(n.nodeValue);
      if (t && !fuera(n.parentElement)) pending.push([n, t]);
    }
    for (const [n, t] of pending) n.nodeValue = t;

    for (const el of root.querySelectorAll('[placeholder],[title],[aria-label],[alt]')) {
      if (fuera(el)) continue;
      for (const a of ATTRS) {
        const v = el.getAttribute(a);
        const t = v && one(v);
        if (t) el.setAttribute(a, t);
      }
    }
    document.documentElement.lang = lang;
  }

  /** Para textos que se crean a mano (avisos, confirmaciones). Como al
   * traducir lo pintado, sin los espacios de los lados: `bi('Poner en la
   * tele · ', …) + n` se quedaba en español en los idiomas nuevos. */
  const t = (s) => (lang !== 'es' && typeof s === 'string' && (trad(s) || one(s))) || s;

  function setLang(next) {
    try { localStorage.setItem('klendar_lang', next); localStorage.removeItem('klendar_lang_auto'); } catch { /* sin permisos */ }
    // Un `?lang=` en la dirección ya no manda: se quita al recargar.
    try {
      const u = new URL(location.href);
      if (u.searchParams.has('lang')) { u.searchParams.delete('lang'); location.replace(u.href); return; }
    } catch { /* sin URL */ }
    location.reload();
  }

  /** Pinta el selector de idioma donde se le diga: ES/EN con dos idiomas y
   * un desplegable (cada idioma con su nombre en su idioma) con más. */
  function pickers(ids) {
    const html = idiomas.length > 2
      ? `<select class="lang-sel" aria-label="Idioma / Language">${idiomas
        .map((l) => `<option value="${l}" lang="${l}"${lang === l ? ' selected' : ''}>${KL_NOMBRE_IDIOMA[l]}</option>`)
        .join('')}</select>`
      : idiomas
        .map((l) => `<a href="#" data-lang="${l}" class="${lang === l ? 'on' : ''}">${l.toUpperCase()}</a>`)
        .join('');
    for (const id of ids) {
      const els = typeof id === 'string' ? document.querySelectorAll(id) : [id];
      for (const el of els) {
        if (!el) continue;
        el.innerHTML = html;
        el.classList.toggle('lang-lista', idiomas.length > 2);
        for (const a of el.querySelectorAll('a')) {
          a.onclick = (e) => { e.preventDefault(); setLang(a.dataset.lang); };
        }
        const sel = el.querySelector('select');
        if (sel) sel.onchange = () => setLang(sel.value);
      }
    }
  }

  // Lo que se pinta después (diálogos, listas que se recargan al filtrar,
  // pestañas, carta…) también se traduce: se vigila la página y se traduce
  // cada trozo nuevo. Cambiar el texto de un nodo no añade nodos, así que no
  // se vuelve a disparar a sí mismo.
  if (lang !== 'es' && typeof MutationObserver === 'function') {
    let pendientes = [];
    let programado = false;
    const vigila = new MutationObserver((cambios) => {
      for (const c of cambios) {
        for (const n of c.addedNodes) {
          if (n.nodeType === 1) pendientes.push(n);
          else if (n.nodeType === 3 && n.parentElement) pendientes.push(n.parentElement);
        }
      }
      if (programado || !pendientes.length) return;
      programado = true;
      queueMicrotask(() => {
        const lote = pendientes;
        pendientes = [];
        programado = false;
        for (const el of lote) if (el.isConnected) translate(el);
      });
    });
    const empieza = () => vigila.observe(document.body, { childList: true, subtree: true });
    if (document.body) empieza(); else document.addEventListener('DOMContentLoaded', empieza);
  }

  return {
    /** El idioma real (uno de `idiomas`). */
    get lang() { return lang; },
    /** El `locale` de `Intl` de ese idioma. */
    get locale() { return KL_LOCALE(lang); },
    /** La versión de las páginas públicas que le toca: 'es' o 'en'. */
    get pub() { return esOEn(lang); },
    /** Un enlace a la web pública en el idioma elegido: la española, la inglesa
     * o, con el idioma encendido en la web pública (§4zzz-web8; la cabecera lo
     * dice en `data-idiomas`), la suya (`/fr/decouvrir`: la inglesa con su
     * prefijo y su palabra, `KL_SLUGS_WEB`). */
    web(es, en) {
      const publicos = (document.querySelector('header.top[data-idiomas]')?.dataset.idiomas || '').split(/\s+/);
      if (lang === 'es' || lang === 'en' || !publicos.includes(lang)) return esOEn(lang) === 'en' ? en : es;
      return String(en).replace(/^\/en(?:\/([^/?#]*))?(?=[/?#]|$)/, (m, tramo) => `/${lang}${tramo === undefined ? '' : `/${KL_SLUGS_WEB[lang]?.[tramo] || tramo}`}`);
    },
    translate, t, setLang, pickers,
  };
}

/* ── Fechas en gallego y euskera ────────────────────────────────────────────
 * Chrome (escritorio y Android) no trae los datos de fecha de `gl` ni de `eu`:
 * `Intl.DateTimeFormat('gl-ES', { month: 'long' })` sale «M11» o en inglés.
 * Si al navegador le faltan, se formatea en español y se cambian los nombres
 * de los meses y de los días por los de cada idioma. En gallego el orden es el
 * del español («20 de novembro»); en euskera la fecha se compone entera
 * (`enEuskera`): «azaroaren 20a», no «20 de azaroa». WebKit sí trae los dos: el
 * gallego se deja; el euskera no, porque escribe «2026(e)ko azaroaren 20(a)».
 * Vale para `Intl.DateTimeFormat` y para `Date#toLocale*String`. */
(function klFechasGlEu() {
  if (typeof Intl === 'undefined' || !Intl.DateTimeFormat) return;
  const Orig = Intl.DateTimeFormat;
  const faltan = ['gl', 'eu'].filter((l) => {
    if (l === 'eu') return true;
    try {
      return Orig.supportedLocalesOf([l]).length === 0
        || /M11|Nov/.test(new Orig(l + '-ES', { month: 'long' }).format(new Date(2026, 10, 20)));
    } catch (_) { return true; }
  });
  const NOMBRES = {
    gl: {
      month: {
        long: ['xaneiro', 'febreiro', 'marzo', 'abril', 'maio', 'xuño', 'xullo', 'agosto', 'setembro', 'outubro', 'novembro', 'decembro'],
        short: ['xan.', 'feb.', 'mar.', 'abr.', 'maio', 'xuñ.', 'xul.', 'ago.', 'set.', 'out.', 'nov.', 'dec.'],
      },
      weekday: {
        long: ['domingo', 'luns', 'martes', 'mércores', 'xoves', 'venres', 'sábado'],
        short: ['dom.', 'luns', 'mar.', 'mér.', 'xov.', 'ven.', 'sáb.'],
      },
    },
    eu: {
      month: {
        long: ['urtarrila', 'otsaila', 'martxoa', 'apirila', 'maiatza', 'ekaina', 'uztaila', 'abuztua', 'iraila', 'urria', 'azaroa', 'abendua'],
        short: ['urt.', 'ots.', 'mar.', 'api.', 'mai.', 'eka.', 'uzt.', 'abu.', 'ira.', 'urr.', 'aza.', 'abe.'],
      },
      weekday: {
        long: ['igandea', 'astelehena', 'asteartea', 'asteazkena', 'osteguna', 'ostirala', 'larunbata'],
        short: ['ig.', 'al.', 'ar.', 'az.', 'og.', 'or.', 'lr.'],
      },
    },
  };
  // Los nombres en español de cada estilo, para saber qué mes o qué día es.
  const es = {};
  const lista = (tipo, estilo) => {
    const k = tipo + estilo;
    if (es[k]) return es[k];
    const f = new Orig('es-ES', { [tipo]: estilo, timeZone: 'UTC' });
    es[k] = tipo === 'month'
      ? Array.from({ length: 12 }, (_, i) => f.format(Date.UTC(2026, i, 15)).toLowerCase())
      : Array.from({ length: 7 }, (_, i) => f.format(Date.UTC(2026, 2, 1 + i)).toLowerCase()); // 1-3-2026 es domingo
    return es[k];
  };
  const cambia = (lang, parts) => parts.map((p) => {
    if (p.type !== 'month' && p.type !== 'weekday') return p;
    const v = p.value.toLowerCase();
    for (const estilo of ['long', 'short']) {
      const i = lista(p.type, estilo).indexOf(v);
      if (i >= 0) {
        let n = NOMBRES[lang][p.type][estilo][i];
        if (p.value[0] !== p.value[0].toLowerCase()) n = n[0].toUpperCase() + n.slice(1);
        return { type: p.type, value: n };
      }
    }
    return p;
  });
  /** «2026ko», «2025eko», «1990eko»: la terminación va con cómo se lee el
   * número (bat, bost, hamar y hamabost acaban en consonante, y ehun). */
  const anioEu = (a) => {
    const n = Number(a);
    const eko = n % 100 === 0 ? n % 1000 !== 0 : [1, 5, 10, 15].includes(n % 20);
    return `${a}${eko ? 'eko' : 'ko'}`;
  };
  /** Las partes de una fecha en español, con los nombres ya en euskera, en el
   * orden del euskera: «2026ko otsailaren 21a, larunbata, 20:30», «ots. 21a,
   * lr.», «2026ko otsaila» y, en cifras, «2026/2/21». Lo que no lleva mes (la
   * hora, un día de la semana) va tal cual. */
  const enEuskera = (parts) => {
    const de = (tipo) => parts.find((p) => p.type === tipo);
    const [anio, mes, dia, semana] = ['year', 'month', 'day', 'weekday'].map(de);
    if (!mes || !(dia || anio)) return parts;
    const lit = (value) => ({ type: 'literal', value });
    const out = [];
    if (/^\d+$/.test(mes.value)) {
      for (const p of [anio, mes, dia]) if (p) out.push(...(out.length ? [lit('/')] : []), p);
    } else {
      if (anio) out.push(anio, lit(`${anioEu(anio.value).slice(anio.value.length)} `));
      // Con el día, el mes va en genitivo: «otsaila» → «otsailaren».
      const i = NOMBRES.eu.month.long.indexOf(mes.value);
      out.push(dia && i >= 0 ? { type: 'month', value: `${mes.value}ren` } : mes);
      if (dia) out.push(lit(' '), dia, lit('a'));
    }
    if (semana) out.push(lit(', '), semana);
    const h = parts.findIndex((p) => p.type === 'hour');
    return h < 0 ? out : [...out, lit(', '), ...parts.slice(h)];
  };
  const idiomaDe = (loc) => {
    const l = String((Array.isArray(loc) ? loc[0] : loc) || '').slice(0, 2).toLowerCase();
    return faltan.includes(l) ? l : null;
  };
  function DateTimeFormat(loc, opts) {
    const lang = idiomaDe(loc);
    if (!lang) return new Orig(loc, opts);
    const f = new Orig('es-ES', opts);
    const partes = (d) => {
      const p = cambia(lang, f.formatToParts(d));
      return lang === 'eu' ? enEuskera(p) : p;
    };
    return {
      format: (d) => partes(d).map((p) => p.value).join(''),
      formatToParts: partes,
      formatRange: (a, b) => f.formatRange(a, b),
      formatRangeToParts: (a, b) => f.formatRangeToParts(a, b),
      resolvedOptions: () => ({ ...f.resolvedOptions(), locale: lang + '-ES' }),
    };
  }
  DateTimeFormat.supportedLocalesOf = Orig.supportedLocalesOf.bind(Orig);
  DateTimeFormat.prototype = Orig.prototype;
  Intl.DateTimeFormat = DateTimeFormat;

  const CAMPOS = ['weekday', 'era', 'year', 'month', 'day', 'hour', 'minute', 'second',
    'dayPeriod', 'fractionalSecondDigits', 'dateStyle', 'timeStyle'];
  const FECHA = { year: 'numeric', month: 'numeric', day: 'numeric' };
  const HORA = { hour: 'numeric', minute: '2-digit', second: '2-digit' };
  const parchea = (metodo, porDefecto) => {
    const antes = Date.prototype[metodo];
    Date.prototype[metodo] = function (loc, opts) {
      if (!idiomaDe(loc)) return antes.call(this, loc, opts);
      const o = { ...(opts || {}) };
      if (!CAMPOS.some((c) => c in o)) Object.assign(o, porDefecto);
      return DateTimeFormat(loc, o).format(this);
    };
  };
  parchea('toLocaleDateString', FECHA);
  parchea('toLocaleTimeString', HORA);
  parchea('toLocaleString', { ...FECHA, ...HORA });
})();
