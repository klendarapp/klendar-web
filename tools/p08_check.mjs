// P08 de la lista única de arreglos (11-12): «Descubrir, filtros, ubicación
// y fichas», lo que toca la web (migraciones 20261299800700… de la app).
//
//   A-09  «Dejar de compartir» pone en pausa los avisos «Donde esté» y lo
//         dice (también en «Avísame si…», con `sharing` de
//         my_nearby_location; sin la migración, el texto de antes).
//   A-49  «Ofertas cerca de ti» y «Avísame si…» comparten el tope de 3 al
//         día, y lo dicen los dos.
//   A-58  «Qué hacer hoy en…» dice el día de 6:00 a 6:00 (KZ.hoyNoche).
//   A-50  «¡Hecho! Tus amigos verán que vas» solo con el permiso encendido
//         (sin saberlo, la frase privada) y fuera de un sitio sensible.
//   A-64  ¿Qué? con «Buscar: bar, peluquería…» entre los tipos.
//   A-56  Un evento sin hora de fin: el .ics, «cierre (03:00)» y la historia.
//   A-60  Los gustos, de 1 a 5 (como la app).
//   A-202 «Lo que has ahorrado» explica el tope del «precio de antes».
//   A-145 «Hoy llueve: primero, planes bajo techo · Quitar» y el texto del enlace de amigo.
//   A-57  «Hoy no abro» se ve también sin horario y en un organizador.
//   A-65  «Planes con niños»: sin negocios parados por impago ni sin
//         verificar; el reintento sin review_only, solo con un 400.
//   A-206 «Lo que has pedido»: un local que llegó y ya no está, «Estuvo en
//         Klendar» (gone), con «Quitar de la lista» y sin enlace a su ficha.
//
// Sin Supabase ni navegador: el código y los diccionarios, con lo justo.
//
//   node tools/p08_check.mjs
import { readFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const lee = (p) => readFileSync(new URL(p, raiz), 'utf8');
let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};
const IDIOMAS = ['ca', 'gl', 'eu', 'fr', 'de', 'it'];
/** ¿Está la frase en el inglés y en los 6 diccionarios de «Tu cuenta»? */
const enTodos = (frase, area = 'assets/cuenta') => {
  const faltan = [];
  if (!lee(`${area}/i18n.js`).includes(JSON.stringify(frase))) faltan.push('en');
  for (const l of IDIOMAS) if (!lee(`${area}/i18n/${l}.js`).includes(JSON.stringify(frase))) faltan.push(l);
  return faltan;
};

const cuenta = lee('assets/cuenta/cuenta.js');

// ── A-09 · «Dejar de compartir» y los avisos «Donde esté» ───────────────────
{
  const revocar = 'Borramos tu última posición y desactivamos «Ofertas cerca de ti». Tus avisos «Donde esté» quedan en pausa hasta que vuelvas a compartir.';
  const parados = 'Tus avisos «Donde esté» están en pausa porque dejaste de compartir tu ubicación. Vuelven en cuanto la compartas otra vez desde la app de Klendar.';
  ok('A-09. la confirmación de «Dejar de compartir» habla de los avisos «Donde esté»', cuenta.includes(`t('${revocar}')`));
  ok('A-09. ya no dice solo «Cerca de ti»', !cuenta.includes("desactivamos las notificaciones de «Cerca de ti».'"));
  ok('A-09. «Avísame si…» mira `sharing` y, sin la migración (sin la clave), el texto de antes',
    /const parados = enPausa && posicion\.sharing === false;/.test(cuenta) && cuenta.includes(`t('${parados}')`)
    && cuenta.includes('no sabemos dónde estás. Abre la app de Klendar de vez en cuando'));
  for (const f of [revocar, parados]) {
    const faltan = enTodos(f);
    ok(`A-09. en los 8 idiomas: «${f.slice(0, 40)}…»`, !faltan.length, faltan.join(', '));
  }
}

