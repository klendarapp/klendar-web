"""Los textos legales en catalán, gallego, euskera, francés, alemán e italiano
(RUNBOOK §4zzz-web8; Iván, 2-12).

Se publican con el interruptor de la web (`INTERRUPTOR`, functions/_lib/
idioma.js), cada uno con una línea arriba: «Traducción informativa. En caso de
discrepancia, prevalece la versión en español» (en su idioma y con el enlace a
la española). Manda la española: estas traducciones las revisará el abogado.

Cómo funciona: build_legal.py pinta cada documento en español y aquí se parte
en trozos (el texto que hay entre dos etiquetas de bloque: un párrafo, una
celda, un título, un punto de una lista…). Cada trozo tiene su traducción en
`legal_idiomas/<idioma>.json` ({huella del trozo español: trozo traducido});
las etiquetas de dentro (<a>, <strong>…) van igual y en el mismo orden (se
comprueba). Lo que no tiene traducción sale en español (con `lang="es"`) y
`tools/web8_check.mjs` lo cuenta como sin traducir: con los idiomas
encendidos, el pre-push no deja subir un cambio de un texto legal español sin
su traducción.

  python legal_idiomas.py --faltan [idioma]   lo que falta, en
      legal_idiomas/faltan_<idioma>.json ({huella: trozo español}), para
      traducirlo y meterlo con --pon
  python legal_idiomas.py --pon <idioma> <fichero.json>   mete traducciones
      ({huella: trozo traducido}) en legal_idiomas/<idioma>.json
"""
import hashlib
import io
import json
import os
import re
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
DIR = os.path.join(AQUI, 'legal_idiomas')
IDIOMAS = ('ca', 'gl', 'eu', 'fr', 'de', 'it')

# La línea de arriba de cada texto traducido (no toca el texto).
AVISO = {
    'ca': 'Traducció informativa. En cas de discrepància, preval la <a href="{es}">versió en castellà</a>.',
    'gl': 'Tradución informativa. En caso de discrepancia, prevalece a <a href="{es}">versión en castelán</a>.',
    'eu': 'Itzulpen informatiboa. Desadostasunik badago, <a href="{es}">gaztelaniazko bertsioa</a> nagusitzen da.',
    'fr': 'Traduction à titre informatif. En cas de divergence, la <a href="{es}">version espagnole</a> prévaut.',
    'de': 'Unverbindliche Übersetzung. Bei Abweichungen gilt die <a href="{es}">spanische Fassung</a>.',
    'it': 'Traduzione a titolo informativo. In caso di discrepanza, prevale la <a href="{es}">versione in spagnolo</a>.',
}

# Las etiquetas que parten el texto en trozos (lo de dentro de un trozo —<a>,
# <strong>, <em>, <code>, <mark>…— va con él). Los comentarios, también.
BLOQUE = re.compile(
    r'(<!--.*?-->|</?(?:main|h[1-6]|p|li|ul|ol|table|thead|tbody|tfoot|tr|td|th|caption|colgroup|col|dl|dt|dd|div|section|'
    r'article|details|summary|blockquote|figure|figcaption|nav|aside|header|footer|br|hr|form|button|label|select|option|'
    r'img|svg|path|script|style)\b[^>]*>)', re.I | re.S)
LETRA = re.compile(r'[^\W\d_]', re.U)
ETIQUETA = re.compile(r'<(/?)([a-z0-9]+)\b([^>]*)>', re.I)


def normal(s):
    return re.sub(r'\s+', ' ', s).strip()


def huella(s):
    return hashlib.sha1(normal(s).encode('utf-8')).hexdigest()[:16]


def trozos(html_):
    """[(es_trozo, texto)] en orden: los trozos con texto que traducir."""
    out = []
    dentro = None  # <script> o <style>: lo de dentro no se toca
    for pieza in BLOQUE.split(html_):
        if not pieza:
            continue
        m = re.match(r'<(/?)(script|style)\b', pieza, re.I)
        if m:
            dentro = None if m.group(1) else m.group(2).lower()
            continue
        if dentro or BLOQUE.fullmatch(pieza):
            continue
        if LETRA.search(re.sub(r'<[^>]*>|&[a-z#0-9]+;', '', pieza)):
            out.append(pieza)
    return out


def esqueleto(s):
    """Las etiquetas de un trozo (nombre y href), en orden: la traducción
    tiene que llevar las mismas."""
    return [(c, n.lower(), (re.search(r'href="([^"]*)"', a) or [None, ''])[1]) for c, n, a in ETIQUETA.findall(s)]


# Las fechas («5 de octubre de 2026», «5 de octubre») van fuera de la
# traducción: en el trozo se cambian por {F0}, {F1}… y se escriben en cada
# idioma al pintar. Así, cambiar una fecha de un texto legal no deja su
# traducción sin valer. En euskera, sin la terminación («2026ko urriaren 5»):
# la traducción le pone la suya ({F0}ean, {F0}etik, {F0}a…).
MESES_ES = ('enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre')
FECHA = re.compile(r'\b(\d{1,2}) de (' + '|'.join(MESES_ES) + r')(?: de (\d{4}))?\b')
MESES = {
    'ca': ('gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'),
    'gl': ('xaneiro', 'febreiro', 'marzo', 'abril', 'maio', 'xuño', 'xullo', 'agosto', 'setembro', 'outubro', 'novembro', 'decembro'),
    'eu': ('urtarrilaren', 'otsailaren', 'martxoaren', 'apirilaren', 'maiatzaren', 'ekainaren', 'uztailaren', 'abuztuaren', 'irailaren', 'urriaren', 'azaroaren', 'abenduaren'),
    'fr': ('janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'),
    'de': ('Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'),
    'it': ('gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'),
}


