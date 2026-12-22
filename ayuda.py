# -*- coding: utf-8 -*-
"""Centro de ayuda: **la única fuente** de las preguntas frecuentes.

De aquí salen:

- `/preguntas` y `/en/faq` (`build_pages.py`), con las pestañas «Para ti»
  y «Para negocios», en cada una sus categorías (`CATEGORIAS`, abajo) con un
  índice arriba, y un buscador que ignora las tildes (`assets/ayuda.js`);
- `assets/ayuda.json` (`build_pages.py`), que la app descarga, guarda en
  caché y lleva una copia dentro por si no hay conexión (en el repo de la
  app: `python tool/sync_help.py`);
- las preguntas de `/soporte` (`build_legal.py`) y de `/en/support`
  (`build_site.py`): las marcadas con `soporte`, con el mismo texto.

Cada pregunta: `id` (estable: la app y los enlaces `#id` lo usan), a quién
va (`ti` | `negocios`), pregunta y respuesta en español e inglés (los otros seis
idiomas de la app, en `ayuda_idiomas/<lang>.json`: ver `ayuda_idiomas.py`; si cambias
el español, cambia también esos seis o `comprueba_idiomas` no te deja). En la
respuesta solo `<a href>` y `<strong>`; los enlaces, relativos a la web
(`/precios`) o `mailto:`. Opciones:

- `soporte=1|2…`: sale en Soporte, en ese orden;
- `soporte_q_es/en`: otra pregunta en Soporte (allí son títulos);
- `soporte_a_es/en`: otra respuesta en Soporte (es un texto legal: cambiarla
  lleva fecha y línea en su historial, `build_legal.py`; con esto, la Ayuda
  puede ponerse al día sin tocar Soporte);
- `ayuda=False`: solo en Soporte (no en el centro de ayuda; p. ej. si allí
  ya hay otra que dice lo mismo);
- `app=False`: solo en la web, no en la app (precios, cómo se paga, permanencia);
- `a_app_es/en`: otra respuesta en la app;
- `sin_precios_es/en`: la respuesta en la web mientras los precios están
  apagados (`PRECIOS`, abajo).

**La app no habla de precios ni lleva a pagar** (Apple 3.1.1 y 3.1.3; Google
Play, Pagos §4; revisión N-01 del 5-11-2026). `/preguntas` y `/en/faq` sí. Al
generar el JSON de la app, los enlaces a páginas de precios o al panel se quedan
en texto (`SIN_ENLACE_EN_LA_APP`) y `comprueba_app` falla si se cuela un precio,
un enlace a pagar o Stripe, también en lo que se añada mañana.

Para cambiar una respuesta: aquí, y luego `python build_pages.py`,
`python build_legal.py` y `python build_site.py` (y en la app
`python tool/sync_help.py`). Lo de Soporte es un texto legal: su cambio
lleva fecha y línea en el historial (`build_legal.py`).
"""

CORREO = 'info@klendar.app'


def _precios():
    """El interruptor de los precios del plan y las fechas del «Gratis de
    lanzamiento» (`PRECIOS` en `functions/_lib/chrome.js`, el único sitio)."""
    import os
    import subprocess
    out = subprocess.run(
        ['node', '-e', "import('./functions/_lib/chrome.js').then(m=>process.stdout.write(JSON.stringify(m.precios())))"],
        cwd=os.path.dirname(os.path.abspath(__file__)), capture_output=True, text=True, encoding='utf-8')
    if out.returncode != 0 or out.stdout.strip() not in ('true', 'false'):
        raise SystemExit('No se pudo leer PRECIOS de functions/_lib/chrome.js (¿está node instalado?): '
                         + (out.stderr or '')[-300:])
    return out.stdout.strip() == 'true'


# Apagado (Iván, 2026-11-11): sin precio, prueba de 30 días ni fechas; las
# preguntas con `sin_precios_es/en` dicen «Ahora, gratis» mientras Klendar
# arranca, que más adelante será de pago avisando con al menos 30 días y que
# lo que costará se cuenta en persona (Iván, 22-12-2026; nunca una fecha).
PRECIOS = _precios()


def P(id, para, q_es, a_es, q_en, a_en, **op):
    sin_es, sin_en = op.pop('sin_precios_es', None), op.pop('sin_precios_en', None)
    if sin_es:
        # Las dos respuestas, para traducirlas las dos (ayuda_idiomas.py).
        op.update(_con_precios_es=a_es, _sin_precios_es=sin_es, _con_precios_en=a_en, _sin_precios_en=sin_en)
    if not PRECIOS and sin_es:
        a_es, a_en = sin_es, sin_en
    return dict(id=id, para=para, q_es=q_es, a_es=a_es, q_en=q_en, a_en=a_en, **op)


