// P02 «Alta, Edad 18 y acceso» (lista única de arreglos del 11-12, RUNBOOK
// de la app §4zzz-p02), la parte de la web:
//
//   A-07  Si `my_consents` falla, no se da paso salvo a una cuenta que este
//         navegador ya vio completa (`faltaConsentimiento`); el panel también
//         pide la fecha de nacimiento (`has_birth_date`) y no deja pasar sin
//         comprobar. El admin no guarda una fecha de menor: ofrece eliminar.
//   A-08  «Eliminar mi cuenta» en «Un último paso»; una fecha de menor borra
//         el alta a medias (`discard_unfinished_signup`).
//   A-13  «Cerrar sesión en todos» quita antes los móviles con huella
//         (`revoke_other_device_logins`); «Dispositivos con huella» en Ajustes.
//   A-14  Sin el interruptor `crash_consent`: siempre el texto nuevo.
//   A-39  «El del navegador» guarda el idioma que se ve; sin idioma en la
//         cuenta, se guarda el de la web al entrar.
//   A-175 El nombre sin «@» y con el tope de 40 contado por letras que se ven
//         (un emoji es una); una dirección desconocida de «Tu cuenta» lo dice;
//         «Mantener» un «No vino» con el porqué de una lista.
//   A-176 «Historial de permisos» en Ajustes.
//   A-186 Mensajes de los favoritos y regalo de cumpleaños apagados de serie
//         (`=== true`) y la pregunta una vez, con el primer favorito.
//
// Sin Supabase ni navegador: las funciones sueltas, con lo justo alrededor, y
// lo demás mirando el código.
//
//   node tools/p02_acceso_check.mjs
import { readFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const lee = (p) => readFileSync(new URL(p, raiz), 'utf8');
let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};

/** El bloque `{ … }` que empieza en `desde` (incluido). */
function bloque(src, desde) {
  let i = src.indexOf('{', desde);
  let nivel = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') nivel++;
    else if (src[i] === '}' && --nivel === 0) break;
  }
  return src.slice(desde, i + 1);
}
function funcionTexto(src, nombre) {
  const ini = src.search(new RegExp(`(async )?function ${nombre}\\(`));
  if (ini < 0) throw new Error(`no está ${nombre}`);
  return bloque(src, src.indexOf(')', ini) > 0 ? ini : ini);
}

const app = lee('assets/cuenta/app.js');
const cuenta = lee('assets/cuenta/cuenta.js');
const panel = lee('panel/panel.js');
const admin = lee('admin/admin.js');
const bandeja = lee('admin/bandeja.js');

// A-07 — faltaConsentimiento, con la base de mentira.
{
  const sinPasos = app.match(/const SIN_PASOS = (\{[^}]*\});/)[1];
  const cuerpo = funcionTexto(app, 'faltaConsentimiento');
  const crea = new Function('env', `
    const SIN_PASOS = ${sinPasos};
    // P04 · A-33: se vuelve a pedir pasado un minuto, y «Qué cambia» va en
    // el idioma de la pantalla.
    const CONSENTIMIENTO_MS = 60e3;
    const LANG = 'es';
    let CONSENTIMIENTO = { ...SIN_PASOS };
    const YO = env.yo;
    const llamar = env.llamar;
    const localStorage = env.ls;
    ${cuerpo}
    return { falta: faltaConsentimiento, estado: () => CONSENTIMIENTO };`);
  const ls = () => {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
  };
  const yo = { id: 'u1' };
  const falla = async () => { throw new Error('Failed to fetch'); };
  const completa = async () => ({ terms_accepted_at: '2026-12-01', terms_outdated: false, has_birth_date: true, has_display_name: true });

  let l = ls();
  let x = crea({ yo, llamar: falla, ls: l });
  ok('A-07: sin red y nunca vista completa → no pasa («No hemos podido comprobar tu cuenta»)', (await x.falta()) === true && x.estado().error === true);

  l = ls();
  x = crea({ yo, llamar: completa, ls: l });
  ok('A-07: completa → pasa y se recuerda en este navegador', (await x.falta()) === false && l.getItem('klendar_cuenta_completa') === 'u1');
  x = crea({ yo, llamar: falla, ls: l });
  ok('A-07: sin red, ya vista completa aquí → pasa (como antes)', (await x.falta()) === false);
  x = crea({ yo: { id: 'otra' }, llamar: falla, ls: l });
  ok('A-07: sin red, otra cuenta en el mismo navegador → no pasa', (await x.falta()) === true);

  x = crea({ yo, llamar: async () => ({ terms_accepted_at: '2026-12-01', terms_outdated: false, has_birth_date: false, has_display_name: true }), ls: ls() });
  ok('A-07: sin fecha de nacimiento → «Un último paso»', (await x.falta()) === true);

  x = crea({ yo, llamar: async () => ({ has_birth_date: false, account_created_at: new Date(Date.now() - 3 * 864e5).toISOString(), has_display_name: false }), ls: ls() });
  await x.falta();
  ok('A-175: una cuenta de más de un día es «antigua» («Ahora no» en «¿Cómo te llamas?»)', x.estado().antigua === true);
  x = crea({ yo, llamar: async () => ({ has_birth_date: false, has_display_name: false }), ls: ls() });
  await x.falta();
  ok('A-175: sin `account_created_at` (prod sin la migración) → como antes', x.estado().antigua === false);
}

