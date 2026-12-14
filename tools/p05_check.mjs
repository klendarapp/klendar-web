// P05 de la lista única de arreglos (14-12): «Reservas, códigos, lista de
// espera y la puerta», lo que toca la web (migraciones 20261299801000… de la
// app). Cada bloque dice su arreglo.
//
// Sin Supabase ni navegador: el código y los diccionarios, con lo justo. Lo
// que llama a una función nueva de la base cae a lo de antes si no está (la
// web publicada va contra prod, que puede no tener aún la migración).
//
//   node tools/p05_check.mjs
import { readFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const lee = (p) => readFileSync(new URL(p, raiz), 'utf8');
let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  console.log(`${cond ? '  ok  ' : '  FALLA  '}${nombre}${!cond && extra ? ` (${extra})` : ''}`);
  if (!cond) fallos++;
};
const IDIOMAS = ['ca', 'gl', 'eu', 'fr', 'de', 'it'];
const enTodos = (frase, area = 'panel') => {
  const faltan = [];
  const en = area === 'panel' ? 'panel/i18n.js' : 'assets/cuenta/i18n.js';
  const dic = (l) => (area === 'panel' ? `panel/i18n/${l}.js` : `assets/cuenta/i18n/${l}.js`);
  if (!lee(en).includes(JSON.stringify(frase))) faltan.push('en');
  for (const l of IDIOMAS) if (!lee(dic(l)).includes(JSON.stringify(frase))) faltan.push(l);
  return faltan;
};
const ochoIdiomas = (frases, area = 'panel') => {
  for (const f of frases) {
    const faltan = enTodos(f, area);
    ok(`en los 8 idiomas (${area}): «${f.slice(0, 50)}…»`, !faltan.length, faltan.join(', '));
  }
};

const panel = lee('panel/panel.js');

// ── A-17 · el código no vale después de la oferta; con reserva, sin duración ─
{
  ok('A-17. «¿Cuánto dura el código?» (no «vale», que suena a precio)',
    panel.includes('<p class="etq">¿Cuánto dura el código?</p>') && !panel.includes("I18N.t('¿Cuánto vale el código?')"));
  ok('A-17. «Hasta el final» en vez de «Sin caducidad»', !panel.includes("I18N.t('Sin caducidad')"));
  ok('A-17. con reserva no se elige la duración (fila escondida y su nota)',
    panel.includes("$('#ttlRow', v).hidden = !conCodigo || deRrpp || conReserva;")
    && panel.includes("$('#ttlReservaNota', v).hidden = !conCodigo || deRrpp || !conReserva;"));
  ok('A-17. con reserva se guarda sin duración (crear y editar)',
    panel.includes("code_ttl_minutes: val('code_ttl_minutes') && !reservas ? Number(val('code_ttl_minutes')) : null,")
    && panel.includes("code_ttl_minutes: val('code_ttl_minutes') && !(kind !== 'flash_offer' && campo('reservations_enabled').checked)"));
  ochoIdiomas(['¿Cuánto dura el código?', 'La reserva vale hasta que acaba el evento.', 'Hasta el final',
    'Desde que la persona lo consigue; como mucho, hasta que acaba la oferta.']);
}

// ── A-208 · «los códigos caducan a los pocos minutos» ya no es verdad ──────
{
  const publicas = ['index.html', 'preguntas.html', 'soporte.html', 'en.html', 'en/faq.html', 'en/support.html',
    'assets/ayuda.json', 'assets/ayuda-web.json'];
  for (const p of publicas) {
    const t = lee(p);
    ok(`A-208. ${p}: sin «pocos minutos» ni «within minutes» de los códigos`,
      !/caducan? a los pocos minutos|normalmente pocos minutos|expires? within minutes|usually a few minutes/.test(t));
  }
  ok('A-208. la Ayuda dice que nunca vale después de que acabe la oferta',
    lee('ayuda.py').includes('Nunca vale después de que acabe.'));
}

