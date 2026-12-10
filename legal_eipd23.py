# -*- coding: utf-8 -*-
"""Textos legales de la EIPD, partes 2 y 3 (aprobados por Iván y publicados el
10-12-2026: «sí, publícalos ya»).

Son los dos borradores de `Klendar para Ivan\\3 Legal y abogado\\Revisión
propia (diciembre)\\`, tal cual:
  · «Parte 2 - cambios en textos legales (para aprobar).txt»:
      A2 (privacidad, «Preguntas al reservar»), A3 (condiciones, 3 quaterdecies),
      A4 y E1 (dentro de T9, el apartado nuevo 3 nonies de los términos, que la
      parte 2 manda publicar con E1), A5 (términos, 3 octies: solo su cambio,
      sobre el texto publicado, porque T10 sigue sin aprobar), B1 (privacidad,
      informes de errores con permiso; interruptor `crash_consent`), C1 = T23
      (cookies) y C2 (privacidad, Cloudflare), D1 = T25 (eliminar la cuenta) y
      D2 (condiciones, 3 ter), E2 (privacidad, «No vino»; interruptor
      `no_show_rule`). A1 es la casilla de la app y la web (ya estaba); A6, sin
      cambios. Del anexo «Encargo de tratamiento» no se toca nada (la propia
      parte 2 propone no añadir las dos líneas del punto 6 ahora).
  · «Parte 3 - cambios en textos legales (para aprobar).txt», puntos 1 a 7
      (el 8 es de pantallas, ya programado).

Cómo funciona, igual que `legal_eipd1.py` (y detrás de él): si `EIPD23_DESDE`
tiene fecha, se sustituyen frases exactas (si una no está, o está dos veces,
para y dice cuál), se apunta la línea del historial y «Última actualización»
de cada página. Las condiciones para negocios NO tienen versión nueva (Iván,
10-12: no hay negocios reales, una sola versión en vigor al publicarse): siguen
en la 2026-12-10 de `legal_eipd1.py`, cuyo resumen pone al día la migración
20261299100000_textos23_condiciones_version de la app. Sin 15 días, sin avisos
y sin volver a aceptar nada (tampoco los términos: VERSION no se sube).

  · EIPD23_DESDE = None          → los textos de antes.
  · EIPD23_DESDE = 'AAAA-MM-DD'  → los textos nuevos.
"""
from legal_ia import _aplica_lista, fechas

# ════════════════════════════════════════════════════════════════════════════
# LA FECHA DEL DÍA EN QUE SE PUBLICARON (AAAA-MM-DD). La misma que
# EIPD1_DESDE: van en la misma versión de las condiciones.
# ════════════════════════════════════════════════════════════════════════════
EIPD23_DESDE = '2026-12-10'


def activo():
    return bool(EIPD23_DESDE)


# ════════════════════════════════════════════════════════════════════════════
# TÉRMINOS: A5 (3 octies) y T9 con A4 y E1 (3 nonies, nuevo)
# ════════════════════════════════════════════════════════════════════════════
T9_ES = (
    '<h2>3 nonies. Reservas de eventos</h2>\n'
    '<p>Algunos eventos admiten reserva de plaza en Klendar.</p>\n<ul>\n'
    '  <li>Reservar es gratis y en Klendar no se paga nada. Si el evento tiene precio, lo pagas al negocio, en el local o '
    'donde diga la publicación, con sus condiciones. El evento lo organiza y lo cumple el negocio.</li>\n'
    '  <li>Tu reserva es tu código: enséñalo en la puerta. El negocio puede pedirte que cumplas lo que dice la publicación '
    '(hora de llegada, edad, vestimenta, consumo mínimo).</li>\n'
    '  <li>Si no vas a ir, anula la reserva desde tu código cuanto antes: la plaza pasa a la lista de espera. Si no vas y no '
    'la has anulado, cuenta como «No vino». Con 4 «No vino» en 60 días, no podrás reservar durante 30 días; te avisamos al '
    'tercero. Si fuiste, pide que lo revisemos desde «Reservas a las que no fuiste»: lo mira una persona en menos de 72 '
    'horas y, mientras, no cuenta.</li>\n'
    '  <li>Si el negocio cambia la fecha, la hora o el sitio, o cancela el evento, te avisamos; si lo cancela, se anula tu '
    'reserva. Lo que hubieras pagado al negocio por tu cuenta se lo reclamas al negocio.</li>\n'
    '  <li>Lista de espera: si se libera una plaza, te avisamos y te la guardamos el tiempo que diga el aviso; si no la coges '
    'a tiempo, pasa a la siguiente persona.</li>\n'
    '  <li>Preguntas al reservar: el negocio puede hacerte preguntas para organizar el evento. Las de salud nunca son '
    'obligatorias y solo se responden si marcas su casilla; si respondes por quienes vienen contigo, hazlo solo si están de '
    'acuerdo, en general para el grupo y sin nombres.</li>\n'
    '  <li>Klendar no es parte del acuerdo entre tú y el negocio sobre el evento, pero te ayuda si algo va mal: escríbenos a '
    '<a href="mailto:info@klendar.app">info@klendar.app</a>.</li>\n'
    '</ul>\n\n')

