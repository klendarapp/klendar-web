// Prueba de los textos legales, tanda 2 (legal_textos2.py, TEXTOS2_DESDE; aprobados por Iván el 10-12-2026, con los
// términos que se vuelven a aceptar): la cabecera «En vigor desde el …» (T7) en las seis páginas, la versión nueva de
// los términos (VERSION) y de las condiciones para negocios; el 5 bis (T12) y «Ya tengo entrada» (ENT-4) en los
// términos; la baja decidida por Klendar (T16); la fila de las entradas en su tema de la privacidad (ENT-1), Wallet
// (ENT-2), el widget en un sitio sensible (ENT-3, sin la frase de SENS-1), «Descargar mis datos», menores (MEN-1), el
// asistente (ASI-1) y los encargos (ENC-1); «La app» de las cookies (CK-1 + ENT-5) y las entradas al eliminar la cuenta
// (ENT-7); el historial de cada página; lo de antes, fuera de lo vigente. En los otros 6 idiomas, todo traducido.
// Sin desplazamiento horizontal ni errores de JavaScript, también en modo oscuro. Chromium y WebKit, móvil
// (390 × 844) y escritorio (1280 × 800).
//
//   PW=<ruta a playwright> node tools/legal_textos2_check.mjs          (arranca su propia web con datos de mentira)
//   BASE=http://localhost:8871 PW=… node tools/legal_textos2_check.mjs   (con un `SUPABASE_BLOQUEADO=1 node tools/serve_dev.mjs` ya en marcha)
import fs from 'node:fs';
import { playwright, servidorSeguro } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { TEXTOS3, LINEAS_RG2, enVigorRG2, fechaLegal, soloSinTEXTOS3 } from './_fecha_ia.mjs';

const fuente = fs.readFileSync(new URL('../legal_textos2.py', import.meta.url), 'utf8');
const m = fuente.match(/^TEXTOS2_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!m) throw new Error('legal_textos2_check: no encuentro TEXTOS2_DESDE en legal_textos2.py');
if (m[1] === 'None') {
  console.log('TEXTOS2_DESDE = None en legal_textos2.py: no hay textos nuevos que mirar.');
  process.exit(0);
}
const MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const F = { es: `${Number(m[4])} de ${MESES_ES[Number(m[3]) - 1]} de ${m[2]}`, en: `${Number(m[4])} ${MESES_EN[Number(m[3]) - 1]} ${m[2]}` };
const VERSION = `${m[2]}-${m[3]}-${m[4]}`;
// Con los textos del 15-12 (legal_textos3.py) la versión de los términos y de las condiciones es la suya, y las páginas
// que cambian llevan su fecha en la cabecera y en «En vigor desde» (lo nuevo lo mira legal_textos3_check.mjs).
const VACTUAL = TEXTOS3 ? TEXTOS3.version : VERSION;
const FV = TEXTOS3 ? { es: TEXTOS3.es, en: TEXTOS3.en } : F;
// VERSION de build_legal.py tiene que ser la de la tanda 2 (la que se vuelve a aceptar; `app_config.terms` en la base).
const build = fs.readFileSync(new URL('../build_legal.py', import.meta.url), 'utf8');
const vb = build.match(/^VERSION = '([^']+)'/m);

const { chromium, webkit } = playwright();
// Sin BASE, su propia web (el pre-push no tiene un serve_dev en marcha).
const web = process.env.BASE ? null : await webConDatos({ puerto: Number(process.env.PORT || 9121) });
const BASE = process.env.BASE || web.BASE;
await servidorSeguro(BASE);
let fallos = 0;
const ok = (c, msg) => { if (!c) { fallos++; console.log('FALLO:', msg); } else console.log('ok:', msg); };
ok(vb && vb[1] === VACTUAL, `build_legal.py: VERSION = ${VACTUAL} (${vb && vb[1]})`);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// La línea del historial con la fecha del día, entre las primeras `n`.
const HES = (n, t) => new RegExp(`Historial de cambios\\s+(?:Ver el historial de cambios\\s+)?(?:.+\\n\\s*){0,${TEXTOS3 ? n + 12 + LINEAS_RG2 : n}}?${F.es}: ${t}`);
const HEN = (n, t) => new RegExp(`Change history\\s+(?:See the change history\\s+)?(?:.+\\n\\s*){0,${TEXTOS3 ? n + 12 + LINEAS_RG2 : n}}?${F.en}: ${t}`);
const VIG_ES = new RegExp(`Versión ${VACTUAL}\\s+En vigor desde el ${esc(FV.es)}\\.`);
const VIG_EN = new RegExp(`Version ${VACTUAL}\\s+In force since ${esc(FV.en)}\\.`);
// El aviso legal no cambia con los textos del 15-12: su «En vigor» sigue siendo el de la tanda 2, con la versión nueva.
const VIG_AV_ES = new RegExp(`Versión ${VACTUAL}\\s+En vigor desde el ${esc(F.es)}\\.`);
const VIG_AV_EN = new RegExp(`Version ${VACTUAL}\\s+In force since ${esc(F.en)}\\.`);