PREGUNTAS = [
    # ── Para ti ──────────────────────────────────────────────────────────
    P('cuanto-cuesta', 'ti',
      '¿Cuánto cuesta usar Klendar?',
      'Para quien busca planes, nada. Para los negocios hay un solo plan, después de 30 días de prueba gratis; los detalles están en <a href="/precios">precios</a>.',
      'How much does Klendar cost?',
      'For people looking for plans, nothing. For businesses there is a single plan, after a 30-day free trial; the details are in <a href="/en/pricing">pricing</a>.',
      sin_precios_es='Para quien busca planes, nada. Si tienes un negocio, ahora tampoco: mientras Klendar arranca es gratis y sin tarjeta. Más adelante será de pago, avisando con al menos 30 días de antelación, y lo que costará te lo contamos en persona: escríbenos a <a href="mailto:info@klendar.app">info@klendar.app</a>.',
      sin_precios_en="For people looking for plans, nothing. If you run a business, nothing for now either: while Klendar is getting started it's free, with no card. Later on it will be paid, with at least 30 days' notice, and we'll tell you what it will cost in person: email us at <a href=\"mailto:info@klendar.app\">info@klendar.app</a>.",
      a_app_es='Para quien busca planes, nada: Klendar es gratis. Lo que canjees o reserves, si cuesta algo, se paga en el local.',
      a_app_en='For people looking for plans, nothing: Klendar is free. Whatever you redeem or reserve, if it costs anything, is paid at the venue.'),
    P('cuenta-para-mirar', 'ti',
      '¿Hace falta cuenta para mirar?',
      'No. Puedes ver ofertas y eventos sin crear una cuenta, en la app y en la web. La cuenta hace falta para canjear, guardar planes o recibir avisos.',
      'Do I need an account to look?',
      'No. You can see deals and events without signing up, both in the app and on the web. An account is needed to redeem, save plans or get alerts.'),
    P('canjear', 'ti',
      '¿Cómo se canjea una oferta?',
      'Pulsas «Conseguir el código» y te sale un código QR de un solo uso. Se lo enseñas al negocio, que lo escanea o escribe el código. Algunos duran poco (lo elige el negocio), así que pídelo estando ya en el local; los demás valen hasta que acaba la oferta. Si la oferta dice «No hace falta código», no hay nada que canjear: ve y pídela.',
      'How do I redeem a deal?',
      'Tap “Get the code” and you get a single-use QR code. Show it to the business, and they scan it or type in the code. Some only last a short while (the business chooses), so get it once you\'re at the venue; the rest are valid until the deal ends. If the deal says “No code needed”, there\'s nothing to redeem: just go and ask for it.'),
    P('no-me-deja-canjear', 'ti',
      'No me deja canjear una oferta',
      'Comprueba que la oferta sigue activa (tiene una ventana horaria y un aforo), que has entrado en tu cuenta y que no has gastado los canjes por persona que permite el negocio.',
      'I can\'t redeem a deal',
      'Check that the deal is still active (it has a time window and a capacity), that you\'re logged in and that you haven\'t used up the redemptions per person the business allows.',
      soporte=1, soporte_q_en='I can\'t redeem a deal'),
    P('codigo-no-funciona', 'ti',
      'Mi código no funciona',
      'Suele ser una de tres: ya se usó, caducó (los de barra duran minutos) o es de otro negocio. En «Tus códigos» (en la app o en la web) ves el estado de cada uno. Si algo no cuadra, escríbenos con el código a <a href="mailto:info@klendar.app">info@klendar.app</a>.',
      'My code doesn\'t work',
      'Usually one of three things: it\'s already been used, it\'s expired (codes at a bar last minutes) or it belongs to another business. In “Your codes” (in the app or on the web) you can see the status of each one. If something is off, email us the code at <a href="mailto:info@klendar.app">info@klendar.app</a>.'),
    P('codigo-caducado', 'ti',
      'El código QR ha caducado',
      'Cada negocio elige cuánto dura su código: unos minutos en una oferta de barra o hasta que acaba la oferta. Nunca vale después de que acabe. Si ha caducado y la oferta sigue, pulsa «Generar otro código» en la misma pantalla.',
      'The QR code has expired',
      'Each business chooses how long its code lasts: a few minutes for an offer at the bar, or until the deal ends. It\'s never valid after the deal ends. If it has expired and the deal is still on, tap “Generate a new code” on the same screen.',
      soporte=2),
    # P15
    P('precio-del-codigo', 'ti',
      'Conseguí el código y el negocio ha cambiado el precio: ¿cuál pago?',
      'El menor de los dos. Si el precio sube después de conseguir el código, mantienes el de cuando lo conseguiste (lo pone en la pantalla del código); si baja, vale el de hoy. Si pides otro código porque el tuyo caducó, cuenta el precio de ese momento.',
      'I got the code and the business has changed the price: which one do I pay?',
      'The lower of the two. If the price goes up after you got the code, you keep the price from when you got it (it says so on the code screen); if it goes down, today’s price applies. If you ask for another code because yours expired, the price at that moment counts.'),
    P('reservar-plaza', 'ti',
      '¿Puedo reservar una plaza en un evento?',
      'Si el negocio lo activa, sí: reservas plaza desde la app o desde la web y enseñas tu código en la puerta. Si lo reservas o lo guardas con tiempo, te lo recordamos 24 horas antes, con la hora y el sitio. La reserva no es un pago; lo que cueste, si cuesta, se paga en el local.',
      'Can I reserve a place at an event?',
      'If the business turns it on, yes: you reserve a place from the app or the website and show your code at the door. If you reserve or save it in advance, we remind you 24 hours before, with the time and the place. Reserving isn\'t a payment; whatever it costs, if anything, is paid at the venue.'),
    # P15
    P('encargos', 'ti',
      '¿Cómo hago un encargo?',
      'Si el negocio tiene encargos, en su ficha pulsa «Hacer un encargo»: eliges qué y cuántos, el día y la franja de recogida, y pulsas «Encargar». Lo tienes en Tus códigos y te avisamos cuando el negocio lo acepta, lo rechaza o lo tiene listo. Se paga en el local al recogerlo: el precio de Klendar es orientativo. En la nota no pongas datos de salud; para los alérgenos, mira los de cada producto o habla con el negocio.',
      'How do I place a pre-order?',
      'If the business takes pre-orders, tap “Place a pre-order” on its page: choose what and how many, the pick-up day and time slot, then tap “Order”. It goes into Your codes and we let you know when the business accepts it, declines it or has it ready. You pay at the venue when you pick it up: the price on Klendar is a guide. Don’t put health information in the note; for allergens, check each product’s or talk to the business.'),
    # P15
    P('encargo-anular', 'ti',
      '¿Puedo anular un encargo? ¿Qué significa «Sin confirmar» o «No recogido»?',
      'Puedes anularlo con «Anular el encargo» hasta el plazo que pone cada producto; después, habla con el negocio. Si el negocio aún no lo ha aceptado cuando se acerca la recogida, te avisamos de que sigue sin confirmar; si pasa la franja sin aceptarlo, queda como «Sin confirmar». «No recogido» es un encargo aceptado que nadie recogió. Los encargos no cuentan para los «No vino» de las reservas, y la nota y tu teléfono se borran 7 días después de la recogida.',
      'Can I cancel a pre-order? What do “Not confirmed” and “Not picked up” mean?',
      'You can cancel it with “Cancel pre-order” up to the deadline shown for each product; after that, talk to the business. If the business still hasn’t accepted it as pick-up time gets close, we let you know it isn’t confirmed yet; if the time slot passes without it being accepted, it shows as “Not confirmed”. “Not picked up” is an accepted pre-order that nobody collected. Pre-orders don’t count towards booking no-shows, and the note and your phone number are deleted 7 days after pick-up.'),
    # «No vino» (EIPD PA-18; términos, 3 nonies, publicados el 10-12-2026).
    P('no-fui', 'ti',
      '¿Qué pasa si reservo y no voy?',
      'Si no vas a ir, anula la reserva desde tu código («Ya no voy: anular la reserva»): la plaza pasa a otra persona. Si no vas y no la has anulado, cuenta como «No vino», pero solo en los eventos que te guardan la plaza (no en los de «Por orden de llegada») y si el negocio validó a alguien en la puerta: si no escaneó a nadie, no cuenta. Con 4 «No vino» en 60 días, no puedes reservar ni apuntarte a listas de espera durante 30 días; te avisamos al tercero. Lo que ya tenías reservado sigue en pie. Si fuiste, abre «Reservas a las que no fuiste» (desde el aviso o con «Ver cuáles») y pulsa «Sí fui: pedir que lo revisen»: lo mira una persona en menos de 72 horas y, mientras, no cuenta. Los encargos y las colas no cuentan. Borrar la cuenta no quita el bloqueo: vuelve si te registras otra vez con el mismo correo o teléfono.',
      "What happens if I book and don't go?",
      "If you're not going, cancel the booking from your code (“Can't make it: cancel the reservation”): the place goes to someone else. If you don't go and haven't cancelled it, it counts as a no-show, but only at events that hold your place (not “First come, first served” ones) and if the business validated someone at the door: if it scanned no one, it doesn't count. With 4 no-shows in 60 days, you can't book or join waiting lists for 30 days; we warn you at the third. What you had already booked still stands. If you did go, open “Bookings you missed” (from the notification or with “See which”) and tap “I did go: ask for a review”: a person looks at it within 72 hours and, meanwhile, it doesn't count. Pre-orders and queues don't count. Deleting your account doesn’t lift the block: it comes back if you sign up again with the same email or phone."),
    # P15
    P('lista-de-espera', 'ti',
      '¿Cómo funciona la lista de espera?',
      'Si no quedan plazas, pulsa «Apuntarme a la lista de espera» y di cuántos sois: ves tu puesto y te avisamos solo cuando haya sitio para todos. Desde el aviso tienes un rato para «Coger mi plaza» (30 minutos en una oferta y 2 horas en un evento); si no la coges, pasa al siguiente. Te avisamos como mucho dos veces; después sales de la lista. Para irte, «Salir de la lista de espera».',
      'How does the waiting list work?',
      'If there are no places left, tap “Join the waiting list” and say how many of you there are: you see your position and we only let you know when there’s room for all of you. From that alert you have a little while to “Take my place” (30 minutes for an offer and 2 hours for an event); if you don’t, it goes to the next person. We alert you twice at most; after that you leave the list. To leave, “Leave the waiting list”.'),
    # P15
    P('varias-plazas', 'ti',
      'He reservado para varios: ¿y si al final somos menos?',
      'Con «Una plaza menos», en tu código, sueltas una plaza (la última no: para eso está «Ya no voy») y pasa a quien espera; no se puede deshacer. Si en la puerta entráis menos, el negocio marca «Entran menos» y los demás entran después con el mismo código; si ya no vienen, pulsa «No vienen los demás». Para invitar a un amigo a una de tus plazas, al invitarle activa «Ya tengo plaza para ti»: entra con tu código.',
      'I booked for several people: what if fewer of us come?',
      'With “One place fewer”, on your code, you free one place (not the last one: that’s what “Can’t make it” is for) and it goes to whoever is waiting; it can’t be undone. If fewer of you arrive at the door, the business marks “Fewer are coming in” and the others get in later with the same code; if they’re not coming any more, tap “The others aren’t coming”. To invite a friend to one of your places, turn on “I’ve already got a place for you” when you invite them: they get in with your code.'),
    P('cola-virtual', 'ti',
      '¿Cómo funciona la cola virtual?',
      'Si un local tiene cola virtual, en la puerta hay un cartel con un QR. Lo escaneas, dices cuántos sois y coges número (con tu cuenta, en la app o en la web). Ves cuántos tienes delante y una espera aproximada, y cuando te toca te avisamos en el móvil: tienes unos minutos para presentarte (si el local no pone límite de tiempo, te esperan hasta que llegues). Si te vas, «Salir de la cola». La lista se borra al acabar el día.',
      'How does the virtual queue work?',
      'If a venue has a virtual queue, there\'s a poster with a QR code on the door. Scan it, say how many of you there are and get a number (with your account, in the app or on the web). You see how many people are ahead of you and an estimated wait, and when it\'s your turn we let you know on your phone: you have a few minutes to get there (if the venue sets no time limit, they wait until you arrive). If you leave, tap “Leave the queue”. The list is deleted at the end of the day.'),
    P('te-aviso-listo', 'ti',
      '¿Cómo funciona «Te aviso cuando esté listo»?',
      'En algunas cafeterías y sitios de comida para llevar, al pedir te enseñan en el mostrador un código QR solo para tu pedido, con su número. Lo escaneas y pulsas «Avísame cuando esté listo» (con tu cuenta, en la app o en la web), y te avisamos en el móvil cuando el local marca tu pedido como listo, aunque estés en horas de silencio, porque lo acabas de pedir. Cada código vale para una sola persona: si alguien lo ha escaneado antes, dilo en el mostrador. Si ya no lo esperas, «Ya no lo espero». Un pedido listo que no recoges se cierra solo a las 2 horas, y todo se borra a las 6:00.',
      'How does “Ready alert” work?',
      'At some cafés and takeaways, when you order they show you a QR code at the counter just for your order, with its number. Scan it and tap “Tell me when it’s ready” (with your account, in the app or on the web), and we let you know on your phone when the venue marks your order as ready, even during your quiet hours, because you’ve just asked for it. Each code works for one person only: if someone has scanned it before you, say so at the counter. If you’re no longer waiting, tap “I’m not waiting any more”. A ready order you don’t pick up closes by itself after 2 hours, and everything is deleted at 6:00.'),
    P('voy', 'ti',
      '¿Para qué sirve «Voy»?',
      'Para apuntarte a un plan sin código, como un concierto gratis, uno con entradas en otra web o una oferta en la que basta con ir («No hace falta código»): lo guarda en Planes y, si compartes tus planes, lo ven tus amigos. En lo que tiene código o reserva no hay «Voy»: conseguir el código o reservar plaza ya cuenta.',
      'What is “I\'m going” for?',
      'To sign up for a plan without a code, like a free gig, one with tickets on another site or a deal where you just turn up (“No code needed”): it saves it in Plans and, if you share your plans, your friends see it. Things with a code or a reservation don\'t have “I\'m going”: getting the code or reserving a place already counts.'),
    P('planes-en-el-calendario', 'ti',
      '¿Puedo ver Tus planes en el calendario del móvil?',
      'Sí. En Cuenta → Ajustes → «Tus planes en tu calendario» (en la web, en «Tu cuenta» → Ajustes) elige Google Calendar, Apple / iPhone o copia el enlace para cualquier otro calendario. Salen los eventos a los que vas, tus reservas, los códigos con hora y las fechas que añaden las series que sigues, y se actualizan solos: si algo se anula, desaparece. Google puede tardar unas horas en mostrar los cambios. Quien tenga el enlace ve tus planes: si se te escapa, cámbialo desde ahí.',
      'Can I see my plans in my phone\'s calendar?',
      'Yes. In Account → Settings → “Your plans in your calendar” (on the web, in “Your account” → Settings) choose Google Calendar, Apple / iPhone or copy the link for any other calendar. It shows the events you\'re going to, your reservations, codes with a time and the dates added by the series you follow, and it updates itself: if something is cancelled, it disappears. Google can take a few hours to show changes. Anyone with the link can see your plans: if it gets out, change it there.'),
    P('dejar-de-seguir-serie', 'ti',
      'Dejar de seguir una serie',
      'En la ficha de cualquier fecha de la serie pulsa «Sigues la serie» → «Dejar de seguir», o en Cuenta → «Lo que sigues» → «Series». Para no recibir avisos de ninguna serie: Ajustes → Notificaciones → «Series que sigues».',
      'Unfollowing a series',
      'On the page of any date in the series tap “You\'re following the series” → “Unfollow”, or go to Account → “What you follow” → “Series”. To stop notifications for all series: Settings → Notifications → “Series you follow”.',
      # En Soporte, la misma respuesta desde el 10-12 (DIC-C1, legal_textos1.py, con su línea en el historial).
      soporte=8),
    P('traduccion-no-correcta', 'ti',
      'La traducción no es correcta',
      'Pulsa «Ver original»: lo que vale es lo que escribió el negocio. Las traducciones las hace <a href="https://cloud.google.com/translate">Google Translate</a>, solo cuando tocas «Traducir» o si tienes encendido «Traducir siempre automáticamente» (Ajustes). Si la traducción cambia el sentido de una oferta, escríbenos a <a href="mailto:info@klendar.app">info@klendar.app</a>.',
      'The translation is wrong',
      'Tap “See original”: what counts is what the business wrote. Translations are done by <a href="https://cloud.google.com/translate">Google Translate</a>, only when you tap “Translate” or if you have “Always translate automatically” on (Settings). If the translation changes the meaning of an offer, email us at <a href="mailto:info@klendar.app">info@klendar.app</a>.',
      soporte=10),
    P('compartir-historias-whatsapp', 'ti',
      '¿Cómo comparto un plan en mis historias o en mi estado de WhatsApp?',
      'En la ficha, pulsa Compartir y elige «Compartir en historias» o «Estado de WhatsApp»: es una imagen vertical con el diseño del plan y un QR que lleva a su ficha. En la web, en la ficha, «Compartir en historias» y allí «Estado de WhatsApp» la descarga para que la subas desde WhatsApp.',
      'How do I share a plan in my stories or my WhatsApp status?',
      'On the page, tap Share and choose “Share to stories” or “WhatsApp status”: it\'s a vertical image with the plan\'s design and a QR code that leads to its page. On the web, on the page, “Share to stories” and then “WhatsApp status” downloads it so you can post it from WhatsApp.'),
    # P15
    P('resenas', 'ti',
      '¿Cómo escribo, cambio o borro una reseña?',
      'En la ficha del negocio, pestaña Reseñas, «Escribir una reseña» (con tu cuenta). Si has estado allí con Klendar (un canje, un encargo recogido, un bono, un sello…), sale como «Cliente verificado». Puedes añadir hasta 6 fotos o vídeos y escribir hasta 10 reseñas al día; si tu cuenta tiene menos de 7 días y no has estado allí, la tuya sale cuando la cuenta los cumple. En los sitios delicados (salud, por ejemplo) sale como «Persona usuaria», sin tu nombre. Las cambias o las borras en Cuenta → «Tus reseñas» (en la web, en «Tu cuenta»). El propietario o un encargado pueden responder, y si entras en el equipo de ese negocio, tu reseña deja de verse mientras estés en él.',
      'How do I write, change or delete a review?',
      'On the business page, Reviews tab, “Write a review” (signed in). If you’ve been there with Klendar (a redemption, a pre-order picked up, a pass, a stamp…), it shows as “Verified customer”. You can add up to 6 photos or videos and write up to 10 reviews a day; if your account is less than 7 days old and you haven’t been there, yours appears once the account reaches 7 days. At sensitive places (health, for example) it shows as “Anonymous user”, without your name. You change or delete them in Account → “Your reviews” (on the website, in “Your account”). The owner or a manager can reply, and if you join that business’s team, your review stops showing while you’re on it.'),
    # P15
    P('amigos', 'ti',
      '¿Cómo añado amigos y qué ven de mí?',
      'En Cuenta → «Amigos» tienes tu enlace y tu QR: quien los abre te añade (no hay buscador). Si activas «Que mis amigos vean mis planes», ven a qué vas (un «Voy», una plaza reservada o un código) y cuántos planes habéis hecho juntos, y en Descubre puedes filtrar por «Van mis amigos». Lo cambias ahí o en Ajustes. «Quitar de tus amigos» no le avisa, y «Cambiar el enlace» deja sin valor el anterior.',
      'How do I add friends and what do they see of me?',
      'In Account → “Friends” you have your link and your QR code: whoever opens them adds you (there’s no search). If you turn on “Let my friends see my plans”, they see what you’re going to (an “I’m going”, a booked place or a code) and how many plans you’ve done together, and in Discover you can filter by “Friends going”. You change it there or in Settings. “Remove from your friends” doesn’t tell them, and “Change the link” makes the old one stop working.'),
    P('por-que-veo-esto', 'ti',
      '¿Por qué veo unas cosas y no otras?',
      'Hoy nadie paga por salir antes. Lo que ves va en el orden que elijas en Filtros (☰), arriba del todo: «Ordenar por». De serie es «Recomendado»: lo más nuevo cerca y, si dejas encendidas sus casillas, con lluvia lo de hoy bajo techo antes y con buen tiempo las terrazas y el aire libre, y lo de tus gustos (Ajustes → Lo que ves) un poco antes, sin esconder nada. También puedes elegir «Más cerca», «Empieza antes» o «Lo más nuevo». Al volver a cargar Descubre, lo que ya viste en los últimos 7 días pasa al final, detrás de «Ya has visto todo lo nuevo»; lo recuerda solo tu móvil (o tu navegador) y vuelve a salir como nuevo si baja de precio o cambia de fecha (se apaga en Ajustes → Lo que ves). En la agenda, la lista del día va por hora o por cercanía, y en Sitios, por cercanía o por la mejor valoración. Lo que se ve lo deciden las preguntas de arriba (¿Dónde?, ¿Cuándo?, ¿Qué?) y Filtros. Si cerca no hay nada, la app te sugiere cosas según tus últimas búsquedas y las categorías que más miras, que se guardan en tu móvil. No usamos datos de otras webs. En cada ficha hay un «¿Por qué ves esto?» que lo explica.',
      'Why do I see some things and not others?',
      'Today nobody pays to appear earlier. What you see comes in the order you choose in Filters (☰), at the very top: “Sort by”. By default it\'s “Recommended”: the newest nearby and, if you leave its boxes ticked, today\'s indoor plans first when it rains and terraces and outdoor plans when it\'s nice, and what you like (Settings → What you see) a little earlier, without hiding anything. You can also choose “Nearest”, “Starts soonest” or “Newest”. When you reload Discover, what you\'ve seen in the last 7 days moves to the end, after “You\'ve seen everything new”; only your phone (or browser) remembers it, and it shows as new again if its price drops or its date changes (turn it off in Settings → What you see). In the agenda, a day\'s list goes by time or by distance, and in Places, by distance or by best rating. What you see is decided by the questions at the top (Where?, When?, What?) and Filters. If there\'s nothing nearby, the app suggests things based on your recent searches and the categories you look at most, which are stored on your phone. We don\'t use data from other sites. Each publication has a “Why are you seeing this?” that explains it.'),
    P('antes-de-cerrar', 'ti',
      '¿Qué es «Antes de cerrar»?',
      'Lo que sobra del día en panaderías, cafeterías y restaurantes, con descuento (por ejemplo, una bolsa sorpresa). Consigues el código en Klendar, vas antes de la hora que pone y lo pagas en el local. Para ver solo eso, en «¿Qué?» (arriba, en la fila de filtros), «Antes de cerrar», o el atajo «Antes de cerrar» de la búsqueda.',
      'What is “Before closing”?',
      "What's left over at the end of the day in bakeries, cafés and restaurants, at a discount (a surprise bag, for example). You get the code on Klendar, go before the time shown and pay at the venue. To see only these, go to “What?” (at the top, in the filters row) and turn on “Before closing”, or use the “Before closing” shortcut in search."),
    P('carne', 'ti',
      'Me pide carné de estudiante, carné joven o ser mayor de 65',
      'Algunas ofertas son solo para quien lo enseñe: lo verás en la ficha y al conseguir el código. Enséñalo en el local al canjear; lo comprueba el negocio, no Klendar. Para ver solo esas, en Filtros (☰) → Para quién → «Descuentos para».',
      'It asks for a student card, a youth card or being over 65',
      "Some offers are only for people who show it: you'll see it on the page and when you get the code. Show it at the venue when you redeem; the business checks it, not Klendar. To see only those, go to Filters (☰) → Who it's for → “Discounts for”."),
    P('notificaciones', 'ti',
      'No recibo notificaciones',
      'Revisa Cuenta → Ajustes → Notificaciones y los permisos de notificaciones del sistema. Ahí eliges qué te llega: «De tus favoritos», «De tus amigos», «Ofertas cerca de ti» (viene apagado; eliges la distancia y te llegan como mucho 3 al día, junto con «Avísame si…») y tus «Horas de silencio».',
      "I don't get notifications",
      'Check Account → Settings → Notifications and the system notification permission. There you choose what reaches you: “From your favourites”, “From your friends”, “Offers near you” (off by default; you choose the distance and get 3 a day at most, together with “Tell me when…”) and your “Quiet hours”.',
      soporte=5),
    # P15
    P('favoritos', 'ti',
      '¿Para qué sirven los favoritos?',
      'Con «Añadir a favoritos», en la ficha de un negocio, lo tienes a mano en Cuenta → «Favoritos» y te avisamos cuando publica algo nuevo. Los mensajes del negocio y su regalo de cumpleaños solo te llegan si dices que sí (te lo preguntamos al guardar tu primer favorito, con las casillas sin marcar). Todo se cambia en Ajustes → Notificaciones → «De tus favoritos».',
      'What are favourites for?',
      'With “Add to favourites”, on a business’s page, you have it to hand in Account → “Favourites” and we let you know when it posts something new. Messages from the business and its birthday gift only reach you if you say yes (we ask when you save your first favourite, with the boxes unticked). You change everything in Settings → Notifications → “From your favourites”.'),
    # P15
    P('avisame-si', 'ti',
      '¿Qué es «Avísame si…»?',
      'Avisos de lo que buscas: en Cuenta → «Avísame si…» (en la web, en «Tu cuenta») creas hasta 10, con filtros (qué, ofertas o eventos, a qué distancia, precio máximo) o con palabras. Te llegan como mucho 3 notificaciones al día, contando las de «Ofertas cerca de ti». Cada aviso tiene su interruptor para pausarlo, y se borra desde ahí.',
      'What is “Tell me when…”?',
      'Alerts for what you’re looking for: in Account → “Tell me when…” (on the website, in “Your account”) you create up to 10, with filters (what, offers or events, how far, maximum price) or with words. You get 3 notifications a day at most, counting “Offers near you”. Each alert has its own switch to pause it, and you delete it from there.'),
    # P15
    P('widgets', 'ti',
      '¿Hay widgets de Klendar?',
      'Sí. En Android, «Cerca de ti ahora» (ofertas que se acaban cerca) y «Tus planes de hoy» (tus planes y la cuenta atrás de tu próximo código). En iPhone, «Tus planes de hoy» y, en la pantalla de bloqueo, «Tu próximo plan». Se añaden desde la pantalla de inicio de tu móvil, como cualquier widget. Nunca enseñan el código: para eso abre la app.',
      'Are there Klendar widgets?',
      'Yes. On Android, “Near you now” (offers ending nearby) and “Your plans today” (your plans and the countdown to your next code). On iPhone, “Your plans today” and, on the lock screen, “Your next plan”. You add them from your phone’s home screen, like any widget. They never show the code: open the app for that.'),
    P('avisame-hay-sitio', 'ti',
      '¿Qué es «Avísame cuando haya sitio»?',
      'Si un local marca «Casi lleno» o «Lleno», en su ficha (y en su tarjeta del mapa) puedes pedir «Avísame cuando haya sitio», con tu cuenta. Te avisamos una vez en cuanto haya sitio, aunque sean tus horas de silencio, porque lo has pedido tú. Caduca a las 3 horas o al cerrar el local, y puedes esperar aviso de 5 sitios a la vez. Se apaga en Ajustes → Notificaciones → «Cuando haya sitio».',
      'What is “Tell me when there’s room”?',
      "If a venue shows “Nearly full” or “Full”, on its page (and its card on the map) you can ask “Tell me when there’s room”, with your account. We let you know once as soon as there's room, even during your quiet hours, because you asked for it. It expires after 3 hours or when the venue closes, and you can wait to hear from 5 places at a time. You can turn it off in Settings → Notifications → “When there’s room”."),
    P('que-tal', 'ti',
      '¿Por qué me llega «¿Qué tal?»?',
      'Al día siguiente de usar algo en un local te preguntamos si quieres reseñarlo; si ya tienes una reseña antigua, si quieres actualizarla. Es opcional («Ahora no») y no insistimos. Se apaga en Ajustes → Notificaciones. En los sitios delicados (salud, por ejemplo) no lo preguntamos.',
      'Why do you ask me “How was it?”?',
      "The day after you use something at a venue we ask whether you'd like to review it; if you already have an old review, whether you'd like to update it. It's optional (“Not now”) and we don't insist. You can turn it off in Settings → Notifications. At sensitive places (health, for example) we don’t ask."),
    P('no-puedo-entrar', 'ti',
      'No puedo entrar en mi cuenta',
      'En «Entrar», pulsa «¿Has olvidado la contraseña?» y te mandamos un enlace para crear una nueva, o elige «Entrar con un código por correo» y entra sin contraseña. Si creaste la cuenta con Google o con Apple, entra con ese mismo botón. En la web y en Android no está el botón de Apple: elige «Entrar con un código por correo» y usa el correo de tu cuenta de Klendar (lo ves en la app de iPhone, en Cuenta). Si ya no puedes abrir ese correo, escríbenos a <a href="mailto:info@klendar.app">info@klendar.app</a> desde otra dirección y dinos con qué correo creaste la cuenta.',
      'I can\'t log in to my account',
      'On “Log in”, tap “Forgot your password?” and we\'ll send you a link to create a new one, or choose “Log in with an email code” and get in without a password. If you created the account with Google or Apple, log in with that same button. The Apple button isn\'t on the website or on Android: choose “Log in with an email code” and use the email of your Klendar account (you can see it in the iPhone app, in Account). If you can no longer open that email, write to <a href="mailto:info@klendar.app">info@klendar.app</a> from another address and tell us which email you signed up with.',
      soporte=6),
    # P15
    P('sancion', 'ti',
      'Me han suspendido la cuenta: ¿qué puedo hacer?',
      'En Cuenta verás hasta cuándo y por qué. Mientras dura no puedes reservar, canjear, publicar, reseñar ni denunciar, pero lo que ya tenías reservado sigue en pie, y ese día la cuenta vuelve a funcionar sola. Si crees que es un error, pulsa «Pedir revisión» (tienes 6 meses) y lo mira una persona. Si la cuenta se cierra, puedes seguir entrando para descargar tus datos o eliminarla. Eliminar la cuenta no borra la sanción: vuelve si te registras otra vez con el mismo correo.',
      'My account has been suspended: what can I do?',
      'In Account you’ll see until when and why. While it lasts you can’t book, redeem, post, review or report, but what you’d already booked still stands, and on that day the account starts working again by itself. If you think it’s a mistake, tap “Ask for a review” (you have 6 months) and a person looks at it. If the account is closed, you can still sign in to download your data or delete it. Deleting the account doesn’t remove the sanction: it comes back if you sign up again with the same email.'),
    # P15
    P('edad-18', 'ti',
      '¿Por qué me pide la edad?',
      'Klendar es solo para mayores de 18. Sin cuenta te lo preguntamos una vez y la respuesta se queda en ese móvil o navegador; al crear la cuenta te pedimos la fecha de nacimiento. Si te equivocaste al contestar, pulsa «¿Te has equivocado?» y escribe tu fecha. Una vez guardada en tu cuenta no se puede cambiar desde la app: escríbenos a info@klendar.app.',
      'Why does it ask my age?',
      'Klendar is only for over-18s. Without an account we ask once and the answer stays on that phone or browser; when you create an account we ask for your date of birth. If you answered wrongly, tap “Made a mistake?” and enter your date. Once it’s saved in your account it can’t be changed from the app: email us at info@klendar.app.'),
    # P15
    P('idioma', 'ti',
      '¿Cómo cambio el idioma?',
      'En Cuenta → Ajustes → «Idioma» (en la web, en «Tu cuenta» → Ajustes). Klendar está en español, inglés, catalán, gallego, euskera, francés, alemán e italiano, y el idioma que elijas vale también para las notificaciones y los correos. Lo que escriben los negocios sale como lo escribieron: pulsa «Traducir» o enciende «Traducir siempre automáticamente» en Ajustes.',
      'How do I change the language?',
      'In Account → Settings → “Language” (on the website, in “Your account” → Settings). Klendar is in Spanish, English, Catalan, Galician, Basque, French, German and Italian, and the language you choose also applies to notifications and emails. What businesses write appears as they wrote it: tap “Translate” or turn on “Always translate automatically” in Settings.'),
    # P15 · A-82
    P('huella', 'ti',
      '¿Puedo proteger Klendar con la huella o la cara?',
      'Sí, en la app, si tu móvil la tiene configurada: en Cuenta → Ajustes, en el apartado de la huella o la cara (con su nombre: Face ID, Touch ID…). «Al abrir la app» la pide al abrir Klendar y al volver tras 5 minutos fuera: la sesión sigue abierta, solo evita que la abra otra persona, y si no te reconoce vale el código del móvil. «Al entrar» te deja volver a entrar con ella después de cerrar sesión, sin escribir tu correo y tu contraseña; no guardamos tu contraseña. En la web no está.',
      'Can I protect Klendar with my fingerprint or face?',
      'Yes, in the app, if your phone has it set up: in Account → Settings, in the fingerprint or face section (with its name: Face ID, Touch ID…). “When opening the app” asks for it when you open Klendar and when you come back after 5 minutes away: you stay logged in, it just stops someone else opening it, and if it doesn’t recognise you, your phone’s passcode works. “When logging in” lets you log back in with it after logging out, without typing your email and password; we don’t store your password. It isn’t on the website.'),
    # P15
    P('terminos-actualizados', 'ti',
      'Me sale «Hemos actualizado los términos y la privacidad»',
      'Cuando cambian los Términos o la Política de privacidad te enseñamos un resumen de lo que cambia y, para seguir usando tu cuenta, pulsas «Aceptar y seguir». Si no estás de acuerdo, puedes cerrar sesión (lo que tienes reservado sigue en pie y te lo volveremos a preguntar al entrar), descargar tus datos o eliminar tu cuenta. Si el cambio tiene fecha, te avisamos antes.',
      'I see “We’ve updated the terms and privacy policy”',
      'When the Terms or the Privacy Policy change, we show you a summary of what changes and, to keep using your account, you tap “Accept and continue”. If you don’t agree, you can sign out (what you’ve booked still stands and we’ll ask again when you sign in), download your data or delete your account. If the change has a date, we let you know beforehand.'),
    P('rrpp-que-ve', 'ti',
      'Un RRPP me ha pasado su enlace: ¿qué ve de mí?',
      'Tu nombre y tu foto, cuándo te apuntaste, qué oferta has conseguido y si has entrado y a qué hora. Nunca tu correo, tu teléfono ni tu fecha de nacimiento. Si no quieres estar en su lista, entra a la ficha del local sin su enlace.',
      'A promoter gave me their link: what do they see about me?',
      'Your name and photo, when you signed up, which offer you got and whether and when you got in. Never your email, phone number or date of birth. If you don\'t want to be on their list, open the venue\'s page without their link.',
      soporte=7),
    P('rrpp-ensenar-qr', 'ti',
      'Soy RRPP: ¿cómo enseño mi QR?',
      'Con tu lista abierta, arriba en Descubre sale «Tu lista: … · Enseñar QR» (en la web, arriba en «Tu cuenta»). También desde Cuenta → «Tus listas de RRPP» → tu local → «Enseñar mi QR», o manteniendo pulsado el icono de Klendar → «Mi QR de RRPP». Sale a pantalla completa el QR de una oferta de tu lista: desliza de lado para pasar a otra; la última es «Toda mi lista». Arriba cambias de local. «Compartir enlace» manda lo que estás viendo.',
      'I\'m a promoter: how do I show my QR code?',
      'When your list is open, “Your list: … · Show QR” appears at the top of Discover (on the website, at the top of “Your account”). You can also go to Account → “Your promoter lists” → your venue → “Show my QR code”, or press and hold the Klendar icon → “My promoter QR”. The QR code of one offer on your list appears full screen: swipe sideways to move to another; the last one is “My whole list”. Change venue at the top. “Share link” sends what you\'re looking at.'),
    P('mis-datos', 'ti',
      '¿Qué pasa con mis datos?',
      'Lo contamos entero en la <a href="/privacidad">política de privacidad</a>. En resumen: se usan para que la app funcione, no se venden, y puedes descargarlos o borrar tu cuenta desde la app o desde «Tu cuenta» en la web.',
      'What happens to my data?',
      'It\'s all in the <a href="/en/privacy">privacy policy</a>. In short: it\'s used to make the app work, it\'s never sold, and you can download it or delete your account from the app or from “Your account” on the website.'),
    P('ubicacion', 'ti',
      '¿Qué hacéis con mi ubicación?',
      'Se usa para ordenar por cercanía y, si lo activas, para avisarte de ofertas cerca (con la última ubicación conocida, que se borra a los 7 días; no guardamos un historial). Nunca se comparte con otros usuarios, y los negocios solo ven cifras agregadas de distancia, sin saber de quién son.',
      'What do you do with my location?',
      'It\'s used to sort by distance and, if you turn it on, to alert you about deals nearby (with your last known location, which is deleted after 7 days; we don\'t keep a history). It\'s never shared with other users, and businesses only see aggregated distance figures, without knowing whose they are.'),
    P('cambiar-correo', 'ti',
      '¿Cómo cambio mi correo?',
      'Desde Cuenta → Ajustes → Cambiar correo, en la app o en «Tu cuenta» de la web. Primero te pedimos que confirmes que eres tú. Luego llegan un código y un botón al correo nuevo y otros al de ahora, y el cambio se hace al confirmar los dos; mientras, verás «Falta confirmar el cambio a…». Si ya no puedes abrir tu correo de ahora, escríbenos a <a href="mailto:info@klendar.app">info@klendar.app</a>.',
      'How do I change my email?',
      'From Account → Settings → Change email, in the app or in “Your account” on the website. First we ask you to confirm it\'s you. Then a code and a button arrive at the new email and at your current one, and the change is made once you confirm both; until then you\'ll see that the change is still waiting to be confirmed. If you can no longer open your current email, write to us at <a href="mailto:info@klendar.app">info@klendar.app</a>.'),
    P('borrar-cuenta', 'ti',
      '¿Cómo borro mi cuenta?',
      'Desde Cuenta → Ajustes → Eliminar mi cuenta, en la app o en «Tu cuenta» de la web. Se borra todo lo tuyo. También puedes pedirlo por correo: <a href="/eliminar-cuenta">cómo hacerlo</a>. Antes te pedimos que confirmes que eres tú. Si eres propietario de un negocio, primero tienes que darlo de baja o traspasarlo: te llevamos a «Dar de baja el negocio». Al borrarla anulamos tus reservas y códigos sin usar. Si tenías una sanción o un bloqueo por «No vino», guardamos solo una huella cifrada de tu correo o teléfono mientras dure, para que no se salte creando otra cuenta.',
      'How do I delete my account?',
      'From Account → Settings → Delete my account, in the app or in “Your account” on the website. Everything of yours is deleted. You can also ask by email: <a href="/en/delete-account">how to do it</a>. First we ask you to confirm it’s you. If you own a business, you first have to take it off Klendar or hand it over: we take you to “Leave Klendar”. When you delete it, we cancel your unused bookings and codes. If you had a sanction or a no-show block, we only keep an encrypted fingerprint of your email or phone while it lasts, so it can’t be dodged by creating another account.'),
    P('algo-que-no-deberia', 'ti',
      'Vi algo que no debería estar ahí',
      'En cada ficha, en la app y en la web, hay un botón para denunciar, y no hace falta tener cuenta: también puedes usar <a href="/cuenta/denunciar">el formulario de denuncias</a>. Lo revisamos y, si hay que retirarlo, se retira con un motivo y el negocio puede recurrir.',
      'I saw something that shouldn\'t be there',
      'On every publication, in the app and on the website, there\'s a button to report it, and you don\'t need an account: you can also use <a href="/cuenta/denunciar?lang=en">the report form</a>. We review it and, if it has to come down, it comes down with a reason and the business can appeal.'),
    P('contenido-ilegal', 'ti',
      'Denunciar contenido ilegal',
      'Si ves algo ilegal o que incumple las <a href="/normas">Normas de la comunidad</a>, pulsa «Denunciar» en ese negocio, publicación, reseña o novedad, o usa el <a href="/cuenta/denunciar">formulario de denuncias</a> (también en el pie de cada página: «Denunciar contenido ilegal»). No hace falta tener cuenta. Te confirmamos que la hemos recibido y te contamos qué hemos decidido y por qué. Si alguien está en peligro ahora mismo, llama al 112. Tus denuncias y en qué han quedado las ves en Ajustes → «Privacidad y datos» → «Tus denuncias».',
      'Report illegal content',
      'If you see something illegal or that breaks the <a href="/en/community-guidelines">Community guidelines</a>, tap “Report” on that business, publication, review or news post, or use the <a href="/cuenta/denunciar?lang=en">report form</a> (also in the footer of every page: “Report illegal content”). You don\'t need an account. We\'ll confirm we\'ve received it and tell you what we\'ve decided and why. If someone is in danger right now, call 112. You can see your reports and how they ended in Settings → “Privacy and data” → “Your reports”.',
      soporte=4),
    P('oferta-no-respetada', 'ti',
      'Un negocio no ha respetado su oferta',
      'Denúncialo desde su ficha (icono de bandera) con el motivo "La oferta no es como se anuncia". Lo revisamos y, si se repite, el negocio queda suspendido.',
      'A business didn\'t honour its deal',
      'Report it from its profile (flag icon) with the reason “The offer isn\'t as advertised”. We review it and, if it happens again, the business is suspended.',
      soporte=3),
    P('ciudades', 'ti',
      '¿En qué ciudades está?',
      'Estamos empezando. Si en la tuya todavía no hay nada, en <a href="/agenda">la agenda</a> lo verás vacío: escríbenos y lo arrancamos.',
      'Which cities is it in?',
      'We\'re just getting started. If nothing is happening in yours yet, <a href="/en/whats-on">what\'s on</a> will look empty: email us and we\'ll get it going.'),

    # Ofertas y códigos, sellos y regalos (Iván, 26-11)
    P('ya-no-lo-quiero', 'ti',
      'Ya no quiero el código, ¿cómo lo anulo?',
      'En la pantalla del código (desde Tus códigos, en la app o en la web), debajo del código, pulsa «Ya no lo quiero». Deja de valer y no gasta tu uso: puedes volver a pedirlo mientras la oferta siga y te queden usos. Pasa a «Pasados» como «Anulado». Si es una reserva, el botón es «Ya no voy: anular la reserva», y tus plazas quedan libres para otra persona. Si reservaste varias plazas y solo sobra alguna, pulsa «Una plaza menos».',
      "I don't want the code any more: how do I cancel it?",
      "On the code screen (from Your codes, in the app or on the web), below the code, tap “I don't want it anymore”. It stops working and doesn't use up your go: you can get it again while the offer is still on and you have uses left. It moves to “Past” as “Cancelled”. If it's a reservation, the button is “Can't make it: cancel the reservation”, and your places go to someone else. If you booked several places and only some aren’t needed, tap “One place fewer”."),
    P('ya-la-canjeaste', 'ti',
      '¿Qué significa «Ya la canjeaste»?',
      'Que ya has usado todos los canjes por persona que permite el negocio en esa oferta: te validaron tus códigos y no puedes sacar otro. Por eso sale en gris en lugar del botón y deja de salir en Descubre. En un evento dice «Ya has entrado». Los códigos usados están en Tus códigos → «Pasados». Si crees que es un error (por ejemplo, te validaron el código por equivocación), díselo al negocio enseguida: puede deshacer la validación en los 10 minutos siguientes y tu código vuelve a valer.',
      'What does “Already redeemed” mean?',
      "That you've used all the redemptions per person the business allows for that offer: your codes have been validated and you can't get another one. That's why it shows in grey instead of the button and no longer appears in Discover. For an event it says “Already checked in”. Used codes are in Your codes → “Past”. If you think it's a mistake (say, your code was validated by accident), tell the business straight away: they can undo the validation within 10 minutes and your code works again."),
    P('codigo-pantalla-bloqueo', 'ti',
      '¿Por qué me sale el código en la pantalla de bloqueo?',
      'Para que lo tengas a mano en la puerta sin buscar la app. Sale el código que antes vas a usar, cuando le quedan 6 horas o menos o, si es una reserva, desde 2 horas antes del evento. En Android es una notificación fija con la cuenta atrás que no enseña el código: tócala y, al desbloquear, lo tienes. En iPhone es una actividad en directo con la cuenta atrás (y su QR en el Apple Watch); si has puesto el widget de Klendar en la pantalla de bloqueo, también sale ahí la cuenta atrás, nunca el código. Se quita sola al caducar y en cuanto te lo validan o lo anulas, aunque tengas la app cerrada (en iPhone, el widget puede tardar hasta unos 15 minutos). Se apaga en Cuenta → Ajustes → Notificaciones → «Pantalla de bloqueo» (en cada móvil).',
      'Why does my code show up on my lock screen?',
      "So you have it to hand at the door without looking for the app. It shows the code you'll use first, when it has 6 hours or less left or, for a reservation, from 2 hours before the event. On Android it's a pinned notification with the countdown that doesn't show the code: tap it and, once unlocked, there it is. On iPhone it's a Live Activity with the countdown (and its QR code on your Apple Watch); if you've added the Klendar widget to your lock screen, it shows the countdown too, never the code. It goes away by itself when it expires and, once it's validated, as soon as the app finds out (if the app is closed, maybe when you open it again). Turn it off in Account → Settings → Notifications → “Lock screen” (on each phone)."),
    P('sellos-y-bonos', 'ti',
      '¿Cómo funcionan los sellos y los bonos?',
      'Los sellos, como las tarjetas de cartón: en un sitio con tarjeta, cada canje (o cada visita con el QR del local, si lo tiene) suma un sello y, al completarla, pulsas «Pedir el premio» y enseñas el código. Las tienes en Cuenta → «Tarjetas y bonos». Los bonos («10 cafés», «5 clases») los compras y los pagas en el local: el negocio te lo carga escaneando «Tu QR de cliente» (en Tarjetas y bonos) y te descuenta un uso cada vez que lo enseñas. Klendar solo lleva la cuenta: el bono lo vende y lo cumple el negocio. Los avisos, en Ajustes → Notificaciones («Sellos y premios» y «Tus bonos»). Cada tarjeta suma como mucho un sello al día (el día va de 6:00 a 6:00).',
      'How do stamps and passes work?',
      "Stamps work like paper loyalty cards: at a place with a card, each redemption (or each visit with the venue's QR code, if it has one) adds a stamp and, when the card is full, you tap “Claim the reward” and show the code. You'll find them in Account → “Stamp cards and passes”. Passes (“10 coffees”, “5 classes”) are bought and paid for at the venue: the business adds yours by scanning “Your customer QR code” (in Stamp cards and passes) and takes off one use each time you show it. Klendar only keeps count: the business sells the pass and honours it. Alerts are in Settings → Notifications (“Stamps and rewards” and “Your passes”). Each card adds at most one stamp a day (the day runs from 6:00 to 6:00)."),
    P('regalo-cumpleanos', 'ti',
      '¿Hay regalo de cumpleaños?',
      'Si un negocio que tienes en favoritos lo ofrece, sí: el día de tu cumpleaños, a partir de las 9:00, te llega un aviso y un código de regalo, que tienes en Tus códigos → «Regalos y premios» y enseñas en el local. Uno al año por negocio, y vale los días que diga el negocio. Hace falta tener tu fecha de nacimiento en el perfil y el negocio en favoritos desde antes de ese día. Viene apagado: te lo preguntamos al guardar tu primer favorito, y lo cambias en Ajustes → Notificaciones → «De tus favoritos» → «Regalo de cumpleaños».',
      'Is there a birthday gift?',
      "If a business in your favourites offers one, yes: on your birthday, from 9:00, you get an alert and a gift code, which you'll find in Your codes → “Gifts and rewards” and show at the venue. One a year per business, valid for the days the business chooses. You need your date of birth in your profile and the business in your favourites since before that day. It’s off by default: we ask when you save your first favourite, and you change it in Settings → Notifications → “From your favourites” → “Birthday gift”."),

    # ── Para negocios ────────────────────────────────────────────────────
    P('alta-negocio', 'negocios',
      'Soy un negocio, ¿cómo me doy de alta?',
      'Desde la app (Cuenta → ¿Quieres registrar tu negocio?) o desde el <a href="/panel">panel web</a>; hace falta la ubicación exacta del local. Lo revisamos y te verificamos, normalmente en 24-48 horas. Luego puedes publicar desde el móvil o desde el ordenador.',
      'I run a business. How do I register?',
      'From the app (Account → Want to register your business?) or from the <a href="/panel">web dashboard</a>; it needs the venue’s exact location. We review and verify it, usually within 24–48 hours. After that you can publish from your phone or from a computer.'),
    P('alta-negocio-soporte', 'negocios',
      'Soy un negocio y quiero darme de alta',
      'En la app: Cuenta → «¿Quieres registrar tu negocio?», o en la web desde el <a href="/panel">panel</a>. Lo revisamos en 24-48 h. También puedes escribirnos.',
      'I run a business and want to sign up',
      'In the app: Account → “Want to register your business?”, or on the web from the <a href="/panel">dashboard</a>. We review it within 24–48 h. You can also email us.',
      soporte=9, ayuda=False),
    P('precio-negocio', 'negocios',
      '¿Cuánto me cuesta?',
      'Lo <strong>pruebas gratis</strong>: 30 días con todo al darte de alta, sin tarjeta. Después, un solo plan con todo incluido: 19,90 € + IVA al mes por local (24,08 € con IVA), sin límites, sin permanencia y sin comisión por canje. <a href="/precios">Ver precios</a>.',
      'How much does it cost me?',
      'You <strong>try it free</strong>: 30 days with everything when you register, no card. After that, one plan with everything included: €19.90 + VAT a month per venue (€24.08 incl. VAT), with no limits, no lock-in and no commission per redemption. <a href="/en/pricing">See pricing</a>.',
      sin_precios_es='<strong>Ahora, nada.</strong> Mientras Klendar arranca es gratis y no te pedimos tarjeta. Más adelante será de pago: te lo diremos con al menos 30 días de antelación y no se cobra nada hasta que elijas cómo pagar. Lo que costará te lo contamos en persona, sin compromiso: escríbenos a <a href="mailto:info@klendar.app">info@klendar.app</a>. Sin permanencia y <strong>sin comisión por canje</strong>.',
      sin_precios_en="<strong>Right now, nothing.</strong> While Klendar is getting started it's free and we don't ask for a card. Later on it will be paid: we'll tell you at least 30 days in advance and nothing is charged until you choose how to pay. We'll explain what it will cost in person, with no obligation: email us at <a href=\"mailto:info@klendar.app\">info@klendar.app</a>. No lock-in and <strong>no commission per redemption</strong>.",
      app=False),
    P('comision', 'negocios',
      '¿Klendar se lleva una comisión de lo que vendo?',
      'No. Lo que cobras en tu local es tuyo entero; Klendar no toca el dinero.',
      'Does Klendar take a commission on what I sell?',
      'No. What you charge at your venue is yours; Klendar never touches the money.'),
    P('si-no-pago', 'negocios',
      '¿Qué pasa si no pago?',
      'Te avisamos 7 días y 1 día antes de que se acabe tu prueba o lo que tienes pagado. Si llega el día sin pagar, tu negocio se <strong>bloquea</strong>: tus publicaciones no se ven, tu ficha dice «No disponible ahora mismo» y no puedes publicar ni editar. <strong>No se borra nada</strong>: en cuanto pagas en «Tu plan» (klendar.app/panel), todo vuelve solo. Mientras tanto puedes validar en la puerta los códigos y bonos que ya tiene la gente, descargar tus datos o darte de baja. Si un cobro falla (o el banco devuelve un recibo), tienes 7 días para ponerlo al día.',
      'What happens if I don\'t pay?',
      'We remind you 7 days and 1 day before your trial or what you\'ve paid for ends. If the day comes without payment, your business is <strong>blocked</strong>: your publications are hidden, your page says “Not available right now” and you can\'t publish or edit. <strong>Nothing is deleted</strong>: as soon as you pay in “Your plan” (klendar.app/panel), everything comes back on its own. In the meantime you can validate at the door the codes and passes people already have, download your data or leave Klendar. If a charge fails (or the bank returns a direct debit), you have 7 days to sort it out.',
      app=False),
    P('pausar-plan', 'negocios',
      '¿Puedo pausar el plan si cierro una temporada?',
      'Sí. En «Tu plan» (app o panel), «Pausar mi plan…»: eliges el día de vuelta o «sin fecha» (hasta 6 meses). No se cobra nada y los días que ya tenías pagados se guardan: al volver se gastan primero. Mientras dura, tu negocio está parado (como bloqueado): no sales en Descubre ni en la búsqueda, tus publicaciones no se ven, tu ficha dice «Cerrado temporalmente hasta el día X» y solo puedes validar lo que ya tiene la gente, descargar tus datos, darte de baja o «Volver a abrir». Vuelve solo el día elegido (te avisamos 7 días antes) y avisamos a quien te tiene en favoritos. No se puede pausar con un pago pendiente o en proceso. Si guardas en «Días cerrados» 30 días seguidos o más, te lo proponemos.',
      'Can I pause the plan if I close for a while?',
      'Yes. In “Your plan” (app or dashboard), “Pause my plan…”: choose the return date or “no date” (up to 6 months). Nothing is charged and the days you\'d already paid for are kept: they\'re used first when you come back. While it lasts, your business is stopped (as if blocked): you don\'t show in Discover or in search, your publications are hidden, your page says “Temporarily closed until [date]” and you can only validate what people already have, download your data, leave Klendar or “Reopen”. It comes back on its own on the chosen day (we remind you 7 days before) and we let the people who have you in their favourites know. You can\'t pause with a payment outstanding or being processed. If you save 30 days in a row or more in “Closed days”, we suggest it.',
      app=False),
    P('publicar', 'negocios',
      '¿Cómo publico una oferta o un evento?',
      'Desde la app, en la pestaña «Publicar», o desde el <a href="/panel">panel del ordenador</a>: arriba, Oferta (con cuenta atrás y aforo), Evento (con fecha), Menú del día o Novedad; lo demás, en «Más formas de publicar». En el formulario, arriba van las fotos y el vídeo, el título, cuándo, el precio (en un evento, la entrada) y «¿Se repite?»; lo demás, en filas plegadas, cada una con una línea de lo que lleva. Junto a «Publicar», «Falta: …» dice lo que te queda y, si lo tocas, te lleva hasta ello. Al crear una en blanco tienes «Ideas» de tu gremio para empezar, y puedes guardar las tuyas como plantillas.',
      'How do I publish a deal or an event?',
      'From the app, in the “Publish” tab, or from the <a href="/panel">dashboard on a computer</a>: at the top, Offer (with a countdown and a capacity), Event (with a date), Daily menu or News; the rest, in “More ways to publish”. In the form, the photos and video, the title, when, the price (for an event, the admission) and “Does it repeat?” go at the top; everything else, in folded rows, each with a line saying what it has. Next to “Publish”, “Missing: …” tells you what is left and, if you tap it, takes you there. When you create one from scratch you get “Ideas” from your trade to start with, and you can save your own as templates.'),
    P('repetir-cada-semana', 'negocios',
      '¿Puedo repetir una oferta o un evento cada semana?',
      'Sí: al crearla, en «¿Se repite?», elige «Cada semana» (los días y, si quieres, hasta cuándo) u «Otras fechas» (fechas sueltas, que se publican todas a la vez). Las ofertas salen solas a su hora y los eventos, cada fecha, una semana antes. La gente puede seguirlo y le avisamos de cada fecha. Lo ves, lo pausas, lo terminas o lo cancelas en Negocio, en «Lo que se repite». Si una fecha no se puede publicar dos veces seguidas, la repetición se pone en pausa y te avisamos.',
      'Can I repeat a deal or an event every week?',
      'Yes: when you create it, in “Does it repeat?”, choose “Every week” (the days and, if you like, until when) or “Other dates” (separate dates, all published at once). Offers go out on their own at their time and events, each date, a week before. People can follow it and we let them know about each date. You can see it, pause it, end it or cancel it in Business, in “What repeats”. If a date can’t be published twice in a row, the repeat is paused and we let you know.'),
    P('validar-codigos', 'negocios',
      '¿Cómo valido un código?',
      'En «Validar códigos», con la cámara del móvil o escribiendo el código (también en el panel web, con la cámara del ordenador). El aforo baja solo. Si el código es de otro día, sale «Es para otro día.» y puedes pulsar «Validar igualmente». Si con un código de varias plazas entran menos, pulsa «Entran menos»: los demás pueden entrar después con el mismo código.',
      'How do I validate a code?',
      "In “Validate codes”, with your phone's camera or by typing the code (also on the web dashboard, with your computer's camera). The capacity updates automatically. If the code is for another day, you see “It’s for another day.” and can tap “Validate anyway”. If fewer people come in on a code for several places, tap “Fewer are coming in”: the others can get in later with the same code."),
    P('equipo', 'negocios',
      '¿Puede mi equipo validar códigos?',
      'Sí. En «Equipo» invitas a quien trabaja contigo, y cada persona acepta la invitación desde su cuenta. Empleado: valida códigos y bonos, da sellos y usos de bono (también con «Dar en el momento»), lleva la cola, los encargos y la puerta, y ve las cifras (sin importes) y las reseñas. Encargado: además publica, edita la ficha y las herramientas, da «algo del momento» e invita o quita empleados. Propietario: todo, también el plan, los datos del negocio y los encargados.',
      'Can my team validate codes?',
      'Yes. In “Team” you invite the people who work with you, and each person accepts the invitation from their own account. Staff: validates codes and passes, gives stamps and pass uses (also with “Give on the spot”), runs the queue, pre-orders and the door, and sees the numbers (without amounts) and reviews. Manager: also publishes, edits the page and the tools, gives “Something on the spot” and invites or removes staff. Owner: everything, including the plan, the business details and managers.'),
    P('ensenar-qr-publicacion', 'negocios',
      '¿Cómo enseño el QR de una publicación en el local?',
      'En «Mi negocio», en el ⋮ de una publicación activa y abierta a todos, pulsa «Enseñar QR» (en el panel web, en «Más»). Sale a pantalla completa: quien lo escanea con la cámara del móvil abre la publicación en Klendar. Lo puede enseñar cualquiera del equipo.',
      'How do I show a post\'s QR code at my venue?',
      'In “My business”, in the ⋮ menu of an active post open to everyone, tap “Show QR” (on the web dashboard, under “More”). It appears full screen: whoever scans it with their phone camera opens the post in Klendar. Anyone on the team can show it.'),
    P('cifras', 'negocios',
      '¿Cómo sé qué ha funcionado?',
      'En «Mi negocio» › «Cifras» tienes todo en una pantalla: arriba, cuánto te ha traído Klendar, las visitas y los clientes nuevos y los que repiten; debajo, cada publicación (con su comparación con las de tu zona), de dónde viene tu gente y los canjes validados, exportables para tu gestor. Si alguien comparte tu publicación en sus historias o en su estado de WhatsApp, verás cuántas visitas llegan desde ahí. Los días cuentan de 6:00 a 6:00 y las semanas, desde el lunes a las 6:00, en la hora de tu negocio.',
      'How do I know what worked?',
      "In “My business” › “Stats” you have everything on one screen: at the top, what Klendar has brought you, visits, and new and returning customers; below, each publication (compared with others nearby), where your people come from and the validated redemptions, which you can export for your accountant. If someone shares your publication in their stories or WhatsApp status, you'll see how many visits come from there. Days count from 6:00 to 6:00 and weeks from Monday at 6:00, in your business’s time."),
    P('cuanto-te-ha-traido', 'negocios',
      '¿Qué es «Cuánto te ha traído Klendar»?',
      'Lo que ha gastado en tu local la gente que vino con Klendar, arriba de «Cifras». Al validar un código puedes apuntar el importe del ticket (opcional); también en «Últimos validados» durante 24 horas. Si no lo apuntas, contamos el precio de la oferta por las plazas: por eso dice «al menos». Los encargos recogidos y los bonos que vendes también suman. El ticket lo corrige quien validó el código o un encargado.',
      'What is “What Klendar has brought you”?',
      "What people who came with Klendar spent at your place, at the top of “Stats”. When you validate a code you can enter the receipt total (optional); also in “Recently validated” for 24 hours. If you don't, we count the offer's price times the places: that's why it says “at least”. Picked-up pre-orders and the passes you sell also count. The receipt can be corrected by whoever validated the code or a manager."),
    P('hay-sitio', 'negocios',
      '¿Cómo funciona «¿Hay sitio ahora?»?',
      'Actívalo en tu ficha, en «Cómo es tu local». Luego cualquiera de tu equipo marca desde Mi negocio, con un toque, cómo está el local: Hay sitio, Casi lleno o Lleno. Sale en tu ficha y en el mapa mientras estás abierto y se quita solo a las 2 horas. Con el aforo en directo, se pone solo.',
      'How does “Room right now?” work?',
      "Turn it on in your business page, in “About your place”. Then anyone on your team marks how busy it is from My business with one tap: There’s room, Nearly full or Full. It shows on your page and on the map while you're open and clears itself after 2 hours. With live capacity, it sets itself."),
    P('aforo-en-directo', 'negocios',
      '¿Cómo funciona el aforo en directo?',
      'En Mi negocio → «Aforo en directo» (también en el <a href="/panel">panel web</a>, en «Más herramientas»): pon tu aforo máximo y, en la puerta, cualquiera de tu equipo cuenta con +1 y −1, desde varios móviles a la vez. «¿Hay sitio ahora?» se pone solo: Hay sitio por debajo del 70 %, Casi lleno hasta el 95 % y Lleno a partir de ahí (los porcentajes los cambias tú). Si marcas algo a mano, manda 30 minutos. Al cerrar, «Poner a 0»; al empezar otro día vuelve a 0 solo. En «Cifras» ves a qué hora se llenó cada noche. Solo números, nunca quién entra. El aforo lo pones tú y tiene que ser real: Klendar no controla el aforo legal de tu local.',
      'How does live capacity work?',
      "In My business → “Live capacity” (also in the <a href=\"/panel\">web dashboard</a>, in “More tools”): set your maximum capacity and, at the door, anyone on your team counts with +1 and −1, from several phones at once. “Room right now?” sets itself: There’s room below 70%, Nearly full up to 95% and Full from there (you can change the percentages). If you set it by hand, that counts for 30 minutes. When you close, “Set to 0”; it also goes back to 0 by itself when a new day starts. In “Stats” you can see what time it filled up each night. Only numbers, never who comes in. You set the capacity and it has to be real: Klendar doesn't check your venue's legal capacity."),
    P('cola-virtual-negocio', 'negocios',
      '¿Cómo pongo una cola virtual en la puerta?',
      'En Mi negocio → «Cola virtual» (también en el <a href="/panel">panel web</a>): imprime el «Cartel para la puerta» y abre la cola cada día con el tope de personas y los minutos que tiene cada uno para presentarse: con el deslizador o tocando el número para escribirlo. También puedes dejarla «Sin tope de personas» o «Sin límite de tiempo» (entonces, a quien avisas lo esperan hasta que lo quites tú). Quien llega escanea el cartel y coge número; tú solo tocas «Avisar al siguiente» y le avisamos en el móvil. A quien no tenga la app lo apuntas tú. La lista se borra sola al acabar el día (a las 6:00) o al pulsar «Terminar por hoy».',
      'How do I set up a virtual queue at the door?',
      'In My business → “Virtual queue” (also on the <a href="/panel">web dashboard</a>): print the “Poster for the door” and open the queue each day with the maximum number of people and the minutes each person has to show up: with the slider or by tapping the number to type it. You can also leave it with “No limit on people” or “No time limit” (then whoever you call is waited for until you take them off). People scan the poster when they arrive and get a number; you just tap “Call the next one” and we let them know on their phone. You add anyone without the app yourself. The list deletes itself at the end of the day (at 6:00) or when you tap “Finish for today”.'),
    P('te-aviso-listo-negocio', 'negocios',
      '¿Cómo aviso a quien pide en el mostrador de que su pedido está listo?',
      'Con «Te aviso cuando esté listo», en Negocio (también en el <a href="/panel">panel web</a>). Lo activa el propietario o un encargado. Al tomar un pedido, cualquiera de tu equipo toca «Nuevo pedido» (puede añadir una nota corta, como un nombre): sale el siguiente número del día y un código QR solo para ese pedido, que el cliente escanea con la cámara o la app. Cuando esté, tocas «Listo» y le avisamos en el móvil. Si no lo escanea, el pedido sigue en la lista y lo marcas igual, sin aviso: dilo en el mostrador. Ves el número, tu nota y la primera palabra de su nombre, nada más. La lista se borra sola a las 6:00 o al pulsar «Terminar por hoy».',
      'How do I tell people who order at the counter that their order is ready?',
      'With “Ready alert”, in Business (also on the <a href="/panel">web dashboard</a>). The owner or a manager turns it on. When you take an order, anyone on your team taps “New order” (they can add a short note, like a name): you get the next number of the day and a QR code just for that order, which the customer scans with their camera or the app. When it’s done, tap “Ready” and we let them know on their phone. If they don’t scan it, the order stays on the list and you mark it anyway, with no alert: call it out at the counter. You see the number, your note and the first word of their name, nothing else. The list deletes itself at 6:00 or when you tap “Finish for today”.'),
    P('antes-de-cerrar-negocio', 'negocios',
      '¿Cómo publico lo que me sobra del día?',
      'Con «Antes de cerrar», en Publicar (panaderías, cafeterías, restaurantes y parecidos; si no está arriba, en «Más formas de publicar» › «Para hoy»): se publica en dos toques con lo de la última vez, hasta la hora de cierre, y se paga en tu local. Puedes pedir que te lo recordemos cada día.',
      "How do I post what's left over at the end of the day?",
      "With “Before closing”, in Publish (bakeries, cafés, restaurants and similar; if it isn't at the top, in “More ways to publish” › “For today”): it's published in two taps with last time's details, until closing time, and paid at your place. You can ask us to remind you every day."),
    P('cerrar-unos-dias', 'negocios',
      '¿Cómo cierro hoy o unos días (vacaciones, festivos, obras)?',
      'Si hoy no abres, en Hoy pulsa «Hoy no abro»: lo de hoy deja de salir, tu ficha dice «Cerrado · abre…» y mañana todo vuelve a salir solo. Para vacaciones, festivos u obras, en Tu ficha → Horario → «Días cerrados» (también en el <a href="/panel">panel web</a>): esos días no sales como abierto ni salen tus ofertas y eventos de esos días; lo de otros días sigue saliendo. Si tienes eventos con reservas esos días, te preguntamos si los cancelas y avisamos. Con «Días cerrados» se paga igual; si guardas 30 días seguidos o más, te proponemos «Pausar mi plan», en «Tu plan»: no pagas mientras, pero tu ficha deja de salir hasta que vuelvas. «Hoy no abro» dura hasta las 6:00 de la mañana siguiente, en la hora de tu negocio.',
      'How do I close today or for a few days (holidays, bank holidays, works)?',
      'If you\'re not opening today, in Today tap “Not opening today”: today\'s things stop showing, your page says “Closed · opens…” and tomorrow everything shows again by itself. For holidays, bank holidays or works, in Your page → Opening hours → “Closed days” (also on the <a href="/panel">web dashboard</a>): on those days you don\'t show as open and your offers and events for those days aren\'t shown; those on other days still are. If you have events with reservations on those days, we ask whether to cancel them and let people know. With “Closed days” you pay as usual; if you save 30 days in a row or more, we suggest “Pause my plan”, in “Your plan”: you don\'t pay in the meantime, but your page stops showing until you\'re back. “Not opening today” lasts until 6:00 the next morning, in your business’s time.',
      a_app_es='Si hoy no abres, en Hoy pulsa «Hoy no abro»: lo de hoy deja de salir, tu ficha dice «Cerrado · abre…» y mañana todo vuelve a salir solo. Para vacaciones, festivos u obras, en Tu ficha → Horario → «Días cerrados» (también en el <a href="/panel">panel web</a>): esos días no sales como abierto ni salen tus ofertas y eventos de esos días; lo de otros días sigue saliendo. Si tienes eventos con reservas esos días, te preguntamos si los cancelas y avisamos. Con «Días cerrados» se paga igual; si guardas 30 días seguidos o más, te proponemos «Pausar mi plan»: no pagas mientras, pero tu ficha deja de salir hasta que vuelvas. «Hoy no abro» dura hasta las 6:00 de la mañana siguiente, en la hora de tu negocio.',
      a_app_en='If you\'re not opening today, in Today tap “Not opening today”: today\'s things stop showing, your page says “Closed · opens…” and tomorrow everything shows again by itself. For holidays, bank holidays or works, in Your page → Opening hours → “Closed days” (also on the <a href="/panel">web dashboard</a>): on those days you don\'t show as open and your offers and events for those days aren\'t shown; those on other days still are. If you have events with reservations on those days, we ask whether to cancel them and let people know. With “Closed days” you pay as usual; if you save 30 days in a row or more, we suggest “Pause my plan”: you don\'t pay in the meantime, but your page stops showing until you\'re back. “Not opening today” lasts until 6:00 the next morning, in your business’s time.'),
    P('horario-sin-confirmar', 'negocios',
      '¿Qué es «Horario sin confirmar»?',
      'Sale en tu ficha cuando 3 personas distintas encuentran cerrado tu local en 14 días con tu horario diciendo abierto. Se quita en cuanto guardas el horario, añades días cerrados o pulsas «Está bien así». Nunca sabrás quién avisó.',
      'What is “Opening hours not confirmed”?',
      "It appears on your page when 3 different people find your venue closed within 14 days while your opening hours said open. It goes away as soon as you save your hours, add closed days or tap “They’re right”. You'll never know who reported it."),
    P('orden', 'negocios',
      '¿Puedo salir el primero si pago más?',
      'No vendemos tus datos ni los de tus clientes, no cobramos por canje y no ponemos tu oferta por delante de otra porque pagues más: en la app el orden lo elige la persona (cerca de ti, empieza antes o nuevas). Hoy no se vende destacar publicaciones; si algún día se puede, <strong>se dirá</strong> en cada una.',
      'Can I come first if I pay more?',
      'We don\'t sell your data or your customers\' data, we don\'t charge per redemption and we don\'t put your offer ahead of another because you pay more: in the app people choose the order (near you, starting soonest or newest). Featuring publications isn\'t sold today; if it ever is, each one <strong>will say so</strong>.',
      app=False),
    P('permanencia', 'negocios',
      '¿Hay permanencia?',
      'No. Cancelas cuando quieras: sigues hasta el final del periodo pagado y no se renueva.',
      'Is there a lock-in?',
      'No. Cancel whenever you like: you keep everything until the end of the period you\'ve paid for and it doesn\'t renew.',
      app=False),
    P('kit', 'negocios',
      '¿Hay algo para poner en el local?',
      'Sí: una <a href="/assets/kit/klendar-guia-negocios.pdf">guía de 1 página (PDF)</a> y un <a href="/assets/kit/klendar-cartel.pdf">cartel con QR (PDF)</a>. Lo legal, en las <a href="/negocios">condiciones para negocios</a>.',
      'Do you have anything to put up at the venue?',
      'Yes: a <a href="/assets/kit/klendar-guia-negocios.pdf">1-page guide (PDF)</a> and a <a href="/assets/kit/klendar-cartel.pdf">poster with a QR code (PDF)</a>. The legal side is in the <a href="/en/business-terms">business terms</a>.',
      a_app_es='Sí: un <a href="/assets/kit/klendar-cartel.pdf">cartel con QR (PDF)</a>. Lo legal, en las <a href="/negocios">condiciones para negocios</a>.',
      a_app_en='Yes: a <a href="/assets/kit/klendar-cartel.pdf">poster with a QR code (PDF)</a>. The legal side is in the <a href="/en/business-terms">business terms</a>.'),
    # Validar, fidelizar, varios locales y dar de baja (Iván, 26-11)
    P('deshacer-validacion', 'negocios',
      'Me he equivocado al validar, ¿se puede deshacer?',
      'Sí, durante 10 minutos: debajo del código recién validado o en «Últimos validados», pulsa «Deshacer la validación» (también en el <a href="/panel">panel web</a>). El código vuelve a valer (si la oferta ya ha terminado, queda caducado), deja de contar en tus cifras y se quitan el sello o el cupón que hubiera dado. Se puede una sola vez por código, y no si ese sello ya está en un premio pedido o el cupón ya se ha usado. Puede hacerlo cualquiera del equipo que valida, y queda apuntado quién. En los bonos, cada venta y cada uso también se deshacen durante 10 minutos, y los sellos puestos de más se quitan desde la tarjeta del cliente. También se deshacen así, durante 10 minutos, el premio de sellos, el regalo de cumpleaños, los cupones y los encargos recogidos (el encargo vuelve a «Listo»).',
      'I validated by mistake: can I undo it?',
      'Yes, for 10 minutes: below the code you\'ve just validated or in “Recently validated”, tap “Undo the validation” (also on the <a href="/panel">web dashboard</a>). The code works again (if the offer has already ended, it stays expired), stops counting in your stats, and any stamp or coupon it gave is removed. It can only be done once per code, and not if that stamp is already in a claimed reward or the coupon has been used. Anyone on your team who validates can do it, and who did is recorded. With passes, each sale and each use can also be undone for 10 minutes, and extra stamps are removed from the customer\'s card. Stamp rewards, birthday gifts, coupons and picked-up pre-orders can also be undone this way for 10 minutes (the pre-order goes back to “Ready”).'),
    P('sellos-negocio', 'negocios',
      '¿Cómo funcionan los sellos?',
      'En Mi negocio → «Tarjetas de sellos» (también en el <a href="/panel">panel web</a>) creas hasta 5 tarjetas, cada una con su nombre, cuántos sellos hacen falta y su premio, y eliges qué da sello: todas las publicaciones, solo ofertas, solo eventos o ciertas categorías o publicaciones. Cada canje que validas suma un sello solo y, si lo activas, también cada visita con el QR del cartel del local (uno al día como mucho). Al completarla, el cliente pide el premio y te enseña un código, que validas como cualquier otro. Tu equipo puede poner o quitar sellos a mano (a quien ya ha canjeado algo aquí), y queda apuntado quién; cambiar la tarjeta, ponerla a 0 o entregar el premio sin código es del propietario o un encargado. Cada tarjeta da como mucho un sello al día a cada persona (el día va de 6:00 a 6:00, en la hora de tu negocio). En los sitios delicados (salud, ONG…) no hay tarjetas de sellos, bonos, cupones ni regalo de cumpleaños.',
      'How do stamps work?',
      'In My business → “Stamp cards” (also on the <a href="/panel">web dashboard</a>) you create up to 5 cards, each with its name, how many stamps it takes and its reward, and you choose what earns a stamp: all publications, only offers, only events or certain categories or publications. Each redemption you validate adds a stamp by itself and, if you turn it on, so does each visit with the QR code on your venue poster (one a day at most). When the card is full, the customer claims the reward and shows you a code, which you validate like any other. Your team can add or remove stamps by hand (for people who have already redeemed something here), and who did it is recorded; changing the card, resetting it to 0 or handing over the reward without a code is for the owner or a manager. Each card gives each person at most one stamp a day (the day runs from 6:00 to 6:00, in your business’s time). At sensitive places (health, NGOs…) there are no stamp cards, passes, coupons or birthday gifts.'),
    P('bonos-negocio', 'negocios',
      '¿Qué es un bono?',
      'Un paquete de varios usos que vendes en tu local, como «10 cafés» o «5 clases». Lo creas en Mi negocio → «Bonos» (también en el <a href="/panel">panel web</a>) con sus usos, su caducidad (o sin caducidad) y sus condiciones. Lo cobras tú en el local, como siempre: Klendar no cobra nada y solo lleva la cuenta de los usos. Para cargarlo o descontar un uso, escanea con «Validar códigos» el QR de cliente de la persona (lo tiene en Tarjetas y bonos). Si no puedes escanearlo (por ejemplo, desde un ordenador sin cámara), usa «Dar en el momento» → «Un uso de un bono»: la persona escanea tu QR y lo acepta. Cada venta y cada uso se pueden deshacer durante 10 minutos. Si pausas o quitas un bono, deja de venderse, pero los vendidos siguen valiendo y tienes que cumplirlos. La caducidad va de 3 a 36 meses (o sin caducidad), y con «Vale en todos mis locales» sirve en cualquiera de tus locales.',
      'What is a pass?',
      'A bundle of several uses that you sell at your venue, like “10 coffees” or “5 classes”. You create it in My business → “Passes” (also on the <a href="/panel">web dashboard</a>) with its uses, its expiry (or none) and its conditions. You charge for it at your venue, as always: Klendar charges nothing and only keeps count of the uses. To add one or take off a use, scan the person\'s customer QR code (they have it in Stamp cards and passes) with “Validate codes”. If you cannot scan it (say, on a computer with no camera), use “Give on the spot” → “One use of a pass”: the person scans your QR code and accepts. Each sale and each use can be undone for 10 minutes. If you pause or remove a pass, it stops being sold, but the ones already sold are still valid and you have to honour them. Expiry goes from 3 to 36 months (or no expiry), and with “Valid at all my venues” it works at any of your venues.'),
    P('cupon-proxima-visita', 'negocios',
      '¿Qué es el cupón para la próxima visita?',
      'Un detalle para que vuelvan: lo activas en Mi negocio → «Cupón para la próxima visita» (también en el <a href="/panel">panel web</a>) y, cada vez que validas un canje, esa persona recibe un cupón para su próxima visita: un descuento (del 5 al 50 %) o un regalo. Vale desde el día siguiente durante los días que elijas y se valida en «Validar códigos», como los demás. Uno por visita (dos códigos el mismo día dan uno) y como mucho de 1 a 4 al mes por persona, lo que elijas. Tu equipo no los recibe.',
      'What is the coupon for the next visit?',
      'A little something to bring people back: turn it on in My business → “Coupon for the next visit” (also on the <a href="/panel">web dashboard</a>) and, every time you validate a redemption, that person gets a coupon for their next visit: a discount (5 to 50%) or a gift. It\'s valid from the next day for the number of days you choose, and you validate it in “Validate codes”, like the others. One per visit (two codes on the same day give one) and at most 1 to 4 a month per person, as you choose. Your team doesn\'t get them.'),
    P('primera-visita', 'negocios',
      '¿Puedo hacer una oferta solo para clientes nuevos?',
      'Sí, una oferta de primera visita: en Publicar › «Más formas de publicar» › «Primera visita» (también en el <a href="/panel">panel web</a>). Solo la puede canjear quien nunca ha canjeado nada en tu negocio, y en la publicación pone «Primera visita». Es lo más parecido a una bienvenida: Klendar no da ningún cupón automático a quien viene por primera vez.',
      'Can I make an offer just for new customers?',
      'Yes, a first-visit offer: in Publish › “More ways to publish” › “First visit” (also on the <a href="/panel">web dashboard</a>). Only people who have never redeemed anything at your place can redeem it, and the publication says “First visit”. It\'s the closest thing to a welcome: Klendar doesn\'t give an automatic coupon to first-time visitors.'),
    P('cumpleanos-negocio', 'negocios',
      '¿Puedo hacer un regalo de cumpleaños?',
      'Sí, en Mi negocio → «Regalo de cumpleaños» (también en el <a href="/panel">panel web</a>): activa «Dar un regalo de cumpleaños» y escribe qué regalas y cuántos días vale. El día de su cumpleaños, a partir de las 9:00 en la hora de tu negocio, a quien te tiene en favoritos le llega un aviso y un código de regalo, que validas como cualquier otro. Uno al año por persona, y tu equipo no lo recibe. No puede ser tabaco ni apuestas. Ahí ves a cuántas personas puede llegar en el año y cuántos se han canjeado. Lo cambia el propietario o un encargado.',
      'Can I give a birthday gift?',
      'Yes, in My business → “Birthday gift” (also on the <a href="/panel">web dashboard</a>): turn on “Give a birthday gift” and write what you\'re giving and how many days it\'s valid. On their birthday, from 9:00 your business\'s time, people who have you in their favourites get an alert and a gift code, which you validate like any other. One a year per person, and your team doesn\'t get it. It can\'t be tobacco or gambling. There you can see how many people it can reach in the year and how many have been redeemed. The owner or a manager can change it.'),
    P('varios-locales', 'negocios',
      '¿Puedo llevar varios locales con una cuenta?',
      'Sí. Con la misma cuenta das de alta otro negocio desde el nombre de tu local ▾ → «Nuevo negocio» (también en el <a href="/panel">panel web</a>), y lo revisamos como el primero. Con ese mismo ▾ cambias de uno a otro. Cada local tiene su ficha, su equipo, sus publicaciones, sus códigos y sus cifras; para validar no hace falta elegir local. Si eres propietario o encargado de varios, lo que publicas en uno lo puedes copiar a los demás con «Publicar en otros locales…», en el menú de la publicación.',
      'Can I run several venues with one account?',
      'Yes. With the same account you register another business from your venue\'s name ▾ → “New business” (also on the <a href="/panel">web dashboard</a>), and we review it like the first. You switch between them with that same ▾. Each venue has its own page, team, publications, codes and stats; you don\'t need to pick a venue to validate. If you\'re the owner or a manager of several, what you publish at one you can copy to the others with “Post at other venues…”, in the publication\'s menu.'),
    # P15
    P('socios', 'negocios',
      'Somos varios socios: ¿podemos ser todos propietarios?',
      'No: cada negocio tiene un solo propietario. Los demás socios entran en el equipo como encargados, y un encargado puede hacer casi todo: publicar, editar la ficha, validar, ver las cifras e invitar empleados. Solo el propietario lleva el plan del negocio, nombra o quita encargados y da de baja o traspasa el negocio. Si el propietario cambia, se traspasa (mira «Si el propietario lo deja»).',
      'There are several partners: can we all be owners?',
      'No: each business has just one owner. The other partners join the team as managers, and a manager can do almost everything: post, edit the page, validate, see the stats and invite staff. Only the owner handles the business’s plan, appoints or removes managers and takes the business off Klendar or hands it over. If the owner changes, the business is handed over (see “If the owner leaves”).'),
    P('dar-de-baja-negocio', 'negocios',
      '¿Cómo doy de baja mi negocio?',
      'Solo el propietario, al final de «Tu plan», en «Dejar Klendar» (o en Mi negocio → «Dar de baja el negocio»; también en el <a href="/panel">panel web</a>). Ahí tienes, de menos a más: «Traspasar el negocio» a alguien de tu equipo, que tiene 14 días para aceptarlo, o «Eliminar el negocio», para siempre: anulamos las reservas y los códigos sin usar y avisamos a cada persona, a quien tiene sellos o regalos y a tu equipo. Antes, guarda tus datos con «Descargar los datos del negocio». Los bonos vendidos sin gastar tienes que cumplirlos. Para borrar tu cuenta, antes tienes que dar de baja o traspasar tus negocios. Si solo cierras una temporada, mejor «Pausar mi plan», en «Tu plan».',
      'How do I take my business off Klendar?',
      'Only the owner can, at the end of “Your plan”, in “Leave Klendar” (or in My business → “Leave Klendar”; also on the <a href="/panel">web dashboard</a>). There you have, from least to most: “Hand over the business” to someone on your team, who has 14 days to accept, or “Delete the business”, for good: we cancel unused reservations and codes and let each person know, as well as anyone with stamps or gifts and your team. Before that, keep your data with “Download the business data”. Unused passes you\'ve sold still have to be honoured. To delete your account, you first have to take your businesses off Klendar or hand them over. If you\'re only closing for a season, “Pause my plan”, in “Your plan”, is better.',
      a_app_es='Solo el propietario, en Mi negocio → «Dar de baja el negocio» (también en el <a href="/panel">panel web</a>). Ahí tienes, de menos a más: «Traspasar el negocio» a alguien de tu equipo, que tiene 14 días para aceptarlo, o «Eliminar el negocio», para siempre: anulamos las reservas y los códigos sin usar y avisamos a cada persona, a quien tiene sellos o regalos y a tu equipo. Antes, guarda tus datos con «Descargar los datos del negocio». Los bonos vendidos sin gastar tienes que cumplirlos. Para borrar tu cuenta, antes tienes que dar de baja o traspasar tus negocios. Si solo cierras una temporada, mejor «Pausar mi plan».',
      a_app_en='Only the owner can, in My business → “Leave Klendar” (also on the <a href="/panel">web dashboard</a>). There you have, from least to most: “Hand over the business” to someone on your team, who has 14 days to accept, or “Delete the business”, for good: we cancel unused reservations and codes and let each person know, as well as anyone with stamps or gifts and your team. Before that, keep your data with “Download the business data”. Unused passes you\'ve sold still have to be honoured. To delete your account, you first have to take your businesses off Klendar or hand them over. If you\'re only closing for a season, “Pause my plan” is better.'),
    # P15
    P('dueno-lo-deja', 'negocios',
      'Si el propietario lo deja',
      'El propietario puede traspasar el negocio a alguien del equipo en «Dar de baja el negocio» → «Traspasar el negocio»: esa persona tiene 14 días para aceptarlo en «Invitaciones» y el anterior elige si sigue de encargado o sale. El propietario no puede salir del equipo sin traspasarlo o darlo de baja, y si quiere eliminar su cuenta, primero le llevamos a «Dar de baja el negocio». Si el propietario desaparece, su cuenta no se borra sola por inactividad, y alguien del equipo puede pedir la propiedad con «¿Es tu negocio?», al final de la ficha del negocio: avisamos al propietario, que tiene 7 días para contestar, y decide la administración de Klendar.',
      'If the owner leaves',
      'The owner can hand the business over to someone on the team in “Leave Klendar” → “Hand over the business”: that person has 14 days to accept it in “Invitations”, and the previous owner chooses whether to stay on as a manager or leave. The owner can’t leave the team without handing the business over or taking it off Klendar, and if they want to delete their account, we first take them to “Leave Klendar”. If the owner disappears, their account isn’t deleted automatically for inactivity, and someone on the team can claim the business with “Is this your business?”, at the end of the business page: we let the owner know, they have 7 days to reply, and Klendar’s administration decides.'),
]

