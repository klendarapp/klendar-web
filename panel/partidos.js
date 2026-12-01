/* «Partidos que pones» (grupo Publicar), como «Mi negocio» → «Partidos que
 * pones» en la app (migraciones 20261201100000_partidos y
 * 20261260100008_deportes_thesportsdb de la app).
 *
 * La semana (esta o la próxima, en la hora del local) con lo de la lista
 * oficial (todos los deportes, de TheSportsDB) y lo que ha añadido el bar,
 * agrupado por competición (en el orden de las ligas) y dentro por fecha,
 * con buscador, deportes y competiciones. «Lo ponemos» marca o quita uno;
 * «Ponerlos todos» / «Quitar todos», los de una competición; «⋯» → «Poner
 * siempre los de <equipo o deportista que nombra>» / «Poner siempre:
 * <competición>» (se marcan solos al llegar; arriba, «Pones siempre», con su
 * ✕ para dejarlo, y «Poner siempre…», con el buscador único de equipos,
 * deportistas y competiciones: migración 20261260100070_seguir_lo_que_sea).
 * Nada de canal. Marcado, «Oferta para el partido»: crear una nueva
 * (el formulario de oferta ya relleno: `/panel/publicaciones/nueva-flash?
 * partido=<id>`, que al guardar la une al partido), usar una que ya tienes o
 * quitarla. «Añadir otro» (`/panel/partidos/nuevo`): lo que no está en la lista.
 * Un empleado lo ve sin poder tocar (`can_edit`).
 *
 * Va después de panel.js y usa lo suyo (`PAGES`, `rpc`, `BIZ`, `TZ`, `KZ`,
 * `modal`, `toast`, `friendly`, `bi`, `esc`, `$`, `$$`…). Los textos, de
 * /assets/emisiones.js (los mismos que la app).
 */
'use strict';

const KEp = globalThis.KlendarEmisiones;
const SP = () => KEp.t(I18N.lang);
/** Lo que se está mirando: la semana (0 esta, 1 la próxima), la búsqueda y
 * el deporte. Se queda al ir y volver del formulario. */
// Deportes y competiciones, de varios a la vez y sin «Todo» (§4zzz-chips):
// ninguno pulsado = todo.
const PT = { semana: 0, q: '', deportes: new Set(), comps: new Set() };

/** La cita de las fuentes de lo que se ve («Datos deportivos: TheSportsDB»). */
const atribucionPanel = (lista) => KEp.fuentesDe(lista, I18N.lang)
  .map((f) => `<p class="pt-fuente"><a href="${f.url}" target="_blank" rel="noopener">${esc(f.texto)}</a></p>`).join('');

/** Lo que dice la base cuando algo no ha ido bien, con las frases de la app. */
function errorPartido(code) {
  const S = SP();
  return { title_invalid: S.errTitle, date_invalid: S.errDate, offensive_name: S.errOffensive }[code] || friendly(code);
}

