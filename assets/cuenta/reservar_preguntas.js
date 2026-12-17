// «Preguntas al reservar» (Iván, 2026-11-17), igual que la app
// (lib/features/booking_questions). Todo detrás de
// `app_config.booking_questions` (migraciones 20261284300000, 20261284350000
// y 20261284350010 de la app): apagado, `booking_questions_for` dice
// `enabled: false` y no sale nada.
//
//   · El negocio (panel): en un evento con «Reserva de plaza», hasta 20
//     preguntas (Respuesta corta · Sí o no · Elegir una opción · Elegir
//     varias · Número · Fecha), cada una obligatoria o no y, si es sobre
//     salud, marcada: se marca sola con las palabras de salud (la lista de la
//     base, `booking_health_terms()`), no se desmarca y no puede ser
//     obligatoria. Con respuestas ya dadas, las que hay no se cambian ni se
//     quitan (solo «Obligatoria»); se pueden añadir otras al final.
//   · Quien reserva («Tu cuenta»): las contesta antes de reservar; la de
//     salud, solo si marca la casilla del consentimiento (sin marcar de
//     inicio). Se mandan en cuanto la reserva existe (`set_booking_answers`,
//     con `p_consents`), las cambia desde su código mientras la reserva siga
//     en pie y puede retirar el consentimiento siempre
//     (`withdraw_booking_consent`).
//   · Asistentes (panel): el resumen por pregunta («Sí 12 · No 3», «Suma 5 ·
//     Media 2,5»…) y la respuesta en cada fila; el CSV, una columna por
//     pregunta. Las de salud, marcadas.
//   · «Una respuesta por persona» (revisión 3-12, A38; migración
//     20261298000000 de la app): con varias plazas, esas preguntas se repiten
//     para la persona 2 en adelante (van en `answers._p`); nunca las de salud.
//   · EIPD parte 2 (10-12, migraciones 20261298900000 y siguientes de la
//     app): la de salud se contesta en general para el grupo y sin nombres
//     (PA-45: casilla nueva, «Solo si quienes vienen contigo están de
//     acuerdo», el ejemplo y un aviso si parece que lleva nombres); en las
//     libres que no son de salud, nada de salud (PA-07: se mira aquí con la
//     misma lista y la base lo vuelve a mirar). La revisión humana de las de
//     salud (PA-06) la ve el negocio en el panel; quien reserva solo recibe
//     las aprobadas (lo decide la base).
//
// Lo de aquí arriba (KlPreguntas) no toca la página ni sabe nada de
// «oferta»: recibe preguntas y respuestas (sirve igual para otras reservas,
// como mesa o cita). Lo prueba tools/preguntas_reservar_check.mjs (fichero:
// assets/cuenta/reservar_preguntas.js).
'use strict';

