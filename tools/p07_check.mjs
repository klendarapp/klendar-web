// P07 de la lista única de arreglos (14-12): «Equipo, alta del negocio y
// traspaso», lo que toca la web (migraciones 20261299800900… de la app).
//
//   A-83  A encargado solo invita o sube el propietario (panel).
//   A-84  «Volver a invitar» reenvía de verdad (10 minutos, 3 veces); la
//         invitación cancelada se dice en «Tu cuenta».
//   A-85  «QR abiertos ahora» y quitar a alguien dice que se cierra su «Dar
//         en el momento»; un código de tu negocio tras salir: «Ya no estás».
//   A-161 Durante la baja nadie entra al equipo («Tu cuenta»).
//   A-162 «¿Quién puede qué?» igual que el aviso al cambiar de papel; cambiar
//         el papel se confirma (C112).
//   A-31  El traspaso: baja en marcha, suspendido, «Ir a Equipo» (C115).
//   A-97  La descarga dice lo que lleva (nombres sí, correos y teléfonos no).
//   A-98  «¿Es tu negocio?» al dar de alta; reclamar con propietario: 7 días.
//   A-100 «Sitio sensible» en la ficha y en el admin (con lo que cambia).
//   Edad 18 Entrar en un equipo o ser RRPP: 18 años y la fecha (adult_required).
//
// Sin Supabase ni navegador: el código y los diccionarios.
//
//   node tools/p07_check.mjs
import { readFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const lee = (p) => readFileSync(new URL(p, raiz), 'utf8');
let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};
const IDIOMAS = ['ca', 'gl', 'eu', 'fr', 'de', 'it'];
const enTodos = (frase, area = 'panel') => {
  const faltan = [];
  const en = lee(area === 'panel' ? 'panel/i18n.js' : 'assets/cuenta/i18n.js');
  if (!en.includes(JSON.stringify(frase)) && !en.includes(`'${frase}'`)) faltan.push('en');
  const dir = area === 'panel' ? 'panel/i18n' : 'assets/cuenta/i18n';
  for (const l of IDIOMAS) if (!lee(`${dir}/${l}.js`).includes(JSON.stringify(frase))) faltan.push(l);
  return faltan;
};

const panel = lee('panel/panel.js');
const ficha = lee('panel/ficha.js');
const cuenta = lee('assets/cuenta/cuenta.js');
const admin = lee('admin/admin.js');

// ── Equipo (panel) ──────────────────────────────────────────────────────────
ok('A-83: «Encargado» en el desplegable solo para el propietario',
  panel.includes("esPropietario ? '<option value=\"manager\">Encargado</option>' : ''"));
ok('A-83: «Hacer encargado» solo para el propietario', panel.includes('${esPropietario ? `<button class="btn sm ghost" data-role='));
ok('A-84: «Volver a invitar» en las pendientes', panel.includes('data-reinvita="') && panel.includes("$$('[data-reinvita]', v)"));
ok('A-84: dice si es pronto, el tope, reenviada o solo en la app',
  ['res.too_soon', 'res.resend_limit', 'res.resent', 'res.email_held'].every((x) => panel.includes(x)));
ok('A-85: «QR abiertos ahora» con caída a [] (base sin P07)',
  panel.includes("rpc('business_open_spot_sessions', { p_business: BIZ.id }).catch(() => [])"));
ok('A-85: se cierran con spot_give_end', panel.includes("rpc('spot_give_end', { p_session: b.dataset.cierraQr })"));
ok('A-85: quitar dice lo de «Dar en el momento»',
  panel.includes("I18N.t('Si tiene abierto «Dar en el momento», se cierra. Lo que ya validó o dio sigue en tus cifras.')"));
ok('A-85: un código de tu negocio tras salir: «Ya no estás en el equipo»',
  panel.includes("'Ya no estás en el equipo de este negocio: pide que te vuelvan a invitar.'"));
ok('A-162: «¿Quién puede qué?» con «algo del momento»', panel.includes('da «algo del momento» e invita o quita empleados.'));
ok('A-162 (C112): cambiar el papel se confirma',
  panel.includes("I18N.t('¿Hacer encargado a {name}?')") && panel.includes("I18N.t('¿Hacer empleado a {name}?')"));
