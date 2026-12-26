/* «Tu cuenta»: lo de la cuenta.
 *
 * Avisos (la bandeja de la campana), «Avísame si…», ajustes (perfil,
 * notificaciones, privacidad, sesión y borrar la cuenta), sugerencias,
 * reseñas y denuncias. Igual que en la app y contra las mismas funciones.
 *
 * Va después de app.js y usa lo suyo: `RUTAS`, `llamar`, `pinta`, `t`,
 * `esc`, `YO`, `sb`, `hecho`…
 */
'use strict';

Object.assign(ERRORES, {
  too_young: 'Para usar Klendar hay que tener 18 años o más.',
  reports_blocked: 'Ahora no puedes enviar denuncias: te lo contamos en tus avisos. Si crees que es un error, escríbenos a info@klendar.app.',
  birth_date_required: 'Pon tu fecha de nacimiento.',
  invalid_birth_date: 'Esa fecha de nacimiento no es válida.',
  birth_date_locked: 'Tu fecha de nacimiento ya está guardada. Para cambiarla, escríbenos a info@klendar.app.',
  auth_required: 'Tienes que entrar en tu cuenta.',
  too_many_alerts: 'Has llegado al máximo de 10 avisos. Borra alguno para crear otro.',
  message_too_short: 'Cuéntanos un poco más: al menos 5 caracteres.',
  invalid_rating: 'Elige de una a cinco estrellas.',
  own_business: 'No puedes valorar un negocio en el que trabajas.',
  // P10 (migración 20261299801700 de la app): 10 reseñas nuevas al día y el
  // negocio dado de baja.
  review_daily_limit: 'Hoy ya has escrito 10 reseñas nuevas. Mañana podrás escribir más; las tuyas puedes cambiarlas cuando quieras.',
  business_closed: 'Este negocio ya no está en Klendar: no se pueden escribir ni cambiar reseñas. La tuya puedes borrarla.',
  // Retirada tras una denuncia (migración 20261299800211 de la app).
  review_removed: 'Retiramos tu reseña de este negocio porque incumplía las Normas de la comunidad. Durante 6 meses no puedes escribir otra; si crees que es un error, escríbenos a info@klendar.app.',
  'Payload too large': 'La foto pesa demasiado. Prueba con otra más pequeña.',
  'mime type': 'Ese archivo no es una foto. Prueba con una JPG o PNG.',
});

/** Consulta a una tabla con el mismo trato de errores que `llamar`. */
async function tabla(consulta) {
  const { data, error } = await consulta;
  if (error) throw Object.assign(new Error(amable(error.message)), { clave: error.message });
  return data;
}

const distancia = (m) => (m < 1000 ? `${m} m` : `${(m / 1000).toLocaleString(LOC, { maximumFractionDigits: 1 })} km`);

let CATEGORIAS = null;
async function categorias() {
  if (!CATEGORIAS) {
    // Todas las columnas: `category_group` (el grupo del selector) solo existe
    // con la migración 20261114100000; sin ella, el grupo sale del slug.
    CATEGORIAS = await tabla(sb.from('categories').select('*').order('position'));
  }
  return CATEGORIAS;
}
const nombreCat = (c) => (c.names && (c.names[LANG] || c.names[I18N.pub] || c.names.es)) || c.slug;

/** Reduce la foto en el navegador antes de subirla, como la app (menos
 * datos, menos espera; `assets/fotos.js`), y la sube a la carpeta de la
 * persona. Devuelve la URL pública. */
async function subeFoto(carpeta, archivo, tam = KFotos.TAM.foto) {
  if (!archivo) return null;
  if (archivo.size > 20 * 1024 * 1024) throw new Error(t('La foto pesa demasiado. Prueba con otra más pequeña.'));
  const blob = await KFotos.reduce(archivo, tam);
  // Si no se ha podido reducir y el navegador tampoco la sabría enseñar
  // (una HEIC en Chrome, por ejemplo), mejor decirlo que subirla rota.
  if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(blob.type)) {
    throw new Error(t('Esa imagen no se puede abrir. Prueba con una foto JPG o PNG.'));
  }
  const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type.split('/')[1];
  const ruta = `${carpeta}/${YO.id}/${crypto.randomUUID()}.${ext}`;
  await KFotos.subeMiniatura(ruta, blob, (r, b) => sb.storage.from('business-images').upload(r, b, { contentType: 'image/jpeg' }));
  const { error } = await sb.storage.from('business-images').upload(ruta, blob, { contentType: blob.type });
  if (error) throw Object.assign(new Error(amable(error.message)), { clave: error.message });
  return sb.storage.from('business-images').getPublicUrl(ruta).data.publicUrl;
}


// ── Avisos ────────────────────────────────────────────────────────────────
// <destinos> (tools/avisos_destino_check.mjs saca este trozo y lo prueba solo)
/** Cada pantalla de `/my-business/<id>/…` de la app y la del panel que hace
 * lo mismo. **Al añadir una a la app, también aquí** (lo mira
 * tools/avisos_destino_check.mjs): lo que no está abre Hoy de ese local. */
const PANEL_DE_LA_APP = {
  today: 'hoy', publish: 'publicar', edit: 'ficha', entity: 'ficha/entidad', promoters: 'rrpp', team: 'equipo',
  groups: 'grupos', giveaways: 'sorteos', queue: 'cola', orders: 'pedidos', preorders: 'encargos',
  'preorders/items': 'encargos-cosas', passes: 'bonos', stamps: 'sellos', menu: 'carta', rules: 'series', series: 'series',
  agenda: 'ficha', partidos: 'partidos', offers: 'publicaciones', calendar: 'calendario', reviews: 'resenas',
  closures: 'cerrados', highlights: 'novedades', questions: 'preguntas', 'estaba-cerrado': 'estaba-cerrado',
  leave: 'baja', report: 'informe', aforo: 'aforo', 'table-qr': 'wifi-clientes', poster: 'cartel-local', tv: 'tele',
  message: 'mensajes', tools: 'negocio', loyalty: 'fidelizar', 'loyalty/coupon': 'cupon', 'loyalty/points': 'puntos',
  'loyalty/thanks': 'habituales', birthday: 'cumpleanos', 'offer/new': 'publicar',
};
/** Un aviso del negocio: la pantalla del panel que toca, **siempre con su
 * local** (`?biz=`): sin él, el panel abría el último que se usó, que con
 * varios puede ser otro. Los que llevan la ruta a secas (`/my-business/<id>`:
 * casi todos los enviados hasta ahora) dicen de qué son en `datos` y `clase`:
 * el cobro, a «Tu plan»; el resumen de la semana, a Cifras; una publicación
 * o una novedad, a ella; lo demás, a Hoy, que lo cuenta arriba. */