T9_EN = (
    '<h2>3h. Event bookings</h2>\n'
    '<p>Some events let you book a place on Klendar.</p>\n<ul>\n'
    '  <li>Booking is free and nothing is paid on Klendar. If the event has a price, you pay the business, at the venue or '
    'wherever the publication says, on its terms. The event is organised and delivered by the business.</li>\n'
    '  <li>Your booking is your code: show it at the door. The business may ask you to meet what the publication says '
    '(arrival time, age, dress code, minimum spend).</li>\n'
    '  <li>If you\'re not going, cancel the booking from your code as soon as possible: the place goes to the waiting list. '
    'If you don\'t go and haven\'t cancelled it, it counts as a “no-show”. With 4 no-shows in 60 days, you won\'t be able to '
    'book for 30 days; we warn you at the third. If you did go, ask us to review it from “Bookings you missed”: a person '
    'looks at it within 72 hours and, meanwhile, it doesn\'t count.</li>\n'
    '  <li>If the business changes the date, time or place, or cancels the event, we let you know; if it cancels it, your '
    'booking is cancelled. Anything you paid the business directly, you claim from the business.</li>\n'
    '  <li>Waiting list: if a place frees up, we let you know and hold it for you for the time the notice says; if you don\'t '
    'take it in time, it goes to the next person.</li>\n'
    '  <li>Booking questions: the business may ask you questions to organise the event. Health questions are never required '
    'and are only answered if you tick their box; if you answer for the people coming with you, only do so if they agree, in '
    'general for the group and without names.</li>\n'
    '  <li>Klendar is not a party to the agreement between you and the business about the event, but it helps you if '
    'something goes wrong: write to us at <a href="mailto:info@klendar.app">info@klendar.app</a>.</li>\n'
    '</ul>\n\n')

TERMINOS = {
    'es': [
        # A5, sobre el 3 octies publicado (T10 sigue sin aprobar: solo cambia lo que cambia A5).
        ('si tienes una alergia, consúltalos o pregunta al negocio, y no escribas datos de salud en la nota.',
         'si tienes una alergia, consúltalos o pregunta al negocio. No escribas datos de salud en la nota: si los tiene, '
         'no se puede encargar.'),
        # T9 (con A4 y E1), detrás del 3 octies.
        ('<h2>4. Reseñas y contenido de usuarios</h2>', T9_ES + '<h2>4. Reseñas y contenido de usuarios</h2>'),
    ],
    'en': [
        ('if you have an allergy, check them or ask the business, and don\'t put health details in the note.',
         'if you have an allergy, check them or ask the business. Don\'t put health details in the note: if it has any, '
         'you can\'t place the pre-order.'),
        ('<h2>4. Reviews and user content</h2>', T9_EN + '<h2>4. Reviews and user content</h2>'),
    ],
}

