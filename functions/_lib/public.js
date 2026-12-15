// Piezas comunes de las páginas públicas (/o/, /b/, /agenda).
//
// La idea: que una oferta, un negocio o la agenda de una ciudad se puedan
// leer enteros en el navegador, sin app y sin cuenta. Canjear sigue siendo
// cosa de la app (el QR es de un solo uso y lo valida el negocio), pero lo
// que hay, cuándo y dónde se lee aquí. Eso es lo que Google indexa y lo que
// se le puede enseñar a un ayuntamiento o a un bar que aún no se fía.

import { enDe, manifiestoHref, nombreEn, rx, scriptsIdioma, trObj, tx } from './traduce.js';
import KZ from '../../assets/zona.js';
// Dinero, fechas cortas y el beneficio: los mismos que pinta la tarjeta, en
// un solo sitio (`assets/tarjeta.js`, que también usa el panel del negocio).
import KT from '../../assets/tarjeta.js';
import { BackendDown, CONTADOR, datosDePrueba, erroresScript, esc, fmtWhen, html, isUuid, rows, supabasePublic, jsonEnScript } from './page.js';

import { siteFooter, siteHeader } from './chrome.js';
import { IDIOMAS_PUBLICOS, LOCALE, OG_LOCALE, aIngles, deIngles, enRuta, idiomaDeRuta, normal } from './idioma.js';

export const BASE = 'https://klendar.app';

/** «12,00 €» (en: «€12.00»). */
export const { money } = KT;

// Cada fecha va en la hora del negocio (Canarias, una menos que la
// península). `tz` es su zona; sin ella, Madrid. Ver `assets/zona.js`.
const loc = (lang) => LOCALE[normal(lang)];

/** La zona de una fila (negocio o publicación): la que traiga o la de sus
 *  coordenadas. */
export const zonaDe = (fila) => KZ.de(fila);

/** «sábado 4 de octubre, 11:00» */
export const fmtLong = (iso, lang = 'es', tz) => KZ.fmt(iso, tz, loc(lang), {
  weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
});

/** «mié 24 sept», «18:30», ¿mismo día en la zona del negocio? y el final de
 *  una franja (solo la hora si acaba el mismo día; si no, con el día delante:
 *  «dom 27 sept 10:57», como `Formatters.timeRange` en la app). */
export const { fmtDay, fmtTime, sameDay, fmtEnd } = KT;

// Intl en caliente desde que arranca la Function, fuera de cualquier petición.
// El primer Intl.DateTimeFormat de una copia recién creada carga los datos del
// idioma y de la zona horaria: unos 15 ms de CPU que se comía la primera
// visita de cada copia (el plan gratis de Cloudflare corta a los 10 ms y el
// arranque tiene su propio límite, de un segundo). Se crean aquí los
// formateadores que usan las tarjetas y las fichas, que quedan guardados en
// assets/zona.js y assets/tarjeta.js.
try {
  const ahora = new Date().toISOString();
  for (const tz of [KZ.MADRID, KZ.CANARIAS]) {
    KZ.dia(ahora, tz);
    for (const lang of ['es', 'en']) {
      fmtDay(ahora, lang, tz);
      fmtTime(ahora, lang, tz);
      fmtLong(ahora, lang, tz);
      fmtWhen(ahora, lang, tz);
    }
  }
  KT.money(0, 'EUR', 'es');
  KT.money(0, 'EUR', 'en');
} catch { /* solo es para ir más rápido */ }

/** La zona y la dirección (`slug`) de cada negocio de una lista que no las
 *  trae (la agenda de una ciudad, una publicación): `businesses` se puede
 *  leer sin cuenta. Si no contesta, la página sale igual, con la hora de
 *  Madrid y los enlaces por id (que llevan a la misma ficha). */
export async function datosDeNegocios(ids) {
  const unicos = [...new Set((ids || []).filter(isUuid))].slice(0, 100);
  const zonas = new Map();
  const slugs = new Map();
  // Ayuntamiento, asociación, ONG o la agenda pública (el sello).
  const entidades = new Map();
  if (!unicos.length) return { zonas, slugs, entidades };
  try {
    const filas = await rows('businesses', `select=id,time_zone,slug,entity_kind&id=in.(${unicos.join(',')})`);
    for (const f of filas) {
      if (KZ.valida(f.time_zone)) zonas.set(f.id, f.time_zone);
      if (isSlug(f.slug)) slugs.set(f.id, f.slug);
      if (f.entity_kind) entidades.set(f.id, f.entity_kind);
    }
  } catch { /* sin datos: Madrid y enlaces por id */ }
  return { zonas, slugs, entidades };
}

