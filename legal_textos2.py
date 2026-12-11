# -*- coding: utf-8 -*-
"""Textos legales, TANDA 2 (Iván los aprobó el 10-12-2026 y decidió que los
términos SÍ se vuelven a aceptar; publicados el 11-12).

Salen de `Klendar para Ivan\\3 Legal y abogado\\Revisión propia (diciembre)\\
Tanda 2 - textos (para publicar).txt`, con la variante «SI SE VUELVEN A
ACEPTAR» de T7:

  · Cabecera de la privacidad, los términos, las cookies, el aviso legal, las
    normas y «Eliminar tu cuenta»: «En vigor desde el …» (T7). En los términos,
    además, que es la versión que pedimos aceptar desde esa fecha.
  · Términos: 5 bis, qué pasa si se incumplen (T12), y «Ya tengo entrada» en el
    3 nonies (ENT-4). Versión NUEVA de los términos (VERSION de build_legal.py y
    `app_config.terms` con la migración 20261299800100 de la app): quien aceptó
    la del 29-9 los vuelve a aceptar, con «Qué cambia».
  · Condiciones para negocios: el último párrafo del 5, la baja decidida por
    Klendar con 30 días y sin preaviso solo en los casos del art. 4.4 P2B (T16).
    Versión nueva 2026-12-11, que se aplica al publicarse (no hay negocios
    reales; migración 20261299800110 de la app).
  · Privacidad: la fila de «Ya tengo entrada» (ENT-1), Google y Apple Wallet
    (ENT-2), el widget en un sitio sensible (ENT-3, sustituye a la frase de
    SENS-1 del 10-12), las entradas en «Descargar mis datos», menores (MEN-1),
    el asistente (ASI-1) y el correo en los encargos (ENC-1).
  · Cookies: «La app» (CK-1 + ENT-5).
  · Eliminar tu cuenta: las entradas guardadas (ENT-7).

NO entran: la EIPD (v1.3, más tarde) ni los textos del programa de puntos.

Como `legal_textos1.py`: frases exactas (si una no está, o está dos veces, para
y dice cuál), una línea en el historial de cada página y «Última actualización».
  · TEXTOS2_DESDE = None          → los textos de antes.
  · TEXTOS2_DESDE = 'AAAA-MM-DD'  → los textos nuevos.
"""
import re
import sys

from legal_ia import _aplica_lista, fecha, fechas

TEXTOS2_DESDE = '2026-12-11'

# La versión de los términos que se vuelve a aceptar (VERSION de build_legal.py, que lo comprueba) y la de las
# condiciones para negocios (fila nueva de VERSIONES_NEGOCIOS).
VERSION_TERMINOS = TEXTOS2_DESDE
VERSION_NEGOCIOS = TEXTOS2_DESDE
# La versión de los términos de antes (la que dice la cabecera nueva).
ANTERIOR = {'es': '29 de septiembre de 2026', 'en': '29 September 2026'}


def activo():
    return bool(TEXTOS2_DESDE)


# ════════════════════════════════════════════════════════════════════════════
# T7 · La cabecera: «En vigor desde el …»
# ════════════════════════════════════════════════════════════════════════════
VIGOR_SLUGS = ('privacidad', 'terminos', 'cookies', 'aviso-legal', 'normas', 'eliminar-cuenta')


def vigor(slug, lang, cuando):
    """Lo que va detrás de «Última actualización · Versión» en la cabecera (T7); `cuando`, en el idioma."""
    if not activo() or slug not in VIGOR_SLUGS:
        return ''
    if slug == 'terminos':
        if lang == 'es':
            return (f'<br>En vigor desde el {cuando}. Es la versión que pedimos aceptar desde esa fecha; lo que cambia '
                    f'respecto a la anterior ({ANTERIOR["es"]}) lo tienes resumido en la app al aceptarla y, entero, en el '
                    '<a href="#historial">historial</a>, al final.')
        return (f'<br>In force since {cuando}. It\'s the version we ask you to accept from that date; what changes from the '
                f'previous one ({ANTERIOR["en"]}) is summarised in the app when you accept it and, in full, in the '
                '<a href="#historial">history</a>, at the end.')
    return f'<br>En vigor desde el {cuando}.' if lang == 'es' else f'<br>In force since {cuando}.'


