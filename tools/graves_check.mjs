// Los GRAVES de la revisión de casos del 11-12 que tocan la web (las
// migraciones 20261299800200… de la app):
//
//   G4-G1  El propietario de un negocio no se cambia con el desplegable del
//          admin: «Cambiar propietario…» con motivo, confirmación, «Confirma
//          que eres tú» y aviso a los dos; sin la migración, no se cambia nada
//          y se dice qué falta.
//   G4-G2  «Retirar» oculta 6 meses: el filtro «Retirado · en plazo de
//          revisión», «Ha pedido revisión…», «Volver a publicar…» y
//          «Mantener retirado…» (con nota), y sin la migración, qué falta;
//          el panel enseña «Retirada por Klendar» en una novedad retirada.
//   G1-G2  «Destacada» ya no dice que el negocio ha pagado: Klendar la
//          destaca sin cobrar (es, en y los 6 diccionarios), y sigue «Hoy
//          nadie paga por salir antes».
//   G2-G4  La Ayuda «no-fui» dice que «No vino» solo cuenta con plaza
//          guardada y si el negocio validó a alguien (8 idiomas, web y app).
//
// Sin Supabase ni navegador: las funciones sueltas, con lo justo alrededor.
//
//   node tools/graves_check.mjs
import { readFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const lee = (p) => readFileSync(new URL(p, raiz), 'utf8');
let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};

/** `function nombre(…) { … }` (o `async function`) de un fichero, suelta. */
function funcion(src, nombre, previo = '', extra = '') {
  const ini = src.search(new RegExp(`(async )?function ${nombre}\\(`));
  if (ini < 0) throw new Error(`no está ${nombre}`);
  let i = src.indexOf('{', src.indexOf(')', ini));
  let nivel = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') nivel++;
    else if (src[i] === '}' && --nivel === 0) break;
  }
  return new Function(`${previo}${src.slice(ini, i + 1)}; ${extra} return ${nombre};`)();
}

const admin = lee('admin/admin.js');
const i18nAdmin = lee('admin/i18n.js');

