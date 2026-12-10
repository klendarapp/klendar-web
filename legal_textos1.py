# -*- coding: utf-8 -*-
"""Textos legales pendientes, TANDA 1 (Iván los aprobó de antemano el 10-12-2026,
con las recomendaciones de Claude en las preguntas; publicados el 10-12).

Salen de `Klendar para Ivan\\3 Legal y abogado\\Revisión propia (diciembre)\\`:
«TODOS los textos pendientes (para aprobar).txt», corregido con «Revisión
independiente de los textos (10-12).txt», que manda donde chocan (los números
entre corchetes, [R1]…, son los de esa revisión):

  · Privacidad: PA-15 + T1, «Lo esencial» arriba y el apartado 2 por temas que
    se abren y se cierran [R1, R6, R7, R8]; T3, T2 (Stripe, apagado) [R24], T6,
    RES-1, RES-2, EQ-1 [R7], SENS-1 y el widget en la pantalla de bloqueo [R19],
    RAT-UBI [R26], RAT-SUP, RAT-ASI, COP-1 (GitHub y Cloudflare R2), COP-2
    [R18], VP-1, DIC-A3 (el código del cartel se queda mientras exista) [R23],
    las copias diarias de Supabase [R27] y el historial plegado.
  · Términos: T14 [R21], DIC-F (sin código), T13 [R11], DIC-C2, DIC-A1, T10
    con VP-2 y la señal [R22], E18-R y T11 [R9].
  · Condiciones para negocios: T18, T19-R, T20 [R9], DIC-F, T10-N, DIC-A2,
    DIC-G reescrito [R15] (y el resto de «Cerrado hasta nuevo aviso» del 6) y
    T17 [R7, R14]. Misma versión 2026-12-10 (en vigor al publicarse).
  · Aviso legal: DIC-F, el 5 alineado con T11 [R28] y T24 (punto de contacto).
  · Normas: T22 y DIC-B1.
  · Soporte: DIC-C1 (en `ayuda.py`) y su línea del historial.

NO entran (esperan): T7 y T12 (decisión de Iván sobre volver a aceptar los
términos), T16 (programar los 30 días), CK-1 (antes, Crashlytics que falle
cerrado) y ENT-1…ENT-7 («Ya tengo entrada» sigue apagado). Ninguna frase de
aquí depende de ellos. Sin volver a aceptar nada: `VERSION` de los términos no
cambia (tampoco `kTermsVersion` en la app).

Como `legal_eipd23.py`: frases exactas (si una no está, o está dos veces, para y
dice cuál), una línea en el historial de cada página y «Última actualización».
  · TEXTOS1_DESDE = None          → los textos de antes.
  · TEXTOS1_DESDE = 'AAAA-MM-DD'  → los textos nuevos.
"""
import re

from legal_ia import _aplica_lista, fechas

TEXTOS1_DESDE = '2026-12-10'

# La hoja de estilo de los temas que se abren y se cierran (solo las páginas
# que los llevan). Sin caché de un año (no está en `_headers`): al cambiarla,
# basta con cambiar la `v`.
CSS = '<link rel="stylesheet" href="/assets/legal.css?v=20261210capas">'


def activo():
    return bool(TEXTOS1_DESDE)


def css(body):
    return CSS if activo() and 'class="capa' in body else ''


# ════════════════════════════════════════════════════════════════════════════
# PRIVACIDAD · «Lo esencial» (PA-15 + T1, con R1, R6, R7 y R8)
# ════════════════════════════════════════════════════════════════════════════
ESENCIAL_ES = (
    '<section class="esencial" id="lo-esencial" aria-labelledby="lo-esencial-t">\n'
    '<h2 id="lo-esencial-t">Lo esencial (en un minuto)</h2>\n<ul>\n'
    '  <li><strong>Quién trata tus datos:</strong> Klendar, de Iván Hijano Pérez (su domicilio y su NIF están en el '
    '<a href="/aviso-legal">Aviso legal</a>). Para cualquier cosa sobre tus datos: '
    '<a href="mailto:info@klendar.app">info@klendar.app</a>.</li>\n'
    '  <li><strong>Qué datos:</strong> los de tu cuenta (correo, nombre y fecha de nacimiento); lo que haces en Klendar '
    '(favoritos, planes, códigos, reservas, sellos, bonos, encargos y reseñas) y, si nos das permiso, tu ubicación y tus '
    'notificaciones. Algunas funciones piden algo más (por ejemplo, tu teléfono para avisarte de una reserva): lo verás en '
    'cada una.</li>\n'
    '  <li><strong>Para qué y con qué base legal:</strong> para que Klendar funcione (enseñarte lo que hay cerca, darte tus '
    'códigos y avisarte de tus reservas) y comprobar que tienes 18 años o más, porque es lo que nos pides al usarlo '
    '(ejecución del contrato); para que sea seguro (moderar lo que se publica y frenar abusos y fraudes) y para dar a los '
    'negocios cifras sin tu nombre, por nuestro interés legítimo, al que te puedes oponer; lo que piden las leyes (por '
    'ejemplo, la facturación), por obligación legal; y, solo con tu permiso (consentimiento, que retiras cuando quieras), la '
    'ubicación, las notificaciones, las estadísticas de uso y los informes de errores de la app, las comunicaciones '
    'comerciales, las respuestas de salud y las funciones con IA que lo piden.</li>\n'
    '  <li><strong>Lo que te enseñamos primero:</strong> para ordenar lo que ves («Recomendado») y sugerirte planes («Quizá '
    'te interese») tenemos en cuenta tus gustos, lo que buscas y lo que miras y, para el orden, el tiempo que hace. Es un '
    'perfil sencillo, solo para eso: no es publicitario y no decide nada sobre ti. Puedes cambiar el orden en «Ordenar por» '
    'y borrar tus gustos en Ajustes → Lo que ves → Tus gustos.</li>\n'
    '  <li><strong>Lo que no hacemos:</strong> no vendemos tus datos, no hay anuncios ni perfiles publicitarios y no seguimos '
    'lo que haces en otras webs. Las estadísticas de uso y los informes de errores de la app, solo si los aceptas.</li>\n'
    '  <li><strong>Quién los ve:</strong> el negocio ve tu nombre (y a veces tu foto) cuando usas algo suyo, como un código, '
    'una reserva, un bono o un encargo y, para avisarte de una reserva, una lista de espera, una cola o un encargo, tu correo '
    'y, si lo das, tu teléfono. Tus amigos ven a qué planes vas solo si lo enciendes (viene apagado). Nuestros proveedores '
    '(por ejemplo, Supabase, en Irlanda, que guarda los datos) los tratan por encargo nuestro; los que están fuera de la '
    'Unión Europea, con las garantías que pide la ley.</li>\n'
    '  <li><strong>Salud:</strong> solo si respondes una pregunta de salud de un negocio al reservar, marcando su casilla. '
    'Tus respuestas solo las ven el propietario y los encargados del negocio y, si hace falta, el equipo de Klendar, que '
    'deja registrado cada acceso. Se borran al día siguiente del evento.</li>\n'
    '  <li><strong>Inteligencia artificial:</strong> algunas funciones usan Claude, de Anthropic, siempre sin tu nombre ni tu '
    'correo. Casi siempre te pedimos permiso antes; sin él solo van la traducción que pides, los comentarios de una denuncia '
    '(para ayudar a revisarla) y el texto de tus reseñas cuando el negocio pide ideas para contestarlas (a esto te puedes '
    'oponer). Nada se publica solo y, si una decisión automática te afecta (por ejemplo, que no se publique algo tuyo o un '
    '«No vino»), puedes pedir que la revise una persona.</li>\n'
    '  <li><strong>Cuánto tiempo:</strong> mientras tengas la cuenta; muchas cosas se borran antes (lo verás en cada '
    'función). Si no entras en 24 meses, te avisamos, y a los 36 se borra la cuenta.</li>\n'
    '  <li><strong>Tus derechos:</strong> ver, descargar, corregir y borrar tus datos, oponerte y retirar tus permisos. Casi '
    'todo, desde Cuenta → Ajustes → Privacidad y datos; lo demás, escribiendo a '
    '<a href="mailto:info@klendar.app">info@klendar.app</a>. Te contestamos en un mes como mucho. Si crees que no te hemos '
    'atendido bien, puedes reclamar a la Agencia Española de Protección de Datos '
    '(<a href="https://www.aepd.es" rel="noopener">aepd.es</a>).</li>\n'
    '  <li><strong>Edad:</strong> Klendar es solo para mayores de 18 años.</li>\n'
    '</ul>\n'
    '<p>Debajo tienes todo con detalle, por temas: abre el que quieras.</p>\n'
    '</section>\n\n'
    '<h2 id="detalle">Todo con detalle</h2>\n\n')

