# -*- coding: utf-8 -*-
"""Textos legales del 15-12-2026 (Iván: «textos OK» y «se publica ya todo, y se
enciende todo, si total, no hay nadie real usando la app ahora»).

Salen, tal cual, de `Klendar para Ivan\\3 Legal y abogado\\Revisión propia
(diciembre)\\`:
  · «Textos legales para aprobar (15-12).txt» (100 cambios: P-1…P-40, T-1…T-9,
    N-1…N-11, G-1…G-23, E-1…E-9, C-1…C-3; las bases de los sorteos van en la
    base de datos, migración 20261299802750 de la app; «Para entidades», en
    build_pages.py), con sus 3 recomendaciones aceptadas, y
  · «Textos de PUNTOS para aprobar (15-12).txt» (17 cambios: PT-1…PT-4,
    PG-1…PG-5, PP-1…PP-6, PN-1, PE-1), en la MISMA versión de los términos y de
    las condiciones para negocios.

Única diferencia con lo aprobado: las fechas. Todo entra en vigor el día que se
publica (no el 7-1-2027 que proponía el documento): no hay usuarios ni negocios
reales, solo probadores. Los términos se vuelven a aceptar desde ese día
(`app_config.terms` = la versión nueva, migración 20261299802700 de la app) y
las condiciones para negocios se aplican al publicarse (20261299802710).

NO entran (siguen esperando, anotado en el informe):
  · P-14 «Novedad» por notificación: el código manda las «Novedades» del admin a
    quien aceptó las comunicaciones comerciales (`profiles.marketing_consent`),
    sin distinguir el «sí» del correo del de las notificaciones, que es lo que
    pide el texto. No se manda ninguna «Novedad» hasta tenerlo.
  · P-35b, el pase de Google Wallet que deja de valer: el código aún no lo hace
    (A-123).

Como `legal_textos2.py`: frases exactas (si una no está, o está dos veces, para
y dice cuál), una línea en el historial de cada página y «Última actualización».
  · TEXTOS3_DESDE = None          → los textos de antes.
  · TEXTOS3_DESDE = 'AAAA-MM-DD'  → los textos nuevos.
"""
import re
import sys

from legal_ia import _aplica_lista, fecha, fechas

TEXTOS3_DESDE = '2026-12-15'

# La versión de los términos que se vuelve a aceptar (VERSION de build_legal.py, que lo comprueba) y la de las
# condiciones para negocios (fila nueva de VERSIONES_NEGOCIOS).
VERSION_TERMINOS = TEXTOS3_DESDE
VERSION_NEGOCIOS = TEXTOS3_DESDE
# Las versiones de los términos de antes (la cabecera nueva, T-1).
ANTERIORES = {'es': '29 de septiembre y 11 de diciembre de 2026', 'en': '29 September and 11 December 2026'}


def activo():
    return bool(TEXTOS3_DESDE)


# ════════════════════════════════════════════════════════════════════════════
# La cabecera (T-1; el resto, «En vigor desde el …», como la T7 del 11-12)
# ════════════════════════════════════════════════════════════════════════════
VIGOR_SLUGS = ('privacidad', 'terminos', 'cookies', 'aviso-legal', 'normas', 'eliminar-cuenta')


def vigor(slug, lang, cuando):
    if slug not in VIGOR_SLUGS:
        return ''
    if slug == 'terminos':
        if lang == 'es':
            return (f'<br>En vigor desde el {cuando}. Es la versión que pedimos aceptar desde esa fecha; lo que cambia '
                    f'respecto a las anteriores ({ANTERIORES["es"]}) lo tienes resumido en tu idioma al aceptarla, en la '
                    'app y en «Tu cuenta» de la web, y, entero, en el <a href="#historial">historial</a>, al final.')
        return (f'<br>In force since {cuando}. It\'s the version we ask you to accept from that date; what changes from the '
                f'previous ones ({ANTERIORES["en"]}) is summarised in your language when you accept it, in the app and in '
                '“Your account” on the website, and, in full, in the <a href="#historial">history</a>, at the end.')
    return f'<br>En vigor desde el {cuando}.' if lang == 'es' else f'<br>In force since {cuando}.'


# ════════════════════════════════════════════════════════════════════════════
# PRIVACIDAD · P-1…P-40 (sin P-14 ni P-35b) y PP-1…PP-6
# ════════════════════════════════════════════════════════════════════════════
SENSIBLE_ES = 'un centro sanitario, una ONG u otro marcado como sensible'
SENSIBLE_EN = 'a healthcare centre, an NGO or another place marked as sensitive'

