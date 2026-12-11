/* «Tu cuenta»: planes con amigos.
 *
 * Tu enlace de amigo (con su QR) y tu lista (/cuenta/amigos), el enlace de otra
 * persona abierto (/cuenta/amigo/<código>), marcar «Voy» (/cuenta/voy/<id>) e invitar a
 * amigos a una publicación (/cuenta/invitar/<id>). Lo mismo que la app y contra
 * las mismas funciones de la base. No hay buscador de personas: solo te
 * encuentra quien tiene tu enlace o escanea tu QR.
 *
 * Va después de app.js y cuenta.js y usa lo suyo (`RUTAS`, `llamar`, `pinta`,
 * `t`, `esc`, `ic`, `confirma`, `ocupado`, `hecho`, `toast`…). Comparten
 * ámbito: los nombres de aquí no se repiten allí.
 */
'use strict';

Object.assign(ERRORES, {
  not_available: 'Esta publicación ya no está disponible.',
  daily_limit: 'Ya has mandado 20 invitaciones hoy. Mañana podrás mandar más.',
  needs_code: 'Para ir, consigue el código o reserva plaza: eso ya cuenta como que vas.',
});

const CODIGO_AMIGO = /^[A-Za-z0-9_-]{16}$/;
const UUID_AMIGOS = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Tu enlace para compartir: klendar.app/amigo/<código> (en local, el
 * servidor de pruebas, para poder abrirlo). */
const enlaceDeAmigo = (code) => `${location.origin.replace('://www.', '://')}/amigo/${code}`;

/** Sin nombre en el perfil: «Usuario de Klendar» (nunca el correo). */
const nombreDeAmigo = (p) => (p && p.name) || t('Usuario de Klendar');

/** La foto de alguien, o su inicial si no tiene. `clase`: tamaño. */
function avatarDeAmigo(p, clase = '') {
  const nombre = nombreDeAmigo(p);
  const foto = p && /^https:\/\//.test(p.avatar || '') ? p.avatar : '';
  return `<span class="av-amigo${clase ? ` ${clase}` : ''}" aria-hidden="true">${foto
    ? `<img src="${esc(foto)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : esc(nombre.trim().charAt(0).toUpperCase() || '·')}</span>`;
}

/** Hasta tres avatares solapados. */
const pilaDeAmigos = (lista) => `<span class="av-pila">${(lista || []).slice(0, 3).map((p) => avatarDeAmigo(p)).join('')}</span>`;

/** «Ana va» · «Ana y Bea van» · «Ana y 3 amigos más van». Solo amigos. */
function fraseQuienVa(lista, total) {
  const n = Math.max(total || 0, (lista || []).length);
  if (!n || !(lista || []).length) return '';
  const a = nombreDeAmigo(lista[0]);
  if (n === 1) return EN ? `${a} is going` : `${a} va`;
  if (n === 2 && lista[1]) {
    const b = nombreDeAmigo(lista[1]);
    return EN ? `${a} and ${b} are going` : `${a} y ${b} van`;
  }
  return EN ? `${a} and ${n - 1} more friends are going` : `${a} y ${n - 1} amigos más van`;
}

/** Compartir un texto con lo que tenga el móvil; si no hay, copiar `copia`. */
async function compartirOCopiar(texto, copia) {
  if (navigator.share) {
    try { await navigator.share({ text: texto }); return; } catch (e) {
      if (e && e.name === 'AbortError') return; // lo ha cerrado quien comparte
    }
  }
  try { await navigator.clipboard.writeText(copia); toast(t('Enlace copiado')); } catch { toast(t('No se ha podido copiar'), true); }
}

/** «¿Quieres que tus amigos vean a qué planes vas?» (EIPD PA-17, Iván 9-12):
 * dos botones iguales (mismo tamaño y estilo, ninguno destacado), como la
 * app. `true` es «Sí», `false` «No» y `null` que se cerró sin contestar (se
 * vuelve a preguntar otro día). */
function preguntaCompartirPlanes() {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'dialogo pregunta-planes';
    d.setAttribute('aria-labelledby', 'pregunta-planes-t');
    // El foco, en el título: así ningún botón sale marcado (ni destacado).
    d.innerHTML = `<h2 id="pregunta-planes-t" tabindex="-1" autofocus>${esc(t('¿Quieres que tus amigos vean a qué planes vas?'))}</h2>
      <p class="muted">${esc(t('Verían a qué vas («Voy», una plaza reservada o un código) y a cuántos planes habéis ido juntos. Lo puedes cambiar cuando quieras en Amigos o en Ajustes.'))}</p>
      <div class="dialogo-botones">
        <button type="button" class="pill" value="si">${esc(t('Sí'))}</button>
        <button type="button" class="pill" value="no">${esc(t('No'))}</button>
      </div>`;
    document.body.appendChild(d);
    let r = null;
    d.querySelectorAll('button').forEach((b) => { b.onclick = () => { r = b.value === 'si'; d.close(); }; });
    d.addEventListener('close', () => { d.remove(); resolve(r); });
    d.showModal();
  });
}

