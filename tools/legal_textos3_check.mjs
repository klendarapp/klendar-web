// Prueba de los textos legales del 15-12 (legal_textos3.py, TEXTOS3_DESDE; aprobados por Iván el 15-12-2026, con el
// programa de puntos en la misma versión y en vigor al publicarse): la cabecera nueva de los términos (T-1) y «En vigor
// desde el …» en las demás; la versión nueva de los términos (VERSION, la que se vuelve a aceptar) y de las condiciones
// para negocios; los apartados nuevos (términos 3 decies, puntos; condiciones 3 quindecies, programa de puntos); las
// filas nuevas de la privacidad en su tema (programa de puntos, prueba gratis, sanciones y la sanción al eliminar la
// cuenta) y de las cookies; frases de cada cambio (P-, T-, N-, G-, E-, C-); el historial; lo de antes, fuera de lo
// vigente; lo que NO se publica (P-14, la «Novedad» por notificación, y P-35b, el pase de Wallet que deja de valer). En
// los otros 6 idiomas, todo traducido. Sin desplazamiento horizontal ni errores de JavaScript, también en modo oscuro.
// Chromium y WebKit, móvil (390 × 844) y escritorio (1280 × 800).
//
//   PW=<ruta a playwright> node tools/legal_textos3_check.mjs          (arranca su propia web con datos de mentira)
//   BASE=http://localhost:8871 PW=… node tools/legal_textos3_check.mjs   (con un `SUPABASE_BLOQUEADO=1 node tools/serve_dev.mjs` ya en marcha)
import fs from 'node:fs';
import { playwright, servidorSeguro } from './_supabase_simulado.mjs';
import { webConDatos } from './_web_con_datos.mjs';
import { RG2, LINEAS_RG2, enVigorRG2, fechaLegal } from './_fecha_ia.mjs';

const fuente = fs.readFileSync(new URL('../legal_textos3.py', import.meta.url), 'utf8');
const m = fuente.match(/^TEXTOS3_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!m) throw new Error('legal_textos3_check: no encuentro TEXTOS3_DESDE en legal_textos3.py');
if (m[1] === 'None') {
  console.log('TEXTOS3_DESDE = None en legal_textos3.py: no hay textos nuevos que mirar.');
  process.exit(0);
}
const MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const F = { es: `${Number(m[4])} de ${MESES_ES[Number(m[3]) - 1]} de ${m[2]}`, en: `${Number(m[4])} ${MESES_EN[Number(m[3]) - 1]} ${m[2]}` };
const VERSION = `${m[2]}-${m[3]}-${m[4]}`;
// VERSION de build_legal.py tiene que ser la de estos textos (la que se vuelve a aceptar; `app_config.terms` en la base,
// migración 20261299802700 de la app).
const build = fs.readFileSync(new URL('../build_legal.py', import.meta.url), 'utf8');
const vb = build.match(/^VERSION = '([^']+)'/m);

const { chromium, webkit } = playwright();
const web = process.env.BASE ? null : await webConDatos({ puerto: Number(process.env.PORT || 9123) });
const BASE = process.env.BASE || web.BASE;
await servidorSeguro(BASE);
let fallos = 0;
const ok = (c, msg) => { if (!c) { fallos++; console.log('FALLO:', msg); } else console.log('ok:', msg); };
ok(vb && vb[1] === VERSION, `build_legal.py: VERSION = ${VERSION} (${vb && vb[1]})`);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// La línea del historial con la fecha del día, entre las primeras `n` (+ las
// líneas posteriores al 15-12 que van arriba: la corrección terminológica del
// 16-12 en privacidad, términos, condiciones y normas, CORRECCION_1612 de build_legal.py).
// Con los textos del 17-12 (legal_rg2.py), sus líneas van encima.
const POSTERIORES = 1 + LINEAS_RG2;
const HES = (n, t) => new RegExp(`Historial de cambios\\s+(?:Ver el historial de cambios\\s+)?(?:.+\\n\\s*){0,${n + POSTERIORES}}?${F.es}: ${t}`);
const HEN = (n, t) => new RegExp(`Change history\\s+(?:See the change history\\s+)?(?:.+\\n\\s*){0,${n + POSTERIORES}}?${F.en}: ${t}`);
const VIG_ES = new RegExp(`Versión ${VERSION}\\s+En vigor desde el ${esc(F.es)}\\.`);
const VIG_EN = new RegExp(`Version ${VERSION}\\s+In force since ${esc(F.en)}\\.`);