// ── A-18 · avisada de la lista de espera: «Coger mi plaza» ────────────────
// y A-149 (C53): tu puesto en la lista, no el total.
{
  const amigos = lee('assets/amigos.js');
  ok('A-18. la ficha avisada ofrece coger la plaza (y «Salir…» debajo)',
    amigos.includes('principal.textContent = T.takeSeat(hora);') && amigos.includes("salir.id = 'espera-salir';"));
  ok('A-149. la ficha dice tu puesto (position de my_waitlist_status)',
    amigos.includes('T.waitPlace(Number(espera.position))'));
  const web8 = (l) => lee(`functions/_lib/i18n/${l}.js`);
  for (const f of ['Coger mi plaza (hasta las {0})', 'Estás en la lista de espera: eres el siguiente',
    'Estás en la lista de espera: eres el {0}.º', 'Te hemos avisado de una plaza libre y te la guardamos hasta las {0}. Si no la coges, vuelves a la lista.']) {
    const faltan = IDIOMAS.filter((l) => !web8(l).includes(JSON.stringify(f)));
    ok(`en los 8 idiomas (web): «${f.slice(0, 50)}…»`, !faltan.length, faltan.join(', '));
  }
  ochoIdiomas(['Estás en la lista de espera para {n} personas'], 'cuenta');
}

// ── A-76 · quién anuló; A-67 · «Una plaza menos» con amigos que van ────────
{
  const app = lee('assets/cuenta/app.js');
  ok('A-76. «Tus códigos» dice quién lo anuló (y «Anulado» sin el dato)',
    app.includes("r.status === 'cancelled' ? anuladoPor(r.cancelled_by)") && app.includes("})[quien] || t('Anulado');"));
  ok('A-67. «Una plaza menos» con amigos que van lo explica', app.includes("e.clave === 'friends_going'"));
  ochoIdiomas(['Lo anulaste tú', 'Lo anuló el negocio', 'Retirado por Klendar', 'El negocio dejó Klendar',
    'Un amigo va con una de tus plazas: tiene que soltarla él antes de quitarla.',
    '{n} amigos van con tus plazas: tienen que soltarlas ellos antes de quitarlas.'], 'cuenta');
}

// ── A-19 · el sitio; A-158 · la edad; A-68 · quitar las reservas ──────────
{
  ok('A-19/A-158. «¿Guardar los cambios?» también con otro sitio o más edad',
    panel.includes("...(sitio ? ['sitio'] : []),") && panel.includes("...(edad ? ['edad'] : []),"));
  ok('A-68. quitar las reservas pregunta si siguen o se cancelan',
    panel.includes('const quitaReservas = evento') && panel.includes("cancelaReservas = r.que === 'cancel';"));
  ok('A-68. «Cancelarlas y avisar» llama a cancel_offer_bookings y, si falla, lo dice',
    panel.includes("rpc('cancel_offer_bookings', { p_offer: offerId })")
    && panel.includes("'Guardado, pero no hemos podido cancelar las reservas: siguen en pie.'"));
  ochoIdiomas(['Les contamos el sitio nuevo. Su reserva o código sigue valiendo.',
    'Les avisamos de la edad mínima nueva: en la puerta pueden pedirles el DNI.', 'Hay 1 reserva', 'Hay {n} reservas',
    '¿Siguen en pie o las cancelas y avisamos a cada persona? Si siguen, valen en la puerta como hasta ahora.',
    'Siguen en pie', 'Cancelarlas y avisar', 'Guardado, pero no hemos podido cancelar las reservas: siguen en pie.']);
}