const KlPreguntas = (() => {
  const MAX = 20;
  const MAX_OPC = 12;
  const TIPOS = ['text', 'yesno', 'choice', 'multi', 'number', 'date'];
  const conOpciones = (t) => t === 'choice' || t === 'multi';
  const limpiaTxt = (s) => String(s ?? '').trim().replace(/\s+/g, ' ');
  /** «S, M, L» → ['S', 'M', 'L']. */
  const opciones = (s) => String(s ?? '').split(',').map(limpiaTxt).filter(Boolean);
  /** Un número entero o null. */
  const entero = (v) => (v === '' || v == null || !/^-?\d{1,9}$/.test(String(v).trim()) ? null : Number(String(v).trim()));

  // ── Salud: la misma lista y la misma regla que la base ───────────────────
  /** Como `booking_health_norm`: minúsculas, sin tildes, ñ → nh, sin
   * apóstrofos y sin el punto volado catalán. */
  const norm = (s) => String(s ?? '').toLowerCase().replace(/ñ/g, 'nh')
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/ß/g, 'ss').replace(/ø/g, 'o')
    .normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/_/g, ' ').replace(/['’`´]/g, '').replace(/l[·.]l/g, 'll').replace(/·/g, '')
    .trim();
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const reTermino = ({ t, m }) => {
    const base = String(t).trim().split(/\s+/).map(escRe).join('[^\\p{L}\\p{N}]+');
    return new RegExp(`(?<![\\p{L}\\p{N}])${m === 'any' ? '[\\p{L}\\p{N}]*' : ''}${base}${m === 'word' ? '' : '[\\p{L}\\p{N}]*'}(?![\\p{L}\\p{N}])`, 'u');
  };
  /** Las palabras de la lista ([{t, m}]) que hay en un texto. */
  const palabrasSalud = (texto, terminos) => {
    const x = norm(texto);
    return x ? (terminos || []).filter((w) => reTermino(w).test(x)).map((w) => w.t) : [];
  };
  /** EIPD PA-45: ¿parece que una respuesta de salud lleva nombres? Una
   * palabra con mayúscula inicial que no empieza frase («2 sin gluten, Ana
   * con alergia»); las de la lista de salud no cuentan. Solo para avisar. */
  const tieneNombres = (texto, terminos) => {
    const x = String(texto ?? '');
    let inicio = true;
    let ultimo = 0;
    for (const m of x.matchAll(/[\p{L}\p{N}]+/gu)) {
      if (/[.!?:;¡¿\n]/.test(x.slice(ultimo, m.index))) inicio = true;
      const w = m[0];
      if (!inicio && w.length >= 3 && /^\p{Lu}\p{Ll}+$/u.test(w) && !palabrasSalud(w, terminos).length) return true;
      inicio = false;
      ultimo = m.index + w.length;
    }
    return false;
  };
  /** ¿Tiene palabras de salud la pregunta (texto u opciones)? */
  const detectaSalud = (q, terminos) => palabrasSalud(
    [q.text, ...(conOpciones(q.type) ? q.options || [] : [])].join(' '), terminos).length > 0;

  /** Lo mismo que comprueba la base (`booking_questions_norm`). */
  const valida = (q) => {
    const t = limpiaTxt(q && q.text);
    if (t.length < 3 || t.length > 120 || !TIPOS.includes(q.type)) return false;
    if (q.type === 'number') {
      const a = entero(q.min);
      const b = entero(q.max);
      return a == null || b == null || a <= b;
    }
    if (!conOpciones(q.type)) return true;
    const vistos = new Set();
    for (const o of q.options || []) {
      const x = limpiaTxt(o);
      if (!x || x.length > 40 || vistos.has(x.toLowerCase())) return false;
      vistos.add(x.toLowerCase());
    }
    return vistos.size >= 2 && vistos.size <= MAX_OPC;
  };
  /** Lo que se manda a la base: la de salud (marcada o con palabras de
   * salud), nunca obligatoria. */
  const paraGuardar = (qs, terminos = []) => (qs || []).map((q) => {
    const health = !!q.health || detectaSalud(q, terminos);
    return {
      id: q.id, text: limpiaTxt(q.text), type: q.type, required: !!q.required && !health, health,
      options: conOpciones(q.type) ? (q.options || []).map(limpiaTxt).filter(Boolean) : [],
      ...(q.type === 'number' ? { min: entero(q.min), max: entero(q.max) } : {}),
      ...(q.per_person && !health ? { per_person: true } : {}),
    };
  });
  /** Las que se repiten por persona (A38): nunca las de salud. */
  const porPersona = (qs) => (qs || []).filter((q) => q.per_person && !q.health);
  /** Un id que no tiene ninguna («q1», «q2»…). */
  const idNuevo = (qs) => {
    const usados = new Set((qs || []).map((q) => q.id));
    for (let i = 1; ; i++) if (!usados.has(`q${i}`)) return `q${i}`;
  };
  /** Igual salvo «Obligatoria» (con respuestas, es lo único que cambia). */
  const igual = (a, b) => a.id === b.id && limpiaTxt(a.text) === limpiaTxt(b.text) && a.type === b.type
    && !!a.health === !!b.health && !!a.per_person === !!b.per_person
    && entero(a.min) === entero(b.min) && entero(a.max) === entero(b.max)
    && (!conOpciones(a.type) || (a.options || []).map(limpiaTxt).join('\n') === (b.options || []).map(limpiaTxt).join('\n'));

  /** «Elegir varias»: las elegidas, separadas por un salto de línea, en el
   * orden del negocio (como las guarda la base). */
  const varias = (v) => String(v ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
  const juntaVarias = (elegidas, q) => (q.options || []).filter((o) => elegidas.includes(o)).join('\n');
  const fecha = (v) => {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00`) : null;
    if (!d || Number.isNaN(d.getTime())) return v;
    const lang = typeof document !== 'undefined' ? document.documentElement.lang || undefined : undefined;
    try { return d.toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return v; }
  };
  const numero = (n) => {
    const lang = typeof document !== 'undefined' ? document.documentElement.lang || undefined : undefined;
    try { return Number(n).toLocaleString(lang, { maximumFractionDigits: 1 }); } catch { return String(n); }
  };
  /** Sí / No en el idioma de quien mira; varias, con comas; la fecha, en su
   * formato; lo demás, tal cual. */
  const textoRespuesta = (q, v, tr) => {
    if (q.type === 'yesno') return v === 'yes' ? tr('Sí') : v === 'no' ? tr('No') : v;
    if (q.type === 'multi') return varias(v).join(', ');
    if (q.type === 'date') return fecha(v);
    return v;
  };
  /** «De 0 a 4», «Desde 1», «Hasta 10» (o '' sin límites). */
  const rango = (q, tr) => {
    const a = entero(q.min);
    const b = entero(q.max);
    if (a != null && b != null) return tr('De {min} a {max}').replace('{min}', a).replace('{max}', b);
    if (a != null) return tr('Desde {min}').replace('{min}', a);
    if (b != null) return tr('Hasta {max}').replace('{max}', b);
    return '';
  };
  /** La pregunta con su marca si es de salud. */
  const etiqueta = (q, tr) => (q.health ? `${q.text} · ${tr('Dato de salud')}` : q.text);
  /** «Sí 12 · No 3», «S 4 · M 6 · L 0», «Suma 5 · Media 2,5 · 2 de 3 han
   * respondido», «24 dic 2026 (2)» o «8 de 15 han respondido». */
  const resumen = (q, s, total, tr) => {
    const respondido = () => tr('{answered} de {total} han respondido').replace('{answered}', s?.answered ?? 0).replace('{total}', total ?? 0);
    if (q.type === 'yesno') return `${tr('Sí')} ${s?.counts?.yes ?? 0} · ${tr('No')} ${s?.counts?.no ?? 0}`;
    if (conOpciones(q.type)) {
      const c = Array.isArray(s?.counts) ? s.counts : [];
      return (q.options || []).map((o) => `${o} ${c.find((x) => x.value === o)?.count ?? 0}`).join(' · ');
    }
    if (q.type === 'number' && s?.stats) {
      return `${tr('Suma {sum} · Media {avg}').replace('{sum}', numero(s.stats.sum)).replace('{avg}', numero(s.stats.avg))} · ${respondido()}`;
    }
    if (q.type === 'date' && Array.isArray(s?.counts) && s.counts.length) {
      return s.counts.map((x) => `${fecha(x.value)} (${x.count})`).join(' · ');
    }
    // «Por persona» (A38): cuenta personas, no reservas.
    if (q.per_person) {
      const n = s?.answered ?? 0;
      return n === 1 ? tr('1 persona ha respondido') : tr('{n} personas han respondido').replace('{n}', n);
    }
    return respondido();
  };
  /** Qué le pasa a una respuesta, o null si vale (como
   * `booking_answers_norm`). */
  const problema = (q, valor) => {
    const v = q.type === 'multi' ? varias(valor).join('\n') : limpiaTxt(valor);
    if (!v) return q.required ? 'answer_required' : null;
    if (q.type === 'text') return v.length > 200 ? 'answer_too_long' : null;
    if (q.type === 'yesno') return v === 'yes' || v === 'no' ? null : 'bad_answers';
    if (q.type === 'choice') return (q.options || []).includes(v) ? null : 'bad_answers';
    if (q.type === 'multi') return varias(v).every((x) => (q.options || []).includes(x)) ? null : 'bad_answers';
    if (q.type === 'number') {
      const n = entero(v);
      if (n == null) return 'bad_answers';
      const a = entero(q.min);
      const b = entero(q.max);
      return (a != null && n < a) || (b != null && n > b) ? 'answer_out_of_range' : null;
    }
    if (q.type === 'date') {
      const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00Z`) : null;
      return d && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? null : 'bad_answers';
    }
    return 'bad_answers';
  };
  /** Las respuestas de un formulario: { ok, answers, consents } o
   * { ok: false, falta, error } (el id de la primera que no vale).
   * `leer(q)`: el valor; `consentidas`: las de salud con la casilla
   * marcada (sin ella, esa respuesta no cuenta); `terminos`: la lista de
   * salud (EIPD PA-07: en una libre que no es de salud, `health_in_answer`). */
  const respuestas = (qs, leer, consentidas = new Set(), terminos = []) => {
    const answers = {};
    const consents = [];
    for (const q of qs || []) {
      const abierta = !q.health || consentidas.has(q.id);
      let v = abierta ? String(leer(q) ?? '') : '';
      v = q.type === 'multi' ? varias(v).join('\n') : limpiaTxt(v);
      if (q.type === 'text') v = v.slice(0, 200);
      const p = problema(q, v)
        || (!q.health && q.type === 'text' && palabrasSalud(v, terminos).length ? 'health_in_answer' : null);
      if (p) return { ok: false, falta: q.id, error: p };
      if (!v) continue;
      answers[q.id] = v;
      if (q.health) consents.push(q.id);
    }
    return { ok: true, answers, consents };
  };
  /** Lo de una reserva en una línea por pregunta (CSV): en las «por persona»,
   * lo de cada uno separado por « / » (A38). */
  const juntas = (qs, ans, tr) => {
    const gente = Array.isArray(ans?._p) ? ans._p : [];
    const out = {};
    for (const q of qs || []) {
      const todas = [ans || {}, ...(q.per_person ? gente : [])];
      if (q.per_person && gente.some((p) => p && p[q.id])) {
        out[q.id] = todas.map((p) => (p && p[q.id] ? textoRespuesta(q, p[q.id], tr) : '–')).join(' / ');
      } else if (ans && ans[q.id]) {
        out[q.id] = textoRespuesta(q, ans[q.id], tr);
      }
    }
    return out;
  };
  return {
    MAX, MAX_OPC, TIPOS, valida, paraGuardar, idNuevo, igual, opciones, textoRespuesta, resumen, respuestas,
    problema, rango, etiqueta, varias, juntaVarias, norm, palabrasSalud, detectaSalud, conOpciones, porPersona, juntas,
    tieneNombres,
  };
})();
if (typeof module !== 'undefined') module.exports = KlPreguntas;

