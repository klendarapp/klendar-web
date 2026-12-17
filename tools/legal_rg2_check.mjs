// Prueba de los textos legales del 17-12 (legal_rg2.py, RG2_DESDE; revisión general 2, aprobada por Iván el 17-12-2026 y
// en vigor al publicarse): privacidad, términos, condiciones para negocios, cookies y «Eliminar tu cuenta» con la fecha
// nueva y SIN versión nueva (términos y condiciones siguen en la 2026-12-15: nada se vuelve a aceptar); frases de cada
// cambio (RG2-1…RG2-31; RG2-8 no se publica); el historial (la línea del día, la corrección de las traducciones, RG2-9, y
// «sin los 15 días de aviso» en las líneas de /negocios del 10, 11 y 15-12, RG2-25); lo de antes, fuera de lo vigente
// (la clave klendar.sorteosWeb). En los otros 6 idiomas, todo traducido y las mismas filas que en español. Sin
// desplazamiento horizontal ni errores de JavaScript. Chromium y WebKit, móvil (390 × 844) y escritorio (1280 × 800).
//
//   PW=<ruta a playwright> node tools/legal_rg2_check.mjs          (arranca su propia web con datos de mentira)
//   BASE=http://localhost:8871 PW=… node tools/legal_rg2_check.mjs   (con un `SUPABASE_BLOQUEADO=1 node tools/serve_dev.mjs` ya en marcha)
import fs from 'node:fs';
import { playwright, servidorSeguro } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';

const fuente = fs.readFileSync(new URL('../legal_rg2.py', import.meta.url), 'utf8');
const m = fuente.match(/^RG2_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!m) throw new Error('legal_rg2_check: no encuentro RG2_DESDE en legal_rg2.py');
if (m[1] === 'None') {
  console.log('RG2_DESDE = None en legal_rg2.py: no hay textos nuevos que mirar.');
  process.exit(0);
}
const MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const F = { es: `${Number(m[4])} de ${MESES_ES[Number(m[3]) - 1]} de ${m[2]}`, en: `${Number(m[4])} ${MESES_EN[Number(m[3]) - 1]} ${m[2]}` };
// La versión no cambia: la de los términos (VERSION de build_legal.py) y la de las condiciones siguen en la del 15-12.
const VERSION = '2026-12-15';
const build = fs.readFileSync(new URL('../build_legal.py', import.meta.url), 'utf8');
const vb = build.match(/^VERSION = '([^']+)'/m);

const { chromium, webkit } = playwright();
const web = process.env.BASE ? null : await webConDatos({ puerto: Number(process.env.PORT || 9124) });
const BASE = process.env.BASE || web.BASE;
await servidorSeguro(BASE);
let fallos = 0;
const ok = (c, msg) => { if (!c) { fallos++; console.log('FALLO:', msg); } else console.log('ok:', msg); };
ok(vb && vb[1] === VERSION, `build_legal.py: VERSION sigue en ${VERSION} (${vb && vb[1]})`);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// La línea del historial con la fecha del día, la primera.
const HES = (t) => new RegExp(`Historial de cambios\\s+(?:Ver el historial de cambios\\s+)?${esc(F.es)}: ${t}`);
const HEN = (t) => new RegExp(`Change history\\s+(?:See the change history\\s+)?${esc(F.en)}: ${t}`);
const SIN_AVISO_ES = 'Como aún no hay negocios usando Klendar, se aplica al publicarse, sin los 15 días de aviso.';
const SIN_AVISO_EN = 'As no businesses are using Klendar yet, it applies on publication, without the 15 days\' notice.';

