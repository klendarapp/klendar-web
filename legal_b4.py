# -*- coding: utf-8 -*-
"""Revisión general 4, B4: lo que se guarda de un negocio eliminado.

Iván aprobó el 17-12-2026 las líneas B4-1, B4-2 y B4-3 del borrador
`docs/legal/BORRADOR_B4.md` de la app. Van con la migración
20261299804000_decb_b4_registros_legales.sql de la app (tabla
`legal_records_archive`): al eliminar un negocio, la constancia de las
condiciones y del encargo de tratamiento aceptados se guarda aparte 6 años, y
el registro de quién abrió las respuestas de salud, hasta cumplir 12 meses de
cada acceso (también si se borra solo el evento).

  · B4-1: privacidad, fila «Cuenta de negocio», columna «Conservación», detrás
    de «…quién lo eliminó y cifras sin datos personales).» (el registro mínimo).
  · B4-2: privacidad, fila «Preguntas al reservar»: sustituye al texto de RG2-5.
  · B4-3: condiciones para negocios, apartado 5, «Eliminar el Negocio».

Sin versión nueva: es un cambio a favor de la prueba, no de obligaciones del
Negocio. Los términos y las condiciones siguen en la 2026-12-15 (nada se
vuelve a aceptar). En vigor al publicarse; en /negocios, como RG2-25, «sin los
15 días de aviso» porque aún no hay negocios.

Como `legal_rg2.py`: frases exactas (si una no está, o está dos veces, para y
dice cuál), una línea en el historial de cada página y «Última actualización».
  · B4_DESDE = None          → los textos de antes.
  · B4_DESDE = 'AAAA-MM-DD'  → los textos nuevos.
"""
from legal_ia import _aplica_lista, fechas
from legal_rg2 import SIN_AVISO

B4_DESDE = '2026-12-17'


def activo():
    return bool(B4_DESDE)


# ════════════════════════════════════════════════════════════════════════════
# PRIVACIDAD · B4-1 y B4-2
# ════════════════════════════════════════════════════════════════════════════
PRIVACIDAD = {
    'es': [
        # B4-1 (fila «Cuenta de negocio», «Conservación»)
        ('quién lo eliminó y cifras sin datos personales). El registro',
         'quién lo eliminó y cifras sin datos personales). También conservamos, aparte y sin acceso desde la app ni la '
         'web, la constancia de las condiciones para negocios y, si lo aceptó, del encargo de tratamiento de las '
         'respuestas de salud (qué versión, cuándo y con qué cuenta), 6 años desde que se elimina el negocio, para poder '
         'demostrar lo que se aceptó si hay una reclamación; y el registro de quién abrió las respuestas de salud de sus '
         'eventos (sin las respuestas), hasta que se cumplen 12 meses de cada acceso. El registro'),
        # B4-2 (fila «Preguntas al reservar»; sustituye a RG2-5)
        ('que deja registrado cada acceso (ese registro, sin las respuestas, se guarda 12 meses);',
         'que deja registrado cada acceso (ese registro, sin las respuestas, se guarda 12 meses, también si se borra el '
         'evento o el negocio);'),
    ],
    'en': [
        ('who deleted it and figures without personal data) for 6 years. The record',
         'who deleted it and figures without personal data) for 6 years. We also keep, separately and with no access from '
         'the app or the website, the record of the business terms and, if it accepted it, of the data processing '
         'agreement for health answers (which version, when and with which account), for 6 years from when the business '
         'is deleted, so we can show what was accepted if there is a claim; and the log of who opened the health answers '
         'of its events (without the answers), until 12 months have passed since each access. The record'),
        ('which logs every access (that log, without the answers, is kept for 12 months);',
         'which logs every access (that log, without the answers, is kept for 12 months, also if the event or the business '
         'is deleted);'),
    ],
}

# ════════════════════════════════════════════════════════════════════════════
# CONDICIONES PARA NEGOCIOS · B4-3 (apartado 5, «Eliminar el Negocio»)
# ════════════════════════════════════════════════════════════════════════════
NEGOCIOS = {
    'es': [
        ('Los datos de facturación se conservan el plazo legal (fiscal 4 años, mercantil 6 años).',
         'Los datos de facturación se conservan el plazo legal (fiscal 4 años, mercantil 6 años). La constancia de las '
         'condiciones y del encargo de tratamiento aceptados se conserva 6 años, y el registro de accesos a las respuestas '
         'de salud, hasta cumplir sus 12 meses.'),
    ],
    'en': [
        ('Billing data is kept for the statutory period (tax 4 years, commercial 6 years).',
         'Billing data is kept for the statutory period (tax 4 years, commercial 6 years). The record of the terms and of '
         'the data processing agreement accepted is kept for 6 years, and the log of access to health answers, until its '
         '12 months are up.'),
    ],
}


def aplicar(ES, EN, E):
    """Cambia los cuerpos de las páginas (si B4_DESDE tiene fecha), detrás de legal_rg2."""
    if not activo():
        return
    for slug, d in (('privacidad', PRIVACIDAD), ('negocios', NEGOCIOS)):
        _aplica_lista(ES, slug, 'es', d['es'])
        _aplica_lista(EN, slug, 'en', d['en'])


# ════════════════════════════════════════════════════════════════════════════
# HISTORIAL DE CAMBIOS: (slug, fecha, ES, EN). Publicado después de RG2 el
# mismo día: va delante de sus líneas.
# ════════════════════════════════════════════════════════════════════════════
def cambios():
    if not activo():
        return []
    f = fechas(B4_DESDE)
    return [
        ('privacidad', f,
         'Al eliminar un negocio, guardamos aparte la constancia de las condiciones para negocios y del encargo de '
         'tratamiento de las respuestas de salud que aceptó (6 años) y el registro de quién abrió esas respuestas (hasta '
         'cumplir 12 meses de cada acceso, también si se borra el evento o el negocio).',
         'When a business is deleted, we keep separately the record of the business terms and of the data processing '
         'agreement for health answers it accepted (6 years) and the log of who opened those answers (until 12 months have '
         'passed since each access, also if the event or the business is deleted).'),
        ('negocios', f,
         'Apartado 5, «Eliminar el Negocio»: la constancia de las condiciones y del encargo de tratamiento aceptados se '
         'conserva 6 años, y el registro de accesos a las respuestas de salud, hasta cumplir sus 12 meses. '
         + SIN_AVISO['es'],
         'Section 5, “Deleting the Business”: the record of the terms and of the data processing agreement accepted is kept '
         'for 6 years, and the log of access to health answers, until its 12 months are up. ' + SIN_AVISO['en']),
    ]