// ── «Tu cuenta»: contestar ─────────────────────────────────────────────────
/** Los campos de unas preguntas (con lo ya contestado en `ans` y los
 * consentimientos ya dados en `cons`). */
function camposPreguntas(qs, ans = {}, cons = [], negocio = '', pref = '') {
  return (qs || []).map((q, i) => {
    const id = `bq-${pref}${i}`;
    const v = ans[q.id] || '';
    const abierta = !q.health || (cons.includes(q.id) && v);
    const off = abierta ? '' : 'disabled';
    const etq = `${esc(q.text)}${q.required ? ` <small class="muted">(${esc(t('obligatoria'))})</small>` : ''}`;
    // EIPD PA-05 y PA-45: la casilla y, junto a ella, que sea con el
    // acuerdo de quienes vienen.
    const casilla = q.health ? `<label class="check consentimiento"><input type="checkbox" data-consent="${esc(q.id)}" ${abierta ? 'checked' : ''}>
        <span>${esc(t('Acepto que {negocio} vea esta respuesta de salud, mía o del grupo en general y sin nombres, solo para preparar este evento. Se borra al día siguiente del evento y puedo retirarla antes desde mi código.').replace('{negocio}', negocio || ''))}</span></label>
        <small class="muted">${esc(t('Solo si quienes vienen contigo están de acuerdo.'))}</small>` : '';
    if (q.type === 'yesno' || q.type === 'choice' || q.type === 'multi') {
      const multi = q.type === 'multi';
      const elegidas = multi ? KlPreguntas.varias(v) : [v];
      const ops = q.type === 'yesno' ? [['yes', t('Sí')], ['no', t('No')]] : (q.options || []).map((o) => [o, o]);
      return `<fieldset class="plazas pregunta" data-q="${esc(q.id)}"><legend>${etq}</legend>${casilla}
        ${ops.map(([val, txt]) => `<label class="check"><input type="${multi ? 'checkbox' : 'radio'}" name="${id}" value="${esc(val)}" ${abierta && elegidas.includes(val) ? 'checked' : ''} ${off}> <span>${esc(txt)}</span></label>`).join('')}
        <p class="err" role="alert"></p></fieldset>`;
    }
    const r = q.type === 'number' ? KlPreguntas.rango(q, t) : '';
    const tipo = q.type === 'number'
      ? `type="number" inputmode="numeric" step="1"${q.min != null ? ` min="${esc(q.min)}"` : ''}${q.max != null ? ` max="${esc(q.max)}"` : ''}`
      : q.type === 'date' ? 'type="date"' : 'maxlength="200"';
    return `<div class="pregunta" data-q="${esc(q.id)}"><label for="${id}">${etq}</label>
        ${casilla}
        <input id="${id}" name="${id}" ${tipo} value="${esc(abierta ? v : '')}" placeholder="${esc(r || (q.health ? t('Por ejemplo: 2 sin gluten, 1 alergia a frutos secos') : t('Tu respuesta')))}" ${off}>
        ${q.type === 'text' && !q.health ? `<small class="muted">${esc(t('No escribas aquí datos de salud. Si el negocio necesita saberlo, te lo preguntará aparte.'))}</small>` : ''}
        ${q.type === 'text' && q.health ? `<small class="muted nombres" hidden>${esc(t('No hace falta poner nombres: basta con «2 sin gluten».'))}</small>` : ''}
        ${r ? `<small class="muted">${esc(r)}</small>` : ''}
        <p class="err" role="alert"></p></div>`;
  }).join('');
}

