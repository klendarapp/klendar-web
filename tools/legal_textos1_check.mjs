// Prueba de los textos legales pendientes, tanda 1 (legal_textos1.py, TEXTOS1_DESDE; aprobados por Iván y publicados
// el 10-12-2026): la privacidad por capas («Lo esencial» arriba, el apartado 2 por temas que se abren y se cierran y el
// historial plegado, que se abren con el ratón y con el teclado), las frases nuevas de la privacidad, los términos, las
// condiciones para negocios (misma versión 2026-12-10, la versión vigente arriba), el aviso legal (5 y 7), las normas y
// el soporte; la fecha y el historial de cada página; lo de antes, fuera de lo vigente. En los otros 6 idiomas, todo
// traducido, con las capas y la hoja de estilo. Sin desplazamiento horizontal ni errores de JavaScript. Chromium y
// WebKit, móvil (390 × 844) y escritorio (1280 × 800).
//
//   SUPABASE_BLOQUEADO=1 PORT=8871 node tools/serve_dev.mjs &
//   BASE=http://localhost:8871 PW=<ruta a playwright> node tools/legal_textos1_check.mjs
import fs from 'node:fs';
import { playwright, servidorSeguro } from './_supabase_simulado.mjs';
import { fechaLegal, soloSinTEXTOS2, TEXTOS2 } from './_fecha_ia.mjs';

const fuente = fs.readFileSync(new URL('../legal_textos1.py', import.meta.url), 'utf8');
const m = fuente.match(/^TEXTOS1_DESDE = (None|'(\d{4})-(\d{2})-(\d{2})')/m);
if (!m) throw new Error('legal_textos1_check: no encuentro TEXTOS1_DESDE en legal_textos1.py');
if (m[1] === 'None') {
  console.log('TEXTOS1_DESDE = None en legal_textos1.py: no hay textos nuevos que mirar.');
  process.exit(0);
}
const MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const F = { es: `${Number(m[4])} de ${MESES_ES[Number(m[3]) - 1]} de ${m[2]}`, en: `${Number(m[4])} ${MESES_EN[Number(m[3]) - 1]} ${m[2]}` };
const VERSION = `${m[2]}-${m[3]}-${m[4]}`;

const { chromium, webkit } = playwright();
const BASE = process.env.BASE || 'http://localhost:8871';
await servidorSeguro(BASE);
let fallos = 0;
const ok = (c, msg) => { if (!c) { fallos++; console.log('FALLO:', msg); } else console.log('ok:', msg); };
// La línea del historial con la fecha del día, entre las primeras `n` (las de este mismo día van juntas arriba).
// Con la tanda 2 (legal_textos2.py), sus líneas van arriba (como mucho 3 en una página): la ventana crece en 3.
const MAS = TEXTOS2 ? 3 : 0;
const HES = (n, t) => new RegExp(`Historial de cambios\\s+(?:Ver el historial de cambios\\s+)?(?:.+\\n\\s*){0,${n + MAS}}?${F.es}: ${t}`);
const HEN = (n, t) => new RegExp(`Change history\\s+(?:See the change history\\s+)?(?:.+\\n\\s*){0,${n + MAS}}?${F.en}: ${t}`);