PRIVACIDAD = {
    'es': [
        # P-1 a)
        ('si un negocio de tus favoritos ofrece regalo de cumpleaños y no lo apagas en Ajustes → Notificaciones, dártelo',
         'si un negocio de tus favoritos ofrece regalo de cumpleaños y lo has encendido (viene apagado: te lo preguntamos una '
         'vez, con tu primer favorito, o en Ajustes → Notificaciones), dártelo'),
        # P-1 b)
        ('<td>Ejecución del contrato (art. 6.1.b RGPD), que exige tener 18 años</td>',
         '<td>Ejecución del contrato (art. 6.1.b RGPD), que exige tener 18 años; el regalo de cumpleaños, consentimiento '
         '(art. 6.1.a), que retiras en Ajustes → Notificaciones; el correo que confirma que has eliminado la cuenta, interés '
         'legítimo (art. 6.1.f) en que sepas que lo has hecho tú; la constancia de que la eliminamos, obligación legal (art. '
         '6.1.c y 5.2 RGPD)</td>'),
        # P-1 c)
        ('<td>Mientras la cuenta esté activa. Si no la usas durante 24 meses',
         '<td>Si creas la cuenta con tu correo y no lo confirmas ni entras nunca, la borramos a los 7 días. Mientras la cuenta '
         'esté activa. Si no la usas durante 24 meses'),
        # P-1 d)
        ('los datos de facturación de los negocios (6 años) y las denuncias resueltas (2 años)</td>',
         'los datos de facturación de los negocios (6 años) y las denuncias resueltas (2 años). Al eliminar la cuenta te '
         'mandamos un correo de confirmación: para eso guardamos aparte tu correo, tu idioma y tu nombre mostrado, y los '
         'borramos en cuanto sale (como mucho, un día). También guardamos 2 años una constancia de que eliminaste la cuenta '
         '(su identificador interno y la fecha, sin tu nombre ni tu correo), para poder demostrar que la eliminamos.</td>'),
        # P-2 a)
        ('"ofertas cerca de ti" si activas esa opción;',
         '"ofertas cerca de ti" si activas esa opción; avisarte de lo que encaja con tus avisos «Avísame si…» de tipo «Donde '
         'esté», cerca de donde estés;'),
        # P-2 b)
        ('si ya la has permitido, también al aceptar algo que un negocio te da con «Dar en el momento», para comprobar que '
         'estás en el local (no te la pedimos para eso ni la guardamos);',
         'al aceptar algo que un negocio te da con «Dar en el momento»: si ya la has permitido, para comprobar que estás en el '
         'local; y, si lo que te da no tiene tope de personas, te la pedimos esa vez para poder aceptarlo (se mira una sola vez '
         'y no se guarda);'),
        # P-2 c)
        ('Solo se conserva la última ubicación conocida, redondeada a unos 500 metros y solo si tienes encendido «Ofertas '
         'cerca de ti», y se descarta a los 7 días. En la web, tu navegador la borra a las 6 horas',
         'Solo se conserva la última ubicación conocida, redondeada a unos 500 metros y solo si tienes encendido «Ofertas '
         'cerca de ti» o un aviso «Avísame si…» de tipo «Donde esté», y se descarta a los 7 días. Al pulsar «Dejar de '
         'compartir» se borra y esos avisos quedan en pausa hasta que vuelvas a compartir. En la web, tu navegador la borra a '
         'las 6 horas'),
        # P-3 a)
        ('<td>De 3 a 5 categorías que eliges', '<td>De 1 a 5 categorías que eliges'),
        # P-3 b)
        ('con tu ciudad, avisarte de lo mejor de hoy cuando abres Klendar a más de 50 km de ella.',
         'con tu ciudad, avisarte de lo mejor de hoy cuando abres Klendar a más de 50 km de ella y, si no nos das la '
         'ubicación, enseñarte Descubre en ella (lo cambias en «¿Dónde?»).'),
        # P-4 + PP-5
        ('si has canjeado algo en ese negocio con Klendar, con la etiqueta «Cliente verificado» (sin decir qué ni cuándo)'
         '</td>',
         'si has canjeado o usado algo en ese negocio con Klendar, con la etiqueta «Cliente verificado» (sin decir qué ni '
         'cuándo). En los sitios sensibles salen como «Persona usuaria», sin nombre, sin foto y sin la etiqueta, también para '
         'el negocio. En los sitios sensibles no hay tarjetas de sellos, bonos, puntos, cupones, regalos de cumpleaños ni '
         'mensajes del negocio: tenerlos diría que vas a ese sitio. Lo que ya tuvieras de antes sigue valiendo hasta que lo '
         'uses o caduque.</td>'),
        # P-5
        ('Se pide igual a todo el mundo, sin saber cómo te fue</td>',
         'Se pide igual a todo el mundo, sin saber cómo te fue. No te lo pedimos en los sitios sensibles.</td>'),
        # PP-3
        ('Si no lo apunta, se usa el precio de la oferta</td>',
         'Si no lo apunta, se usa el precio de la oferta. Si el negocio da puntos por lo que gastas, ese importe es lo que '
         'decide cuántos puntos te da (con un máximo de 300 € por visita).</td>'),
        # P-6 a)
        ('En la nota no escribas datos de salud: los alérgenos del producto los ves antes de encargar.',
         'En la nota no escribas datos de salud tuyos (alergias, intolerancias o enfermedades): los alérgenos del producto los '
         'ves antes de encargar. Sí puedes pedir el producto de una forma («sin gluten», «sin lactosa»): eso habla del '
         'producto, no de ti.'),
        # P-6 b)
        ('Si eliminas la cuenta, el encargo se queda en las cifras del negocio sin nadie detrás</td>',
         'Si eliminas la cuenta, los encargos por recoger se anulan y avisamos al negocio para que no los prepare; los demás '
         'se quedan en las cifras del negocio sin nadie detrás</td>'),
        # P-7 a)
        ('con tu nombre visible y tu foto de perfil.',
         'con tu nombre visible y tu foto de perfil (en un sitio sensible, sin ellos: como «Persona usuaria»).'),
        # P-7 b)
        ('Si alguien los ha denunciado, guardamos una copia como prueba mientras dure la denuncia y el plazo para reclamar'
         '</td>',
         'Si alguien los ha denunciado, guardamos una copia como prueba hasta 2 años desde que se cierra la denuncia</td>'),
        # P-8
        ('El contacto compartido, hasta 30 días después de la fecha del plan (después se borra de Klendar; el negocio conserva '
         'lo que haya apuntado por su cuenta).',
         'El contacto compartido, hasta 30 días después de la fecha del plan, o antes si le dices al negocio que ya no lo '
         'necesitas (le avisamos); después se borra de Klendar (el negocio conserva lo que haya apuntado por su cuenta). Si '
         'eliminas tu cuenta, avisamos a los negocios de tus peticiones abiertas o aceptadas para una fecha que aún no ha '
         'llegado de que la retiras.'),
        # P-9
        ('Las cifras pasadas del local quedan sin tus datos de contacto</td>',
         'Las cifras pasadas del local quedan sin tus datos de contacto; si eliminas tu cuenta, en ellas sale «RRPP '
         'eliminado», sin tu nombre ni tu foto, y avisamos al local de que lo has dejado</td>'),
        # P-10
        ('Si quitas a alguien de tus amigos, deja de ver tus planes al momento (no le avisamos)</td>',
         'Si quitas a alguien de tus amigos, deja de ver tus planes al momento (no le avisamos). Al eliminar tu cuenta se '
         'borran también los avisos con tu nombre que tus amigos tenían en su bandeja («X va a…», «X te ha invitado…»).</td>'),
        # P-11
        ('los códigos con hora y las fechas que añaden las series que sigues</td>',
         'los códigos con hora y las fechas que añaden las series que sigues. Si el plan es en un sitio sensible '
         f'({SENSIBLE_ES}), solo «Plan en Klendar» con el día y la hora, sin el título, el negocio, el lugar ni el enlace; si '
         'un sitio pasa a ser sensible después, se cambia la próxima vez que tu calendario lo consulte.</td>'),
        # PP-4 a)
        ('tus bonos, sellos y premios, cupones y regalos, cumpleaños,',
         'tus bonos, sellos y premios, puntos, cupones y regalos, cumpleaños,'),
        # P-12 a)
        ('ofertas cercanas, lo nuevo cerca que lleva una de tus palabras de «Avísame si…» (3 al día como mucho; en tus horas '
         'de silencio, uno solo al terminar)',
         'ofertas cercanas y lo nuevo cerca que lleva una de tus palabras de «Avísame si…» (entre los dos, 3 al día como '
         'mucho; en tus horas de silencio, uno solo al terminar)'),
        # P-12 b)
        ('(te toca, se pasó tu turno, la cola terminó, el local te quitó)',
         '(te toca, eres el siguiente, se pasó tu turno, la cola terminó o se cerró porque el local dejó de estar disponible, '
         'el local te quitó)'),
        # P-12 c)
        ('<strong>«¡Te toca!» llega aunque tengas horas de silencio</strong>: lo has pedido tú y solo tienes unos minutos '
         'para presentarte.',
         '<strong>«¡Te toca!» y «Eres el siguiente» llegan aunque tengas horas de silencio</strong>: lo has pedido tú y solo '
         'tienes unos minutos para presentarte. Los demás avisos de la cola esperan a que terminen.'),
        # PP-4 b)
        ('todos los avisos dicen solo «Tienes un aviso de Klendar».</td>',
         'todos los avisos dicen solo «Tienes un aviso de Klendar». Los avisos de que unos puntos o un premio están a punto '
         'de caducar te llegan siempre, aunque apagues el resto: son para que no pierdas lo que es tuyo.</td>'),
        # P-13
        (f'Si el plan es en un sitio sensible ({SENSIBLE_ES}), en el widget, la pantalla de bloqueo y el reloj sale solo «Tu '
         'plan», sin el título ni el negocio.',
         f'Si el plan es en un sitio sensible ({SENSIBLE_ES}), fuera de la app (el widget, la pantalla de bloqueo, el reloj, '
         'tu calendario y Google Wallet o Apple Wallet) sale solo «Tu plan» (en el calendario, «Plan en Klendar») con la '
         'hora, sin el título, el negocio ni el lugar.'),
        # P-15
        ('<td>Consentimiento; baja en un clic en cada correo</td>',
         '<td>Consentimiento; baja en un clic en cada correo (en el resumen de un negocio, de ese negocio o de todos), que se '
         'puede deshacer en el momento</td>'),
        # P-16
        ('<td>Consentimiento (notificaciones); se apaga en Ajustes → Notificaciones</td>',
         '<td>Consentimiento: viene apagado y te lo preguntamos una vez, sin nada marcado, cuando guardas tu primer favorito '
         '(o en Ajustes → Notificaciones); se apaga igual</td>'),
        # P-17 a)
        ('miembros del equipo (email y rol) y qué hace cada uno',
         'miembros del equipo (email y rol) y, si alguien sale del equipo (le quitan, se va o elimina su cuenta), quién, '
         'cuándo y por qué (para avisar a quien gestiona y no dar por bueno lo que escanee después; se borra a los 30 días), '
         'y qué hace cada uno'),
        # P-17 b) y c)
        ('facturar la cuota</td><td>Ejecución del contrato; obligación legal (facturación)</td>',
         'facturar la cuota; y, si organiza un sorteo, publicar en sus bases quién lo organiza: el nombre o la razón social, '
         'el NIF (entero, también si es de una persona física) y el correo o el teléfono de la ficha</td><td>Ejecución del '
         'contrato; obligación legal (la facturación y, en los sorteos, identificar al organizador, art. 20 de la LSSI)</td>'),
        # P-17 d)
        ('Si se traspasa el negocio, la nueva persona titular accede a sus datos, incluidos los de facturación.',
         'Si el negocio cambia de propietario, la nueva persona titular accede a sus datos, pero no al NIF de facturación de '
         'quien lo tenía (se borra al cambiar y se le pide el suyo) ni a los pagos de antes de serlo; las facturas de antes '
         'las conservamos el plazo legal.'),
        # P-19
        ('avisar a quien era su propietario de que ha cambiado;',
         'avisar a quien es su propietario de que alguien lo reclama (sin decirle quién) y, si lo aprobamos, de que ha '
         'cambiado;'),
        # P-20
        ('que no es un duplicado y que el nombre no coincide con una marca conocida ni lo ha marcado la moderación.',
         'que no es un duplicado, que el nombre no coincide con una marca conocida ni lo ha marcado la moderación y, en las '
         'entidades, que el correo y la web son del mismo dominio oficial del ayuntamiento o del distrito.'),
        # P-21
        ('no ha pagado nada y no hay más equipo, la propiedad se traspasa <strong>sin que lo mire una persona</strong>; quien '
         'era propietario sigue en el equipo como encargado, se le avisa',
         'no ha pagado nada, no hay más equipo y han pasado 7 días desde que le avisamos de la reclamación sin que se oponga, '
         'la propiedad se traspasa <strong>sin que lo mire una persona</strong>; quien era propietario sigue en el equipo como '
         'encargado (salvo que la ficha la creara Klendar), se le avisa'),
        # P-22
        ('su nombre oficial, su CIF, su web oficial y la zona donde actúa',
         'su nombre oficial, su CIF, su web oficial (si la tiene) y la zona donde actúa'),
        # P-23
        ('<td>Hasta 2 años desde que se cierra la denuncia. El resumen de la conexión se borra en 24 horas</td>',
         '<td>Hasta 2 años desde que se cierra la denuncia. El resumen de la conexión se borra en 24 horas. Si retiramos el '
         'contenido, lo guardamos oculto (nadie más lo ve) 6 meses, el plazo para pedir que lo revisemos, y luego lo borramos; '
         'si lo pides, hasta que decidamos. Si lo volvemos a publicar, vuelve a verse como estaba</td>'),
        # P-26 a)
        ('dispositivos de confianza para entrar con huella o Face ID,',
         'dispositivos de confianza para entrar con huella o Face ID (un código por dispositivo y su nombre, «iOS» o '
         '«Android»; los ves y los quitas en Ajustes → Dispositivos con huella, y «Cerrar sesión en todos los dispositivos» '
         'los quita),'),
        # P-26 b)
        ('dispositivos 90 días sin uso;', 'dispositivos 90 días sin uso (como mucho 10 por cuenta);'),
        # P-27
        ('buscar —sin el texto que buscas—), modelo y sistema del dispositivo</td>',
         'buscar —sin el texto que buscas—, dar de alta un negocio y publicar), con el identificador público de la oferta, el '
         'negocio, la colección o la guía (el de la dirección de su página), salvo en los sitios sensibles '
         f'({SENSIBLE_ES}), que van sin él; modelo y sistema del dispositivo</td>'),
        # P-28
        ('<td>El mensaje, hasta 1 año después de cerrarlo;',
         '<td>El mensaje, hasta 1 año después de cerrarlo (si en 12 meses no hay ningún movimiento, se cierra solo);'),
        # P-29
        ('<td>Lo borramos un año después de revisarlo</td>',
         '<td>Lo borramos un año después de revisarlo (o, si nadie lo ha revisado, un año después de enviarlo)</td>'),
        # P-30
        ('en iPhone el número del código se oculta mientras el móvil está bloqueado si así lo tienes configurado.</p>',
         'en iPhone el número del código se oculta mientras el móvil está bloqueado si así lo tienes configurado. Si en '
         'Ajustes → Notificaciones tienes «Ocultar detalles en la pantalla de bloqueo», el código de la pantalla de bloqueo '
         'dice solo «Tu plan», sin la publicación ni el negocio.</p>'),
        # P-31 a)
        ('informar de eventos públicos que el propio artista anuncia)',
         'informar de eventos públicos en los que actúa, anunciados por el propio artista o por el local donde actúa)'),
        # P-31 b)
        ('aunque un negocio vuelva a escribir el nombre (queda oculta).</p>',
         'aunque un negocio vuelva a escribir el nombre (queda oculta). La primera vez que un negocio pone en un evento a un '
         'artista que ya tiene seguidores, lo revisamos antes de avisar a nadie. La página de un artista sin próximas fechas '
         'no sale en los buscadores, y cualquiera puede denunciarla con «Denunciar esta página».</p>'),
        # P-32
        ('Antes de enviar un texto quitamos los correos, teléfonos, enlaces y @usuarios que veamos. Procura no escribir datos '
         'de otras personas.',
         'Antes de enviar un texto quitamos los correos, teléfonos, enlaces y @usuarios que veamos, salvo en el moderador y en '
         'la traducción, que reciben el texto tal cual (el moderador, para ver si incumple las Normas; la traducción, para '
         'traducirlo entero). Procura no escribir datos de otras personas.'),
        # P-33
        ('un nombre propio escrito en la denuncia sí puede ir.',
         'un nombre propio escrito en la denuncia sí puede ir. Si lo denunciado es de un sitio sanitario u otro sitio '
         'sensible, los comentarios de quien denuncia no se envían.'),
        # P-34
        ('Compara lo que pone, no si el documento es auténtico</td>',
         'Compara lo que pone (el nombre completo y el NIF; si no nos dices el NIF, el resultado es «hay dudas»), no si el '
         'documento es auténtico</td>'),
        # P-35
        ('y el código o el QR de la entrada) como responsables independientes, con sus propias condiciones.',
         'y el código o el QR de la entrada; en un sitio sensible, solo «Tu plan», la fecha y el código o el QR) como '
         'responsables independientes, con sus propias condiciones. Un pase que ya tienes en tu monedero no cambia si el '
         'sitio pasa a ser sensible después: puedes quitarlo de tu monedero cuando quieras.'),
        # P-36 + PP-2
        ('y cuando publicas una reseña, y estadísticas agregadas.',
         'y cuando publicas una reseña (en un sitio sensible, la reseña sale como «Persona usuaria», sin tu nombre ni tu '
         'foto), y estadísticas agregadas. Si el negocio tiene programa de puntos, al validar ve también cuántos puntos tienes '
         'allí y cuántos suma ese canje; si pasas de su tope del día, tu nombre para aprobar esos puntos; y, para poder '
         'corregir errores, a quién ha dado o quitado puntos y cuántos (sus empleados, solo los de las últimas 48 horas).'),
        # P-37
        ('a Gmail, a Drive ni a ningún otro dato de Google.</p>',
         'a Gmail, a Drive ni a ningún otro dato de Google. La foto de perfil de Google la copiamos a nuestros servidores al '
         'crear la cuenta, para que quien vea tu reseña no se conecte a Google; mientras se copia no se muestra. Si la cambias '
         'en Google, en Klendar no cambia sola: la cambias en Cuenta. Se borra con tu cuenta.</p>'),
        # P-38
        ('Si entraste con Google o Apple y no terminas el registro, borramos lo que se creó como mucho en 24 horas.',
         'Si empiezas a crear la cuenta (con tu correo, Google, Apple o un código) y no terminas el registro (no das tu fecha '
         'de nacimiento), borramos lo que se creó como mucho en 24 horas. En «Un último paso» también puedes eliminarla al '
         'momento.'),
        # P-39 + PP-6
        ('que caduca en 24 horas (como los de tus fotos).',
         'que caduca en 24 horas (como los de tus fotos). El archivo trae todo lo que guardamos de ti (también las veces que '
         'un negocio leyó tu QR de cliente, tus avisos sobre respuestas de la IA, los correos que te hemos mandado, los '
         'widgets y actividades en directo de tus dispositivos —de su identificador, solo el final—, las sanciones a tu '
         'cuenta, tus puntos y los ajustes de tus avisos de puntos y lo tuyo que la moderación tiene retenido, con un enlace '
         'de 24 horas) y, al principio, una explicación de cada apartado en tu idioma. También puedes descargarlo desde la '
         'pantalla «Hemos actualizado los términos», antes de decidir.'),
        # P-40
        ('Las copias solo se usan para recuperar el servicio si algo falla.</p>',
         'Las copias solo se usan para recuperar el servicio si algo falla. Si alguna vez hay que recuperar una, antes de '
         'volver a abrir el servicio borramos otra vez las cuentas y los negocios que se habían eliminado después de hacerla: '
         'para eso guardamos, durante 63 días, solo el identificador interno y la fecha de cada cuenta o negocio eliminado. La '
         'copia semanal más antigua nunca tiene más de 63 días.</p>'),
    ],
    'en': [
        ('if one of your favourite businesses offers a birthday gift and you don\'t turn it off in Settings → Notifications, '
         'give it to you',
         'if one of your favourite businesses offers a birthday gift and you\'ve turned it on (it starts off: we ask you once, '
         'with your first favourite, or in Settings → Notifications), give it to you'),
        ('<td>Performance of a contract (art. 6(1)(b) GDPR), which requires being 18</td>',
         '<td>Performance of a contract (art. 6(1)(b) GDPR), which requires being 18; the birthday gift, consent (art. '
         '6(1)(a)), which you withdraw in Settings → Notifications; the email confirming that you\'ve deleted your account, '
         'legitimate interest (art. 6(1)(f)) in you knowing that it was you who did it; the record that we deleted it, legal '
         'obligation (arts. 6(1)(c) and 5(2) GDPR)</td>'),
        ('<td>While the account is active. If you don\'t use it for 24 months',
         '<td>If you create the account with your email and never confirm it or log in, we delete it after 7 days. While the '
         'account is active. If you don\'t use it for 24 months'),
        ('Businesses\' invoicing data (6 years) and resolved reports (2 years) are kept, no longer linked to you</td>',
         'Businesses\' invoicing data (6 years) and resolved reports (2 years) are kept, no longer linked to you. When you '
         'delete your account we send you a confirmation email: for that we keep your email, your language and your display '
         'name separately, and delete them as soon as it goes out (within a day at most). We also keep, for 2 years, a record '
         'that you deleted your account (its internal identifier and the date, without your name or your email), so we can '
         'prove that we deleted it.</td>'),
        ('"deals near you" if you enable it;',
         '"deals near you" if you enable it; tell you about what matches your “Tell me when…” alerts of the “Wherever I am” '
         'type, near where you are;'),
        ('if you\'ve already allowed it, also when accepting something a business gives you with “Give on the spot”, to check '
         'that you\'re at the venue (we don\'t ask for it for this or store it);',
         'when accepting something a business gives you with “Give on the spot”: if you\'ve already allowed it, to check that '
         'you\'re at the venue; and, if what it gives you has no limit on the number of people, we ask you for it that time so '
         'you can accept it (it\'s checked once and not stored);'),
        ('Only the last known location is stored, rounded to about 500 metres and only if you have “Offers near you” on, and '
         'it is discarded after 7 days. On the website, your browser deletes it after 6 hours',
         'Only the last known location is stored, rounded to about 500 metres and only if you have “Offers near you” on or a '
         '“Tell me when…” alert of the “Wherever I am” type, and it is discarded after 7 days. When you tap “Stop sharing” it '
         'is deleted and those alerts are paused until you share it again. On the website, your browser deletes it after 6 '
         'hours'),
        ('<td>3 to 5 categories you choose', '<td>1 to 5 categories you choose'),
        ('with your city, tell you about today\'s best when you open Klendar more than 50 km away from it.',
         'with your city, tell you about today\'s best when you open Klendar more than 50 km away from it and, if you don\'t '
         'give us your location, show you Discover there (you change it in “Where?”).'),
        ('if you have redeemed something at that business with Klendar, with the “Verified customer” label (without saying '
         'what or when)</td>',
         'if you have redeemed or used something at that business with Klendar, with the “Verified customer” label (without '
         'saying what or when). At sensitive places they are shown as “Anonymous user”, without a name, a photo or the label, '
         'also for the business. At sensitive places there are no stamp cards, passes, points, coupons, birthday gifts or '
         'messages from the business: having them would say that you go there. Whatever you already had before stays valid '
         'until you use it or it expires.</td>'),
        ('Everyone is asked the same way, without knowing how it went</td>',
         'Everyone is asked the same way, without knowing how it went. We don\'t ask you at sensitive places.</td>'),
        ('If it isn\'t entered, the offer\'s price is used</td>',
         'If it isn\'t entered, the offer\'s price is used. If the business gives points for what you spend, this amount is '
         'what decides how many points it gives you (up to €300 per visit).</td>'),
        ('Please don\'t put any health details in the note: you can see the product\'s allergens before you order.',
         'Please don\'t put any health details about yourself in the note (allergies, intolerances or illnesses): you can see '
         'the product\'s allergens before you order. You can ask for the product a certain way (“gluten-free”, '
         '“lactose-free”): that\'s about the product, not about you.'),
        ('If you delete your account, the pre-order stays in the business\'s figures with no one behind it</td>',
         'If you delete your account, pre-orders still to be collected are cancelled and we tell the business so it doesn\'t '
         'prepare them; the rest stay in the business\'s figures with no one behind them</td>'),
        ('with your name and profile photo visible.',
         'with your name and profile photo visible (at a sensitive place, without them: as “Anonymous user”).'),
        ('If someone has reported them, we keep a copy as evidence for as long as the report and the time to appeal last</td>',
         'If someone has reported them, we keep a copy as evidence for up to 2 years after the report is closed</td>'),
        ('Shared contact details, until 30 days after the date of the plan (then they\'re deleted from Klendar; the place keeps '
         'whatever it has noted down itself).',
         'Shared contact details, until 30 days after the date of the plan, or earlier if you tell the business you no longer '
         'need it (we let it know); then they\'re deleted from Klendar (the place keeps whatever it has noted down itself). If '
         'you delete your account, we tell the businesses of your open requests, or accepted ones for a date that hasn\'t come '
         'yet, that you\'re withdrawing them.'),
        ('The venue\'s past figures stay, without your contact details</td>',
         'The venue\'s past figures stay, without your contact details; if you delete your account, they show “Deleted '
         'promoter”, without your name or photo, and we tell the venue that you\'ve left</td>'),
        ('If you remove someone from your friends, they stop seeing your plans straight away (we don\'t tell them)</td>',
         'If you remove someone from your friends, they stop seeing your plans straight away (we don\'t tell them). When you '
         'delete your account, the notices with your name that your friends had in their inbox (“X is going to…”, “X has '
         'invited you…”) are also deleted.</td>'),
        ('codes with a time and the dates added by the series you follow</td>',
         'codes with a time and the dates added by the series you follow. If the plan is at a sensitive place '
         f'({SENSIBLE_EN}), only “Plan on Klendar” with the day and time, without the title, the business, the place or the '
         'link; if a place becomes sensitive later, it changes the next time your calendar checks it.</td>'),
        ('your passes, stamps and rewards, coupons and gifts, birthday,',
         'your passes, stamps and rewards, points, coupons and gifts, birthday,'),
        ('nearby offers, new things nearby that contain one of your “Tell me when…” keywords (at most 3 a day; during your '
         'quiet hours, a single one when they end)',
         'nearby offers and new things nearby that contain one of your “Tell me when…” keywords (between the two, at most 3 a '
         'day; during your quiet hours, a single one when they end)'),
        ('(it\'s your turn, you missed your turn, the queue has finished, the venue removed you)',
         '(it\'s your turn, you\'re next, you missed your turn, the queue has finished or was closed because the venue stopped '
         'being available, the venue removed you)'),
        ('<strong>“It\'s your turn!” arrives even during your quiet hours</strong>: you asked for it and you only have a few '
         'minutes to get there.',
         '<strong>“It\'s your turn!” and “You\'re next” arrive even during your quiet hours</strong>: you asked for it and you '
         'only have a few minutes to get there. The queue\'s other notifications wait until your quiet hours end.'),
        ('all notifications only say “You have a notification from Klendar”.</td>',
         'all notifications only say “You have a notification from Klendar”. Notifications that some points or a reward are '
         'about to expire always reach you, even if you turn off the rest: they\'re so you don\'t lose what\'s yours.</td>'),
        (f'If the plan is at a sensitive place ({SENSIBLE_EN}), the widget, the lock screen and the watch only show “Your '
         'plan”, without the title or the business.',
         f'If the plan is at a sensitive place ({SENSIBLE_EN}), outside the app (the widget, the lock screen, the watch, your '
         'calendar and Google Wallet or Apple Wallet) only “Your plan” is shown (in the calendar, “Plan on Klendar”) with the '
         'time, without the title, the business or the place.'),
        ('<td>Consent; one-click unsubscribe in every email</td>',
         '<td>Consent; one-click unsubscribe in every email (in a business\'s summary, from that business or from all of '
         'them), which can be undone on the spot</td>'),
        ('<td>Consent (notifications); turn it off in Settings → Notifications</td>',
         '<td>Consent: it starts off and we ask you once, with nothing ticked, when you save your first favourite (or in '
         'Settings → Notifications); you turn it off the same way</td>'),
        ('team members (email and role) and what each of them does',
         'team members (email and role) and, if someone leaves the team (they\'re removed, they leave or they delete their '
         'account), who, when and why (to tell whoever manages it and not accept what they scan afterwards; deleted after 30 '
         'days), and what each of them does'),
        ('invoice the subscription</td><td>Performance of a contract; legal obligation (invoicing)</td>',
         'invoice the subscription; and, if it runs a giveaway, publish in its rules who is running it: the name or company '
         'name, the tax ID (in full, also if it belongs to an individual) and the email or phone number on its page</td><td>'
         'Performance of a contract; legal obligation (invoicing and, in giveaways, identifying the organiser, art. 20 of the '
         'LSSI)</td>'),
        ('If the business is handed over, the new holder gets access to its data, including billing data.',
         'If the business changes owner, the new holder gets access to its data, but not to the previous holder\'s billing tax '
         'ID (it\'s deleted when it changes and the new holder is asked for theirs) or to the payments made before they became '
         'owner; we keep earlier invoices for the statutory period.'),
        ('tell whoever was its owner that it has changed;',
         'tell whoever is its owner that someone is claiming it (without saying who) and, if we approve it, that it has '
         'changed;'),
        ('that it isn\'t a duplicate and that the name doesn\'t match a known brand or carry a moderation flag.',
         'that it isn\'t a duplicate, that the name doesn\'t match a known brand or carry a moderation flag and, for '
         'organisations, that the email and the website are on the same official domain of the council or the district.'),
        ('hasn\'t paid anything and there is no other team, ownership is handed over <strong>without a person looking at it'
         '</strong>; the previous owner stays on the team as a manager, is told',
         'hasn\'t paid anything, there is no other team and 7 days have passed since we told them about the claim without '
         'them objecting, ownership is handed over <strong>without a person looking at it</strong>; the previous owner stays '
         'on the team as a manager (unless the page was created by Klendar), is told'),
        ('its tax ID (CIF), its official website and the area where it operates',
         'its tax ID (CIF), its official website (if it has one) and the area where it operates'),
        ('<td>Up to 2 years after the report is closed. The connection digest is deleted within 24 hours</td>',
         '<td>Up to 2 years after the report is closed. The connection digest is deleted within 24 hours. If we take the '
         'content down, we keep it hidden (nobody else sees it) for 6 months, the time to ask us to review it, and then delete '
         'it; if you ask, until we decide. If we publish it again, it\'s shown again as it was</td>'),
        ('trusted devices for fingerprint or Face ID login,',
         'trusted devices for fingerprint or Face ID login (a code per device and its name, “iOS” or “Android”; you see and '
         'remove them in Settings → Devices with fingerprint login, and “Log out of all devices” removes them),'),
        ('devices 90 days unused;', 'devices 90 days unused (at most 10 per account);'),
        ('searching —without what you type—), device model and OS</td>',
         'searching —without what you type—, registering a business and publishing), with the public identifier of the deal, '
         'business, collection or guide (the one in its page\'s address), except at sensitive places '
         f'({SENSIBLE_EN}), which go without it; device model and OS</td>'),
        ('<td>The message, up to 1 year after we close it;',
         '<td>The message, up to 1 year after we close it (if there\'s no activity for 12 months, it closes by itself);'),
        ('<td>We delete it one year after reviewing it</td>',
         '<td>We delete it one year after reviewing it (or, if nobody has reviewed it, one year after it was sent)</td>'),
        ('on iPhone the code number is hidden while the phone is locked if you\'ve set it up that way.</p>',
         'on iPhone the code number is hidden while the phone is locked if you\'ve set it up that way. If you have “Hide '
         'details on the lock screen” on in Settings → Notifications, the code on the lock screen only says “Your plan”, '
         'without the publication or the business.</p>'),
        ('informing about public events the artist announces)',
         'informing about public events in which they perform, announced by the artist or by the venue where they '
         'perform)'),
        ('even if a business types the name again (it stays hidden).</p>',
         'even if a business types the name again (it stays hidden). The first time a business adds an artist who already has '
         'followers to an event, we review it before notifying anyone. The page of an artist with no upcoming dates doesn\'t '
         'appear in search engines, and anyone can report it with “Report this page”.</p>'),
        ('Before sending any text we remove the emails, phone numbers, links and @usernames we spot. Try not to write other '
         'people\'s details.',
         'Before sending any text we remove the emails, phone numbers, links and @usernames we spot, except for the moderator '
         'and translation, which receive the text as it is (the moderator, to see whether it breaks the Guidelines; '
         'translation, to translate all of it). Try not to write other people\'s details.'),
        ('a personal name written in the report may still go.',
         'a personal name written in the report may still go. If what was reported belongs to a healthcare place or another '
         'sensitive place, the reporter\'s comments aren\'t sent.'),
        ('It compares what it says, not whether the document is genuine</td>',
         'It compares what it says (the full name and the tax ID; if you don\'t give us the tax ID, the result is “doubtful”), '
         'not whether the document is genuine</td>'),
        ('and the code or the ticket\'s QR) as independent controllers, under their own terms.',
         'and the code or the ticket\'s QR; at a sensitive place, only “Your plan”, the date and the code or the QR) as '
         'independent controllers, under their own terms. A pass you already have in your wallet doesn\'t change if the place '
         'becomes sensitive later: you can remove it from your wallet whenever you want.'),
        ('and when you post a review, as well as aggregate statistics.',
         'and when you post a review (at a sensitive place, the review is shown as “Anonymous user”, without your name or '
         'photo), as well as aggregate statistics. If the business has a points programme, when validating it also sees how '
         'many points you have there and how many that redemption adds; if you go over its daily limit, your name to approve '
         'those points; and, so it can correct mistakes, who it has given points to or taken them from and how many (its staff, '
         'only those from the last 48 hours).'),
        ('Gmail, Drive or any other Google data.</p>',
         'Gmail, Drive or any other Google data. We copy your Google profile picture to our servers when the account is '
         'created, so that people who see your review don\'t connect to Google; while it\'s being copied it isn\'t shown. If '
         'you change it in Google, it doesn\'t change by itself in Klendar: you change it in Account. It\'s deleted with your '
         'account.</p>'),
        ('If you signed in with Google or Apple and don\'t finish signing up, we delete what was created within 24 hours at '
         'most.',
         'If you start creating the account (with your email, Google, Apple or a code) and don\'t finish signing up (you '
         'don\'t give your date of birth), we delete what was created within 24 hours at most. In “One last step” you can also '
         'delete it straight away.'),
        ('which expires in 24 hours (like those for your photos).',
         'which expires in 24 hours (like those for your photos). The file contains everything we keep about you (including '
         'the times a business read your customer QR code, your reports about AI answers, the emails we\'ve sent you, the '
         'widgets and live activities on your devices —only the end of their identifier—, the sanctions on your account, your '
         'points and your points notification settings and whatever of yours moderation is holding, with a 24-hour link) and, '
         'at the start, an explanation of each section in your language. You can also download it from the “We\'ve updated '
         'our terms and privacy policy” screen, before deciding.'),
        ('Backups are only used to restore the service if something fails.</p>',
         'Backups are only used to restore the service if something fails. If a backup ever has to be restored, before '
         'reopening the service we delete again the accounts and businesses that had been deleted after it was made: for that '
         'we keep, for 63 days, only the internal identifier and the date of each deleted account or business. The oldest '
         'weekly backup is never more than 63 days old.</p>'),
    ],
}