/** A38: las preguntas «Una respuesta por persona» de la persona 2 en adelante,
 * una caja por persona hasta `max` (con lo ya contestado en `gente`). Se ven
 * las de las plazas elegidas (`enlazaPersonas`). */
function camposPersonas(qs, max, gente = [], negocio = '') {
  const cada = KlPreguntas.porPersona(qs);
  if (!cada.length || max < 2) return '';
  return Array.from({ length: max - 1 }, (_, i) => i + 2).map((n) => `<fieldset class="persona" data-p="${n}">
      <legend>${esc(t('Persona {n}').replace('{n}', n))}</legend>
      ${camposPreguntas(cada, gente[n - 2] || {}, [], negocio, `p${n}-`)}</fieldset>`).join('');
}

/** Enseña las cajas de las personas que van (las de «¿Para cuántos?» o
 * `fijas`); las demás, ocultas y sin contar. */
function enlazaPersonas(form, fijas = null) {
  const pon = () => {
    const n = fijas ?? Math.max(1, Number(new FormData(form).get('plazas')) || 1);
    form.querySelectorAll('fieldset.persona').forEach((fs) => {
      const fuera = Number(fs.dataset.p) > n;
      fs.hidden = fuera;
      fs.disabled = fuera;
    });
  };
  form.addEventListener('change', (ev) => { if (ev.target.name === 'plazas') pon(); });
  pon();
}