ok('errores nuevos', ['owner_only:', 'managers_only:', 'session_closed:', 'owner_suspended:'].every((x) => panel.includes(x)));
ok('A-31 (C115): sin equipo, «Ir a Equipo»', panel.includes("{ submit: I18N.t('Ir a Equipo') })) go('/panel/equipo')"));
ok('A-97: la descarga dice que no lleva correos ni teléfonos',
  panel.includes('Incluye los nombres de clientes que ya ves en el panel, pero no sus correos ni teléfonos.')
  && !panel.includes('las tarjetas de sellos (sin datos de los clientes)'));

// ── Ficha y alta ────────────────────────────────────────────────────────────
ok('A-100: «sitio sensible» en «Lo básico», con caída (base sin P07)',
  /rpc\('business_sensitive_info', \{ p_business: BIZ\.id \}\)\.then\([^]*?, \(\) => null\)/.test(ficha));
ok('A-98: «¿Es tu negocio?» al dejar «Dónde está», con caída a []',
  ficha.includes('if (!A.sin_local && !(await sigueSinParecidos(A))) return;')
  && /rpc\('business_signup_similar', [^]*?\.catch\(\(\) => \[\]\)/.test(ficha));
ok('A-98: «Es el mío» lleva a reclamar', ficha.includes('href="/cuenta/reclamar/${encodeURIComponent(b.id)}'));

// ── Tu cuenta ───────────────────────────────────────────────────────────────
ok('A-84/A-161: invitación cancelada o negocio de baja',
  cuenta.includes("not_found: t('Esta invitación ya no está") && cuenta.includes("business_leaving: t('Este negocio deja Klendar pronto"));
ok('A-31: traspaso con quien lo ofreció suspendido', cuenta.includes("owner_suspended: t('Quien te lo ofreció tiene la cuenta suspendida"));
// Edad 18 (20261299800991): equipo y RRPP piden 18 y la fecha, con su texto.
ok('Edad 18: entrar en un equipo sin 18 o sin fecha, dicho', cuenta.includes("adult_required: t('Para entrar hace falta tener 18 años"));
ok('Edad 18: ser RRPP sin 18 o sin fecha, dicho', lee('assets/cuenta/rrpp.js').includes("adult_required: t('Para entrar hace falta tener 18 años"));
ok('A-98: reclamar con propietario: 7 días', cuenta.includes('hayCodigo?.owner_notified'));
ok('A-162: lo que podrá hacer, como la app', cuenta.includes("t('Podrás validar códigos y bonos, dar sellos y llevar la cola, los encargos y la puerta.')"));

// ── Admin ───────────────────────────────────────────────────────────────────
ok('A-100: casilla «Sitio sensible» solo si la base la tiene', admin.includes("const conSensible = cats.some((c) => 'sensitive' in c);"));
ok('A-100: antes de cambiarla, cuántos negocios cambian',
  admin.includes("rpc('admin_category_sensitive_impact'") && admin.includes('p.confirm_sensitive = true;'));
ok('A-98: aprobar antes de 7 días, dicho', admin.includes('owner_notice_pending:'));

// ── Ayuda y diccionarios ────────────────────────────────────────────────────
// P15: «e invita o quita empleados», como «¿Quién puede qué?» del panel.
ok('Ayuda «¿Puede mi equipo validar códigos?» con «algo del momento»', lee('ayuda.py').includes('da «algo del momento» e invita'));
const nuevas = JSON.parse(lee('tools/p07_textos.json'));
for (const f of nuevas.panel) {
  const faltan = enTodos(f);
  ok(`panel en 8 idiomas: «${f.slice(0, 50)}…»`, !faltan.length, faltan.join(', '));
}
for (const f of nuevas.cuenta) {
  const faltan = enTodos(f, 'cuenta');
  ok(`«Tu cuenta» en 8 idiomas: «${f.slice(0, 50)}…»`, !faltan.length, faltan.join(', '));
}

console.log(fallos ? `\n${fallos} fallo(s)` : '\nP07 web: todo bien');
process.exit(fallos ? 1 : 0);
