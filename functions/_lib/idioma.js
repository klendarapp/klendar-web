// El idioma de las páginas públicas.
//
// «Tu cuenta» y el panel están en los ocho idiomas de la app; las páginas
// públicas (portada, Descubre, Explorar, fichas, agenda, guías, soporte…), en
// los de `IDIOMAS_PUBLICOS`. Quien navega en un idioma que aún no tiene
// páginas públicas va a la versión que mejor entiende: francés, alemán o
// italiano, la inglesa; catalán, gallego o euskera, la española (`esOEn`; la
// misma regla que /assets/i18n.js).
//
// ── EL INTERRUPTOR (RUNBOOK §4zzz-web8) ──────────────────────────────────────
// `INTERRUPTOR` dice en qué idiomas existe la web pública. Con
// ['es', 'en'] (APAGADO, hasta que Iván lo apruebe) la web es exactamente la
// de antes. Con los ocho (ENCENDIDO) nacen /ca/…, /gl/…, /eu/…, /fr/…, /de/… e
// /it/… (las mismas direcciones que /en/…, con su prefijo), salen en el
// `hreflang`, en los sitemaps, en el selector de idioma y en los carteles. Lo
// leen las Functions (este fichero) y, con `node`, `build_site.py`,
// `build_pages.py` y `build_legal.py` (`chrome.js` › `idiomasPublicos()`).
// Para encenderlo: los ocho en `INTERRUPTOR`, `python build_site.py && python
// build_pages.py && python build_legal.py`, `python tools/web8_check.py` y
// subir. Los textos legales NO se traducen: en los idiomas nuevos se enlaza
// la versión española o la inglesa (la de `esOEn`) con una línea que lo dice.
const INTERRUPTOR = ['es', 'en'];

/** Los ocho idiomas de Klendar, en el orden del selector. */
export const TODOS = ['es', 'en', 'ca', 'gl', 'eu', 'fr', 'de', 'it'];

// Para probarlo encendido en local sin tocar el interruptor: con
// `KLENDAR_WEB8_PRUEBA=1` (node y los `build_*.py`, que leen esto con node)
// salen los ocho. En Cloudflare no hay `process.env` y manda el interruptor.
// Lo generado así NO se sube (tools/web8_check.py lo comprueba en el pre-push).
const PRUEBA = typeof process !== 'undefined' && process?.env?.KLENDAR_WEB8_PRUEBA === '1';

/** Los idiomas con páginas públicas: el interruptor (o los ocho en la prueba local). */
export const IDIOMAS_PUBLICOS = PRUEBA ? [...TODOS] : INTERRUPTOR;
/** Los que no son ni español ni inglés (con sus páginas, si están encendidos). */
export const NUEVOS = TODOS.filter((l) => l !== 'es' && l !== 'en');
/** Los nuevos que ya tienen páginas públicas (vacía con el interruptor apagado). */
export const NUEVOS_PUBLICOS = NUEVOS.filter((l) => IDIOMAS_PUBLICOS.includes(l));

/** 'en' para inglés, francés, alemán e italiano; 'es' para lo demás. */
export const esOEn = (lang) => (/^(en|fr|de|it)$/.test(String(lang || '').toLowerCase()) ? 'en' : 'es');

/** ¿Tiene `lang` páginas públicas propias? */
export const esPublico = (lang) => IDIOMAS_PUBLICOS.includes(lang);

/** La versión pública para un idioma: la suya si existe; si no, la española o la inglesa. */
export const ladoPublico = (lang) => {
  const l = String(lang || '').toLowerCase().split(/[-_]/)[0];
  return esPublico(l) ? l : esOEn(l);
};

/** `locale` de Intl (fechas, números) y de Open Graph de cada idioma. */
export const LOCALE = { es: 'es-ES', en: 'en-GB', ca: 'ca-ES', gl: 'gl-ES', eu: 'eu-ES', fr: 'fr-FR', de: 'de-DE', it: 'it-IT' };
export const OG_LOCALE = { es: 'es_ES', en: 'en_GB', ca: 'ca_ES', gl: 'gl_ES', eu: 'eu_ES', fr: 'fr_FR', de: 'de_DE', it: 'it_IT' };

/**
 * La misma dirección en otro idioma nuevo, a partir de la inglesa: los seis
 * idiomas nuevos usan las direcciones de /en/ con su prefijo (`/en/pricing`
 * → `/fr/pricing`, `/en` → `/fr`, `/en/discover?when=weekend` →
 * `/fr/discover?when=weekend`). «Tu cuenta» y el panel van con `?lang=`
 * (`/cuenta?lang=en` → `/cuenta?lang=fr`). Lo demás se queda igual.
 */
export function deIngles(enPath, lang) {
  const p = String(enPath ?? '');
  if (lang === 'en') return p;
  if (/^\/en(?=[/?#]|$)/.test(p)) return `/${lang}${p.slice(3)}`;
  return p.replace(/([?&]lang=)en(?=[&#]|$)/, `$1${lang}`);
}

/**
 * El idioma en que se pinta una página pública pedida en `lang`: el suyo si
 * tiene páginas públicas; si no, español (lo de siempre: `lang === 'en'` o
 * español). Con el interruptor apagado, solo 'es' o 'en'.
 */
export const normal = (lang) => (esPublico(lang) ? lang : 'es');

/** Una dirección en `lang` a partir de la española y la inglesa
 * (`enRuta('fr', '/agenda', '/en/whats-on')` → `/fr/whats-on`). */
export const enRuta = (lang, esP, enP) => (lang === 'en' ? enP : NUEVOS_PUBLICOS.includes(lang) ? deIngles(enP, lang) : esP);

/** La portada de cada idioma: `/`, `/en`, `/fr`… */
export const portada = (lang) => enRuta(lang, '/', '/en');

/** El idioma de una dirección por su prefijo ('/en/…' → 'en', '/fr' → 'fr'; lo demás, 'es'). */
export function idiomaDeRuta(path) {
  const m = /^\/([a-z]{2})(?=[/?#]|$)/.exec(String(path || ''));
  return m && TODOS.includes(m[1]) && m[1] !== 'es' ? m[1] : 'es';
}

/**
 * La versión para una cabecera Accept-Language: la del primero de sus
 * idiomas (por orden de preferencia) que sea uno de los nuestros («pt-BR,
 * en;q=0.8» → inglés; «ca, en;q=0.5» → catalán si está encendido y, si no,
 * español); sin ninguno, español.
 */
export function idiomaDeCabecera(al) {
  const lista = String(al || '').split(',').map((x, i) => {
    const [tag, ...ps] = x.trim().split(';');
    const q = ps.map((p) => p.trim()).find((p) => p.startsWith('q='));
    return { l: tag.trim().toLowerCase().split(/[-_]/)[0], q: q ? Number(q.slice(2)) || 0 : 1, i };
  }).filter((x) => x.l && x.q > 0).sort((a, b) => b.q - a.q || a.i - b.i);
  const nuestro = lista.find((x) => TODOS.includes(x.l));
  return nuestro ? ladoPublico(nuestro.l) : 'es';
}