/** La lista de palabras de salud de la base (`booking_health_terms`), una vez
 * por visita; sin red o sin sesión, vacía (la base lo mira igual). */
let TERMINOS_SALUD = null;
async function terminosSalud() {
  if (TERMINOS_SALUD) return TERMINOS_SALUD;
  try {
    const r = await llamar('booking_health_terms', {});
    if (Array.isArray(r)) TERMINOS_SALUD = r;
  } catch { /* vacía */ }
  return TERMINOS_SALUD || [];
}

/** EIPD PA-45: en las de salud libres, «No hace falta poner nombres» si
 * parece que los lleva (en alemán no: los nombres comunes van con
 * mayúscula). */
function enlazaNombres(form) {
  const de = (document.documentElement.lang || '').toLowerCase().startsWith('de');
  form.addEventListener('input', (ev) => {
    const caja = ev.target.closest('.pregunta');
    const aviso = caja && caja.querySelector('.nombres');
    if (!aviso) return;
    aviso.hidden = de || !KlPreguntas.tieneNombres(ev.target.value, TERMINOS_SALUD || []);
  });
}

/** La casilla del consentimiento abre o cierra los campos de su pregunta
 * (al cerrarla, la respuesta se borra). */
function enlazaConsentimientos(form) {
  form.addEventListener('change', (ev) => {
    const c = ev.target.closest('input[data-consent]');
    if (!c) return;
    const caja = c.closest('.pregunta');
    caja.querySelectorAll('input:not([data-consent])').forEach((x) => {
      x.disabled = !c.checked;
      if (!c.checked) {
        if (x.type === 'radio' || x.type === 'checkbox') x.checked = false;
        else x.value = '';
      }
    });
  });
}

const ERR_PREGUNTA = {
  answer_required: 'Responde a las preguntas obligatorias.',
  answer_out_of_range: 'Revisa esta respuesta.',
  bad_answers: 'Revisa esta respuesta.',
  answer_too_long: 'Cada respuesta, como mucho 200 letras.',
  health_in_answer: 'Parece un dato de salud. Quítalo: si el negocio necesita saberlo, te lo preguntará aparte.',
};

/** El valor de una pregunta dentro de `raiz` (sin entrar en las cajas de las
 * personas de más, si `raiz` es el formulario). */
