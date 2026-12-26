/* «Tu ficha» por apartados y el alta en tres pasos (panel web).

   Lo mismo que la app (`lib/features/business_panel/presentation/profile/`):
   «Tu ficha» es un índice con un resumen de una línea por apartado; cada
   apartado se edita en su propia vista (`/panel/ficha/fotos`, `/panel/ficha/basico`…)
   con un solo «Guardar», que manda solo lo suyo a `update_business`. Al
   final, solo para el propietario, la «Zona delicada» (descargar los datos y
   dar de baja el negocio). El alta usa las mismas partes en tres pasos
   (`/panel/alta/1`, `/panel/alta/2`, `/panel/alta/3`) y no pierde nada al ir atrás.

   Script clásico: comparte ámbito con panel.js (PAGES, rpc, BIZ, esc…). */
'use strict';

/** «Cómo es tu local»: los 17 atributos del sitio, en el orden de la app
 * (`place_attribute_slugs()` en la base), con su icono. Se ven en la ficha
 * pública y la gente filtra por ellos («El sitio» y «Con niños»). Los de
 * «Alérgenos y dietas» (`DIETAS_PANEL`, migración 20261210100000) van en su
 * propio grupo, con la nota de que los declara el negocio. */
const SITIO_PANEL = [
  ['terrace', 'Terraza', 'deck'], ['indoor', 'Bajo techo', 'roofing'], ['outdoor', 'Al aire libre', 'park'],
  ['kids', 'Apto para niños', 'child_friendly'], ['play_area', 'Zona infantil', 'toys'], ['dogs', 'Admite perros', 'pets'],
  ['wheelchair', 'Accesible en silla de ruedas', 'accessible'], ['wifi', 'Wifi', 'wifi'], ['card', 'Pago con tarjeta', 'credit_card'],
  ['air_conditioning', 'Aire acondicionado', 'ac_unit'], ['parking', 'Aparcamiento', 'local_parking'], ['veggie', 'Opciones vegetarianas', 'eco'],
  ['vegan', 'Opciones veganas', 'spa'], ['gluten_free', 'Opciones sin gluten', 'grain'], ['celiac', 'Apto para celíacos', 'verified_user'],
  ['lactose_free', 'Opciones sin lactosa', 'local_drink'], ['halal', 'Halal', 'restaurant'],
];
const DIETAS_PANEL = ['veggie', 'vegan', 'gluten_free', 'celiac', 'lactose_free', 'halal'];

/** Los apartados, en el orden del índice: [ruta, título]. «Carta» lleva a
 * su pantalla de siempre (`/panel/carta`). */
const PARTES_FICHA = [
  ['fotos', 'Fotos'],
  ['basico', 'Lo básico'],
  ['donde', 'Dónde está'],
  ['horario', 'Horario'],
  ['contacto', 'Contacto y redes'],
  ['carta', 'Carta'],
  ['que-pedir', 'Qué pedir aquí'],
  ['local', 'Cómo es tu local'],
  ['klendar', 'NIF o CIF (no se ve en tu ficha)'],
  ['mayores', 'Edad mínima'],
];
// Con «Para ir» (migración 20261293100000 de la app), la «Edad mínima» del
// local: +21 o +25 (Edad 18, 9-12: sin +18, todas las cuentas son de
// mayores). Sin «Para ir», esa parte no sale.
let PARA_IR_FICHA = false;
const tituloParte = (k) => (PARTES_FICHA.find((p) => p[0] === k) || [])[1]
  || (k === 'datos' ? 'Descargar los datos del negocio' : 'Tu ficha');

// ── Horario ─────────────────────────────────────────────────────────────────
const SEMANA = [
  [1, 'Lunes'], [2, 'Martes'], [3, 'Miércoles'], [4, 'Jueves'],
  [5, 'Viernes'], [6, 'Sábado'], [7, 'Domingo'],
];
// En los demás idiomas, el nombre del día lo da el navegador (2026-09-14 es
// lunes), con mayúscula como en la lista.
const nombreDia = (d) => {
  if (I18N.lang === 'es') return SEMANA[d - 1][1];
  const s = new Intl.DateTimeFormat(I18N.locale, { weekday: 'long' }).format(new Date(2026, 8, 13 + d));
  return s.charAt(0).toLocaleUpperCase(I18N.locale) + s.slice(1);
};
const aMinutos = (t) => { const [h, m] = String(t).split(':').map(Number); return (h % 24) * 60 + m; };
const deMinutos = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const tramoValido = (t) => Array.isArray(t) && t.length === 2 && /^\d{1,2}:\d{2}$/.test(t[0]) && /^\d{1,2}:\d{2}$/.test(t[1]);
const tramosDe = (horas, d) => ((horas && horas[String(d)]) || []).filter(tramoValido);
const cruzaMedianoche = (t) => aMinutos(t[1]) <= aMinutos(t[0]);
/** Acaba ya en el día siguiente (no a las 00:00 justas): «+1 día». */
const acabaManana = (t) => cruzaMedianoche(t) && aMinutos(t[1]) !== 0;
const hayHorario = (horas) => !!horas && typeof horas === 'object' && Object.keys(horas).length > 0;

/** Días (1..7) con tramos que se pisan o que abren y cierran a la misma
 * hora. Un tramo que cruza la medianoche cuenta hasta las 24:00 de su día.
 * Lo mismo que `OpeningHours.invalidDays` en la app. */
function diasMalHorario(horas) {
  const mal = [];
  for (let d = 1; d <= 7; d++) {
    const tr = tramosDe(horas, d);
    if (tr.some((t) => aMinutos(t[0]) === aMinutos(t[1]))) { mal.push(d); continue; }
    const s = tr.map((t) => [aMinutos(t[0]), cruzaMedianoche(t) ? 1440 : aMinutos(t[1])]).sort((a, b) => a[0] - b[0]);
    if (s.some((x, i) => i > 0 && x[0] < s[i - 1][1])) mal.push(d);
  }
  return mal;
}
const diasMalTexto = (dias) => dias.map((d) => nombreDia(d).toLowerCase()).join(', ');
const avisoHorarioMal = (dias) => bi(`Revisa ${diasMalTexto(dias)}: hay tramos que se pisan o que abren y cierran a la misma hora.`,
  `Check ${diasMalTexto(dias)}: some time slots overlap or open and close at the same time.`);

/** El horario en una línea: «L–V 9–14, 17–21 · S 10–14 · D cerrado» (como
 * `OpeningHours.summary` en la app). */