# ════════════════════════════════════════════════════════════════════════════
# PRIVACIDAD: A2, B1, C2, E2 (parte 2) y 1–5 y 7 (parte 3)
# ════════════════════════════════════════════════════════════════════════════
PRIVACIDAD = {
    'es': [
        # A2
        ('solo la respondes si marcas su casilla de consentimiento; puedes retirarlo cuando quieras desde tu código y '
         'borramos esa respuesta</td>',
         'solo la respondes si marcas su casilla de consentimiento; puedes retirarlo cuando quieras desde tu código y '
         'borramos esa respuesta. Puedes responder por quienes vienen contigo, si están de acuerdo, en general para el '
         'grupo y sin nombres (por ejemplo, «2 sin gluten»). Antes de que un negocio pueda hacer una pregunta de salud, una '
         'persona de Klendar comprueba que solo pide lo necesario para el evento (alergias e intolerancias alimentarias, '
         'accesibilidad o movilidad, o lo imprescindible para una actividad física). En las respuestas que no son de salud '
         'no se pueden escribir datos de salud.</td>'),
        # B1
        ('<td>Informes de errores</td>', '<td>Informes de errores de la app (opcional)</td>'),
        ('<td>Interés legítimo (art. 6.1.f): que la app funcione</td>',
         '<td>Consentimiento (art. 6.1.a): la misma casilla que las estadísticas de uso («¿Nos ayudas a mejorar Klendar? '
         'Estadísticas de uso e informes de errores»), sin marcar al crear la cuenta o en Ajustes → Privacidad y datos; se '
         'retira igual. Sin ella, la app no manda informes de errores.</td>'),
        ('<td>Consentimiento (art. 6.1.a): casilla sin marcar al crear la cuenta o en Ajustes → Privacidad y datos; se '
         'retira igual</td>',
         '<td>Consentimiento (art. 6.1.a): la casilla «¿Nos ayudas a mejorar Klendar? Estadísticas de uso e informes de '
         'errores», sin marcar al crear la cuenta o en Ajustes → Privacidad y datos; se retira igual</td>'),
        # B1 (Firebase) y punto 7 de la parte 3 (ML Kit)
        ('<li><strong>Google Firebase</strong> (notificaciones push, informes de errores y, solo si lo aceptas, '
         'estadísticas de uso de la app; Google Ireland Ltd.; transferencias internacionales amparadas en el Marco de '
         'Privacidad de Datos UE-EE. UU. y cláusulas contractuales tipo).</li>',
         '<li><strong>Google Firebase</strong> (notificaciones push y, solo si lo aceptas, estadísticas de uso e informes '
         'de errores de la app; Google Ireland Ltd.; transferencias internacionales amparadas en el Marco de Privacidad de '
         'Datos UE-EE. UU. y cláusulas contractuales tipo). Al leer un código QR con la cámara en Android, el lector (ML '
         'Kit, de Google) manda a Google datos técnicos del móvil y de la app (modelo, versión, rendimiento y tamaño de la '
         'imagen) para sus diagnósticos. Nunca la imagen.</li>'),
        # C2
        ('cuenta las visitas de forma agregada con Cloudflare Web Analytics, sin cookies ni identificarte,',
         'nos da cifras de visitas en total (páginas pedidas y países), sin cookies ni scripts y sin identificarte,'),
        # Parte 3, 2a y 3 (finalidad de «Favoritos, reseñas, canjes y sellos»)
        ('Lo usa para mandarte, si quiere, un regalo con un mensaje.',
         'Lo usa para mandarte, si quiere, un regalo con un mensaje. Los centros sanitarios y las entidades sin ánimo de '
         'lucro (ONG y otras) no tienen esta lista: así nadie puede deducir tu salud, tu religión o tus ideas por los sitios '
         'a los que vas. Si no quieres salir en esas listas, actívalo en Ajustes → Privacidad y datos → «No aparecer en las '
         'listas de habituales»: dejas de salir desde ese momento.'),
        # E2 (al final de esa finalidad)
        ('el negocio solo sabe que no has podido sacar ese código</td>',
         'el negocio solo sabe que no has podido sacar ese código. Contar las reservas a las que no vas sin anularlas: con 4 '
         'en 60 días no puedes reservar durante 30 días. Si pides que lo revisemos, guardamos tu nota y lo que decidimos, 90 '
         'días desde la decisión.</td>'),
        # Parte 3, 3 (base) y E2 (base: «interés legítimo en que las plazas lleguen a quien va»)
        ('en agradecer a sus clientes, con datos que el negocio ya tiene</td>',
         'en agradecer a sus clientes, con datos que el negocio ya tiene; puedes oponerte con una casilla, sin dar motivos; '
         'contar las reservas a las que no vas, interés legítimo en que las plazas lleguen a quien va</td>'),
        # Parte 3, 2b (primera columna de «Amigos y planes»)
        ('nunca sabrás quién es; sale en la descarga de tus datos y se borra con tu cuenta)</td>',
         'nunca sabrás quién es; sale en la descarga de tus datos y se borra con tu cuenta). Tus planes en centros '
         'sanitarios y entidades sin ánimo de lucro (ONG y otras) no los ven tus amigos, aunque compartas tus planes, ni '
         'cuentan en «Habéis ido juntos».</td>'),
        # Parte 3, 2c y 4 («Notificaciones push»)
        ('así que tampoco espera a que acaben tus horas de silencio</td><td>Consentimiento, revocable en cualquier '
         'momento</td>',
         'así que tampoco espera a que acaben tus horas de silencio. Los avisos de un centro sanitario o de una entidad sin '
         'ánimo de lucro dicen solo «Tienes un aviso de Klendar» en la pantalla de bloqueo; el aviso entero lo ves al abrir '
         'Klendar. Si activas «Ocultar detalles en la pantalla de bloqueo» (Ajustes → Notificaciones), todos los avisos '
         'dicen solo «Tienes un aviso de Klendar».</td><td>Consentimiento, revocable en cualquier momento</td>'),
        # Parte 3, 5a y 2d («Los negocios ven tu nombre mostrado…»)
        ('(en su lista de asistentes, que pueden descargar, con el número de plazas, la hora y si has entrado)',
         '(en su lista de asistentes, con el número de plazas, la hora y si has entrado; el propietario y los encargados '
         'pueden descargarla solo con tu nombre mostrado, las plazas, el estado y tus respuestas que no son de salud)'),
        ('(si tiene «Agradecer a los habituales»)',
         '(si tiene «Agradecer a los habituales», no es un centro sanitario ni una entidad, y no has pedido no aparecer)'),
        # Parte 3, 1 (fila «Encargos», legal_encargos.py)
        ('los alérgenos del producto los ves antes de encargar. Si el producto es para mayores de 18, miramos la fecha de '
         'nacimiento de tu perfil</td>',
         'los alérgenos del producto los ves antes de encargar.</td>'),
    ],
    'en': [
        ('you only answer it if you tick its consent box; you can withdraw consent at any time from your code and we delete '
         'that answer</td>',
         'you only answer it if you tick its consent box; you can withdraw consent at any time from your code and we delete '
         'that answer. You can answer for the people coming with you, if they agree, in general for the group and without '
         'names (for example, “2 gluten-free”). Before a business can ask a health question, a person at Klendar checks '
         'that it only asks for what is needed for the event (food allergies and intolerances, accessibility or mobility, '
         'or what is strictly needed for a physical activity). Health data can\'t be written in answers that aren\'t about '
         'health.</td>'),
        ('<td>Crash reports</td>', '<td>App error reports (optional)</td>'),
        ('<td>Legitimate interest (art. 6(1)(f)): keeping the app working</td>',
         '<td>Consent (art. 6(1)(a)): the same box as usage statistics (“Will you help us improve Klendar? Usage '
         'statistics and error reports”), unticked at sign-up or in Settings → Privacy and data; withdrawn the same way. '
         'Without it, the app doesn\'t send error reports.</td>'),
        ('<td>Consent (art. 6(1)(a)): unticked box at sign-up or in Settings → Privacy and data; withdrawn the same '
         'way</td>',
         '<td>Consent (art. 6(1)(a)): the box “Will you help us improve Klendar? Usage statistics and error reports”, '
         'unticked at sign-up or in Settings → Privacy and data; withdrawn the same way</td>'),
        ('<li><strong>Google Firebase</strong> (push notifications, crash reports and, only if you agree, app usage '
         'statistics; Google Ireland Ltd.; international transfers covered by the EU-US Data Privacy Framework and standard '
         'contractual clauses).</li>',
         '<li><strong>Google Firebase</strong> (push notifications and, only if you agree, app usage statistics and error '
         'reports; Google Ireland Ltd.; international transfers covered by the EU-US Data Privacy Framework and standard '
         'contractual clauses). When you scan a QR code with the camera on Android, the scanner (ML Kit, from Google) sends '
         'Google technical data about the phone and the app (model, version, performance and image size) for its '
         'diagnostics. Never the image.</li>'),
        ('counts visits in aggregate with Cloudflare Web Analytics, without cookies or identifying you,',
         'gives us total visit figures (pages requested and countries), without cookies or scripts and without identifying '
         'you,'),
        ('It uses it to send you a gift with a message, if it wants.',
         'It uses it to send you a gift with a message, if it wants. Healthcare centres and non-profit organisations (NGOs '
         'and others) don\'t have this list: that way nobody can infer your health, your religion or your beliefs from the '
         'places you go to. If you don\'t want to appear on those lists, turn on Settings → Privacy and data → “Don\'t '
         'appear in lists of regulars”: you stop appearing from that moment.'),
        ('the business only knows you couldn\'t get that code</td>',
         'the business only knows you couldn\'t get that code. Counting the bookings you don\'t go to without cancelling '
         'them: with 4 in 60 days you can\'t book for 30 days. If you ask us to review one, we keep your note and what we '
         'decide, for 90 days from the decision.</td>'),
        ('in thanking its customers, with data the business already has</td>',
         'in thanking its customers, with data the business already has; you can object with a box, without giving '
         'reasons; counting the bookings you don\'t go to, legitimate interest in places going to people who do go</td>'),
        ('you\'ll never find out who they are; it\'s in your data download and is deleted with your account)</td>',
         'you\'ll never find out who they are; it\'s in your data download and is deleted with your account). Your plans at '
         'healthcare centres and non-profit organisations (NGOs and others) aren\'t seen by your friends, even if you share '
         'your plans, and don\'t count towards “You\'ve been to N plans together”.</td>'),
        ('so it doesn\'t wait for your quiet hours to end either</td><td>Consent, revocable at any time</td>',
         'so it doesn\'t wait for your quiet hours to end either. Notifications from a healthcare centre or a non-profit '
         'organisation only say “You have a notification from Klendar” on the lock screen; you see the full notification '
         'when you open Klendar. If you turn on “Hide details on the lock screen” (Settings → Notifications), all '
         'notifications only say “You have a notification from Klendar”.</td><td>Consent, revocable at any time</td>'),
        ('(on their attendee list, which they can download, with the number of places, the time and whether you got in)',
         '(on their attendee list, with the number of places, the time and whether you got in; the owner and managers can '
         'download it only with your display name, the places, the status and your answers that aren\'t about health)'),
        ('(if they have “Thank your regulars” on)',
         '(if they have “Thank your regulars” on, aren\'t a healthcare centre or an organisation, and you haven\'t asked '
         'not to appear)'),
        ('you can see the product\'s allergens before you order. If the product is for over-18s, we check the date of birth '
         'in your profile</td>',
         'you can see the product\'s allergens before you order.</td>'),
    ],
}