// [ruta, cabecera, lo que tiene que salir, lo que ya no puede salir fuera del historial]
const PAGINAS = [
  ['/terminos', `Última actualización: ${F.es} · Versión ${VERSION}`, [
    soloSinTEXTOS3(new RegExp(`En vigor desde el ${esc(F.es)}\\. Es la versión que pedimos aceptar desde esa fecha; lo que cambia respecto a la anterior \\(29 de septiembre de 2026\\) lo tienes resumido en la app al aceptarla y, entero, en el historial, al final\\.`)),
    /5 bis\. Qué pasa si se incumplen estos términos o las Normas/,
    /Leve y por primera vez \(por ejemplo, una reseña con insultos\): retiramos el contenido/,
    soloSinTEXTOS3(/suspendemos la cuenta de 7 a 30 días\. Te decimos el motivo y el día en que termina/),
    /cualquier contenido sexual con menores\): cerramos la cuenta, sin aviso previo/,
    soloSinTEXTOS3(/no puede enviar denuncias durante 7 a 30 días; las demás funciones siguen igual/),
    /puedes pedir que lo revise una persona, en un plazo de 6 meses/,
    /Entradas compradas fuera \(«Ya tengo entrada»\): si compraste la entrada en otra web/,
    /Guarda solo entradas tuyas o de quienes vienen contigo\. La borramos 30 días después del evento/,
    HES(0, `Versión nueva \\(${VERSION}\\), que te pedimos volver a aceptar`),
    HES(1, 'La cabecera dice desde cuándo está en vigor el texto'),
  ], []],
  ['/en/terms', `Last updated: ${F.en} · Version ${VERSION}`, [
    soloSinTEXTOS3(new RegExp(`In force since ${esc(F.en)}\\. It's the version we ask you to accept from that date`)),
    /5a\. What happens if these terms or the Guidelines are breached/,
    /we suspend the account for 7 to 30 days/,
    /Tickets bought elsewhere \(“I already have a ticket”\)/,
    HEN(0, `New version \\(${VERSION}\\), which we ask you to accept again`),
  ], []],
  ['/negocios', `Última actualización: ${F.es} · Versión ${VERSION}`, [
    soloSinTEXTOS3(new RegExp(`Versión vigente: ${VERSION}, en vigor desde el ${esc(F.es)}\\.`)),
    /Klendar puede dar por terminado el contrato con un Negocio avisándole, con el motivo, por correo y en el panel, al menos 30 días antes/,
    soloSinTEXTOS3(/el Negocio puede descargar sus datos desde «Dar de baja el negocio»/),
    soloSinTEXTOS3(/Klendar suspende el servicio desde ese momento, con el motivo, y lo termina pasados esos 30 días/),
    /Klendar solo puede terminarlo sin preaviso, también con el motivo, cuando: a\) una ley o una autoridad/,
    /el Negocio puede pedir que se revise la decisión, en el plazo de 6 meses/,
    new RegExp(`${VERSION}\\s+${Number(m[4])}-${Number(m[3])}-${m[2]}\\s+${Number(m[4])}-${Number(m[3])}-${m[2]}`),
    HES(0, `Versión ${VERSION}\\. Apartado 5: Klendar avisa con 30 días`),
  ], [/Klendar puede resolver el contrato por incumplimiento grave/, /Versión vigente: 2026-12-10/]],
  ['/en/business-terms', `Last updated: ${F.en} · Version ${VERSION}`, [
    soloSinTEXTOS3(new RegExp(`Current version: ${VERSION}, in force since ${esc(F.en)}\\.`)),
    /Klendar may end the contract with a Business by notifying it, with the reason, by email and in the dashboard, at least 30 days in advance/,
    /Klendar may only end it without notice/,
    HEN(0, `Version ${VERSION}\\. Section 5`),
  ], [/Klendar may terminate the contract for serious breach/]],
  ['/privacidad', `Última actualización: ${F.es} · Versión ${VERSION}`, [
    VIG_ES,
    /Entradas que guardas \(«Ya tengo entrada»\)\s+Las entradas que compraste fuera de Klendar y guardas tú para un evento/,
    /le quitamos el autor, el título y las fechas que lleve dentro antes de subirlo/,
    /Nadie más la ve: ni el negocio ni tus amigos\./,
    /Ejecución del contrato \(art\. 6\.1\.b RGPD\): es una función que tú eliges usar\./,
    /hasta que lo quites tú \(con «Quitar de Klendar»\) o elimines la cuenta/,
    /no va a las copias de seguridad del móvil \(iCloud ni Google\)/,
    /Si añades un canje o una entrada que has guardado a Google Wallet o a Apple Wallet, Google o Apple reciben los datos del pase/,
    /Para Apple Wallet, el pase se crea en nuestro servidor y se guarda allí hasta que lo descargas: se borra solo, como mucho un día después\./,
    /Una copia de tus planes de hoy \(título, negocio, horas y si tienes entrada\)/,
    soloSinTEXTOS3(/Si el plan es en un sitio sensible \(un centro sanitario, una ONG u otro marcado como sensible\), en el widget, la pantalla de bloqueo y el reloj sale solo «Tu plan», sin el título ni el negocio\./),
    soloSinTEXTOS3(/El fichero incluye, si las tienes, las entradas que guardaste: un enlace para descargar cada una, que caduca en 24 horas \(como los de tus fotos\)\./),
    soloSinTEXTOS3(/Si al registrarte pones una fecha de nacimiento de menos de 18 años, no creamos la cuenta ni guardamos la fecha\. Si entraste con Google o Apple y no terminas el registro, borramos lo que se creó como mucho en 24 horas\./),
    /Las preguntas sobre salud y las que tratan algo grave no se mandan como contexto en las preguntas siguientes: solo se usa la conversación normal/,
    new RegExp(`solo si antes de encargar te enseñamos la línea «\\(nombre del negocio\\) verá tu correo…», tu correo y ese teléfono, para avisarte del encargo\\. En los encargos hechos antes del ${esc(F.es)} no ve tu correo ni ese teléfono`),
    HES(0, '«Ya tengo entrada»: qué guardamos'),
    HES(1, 'En un sitio sensible, el widget'),
  ], [/el widget, la pantalla de bloqueo y el reloj enseñan el nombre del negocio/,
    /Si el negocio puede ver tu contacto, ve también tu correo/,
    /Google recibe los datos del pase \(oferta, negocio y código\) como responsable independiente/]],
  ['/en/privacy', `Last updated: ${F.en} · Version ${VERSION}`, [
    VIG_EN,
    /Tickets you save \(“I already have a ticket”\)/,
    /Google or Apple receive the pass data/,
    soloSinTEXTOS3(/the widget, the lock screen and the watch only show “Your plan”, without the title or the business\./),
    /If you enter a date of birth under 18 when signing up, we don't create the account or keep the date\./,
    /Questions about health and those about something serious aren't sent as context/,
    /only if before ordering we showed you the line “\(business name\) will see your email…”/,
    HEN(0, '“I already have a ticket”: what we keep'),
  ], [/the widget, the lock screen and the watch show the business's name/, /If the business can see your contact details/]],
  ['/cookies', `Última actualización: ${F.es} · Versión ${VERSION}`, [
    VIG_ES,
    /con la casilla «¿Nos ayudas a mejorar Klendar\? Estadísticas de uso e informes de errores»\), para las estadísticas de uso y los informes de errores de la app\. Hasta que lo aceptas, la app no manda ninguno, tampoco la primera vez que la abres\./,
    /Si guardas una entrada \(«Ya tengo entrada»\), la app guarda una copia en el móvil para enseñarla sin conexión; se borra al cerrar sesión\./,
    HES(0, 'La app: los informes de errores, como las estadísticas de uso, solo si lo aceptas'),
  ], [/para las notificaciones \(solo si las activas\) y para los informes de errores y, solo si lo aceptas/]],
  ['/en/cookies', `Last updated: ${F.en} · Version ${VERSION}`, [
    VIG_EN,
    /Until you agree, the app doesn't send any, not even the first time you open it\./,
  ], [/for notifications \(only if you turn them on\) and for crash reports/]],
  ['/aviso-legal', `Última actualización: ${F.es} · Versión ${VERSION}`, [VIG_AV_ES, HES(0, 'La cabecera dice desde cuándo')], []],
  ['/en/legal-notice', `Last updated: ${F.en} · Version ${VERSION}`, [VIG_AV_EN, HEN(0, 'The header says since when')], []],
  ['/normas', `Última actualización: ${F.es} · Versión ${VERSION}`, [VIG_ES, HES(0, 'La cabecera dice desde cuándo')], []],
  ['/en/community-guidelines', `Last updated: ${F.en} · Version ${VERSION}`, [VIG_EN], []],
  ['/eliminar-cuenta', `Última actualización: ${F.es} · Versión ${VERSION}`, [
    VIG_ES,
    /Las entradas que guardaste con «Ya tengo entrada» \(el QR, la foto o el PDF\): si las quieres, descárgalas antes\./,
    HES(0, 'Las entradas que guardaste con «Ya tengo entrada» se eliminan con la cuenta'),
  ], []],
  ['/en/delete-account', `Last updated: ${F.en} · Version ${VERSION}`, [
    VIG_EN,
    /The tickets you saved with “I already have a ticket” \(the QR, the photo or the PDF\)/,
  ], []],
  // El soporte no cambia de fecha, pero dice la versión vigente de los términos.
  ['/soporte', `Versión ${VACTUAL}`, [], [/En vigor desde/]],
];