// [ruta, cabecera, lo que tiene que salir, lo que ya no puede salir fuera del historial]
const PAGINAS = [
  ['/privacidad', `Última actualización: ${F.es}`, [
    /Lo esencial \(en un minuto\)/,
    /Quién trata tus datos: Klendar, de Iván Hijano Pérez/,
    /Lo que te enseñamos primero: para ordenar lo que ves \(«Recomendado»\)/,
    /el equipo de Klendar, que deja registrado cada acceso/,
    /Todo con detalle/,
    /Responsable: Iván Hijano Pérez \(Klendar\)\. Su domicilio y su NIF están en el Aviso legal\./,
    /Stripe \(Stripe Payments Europe, Limited, Irlanda\): cuando esté activo el pago con tarjeta o domiciliación/,
    /GitHub \(GitHub, Inc\., EE\. UU\.\): hace la copia de seguridad semanal/,
    /Cloudflare R2, en la Unión Europea/,
    /Copias de seguridad\. Nuestro proveedor \(Supabase\) hace una copia diaria de la base de datos y la guarda 7 días/,
    /Los centros sanitarios, las entidades sin ánimo de lucro \(ONG y otras\) y los demás sitios que Klendar marque como sensibles/,
    soloSinTEXTOS2(/el widget, la pantalla de bloqueo y el reloj enseñan el nombre del negocio/),
    /hasta 3 pedidos activos por persona y local/,
    /redondeada a unos 500 metros y solo si tienes encendido «Ofertas cerca de ti»/,
    /Te contestamos en un mes como mucho\. Si la petición es complicada o son muchas, podemos alargarlo dos meses más/,
    /Lo ve todo el equipo del negocio \(propietario, encargados y empleados\)/,
    /No contesta nunca sobre alérgenos, ingredientes, salud ni medicamentos/,
    /que el moderador no publique algo tuyo o un «No vino» que cuenta para no poder reservar/,
    HES(4, '«Lo esencial», arriba de todo'),
  ], [/las copias de seguridad se sobrescriben en un máximo de 7 días/, /un pedido activo por persona y local/,
    /dejar de enseñar tus planes a tus amigos/, /Tus planes en centros sanitarios y entidades sin ánimo de lucro/]],
  ['/en/privacy', `Last updated: ${F.en}`, [
    /The essentials \(in one minute\)/,
    /What we show you first: to order what you see \(“Recommended”\)/,
    /Everything in detail/,
    /Stripe \(Stripe Payments Europe, Limited, Ireland\): when card or direct debit payment is active/,
    /Backups\. Our provider \(Supabase\) makes a daily backup of the database and keeps it for 7 days/,
    soloSinTEXTOS2(/the widget, the lock screen and the watch show the business's name/),
    /We reply within one month at most\./,
    HEN(4, '“The essentials”, at the very top'),
  ], [/backups are overwritten within 7 days/, /stop showing your plans to your friends/]],
  ['/terminos', `Última actualización: ${F.es}`, [
    /Al crear una cuenta aceptas estos términos y la Política de privacidad\. Si usas Klendar sin cuenta, también te aplican en lo que usas \(apartados 2, 3, 5, 6, 7 y 8\)\./,
    /Algunas ofertas no llevan código \(«Sin código»\)/,
    /Cómo ordenamos lo que ves\. De serie, «Recomendado»/,
    /«Cliente verificado» quiere decir/,
    /te los enseña en «Tarjetas y bonos»/,
    /Un encargo es una reserva del producto: la compra se hace en el local/,
    /Klendar responde de prestar su servicio con diligencia/,
    HES(0, 'A quién se aplican sin cuenta'),
  ], [/Al crear una cuenta o usar la app aceptas/, /publicarlo solo para mayores de 18/, /Un pedido activo por local/,
    /no responde de los daños derivados de ofertas o eventos/]],
  ['/en/terms', `Last updated: ${F.en}`, [
    /If you use Klendar without an account, they also apply to you/,
    /How we order what you see\./,
    /A pre-order reserves the product: the purchase happens at the premises/,
    HEN(0, 'Who they apply to without an account'),
  ], [/By creating an account or using the app you accept/]],
  ['/negocios', `Última actualización: ${F.es} · Versión ${VERSION}`, [
    soloSinTEXTOS2(new RegExp(`Versión vigente: ${VERSION}, en vigor desde el ${F.es}\\.`)),
    /Klendar tampoco verifica que nadie tenga 18 años/,
    /Negocios sanitarios \(farmacias, parafarmacias/,
    /En las ofertas sin código \(«Sin código: solo informa»\)/,
    /tu equipo crea cada pedido en Klendar y enseña a quien lo ha pedido un código solo para ese pedido/,
    /El encargo es una reserva del producto: la venta se hace en tu local/,
    /Días cerrados\. El Negocio puede marcar en su horario los días que no abre/,
    /«Cancelar y avisar»/,
    /Acceso a los datos \(Reglamento \(UE\) 2019\/1150, art\. 9\)\./,
    HES(0, 'Arriba, la versión vigente'),
  ], [/Cerrar hasta nuevo aviso\./, /"Cerrado hasta nuevo aviso"/, /Los cambios del 5 de octubre de 2026/, new RegExp(`${VERSION}-b`)]],
  ['/en/business-terms', `Last updated: ${F.en} · Version ${VERSION}`, [
    soloSinTEXTOS2(new RegExp(`Current version: ${VERSION}, in force since ${F.en}\\.`)),
    /Closed days\. The Business can mark in its opening hours/,
    /Access to data \(Regulation \(EU\) 2019\/1150, art\. 9\)\./,
    HEN(0, 'At the top, the current version'),
  ], [/Closing until further notice\./, /The changes of 5 October 2026/]],
  ['/aviso-legal', `Última actualización: ${F.es}`, [
    /cuando la oferta lleva código, canjearlo mediante un código QR/,
    /el titular no comprueba que sea cierto ni legal antes de publicarlo/,
    /7\. Punto de contacto\s+Para autoridades y para personas usuarias \(Reglamento de Servicios Digitales, arts\. 11 y 12\)/,
    HES(0, 'Ofertas sin código'),
  ], [/ni responde de la veracidad, vigencia o cumplimiento/]],
  ['/en/legal-notice', `Last updated: ${F.en}`, [
    /7\. Point of contact\s+For authorities and for users \(Digital Services Act, arts\. 11 and 12\)/,
    HEN(0, 'Offers without a code'),
  ], [/is not liable for the accuracy, validity or fulfilment/]],
  ['/normas', `Última actualización: ${F.es}`, [
    /Revisamos las denuncias por orden de gravedad/,
    /En «Para ir», los requisitos para entrar \(vestimenta, edad mínima, otros requisitos\) deben ser legales/,
    HES(0, 'Cómo moderamos'),
  ], [/Revisamos las denuncias en un plazo máximo de 72 horas/]],
  ['/en/community-guidelines', `Last updated: ${F.en}`, [
    /We review reports in order of severity/,
    HEN(0, 'How we moderate'),
  ], [/We review reports within 72 hours at most/]],
  ['/soporte', `Última actualización: ${F.es}`, [HES(0, '«Dejar de seguir una serie»')], []],
];

async function legales(nav, nombre, t, vp) {
  const ctx = await nav.newContext({ viewport: vp });
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  for (const [ruta, fecha, esperas, fuera] of PAGINAS) {
    const r = await p.goto(`${BASE}${ruta}`);
    const txt = (await p.evaluate(() => { document.querySelectorAll('details').forEach((d) => { d.open = true; }); return document.body.innerText; })).replace(/ /g, ' ');
    const vigente = txt.split(/Historial de cambios|Change history/)[0];
    ok(r.status() === 200, `${nombre}/${t} ${ruta}: 200`);
    // La cabecera, con lo publicado después (la tanda 2 cambia la fecha y la versión).
    const cab = fechaLegal(ruta, fecha);
    ok(txt.includes(cab), `${nombre}/${t} ${ruta}: «${cab}»`);
    for (const re of esperas) ok(re.test(txt), `${nombre}/${t} ${ruta}: ${re.source.slice(0, 70)}`);
    for (const re of fuera) ok(!re.test(vigente), `${nombre}/${t} ${ruta}: ya no dice ${re.source.slice(0, 60)}`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 0),
      `${nombre}/${t} ${ruta}: sin desplazamiento horizontal`);
  }
  // Las capas de la privacidad: cerradas al llegar, se abren con un toque y con el teclado, y el historial plegado.
  for (const ruta of ['/privacidad', '/en/privacy']) {
    await p.goto(`${BASE}${ruta}`);
    await p.evaluate(() => document.fonts.ready); // que no se mueva nada al tocar
    const capas = p.locator('main details.capa:not(.historial)');
    ok(await capas.count() === 12, `${nombre}/${t} ${ruta}: 12 temas (${await capas.count()})`);
    ok(await p.evaluate(() => [...document.querySelectorAll('main details.capa')].every((d) => !d.open)), `${nombre}/${t} ${ruta}: todo cerrado al llegar`);
    ok(await p.locator('#lo-esencial').isVisible(), `${nombre}/${t} ${ruta}: «Lo esencial» a la vista`);
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('#lo-esencial')).borderRadius !== '0px'), `${nombre}/${t} ${ruta}: legal.css cargada`);
    const primera = capas.first();
    ok(!(await primera.locator('table').isVisible()), `${nombre}/${t} ${ruta}: la tabla del primer tema, oculta`);
    await primera.locator('summary').click();
    ok(await primera.locator('table').isVisible(), `${nombre}/${t} ${ruta}: un toque abre el primer tema`);
    const segunda = capas.nth(1);
    await segunda.locator('summary').focus();
    await p.keyboard.press('Enter');
    ok(await segunda.evaluate((d) => d.open), `${nombre}/${t} ${ruta}: Intro abre el segundo tema`);
    const hist = p.locator('details.historial');
    ok(await hist.count() === 1 && !(await hist.evaluate((d) => d.open)), `${nombre}/${t} ${ruta}: el historial, plegado`);
    await hist.locator('summary').scrollIntoViewIfNeeded();
    await hist.locator('summary').click();
    const abierto = await hist.locator('li').first().waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false);
    ok(abierto, `${nombre}/${t} ${ruta}: el historial se abre`);
    const hay = await p.evaluate(() => [...document.querySelectorAll('main a[href^="#"]')].every((a) => document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1)))));
    ok(hay, `${nombre}/${t} ${ruta}: los enlaces internos llevan a algo`);
  }
  // Las demás páginas no cargan legal.css (no la usan).
  await p.goto(`${BASE}/terminos`);
  ok(await p.locator('link[href^="/assets/legal.css"]').count() === 0, `${nombre}/${t} /terminos: sin legal.css`);
  ok(errores.length === 0, `${nombre}/${t}: sin errores de JavaScript (${errores.join(' | ')})`);
  await ctx.close();
}