# ════════════════════════════════════════════════════════════════════════════
# COOKIES: C1 = T23
# ════════════════════════════════════════════════════════════════════════════
COOKIES = {
    'es': [('<p>Usamos <strong>Cloudflare Web Analytics</strong>, que no usa cookies ni guarda nada en tu navegador: un '
            'pequeño script envía a Cloudflare, por encargo nuestro, la página vista, la web de la que vienes, el tipo de '
            'navegador y dispositivo, el país y los tiempos de carga. Solo vemos cifras agregadas, sin identificarte ni '
            'seguirte entre sitios, y Cloudflare no las usa para nada más. No se usa en «Tu cuenta», en el panel ni en la '
            'administración, ni en las direcciones de baja de los correos o los enlaces de amigo. Tampoco en las páginas '
            'cuya dirección lleva tu zona («Cerca de mí») o el enlace de un RRPP, ni en Klendar en la tele '
            '(<code>/tv</code>) ni en la página del QR de mesa de un local (<code>/m/</code>).</p>',
            '<p>Contamos las visitas con las cifras que da nuestro proveedor de alojamiento, Cloudflare, al servir cada '
            'página: cuántas páginas se piden y desde qué países, siempre en total. No usamos cookies ni scripts de '
            'estadísticas, no guardamos nada en tu navegador y no te identificamos ni te seguimos entre sitios.</p>')],
    'en': [('<p>We use <strong>Cloudflare Web Analytics</strong>, which uses no cookies and stores nothing in your browser: '
            'a small script sends Cloudflare, on our behalf, the page viewed, the site you came from, your browser and '
            'device type, your country and load times. We only see aggregate figures, without identifying you or tracking '
            'you across sites, and Cloudflare does not use them for anything else. It isn\'t used in “Your account”, the '
            'business dashboard or admin, or on email unsubscribe links and friend links. Nor on pages whose address '
            'contains your area (“Near me”) or a promoter\'s link, or on Klendar on the TV (<code>/tv</code>) or on a '
            'venue\'s table QR page (<code>/m/</code>).</p>',
            '<p>We count visits with the figures our hosting provider, Cloudflare, gives us when it serves each page: how '
            'many pages are requested and from which countries, always in total. We don\'t use cookies or statistics '
            'scripts, we don\'t store anything in your browser and we don\'t identify you or track you across sites.</p>')],
}

