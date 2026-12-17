# -*- coding: utf-8 -*-
"""Revisión general 2 de lo legal (RG2): lo legal dice lo que hace la app.

Iván aprobó el 17-12-2026 todas las propuestas del borrador
`docs/legal/BORRADOR_REVGEN2.md` de la app (RG2-1…RG2-31; el PDF «Textos
legales para aprobar (17-12)»), con las recomendaciones del PDF:
  · RG2-8 (Google Cloud Vision y Natural Language, DeepL, Open-Meteo) NO se
    publica: queda la regla de no encender ninguno sin publicar antes su línea.
  · RG2-20, opción a): nunca se cobra antes de que acabe la prueba
    (`trial_min_hours` = 0, migración 20261299803800 de la app). El texto de
    las condiciones ya lo dice («no se cobra nada hasta el día siguiente al
    último de la prueba»): no cambia.
  · RG2-22, con la frase de la devolución si la suspensión no estaba
    justificada (decisión de Iván; se hace a mano, RUNBOOK de la app).
  · RG2-27 son textos de pantalla (app y «Tu cuenta»), no de aquí.

Ninguna obliga a volver a aceptar nada: aclaran lo que ya hacía el código,
informan o favorecen. Los términos siguen en la versión 2026-12-15 (VERSION de
build_legal.py no cambia) y las condiciones para negocios en la 2026-12-15,
con su línea del historial y, como el 11-11, «Como aún no hay negocios usando
Klendar, se aplica al publicarse, sin los 15 días de aviso» (RG2-25; también
en las líneas del 10-12, 11-12 y 15-12 que se aplicaron el mismo día).

RG2-9 son correcciones de traducción (inglés aquí; francés en
legal_idiomas/fr.json): sin cambio del español; una línea «Corrección…» en el
historial de la privacidad y de las condiciones, sin «Última actualización»
propia (va el mismo día que lo demás).

Como `legal_textos3.py`: frases exactas (si una no está, o está dos veces,
para y dice cuál), una línea en el historial de cada página y «Última
actualización».
  · RG2_DESDE = None          → los textos de antes.
  · RG2_DESDE = 'AAAA-MM-DD'  → los textos nuevos.
"""
import re
import sys

from legal_ia import _aplica_lista, fechas

RG2_DESDE = '2026-12-17'


def activo():
    return bool(RG2_DESDE)


# ════════════════════════════════════════════════════════════════════════════
# PRIVACIDAD · RG2-1…RG2-7, RG2-9 (inglés), RG2-28 y RG2-31
# ════════════════════════════════════════════════════════════════════════════
APPLE_ES = (
    '\n  <li><strong>Apple</strong> (Apple Distribution International Ltd., Irlanda): en iPhone, los avisos llegan a través '
    'del servicio de notificaciones de Apple, que recibe el identificador de notificaciones del móvil y el aviso (en un sitio '
    'sensible, solo «Tienes un aviso de Klendar»). También, sin el código, la orden de quitarlo de la pantalla de bloqueo y de '
    'los widgets. Transferencia internacional amparada en el Marco de Privacidad de Datos UE-EE. UU. y en cláusulas '
    'contractuales tipo.</li>')
APPLE_EN = (
    '\n  <li><strong>Apple</strong> (Apple Distribution International Ltd., Ireland): on iPhone, notifications reach you '
    'through Apple\'s notification service, which receives the phone\'s notification identifier and the notification (at a '
    'sensitive place, only “You have a notification from Klendar”). Also, without the code, the instruction to remove it '
    'from the lock screen and the widgets. International transfer covered by the EU-US Data Privacy Framework and standard '
    'contractual clauses.</li>')

