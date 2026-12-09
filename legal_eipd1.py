# -*- coding: utf-8 -*-
"""Textos legales de diciembre (aprobados por Iván el 9-12-2026): Edad 18 en
todo, un solo interruptor de amigos (EIPD PA-17) y el encargo de tratamiento
de las respuestas de salud (EIPD PA-04, texto T5 y anexo).

Son los tres borradores de `Klendar para Ivan\\3 Legal y abogado\\Revisión
propia (diciembre)\\`, tal cual:
  · «Edad 18 - cambios en textos legales (para aprobar).txt»: términos,
    privacidad, cookies, condiciones para negocios y normas. En la app y la
    base: migración 20261298700000_edad18_base (RUNBOOK §4zzz-edad18).
  · «PA-17 - un solo interruptor de amigos (para aprobar).txt»: la fila
    «Amigos y planes» de la privacidad (migración 20261298800020).
  · «PA-04 - T5 y contrato de encargo (para aprobar).txt»: la fila
    «Preguntas al reservar» de la privacidad, el apartado 3 quaterdecies y el
    7 de las condiciones y el anexo «Encargo de tratamiento» al final de las
    condiciones (ancla `#encargo-tratamiento`; migraciones 20261298800030 y
    20261298800040). La casilla para aceptarlo sigue APAGADA
    (`app_config.health_dpa`): publicar el texto no la enciende.

Cómo funciona, igual que `legal_porlocal.py`: `build_legal.py` genera los
textos de siempre y, si `EIPD1_DESDE` tiene fecha, este módulo sustituye las
frases exactas (si una no está, o está dos veces, para y dice cuál), añade lo
nuevo, apunta la línea del historial y «Última actualización» de cada página
y una versión nueva de las condiciones para negocios, EIPD1_DESDE, que se
aplica el mismo día (migración 20261298800050 de la app). Iván, 10-12: no hay
negocios reales en prod, solo de prueba, así que la edad y el encargo entran
en vigor al publicarse, sin los 15 días; los negocios nuevos lo aceptan al
darse de alta.
VERSION de los términos no se sube (como siempre: se avisa, no se vuelve a
aceptar; Iván, 9-12).

  · EIPD1_DESDE = None          → los textos de antes.
  · EIPD1_DESDE = 'AAAA-MM-DD'  → los textos nuevos.
"""
from legal_ia import _aplica_lista, fecha, fechas

# ════════════════════════════════════════════════════════════════════════════
# LA FECHA DEL DÍA EN QUE SE PUBLICARON (AAAA-MM-DD). Tiene que coincidir con
# las versiones de las condiciones de la migración 20261298800050 de la app y
# con `health_dpa.version` de la 20261298800040.
# ════════════════════════════════════════════════════════════════════════════
EIPD1_DESDE = '2026-12-10'


def activo():
    return bool(EIPD1_DESDE)


def version():
    return EIPD1_DESDE


# ════════════════════════════════════════════════════════════════════════════
# TÉRMINOS (Edad 18, 1.1–1.3)
# ════════════════════════════════════════════════════════════════════════════
TERMINOS = {
    'es': [
        ('<li>Debes tener al menos <strong>14 años</strong>. Los contenidos "+18" solo se muestran a mayores de 18: con '
         'cuenta, según tu fecha de nacimiento; sin cuenta, si declaras que tienes 18 años o más. Si lo declaras sin '
         'tenerlos, eres tú quien falta a estos términos. Conseguir un código, reservar o coger número de algo +18 '
         'siempre pide cuenta y edad.</li>',
         '<li>Klendar es solo para <strong>mayores de 18 años</strong>: debes tenerlos para crear una cuenta y para usar '
         'Klendar sin cuenta. Si dices que los tienes sin tenerlos, eres tú quien falta a estos términos. Si detectamos '
         'una cuenta de alguien menor de 18 años, la eliminamos. Algunas ofertas y eventos piden una edad mayor (por '
         'ejemplo, +21 o +25): la comprueba el negocio en la puerta, no Klendar.</li>'),
        ('y solo pueden hacerlo personas mayores de 18 años con la fecha de nacimiento en su perfil (nunca el equipo '
         'del negocio)',
         'y pueden hacerlo todas las personas con cuenta (nunca el equipo del negocio)'),
        (' Si habla de alcohol o tabaco, solo pueden aceptarlo los mayores de 18.', ''),
    ],
    'en': [
        ('<li>You must be at least <strong>14 years old</strong>. "18+" content is only shown to people over 18: with an '
         'account, based on your date of birth; without an account, if you state that you are 18 or over. If you state '
         'it without being so, you are the one breaching these terms. Getting a code, booking or joining the queue for '
         'anything 18+ always requires an account and the right age.</li>',
         '<li>Klendar is only for people aged <strong>18 or over</strong>: you must be 18 to create an account and to use '
         'Klendar without one. If you say you are 18 without being so, you are the one breaching these terms. If we '
         'detect an account belonging to someone under 18, we delete it. Some offers and events require an older age '
         '(for example, 21+ or 25+): the business checks it at the door, not Klendar.</li>'),
        ('and only people aged 18 or over with their date of birth in their profile can enter (never the business\'s '
         'team)',
         'and everyone with an account can enter (never the business\'s team)'),
        (' If it mentions alcohol or tobacco, only over-18s can accept it.', ''),
    ],
}