# ════════════════════════════════════════════════════════════════════════════
# CONDICIONES PARA NEGOCIOS: A3 (3 quaterdecies), D2 (3 ter), parte 3 5b y 6
# (apartado 3). Misma versión 2026-12-10: solo se añade «3 ter» a los
# apartados de ese día en el aviso de arriba.
# ════════════════════════════════════════════════════════════════════════════
NEGOCIOS = {
    'es': [
        ('Puedes preguntar por salud (alergias, intolerancias…) solo si lo necesitas para preparar el evento y marcando la '
         'pregunta como de salud (Klendar la marca sola si detecta palabras de salud): esas preguntas no pueden ser '
         'obligatorias y quien reserva solo las responde si da su consentimiento.',
         'Puedes preguntar por salud solo si lo necesitas para preparar el evento y marcando la pregunta como de salud '
         '(Klendar la marca sola si detecta palabras de salud): esas preguntas no pueden ser obligatorias y quien reserva '
         'solo las responde si da su consentimiento, en general para su grupo y sin nombres. Una persona de Klendar revisa '
         'cada pregunta de salud antes de que la vea quien reserva (y otra vez si la cambias); solo se aprueban las de '
         'alergias e intolerancias alimentarias, necesidades de accesibilidad o movilidad y lo imprescindible para una '
         'actividad física concreta. Si no la aprobamos, te decimos por qué. Nunca preguntes por diagnósticos, medicación, '
         'salud mental, discapacidad sin relación con el evento, embarazo (salvo una actividad física que lo justifique) ni '
         'vacunas.'),
        ('Las condiciones y la caducidad tienen que ser claras y legales.',
         'Las condiciones y la caducidad tienen que ser claras y legales. La caducidad es de 3 meses como mínimo (o sin '
         'caducidad).'),
        ('solo para prestar el servicio, sin fines propios ni cesiones.</li>',
         'solo para prestar el servicio, sin fines propios ni cesiones. El CSV de asistentes, que solo descargan el '
         'propietario y los encargados, es responsabilidad del Negocio: no lo compartirá y lo borrará después del '
         'evento.</li>'),
        ('No puede copiarlos ni guardarlos fuera de Klendar: dejan de verse 7 días después del evento (en la cola, al acabar '
         'el día).</li>',
         'No puede copiarlos ni guardarlos fuera de Klendar: dejan de verse 7 días después del evento (en la cola, al acabar '
         'el día). Lo ve todo su equipo: el Negocio se asegura de que todos lo cumplen.</li>'),
        ('(apartados 1, 3, 3 quaterdecies, 6 y 7, y el anexo «Encargo de tratamiento») se aplican desde ese mismo día.',
         '(apartados 1, 3, 3 ter, 3 quaterdecies, 6 y 7, y el anexo «Encargo de tratamiento») se aplican desde ese mismo '
         'día.'),
    ],
    'en': [
        ('You may ask about health (allergies, intolerances…) only if you need it to prepare the event and by marking the '
         'question as a health question (Klendar marks it automatically if it detects health words): those questions can’t '
         'be required and people booking only answer them if they give their consent.',
         'You may ask about health only if you need it to prepare the event and by marking the question as a health question '
         '(Klendar marks it automatically if it detects health words): those questions can’t be required and people booking '
         'only answer them if they give their consent, in general for their group and without names. A person at Klendar '
         'reviews each health question before people booking see it (and again if you change it); only those about food '
         'allergies and intolerances, accessibility or mobility needs and what is strictly needed for a specific physical '
         'activity are approved. If we don\'t approve it, we tell you why. Never ask about diagnoses, medication, mental '
         'health, disability unrelated to the event, pregnancy (unless a physical activity justifies it) or vaccines.'),
        ('Conditions and expiry must be clear and lawful.',
         'Conditions and expiry must be clear and lawful. Expiry is at least 3 months (or no expiry).'),
        ('only to provide the service, with no purposes of its own and no disclosure.</li>',
         'only to provide the service, with no purposes of its own and no disclosure. The attendees CSV, which only the '
         'owner and managers can download, is the Business\'s responsibility: it will not share it and will delete it after '
         'the event.</li>'),
        ('It mustn\'t copy or keep them outside Klendar: they stop showing 7 days after the event (in the queue, at the end of '
         'the day).</li>',
         'It mustn\'t copy or keep them outside Klendar: they stop showing 7 days after the event (in the queue, at the end of '
         'the day). Its whole team sees them: the Business makes sure they all comply.</li>'),
        ('(sections 1, 3, 3m, 6 and 7, and the annex “Data processing agreement”) apply from that same day.',
         '(sections 1, 3, 3b, 3m, 6 and 7, and the annex “Data processing agreement”) apply from that same day.'),
    ],
}