PRIVACIDAD = {
    'es': [
        # RG2-1
        ('<h2>2. Qué datos tratamos y para qué</h2>\n',
         '<h2>2. Qué datos tratamos y para qué</h2>\n'
         '<p>Algunas funciones de esta política se ponen en marcha poco a poco, y algunas solo en algunos negocios (por '
         'ejemplo, los sorteos, los encargos, las preguntas al reservar, el moderador automático o «¿Es tu negocio?» con un '
         'código). Mientras una función no te aparezca en la app ni en la web, no tratamos los datos de su fila.</p>\n'),
        # RG2-28 (fila «Cuenta de usuario», «Datos»)
        ('fecha y versión de aceptación de los términos</td><td>Crear y gestionar tu cuenta',
         'fecha y versión de aceptación de los términos; si a tu cuenta le falta la fecha de nacimiento, cuándo empezó el '
         'plazo para ponerla, cuándo acaba y qué avisos te hemos mandado (se borra al ponerla o con la cuenta)</td><td>Crear '
         'y gestionar tu cuenta'),
        # RG2-4 («Datos»)
        ('al cambiar el correo, la dirección anterior y la nueva</td>',
         'al cambiar el correo, la dirección anterior y la nueva. Y, para no mandarte dos veces el mismo correo, qué correo '
         'te hemos mandado y cuándo (sin su contenido)</td>'),
        # RG2-4 («Conservación»)
        ('que nos devolvió o que se marcó como spam. El registro de administración, 2 años</td>',
         'que nos devolvió o que se marcó como spam. El registro de administración, 2 años. Qué correo te mandamos y cuándo, '
         '400 días</td>'),
        # RG2-6
        ('Si pides que lo revisemos, guardamos tu nota y lo que decidimos, 90 días desde la decisión.',
         'Si pides que lo revisemos, guardamos tu nota y lo que decidimos, 90 días desde la decisión. Los avisos que te '
         'mandamos por ello, 120 días.'),
        # RG2-5
        ('que deja registrado cada acceso;',
         'que deja registrado cada acceso (ese registro, sin las respuestas, se guarda 12 meses);'),
        # RG2-31
        ('sin tu nombre ni tu foto, y avisamos al local de que lo has dejado</td>',
         'sin tu nombre ni tu foto. Si eliminas tu cuenta, avisamos al local en la app y a quien es propietario por correo, '
         'con tu nombre, que guardamos 7 días solo para ese aviso</td>'),
        # RG2-2
        ('<td>Consentimiento, revocable en cualquier momento</td><td>Hasta que revoques el permiso, cierres sesión o elimines '
         'la cuenta</td>',
         '<td>Consentimiento, revocable en cualquier momento</td><td>El permiso y el identificador del móvil: hasta que '
         'revoques el permiso, cierres sesión o elimines la cuenta (si un móvil pasa 9 meses sin abrir Klendar, borramos su '
         'identificador). Los avisos de tu bandeja de Notificaciones, 90 días; se borran antes si eliminas la cuenta.</td>'),
        # RG2-3 («Datos»)
        ('un equipo, un deportista o una competición. Para el «Gratis de lanzamiento»',
         'un equipo, un deportista o una competición; y, si administración cambia la persona propietaria del negocio, quién '
         'lo era, quién lo es, el motivo y cuándo (el motivo lo ven las dos personas). Para el «Gratis de lanzamiento»'),
        # RG2-3 («Conservación»)
        ('quién lo eliminó y cifras sin datos personales)</td></tr>',
         'quién lo eliminó y cifras sin datos personales). El registro de un cambio de propietario hecho por administración, '
         'mientras exista el negocio.</td></tr>'),
        # RG2-7
        ('Puede tratar datos fuera de la Unión Europea, con cláusulas contractuales tipo y el Marco de Privacidad de Datos '
         'UE-EE. UU.</li>',
         'Puede tratar datos fuera de la Unión Europea, con cláusulas contractuales tipo y el Marco de Privacidad de Datos '
         'UE-EE. UU.</li>' + APPLE_ES),
        # RG2-28 (apartado 4, Menores)
        ('En «Un último paso» también puedes eliminarla al momento.</p>',
         'En «Un último paso» también puedes eliminarla al momento. Si tu cuenta es de antes de que pidiéramos la fecha y aún '
         'no la tiene, no puedes reservar, conseguir códigos, opinar ni guardar nada hasta ponerla. Tienes 30 días: te '
         'avisamos por correo al empezar, 7 días antes y 1 día antes, y si no la pones eliminamos la cuenta como si la '
         'eliminaras tú. Si eres propietario de un negocio, no la eliminamos sin revisarlo antes contigo.</p>'),
    ],
    'en': [
        ('<h2>2. What we process and why</h2>\n',
         '<h2>2. What we process and why</h2>\n'
         '<p>Some features in this policy are being switched on gradually, and some only at some businesses (for example, '
         'giveaways, pre-orders, booking questions, the automatic moderator or “Is this your business?” with a code). As '
         'long as a feature doesn\'t appear for you in the app or on the website, we don\'t process the data in its '
         'row.</p>\n'),
        ('date and version of the terms you accepted</td><td>Create and manage your account',
         'date and version of the terms you accepted; if your account is missing your date of birth, when the period to add '
         'it started, when it ends and which notices we\'ve sent you (deleted when you add it or with the account)</td>'
         '<td>Create and manage your account'),
        ('when you change your email, the old and the new address</td>',
         'when you change your email, the old and the new address. And, so we don\'t send you the same email twice, which '
         'email we\'ve sent you and when (without its content)</td>'),
        ('that bounced or was marked as spam. The admin log, 2 years</td>',
         'that bounced or was marked as spam. The admin log, 2 years. Which email we sent you and when, 400 days</td>'),
        ('If you ask us to review one, we keep your note and what we decide, for 90 days from the decision.',
         'If you ask us to review one, we keep your note and what we decide, for 90 days from the decision. The notices we '
         'send you about it, 120 days.'),
        ('which logs every access;',
         'which logs every access (that log, without the answers, is kept for 12 months);'),
        ('without your name or photo, and we tell the venue that you\'ve left</td>',
         'without your name or photo. If you delete your account, we tell the venue in the app and its owner by email, with '
         'your name, which we keep for 7 days only for that notice</td>'),
        ('<td>Consent, revocable at any time</td><td>Until you revoke the permission, log out or delete the account</td>',
         '<td>Consent, revocable at any time</td><td>The permission and the phone\'s identifier: until you revoke the '
         'permission, log out or delete the account (if a phone goes 9 months without opening Klendar, we delete its '
         'identifier). The notifications in your Notifications inbox, 90 days; they\'re deleted earlier if you delete the '
         'account.</td>'),
        ('for a team, an athlete or a competition. For the launch free period',
         'for a team, an athlete or a competition; and, if Klendar\'s admin team changes the business\'s owner, who it was, '
         'who it is now, the reason and when (both people see the reason). For the launch free period'),
        ('who deleted it and figures without personal data) for 6 years</td></tr>',
         'who deleted it and figures without personal data) for 6 years. The record of a change of owner made by Klendar\'s '
         'admin team, while the business exists.</td></tr>'),
        ('It may process data outside the European Union, with standard contractual clauses and the EU-US Data Privacy '
         'Framework.</li>',
         'It may process data outside the European Union, with standard contractual clauses and the EU-US Data Privacy '
         'Framework.</li>' + APPLE_EN),
        ('In “One last step” you can also delete it straight away.</p>',
         'In “One last step” you can also delete it straight away. If your account is from before we asked for the date and '
         'it still doesn\'t have one, you can\'t book, get codes, leave reviews or save anything until you add it. You have '
         '30 days: we email you when they start, 7 days before and 1 day before, and if you don\'t add it we delete the '
         'account as if you had deleted it yourself. If you own a business, we don\'t delete it without reviewing it with you '
         'first.</p>'),
        # RG2-9.1: «18 or over», como el resto del inglés (corrección de traducción).
        ('Let you use Klendar without an account only if you are over 18</td><td>Legitimate interest (Klendar is only for '
         'over-18s)</td>',
         'Let you use Klendar without an account only if you are 18 or over</td><td>Legitimate interest (Klendar is only for '
         'people aged 18 or over)</td>'),
    ],
}


# ════════════════════════════════════════════════════════════════════════════
# TÉRMINOS · RG2-29 y RG2-30 (solo informan: sin versión nueva)
# ════════════════════════════════════════════════════════════════════════════
TERMINOS = {
    'es': [
        ('Si detectamos una cuenta de alguien menor de 18 años, la eliminamos. Algunas ofertas',
         'Si detectamos una cuenta de alguien menor de 18 años, la eliminamos. Una cuenta sin fecha de nacimiento no puede '
         'usar Klendar hasta ponerla; si no la pone en 30 días desde que se lo pedimos, la eliminamos (te avisamos antes, 7 '
         'días y 1 día antes). Algunas ofertas'),
        ('lo que tuvieras pausado por la suspensión (por ejemplo, tu negocio) vuelve a verse.',
         'lo que tuvieras pausado por la suspensión (por ejemplo, tu negocio) vuelve a verse. Mientras dura, si eres del '
         'equipo de un negocio o RRPP de un local, tampoco puedes ver ni usar nada de él.'),
    ],
    'en': [
        ('If we detect an account belonging to someone under 18, we delete it. Some offers',
         'If we detect an account belonging to someone under 18, we delete it. An account without a date of birth can\'t use '
         'Klendar until it\'s added; if it isn\'t added within 30 days of us asking for it, we delete it (we let you know '
         'beforehand, 7 days and 1 day before). Some offers'),
        ('whatever you had paused because of the suspension (for example, your business) is shown again.',
         'whatever you had paused because of the suspension (for example, your business) is shown again. While it lasts, if '
         'you\'re on a business\'s team or a promoter for a venue, you can\'t see or use anything of it either.'),
    ],
}


