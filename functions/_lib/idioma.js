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
// ['es', 'en'] (APAGADO) la web es exactamente la
// de antes. Con los ocho (ENCENDIDO desde el 3-12, Iván lo aprobó) nacen /ca/…, /gl/…, /eu/…, /fr/…, /de/… e
// /it/… (las de /en/… con su prefijo y sus palabras: `SLUGS`), salen en el
// `hreflang`, en los sitemaps, en el selector de idioma y en los carteles. Lo
// leen las Functions (este fichero) y, con `node`, `build_site.py`,
// `build_pages.py` y `build_legal.py` (`chrome.js` › `idiomasPublicos()`).
// Para encenderlo: los ocho en `INTERRUPTOR`, `python build_site.py && python
// build_pages.py && python build_legal.py`, `node tools/web8_check.mjs` y
// subir. Los textos legales salen con el interruptor, en su traducción
// informativa (legal_idiomas.py: «Traducción informativa. En caso de
// discrepancia, prevalece la versión en español», con el enlace a la española).
const INTERRUPTOR = ['es', 'en', 'ca', 'gl', 'eu', 'fr', 'de', 'it'];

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

// ── Las palabras de las direcciones en cada idioma nuevo (Iván, 2-12) ────────
// Como `/en/discover` frente a `/descubre`: `/fr/decouvrir`, `/de/entdecken`…
// La clave es el primer tramo de la dirección inglesa; solo se traduce ese
// tramo (lo de detrás —ids, municipios, parámetros de los filtros— va igual).
// Las páginas de un solo uso o privadas (`o`, `b`, `a`, `m`, `rp`, `friend`,
// `queue`, `ready`, `story`, `poster`) se quedan como en inglés: van en QR y
// enlaces compartidos. Una palabra nueva: aquí y en `SLUGS_WEB` de
// assets/i18n.js (tools/web8_check.mjs mira que coincidan).
//                   ca                    gl                     eu                     fr                     de                        it
const _S = {
  discover: ['descobreix', 'descubre', 'aurkitu', 'decouvrir', 'entdecken', 'scopri'],
  explore: ['explora', 'explorar', 'arakatu', 'explorer', 'erkunden', 'esplora'],
  'whats-on': ['agenda', 'axenda', 'agenda', 'agenda', 'kalender', 'agenda'],
  today: ['avui', 'hoxe', 'gaur', 'aujourdhui', 'heute', 'oggi'],
  kids: ['nens', 'nenos', 'haurrak', 'enfants', 'kinder', 'bambini'],
  deals: ['ofertes', 'ofertas', 'eskaintzak', 'offres', 'angebote', 'offerte'],
  province: ['provincia', 'provincia', 'probintzia', 'province', 'provinz', 'provincia'],
  collection: ['col-leccio', 'coleccion', 'bilduma', 'collection', 'sammlung', 'raccolta'],
  guide: ['guia', 'guia', 'gida', 'guide', 'guide', 'guida'],
  matches: ['partits', 'partidos', 'partidak', 'matchs', 'spiele', 'partite'],
  groups: ['grups', 'grupos', 'taldeak', 'groupes', 'gruppen', 'gruppi'],
  giveaways: ['sortejos', 'sorteos', 'zozketak', 'tirages', 'gewinnspiele', 'concorsi'],
  giveaway: ['sorteig', 'sorteo', 'zozketa', 'tirage', 'gewinnspiel', 'concorso'],
  'how-it-works': ['com-funciona', 'como-funciona', 'nola-dabilen', 'comment-ca-marche', 'so-gehts', 'come-funziona'],
  'for-business': ['per-a-negocis', 'para-negocios', 'negozioentzat', 'commerces', 'fuer-geschaefte', 'per-attivita'],
  'for-organisations': ['per-a-entitats', 'para-entidades', 'erakundeentzat', 'organisations', 'fuer-organisationen', 'per-enti'],
  pricing: ['preus', 'prezos', 'prezioak', 'tarifs', 'preise', 'prezzi'],
  faq: ['preguntes', 'preguntas', 'galderak', 'faq', 'faq', 'domande'],
  'whats-new': ['novetats', 'novidades', 'berritasunak', 'nouveautes', 'neuigkeiten', 'novita'],
  press: ['premsa', 'prensa', 'prentsa', 'presse', 'presse', 'stampa'],
  about: ['sobre', 'sobre', 'guri-buruz', 'a-propos', 'ueber-uns', 'chi-siamo'],
  accessibility: ['accessibilitat', 'accesibilidade', 'irisgarritasuna', 'accessibilite', 'barrierefreiheit', 'accessibilita'],
  status: ['estat', 'estado', 'egoera', 'etat', 'status', 'stato'],
  sources: ['fonts', 'fontes', 'iturriak', 'sources', 'quellen', 'fonti'],
  support: ['suport', 'soporte', 'laguntza', 'assistance', 'support', 'assistenza'],
  privacy: ['privadesa', 'privacidade', 'pribatutasuna', 'confidentialite', 'datenschutz', 'privacy'],
  terms: ['termes', 'termos', 'baldintzak', 'conditions', 'nutzungsbedingungen', 'termini'],
  'business-terms': ['condicions-negocis', 'condicions-negocios', 'negozio-baldintzak', 'conditions-commerces', 'geschaeftsbedingungen', 'condizioni-attivita'],
  cookies: ['galetes', 'cookies', 'cookieak', 'cookies', 'cookies', 'cookie'],
  'community-guidelines': ['normes', 'normas', 'arauak', 'regles', 'regeln', 'regole'],
  'legal-notice': ['avis-legal', 'aviso-legal', 'lege-oharra', 'mentions-legales', 'impressum', 'note-legali'],
  'delete-account': ['eliminar-compte', 'eliminar-conta', 'kontua-ezabatu', 'supprimer-compte', 'konto-loeschen', 'elimina-account'],
};
/** { idioma: { tramo inglés: tramo del idioma } } */
export const SLUGS = Object.fromEntries(['ca', 'gl', 'eu', 'fr', 'de', 'it'].map((l, i) => [l, Object.fromEntries(Object.entries(_S).map(([k, v]) => [k, v[i]]))]));
const INVERSO = Object.fromEntries(Object.entries(SLUGS).map(([l, m]) => [l, Object.fromEntries(Object.entries(m).map(([k, v]) => [v, k]))]));