# Lo de las funciones con IA (legal_ia.py), si tienen fecha: la pregunta de la
# traducción al día y las nuevas (la IA, el asistente, rellenar desde… y las ayudas).
import os as _os, sys as _sys  # noqa: E402
if _os.path.dirname(_os.path.abspath(__file__)) not in _sys.path:  # la carga tool/asistente_corpus.py desde la app
    _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
import legal_ia  # noqa: E402
PREGUNTAS = legal_ia.ayuda(PREGUNTAS, P)
# Contacto de quien reserva (legal_contacto.py), si tiene fecha: qué ve el negocio y cómo avisar.
import legal_contacto  # noqa: E402
PREGUNTAS = legal_contacto.ayuda(PREGUNTAS, P)
# «Ya tengo entrada» (RUNBOOK §4zzz-entrada; app_config.external_tickets, apagado en prod): la
# pregunta sale cuando Iván apruebe sus textos legales («Funciones nuevas - cambios en textos legales») y se
# publiquen. Ese día: la fecha aquí y, en la app, tool/sync_help.py y tool/asistente_corpus.py.
ENTRADA_DESDE = '2026-12-15'
if ENTRADA_DESDE:
    PREGUNTAS = PREGUNTAS + [P('ya-tengo-entrada', 'ti',
      '¿Puedo guardar en Klendar una entrada que compré fuera?',
      'Sí, en los eventos con enlace de entradas: abre el evento, pulsa «Ya tengo entrada» y escanea su QR o sube una foto, una captura o el PDF (en la app o en la web). Solo la ves tú y, en la app, también sin conexión. El evento sale en Planes con «Tienes entrada» y, si la entrada tiene QR, puedes añadirla a Google Wallet o a Apple Wallet. Klendar no la comprueba ni sabe si se ha usado. Se borra sola 30 días después del evento (te avisamos 3 días antes para que la descargues) y el plan se queda. Más en la <a href="/privacidad">política de privacidad</a>.',
      'Can I keep a ticket I bought elsewhere in Klendar?',
      'Yes, at events with a ticket link: open the event, tap “I already have a ticket” and scan its QR or upload a photo, a screenshot or the PDF (in the app or on the website). Only you can see it and, in the app, also offline. The event shows in Plans with “You have a ticket” and, if the ticket has a QR, you can add it to Google Wallet or Apple Wallet. Klendar doesn’t check it or know whether it’s been used. It’s deleted automatically 30 days after the event (we let you know 3 days before so you can download it) and the plan stays. More in the <a href="/en/privacy">privacy policy</a>.')]