PAGES.partidos = async (v, param) => {
  if (param === 'nuevo') return nuevoPartido(v);
  // «Publicar este día» del calendario con un día de la semana próxima
  // (`?semana=1`): se abre en esa semana y se quita de la dirección (al
  // cambiar de semana se vuelve a pintar con la misma).
  const qs = new URLSearchParams(location.search);
  if (qs.has('semana')) {
    PT.semana = qs.get('semana') === '1' ? 1 : 0;
    qs.delete('semana');
    history.replaceState(history.state, '', `${location.pathname}${qs.size ? `?${qs}` : ''}`);
  }
  const S = SP();
  const lang = I18N.lang;
  const desde = KZ.hoy(TZ, PT.semana ? 7 : 0);
  const r = await rpc('business_broadcast_week', { p_business: BIZ.id, p_from: desde, p_days: 7, p_lang: lang });
  if (!r || r.ok === false) throw new Error(friendly(r?.error || 'not_authorized'));
  const puede = !!r.can_edit;
  let items = Array.isArray(r.items) ? r.items : [];
  const reglas = Array.isArray(r.rules) ? r.rules : [];

  v.innerHTML = `
    <div class="page-head"><h1>${esc(S.tool)}</h1><span class="spacer"></span>
      ${puede ? `<a class="btn sm" href="/panel/partidos/nuevo">${esc(S.addAnother)}</a>` : ''}</div>
    <p class="muted" style="margin:-6px 0 14px">${esc(S.toolLead)}</p>
    ${puede ? '' : `<div class="help pt-solo">${esc(S.readOnly)}</div>`}
    ${reglas.length || puede ? `<section class="card pt-siempre" aria-labelledby="ptSiempreT">
      <h2 id="ptSiempreT">${esc(S.alwaysTitle)}</h2>
      <div class="pt-reglas">${reglas.map((g, i) => `<span class="pt-regla"><span>${esc(g.name)}</span>${puede
        ? `<button type="button" class="pt-regla-x" data-regla="${i}" aria-label="${esc(S.alwaysRemove(g.name))}" title="${esc(S.alwaysRemove(g.name))}">✕</button>` : ''}</span>`).join('')}${puede
        ? `<button type="button" class="linkbtn pt-siempre-mas" id="ptSiempreMas">${esc(S.alwaysAdd)}</button>` : ''}</div>
      <p class="muted" style="margin:6px 0 0">${esc(S.alwaysHint)}</p>
    </section>` : ''}
    <div class="pt-filtros">
      <div class="elige" role="radiogroup" aria-label="${esc(S.thisWeek)}">
        ${[[0, S.thisWeek], [1, S.nextWeek]].map(([n, txt]) => `<label><input type="radio" name="ptSemana" value="${n}" ${PT.semana === n ? 'checked' : ''}><span>${esc(txt)}</span></label>`).join('')}
      </div>
      <label class="f pt-buscar"><span class="sr">${esc(S.searchBiz)}</span><input type="search" id="ptQ" value="${esc(PT.q)}" placeholder="${esc(S.searchBiz)}" maxlength="60" autocomplete="off"></label>
      <div class="pills" id="ptDeportes" role="group" aria-label="${esc(S.sport)}"></div>
      <div class="pills" id="ptComps" role="group" aria-label="${esc(S.competition)}"></div>
    </div>
    <div id="ptLista"></div>`;

  // «Poner siempre…»: se guarda y se vuelve a pedir la semana (ya marcada).
  const regla = async (body, boton) => {
    if (boton) boton.disabled = true;
    try {
      const res = await rpc('set_business_broadcast_rule', { p_business: BIZ.id, ...body });
      if (res && res.ok === false) { toast(friendly(res.error), true); return; }
      if (body.p_on) toast(S.alwaysDone);
      PAGES.partidos(v);
    } catch (e) { toast(e.message, true); } finally { if (boton) boton.disabled = false; }
  };
  const pinta = () => {
    // Los deportes que hay esta semana (solo si hay más de uno).
    const deportes = KEp.DEPORTES.filter((s) => items.some((b) => b.sport === s));
    for (const d of [...PT.deportes]) if (!deportes.includes(d)) PT.deportes.delete(d);
    const boton = (attr, k, txt, on) => `<button type="button" ${attr}="${esc(k)}"${on ? ' class="on"' : ''} aria-pressed="${on}">${esc(txt)}</button>`;
    $('#ptDeportes', v).innerHTML = deportes.length > 1
      ? deportes.map((s) => boton('data-pt-dep', s, KEp.deporte(s, lang), PT.deportes.has(s))).join('')
      : '';
    // Las competiciones de los deportes pulsados (o del único que hay), en
    // el orden de las ligas.
    const comps = [];
    for (const b of items) {
      if ((PT.deportes.size ? !PT.deportes.has(b.sport) : deportes.length !== 1) || !b.competition_key || comps.some((c) => c.key === b.competition_key)) continue;
      comps.push({ key: b.competition_key, sport: b.sport, name: b.competition || '', sort: b.competition_sort ?? 9999 });
    }
    comps.sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
    for (const k of [...PT.comps]) if (!comps.some((c) => c.key === k)) PT.comps.delete(k);
    $('#ptComps', v).innerHTML = comps.length > 1
      ? comps.map((c) => boton('data-pt-comp', c.key, c.name, PT.comps.has(c.key))).join('')
      : '';
    // Un deporte con alguna de sus competiciones pulsada, solo esas; si no,
    // entero.
    const compsPulsadas = (sport) => comps.filter((c) => c.sport === sport && PT.comps.has(c.key));
    const caja = $('#ptLista', v);
    if (!items.length) {
      caja.innerHTML = `<section class="vacio">
        <h2>${esc(S.emptyWeek)}</h2>
        <p>${esc(S.emptyWeekText)}</p>
        ${puede ? `<div class="vacio-botones"><a class="btn primary" href="/panel/partidos/nuevo">${esc(S.addFirst)}</a></div>` : ''}
      </section>`;
      return;
    }
    const q = KEp.plano(PT.q.trim());
    const vis = items.filter((b) => (!PT.deportes.size || PT.deportes.has(b.sport))
      && (!compsPulsadas(b.sport).length || PT.comps.has(b.competition_key))
      && (!q || KEp.plano([b.title, b.competition, b.home, b.away].filter(Boolean).join(' ')).includes(q)));
    if (!vis.length) {
      caja.innerHTML = `<div class="card"><p style="margin:0"><b>${esc(S.notFound(PT.q.trim() || [...PT.deportes].map((d) => KEp.deporte(d, lang)).join(', ')))}</b></p><p class="muted" style="margin:4px 0 0">${esc(S.notFoundText)}</p></div>`;
      return;
    }
    // Por competición (sin ella, el deporte).
    const grupos = [];
    for (const b of vis) {
      const nombre = b.competition || KEp.deporte(b.sport, lang);
      let g = grupos.find((x) => x.nombre === nombre);
      if (!g) { g = { nombre, sort: b.competition_sort ?? 9999, items: [] }; grupos.push(g); }
      g.items.push(b);
    }
    // Dentro, por fecha.
    for (const g of grupos) g.items.sort((x, y) => String(x.starts_at).localeCompare(String(y.starts_at)));
    // Las competiciones, en el orden de las ligas (lo que más se pone
    // primero: LaLiga, LaLiga Hypermotion, Copa, Champions…); las demás, por
    // nombre.
    grupos.sort((a, b) => a.sort - b.sort || a.nombre.localeCompare(b.nombre));
    const conRegla = new Set(reglas.map((g) => g.team_id || `c:${g.competition}`));
    // «Poner siempre…» de una fila: sus equipos, los deportistas que nombra
    // («Topuria») y su competición.
    const siempre = (b) => (b.own ? [] : [
      ...(b.teams || []).filter((t) => t.id && !conRegla.has(t.id)).map((t) => ({ txt: S.alwaysTeam(t.name), team: t.id })),
      ...(b.athletes || []).filter((t) => t.id && !conRegla.has(t.id)).map((t) => ({ txt: S.alwaysTeam(t.name), team: t.id })),
      ...(b.competition_key && !conRegla.has(`c:${b.competition_key}`) ? [{ txt: S.alwaysComp(b.competition || ''), comp: b.competition_key }] : []),
    ]);
    caja.innerHTML = grupos.map((g, gi) => {
      const on = g.items.filter((b) => b.on).length;
      const todos = on === g.items.length;
      return `<section class="card pt-grupo">
        <div class="pt-cab"><h2>${esc(S.groupCount(g.nombre, on, g.items.length))}</h2>
          ${puede ? `<button type="button" class="linkbtn" data-todos="${gi}" data-on="${todos ? '0' : '1'}">${esc(todos ? S.removeAll : S.showAll)}</button>` : ''}</div>
        ${g.items.map((b) => {
          const oferta = b.offer && b.offer.title;
          const lineaOferta = !b.on ? ''
            : oferta
              ? (puede ? `<button type="button" class="pt-oferta" data-oferta="${esc(b.id)}">${esc(S.offer(b.offer.title))}</button>` : `<span class="pt-oferta">${esc(S.offer(b.offer.title))}</span>`)
              : (puede ? `<button type="button" class="linkbtn pt-oferta-nueva" data-oferta="${esc(b.id)}">${esc(S.offerFor)}</button>` : '');
          const ops = puede ? siempre(b) : [];
          return `<div class="pt-fila${b.on ? ' on' : ''}">
            <div class="pt-info"><span class="pt-cuando">${esc(KEp.cuandoCorto(b, TZ, lang))}</span><b>${esc(b.title)}</b>
              ${b.on && b.auto ? `<small class="muted">${esc(S.auto)}</small>` : ''}
              ${lineaOferta ? `<div class="pt-linea">${lineaOferta}</div>` : ''}</div>
            <label class="pt-chip"><input type="checkbox" data-pon="${esc(b.id)}" ${b.on ? 'checked' : ''} ${puede ? '' : 'disabled'}><span>${esc(S.weShow)}</span></label>
            ${ops.length ? `<details class="pt-mas"><summary aria-label="${esc(S.moreOptions)}" title="${esc(S.moreOptions)}">⋯</summary>
              <div class="pt-mas-menu">${ops.map((o) => `<button type="button" class="linkbtn" ${o.team ? `data-siempre-equipo="${esc(o.team)}"` : `data-siempre-comp="${esc(o.comp)}"`}>${esc(o.txt)}</button>`).join('')}</div>
            </details>` : ''}
          </div>`;
        }).join('')}
      </section>`;
    }).join('') + atribucionPanel(vis);

    // «Lo ponemos» de uno, y «Ponerlos todos» / «Quitar todos» de una competición.
    const pon = async (ids, alto, boton) => {
      if (boton) boton.disabled = true;
      try {
        const res = await rpc('set_business_broadcasts', { p_business: BIZ.id, p_broadcasts: ids, p_on: alto });
        if (res && res.ok === false) { toast(friendly(res.error), true); return false; }
        // Lo que añadió el bar y ya no pone nadie desaparece (lo borra la base).
        items = items.filter((b) => alto || !(ids.includes(b.id) && b.own))
          .map((b) => (ids.includes(b.id) ? { ...b, on: alto, offer: alto ? b.offer : null } : b));
        return true;
      } catch (e) { toast(e.message, true); return false; } finally { if (boton) boton.disabled = false; }
    };
    $$('[data-pon]', caja).forEach((c) => {
      c.onchange = async () => {
        const ok = await pon([c.dataset.pon], c.checked, c);
        if (!ok) c.checked = !c.checked;
        pinta();
      };
    });
    $$('[data-todos]', caja).forEach((b) => {
      b.onclick = async () => {
        const g = grupos[Number(b.dataset.todos)];
        const alto = b.dataset.on === '1';
        const ids = g.items.filter((x) => x.on !== alto).map((x) => x.id);
        if (await pon(ids, alto, b)) pinta();
      };
    });
    $$('[data-siempre-equipo]', caja).forEach((b) => { b.onclick = () => regla({ p_team: b.dataset.siempreEquipo, p_on: true }, b); });
    $$('[data-siempre-comp]', caja).forEach((b) => { b.onclick = () => regla({ p_competition: b.dataset.siempreComp, p_on: true }, b); });
    $$('[data-oferta]', caja).forEach((b) => {
      b.onclick = async () => {
        const item = items.find((x) => x.id === b.dataset.oferta);
        if (!item) return;
        const cambio = await hojaOferta(item);
        if (cambio) {
          items = items.map((x) => (x.id === item.id ? { ...x, on: true, offer: cambio.offer } : x));
          pinta();
        }
      };
    });
  };

  $$('input[name=ptSemana]', v).forEach((x) => { x.onchange = () => { PT.semana = Number(x.value); PAGES.partidos(v); }; });
  // Se pulsan y se sueltan; el foco se queda en el mismo botón.
  const alterna = (set, k) => { if (!set.delete(k)) set.add(k); };
  $('#ptDeportes', v).addEventListener('click', (e) => {
    const b = e.target.closest('[data-pt-dep]');
    if (!b) return;
    alterna(PT.deportes, b.dataset.ptDep);
    pinta();
    $(`[data-pt-dep="${CSS.escape(b.dataset.ptDep)}"]`, v)?.focus();
  });
  $('#ptComps', v).addEventListener('click', (e) => {
    const b = e.target.closest('[data-pt-comp]');
    if (!b) return;
    alterna(PT.comps, b.dataset.ptComp);
    pinta();
    $(`[data-pt-comp="${CSS.escape(b.dataset.ptComp)}"]`, v)?.focus();
  });
  // «Pones siempre»: el ✕ deja de poner siempre ese equipo o competición.
  $$('[data-regla]', v).forEach((b) => {
    b.onclick = () => {
      const g = reglas[Number(b.dataset.regla)];
      if (g) regla({ p_team: g.team_id || null, p_competition: g.competition || null, p_on: false }, b);
    };
  });
  // «Poner siempre…»: el buscador único; el elegido se pone siempre.
  const mas = $('#ptSiempreMas', v);
  if (mas) {
    mas.onclick = async () => {
      const x = await eligeSiempre();
      if (x) regla({ p_team: x.id, p_on: true }, mas);
    };
  }
  let espera = null;
  $('#ptQ', v).addEventListener('input', (e) => { clearTimeout(espera); espera = setTimeout(() => { PT.q = e.target.value; pinta(); }, 200); });
  pinta();
  I18N.translate(v);
};

