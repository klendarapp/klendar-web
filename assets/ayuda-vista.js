/* Klendar — la Ayuda (preguntas frecuentes) dentro de «Tu cuenta» (/cuenta/ayuda)
 * y del panel (/panel/ayuda), en los 8 idiomas, como la Ayuda de la app.
 *
 * Las preguntas salen de `/assets/ayuda-web.json` (lo genera `ayuda.py` con
 * `build_pages.py`; las traducciones, `ayuda_idiomas/<lang>.json`). Lo mismo que
 * `/preguntas` y `/en/faq` (`assets/ayuda.js`, que solo están en español e
 * inglés): dos pestañas, «Para ti» y «Para negocios», un índice de categorías
 * en cada una, y un buscador que ignora tildes y mayúsculas; si en la pestaña
 * no hay nada y en la otra sí, lo dice y deja saltar. `#<id>` (o `#faq-<id>`)
 * abre esa pregunta y `#cat-<id>`, esa categoría.
 *
 * Todo va con `translate="no"`: ya viene en su idioma (el traductor «por lo que
 * se ve», assets/i18n.js, no lo toca). Los textos de los controles son los de la
 * Ayuda de la app (`help*` y `common*` de los `.arb`).
 *
 *   KL_AYUDA.monta(elemento, { lang, pestana: 'ti' | 'negocios' })
 */