function valorEn(raiz, q) {
  const cajas = [...raiz.querySelectorAll(`[data-q="${CSS.escape(q.id)}"]`)]
    .filter((c) => raiz.matches('fieldset.persona') || !c.closest('fieldset.persona'));
  return cajas[0] || null;
}

/** Lee el formulario: { answers, consents, people }, o null (y dice cuál
 * falla). `people`: las de la persona 2 en adelante que van (A38). */
function leePreguntas(form, qs) {
  const consentidas = new Set([...form.querySelectorAll('input[data-consent]:checked')].map((x) => x.dataset.consent));
  const terminos = TERMINOS_SALUD || [];
  const r = KlPreguntas.respuestas(qs, (q) => leeCaja(valorEn(form, q), q), consentidas, terminos);
  form.querySelectorAll('.pregunta .err').forEach((e) => { e.textContent = ''; });
  const falla = (raiz, rr) => {
    const caja = valorEn(raiz, { id: rr.falta });
    const err = caja && caja.querySelector('.err');
    if (err) err.textContent = t(ERR_PREGUNTA[rr.error] || 'Revisa esta respuesta.');
    caja?.querySelector('input:not([disabled])')?.focus();
    return null;
  };
  if (!r.ok) return falla(form, r);
  const people = [];
  const cada = KlPreguntas.porPersona(qs);
  for (const fs of form.querySelectorAll('fieldset.persona:not([hidden])')) {
    const rp = KlPreguntas.respuestas(cada, (q) => leeCaja(valorEn(fs, q), q), new Set(), terminos);
    if (!rp.ok) return falla(fs, rp);
    people.push(rp.answers);
  }
  return { answers: r.answers, consents: r.consents, people };
}

/** Lo marcado o escrito en la caja de una pregunta. */
function leeCaja(caja, q) {
  if (!caja) return '';
  if (q.type === 'multi') {
    return [...caja.querySelectorAll('input[type="checkbox"]:not([data-consent]):checked')].map((x) => x.value).join('\n');
  }
  const marcado = caja.querySelector('input[type="radio"]:checked');
  return marcado ? marcado.value : (caja.querySelector('input:not([type="radio"]):not([type="checkbox"])')?.value || '');
}

/** `booking_questions_for`: { enabled, questions, mine }. Sin red, apagado. */
async function preguntasDe(offerId) {
  try {
    const r = await llamar('booking_questions_for', { p_offer: offerId });
    return r && r.enabled ? r : { enabled: false, questions: [] };
  } catch { return { enabled: false, questions: [] }; }
}

/** Lo contestado antes de ir a la pantalla del código (sessionStorage, 3 h;
 * antes 15 min). Va con la reserva (`start_booking`, revisión 3-12 A34). */
const PREGUNTAS_PENDIENTES = 'klendar.preguntas';
function guardaRespuestas(offerId, answers, consents = [], people = []) {
  try {
    if (!answers) sessionStorage.removeItem(PREGUNTAS_PENDIENTES);
    else sessionStorage.setItem(PREGUNTAS_PENDIENTES, JSON.stringify({ o: offerId, a: answers, c: consents, p: people, t: Date.now() }));
  } catch { /* sin almacenamiento: se contestan luego desde el código */ }
}
function tomaRespuestas(offerId) {
  const r = miraRespuestas(offerId);
  try { sessionStorage.removeItem(PREGUNTAS_PENDIENTES); } catch { /* nada */ }
  return r;
}
/** Lo mismo sin quitarlo (la reserva puede fallar sin red y repetirse). */
function miraRespuestas(offerId) {
  try {
    const m = JSON.parse(sessionStorage.getItem(PREGUNTAS_PENDIENTES) || 'null');
    return m && m.o === offerId && Date.now() - m.t < 3 * 60 * 60 * 1000 ? { answers: m.a, consents: m.c || [], people: m.p || [] } : null;
  } catch { return null; }
}
/** Lo contestado que no llegó al negocio aunque la reserva sí (A34): el
 * código dice «Faltan tus respuestas» y «Mandar mis respuestas» lo abre. */
const PREGUNTAS_FALTAN = 'klendar.preguntas.faltan';
function guardaFaltan(offerId, pend) {
  try { sessionStorage.setItem(`${PREGUNTAS_FALTAN}.${offerId}`, JSON.stringify(pend)); } catch { /* nada */ }
}
function faltanDe(offerId) {
  try { return JSON.parse(sessionStorage.getItem(`${PREGUNTAS_FALTAN}.${offerId}`) || 'null'); } catch { return null; }
}
function quitaFaltan(offerId) {
  try { sessionStorage.removeItem(`${PREGUNTAS_FALTAN}.${offerId}`); } catch { /* nada */ }
}
/** Con una base sin `start_booking`: en cuanto la reserva existe. Si falla,
 * la reserva sigue y el código dice «Faltan tus respuestas». */
