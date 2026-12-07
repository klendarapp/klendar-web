// Arreglos de la revisión del 3-12, parte 1, grupo 3 (§4zzz-arreglos1): cerrar y el
// pie. Sin navegador ni red: lee los ficheros y prueba lo que se puede suelto.
//
//  1. A16. La ficha cuenta «Hoy no abro» (paused_until de hoy, sin «hasta nuevo
//     aviso») como un día cerrado en `data-cierres` («Cerrado · abre mañana…»).
//  2. C108. «Hoy no abro» en Hoy del panel; «Cerrar hasta nuevo aviso» ya no se
//     ofrece en «Dar de baja» (solo «Abrir de nuevo» para quien ya estaba así);
//     el aviso de «Pausar mi plan» con 30 días o más al guardar «Días cerrados»;
//     «Días cerrados» enlazado desde el horario. Con sus textos en los 8 idiomas.
//  3. El pie (el lema de functions/_lib/chrome.js), en los 8 idiomas, ya no dice
//     «canjea con un QR» (hay ofertas sin código) y nombra el código y «Voy».
//
//   node tools/arreglos1_cerrar_check.mjs
import { readFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const leer = (f) => readFileSync(new URL(f, raiz), 'utf8');
let fallos = 0;
const ok = (nombre, cond) => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}`);
  if (!cond) fallos++;
};

// 1
const views = leer('functions/_lib/views.js');
ok('1. la ficha pide paused_until y closed_indefinitely_at', /select=amenities[^`]*paused_until,closed_indefinitely_at/.test(views));
ok('1. «Hoy no abro» cuenta como un día cerrado', /const cerradoPorHoy = !local\.closed_indefinitely_at && !!local\.paused_until/.test(views)
  && /\.\.\.\(cerradoPorHoy \? \[\{ starts_on: KZ\.hoy\(tz\), ends_on: KZ\.hoy\(tz\) \}\] : \[\]\)/.test(views));

// 2
const panel = leer('panel/panel.js');
const ficha = leer('panel/ficha.js');
ok('2. «Hoy no abro» en Hoy', panel.includes("esc(I18N.t('Hoy no abro'))") && !panel.includes("esc(I18N.t('Cerrar por hoy'))"));
ok('2. «Cerrar hasta nuevo aviso» ya no se ofrece', !panel.includes('data-accion="cerrar"') && panel.includes('${s.closed_since ? `<div class="card"><h2>Cerrar hasta nuevo aviso</h2>'));
ok('2. «Dar de baja» ya no lo nombra', !ficha.includes("'Cerrar hasta nuevo aviso, cancelar"));
ok('2. aviso de «Pausar mi plan» con 30 días o más', /if \(dias >= 29 && !sinPago && await confirmDlg/.test(panel) && /sub\.plan_slug === 'free'/.test(panel));
ok('2. «Días cerrados» desde el horario', ficha.includes('<a href="/panel/cerrados">'));
const nuevos = ['Hoy no abro', 'Pausar mi plan', 'Cierras más de un mes. Si pausas tu plan, no pagas mientras, pero tu ficha deja de salir hasta que vuelvas.'];
const en = leer('panel/i18n.js');
for (const k of nuevos) ok(`2. «${k.slice(0, 30)}…» en inglés`, en.includes(`${JSON.stringify(k)}:`));
for (const l of ['ca', 'gl', 'eu', 'fr', 'de', 'it']) {
  const dic = leer(`panel/i18n/${l}.js`);
  ok(`2. los textos nuevos en ${l}`, nuevos.every((k) => dic.includes(`${JSON.stringify(k)}:`)));
}

// 3
const chrome = await import(new URL('functions/_lib/chrome.js', raiz));
const lemas = leer('functions/_lib/chrome.js').match(/lema: [^\n]+(\n\s+\+ [^\n]+)?/g) || [];
ok('3. un lema por idioma (8)', lemas.length === 8);
ok('3. ninguno dice «QR»', lemas.every((l) => !/QR/.test(l)));
const voy = ['«Voy»', '“I\\\'m going”', '«Hi vaig»', '«Vou»', '«Banoa»', '« J’y vais »', '„Bin dabei“', '«Ci vado»'];
ok('3. todos nombran «Voy» en su idioma', voy.every((v) => lemas.some((l) => l.includes(v))));
void chrome;
for (const f of ['index.html', 'cuenta.html', 'ca/index.html', 'en.html']) {
  let html = '';
  try { html = leer(f); } catch { continue; }
  ok(`3. ${f} ya lleva el pie nuevo`, !/canjea con un QR|bescanvia amb un QR|redeem with a QR code\./.test(html));
}

console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
