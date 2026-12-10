// Prueba de los textos legales de diciembre (legal_eipd1.py, EIPD1_DESDE; aprobados por Iván el 9-12 y publicados el
// 10-12-2026): «Edad 18» (términos, privacidad, cookies, condiciones para negocios y normas), «PA-17» (la fila «Amigos y
// planes» de la privacidad) y «PA-04» (la fila «Preguntas al reservar», los apartados 3 quaterdecies y 7 y el anexo
// «Encargo de tratamiento» al final de las condiciones, #encargo-tratamiento). Una sola versión de las condiciones, la
// del día, que se aplica al publicarse (sin los 15 días: no hay negocios reales). La fecha y el historial de cada
// página; lo de antes, fuera de lo vigente. En los otros 6 idiomas, el anexo con su ancla y la versión. Sin
// desplazamiento horizontal ni errores de JavaScript. Chromium y WebKit, móvil (390 × 844) y escritorio (1280 × 800).
//
//   SUPABASE_BLOQUEADO=1 PORT=8871 node tools/serve_dev.mjs &
//   BASE=http://localhost:8871 PW=<ruta a playwright> node tools/legal_eipd1_check.mjs
import fs from 'node:fs';
import { playwright, servidorSeguro } from './_supabase_simulado.mjs';
import { EIPD1, EIPD23, fechaLegal, soloSinTEXTOS1 } from './_fecha_ia.mjs';

if (!EIPD1) {
  console.log('EIPD1_DESDE = None en legal_eipd1.py: no hay textos nuevos que mirar.');
  process.exit(0);
}
const { chromium, webkit } = playwright();

const BASE = process.env.BASE || 'http://localhost:8871';
await servidorSeguro(BASE);
let fallos = 0;
const ok = (c, m) => { if (!c) { fallos++; console.log('FALLO:', m); } else console.log('ok:', m); };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const V = esc(EIPD1.version);
const [a, m, d] = EIPD1.iso.split('-').map(Number);
const MES_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const CORTO = `${d}-${m}-${a}`;
const CORTO_EN = `${d} ${MES_EN[m - 1]} ${a}`;
const HES = (n, t) => new RegExp(`Historial de cambios\\s+(?:.+\\n\\s*){0,${n + 6}}?${EIPD1.es}: ${t}`);
const HEN = (n, t) => new RegExp(`Change history\\s+(?:.+\\n\\s*){0,${n + 6}}?${EIPD1.en}: ${t}`);