function destinoPanel(r, datos, clase) {
  const m = /^\/my-business\/([0-9a-f-]{36})(?=[/?#]|$)([^?#]*)(?:\?([^#]*))?/i.exec(r);
  if (!m) return '/panel';
  const uuid = /^[0-9a-f-]{36}$/i;
  const d = datos && typeof datos === 'object' ? datos : {};
  const q = new URLSearchParams(m[3] || '');
  const en = (pantalla, mas = '') => `/panel/${pantalla}?biz=${m[1]}${mas}`;
  const trozos = m[2].split('/').filter(Boolean);
  // Hoy (`/today`), igual que a secas: el cobro va a «Tu plan», que la app no tiene.
  if (!trozos.length || trozos.join('/') === 'today') {
    // «Tu oferta termina en 1 h»: con la pregunta de ampliarla hecha.
    if (uuid.test(q.get('extend') || '')) return en('publicar', `&extend=${q.get('extend')}`);
    // «¿Te ha sobrado algo hoy?» y el menú del día sin poner.
    if (q.get('before_closing') === '1') return en('antes-de-cerrar');
    if (q.get('daily_menu') === '1') return en('menu-del-dia');
    if (d.billing === true) return en('plan');
    if (clase === 'weekly_digest') return en('informe');
    // Un código escaneado sin conexión que no valió: no es de la publicación.
    if (clase !== 'offline_rejected') {
      if (uuid.test(d.offer_id || '')) return en(`publicaciones/${d.offer_id}`);
      if (uuid.test(d.post_id || '')) return en('novedades');
    }
    return en('hoy');
  }
  // Una publicación: su formulario, sus asistentes o su cartel.
  if (trozos[0] === 'offer' && uuid.test(trozos[1] || '')) {
    return en(`${{ attendees: 'asistentes', share: 'cartel' }[trozos[2]] || 'publicaciones'}/${trozos[1]}`);
  }
  // «¿Abres el 1 de noviembre?»: la pregunta de ese festivo.
  if (trozos[0] === 'holiday') return /^\d{4}-\d{2}-\d{2}$/.test(trozos[1] || '') ? en(`festivo/${trozos[1]}`) : en('cerrados');
  // Los encargos, en su día.
  if (trozos[0] === 'preorders' && !trozos[1] && /^\d{4}-\d{2}-\d{2}$/.test(q.get('day') || '')) return en('encargos', `&day=${q.get('day')}`);
  const k = [trozos.slice(0, 2).join('/'), trozos[0]].find((x) => Object.hasOwn(PANEL_DE_LA_APP, x));
  return en(k ? PANEL_DE_LA_APP[k] : 'hoy');
}

/** Las rutas de la app, llevadas a la web. `datos` y `clase`: los del aviso
 * (`notifications.data` y `kind`), para los que llevan la ruta a secas. */
function destinoWeb(ruta, datos = null, clase = '') {
  const r = String(ruta || '');
  let m;
  if (/^\/my-business([/?#]|$)/.test(r)) return destinoPanel(r, datos, clase);
  if ((m = r.match(/^\/offer\/([0-9a-f-]{36})/i))) return `${pre}/o/${m[1]}`;
  if (/^\/my-reports/.test(r)) return '/cuenta/denuncias';
  // La reseña. Desde el aviso «¿Qué tal en …?» (`&from=quetal`), con
  // «Ahora no».
  if ((m = r.match(/^\/business\/([0-9a-f-]{36})\?review=1(&from=quetal)?/i))) {
    return `/cuenta/opinar/${m[1]}${m[2] ? '?desde=quetal' : ''}`;
  }
  // «Pregúntale al local»: a quien preguntó, sus preguntas a ese negocio
  // (con `?q=`, esa a la vista); al negocio, la bandeja del panel.
  if ((m = r.match(/^\/business\/([0-9a-f-]{36})\/questions(?:\?q=([0-9a-f-]{36}))?/i))) {
    return `/cuenta/preguntar/${m[1]}${m[2] ? `?q=${m[2]}` : ''}`;
  }
  if ((m = r.match(/^\/business\/([0-9a-f-]{36})/i))) return `${pre}/b/${m[1]}`;
  // «X te ha enviado una propuesta»: la petición. «¡Has ganado…!»: la página
  // del sorteo, que con tu sesión enseña lo tuyo.
  if ((m = r.match(/^\/groups\/requests\/([0-9a-f-]{36})/i))) return `/cuenta/grupos/${m[1]}`;
  if (r.startsWith('/groups/requests')) return '/cuenta/grupos';
  if (r.startsWith('/groups')) return I18N.web('/grupos', '/en/groups');
  if ((m = r.match(/^\/giveaways\/([0-9a-f-]{36})/i))) return `${I18N.web('/sorteo', '/en/giveaway')}/${m[1]}`;
  if (r.startsWith('/giveaways')) return I18N.web('/sorteos', '/en/giveaways');
  // Cola virtual: «¡Te toca!», «Se ha pasado tu turno»… → el turno.
  if ((m = r.match(/^\/cola\/([A-Za-z0-9_-]{16})/))) return `/cuenta/cola/${m[1]}`;
  // Te aviso cuando esté listo: «Tu pedido está listo en…» → el pedido.
  if ((m = r.match(/^\/listo\/([A-Za-z0-9_-]{16})/))) return `/cuenta/listo/${m[1]}`;
  // «¡Feliz cumpleaños!»: el regalo, con su QR.
  if ((m = r.match(/^\/gift\/([0-9a-f-]{36})/i))) return `/cuenta/regalo/${m[1]}`;
  // «… se ha cancelado»: la reserva, que sale como «Anulado».
  // Con `?offer=<id>`, ese código a la vista y resaltado.
  // «Llevas 3 reservas sin ir», «No puedes reservar hasta…» (EIPD PA-18).
  if (/^\/my-redemptions\/no-shows/.test(r)) return '/cuenta/no-fui';
  // «Tu entrada se borra en 3 días» («Ya tengo entrada»): esa entrada.
  if ((m = r.match(/^\/tickets\/([0-9a-f-]{36})/i))) return `/cuenta/entrada/${m[1]}`;
  // Los avisos de puntos (ganados, por caducar, plazo…): tus puntos ahí.
  if ((m = r.match(/^\/points\/([0-9a-f-]{36})/i))) return `/cuenta/puntos/${m[1]}`;
  if ((m = r.match(/^\/my-redemptions\?offer=([0-9a-f-]{36})/i))) return `/cuenta/codigos?offer=${m[1]}`;
  if (r.startsWith('/my-redemptions')) return '/cuenta/codigos';
  // Bonos: «Bono cargado», pocos usos, caduca pronto… → ese bono.
  if ((m = r.match(/^\/passes\/([0-9a-f-]{36})/i))) return `/cuenta/bono/${m[1]}`;
  // Sellos y premios, y tu QR de cliente: en «Tarjetas y bonos» (Iván, 30-11).
  if (/^\/stamps([/?]|$)/.test(r)) return '/cuenta/tarjetas';
  if (/^\/my-qr([/?]|$)/.test(r)) return '/cuenta/qr-cliente';
  // Series, equipos y artistas que sigues: «Lo que sigues», en su apartado.
  if (/^\/series([/?]|$)/.test(r)) return '/cuenta/sigues?apartado=series';
  if (/^\/artistas([/?]|$)/.test(r)) return '/cuenta/sigues?apartado=artistas';
  if (r.startsWith('/profile')) return '/cuenta/ajustes';
  // «Ana está en tus amigos»: tu lista de amigos.
  if (r.startsWith('/friends')) return '/cuenta/amigos';
  // «Tus reseñas» de la app (P10, A-80).
  if (r.startsWith('/my-reviews')) return '/cuenta/resenas';
  // «Te invitan a un equipo»: aceptarla o rechazarla.
  if (r.startsWith('/team-invites')) return '/cuenta/invitaciones';
  // «Te han pausado como RRPP», «Vuelves a ser RRPP»: tu lista de ese local.
  if ((m = r.match(/^\/promoter\/([0-9a-f-]{36})/i))) return `/cuenta/rrpp/${m[1]}`;
  // «Real Madrid – Barça, hoy a las 21:00»: la página pública del partido,
  // con los bares que lo ponen. Los equipos que sigues, a «Lo que sigues».
  if (r.startsWith('/partidos/equipos')) return '/cuenta/sigues?apartado=equipos';
  if ((m = r.match(/^\/partidos\/([0-9a-f-]{36})/i))) return `${I18N.web('/partidos', '/en/matches')}/${m[1]}`;
  if (r.startsWith('/partidos')) return I18N.web('/partidos', '/en/matches');
  // «DJ Nano actúa cerca» va a la publicación (`/offer/<id>`, arriba). La
  // página de un artista y los artistas que sigues, por si llegan.
  if ((m = r.match(/^\/artists?\/([a-z0-9-]+)$/i)) && m[1] !== 'following') return `${pre}/a/${m[1].toLowerCase()}`;
  // «Klendar ya está en Teruel» (crecer): a Descubre. «[Local] ya está en
  // Klendar» va a su ficha (`/business/<id>`, arriba).
  if (r === '/') return I18N.web('/descubre', '/en/discover');
  if (r.startsWith('/artists')) return '/cuenta/sigues?apartado=artistas';
  return '';
}
// </destinos>

/** Lo último que se ha mandado marcar como leído: el número de la portada
 * espera a que termine (si no, al volver aún contaba las que acabas de ver). */
let MARCA_LEIDAS = Promise.resolve();
/** El token de la sesión, al día (Supabase lo renueva solo cada hora): al
 * cerrar la página ya no da tiempo a pedirlo. */
let TOKEN_SESION = null;
sb.auth.onAuthStateChange((_ev, s) => { TOKEN_SESION = s?.access_token || null; });

async function sinLeer() {
  if (!YO) return 0;
  await MARCA_LEIDAS;
  let q = sb.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
  // Los avisos de sorteos, también apagados: «¡Has ganado!» y los demás de
  // lo que ya había no se esconden (P17, A-192).
  const { count } = await q;
  return count || 0;
}

/** Marca como leídas `ids`. Al cerrar la pestaña o irse a otra página de la
 * web, `fetch` normal se corta a medias: va con `keepalive` y el token que ya
 * se tenía, directo a la misma función de la base. */
function marcaLeidas(ids, alIrse = false) {
  if (!ids.length) return;
  if (!alIrse) {
    MARCA_LEIDAS = llamar('mark_notifications_read', { p_ids: ids }).then(() => {}, () => {});
    return;
  }
  const token = TOKEN_SESION;
  if (!token) return;
  try {
    fetch(`${window.KLENDAR_ENV.url}/rest/v1/rpc/mark_notifications_read`, {
      method: 'POST',
      keepalive: true,
      headers: { apikey: window.KLENDAR_ENV.key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_ids: ids }),
    }).catch(() => {}); // sin red se quedan como nuevas; ya se marcarán otra vez
  } catch { /* navegador sin keepalive: la próxima vez */ }
}

/** El botón de una notificación con `data.action`: «Ver mi código» (cambio de
 * fecha o pausa de algo que tienes reservado: el código, con «Ya no voy»)
 * o «Crear a partir de esta» (caducó mientras la revisábamos: al formulario
 * del panel, copiándola, en su negocio). Sin acción conocida, null. */
function accionAviso(d) {
  const uuid = /^[0-9a-f-]{36}$/i;
  if (d?.action === 'view_code' && uuid.test(d.offer_id || '')) {
    return { href: `/cuenta/codigo/${d.offer_id}`, txt: t('Ver mi código') };
  }
  if (d?.action === 'duplicate' && uuid.test(d.offer_id || '') && uuid.test(d.business_id || '')) {
    const nueva = d.offer_kind === 'future_event' ? 'nuevo-evento' : 'nueva-flash';
    return { href: `/panel/publicaciones/${nueva}?biz=${d.business_id}&from=${d.offer_id}`, txt: t('Crear a partir de esta') };
  }
  return null;
}

/** La papelera de cada notificación (SVG: la fuente de iconos de «Tu cuenta»
 * no la lleva). */
const PAPELERA = '<svg viewBox="0 -960 960 960" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="M280-120q-33 0-56.5-23.5T200-200v-520h-40v-80h200v-40h240v40h200v80h-40v520q0 33-23.5 56.5T680-120H280Zm400-600H280v520h400v-520ZM360-280h80v-360h-80v360Zm160 0h80v-360h-80v360ZM280-720v520-520Z"/></svg>';

/** Una notificación de la bandeja, con su papelera al lado (fuera del
 * enlace: un botón dentro de un enlace no vale). */
function filaAviso(n) {
  // Con acción, toda la notificación lleva a ella y el botón lo dice.
  const accion = accionAviso(n.data);
  // Las de antes de que la ruta llevara `?offer=`: se completa con los datos.
  const ruta = n.route === '/my-redemptions' && /^[0-9a-f-]{36}$/i.test(n.data?.offer_id || '')
    ? `${n.route}?offer=${n.data.offer_id}` : n.route;
  const destino = accion?.href || destinoWeb(ruta, n.data, n.kind);
  return `<div class="aviso-caja"><a class="aviso${n.read_at ? '' : ' nuevo'}" href="${esc(destino || '/cuenta/notificaciones')}" data-id="${esc(n.id)}">
    <b>${esc(n.title)}</b>
    ${n.body ? `<span>${esc(n.body)}</span>` : ''}
    <small class="muted">${esc(fecha(n.created_at))}</small>
    ${accion ? `<span class="acciones"><span class="pill">${esc(accion.txt)}</span></span>` : ''}
  </a><button type="button" class="aviso-borrar" data-borrar="${esc(n.id)}" aria-label="${esc(t('Borrar notificación'))}" title="${esc(t('Borrar notificación'))}">${PAPELERA}</button></div>`;
}

// La bandeja llega por partes: las 30 más nuevas y «Ver más» con las
// anteriores (cursor `created_at`, `id`). Las no leídas las cuenta la base.
const AVISOS_POR_PARTE = 30;
const avisosParte = async (ultima) => {
  let q = sb.from('notifications').select('id, kind, title, body, route, data, read_at, created_at');
  if (ultima) q = q.or(`created_at.lt.${ultima.created_at},and(created_at.eq.${ultima.created_at},id.lt.${ultima.id})`);
  return tabla(q.order('created_at', { ascending: false }).order('id', { ascending: false }).limit(AVISOS_POR_PARTE));
};
RUTAS.notificaciones = async () => {
  if (!exigeSesion('notificaciones')) return;
  await MARCA_LEIDAS; // las que se acaban de dar por vistas ya no salen como nuevas
  const [lista, noLeidas] = await Promise.all([
    avisosParte(null),
    sinLeer().catch(() => null),
  ]);
  const nuevos = noLeidas ?? lista.filter((n) => !n.read_at).length;
  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
    <h1>${esc(t('Notificaciones'))}</h1>
    ${lista.length ? `<p class="acciones">
      ${nuevos ? `<button class="pill" id="leidos">${esc(t('Marcar todo como leído'))}</button>` : ''}
      <a class="pill ghost" href="/cuenta/ajustes/notificaciones">${esc(t('Qué notificaciones recibo'))}</a>
      <button type="button" class="pill ghost" id="borrar-todas">${esc(t('Borrar todas'))}</button>
    </p>` : ''}
    ${lista.length ? `<div class="avisos" id="avisos">${lista.map(filaAviso).join('')}</div>${lista.length >= AVISOS_POR_PARTE ? `<p class="ver-mas"><button type="button" class="pill" data-ver-mas="avisos">${esc(t('Ver más'))}</button></p>` : ''}`
    : pantallaVacia({
      icono: 'notifications',
      titulo: t('Nada por aquí todavía'),
      texto: t('Añade negocios a favoritos y crea un «Avísame si…» para no perderte nada.'),
      // Lo que dice el texto, a un toque (como la app): favoritos (Descubre)
      // y «Avísame si…» (crear un aviso).
      botones: `<a class="pill accent" href="${I18N.web('/descubre', '/en/discover')}">${esc(t('Descubrir negocios'))}</a>
        <a class="pill" href="/cuenta/alerta/nueva">${esc(t('Nuevo aviso'))}</a>
        <a class="pill ghost" href="/cuenta/ajustes/notificaciones">${esc(t('Qué notificaciones recibo'))}</a>`,
    })}`);

  // Como en la app: las que no habías leído se marcan como leídas al salir
  // de aquí, solo las que han llegado a verse en pantalla. Mientras estás
  // dentro siguen resaltadas, para saber qué es nuevo.
  const vistas = new Set();
  const vigia = 'IntersectionObserver' in window ? new IntersectionObserver((entradas) => {
    for (const e of entradas) {
      if (!e.isIntersecting) continue;
      vistas.add(e.target.dataset.id);
      vigia.unobserve(e.target);
    }
  }, { threshold: 0.5 }) : null;
  const vigila = (filas) => filas.forEach((a) => (vigia ? vigia.observe(a) : vistas.add(a.dataset.id)));
  vigila($$('.aviso.nuevo'));
  let marcadas = false;
  const alIrse = (cerrando) => {
    if (marcadas) return;
    marcadas = true;
    vigia?.disconnect();
    removeEventListener('pagehide', alCerrar);
    marcaLeidas([...vistas], cerrando);
  };
  // Cambiar de pantalla dentro de «Tu cuenta», o salir de la página.
  const alCerrar = () => alIrse(true);
  addEventListener('pagehide', alCerrar);
  alSalir(() => alIrse(false));

  $('#leidos')?.addEventListener('click', (ev) => ocupado(ev.currentTarget, async () => {
    await llamar('mark_notifications_read', {});
    vistas.clear(); // ya están todas
    navegar();
  }));
  // Tocar una es haberla leído: se marca ya, sin esperar a salir. Si no lleva
  // a ningún sitio, se queda aquí.
  const conecta = (filas) => filas.forEach((a) => a.addEventListener('click', async (ev) => {
    // «Ver mi código» viene de aquí, no de un enlace de fuera: el código se
    // enseña sin la pantalla de confirmar (`confirmaEnlace`).
    const ir = a.getAttribute('href') || '';
    if (ir.startsWith('/cuenta/codigo/')) marcaIntencion(sinBase(ir));
    if (a.classList.contains('nuevo')) {
      ev.preventDefault();
      a.classList.remove('nuevo');
      vistas.delete(a.dataset.id);
      try { await llamar('mark_notifications_read', { p_ids: [a.dataset.id] }); } catch { /* no bloquea */ }
      const href = a.getAttribute('href');
      if (href === '/cuenta/notificaciones') return;
      if (/^\/cuenta([/?]|$)/.test(href)) irA(href); else location.href = href;
    }
  }));
  conecta($$('.aviso'));
  // «Ver más»: las anteriores, debajo.
  const cargadas = [...lista];

  // Borrar una (la papelera) o todas, con «Deshacer», como en la app. En la
  // base quedan ocultas y «Deshacer» las devuelve (migración 20261280100300
  // de la app). Si la base aún no tiene la función, sale el error de siempre.
  const recuenta = () => { try { window.KL_CABECERA?.(); } catch { /* la campana, a su ritmo */ } };
  const deshacer = (at, msg) => toastDeshacer(msg, async () => {
    try { await llamar('restore_my_notifications', { p_at: at }); } catch (e) { toast(e.message || String(e), true); return; }
    recuenta();
    if (location.pathname.startsWith('/cuenta/notificaciones')) navegar();
  });
  const borrables = (cajas) => cajas.forEach((caja) => {
    const b = caja.querySelector('[data-borrar]');
    if (!b) return;
    b.onclick = () => ocupado(b, async () => {
      const id = b.dataset.borrar;
      let r;
      try { r = await llamar('delete_my_notifications', { p_ids: [id] }); } catch (e) { toast(e.message || String(e), true); return; }
      vistas.delete(id);
      const i = cargadas.findIndex((n) => n.id === id);
      if (i >= 0) cargadas.splice(i, 1);
      caja.remove();
      if (!$('.aviso-caja')) navegar(); // sin ninguna: la pantalla vacía
      else if (!$('.aviso.nuevo')) $('#leidos')?.remove();
      recuenta();
      if (r?.at) deshacer(r.at, t('Notificación borrada'));
    });
  });
  borrables($$('.aviso-caja'));
  $('#borrar-todas')?.addEventListener('click', async (ev) => {
    const boton = ev.currentTarget;
    const ok = await confirma({
      titulo: t('¿Borrar todas las notificaciones?'),
      texto: t('También en la app. Puedes deshacerlo justo después.'),
      aceptar: t('Borrar todas'),
      peligro: true,
    });
    if (!ok || !cargadas.length) return;
    await ocupado(boton, async () => {
      let r;
      // Hasta la más nueva que se ve (la hora de la base): no se lleva una que acabe de llegar.
      try { r = await llamar('delete_my_notifications', { p_before: cargadas[0].created_at }); } catch (e) { toast(e.message || String(e), true); return; }
      vistas.clear();
      recuenta();
      navegar();
      if (r?.at) deshacer(r.at, t('Notificaciones borradas'));
    });
  });
  const mas = $('[data-ver-mas="avisos"]');
  if (mas) {
    mas.onclick = async () => {
      mas.disabled = true;
      try {
        const parte = await avisosParte(cargadas[cargadas.length - 1]);
        cargadas.push(...parte);
        const caja = $('#avisos');
        const antes = caja.children.length;
        caja.insertAdjacentHTML('beforeend', parte.map(filaAviso).join(''));
        const nuevasCajas = [...caja.children].slice(antes);
        const nuevasFilas = nuevasCajas.map((c) => c.querySelector('.aviso'));
        conecta(nuevasFilas);
        borrables(nuevasCajas);
        vigila(nuevasFilas.filter((a) => a.classList.contains('nuevo')));
        nuevasFilas[0]?.focus();
        if (parte.length < AVISOS_POR_PARTE) mas.closest('.ver-mas').remove();
        else mas.disabled = false;
      } catch (e) { mas.disabled = false; toast(e.message || String(e), true); }
    };
  }
};

// ── Avísame si… ───────────────────────────────────────────────────────────
function resumenAlerta(a, cats) {
  const que = (a.categories || []).length
    ? a.categories.map((id) => cats.find((c) => c.id === id)).filter(Boolean).map(nombreCat).join(', ')
    : t('Todo');
  const donde = a.lat != null ? (a.place_label || t('Zona guardada')) : t('Donde esté');
  const bits = [que, `${donde} · ${distancia(a.radius_m)}`];
  if (a.kind === 'flash_offer') bits.push(t('Ofertas'));
  if (a.kind === 'future_event') bits.push(t('Eventos'));
  if (a.discount_only) bits.push(t('Solo con descuento'));
  if (a.max_price_cents != null) bits.push(`${t('hasta')} ${money(a.max_price_cents)}`);
  return bits.join(' · ');
}

const paramsAlerta = (a) => ({
  p_id: a.id || null,
  p_label: a.label || null,
  p_categories: (a.categories || []).length ? a.categories : null,
  p_kind: a.kind || null,
  p_max_price_cents: a.max_price_cents ?? null,
  p_discount_only: !!a.discount_only,
  p_radius_m: a.radius_m || 1500,
  p_lat: a.lat ?? null,
  p_lng: a.lng ?? null,
  p_place_label: a.place_label || null,
  p_active: a.active !== false,
});

/** «Avísame si…»: una sola pantalla con sus dos formas (revisión del 3-12,
 * C139; antes las palabras iban aparte, en Ajustes › Notificaciones, con el
 * mismo nombre): «Con filtros» (los avisos de siempre) y «Por palabras» (su
 * interruptor y las palabras). Van aparte de «Ofertas cerca de ti» (A92): se
 * dice arriba y, si un aviso «Donde esté» no puede llegar porque no sabemos
 * dónde estás, se dice que está en pausa y por qué. Como la app. */
RUTAS.alertas = async () => {
  if (!exigeSesion('alertas')) return;
  const [lista, cats, palabras, prefs] = await Promise.all([llamar('my_offer_alerts', {}), categorias(),
    llamar('my_alert_words', {}).catch(() => null),
    llamar('my_notification_preferences', {}).catch(() => null)]);
  // Un aviso «Donde esté» (sin punto fijo) activo necesita tu última posición.
  const dondeEste = (lista || []).some((a) => a.active && (a.lat == null || a.lng == null));
  const posicion = dondeEste ? await llamar('my_nearby_location', {}).catch(() => null) : null;
  const enPausa = dondeEste && !!posicion && !posicion.saved_at;
  // Tras «Dejar de compartir» (A-09 de la app): en pausa hasta volver a
  // compartir desde la app (la web no guarda tu posición).
  const parados = enPausa && posicion.sharing === false;
  const palabrasOn = prefs?.notify_word_alerts !== false;
  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
    <h1>${esc(t('Avísame si…'))}</h1>
    <p class="muted">${esc(t('Dos formas: con filtros (qué, dónde y hasta qué precio) o por palabras. Van aparte de «Ofertas cerca de ti»: te llegan aunque lo apagues.'))}</p>
    ${enPausa ? `<p class="muted nota" id="alertas-pausa" role="status">${esc(parados
    ? t('Tus avisos «Donde esté» están en pausa porque dejaste de compartir tu ubicación. Vuelven en cuanto la compartas otra vez desde la app de Klendar.')
    : t('Tus avisos «Donde esté» están en pausa: no sabemos dónde estás. Abre la app de Klendar de vez en cuando para que lo sepamos (guardamos solo la última posición, 7 días).'))}</p>` : ''}
    <h2 class="seccion-t">${esc(t('Con filtros'))}</h2>
    <p class="muted">${esc(t('Te avisamos cuando se publique algo que encaje. Como mucho tres notificaciones al día, y puedes apagar cada aviso por separado.'))}</p>
    <p><a class="pill accent" href="/cuenta/alerta/nueva">${ic('add')} ${esc(t('Nuevo aviso'))}</a></p>
    ${(lista || []).length ? `<div class="avisos">${lista.map((a) => `
      <div class="aviso alerta alerta-fila${a.active ? '' : ' pausada'}">
        <a class="alerta-t" href="/cuenta/alerta/${esc(a.id)}"><b>${esc(a.label || t('Aviso'))}</b>
          <span>${esc(resumenAlerta(a, cats))}</span></a>
        <input type="checkbox" class="interruptor" role="switch" data-activo="${esc(a.id)}"${a.active ? ' checked' : ''}
          aria-label="${esc(EN ? `On: ${a.label || 'Alert'}` : `Activo: ${a.label || 'Aviso'}`)}">
        ${menuMas([
    { texto: t('Editar'), attrs: `data-edita="${esc(a.id)}"` },
    { texto: t('Borrar'), attrs: `data-borra="${esc(a.id)}"`, peligro: true },
  ], EN ? `More options: ${a.label || 'Alert'}` : `Más opciones: ${a.label || 'Aviso'}`)}
      </div>`).join('')}</div>`
    : `<p class="empty">${esc(t('Todavía no tienes avisos. Crea uno y te escribimos cuando salga algo que encaje: «sushi a menos de 1 km», «conciertos el finde».'))}</p>`}
    <h2 class="seccion-t">${esc(t('Por palabras'))}</h2>
    <div class="lista">
      <label class="fila fila-sw">
        <span class="fila-t"><b>${esc(t('Avisarme por palabras'))}</b><small>${esc(t('Por palabras: «karaoke», «sushi», «2x1»'))}</small></span>
        <input type="checkbox" class="interruptor" role="switch" id="palabras-on"${palabrasOn ? ' checked' : ''}>
      </label>
      <div id="palabras-mas" class="fila palabras-caja"${palabrasOn ? '' : ' hidden'}></div>
    </div>`);

  // «Por palabras»: el interruptor se guarda solo (como en Ajustes) y, debajo,
  // las palabras (añadir y quitar).
  const sw = $('#palabras-on');
  sw.addEventListener('change', async () => {
    $('#palabras-mas').hidden = !sw.checked;
    sw.disabled = true;
    try {
      await llamar('update_notification_preferences', { p: { notify_word_alerts: sw.checked } });
      toast(t('Guardado'));
    } catch (e) { sw.checked = !sw.checked; $('#palabras-mas').hidden = !sw.checked; toast(e.message, true); } finally { sw.disabled = false; }
  });
  editorPalabras($('#palabras-mas'), palabras);

  // Como la app: un interruptor para pausarlo; editar y borrar, en ⋮.
  $$('[data-activo]').forEach((caja) => caja.addEventListener('change', async () => {
    const a = lista.find((x) => x.id === caja.dataset.activo);
    caja.disabled = true;
    try {
      await llamar('save_offer_alert', paramsAlerta({ ...a, active: caja.checked }));
      a.active = caja.checked;
      caja.closest('.alerta')?.classList.toggle('pausada', !a.active);
      toast(a.active ? t('Aviso activado') : t('Aviso en pausa'));
    } catch (e) { caja.checked = !caja.checked; toast(e.message, true); } finally { caja.disabled = false; }
  }));
  $$('[data-edita]').forEach((b) => b.addEventListener('click', () => { irA(`alerta/${b.dataset.edita}`); }));
  $$('[data-borra]').forEach((b) => b.addEventListener('click', async () => {
    // Como en la app: con su nombre y la salida de pausarlo.
    const nombre = lista.find((x) => x.id === b.dataset.borra)?.label || t('Aviso');
    if (!(await confirma({
      titulo: EN ? `Delete “${nombre}”?` : `¿Borrar «${nombre}»?`,
      texto: t('Dejaremos de avisarte de lo que encaje con él. Si solo quieres un descanso, apágalo con el interruptor.'),
      aceptar: t('Borrar'),
      peligro: true,
    }))) return;
    ocupado(b, async () => {
      await tabla(sb.from('offer_alerts').delete().eq('id', b.dataset.borra));
      toast(t('Aviso borrado'));
      navegar();
    });
  }));
};

/** Un aviso nuevo ya rellenado desde el final de Explorar
 * (`/cuenta/alerta/nueva?tipo=&cat=&precio=&descuento=&radio=&lat=&lng=`): los
 * filtros que se estaban mirando. Solo rellena el formulario; guardar sigue
 * siendo cosa de la persona. */
function alertaDesdeParams(params, cats) {
  const a = { radius_m: 1500, categories: [], active: true };
  if (!params || !params.has('origen')) return a;
  const tipo = params.get('tipo');
  if (tipo === 'flash_offer' || tipo === 'future_event') a.kind = tipo;
  const cat = cats.find((c) => c.slug === params.get('cat'));
  if (cat) a.categories = [cat.id];
  const precio = Number.parseInt(params.get('precio') || '', 10);
  if (Number.isFinite(precio) && precio >= 0) a.max_price_cents = precio;
  if (params.get('descuento') === '1') a.discount_only = true;
  const radio = Number.parseInt(params.get('radio') || '', 10);
  if (Number.isFinite(radio) && radio >= 500 && radio <= 25000) a.radius_m = radio;
  // La posición llega con 3 decimales (unos 100 m); un enlace de antes con más se redondea.
  const lat = Math.round(Number.parseFloat(params.get('lat') || '') * 1000) / 1000;
  const lng = Math.round(Number.parseFloat(params.get('lng') || '') * 1000) / 1000;
  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    a.lat = lat; a.lng = lng; a.place_label = t('Aquí');
  }
  return a;
}

/** Dos avisos que piden lo mismo (la misma comparación que la app). Los de
 * zona fija valen iguales si el punto está a menos de ~200 m. */
const mismoAviso = (x, y) => {
  const cx = [...new Set(x.categories || [])].sort().join();
  const cy = [...new Set(y.categories || [])].sort().join();
  const fijo = (v) => v.lat != null && v.lng != null;
  const cerca = fijo(x) === fijo(y)
    && (!fijo(x) || (Math.abs(x.lat - y.lat) < 0.002 && Math.abs(x.lng - y.lng) < 0.002));
  return cx === cy && (x.kind || null) === (y.kind || null)
    && (x.max_price_cents ?? null) === (y.max_price_cents ?? null)
    && !!x.discount_only === !!y.discount_only && x.radius_m === y.radius_m && cerca;
};

RUTAS.alerta = async ([id], params, crudo) => {
  if (!exigeSesion(crudo || `alerta/${id || 'nueva'}`)) return;
  const [lista, cats] = await Promise.all([llamar('my_offer_alerts', {}), categorias()]);
  const a = (id && id !== 'nueva' && (lista || []).find((x) => x.id === id))
    || alertaDesdeParams(params, cats);
  // Desde Explorar: si ya hay uno igual, se dice (y se lleva a él).
  const igual = !a.id && params?.has('origen') ? (lista || []).find((x) => mismoAviso(x, a)) : null;
  // Hasta 10 km; uno que venga de más lejos (Explorar llega a 25) cabe.
  const maxRadio = a.radius_m > 10000 ? 25000 : 10000;
  pinta(`
    <p class="crumbs"><a href="/cuenta/alertas">${esc(t('Avísame si…'))}</a></p>
    <h1>${esc(a.id ? t('Editar aviso') : t('Nuevo aviso'))}</h1>
    ${igual ? `<div class="aviso alerta" role="status">
        <b>${esc(igual.active ? t('Ya tienes un aviso igual') : t('Ya tienes un aviso igual, en pausa'))}</b>
        <span>${esc(resumenAlerta(igual, cats))}</span>
        <span class="acciones"><a class="pill" href="/cuenta/alerta/${esc(igual.id)}">${esc(t('Ver el aviso'))}</a></span>
      </div>` : ''}
    <form class="formu" id="f" novalidate>
      <label>${esc(t('Nombre'))} <small>${esc(t('(opcional)'))}</small>
        <input name="label" maxlength="60" value="${esc(a.label || '')}" placeholder="${esc(t('Nombre, p. ej. «sushi cerca»'))}"></label>
      <div class="campo-cat"><p class="etq" aria-hidden="true">${esc(t('¿De qué?'))} <small>${esc(t('Sin elegir ninguna, de todo.'))}</small></p>
        <div id="cats-aviso"></div></div>
      <fieldset class="chips"><legend>${esc(t('¿Ofertas o eventos?'))}</legend>
        ${[['flash_offer', t('Ofertas')], ['future_event', t('Eventos')]].map(([v, l]) =>
          `<label><input type="checkbox" name="kind" value="${v}"${a.kind === v ? ' checked' : ''}> ${esc(l)}</label>`).join('')}
      </fieldset>
      <label>${esc(t('¿A cuánta distancia?'))} <output id="radio-txt">${esc(distancia(a.radius_m))}</output>
        <input type="range" name="radius" min="500" max="${maxRadio}" step="500" value="${esc(a.radius_m)}"></label>
      <label class="check check-interruptor"><span><b>${esc(t('Vigilar esta zona'))}</b><br><small id="fija-txt"></small></span>
        <input type="checkbox" class="interruptor" role="switch" name="fija"${a.lat != null ? ' checked' : ''}></label>
      <div class="aviso alerta" id="ciudad-oferta" role="status" hidden></div>
      <label class="check"><input type="checkbox" name="descuento"${a.discount_only ? ' checked' : ''}> ${esc(t('Solo con descuento'))}</label>
      <label>${esc(t('Precio máximo'))} <small>${esc(t('(opcional)'))}</small>
        <input name="precio" inputmode="decimal" value="${a.max_price_cents != null ? esc((a.max_price_cents / 100).toLocaleString(LOC, { minimumFractionDigits: 2, useGrouping: false })) : ''}"></label>
      <p class="err" id="err" role="alert"></p>
      <button class="pill accent big" id="guardar">${esc(t('Guardar'))}</button>
    </form>`);

  const f = $('#f');
  // El selector de categorías de toda la web (/assets/categorias.js).
  KlendarCategorias.campo($('#cats-aviso'), {
    cats, elegidas: a.categories || [], multiple: true, lang: LANG, nombre: 'cat', titulo: t('¿De qué?'), vacio: t('Todo'),
  });
  // «Vigilar esta zona», como la app: un interruptor. Encendido, la zona es
  // «Aquí» (donde estás al guardar; al editar se queda la que ya tenía).
  // Apagado, el aviso te sigue; la web no comparte la ubicación de fondo, así
  // que usa la última que compartiste en la app (GLOSARIO, «Avísame si…»).
  const pintaFija = () => {
    $('#fija-txt').textContent = f.fija.checked
      ? t('Se queda mirando aquí aunque estés de viaje.')
      : t('El aviso te sigue: usa la última ubicación que compartiste en la app.');
  };
  pintaFija();
  f.fija.addEventListener('change', pintaFija);
  f.radius.addEventListener('input', () => { $('#radio-txt').textContent = distancia(Number(f.radius.value)); });
  /** Dónde estás ahora (para «Vigilar esta zona» en un aviso nuevo). Con el
   * permiso bloqueado, ni se intenta. */
  const sinUbicacion = () => new Error(t('No hemos podido saber dónde estás. Revisa el permiso de ubicación del navegador.'));
  const aqui = async () => {
    if (!navigator.geolocation) throw new Error(t('Este navegador no deja saber dónde estás.'));
    const permiso = await navigator.permissions?.query({ name: 'geolocation' }).then((x) => x.state, () => '');
    if (permiso === 'denied') throw sinUbicacion();
    return new Promise((ok, ko) => {
      navigator.geolocation.getCurrentPosition((pos) => ok({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => ko(sinUbicacion()), { enableHighAccuracy: true, timeout: 12000 });
    });
  };
  // Sin tu ubicación (sin permiso, o denegado), tu ciudad de «Tus gustos»
  // entera, con su centro y su radio (como la app, `resolveAlertPlace`;
  // Iván, 25-11; RUNBOOK §4zzz-ubicacion-web2): se ofrece y se guarda al
  // pulsarlo. Sin ciudad, el error de siempre.
  let ciudadElegida = null;
  const tuCiudad = async () => {
    const srv = await llamar('my_tastes', {}).catch(() => null);
    const m = srv?.home_municipality || window.KlendarGustos?.lee()?.home || null;
    if (!m || !m.name || !Number.isFinite(Number(m.lat)) || !Number.isFinite(Number(m.lng))) return null;
    const r = Number(m.radius_m);
    return { lat: Number(m.lat), lng: Number(m.lng), place: String(m.name), radius: Number.isFinite(r) && r > 0 ? Math.min(Math.max(Math.round(r), 500), 25000) : null };
  };
  const ofreceCiudad = (c) => {
    const caja = $('#ciudad-oferta');
    const nombre = c.place;
    caja.innerHTML = `<span>${esc(t(`Sin tu ubicación: ¿vigilamos ${nombre}, tu ciudad?`))}</span>
      <span class="acciones"><button type="button" class="pill" id="usa-ciudad">${esc(t(`Vigilar ${nombre}`))}</button></span>`;
    caja.hidden = false;
    $('#usa-ciudad').addEventListener('click', () => {
      ciudadElegida = c;
      caja.hidden = true;
      f.requestSubmit();
    });
  };
  f.fija.addEventListener('change', () => { if (!f.fija.checked) { $('#ciudad-oferta').hidden = true; ciudadElegida = null; } });

  f.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const err = $('#err');
    err.textContent = '';
    const fija = f.fija.checked;
    const precioTxt = f.precio.value.trim().replace(',', '.');
    const precio = precioTxt ? Number(precioTxt) : null;
    if (precioTxt && (!Number.isFinite(precio) || precio < 0)) { err.textContent = t('El precio máximo tiene que ser un número.'); return; }
    ocupado($('#guardar'), async () => {
      // Al editar se queda el sitio que ya tenía; si no, «Aquí» o, sin tu
      // ubicación, tu ciudad (si la eliges).
      let zona = null;
      let radio = Number(f.radius.value);
      if (fija && a.lat != null) zona = { lat: a.lat, lng: a.lng, place: a.place_label || t('Aquí') };
      else if (fija && ciudadElegida) {
        zona = ciudadElegida;
        if (zona.radius) radio = zona.radius;
      } else if (fija) {
        try {
          zona = { ...(await aqui()), place: t('Aquí') };
        } catch (e) {
          const c = await tuCiudad();
          if (!c) throw e;
          ofreceCiudad(c);
          return;
        }
      }
      await llamar('save_offer_alert', paramsAlerta({
        id: a.id,
        label: f.label.value.trim(),
        categories: $$('input[name=cat]', f).map((x) => x.value),
        // Sin «Todo» y de varios a la vez (§4zzz-chips): una sola marcada,
        // esa; ninguna o las dos, todo.
        kind: ((k) => (k.length === 1 ? k[0] : null))($$('input[name=kind]:checked', f).map((x) => x.value)),
        max_price_cents: precio == null ? null : Math.round(precio * 100),
        discount_only: f.descuento.checked,
        radius_m: radio,
        lat: zona ? zona.lat : null,
        lng: zona ? zona.lng : null,
        place_label: zona ? zona.place : null,
        active: a.active !== false,
      }));
      toast(t('Aviso guardado'));
      irA('alertas');
    });
  });
};

// ── Ajustes ───────────────────────────────────────────────────────────────
// Todo en filas iguales, como la app (Iván, 30-11, «todo de una manera»):
// icono, título, una línea y flecha; lo de un paso (el idioma, la ubicación,
// los planes con amigos, los términos) en una hoja; lo que se mira con calma
// (Tus datos, Personas bloqueadas) en su pantalla; los permisos, filas con su
// interruptor. Las explicaciones largas, debajo de cada lista.

/** La línea de «Que mis amigos vean mis planes», encendido o apagado. Un
 * solo interruptor desde el 9-12 (EIPD PA-17): también dice si se ve a
 * cuántos planes habéis ido juntos. */
const textoComparte = (comparte) => t(comparte
  ? 'Tus amigos ven a qué vas («Voy», una plaza reservada o un código): en cada plan, en tu ficha de amigo y, si lo piden, con un aviso. Y, en su ficha, a cuántos planes habéis ido juntos'
  : 'No sales en el «quién va» de tus amigos ni se ve a cuántos planes habéis ido juntos');

/** «Que mis amigos vean mis planes» (EIPD PA-17, Iván 9-12): un solo
 * interruptor para las dos columnas. Con la migración, `set_share_plans` ya
 * escribe las dos; la segunda llamada es para una base sin ella (la web va
 * contra prod) y, si no cambia nada, no apunta nada. */
async function guardaCompartirPlanes(valor) {
  await llamar('set_share_plans', { p_value: valor });
  await llamar('set_share_plans_together', { p_value: valor });
}

/** Copia de «Traducir siempre automáticamente» para las fichas públicas
 * (`/assets/traducir.js` la lee sin sesión ni peticiones). */
function guardaTraduccionLocal(encendida) {
  try { localStorage.setItem('klendar.traducir', encendida ? '1' : '0'); } catch { /* sin permisos */ }
}

/** Iconos de Ajustes que no están en la fuente recortada de «Tu cuenta»
 * (Material Icons, Apache 2.0), en SVG: el idioma y traducir. */
const SVG_AJUSTES = {
  idioma: 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zm6.93 6h-2.95c-.32-1.25-.78-2.45-1.38-3.56 1.84.63 3.37 1.91 4.33 3.56zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2 0 .68.06 1.34.14 2H4.26zm.82 2h2.95c.32 1.25.78 2.45 1.38 3.56-1.84-.63-3.37-1.9-4.33-3.56zm2.95-8H5.08c.96-1.66 2.49-2.93 4.33-3.56C8.81 5.55 8.35 6.75 8.03 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2 0-.68.07-1.35.16-2h4.68c.09.65.16 1.32.16 2 0 .68-.07 1.34-.16 2zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95c-.96 1.65-2.49 2.93-4.33 3.56zM16.36 14c.08-.66.14-1.32.14-2 0-.68-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z',
  traducir: 'M12.87 15.07l-2.54-2.51.03-.03c1.74-1.94 2.98-4.17 3.71-6.53H17V4h-7V2H8v2H1v1.99h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11.76-2.04zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2l-4.5-12zm-2.62 7l1.62-4.33L19.12 17h-3.24z',
};
const icAjuste = (n) => `<svg class="ms-svg" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="${SVG_AJUSTES[n]}"/></svg>`;

/** Una fila que abre una hoja (o hace algo): como `fila()`, pero botón. */
const filaBoton = ({ id, icono, titulo, detalle = '', idDetalle = '', flecha = true, clase = '' }) => `
  <button type="button" class="fila fila-btn${clase ? ` ${clase}` : ''}" id="${id}"${flecha ? ' aria-haspopup="dialog"' : ''}>${icono}
    <span class="fila-t"><b>${esc(titulo)}</b><small${idDetalle ? ` id="${idDetalle}"` : ''}${detalle ? '' : ' hidden'}>${esc(detalle)}</small></span>${flecha ? ic('chevron_right') : ''}</button>`;
/** Una fila con su interruptor a la derecha (toda la fila lo cambia).
 * `idFila`/`idLinea`: para enseñarla u ocultarla y cambiar su línea. */
const filaInterruptor = ({ id, icono, titulo, detalle = '', encendido = false, apagado = false, oculta = false, idFila = '', idLinea = '' }) => `
  <label class="fila fila-sw"${idFila ? ` id="${idFila}"` : ''}${oculta ? ' hidden' : ''}>${icono}
    <span class="fila-t"><b>${esc(titulo)}</b><small${idLinea ? ` id="${idLinea}"` : ''}${(detalle || idLinea) && !oculta ? '' : ' hidden'}>${esc(detalle)}</small></span>
    <input type="checkbox" class="interruptor" role="switch" id="${id}"${encendido ? ' checked' : ''}${apagado ? ' disabled' : ''}>
  </label>`;

/** Una hoja de Ajustes (las `.hoja-*` de «Tu cuenta», como Legal): en el
 * móvil sube desde abajo con el hueco de arriba; en el escritorio, en el
 * centro. La × , Esc y tocar fuera la cierran, y el foco vuelve a `desde`
 * (la fila que la abrió). `alAbrir(d)`: engancha lo de dentro. */
function abreHojaAjuste({ clase = '', titulo, cuerpo, desde, alAbrir }) {
  const d = document.createElement('dialog');
  d.className = `dialogo hoja-ajuste${clase ? ` ${clase}` : ''}`;
  d.setAttribute('aria-labelledby', 'hoja-ajuste-t');
  d.innerHTML = `<button type="button" class="cerrar-hoja" aria-label="${esc(t('Cerrar'))}">×</button>
    <h2 id="hoja-ajuste-t">${esc(titulo)}</h2>${cuerpo}`;
  document.body.appendChild(d);
  I18N.translate(d);
  d.querySelector('.cerrar-hoja').onclick = () => d.close();
  // Fuera del cuadro (el fondo oscuro), no en su relleno.
  d.addEventListener('click', (e) => {
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
  });
  d.addEventListener('close', () => {
    d.remove();
    if (desde && desde.isConnected) desde.focus({ preventScroll: true });
  });
  d.showModal();
  if (alAbrir) alAbrir(d);
  return d;
}

/** «Dispositivos con huella» (A-13, como Ajustes › Sesión en la app): los
 * móviles que pueden entrar en tu cuenta con huella o cara, con «Quitar». La
 * web no entra con huella: la lista es para quitar un móvil perdido. Sin la
 * migración de P02 (`my_device_logins`), la fila no sale. */
async function filaHuellas() {
  const hueco = $('#fila-huellas-hueco');
  if (!hueco) return;
  let lista;
  try { lista = await llamar('my_device_logins', { p_hash: null }); } catch { return; }
  if (!Array.isArray(lista) || !hueco.isConnected) return;
  const cuantos = (n) => (n === 0 ? t('Ningún móvil puede entrar con huella.') : n === 1 ? t('1 móvil') : (EN ? `${n} phones` : `${n} móviles`));
  hueco.outerHTML = filaBoton({ id: 'fila-huellas', icono: ic('key'), titulo: t('Dispositivos con huella'), detalle: cuantos(lista.length), idDetalle: 'huellas-linea' });
  const fila1 = $('#fila-huellas');
  I18N.translate(fila1);
  fila1.addEventListener('click', () => {
    const dia = (x) => new Date(x).toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric' });
    const fechasHuella = (desde, uso) => (uso
      ? (EN ? `Since ${desde} · last used: ${uso}` : `Desde el ${desde} · último uso: ${uso}`)
      : (EN ? `Since ${desde} · not used yet` : `Desde el ${desde} · aún sin usar`));
    const pintaLista = (d, l) => {
      const caja = d.querySelector('#huellas-lista');
      caja.innerHTML = !l.length ? `<p class="muted">${esc(t('Ningún móvil puede entrar con huella.'))}</p>`
        : `<div class="lista">${l.map((m) => `
          <div class="fila fila-dato">${ic('smartphone')}
            <span class="fila-t"><b>${esc(m.name || t('Un móvil (versión anterior de la app)'))}</b>
              <small>${esc(fechasHuella(dia(m.created_at), m.last_used_at ? dia(m.last_used_at) : ''))}</small></span>
            <button type="button" class="pill" data-quita="${esc(m.id)}">${esc(t('Quitar'))}</button>
          </div>`).join('')}</div>`;
      I18N.translate(caja);
      const linea = $('#huellas-linea');
      if (linea) linea.textContent = cuantos(l.length);
      caja.querySelectorAll('[data-quita]').forEach((b) => b.addEventListener('click', async () => {
        if (!(await confirma({
          titulo: t('¿Quitar la huella de este móvil?'),
          texto: t('Ese móvil ya no podrá entrar con huella. Para volver a usarla, habrá que activarla otra vez en él.'),
          aceptar: t('Quitar'),
          peligro: true,
        }))) return;
        ocupado(b, async () => {
          await llamar('revoke_device_login_id', { p_id: b.dataset.quita });
          lista = lista.filter((m) => m.id !== b.dataset.quita);
          pintaLista(d, lista);
          toast(t('Guardado'));
        });
      }));
    };
    abreHojaAjuste({
      clase: 'hoja-huellas',
      titulo: t('Dispositivos con huella'),
      desde: fila1,
      cuerpo: `<p class="muted">${esc(t('Si pierdes un móvil o dejas de usarlo, quítalo: ya no podrá entrar con huella. «Cerrar sesión en todos los dispositivos» también los quita.'))}</p>
        <div id="huellas-lista"></div>`,
      alAbrir: (d) => pintaLista(d, lista),
    });
  });
}

/** «Historial de permisos» (A-176, como la app): lo que has dado o quitado,
 * cuándo y desde dónde (`consent_log`, con `my_consent_history`). */
const TIPO_PERMISO = {
  terms: 'Condiciones y privacidad', marketing: 'Comunicaciones comerciales', marketing_push: 'Novedades con una notificación',
  analytics: '¿Nos ayudas a mejorar Klendar? Estadísticas de uso e informes de errores',
  push: 'Notificaciones en el móvil', location: 'Ubicación', nearby: 'Ofertas cerca de ti',
  weekly_email: 'Correo semanal (jueves)', business_email: 'Resumen de tu negocio (lunes)',
  business_messages: 'Mensajes de los negocios', birthday: 'Regalo de cumpleaños',
  share_plans: 'Que mis amigos vean mis planes', share_plans_together: 'Que mis amigos vean mis planes',
  hide_from_regulars: 'No aparecer en las listas de habituales',
};
const VIA_PERMISO = { app: 'desde la app', web: 'desde la web', alta: 'al crear la cuenta', klendar: 'lo cambió Klendar' };
function hojaHistorial(desde) {
  abreHojaAjuste({
    clase: 'hoja-historial',
    titulo: t('Historial de permisos'),
    desde,
    cuerpo: `<div id="historial-lista" role="status">${esc(t('Cargando…'))}</div>`,
    alAbrir: async (d) => {
      const caja = d.querySelector('#historial-lista');
      const carga = async () => {
        caja.textContent = t('Cargando…');
        let l;
        try { l = await llamar('my_consent_history', {}); } catch {
          caja.innerHTML = `<p class="muted">${esc(amable(''))}</p><p><button type="button" class="pill" id="historial-otra">${esc(t('Reintentar'))}</button></p>`;
          caja.querySelector('#historial-otra').onclick = carga;
          return;
        }
        caja.removeAttribute('role');
        const fecha = (x) => new Date(x).toLocaleString(LOC, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
        caja.innerHTML = !(l || []).length ? `<p class="muted">${esc(t('Todavía no hay nada.'))}</p>`
          : `<ul class="lista historial">${l.map((e) => `<li class="fila fila-dato"><span class="fila-t"><b>${esc(t(TIPO_PERMISO[e.kind] || 'Otro permiso'))}</b>
            <small>${esc([t(e.granted ? 'Dado' : 'Quitado'), e.at ? fecha(e.at) : '', VIA_PERMISO[e.via] ? t(VIA_PERMISO[e.via]) : ''].filter(Boolean).join(' · '))}</small></span></li>`).join('')}</ul>`;
      };
      await carga();
    },
  });
}

/**
 * «Poner al final lo que ya he visto» (Iván, 2026-10-29; como la app en
 * Ajustes › Lo que ves). Es de este navegador, también sin sesión: apagado,
 * `klendar.vistos` pasa a ser «off» (lo visto se borra y /assets/vistos.js no
 * reordena ni guarda nada); encendido (de serie), se quita.
 */
function vistosQuerido() {
  try { return localStorage.getItem('klendar.vistos') !== 'off'; } catch { return true; }
}
function ponVistos(on) {
  try {
    if (on) localStorage.removeItem('klendar.vistos');
    else localStorage.setItem('klendar.vistos', 'off');
  } catch { /* sin permisos */ }
}
/** ¿Está en marcha «Lo ya visto, al final»? (`app_config.seen_last`, la
 * fecha desde la que vale; sin ella, no). */
async function vistosEnMarcha() {
  try {
    const { data } = await sb.from('app_config').select('value').eq('key', 'seen_last').maybeSingle();
    const desde = Date.parse(data?.value?.from || '');
    return Number.isFinite(desde) && Date.now() >= desde;
  } catch { return false; }
}
const filaVistos = () => filaInterruptor({ id: 'vistos', icono: ic('visibility'), titulo: t('Poner al final lo que ya he visto'), encendido: vistosQuerido() });
const notaVistos = () => `<p class="muted">${esc(t('Al volver a cargar Descubre, lo que ya viste en los últimos 7 días va al final, sin esconder nada. Solo lo recuerda este navegador; si lo apagas, se borra.'))}</p>`;
const atiendeVistos = () => {
  const c = $('#vistos');
  if (c) c.addEventListener('change', () => ponVistos(c.checked));
};

/** Ajustes › Lo que ves sin sesión (el enlace de la separación de Descubre). */
function ajustesLoQueVes() {
  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
    <h1>${esc(t('Lo que ves'))}</h1>
    <section class="bloque">
      <div class="lista">${filaVistos()}</div>
      ${notaVistos()}
    </section>`);
  atiendeVistos();
}

/** «N personas bloqueadas» (como `blockedCount` de la app). */
const textoBloqueadas = (n) => (n === 0 ? t('No has bloqueado a nadie')
  : n === 1 ? t('1 persona bloqueada') : t('{n} personas bloqueadas').replace('{n}', n));

/** Ajustes › Personas bloqueadas (`/cuenta/ajustes/bloqueadas`): su pantalla,
 * con «Desbloquear» en cada una. Llega desde Ajustes y desde el enlace de
 * amigo de alguien bloqueado. */
function ajustesBloqueadas() {
  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a> › <a href="/cuenta/ajustes">${esc(t('Ajustes'))}</a></p>
    <h1>${esc(t('Personas bloqueadas'))}</h1>
    <p class="muted">${esc(t('No ves sus reseñas, no pueden ser tus amigos ni invitarte. No saben que las has bloqueado.'))}</p>
    <div class="bloque" id="lista-bloqueadas">${esc(t('Un momento…'))}</div>`);
  return pintaBloqueadas();
}

RUTAS.ajustes = async ([sub]) => {
  if (sub === 'notificaciones') return ajustesNotificaciones();
  if (sub === 'calendario') return ajustesCalendario();
  if (sub === 'lo-que-ves') return ajustesLoQueVes();
  if (!exigeSesion(sub === 'bloqueadas' ? 'ajustes/bloqueadas' : 'ajustes')) return;
  if (sub === 'bloqueadas') return ajustesBloqueadas();
  // «Traducir siempre automáticamente» (en el perfil, como en la app; apagado,
  // se traduce solo al tocar «Traducir» en las fichas) y si hay proveedor
  // (sin clave en el servidor, «Llega pronto»).
  const traduccion = Promise.all([
    llamar('my_translation_settings', {}).catch(() => null),
    sb.functions.invoke('translate', { body: { op: 'status' } })
      .then(({ data }) => data?.available === true).catch(() => false),
  ]);
  const [perfil, cons, cuenta, metodos, cats, ciudades] = await Promise.all([
    tabla(sb.from('profiles').select('locale').eq('id', YO.id).maybeSingle()),
    llamar('my_consents', {}),
    // Las formas de entrar, recién preguntadas (la sesión guardada puede ser
    // de antes de añadir una contraseña o de enlazar Google).
    sb.auth.getUser().then(({ data }) => data?.user || YO).catch(() => YO),
    // Si hay contraseña lo sabe la base: la identidad «email» existe también
    // en cuentas creadas con un código por correo.
    llamar('my_auth_methods', {}).catch(() => null),
    // «Lo que ves → Tus gustos»: lo de la cuenta, copiado aquí.
    categorias().catch(() => []),
    KlendarGustos.ciudades(),
    gustosDeLaCuenta(),
  ]);
  const vias = new Set((cuenta?.identities || []).map((i) => i.provider));
  const [trad, tradOk] = await traduccion;
  const conVistos = await vistosEnMarcha();
  if (trad) guardaTraduccionLocal(trad.translate_content === true);
  const tieneClave = metodos?.has_password ?? vias.has('email');
  const metodo = (icono, texto, activa) => `<div class="fila metodo${activa ? '' : ' off'}">
      ${icono}<span class="fila-t"><b>${esc(texto)}</b></span>
      <span class="estado">${esc(activa ? t('Activa') : t('Sin usar'))}</span></div>`;
  const p = perfil || {};
  const dia = (iso) => fecha(iso, { day: 'numeric', month: 'long', year: 'numeric' });
  // Lo que cambia sin repintar: el idioma, la ubicación y los planes con amigos.
  const estado = {
    // «El del navegador» guarda el idioma que se ve (A-39) y lo marca aquí.
    idioma: (() => { try { return localStorage.getItem('klendar_lang_auto') === '1'; } catch { return false; } })() ? '' : p.locale || '',
    ubicacion: cons?.location_consent_at || null,
    comparte: cons?.share_plans === true,
  };
  const nombreIdioma = (l) => (l ? KL_NOMBRE_IDIOMA[l] : t('El del móvil o el navegador'));
  const lineaUbicacion = () => (estado.ubicacion ? `${t('Compartida desde el')} ${dia(estado.ubicacion)}` : t('No guardamos tu posición'));
  const lineaPlanes = () => t(estado.comparte ? 'Tus amigos ven a qué vas' : 'No sales en el «quién va» de tus amigos');
  const lineaTerminos = cons?.terms_accepted_at
    ? `${t('Aceptados el')} ${dia(cons.terms_accepted_at)}${cons.terms_version ? ` (${t('versión')} ${cons.terms_version})` : ''}`
    : t('Sin registro');
  const desde = (consentido, at, no) => (consentido ? `${t('Desde el')} ${dia(at)}` : t(no));
  // Los permisos de IA salen ocultos y se enseñan cuando toca (abajo). Los
  // ids `dt-ia*` (la fila) y `dd-ia*` (su línea) son los de siempre.
  const filaIa = (sufijo, id, icono, titulo, linea) => filaInterruptor({ id, icono: ic(icono), titulo: t(titulo), detalle: t(linea), oculta: true, idFila: `dt-ia${sufijo}`, idLinea: `dd-ia${sufijo}` });

  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
    <h1>${esc(t('Ajustes'))}</h1>

    <div class="lista">
      ${fila({ href: '/cuenta/ajustes/notificaciones', icono: 'notifications', titulo: t('Notificaciones'), detalle: t('Qué te llega, cuándo y en el móvil') })}
      ${filaSvg({ href: '/cuenta/ajustes/calendario', icono: 'calendario', titulo: t('Tus planes en tu calendario'), detalle: t('Google Calendar, Apple y otros, siempre al día') })}
    </div>

    <section class="bloque" id="sec-idioma">
      <h2>${esc(t('Idioma'))}</h2>
      <div class="lista">
        ${filaBoton({ id: 'fila-idioma', icono: icAjuste('idioma'), titulo: t('Idioma'), detalle: nombreIdioma(estado.idioma), idDetalle: 'idioma-linea' })}
        ${filaInterruptor({ id: 'traducir', icono: icAjuste('traducir'), titulo: t('Traducir siempre automáticamente'), encendido: tradOk && trad?.translate_content, apagado: !tradOk })}
      </div>
      <p class="muted">${esc(t('De la web, la app y las notificaciones y correos que te enviamos'))}</p>
      <p class="muted">${esc(tradOk
    ? t('Lo que escriben los negocios en otro idioma sale ya traducido al de la web. Si no, toca «Traducir» debajo del texto. Las reseñas y los nombres no se traducen; al servicio de traducción solo van esos textos, nunca datos tuyos.')
    : t('Llega pronto: podrás tocar «Traducir» debajo de lo que escriban los negocios en otro idioma.'))}</p>
    </section>

    <section class="bloque">
      <h2>${esc(t('Lo que ves'))}</h2>
      <div class="lista">
        ${fila({ href: '/cuenta/gustos', icono: 'favorite', titulo: t('Tus gustos'), detalle: resumenGustos(KlendarGustos.lee(), cats, ciudades), id: 'fila-gustos' })}
        ${conVistos ? filaVistos() : ''}
      </div>
      <p class="muted">${esc(t('Lo de esas categorías sale antes en Descubre, sin esconder lo demás. Tu ciudad sirve para avisarte cuando estés de viaje.'))}</p>
      ${conVistos ? notaVistos() : ''}
    </section>

    <section class="bloque" id="correo-cuenta"></section>

    <section class="bloque">
      <h2>${esc(t('Formas de entrar'))}</h2>
      <div class="lista">
        ${metodo(ic('password'), t('Correo y contraseña'), tieneClave)}
        ${metodo(`<span class="logo-via">${LOGO_GOOGLE}</span>`, t('Cuenta de Google'), vias.has('google'))}
        ${vias.has('apple') ? metodo(`<span class="logo-via">${LOGO_APPLE}</span>`, t('Cuenta de Apple'), true) : ''}
        ${vias.has('phone') ? metodo(ic('smartphone'), t('Teléfono'), true) : ''}
      </div>
      <p class="muted">${esc(t('Con el mismo correo entras siempre a la misma cuenta, da igual por dónde. Tener contraseña además de Google evita quedarte fuera si pierdes el acceso a una.'))}</p>
      <p><a class="pill" href="/cuenta/nueva-clave?siguiente=ajustes">${ic('key')} ${esc(t(tieneClave ? 'Cambiar la contraseña' : 'Crear una contraseña'))}</a></p>
    </section>

    <section class="bloque" id="sec-privacidad">
      <h2>${esc(t('Privacidad y datos'))}</h2>
      <p class="muted">${esc(t('Qué has consentido y cuándo. Puedes retirar cada permiso por separado y descargar todo lo que guardamos de ti.'))}</p>
      <!-- Lo que se mira o se hace en otro sitio: Tus datos (su pantalla), la
           ubicación (hoja), las personas bloqueadas (su pantalla), los planes
           con amigos (hoja) y los términos (hoja). -->
      <div class="lista" id="privacidad-filas">
        ${fila({ href: '/cuenta/tus-datos', icono: 'privacy_tip', titulo: t('Tus datos'), detalle: t('Qué guardamos, descargarlo y borrar tus historiales'), id: 'fila-tus-datos' })}
        ${filaBoton({ id: 'fila-ubicacion', icono: ic('my_location'), titulo: t('Ubicación'), detalle: lineaUbicacion(), idDetalle: 'ubicacion-linea' })}
        <a class="fila" href="/cuenta/ajustes/bloqueadas" id="fila-bloqueadas">${ic('block')}
          <span class="fila-t"><b>${esc(t('Personas bloqueadas'))}</b><small id="bloqueadas-linea">${esc(t('Un momento…'))}</small></span>${ic('chevron_right')}</a>
        ${fila({ href: '/cuenta/denuncias', icono: 'description', titulo: t('Tus denuncias'), detalle: t('Lo que has denunciado y cómo va'), id: 'fila-denuncias' })}
        ${filaBoton({ id: 'fila-planes', icono: ic('group'), titulo: t('Planes con amigos'), detalle: lineaPlanes(), idDetalle: 'planes-linea' })}
        ${filaBoton({ id: 'fila-terminos', icono: ic('gavel'), titulo: t('Términos y privacidad'), detalle: lineaTerminos })}
        ${filaBoton({ id: 'fila-historial', icono: ic('privacy_tip'), titulo: t('Historial de permisos'), detalle: t('Lo que has dado o quitado, cuándo y desde dónde.') })}
      </div>
      <!-- Los permisos, cada uno con su interruptor. -->
      <div class="lista" id="permisos-filas">
        ${filaInterruptor({ id: 'marketing', icono: ic('mail'), titulo: t(cons?.marketing_push_consent == null ? 'Comunicaciones comerciales' : 'Novedades por correo'), encendido: cons?.marketing_consent, detalle: desde(cons?.marketing_consent, cons?.marketing_consent_at, 'No recibes novedades de Klendar por correo') })}
        ${cons?.marketing_push_consent != null ? filaInterruptor({ id: 'novedades-push', icono: ic('notifications'), titulo: t('Novedades con una notificación'), encendido: cons.marketing_push_consent === true, detalle: desde(cons.marketing_push_consent, cons.marketing_push_consent_at, 'No recibes novedades de Klendar con una notificación en la app') }) : ''}
        ${cons && 'hide_from_regulars' in cons ? filaInterruptor({ id: 'habituales', icono: ic('visibility_off'), titulo: t('No aparecer en las listas de habituales'), encendido: cons.hide_from_regulars === true, detalle: t(cons.hide_from_regulars ? 'No sales en la lista de habituales de ningún negocio' : 'Los negocios a los que más vas pueden verte entre sus 10 habituales del mes, para darte las gracias') }) : ''}
        ${filaInterruptor({ id: 'estadisticas', icono: ic('smartphone'), titulo: t('¿Nos ayudas a mejorar Klendar? Estadísticas de uso e informes de errores'), encendido: cons?.analytics_consent, detalle: desde(cons?.analytics_consent, cons?.analytics_consent_at, 'No mandamos estadísticas de uso ni informes de errores') })}
        ${filaIa('', 'permiso-ia', 'rule', 'Revisar con IA lo que publico', 'Lo analiza Claude, de Anthropic (EE. UU. y otros países). Sin esto, tus fotos pueden tardar más en publicarse.')}
        ${filaIa('-foto', 'permiso-ia-foto', 'visibility', 'Leer mis fotos con IA', 'Para rellenar publicaciones y la carta desde una foto. Las fotos van a Claude (Anthropic, EE. UU. y otros países) y no se guardan en Klendar.')}
        ${filaIa('-enlace', 'permiso-ia-enlace', 'link', 'Leer mis enlaces y textos con IA', 'Para rellenar publicaciones desde un enlace o un texto pegado. Van a Claude (Anthropic, EE. UU. y otros países) y no se guardan en Klendar.')}
        ${filaIa('-asistente', 'permiso-ia-asistente', 'help_outline', 'Asistente de ayuda con IA', 'Tus preguntas van a Claude (Anthropic, EE. UU. y otros países) y no se guardan en Klendar. Sin esto, tienes la Ayuda y el correo.')}
        ${filaIa('-sugiere', 'permiso-ia-sugiere', 'lightbulb', 'Proponer categoría y etiquetas con IA', 'Al crear una publicación, el título y la descripción van a Claude (Anthropic, EE. UU. y otros países) y no se guardan en Klendar.')}
        ${filaIa('-ideas', 'permiso-ia-ideas', 'storefront', 'Preparar ideas para mi negocio con IA', 'Una vez por semana, datos de tu negocio, sin nombre ni clientes, van a Claude (Anthropic, EE. UU. y otros países).')}
        ${filaIa('-resp', 'permiso-ia-resp', 'description', 'Proponer respuestas a reseñas con IA', 'El texto de la reseña, sin nombre, va a Claude (Anthropic, EE. UU. y otros países) y no se guarda en Klendar.')}
        ${filaIa('-resena', 'opone-ia-resena', 'visibility_off', 'Que mis reseñas no pasen por una IA', 'El negocio puede pedir a una IA (Claude, de Anthropic, EE. UU. y otros países) un borrador para contestarte. Se envía el texto de tu reseña, sin tu nombre. Actívalo si prefieres que no.')}
      </div>
      <p class="muted">${esc(t('Si no usas Klendar en 24 meses, te avisamos por correo; si sigues sin entrar, la cuenta se borra a los 36 meses. Basta con entrar una vez para conservarla.'))}</p>
    </section>

    <section class="bloque" id="sec-cuenta">
      <h2>${esc(t('Sesión y cuenta'))}</h2>
      <div class="lista">
        <span id="fila-huellas-hueco"></span>
        ${filaBoton({ id: 'salir-todo', icono: ic('logout'), titulo: t('Cerrar sesión en todos los dispositivos'), detalle: t('Si entraste desde un móvil o un ordenador que no es tuyo, esto cierra la sesión también allí.'), flecha: false })}
        ${filaBoton({ id: 'borrar', icono: ic('person_remove'), titulo: t('Eliminar mi cuenta'), detalle: t('Se borran tus datos, tus favoritos, tus planes y tus canjes, salvo lo que la ley nos obliga a guardar (te lo contamos en klendar.app/eliminar-cuenta). Si eres propietario de un negocio, antes tendrás que darlo de baja o traspasarlo. No se puede deshacer.'), flecha: false, clase: 'peligro-t' })}
      </div>
    </section>`);

  // Correo: con qué entras, «Cambiar correo» y el aviso si rebota (correo.js).
  correoSeccion($('#correo-cuenta'));

  // El idioma: una hoja con los idiomas (como la app); se guarda al elegirlo
  // (antes, un desplegable). Si cambia el de la página, se vuelve a cargar.
  $('#fila-idioma').addEventListener('click', (ev) => {
    const fila1 = ev.currentTarget;
    const opcion = (l) => `<button type="button" class="fila fila-btn" data-idioma-elige="${l}"${l ? ` lang="${l}" translate="no"` : ''}${l === estado.idioma ? ' aria-current="true"' : ''}>
        <span class="fila-t"><b>${esc(nombreIdioma(l))}</b></span>${l === estado.idioma ? `<span class="estado">${esc(t('Elegido'))}</span>` : ''}</button>`;
    abreHojaAjuste({
      clase: 'hoja-idioma',
      titulo: t('Idioma'),
      desde: fila1,
      cuerpo: `<p class="muted">${esc(t('De la web, la app y las notificaciones y correos que te enviamos'))}</p>
        <div class="lista" role="group" aria-label="${esc(t('Idioma'))}">${['', ...KL_IDIOMAS].map(opcion).join('')}</div>`,
      alAbrir: (d) => {
        d.querySelectorAll('[data-idioma-elige]').forEach((b) => b.addEventListener('click', () => ocupado(b, async () => {
          const idioma = b.dataset.idiomaElige || null;
          // «El del navegador»: en la cuenta, el que se ve sin elegir nada
          // (como la app con «Sistema», A-39); antes quedaba vacío y las
          // notificaciones y los correos llegaban en español.
          let guardar = idioma;
          if (!idioma) {
            try { localStorage.removeItem('klendar_lang'); } catch { /* sin permisos */ }
            guardar = klIdiomaElegido() || LANG;
          }
          await tabla(sb.from('profiles').update({ locale: guardar }).eq('id', YO.id));
          // El idioma viaja también en la cuenta: los correos lo leen de ahí.
          const { error: eCuenta } = await sb.auth.updateUser({ data: { locale: guardar } });
          if (eCuenta) throw new Error(errAuth(eCuenta));
          try {
            if (idioma) {
              localStorage.setItem('klendar_lang', idioma);
              localStorage.removeItem('klendar_lang_auto');
            } else {
              localStorage.removeItem('klendar_lang');
              localStorage.setItem('klendar_lang_auto', '1');
            }
          } catch { /* sin permisos */ }
          estado.idioma = idioma || '';
          const linea = $('#idioma-linea');
          if (linea) linea.textContent = nombreIdioma(estado.idioma);
          toast(t('Guardado'));
          d.close();
          const ahora = idioma || klIdiomaElegido();
          if (ahora !== LANG) location.reload();
        })));
      },
    });
  });
  atiendeVistos();
  // «Traducir…»: se guarda al cambiarlo, como en la app.
  $('#traducir').addEventListener('change', async (ev) => {
    const caja = ev.currentTarget;
    caja.disabled = true;
    try {
      await llamar('set_translate_content', { p_value: caja.checked });
      guardaTraduccionLocal(caja.checked);
      toast(t('Guardado'));
    } catch (e) { caja.checked = !caja.checked; toast(e.message, true); } finally { caja.disabled = false; }
  });

  // Privacidad
  // Personas bloqueadas: cuántas, en su fila (la lista, en su pantalla).
  llamar('my_blocks', {}).then((r) => {
    const linea = $('#bloqueadas-linea');
    if (linea) linea.textContent = textoBloqueadas((r?.blocks || []).length + (r?.anonymous || []).length);
  }).catch(() => { const linea = $('#bloqueadas-linea'); if (linea) linea.hidden = true; });
  // Desde «Tus datos»: los permisos o «Eliminar mi cuenta», a la vista.
  if (sub === 'privacidad' || sub === 'cuenta') $(`#sec-${sub}`)?.scrollIntoView({ block: 'start' });

  // Ubicación: una hoja con qué guardamos y, si hay posición, «Dejar de compartir».
  $('#fila-ubicacion').addEventListener('click', (ev) => {
    abreHojaAjuste({
      clase: 'hoja-ubicacion',
      titulo: t('Ubicación'),
      desde: ev.currentTarget,
      cuerpo: `<p class="muted">${esc(t('Tu ubicación, solo si nos das permiso: para lo cercano, tus avisos «Donde esté», el sello por visita y la ruta a pie.'))}</p>
        <p class="hoja-estado" id="ubicacion-estado"><b>${esc(lineaUbicacion())}</b></p>
        ${estado.ubicacion ? `<p class="acciones"><button type="button" class="pill" id="sin-ubicacion">${esc(t('Dejar de compartir'))}</button></p>` : ''}`,
      alAbrir: (d) => {
        d.querySelector('#sin-ubicacion')?.addEventListener('click', async (e) => {
          const boton = e.currentTarget;
          if (!(await confirma({
            titulo: t('Dejar de compartir'),
            texto: t('Borramos tu última posición y desactivamos «Ofertas cerca de ti». Tus avisos «Donde esté» quedan en pausa hasta que vuelvas a compartir.'),
            aceptar: t('Dejar de compartir'),
          }))) return;
          ocupado(boton, async () => {
            await llamar('revoke_location_consent', {});
            toast(t('Ya no guardamos tu posición'));
            estado.ubicacion = null;
            // La base apaga también «Cerca de ti» (Ajustes → Notificaciones).
            const est = d.querySelector('#ubicacion-estado');
            if (est) est.innerHTML = `<b>${esc(lineaUbicacion())}</b>`;
            boton.closest('.acciones')?.remove();
            const linea = $('#ubicacion-linea');
            if (linea) linea.textContent = lineaUbicacion();
          });
        });
      },
    });
  });

  // Planes con amigos: una hoja con un solo interruptor (EIPD PA-17, Iván
  // 9-12; antes eran dos). «Que mis amigos vean mis planes» apagado: no sales
  // en el «quién va» de nadie (ni por «Voy» ni por una plaza o un código) ni
  // se ve a cuántos planes habéis ido juntos. El mismo, en Amigos.
  $('#fila-planes').addEventListener('click', (ev) => {
    abreHojaAjuste({
      clase: 'hoja-planes',
      titulo: t('Planes con amigos'),
      desde: ev.currentTarget,
      cuerpo: `<div class="lista">
          ${filaInterruptor({ id: 'compartir-planes', icono: ic('group'), titulo: t('Que mis amigos vean mis planes'), encendido: estado.comparte, detalle: textoComparte(estado.comparte), idLinea: 'compartir-planes-texto' })}
        </div>`,
      alAbrir: (d) => {
        const caja1 = d.querySelector('#compartir-planes');
        caja1.addEventListener('change', async () => {
          caja1.disabled = true;
          try {
            await guardaCompartirPlanes(caja1.checked);
            estado.comparte = caja1.checked;
            d.querySelector('#compartir-planes-texto').textContent = textoComparte(estado.comparte);
            const linea = $('#planes-linea');
            if (linea) linea.textContent = lineaPlanes();
          } catch (e) { caja1.checked = !caja1.checked; toast(e.message, true); } finally { caja1.disabled = false; }
        });
      },
    });
  });

  // Términos y privacidad: cuándo los aceptaste y los tres textos que se
  // aceptan, como en la app.
  $('#fila-terminos').addEventListener('click', (ev) => {
    abreHojaAjuste({
      clase: 'hoja-terminos',
      titulo: t('Términos y privacidad'),
      desde: ev.currentTarget,
      cuerpo: `<p class="hoja-estado"><b>${esc(lineaTerminos)}</b></p>
        <div class="lista">
          ${fila({ href: I18N.web('/terminos', '/en/terms'), icono: 'description', titulo: t('Términos de uso'), fuera: true })}
          ${fila({ href: I18N.web('/privacidad', '/en/privacy'), icono: 'privacy_tip', titulo: t('Política de privacidad'), fuera: true })}
          ${fila({ href: I18N.web('/normas', '/en/community-guidelines'), icono: 'rule', titulo: t('Normas de la comunidad'), fuera: true })}
        </div>${notaLegal()}`,
      alAbrir: (d) => { d.querySelectorAll('a').forEach((a) => { a.addEventListener('click', () => d.close()); }); },
    });
  });

  $('#marketing').addEventListener('change', async (ev) => {
    const caja = ev.currentTarget;
    try {
      await llamar('set_marketing_consent', { p_value: caja.checked });
      toast(caja.checked ? t('Te mandaremos novedades de vez en cuando') : t('No te mandaremos más novedades'));
      const texto = caja.closest('label')?.querySelector('small');
      if (texto) texto.textContent = caja.checked ? `${t('Desde el')} ${dia(new Date().toISOString())}` : t('No recibes novedades de Klendar por correo');
    } catch (e) { caja.checked = !caja.checked; toast(e.message, true); }
  });
  // «Novedades» con una notificación en la app (R2, P-14), aparte del correo:
  // solo si `my_consents` la trae (news_push encendido o ya dada). Como en la app.
  $('#novedades-push')?.addEventListener('change', async (ev) => {
    const caja = ev.currentTarget;
    try {
      await llamar('set_marketing_push_consent', { p_value: caja.checked });
      toast(caja.checked ? t('Te mandaremos novedades de vez en cuando') : t('No te mandaremos más novedades'));
      const texto = caja.closest('label')?.querySelector('small');
      if (texto) texto.textContent = caja.checked ? `${t('Desde el')} ${dia(new Date().toISOString())}` : t('No recibes novedades de Klendar con una notificación en la app');
    } catch (e) { caja.checked = !caja.checked; toast(e.message, true); }
  });
  // «No aparecer en las listas de habituales» (EIPD PA-28): solo con la
  // migración 20261299000020 de la app (sin ella, `my_consents` no la trae y
  // la fila no sale). Como en la app.
  $('#habituales')?.addEventListener('change', async (ev) => {
    const caja = ev.currentTarget;
    try {
      await llamar('set_hide_from_regulars', { p_value: caja.checked });
      const texto = caja.closest('label')?.querySelector('small');
      if (texto) texto.textContent = t(caja.checked ? 'No sales en la lista de habituales de ningún negocio' : 'Los negocios a los que más vas pueden verte entre sus 10 habituales del mes, para darte las gracias');
    } catch (e) { caja.checked = !caja.checked; toast(e.message, true); }
  });
  // Lo que manda la app a Firebase (la web no usa estadísticas que necesiten
  // permiso): aquí se da o se quita igual que en la app, y la app lo recoge
  // la próxima vez que se abra.
  $('#estadisticas').addEventListener('change', async (ev) => {
    const caja = ev.currentTarget;
    try {
      await llamar('set_analytics_consent', { p_value: caja.checked });
      toast(caja.checked ? t('Gracias: nos ayudas a mejorar Klendar') : t('La app ya no mandará estadísticas de uso'));
      const texto = caja.closest('label')?.querySelector('small');
      if (texto) texto.textContent = caja.checked ? `${t('Desde el')} ${dia(new Date().toISOString())}` : t('No mandamos estadísticas de uso ni informes de errores');
    } catch (e) { caja.checked = !caja.checked; toast(e.message, true); }
  });
  /** Enseña la fila de un permiso de IA (`sufijo`: '', '-foto'…) con su
   * interruptor `id` en `valor`, y guarda cada cambio con `guarda`. */
  const permisoIa = (sufijo, id, valor, guarda) => {
    const filaIa1 = $(`#dt-ia${sufijo}`);
    const caja = $(id);
    if (!filaIa1 || !caja) return;
    filaIa1.hidden = false;
    $(`#dd-ia${sufijo}`).hidden = false;
    caja.checked = valor === true;
    caja.addEventListener('change', async () => {
      try { await guarda(caja.checked); } catch (e) { caja.checked = !caja.checked; toast(e.message, true); }
    });
  };
  // El permiso para el moderador con IA: solo sale con el moderador encendido.
  llamar('ai_consent_status', {}).then((ia) => {
    if (!ia?.active) return;
    permisoIa('', '#permiso-ia', ia.granted, (v) => llamar('set_ai_consent', { p_granted: v }));
  }).catch(() => { /* si falla, no se ve */ });
  // El permiso de «Rellenar desde una foto»: solo sale si ya ha contestado alguna vez.
  llamar('photo_fill_status', { p_business: null }).then((ia) => {
    if (!ia?.asked) return;
    permisoIa('-foto', '#permiso-ia-foto', ia.consent, (v) => llamar('set_ai_consent', { p_granted: v, p_use: 'photo_fill' }));
  }).catch(() => { /* si falla, no se ve */ });
  // El permiso de «Rellenar desde un enlace o un texto»: igual, solo si ya ha contestado alguna vez.
  llamar('link_fill_status', { p_business: null }).then((ia) => {
    if (!ia?.asked) return;
    permisoIa('-enlace', '#permiso-ia-enlace', ia.consent, (v) => llamar('set_ai_consent', { p_granted: v, p_use: 'link_fill' }));
  }).catch(() => { /* si falla, no se ve */ });
  // El asistente de ayuda: el permiso, solo si ya ha contestado alguna vez (assets/asistente.js).
  llamar('assistant_status').then((st) => {
    if (!st?.asked) return;
    permisoIa('-asistente', '#permiso-ia-asistente', st.consent, (v) => llamar('set_ai_consent', { p_granted: v, p_use: 'help_assistant' }));
  }).catch(() => { /* si falla, no se ve */ });
  // Las ayudas de IA para negocios: cada permiso, solo si ya ha contestado alguna vez; y quien escribe
  // reseñas puede oponerse, con el aviso puesto o si ya lo hizo.
  Promise.all([llamar('ai_help_status', { p_business: null }), llamar('review_ai_notice')]).then(([ia, aviso]) => {
    if (!ia) return;
    const permiso = (use) => (v) => llamar('set_ai_consent', { p_granted: v, p_use: use });
    if (ia.suggest?.asked) permisoIa('-sugiere', '#permiso-ia-sugiere', ia.suggest.consent, permiso('suggest_category'));
    if (ia.ideas?.asked) permisoIa('-ideas', '#permiso-ia-ideas', ia.ideas.consent, permiso('business_ideas'));
    if (ia.replies?.asked) permisoIa('-resp', '#permiso-ia-resp', ia.replies.consent, permiso('review_replies'));
    if (aviso === true || ia.review_optout) permisoIa('-resena', '#opone-ia-resena', ia.review_optout, (v) => llamar('set_review_ai_optout', { p_out: v }));
  }).catch(() => { /* si falla, no se ve */ });

  // Sesión y cuenta
  $('#salir-todo').addEventListener('click', async (ev) => {
    const boton = ev.currentTarget;
    if (!(await confirma({
      titulo: t('¿Cerrar sesión en todos los dispositivos?'),
      texto: t('Tendrás que volver a entrar en cada uno, incluido este.'),
      aceptar: t('Cerrar todas'),
    }))) return;
    ocupado(boton, async () => {
      // También los móviles que entraban con huella (A-13): sin esto, seguían
      // pudiendo entrar. Sin la migración de P02 o sin red, como antes.
      await llamar('revoke_other_device_logins', { p_keep_hash: null }).catch(() => {});
      // Primero los demás: si no se puede (sin red), se dice y todo sigue
      // abierto, como la app. Con `global`, supabase-js cierra solo este
      // navegador, devuelve el error sin lanzarlo y aquí se decía que se
      // habían cerrado todos.
      const { error } = await sb.auth.signOut({ scope: 'others' });
      if (error) throw new Error(errAuth(error));
      await sb.auth.signOut({ scope: 'local' }).catch(() => {});
      toast(t('Has cerrado sesión en todos los dispositivos'));
      vuelve('');
    });
  });
  filaHuellas();
  $('#fila-historial').addEventListener('click', (ev) => hojaHistorial(ev.currentTarget));
  $('#borrar').addEventListener('click', (ev) => eliminarMiCuenta(ev.currentTarget));
};

/** «Tu cuenta se ha eliminado». */
function pintaCuentaEliminada() {
  CONSENTIMIENTO = { ...SIN_PASOS };
  pinta(`<div class="ticket"><p class="hecho-ic" aria-hidden="true">${MARCA_HECHO}</p>
    <h1>${esc(t('Tu cuenta se ha eliminado'))}</h1>
    <p class="muted">${esc(t('Gracias por haber usado Klendar. Si algún día vuelves, aquí estaremos.'))}</p>
    <p><a class="pill accent" href="${pre || '/'}">${esc(t('Ir al inicio'))}</a></p></div>`);
  I18N.translate(view);
}

/** Sin respuesta de `delete_my_account` (se cortó la red, P04 · A-35): ¿ya
 * no existe la cuenta? Solo `true` si el servidor lo dice; sin red se
 * reintenta un par de veces y, si sigue sin saberse, `false` (mejor un error
 * de más que dar por borrada una cuenta que no lo está). Como la app
 * (`accountGone`). */
async function cuentaYaBorrada() {
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((r) => { setTimeout(r, 1500 * i); });
    try {
      const { data, error } = await sb.auth.getUser();
      if (!error) return !data?.user;
      if (error.code === 'user_not_found' || /does not exist|not found/i.test(error.message || '')) return true;
      if (error.status && error.status < 500) return false;
    } catch { /* sin red: otra vez */ }
  }
  return false;
}

/** «Eliminar mi cuenta»: el mismo flujo desde Ajustes y desde «Hemos
 * actualizado los términos» (P04 · A-35), como la app. `puerta`: viene de
 * «Un último paso» (términos sin aceptar). */
async function eliminarMiCuenta(boton, { puerta = false } = {}) {
  // Dueño de un negocio: antes se borraba en cascada sin avisar a nadie. La
  // base no lo deja (`owns_business`); aquí se explica antes de «Confirma que
  // eres tú» y se lleva a «Dar de baja el negocio» (el panel deja entrar ahí
  // aunque falte aceptar los términos nuevos). Con varios negocios, desde
  // Ajustes, al panel para elegir cuál (como «Todos mis negocios» de la app);
  // desde la puerta de los términos el panel solo abre «Dar de baja el
  // negocio» (SOLO_BAJA): el primero, y el selector de local cambia de uno a
  // otro sin salir de ahí (la app, igual: `aboveRouter`).
  const propios = ((await llamar('my_businesses', {}).catch(() => [])) || []).filter((b) => b.role === 'owner');
  if (propios.length) {
    let nombres = propios.map((b) => b.name).join(', ');
    try { nombres = new Intl.ListFormat(LOC, { type: 'conjunction' }).format(propios.map((b) => b.name)); } catch { /* como antes */ }
    if (await confirma({
      titulo: t('Primero, tu negocio'),
      texto: t('Eres propietario de {nombres}. Antes de eliminar tu cuenta, da de baja el negocio o traspásalo a alguien de tu equipo, en «Dar de baja el negocio» del panel.').replace('{nombres}', nombres),
      aceptar: t('Ir a mi negocio'),
    })) location.href = propios.length === 1 || puerta ? `/panel/baja?biz=${propios[0].id}` : '/panel';
    return;
  }
  // Lo que sigue vivo y se pierde (reservas, códigos, premios, sellos,
  // encargos, entradas…): se dice antes. Al eliminar, la base anula lo vivo
  // y avisa a quien toca (correo.js).
  const [vivo, deja] = await Promise.all([cuentaVivaLineas(), cuentaDejaTexto()]);
  if (!(await confirma({
    ...(vivo.length ? { lista: [`${t('Ahora mismo tienes')}:`, ...vivo] } : {}),
    pie: [vivo.length ? pieVivo(vivo) : '', deja].filter(Boolean).join(' '),
    titulo: t('¿Eliminar tu cuenta?'),
    texto: t('Se borran tus datos, tus favoritos, tus planes y tus canjes, salvo lo que la ley nos obliga a guardar (te lo contamos en klendar.app/eliminar-cuenta). Si eres propietario de un negocio, antes tendrás que darlo de baja o traspasarlo. No se puede deshacer.'),
    aceptar: t('Eliminar'),
    peligro: true,
  }))) return;
  // La base no elimina sin «Confirma que eres tú» reciente.
  const id = await confirmaIdentidad();
  if (!id) return;
  await id.cerrar();
  ocupado(boton, async () => {
    try {
      await llamar('delete_my_account', {});
    } catch (e) {
      if (!(await cuentaYaBorrada())) throw e;
    }
    await saleSinPintar();
    pintaCuentaEliminada();
  });
}

// Las capturas de «Sugerencias y mejoras» están en un Storage privado:
// export_my_data da sus rutas (`media`) y aquí se piden enlaces firmados de
// 24 horas (`media_links`, en el mismo orden; la RLS deja leer lo propio),
// como en la app. Si no se pueden pedir, el archivo sale igual. (Antes vivía
// dentro de Ajustes y «Descargar mis datos», en «Tus datos», no la veía.)
async function enlacesDeCapturas(datos) {
  const rutas = (datos?.feedback || []).flatMap((f) => (Array.isArray(f.media) ? f.media : []));
  if (!rutas.length) return;
  try {
    const { data, error } = await sb.storage.from('feedback-media').createSignedUrls(rutas, 86400);
    if (error || !data) return;
    const enlaces = new Map(data.filter((d) => d.signedUrl && !d.error).map((d) => [d.path, d.signedUrl]));
    if (!enlaces.size) return;
    for (const f of datos.feedback) {
      if (Array.isArray(f.media) && f.media.length) f.media_links = f.media.map((r) => enlaces.get(r)).filter(Boolean);
    }
    datos.feedback_media_links_expire_at = new Date(Date.now() + 86400e3).toISOString();
  } catch { /* sin red: los datos salen igual, con las rutas */ }
}

// «Ya tengo entrada» (revisión del 10-12, punto 20): las fotos y los PDF de
// tus entradas, también con un enlace firmado de 24 horas (`file_link`) junto
// a su ruta (`file`), como en la app. Sin red, el archivo sale con las rutas.
async function enlacesDeEntradas(datos) {
  const filas = (Array.isArray(datos?.external_tickets) ? datos.external_tickets : []).filter((x) => x && x.file);
  if (!filas.length) return;
  try {
    const { data, error } = await sb.storage.from('external-tickets').createSignedUrls(filas.map((x) => x.file), 86400);
    if (error || !data) return;
    const enlaces = new Map(data.filter((d) => d.signedUrl && !d.error).map((d) => [d.path, d.signedUrl]));
    for (const x of filas) if (enlaces.get(x.file)) x.file_link = enlaces.get(x.file);
    if (enlaces.size) datos.external_tickets_links_expire_at = new Date(Date.now() + 86400e3).toISOString();
  } catch { /* sin red: los datos salen igual, con las rutas */ }
}

// Lo tuyo retenido por la moderación (P04 · A-37): fotos y vídeos que esperan
// revisión en el Storage privado `media-held`, con un enlace firmado de 24
// horas (`file_link`). Sin red o sin la migración (no hay `media_held`), igual.
async function enlacesDeRetenidos(datos) {
  const filas = (Array.isArray(datos?.media_held) ? datos.media_held : []).filter((x) => x && x.file);
  if (!filas.length) return;
  try {
    const { data, error } = await sb.storage.from('media-held').createSignedUrls(filas.map((x) => x.file), 86400);
    if (error || !data) return;
    const enlaces = new Map(data.filter((d) => d.signedUrl && !d.error).map((d) => [d.path, d.signedUrl]));
    for (const x of filas) if (enlaces.get(x.file)) x.file_link = enlaces.get(x.file);
    if (enlaces.size) datos.media_held_links_expire_at = new Date(Date.now() + 86400e3).toISOString();
  } catch { /* sin red: los datos salen igual, con las rutas */ }
}

/** «Descargar mis datos»: el JSON de `export_my_data` (en «Tus datos»). */
async function descargaMisDatos() {
  const datos = await llamar('export_my_data', {});
  await Promise.all([enlacesDeCapturas(datos), enlacesDeEntradas(datos), enlacesDeRetenidos(datos)]);
  const blob = new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  // El día de Madrid (en UTC, entre las 0 y las 2 aún sería ayer).
  // El nombre, en los 8 idiomas (como el de la app: `exportText`, §4zzz-ayuda8).
  const nombre = {
    es: 'mis-datos', en: 'my-data', ca: 'les-meves-dades', gl: 'os-meus-datos',
    eu: 'nire-datuak', fr: 'mes-donnees', de: 'meine-daten', it: 'i-miei-dati',
  }[LANG] || 'mis-datos';
  a.download = `klendar-${nombre}-${new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date())}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ── Tus datos ────────────────────────────────────────────────────────────
// Como `MyDataScreen` de la app: en una pantalla y en lenguaje sencillo, qué
// guardamos de ti (resumen de la Política de privacidad, que es la que
// manda) y los accesos a descargarlo, a borrar cada historial, a los permisos
// y a eliminar la cuenta. No repite nada: cada fila lleva a donde ya se hace.
// Sin sesión, solo lo de este navegador.
const leeLocal = (clave) => { try { return localStorage.getItem(clave); } catch { return null; } };
const ponLocal = (clave, valor) => {
  try { if (valor == null) localStorage.removeItem(clave); else localStorage.setItem(clave, valor); } catch { /* sin permisos */ }
};
const busquedasGuardadas = () => {
  try { const l = JSON.parse(leeLocal('klendar.busquedas') || '[]'); return Array.isArray(l) ? l : []; } catch { return []; }
};
const vistosGuardados = () => {
  const v = leeLocal('klendar.vistos');
  if (!v || v === 'off') return 0;
  try { const o = JSON.parse(v); return o && typeof o === 'object' ? Object.keys(o).length : 0; } catch { return 0; }
};
RUTAS['tus-datos'] = async () => {
  const conVistos = await vistosEnMarcha();
  const sorteos = YO && typeof sorteosEnCuenta === 'function' ? await sorteosEnCuenta().catch(() => false) : false;
  const nBusq = busquedasGuardadas().length;
  const nVistos = vistosGuardados();
  // «Teléfono de contacto» (como la app): con `app_config.contact_details`;
  // apagado, solo si ya había uno, para verlo y borrarlo.
  const tel = YO && typeof miContacto === 'function' ? await miContacto() : { enabled: false, phone: null };
  const conTel = tel.enabled || !!tel.phone;
  const punto = (icono, texto) => `<li>${ic(icono)}<span>${esc(texto)}</span></li>`;
  const filaBorrar = (id, icono, titulo, detalle, activa) => `<div class="fila">${ic(icono)}
        <span class="fila-t"><b>${esc(titulo)}</b><small>${esc(detalle)}</small></span>
        <button type="button" class="pill ghost" id="${id}"${activa ? '' : ' disabled'}>${esc(t('Borrar'))}</button></div>`;
  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
    <h1>${esc(t('Tus datos'))}</h1>
    <h2 class="seccion-t">${esc(t('Qué guardamos de ti'))}</h2>
    <div class="lista">
      <ul class="tus-datos-puntos">
        ${punto('person', t('Tu cuenta: correo, nombre, fecha de nacimiento, idioma y, si la pones, tu foto.'))}
        ${punto('local_activity', t('Lo que haces en Klendar: favoritos, planes, códigos y reservas, bonos, sellos, reseñas, sorteos y notificaciones. Se guarda mientras tengas la cuenta, salvo lo que tiene su propio plazo (por ejemplo, las notificaciones, 90 días).'))}
        ${punto('my_location', t('Tu ubicación, solo si nos das permiso: para lo cercano, tus avisos «Donde esté», el sello por visita y la ruta a pie.'))}
        ${punto('smartphone', t('Solo en este navegador, sin mandárnoslo: tus últimas búsquedas y lo que ya has visto en Descubre.'))}
        ${punto('visibility_off', t('Quitar algo de tus listas solo lo esconde para ti: sigue guardado como dice la Política de privacidad.'))}
      </ul>
      ${fila({ href: I18N.web('/privacidad', '/en/privacy'), icono: 'privacy_tip', titulo: t('Todo el detalle, en la Política de privacidad'), fuera: true })}
    </div>
    ${YO ? `<div class="lista" style="margin-top:12px">
      <button type="button" class="fila fila-btn" id="td-descargar">${ic('download')}
        <span class="fila-t"><b>${esc(t('Descargar mis datos'))}</b><small>${esc(t('Un archivo JSON con todo lo que Klendar guarda de ti (derecho de acceso y portabilidad).'))}</small></span>${ic('chevron_right')}</button>
    </div>` : ''}
    ${conTel ? `<h2 class="seccion-t">${esc(t('Teléfono de contacto'))}</h2>
    <form class="lista formu td-tel" id="td-tel" novalidate>
      <label>${esc(t('Teléfono de contacto'))}
        <input name="telefono" type="tel" inputmode="tel" autocomplete="tel" maxlength="24" placeholder="+34 600 000 000"
          value="${esc(tel.phone || '')}"${tel.enabled ? '' : ' readonly aria-readonly="true"'}></label>
      <p class="err" id="td-tel-err" role="alert"></p>
      <p class="muted">${esc(t('Solo lo ve el negocio donde tienes una reserva, en la lista o en la cola, y solo para avisarte de eso. Puedes borrarlo cuando quieras.'))}</p>
      <p class="acciones">
        ${tel.phone ? `<button type="button" class="pill ghost" id="td-tel-borrar">${esc(t('Borrar'))}</button>` : ''}
        ${tel.enabled ? `<button class="pill" id="td-tel-guardar">${esc(t('Guardar'))}</button>` : ''}
      </p>
    </form>` : ''}
    <h2 class="seccion-t">${esc(t('Tus historiales'))}</h2>
    <div class="lista">
      ${filaBorrar('td-busquedas', 'smartphone', t('Lo que buscaste'),
    nBusq === 1 ? t('1 búsqueda · solo en este navegador') : nBusq ? t('{n} búsquedas · solo en este navegador').replace('{n}', nBusq) : t('Ninguna · solo en este navegador'), nBusq > 0)}
      ${conVistos ? filaBorrar('td-vistos', 'visibility', t('Lo que has visto en Descubre'), t('Solo en este navegador.'), nVistos > 0) : ''}
      ${YO ? `${fila({ href: '/cuenta/codigos', icono: 'qr_code_2', titulo: t('Tus códigos'), detalle: t('Quita los usados y los caducados') })}
      ${fila({ href: '/cuenta/tarjetas', icono: 'local_activity', titulo: t('Tarjetas y bonos'), detalle: t('Quita los bonos gastados y los caducados') })}
      ${sorteos ? fila({ href: '/cuenta/sorteos', icono: 'redeem', titulo: t('En los que participas'), detalle: t('Quita los sorteos terminados') }) : ''}
      ${fila({ href: '/cuenta/notificaciones', icono: 'notifications', titulo: t('Notificaciones'), detalle: t('Borra una o todas') })}
      ${fila({ href: '/cuenta/alertas', icono: 'add_alert', titulo: t('Avísame si…'), detalle: t('Borra una o todas') })}
      ${fila({ href: '/cuenta/pedidos', icono: 'storefront', titulo: t('Lo que has pedido'), detalle: t('Borra una o todas') })}` : ''}
    </div>
    <h2 class="seccion-t">${esc(t('Permisos y consentimientos'))}</h2>
    <div class="lista">
      ${fila({ href: YO ? '/cuenta/ajustes/privacidad' : '/cuenta/ajustes/lo-que-ves', icono: 'rule', titulo: t('Permisos y consentimientos'), detalle: t('Lo que has aceptado, retirarlo y tu ubicación') })}
      ${YO ? fila({ href: '/cuenta/ajustes/cuenta', icono: 'person_remove', titulo: t('Eliminar mi cuenta'), detalle: t('Se borran tus datos, tus favoritos, tus planes y tus canjes, salvo lo que la ley nos obliga a guardar (te lo contamos en klendar.app/eliminar-cuenta). Si eres propietario de un negocio, antes tendrás que darlo de baja o traspasarlo. No se puede deshacer.') }) : ''}
    </div>`);
  $('#td-descargar')?.addEventListener('click', (ev) => ocupado(ev.currentTarget, descargaMisDatos));
  // El teléfono: se guarda o se borra (borrarlo siempre se puede).
  const ftel = $('#td-tel');
  const guardaTel = async (valor, boton) => ocupado(boton, async () => {
    const err = $('#td-tel-err');
    const limpio = KlContacto.limpio(valor);
    if (limpio && !KlContacto.valido(limpio)) {
      err.textContent = t('Escribe solo números, espacios y «+» (de 9 a 15 cifras).');
      return;
    }
    err.textContent = '';
    const r = await llamar('set_my_contact_phone', { p_phone: limpio || '' });
    toast(t(r && r.phone ? 'Teléfono guardado' : 'Teléfono borrado'));
    navegar();
  });
  ftel?.telefono.addEventListener('input', () => {
    const v = ftel.telefono.value.replace(/[^0-9 +]/g, '');
    if (v !== ftel.telefono.value) ftel.telefono.value = v;
  });
  ftel?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (tel.enabled) guardaTel(ftel.telefono.value, $('#td-tel-guardar'));
  });
  $('#td-tel-borrar')?.addEventListener('click', (ev) => guardaTel('', ev.currentTarget));
  // Lo de este navegador: tras confirmar y con «Deshacer» (como la app).
  const borraLocal = async (clave, { titulo, texto, hecho }) => {
    const antes = leeLocal(clave);
    if (!antes || antes === 'off') return;
    if (!(await confirma({ titulo, texto, aceptar: t('Borrar'), peligro: true }))) return;
    ponLocal(clave, null);
    navegar();
    toastDeshacer(hecho, () => { ponLocal(clave, antes); navegar(); });
  };
  $('#td-busquedas')?.addEventListener('click', () => borraLocal('klendar.busquedas', {
    titulo: t('¿Borrar lo que buscaste?'), texto: t('Solo en este navegador.'), hecho: t('Búsquedas borradas'),
  }));
  $('#td-vistos')?.addEventListener('click', () => borraLocal('klendar.vistos', {
    titulo: t('¿Olvidar lo que has visto?'),
    texto: t('Se borra de este navegador y todo vuelve a salir como nuevo en Descubre.'),
    hecho: t('Olvidado lo que has visto'),
  }));
};