# ════════════════════════════════════════════════════════════════════════════
# ELIMINAR LA CUENTA: D1 = T25
# ════════════════════════════════════════════════════════════════════════════
ELIMINAR = {
    'es': [('<li>Tus bonos y su historial (si te quedan usos, gástalos antes o pide al negocio lo que corresponda: después no '
            'podremos enseñarte cuántos te quedaban).</li>',
            '<li>Tus bonos y su historial. Si te quedan usos, gástalos antes o descarga el justificante de cada bono (en '
            '«Tarjetas y bonos» → el bono → «Descargar justificante»): dice qué negocio te lo vendió, cuándo, por cuánto y '
            'cuántos usos te quedan, para que puedas reclamárselo al negocio. Después de eliminar la cuenta ya no podremos '
            'enseñártelo.</li>')],
    'en': [('<li>Your passes and their history (if you have uses left, use them first or ask the business for what\'s due: '
            'afterwards we won\'t be able to show how many you had left).</li>',
            '<li>Your passes and their history. If you have uses left, use them first or download the receipt for each pass '
            '(in “Stamp cards and passes” → the pass → “Download receipt”): it says which business sold it to you, when, '
            'for how much and how many uses you have left, so you can claim it from the business. After you delete your '
            'account we won\'t be able to show it to you.</li>')],
}


