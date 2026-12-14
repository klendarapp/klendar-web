// P03 de la lista única de arreglos (14-12): «Sanciones», lo que toca la web
// (migraciones 20261299801300… de la app).
//
//   A-11  El admin sanciona con un motivo de la lista (y nota), sin el
//         «Suspender…» que en realidad cerraba la cuenta; sin la migración,
//         como antes (motivo escrito y la función de 4 argumentos).
//   A-27  «Tu cuenta»: el error de cuenta suspendida o «sin denuncias» con
//         su fecha (la base la manda en `details`), y «Cuenta cerrada».
//   A-28  El aviso previo: el admin traduce `warning_required`.
//   A-29  «Anular (fue un error)…» en el admin; la franja de «Tu cuenta»
//         (`my_sanctions`) con hasta cuándo, el motivo y «Pedir revisión».
//   A-30  El panel: «Pausado por Klendar hasta el…» (`business_klendar_notice`
//         con `paused`) en vez de «Cerrado hasta nuevo aviso».
//
// Sin Supabase ni navegador: el código y los diccionarios, con lo justo.
//
//   node tools/p03_check.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const raiz = new URL('..', import.meta.url);
const lee = (p) => readFileSync(new URL(p, raiz), 'utf8');
let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};
const IDIOMAS = ['ca', 'gl', 'eu', 'fr', 'de', 'it'];
const enTodos = (frase, area) => {
  const dir = area === 'cuenta' ? 'assets/cuenta' : 'panel';
  const faltan = [];
  if (!lee(`${dir}/i18n.js`).includes(JSON.stringify(frase))) faltan.push('en');
  for (const l of IDIOMAS) if (!lee(`${dir}/i18n/${l}.js`).includes(JSON.stringify(frase))) faltan.push(l);
  return faltan;
};

const admin = lee('admin/admin.js');
const app = lee('assets/cuenta/app.js');
const correo = lee('assets/cuenta/correo.js');
const panel = lee('panel/panel.js');

// ── Admin ─────────────────────────────────────────────────────────────────
ok('A-11 · sin «Suspender…» cuando hay sanciones (cerraba la cuenta)',
  /sanciones \? '' : '<button class="btn bad ghost" data-a="ban">Suspender…<\/button>'/.test(admin));
ok('A-11 · motivo de la lista y nota con P03; sin ella, el motivo escrito',
  /name: 'code'.*MOTIVOS_SANCION/s.test(admin) && /p_reason_code: r\.code/.test(admin)
  && /: \{ p_user: u\.id, p_kind: r\.kind, p_reason: r\.reason, p_days: dias \}/.test(admin));
ok('A-11 · se detecta P03 por `has_live_warning`', /'has_live_warning' in sanciones/.test(admin));
const motivos = [...admin.matchAll(/\['([a-z_]+)', '[^']+', '[^']+'\],/g)].map((m) => m[1]);
ok('A-11 · los 10 motivos que se pueden elegir', ['offensive', 'harassment', 'illegal_content', 'fraud', 'fake_reviews',
  'false_closed', 'spam', 'impersonation', 'unfounded_reports', 'other'].every((k) => motivos.includes(k)), motivos.join(','));
ok('A-28 · `warning_required` en cristiano (y en inglés)', /warning_required: 'Antes hace falta un aviso de menos de 12 meses/.test(admin)
  && lee('admin/i18n.js').includes('A warning in the last 12 months is needed first.'));
