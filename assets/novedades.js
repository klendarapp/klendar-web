// «Novedades» (/novedades y /en/whats-new) en el idioma de quien la lee
// (RUNBOOK §2-bis de la app). Las dos páginas se generan en español e inglés
// (`build_pages.py`, de `assets/novedades.json`) y no hay rutas por idioma:
// con catalán, gallego o euskera elegidos (`klendar_lang`, o el de tu cuenta,
// que pone cabecera.js) se ve /novedades y, con francés, alemán o italiano,
// /en/whats-new; aquí se pintan los puntos en ese idioma, del mismo
// novedades.json que lee la app. Si falta un idioma, el español. Sin red o
// con un json raro, se queda lo que ya hay.
(() => {
  'use strict';
  const IDIOMAS = ['es', 'en', 'ca', 'gl', 'eu', 'fr', 'de', 'it'];
  let l;
  try { l = localStorage.getItem('klendar_lang'); } catch { l = null; }
  const pagina = (document.documentElement.lang || 'es').slice(0, 2);
  if (!IDIOMAS.includes(l) || l === pagina) return;
  const main = document.querySelector('main.doc');
  if (!main?.querySelector('[data-novedades]')) return;
  // Los textos de la página, con las palabras de la app (`releaseNotes*`).
  const T = {
    es: ['Novedades', 'Lo nuevo de cada versión de la app de Klendar. Actualízala desde Google Play o la App Store para tenerlo.', 'Versión {v}', 'próximamente', '¿Algo no va bien? Cuéntanoslo en {correo}.'],
    en: ["What's new", "What's new in each version of the Klendar app. Update it from Google Play or the App Store to get it.", 'Version {v}', 'coming soon', 'Something not working? Tell us at {correo}.'],
    ca: ['Novetats', 'Les novetats de cada versió de l’app de Klendar. Actualitza-la des de Google Play o l’App Store per tenir-les.', 'Versió {v}', 'aviat', 'Alguna cosa no va bé? Explica-ho a {correo}.'],
    gl: ['Novidades', 'O novo de cada versión da app de Klendar. Actualízaa desde Google Play ou a App Store para telo.', 'Versión {v}', 'proximamente', 'Algo non vai ben? Cóntanolo en {correo}.'],
    eu: ['Berritasunak', 'Klendar aplikazioaren bertsio bakoitzeko berritasunak. Eguneratu Google Play edo App Store bidez izateko.', '{v} bertsioa', 'laster', 'Zerbait ez dabil ondo? Kontaiguzu hemen: {correo}.'],
    fr: ['Nouveautés', 'Les nouveautés de chaque version de l’app Klendar. Mets-la à jour depuis Google Play ou l’App Store pour en profiter.', 'Version {v}', 'bientôt', 'Quelque chose ne marche pas ? Dis-le-nous à {correo}.'],
    de: ['Was ist neu', 'Das Neue in jeder Version der Klendar-App. Aktualisiere sie über Google Play oder den App Store, um es zu bekommen.', 'Version {v}', 'demnächst', 'Funktioniert etwas nicht? Schreib uns an {correo}.'],
    it: ['Novità', 'Le novità di ogni versione dell’app Klendar. Aggiornala da Google Play o dall’App Store per averle.', 'Versione {v}', 'in arrivo', 'Qualcosa non funziona? Scrivici a {correo}.'],
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const correo = '<a href="mailto:info@klendar.app">info@klendar.app</a>';
  fetch('/assets/novedades.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d || !Array.isArray(d.versiones)) return;
      const [titulo, lead, version, pronto, nota] = T[l];
      const partes = [`<h1>${esc(titulo)}</h1>`, `<p class="lead">${esc(lead)}</p>`];
      for (const v of d.versiones) {
        const puntos = Array.isArray(v[l]) && v[l].length ? v[l] : v.es;
        if (!Array.isArray(puntos)) return;
        const t = esc(version.replace('{v}', v.version)) + (v.proxima ? ` · ${esc(pronto)}` : '');
        partes.push(`<h2 id="v${esc(v.version)}">${t}</h2>\n<ul>${puntos.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`);
      }
      partes.push(`<p class="note">${esc(nota).replace('{correo}', correo)}</p>`);
      main.lang = l;
      main.innerHTML = partes.join('\n');
      document.title = `${titulo} · Klendar`;
      // El ancla de una versión (#v0.1.15), donde estaba.
      if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
    })
    .catch(() => { /* sin red: se queda la de la página */ });
})();