async function aplicaRespuestas(offerId, pendientes) {
  const gente = (pendientes && pendientes.people) || [];
  const answers = pendientes && pendientes.answers && { ...pendientes.answers, ...(gente.length ? { _p: gente } : {}) };
  if (!answers || !Object.keys(answers).length) return;
  try {
    const r = await llamar('set_booking_answers', { p_offer: offerId, p_answers: answers, p_consents: pendientes.consents || [] });
    if (r && r.ok === false) throw new Error(r.error || 'unknown');
  } catch (e) {
    console.warn('preguntas', e);
    guardaFaltan(offerId, pendientes);
  }
}

/** Una pantalla con las preguntas (antes de reservar o para cambiarlas).
 * `encima`: lo que va antes (p. ej. «¿Para cuántos?»). Devuelve
 * { answers, consents, form } al pulsar el botón; Cancelar vuelve a
 * `volver`. */
function pantallaPreguntas({ titulo, encima = '', qs, ans = {}, cons = [], negocio, boton, volver, crumbs = '', personas = 1, fijas = null }) {
  return new Promise((sigue) => {
    pinta(`
      ${crumbs}
      <h1>${esc(titulo)}</h1>
      <p class="muted">${esc(t('{negocio} verá tus respuestas solo para organizar este evento.').replace('{negocio}', negocio || ''))}</p>
      <form class="formu" id="f-preguntas" novalidate>
        ${encima}
        ${camposPreguntas(qs, ans, cons, negocio)}
        ${camposPersonas(qs, personas, Array.isArray(ans._p) ? ans._p : [], negocio)}
        <p class="acciones">
          <button class="pill accent" id="g-preguntas">${esc(boton)}</button>
          <a class="pill" href="${esc(volver)}">${esc(t('Cancelar'))}</a>
        </p>
      </form>`);
    enlazaConsentimientos($('#f-preguntas'));
    enlazaNombres($('#f-preguntas'));
    enlazaPersonas($('#f-preguntas'), fijas);
    terminosSalud();
    $('#f-preguntas').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const r = leePreguntas(ev.currentTarget, qs);
      if (r) sigue({ answers: r.answers, consents: r.consents, people: r.people, form: ev.currentTarget });
    });
    if (typeof I18N !== 'undefined') I18N.translate(view);
  });
}

/** En el código: «Tus respuestas», «Cambiar respuestas» (mientras la
 * reserva siga en pie) y, si respondió alguna de salud, «Retirar mi
 * consentimiento» (siempre). `antes`: lo que se estaba guardando. */
async function pintaTusRespuestas(offerId, antes) {
  await antes;
  const caja = $('#tusRespuestas');
  if (!caja) return;
  const info = await preguntasDe(offerId);
  const qs = info.questions || [];
  if (!qs.length || !info.mine) return;
  const r = info.mine.answers || {};
  const dichas = qs.filter((q) => r[q.id]);
  const salud = dichas.some((q) => q.health);
  if (dichas.length) quitaFaltan(offerId);
  // Reservó con respuestas que no llegaron al negocio (A34).
  const faltan = !dichas.length && !!faltanDe(offerId);
  // Las de cada persona de más (A38): «Persona 2 · ¿Talla?».
  const gente = (Array.isArray(r._p) ? r._p : []).flatMap((p, i) => qs.filter((q) => p && p[q.id])
    .map((q) => `<dt>${esc(t('Persona {n}').replace('{n}', i + 2))} · ${esc(q.text)}</dt><dd>${esc(KlPreguntas.textoRespuesta(q, p[q.id], t))}</dd>`));
  caja.innerHTML = `<h2>${esc(t(faltan ? 'Faltan tus respuestas' : 'Tus respuestas'))}</h2>
    ${dichas.length ? `<dl>${dichas.map((q) => `<dt>${esc(KlPreguntas.etiqueta(q, t))}</dt><dd>${esc(KlPreguntas.textoRespuesta(q, r[q.id], t))}</dd>`).join('')}${gente.join('')}</dl>`
    : `<p class="muted">${esc(t(faltan ? 'Tu reserva está hecha, pero tus respuestas no han llegado al negocio. Revísalas y mándalas.' : 'Aún no has respondido a las preguntas del negocio.'))}</p>`}
    <p>${info.mine.editable ? `<a class="pill${faltan ? ' accent' : ''}" href="/cuenta/respuestas/${esc(offerId)}">${esc(faltan ? t('Mandar mis respuestas') : dichas.length ? t('Cambiar respuestas') : t('Responder'))}</a>` : ''}
    ${salud ? `<button type="button" class="pill" id="retiraConsentimiento">${esc(t('Retirar mi consentimiento'))}</button>` : ''}</p>`;
  caja.hidden = false;
  $('#retiraConsentimiento')?.addEventListener('click', async () => {
    // Borra las respuestas de salud: se pregunta antes, como la app (P9, 26-11;
    // revisión general 3, P-3).
    if (!(await confirma({
      titulo: t('¿Retirar tu consentimiento?'), texto: t('Borraremos tus respuestas de salud de esta reserva.'),
      aceptar: t('Retirar'), cancelar: t('Mantenerlo'), peligro: true,
    }))) return;
    try {
      await llamar('withdraw_booking_consent', { p_offer: offerId });
      toast(t('Consentimiento retirado: hemos borrado tus respuestas de salud.'));
    } catch { toast(t('No se han podido guardar tus respuestas. Inténtalo de nuevo.'), true); }
    pintaTusRespuestas(offerId, null);
  });
  if (typeof I18N !== 'undefined') I18N.translate(caja);
}