# ════════════════════════════════════════════════════════════════════════════
# TÉRMINOS · T12 (5 bis) y ENT-4 (3 nonies)
# ════════════════════════════════════════════════════════════════════════════
T12_ES = (
    '<h2>5 bis. Qué pasa si se incumplen estos términos o las Normas</h2>\n'
    '<p>Según la gravedad:</p>\n<ul>\n'
    '  <li>Leve y por primera vez (por ejemplo, una reseña con insultos): retiramos el contenido y te avisamos con el '
    'motivo.</li>\n'
    '  <li>Si se repite, o es más serio (avisos falsos de «Estaba cerrado», peticiones de grupo para molestar, varias '
    'cuentas en un sorteo): suspendemos la cuenta de 7 a 30 días. Te decimos el motivo y el día en que termina; ese día la '
    'cuenta vuelve a funcionar sola, y lo que tuvieras pausado por la suspensión (por ejemplo, tu negocio) vuelve a '
    'verse.</li>\n'
    '  <li>Si es grave o se repite después de una suspensión (contenido ilegal, fraude en canjes o bonos, acoso, hacerse '
    'pasar por un negocio o por otra persona, cualquier contenido sexual con menores): cerramos la cuenta, sin aviso previo '
    'cuando la ley o la seguridad de otras personas lo piden.</li>\n'
    '</ul>\n'
    '<p>Antes de suspender por repetir, te avisamos. Quien presenta, una y otra vez, denuncias o avisos claramente '
    'infundados recibe primero un aviso y, si sigue, no puede enviar denuncias durante 7 a 30 días; las demás funciones '
    'siguen igual.</p>\n'
    '<p>Siempre te decimos el motivo, por un aviso en la app y por correo, y puedes pedir que lo revise una persona, en un '
    'plazo de 6 meses, escribiendo a <a href="mailto:info@klendar.app">info@klendar.app</a>.</p>\n\n')
T12_EN = (
    '<h2>5a. What happens if these terms or the Guidelines are breached</h2>\n'
    '<p>Depending on how serious it is:</p>\n<ul>\n'
    '  <li>Minor and for the first time (for example, a review with insults): we remove the content and let you know the '
    'reason.</li>\n'
    '  <li>If it happens again, or it\'s more serious (false “It was closed” reports, group requests made to annoy, several '
    'accounts in a giveaway): we suspend the account for 7 to 30 days. We tell you the reason and the day it ends; on that '
    'day the account works again by itself, and whatever you had paused because of the suspension (for example, your '
    'business) is shown again.</li>\n'
    '  <li>If it\'s serious or happens again after a suspension (illegal content, fraud with redemptions or passes, '
    'harassment, impersonating a business or another person, any sexual content involving minors): we close the account, '
    'without prior warning when the law or other people\'s safety requires it.</li>\n'
    '</ul>\n'
    '<p>Before suspending for repeat breaches, we warn you. Anyone who repeatedly files clearly unfounded reports or alerts '
    'first gets a warning and, if they carry on, can\'t send reports for 7 to 30 days; all other features stay the '
    'same.</p>\n'
    '<p>We always tell you the reason, through a notification in the app and by email, and you can ask for a person to '
    'review it, within 6 months, by writing to <a href="mailto:info@klendar.app">info@klendar.app</a>.</p>\n\n')

ENT4_ES = (
    '<li>Entradas compradas fuera («Ya tengo entrada»): si compraste la entrada en otra web, puedes guardarla en Klendar '
    'para enseñarla en la puerta. La entrada es la que te dio quien la vendió: Klendar no la vende, no la comprueba y no '
    'sabe si se ha usado; si hay un problema con ella, lo arreglas con quien te la vendió. Guarda solo entradas tuyas o de '
    'quienes vienen contigo. La borramos 30 días después del evento, también si el negocio quita el evento (te avisamos 3 '
    'días antes): si la quieres conservar, descárgala o añádela a tu monedero. Lo que hayas añadido a tu monedero o '
    'descargado no lo borramos nosotros.</li>\n  ')