ESENCIAL_EN = (
    '<section class="esencial" id="lo-esencial" aria-labelledby="lo-esencial-t">\n'
    '<h2 id="lo-esencial-t">The essentials (in one minute)</h2>\n<ul>\n'
    '  <li><strong>Who processes your data:</strong> Klendar, owned by Iván Hijano Pérez (his address and tax ID are in the '
    '<a href="/en/legal-notice">Legal notice</a>). For anything about your data: '
    '<a href="mailto:info@klendar.app">info@klendar.app</a>.</li>\n'
    '  <li><strong>What data:</strong> your account data (email, name and date of birth); what you do on Klendar '
    '(favourites, plans, codes, bookings, stamps, passes, pre-orders and reviews) and, if you give us permission, your '
    'location and your notifications. Some features ask for something more (for example, your phone number to let you '
    'know about a booking): you\'ll see it in each one.</li>\n'
    '  <li><strong>What for, and on what legal basis:</strong> to make Klendar work (showing you what\'s nearby, giving you '
    'your codes and letting you know about your bookings) and to check that you are 18 or over, because that\'s what you ask '
    'of us by using it (performance of the contract); to keep it safe (moderating what is published and stopping abuse and '
    'fraud) and to give businesses figures without your name, on the basis of our legitimate interest, which you can object '
    'to; what the law requires (for example, invoicing), as a legal obligation; and, only with your permission (consent, '
    'which you can withdraw whenever you like), location, notifications, app usage statistics and error reports, marketing '
    'emails, health answers and the AI features that ask for it.</li>\n'
    '  <li><strong>What we show you first:</strong> to order what you see (“Recommended”) and suggest plans (“You might '
    'like”) we take into account your interests, what you search for and what you look at and, for the order, the weather. '
    'It\'s a simple profile, only for that: it isn\'t for advertising and it doesn\'t decide anything about you. You can '
    'change the order in “Sort by” and delete your interests in Settings → What you see → Your interests.</li>\n'
    '  <li><strong>What we don\'t do:</strong> we don\'t sell your data, there are no ads or advertising profiles and we '
    'don\'t track what you do on other websites. App usage statistics and error reports, only if you agree.</li>\n'
    '  <li><strong>Who sees it:</strong> the business sees your name (and sometimes your photo) when you use something of '
    'theirs, such as a code, a booking, a pass or a pre-order and, to let you know about a booking, a waiting list, a queue '
    'or a pre-order, your email and, if you give it, your phone number. Your friends see which plans you\'re going to only if '
    'you turn it on (it\'s off by default). Our providers (for example, Supabase, in Ireland, which stores the data) process '
    'it on our behalf; those outside the European Union, with the safeguards the law requires.</li>\n'
    '  <li><strong>Health:</strong> only if you answer a business\'s health question when booking, by ticking its box. Your '
    'answers are only seen by the business\'s owner and managers and, if needed, by the Klendar team, which logs every '
    'access. They are deleted the day after the event.</li>\n'
    '  <li><strong>Artificial intelligence:</strong> some features use Claude, from Anthropic, always without your name or '
    'your email. We almost always ask for your permission first; without it, only the translation you ask for, the comments '
    'in a report (to help review it) and the text of your reviews when the business asks for ideas to reply to them are sent '
    '(you can object to the last one). Nothing is published on its own and, if an automated decision affects you (for '
    'example, something of yours not being published, or a no-show), you can ask for a person to review it.</li>\n'
    '  <li><strong>How long:</strong> while you have the account; many things are deleted sooner (you\'ll see it in each '
    'feature). If you don\'t log in for 24 months, we let you know, and at 36 the account is deleted.</li>\n'
    '  <li><strong>Your rights:</strong> see, download, correct and delete your data, object and withdraw your permissions. '
    'Almost everything from Account → Settings → Privacy and data; the rest, by writing to '
    '<a href="mailto:info@klendar.app">info@klendar.app</a>. We reply within one month at most. If you think we haven\'t '
    'dealt with you properly, you can complain to the Spanish Data Protection Agency '
    '(<a href="https://www.aepd.es" rel="noopener">aepd.es</a>).</li>\n'
    '  <li><strong>Age:</strong> Klendar is only for people aged 18 or over.</li>\n'
    '</ul>\n'
    '<p>Below you have everything in detail, by topic: open whichever you like.</p>\n'
    '</section>\n\n'
    '<h2 id="detalle">Everything in detail</h2>\n\n')

# ── El apartado 2 por temas (PA-15, parte 2). Cada fila va al tema de su título;
# una fila nueva que no esté aquí va al tema de la fila de antes (así nada se
# queda fuera si otra tanda añade una). La tabla de la IA es el tema 12. ──────
TEMAS = [
    ('Cuenta y acceso', 'Account and access',
     ['Cuenta de usuario', 'Inicio de sesión con Google / Apple', 'Si eres mayor de edad (sin cuenta)',
      'Varias cuentas en el mismo móvil', 'Correos que no llegan y cambio de correo', 'Historial de consentimientos']),
    ('Ubicación y lo que te enseñamos', 'Location and what we show you',
     ['Ubicación', 'Ubicación aproximada por la conexión (solo klendar.app)', 'Esta noche se mueve (zonas con ambiente en el mapa)',
      'Según el tiempo', 'Tus gustos y tu ciudad', 'Sugerencias «Quizá te interese»', 'Búsquedas',
      'Lo que ya has visto en Descubre']),
    ('Lo que usas en los locales', 'What you use at venues',
     ['Favoritos, reseñas, canjes y sellos', 'Importe del ticket', 'Bonos y QR de cliente', 'Dar en el momento',
      'Cola virtual', 'Te aviso cuando esté listo', 'Encargos', 'Sorteos', 'Cupones, regalos y lo que has ahorrado',
      'Estaba cerrado', 'Avísame cuando haya sitio', 'Avisos de reseña («¿Qué tal?»)', 'Fotos y vídeos en las reseñas']),
    ('Lo que te pide un negocio', 'What a business asks you for',
     ['Teléfono de contacto', 'Preguntas al reservar', 'Peticiones de grupo (Grupos y empresas)']),
    ('Lo social', 'Social',
     ['Amigos y planes', 'Preguntas a los negocios', 'Compartir en historias', 'Listas de RRPP', 'Ser RRPP de un local']),
    ('Avisos y notificaciones', 'Alerts and notifications',
     ['Notificaciones push', 'Widget, pantalla de bloqueo y reloj', 'Tus planes en tu calendario', 'Avisos «Avísame si…»',
      'Resúmenes por correo', 'Mensajes de tus favoritos', 'Comunicaciones comerciales', 'Series que sigues',
      'Equipos y deportistas que sigues', 'Artistas que sigues', 'Locales que pides', 'Avísame cuando Klendar llegue']),
    ('Negocios y entidades', 'Businesses and organisations',
     ['Cuenta de negocio', 'Condiciones del negocio', 'Cobro del plan: avisos, pausa e IVA (negocios)',
      'Reclamar un negocio («¿Es tu negocio?»)', 'Comprobaciones para verificar negocios y entidades',
      '«¿Es tu negocio?» con un código', 'Cuenta de entidad (la solicitud)']),
    ('Denuncias y moderación', 'Reports and moderation', ['Denuncias de contenido (también sin cuenta)']),
    ('Seguridad y fraude', 'Security and fraud',
     ['Comprobación anti-robots', 'Seguridad', 'Informes de errores de la app (opcional)']),
    ('Cifras sin nombre', 'Figures without your name',
     ['Estadísticas de uso de la app (opcional)', 'Toques en los enlaces de la ficha', 'Escaneos del QR de mesa']),
    ('Soporte y sugerencias', 'Support and feedback',
     ['Sugerencias y mejoras', 'Avisos sobre respuestas de la IA', 'Soporte']),
]
TEMA_IA = {'es': 'Funciones con IA: qué usa cada una', 'en': 'AI features: what each one uses'}
VER_HISTORIAL = {'es': 'Ver el historial de cambios', 'en': 'See the change history'}

_FILA = re.compile(r'<tr><td>(.*?)</td>.*?</tr>', re.S)


def _tabla(cuerpo, ancla, slug):
    """(inicio, fin, cabecera, [filas]) de la primera <table> detrás de `ancla`."""
    i = cuerpo.index(ancla)
    a = cuerpo.index('<table>', i)
    b = cuerpo.index('</table>', a) + len('</table>')
    dentro = cuerpo[a + len('<table>'):b - len('</table>')]
    cab = re.search(r'<tr><th>.*?</tr>', dentro, re.S)
    if not cab:
        raise SystemExit(f'legal_textos1: {slug}: la tabla no tiene cabecera')
    filas = [(m.group(1), m.group(0)) for m in _FILA.finditer(dentro)]
    return a, b, cab.group(0), filas


def _temas_de(filas_es):
    """El tema (índice en TEMAS) de cada fila española, en orden."""
    por_titulo = {t: n for n, (_es, _en, ts) in enumerate(TEMAS) for t in ts}
    out, ultimo = [], 0
    for titulo, _ in filas_es:
        ultimo = por_titulo.get(titulo, ultimo)
        out.append(ultimo)
    return out


def _capa(summary, cab, filas):
    return (f'<details class="capa"><summary>{summary}</summary>\n<table>\n{cab}\n'
            + '\n'.join(filas) + '\n</table>\n</details>\n')


def _capas(ES, EN):
    """El apartado 2 de la privacidad, por temas (ES y EN con los mismos)."""
    anclas = {'es': ('<h2>2. Qué datos tratamos y para qué</h2>', '<h3 id="ia">'),
              'en': ('<h2>2. What we process and why</h2>', '<h3 id="ia">')}
    temas = None
    for lang, D in (('es', ES), ('en', EN)):
        t = D['privacidad']
        cuerpo = t[-1]
        a, b, cab, filas = _tabla(cuerpo, anclas[lang][0], 'privacidad')
        if lang == 'es':
            temas = _temas_de(filas)
        elif len(filas) != len(temas):
            raise SystemExit(f'legal_textos1: privacidad: {len(filas)} filas en inglés y {len(temas)} en español')
        bloques = ''
        for n, (es, en, _ts) in enumerate(TEMAS):
            mias = [f for (f, k) in zip(filas, temas) if k == n]
            if mias:
                bloques += _capa(es if lang == 'es' else en, cab, [x[1] for x in mias])
        cuerpo = cuerpo[:a] + bloques + cuerpo[b:]
        # La tabla de la IA (tema 12): el título y los puntos de arriba, a la vista.
        a, b, cab, filas = _tabla(cuerpo, anclas[lang][1], 'privacidad')
        cuerpo = cuerpo[:a] + _capa(TEMA_IA[lang], cab, [x[1] for x in filas]) + cuerpo[b:]
        D['privacidad'] = t[:-1] + (cuerpo,)