# ════════════════════════════════════════════════════════════════════════════
# PRIVACIDAD (Edad 18, 2.1–2.11; PA-17; PA-04)
# ════════════════════════════════════════════════════════════════════════════
PRIVACIDAD = {
    'es': [
        # Edad 18
        ('verificar la edad mínima (14 años) y el acceso a contenidos para mayores de 18;',
         'comprobar que tienes 18 años o más;'),
        ('Ejecución del contrato (art. 6.1.b RGPD); obligación legal para la edad (art. 6.1.c; art. 7 LOPDGDD)',
         'Ejecución del contrato (art. 6.1.b RGPD), que exige tener 18 años'),
        ('. Para comprobar la edad usamos la fecha de nacimiento de tu perfil</td>', '</td>'),
        ('comprobar que cumples los requisitos (18 años, no ser del equipo del negocio,',
         'comprobar que cumples los requisitos (no ser del equipo del negocio,'),
        ('Ejecución del contrato (aceptas la invitación); hace falta tener 16 años (18 si el local es +18)',
         'Ejecución del contrato (aceptas la invitación)'),
        ('Solo te avisamos de lo que puedes ver (+18, exclusivas)',
         'Solo te avisamos de lo que puedes ver (por ejemplo, las exclusivas)'),
        ('y nunca de lo que no puedes ver: +18, exclusivas)',
         'y nunca de lo que no puedes ver, como las exclusivas)'),
        ('<td>Tu respuesta a «¿Tienes 18 años o más?» (sí o no), en tu móvil o navegador</td><td>Enseñarte o no el '
         'contenido +18 sin cuenta</td><td>Interés legítimo y obligación legal de no dirigir publicidad de alcohol a '
         'menores</td>',
         '<td>Tu respuesta a «¿Tienes 18 años o más?» (sí o no), solo en tu móvil o en tu navegador. Si dijiste que no y '
         'te has equivocado, la fecha que escribes para corregirlo no se guarda ni se envía: solo cambia la respuesta a '
         '«sí»</td><td>Dejarte usar Klendar sin cuenta solo si eres mayor de 18</td><td>Interés legítimo (Klendar es '
         'solo para mayores de 18)</td>'),
        ('se publica, se publica solo para mayores de 18 (si habla de alcohol), no se publica',
         'se publica, no se publica'),
        ('tu idioma, si usas la app o la web y si consta que eres mayor de edad.',
         'tu idioma y si usas la app o la web.'),
        ('<h2>4. Menores</h2>\n<p>La edad mínima para usar Klendar es de <strong>14 años</strong>. Los contenidos marcados '
         'como "+18" (locales de ocio nocturno, alcohol) solo se muestran a quien es mayor de 18 años: con cuenta, según '
         'la fecha de nacimiento que indicaste; sin cuenta, si respondes «Tengo 18 años o más» a la pregunta que te '
         'hacemos una vez. Esa respuesta se guarda solo en tu móvil o en tu navegador; se envía con cada consulta para '
         'saber qué enseñarte, pero no la guardamos ni la asociamos a ti. Con cuenta manda siempre tu fecha de '
         'nacimiento: si eres menor, no verás nada +18 aunque en ese dispositivo se respondiera otra cosa. Si detectamos '
         'una cuenta de un menor de 14 años, la eliminaremos.</p>',
         '<h2>4. Menores de edad</h2>\n<p>Klendar es solo para <strong>mayores de 18 años</strong>. Para crear una cuenta '
         'te pedimos la fecha de nacimiento y no la aceptamos si tienes menos de 18. Sin cuenta, te preguntamos una vez '
         'si tienes 18 años; si dices que no, no puedes usar Klendar. Esa respuesta se guarda solo en tu móvil o en tu '
         'navegador y no la guardamos ni la asociamos a ti. Si detectamos una cuenta de alguien menor de 18 años, la '
         'eliminamos. Si crees que alguien menor tiene cuenta, escríbenos a '
         '<a href="mailto:info@klendar.app">info@klendar.app</a>.</p>'),
        # PA-17
        ('tus opciones «Que mis amigos vean mis planes» y «Mostrar los planes a los que he ido con cada amigo» y las '
         'personas que bloqueas',
         'tu opción «Que mis amigos vean mis planes» (y cuándo la elegiste) y las personas que bloqueas'),
        ('Si tienes encendido «Que mis amigos vean mis planes», tus amigos ven',
         '«Que mis amigos vean mis planes» está apagado de serie: te lo preguntamos una vez, con dos botones iguales, '
         'al añadir tu primer amigo, y lo puedes cambiar cuando quieras en Amigos o en Ajustes → Privacidad y datos. Si '
         'lo tienes encendido, tus amigos ven'),
        ('Sale solo si las dos opciones están encendidas en las dos cuentas;',
         'Sale solo si los dos lo tenéis encendido;'),
        ('Que tus amigos vean tus planes y los planes a los que habéis ido juntos se apaga en Ajustes → Privacidad y '
         'datos;',
         'Que tus amigos vean tus planes (y a cuántos habéis ido juntos) está apagado de serie y se cambia en Amigos o '
         'en Ajustes → Privacidad y datos;'),
        # PA-04
        ('<td>Se las enseñamos al negocio y a su equipo solo para organizar ese evento</td>',
         '<td>Se las enseñamos al negocio y a su equipo solo para organizar ese evento. Las respuestas de salud solo las '
         'ven quienes tienen en el negocio el rol de propietario o de encargado, y nunca salen en las descargas (como el '
         'CSV de asistentes). <strong>Quién responde:</strong> las preguntas las decide el negocio, que es quien decide '
         'para qué usa las respuestas y responde de ello. Klendar las guarda y se las enseña por encargo suyo, sin '
         'usarlas para nada más.</td>'),
    ],
    'en': [
        ('verify the minimum age (14) and access to 18+ content;',
         'check that you are 18 or over;'),
        ('Performance of a contract (art. 6(1)(b) GDPR); legal obligation for age (art. 6(1)(c); art. 7 LOPDGDD)',
         'Performance of a contract (art. 6(1)(b) GDPR), which requires being 18'),
        ('. To check your age we use the date of birth in your profile</td>', '</td>'),
        ('checking you meet the requirements (18 or over, not on the business\'s team,',
         'checking you meet the requirements (not on the business\'s team,'),
        ('Performance of a contract (you accept the invitation); you must be 16 (18 if the venue is 18+)',
         'Performance of a contract (you accept the invitation)'),
        ('We only tell you about things you can see (18+, exclusives)',
         'We only tell you about things you can see (exclusives, for example)'),
        ('and never about something you can\'t see: 18+, exclusives)',
         'and never about something you can\'t see, such as exclusives)'),
        ('<td>Your answer to “Are you 18 or over?” (yes or no), on your phone or browser</td><td>Show you 18+ content or '
         'not without an account</td><td>Legitimate interest and the legal duty not to target alcohol advertising at '
         'minors</td>',
         '<td>Your answer to “Are you 18 or over?” (yes or no), only on your phone or in your browser. If you said no by '
         'mistake, the date you type to correct it is neither stored nor sent: it only changes the answer to '
         '“yes”</td><td>Let you use Klendar without an account only if you are over 18</td><td>Legitimate interest '
         '(Klendar is only for over-18s)</td>'),
        ('it is published, published for over-18s only (if it mentions alcohol), not published',
         'it is published, not published'),
        ('your language, whether you use the app or the website, and whether you are recorded as being of age.',
         'your language and whether you use the app or the website.'),
        ('<h2>4. Minors</h2>\n<p>The minimum age to use Klendar is <strong>14</strong>. Content marked "18+" (nightlife '
         'venues, alcohol) is only shown to people over 18: with an account, based on the date of birth you gave; '
         'without an account, if you answer “I\'m 18 or over” to the question we ask once. That answer is stored only on '
         'your phone or in your browser; it is sent with each request so we know what to show you, but we don\'t store '
         'it or link it to you. With an account, your date of birth always applies: if you\'re under 18 you won\'t see '
         'anything 18+ even if a different answer was given on that device. If we detect an account belonging to '
         'someone under 14, we will delete it.</p>',
         '<h2>4. Minors</h2>\n<p>Klendar is only for people aged <strong>18 or over</strong>. To create an account we ask '
         'for your date of birth and don\'t accept it if you are under 18. Without an account, we ask you once whether '
         'you are 18; if you say no, you can\'t use Klendar. That answer is stored only on your phone or in your browser '
         'and we don\'t store it or link it to you. If we detect an account belonging to someone under 18, we delete '
         'it. If you think someone under 18 has an account, write to us at '
         '<a href="mailto:info@klendar.app">info@klendar.app</a>.</p>'),
        ('your “Let my friends see my plans” and “Show the plans I\'ve been to with each friend” settings and the people '
         'you block',
         'your “Let my friends see my plans” setting (and when you chose it) and the people you block'),
        ('If “Let my friends see my plans” is on, your friends see',
         '“Let my friends see my plans” is off by default: we ask you once, with two identical buttons, when you add '
         'your first friend, and you can change it at any time in Friends or in Settings → Privacy and data. If it\'s '
         'on, your friends see'),
        ('It only shows if you both have both settings on;',
         'It only shows if you both have it on;'),
        ('Showing your plans and the plans you\'ve been to together can be turned off in Settings → Privacy and data;',
         'Showing your plans (and how many you\'ve been to together) is off by default and can be changed in Friends or '
         'in Settings → Privacy and data;'),
        ('<td>We show them to the business and its team only to organise that event</td>',
         '<td>We show them to the business and its team only to organise that event. Health answers are only seen by '
         'people with the owner or manager role at the business, and never appear in downloads (such as the attendees '
         'CSV). <strong>Who is responsible:</strong> the business decides the questions, decides what it uses the '
         'answers for and is responsible for that. Klendar stores them and shows them to it on its behalf, without '
         'using them for anything else.</td>'),
    ],
}