# Filas nuevas: PP-1 (debajo de «Favoritos, reseñas, canjes y sellos»), P-18 (debajo de «Cuenta de negocio») y P-24 y
# P-25 (debajo de «Denuncias de contenido»).
PP1 = {
    'es': ('<tr><td>Programa de puntos</td>'
           '<td>Tus puntos en cada negocio: cuántos, de qué canje, visita, encargo o reserva salen, cuándo caducan, los premios '
           'que canjeas y sus códigos. Si el negocio da puntos por gasto, el importe en que se basan (el precio de la oferta o '
           'el importe del ticket que apunta el negocio). Si alguien del equipo te los da o te los quita, quién fue y, al '
           'quitar, el motivo</td>'
           '<td>Llevar la cuenta de tus puntos y tus premios, avisarte antes de que caduquen o si cambia el programa, y que el '
           'negocio pueda validar, aprobar lo pendiente y corregir errores</td>'
           '<td>Ejecución del contrato (art. 6.1.b RGPD): es una función que tú eliges usar en ese negocio</td>'
           '<td>Mientras tengas la cuenta. Los movimientos caducados o gastados se guardan con el resto de tus canjes. Si '
           'eliminas la cuenta, se borran. En los sitios sensibles no hay puntos</td></tr>'),
    'en': ('<tr><td>Points programme</td>'
           '<td>Your points at each business: how many, which redemption, visit, pre-order or booking they come from, when '
           'they expire, the rewards you redeem and their codes. If the business gives points for spending, the amount they\'re '
           'based on (the offer\'s price or the receipt total the business enters). If someone on the team gives them to you '
           'or takes them away, who it was and, when taking them away, the reason</td>'
           '<td>Keeping count of your points and rewards, letting you know before they expire or if the programme changes, and '
           'letting the business validate, approve what\'s pending and correct mistakes</td>'
           '<td>Performance of the contract (art. 6(1)(b) GDPR): it\'s a feature you choose to use at that business</td>'
           '<td>While you have the account. Expired or spent movements are kept with the rest of your redemptions. If you '
           'delete your account, they\'re deleted. There are no points at sensitive places</td></tr>'),
}
P18 = {
    'es': ('<tr><td>Prueba gratis (una por negocio)</td>'
           '<td>Una huella del NIF (no el NIF) y la dirección normalizada del local, con el negocio y la fecha</td>'
           '<td>Que la prueba gratis sea una por negocio</td>'
           '<td>Interés legítimo (art. 6.1.f RGPD) en evitar el uso repetido de la prueba</td>'
           '<td>2 años desde la verificación</td></tr>'),
    'en': ('<tr><td>Free trial (one per business)</td>'
           '<td>A fingerprint of the tax ID (not the tax ID) and the venue\'s standardised address, with the business and the '
           'date</td>'
           '<td>Making sure the free trial is one per business</td>'
           '<td>Legitimate interest (art. 6(1)(f) GDPR) in preventing repeated use of the trial</td>'
           '<td>2 years from verification</td></tr>'),
}
P24_25 = {
    'es': ('<tr><td>Sanciones a tu cuenta</td>'
           '<td>El tipo (aviso, suspensión con fecha, «sin denuncias» con fecha o cierre), el motivo y, si la hay, la nota que '
           'te mandamos, el apartado de los Términos o de las Normas que se incumple, cuándo empieza y termina, si se quitó o '
           'se anuló por error y quién de Klendar la decidió. También los avisos por denuncias claramente infundadas</td>'
           '<td>Aplicar las Normas y los Términos (apartado 5 bis): saber qué toca si se repite, decirte el motivo y hasta '
           'cuándo, y que puedas pedir que lo revise una persona</td>'
           '<td>Ejecución del contrato (art. 6.1.b RGPD) y obligación legal de motivar y permitir la revisión (art. 6.1.c RGPD; '
           'Reglamento (UE) 2022/2065, arts. 17 y 20)</td>'
           '<td>Avisos, suspensiones y «sin denuncias»: 12 meses desde que terminan, se quitan o se anulan. Un cierre: mientras '
           'dure y 2 años desde que se quite. Están en «Descargar mis datos»</td></tr>\n'
           '<tr><td>Si eliminas la cuenta con una sanción en vigor</td>'
           '<td>Si eliminas tu cuenta con una suspensión, un cierre, «sin denuncias» o un bloqueo por «No vino» en vigor: un '
           'código calculado a partir de tu correo (y de tu teléfono de acceso, si lo tienes) que no permite saber cuál es, con '
           'el tipo y la fecha de fin. No guardamos el correo ni ningún otro dato, y no queda unido a ninguna cuenta</td>'
           '<td>Que una sanción no se esquive eliminando la cuenta y creando otra con el mismo correo: si vuelves con él, la '
           'sanción sigue hasta la misma fecha y te lo decimos</td>'
           '<td>Interés legítimo en proteger a las personas y negocios de Klendar (art. 6.1.f RGPD). Es lo mínimo: solo un '
           'código, solo mientras dure la sanción</td>'
           '<td>Hasta el día en que terminaba la sanción (un cierre, 2 años como mucho). Se borra antes si vuelves y se '
           'aplica</td></tr>'),
    'en': ('<tr><td>Sanctions on your account</td>'
           '<td>The type (warning, suspension with a date, “no reports” with a date, or closure), the reason and, if there is '
           'one, the note we sent you, the section of the Terms or the Guidelines that was breached, when it starts and ends, '
           'whether it was lifted or cancelled as a mistake and who at Klendar decided it. Also warnings for clearly unfounded '
           'reports</td>'
           '<td>Applying the Guidelines and the Terms (section 5a): knowing what applies if it happens again, telling you the '
           'reason and until when, and letting you ask for a person to review it</td>'
           '<td>Performance of the contract (art. 6(1)(b) GDPR) and legal obligation to give reasons and allow a review (art. '
           '6(1)(c) GDPR; Regulation (EU) 2022/2065, arts. 17 and 20)</td>'
           '<td>Warnings, suspensions and “no reports”: 12 months after they end, are lifted or are cancelled. A closure: while '
           'it lasts and 2 years after it is lifted. They\'re in “Download my data”</td></tr>\n'
           '<tr><td>If you delete your account with a sanction in force</td>'
           '<td>If you delete your account with a suspension, a closure, “no reports” or a no-show block in force: a code '
           'calculated from your email (and from your login phone number, if you have one) that doesn\'t allow anyone to tell '
           'what it is, with the type and the end date. We don\'t keep the email or any other data, and it isn\'t linked to any '
           'account</td>'
           '<td>Making sure a sanction can\'t be dodged by deleting the account and creating another with the same email: if '
           'you come back with it, the sanction continues until the same date and we tell you</td>'
           '<td>Legitimate interest in protecting Klendar\'s people and businesses (art. 6(1)(f) GDPR). It\'s the minimum: only '
           'a code, only while the sanction lasts</td>'
           '<td>Until the day the sanction would have ended (a closure, 2 years at most). It\'s deleted earlier if you come '
           'back and it\'s applied</td></tr>'),
}
_FILA = {
    'favoritos': {'es': re.compile(r'<tr><td>Favoritos, reseñas, canjes y sellos</td>.*?</tr>', re.S),
                  'en': re.compile(r'<tr><td>Favourites, reviews, redemptions and stamps</td>.*?</tr>', re.S)},
    'negocio': {'es': re.compile(r'<tr><td>Cuenta de negocio</td>.*?</tr>', re.S),
                'en': re.compile(r'<tr><td>Business account</td>.*?</tr>', re.S)},
    'denuncias': {'es': re.compile(r'<tr><td>Denuncias de contenido \(también sin cuenta\)</td>.*?</tr>', re.S),
                  'en': re.compile(r'<tr><td>Content reports \(also without an account\)</td>.*?</tr>', re.S)},
}


def _fila_debajo(D, lang, cual, nueva):
    t = D['privacidad']
    cuerpo = t[-1]
    filas = _FILA[cual][lang].findall(cuerpo)
    if len(filas) != 1:
        sys.exit(f'legal_textos3: privacidad ({lang}): la fila «{cual}» sale {len(filas)} veces')
    D['privacidad'] = t[:-1] + (cuerpo.replace(filas[0], filas[0] + '\n' + nueva, 1),)