// Los otros 6 idiomas (ficheros, sin navegador): nada en español en las páginas que cambian, las capas de la
// privacidad con su hoja de estilo, el 7 del aviso legal y la versión del día arriba de las condiciones.
const PAG = {
  ca: ['ca/privadesa.html', 'ca/termes.html', 'ca/condicions-negocis.html', 'ca/avis-legal.html', 'ca/normes.html'],
  gl: ['gl/privacidade.html', 'gl/termos.html', 'gl/condicions-negocios.html', 'gl/aviso-legal.html', 'gl/normas.html'],
  eu: ['eu/pribatutasuna.html', 'eu/baldintzak.html', 'eu/negozio-baldintzak.html', 'eu/lege-oharra.html', 'eu/arauak.html'],
  fr: ['fr/confidentialite.html', 'fr/conditions.html', 'fr/conditions-commerces.html', 'fr/mentions-legales.html', 'fr/regles.html'],
  de: ['de/datenschutz.html', 'de/nutzungsbedingungen.html', 'de/geschaeftsbedingungen.html', 'de/impressum.html', 'de/regeln.html'],
  it: ['it/privacy.html', 'it/termini.html', 'it/condizioni-attivita.html', 'it/note-legali.html', 'it/regole.html'],
};
for (const [l, fs_] of Object.entries(PAG)) {
  const [priv, , neg, aviso] = fs_.map((f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
  for (const f of fs_) ok(!fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').includes('<span lang="es">'), `${l}: ${f} sin trozos en español`);
  ok((priv.match(/<details class="capa">/g) || []).length === 12 && priv.includes('class="capa historial"'), `${l}: la privacidad, con 12 temas y el historial plegado`);
  ok(priv.includes('id="lo-esencial"') && priv.includes('/assets/legal.css'), `${l}: «Lo esencial» y legal.css`);
  ok(/<h2>7\. /.test(aviso), `${l}: el 7 del aviso legal`);
  ok(neg.includes(VERSION) && !neg.includes(`${VERSION}-b`) && neg.includes('href="#versiones"'), `${l}: condiciones en la versión ${VERSION}, con el enlace a las versiones`);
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
