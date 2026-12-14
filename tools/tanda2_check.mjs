// TANDA 2 de textos (11-12; RUNBOOK §4zzz-tanda2 de la app), lo que se puede
// mirar sin navegador ni base (menos de 1 s):
//
// - «Ya tengo entrada»: el PDF sube sin metadatos (`limpiaPdf`: «Autor»,
//   «Título»… y el XMP en blanco con la misma longitud; un PDF roto, sin
//   tocar), lo ya vaciado se puede quitar, el evento borrado se avisa y no
//   deja añadir más, y «Descargar mis datos» lleva enlaces firmados a los
//   ficheros de tus entradas.
//
//   node tools/tanda2_check.mjs
import { readFileSync } from 'node:fs';

let fallos = 0;
const ok = (c, m, extra = '') => { console.log(`${c ? 'ok' : 'MAL'}: ${m}${c || !extra ? '' : `\n    ${extra}`}`); if (!c) fallos++; };
const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// ── «Ya tengo entrada» ─────────────────────────────────────────────────────
const entrada = lee('assets/cuenta/entrada.js');
const a = entrada.indexOf('const PDF_CLAVES');
const b = entrada.indexOf('/** Lo que se dice si no se ha podido guardar');
ok(a > 0 && b > a, 'limpiaPdf está en entrada.js');
// eslint-disable-next-line no-new-func
const limpiaPdf = new Function(`${entrada.slice(a, b)}; return limpiaPdf;`)();
const latin = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const texto = (u) => String.fromCharCode(...u);
const pdf = '%PDF-1.4\n1 0 obj\n<< /Title (Entrada de Juan (P\\\\)) /Author <4A75616E> /Producer(X)'
  + ' /CreationDate (D:20261211) /Count 3 >>\nendobj\n2 0 obj << /Type /Metadata /Length 52 >> stream\n'
  + '<x:xmpmeta xmlns:x="adobe:ns:meta/">Juan Pérez</x:xmpmeta>\nendstream\n/TitleX (no se toca)\n%%EOF';
