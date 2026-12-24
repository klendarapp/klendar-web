# Genera la landing y las páginas de marketing en ES (/) y EN (/en).
# Ejecutar: python build_site.py   (desde la raíz de klendar-web)
# Las páginas legales las genera build_legal.py (ES prevalece; EN informativa).
import datetime
import io, os

AQUI = os.path.dirname(os.path.abspath(__file__))

YEAR = '2026'
BASE = 'https://klendar.app'

# Ruta ES → ruta EN equivalente (hreflang, selector de idioma).
ALT = {
    '/': '/en',
    '/soporte': '/en/support',
    '/aviso-legal': '/en/legal-notice',
    '/privacidad': '/en/privacy',
    '/terminos': '/en/terms',
    '/negocios': '/en/business-terms',
    '/cookies': '/en/cookies',
    '/normas': '/en/community-guidelines',
    '/eliminar-cuenta': '/en/delete-account',
    '/para-negocios': '/en/for-business',
    '/para-entidades': '/en/for-organisations',
    '/precios': '/en/pricing',
    '/preguntas': '/en/faq',
    '/prensa': '/en/press',
    '/novedades': '/en/whats-new',
    '/accesibilidad': '/en/accessibility',
    '/estado': '/en/status',
    '/fuentes': '/en/sources',
    '/sobre': '/en/about',
    '/como-funciona': '/en/how-it-works',
}
ALT_EN = {en: es for es, en in ALT.items()}
# Páginas que sirve una función (no salen de aquí), para `relocaliza`: sin
# esto, «la agenda» de la Ayuda iba a /agenda en catalán y a /fr (la portada)
# en francés (P15 · A-116).
DINAMICAS = {'/descubre': '/en/discover', '/explorar': '/en/explore', '/agenda': '/en/whats-on',
             '/partidos': '/en/matches', '/grupos': '/en/groups'}
DINAMICAS_EN = {en: es for es, en in DINAMICAS.items()}


def alternates(path):
    """(ruta ES, ruta EN) de cualquier página del sitio (también de /fr/…)."""
    if NUEVO_PREFIJO.match(path): path = a_ingles(path)
    if path in ALT: return path, ALT[path]
    if path in ALT_EN: return ALT_EN[path], path
    return '/', '/en'


# Los textos legales, en los ocho idiomas desde el 3-12 (§4zzz-web8): en los
# nuevos, una traducción informativa (legal_idiomas.py) con la misma dirección
# que las demás páginas (`/fr/confidentialite`).


import re as _re_idioma  # noqa: E402
NUEVO_PREFIJO = _re_idioma.compile(r'^/(ca|gl|eu|fr|de|it)(?=/|$)')


# Las palabras de las direcciones de cada idioma nuevo (`SLUGS` de
# functions/_lib/idioma.js): `/fr/tarifs`, `/de/kalender`…
_SLUGS = []


def slugs():
    """{idioma: {palabra inglesa: la suya}} (se lee una vez, con node)."""
    if not _SLUGS: _SLUGS.append(_chrome('slugs'))
    return _SLUGS[0]


def de_ingles(en_path, lang):
    """La misma dirección en un idioma nuevo a partir de la inglesa (como
    `deIngles` de functions/_lib/idioma.js): `/en/pricing` → `/fr/tarifs`,
    `/en` → `/fr`, `/cuenta?lang=en` → `/cuenta?lang=fr`."""
    if lang == 'en': return en_path
    m = _re_idioma.match(r'^/en(?:/([^/?#]*))?(?=[/?#]|$)(.*)$', en_path)
    if m:
        tramo = '' if m.group(1) is None else '/' + slugs().get(lang, {}).get(m.group(1), m.group(1))
        return '/' + lang + tramo + m.group(2)
    return _re_idioma.sub(r'([?&]lang=)en(?=[&#]|$)', r'\g<1>' + lang, en_path)


def a_ingles(path):
    """`/fr/tarifs` → `/en/pricing` (como `aIngles` de functions/_lib/idioma.js)."""
    m = _re_idioma.match(r'^/([a-z]{2})(/([^/?#]*))?(.*)$', path)
    if not m or m.group(1) not in slugs(): return path
    inverso = {v: k for k, v in slugs()[m.group(1)].items()}
    return '/en' + ('/' + inverso.get(m.group(3), m.group(3)) if m.group(2) else '') + m.group(4)


def ruta_en(lang, es_path, en_path):
    """La página en `lang` a partir de su dirección española y la inglesa."""
    return es_path if lang == 'es' else de_ingles(en_path, lang)