# ════════════════════════════════════════════════════════════════════════════
# COOKIES (Edad 18, 3.2; 3.1 y 3.3 se quedan igual)
# ════════════════════════════════════════════════════════════════════════════
COOKIES = {
    'es': [('para enseñarte o no lo que es solo para mayores de 18 sin volver a preguntarte. Con sesión, la pone tu '
            'cuenta según tu fecha de nacimiento</td>',
            'para dejarte usar Klendar sin cuenta (solo si eres mayor de 18) sin volver a preguntarte. Con sesión, la '
            'pone tu cuenta (todas son de mayores de 18)</td>')],
    'en': [('to show you or not what is for over-18s only without asking again. When you\'re logged in, your account '
            'sets it from your date of birth</td>',
            'to let you use Klendar without an account (only if you are over 18) without asking again. When you\'re '
            'logged in, your account sets it (all accounts belong to over-18s)</td>')],
}

# ════════════════════════════════════════════════════════════════════════════
# NORMAS DE LA COMUNIDAD (Edad 18, 6.1–6.4)
# ════════════════════════════════════════════════════════════════════════════
NORMAS = {
    'es': [
        ('<li>Alcohol y ocio nocturno: marca el negocio o la oferta como "+18". No se permite incitar al consumo excesivo '
         'ni dirigirse a menores (Ley 34/1988). Las publicaciones y novedades que mencionan bebidas alcohólicas se marcan '
         '+18 automáticamente y se publican al momento: solo las ven mayores de edad (más abajo).',
         '<li>Alcohol y ocio nocturno: no se permite incitar al consumo excesivo ni dirigirse a menores (Ley 34/1988). '
         'Klendar es solo para mayores de 18, así que ya no hay que marcar nada como «+18». Si tu local o tu evento pide '
         'más edad (+21, +25…), ponla en «Edad mínima» y compruébala en la puerta.'),
        ('\n  <li>Para dar de alta un negocio hace falta tener 18 años; para estar en su equipo, 16 (18 si el negocio es '
         '"+18").</li>', ''),
        ('nada de tabaco ni apuestas, y si menciona alcohol solo lo reciben mayores de edad (lo hace Klendar solo).',
         'nada de tabaco ni apuestas.'),
        ('además de alcohol, tabaco y apuestas.', 'además de tabaco y apuestas.'),
        (' Hay una excepción: las publicaciones, las novedades y los mensajes a clientes que solo mencionan alcohol no '
         'esperan. Salen al momento, sin que los revise antes una persona: las publicaciones y las novedades, marcadas '
         '+18 de forma automática; los mensajes, solo a cuentas de mayores de 18 según su fecha de nacimiento. Si esa '
         'marca es un error, escríbenos a <a href="mailto:info@klendar.app">info@klendar.app</a> y la revisamos.', ''),
    ],
    'en': [
        ('<li>Alcohol and nightlife: mark the business or the deal as "18+". Encouraging excessive drinking or targeting '
         'minors is not allowed (Spanish Law 34/1988). Publications and news that mention alcoholic drinks are marked 18+ '
         'automatically and go live straight away: only adults see them (see below).',
         '<li>Alcohol and nightlife: encouraging excessive drinking or targeting minors is not allowed (Spanish Law '
         '34/1988). Klendar is only for over-18s, so there is no longer anything to mark as “18+”. If your venue or your '
         'event requires an older age (21+, 25+…), set it in “Minimum age” and check it at the door.'),
        ('\n  <li>You must be 18 to register a business, and 16 to be on its team (18 if the business is "18+").</li>', ''),
        ('no tobacco or gambling, and if it mentions alcohol only adults get it (Klendar does this automatically).',
         'no tobacco or gambling.'),
        ('as well as alcohol, tobacco and gambling.', 'as well as tobacco and gambling.'),
        (' There is one exception: publications, news and customer messages that only mention alcohol don\'t wait. They '
         'go out straight away, without being reviewed by a person first: publications and news automatically marked '
         '18+; messages only to accounts of people over 18 according to their date of birth. If that mark is a mistake, '
         'write to us at <a href="mailto:info@klendar.app">info@klendar.app</a> and we\'ll review it.', ''),
    ],
}