# ════════════════════════════════════════════════════════════════════════════
# CONDICIONES PARA NEGOCIOS · RG2-15…RG2-19, RG2-21…RG2-24, RG2-26, RG2-30 y
# RG2-9 (inglés). RG2-20: sin cambio de texto (ver arriba). RG2-25: historial.
# ════════════════════════════════════════════════════════════════════════════
NEGOCIOS = {
    'es': [
        # RG2-18 y RG2-30 (apartado 1)
        ('Empleados y encargados ven y validan; dar algo con «Dar en el momento», solo el propietario y los encargados. El '
         'propietario responde de las acciones de su equipo.</li>',
         'Empleados y encargados ven y validan, y pueden dar sellos y usos de bono con «Dar en el momento»; dar «algo del '
         'momento» (un texto libre), solo el propietario y los encargados. El propietario responde de las acciones de su '
         'equipo. Si Klendar suspende o cierra la cuenta de alguien de tu equipo o de uno de tus RRPP, mientras dure no puede '
         'ver ni hacer nada en tu Negocio; sigue en tu equipo y, cuando termina o se anula, todo vuelve solo.</li>'),
        # RG2-19
        ('Hay una excepción, lo único que se decide sin una persona:',
         'Cuando Klendar la tenga activada, hay una excepción, lo único que se decide sin una persona:'),
        ('desde que le avisamos de la reclamación sin que se oponga; quien era propietario',
         'desde que le avisamos de la reclamación sin que se oponga (y otras comprobaciones contra abusos, como que el correo '
         'de la ficha no haya cambiado en los últimos 30 días); quien era propietario'),
        # RG2-26.4 (apartado 3)
        ('entonces Klendar avisa a cada persona y a la lista de espera.</li>',
         'entonces Klendar avisa a cada persona y a la lista de espera.</li>\n'
         '  <li>Si pausa una publicación, deja de verse, pero las reservas y los códigos ya dados siguen valiendo y debe '
         'honrarlos.</li>'),
        # RG2-17 (3 bis)
        ('Si deja de tener cuenta de entidad, la suscripción anterior no se reactiva sola.</p>',
         'Si deja de tener cuenta de entidad, pasa a las reglas de cualquier Negocio: conserva la prueba o el «Gratis de '
         'lanzamiento» que le quedara y, si no le queda nada, tiene 7 días para elegir cómo pagar. Le avisamos al momento, 1 '
         'día antes y el día que se bloquea (apartado 4 bis). La suscripción anterior no se reactiva sola.</p>'),
        # RG2-15 (3 septies)
        ('<li>Con el negocio bloqueado (apartado 4 bis) no se puede dar nada con «Dar en el momento» (ni sellos, ni usos de '
         'bono, ni algo del momento); los bonos y premios que tus clientes ya tienen siguen valiendo.</li>',
         '<li>Con el negocio bloqueado (apartado 4 bis) no se pueden dar sellos, puntos ni «algo del momento» con «Dar en el '
         'momento»; sí se puede descontar un uso de un bono que la persona ya tiene. Los bonos y premios que tus clientes ya '
         'tienen siguen valiendo.</li>'),
        # RG2-26.6 (3 terdecies y 3 quaterdecies)
        ('<p>Si activas Encargos, tus clientes pueden',
         '<p>Cuando Klendar la tenga activada, si activas Encargos, tus clientes pueden'),
        ('<p>Puedes hacer las preguntas que quieras a quien reserva un evento.',
         '<p>Cuando Klendar la tenga activada, puedes hacer las preguntas que quieras a quien reserva un evento.'),
        # RG2-16 (apartado 4)
        ('si ya la tuvo antes (también con otro alta), no hay otra y puede elegir cómo pagar desde ese día (se le avisa).',
         'si ya la tuvo antes (también con otro alta), no hay otra: tiene 7 días desde el día en que lo verificamos para '
         'elegir cómo pagar. Le avisamos al momento, 1 día antes y el día que se bloquea (apartado 4 bis).'),
        # RG2-26.1
        ('podemos dar a los negocios más tiempo gratis («Gratis de lanzamiento»)',
         'podemos dar a los negocios más tiempo gratis, en lugar de la prueba («Gratis de lanzamiento»)'),
        ('<strong>al menos un mes de antelación</strong> el día en que termina',
         '<strong>al menos 30 días de antelación</strong> el día en que termina'),
        # RG2-21 (apartado 5)
        ('<p>El plan es mensual (o anual, si se elige así) y se renueva automáticamente, <strong>sin permanencia</strong>.</p>',
         '<p>El plan es mensual (o anual, si se elige así), <strong>sin permanencia</strong>. Con tarjeta o domiciliación se '
         'renueva automáticamente; con transferencia, hay que pagar cada periodo antes de que acabe el anterior (si no, se '
         'aplica el apartado 4 bis).</p>'),
        # RG2-26.2
        ('que es <strong>como mucho 6 meses</strong> por pausa. Mientras dura:',
         'que es <strong>como mucho 6 meses</strong> por pausa. Se puede pausar un plan pagado; la prueba y el «Gratis de '
         'lanzamiento», no. Mientras dura:'),
        # RG2-26.3
        ('el negocio sigue viéndose y funcionando como siempre, salvo que desde el aviso',
         'el negocio sigue viéndose y funcionando como siempre (si ya estaba bloqueado por un pago pendiente, sigue '
         'bloqueado), salvo que desde el aviso'),
        # RG2-23
        ('puedes pedirnos lo que la ley nos obligue a conservar (por ejemplo, las facturas).</p>',
         'puedes pedirnos lo que la ley nos obligue a conservar (por ejemplo, las facturas). En estos casos no se devuelve lo '
         'ya pagado, salvo que la ley obligue a otra cosa.</p>'),
        # RG2-22 (al final del apartado 6)
        ('si la anulamos porque fue un error, el negocio vuelve a verse en el momento.</p>\n',
         'si la anulamos porque fue un error, el negocio vuelve a verse en el momento.</p>\n'
         '<p>La suspensión o la desactivación decididas por Klendar por un incumplimiento no paran la suscripción: el plan se '
         'sigue cobrando y no se devuelve ese tiempo, salvo que el Negocio lo pause o lo cancele (apartado 5). Si la anulamos '
         'porque no estaba justificada, le devolvemos la parte de ese tiempo.</p>\n'),
        # RG2-26.5 (apartado 7)
        ('quién gana sus sorteos, el contacto que le da',
         'quién gana sus sorteos, a quién ha dado puntos (también los pendientes de aprobar) y a quién ha dado algo con «Dar '
         'en el momento», el contacto que le da'),
        # RG2-24
        ('Klendar conserva solo lo que exige la ley (la facturación) y un registro mínimo (nombre del negocio',
         'Klendar conserva solo lo que exige la ley (la facturación) y, durante 6 años, un registro mínimo (nombre del '
         'negocio'),
    ],
    'en': [
        ('Staff and managers see and validate; giving something with “Give on the spot”, only the owner and managers. The '
         'owner is responsible for the actions of their team.</li>',
         'Staff and managers see and validate, and can give stamps and pass uses with “Give on the spot”; giving “Something '
         'on the spot” (free text), only the owner and managers. The owner is responsible for the actions of their team. If '
         'Klendar suspends or closes the account of someone on your team or of one of your promoters, while it lasts they '
         'can\'t see or do anything in your Business; they stay on your team and, when it ends or is cancelled, everything '
         'comes back by itself.</li>'),
        ('There is one exception, the only thing decided without a person:',
         'Once Klendar has it switched on, there is one exception, the only thing decided without a person:'),
        ('since we told them about the claim without them objecting; the previous owner',
         'since we told them about the claim without them objecting (and other anti-abuse checks, such as the page\'s email '
         'not having changed in the last 30 days); the previous owner'),
        ('then Klendar tells each person and the waiting list.</li>',
         'then Klendar tells each person and the waiting list.</li>\n'
         '  <li>If it pauses a publication, it stops being shown, but the bookings and codes already given remain valid and '
         'it must honour them.</li>'),
        ('If it stops having an organisation account, the previous subscription doesn\'t restart on its own.</p>',
         'If it stops having an organisation account, the rules for any Business apply: it keeps whatever trial or “Launch, '
         'free” period it had left and, if it has nothing left, it has 7 days to choose how to pay. We notify it straight '
         'away, 1 day before and on the day it\'s blocked (section 4a). The previous subscription doesn\'t restart on its '
         'own.</p>'),
        ('<li>With your business blocked (section 4a) nothing can be given with “Give on the spot” (no stamps, no pass uses '
         'and nothing on the spot); the passes and rewards your customers already have remain valid.</li>',
         '<li>With your business blocked (section 4a) no stamps, points or “Something on the spot” can be given with “Give '
         'on the spot”; a use of a pass the person already has can be recorded. The passes and rewards your customers '
         'already have remain valid.</li>'),
        ('<p>If you turn on Pre-orders, your customers can',
         '<p>Once Klendar has it switched on, if you turn on Pre-orders, your customers can'),
        ('<p>You may ask the questions you want to people booking an event.',
         '<p>Once Klendar has it switched on, you may ask the questions you want to people booking an event.'),
        ('if it already had one before (also with another registration), there isn\'t another and it can choose how to pay '
         'from that day (it\'s told).',
         'if it already had one before (also with another registration), there isn\'t another: it has 7 days from the day we '
         'verify it to choose how to pay. We notify it straight away, 1 day before and on the day it\'s blocked (section '
         '4a).'),
        ('we may give businesses more free time (“Launch, free”)',
         'we may give businesses more free time, instead of the trial (“Launch, free”)'),
        ('<strong>at least one month in advance</strong>', '<strong>at least 30 days in advance</strong>'),
        ('<p>The plan is monthly (or yearly, if chosen) and renews automatically, <strong>with no minimum term</strong>.</p>',
         '<p>The plan is monthly (or yearly, if chosen), <strong>with no minimum term</strong>. With a card or direct debit '
         'it renews automatically; with a bank transfer, each period has to be paid before the previous one ends (otherwise '
         'section 4a applies).</p>'),
        ('which is <strong>at most 6 months</strong> per pause. While it lasts:',
         'which is <strong>at most 6 months</strong> per pause. A paid plan can be paused; the trial and “Launch, free” '
         'can\'t. While it lasts:'),
        ('the business is still shown and works as usual, except that from the notice',
         'the business is still shown and works as usual (if it was already blocked for a pending payment, it stays '
         'blocked), except that from the notice'),
        ('you can ask us for what the law requires us to keep (for example, invoices).</p>',
         'you can ask us for what the law requires us to keep (for example, invoices). In these cases what has already been '
         'paid isn\'t refunded, unless the law requires otherwise.</p>'),
        ('if we cancel it because it was a mistake, the business is shown again straight away.</p>\n',
         'if we cancel it because it was a mistake, the business is shown again straight away.</p>\n'
         '<p>Suspension or deactivation decided by Klendar for a breach doesn\'t stop the subscription: the plan is still '
         'charged and that time isn\'t refunded, unless the Business pauses or cancels it (section 5). If we cancel it because '
         'it wasn\'t justified, we refund the part for that time.</p>\n'),
        ('who wins its giveaways, the contact details given',
         'who wins its giveaways, who it has given points to (including those pending approval) and who it has given '
         'something to with “Give on the spot”, the contact details given'),
        ('Klendar only keeps what the law requires (invoicing) and a minimal record (business name',
         'Klendar only keeps what the law requires (invoicing) and, for 6 years, a minimal record (business name'),
        # RG2-9.4: la «baja» es «leaving» en el resto del texto (corrección de traducción).
        ('(closure, pause, block or suspension)', '(leaving, pause, block or suspension)'),
    ],
}


