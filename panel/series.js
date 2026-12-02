/* «Lo que se repite» del negocio (antes «Series y repeticiones»), como en la
 * app (migraciones 20261107100000_series y 20261295600000_se_repite_hasta).
 *
 * Va después de panel.js y usa lo suyo (`PAGES`, `rpc`, `BIZ`, `modal`,
 * `confirmDlg`, `table`, `toast`, `bi`, `esc`, `gestiona`…). Cuántas personas
 * siguen cada serie (nunca quiénes); propietario y encargado pueden cambiar
 * el nombre, terminarla o cancelarla, y meter una publicación en una serie
 * («Serie…» en su menú). */
'use strict';

/** Las series del negocio activo (las terminadas, 90 días). */
async function seriesDeNegocio() {
  try { return (await rpc('my_business_series', { p_business: BIZ.id })) || []; } catch { return []; }
}

const seguidoresTxt = (n) => bi(
  n === 0 ? 'Aún no la sigue nadie' : n === 1 ? 'La sigue 1 persona' : `La siguen ${fmtNum(n)} personas`,
  n === 0 ? 'No followers yet' : n === 1 ? '1 person follows it' : `${fmtNum(n)} people follow it`);
const fechasTxt = (s) => [
  bi(s.dates === 1 ? '1 fecha' : `${fmtNum(s.dates)} fechas`, s.dates === 1 ? '1 date' : `${fmtNum(s.dates)} dates`),
  s.status === 'active' ? bi(s.upcoming === 0 ? 'ninguna próxima' : s.upcoming === 1 ? '1 próxima' : `${fmtNum(s.upcoming)} próximas`,
    s.upcoming === 0 ? 'none coming up' : s.upcoming === 1 ? '1 coming up' : `${fmtNum(s.upcoming)} coming up`) : '',
  s.status === 'active' && s.next_at ? fmtDate(s.next_at) : '',
  s.status === 'active' && s.rule_id ? bi('Se repite sola', 'Repeats automatically') : '',
  s.status === 'ended' ? bi('Terminada', 'Ended') : s.status === 'cancelled' ? bi('Cancelada', 'Cancelled') : '',
].filter(Boolean).join(' · ');
const erroresSerie = {
  too_many: ['Tienes 50 series abiertas: termina alguna antes de crear otra.', 'You have 50 open series: end one before creating another.'],
  series_ended: ['Esa serie ya ha terminado.', 'That series has already ended.'],
  series_name_invalid: ['El nombre tiene que tener entre 2 y 90 caracteres.', 'The name must be between 2 and 90 characters.'],
  offensive_name: ['Ese nombre no se puede usar.', "That name can't be used."],
};
const errorSerieTxt = (e) => {
  const k = Object.keys(erroresSerie).find((x) => String(e?.message || '').includes(x));
  return k ? bi(...erroresSerie[k]) : friendly(e?.message || '');
};
/** `rpc` devuelve el `{ ok, error }` de la base tal cual: aquí se convierte
 * en error para los avisos. */
async function rpcSerie(fn, args) {
  const r = await rpc(fn, args);
  if (r && r.ok === false) throw new Error(r.error || 'error');
  return r;
}

/** «3 dic» (un día sin hora). */
const fmtDia = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(LOC(), { day: 'numeric', month: 'short' });
/** «L, M, J», «Todos los días», «De lunes a viernes» (como la app). */
const diasRegla = (dias) => {
  const s = new Set(dias || []);
  if (s.size === 7) return bi('Todos los días', 'Every day');
  if (s.size === 5 && [1, 2, 3, 4, 5].every((d) => s.has(d))) return bi('De lunes a viernes', 'Monday to Friday');
  const CORTOS = I18N.lang === 'en' ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    : ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'].map((d) => I18N.t(d));
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => s.has(d)).map((d) => CORTOS[d]).join(', ');
};
/** «08:00–11:00» (oferta) o «21:00» (evento). */
const horaRegla = (r) => {
  if (r.kind === 'future_event') return r.start_time;
  const [h, m] = String(r.start_time || '00:00').split(':').map(Number);
  const fin = (h * 60 + m + Number(r.duration_min || 0)) % 1440;
  return `${r.start_time}–${String(Math.floor(fin / 60)).padStart(2, '0')}:${String(fin % 60).padStart(2, '0')}`;
};

/* «Lo que se repite» (§4zzz-pubfacil de la app, parte 2; antes «Series y
 * repeticiones»): en una lista, lo que sale solo cada semana (cada regla, con
 * su serie) y las fechas sueltas de lo mismo (las series sin regla). Cada fila:
 * el título, los días y la hora o cuántas fechas, y cuántas personas la siguen
 * (nunca quiénes). Propietario y encargado: Editar · Pausar (solo lo de cada
 * semana) · Terminar · Cancelar · Cambiar el nombre. Se crea siempre desde el
 * formulario («¿Se repite?»). */