# ════════════════════════════════════════════════════════════════════════════
# CONDICIONES PARA NEGOCIOS (Edad 18, 5.1–5.6; PA-04: 3 quaterdecies, 7 y anexo)
# ════════════════════════════════════════════════════════════════════════════
T5_ES = (
    '<p>Para estas respuestas, el Negocio es el responsable del tratamiento y Klendar las trata por su cuenta, como '
    'encargado (art. 28 RGPD): solo para recogerlas, guardarlas, enseñárselas a su equipo y borrarlas en los plazos de '
    'la <a href="/privacidad">Política de privacidad</a>, con las medidas de seguridad que allí se describen. Klendar no '
    'las usa para fines propios. El Negocio autoriza a Klendar a usar como subencargado a su proveedor de base de datos '
    '(Supabase, en Irlanda) y Klendar le avisará antes de cambiarlo. El contrato de encargo completo está en el anexo '
    '<a href="#encargo-tratamiento">«Encargo de tratamiento»</a>, que el Negocio acepta la primera vez que añade una '
    'pregunta de salud a un evento.</p>\n')

T5_EN = (
    '<p>For these answers, the Business is the controller and Klendar processes them on its behalf, as processor (Art. '
    '28 GDPR): only to collect them, store them, show them to its team and delete them within the periods in the '
    '<a href="/en/privacy">Privacy policy</a>, with the security measures described there. Klendar does not use them for '
    'its own purposes. The Business authorises Klendar to use its database provider (Supabase, in Ireland) as a '
    'sub-processor, and Klendar will notify it before changing it. The full processing agreement is in the annex '
    '<a href="#encargo-tratamiento">“Data processing agreement”</a>, which the Business accepts the first time it adds a '
    'health question to an event.</p>\n')


def _li(*xs):
    return '<ul>\n' + ''.join(f'  <li>{x}</li>\n' for x in xs) + '</ul>\n'


