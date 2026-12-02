// «Echa la cuenta» de /para-negocios y /en/for-business (build_pages.py).
// Antes en línea; la CSP de scripts no lo deja (RUNBOOK §4zzz-csp). El idioma,
// el de la página. El precio del plan, en `data-plan` de #calc: con `PRECIOS`
// apagado (functions/_lib/chrome.js) build_pages.py lo quita y la cuenta no
// habla del plan. Sin JavaScript, los campos se quedan sin resultado.
// Los idiomas nuevos de la web pública (§4zzz-web8): con assets/web-idioma.js, su diccionario; sin él, español o inglés, como siempre.
globalThis.KLW = globalThis.KLW || { t: (en, es, ing, v) => (globalThis.KL_WEB ? globalThis.KL_WEB.t(en, es, ing, v) : String(en ? ing : es).replace(/\{(\d+)\}/g, (m, k) => (v && v[k] !== undefined ? v[k] : m))), r: (en, es, ing) => (globalThis.KL_WEB ? globalThis.KL_WEB.r(en, es, ing) : en ? ing : es), o: (en, es, ing) => (globalThis.KL_WEB ? globalThis.KL_WEB.o(en, es, ing) : en ? ing : es) };
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var caja = $('calc');
  if (!caja || !$('c-out')) return;
  var en = (document.documentElement.lang || 'es').slice(0, 2) === 'en';
  var plan = caja.hasAttribute('data-plan') ? +caja.getAttribute('data-plan') || 0 : 0;
  var eur = function (n) { return n.toLocaleString(KLW.t(en, 'es-ES', 'en-GB'), { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  function calc() {
    var t = +$('c-ticket').value || 0, d = +$('c-desc').value || 0;
    var g = +$('c-gente').value || 0, m = +$('c-margen').value || 0;
    var cobras = t * (1 - d / 100);
    var ingresos = cobras * g;
    var margen = ingresos * m / 100;
    var paraPagarlo = cobras * m / 100 > 0 ? Math.ceil(plan / (cobras * m / 100)) : 0;
    $('c-out').innerHTML = KLW.t(en, '<b>{0} al mes</b> de caja con esa oferta, {1} de margen.', '<b>{0} a month</b> through the till from that offer, {1} in margin.', [eur(ingresos), eur(margen)])
      + (plan ? KLW.t(en, ' El plan cuesta {0} + IVA: lo pagas con <b>{1}</b> al mes.', ' The plan costs {0} + VAT: <b>{1}</b> a month pays for it.',
        [eur(plan), paraPagarlo + (paraPagarlo === 1 ? KLW.t(en, ' canje', ' redemption') : KLW.t(en, ' canjes', ' redemptions'))]) : '')
      + '<br><span class="mu">' + KLW.t(en, 'Cada persona te paga {0} en vez de {1}. Si esa gente iba a venir igual, el descuento te cuesta {2}.',
        'Each person pays you {0} instead of {1}. If they were coming anyway, the discount costs you {2}.', [eur(cobras), eur(t), eur(t * d / 100 * g)]) + '</span>';
  }
  ['c-ticket', 'c-desc', 'c-gente', 'c-margen'].forEach(function (id) {
    $(id).addEventListener('input', calc);
  });
  calc();
})();