def fecha(lang, d, m, a=None):
    """El día `d` del mes `m` (1–12) del año `a` (o sin año) en `lang`."""
    mes = MESES[lang][m - 1]
    if lang == 'ca':
        de = 'd’' if mes[0] in 'aeiou' else 'de '
        return f'{d} {de}{mes}' + (f' de {a}' if a else '')
    if lang == 'gl':
        return f'{d} de {mes}' + (f' de {a}' if a else '')
    if lang == 'eu':
        return (f'{a}ko ' if a else '') + f'{mes} {d}'
    if lang == 'fr':
        return ('1er' if d == 1 else str(d)) + f' {mes}' + (f' {a}' if a else '')
    if lang == 'de':
        return f'{d}. {mes}' + (f' {a}' if a else '')
    return ('1º' if d == 1 else str(d)) + f' {mes}' + (f' {a}' if a else '')


def plantilla(pieza):
    """(trozo con {F0}, {F1}… en vez de sus fechas, [(día, mes, año)])."""
    fechas = []

    def cambia(m):
        fechas.append((int(m.group(1)), MESES_ES.index(m.group(2)) + 1, m.group(3)))
        return '{F%d}' % (len(fechas) - 1)
    return FECHA.sub(cambia, pieza), fechas


def huecos(s):
    return sorted(re.findall(r'\{F\d+\}', s))


def lee(lang):
    f = os.path.join(DIR, f'{lang}.json')
    return json.load(io.open(f, encoding='utf-8')) if os.path.exists(f) else {}


def traduce(html_, lang, dic=None):
    """(html en `lang`, [trozos españoles sin traducción, con sus fechas como {F0}…])."""
    dic = lee(lang) if dic is None else dic
    faltan = []
    salida = []
    dentro = None
    for pieza in BLOQUE.split(html_):
        if not pieza:
            continue
        m = re.match(r'<(/?)(script|style)\b', pieza, re.I)
        if m:
            dentro = None if m.group(1) else m.group(2).lower()
            salida.append(pieza)
            continue
        if dentro or BLOQUE.fullmatch(pieza) or not LETRA.search(re.sub(r'<[^>]*>|&[a-z#0-9]+;', '', pieza)):
            salida.append(pieza)
            continue
        tpl, fechas = plantilla(pieza)
        t = dic.get(huella(tpl))
        if t is not None and (esqueleto(t) != esqueleto(tpl) or huecos(t) != huecos(tpl)):
            t = None
        if t is not None:
            # En euskera, una fecha sin terminación (sola, «2026ko azaroaren 18a») lleva la «-a».
            t = re.sub(r'\{F(\d+)\}([a-z]?)', lambda m: fecha(lang, *fechas[int(m.group(1))])
                       + (m.group(2) or ('a' if lang == 'eu' else '')), t)
        if t is None:
            faltan.append(tpl)
            ini = pieza[:len(pieza) - len(pieza.lstrip())]
            fin = pieza[len(pieza.rstrip()):]
            salida.append(f'{ini}<span lang="es">{pieza.strip()}</span>{fin}')
        else:
            ini = pieza[:len(pieza) - len(pieza.lstrip())]
            fin = pieza[len(pieza.rstrip()):]
            salida.append(ini + t.strip() + fin)
    return ''.join(salida), faltan


def pon(lang, fichero):
    nuevos = json.load(io.open(fichero, encoding='utf-8'))
    dic = lee(lang)
    dic.update({k: v for k, v in nuevos.items() if isinstance(v, str) and v.strip()})
    os.makedirs(DIR, exist_ok=True)
    io.open(os.path.join(DIR, f'{lang}.json'), 'w', encoding='utf-8', newline='\n').write(
        json.dumps(dict(sorted(dic.items())), ensure_ascii=False, indent=0) + '\n')
    print(f'{lang}: {len(nuevos)} metidas, {len(dic)} en total')


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['--pon'] and len(a) == 3:
        pon(a[1], a[2])
    elif a[:1] == ['--comprueba'] and len(a) == 3:
        # python legal_idiomas.py --comprueba <original.json> <traducido.json>:
        # las mismas claves y, en cada trozo, las mismas etiquetas.
        es = json.load(io.open(a[1], encoding='utf-8'))
        tr = json.load(io.open(a[2], encoding='utf-8'))
        mal = [k for k in es if k not in tr or not str(tr[k]).strip()]
        if mal:
            print(f'Faltan {len(mal)} claves: {mal[:10]}')
        for k in es:
            if k in tr and huecos(tr[k]) != huecos(es[k]):
                mal.append(k)
                print(f'{k}: tiene que llevar {huecos(es[k])} y lleva {huecos(tr[k])}.')
            if k in tr and esqueleto(tr[k]) != esqueleto(es[k]):
                mal.append(k)
                print(f'{k}: las etiquetas no son las mismas.\n  es: {esqueleto(es[k])}\n  tr: {esqueleto(tr[k])}')
        sobran = [k for k in tr if k not in es]
        if sobran:
            print(f'Sobran {len(sobran)} claves: {sobran[:10]}')
        print('bien' if not mal and not sobran else f'MAL: {len(mal)} trozos que arreglar')
    elif a[:1] == ['--faltan']:
        import build_legal
        for l in (a[1:] or IDIOMAS):
            f = build_legal.faltan_idioma(l)
            os.makedirs(DIR, exist_ok=True)
            io.open(os.path.join(DIR, f'faltan_{l}.json'), 'w', encoding='utf-8', newline='\n').write(
                json.dumps({huella(x): x for x in f}, ensure_ascii=False, indent=0) + '\n')
            print(f'{l}: faltan {len(f)} trozos (legal_idiomas/faltan_{l}.json)')
    else:
        sys.exit(__doc__)