// [ruta, cabecera, lo que tiene que salir, lo que ya no puede salir fuera del historial]
const PAGINAS = [
  ['/privacidad', `Última actualización: ${F.es} · Versión ${VERSION}`, [
    new RegExp(`Versión ${VERSION}\\s+En vigor desde el ${esc(F.es)}\\.`),
    /Algunas funciones de esta política se ponen en marcha poco a poco/,
    /si a tu cuenta le falta la fecha de nacimiento, cuándo empezó el plazo para ponerla/,
    /Qué correo te mandamos y cuándo, 400 días/,
    /Los avisos que te mandamos por ello, 120 días\./,
    /ese registro, sin las respuestas, se guarda 12 meses/,
    /Los avisos de tu bandeja de Notificaciones, 90 días/,
    /si administración cambia la persona propietaria del negocio, quién lo era, quién lo es, el motivo y cuándo/,
    /Apple \(Apple Distribution International Ltd\., Irlanda\): en iPhone, los avisos llegan a través del servicio de notificaciones de Apple/,
    /Si tu cuenta es de antes de que pidiéramos la fecha y aún no la tiene, no puedes reservar, conseguir códigos, opinar ni guardar nada hasta ponerla/,
    HES('Funciones que se ponen en marcha poco a poco \\(apartado 2\\)'),
    /Corrección en las traducciones al inglés y al francés, para que digan lo mismo que el español; sin cambio de contenido\./,
  ], []],
  ['/en/privacy', `Last updated: ${F.en} · Version ${VERSION}`, [
    new RegExp(`Version ${VERSION}\\s+In force since ${esc(F.en)}\\.`),
    /Apple \(Apple Distribution International Ltd\., Ireland\)/,
    HEN('Features switched on gradually \\(section 2\\)'),
  ], []],
  ['/terminos', `Última actualización: ${F.es} · Versión ${VERSION}`, [
    new RegExp(`En vigor desde el 15 de diciembre de 2026\\. Es la versión que pedimos aceptar desde esa fecha`),
    /Una cuenta sin fecha de nacimiento no puede usar Klendar hasta ponerla; si no la pone en 30 días desde que se lo pedimos, la eliminamos/,
    /Mientras dura, si eres del equipo de un negocio o RRPP de un local, tampoco puedes ver ni usar nada de él\./,
    HES('Una cuenta sin fecha de nacimiento no puede usar Klendar hasta ponerla[^\\n]+Solo informa: no hay versión nueva ni hay que volver a aceptar nada\\.'),
  ], []],
  ['/en/terms', `Last updated: ${F.en} · Version ${VERSION}`, [
    HEN('An account without a date of birth can\'t use Klendar[^\\n]+Information only: there\'s no new version and nothing to accept again\\.'),
  ], []],
  ['/negocios', `Última actualización: ${F.es} · Versión ${VERSION}`, [
    new RegExp(`Versión vigente: ${VERSION}`),
    /Si Klendar suspende o cierra la cuenta de alguien de tu equipo o de uno de tus RRPP, mientras dure no puede ver ni hacer nada en tu Negocio/,
    /Si pausa una publicación, deja de verse, pero las reservas y los códigos ya dados siguen valiendo y debe honrarlos\./,
    /Cuando Klendar la tenga activada, puedes/,
    /Si la anulamos porque no estaba justificada, le devolvemos la parte de ese tiempo\./,
    /<?no se cobra nada hasta el día siguiente al último de la prueba/,
    HES(`Apartado 1: qué puede dar cada uno del equipo[^\\n]+${esc(SIN_AVISO_ES)}`),
    /Corrección en las traducciones al inglés y al francés, para que digan lo mismo que el español; sin cambio de contenido\./,
    new RegExp(`15 de diciembre de 2026: Versión 2026-12-15, que se aplica desde el 15 de diciembre de 2026\\.[^\\n]*${esc(SIN_AVISO_ES)}`),
  ], [/Se aplica desde que se publica\./]],
  ['/en/business-terms', `Last updated: ${F.en} · Version ${VERSION}`, [
    /wasn't justified, we refund the part for that time\./,
    HEN(`Section 1: what each team member can give[^\\n]+${esc(SIN_AVISO_EN)}`),
  ], [/It applies from publication\./]],
  ['/cookies', `Última actualización: ${F.es} · Versión ${VERSION}`, [
    new RegExp(`Versión ${VERSION}\\s+En vigor desde el ${esc(F.es)}\\.`),
    /klendar\.medias\.…\s+Panel del negocio, «Publicar algo» \(almacenamiento local\)/,
    /klendar\.fechasPendientes\.…/,
    /klendar\.aforo\.pendiente/,
    /klendar\.mapa\.camara/,
    /klendar_lang_auto/,
    /klendar\.admin\.bandeja\.filtro/,
    /challenges\.cloudflare\.com/,
    HES('Claves que faltaban en la tabla'),
  ], [/klendar\.sorteosWeb/]],
  ['/en/cookies', `Last updated: ${F.en} · Version ${VERSION}`, [
    new RegExp(`Version ${VERSION}\\s+In force since ${esc(F.en)}\\.`),
    /klendar\.medias\.…/,
    HEN('Keys missing from the table'),
  ], [/klendar\.sorteosWeb/]],
  ['/eliminar-cuenta', `Última actualización: ${F.es} · Versión ${VERSION}`, [
    new RegExp(`Versión ${VERSION}\\s+En vigor desde el ${esc(F.es)}\\.`),
    /Si eres del equipo de un negocio \(encargado o empleado\), dejas de serlo/,
    /Tu historial de consentimientos\./,
    /Si tienes permisos de administración de Klendar, antes tienen que quitártelos\./,
    HES('Si eres del equipo de un negocio, dejas de serlo'),
  ], []],
  ['/en/delete-account', `Last updated: ${F.en} · Version ${VERSION}`, [
    new RegExp(`Version ${VERSION}\\s+In force since ${esc(F.en)}\\.`),
    /Your consent history\./,
    HEN('If you\'re on a business\'s team, you stop being on it'),
  ], []],
];
// RG2-8 no se publica: ningún proveedor nuevo de esos en la privacidad.
const NUNCA = [/Cloud Vision/, /Natural Language/, /DeepL/, /Open-Meteo/];