def _anexo_es(v):
    s = lambda t: f'<p><strong>{t}</strong></p>\n'
    return (
        '<h2 id="encargo-tratamiento">Anexo. Encargo de tratamiento (respuestas a las «Preguntas al reservar»)</h2>\n'
        f'<p>Versión: {v}</p>\n'
        '<p>Este anexo forma parte de las Condiciones para negocios de Klendar. Lo acepta el Negocio (el «Responsable») '
        'la primera vez que añade a un evento una pregunta marcada como de salud, y regula cómo trata Klendar (Iván '
        'Hijano Pérez, el «Encargado») las respuestas a las «Preguntas al reservar», según el artículo 28 del Reglamento '
        '(UE) 2016/679 (RGPD) y la Ley Orgánica 3/2018 (LOPDGDD).</p>\n'
        + s('1. Objeto y duración') + _li(
            '1.1 El Encargado trata, por cuenta del Responsable, las respuestas que dan las personas que reservan un '
            'evento del Responsable en Klendar a las preguntas que el Responsable decide hacer.',
            '1.2 El encargo dura mientras el Responsable tenga eventos con preguntas al reservar en Klendar y, después, '
            'lo necesario para borrar las respuestas según el punto 9.')
        + s('2. Naturaleza y finalidad') + _li(
            '2.1 Recoger las respuestas al reservar, guardarlas con la reserva, enseñárselas al equipo del Responsable '
            '(en la app y en el panel web, pantalla «Asistentes») y borrarlas en los plazos del punto 9.',
            '2.2 La única finalidad es que el Responsable pueda preparar ese evento. El Encargado no usa las respuestas '
            'para fines propios: ni publicidad, ni perfiles, ni estadísticas fuera del resumen que ve el propio '
            'Responsable, ni para entrenar modelos de inteligencia artificial.')
        + s('3. Tipo de datos y personas') + _li(
            '3.1 Datos: las respuestas a las preguntas (texto, sí o no, opciones, números o fechas), la fecha del '
            'consentimiento de las de salud y la reserva a la que van unidas. Pueden incluir datos de salud (alergias, '
            'intolerancias, necesidades de accesibilidad o movilidad, lo imprescindible para una actividad física), que '
            'son una categoría especial (art. 9 RGPD).',
            '3.2 Personas: quien reserva y, si responde por ellas, las personas que vienen con ella.',
            '3.3 El Responsable no pide otras categorías especiales de datos (origen, religión, ideología, orientación '
            'sexual, datos genéticos o biométricos…) ni datos de condenas o infracciones.')
        + s('4. Instrucciones del Responsable') + _li(
            '4.1 Son las que da al configurar las preguntas de cada evento (qué pregunta, si es de salud, si es '
            'obligatoria) y estas condiciones. El Encargado trata los datos solo siguiendo esas instrucciones, también '
            'en lo que se refiere a transferencias internacionales.',
            '4.2 Si el Encargado cree que una instrucción infringe el RGPD u otra norma, se lo dice de inmediato al '
            'Responsable y puede no seguirla (por ejemplo, retirar una pregunta que pida datos que no hacen falta, como '
            'dice el apartado 3 quaterdecies).',
            '4.3 Las preguntas de salud nunca son obligatorias y solo se responden con la casilla de consentimiento '
            'expreso de quien reserva (art. 9.2.a RGPD), que Klendar recoge y guarda con su fecha en nombre del '
            'Responsable.')
        + s('5. Confidencialidad') + _li(
            '5.1 Las personas que pueden acceder a las respuestas por parte del Encargado (hoy, el responsable de '
            'Klendar y, si las hubiera, las personas de administración, solo para moderar o atender una incidencia) '
            'están obligadas a guardar secreto, también después de dejar de hacerlo.',
            '5.2 Cada acceso de administración a las respuestas de salud queda registrado.')
        + '<p><strong>6. Medidas de seguridad (art. 32 RGPD)</strong> Las de la Política de privacidad y las de la '
        'evaluación de impacto, entre ellas:</p>\n' + _li(
            'acceso por funciones de la base de datos, sin lectura directa de la tabla;',
            'las respuestas de salud solo las ven las cuentas con el rol de propietario o de encargado del Responsable '
            '(el rol de empleado, no) y la administración de Klendar solo para moderar;',
            'no salen en el CSV de asistentes ni en ninguna otra descarga;',
            'registro de quién abre las respuestas de salud de cada evento y cuándo (sin copiar la respuesta), que el '
            'Responsable ve en el evento y que se borra a los 12 meses;',
            'cifrado en tránsito y en reposo del proveedor de base de datos;',
            'verificación en dos pasos en las cuentas de administración y de proveedores;',
            'borrado automático en los plazos del punto 9.')
        + s('7. Subencargados') + _li(
            '7.1 El Responsable autoriza al Encargado a usar como subencargado a su proveedor de base de datos y '
            'alojamiento: Supabase, Inc., con los datos en la Unión Europea (Irlanda), con un contrato que le impone las '
            'mismas obligaciones que este anexo.',
            '7.2 Si el Encargado quiere cambiar o añadir un subencargado que trate estas respuestas, avisa al '
            'Responsable (por correo y en el panel) con al menos 15 días de antelación. El Responsable puede oponerse; '
            'si se opone, puede dejar de usar las preguntas al reservar o darse de baja sin penalización.')
        + s('8. Ayuda al Responsable') + _li(
            '8.1 Derechos: el Encargado ayuda al Responsable a atender los derechos de las personas (acceso, '
            'rectificación, supresión, oposición, limitación, portabilidad y retirada del consentimiento). Quien reserva '
            'ya puede ver, cambiar y descargar sus respuestas y retirar su consentimiento desde su código. Si una persona '
            'se dirige a Klendar para ejercer un derecho sobre estas respuestas, Klendar se lo hace llegar al '
            'Responsable sin dilación indebida y, como mucho, en 5 días laborables.',
            '8.2 Brechas: si hay una violación de seguridad que afecte a estas respuestas, el Encargado se lo comunica '
            'al Responsable sin dilación indebida y, como mucho, en 48 horas desde que la conoce, con la información '
            'disponible (qué ha pasado, qué datos y cuántas personas, consecuencias probables y medidas tomadas), para '
            'que el Responsable pueda notificarla a la AEPD en 72 horas y, si hace falta, a las personas afectadas.',
            '8.3 Evaluación de impacto y consulta previa: el Encargado pone a su disposición lo que necesite de su '
            'propia evaluación de impacto de las preguntas al reservar.')
        + s('9. Fin del tratamiento y borrado') + _li(
            '9.1 Las respuestas de salud se borran a las 0:00 (hora de España) del día siguiente al evento; las demás, '
            '7 días después del evento; las de una reserva anulada, esa misma noche; y todas, con la reserva, el evento '
            'o la cuenta. Quien reserva puede retirar su consentimiento antes y su respuesta de salud se borra en ese '
            'momento.',
            '9.2 Al acabar el encargo no se devuelven las respuestas (ya están borradas por los plazos de arriba) ni se '
            'guardan copias, salvo en las copias de seguridad, que se sobrescriben en los plazos de la Política de '
            'privacidad y no se restauran para otra cosa que recuperar el servicio.')
        + s('10. Obligaciones del Responsable') + _li(
            '10.1 Preguntar solo lo necesario para preparar ese evento y marcar como de salud lo que lo sea.',
            '10.2 No copiar las respuestas fuera de Klendar (tampoco a mano ni con capturas) y usarlas solo para ese '
            'evento.',
            '10.3 Dar acceso a su equipo con el rol que corresponda: el de encargado solo a quien de verdad tenga que '
            'ver las respuestas de salud. Quitar del equipo a quien ya no esté.',
            '10.4 Atender a las personas que le pidan algo sobre sus respuestas y avisar a Klendar si se entera de una '
            'brecha.')
        + '<p><strong>11. Información y auditorías.</strong> El Encargado pone a disposición del Responsable la '
        'información necesaria para demostrar que cumple este anexo y permite auditorías razonables (con aviso previo de '
        '30 días, una vez al año como mucho salvo brecha o requerimiento de una autoridad, sin acceso a datos de otros '
        'negocios y a cargo del Responsable). En primer lugar, con la información documental: este anexo, la Política de '
        'privacidad, la evaluación de impacto (sin detalles de seguridad) y las certificaciones de Supabase.</p>\n'
        '<p><strong>12. Responsabilidad.</strong> Cada parte responde de sus incumplimientos según el artículo 82 RGPD. '
        'El Encargado responde de lo que haga fuera de las instrucciones del Responsable o incumpliendo este anexo.</p>\n'
        '<p><strong>13. Cambios.</strong> Este anexo cambia como el resto de las condiciones (apartado 10): con aviso y '
        'la nueva versión, que el Responsable vuelve a aceptar la próxima vez que añada una pregunta de salud.</p>\n\n')


