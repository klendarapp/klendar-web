// Revisión general, parte 6 (§4zzz-revfinal del RUNBOOK de la app), sin
// navegador (en el pre-push, < 1 s):
// - La ficha de una oferta (/o/) pide la serie y la hora de fin a la vez que
//   los datos del negocio (antes, una detrás de otra).
// - «Búsquedas populares» de la lupa se vuelve a pedir si falló una vez.
// - Los avisos de «Tu cuenta» se leen por `#anuncio`, la región que está
//   siempre; `#toast` sin role=status (no se lee dos veces).
// - «Se escaneó hace más de 6 horas» en el panel y sus 8 idiomas: la base
//   corta a las 6 h (`code_check_at`); decía 24.
//   node tools/revfinal_check.mjs
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

let fallos = 0;
const ok = (nombre, bien) => {
  console.log(`${bien ? 'ok  ' : 'MAL '} ${nombre}`);
  if (!bien) fallos++;
};
const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// 1. /o/ sin esperas en fila.
const views = lee('functions/_lib/views.js');
ok('/o/: offer_series_info no se espera suelta', !/await rpc\('offer_series_info'/.test(views));
ok('/o/: event_default_end no se espera suelta', !/await rpc\('event_default_end'/.test(views));
const iSerie = views.indexOf("const serieP = rpc('offer_series_info'");
const iNeg = views.indexOf('const datosNeg = await datosDeNegocios(');
ok('/o/: la serie se pide antes de esperar al negocio', iSerie > 0 && iNeg > iSerie);

// 2. «Búsquedas populares»: un fallo no se queda para siempre.
const gustos = lee('assets/gustos.js');
const ini = gustos.indexOf('function pidePopulares()');
const fin = gustos.indexOf('\n  }\n', ini);
const cuerpo = gustos.slice(ini, fin + 4);
ok('pidePopulares existe', ini > 0 && fin > ini);
{
  // Se ejecuta de verdad: la primera vez falla la base, la segunda contesta.
  let llamadas = 0;
  const ctx = {
    form: { dataset: { ciudad: 'malaga', ciudadNombre: 'Málaga' } },
    G: { lee: () => ({}) },
    ciudades: () => Promise.resolve([]),
    rpc: () => (++llamadas === 1 ? Promise.reject(new Error('sin red')) : Promise.resolve([{ q: 'flamenco' }])),
    out: {},
  };
  runInNewContext(`var populares = null; var ciudadPop = null; ${cuerpo}
    out.p = pidePopulares().then(function (a) { return pidePopulares().then(function (b) { return [a, b]; }); });`, ctx);
  const [a, b] = await ctx.out.p;
  ok('un fallo da una lista vacía', Array.isArray(a) && a.length === 0);
  ok('…y la próxima vez se vuelve a pedir', llamadas === 2 && b.length === 1);
}
{
  // El mismo en los dos (antes, uno escrito a mano que caducaba con cada cambio).
  const v = (f) => (/gustos\.js\?v=(\w+)/.exec(lee(f)) || [])[1];
  ok('el ?v= de gustos.js, el mismo en sus dos sitios', !!v('cuenta.html') && v('cuenta.html') === v('functions/_lib/explore.js'));
}

// 3. Avisos de «Tu cuenta» para el lector.
const html = lee('cuenta.html');
ok('#anuncio está siempre (role=status)', /<p class="sr" id="anuncio" role="status"/.test(html));
ok('#toast sin role=status', /<div id="toast" class="toast" hidden><\/div>/.test(html));
const app = lee('assets/cuenta/app.js');
const toast = app.slice(app.indexOf('function toast('), app.indexOf('function toastDeshacer('));
const deshacer = app.slice(app.indexOf('function toastDeshacer('), app.indexOf('const ERRORES'));
ok('toast() lo anuncia', /anunciaAviso\(el\)/.test(toast));
ok('toastDeshacer() lo anuncia', /anunciaAviso\(el\)/.test(deshacer));

// 4. El límite de validar sin conexión, el de la base.
{
  const panel = lee('panel/panel.js');
  ok('panel: scan_too_old dice 6 horas', /scan_too_old: 'Se escaneó hace más de 6 horas: ya no se puede validar\.'/.test(panel));
  for (const f of ['panel/i18n.js', ...['ca', 'gl', 'eu', 'fr', 'de', 'it'].map((l) => `panel/i18n/${l}.js`)]) {
    const t = lee(f);
    const linea = t.split(/\r?\n/).find((l) => l.includes('Se escaneó hace más de')) || '';
    ok(`${f}: 6 horas y sin 24`, linea.includes('más de 6 horas') && !/24/.test(linea));
  }
}

if (fallos) {
  console.error(`revfinal_check: ${fallos} fallo(s)`);
  process.exit(1);
}
console.log('revfinal_check: todo bien');