# ════════════════════════════════════════════════════════════════════════════
# TÉRMINOS · T-1 (cabecera, arriba) … T-9 y PT-1…PT-3
# ════════════════════════════════════════════════════════════════════════════
PT1_ES = (
    '<h2>3 decies. Puntos de los negocios</h2>\n'
    '<p>Algunos negocios dan puntos por lo que gastas, por cada visita o por cada reserva a la que vas; cada negocio decide '
    'cómo y cuántos, si caducan y qué premios da. Los puntos:</p>\n<ul>\n'
    '  <li>no son dinero ni tienen valor en efectivo: no se pueden cambiar por dinero, ni comprar, ni vender;</li>\n'
    '  <li>son personales: no se pueden pasar a otra persona ni a otra cuenta, y solo valen en el negocio que los dio;</li>\n'
    '  <li>los da el negocio, que es quien entrega el premio y responde de él; Klendar solo lleva la cuenta;</li>\n'
    '  <li>pueden caducar si el negocio lo ha decidido; te avisamos 14 días antes, también si has apagado los demás '
    'avisos;</li>\n'
    '  <li>si el negocio deja de darlos o cambia cómo se ganan, tienes 3 meses para usarlos; si deja Klendar, siguen con su '
    'plazo hasta su último día, y te avisamos para que los uses mientras puedas;</li>\n'
    '  <li>si el negocio deshace el canje o baja el importe del ticket, quitamos los puntos que te dio; si ya los habías '
    'gastado en un premio que aún no has usado, ese premio se anula (te avisamos) y los puntos que sobren vuelven a tu saldo. '
    'El saldo nunca baja de cero;</li>\n'
    '  <li>si te dan puntos con «Dar en el momento» o con el QR del local, quien te los dio o un responsable del negocio '
    'puede deshacerlo en los 10 minutos siguientes, una sola vez;</li>\n'
    '  <li>el propietario o un encargado del negocio puede quitarte puntos a mano, diciendo el motivo; te avisamos con el '
    'número de puntos y el motivo, y lo ves en tu historial de puntos;</li>\n'
    '  <li>lo que pasa del tope del día del negocio queda pendiente hasta que lo apruebe o lo rechace; si no contesta en 14 '
    'días, se aprueba solo. Mientras está pendiente no caduca;</li>\n'
    '  <li>con un bloqueo por «No vino» conservas tus puntos, pero no puedes canjear premios hasta que acabe;</li>\n'
    '  <li>se pierden si eliminas tu cuenta (te avisamos antes).</li>\n'
    '</ul>\n'
    '<p>Los sitios sensibles (centros sanitarios, entidades sin ánimo de lucro y los que Klendar marque) no tienen puntos. Si '
    'usas trucos para sumar puntos (cuentas duplicadas, canjes falsos…), podemos quitarlos y suspender la cuenta, como con los '
    'sellos.</p>\n\n')
PT1_EN = (
    '<h2>3i. Businesses\' points</h2>\n'
    '<p>Some businesses give points for what you spend, for each visit or for each booking you attend; each business decides '
    'how and how many, whether they expire and what rewards it gives. Points:</p>\n<ul>\n'
    '  <li>aren\'t money and have no cash value: they can\'t be exchanged for money, bought or sold;</li>\n'
    '  <li>are personal: they can\'t be passed to another person or another account, and are only valid at the business '
    'that gave them;</li>\n'
    '  <li>are given by the business, which hands over the reward and is responsible for it; Klendar only keeps count;</li>\n'
    '  <li>may expire if the business has decided so; we let you know 14 days before, also if you\'ve turned off other '
    'notifications;</li>\n'
    '  <li>if the business stops giving them or changes how they\'re earned, you have 3 months to use them; if it leaves '
    'Klendar, they keep their period until its last day, and we let you know so you can use them while you can;</li>\n'
    '  <li>if the business undoes the redemption or lowers the receipt total, we take away the points it gave you; if you '
    'had already spent them on a reward you haven\'t used yet, that reward is cancelled (we let you know) and any points left '
    'over go back to your balance. The balance never goes below zero;</li>\n'
    '  <li>if you\'re given points with “Give on the spot” or with the venue\'s QR code, whoever gave them or someone in '
    'charge at the business can undo it within the next 10 minutes, once only;</li>\n'
    '  <li>the business\'s owner or a manager can take points away by hand, giving the reason; we let you know the number of '
    'points and the reason, and you can see it in your points history;</li>\n'
    '  <li>whatever goes over the business\'s daily limit stays pending until it approves or rejects it; if it doesn\'t reply '
    'within 14 days, it\'s approved automatically. While it\'s pending it doesn\'t expire;</li>\n'
    '  <li>with a no-show block you keep your points, but you can\'t redeem rewards until it ends;</li>\n'
    '  <li>they\'re lost if you delete your account (we let you know first).</li>\n'
    '</ul>\n'
    '<p>Sensitive places (healthcare centres, non-profit organisations and those Klendar marks) don\'t have points. If you use '
    'tricks to collect points (duplicate accounts, fake redemptions…), we can remove them and suspend the account, as with '
    'stamps.</p>\n\n')

TERMINOS = {
    'es': [
        # T-2
        ('(lo fija cada negocio: unos minutos en una oferta; en un evento, hasta que termina) y solo dentro de la ventana de '
         'la oferta.',
         '(lo fija cada negocio: en una oferta, el que elija o, si no elige, hasta que acaba; en un evento con reserva, hasta '
         'que termina) y nunca después de que acabe la oferta.'),
        # T-3 + PT-2
        ('<li>Si un negocio deja de estar disponible en Klendar (por ejemplo, porque no ha pagado su plan o lo ha pausado por '
         'cierre), sus publicaciones dejan de verse, pero <strong>los códigos, reservas, bonos, sellos y premios que ya tienes '
         'siguen valiendo</strong> y el negocio debe atenderlos.</li>',
         '<li>Si un negocio deja de estar disponible en Klendar un tiempo (por ejemplo, porque no ha pagado su plan o lo ha '
         'pausado por cierre), sus publicaciones dejan de verse, pero <strong>los códigos, reservas, bonos, sellos, puntos y '
         'premios que ya tienes siguen valiendo</strong> y el negocio debe atenderlos. Si el negocio deja Klendar del todo, te '
         'avisamos con la fecha en cuanto lo sabemos: hasta ese día puedes usar en el local tus bonos, puntos, sellos y '
         'reservas; lo que era para después de esa fecha se anula y te lo decimos. Desde ese día ya no se pueden usar con '
         'Klendar; lo que te quede de un bono se lo puedes reclamar al negocio (apartado 3 bis). Si Klendar desactiva o '
         'suspende un negocio por incumplir las normas, se anulan tus reservas, códigos, encargos y premios de ese negocio (los '
         'sellos y los puntos se devuelven) y te avisamos.</li>'),
        # T-4
        ('<p>Algunos negocios venden bonos en su local (por ejemplo, «10 cafés por 12 €»).',
         '<p>Algunos negocios venden bonos en su local (por ejemplo, «10 cafés por 12 €»). En la ficha del negocio ves los '
         'bonos que vende.'),
        # T-5 a)
        ('(no siempre ni en todas partes: la web, la app de Android o la de iPhone), algunos negocios organizan sorteos en '
         'Klendar.',
         '(no siempre ni en todas partes: la web, la app de Android o la de iPhone), algunos negocios organizan sorteos en '
         'Klendar. Si se desactiva, los sorteos en los que ya participas se sortean igual y los sigues viendo.'),
        # T-5 b)
        ('Si ganas, tienes que aceptar el premio en la app dentro del plazo de las bases; si no, pasa al suplente.',
         'Si ganas, tienes que aceptar el premio en la app dentro del plazo de las bases; si no, pasa al suplente. Si borras '
         'tu cuenta antes de recibirlo, también pasa al suplente. Si el negocio deja Klendar, se pausa o lo suspendemos antes '
         'de sortear, el sorteo se cancela y te avisamos (si termina con el negocio bloqueado por un pago, esperamos hasta 7 '
         'días a que pague); si ya habías ganado, el premio se te sigue debiendo y te damos su contacto.'),
        # T-5 c)
        ('Hacer trampas (varias cuentas, cuentas falsas) anula la participación y puede suponer',
         'Hacer trampas (varias cuentas, cuentas falsas) anula la participación (te lo decimos) y puede suponer'),
        # T-6
        ('No escribas datos de salud en la nota: si los tiene, no se puede encargar.',
         'No escribas datos de salud tuyos en la nota (alergias, intolerancias o enfermedades): si los tiene, no se puede '
         'encargar. Sí puedes pedir el producto de una forma («sin gluten», «sin lactosa»).'),
        # T-7
        ('Si no vas y no la has anulado, cuenta como «No vino».',
         'Si no vas y no la has anulado, cuenta como «No vino», pero solo en los eventos que te guardan la plaza (no en los de '
         '«Por orden de llegada») y si el negocio validó a alguien en la puerta.'),
        # PT-1 (tras el 3 nonies)
        ('<h2>4. Reseñas y contenido de usuarios</h2>', PT1_ES + '<h2>4. Reseñas y contenido de usuarios</h2>'),
        # T-8 a)
        ('<li>Si se repite, o es más serio (avisos falsos de «Estaba cerrado», peticiones de grupo para molestar, varias '
         'cuentas en un sorteo): suspendemos la cuenta de 7 a 30 días. Te decimos el motivo y el día en que termina; ese día '
         'la cuenta vuelve a funcionar sola, y lo que tuvieras pausado por la suspensión (por ejemplo, tu negocio) vuelve a '
         'verse.</li>',
         '<li>Si se repite después de un aviso (por ejemplo, más avisos falsos de «Estaba cerrado», peticiones de grupo para '
         'molestar o varias cuentas en un sorteo): suspendemos la cuenta de 7 a 30 días. Te decimos el motivo y el día y la '
         'hora en que termina; ese día la cuenta vuelve a funcionar sola, y lo que tuvieras pausado por la suspensión (por '
         'ejemplo, tu negocio) vuelve a verse. Lo que ya tenías reservado sigue valiendo.</li>'),
        # T-8 b)
        ('<p>Antes de suspender por repetir, te avisamos. Quien presenta, una y otra vez, denuncias o avisos claramente '
         'infundados recibe primero un aviso y, si sigue, no puede enviar denuncias durante 7 a 30 días; las demás funciones '
         'siguen igual.</p>',
         '<p>Antes de suspender, o de dejar de tramitar tus denuncias, te habremos avisado en los 12 meses anteriores; sin '
         'aviso previo, solo si es contenido ilegal, fraude o acoso. Quien presenta, una y otra vez, denuncias o avisos '
         'claramente infundados recibe primero un aviso y, si sigue, durante 7 a 30 días no tramitamos las denuncias que envíe '
         'desde su cuenta; las demás funciones siguen igual, y lo ilegal y grave se puede seguir denunciando sin cuenta desde '
         'la web.</p>'),
        # T-8 c)
        ('<p>Siempre te decimos el motivo, por un aviso en la app y por correo, y puedes pedir que lo revise una persona, en '
         'un plazo de 6 meses, escribiendo a <a href="mailto:info@klendar.app">info@klendar.app</a>.</p>',
         '<p>Siempre te decimos el motivo y el apartado que se incumple, por un aviso en la app y por correo, y puedes pedir '
         'que lo revise una persona, en un plazo de 6 meses, escribiendo a <a href="mailto:info@klendar.app">info@klendar.app'
         '</a>. También puedes acudir a los tribunales. Si nos hemos equivocado, anulamos la sanción, te lo decimos y no '
         'cuenta para nada.</p>'),
        # T-9
        ('Si un cambio en estos términos es relevante, te avisaremos en la app con antelación razonable y te pediremos que '
         'los aceptes de nuevo; si no estás de acuerdo, puedes eliminar tu cuenta en cualquier momento.',
         'Si un cambio en estos términos es relevante, te avisaremos al menos 15 días antes de que entre en vigor, en la app, '
         'en la web y por correo, con un resumen de lo que cambia; desde ese día te pediremos que los aceptes para seguir '
         'usando Klendar (puedes aceptarlos antes). Si no estás de acuerdo, puedes descargar tus datos y eliminar tu cuenta en '
         'cualquier momento. Solo un cambio que nos exija la ley o que haga falta por seguridad puede aplicarse antes; '
         'entonces te diremos por qué.'),
    ],
    'en': [
        ('(each business sets it: a few minutes for an offer; for an event, until it ends) and only within the offer\'s time '
         'window.',
         '(each business sets it: for an offer, the one it chooses or, if it doesn\'t choose, until the offer ends; for an '
         'event with booking, until it ends) and never after the offer ends.'),
        ('<li>If a business stops being available on Klendar (for example, because it hasn\'t paid for its plan or has paused '
         'it while closed), its publications are hidden, but <strong>the codes, bookings, passes, stamps and rewards you '
         'already have remain valid</strong> and the business must honour them.</li>',
         '<li>If a business stops being available on Klendar for a while (for example, because it hasn\'t paid for its plan or '
         'has paused it while closed), its publications are hidden, but <strong>the codes, bookings, passes, stamps, points '
         'and rewards you already have remain valid</strong> and the business must honour them. If the business leaves '
         'Klendar altogether, we tell you the date as soon as we know it: until that day you can use your passes, points, '
         'stamps and bookings at the venue; anything that was for after that date is cancelled and we let you know. From that '
         'day they can no longer be used with Klendar; whatever you have left on a pass you can claim from the business '
         '(section 3a). If Klendar deactivates or suspends a business for breaking the rules, your bookings, codes, '
         'pre-orders and rewards from that business are cancelled (stamps and points are given back) and we let you '
         'know.</li>'),
        ('<p>Some businesses sell passes at their venue (for example, “10 coffees for €12”).',
         '<p>Some businesses sell passes at their venue (for example, “10 coffees for €12”). On the business\'s page you can '
         'see the passes it sells.'),
        ('(not always, and not necessarily everywhere: the website, the Android app or the iPhone app), some businesses run '
         'giveaways on Klendar.',
         '(not always, and not necessarily everywhere: the website, the Android app or the iPhone app), some businesses run '
         'giveaways on Klendar. If it\'s switched off, the giveaways you\'ve already entered are still drawn and you can still '
         'see them.'),
        ('If you win, you must accept the prize in the app within the time set in the rules; otherwise it goes to the '
         'reserve.',
         'If you win, you must accept the prize in the app within the time set in the rules; otherwise it goes to the reserve. '
         'If you delete your account before receiving it, it also goes to the reserve. If the business leaves Klendar, pauses '
         'or is suspended by us before the draw, the giveaway is cancelled and we let you know (if it ends while the business '
         'is blocked over a payment, we wait up to 7 days for it to pay); if you had already won, the prize is still owed to '
         'you and we give you its contact details.'),
        ('Cheating (several accounts, fake accounts) voids the entry and may lead',
         'Cheating (several accounts, fake accounts) voids the entry (we tell you) and may lead'),
        ('Don\'t put health details in the note: if it has any, you can\'t place the pre-order.',
         'Don\'t put health details about yourself in the note (allergies, intolerances or illnesses): if it has any, you '
         'can\'t place the pre-order. You can ask for the product a certain way (“gluten-free”, “lactose-free”).'),
        ('If you don\'t go and haven\'t cancelled it, it counts as a “no-show”.',
         'If you don\'t go and haven\'t cancelled it, it counts as a “no-show”, but only at events that hold your place (not '
         'at “First come, first served” ones) and if the business validated someone at the door.'),
        ('<h2>4. Reviews and user content</h2>', PT1_EN + '<h2>4. Reviews and user content</h2>'),
        ('<li>If it happens again, or it\'s more serious (false “It was closed” reports, group requests made to annoy, several '
         'accounts in a giveaway): we suspend the account for 7 to 30 days. We tell you the reason and the day it ends; on that '
         'day the account works again by itself, and whatever you had paused because of the suspension (for example, your '
         'business) is shown again.</li>',
         '<li>If it happens again after a warning (for example, more false “It was closed” reports, group requests made to '
         'annoy or several accounts in a giveaway): we suspend the account for 7 to 30 days. We tell you the reason and the '
         'day and time it ends; on that day the account works again by itself, and whatever you had paused because of the '
         'suspension (for example, your business) is shown again. Whatever you had already booked remains valid.</li>'),
        ('<p>Before suspending for repeat breaches, we warn you. Anyone who repeatedly files clearly unfounded reports or alerts '
         'first gets a warning and, if they carry on, can\'t send reports for 7 to 30 days; all other features stay the '
         'same.</p>',
         '<p>Before suspending you, or stopping processing your reports, we will have warned you in the previous 12 months; '
         'without a prior warning, only for illegal content, fraud or harassment. Anyone who repeatedly files clearly unfounded '
         'reports or alerts first gets a warning and, if they carry on, for 7 to 30 days we don\'t process the reports they '
         'send from their account; all other features stay the same, and illegal and serious content can still be reported '
         'without an account from the website.</p>'),
        ('<p>We always tell you the reason, through a notification in the app and by email, and you can ask for a person to '
         'review it, within 6 months, by writing to <a href="mailto:info@klendar.app">info@klendar.app</a>.</p>',
         '<p>We always tell you the reason and the section that was breached, through a notification in the app and by email, '
         'and you can ask for a person to review it, within 6 months, by writing to <a href="mailto:info@klendar.app">'
         'info@klendar.app</a>. You can also go to the courts. If we\'ve made a mistake, we cancel the sanction, we tell you '
         'and it doesn\'t count for anything.</p>'),
        ('If a change to these terms is material, we will notify you in the app with reasonable notice and ask you to accept '
         'them again; if you do not agree, you can delete your account at any time.',
         'If a change to these terms is material, we will notify you at least 15 days before it comes into force, in the app, '
         'on the website and by email, with a summary of what changes; from that day we will ask you to accept them to keep '
         'using Klendar (you can accept them earlier). If you do not agree, you can download your data and delete your account '
         'at any time. Only a change that the law requires of us or that is needed for security reasons may apply earlier; we '
         'will then tell you why.'),
    ],
}