T = {
  'es': dict(
    lang='es', dir='', other='en', other_url='/en',
    title='Ofertas y planes cerca de ti, hoy · Klendar',
    desc='Ofertas con cuenta atrás y eventos de los bares, restaurantes, tiendas y salas de tu barrio, ordenados por cercanía. Gratis y sin anuncios.',
    hero_eyebrow='Ofertas que se acaban. Planes que empiezan.',
    hero_h1='Ofertas y planes <em>cerca de ti</em>, hoy',
    hero_lead='Ofertas con cuenta atrás y eventos de los bares, restaurantes, tiendas y salas de tu barrio, ordenados por cercanía. Gratis y sin anuncios.',
    cta_explore='Ver qué hay cerca', cta_explore_url='/descubre',
    cta_register='Crear cuenta gratis', cta_register_url='/cuenta/registro',
    cities_label='Qué hacer hoy en', cities_fallback='tu ciudad', agenda_url='/agenda',
    app_note='App para Android e iPhone, muy pronto. Mientras tanto, todo funciona desde aquí.',
    live_all_short='Ver todo',
    home_how_h2='Mira, elige y enséñalo en la puerta',
    home_steps=[('Mira lo que hay cerca', 'Ofertas de unas horas a varios días (o cada semana) y eventos con fecha, ordenados por distancia.'),
                ('Guárdalo o pide tu código', 'Los eventos, a tus planes. Las ofertas, un QR antes de que acabe la cuenta atrás.'),
                ('Enséñalo y listo', 'El negocio lo escanea. Cada código vale una vez; sin tarjetas ni registros raros.')],
    how_url='/como-funciona', how_more='Todo lo que hace Klendar →',
    how_title='Cómo funciona Klendar',
    how_tab='Cómo funciona · Klendar',
    how_desc='Cómo funciona Klendar: ofertas con cuenta atrás y eventos de tu barrio, ordenados por cercanía; se guardan en tus planes o se canjean con un QR de un solo uso.',
    band_h2='¿Tienes un bar, una tienda o una sala?',
    band_text='Publica una oferta cuando tengas un hueco y llena tus eventos. Sin comisiones por venta.',
    band_more='Cómo funciona para negocios', band_panel='Entrar a mi panel',
    faq_all='Todas las preguntas', faq_support='Soporte',
    app_h2='Llévalo en el bolsillo',
    app_text='La app para Android e iPhone llega muy pronto, con avisos de lo que pasa a dos calles.',
    nav_how='Cómo funciona', nav_biz='Para negocios', nav_faq='Preguntas', nav_support='Soporte',
    a_how='como', a_feat='funciones', a_screens='pantallas', a_biz='negocios', a_faq='preguntas',
    h1='Ofertas que se acaban. <em>Planes que empiezan.</em>',
    lead='Lo que pasa cerca de ti, ahora mismo: ofertas con cuenta atrás y eventos de tu barrio, ordenados por cercanía. Marca tus favoritos, recibe avisos y canjea con un QR de un solo uso.',
    play='Google Play · próximamente', appstore='App Store · próximamente',
    note='Lanzamiento ciudad a ciudad en España. Gratis y sin anuncios.',
    float_a=('🏷️ 1 h 31 min', 'para canjear'), float_b=('📍 262 m', 'a pie desde ti'),
    how_eyebrow='Cómo funciona', how_h2='Tres pasos y estás dentro',
    steps=[('Abre y mira lo más cercano', 'Un feed a pantalla completa con lo que está pasando a tu alrededor: bares, restaurantes, peluquerías, gimnasios, tiendas, cultura y ocio nocturno.'),
           ('Guarda o canjea', 'Si es un evento, guárdalo en tus planes o en el calendario del móvil. Si es una oferta, pulsa «Conseguir el código» antes de que acabe la cuenta atrás.'),
           ('Enseña el QR', 'El negocio escanea tu código y listo. Cada código vale una sola vez; sin tarjetas, sin registros raros.')],
    feat_eyebrow='Todo en una app', feat_h2='Pensada para el barrio, no para el algoritmo',
    feats=[('📍', 'Por cercanía', 'Lo que tienes a mano, ordenado por distancia. Filtra por categoría, precio, tipo y radio.'),
           ('🏷️', 'Ofertas', 'De unas horas a varios días, o cada semana, con cuenta atrás y plazas limitadas. Ideales para huecos de última hora.'),
           ('📅', 'Agenda y mapa', 'Todo lo que hay cada día en un calendario y en un mapa con los negocios que tienen algo activo.'),
           ('🔲', 'Canje con QR', 'Un código único de un solo uso que el negocio valida en el momento. Sin comisiones a la persona usuaria.'),
           ('❤️', 'Favoritos y avisos', 'Añade negocios a favoritos y te avisamos cuando publiquen. O activa «cerca de ti» y no te pierdas una oferta a dos calles.'),
           ('⭐', 'Reseñas reales', 'Una reseña por persona y negocio. Horarios y «abierto ahora» en cada ficha.')],
    screens_eyebrow='La app', screens_h2='Así se ve',
    screens=[('agenda', 'Agenda', 'Calendario con lo que hay cada día'), ('map', 'Mapa', 'Negocios con algo activo y cuánto tardas andando'), ('detail', 'Detalle', 'Cuándo, dónde, cómo llegar y al calendario')],
    biz_eyebrow='Para negocios', biz_h2='¿Tienes un bar, una tienda, una sala?',
    biz_sub='Publica una oferta cuando tengas un hueco, anuncia tus eventos y valida los canjes con la cámara del móvil. Sin comisiones por venta: una cuota mensual fija.',
    biz_points=['Alta en 2 minutos desde la app; verificamos tu negocio en 24–48 h.', 'Ofertas con cuenta atrás y aforo: tú decides cuántas y hasta cuándo.', 'Estadísticas de vistas, favoritos y canjes por publicación.', 'Equipo: añade encargados y empleados para validar códigos.'],
    biz_cta='Escríbenos', biz_terms='Ver condiciones', biz_note='',
    biz_page_url='/para-negocios', pricing_url='/precios', faq_url='/preguntas',
    live_eyebrow='Ahora mismo', live_h2='Lo que hay estos días',
    live_note='La ciudad con más movimiento ahora mismo. No pedimos tu ubicación: eso es cosa de la app.',
    live_all='Ver la agenda completa', live_city='en',
    biz_panel='Acceso para negocios', biz_panel_url='/panel',
    biz_panel_note='¿Ya tienes tu negocio en Klendar? Entra en tu panel para publicar, ver cómo va y validar códigos desde el ordenador.',
    biz_kit='Kit para tu local: <a href="/assets/kit/klendar-guia-negocios.pdf">guía para empezar (PDF)</a> · <a href="/assets/kit/klendar-cartel.pdf">cartel con QR (PDF)</a>',
    biz_stats=[('0 %', 'comisión por venta'), ('2 min', 'para publicar'), ('24–48 h', 'verificación'), ('QR', 'de un solo uso')],
    faq_eyebrow='Preguntas frecuentes', faq_h2='Dudas habituales',
    faqs=[('¿Klendar es gratis?', 'Sí, para las personas usuarias es gratis y sin anuncios. Los negocios pagan una cuota mensual fija por publicar.'),
          ('¿Necesito cuenta?', 'Puedes mirar el feed, la agenda y el mapa sin cuenta. Para canjear, guardar favoritos o recibir avisos hace falta una cuenta (email o Google). Edad mínima: 18 años.'),
          ('¿Cómo funciona el canje?', 'Pulsas «Conseguir el código», te sale un QR de un solo uso y el negocio lo escanea con su móvil (o escribe el código). Algunos duran poco (lo elige el negocio), así que pídelo cuando ya estés en el local; los demás valen hasta que acaba la oferta.'),
          ('¿Qué hacéis con mi ubicación?', 'Se usa para ordenar por cercanía y, si lo activas, para avisarte de ofertas cerca (con la última ubicación conocida, que se borra a los 7 días; no guardamos un historial). Nunca se comparte con otros usuarios, y los negocios solo ven cifras agregadas de distancia, sin saber de quién son.'),
          ('¿En qué ciudades está?', 'Klendar funciona en toda España. Si en la tuya todavía hay poco, ayúdanos: díselo a tu bar de siempre.')],
    cta_h2='Lo que pasa cerca, en tu bolsillo', cta_sub='Muy pronto en Google Play y App Store.',
    foot_product='Producto', foot_legal='Legal', foot_contact='Contacto',
    foot_links_product=[('/#como', 'Cómo funciona'), ('/explorar', 'Explorar'), ('/agenda', 'Agenda local'), ('/para-negocios', 'Para negocios'), ('/para-entidades', 'Para ayuntamientos y asociaciones'), ('/precios', 'Precios'), ('/panel', 'Acceso para negocios'), ('/preguntas', 'Preguntas frecuentes'), ('/soporte', 'Soporte'), ('/sobre', 'Sobre Klendar'), ('/prensa', 'Prensa'), ('/en', 'English')],
    foot_links_legal=[('/aviso-legal', 'Aviso legal'), ('/privacidad', 'Privacidad'), ('/terminos', 'Términos de uso'), ('/negocios', 'Condiciones para negocios'), ('/cookies', 'Cookies'), ('/normas', 'Normas de la comunidad'), ('/eliminar-cuenta', 'Eliminar cuenta'), ('/accesibilidad', 'Accesibilidad'), ('/estado', 'Estado del servicio'), ('/fuentes', 'Fuentes y licencias')],
    foot_rights=f'© {YEAR} Klendar. Todos los derechos reservados.', foot_made='Hecho en España',
    support_url='/soporte', biz_terms_url='/negocios',
  ),
  'en': dict(
    lang='en', dir='en/', other='es', other_url='/',
    title='Deals and things to do near you, today · Klendar',
    desc='Offers with a countdown and events from the bars, restaurants, shops and venues around you, sorted by distance. Free, no ads.',
    hero_eyebrow='Deals that run out. Plans that begin.',
    hero_h1='Deals and things to do <em>near you</em>, today',
    hero_lead='Offers with a countdown and events from the bars, restaurants, shops and venues around you, sorted by distance. Free, no ads.',
    cta_explore='See what\'s nearby', cta_explore_url='/en/discover',
    cta_register='Create a free account', cta_register_url='/cuenta/registro?lang=en',
    cities_label='What to do today in', cities_fallback='your city', agenda_url='/en/whats-on',
    app_note='Android and iPhone app coming soon. Meanwhile, everything works right here.',
    live_all_short='See all',
    home_how_h2='Look, choose and show it at the door',
    home_steps=[('See what\'s nearby', 'Offers from a few hours to several days (or every week) and events with a date, sorted by distance.'),
                ('Save it or get your code', 'Events go to your plans. Deals get a QR code before the countdown ends.'),
                ('Show it, done', 'The business scans it. Each code works once; no cards, no weird sign-ups.')],
    how_url='/en/how-it-works', how_more='Everything Klendar does →',
    how_title='How Klendar works',
    how_tab='How it works · Klendar',
    how_desc='How Klendar works: offers with a countdown and events from your neighbourhood, sorted by distance; save them to your plans or redeem with a single-use QR code.',
    band_h2='Got a bar, a shop or a venue?',
    band_text='Post a deal when you have a quiet hour and fill your events. No sales commission.',
    band_more='How it works for businesses', band_panel='Log in to my dashboard',
    faq_all='All questions', faq_support='Support',
    app_h2='Take it in your pocket',
    app_text='The Android and iPhone app is coming soon, with alerts for what\'s happening two streets away.',
    nav_how='How it works', nav_biz='For businesses', nav_faq='FAQ', nav_support='Support',
    a_how='how-it-works', a_feat='features', a_screens='screenshots', a_biz='businesses', a_faq='faq',
    h1='Deals that run out. <em>Plans that begin.</em>',
    lead='What\'s happening near you, right now: offers with a countdown and events from your neighbourhood, sorted by distance. Mark your favourites, get alerts and redeem with a single-use QR code.',
    play='Google Play · coming soon', appstore='App Store · coming soon',
    note='Launching city by city in Spain. Free, no ads.',
    float_a=('🏷️ 1 h 31 min', 'left to redeem'), float_b=('📍 262 m', 'walk from you'),
    how_eyebrow='How it works', how_h2='Three steps and you\'re in',
    steps=[('Open and see what\'s closest', 'A full-screen feed with what\'s going on around you: bars, restaurants, hairdressers, gyms, shops, culture and nightlife.'),
           ('Save or redeem', 'If it\'s an event, save it to your plans or your phone calendar. If it\'s an offer, tap “Get the code” before the countdown ends.'),
           ('Show the QR', 'The business scans your code and that\'s it. Each code works once; no cards, no weird sign-ups.')],
    feat_eyebrow='All in one app', feat_h2='Built for the neighbourhood, not the algorithm',
    feats=[('📍', 'By distance', 'What\'s within reach, sorted by how close it is. Filter by category, price, type and radius.'),
           ('🏷️', 'Offers', 'From a few hours to several days, or every week, with a countdown and limited places. Perfect for last-minute gaps.'),
           ('📅', 'Agenda and map', 'Everything happening each day on a calendar and on a map of businesses with something live.'),
           ('🔲', 'QR redemption', 'A unique single-use code the business validates on the spot. No fees for users.'),
           ('❤️', 'Favourites and alerts', 'Add businesses to your favourites and we\'ll let you know when they post. Or turn on “Nearby” and never miss a deal two streets away.'),
           ('⭐', 'Real reviews', 'One review per person per business. Opening hours and “Open now” on every profile.')],
    screens_eyebrow='The app', screens_h2='This is what it looks like',
    screens=[('agenda', 'Agenda', 'A calendar with what\'s on each day'), ('map', 'Map', 'Businesses with something live and how long it takes to walk'), ('detail', 'Details', 'When, where, directions and add to calendar')],
    biz_eyebrow='For businesses', biz_h2='Got a bar, a shop, a venue?',
    biz_sub='Post an offer when you have a quiet hour, announce your events and validate redemptions with your phone camera. No sales commission: one flat monthly fee.',
    biz_points=['Sign up in 2 minutes from the app; we verify your business in 24–48 h.', 'Deals with a countdown and capacity: you decide how many and until when.', 'Stats for views, favourites and redemptions per publication.', 'Team: add managers and staff to validate codes.'],
    biz_cta='Email us', biz_terms='Business terms', biz_note='',
    biz_page_url='/en/for-business', pricing_url='/en/pricing', faq_url='/en/faq',
    live_eyebrow='Right now', live_h2='What\'s on this week',
    live_note='The busiest city right now. We don\u2019t ask for your location here: that\u2019s the app\u2019s job.',
    live_all='See the full agenda', live_city='in',
    biz_panel='Business login', biz_panel_url='/panel',
    biz_panel_note='Already on Klendar? Log in to your dashboard to publish, see how it\'s going and validate codes from your computer.',
    biz_kit='Kit for your venue (Spanish): <a href="/assets/kit/klendar-guia-negocios.pdf">getting-started guide (PDF)</a> · <a href="/assets/kit/klendar-cartel.pdf">poster with QR (PDF)</a>',
    biz_stats=[('0 %', 'sales commission'), ('2 min', 'to publish'), ('24–48 h', 'verification'), ('QR', 'single-use')],
    faq_eyebrow='FAQ', faq_h2='Common questions',
    faqs=[('Is Klendar free?', 'Yes, for users it\'s free and ad-free. Businesses pay a flat monthly fee to publish.'),
          ('Do I need an account?', 'You can browse the feed, the agenda and the map without one. To redeem, save favourites or get alerts you need an account (email or Google). Minimum age: 18.'),
          ('How does redemption work?', 'Tap “Get the code” and a single-use QR code appears; the business scans it with their phone (or types the code). Some only last a short while (the business chooses), so get it once you\'re at the venue; the rest are valid until the deal ends.'),
          ('What do you do with my location?', 'It\'s used to sort by distance and, if you turn it on, to alert you about nearby deals (using your last known location, which is deleted after 7 days; we keep no history). It\'s never shared with other users, and businesses only see aggregate distance figures, without knowing whose they are.'),
          ('Which cities?', 'Klendar works all over Spain. If yours is still quiet, help us: tell your local bar.')],
    cta_h2='What\'s happening nearby, in your pocket', cta_sub='Coming soon to Google Play and the App Store.',
    foot_product='Product', foot_legal='Legal', foot_contact='Contact',
    foot_links_product=[('/en#how-it-works', 'How it works'), ('/en/explore', 'Explore'), ('/en/whats-on', "What's on"), ('/en/for-business', 'For businesses'), ('/en/for-organisations', 'For councils and associations'), ('/en/pricing', 'Pricing'), ('/panel', 'Business login'), ('/en/faq', 'FAQ'), ('/en/support', 'Support'), ('/en/about', 'About'), ('/en/press', 'Press'), ('/', 'Español')],
    foot_links_legal=[('/en/legal-notice', 'Legal notice'), ('/en/privacy', 'Privacy policy'), ('/en/terms', 'Terms of use'), ('/en/business-terms', 'Business terms'), ('/en/cookies', 'Cookies'), ('/en/community-guidelines', 'Community guidelines'), ('/en/delete-account', 'Delete account'), ('/en/accessibility', 'Accessibility'), ('/en/status', 'Service status'), ('/en/sources', 'Sources and licences')],
    foot_rights=f'© {YEAR} Klendar. All rights reserved.', foot_made='Made in Spain',
    support_url='/en/support', biz_terms_url='/en/business-terms',
  ),
}