/** «¿Qué pones siempre?»: buscar un equipo, un deportista o una competición
 * (`follow_search`, con su etiqueta: «Piloto · Fórmula 1») y elegir uno.
 * Devuelve el elegido o null. */
function eligeSiempre() {
  const S = SP();
  const lang = I18N.lang;
  return new Promise((resolve) => {
    const d = $('#modal');
    d.innerHTML = `<form method="dialog" class="pt-elige"><h2>${esc(S.alwaysPick)}</h2>
      <label class="f"><span>${esc(S.searchTeam)}</span><input type="search" name="q" maxlength="40" autocomplete="off" enterkeyhint="search"></label>
      <div class="pt-elige-res" aria-live="polite"></div>
      <div class="foot"><button type="button" class="btn ghost" data-cancel>${esc(I18N.t('Cancelar'))}</button></div></form>`;
    let hecho = false;
    let lista = [];
    let pedido = 0;
    let espera = null;
    const fin = (x) => { if (hecho) return; hecho = true; if (d.open) d.close(); resolve(x); };
    const campo = $('input[name=q]', d);
    const res = $('.pt-elige-res', d);
    const busca = async () => {
      const q = campo.value.trim();
      const n = ++pedido;
      if (q.length < 2) { res.innerHTML = ''; return; }
      try {
        const r = (await rpc('follow_search', { p_q: q, p_lang: lang === 'en' ? 'en' : 'es', p_limit: 20 })) || [];
        if (n !== pedido) return;
        lista = r;
        res.innerHTML = r.length
          ? r.map((x, i) => `<button type="button" class="pt-elige-fila" data-i="${i}"><b>${esc(KEp.tituloSeguir(x))}</b><small class="muted">${esc(KEp.detalleSeguir(x, lang))}</small></button>`).join('')
          : `<p class="muted">${esc(S.noTeamFound)}</p>`;
      } catch (e) { if (n === pedido) res.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    };
    campo.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(busca, 300); });
    $('form', d).addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(espera); busca(); });
    res.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('[data-i]') : null;
      if (b) fin(lista[Number(b.dataset.i)] || null);
    });
    $('[data-cancel]', d).onclick = () => fin(null);
    d.oncancel = (e) => { e.preventDefault(); fin(null); };
    d.showModal();
    campo.focus();
  });
}

