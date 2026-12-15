// Prueba de los textos legales de la EIPD, partes 2 y 3 (legal_eipd23.py, EIPD23_DESDE; aprobados por Iván y publicados el
// 10-12-2026): los términos (3 octies y el 3 nonies nuevo, «Reservas de eventos», con «No vino»), la privacidad (preguntas al
// reservar, informes de errores con permiso, Cloudflare, «No vino», centros sanitarios y entidades, habituales, pantalla de
// bloqueo, descargas del negocio, encargos y ML Kit), las cookies (T23), las condiciones para negocios (3, 3 ter y
// 3 quaterdecies, en la misma versión del día, sin «-b») y «Eliminar tu cuenta» (T25). La fecha y el historial de cada
// página; lo de antes, fuera de lo vigente. En los otros 6 idiomas, todo traducido (sin trozos en español). Sin
// desplazamiento horizontal ni errores de JavaScript. Chromium y WebKit, móvil (390 × 844) y escritorio (1280 × 800).
//
//   SUPABASE_BLOQUEADO=1 PORT=8871 node tools/serve_dev.mjs &
//   BASE=http://localhost:8871 PW=<ruta a playwright> node tools/legal_eipd23_check.mjs
import fs from 'node:fs';
import { playwright, servidorSeguro } from './_supabase_simulado.mjs';
import { EIPD1, EIPD23, fechaLegal, soloSinTEXTOS1, soloSinTEXTOS3, TEXTOS1, TEXTOS2, TEXTOS3 } from './_fecha_ia.mjs';
// Con la tanda 2 de textos (11-12), 3 líneas más encima en el historial de la privacidad.
const MAS2 = TEXTOS2 ? 3 : 0;

if (!EIPD23) {
  console.log('EIPD23_DESDE = None en legal_eipd23.py: no hay textos nuevos que mirar.');
  process.exit(0);
}
const { chromium, webkit } = playwright();

const BASE = process.env.BASE || 'http://localhost:8871';
await servidorSeguro(BASE);
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO:', m); } else console.log('ok:', m); };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// La línea del historial con la fecha del día, entre las primeras `n` (las de este mismo día van juntas arriba).
const HES = (n, t) => new RegExp(`Historial de cambios\\s+(?:.+\\n\\s*){0,${n + 6 + MAS2 + (TEXTOS3 ? 6 : 0)}}?${EIPD23.es}: ${t}`);
const HEN = (n, t) => new RegExp(`Change history\\s+(?:.+\\n\\s*){0,${n + 6 + MAS2 + (TEXTOS3 ? 6 : 0)}}?${EIPD23.en}: ${t}`);
const V = EIPD1 ? esc(EIPD1.version) : null;

