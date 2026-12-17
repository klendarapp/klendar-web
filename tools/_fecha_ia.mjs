// La fecha de los textos de las funciones con IA (legal_ia.py, IA_DESDE) para
// las pruebas legales. Las pruebas de antes (legal_*_check.mjs) comprueban la
// cabecera «Última actualización» de lo que se publicó en su día; con los
// textos de IA puestos, las páginas que cambian llevan la fecha de IA_DESDE (y
// /negocios, su versión). Así no hay que tocar cada prueba al cambiar la fecha.
//
//   fechaLegal('/privacidad', 'Última actualización: 12 de noviembre de 2026')
//     → con IA_DESDE = '2026-11-13': 'Última actualización: 13 de noviembre de 2026'
//     → con IA_DESDE = None: lo mismo que se le pasa
import fs from 'node:fs';

const fuente = fs.readFileSync(new URL('../legal_ia.py', import.meta.url), 'utf8');
const m = fuente.match(/^IA_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!m) throw new Error('_fecha_ia.mjs: no encuentro IA_DESDE en legal_ia.py');
const MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const IA = m[1] === 'None' ? null : {
  iso: `${m[2]}-${m[3]}-${m[4]}`,
  es: `${Number(m[4])} de ${MESES_ES[Number(m[3]) - 1]} de ${m[2]}`,
  en: `${Number(m[4])} ${MESES_EN[Number(m[3]) - 1]} ${m[2]}`,
  // Desde cuándo se aplica la versión nueva de las condiciones para negocios (15 días).
  aplica: (() => {
    const d = new Date(Date.UTC(Number(m[2]), Number(m[3]) - 1, Number(m[4]) + 15));
    return { es: `${d.getUTCDate()} de ${MESES_ES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`, en: `${d.getUTCDate()} ${MESES_EN[d.getUTCMonth()]} ${d.getUTCFullYear()}` };
  })(),
};

// Las páginas que cambian con los textos de IA.
export const PAGINAS_IA = new Set(['/privacidad', '/en/privacy', '/terminos', '/en/terms', '/negocios', '/en/business-terms',
  '/normas', '/en/community-guidelines', '/cookies', '/en/cookies', '/soporte', '/en/support']);