from ayuda import soporte_html  # noqa: E402  (las preguntas de Soporte, del centro de ayuda)

SUPPORT_EN = ('Support', 'Klendar help: how to redeem a deal, list your business, recover your account or report content. We reply within 2 working days.', '''
<h2>Contact</h2>
<p>Email us at <a href="mailto:info@klendar.app">info@klendar.app</a>. We reply within 2 working days.</p>
<h2>Frequently asked questions</h2>
''' + soporte_html('en') + '''
<h2>Legal documents</h2>
<p><a href="/en/privacy">Privacy policy</a> · <a href="/en/terms">Terms of use</a> · <a href="/en/business-terms">Business terms</a> · <a href="/en/community-guidelines">Community guidelines</a> · <a href="/en/delete-account">Delete your account</a>. English versions are courtesy translations; the Spanish originals are the governing text.</p>
''')


def relocaliza(html_, lang):
    """Los enlaces de un texto de la Ayuda (escrito con los de la versión
    española en ca, gl y eu, y los de la inglesa en fr, de e it) a las páginas
    de `lang`, también los textos legales (traducción informativa en los 8
    desde §4zzz-web8; antes se quedaban en la española o la inglesa)."""
    def cambia(m):
        h = m.group(2)
        ruta, _, resto = h.partition('#')
        base, q, consulta = ruta.partition('?')
        if not base.startswith('/') or base.startswith(('/cuenta', '/panel', '/assets', '/legal')):
            if base.startswith('/cuenta') and 'lang=' in consulta:
                h = _re_idioma.sub(r'lang=(es|en)\b', 'lang=' + lang, h)
            return m.group(1) + h + m.group(3)
        if base in DINAMICAS or base in DINAMICAS_EN:
            es_path, en_path = (base, DINAMICAS[base]) if base in DINAMICAS else (DINAMICAS_EN[base], base)
            nueva = ruta_en(lang, es_path, en_path) + (q + consulta if q else '') + ('#' + resto if resto else '')
            return m.group(1) + nueva + m.group(3)
        es_path, en_path = alternates(base)
        if base not in ALT and base not in ALT_EN and not base.startswith('/en'):
            return m.group(0)
        nueva = ruta_en(lang, es_path, en_path) + (q + consulta if q else '') + ('#' + resto if resto else '')
        return m.group(1) + nueva + m.group(3)
    return _re_idioma.sub(r'(href=")([^"]+)(")', cambia, html_)