ENT4_EN = (
    '<li>Tickets bought elsewhere (“I already have a ticket”): if you bought the ticket on another website, you can save it '
    'in Klendar to show it at the door. The ticket is the one the seller gave you: Klendar doesn\'t sell it, doesn\'t check '
    'it and doesn\'t know whether it\'s been used; if there\'s a problem with it, you sort it out with whoever sold it to '
    'you. Only save tickets that are yours or belong to the people coming with you. We delete it 30 days after the event, '
    'also if the business removes the event (we let you know 3 days before): if you want to keep it, download it or add it '
    'to your wallet. We don\'t delete what you\'ve added to your wallet or downloaded.</li>\n  ')

TERMINOS = {
    'es': [
        ('<li>Klendar no es parte del acuerdo entre tú y el negocio sobre el evento,',
         ENT4_ES + '<li>Klendar no es parte del acuerdo entre tú y el negocio sobre el evento,'),
        ('<h2>6. Disponibilidad y cambios</h2>', T12_ES + '<h2>6. Disponibilidad y cambios</h2>'),
    ],
    'en': [
        ('<li>Klendar is not a party to the agreement between you and the business about the event,',
         ENT4_EN + '<li>Klendar is not a party to the agreement between you and the business about the event,'),
        ('<h2>6. Availability and changes</h2>', T12_EN + '<h2>6. Availability and changes</h2>'),
    ],
}

# ════════════════════════════════════════════════════════════════════════════
# CONDICIONES PARA NEGOCIOS · T16 (apartado 5, último párrafo) y la versión de arriba (T18)
# ════════════════════════════════════════════════════════════════════════════
T16_ES = (
    '<p>Klendar puede dar por terminado el contrato con un Negocio avisándole, con el motivo, por correo y en el panel, al '
    'menos 30 días antes. Desde ese aviso el negocio deja de verse en Klendar y se anulan, avisando a cada persona, las '
    'reservas y los códigos sin usar; durante esos 30 días, el Negocio puede descargar sus datos desde «Dar de baja el '
    'negocio» y, si Klendar se ha equivocado, Klendar puede deshacer la baja. Cuando el motivo es un incumplimiento grave de '
    'estas condiciones (por ejemplo, no honrar ofertas, contenido ilícito, fraude en canjes o bonos, o suplantar a otro '
    'negocio), Klendar suspende el servicio desde ese momento, con el motivo, y lo termina pasados esos 30 días.</p>\n'
    '<p>Klendar solo puede terminarlo sin preaviso, también con el motivo, cuando: a) una ley o una autoridad le obligue a '
    'dejar de prestarle el servicio de inmediato; b) por un motivo imperativo que no permita esperar, o c) el Negocio haya '
    'incumplido estas condiciones de forma repetida después de haber sido avisado. En esos casos los datos se eliminan en '
    'el momento; puedes pedirnos lo que la ley nos obligue a conservar (por ejemplo, las facturas).</p>\n'
    '<p>En todos los casos, el Negocio puede pedir que se revise la decisión, en el plazo de 6 meses, escribiendo a '
    '<a href="mailto:info@klendar.app">info@klendar.app</a>.</p>')
T16_EN = (
    '<p>Klendar may end the contract with a Business by notifying it, with the reason, by email and in the dashboard, at '
    'least 30 days in advance. From that notice the business is no longer shown on Klendar and unused bookings and codes '
    'are cancelled, letting each person know; during those 30 days, the Business can download its data from “Leave '
    'Klendar” and, if Klendar has made a mistake, Klendar can undo the termination. When the reason is a serious breach of '
    'these terms (for example, not honouring deals, unlawful content, fraud with redemptions or passes, or impersonating '
    'another business), Klendar suspends the service from that moment, with the reason, and ends it after those 30 '
    'days.</p>\n'
    '<p>Klendar may only end it without notice, also with the reason, when: a) a law or an authority requires it to stop '
    'providing the service immediately; b) there is an overriding reason that doesn\'t allow waiting, or c) the Business '
    'has repeatedly breached these terms after being warned. In those cases the data is deleted at once; you can ask us for '
    'what the law requires us to keep (for example, invoices).</p>\n'
    '<p>In all cases, the Business can ask for the decision to be reviewed, within 6 months, by writing to '
    '<a href="mailto:info@klendar.app">info@klendar.app</a>.</p>')