// ── Editar perfil ────────────────────────────────────────────────────────
// Como «Editar perfil» de la app: foto, nombre y fecha de nacimiento, con
// «Guardar». El idioma y «Traducir…» van en Ajustes y se guardan solos.
RUTAS.perfil = async () => {
  if (!exigeSesion('perfil')) return;
  const p = (await tabla(sb.from('profiles').select('display_name, avatar_url, birth_date').eq('id', YO.id).maybeSingle())) || {};
  const inicial = (p.display_name || YO.email || '?').trim().charAt(0).toUpperCase();
  // La fecha de nacimiento, una vez puesta, no se cambia (como en la app):
  // se ve y se dice cómo pedir que la corrijan. Quien entró con Google o
  // Apple y no la tiene la pone aquí, una vez.
  const nacimiento = p.birth_date
    ? new Intl.DateTimeFormat(LOC, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(`${p.birth_date}T00:00:00Z`))
    : null;
  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
    <h1>${esc(t('Editar perfil'))}</h1>
    <form class="formu" id="f-perfil" novalidate>
      <div class="avatar-fila">
        <span id="avatarCaja">${fotoTocable(p.avatar_url, p.display_name || t('Usuario de Klendar'), `<span class="avatar" id="avatar">${p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="">` : esc(inicial)}</span>`)}</span>
        <label class="pill">${esc(t('Cambiar foto'))}<input type="file" name="foto" accept="image/*" hidden></label>
        ${p.avatar_url ? `<button type="button" class="pill" id="quitaFoto">${esc(t('Quitar foto'))}</button>` : ''}
      </div>
      <label>${esc(t('Nombre'))} <small>${esc(t('Cómo quieres que te vean en las reseñas'))}</small>
        <input name="nombre" maxlength="100" required value="${esc(p.display_name || '')}"></label>
      ${nacimiento
    ? `<label>${esc(t('Fecha de nacimiento'))} <small>${esc(t('Para cambiarla, escríbenos a info@klendar.app.'))}</small>
        <span class="candado"><input value="${esc(nacimiento)}" readonly aria-readonly="true"><span class="ms" aria-hidden="true">lock</span></span></label>`
    : `<label>${esc(t('Fecha de nacimiento'))} <small>${esc(t('Para comprobar tu edad y enseñarte lo adecuado a ella (y el regalo de cumpleaños de tus favoritos, si tienen). Revísala bien: una vez guardada, no se puede cambiar.'))}</small>
        ${campoNacimiento({ obligatorio: false })}</label>`}
      <p class="err" id="err-perfil" role="alert"></p>
      <button class="pill accent" id="g-perfil">${esc(t('Guardar'))}</button>
    </form>`);

  const fp = $('#f-perfil');
  activaNacimiento(fp.elements.birth);
  let foto = null;
  // R1 · A-177 · C128: «Quitar foto» (se borra al guardar, también el
  // fichero de avatars/<cuenta>/; si eso falla, ya no se ve en ningún sitio).
  let quitar = false;
  const quita = $('#quitaFoto');
  if (quita) {
    quita.onclick = () => {
      quitar = true;
      foto = null;
      fp.foto.value = '';
      $('#avatar').textContent = inicial;
      const grande = $('#avatarCaja .foto-persona');
      if (grande) delete grande.dataset.fotoGrande;
      quita.hidden = true;
    };
  }
  fp.foto.addEventListener('change', () => {
    foto = fp.foto.files[0] || null;
    if (!foto) return;
    quitar = false;
    const nueva = URL.createObjectURL(foto);
    $('#avatar').innerHTML = `<img src="${nueva}" alt="">`;
    // En grande, la que se ve (aún sin guardar).
    const grande = $('#avatarCaja .foto-persona');
    if (grande) grande.dataset.fotoGrande = nueva;
  });
  fp.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const nombre = fp.nombre.value.trim();
    const escrita = fp.birth?.value.trim() || '';
    if (!validaForm(fp, { nombre: VALIDA.nombre, ...(escrita ? { birth: VALIDA.nacimiento } : {}) })) return;
    const nac = escrita ? isoDeFecha(escrita) : '';
    $('#err-perfil').textContent = '';
    ocupado($('#g-perfil'), async () => {
      if (nac) await llamar('set_my_birth_date', { p_birth_date: nac });
      const avatar = foto ? await subeFoto('avatars', foto, KFotos.TAM.avatar) : undefined;
      const cambio = { display_name: nombre };
      if (avatar) cambio.avatar_url = avatar;
      else if (quitar) cambio.avatar_url = null;
      await tabla(sb.from('profiles').update(cambio).eq('id', YO.id));
      const { error: eCuenta } = await sb.auth.updateUser({ data: cambio });
      if (eCuenta) throw new Error(errAuth(eCuenta));
      if (quitar && !avatar) {
        try {
          const caja = sb.storage.from('business-images');
          const { data: suyas } = await caja.list(`avatars/${YO.id}`);
          if (suyas?.length) await caja.remove(suyas.map((f) => `avatars/${YO.id}/${f.name}`));
        } catch { /* ya no se ve; el fichero, la próxima vez */ }
      }
      quitar = false;
      foto = null;
      toast(t('Perfil guardado'));
      // Ya puesta, la fecha se vuelve a pintar de solo lectura.
      if (nac) RUTAS.perfil();
    });
  });
};