def soporte_nuevo(lang):
    """(título, descripción, cuerpo) de Soporte en un idioma nuevo."""
    s = SOPORTE_NUEVOS[lang]
    docs = ' · '.join(f'<a href="{de_ingles(ALT["/" + d], lang)}">{n}</a>' for d, n in s['docs'])
    correo = '<a href="mailto:info@klendar.app">info@klendar.app</a>'
    return (s['titulo'], s['desc'], f'''
<h2>{s['contacto']}</h2>
<p>{s['escribenos'].replace('{mail}', correo)}</p>
<h2>{s['preguntas']}</h2>
''' + relocaliza(soporte_html(lang), lang) + f'''
<h2>{s['legales']}</h2>
<p>{docs}.</p>
''')


# Cloudflare «Email Address Obfuscation» cambia cada correo por
# «[email protected]» y un enlace a /cdn-cgi/l/email-protection que sin
# JavaScript no se lee (y el aviso legal tiene que dar un correo que se lea
# siempre: LSSI art. 10.1.a). Todo lo que va entre estos dos comentarios lo
# deja tal cual: en las páginas que salen de aquí (legales, soporte,
# preguntas, portada…) envuelven todo el <body>; el pie de la web lo lleva
# también alrededor de su correo (functions/_lib/chrome.js).
EMAIL_OFF, EMAIL_ON = '<!--email_off-->', '<!--/email_off-->'


def idiomas_nuevos_en(html_, tipo, hacer):
    """«Tu cuenta» y el panel: detrás de `<!--/<tipo>-EN-->`, un bloque por
    idioma nuevo encendido (`<!--CABECERA-FR--><div data-only="fr" hidden>…`);
    los que ya no están encendidos, fuera. Apagados, el fichero queda igual."""
    import re as _r
    html_ = _r.sub(r'<!--%s-(CA|GL|EU|FR|DE|IT)-->.*?<!--/%s-\1-->' % (tipo, tipo), '', html_, flags=_r.S)
    fin = '<!--/%s-EN-->' % tipo
    if NUEVOS and fin in html_:
        bloques = ''.join('<!--%s-%s--><div data-only="%s" hidden>%s</div><!--/%s-%s-->' % (tipo, l.upper(), l, hacer(l), tipo, l.upper()) for l in NUEVOS)
        html_ = html_.replace(fin, fin + bloques, 1)
    return html_


def scripts_idioma(lang):
    """El diccionario del navegador y assets/web-idioma.js en una página de un
    idioma nuevo encendido (como scriptsIdioma de functions/_lib/traduce.js)."""
    if lang not in NUEVOS:
        return ''
    import re as _r
    v = _r.search(r"WEB_I18N_V = '([^']+)'", io.open(os.path.join(AQUI, 'functions', '_lib', 'i18n', 'version.js'), encoding='utf-8').read()).group(1)
    return chr(10) + f'<script src="/assets/web-i18n/{lang}.js?v={v}"></script><script src="/assets/web-idioma.js?v={v}"></script>'


def head(t, path, page_title=None, page_desc=None, extra=''):
    title = page_title or t['title']; desc = page_desc or t['desc']
    canonical = BASE + path
    es_path, en_path = alternates(path)
    alt_es = BASE + es_path
    # Una por idioma con la página y x-default.
    hreflang = chr(10).join(f'<link rel="alternate" hreflang="{l}" href="{BASE}{ruta_en(l, es_path, en_path)}">' for l in PUBLICOS)
    return f'''<!doctype html>
<html lang="{t['lang']}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
{ERRORES}{scripts_idioma(t["lang"])}
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{canonical}">
{hreflang}
<link rel="alternate" hreflang="x-default" href="{alt_es}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{BASE}/assets/og.png">
<meta property="og:url" content="{canonical}">
<meta property="og:type" content="website">
<meta property="og:locale" content="{OG_LOCALE[t['lang']]}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0A0A0A">
<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" type="image/png" sizes="96x96" href="/assets/favicon-96.png"><link rel="manifest" href="{'/site.webmanifest' if t['lang'] == 'es' else f"/assets/manifest/{t['lang']}.webmanifest"}">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="preload" href="/assets/fonts/manrope-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/sora-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/site.css?v=20261217botones">
<link rel="stylesheet" href="/assets/public.css?v=20261202horizontal">
{extra}
</head>
<body>
{EMAIL_OFF}
{cabecera(t['lang'], es_path, en_path)}
'''


# Errores del navegador → «Errores de la web» del admin. En el <head> y antes
# que nada; estas páginas no cargan config.js y errores.js lo pide solo si
# tiene algo que mandar. Mismo `?v=` que `ERRORES_V` en functions/_lib/page.js.
# `async`: se pide el primero y corre en cuanto llega (antes que los `defer`),
# sin frenar el primer pintado (Lighthouse lo daba como bloqueante, ~0,4 s).
# (cuenta.html, panel.html y admin.html lo llevan SIN `async`, a mano: con
# sus 40 scripts tiene que estar escuchando antes de que falle el primero.)
ERRORES = '<script src="/assets/errores.js?v=20261215p15" async></script>'

# Solo la portada trae contenido en vivo; los documentos no lo necesitan.
LIVE_SCRIPTS = (
    '<script src="/config.js?v=4"></script>'
    '<script src="/assets/zona.js?v=3" defer></script>'
    '<script src="/assets/live.js?v=20261224d" defer></script>'
)