def historial_plegado(slug, lang, ul):
    """El historial de la privacidad, plegado (PA-15, parte 2)."""
    if not activo() or slug != 'privacidad':
        return ul
    return f'<details class="capa historial"><summary>{VER_HISTORIAL[lang]}</summary>\n{ul}\n</details>'


# ════════════════════════════════════════════════════════════════════════════
# PRIVACIDAD · frases
# ════════════════════════════════════════════════════════════════════════════
STRIPE_ES = (
    '<li><strong>Stripe</strong> (Stripe Payments Europe, Limited, Irlanda): cuando esté activo el pago con tarjeta o '
    'domiciliación, cobrará la cuota de los negocios que paguen así. Recibirá los datos de pago y de facturación que dé el '
    'negocio (titular, correo, dirección y la tarjeta o la cuenta bancaria) y el importe. Klendar no ve ni guarda el número '
    'completo de la tarjeta ni de la cuenta. Para prevenir el fraude y cumplir sus propias obligaciones legales (por ejemplo, '
    'contra el blanqueo de capitales), Stripe actúa además como responsable independiente, según su política de privacidad. '
    'Puede tratar datos fuera de la Unión Europea, con cláusulas contractuales tipo y el Marco de Privacidad de Datos '
    'UE-EE. UU.</li>')
STRIPE_EN = (
    '<li><strong>Stripe</strong> (Stripe Payments Europe, Limited, Ireland): when card or direct debit payment is active, it '
    'will collect the subscription of the businesses that pay that way. It will receive the payment and billing details the '
    'business gives (holder, email, address and the card or bank account) and the amount. Klendar doesn\'t see or keep the '
    'full card or account number. To prevent fraud and meet its own legal obligations (for example, against money '
    'laundering), Stripe also acts as an independent controller, under its privacy policy. It may process data outside the '
    'European Union, with standard contractual clauses and the EU-US Data Privacy Framework.</li>')
GITHUB_ES = (
    '<li><strong>GitHub</strong> (GitHub, Inc., EE. UU.): hace la copia de seguridad semanal en una máquina suya que se '
    'borra al terminar. Los datos pasan por ella unos minutos y se cifran antes de salir. Transferencia internacional con '
    'cláusulas contractuales tipo.</li>')
GITHUB_EN = (
    '<li><strong>GitHub</strong> (GitHub, Inc., USA): makes the weekly backup on one of its machines, which is wiped when it '
    'finishes. The data passes through it for a few minutes and is encrypted before it leaves. International transfer under '
    'standard contractual clauses.</li>')
COPIAS_ES = (
    '<p><strong>Copias de seguridad.</strong> Nuestro proveedor (Supabase) hace una copia diaria de la base de datos y la '
    'guarda 7 días, y cada semana guardamos aparte una copia cifrada (apartado 3), de la que conservamos como mucho las 8 '
    'últimas. Lo que se borra (también lo que se borra solo, como las respuestas de salud al día siguiente del evento) puede '
    'seguir hasta 7 días más en las copias diarias y, en la semanal, hasta que esa copia deja de estar entre las que '
    'guardamos (unas 8 semanas como mucho). Las respuestas a las preguntas al reservar no van a la copia semanal. Las copias '
    'solo se usan para recuperar el servicio si algo falla.</p>')
COPIAS_EN = (
    '<p><strong>Backups.</strong> Our provider (Supabase) makes a daily backup of the database and keeps it for 7 days, and '
    'every week we keep a separate encrypted backup (section 3), of which we keep at most the last 8. What is deleted '
    '(including what is deleted automatically, such as health answers the day after the event) may remain for up to 7 more '
    'days in the daily backups and, in the weekly one, until that backup is no longer among the ones we keep (about 8 weeks '
    'at most). Answers to booking questions don\'t go into the weekly backup. Backups are only used to restore the service '
    'if something fails.</p>')