// ── Ajustes → Notificaciones ─────────────────────────────────────────────
/** Lo mismo y en el mismo orden que la app (Ajustes → Notificaciones): en el
 * móvil, de tus favoritos, de tus amigos, para ti, tu negocio (solo quien lo
 * lleva), por correo y cuándo. Una
 * línea por fila y cada cambio se guarda solo (como el resto de Ajustes). */
async function ajustesNotificaciones() {
  if (!exigeSesion('ajustes/notificaciones')) return;
  const [prefs, cons, cats, negocios, correoEnc] = await Promise.all([
    llamar('my_notification_preferences', {}),
    llamar('my_consents', {}).catch(() => null),
    categorias(),
    llamar('my_businesses', {}).catch(() => []),
    // R1 · A-91: «Encargos por correo» (base sin la migración 20261299802800: null, sin fila).
    llamar('my_preorder_email', {}).catch(() => null),
  ]);
  const sorteosOn = await sorteosEnCuenta();
  // Puntos (P09 · A-121): su fila, con el programa encendido y si la base ya
  // tiene `notify_points` (en prod sin la migración, no sale).
  const puntosFila = 'notify_points' in prefs && typeof puntosEncendidos === 'function'
    && await puntosEncendidos().catch(() => false);
  // El resumen del negocio solo le llega a quien lo lleva (dueño o encargado).
  const llevaNegocio = Array.isArray(negocios) && negocios.some((b) => ['owner', 'manager'].includes(b.role));
  // Los avisos del negocio (P14 · A-91): solo si la base ya los da (en prod
  // sin la migración, no salen). Los encargos, también a un empleado que los
  // reciba.
  const enNegocio = Array.isArray(negocios) && negocios.length > 0;
  const tieneAviso = (k) => k in prefs && prefs[k] != null;
  const encargosFila = tieneAviso('notify_preorders') && (llevaNegocio || enNegocio);
  const hora = (v) => (v ? String(v).slice(0, 5) : '');
  const sw = (nombre, titulo, encendido, detalle = '') => `
    <label class="fila fila-sw">
      <span class="fila-t"><b>${esc(t(titulo))}</b><small id="det-${nombre}"${detalle ? '' : ' hidden'}>${esc(detalle ? t(detalle) : '')}</small></span>
      <input type="checkbox" class="interruptor" role="switch" name="${nombre}"${encendido ? ' checked' : ''}>
    </label>`;
  const grupo = (titulo, filas) => `<h2 class="seccion-t">${esc(t(titulo))}</h2><div class="lista">${filas}</div>`;
  const dispositivos = cons?.push_devices || 0;
  const silencio = !!prefs.quiet_hours_start;
  const estadoMovil = (n) => (n
    ? `${t('Activadas')} · ${n} ${n === 1 ? t('dispositivo') : t('dispositivos')}`
    : t('Desactivadas: se activan desde la app'));

  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a> › <a href="/cuenta/ajustes">${esc(t('Ajustes'))}</a></p>
    <h1>${esc(t('Notificaciones'))}</h1>

    <div class="lista">
      <div class="fila fila-dato">
        <span class="fila-t"><b>${esc(t('En el móvil'))}</b><small id="push-estado">${esc(estadoMovil(dispositivos))}</small></span>
        ${dispositivos ? `<button type="button" class="pill" id="sin-push">${esc(t('Desactivar en todos'))}</button>` : ''}
      </div>
    </div>

    <form id="f-avisos" class="avisos" novalidate>
      ${'hide_lock_details' in prefs ? grupo('Pantalla de bloqueo', sw('bloqueo', 'Ocultar detalles en la pantalla de bloqueo', prefs.hide_lock_details === true, 'Los avisos dicen solo «Tienes un aviso de Klendar». Lo ves entero al abrir la app.')) : ''}
      ${grupo('De tus favoritos', [
    sw('fav', 'Publican algo nuevo', prefs.notify_favorites),
    // Apagados de serie (A-186, 11-12): solo con un «sí» de la persona.
    sw('mensajes', 'Mensajes de los negocios', prefs.notify_business_messages === true),
    sw('cumple', 'Regalo de cumpleaños', prefs.notify_birthday === true),
    // Cupones para la próxima visita y regalos a los habituales: apagado,
    // llegan igual a «Tus códigos», sin aviso.
    sw('fidelizar', 'Cupones y regalos', prefs.notify_loyalty !== false),
    sw('sellos', 'Sellos y premios', prefs.notify_stamps !== false),
    sw('bonos', 'Tus bonos', prefs.notify_passes !== false, 'Pocos usos, caducidad y usos a mano'),
    puntosFila ? sw('puntos', 'Puntos', prefs.notify_points !== false, 'Lo que sumas y tus premios. Si unos puntos van a caducar, se avisa siempre.') : '',
  ].join(''))}
      ${grupo('De tus amigos', [
    sw('amigos', 'Te invitan a un plan', prefs.notify_friend_invites !== false, prefs.notify_friend_invites === false ? 'Apagado, no te pueden invitar' : ''),
    sw('planesAmigos', 'Se apuntan a un evento', prefs.notify_friend_plans, 'Como mucho uno al día'),
  ].join(''))}
      ${grupo('Para ti', `${[
    sw('series', 'Series que sigues', prefs.notify_series !== false),
    // «Equipos y deportistas que sigues» (encendido de serie), justo debajo, como la app.
    sw('equipos', KlendarEmisiones.t(LANG).prefTeams, prefs.notify_teams !== false),
    // «Artistas que sigues» (encendido de serie), justo después, como la app.
    sw('artistas', KlendarArtistas.t(LANG).youFollow, prefs.notify_artists !== false, KlendarArtistas.t(LANG).whenNew),
    // Grupos y empresas y Sorteos (tanda C), detrás de los partidos, como la app.
    sw('grupos', 'Grupos y empresas', prefs.notify_groups !== false, 'Respuestas a tus peticiones y, si tienes un negocio, peticiones nuevas'),
    // Solo con los sorteos encendidos (assets/cuenta/sorteos.js).
    sorteosOn ? sw('sorteos', 'Sorteos', prefs.notify_giveaways !== false, 'Resultados de los sorteos en los que participas. Si ganas, te avisamos siempre.') : '',
    // «Pedir un local» (crecer): cuando llega a Klendar uno que pediste.
    sw('quetal', '¿Qué tal? al día siguiente', prefs.notify_quetal !== false, 'Tras usar algo en un local, te pedimos tu reseña'),
    sw('pedidos', 'Locales que has pedido', prefs.notify_requests !== false, 'Cuando llega a Klendar un sitio que pediste'),
    // Como la app: debajo, la fila «Lo que has pedido» (fuera del interruptor).
    fila({ href: '/cuenta/pedidos', icono: 'storefront', titulo: t('Lo que has pedido') }),
    // «Pregúntale al local» (migración 20261237100002 de la app): cuando un
    // local contesta u oculta lo que le preguntaste. Apagado, el estado sigue
    // en la ficha.
    sw('respuestas', 'Respuestas a tus preguntas', prefs.notify_question_replies !== false, 'Cuando un local contesta u oculta lo que le preguntaste'),
    // «Avísame cuando haya sitio» (aforo en directo): llega aunque sean
    // horas de silencio, porque lo has pedido tú esa noche.
    sw('sitio', 'Cuando haya sitio', prefs.notify_room !== false, 'Cuando pides «Avísame cuando haya sitio» en un local lleno. Llega aunque estés en horas de silencio, porque lo has pedido tú.'),
    // Comparte el tope de 3 con «Avísame si…» (P08, A-49).
    sw('cerca', 'Ofertas cerca de ti', prefs.notify_nearby, 'Como mucho 3 al día, junto con «Avísame si…»'),
  ].join('')}
        <div id="cerca-mas"${prefs.notify_nearby ? '' : ' hidden'}>
          <p class="muted nota" id="cerca-nota" hidden>${esc(t('Ahora no te llegan: no sabemos dónde estás. Abre la app de Klendar de vez en cuando para que lo sepamos (guardamos solo la última posición, 7 días).'))}</p>
          <fieldset class="fila radios-distancia"><legend class="sr">${esc(t('Distancia'))}</legend>
            ${[500, 1000, 2000, 5000].map((r) => `<label class="chip-radio"><input type="radio" name="radio" value="${r}"${(prefs.nearby_radius_m || 1000) === r ? ' checked' : ''}><span>${esc(distancia(r))}</span></label>`).join('')}
          </fieldset>
          <div class="fila fila-cats"><span class="fila-t"><b>${esc(t('Categorías'))}</b></span><span id="cats-cerca"></span></div>
        </div>
        ${fila({ href: '/cuenta/alertas', icono: 'add_alert', titulo: t('Avísame si…'), detalle: t('Con filtros y por palabras') })}`)}
      ${llevaNegocio || encargosFila ? grupo('Tu negocio', [
    encargosFila ? sw('bizEncargos', 'Encargos', prefs.notify_preorders === true, 'Nuevos, anulados y recordatorios (de 10:00 a 21:00). De serie, al propietario y a los encargados.') : '',
    llevaNegocio && tieneAviso('notify_weekly_digest') ? sw('bizSemana', 'Cómo fue la semana', prefs.notify_weekly_digest !== false, 'Los lunes, las cifras de la semana pasada.') : '',
    llevaNegocio && tieneAviso('notify_biz_reviews') ? sw('bizResenas', 'Reseñas', prefs.notify_biz_reviews !== false, 'Cuando alguien opina o cambia su reseña.') : '',
    llevaNegocio && tieneAviso('notify_biz_seats') ? sw('bizPlazas', 'Plazas de tus eventos', prefs.notify_biz_seats !== false, '«Quedan pocas plazas» y «Media sala vacía».') : '',
    llevaNegocio && tieneAviso('notify_biz_plan') ? sw('bizPlan', 'Tu plan', prefs.notify_biz_plan !== false, 'Cuando termina la prueba. Lo que avisa antes de cobrar llega siempre, también por correo.') : '',
  ].join('') + (llevaNegocio ? [
    // Las preguntas de la gente en su ficha (migración 20261237100002) y la
    // pregunta de los festivos (20261233100006): apagadas, siguen en «Mi
    // negocio» y en el panel.
    sw('preguntasFicha', 'Preguntas en tu ficha', prefs.notify_questions_received !== false, 'Cuando alguien te pregunta, como mucho una vez por hora. Las preguntas siguen en Mi negocio.'),
    sw('festivos', 'Preguntas de festivos', prefs.notify_holiday_asks !== false, 'Unos días antes de cada festivo, si abres. La pregunta sigue en Mi negocio.'),
  ].join('') : '')) : ''}
      ${grupo('Por correo', [
    sw('semanal', 'Correo semanal (jueves)', prefs.weekly_email),
    llevaNegocio ? sw('negocio', 'Resumen de tu negocio (lunes)', prefs.business_email !== false) : '',
    // R1 · A-91: a quien le llegan los encargos (según su papel o «Encargos»).
    correoEnc && correoEnc.applies ? sw('correoEncargos', 'Encargos por aceptar', correoEnc.on !== false,
      correoEnc.no_push
        ? 'No tienes avisos en el móvil: te escribimos si un encargo lleva 5 minutos sin aceptar. Como mucho uno por hora y nunca en tus horas de silencio.'
        : 'Solo si un día no tienes avisos en el móvil: te escribimos si un encargo lleva 5 minutos sin aceptar.') : '',
  ].join(''))}
      ${grupo('Cuándo', `${sw('silencio', 'Horas de silencio', silencio)}
        <div id="silencio-mas"${silencio ? '' : ' hidden'}>
          <label class="fila fila-hora"><span class="fila-t"><b>${esc(t('Desde'))}</b></span><input type="time" name="desde" value="${esc(hora(prefs.quiet_hours_start) || '23:00')}"></label>
          <label class="fila fila-hora"><span class="fila-t"><b>${esc(t('Hasta'))}</b></span><input type="time" name="hasta" value="${esc(hora(prefs.quiet_hours_end) || '08:00')}"></label>
        </div>`)}
      <p class="muted nota">${esc(t('Lo que llegue en ese tramo te lo mandamos al terminar.'))}</p>
      <p class="muted nota">${esc(t('Las notificaciones te llegan al móvil si tienes la app, y siempre las tienes aquí, en «Notificaciones».'))}</p>
    </form>`);

  const fa = $('#f-avisos');
  let elegidas = prefs.nearby_categories || [];

  // Se guarda solo, medio segundo después del último cambio (como la app).
  let espera = null;
  let pendiente = false;
  const enviar = async () => {
    pendiente = false;
    const el = fa.elements;
    const conSilencio = el.silencio.checked && el.desde.value && el.hasta.value;
    try {
      await llamar('update_notification_preferences', { p: {
        notify_favorites: el.fav.checked,
        notify_business_messages: el.mensajes.checked,
        notify_birthday: el.cumple.checked,
        notify_loyalty: el.fidelizar.checked,
        notify_stamps: el.sellos.checked,
        notify_passes: el.bonos.checked,
        ...(el.puntos ? { notify_points: el.puntos.checked } : {}),
        notify_friend_invites: el.amigos.checked,
        notify_friend_plans: el.planesAmigos.checked,
        notify_series: el.series.checked,
        notify_teams: el.equipos.checked,
        notify_artists: el.artistas.checked,
        notify_groups: el.grupos.checked,
        ...(el.sorteos ? { notify_giveaways: el.sorteos.checked } : {}),
        notify_requests: el.pedidos.checked,
        notify_quetal: el.quetal.checked,
        notify_room: el.sitio.checked,
        notify_question_replies: el.respuestas.checked,
        ...(el.preguntasFicha ? { notify_questions_received: el.preguntasFicha.checked } : {}),
        ...(el.festivos ? { notify_holiday_asks: el.festivos.checked } : {}),
        // P14 · A-91: encargos solo si se ha tocado (sin tocar, según el papel).
        ...(el.bizEncargos && el.bizEncargos.dataset.tocado ? { notify_preorders: el.bizEncargos.checked } : {}),
        ...(el.bizSemana ? { notify_weekly_digest: el.bizSemana.checked } : {}),
        ...(el.bizResenas ? { notify_biz_reviews: el.bizResenas.checked } : {}),
        ...(el.bizPlazas ? { notify_biz_seats: el.bizPlazas.checked } : {}),
        ...(el.bizPlan ? { notify_biz_plan: el.bizPlan.checked } : {}),
        notify_nearby: el.cerca.checked,
        nearby_radius_m: Number(fa.querySelector('input[name=radio]:checked')?.value || 1000),
        nearby_categories: elegidas.length ? elegidas : null,
        weekly_email: el.semanal.checked,
        ...(el.negocio ? { business_email: el.negocio.checked } : {}),
        quiet_hours_start: conSilencio ? el.desde.value : null,
        quiet_hours_end: conSilencio ? el.hasta.value : null,
        // EIPD PA-27: solo con la migración 20261299000030 de la app.
        ...(el.bloqueo ? { hide_lock_details: el.bloqueo.checked } : {}),
      } });
      // R1 · A-91: aparte (su propia función en la base).
      if (el.correoEncargos && el.correoEncargos.dataset.tocado) {
        await llamar('set_preorder_email', { p_on: el.correoEncargos.checked });
        delete el.correoEncargos.dataset.tocado;
      }
      toast(t('Guardado'));
    } catch (e) { toast(e.message, true); }
  };
  const guarda = () => {
    clearTimeout(espera);
    pendiente = true;
    espera = setTimeout(enviar, 500);
  };
  // Irse justo después de tocar algo no lo pierde.
  alSalir(() => { clearTimeout(espera); if (pendiente) enviar(); });

  // «Cerca de ti»: el selector de categorías de toda la web.
  KlendarCategorias.campo($('#cats-cerca'), {
    cats, elegidas, multiple: true, lang: LANG, titulo: t('Categorías'), vacio: t('Todas'),
    alCambiar: (v) => { elegidas = v; guarda(); },
  });

  // «Ofertas cerca de ti»: si no sabemos dónde estás, se dice. La base
  // guarda la última posición 7 días y solo la manda la app al abrirla (la
  // web no guarda la tuya: privacidad, «Ubicación»); migración
  // 20261260100100 de la app.
  const notaCerca = async () => {
    const nota = $('#cerca-nota');
    if (!fa.elements.cerca.checked) { nota.hidden = true; return; }
    let r = null;
    try { r = await llamar('my_nearby_location', {}); } catch { /* sin red: no se dice nada */ }
    nota.hidden = !r || !!r.saved_at;
  };
  notaCerca();

  fa.addEventListener('change', (ev) => {
    const el = fa.elements;
    if (ev.target === el.cerca) { $('#cerca-mas').hidden = !el.cerca.checked; notaCerca(); }
    if (ev.target === el.silencio) $('#silencio-mas').hidden = !el.silencio.checked;
    if (el.bizEncargos && ev.target === el.bizEncargos) el.bizEncargos.dataset.tocado = '1';
    if (el.correoEncargos && ev.target === el.correoEncargos) el.correoEncargos.dataset.tocado = '1';
    if (ev.target === el.amigos) {
      const det = $('#det-amigos');
      det.textContent = el.amigos.checked ? '' : t('Apagado, no te pueden invitar');
      det.hidden = el.amigos.checked;
    }
    guarda();
  });
  fa.addEventListener('submit', (ev) => ev.preventDefault());


  $('#sin-push')?.addEventListener('click', async (ev) => {
    const boton = ev.currentTarget;
    if (!(await confirma({
      titulo: t('¿Desactivar en todos tus dispositivos?'),
      texto: t('Dejarán de llegar a todos los móviles y tabletas donde tengas Klendar. Las seguirás teniendo en «Notificaciones», y puedes volver a activarlas desde la app en cada uno.'),
      aceptar: t('Desactivar en todos'),
    }))) return;
    ocupado(boton, async () => {
      await llamar('revoke_push', {});
      toast(t('Notificaciones del móvil desactivadas'));
      $('#push-estado').textContent = estadoMovil(0);
      boton.remove();
    });
  });
}

// ── «Avísame si…» por palabras (tanda D, migración 20261232100001) ─────────
/** Por qué no vale una palabra (lo que devuelve `add_alert_word`). */
const errorPalabra = (e) => ({
  too_short: t('Escribe al menos 3 letras.'),
  too_long: t('Como mucho 40 caracteres.'),
  too_common: t('Esa palabra es demasiado común: prueba con otra más concreta.'),
  too_many: t('Como mucho 10 palabras: quita alguna para añadir otra.'),
})[e] || t('Algo ha fallado. Inténtalo de nuevo.');
/** Lo mismo que `foldWord` de la app y `alert_word_norm` de la base. */
const pliegaPalabra = (w) => String(w || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim();
const palabraLarga = (w) => pliegaPalabra(w).replace(/ /g, '').length >= 3;

/** Añade una palabra y lo dice. Devuelve si ha quedado guardada. */
async function anadePalabra(palabra) {
  if (!palabraLarga(palabra)) { toast(errorPalabra('too_short'), true); return false; }
  try {
    const r = await llamar('add_alert_word', { p_word: palabra });
    if (r?.ok === false) { toast(errorPalabra(r.error), true); return false; }
    const w = r?.word || palabra;
    if (r?.already) { toast(EN ? `You already get alerts for “${w}”` : `Ya te avisamos de «${w}»`); return true; }
    // A10: dónde vale. Sin saber dónde avisarte (ni «Ofertas cerca de ti», ni
    // tu ciudad, ni dónde estuviste), no se promete nada: se dice y se manda a
    // elegir tu ciudad. Con tu ciudad, cuál.
    const area = (await llamar('my_alert_words', {}).catch(() => null))?.area;
    if (area?.how === 'none') {
      toast(EN ? `Saved “${w}”, but we don’t know where to alert you yet: choose your town in Your interests.`
        : `Guardada «${w}», pero aún no sabemos dónde avisarte: elige tu ciudad en Tus gustos.`, true);
    } else if (area?.how === 'city' && area.city) {
      toast(EN ? `We’ll let you know if there’s something for “${w}” in ${area.city}` : `Te avisaremos si hay algo de «${w}» en ${area.city}`);
    } else {
      toast(EN ? `We’ll let you know if there’s something for “${w}” nearby` : `Te avisaremos si hay algo de «${w}» cerca`);
    }
    return true;
  } catch (e) { toast(e.message, true); return false; }
}

/** Dónde vale «cerca», las palabras con su ✕, «Añadir palabra» y «3 de 10».
 * Como `AlertWordsEditor` de la app. */
function editorPalabras(caja, datos) {
  let palabraNueva = null;
  const pintaPalabras = (d) => {
    const lista = (d?.words || []).map((w) => w.word);
    const max = d?.max || 10;
    const z = d?.area || {};
    const km = distancia(z.radius_m || 1000);
    // El tope de 3 al día es junto con «Ofertas cerca de ti» (P08, A-49).
    const zona = z.how === 'nearby'
      ? t('Te avisamos cuando algo a {km} encaje (la distancia de «Ofertas cerca de ti»). Como mucho 3 al día, contando también «Ofertas cerca de ti».').replace('{km}', km)
      : z.how === 'city'
        ? t('Te avisamos cuando algo en {city} encaje (tu ciudad). Como mucho 3 al día, contando también «Ofertas cerca de ti».').replace('{city}', z.city)
        : z.how === 'around'
          ? t('Te avisamos cuando algo a 5 km de donde estés encaje. Como mucho 3 al día, contando también «Ofertas cerca de ti».')
          : t('Para avisarte necesitamos saber por dónde andas: activa «Ofertas cerca de ti» o elige tu ciudad en Ajustes → Lo que ves → Tus gustos.');
    caja.innerHTML = `
      <p class="muted nota">${esc(zona)}</p>
      <div class="palabras">
        ${lista.map((w) => `<span class="palabra${w === palabraNueva ? ' mov-llega' : ''}">${esc(w)}<button type="button" class="palabra-x" data-quita="${esc(w)}"
          aria-label="${esc(EN ? `Remove “${w}”` : `Quitar «${w}»`)}">×</button></span>`).join('')}
      </div>
      ${lista.length < max ? `<div class="palabras-nueva">
        <label class="sr" for="palabra-nueva">${esc(t('Añadir palabra'))}</label>
        <input type="text" id="palabra-nueva" maxlength="40" autocomplete="off" placeholder="${esc(t('Por ejemplo: karaoke, sushi, jazz'))}">
        <button type="button" class="pill" id="palabra-anade">${esc(t('Añadir palabra'))}</button>
      </div>` : ''}
      <p class="muted nota">${esc(lista.length ? (EN ? `${lista.length} of ${max}` : `${lista.length} de ${max}`) : t('Aún no tienes ninguna palabra.'))}</p>`;
    const recarga = async () => pintaPalabras(await llamar('my_alert_words', {}).catch(() => d));
    const campo = caja.querySelector('#palabra-nueva');
    const anade = async () => {
      const w = campo.value.trim();
      if (!w) { campo.focus(); return; }
      // La recién añadida entra animada (como en la app).
      if (await anadePalabra(w)) { palabraNueva = w; await recarga(); palabraNueva = null; }
      caja.querySelector('#palabra-nueva')?.focus();
    };
    caja.querySelector('#palabra-anade')?.addEventListener('click', (ev) => ocupado(ev.currentTarget, anade));
    campo?.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); anade(); } });
    caja.querySelectorAll('[data-quita]').forEach((b) => b.addEventListener('click', () => ocupado(b, async () => {
      const w = b.dataset.quita;
      await llamar('remove_alert_word', { p_word: w });
      // Con «Deshacer», como la app: la vuelve a añadir (y entra animada).
      toastDeshacer(EN ? `No more alerts for “${w}”` : `Ya no te avisamos de «${w}»`, async () => {
        try { await llamar('add_alert_word', { p_word: w }); } catch (e) { toast(e.message, true); }
        palabraNueva = w;
        await recarga();
        palabraNueva = null;
      });
      // La píldora se va y las de al lado se recolocan suave.
      const pildora = b.closest('.palabra');
      if (pildora) await movPliega(pildora);
      await recarga();
    })));
  };
  pintaPalabras(datos);
}

/** Desde Explorar: «Avísame si hay algo de «karaoke»» sin sesión en esta
 * web. Se añade al entrar (con la marca de que se pulsó allí, sin preguntar)
 * y se va a tus palabras. */
RUTAS['avisame-palabra'] = async (_partes, params) => {
  const palabra = String(params.get('palabra') || '').trim().slice(0, 40);
  const aqui = `avisame-palabra?palabra=${encodeURIComponent(palabra)}`;
  if (!exigeSesion(aqui)) return;
  if (palabra) {
    const sigue = await confirmaEnlace(aqui, {
      titulo: t('Avísame si…'),
      que: palabra,
      texto: t('Te escribimos cuando algo cerca encaje'),
      boton: t('Añadir palabra'),
      volver: '/cuenta/alertas',
    });
    if (!sigue) return;
    await anadePalabra(palabra);
  }
  // A «Avísame si…», donde están tus palabras (C139).
  irA('alertas', { reemplaza: true });
};

// ── Sugerencias y mejoras ─────────────────────────────────────────────────
const TIPOS_SUGERENCIA = [
  ['suggestion', 'Sugerencia', 'Ej.: me gustaría poder filtrar por precio en el mapa.'],
  ['bug', 'Algo falla', 'Ej.: al pedir el código se queda cargando. Desde el portátil, ayer por la tarde.'],
  ['business', 'Soy un negocio', 'Ej.: tengo una peluquería y quiero saber cómo empezar.'],
  ['other', 'Otra cosa', ''],
];
const ESTADO_SUGERENCIA = {
  new: 'Recibida', reviewing: 'La estamos viendo', planned: 'La vamos a hacer', done: 'Hecho', declined: 'De momento no',
};

// «Preguntas frecuentes» (Ayuda): en los 8 idiomas, como la Ayuda de la app
// (assets/ayuda-vista.js). Sin cuenta también. `/preguntas` y `/en/faq`, las
// públicas, solo están en español e inglés.
RUTAS.ayuda = async (_p, params) => {
  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
    <h1>${esc(t('Preguntas frecuentes'))}</h1>
    <div data-asistente hidden></div>
    <div id="ayudaVista"></div>`);
  window.KL_ASISTENTE?.monta();
  await window.KL_AYUDA?.monta($('#ayudaVista'), { lang: LANG, pestana: params?.get('para') === 'negocios' ? 'negocios' : 'ti' });
};

