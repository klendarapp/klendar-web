# -*- coding: utf-8 -*-
"""Textos legales del 18-12: tu historial si el negocio se va (H-1, H-2) y las
señales de edad de las tiendas (SE-1, SE-2).

Iván aprobó el 18-12-2026 («OK a los textos») estas líneas de dos borradores
de la app:
  · `docs/legal/BORRADOR_HISTORIAL.md` (migraciones 20261299804100 y
    20261299804140 de la app: lo de un negocio que se va se queda en tu
    historial):
      · H-1: términos, apartado 3, detrás de «Si el negocio deja Klendar del
        todo…» (al final de esa frase, antes de lo que pasa si Klendar lo
        desactiva).
      · H-2: privacidad, fila «Favoritos, reseñas, canjes y sellos», columna
        «Conservación», detrás de «Mientras exista la cuenta.».
      · H-3 NO cambia: los cupones y los regalos siguen a 400 días.
  · `docs/legal/BORRADOR_SENALES_EDAD.md` (EIPD PA-34, código de la app sin
    migración: Declared Age Range de Apple y Play Age Signals de Google):
      · SE-1: privacidad, apartado 4 («Menores de edad»), un párrafo nuevo
        detrás del de la pregunta de edad y la fecha de nacimiento.
      · SE-2: términos, apartado 2, el punto de «Klendar es solo para mayores
        de 18 años» (quién puede usar Klendar), detrás de «eres tú quien falta
        a estos términos» (al final del punto se leería como si hablara de los
        +21 y +25).

Sin versión nueva: solo aclaran y no quitan derechos. Los términos siguen en
la 2026-12-15 (nada se vuelve a aceptar). En vigor al publicarse. Las
condiciones para negocios no cambian.

Como `legal_b4.py`: frases exactas (si una no está, o está dos veces, para y
dice cuál), una línea en el historial de cada página y «Última actualización».
  · T1812_DESDE = None          → los textos de antes.
  · T1812_DESDE = 'AAAA-MM-DD'  → los textos nuevos.
"""
from legal_ia import _aplica_lista, fechas

T1812_DESDE = '2026-12-18'


def activo():
    return bool(T1812_DESDE)


# ════════════════════════════════════════════════════════════════════════════
# PRIVACIDAD · H-2 y SE-1
# ════════════════════════════════════════════════════════════════════════════
SE1_ES = (
    '<p><strong>Señales de edad de tu tienda de aplicaciones.</strong> En la app de iPhone (iOS 26 o posterior) y de '
    'Android, Klendar pregunta a Apple o a Google Play si tienes menos de 18 años, cuando abres la app por primera vez, al '
    'crear la cuenta, al entrar y cada 30 días. Si la tienda dice que eres menor, no puedes usar Klendar ni crear una '
    'cuenta; si ya la tenías, puedes cerrar sesión o eliminarla. Si no lo compartes, seguimos con la pregunta de edad y tu '
    'fecha de nacimiento. La respuesta se usa solo en tu móvil: no la guardamos en nuestros sistemas ni la usamos para nada '
    'más. En el móvil solo queda la fecha de la última consulta y, si la tienda dijo que eres menor, esa marca. Compartir tu '
    'edad con las aplicaciones se decide en los ajustes de tu cuenta de Apple o de Google (o los de tu familia).</p>')
SE1_EN = (
    '<p><strong>Age signals from your app store.</strong> In the iPhone app (iOS 26 or later) and the Android app, Klendar '
    'asks Apple or Google Play whether you are under 18: when you first open the app, when you create an account, when you '
    'log in and every 30 days. If the store says you are under 18, you can\'t use Klendar or create an account; if you '
    'already had one, you can log out or delete it. If you don\'t share it, we carry on with the age question and your date '
    'of birth. The answer is only used on your phone: we don\'t store it on our systems or use it for anything else. Your '
    'phone only keeps the date of the last check and, if the store said you are under 18, that flag. Whether your age is '
    'shared with apps is set in your Apple or Google account settings (or your family\'s).</p>')