# Programa de puntos (RUNBOOK §4zzz-puntos; app_config.loyalty_points, apagado en prod): las
# preguntas salen cuando Iván apruebe sus textos legales («Funciones nuevas - cambios en textos legales»,
# PROGRAMA DE PUNTOS) y se encienda. Ese día: la fecha aquí y, en la app, tool/sync_help.py y
# tool/asistente_corpus.py.
PUNTOS_DESDE = '2026-12-15'
if PUNTOS_DESDE:
    PREGUNTAS = PREGUNTAS + [
        P("puntos", "ti",
          "¿Cómo funcionan los puntos?",
          "Algunos negocios dan puntos: por lo que gastas (en euros enteros, hacia abajo), por cada visita (una al día) o por cada reserva a la que vas. Los tienes en la ficha del negocio y en Cuenta → «Tarjetas y bonos», junto a tus sellos, con todos los movimientos. Para usarlos, elige un premio y pulsa «Canjear»: te damos un código para enseñarlo en el local durante 30 días; si no lo usas o pulsas «Ya no lo quiero», te devolvemos los puntos. Cada negocio decide si caducan, y te avisamos antes. No son dinero, no se pueden pasar a otra persona y se pierden si eliminas la cuenta.",
          "How do points work?",
          "Some places give points: for what you spend (in whole euros, rounded down), for each visit (one a day) or for each booking you attend. You’ll find them on the place’s page and in Account → “Stamp cards and passes”, next to your stamps, with all your activity. To use them, choose a reward and tap “Redeem”: we give you a code to show at the venue within 30 days; if you don’t use it or tap “I don’t want it any more”, you get the points back. Each place decides whether they expire, and we remind you first. They aren’t money, can’t be passed to someone else and are lost if you delete your account.",
          a_app_es="Algunos negocios dan puntos: por lo que gastas, por cada visita (una al día) o por cada reserva a la que vas. Los tienes en la ficha del negocio y en Cuenta → «Tarjetas y bonos», junto a tus sellos, con todos los movimientos. Para usarlos, elige un premio y pulsa «Canjear»: te damos un código para enseñarlo en el local durante 30 días; si no lo usas o pulsas «Ya no lo quiero», te devolvemos los puntos. Cada negocio decide si caducan, y te avisamos antes. No son dinero, no se pueden pasar a otra persona y se pierden si eliminas la cuenta.",
          a_app_en="Some places give points: for what you spend, for each visit (one a day) or for each booking you attend. You’ll find them on the place’s page and in Account → “Stamp cards and passes”, next to your stamps, with all your activity. To use them, choose a reward and tap “Redeem”: we give you a code to show at the venue within 30 days; if you don’t use it or tap “I don’t want it any more”, you get the points back. Each place decides whether they expire, and we remind you first. They aren’t money, can’t be passed to someone else and are lost if you delete your account."),
        P("puntos-negocio", "negocios",
          "¿Cómo funciona el programa de puntos?",
          "En Mi negocio → Fidelizar → «Puntos» (también en el <a href=\"/panel\">panel web</a>) eliges una forma de dar puntos: por euro gastado (al validar, el precio de la oferta por las plazas; si apuntas el importe del ticket, cuenta el ticket), por visita (un canje o el QR del local, una al día) o por reserva a la que va. Decides cuántos, si caducan, un tope por persona y día (lo que pase lo apruebas tú) y los premios. Al canjear, la persona te enseña un código que validas como cualquier otro y ves cuántos puntos tiene. También puedes dar puntos sin código con «Dar en el momento». Tu equipo no suma puntos. Si lo apagas o cambias la forma, quien tenga puntos tiene 3 meses para usarlos y se lo avisamos.",
          "How does the points programme work?",
          "In My business → Loyalty → “Points” (also in the <a href=\"/panel\">web dashboard</a>) you choose one way to give points: per euro spent (when you validate, the offer price times the places; if you enter the receipt total, the receipt counts), per visit (a redemption or the venue QR, one a day) or per booking attended. You decide how many, whether they expire, a cap per person per day (you approve anything above it) and the rewards. When someone redeems, they show you a code you validate like any other and you see how many points they have. You can also give points without a code with “Give on the spot”. Your team doesn’t collect points. If you turn it off or change the way, people with points get 3 months to use them and we let them know.",
          a_app_es="En Mi negocio → Fidelizar → «Puntos» (también en el <a href=\"/panel\">panel web</a>) eliges una forma de dar puntos: por lo que se gasta (al validar, el precio de la oferta por las plazas; si apuntas el importe del ticket, cuenta el ticket), por visita (un canje o el QR del local, una al día) o por reserva a la que va. Decides cuántos, si caducan, un tope por persona y día (lo que pase lo apruebas tú) y los premios. Al canjear, la persona te enseña un código que validas como cualquier otro y ves cuántos puntos tiene. También puedes dar puntos sin código con «Dar en el momento». Tu equipo no suma puntos. Si lo apagas o cambias la forma, quien tenga puntos tiene 3 meses para usarlos y se lo avisamos.",
          a_app_en="In My business → Loyalty → “Points” (also in the <a href=\"/panel\">web dashboard</a>) you choose one way to give points: by spending (when you validate, the offer price times the places; if you enter the receipt total, the receipt counts), per visit (a redemption or the venue QR, one a day) or per booking attended. You decide how many, whether they expire, a cap per person per day (you approve anything above it) and the rewards. When someone redeems, they show you a code you validate like any other and you see how many points they have. You can also give points without a code with “Give on the spot”. Your team doesn’t collect points. If you turn it off or change the way, people with points get 3 months to use them and we let them know."),
    ]