PRIVACIDAD = {
    'es': [
        # T3
        ('<li>Responsable: Iván Hijano Pérez</li>',
         '<li>Responsable: Iván Hijano Pérez (Klendar). Su domicilio y su NIF están en el <a href="/aviso-legal">Aviso '
         'legal</a>.</li>'),
        ('<li>Contacto para protección de datos: <a href="mailto:info@klendar.app">info@klendar.app</a></li>',
         '<li>Contacto para protección de datos: <a href="mailto:info@klendar.app">info@klendar.app</a>. También puedes '
         'escribir por correo postal a ese domicilio.</li>'),
        # COP-2 [R18]
        ('y las copias de seguridad se sobrescriben en un máximo de 7 días.',
         'y desaparece de las copias de seguridad en 7 días como mucho (las diarias de nuestro proveedor) y de la semanal, '
         'cifrada, que guardamos aparte por si fallara el proveedor, cuando esa copia deja de estar entre las que guardamos '
         '(como mucho las 8 últimas copias semanales, unas 8 semanas).'),
        # RAT-UBI [R26]
        ('Solo se conserva la última ubicación conocida (para "cerca de ti") y se descarta a los 7 días.',
         'Solo se conserva la última ubicación conocida, redondeada a unos 500 metros y solo si tienes encendido «Ofertas '
         'cerca de ti», y se descarta a los 7 días.'),
        # SENS-1
        ('Los centros sanitarios y las entidades sin ánimo de lucro (ONG y otras) no tienen esta lista: así nadie puede '
         'deducir tu salud, tu religión o tus ideas por los sitios a los que vas.',
         'Los centros sanitarios, las entidades sin ánimo de lucro (ONG y otras) y los demás sitios que Klendar marque como '
         'sensibles, porque ir a ellos podría decir algo de tu salud, tu religión o tus ideas («sitios sensibles»), no tienen '
         'esta lista: así nadie puede deducirlo por los sitios a los que vas.'),
        ('Tus planes en centros sanitarios y entidades sin ánimo de lucro (ONG y otras) no los ven tus amigos',
         'Tus planes en sitios sensibles no los ven tus amigos'),
        ('Los avisos de un centro sanitario o de una entidad sin ánimo de lucro dicen solo',
         'Los avisos de un sitio sensible dicen solo'),
        ('no es un centro sanitario ni una entidad, y no has pedido no aparecer',
         'no es un sitio sensible ni una entidad, y no has pedido no aparecer'),
        # SENS-1 [R19]: el widget y la pantalla de bloqueo dicen el nombre del negocio.
        ('tu código con su cuenta atrás en la pantalla de bloqueo y en el reloj para usarlo sin buscar la app</td>',
         'tu código con su cuenta atrás en la pantalla de bloqueo y en el reloj para usarlo sin buscar la app. Ojo: el '
         'widget, la pantalla de bloqueo y el reloj enseñan el nombre del negocio, también si es un sitio sensible, y '
         'cualquiera que vea tu móvil o tu reloj puede leerlo. Si no quieres, no añadas el widget o apaga «Pantalla de '
         'bloqueo» en Ajustes → Notificaciones</td>'),
        # DIC-A3 [R23]
        ('«Ya no lo espero» o cerrado solo a las 2 horas).',
         '«Ya no lo espero» o cerrado solo a las 2 horas) y la nota corta que el equipo del local puede añadir a tu pedido '
         'para reconocerlo (se borra a las 6:00 con lo demás).'),
        ('(un pedido activo por persona y local, topes por minuto)',
         '(hasta 3 pedidos activos por persona y local, topes por minuto)'),
        ('el código de su cartel y cuántos pedidos avisó',
         'el código de su cartel, los códigos de sus pedidos y las notas de su equipo (estos dos se borran a las 6:00) y '
         'cuántos pedidos avisó'),
        # T2 (Cuenta de negocio)
        ('que se calcula por su punto en el mapa</td>',
         'que se calcula por su punto en el mapa. El cobro con tarjeta o domiciliación, cuando esté activo, lo hará Stripe '
         '(apartado 3)</td>'),
        # VP-1
        ('guardamos qué encargas (producto, cantidad y opciones)',
         'guardamos qué encargas (cada producto, con su cantidad y sus opciones)'),
        # Preguntas al reservar [R1]
        ('Las respuestas de salud solo las ven quienes tienen en el negocio el rol de propietario o de encargado, y nunca '
         'salen en las descargas',
         'Las respuestas de salud solo las ven quienes tienen en el negocio el rol de propietario o de encargado y, si hace '
         'falta, el equipo de Klendar, que deja registrado cada acceso; nunca salen en las descargas'),
        # RAT-ASI
        ('Antes de la primera pregunta te dice que es una IA, no una persona</td>',
         'Antes de la primera pregunta te dice que es una IA, no una persona. No contesta nunca sobre alérgenos, '
         'ingredientes, salud ni medicamentos: te manda al negocio o a un profesional</td>'),
        # [R6] en los puntos de la IA: las propuestas de respuesta a reseñas tampoco piden permiso a quien la escribió.
        ('salvo en la traducción y en la ayuda para revisar denuncias, que explican por qué en su fila.',
         'salvo en la traducción, en la ayuda para revisar denuncias y en las propuestas de respuesta a reseñas (a las que '
         'te puedes oponer), que explican por qué en su fila.'),
        # RAT-SUP
        ('(base de datos, autenticación y almacenamiento; servidores en Irlanda (Unión Europea)).',
         '(base de datos, autenticación y almacenamiento; servidores en Irlanda (Unión Europea); su soporte técnico puede '
         'entrar desde fuera de la Unión Europea solo para resolver una incidencia, con cláusulas contractuales tipo).'),
        # COP-1
        ('(ver «Ubicación aproximada por la conexión»); transferencias internacionales amparadas en el Marco de Privacidad '
         'de Datos UE-EE. UU. y cláusulas contractuales tipo).</li>',
         '(ver «Ubicación aproximada por la conexión»); y guarda, cifrada, la copia de seguridad semanal de la base de datos '
         '(Cloudflare R2, en la Unión Europea), que solo podemos abrir nosotros; las respuestas a las preguntas al reservar no '
         'van a esa copia; transferencias internacionales amparadas en el Marco de Privacidad de Datos UE-EE. UU. y cláusulas '
         'contractuales tipo).</li>\n  ' + GITHUB_ES),
        # T2 (Stripe), detrás de Resend
        ('que incluye su contrato de encargo).</li>', 'que incluye su contrato de encargo).</li>\n  ' + STRIPE_ES),
        # EQ-1 [R7]
        ('tu correo y el teléfono que decidas darle en ese momento (opcional): solo para avisarte de cambios en eso, nunca '
         'para publicidad. Lo ve el equipo del negocio y deja de verlo',
         'tu correo y, si decides darlo en ese momento, tu teléfono: solo para avisarte de cambios en eso, nunca para '
         'publicidad. Lo ve todo el equipo del negocio (propietario, encargados y empleados), que solo puede usarlo para eso, '
         'y deja de verlo'),
        # RES-1
        ('y, si no lo apagas, a qué planes vas', 'y, si lo tienes encendido (viene apagado), a qué planes vas'),
        # RES-2
        ('retirar por separado el consentimiento de ubicación, notificaciones push, estadísticas de uso y comunicaciones '
         'comerciales',
         'retirar por separado el consentimiento de ubicación, notificaciones push, estadísticas de uso e informes de errores '
         'de la app y comunicaciones comerciales'),
        ('dejar de enseñar tus planes a tus amigos', 'decidir si tus amigos ven tus planes'),
        # T6
        ('(<a href="https://www.aepd.es" rel="noopener">www.aepd.es</a>).</p>',
         '(<a href="https://www.aepd.es" rel="noopener">www.aepd.es</a>). Te contestamos en un mes como mucho. Si la '
         'petición es complicada o son muchas, podemos alargarlo dos meses más, y te lo diremos dentro del primer mes. Es '
         'gratis.</p>'),
        # [R6] Decisiones automáticas: también «No vino».
        ('(el traspaso de una ficha con el código de «¿Es tu negocio?», o que el moderador no publique algo tuyo)',
         '(el traspaso de una ficha con el código de «¿Es tu negocio?», que el moderador no publique algo tuyo o un «No vino» '
         'que cuenta para no poder reservar)'),
        # [R27] Copias diarias de Supabase, en «Seguridad».
        ('y los proveedores citados cuentan con certificaciones de seguridad reconocidas.</p>',
         'y los proveedores citados cuentan con certificaciones de seguridad reconocidas.</p>\n\n' + COPIAS_ES),
        # PA-15 + T1: «Lo esencial», arriba de todo.
        ('<h2>1. Responsable del tratamiento</h2>', ESENCIAL_ES + '<h2>1. Responsable del tratamiento</h2>'),
    ],
    'en': [
        ('<li>Controller: Iván Hijano Pérez</li>',
         '<li>Controller: Iván Hijano Pérez (Klendar). His address and tax ID are in the <a href="/en/legal-notice">Legal '
         'notice</a>.</li>'),
        ('<li>Data protection contact: <a href="mailto:info@klendar.app">info@klendar.app</a></li>',
         '<li>Data protection contact: <a href="mailto:info@klendar.app">info@klendar.app</a>. You can also write by post '
         'to that address.</li>'),
        ('and backups are overwritten within 7 days.',
         'and it disappears from backups within 7 days at most (our provider\'s daily ones) and from the weekly one, '
         'encrypted, which we keep separately in case the provider fails, once that backup is no longer among the ones we '
         'keep (at most the last 8 weekly backups, about 8 weeks).'),
        ('Only the last known location is stored (for "near you") and discarded after 7 days.',
         'Only the last known location is stored, rounded to about 500 metres and only if you have “Offers near you” on, and '
         'it is discarded after 7 days.'),
        ('Healthcare centres and non-profit organisations (NGOs and others) don\'t have this list: that way nobody can infer '
         'your health, your religion or your beliefs from the places you go to.',
         'Healthcare centres, non-profit organisations (NGOs and others) and other places Klendar marks as sensitive, because '
         'going there could say something about your health, your religion or your beliefs (“sensitive places”), don\'t have '
         'this list: that way nobody can infer it from the places you go to.'),
        ('Your plans at healthcare centres and non-profit organisations (NGOs and others) aren\'t seen by your friends',
         'Your plans at sensitive places aren\'t seen by your friends'),
        ('Notifications from a healthcare centre or a non-profit organisation only say',
         'Notifications from a sensitive place only say'),
        ('aren\'t a healthcare centre or an organisation, and you haven\'t asked not to appear',
         'aren\'t a sensitive place or an organisation, and you haven\'t asked not to appear'),
        ('on the lock screen and on your watch so you can use it without looking for the app</td>',
         'on the lock screen and on your watch so you can use it without looking for the app. Note: the widget, the lock '
         'screen and the watch show the business\'s name, also if it\'s a sensitive place, and anyone who sees your phone or '
         'watch can read it. If you don\'t want that, don\'t add the widget or turn off “Lock screen” in Settings → '
         'Notifications</td>'),
        ('“I\'m not waiting any more” or closed by itself after 2 hours).',
         '“I\'m not waiting any more” or closed by itself after 2 hours) and the short note the venue\'s team can add to your '
         'order to recognise it (deleted at 6:00 with everything else).'),
        ('(one active order per person and venue, limits per minute)',
         '(up to 3 active orders per person and venue, limits per minute)'),
        ('its poster code and how many orders it alerted',
         'its poster code, the codes of its orders and its team\'s notes (these two are deleted at 6:00) and how many orders '
         'it alerted'),
        ('worked out from its point on the map</td>',
         'worked out from its point on the map. Card or direct debit payment, when it\'s active, will be handled by Stripe '
         '(section 3)</td>'),
        ('we keep what you\'ve ordered (product, quantity and options)',
         'we keep what you\'ve ordered (each product, with its quantity and options)'),
        ('Health answers are only seen by people with the owner or manager role at the business, and never appear in '
         'downloads',
         'Health answers are only seen by people with the owner or manager role at the business and, if needed, by the '
         'Klendar team, which logs every access; they never appear in downloads'),
        ('Before the first question it tells you it is an AI, not a person</td>',
         'Before the first question it tells you it is an AI, not a person. It never answers about allergens, ingredients, '
         'health or medicines: it sends you to the business or to a professional</td>'),
        ('except for translation and help with reviewing reports, whose rows explain why.',
         'except for translation, help with reviewing reports and suggested replies to reviews (which you can object to), '
         'whose rows explain why.'),
        ('(database, authentication and storage; servers in Ireland (European Union)).',
         '(database, authentication and storage; servers in Ireland (European Union); its technical support may access it '
         'from outside the European Union only to resolve an incident, under standard contractual clauses).'),
        ('(see “Approximate location from your connection”); international transfers covered by the EU-US Data Privacy '
         'Framework and standard contractual clauses).</li>',
         '(see “Approximate location from your connection”); and it stores, encrypted, the weekly backup of the database '
         '(Cloudflare R2, in the European Union), which only we can open; answers to booking questions don\'t go into that '
         'backup; international transfers covered by the EU-US Data Privacy Framework and standard contractual '
         'clauses).</li>\n  ' + GITHUB_EN),
        ('included in its data processing agreement).</li>', 'included in its data processing agreement).</li>\n  ' + STRIPE_EN),
        ('your email and the phone number you decide to give them at that moment (optional): only to let you know about '
         'changes to that, never for advertising. The business\'s team sees them and stops seeing them',
         'your email and, if you decide to give it at that moment, your phone number: only to let you know about changes to '
         'that, never for advertising. The business\'s whole team sees them (owner, managers and staff), who may only use '
         'them for that, and stops seeing them'),
        ('and, unless you turn it off, which plans you\'re going to',
         'and, if you have it turned on (it\'s off by default), which plans you\'re going to'),
        ('withdraw location, push, usage statistics and marketing consent',
         'withdraw location, push, usage statistics and app error reports, and marketing consent'),
        ('stop showing your plans to your friends', 'decide whether your friends see your plans'),
        ('(<a href="https://www.aepd.es" rel="noopener">www.aepd.es</a>).</p>',
         '(<a href="https://www.aepd.es" rel="noopener">www.aepd.es</a>). We reply within one month at most. If the request '
         'is complex or there are many, we can extend this by two more months, and we\'ll tell you within the first month. '
         'It\'s free.</p>'),
        ('(handing over a page with the “Is this your business?” code, or the moderator not publishing something of yours)',
         '(handing over a page with the “Is this your business?” code, the moderator not publishing something of yours, or a '
         'no-show that counts towards not being able to book)'),
        ('and the providers listed hold recognised security certifications.</p>',
         'and the providers listed hold recognised security certifications.</p>\n\n' + COPIAS_EN),
        ('<h2>1. Data controller</h2>', ESENCIAL_EN + '<h2>1. Data controller</h2>'),
    ],
}

# ════════════════════════════════════════════════════════════════════════════
# TÉRMINOS
# ════════════════════════════════════════════════════════════════════════════
T13_ES = (
    '<p><strong>Cómo ordenamos lo que ves.</strong> De serie, «Recomendado»: lo más nuevo primero, teniendo en cuenta el '
    'tiempo que hace y, si los has elegido, tus gustos. Puedes cambiarlo en «Ordenar por» (Más cerca, Empieza antes, Lo más '
    'nuevo) y apagar el tiempo y los gustos. Si tienes encendido «Poner al final lo que ya he visto», con cualquier orden lo '
    'que ya has visto va detrás de lo que aún no has visto. Nadie paga por salir antes. A veces Klendar destaca a mano una '
    'publicación unos días, sin cobrar nada: sale primero, con la etiqueta «Destacado». Si algún día hay publicaciones '
    'destacadas de pago, llevarán también esa etiqueta y lo diremos antes. El detalle está en las '
    '<a href="/negocios">Condiciones para negocios</a> (apartado 2 bis).</p>\n\n'
    '<p><strong>Cómo son las reseñas.</strong> Cualquiera con cuenta puede reseñar un negocio. «Cliente verificado» quiere '
    'decir que quien la escribe tiene en ese negocio al menos algo validado con Klendar: un canje, algo recibido con «Dar en '
    'el momento», un premio de sellos o un regalo (de cumpleaños o a sus clientes habituales); las demás no las comprobamos. '
    'Publicamos las buenas y las malas, de la más reciente a la más antigua, y nadie paga por publicarlas, ordenarlas ni '
    'quitarlas.</p>\n\n')
