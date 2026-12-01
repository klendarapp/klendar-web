/* Los deslizadores del panel (Iván, 30-11-2026), como la app (`AmountSlider`
 * y `CountStepper`):
 *
 * - `Deslizador.html(o)`: un ajuste numérico de rango grande (tope de la cola,
 *   minutos, plazas, aforo, usos de un bono…). Arriba el número grande, que
 *   **es la casilla**: tocarlo deja escribir uno exacto (teclado numérico);
 *   fuera de rango lo dice y vuelve al de antes. Debajo, la barra
 *   (`<input type=range>` de pasos: de 1 en 1 al principio y a saltos
 *   después, los mismos que la app) y, si tiene sentido, «Sin tope».
 *   El valor va en la casilla (`name`): con «Sin tope», vacía. Así los
 *   formularios de siempre lo leen igual (`form.elements.max.value`).
 * - `Contador.html(o)`: lo que se cuenta en directo, «− 2 +», una unidad por
 *   toque (cuántas personas, sellos que se dan). El valor, en un `hidden`.
 *
 * Los dos se pintan como texto (las pantallas del panel son plantillas) y
 * cobran vida solos: los eventos van por delegación en `document`, así que
 * no hay que llamar a nada después de pintar. Al cambiar, la casilla avisa
 * con `change` (como si se hubiera escrito).
 */
'use strict';