# Los otros seis idiomas de la app (ayuda_idiomas.py, `ayuda_idiomas/<lang>.json`):
# `q_ca`, `a_ca`, `a_app_ca`… en cada pregunta. Falta una o se ha quedado atrás
# del español → `comprueba_idiomas` (abajo) falla.
import ayuda_idiomas  # noqa: E402
IDIOMAS = ayuda_idiomas.IDIOMAS
PREGUNTAS = ayuda_idiomas.pon(PREGUNTAS, PRECIOS)

PESTANAS = {
    'es': {'ti': 'Para ti', 'negocios': 'Para negocios'},
    'en': {'ti': 'For you', 'negocios': 'For businesses'},
    **{lang: ayuda_idiomas.TODAS[lang]['_pestanas'] for lang in ayuda_idiomas.NUEVOS},
}


# ── Categorías (Iván, 26-11): en cada pestaña, en el orden de quien llega por
# primera vez. Cada pregunta del centro de ayuda va en UNA categoría de su
# pestaña (`comprueba_categorias`, también en el pre-push): una pregunta nueva
# se añade aquí en su sitio. El orden de aquí es el de la web y el de la app
# (las de `app=False` no salen en la app). Los nombres en la app, en sus 8
# idiomas, salen de sus `.arb` (`helpCat_<id>`); los de aquí (es/en) son el
# respaldo si la app aún no conoce una categoría.
CATEGORIAS = {
    'ti': [
        ('empezar', 'Empezar', 'Getting started',
         ['cuanto-cuesta', 'cuenta-para-mirar', 'ciudades', 'por-que-veo-esto']),
        ('ofertas', 'Ofertas y códigos', 'Deals and codes',
         ['canjear', 'no-me-deja-canjear', 'codigo-no-funciona', 'codigo-caducado', 'precio-del-codigo', 'ya-no-lo-quiero', 'ya-la-canjeaste', 'codigo-pantalla-bloqueo', 'antes-de-cerrar', 'carne']),
        ('reservas', 'Reservas y colas', 'Bookings and queues',
         ['reservar-plaza', 'encargos', 'encargo-anular', 'no-fui', 'lista-de-espera', 'varias-plazas', 'ya-tengo-entrada', 'que-ve-el-negocio-reserva', 'cola-virtual', 'te-aviso-listo', 'avisame-hay-sitio']),
        ('planes', 'Tus planes', 'Your plans',
         ['voy', 'planes-en-el-calendario', 'dejar-de-seguir-serie', 'compartir-historias-whatsapp', 'resenas', 'amigos']),
        ('sellos', 'Sellos y regalos', 'Stamps and gifts',
         ['sellos-y-bonos', 'puntos', 'regalo-cumpleanos']),
        ('avisos', 'Avisos y ubicación', 'Alerts and location',
         ['notificaciones', 'favoritos', 'avisame-si', 'widgets', 'que-tal', 'ubicacion']),
        ('cuenta', 'Tu cuenta y privacidad', 'Your account and privacy',
         ['no-puedo-entrar', 'sancion', 'edad-18', 'idioma', 'huella', 'terminos-actualizados', 'cambiar-correo', 'borrar-cuenta', 'mis-datos', 'rrpp-que-ve', 'rrpp-ensenar-qr', 'ia']),
        ('problemas', 'Si algo falla', 'If something goes wrong',
         ['traduccion-no-correcta', 'algo-que-no-deberia', 'contenido-ilegal', 'oferta-no-respetada', 'asistente']),
    ],
    'negocios': [
        ('alta', 'Alta y condiciones', 'Signing up and terms',
         ['alta-negocio', 'varios-locales', 'socios', 'precio-negocio', 'comision', 'si-no-pago', 'pausar-plan', 'permanencia', 'orden', 'kit', 'dar-de-baja-negocio', 'dueno-lo-deja']),
        ('publicaciones', 'Publicar', 'Publishing',
         ['publicar', 'ensenar-qr-publicacion', 'repetir-cada-semana', 'antes-de-cerrar-negocio', 'rellenar-desde', 'ayudas-ia']),
        ('validar', 'Validar y clientes', 'Validating and customers',
         ['validar-codigos', 'deshacer-validacion', 'equipo', 'avisar-a-quien-reserva']),
        ('fidelizar', 'Fidelizar', 'Loyalty',
         ['sellos-negocio', 'puntos-negocio', 'bonos-negocio', 'cupon-proxima-visita', 'primera-visita', 'cumpleanos-negocio']),
        ('aforo', 'Aforo y colas', 'Capacity and queues',
         ['hay-sitio', 'aforo-en-directo', 'cola-virtual-negocio', 'te-aviso-listo-negocio']),
        ('resultados', 'Cifras y ficha', 'Stats and your page',
         ['cifras', 'cuanto-te-ha-traido', 'cerrar-unos-dias', 'horario-sin-confirmar']),
    ],
}
# Las que solo están si su texto legal tiene fecha (`legal_ia.py`, `legal_contacto.py`):
# pueden faltar sin que sea un error.
CONDICIONALES = {'ya-tengo-entrada', 'puntos', 'puntos-negocio', 'ia', 'asistente', 'rellenar-desde', 'ayudas-ia', 'que-ve-el-negocio-reserva', 'avisar-a-quien-reserva'}