const limpio = texto(limpiaPdf(latin(pdf)));
ok(limpio.length === pdf.length, 'misma longitud (la tabla de posiciones sigue valiendo)');
ok(!/Juan|D:2026/.test(limpio), 'sin el nombre ni la fecha (Título, Autor en hex, Productor, XMP)', limpio);
ok(/\/Title \( +\) \/Author <(20)+> \/Producer\( \)/.test(limpio), 'las claves se quedan, vacías', limpio);
ok(limpio.includes('/TitleX (no se toca)') && limpio.includes('/Count 3') && limpio.startsWith('%PDF-1.4'), 'lo demás, igual');
const roto = '%PDF-1.4 << /Title (sin cerrar /Count 3 >> %%EOF';
ok(texto(limpiaPdf(latin(roto))) === roto, 'un PDF roto (paréntesis sin cerrar) no se toca');
ok(/if \(tipo === 'pdf'\) blob = new Blob\(\[limpiaPdf\(/.test(entrada), 'se limpia antes de subir');
ok(/x\.offer_gone === true/.test(entrada) && /!borrado && vivas\.length < 10/.test(entrada), 'evento borrado: aviso y sin añadir más');
ok(/id="entrada-quita-todo"/.test(entrada) && /mias\.map\(\(x\) => llamar\('remove_external_ticket'/.test(entrada), 'lo vaciado se puede quitar');
const cuenta = lee('assets/cuenta/cuenta.js');
ok(/async function enlacesDeEntradas\(datos\)/.test(cuenta) && /enlacesDeEntradas\(datos\)[,\]]/.test(cuenta)
  && /from\('external-tickets'\)\.createSignedUrls/.test(cuenta), '«Descargar mis datos» con enlaces firmados a tus entradas');


// ── Parte 3: la baja decidida por Klendar (P2B) ───────────────────────────
const admin = lee('admin/admin.js');
const panel = lee('panel/panel.js');
ok(/rpc\('admin_terminate_business'/.test(admin), 'admin: «Dar de baja» va por admin_terminate_business (30 días o art. 4.4)');
ok(!/rpc\('admin_delete_business'/.test(admin), 'admin: nunca el borrado en el acto de antes');
ok(/admin_cancel_business_termination/.test(admin), 'admin: la baja se puede deshacer');
ok(/s\.termination \? tarjetaBajaKlendar\(s\.termination\) : ''\}\s*\$\{tarjetaDescarga\(\)\}/.test(panel), 'panel: la baja, con el motivo y la fecha, justo encima de la descarga');


// ── Parte 4: sanciones con escala y fecha de fin ──────────────────────────
ok(/rpc\('admin_sanction_user'/.test(admin) && /rpc\('admin_lift_sanction'/.test(admin), 'admin: sancionar con fecha de fin y levantar');
ok(/admin_user_sanctions[^\n]*\.catch\(/.test(admin), 'admin: sin la migración (prod de antes), la ficha sale igual');
const cuentaJs = lee('assets/cuenta/cuenta.js');
ok((cuentaJs.match(/reports_blocked: '/g) || []).length === 2, '«Tu cuenta»: «sin denuncias» explicado (errores generales y de denuncias)');


// ── Parte 5: el asistente no reenvía salud ni lo grave ────────────────────
const asis = lee('assets/asistente.js');
ok(/history: turnos\.filter\(function \(x\) \{ var e = x\.r && x\.r\.state; return e !== 'advice' && e !== 'grave'; \}\)/.test(asis), 'asistente: sin los turnos de salud ni los graves en la historia');


// ── Parte 6: ningún menor se queda en auth.users ──────────────────────────
// Desde P02 (A-08) lo hace menor(): descarta() llama a discard_unfinished_signup
// y, si la base la borra, se cierra la sesión (si tiene negocio o equipo, lo dice).
ok(/if \(!pideFecha \|\| !\/too_young\/\.test\(e\.clave \|\| ''\)\) throw e;\s*await menor\(\);/.test(cuentaJs)
  && /const descarta = async \(\) => \{\s*try \{\s*const r = await llamar\('discard_unfinished_signup'/.test(cuentaJs)
  && /const menor = async \(\) => \{\s*const r = await descarta\(\);\s*if \(r === false\) \{[^\n]*return; \}\s*await sb\.auth\.signOut/.test(cuentaJs),
  'alta con Google o Apple de un menor: se borra la cuenta a medias y se cierra la sesión');


// ── Parte 8: encargos, el correo solo de quien vio la línea ───────────────
const encargos = lee('assets/cuenta/encargos.js');
ok(/const vioLinea = !!\(contacto && contacto\.enabled\);/.test(encargos) && /llamar\('place_preorder_shown', \{ \.\.\.args, p_contact_shown: true \}\)/.test(encargos),
  'encargo: si se vio «X verá tu correo», se dice a la base');
ok(/PGRST202\|place_preorder_shown/.test(encargos), 'encargo: contra una base sin la función, el de siempre');


// ── Parte 9: «Qué cambia» al pedir aceptar otra vez (preparado, apagado) ──
const appJs = lee('assets/cuenta/app.js');
const cuentaJs2 = lee('assets/cuenta/cuenta.js');
// Desde P04 (A-34) antes va el resumen en el idioma de la pantalla (terms_changes_all).
ok(/cambios: (enSuIdioma \|\| )?\(typeof c\.terms_changes === 'string' && c\.terms_changes\.trim\(\)\) \|\| null,/.test(appJs), 'términos: el resumen de la base (sin él, null)');
ok(/\$\{CONSENTIMIENTO\.cambios \? `<h2>\$\{esc\(t\('Qué cambia'\)\)\}<\/h2><p>\$\{esc\(CONSENTIMIENTO\.cambios\)\}<\/p>` : ''\}/.test(cuentaJs2), 'términos: «Qué cambia», escapado, solo si viene');

console.log(fallos ? `\n${fallos} MAL` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
