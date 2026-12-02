# -*- coding: utf-8 -*-
"""Las Novedades (`assets/novedades.json`), en los 8 idiomas y al día en la web.

Desde el 2-12-2026 cada versión trae los mismos 3 o 4 puntos en es, en, ca,
gl, eu, fr, de e it (RUNBOOK §2-bis de la app): la app los enseña en su idioma
y `/novedades` y `/en/whats-new` también (`assets/novedades.js`). Falla si a
una versión le falta un idioma (o un punto), y si `novedades.html` o
`en/whats-new.html` no son los de ese json (falta `python build_pages.py`).

    python tools/novedades_check.py
"""
import contextlib
import html
import io
import json
import os
import sys

sys.stdout.reconfigure(encoding='utf-8')
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, RAIZ)
os.chdir(RAIZ)

with contextlib.redirect_stdout(io.StringIO()):
    import build_pages  # noqa: E402

datos = json.load(io.open(os.path.join(RAIZ, 'assets', 'novedades.json'), encoding='utf-8'))
try:
    build_pages.comprueba_novedades(datos)
except AssertionError as e:
    print(f'novedades: {e}')
    sys.exit(1)

fallos = []
for pagina, lang in (('novedades.html', 'es'), (os.path.join('en', 'whats-new.html'), 'en')):
    t = io.open(os.path.join(RAIZ, pagina), encoding='utf-8').read()
    if 'assets/novedades.js' not in t:
        fallos.append(f'{pagina}: sin assets/novedades.js')
    for v in datos['versiones']:
        for p in v[lang]:
            if html.escape(p) not in t:
                fallos.append(f'{pagina}: falta un punto de la {v["version"]} (python build_pages.py)')
                break
if fallos:
    print('\n'.join(fallos))
    sys.exit(1)
print('ok novedades:', len(datos['versiones']), 'versiones en los 8 idiomas')