T13_EN = (
    '<p><strong>How we order what you see.</strong> By default, “Recommended”: the newest first, taking into account the '
    'weather and, if you\'ve chosen them, your interests. You can change it in “Sort by” (Nearest, Starts soonest, Newest) '
    'and turn off the weather and interests. If you have “Put what I\'ve already seen at the end” on, with any order what '
    'you\'ve already seen goes after what you haven\'t seen yet. Nobody pays to appear first. Sometimes Klendar features a '
    'publication by hand for a few days, without charging anything: it comes first, with the “Featured” label. If paid '
    'featured publications are ever offered, they will carry that label too and we\'ll say so first. The details are in the '
    '<a href="/en/business-terms">Business terms</a> (section 2a).</p>\n\n'
    '<p><strong>What reviews are like.</strong> Anyone with an account can review a business. “Verified customer” means that '
    'the person who wrote it has had at least one thing validated with Klendar at that business: a redemption, something '
    'received with “Give on the spot”, a stamp reward or a gift (a birthday gift or one for its regulars); we don\'t check '
    'the others. We publish the good ones and the bad ones, from newest to oldest, and nobody pays to publish, order or '
    'remove them.</p>\n\n')

T10_ES = (
    '<p>Algunos negocios te dejan encargar productos desde Klendar para recogerlos en su local. Un encargo es una reserva '
    'del producto: la compra se hace en el local, cuando lo recoges y lo pagas, con el precio y las condiciones del negocio. '
    'El precio que ves en Klendar es orientativo. Si el negocio pide una señal, lo verás en el producto y se paga fuera de '
    'Klendar. El negocio es quien vende y responde del producto; Klendar solo le hace llegar tu encargo y te avisa de cómo '
    'va, y no cobra nada. Antes de encargar ves los alérgenos que ha marcado el negocio: si tienes una alergia, pregunta al '
    'negocio. No escribas datos de salud en la nota: si los tiene, no se puede encargar. Puedes anular el encargo hasta el '
    'plazo que fije el negocio (si encargas varias cosas, vale el que acabe antes). Si no vas a recogerlo, anúlalo: el '
    'negocio lo está preparando para ti.</p>')
T10_EN = (
    '<p>Some businesses let you pre-order products through Klendar and collect them at their premises. A pre-order reserves '
    'the product: the purchase happens at the premises, when you collect it and pay for it, at the business\'s price and on '
    'its terms. The price you see on Klendar is a guide. If the business asks for a deposit, you\'ll see it on the product '
    'and it\'s paid outside Klendar. The business is the seller and is responsible for the product; Klendar only passes your '
    'pre-order on to it and lets you know how it\'s going, and doesn\'t charge anything. Before you order, you can see the '
    'allergens the business has marked: if you have an allergy, ask the business. Don\'t put health details in the note: if '
    'it has any, you can\'t place the pre-order. You can cancel the pre-order up to the deadline the business sets (if you '
    'order several things, the one that ends first applies). If you\'re not going to collect it, please cancel: the business '
    'is getting it ready for you.</p>')

T11_ES = (
    '<p>Klendar responde de prestar su servicio con diligencia, conforme a estos términos y a la ley. Lo que publica cada '
    'negocio (ofertas, eventos, precios, horarios, alérgenos, bonos, encargos) es suyo: el negocio responde de ello y de lo '
    'que pasa en su local. Klendar no comprueba que sea cierto ni legal antes de publicarlo (solo pasa la moderación '
    'automática de las <a href="/normas">Normas de la comunidad</a>), pero actúa en cuanto sabe que algo es ilegal o incumple '
    'las Normas (puedes denunciarlo). Algunos negocios ponen en su ficha enlaces a otros servicios para reservar o pedir '
    '(TheFork, Glovo…): la reserva, el pedido y el pago son entre tú, el negocio y ese servicio, con sus condiciones. Nada en '
    'estos términos limita los derechos que te da la ley como persona consumidora ni la responsabilidad de Klendar por sus '
    'propios incumplimientos, por dolo o por negligencia grave.</p>')
T11_EN = (
    '<p>Klendar is responsible for providing its service with due care, in line with these terms and the law. What each '
    'business publishes (offers, events, prices, opening hours, allergens, passes, pre-orders) is theirs: the business is '
    'responsible for it and for what happens at its premises. Klendar doesn\'t check that it is true or lawful before it is '
    'published (it only goes through the automatic moderation of the <a href="/en/community-guidelines">Community '
    'guidelines</a>), but it acts as soon as it knows that something is illegal or breaches the Guidelines (you can report '
    'it). Some businesses add links to other services on their page to book or order (TheFork, Glovo…): the booking, the '
    'order and the payment are between you, the business and that service, under their terms. Nothing in these terms limits '
    'the rights the law gives you as a consumer or Klendar\'s liability for its own breaches, for wilful misconduct or for '
    'gross negligence.</p>')

TERMINOS = {
    'es': [
        # T14 [R21] y DIC-F (apartado 1)
        ('guardarlos, valorarlos y canjearlos con un código QR. Al crear una cuenta o usar la app aceptas estos términos y '
         'la <a href="/privacidad">Política de privacidad</a>.',
         'guardarlos, valorarlos y, cuando la oferta lleva código, canjearlo con un código QR. Al crear una cuenta aceptas '
         'estos términos y la <a href="/privacidad">Política de privacidad</a>. Si usas Klendar sin cuenta, también te '
         'aplican en lo que usas (apartados 2, 3, 5, 6, 7 y 8).'),
        # DIC-F (apartado 3)
        ('<li>Cada código QR es <strong>personal y de un solo uso</strong>,',
         '<li>Algunas ofertas no llevan código («Sin código»): basta con ir al local, y el negocio aplica allí sus '
         'condiciones. En las que llevan código, cada código QR es <strong>personal y de un solo uso</strong>,'),
        # T13 [R11], al final del apartado 3
        ('<h2>3 bis. Bonos de los negocios</h2>', T13_ES + '<h2>3 bis. Bonos de los negocios</h2>'),
        # DIC-C2
        ('Klendar solo lleva la cuenta de los usos en tu cuenta y te los enseña en «Tus códigos».',
         'Klendar solo lleva la cuenta de los usos en tu cuenta y te los enseña en «Tarjetas y bonos».'),
        # DIC-A1
        ('<li>Algunos locales te avisan cuando tu pedido está listo («Te aviso cuando esté listo»): escaneas su cartel del '
         'mostrador y pulsas «Avísame cuando esté listo». Necesitas una cuenta. Recibes un número, que es el que dicen en el '
         'mostrador.',
         '<li>Algunos locales te avisan cuando tu pedido está listo («Te aviso cuando esté listo»): al pedir, el local te '
         'enseña un código de tu pedido, lo escaneas y pulsas «Avísame cuando esté listo». Necesitas una cuenta. Cada código '
         'vale para una sola persona. Tu número es el que dicen en el mostrador.'),
        ('las reclamaciones, al local. Un pedido activo por local; si no lo recoges, se cierra solo a las 2 horas.</li>',
         'las reclamaciones, al local. Hasta 3 pedidos activos por local; si no lo recoges, se cierra solo a las 2 '
         'horas.</li>'),
        # T10 con VP-2 y la señal [R22] (sustituye al 3 octies)
        ('<p>Algunos negocios te dejan encargarles productos desde Klendar para recogerlos en su local. Al encargar, el '
         'contrato es con el negocio; Klendar no cobra ni responde del pedido. El precio es orientativo y pagas en el local '
         'al recoger. Antes de encargar ves los alérgenos que ha marcado el negocio: si tienes una alergia, consúltalos o '
         'pregunta al negocio. No escribas datos de salud en la nota: si los tiene, no se puede encargar. Puedes anular hasta '
         'el plazo que fije el negocio; si no vas a recoger, anúlalo.</p>', T10_ES),
        # E18-R
        ('que puede publicarlo, publicarlo solo para mayores de 18, no publicarlo o dejarlo para que lo mire una persona',
         'que puede publicarlo, no publicarlo o dejarlo para que lo mire una persona'),
        # T11 [R9]
        ('<p>En la medida permitida por la ley, Klendar no responde de los daños derivados de ofertas o eventos publicados '
         'por los negocios, ni de decisiones tomadas en base a la información de la Plataforma. Algunos negocios ponen en su '
         'ficha enlaces a otros servicios para reservar o pedir (TheFork, Glovo…). Esos servicios no son de Klendar: la '
         'reserva, el pedido y el pago son entre tú, el negocio y ese servicio, con sus condiciones. Nada en estos términos '
         'limita los derechos que te reconoce la normativa de consumo.</p>', T11_ES),
    ],
    'en': [
        ('save them, review them and redeem them with a QR code. By creating an account or using the app you accept these '
         'terms and the <a href="/en/privacy">Privacy policy</a>.',
         'save them, review them and, when the offer has a code, redeem it with a QR code. By creating an account you accept '
         'these terms and the <a href="/en/privacy">Privacy policy</a>. If you use Klendar without an account, they also '
         'apply to you for what you use (sections 2, 3, 5, 6, 7 and 8).'),
        ('<li>Each QR code is <strong>personal and single-use</strong>,',
         '<li>Some offers don\'t have a code (“No code”): you just go to the venue, and the business applies its conditions '
         'there. For those that do, each QR code is <strong>personal and single-use</strong>,'),
        ('<h2>3a. Passes from businesses</h2>', T13_EN + '<h2>3a. Passes from businesses</h2>'),
        ('Klendar only keeps count of the uses in your account and shows them to you in “Your codes”.',
         'Klendar only keeps count of the uses in your account and shows them to you in “Stamp cards and passes”.'),
        ('<li>Some venues tell you when your order is ready (“Ready alert”): you scan the poster on their counter and tap '
         '“Tell me when it\'s ready”. You need an account. You get a number, which is the one they\'ll call at the counter.',
         '<li>Some venues tell you when your order is ready (“Ready alert”): when you order, the venue shows you a code for '
         'your order, you scan it and tap “Tell me when it\'s ready”. You need an account. Each code works for one person '
         'only. Your number is the one they\'ll call at the counter.'),
        ('complaints go to the venue. One active order per venue; if you don\'t pick it up, it closes by itself after 2 '
         'hours.</li>',
         'complaints go to the venue. Up to 3 active orders per venue; if you don\'t pick it up, it closes by itself after 2 '
         'hours.</li>'),
        ('<p>Some businesses let you pre-order products from them through Klendar and collect them at their premises. When '
         'you place a pre-order, your contract is with the business; Klendar doesn\'t take payment and isn\'t responsible for '
         'the order. The price is a guide and you pay at the premises when you collect. Before you order, you can see the '
         'allergens the business has marked: if you have an allergy, check them or ask the business. Don\'t put health '
         'details in the note: if it has any, you can\'t place the pre-order. You can cancel up to the deadline the business '
         'sets; if you\'re not going to collect it, please cancel.</p>', T10_EN),
        ('which may publish it, publish it for over-18s only, not publish it or leave it for a person to look at',
         'which may publish it, not publish it or leave it for a person to look at'),
        ('<p>To the extent permitted by law, Klendar is not liable for damages arising from deals or events published by '
         'businesses, or from decisions made on the basis of information on the Platform. Some businesses add links to other '
         'services on their page to book or order (TheFork, Glovo…). Those services aren\'t Klendar\'s: the booking, the '
         'order and the payment are between you, the business and that service, under their terms. Nothing in these terms '
         'limits the rights granted to you by consumer law.</p>', T11_EN),
    ],
}

