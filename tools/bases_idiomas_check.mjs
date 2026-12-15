// Las bases de los sorteos en los 8 idiomas (textos aprobados por Iván el
// 15-12-2026; migración 20261299802750_p17_bases_8_idiomas de la app).
//
//   · /ca/sorteig/<id>/rules, /gl/sorteo/…, /eu/zozketa/…, /fr/tirage/…,
//     /de/gewinnspiel/… e /it/concorso/… existen y piden `giveaway_bases` en
//     su idioma; la frase de traducción informativa del final sale una vez,
//     con el enlace a la española (/sorteo/<id>/bases), como en los textos
//     legales (AVISO de legal_idiomas.py, las mismas frases).
//   · Una copia fija de antes (solo es y en; la base da la española o la
//     inglesa, sin `lang`): se enseña con su `lang` en el artículo y sin la
//     frase.
//   · Español e inglés, como siempre (p_lang 'es' y 'en'); la página del
//     sorteo y los enlaces (`basesPath`, `rx`, assets/web-idioma.js) llevan a
//     la del idioma, y el hreflang de las bases nombra las 8.
//
// Sin navegador: la web local con un Supabase de mentira (_web_con_datos.mjs),
// sorteos encendidos ahí (unos 5 s).
//
//   node tools/bases_idiomas_check.mjs
import { readFileSync } from 'node:fs';
import { webConDatos } from './_web_con_datos.mjs';

let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};

const GID = 'd1000000-0000-4000-8000-0000000b0a01';
const VIEJO = 'd1000000-0000-4000-8000-0000000b0a02';
const RUTA = { ca: 'sorteig', gl: 'sorteo', eu: 'zozketa', fr: 'tirage', de: 'gewinnspiel', it: 'concorso' };
const TITULO = {
  es: 'Bases del sorteo', en: 'Giveaway rules', ca: 'Bases del sorteig', gl: 'Bases do sorteo', eu: 'Zozketaren oinarriak',
  fr: 'Règlement du tirage au sort :', de: 'Teilnahmebedingungen', it: 'Regolamento del concorso',
};
// Lo último de cada una, tal como lo escribe la base (Anexo A).
const FINAL = {
  ca: 'Traducció informativa. En cas de discrepància, preval la versió en castellà.',
  gl: 'Tradución informativa. En caso de discrepancia, prevalece a versión en castelán.',
  eu: 'Itzulpen informatiboa. Desadostasunik badago, gaztelaniazko bertsioa nagusitzen da.',
  fr: 'Traduction à titre informatif. En cas de divergence, la version espagnole prévaut.',
  de: 'Unverbindliche Übersetzung. Bei Abweichungen gilt die spanische Fassung.',
  it: 'Traduzione a titolo informativo. In caso di discrepanza, prevale la versione in spagnolo.',
};
const LEGAL = readFileSync(new URL('../legal_idiomas.py', import.meta.url), 'utf8');

const doc = (id, l, viejo) => ({
  id, prize: 'Cena para dos', business: 'Bar Sonda', status: 'active', ...(viejo ? {} : { lang: l }),
  title: `${TITULO[l]} Cena para dos`, updated_at: '2026-12-15T10:00:00Z', url: `https://klendar.app/x/${id}`,
  sections: [
    { title: '1. Uno', body: `Texto del punto uno (${l}).` },
    { title: '10. Último', body: `Las bases se rigen por la ley española (${l}).${FINAL[l] ? `\n\n${FINAL[l]}` : ''}` },
  ],
});

const web = await webConDatos({
  puerto: 8961,
  tablas: { app_config: [{ key: 'giveaways', value: { enabled: true, platforms: ['web', 'android'] } }] },
  rpc: {
    // Las de antes del 15-12 solo tienen es y en: la base da la española
    // (ca, gl, eu) o la inglesa (fr, de, it), sin `lang`.
    giveaway_bases: (a) => (a.p_id === VIEJO
      ? doc(VIEJO, /^(en|fr|de|it)$/.test(a.p_lang) ? 'en' : 'es', true)
      : a.p_id === GID ? doc(GID, a.p_lang) : null),
  },
});
const pide = async (ruta) => {
  const r = await fetch(`${web.BASE}${ruta}`, { redirect: 'manual' });
  return { status: r.status, html: await r.text() };
};
const pidio = (id) => web.llamadas.filter((x) => x.fn === 'giveaway_bases' && x.args.p_id === id).map((x) => x.args.p_lang);