# ── La barra y el pie, compartidos con las páginas dinámicas ────────────────
# Viven en `functions/_lib/chrome.js` porque allí también se usan; aquí se
# piden a node para que no haya dos menús que se vayan separando solos.
def _chrome(fn, *args):
    import json as _json
    import subprocess as _sub
    codigo = (
        "import('./functions/_lib/chrome.js').then(m=>"
        "process.stdout.write(JSON.stringify(m.%s(%s))))"
        % (fn, ','.join(_json.dumps(a) for a in args))
    )
    out = _sub.run(['node', '-e', codigo], cwd=AQUI, capture_output=True, text=True,
                   encoding='utf-8')
    if out.returncode != 0 or not out.stdout:
        raise SystemExit('No se pudo leer la barra de functions/_lib/chrome.js '
                         '(¿está node instalado?): ' + (out.stderr or '')[-300:])
    return _json.loads(out.stdout)


# Los precios del plan: el interruptor de `functions/_lib/chrome.js`
# (`PRECIOS`). Apagados (Iván, 2026-11-11), la portada no da precio, cuota ni
# fecha: ahora es gratis y «Más adelante será de pago: te avisaremos al menos 30
# días antes y tú decides si sigues» (Iván, 24-12-2026; sin «mientras arranca»,
# «sin tarjeta» ni «en persona»). Nunca una fecha. Encendidos, build_site.py y build_pages.py no
# generan nada (los textos con precio están por rehacer).
PRECIOS = _chrome('precios')
SIN_PRECIOS = {
    'es': dict(
        band_text='Publica una oferta cuando tengas un hueco y llena tus eventos. Ahora es gratis, sin comisiones por venta y sin permanencia.',
        biz_sub='Publica una oferta cuando tengas un hueco, anuncia tus eventos y valida los canjes con la cámara del móvil. Sin comisiones por venta y sin permanencia.',
        biz_note='¿Cuánto cuesta? Ahora, nada. Más adelante será de pago: te avisaremos al menos 30 días antes y tú decides si sigues.',
    ),
    'en': dict(
        band_text='Post a deal when you have a quiet hour and fill your events. Free for now, with no sales commission and no lock-in.',
        biz_sub='Post an offer when you have a quiet hour, announce your events and validate redemptions with your phone camera. No sales commission and no lock-in.',
        biz_note="What does it cost? Right now, nothing. Later on it will be paid: we'll let you know at least 30 days in advance and you decide whether to carry on.",
    ),
}
SIN_PRECIOS_FAQ = {
    'es': ('¿Klendar es gratis?', 'Sí, para las personas usuarias es gratis y sin anuncios. Si tienes un negocio, ahora también lo es; más adelante será de pago: te avisaremos al menos 30 días antes y tú decides si sigues. Nunca cobramos comisión por canje.'),
    'en': ('Is Klendar free?', "Yes, for users it's free and ad-free. If you run a business, it's free for now too; later on it will be paid: we'll let you know at least 30 days in advance and you decide whether to carry on. We never charge commission per redemption."),
}
if not PRECIOS:
    for _l in ('es', 'en'):
        T[_l].update(SIN_PRECIOS[_l])
        T[_l]['faqs'] = [SIN_PRECIOS_FAQ[_l] if q == SIN_PRECIOS_FAQ[_l][0] else (q, a) for q, a in T[_l]['faqs']]

# EL INTERRUPTOR DE IDIOMAS (functions/_lib/idioma.js, `IDIOMAS_PUBLICOS`;
# RUNBOOK §4zzz-web8): en qué idiomas hay páginas públicas. Apagado, ['es',
# 'en'] y todo como antes.
PUBLICOS = _chrome('idiomasPublicos')
NUEVOS = [l for l in PUBLICOS if l not in ('es', 'en')]
OG_LOCALE = {'es': 'es_ES', 'en': 'en_GB', 'ca': 'ca_ES', 'gl': 'gl_ES', 'eu': 'eu_ES', 'fr': 'fr_FR', 'de': 'de_DE', 'it': 'it_IT'}

# Los idiomas nuevos (§4zzz-web8): sus textos en portada_idiomas.py; las
# direcciones, las de /en/ con su prefijo. Se arman siempre (web8_check mira
# que estén todos), pero solo se generan sus páginas si están encendidos.
from portada_idiomas import T_NUEVOS, SOPORTE_NUEVOS, NO_EXISTE_NUEVOS  # noqa: E402
_URLS = ('cta_explore_url', 'cta_register_url', 'agenda_url', 'how_url', 'biz_page_url', 'pricing_url', 'faq_url', 'support_url')
for _l, _t in T_NUEVOS.items():
    _d = {k: de_ingles(T['en'][k], _l) for k in _URLS}
    _d.update(_t, lang=_l, dir=_l + '/', hero_lead=_t['desc'], a_how=T['en']['a_how'], a_biz=T['en']['a_biz'], a_faq=T['en']['a_faq'],
              biz_terms_url=T['en']['biz_terms_url'] if _l in ('fr', 'de', 'it') else T['es']['biz_terms_url'])
    if PRECIOS:
        _d['band_text'] = _t['band_text_precios']
        _d['faqs'] = [_t['faq0_precios']] + list(_t['faqs'][1:])
    T[_l] = _d

HEADER_TPL = {lang: _chrome('siteHeader', lang, '{{ES}}', '{{EN}}') for lang in PUBLICOS}
FOOTER_HTML = {lang: _chrome('siteFooter', lang) for lang in PUBLICOS}


def cabecera(lang, es_path, en_path):
    """La barra de arriba de una página: `{{ES}}`, `{{EN}}` y, con los idiomas
    nuevos encendidos, `{{FR}}`… con la misma página en cada idioma."""
    h = HEADER_TPL[lang].replace('{{ES}}', es_path).replace('{{EN}}', en_path)
    for l in NUEVOS:
        h = h.replace('{{%s}}' % l.upper(), de_ingles(en_path, l))
    return h
# Las redes de Klendar (las mismas del pie): `sameAs` de la organización y el
# kit de prensa.
REDES = _chrome('redes')
REDES_HTML = {lang: _chrome('redesHtml', lang, {'estilo': 'display:inline-flex;align-items:center;gap:6px;min-height:44px'})
              for lang in ('es', 'en')}
SAME_AS = (',"sameAs":[' + ','.join('"%s"' % r['url'] for r in REDES) + ']') if REDES else ''


def footer(t, only_footer=True):
    prod = ''.join(f'<a href="{h}">{l}</a>' for h, l in t.get('foot_links_product', []))
    legal = ''.join(f'<a href="{h}">{l}</a>' for h, l in t.get('foot_links_legal', []))
    return f'''
{FOOTER_HTML[t['lang']]}
{'' if only_footer else LIVE_SCRIPTS}
{EMAIL_ON}
</body></html>
'''


# Primera visita a la portada: si el navegador está en inglés, a /en (recordamos la elección).
# Francés, alemán e italiano también van a la inglesa; catalán, gallego y euskera, a la española
# (la web pública solo está en español e inglés; «Tu cuenta» y el panel, en los ocho idiomas).
# En un fichero y sin `defer` (la CSP no deja scripts en línea, §4zzz-csp): corre antes de pintar.
LANG_REDIRECT = '<script src="/assets/portada-idioma.js?v=2"></script>'