def _negocios(lang):
    hoy = fecha(TEXTOS2_DESDE, lang)
    if lang == 'es':
        return [
            ('<p>Klendar puede resolver el contrato por incumplimiento grave (no honrar ofertas, contenido ilícito, fraude en '
             'canjes) con comunicación motivada.</p>', T16_ES),
            ('Versión vigente: 2026-12-10, en vigor desde el 10 de diciembre de 2026.',
             f'Versión vigente: {VERSION_NEGOCIOS}, en vigor desde el {hoy}.'),
        ]
    return [
        ('<p>Klendar may terminate the contract for serious breach (not honouring deals, unlawful content, redemption '
         'fraud) with a reasoned notice.</p>', T16_EN),
        ('Current version: 2026-12-10, in force since 10 December 2026.',
         f'Current version: {VERSION_NEGOCIOS}, in force since {hoy}.'),
    ]


def versiones_negocios():
    """Fila nueva de VERSIONES_NEGOCIOS (versión, publicada, se aplica desde): el mismo día (no hay negocios reales)."""
    if not activo():
        return []
    return [(VERSION_NEGOCIOS, TEXTOS2_DESDE, TEXTOS2_DESDE)]


# ════════════════════════════════════════════════════════════════════════════
# PRIVACIDAD · ENT-1, ENT-2, ENT-3, «Descargar mis datos», MEN-1, ASI-1 y ENC-1
# ════════════════════════════════════════════════════════════════════════════
ENT1_ES = (
    '<tr><td>Entradas que guardas («Ya tengo entrada»)</td>'
    '<td>Las entradas que compraste fuera de Klendar y guardas tú para un evento: lo que dice su QR (si la escaneas o si lo '
    'leemos en la foto), la foto, la captura o el PDF que subes (le quitamos el autor, el título y las fechas que lleve '
    'dentro antes de subirlo), su nombre de archivo, el evento y cuándo la guardaste. Una copia en tu móvil, para verla sin '
    'conexión.</td>'
    '<td>Guardarla para que la enseñes en la puerta, también sin conexión, y que salga «Tienes entrada» en tus planes y en '
    'el widget; si lo pides, crear el pase para Google Wallet o Apple Wallet. No la comprobamos ni sabemos si se usó. Nadie '
    'más la ve: ni el negocio ni tus amigos.</td>'
    '<td>Ejecución del contrato (art. 6.1.b RGPD): es una función que tú eliges usar.</td>'
    '<td>Las entradas se borran 30 días después del evento, también si el negocio quita el evento antes (te avisamos 3 días '
    'antes para que las descargues o las añadas a tu monedero). Después solo guardamos que tuviste entrada en ese evento, '
    'para tus planes, hasta que lo quites tú (con «Quitar de Klendar») o elimines la cuenta. Si quitas la entrada o eliminas '
    'la cuenta, se borra al momento. La copia del móvil se borra al cerrar sesión o al desinstalar la app, y no va a las '
    'copias de seguridad del móvil (iCloud ni Google). Lo que hayas añadido a tu monedero o descargado no lo borramos '
    'nosotros.</td></tr>')
ENT1_EN = (
    '<tr><td>Tickets you save (“I already have a ticket”)</td>'
    '<td>The tickets you bought outside Klendar and save yourself for an event: what its QR says (if you scan it or if we '
    'read it from the photo), the photo, screenshot or PDF you upload (we remove the author, title and dates it may contain '
    'before uploading it), its file name, the event and when you saved it. A copy on your phone, to see it offline.</td>'
    '<td>Keeping it so you can show it at the door, also offline, and so that “You have a ticket” shows in your plans and in '
    'the widget; if you ask, creating the pass for Google Wallet or Apple Wallet. We don\'t check it or know whether it was '
    'used. Nobody else sees it: not the business, not your friends.</td>'
    '<td>Performance of the contract (art. 6(1)(b) GDPR): it\'s a feature you choose to use.</td>'
    '<td>Tickets are deleted 30 days after the event, also if the business removes the event earlier (we let you know 3 '
    'days before so you can download them or add them to your wallet). After that we only keep the fact that you had a '
    'ticket for that event, for your plans, until you remove it yourself (with “Remove from Klendar”) or delete your '
    'account. If you remove the ticket or delete your account, it\'s deleted at once. The copy on your phone is deleted when '
    'you log out or uninstall the app, and doesn\'t go into your phone\'s backups (iCloud or Google). We don\'t delete what '
    'you\'ve added to your wallet or downloaded.</td></tr>')