# ════════════════════════════════════════════════════════════════════════════
# CONDICIONES PARA NEGOCIOS (misma versión 2026-12-10, en vigor al publicarse)
# ════════════════════════════════════════════════════════════════════════════
T18_ES = (
    '<p class="notice">Versión vigente: 2026-12-10, en vigor desde el 10 de diciembre de 2026. Cada cambio que afecta al '
    'Negocio se le avisa con al menos 15 días de antelación (un mes si cambia el precio), salvo los que solo le favorecen o '
    'vienen de una obligación legal. En «<a href="#versiones">Versiones y desde cuándo se aplican</a>» está cada versión con '
    'su fecha, y en el «<a href="#historial">Historial de cambios</a>», qué cambió. Si el Negocio no está de acuerdo con un '
    'cambio, puede darse de baja antes de que se aplique, sin penalización.</p>')
T18_EN = (
    '<p class="notice">Current version: 2026-12-10, in force since 10 December 2026. Every change that affects the Business '
    'is notified at least 15 days in advance (one month if the price changes), except those that only benefit it or come '
    'from a legal obligation. “<a href="#versiones">Versions and when they apply</a>” lists each version with its dates, '
    'and the “<a href="#historial">Change history</a>” what changed. If the Business doesn\'t agree with a change, it can '
    'cancel before it applies, without penalty.</p>')

T20_ES = (
    '<li><strong>Negocios sanitarios</strong> (farmacias, parafarmacias, ópticas, clínicas y consultas, fisioterapia, '
    'psicología, nutrición, medicina estética y similares). Cumplir la normativa de publicidad sanitaria, de la que el '
    'Negocio es el único responsable: por ejemplo, la que no deja anunciar medicamentos con receta, ofrecer tratamientos o '
    'actos sanitarios como premio, regalo, sorteo o «2x1», ni prometer resultados, y la que pide anunciar solo los servicios '
    'para los que el centro está autorizado. Klendar no comprueba antes que estas publicaciones cumplan esa normativa (solo '
    'pasan la moderación automática de las <a href="/normas">Normas de la comunidad</a>), pero retira lo que no cumpla en '
    'cuanto lo sabe (por una denuncia o por una autoridad).</li>')
T20_EN = (
    '<li><strong>Healthcare businesses</strong> (pharmacies, parapharmacies, opticians, clinics and practices, '
    'physiotherapy, psychology, nutrition, aesthetic medicine and similar). Comply with the rules on health advertising, for '
    'which the Business is solely responsible: for example, those that don\'t allow advertising prescription medicines, '
    'offering treatments or healthcare procedures as a prize, gift, giveaway or “2 for 1”, or promising results, and those '
    'that require advertising only the services the centre is authorised for. Klendar doesn\'t check beforehand that these '
    'publications comply with those rules (they only go through the automatic moderation of the '
    '<a href="/en/community-guidelines">Community guidelines</a>), but it removes whatever doesn\'t comply as soon as it '
    'knows (through a report or an authority).</li>')

DIAS_ES = (
    '<li><strong>Días cerrados.</strong> El Negocio puede marcar en su horario los días que no abre («Días cerrados») o «Hoy '
    'no abro». Esos días no sale como abierto ni se ven sus publicaciones de esos días (las de otros días, sí), y su ficha '
    'dice hasta cuándo cierra. Cerrar días no pausa ni cancela el plan: se sigue pagando (para dejar de pagar mientras '
    'cierra, hay que pausar el plan o cancelarlo). Tampoco anula por sí solo las reservas, los encargos ni los códigos ya '
    'entregados: si el cierre coge eventos con reservas o encargos, el panel ofrece al propietario y a los encargados '
    '«Cancelar y avisar», que los anula y avisa a cada persona; si no, siguen valiendo y el Negocio debe atenderlos.</li>')
DIAS_EN = (
    '<li><strong>Closed days.</strong> The Business can mark in its opening hours the days it doesn\'t open (“Closed days”) '
    'or “Not opening today”. On those days it doesn\'t show as open and its publications for those days aren\'t shown (those '
    'on other days are), and its page says when it reopens. Closing days doesn\'t pause or cancel the plan: it is still paid '
    'for (to stop paying while closed, the plan has to be paused or cancelled). Nor does it cancel by itself the bookings, '
    'pre-orders or codes already issued: if the closure includes events with bookings or pre-orders, the dashboard offers '
    'the owner and managers “Cancel and let them know”, which cancels them and tells each person; otherwise they remain valid '
    'and the Business must honour them.</li>')

T17_ES = (
    '<p><strong>Acceso a los datos (Reglamento (UE) 2019/1150, art. 9).</strong></p>\n<ul>\n'
    '  <li>Lo que ve el Negocio: su ficha y sus publicaciones con sus cifras (vistas, códigos, reservas, canjes, el importe '
    'del ticket si lo apunta, los toques en sus enlaces y desde qué distancia llega su clientela), su informe, sus tarjetas '
    'de sellos y los bonos vendidos, que puede descargar con «Descargar los datos del negocio». De cada persona usuaria ve '
    'solo lo que dice la <a href="/privacidad">Política de privacidad</a> y lo que necesita para atenderla; por ejemplo: el '
    'nombre visible, la foto si la tiene, cuántas veces ha canjeado allí, sus respuestas a las preguntas al reservar, las '
    'notas de sus encargos, quién entra por sus RRPP, sus clientes habituales, quién gana sus sorteos, el contacto que le da '
    'quien hace una petición de grupo y, para avisarle de una reserva, una lista de espera, una cola o un encargo, su correo '
    'y, si lo da, su teléfono.</li>\n'
    '  <li>Lo que guarda Klendar: todo lo anterior y lo que necesita para prestar el servicio, la seguridad y la '
    'facturación. Klendar usa los datos de varios negocios solo de forma agregada, sin identificar a ningún negocio, para '
    'mejorar el servicio y hacer cifras generales. No vende datos ni se los da a otros negocios.</li>\n'
    '  <li>Después de la baja: el Negocio puede descargar sus datos antes de eliminarlo; después, Klendar conserva solo lo '
    'que exige la ley (la facturación) y un registro mínimo (nombre del negocio, fecha, quién lo eliminó y cifras sin datos '
    'personales).</li>\n'
    '</ul>\n')
T17_EN = (
    '<p><strong>Access to data (Regulation (EU) 2019/1150, art. 9).</strong></p>\n<ul>\n'
    '  <li>What the Business sees: its page and its publications with their figures (views, codes, bookings, redemptions, '
    'the receipt total if it records it, the taps on its links and how far its customers come from), its report, its stamp '
    'cards and the passes sold, which it can download with “Download the business data”. Of each user it only sees what the '
    '<a href="/en/privacy">Privacy policy</a> says and what it needs to serve them; for example: the display name, the '
    'photo if they have one, how many times they have redeemed there, their answers to booking questions, the notes on '
    'their pre-orders, who comes in through its promoters, its regulars, who wins its giveaways, the contact details given '
    'by someone making a group request and, to let them know about a booking, a waiting list, a queue or a pre-order, their '
    'email and, if they give it, their phone number.</li>\n'
    '  <li>What Klendar keeps: all of the above and what it needs to provide the service, security and invoicing. Klendar '
    'uses data from several businesses only in aggregate, without identifying any business, to improve the service and '
    'produce general figures. It doesn\'t sell data or give it to other businesses.</li>\n'
    '  <li>After leaving: the Business can download its data before deleting it; afterwards, Klendar only keeps what the '
    'law requires (invoicing) and a minimal record (business name, date, who deleted it and figures without personal '
    'data).</li>\n'
    '</ul>\n')