# ════════════════════════════════════════════════════════════════════════════
# NORMAS · N-1…N-11 y PN-1
# ════════════════════════════════════════════════════════════════════════════
NORMAS = {
    'es': [
        # N-1 + N-2
        ('Se puede editar cuando se quiera. Quien trabaja en un negocio no puede reseñarlo.</li>',
         'Se puede editar o borrar cuando se quiera, desde la ficha del sitio o desde Cuenta → «Tus reseñas» (en la web, «Tu '
         'cuenta» → «Tus reseñas»), donde están todas con su estado. Una reseña retirada por incumplir estas normas no se '
         'puede borrar ni cambiar: se borra sola al acabar su plazo. Quien trabaja en un negocio no puede reseñarlo; si ya '
         'tenía una reseña y entra en su equipo, no se ve ni cuenta en la nota mientras siga en él (la puede borrar).</li>\n'
         '  <li>En los sitios sensibles (centros sanitarios, entidades sin ánimo de lucro y los que Klendar marque, porque ir a '
         'ellos podría decir algo de tu salud, tu religión o tus ideas) la reseña sale como «Persona usuaria», sin tu nombre '
         'ni tu foto de perfil y sin la etiqueta «Cliente verificado», también para el propio negocio. Solo tú la ves con tu '
         'nombre. Lo que escribas o enseñes en las fotos sí se publica: no pongas nada que te identifique. En esos sitios no '
         'te pedimos reseña al día siguiente («¿Qué tal?»).</li>'),
        # N-3
        ('puede responderla o denunciarla si incumple estas normas.</li>',
         'puede responderla o denunciarla si incumple estas normas. Si quien la escribió la cambia, avisamos al negocio y, si '
         'ya la había respondido, junto a la respuesta se indica que era a una versión anterior.</li>'),
        # N-4
        ('<li>Antes de publicarse pasan por la moderación automática (más abajo), y se retiran las que incumplen estas '
         'normas.</li>',
         '<li>Antes de publicarse pasan por la moderación automática (más abajo), y se retiran las que incumplen estas '
         'normas.</li>\n'
         '  <li>Para frenar las reseñas falsas, cada persona puede escribir como mucho 10 reseñas nuevas al día, y la de una '
         'cuenta con menos de 7 días se publica cuando la cuenta cumple 7 días (antes, si usa Klendar en ese negocio). '
         'Mientras tanto solo la ve quien la escribe y no cuenta en la nota. La nota de un negocio es la media de todas sus '
         'reseñas publicadas, con «Cliente verificado» o sin ella.</li>'),
        # N-5 + PN-1
        ('si quien la escribe tiene al menos un canje validado en ese negocio con Klendar (el código de una oferta o de un '
         'evento, un premio de una tarjeta de sellos o un regalo de cumpleaños) o ha aceptado algo que el negocio le dio con '
         '«Dar en el momento», que se hace escaneando en el local un QR que cambia cada 30 segundos.',
         'si quien la escribe ha usado Klendar en ese negocio de una forma que el propio negocio confirma en el local: un '
         'canje validado (el código de una oferta o de un evento), un premio de una tarjeta de sellos, un regalo (de '
         'cumpleaños o para habituales), un uso de un bono, un encargo recogido, algo que el negocio le dio con «Dar en el '
         'momento» (escaneando en el local un QR que cambia cada 30 segundos), unos puntos validados o un sello o unos puntos '
         'por escanear el QR del local. Lo que se anula (o unos puntos aún pendientes) no cuenta.'),
        ('En la ficha de cada negocio puedes ver solo las de clientes verificados.</li>',
         'En la ficha de cada negocio puedes ver solo las de clientes verificados. En los sitios sensibles no se muestra (ver '
         'arriba).</li>'),
        # N-6
        ('publicidad ni preguntas sobre otros negocios. El lenguaje ofensivo no se publica: hay que cambiarlo antes de '
         'enviarlo.</li>',
         'publicidad ni preguntas sobre otros negocios. El lenguaje ofensivo no se publica: hay que cambiarlo antes de '
         'enviarlo. En la ficha de un sitio de salud no escribas datos de salud, tuyos ni de nadie: la pregunta se ve en '
         'público.</li>'),
        # N-7
        ('pero no cierra ni oculta nada («Cómo moderamos», más abajo).</p>',
         'pero no cierra ni oculta nada («Cómo moderamos», más abajo). Puedes ver las denuncias que has hecho con tu cuenta y '
         'retirar una mientras la revisamos (en la app, Ajustes → Privacidad → Tus denuncias). Retirarla no cuenta en tu '
         'contra.</p>'),
        # N-8
        ('avisar, suspender temporalmente o dar de baja la cuenta o el negocio.</li>',
         'avisar, suspender temporalmente o cerrar la cuenta, o dar de baja el negocio.</li>'),
        # N-9 + N-10
        ('(y, si es un negocio, sus premios de sellos y regalos pendientes) y avisamos a cada persona sin mencionar la '
         'denuncia. Si suspendemos la cuenta del propietario de un negocio, el negocio queda en pausa, pero las reservas y los '
         'códigos que ya tiene la gente siguen valiendo.</li>',
         '(y, si es un negocio, sus encargos pendientes, sus listas de espera, sus premios de sellos y sus regalos '
         'pendientes; los sellos se devuelven) y avisamos a cada persona sin mencionar la denuncia. Si suspendemos la cuenta '
         'del propietario de un negocio, el negocio queda en pausa, pero las reservas y los códigos que ya tiene la gente '
         'siguen valiendo.</li>\n'
         '  <li>Si suspendemos tu cuenta hasta una fecha, lo que ya tenías (reservas, códigos, bonos y premios) sigue '
         'valiendo, pero hasta ese día no puedes conseguir nada nuevo: reservar, apuntarte a una lista de espera, hacer '
         'encargos, sumar sellos, escribir o cambiar reseñas, avisar de «Estaba cerrado» ni preguntar a los negocios. Sí '
         'puedes guardar las entradas que compres fuera. Si cerramos la cuenta, anulamos tus reservas y códigos sin usar, y '
         'las plazas pasan a quien espera.</li>'),
        # N-11
        ('<li>Quien publicó el contenido recibe una notificación motivada y puede pedirnos que lo revisemos en un plazo de 6 '
         'meses escribiendo a <a href="mailto:info@klendar.app">info@klendar.app</a>.</li>',
         '<li>Quien publicó el contenido recibe una notificación motivada y puede pedirnos que lo revisemos en un plazo de 6 '
         'meses escribiendo a <a href="mailto:info@klendar.app">info@klendar.app</a>. Mientras tanto, lo retirado se guarda '
         'oculto (no lo ve nadie más) y, pasados los 6 meses sin pedir la revisión, se borra. Si tras revisarlo vemos que no '
         'incumple estas normas, lo volvemos a publicar y se lo decimos a quien lo publicó y a quien lo denunció con su '
         'cuenta.</li>'),
    ],
    'en': [
        ('It can be edited at any time. People who work at a business cannot review it.</li>',
         'It can be edited or deleted at any time, from the place\'s page or from Account → “Your reviews” (on the website, '
         '“Your account” → “Your reviews”), where they all are with their status. A review removed for breaking these '
         'guidelines can\'t be deleted or changed: it\'s deleted by itself when its period ends. People who work at a business '
         'cannot review it; if someone already had a review and joins its team, it isn\'t shown or counted in the rating while '
         'they remain on it (they can delete it).</li>\n'
         '  <li>At sensitive places (healthcare centres, non-profit organisations and those Klendar marks, because going there '
         'could say something about your health, your religion or your beliefs) the review is shown as “Anonymous user”, '
         'without your name or profile photo and without the “Verified customer” label, also for the business itself. Only '
         'you see it with your name. What you write or show in photos is published: don\'t include anything that identifies '
         'you. At those places we don\'t ask you for a review the next day (“How was it?”).</li>'),
        ('it can reply to it or report it if it breaks these guidelines.</li>',
         'it can reply to it or report it if it breaks these guidelines. If the person who wrote it changes it, we tell the '
         'business and, if it had already replied, the reply shows that it was to an earlier version.</li>'),
        ('<li>Before going live they go through automatic moderation (see below), and those that break these guidelines are '
         'removed.</li>',
         '<li>Before going live they go through automatic moderation (see below), and those that break these guidelines are '
         'removed.</li>\n'
         '  <li>To curb fake reviews, each person can write at most 10 new reviews a day, and one from an account less than 7 '
         'days old is published when the account turns 7 days old (earlier if they use Klendar at that business). Until then '
         'only the person who wrote it sees it and it doesn\'t count in the rating. A business\'s rating is the average of all '
         'its published reviews, with or without “Verified customer”.</li>'),
        ('if the person who wrote it has at least one validated redemption at that business with Klendar (the code for an '
         'offer or an event, a stamp-card reward or a birthday gift) or has accepted something the business gave them with '
         '“Give on the spot”, which is done by scanning at the venue a QR code that changes every 30 seconds.',
         'if the person who wrote it has used Klendar at that business in a way the business itself confirms at the venue: a '
         'validated redemption (the code for an offer or an event), a stamp-card reward, a gift (birthday or for regulars), a '
         'use of a pass, a collected pre-order, something the business gave them with “Give on the spot” (by scanning at the '
         'venue a QR code that changes every 30 seconds), some validated points or a stamp or some points for scanning the '
         'venue\'s QR code. Anything cancelled (or points still pending) doesn\'t count.'),
        ('On each business page you can show only the ones from verified customers.</li>',
         'On each business page you can show only the ones from verified customers. At sensitive places it isn\'t shown (see '
         'above).</li>'),
        ('advertising or questions about other businesses. Offensive language isn\'t published: you have to change it before '
         'sending.</li>',
         'advertising or questions about other businesses. Offensive language isn\'t published: you have to change it before '
         'sending. On the page of a health place don\'t write health details, yours or anyone else\'s: the question is '
         'public.</li>'),
        ('but it doesn\'t close or hide anything (“How we moderate”, below).</p>',
         'but it doesn\'t close or hide anything (“How we moderate”, below). You can see the reports you\'ve made with your '
         'account and withdraw one while we review it (in the app, Settings → Privacy → Your reports). Withdrawing it doesn\'t '
         'count against you.</p>'),
        ('issue a warning, temporarily suspend, or close the account or business.</li>',
         'issue a warning, temporarily suspend or close the account, or remove the business.</li>'),
        ('(and, for a business, its pending stamp-card rewards and gifts) and tell each person without mentioning the report. '
         'If we suspend the account of a business owner, the business is paused, but the bookings and codes people already '
         'have remain valid.</li>',
         '(and, for a business, its pending pre-orders, its waiting lists, its stamp-card rewards and its pending gifts; stamps '
         'are given back) and tell each person without mentioning the report. If we suspend the account of a business owner, '
         'the business is paused, but the bookings and codes people already have remain valid.</li>\n'
         '  <li>If we suspend your account until a date, what you already had (bookings, codes, passes and rewards) remains '
         'valid, but until that day you can\'t get anything new: book, join a waiting list, place pre-orders, collect stamps, '
         'write or change reviews, report “It was closed” or ask businesses questions. You can still save tickets you buy '
         'elsewhere. If we close the account, we cancel your unused bookings and codes, and the places go to whoever is '
         'waiting.</li>'),
        ('<li>Whoever posted the content receives a reasoned notification and can ask us to review it within 6 months by '
         'writing to <a href="mailto:info@klendar.app">info@klendar.app</a>.</li>',
         '<li>Whoever posted the content receives a reasoned notification and can ask us to review it within 6 months by '
         'writing to <a href="mailto:info@klendar.app">info@klendar.app</a>. Meanwhile, what was taken down is kept hidden '
         '(nobody else sees it) and, if 6 months go by without a review being requested, it\'s deleted. If after reviewing it '
         'we find it doesn\'t break these guidelines, we publish it again and tell whoever posted it and whoever reported it '
         'with their account.</li>'),
    ],
}

# ════════════════════════════════════════════════════════════════════════════
# CONDICIONES PARA NEGOCIOS · G-1…G-23 y PG-1…PG-4
# ════════════════════════════════════════════════════════════════════════════
PG1_ES = (
    '<h2>3 quindecies. Programa de puntos</h2>\n'
    '<p>Puedes dar puntos de una de estas formas: por euro gastado, por visita (una al día como mucho) o por reserva a la que '
    'va la persona (no si marcas «No vino»). Tú decides cuántos, si caducan, el tope por persona y día y los premios. Por '
    'gasto, cuenta el precio de la oferta o el importe del ticket que apuntes, en euros enteros y como mucho 300 € en una '
    'visita. Lo que pase del tope del día lo apruebas o lo rechazas tú: te lo recordamos cada día y, si no contestas en 14 '
    'días, se aprueba solo. Te comprometes a entregar el premio a quien enseñe un código válido. Si subes el coste de un '
    'premio, los códigos ya dados se respetan.</p>\n'
    '<p>Si das puntos con «Dar en el momento» o con el QR del local, quien los dio o un responsable (propietario o encargado) '
    'puede deshacerlo en 10 minutos, una vez. El propietario y los encargados pueden quitar puntos a mano diciendo el motivo '
    '(de 3 a 200 caracteres), y avisamos a la persona. Quitar puntos es solo para corregir errores: no se puede usar para '
    'castigar a nadie ni para que pierda un premio; podemos retirar la función si se abusa.</p>\n'
    '<p>Si apagas los puntos o cambias cómo se ganan, quien ya los tenga dispone de 3 meses para usarlos; si te das de baja en '
    'Klendar, siguen con su plazo hasta tu último día. Los puntos no son dinero: no puedes cobrar por ellos ni cambiarlos por '
    'dinero. Tu equipo no suma puntos en tu negocio, y Klendar no deja darlos a mano a ti mismo ni a tu equipo. Las entidades '
    'y los sitios sensibles (apartado 3, «Negocios sanitarios») no tienen programa de puntos; si ya lo tenías, lo que tus '
    'clientes tengan sigue valiendo.</p>\n'
    '<p>Ves a quién has dado o quitado puntos y cuántos, en «Últimos movimientos», para poder corregir errores; tus empleados '
    'solo ven los de las últimas 48 horas. Al validar, ves el saldo de quien canjea; en «Pendientes de aprobar», el nombre de '
    'quien pasa del tope del día, solo para decidir.</p>\n\n')
PG1_EN = (
    '<h2>3n. Points programme</h2>\n'
    '<p>You can give points in one of these ways: per euro spent, per visit (at most one a day) or per booking the person '
    'attends (not if you mark “No-show”). You decide how many, whether they expire, the limit per person and day and the '
    'rewards. For spending, what counts is the offer\'s price or the receipt total you enter, in whole euros and at most €300 '
    'in one visit. Whatever goes over the daily limit you approve or reject yourself: we remind you every day and, if you '
    'don\'t reply within 14 days, it\'s approved automatically. You undertake to hand over the reward to anyone who shows a '
    'valid code. If you raise the cost of a reward, the codes already given are honoured.</p>\n'
    '<p>If you give points with “Give on the spot” or with the venue\'s QR code, whoever gave them or someone in charge (owner '
    'or manager) can undo it within 10 minutes, once. The owner and managers can take points away by hand giving the reason '
    '(3 to 200 characters), and we let the person know. Taking points away is only for correcting mistakes: it can\'t be used '
    'to punish anyone or to make them lose a reward; we can withdraw the feature if it\'s abused.</p>\n'
    '<p>If you turn points off or change how they\'re earned, whoever already has them has 3 months to use them; if you leave '
    'Klendar, they keep their period until your last day. Points aren\'t money: you can\'t charge for them or exchange them '
    'for money. Your team doesn\'t collect points at your business, and Klendar doesn\'t let you give them by hand to yourself '
    'or your team. Organisations and sensitive places (section 3, “Healthcare businesses”) don\'t have a points programme; if '
    'you already had one, what your customers have remains valid.</p>\n'
    '<p>You see who you\'ve given points to or taken them from and how many, in “Latest activity”, so you can correct '
    'mistakes; your staff only see those from the last 48 hours. When validating, you see the balance of the person '
    'redeeming; in “Waiting for approval”, the name of whoever goes over the daily limit, only so you can decide.</p>\n\n')