function resumenHorario(horas) {
  if (!hayHorario(horas)) return I18N.t('Sin horario');
  const ini = I18N.lang === 'en' ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    : I18N.lang === 'es' ? ['L', 'M', 'X', 'J', 'V', 'S', 'D']
      // Los idiomas nuevos: la abreviatura del navegador («dl.», «lun.», «Mo»).
      : [1, 2, 3, 4, 5, 6, 7].map((d) => new Intl.DateTimeFormat(I18N.locale, { weekday: 'short' }).format(new Date(2026, 8, 13 + d)));
  const cerrado = bi('cerrado', 'closed');
  const hora = (t) => { const m = aMinutos(t); return m % 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` : String(Math.floor(m / 60)); };
  const dia = (d) => { const tr = tramosDe(horas, d); return tr.length ? tr.map((t) => `${hora(t[0])}–${hora(t[1])}`).join(', ') : cerrado; };
  const partes = [];
  let a = 1;
  while (a <= 7) {
    let b = a;
    while (b < 7 && dia(b + 1) === dia(a)) b++;
    const dias = a === b ? ini[a - 1] : b === a + 1 ? `${ini[a - 1]}, ${ini[b - 1]}` : `${ini[a - 1]}–${ini[b - 1]}`;
    partes.push(`${dias} ${dia(a)}`);
    a = b + 1;
  }
  return partes.join(' · ');
}

/** De un apartado de la ficha, solo lo que cambia respecto a como se abrió
 * (como `soloCambios` con las publicaciones y `changedInPart` de la app). */
const soloLoTocado = (antes, ahora) => {
  if (!antes) return ahora;
  const juntas = [['no_fixed_venue', 'address', 'city', 'lat', 'lng'], ['category_id', 'extra_category_ids'], ['adults_only', 'min_age']];
  const cambia = (k) => JSON.stringify(antes[k]) !== JSON.stringify(ahora[k]);
  return Object.fromEntries(Object.entries(ahora)
    .filter(([k]) => (juntas.find((g) => g.includes(k)) || [k]).some(cambia)));
};

/** El editor del horario, el mismo que la app: una tarjeta por día con
 * «Abierto», sus tramos (hasta tres, con las horas a la vista), «+ Tramo» y
 * «Copiar a…» (de lunes a viernes, fin de semana, todos o uno a uno). Un
 * tramo que cierra antes de abrir cruza la medianoche («+1 día»). Devuelve
 * { valor() } con el horario (null = sin horario).
 *
 * Con `vacio` (su pantalla, «Tu ficha › Horario»), sin horario sale el estado
 * vacío común (`vacioEditor`) con «Añadir horario» y dos atajos, como la app
 * (§4zzz-vacios); si no (el alta), el botón pequeño, alineado con el resto. */
function editorHorario(caja, inicial, alCambiar = () => {}, { vacio = false } = {}) {
  let horas = hayHorario(inicial) ? JSON.parse(JSON.stringify(inicial)) : null;
  const cambia = () => alCambiar(horas);
  const pon = (d, tr) => { horas = { ...horas, [String(d)]: tr }; };

  // Lo que cambia al escribir una hora, sin repintar (no se pierde el foco).
  const refresca = () => {
    const mal = diasMalHorario(horas);
    $$('[data-dia]', caja).forEach((el) => el.classList.toggle('mal', mal.includes(+el.dataset.dia)));
    $$('[data-cruza]', caja).forEach((el) => {
      const [d, i] = el.dataset.cruza.split(':').map(Number);
      const t = tramosDe(horas, d)[i];
      el.hidden = !(t && acabaManana(t));
    });
    const aviso = $('[data-h-aviso]', caja);
    if (aviso) { aviso.textContent = mal.length ? avisoHorarioMal(mal) : ''; aviso.hidden = !mal.length; }
  };

  const pinta = () => {
    if (!horas) {
      caja.innerHTML = vacio ? vacioEditor({
        icono: 'schedule',
        titulo: I18N.t('Aún no has puesto tu horario'),
        texto: I18N.t('Sale en tu ficha y dice a la gente si estás abierto ahora. Empieza con uno de estos y cámbialo día a día.'),
        principal: { texto: I18N.t('Añadir horario'), attrs: 'data-h-anadir' },
        atajos: [
          { texto: I18N.t('De lunes a viernes, 9:00–14:00 y 17:00–20:00'), attrs: 'data-h-atajo="lv"' },
          { texto: I18N.t('Todos los días, 12:00–00:00'), attrs: 'data-h-atajo="todos"' },
        ],
      }) : `<p style="margin:0"><button type="button" class="btn sm" data-h-anadir>${esc(I18N.t('Añadir horario'))}</button></p>`;
      const manana = ['09:00', '14:00'];
      const tarde = ['17:00', '20:00'];
      const semana = (f) => Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((d) => [d, f(d)]));
      const empieza = (h) => { horas = h; pinta(); cambia(); $('[data-abierto="1"]', caja)?.focus(); };
      // Lo de siempre: de lunes a viernes mañana y tarde, el sábado por la mañana.
      $('[data-h-anadir]', caja).onclick = () => empieza(semana((d) => (d <= 5 ? [[...manana], [...tarde]] : d === 6 ? [['10:00', '14:00']] : [])));
      $$('[data-h-atajo]', caja).forEach((b) => {
        b.onclick = () => empieza(b.dataset.hAtajo === 'lv'
          ? semana((d) => (d <= 5 ? [[...manana], [...tarde]] : []))
          : semana(() => [['12:00', '00:00']]));
      });
      return;
    }
    const mal = diasMalHorario(horas);
    caja.innerHTML = `<p class="hint" style="margin:0 0 10px">${esc(I18N.t('Cambia las horas en cada tramo. Con «Copiar a…» pasas un día a los demás.'))}</p>
      <div class="hdias">${SEMANA.map(([d]) => {
        const nombre = nombreDia(d);
        const tr = tramosDe(horas, d);
        return `<div class="hdia${mal.includes(d) ? ' mal' : ''}" data-dia="${d}" role="group" aria-label="${esc(nombre)}">
          <div class="hdia-cab"><b>${esc(nombre)}</b><span class="spacer"></span>
            <button type="button" class="btn sm ghost" data-copiar="${d}">${esc(I18N.t('Copiar a…'))}</button>
            <label class="hdia-abierto"><input type="checkbox" data-abierto="${d}" ${tr.length ? 'checked' : ''}><span>${esc(I18N.t('Abierto'))}</span></label></div>
          ${tr.length ? `<div class="htramos">${tr.map((t, i) => `<span class="htramo">
              <input type="time" value="${esc(t[0])}" data-t="${d}:${i}:0" aria-label="${esc(bi(`${nombre}, tramo ${i + 1}: abre a las`, `${nombre}, slot ${i + 1}: opens at`))}">
              <span aria-hidden="true">–</span>
              <input type="time" value="${esc(t[1])}" data-t="${d}:${i}:1" aria-label="${esc(bi(`${nombre}, tramo ${i + 1}: cierra a las`, `${nombre}, slot ${i + 1}: closes at`))}">
              <small class="muted" data-cruza="${d}:${i}" ${acabaManana(t) ? '' : 'hidden'}>${esc(I18N.t('+1 día'))}</small>
              ${tr.length > 1 ? `<button type="button" class="btn sm ghost htramo-quitar" data-quitar="${d}:${i}" aria-label="${esc(bi(`Quitar el tramo ${t[0]}–${t[1]}`, `Remove the time slot ${t[0]}–${t[1]}`))}">${ms('cancel')}</button>` : ''}
            </span>`).join('')}
            ${tr.length < 3 ? `<button type="button" class="btn sm ghost" data-tramo="${d}">+ ${esc(I18N.t('Tramo'))}</button>` : ''}</div>`
          : `<p class="muted" style="margin:6px 0 0">${esc(I18N.t('Cerrado'))}</p>`}
        </div>`;
      }).join('')}</div>
      <p class="err" role="alert" data-h-aviso ${mal.length ? '' : 'hidden'}>${mal.length ? esc(avisoHorarioMal(mal)) : ''}</p>
      <p style="margin:6px 0 0"><button type="button" class="btn sm ghost" data-h-quitar>${esc(I18N.t('Quitar horario'))}</button></p>`;

    $$('[data-abierto]', caja).forEach((c) => { c.onchange = () => {
      pon(+c.dataset.abierto, c.checked ? [['09:00', '14:00']] : []);
      pinta(); cambia();
      $(`[data-abierto="${c.dataset.abierto}"]`, caja)?.focus();
    }; });
    $$('[data-t]', caja).forEach((inp) => {
      const al = () => {
        if (!/^\d{1,2}:\d{2}$/.test(inp.value)) return;
        const [d, i, k] = inp.dataset.t.split(':').map(Number);
        const tr = tramosDe(horas, d).map((t) => [...t]);
        tr[i][k] = inp.value.slice(0, 5);
        pon(d, tr); refresca(); cambia();
      };
      inp.oninput = al; inp.onchange = al;
    });
    $$('[data-quitar]', caja).forEach((b) => { b.onclick = () => {
      const [d, i] = b.dataset.quitar.split(':').map(Number);
      pon(d, tramosDe(horas, d).filter((_, j) => j !== i));
      pinta(); cambia();
      $(`[data-tramo="${d}"]`, caja)?.focus();
    }; });
    $$('[data-tramo]', caja).forEach((b) => { b.onclick = () => {
      const d = +b.dataset.tramo;
      const tr = tramosDe(horas, d);
      // Un tramo más: empieza 3 h después de donde acaba el último.
      const fin = tr.length ? aMinutos(tr[tr.length - 1][1]) : 9 * 60 - 180;
      pon(d, [...tr, [deMinutos((fin + 180) % 1440), deMinutos((fin + 420) % 1440)]]);
      pinta(); cambia();
      const nuevos = $$(`[data-t^="${d}:"]`, caja);
      nuevos[nuevos.length - 2]?.focus();
    }; });
    $$('[data-copiar]', caja).forEach((b) => { b.onclick = () => copiarDia(+b.dataset.copiar); });
    $('[data-h-quitar]', caja).onclick = () => { horas = null; pinta(); cambia(); $('[data-h-anadir]', caja)?.focus(); };
  };

  async function copiarDia(desde) {
    const otros = SEMANA.map(([d]) => d).filter((d) => d !== desde);
    const atajos = [['De lunes a viernes', [1, 2, 3, 4, 5]], ['Fin de semana', [6, 7]], ['Todos', [1, 2, 3, 4, 5, 6, 7]]];
    const pendiente = modal({
      title: bi(`Copiar el horario del ${nombreDia(desde).toLowerCase()} a`, `Copy ${nombreDia(desde)} to`),
      html: `<div class="hcopia-atajos">${atajos.map(([t, dias]) => `<button type="button" class="btn sm" data-atajo="${dias.join(',')}">${esc(I18N.t(t))}</button>`).join('')}</div>`,
      fields: otros.map((d) => ({ type: 'checkbox', name: `d${d}`, label: nombreDia(d), value: false })),
      submit: I18N.t('Copiar'),
    });
    const dlg = $('#modal');
    $$('[data-atajo]', dlg).forEach((a) => { a.onclick = () => {
      const dias = a.dataset.atajo.split(',').map(Number);
      otros.forEach((d) => { const c = dlg.querySelector(`[name=d${d}]`); if (c) c.checked = dias.includes(d); });
    }; });
    I18N.translate(dlg);
    const r = await pendiente;
    const b = $(`[data-copiar="${desde}"]`, caja);
    if (!r) { b?.focus(); return; }
    const destino = otros.filter((d) => r[`d${d}`]);
    if (!destino.length) { b?.focus(); return; }
    const tr = tramosDe(horas, desde);
    destino.forEach((d) => pon(d, tr.map((t) => [...t])));
    pinta(); cambia();
    $(`[data-copiar="${desde}"]`, caja)?.focus();
    toast(bi(`Copiado a ${destino.length === 1 ? nombreDia(destino[0]).toLowerCase() : `${destino.length} días`}`,
      `Copied to ${destino.length === 1 ? nombreDia(destino[0]) : `${destino.length} days`}`));
  }

  pinta();
  return { valor: () => (horas ? JSON.parse(JSON.stringify(horas)) : null) };
}

// ── Lo que tiene cada apartado ──────────────────────────────────────────────
const obligatorioTxt = () => (I18N.lang === 'en' ? KL_VALIDA.MSG.en : KL_VALIDA.MSG.es).obligatorio;
const pareceCorreo = (v) => !v || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);

/** «¿Es tu negocio?» al dar de alta (P07, A-98, como la app): con uno
 * verificado parecido muy cerca, se ofrece reclamarlo. True si se sigue. Una
 * base sin P07 (o sin red) no frena el alta. */
async function sigueSinParecidos(A) {
  const clave = `${A.name}|${A.punto?.lat}|${A.punto?.lng}|${A.city}`;
  if (A.parecidosVistos === clave) return true;
  const lista = await rpc('business_signup_similar', { p_name: A.name.trim(), p_lat: A.punto?.lat ?? null, p_lng: A.punto?.lng ?? null, p_city: A.city.trim() }).catch(() => []);
  A.parecidosVistos = clave;
  if (!lista?.length) return true;
  const r = await modal({
    title: I18N.t('¿Es tu negocio?'),
    intro: esc(I18N.t('Ya hay en Klendar un negocio parecido muy cerca. Si es el tuyo, reclámalo en vez de dar de alta otro.')),
    html: `<ul class="lista-parecidos">${lista.map((b) => `<li><b>${esc(b.name)}</b> <span class="muted">${esc([b.address, b.city].filter(Boolean).join(' · '))}${b.has_owner ? ` · ${esc(I18N.t('Ya tiene propietario: al reclamarlo le avisamos.'))}` : ''}</span>
      <a class="btn sm ghost" href="/cuenta/reclamar/${encodeURIComponent(b.id)}${I18N.lang === 'es' ? '' : `?lang=${I18N.lang}`}">${esc(I18N.t('Es el mío'))}</a></li>`).join('')}</ul>`,
    submit: I18N.t('No, es otro'),
  });
  return r !== null;
}

/** Nombre, categoría (el selector de toda la web) y de qué va. */
const htmlBasico = (d) => `
  <label class="f full"><span>Nombre del negocio *</span><input name="name" maxlength="80" required placeholder="Ej. La Taberna del Gato" value="${esc(d.name || '')}"></label>
  <label class="f full"><span>Categoría *</span><span data-campo-cat></span></label>
  ${Array.isArray(d.extra_category_ids) ? `<div class="f full"><span>Otras categorías <small>(opcional)</small></span><span data-campo-cat-extra></span>
    <small class="muted">Hasta 2 más si tu negocio es varias cosas (un bar que también es restaurante). Ves las herramientas de todas y te encuentran por cualquiera; en el mapa y en las tarjetas sale la principal.</small></div>` : ''}
  <label class="f full"><span>De qué va <small>(¿qué ofrece tu negocio? ¿qué lo hace especial?)</small></span><textarea name="description" maxlength="500" rows="4">${esc(d.description || '')}</textarea></label>`;

/** Dirección, ciudad y el punto en el mapa. Con «No tengo local fijo»
 * (organizador: fiestas, promotoras), sin dirección: el punto es la zona
 * donde organiza (su ciudad) y cada evento lleva su sitio (tanda C). */
const htmlDonde = (d) => {
  const SAf = globalThis.KlendarArtistas.t(I18N.lang);
  const sin = !!d.sin_local;
  // En el alta que empezó en «¿Qué vas a dar de alta?» ya se sabe (un local
  // u «Organizo eventos o actividades»): la casilla, oculta (§4zzz-altatres).
  const casilla = `<input type="checkbox" name="no_fixed_venue" ${sin ? 'checked' : ''}${d.elegido ? ' hidden style="display:none"' : ''}>`;
  return `
  ${d.elegido ? casilla : `<label class="f full casilla">${casilla}<span>${esc(SAf.noVenue)}</span></label>`}
  <label class="f full" data-dir${sin ? ' hidden' : ''}><span>Dirección *</span><input name="address" maxlength="120" required placeholder="Calle y número" value="${esc(d.address || '')}"></label>
  <label class="f full"><span>Ciudad *</span><input name="city" maxlength="60" required value="${esc(d.city || '')}"></label>
  <div class="full" data-punto-caja>
    <p class="zona-t" data-zona-t${sin ? '' : ' hidden'}><b>${esc(SAf.zoneLabel)} *</b></p>
    <p class="mapa-botones"><button class="btn sm" type="button" data-buscar>${ms('location_on')}Buscar en el mapa</button>
      <button class="btn sm" type="button" data-aqui${sin ? ' hidden' : ''}>Estoy en el local</button></p>
    <p class="muted" data-punto-txt style="margin:0 0 8px">${esc(textoPunto(sin, !!d.punto))}</p>
    <div class="mapa" data-mapa></div>
  </div>`;
};
/** Lo que se dice junto al mapa. */
function textoPunto(sinLocal, marcado) {
  if (sinLocal) return globalThis.KlendarArtistas.t(I18N.lang).zoneHint;
  return I18N.t(marcado ? 'Ubicación marcada. Si no es exacta, arrastra la chincheta.' : 'Marca dónde está la puerta: la gente te encuentra por la distancia.');
}
/** ¿Está marcado «No tengo local fijo»? */
const sinLocalFijo = (f) => !!f.elements.no_fixed_venue?.checked;
/** Al marcar o desmarcar «No tengo local fijo»: fuera (o de vuelta) la
 * dirección, «Estoy en el local», el horario y «Cómo es tu local»; el punto
 * pasa a ser la «Zona donde organizas». */
function pintaSinLocal(f, est) {
  const sin = sinLocalFijo(f);
  const caja = f.closest('form') || f;
  $$('[data-dir], [data-aqui], [data-con-local]', caja).forEach((x) => { x.hidden = sin; });
  $$('[data-zona-t]', caja).forEach((x) => { x.hidden = !sin; });
  const txt = $('[data-punto-txt]', caja);
  if (txt && !txt.classList.contains('err')) txt.textContent = textoPunto(sin, !!est?.punto);
  if (sin && f.elements.address) KL_CAMPO(f.elements.address, null);
}

/** Teléfono, web, correo de contacto (lo ve la gente) y redes. */
const htmlContacto = (d) => `
  <label class="f"><span>Teléfono</span><input name="phone" maxlength="20" inputmode="tel" placeholder="+34 600 000 000" value="${esc(d.phone || '')}"></label>
  <label class="f"><span>Web</span><input name="website" type="url" placeholder="https://" value="${esc(d.website || '')}"></label>
  <label class="f full"><span>Correo de contacto <small>(lo ven los clientes: mejor uno del negocio que el tuyo personal)</small></span><input name="contact_email" type="email" maxlength="254" placeholder="hola@tunegocio.com" value="${esc(d.contact_email || '')}"></label>
  <label class="f"><span>Instagram</span><input name="instagram" placeholder="@usuario" value="${esc(d.instagram || '')}"></label>
  <label class="f"><span>TikTok</span><input name="tiktok" placeholder="@usuario" value="${esc(d.tiktok || '')}"></label>
  <label class="f"><span>Facebook</span><input name="facebook" value="${esc(d.facebook || '')}"></label>`;

// ── «Reservar y pedir»: los enlaces de la ficha ─────────────────────────────
// Lo mismo que la app: «Reservar» (TheFork, Booksy…), «Pedir a domicilio»
// (Glovo, Just Eat…), «Pedir en el local» (pedidos desde la mesa o la app del
// negocio; la carta va aparte) y uno libre con su nombre. Solo https, hasta 8,
// en el orden en que se ven. Se guardan con el «Guardar» de «Contacto y
// redes» (`set_business_links`, después de `update_business`). Las reglas
// (`assets/enlaces.js`) son las de la base.
const KEn = globalThis.KlendarEnlaces;
/** La dirección, corta: sin https://, sin «www.» y sin la barra del final. */
const enlaceCorto = (u) => {
  const x = String(u || '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
  return x.length > 42 ? `${x.slice(0, 40)}…` : x;
};
const nombreEnlace = (l) => (l.kind === 'other' ? String(l.label || '') : KEn.nombreTipo(l.kind, I18N.lang));

const htmlEnlaces = (lista) => `<h2 class="alta-sub" id="enlacesTit" tabindex="-1">Reservar y pedir</h2>
  <p class="muted" style="margin:0 0 10px">Reservar: TheFork, Booksy, Treatwell, CoverManager, tu web… Pedir a domicilio: Glovo, Just Eat, Uber Eats… Pedir en el local: tu sistema de pedidos desde la mesa o tu app (la carta va aparte, en «Carta»).</p>
  ${lista.length ? `<ul class="enlaces-lista" aria-labelledby="enlacesTit">${lista.map((l, i) => {
    const nombre = nombreEnlace(l);
    return `<li>${KEn.icono(l, 20)}<span class="enl-txt"><b>${esc(nombre)}</b><small>${esc(enlaceCorto(l.url))}</small></span>
      <span class="enl-acc"><button type="button" class="btn sm ghost" data-enl-sube="${i}" ${i === 0 ? 'disabled' : ''} aria-label="${esc(bi(`Subir «${nombre}»`, `Move “${nombre}” up`))}">↑</button>
        <button type="button" class="btn sm ghost" data-enl-baja="${i}" ${i === lista.length - 1 ? 'disabled' : ''} aria-label="${esc(bi(`Bajar «${nombre}»`, `Move “${nombre}” down`))}">↓</button>
        <button type="button" class="btn sm ghost" data-enl-quitar="${i}" aria-label="${esc(bi(`Quitar «${nombre}»`, `Remove “${nombre}”`))}">${esc(I18N.t('Quitar'))}</button></span></li>`;
  }).join('')}</ul>` : `<p class="muted" style="margin:0 0 8px">${esc(I18N.t('Todavía no has puesto ningún enlace.'))}</p>`}
  ${lista.length < KEn.MAX_ENLACES
    ? `<p style="margin:8px 0 0"><button type="button" class="btn sm" data-enl-anadir>${esc(I18N.t('Añadir enlace'))}</button> <span class="muted small">${esc(bi(`Hasta ${KEn.MAX_ENLACES}.`, `Up to ${KEn.MAX_ENLACES}.`))}</span></p>`
    : `<p class="muted" style="margin:8px 0 0">${esc(I18N.t('Como mucho 8 enlaces.'))}</p>`}`;

/** Pide un enlace nuevo (tipo, dirección y, solo en «Otro», su nombre). Lo
 * comprueba como la base; si algo falla, lo dice y vuelve a preguntar con lo
 * escrito. null si se cancela. */
async function pideEnlace(lista) {
  let val = { kind: 'book', url: '', label: '' };
  for (;;) {
    const pendiente = modal({
      title: I18N.t('Añadir enlace'),
      fields: [
        { type: 'select', name: 'kind', label: I18N.t('Tipo'), value: val.kind,
          options: KEn.TIPOS.map((k) => [k, KEn.nombreTipo(k, I18N.lang)]) },
        { name: 'url', label: I18N.t('Dirección'), value: val.url, placeholder: 'https://', maxlength: 500 },
        { name: 'label', label: I18N.t('Nombre'), value: val.label, maxlength: 30, placeholder: bi('Ej. Tarjeta regalo', 'E.g. Gift card') },
      ],
      submit: I18N.t('Añadir'),
    });
    const dlg = $('#modal');
    const tipo = dlg.querySelector('[name=kind]');
    const caja = dlg.querySelector('[name=label]').closest('label');
    const ver = () => { caja.hidden = tipo.value !== 'other'; };
    tipo.onchange = ver;
    ver();
    I18N.translate(dlg);
    const r = await pendiente;
    if (!r) return null;
    val = r;
    const l = { kind: r.kind, url: KEn.normaliza(r.url), ...(r.kind === 'other' ? { label: r.label.replace(/\s+/g, ' ').trim() } : {}) };
    const e = KEn.error(l);
    if (e) { toast(friendly(e), true); continue; }
    if (lista.some((x) => x.url.toLowerCase() === l.url.toLowerCase())) { toast(I18N.t('Ese enlace ya está en la lista.'), true); continue; }
    return l;
  }
}

/** Los botones de la lista de enlaces (`caja` se repinta sola). */
function activaEnlaces(caja, lista, alCambiar = () => {}) {
  const pinta = (foco) => {
    caja.innerHTML = htmlEnlaces(lista);
    I18N.translate(caja);
    $$('[data-enl-sube]', caja).forEach((b) => { b.onclick = () => {
      const i = +b.dataset.enlSube;
      [lista[i - 1], lista[i]] = [lista[i], lista[i - 1]];
      pinta(`[data-enl-sube="${i - 1}"]`); alCambiar();
    }; });
    $$('[data-enl-baja]', caja).forEach((b) => { b.onclick = () => {
      const i = +b.dataset.enlBaja;
      [lista[i + 1], lista[i]] = [lista[i], lista[i + 1]];
      pinta(`[data-enl-baja="${i + 1}"]`); alCambiar();
    }; });
    $$('[data-enl-quitar]', caja).forEach((b) => { b.onclick = () => {
      lista.splice(+b.dataset.enlQuitar, 1);
      pinta('[data-enl-anadir]'); alCambiar();
    }; });
    const anadir = $('[data-enl-anadir]', caja);
    if (anadir) anadir.onclick = async () => {
      const l = await pideEnlace(lista);
      if (l) { lista.push(l); alCambiar(); }
      pinta('[data-enl-anadir]');
    };
    if (foco) {
      const el = $(foco, caja);
      (el && !el.disabled ? el : $('[data-enl-anadir]', caja))?.focus();
    }
  };
  pinta();
}

/** El NIF/CIF: para comprobar que el negocio es tuyo; no se publica. */
const htmlKlendar = (d) => `
  <p class="muted full" style="margin:0">Lo usamos para comprobar que el negocio es tuyo. No sale en tu ficha ni lo ve nadie fuera de Klendar.</p>
  <label class="f"><span>NIF / CIF</span><input name="tax_id" maxlength="20" placeholder="B12345678" value="${esc(d.tax_id || '')}"></label>`;

const htmlMayores = (d) => (d.para_ir ? htmlEdadLocal(d) : '');

/** «Edad mínima» del local (con «Para ir»): la de todas sus publicaciones
 * (cada una la puede subir, no bajar). +21 o +25: la mira el local en la
 * puerta (Edad 18, 9-12). */
const htmlEdadLocal = (d) => {
  const M = KlendarMarcas.t(I18N.lang);
  const e = KlendarMarcas.edadDe(false, d.para_ir.min_age);
  return `
  <div class="full"><p class="f-tit">${esc(M.minAge)}</p>
    <div class="sitio-ops" role="radiogroup" aria-label="${esc(M.minAge)}">
      ${[['', M.ageAny, ''], ...KlendarMarcas.EDADES.map((n) => [String(n), M.ageBadge(n), M.ageA11y(n)])].map(([val, txt, a11y]) =>
    `<label class="sitio-op"><input type="radio" name="min_age" value="${val}" ${String(e ?? '') === val ? 'checked' : ''}><span${a11y ? ` aria-label="${esc(a11y)}"` : ''}>${esc(txt)}</span></label>`).join('')}
    </div>
    <p class="muted" style="margin:6px 0 0" data-edad-ayuda></p></div>`;
};

/** «Cómo es tu local» › «Para ir»: vestimenta (sin «Temática», que es de
 * cada publicación), «No se permite…» y música. Lo lleva cada publicación
 * salvo que lo cambie o sea en otro sitio. */
const htmlParaIrLocal = (pi) => {
  const M = KlendarMarcas.t(I18N.lang);
  const K = KlendarMarcas;
  const varios = (name, lista, actuales, etiqueta) => `<div class="sitio-ops" role="group" aria-label="${esc(etiqueta)}">
      ${lista.map(([k, txt]) => `<label class="sitio-op"><input type="checkbox" name="${name}" value="${k}" ${(actuales || []).includes(k) ? 'checked' : ''}><span>${esc(txt)}</span></label>`).join('')}</div>`;
  return `
  <div class="full pi-local"><h3 class="f-tit" style="margin:4px 0 4px">${esc(M.paraIr)}</h3>
    <p class="muted" style="margin:0 0 10px">${esc(M.venueHint)}</p>
    <p class="f-tit">${esc(M.dress)}</p>
    <div class="sitio-ops" role="radiogroup" aria-label="${esc(M.dress)}">
      ${[['', M.priceNone], ...K.VESTIMENTA.filter((k) => k !== 'themed').map((k) => [k, M.dressOpt[k]])].map(([k, txt]) =>
    `<label class="sitio-op"><input type="radio" name="pi_dress" value="${k}" ${(pi.dress_code || '') === k ? 'checked' : ''}><span>${esc(txt)}</span></label>`).join('')}
    </div>
    <p class="f-tit" style="margin-top:12px">${esc(M.banned)}</p>
    ${varios('pi_banned', K.PROHIBIDO.map((k) => [k, M.bannedOpt[k]]), pi.dress_banned, M.banned)}
    <p class="f-tit" style="margin-top:12px">${esc(M.music)}</p>
    ${varios('pi_music', K.MUSICA.map((k) => [k, M.musicOpt[k]]), pi.music_styles, M.music)}
  </div>`;
};

/** ¿«Alérgenos y dietas» en «Cómo es tu local»? Si su tipo de negocio lo
 * lleva (`features.diets` de sus categorías, migración 20261275100000 de la
 * app; sin saberlo, sí, como antes) o si ya tiene alguno marcado. Lo mismo
 * que `dietsFitDraft` en la app. */
const dietasCaben = (ids, cats, sitio) => {
  if ((sitio || []).some((k) => DIETAS_PANEL.includes(k))) return true;
  const mias = (cats || []).filter((c) => (ids || []).includes(c.id));
  return !mias.length || mias.some((c) => c?.features?.diets !== false);
};

/** «Cómo es tu local»: El sitio, el rango de precio y «¿Hay sitio ahora?»
 * (`extra` = { precio, aforo, dietas }), como el apartado de la app. */
const htmlSitio = (sitio, extra = {}) => {
  const M = KlendarMarcas.t(I18N.lang);
  const opSitio = ([k, nombre, icono]) => `<label class="sitio-op"><input type="checkbox" name="sitio" value="${k}" ${sitio.includes(k) ? 'checked' : ''}><span>${ms(icono)}${esc(I18N.t(nombre))}</span></label>`;
  const precio = Number(extra.precio) || 0;
  return `
  <p class="muted full" style="margin:0">Marca lo que tenga tu local: sale en tu ficha y la gente lo puede buscar en los filtros.</p>
  <div class="sitio-ops full" role="group" aria-label="${esc(I18N.t('Cómo es tu local'))}">
    ${SITIO_PANEL.filter(([k]) => !DIETAS_PANEL.includes(k)).map(opSitio).join('')}
  </div>
  ${extra.dietas === false ? '' : `<div class="full"><h3 class="f-tit" id="dietasTit" style="margin:4px 0 4px">Alérgenos y dietas</h3>
    <p class="muted" style="margin:0 0 10px">Márcalo solo si lo ofreces siempre. «Sin gluten» y «Apto para celíacos» son menciones reguladas: las declaras tú, bajo tu responsabilidad.</p>
    <div class="sitio-ops" role="group" aria-labelledby="dietasTit">
      ${SITIO_PANEL.filter(([k]) => DIETAS_PANEL.includes(k)).map(opSitio).join('')}
    </div></div>`}
  <div class="full"><p class="f-tit">${esc(M.priceTitle)}</p>
    <div class="sitio-ops" role="radiogroup" aria-label="${esc(M.priceTitle)}">
      ${[0, 1, 2, 3, 4].map((n) => `<label class="sitio-op"><input type="radio" name="price_level" value="${n || ''}" ${precio === n ? 'checked' : ''}><span${n ? ` aria-label="${esc(`${KlendarMarcas.simbolo(n)}, ${KlendarMarcas.significado(n, I18N.lang)}`)}"` : ''}>${esc(n ? KlendarMarcas.simbolo(n) : M.priceNone)}</span></label>`).join('')}
    </div>
    <p class="muted" style="margin:6px 0 0">${esc(M.priceHint)}</p></div>
  <label class="f full casilla"><input type="checkbox" name="crowd_enabled" ${extra.aforo ? 'checked' : ''}>
    <span>${esc(M.crowdTitle)} <small class="muted">${esc(M.crowdSettingHint)}</small></span></label>`;
};

/** Logo, portada y las fotos del local. `est` = { logo, portada, galeria }. */
const htmlFotos = (est) => `
  <p class="muted full" style="margin:0">${bi('La <b>portada</b> sale arriba del todo en tu ficha; el <b>logo</b>, redondo y pequeño en Descubre, el mapa y los resultados. Las fotos del local, en tu ficha.',
    'The <b>cover</b> goes at the very top of your page; the <b>logo</b>, small and round in Discover, the map and results. Photos of the place, on your page.')}</p>
  <div class="full fotos-ficha">
    <div class="foto-hueco"><span class="foto-tit">Portada</span>
      ${est.portada ? `<img class="foto-portada" src="${esc(est.portada)}" alt="">` : `<div class="foto-portada vacia">${ms('photo_camera')}</div>`}
      <div class="foto-acc"><button class="btn sm" type="button" data-foto="cover">${est.portada ? 'Cambiar portada' : 'Poner portada'}</button>
        ${est.portada ? '<button class="btn sm ghost" type="button" data-foto-quitar="cover">Quitar</button>' : ''}</div></div>
    <div class="foto-hueco"><span class="foto-tit">Logo</span>
      ${est.logo ? `<img class="foto-logo" src="${esc(est.logo)}" alt="">` : `<div class="foto-logo vacia">${ms('photo_camera')}</div>`}
      <div class="foto-acc"><button class="btn sm" type="button" data-foto="logo">${est.logo ? 'Cambiar logo' : 'Poner logo'}</button>
        ${est.logo ? '<button class="btn sm ghost" type="button" data-foto-quitar="logo">Quitar</button>' : ''}</div></div>
  </div>
  <div class="full"><h3 style="margin:6px 0 4px">Fotos del local</h3>
    <p class="muted" style="margin:0 0 10px">Hasta 12 fotos: el local, el ambiente, lo que haces. Se ven en tu ficha.</p>
    <div class="thumbs">${est.galeria.map((u, i) => `<div class="thumb"><img src="${esc(KFotos.mini(u))}" data-original="${esc(u)}" alt="">
      <button class="btn sm bad ghost" type="button" data-gal-quitar="${i}">Quitar</button></div>`).join('')}</div>
    ${est.galeria.length < TOPE.galeria
      ? `<p style="margin:10px 0 0"><button class="btn sm" type="button" data-foto="gallery">Añadir fotos</button> <span class="muted small">${esc(topeHasta(TOPE.galeria))}</span></p>`
      : `<p class="muted" style="margin:10px 0 0">${esc(topeLleno(TOPE.galeria))}</p>`}</div>`;

/** Sube fotos y las deja en `est` (no las guarda en la ficha: eso lo hace
 * «Guardar» o el alta). Antes del alta van a la carpeta personal
 * (`avatars/<uid>/<carpeta>/…`), la única en la que Storage deja escribir. */
function activaFotos(caja, est, alCambiar, alta = false) {
  $$('[data-foto]', caja).forEach((btn) => { btn.onclick = () => {
    const que = btn.dataset.foto;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = que === 'gallery';
    input.onchange = async () => {
      const elegidas = que === 'gallery' ? caben(input.files, est.galeria.length, TOPE.galeria) : [...input.files].slice(0, 1);
      if (!elegidas.length) return;
      btn.disabled = true;
      const nuevas = [];
      try {
        for (const elegida of elegidas) {
          const f = await KFotos.reduce(elegida, que === 'logo' ? KFotos.TAM.logo : KFotos.TAM.foto);
          if (f.size > 5 * 1024 * 1024) { toast('Esa foto pesa más de 5 MB.', true); continue; }
          const ext = (f.name.split('.').pop() || 'jpg').toLowerCase();
          const path = alta ? `avatars/${ME.id}/${que}/${crypto.randomUUID()}.${ext}` : `${BIZ.id}/${que}-${crypto.randomUUID()}.${ext}`;
          await KFotos.subeMiniatura(path, f, (r, b) => sb.storage.from(BUCKET).upload(r, b, { contentType: 'image/jpeg' }));
          const { error } = await sb.storage.from(BUCKET).upload(path, f, { contentType: f.type });
          if (error) { toast(friendly(error.message), true); continue; }
          nuevas.push(sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
        }
      } finally { btn.disabled = false; }
      if (!nuevas.length) return;
      if (que === 'logo') est.logo = nuevas[0];
      else if (que === 'cover') est.portada = nuevas[0];
      else est.galeria = [...est.galeria, ...nuevas];
      alCambiar(`[data-foto="${que}"]`);
    };
    input.click();
  }; });
  $$('[data-foto-quitar]', caja).forEach((b) => { b.onclick = () => {
    if (b.dataset.fotoQuitar === 'logo') est.logo = ''; else est.portada = '';
    alCambiar(`[data-foto="${b.dataset.fotoQuitar}"]`);
  }; });
  $$('[data-gal-quitar]', caja).forEach((b) => { b.onclick = () => {
    est.galeria = est.galeria.filter((_, j) => j !== +b.dataset.galQuitar);
    alCambiar('[data-foto="gallery"]');
  }; });
}

/** El mapa de «Dónde está»: «Buscar en el mapa», «Estoy en el local» y la
 * chincheta. Lo que se rellena solo desde el mapa se vuelve a rellenar si se
 * mueve; lo escrito a mano no se toca. `est.punto` = { lat, lng } o null. */
async function activaDonde(caja, f, est, alCambiar = () => {}) {
  const txt = $('[data-punto-txt]', caja);
  const autoRellena = (campo, valor) => {
    const el = f.elements[campo];
    if (!valor || !el) return;
    if (!el.value.trim() || el.dataset.auto === el.value) {
      el.value = valor;
      el.dataset.auto = valor;
      KL_CAMPO(el, null);
    }
  };
  const marca = async (p, rellenar) => {
    est.punto = { lat: p.lat, lng: p.lng };
    txt.textContent = sinLocalFijo(f) ? textoPunto(true, true) : I18N.t('Ubicación marcada. Si no es exacta, arrastra la chincheta.');
    txt.classList.remove('err');
    if (rellenar) {
      const d = await direccionDe(p.lat, p.lng);
      if (d) { autoRellena('address', d.address); autoRellena('city', d.city); }
    }
    alCambiar();
  };
  const mapa = await mapaPunto($('[data-mapa]', caja), est.punto, (p) => marca(p, true));
  $('[data-buscar]', caja).onclick = async () => {
    const q = [sinLocalFijo(f) ? '' : f.elements.address.value, f.elements.city.value].map((x) => x.trim()).filter(Boolean).join(', ');
    if (!q) { toast(sinLocalFijo(f) ? 'Escribe primero la ciudad.' : 'Escribe primero la dirección y la ciudad.', true); return; }
    const d = await buscaDireccion(q);
    if (!d) { toast('No encontramos esa dirección. Prueba a escribirla de otra forma o marca el punto en el mapa.', true); return; }
    autoRellena('city', d.city);
    // Una ciudad entera se ve más lejos que un portal.
    mapa?.mueve(d, sinLocalFijo(f) ? 11 : undefined);
    marca(d, false);
  };
  $('[data-aqui]', caja).onclick = () => {
    if (!navigator.geolocation) { toast('Este navegador no deja saber dónde estás.', true); return; }
    navigator.geolocation.getCurrentPosition((pos) => {
      const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      mapa?.mueve(p);
      marca(p, true);
    }, () => toast('No hemos podido saber dónde estás. Revisa el permiso de ubicación del navegador.', true),
    { enableHighAccuracy: true, timeout: 12000 });
  };
}

/** Sin chincheta: se intenta con la dirección escrita. Si tampoco, se dice
 * qué falta junto al mapa (`panelFormMissingLocation` en la app). */
async function aseguraPunto(caja, f, est) {
  if (est.punto) return true;
  const q = sinLocalFijo(f) ? f.elements.city.value.trim() : `${f.elements.address.value.trim()}, ${f.elements.city.value.trim()}`;
  const b = await buscaDireccion(q).catch(() => null);
  if (b) { est.punto = { lat: b.lat, lng: b.lng }; return true; }
  const txt = $('[data-punto-txt]', caja);
  txt.textContent = sinLocalFijo(f)
    ? bi('Marca en el mapa tu zona (o pulsa «Buscar en el mapa» con la ciudad escrita).', 'Mark your area on the map (or type the city and tap “Search on the map”).')
    : I18N.t('Marca en el mapa dónde está el local (o pulsa «Buscar en el mapa»).');
  txt.classList.add('err');
  $('[data-buscar]', caja).focus();
  txt.scrollIntoView({ block: 'center', behavior: scrollSuave() });
  return false;
}

/** Marca «Obligatorio» en lo que falta y lleva al primero. `faltan` =
 * [[elemento, mensaje|null]]. Devuelve true si no falta nada. */
function marcaFaltan(faltan) {
  for (const [el, msg] of faltan) if (el) KL_CAMPO(el, msg);
  const primero = faltan.find(([el, msg]) => el && msg);
  if (primero) { primero[0].focus(); return false; }
  return true;
}

const socialDe = (d) => Object.fromEntries(['instagram', 'tiktok', 'facebook']
  .map((k) => [k, String(d[k] || '').trim()]).filter(([, x]) => x));

/** Lo que falta para estar completa, en las mismas ocho cosas que la app
 * (`profileCompleteness`). Un tipo sin carta (un ayuntamiento) no la cuenta,
 * salvo que ya tenga algo puesto (Iván, 18-11). */
function fichaCompleta(b, { sitio, carta }) {
  // Un organizador sin local fijo no tiene horario ni «Cómo es tu local».
  const org = esOrganizador();
  const hayCarta = !!(b.menu_url || (b.menu_images || []).length || (b.menu_files || []).length || (carta || []).length);
  const checks = [
    !!b.logo_url, !!b.cover_image_url, (b.gallery || []).length > 0, !!String(b.description || '').trim(),
    org ? null : hayHorario(b.opening_hours),
    !!(b.phone || b.website || b.contact_email || Object.values(b.social_links || {}).some((x) => String(x || '').trim())),
    org ? null : sitio.length > 0,
    hayCarta || cartaEncaja(b.category_id) ? hayCarta : null,
  ].filter((x) => x !== null);
  return Math.round(checks.filter(Boolean).length * 100 / checks.length);
}

// ── «Tu ficha»: el índice y cada apartado ───────────────────────────────────
/** Las otras categorías del negocio [id] (hasta 2), o null si la base aún no
 * tiene la columna: entonces ni se enseñan ni se mandan. */
let extrasLeidas = null;
async function extrasDeCategoria(id) {
  try {
    const { data, error } = await sb.from('businesses').select('extra_category_ids').eq('id', id).maybeSingle();
    return !error && Array.isArray(data?.extra_category_ids) ? data.extra_category_ids : null;
  } catch { return null; }
}
/** Cuántas más, además de la principal (la base no deja más). */
const MAX_OTRAS_CATEGORIAS = 2;
/** El selector de las otras categorías en [cont], sin la principal. */
function campoOtrasCategorias(cont, d, cats, alCambiar) {
  if (!cont) return;
  KlendarCategorias.campo(cont, {
    cats: cats.filter((c) => c.id !== d.category_id), elegidas: d.extra_category_ids || [], multiple: true, max: MAX_OTRAS_CATEGORIAS,
    lang: I18N.lang, nombre: 'extra_category_ids', titulo: I18N.t('Otras categorías'), vacio: I18N.t('Ninguna'), vacioEsTodas: false,
    alCambiar: (ids) => { d.extra_category_ids = ids.filter((x) => x !== d.category_id); if (alCambiar) alCambiar(); },
  });
}

let paraIrLeido = null;
async function datosFicha() {
  const [{ data: b }, cats, privado, carta, enlaces, info] = await Promise.all([
    sb.from('businesses').select('id, name, description, category_id, address, city, phone, website, contact_email, social_links, logo_url, cover_image_url, gallery, opening_hours, kitchen_hours, adults_only, amenities, moments, price_level, crowd_enabled, menu_url, menu_images').eq('id', BIZ.id).maybeSingle(),
    CATS.length ? CATS : sb.from('categories').select('*').order('position', { ascending: true }).then(({ data }) => data || []),
    // El NIF no se puede leer de la tabla (no es público): lo da
    // `business_private` a quien gestiona.
    rpc('business_private', { p_id: BIZ.id }).catch(() => null),
    rpc('business_menu', { p_business: BIZ.id }).catch(() => null),
    // Los enlaces de «Reservar y pedir» y los archivos de la carta.
    rpc('business_links', { p_id: BIZ.id }).catch(() => null),
    // «Qué pedir aquí» (pedir.js; migración 20261233100000).
    rpc('business_ficha_info', { p_business: BIZ.id }).catch(() => null),
    // Las otras categorías (migración 20261275100010 de la app): sin la
    // columna, null y no se enseñan.
    extrasDeCategoria(BIZ.id),
    // «Para ir» (migración 20261293100000 de la app): sin las columnas, null
    // y la ficha sale como antes.
    sb.from('businesses').select('dress_code, dress_banned, music_styles, min_age').eq('id', BIZ.id).maybeSingle()
      .then((r) => (r.error ? null : r.data), () => null),
  ]).then((r) => { extrasLeidas = r[6]; paraIrLeido = r[7]; return r; });
  if (b) {
    b.links = Array.isArray(enlaces?.links) ? enlaces.links : [];
    b.menu_files = Array.isArray(enlaces?.menu_files) ? enlaces.menu_files : null;
    b.tax_id = privado?.tax_id || '';
    b.tax_known = !!privado;
    b.amenities = Array.isArray(b.amenities) ? b.amenities : [];
    b.moments = Array.isArray(b.moments) ? b.moments : [];
    b.highlights = Array.isArray(info?.highlights) ? info.highlights : [];
    b.extra_category_ids = extrasLeidas;
    b.para_ir = paraIrLeido;
    PARA_IR_FICHA = Boolean(paraIrLeido);
  }
  return { b, cats, carta };
}

PAGES.ficha = async (v, parte) => {
  if (!gestiona()) { go('/panel/hoy'); return; }
  // Un apartado que no existe (un enlace viejo o mal escrito): el índice.
  if (parte === 'carta') { go('/panel/carta'); return; }
  if (parte && !PARTES_FICHA.some((p) => p[0] === parte) && !['datos', 'entidad'].includes(parte)) { go('/panel/ficha'); return; }
  // El NIF/CIF (en un autónomo, su DNI): solo el propietario (20261284500020), como la app.
  if (parte === 'klendar' && BIZ.role !== 'owner') { go('/panel/ficha'); return; }
  if (parte === 'datos' && !esPropietario()) { go('/panel/ficha'); return; }
  // La edad mínima, solo con «Para ir» (sin +18 desde Edad 18, 9-12).
  if (parte === 'mayores' && !PARA_IR_FICHA) { go('/panel/ficha'); return; }
  // Un organizador sin local fijo no tiene horario ni «Cómo es tu local».
  if (esOrganizador() && ['horario', 'local', 'que-pedir'].includes(parte)) { go('/panel/ficha'); return; }
  const { b, cats, carta } = await datosFicha();
  if (!b) {
    v.innerHTML = `<section class="vacio"><h2>${esc(I18N.t('No hemos podido cargar tu ficha.'))}</h2><div class="vacio-botones"><button class="btn primary" type="button" data-reintentar>${esc(I18N.t('Reintentar'))}</button></div></section>`;
    $('[data-reintentar]', v).onclick = () => route();
    return;
  }
  if (!parte) return indiceFicha(v, b, cats, carta);
  // «Qué pedir aquí»: su propia pantalla (pedir.js).
  if (parte === 'que-pedir') return pedQuePedir(v, carta);
  // «Cuenta de entidad» (entidades.js).
  if (parte === 'entidad') return entFicha(v, b);
  return parteFicha(v, parte, b, cats);
};

function indiceFicha(v, b, cats, carta) {
  const cat = cats.find((c) => c.id === b.category_id);
  const nombreCat = cat ? ((cat.names || {})[I18N.lang] || (cat.names || {})[I18N.pub] || (cat.names || {}).es || cat.slug) : '';
  BIZ.category_id = b.category_id ?? null;
  const pct = fichaCompleta(b, { sitio: b.amenities, carta });
  // La carta, con el nombre de su tipo; sin carta en su tipo y sin nada
  // puesto, ni sale (Iván, 18-11).
  const hayCarta = !!((carta || []).length || b.menu_url || (b.menu_images || []).length || (b.menu_files || []).length);
  const conCarta = hayCarta || cartaEncaja(b.category_id);
  const une = (partes, vacio) => (partes.length ? partes.join(' · ') : I18N.t(vacio));
  const foto = (n) => bi(n === 1 ? '1 foto' : `${n} fotos`, n === 1 ? '1 photo' : `${n} photos`);
  const desc = String(b.description || '').trim().replace(/\s+/g, ' ');
  const redes = Object.entries(b.social_links || {}).filter(([k, x]) => k !== 'web' && String(x || '').trim())
    .map(([k]) => ({ instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook' }[k] || k));
  // Los archivos de la carta (sin `business_links`, las fotos de antes).
  const nFotosCarta = b.menu_files ? b.menu_files.filter((f) => f.kind === 'image').length : (b.menu_images || []).length;
  const nPdfCarta = b.menu_files ? b.menu_files.filter((f) => f.kind === 'pdf').length : 0;
  const sitioNombres = [KlendarMarcas.simbolo(Number(b.price_level)),
    ...SITIO_PANEL.filter(([k]) => b.amenities.includes(k)).map(([, n]) => I18N.t(n)),
    ...b.moments.map((m) => globalThis.KlendarMomentos?.nombre(m, I18N.lang)),
    ...(b.para_ir ? [KlendarMarcas.paraIrResumen({ dress: b.para_ir.dress_code, music: b.para_ir.music_styles }, I18N.lang)] : [])].filter(Boolean);
  const resumen = {
    fotos: une([b.cover_image_url && I18N.t('Portada'), b.logo_url && I18N.t('Logo'), (b.gallery || []).length && foto(b.gallery.length)].filter(Boolean), 'Sin fotos todavía'),
    basico: [nombreCat || (b.category_id ? '' : I18N.t('Sin categoría')), desc || I18N.t('sin descripción')].filter(Boolean).join(' · '),
    donde: esOrganizador()
      ? [globalThis.KlendarArtistas.t(I18N.lang).zoneLabel, b.city].filter(Boolean).join(' · ')
      : [[b.address, b.city].filter(Boolean).join(', '), I18N.t('en el mapa')].filter(Boolean).join(' · '),
    horario: resumenHorario(b.opening_hours),
    contacto: une([b.phone && I18N.t('Teléfono'), b.website && I18N.t('Web'), b.contact_email && I18N.t('Correo'), ...redes,
      b.links.length && bi(b.links.length === 1 ? '1 enlace' : `${b.links.length} enlaces`, b.links.length === 1 ? '1 link' : `${b.links.length} links`)].filter(Boolean), 'Sin teléfono, web ni redes'),
    carta: une([(carta || []).length && bi(carta.length === 1 ? '1 sección' : `${carta.length} secciones`, carta.length === 1 ? '1 section' : `${carta.length} sections`),
      nFotosCarta && foto(nFotosCarta), nPdfCarta && (nPdfCarta === 1 ? '1 PDF' : `${nPdfCarta} PDF`), b.menu_url && I18N.t('Enlace')].filter(Boolean), 'Nada todavía'),
    local: sitioNombres.length ? [...sitioNombres.slice(0, 3), sitioNombres.length > 3 ? `+${sitioNombres.length - 3}` : ''].filter(Boolean).join(', ') : I18N.t('Sin marcar'),
    klendar: !b.tax_known || b.tax_id ? I18N.t('NIF/CIF · no lo ve la gente') : I18N.t('Falta el NIF/CIF'),
    mayores: b.para_ir
      ? (KlendarMarcas.edadDe(false, b.para_ir.min_age) ? KlendarMarcas.t(I18N.lang).ageBadge(KlendarMarcas.edadDe(false, b.para_ir.min_age)) : KlendarMarcas.t(I18N.lang).ageAny)
      : '',
    'que-pedir': une(b.highlights.map((h) => h.title).filter(Boolean), 'Nada todavía'),
  };
  const sinCategoria = !b.category_id;
  const sinDireccion = esOrganizador() ? !b.city : (!b.address || !b.city);
  const fila = (k, titulo, texto, { mal = false, peligro = false, href = null } = {}) => `<a class="indice-fila${peligro ? ' peligro' : ''}" href="${href || `/panel/${k === 'carta' ? 'carta' : `ficha/${k}`}`}">
    <span><b>${esc(I18N.t(titulo))}</b>${texto ? `<small${mal ? ' class="mal"' : ''}>${esc(texto)}</small>` : ''}</span>${ms('chevron_right')}</a>`;

  v.innerHTML = `
    <div class="page-head"><h1>Tu ficha</h1><span class="spacer"></span>
      <a class="btn sm" href="${APP_URL}/b/${esc(BIZ.id)}" target="_blank" rel="noopener">Ver cómo se ve ↗</a></div>
    <div class="ficha-cab">
      ${b.logo_url ? `<img src="${esc(b.logo_url)}" alt="">` : `<span class="ph" aria-hidden="true">${ms('storefront')}</span>`}
      <div><b>${esc(b.name)}</b><span class="muted">${esc([nombreCat, b.city, pct < 100 && bi(`ficha completa al ${pct} %`, `page ${pct}% complete`)].filter(Boolean).join(' · '))}</span></div>
    </div>
    ${sinCategoria || sinDireccion ? `<a class="aviso-falta" href="/panel/ficha/${sinCategoria ? 'basico' : 'donde'}">${ms('cancel')}<span>${esc(I18N.t(sinCategoria ? 'Elige una categoría.' : 'Falta la dirección o la ciudad.'))}</span>${ms('chevron_right')}</a>` : ''}
    <p class="muted" style="margin:0 0 10px">Toca un apartado para cambiarlo. Cada uno se guarda por separado.</p>
    <nav class="card indice" aria-label="${esc(I18N.t('Apartados de la ficha'))}">
      ${PARTES_FICHA.filter(([k]) => !((esOrganizador() || esEntidad()) && ['horario', 'local', 'que-pedir'].includes(k)))
    .filter(([k]) => k !== 'klendar' || BIZ.role === 'owner').filter(([k]) => k !== 'mayores' || PARA_IR_FICHA).filter(([k]) => k !== 'carta' || conCarta)
    .map(([k, titulo]) => fila(k, k === 'carta' ? CARTA_TITULO[TIPOS_CARTA.indexOf(tipoCarta())] : tituloParte(k) || titulo, resumen[k], { mal: (k === 'basico' && sinCategoria) || (k === 'donde' && sinDireccion) })).join('')}
      ${fila('entidad', 'Cuenta de entidad', BIZ.entity?.kind ? entSello(BIZ.entity.kind)
        : BIZ.entity?.application?.status === 'pending' ? I18N.t('Pendiente de comprobar') : I18N.t('Ayuntamiento, asociación u ONG: pídela'))}
    </nav>
    ${esPropietario() ? `<section class="card indice zona-delicada" aria-labelledby="zonaFicha">
      <h2 id="zonaFicha">Zona delicada · solo el propietario</h2>
      ${fila('datos', 'Descargar los datos del negocio', '')}
      ${fila('baja', 'Dar de baja el negocio', I18N.t('Cancelar la suscripción, traspasarlo o eliminarlo'), { peligro: true, href: '/panel/baja' })}
    </section>` : ''}`;
}

async function parteFicha(v, parte, b, cats) {
  const titulo = tituloParte(parte);
  const cab = `<p class="crumbs"><a href="/panel/ficha">← ${esc(I18N.t('Tu ficha'))}</a></p>
    <div class="page-head"><h1>${esc(I18N.t(titulo))}</h1></div>`;

  if (parte === 'datos') {
    v.innerHTML = `${cab}${tarjetaDescarga()}`;
    activaDescarga(v);
    return;
  }

  const redes = b.social_links || {};
  const d = {
    ...b, instagram: redes.instagram || '', tiktok: redes.tiktok || '', facebook: redes.facebook || '', punto: null,
    sin_local: esOrganizador(),
  };
  const est = { logo: b.logo_url || '', portada: b.cover_image_url || '', galeria: [...(b.gallery || [])] };
  // «Reservar y pedir» (solo en «Contacto y redes»): se cambia aquí y se
  // guarda con el mismo «Guardar».
  const enlaces = (b.links || []).map((l) => ({ ...l }));
  let horario = null;
  // Horario de cocina, opcional (migración 20261230100000): sin él, la
  // cocina va con el horario del local. Se guarda aparte (`set_kitchen_hours`).
  let cocina = null;
  let cocinaOn = hayHorario(b.kitchen_hours);
  if (parte === 'donde') {
    // El punto de ahora (la tabla lo guarda como geografía).
    const perfil = await rpc('business_profile', { p_id: BIZ.id }).catch(() => null);
    const actual = Array.isArray(perfil) ? perfil[0] : perfil;
    if (actual && actual.lat != null) d.punto = { lat: actual.lat, lng: actual.lng };
  }

  const cuerpo = {
    fotos: () => htmlFotos(est),
    basico: () => `${htmlBasico(d)}<p class="hint full">Si cambias el nombre, lo revisamos de nuevo. Tu negocio sigue a la vista mientras tanto.</p>`,
    donde: () => `${htmlDonde(d)}<p class="hint full">Si cambias la ciudad o te mudas a más de 1 km, lo revisamos de nuevo. Tu negocio sigue a la vista mientras tanto y lo que tengas publicado se muda contigo.</p>`,
    // Encima, si alguien lo encontró cerrado: el aviso y «Está bien así» (cerrado.js).
    horario: () => `<div class="full" data-cerr-aviso></div><div class="full" data-horario></div>
      <div class="full" data-cocina-caja><label class="opcion"><input type="checkbox" id="cocinaOn" ${cocinaOn ? 'checked' : ''}><span>${esc(bi('La cocina tiene otro horario', 'The kitchen has different hours'))}</span></label>
        <p class="hint">${esc(bi('Opcional. Si no lo pones, la cocina va con el horario del local. Se usa en la ficha, en «Se puede comer ahora» y en el Menú del día.',
    'Optional. If you don’t set it, the kitchen follows the venue’s hours. Used on your page, in “Food served now” and in the daily menu.'))}</p>
        <div data-cocina ${cocinaOn ? '' : 'hidden'}></div></div>`,
    contacto: () => `${htmlContacto(d)}<div class="full enlaces-ficha" data-enlaces></div>`,
    local: () => htmlSitio(b.amenities, { precio: b.price_level, aforo: b.crowd_enabled, dietas: dietasCaben([b.category_id, ...(b.extra_category_ids || [])], cats, b.amenities) }) + pedMomentosHtml(b.moments)
      + (b.para_ir ? htmlParaIrLocal(b.para_ir) : ''),
    klendar: () => htmlKlendar(d),
    mayores: () => htmlMayores(d),
  }[parte];

  // Lo que manda cada apartado (solo lo suyo), como `patchFor` en la app.
  const f = () => $('#parte', v);
  const valores = () => Object.fromEntries(new FormData(f()));
  const patch = () => {
    const x = valores();
    return {
      fotos: () => ({ logo_url: est.logo, cover_image_url: est.portada, gallery: est.galeria }),
      basico: () => ({ name: String(x.name || '').trim(), category_id: x.category_id || null, description: String(x.description || '').trim(),
        ...(Array.isArray(d.extra_category_ids) ? { extra_category_ids: d.extra_category_ids.filter((c) => c !== (x.category_id || d.category_id)) } : {}) }),
      // Sin local fijo, sin dirección (la base la vacía): la ciudad y la zona.
      donde: () => (f().elements.no_fixed_venue?.checked
        ? { city: String(x.city || '').trim(), ...(d.punto ? { lat: d.punto.lat, lng: d.punto.lng } : {}), no_fixed_venue: true }
        : { address: String(x.address || '').trim(), city: String(x.city || '').trim(), ...(d.punto ? { lat: d.punto.lat, lng: d.punto.lng } : {}), no_fixed_venue: false }),
      horario: () => ({ opening_hours: horario ? horario.valor() : null }),
      // (la cocina va aparte; aquí solo para saber si hay cambios sin guardar)
      contacto: () => ({ phone: String(x.phone || '').trim(), website: String(x.website || '').trim(), contact_email: String(x.contact_email || '').trim(), social_links: socialDe(x) }),
      local: () => ({ amenities: $$('[name=sitio]:checked', v).map((c) => c.value).sort(),
        price_level: Number(x.price_level) || null, crowd_enabled: !!f().elements.crowd_enabled.checked,
        moments: pedMomentosDe(v),
        ...(b.para_ir ? { para_ir: { dress: x.pi_dress || null, banned: $$('[name=pi_banned]:checked', v).map((c) => c.value).sort(),
          music: $$('[name=pi_music]:checked', v).map((c) => c.value).sort() } } : {}) }),
      klendar: () => ({ tax_id: String(x.tax_id || '').trim() }),
      // Con «Para ir», la edad mínima (+21 o +25); sin +18 (Edad 18, 9-12).
      mayores: () => (b.para_ir
        ? (() => { const e = Number(x.min_age) || null; return { adults_only: false, min_age: e > 18 && e <= 99 ? e : null }; })()
        : { adults_only: false }),
    }[parte]();
  };

  let inicial = null;
  // Lo que había al abrir, clave a clave: al guardar se manda solo lo tocado
  // (con el apartado abierto en dos sitios, el segundo no borra lo que guardó
  // el primero). Dónde está y las categorías, enteros o nada.
  let alAbrir = null;
  let enlacesAlAbrir = '';
  const pinta = (foco) => {
    v.innerHTML = `${cab}<form id="parte" class="form ficha-form" novalidate>${cuerpo()}
      </form>${barraGuardar('parte')}`;
    I18N.translate(v);
    if (parte === 'basico') {
      KlendarCategorias.campo($('[data-campo-cat]', v), {
        cats, elegidas: [d.category_id], multiple: false, lang: I18N.lang, nombre: 'category_id', titulo: I18N.t('Categoría'),
        alCambiar: (ids) => {
          d.category_id = ids[0];
          KL_CAMPO($('.selcat-campo', v), null);
          // La principal no puede ser también una de las otras.
          if (Array.isArray(d.extra_category_ids)) {
            d.extra_category_ids = d.extra_category_ids.filter((c) => c !== d.category_id);
            campoOtrasCategorias($('[data-campo-cat-extra]', v), d, cats);
          }
        },
      });
      campoOtrasCategorias($('[data-campo-cat-extra]', v), d, cats);
      // Sitio sensible por la categoría: cambiarla no lo quita sin revisión
      // (P07, A-100). Una base sin P07 no dice nada.
      rpc('business_sensitive_info', { p_business: BIZ.id }).then((i) => {
        const txt = !i || i.ok === false ? ''
          : i.in_review ? 'Revisamos el cambio de categoría. Mientras, tu negocio sigue como sitio sensible.'
            : i.by_category ? 'Tu categoría es de las de sitio sensible: no hay lista de habituales ni se cuenta quién viene. Si la cambias a otra que no lo es, sigue así hasta que lo revisemos.' : '';
        const sitio = $('[data-campo-cat]', v)?.closest('.f');
        if (txt && sitio && !$('[data-sensible]', v)) sitio.insertAdjacentHTML('beforeend', `<small class="muted" data-sensible>${esc(I18N.t(txt))}</small>`);
      }, () => null);
    }
    if (parte === 'donde') {
      activaDonde($('[data-punto-caja]', v), f(), d);
      f().elements.no_fixed_venue.addEventListener('change', () => pintaSinLocal(f(), d));
    }
    if (parte === 'horario') {
      // Sin horario: el estado vacío común y, debajo, nada de la cocina (como la app).
      const conHorario = () => { $('[data-cocina-caja]', v).hidden = !horario?.valor(); };
      horario = editorHorario($('[data-horario]', v), horario ? horario.valor() : b.opening_hours, conHorario, { vacio: true });
      conHorario();
      if (typeof cerrAvisoHorario === 'function') cerrAvisoHorario($('[data-cerr-aviso]', v));
      // «Días cerrados» va con el horario (Iván, 3-12, C108): festivos y vacaciones.
      const enlaceCerrados = document.createElement('p');
      enlaceCerrados.className = 'muted';
      enlaceCerrados.innerHTML = `<a href="/panel/cerrados">${esc(I18N.t('Días cerrados'))}</a> · ${esc(I18N.t('Vacaciones, festivos, obras. Esos días no sales como abierto ni salen tus ofertas y eventos de esos días (lo de otros días, sí). Se paga igual.'))}`;
      $('[data-horario]', v).after(enlaceCerrados);
      cocina = editorHorario($('[data-cocina]', v), cocina ? cocina.valor() : (b.kitchen_hours || b.opening_hours));
      $('#cocinaOn', v).onchange = (e) => { cocinaOn = e.target.checked; $('[data-cocina]', v).hidden = !cocinaOn; };
    }
    if (parte === 'fotos') activaFotos(v, est, (sel) => { pinta(sel); });
    if (parte === 'contacto') {
      activaEnlaces($('[data-enlaces]', v), enlaces);
      // C104 (R1): la baldosa «Reservar y pedir» trae `?a=enlaces` y deja la
      // pantalla en esa parte de «Contacto y redes», con su mismo nombre.
      if (new URLSearchParams(location.search).get('a') === 'enlaces') {
        // Al llegar se salta sin animar, cuando ya está todo pintado.
        const tit = $('#enlacesTit', v);
        tit?.focus({ preventScroll: true });
        requestAnimationFrame(() => tit?.scrollIntoView({ block: 'start' }));
      }
    }
    if (parte === 'mayores' && b.para_ir) {
      const M = KlendarMarcas.t(I18N.lang);
      const ayudaEdad = () => {
        const e = Number(new FormData(f()).get('min_age')) || null;
        const el = $('[data-edad-ayuda]', v);
        el.textContent = e ? M.ageHintDoor : '';
        el.hidden = !e;
      };
      f().addEventListener('change', ayudaEdad);
      ayudaEdad();
    }
    f().onsubmit = guardar;
    sinDobleEnvio(v);
    // «Guardar», encendido solo con cambios (antes de saber lo de al abrir, apagado).
    activaGuardar(f(), () => inicial !== null && estado() !== inicial);
    if (foco) $(foco, v)?.focus();
  };

  async function guardar(e) {
    e.preventDefault();
    const form = f();
    const x = valores();
    if (parte === 'basico' && !marcaFaltan([
      [form.elements.name, String(x.name || '').trim().length < 2 ? obligatorioTxt() : null],
      [$('.selcat-campo', v), !x.category_id ? I18N.t('Elige una categoría.') : null],
    ])) return;
    if (parte === 'donde') {
      if (!marcaFaltan([
        [form.elements.address, !sinLocalFijo(form) && !String(x.address || '').trim() ? obligatorioTxt() : null],
        [form.elements.city, !String(x.city || '').trim() ? obligatorioTxt() : null],
      ])) return;
      if (!(await aseguraPunto($('[data-punto-caja]', v), form, d))) return;
    }
    if (parte === 'contacto' && !marcaFaltan([
      [form.elements.contact_email, pareceCorreo(String(x.contact_email || '').trim()) ? null : I18N.t('Ese correo no parece válido.')],
    ])) return;
    if (parte === 'horario') {
      const mal = diasMalHorario(horario.valor());
      if (mal.length) { toast(avisoHorarioMal(mal), true); $('.hdia.mal input', v)?.focus(); return; }
      const malCocina = cocinaOn && cocina ? diasMalHorario(cocina.valor()) : [];
      if (malCocina.length) { toast(avisoHorarioMal(malCocina), true); $('[data-cocina] .hdia.mal input', v)?.focus(); return; }
    }
    try {
      if (parte === 'local') {
        const p = soloLoTocado(alAbrir, patch());
        if ('amenities' in p) await rpc('set_business_amenities', { p_business: BIZ.id, p_amenities: p.amenities });
        if ('price_level' in p || 'crowd_enabled' in p) {
          const { price_level: precio, crowd_enabled: aforo } = patch();
          await rpc('set_business_place_extras', { p_business: BIZ.id, p_price_level: precio, p_crowd_enabled: aforo });
        }
        if ('moments' in p) {
          await rpc('set_business_moments', { p_business: BIZ.id, p_moments: p.moments });
          b.moments = p.moments;
        }
        if (p.para_ir) {
          await rpc('set_business_para_ir', { p_business: BIZ.id, p_dress: p.para_ir.dress, p_dress_banned: p.para_ir.banned, p_music: p.para_ir.music });
        }
      } else {
        const p = soloLoTocado(alAbrir, patch());
        if (Object.keys(p).length) await rpc('update_business', { p_id: BIZ.id, p_patch: p });
        if (parte === 'horario') {
          // Sin horario del local no hay cocina aparte.
          const k = cocinaOn && horario?.valor() && cocina?.valor() ? cocina.valor() : null;
          const r = await rpc('set_kitchen_hours', { p_business: BIZ.id, p_hours: k });
          if (r && r.ok === false) throw new Error(r.error);
          b.kitchen_hours = k;
        }
        if (parte === 'contacto' && JSON.stringify(enlaces) !== enlacesAlAbrir) {
          const guardados = await rpc('set_business_links', { p_business: BIZ.id, p_links: enlaces.map((l) => ({
            ...(l.id ? { id: l.id } : {}), kind: l.kind, url: l.url, ...(l.kind === 'other' ? { label: l.label } : {}) })) });
          if (Array.isArray(guardados)) enlaces.splice(0, enlaces.length, ...guardados);
        }
        // El nombre nuevo, ya en el selector de locales; y la zona, si el
        // punto se ha movido (la base la recalcula igual).
        if (p.name) { BIZ.name = p.name; renderBizPicker(); }
        // Guardar el horario cuenta como revisarlo («Estaba cerrado»).
        if (parte === 'horario' && typeof cerrHorarioGuardado === 'function') await cerrHorarioGuardado();
        // Con o sin local fijo: el menú cambia (sin «Partidos que pones»,
        // «Antes de cerrar», el cartel del local ni «Días cerrados»).
        if (typeof p.no_fixed_venue === 'boolean') { BIZ.no_fixed_venue = p.no_fixed_venue; renderNav('ficha'); }
        if (p.lat != null) { BIZ.time_zone = KZ.porCoordenadas(p.lat, p.lng); TZ = KZ.de(BIZ); }
      }
      inicial = estado();
      GUARDA = null;
      toast('Guardado');
      go('/panel/ficha');
    } catch (err) { toast(friendly(err.message), true); }
  }

  // Lo que hay que guardar (en «Contacto y redes», también los enlaces).
  const estado = () => JSON.stringify(parte === 'contacto' ? [patch(), enlaces]
    : parte === 'horario' ? [patch(), cocinaOn, cocinaOn && cocina ? cocina.valor() : null] : patch());
  pinta();
  inicial = estado();
  alAbrir = patch();
  enlacesAlAbrir = JSON.stringify(enlaces);
  GUARDA = { sucia: () => !!f() && estado() !== inicial };
  f()?.dispatchEvent(new Event('change'));
}

// ── Alta en tres pasos ──────────────────────────────────────────────────────
let ALTA = null;
const altaNueva = () => ({
  name: '', category_id: null, description: '', address: '', city: '', punto: null, horas: null, sitio: [], precio: 0, aforo: false, sin_local: false,
  phone: '', website: '', contact_email: '', instagram: '', tiktok: '', facebook: '', tax_id: '', adults_only: false, terms: false,
  fotos: { logo: '', portada: '', galeria: [] },
});
const altaConAlgo = () => !!ALTA && JSON.stringify(ALTA) !== JSON.stringify(altaNueva());

/** El alta a medias en el navegador (revisión 3-12, A88): si se recarga o
 * se cierra la pestaña no se pierde lo escrito. Por cuenta y 30 días; se
 * borra al enviar el alta, al descartarla y con «Salir sin guardar». Las
 * fotos ya están subidas (se guardan sus direcciones); el documento de una
 * entidad, no (hay que volver a subirlo). Como la app (`RegisterDraftStore`).
 * Sin [guardar], lo lee; con null, lo borra. */
const ALTA_BORRADOR_DIAS = 30;
/** Los de otras cuentas de este navegador que ya han caducado, también fuera
 * (el de [propia] lo mira `altaBorrador`). */
function altaBorradoresViejos(propia) {
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i);
    if (!k || k === propia || !k.startsWith('klendar.altaBorrador.')) continue;
    let at = 0;
    try { at = Number(JSON.parse(localStorage.getItem(k) || 'null')?.at) || 0; } catch { at = 0; }
    if (!(Date.now() - at <= ALTA_BORRADOR_DIAS * 864e5)) localStorage.removeItem(k);
  }
}
function altaBorrador(guardar) {
  if (!ME?.id) return null;
  const k = `klendar.altaBorrador.${ME.id}`;
  try {
    if (guardar === undefined) {
      altaBorradoresViejos(k);
      const crudo = localStorage.getItem(k);
      if (crudo === null) return null;
      let b = null;
      try { b = JSON.parse(crudo); } catch { b = null; }
      if (b && b.at && Date.now() - b.at <= ALTA_BORRADOR_DIAS * 864e5 && b.datos) return b;
      // Caducado (30 días, como dice cookies) o roto: fuera del navegador, no
      // solo sin usar (limpieza RG, revisión legal B-8).
      localStorage.removeItem(k);
      return null;
    }
    if (guardar === null) localStorage.removeItem(k);
    else localStorage.setItem(k, JSON.stringify(guardar));
  } catch { /* sin almacenamiento: como antes */ }
  return null;
}
/** Guarda lo que haya del alta que se está haciendo y por qué paso va. */
function altaGuardaBorrador() {
  const ruta = currentRoute();
  if (ruta[0] !== 'alta') return;
  if (ruta[1] === 'entidad') {
    if (!ALTA_ENT || JSON.stringify({ ...ALTA_ENT, punto: null }) === JSON.stringify(entAltaNueva())) return;
    const { proof_path: _p, proof_name: _n, declaration: _d, terms: _t, ...datos } = ALTA_ENT;
    altaBorrador({ at: Date.now(), tipo: 'entidad', paso: ruta[2] || '1', datos });
  } else if (altaConAlgo()) {
    altaBorrador({ at: Date.now(), tipo: ALTA.sin_local ? 'eventos' : 'local', paso: /^[123]$/.test(ruta[1] || '') ? ruta[1] : '1', datos: { ...ALTA, terms: false } });
  }
}
// Al escribir (un momento después), al irse de la pestaña y al recargar.
{
  let t = null;
  const luego = () => { if (currentRoute()[0] !== 'alta') return; clearTimeout(t); t = setTimeout(altaGuardaBorrador, 600); };
  document.addEventListener('input', luego, true);
  document.addEventListener('change', luego, true);
  document.addEventListener('click', luego, true);
  addEventListener('pagehide', altaGuardaBorrador);
  document.addEventListener('visibilitychange', () => { if (document.hidden) altaGuardaBorrador(); });
}
const PASOS_ALTA = ['Lo básico', 'Dónde y cuándo', 'Contacto y fotos'];

/** Lo que le falta a un paso ya rellenado (para no saltarse ninguno por la
 * dirección). Sin tocar la página. */
function pasoAltaIncompleto(n) {
  if (n === 1) return ALTA.name.trim().length < 2 || !ALTA.category_id;
  if (n === 2) {
    return (!ALTA.sin_local && !ALTA.address.trim()) || !ALTA.city.trim() || !ALTA.punto
      || (!ALTA.sin_local && diasMalHorario(ALTA.horas).length > 0);
  }
  return false;
}

PAGES.alta = async (v, param) => {
  // `/panel/alta`: «¿Qué vas a dar de alta?»; `/panel/alta/entidad/N`: el alta de una
  // entidad (entidades.js). Sin negocio, `noBusiness` llama sin el paso: se
  // saca de la dirección.
  const partes = currentRoute()[0] === 'alta' ? currentRoute().slice(1) : [];
  if (param === undefined) param = partes[0];
  if (param === 'entidad') return entAlta(v, partes[1]);
  if (!param) return entElegir(v);
  // «Un local» u «Organizo eventos o actividades»: la misma alta, ya con o
  // sin local fijo, sin volver a preguntarlo dentro.
  if (param === 'local' || param === 'eventos') {
    if (!ALTA) ALTA = altaNueva();
    ALTA.sin_local = param === 'eventos';
    ALTA.elegido = true;
    param = '1';
    cambiaDireccion('/panel/alta/1');
  }
  const cats = CATS.length ? CATS
    : ((await sb.from('categories').select('*').order('position', { ascending: true })).data || []);
  // Al recargar a medias: lo guardado en el navegador (A88).
  if (!ALTA) {
    const b = altaBorrador();
    ALTA = b && b.tipo !== 'entidad' ? { ...altaNueva(), ...b.datos, elegido: true } : altaNueva();
  }
  let paso = Math.min(3, Math.max(1, parseInt(param, 10) || 1));
  // A un paso solo se llega con los de antes hechos.
  for (let n = 1; n < paso; n++) if (pasoAltaIncompleto(n)) { go(`/panel/alta/${n}`); return; }
  altaGuardaBorrador();
  const otro = BIZZES.length > 0;
  const A = ALTA;
  // Las otras categorías, si la base ya las tiene (sus categorías traen
  // `features`, de la misma tanda de migraciones de la app).
  if (A.extra_category_ids === undefined && cats.some((c) => c.features && Object.keys(c.features).length)) A.extra_category_ids = [];

  const cuerpo = {
    1: () => `${otro ? '' : `<div class="help full"><b>Bienvenido/a.</b> Cuéntanos sobre tu negocio: lo revisamos antes de hacerlo público (normalmente en 24-48 h). Mientras, ya puedes preparar publicaciones.
        <br><span class="muted">Para dar de alta un negocio hace falta tener 18 años.</span>
        <br><span class="muted">¿Te han invitado al equipo de un negocio? Entonces no hace falta: entra con el mismo correo con el que te invitaron y aparecerá solo.</span></div>`}
      ${htmlBasico(A)}`,
    // Sin local fijo: ni horario ni «Cómo es tu local» (la base los vacía).
    2: () => `${htmlDonde(A)}
      <div class="conlocal" data-con-local${A.sin_local ? ' hidden' : ''}>
      <div class="full"><h2 class="alta-sub">Horario</h2><p class="muted" style="margin:0 0 10px">Si aún no lo tienes claro, puedes ponerlo luego.</p><div data-horario></div></div>
      <details class="bloque full"><summary><span class="b-tit">Cómo es tu local</span><span class="b-res">Opcional</span></summary><div class="b-cuerpo form">${htmlSitio(A.sitio, { ...A, dietas: dietasCaben([A.category_id], cats, A.sitio) })}</div></details></div>`,
    // Primero lo obligatorio (contacto y condiciones) y al final lo opcional,
    // las fotos (13-11, como la app).
    3: () => `<div class="full"><h2 class="alta-sub">Contacto y redes</h2></div>${htmlContacto(A)}
      ${ME?.email ? `<p class="full" data-mi-correo${A.contact_email.trim() ? ' hidden' : ''} style="margin:-4px 0 0"><button class="btn sm ghost" type="button" data-usar-correo><span>Usar el de tu cuenta <span translate="no">(${esc(ME.email)})</span></span></button></p>` : ''}
      <div class="full"><h2 class="alta-sub">NIF o CIF (no se ve en tu ficha)</h2></div>${htmlKlendar(A)}
      <label class="f full casilla"><input type="checkbox" name="terms" ${A.terms ? 'checked' : ''}>
        <span>Acepto las <a href="${APP_URL}/negocios" target="_blank" rel="noopener">condiciones para negocios</a> *</span></label>
      <div class="full"><h2 class="alta-sub">Fotos</h2><p class="muted" style="margin:0">Opcional: lo puedes completar después desde Tu ficha.</p></div>
      ${htmlFotos(A.fotos)}`,
  }[paso];

  // Todo lo que se escribe pasa a ALTA al momento: ir atrás (con el botón o
  // con el del navegador) no pierde nada.
  const lee = (f) => {
    const x = Object.fromEntries(new FormData(f));
    for (const k of ['name', 'description', 'address', 'city', 'phone', 'website', 'contact_email', 'instagram', 'tiktok', 'facebook', 'tax_id']) {
      if (f.elements[k]) A[k] = String(x[k] || '');
    }
    if (f.elements.terms) A.terms = f.elements.terms.checked;
    if (f.elements.no_fixed_venue) A.sin_local = f.elements.no_fixed_venue.checked;
    if (paso === 2) {
      A.sitio = $$('[name=sitio]:checked', f).map((c) => c.value);
      A.precio = Number(x.price_level) || 0;
      A.aforo = !!f.elements.crowd_enabled?.checked;
    }
  };

  const pinta = (foco) => {
    v.innerHTML = `
      <div class="page-head"><h1>${otro ? 'Dar de alta otro local' : 'Da de alta tu negocio'}</h1></div>
      <div class="alta-progreso">
        <p><b>${esc(bi(`Paso ${paso} de 3 · ${PASOS_ALTA[paso - 1]}`, `Step ${paso} of 3 · ${I18N.t(PASOS_ALTA[paso - 1])}`))}</b></p>
        <div class="alta-barra" role="progressbar" aria-label="${esc(bi('Progreso del alta', 'Sign-up progress'))}" aria-valuemin="1" aria-valuemax="3" aria-valuenow="${paso}"><span style="width:${Math.round(paso * 100 / 3)}%"></span></div>
      </div>
      <form id="alta" class="form ficha-form" novalidate>${cuerpo()}
        <div class="full alta-botones">
          <button class="btn" type="button" data-atras>Atrás</button>
          <button class="btn primary" type="submit" id="enviar">${paso < 3 ? 'Siguiente' : 'Enviar solicitud'}</button></div>
        <p id="err" class="err full" role="alert"></p>
      </form>`;
    I18N.translate(v);
    const f = $('#alta', v);
    f.oninput = () => lee(f);
    f.onchange = () => lee(f);
    if (paso === 1) {
      KlendarCategorias.campo($('[data-campo-cat]', v), {
        cats, elegidas: [A.category_id], multiple: false, lang: I18N.lang, nombre: 'category_id', titulo: I18N.t('Categoría'),
        alCambiar: (ids) => {
          A.category_id = ids[0];
          KL_CAMPO($('.selcat-campo', v), null);
          if (Array.isArray(A.extra_category_ids)) {
            A.extra_category_ids = A.extra_category_ids.filter((c) => c !== A.category_id);
            campoOtrasCategorias($('[data-campo-cat-extra]', v), A, cats);
          }
        },
      });
      campoOtrasCategorias($('[data-campo-cat-extra]', v), A, cats);
    }
    if (paso === 2) {
      activaDonde($('[data-punto-caja]', v), f, A);
      f.elements.no_fixed_venue.addEventListener('change', () => { lee(f); pintaSinLocal(f, A); });
      editorHorario($('[data-horario]', v), A.horas, (h) => { A.horas = h; });
    }
    if (paso === 3) {
      activaFotos(v, A.fotos, (sel) => { lee(f); pinta(sel); }, true);
      // «Usar el de tu cuenta»: un toque en vez de escribirlo (no se rellena
      // solo: se ve en la ficha). Como la app.
      const mio = $('[data-mi-correo]', v);
      const usar = $('[data-usar-correo]', v);
      // Justo debajo del correo (htmlContacto es el de «Tu ficha» también).
      if (mio) f.elements.contact_email.closest('label').after(mio);
      if (usar) usar.onclick = () => { f.elements.contact_email.value = ME.email; lee(f); KL_CAMPO(f.elements.contact_email, null); mio.hidden = true; };
      f.elements.contact_email.addEventListener('input', () => { if (mio) mio.hidden = !!f.elements.contact_email.value.trim(); });
    }
    const atras = $('[data-atras]', v);
    // Del primer paso, otra vez a «¿Qué vas a dar de alta?».
    if (atras) atras.onclick = () => { lee(f); go(paso > 1 ? `/panel/alta/${paso - 1}` : '/panel/alta'); };
    f.onsubmit = siguiente;
    sinDobleEnvio(v);
    if (foco) $(foco, v)?.focus();
  };

  async function siguiente(e) {
    e.preventDefault();
    const f = $('#alta', v);
    lee(f);
    $('#err', v).textContent = '';
    if (paso === 1) {
      if (!marcaFaltan([
        [f.elements.name, A.name.trim().length < 2 ? obligatorioTxt() : null],
        [$('.selcat-campo', v), !A.category_id ? I18N.t('Elige una categoría.') : null],
      ])) return;
    }
    if (paso === 2) {
      if (!marcaFaltan([
        [f.elements.address, !A.sin_local && !A.address.trim() ? obligatorioTxt() : null],
        [f.elements.city, !A.city.trim() ? obligatorioTxt() : null],
      ])) return;
      if (!(await aseguraPunto($('[data-punto-caja]', v), f, A))) return;
      const mal = A.sin_local ? [] : diasMalHorario(A.horas);
      if (mal.length) { toast(avisoHorarioMal(mal), true); $('.hdia.mal input', v)?.focus(); return; }      // «¿Es tu negocio?» (P07, A-98): si ya hay uno verificado parecido muy
      // cerca, se ofrece reclamarlo en vez de dar de alta otro.
      if (!A.sin_local && !(await sigueSinParecidos(A))) return;
    }
    if (paso === 3) {
      if (!marcaFaltan([
        [f.elements.contact_email, pareceCorreo(A.contact_email.trim()) ? null : I18N.t('Ese correo no parece válido.')],
        [f.elements.terms, A.terms ? null : I18N.t('Tienes que aceptar las condiciones para negocios.')],
      ])) return;
      return enviar();
    }
    go(`/panel/alta/${paso + 1}`);
  }

  async function enviar() {
    const boton = $('#enviar', v);
    boton.disabled = true;
    let creado = null;
    try {
      const social = socialDe(A);
      const id = creado = await rpc('register_business', {
        p_name: A.name.trim(), p_category_id: A.category_id,
        p_lat: A.punto.lat, p_lng: A.punto.lng,
        p_address: A.sin_local ? null : A.address.trim(), p_city: A.city.trim(),
        p_description: A.description.trim() || null,
        p_phone: A.phone.trim() || null,
        p_website: A.website.trim() || null,
        p_tax_id: A.tax_id.trim() || null,
        p_contact_email: A.contact_email.trim() || null,
        p_adults_only: false, // Edad 18 (9-12): sin +18
        // Lo que se haya subido en el alta va de una vez (como la app).
        ...(A.fotos.logo ? { p_logo_url: A.fotos.logo } : {}),
        ...(A.fotos.portada ? { p_cover_image_url: A.fotos.portada } : {}),
        ...(A.fotos.galeria.length ? { p_gallery: A.fotos.galeria } : {}),
        p_social_links: social,
        ...(A.horas && !A.sin_local ? { p_opening_hours: A.horas } : {}),
      });
      // Las otras categorías van aparte (`register_business` no las recibe);
      // si falla, se ponen en «Tu ficha» › «Lo básico».
      if (A.extra_category_ids?.length) {
        await rpc('update_business', { p_id: id, p_patch: { extra_category_ids: A.extra_category_ids } }).catch(() => null);
      }
      // «No tengo local fijo»: justo después del alta (como la app). Si
      // falla, el negocio ya existe: se dice y se marca en «Tu ficha».
      if (A.sin_local) {
        await rpc('update_business', { p_id: id, p_patch: { no_fixed_venue: true } }).catch(() => toast(bi(
          'Tu negocio se ha creado, pero no hemos podido marcar «No tengo local fijo». Márcalo en Tu ficha › Dónde está.',
          "Your business has been created, but we couldn't tick “I don't have a fixed venue”. Tick it in Your page › Location."), true));
      }
      // El negocio ya existe: si esto falla, se marca luego en la ficha.
      if (A.sitio.length && !A.sin_local) await rpc('set_business_amenities', { p_business: id, p_amenities: A.sitio }).catch(() => null);
      if ((A.precio || A.aforo) && !A.sin_local) {
        await rpc('set_business_place_extras', { p_business: id, p_price_level: A.precio || null, p_crowd_enabled: A.aforo }).catch(() => null);
      }
      const punto = A.punto;
      ALTA = null;
      altaBorrador(null);
      GUARDA = null;
      BIZZES = await rpc('my_businesses');
      BIZ = BIZZES.find((b) => b.id === id) || BIZZES[0];
      recuerdaNegocio(BIZ.id);
      // Recién dado de alta: su zona sale del punto marcado en el mapa.
      if (BIZ.id === id) BIZ.time_zone = KZ.porCoordenadas(punto.lat, punto.lng);
      await preparaNegocio();
      $('.bizpick').hidden = false;
      renderBizPicker();
      if (!CATS.length) CATS = cats;
      // Como la app (`showDone`): la marca de «hecho» al terminar el alta.
      hechoBreve('Solicitud enviada. Te avisamos cuando la revisemos.');
      // Al panel del negocio nuevo, a Negocio: arriba, «Primeros pasos» (la
      // primera oferta y lo que le falta a la ficha), como la app.
      if (aqui() === '/panel/negocio') route(); else go('/panel/negocio');
    } catch (e2) {
      // El negocio ya está creado y falló lo de después (leer tus negocios,
      // prepararlo): otro «Enviar» lo daba de alta dos veces. Se entra en
      // el panel de nuevo, que ya lo tiene.
      if (creado) { location.assign('/panel/negocio'); return; }
      $('#err', v).textContent = I18N.t(friendly(e2.message));
      boton.disabled = false;
    }
  }

  pinta();
  // «Salir sin guardar»: lo guardado en el navegador, fuera (A88).
  GUARDA = { sucia: altaConAlgo, dentro: (h) => h.startsWith('/panel/alta'), alSalir: () => altaBorrador(null) };
};