NEGOCIOS = {
    'es': [
        # T19-R
        ('comprobarla él mismo en la puerta: Klendar no lo hace; el escáner solo le recuerda que lo mire.</li>',
         'comprobarla él mismo en la puerta: Klendar no lo hace; el escáner solo le recuerda que lo mire. Klendar tampoco '
         'verifica que nadie tenga 18 años: la fecha de nacimiento la declara cada persona al registrarse. Tener una cuenta, '
         'un código o una reserva de Klendar no acredita la edad; al servir alcohol, o cuando la publicación pida una edad, el '
         'Negocio la comprueba como exige la ley.</li>\n  ' + T20_ES),
        # DIC-F
        ('en las condiciones indicadas durante su vigencia y hasta agotar el aforo declarado.</li>',
         'en las condiciones indicadas durante su vigencia y hasta agotar el aforo declarado. En las ofertas sin código («Sin '
         'código: solo informa»), Klendar no cuenta canjes ni pone aforo: el Negocio decide cómo aplicarla en el local y la '
         'honra igual.</li>'),
        # DIC-A2
        ('Si lo activas, quien pide en tu mostrador escanea tu cartel y Klendar le avisa en el móvil cuando tu equipo marca su '
         'pedido como «Listo».',
         'Si lo activas, tu equipo crea cada pedido en Klendar y enseña a quien lo ha pedido un código solo para ese pedido; '
         'si lo escanea, Klendar le avisa en el móvil cuando tu equipo marca su pedido como «Listo».'),
        ('De cada persona ves su número, la primera palabra del nombre de su perfil (si lo tiene) y desde cuándo espera; '
         'úsalo solo para atenderla,',
         'De cada persona ves su número, la primera palabra del nombre de su perfil (si lo tiene) y desde cuándo espera. Tu '
         'equipo puede añadir una nota corta al pedido para reconocerlo: no pongas en ella datos de salud ni nada que no haga '
         'falta para preparar el pedido; se borra con la lista a las 6:00. Usa todo esto solo para atenderla,'),
        # T10-N
        ('El encargo es un acuerdo directo entre tu negocio y el cliente.',
         'El encargo es un acuerdo directo entre tu negocio y el cliente. El encargo es una reserva del producto: la venta se '
         'hace en tu local, cuando el cliente lo recoge y lo paga. Si pides una señal, hazlo por tus medios y con tus '
         'condiciones, fuera de Klendar, y dilo en la descripción del producto.'),
        # DIC-G [R15]
        ('«Cerrar hasta nuevo aviso» oculta el Negocio pero no pausa el cobro.', 'Marcar días cerrados no pausa el cobro.'),
        ('<li><strong>Cerrar hasta nuevo aviso.</strong> El Negocio puede dejar de mostrarse cuando quiera: su ficha y sus '
         'publicaciones dejan de aparecer en la Plataforma (quien tenga el enlace verá «Cerrado temporalmente») hasta que lo '
         'abra de nuevo desde el panel. Cerrar no cancela ni pausa la suscripción (para dejar de pagar hay que pausarla o '
         'cancelarla) ni anula las reservas y los códigos ya entregados, que el Negocio debe respetar o cancelar desde el '
         'panel, que avisa a cada persona.</li>', DIAS_ES),
        ('Klendar pausa sus negocios ("Cerrado hasta nuevo aviso"): dejan de mostrarse',
         'Klendar pausa sus negocios: dejan de mostrarse'),
        # T17 [R7, R14], al final del 7
        ('(apartado 3 quaterdecies y anexo <a href="#encargo-tratamiento">«Encargo de tratamiento»</a>).</p>',
         '(apartado 3 quaterdecies y anexo <a href="#encargo-tratamiento">«Encargo de tratamiento»</a>).</p>\n\n' + T17_ES),
    ],
    'en': [
        ('check it itself at the door: Klendar doesn\'t; the scanner only reminds it to look.</li>',
         'check it itself at the door: Klendar doesn\'t; the scanner only reminds it to look. Nor does Klendar verify that '
         'anyone is 18: each person declares their date of birth when signing up. Having a Klendar account, code or booking '
         'doesn\'t prove age; when serving alcohol, or when the publication requires an age, the Business checks it as the '
         'law requires.</li>\n  ' + T20_EN),
        ('under the stated conditions for as long as they are valid and until the declared capacity runs out.</li>',
         'under the stated conditions for as long as they are valid and until the declared capacity runs out. For offers '
         'without a code (“No code: just to let people know”), Klendar doesn\'t count redemptions or set a capacity: the Business decides '
         'how to apply it at the venue and honours it all the same.</li>'),
        ('If you turn it on, people who order at your counter scan your poster and Klendar tells them on their phone when '
         'your team marks their order as “Ready”.',
         'If you turn it on, your team creates each order in Klendar and shows the person who ordered a code just for that '
         'order; if they scan it, Klendar tells them on their phone when your team marks their order as “Ready”.'),
        ('For each person you see their number, the first word of their profile name (if they have one) and how long '
         'they\'ve been waiting; use it only to serve them,',
         'For each person you see their number, the first word of their profile name (if they have one) and how long '
         'they\'ve been waiting. Your team can add a short note to the order to recognise it: don\'t put health details in it '
         'or anything not needed to prepare the order; it\'s deleted with the list at 6:00. Use all this only to serve them,'),
        ('A pre-order is an agreement directly between your business and the customer.',
         'A pre-order is an agreement directly between your business and the customer. A pre-order reserves the product: the '
         'sale happens at your premises, when the customer collects it and pays for it. If you ask for a deposit, do it by '
         'your own means and on your own terms, outside Klendar, and say so in the product description.'),
        ('“Closing until further notice” hides the Business but doesn\'t pause billing.',
         'Marking closed days doesn\'t pause billing.'),
        ('<li><strong>Closing until further notice.</strong> The Business can stop being shown whenever it wants: its page '
         'and publications stop appearing on the Platform (anyone with the link will see “Temporarily closed”) until it '
         'reopens from the dashboard. Closing doesn\'t cancel or pause the subscription (to stop paying, it has to be paused '
         'or cancelled) and does not cancel bookings and codes already issued, which the Business must honour or cancel from '
         'the dashboard, which tells each person.</li>', DIAS_EN),
        ('Klendar pauses their businesses ("Closed until further notice"): they stop being shown',
         'Klendar pauses their businesses: they stop being shown'),
        ('(section 3m and the annex <a href="#encargo-tratamiento">“Data processing agreement”</a>).</p>',
         '(section 3m and the annex <a href="#encargo-tratamiento">“Data processing agreement”</a>).</p>\n\n' + T17_EN),
    ],
}
# T18: el párrafo de fechas de arriba (todas las de octubre a diciembre), entero.
_AVISO_NEGOCIOS = {'es': re.compile(r'<p class="notice">Los cambios del 5 de octubre de 2026.*?</p>', re.S),
                   'en': re.compile(r'<p class="notice">The changes of 5 October 2026.*?</p>', re.S)}

# ════════════════════════════════════════════════════════════════════════════
# AVISO LEGAL: DIC-F, el 5 con T11 [R28] y T24
# ════════════════════════════════════════════════════════════════════════════
AVISO = {
    'es': [
        ('guardarlos, valorarlos y canjearlos mediante un código QR.',
         'guardarlos, valorarlos y, cuando la oferta lleva código, canjearlo mediante un código QR.'),
        ('<p>El titular no garantiza la disponibilidad ininterrumpida de la Plataforma ni responde de la veracidad, vigencia o '
         'cumplimiento de las ofertas publicadas por los negocios, sin perjuicio de los mecanismos de denuncia y moderación '
         'descritos en las <a href="/normas">Normas de la comunidad</a>.</p>',
         '<p>El titular no garantiza la disponibilidad ininterrumpida de la Plataforma. Lo que publica cada negocio (ofertas, '
         'eventos, precios, horarios…) es responsabilidad suya: el titular no comprueba que sea cierto ni legal antes de '
         'publicarlo (solo pasa la moderación automática), pero actúa en cuanto sabe que algo es ilegal o incumple las normas, '
         'con los mecanismos de denuncia y moderación descritos en las <a href="/normas">Normas de la comunidad</a>. Esto no '
         'limita los derechos que la ley da a las personas consumidoras ni la responsabilidad del titular por sus propios '
         'incumplimientos, por dolo o por negligencia grave.</p>'),
    ],
    'en': [
        ('save them, review them and redeem them with a QR code.',
         'save them, review them and, when the offer has a code, redeem it with a QR code.'),
        ('<p>The owner does not guarantee uninterrupted availability of the Platform and is not liable for the accuracy, '
         'validity or fulfilment of deals published by businesses, without prejudice to the reporting and moderation '
         'mechanisms described in the <a href="/en/community-guidelines">Community guidelines</a>.</p>',
         '<p>The owner does not guarantee uninterrupted availability of the Platform. What each business publishes (offers, '
         'events, prices, opening hours…) is its responsibility: the owner doesn\'t check that it is true or lawful before it '
         'is published (it only goes through automatic moderation), but acts as soon as it knows that something is illegal or '
         'breaches the guidelines, with the reporting and moderation mechanisms described in the '
         '<a href="/en/community-guidelines">Community guidelines</a>. This doesn\'t limit the rights the law gives consumers '
         'or the owner\'s liability for its own breaches, for wilful misconduct or for gross negligence.</p>'),
    ],
}
T24_ES = ('\n<h2>7. Punto de contacto</h2>\n\n<p>Para autoridades y para personas usuarias (Reglamento de Servicios '
          'Digitales, arts. 11 y 12): <a href="mailto:info@klendar.app">info@klendar.app</a>, en español o en inglés. Cómo '
          'denunciar contenido ilegal: <a href="/normas">Normas de la comunidad</a>, «Cómo denunciar».</p>\n')