G21_ES = (
    '<p>Klendar puede dar por terminado el contrato con un Negocio avisándole, con el motivo, por correo y en el panel, al '
    'menos 30 días antes. Durante esos 30 días el negocio sigue viéndose y funcionando como siempre, salvo que desde el aviso '
    'no puede vender bonos nuevos, sumar a nadie a su equipo ni a sus RRPP, ni publicar nada para después del último día; lo '
    'que ya estaba para después de ese día (eventos, reservas, códigos y encargos) se anula, avisando a cada persona. Klendar '
    'avisa también a su equipo, a sus RRPP y a quien tenga algo vivo con el Negocio (bonos, puntos, sellos, reservas, '
    'encargos, lista de espera) de la fecha, para que lo use antes. Desde el día del aviso Klendar deja de cobrar el plan y '
    'devuelve, por el mismo medio de pago, la parte no usada del periodo ya pagado. El Negocio puede descargar sus datos desde '
    '«Dar de baja el negocio» y, si Klendar se ha equivocado, Klendar puede deshacer la baja; en ese caso, si ya se había '
    'dejado de cobrar, el Negocio tiene hasta el día en que se iba a eliminar para volver a contratar el plan, sin bloqueo. '
    'Cuando el motivo es un incumplimiento grave de estas condiciones (por ejemplo, no honrar ofertas, contenido ilícito, '
    'fraude en canjes o bonos, o suplantar a otro negocio), Klendar suspende el servicio desde ese momento, con el motivo: el '
    'negocio deja de verse, no puede publicar y se anulan, avisando a cada persona, las reservas, los códigos, los encargos y '
    'los premios sin usar (los sellos y los puntos se devuelven); desde ese momento Klendar deja de cobrar el plan, sin '
    'devolver lo ya pagado, y termina el contrato pasados esos 30 días.</p>')
G21_EN = (
    '<p>Klendar may end the contract with a Business by notifying it, with the reason, by email and in the dashboard, at '
    'least 30 days in advance. During those 30 days the business is still shown and works as usual, except that from the '
    'notice it can\'t sell new passes, add anyone to its team or its promoters, or publish anything for after the last day; '
    'whatever was already set for after that day (events, bookings, codes and pre-orders) is cancelled, letting each person '
    'know. Klendar also tells its team, its promoters and anyone with something live with the Business (passes, points, '
    'stamps, bookings, pre-orders, waiting list) the date, so they can use it first. From the day of the notice Klendar stops '
    'charging the plan and refunds, by the same payment method, the unused part of the period already paid. The Business can '
    'download its data from “Leave Klendar” and, if Klendar has made a mistake, Klendar can undo the termination; in that '
    'case, if charging had already stopped, the Business has until the day it was going to be deleted to take out the plan '
    'again, without being blocked. When the reason is a serious breach of these terms (for example, not honouring deals, '
    'unlawful content, fraud with redemptions or passes, or impersonating another business), Klendar suspends the service '
    'from that moment, with the reason: the business is no longer shown, can\'t publish, and unused bookings, codes, '
    'pre-orders and rewards are cancelled, letting each person know (stamps and points are given back); from that moment '
    'Klendar stops charging the plan, without refunding what has already been paid, and ends the contract after those 30 '
    'days.</p>')

_T16_ES = (
    '<p>Klendar puede dar por terminado el contrato con un Negocio avisándole, con el motivo, por correo y en el panel, al '
    'menos 30 días antes. Desde ese aviso el negocio deja de verse en Klendar y se anulan, avisando a cada persona, las '
    'reservas y los códigos sin usar; durante esos 30 días, el Negocio puede descargar sus datos desde «Dar de baja el '
    'negocio» y, si Klendar se ha equivocado, Klendar puede deshacer la baja. Cuando el motivo es un incumplimiento grave de '
    'estas condiciones (por ejemplo, no honrar ofertas, contenido ilícito, fraude en canjes o bonos, o suplantar a otro '
    'negocio), Klendar suspende el servicio desde ese momento, con el motivo, y lo termina pasados esos 30 días.</p>')
_T16_EN = (
    '<p>Klendar may end the contract with a Business by notifying it, with the reason, by email and in the dashboard, at '
    'least 30 days in advance. From that notice the business is no longer shown on Klendar and unused bookings and codes '
    'are cancelled, letting each person know; during those 30 days, the Business can download its data from “Leave '
    'Klendar” and, if Klendar has made a mistake, Klendar can undo the termination. When the reason is a serious breach of '
    'these terms (for example, not honouring deals, unlawful content, fraud with redemptions or passes, or impersonating '
    'another business), Klendar suspends the service from that moment, with the reason, and ends it after those 30 '
    'days.</p>')


def _negocios(lang):
    hoy = fecha(TEXTOS3_DESDE, lang)
    if lang == 'es':
        return [
            # G-1
            ('El Negocio designa un propietario de la cuenta y puede añadir encargados y empleados. El propietario responde '
             'de las acciones de su equipo.',
             'El Negocio designa un propietario de la cuenta y puede añadir encargados y empleados. Solo la persona '
             'propietaria invita o nombra encargados. Empleados y encargados ven y validan; dar algo con «Dar en el momento», '
             'solo el propietario y los encargados. El propietario responde de las acciones de su equipo.'),
            # G-2 a)
            ('Klendar lo revisa y, si lo aprueba, le traspasa la propiedad.',
             'Klendar lo revisa y, si lo aprueba, le traspasa la propiedad. Si el negocio ya tiene propietario, se le avisa en '
             'cuanto llega la reclamación y Klendar no la aprueba antes de 7 días, para que pueda contestar escribiendo a '
             '<a href="mailto:info@klendar.app">info@klendar.app</a>.'),
            # G-2 b)
            ('no ha pagado nada y no hay más equipo; quien era propietario se queda como encargado,',
             'no ha pagado nada, no hay más equipo y han pasado 7 días desde que le avisamos de la reclamación sin que se '
             'oponga; quien era propietario se queda como encargado (salvo que la ficha la creara Klendar),'),
            # G-3
            ('si la persona ha elegido sus gustos (de 3 a 5 categorías)', 'si la persona ha elegido sus gustos (de 1 a 5 '
             'categorías)'),
            # G-4 + PG-2
            ('pero retira lo que no cumpla en cuanto lo sabe (por una denuncia o por una autoridad).</li>',
             'pero retira lo que no cumpla en cuanto lo sabe (por una denuncia o por una autoridad). En estos negocios, en las '
             'entidades sin ánimo de lucro y en los que Klendar marque como sensibles («sitios sensibles»), Klendar no ofrece '
             'tarjetas de sellos, bonos, puntos, cupón de la próxima visita, regalo de cumpleaños, «Agradecer a los habituales» '
             'ni «Avisar a mis clientes»: lo ya vendido o entregado se sigue cumpliendo. Sus reseñas salen sin el nombre de '
             'quien las escribe («Persona usuaria»). Si un Negocio cambia a una categoría que no es sensible, se sigue '
             'tratando como sitio sensible hasta que Klendar lo revisa.</li>'),
            # G-5
            ('<li>Respetar las fechas que publique en una serie; si cancela una fecha con reservas, Klendar avisa a cada '
             'persona y anula sus reservas.</li>',
             '<li>Respetar las fechas que publique en una serie; si cancela una fecha con reservas, Klendar avisa a cada '
             'persona y anula sus reservas.</li>\n'
             '  <li>Si deja de aceptar reservas en un evento que ya tiene, las que ya hay siguen en pie, salvo que elija '
             'cancelarlas: entonces Klendar avisa a cada persona y a la lista de espera.</li>'),
            # G-6
            ('con el nombre oficial, el CIF y la web oficial de la Entidad,',
             'con el nombre oficial, el CIF y, si la tiene, la web oficial de la Entidad,'),
            # G-7
            ('Cada venta y cada uso quedan registrados con quién del equipo lo hizo y la persona lo ve en su historial. El '
             'Negocio responde de lo que haga su equipo.</li>',
             'Cada venta y cada uso quedan registrados con quién del equipo lo hizo y la persona lo ve en su historial. El '
             'Negocio responde de lo que haga su equipo. Un bono vale hasta las 6:00 del día siguiente al de su caducidad (el '
             '«día» de Klendar va de 6:00 a 6:00, como los sellos). Si el Negocio tiene varios locales, puede hacer que un '
             'bono valga en todos («Vale en todos mis locales»): entonces lo cumple en cualquiera de ellos. Si deshace una '
             'venta, la persona recibe un aviso de que se ha anulado y la venta sigue en su lista como «Venta anulada», con '
             'quién y cuándo.</li>'),
            # G-8
            ('Klendar puede desactivarla en un negocio que la use mal, según el apartado 6.</p>',
             'Klendar puede desactivarla en un negocio que la use mal, según el apartado 6. La cola se cierra sola a la hora de '
             'cierre del horario (a las 6:00 si no hay horario) y, si el Negocio deja de estar disponible, se cierra y avisamos '
             'a quien espera.</p>'),
            # G-9 a)
            ('Klendar lo borra de su panel 30 días después de la fecha.</li>',
             'Klendar lo borra de su panel 30 días después de la fecha, o antes si la persona dice que ya no lo necesita (le '
             'avisamos).</li>'),
            # G-9 b)
            ('<li>Solo el propietario y los encargados ven y contestan las peticiones.</li>',
             '<li>Solo el propietario y los encargados ven y contestan las peticiones.</li>\n'
             '  <li>Si el Negocio deja de estar visible (baja, pausa, bloqueo o suspensión), sus peticiones abiertas se '
             'retiran y avisamos a quien las hizo; en las aceptadas le decimos que lo confirme directamente con el '
             'Negocio.</li>'),
            # G-10
            ('Si se desactiva con algún sorteo abierto, Klendar avisará al Negocio y a quienes participan de cómo se '
             'resuelve.',
             'Si se desactiva, ya no se pueden crear sorteos ni participar, pero los abiertos se sortean a su hora y los '
             'premios se entregan igual; el Negocio y quienes participan los siguen viendo.'),
            # G-11
            ('<strong>Bases.</strong> Las genera Klendar con sus datos y se publican antes de empezar.',
             '<strong>Bases.</strong> Las genera Klendar con sus datos (nombre o razón social, NIF y un contacto de su ficha, '
             'que tiene que tener) y se publican antes de empezar; desde que participa la primera persona se guardan tal cual '
             'y ya no cambian. El NIF sale entero, también si es de una persona física.'),
            # G-12
            ('y lo marca en Klendar cuando lo entregue.',
             'y lo marca como entregado en Klendar cuando quien gana lo haya aceptado y se lo haya dado; avisamos a quien ganó '
             'y el Negocio puede deshacerlo durante 10 minutos.'),
            # G-13
            ('<li>Como mucho 3 sorteos abiertos a la vez. Klendar puede retirar un sorteo que incumpla esto, las normas o la '
             'ley, avisando a quienes participan.</li>',
             '<li>Como mucho 3 sorteos abiertos a la vez. Klendar puede retirar un sorteo que incumpla esto, las normas o la '
             'ley, avisando a quienes participan.</li>\n'
             '  <li>Si el Negocio se da de baja, se pausa, se cierra o Klendar lo suspende, sus sorteos abiertos se cancelan y '
             'avisamos a quienes participan. Los premios ya sorteados se siguen debiendo: avisamos a quien ganó con el '
             'contacto del Negocio para que se lo entregue.</li>\n'
             '  <li>Los negocios sanitarios (apartado 3, «Negocios sanitarios») no pueden organizar sorteos; los veterinarios, '
             'sí.</li>'),
            # G-14 + PG-3
            ('y podemos retirar la función, las reseñas afectadas o suspender la cuenta.</li>',
             'y podemos retirar la función, las reseñas afectadas o suspender la cuenta. Klendar no deja dar sellos, puntos ni '
             'premios a mano a ti mismo ni a tu equipo.</li>'),
            # G-15
            ('y puedes elegir para cuántas personas es (de 1 a 20): al llegar a ese número, se cierra.',
             'y puedes elegir para cuántas personas es (de 1 a 20; al llegar a ese número, se cierra) o dejarlo sin tope. Sin '
             'tope, quien lo recibe tiene que dejar que Klendar use su ubicación en ese momento (se mira una sola vez, para '
             'comprobar que está en tu local, y no se guarda).'),
            # G-16
            ('<li>Con el negocio bloqueado o en pausa (apartados 4 bis y 5) puedes seguir dando sellos y usos de bonos que ya '
             'existen, pero no algo del momento.</li>',
             '<li>Con el negocio bloqueado (apartado 4 bis) no se puede dar nada con «Dar en el momento» (ni sellos, ni usos de '
             'bono, ni algo del momento); los bonos y premios que tus clientes ya tienen siguen valiendo.</li>'),
            # PG-1 (tras el 3 quaterdecies)
            ('<h2>4. Prueba gratuita, precio y facturación</h2>', PG1_ES + '<h2>4. Prueba gratuita, precio y facturación</h2>'),
            # G-17
            ('<strong>Prueba gratis.</strong> Al darse de alta, el Negocio tiene un <strong>periodo de prueba gratuito de 30 '
             'días</strong> con todas las funciones, sin tarjeta y sin renovación automática.',
             '<strong>Prueba gratis.</strong> Cuando Klendar verifica el Negocio, tiene un <strong>periodo de prueba gratuito '
             'de 30 días</strong> con todas las funciones, sin tarjeta y sin renovación automática. Hay una prueba por NIF y '
             'por dirección del local: si ya la tuvo antes (también con otro alta), no hay otra y puede elegir cómo pagar desde '
             'ese día (se le avisa).'),
            # G-18
            ('bonos vendidos, sellos, premios y regalos, códigos y sorteos abiertos. Mientras tanto debe atenderlos.</li>',
             'bonos vendidos, sellos, premios y regalos, códigos y los premios de sorteos ya sorteados. Mientras tanto debe '
             'atenderlos. Un sorteo abierto solo se sortea con el negocio a la vista: si termina con el negocio bloqueado, '
             'esperamos hasta 7 días a que se pague y, si no, se cancela y avisamos a quienes participan.</li>'),
            # G-19
            ('Klendar no interviene en la operación que haya detrás (venta, cesión…).</li>',
             'Klendar no interviene en la operación que haya detrás (venta, cesión…). No se puede ofrecer ni aceptar un '
             'traspaso mientras la cuenta de quien lo ofrece está suspendida ni mientras el Negocio tiene una baja en marcha; '
             'si pasa con la propuesta ya hecha, se anula y se avisa. Al cambiar de propietario, el NIF de facturación de quien '
             'lo tenía se borra y la nueva persona pone el suyo.</li>'),
            # G-20
            ('(ficha, publicaciones con sus cifras, informe y tarjetas de sellos sin datos de clientes)',
             '(ficha, publicaciones con sus cifras, informe, tarjetas de sellos, mensajes enviados y pagos desde que es '
             'propietaria; con los nombres de clientes que ya ve en su panel, nunca su correo ni su teléfono)'),
            # G-21 + PG-4 a)
            (_T16_ES, G21_ES),
            # G-22 + PG-4 b)
            ('Si desactiva la ficha del Negocio, se anulan las reservas y los códigos sin usar de todas sus publicaciones, los '
             'premios de sellos sin canjear (los sellos se devuelven a cada persona) y los regalos de cumpleaños pendientes.',
             'Si desactiva la ficha del Negocio, con el motivo, que reciben la persona propietaria y quienes lo gestionan, por '
             'aviso y por correo, se anulan las reservas y los códigos sin usar de todas sus publicaciones, los encargos '
             'pendientes, las listas de espera, los premios de sellos y de puntos sin canjear (los sellos y los puntos se '
             'devuelven a cada persona) y los regalos pendientes. No se borra nada y se puede pedir que se revise, como '
             'cualquier decisión de este apartado.'),
            # G-23
            ('Una cuenta suspendida no puede publicar, cambiar la ficha, validar códigos, invitar ni entrar en un equipo. Al '
             'levantar la suspensión, Klendar decide si reabre el negocio o deja que lo reabra la persona propietaria.',
             'Una cuenta suspendida no puede publicar, cambiar la ficha, validar códigos, invitar, entrar en un equipo, '
             'traspasar ni eliminar el negocio. Si la suspensión tiene fecha de fin, ese día el negocio vuelve a verse solo y, '
             'mientras tanto, el panel dice «Pausado por Klendar hasta el …». Si la levantamos antes de tiempo, Klendar decide '
             'si reabre el negocio o deja que lo reabra la persona propietaria; si la anulamos porque fue un error, el negocio '
             'vuelve a verse en el momento.'),
            # La versión vigente (arriba)
            ('Versión vigente: 2026-12-11, en vigor desde el 11 de diciembre de 2026.',
             f'Versión vigente: {VERSION_NEGOCIOS}, en vigor desde el {hoy}.'),
        ]
    return [
        ('The Business designates an account owner and may add managers and staff. The owner is responsible for the actions '
         'of their team.',
         'The Business designates an account owner and may add managers and staff. Only the owner invites or appoints '
         'managers. Staff and managers see and validate; giving something with “Give on the spot”, only the owner and '
         'managers. The owner is responsible for the actions of their team.'),
        ('Klendar reviews it and, if it approves it, hands ownership over to them.',
         'Klendar reviews it and, if it approves it, hands ownership over to them. If the business already has an owner, they '
         'are told as soon as the claim arrives and Klendar doesn\'t approve it before 7 days, so they can reply by writing to '
         '<a href="mailto:info@klendar.app">info@klendar.app</a>.'),
        ('hasn\'t paid anything and there is no other team; the previous owner stays on as a manager,',
         'hasn\'t paid anything, there is no other team and 7 days have passed since we told them about the claim without them '
         'objecting; the previous owner stays on as a manager (unless the page was created by Klendar),'),
        ('if the person has chosen their interests (3 to 5 categories)', 'if the person has chosen their interests (1 to 5 '
         'categories)'),
        ('but it removes whatever doesn\'t comply as soon as it knows (through a report or an authority).</li>',
         'but it removes whatever doesn\'t comply as soon as it knows (through a report or an authority). At these businesses, '
         'at non-profit organisations and at those Klendar marks as sensitive (“sensitive places”), Klendar doesn\'t offer '
         'stamp cards, passes, points, next-visit coupons, birthday gifts, “Thank your regulars” or “Notify my customers”: '
         'whatever has already been sold or given is still honoured. Their reviews are shown without the name of the person '
         'who wrote them (“Anonymous user”). If a Business changes to a category that isn\'t sensitive, it\'s still treated as '
         'a sensitive place until Klendar reviews it.</li>'),
        ('<li>Respect the dates it publishes in a series; if it cancels a date with bookings, Klendar notifies each person and '
         'cancels their bookings.</li>',
         '<li>Respect the dates it publishes in a series; if it cancels a date with bookings, Klendar notifies each person and '
         'cancels their bookings.</li>\n'
         '  <li>If it stops taking bookings for an event it already has, the existing ones still stand, unless it chooses to '
         'cancel them: then Klendar tells each person and the waiting list.</li>'),
        ('with the Organisation\'s official name, tax ID (CIF) and official website,',
         'with the Organisation\'s official name, tax ID (CIF) and, if it has one, official website,'),
        ('Every sale and use is recorded with who on the team did it, and the person sees it in their history. The Business is '
         'responsible for what its team does.</li>',
         'Every sale and use is recorded with who on the team did it, and the person sees it in their history. The Business is '
         'responsible for what its team does. A pass is valid until 6:00 on the day after its expiry date (Klendar\'s “day” '
         'runs from 6:00 to 6:00, as with stamps). If the Business has several venues, it can make a pass valid at all of them '
         '(“Valid at all my venues”): it then honours it at any of them. If it undoes a sale, the person gets a notice that it '
         'has been cancelled and the sale stays on their list as “Sale undone”, with who and when.</li>'),
        ('with the queue; Klendar may turn it off for a business that misuses it, under section 6.</p>',
         'with the queue; Klendar may turn it off for a business that misuses it, under section 6. The queue closes by itself at the closing '
         'time in the opening hours (at 6:00 if there are no opening hours) and, if the Business stops being available, it '
         'closes and we tell whoever is waiting.</p>'),
        ('Klendar deletes them from its dashboard 30 days after the date.</li>',
         'Klendar deletes them from its dashboard 30 days after the date, or earlier if the person says they no longer need '
         'them (we let it know).</li>'),
        ('<li>Only the owner and managers see and reply to requests.</li>',
         '<li>Only the owner and managers see and reply to requests.</li>\n'
         '  <li>If the Business stops being visible (closure, pause, block or suspension), its open requests are withdrawn and '
         'we tell whoever made them; for accepted ones we tell them to confirm directly with the Business.</li>'),
        ('If it is switched off while a giveaway is open, Klendar will tell the Business and the people who entered how it '
         'will be settled.',
         'If it is switched off, giveaways can no longer be created or entered, but open ones are drawn at their time and the '
         'prizes are still handed over; the Business and the people who entered can still see them.'),
        ('<strong>Rules.</strong> Klendar generates them from its details and publishes them before it starts.',
         '<strong>Rules.</strong> Klendar generates them from its details (name or company name, tax ID and a contact from its '
         'page, which it must have) and publishes them before it starts; from the moment the first person enters they\'re kept '
         'as they are and no longer change. The tax ID appears in full, also if it belongs to an individual.'),
        ('and marks it in Klendar when it hands it over.',
         'and marks it as delivered in Klendar once the winner has accepted it and it has been handed over; we let the winner '
         'know and the Business can undo it within 10 minutes.'),
        ('<li>Up to 3 giveaways open at once. Klendar may remove a giveaway that breaches this, the guidelines or the law, '
         'telling the people who entered.</li>',
         '<li>Up to 3 giveaways open at once. Klendar may remove a giveaway that breaches this, the guidelines or the law, '
         'telling the people who entered.</li>\n'
         '  <li>If the Business leaves, pauses, closes or is suspended by Klendar, its open giveaways are cancelled and we tell '
         'the people who entered. Prizes already drawn are still owed: we give the winner the Business\'s contact details so it '
         'can hand the prize over.</li>\n'
         '  <li>Healthcare businesses (section 3, “Healthcare businesses”) can\'t run giveaways; vets can.</li>'),
        ('and we can withdraw the feature, the reviews concerned or suspend the account.</li>',
         'and we can withdraw the feature, the reviews concerned or suspend the account. Klendar doesn\'t let you give stamps, '
         'points or rewards by hand to yourself or your team.</li>'),
        ('and you can choose how many people it\'s for (1 to 20): once that number is reached, it closes.',
         'and you can choose how many people it\'s for (1 to 20; once that number is reached, it closes) or leave it without a '
         'limit. Without a limit, whoever receives it has to let Klendar use their location at that moment (it\'s checked '
         'once, to make sure they\'re at your venue, and not stored).'),
        ('<li>With your business blocked or paused (sections 4a and 5) you can keep giving stamps and uses of passes that '
         'already exist, but not something on the spot.</li>',
         '<li>With your business blocked (section 4a) nothing can be given with “Give on the spot” (no stamps, no pass uses '
         'and nothing on the spot); the passes and rewards your customers already have remain valid.</li>'),
        ('<h2>4. Free trial, pricing and invoicing</h2>', PG1_EN + '<h2>4. Free trial, pricing and invoicing</h2>'),
        ('<strong>Free trial.</strong> On registration, the Business gets a <strong>30-day free trial</strong> with every '
         'feature, with no card and no automatic renewal.',
         '<strong>Free trial.</strong> When Klendar verifies the Business, it gets a <strong>30-day free trial</strong> with '
         'every feature, with no card and no automatic renewal. There is one trial per tax ID and per venue address: if it '
         'already had one before (also with another registration), there isn\'t another and it can choose how to pay from that '
         'day (it\'s told).'),
        ('passes sold, stamps, rewards and gifts, codes and open giveaways. It must honour them in the meantime.</li>',
         'passes sold, stamps, rewards and gifts, codes and the prizes of giveaways already drawn. It must honour them in the '
         'meantime. An open giveaway is only drawn with the business visible: if it ends while the business is blocked, we '
         'wait up to 7 days for payment and, if not, it\'s cancelled and we tell the people who entered.</li>'),
        ('Klendar takes no part in any underlying transaction (sale, transfer…).</li>',
         'Klendar takes no part in any underlying transaction (sale, transfer…). A handover can\'t be offered or accepted while '
         'the account of the person offering it is suspended or while the Business is in the middle of leaving; if this '
         'happens once the offer has been made, it\'s cancelled and they\'re told. When the owner changes, the previous '
         'holder\'s billing tax ID is deleted and the new person enters theirs.</li>'),
        ('(business page, publications with their figures, report and stamp cards without customer data)',
         '(business page, publications with their figures, report, stamp cards, messages sent and payments since it became '
         'owner; with the customer names it already sees in its dashboard, never their email or phone number)'),
        (_T16_EN, G21_EN),
        ('If it deactivates the Business\'s page, the unused bookings and codes of all its publications, unredeemed stamp-card '
         'rewards (each person gets their stamps back) and pending birthday gifts are cancelled.',
         'If it deactivates the Business\'s page, with the reason, which the owner and those who manage it receive by '
         'notification and by email, the unused bookings and codes of all its publications, pending pre-orders, waiting lists, '
         'unredeemed stamp-card and points rewards (each person gets their stamps and points back) and pending gifts are '
         'cancelled. Nothing is deleted and a review can be requested, like any decision in this section.'),
        ('A suspended account cannot publish, change the business page, validate codes, invite people or join a team. When '
         'the suspension is lifted, Klendar decides whether to reopen the business or let the owner reopen it.',
         'A suspended account cannot publish, change the business page, validate codes, invite people, join a team, hand over '
         'or delete the business. If the suspension has an end date, on that day the business is shown again by itself and, '
         'meanwhile, the dashboard says “Paused by Klendar until …”. If we lift it early, Klendar decides whether to reopen the '
         'business or let the owner reopen it; if we cancel it because it was a mistake, the business is shown again straight '
         'away.'),
        ('Current version: 2026-12-11, in force since 11 December 2026.',
         f'Current version: {VERSION_NEGOCIOS}, in force since {hoy}.'),
    ]