// [ruta, cabecera, lo que tiene que salir, lo que ya no puede salir fuera del historial]
const PAGINAS = [
  ['/terminos', fechaLegal('/terminos', `Última actualización: ${EIPD23.es}`), [
    soloSinTEXTOS3(/No escribas datos de salud en la nota: si los tiene, no se puede encargar\./),
    /3 nonies\. Reservas de eventos\s+Algunos eventos admiten reserva de plaza en Klendar\./,
    soloSinTEXTOS3(/Si no vas y no la has anulado, cuenta como «No vino»\. Con 4 «No vino» en 60 días, no podrás reservar durante 30 días; te avisamos al tercero\. Si fuiste, pide que lo revisemos desde «Reservas a las que no fuiste»: lo mira una persona en menos de 72 horas y, mientras, no cuenta\./),
    /si respondes por quienes vienen contigo, hazlo solo si están de acuerdo, en general para el grupo y sin nombres\./,
    HES(0, 'Reservas de eventos \\(apartado 3 nonies, nuevo\\)'),
  ], [/y no escribas datos de salud en la nota/, /en 3 eventos en 90 días/, /\[Si no vas/]],
  ['/en/terms', fechaLegal('/en/terms', `Last updated: ${EIPD23.en}`), [
    soloSinTEXTOS3(/Don't put health details in the note: if it has any, you can't place the pre-order\./),
    /3h\. Event bookings\s+Some events let you book a place on Klendar\./,
    /With 4 no-shows in 60 days, you won't be able to book for 30 days; we warn you at the third\./,
    HEN(0, 'Event bookings \\(new section 3h\\)'),
  ], [/and don't put health details in the note/]],
  ['/privacidad', fechaLegal('/privacidad', `Última actualización: ${EIPD23.es}`), [
    /Puedes responder por quienes vienen contigo, si están de acuerdo, en general para el grupo y sin nombres \(por ejemplo, «2 sin gluten»\)\./,
    /Informes de errores de la app \(opcional\)/,
    /Sin ella, la app no manda informes de errores\./,
    /notificaciones push y, solo si lo aceptas, estadísticas de uso e informes de errores de la app/,
    /el lector \(ML Kit, de Google\) manda a Google datos técnicos del móvil y de la app/,
    /nos da cifras de visitas en total \(páginas pedidas y países\), sin cookies ni scripts y sin identificarte/,
    /Contar las reservas a las que no vas sin anularlas: con 4 en 60 días no puedes reservar durante 30 días\./,
    soloSinTEXTOS1(/Los centros sanitarios y las entidades sin ánimo de lucro \(ONG y otras\) no tienen esta lista/),
    /«No aparecer en las listas de habituales»: dejas de salir desde ese momento\./,
    /puedes oponerte con una casilla, sin dar motivos/,
    /ni cuentan en «Habéis ido juntos»\./,
    /Si activas «Ocultar detalles en la pantalla de bloqueo» \(Ajustes → Notificaciones\)/,
    /el propietario y los encargados pueden descargarla solo con tu nombre mostrado/,
    soloSinTEXTOS1(/no es un centro sanitario ni una entidad, y no has pedido no aparecer\)/),
    HES(0, 'Preguntas al reservar: puedes responder por tu grupo'),
  ], [/Interés legítimo \(art\. 6\.1\.f\): que la app funcione/, /con Cloudflare Web Analytics/, /Si el producto es para mayores de 18/,
    /lista de asistentes, que pueden descargar/]],
  ['/en/privacy', fechaLegal('/en/privacy', `Last updated: ${EIPD23.en}`), [
    /You can answer for the people coming with you, if they agree, in general for the group and without names/,
    /App error reports \(optional\)/,
    /Without it, the app doesn't send error reports\./,
    /the scanner \(ML Kit, from Google\) sends Google technical data/,
    /gives us total visit figures \(pages requested and countries\)/,
    /Counting the bookings you don't go to without cancelling them/,
    soloSinTEXTOS1(/Healthcare centres and non-profit organisations \(NGOs and others\) don't have this list/),
    /If you turn on “Hide details on the lock screen” \(Settings → Notifications\)/,
    HEN(0, 'Booking questions: you can answer for your group'),
  ], [/keeping the app working/, /with Cloudflare Web Analytics/, /If the product is for over-18s/, /which they can download/]],
  ['/cookies', fechaLegal('/cookies', `Última actualización: ${EIPD23.es}`), [
    /Estadísticas de visitas\s+Contamos las visitas con las cifras que da nuestro proveedor de alojamiento, Cloudflare, al servir cada página/,
    HES(0, 'Estadísticas de visitas: ya no usamos Cloudflare Web Analytics'),
  ], [/Usamos Cloudflare Web Analytics/]],
  ['/en/cookies', fechaLegal('/en/cookies', `Last updated: ${EIPD23.en}`), [
    /Visit statistics\s+We count visits with the figures our hosting provider, Cloudflare, gives us/,
    HEN(0, 'Visit statistics: we no longer use Cloudflare Web Analytics'),
  ], [/We use Cloudflare Web Analytics/]],
  ['/negocios', fechaLegal('/negocios', `Última actualización: ${EIPD23.es} · Versión ${EIPD1.version}`), [
    /Una persona de Klendar revisa cada pregunta de salud antes de que la vea quien reserva \(y otra vez si la cambias\)/,
    /Nunca preguntes por diagnósticos, medicación, salud mental/,
    /La caducidad es de 3 meses como mínimo \(o sin caducidad\)\./,
    /El CSV de asistentes, que solo descargan el propietario y los encargados, es responsabilidad del Negocio/,
    /Lo ve todo su equipo: el Negocio se asegura de que todos lo cumplen\./,
    soloSinTEXTOS1(new RegExp(`Los del ${EIPD1.es} \\(apartados 1, 3, 3 ter, 3 quaterdecies, 6 y 7, y el anexo «Encargo de tratamiento»\\) se aplican desde ese mismo día\\.`)),
    HES(0, 'Apartado 3 quaterdecies: cada pregunta de salud[^\\n]+Se aplica desde que se publica\\.'),
  ], [/Puedes preguntar por salud \(alergias, intolerancias…\)/, new RegExp(`${V}-b`)]],
  ['/en/business-terms', fechaLegal('/en/business-terms', `Last updated: ${EIPD23.en} · Version ${EIPD1.version}`), [
    /A person at Klendar reviews each health question before people booking see it/,
    /Expiry is at least 3 months \(or no expiry\)\./,
    /Its whole team sees them: the Business makes sure they all comply\./,
    soloSinTEXTOS1(/\(sections 1, 3, 3b, 3m, 6 and 7, and the annex “Data processing agreement”\) apply from that same day\./),
    HEN(0, 'Section 3m: a person at Klendar reviews'),
  ], [new RegExp(`${V}-b`)]],
  ['/eliminar-cuenta', fechaLegal('/eliminar-cuenta', `Última actualización: ${EIPD23.es}`), [
    /Tus bonos y su historial\. Si te quedan usos, gástalos antes o descarga el justificante de cada bono \(en «Tarjetas y bonos» → el bono → «Descargar justificante»\)/,
    HES(0, 'Bonos: antes de eliminar la cuenta'),
  ], [/pide al negocio lo que corresponda/]],
  ['/en/delete-account', fechaLegal('/en/delete-account', `Last updated: ${EIPD23.en}`), [
    /download the receipt for each pass \(in “Stamp cards and passes” → the pass → “Download receipt”\)/,
    HEN(0, 'Passes: before deleting your account'),
  ], [/ask the business for what's due/]],
];

async function legales(nav, nombre, t, vp) {
  const ctx = await nav.newContext({ viewport: vp });
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  for (const [ruta, fecha, esperas, fuera] of PAGINAS) {
    const r = await p.goto(`${BASE}${ruta}`);
    await p.evaluate(() => document.querySelectorAll('details').forEach((x) => { x.open = true; }));
    const txt = (await p.evaluate(() => { document.querySelectorAll('details').forEach((d) => { d.open = true; }); return document.body.innerText; })).replace(/ /g, ' ');
    const vigente = txt.split(/Historial de cambios|Change history/)[0];
    ok(r.status() === 200, `${nombre}/${t} ${ruta}: 200`);
    ok(txt.includes(fecha), `${nombre}/${t} ${ruta}: «${fecha}»`);
    for (const re of esperas) ok(re.test(txt), `${nombre}/${t} ${ruta}: ${re.source.slice(0, 70)}`);
    for (const re of fuera) ok(!re.test(vigente), `${nombre}/${t} ${ruta}: ya no dice ${re.source.slice(0, 60)}`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 0),
      `${nombre}/${t} ${ruta}: sin desplazamiento horizontal`);
  }
  ok(errores.length === 0, `${nombre}/${t}: sin errores de JavaScript (${errores.join(' | ')})`);
  await ctx.close();
}

// Los otros 6 idiomas (ficheros, sin navegador): nada en español en las páginas que cambian, el 3 nonies en los
// términos y la versión del día en las condiciones, sin «-b».
const PAG = {
  ca: ['ca/termes.html', 'ca/privadesa.html', 'ca/galetes.html', 'ca/condicions-negocis.html', 'ca/eliminar-compte.html'],
  gl: ['gl/termos.html', 'gl/privacidade.html', 'gl/cookies.html', 'gl/condicions-negocios.html', 'gl/eliminar-conta.html'],
  eu: ['eu/baldintzak.html', 'eu/pribatutasuna.html', 'eu/cookieak.html', 'eu/negozio-baldintzak.html', 'eu/kontua-ezabatu.html'],
  fr: ['fr/conditions.html', 'fr/confidentialite.html', 'fr/cookies.html', 'fr/conditions-commerces.html', 'fr/supprimer-compte.html'],
  de: ['de/nutzungsbedingungen.html', 'de/datenschutz.html', 'de/cookies.html', 'de/geschaeftsbedingungen.html', 'de/konto-loeschen.html'],
  it: ['it/termini.html', 'it/privacy.html', 'it/cookie.html', 'it/condizioni-attivita.html', 'it/elimina-account.html'],
};
for (const [l, fs_] of Object.entries(PAG)) {
  const [term, priv, cook, neg, elim] = fs_.map((f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
  for (const [f, s] of fs_.map((f, i) => [f, [term, priv, cook, neg, elim][i]])) ok(!s.includes('<span lang="es">'), `${l}: ${f} sin trozos en español`);
  ok(/<h2>3 nonies\. /.test(term), `${l}: el 3 nonies en los términos`);
  ok(priv.includes('ML Kit') && !priv.includes('Web Analytics,'), `${l}: privacidad con ML Kit y sin Web Analytics`);
  ok(!/Web Analytics<\/strong>/.test(cook), `${l}: cookies sin Web Analytics`);
  ok(neg.includes(EIPD1.version) && !neg.includes(`${EIPD1.version}-b`) && (TEXTOS1 || neg.includes('3 ter, 3 quaterdecies')), `${l}: condiciones en la versión ${EIPD1.version}, con 3 ter (desde la tanda 1, sin el aviso de fechas)`);
}

for (const [nombre, tipo] of [['chromium', chromium], ['webkit', webkit]]) {
  const nav = await tipo.launch();
  for (const [t, vp] of [['movil', { width: 390, height: 844 }], ['escritorio', { width: 1280, height: 800 }]]) {
    await legales(nav, nombre, t, vp);
  }
  await nav.close();
}
console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