/** Una lista pública leída directamente de `businesses`: sin el negocio de
 *  revisión de las tiendas (`review_only`, migración 20261263900000). Si la
 *  base aún no tiene esa columna contesta 400: la lista sale sin el filtro en
 *  vez de romperse (la web se sube antes que la migración a prod). Si la base
 *  está caída, el segundo intento lanza el error de siempre. */
export async function negociosPublicos(consulta) {
  try {
    return await rows('businesses', `${consulta}&review_only=eq.false`);
  } catch (e) {
    // Solo una base sin la columna (400) se reintenta sin el filtro; caída o
    // lenta, el error de siempre (P08, A-65: antes, cualquier fallo volvía
    // a pedir la lista con los negocios de revisión).
    if (!/: 400\b/.test(String(e?.message || ''))) throw e;
    return rows('businesses', consulta);
  }
}

/** La dirección con nombre de un negocio (`cafe-central-madrid`), o null. */
export const slugDe = async (id) => (await datosDeNegocios([id])).slugs.get(id) || null;

/** Una dirección de negocio bien formada: minúsculas, números y guiones. */
export const isSlug = (s) => typeof s === 'string' && s.length <= 100 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);

/** La ficha de un negocio: /b/cafe-central-madrid (o /b/<id> si aún no se
 *  sabe su dirección; la web la manda a la buena con un 301). */
export const bizPath = (lang, slugOrId) => `${enRuta(lang, '', '/en')}/b/${encodeURIComponent(slugOrId || '')}`;

/** Datos estructurados listos para el <head>. */
export const ldScript = (obj) => `<script type="application/ld+json">${jsonEnScript(obj)}</script>`;

/** Migas para Google: [[nombre, ruta], …] → BreadcrumbList. */
export const breadcrumbLd = (migas) => ({
  '@type': 'BreadcrumbList',
  itemListElement: migas.map(([name, path], i) => ({
    '@type': 'ListItem', position: i + 1, name, item: `${BASE}${path}`,
  })),
});

/** Una página de listado (agenda, hoy, categoría) como la entiende Google:
 *  la página, su lista y sus migas, en un solo bloque. */
export const listingLd = ({ lang, path, name, description, city, items, migas }) => ({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'CollectionPage', '@id': `${BASE}${path}`, url: `${BASE}${path}`, name, description,
      inLanguage: normal(lang),
      isPartOf: { '@type': 'WebSite', name: 'Klendar', url: `${BASE}/` },
      about: city ? { '@type': 'City', name: city } : undefined,
      mainEntity: items.length
        ? {
            '@type': 'ItemList', numberOfItems: items.length,
            itemListElement: items.slice(0, 30).map((o, i) => ({
              '@type': 'ListItem', position: i + 1, url: `${BASE}${enRuta(lang, '', '/en')}/o/${o.id}`, name: o.title,
            })),
          }
        : undefined,
    },
    breadcrumbLd(migas),
  ],
});

/** Una ciudad en la URL: /agenda/madrid/, /hoy/santa%20cruz%20de%20tenerife/. */
export const citySeg = (c) => encodeURIComponent(String(c || '').toLowerCase());

/** Un trozo de la dirección, decodificado; `null` si viene mal codificado
 * (`/agenda/%E0%A4%A/`): `decodeURIComponent` lanza y la página daba 500. */
export function decodeSeg(s) {
  try { return decodeURIComponent(s || ''); } catch { return null; }
}

/** El beneficio en una etiqueta («−20 %», «2x1», «12 €»), el precio anterior
 *  tachado (obligatorio cuando se anuncia una rebaja) y si una pieza es vídeo. */
export const { benefit, priorPrice, isVideo } = KT;

/** Para la vista previa de WhatsApp o Google hace falta una imagen fija.
 *  La genérica de la agenda pública no cuenta como foto (ver `arteDe`). */