PRIVACIDAD = {
    'es': [
        # H-2 (fila «Favoritos, reseñas, canjes y sellos», «Conservación»)
        ('<td>Mientras exista la cuenta. Las reseñas se muestran con tu nombre mostrado',
         '<td>Mientras exista la cuenta. Si el negocio deja Klendar, tu historial con él se queda en tu cuenta con el nombre '
         'del negocio de ese momento; si eliminas la cuenta, se borra con ella. Las reseñas se muestran con tu nombre '
         'mostrado'),
        # SE-1 (apartado 4, detrás del párrafo de la edad)
        ('no la eliminamos sin revisarlo antes contigo.</p>\n',
         'no la eliminamos sin revisarlo antes contigo.</p>\n' + SE1_ES + '\n'),
    ],
    'en': [
        ('<td>While the account exists. Reviews are shown with your display name',
         '<td>While the account exists. If the business leaves Klendar, your history with it stays in your account with the '
         'business\'s name at that time; if you delete your account, it is deleted with it. Reviews are shown with your '
         'display name'),
        ('we don\'t delete it without reviewing it with you first.</p>\n',
         'we don\'t delete it without reviewing it with you first.</p>\n' + SE1_EN + '\n'),
    ],
}

# ════════════════════════════════════════════════════════════════════════════
# TÉRMINOS · H-1 (apartado 3) y SE-2 (apartado 2)
# ════════════════════════════════════════════════════════════════════════════
TERMINOS = {
    'es': [
        # H-1
        ('lo que te quede de un bono se lo puedes reclamar al negocio (apartado 3 bis).',
         'lo que te quede de un bono se lo puedes reclamar al negocio (apartado 3 bis). Lo que ya tenías de ese negocio '
         '(códigos, reservas, premios, regalos, puntos y lo que has ahorrado) sigue en tu historial, con el nombre que '
         'tenía el negocio, mientras tengas la cuenta; ya no lleva a su ficha.'),
        # SE-2
        ('Si dices que los tienes sin tenerlos, eres tú quien falta a estos términos.',
         'Si dices que los tienes sin tenerlos, eres tú quien falta a estos términos. En la app, también tenemos en cuenta '
         'lo que diga tu tienda de aplicaciones sobre tu edad (Apple o Google Play).'),
    ],
    'en': [
        ('whatever you have left on a pass you can claim from the business (section 3a).',
         'whatever you have left on a pass you can claim from the business (section 3a). What you already had from that '
         'business (codes, bookings, rewards, gifts, points and what you\'ve saved) stays in your history, with the name the '
         'business had, as long as you have your account; it no longer links to its page.'),
        ('If you say you are 18 without being so, you are the one breaching these terms.',
         'If you say you are 18 without being so, you are the one breaching these terms. In the app, we also take into '
         'account what your app store says about your age (Apple or Google Play).'),
    ],
}


def aplicar(ES, EN, E):
    """Cambia los cuerpos de las páginas (si T1812_DESDE tiene fecha), detrás de legal_b4."""
    if not activo():
        return
    for slug, d in (('privacidad', PRIVACIDAD), ('terminos', TERMINOS)):
        _aplica_lista(ES, slug, 'es', d['es'])
        _aplica_lista(EN, slug, 'en', d['en'])


# ════════════════════════════════════════════════════════════════════════════
# HISTORIAL DE CAMBIOS: (slug, fecha, ES, EN).
# ════════════════════════════════════════════════════════════════════════════
def cambios():
    if not activo():
        return []
    f = fechas(T1812_DESDE)
    return [
        ('privacidad', f,
         'Si un negocio deja Klendar, tu historial con él se queda en tu cuenta con su nombre de ese momento (fila '
         '«Favoritos, reseñas, canjes y sellos»). Señales de edad de tu tienda de aplicaciones: en la app, Klendar pregunta '
         'a Apple o a Google Play si tienes menos de 18 años y la respuesta se usa solo en tu móvil (apartado 4).',
         'If a business leaves Klendar, your history with it stays in your account with its name at that time (row '
         '“Favourites, reviews, redemptions and stamps”). Age signals from your app store: in the app, Klendar asks Apple or '
         'Google Play whether you are under 18 and the answer is only used on your phone (section 4).'),
        ('terminos', f,
         'Si un negocio deja Klendar, lo que ya tenías de él sigue en tu historial, con su nombre, mientras tengas la cuenta '
         '(apartado 3). En la app también tenemos en cuenta lo que diga tu tienda de aplicaciones sobre tu edad (apartado '
         '2). Solo aclara: no hay versión nueva ni hay que volver a aceptar nada.',
         'If a business leaves Klendar, what you already had from it stays in your history, with its name, as long as you '
         'have your account (section 3). In the app we also take into account what your app store says about your age '
         '(section 2). Clarification only: there\'s no new version and nothing to accept again.'),
    ]
