// Prueba de los textos legales del 17-12 (legal_rg2.py, RG2_DESDE; revisión general 2, aprobada por Iván el 17-12-2026 y
// en vigor al publicarse): privacidad, términos, condiciones para negocios, cookies y «Eliminar tu cuenta» con la fecha
// nueva y SIN versión nueva (términos y condiciones siguen en la 2026-12-15: nada se vuelve a aceptar); frases de cada
// cambio (RG2-1…RG2-31; RG2-8 no se publica); el historial (la línea del día, la corrección de las traducciones, RG2-9, y
// «sin los 15 días de aviso» en las líneas de /negocios del 10, 11 y 15-12, RG2-25); lo de antes, fuera de lo vigente
// (la clave klendar.sorteosWeb). En los otros 6 idiomas, todo traducido y las mismas filas que en español. Sin
// desplazamiento horizontal ni errores de JavaScript. Chromium y WebKit, móvil (390 × 844) y escritorio (1280 × 800).
// Y B4 (legal_b4.py, B4_DESDE; revisión general 4, aprobada el 17-12 y publicada después de RG2 el mismo día): lo que se
// guarda de un negocio eliminado en la privacidad (B4-1 y B4-2) y en «Eliminar el Negocio» (B4-3), su línea la primera
// del historial (en /negocios, «sin los 15 días de aviso») y, en los otros 6 idiomas, sus frases traducidas.
// Y los textos del 18-12 (legal_1812.py, T1812_DESDE; aprobados por Iván el 18-12 y en vigor al publicarse, sin versión
// nueva): H-1 (términos, apartado 3, lo de un negocio que deja Klendar sigue en tu historial), H-2 (privacidad, fila
// «Favoritos, reseñas, canjes y sellos»), SE-1 (privacidad, apartado 4, señales de edad de la tienda) y SE-2 (términos,
// apartado 2); H-3 NO cambia (cupones y regalos, 400 días). La privacidad y los términos llevan la fecha del 18 en la
// cabecera y su línea la primera del historial (las del 17, debajo); en los otros 6 idiomas, sus frases traducidas.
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
const fb4 = fs.readFileSync(new URL('../legal_b4.py', import.meta.url), 'utf8').match(/^B4_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!fb4) throw new Error('legal_rg2_check: no encuentro B4_DESDE en legal_b4.py');
// B4 se publicó el mismo día que RG2: su línea va delante de las de RG2 en el historial.
const B4 = fb4[1] !== 'None';
if (B4 && fb4[1] !== m[1]) throw new Error('legal_rg2_check: B4_DESDE no es el día de RG2_DESDE; esta prueba da por hecho que es el mismo');
// Los textos del 18-12 van encima: en la privacidad y los términos, la fecha de la cabecera es la suya y su línea va
// delante de las del 17 en el historial.
const f18 = fs.readFileSync(new URL('../legal_1812.py', import.meta.url), 'utf8').match(/^T1812_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!f18) throw new Error('legal_rg2_check: no encuentro T1812_DESDE en legal_1812.py');
const MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const F = { es: `${Number(m[4])} de ${MESES_ES[Number(m[3]) - 1]} de ${m[2]}`, en: `${Number(m[4])} ${MESES_EN[Number(m[3]) - 1]} ${m[2]}` };
const T18 = f18[1] === 'None' ? null : { es: `${Number(f18[4])} de ${MESES_ES[Number(f18[3]) - 1]} de ${f18[2]}`, en: `${Number(f18[4])} ${MESES_EN[Number(f18[3]) - 1]} ${f18[2]}`, dia: String(Number(f18[4])) };
const PAGINAS_T18 = new Set(['/privacidad', '/en/privacy', '/terminos', '/en/terms']);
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
// La línea del historial con la fecha del día: la primera del 17 (B4) o detrás de otras del mismo día (las de RG2,
// detrás de B4). Encima puede ir la del 18-12 (privacidad y términos).
const D18_ES = T18 ? `(?:${esc(T18.es)}: [^\\n]+\\s+)?` : '';
const D18_EN = T18 ? `(?:${esc(T18.en)}: [^\\n]+\\s+)?` : '';
const HES1 = (t) => new RegExp(`Historial de cambios\\s+(?:Ver el historial de cambios\\s+)?${D18_ES}${esc(F.es)}: ${t}`);
const HEN1 = (t) => new RegExp(`Change history\\s+(?:See the change history\\s+)?${D18_EN}${esc(F.en)}: ${t}`);
const HES = (t) => new RegExp(`Historial de cambios\\s+(?:Ver el historial de cambios\\s+)?${D18_ES}(?:${esc(F.es)}: [^\\n]+\\s+)*${esc(F.es)}: ${t}`);
const HEN = (t) => new RegExp(`Change history\\s+(?:See the change history\\s+)?${D18_EN}(?:${esc(F.en)}: [^\\n]+\\s+)*${esc(F.en)}: ${t}`);
// La del 18-12, la primera.
const HES18 = (t) => new RegExp(`Historial de cambios\\s+(?:Ver el historial de cambios\\s+)?${esc(T18.es)}: ${t}`);
const HEN18 = (t) => new RegExp(`Change history\\s+(?:See the change history\\s+)?${esc(T18.en)}: ${t}`);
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
// B4-1…B4-3 (legal_b4.py): [ruta, lo que tiene que salir, lo que ya no puede salir fuera del historial].
const PAGINAS_B4 = [
  ['/privacidad', [
    /cifras sin datos personales\)\. También conservamos, aparte y sin acceso desde la app ni la web, la constancia de las condiciones para negocios y, si lo aceptó, del encargo de tratamiento de las respuestas de salud \(qué versión, cuándo y con qué cuenta\), 6 años desde que se elimina el negocio, para poder demostrar lo que se aceptó si hay una reclamación; y el registro de quién abrió las respuestas de salud de sus eventos \(sin las respuestas\), hasta que se cumplen 12 meses de cada acceso\. El registro de un cambio de propietario/,
    /que deja registrado cada acceso \(ese registro, sin las respuestas, se guarda 12 meses, también si se borra el evento o el negocio\);/,
    HES1('Al eliminar un negocio, guardamos aparte la constancia de las condiciones para negocios'),
  ], [/se guarda 12 meses\);/]],
  ['/en/privacy', [
    /We also keep, separately and with no access from the app or the website, the record of the business terms/,
    /is kept for 12 months, also if the event or the business is deleted\);/,
    HEN1('When a business is deleted, we keep separately the record of the business terms'),
  ], [/is kept for 12 months\);/]],
  ['/negocios', [
    /Los datos de facturación se conservan el plazo legal \(fiscal 4 años, mercantil 6 años\)\. La constancia de las condiciones y del encargo de tratamiento aceptados se conserva 6 años, y el registro de accesos a las respuestas de salud, hasta cumplir sus 12 meses\./,
    HES1(`Apartado 5, «Eliminar el Negocio»: la constancia de las condiciones[^\\n]+${esc(SIN_AVISO_ES)}`),
  ], []],
  ['/en/business-terms', [
    /The record of the terms and of the data processing agreement accepted is kept for 6 years, and the log of access to health answers, until its 12 months are up\./,
    HEN1(`Section 5, “Deleting the Business”: the record of the terms[^\\n]+${esc(SIN_AVISO_EN)}`),
  ], []],
];
if (B4) {
  for (const [ruta, esperas, fuera] of PAGINAS_B4) {
    const p = PAGINAS.find((x) => x[0] === ruta);
    p[2].push(...esperas);
    p[3].push(...fuera);
  }
}
// H-1, H-2, SE-1 y SE-2 (legal_1812.py): [ruta, lo que tiene que salir, lo que ya no puede salir fuera del historial].
const PAGINAS_T18_TEXTOS = T18 ? [
  ['/privacidad', [
    /Mientras exista la cuenta\. Si el negocio deja Klendar, tu historial con él se queda en tu cuenta con el nombre del negocio de ese momento; si eliminas la cuenta, se borra con ella\. Las reseñas se muestran/,
    /4\. Menores de edad\s+Klendar es solo para mayores de 18 años\.[^\n]+\s+Señales de edad de tu tienda de aplicaciones\. En la app de iPhone \(iOS 26 o posterior\) y de Android, Klendar pregunta a Apple o a Google Play si tienes menos de 18 años, cuando abres la app por primera vez, al crear la cuenta, al entrar y cada 30 días\./,
    /La respuesta se usa solo en tu móvil: no la guardamos en nuestros sistemas ni la usamos para nada más\. En el móvil solo queda la fecha de la última consulta y, si la tienda dijo que eres menor, esa marca\. Compartir tu edad con las aplicaciones se decide en los ajustes de tu cuenta de Apple o de Google \(o los de tu familia\)\./,
    // H-3 no cambia: cupones y regalos, 400 días.
    /Los cupones y regalos, 400 días desde que te llegan/,
    HES18('Si un negocio deja Klendar, tu historial con él se queda en tu cuenta con su nombre de ese momento[^\\n]+\\(apartado 4\\)\\.'),
  ], []],
  ['/en/privacy', [
    /While the account exists\. If the business leaves Klendar, your history with it stays in your account with the business's name at that time; if you delete your account, it is deleted with it\./,
    /Age signals from your app store\. In the iPhone app \(iOS 26 or later\) and the Android app, Klendar asks Apple or Google Play whether you are under 18/,
    /The answer is only used on your phone: we don't store it on our systems or use it for anything else\./,
    HEN18('If a business leaves Klendar, your history with it stays in your account[^\\n]+\\(section 4\\)\\.'),
  ], []],
  ['/terminos', [
    /se lo puedes reclamar al negocio \(apartado 3 bis\)\. Lo que ya tenías de ese negocio \(códigos, reservas, premios, regalos, puntos y lo que has ahorrado\) sigue en tu historial, con el nombre que tenía el negocio, mientras tengas la cuenta; ya no lleva a su ficha\. Si Klendar desactiva/,
    /eres tú quien falta a estos términos\. En la app, también tenemos en cuenta lo que diga tu tienda de aplicaciones sobre tu edad \(Apple o Google Play\)\. Si detectamos/,
    HES18('Si un negocio deja Klendar, lo que ya tenías de él sigue en tu historial[^\\n]+Solo aclara: no hay versión nueva ni hay que volver a aceptar nada\\.'),
  ], []],
  ['/en/terms', [
    /\(section 3a\)\. What you already had from that business \(codes, bookings, rewards, gifts, points and what you've saved\) stays in your history, with the name the business had, as long as you have your account; it no longer links to its page\./,
    /you are the one breaching these terms\. In the app, we also take into account what your app store says about your age \(Apple or Google Play\)\./,
    HEN18('If a business leaves Klendar, what you already had from it stays in your history[^\\n]+Clarification only: there\'s no new version and nothing to accept again\\.'),
  ], []],
] : [];
for (const [ruta, esperas, fuera] of PAGINAS_T18_TEXTOS) {
  const p = PAGINAS.find((x) => x[0] === ruta);
  p[2].push(...esperas);
  p[3].push(...fuera);
}
// En la privacidad y los términos, con los textos del 18-12, la cabecera dice esa fecha (y la privacidad, «En vigor desde»).
if (T18) {
  for (const p of PAGINAS) {
    if (!PAGINAS_T18.has(p[0])) continue;
    p[1] = p[1].replace(F.es, T18.es).replace(F.en, T18.en);
    p[2] = p[2].map((re) => {
      const s = re.source.replace(`En vigor desde el ${esc(F.es)}`, `En vigor desde el ${esc(T18.es)}`).replace(`In force since ${esc(F.en)}`, `In force since ${esc(T18.en)}`);
      return s === re.source ? re : new RegExp(s, re.flags);
    });
  }
}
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
// B4 en los 6 idiomas: [privacidad B4-1, privacidad B4-2, condiciones B4-3]; y su línea, la primera del historial.
const B4_IDIOMAS = {
  ca: ['6 anys des que s’elimina el negoci', 'es desa 12 mesos, també si s’esborra l’esdeveniment o el negoci', 'fins que compleix els seus 12 mesos.'],
  gl: ['6 anos desde que se elimina o negocio', 'gárdase 12 meses, tamén se se borra o evento ou o negocio', 'ata cumprir os seus 12 meses.'],
  eu: ['6 urtez negozioa ezabatzen denetik', '12 hilabetez gordetzen da, baita ekitaldia edo negozioa ezabatzen bada ere', 'bere 12 hilabeteak bete arte.'],
  fr: ['pendant 6 ans à compter de la suppression du commerce', 'est conservé 12 mois, y compris si l’événement ou le commerce est supprimé', 'jusqu’à ce qu’il atteigne ses 12 mois.'],
  de: ['6 Jahre ab dem Löschen des Geschäfts', '12 Monate lang aufbewahrt, auch wenn das Event oder das Geschäft gelöscht wird', 'bis seine 12 Monate um sind.'],
  it: ['per 6 anni da quando l’attività viene eliminata', 'si conserva per 12 mesi, anche se l’evento o l’attività vengono eliminati', 'fino al compimento dei suoi 12 mesi.'],
};
// La línea n.º `n` (desde 0) del historial.
const delHistorial = (h, n = 0) => [...(h.split('id="historial"')[1] || '').matchAll(/<li>([\s\S]*?)<\/li>/g)].map((x) => x[1])[n] || '';
const primeraDelHistorial = (h) => delHistorial(h, 0);
// Los textos del 18-12 en los 6 idiomas: [privacidad H-2, privacidad SE-1, términos H-1, términos SE-2].
const T18_IDIOMAS = {
  ca: ['el teu historial amb ell es queda al teu compte amb el nom que tenia el negoci en aquell moment', '<strong>Senyals d’edat de la teva botiga d’aplicacions.</strong>', 'continua al teu historial, amb el nom que tenia el negoci, mentre tinguis el compte; ja no porta a la seva fitxa.', 'el que digui la teva botiga d’aplicacions sobre la teva edat (Apple o Google Play).'],
  gl: ['o teu historial con el queda na túa conta co nome que tiña o negocio nese momento', '<strong>Sinais de idade da túa tenda de aplicacións.</strong>', 'segue no teu historial, co nome que tiña o negocio, mentres teñas a conta; xa non leva á súa ficha.', 'o que diga a túa tenda de aplicacións sobre a túa idade (Apple ou Google Play).'],
  eu: ['harekin duzun historia zure kontuan geratzen da, negozioak une hartan zuen izenarekin', '<strong>Zure aplikazio-dendaren adin-seinaleak.</strong>', 'zure historian geratzen da, negozioak zuen izenarekin, kontua duzun bitartean; jada ez darama haren fitxara.', 'zure aplikazio-dendak zure adinari buruz dioena ere kontuan hartzen dugu (Apple edo Google Play).'],
  fr: ['ton historique avec lui reste dans ton compte avec le nom qu’avait le commerce à ce moment-là', '<strong>Signaux d’âge de ta boutique d’applications.</strong>', 'reste dans ton historique, avec le nom qu’avait le commerce, tant que tu as ton compte ; il ne mène plus à sa fiche.', 'ce que ta boutique d’applications indique sur ton âge (Apple ou Google Play).'],
  de: ['bleibt dein Verlauf mit ihm in deinem Konto, mit dem Namen, den das Geschäft zu diesem Zeitpunkt hatte', '<strong>Alterssignale deines App-Stores.</strong>', 'bleibt in deinem Verlauf, mit dem Namen, den das Geschäft hatte, solange du dein Konto hast; es führt nicht mehr zu seiner Seite.', 'was dein App-Store über dein Alter sagt (Apple oder Google Play).'],
  it: ['la tua cronologia con essa resta nel tuo account con il nome che l’attività aveva in quel momento', '<strong>Segnali di età del tuo store di app.</strong>', 'resta nella tua cronologia, con il nome che aveva l’attività, finché hai l’account; non porta più alla sua scheda.', 'ciò che dice il tuo store di app sulla tua età (Apple o Google Play).'],
};
for (const [l, fs_] of Object.entries(PAG)) {
  if (T18) {
    const [priv, term] = fs_;
    const [h2, se1, h1, se2] = T18_IDIOMAS[l];
    const hp = lee(priv);
    const ht = lee(term);
    const vp = hp.split('id="historial"')[0];
    const vt = ht.split('id="historial"')[0];
    ok(vp.includes(h2) && vp.includes(se1), `${l}: ${priv} con H-2 y SE-1`);
    ok(vt.includes(h1) && vt.includes(se2), `${l}: ${term} con H-1 y SE-2`);
    // SE-1, en el apartado 4, detrás del párrafo de la edad (antes del apartado 5).
    ok(vp.indexOf(se1) > vp.indexOf('<h2>4.') && vp.indexOf(se1) < vp.indexOf('<h2>5.'), `${l}: ${priv}, SE-1 en el apartado 4`);
    ok(new RegExp(`(?<!\\d)${T18.dia}(?!\\d)`).test(primeraDelHistorial(hp)) && primeraDelHistorial(hp).includes('Google Play') && primeraDelHistorial(hp).includes('18'), `${l}: ${priv}, la línea del 18-12 la primera del historial`);
    ok(new RegExp(`(?<!\\d)${T18.dia}(?!\\d)`).test(primeraDelHistorial(ht)) && /App-Store|store di app|aplikazio-denda|botiga d|tenda de aplicacións|boutique d/.test(primeraDelHistorial(ht)), `${l}: ${term}, la línea del 18-12 la primera del historial`);
  }
  if (B4) {
    const [priv, , neg] = fs_;
    const [b41, b42, b43] = B4_IDIOMAS[l];
    const hp = lee(priv);
    const hn = lee(neg);
    const vp = hp.split('id="historial"')[0];
    ok(vp.includes(b41) && vp.includes(b42), `${l}: ${priv} con B4-1 y B4-2`);
    ok(hn.split('id="historial"')[0].includes(b43), `${l}: ${neg} con B4-3`);
    // Encima, la del 18-12 (si está).
    const b4p = delHistorial(hp, T18 ? 1 : 0);
    ok(b4p.includes('6') && b4p.includes('12') && /17/.test(b4p), `${l}: ${priv}, la línea de B4 la primera del 17 en el historial`);
    ok(primeraDelHistorial(hn).includes(b43.replace(/\.$/, '')) && /15/.test(primeraDelHistorial(hn)), `${l}: ${neg}, la línea de B4 la primera del historial (con los 15 días)`);
  }
  fs_.forEach((f, i) => {
    const h = lee(f);
    const es = lee(ES[i]);
    ok(!h.includes('<span lang="es">'), `${l}: ${f} sin trozos en español`);
    // La privacidad y los términos (i 0 y 1), con los textos del 18-12, con esa fecha.
    const dia = T18 && i < 2 ? T18.dia : '17';
    ok(new RegExp(`<div class="meta">[^<]*2026[^<]*${VERSION}`).test(h) && new RegExp(`<div class="meta">[^<]*(?<!\\d)${dia}(?!\\d)`).test(h), `${l}: ${f}, cabecera del ${dia} con la versión ${VERSION}`);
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