// ── A-49 · el tope de 3 al día, compartido ──────────────────────────────────
{
  const frases = [
    'Como mucho 3 al día, junto con «Avísame si…»',
    'Te avisamos cuando algo a {km} encaje (la distancia de «Ofertas cerca de ti»). Como mucho 3 al día, contando también «Ofertas cerca de ti».',
    'Te avisamos cuando algo en {city} encaje (tu ciudad). Como mucho 3 al día, contando también «Ofertas cerca de ti».',
    'Te avisamos cuando algo a 5 km de donde estés encaje. Como mucho 3 al día, contando también «Ofertas cerca de ti».',
  ];
  ok('A-49. «Ofertas cerca de ti» dice que el tope es junto con «Avísame si…»',
    cuenta.includes(`sw('cerca', 'Ofertas cerca de ti', prefs.notify_nearby, '${frases[0]}')`));
  ok('A-49. las tres zonas de «Avísame si…» lo dicen, traducidas (no solo en inglés)',
    frases.slice(1).every((f) => cuenta.includes(`t('${f}')`)) && !cuenta.includes('(your city). At most 3 a day.`'));
  for (const f of frases) {
    const faltan = enTodos(f);
    ok(`A-49. en los 8 idiomas: «${f.slice(0, 40)}…»`, !faltan.length, faltan.join(', '));
  }
}

// ── A-58 · «Qué hacer hoy en…» de madrugada ─────────────────────────────────
{
  const views = lee('functions/_lib/views.js');
  ok('A-58. la cabecera de «Qué hacer hoy en…» usa el día de 6:00 a 6:00',
    views.includes('const fecha = KZ.fmt(`${KZ.hoyNoche(tzCiudad)}T12:00:00Z`') && !views.includes('KZ.fmt(`${KZ.hoy(tzCiudad)}T12:00:00Z`'));
}

// ── A-50 · «Tus amigos verán que vas» ───────────────────────────────────────
{
  const pub = lee('assets/amigos.js');
  const am = lee('assets/cuenta/amigos.js');
  ok('A-50. la ficha pública: permiso encendido y sin sitio sensible',
    pub.includes('c.data.share_plans === true && !d.sensitive ? T.doneShare : T.doneNoShare'));
  ok('A-50. «Tu cuenta»: sin saber el permiso, la frase privada; y sensitive de offer_friends',
    !am.includes("cons?.share_plans === false ? 'Hecho. Está en tus planes.'")
    && am.includes("cons?.share_plans === true && social?.sensitive !== true ? '¡Hecho!")
    && am.includes("quitar ? null : llamar('offer_friends', { p_offer: id }).catch(() => null)"));
}

// ── A-57 · «Hoy no abro» sin horario ────────────────────────────────────────
{
  const views = lee('functions/_lib/views.js');
  ok('A-57. sin horario o de organizador, «Cerrado hoy · vuelve mañana» con «Cerrar por hoy»',
    views.includes('if (cerradoPorHoy && sinLineaEstado && !ahoraC)') && views.includes('S.closedTodayBack')
    && views.includes("closedTodayBack: 'Cerrado hoy · vuelve mañana'") && views.includes("closedTodayBack: 'Closed today · back tomorrow'"));
  const faltan = IDIOMAS.filter((l) => !lee(`functions/_lib/i18n/${l}.js`).includes('"Cerrado hoy · vuelve mañana"'));
  ok('A-57. en los 8 idiomas', !faltan.length, faltan.join(', '));
}

// ── A-65 · «Planes con niños» ───────────────────────────────────────────────
{
  const explore = lee('functions/_lib/explore.js');
  const pub = lee('functions/_lib/public.js');
  const i = explore.indexOf("'&amenities=ov.%7Bkids,play_area%7D");
  const trozo = explore.slice(i, i + 400);
  ok('A-65. los sitios para niños, sin parados por impago y solo verificados',
    i > 0 && trozo.includes('&billing_hold=is.null') && trozo.includes('&verification_status=eq.verified'));
  ok('A-65. negociosPublicos reintenta sin review_only solo con un 400',
    /if \(!\/: 400\\b\/\.test\(String\(e\?\.message \|\| ''\)\)\) throw e;/.test(pub));
}

