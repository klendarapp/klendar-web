// P08 de la lista única de arreglos (11-12): «Descubrir, filtros, ubicación
// y fichas», lo que toca la web (migraciones 20261299800700… de la app).
//
//   A-09  «Dejar de compartir» pone en pausa los avisos «Donde esté» y lo
//         dice (también en «Avísame si…», con `sharing` de
//         my_nearby_location; sin la migración, el texto de antes).
//
// Sin Supabase ni navegador: el código y los diccionarios, con lo justo.
//
//   node tools/p08_check.mjs
import { readFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const lee = (p) => readFileSync(new URL(p, raiz), 'utf8');
let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};
const IDIOMAS = ['ca', 'gl', 'eu', 'fr', 'de', 'it'];
/** ¿Está la frase en el inglés y en los 6 diccionarios de «Tu cuenta»? */
const enTodos = (frase, area = 'assets/cuenta') => {
  const faltan = [];
  if (!lee(`${area}/i18n.js`).includes(JSON.stringify(frase))) faltan.push('en');
  for (const l of IDIOMAS) if (!lee(`${area}/i18n/${l}.js`).includes(JSON.stringify(frase))) faltan.push(l);
  return faltan;
};

const cuenta = lee('assets/cuenta/cuenta.js');

// ── A-09 · «Dejar de compartir» y los avisos «Donde esté» ───────────────────
{
  const revocar = 'Borramos tu última posición y desactivamos «Ofertas cerca de ti». Tus avisos «Donde esté» quedan en pausa hasta que vuelvas a compartir.';
  const parados = 'Tus avisos «Donde esté» están en pausa porque dejaste de compartir tu ubicación. Vuelven en cuanto la compartas otra vez desde la app de Klendar.';
  ok('A-09. la confirmación de «Dejar de compartir» habla de los avisos «Donde esté»', cuenta.includes(`t('${revocar}')`));
  ok('A-09. ya no dice solo «Cerca de ti»', !cuenta.includes("desactivamos las notificaciones de «Cerca de ti».'"));
  ok('A-09. «Avísame si…» mira `sharing` y, sin la migración (sin la clave), el texto de antes',
    /const parados = enPausa && posicion\.sharing === false;/.test(cuenta) && cuenta.includes(`t('${parados}')`)
    && cuenta.includes('no sabemos dónde estás. Abre la app de Klendar de vez en cuando'));
  for (const f of [revocar, parados]) {
    const faltan = enTodos(f);
    ok(`A-09. en los 8 idiomas: «${f.slice(0, 40)}…»`, !faltan.length, faltan.join(', '));
  }
}

if (fallos) {
  console.log(`\n${fallos} fallo(s)`);
  process.exit(1);
}
console.log('\nP08: todo bien');
