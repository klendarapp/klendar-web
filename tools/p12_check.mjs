// P12 de la lista única de arreglos (15-12): «Admin y denuncias», lo que
// toca la web (migraciones 20261299801900…1930 de la app).
//
//   A-26  Solo la persona propietaria añade y quita administradores, con
//         «Confirma que eres tú»; «Pasar la propiedad…»; respuestas de salud
//         con motivo (panel).
//   A-43  Denunciar con cuenta: «Contenido ilegal» con explicación y buena fe;
//         «Ya nos lo has denunciado».
//   A-104 Errores del cambio de correo con su texto.
//   A-105 Aviso de servicio / Novedad, ruta validada, por tandas y «Parar».
//   A-106 Ajustes con lo que había (`p_expected`), sin pisarse.
//   A-108 «Ya no está», lo que cuenta en contra, atajo a «Marcar cerrado».
//   A-109 Atrasadas: etiqueta y Urgente.
//   A-110 «Así estaba al denunciarlo».
//   A-168 Verificación y preguntas de salud con `p_expected`; «py».
//   A-169 «Pendiente de ti» con salud y «No vino»; filtros del registro;
//         ciudades con guion y lo que afecta apagarlas.
//   A-170 Textos de error, etiquetas de los buscadores, tipo de cuenta con motivo.
//   A-173 «Tus denuncias» en «Tu cuenta» (8 idiomas).
// Y que todo siga funcionando contra una base sin las migraciones (prod hasta
// que Iván las suba): firmas nuevas con su vuelta a la vieja.
//
// Sin Supabase ni navegador: el código y los diccionarios.
//
//   node tools/p12_check.mjs
import { readFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const lee = (p) => readFileSync(new URL(p, raiz), 'utf8');
let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};
const IDIOMAS = ['ca', 'gl', 'eu', 'fr', 'de', 'it'];
const enTodos = (frase, area) => {
  const faltan = [];
  const en = lee(area === 'panel' ? 'panel/i18n.js' : 'assets/cuenta/i18n.js');
  if (!en.includes(JSON.stringify(frase))) faltan.push('en');
  const dir = area === 'panel' ? 'panel/i18n' : 'assets/cuenta/i18n';
  for (const l of IDIOMAS) if (!lee(`${dir}/${l}.js`).includes(JSON.stringify(frase))) faltan.push(l);
  return faltan;
};

const admin = lee('admin/admin.js');
const bandeja = lee('admin/bandeja.js');
const crecer = lee('admin/crecer.js');
const festivos = lee('admin/festivos.js');
const panel = lee('panel/panel.js');
const cuenta = lee('assets/cuenta/cuenta.js');
const app = lee('assets/cuenta/app.js');
const adminEn = lee('admin/i18n.js');

// ── Administradores ─────────────────────────────────────────────────────────
ok('A-26: sin `is_owner` (base vieja) todo sigue como antes', admin.includes("const conDueno = list.some((a) => 'is_owner' in a);") && admin.includes('const soyDueno = !conDueno ||'));
ok('A-26: añadir solo la propietaria', admin.includes("${soyDueno ? '<button class=\"btn primary sm\" id=\"add\">Añadir administrador…</button>' : ''}"));
ok('A-26: añadir y quitar piden «Confirma que eres tú» con la base nueva', admin.includes('const identidad = () => (conDueno ? confirmaIdentidad() : Promise.resolve(true));')
  && (admin.match(/await identidad\(\)/g) || []).length === 2);
ok('A-26: «Pasar la propiedad…» con 2FA y contraseña', admin.includes("rpc('admin_transfer_ownership', { p_user_id: b.dataset.own })") && admin.includes('RPC_ERRORS.mfa_missing'));
ok('A-26: las RPC nuevas que escriben terminan aunque se cambie de pantalla', /transfer_ownership\|health_access\|broadcast_cancel/.test(admin));
ok('A-26: la cuenta suspendida que se quiere hacer admin no es «tu cuenta está suspendida»', admin.includes('/account_suspended(?!_target)/.test(msg)'));
ok('A-26: respuestas de salud con motivo en el panel', panel.includes("rpc('admin_health_access', { p_offer: offerId, p_reason: r.reason.trim() })") && panel.includes('respuestasP?.health_reason_required'));
for (const f of ['Ver las respuestas de salud (administración)…', 'Motivo (queda en el registro)', 'Escribe un motivo de 5 letras como mínimo.']) {
  const faltan = enTodos(f, 'panel');
  ok(`A-26: «${f}» en los 8 idiomas`, !faltan.length, faltan.join(', '));
}