def versiones_negocios():
    """Fila nueva de VERSIONES_NEGOCIOS (versión, publicada, se aplica desde): el mismo día (Iván, 15-12)."""
    if not activo():
        return []
    return [(VERSION_NEGOCIOS, TEXTOS3_DESDE, TEXTOS3_DESDE)]


# ════════════════════════════════════════════════════════════════════════════
# ELIMINAR TU CUENTA · E-1…E-9 y PE-1
# ════════════════════════════════════════════════════════════════════════════
ELIMINAR = {
    'es': [
        # E-1
        ('y confirma la eliminación. La cuenta se elimina al momento.</li>',
         'y confirma la eliminación. La cuenta se elimina al momento. Te mandamos un correo para confirmarlo. Si no has sido '
         'tú, escríbenos enseguida a <a href="mailto:info@klendar.app">info@klendar.app</a>.</li>'),
        # E-2
        ('tus peticiones de grupo (los negocios que ya tenían tu contacto lo conservan si lo apuntaron);',
         'tus peticiones de grupo: si alguna estaba abierta o aceptada para una fecha que aún no ha llegado, avisamos a esos '
         'negocios de que la retiras (los que ya tenían tu contacto lo conservan si lo apuntaron);'),
        # E-3
        ('<li>Lo que te han dado en el momento (el negocio conserva solo la cifra, sin tu nombre).</li>',
         '<li>Los encargos que tenías por recoger se anulan y avisamos al negocio para que no los prepare.</li>\n'
         '  <li>Lo que te han dado en el momento (el negocio conserva solo la cifra, sin tu nombre).</li>\n'
         '  <li>Tus puntos en todos los negocios y los premios de puntos sin usar (te lo recordamos antes de eliminar la '
         'cuenta).</li>'),
        # E-4
        ('El local conserva sus canjes, pero ya no aparecen a tu nombre.</li>',
         'El local conserva sus canjes, pero ya no aparecen a tu nombre (sale «RRPP eliminado»). Avisamos al local de que lo '
         'has dejado.</li>'),
        # E-5
        ('las invitaciones que has mandado y recibido y las personas que has bloqueado.</li>',
         'las invitaciones que has mandado y recibido y las personas que has bloqueado. Los avisos con tu nombre que tus '
         'amigos tenían en su bandeja («X va a…», «X te ha invitado…») se borran en ese momento.</li>'),
        # E-6
        ('<li>Tus encargos, sin tu nombre, en las cifras del negocio.</li>',
         '<li>Tus encargos ya recogidos o pasados, sin tu nombre, en las cifras del negocio.</li>'),
        # E-7, E-8 y E-9 (al final de «Qué se conserva»)
        ('para seguir arreglando lo que nos contaste.</li>',
         'para seguir arreglando lo que nos contaste.</li>\n'
         '  <li>Una constancia de que eliminaste la cuenta (su identificador interno y la fecha, sin tu nombre ni tu correo), '
         '2 años, para poder demostrar que la eliminamos.</li>\n'
         '  <li>Tu correo, tu idioma y tu nombre, solo hasta mandarte el correo de confirmación (como mucho, un día).</li>\n'
         '  <li>Si tenías una suspensión, un cierre, «sin denuncias» o un bloqueo por «No vino» en vigor, un código hecho a '
         'partir de tu correo (no el correo), con el tipo y la fecha de fin, para que la sanción siga si vuelves con el mismo '
         'correo. Se borra ese día (un cierre, a los 2 años).</li>\n'
         '  <li>Si una persona de Klendar cambió algo de tu cuenta o de tu negocio (por ejemplo, tu correo, una sanción o una '
         'verificación), el registro interno de ese cambio: tu correo, qué se cambió y el motivo, 2 años, para poder demostrar '
         'qué se hizo y por qué.</li>'),
    ],
    'en': [
        ('and confirm the deletion. The account is deleted immediately.</li>',
         'and confirm the deletion. The account is deleted immediately. We send you an email to confirm it. If it wasn\'t you, '
         'write to us straight away at <a href="mailto:info@klendar.app">info@klendar.app</a>.</li>'),
        ('your group requests (places that already had your contact details keep them if they noted them down);',
         'your group requests: if any was open, or accepted for a date that hasn\'t come yet, we tell those businesses that '
         'you\'re withdrawing it (places that already had your contact details keep them if they noted them down);'),
        ('<li>What you\'ve been given on the spot (the business only keeps the count, without your name).</li>',
         '<li>The pre-orders you had waiting to be collected are cancelled and we tell the business so it doesn\'t prepare '
         'them.</li>\n'
         '  <li>What you\'ve been given on the spot (the business only keeps the count, without your name).</li>\n'
         '  <li>Your points at all businesses and unused points rewards (we remind you before you delete the account).</li>'),
        ('The venue keeps its redemptions, but they no longer appear under your name.</li>',
         'The venue keeps its redemptions, but they no longer appear under your name (it shows “Deleted promoter”). We tell the '
         'venue that you\'ve left.</li>'),
        ('the invitations you have sent and received and the people you have blocked.</li>',
         'the invitations you have sent and received and the people you have blocked. The notices with your name that your '
         'friends had in their inbox (“X is going to…”, “X has invited you…”) are deleted at that moment.</li>'),
        ('<li>Your pre-orders, without your name, in the business\'s figures.</li>',
         '<li>Your pre-orders already collected or past, without your name, in the business\'s figures.</li>'),
        ('so we can keep fixing what you told us about.</li>',
         'so we can keep fixing what you told us about.</li>\n'
         '  <li>A record that you deleted your account (its internal identifier and the date, without your name or your '
         'email), 2 years, so we can prove that we deleted it.</li>\n'
         '  <li>Your email, your language and your name, only until we send you the confirmation email (within a day at '
         'most).</li>\n'
         '  <li>If you had a suspension, a closure, “no reports” or a no-show block in force, a code made from your email (not '
         'the email), with the type and the end date, so the sanction continues if you come back with the same email. It\'s '
         'deleted on that day (for a closure, after 2 years).</li>\n'
         '  <li>If someone at Klendar changed something on your account or your business (for example, your email, a sanction '
         'or a verification), the internal record of that change: your email, what was changed and the reason, 2 years, so we '
         'can prove what was done and why.</li>'),
    ],
}