// Retoques publicados después de los textos de IA (la fecha más nueva manda):
// RA1, la fila «Avisos sobre respuestas de la IA» (13-11-2026), «Contacto de
// quien reserva» (legal_contacto.py, CONTACTO_DESDE: la privacidad y las
// condiciones para negocios, con su versión, 16-11-2026) y «Encargos» (abajo).
const fc = fs.readFileSync(new URL('../legal_contacto.py', import.meta.url), 'utf8').match(/^CONTACTO_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!fc) throw new Error('_fecha_ia.mjs: no encuentro CONTACTO_DESDE en legal_contacto.py');
export const CONTACTO = fc[1] === 'None' ? null : {
  iso: `${fc[2]}-${fc[3]}-${fc[4]}`,
  es: `${Number(fc[4])} de ${MESES_ES[Number(fc[3]) - 1]} de ${fc[2]}`,
  en: `${Number(fc[4])} ${MESES_EN[Number(fc[3]) - 1]} ${fc[2]}`,
};
// «Encargos» (legal_encargos.py, ENCARGOS_DESDE: la privacidad, los términos y las condiciones para negocios, con su
// versión; «-b» si es el mismo día que el contacto, 16-11-2026).
const fe = fs.readFileSync(new URL('../legal_encargos.py', import.meta.url), 'utf8').match(/^ENCARGOS_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!fe) throw new Error('_fecha_ia.mjs: no encuentro ENCARGOS_DESDE en legal_encargos.py');
export const ENCARGOS = fe[1] === 'None' ? null : (() => {
  const iso = `${fe[2]}-${fe[3]}-${fe[4]}`;
  return {
    iso,
    version: CONTACTO && CONTACTO.iso === iso ? `${iso}-b` : iso,
    es: `${Number(fe[4])} de ${MESES_ES[Number(fe[3]) - 1]} de ${fe[2]}`,
    en: `${Number(fe[4])} ${MESES_EN[Number(fe[3]) - 1]} ${fe[2]}`,
  };
})();
// «Preguntas al reservar» (legal_preguntas.py, PREGUNTAS_DESDE: la privacidad y las condiciones para negocios, con
// su versión; «-c» si es el mismo día que el contacto y Encargos, «-b» si solo coincide con Encargos).
const fq = fs.readFileSync(new URL('../legal_preguntas.py', import.meta.url), 'utf8').match(/^PREGUNTAS_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!fq) throw new Error('_fecha_ia.mjs: no encuentro PREGUNTAS_DESDE en legal_preguntas.py');
export const PREGUNTAS = fq[1] === 'None' ? null : (() => {
  const iso = `${fq[2]}-${fq[3]}-${fq[4]}`;
  const conEncargos = ENCARGOS && ENCARGOS.iso === iso;
  return {
    iso,
    version: conEncargos ? `${iso}-${ENCARGOS.version.endsWith('-b') ? 'c' : 'b'}` : iso,
    es: `${Number(fq[4])} de ${MESES_ES[Number(fq[3]) - 1]} de ${fq[2]}`,
    en: `${Number(fq[4])} ${MESES_EN[Number(fq[3]) - 1]} ${fq[2]}`,
  };
})();
// «Oferta flash» → «oferta» (legal_oferta.py, OFERTA_DESDE: el aviso legal, la privacidad, los términos y las
// condiciones para negocios, con su versión; «-b» si es el mismo día que «Preguntas al reservar», 18-11-2026).
const fo = fs.readFileSync(new URL('../legal_oferta.py', import.meta.url), 'utf8').match(/^OFERTA_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!fo) throw new Error('_fecha_ia.mjs: no encuentro OFERTA_DESDE en legal_oferta.py');
export const OFERTA = fo[1] === 'None' ? null : (() => {
  const iso = `${fo[2]}-${fo[3]}-${fo[4]}`;
  return {
    iso,
    version: PREGUNTAS && PREGUNTAS.iso === iso ? `${iso}-b` : iso,
    es: `${Number(fo[4])} de ${MESES_ES[Number(fo[3]) - 1]} de ${fo[2]}`,
    en: `${Number(fo[4])} ${MESES_EN[Number(fo[3]) - 1]} ${fo[2]}`,
  };
})();
// Entidad que ya pagaba (legal_entidad.py, ENTIDAD_DESDE: solo las condiciones para negocios, apartado 3 bis, con su
// versión; «-b» si es el mismo día que «oferta flash» → «oferta», 18-11-2026).
const fen = fs.readFileSync(new URL('../legal_entidad.py', import.meta.url), 'utf8').match(/^ENTIDAD_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!fen) throw new Error('_fecha_ia.mjs: no encuentro ENTIDAD_DESDE en legal_entidad.py');
export const ENTIDAD = fen[1] === 'None' ? null : (() => {
  const iso = `${fen[2]}-${fen[3]}-${fen[4]}`;
  const sig = (v) => (v === iso ? `${iso}-b` : `${iso}-${String.fromCharCode(v.charCodeAt(v.length - 1) + 1)}`);
  return {
    iso,
    version: OFERTA && OFERTA.iso === iso ? sig(OFERTA.version) : iso,
    es: `${Number(fen[4])} de ${MESES_ES[Number(fen[3]) - 1]} de ${fen[2]}`,
    en: `${Number(fen[4])} ${MESES_EN[Number(fen[3]) - 1]} ${fen[2]}`,
  };
})();
// Cada local paga lo suyo (legal_porlocal.py, PORLOCAL_DESDE: solo las condiciones para negocios, apartados 3 bis, 4
// y 5, con su versión; la letra siguiente si es el mismo día que la entidad, 18-11-2026).
const fpl = fs.readFileSync(new URL('../legal_porlocal.py', import.meta.url), 'utf8').match(/^PORLOCAL_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!fpl) throw new Error('_fecha_ia.mjs: no encuentro PORLOCAL_DESDE en legal_porlocal.py');
export const PORLOCAL = fpl[1] === 'None' ? null : (() => {
  const iso = `${fpl[2]}-${fpl[3]}-${fpl[4]}`;
  const sig = (v) => (v === iso ? `${iso}-b` : `${iso}-${String.fromCharCode(v.charCodeAt(v.length - 1) + 1)}`);
  return {
    iso,
    version: ENTIDAD && ENTIDAD.iso === iso ? sig(ENTIDAD.version) : iso,
    es: `${Number(fpl[4])} de ${MESES_ES[Number(fpl[3]) - 1]} de ${fpl[2]}`,
    en: `${Number(fpl[4])} ${MESES_EN[Number(fpl[3]) - 1]} ${fpl[2]}`,
  };
})();
// Textos legales de diciembre (legal_eipd1.py, EIPD1_DESDE: Edad 18, PA-17 y PA-04): los términos, la privacidad, las
// cookies, las condiciones para negocios (una versión, la del día) y las normas.
const fe1 = fs.readFileSync(new URL('../legal_eipd1.py', import.meta.url), 'utf8').match(/^EIPD1_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!fe1) throw new Error('_fecha_ia.mjs: no encuentro EIPD1_DESDE en legal_eipd1.py');
export const EIPD1 = fe1[1] === 'None' ? null : (() => {
  const iso = `${fe1[2]}-${fe1[3]}-${fe1[4]}`;
  return {
    iso,
    version: iso,
    es: `${Number(fe1[4])} de ${MESES_ES[Number(fe1[3]) - 1]} de ${fe1[2]}`,
    en: `${Number(fe1[4])} ${MESES_EN[Number(fe1[3]) - 1]} ${fe1[2]}`,
  };
})();
// Textos de la EIPD, partes 2 y 3 (legal_eipd23.py, EIPD23_DESDE: términos, privacidad, cookies, condiciones para negocios
// —sin versión nueva: van en la de EIPD1 del mismo día— y «Eliminar tu cuenta»).
const fe23 = fs.readFileSync(new URL('../legal_eipd23.py', import.meta.url), 'utf8').match(/^EIPD23_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!fe23) throw new Error('_fecha_ia.mjs: no encuentro EIPD23_DESDE en legal_eipd23.py');
export const EIPD23 = fe23[1] === 'None' ? null : {
  iso: `${fe23[2]}-${fe23[3]}-${fe23[4]}`,
  es: `${Number(fe23[4])} de ${MESES_ES[Number(fe23[3]) - 1]} de ${fe23[2]}`,
  en: `${Number(fe23[4])} ${MESES_EN[Number(fe23[3]) - 1]} ${fe23[2]}`,
};
// Textos pendientes, tanda 1 (legal_textos1.py, TEXTOS1_DESDE: privacidad, términos, condiciones para negocios —sin
// versión nueva: van en la de EIPD1—, aviso legal, normas y soporte).
const ft1 = fs.readFileSync(new URL('../legal_textos1.py', import.meta.url), 'utf8').match(/^TEXTOS1_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!ft1) throw new Error('_fecha_ia.mjs: no encuentro TEXTOS1_DESDE en legal_textos1.py');
export const TEXTOS1 = ft1[1] === 'None' ? null : {
  iso: `${ft1[2]}-${ft1[3]}-${ft1[4]}`,
  es: `${Number(ft1[4])} de ${MESES_ES[Number(ft1[3]) - 1]} de ${ft1[2]}`,
  en: `${Number(ft1[4])} ${MESES_EN[Number(ft1[3]) - 1]} ${ft1[2]}`,
};
// Textos, tanda 2 (legal_textos2.py, TEXTOS2_DESDE: términos —versión nueva, que se vuelve a aceptar—, privacidad,
// cookies, aviso legal, normas, «Eliminar tu cuenta» y condiciones para negocios —versión nueva del día—).
const ft2 = fs.readFileSync(new URL('../legal_textos2.py', import.meta.url), 'utf8').match(/^TEXTOS2_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!ft2) throw new Error('_fecha_ia.mjs: no encuentro TEXTOS2_DESDE en legal_textos2.py');
export const TEXTOS2 = ft2[1] === 'None' ? null : {
  iso: `${ft2[2]}-${ft2[3]}-${ft2[4]}`,
  version: `${ft2[2]}-${ft2[3]}-${ft2[4]}`,
  es: `${Number(ft2[4])} de ${MESES_ES[Number(ft2[3]) - 1]} de ${ft2[2]}`,
  en: `${Number(ft2[4])} ${MESES_EN[Number(ft2[3]) - 1]} ${ft2[2]}`,
};
// Textos del 15-12, con los puntos (legal_textos3.py, TEXTOS3_DESDE: términos —versión nueva, que se vuelve a aceptar—,
// privacidad, cookies, normas, «Eliminar tu cuenta» y condiciones para negocios —versión nueva del día—; el aviso legal
// y el soporte solo cambian la versión de la cabecera).
const ft3 = fs.readFileSync(new URL('../legal_textos3.py', import.meta.url), 'utf8').match(/^TEXTOS3_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!ft3) throw new Error('_fecha_ia.mjs: no encuentro TEXTOS3_DESDE en legal_textos3.py');
export const TEXTOS3 = ft3[1] === 'None' ? null : {
  iso: `${ft3[2]}-${ft3[3]}-${ft3[4]}`,
  version: `${ft3[2]}-${ft3[3]}-${ft3[4]}`,
  es: `${Number(ft3[4])} de ${MESES_ES[Number(ft3[3]) - 1]} de ${ft3[2]}`,
  en: `${Number(ft3[4])} ${MESES_EN[Number(ft3[3]) - 1]} ${ft3[2]}`,
};
// Textos del 17-12 (legal_rg2.py, RG2_DESDE; revisión general 2, aprobada por Iván el 17-12-2026): privacidad, términos,
// condiciones para negocios, cookies y «Eliminar tu cuenta» cambian la fecha de «Última actualización» (y «En vigor desde»
// donde la cabecera lo dice), pero no la versión: nada se vuelve a aceptar.
const frg2 = fs.readFileSync(new URL('../legal_rg2.py', import.meta.url), 'utf8').match(/^RG2_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!frg2) throw new Error('_fecha_ia.mjs: no encuentro RG2_DESDE en legal_rg2.py');
export const RG2 = frg2[1] === 'None' ? null : {
  iso: `${frg2[2]}-${frg2[3]}-${frg2[4]}`,
  es: `${Number(frg2[4])} de ${MESES_ES[Number(frg2[3]) - 1]} de ${frg2[2]}`,
  en: `${Number(frg2[4])} ${MESES_EN[Number(frg2[3]) - 1]} ${frg2[2]}`,
};
const PAGINAS_RG2 = ['/privacidad', '/en/privacy', '/terminos', '/en/terms', '/negocios', '/en/business-terms',
  '/cookies', '/en/cookies', '/eliminar-cuenta', '/en/delete-account'];
