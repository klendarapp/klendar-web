// P06 de la lista única de arreglos (14-12): «Baja de negocio, desactivar y
// cobro», lo que toca la web (migraciones 20261299800800… de la app).
//
//   A-15/A-24  Con preaviso, el negocio sigue a la vista y funcionando 30
//         días; desde el aviso no se cobra y se devuelve lo no usado. El
//         panel lo dice (Hoy, Publicar y «Dar de baja el negocio») y, con
//         la baja, no ofrece cancelar la suscripción.
//   A-16  Desactivar pide motivo (admin) y el panel avisa con él; sin la
//         migración, como antes.
//   A-32  Activar o reabrir dice lo que lo sigue ocultando; con la baja
//         viva, no se activa.
//   A-90  Pausar el plan pregunta antes por los eventos y encargos de esos días.
//   A-101 Cancelar la suscripción dice que después deja de verse.
//   A-102 Fuera «Cerrar hasta nuevo aviso» (acción muerta); eliminar remite
//         a pausar el plan.
//   A-164 La web oficial de una entidad es opcional; «Dar de baja el
//         negocio» es el único nombre; «Días cerrados» remite a pausar.
//
// Sin Supabase ni navegador: el código y los diccionarios, con lo justo.
//
//   node tools/p06_check.mjs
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
  if (!lee(`${area}/i18n.js`).includes(JSON.stringify(frase))) faltan.push('en');
  for (const l of IDIOMAS) if (!lee(`${area}/i18n/${l}.js`).includes(JSON.stringify(frase))) faltan.push(l);
  return faltan;
};

const panel = lee('panel/panel.js');
const plan = lee('panel/plan.js');
const entidades = lee('panel/entidades.js');
const admin = lee('admin/admin.js');

// ── A-15 / A-24 / A-16 · el aviso de Klendar en el panel ────────────────────
{
  ok('aviso: `business_klendar_notice` con caída a null (web contra una base sin la migración)',
    /rpc\('business_klendar_notice', \{ p_business: BIZ\.id \}\)\s*\.then\([^]*?, \(\) => null\)/.test(panel));
  ok('Hoy: el aviso de Klendar va antes que el resto (tras «cerrado de verdad»)',
    /cerradoDeVerdad \? avisoCerrado\(\)\s*: klendar \? avisoKlendar\(klendar\)/.test(panel));
  ok('Publicar: suspendido o desactivado, sin crear', /const oculto = !!klendar && klendar\.kind !== 'leaving';/.test(panel)
    && panel.includes("${oculto || rechazado ? '' : crear}"));
  ok('la tarjeta de la baja distingue preaviso (a la vista) y grave',
    panel.includes("I18N.t('Sigue viéndose y funcionando hasta el {fecha}, cuando se eliminará.')")
    && panel.includes("t.cause === 'grave'"));
  ok('con la baja no se ofrece cancelar la suscripción', /\$\{s\.termination \? ''/.test(panel));
  ok('errores nuevos', /business_inactive: '/.test(panel) && /business_leaving: '/.test(panel));
}

// ── A-101 / A-102 ───────────────────────────────────────────────────────────
{
  ok('A-102. fuera la acción muerta «cerrar()» de la baja', !/async cerrar\(\) \{\s*const vivas = s\.live_reservations/.test(panel));
  ok('A-102. eliminar remite a «Tu plan» (pausar)', panel.includes('href="/panel/plan">${esc(I18N.t(\'Ir a «Tu plan»\'))}'));
  ok('A-101. cancelar dice que después deja de verse',
    panel.includes('tu negocio dejará de verse (no se borra nada) hasta que vuelvas a pagar'));
  ok('lo pagado no se devuelve al eliminar', panel.includes('Al eliminar el negocio no se devuelve lo pagado.'));
}

// ── A-90 · pausar pregunta por los eventos y encargos ───────────────────────
ok('A-90. pausar el plan pregunta antes (avisaEventosDelCierre hasta la vuelta)',
  /avisaEventosDelCierre\(\{ p_until: vuelta \}\);\s*await espera\(pausar/.test(plan));

// ── A-164 ───────────────────────────────────────────────────────────────────
ok('C118. la web oficial de la entidad, opcional', entidades.includes('Web oficial (si tiene)')
  && !/name="ent_website"[^>]*required/.test(entidades)
  && entidades.includes("!String(d.website || '').trim() || entWebOk(d.website)"));
ok('L17. «Dar de baja el negocio» en «Tu plan» (no «Dejar Klendar»)', !plan.includes("I18N.t('Dejar Klendar')"));
ok('C111. «Días cerrados»: más de tres meses, pausar el plan',
  panel.includes("too_long: 'Como mucho tres meses seguidos. Para parar más tiempo, pausa tu plan.'"));

// ── Admin ───────────────────────────────────────────────────────────────────
ok('A-16. desactivar con motivo y, sin la migración, como antes',
  admin.includes("rpc('admin_set_business_active', { p_id: b.id, p_active: false, p_reason: r.reason })")
  && /PGRST202\|schema cache/.test(admin));
ok('A-32. activar y reabrir avisan de lo que lo sigue ocultando',
  admin.includes("rpc('admin_business_holds', { p_id: id }).catch(() => null)") && admin.includes('retenido?.takedown'));
ok('A-32. con la baja viva no se ofrece «Activar»', admin.includes("baja && !b.is_active ? '' : itemMenu('data-a=\"active\"'"));
ok('A-15. el aviso de la baja dice que con preaviso sigue a la vista',
  admin.includes('Con preaviso: sigue a la vista y funcionando 30 días'));

// ── Los 8 idiomas ───────────────────────────────────────────────────────────
for (const f of [
  'Sigue viéndose y funcionando hasta el {fecha}, cuando se eliminará.',
  'Este negocio deja Klendar el {fecha}',
  'Klendar ha suspendido este negocio',
  'Klendar ha desactivado este negocio',
  'Pedir que lo revisemos',
  '¿Solo quieres parar un tiempo? Pausa tu plan: no pagas y vuelves cuando quieras.',
  'Web oficial (si tiene)',
  'Como mucho tres meses seguidos. Para parar más tiempo, pausa tu plan.',
]) {
  const faltan = enTodos(f);
  ok(`en los 8 idiomas: «${f.slice(0, 40)}…»`, !faltan.length, faltan.join(', '));
}

console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
