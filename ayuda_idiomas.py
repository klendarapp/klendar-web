# -*- coding: utf-8 -*-
"""La Ayuda en los otros seis idiomas de la app (ca, gl, eu, fr, de, it).

`ayuda.py` tiene cada pregunta en español e inglés; las traducciones a los
otros seis están en `ayuda_idiomas/<lang>.json`, a mano (nunca con una API de
traducción ni de IA), con los nombres de pantallas y botones de los `.arb` de
la app de cada idioma y el registro del GLOSARIO (tú, du, zu…). Salen en la
Ayuda de la app (`assets/ayuda.json`) y en la de «Tu cuenta» y el panel
(`assets/ayuda-web.json`). Las páginas públicas `/preguntas` y `/en/faq`
siguen en español e inglés (las públicas en 8 idiomas van aparte).

Cada fichero:

    {"_pestanas": {"ti": …, "negocios": …},
     "_categorias": {"empezar": …, …},
     "preguntas": {"<id>": {"v": "<huella del español>", "q": …, "a": …,
                            "a_app": …, "a_sin_precios": …}}}

Los campos son los del español de esa pregunta: `a` es la respuesta de la
web (con precios), `a_sin_precios` la de mientras los precios están apagados
y `a_app` la de la app, solo si la pregunta los tiene. En las respuestas, las
mismas etiquetas que en español (`<a href>`, `<strong>`); los enlaces, los de
la versión española en catalán, gallego y euskera y los de la inglesa en
francés, alemán e italiano (las páginas públicas solo están en esos dos).

`v` es la huella del español con el que se tradujo: si el español cambia, la
traducción se queda atrás y `comprueba` (al generar la web y en el pre-push)
lo dice. Para ponerla al día: cambiar la traducción en los seis ficheros y

    python ayuda_idiomas.py --sella      # pone la huella del español de ahora
    python ayuda_idiomas.py --faltan     # lo que falta o se ha quedado atrás
    python ayuda_idiomas.py --fuente F   # el español y el inglés, para traducir
"""
import hashlib
import io
import json
import os
import re
import sys

RAIZ = os.path.dirname(os.path.abspath(__file__))
CARPETA = os.path.join(RAIZ, 'ayuda_idiomas')
NUEVOS = ('ca', 'gl', 'eu', 'fr', 'de', 'it')
IDIOMAS = ('es', 'en') + NUEVOS
# Las páginas públicas solo están en español e inglés (como `esOEn` de la web).
ES_O_EN = {'ca': 'es', 'gl': 'es', 'eu': 'es', 'fr': 'en', 'de': 'en', 'it': 'en'}


def fuente(p):
    """Los textos en español de una pregunta que se traducen ({campo: texto})."""
    a = p['a_es']
    con, sin = p.get('_con_precios_es'), p.get('_sin_precios_es')
    if sin and a in (con, sin):
        f = {'q': p['q_es'], 'a': con, 'a_sin_precios': sin}
    else:  # sin variante (o cambiada después, como hace legal_ia.py con una)
        f = {'q': p['q_es'], 'a': a}
    if p.get('a_app_es'):
        f['a_app'] = p['a_app_es']
    return f


def fuente_en(p):
    a = p['a_en']
    con, sin = p.get('_con_precios_en'), p.get('_sin_precios_en')
    if sin and a in (con, sin):
        f = {'q': p['q_en'], 'a': con, 'a_sin_precios': sin}
    else:
        f = {'q': p['q_en'], 'a': a}
    if p.get('a_app_en'):
        f['a_app'] = p['a_app_en']
    return f


def huella(f):
    return hashlib.sha1(json.dumps(f, ensure_ascii=False, sort_keys=True).encode('utf-8')).hexdigest()[:10]


def _ruta(lang):
    return os.path.join(CARPETA, f'{lang}.json')


def carga(lang):
    try:
        return json.load(io.open(_ruta(lang), encoding='utf-8'))
    except FileNotFoundError:
        return {'_pestanas': {}, '_categorias': {}, 'preguntas': {}}


def guarda(lang, datos):
    os.makedirs(CARPETA, exist_ok=True)
    io.open(_ruta(lang), 'w', encoding='utf-8', newline='\n').write(
        json.dumps(datos, ensure_ascii=False, indent=1, sort_keys=False) + '\n')