# ════════════════════════════════════════════════════════════════════════════
# COOKIES · C-1…C-3
# ════════════════════════════════════════════════════════════════════════════
_C2A_ES = (
    '<tr><td><code>klendar.puerta.…</code></td><td>Panel del negocio, puerta de RRPP (almacenamiento local)</td><td>Una copia '
    'de la última lista de la puerta de cada local (nombres de quien viene), para buscar a alguien sin cobertura</td><td>18 '
    'horas, o hasta que cierres sesión</td><td>Técnica</td></tr>\n'
    '<tr><td><code>klendar.colaguardada.…</code>, <code>klendar.coladuena</code></td><td>Panel del negocio (almacenamiento '
    'local)</td><td>Lo validado sin conexión que aún no se había enviado cuando cerraste sesión, a nombre de quien lo escaneó, '
    'para mandarlo cuando esa cuenta vuelva a entrar en este navegador</td><td>Hasta que esa cuenta entra otra vez (lo de más '
    'de un día se tira)</td><td>Técnica</td></tr>\n'
    '<tr><td><code>klendar.herr.…</code></td><td>Panel del negocio (almacenamiento local)</td><td>Una copia del estado de las '
    'herramientas del local, para que la pantalla no salte mientras llega lo de ahora</td><td>Hasta que cierres sesión</td>'
    '<td>Técnica</td></tr>\n'
    '<tr><td><code>klendar.altaBorrador.…</code></td><td>Panel del negocio, dar de alta (almacenamiento local)</td><td>Lo que '
    'llevas escrito del alta y por qué paso vas, para seguir donde lo dejaste</td><td>30 días</td><td>Técnica</td></tr>')
_C2B_ES = (
    '<tr><td><code>klendar.contacto</code>, <code>klendar.preguntas</code></td><td>«Tu cuenta» y las fichas (almacenamiento de '
    'sesión)</td><td>Lo que decidiste o contestaste antes de ir a la pantalla del código o la reserva (si das tu teléfono o '
    'correo al negocio; las respuestas a sus preguntas), para no perderlo</td><td>3 horas, o hasta cerrar la pestaña</td>'
    '<td>Técnica</td></tr>\n'
    '<tr><td><code>klendar.vuelta</code></td><td>«Tu cuenta» y las páginas de enlace (almacenamiento local)</td><td>Adónde '
    'volver después de entrar (el enlace de un amigo, de un RRPP…)</td><td>20 minutos y una vez</td><td>Técnica</td></tr>')
_C2A_EN = (
    '<tr><td><code>klendar.puerta.…</code></td><td>Business dashboard, promoter door (local storage)</td><td>A copy of each '
    'venue\'s latest door list (names of the people coming), to look someone up without signal</td><td>18 hours, or until you '
    'log out</td><td>Technical</td></tr>\n'
    '<tr><td><code>klendar.colaguardada.…</code>, <code>klendar.coladuena</code></td><td>Business dashboard (local storage)'
    '</td><td>What was validated offline and hadn\'t been sent yet when you logged out, under the name of whoever scanned it, '
    'to send it when that account logs in again on this browser</td><td>Until that account logs in again (anything older than '
    'a day is discarded)</td><td>Technical</td></tr>\n'
    '<tr><td><code>klendar.herr.…</code></td><td>Business dashboard (local storage)</td><td>A copy of the state of the venue\'s '
    'tools, so the screen doesn\'t jump while the current data arrives</td><td>Until you log out</td><td>Technical</td></tr>\n'
    '<tr><td><code>klendar.altaBorrador.…</code></td><td>Business dashboard, registration (local storage)</td><td>What you\'ve '
    'written so far in the registration and which step you\'re on, to carry on where you left off</td><td>30 days</td>'
    '<td>Technical</td></tr>')
_C2B_EN = (
    '<tr><td><code>klendar.contacto</code>, <code>klendar.preguntas</code></td><td>“Your account” and pages (session storage)'
    '</td><td>What you decided or answered before going to the code or booking screen (whether you give the business your '
    'phone or email; the answers to its questions), so it isn\'t lost</td><td>3 hours, or until you close the tab</td>'
    '<td>Technical</td></tr>\n'
    '<tr><td><code>klendar.vuelta</code></td><td>“Your account” and link pages (local storage)</td><td>Where to go back to '
    'after logging in (a friend\'s link, a promoter\'s…)</td><td>20 minutes and once</td><td>Technical</td></tr>')

_FILA_COOKIE = {
    'cola': re.compile(r'<tr><td><code>klendar\.cola\.…</code></td>.*?</tr>', re.S),
    'intencion': re.compile(r'<tr><td><code>klendar\.intencion</code></td>.*?</tr>', re.S),
}

COOKIES = {
    'es': [
        # C-1
        ('Recordar el idioma que eliges: español o inglés en las páginas públicas y, en «Tu cuenta» y el panel, también '
         'català, galego, euskara, français, Deutsch o italiano',
         'Recordar el idioma que eliges entre los ocho de Klendar (español, English, català, galego, euskara, français, '
         'Deutsch o italiano), en toda la web'),
        # C-3
        ('Al cerrar sesión se borran la sesión, la copia de tus códigos, tus gustos, lo del panel y la cookie '
         '<code>klendar_18</code>.',
         'Al cerrar sesión se borran la sesión, la copia de tus códigos, tus gustos, lo del panel (también la copia de la '
         'lista de la puerta y del estado de las herramientas), lo que estabas contestando antes de un código o una reserva y '
         'la cookie <code>klendar_18</code>. Lo validado sin conexión que aún no se había enviado se queda para mandarlo '
         'cuando esa cuenta vuelva a entrar, y lo que llevas escrito del alta de un negocio, 30 días.'),
    ],
    'en': [
        ('Remember the language you pick: Spanish or English on the public pages and, in “Your account” and the dashboard, '
         'also català, galego, euskara, français, Deutsch or italiano',
         'Remember the language you pick among Klendar\'s eight (español, English, català, galego, euskara, français, Deutsch '
         'or italiano), across the whole website'),
        ('When you log out, your session, the copy of your codes, your interests, the dashboard data and the '
         '<code>klendar_18</code> cookie are deleted.',
         'When you log out, your session, the copy of your codes, your interests, the dashboard data (including the copy of '
         'the door list and of the state of the tools), what you were answering before a code or a booking and the '
         '<code>klendar_18</code> cookie are deleted. What was validated offline and hadn\'t been sent yet stays, to be sent '
         'when that account logs in again, and what you\'ve written so far when registering a business, for 30 days.'),
    ],
}


def _filas_cookies(D, lang):
    t = D['cookies']
    cuerpo = t[-1]
    for cual, nueva in (('cola', _C2A_ES if lang == 'es' else _C2A_EN), ('intencion', _C2B_ES if lang == 'es' else _C2B_EN)):
        filas = _FILA_COOKIE[cual].findall(cuerpo)
        if len(filas) != 1:
            sys.exit(f'legal_textos3: cookies ({lang}): la fila «{cual}» sale {len(filas)} veces')
        cuerpo = cuerpo.replace(filas[0], filas[0] + '\n' + nueva, 1)
    D['cookies'] = t[:-1] + (cuerpo,)


def aplicar(ES, EN, E):
    """Cambia los cuerpos de las páginas (si TEXTOS3_DESDE tiene fecha), detrás de legal_textos2."""
    if not activo():
        return
    for slug, d in (('privacidad', PRIVACIDAD), ('terminos', TERMINOS), ('normas', NORMAS), ('eliminar-cuenta', ELIMINAR),
                    ('cookies', COOKIES)):
        _aplica_lista(ES, slug, 'es', d['es'])
        _aplica_lista(EN, slug, 'en', d['en'])
    _aplica_lista(ES, 'negocios', 'es', _negocios('es'))
    _aplica_lista(EN, 'negocios', 'en', _negocios('en'))
    for D, lang in ((ES, 'es'), (EN, 'en')):
        _fila_debajo(D, lang, 'favoritos', PP1[lang])
        _fila_debajo(D, lang, 'negocio', P18[lang])
        _fila_debajo(D, lang, 'denuncias', P24_25[lang])
        _filas_cookies(D, lang)


# ════════════════════════════════════════════════════════════════════════════
# HISTORIAL DE CAMBIOS: (slug, fecha, ES, EN), en el orden en que se leen.
# ════════════════════════════════════════════════════════════════════════════
def cambios():
    if not activo():
        return []
    f = fechas(TEXTOS3_DESDE)
    hoy_es, hoy_en = f['es'], f['en']
    return [
        ('terminos', f,
         f'Versión nueva ({VERSION_TERMINOS}), que te pedimos aceptar desde el {hoy_es}: te avisamos de los cambios 15 días '
         'antes, también por correo (6); qué pasa con tus bonos, sellos y reservas si un negocio deja Klendar o lo '
         'desactivamos y cuánto dura un código (3); sorteos si el negocio se va o borras tu cuenta (3 quinquies); «No vino» '
         'solo en eventos que guardan la plaza y si el negocio validó a alguien (3 nonies); aviso previo antes de suspender, '
         '«sin denuncias» solo desde tu cuenta, el apartado que se incumple y los tribunales (5 bis). Puntos de los negocios '
         '(3 decies): qué son, cómo se ganan y se pierden, cuándo caducan, deshacer en 10 minutos, quitar puntos con motivo, lo '
         'pendiente se aprueba solo a los 14 días, la baja del negocio no acorta tus puntos.',
         f'New version ({VERSION_TERMINOS}), which we ask you to accept from {hoy_en}: we tell you about changes 15 days '
         'before, also by email (6); what happens to your passes, stamps and bookings if a business leaves Klendar or we '
         'deactivate it, and how long a code lasts (3); giveaways if the business leaves or you delete your account (3d); '
         'no-shows only at events that hold your place and if the business validated someone (3h); prior warning before a '
         'suspension, “no reports” only from your account, the section breached and the courts (5a). Businesses\' points (3i): '
         'what they are, how they\'re earned and lost, when they expire, undoing within 10 minutes, taking points away with a '
         'reason, pending points approved automatically after 14 days, a business leaving doesn\'t shorten your points.'),
        ('privacidad', f,
         'Sitios sensibles: fuera de la app, también tu calendario, Google Wallet y Apple Wallet dicen solo «Tu plan», y las '
         'estadísticas de uso no dicen qué oferta ni qué negocio era; sus reseñas salen como «Persona usuaria» y no tienen '
         'sellos, bonos, cupones, regalos ni mensajes del negocio.',
         'Sensitive places: outside the app, your calendar, Google Wallet and Apple Wallet also only say “Your plan”, and usage '
         'statistics don\'t say which deal or business it was; their reviews are shown as “Anonymous user” and they have no '
         'stamps, passes, coupons, gifts or messages from the business.'),
        ('privacidad', f,
         'Sanciones a tu cuenta: qué guardamos y cuánto, también si eliminas la cuenta con una en vigor. Lo retirado tras una '
         'denuncia se guarda oculto 6 meses. Al eliminar la cuenta: los encargos por recoger se anulan, avisamos a los negocios '
         'de tus peticiones de grupo, te mandamos un correo de confirmación y guardamos una constancia 2 años.',
         'Sanctions on your account: what we keep and for how long, also if you delete your account with one in force. What '
         'is taken down after a report is kept hidden for 6 months. When you delete your account: pre-orders to be collected '
         'are cancelled, we tell businesses about your group requests, we send you a confirmation email and we keep a record '
         'for 2 years.'),
        ('privacidad', f,
         'Mensajes de tus favoritos y regalo de cumpleaños, apagados de serie. Ubicación para los avisos «Donde esté». El '
         'moderador y la traducción reciben el texto tal cual. Y más claro: registros a medias y correos sin confirmar, la '
         'huella por dispositivo, gustos de 1 a 5, la nota del encargo, la prueba gratis, el traspaso, las bases de los '
         'sorteos, las copias de seguridad, las sugerencias, los artistas, la foto de Google y «Descargar mis datos».',
         'Messages from your favourites and the birthday gift, off by default. Location for “Wherever I am” alerts. The '
         'moderator and translation receive the text as it is. And clearer: unfinished sign-ups and unconfirmed emails, '
         'fingerprint login per device, interests from 1 to 5, the pre-order note, the free trial, handovers, giveaway rules, '
         'backups, feedback, artists, the Google photo and “Download my data”.'),
        ('privacidad', f,
         'Programa de puntos: qué guardamos y qué ve el negocio (también a quién dio o quitó puntos, para corregir errores); '
         'el ticket decide los puntos por gasto; aviso propio en Ajustes y los de caducidad, siempre.',
         'Points programme: what we keep and what the business sees (including who it gave points to or took them from, to '
         'correct mistakes); the receipt decides points for spending; its own setting in Settings, and expiry notices, '
         'always.'),
        ('normas', f,
         'Reseñas: en los sitios sensibles salen como «Persona usuaria»; qué cuenta como «Cliente verificado» (también los '
         'puntos); como mucho 10 reseñas nuevas al día y las de cuentas de menos de 7 días esperan; la de quien entra en el '
         'equipo del negocio deja de verse; «Tus reseñas». Lo retirado se guarda oculto 6 meses. Qué puedes hacer con la '
         f'cuenta suspendida. «Tus denuncias». Se aplica desde el {hoy_es}.',
         'Reviews: at sensitive places they\'re shown as “Anonymous user”; what counts as “Verified customer” (points too); at '
         'most 10 new reviews a day, and those from accounts less than 7 days old wait; the review of someone who joins the '
         'business\'s team stops being shown; “Your reviews”. What is taken down is kept hidden for 6 months. What you can do '
         f'with a suspended account. “Your reports”. It applies from {hoy_en}.'),
        ('negocios', f,
         f'Versión {VERSION_NEGOCIOS}, que se aplica desde el {hoy_es}. Apartado 5: con la baja por Klendar con preaviso, el '
         'negocio sigue viéndose los 30 días, deja de cobrarse y se devuelve lo no usado; traspaso, eliminar y qué lleva la '
         'descarga. Apartado 4: una prueba gratis por NIF o dirección, desde que se verifica. Apartado 6: el motivo al '
         'desactivar una ficha y qué se anula; el negocio de un propietario suspendido vuelve solo el día que acaba la '
         'suspensión. Reclamar un negocio con propietario: aviso y 7 días. Sitios sensibles sin fidelización. Sorteos: bases '
         'fijas con NIF y contacto, qué pasa si el negocio se va, sin sorteos en negocios sanitarios. «Dar en el momento» sin '
         'tope, bonos en varios locales, la cola y los grupos.',
         f'Version {VERSION_NEGOCIOS}, which applies from {hoy_en}. Section 5: when Klendar ends the contract with notice, the '
         'business is still shown for the 30 days, charging stops and the unused part is refunded; handovers, deleting and '
         'what the download includes. Section 4: one free trial per tax ID or address, from verification. Section 6: the '
         'reason when a page is deactivated and what is cancelled; the business of a suspended owner comes back by itself on '
         'the day the suspension ends. Claiming a business with an owner: notice and 7 days. Sensitive places without loyalty '
         'features. Giveaways: fixed rules with tax ID and contact, what happens if the business leaves, no giveaways at '
         'healthcare businesses. “Give on the spot” without a limit, passes at several venues, the queue and groups.'),
        ('negocios', f,
         'Programa de puntos (3 quindecies): formas de darlos, topes, deshacer y quitar puntos, lo pendiente, qué pasa si lo '
         'apagas o te vas, qué ves de tus clientes.',
         'Points programme (3n): ways of giving them, limits, undoing and taking points away, pending points, what happens if '
         'you turn it off or leave, what you see of your customers.'),
        ('eliminar-cuenta', f,
         'Al eliminar la cuenta anulamos tus encargos por recoger y avisamos a los negocios (también de tus peticiones de '
         'grupo), te mandamos un correo de confirmación y, si eras RRPP, el local ve «RRPP eliminado». Se conservan una '
         'constancia de la eliminación (2 años), el código de una sanción en vigor (hasta su fin) y el registro de lo que '
         'cambió Klendar en tu cuenta (2 años). Tus puntos se pierden.',
         'When you delete your account we cancel your pre-orders to be collected and tell the businesses (also about your '
         'group requests), we send you a confirmation email and, if you were a promoter, the venue sees “Deleted promoter”. We '
         'keep a record of the deletion (2 years), the code of a sanction in force (until it ends) and the log of what Klendar '
         'changed on your account (2 years). Your points are lost.'),
        ('cookies', f,
         'El idioma, en los ocho de Klendar en toda la web. Claves que faltaban en la tabla: la lista de la puerta, lo validado '
         'sin conexión, las herramientas del local, el borrador del alta, lo que contestas antes de un código o una reserva y '
         'adónde volver al entrar; qué se borra al cerrar sesión.',
         'The language, among Klendar\'s eight, across the whole website. Keys missing from the table: the door list, what is '
         'validated offline, the venue\'s tools, the registration draft, what you answer before a code or a booking and where '
         'to go back to after logging in; what is deleted when you log out.'),
    ]