export const firstPhoto = (images) => (images || []).find((u) => typeof u === 'string' && !isVideo(u) && !KT.esGenerica(u)) || null;

/** La agenda pública sin foto: el fondo del color de su categoría (como
 *  `AgendaArt` en la app). `esGenerica`: la imagen genérica de la importación. */
export const { arteDe, arteHtml, esGenerica } = KT;
export const AGENDA_COLOR = (cat) => (KT.AGENDA_ARTE[cat] || [])[0] || null;

/** La cabecera de la ficha de algo de la agenda pública sin foto. */
export function arteFicha(o) {
  const cat = KT.arteDe(o);
  return cat ? `<div class="ficha-media ficha-media--oferta ficha-arte">${KT.arteHtml(cat)}</div>` : '';
}

/**
 * La foto o el vídeo de una ficha, en grande (como la cabecera de la ficha
 * en la app): la misma galería que las tarjetas de Descubre (`galeria` en
 * assets/tarjeta.js): se desliza de lado, con puntos, flechas en el
 * escritorio y el altavoz en los vídeos. Tocar una pieza (o «Ver a pantalla
 * completa») abre el visor, como en la app.
 *
 * El vídeo va en silencio y se reproduce solo mientras está a la vista
 * (`/assets/tarjetas.js`), nunca con «reducir movimiento» ni con ahorro de
 * datos; hasta entonces se ve la primera foto de portada y no se pide nada
 * del vídeo.
 *
 * `forma`: 'oferta' (vertical, 4:5, como las fotos que se suben desde la app)
 * o 'negocio' (apaisada, la portada del local).
 */
export function carrusel(urls, { titulo = '', forma = 'oferta', lang = 'es', id = '' } = {}) {
  const piezas = KT.soloWeb(urls).slice(0, 8);
  if (!piezas.length) return '';
  const [ancho, alto] = forma === 'negocio' ? [1200, 675] : [900, 1125];
  // `id` (la publicación): su primera foto llega volando desde la tarjeta.
  const vt = id ? KT.nombreFoto(id) : '';
  return `<div class="ficha-media ficha-media--${forma}">
    ${KT.galeria(piezas, { modo: 'ficha', lang, titulo, grupo: 'ficha', ancho, alto, primera: true, vt })}
  </div>`;
}

/** Miniaturas que abren el visor (ver `miniatura` en assets/tarjeta.js). */
export const { miniatura, miniaturas } = KT;

/** Dónde vive la cartelera en cada idioma. En inglés «agenda» es el orden
 * del día de una reunión, no lo que hay esta semana en la ciudad. */
export const agendaBase = (lang) => enRuta(lang, '/agenda', '/en/whats-on');

/** «Qué hacer hoy en <ciudad>»: /hoy/madrid/ y /en/today/madrid/. */
export const todayBase = (lang) => enRuta(lang, '/hoy', '/en/today');

/** «Planes con niños en <ciudad>»: /con-ninos/madrid/ y /en/kids/madrid/. */
export const kidsBase = (lang) => enRuta(lang, '/con-ninos', '/en/kids');

/**
 * Los enlaces entre las páginas de entrada de una ciudad: hoy, la semana y
 * los planes con niños, las ofertas y cada categoría con algo publicado. Van en todas, para que quien llega
 * de Google a una encuentre las otras (y Google también). `actual` marca la
 * que se está viendo: 'hoy', 'semana', 'ninos', 'ofertas' o el slug de la categoría.
 */
export function cityLinks(lang, rawCity, city, cats, actual) {
  const en = enDe(lang);
  const c = citySeg(rawCity);
  const nombre = (k) => nombreEn(en, k?.names) || k?.slug || '';
  const chip = (href, label, on) => `<a class="chip${on ? ' on' : ''}" href="${esc(href)}"${on ? ' aria-current="page"' : ''}>${esc(label)}</a>`;
  return `<nav class="filters" aria-label="${esc(city)}"><div class="frow">
    ${chip(`${todayBase(lang)}/${c}`, tx(en, 'Hoy en {0}', 'Today in {0}', [city]), actual === 'hoy')}
    ${chip(`${agendaBase(lang)}/${c}`, tx(en, 'Esta semana', 'This week'), actual === 'semana')}
    ${chip(`${kidsBase(lang)}/${c}`, tx(en, 'Con niños', 'With kids'), actual === 'ninos')}
    ${chip(`${ofertasBase(lang)}/${c}`, tx(en, 'Ofertas', 'Deals'), actual === 'ofertas')}
    ${(cats || []).filter((k) => k?.slug).map((k) => chip(`${agendaBase(lang)}/${c}/${encodeURIComponent(k.slug)}`, nombre(k), actual === k.slug)).join('')}
  </div></nav>`;
}