async function legales(nav, nombre, t, vp, esquema) {
  const ctx = await nav.newContext({ viewport: vp, colorScheme: esquema });
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  const n = `${nombre}/${t}/${esquema}`;
  for (const [ruta, cab, esperas, fuera] of PAGINAS) {
    const r = await p.goto(`${BASE}${ruta}`);
    const txt = (await p.evaluate(() => { document.querySelectorAll('details').forEach((d) => { d.open = true; }); return document.body.innerText; })).replace(/ /g, ' ');
    const vigente = txt.split(/Historial de cambios|Change history/)[0];
    ok(r.status() === 200, `${n} ${ruta}: 200`);
    const cabV = TEXTOS3 ? fechaLegal(ruta, cab) : cab;
    ok(txt.includes(cabV), `${n} ${ruta}: «${cabV}»`);
    for (const re0 of esperas) { const re = enVigorRG2(ruta, re0); ok(re.test(txt), `${n} ${ruta}: ${re.source.slice(0, 70)}`); }
    for (const re of fuera) ok(!re.test(vigente), `${n} ${ruta}: ya no dice ${re.source.slice(0, 60)}`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 0),
      `${n} ${ruta}: sin desplazamiento horizontal`);
    // La cabecera se lee (no el mismo color que el fondo), también en modo oscuro.
    const contraste = await p.evaluate(() => {
      const e = document.querySelector('main .meta');
      return e ? getComputedStyle(e).color !== getComputedStyle(document.body).backgroundColor : false;
    });
    ok(contraste, `${n} ${ruta}: la cabecera se ve`);
  }
  // Los términos: el 5 bis es un título (lectores de pantalla) y el enlace al historial lleva a él.
  await p.goto(`${BASE}/terminos`);
  ok(await p.getByRole('heading', { name: /5 bis\. Qué pasa si se incumplen/ }).count() === 1, `${n} /terminos: el 5 bis es un título`);
  ok(await p.evaluate(() => Boolean(document.getElementById('historial')) && Boolean(document.querySelector('main .meta a[href="#historial"]'))),
    `${n} /terminos: «historial» de la cabecera lleva al historial`);
  // La privacidad: la fila de las entradas, en «Lo que usas en los locales», justo debajo de «Favoritos…»; los 12 temas.
  await p.goto(`${BASE}/privacidad`);
  const tema = await p.evaluate(() => {
    const td = [...document.querySelectorAll('main details.capa td:first-child')].find((x) => x.textContent.startsWith('Entradas que guardas'));
    if (!td) return null;
    const tr = td.closest('tr');
    return { tema: td.closest('details').querySelector('summary').textContent.trim(), antes: tr.previousElementSibling?.firstElementChild?.textContent };
  });
  ok(tema && tema.tema === 'Lo que usas en los locales' && tema.antes === (TEXTOS3 ? 'Programa de puntos' : 'Favoritos, reseñas, canjes y sellos'),
    `${n} /privacidad: la fila de las entradas, en su tema (${JSON.stringify(tema)})`);
  ok(await p.locator('main details.capa:not(.historial)').count() === 12, `${n} /privacidad: 12 temas`);
  ok(errores.length === 0, `${n}: sin errores de JavaScript (${errores.join(' | ')})`);
  await ctx.close();
}