PAGES.series = async (v) => {
  const puede = gestiona();
  // Sin «.catch»: un fallo no es «Aún no se repite nada»; la pantalla dice
  // «Algo ha fallado» con «Reintentar».
  const [lista, reglas] = await Promise.all([
    rpc('my_business_series', { p_business: BIZ.id }).then((r) => r || []),
    puede ? rpc('my_offer_rules', { p_business: BIZ.id }).then((r) => r || []) : Promise.resolve([]),
  ]);
  const reglaDe = (s) => reglas.find((r) => r.series_id === s.id || (s.rule_id && r.id === s.rule_id)) || null;
  const filas = [
    ...lista.filter((s) => s.status === 'active'),
    ...lista.filter((s) => s.status !== 'active'),
  ].map((s) => ({ s, r: reglaDe(s) }));
  reglas.filter((r) => !r.series_id || !lista.some((s) => s.id === r.series_id)).forEach((r) => filas.push({ s: null, r }));
  const fila = ({ s, r }, i) => {
    const activa = !s || s.status === 'active';
    const datos = [
      ...(r ? [`${diasRegla(r.weekdays)} · ${horaRegla(r)}`] : []),
      ...(r?.ends_on ? [bi(`hasta el ${fmtDia(r.ends_on)}`, `until ${fmtDia(r.ends_on)}`)] : []),
      ...(!r && s ? [fechasTxt(s)] : []),
      seguidoresTxt((s || r).followers || 0),
      ...(r && !r.is_active && activa ? [bi('En pausa', 'Paused')] : []),
    ].filter(Boolean).join(' · ');
    const editar = r?.offer_id || (s?.offer_ids || []).slice(-1)[0];
    const acciones = puede && activa ? `<details class="mas"><summary class="btn sm ghost">${esc(bi('Más', 'More'))}</summary><div class="mas-menu" role="menu">
        ${editar ? `<a role="menuitem" href="/panel/publicaciones/${esc(editar)}">${esc(bi('Editar', 'Edit'))}</a>` : ''}
        ${r ? `<button type="button" role="menuitem" data-lqr="${r.is_active ? 'pause' : 'resume'}" data-i="${i}">${esc(r.is_active ? bi('Pausar', 'Pause') : bi('Activar', 'Activate'))}</button>` : ''}
        <button type="button" role="menuitem" data-lqr="end" data-i="${i}">${esc(bi('Terminar (no habrá más fechas)', 'End (no more dates)'))}</button>
        ${s ? `<button type="button" role="menuitem" data-lqr="cancel" data-i="${i}">${esc(bi('Cancelar (también las próximas)', 'Cancel (the upcoming ones too)'))}</button>
        <button type="button" role="menuitem" data-lqr="rename" data-i="${i}">${esc(bi('Cambiar el nombre', 'Rename'))}</button>` : ''}
      </div></details>` : '';
    return `<li class="lqr-fila"><span><b class="title">${esc((s || r).name || (s || r).title || '—')}</b><span class="sub">${esc(datos)}</span></span>${acciones}</li>`;
  };
  v.innerHTML = `
    <div class="page-head"><h1>${esc(bi('Lo que se repite', 'What repeats'))}</h1></div>
    ${helpBox(bi('¿Cómo funciona?', 'How does it work?'), `<p>${esc(bi('Lo que creas con «¿Se repite?» (cada semana u otras fechas). Quien lo sigue recibe un aviso con cada fecha nueva. Para cambiarlo, «Editar»; para parar, «Pausar» (solo lo de cada semana), «Terminar» (no habrá más fechas) o «Cancelar» (también las próximas).',
      'What you create with “Does it repeat?” (every week or other dates). Followers get a notification for each new date. To change it, “Edit”; to stop, “Pause” (weekly only), “End” (no more dates) or “Cancel” (the upcoming ones too).'))}</p>`)}
    <div class="card">${filas.length ? `<ul class="lqr-lista">${filas.map(fila).join('')}</ul>`
    : `<p><b>${esc(bi('Aún no se repite nada', 'Nothing repeats yet'))}</b></p><p class="muted">${esc(bi('Al crear una oferta o un evento, elige «¿Se repite?»: cada semana u otras fechas. La gente podrá seguirlo y le avisamos de cada fecha.',
      'When you create an offer or an event, choose “Does it repeat?”: every week or other dates. People can follow it and we let them know about each date.'))}</p>
      ${puede ? `<p class="actions" style="margin:10px 0 0"><a class="btn sm" href="/panel/publicar">${esc(bi('Ver publicaciones', 'See publications'))}</a></p>` : ''}`}</div>`;
  $$('[data-lqr]', v).forEach((b) => {
    b.onclick = async () => {
      const { s, r } = filas[+b.dataset.i];
      const accion = b.dataset.lqr;
      try {
        if (accion === 'pause' || accion === 'resume') {
          await rpc('set_offer_rule_active', { p_id: r.id, p_active: accion === 'resume' });
          toast(bi('Guardado', 'Saved'));
        } else if (accion === 'rename') {
          const x = await modal({
            title: bi('Cambiar el nombre', 'Rename'),
            fields: [{ name: 'name', label: bi('Nombre', 'Name'), value: s.name, required: true, maxlength: 90 }],
          });
          if (!x || x.name === s.name) return;
          await rpcSerie('rename_offer_series', { p_series: s.id, p_name: x.name });
          toast(bi('Guardado', 'Saved'));
        } else {
          const cancelar = accion === 'cancel';
          const nombre = (s || r).name || (s || r).title || '';
          const n = (s || r).followers || 0;
          const texto = cancelar
            ? bi(`También se cancelan las próximas fechas, con aviso a quien tenga reserva${n ? `, y ${n === 1 ? 'la persona que la sigue recibirá' : `las ${n} personas que la siguen recibirán`} un aviso` : ''}.`,
              `The upcoming dates are cancelled too, and anyone with a booking is notified${n ? `; ${n === 1 ? 'the person following it' : `the ${n} people following it`} will be notified too` : ''}.`)
            : bi(`No habrá más fechas; las que ya están publicadas siguen en pie.${n ? ` ${n === 1 ? 'La persona que la sigue recibirá' : `Las ${n} personas que la siguen recibirán`} un aviso.` : ''}`,
              `There won't be any more dates; the ones already posted still go ahead.${n ? ` ${n === 1 ? 'The person following it' : `The ${n} people following it`} will be notified.` : ''}`);
          const regla = r && s ? ` ${bi('También deja de salir sola cada semana.', 'It also stops going out by itself every week.')}` : '';
          if (!await confirmDlg(cancelar ? bi(`¿Cancelar «${nombre}»?`, `Cancel “${nombre}”?`) : bi(`¿Terminar «${nombre}»?`, `End “${nombre}”?`),
            esc(texto + regla), { danger: true, submit: cancelar ? bi('Cancelar', 'Cancel') : bi('Terminar', 'End') })) return;
          if (s) await rpcSerie('end_offer_series', { p_series: s.id, p_cancel: cancelar });
          else await rpc('delete_offer_rule', { p_id: r.id });
          toast(cancelar ? bi('Cancelada', 'Cancelled') : bi('Terminada', 'Ended'));
        }
        PAGES.series(v);
      } catch (e) { toast(errorSerieTxt(e), true); }
    };
  });
};

