// Arreglos de la revisión del 3-12, parte 1, grupo 4 (§4zzz-arreglos1): Publicar
// y Negocio en el panel. Sin navegador ni red: lee los ficheros. Lo de la base
// (A80 y A81), en la app: tool/arreglos1_publicar_smoke.py.
//
//  1. A70. Al mover el inicio, el fin se mueve con él (la misma duración); un fin
//     antes del inicio el mismo día pasa al día siguiente y se dice.
//  2. A71. Al publicar, si se queda en revisión o solo para mayores, se dice (no
//     «Publicada» sin más): `textoRevisionOferta`.
//  3. A81. Las cifras de una publicación dicen su periodo («Del 17 nov al 22 nov»).
//  4. «Tu plan» (C108): «Pausar mi plan» y «Dejar Klendar» al final, en los 8
//     idiomas (lo de verdad, en el navegador: tools/bloqueo_check.mjs, «tuplan»).
//  Con sus textos en los 8 idiomas.
//
//   node tools/arreglos1_publicar_check.mjs
import { readFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const leer = (f) => readFileSync(new URL(f, raiz), 'utf8');
let fallos = 0;
const ok = (nombre, cond) => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}`);
  if (!cond) fallos++;
};

const panel = leer('panel/panel.js');
const plan = leer('panel/plan.js');

// 1
ok('1. el fin se mueve con el inicio', /let iniPrevio = campo\('start'\)\.value;/.test(panel)
  && /new Date\(ahora\)\.getTime\(\) \+ \(new Date\(fin\) - new Date\(antes\)\)/.test(panel));
ok('1. un fin antes del inicio pasa al día siguiente y se dice', /d\.setUTCDate\(d\.getUTCDate\(\) \+ 1\)/.test(panel)
  && panel.includes("I18N.t('El fin pasa al día siguiente: {when}.')"));

// 2
ok('2. lee la moderación al publicar', /async function textoRevisionOferta\(id\)/.test(panel)
  && /select\('moderation_status, moderation_flags'\)\.eq\('id', id\)/.test(panel));
ok('2. y lo dice en vez de «Publicada»', /if \(revision\) toast\(revision\);\s+else if \(conDialogo\) \{[^\n]*\}\s+else if \(!alas && data\.status === 'active' && !enVivo\) hechoBreve\('Publicada'\);/.test(panel)
  && /const conDialogo = [^;\n]*&& !revision && /.test(panel)); // el cuadro «Publicada» (C85), nunca en revisión

// 3
ok('3. el periodo de las cifras', (panel.match(/<h3 style="margin:6px 0 0">\$\{esc\(periodoCifras\(d, dia\)\)\}<\/h3>/g) || []).length === 2
  && !panel.includes('<h3 style="margin:6px 0 0">Últimos 14 días</h3>'));

// 4
ok('4. «Pausar mi plan» y «Dejar Klendar» al final', plan.includes("I18N.t('Pausar mi plan…')")
  && /id="plan-dejar"/.test(plan) && !plan.includes("bi('Más', 'More')"));

const nuevos = ['El fin pasa al día siguiente: {when}.', 'En revisión: la miramos pronto y sale en cuanto esté.', 'El {day}', 'Del {from} al {to}',
  'Pausar mi plan…', 'Dejar Klendar', 'Traspasarlo o eliminarlo'];
const en = leer('panel/i18n.js');
for (const k of nuevos) ok(`textos: «${k.slice(0, 30)}» en inglés`, en.includes(`${JSON.stringify(k)}:`));
for (const l of ['ca', 'gl', 'eu', 'fr', 'de', 'it']) {
  const dic = leer(`panel/i18n/${l}.js`);
  ok(`textos nuevos en ${l}`, nuevos.every((k) => dic.includes(`${JSON.stringify(k)}:`)));
}

console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