RUTAS.sugerencias = async (_p, params, crudo) => {
  // Con el texto ya empezado (`?texto=`, p. ej. «Recomiéndanos un negocio»
  // desde Explorar), también después de entrar.
  if (!exigeSesion(crudo || 'sugerencias')) return;
  const empezado = (params?.get('texto') || '').slice(0, 300);
  const mias = await tabla(sb.from('feedback')
    .select('id, kind, message, status, created_at, replied_at, media')
    .order('created_at', { ascending: false }).limit(20));
  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
    <h1>${esc(t('Sugerencias y mejoras'))}</h1>
    <p class="muted">${esc(t('Klendar la hacemos con lo que nos cuentas. Escribe lo que mejorarías, lo que echas de menos o lo que no funciona: lo leemos todo y te respondemos si hace falta.'))}</p>
    <div data-asistente hidden></div>
    <form class="formu" id="f" novalidate>
      <fieldset class="chips"><legend>${esc(t('¿De qué se trata?'))}</legend>
        ${TIPOS_SUGERENCIA.map(([v, l], i) => `<label><input type="radio" name="tipo" value="${v}"${i === 0 ? ' checked' : ''}> ${esc(t(l))}</label>`).join('')}
      </fieldset>
      <label>${esc(t('Tu mensaje'))}
        <textarea name="msg" rows="6" maxlength="2000" placeholder="${esc(t(TIPOS_SUGERENCIA[0][2]))}">${esc(empezado)}</textarea></label>
      <div class="capturas" id="capturas"></div>
      <label class="pill capturas-anadir" id="capAnadir">${ic('add')} ${esc(t('Añadir captura'))}
        <input type="file" id="capInput" accept="image/jpeg,image/png,image/webp" multiple hidden></label>
      <p class="muted">${esc(t('Hasta 3 capturas o fotos, sobre todo si algo falla. Solo las ve el equipo de Klendar y se borran si borramos tu mensaje o eliminas tu cuenta.'))}</p>
      <p class="muted">${esc(t('Mandamos también que escribes desde la web, tu idioma y la página de la que venías, para entender mejor los fallos. Y las capturas, solo si las añades.'))}</p>
      <p class="err" id="err" role="alert"></p>
      <button class="pill accent" id="enviar">${esc(t('Enviar'))}</button>
    </form>
    ${mias.length ? `<h2>${esc(t('Lo que has enviado'))}</h2>
      <div class="avisos">${mias.map((m) => `<div class="aviso">
        <b>${esc(t(ESTADO_SUGERENCIA[m.status] || 'Recibida'))}</b>
        <span>${esc(m.message.length > 220 ? `${m.message.slice(0, 220)}…` : m.message)}</span>
        ${m.media?.length ? `<small class="muted">${esc(m.media.length === 1 ? t('Con 1 captura') : (EN ? `With ${m.media.length} screenshots` : `Con ${m.media.length} capturas`))}</small>` : ''}
        <small class="muted">${esc(fecha(m.created_at))}${m.replied_at ? ` · ${esc(t('Te hemos respondido: míralo en tus notificaciones'))}` : ''}</small>
      </div>`).join('')}</div>` : ''}`);

  // El asistente de ayuda, si está encendido (assets/asistente.js).
  window.KL_ASISTENTE?.monta();
  const f = $('#f');
  $$('input[name=tipo]', f).forEach((r) => r.addEventListener('change', () => {
    const tipo = TIPOS_SUGERENCIA.find(([v]) => v === f.tipo.value);
    f.msg.placeholder = tipo && tipo[2] ? t(tipo[2]) : '';
  }));
  // Capturas (revisión 10-11, como la app): hasta 3, se reducen en el
  // navegador y se suben al enviar al Storage privado `feedback-media`.
  const capturas = [];
  const pintaCapturas = () => {
    $('#capturas').innerHTML = capturas.map((c, i) => `<span class="captura">
        <img src="${c.url}" alt="">
        <button type="button" data-quita="${i}" aria-label="${esc(t('Quitar captura'))}" title="${esc(t('Quitar captura'))}"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg></button>
      </span>`).join('');
    $('#capAnadir').hidden = capturas.length >= 3;
    $$('[data-quita]', f).forEach((b) => b.addEventListener('click', () => {
      const quitada = capturas.splice(Number(b.dataset.quita), 1)[0];
      URL.revokeObjectURL(quitada.url);
      pintaCapturas();
    }));
  };
  $('#capInput').addEventListener('change', (ev) => {
    const nuevas = Array.from(ev.target.files).filter((x) => /^image\/(jpeg|png|webp)$/.test(x.type));
    for (const file of nuevas.slice(0, 3 - capturas.length)) capturas.push({ file, url: URL.createObjectURL(file) });
    ev.target.value = '';
    $('#err').textContent = '';
    pintaCapturas();
  });
  pintaCapturas();
  f.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const msg = f.msg.value.trim();
    if (msg.length < 5) { $('#err').textContent = t('Cuéntanos un poco más: al menos 5 caracteres.'); return; }
    $('#err').textContent = '';
    ocupado($('#enviar'), async () => {
      const media = [];
      for (const c of capturas) {
        try {
          media.push(await subeCaptura(c.file));
        } catch {
          $('#err').textContent = t('No se ha podido subir una de las capturas. Prueba otra vez, quítala o envía sin ella.');
          return;
        }
      }
      await llamar('send_feedback', {
        ...(media.length ? { p_media: media } : {}),
        p_message: msg, p_kind: f.tipo.value, p_platform: 'web',
        p_app_version: 'web', p_locale: LANG, p_route: document.referrer
          // Solo la ruta, y sin el código de un enlace personal (/amigo/…).
          ? new URL(document.referrer).pathname.replace(/(\/(en\/)?(amigo|friend|r|baja|unsubscribe|v|cartel\/local|poster\/venue))\/[\w-]{6,}/g, '$1/*')
          : null,
      });
      capturas.forEach((c) => URL.revokeObjectURL(c.url));
      toast(t('¡Gracias! Lo hemos recibido. Si necesitamos más detalles, te escribimos.'));
      navegar();
    });
  });
};

/** Reduce una captura (JPEG, lado largo de 1600 px como mucho, sin los datos
 * de la foto) y la sube a la carpeta de esta persona. Devuelve la ruta. */
async function subeCaptura(file) {
  const img = await createImageBitmap(file);
  const escala = Math.min(1, 1600 / Math.max(img.width, img.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(img.width * escala);
  lienzo.height = Math.round(img.height * escala);
  lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
  if (img.close) img.close();
  const blob = await new Promise((ok) => lienzo.toBlob(ok, 'image/jpeg', 0.8));
  if (!blob) throw new Error('captura');
  const ruta = `${YO.id}/${crypto.randomUUID()}.jpg`;
  const { error } = await sb.storage.from('feedback-media').upload(ruta, blob, { contentType: 'image/jpeg' });
  if (error) throw error;
  return ruta;
}

// ── Tu nombre público ─────────────────────────────────────────────────────
// Sin nombre, en las reseñas y para tus amigos sales como «Usuario de
// Klendar» (antes salía lo de antes de la @ de tu correo). Al escribir una
// reseña o compartir tu enlace de amigo se sugiere ponerlo.

/** El nombre que ven los demás; `null` si aún no tiene; `undefined` si no se
 * ha podido mirar (entonces no se sugiere nada). */
async function nombrePublico() {
  try {
    const fila = await tabla(sb.from('profiles').select('display_name').eq('id', YO.id).maybeSingle());
    return String(fila?.display_name || '').trim() || null;
  } catch { return undefined; }
}

async function guardaNombrePublico(nombre) {
  // Un «@» lo quitaba la base sin decir nada (A-175): se dice.
  const fallo = String(nombre || '').trim() ? VALIDA.nombre(nombre) : null;
  if (fallo && !/40/.test(fallo)) throw new Error(fallo);
  const n = nombre40(nombre);
  if (!n) return;
  await tabla(sb.from('profiles').update({ display_name: n }).eq('id', YO.id));
  // Como «Editar perfil»: también en la cuenta (lo que lee la cabecera).
  await sb.auth.updateUser({ data: { display_name: n } }).catch(() => {});
}

/** El nombre que traen los datos de la cuenta (el de Google o Apple), para
 * rellenar «¿Cómo te llamas?». Nunca el correo. */
function nombreSugerido(meta) {
  const limpio = (v) => { const x = typeof v === 'string' ? v.trim() : ''; return x.includes('@') ? '' : x; };
  const m = meta || {};
  const n = limpio(m.display_name) || limpio(m.full_name) || limpio(m.name)
    || limpio([limpio(m.given_name), limpio(m.family_name)].join(' '));
  return nombre40(n);
}

const campoNombrePublico = () => `
      <label>${esc(t('Tu nombre'))} <small>${esc(t('(opcional) Sin nombre, sales como «Usuario de Klendar». Nunca enseñamos tu correo.'))}</small>
        <input name="nombre" maxlength="100" autocomplete="name"></label>`;

// ── Reseñas ───────────────────────────────────────────────────────────────
// Con hasta 6 fotos y vídeos (klendar/docs/RESENAS_MEDIOS.md, migración
// 20261104100000): se suben al elegirlos (`reviews/<tu id>/`), se quitan y se
// reordenan, y al publicar se manda la lista entera y en orden (`p_media`).
// Las fotos, reducidas y sin EXIF (assets/fotos.js); los vídeos, sin dónde se
// grabaron (assets/cuenta/medios.js), con su duración y su fotograma.
Object.assign(ERRORES, {
  too_many_media: 'Como mucho 6 fotos y vídeos.',
  video_too_long: 'El vídeo dura más de 30 segundos.',
  media_too_big: 'El archivo pesa demasiado (fotos hasta 10 MB, vídeos hasta 60 MB).',
  media_type_mismatch: 'Ese archivo no es una foto o un vídeo que podamos usar.',
  media_not_found: 'No se ha terminado de subir: vuelve a intentarlo.',
  video_duration_required: 'No hemos podido medir el vídeo. Prueba con otro.',
  media_invalid: 'Algo no ha ido bien con las fotos y vídeos. Vuelve a probar.',
});

/** Los límites (los da la base; estos, si no contesta). */
const LIM_MEDIOS = { max: 6, videoSeg: 30, videoBytes: 60 * 1024 * 1024, fotoBytes: 10 * 1024 * 1024 };
/** Desde la web, vídeos de 25 MB como mucho: aquí no se comprimen (en la app sí). */
const VIDEO_WEB_BYTES = 25 * 1024 * 1024;
async function limitesMedios() {
  try {
    const l = await llamar('review_media_limits');
    if (l && l.max_items) {
      Object.assign(LIM_MEDIOS, {
        max: Number(l.max_items), videoSeg: Number(l.video_max_seconds),
        videoBytes: Number(l.video_max_bytes), fotoBytes: Number(l.photo_max_bytes),
      });
    }
  } catch { /* los de arriba */ }
  return LIM_MEDIOS;
}

/** Sube un fichero a tu carpeta de reseñas y devuelve su dirección pública. */
async function subeAResenas(nombre, blob, tipo) {
  const ruta = `reviews/${YO.id}/${nombre}`;
  const { error } = await sb.storage.from('business-images').upload(ruta, blob, { contentType: tipo });
  if (error) throw Object.assign(new Error(amable(error.message)), { clave: error.message });
  return sb.storage.from('business-images').getPublicUrl(ruta).data.publicUrl;
}

/** Una foto o un vídeo elegido, listo para la reseña: `{ url, kind, … }`. */
async function preparaMedio(archivo) {
  const id = crypto.randomUUID();
  const esVideo = /^video\//.test(archivo.type) || /\.(mp4|mov|m4v)$/i.test(archivo.name || '');
  if (esVideo) {
    const tipo = /quicktime/.test(archivo.type) || /\.mov$/i.test(archivo.name || '') ? 'video/quicktime' : 'video/mp4';
    if (archivo.type && !/^video\/(mp4|quicktime)$/.test(archivo.type)) throw new Error(t(ERRORES.media_type_mismatch));
    // 25 MB desde la web, que no comprime los vídeos (la app sí, al subirlos).
    if (archivo.size > Math.min(LIM_MEDIOS.videoBytes, VIDEO_WEB_BYTES)) throw new Error(t('El vídeo pesa más de 25 MB. Recórtalo o súbelo desde la app, que lo comprime al subirlo.'));
    const d = await KMedios.datos(archivo);
    if (!d || !d.duracion) throw new Error(t('Ese vídeo no se puede abrir. Prueba con un MP4.'));
    if (d.duracion > LIM_MEDIOS.videoSeg + 0.5) throw new Error(t(ERRORES.video_too_long));
    const { blob, limpio } = await KMedios.limpia(archivo, tipo);
    // Antes que el vídeo (el filtro de fotos y vídeos los mira al llegar él).
    const poster = d.portada ? await subeAResenas(`${id}-poster.jpg`, d.portada, 'image/jpeg').catch(() => null) : null;
    if (window.KFotogramas) await KFotogramas.sube(sb, id, archivo, (nombre, b) => subeAResenas(nombre, b, 'image/jpeg'));
    const url = await subeAResenas(`${id}.${tipo === 'video/quicktime' ? 'mov' : 'mp4'}`, blob, tipo);
    return {
      url, kind: 'video', poster_url: poster, width: d.ancho, height: d.alto,
      duration_ms: Math.round(d.duracion * 1000), limpio,
    };
  }
  if (archivo.size > 20 * 1024 * 1024) throw new Error(t('La foto pesa demasiado. Prueba con otra más pequeña.'));
  const blob = await KFotos.reduce(archivo, KFotos.TAM.resena);
  if (!/^image\/(jpeg|png|webp)$/.test(blob.type)) throw new Error(t('Esa imagen no se puede abrir. Prueba con una foto JPG o PNG.'));
  if (blob.size > LIM_MEDIOS.fotoBytes) throw new Error(t('La foto pesa demasiado. Prueba con otra más pequeña.'));
  const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type.split('/')[1];
  // Su miniatura antes (como en la app): el filtro la mira con la foto.
  await KFotos.subeMiniatura(`${id}.${ext}`, blob, (r, b) => subeAResenas(r, b, 'image/jpeg'));
  return { url: await subeAResenas(`${id}.${ext}`, blob, blob.type), kind: 'photo' };
}

/** «0:12»: lo que dura un vídeo. */
const duracionMedio = (ms) => {
  const sg = Math.max(1, Math.round(ms / 1000));
  return `${Math.floor(sg / 60)}:${String(sg % 60).padStart(2, '0')}`;
};

/** «Foto 2 de 3» / «Vídeo 1 de 3». */
const nombreMedio = (m, i, n) => (EN
  ? `${m.kind === 'video' ? 'Video' : 'Photo'} ${i + 1} of ${n}`
  : `${m.kind === 'video' ? 'Vídeo' : 'Foto'} ${i + 1} de ${n}`);

// Iconos de la lista (en SVG: la fuente de iconos de «Tu cuenta» va recortada).
const IC_MEDIO = {
  izq: 'M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z',
  der: 'M8.59 16.59 13.17 12 8.59 7.41 10 6l6 6-6 6z',
  quitar: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  play: 'M8 5v14l11-7z',
};
const icMedio = (n, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true"><path fill="currentColor" d="${IC_MEDIO[n]}"/></svg>`;

// ── «Tus reseñas» (P10, A-80; como la app) ──────────────────────────────
// Las que has escrito, con su estado, para cambiarlas o borrarlas. Con una
// base sin `my_reviews` (prod antes de la migración), las tuyas leídas de la
// tabla, sin el estado fino.
const RESENAS_POR_PARTE = 30;
async function misResenas(ultima) {
  try {
    const res = await llamar('my_reviews', {
      p_limit: RESENAS_POR_PARTE,
      ...(ultima ? { p_before: ultima.created_at, p_before_id: ultima.id } : {}),
    });
    if (res && res.ok === false) throw new Error(amable(res.error || ''));
    return (res && res.reviews) || [];
  } catch (e) {
    if (!/my_reviews|PGRST202|Could not find the function/i.test(String(e?.clave || e?.message || ''))) throw e;
  }
  let q = sb.from('reviews').select('id, business_id, rating, comment, created_at, moderation_status, reply, businesses(name, slug, city)')
    .eq('user_id', YO.id);
  if (ultima) q = q.lt('created_at', ultima.created_at);
  const filas = await tabla(q.order('created_at', { ascending: false }).limit(RESENAS_POR_PARTE));
  return (filas || []).map((r) => ({
    ...r,
    business_name: r.businesses?.name, business_slug: r.businesses?.slug, business_city: r.businesses?.city,
    has_reply: !!r.reply,
    status: r.moderation_status === 'removed' ? 'removed' : r.moderation_status === 'pending' ? 'moderation' : 'published',
  }));
}

RUTAS.resenas = async () => {
  if (!exigeSesion('resenas')) return;
  let lista = await misResenas(null);
  let hayMas = lista.length >= RESENAS_POR_PARTE;
  const dia = (iso) => fecha(iso, { day: 'numeric', month: 'long' });
  const estado = (r) => ({
    published: t('Publicada'),
    moderation: t('En revisión'),
    new_account: r.wait_until ? t('Se publica el {fecha}').replace('{fecha}', dia(r.wait_until)) : t('En revisión'),
    team: t('Oculta: trabajas aquí'),
    removed: t('Retirada'),
  }[r.status] || t('Publicada'));
  const notas = (r) => [
    r.status === 'removed' && r.removed_until ? t('La retiramos porque incumplía las Normas de la comunidad. Se borra sola el {fecha}.').replace('{fecha}', dia(r.removed_until)) : '',
    r.status === 'new_account' && r.wait_until ? t('Se publicará el {fecha}: las reseñas de cuentas nuevas esperan 7 días. Si antes canjeas algo aquí, sale en ese momento.').replace('{fecha}', dia(r.wait_until)) : '',
    r.status === 'moderation' ? t('Solo la ves tú hasta que la revisemos.') : '',
    r.status === 'team' ? t('No se ve ni cuenta en la nota mientras formes parte del equipo de este negocio.') : '',
    r.business_closed ? t('El negocio ya no está en Klendar') : '',
    r.anonymous ? t('Sale sin tu nombre (sitio sensible)') : '',
    r.has_reply ? t('Con respuesta del negocio') : '',
  ].filter(Boolean);
  const tarjeta = (r) => {
    const editable = !r.business_closed && r.status !== 'removed' && r.status !== 'team';
    const borrable = r.status !== 'removed';
    const sitio = `${pre}/b/${encodeURIComponent(r.business_slug || r.business_id)}`;
    const n = Math.max(0, Math.min(5, Number(r.rating) || 0));
    return `<article class="aviso resena-mia" data-id="${esc(r.id)}">
      <h2 class="h3">${r.business_closed ? esc(r.business_name || '') : `<a href="${esc(sitio)}">${esc(r.business_name || '')}</a>`}</h2>
      <p><span aria-label="${esc(t('{n} de 5 estrellas').replace('{n}', n))}">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</span>
        <small class="muted"> · ${esc(fecha(r.created_at, { day: 'numeric', month: 'short', year: 'numeric' }))} · <b>${esc(estado(r))}</b></small></p>
      ${r.comment ? `<p>${esc(r.comment)}</p>` : ''}
      ${notas(r).map((x) => `<p class="muted"><small>${esc(x)}</small></p>`).join('')}
      <p class="botones">${editable ? `<a class="pill" href="/cuenta/opinar/${esc(r.business_id)}">${esc(t('Cambiar'))}</a>` : ''}
        ${borrable ? `<button type="button" class="pill peligro" data-borra="${esc(r.business_id)}">${esc(t('Borrar mi reseña'))}</button>` : ''}</p>
    </article>`;
  };
  const pintaLista = () => {
    pinta(`
      <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
      <h1>${esc(t('Tus reseñas'))}</h1>
      ${lista.length ? `<div class="avisos">${lista.map(tarjeta).join('')}</div>
        ${hayMas ? `<p><button type="button" class="pill" id="mas">${esc(t('Ver más'))}</button></p>` : ''}`
    : `<p class="empty">${esc(t('Aún no has escrito ninguna reseña. Las que escribas en la ficha de un sitio saldrán aquí.'))}</p>`}`);
    $('#mas')?.addEventListener('click', (ev) => ocupado(ev.currentTarget, async () => {
      const mas = await misResenas(lista[lista.length - 1]);
      hayMas = mas.length >= RESENAS_POR_PARTE;
      lista = lista.concat(mas);
      pintaLista();
    }));
    document.querySelectorAll('[data-borra]').forEach((b) => b.addEventListener('click', async () => {
      const ok = await confirma({
        titulo: t('¿Borrar tu reseña?'),
        texto: t('Se borran también sus fotos y vídeos. No se puede deshacer.'),
        aceptar: t('Borrar'), peligro: true, cancelar: t('Mantenerla'),
      });
      if (!ok) return;
      const negocio = b.getAttribute('data-borra');
      ocupado(b, async () => {
        const res = await llamar('delete_my_review', { p_business: negocio });
        if (!res || res.ok !== true) throw new Error(amable(res?.error || ''));
        const ficheros = Array.isArray(res.files) ? res.files : [];
        if (ficheros.length) await sb.storage.from('business-images').remove(ficheros).catch(() => {});
        lista = lista.filter((r) => r.business_id !== negocio);
        pintaLista();
        toast(t('Reseña borrada.'));
      });
    }));
  };
  pintaLista();
};

RUTAS.opinar = async ([id], params) => {
  if (!exigeSesion(`opinar/${id}`)) return;
  const [fila, propia, miNombre, , sensible] = await Promise.all([
    llamar('business_profile', { p_id: id }),
    // La tuya con sus fotos y vídeos; sin `my_review` (base anterior), de la lista.
    llamar('my_review', { p_business: id }).catch(() => undefined),
    nombrePublico(),
    limitesMedios(),
    // Sitio sensible (P10, A-21): saldrá como «Persona usuaria». Sin la
    // función o sin red, como siempre.
    llamar('business_is_sensitive', { p_business: id }).then((x) => x === true).catch(() => false),
  ]);
  const b = Array.isArray(fila) ? fila[0] : fila;
  if (!b) { pinta(pantallaVacia({ icono: 'storefront', titulo: t('Ese sitio ya no está en Klendar.'), h: 'h1', botones: botonTuCuenta() })); return; }
  let mia = propia || {};
  if (propia === undefined) {
    const resenas = await llamar('business_reviews', { p_id: id, p_limit: 50 }).catch(() => []);
    mia = (resenas || []).find((r) => r.is_mine)
      || (b.my_rating ? { id: true, rating: b.my_rating, comment: b.my_comment, photo_url: b.my_photo_url } : {});
  }
  // Lo que ya tenía: `media` o, en una reseña de antes, su foto.
  let medios = Array.isArray(mia.media)
    ? mia.media.map((m) => ({ url: m.url, kind: m.kind, poster_url: m.poster_url, width: m.width, height: m.height, duration_ms: m.duration_ms, in_review: m.in_review }))
    : (mia.photo_url ? [{ url: mia.photo_url, kind: 'photo' }] : []);
  const tactil = window.matchMedia('(pointer: coarse)').matches;
  pinta(`
    <p class="crumbs"><a href="${pre}/b/${esc(id)}">${esc(b.name)}</a></p>
    <h1>${esc(mia.id ? t('Editar mi reseña') : t('Escribir una reseña'))}</h1>
    <p class="muted">${esc(t('Una reseña por persona y negocio. Puedes editarla cuando quieras.'))}</p>
    <form class="formu" id="f" novalidate>
      <fieldset class="estrellas"><legend>${esc(t('¿Qué nota le pones?'))}</legend>
        ${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="nota" id="n${n}" value="${n}"${mia.rating === n ? ' checked' : ''}><label for="n${n}" title="${n}/5"><span class="sr">${n} ${esc(t('de 5'))}</span>★</label>`).join('')}
      </fieldset>
      <label>${esc(t('¿Qué tal fue?'))} <small>${esc(t('(opcional)'))}</small>
        <textarea name="texto" rows="5" maxlength="500">${esc(mia.comment || '')}</textarea></label>
      <fieldset class="medios-resena"><legend>${esc(t('Fotos y vídeos'))} <small class="muted" id="mCuenta"></small></legend>
        <ul class="medios-lista" id="mLista"></ul>
        <p class="medios-add" id="mAdd">
          <button type="button" class="pill" data-elige="mElige">${esc(t('Añadir fotos o vídeos'))}</button>
          ${tactil ? `<button type="button" class="pill" data-elige="mFoto">${esc(t('Hacer una foto'))}</button>
          <button type="button" class="pill" data-elige="mVideo">${esc(t('Grabar un vídeo'))}</button>` : ''}
        </p>
        <input type="file" id="mElige" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,video/mp4,video/quicktime" multiple hidden>
        <input type="file" id="mFoto" accept="image/*" capture="environment" hidden>
        <input type="file" id="mVideo" accept="video/*" capture="environment" hidden>
        <p class="muted pie-form">${esc(t('Hasta 6 fotos y vídeos; cada vídeo, de 30 segundos como mucho. Les quitamos dónde se hicieron y con qué móvil.'))}</p>
        <p class="sr" id="mVivo" aria-live="polite"></p>
      </fieldset>
      ${miNombre === null && !sensible ? campoNombrePublico() : ''}
      <p class="muted">${esc(sensible
    ? t('Es un sitio sensible: tu reseña saldrá como «Persona usuaria», sin tu nombre ni tu foto de perfil y sin «Cliente verificado». No subas fotos en las que se te reconozca.')
    : t('Tu nombre y tu foto de perfil salen junto a la reseña. Sigue las normas de la comunidad: sin insultos ni datos de nadie.'))}</p>
      ${mia.team ? `<p class="muted nota">${esc(t('No se ve ni cuenta en la nota mientras formes parte del equipo de este negocio.'))}</p>` : ''}
      <p class="muted" id="avisoIaResena" hidden>${esc(t('El negocio puede usar una IA para prepararte una respuesta: se envía el texto de tu reseña, sin tu nombre. Puedes evitarlo en Ajustes.'))}</p>
      <p class="err" id="err" role="alert"></p>
      <button class="pill accent" id="publicar">${esc(t('Publicar'))}</button>
      ${params?.get?.('desde') === 'quetal' ? `<p class="ahora-no"><a href="${pre}/b/${esc(id)}">${esc(t('Ahora no'))}</a></p>` : ''}
      ${mia.id ? `<p><button type="button" class="pill peligro" id="borrarResena">${esc(t('Borrar mi reseña'))}</button></p>` : ''}
    </form>`);
  // Borrar la propia (P8 de la revisión del cliente, 26-11; como la app): con
  // sus fotos y vídeos. La base dice qué ficheros eran y se quitan del
  // almacenamiento (si no se puede, los recoge la limpieza de huérfanos).
  $('#borrarResena')?.addEventListener('click', async () => {
    const ok = await confirma({
      titulo: t('¿Borrar tu reseña?'),
      texto: t('Se borran también sus fotos y vídeos. No se puede deshacer.'),
      aceptar: t('Borrar'), peligro: true, cancelar: t('Mantenerla'),
    });
    if (!ok) return;
    ocupado($('#borrarResena'), async () => {
      const res = await llamar('delete_my_review', { p_business: id });
      if (!res || res.ok !== true) throw new Error(amable(res?.error || ''));
      const ficheros = Array.isArray(res.files) ? res.files : [];
      if (ficheros.length) await sb.storage.from('business-images').remove(ficheros).catch(() => {});
      hecho({
        titulo: t('Reseña borrada.'),
        texto: '',
        volver: `${pre}/b/${encodeURIComponent(id)}#resenas`, volverTxt: t('Volver al sitio'),
        lista: '/cuenta', listaTxt: t('Tu cuenta'),
      });
    });
  });
  const f = $('#f');
  const subiendo = () => medios.some((m) => m.subiendo);
  const vivo = (txt) => { $('#mVivo').textContent = txt; };

  const pintaMedios = (foco) => {
    const n = medios.length;
    $('#mCuenta').textContent = EN ? `${n} of ${LIM_MEDIOS.max}` : `${n} de ${LIM_MEDIOS.max}`;
    $('#mLista').innerHTML = medios.map((m, i) => {
      const nombre = nombreMedio(m, i, n);
      const vista = m.subiendo
        ? `<span class="medio-sube">${esc(t('Subiendo…'))}</span>`
        : m.kind === 'video'
          ? `${m.poster_url ? `<img src="${esc(m.poster_url)}" alt="">` : `<video src="${esc(m.url)}#t=0.1" muted playsinline preload="metadata" aria-hidden="true"></video>`}
            <span class="medio-play">${icMedio('play', 16)}</span>${m.duration_ms ? `<span class="medio-dur">${esc(duracionMedio(m.duration_ms))}</span>` : ''}`
          : `<img src="${esc(m.local || m.url)}" alt="">`;
      return `<li class="medio${m.subiendo ? ' subiendo' : ''}" data-i="${i}"${m.subiendo ? '' : ' draggable="true"'}>
        <span class="medio-vista" role="img" aria-label="${esc(nombre)}">${vista}${m.in_review ? `<span class="medio-rev">${esc(t('En revisión'))}</span>` : ''}</span>
        <span class="medio-botones">
          <button type="button" data-mv="-1" aria-label="${esc(`${t('Mover antes')}: ${nombre}`)}" title="${esc(t('Mover antes'))}"${i === 0 || m.subiendo ? ' disabled' : ''}>${icMedio('izq')}</button>
          <button type="button" data-mv="1" aria-label="${esc(`${t('Mover después')}: ${nombre}`)}" title="${esc(t('Mover después'))}"${i === n - 1 || m.subiendo ? ' disabled' : ''}>${icMedio('der')}</button>
          <button type="button" data-quita aria-label="${esc(`${t('Quitar')}: ${nombre}`)}" title="${esc(t('Quitar'))}"${m.subiendo ? ' disabled' : ''}>${icMedio('quitar')}</button>
        </span>
      </li>`;
    }).join('');
    const lleno = n >= LIM_MEDIOS.max;
    $$('#mAdd [data-elige]').forEach((btn) => { btn.disabled = lleno; });
    $('#publicar').disabled = subiendo();
    if (foco) $(foco)?.focus();
  };

  const mueve = (i, d, sel) => {
    const j = i + d;
    if (j < 0 || j >= medios.length) return;
    [medios[i], medios[j]] = [medios[j], medios[i]];
    pintaMedios(`#mLista [data-i="${j}"] ${sel}`);
    vivo(EN ? `Moved: now ${j + 1} of ${medios.length}` : `Movida: ahora es la ${j + 1} de ${medios.length}`);
  };
  $('#mLista').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    const li = btn?.closest('.medio');
    if (!btn || !li) return;
    const i = Number(li.dataset.i);
    if (btn.hasAttribute('data-quita')) {
      const quitada = medios.splice(i, 1)[0];
      if (quitada?.local) URL.revokeObjectURL(quitada.local);
      pintaMedios(medios.length ? `#mLista [data-i="${Math.min(i, medios.length - 1)}"] [data-quita]` : '#mAdd [data-elige]');
      vivo(t('Quitada'));
      return;
    }
    if (btn.dataset.mv) mueve(i, Number(btn.dataset.mv), `[data-mv="${btn.dataset.mv}"]`);
  });
  // Arrastrar para ordenar (con ratón; en el móvil y con el teclado, las flechas).
  let arrastrada = null;
  $('#mLista').addEventListener('dragstart', (e) => {
    const li = e.target.closest('.medio');
    if (!li) return;
    arrastrada = Number(li.dataset.i);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(arrastrada));
  });
  $('#mLista').addEventListener('dragover', (e) => { if (arrastrada != null) e.preventDefault(); });
  $('#mLista').addEventListener('drop', (e) => {
    const li = e.target.closest('.medio');
    if (arrastrada == null || !li) return;
    e.preventDefault();
    const destino = Number(li.dataset.i);
    const [m] = medios.splice(arrastrada, 1);
    medios.splice(destino, 0, m);
    arrastrada = null;
    pintaMedios();
  });
  $('#mLista').addEventListener('dragend', () => { arrastrada = null; });

  $$('#mAdd [data-elige]').forEach((btn) => { btn.onclick = () => $(`#${btn.dataset.elige}`).click(); });
  const alElegir = async (input) => {
    const libres = LIM_MEDIOS.max - medios.length;
    const elegidos = [...input.files];
    input.value = '';
    if (!elegidos.length) return;
    if (elegidos.length > libres) toast(t('Como mucho 6 fotos y vídeos.'), true);
    const tanda = elegidos.slice(0, Math.max(0, libres)).map((archivo) => {
      const m = { kind: /^video\//.test(archivo.type) ? 'video' : 'photo', subiendo: true };
      medios.push(m);
      return [m, archivo];
    });
    pintaMedios();
    let sinLimpiar = false;
    await Promise.all(tanda.map(async ([m, archivo]) => {
      try {
        const listo = await preparaMedio(archivo);
        if (listo.limpio === false) sinLimpiar = true;
        delete listo.limpio;
        Object.assign(m, listo, { subiendo: false });
        if (m.kind === 'photo') m.local = URL.createObjectURL(archivo);
      } catch (e) {
        medios = medios.filter((x) => x !== m);
        toast(`${archivo.name ? `${archivo.name}: ` : ''}${e.message || amable('')}`, true);
      }
      if (f.isConnected) pintaMedios();
    }));
    if (sinLimpiar) toast(t('No hemos podido quitar del vídeo dónde se grabó. Si no quieres que se sepa, súbelo desde la app.'), true);
    if (f.isConnected) vivo(EN ? `${medios.length} of ${LIM_MEDIOS.max}` : `${medios.length} de ${LIM_MEDIOS.max}`);
  };
  llamar('review_ai_notice').then((x) => { if (x === true && $('#avisoIaResena')) $('#avisoIaResena').hidden = false; }).catch(() => {});
  ['#mElige', '#mFoto', '#mVideo'].forEach((s) => { $(s).addEventListener('change', (e) => alElegir(e.target)); });
  pintaMedios();

  // A18: con algo escrito, elegido o puntuado sin publicar, cerrar o recargar
  // la página pregunta antes (en la app, «¿Descartar la reseña?»).
  const antes = { texto: f.texto.value.trim(), nota: f.nota.value, n: medios.length };
  let publicada = false;
  const sinPublicar = () => !publicada && (f.texto.value.trim() !== antes.texto || f.nota.value !== antes.nota || medios.length !== antes.n);
  const alIrseResena = (e) => { if (sinPublicar()) { e.preventDefault(); e.returnValue = ''; } };
  addEventListener('beforeunload', alIrseResena);
  alSalir(() => removeEventListener('beforeunload', alIrseResena));
  // Y un enlace de dentro de la web (la cabecera, «Volver»…): «¿Descartar la
  // reseña?» antes de irse, como la hoja de la app.
  const alPulsarResena = async (ev) => {
    if (!sinPublicar() || ev.defaultPrevented || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
    const a = ev.target instanceof Element ? ev.target.closest('a[href]') : null;
    if (!a || f.contains(a) || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (!(await confirma({
      titulo: t('¿Descartar la reseña?'),
      texto: t('Se perderá lo que has escrito, la puntuación y las fotos.'),
      aceptar: t('Descartar'),
      cancelar: t('Seguir editando'),
      peligro: true,
    }))) return;
    publicada = true; // ya no pregunta más
    a.click();
  };
  document.addEventListener('click', alPulsarResena, true);
  alSalir(() => document.removeEventListener('click', alPulsarResena, true));

  f.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const nota = Number(f.nota.value);
    if (!nota) { $('#err').textContent = t('Elige de una a cinco estrellas.'); return; }
    if (subiendo()) { $('#err').textContent = t('Espera a que terminen de subirse las fotos y los vídeos.'); return; }
    $('#err').textContent = '';
    ocupado($('#publicar'), async () => {
      if (f.nombre?.value.trim()) await guardaNombrePublico(f.nombre.value);
      const res = await llamar('upsert_review', {
        p_business_id: id, p_rating: nota, p_comment: f.texto.value.trim() || null,
        p_media: medios.map((m) => {
          const x = { url: m.url, kind: m.kind };
          if (m.kind === 'video') {
            if (m.poster_url) x.poster_url = m.poster_url;
            if (m.duration_ms) x.duration_ms = m.duration_ms;
          }
          if (m.width) x.width = m.width;
          if (m.height) x.height = m.height;
          return x;
        }),
      });
      medios.forEach((m) => { if (m.local) URL.revokeObjectURL(m.local); });
      publicada = true;
      // Cuenta de menos de 7 días (P10, A-71): se publica ese día.
      if (res && res.wait_until && !res.moderation) {
        hecho({
          titulo: t('Reseña guardada'),
          texto: t('Se publicará el {fecha}: las reseñas de cuentas nuevas esperan 7 días. Si antes canjeas algo aquí, sale en ese momento.')
            .replace('{fecha}', fecha(res.wait_until, { day: 'numeric', month: 'long' })),
          volver: `${pre}/b/${encodeURIComponent(id)}#resenas`, volverTxt: t('Volver al sitio'),
          lista: '/cuenta/resenas', listaTxt: t('Tus reseñas'),
        });
        return;
      }
      // Con lenguaje ofensivo queda en revisión: hasta entonces solo la ves tú.
      const enRevision = res && typeof res === 'object' && 'in_review' in res ? Boolean(res.in_review)
        : (await tabla(sb.from('reviews').select('moderation_status')
          .eq('business_id', id).eq('user_id', YO.id).maybeSingle()).catch(() => null))?.moderation_status === 'pending';
      hecho({
        titulo: enRevision ? t('Tu reseña está en revisión') : t('Reseña publicada. ¡Gracias!'),
        texto: enRevision
          ? t('Se publicará cuando la revisemos: puede contener lenguaje ofensivo. Normalmente en menos de 24 h.')
          : t('Ayuda a otros a decidirse y al sitio a mejorar.'),
        volver: `${pre}/b/${encodeURIComponent(id)}#resenas`, volverTxt: t('Volver al sitio'),
        lista: '/cuenta', listaTxt: t('Tu cuenta'),
      });
    });
  });
};