def _anexo_en(v):
    s = lambda t: f'<p><strong>{t}</strong></p>\n'
    return (
        '<h2 id="encargo-tratamiento">Annex. Data processing agreement (answers to “Booking questions”)</h2>\n'
        f'<p>Version: {v}</p>\n'
        '<p>This annex forms part of Klendar\'s Business terms. The Business (the “Controller”) accepts it the first time '
        'it adds a question marked as a health question to an event, and it governs how Klendar (Iván Hijano Pérez, the '
        '“Processor”) processes the answers to “Booking questions”, under Article 28 of Regulation (EU) 2016/679 (GDPR) '
        'and Spanish Organic Law 3/2018 (LOPDGDD).</p>\n'
        + s('1. Subject matter and duration') + _li(
            '1.1 The Processor processes, on behalf of the Controller, the answers that people booking one of the '
            'Controller\'s events on Klendar give to the questions the Controller decides to ask.',
            '1.2 The processing lasts while the Controller has events with booking questions on Klendar and, after that, '
            'as long as needed to delete the answers under point 9.')
        + s('2. Nature and purpose') + _li(
            '2.1 Collecting the answers when people book, storing them with the booking, showing them to the '
            'Controller\'s team (in the app and the web panel, “Attendees” screen) and deleting them within the periods '
            'in point 9.',
            '2.2 The sole purpose is for the Controller to be able to prepare that event. The Processor does not use the '
            'answers for its own purposes: no advertising, no profiling, no statistics beyond the summary the '
            'Controller itself sees, and no training of artificial intelligence models.')
        + s('3. Type of data and data subjects') + _li(
            '3.1 Data: the answers to the questions (text, yes or no, options, numbers or dates), the date of consent '
            'for health answers and the booking they belong to. They may include health data (allergies, intolerances, '
            'accessibility or mobility needs, what is strictly needed for a physical activity), which is a special '
            'category (Art. 9 GDPR).',
            '3.2 Data subjects: the person booking and, if they answer for them, the people coming with them.',
            '3.3 The Controller does not ask for other special categories of data (origin, religion, beliefs, sexual '
            'orientation, genetic or biometric data…) or for data on convictions or offences.')
        + s('4. The Controller\'s instructions') + _li(
            '4.1 They are those it gives when setting up the questions for each event (what it asks, whether it is a '
            'health question, whether it is required) and these terms. The Processor processes the data only following '
            'those instructions, including with regard to international transfers.',
            '4.2 If the Processor believes an instruction infringes the GDPR or another rule, it tells the Controller '
            'straight away and may decline to follow it (for example, by removing a question that asks for data that '
            'isn\'t needed, as section 3m says).',
            '4.3 Health questions are never required and are only answered with the explicit consent box of the person '
            'booking (Art. 9(2)(a) GDPR), which Klendar collects and stores with its date on behalf of the '
            'Controller.')
        + s('5. Confidentiality') + _li(
            '5.1 The people who may access the answers on the Processor\'s side (today, the person responsible for '
            'Klendar and, if there are any, administration staff, only to moderate or deal with an incident) are bound '
            'by confidentiality, also after they stop doing so.',
            '5.2 Every administration access to health answers is logged.')
        + '<p><strong>6. Security measures (Art. 32 GDPR)</strong> Those in the Privacy policy and in the data protection '
        'impact assessment, including:</p>\n' + _li(
            'access through database functions, with no direct reading of the table;',
            'health answers are only seen by accounts with the Controller\'s owner or manager role (not the staff role) '
            'and by Klendar\'s administration only to moderate;',
            'they don\'t appear in the attendees CSV or in any other download;',
            'a log of who opens the health answers of each event and when (without copying the answer), which the '
            'Controller sees in the event and which is deleted after 12 months;',
            'encryption in transit and at rest by the database provider;',
            'two-step verification on administration and provider accounts;',
            'automatic deletion within the periods in point 9.')
        + s('7. Sub-processors') + _li(
            '7.1 The Controller authorises the Processor to use its database and hosting provider as a sub-processor: '
            'Supabase, Inc., with the data in the European Union (Ireland), under a contract that imposes on it the same '
            'obligations as this annex.',
            '7.2 If the Processor wants to change or add a sub-processor that processes these answers, it notifies the '
            'Controller (by email and in the panel) at least 15 days in advance. The Controller may object; if it does, '
            'it may stop using booking questions or cancel without penalty.')
        + s('8. Assistance to the Controller') + _li(
            '8.1 Rights: the Processor helps the Controller respond to people\'s rights (access, rectification, erasure, '
            'objection, restriction, portability and withdrawal of consent). The person booking can already see, change '
            'and download their answers and withdraw their consent from their code. If someone contacts Klendar to '
            'exercise a right over these answers, Klendar forwards it to the Controller without undue delay and within '
            '5 working days at the latest.',
            '8.2 Breaches: if there is a security breach affecting these answers, the Processor notifies the Controller '
            'without undue delay and within 48 hours at the latest of becoming aware of it, with the information '
            'available (what happened, what data and how many people, likely consequences and measures taken), so that '
            'the Controller can notify the AEPD within 72 hours and, if needed, the people affected.',
            '8.3 Impact assessment and prior consultation: the Processor makes available what the Controller needs from '
            'its own impact assessment of booking questions.')
        + s('9. End of processing and deletion') + _li(
            '9.1 Health answers are deleted at 0:00 (Spanish time) on the day after the event; the others, 7 days after '
            'the event; those of a cancelled booking, that same night; and all of them with the booking, the event or '
            'the account. The person booking can withdraw their consent earlier and their health answer is deleted at '
            'that moment.',
            '9.2 When the processing ends, the answers are not returned (they have already been deleted under the '
            'periods above) and no copies are kept, except in backups, which are overwritten within the periods in the '
            'Privacy policy and are not restored for anything other than recovering the service.')
        + s('10. The Controller\'s obligations') + _li(
            '10.1 Ask only what is needed to prepare that event and mark as health questions those that are.',
            '10.2 Not copy the answers outside Klendar (not by hand or with screenshots either) and use them only for '
            'that event.',
            '10.3 Give its team access with the right role: the manager role only to those who really need to see '
            'health answers. Remove from the team anyone who is no longer part of it.',
            '10.4 Deal with people who ask it about their answers and tell Klendar if it learns of a breach.')
        + '<p><strong>11. Information and audits.</strong> The Processor makes available to the Controller the '
        'information needed to show that it complies with this annex and allows reasonable audits (with 30 days\' prior '
        'notice, at most once a year except in the event of a breach or a request from an authority, with no access to '
        'other businesses\' data and at the Controller\'s expense). In the first place, with documentary information: '
        'this annex, the Privacy policy, the impact assessment (without security details) and Supabase\'s '
        'certifications.</p>\n'
        '<p><strong>12. Liability.</strong> Each party is liable for its breaches under Article 82 GDPR. The Processor is '
        'liable for anything it does outside the Controller\'s instructions or in breach of this annex.</p>\n'
        '<p><strong>13. Changes.</strong> This annex changes like the rest of the terms (section 10): with notice and the '
        'new version, which the Controller accepts again the next time it adds a health question.</p>\n\n')