/** «Ofertas en <municipio>»: /ofertas/malaga y /en/deals/malaga. */
export const ofertasBase = (lang) => enRuta(lang, '/ofertas', '/en/deals');

/** «Planes en la provincia de <provincia>»: /provincia/malaga y /en/province/malaga. */
export const provinciaBase = (lang) => enRuta(lang, '/provincia', '/en/province');

/** Donde vive cada seccion en cada idioma. */
export const exploreBase = (lang) => enRuta(lang, '/explorar', '/en/explore');
/** Descubre: el feed de la pestaña 1 de la app. */
export const discoverBase = (lang) => enRuta(lang, '/descubre', '/en/discover');
export const collectionBase = (lang) => enRuta(lang, '/coleccion', '/en/collection');

/** La misma página en el otro idioma: /o/x ⇄ /en/o/x, /agenda/x ⇄ /en/whats-on/x,
 * /hoy/x ⇄ /en/today/x, /con-ninos/x ⇄ /en/kids/x, /partidos/x ⇄ /en/matches/x,
 * /grupos ⇄ /en/groups, /sorteos ⇄ /en/giveaways, /sorteo/x ⇄ /en/giveaway/x,
 * /sorteo/x/bases ⇄ /en/giveaway/x/rules, /cola/x ⇄ /en/queue/x, /listo/x ⇄
 * /en/ready/x y /guia/x ⇄ /en/guide/x. */