def categoria_de(id):
    for para, cats in CATEGORIAS.items():
        for c in cats:
            if id in c[3]:
                return c[0]
    return None


def comprueba_categorias():
    """Toda pregunta del centro de ayuda en una categoría de su pestaña, y nada de más."""
    errores = []
    visibles = {p['id']: p for p in PREGUNTAS if p.get('ayuda', True)}
    ids_cat, puestas = set(), {}
    for para, cats in CATEGORIAS.items():
        for cid, n_es, n_en, ids in cats:
            if not cid or not n_es or not n_en:
                errores.append(f'categoría sin id o sin nombre en {para}')
            if cid in ids_cat:
                errores.append(f'categoría repetida: {cid}')
            ids_cat.add(cid)
            if f'cat-{cid}' in visibles or cid in visibles:
                errores.append(f'la categoría «{cid}» se llama como una pregunta (sus anclas chocarían)')
            if not any(i in visibles for i in ids):
                errores.append(f'categoría vacía: {para}/{cid}')
            for i in ids:
                if i in puestas:
                    errores.append(f'«{i}» está en dos categorías ({puestas[i]} y {cid})')
                puestas[i] = cid
                p = visibles.get(i)
                if p is None:
                    if i not in CONDICIONALES:
                        errores.append(f'«{i}» está en la categoría {cid} pero no es una pregunta del centro de ayuda')
                elif p['para'] != para:
                    errores.append(f'«{i}» es de «{p["para"]}» y está en una categoría de «{para}»')
    for i, p in visibles.items():
        if i not in puestas:
            errores.append(f'«{i}» ({p["para"]}) no tiene categoría: ponla en CATEGORIAS (ayuda.py)')
    assert not errores, 'categorías de la ayuda: ' + '; '.join(errores)