def landing(t):
    path = '/' if t['lang'] == 'es' else '/' + t['lang']
    jsonld = f'''<script type="application/ld+json">{{"@context":"https://schema.org","@graph":[
{{"@type":"Organization","name":"Klendar","url":"{BASE}/","logo":"{BASE}/assets/icon-512.png","email":"info@klendar.app"{SAME_AS}}},
{{"@type":"WebSite","name":"Klendar","url":"{BASE}/","inLanguage":[{','.join('"%s"' % l for l in PUBLICOS)}]}},
{{"@type":"MobileApplication","name":"Klendar","operatingSystem":"Android, iOS","applicationCategory":"LifestyleApplication","offers":{{"@type":"Offer","price":"0","priceCurrency":"EUR"}},"description":"{t['desc']}"}}]}}</script>'''
    steps = ''.join(f'<div class="step"><h3>{h}</h3><p>{p}</p></div>' for h, p in t['steps'])
    feats = ''.join(f'<div class="card"><div class="ic">{i}</div><h3>{h}</h3><p>{p}</p></div>' for i, h, p in t['feats'])
    screens = ''.join(f'<figure><div class="phone"><img src="/assets/screens/{f}.webp?v=20261124" alt="{h}" loading="lazy" width="540" height="1212"></div><figcaption>{h}<small>{s}</small></figcaption></figure>' for f, h, s in t['screens'])
    points = ''.join(f'<li>{p}</li>' for p in t.get('biz_points', []))
    stats = ''.join(f'<div><b>{b}</b><span>{s}</span></div>' for b, s in t.get('biz_stats', []))
    faqs = ''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q, a in t['faqs'])
    faq_ld = '<script type="application/ld+json">' + '{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[' + ','.join(
        '{"@type":"Question","name":%s,"acceptedAnswer":{"@type":"Answer","text":%s}}' % (jsq(q), jsq(a)) for q, a in t['faqs']) + ']}</script>'
    fa, fb = t['float_a'], t['float_b']
    mail = 'mailto:info@klendar.app?subject=' + (t.get('mail_subject') or ('Quiero%20dar%20de%20alta%20mi%20negocio%20en%20Klendar' if t['lang'] == 'es' else 'I%20want%20to%20list%20my%20business%20on%20Klendar'))
    home_steps = ''.join(f'<div><span class="paso-num">{i}</span><h3>{h}</h3><p>{p}</p></div>' for i, (h, p) in enumerate(t['home_steps'], 1))
    body = f'''
<main id="contenido">
<section class="hero"><div class="wrap">
  <div>
    <span class="eyebrow">{t['hero_eyebrow']}</span>
    <h1>{t['hero_h1']}</h1>
    <p class="lead">{t['hero_lead']}</p>
    <div class="cta-botones">
      <a class="pill accent big" href="{t['cta_explore_url']}">{t['cta_explore']}</a>
      <a class="pill big" href="{t['cta_register_url']}" data-sin-sesion>{t['cta_register']}</a>
    </div>
    <p class="ciudades">{t['cities_label']} <span id="liveCiudades"><a href="{t['agenda_url']}">{t['cities_fallback']}</a></span></p>
    <p class="note">{t['app_note']}</p>
  </div>
  <div class="hero-visual">
    <div class="phone"><img src="/assets/screens/feed.webp?v=20261124" alt="Klendar" width="540" height="1212" fetchpriority="high"></div>
    <div class="float a">{fa[0]}<small>{fa[1]}</small></div>
    <div class="float b">{fb[0]}<small>{fb[1]}</small></div>
  </div>
</div></section>

<section id="ahora" class="live junto" hidden><div class="wrap">
  <div class="cabecera-seccion">
    <div>
      <span class="eyebrow">{t['live_eyebrow']}</span>
      <h2>{t['live_h2']} <span id="liveCity"></span></h2>
    </div>
    <a class="pill" id="liveAll" href="{t['cta_explore_url']}">{t['live_all_short']}</a>
  </div>
  <div class="tarjetas" id="liveList"></div>
</div></section>

<section id="{t['a_how']}"><div class="wrap">
  <span class="eyebrow">{t['how_eyebrow']}</span>
  <h2>{t['home_how_h2']}</h2>
  <div class="pasos">{home_steps}</div>
  <div class="screens compactas" tabindex="0" role="region" aria-label="{t['screens_h2']}">{screens}</div>
  <p class="mas"><a href="{t['how_url']}">{t['how_more']}</a></p>
</div></section>

<section id="{t['a_biz']}" class="junto"><div class="wrap">
  <div class="franja-biz">
    <div>
      <span class="eyebrow">{t['biz_eyebrow']}</span>
      <h2>{t['band_h2']}</h2>
      <p>{t['band_text']}</p>
    </div>
    <div class="botones">
      <a class="pill accent" href="{t['biz_page_url']}">{t['band_more']}</a>
      <a class="pill" href="/panel">{t['band_panel']}</a>
    </div>
  </div>
</div></section>

<section id="{t['a_faq']}"><div class="wrap">
  <span class="eyebrow">{t['faq_eyebrow']}</span>
  <h2>{t['faq_h2']}</h2>
  <div class="faq">{faqs}</div>
  <p class="mas"><a href="{t['faq_url']}">{t['faq_all']}</a> · <a href="{t['support_url']}">{t['faq_support']}</a></p>
</div></section>

<section class="junto"><div class="wrap">
  <div class="app-caja">
    <div><h2>{t['app_h2']}</h2><p>{t['app_text']}</p></div>
    <div class="stores">
      <a class="pill ink" href="#" aria-disabled="true">▶ {t['play']}</a>
      <a class="pill ink" href="#" aria-disabled="true"> {t['appstore']}</a>
    </div>
  </div>
</div></section>
</main>
'''
    extra = jsonld + faq_ld + (LANG_REDIRECT if t['lang'] == 'es' else '')
    return head(t, path, extra=extra) + body + footer(t, only_footer=False)


def como_funciona(t):
    """Los pasos, todo lo que hace Klendar y las capturas: lo que no cabe en
    la portada. También es una puerta de entrada desde Google."""
    path = t['how_url']
    steps = ''.join(f'<div class="step"><h3>{h}</h3><p>{p}</p></div>' for h, p in t['steps'])
    feats = ''.join(f'<div class="card"><div class="ic">{i}</div><h3>{h}</h3><p>{p}</p></div>' for i, h, p in t['feats'])
    screens = ''.join(f'<figure><div class="phone"><img src="/assets/screens/{f}.webp?v=20261124" alt="{h}" loading="lazy" width="540" height="1212"></div><figcaption>{h}<small>{s_}</small></figcaption></figure>' for f, h, s_ in t['screens'])
    body = f'''
<main id="contenido">
<section class="junto" style="padding-top:48px"><div class="wrap">
  <h1 style="font-size:clamp(34px,5vw,52px);letter-spacing:-.03em;margin:0 0 12px">{t['how_title']}</h1>
  <p class="lead" style="font-size:19px;color:var(--ink-2);max-width:640px;margin:0 0 22px">{t['hero_lead']}</p>
  <div class="cta-botones">
    <a class="pill accent" href="{t['cta_explore_url']}">{t['cta_explore']}</a>
    <a class="pill" href="{t['biz_page_url']}">{t['band_more']}</a>
  </div>
</div></section>

<section><div class="wrap">
  <span class="eyebrow">{t['how_eyebrow']}</span>
  <h2>{t['how_h2']}</h2>
  <div class="steps">{steps}</div>
</div></section>

<section class="junto"><div class="wrap">
  <span class="eyebrow">{t['feat_eyebrow']}</span>
  <h2>{t['feat_h2']}</h2>
  <div class="grid">{feats}</div>
</div></section>

<section><div class="wrap">
  <span class="eyebrow">{t['screens_eyebrow']}</span>
  <h2>{t['screens_h2']}</h2>
  <div class="screens">{screens}</div>
  <p class="mas"><a href="{t['faq_url']}">{t['faq_all']}</a> · <a href="{t['support_url']}">{t['faq_support']}</a></p>
</div></section>
</main>
'''
    return head(t, path, t['how_tab'], t['how_desc']) + body + footer(t)


