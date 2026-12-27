// La portada en el idioma de quien llega (assets/portada-idioma.js).
//   node tools/portada_idioma_check.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const js = readFileSync('assets/portada-idioma.js', 'utf8');
const TODOS = ['es', 'en', 'ca', 'gl', 'eu', 'fr', 'de', 'it'];
const UA = 'Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile';
/** A dónde va; null si se queda. */
function va({ nav = 'es-ES', elegido = null, buscar = '', hash = '', ruta = '/', ua = UA, publicados = TODOS }) {
  let destino = null;
  vm.runInNewContext(js, {
    location: { pathname: ruta, search: buscar, hash, replace: (u) => { destino = u; } },
    navigator: { language: nav, userAgent: ua },
    localStorage: { getItem: () => elegido },
    document: { querySelector: (s) => (publicados.includes(/hreflang="(\w\w)"/.exec(s)[1]) ? {} : null) },
  });
  return destino;
}
const CASOS = [
  ['francés → /fr', { nav: 'fr-FR' }, '/fr'],
  ['francés de Canadá → /fr', { nav: 'fr-CA' }, '/fr'],
  ['alemán → /de', { nav: 'de' }, '/de'],
  ['italiano → /it', { nav: 'it-IT' }, '/it'],
  ['inglés → /en', { nav: 'en-GB' }, '/en'],
  ['en mayúsculas también', { nav: 'DE-AT' }, '/de'],
  ['español, aquí', {}, null],
  ['catalán, gallego y euskera, aquí', { nav: 'ca-ES' }, null],
  ['otro idioma, aquí', { nav: 'pt-PT' }, null],
  ['filipino («fil») no es francés ni nada', { nav: 'fil' }, null],
  ['sin idioma en el navegador, aquí', { nav: '' }, null],
  ['francés que eligió español: se queda', { nav: 'fr-FR', elegido: 'es' }, null],
  ['francés que eligió alemán → /de', { nav: 'fr-FR', elegido: 'de' }, '/de'],
  ['español que eligió catalán → /ca', { elegido: 'ca' }, '/ca'],
  ['desde un correo en italiano → /it', { buscar: '?lang=it' }, '/it'],
  ['desde un correo en español, navegador francés: se queda', { nav: 'fr-FR', buscar: '?lang=es' }, null],
  ['su página sin publicar: a la inglesa', { nav: 'fr-FR', publicados: ['es', 'en'] }, '/en'],
  ['con # detrás, no se pierde', { nav: 'de-DE', hash: '#como' }, '/de#como'],
  ['Google ve la española', { nav: 'en-US', ua: 'Mozilla/5.0 (compatible; Googlebot/2.1)' }, null],
  ['la vista previa de WhatsApp, también', { nav: 'fr-FR', ua: 'WhatsApp/2.24' }, null],
  ['fuera de la portada, nada', { nav: 'fr-FR', ruta: '/descubre' }, null],
];
let mal = 0;
for (const [que, x, espera] of CASOS) {
  const r = va(x);
  if (r !== espera) { mal++; console.log(`MAL  ${que}: ${r} (se esperaba ${espera})`); }
}
console.log(`portada_idioma: ${CASOS.length - mal} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
