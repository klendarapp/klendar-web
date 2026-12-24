// Las fechas, los números y el dinero en gallego y en euskera: un solo sitio
// para toda la web.
//
// Chrome (escritorio y Android) no trae los datos de fecha de `gl` ni de `eu`
// y escribe en el idioma del navegador («mié, 23 dic»); Safari y el servidor
// sí, pero en euskera ponen «abe. 23(a), az.» y «2026(e)ko abendua». Aquí se
// componen los dos enteros, iguales en todas partes: del español solo salen
// los números (el día, el año, la hora) y qué día de la semana es.
//
//   gl  «mér., 23 de dec., 10:00» · «mércores, 23 de decembro de 2026»
//   eu  «abe. 23a, az., 10:00» · «2026ko abenduaren 23a, asteazkena»
//
// Quien pide una fecha no hace nada: `Intl.DateTimeFormat` y los
// `Date#toLocale*String` de siempre pasan por aquí si el idioma es uno de los
// dos; con los demás no cambia nada.
//
// Con los números y el dinero, igual: Chrome tampoco los trae y ponía
// «€1,234.50» o «1234,50 €» según el navegador de quien mira. Los dos se
// escriben como en alemán, «1.234,50 €», «1,2» y «30 %», que es como los dan
// Safari y el servidor (en euskera el «%» va detrás, como en la app). Solo
// el formato: el número que llega es el que sale. Quien pinta un precio, unos
// kilómetros o una nota usa `Intl` con el idioma de la página, nunca comas a
// mano. Y las listas: «a, b e c», «a, b eta c».
//
// Lo cargan «Tu cuenta», el panel y la tele (<script>, antes que los
// demás), las Pages Functions (functions/_lib/traduce.js) y las páginas
// públicas en gl y eu, dentro de su diccionario: `python tools/web8_dic.py
// --web` lo copia detrás en assets/web-i18n/gl.js y eu.js (tras tocar esto,
// hay que pasarlo; lo mira tools/fechas_idiomas_check.mjs).
(function () {
  'use strict';
  if (globalThis.KlendarFechas || typeof Intl === 'undefined' || !Intl.DateTimeFormat) return;
  const Orig = Intl.DateTimeFormat;

  const NOMBRES = {
    gl: {
      month: {
        long: ['xaneiro', 'febreiro', 'marzo', 'abril', 'maio', 'xuño', 'xullo', 'agosto', 'setembro', 'outubro', 'novembro', 'decembro'],
        short: ['xan.', 'feb.', 'mar.', 'abr.', 'maio', 'xuño', 'xul.', 'ago.', 'set.', 'out.', 'nov.', 'dec.'],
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
  // Los días en español (`weekday: 'short'`), para saber cuál es.
  const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

  const nombre = (lang, tipo, estilo, i) => {
    const n = NOMBRES[lang][tipo][estilo === 'short' ? 'short' : 'long'][i];
    return estilo === 'narrow' ? n[0].toUpperCase() : n;
  };

  /** «2026ko», «2025eko», «1990eko»: la terminación va con cómo se lee el
   * número (bat, bost, hamar y hamabost acaban en consonante, y ehun). */
  const anioEu = (a) => {
    const n = Number(a);
    const eko = n % 100 === 0 ? n % 1000 !== 0 : [1, 5, 10, 15].includes(n % 20);
    return `${a}${eko ? 'eko' : 'ko'}`;
  };

  const lit = (value) => ({ type: 'literal', value });
  /** Con el mes en letra: «mércores, 23 de decembro de 2026, 10:00». */
  const enGallego = ({ anio, mes, dia, semana }) => [
    ...(semana ? [semana, lit(', ')] : []),
    ...[dia, mes, anio].filter(Boolean).flatMap((p, i) => (i ? [lit(' de '), p] : [p])),
  ];
  /** «2026ko abenduaren 23a, asteazkena», «abe. 23a, az.», «2026ko abendua»
   * y, en cifras, «2026/12/23». */
  const enEuskera = ({ anio, mes, dia, semana }, letra) => {
    const out = [];
    if (!letra) out.push(...[anio, mes, dia].filter(Boolean).flatMap((p, i) => (i ? [lit('/'), p] : [p])));
    else {
      if (anio) out.push(anio, lit(`${anioEu(anio.value).slice(anio.value.length)} `));
      // Con el día, el mes va en genitivo: «abendua» → «abenduaren».
      out.push(dia && letra === 'long' ? { type: 'month', value: `${mes.value}ren` } : mes);
      if (dia) out.push(lit(' '), dia, lit('a'));
    }
    if (semana) out.push(lit(', '), semana);
    return out;
  };

  const ESTILOS = {
    full: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
    long: { day: 'numeric', month: 'long', year: 'numeric' },
    medium: { day: 'numeric', month: 'short', year: 'numeric' },
    short: { day: 'numeric', month: 'numeric', year: '2-digit' },
  };
  const idiomaDe = (loc) => {
    const l = /^(gl|eu)(?=-|$)/i.exec(String((Array.isArray(loc) ? loc[0] : loc) || ''));
    return l ? l[1].toLowerCase() : null;
  };

  function DateTimeFormat(loc, opts) {
    const lang = idiomaDe(loc);
    if (!lang) return new Orig(loc, opts);
    let o = { ...(opts || {}) };
    if (o.dateStyle || o.timeStyle) {
      const { dateStyle, timeStyle, ...resto } = o;
      o = { ...resto, ...(ESTILOS[dateStyle] || {}),
        ...(timeStyle ? { hour: 'numeric', minute: '2-digit', ...(timeStyle === 'short' ? {} : { second: '2-digit' }) } : {}) };
    }
    const letra = /^(long|short|narrow)$/.test(o.month || '') ? o.month : null;
    const estiloDia = o.weekday;
    const f = new Orig('es-ES', { ...o, ...(letra ? { month: 'numeric' } : {}), ...(estiloDia ? { weekday: 'short' } : {}) });
    const partes = (d) => {
      const p = f.formatToParts(d);
      const x = {};
      for (const y of p) {
        if (y.type === 'weekday') {
          const i = DIAS.indexOf(y.value.slice(0, 3).toLowerCase());
          if (i >= 0) y.value = nombre(lang, 'weekday', estiloDia, i);
          x.semana = y;
        } else if (y.type === 'month') {
          if (letra) y.value = nombre(lang, 'month', letra, Number(y.value) - 1);
          x.mes = y;
        } else if (y.type === 'day') x.dia = y;
        else if (y.type === 'year') x.anio = y;
      }
      // Sin mes (la hora, un día de la semana, un año) o el mes solo, y en
      // gallego las cifras («23/12/2026»): como sale.
      if (!x.mes || !(x.dia || x.anio) || (lang === 'gl' && !letra)) return p;
      const h = p.findIndex((y) => y.type === 'hour');
      return [...(lang === 'gl' ? enGallego(x) : enEuskera(x, letra)), ...(h < 0 ? [] : [lit(', '), ...p.slice(h)])];
    };
    const format = (d) => partes(d).map((p) => p.value).join('');
    return {
      format,
      formatToParts: partes,
      formatRange: (a, b) => (format(a) === format(b) ? format(a) : `${format(a)} – ${format(b)}`),
      resolvedOptions: () => ({ ...f.resolvedOptions(), locale: `${lang}-ES` }),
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
      if (!idiomaDe(loc) || Number.isNaN(this.getTime())) return antes.call(this, loc, opts);
      const o = { ...(opts || {}) };
      if (!CAMPOS.some((c) => c in o)) Object.assign(o, porDefecto);
      return new DateTimeFormat(loc, o).format(this);
    };
  };
  parchea('toLocaleDateString', FECHA);
  parchea('toLocaleTimeString', HORA);
  parchea('toLocaleString', { ...FECHA, ...HORA });

  // ── Los números ──────────────────────────────────────────────────────────
  const OrigNum = Intl.NumberFormat;
  function NumberFormat(loc, opts) {
    const lang = idiomaDe(loc);
    if (!lang) return new OrigNum(loc, opts);
    const f = new OrigNum('de-DE', opts);
    return {
      format: (n) => f.format(n),
      formatToParts: (n) => f.formatToParts(n),
      resolvedOptions: () => ({ ...f.resolvedOptions(), locale: `${lang}-ES` }),
    };
  }
  NumberFormat.supportedLocalesOf = OrigNum.supportedLocalesOf.bind(OrigNum);
  NumberFormat.prototype = OrigNum.prototype;
  Intl.NumberFormat = NumberFormat;
  const numAntes = Number.prototype.toLocaleString;
  Number.prototype.toLocaleString = function (loc, opts) {
    return numAntes.call(this, idiomaDe(loc) ? 'de-DE' : loc, opts);
  };

  // ── Las listas ───────────────────────────────────────────────────────────
  const OrigLista = Intl.ListFormat;
  if (OrigLista) {
    const Y = { gl: { conjunction: ' e ', disjunction: ' ou ' }, eu: { conjunction: ' eta ', disjunction: ' edo ' } };
    const ListFormat = function (loc, opts) {
      const lang = idiomaDe(loc);
      if (!lang) return new OrigLista(loc, opts);
      const y = Y[lang][(opts && opts.type) || 'conjunction'] || ', ';
      return { format: (xs) => { const l = [...xs]; const fin = l.pop(); return l.length ? `${l.join(', ')}${y}${fin}` : fin || ''; } };
    };
    ListFormat.supportedLocalesOf = OrigLista.supportedLocalesOf.bind(OrigLista);
    ListFormat.prototype = OrigLista.prototype;
    Intl.ListFormat = ListFormat;
  }

  /** Un texto que ya lleva su fecha sin año y el año aparte: «28 dic 2026»,
   * y en euskera delante, «2026ko abe. 28a». */
  const conAnio = (txt, anio, lang) => (lang === 'eu' ? `${anioEu(anio)} ${txt}` : `${txt} ${anio}`);

  /** Los dos extremos de un rango del mismo mes, el mes una vez: «del 27 al
   * 29 de diciembre»; en euskera va delante, «abenduaren 27a – 29a».
   * [ini] y [fin], ya escritos con su mes. */
  const mismoMes = (ini, fin, lang) => {
    const n = (t) => String(t).match(/\d+/)[0];
    return lang === 'eu' ? [ini, `${n(fin)}a`] : [n(ini), fin];
  };

  globalThis.KlendarFechas = { conAnio, mismoMes };
  if (typeof module === 'object' && module && module.exports) module.exports = globalThis.KlendarFechas;
})();