const Deslizador = (() => {
  const CONF = new Map();
  let n = 0;
  const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = (s) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(s) : s);
  const en = () => typeof I18N !== 'undefined' && I18N.lang === 'en';
  const loc = () => (typeof KL_LOCALE === 'function' && typeof I18N !== 'undefined' ? KL_LOCALE(I18N.lang) : 'es-ES');
  const num = (v) => Number(v).toLocaleString(loc());

  /** Los saltos de `pasosCrecientes` (como `AmountScale.growing` de la app). */
  const BANDAS = [[20, 1], [100, 5], [200, 10], [500, 25], [1000, 50], [2000, 100], [5000, 250], [10000, 500], [1e6, 5000]];

  /** De `min` a `max` de `paso` en `paso`. */
  function lineal(min, max, paso = 1) {
    const out = [];
    for (let v = min; v < max; v += paso) out.push(v);
    out.push(max);
    return out;
  }

  /** Fino al principio y a saltos después; la barra llega hasta `hasta`. */
  function crecientes(min, max, hasta) {
    const fin = hasta ?? max;
    const out = [min];
    let v = min;
    while (v < fin) {
      const paso = (BANDAS.find((b) => v < b[0]) || BANDAS[BANDAS.length - 1])[1];
      let sig = (Math.floor(v / paso) + 1) * paso;
      if (sig > fin) sig = fin;
      out.push(sig);
      v = sig;
    }
    return out;
  }

  /** Dónde va `v` en la barra (entre dos pasos, en proporción). */
  function posDe(pasos, v) {
    if (v <= pasos[0]) return 0;
    for (let i = 1; i < pasos.length; i++) {
      if (v <= pasos[i]) return i - 1 + (v - pasos[i - 1]) / (pasos[i] - pasos[i - 1]);
    }
    return pasos.length - 1;
  }

  /** Lo escrito: el entero si está en el rango; si no, null. */
  function lee(c, txt) {
    const s = String(txt ?? '').trim();
    if (!/^\d+$/.test(s)) return null;
    const v = Number(s);
    return v >= c.min && v <= c.max ? v : null;
  }

  /** «40 personas» → ['', '40', ' personas']: el número, grande; lo demás, pequeño. */
  function trozos(texto, v) {
    for (const n of [num(v), String(v)]) {
      const i = texto.indexOf(n);
      if (i >= 0) return [texto.slice(0, i), n, texto.slice(i + n.length)];
    }
    return null;
  }

  /** Lo que va a cada lado del número: si el texto no lo lleva («1 día antes»
   * para 24 horas), detrás va «h · 1 día antes». */
  function partes(c, v) {
    const x = trozos(c.texto(v), v);
    if (x) return [x[0], x[2]];
    return ['', ` ${c.sufijo ? `${c.sufijo} · ` : ''}${c.texto(v)}`];
  }

  const rango = (c) => (en() ? `From ${num(c.min)} to ${num(c.max)}` : t('De {a} a {b}').replace('{a}', num(c.min)).replace('{b}', num(c.max)));
  const error = (c) => (en() ? `Enter a number from ${num(c.min)} to ${num(c.max)}.`
    : t('Escribe un número de {a} a {b}.').replace('{a}', num(c.min)).replace('{b}', num(c.max)));
  const extremo = (c, v) => { const x = trozos(c.texto(v), v); return x ? x[1] : c.texto(v); };

  /**
   * o = {
   *   name, etiqueta,            // la casilla y su nombre («Tope de personas»)
   *   valor,                     // número; null = «Sin tope» (con `sin`)
   *   min, max,                  // lo que se puede escribir
   *   pasos | paso | crecientes, // la barra: lista, de N en N o a saltos
   *   hasta,                     // con `crecientes`: dónde acaba la barra
   *   texto(v),                  // «40 personas» (ya en el idioma; bi())
   *   sufijo,                    // detrás del número al escribirlo, si el texto no lo lleva («h»)
   *   sin: { etiqueta, pista, valor, defecto }, // «Sin tope»
   *   ayuda,                     // una línea debajo (opcional)
   *   clase                      // para el `label.f` de fuera (p. ej. 'full')
   * }
   */
  function html(o) {
    const id = `dz${++n}`;
    const pasos = o.pasos || (o.crecientes ? crecientes(o.min, o.max, o.hasta) : lineal(o.min, o.max, o.paso || 1));
    const c = { id, min: o.min, max: o.max, pasos, texto: o.texto || ((v) => num(v)), sin: o.sin || null, sufijo: o.sufijo || '' };
    const sin = c.sin && o.valor == null;
    const v = o.valor ?? c.sin?.defecto ?? o.min;
    c.ultimo = v;
    CONF.set(id, c);
    const x = partes(c, v);
    const p = posDe(pasos, v);
    return `<div class="f dz${o.clase ? ` ${e(o.clase)}` : ''}${sin ? ' dz-sin-on' : ''}" data-dz="${id}" role="group" aria-labelledby="${id}-l">
      <span class="dz-etq" id="${id}-l">${e(o.etiqueta)}</span>
      <div class="dz-caja">
        <p class="dz-sin-valor" aria-live="polite">${sin ? e(c.sin.valor) : ''}</p>
        <label class="dz-cifra" for="${id}-n">
          <span class="dz-antes">${e(x[0])}</span><input class="dz-num" id="${id}-n" name="${e(o.name)}" type="text" inputmode="numeric" autocomplete="off"
            pattern="[0-9]*" maxlength="${String(o.max).length}" value="${sin ? '' : v}" data-ultimo="${v}"
            aria-describedby="${id}-a ${id}-e" aria-label="${e(o.etiqueta)}" ${sin ? 'disabled' : ''}
            style="--ch:${Math.max(String(v).length, 1)}"><span class="dz-despues">${e(x[1])}</span><span class="ms dz-lapiz" aria-hidden="true">edit</span>
        </label>
        <small class="dz-ayuda" id="${id}-a">${e(rango(c))}</small>
        <small class="dz-err" id="${id}-e" role="alert" hidden></small>
        <input class="dz-barra" type="range" min="0" max="${pasos.length - 1}" step="1" value="${p}"
          aria-label="${e(o.etiqueta)}" aria-valuetext="${e(c.texto(v))}" style="--p:${(p / (pasos.length - 1)).toFixed(4)}">
        <div class="dz-extremos" aria-hidden="true"><span>${e(extremo(c, pasos[0]))}</span><span>${e(extremo(c, pasos[pasos.length - 1]))}</span></div>
      </div>
      ${c.sin ? `<label class="dz-sin"><input type="checkbox" class="dz-sin-c" ${sin ? 'checked' : ''}>
        <span><b>${e(c.sin.etiqueta)}</b>${c.sin.pista ? ` <small class="muted">${e(c.sin.pista)}</small>` : ''}</span></label>` : ''}
      ${o.ayuda ? `<small class="muted dz-pie">${e(o.ayuda)}</small>` : ''}
    </div>`;
  }

  const raiz = (el) => el.closest('[data-dz]');
  const conf = (r) => CONF.get(r?.dataset.dz);

  /** Pinta el valor `v` (sin tocar la casilla si se está escribiendo). */
  function pinta(r, c, v, { casilla = true } = {}) {
    const ni = r.querySelector('.dz-num');
    const x = partes(c, v);
    r.querySelector('.dz-antes').textContent = x[0];
    r.querySelector('.dz-despues').textContent = x[1];
    if (casilla) ni.value = String(v);
    ni.style.setProperty('--ch', String(Math.max(ni.value.length, 1)));
    const b = r.querySelector('.dz-barra');
    const p = posDe(c.pasos, v);
    b.value = String(p);
    b.style.setProperty('--p', (p / (c.pasos.length - 1)).toFixed(4));
    b.setAttribute('aria-valuetext', c.texto(v));
  }

  function fallo(r, msg) {
    const er = r.querySelector('.dz-err');
    er.textContent = msg || '';
    er.hidden = !msg;
    r.querySelector('.dz-num').setAttribute('aria-invalid', msg ? 'true' : 'false');
  }

  /** Lo escrito se queda (bien) o vuelve al de antes y dice por qué. */
  function confirma(r) {
    const c = conf(r);
    const ni = r.querySelector('.dz-num');
    if (!c || ni.disabled) return true;
    const v = lee(c, ni.value);
    if (v == null) {
      const antes = c.ultimo;
      const malo = !(ni.value.trim() === '' || ni.value.trim() === String(antes));
      // Lo escrito no valía: si este mismo toque era «Guardar», no se guarda
      // con el número de antes sin que se vea el aviso (ver `submit`, abajo).
      if (malo) r.dataset.rechazo = String(Date.now());
      fallo(r, malo ? error(c) : '');
      pinta(r, c, antes);
      return false;
    }
    fallo(r, '');
    delete r.dataset.rechazo;
    if (v !== c.ultimo) { c.ultimo = v; ni.dataset.ultimo = String(v); }
    pinta(r, c, v);
    return true;
  }

  const avisa = (r) => r.querySelector('.dz-num').dispatchEvent(new Event('change', { bubbles: true }));

  document.addEventListener('input', (ev) => {
    const el = ev.target;
    const r = el instanceof Element ? raiz(el) : null;
    const c = conf(r);
    if (!c) return;
    delete r.dataset.rechazo;
    if (el.classList.contains('dz-barra')) {
      const v = c.pasos[Math.round(Number(el.value))];
      fallo(r, '');
      c.ultimo = v;
      r.querySelector('.dz-num').dataset.ultimo = String(v);
      pinta(r, c, v);
      avisa(r);
    } else if (el.classList.contains('dz-num')) {
      // Mientras se escribe: la barra sigue si vale; el error, al salir.
      el.value = el.value.replace(/\D+/g, '');
      fallo(r, '');
      const v = lee(c, el.value);
      if (v != null) pinta(r, c, v, { casilla: false });
      else el.style.setProperty('--ch', String(Math.max(el.value.length, 1)));
    }
  });

  document.addEventListener('change', (ev) => {
    const el = ev.target;
    const r = el instanceof Element ? raiz(el) : null;
    const c = conf(r);
    if (!c) return;
    if (el.classList.contains('dz-sin-c')) {
      const ni = r.querySelector('.dz-num');
      const on = el.checked;
      r.classList.toggle('dz-sin-on', on);
      ni.disabled = on;
      fallo(r, '');
      r.querySelector('.dz-sin-valor').textContent = on ? c.sin.valor : '';
      if (on) ni.value = '';
      else pinta(r, c, c.ultimo ?? c.sin.defecto);
      avisa(r);
    } else if (el.classList.contains('dz-num') && ev.isTrusted) {
      confirma(r);
    }
  });

  // Intro en el número: se confirma ahí (no envía el formulario: «Hecho» en el
  // teclado del móvil no debe abrir la cola ni publicar); Escape vuelve al de antes.
  document.addEventListener('keydown', (ev) => {
    const el = ev.target;
    if (!(el instanceof Element) || !el.classList.contains('dz-num')) return;
    const r = raiz(el);
    if (ev.key === 'Enter') {
      // Nunca envía el formulario (abrir la cola, publicar…): solo se queda el número.
      ev.preventDefault();
      if (!confirma(r)) el.select(); else avisa(r);
    } else if (ev.key === 'Escape') {
      const c = conf(r);
      fallo(r, '');
      pinta(r, c, c.ultimo);
    }
  });

  // «Guardar» justo después de escribir un número que no vale (el `change`
  // llega antes que el toque): no se envía; se queda el aviso a la vista.
  document.addEventListener('submit', (ev) => {
    const malos = [...ev.target.querySelectorAll('[data-dz][data-rechazo]')]
      .filter((r) => Date.now() - Number(r.dataset.rechazo) < 1500);
    if (!malos.length) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    malos[0].querySelector('.dz-err')?.scrollIntoView({ block: 'center' });
  }, true);

  // Al tocar el número se selecciona entero: escribir lo sustituye.
  document.addEventListener('focusin', (ev) => {
    const el = ev.target;
    if (el instanceof HTMLInputElement && el.classList.contains('dz-num')) setTimeout(() => el.select(), 0);
  });

  /** El valor de un deslizador por su `name` en `form`: número, o null si «Sin tope». */
  function valor(form, name) {
    const ni = form.querySelector(`.dz-num[name="${name}"]`);
    if (!ni) return null;
    const r = raiz(ni);
    if (r.classList.contains('dz-sin-on')) return null;
    confirma(r);
    return Number(ni.value);
  }

  /** Poner un valor desde fuera (una plantilla, «Copiar de…»): vacío o null es
   * «Sin tope» si lo hay; si no, se queda el que estaba. */
  function pon(ni, x) {
    const r = ni ? raiz(ni) : null;
    const c = conf(r);
    if (!c) { if (ni) ni.value = x ?? ''; return; }
    const v = x === '' || x == null ? null : lee({ min: c.min, max: c.max }, String(x));
    const sinC = r.querySelector('.dz-sin-c');
    if (v == null && !sinC) return;
    if (sinC) {
      sinC.checked = v == null;
      r.classList.toggle('dz-sin-on', v == null);
      ni.disabled = v == null;
      r.querySelector('.dz-sin-valor').textContent = v == null ? c.sin.valor : '';
    }
    fallo(r, '');
    if (v == null) { ni.value = ''; return; }
    c.ultimo = v;
    ni.dataset.ultimo = String(v);
    pinta(r, c, v);
  }

  return { html, valor, pon, lineal, crecientes, posDe };
})();