// ── ¿Es tu negocio? ───────────────────────────────────────────────────────
// Pedir la propiedad de una ficha que creó otra persona (migración
// 20261029100001): cuenta y 18 años, cargo, teléfono o correo del negocio,
// una prueba (foto o PDF al Storage privado `business-claims`, o un texto) y
// la declaración. Lo revisa administración; igual que en la app.

Object.assign(ERRORES, {
  invalid_role: 'Escribe tu cargo (de 2 a 60 caracteres).',
  contact_required: 'Pon el teléfono o el correo del negocio.',
  invalid_phone: 'Ese teléfono no parece válido.',
  invalid_email: 'Ese correo no parece válido.',
  proof_required: 'Añade una foto o cuéntanos cómo comprobarlo (20 caracteres o más).',
  invalid_proof: 'Añade una foto o cuéntanos cómo comprobarlo (20 caracteres o más).',
  declaration_required: 'Marca la declaración para enviarla.',
  too_many_pending: 'Ya tienes 3 reclamaciones en revisión. Espera a que las resolvamos.',
  business_busy: 'Este negocio ya tiene varias reclamaciones en revisión. Escríbenos a info@klendar.app.',
  already_pending: 'Ya tienes una reclamación de este negocio en revisión.',
  already_owner: 'Ya eres el propietario de este negocio.',
  account_suspended: 'Tu cuenta está suspendida. Si crees que es un error, escribe a info@klendar.app.',
  code_wrong: 'Ese código no es. Compruébalo y vuelve a intentarlo.',
  code_expired: 'El código ha caducado. Pide otro.',
  too_many_attempts: 'Demasiados intentos. Pide otro código.',
  no_contact: 'La ficha no tiene correo. La revisamos a mano.',
});
// Los que la base también da en otras pantallas (reservar, encargar, la cola…)
// van solo aquí: en el diccionario común taparían el texto general (revisión
// general 3, P-4: al reservar salía «Para reclamar un negocio…» y «Vuelve a
// intentarlo mañana»).
const ERR_RECLAMAR = {
  adult_required: 'Para reclamar un negocio hace falta tener 18 años o más (y la fecha de nacimiento en tu perfil).',
  rate_limited: 'Ya has pedido varios códigos. Vuelve a intentarlo mañana.',
};
/** `llamar` con los textos propios de reclamar (la suspensión con fecha, la de siempre). */
const llamarReclamar = (fn, args) => llamar(fn, args).catch((e) => {
  const propio = ERR_RECLAMAR[e?.clave];
  throw propio && !e.datos?.until ? Object.assign(new Error(t(propio)), { clave: e.clave, datos: e.datos }) : e;
});

const TEL_RECLAMAR = /^\+?[0-9][0-9 ().-]{5,23}$/;

/** Sube la prueba a tu carpeta privada y devuelve su ruta en el bucket. Las
 * fotos se reducen como las demás (sin GPS ni datos del móvil); un PDF va tal
 * cual, como mucho 10 MB. */
async function subePrueba(archivo) {
  if (!archivo) return null;
  const pdf = archivo.type === 'application/pdf';
  let blob = archivo;
  if (!pdf) {
    if (archivo.size > 20 * 1024 * 1024) throw new Error(t('La foto pesa demasiado. Prueba con otra más pequeña.'));
    blob = await KFotos.reduce(archivo, KFotos.TAM.resena);
    if (!/^image\/(jpeg|png|webp)$/.test(blob.type)) {
      throw new Error(t('Esa imagen no se puede abrir. Prueba con una foto JPG o PNG.'));
    }
  } else if (archivo.size > 10 * 1024 * 1024) {
    throw new Error(t('El PDF pesa demasiado: como mucho 10 MB.'));
  }
  const ext = pdf ? 'pdf' : blob.type === 'image/jpeg' ? 'jpg' : blob.type.split('/')[1];
  const ruta = `${YO.id}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from('business-claims').upload(ruta, blob, { contentType: blob.type });
  if (error) throw Object.assign(new Error(amable(error.message)), { clave: error.message });
  return ruta;
}

RUTAS.reclamar = async ([id]) => {
  if (!/^[0-9a-f-]{36}$/i.test(id || '')) { pinta(pantallaVacia({ icono: 'storefront', titulo: t('Ese sitio ya no está en Klendar.'), h: 'h1', botones: botonTuCuenta() })); return; }
  if (!exigeSesion(`reclamar/${id}`)) return;
  const [fila, estado] = await Promise.all([
    llamar('business_profile', { p_id: id }),
    llamar('my_business_claim', { p_business: id }),
  ]);
  const b = Array.isArray(fila) ? fila[0] : fila;
  if (!b) { pinta(pantallaVacia({ icono: 'storefront', titulo: t('Ese sitio ya no está en Klendar.'), h: 'h1', botones: botonTuCuenta() })); return; }
  const ficha = `${pre}/b/${encodeURIComponent(id)}`;
  const cabeza = `
    <p class="crumbs"><a href="${ficha}">${esc(b.name)}</a></p>
    <h1>${esc(t('¿Es tu negocio?'))}</h1>`;
  const dia = (iso) => fecha(iso, { day: 'numeric', month: 'long', year: 'numeric' });

  if (!estado.can_claim) {
    const c = estado.claim || {};
    // Con el código encendido (migración 20261269500000): demostrarlo con el correo de la ficha.
    const cod = estado.why === 'already_pending' && c.id ? await llamar('my_claim_code', { p_claim: c.id }).catch(() => null) : null;
    let titulo = t('¿Es tu negocio?');
    let texto = t('Algo no ha ido bien. Si vuelve a pasar, escríbenos a info@klendar.app.');
    if (estado.why === 'already_pending') {
      titulo = t('Reclamación en revisión');
      texto = t('La enviaste el {fecha}. La revisamos a mano, normalmente en unos días, y te avisaremos con lo que decidamos.').replace('{fecha}', dia(c.created_at));
    } else if (estado.why === 'recently_rejected') {
      titulo = t('No hemos podido confirmarlo');
      texto = [c.reason ? `${t('Motivo:')} ${c.reason}` : '',
        estado.retry_after ? t('Puedes volver a intentarlo con más pruebas a partir del {fecha}.').replace('{fecha}', dia(estado.retry_after)) : '']
        .filter(Boolean).join(' ');
    } else if (estado.why === 'already_owner') {
      titulo = t('Ya eres el propietario de este negocio.');
      texto = '';
    } else if (estado.why === 'adult_required') {
      texto = t('Para reclamar un negocio hace falta tener 18 años o más (y la fecha de nacimiento en tu perfil).');
    } else if (estado.why === 'not_found') {
      texto = t('Ese sitio ya no está en Klendar.');
    }
    pinta(`${cabeza}
      <h2>${esc(titulo)}</h2>${texto ? `<p class="muted">${esc(texto)}</p>` : ''}
      ${cod?.available ? `<section class="formu" id="codigo"><h2>${esc(t('Demuéstralo con un código'))}</h2>
        <p class="muted">${esc(t('Te mandamos un código a {correo}, el correo publicado en la ficha. Si lo escribes aquí, se resuelve sin esperar. Es una comprobación automática.').replace('{correo}', cod.masked || ''))}</p>
        <div id="codigoPide"${cod.sent ? ' hidden' : ''}><button class="pill accent" id="pedirCodigo"${cod.sends_left ? '' : ' disabled'}>${esc(t('Mandar el código'))}</button></div>
        <form id="codigoForm" novalidate${cod.sent ? '' : ' hidden'}><label>${esc(t('Tu código'))}
          <input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*"></label>
          <p class="err" id="errCodigo" role="alert"></p>
          <button class="pill accent" id="comprobarCodigo">${esc(t('Comprobar'))}</button></form>
        <p><button class="linkbtn" id="sinAcceso">${esc(t('No tengo acceso a ese correo'))}</button></p></section>` : ''}
      ${estado.why === 'already_pending' && c.id ? `<p><button class="pill" id="retirar">${esc(t('Retirar la reclamación'))}</button></p>` : ''}
      <p><a class="pill" href="${ficha}">${esc(t('Volver al sitio'))}</a></p>`);
    const pc = $('#pedirCodigo');
    if (pc) {
      pc.onclick = () => ocupado(pc, async () => {
        await llamarReclamar('request_claim_code', { p_claim: c.id });
        toast(t('Código enviado'));
        $('#codigoPide').hidden = true;
        $('#codigoForm').hidden = false;
        $('#codigoForm').code.focus();
      });
      $('#codigoForm').addEventListener('submit', (ev) => {
        ev.preventDefault();
        const e = $('#errCodigo');
        e.textContent = '';
        ocupado($('#comprobarCodigo'), async () => {
          try {
            const x = await llamarReclamar('verify_claim_code', { p_claim: c.id, p_code: $('#codigoForm').code.value });
            toast(x?.resolved ? t('Ya eres el propietario de este negocio.') : t('Código comprobado. La revisamos a mano y te avisamos.'));
            navegar();
          } catch (x) { e.textContent = x.message; }
        });
      });
      $('#sinAcceso').onclick = () => ocupado($('#sinAcceso'), async () => {
        await llamar('claim_code_no_access', { p_claim: c.id });
        toast(t('La revisamos a mano y te avisamos.'));
        navegar();
      });
    }
    const r = $('#retirar');
    if (r) {
      r.onclick = () => ocupado(r, async () => {
        if (!await confirma({ titulo: t('¿Retirar la reclamación?'), texto: t('Dejaremos de revisarla. Podrás volver a enviarla cuando quieras.'), aceptar: t('Retirar la reclamación') })) return;
        await llamar('withdraw_business_claim', { p_id: c.id });
        toast(t('Reclamación retirada'));
        navegar();
      });
    }
    return;
  }

  const leeDocs = await llamar('ai_doc_review_on').catch(() => false);
  pinta(`${cabeza}
    <p class="muted">${esc(t('¿Lo llevas tú y la ficha la creó otra persona? Pide su propiedad: lo comprobamos a mano y te avisamos.'))}</p>
    <form class="formu" id="f" novalidate>
      <label>${esc(t('Tu cargo'))}
        <input name="rol" maxlength="60" required autocomplete="organization-title" placeholder="${esc(t('Propietaria, gerente, encargado…'))}"></label>
      <label>${esc(t('Teléfono del negocio'))}
        <input name="tel" type="tel" maxlength="25" autocomplete="tel"></label>
      <label>${esc(t('Correo del negocio'))}
        <input name="mail" type="email" maxlength="254" autocomplete="email"></label>
      <p class="muted">${esc(t('Al menos uno. Puede que lo usemos para comprobarlo.'))}</p>
      <fieldset><legend>${esc(t('Prueba'))}</legend>
        <p class="muted">${esc(t('Una foto o un PDF (licencia de apertura, factura a nombre del negocio, alta en Hacienda…) o cómo podemos comprobarlo. Basta con una.'))}</p>
        <div class="foto-fila">
          <img id="prev" alt="" hidden>
          <span id="pdf" class="muted" hidden></span>
          <label class="pill">${esc(t('Añadir una foto o un PDF'))}<input type="file" name="prueba" accept="image/*,application/pdf" hidden></label>
          <button type="button" class="linkbtn" id="quita" hidden>${esc(t('Quitar'))}</button>
        </div>
        <label>${esc(t('Cómo podemos comprobarlo'))} <small>${esc(t('(opcional si añades una foto)'))}</small>
          <textarea name="texto" rows="4" maxlength="1000" placeholder="${esc(t('Por ejemplo: «Soy la titular y el teléfono de la ficha es el mío».'))}"></textarea></label>
      </fieldset>
      ${leeDocs ? `<label class="check"><input type="checkbox" name="ia"> ${esc(t('Quiero que Claude, la IA de Anthropic (EE. UU. y otros países), lea mi documento para compararlo con la ficha y acabar antes. No se guarda lo que lee. Si no lo marcas, lo revisa una persona.'))}</label>` : ''}
      <label class="check"><input type="checkbox" name="decl"> ${esc(t('Declaro que los datos son ciertos y que puedo representar a este negocio.'))}</label>
      <p class="err" id="err" role="alert"></p>
      <button class="pill accent" id="enviar">${esc(t('Enviar la reclamación'))}</button>
      <p class="muted">${esc(t('Solo lo ve el equipo de Klendar. La prueba se borra 6 meses después de resolver la reclamación.'))}
        <a href="${I18N.web('/privacidad', '/en/privacy')}">${esc(t('Política de privacidad'))}</a></p>${notaLegal()}
    </form>`);

  const f = $('#f');
  const err = $('#err');
  const quita = $('#quita');
  f.prueba.addEventListener('change', () => {
    const a = f.prueba.files[0];
    const img = $('#prev');
    const pdf = $('#pdf');
    img.hidden = true; pdf.hidden = true;
    if (!a) { quita.hidden = true; return; }
    if (a.type === 'application/pdf') { pdf.textContent = a.name; pdf.hidden = false; } else { img.src = URL.createObjectURL(a); img.hidden = false; }
    quita.hidden = false;
  });
  quita.onclick = () => { f.prueba.value = ''; $('#prev').hidden = true; $('#pdf').hidden = true; quita.hidden = true; };

  f.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const rol = f.rol.value.trim();
    const tel = f.tel.value.trim();
    const mail = f.mail.value.trim();
    const texto = f.texto.value.trim();
    const archivo = f.prueba.files[0];
    const mal = rol.length < 2 ? 'invalid_role'
      : !tel && !mail ? 'contact_required'
        : tel && !TEL_RECLAMAR.test(tel) ? 'invalid_phone'
          : mail && !CORREO_OK.test(mail) ? 'invalid_email'
            : !archivo && texto.length < 20 ? 'proof_required'
              : texto && texto.length < 20 ? 'invalid_proof'
                : !f.decl.checked ? 'declaration_required' : null;
    if (mal) { err.textContent = amable(mal); return; }
    err.textContent = '';
    ocupado($('#enviar'), async () => {
      let ruta = null;
      let hayCodigo = null;
      try {
        ruta = await subePrueba(archivo);
        if (f.ia?.checked) await llamar('set_ai_consent', { p_granted: true, p_use: 'document_review' });
        hayCodigo = await llamarReclamar('claim_business', {
          p_business: id, p_role: rol, p_phone: tel || null, p_email: mail || null,
          p_proof_text: texto || null, p_proof_path: ruta, p_declaration: true,
        });
      } catch (e) {
        // La subida que no ha llegado a ir en una reclamación, fuera.
        if (ruta) sb.storage.from('business-claims').remove([ruta]).catch(() => {});
        throw e;
      }
      if (hayCodigo?.code) { navegar(); return; }
      hecho({
        titulo: t('Reclamación enviada'),
        // P07 (A-98): con propietario, se le avisa y tiene 7 días.
        texto: hayCodigo?.owner_notified
          ? t('Hemos avisado al propietario actual: le damos 7 días para contestar y después la revisamos. Te avisaremos con lo que decidamos.')
          : t('La revisamos a mano, normalmente en unos días. Te avisaremos con lo que decidamos.'),
        volver: ficha, volverTxt: t('Volver al sitio'),
        lista: '/cuenta', listaTxt: t('Tu cuenta'),
      });
    });
  });
};

// ── Denunciar ─────────────────────────────────────────────────────────────
// Con cuenta, `report_target` (como la app). Sin cuenta también se puede
// (DSA, art. 16): nombre y correo (salvo abuso sexual infantil), una
// explicación y la declaración de buena fe; va a la Edge Function
// `report-public`, que comprueba Turnstile si el entorno tiene clave. Desde
// el pie («Denunciar contenido ilegal») se llega sin contenido: se pide su
// dirección en Klendar.
const MOTIVOS = [
  ['spam', 'Spam o publicidad engañosa'],
  ['inappropriate', 'Contenido inapropiado u ofensivo'],
  ['misleading', 'La oferta no es como se anuncia'],
  ['closed', 'El negocio ya no existe o está cerrado'],
  ['illegal', 'Contenido ilegal'],
  ['child_abuse', 'Abuso sexual infantil'],
  ['other', 'Otro motivo'],
];
// Los motivos que tienen sentido en cada cosa, como en la app (report_sheet).
const MOTIVOS_DE = {
  offer: ['spam', 'inappropriate', 'misleading', 'closed', 'illegal', 'child_abuse', 'other'],
  business: ['spam', 'inappropriate', 'closed', 'illegal', 'child_abuse', 'other'],
  review: ['spam', 'inappropriate', 'illegal', 'child_abuse', 'other'],
  post: ['spam', 'inappropriate', 'illegal', 'child_abuse', 'other'],
  review_media: ['spam', 'inappropriate', 'illegal', 'child_abuse', 'other'],
  // «Pregúntale al local»: una pregunta de una ficha o la respuesta del negocio.
  question: ['spam', 'inappropriate', 'illegal', 'child_abuse', 'other'],
  question_answer: ['spam', 'inappropriate', 'illegal', 'child_abuse', 'other'],
};
const QUE_SE_DENUNCIA = {
  offer: 'Denunciar una publicación', business: 'Denunciar un negocio',
  review: 'Denunciar una reseña', post: 'Denunciar una novedad',
  // Una sola foto o un solo vídeo de una reseña (el «Denunciar» del visor).
  review_media: 'Denunciar una foto o un vídeo',
  question: 'Denunciar una pregunta',
  question_answer: 'Denunciar una respuesta',
};
// Lo que contesta `report-public` (y `report_public`), dicho para personas.
const ERR_DENUNCIA = {
  bad_target: 'Esa dirección no es de una publicación, un negocio, una reseña o una novedad de Klendar.',
  not_found: 'Ese contenido ya no existe (puede que ya lo hayan quitado).',
  bad_reason: 'Elige un motivo.',
  details_required: 'Explica por qué lo denuncias (al menos 10 caracteres).',
  details_too_long: 'La explicación es demasiado larga (máximo 2000 caracteres).',
  good_faith_required: 'Marca la declaración de buena fe para enviarla.',
  name_required: 'Escribe tu nombre.',
  name_too_long: 'El nombre es demasiado largo.',
  email_required: 'Escribe tu correo: es para contestarte.',
  email_invalid: 'Ese correo no parece válido',
  rate_limited: 'Has enviado varias denuncias seguidas. Espera un rato y vuelve a probar.',
  already_reported: 'Ya nos has denunciado este contenido hoy. Lo estamos revisando.',
  reports_blocked: 'Ahora no puedes enviar denuncias: te lo contamos en tus avisos. Si crees que es un error, escríbenos a info@klendar.app.',
  busy: 'Ahora mismo estamos recibiendo muchas denuncias. Prueba dentro de un rato o escríbenos a info@klendar.app.',
  captcha_failed: 'No hemos podido comprobar que no eres un robot. Vuelve a probar.',
};
const UUID_DENUNCIA = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/** Qué contenido es una dirección de Klendar: /o/<id>, /cartel/<id>
 * (publicación), /b/<nombre-o-id> (negocio; con #resena-<id> o
 * #novedad-<id>, esa reseña o novedad) o un enlace de «Denunciar».
 * `null` si no es de Klendar o no se entiende. */
async function contenidoDeUrl(texto) {
  let u;
  try { u = new URL(String(texto || '').trim()); } catch { return null; }
  const propio = u.host === location.host
    || /(^|\.)klendar\.app$|\.klendar-web\.pages\.dev$|^localhost$|^127\.0\.0\.1$/i.test(u.hostname);
  if (!/^https?:$/.test(u.protocol) || !propio) return null;
  const hash = decodeURIComponent(u.hash || '');
  const camino = u.pathname.replace(/^\/(?:en|ca|gl|eu|fr|de|it)(?=\/)/, '');
  let m = camino.match(new RegExp(`^/cuenta/denunciar/(offer|business|review_media|review|post|question_answer|question)/(${UUID_DENUNCIA})`, 'i'));
  if (m) return { tipo: m[1], id: m[2].toLowerCase() };
  m = camino.match(new RegExp(`^/(?:o|cartel|poster|widget)/(${UUID_DENUNCIA})`, 'i'));
  if (m) return { tipo: 'offer', id: m[1].toLowerCase() };
  m = camino.match(/^\/b\/([^/]+)/);
  if (!m) return null;
  const parte = hash.match(new RegExp(`^#(resena|novedad)-(${UUID_DENUNCIA})`, 'i'));
  if (parte) return { tipo: parte[1] === 'resena' ? 'review' : 'post', id: parte[2].toLowerCase() };
  const slug = decodeURIComponent(m[1]);
  if (new RegExp(`^${UUID_DENUNCIA}$`, 'i').test(slug)) return { tipo: 'business', id: slug.toLowerCase() };
  try {
    const fila = await llamar('resolve_business_slug', { p_slug: slug });
    const b = Array.isArray(fila) ? fila[0] : fila;
    return b?.id ? { tipo: 'business', id: b.id } : null;
  } catch { return null; }
}