// A-07 — el panel.
ok('A-07: el panel manda a «Un último paso» sin fecha de nacimiento', /c\.has_birth_date === false/.test(panel));
{
  const i = panel.indexOf("const c = await rpc('my_consents');");
  const trozo = panel.slice(i, i + 2000);
  ok('A-07: el panel, si `my_consents` falla, solo deja pasar a la cuenta ya vista completa',
    /catch \{[\s\S]*klendar_cuenta_completa[\s\S]*ultimo-paso/.test(trozo) && !/catch \{ \/\* sin red: no se bloquea \*\/ \}/.test(trozo));
}

// A-07 — el admin con una fecha de menor.
ok('A-07: el admin no guarda una fecha de menor y ofrece eliminar la cuenta',
  /minor_birth_date/.test(admin) && /a = 'delete';/.test(admin) && /let a = btn\.dataset\.a;/.test(admin));

// A-08 — «Un último paso».
{
  const i = cuenta.indexOf("RUTAS['ultimo-paso'] = async");
  const ruta = bloque(cuenta, i);
  ok('A-08: «Eliminar mi cuenta» también al crear la cuenta', /id="borrar"[\s\S]*borrarAlta\(ev\.currentTarget\)/.test(ruta));
  ok('A-08: el alta a medias se borra con discard_unfinished_signup y, si la base no la borra, «Confirma que eres tú»',
    /discard_unfinished_signup/.test(ruta) && /if \(r === false\) \{ await borrarEntera\(boton\); return; \}/.test(ruta));
  ok('A-08: una fecha de menor borra el alta sin pedir antes los términos',
    /edadDe\(escrita\) < 18\) \{\s*ocupado\(\$\('#seguir'\), menor\);/.test(ruta));
  ok('A-07: «No hemos podido comprobar tu cuenta» con «Reintentar» y «Cerrar sesión»',
    /CONSENTIMIENTO\.error/.test(ruta) && /No hemos podido comprobar tu cuenta/.test(ruta));
  ok('A-175: «Ahora no» en «¿Cómo te llamas?» para una cuenta de antes', /CONSENTIMIENTO\.alta && !CONSENTIMIENTO\.antigua/.test(ruta));
}

// A-13 — huella.
{
  const i = cuenta.indexOf("$('#salir-todo').addEventListener");
  const trozo = cuenta.slice(i, i + 1200);
  const a = trozo.indexOf('revoke_other_device_logins');
  const b = trozo.indexOf("signOut({ scope: 'global' })");
  ok('A-13: «Cerrar sesión en todos» quita los móviles con huella antes de cerrar', a > 0 && b > a);
  ok('A-13: «Dispositivos con huella» con «Quitar»', /my_device_logins/.test(cuenta) && /revoke_device_login_id/.test(cuenta));
}

// A-14 — sin el interruptor.
ok('A-14: sin `crash_consent` en la web', !/'crash_consent'/.test(app) && !/'crash_consent'/.test(cuenta));
ok('A-14: el texto nuevo en el alta y en Ajustes',
  /¿Nos ayudas a mejorar Klendar\? Estadísticas de uso e informes de errores \(opcional/.test(app)
  && /titulo: t\('¿Nos ayudas a mejorar Klendar\? Estadísticas de uso e informes de errores'\)/.test(cuenta));

// A-39 — idioma.
ok('A-39: «El del navegador» guarda el idioma que se ve (y marca `klendar_lang_auto`)',
  /guardar = klIdiomaElegido\(\) \|\| LANG;/.test(cuenta) && /klendar_lang_auto', '1'/.test(cuenta));
ok('A-39: al entrar sin idioma en la cuenta, se guarda el de la web',
  /if \(data && \(!l \|\| \(auto && l !== LANG\)\)\)/.test(app) && /update\(\{ locale: LANG \}\)/.test(app));
ok('A-39: elegir un idioma a mano quita «El del navegador»',
  /removeItem\('klendar_lang_auto'\)/.test(lee('assets/cabecera.js')) && /removeItem\('klendar_lang_auto'\)/.test(lee('assets/i18n.js')));

// A-175 — nombres.
{
  const ini = app.indexOf('function letrasDe(');
  const letras = new Function(`${bloque(app, ini)}; ${bloque(app, app.indexOf('function nombre40('))}; return { letrasDe, nombre40 };`)();
  const fam = '👨‍👩‍👧‍👦';
  ok('A-175: un emoji compuesto cuenta como una letra', letras.letrasDe(`Ana ${fam}`).length === 5);
  ok('A-175: cortar a 40 no parte un emoji', letras.nombre40(`${'a'.repeat(39)}${fam}xyz`) === `${'a'.repeat(39)}${fam}`);
  const vIni = app.indexOf('const VALIDA = {');
  const valida = new Function('t', 'isoDeFecha', 'hoyISO', 'edadDe', 'EN', 'CORREO_OK',
    `${bloque(app, ini)}; return ${bloque(app, vIni).replace(/^const VALIDA = /, '')};`)((s) => s, () => '', () => '', () => 0, false, /@/);
  ok('A-175: un «@» en el nombre lo dice', /no puede llevar «@»/.test(valida.nombre('ana@correo.es') || ''));
  ok('A-175: 40 letras con emojis valen', valida.nombre(`${fam.repeat(4)}${'b'.repeat(36)}`) === null);
  ok('A-175: más de 100 puntos de código, «demasiado largo»', /largo/.test(valida.nombre(fam.repeat(15)) || ''));
  ok('A-175: 41 letras no', /40/.test(valida.nombre('c'.repeat(41)) || ''));
  ok('A-175: los formularios de nombre usan VALIDA.nombre', (app.match(/VALIDA\.nombre/g) || []).length >= 1 && (cuenta.match(/VALIDA\.nombre/g) || []).length >= 2);
}
ok('A-175: una dirección de «Tu cuenta» que no existe lo dice', /Esa página de «Tu cuenta» no existe/.test(app));
ok('A-175: «Mantener» un «No vino» con el porqué de una lista (las frases que traduce la base)',
  ['El negocio confirma que no fuiste.', 'No hemos encontrado nada que muestre que fuiste.', 'La reserva no se anuló a tiempo.']
    .every((f) => bandeja.includes(`['${f}',`)));

// A-176 — historial.
ok('A-176: «Historial de permisos» con `my_consent_history`', /my_consent_history/.test(cuenta) && /hojaHistorial/.test(cuenta));

// A-186 — apagados de serie y la pregunta.
ok('A-186: mensajes de los negocios y regalo de cumpleaños apagados de serie',
  /prefs\.notify_business_messages === true/.test(cuenta) && /prefs\.notify_birthday === true/.test(cuenta)
  && !/notify_business_messages !== false|notify_birthday !== false/.test(cuenta));
ok('A-186: la pregunta, una vez, con el primer favorito (Favoritos, «Añadir a favoritos», cola y «Avísame»)',
  /answer_favorite_messages/.test(app) && /messages_ask !== true/.test(app)
  && (app.match(/preguntaMensajesFavoritos\(\)/g) || []).length >= 2
  && /preguntaMensajesFavoritos\(\)/.test(lee('assets/cuenta/cola.js')) && /preguntaMensajesFavoritos\(\)/.test(lee('assets/cuenta/listo.js')));

if (fallos) {
  console.log(`\n${fallos} comprobación(es) fallan.`);
  process.exit(1);
}
console.log('\nP02: todo bien.');