# ════════════════════════════════════════════════════════════════════════════
# ELIMINAR TU CUENTA · RG2-14
# ════════════════════════════════════════════════════════════════════════════
ELIMINAR = {
    'es': [
        ('(sale «RRPP eliminado»). Avisamos al local de que lo has dejado.</li>',
         '(sale «RRPP eliminado»). Avisamos al local de que lo has dejado (en la app y, a quien es propietario, por correo, '
         'con tu nombre, que guardamos 7 días solo para eso).</li>\n'
         '  <li>Si eres del equipo de un negocio (encargado o empleado), dejas de serlo y se lo avisamos a quien lo gestiona '
         'en la app y, al propietario, también por correo. Para ese correo guardamos tu nombre 7 días.</li>\n'
         '  <li>Tu historial de consentimientos.</li>'),
        ('→ Iniciar sesión con Apple).</li>\n</ul>',
         '→ Iniciar sesión con Apple).</li>\n'
         '  <li>Si tienes permisos de administración de Klendar, antes tienen que quitártelos.</li>\n</ul>'),
    ],
    'en': [
        ('(it shows “Deleted promoter”). We tell the venue that you\'ve left.</li>',
         '(it shows “Deleted promoter”). We tell the venue that you\'ve left (in the app and, to its owner, by email, with '
         'your name, which we keep for 7 days only for that).</li>\n'
         '  <li>If you\'re on a business\'s team (manager or staff), you stop being on it and we tell whoever manages it in '
         'the app and the owner also by email. For that email we keep your name for 7 days.</li>\n'
         '  <li>Your consent history.</li>'),
        ('→ Sign in with Apple).</li>\n</ul>',
         '→ Sign in with Apple).</li>\n'
         '  <li>If you have Klendar admin permissions, they have to be removed first.</li>\n</ul>'),
    ],
}