// Con los textos de la EIPD, partes 2 y 3 (legal_eipd23.py), el aviso de /negocios nombra también el 3 ter (los bonos):
// van en la misma versión del día.
// [ruta, cabecera, lo que tiene que salir, lo que ya no puede salir fuera del historial]
const PAGINAS = [
  ['/terminos', fechaLegal('/terminos', `Última actualización: ${EIPD1.es}`), [
    /Klendar es solo para mayores de 18 años: debes tenerlos para crear una cuenta y para usar Klendar sin cuenta\./,
    HES(0, ''),
  ], [/Los contenidos "\+18"/]],
  ['/en/terms', fechaLegal('/en/terms', `Last updated: ${EIPD1.en}`), [
    /Klendar is only for people aged 18 or over: you must be 18 to create an account and to use Klendar without one\./,
    HEN(0, ''),
  ], [/"18\+" content is only shown/]],
  ['/privacidad', fechaLegal('/privacidad', `Última actualización: ${EIPD1.es}`), [
    /4\. Menores de edad\s+Klendar es solo para mayores de 18 años\./,
    /tu opción «Que mis amigos vean mis planes» \(y cuándo la elegiste\)/,
    /Preguntas al reservar: las respuestas de salud solo las ven el propietario y el encargado del negocio y no salen en las descargas/,
    HES(2, ''),
  ], [/si respondes «Tengo 18 años o más»/]],
  ['/en/privacy', fechaLegal('/en/privacy', `Last updated: ${EIPD1.en}`), [
    /4\. Minors\s+Klendar is only for people aged 18 or over\./,
    /your “Let my friends see my plans” setting \(and when you chose it\)/,
    /Booking questions: health answers are only seen by the business's owner and manager and don't appear in downloads/,
    HEN(2, ''),
  ], [/if you answer “I'm 18 or over”/]],
  ['/cookies', fechaLegal('/cookies', `Última actualización: ${EIPD1.es}`), [
    /para dejarte usar Klendar sin cuenta \(solo si eres mayor de 18\) sin volver a preguntarte\. Con sesión, la pone tu cuenta/,
    HES(0, ''),
  ], []],
  ['/en/cookies', fechaLegal('/en/cookies', `Last updated: ${EIPD1.en}`), [
    /to let you use Klendar without an account \(only if you are over 18\) without asking again\. When you're logged in, your account sets it/,
    HEN(0, ''),
  ], []],
  ['/normas', fechaLegal('/normas', `Última actualización: ${EIPD1.es}`), [
    /Alcohol y ocio nocturno: no se permite incitar al consumo excesivo ni dirigirse a menores \(Ley 34\/1988\)\. Klendar es solo para mayores de 18/,
    HES(0, ''),
  ], []],
  ['/en/community-guidelines', fechaLegal('/en/community-guidelines', `Last updated: ${EIPD1.en}`), [
    /Alcohol and nightlife: encouraging excessive drinking or targeting minors is not allowed \(Spanish Law 34\/1988\)\. Klendar is only for over-18s/,
    HEN(0, ''),
  ], []],
  ['/negocios', fechaLegal('/negocios', `Última actualización: ${EIPD1.es} · Versión ${EIPD1.version}`), [
    soloSinTEXTOS1(new RegExp(`Los del ${EIPD1.es} \\(apartados 1, 3, ${EIPD23 ? '3 ter, ' : ''}3 quaterdecies, 6 y 7, y el anexo «Encargo de tratamiento»\\) se aplican desde ese mismo día\\. Si no está de acuerdo`)),
    new RegExp(`${V}\\s+${CORTO}\\s+${CORTO}`),
    new RegExp(`Anexo\\. Encargo de tratamiento \\(respuestas a las «Preguntas al reservar»\\)\\s+Versión: ${V}\\s`),
    HES(1, '[^\\n]+Se aplica desde que se publica\\.'),
  ], [/15 días después de publicarlo y avisar[^\n]*Encargo de tratamiento/, new RegExp(`${V}-b`)]],
  ['/en/business-terms', fechaLegal('/en/business-terms', `Last updated: ${EIPD1.en} · Version ${EIPD1.version}`), [
    soloSinTEXTOS1(new RegExp(`Those of ${EIPD1.en} \\(sections 1, 3, ${EIPD23 ? '3b, ' : ''}3m, 6 and 7, and the annex “Data processing agreement”\\) apply from that same day\\. If the Business does not agree`)),
    new RegExp(`${V}\\s+${CORTO_EN}\\s+${CORTO_EN}`),
    new RegExp(`Annex\\. Data processing agreement \\(answers to “Booking questions”\\)\\s+Version: ${V}\\s`),
    HEN(1, '[^\\n]+It applies from publication\\.'),
  ], [new RegExp(`${V}-b`)]],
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
  // El enlace de la casilla (app y panel) lleva al anexo.
  await p.goto(`${BASE}/negocios#encargo-tratamiento`);
  ok(await p.locator('#encargo-tratamiento').isVisible(), `${nombre}/${t} /negocios#encargo-tratamiento: el anexo, a la vista`);
  ok(errores.length === 0, `${nombre}/${t}: sin errores de JavaScript (${errores.join(' | ')})`);
  await ctx.close();
}

// Los otros 6 idiomas: el anexo con su ancla y la versión del día, y nada de «-b» (ficheros, sin navegador).
const NEG = { ca: 'ca/condicions-negocis.html', gl: 'gl/condicions-negocios.html', eu: 'eu/negozio-baldintzak.html', fr: 'fr/conditions-commerces.html', de: 'de/geschaeftsbedingungen.html', it: 'it/condizioni-attivita.html' };
for (const [l, f] of Object.entries(NEG)) {
  const s = fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  ok(s.split('id="encargo-tratamiento"').length === 2, `${l}: el anexo, una vez, con su ancla`);
  ok(s.includes(EIPD1.version) && !s.includes(`${EIPD1.version}-b`), `${l}: versión ${EIPD1.version}, sin «-b»`);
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