/** La hoja de «Oferta para el partido»: crear una, usar una que ya tienes o
 * quitarla. Devuelve `{ offer }` si ha cambiado (null = ya no tiene) o null. */
function hojaOferta(item) {
  const S = SP();
  return new Promise((resolve) => {
    const d = $('#modal');
    d.innerHTML = `<form method="dialog"><h2>${esc(S.offerFor)}</h2>
      <p class="muted" style="margin:0">${esc(`${item.title} · ${KEp.cuandoCorto(item, TZ, I18N.lang)}`)}</p>
      <div class="pt-hoja">
        <button type="button" class="btn primary" data-op="crear">${esc(S.createOffer)}</button>
        <button type="button" class="btn" data-op="usar">${esc(S.useOffer)}</button>
        ${item.offer ? `<button type="button" class="btn" data-op="quitar">${esc(S.removeOffer)}</button>` : ''}
      </div>
      <div class="foot"><button type="button" class="btn ghost" data-cancel>${esc(I18N.t('Cancelar'))}</button></div></form>`;
    let hecho = false;
    const fin = (v) => { if (hecho) return; hecho = true; if (d.open) d.close(); resolve(v); };
    $('[data-cancel]', d).onclick = () => fin(null);
    d.oncancel = (e) => { e.preventDefault(); fin(null); };
    $$('[data-op]', d).forEach((b) => {
      b.onclick = async () => {
        const op = b.dataset.op;
        if (op === 'crear') {
          fin(null);
          go(`/panel/publicaciones/nueva-flash?partido=${encodeURIComponent(item.id)}`);
          return;
        }
        if (op === 'quitar') {
          fin(await ponOferta(item.id, null) ? { offer: null } : null);
          return;
        }
        // «Usar una que ya tienes»: las publicaciones en borrador, activas o
        // agotadas (no las de RRPP), como dice la base.
        d.close();
        let lista = [];
        // Las 100 más nuevas que sirven (la base filtra: `vigentes`).
        try { lista = await misPublicaciones('vigentes', 100); } catch (e) { toast(e.message, true); fin(null); return; }
        const sirven = lista.filter((o) => ['draft', 'active', 'sold_out'].includes(o.status) && o.audience !== 'promoters');
        if (!sirven.length) {
          toast(bi('No tienes publicaciones en borrador ni activas. Crea una para el partido.', "You don't have any draft or live publications. Create one for the match."), true);
          fin(null);
          return;
        }
        const r = await modal({
          title: S.useOffer,
          fields: [{ name: 'oferta', type: 'select', label: S.offerFor, value: item.offer?.id || sirven[0].id,
            options: sirven.map((o) => [o.id, `${o.title} · ${I18N.t(LABELS[o.status] || o.status)}`]) }],
          submit: S.useOffer,
        });
        if (!r?.oferta) { fin(null); return; }
        const o = sirven.find((x) => x.id === r.oferta);
        fin(await ponOferta(item.id, r.oferta) ? { offer: { id: o.id, title: o.title, status: o.status } } : null);
      };
    });
    d.showModal();
  });
}