comprueba_categorias()


def nombre_categoria(cid, lang):
    for cats in CATEGORIAS.values():
        for c in cats:
            if c[0] == cid:
                return c[1] if lang == 'es' else c[2] if lang == 'en' else ayuda_idiomas.TODAS[lang]['_categorias'][cid]
    raise KeyError(cid)


def comprueba_idiomas():
    """Cada pregunta, pestaña y categoría en los ocho idiomas, y traducida del español de ahora."""
    malas = ayuda_idiomas.problemas(PREGUNTAS, CATEGORIAS, PESTANAS['es'])
    assert not malas, ('la Ayuda no está en los 8 idiomas (ayuda_idiomas.py --faltan): '
                       + '; '.join(malas[:12]) + (f' … y {len(malas) - 12} más' if len(malas) > 12 else ''))


if not _os.environ.get('AYUDA_SIN_IDIOMAS'):  # ayuda_idiomas.py --sella/--fuente: aún por poner al día
    comprueba_idiomas()


def de(para, lang=None, ayuda=True):
    """Las preguntas de una pestaña, en orden: por categorías, como en CATEGORIAS
    (con `ayuda=False`, las que solo están en Soporte, al final)."""
    orden = {i: n for n, i in enumerate(i for c in CATEGORIAS[para] for i in c[3])}
    xs = [p for p in PREGUNTAS if p['para'] == para and (p.get('ayuda', True) or not ayuda)]
    return sorted(xs, key=lambda p: orden.get(p['id'], len(orden)))