/** El título de lo que se denuncia, para enseñarlo encima del formulario. */
async function queSeDenuncia(tipo, id) {
  if (tipo === 'offer') return queOferta(id);
  if (tipo === 'business') {
    try {
      const { data } = await sb.from('businesses').select('name, city').eq('id', id).maybeSingle();
      return data ? [data.name, data.city].filter(Boolean).join(' · ') : '';
    } catch { return ''; }
  }
  return '';
}

RUTAS.denunciar = async ([tipo, id], params) => {
  // `?detalle=`: lo que se sabe de qué se denuncia (desde la página de un
  // sorteo, «Sorteo: <premio>»), escrito ya en «Detalles».
  const detalle = String(params?.get('detalle') || '').slice(0, 200);
  const conContenido = Boolean(tipo || id);
  if (conContenido && (!QUE_SE_DENUNCIA[tipo] || !new RegExp(`^${UUID_DENUNCIA}$`, 'i').test(id || ''))) {
    pinta(pantallaVacia({ icono: 'link', titulo: t('Ese enlace no está completo.'), h: 'h1', botones: botonTuCuenta() }));
    return;
  }
  const volver = document.referrer && new URL(document.referrer).origin === location.origin
    && !new URL(document.referrer).pathname.match(/^\/cuenta(\/|$)/)
    ? document.referrer : (pre || '/');
  const que = conContenido ? await queSeDenuncia(tipo, id) : '';
  const ruta = conContenido ? `denunciar/${tipo}/${id}` : 'denunciar';
  const motivos = (lista) => MOTIVOS.filter(([v]) => lista.includes(v)).map(([v, l]) =>
    `<label class="check"><input type="radio" name="motivo" value="${v}"> ${esc(t(l))}</label>`).join('');
  const listaMotivos = MOTIVOS_DE[tipo] || MOTIVOS.map(([v]) => v);
  const campoUrl = conContenido ? '' : `
      <label>${esc(t('Dirección del contenido en Klendar'))}
        <small>${esc(t('Cópiala de la barra del navegador: klendar.app/o/… es una publicación y klendar.app/b/… un negocio. Para una reseña o una novedad, usa el enlace «Denunciar» que hay debajo de ella.'))}</small>
        <input name="url" type="url" inputmode="url" autocomplete="off" maxlength="500" placeholder="https://klendar.app/o/…"></label>`;
  const cabecera = `
    <h1>${esc(t(conContenido ? QUE_SE_DENUNCIA[tipo] : 'Denunciar contenido'))}</h1>
    ${que ? `<p class="denuncia-que"><b>${esc(que)}</b></p>` : ''}`;

  if (YO) {
    // P12 · A-43: «Contenido ilegal» pide explicación (10 caracteres) y la
    // declaración de buena fe, como sin cuenta; una sola denuncia abierta por
    // persona y contenido («Ya nos lo has denunciado»).
    pinta(`${cabecera}
    <p class="muted">${esc(t('Cuéntanos qué pasa. Lo revisamos lo antes posible y nadie sabrá que has sido tú.'))}</p>
    <form class="formu" id="f" novalidate>${campoUrl}
      <fieldset class="motivos" id="motivos"><legend>${esc(t('Motivo'))}</legend>${motivos(listaMotivos)}</fieldset>
      <label>${esc(t('Detalles'))} <small id="det-opc">${esc(t('(opcional)'))}</small>
        <small id="det-ilegal" hidden>${esc(t('Qué es exactamente y por qué crees que es ilegal o incumple las normas. Si es ilegal, di qué ley crees que incumple si lo sabes.'))}</small>
        <textarea name="det" rows="4" maxlength="2000">${esc(detalle ? `${detalle}
` : '')}</textarea></label>
      <label class="check" id="fe-ilegal" hidden><input type="checkbox" name="fe"> ${esc(t('Declaro de buena fe que la información y las afirmaciones de esta denuncia son exactas y completas.'))}</label>
      <p class="err" id="err" role="alert"></p>
      <button class="pill accent" id="enviar">${esc(t('Enviar denuncia'))}</button>
    </form>
    <p class="muted pie-form"><a href="/cuenta/denuncias">${esc(t('Tus denuncias'))}</a></p>`);
    const f = $('#f');
    const el = f.elements;
    const ilegal = () => f.motivo.value === 'illegal';
    $('#motivos').addEventListener('change', () => {
      $('#det-opc').hidden = ilegal();
      $('#det-ilegal').hidden = !ilegal();
      $('#fe-ilegal').hidden = !ilegal();
      if (!ilegal()) KL_CAMPO(el.det, null);
    });
    f.addEventListener('submit', (ev) => {
      ev.preventDefault();
      if (!f.motivo.value) { $('#err').textContent = t('Elige un motivo.'); return; }
      $('#err').textContent = '';
      const det = el.det.value.trim();
      if (ilegal() && det.length < 10) { KL_CAMPO(el.det, t(ERR_DENUNCIA.details_required)); el.det.focus(); return; }
      KL_CAMPO(el.det, null);
      if (ilegal() && !el.fe.checked) { $('#err').textContent = t(ERR_DENUNCIA.good_faith_required); el.fe.focus(); return; }
      ocupado($('#enviar'), async () => {
        const destino = conContenido ? { tipo, id } : await contenidoDeUrl(f.elements.url.value);
        if (!destino) { KL_CAMPO(f.elements.url, t(ERR_DENUNCIA.bad_target)); f.elements.url.focus(); return; }
        const args = { p_type: destino.tipo, p_id: destino.id, p_reason: f.motivo.value, p_details: det || null };
        try {
          // Sin la migración 20261299801920 de la app, la base no conoce `p_good_faith`: como antes.
          try { await llamar('report_target', { ...args, p_good_faith: ilegal() ? el.fe.checked : null }); } catch (e) {
            if (!/Could not find the function|PGRST202/i.test(`${e.clave || ''} ${e.message || ''}`)) throw e;
            await llamar('report_target', args);
          }
        } catch (e) {
          const clave = e.clave || '';
          if (clave === 'already_reported') { $('#err').textContent = t('Ya nos lo has denunciado y lo estamos revisando. Lo ves en «Tus denuncias».'); return; }
          if (clave === 'details_required' || clave === 'details_too_long') { KL_CAMPO(el.det, t(ERR_DENUNCIA[clave])); el.det.focus(); return; }
          if (clave === 'good_faith_required') { $('#err').textContent = t(ERR_DENUNCIA.good_faith_required); return; }
          throw e;
        }
        hecho({
          titulo: t('Denuncia enviada'),
          texto: t('Gracias por avisar. Si hace falta, lo quitamos y hablamos con quien lo publicó.'),
          volver, volverTxt: t('Volver'),
          lista: '/cuenta', listaTxt: t('Tu cuenta'),
        });
      });
    });
    return;
  }

  // ── Sin cuenta ──
  pinta(`${cabecera}
    <p class="muted">${esc(t('Cualquiera puede avisarnos de algo que crea ilegal o que incumpla las Normas de la comunidad, tenga cuenta o no. Lo revisa una persona del equipo y te contamos qué hemos decidido.'))}</p>
    <p class="muted">${esc(t('¿Tienes cuenta?'))} <a href="/cuenta/entrar?siguiente=${encodeURIComponent(ruta)}">${esc(t('Entra y denúncialo con ella'))}</a>.</p>
    <form class="formu" id="f" novalidate>${campoUrl}
      <fieldset class="motivos" id="motivos"><legend>${esc(t('Motivo'))}</legend>${motivos(listaMotivos)}</fieldset>
      <label>${esc(t('Explica por qué lo denuncias'))}
        <small>${esc(t('Qué es exactamente y por qué crees que es ilegal o incumple las normas. Si es ilegal, di qué ley crees que incumple si lo sabes.'))}</small>
        <textarea name="det" rows="5" minlength="10" maxlength="2000" required>${esc(detalle ? `${detalle}
` : '')}</textarea></label>
      <label>${esc(t('Tu nombre'))} <small data-opc hidden>${esc(t('(opcional)'))}</small>
        <input name="nombre" autocomplete="name" maxlength="120"></label>
      <label>${esc(t('Tu correo'))} <small data-opc hidden>${esc(t('(opcional)'))}</small>
        <small>${esc(t('Para confirmarte que la hemos recibido y contarte qué decidimos.'))}</small>
        <input name="correo" type="email" autocomplete="email" maxlength="254"></label>
      <p class="muted pie-form" id="csam" hidden>${esc(t('En una denuncia por abuso sexual infantil, tu nombre y tu correo son opcionales. Si nos dejas el correo, te contaremos qué hemos hecho.'))}</p>
      <label class="check"><input type="checkbox" name="fe"> ${esc(t('Declaro de buena fe que la información y las afirmaciones de esta denuncia son exactas y completas.'))}</label>
      <p class="muted pie-form">${esc(t('Usamos tu nombre y tu correo solo para tramitar la denuncia y contestarte; no se los damos a quien publicó el contenido.'))}
        <a href="${I18N.web('/privacidad', '/en/privacy')}" target="_blank">${esc(t('Política de privacidad'))}</a></p>${notaLegal()}
      <p class="err" id="err" role="alert"></p>
      ${HUECO_CAPTCHA}
      <button class="pill accent" id="enviar">${esc(t('Enviar denuncia'))}</button>
    </form>
    <p class="muted pie-form">${esc(t('Si alguien está en peligro ahora mismo, llama al 112.'))}</p>`);
  // Turnstile, por adelantado: al pulsar, el token suele estar ya listo.
  preCaptcha();
  const f = $('#f');
  const el = f.elements;
  // Abuso sexual infantil: nombre y correo pasan a ser opcionales (art. 16.2.c).
  const alCambiarMotivo = () => {
    const opcional = f.motivo.value === 'child_abuse';
    $$('[data-opc]', f).forEach((s) => { s.hidden = !opcional; });
    $('#csam').hidden = !opcional;
    if (opcional) { KL_CAMPO(el.nombre, null); KL_CAMPO(el.correo, null); }
  };
  $('#motivos').addEventListener('change', alCambiarMotivo);

  f.addEventListener('submit', (ev) => {
    ev.preventDefault();
    $('#err').textContent = '';
    const opcional = f.motivo.value === 'child_abuse';
    const nombre = el.nombre.value.trim();
    const correo = el.correo.value.trim();
    const det = el.det.value.trim();
    const fallos = [];
    if (el.url) {
      const v = el.url.value.trim();
      KL_CAMPO(el.url, v ? null : t('Obligatorio'));
      if (!v) fallos.push(el.url);
    }
    if (!f.motivo.value) { $('#err').textContent = t('Elige un motivo.'); fallos.push($('#motivos input')); }
    KL_CAMPO(el.det, det.length >= 10 ? null : t(ERR_DENUNCIA.details_required));
    if (det.length < 10) fallos.push(el.det);
    KL_CAMPO(el.nombre, nombre || opcional ? null : t(ERR_DENUNCIA.name_required));
    if (!nombre && !opcional) fallos.push(el.nombre);
    const correoMal = correo ? !CORREO_OK.test(correo) : !opcional;
    KL_CAMPO(el.correo, correoMal ? t(correo ? ERR_DENUNCIA.email_invalid : ERR_DENUNCIA.email_required) : null);
    if (correoMal) fallos.push(el.correo);
    if (!el.fe.checked && !fallos.length) $('#err').textContent = t(ERR_DENUNCIA.good_faith_required);
    if (!el.fe.checked) fallos.push(el.fe);
    if (fallos.length) { fallos[0]?.focus(); return; }

    ocupado($('#enviar'), async () => {
      const destino = conContenido ? { tipo, id } : await contenidoDeUrl(el.url.value);
      if (!destino) { KL_CAMPO(el.url, t(ERR_DENUNCIA.bad_target)); el.url.focus(); return; }
      const robot = await sinRobots();
      if (robot.error) { $('#err').textContent = errAuth(robot.error); return; }
      let res;
      let datos = null;
      try {
        res = await fetch(`${window.KLENDAR_ENV.url}/functions/v1/report-public`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: window.KLENDAR_ENV.key },
          body: JSON.stringify({
            type: destino.tipo, id: destino.id, reason: f.motivo.value, details: det,
            name: nombre || null, email: correo || null, lang: LANG,
            good_faith: el.fe.checked, captcha: robot.token || null,
          }),
        });
        datos = await res.json().catch(() => null);
      } catch (e) {
        throw new Error(amable(e.message));
      }
      if (!res.ok || !datos?.ok) {
        const clave = datos?.error || '';
        const campo = { name_required: el.nombre, name_too_long: el.nombre, email_required: el.correo, email_invalid: el.correo, details_required: el.det, details_too_long: el.det }[clave]
          || (!conContenido && ['bad_target', 'not_found'].includes(clave) ? el.url : null);
        const msg = ERR_DENUNCIA[clave] ? t(ERR_DENUNCIA[clave]) : amable(clave);
        if (campo) { KL_CAMPO(campo, msg); campo.focus(); } else $('#err').textContent = msg;
        return;
      }
      const ref = datos.ref ? (EN ? ` Your reference: ${datos.ref}.` : ` Tu referencia: ${datos.ref}.`) : '';
      hecho({
        titulo: t('Denuncia enviada'),
        texto: (datos.ack
          ? t('Te hemos mandado un correo para confirmarlo (mira también en spam). Te escribiremos con lo que decidamos.')
          : t('La revisaremos lo antes posible. Gracias por avisar.')) + ref,
        volver, volverTxt: t('Volver'),
        lista: '/cuenta/denunciar', listaTxt: t('Denunciar otra cosa'),
      });
    });
  });
};

// ── Tus denuncias (P12 · A-173) ─────────────────────────────────────────────
// Lo que la persona ha denunciado con su cuenta y cómo ha acabado; mientras
// esté abierta, «Retirar la denuncia» (no cuenta en su contra). Como la app
// (`my_reports_screen.dart`). Sin la migración 20261299801920 de la app,
// `my_reports` no existe y sale la pantalla vacía.
const ESTADO_MI_DENUNCIA = {
  open: 'Abierta: la estamos revisando',
  withdrawn: 'Retirada por ti',
  gone: 'Ya no estaba en Klendar',
  removed: 'Lo hemos retirado',
  kept: 'Lo hemos revisado y sigue publicado',
};
RUTAS.denuncias = async () => {
  if (!exigeSesion('denuncias')) return;
  const filas = [];
  let hayMas = false;
  const parte = async () => {
    const ultima = filas[filas.length - 1];
    const d = await llamar('my_reports', { p_limit: 30, p_before: ultima ? ultima.created_at : null });
    filas.push(...(d?.rows || []));
    hayMas = !!d?.has_more;
  };
  try { await parte(); } catch {
    pinta(pantallaVacia({ icono: 'description', titulo: t('Tus denuncias'), h: 'h1', texto: t('No has denunciado nada.'), botones: botonTuCuenta() }));
    return;
  }
  const dia = (iso) => fecha(iso, { day: 'numeric', month: 'long', year: 'numeric' });
  const motivo = (r) => t((MOTIVOS.find(([v]) => v === r) || [r, r])[1]);
  const pintaLista = () => {
    pinta(`
    <p class="crumbs"><a href="/cuenta/ajustes#sec-privacidad">${esc(t('Ajustes'))}</a></p>
    <h1>${esc(t('Tus denuncias'))}</h1>
    <p class="muted">${esc(t('Lo que has denunciado con tu cuenta y cómo ha acabado. Si denunciaste algo por error, puedes retirar la denuncia mientras la revisamos: no cuenta en tu contra.'))}</p>
    ${filas.length ? `<div class="lista">${filas.map((x) => `
      <div class="fila fila-dato"><span class="fila-t">
        <b>${esc(x.title || t(QUE_SE_DENUNCIA[x.target_type] || 'Denunciar contenido'))}</b>
        <small>${esc([x.business, motivo(x.reason), dia(x.created_at), x.ref ? `ref. ${x.ref}` : ''].filter(Boolean).join(' · '))}</small>
        <small>${esc(t(ESTADO_MI_DENUNCIA[x.outcome] || ESTADO_MI_DENUNCIA.open))}</small>
        ${x.can_withdraw ? `<button type="button" class="pill" data-retira="${esc(x.id)}">${esc(t('Retirar la denuncia'))}</button>` : ''}
      </span></div>`).join('')}</div>
      ${hayMas ? `<p class="ver-mas"><button type="button" class="pill" id="den-mas">${esc(t('Ver más'))}</button></p>` : ''}`
    : `<p class="muted">${esc(t('No has denunciado nada.'))}</p>`}`);
    $('#den-mas')?.addEventListener('click', () => ocupado($('#den-mas'), async () => { await parte(); pintaLista(); }));
    for (const b of document.querySelectorAll('[data-retira]')) {
      b.addEventListener('click', async () => {
        if (!(await confirma({ titulo: t('Retirar la denuncia'), texto: t('La cerramos sin decidir nada y no cuenta en tu contra. Si vuelves a verlo mal, puedes denunciarlo otra vez.'), aceptar: t('Retirar') }))) return;
        b.disabled = true;
        try {
          await llamar('withdraw_my_report', { p_id: b.dataset.retira });
          const x = filas.find((f) => f.id === b.dataset.retira);
          if (x) { x.outcome = 'withdrawn'; x.can_withdraw = false; }
          toast(t('Denuncia retirada'));
          pintaLista();
        } catch (e) {
          b.disabled = false;
          toast(e.clave === 'already_resolved' ? t('Ya la hemos decidido: no se puede retirar.') : e.message, true);
        }
      });
    }
  };
  pintaLista();
};

// ── Bloquear a una persona ────────────────────────────────────────────────
// Desde su reseña (ficha pública), la lista de amigos o una invitación. Deja
// de ver sus reseñas, deja de ser su amigo, no se ven en «quién va» ni
// pueden invitarse. No se le avisa. Se deshace en Ajustes → Privacidad.
/** «¿Bloquear a X?» con lo que pasa. `true` si se confirma. */
function confirmaBloqueo(nombre) {
  return confirma({
    titulo: nombre
      ? (EN ? `Block ${nombre}?` : `¿Bloquear a ${nombre}?`)
      : t('¿Bloquear a esta persona?'),
    texto: t('Dejarás de ver sus reseñas. Si es tu amigo, dejará de serlo: no verás a qué planes va, no podrá invitarte ni volver con tu enlace. No le avisamos. Lo puedes deshacer en Ajustes → Privacidad y datos.'),
    aceptar: t('Bloquear'),
    peligro: true,
  });
}

/** `block_user` con el error del tope dicho como en la app (`blockTooMany`):
 * `too_many` no va en ERRORES, que otras pantallas lo usan con otro sentido. */
async function bloqueaUsuario(id) {
  try { await llamar('block_user', { p_user: id }); } catch (e) {
    if (e.clave === 'too_many') throw new Error(t('Has bloqueado a demasiadas personas. Desbloquea a alguien en Ajustes → Privacidad y datos.'));
    throw e;
  }
}

RUTAS.bloquear = async ([id]) => {
  if (!/^[0-9a-f-]{36}$/i.test(id || '')) {
    pinta(pantallaVacia({ icono: 'link', titulo: t('Ese enlace no está completo.'), h: 'h1', botones: botonTuCuenta() }));
    return;
  }
  if (!exigeSesion(`bloquear/${id}`)) return;
  const volver = document.referrer && new URL(document.referrer).origin === location.origin
    ? document.referrer : (pre || '/');
  if (id === YO.id) {
    pinta(pantallaVacia({ icono: 'block', titulo: t('No puedes bloquearte a ti.'), h: 'h1', botones: botonTuCuenta() }));
    return;
  }
  pinta(`
    <div class="ticket">
      <p class="hecho-ic" aria-hidden="true">${ic('block')}</p>
      <h1>${esc(t('¿Bloquear a esta persona?'))}</h1>
      <p class="muted">${esc(t('Dejarás de ver sus reseñas. Si es tu amigo, dejará de serlo: no verás a qué planes va, no podrá invitarte ni volver con tu enlace. No le avisamos. Lo puedes deshacer en Ajustes → Privacidad y datos.'))}</p>
      <p class="acciones">
        <button type="button" class="pill peligro-lleno" id="bloquear">${esc(t('Bloquear'))}</button>
        <a class="pill" href="${esc(volver)}">${esc(t('Cancelar'))}</a>
      </p>
    </div>`);
  $('#bloquear').onclick = (ev) => ocupado(ev.currentTarget, async () => {
    await bloqueaUsuario(id);
    hecho({
      titulo: t('Persona bloqueada'),
      texto: t('Ya no verás sus reseñas. Si cambias de idea, desbloquéala en Ajustes → Privacidad y datos.'),
      volver, volverTxt: t('Volver'),
      lista: '/cuenta/ajustes', listaTxt: t('Ajustes'),
    });
  });
};

/** Ajustes › Personas bloqueadas: la lista, con «Desbloquear». */
async function pintaBloqueadas() {
  const caja = $('#lista-bloqueadas');
  if (!caja) return;
  let lista = [];
  // `anonymous`: bloqueadas desde una pregunta en la app (no se sabe quién son).
  let anonimas = [];
  try {
    const r = await llamar('my_blocks', {});
    lista = r.blocks || [];
    anonimas = r.anonymous || [];
  } catch { caja.textContent = t('No se ha podido cargar.'); return; }
  if (!caja.isConnected) return;
  if (!lista.length && !anonimas.length) { caja.textContent = t('No has bloqueado a nadie. Se hace desde una reseña, tu lista de amigos o una invitación.'); return; }
  caja.innerHTML = `<ul class="bloqueadas">${lista.map((p) => `<li>
      <span><b>${esc(p.name || t('Usuario de Klendar'))}</b> <small class="muted">${esc(`${t('Desde el')} ${fecha(p.since, { day: 'numeric', month: 'long', year: 'numeric' })}`)}</small></span>
      <button type="button" class="linkbtn" data-desbloquear="${esc(p.id)}" data-nombre="${esc(p.name || t('Usuario de Klendar'))}">${esc(t('Desbloquear'))}</button>
    </li>`).join('')}${anonimas.map((p) => `<li>
      <span><b>${esc(p.business ? (EN ? `Someone who asked at ${p.business}` : `Alguien que preguntó en ${p.business}`) : t('Alguien que hizo una pregunta'))}</b> <small class="muted">${esc(`${t('Desde el')} ${fecha(p.since, { day: 'numeric', month: 'long', year: 'numeric' })}`)}</small></span>
      <button type="button" class="linkbtn" data-desbloquear-anonima="${esc(p.id)}">${esc(t('Desbloquear'))}</button>
    </li>`).join('')}</ul>`;
  I18N.translate(caja);
  $$('[data-desbloquear-anonima]', caja).forEach((b) => b.addEventListener('click', async () => {
    if (!(await confirma({
      titulo: t('¿Desbloquear a esta persona?'),
      texto: t('Volverás a ver sus preguntas. No le avisamos.'),
      aceptar: t('Desbloquear'),
    }))) return;
    b.disabled = true;
    try {
      await llamar('unblock_question_author', { p_id: b.dataset.desbloquearAnonima });
      toast(t('Desbloqueada'));
      pintaBloqueadas();
    } catch (e) { toast(e.message, true); if (b.isConnected) b.disabled = false; }
  }));
  $$('[data-desbloquear]', caja).forEach((b) => b.addEventListener('click', async () => {
    const nombre = b.dataset.nombre;
    if (!(await confirma({
      titulo: EN ? `Unblock ${nombre}?` : `¿Desbloquear a ${nombre}?`,
      texto: t('Volverás a ver sus reseñas. No vuelve a tus amigos: si quieres, abre su enlace de amigo.'),
      aceptar: t('Desbloquear'),
    }))) return;
    b.disabled = true;
    try {
      await llamar('unblock_user', { p_user: b.dataset.desbloquear });
      toast(EN ? `You've unblocked ${nombre}` : `Has desbloqueado a ${nombre}`);
      pintaBloqueadas();
    } catch (e) { toast(e.message, true); if (b.isConnected) b.disabled = false; }
  }));
}