// ── Amigos: tu lista primero; tu enlace y tu QR, en «＋ Añadir» ──────────
// Como la app: la lista arriba (quitar y bloquear, en ⋮ en cada fila); el
// QR, «Compartir el enlace» y «Copiar», en «Añadir un amigo» (también
// `/cuenta/amigos/anadir`, desde «Añadir amigos» de otras pantallas); «Cambiar el
// enlace», en el ⋮ de arriba. /cuenta/amigos/<id>: la ficha de un amigo.
RUTAS.amigos = async ([idAmigo]) => {
  if (idAmigo && idAmigo !== 'anadir') { await fichaDeAmigo(idAmigo); return; }
  if (!exigeSesion(idAmigo ? 'amigos/anadir' : 'amigos')) return;
  const [enlace, lista, cons] = await Promise.all([
    llamar('my_friend_link', {}),
    llamar('my_friends', {}),
    llamar('my_consents', {}).catch(() => null),
  ]);
  const amigos = lista?.friends || [];
  const tope = lista?.limit || 500;
  let comparte = cons?.share_plans === true;
  const dia = (iso) => fecha(iso, { day: 'numeric', month: 'short', year: 'numeric' });
  // El tope («450 de 500») solo cerca de él; antes, la cifra sola (Iván,
  // 11-11: «1 de 500» sobraba). Como la app.
  const cuantos = (n) => (n < tope - 50 ? String(n) : EN ? `${n} of ${tope}` : `${n} de ${tope}`);
  const vacio = () => pantallaVacia({
    icono: 'group',
    titulo: t('Aún no tienes amigos en Klendar'),
    texto: t('Manda tu enlace o enseña tu QR a quien quieras. Cuando lo acepte, sabrás a qué planes va y podrás invitarle a los tuyos.'),
    botones: `<button type="button" class="pill accent" data-anadir>${ic('group_add')} ${esc(t('Añadir amigos'))}</button>`,
  });

  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
    <div class="titulo-acc">
      <h1>${esc(t('Amigos'))}</h1>
      <button type="button" class="pill on" data-anadir>${ic('add')} ${esc(t('Añadir'))}</button>
      ${menuMas([{ texto: t('Cambiar el enlace'), attrs: 'id="cambiar-enlace"' }])}
    </div>

    <div id="con-amigos"${amigos.length ? '' : ' hidden'}>
      <h2 class="seccion-t">${esc(t('Tus amigos'))} · <span id="cuantos-amigos">${esc(cuantos(amigos.length))}</span></h2>
      <div class="lista">${amigos.map((a) => `
        <div class="fila amigo-fila" data-id="${esc(a.id)}">
          <a class="amigo-ir" href="/cuenta/amigos/${esc(a.id)}">
          ${avatarDeAmigo(a, 'av-lista')}
          <span class="fila-t"><b>${esc(nombreDeAmigo(a))}</b>
            <small>${esc(a.plans > 0 ? planesDeAmigo(a.plans)
              : a.since ? (EN ? `Friends since ${dia(a.since)}` : `Amigos desde ${dia(a.since)}`) : '')}</small></span>
          </a>
          ${menuMas([
    { texto: t('Quitar de tus amigos'), attrs: `data-quitar="${esc(a.id)}" data-nombre="${esc(nombreDeAmigo(a))}"` },
    { texto: t('Bloquear'), attrs: `data-bloquear="${esc(a.id)}" data-nombre="${esc(nombreDeAmigo(a))}"`, peligro: true },
  ], EN ? `More options: ${nombreDeAmigo(a)}` : `Más opciones: ${nombreDeAmigo(a)}`)}
        </div>`).join('')}</div>
      <div class="lista aviso-planes">${filaInterruptor({ id: 'amigos-compartir', icono: `<span id="amigos-ojo">${ic(comparte ? 'visibility' : 'visibility_off')}</span>`, titulo: t('Que mis amigos vean mis planes'), encendido: comparte, apagado: !cons, detalle: textoComparte(comparte), idLinea: 'amigos-compartir-texto' })}</div>
    </div>
    <div id="amigos-vacio"${amigos.length ? ' hidden' : ''}>${amigos.length ? '' : vacio()}</div>`);

  // «Que mis amigos vean mis planes», aquí mismo (EIPD PA-17, Iván 9-12): el
  // ojo, abierto o cerrado, dice cómo está; el mismo, en Ajustes.
  const pintaComparte = () => {
    const caja = $('#amigos-compartir');
    if (!caja) return;
    caja.checked = comparte;
    $('#amigos-ojo').innerHTML = ic(comparte ? 'visibility' : 'visibility_off');
    $('#amigos-compartir-texto').textContent = textoComparte(comparte);
  };
  $('#amigos-compartir')?.addEventListener('change', async (ev) => {
    const caja = ev.currentTarget;
    caja.disabled = true;
    try {
      await guardaCompartirPlanes(caja.checked);
      comparte = caja.checked;
    } catch (e) { toast(e.message, true); } finally { caja.disabled = false; pintaComparte(); }
  });
  // La pregunta, una vez, al tener el primer amigo (o, si se apagó sin
  // preguntar, al volver aquí): la base dice cuándo (`share_plans_ask`). Sin
  // la migración no llega y no se pregunta.
  if (cons?.share_plans_ask === true && amigos.length) {
    preguntaCompartirPlanes().then(async (si) => {
      if (si === null) return;
      try {
        await llamar('answer_share_plans', { p_yes: si });
        comparte = si;
      } catch (e) { toast(e.message, true); }
      pintaComparte();
    });
  }

  let url = enlaceDeAmigo(enlace.code);
  const qrSvg = () => {
    const qr = window.qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    return qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  };
  const copia = async () => {
    try { await navigator.clipboard.writeText(url); toast(t('Enlace copiado')); } catch { toast(t('No se ha podido copiar'), true); }
  };

  // «Añadir un amigo»: el QR para que lo escaneen y el enlace para mandarlo.
  const abreAnadir = async () => {
    const miNombre = await nombrePublico().catch(() => '');
    const d = document.createElement('dialog');
    d.className = 'dialogo hoja-amigo';
    d.setAttribute('aria-labelledby', 'anadir-t');
    d.innerHTML = `<button type="button" class="cerrar-hoja" aria-label="${esc(t('Cerrar'))}">×</button>
      <h2 id="anadir-t">${esc(t('Añadir un amigo'))}</h2>
      <p class="muted">${esc(t('Quien lo abra con su cuenta podrá hacerse tu amigo. No hay buscador: solo te encuentra quien tiene tu enlace o escanea tu QR.'))}</p>
      <div class="enlace-amigo">
        <div class="qr" role="img" aria-label="${esc(t('Tu QR de amigo'))}">${qrSvg()}</div>
        <p class="enlace-url">${esc(url.replace(/^https?:\/\//, ''))}</p>
        <div class="acciones enlace-acc">
          <button type="button" class="pill" data-compartir>${ic('share')} ${esc(t('Compartir el enlace'))}</button>
          <button type="button" class="pill" data-copiar>${ic('content_copy')} ${esc(t('Copiar'))}</button>
        </div>
      </div>
      ${miNombre === null ? `<form class="formu nombre-publico" novalidate>
        <p class="muted">${esc(t('Quien abra tu enlace verá tu nombre. Sin él, sales como «Usuario de Klendar».'))}</p>
        ${campoNombrePublico()}
        <button class="pill">${esc(t('Guardar'))}</button>
      </form>` : ''}`;
    document.body.appendChild(d);
    d.querySelector('.cerrar-hoja').onclick = () => d.close();
    d.querySelector('[data-copiar]').onclick = copia;
    d.querySelector('[data-compartir]').onclick = () => compartirOCopiar(
      // Sin prometer que se ven los planes: «Que mis amigos vean mis planes»
      // va apagado de serie (PA-17; P08, A-145, como la app).
      EN ? `Be my friend on Klendar so we can invite each other to plans: ${url}`
        : `Hazte mi amigo en Klendar y podremos invitarnos a planes: ${url}`, url);
    const fn = d.querySelector('form');
    fn?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      if (!fn.nombre.value.trim()) { fn.nombre.focus(); return; }
      ocupado(fn.querySelector('button'), async () => {
        await guardaNombrePublico(fn.nombre.value);
        fn.remove();
        toast(t('Nombre guardado'));
      });
    });
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => {
      d.remove();
      if (rutaActual().crudo.startsWith('amigos/anadir')) ponRuta('amigos');
    });
    alSalir(() => { if (d.open) d.close(); });
    d.showModal();
  };
  $$('[data-anadir]').forEach((b) => { b.onclick = abreAnadir; });
  if (idAmigo === 'anadir') abreAnadir();

  $('#cambiar-enlace').onclick = async (ev) => {
    const boton = ev.currentTarget;
    if (!(await confirma({
      titulo: t('¿Cambiar tu enlace de amigo?'),
      texto: t('El enlace y el QR de ahora dejarán de valer. Tus amigos seguirán siéndolo.'),
      aceptar: t('Cambiar el enlace'),
    }))) return;
    ocupado(boton, async () => {
      try {
        const r = await llamar('rotate_friend_link', {});
        url = enlaceDeAmigo(r.code);
        toast(t('Enlace cambiado. El anterior ya no vale.'));
      } catch (e) {
        throw e.clave === 'rate_limited' ? new Error(t('Demasiados intentos. Espera un rato y vuelve a probar.')) : e;
      }
    });
  };

  let quedan = amigos.length;
  const quita = (b) => {
    b.closest('.amigo-fila')?.remove();
    quedan -= 1;
    $('#cuantos-amigos').textContent = cuantos(quedan);
    if (quedan <= 0) {
      $('#con-amigos').hidden = true;
      $('#amigos-vacio').innerHTML = vacio();
      $('#amigos-vacio').hidden = false;
      $$('#amigos-vacio [data-anadir]').forEach((x) => { x.onclick = abreAnadir; });
    }
  };
  $$('[data-quitar]').forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true;
    try {
      if (await quitaAmigo(b.dataset.quitar, b.dataset.nombre)) quita(b);
      else if (b.isConnected) b.disabled = false;
    } catch (e) {
      toast(e.message, true);
      if (b.isConnected) b.disabled = false;
    }
  }));
  // Bloquear: deja de ser tu amigo, no sale en tu «quién va» (ni tú en el
  // suyo), no puede invitarte y no ves sus reseñas. No se le avisa.
  $$('[data-bloquear]').forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true;
    try {
      if (await bloqueaAmigo(b.dataset.bloquear, b.dataset.nombre)) quita(b);
      else if (b.isConnected) b.disabled = false;
    } catch (e) {
      toast(e.message, true);
      if (b.isConnected) b.disabled = false;
    }
  }));
};

/** «¿Quitar a X de tus amigos?» y, si se confirma, quitarle. `true` si se ha
 * quitado (en la lista y en su ficha, como el ⋮ de la app). */
async function quitaAmigo(id, nombre) {
  if (!(await confirma({
    titulo: EN ? `Remove ${nombre} from your friends?` : `¿Quitar a ${nombre} de tus amigos?`,
    texto: t('Ya no verás a qué planes va ni podrá invitarte. No le avisamos.'),
    aceptar: t('Quitar'),
    peligro: true,
  }))) return false;
  await llamar('remove_friend', { p_user: id });
  toast(EN ? `${nombre} is no longer one of your friends` : `${nombre} ya no está en tus amigos`);
  return true;
}
/** «¿Bloquear a X?» y, si se confirma, bloquearle. `true` si se ha hecho. */
async function bloqueaAmigo(id, nombre) {
  if (!(await confirmaBloqueo(nombre))) return false;
  await bloqueaUsuario(id);
  toast(EN ? `You've blocked ${nombre}` : `Has bloqueado a ${nombre}`);
  return true;
}

// ── La ficha de un amigo ──────────────────────────────────────────────────
/** «Va a 1 plan» · «Va a 3 planes». */
const planesDeAmigo = (n) => (EN ? `Going to ${n} ${n === 1 ? 'plan' : 'plans'}` : `Va a ${n} ${n === 1 ? 'plan' : 'planes'}`);
/** «Habéis ido juntos a 1 plan» · «… a 4 planes». */
const planesJuntos = (n) => (EN ? `You've been to ${n} ${n === 1 ? 'plan' : 'plans'} together` : `Habéis ido juntos a ${n} ${n === 1 ? 'plan' : 'planes'}`);

/** Sus PRÓXIMOS planes (lo pasado no se guarda aquí), solo lo que tú puedes
 * ver, y desde cada uno «Voy también» o el botón de la publicación (código o
 * plaza). Si no comparte sus planes sale vacía, sin decir por qué: lo decide
 * la base (`friend_plans`). */
async function fichaDeAmigo(id) {
  if (!UUID_AMIGOS.test(id || '')) { pinta(pantallaVacia({ icono: 'link', titulo: t('Ese enlace no está completo.'), h: 'h1', botones: botonTuCuenta() })); return; }
  if (!exigeSesion(`amigos/${id}`)) return;
  let migas = `<p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a> › <a href="/cuenta/amigos">${esc(t('Amigos'))}</a></p>`;
  let d;
  try { d = await llamar('friend_plans', { p_friend: id }); } catch (e) {
    if (e.clave !== 'not_found') throw e;
    pinta(`${migas}${pantallaVacia({
      icono: 'group', h: 'h1',
      titulo: t('Esta persona ya no está en tus amigos'),
      texto: t('No puedes ver sus planes. Si quieres volver a ser su amigo, pídele su enlace de amigo.'),
      botones: `<a class="pill accent" href="/cuenta/amigos">${esc(t('Ver tus amigos'))}</a>`,
    })}`);
    return;
  }
  const amigo = d.friend || {};
  const nombre = nombreDeAmigo(amigo);
  const planes = d.plans || [];
  // ⋮ como en la app: «Quitar de tus amigos» y «Bloquear»; hecho, a la lista.
  migas = `<div class="amigo-barra">${migas}${menuMas([
    { texto: t('Quitar de tus amigos'), attrs: 'data-ficha-quitar' },
    { texto: t('Bloquear'), attrs: 'data-ficha-bloquear', peligro: true },
  ])}</div>`;
  const desde = amigo.since ? fecha(amigo.since, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  // «Habéis ido juntos a N planes»: solo el número y solo si es más de 0
  // (la base da 0 si alguno lo tiene apagado, sin decir por qué).
  const juntos = Number(d.together) || 0;
  const accion = (p) => {
    const ficha = `${pre}/o/${encodeURIComponent(p.id)}`;
    if (p.going && p.auto) return `<p class="plan-va">${esc(t(p.auto === 'reservation' ? 'Vas: tienes plaza reservada' : 'Vas: tienes el código'))}</p>`;
    if (p.going) {
      return `<button type="button" class="pill on" data-voy="${esc(p.id)}" data-va="1"
        aria-label="${esc(t('Quitar «Voy»'))}" title="${esc(t('Quitar «Voy»'))}">${esc(t('Vas'))}</button>`;
    }
    if (p.needs === 'code') return `<a class="pill" href="${esc(ficha)}">${ic('qr_code_2')} ${esc(t('Conseguir el código'))}</a>`;
    if (p.needs === 'reservation') return `<a class="pill" href="${esc(ficha)}">${ic('local_activity')} ${esc(t('Reservar plaza'))}</a>`;
    return `<button type="button" class="pill" data-voy="${esc(p.id)}">${ic('add')} ${esc(t('Voy también'))}</button>`;
  };
  const pintaPlan = (p) => `<div class="plan-amigo" data-plan-amigo="${esc(p.id)}">${tarjeta(p)}<div class="plan-acc">${accion(p)}</div></div>`;
  pinta(`${migas}
    <div class="ficha-amigo">
      ${fotoTocable(amigo && amigo.avatar, nombre, avatarDeAmigo(amigo, 'av-grande'))}
      <h1>${esc(nombre)}</h1>
      ${desde ? `<p class="muted">${esc(EN ? `Friends since ${desde}` : `Amigos desde ${desde}`)}</p>` : ''}
      ${juntos > 0 ? `<p class="juntos-amigo">${ic('group')}<span>${esc(planesJuntos(juntos))}</span></p>` : ''}
    </div>
    ${planes.length ? `<section class="bloque">
      <h2>${esc(planes.length === 1 ? t('Su próximo plan') : (EN ? `Their next ${planes.length} plans` : `Sus próximos ${planes.length} planes`))}</h2>
      <p class="muted">${esc(t('Solo lo que puedes ver tú. Lo que ya ha pasado no se guarda aquí.'))}</p>
      <div class="olist planes-amigo">${planes.map(pintaPlan).join('')}</div>
    </section>` : pantallaVacia({
      icono: 'explore',
      titulo: EN ? `There are no plans from ${nombre} you can see right now` : `Ahora mismo no hay planes de ${nombre} que puedas ver`,
      texto: t('Cuando vaya a algo y lo comparta, saldrá aquí. Lo que ya ha pasado no se guarda.'),
    })}`);

  // «Voy también» y «Vas» (quitarlo), aquí mismo y como en la ficha: marcar
  // también lo guarda en tus planes. Cada botón con lo suyo (al repintar un
  // plan se vuelve a enlazar).
  const enlaza = (raiz) => $$('[data-voy]', raiz).forEach((b) => {
    b.onclick = async () => {
      const plan = planes.find((p) => p.id === b.dataset.voy);
      if (!plan) return;
      const quitar = b.dataset.va === '1';
      b.disabled = true;
      try {
        const r = await llamar('set_going', { p_offer: plan.id, p_going: !quitar });
        plan.going = !!r.going;
        plan.auto = r.auto || null;
        const caja = b.closest('.plan-acc');
        if (caja) { caja.innerHTML = accion(plan); enlaza(caja); }
        if (quitar) toast(t('Ya no marcas «Voy»'));
        else {
          const cons = await llamar('my_consents', {}).catch(() => null);
          // Sin saber el permiso, la frase privada (P08, A-50).
          toast(t(cons?.share_plans === true ? '¡Hecho! Tus amigos verán que vas. También está en tus planes.' : 'Hecho. Está en tus planes.'));
        }
      } catch (e) {
        // Con código o plaza (lo cambió el negocio): a la publicación, a cogerlo.
        if (e.clave === 'needs_code') { location.href = `${pre}/o/${encodeURIComponent(plan.id)}`; return; }
        toast(e.message, true);
        if (b.isConnected) b.disabled = false;
      }
    };
  });
  enlaza(view);
  const trasMenu = (fn) => async () => {
    try { if (await fn(id, nombre)) irA('amigos'); } catch (e) { toast(e.message, true); }
  };
  $('[data-ficha-quitar]').onclick = trasMenu(quitaAmigo);
  $('[data-ficha-bloquear]').onclick = trasMenu(bloqueaAmigo);
}

// ── El enlace de otra persona ─────────────────────────────────────────────
/** Una pantalla del enlace abierto: avatar (si se sabe de quién es), título,
 * explicación y botones. */
function pintaEnlaceAbierto({ quien, titulo, texto, botones }) {
  pinta(`
    <div class="ticket enlace-abierto">
      ${quien ? fotoTocable(quien.avatar, nombreDeAmigo(quien), avatarDeAmigo(quien, 'av-grande')) : `<p class="hecho-ic" aria-hidden="true">${ic('group')}</p>`}
      <h1>${esc(titulo)}</h1>
      ${texto ? `<p class="muted">${esc(texto)}</p>` : ''}
      <p class="acciones">${botones}</p>
    </div>`);
}
const botonVerAmigos = (principal = true) => `<a class="pill${principal ? ' accent' : ''}" href="/cuenta/amigos">${ic('group')} ${esc(t('Ver tus amigos'))}</a>`;

RUTAS.amigo = async ([code]) => {
  const valido = CODIGO_AMIGO.test(code || '');
  if (valido && !exigeSesion(`amigo/${code}`)) return;
  let info = null;
  let fallo = valido ? '' : 'not_found';
  if (valido) {
    try { info = await llamar('friend_link_info', { p_code: code }); } catch (e) {
      if (!['not_found', 'rate_limited', 'blocked'].includes(e.clave)) throw e;
      fallo = e.clave;
    }
  }
  const quien = info?.user || null;
  const nombre = nombreDeAmigo(quien);
  const tope = info?.friends_limit || 500;
  // Lo mismo para lo que diga friend_link_info y para lo que diga al aceptar.
  const estado = (clave) => {
    switch (clave) {
      case 'self': return pintaEnlaceAbierto({
        titulo: t('Este es tu enlace de amigo'),
        texto: t('Mándaselo a quien quieras: cuando lo abra, podrá hacerse tu amigo.'),
        botones: botonVerAmigos(),
      });
      case 'friends': return pintaEnlaceAbierto({
        quien, titulo: EN ? `You and ${nombre} are already friends` : `${nombre} y tú ya sois amigos`, botones: botonVerAmigos(),
      });
      case 'full': return pintaEnlaceAbierto({
        titulo: EN ? `You already have ${tope} friends` : `Ya tienes ${tope} amigos`,
        texto: t('Es el máximo. Quita a alguien de tus amigos para hacer sitio.'),
        botones: botonVerAmigos(),
      });
      case 'their_full': return pintaEnlaceAbierto({
        quien, titulo: EN ? `${nombre} already has ${tope} friends` : `${nombre} ya tiene ${tope} amigos`,
        texto: t('Es el máximo: no puede añadir a nadie más por ahora.'),
        botones: botonVerAmigos(false),
      });
      case 'too_many_today': return pintaEnlaceAbierto({
        quien, titulo: t('Demasiadas amistades nuevas hoy. Vuelve a probar mañana.'), botones: botonVerAmigos(false),
      });
      case 'rate_limited': return pintaEnlaceAbierto({
        titulo: t('Demasiados intentos. Espera un rato y vuelve a probar.'),
        botones: botonVerAmigos(false),
      });
      // La tienes bloqueada tú (a quien está bloqueado se le dice que el
      // enlace no vale, como si no existiera).
      case 'blocked': return pintaEnlaceAbierto({
        titulo: t('Tienes bloqueada a esta persona'),
        texto: t('Para ser amigos, desbloquéala en Ajustes → Privacidad y datos → Personas bloqueadas.'),
        botones: `<a class="pill" href="/cuenta/ajustes/bloqueadas">${esc(t('Personas bloqueadas'))}</a>`,
      });
      default: return pintaEnlaceAbierto({
        titulo: t('Este enlace ya no vale'),
        texto: t('Puede que lo haya cambiado. Pídele el nuevo.'),
        botones: botonVerAmigos(false),
      });
    }
  };
  if (fallo) { estado(fallo); return; }
  if (info.state !== 'new') { estado(info.state); return; }

  pintaEnlaceAbierto({
    quien,
    titulo: EN ? `${nombre} wants to be your friend on Klendar` : `${nombre} quiere ser tu amigo en Klendar`,
    texto: t('Si aceptas, verás a qué planes va y podrás invitarle a los tuyos (y al revés). Puedes quitarle de tus amigos cuando quieras.'),
    botones: `<button type="button" class="pill accent" id="aceptar-amigo">${esc(t('Aceptar'))}</button>
      <a class="pill" href="/cuenta">${esc(t('Ahora no'))}</a>`,
  });
  $('#aceptar-amigo').onclick = (ev) => ocupado(ev.currentTarget, async () => {
    let r;
    try { r = await llamar('accept_friend_link', { p_code: code }); } catch (e) {
      if (['not_found', 'self', 'full', 'their_full', 'too_many_today', 'rate_limited', 'blocked'].includes(e.clave)) {
        estado(e.clave);
        I18N.translate(view);
        return;
      }
      throw e;
    }
    // Recargar no vuelve a preguntar: la dirección pasa a la lista.
    ponRuta('amigos');
    const amigo = r.friend || quien;
    const n = nombreDeAmigo(amigo);
    pintaEnlaceAbierto({
      quien: amigo, titulo: EN ? `${n} is now one of your friends` : `${n} ya está en tus amigos`, botones: botonVerAmigos(),
    });
    I18N.translate(view);
  });
};

// ── «Voy» ─────────────────────────────────────────────────────────────────
/** Desde la ficha pública: marcar o quitar «Voy», como Guardar. Marcar
 * también la guarda en Planes. Quitarlo no anula una plaza ni un código:
 * si hay uno, sigues yendo (y se dice). */
RUTAS.voy = async ([id], params, crudo) => {
  const quitar = params?.get('quitar') === '1';
  if (!UUID_AMIGOS.test(id || '')) { pinta(pantallaVacia({ icono: 'link', titulo: t('Ese enlace no está completo.'), h: 'h1', botones: botonTuCuenta() })); return; }
  if (!exigeSesion(`voy/${id}${quitar ? '?quitar=1' : ''}`)) return;
  // Con código o reserva no hay «Voy» aparte (un solo botón): conseguirlo
  // ya cuenta como que vas. Un enlace viejo o una invitación llevan ahí.
  const fila = await llamar('offer_detail', { p_id: id }).catch(() => null);
  const of = Array.isArray(fila) ? fila[0] : fila;
  // Una oferta «Sin código: solo informa» (§4zzz-sincodigo) se marca aquí.
  const conCodigo = of && (of.kind === 'flash_offer' ? of.style?.no_code !== true : !!of.reservations_enabled);
  if (!quitar && conCodigo) {
    irA(`${of.kind === 'flash_offer' ? 'codigo' : 'reservar'}/${encodeURIComponent(id)}`, { reemplaza: true });
    return;
  }
  // Desde fuera (sin pulsar «Voy» aquí) se pregunta antes: tus amigos lo ven.
  if (!(await confirmaEnlace(crudo, {
    titulo: t(quitar ? '¿Quitar tu «Voy»?' : '¿Marcar que vas?'),
    que: of ? [of.title, of.business_name].filter(Boolean).join(' · ') : '',
    texto: quitar ? '' : t('Tus amigos verán que vas y se guardará en tus planes.'),
    boton: t(quitar ? 'Quitar' : 'Voy'), volver: `${pre}/o/${encodeURIComponent(id)}`,
  }))) return;
  const [r, cons, social] = await Promise.all([
    llamar('set_going', { p_offer: id, p_going: !quitar }),
    quitar ? null : llamar('my_consents', {}).catch(() => null),
    quitar ? null : llamar('offer_friends', { p_offer: id }).catch(() => null),
  ]);
  const ficha = `${pre}/o/${encodeURIComponent(id)}`;
  if (!quitar) {
    hecho({
      // Con el permiso encendido y fuera de un sitio sensible (P08, A-50).
      titulo: t(cons?.share_plans === true && social?.sensitive !== true ? '¡Hecho! Tus amigos verán que vas. También está en tus planes.' : 'Hecho. Está en tus planes.'),
      texto: r.auto === 'reservation' ? t('Vas: tienes plaza reservada') : r.auto === 'code' ? t('Vas: tienes el código') : '',
      volver: ficha, volverTxt: t('Volver a la publicación'),
      lista: '/cuenta/planes', listaTxt: t('Ver tus planes'),
      deshacer: r.auto ? '' : `voy/${id}?quitar=1`,
    });
    return;
  }
  if (r.auto) {
    // Sigue yendo: tiene plaza o código. Se deja anular en Tus códigos.
    hecho({
      titulo: t(r.auto === 'reservation' ? 'Vas: tienes plaza reservada' : 'Vas: tienes el código'),
      texto: t('Tienes plaza o código: para dejar de ir, anúlalo en Tus códigos.'),
      volver: ficha, volverTxt: t('Volver a la publicación'),
      lista: '/cuenta/codigos', listaTxt: t('Tus códigos'),
    });
    return;
  }
  hecho({
    titulo: t('Ya no marcas «Voy»'),
    volver: ficha, volverTxt: t('Volver a la publicación'),
    lista: '/cuenta/planes', listaTxt: t('Ver tus planes'),
    deshacer: `voy/${id}`,
  });
};

// ── Invitar a un amigo ────────────────────────────────────────────────────
RUTAS.invitar = async ([id]) => {
  if (!UUID_AMIGOS.test(id || '')) { pinta(pantallaVacia({ icono: 'link', titulo: t('Ese enlace no está completo.'), h: 'h1', botones: botonTuCuenta() })); return; }
  if (!exigeSesion(`invitar/${id}`)) return;
  const [fila, social, lista] = await Promise.all([
    llamar('offer_detail', { p_id: id }).catch(() => null),
    llamar('offer_friends', { p_offer: id }),
    llamar('my_friends', {}),
  ]);
  const o = Array.isArray(fila) ? fila[0] : fila;
  // Una oferta de RRPP solo se abre con el enlace de un RRPP: su ficha sin él
  // (la que se mandaría) no se abre. La ficha tampoco ofrece invitar.
  if (o?.audience === 'promoters') {
    pinta(pantallaVacia({ icono: 'link', titulo: t('Esta oferta es solo con el enlace de un RRPP.'), h: 'h1', botones: botonTuCuenta() }));
    return;
  }
  const ficha = `${pre}/o/${encodeURIComponent(id)}`;
  const migas = `<p class="crumbs"><a href="${esc(ficha)}">${esc(o?.title || t('Volver a la publicación'))}</a></p>`;
  if (!social?.visible) {
    pinta(`${migas}
      <h1>${esc(t('Invitar a un amigo'))}</h1>
      ${pantallaVacia({ icono: 'explore', titulo: t('Esta publicación ya no está disponible.') })}`);
    return;
  }
  const amigos = lista?.friends || [];
  const compartirFicha = () => {
    const url = `${location.origin.replace('://www.', '://')}${ficha}`;
    return compartirOCopiar(o?.title ? `${o.title} · ${url}` : url, url);
  };
  if (!amigos.length) {
    pinta(`${migas}
      <h1>${esc(t('Invitar a un amigo'))}</h1>
      ${pantallaVacia({
        icono: 'group',
        titulo: t('Aún no tienes amigos en Klendar'),
        texto: t('Añádelos con tu enlace de amigo. Mientras, puedes mandar la publicación por cualquier app.'),
        botones: `<a class="pill accent" href="/cuenta/amigos/anadir">${ic('group_add')} ${esc(t('Añadir amigos'))}</a>
          <button type="button" class="pill" id="compartir-ficha">${ic('share')} ${esc(t('Invitar a alguien'))}</button>`,
      })}`);
    $('#compartir-ficha').onclick = compartirFicha;
    return;
  }
  pintaInvitar({ id, o, migas, social, amigos, compartirFicha });
};

/** La lista para elegir a quién invitar, con cómo está cada uno. `aviso`:
 * lo que ha pasado al mandar (enviadas, saltadas, límite del día). */
function pintaInvitar({ id, o, migas, social, amigos, compartirFicha, aviso = '' }) {
  const van = new Set((social.friends || []).map((f) => f.id));
  const mandadas = new Map((social.sent || []).map((s) => [s.to, s.response]));
  const estadoDe = (a) => {
    if (van.has(a.id) || mandadas.get(a.id) === 'going') return t('Va');
    if (mandadas.get(a.id) === 'declined') return t('No puede');
    if (mandadas.has(a.id)) return t('Invitado');
    return '';
  };
  const quedan = Math.max(0, social.invites_left ?? 0);
  // «Ya tengo plaza para ti» (revisión 3-12, A25): con una reserva de varias
  // plazas, su «Voy» ocupa una (sin la migración, `places_left` no llega).
  const plazas = Math.max(0, Number(social.places_left) || 0);
  const tope = Math.min(20, quedan);
  const hayQuienVa = (social.friends || []).length > 0;
  pinta(`${migas}
    <h1>${esc(t('Invitar a un amigo'))}</h1>
    ${hayQuienVa ? `<p class="quien-va">${pilaDeAmigos(social.friends)}<span>${esc(fraseQuienVa(social.friends, social.total))}</span></p>` : ''}
    <p class="muted" id="quedan-inv">${esc(EN
      ? `They'll get a notification and can tell you if they're going. You have ${quedan} invitations left today.`
      : `Le llegará una notificación y podrá decirte si va. Te quedan ${quedan} invitaciones hoy.`)}</p>
    ${aviso ? `<p class="aviso-inv" role="status">${esc(aviso)}</p>` : ''}
    ${quedan ? '' : `<p class="aviso-inv">${esc(t('Ya has mandado 20 invitaciones hoy. Mañana podrás mandar más.'))}</p>`}
    <form id="f-invitar" class="formu" novalidate>
      ${plazas && quedan ? `<label class="fila inv-plaza"><input type="checkbox" id="con-plaza">
        <span class="fila-t"><b>${esc(t('Ya tengo plaza para ti'))}</b>
        <small class="muted">${esc((plazas === 1 ? t('Su «Voy» ocupa una de tus plazas y entráis con tu código. Te queda 1.')
          : t('Su «Voy» ocupa una de tus plazas y entráis con tu código. Te quedan {n}.')).replace('{n}', plazas))}</small></span></label>` : ''}
      <div class="lista inv-lista">${amigos.map((a) => {
        const estado = estadoDe(a);
        return `<label class="fila inv-fila${estado ? ' hecha' : ''}">
          <input type="checkbox" name="amigo" value="${esc(a.id)}"${estado || !quedan ? ' disabled' : ''}>
          ${avatarDeAmigo(a, 'av-lista')}
          <span class="fila-t"><b>${esc(nombreDeAmigo(a))}</b></span>
          ${estado ? `<span class="estado-inv">${esc(estado)}</span>` : ''}
        </label>`;
      }).join('')}</div>
      <button class="pill accent" type="submit" id="mandar-inv" disabled>${esc(t('Invitar a un amigo'))}</button>
    </form>
    <p class="acciones">
      <a class="pill" href="/cuenta/amigos/anadir">${ic('group_add')} ${esc(t('Añadir amigos'))}</a>
      <button type="button" class="pill" id="compartir-ficha">${ic('share')} ${esc(t('Invitar a alguien por otra app'))}</button>
    </p>`);
  $('#compartir-ficha').onclick = compartirFicha;
  const f = $('#f-invitar');
  const cajas = $$('input[name=amigo]', f);
  const boton = $('#mandar-inv');
  const textoBoton = (n) => (n === 0 ? t('Invitar a un amigo') : n === 1 ? t('Invitar a 1 amigo')
    : (EN ? `Invite ${n} friends` : `Invitar a ${n} amigos`));
  const conPlaza = $('#con-plaza');
  const repasa = () => {
    const elegidas = cajas.filter((c) => c.checked).length;
    // Hasta 20 de una vez y las que queden hoy; con plaza, las plazas libres.
    const max = conPlaza?.checked ? Math.min(tope, plazas) : tope;
    if (conPlaza?.checked && elegidas > max) {
      cajas.filter((c) => c.checked).slice(max).forEach((c) => { c.checked = false; });
      repasa();
      return;
    }
    for (const c of cajas) {
      if (c.closest('.hecha') || !quedan) continue;
      c.disabled = !c.checked && elegidas >= max;
    }
    boton.disabled = elegidas === 0;
    boton.textContent = textoBoton(elegidas);
  };
  cajas.forEach((c) => c.addEventListener('change', repasa));
  conPlaza?.addEventListener('change', repasa);
  repasa();
  f.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const elegidos = cajas.filter((c) => c.checked).map((c) => c.value);
    if (!elegidos.length) return;
    ocupado(boton, async () => {
      let r;
      const args = { p_offer: id, p_friends: elegidos, ...(conPlaza?.checked ? { p_place: true } : {}) };
      try { r = await llamar('invite_friends', args); } catch (e) {
        if (e.clave === 'daily_limit') {
          const social2 = await llamar('offer_friends', { p_offer: id });
          pintaInvitar({ id, o, migas, social: social2, amigos, compartirFicha });
          return;
        }
        throw e;
      }
      const partes = [];
      if (r.sent === 1) partes.push(t('Invitación enviada.'));
      else if (r.sent > 1) partes.push(EN ? `${r.sent} invitations sent.` : `${r.sent} invitaciones enviadas.`);
      const saltadas = (r.skipped || []).filter((s) => s.reason !== 'daily_limit').length;
      if (saltadas === 1) partes.push(t('No se ha podido invitar a 1 amigo: no puede verla o tiene las invitaciones apagadas.'));
      else if (saltadas > 1) {
        partes.push(EN ? `${saltadas} friends couldn't be invited: they can't see it or have invitations turned off.`
          : `No se ha podido invitar a ${saltadas} amigos: no pueden verla o tienen las invitaciones apagadas.`);
      }
      if ((r.skipped || []).some((s) => s.reason === 'daily_limit')) partes.push(t('Ya has mandado 20 invitaciones hoy. Mañana podrás mandar más.'));
      if (r.sent) toast(partes[0]);
      const social2 = await llamar('offer_friends', { p_offer: id }).catch(() => ({ ...social, invites_left: r.invites_left }));
      // El aviso de «no hay más hoy» ya sale solo cuando no queda ninguna.
      const aviso = partes.filter((p) => !(social2.invites_left === 0 && p === t('Ya has mandado 20 invitaciones hoy. Mañana podrás mandar más.'))).join(' ');
      pintaInvitar({ id, o, migas, social: social2, amigos, compartirFicha, aviso });
      I18N.translate(view);
    });
  });
}