async function legales(nav, nombre, t, vp) {
  const ctx = await nav.newContext({ viewport: vp });
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  const n = `${nombre}/${t}`;
  for (const [ruta, cab, esperas, fuera] of PAGINAS) {
    const r = await p.goto(`${BASE}${ruta}`);
    const txt = (await p.evaluate(() => { document.querySelectorAll('details').forEach((d) => { d.open = true; }); return document.body.innerText; })).replace(/ /g, ' ');
    const vigente = txt.split(/Historial de cambios|Change history/)[0];
    ok(r.status() === 200, `${n} ${ruta}: 200`);
    ok(txt.includes(cab), `${n} ${ruta}: «${cab}»`);
    for (const re of esperas) ok(re.test(txt), `${n} ${ruta}: ${re.source.slice(0, 70)}`);
    for (const re of fuera) ok(!re.test(vigente), `${n} ${ruta}: ya no dice ${re.source.slice(0, 60)}`);
    if (ruta === '/privacidad' || ruta === '/en/privacy') for (const re of NUNCA) ok(!re.test(txt), `${n} ${ruta}: no dice ${re.source}`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 0),
      `${n} ${ruta}: sin desplazamiento horizontal`);
  }
  ok(errores.length === 0, `${n}: sin errores de JavaScript (${errores.join(' | ')})`);
  await ctx.close();
}

// Los otros 6 idiomas (ficheros, sin navegador): nada en español en las páginas que cambian, la fecha nueva y la versión
// de siempre en la cabecera, las mismas filas que en español y la línea del día arriba del historial.
const PAG = {
  ca: ['ca/privadesa.html', 'ca/termes.html', 'ca/condicions-negocis.html', 'ca/galetes.html', 'ca/eliminar-compte.html'],
  gl: ['gl/privacidade.html', 'gl/termos.html', 'gl/condicions-negocios.html', 'gl/cookies.html', 'gl/eliminar-conta.html'],
  eu: ['eu/pribatutasuna.html', 'eu/baldintzak.html', 'eu/negozio-baldintzak.html', 'eu/cookieak.html', 'eu/kontua-ezabatu.html'],
  fr: ['fr/confidentialite.html', 'fr/conditions.html', 'fr/conditions-commerces.html', 'fr/cookies.html', 'fr/supprimer-compte.html'],
  de: ['de/datenschutz.html', 'de/nutzungsbedingungen.html', 'de/geschaeftsbedingungen.html', 'de/cookies.html', 'de/konto-loeschen.html'],
  it: ['it/privacy.html', 'it/termini.html', 'it/condizioni-attivita.html', 'it/cookie.html', 'it/elimina-account.html'],
};
const ES = ['privacidad.html', 'terminos.html', 'negocios.html', 'cookies.html', 'eliminar-cuenta.html'];
const lee = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const cuenta = (h, re) => (h.match(re) || []).length;
for (const [l, fs_] of Object.entries(PAG)) {
  fs_.forEach((f, i) => {
    const h = lee(f);
    const es = lee(ES[i]);
    ok(!h.includes('<span lang="es">'), `${l}: ${f} sin trozos en español`);
    ok(new RegExp(`<div class="meta">[^<]*2026[^<]*${VERSION}`).test(h) && /<div class="meta">[^<]*17/.test(h), `${l}: ${f}, cabecera del 17 con la versión ${VERSION}`);
    ok(cuenta(h, /<tr>/g) === cuenta(es, /<tr>/g) && cuenta(h, /<li>/g) === cuenta(es, /<li>/g), `${l}: ${f}, las mismas filas y puntos que en español`);
    ok(!/sorteosWeb/.test(h.split('id="historial"')[0]), `${l}: ${f} sin klendar.sorteosWeb fuera del historial`);
  });
}

for (const [nombre, tipo] of [['chromium', chromium], ['webkit', webkit]]) {
  const nav = await tipo.launch();
  for (const [t, vp] of [['movil', { width: 390, height: 844 }], ['escritorio', { width: 1280, height: 800 }]]) {
    await legales(nav, nombre, t, vp);
  }
  await nav.close();
}
if (web) await web.cierra();
console.log(fallos ? `\n${fallos} fallos.` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