(function () {
  'use strict';
  const T = {
    es: {"buscar": "Buscar: código, reserva, calendario…", "borrar": "Borrar la búsqueda", "indice": "Categorías", "una": "1 resultado", "varias": "%d resultados", "nada": "No hay nada con «%s».", "otra1": "En «%t» hay 1.", "otraN": "En «%t» hay %d.", "ver": "Verlas en «%t»", "error": "Algo ha fallado. Inténtalo de nuevo.", "reintentar": "Reintentar"},
    en: {"buscar": "Search: code, reservation, calendar…", "borrar": "Clear search", "indice": "Categories", "una": "1 result", "varias": "%d results", "nada": "Nothing matches “%s”.", "otra1": "In “%t” there is 1.", "otraN": "In “%t” there are %d.", "ver": "See them in “%t”", "error": "Something went wrong. Please try again.", "reintentar": "Retry"},
    ca: {"buscar": "Busca: codi, reserva, calendari…", "borrar": "Esborra la cerca", "indice": "Categories", "una": "1 resultat", "varias": "%d resultats", "nada": "No hi ha res amb «%s».", "otra1": "A «%t» n'hi ha 1.", "otraN": "A «%t» n'hi ha %d.", "ver": "Mostra-les a «%t»", "error": "Alguna cosa no ha anat bé. Torna-ho a provar.", "reintentar": "Torna-ho a provar"},
    gl: {"buscar": "Buscar: código, reserva, calendario…", "borrar": "Borrar a busca", "indice": "Categorías", "una": "1 resultado", "varias": "%d resultados", "nada": "Non hai nada con «%s».", "otra1": "En «%t» hai 1.", "otraN": "En «%t» hai %d.", "ver": "Velas en «%t»", "error": "Algo fallou. Téntao de novo.", "reintentar": "Tentar de novo"},
    eu: {"buscar": "Bilatu: kodea, erreserba, egutegia…", "borrar": "Ezabatu bilaketa", "indice": "Kategoriak", "una": "1 emaitza", "varias": "%d emaitza", "nada": "Ez dago ezer «%s» bilaketarekin.", "otra1": "«%t» atalean bat dago.", "otraN": "«%t» atalean %d daude.", "ver": "Ikusi «%t» atalean", "error": "Zerbaitek huts egin du. Saiatu berriro.", "reintentar": "Saiatu berriro"},
    fr: {"buscar": "Chercher : code, réservation, agenda…", "borrar": "Effacer la recherche", "indice": "Catégories", "una": "1 résultat", "varias": "%d résultats", "nada": "Aucun résultat pour « %s ».", "otra1": "Il y en a 1 dans « %t ».", "otraN": "Il y en a %d dans « %t ».", "ver": "Les voir dans « %t »", "error": "Un problème est survenu. Réessaie.", "reintentar": "Réessayer"},
    de: {"buscar": "Suchen: Code, Reservierung, Kalender…", "borrar": "Suche löschen", "indice": "Kategorien", "una": "1 Ergebnis", "varias": "%d Ergebnisse", "nada": "Nichts gefunden zu „%s“.", "otra1": "In „%t“ gibt es 1.", "otraN": "In „%t“ gibt es %d.", "ver": "In „%t“ ansehen", "error": "Etwas ist schiefgelaufen. Versuch es noch mal.", "reintentar": "Erneut versuchen"},
    it: {"buscar": "Cerca: codice, prenotazione, calendario…", "borrar": "Cancella la ricerca", "indice": "Categorie", "una": "1 risultato", "varias": "%d risultati", "nada": "Niente con «%s».", "otra1": "In «%t» ce n’è 1.", "otraN": "In «%t» ce ne sono %d.", "ver": "Vedile in «%t»", "error": "Qualcosa è andato storto. Riprova.", "reintentar": "Riprova"},
  };
  const PESTANAS = ['ti', 'negocios'];
  let datos = null;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pliega = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  // Los enlaces de la Ayuda van a la web (`https://klendar.app/…`): aquí, relativos.
  const enlace = (u) => String(u).replace(/^https:\/\/klendar\.app(?=\/)/, '');

  async function carga() {
    if (datos) return datos;
    const r = await fetch('/assets/ayuda-web.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(`ayuda ${r.status}`);
    datos = await r.json();
    return datos;
  }

  /** La respuesta: texto y enlaces, como en la app. */
  const respuesta = (trozos) => trozos.map((x) => (x.u
    ? `<a class="link" href="${esc(enlace(x.u))}"${/^https?:/.test(enlace(x.u)) ? ' target="_blank" rel="noopener"' : ''}>${esc(x.t)}</a>`
    : esc(x.t))).join('');

  function html(d, lang) {
    const t = T[lang];
    const nombres = d.tabs[lang] || d.tabs.es;
    const pestanas = PESTANAS.map((k) => `<button type="button" role="tab" id="ay-tab-${k}" aria-controls="ay-${k}">${esc(nombres[k])}</button>`).join('');
    const panel = (k) => {
      const cats = (d.categories[k] || []).map((c) => ({ id: c.id, nombre: c[lang] || c.es, xs: d[lang][k].filter((p) => p.c === c.id) }))
        .filter((c) => c.xs.length);
      const indice = cats.map((c) => `<li><a href="#cat-${esc(c.id)}">${esc(c.nombre)}</a></li>`).join('');
      const cuerpo = cats.map((c) => `<section class="ayuda-cat" id="cat-${esc(c.id)}" aria-labelledby="cat-${esc(c.id)}-t">
        <h3 id="cat-${esc(c.id)}-t">${esc(c.nombre)}</h3>
        ${c.xs.map((p) => `<details class="faq" id="faq-${esc(p.id)}"><summary>${esc(p.q)}</summary><p>${respuesta(p.a)}</p></details>`).join('')}
      </section>`).join('');
      return `<section id="ay-${k}" role="tabpanel" aria-labelledby="ay-tab-${k}">
        <h2 class="ayuda-titulo">${esc(nombres[k])}</h2>
        <nav class="ayuda-indice" aria-label="${esc(`${t.indice}: ${nombres[k]}`)}"><ul>${indice}</ul></nav>
        ${cuerpo}</section>`;
    };
    return `<div class="ayuda js" data-ayuda-vista translate="no" lang="${esc(lang)}">
      <label class="ayuda-buscar"><span class="ayuda-titulo">${esc(t.buscar)}</span><input type="search" placeholder="${esc(t.buscar)}" aria-label="${esc(t.buscar)}" autocomplete="off" enterkeyhint="search"></label>
      <div class="ayuda-pestanas" role="tablist">${pestanas}</div>
      <div class="ayuda-estado" role="status" aria-live="polite"></div>
      ${PESTANAS.map(panel).join('')}
    </div>`;
  }

  function vivo(raiz, lang, inicial) {
    const t = T[lang];
    const tabs = [...raiz.querySelectorAll('[role=tab]')];
    const paneles = tabs.map((b) => raiz.querySelector(`#${b.getAttribute('aria-controls')}`));
    const q = raiz.querySelector('input[type=search]');
    const estado = raiz.querySelector('.ayuda-estado');
    const items = paneles.map((p) => [...p.querySelectorAll('details.faq')].map((d) => ({ d, texto: pliega(d.textContent) })));
    let actual = Math.max(0, PESTANAS.indexOf(inicial));

    function elige(i, foco) {
      actual = i;
      tabs.forEach((b, k) => {
        b.setAttribute('aria-selected', String(k === i));
        b.tabIndex = k === i ? 0 : -1;
        paneles[k].hidden = k !== i;
      });
      if (foco) tabs[i].focus();
      filtra();
    }
    function filtra() {
      const crudo = q.value.trim();
      const palabras = pliega(crudo).split(/\s+/).filter(Boolean);
      const cuentas = items.map((lista) => lista.reduce((n, it) => {
        const si = !palabras.length || palabras.every((w) => it.texto.includes(w));
        it.d.hidden = !si;
        return n + (si ? 1 : 0);
      }, 0));
      paneles.forEach((p) => {
        p.querySelectorAll('.ayuda-cat').forEach((c) => { c.hidden = !c.querySelector('details.faq:not([hidden])'); });
        const ind = p.querySelector('.ayuda-indice');
        if (ind) ind.hidden = palabras.length > 0;
      });
      estado.textContent = '';
      if (!palabras.length) return;
      const aqui = cuentas[actual];
      const otra = 1 - actual;
      const p = document.createElement('p');
      p.textContent = aqui ? (aqui === 1 ? t.una : t.varias.replace('%d', aqui)) : t.nada.replace('%s', crudo);
      estado.appendChild(p);
      if (!aqui && cuentas[otra]) {
        const nombre = tabs[otra].textContent.trim();
        const o = document.createElement('p');
        o.className = 'ayuda-otra';
        o.textContent = `${(cuentas[otra] === 1 ? t.otra1 : t.otraN.replace('%d', cuentas[otra])).replace('%t', nombre)} `;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pill ghost';
        b.textContent = t.ver.replace('%t', nombre);
        b.addEventListener('click', () => elige(otra, true));
        o.appendChild(b);
        estado.appendChild(o);
      }
    }
    tabs.forEach((b, i) => {
      b.addEventListener('click', () => elige(i));
      b.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); elige(1 - i, true); }
      });
    });
    q.addEventListener('input', filtra);
    // En el índice, el salto sin tocar la dirección (que es la de la pantalla).
    raiz.addEventListener('click', (e) => {
      const a = e.target.closest('.ayuda-indice a');
      if (!a) return;
      e.preventDefault();
      ve(a.getAttribute('href').slice(1));
    });
    function ve(h) {
      if (PESTANAS.includes(h)) { elige(PESTANAS.indexOf(h)); return; }
      const d = raiz.querySelector(`#${CSS.escape(h)}`) || raiz.querySelector(`#faq-${CSS.escape(h)}`);
      if (!d || !(d.tagName === 'DETAILS' || d.classList.contains('ayuda-cat'))) return;
      const i = paneles.findIndex((p) => p.contains(d));
      if (q.value) { q.value = ''; }
      if (i >= 0) elige(i);
      if (d.tagName === 'DETAILS') d.open = true;
      d.scrollIntoView({ block: 'start' });
      const foco = d.tagName === 'DETAILS' ? d.querySelector('summary') : d.querySelector('h3');
      if (foco) { if (foco.tagName === 'H3') foco.tabIndex = -1; foco.focus({ preventScroll: true }); }
    }
    elige(actual);
    const h = decodeURIComponent(location.hash.slice(1));
    if (h) ve(h);
  }

  async function monta(el, { lang = 'es', pestana = 'ti' } = {}) {
    if (!el) return;
    const l = T[lang] ? lang : 'es';
    el.innerHTML = '<div class="ayuda-cargando" aria-busy="true"></div>';
    try {
      const d = await carga();
      if (!d[l]) throw new Error('sin idioma');
      el.innerHTML = html(d, l);
      vivo(el.querySelector('[data-ayuda-vista]'), l, pestana);
    } catch {
      el.innerHTML = `<div class="ayuda-error" translate="no"><p>${esc(T[l].error)}</p><button type="button" class="pill">${esc(T[l].reintentar)}</button></div>`;
      el.querySelector('button').onclick = () => monta(el, { lang: l, pestana });
    }
  }

  /** El título de una pregunta en su idioma (las citas del asistente: el
   * servidor las da en español o inglés). null si aún no se ha cargado. */
  const titulo = (id, lang) => {
    if (!datos) return null;
    const l = datos[lang] ? lang : 'es';
    for (const k of PESTANAS) {
      const p = (datos[l][k] || []).find((x) => x.id === id);
      if (p) return p.q;
    }
    return null;
  };

  window.KL_AYUDA = { monta, titulo, carga };
})();