def _negocios(lang):
    hoy = EIPD1_DESDE
    if lang == 'es':
        return [
            # Edad 18
            ('<li>Para dar de alta un negocio y para ser su propietario (también al recibirlo en un traspaso) hay que '
             'tener <strong>18 años</strong> o más. Para formar parte de su equipo hay que tener <strong>16 años</strong> '
             'o más, y 18 si el negocio está marcado como "+18". Klendar lo comprueba con la fecha de nacimiento del '
             'perfil, y un negocio no puede marcarse como "+18" mientras haya en su equipo alguien menor de 18 años.',
             '<li>Klendar es solo para mayores de 18 años, así que quien da de alta un negocio, quien es su propietario '
             '(también al recibirlo en un traspaso) y quien forma parte de su equipo o es su RRPP tiene '
             '<strong>18 años</strong> o más.'),
            ('y la protección de menores: los negocios de ocio nocturno o cuyas ofertas incluyan alcohol deben marcarse '
             'como "+18".',
             'y la protección de menores en su local. Si una oferta o un evento pide una edad mayor (+21, +25 u otra), '
             'comprobarla él mismo en la puerta: Klendar no lo hace; el escáner solo le recuerda que lo mire.'),
            (', y no invitar como RRPP a menores de 16 años (ni de 18 si el Negocio es "+18").', '.'),
            ('ni apuestas; un premio con alcohol, solo para mayores de 18.', 'ni apuestas.'),
            ('Si habla de alcohol o tabaco, Klendar solo deja aceptarlo a mayores de 18, pero en el local eres tú quien '
             'tiene que comprobar la edad y cumplir la normativa',
             'En el local eres tú quien tiene que cumplir la normativa'),
            ('que decide publicarlo, publicarlo solo para mayores de 18, no publicarlo',
             'que decide publicarlo, no publicarlo'),
            # PA-04
            ('ni las uses para publicidad; las de salud, bórralas de tus copias (también del CSV) en cuanto pase el '
             'evento. Eres responsable',
             'ni las uses para publicidad. Las respuestas de salud solo las ven en Klendar quienes tienen el rol de '
             'propietario o de encargado y no salen en el CSV ni en ninguna otra descarga: no las copies fuera de '
             'Klendar (ni a mano, ni con capturas) y úsalas solo para preparar ese evento. Eres responsable'),
            ('Klendar puede retirar preguntas que incumplan estas normas.</p>\n',
             'Klendar puede retirar preguntas que incumplan estas normas.</p>\n' + T5_ES),
            ('actúan como responsables independientes respecto de los datos personales que cada uno trata.</p>',
             'actúan como responsables independientes respecto de los datos personales que cada uno trata, salvo las '
             'respuestas a las «Preguntas al reservar», de las que el Negocio es el responsable y Klendar su encargado '
             'del tratamiento (apartado 3 quaterdecies y anexo <a href="#encargo-tratamiento">«Encargo de '
             'tratamiento»</a>).</p>'),
            # Desde cuándo se aplican
            ('no llega a aplicarse. Si no está de acuerdo',
             f'no llega a aplicarse. Los del {fecha(hoy, "es")} (apartados 1, 3, 3 quaterdecies, 6 y 7, y el anexo '
             f'«Encargo de tratamiento») se aplican desde ese mismo día. Si no está de acuerdo'),
        ]
    return [
        ('<li>To register a business and to own it (including when receiving it in a handover) you must be <strong>18 or '
         'over</strong>. To be part of its team you must be <strong>16 or over</strong>, and 18 if the business is marked '
         '"18+". Klendar checks this with the date of birth in the profile, and a business cannot be marked "18+" while '
         'anyone on its team is under 18.',
         '<li>Klendar is only for people aged 18 or over, so whoever registers a business, whoever owns it (including '
         'when receiving it in a handover) and whoever is part of its team or is its promoter is <strong>18 or '
         'over</strong>.'),
        ('and the protection of minors: nightlife venues, or deals that include alcohol, must be marked "18+".',
         'and the protection of minors at its venue. If an offer or an event requires an older age (21+, 25+ or another), '
         'check it itself at the door: Klendar doesn\'t; the scanner only reminds it to look.'),
        (', and not invite anyone under 16 as a promoter (or under 18 if the Business is "18+").', '.'),
        ('can\'t be given away; a prize with alcohol is for over-18s only.', 'can\'t be given away.'),
        ('If it mentions alcohol or tobacco, Klendar only lets over-18s accept it, but at your venue it\'s up to you to '
         'check age and comply with the rules',
         'At your venue it\'s up to you to comply with the rules'),
        ('which decides to publish it, publish it for over-18s only, not publish it',
         'which decides to publish it, not publish it'),
        ('or use them for advertising; delete health answers from your copies (CSV included) as soon as the event is '
         'over. You are responsible',
         'or use them for advertising. Health answers are only seen in Klendar by people with the owner or manager role '
         'and don\'t appear in the CSV or in any other download: don\'t copy them outside Klendar (not by hand or with '
         'screenshots either) and use them only to prepare that event. You are responsible'),
        ('Klendar may remove questions that breach these rules.</p>\n',
         'Klendar may remove questions that breach these rules.</p>\n' + T5_EN),
        ('act as independent controllers with regard to the personal data each of them processes.</p>',
         'act as independent controllers with regard to the personal data each of them processes, except for the answers '
         'to “Booking questions”, for which the Business is the controller and Klendar its processor (section 3m and the '
         'annex <a href="#encargo-tratamiento">“Data processing agreement”</a>).</p>'),
        ('and never applies. If the Business does not agree',
         f'and never applies. Those of {fecha(hoy, "en")} (sections 1, 3, 3m, 6 and 7, and the annex “Data processing '
         f'agreement”) apply from that same day. If the Business does not agree'),
    ]


