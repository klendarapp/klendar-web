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


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['--pon']:
        nuevas = json.load(io.open(a[1], encoding='utf-8'))
        for l, d in nuevas.items():
            assert l in IDIOMAS, l
            x = lee(l); x.update(d); escribe(l, x)
            print(l, len(d), 'puestas;', len(x), 'en total')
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
    else:
        for l in IDIOMAS:
            print(l, len(lee(l)))