// B4 de la revisión general 4 (legal_b4.py, B4_DESDE; aprobada y publicada el 17-12-2026, después de RG2): una línea más
// arriba del historial en la privacidad y en las condiciones para negocios. Sin versión nueva.
const fb4 = fs.readFileSync(new URL('../legal_b4.py', import.meta.url), 'utf8').match(/^B4_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!fb4) throw new Error('_fecha_ia.mjs: no encuentro B4_DESDE en legal_b4.py');
export const B4 = fb4[1] === 'None' ? null : { iso: `${fb4[2]}-${fb4[3]}-${fb4[4]}` };
// Textos del 18-12 (legal_1812.py, T1812_DESDE; H-1 y H-2 de BORRADOR_HISTORIAL y SE-1 y SE-2 de BORRADOR_SENALES_EDAD,
// aprobados por Iván el 18-12-2026): la privacidad y los términos cambian la fecha de «Última actualización» (y la
// privacidad, «En vigor desde»), sin versión nueva; una línea más arriba de su historial. Lo nuevo lo mira
// legal_rg2_check.mjs.
const f1812 = fs.readFileSync(new URL('../legal_1812.py', import.meta.url), 'utf8').match(/^T1812_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!f1812) throw new Error('_fecha_ia.mjs: no encuentro T1812_DESDE en legal_1812.py');
export const T1812 = f1812[1] === 'None' ? null : {
  iso: `${f1812[2]}-${f1812[3]}-${f1812[4]}`,
  es: `${Number(f1812[4])} de ${MESES_ES[Number(f1812[3]) - 1]} de ${f1812[2]}`,
  en: `${Number(f1812[4])} ${MESES_EN[Number(f1812[3]) - 1]} ${f1812[2]}`,
};
export const PAGINAS_1812 = new Set(['/privacidad', '/en/privacy', '/terminos', '/en/terms']);
// Líneas de historial que los textos del 17-12 ponen arriba de las de antes (como mucho): las de RG2 (la del día y la
// corrección de las traducciones) y la de B4; y, encima, la del 18-12 (privacidad y términos).
export const LINEAS_RG2 = (RG2 ? 2 : 0) + (B4 ? 1 : 0) + (T1812 ? 1 : 0);
// Lo que sustituyen los textos del 17-12: con RG2_DESDE puesto, esa comprobación de antes no se espera; lo nuevo lo mira
// legal_rg2_check.mjs.
export const soloSinRG2 = (re) => (RG2 ? /(?:)/ : re);
// «En vigor desde el …» de la cabecera de la privacidad, las cookies y «Eliminar tu cuenta» (los términos dicen desde
// cuándo vale la versión que se acepta, que no cambia): con RG2_DESDE puesto, la fecha del 17-12.
const VIGOR_RG2 = new Set(['/privacidad', '/en/privacy', '/cookies', '/en/cookies', '/eliminar-cuenta', '/en/delete-account']);
export function enVigorRG2(ruta, re) {
  if (!RG2 || !VIGOR_RG2.has(ruta) || !(re instanceof RegExp)) return re;
  // La privacidad, con los textos del 18-12, en vigor desde ese día.
  const f = T1812 && PAGINAS_1812.has(ruta) ? T1812 : RG2;
  const s = re.source
    .replace(/(En vigor desde el )\d{1,2} de \p{L}+ de \d{4}/u, `$1${f.es}`)
    .replace(/(In force since )\d{1,2} \p{L}+ \d{4}/u, `$1${f.en}`);
  return s === re.source ? re : new RegExp(s, re.flags);
}
const NEGOCIOS0 = EIPD1 ? { ...EIPD1 } : PORLOCAL ? { ...PORLOCAL } : ENTIDAD ? { ...ENTIDAD } : OFERTA ? { ...OFERTA } : PREGUNTAS ? { ...PREGUNTAS } : ENCARGOS ? { ...ENCARGOS } : CONTACTO ? { ...CONTACTO, version: CONTACTO.iso } : null;
const NEGOCIOS1 = TEXTOS1 && NEGOCIOS0 ? { ...NEGOCIOS0, es: TEXTOS1.es, en: TEXTOS1.en } : NEGOCIOS0;
const NEGOCIOS = TEXTOS3 ? { ...TEXTOS3 } : TEXTOS2 ? { ...TEXTOS2 } : NEGOCIOS1;
const PRIV = TEXTOS3 || TEXTOS2 || TEXTOS1 || EIPD23 || EIPD1 || OFERTA || PREGUNTAS || ENCARGOS;
const TERM = TEXTOS3 || TEXTOS2 || TEXTOS1 || EIPD23 || EIPD1 || OFERTA || ENCARGOS;
const NORM = TEXTOS3 || TEXTOS2 || TEXTOS1 || EIPD1;
const AVIS = TEXTOS2 || TEXTOS1 || OFERTA;
const COOK = TEXTOS3 || TEXTOS2 || EIPD23 || EIPD1;
const ELIM = TEXTOS3 || TEXTOS2 || EIPD23;
// Con la tanda 2, la versión de los términos (VERSION, la que dice la cabecera de todos los textos menos /negocios) es
// la del día: las pruebas de antes que miran «Versión 2026-09-29» la reciben cambiada.
const VT = TEXTOS3 ? { version: TEXTOS3.version } : TEXTOS2 ? { version: TEXTOS2.version } : {};
export const POSTERIOR = {
  // Sin `version` (sin la tanda 2): la cabecera de la privacidad dice la de los términos (VERSION), que no cambiaba.
  '/privacidad': PRIV ? { es: PRIV.es, en: PRIV.en, ...VT } : CONTACTO || { es: '13 de noviembre de 2026', en: '13 November 2026' },
  '/en/privacy': PRIV ? { es: PRIV.es, en: PRIV.en, ...VT } : CONTACTO || { es: '13 de noviembre de 2026', en: '13 November 2026' },
  ...(NEGOCIOS ? { '/negocios': NEGOCIOS, '/en/business-terms': NEGOCIOS } : {}),
  ...(TERM ? { '/terminos': { es: TERM.es, en: TERM.en, ...VT }, '/en/terms': { es: TERM.es, en: TERM.en, ...VT } } : {}),
  ...(COOK ? { '/cookies': { es: COOK.es, en: COOK.en, ...VT }, '/en/cookies': { es: COOK.es, en: COOK.en, ...VT } } : {}),
  ...(ELIM ? { '/eliminar-cuenta': { es: ELIM.es, en: ELIM.en, ...VT }, '/en/delete-account': { es: ELIM.es, en: ELIM.en, ...VT } } : {}),
  ...(NORM ? { '/normas': { es: NORM.es, en: NORM.en, ...VT }, '/en/community-guidelines': { es: NORM.es, en: NORM.en, ...VT } } : {}),
  ...(AVIS ? { '/aviso-legal': { es: AVIS.es, en: AVIS.en, ...VT }, '/en/legal-notice': { es: AVIS.es, en: AVIS.en, ...VT } } : {}),
  ...(TEXTOS1 ? { '/soporte': { es: TEXTOS1.es, en: TEXTOS1.en, ...VT }, '/en/support': { es: TEXTOS1.es, en: TEXTOS1.en, ...VT } } : {}),
};

