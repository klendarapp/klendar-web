// La portada en tu idioma: el que elegiste en el selector (`klendar_lang`) o, si no has elegido, el del
// correo del que vienes (`?lang=fr`), en su página (/en, /fr, /ca…), si está publicada (su `hreflang`).
// Sin elegir, el navegador en inglés, francés, alemán o italiano va a la suya (aprobado por Iván el 27-12;
// antes, todos a la inglesa); los demás, aquí.
// Va en el <head> de la portada española, sin `defer` y detrás de los `hreflang`, para irse antes de pintar
// (antes, en línea; la CSP de scripts ya no lo deja, RUNBOOK §4zzz-csp).
(function(){try{var p=location.pathname;if(p!=='/')return;
// Los buscadores (Google lee con el navegador en inglés) ven la portada española tal cual:
// si no, indexan /en como si fuera klendar.app (aprobado por Iván el 25-11).
if(/bot|crawl|spider|slurp|mediapartners|google-inspectiontool|lighthouse|bingpreview|facebookexternalhit|embedly|whatsapp|telegram|discord|twitter|linkedin/i.test(navigator.userAgent||''))return;
var s=localStorage.getItem('klendar_lang')||((/[?&]lang=(\w\w)(?=&|$)/.exec(location.search)||[])[1]||'').toLowerCase();
var l=s?(/^(en|ca|gl|eu|fr|de|it)$/.test(s)?s:''):((/^(en|fr|de|it)\b/i.exec(navigator.language||'')||[])[1]||'').toLowerCase();
if(l&&l!=='en'&&!document.querySelector('link[rel="alternate"][hreflang="'+l+'"]'))l=/^(fr|de|it)$/.test(l)?'en':'';
if(l)location.replace('/'+l+location.hash);}catch(e){}})();