// [ruta, cabecera, lo que tiene que salir, lo que ya no puede salir fuera del historial]
const PAGINAS = [
  ['/terminos', `Última actualización: ${F.es} · Versión ${VERSION}`, [
    new RegExp(`En vigor desde el ${esc(F.es)}\\. Es la versión que pedimos aceptar desde esa fecha; lo que cambia respecto a las anteriores \\(29 de septiembre y 11 de diciembre de 2026\\) lo tienes resumido en tu idioma al aceptarla, en la app y en «Tu cuenta» de la web`),
    /3 decies\. Puntos de los negocios/,
    /no son dinero ni tienen valor en efectivo: no se pueden cambiar por dinero, ni comprar, ni vender;/,
    /si no contesta en 14 días, se aprueba solo\. Mientras está pendiente no caduca;/,
    /Si el negocio deja Klendar del todo, te avisamos con la fecha en cuanto lo sabemos/,
    /los códigos, reservas, bonos, sellos, puntos y premios que ya tienes siguen valiendo/,
    /En la ficha del negocio ves los bonos que vende\./,
    /Si se desactiva, los sorteos en los que ya participas se sortean igual y los sigues viendo\./,
    /pero solo en los eventos que te guardan la plaza \(no en los de «Por orden de llegada»\)/,
    /Si se repite después de un aviso \(por ejemplo, más avisos falsos de «Estaba cerrado»/,
    /Antes de suspender, o de dejar de tramitar tus denuncias, te habremos avisado en los 12 meses anteriores/,
    /También puedes acudir a los tribunales\. Si nos hemos equivocado, anulamos la sanción/,
    /te avisaremos al menos 15 días antes de que entre en vigor, en la app, en la web y por correo/,
    HES(0, `Versión nueva \\(${VERSION}\\), que te pedimos aceptar desde el ${esc(F.es)}`),
  ], [/lo que cambia respecto a la anterior \(29 de septiembre de 2026\)/, /con antelación razonable y te pediremos que los aceptes de nuevo/,
    /unos minutos en una oferta; en un evento, hasta que termina/, /Antes de suspender por repetir, te avisamos\./]],
  ['/en/terms', `Last updated: ${F.en} · Version ${VERSION}`, [
    new RegExp(`In force since ${esc(F.en)}\\. It's the version we ask you to accept from that date; what changes from the previous ones`),
    /3i\. Businesses' points/,
    /aren't money and have no cash value/,
    /If the business leaves Klendar altogether, we tell you the date as soon as we know it/,
    /we will notify you at least 15 days before it comes into force/,
    HEN(0, `New version \\(${VERSION}\\), which we ask you to accept from ${esc(F.en)}`),
  ], [/with reasonable notice and ask you to accept them again/]],
  ['/negocios', `Última actualización: ${F.es} · Versión ${VERSION}`, [
    new RegExp(`Versión vigente: ${VERSION}, en vigor desde el ${esc(F.es)}\\.`),
    /3 quindecies\. Programa de puntos/,
    /Quitar puntos es solo para corregir errores: no se puede usar para castigar a nadie/,
    /Durante esos 30 días el negocio sigue viéndose y funcionando como siempre/,
    /devuelve, por el mismo medio de pago, la parte no usada del periodo ya pagado/,
    /Hay una prueba por NIF y por dirección del local/,
    /Solo la persona propietaria invita o nombra encargados\./,
    /Klendar no la aprueba antes de 7 días/,
    /Klendar no ofrece tarjetas de sellos, bonos, puntos, cupón de la próxima visita/,
    /Los negocios sanitarios \(apartado 3, «Negocios sanitarios»\) no pueden organizar sorteos; los veterinarios, sí\./,
    /Klendar no deja dar sellos, puntos ni premios a mano a ti mismo ni a tu equipo\./,
    /Un bono vale hasta las 6:00 del día siguiente al de su caducidad/,
    /mientras tanto, el panel dice «Pausado por Klendar hasta el …»/,
    /con el nombre oficial, el CIF y, si la tiene, la web oficial de la Entidad/,
    new RegExp(`${VERSION}\\s+${Number(m[4])}-${Number(m[3])}-${m[2]}\\s+${Number(m[4])}-${Number(m[3])}-${m[2]}`),
    HES(1, `Versión ${VERSION}, que se aplica desde el ${esc(F.es)}`),
    HES(1, 'Programa de puntos \\(3 quindecies\\)'),
  ], [/Versión vigente: 2026-12-11/, /Desde ese aviso el negocio deja de verse en Klendar/,
    /Al darse de alta, el Negocio tiene un periodo de prueba gratuito/, /si la persona ha elegido sus gustos \(de 3 a 5 categorías\)/]],
  ['/en/business-terms', `Last updated: ${F.en} · Version ${VERSION}`, [
    new RegExp(`Current version: ${VERSION}, in force since ${esc(F.en)}\\.`),
    /3n\. Points programme/,
    /During those 30 days the business is still shown and works as usual/,
    /There is one trial per tax ID and per venue address/,
    HEN(1, `Version ${VERSION}, which applies from`),
  ], [/From that notice the business is no longer shown on Klendar/]],
  ['/privacidad', `Última actualización: ${F.es} · Versión ${VERSION}`, [
    VIG_ES,
    /Programa de puntos\s+Tus puntos en cada negocio: cuántos, de qué canje, visita, encargo o reserva salen/,
    /Prueba gratis \(una por negocio\)\s+Una huella del NIF \(no el NIF\) y la dirección normalizada del local/,
    /Sanciones a tu cuenta\s+El tipo \(aviso, suspensión con fecha, «sin denuncias» con fecha o cierre\)/,
    /Si eliminas la cuenta con una sanción en vigor\s+Si eliminas tu cuenta con una suspensión, un cierre/,
    /y lo has encendido \(viene apagado: te lo preguntamos una vez, con tu primer favorito, o en Ajustes → Notificaciones\)/,
    /avisarte de lo que encaja con tus avisos «Avísame si…» de tipo «Donde esté», cerca de donde estés/,
    /<?De 1 a 5 categorías que eliges/,
    /En los sitios sensibles salen como «Persona usuaria», sin nombre, sin foto y sin la etiqueta, también para el negocio\./,
    /fuera de la app \(el widget, la pantalla de bloqueo, el reloj, tu calendario y Google Wallet o Apple Wallet\) sale solo «Tu plan»/,
    /Los avisos de que unos puntos o un premio están a punto de caducar te llegan siempre/,
    /si así lo tienes configurado\. Si en Ajustes → Notificaciones tienes «Ocultar detalles en la pantalla de bloqueo»/,
    /La foto de perfil de Google la copiamos a nuestros servidores al crear la cuenta/,
    /para eso guardamos, durante 63 días, solo el identificador interno y la fecha de cada cuenta o negocio eliminado/,
    /salvo en el moderador y en la traducción, que reciben el texto tal cual/,
    /su nombre oficial, su CIF, su web oficial \(si la tiene\) y la zona donde actúa/,
    HES(4, 'Sitios sensibles: fuera de la app'),
    HES(4, 'Programa de puntos: qué guardamos'),
  ], [/<td>De 3 a 5 categorías que eliges/, /no lo apagas en Ajustes → Notificaciones, dártelo/,
    /en el widget, la pantalla de bloqueo y el reloj sale solo «Tu plan», sin el título ni el negocio\./,
    /Si se traspasa el negocio, la nueva persona titular accede a sus datos, incluidos los de facturación\./,
    /Si entraste con Google o Apple y no terminas el registro/]],
  ['/en/privacy', `Last updated: ${F.en} · Version ${VERSION}`, [
    VIG_EN,
    /Points programme\s+Your points at each business/,
    /Free trial \(one per business\)/,
    /Sanctions on your account/,
    /At sensitive places they are shown as “Anonymous user”/,
    HEN(4, 'Points programme: what we keep'),
  ], [/<td>3 to 5 categories you choose/]],
  ['/cookies', `Última actualización: ${F.es} · Versión ${VERSION}`, [
    VIG_ES,
    /Recordar el idioma que eliges entre los ocho de Klendar/,
    /klendar\.puerta\.…\s+Panel del negocio, puerta de RRPP \(almacenamiento local\)/,
    /klendar\.altaBorrador\.…/,
    /klendar\.vuelta\s+«Tu cuenta» y las páginas de enlace/,
    /Lo validado sin conexión que aún no se había enviado se queda para mandarlo cuando esa cuenta vuelva a entrar/,
    HES(0, 'El idioma, en los ocho de Klendar'),
  ], [/español o inglés en las páginas públicas/]],
  ['/en/cookies', `Last updated: ${F.en} · Version ${VERSION}`, [VIG_EN, /klendar\.colaguardada\.…/], []],
  ['/normas', `Última actualización: ${F.es} · Versión ${VERSION}`, [
    VIG_ES,
    /Se puede editar o borrar cuando se quiera, desde la ficha del sitio o desde Cuenta → «Tus reseñas»/,
    /la reseña sale como «Persona usuaria», sin tu nombre ni tu foto de perfil/,
    /cada persona puede escribir como mucho 10 reseñas nuevas al día/,
    /unos puntos validados o un sello o unos puntos por escanear el QR del local/,
    /Si suspendemos tu cuenta hasta una fecha, lo que ya tenías \(reservas, códigos, bonos y premios\) sigue valiendo/,
    /Mientras tanto, lo retirado se guarda oculto \(no lo ve nadie más\)/,
    HES(0, 'Reseñas: en los sitios sensibles salen como «Persona usuaria»'),
  ], [/Se puede editar cuando se quiera\. Quien trabaja en un negocio no puede reseñarlo\./]],
  ['/en/community-guidelines', `Last updated: ${F.en} · Version ${VERSION}`, [VIG_EN, /each person can write at most 10 new reviews a day/], []],
  ['/eliminar-cuenta', `Última actualización: ${F.es} · Versión ${VERSION}`, [
    VIG_ES,
    /Te mandamos un correo para confirmarlo\. Si no has sido tú, escríbenos enseguida/,
    /Tus puntos en todos los negocios y los premios de puntos sin usar/,
    /Los encargos que tenías por recoger se anulan y avisamos al negocio para que no los prepare\./,
    /Una constancia de que eliminaste la cuenta \(su identificador interno y la fecha, sin tu nombre ni tu correo\), 2 años/,
    HES(0, 'Al eliminar la cuenta anulamos tus encargos por recoger'),
  ], []],
  ['/en/delete-account', `Last updated: ${F.en} · Version ${VERSION}`, [VIG_EN, /Your points at all businesses and unused points rewards/], []],
  // El aviso legal y el soporte no cambian de fecha, pero dicen la versión vigente de los términos.
  ['/aviso-legal', `Versión ${VERSION}`, [], []],
  ['/soporte', `Versión ${VERSION}`, [], [/En vigor desde/]],
];
// Lo que NO se publica todavía (P-14 y P-35b): en ninguna página.
const NUNCA = [/Novedad/, /deja de valer cuando el canje ya no vale/];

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
    // Con los textos del 17-12, la fecha de «Última actualización» y de «En vigor desde» es la suya (la versión no cambia).
    const cabV = RG2 ? fechaLegal(ruta, cab) : cab;
    ok(txt.includes(cabV), `${n} ${ruta}: «${cabV}»`);
    for (const re0 of esperas) { const re = enVigorRG2(ruta, re0); ok(re.test(txt), `${n} ${ruta}: ${re.source.slice(0, 70)}`); }
    for (const re of fuera) ok(!re.test(vigente), `${n} ${ruta}: ya no dice ${re.source.slice(0, 60)}`);
    if (ruta === '/privacidad') for (const re of NUNCA) ok(!re.test(txt), `${n} ${ruta}: no dice ${re.source}`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 0),
      `${n} ${ruta}: sin desplazamiento horizontal`);
    const contraste = await p.evaluate(() => {
      const e = document.querySelector('main .meta');
      return e ? getComputedStyle(e).color !== getComputedStyle(document.body).backgroundColor : false;
    });
    ok(contraste, `${n} ${ruta}: la cabecera se ve`);
  }
  // Los apartados nuevos son títulos (lectores de pantalla), y van justo antes del 4.
  await p.goto(`${BASE}/terminos`);
  ok(await p.getByRole('heading', { name: /3 decies\. Puntos de los negocios/ }).count() === 1, `${n} /terminos: el 3 decies es un título`);
  ok(await p.evaluate(() => [...document.querySelectorAll('main h2')].map((h) => h.textContent).join('|').includes('3 decies. Puntos de los negocios|4. Reseñas')),
    `${n} /terminos: el 3 decies, antes del 4`);
  await p.goto(`${BASE}/negocios`);
  ok(await p.evaluate(() => [...document.querySelectorAll('main h2')].map((h) => h.textContent).join('|').includes('3 quindecies. Programa de puntos|4. Prueba gratuita')),
    `${n} /negocios: el 3 quindecies, antes del 4`);
  // La privacidad: cada fila nueva en su tema, justo debajo de la que le toca; los 12 temas.
  await p.goto(`${BASE}/privacidad`);
  const filas = await p.evaluate(() => {
    const una = (ini) => {
      const td = [...document.querySelectorAll('main details.capa td:first-child')].find((x) => x.textContent.startsWith(ini));
      if (!td) return null;
      return td.closest('tr').previousElementSibling?.firstElementChild?.textContent;
    };
    return { puntos: una('Programa de puntos'), prueba: una('Prueba gratis'), sanciones: una('Sanciones a tu cuenta'), sancion: una('Si eliminas la cuenta con') };
  });
  ok(filas.puntos === 'Favoritos, reseñas, canjes y sellos' && filas.prueba === 'Cuenta de negocio'
    && filas.sanciones === 'Denuncias de contenido (también sin cuenta)' && filas.sancion === 'Sanciones a tu cuenta',
  `${n} /privacidad: las filas nuevas, en su sitio (${JSON.stringify(filas)})`);
  ok(await p.locator('main details.capa:not(.historial)').count() === 12, `${n} /privacidad: 12 temas`);
  ok(errores.length === 0, `${n}: sin errores de JavaScript (${errores.join(' | ')})`);
  await ctx.close();
}