# ════════════════════════════════════════════════════════════════════════════
# COOKIES · RG2-10, RG2-12 y RG2-13 (RG2-11: el código ya borra al salir lo que
# el texto dice; las filas nuevas dicen «hasta que cierres sesión»)
# ════════════════════════════════════════════════════════════════════════════
def _f(*celdas):
    return '<tr>' + ''.join(f'<td>{c}</td>' for c in celdas) + '</tr>'


# Filas nuevas, cada una detrás de la fila que se nombra (la clave de _FILA_COOKIE).
FILAS_COOKIES = {
    'es': [
        ('lang', _f('<code>klendar_lang_auto</code>, <code>klendar_lang_sug</code>', 'Todo klendar.app (almacenamiento local)',
                    'Que elegiste «El del navegador» como idioma, y que ya te sugerimos el idioma de tu navegador (para no '
                    'repetirlo)', 'Hasta que elijas otro idioma o borres los datos del navegador',
                    'Preferencia elegida por ti / Técnica')),
        ('lang', _f('<code>klendar.sb</code>', 'Todo klendar.app (almacenamiento local)',
                    'A qué base de datos de Klendar apunta la web, para borrar sesiones que no son de ella',
                    'Hasta que borres los datos del navegador', 'Técnica (seguridad)')),
        ('adminnav', _f('<code>klendar.admin.bandeja.filtro</code>', 'Administración (almacenamiento local)',
                        'El filtro de la bandeja', 'Hasta que lo cambies', 'Preferencia elegida por ti')),
        ('contacto', _f('<code>klendar.preguntas.faltan.…</code>, <code>kl.mes.cambio</code>, <code>kl-dia-flecha</code>',
                        '«Tu cuenta» y el calendario (almacenamiento de sesión)',
                        'Respuestas a las preguntas al reservar que aún no han llegado al negocio, y el mes o el día que '
                        'elegiste en el calendario', 'Hasta usarlo o cerrar la pestaña', 'Técnica')),
        ('alta', _f('<code>klendar.medias.…</code>', 'Panel del negocio, «Publicar algo» (almacenamiento local)',
                    'Lo que llevas escrito de una publicación nueva que aún no has guardado, para seguir donde lo dejaste',
                    'Hasta que la guardes, la descartes o cierres sesión', 'Técnica')),
        ('alta', _f('<code>klendar.fechasPendientes.…</code>', 'Panel del negocio (almacenamiento local)',
                    'Las «otras fechas» de una publicación que faltan por crear si algo falló a medias',
                    'Hasta que se crean o cierras sesión', 'Técnica')),
        ('alta', _f('<code>klendar.aforo.pendiente</code>', 'Panel del negocio, puerta (almacenamiento local)',
                    'Las entradas y salidas del aforo que aún no se han enviado por falta de red (solo cifras)',
                    'Hasta que se envían o cierras sesión, 6 horas como mucho', 'Técnica')),
        ('explorar', _f('<code>klendar.mapa.camara</code>', 'Mapas de Explorar (almacenamiento de sesión)',
                        'Dónde dejaste el mapa (centro y zoom), para volver ahí', '30 minutos, o hasta cerrar la pestaña',
                        'Técnica')),
        ('avisosesion', _f('<code>klendar.lluvia</code>, <code>klendar.barraApp</code>, <code>klendar.atajosNota</code>, '
                           '<code>klendar.terminos_proximos</code>, <code>klendar.primer_codigo.…</code>',
                           'Descubre, Explorar, páginas públicas y «Tu cuenta» (almacenamiento local)',
                           'Que ya te enseñamos un aviso o una nota (la lluvia de hoy, la barra «Abrir en la app», los atajos '
                           'del buscador, los términos nuevos, tu primer código), para no repetirlo',
                           'Lluvia: hasta el día siguiente. Barra de la app: 7 días. El resto, hasta que borres los datos del '
                           'navegador', 'Técnica')),
        ('codigos', _f('<code>klendar_cuenta_completa</code>', '«Tu cuenta» y panel (almacenamiento local)',
                       'El identificador de la última cuenta que este navegador vio con el alta completa, para dejarla entrar '
                       'sin conexión', 'Hasta que cierres sesión', 'Técnica')),
    ],
    'en': [
        ('lang', _f('<code>klendar_lang_auto</code>, <code>klendar_lang_sug</code>', 'All of klendar.app (local storage)',
                    'That you chose “Browser language” as your language, and that we\'ve already suggested your browser\'s '
                    'language (so as not to repeat it)', 'Until you choose another language or clear your browser data',
                    'Preference you chose / Technical')),
        ('lang', _f('<code>klendar.sb</code>', 'All of klendar.app (local storage)',
                    'Which Klendar database the website points to, to delete sessions that don\'t belong to it',
                    'Until you clear your browser data', 'Technical (security)')),
        ('adminnav', _f('<code>klendar.admin.bandeja.filtro</code>', 'Admin (local storage)', 'The inbox filter',
                        'Until you change it', 'Preference you chose')),
        ('contacto', _f('<code>klendar.preguntas.faltan.…</code>, <code>kl.mes.cambio</code>, <code>kl-dia-flecha</code>',
                        '“Your account” and the calendar (session storage)',
                        'Answers to booking questions that haven\'t reached the business yet, and the month or day you chose '
                        'in the calendar', 'Until it\'s used or you close the tab', 'Technical')),
        ('alta', _f('<code>klendar.medias.…</code>', 'Business dashboard, “Publish something” (local storage)',
                    'What you\'ve written so far of a new publication you haven\'t saved yet, to carry on where you left off',
                    'Until you save it, discard it or log out', 'Technical')),
        ('alta', _f('<code>klendar.fechasPendientes.…</code>', 'Business dashboard (local storage)',
                    'The “other dates” of a publication still to be created if something failed halfway',
                    'Until they\'re created or you log out', 'Technical')),
        ('alta', _f('<code>klendar.aforo.pendiente</code>', 'Business dashboard, door (local storage)',
                    'Capacity entries and exits not yet sent because there was no connection (numbers only)',
                    'Until they\'re sent or you log out, 6 hours at most', 'Technical')),
        ('explorar', _f('<code>klendar.mapa.camara</code>', 'Maps in Explore (session storage)',
                        'Where you left the map (centre and zoom), to go back there', '30 minutes, or until you close the tab',
                        'Technical')),
        ('avisosesion', _f('<code>klendar.lluvia</code>, <code>klendar.barraApp</code>, <code>klendar.atajosNota</code>, '
                           '<code>klendar.terminos_proximos</code>, <code>klendar.primer_codigo.…</code>',
                           'Discover, Explore, public pages and “Your account” (local storage)',
                           'That we\'ve already shown you a notice or a note (today\'s rain, the “Open in the app” bar, the '
                           'search shortcuts, the new terms, your first code), so as not to repeat it',
                           'Rain: until the next day. App bar: 7 days. The rest, until you clear your browser data',
                           'Technical')),
        ('codigos', _f('<code>klendar_cuenta_completa</code>', '“Your account” and business dashboard (local storage)',
                       'The identifier of the last account this browser saw with registration complete, to let it in '
                       'offline', 'Until you log out', 'Technical')),
    ],
}
_FILA_COOKIE = {
    'lang': re.compile(r'<tr><td><code>klendar_lang</code></td>.*?</tr>'),
    'adminnav': re.compile(r'<tr><td><code>klendar\.admin\.nav\.sistema</code>.*?</tr>'),
    'contacto': re.compile(r'<tr><td><code>klendar\.contacto</code>.*?</tr>'),
    'alta': re.compile(r'<tr><td><code>klendar\.altaBorrador\.…</code></td>.*?</tr>'),
    'explorar': re.compile(r'<tr><td><code>klendar\.explorar</code></td>.*?</tr>'),
    'avisosesion': re.compile(r'<tr><td><code>klendar\.aviso\.sesion</code></td>.*?</tr>'),
    'codigos': re.compile(r'<tr><td><code>klendar\.codigos\.…</code></td>.*?</tr>'),
}