// Los otros 6 idiomas (ficheros, sin navegador): nada en español en las páginas que cambian, la cabecera con la versión
// nueva y la línea de «en vigor», el 5 bis, la fila de las entradas y la versión nueva arriba de las condiciones.
const PAG = {
  ca: ['ca/termes.html', 'ca/privadesa.html', 'ca/condicions-negocis.html', 'ca/galetes.html', 'ca/avis-legal.html', 'ca/normes.html', 'ca/eliminar-compte.html'],
  gl: ['gl/termos.html', 'gl/privacidade.html', 'gl/condicions-negocios.html', 'gl/cookies.html', 'gl/aviso-legal.html', 'gl/normas.html', 'gl/eliminar-conta.html'],
  eu: ['eu/baldintzak.html', 'eu/pribatutasuna.html', 'eu/negozio-baldintzak.html', 'eu/cookieak.html', 'eu/lege-oharra.html', 'eu/arauak.html', 'eu/kontua-ezabatu.html'],
  fr: ['fr/conditions.html', 'fr/confidentialite.html', 'fr/conditions-commerces.html', 'fr/cookies.html', 'fr/mentions-legales.html', 'fr/regles.html', 'fr/supprimer-compte.html'],
  de: ['de/nutzungsbedingungen.html', 'de/datenschutz.html', 'de/geschaeftsbedingungen.html', 'de/cookies.html', 'de/impressum.html', 'de/regeln.html', 'de/konto-loeschen.html'],
  it: ['it/termini.html', 'it/privacy.html', 'it/condizioni-attivita.html', 'it/cookie.html', 'it/note-legali.html', 'it/regole.html', 'it/elimina-account.html'],
};
for (const [l, fs_] of Object.entries(PAG)) {
  const html = fs_.map((f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
  const [term, priv, neg] = html;
  fs_.forEach((f, i) => {
    ok(!html[i].includes('<span lang="es">'), `${l}: ${f} sin trozos en español`);
    if (i !== 2) ok(new RegExp(`<div class="meta">[^<]*${VACTUAL}[^<]*<br>[^<]+`).test(html[i]), `${l}: ${f}, cabecera con la versión ${VACTUAL} y «en vigor»`);
  });
  ok(/<h2>5 bis\. /.test(term) && term.includes('href="#historial"'), `${l}: el 5 bis y el enlace al historial en los términos`);
  ok((priv.match(/<details class="capa">/g) || []).length === 12, `${l}: la privacidad, con sus 12 temas`);
  ok((priv.match(/<tr><td>/g) || []).length === (fs.readFileSync(new URL('../privacidad.html', import.meta.url), 'utf8').match(/<tr><td>/g) || []).length,
    `${l}: la privacidad, con las mismas filas que la española`);
  ok(neg.includes(`<tr><td>${VERSION}</td>`) && new RegExp(`<div class="meta">[^<]*${VACTUAL}`).test(neg), `${l}: condiciones en la versión ${VACTUAL} (y la ${VERSION} en la lista)`);
}

for (const [nombre, tipo] of [['chromium', chromium], ['webkit', webkit]]) {
  const nav = await tipo.launch();
  for (const [t, vp] of [['movil', { width: 390, height: 844 }], ['escritorio', { width: 1280, height: 800 }]]) {
    await legales(nav, nombre, t, vp, 'light');
  }
  await legales(nav, nombre, 'movil', { width: 390, height: 844 }, 'dark');
  await nav.close();
}
await web?.cierra();
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