// Los otros 6 idiomas (ficheros, sin navegador): nada en español en las páginas que cambian, la cabecera con la versión
// nueva, los apartados nuevos, las filas nuevas y la versión nueva arriba de las condiciones.
const PAG = {
  ca: ['ca/termes.html', 'ca/privadesa.html', 'ca/condicions-negocis.html', 'ca/galetes.html', 'ca/avis-legal.html', 'ca/normes.html', 'ca/eliminar-compte.html'],
  gl: ['gl/termos.html', 'gl/privacidade.html', 'gl/condicions-negocios.html', 'gl/cookies.html', 'gl/aviso-legal.html', 'gl/normas.html', 'gl/eliminar-conta.html'],
  eu: ['eu/baldintzak.html', 'eu/pribatutasuna.html', 'eu/negozio-baldintzak.html', 'eu/cookieak.html', 'eu/lege-oharra.html', 'eu/arauak.html', 'eu/kontua-ezabatu.html'],
  fr: ['fr/conditions.html', 'fr/confidentialite.html', 'fr/conditions-commerces.html', 'fr/cookies.html', 'fr/mentions-legales.html', 'fr/regles.html', 'fr/supprimer-compte.html'],
  de: ['de/nutzungsbedingungen.html', 'de/datenschutz.html', 'de/geschaeftsbedingungen.html', 'de/cookies.html', 'de/impressum.html', 'de/regeln.html', 'de/konto-loeschen.html'],
  it: ['it/termini.html', 'it/privacy.html', 'it/condizioni-attivita.html', 'it/cookie.html', 'it/note-legali.html', 'it/regole.html', 'it/elimina-account.html'],
};
const filasEs = (f) => (fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').match(/<tr><td>/g) || []).length;
for (const [l, fs_] of Object.entries(PAG)) {
  const html = fs_.map((f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
  const [term, priv, neg, cook] = html;
  fs_.forEach((f, i) => {
    ok(!html[i].includes('<span lang="es">'), `${l}: ${f} sin trozos en español`);
    if (i !== 2) ok(new RegExp(`<div class="meta">[^<]*${VERSION}[^<]*<br>[^<]+`).test(html[i]), `${l}: ${f}, cabecera con la versión ${VERSION} y «en vigor»`);
  });
  ok(/<h2>3 decies\. /.test(term) && term.includes('href="#historial"'), `${l}: el 3 decies y el enlace al historial en los términos`);
  ok(/<h2>3 quindecies\. /.test(neg), `${l}: el 3 quindecies en las condiciones`);
  ok((priv.match(/<details class="capa">/g) || []).length === 12, `${l}: la privacidad, con sus 12 temas`);
  ok((priv.match(/<tr><td>/g) || []).length === filasEs('privacidad.html'), `${l}: la privacidad, con las mismas filas que la española`);
  ok((cook.match(/<tr><td>/g) || []).length === filasEs('cookies.html'), `${l}: las cookies, con las mismas filas que la española`);
  ok(neg.includes(`<tr><td>${VERSION}</td>`) && new RegExp(`<div class="meta">[^<]*${VERSION}`).test(neg), `${l}: condiciones en la versión ${VERSION}`);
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