/** El primer tramo inglés en `lang` (`discover` → `decouvrir`); sin traducción, igual. */
export const tramoEn = (lang, tramo) => SLUGS[lang]?.[tramo] ?? tramo;
/** El tramo de `lang` en inglés (`decouvrir` → `discover`); sin traducción, igual. */
export const tramoIngles = (lang, tramo) => INVERSO[lang]?.[tramo] ?? tramo;

/** `palabras` (tramos de las direcciones, en español o en inglés) más sus
 * traducciones en los idiomas nuevos encendidos, para las expresiones
 * regulares de _lib/cache.js y _lib/permisos.js. Apagado, las mismas. */
export function conTraducciones(palabras) {
  const mas = NUEVOS_PUBLICOS.flatMap((l) => palabras.map((w) => SLUGS[l][w]).filter(Boolean));
  return [...new Set([...palabras, ...mas])];
}

/** `/fr/decouvrir?x` → `/en/discover?x` (la misma página en inglés). */
export function aIngles(path) {
  const m = /^\/([a-z]{2})(\/([^/?#]*))?(.*)$/.exec(String(path || ''));
  if (!m || !SLUGS[m[1]]) return path;
  return `/en${m[2] ? `/${tramoIngles(m[1], m[3])}` : ''}${m[4]}`;
}

/**
 * La misma dirección en otro idioma nuevo, a partir de la inglesa: el prefijo
 * del idioma y el primer tramo traducido (`SLUGS`): `/en/pricing` →
 * `/fr/tarifs`, `/en` → `/fr`, `/en/discover?when=weekend` →
 * `/fr/decouvrir?when=weekend`, `/en/whats-on/malaga` → `/de/kalender/malaga`.
 * «Tu cuenta» y el panel van con `?lang=` (`/cuenta?lang=en` →
 * `/cuenta?lang=fr`). Lo demás se queda igual.
 */
export function deIngles(enPath, lang) {
  const p = String(enPath ?? '');
  if (lang === 'en') return p;
  const m = /^\/en(?:\/([^/?#]*))?(?=[/?#]|$)(.*)$/.exec(p);
  if (m) return `/${lang}${m[1] !== undefined ? `/${tramoEn(lang, m[1])}` : ''}${m[2]}`;
  return p.replace(/([?&]lang=)en(?=[&#]|$)/, `$1${lang}`);
}

/**
 * El idioma en que se pinta una página pública pedida en `lang`: el suyo si
 * tiene páginas públicas; si no, español (lo de siempre: `lang === 'en'` o
 * español). Con el interruptor apagado, solo 'es' o 'en'.
 */
export const normal = (lang) => (esPublico(lang) ? lang : 'es');

/** Una dirección en `lang` a partir de la española y la inglesa
 * (`enRuta('fr', '/agenda', '/en/whats-on')` → `/fr/agenda`). */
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