if (RG2) for (const r of PAGINAS_RG2) POSTERIOR[r] = { ...(POSTERIOR[r] || {}), es: RG2.es, en: RG2.en };
if (T1812) for (const r of PAGINAS_1812) POSTERIOR[r] = { ...(POSTERIOR[r] || {}), es: T1812.es, en: T1812.en };

// La versión de las condiciones para negocios que dice la cabecera de /negocios (la más nueva).
export const VERSION_NEGOCIOS = TEXTOS3?.version || TEXTOS2?.version || EIPD1?.version || PORLOCAL?.version || ENTIDAD?.version || OFERTA?.version || PREGUNTAS?.version || ENCARGOS?.version || CONTACTO?.iso || IA?.iso || '2026-11-05';

export function fechaLegal(ruta, cabecera) {
  const p = POSTERIOR[ruta];
  if (p) {
    const c = cabecera
      .replace(/(Última actualización: )\d{1,2} de \p{L}+ de \d{4}/u, `$1${p.es}`)
      .replace(/(Last updated: )\d{1,2} \p{L}+ \d{4}/u, `$1${p.en}`);
    return p.version ? c.replace(/(Versi[óo]n )\d{4}-\d{2}-\d{2}(-[a-z])?/, `$1${p.version}`) : c;
  }
  if (!IA || !PAGINAS_IA.has(ruta)) return cabecera;
  let c = cabecera
    .replace(/(Última actualización: )\d{1,2} de \p{L}+ de \d{4}/u, `$1${IA.es}`)
    .replace(/(Last updated: )\d{1,2} \p{L}+ \d{4}/u, `$1${IA.en}`);
  if (ruta === '/negocios' || ruta === '/en/business-terms') c = c.replace(/(Versi[óo]n )\d{4}-\d{2}-\d{2}(-[a-z])?/, `$1${IA.iso}`);
  return c;
}

