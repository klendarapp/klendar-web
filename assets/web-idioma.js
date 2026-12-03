// La web pública en un idioma nuevo, en el navegador (RUNBOOK §4zzz-web8).
//
// Solo lo cargan las páginas de /ca/, /gl/, /eu/, /fr/, /de/ e /it/ (con el
// interruptor de idiomas encendido, functions/_lib/idioma.js), justo detrás de
// su diccionario (`/assets/web-i18n/<idioma>.js`, que pone
// `globalThis.KL_WEB_DIC`; lo genera `python tools/web8_dic.py --web` desde
// los de las Functions, functions/_lib/i18n/). En español e inglés no se carga
// y los scripts hacen lo de siempre.
//
// Los scripts de la web pública escriben `KLW.t(en, 'Español', 'English')`,
// `KLW.r(en, '/agenda', '/en/whats-on')` y `KLW.o(en, {…}, {…})` (el prólogo
// de cada uno, si no está esto, da el español o el inglés según `en`). Aquí:
// el texto del diccionario (la clave es el español), la dirección con el
// prefijo del idioma (las de los textos legales, la española o la inglesa) y
// los diccionarios de cada script. También `KL_TABLA` y `KL_LOCALE` para los
// módulos compartidos (tarjeta, momentos, marcas…), como en «Tu cuenta».
(function () {
  'use strict';
  var L = (document.documentElement.lang || '').slice(0, 2);
  var D = globalThis.KL_WEB_DIC || {};
  if (!/^(ca|gl|eu|fr|de|it)$/.test(L)) return;
  var LOCALES = { ca: 'ca-ES', gl: 'gl-ES', eu: 'eu-ES', fr: 'fr-FR', de: 'de-DE', it: 'it-IT' };
  // Las palabras de las direcciones de este idioma (`/en/discover` →
  // `/fr/decouvrir`), de assets/web-i18n/<idioma>.js (`SLUGS` de
  // functions/_lib/idioma.js).
  var SLUGS = globalThis.KL_WEB_SLUGS || {};
  // Las bases de un sorteo (de la base de datos, en español o inglés).
  var LADO = /^(fr|de|it)$/.test(L) ? 'en' : 'es';
  var BASES_EN = /^\/en\/giveaway\/[^/]+\/rules(?=[/?#]|$)/;
  var faltan = {};
  var rellena = function (s, v) { return v ? String(s).replace(/\{(\d+)\}/g, function (m, k) { return v[k] !== undefined ? v[k] : m; }) : s; };
  // Las claves con huecos con nombre ('Quedan {n} plazas'), como en «Tu cuenta».
  var plantillas = null;
  function conPlantilla(k) {
    if (!plantillas) {
      plantillas = [];
      Object.keys(D).forEach(function (clave) {
        if (!/\{[a-zA-Z]\w*\}/.test(clave)) return;
        var nombres = [];
        var re = '';
        clave.split(/\{([a-zA-Z]\w*)\}/).forEach(function (x, i) {
          if (i % 2) { nombres.push(x); re += '(.+?)'; } else re += x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        });
        plantillas.push({ re: new RegExp('^' + re + '$'), nombres: nombres, t: D[clave] });
      });
    }
    for (var i = 0; i < plantillas.length; i += 1) {
      var p = plantillas[i];
      var m = p.re.exec(k);
      if (m) return p.t.replace(/\{([a-zA-Z]\w*)\}/g, function (x, n) { var j = p.nombres.indexOf(n); return j >= 0 ? m[j + 1] : x; });
    }
    return undefined;
  }
  function busca(es, ing) {
    if (typeof es !== 'string') return ing;
    var k = es.trim();
    var t = D[k];
    if (t === undefined) t = conPlantilla(k);
    if (t === undefined) {
      if (/\p{L}/u.test(k) && es !== ing && k.charAt(0) !== '/') faltan[k] = ing === undefined ? '' : ing;
      return ing === undefined ? es : ing;
    }
    return es.replace(k, function () { return t; });
  }
  function ruta(es, ing) {
    if (typeof ing !== 'string') return es;
    if (BASES_EN.test(ing)) return LADO === 'en' ? ing : es;
    return ing.replace(/^\/en(?:\/([^/?#]*))?(?=[/?#]|$)/, function (m, tramo) {
      return '/' + L + (tramo === undefined ? '' : '/' + (SLUGS[tramo] || tramo));
    }).replace(/([?&]lang=)en(?=[&#]|$)/, '$1' + L);
  }
  function conDatos(s, args) {
    var k = String(s);
    args.forEach(function (a, i) {
      if ((typeof a === 'number' && isFinite(a)) || (typeof a === 'string' && a.length > 0 && a.length < 40)) {
        var v = String(a).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        k = k.replace(new RegExp('(^|[^\\p{L}\\p{N}])' + v + '(?=$|[^\\p{L}\\p{N}])', 'gu'), '$1{' + i + '}');
      }
    });
    return k;
  }
  function valor(es, ing) {
    if (typeof ing === 'string') {
      if (/^\/en(?=[/?#]|$)/.test(ing)) return ruta(typeof es === 'string' ? es : ing, ing);
      if (typeof es !== 'string' || es === ing || /^[a-z0-9_.:=-]*$/.test(es)) return D[es] !== undefined ? D[es] : ing;
      return busca(es, ing);
    }
    if (typeof ing === 'function' && typeof es === 'function') {
      return function () {
        var args = Array.prototype.slice.call(arguments);
        var clave = null;
        try { clave = es.apply(null, args.map(function (_, i) { return '{' + i + '}'; })); } catch (e) { clave = null; }
        // Primero la frase de verdad con sus datos por {0}, {1}… (el singular
        // tiene su clave: «{0} plan»); luego la plantilla (el plural).
        var real = null;
        try { real = conDatos(es.apply(null, args), args); } catch (e) { real = null; }
        var t = typeof real === 'string' && real !== clave ? D[real] : undefined;
        if (t === undefined && typeof clave === 'string') t = D[clave];
        if (t === undefined) {
          var r = es.apply(null, args);
          var tr = typeof r === 'string' ? D[r.trim()] : undefined;
          if (tr !== undefined) return tr;
          if (typeof clave === 'string' && /\p{L}/u.test(clave)) faltan[clave] = '';
          return ing.apply(null, args);
        }
        return rellena(t, args);
      };
    }
    if (Array.isArray(ing) && Array.isArray(es)) return ing.map(function (v, i) { return valor(es[i], v); });
    if (ing && typeof ing === 'object' && es && typeof es === 'object') return objeto(es, ing);
    return ing;
  }
  function objeto(es, ing) {
    var o = {};
    Object.keys(ing).forEach(function (k) { o[k] = valor(es[k], ing[k]); });
    Object.keys(es).forEach(function (k) { if (!(k in o)) o[k] = es[k]; });
    return o;
  }
  var cacheTablas = new WeakMap();
  globalThis.KL_WEB = {
    lang: L,
    locale: LOCALES[L],
    faltan: faltan,
    t: function (en, es, ing, v) { return rellena(busca(es, ing), v); },
    r: function (en, es, ing) { return ruta(es, ing); },
    o: function (en, es, ing) { return objeto(es || {}, ing || {}); },
  };
  // Para los módulos compartidos (assets/tarjeta.js, momentos.js…): su tabla
  // española por el diccionario, y el formato de fechas del idioma.
  if (!globalThis.KL_TABLA) {
    globalThis.KL_TABLA = function (tabla, lang) {
      if (!tabla) return tabla;
      var pasa = function (v) {
        if (typeof v === 'string') return busca(v);
        if (typeof v === 'function') return function () { var r = v.apply(null, arguments); return typeof r === 'string' ? busca(r) : r; };
        if (Array.isArray(v)) return v.map(pasa);
        if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
          var o = {};
          Object.keys(v).forEach(function (k) { o[k] = pasa(v[k]); });
          return o;
        }
        return v;
      };
      if (typeof tabla !== 'object') return pasa(tabla);
      if (!cacheTablas.has(tabla)) cacheTablas.set(tabla, pasa(tabla));
      return cacheTablas.get(tabla);
    };
  }
  if (!globalThis.KL_LOCALE) globalThis.KL_LOCALE = function (lang) { return lang === 'es' ? 'es-ES' : LOCALES[L]; };
  if (!globalThis.KL_TEXTO) globalThis.KL_TEXTO = function (s) { return busca(s); };
})();