ok('A-29 · «Anular (fue un error)…» llama a admin_annul_sanction', /data-a="anularsancion"/.test(admin)
  && /rpc\('admin_annul_sanction', \{ p_id: btn\.dataset\.id, p_note:/.test(admin));
ok('A-29 · «Quitar…» también en la suspensión (avisa y deja los negocios a tu decisión)',
  /data-a="liftsancion" data-kind=/.test(admin) && /Sus negocios siguen en pausa: decide abajo si los reabres\./.test(admin));

// ── «Tu cuenta» ───────────────────────────────────────────────────────────
// sancionConFecha de verdad, con un `t` y un `fecha` de mentira.
const ini = app.indexOf('function sancionCuando(');
const fin = app.indexOf('/** El mismo patrón de correo que la app');
const ctx = { t: (s) => s, fecha: (iso, o) => (o.hour ? '20:30' : '21 de diciembre de 2026') };
vm.createContext(ctx);
vm.runInContext(`${app.slice(ini, fin)}; this.f = sancionConFecha;`, ctx);
ok('A-27 · suspendida hasta una fecha y hora',
  ctx.f('account_suspended', '2026-12-21T19:30:00Z') === 'Tu cuenta está suspendida hasta el 21 de diciembre de 2026 a las 20:30: hasta entonces no puedes reservar, canjear, publicar, reseñar ni denunciar. Lo que ya tenías reservado sigue en pie.',
  ctx.f('account_suspended', '2026-12-21T19:30:00Z'));
ok('A-27 · cerrada', /^Tu cuenta está cerrada:/.test(ctx.f('account_suspended', 'ban') || ''));
ok('A-27 · sin fecha (base sin P03), el texto de siempre', ctx.f('account_suspended', '') === null && ctx.f('account_suspended', null) === null);
ok('A-28 · «sin denuncias desde tu cuenta» con la fecha', /^No tramitamos denuncias desde tu cuenta hasta el 21 de diciembre de 2026 a las 20:30\./.test(ctx.f('reports_blocked', '2026-12-21T19:30:00Z') || ''));
ok('A-27 · `llamar` usa la fecha antes que el texto de siempre',
  app.indexOf('sancionConFecha(res.error.message, res.error.details)') > 0
  && app.indexOf('sancionConFecha(res.error.message, res.error.details)') < app.indexOf("if (res.error) throw falla(res.error.message"));
ok('A-29 · la franja: `my_sanctions`, sin nada si falla', /llamar\('my_sanctions', \{\}\); \} catch \{ return; \}/.test(correo)
  && /<div id="aviso-sancion"><\/div>/.test(app) && /sancionAvisoPortada\(\$\('#aviso-sancion'\)\)/.test(app));
ok('A-29 · «Pedir revisión» a info@klendar.app', /mailto:info@klendar\.app\?subject=\$\{asunto\}/.test(correo));
for (const frase of [
  'Cuenta suspendida hasta el {fecha} a las {hora}', 'Cuenta cerrada', 'Sin denuncias desde tu cuenta hasta el {fecha} a las {hora}',
  'Motivo: {motivo}', 'Pedir revisión',
  'Puedes pedir que lo revise una persona en 6 meses en info@klendar.app; también puedes acudir a los tribunales.',
  'Tu cuenta está suspendida hasta el {fecha} a las {hora}: hasta entonces no puedes reservar, canjear, publicar, reseñar ni denunciar. Lo que ya tenías reservado sigue en pie.',
  'Spam o mensajes para molestar', 'Sanción de una cuenta anterior con este correo',
]) {
  const faltan = enTodos(frase, 'cuenta');
  ok(`en los 8 idiomas: «${frase.slice(0, 50)}»`, !faltan.length, faltan.join(','));
}

// ── Panel ─────────────────────────────────────────────────────────────────
ok('A-30 · el panel acepta `paused` (con fecha) de business_klendar_notice',
  /n\.kind === 'paused' && n\.until/.test(panel) && /I18N\.t\('Pausado por Klendar hasta el \{fecha\}'\)/.test(panel));
ok('A-30 · en pausa no ofrece «Ver la baja y descargar los datos»', /n\.is_owner && \(n\.kind === 'leaving' \|\| n\.kind === 'suspended'\)/.test(panel));
for (const frase of ['Pausado por Klendar hasta el {fecha}',
  'Klendar ha pausado el negocio por una suspensión de la cuenta del propietario. Mientras tanto no se ve; ese día vuelve a verse solo.']) {
  const faltan = enTodos(frase, 'panel');
  ok(`en los 8 idiomas: «${frase.slice(0, 50)}»`, !faltan.length, faltan.join(','));
}

console.log(fallos ? `\n${fallos} fallo(s).` : '\nP03: todo bien.');
process.exit(fallos ? 1 : 0);