_FAVORITOS = {'es': re.compile(r'<tr><td>Favoritos, reseñas, canjes y sellos</td>.*?</tr>', re.S),
              'en': re.compile(r'<tr><td>Favourites, reviews, redemptions and stamps</td>.*?</tr>', re.S)}

PRIVACIDAD = {
    'es': [
        # ENT-2
        ('Si añades un canje a <strong>Google Wallet</strong>, Google recibe los datos del pase (oferta, negocio y código) '
         'como responsable independiente.',
         'Si añades un canje o una entrada que has guardado a <strong>Google Wallet</strong> o a <strong>Apple '
         'Wallet</strong>, Google o Apple reciben los datos del pase (el evento o la oferta, el negocio, la fecha y el lugar, '
         'y el código o el QR de la entrada) como responsables independientes, con sus propias condiciones. Para Apple '
         'Wallet, el pase se crea en nuestro servidor y se guarda allí hasta que lo descargas: se borra solo, como mucho un '
         'día después. Lo que hayas añadido a tu monedero o descargado no lo borramos nosotros.'),
        # ENT-3 (sustituye la frase de SENS-1 del 10-12)
        ('Una copia de tus planes de hoy (título, negocio y horas) y de tus códigos pendientes',
         'Una copia de tus planes de hoy (título, negocio, horas y si tienes entrada) y de tus códigos pendientes'),
        ('la del código que toca en ese momento también en tu reloj</td>',
         'la del código que toca en ese momento también en tu reloj. Si el plan es en un sitio sensible (un centro '
         'sanitario, una ONG u otro marcado como sensible), en el widget, la pantalla de bloqueo y el reloj sale solo «Tu '
         'plan», sin el título ni el negocio.</td>'),
        ('. Ojo: el widget, la pantalla de bloqueo y el reloj enseñan el nombre del negocio, también si es un sitio '
         'sensible, y cualquiera que vea tu móvil o tu reloj puede leerlo. Si no quieres, no añadas el widget o apaga '
         '«Pantalla de bloqueo» en Ajustes → Notificaciones</td>', '</td>'),
        # «Descargar mis datos» (con ENT-1)
        ('y <a href="/eliminar-cuenta">eliminar tu cuenta</a> por completo.',
         'y <a href="/eliminar-cuenta">eliminar tu cuenta</a> por completo. El fichero incluye, si las tienes, las entradas '
         'que guardaste: un enlace para descargar cada una, que caduca en 24 horas (como los de tus fotos).'),
        # MEN-1
        ('Si crees que alguien menor tiene cuenta, escríbenos a <a href="mailto:info@klendar.app">info@klendar.app</a>.',
         'Si crees que alguien menor tiene cuenta, escríbenos a <a href="mailto:info@klendar.app">info@klendar.app</a>. Si '
         'al registrarte pones una fecha de nacimiento de menos de 18 años, no creamos la cuenta ni guardamos la fecha. Si '
         'entraste con Google o Apple y no terminas el registro, borramos lo que se creó como mucho en 24 horas.'),
        # ASI-1
        ('no siempre se pueden quitar: no los escribas</td>',
         'no siempre se pueden quitar: no los escribas. Las preguntas sobre salud y las que tratan algo grave no se mandan '
         'como contexto en las preguntas siguientes: solo se usa la conversación normal</td>'),
        # ENC-1
        ('tu nombre mostrado, lo encargado y tu nota. Si el negocio puede ver tu contacto, ve también tu correo y ese '
         'teléfono, solo para avisarte de ese encargo</td>',
         'tu nombre mostrado, lo encargado y tu nota y, solo si antes de encargar te enseñamos la línea «(nombre del '
         'negocio) verá tu correo…», tu correo y ese teléfono, para avisarte del encargo. En los encargos hechos antes del '
         '{hoy} no ve tu correo ni ese teléfono</td>'),
    ],
    'en': [
        ('If you add a redemption to <strong>Google Wallet</strong>, Google receives the pass data (deal, business and code) '
         'as an independent controller.',
         'If you add a redemption or a ticket you\'ve saved to <strong>Google Wallet</strong> or <strong>Apple '
         'Wallet</strong>, Google or Apple receive the pass data (the event or the deal, the business, the date and place, '
         'and the code or the ticket\'s QR) as independent controllers, under their own terms. For Apple Wallet, the pass is '
         'created on our server and kept there until you download it: it\'s deleted automatically, at most a day later. We '
         'don\'t delete what you\'ve added to your wallet or downloaded.'),
        ('A copy of today\'s plans (title, business and times) and of your pending codes',
         'A copy of today\'s plans (title, business, times and whether you have a ticket) and of your pending codes'),
        ('the code that\'s due at that moment also on your watch</td>',
         'the code that\'s due at that moment also on your watch. If the plan is at a sensitive place (a healthcare centre, '
         'an NGO or another place marked as sensitive), the widget, the lock screen and the watch only show “Your plan”, '
         'without the title or the business.</td>'),
        ('. Note: the widget, the lock screen and the watch show the business\'s name, also if it\'s a sensitive place, and '
         'anyone who sees your phone or watch can read it. If you don\'t want that, don\'t add the widget or turn off “Lock '
         'screen” in Settings → Notifications</td>', '</td>'),
        ('and <a href="/en/delete-account">delete your account</a> entirely.',
         'and <a href="/en/delete-account">delete your account</a> entirely. The file includes, if you have any, the tickets '
         'you saved: a link to download each one, which expires in 24 hours (like those for your photos).'),
        ('If you think someone under 18 has an account, write to us at <a href="mailto:info@klendar.app">info@klendar.app</a>.',
         'If you think someone under 18 has an account, write to us at <a href="mailto:info@klendar.app">info@klendar.app</a>. '
         'If you enter a date of birth under 18 when signing up, we don\'t create the account or keep the date. If you signed '
         'in with Google or Apple and don\'t finish signing up, we delete what was created within 24 hours at most.'),
        ('can\'t always be removed: don\'t write them</td>',
         'can\'t always be removed: don\'t write them. Questions about health and those about something serious aren\'t sent '
         'as context with the following questions: only the normal conversation is used</td>'),
        ('your display name, what you ordered and your note. If the business can see your contact details, it also sees your '
         'email and that phone number, only to let you know about that pre-order</td>',
         'your display name, what you ordered and your note and, only if before ordering we showed you the line “(business '
         'name) will see your email…”, your email and that phone number, to let you know about the pre-order. For pre-orders '
         'placed before {hoy} it doesn\'t see your email or that phone number</td>'),
    ],
}