// ── A-206 · «Estuvo en Klendar» ─────────────────────────────────────────────
{
  const crecer = lee('assets/cuenta/crecer.js');
  ok("A-206. ESTADO_PEDIDO conoce 'gone'", /gone: 'Estuvo en Klendar'/.test(crecer));
  ok('A-206. con gone, «Quitar de la lista» y sin «Ver su ficha»',
    crecer.includes("x.status === 'closed' || x.status === 'gone' ? 'Quitar de la lista' : 'Retirar'")
    && crecer.includes("const live = x.status === 'live' && x.business_id;")
    && crecer.includes("b.dataset.estado === 'closed' || b.dataset.estado === 'gone'"));
  const faltan = enTodos('Estuvo en Klendar');
  ok('A-206. «Estuvo en Klendar» en los 8 idiomas', !faltan.length, faltan.join(', '));
}

// ── A-64 · ¿Qué? con buscador ────────────────────────────────────────────────
{
  const ex = lee('functions/_lib/explore.js');
  const kc = lee('assets/categorias.js');
  ok('A-64. la cuadrícula de ¿Qué? lleva su hueco de búsqueda y categorias.js nuevo',
    ex.includes('<div data-cat-busca data-lang="${esc(lang)}" hidden></div>')
    && !ex.includes('/assets/categorias.js?v=8"'));
  ok('A-64. categorias.js lo rellena con la búsqueda del selector (encaja)',
    kc.includes('KlendarCategorias.mejoraBusca = function mejoraBusca(caja)')
    && kc.includes("document.querySelectorAll('[data-cat-busca]').forEach((c) => KlendarCategorias.mejoraBusca(c))")
    && kc.includes("const ok = encaja({ slug: input ? input.value : '', names: { x: t ? t.textContent : '' } }, q);"));
  const falta = [];
  for (const l of IDIOMAS) {
    const d = lee(`functions/_lib/i18n/${l}.js`);
    for (const f of ['Buscar: bar, peluquería, teatro…', 'Buscar una categoría', 'Ninguna categoría encaja con «{q}».']) {
      if (!d.includes(JSON.stringify(f))) falta.push(`${l}: ${f}`);
    }
  }
  ok('A-64. sus textos en la web pública de los 8 idiomas', !falta.length, falta.join(' · '));
  // La búsqueda de verdad: «pelu» da la peluquería por su nombre y «copas»
  // el bar por sus palabras.
  const KC = (await import('../assets/categorias.js')).default || globalThis.KlendarCategorias;
  ok('A-64. encaja con el nombre de la celda y las palabras del tipo',
    KC.encaja({ slug: 'hairdresser', names: { x: 'Peluquerías' } }, 'pelu')
    && !KC.encaja({ slug: 'hairdresser', names: { x: 'Peluquerías' } }, 'sushi'));
}

// ── A-56 · un evento sin hora de fin ───────────────────────────────────────
{
  const v = lee('functions/_lib/views.js');
  const h = lee('functions/_lib/historia.js');
  ok('A-56. el .ics: su fin, el de la base o 6 h (no 2 h)',
    v.includes('const fin = o.event_end_at || finAuto || new Date(new Date(ini).getTime() + 6 * 3600e3).toISOString();')
    && v.includes('icsHref(o, o.venue_address || where, `${BASE}${path}`, finAuto?.ends_at || null)'));
  ok('A-56. «22:00 – cierre (03:00)» si cierra el local',
    v.includes("finAuto?.at_close && finAuto.ends_at ? ` – ${tx(en, 'cierre ({0})', 'closing ({0})'"));
  ok('A-56. la historia acaba con el evento (no al empezar)',
    h.includes("rpc('event_default_end', { p_business: o.business_id, p_at: o.event_at, p_elsewhere: !!o.venue_address })")
    && h.includes('ends: flash ? o.redeem_end_at : finEvento,')
    && !h.includes('o.event_end_at || o.event_at || null'));
  const falta = IDIOMAS.filter((l) => !lee(`functions/_lib/i18n/${l}.js`).includes('"cierre ({0})"'));
  ok('A-56. «cierre ({0})» en los 8 idiomas', !falta.length, falta.join(', '));
}