// ── G4-G1 · Cambiar el propietario ─────────────────────────────────────────
{
  ok('G4-G1. el desplegable del equipo ya no ofrece «propietario»',
    /\['manager', 'staff'\]\.map\(\(r\) => `<option/.test(admin) && !/\['owner', 'manager', 'staff'\]\.map/.test(admin));
  ok('G4-G1. «Añadir persona…» tampoco', !/\['owner', 'Propietario'\]/.test(admin));
  ok('G4-G1. hay un botón «Cambiar propietario…»', /data-a="owner"/.test(admin) && /Cambiar propietario…/.test(admin));
  ok('G4-G1. los errores nuevos tienen texto (y en inglés)',
    /owner_change_separate: '/.test(admin) && /already_owner: '/.test(admin)
    && i18nAdmin.includes('"Esa persona ya es la propietaria."'));

  const prueba = async ({ modal, confirma = true, identidad = true, rpcFalla = null }) => {
    const pasos = [];
    globalThis.__G = {
      pasos,
      modal: async (o) => { pasos.push(['modal', o.title]); return modal; },
      confirmDlg: async (t, txt) => { pasos.push(['confirmar', txt]); return confirma; },
      confirmaIdentidad: async () => { pasos.push(['identidad']); return identidad; },
      rpc: async (fn, args) => {
        pasos.push(['rpc', fn, args]);
        if (fn === 'admin_users') return { rows: [{ id: 'u-otro', email: 'otra@example.com', display_name: 'Otra' }] };
        if (fn === 'admin_change_business_owner' && rpcFalla) throw rpcFalla;
        return { ok: true };
      },
      toast: (m) => pasos.push(['toast', m]),
      route: () => pasos.push(['route']),
    };
    const f = funcion(admin, 'cambiarPropietario',
      'const G = globalThis.__G; const modal = G.modal, confirmDlg = G.confirmDlg, confirmaIdentidad = G.confirmaIdentidad, rpc = G.rpc, toast = G.toast, route = G.route;'
      + 'const I18N = { lang: "es" }; const esc = (s) => String(s); const LABELS = { manager: "encargado", staff: "empleado" };'
      + 'const RPC_ERRORS = { user_not_found: "No existe ningún usuario con ese email." };');
    const b = { id: 'b1', name: 'Bar Sonda', owner_email: 'dueno@example.com' };
    const d = { members: [{ user_id: 'u-owner', role: 'owner', email: 'dueno@example.com' }, { user_id: 'u-staff', role: 'staff', display_name: 'Jorge', email: 'jorge@example.com' }] };
    let error = null;
    try { await f(b, d); } catch (e) { error = e.message; }
    return { pasos, error };
  };

  const bien = await prueba({ modal: { member: 'u-staff', email: '', reason: 'Venta del local con escritura', keep: true } });
  const llamada = bien.pasos.find((p) => p[0] === 'rpc' && p[1] === 'admin_change_business_owner');
  const orden = bien.pasos.map((p) => p[0]);
  ok('G4-G1. con todo: confirmar → «Confirma que eres tú» → la RPC con el motivo',
    llamada && llamada[2].p_user === 'u-staff' && llamada[2].p_reason === 'Venta del local con escritura' && llamada[2].p_keep_previous === true
    && orden.indexOf('confirmar') < orden.indexOf('identidad') && orden.indexOf('identidad') < orden.indexOf('rpc'), JSON.stringify(bien.pasos));
  const conf = bien.pasos.find((p) => p[0] === 'confirmar');
  ok('G4-G1. la confirmación dice quién, a quién y que se avisa a los dos',
    conf && /Jorge/.test(conf[1]) && /dueno@example\.com/.test(conf[1]) && /avisa a los dos/.test(conf[1]), conf && conf[1]);
  const otraCuenta = await prueba({ modal: { member: '', email: 'OTRA@example.com', reason: 'Petición por escrito del dueño', keep: false } });
  const ll2 = otraCuenta.pasos.find((p) => p[0] === 'rpc' && p[1] === 'admin_change_business_owner');
  ok('G4-G1. también a otra cuenta por su correo, sin dejar al anterior', ll2 && ll2[2].p_user === 'u-otro' && ll2[2].p_keep_previous === false,
    JSON.stringify(otraCuenta.pasos));
  const sinMotivo = await prueba({ modal: { member: 'u-staff', reason: ' ', keep: true } });
  ok('G4-G1. sin motivo, no llama a nada', sinMotivo.error && !sinMotivo.pasos.some((p) => p[0] === 'rpc'), sinMotivo.error);
  const noConfirma = await prueba({ modal: { member: 'u-staff', reason: 'Venta del local', keep: true }, confirma: false });
  ok('G4-G1. si no confirma, nada', !noConfirma.pasos.some((p) => p[0] === 'rpc' || p[0] === 'identidad'));
  const sinIdentidad = await prueba({ modal: { member: 'u-staff', reason: 'Venta del local', keep: true }, identidad: false });
  ok('G4-G1. sin «Confirma que eres tú», nada', !sinIdentidad.pasos.some((p) => p[0] === 'rpc'));
  const sinMigracion = await prueba({
    modal: { member: 'u-staff', reason: 'Venta del local', keep: true },
    rpcFalla: Object.assign(new Error('No se ha podido completar. Prueba otra vez.'),
      { codigo: 'Could not find the function public.admin_change_business_owner(p_business, p_keep_previous, p_reason, p_user) in the schema cache' }),
  });
  ok('G4-G1. prod sin la migración: «no se ha cambiado nada» y qué falta',
    /Falta la migración 20261299800200/.test(sinMigracion.error || '') && /no se ha cambiado nada/.test(sinMigracion.error || ''), sinMigracion.error);
}

// ── G4-G2 · Retirar es ocultar ─────────────────────────────────────────────
{
  ok('G4-G2. el filtro «Retirado · en plazo de revisión»', /\['retirado', 'Retirado · en plazo de revisión'\]/.test(admin)
    && i18nAdmin.includes("'Retirado · en plazo de revisión'"));
  ok('G4-G2. «Retirar y cerrar» ya no dice que se borra', !/'La reseña se borra\.'\s*,\s*\n\s*post: en \? 'The news post is deleted\.'/.test(admin)
    && /Queda así 6 meses, el plazo para pedir que se revise/.test(admin));
  const prueba = async (accion, { nota = 'Correo a info@ del 12-12', rpcFalla = null } = {}) => {
    const pasos = [];
    globalThis.__R = {
      modal: async () => (nota === null ? null : { note: nota }),
      rpc: async (fn, args) => { pasos.push([fn, args]); if (rpcFalla) throw rpcFalla; return { ok: true }; },
      toast: (m, bad) => pasos.push(['toast', m, !!bad]),
    };
    const f = funcion(admin, 'decideRetirada',
      'const R = globalThis.__R; const modal = R.modal, rpc = R.rpc, toast = R.toast; const I18N = { lang: "es" }; const esc = (s) => String(s);'
      + 'const RPC_ERRORS = { reason_required: "Hace falta indicar un motivo." };');
    const hecho = await f({ id: 'td1' }, accion);
    return { hecho, pasos };
  };
  for (const a of ['review', 'restore', 'uphold']) {
    const r = await prueba(a);
    const ll = r.pasos.find((p) => p[0] === 'admin_takedown_decide');
    ok(`G4-G2. «${a}» manda admin_takedown_decide con la nota`, r.hecho && ll && ll[1].p_id === 'td1' && ll[1].p_action === a && ll[1].p_note === 'Correo a info@ del 12-12', JSON.stringify(r.pasos));
  }
  const sinNota = await prueba('restore', { nota: '  ' });
  ok('G4-G2. sin nota, no llama a nada', !sinNota.hecho && !sinNota.pasos.some((p) => p[0] === 'admin_takedown_decide'));
  const sinMig = await prueba('restore', { rpcFalla: Object.assign(new Error('x'), { codigo: 'Could not find the function public.admin_takedown_decide(p_action, p_id, p_note) in the schema cache' }) });
  ok('G4-G2. prod sin la migración: lo dice y no cambia nada', !sinMig.hecho && sinMig.pasos.some((p) => p[0] === 'toast' && /Falta la migración 20261299800210/.test(p[1]) && p[2]));
  // La lista, sin la migración: el aviso en su sitio (y no rompe la página).
  const caja = { innerHTML: '' };
  globalThis.__L = { rpc: async () => { throw Object.assign(new Error('x'), { codigo: 'Could not find the function public.admin_report_takedowns in the schema cache' }); } };
  const lista = funcion(admin, 'listaRetirados', 'const rpc = globalThis.__L.rpc; const I18N = { lang: "es" };');
  await lista(caja, { limit: 50, offset: 0 }, () => {});
  ok('G4-G2. la lista sin la migración: «hasta entonces, Retirar borra como antes»', /Falta la migración 20261299800210/.test(caja.innerHTML) && /borra como antes/.test(caja.innerHTML), caja.innerHTML);
  const cuenta = lee('assets/cuenta/cuenta.js');
  ok('G4-G2. «Tu cuenta» explica review_removed, en los 8 idiomas',
    /review_removed: 'Retiramos tu reseña de este negocio porque incumplía las Normas de la comunidad\./.test(cuenta)
    && lee('assets/cuenta/i18n.js').includes('"Retiramos tu reseña de este negocio porque incumplía')
    && ['ca', 'gl', 'eu', 'fr', 'de', 'it'].every((l) => lee(`assets/cuenta/i18n/${l}.js`).includes('"Retiramos tu reseña de este negocio porque incumplía')));
  const panel = lee('panel/panel.js');
  ok('G4-G2. el panel enseña «Retirada por Klendar» en una novedad retirada', /p\.moderation_status === 'removed' \? ' <span class="tag st-rejected">Retirada por Klendar<\/span>'/.test(panel)
    && lee('panel/i18n.js').includes('"Retirada por Klendar": "Removed by Klendar"'));
}

// ── G1-G2 · «Destacada» sin pago ───────────────────────────────────────────
{
  const views = lee('functions/_lib/views.js');
  ok('G1-G2. la ficha ya no dice que el negocio ha pagado', !/pagado por destacar|paid to feature/.test(views)
    && views.includes("boosted: 'Klendar la ha destacado unos días, sin cobrar al negocio.'")
    && views.includes("boosted: 'Klendar is featuring it for a few days, without charging the business.'"));
  ok('G1-G2. sigue «Hoy nadie paga por salir antes»', views.includes('Hoy nadie paga por salir antes.'));
  for (const l of ['ca', 'gl', 'eu', 'fr', 'de', 'it']) {
    const d = lee(`functions/_lib/i18n/${l}.js`), w = lee(`assets/web-i18n/${l}.js`);
    ok(`G1-G2. ${l}: traducida y sin la frase vieja`, d.includes('"Klendar la ha destacado unos días, sin cobrar al negocio."')
      && !d.includes('pagado por destacar') && w.includes('"Klendar la ha destacado unos días, sin cobrar al negocio."') && !w.includes('pagado por destacar'));
  }
}

// ── G2-G4 · «No vino» justo ────────────────────────────────────────────────
{
  const ayuda = JSON.parse(lee('assets/ayuda.json'));
  const frases = { es: '«Por orden de llegada»', en: 'First come, first served', ca: "«Per ordre d'arribada»", gl: '«Por orde de chegada»',
    eu: '«Iritsi ahala»', fr: 'Premiers arrivés, premiers servis', de: 'Wer zuerst kommt', it: '«In ordine di arrivo»' };
  for (const [l, f] of Object.entries(frases)) {
    const e = (ayuda[l]?.ti || []).find((x) => x.id === 'no-fui');
    const t = e ? e.a.map((x) => x.t).join(' ') : '';
    ok(`G2-G4. Ayuda «no-fui» (${l}): solo con plaza guardada y alguien validado`, t.includes(f), t.slice(0, 120));
  }
}

console.log(fallos ? `\n${fallos} fallo(s).` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