def aplicar(ES, EN, E):
    """Cambia los cuerpos de las páginas (si EIPD23_DESDE tiene fecha), detrás de legal_eipd1."""
    if not activo():
        return
    for slug, d in (('terminos', TERMINOS), ('privacidad', PRIVACIDAD), ('cookies', COOKIES), ('negocios', NEGOCIOS),
                    ('eliminar-cuenta', ELIMINAR)):
        _aplica_lista(ES, slug, 'es', d['es'])
        _aplica_lista(EN, slug, 'en', d['en'])


# ════════════════════════════════════════════════════════════════════════════
# HISTORIAL DE CAMBIOS: (slug, fecha, ES, EN), en el orden en que se leen
# (los de la parte 3, que da el borrador, tal cual).
# ════════════════════════════════════════════════════════════════════════════
def cambios():
    if not activo():
        return []
    f = fechas(EIPD23_DESDE)
    return [
        ('terminos', f,
         'Reservas de eventos (apartado 3 nonies, nuevo): reservar, anular, «No vino» (con 4 en 60 días, 30 días sin '
         'reservar; puedes pedir que lo revisemos), la lista de espera y las preguntas al reservar. Encargos (3 octies): con '
         'datos de salud en la nota no se puede encargar.',
         'Event bookings (new section 3h): booking, cancelling, no-shows (with 4 in 60 days, 30 days without booking; you '
         'can ask us to review one), the waiting list and booking questions. Pre-orders (3g): with health details in the '
         'note you can\'t place the pre-order.'),
        ('privacidad', f,
         'Preguntas al reservar: puedes responder por tu grupo, en general y sin nombres; una persona de Klendar revisa cada '
         'pregunta de salud antes de que se vea, y en las respuestas que no son de salud no se pueden escribir datos de '
         'salud.',
         'Booking questions: you can answer for your group, in general and without names; a person at Klendar reviews each '
         'health question before it is seen, and health data can\'t be written in answers that aren\'t about health.'),
        ('privacidad', f,
         'Informes de errores de la app: solo con tu permiso, con la misma casilla que las estadísticas de uso.',
         'App error reports: only with your permission, with the same box as usage statistics.'),
        ('privacidad', f,
         'Cloudflare ya no cuenta las visitas con Web Analytics: nos da cifras en total, sin scripts.',
         'Cloudflare no longer counts visits with Web Analytics: it gives us total figures, without scripts.'),
        ('privacidad', f,
         'Reservas a las que no vas sin anularlas («No vino»): con 4 en 60 días no puedes reservar durante 30 días; si pides '
         'que lo revisemos, guardamos tu nota y lo decidido 90 días.',
         'Bookings you don\'t go to without cancelling them (no-shows): with 4 in 60 days you can\'t book for 30 days; if you '
         'ask us to review one, we keep your note and the decision for 90 days.'),
        ('privacidad', f,
         'Encargos: quitamos la frase de los productos para mayores de 18; desde el 10-12 toda cuenta tiene 18 años o más.',
         'Pre-orders: we removed the sentence about products for over-18s; since 10 December every account belongs to '
         'someone aged 18 or over.'),
        ('privacidad', f,
         'Centros sanitarios y entidades sin ánimo de lucro: sin lista de habituales, sus planes no los ven tus amigos y sus '
         'avisos no dicen el nombre en la pantalla de bloqueo.',
         'Healthcare centres and non-profit organisations: no list of regulars, your friends don\'t see your plans there and '
         'their notifications don\'t show the name on the lock screen.'),
        ('privacidad', f,
         'Puedes pedir no aparecer en las listas de habituales de los negocios (Ajustes → Privacidad y datos).',
         'You can ask not to appear in businesses\' lists of regulars (Settings → Privacy and data).'),
        ('privacidad', f,
         'La lista de asistentes solo la descargan el propietario y los encargados, con menos datos.',
         'The attendee list can only be downloaded by the owner and managers, with less data.'),
        ('privacidad', f,
         'Notificaciones: «Ocultar detalles en la pantalla de bloqueo». El lector de QR de Android (Google ML Kit) y qué '
         'datos técnicos manda a Google.',
         'Notifications: “Hide details on the lock screen”. The Android QR scanner (Google ML Kit) and what technical data '
         'it sends Google.'),
        ('cookies', f,
         'Estadísticas de visitas: ya no usamos Cloudflare Web Analytics ni ningún script; contamos las visitas en total con '
         'las cifras que da Cloudflare al servir las páginas.',
         'Visit statistics: we no longer use Cloudflare Web Analytics or any script; we count visits in total with the '
         'figures Cloudflare gives when serving the pages.'),
        ('negocios', f,
         'Apartado 3 quaterdecies: cada pregunta de salud la revisa una persona de Klendar antes de que se vea, qué se '
         'aprueba y qué nunca se pregunta; se responde en general para el grupo y sin nombres. Apartado 3 ter: un bono '
         'caduca a los 3 meses como pronto (o no caduca). Apartado 3: el CSV de asistentes y que el contacto de quien '
         'reserva lo ve todo el equipo. Se aplica desde que se publica.',
         'Section 3m: a person at Klendar reviews each health question before it is seen, what is approved and what is '
         'never asked; answers are given in general for the group and without names. Section 3b: a pass expires after 3 '
         'months at the earliest (or doesn\'t expire). Section 3: the attendees CSV, and the whole team sees the contact '
         'details of people who book. It applies from publication.'),
        ('eliminar-cuenta', f,
         'Bonos: antes de eliminar la cuenta, descarga el justificante de cada bono para reclamárselo al negocio.',
         'Passes: before deleting your account, download the receipt for each pass so you can claim it from the business.'),
    ]