// ── A-60 · los gustos, de 1 a 5 ────────────────────────────────────────────
{
  ok('A-60. «Tu cuenta»: los gustos se guardan con 1 (antes, 3)',
    cuenta.includes("$('#g-guardar').disabled = n < 1 || n > 5;")
    && !cuenta.includes("t('Elige al menos 3')") && !cuenta.includes("t('Elige de 3 a 5"));
  const faltan = ['Elige al menos una', 'Elige de 1 a 5', 'Elige de 1 a 5 y te lo enseñamos antes en Descubre. Lo demás sigue saliendo.']
    .flatMap((f) => enTodos(f).map((l) => `${l}: ${f}`));
  ok('A-60. sus textos en los 8 idiomas', !faltan.length, faltan.join(' · '));
}

// ── A-145 · Descubre dice lo que hace ─────────────────────────────────────
{
  const ex = lee('functions/_lib/explore.js');
  const av = lee('assets/avisos.js');
  ok('A-145. con lluvia, el aviso «Hoy llueve…» con «Quitar» (tiempo=0) y su ×',
    ex.includes("const lluvia = descubre && tiempo === 'rain' && !vacio")
    && ex.includes('href="${esc(link({ tiempoOff: true }))}" data-lluvia-quitar')
    && ex.includes('${visita}${viaje}${ubic}${lluvia}') && ex.includes('/assets/avisos.js?v=5'));
  ok('A-145. avisos.js lo enseña una vez al día (de 6:00 a 6:00) y la × lo quita',
    av.includes("localStorage.setItem('klendar.lluvia', hoy)") && av.includes('n.getHours() - 6')
    && av.includes("ll.querySelector('[data-lluvia-x]')"));
  const falta = [];
  for (const l of IDIOMAS) {
    const d = lee(`functions/_lib/i18n/${l}.js`);
    for (const f of ['Hoy llueve: primero, planes bajo techo', 'Quitar']) if (!d.includes(JSON.stringify(f))) falta.push(`${l}: ${f}`);
  }
  ok('A-145. sus textos en la web pública de los 8 idiomas', !falta.length, falta.join(' · '));
  const am = lee('assets/cuenta/amigos.js');
  ok('A-145. el enlace de amigo no promete que se vean los planes (PA-17)',
    am.includes('Hazte mi amigo en Klendar y podremos invitarnos a planes: ${url}') && !am.includes('a qué planes vamos'));
  const f = 'Hazte mi amigo en Klendar y podremos invitarnos a planes: {url}';
  const faltan = IDIOMAS.filter((l) => !lee(`assets/cuenta/i18n/${l}.js`).includes(JSON.stringify(f)));
  ok('A-145. el enlace de amigo en los 8 idiomas', !faltan.length, faltan.join(', '));
}

// ── A-202 · el tope de «Lo que has ahorrado» ─────────────────────────────
{
  const ah = lee('assets/cuenta/ahorro.js');
  const f = 'Tampoco suma un precio de antes fuera de lo normal: más de 500 €, o más de 10 veces lo pagado si pasa de 100 €.';
  ok('A-202. «¿Cómo se calcula?» dice el tope', ah.includes(f) && ah.includes("over 10 times what you paid if it's above €100"));
  const m = ah.match(/: '(Es aproximado\.[^']*)'/);
  const faltan = m ? IDIOMAS.filter((l) => !lee(`assets/cuenta/i18n/${l}.js`).includes(JSON.stringify(m[1]))) : ['es'];
  ok('A-202. en los 8 idiomas', !faltan.length, faltan.join(', '));
}

if (fallos) {
  console.log(`\n${fallos} fallo(s)`);
  process.exit(1);
}
console.log('\nP08: todo bien');