try {
  // ── Los 6 idiomas nuevos ──────────────────────────────────────────────────
  for (const [l, w] of Object.entries(RUTA)) {
    const antes = pidio(GID).length;
    const { status, html } = await pide(`/${l}/${w}/${GID}/rules`);
    ok(`${l}: /${l}/${w}/<id>/rules existe`, status === 200, status);
    ok(`${l}: pide las bases en ${l}`, pidio(GID).slice(antes).includes(l), pidio(GID).slice(antes).join(','));
    ok(`${l}: <html lang="${l}"> y el título en ${l}`, html.includes(`<html lang="${l}"`) && html.includes(`<h1>${TITULO[l].replace(/&/g, '&amp;')} Cena para dos</h1>`));
    const enlazado = (LEGAL.match(new RegExp(`'${l}': '([^']+)'`)) || [])[1] || '';
    ok(`${l}: la frase de AVISO de legal_idiomas.py, con el enlace a la española`,
      enlazado && html.includes(`<p class="notice">${enlazado.replace('{es}', `/sorteo/${GID}/bases`)}</p>`), enlazado);
    ok(`${l}: … y una sola vez (no también sin enlace)`, !html.includes(FINAL[l]) && !html.includes('sorteo-bases-doc" lang='));
    ok(`${l}: el texto de la base, entero`, html.includes(`Las bases se rigen por la ley española (${l}).</p>`));
  }

  // ── Copia de antes (es / en) en un idioma nuevo ────────────────────────────
  for (const [l, lado] of [['ca', 'es'], ['de', 'en']]) {
    const { status, html } = await pide(`/${l}/${RUTA[l]}/${VIEJO}/rules`);
    ok(`copia de antes en ${l}: la ${lado === 'es' ? 'española' : 'inglesa'}, con lang="${lado}" y sin la frase`,
      status === 200 && html.includes(`<article class="doc sorteo-bases-doc" lang="${lado}">`) && html.includes(TITULO[lado])
      && !html.includes('class="notice"'), status);
  }

  // ── Español e inglés, como siempre ────────────────────────────────────────
  for (const [ruta, l] of [[`/sorteo/${GID}/bases`, 'es'], [`/en/giveaway/${GID}/rules`, 'en']]) {
    const antes = pidio(GID).length;
    const { status, html } = await pide(ruta);
    ok(`${l}: ${ruta} pide '${l}', sin frase de traducción y sin lang aparte`,
      status === 200 && pidio(GID).slice(antes).includes(l) && !html.includes('class="notice"') && !html.includes('sorteo-bases-doc" lang='), status);
  }
  {
    const { html } = await pide(`/sorteo/${GID}/bases`);
    const malos = Object.entries(RUTA).filter(([l, w]) => !html.includes(`hreflang="${l}" href="https://klendar.app/${l}/${w}/${GID}/rules"`));
    ok('el hreflang de las bases nombra las de los 8 idiomas', !malos.length, malos.map(([l]) => l).join(','));
  }

  // ── Los enlaces llevan a la del idioma ────────────────────────────────────
  await import('../functions/_lib/traduce.js');
  const { basesPath } = await import('../functions/_lib/sorteos.js');
  const { rx } = await import('../functions/_lib/traduce.js');
  const malos = Object.entries(RUTA).filter(([l, w]) => basesPath(l, 'x') !== `/${l}/${w}/x/rules` || rx(l, '/sorteo/x/bases', '/en/giveaway/x/rules') !== `/${l}/${w}/x/rules`);
  ok('basesPath y rx: /<idioma>/<palabra>/<id>/rules', !malos.length, malos.map(([l]) => l).join(','));
  const navegador = readFileSync(new URL('../assets/web-idioma.js', import.meta.url), 'utf8');
  ok('assets/web-idioma.js ya no manda las bases a la española o la inglesa', !/BASES_EN|giveaway\\\/\[\^\/\]\+\\\/rules/.test(navegador));
} finally {
  await web.cierra();
}

console.log(fallos ? `\n${fallos} fallos` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