// Lo que los textos de IA sustituyen (p. ej. «la hace Google Translate»): con IA_DESDE puesto, esa
// comprobación de antes no se espera (una expresión que siempre casa); lo nuevo lo mira legal_ia_check.mjs.
export const soloSinIA = (re) => (IA ? /(?:)/ : re);

// Lo que los textos de diciembre sustituyen (Edad 18, PA-17 y PA-04): con EIPD1_DESDE puesto, esa comprobación de antes
// no se espera; lo nuevo lo mira legal_eipd1_check.mjs.
export const soloSinEIPD1 = (re) => (EIPD1 ? /(?:)/ : re);

// Lo que sustituyen los textos de la EIPD, partes 2 y 3: con EIPD23_DESDE puesto, esa comprobación de antes no se espera;
// lo nuevo lo mira legal_eipd23_check.mjs.
export const soloSinEIPD23 = (re) => (EIPD23 ? /(?:)/ : re);

// Lo que sustituyen los textos pendientes, tanda 1 (el aviso de fechas de arriba de /negocios, T18; el contacto de quien
// reserva, EQ-1…): con TEXTOS1_DESDE puesto, esa comprobación de antes no se espera; lo nuevo lo mira
// legal_textos1_check.mjs.
export const soloSinTEXTOS1 = (re) => (TEXTOS1 ? /(?:)/ : re);

// Lo que sustituyen los textos de la tanda 2 (la frase de SENS-1 del widget, la versión 2026-12-10 de las condiciones,
// «La app» de las cookies…): con TEXTOS2_DESDE puesto, esa comprobación de antes no se espera; lo nuevo lo mira
// legal_textos2_check.mjs.
export const soloSinTEXTOS2 = (re) => (TEXTOS2 ? /(?:)/ : re);

// Lo que sustituyen los textos del 15-12 (los gustos «de 3 a 5», la cabecera de los términos de la tanda 2, la frase del
// widget en un sitio sensible…): con TEXTOS3_DESDE puesto, esa comprobación de antes no se espera; lo nuevo lo mira
// legal_textos3_check.mjs.
export const soloSinTEXTOS3 = (re) => (TEXTOS3 ? /(?:)/ : re);