TODAS = {lang: carga(lang) for lang in NUEVOS}

_ETIQUETA = re.compile(r'<(/?)(a|strong|b|em)\b[^>]*>')


def _etiquetas(s):
    return [m.group(1) + m.group(2) for m in _ETIQUETA.finditer(s or '')]


def problemas(preguntas, categorias, pestanas):
    """Lo que falta o se ha quedado atrás, en una lista de frases (vacía: todo bien)."""
    malas = []
    for lang in NUEVOS:
        d = TODAS[lang]
        for para, nombre in pestanas.items():
            if not (d.get('_pestanas') or {}).get(para):
                malas.append(f'{lang}: falta el nombre de la pestaña «{para}»')
        for para, cats in categorias.items():
            for c in cats:
                if not (d.get('_categorias') or {}).get(c[0]):
                    malas.append(f'{lang}: falta el nombre de la categoría «{c[0]}»')
        tr = d.get('preguntas') or {}
        for p in preguntas:
            if not p.get('ayuda', True):
                continue
            f = fuente(p)
            t = tr.get(p['id'])
            if not t:
                malas.append(f'{lang}: falta «{p["id"]}»')
                continue
            if t.get('v') != huella(f):
                malas.append(f'{lang}: «{p["id"]}» se tradujo de otro español (ha cambiado: tradúcelo y --sella)')
            for k, es in f.items():
                if not (t.get(k) or '').strip():
                    malas.append(f'{lang}: «{p["id"]}» sin «{k}»')
                elif _etiquetas(t[k]) != _etiquetas(es):
                    malas.append(f'{lang}: «{p["id"]}».{k} no tiene las mismas etiquetas (<a>, <strong>) que el español')
            for k in t:
                if k not in f and k != 'v':
                    malas.append(f'{lang}: «{p["id"]}» tiene «{k}», que el español no tiene')
    return malas


def pon(preguntas, precios):
    """Añade a cada pregunta `q_<lang>`, `a_<lang>` y `a_app_<lang>` de los seis idiomas."""
    out = []
    for p in preguntas:
        p = dict(p)
        f = fuente(p)
        for lang in NUEVOS:
            t = (TODAS[lang].get('preguntas') or {}).get(p['id']) or {}
            p[f'q_{lang}'] = t.get('q') or ''
            a = t.get('a_sin_precios') if (not precios and 'a_sin_precios' in f) else t.get('a')
            p[f'a_{lang}'] = a or ''
            if 'a_app' in f:
                p[f'a_app_{lang}'] = t.get('a_app') or ''
        out.append(p)
    return out


def _ayuda():
    os.environ['AYUDA_SIN_IDIOMAS'] = '1'  # que ayuda.py no falle si aún falta algo
    sys.path.insert(0, RAIZ)
    import ayuda  # noqa: E402
    return ayuda


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    ay = _ayuda()
    if '--fuente' in sys.argv:
        dest = sys.argv[sys.argv.index('--fuente') + 1]
        datos = {
            '_pestanas': ay.PESTANAS,
            '_categorias': {c[0]: {'es': c[1], 'en': c[2]} for cats in ay.CATEGORIAS.values() for c in cats},
            'preguntas': {p['id']: {'para': p['para'], 'es': fuente(p), 'en': fuente_en(p)}
                          for p in ay.PREGUNTAS if p.get('ayuda', True)},
        }
        io.open(dest, 'w', encoding='utf-8', newline='\n').write(json.dumps(datos, ensure_ascii=False, indent=1) + '\n')
        print('ok', dest, len(datos['preguntas']))
    elif '--sella' in sys.argv:
        for lang in NUEVOS:
            d = TODAS[lang]
            for p in ay.PREGUNTAS:
                t = (d.get('preguntas') or {}).get(p['id'])
                if t and p.get('ayuda', True):
                    t['v'] = huella(fuente(p))
            guarda(lang, d)
        print('sellado')
    else:
        m = problemas(ay.PREGUNTAS, ay.CATEGORIAS, ay.PESTANAS['es'])
        print('\n'.join(m) or 'todo traducido')
        sys.exit(1 if m else 0)