# ════════════════════════════════════════════════════════════════════════════
# COOKIES · CK-1 + ENT-5 (apartado «La app»)
# ════════════════════════════════════════════════════════════════════════════
COOKIES = {
    'es': [
        ('<p>La <strong>app móvil</strong> no usa cookies. Usa identificadores del dispositivo para las notificaciones (solo '
         'si las activas) y para los informes de errores y, solo si lo aceptas (al crear la cuenta o en Cuenta → Ajustes → '
         'Privacidad y datos), para estadísticas de uso de la app. Puedes retirarlo cuando quieras desde la app o desde «Tu '
         'cuenta» en la web. Más detalle en la <a href="/privacidad">Política de privacidad</a>. Tu respuesta a «¿Tienes 18 '
         'años o más?» se guarda en el móvil, no en una cookie.</p>',
         '<p>La <strong>app móvil</strong> no usa cookies. Usa identificadores del dispositivo para las notificaciones (solo '
         'si las activas) y, solo si lo aceptas (al crear la cuenta o en Cuenta → Ajustes → Privacidad y datos, con la '
         'casilla «¿Nos ayudas a mejorar Klendar? Estadísticas de uso e informes de errores»), para las estadísticas de uso y '
         'los informes de errores de la app. Hasta que lo aceptas, la app no manda ninguno, tampoco la primera vez que la '
         'abres. Puedes retirarlo cuando quieras desde la app o desde «Tu cuenta» en la web. Más detalle en la '
         '<a href="/privacidad">Política de privacidad</a>. Tu respuesta a «¿Tienes 18 años o más?» se guarda en el móvil, no '
         'en una cookie. Si guardas una entrada («Ya tengo entrada»), la app guarda una copia en el móvil para enseñarla sin '
         'conexión; se borra al cerrar sesión.</p>'),
    ],
    'en': [
        ('<p>The <strong>mobile app</strong> does not use cookies. It uses device identifiers for notifications (only if you '
         'turn them on) and for crash reports and, only if you agree (when signing up or in Account → Settings → Privacy and '
         'data), for app usage statistics. You can withdraw it at any time from the app or from “Your account” on the '
         'website. More detail in the <a href="/en/privacy">Privacy policy</a>. Your answer to “Are you 18 or over?” is stored '
         'on your phone, not in a cookie.</p>',
         '<p>The <strong>mobile app</strong> does not use cookies. It uses device identifiers for notifications (only if you '
         'turn them on) and, only if you agree (when signing up or in Account → Settings → Privacy and data, with the box '
         '“Will you help us improve Klendar? Usage statistics and error reports”), for the app\'s usage statistics and error '
         'reports. Until you agree, the app doesn\'t send any, not even the first time you open it. You can withdraw it at '
         'any time from the app or from “Your account” on the website. More detail in the <a href="/en/privacy">Privacy '
         'policy</a>. Your answer to “Are you 18 or over?” is stored on your phone, not in a cookie. If you save a ticket (“I '
         'already have a ticket”), the app keeps a copy on your phone to show it offline; it\'s deleted when you log '
         'out.</p>'),
    ],
}

