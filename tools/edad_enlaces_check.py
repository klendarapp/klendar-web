"""La edad mínima es 18 y los enlaces a los textos legales llevan a una página que existe.

Revisión de diciembre, Grupo 5 (M1 y M9):

  - M1: al crear la cuenta en la web ponía «Para comprobar tu edad (mínimo 14)…»
    en los 8 idiomas, cuando desde «Edad 18 en todo» (9-12) la cuenta exige 18.
    Aquí: ningún «14» como edad (`14 años`, `mínimo 14`, `14 or older`, `14 anys`,
    `14 anos`, `14 urte`, `14 ans`, `14 anni`, `14 Jahre`…) en lo que se publica:
    los JS y JSON de assets/, panel/, admin/ y functions/, y las páginas .html de
    la raíz y de cada idioma (también las legales ya generadas). Desde A-138
    (P02, 11-12) también las fuentes de los textos legales (build_legal.py,
    legal_*.py, legal_idiomas/): el texto de 18 años ya está en la base de
    build_legal.py y no en una sustitución de legal_eipd1.py, y las
    traducciones del texto viejo se han quitado.
  - M9: en «Tu cuenta», los enlaces a Términos y Privacidad se montaban como
    `${pre}/terminos`: en catalán salía /ca/terminos, que da 404 (la buena es
    /ca/termes). Aquí:
      · en assets/cuenta/, ni `${pre}/${…}` ni `${pre}/<texto legal>`: se usa
        I18N.web('/terminos', '/en/terms'), que da la dirección de cada idioma;
      · cada pareja ('/x', '/en/y') de assets/cuenta/ (lo que se le pasa a
        I18N.web) lleva, en los 8 idiomas, a una página que existe si es una
        página fija (en/y.html): /x, /en/y y /<idioma>/<KL_SLUGS_WEB[idioma][y]>;
        si y es un texto legal, tiene que ser una página fija;
      · todo enlace a un texto legal en las páginas .html (el pie de «Tu
        cuenta», del panel y de las páginas públicas) y en los JS de assets/,
        panel/ y admin/ (`/privacidad`, `${APP_URL}/negocios`, `/ca/termes`…)
        lleva a una página que existe.

  python tools/edad_enlaces_check.py     -> sale con 1 si encuentra algo
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')
ROOT = Path(__file__).resolve().parent.parent
IDIOMAS = ['ca', 'gl', 'eu', 'fr', 'de', 'it']
# Los textos legales: su nombre en inglés (el de KL_SLUGS_WEB) → el español.
LEGALES = {
    'terms': 'terminos', 'privacy': 'privacidad', 'community-guidelines': 'normas',
    'business-terms': 'negocios', 'legal-notice': 'aviso-legal', 'cookies': 'cookies',
    'sources': 'fuentes', 'accessibility': 'accesibilidad',
}

ANIOS = r'(?:años|anys|anos|urte|ans|anni|jahre|years?)'
MINIMO = (r'(?:mínimo|mínim|minimum|minimo|mindestens|gutxienez|al menos|at least|almeno|'
          r'polo menos|au moins|com a mínim|edad mínima|minimum age|age of|aged|mayores de|majors de|'
          r'maiores de|plus de|über|older than|over)')
EDAD_14 = [
    re.compile(rf'\b14\s*{ANIOS}\b', re.I),
    re.compile(rf'{MINIMO}\s*(?:de\s+|es\s+de\s+|:\s*)?\(?\s*14\b(?!\s*[.,:/-]?\s*\d)', re.I),
    re.compile(r'\(\s*(?:mínimo|mínim|minimum|minimo|mindestens|gutxienez)\s*14\b', re.I),
    re.compile(r'\b14\s*(?:or older|o más|ou plus|o més|ou máis|o più|oder älter|edo gehiago)\b', re.I),
]

fallos: list[str] = []


def publicados(*carpetas: str, ext: tuple[str, ...]) -> list[Path]:
    out = []
    for c in carpetas:
        base = ROOT / c
        if base.is_file():
            out.append(base)
            continue
        out += [p for p in base.rglob('*') if p.suffix in ext and p.is_file()]
    return out


def paginas_html() -> list[Path]:
    out = list(ROOT.glob('*.html'))
    for d in ['en', *IDIOMAS]:
        out += list((ROOT / d).glob('*.html'))
    return out


def existe(ruta: str) -> bool:
    """¿Hay una página fija en esa dirección (sin barra final, sin ?#)?"""
    ruta = re.split(r'[?#]', ruta)[0].rstrip('/')
    if ruta == '':
        return (ROOT / 'index.html').exists()
    return (ROOT / f'{ruta.lstrip("/")}.html').exists()


def slugs_web() -> dict[str, dict[str, str]]:
    t = (ROOT / 'assets/i18n.js').read_text(encoding='utf-8')
    m = re.search(r'const KL_SLUGS_WEB = (\{.*?\});\n', t)
    if not m:
        raise SystemExit('assets/i18n.js: no encuentro KL_SLUGS_WEB.')
    return json.loads(m.group(1))


def linea(texto: str, pos: int) -> int:
    return texto.count('\n', 0, pos) + 1


# ── M1: ningún «14» como edad ──────────────────────────────────────────────
# A-138 (P02, 11-12): también las fuentes de los textos legales (build_legal.py,
# legal_*.py y legal_idiomas/), para que el «14» no vuelva al regenerarlos.
FUENTES_LEGALES = [ROOT / 'build_legal.py', *sorted(ROOT.glob('legal_*.py')), *sorted((ROOT / 'legal_idiomas').glob('*.json'))]
for p in publicados('assets', 'panel', 'admin', 'functions', 'widget.js', ext=('.js', '.json', '.mjs')) + paginas_html() + FUENTES_LEGALES:
    t = p.read_text(encoding='utf-8', errors='replace')
    vistas: set[int] = set()  # una vez por línea, aunque casen varias formas
    for rx in EDAD_14:
        for m in rx.finditer(t):
            n = linea(t, m.start())
            if n not in vistas:
                vistas.add(n)
                fallos.append(f'{p.relative_to(ROOT)}:{n}: «{m.group(0)}»: la edad mínima es 18 (Edad 18 en todo, 9-12).')

# ── M9: los enlaces legales de «Tu cuenta» ─────────────────────────────────
SLUGS = slugs_web()
nombres_legales = set(LEGALES) | set(LEGALES.values())
for lang in IDIOMAS:
    for en, local in SLUGS.get(lang, {}).items():
        if en in LEGALES:
            nombres_legales.add(local)
legal_rx = '|'.join(sorted(map(re.escape, nombres_legales), key=len, reverse=True))

PRE_MAL = re.compile(rf'\$\{{pre\}}/(?:\$\{{|(?:{legal_rx})\b)')
PAREJA = re.compile(r"""['"](/[\w-]*)['"]\s*,\s*['"](/en(?:/[\w-]+)?)['"]""")


def destinos(es: str, en: str) -> dict[str, str]:
    """Lo que da I18N.web(es, en) en cada idioma (con la web en ese idioma encendida)."""
    out = {'es': es, 'en': en}
    m = re.match(r'^/en(?:/([^/?#]*))?', en)
    for lang in IDIOMAS:
        tramo = m.group(1) if m else None
        out[lang] = f'/{lang}' + ('' if tramo is None else '/' + SLUGS.get(lang, {}).get(tramo, tramo))
    return out


for p in sorted((ROOT / 'assets/cuenta').glob('*.js')):
    t = p.read_text(encoding='utf-8')
    rel = p.relative_to(ROOT)
    for m in PRE_MAL.finditer(t):
        fallos.append(f'{rel}:{linea(t, m.start())}: «{m.group(0)}…»: con `pre` sale /ca/terminos (404); usa I18N.web(\'/terminos\', \'/en/terms\').')
    for m in PAREJA.finditer(t):
        es, en = m.group(1), m.group(2)
        tramo = en[4:]
        legal = tramo in LEGALES
        if not legal and not (tramo and existe(en)):
            continue  # una pantalla de las Functions (/en/discover…): no es una página fija
        for lang, ruta in destinos(es, en).items():
            if not existe(ruta):
                fallos.append(f'{rel}:{linea(t, m.start())}: ({es!r}, {en!r}) en {lang} lleva a {ruta}, que no existe.')

# Cualquier enlace a un texto legal (pie, panel, admin…) lleva a una página que existe.
HREF = re.compile(rf"""(?:href=["']|\$\{{APP_URL\}}|['"`])(?:https://klendar\.app)?(/(?:(?:en|{'|'.join(IDIOMAS)})/)?(?:{legal_rx}))(?=["'`?#])""")
for p in publicados('assets', 'panel', 'admin', ext=('.js',)) + paginas_html():
    if '/i18n/' in p.as_posix() or p.name in ('i18n.js',) or 'web-i18n' in p.as_posix():
        continue
    t = p.read_text(encoding='utf-8', errors='replace')
    for m in HREF.finditer(t):
        ruta = m.group(1)
        if not existe(ruta):
            fallos.append(f'{p.relative_to(ROOT)}:{linea(t, m.start())}: enlace a {ruta}, que no existe (404).')

if fallos:
    print('edad_enlaces_check: MAL')
    print('\n'.join(f'  {f}' for f in fallos))
    sys.exit(1)
print('edad_enlaces_check: bien (sin «14» de edad; los enlaces legales de «Tu cuenta» y del pie, en los 8 idiomas, existen).')