def categorias(para, lang, app=False):
    """[(id, nombre, [preguntas])] de una pestaña, sin las vacías (en la app, sin las `app=False`)."""
    por_id = {p['id']: p for p in de(para) if not app or p.get('app', True)}
    out = []
    for c in CATEGORIAS[para]:
        xs = [por_id[i] for i in c[3] if i in por_id]
        if xs:
            out.append((c[0], nombre_categoria(c[0], lang), xs))
    return out


def soporte(lang):
    """Las de Soporte, en su orden: [(pregunta, respuesta)]."""
    xs = sorted((p for p in PREGUNTAS if p.get('soporte')), key=lambda p: p['soporte'])
    return [(p.get(f'soporte_q_{lang}') or p[f'q_{lang}'], p.get(f'soporte_a_{lang}') or p[f'a_{lang}']) for p in xs]


def soporte_html(lang, correo=CORREO):
    """Las preguntas de Soporte en HTML (`<h3>` y `<p>`), con [correo]."""
    return '\n'.join(f'<h3>{q}</h3>\n<p>{a}</p>' for q, a in soporte(lang)).replace(CORREO, correo)


# ── El JSON para la app ──────────────────────────────────────────────────
from html.parser import HTMLParser  # noqa: E402
import hashlib  # noqa: E402
import json  # noqa: E402
import re  # noqa: E402

BASE = 'https://klendar.app'

# La app no enlaza a donde se ve el precio o se paga: el enlace se queda en texto.
SIN_ENLACE_EN_LA_APP = ('/precios', '/en/pricing', '/panel', '/en/dashboard', '/para-negocios', '/en/for-businesses')
# Lo que no puede salir en la copia de la app, ni en un idioma ni en otro.
PROHIBIDO_EN_LA_APP = re.compile(
    r'€|\bEUR\b|\beuros?\b|\bIVA\b|\bVAT\b|\d+[,.]\d\d\b|stripe|tarjeta de cr|credit card|'
    r'suscripci|subscription|«tu plan»|“your plan”|klendar\.app/panel|/precios|/pricing|'
    r'klendar-guia-negocios|si no pago|if i don.t pay',
    re.I)


class _Trozos(HTMLParser):
    """La respuesta en trozos: texto y enlaces (`{"t": …, "u": …}`)."""

    def __init__(self, app=False, lang=None):
        super().__init__(convert_charrefs=True)
        self.out, self.href, self.app, self.lang = [], None, app, lang

    def handle_starttag(self, tag, attrs):
        if tag == 'a':
            href = dict(attrs).get('href')
            self.href = None if self.app and href.startswith(SIN_ENLACE_EN_LA_APP) else _en_su_idioma(href, self.lang)
        elif tag not in ('strong', 'b', 'em'):
            raise ValueError(f'etiqueta no admitida en una respuesta: <{tag}>')

    def handle_endtag(self, tag):
        if tag == 'a':
            self.href = None

    def handle_data(self, data):
        if not data:
            return
        u = self.href
        if u and u.startswith('/'):
            u = BASE + u
        if not u and self.out and 'u' not in self.out[-1]:
            self.out[-1]['t'] += data
        else:
            self.out.append({'t': data, **({'u': u} if u else {})})


def _en_su_idioma(href, lang):
    """P15 · A-116: en ca, gl, eu, fr, de e it, el enlace a la página de ese
    idioma (los textos se escriben con los de la española o la inglesa), igual
    que las páginas /ca/preguntes… (`build_site.relocaliza`); también los
    textos legales, que tienen su traducción informativa en los 8. Lo que la
    app no enlaza (`SIN_ENLACE_EN_LA_APP`) se mira antes, con la dirección
    original."""
    if not href or lang in (None, 'es', 'en'):
        return href
    from build_site import relocaliza  # aquí: build_site importa este módulo
    m = re.fullmatch(r'href="([^"]*)"', relocaliza(f'href="{href}"', lang))
    return m.group(1) if m else href


def trozos(html, app=False, lang=None):
    t = _Trozos(app, lang)
    t.feed(html)
    t.close()
    return t.out


def texto_plano(html):
    return ''.join(x['t'] for x in trozos(html))


def comprueba_app(datos):
    """Falla si la copia de la app habla de precios o lleva a pagar, o si una
    pregunta no tiene una categoría de su pestaña."""
    malas = []
    cats = datos.get('categories') or {}
    for para in ('ti', 'negocios'):
        for c in cats.get(para, []):
            for lang in IDIOMAS:
                m = PROHIBIDO_EN_LA_APP.search(c.get(lang) or '')
                if m:
                    malas.append(f"categoría {c['id']}: «{m.group(0)}»")
    for lang in IDIOMAS:
        for para in ('ti', 'negocios'):
            validas = {c['id'] for c in cats.get(para, [])}
            for e in datos[lang][para]:
                texto = e['q'] + ' ' + ''.join(x['t'] + ' ' + x.get('u', '') for x in e['a'])
                m = PROHIBIDO_EN_LA_APP.search(texto)
                if m:
                    malas.append(f"{lang}/{e['id']}: «{m.group(0)}»")
                if e.get('c') not in validas:
                    malas.append(f"{lang}/{e['id']}: sin categoría válida de «{para}» ({e.get('c')!r})")
    assert not malas, 'la ayuda de la app habla de precios, lleva a pagar o va sin categoría: ' + '; '.join(malas)


def _por_idiomas(app):
    """{lang: {pestaña: [preguntas]}} en los 8 idiomas y `categories` (por pestaña,
    en orden, con su nombre en los 8)."""
    datos = {
        lang: {
            para: [{'id': p['id'], 'c': cid, 'q': p[f'q_{lang}'],
                    'a': trozos((p.get(f'a_app_{lang}') if app else None) or p[f'a_{lang}'], app=app, lang=lang)}
                   for cid, _, xs in categorias(para, lang, app=app) for p in xs]
            for para in ('ti', 'negocios')
        }
        for lang in IDIOMAS
    }
    cats = {
        para: [{'id': cid, **{lang: nombre_categoria(cid, lang) for lang in IDIOMAS}}
               for cid, _, _ in categorias(para, 'es', app=app)]
        for para in ('ti', 'negocios')
    }
    return {**datos, 'categories': cats}


def _con_version(datos):
    cuerpo = json.dumps(datos, ensure_ascii=False, sort_keys=True)
    return {
        'version': hashlib.sha1(cuerpo.encode('utf-8')).hexdigest()[:12],
        'contact': CORREO,
        'tabs': PESTANAS,
        **datos,
    }


def json_para_la_app():
    """Lo que descarga la app (`assets/ayuda.json`). Las preguntas, en los 8
    idiomas, en el orden de sus categorías y con `c` (la categoría);
    `categories`, por pestaña y en orden, con su nombre en los 8. Las versiones
    ya instaladas solo miran `es` y `en` (y no miran ni `c` ni `categories`):
    ven la misma lista, solo en otro orden."""
    datos = _por_idiomas(app=True)
    comprueba_app(datos)
    return _con_version(datos)


def json_para_la_web():
    """La Ayuda de «Tu cuenta» y del panel (`assets/ayuda-web.json`), en los 8
    idiomas: la de la web (con lo que habla de precios, según `PRECIOS`, y los
    enlaces de la web), con la misma forma que la de la app."""
    return _con_version(_por_idiomas(app=False))


if __name__ == '__main__':
    ids = [p['id'] for p in PREGUNTAS]
    assert len(ids) == len(set(ids)), 'ids repetidos'
    j = json_para_la_app()
    print(j['version'], {k: len(v) for k, v in j['es'].items()})