/** «Serie…» en el menú de una publicación: una serie nueva, una de las que
 * hay o ninguna. Devuelve true si ha cambiado algo. */
async function serieDialogo(o) {
  const lista = await seriesDeNegocio();
  const activas = lista.filter((s) => s.status === 'active');
  const actual = lista.find((s) => (s.offer_ids || []).includes(o.id));
  const r = await modal({
    title: bi('Forma parte de una serie', 'Part of a series'),
    intro: esc(bi('Quien siga la serie recibirá un aviso con cada fecha nueva.', 'People who follow the series get a notification with each new date.')),
    fields: [
      { name: 'serie', type: 'select', label: bi('Serie', 'Series'), value: actual?.id || (activas.length ? '' : '+'), options: [
        ['', bi('No forma parte de ninguna', "It isn't part of any")],
        ...activas.map((s) => [s.id, `${s.name} · ${seguidoresTxt(s.followers || 0)}`]),
        ['+', bi('Una serie nueva', 'A new series')],
      ] },
      { name: 'name', label: bi('Nombre de la serie nueva', 'New series name'), value: o.title || '', maxlength: 90,
        placeholder: bi('Ej.: Micro abierto de los jueves', 'E.g. Thursday open mic'),
        help: bi('Solo si eliges «Una serie nueva».', 'Only if you choose “A new series”.') },
    ],
  });
  if (!r) return false;
  if (r.serie === (actual?.id || '')) return false;
  try {
    await rpcSerie('set_offer_series', {
      p_offer: o.id,
      p_series: r.serie && r.serie !== '+' ? r.serie : null,
      p_name: r.serie === '+' ? r.name : null,
    });
    toast(bi('Guardado', 'Saved'));
    return true;
  } catch (e) { toast(errorSerieTxt(e), true); return false; }
}

/** La tarjeta del Informe: cuántas personas siguen cada serie (hoy). */
async function informeSeriesHtml() {
  const lista = await seriesDeNegocio();
  if (!lista.length) return '';
  return `<div class="card"><h2>Series</h2>
    <p class="muted" style="margin:0 0 10px">${esc(bi('Cuántas personas siguen cada serie (nunca quiénes).', 'How many people follow each series (never who).'))}</p>
    ${table({
      cols: [
        { h: bi('Serie', 'Series'), r: (s) => `<b class="title">${esc(s.name)}</b><span class="sub">${esc(fechasTxt(s))}</span>` },
        { h: bi('Personas', 'People'), num: true, r: (s) => fmtNum(s.followers || 0) },
      ],
      rows: lista,
    })}</div>`;
}
