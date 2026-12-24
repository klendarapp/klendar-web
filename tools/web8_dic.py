"""Los diccionarios de la web pública en los idiomas nuevos (§4zzz-web8).

`functions/_lib/i18n/<idioma>.js` van del español al idioma, como los de «Tu
cuenta» (assets/cuenta/i18n/) y el panel (panel/i18n/). Los textos de las
páginas al vuelo pasan por `tx`, `rx` y `trObj` (functions/_lib/traduce.js).

  python tools/web8_dic.py --pon traducciones.json
      mete {idioma: {español: traducción}} (lo que ya hay se sustituye)
  python tools/web8_dic.py --de-cuenta faltan.json
      lo que falta ({idioma: {español: inglés}}, lo que da
      `node tools/web8_check.mjs --todos --faltan faltan.json`) y ya está
      traducido en «Tu cuenta» o en el panel, igual que allí; dice lo que queda
  python tools/web8_dic.py --cuenta           cuántas entradas hay
  python tools/web8_dic.py --web              (también lo hace --pon) el
      diccionario del navegador de cada idioma, assets/web-i18n/<idioma>.js, y
      su huella en functions/_lib/i18n/version.js (?v= de las páginas)
"""
import io, json, os, re, sys

sys.stdout.reconfigure(encoding='utf-8')
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDIOMAS = ['ca', 'gl', 'eu', 'fr', 'de', 'it']
NOMBRE = {'ca': 'català', 'gl': 'galego', 'eu': 'euskara', 'fr': 'français', 'de': 'Deutsch', 'it': 'italiano'}
PAR = re.compile(r'^\s*("(?:[^"\\]|\\.)*")\s*:\s*("(?:[^"\\]|\\.)*"),?\s*$', re.M)


def ruta(l):
    return os.path.join(RAIZ, 'functions', '_lib', 'i18n', f'{l}.js')


def lee(l):
    d = {}
    if os.path.exists(ruta(l)):
        for m in PAR.finditer(io.open(ruta(l), encoding='utf-8').read()):
            d[json.loads(m.group(1))] = json.loads(m.group(2))
    return d


def escribe(l, d):
    os.makedirs(os.path.dirname(ruta(l)), exist_ok=True)
    lineas = [f'  {json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)},' for k, v in sorted(d.items(), key=lambda kv: kv[0].lower())]
    io.open(ruta(l), 'w', encoding='utf-8', newline='\n').write(
        f'// La web pública en {NOMBRE[l]}: español → {NOMBRE[l]} (§4zzz-web8). Lo que no\n'
        '// esté aquí sale en inglés (y tools/web8_check.mjs lo cuenta). Las claves con\n'
        '// huecos ({0}, {1}…) traducen frases con datos dentro.\n'
        '// No se edita a mano: python tools/web8_dic.py --pon <fichero.json>\n'
        'export default {\n' + '\n'.join(lineas) + ('\n' if lineas else '') + '};\n')


def de_cuenta():
    D = {}
    for l in IDIOMAS:
        d = {}
        for f in (os.path.join(RAIZ, 'assets', 'cuenta', 'i18n', f'{l}.js'), os.path.join(RAIZ, 'panel', 'i18n', f'{l}.js')):
            for m in PAR.finditer(io.open(f, encoding='utf-8').read()):
                try:
                    d.setdefault(json.loads(m.group(1)), json.loads(m.group(2)))
                except Exception:
                    pass
        D[l] = d
    return D


def web():
    """Los diccionarios del navegador (los mismos que los de las Functions)."""
    import hashlib
    NL = chr(10)
    h = hashlib.sha1()
    os.makedirs(os.path.join(RAIZ, 'assets', 'web-i18n'), exist_ok=True)
    import subprocess
    slugs = json.loads(subprocess.run(
        ['node', '-e', "import('./functions/_lib/idioma.js').then(m=>process.stdout.write(JSON.stringify(m.SLUGS)))"],
        cwd=RAIZ, capture_output=True, text=True, encoding='utf-8', check=True).stdout)
    # Las fechas de gl y eu (assets/fechas.js), detrás de su diccionario.
    fechas = io.open(os.path.join(RAIZ, 'assets', 'fechas.js'), encoding='utf-8').read()
    for l in IDIOMAS:
        d = lee(l)
        js = ('// Generado por python tools/web8_dic.py --web desde functions/_lib/i18n/%s.js (§4zzz-web8): no se edita a mano.' % l + NL
              + 'globalThis.KL_WEB_DIC = %s;' % json.dumps(dict(sorted(d.items())), ensure_ascii=False, separators=(',', ':')) + NL
              # Las palabras de sus direcciones (`SLUGS` de functions/_lib/idioma.js).
              + 'globalThis.KL_WEB_SLUGS = %s;' % json.dumps(slugs[l], ensure_ascii=False, separators=(',', ':')) + NL
              + (NL + fechas if l in ('gl', 'eu') else ''))
        io.open(os.path.join(RAIZ, 'assets', 'web-i18n', f'{l}.js'), 'w', encoding='utf-8', newline=NL).write(js)
        h.update(js.encode('utf-8'))
    # Las mismas palabras en assets/i18n.js («Tu cuenta» y el panel: `I18N.web`).
    import re
    i18n = os.path.join(RAIZ, 'assets', 'i18n.js')
    txt = io.open(i18n, encoding='utf-8').read()
    nuevo = re.sub(r'(// <slugs web8>[^\n]*\n)const KL_SLUGS_WEB = .*?;\n(// </slugs web8>)',
                   lambda m: m.group(1) + 'const KL_SLUGS_WEB = %s;' % json.dumps(slugs, ensure_ascii=False, separators=(',', ':')) + NL + m.group(2),
                   txt, flags=re.S)
    assert '// <slugs web8>' in nuevo
    if nuevo != txt:
        io.open(i18n, 'w', encoding='utf-8', newline=NL).write(nuevo)
    io.open(os.path.join(RAIZ, 'functions', '_lib', 'i18n', 'version.js'), 'w', encoding='utf-8', newline=NL).write(
        '// La huella de assets/web-i18n/*.js y assets/web-idioma.js (python tools/web8_dic.py --web).' + NL
        + "export const WEB_I18N_V = '%s';" % huella(h) + NL)


def huella(h):
    h.update(io.open(os.path.join(RAIZ, 'assets', 'web-idioma.js'), 'rb').read())
    return h.hexdigest()[:10]


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['--pon']:
        nuevas = json.load(io.open(a[1], encoding='utf-8'))
        for l, d in nuevas.items():
            assert l in IDIOMAS, l
            x = lee(l); x.update(d); escribe(l, x)
            print(l, len(d), 'puestas;', len(x), 'en total')
        web()
    elif a[:1] == ['--de-cuenta']:
        faltan = json.load(io.open(a[1], encoding='utf-8'))
        D = de_cuenta()
        quedan = {}
        for l, d in faltan.items():
            x = lee(l)
            n = 0
            for es, en in d.items():
                if es in x:
                    continue
                if es in D[l]:
                    x[es] = D[l][es]; n += 1
                else:
                    quedan.setdefault(l, {})[es] = en
            escribe(l, x)
            print(l, n, 'de «Tu cuenta» y el panel;', len(quedan.get(l, {})), 'por traducir')
        io.open(a[2] if len(a) > 2 else 'web8_quedan.json', 'w', encoding='utf-8').write(json.dumps(quedan, ensure_ascii=False, indent=1))
    elif a[:1] == ['--web']:
        web()
    else:
        for l in IDIOMAS:
            print(l, len(lee(l)))