/** Une (o quita, con null) la oferta al partido; también lo marca. */
async function ponOferta(partido, oferta) {
  try {
    const r = await rpc('set_business_broadcast_offer', { p_business: BIZ.id, p_broadcast: partido, p_offer: oferta });
    if (r && r.ok === false) { toast(friendly(r.error), true); return false; }
    toast(bi('Guardado', 'Saved'));
    return true;
  } catch (e) { toast(e.message, true); return false; }
}

/** «Añadir otro»: algo que no está en la lista («Partido del CD Pueblo»). */
async function nuevoPartido(v) {
  const S = SP();
  const lang = I18N.lang;
  if (!gestiona()) { go('/panel/partidos', true); return; }
  const min = KZ.aInput(new Date(Date.now() - 36e5).toISOString(), TZ);
  const max = KZ.aInput(new Date(Date.now() + 60 * 864e5).toISOString(), TZ);
  v.innerHTML = `
    <div class="page-head"><a class="btn sm ghost" href="/panel/partidos">← Volver</a><h1>${esc(S.addAnother)}</h1></div>
    <form class="card form pt-nuevo" id="ptNuevo" novalidate>
      <label class="f"><span>${esc(S.sport)}</span><select name="sport">${KEp.DEPORTES.map((s) => `<option value="${s}">${esc(KEp.deporte(s, lang))}</option>`).join('')}</select></label>
      <label class="f"><span>${esc(S.what)}</span><input name="title" maxlength="90" autocomplete="off" required><small class="hint">${esc(S.whatHelp)}</small><small class="hint err-txt" data-err="title" hidden></small></label>
      <label class="f"><span>${esc(S.competitionOpt)}</span><input name="competition" maxlength="60" autocomplete="off"></label>
      <label class="f"><span>${esc(S.dayTime)}</span><input name="when" type="datetime-local" min="${esc(min)}" max="${esc(max)}" required><small class="hint err-txt" data-err="when" hidden></small></label>
      <p class="hint err-txt" id="ptErr" hidden></p>
      <button class="btn primary grande" type="submit">${esc(S.add)}</button>
    </form>`;
  const f = $('#ptNuevo', v);
  const marca = (campo, msg) => {
    const el = $(`[data-err="${campo}"]`, f);
    el.textContent = msg || '';
    el.hidden = !msg;
    f.elements[campo === 'when' ? 'when' : 'title'].setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (msg) f.elements[campo === 'when' ? 'when' : 'title'].focus();
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    marca('title', ''); marca('when', ''); $('#ptErr', f).hidden = true;
    const titulo = String(f.elements.title.value || '').replace(/\s+/g, ' ').trim();
    const cuando = KZ.deInput(f.elements.when.value, TZ);
    if (titulo.length < 3 || titulo.length > 90) { marca('title', S.errTitle); return; }
    const t0 = cuando ? new Date(cuando).getTime() : NaN;
    if (!Number.isFinite(t0) || t0 < Date.now() - 36e5 || t0 > Date.now() + 60 * 864e5) { marca('when', S.errDate); return; }
    try {
      const r = await rpc('add_business_broadcast', {
        p_business: BIZ.id, p_sport: f.elements.sport.value, p_starts_at: cuando,
        p_title: titulo, p_competition: String(f.elements.competition.value || '').trim() || null,
      });
      if (!r || r.ok === false) {
        const code = r?.error || '';
        if (code === 'title_invalid' || code === 'offensive_name') marca('title', errorPartido(code));
        else if (code === 'date_invalid') marca('when', errorPartido(code));
        else { $('#ptErr', f).textContent = errorPartido(code); $('#ptErr', f).hidden = false; }
        return;
      }
      toast(r.existing ? S.existing : S.added);
      // A la semana en la que cae.
      PT.semana = KZ.dia(cuando, TZ) >= KZ.hoy(TZ, 7) ? 1 : 0;
      PT.q = ''; PT.deportes.clear(); PT.comps.clear();
      go('/panel/partidos');
    } catch (err) { $('#ptErr', f).textContent = err.message; $('#ptErr', f).hidden = false; }
  };
}