COOKIES = {
    'es': [
        # RG2-12
        ('<tr><td><code>klendar.sorteosWeb</code></td><td>Todo klendar.app (almacenamiento de sesión)</td><td>Recordar si '
         'los sorteos están encendidos, para no preguntarlo en cada página (con ellos apagados, sus avisos no cuentan en la '
         'campana)</td><td>Hasta cerrar la pestaña</td><td>Técnica</td></tr>\n', ''),
        # RG2-13.5
        ('<tr><td><code>sb-…-auth-token</code></td><td>«Tu cuenta» y panel (almacenamiento local)</td>',
         '<tr><td><code>sb-…-auth-token</code></td><td>Todo klendar.app (almacenamiento local)</td>'),
        # RG2-13.2
        ('que la vuelta de Google llega al mismo navegador en el que empezaste a entrar (PKCE)',
         'que la vuelta de Google o del enlace del correo llega al mismo navegador en el que empezaste (PKCE)'),
        # RG2-10 (fila de klendar.herr.…)
        ('Una copia del estado de las herramientas del local, para que la pantalla no salte mientras llega lo de ahora</td>',
         'Una copia del estado de las herramientas del local, para que la pantalla no salte mientras llega lo de ahora, y '
         'cuántas veces abres cada herramienta de ese local («Lo que más usas»), solo en este navegador</td>'),
        # RG2-13.6
        ('<tr><td><code>klendar.cerca</code></td><td>Descubre, Explorar y las fichas (almacenamiento local)</td>',
         '<tr><td><code>klendar.cerca</code></td><td>Descubre, Explorar, las fichas, Grupos, Partidos y las guías '
         '(almacenamiento local)</td>'),
        ('si tu navegador ya nos ha dado permiso de ubicación, al abrir Descubre o Explorar, para ordenar por cercanía',
         'si tu navegador ya nos ha dado permiso de ubicación, al abrir Descubre, Explorar, Grupos, Partidos o una guía, para '
         'ordenar por cercanía'),
        # RG2-13.1
        ('<td>Hasta que las borres (una o todas)</td>', '<td>Hasta que las borres (una o todas) o cierres sesión</td>'),
        # RG2-13.7
        ('solo guarda «off»</td><td>Preferencia elegida por ti</td>',
         'solo guarda «off»</td><td>Técnica (el orden de Descubre; puedes apagarla)</td>'),
        # RG2-10 (fila de la verificación en dos pasos)
        ('<tr><td>marca de verificación en dos pasos</td>',
         '<tr><td><code>kl_admin_mfa_luego</code>, <code>kl_admin_login_nuevo</code></td>'),
        # RG2-13.3
        ('Recibe tu dirección IP, como cualquier web que visitas, y no guarda cookies:',
         'Recibe tu dirección IP, como cualquier web que visitas, y no guarda cookies (Mapbox sí guarda en el navegador el '
         'identificador de 24 horas de la tabla):'),
        # RG2-13.4
        ('La única excepción es la librería de los mapas (Mapbox GL JS), que tu navegador descarga de api.mapbox.com solo '
         'cuando abres un mapa.',
         'Las únicas excepciones son la librería de los mapas (Mapbox GL JS, de api.mapbox.com, al abrir un mapa) y la de la '
         'comprobación anti-robots (de challenges.cloudflare.com, solo en las pantallas que la usan).'),
        # RG2-13.1 («Cómo borrarlo»)
        ('Al cerrar sesión se borran la sesión, la copia de tus códigos, tus gustos, lo del panel',
         'Al cerrar sesión se borran la sesión, la copia de tus códigos, tus gustos, tus búsquedas recientes, lo del panel'),
    ],
    'en': [
        ('<tr><td><code>klendar.sorteosWeb</code></td><td>All of klendar.app (session storage)</td><td>Remember whether '
         'giveaways are on, so it isn\'t asked on every page (when they are off, their notifications don\'t count in the '
         'bell)</td><td>Until you close the tab</td><td>Technical</td></tr>\n', ''),
        ('<tr><td><code>sb-…-auth-token</code></td><td>“Your account” and business dashboard (local storage)</td>',
         '<tr><td><code>sb-…-auth-token</code></td><td>All of klendar.app (local storage)</td>'),
        ('that the return from Google reaches the same browser where you started logging in (PKCE)',
         'that the return from Google or from the email link reaches the same browser where you started (PKCE)'),
        ('A copy of the state of the venue\'s tools, so the screen doesn\'t jump while the current data arrives</td>',
         'A copy of the state of the venue\'s tools, so the screen doesn\'t jump while the current data arrives, and how many '
         'times you open each of that venue\'s tools (“What you use most”), only in this browser</td>'),
        ('<tr><td><code>klendar.cerca</code></td><td>Discover, Explore and publication pages (local storage)</td>',
         '<tr><td><code>klendar.cerca</code></td><td>Discover, Explore, publication pages, Groups, Matches and the guides '
         '(local storage)</td>'),
        ('if your browser has already given us location permission, when you open Discover or Explore, to sort by distance',
         'if your browser has already given us location permission, when you open Discover, Explore, Groups, Matches or a '
         'guide, to sort by distance'),
        ('<td>Until you clear them (one or all)</td>', '<td>Until you clear them (one or all) or log out</td>'),
        ('it only stores “off”</td><td>Preference you chose</td>',
         'it only stores “off”</td><td>Technical (the order of Discover; you can turn it off)</td>'),
        ('<tr><td>two-step verification flag</td>',
         '<tr><td><code>kl_admin_mfa_luego</code>, <code>kl_admin_login_nuevo</code></td>'),
        ('It receives your IP address, like any website you visit, and sets no cookies:',
         'It receives your IP address, like any website you visit, and sets no cookies (Mapbox does store the 24-hour '
         'identifier in the table in your browser):'),
        ('The only exception is the map library (Mapbox GL JS), which your browser downloads from api.mapbox.com only when '
         'you open a map.',
         'The only exceptions are the map library (Mapbox GL JS, from api.mapbox.com, when you open a map) and the anti-bot '
         'check one (from challenges.cloudflare.com, only on the screens that use it).'),
        ('When you log out, your session, the copy of your codes, your interests, the dashboard data',
         'When you log out, your session, the copy of your codes, your interests, your recent searches, the dashboard data'),
    ],
}