// ── A-149 · los pequeños: «No vienen los demás», teléfono, agotada, cola,
// grupos; A-55 · lo cancelado (ficha y entrada) ───────────────────────────
{
  const app = lee('assets/cuenta/app.js');
  ok('A-149. «No vienen los demás» tras entrar una parte',
    app.includes("$('#no-vienen')?.addEventListener") && app.includes("llamar('redemption_rest_not_coming', { p_code: tk.code })"));
  ok('A-149. el teléfono que no se guardó se dice', app.includes("if (tk.phone === 'failed') toast("));
  const tarjeta = lee('assets/tarjeta.js');
  ok('A-149 (C1). una oferta agotada no dice «Conseguir el código»',
    tarjeta.includes("if (agotado) return `<span class=\"tj-cta\" aria-hidden=\"true\">${ic('oferta', 18)}<span>${esc(S.agotadoEspera)}</span></span>`;"));
  ok('A-149 (C54). salir de la cola no dice que no puedes volver',
    !lee('assets/cuenta/cola.js').includes('hoy no podrás volver a cogerlo'));
  ok('A-149 (C61). grupos: «hasta 72 horas (menos si la fecha está cerca)»',
    !/tienen 72 horas|Tienes <b>72 horas<\/b>/.test(lee('assets/textos-grupos.js') + lee('panel/grupos.js')));
  const views = lee('functions/_lib/views.js');
  ok('A-55. la ficha de algo cancelado (EventCancelled) antes del «ya no está»',
    views.includes("rpc('offer_cancelled_info', { p_id: id })") && views.includes('(await canceladaPage(lang, id, path)) || notFound(')
    && views.includes("eventStatus: 'https://schema.org/EventCancelled',"));
  ok('A-55. «Ya tengo entrada» de un evento cancelado lo dice y no deja añadir',
    lee('assets/cuenta/entrada.js').includes("const cancelada = !borrado && mias.some((x) => x.offer_cancelled === true);"));
  ochoIdiomas(['No vienen los demás', '¿Soltar la plaza que falta?', '¿Soltar las {n} plazas que faltan?',
    'Pasan a quien espera y ya no se puede entrar con ellas. No se puede deshacer.', 'Soltarlas',
    'Hecho: la reserva se queda con los que habéis entrado.',
    'Ya no se pueden soltar: han entrado todos o ha pasado el plazo.',
    'Tu reserva está hecha, pero no hemos podido guardar tu teléfono. Puedes ponerlo en tu perfil.',
    'Perderás tu número; si la cola sigue abierta, podrás coger otro.',
    'Petición enviada. Te avisamos cuando contesten (tienen hasta 72 horas, menos si la fecha está cerca).',
    'Evento cancelado. Consulta con quien te vendió la entrada (devolución o fecha nueva).',
    'Agotado: lista de espera'], 'cuenta');
  ochoIdiomas(['hasta 72 horas (menos si la fecha está cerca)', 'Agotado: lista de espera']);
  const web8 = (l) => lee(`functions/_lib/i18n/${l}.js`);
  for (const f of ['Este evento se ha cancelado', 'Esta oferta se ha cancelado', 'Ver el negocio', 'Agotado: lista de espera',
    'Petición enviada. Te avisamos cuando contesten (tienen hasta 72 horas, menos si la fecha está cerca).']) {
    const faltan = IDIOMAS.filter((l) => !web8(l).includes(JSON.stringify(f)));
    ok(`en los 8 idiomas (web): «${f.slice(0, 50)}…»`, !faltan.length, faltan.join(', '));
  }
}

// ── A-86 · sin red: p_any_day y cuál se rechazó; A-87 · el total de la
// lista; A-159 · «Dar entrada» pregunta y queda «a mano» ─────────────────
{
  const rrpp = lee('panel/rrpp.js');
  ok('A-86. lo escaneado sin red va con p_any_day (y sin él si la base no lo tiene)',
    panel.includes("p_scanned_at: item.at, p_any_day: true })") && panel.includes("/could not find the function|p_any_day/i"));
  ok('A-86. dice qué códigos se rechazaron', panel.includes('if (rechazados.length) colaRechazados(rechazados);'));
  ok('A-87. «Enseñando 200 de 340: busca por nombre» en las listas',
    rrpp.includes("I18N.t('Enseñando {n} de {total}: busca por nombre.')") && rrpp.includes('total = r.total ?? null;'));
  ok('A-159. «Dar entrada» en Asistentes pregunta y usa attendee_admit (con lo de antes si falta)',
    panel.includes("rpc('attendee_admit', { p_redemption: a.id })") && panel.includes("bi(`¿Dar entrada a ${nombre}?`"));
  ok('A-159. las listas de RRPP lo explican al validar', rrpp.includes("'Sin escanear su código. Queda marcado «a mano» en «Últimos validados».'"));
  ok('A-159. «Últimos validados» dice «a mano»', panel.includes("(r.by_hand ? ` <span class=\"tag dim\">${esc(bi('a mano', 'by hand'))}</span>` : '')"));
  ochoIdiomas(['Sin escanear su código. Queda marcado «a mano» en «Últimos validados».', '¿Dar entrada a {nombre}?',
    '¿Validar el código de {persona}?', 'Enseñando {n} de {total}: busca por nombre.',
    'Si ya se había usado en otro móvil, avisamos al encargado y sale en «Últimos validados».',
    '1 código rechazado', '{n} códigos rechazados', 'a mano']);
}

// ── A-178 · salud: «una vez por reserva, en general y sin nombres» ────────
{
  ok('A-178. el panel ya no dice «cada persona da su consentimiento»',
    !lee('panel/preguntas_reservar.js').includes('cada persona da su consentimiento')
    && lee('panel/preguntas_reservar.js').includes("tr('Las de salud, no: se responden una vez por reserva, en general y sin nombres.')"));
  ochoIdiomas(['Las de salud, no: se responden una vez por reserva, en general y sin nombres.']);
}

console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