T24_EN = ('\n<h2>7. Point of contact</h2>\n\n<p>For authorities and for users (Digital Services Act, arts. 11 and 12): '
          '<a href="mailto:info@klendar.app">info@klendar.app</a>, in Spanish or English. How to report illegal content: '
          '<a href="/en/community-guidelines">Community guidelines</a>, “How to report”.</p>\n')

# ════════════════════════════════════════════════════════════════════════════
# NORMAS: T22 y DIC-B1
# ════════════════════════════════════════════════════════════════════════════
NORMAS = {
    'es': [
        ('Revisamos las denuncias en un plazo máximo de <strong>72 horas</strong> (24 horas si es contenido objetable, '
         'afecta a menores o es claramente ilegal).',
         'Revisamos las denuncias por orden de gravedad: el contenido objetable, lo que afecta a menores, lo claramente ilegal '
         'y lo que pone en riesgo a alguien, en menos de <strong>24 horas</strong>; el resto, normalmente en menos de 72 '
         'horas.'),
        ('<li>En «Te aviso cuando esté listo», marca «Listo» solo cuando el pedido lo esté, y usa el aviso solo para ese '
         'pedido.</li>',
         '<li>En «Te aviso cuando esté listo», marca «Listo» solo cuando el pedido lo esté, y usa el aviso solo para ese '
         'pedido.</li>\n  <li>En «Para ir», los requisitos para entrar (vestimenta, edad mínima, otros requisitos) deben ser '
         'legales y aplicarse igual a todo el mundo: no pueden discriminar por origen, sexo, orientación sexual, religión, '
         'discapacidad ni ningún otro motivo prohibido.</li>'),
    ],
    'en': [
        ('We review reports within <strong>72 hours</strong> at most (24 hours if it\'s objectionable content, involves '
         'minors or is clearly illegal).',
         'We review reports in order of severity: objectionable content, anything involving minors, anything clearly illegal '
         'and anything that puts someone at risk, in under <strong>24 hours</strong>; the rest, normally in under 72 hours.'),
        ('<li>In “Ready alert”, mark “Ready” only when the order is ready, and use the notification only for that '
         'order.</li>',
         '<li>In “Ready alert”, mark “Ready” only when the order is ready, and use the notification only for that '
         'order.</li>\n  <li>In “Before you go”, the entry requirements (dress code, minimum age, other requirements) must '
         'be lawful and apply equally to everyone: they can\'t discriminate on grounds of origin, sex, sexual orientation, '
         'religion, disability or any other prohibited ground.</li>'),
    ],
}


def _aviso_negocios(D, lang, nuevo):
    t = D['negocios']
    cuerpo = t[-1]
    n = len(_AVISO_NEGOCIOS[lang].findall(cuerpo))
    if n != 1:
        raise SystemExit(f'legal_textos1: negocios ({lang}): el párrafo de fechas de arriba sale {n} veces')
    D['negocios'] = t[:-1] + (_AVISO_NEGOCIOS[lang].sub(lambda _m: nuevo, cuerpo),)


def _al_final(D, slug, lang, extra):
    t = D[slug]
    D[slug] = t[:-1] + (t[-1].rstrip() + '\n' + extra,)


def aplicar(ES, EN, E):
    """Cambia los cuerpos de las páginas (si TEXTOS1_DESDE tiene fecha), detrás de legal_eipd23."""
    if not activo():
        return
    for slug, d in (('privacidad', PRIVACIDAD), ('terminos', TERMINOS), ('negocios', NEGOCIOS),
                    ('aviso-legal', AVISO), ('normas', NORMAS)):
        _aplica_lista(ES, slug, 'es', d['es'])
        _aplica_lista(EN, slug, 'en', d['en'])
    _aviso_negocios(ES, 'es', T18_ES)
    _aviso_negocios(EN, 'en', T18_EN)
    _al_final(ES, 'aviso-legal', 'es', T24_ES)
    _al_final(EN, 'aviso-legal', 'en', T24_EN)
    _capas(ES, EN)


# ════════════════════════════════════════════════════════════════════════════
# HISTORIAL DE CAMBIOS: (slug, fecha, ES, EN), en el orden en que se leen.
# ════════════════════════════════════════════════════════════════════════════
def cambios():
    if not activo():
        return []
    f = fechas(TEXTOS1_DESDE)
    return [
        ('privacidad', f,
         '«Lo esencial», arriba de todo, con lo más importante en un minuto (también la base legal de cada uso y cómo '
         'ordenamos lo que ves). El detalle no cambia: el apartado 2 va por temas que se abren y se cierran, y el historial, '
         'plegado.',
         '“The essentials”, at the very top, with the most important things in one minute (including the legal basis of each '
         'use and how we order what you see). The detail doesn\'t change: section 2 is grouped into topics you can open and '
         'close, and the history is folded.'),
        ('privacidad', f,
         'Responsable: dónde están su domicilio y su NIF, y que se le puede escribir por correo postal. Tus derechos: te '
         'contestamos en un mes como mucho. Decisiones automáticas: también un «No vino».',
         'Controller: where to find his address and tax ID, and that you can write to him by post. Your rights: we reply '
         'within one month at most. Automated decisions: also a no-show.'),
        ('privacidad', f,
         'Proveedores: Stripe (para cuando se cobre con tarjeta o domiciliación), GitHub y Cloudflare R2 para la copia '
         'semanal, y el soporte de Supabase. Copias de seguridad: las diarias del proveedor (7 días) y como mucho las 8 '
         'últimas semanales, sin las respuestas a las preguntas al reservar.',
         'Providers: Stripe (for when card or direct debit payment is used), GitHub and Cloudflare R2 for the weekly backup, '
         'and Supabase\'s support. Backups: the provider\'s daily ones (7 days) and at most the last 8 weekly ones, without '
         'the answers to booking questions.'),
        ('privacidad', f,
         'Sitios sensibles: también los que Klendar marca a mano; el widget y la pantalla de bloqueo dicen el nombre del '
         'negocio. Las respuestas de salud puede verlas también el equipo de Klendar, si hace falta, con registro de cada '
         'acceso. El contacto de quien reserva lo ve todo el equipo del negocio.',
         'Sensitive places: also those Klendar marks by hand; the widget and the lock screen show the business\'s name. Health '
         'answers can also be seen by the Klendar team, if needed, with every access logged. The whole business team sees '
         'the contact details of people who book.'),
        ('privacidad', f,
         'Más claro: la última ubicación se guarda redondeada y solo con «Ofertas cerca de ti»; «Te aviso cuando esté listo» '
         'con un código por pedido, hasta 3 pedidos y la nota del equipo; encargos con varios productos; el asistente no '
         'contesta sobre salud; los amigos vienen apagados; los informes de errores se retiran en Ajustes.',
         'Clearer: the last location is kept rounded and only with “Offers near you”; “Ready alert” with a code per order, up '
         'to 3 orders and the team\'s note; pre-orders with several products; the assistant doesn\'t answer about health; '
         'friends are off by default; error reports are withdrawn in Settings.'),
        ('terminos', f,
         'A quién se aplican sin cuenta (apartado 1); ofertas sin código, cómo ordenamos lo que ves y cómo son las reseñas '
         '(apartado 3); «Te aviso cuando esté listo» con un código por pedido (3 ter); «Tarjetas y bonos» (3 bis); el encargo '
         'es una reserva y se compra en el local (3 octies); la moderación ya no publica «solo para mayores de 18» (4), y '
         'responsabilidad más clara (7). No recortan tus derechos: no hace falta volver a aceptarlos.',
         'Who they apply to without an account (section 1); offers without a code, how we order what you see and what '
         'reviews are like (section 3); “Ready alert” with a code per order (3b); “Stamp cards and passes” (3a); a pre-order '
         'reserves the product and you buy it at the premises (3g); moderation no longer publishes “for over-18s only” (4), '
         'and clearer liability (7). They don\'t reduce your rights: you don\'t need to accept them again.'),
        ('negocios', f,
         'Arriba, la versión vigente en vez de todas las fechas. Apartado 3: la edad de 18 también es declarada, negocios '
         'sanitarios y ofertas sin código. 3 undecies: un código por pedido y la nota del equipo. 3 terdecies: el encargo es '
         'una reserva; la señal, fuera de Klendar. 5: «Días cerrados» en lugar de «Cerrar hasta nuevo aviso». 6: sin «Cerrado '
         'hasta nuevo aviso». 7: acceso a los datos. Se aplica desde que se publica.',
         'At the top, the current version instead of all the dates. Section 3: age 18 is also self-declared, healthcare '
         'businesses and offers without a code. 3j: a code per order and the team\'s note. 3l: a pre-order reserves the '
         'product; any deposit, outside Klendar. 5: “Closed days” instead of “Closing until further notice”. 6: without '
         '“Closed until further notice”. 7: access to data. It applies from publication.'),
        ('aviso-legal', f,
         'Ofertas sin código (apartado 2); qué responde cada uno (5), como en los términos; punto de contacto (7, nuevo).',
         'Offers without a code (section 2); who is responsible for what (5), as in the terms; point of contact (7, new).'),
        ('normas', f,
         'Cómo moderamos: las denuncias, por orden de gravedad (lo más grave, en menos de 24 horas). Para negocios: los '
         'requisitos de «Para ir», legales e iguales para todo el mundo.',
         'How we moderate: reports, in order of severity (the most serious, in under 24 hours). For businesses: “Before you '
         'go” requirements, lawful and the same for everyone.'),
        ('soporte', f,
         '«Dejar de seguir una serie»: las series están en Cuenta → «Lo que sigues» → «Series».',
         '“Unfollowing a series”: series are in Account → “What you follow” → “Series”.'),
    ]