// ── Un último paso ────────────────────────────────────────────────────────
RUTAS['ultimo-paso'] = async (_p, params) => {
  if (!exigeSesion('ultimo-paso')) return;
  const siguiente = params.get('siguiente') || '';
  // Solo se vuelve a sitios de esta misma web (nunca a una dirección de fuera).
  const volverSeguro = rutaInterna(new URLSearchParams(location.search).get('volver'));
  if (!(await faltaConsentimiento())) {
    if (volverSeguro) { location.href = volverSeguro; return; }
    vuelve(siguiente === 'ultimo-paso' ? '' : siguiente);
    return;
  }
  const salir = async () => {
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    CONSENTIMIENTO = { ...SIN_PASOS };
    location.href = (pre || '/');
  };
  // No se ha podido comprobar la cuenta (sin red o un error) y este navegador
  // nunca la vio completa (A-07): no se da paso, como la app.
  if (CONSENTIMIENTO.error) {
    pinta(`
      <div class="ticket" style="text-align:left">
        <h1>${esc(t('No hemos podido comprobar tu cuenta'))}</h1>
        <p class="muted">${esc(t('Para terminar de entrar hace falta conexión. Prueba otra vez en un momento.'))}</p>
        <p class="acciones"><button class="pill accent" id="otra-vez">${esc(t('Reintentar'))}</button>
          <button class="pill" id="salir">${esc(t('Cerrar sesión'))}</button></p>
      </div>`);
    $('#otra-vez').addEventListener('click', (ev) => {
      ocupado(ev.currentTarget, async () => {
        CONSENTIMIENTO = { ...SIN_PASOS };
        if (!(await faltaConsentimiento())) { vuelve(siguiente === 'ultimo-paso' ? '' : siguiente); return; }
        await RUTAS['ultimo-paso'](_p, params);
      });
    });
    $('#salir').onclick = salir;
    return;
  }
  // «Eliminar mi cuenta», también al crearla (A-08). La que aún se está
  // creando (sin términos o sin fecha, de menos de un día y sin negocio ni
  // equipo) se borra sin más con discard_unfinished_signup; si la base no la
  // borra (es de antes, tiene un negocio…), como en Ajustes: «Confirma que
  // eres tú» y delete_my_account.
  const eliminada = pintaCuentaEliminada;
  /** Borra el alta a medias: true si ya no está, false si la base no la
   * borra y null sin red. Sin la migración de P02 la función no dice nada:
   * entonces se mira si la cuenta sigue. */
  const descarta = async () => {
    try {
      const r = await llamar('discard_unfinished_signup', {});
      if (typeof r === 'boolean') return r;
      return !(await llamar('my_consents', {}));
    } catch { return null; }
  };
  // El mismo flujo que en Ajustes (P04 · A-35).
  const borrarEntera = (boton) => eliminarMiCuenta(boton, { puerta: true });
  const borrarAlta = async (boton) => {
    if (!CONSENTIMIENTO.alta || CONSENTIMIENTO.antigua) { await borrarEntera(boton); return; }
    if (!(await confirma({
      titulo: t('¿Eliminar la cuenta?'),
      texto: t('Aún no has terminado de crearla. Se borra ahora y no se guarda nada.'),
      aceptar: t('Eliminar'),
      peligro: true,
    }))) return;
    ocupado(boton, async () => {
      const r = await descarta();
      if (r === null) throw new Error(amable(''));
      if (r === false) { await borrarEntera(boton); return; }
      await saleSinPintar();
      eliminada();
    });
  };
  // «¿Cómo te llamas?», antes que lo demás (como en la app): la cuenta no
  // tiene nombre (entró con un código por correo, o Apple no lo dio). Al
  // crearla hay que ponerlo; una cuenta de antes lo ve una vez, con «Ahora no».
  if (CONSENTIMIENTO.nombre) {
    // Al crear la cuenta el nombre es obligatorio; una cuenta de antes (más
    // de un día) puede decir «Ahora no» aunque le falte la fecha (A-175).
    const alta = CONSENTIMIENTO.alta && !CONSENTIMIENTO.antigua;
    pinta(`
      <div class="ticket" style="text-align:left">
        <h1>${esc(t('¿Cómo te llamas?'))}</h1>
        <p class="muted">${esc(t('Es lo que verán tus amigos y quien lea tus reseñas. Nunca enseñamos tu correo.'))}</p>
        <form id="fn" class="formu" novalidate>
          <label>${esc(t('Nombre'))}<input name="name" autocomplete="name" maxlength="100" required value="${esc(nombreSugerido(YO.user_metadata))}"></label>
          <p id="err" class="err" role="alert"></p>
          <button class="pill accent" id="seguir">${esc(t('Continuar'))}</button>
        </form>
        <p>${alta
          ? `<button class="linkbtn" id="salir">${esc(t('Cerrar sesión'))}</button>`
          : `<button class="linkbtn" id="ahora-no">${esc(t('Ahora no'))}</button>`}</p>
      </div>`);
    const fn = $('#fn');
    if (!fn.elements.name.value) fn.elements.name.focus();
    const sigue = () => {
      CONSENTIMIENTO = { ...CONSENTIMIENTO, nombre: false };
      RUTAS['ultimo-paso'](_p, params);
    };
    fn.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const err = $('#err');
      err.textContent = '';
      if (!validaForm(fn, { name: VALIDA.nombre })) return;
      const nombre = fn.elements.name.value.trim();
      ocupado($('#seguir'), async () => {
        // Sin insultos ni palabras malsonantes (la base lo vuelve a mirar).
        let sirve = true;
        try { sirve = (await sb.rpc('display_name_allowed', { p_name: nombre })).data !== false; } catch { /* sin red: lo mira la base */ }
        if (!sirve) { err.textContent = t(ERRORES.offensive_name); return; }
        try { await guardaNombrePublico(nombre); } catch (e) { err.textContent = e.message; return; }
        sigue();
      });
    });
    $('#salir')?.addEventListener('click', salir);
    $('#ahora-no')?.addEventListener('click', (ev) => {
      ocupado(ev.currentTarget, async () => {
        await llamar('skip_name_prompt', {});
        sigue();
      });
    });
    I18N.translate(view);
    return;
  }
  // Ya los aceptó, pero una versión anterior (y sabemos su fecha, que
  // `accept_terms` necesita): solo aceptar la nueva, salir o eliminar la cuenta.
  if (CONSENTIMIENTO.nueva && CONSENTIMIENTO.fecha) {
    // Cada texto en su dirección de verdad en el idioma de la web (/ca/termes,
    // /fr/conditions…), como app.js; con el prefijo del idioma y la palabra española salía /ca/terminos, 404.
    const doc = (es, en, texto) => `<li><a href="${I18N.web(es, en)}" target="_blank" rel="noopener">${esc(t(texto))}</a></li>`;
    pinta(`
      <div class="ticket" style="text-align:left">
        <h1>${esc(t('Hemos actualizado los términos y la privacidad'))}</h1>
        <p class="muted">${esc(t('Hemos cambiado los términos de uso y la política de privacidad. Léelos y, si estás de acuerdo, acéptalos para seguir usando Klendar.'))}</p>
        ${CONSENTIMIENTO.cambios ? `<h2>${esc(t('Qué cambia'))}</h2><p>${esc(CONSENTIMIENTO.cambios)}</p>` : ''}
        <ul class="docs-legales">
          ${doc('/terminos', '/en/terms', 'Términos de uso')}
          ${doc('/privacidad', '/en/privacy', 'Política de privacidad')}
          ${/^\/panel([/?#]|$)/.test(volverSeguro) ? doc('/negocios', '/en/business-terms', 'Condiciones para negocios') : ''}
        </ul>${notaLegal()}
        <p id="err" class="err" role="alert"></p>
        <p class="acciones"><button class="pill accent" id="seguir">${esc(t('Aceptar y seguir'))}</button></p>
        <p class="muted">${esc(t('Si no estás de acuerdo, puedes cerrar sesión o eliminar tu cuenta.'))}</p>
        <p class="acciones"><button class="pill" id="salir">${esc(t('Cerrar sesión'))}</button></p>
        <p class="muted">${esc(t('Si cierras sesión, lo que tienes reservado sigue en pie. Te lo volveremos a preguntar al entrar.'))}</p>
        <p class="acciones"><button class="pill" id="descargar">${esc(t('Descargar mis datos'))}</button>
          <button class="pill peligro" id="borrar">${esc(t('Eliminar mi cuenta'))}</button></p>
      </div>`);
    // Llevarse los datos antes de irse (A-33): lo mismo que en «Tus datos».
    $('#descargar').addEventListener('click', (ev) => ocupado(ev.currentTarget, descargaMisDatos));
    $('#seguir').addEventListener('click', (ev) => {
      ocupado(ev.currentTarget, async () => {
        await llamar('accept_terms', { p_version: CONSENTIMIENTO.vigente || TERMINOS_VERSION, p_birth_date: null });
        CONSENTIMIENTO = { ...CONSENTIMIENTO, ok: true, nueva: false };
        toast(t('¡Listo! Ya puedes usar Klendar.'));
        if (volverSeguro) { location.href = volverSeguro; return; }
        vuelve(siguiente === 'ultimo-paso' ? '' : siguiente);
      });
    });
    $('#salir').onclick = salir;
    $('#borrar').addEventListener('click', (ev) => borrarEntera(ev.currentTarget));
    return;
  }
  const pideFecha = !CONSENTIMIENTO.fecha;
  pinta(`
    <div class="ticket" style="text-align:left">
      <h1>${esc(t('Un último paso'))}</h1>
      <p class="muted">${esc(t(pideFecha
        ? 'Para usar Klendar hay que tener 18 años o más y aceptar los términos. Solo te lo preguntamos una vez.'
        : 'Para seguir usando Klendar, acepta los términos y la política de privacidad. Solo te lo preguntamos una vez.'))}</p>
      ${pideFecha && CONSENTIMIENTO.plazo ? `<p id="plazo-fecha"><strong>${esc(t('Si no la pones antes del {fecha}, borraremos tu cuenta y no se podrá recuperar.')
        .replace('{fecha}', fecha(CONSENTIMIENTO.plazo, { day: 'numeric', month: 'long', year: 'numeric' })))}</strong></p>` : ''}
      ${CONSENTIMIENTO.nueva && CONSENTIMIENTO.cambios ? `<h2>${esc(t('Qué cambia'))}</h2><p>${esc(CONSENTIMIENTO.cambios)}</p>` : ''}
      <form id="f" class="formu" novalidate>
        ${pideFecha ? `<label>${esc(t('Fecha de nacimiento'))}${campoNacimiento()}</label>` : ''}
        ${casillaTerminos()}
        <p id="err" class="err" role="alert"></p>
        <button class="pill accent" id="seguir">${esc(t('Continuar'))}</button>
      </form>
      <p class="acciones"><button class="pill" id="salir">${esc(t('Cerrar sesión'))}</button>
        <button class="pill peligro" id="borrar">${esc(t('Eliminar mi cuenta'))}</button></p>
    </div>`);
  const f = $('#f');
  // Menor de 18 (A-08): la cuenta a medias se borra (como la app), sin pedir
  // antes los términos. Si la base no la borra (tiene un negocio, es de un
  // equipo), se dice y no se cierra la sesión.
  const menor = async () => {
    const r = await descarta();
    if (r === false) { $('#err').textContent = t('Tu cuenta tiene un negocio o es de un equipo, así que no la hemos eliminado: escríbenos a info@klendar.app.'); return; }
    await saleSinPintar();
    CONSENTIMIENTO = { ...SIN_PASOS };
    pinta(`
      <div class="ticket" style="text-align:left">
        <h1>${esc(t(ERRORES.too_young))}</h1>
        <p>${esc(t('No hemos guardado tu cuenta ni tu fecha de nacimiento.'))}</p>
        <p><a class="pill" href="${esc(pre || '/')}">${esc(t('Volver al inicio'))}</a></p>
      </div>`);
  };
  activaNacimiento(f.elements.birth);
  casillaNovedades(f);
  f.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const err = $('#err');
    err.textContent = '';
    const escrita = pideFecha ? isoDeFecha(f.birth.value) : '';
    if (escrita && escrita >= `${new Date().getFullYear() - 110}-01-01` && escrita <= hoyISO() && edadDe(escrita) < 18) {
      ocupado($('#seguir'), menor);
      return;
    }
    if (!validaForm(f, { ...(pideFecha ? { birth: VALIDA.nacimiento } : {}), terms: VALIDA.terminos })) return;
    const nac = pideFecha ? isoDeFecha(f.birth.value) : null;
    ocupado($('#seguir'), async () => {
      try {
        await llamar('accept_terms', { p_version: CONSENTIMIENTO.vigente || TERMINOS_VERSION, p_birth_date: nac });
      } catch (e) {
        // Menor de 18 (TANDA 2): la cuenta a medias se borra y se cierra la
        // sesión; no se queda ni la fecha (sin la función, la borra la base
        // como mucho en 24 horas).
        if (!pideFecha || !/too_young/.test(e.clave || '')) throw e;
        await menor();
        return;
      }
      if (f.marketing.checked) {
        await llamar('set_marketing_consent', { p_value: true });
        // R2 (P-14): con news_push encendido la casilla da los dos permisos.
        if (f.marketing.dataset.push === '1') await llamar('set_marketing_push_consent', { p_value: true });
      }
      CONSENTIMIENTO = { ...CONSENTIMIENTO, id: YO.id, ok: true, fecha: true, nueva: false };
      toast(t('¡Listo! Ya puedes usar Klendar.'));
      if (volverSeguro) { location.href = volverSeguro; return; }
      vuelve(siguiente === 'ultimo-paso' ? '' : siguiente);
    });
  });
  $('#salir').onclick = salir;
  $('#borrar').addEventListener('click', (ev) => borrarAlta(ev.currentTarget));
};

RUTAS.avisos = (...a) => RUTAS.notificaciones(...a); // enlaces antiguos

// ── Invitaciones ──────────────────────────────────────────────────────────
// Un negocio te invita a su equipo (o a ser su propietario, o su RRPP) y
// decides tú (antes, con cuenta, entrabas sin que se te preguntara). Como
// «Invitaciones» en la app. Las de RRPP las pinta assets/cuenta/rrpp.js.
RUTAS.invitaciones = async () => {
  if (!exigeSesion('invitaciones')) return;
  const [lista, traspasos, deRrpp] = await Promise.all([
    llamar('my_team_invites', {}),
    llamar('my_business_transfers', {}).catch(() => []),
    llamar('my_promoter_invites', {}).catch(() => []),
  ]);
  const papel = (r) => (r === 'manager' ? t('encargado') : t('empleado'));
  const dia = (s) => new Date(s).toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric' });
  pinta(`
    <p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a></p>
    <h1>${esc(t('Invitaciones'))}</h1>
    ${(traspasos || []).length ? `<div class="invitaciones-eq">${traspasos.map((i) => `
      <div class="lista inv-eq">
        <p class="inv-eq-t"><b>${esc(EN ? `You’re offered ownership of ${i.business_name}` : `Te ofrecen ser propietario de ${i.business_name}`)}</b>
          ${i.business_city ? `<small class="muted">${esc(i.business_city)}</small>` : ''}</p>
        ${i.from_name ? `<p>${esc(EN ? `Offered by ${i.from_name}.` : `Te lo propone ${i.from_name}.`)}</p>` : ''}
        <p class="muted">${esc(t('Si lo aceptas, el negocio pasa a ser tuyo: lo gestionas todo, también la suscripción y los datos de facturación.'))}</p>
        ${i.expires_at ? `<p class="muted">${esc(EN ? `Expires on ${dia(i.expires_at)}` : `Caduca el ${dia(i.expires_at)}`)}</p>` : ''}
        <p class="dos-pills">
          <button class="pill" type="button" data-tr-no="${esc(i.id)}">${esc(t('Rechazar'))}</button>
          <button class="pill accent" type="button" data-tr-si="${esc(i.id)}">${esc(t('Aceptar'))}</button>
        </p>
      </div>`).join('')}</div>` : ''}
    ${(deRrpp || []).length ? `<div class="invitaciones-eq">${rrppInvitacionesHtml(deRrpp)}</div>` : ''}
    ${(lista || []).length ? `<div class="invitaciones-eq">${lista.map((i) => `
      <div class="lista inv-eq">
        <p class="inv-eq-t"><b>${esc(EN ? `You’re invited to the ${i.business_name} team` : `Te invitan al equipo de ${i.business_name}`)}</b>
          ${i.business_city ? `<small class="muted">${esc(i.business_city)}</small>` : ''}</p>
        <p>${esc(i.invited_by_name
          ? (EN ? `As ${papel(i.role)} · invited by ${i.invited_by_name}` : `Como ${papel(i.role)} · te invita ${i.invited_by_name}`)
          : (EN ? `As ${papel(i.role)}` : `Como ${papel(i.role)}`))}</p>
        <p class="muted">${esc(i.role === 'manager'
          ? t('Además, podrás publicar, editar la ficha y las herramientas, dar «algo del momento» e invitar o quitar empleados.')
          : t('Podrás validar códigos y bonos, dar sellos y llevar la cola, los encargos y la puerta.'))}</p>
        ${i.expires_at ? `<p class="muted">${esc(EN ? `Expires on ${dia(i.expires_at)}` : `Caduca el ${dia(i.expires_at)}`)}</p>` : ''}
        <p class="dos-pills">
          <button class="pill" type="button" data-no="${esc(i.id)}">${esc(t('Rechazar'))}</button>
          <button class="pill accent" type="button" data-si="${esc(i.id)}">${esc(t('Aceptar'))}</button>
        </p>
      </div>`).join('')}</div>`
    : (traspasos || []).length || (deRrpp || []).length ? '' : pantallaVacia({ icono: 'group', titulo: t('No tienes invitaciones pendientes.') })}`);
  rrppEnganchaInvitaciones(deRrpp, () => RUTAS.invitaciones());
  const contesta = async (id, acepta, boton) => {
    boton.disabled = true;
    try {
      const r = await llamar('respond_team_invite', { p_invite: id, p_accept: acepta }).catch((e) => {
        if (e.datos?.ok === false) return e.datos;
        throw e;
      });
      if (!r?.ok) {
        // Edad y suspensión (20261028100000): la invitación sigue ahí.
        const negocio = r?.business_name || (lista || []).find((x) => x.id === id)?.business_name || '';
        const motivo = {
          expired: t('Esta invitación ha caducado.'),
          // P07: cancelada mientras la tenía a la vista (A-84) o el negocio
          // deja Klendar (A-161).
          not_found: t('Esta invitación ya no está: la han cancelado o ha caducado.'),
          business_leaving: t('Este negocio deja Klendar pronto: ya no se pueden vender bonos nuevos, sumar a nadie ni publicar nada para después de su último día.'),
          account_suspended: t('Tu cuenta está suspendida. Si crees que es un error, escribe a info@klendar.app.'),
          // 18 años y la fecha en el perfil (20261299800991).
          adult_required: t('Para entrar hace falta tener 18 años y la fecha de nacimiento en tu perfil. Ponla en Ajustes y vuelve a aceptarlo.'),
        }[r?.error];
        toast(motivo || t('No se ha podido. Vuelve a probar.'), true);
      } else if (acepta) {
        toast(EN ? `You’re now part of the ${r.business_name} team.` : `Ya formas parte del equipo de ${r.business_name}.`);
        // Dentro: a su panel, que es lo que viene a hacer.
        location.href = '/panel';
        return;
      } else {
        toast(t('Invitación rechazada.'));
      }
    } catch (e) {
      toast(e.message, true);
    }
    RUTAS.invitaciones();
  };
  const traspaso = async (id, acepta, boton) => {
    boton.disabled = true;
    try {
      const r = await llamar('respond_business_transfer', { p_transfer: id, p_accept: acepta }).catch((e) => {
        if (e.datos?.ok === false) return e.datos;
        throw e;
      });
      if (!r?.ok) {
        // P07 (A-31): con la baja en marcha o alguien suspendido, no sigue.
        toast({
          adult_required: t('Para ser propietario de un negocio hace falta tener 18 años y la fecha de nacimiento en tu perfil. Ponla en Ajustes y vuelve a aceptarlo.'),
          business_leaving: t('Este negocio deja Klendar pronto: ya no se pueden vender bonos nuevos, sumar a nadie ni publicar nada para después de su último día.'),
          account_suspended: t('Tu cuenta está suspendida. Si crees que es un error, escribe a info@klendar.app.'),
          owner_suspended: t('Quien te lo ofreció tiene la cuenta suspendida, así que el traspaso no puede seguir.'),
        }[r?.error] || t('Esta invitación ha caducado.'), true);
      } else if (acepta) {
        toast(EN ? `You’re now the owner of ${r.business_name}.` : `Ahora eres propietario de ${r.business_name}.`);
        location.href = `/panel/hoy?biz=${r.business_id}`;
        return;
      } else {
        toast(t('Traspaso rechazado.'));
      }
    } catch (e) {
      toast(e.message, true);
    }
    RUTAS.invitaciones();
  };
  $$('[data-tr-si]').forEach((b) => { b.onclick = () => traspaso(b.dataset.trSi, true, b); });
  $$('[data-tr-no]').forEach((b) => { b.onclick = () => traspaso(b.dataset.trNo, false, b); });
  $$('[data-si]').forEach((b) => { b.onclick = () => contesta(b.dataset.si, true, b); });
  $$('[data-no]').forEach((b) => { b.onclick = () => contesta(b.dataset.no, false, b); });
};

// El número de notificaciones sin leer, en la tarjeta de la portada.
async function pintaSinLeer() {
  const el = $('#sin-leer');
  if (!el) return;
  try {
    const n = await sinLeer();
    if (n) { el.textContent = n > 9 ? '9+' : String(n); el.hidden = false; }
  } catch { /* sin número, sin más */ }
}

// ── Tus gustos (tanda A, como la app) ──────────────────────────────────────
// De 3 a 5 categorías y tu ciudad: Descubre y Explorar dan más peso a esas
// categorías (sin esconder nada) y la ciudad sirve para el aviso de viaje.
// En la cuenta (`user_tastes`) y una copia en este navegador para las
// páginas públicas (`/assets/gustos.js`). La primera vez que entras en «Tu
// cuenta» se pregunta, con «Ahora no».

/** Lo de la cuenta → este navegador. */
function gustosALocal(srv) {
  if (!srv || !window.KlendarGustos) return;
  // «Tu ciudad»: el municipio con su punto (`home`, para el aviso de viaje)
  // y el id de su Ciudad de Klendar si lo es (`city`, «Lo más buscado»).
  const m = srv.home_municipality;
  KlendarGustos.guarda({
    c: srv.category_slugs || [], city: srv.home_city || null,
    home: m && Number.isFinite(Number(m.lat)) ? { code: m.code || null, slug: m.slug || null, name: m.name, lat: Number(m.lat), lng: Number(m.lng) } : null,
    asked: true, t: Date.parse(srv.updated_at || '') || Date.now(),
  });
}

/** Al abrir «Tu cuenta»: los gustos de la cuenta, copiados aquí. `true` si
 * nunca se le ha preguntado (toca el paso). Sin red, no se pregunta. */
async function gustosDeLaCuenta() {
  try {
    const srv = await llamar('my_tastes', {});
    if (srv) { gustosALocal(srv); return false; }
    return true;
  } catch { return false; }
}

const resumenGustos = (g, cats, ciudades) => {
  const nombres = (g.c || []).map((s) => cats.find((c) => c.slug === s)).filter(Boolean).map(nombreCat);
  const ciudad = g.home?.name || ciudades.find((c) => c.id === g.city)?.name || '';
  const partes = [nombres.join(', '), ciudad].filter(Boolean);
  return partes.length ? partes.join(' · ') : t('Elige lo que más te gusta y tu ciudad');
};

RUTAS.gustos = async (_p, params) => {
  if (!exigeSesion('gustos')) return;
  const primera = params.get('primera') === '1';
  const [cats, ciudades, srv] = await Promise.all([
    categorias(),
    KlendarGustos.ciudades(),
    llamar('my_tastes', {}).catch(() => null),
  ]);
  if (srv) gustosALocal(srv);
  const g = KlendarGustos.lee();
  let elegidas = (srv?.category_slugs || g.c || []).filter((s) => cats.some((c) => c.slug === s));
  const tiene = elegidas.length > 0 || Boolean(srv?.home_municipality || g.home || g.city);
  // «Tu ciudad»: cualquier municipio de España («Busca tu municipio», como la
  // app). Lo de antes (solo el id de una Ciudad de Klendar), con su nombre.
  const deAntes = ciudades.find((c) => c.id === (srv ? srv.home_city : g.city));
  let ciudad = (srv ? srv.home_municipality : g.home)
    || (deAntes ? { code: null, slug: null, name: deAntes.name, cityId: deAntes.id } : null);
  pinta(`
    ${primera ? '' : `<p class="crumbs"><a href="/cuenta">${esc(t('Tu cuenta'))}</a> › <a href="/cuenta/ajustes">${esc(t('Ajustes'))}</a></p>`}
    <div class="gustos">
      <h1>${esc(t(primera ? '¿Qué te gusta?' : 'Tus gustos'))}</h1>
      <p class="muted">${esc(t('Elige de 1 a 5 y te lo enseñamos antes en Descubre. Lo demás sigue saliendo.'))}</p>
      <form id="fg" class="formu" novalidate>
        <div class="campo-cat"><p class="etq">${esc(t('Categorías'))} <small id="g-n" aria-live="polite"></small></p><div id="cats-gustos"></div></div>
        <div class="campo-muni"><p class="etq" id="g-ciudad-t">${esc(t('Tu ciudad'))} <small>${esc(t('Si abres Klendar lejos de ella, te enseñamos lo mejor de donde estés. No guardamos dónde estás.'))}</small></p>
          <p class="muni-actual"><strong id="g-ciudad" aria-live="polite"></strong></p>
          <div class="muni-busca" data-muni-busca data-muni-nada="${esc(t('No encontramos ese municipio. Prueba con otro nombre.'))}" data-muni-error="${esc(t('No hay conexión. Revisa tu internet y vuelve a probar.'))}" role="search" aria-labelledby="g-ciudad-t">
            <label class="buscador-campo muni-campo"><span class="sr">${esc(t('Busca tu municipio'))}</span>
              <input type="search" placeholder="${esc(t('Busca tu municipio'))}" autocomplete="off" enterkeyhint="search" maxlength="60"></label>
            <div data-muni-res aria-live="polite"></div>
            <div data-muni-sin><button type="button" class="op" data-muni-ninguna>${esc(t('Sin ciudad'))}</button>
              <p class="menu-d-t">${esc(t('Populares'))}</p><div id="g-populares"></div></div>
          </div></div>
        <p><button type="button" class="linkbtn" id="g-ubic">${esc(t('Usar mi ubicación'))}</button></p>
        <p class="muted" id="g-nota" role="status"></p>
        <p class="err" id="err" role="alert"></p>
        <button class="pill accent" id="g-guardar">${esc(t('Guardar'))}</button>
      </form>
      <p>${primera
    ? `<button class="linkbtn" id="g-saltar">${esc(t('Ahora no'))}</button>`
    : tiene ? `<button class="linkbtn" id="g-borrar">${esc(t('Borrar mis gustos'))}</button>` : ''}</p>
      ${primera ? `<p class="muted">${esc(t('Puedes cambiarlo cuando quieras en Ajustes → Lo que ves.'))}</p>` : ''}
    </div>`);
  const fg = $('#fg');
  const cuenta = () => {
    const n = elegidas.length;
    const deCinco = EN ? `${n} of 5` : t(`${n} de 5`);
    // De 1 a 5, como la app (P08, A-60; antes, de 3 a 5).
    $('#g-n').textContent = n < 1 ? `${deCinco} · ${t('Elige al menos una')}` : deCinco;
    $('#g-guardar').disabled = n < 1 || n > 5;
  };
  // El selector de categorías de toda la web, de varias y como mucho 5.
  KlendarCategorias.campo($('#cats-gustos'), {
    cats, elegidas, multiple: true, lang: LANG, titulo: t('¿Qué te gusta?'), vacio: t('Elige de 1 a 5'),
    max: 5, id: 'slug', alCambiar: (v) => { elegidas = v; cuenta(); },
  });
  cuenta();
  // «Tu ciudad»: lo elegido, «Sin ciudad» y las «Populares» (las Ciudades
  // de Klendar), y lo que se busca (/assets/municipios.js).
  const pintaCiudad = () => { $('#g-ciudad').textContent = ciudad ? ciudad.name : t('Sin ciudad'); };
  pintaCiudad();
  const caja = fg.querySelector('[data-muni-busca]');
  const elige = (m) => {
    ciudad = m;
    pintaCiudad();
    $('#g-nota').textContent = '';
    const campo = caja.querySelector('input[type=search]');
    if (campo.value) { campo.value = ''; campo.dispatchEvent(new Event('input')); }
  };
  caja.addEventListener('muni-elegido', (ev) => elige(ev.detail));
  caja.querySelector('[data-muni-ninguna]').addEventListener('click', () => elige(null));
  if (window.KlendarMunicipios) {
    KlendarMunicipios.activa(caja);
    KlendarMunicipios.busca('').then((l) => {
      const pop = $('#g-populares');
      if (!pop || !l) return;
      pop.innerHTML = l.map((m, i) => `<button type="button" class="op" data-pop="${i}">${esc(m.name)}</button>`).join('');
      pop.querySelectorAll('[data-pop]').forEach((b) => b.addEventListener('click', () => elige(l[Number(b.dataset.pop)])));
    });
  }
  // «Usar mi ubicación»: el municipio en el que estás, sin guardar la
  // posición (`municipality_here`).
  $('#g-ubic').addEventListener('click', () => {
    const nota = $('#g-nota');
    nota.textContent = '';
    if (!navigator.geolocation || !window.KlendarMunicipios) { nota.textContent = t('No hemos podido saber dónde estás: busca tu municipio.'); return; }
    navigator.geolocation.getCurrentPosition((pos) => {
      KlendarMunicipios.aqui(pos.coords.latitude, pos.coords.longitude).then((m) => {
        if (m) elige(m);
        else nota.textContent = t('No hemos podido saber en qué municipio estás: búscalo.');
      });
    }, () => { nota.textContent = t('No hemos podido saber dónde estás: busca tu municipio.'); },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
  });
  const listo = (msg) => {
    if (msg) toast(msg);
    vuelve(primera ? (params.get('siguiente') || '') : 'ajustes');
  };
  // «Tu ciudad»: el municipio (`p_home_municipality`); lo de antes sin
  // municipio, el id de su Ciudad de Klendar.
  const guarda = async (slugs, c) => {
    const ids = slugs.map((s) => cats.find((x) => x.slug === s)?.id).filter(Boolean);
    const lugar = c?.code || c?.slug ? { p_home_municipality: c.code || c.slug }
      : c?.cityId ? { p_home_city: c.cityId } : {};
    const ciudadK = c?.city_id || c?.cityId;
    // Sin la migración 20261260100005 en la base (aún no en prod), lo de
    // antes: la Ciudad de Klendar, si lo es.
    const r = await llamar('save_tastes', { p_categories: ids, ...lugar }).catch((e) => {
      if (!lugar.p_home_municipality || !ciudadK) throw e;
      return llamar('save_tastes', { p_categories: ids, p_home_city: ciudadK });
    });
    gustosALocal(r);
  };
  fg.addEventListener('submit', (ev) => {
    ev.preventDefault();
    $('#err').textContent = '';
    if (elegidas.length < 1) { $('#err').textContent = t('Elige al menos una'); return; }
    ocupado($('#g-guardar'), async () => {
      await guarda(elegidas, ciudad);
      listo(t('Guardado'));
    });
  });
  $('#g-saltar')?.addEventListener('click', async () => {
    await llamar('mark_tastes_asked', {}).catch(() => {});
    KlendarGustos.guarda({ ...KlendarGustos.lee(), asked: true });
    listo('');
  });
  $('#g-borrar')?.addEventListener('click', () => ocupado($('#g-borrar'), async () => {
    await guarda([], null);
    listo(t('Gustos borrados'));
  }));
};

// ── Reservas a las que no fuiste (EIPD PA-18; decisión de Iván n.º 7, 9-12) ──
// 4 «No vino» en 60 días → 30 días sin poder reservar; aviso al tercero; «Sí
// fui: pedir que lo revisen» (no cuenta hasta que lo mire una persona de
// Klendar, en menos de 72 horas). Todo detrás de `app_config.no_show_rule`
// (migración 20261298900050 de la app): apagada o sin la migración,
// `my_no_shows` no dice nada y aquí sale la pantalla vacía. Como la app
// (`no_shows_screen.dart`).
RUTAS['no-fui'] = async () => {
  if (!exigeSesion('no-fui')) return;
  let d = null;
  try { d = await llamar('my_no_shows', {}); } catch { d = null; }
  if (!d || d.enabled !== true) {
    pinta(pantallaVacia({ icono: 'event_available', titulo: t('Reservas a las que no fuiste'), h: 'h1',
      texto: t('No hay ninguna.'), botones: `<a class="pill accent" href="/cuenta/codigos">${esc(t('Tus códigos'))}</a>` }));
    return;
  }
  const dia = (iso) => fecha(iso, { day: 'numeric', month: 'long' });
  const items = d.items || [];
  const estado = (x) => {
    if (x.review === 'pending') return `<small>${esc(t('En revisión: no cuenta mientras tanto.'))}</small>`;
    if (x.review === 'excused') return `<small>${esc(t('Quitado: ya no cuenta.'))}${x.decision_note ? ` ${esc(x.decision_note)}` : ''}</small>`;
    if (x.review === 'kept') return `<small>${esc(t('Revisado: sigue contando.'))}${x.decision_note ? ` ${esc(x.decision_note)}` : ''}</small>`;
    return `<form class="formu no-fui-pide" data-id="${esc(x.id)}">
        <details><summary class="pill">${esc(t('Sí fui: pedir que lo revisen'))}</summary>
          <label>${esc(t('Cuéntanos algo más (opcional)'))}<textarea name="nota" rows="2" maxlength="500"></textarea></label>
          <button class="pill accent" type="submit">${esc(t('Enviar'))}</button>
        </details></form>`;
  };
  pinta(`
    <p class="crumbs"><a href="/cuenta/codigos">${esc(t('Tus códigos'))}</a></p>
    <h1>${esc(t('Reservas a las que no fuiste'))}</h1>
    ${d.until ? `<div class="aviso-caja"><p><b>${esc(t('No puedes reservar hasta el {fecha}.').replace('{fecha}', dia(d.until)))}</b></p></div>` : ''}
    <p class="muted">${esc(t('Si no vas a ir a una reserva, anúlala desde tu código: la plaza pasa a otra persona. Con {n} «No vino» en {dias} días, no puedes reservar durante {bloqueo} días.')
      .replace('{n}', d.limit).replace('{dias}', d.days).replace('{bloqueo}', d.block_days))}</p>
    ${d.until ? '' : `<p>${esc(t('Llevas {count} de {n} en los últimos {dias} días.').replace('{count}', d.count).replace('{n}', d.limit).replace('{dias}', d.days))}</p>`}
    ${items.length ? `<div class="lista">${items.map((x) => `
      <div class="fila fila-dato"><span class="fila-t">
        <b>${esc(x.offer_title || '')}</b>
        <small>${esc([x.business_name, dia(x.at)].filter(Boolean).join(' · '))}</small>
        ${estado(x)}
      </span></div>`).join('')}</div>`
    : `<p class="muted">${esc(t('No hay ninguna.'))}</p>`}`);
  for (const f of document.querySelectorAll('.no-fui-pide')) {
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const boton = f.querySelector('button');
      boton.disabled = true;
      try {
        await llamar('ask_no_show_review', { p_redemption: f.dataset.id, p_note: f.elements.nota.value.trim() || null });
        toast(t('Lo revisará una persona de Klendar en menos de 72 horas. Mientras, no cuenta.'));
        await RUTAS['no-fui']();
      } catch (e) {
        boton.disabled = false;
        toast(e.message, true);
      }
    });
  }
};