def jsq(s):
    import json
    return json.dumps(s, ensure_ascii=False)


def doc_page(t, path, title, desc, body, pestana=None, extra=''):
    # `pestana`: el título de la pestaña si no es «<h1> · Klendar» (cuando el
    # h1 ya dice Klendar, para no repetirlo). `extra`: más cosas en el <head>.
    return head(t, path, pestana or f'{title} · Klendar', desc, extra=extra) + f'''
<main class="doc" id="contenido">
<h1>{title}</h1>
{body}
</main>
''' + footer(t)


# ── robots.txt y sitemap.xml ────────────────────────────────────────────────
# Aquí solo van las páginas estáticas: /admin es privado y /r/ es un enlace
# profundo. Las que se generan al vuelo tienen su sitemap dinámico: ciudades,
# «hoy» y categorías en /sitemap-agenda.xml y las fichas de negocio (/b/) en
# /sitemap-negocios.xml, las páginas de artista (/a/) en /sitemap-artistas.xml
# y las guías de temporada (/guia/) en /sitemap-guias.xml
# (vacíos mientras la web enseña los datos de dev).
# «Dónde ver el partido» (/partidos) es dinámica, pero su dirección es fija:
# va aquí; cada partido (/partidos/<id>) cambia y pasa, y no se lista. Igual
# «Grupos y empresas» (/grupos). «Sorteos» (/sorteos, /en/giveaways) está
# fuera mientras los sorteos están apagados (app_config.giveaways, Apple 5.3):
# al encenderlos, volver a ponerlo aquí (docs/RUNBOOK.md de la app); los
# sorteos abiertos van en /sitemap-negocios.xml y sus bases no se indexan.
SITEMAP_ES = ['/', '/como-funciona', '/descubre', '/explorar', '/partidos', '/grupos', '/agenda', '/para-negocios', '/para-entidades', '/precios', '/preguntas', '/novedades', '/prensa', '/sobre', '/accesibilidad', '/estado', '/fuentes', '/negocios', '/soporte', '/privacidad', '/terminos', '/aviso-legal', '/cookies', '/normas', '/eliminar-cuenta']
SITEMAP_EN = ['/en', '/en/how-it-works', '/en/discover', '/en/explore', '/en/matches', '/en/groups', '/en/whats-on', '/en/for-business', '/en/for-organisations', '/en/pricing', '/en/faq', '/en/whats-new', '/en/press', '/en/about', '/en/accessibility', '/en/status', '/en/sources', '/en/business-terms', '/en/support', '/en/privacy', '/en/terms', '/en/legal-notice', '/en/cookies', '/en/community-guidelines', '/en/delete-account']
ALT_PAIRS = dict(zip(SITEMAP_ES, SITEMAP_EN))
# Con los precios apagados, /precios dice «Ahora, gratis» y lo demás en persona
# (noindex): fuera del sitemap. ALT_PAIRS sigue con el par para el hreflang.
if not PRECIOS:
    SITEMAP_ES = [p for p in SITEMAP_ES if p != '/precios']
    SITEMAP_EN = [p for p in SITEMAP_EN if p != '/en/pricing']


# Los sitemaps que nombra robots.txt, en este orden: el estático y uno por
# cada functions/sitemap-<nombre>.xml.js (tools/robots_check.py falla si
# aparece uno nuevo y no está aquí).
SITEMAPS = ['sitemap.xml', 'sitemap-agenda.xml', 'sitemap-negocios.xml', 'sitemap-planes.xml',
            'sitemap-artistas.xml', 'sitemap-guias.xml']


def robots():
    """robots.txt entero: la única fuente es esta función (el fichero se
    genera con ella y tools/robots_check.py, en el pre-push, falla si no
    cuadran). Para cambiar robots.txt, cambiar esto y ejecutar build_site.py."""
    nl = chr(10)
    lineas = [
        'User-agent: *',
        'Allow: /',
        'Disallow: /r/',
        # El QR de cliente de los bonos: un enlace de un solo uso.
        'Disallow: /c/',
        # La cola virtual de un local: la dirección lleva el código del cartel.
        'Disallow: /cola/',
        'Disallow: /en/queue/',
        'Disallow: /cal/',  # «Tus planes en tu calendario»: enlaces secretos
        'Disallow: /legal/',
        '# Explorar y Descubre con filtros: noindex y con canonical a la página sin',
        '# filtros; las combinaciones son infinitas y cada una se pinta al momento.',
        'Disallow: /explorar?',
        'Disallow: /descubre?',
        'Disallow: /en/explore?',
        'Disallow: /en/discover?',
        '# Lo mismo en las guías con su zona o filtros (noindex) y lo abierto con el',
        '# enlace de un RRPP o desde el QR del local (privado). Las páginas buenas',
        '# (fichas, agenda, municipios, guías por municipio) siguen abiertas.',
        'Disallow: /guia/*?',
        'Disallow: /en/guide/*?',
        '# Partidos, grupos y sorteos con su zona (`?celda=`) o filtros: noindex y con',
        '# canonical a la página sin nada, como Explorar (RUNBOOK §4zzz-cpu-web).',
        'Disallow: /partidos?',
        'Disallow: /grupos?',
        'Disallow: /sorteos?',
        'Disallow: /en/matches?',
        'Disallow: /en/groups?',
        'Disallow: /en/giveaways?',
        'Disallow: /*?rp=',
        'Disallow: /*&rp=',
        'Disallow: /*?visita=',
        'Disallow: /*&visita=',
        '# Carteles, historias, widget y QR de mesa: noindex, para imprimir o',
        '# compartir. Las vistas previas de WhatsApp y compañía no miran esto.',
        'Disallow: /cartel/',
        'Disallow: /en/poster/',
        'Disallow: /historia/',
        'Disallow: /en/story/',
        'Disallow: /widget/',
        'Disallow: /m/',
        'Disallow: /en/m/',
        '',
        *[f'Sitemap: {BASE}/{s}' for s in SITEMAPS],
        '',
    ]
    # Con los idiomas nuevos encendidos, cada regla de /en/ también para /fr/…
    # (las mismas direcciones con su prefijo), justo detrás.
    salida = []
    for linea in lineas:
        salida.append(linea)
        if linea.startswith('Disallow: /en/'):
            salida += ['Disallow: ' + de_ingles(linea[len('Disallow: '):], l) for l in NUEVOS]
    return nl.join(salida)