def _filas_cookies(D, lang):
    t = D['cookies']
    cuerpo = t[-1]
    for cual, nueva in reversed(FILAS_COOKIES[lang]):
        filas = _FILA_COOKIE[cual].findall(cuerpo)
        if len(filas) != 1:
            sys.exit(f'legal_rg2: cookies ({lang}): la fila «{cual}» sale {len(filas)} veces')
        cuerpo = cuerpo.replace(filas[0], filas[0] + '\n' + nueva, 1)
    D['cookies'] = t[:-1] + (cuerpo,)


def aplicar(ES, EN, E):
    """Cambia los cuerpos de las páginas (si RG2_DESDE tiene fecha), detrás de legal_textos3."""
    if not activo():
        return
    for slug, d in (('privacidad', PRIVACIDAD), ('terminos', TERMINOS), ('negocios', NEGOCIOS),
                    ('eliminar-cuenta', ELIMINAR), ('cookies', COOKIES)):
        _aplica_lista(ES, slug, 'es', d['es'])
        _aplica_lista(EN, slug, 'en', d['en'])
    for D, lang in ((ES, 'es'), (EN, 'en')):
        _filas_cookies(D, lang)


# ════════════════════════════════════════════════════════════════════════════
# HISTORIAL DE CAMBIOS: (slug, fecha, ES, EN), en el orden en que se leen.
# ════════════════════════════════════════════════════════════════════════════
SIN_AVISO = {'es': 'Como aún no hay negocios usando Klendar, se aplica al publicarse, sin los 15 días de aviso.',
             'en': 'As no businesses are using Klendar yet, it applies on publication, without the 15 days\' notice.'}