const Contador = (() => {
  let n = 0;
  const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TEXTOS = new Map();
  const en = () => typeof I18N !== 'undefined' && I18N.lang === 'en';
  const t = (s) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(s) : s);

  /** o = { name, etiqueta, valor, min, max, texto(v), menos, mas } */
  function html(o) {
    const id = `ct${++n}`;
    const v = o.valor ?? o.min;
    TEXTOS.set(id, o.texto || ((x) => String(x)));
    return `<div class="f contador-f"><span class="dz-etq" id="${id}-l">${e(o.etiqueta)}</span>
      <div class="contador" role="group" aria-labelledby="${id}-l" data-ct="${id}" data-min="${o.min}" data-max="${o.max}">
        <button type="button" class="contador-b" data-ct-paso="-1" aria-label="${e(o.menos || (en() ? 'One fewer' : t('Uno menos')))}" ${v <= o.min ? 'disabled' : ''}>−</button>
        <output class="contador-v" aria-live="polite">${e(TEXTOS.get(id)(v))}</output>
        <button type="button" class="contador-b" data-ct-paso="1" aria-label="${e(o.mas || (en() ? 'One more' : t('Uno más')))}" ${v >= o.max ? 'disabled' : ''}>+</button>
        <input type="hidden" name="${e(o.name)}" value="${v}">
      </div></div>`;
  }

  document.addEventListener('click', (ev) => {
    const b = ev.target instanceof Element ? ev.target.closest('[data-ct-paso]') : null;
    const r = b?.closest('[data-ct]');
    if (!r) return;
    const min = Number(r.dataset.min);
    const max = Number(r.dataset.max);
    const h = r.querySelector('input[type=hidden]');
    const v = Math.min(max, Math.max(min, Number(h.value) + Number(b.dataset.ctPaso)));
    h.value = String(v);
    r.querySelector('.contador-v').textContent = (TEXTOS.get(r.dataset.ct) || String)(v);
    const [menos, mas] = r.querySelectorAll('.contador-b');
    menos.disabled = v <= min;
    mas.disabled = v >= max;
    // Si el botón se desactiva, el foco no se pierde: pasa al otro.
    if (b.disabled) (b === menos ? mas : menos).focus();
    h.dispatchEvent(new Event('change', { bubbles: true }));
  });

  return { html };
})();