# ════════════════════════════════════════════════════════════════════════════
# ELIMINAR TU CUENTA · ENT-7 («Qué se elimina»)
# ════════════════════════════════════════════════════════════════════════════
ELIMINAR = {
    'es': [
        ('<li>Tu teléfono de contacto, tus respuestas a las preguntas al reservar y tus avisos de «Avísame» cuando abran las '
         'reservas.</li>',
         '<li>Tu teléfono de contacto, tus respuestas a las preguntas al reservar y tus avisos de «Avísame» cuando abran las '
         'reservas.</li>\n  <li>Las entradas que guardaste con «Ya tengo entrada» (el QR, la foto o el PDF): si las quieres, '
         'descárgalas antes. Lo que hayas añadido a tu monedero o descargado no lo borramos nosotros.</li>'),
    ],
    'en': [
        ('<li>Your contact phone, your answers to booking questions and your “Notify me” alerts for when bookings '
         'open.</li>',
         '<li>Your contact phone, your answers to booking questions and your “Notify me” alerts for when bookings '
         'open.</li>\n  <li>The tickets you saved with “I already have a ticket” (the QR, the photo or the PDF): if you want '
         'them, download them first. We don\'t delete what you\'ve added to your wallet or downloaded.</li>'),
    ],
}


def _fila_entradas(D, lang):
    t = D['privacidad']
    cuerpo = t[-1]
    filas = _FAVORITOS[lang].findall(cuerpo)
    if len(filas) != 1:
        sys.exit(f'legal_textos2: privacidad ({lang}): la fila de «Favoritos, reseñas, canjes y sellos» sale {len(filas)} veces')
    nueva = ENT1_ES if lang == 'es' else ENT1_EN
    D['privacidad'] = t[:-1] + (cuerpo.replace(filas[0], filas[0] + '\n' + nueva, 1),)


def _con_fecha(lista, lang):
    hoy = fecha(TEXTOS2_DESDE, lang)
    return [(a, b.replace('{hoy}', hoy)) for a, b in lista]


def aplicar(ES, EN, E):
    """Cambia los cuerpos de las páginas (si TEXTOS2_DESDE tiene fecha), detrás de legal_textos1 (con sus capas)."""
    if not activo():
        return
    for slug, d in (('terminos', TERMINOS), ('privacidad', PRIVACIDAD), ('cookies', COOKIES),
                    ('eliminar-cuenta', ELIMINAR)):
        _aplica_lista(ES, slug, 'es', _con_fecha(d['es'], 'es'))
        _aplica_lista(EN, slug, 'en', _con_fecha(d['en'], 'en'))
    _aplica_lista(ES, 'negocios', 'es', _negocios('es'))
    _aplica_lista(EN, 'negocios', 'en', _negocios('en'))
    _fila_entradas(ES, 'es')
    _fila_entradas(EN, 'en')