// ── Errores con su texto ────────────────────────────────────────────────────
for (const k of ['already_suspended', 'already_no_reports', 'bad_days', 'claimant_suspended', 'already_owner', 'same_email', 'invalid_email', 'system_account', 'invalid_value', 'invalid_url',
  'owner_only', 'already_admin', 'account_suspended_target', 'mfa_missing', 'email_in_use', 'invalid_route', 'config_changed', 'min_above_latest', 'latest_below_min', 'already_decided',
  'still_published', 'category_cycle', 'invalid_city_id', 'too_long', 'city_required', 'already_done']) {
  ok(`A-170: RPC_ERRORS.${k}`, new RegExp(`\\b${k}: '`).test(admin));
}
ok('A-170: los buscadores sin etiqueta la tienen', !/<input id="q" class="grow" placeholder=/.test(admin));
ok('A-170: el icono de categoría con su inglés', admin.includes("'Icono (nombre de Material Symbols, como en la app: local_bar, restaurant…)'"));
ok('A-170: tipo de cuenta con motivo (y sin él en una base vieja)', admin.includes("p_type: r.type, p_reason: r.reason })") && admin.includes("await rpc('admin_set_user_type', { p_id: u.id, p_type: r.type });"));

// ── Notificaciones ──────────────────────────────────────────────────────────
// R2: la «Novedad» va solo a quien dio el permiso de las notificaciones (no basta el del correo).
ok('A-105: aviso de servicio o novedad', admin.includes('<option value="service">Aviso de servicio (a todos)</option><option value="news">Novedad (solo a quien acepta recibirlas por notificación)</option>'));
ok('A-105: una novedad no sale contra una base vieja (sin filtro de consentimiento)', admin.includes("if (kind !== 'service') throw new Error("));
ok('A-105: todas las notificaciones a mano pasan por enviaAviso', !/rpc\('admin_send_notification', \{ p_audience/.test(admin) && (admin.match(/enviaAviso\(/g) || []).length >= 4);
ok('A-105: la ruta, con la regla de la base', admin.includes("!/^\\/[A-Za-z0-9/_?=&.%:+,-]*$/.test(ruta) || ruta.includes('//')"));
ok('A-105: qué idioma recibe cada uno', admin.includes('francés, alemán o italiano; quien la tiene en español, catalán, gallego o euskera recibe el español'));
ok('A-105: los envíos por tandas se pueden parar', admin.includes("rpc('admin_broadcast_cancel', { p_id: b.dataset.parar })"));

// ── Ajustes y decisiones sin pisarse ────────────────────────────────────────
ok('A-106/A-168: `p_expected` con vuelta a la firma vieja', admin.includes('async function rpcEsperado(fn, args, esperado)') && admin.includes('SIN_ESPERADO.add(fn);'));
ok('A-106: los ajustes mandan su updated_at', admin.includes("rpcEsperado('admin_set_config', { p_key: key, p_value: value }, cfg[key]?.updated_at ?? null)"));
ok('A-168: verificar y rechazar con el estado que se veía', (admin.match(/rpcEsperado\('admin_set_verification'/g) || []).length === 2 && bandeja.includes("verification_status: b.verification_status || 'pending'"));
ok('A-168: preguntas de salud con `pending` y «ya decidida»', (bandeja.match(/rpcEsperado\('admin_review_health_question'/g) || []).length === 2 && bandeja.includes("res.error === 'already_decided'"));
ok('A-168: la ayuda de festivos dice «py»', !festivos.includes('python tool/') && festivos.includes('py tool/festivos_importar.py'));
ok('A-168: health_question_* con su nombre en el registro', admin.includes("health_question_approve: 'Pregunta de salud aprobada'") && admin.includes("health_question_reject: 'Pregunta de salud no aprobada'"));

// ── «Pendiente de ti», registro y ciudades ──────────────────────────────────
ok('A-169: «Pendiente de ti» suma salud y «No vino»', admin.includes('+ (ap.health_questions || 0) + (ap.no_show_reviews || 0)'));
ok('A-169: el registro filtra salud, ciudades y sanciones', ["['health', 'Datos de salud']", "['city', 'Ciudades y festivos']", "['sanction.suspension', 'Sanciones: suspensiones']", "['sanction.closure', 'Sanciones: cierres']"].every((x) => admin.includes(x)));
ok('A-103: la ficha editada dice qué campos (changes)', admin.includes("if (k === 'patch' || k === 'changes') return claves") && admin.includes("tax_id_changed: ['NIF cambiado', 'Tax ID changed']"));
ok('A-169: ids de ciudad con guion al escribirlos', crecer.includes('const crIdEscrito =') && crecer.includes("rpc('admin_activate_city', { p_id: crIdEscrito(r.id)"));
ok('A-169: apagar una ciudad cuenta sus negocios (sin la migración, sin cifras)', crecer.includes("rpc('admin_city_impact', { p_id: c.id })") && crecer.includes('+ cifras), {'));

// ── Denuncias ───────────────────────────────────────────────────────────────
ok('A-108: «Ya no está» en el admin y en la bandeja', admin.includes("itemMenu('data-dec=\"gone\"', 'Ya no está…')") && bandeja.includes("decideDenuncias(g.target_type, g.target_id, 'gone', g.open_count)"));
ok('A-108: «Ya no está» solo con la base nueva', admin.includes("const yaNoEstaDen = (g) => !!g?.nuevo &&") && admin.includes("g.nuevo = 'gravity' in g;") && admin.includes("nuevo: 'snapshot' in d"));
ok('A-108: solo «Manifiestamente infundadas» cuenta en contra', admin.includes('Manifiestamente infundadas (cuenta en contra de quien denunció)') && admin.includes('Cumple las normas (no cuenta en contra de quien denunció)'));
ok('A-108: «ya no estaba» y «retirada por quien denunció» con nombre', admin.includes("gone: 'ya no estaba', withdrawn: 'retirada por quien denunció'"));
ok('A-108: atajo a «Marcar el negocio como cerrado»', admin.includes('const porCerrado = tipo === \'business\''));
ok('A-109: etiqueta de atrasada y Urgente', admin.includes('const plazoDen = (g) =>') && admin.includes("case 'report_late': {"));
ok('A-110: «Así estaba al denunciarlo»', admin.includes("${d.changed && d.snapshot ?") && admin.includes('Así estaba al denunciarlo'));
for (const k of ['ya no estaba', 'retirada por quien denunció', 'más de 48 h', 'atrasada', 'editado después', 'Ya no está…']) {
  ok(`admin en inglés: «${k}»`, adminEn.includes(JSON.stringify(k)));
}

// ── Denunciar con cuenta y «Tus denuncias» ──────────────────────────────────
ok('A-43: «Contenido ilegal» con explicación y buena fe', cuenta.includes("if (ilegal() && det.length < 10)") && cuenta.includes("if (ilegal() && !el.fe.checked)"));
ok('A-43: `p_good_faith` con vuelta a la firma vieja', cuenta.includes("p_good_faith: ilegal() ? el.fe.checked : null") && cuenta.includes("await llamar('report_target', args);"));
ok('A-43: «Ya nos lo has denunciado»', cuenta.includes("if (clave === 'already_reported')"));
ok('A-173: «Tus denuncias» (pantalla, fila en Ajustes y aviso de la app)', cuenta.includes('RUTAS.denuncias = async () =>') && cuenta.includes("href: '/cuenta/denuncias'") && cuenta.includes("if (/^\\/my-reports/.test(r)) return '/cuenta/denuncias';"));
ok('A-173: retirar una denuncia', cuenta.includes("llamar('withdraw_my_report', { p_id: b.dataset.retira })"));
ok('A-173: su esqueleto', /\blista: \[[^\]]*'denuncias'/.test(app));
for (const f of ['Tus denuncias', 'Retirar la denuncia', 'Denuncia retirada', 'Ya no estaba en Klendar', 'Lo hemos revisado y sigue publicado', 'No has denunciado nada.',
  'Ya nos lo has denunciado y lo estamos revisando. Lo ves en «Tus denuncias».']) {
  const faltan = enTodos(f, 'cuenta');
  ok(`A-173: «${f}» en los 8 idiomas`, !faltan.length, faltan.join(', '));
}

console.log(fallos ? `\n${fallos} fallo(s)` : '\nP12: todo bien');
process.exit(fallos ? 1 : 0);