def sitemap():
    today = datetime.date.today().isoformat()
    nl = chr(10)
    urls = []
    # Cada idioma con páginas públicas, uno detrás de otro (es, en y, con el
    # interruptor encendido, los nuevos con las direcciones de /en/ y su
    # prefijo y sus palabras).
    por_idioma = [(p, 'es') for p in SITEMAP_ES] + [(p, 'en') for p in SITEMAP_EN]
    for l in NUEVOS:
        por_idioma += [(de_ingles(p, l), l) for p in SITEMAP_EN]
    for path, lang in por_idioma:
        es_path = path if path in ALT_PAIRS else next((k for k, v in ALT_PAIRS.items() if v == path), None)
        en_path = ALT_PAIRS.get(path) or (path if path.startswith('/en') else None)
        if lang in NUEVOS:
            # La inglesa de la misma página (`/fr/decouvrir` → `/en/discover`) y su española.
            en_path = a_ingles(path)
            es_path = next((k for k, v in ALT_PAIRS.items() if v == en_path), None)
        alts = ''
        if es_path and en_path:
            idiomas = PUBLICOS
            alts = nl.join([
                '',
                *[f'    <xhtml:link rel="alternate" hreflang="{l}" href="{BASE}{ruta_en(l, es_path, en_path)}"/>' for l in idiomas],
                f'    <xhtml:link rel="alternate" hreflang="x-default" href="{BASE}{es_path}"/>',
            ])
        prio = '1.0' if path in ('/', '/en') or (lang in NUEVOS and path == '/' + lang) else ('0.8' if 'negocios' in path or 'business-terms' in path else '0.5')
        urls.append(nl.join([
            '  <url>',
            f'    <loc>{BASE}{path}</loc>',
            f'    <lastmod>{today}</lastmod>',
            f'    <priority>{prio}</priority>{alts}',
            '  </url>',
        ]))
    head = ['<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    return nl.join(head + urls + ['</urlset>', ''])


if __name__ == '__main__':
    if PRECIOS:
        raise SystemExit('PRECIOS está encendido (functions/_lib/chrome.js), pero desde el 22-12-2026 el precio se cuenta '
                         'como «Ahora, gratis», sin fecha, cuota ni prueba de 30 días: rehaz los textos con precio de '
                         'build_site.py, build_pages.py, portada_idiomas.py y paginas_idiomas.py antes de encenderlo.')
    os.makedirs('en', exist_ok=True)
    io.open('index.html', 'w', encoding='utf-8', newline='\n').write(landing(T['es']))
    io.open('en.html', 'w', encoding='utf-8', newline='\n').write(landing(T['en']))
    io.open('en/support.html', 'w', encoding='utf-8', newline='\n').write(doc_page(T['en'], '/en/support', *SUPPORT_EN))
    io.open('como-funciona.html', 'w', encoding='utf-8', newline='\n').write(como_funciona(T['es']))
    io.open('en/how-it-works.html', 'w', encoding='utf-8', newline='\n').write(como_funciona(T['en']))
    # Los idiomas nuevos encendidos (§4zzz-web8): portada, «Cómo funciona» y Soporte.
    for l in NUEVOS:
        os.makedirs(l, exist_ok=True)
        io.open(f'{l}.html', 'w', encoding='utf-8', newline='\n').write(landing(T[l]))
        como, soporte = de_ingles('/en/how-it-works', l), de_ingles('/en/support', l)
        io.open(f'{como[1:]}.html', 'w', encoding='utf-8', newline='\n').write(como_funciona(T[l]))
        io.open(f'{soporte[1:]}.html', 'w', encoding='utf-8', newline='\n').write(doc_page(T[l], soporte, *soporte_nuevo(l)))
        print(f'ok: {l}.html, {como[1:]}.html, {soporte[1:]}.html')
    # `_redirects`: la barra final de las páginas estáticas de los idiomas
    # nuevos (`/fr/pricing/` → `/fr/pricing`), en su bloque; apagados, sin bloque.
    import re as _re_r
    _red = io.open('_redirects', encoding='utf-8').read()
    NL = chr(10)
    _red = _re_r.sub(NL + r'# web8 \(lo pone build_site\.py\).*?# /web8' + NL, NL, _red, flags=_re_r.S)
    if NUEVOS:
        _lineas = []
        for l in NUEVOS:
            _lineas.append(f'/{l}/ /{l} 301')
            for _f in sorted(os.listdir(l)) if os.path.isdir(l) else []:
                if _f.endswith('.html') and _f != '404.html':
                    _lineas.append(f'/{l}/{_f[:-5]}/ /{l}/{_f[:-5]} 301')
        _red = _red.rstrip(NL) + NL + '# web8 (lo pone build_site.py)' + NL + NL.join(_lineas) + NL + '# /web8' + NL
    io.open('_redirects', 'w', encoding='utf-8', newline=chr(10)).write(_red)
    io.open('robots.txt', 'w', encoding='utf-8', newline=chr(10)).write(robots())
    io.open('sitemap.xml', 'w', encoding='utf-8', newline=chr(10)).write(sitemap())
    print('ok: index.html, en.html, en/support.html, robots.txt, sitemap.xml')

    # «Tu cuenta» (/cuenta) es una sola página con los dos idiomas: lleva las
    # dos cabeceras y los dos pies, y el propio app.js enseña la que toca.
    # Se estampan aquí para que el menú sea el mismo que en el resto.
    import re as _re

    def sin_scripts(h):
        return _re.sub(r'<script\b[^>]*></script>', '', h)
    ruta = 'cuenta.html'
    if os.path.exists(ruta):
        app = io.open(ruta, encoding='utf-8').read()
        trozos = {
            # En «Tu cuenta» el contenido es <main id="view">: «Saltar al
            # contenido» va ahí (en las demás páginas, a #contenido).
            'CABECERA-ES': '<div data-only="es">' + cabecera('es', '/cuenta?lang=es', '/cuenta?lang=en').replace('href="#contenido"', 'href="#view"') + '</div>',
            'CABECERA-EN': '<div data-only="en" hidden>' + cabecera('en', '/cuenta?lang=es', '/cuenta?lang=en').replace('href="#contenido"', 'href="#view"') + '</div>',
            'PIE-ES': '<div data-only="es">' + FOOTER_HTML['es'] + '</div>',
            'PIE-EN': '<div data-only="en" hidden>' + FOOTER_HTML['en'] + '</div>',
        }
        for marca, html_ in trozos.items():
            app = _re.sub(r'<!--%s-->.*?<!--/%s-->' % (marca, marca),
                          lambda _m, h=html_, m=marca: '<!--%s-->%s<!--/%s-->' % (m, h, m),
                          app, flags=_re.S)
        # Los bloques de los idiomas nuevos, sin sus <script> (cabecera.js y
        # sin-red.js ya van en los de español e inglés: cargados ocho veces,
        # el panel pedía sus datos de más al entrar; panel_app_check).
        app = idiomas_nuevos_en(app, 'CABECERA', lambda l: sin_scripts(cabecera(l, '/cuenta?lang=es', '/cuenta?lang=en').replace('href="#contenido"', 'href="#view"')))
        app = idiomas_nuevos_en(app, 'PIE', lambda l: FOOTER_HTML[l])
        io.open(ruta, 'w', encoding='utf-8', newline=chr(10)).write(app)
        print('ok: cuenta.html (cabecera y pie)')

    # El panel del negocio lleva la misma cabecera (Iván, 2026-11-02: la
    # barra igual en todas las páginas), sin pie: es una herramienta.
    ruta = 'panel.html'
    if os.path.exists(ruta):
        panel = io.open(ruta, encoding='utf-8').read()
        for marca, l, oculta in (('CABECERA-ES', 'es', ''), ('CABECERA-EN', 'en', ' hidden')):
            html_ = '<div data-only="%s"%s>' % (l, oculta) + cabecera(l, '/panel?lang=es', '/panel?lang=en').replace('href="#contenido"', 'href="#view"') + '</div>'
            panel = _re.sub(r'<!--%s-->.*?<!--/%s-->' % (marca, marca),
                            lambda _m, h=html_, m=marca: '<!--%s-->%s<!--/%s-->' % (m, h, m),
                            panel, flags=_re.S)
        panel = idiomas_nuevos_en(panel, 'CABECERA', lambda l: sin_scripts(cabecera(l, '/panel?lang=es', '/panel?lang=en').replace('href="#contenido"', 'href="#view"')))
        io.open(ruta, 'w', encoding='utf-8', newline=chr(10)).write(panel)
        print('ok: panel.html (cabecera)')