def cambios():
    if not activo():
        return []
    f = fechas(RG2_DESDE)
    return [
        ('privacidad', f,
         'Funciones que se ponen en marcha poco a poco (apartado 2). Cuánto guardamos los avisos de tu bandeja (90 días), '
         'qué correos te hemos mandado (400 días), el registro de quién vio una respuesta de salud (12 meses) y los avisos de '
         '«No vino» (120 días). El cambio de propietario hecho por administración. Apple en la lista de encargados. Cuentas '
         'sin fecha de nacimiento: qué no se puede hacer y los 30 días para ponerla (apartado 4). El correo al propietario '
         'cuando un RRPP elimina su cuenta.',
         'Features switched on gradually (section 2). How long we keep the notifications in your inbox (90 days), which '
         'emails we\'ve sent you (400 days), the log of who saw a health answer (12 months) and no-show notices (120 days). '
         'Owner changes made by Klendar\'s admin team. Apple in the list of processors. Accounts without a date of birth: '
         'what can\'t be done and the 30 days to add it (section 4). The email to the owner when a promoter deletes their '
         'account.'),
        ('terminos', f,
         'Una cuenta sin fecha de nacimiento no puede usar Klendar hasta ponerla y, si no la pone en 30 días, la eliminamos '
         '(apartado 2). Con la cuenta suspendida tampoco puedes ver ni usar nada del negocio del que eres equipo o RRPP (5 '
         'bis). Solo informa: no hay versión nueva ni hay que volver a aceptar nada.',
         'An account without a date of birth can\'t use Klendar until it\'s added and, if it isn\'t added within 30 days, we '
         'delete it (section 2). With a suspended account you also can\'t see or use anything of the business whose team '
         'you\'re on or for which you\'re a promoter (5a). Information only: there\'s no new version and nothing to accept '
         'again.'),
        ('negocios', f,
         'Apartado 1: qué puede dar cada uno del equipo con «Dar en el momento», qué pasa si Klendar suspende o cierra la '
         'cuenta de alguien de tu equipo o de un RRPP, y «¿Es tu negocio?» con un código, cuando Klendar la tenga activada. '
         'Apartado 3: una publicación en pausa deja de verse, pero lo ya dado sigue valiendo. 3 bis: la entidad que deja de '
         'serlo tiene 7 días con avisos para elegir cómo pagar. 3 septies: con el negocio bloqueado se puede descontar un uso '
         'de un bono ya comprado. 3 terdecies y 3 quaterdecies: cuando Klendar los tenga activados. Apartado 4: la prueba '
         'repetida da 7 días con avisos; el fin del «Gratis de lanzamiento» se avisa con 30 días. Apartado 5: la renovación '
         'con transferencia, qué se puede pausar, un negocio bloqueado sigue bloqueado durante el preaviso y, en la baja sin '
         'preaviso, no se devuelve lo pagado. Apartado 6: la suspensión o la desactivación por un incumplimiento no paran la '
         'suscripción; si no estaba justificada, devolvemos ese tiempo. Apartado 7: qué incluye la descarga y el registro '
         'mínimo, 6 años. ' + SIN_AVISO['es'],
         'Section 1: what each team member can give with “Give on the spot”, what happens if Klendar suspends or closes the '
         'account of someone on your team or of a promoter, and “Is this your business?” with a code, once Klendar has it '
         'switched on. Section 3: a paused publication stops being shown, but what has already been given remains valid. 3a: '
         'an organisation that stops being one has 7 days, with notices, to choose how to pay. 3f: with the business blocked, '
         'a use of a pass already bought can be recorded. 3l and 3m: once Klendar has them switched on. Section 4: a repeated '
         'trial gives 7 days with notices; the end of “Launch, free” is notified 30 days ahead. Section 5: renewal by bank '
         'transfer, what can be paused, a blocked business stays blocked during the notice period and, when the contract ends '
         'without notice, what has been paid isn\'t refunded. Section 6: suspension or deactivation for a breach doesn\'t '
         'stop the subscription; if it wasn\'t justified, we refund that time. Section 7: what the download includes and the '
         'minimal record, 6 years. ' + SIN_AVISO['en']),
        ('eliminar-cuenta', f,
         'Si eres del equipo de un negocio, dejas de serlo y avisamos a quien lo gestiona (al propietario, también por correo, '
         'con tu nombre, que guardamos 7 días); también se borra tu historial de consentimientos; si eres RRPP, el aviso al '
         'local también va por correo al propietario; si tienes permisos de administración, antes hay que quitártelos.',
         'If you\'re on a business\'s team, you stop being on it and we tell whoever manages it (the owner also by email, '
         'with your name, which we keep for 7 days); your consent history is also deleted; if you\'re a promoter, the notice '
         'to the venue also goes to the owner by email; if you have admin permissions, they have to be removed first.'),
        ('cookies', f,
         'Claves que faltaban en la tabla: el borrador de una publicación, dónde dejaste el mapa, las cifras del aforo sin '
         'enviar, las otras fechas por crear, el idioma del navegador, los avisos ya vistos, el filtro de la bandeja de '
         'administración y la última cuenta que entró con el alta completa. Quitada klendar.sorteosWeb, que ya no se usa. Las '
         'búsquedas recientes también se borran al cerrar sesión; Mapbox y la comprobación anti-robots, más claro.',
         'Keys missing from the table: the draft of a publication, where you left the map, capacity figures not yet sent, '
         'other dates still to be created, the browser language, notices already seen, the admin inbox filter and the last '
         'account that logged in with registration complete. klendar.sorteosWeb removed, as it\'s no longer used. Recent '
         'searches are also deleted when you log out; Mapbox and the anti-bot check, clearer.'),
    ]


# RG2-9: correcciones de traducción (sin cambio del español). Su línea va debajo de las del día.
CORRECCIONES = (
    ('privacidad', 'Corrección en las traducciones al inglés y al francés, para que digan lo mismo que el español; sin cambio '
                   'de contenido.',
     'Correction in the English and French translations, so they say the same as the Spanish; no change in content.'),
    ('negocios', 'Corrección en las traducciones al inglés y al francés, para que digan lo mismo que el español; sin cambio '
                 'de contenido.',
     'Correction in the English and French translations, so they say the same as the Spanish; no change in content.'),
)


def retoca_historial(CAMBIOS):
    """RG2-25: las versiones de las condiciones que se aplicaron el mismo día dicen por qué (sin los 15 días de aviso),
    como la del 11-11. Y la línea de las correcciones de traducción (RG2-9), debajo de las del día."""
    if not activo():
        return
    f = fechas(RG2_DESDE)
    for slug, es, en in CORRECCIONES:
        filas = CAMBIOS.setdefault(slug, [])
        fila = (f['es'], es, f['en'], en)
        if fila in filas:
            continue
        i = next((n for n, x in enumerate(filas) if x[0] != f['es']), len(filas))
        filas.insert(i, fila)
    filas = CAMBIOS.get('negocios', [])
    hechos = 0
    for n, (fes, tes, fen, ten) in enumerate(filas):
        if fes not in ('15 de diciembre de 2026', '11 de diciembre de 2026', '10 de diciembre de 2026'):
            continue
        if SIN_AVISO['es'] in tes:
            hechos += 1
            continue
        if tes.endswith('Se aplica desde que se publica.') and ten.endswith('It applies from publication.'):
            tes = tes[:-len('Se aplica desde que se publica.')] + SIN_AVISO['es']
            ten = ten[:-len('It applies from publication.')] + SIN_AVISO['en']
        elif tes.startswith('Versión 2026-12-15, que se aplica desde el 15 de diciembre de 2026.'):
            tes = tes + ' ' + SIN_AVISO['es']
            ten = ten + ' ' + SIN_AVISO['en']
        else:
            continue
        filas[n] = (fes, tes, fen, ten)
        hechos += 1
    if hechos != 5:
        sys.exit(f'legal_rg2: RG2-25 tenía que tocar 5 líneas del historial de las condiciones (10-12, 11-12 y 15-12) y '
                 f'ha tocado {hechos}')