export const altPath = (path, lang) =>
  lang === 'en'
    ? (path
        .replace(/^\/en\/whats-on/, '/agenda')
        .replace(/^\/en\/today/, '/hoy')
        .replace(/^\/en\/kids/, '/con-ninos')
        .replace(/^\/en\/deals/, '/ofertas')
        .replace(/^\/en\/province/, '/provincia')
        .replace(/^\/en\/explore/, '/explorar')
        .replace(/^\/en\/discover/, '/descubre')
        .replace(/^\/en\/collection/, '/coleccion')
        .replace(/^\/en\/guide\//, '/guia/')
        .replace(/^\/en\/friend\//, '/amigo/')
        .replace(/^\/en\/story\//, '/historia/')
        .replace(/^\/en\/matches/, '/partidos')
        .replace(/^\/en\/groups/, '/grupos')
        .replace(/^\/en\/giveaway\/([^/]+)\/rules/, '/sorteo/$1/bases')
        .replace(/^\/en\/giveaways/, '/sorteos')
        .replace(/^\/en\/giveaway\//, '/sorteo/')
        .replace(/^\/en\/queue\//, '/cola/')
        .replace(/^\/en\/ready\//, '/listo/')
        .replace(/^\/en/, '') || '/')
    : path === '/' ? '/en' : `/en${path
        .replace(/^\/agenda/, '/whats-on')
        .replace(/^\/hoy/, '/today')
        .replace(/^\/con-ninos/, '/kids')
        .replace(/^\/ofertas/, '/deals')
        .replace(/^\/provincia/, '/province')
        .replace(/^\/explorar/, '/explore')
        .replace(/^\/descubre/, '/discover')
        .replace(/^\/coleccion/, '/collection')
        .replace(/^\/guia\//, '/guide/')
        .replace(/^\/amigo\//, '/friend/')
        .replace(/^\/historia\//, '/story/')
        .replace(/^\/partidos/, '/matches')
        .replace(/^\/grupos/, '/groups')
        .replace(/^\/sorteo\/([^/]+)\/bases/, '/giveaway/$1/rules')
        .replace(/^\/sorteos/, '/giveaways')
        .replace(/^\/sorteo\//, '/giveaway/')
        .replace(/^\/cola\//, '/queue/')
        .replace(/^\/listo\//, '/ready/')}`;

/** La misma página en español, venga del idioma que venga (`/fr/decouvrir` →
 * `/descubre`; los idiomas nuevos, por la inglesa: `aIngles`). */
export function rutaEnEspanol(path) {
  const l = idiomaDeRuta(path);
  if (l === 'es') return path;
  return altPath(l === 'en' ? path : aIngles(path), 'en');
}

/** La página española `esPath` en `lang` (`/descubre` → `/en/discover`, `/fr/decouvrir`). */
export const rutaEnIdioma = (esPath, lang) => (lang === 'es' ? esPath : deIngles(altPath(esPath, 'es'), lang));

/** Las <link rel="alternate" hreflang> de una página: una por idioma con
 * páginas públicas (`IDIOMAS_PUBLICOS`) y `x-default`, la española. `path`,
 * la de esta página en `lang`. */
export const hreflangs = (path, lang, es) => [
  ...IDIOMAS_PUBLICOS.map((l) => `<link rel="alternate" hreflang="${l}" href="${BASE}${esc(l === lang ? path : rutaEnIdioma(es, l))}">`),
  `<link rel="alternate" hreflang="x-default" href="${BASE}${esc(es)}">`,
].join('\n');

/**
 * Página pública completa: cabecera del sitio, contenido y pie sencillo.
 *
 * Sin salto automático a la app (eso hacía imposible leer nada desde el
 * móvil); el botón de abrir sigue estando, bien visible. El idioma lo manda
 * la URL, no el navegador: así se puede enlazar la versión inglesa y Google
 * indexa las dos.
 */
// `contador: false` en las páginas cuya dirección lleva un código personal
// (baja de correos, enlace de amigo): así ese código no llega a Cloudflare Web
// Analytics, que apunta la ruta de cada visita.
// `actual`: la pestaña de la app que se marca en la cabecera ('descubre',
// 'explorar'…); en una ficha, ninguna.
// `privada`: una página que no es para los buscadores (el enlace de un RRPP,
// una publicación abierta con él): sin canonical, sin hreflang y sin
// og:url. `consulta` (`?rp=…`) se queda al cambiar de idioma; `consultas`
// ({es, en}), cuando cada idioma lo escribe a su manera (los filtros de
// Descubre y Explorar: `?cuando=finde` ↔ `?when=weekend`).
/**
 * Edad 18 en todo (Iván, 9-12-2026; RUNBOOK §4zzz-edad18): Klendar es solo
 * para mayores de 18. Sin cuenta, una vez: «¿Tienes 18 años o más?» (una
 * tarjeta que flota abajo, sin mover la página); con «No», «Klendar es para mayores de 18»
 * tapa la página, con la ayuda, los textos legales y «¿Te has equivocado?»
 * (la fecha de nacimiento entera: con 18 o más, entra; la fecha no se guarda
 * ni se envía). La respuesta, en la cookie `klendar_18` de este navegador;
 * con sesión, nada. Sale oculto y lo decide /assets/edad.js: la página es la
 * misma para todos (caché) y los buscadores la leen entera.
 * A-52 (P15, decisión de Iván del 11-12): también en las páginas privadas
 * (enlace de un RRPP, la ficha con ?rp=, mesa, cola, listo, historias y
 * avísame) y, para las personas, como en la app: tapa la página hasta
 * contestar, con «Tengo 18 años o más» / «Soy menor». A los buscadores y a
 * los navegadores automáticos, la tarjeta de abajo, sin tapar nada.
 */
function puertaEdadHtml(en) {
  const S = trObj(en, {
    q: '¿Tienes 18 años o más?', si: 'Tengo 18 años o más', no: 'Soy menor',
    cuerpo: 'Klendar es para mayores de 18. Solo te lo preguntamos esta vez y la respuesta se queda en este navegador.',
    t: 'Klendar es para mayores de 18', b: 'Cuando los cumplas, aquí te esperamos.',
    ayuda: 'Ayuda', terminos: 'Términos de uso', privacidad: 'Privacidad', aviso: 'Aviso legal',
    error: '¿Te has equivocado?', fecha: 'Escribe tu fecha de nacimiento. Si tienes 18 años o más, entras.',
    nacimiento: 'Fecha de nacimiento', entrar: 'Continuar', joven: 'Necesitas tener al menos 18 años para usar Klendar', falta: 'Revisa la fecha',
  }, {
    q: 'Are you 18 or over?', si: 'I’m 18 or over', no: 'I’m under 18',
    cuerpo: 'Klendar is for over-18s. We only ask once, and your answer stays in this browser.',
    t: 'Klendar is for over-18s', b: 'When you turn 18, we’ll be here waiting for you.',
    ayuda: 'Help', terminos: 'Terms of use', privacidad: 'Privacy policy', aviso: 'Legal notice',
    error: 'Made a mistake?', fecha: 'Enter your date of birth. If you’re 18 or over, you’re in.',
    nacimiento: 'Date of birth', entrar: 'Continue', joven: 'You need to be at least 18 to use Klendar', falta: 'Check the date',
  });
  return `<div class="cerca-aviso edad-aviso" data-edad hidden aria-labelledby="edad-q"><strong id="edad-q">${esc(S.q)}</strong>
    <p data-edad-texto hidden>${esc(S.cuerpo)}</p>
    <button type="button" class="pill ink" data-edad-si>${esc(S.si)}</button>
    <button type="button" class="pill" data-edad-no>${esc(S.no)}</button></div>
  <section class="edad-fuera" data-edad-fuera hidden role="dialog" aria-modal="true" aria-labelledby="edad-fuera-t">
    <div class="edad-fuera-caja">
      <h2 id="edad-fuera-t">${esc(S.t)}</h2>
      <p>${esc(S.b)}</p>
      <ul class="edad-fuera-enlaces">
        <li><a href="${rx(en, '/preguntas', '/en/faq')}">${esc(S.ayuda)}</a></li>
        <li><a href="${rx(en, '/terminos', '/en/terms')}">${esc(S.terminos)}</a></li>
        <li><a href="${rx(en, '/privacidad', '/en/privacy')}">${esc(S.privacidad)}</a></li>
        <li><a href="${rx(en, '/aviso-legal', '/en/legal-notice')}">${esc(S.aviso)}</a></li>
      </ul>
      <button type="button" class="pill" data-edad-error>${esc(S.error)}</button>
      <form data-edad-fecha hidden novalidate>
        <p>${esc(S.fecha)}</p>
        <label class="f"><span>${esc(S.nacimiento)}</span><input type="date" name="nacimiento" required autocomplete="bday"></label>
        <p class="error" data-edad-joven hidden role="alert">${esc(S.joven)}</p>
        <p class="error" data-edad-falta hidden role="alert">${esc(S.falta)}</p>
        <button type="submit" class="pill ink">${esc(S.entrar)}</button>
      </form>
    </div>
  </section>
  <script src="/assets/edad.js?v=8" defer></script>`;
}

export function publicPage({ lang: pedido, path, title, description, head = '', body, image, contador = true, actual = '', bodyClass = '', privada = false, consulta = '', consultas = null }) {
  // Solo los idiomas con páginas públicas (`IDIOMAS_PUBLICOS`); lo demás, en español.
  const lang = normal(pedido);
  const en = enDe(lang);
  const S = trObj(en, { how: 'Cómo funciona', biz: 'Negocios', sup: 'Soporte', agenda: 'Agenda local', exp: 'Explorar' }, { how: 'How it works', biz: 'Businesses', sup: 'Support', agenda: "What's on", exp: 'Explore' });
  // La foto de la vista previa (WhatsApp, Telegram, X, correo…): solo una
  // foto https (un vídeo no sale); si no hay, la tarjeta de Klendar
  // (1200 × 630, 46 KB), con su tamaño para que la pinten sin descargarla.
  const foto = typeof image === 'string' && /^https:\/\//.test(image) && !isVideo(image) ? image : null;
  const og = foto || `${BASE}/assets/og.png`;
  const ogTam = foto ? '' : `<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:type" content="image/png">
`;
  // Con los datos de prueba de dev, ninguna página con datos se indexa (y
  // se quita el «index, follow» que traiga, para no mandar dos órdenes).
  const cabeza = datosDePrueba() && !privada
    ? `<meta name="robots" content="noindex, follow">\n${head.replace(/<meta name="robots"[^>]*>\s*/g, '')}`
    : head;
  const es = lang === 'es' ? path : rutaEnEspanol(path);
  const enPath = en ? path : altPath(es, 'es');
  // La foto grande de la página (la de la vista previa) suele ser lo que más
  // tarda en pintarse: se abre ya la conexión con su servidor.
  let origen = '';
  try { origen = image ? new URL(image).origin : ''; } catch { /* sin foto */ }
  const preconectar = origen && origen !== BASE ? `<link rel="preconnect" href="${esc(origen)}">
` : '';
  // «Planes con amigos»: con sesión, qué amigos van a cada publicación de la
  // página y, en una ficha, «Vas» y las invitaciones. Solo carga Supabase si
  // hay una sesión guardada (ver /assets/amigos.js). También pone en activo
  // «Añadir a favoritos» y «Guardar en Planes» si ya lo tienes.
  // `data-autor`: reseñas, que se esconden si quien mira ha bloqueado a quien
  // las escribió. `#barra` (o `data-amigos-filtro`): la barra de filtros de
  // Explorar y Descubre, donde va el chip «Van mis amigos» (también sin
  // resultados, cuando no hay ninguna tarjeta).
  const conAmigos = /\sdata-(o|fav|plan|autor|amigos-filtro|equipo-biz)="|id="amigos-ficha"|id="barra"/.test(body);
  // Tarjetas (vídeo a la vista, cuenta atrás, distancia) y desplegables.
  const conTarjetas = /class="(tj|tjs|ficha-media|desplegable|hoja)[" ]|data-src="|data-visor="/.test(body);
  // El visor a pantalla completa pinta su galería con `assets/tarjeta.js`.
  const conVisor = /data-visor="/.test(body);
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${erroresScript()}${scriptsIdioma(lang)}
<title>${esc(title)} · Klendar</title>
<meta name="description" content="${esc(description)}">
${privada ? '' : `<link rel="canonical" href="${BASE}${esc(path)}">
${hreflangs(path, lang, es)}
`}<meta property="og:site_name" content="Klendar">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:image" content="${esc(og)}">
${ogTam}<meta property="og:image:alt" content="${esc(title)}">
${privada ? '' : `<meta property="og:url" content="${BASE}${esc(path)}">
`}<meta property="og:locale" content="${OG_LOCALE[lang]}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(og)}">
<meta name="twitter:image:alt" content="${esc(title)}">
<meta name="theme-color" content="#0A0A0A">
<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" type="image/png" sizes="96x96" href="/assets/favicon-96.png"><link rel="manifest" href="${manifiestoHref(enDe(lang) || 'es')}">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
${preconectar}<link rel="preload" href="/assets/fonts/manrope-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/sora-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/site.css?v=20261202abajo">
<link rel="stylesheet" href="/assets/public.css?v=20261202horizontal">
<link rel="stylesheet" href="/assets/tarjeta.css?v=20261126p1p2">
${cabeza}
</head>
<body${bodyClass ? ` class="${esc(bodyClass)}"` : ''}>
${siteHeader(lang, esc(es + (consultas ? consultas.es : consulta)), esc(enPath + (consultas ? consultas.en : consulta)), actual)}
<main class="pub wrap" id="contenido">${puertaEdadHtml(en)}${body}</main>
${siteFooter(lang)}
${conTarjetas || conAmigos ? `<script src="/assets/celda.js?v=1" defer></script>
` : ''}${conAmigos ? `<script src="/assets/amigos.js?v=20261215p15" defer data-lang="${en ? 'en' : 'es'}"></script>
` : ''}${conVisor ? `<script src="/assets/tarjeta.js?v=20261203sincodigo" defer></script>
` : ''}${conTarjetas ? `<script src="/assets/tarjetas.js?v=20261208lupa" defer></script>
` : ''}${/class="detail[" ]/.test(body) ? `<script src="/assets/barra.js?v=5" defer></script>
` : ''}${/^\/(o|b|coleccion|sorteo)\//.test(rutaEnEspanol(path)) && !/^\/sorteo\/[^/]+\/./.test(rutaEnEspanol(path)) ? desdeHistorias() : ''}${contador ? CONTADOR : ''}
</body></html>`;
}

/**
 * «Compartir en historias» y «Estado de WhatsApp»: quien llega desde la
 * imagen (`?ref=stories` o `?ref=whatsapp`), desde el QR de la tele del
 * local (`?ref=tv`) o desde el del cartel del local (`?ref=local_qr`, lo
 * pone `/v/`)
 * cuenta para el negocio (desde la página de un sorteo, `/sorteo/<id>`, para
 * el negocio que lo organiza) (`log_ref_visit`, una vez por persona cada 30 min) y
 * el origen se quita de la dirección, para que si vuelve a compartir el
 * enlace no se cuente como historia. Sin cookies ni nada guardado.
 */
function desdeHistorias() {
  const sp = supabasePublic();
  // En un fichero (CSP de scripts, RUNBOOK §4zzz-csp) y sin `defer`, como
  // cuando iba en línea: quita `?ref=` antes de que corran los demás.
  return `<script src="/assets/ref-visita.js?v=1" data-url="${esc(sp.url)}" data-key="${esc(sp.key)}"></script>`;
}

/** «Compartir en historias»: la imagen vertical para Instagram y compañía
 * (`_lib/historia.js`). `consulta`: `?rp=<código>` si la ficha se ha abierto
 * con el enlace de un RRPP (el QR de la imagen lo lleva: una oferta de RRPP
 * sin él no se abre). */
export const historiaBoton = (lang, kind, ref, consulta = '') => `<a class="pill" href="${rx(enDe(lang), '/historia', '/en/story')}/${kind}/${encodeURIComponent(ref)}${esc(consulta)}" rel="nofollow"><svg class="ic" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M7 19h10V4H7v15zm-5-2h4V6H2v11zm16-11v11h4V6h-4z"/></svg> <span>${tx(enDe(lang), 'Compartir en historias', 'Share to stories')}</span></a>`;

/** Botón grande para abrir la publicación en la app. */
export function openInApp(path, label = 'Abrir en la app', cls = 'pill accent big') {
  // La app entiende /o/<id>, no /en/o/<id>.
  const deep = idiomaDeRuta(path) === 'es' ? path : path.replace(/^\/[a-z]{2}(?=\/|$)/, '');
  // Sin la app, de vuelta a esta misma página (antes, a la portada: se perdía
  // el enlace), que entonces dice «Muy pronto…» (assets/cabecera-yo.js).
  const intent = `intent://klendar.app${deep}#Intent;scheme=https;package=app.klendar;S.browser_fallback_url=${encodeURIComponent(`${BASE}${path}#sin-app`)};end`;
  return `<a class="${cls}" id="open" data-web="${BASE}${esc(deep)}" href="${esc(intent)}">${esc(label)}</a>
<script src="/assets/abrir-app.js?v=1"></script>`;
}

/** Cuando el servidor no contesta: decirlo claro y no mentir con un 404.
 *
 * Va con 503 y `Retry-After` para que los buscadores vuelvan luego en vez de
 * quedarse con una página vacía, y con `noindex` por si acaso.
 */
export function serviceDown(lang, path) {
  const en = enDe(lang);
  const S = trObj(en, {
        title: 'No hemos podido cargar esto',
        body: 'No es culpa tuya: algo de lo nuestro no está respondiendo ahora mismo. '
          + 'Prueba otra vez en un minuto.',
        again: 'Probar otra vez',
        home: 'Ir a Klendar',
      }, {
        title: "We couldn't load this",
        body: "It's not your fault: something on our side isn't responding right now. "
          + 'Try again in a minute.',
        again: 'Try again',
        home: 'Go to Klendar',
      });
  return publicPage({
    lang,
    path,
    title: S.title,
    description: S.body,
    head: '<meta name="robots" content="noindex">',
    body: `
  <h1>${esc(S.title)}</h1>
  <p class="muted" style="max-width:560px">${esc(S.body)}</p>
  <p><a class="pill accent" href="${esc(path)}">${esc(S.again)}</a>
     <a class="pill" href="${rx(en, '/', '/en')}">${esc(S.home)}</a></p>`,
  });
}

/** Envuelve una página pública: si el servidor no contesta, se dice.
 *
 * Va con 503 y `Retry-After` para que un buscador vuelva luego en vez de
 * quedarse con una página vacía, y con `noindex` por si acaso.
 */
export async function guard(lang, path, trabajo) {
  try {
    return await trabajo();
  } catch (e) {
    if (!(e instanceof BackendDown)) throw e;
    console.error('backend caído:', e.message);
    return html(serviceDown(lang, path), 503, 'no-store');
  }
}