# ════════════════════════════════════════════════════════════════════════════
# HISTORIAL DE CAMBIOS: (slug, fecha, ES, EN), en el orden en que se leen.
# ════════════════════════════════════════════════════════════════════════════
T7_ES = 'La cabecera dice desde cuándo está en vigor el texto.'
T7_EN = 'The header says since when the text has been in force.'


def cambios():
    if not activo():
        return []
    f = fechas(TEXTOS2_DESDE)
    return [
        ('terminos', f,
         f'Versión nueva ({VERSION_TERMINOS}), que te pedimos volver a aceptar: nuevo apartado 5 bis, qué pasa si se '
         'incumplen los términos o las Normas, con plazos y cómo pedir que se revise; y, en el 3 nonies, las entradas '
         'compradas fuera que guardas en Klendar («Ya tengo entrada»).',
         f'New version ({VERSION_TERMINOS}), which we ask you to accept again: new section 5a, what happens if the terms or '
         'the Guidelines are breached, with time limits and how to ask for a review; and, in 3h, tickets bought elsewhere that '
         'you save in Klendar (“I already have a ticket”).'),
        ('terminos', f, T7_ES, T7_EN),
        ('privacidad', f,
         '«Ya tengo entrada»: qué guardamos de las entradas que compraste fuera y guardas en Klendar, para qué y cuánto '
         'tiempo (hasta 30 días después del evento), también en «Descargar mis datos»; Google Wallet y Apple Wallet.',
         '“I already have a ticket”: what we keep of the tickets you bought elsewhere and save in Klendar, what for and for '
         'how long (up to 30 days after the event), also in “Download my data”; Google Wallet and Apple Wallet.'),
        ('privacidad', f,
         'En un sitio sensible, el widget, la pantalla de bloqueo y el reloj dicen solo «Tu plan». Menores: con una fecha de '
         'menos de 18 años no se crea la cuenta, y un registro a medias se borra en 24 horas como mucho. El asistente no manda '
         'como contexto las preguntas de salud ni las graves. Encargos: el negocio ve tu correo solo si te lo dijimos antes '
         'de encargar.',
         'At a sensitive place, the widget, the lock screen and the watch only say “Your plan”. Minors: with a date of birth '
         'under 18 no account is created, and an unfinished sign-up is deleted within 24 hours at most. The assistant doesn\'t '
         'send health or serious questions as context. Pre-orders: the business only sees your email if we told you before '
         'you ordered.'),
        ('privacidad', f, T7_ES, T7_EN),
        ('negocios', f,
         f'Versión {VERSION_NEGOCIOS}. Apartado 5: Klendar avisa con 30 días antes de terminar el contrato con un negocio, y '
         'sin preaviso solo en los casos del art. 4.4 del Reglamento (UE) 2019/1150. Se aplica desde que se publica.',
         f'Version {VERSION_NEGOCIOS}. Section 5: Klendar gives 30 days\' notice before ending the contract with a business, '
         'and only ends it without notice in the cases of art. 4.4 of Regulation (EU) 2019/1150. It applies from '
         'publication.'),
        ('cookies', f,
         'La app: los informes de errores, como las estadísticas de uso, solo si lo aceptas; la copia en el móvil de las '
         'entradas que guardas.',
         'The app: error reports, like usage statistics, only if you agree; the copy on your phone of the tickets you '
         'save.'),
        ('cookies', f, T7_ES, T7_EN),
        ('aviso-legal', f, T7_ES, T7_EN),
        ('normas', f, T7_ES, T7_EN),
        ('eliminar-cuenta', f,
         'Las entradas que guardaste con «Ya tengo entrada» se eliminan con la cuenta: descárgalas antes si las quieres.',
         'The tickets you saved with “I already have a ticket” are deleted with the account: download them first if you want '
         'them.'),
        ('eliminar-cuenta', f, T7_ES, T7_EN),
    ]