def versiones_negocios():
    """Fila nueva de VERSIONES_NEGOCIOS (versión, publicada, se aplica desde): el mismo día."""
    if not activo():
        return []
    return [(version(), EIPD1_DESDE, EIPD1_DESDE)]


def aplicar(ES, EN, E):
    """Cambia los cuerpos de las páginas de build_legal.py (si EIPD1_DESDE tiene fecha), lo último de todo."""
    if not activo():
        return
    for slug, d in (('terminos', TERMINOS), ('privacidad', PRIVACIDAD), ('cookies', COOKIES), ('normas', NORMAS)):
        _aplica_lista(ES, slug, 'es', d['es'])
        _aplica_lista(EN, slug, 'en', d['en'])
    _aplica_lista(ES, 'negocios', 'es', _negocios('es'))
    _aplica_lista(EN, 'negocios', 'en', _negocios('en'))
    # El anexo, al final del cuerpo (detrás van la tabla de versiones y el historial).
    for D, f in ((ES, _anexo_es), (EN, _anexo_en)):
        t = D['negocios']
        D['negocios'] = t[:-1] + (t[-1].rstrip('\n') + '\n\n' + f(version()).rstrip('\n') + '\n',)


# ════════════════════════════════════════════════════════════════════════════
# HISTORIAL DE CAMBIOS: (slug, fecha, ES, EN), en el orden en que se apuntan
# (cada uno delante de los de su mismo día).
# ════════════════════════════════════════════════════════════════════════════
def cambios():
    if not activo():
        return []
    f = fechas(EIPD1_DESDE)
    return [
        ('terminos', f,
         'Klendar pasa a ser solo para mayores de 18 años (apartado 2): ya no hay contenido «+18» y sin cuenta '
         'preguntamos una vez si tienes 18 años. Los sorteos y lo que te da un negocio en el momento ya no piden edad.',
         'Klendar is now only for people aged 18 or over (section 2): there is no longer any “18+” content and, without '
         'an account, we ask you once whether you are 18. Giveaways and what a business gives you on the spot no longer '
         'ask for your age.'),
        ('privacidad', f,
         'Klendar es solo para mayores de 18 años (apartado 4): la fecha de nacimiento sirve para comprobarlo; sin '
         'cuenta, tu respuesta a «¿Tienes 18 años?» se queda en tu dispositivo. Ya no hay contenido «+18» y el asistente '
         'ya no recibe si eres mayor de edad.',
         'Klendar is only for people aged 18 or over (section 4): your date of birth is used to check it; without an '
         'account, your answer to “Are you 18?” stays on your device. There is no longer any “18+” content and the '
         'assistant no longer receives whether you are of age.'),
        ('privacidad', f,
         'Amigos y planes: «Que mis amigos vean mis planes» y «Mostrar los planes a los que he ido con cada amigo» pasan '
         'a ser una sola opción, apagada de serie, que te preguntamos una vez al añadir tu primer amigo y que también se '
         'cambia en Amigos. Si nunca la habías tocado, la hemos apagado.',
         'Friends and plans: “Let my friends see my plans” and “Show the plans I\'ve been to with each friend” become a '
         'single setting, off by default, which we ask you about once when you add your first friend and which can also '
         'be changed in Friends. If you had never touched it, we have turned it off.'),
        ('privacidad', f,
         'Preguntas al reservar: las respuestas de salud solo las ven el propietario y el encargado del negocio y no '
         'salen en las descargas; quién responde de ellas (el negocio, y Klendar como su encargado del tratamiento).',
         'Booking questions: health answers are only seen by the business\'s owner and manager and don\'t appear in '
         'downloads; who is responsible for them (the business, with Klendar as its processor).'),
        ('cookies', f,
         'La cookie klendar_18 ya no sirve para enseñar o no contenido «+18» (ya no hay): sin cuenta, guarda si nos has '
         'dicho que tienes 18 años.',
         'The klendar_18 cookie is no longer used to show or hide “18+” content (there is none any more): without an '
         'account, it stores whether you have told us you are 18.'),
        ('negocios', f,
         'Edad (apartados 1, 3 y 6): Klendar es solo para mayores de 18, así que ya no hay negocios ni publicaciones '
         '«+18» ni equipos o RRPP de 16 años; las edades mayores (+21, +25…) las comprueba el negocio en la puerta.',
         'Age (sections 1, 3 and 6): Klendar is only for over-18s, so there are no longer any “18+” businesses or '
         'publications, or teams or promoters aged 16; older ages (21+, 25+…) are checked by the business at the '
         'door.'),
        ('negocios', f,
         'Apartado 3 quaterdecies, «Preguntas al reservar»: las respuestas de salud solo las ven el propietario y el '
         'encargado y no salen en el CSV; para esas respuestas el Negocio es el responsable y Klendar su encargado del '
         'tratamiento, con el anexo «Encargo de tratamiento», que se acepta la primera vez que se añade una pregunta de '
         'salud. Apartado 7: los datos de los que Klendar es encargado. '
         'Se aplica desde que se publica.',
         'Section 3m, “Booking questions”: health answers are only seen by the owner and the manager and don\'t appear '
         'in the CSV; for those answers the Business is the controller and Klendar its processor, with the annex “Data '
         'processing agreement”, which is accepted the first time a health question is added. Section 7: the data for '
         'which Klendar is a processor. It applies from publication.'),
        ('normas', f,
         'Klendar es solo para mayores de 18: ya no hay «+18», el alcohol no se marca ni espera revisión y ya no hay '
         'edades de equipo.',
         'Klendar is only for over-18s: there is no longer any “18+”, alcohol is not marked and doesn\'t wait for review, '
         'and there are no longer team ages.'),
    ]