const ERR_RESPUESTAS = {
  answer_required: 'Responde a las preguntas obligatorias.',
  answer_too_long: 'Cada respuesta, como mucho 200 letras.',
  answer_out_of_range: 'Revisa esta respuesta.',
  health_consent_required: 'Para responder a una pregunta de salud, marca su casilla.',
  health_in_answer: 'Parece un dato de salud. Quítalo: si el negocio necesita saberlo, te lo preguntará aparte.',
  not_found: 'Tu reserva ya no está en pie: las respuestas ya no se cambian.',
  rate_limited: 'Demasiados cambios seguidos. Prueba dentro de un rato.',
};

// Cambiar las respuestas de una reserva en pie (en node, para la prueba, no
// hay RUTAS).
if (typeof RUTAS !== 'undefined') {
RUTAS.respuestas = async ([id]) => {
  if (!exigeSesion(`respuestas/${id}`)) return;
  const volver = `/cuenta/codigo/${encodeURIComponent(id)}`;
  const info = await preguntasDe(id);
  if (!(info.questions || []).length || !info.mine || !info.mine.editable) {
    irA(`codigo/${encodeURIComponent(id)}`, { reemplaza: true });
    return;
  }
  const fila = await llamar('offer_detail', { p_id: id, p_rp: null }).catch(() => null);
  const o = (Array.isArray(fila) ? fila[0] : fila) || {};
  let cons = Object.keys(info.mine.consents || {});
  // Lo que no llegó (A34), si no hay nada guardado.
  const faltan = faltanDe(id);
  if (faltan && !Object.keys(info.mine.answers || {}).length) {
    info.mine.answers = faltan.answers || {};
    cons = faltan.consents || [];
  }
  for (;;) {
    const plazas = Math.max(1, Number(info.mine.seats) || 1);
    const { answers, consents, people } = await pantallaPreguntas({
      titulo: t('Tus respuestas'), qs: info.questions, ans: info.mine.answers || {}, cons,
      personas: plazas, fijas: plazas,
      negocio: o.business_name, boton: t('Guardar'), volver,
      crumbs: `<p class="crumbs"><a href="${esc(volver)}">${esc(o.title || t('Tu código'))}</a></p>`,
    });
    const conGente = { ...answers, ...(people.length ? { _p: people } : {}) };
    const r = await llamar('set_booking_answers', { p_offer: id, p_answers: conGente, p_consents: consents })
      .catch((e) => ({ ok: false, error: e.clave || 'x' }));
    if (r && r.ok) {
      quitaFaltan(id);
      toast(t('Respuestas guardadas.'));
      irA(`codigo/${encodeURIComponent(id)}`, { reemplaza: true });
      return;
    }
    toast(t(ERR_RESPUESTAS[r?.error] || 'No se han podido guardar tus respuestas. Inténtalo de nuevo.'), true);
    info.mine.answers = { ...answers, _p: people };
    cons = consents;
  }
};
}
